/**
 * bgRemove.js
 * 옷 사진 배경 지우기(누끼) — 브라우저 안에서만 처리 (사진이 외부 서버로 나가지 않음)
 *
 * - 모델: BiRefNet_lite (MIT 라이선스) https://huggingface.co/onnx-community/BiRefNet_lite
 * - 실행: Transformers.js (Apache-2.0) 를 처음 쓸 때만 CDN에서 불러온다
 * - 처음 한 번 모델 파일(그래픽카드 115MB / CPU 224MB)을 받고, 그다음부터는 브라우저 캐시를 쓴다
 *
 * 결과: 옷만 남기고 배경을 흰색으로 채운 뒤, 옷 둘레에 여백을 두고 잘라낸 PNG Blob
 * (흰 배경은 옷장 목록의 크림 매트에 자연스럽게 녹는다)
 */

const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
const MODEL_ID = "onnx-community/BiRefNet_lite";

// 너무 큰 사진은 메모리가 터질 수 있어서 이 크기로 줄여서 작업한다
const WORK_MAX = 1600;
// 옷 둘레 여백 (옷 크기 대비)
const MARGIN = 0.06;

let loading = null;

// 그래픽카드(WebGPU)로 돌리다 막힌 기기는 다음부터 바로 CPU(WASM)로 돌린다
const NO_GPU_KEY = "bgRemoveNoGpu";
function gpuBlocked() { try { return localStorage.getItem(NO_GPU_KEY) === "1"; } catch (e) { return false; } }
function blockGpu() { try { localStorage.setItem(NO_GPU_KEY, "1"); } catch (e) {} }

/** 모델을 한 번만 불러온다. onProgress(0~1, 안내문) */
function loadModel(onProgress) {
  if (loading) return loading;
  loading = (async () => {
    onProgress?.(0, "배경 지우기 도구 불러오는 중");
    const tf = await import(TRANSFORMERS_URL);
    const hasWebGpu = !gpuBlocked() && typeof navigator !== "undefined" && "gpu" in navigator && !!(await navigator.gpu.requestAdapter().catch(() => null));
    const files = new Map();
    const progress_callback = (p) => {
      if (p.status !== "progress" || !p.total) return;
      files.set(p.file, { loaded: Math.min(p.loaded, p.total), total: p.total });
      let loaded = 0, total = 0;
      files.forEach(f => { loaded += f.loaded; total += f.total; });
      onProgress?.(total ? loaded / total : 0, `모델 받는 중 ${Math.round(loaded / 1048576)} / ${Math.round(total / 1048576)}MB (처음 한 번만)`);
    };
    // 그래픽카드: 작은 fp16(115MB) / CPU: fp16 연산이 불안정해서 fp32(224MB)
    const device = hasWebGpu ? "webgpu" : "wasm";
    const model = await tf.AutoModel.from_pretrained(MODEL_ID, {
      dtype: hasWebGpu ? "fp16" : "fp32",
      device,
      progress_callback
    });
    const processor = await tf.AutoProcessor.from_pretrained(MODEL_ID);
    onProgress?.(1, "준비 완료");
    return { tf, model, processor, device };
  })();
  loading.catch(() => { loading = null; }); // 실패하면 다음에 다시 시도할 수 있게
  return loading;
}

/** Blob/File/dataURL → 작업용 캔버스 (긴 변 WORK_MAX 이하) */
async function toCanvas(source) {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, WORK_MAX / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  return canvas;
}

/** 모델로 옷 부분 마스크(0~255, 사진 크기와 같음)를 만든다 */
async function predictMask(canvas, onProgress) {
  const { tf, model, processor } = await loadModel(onProgress);
  onProgress?.(1, "배경 지우는 중");
  const image = tf.RawImage.fromCanvas(canvas);
  const { pixel_values } = await processor(image);
  const { output_image } = await model({ input_image: pixel_values });
  const mask = await tf.RawImage
    .fromTensor(output_image[0].sigmoid().mul(255).to("uint8"))
    .resize(canvas.width, canvas.height);
  return mask.data; // 한 채널(그레이) 값
}

/**
 * 사진 배경을 지운다.
 * @param {Blob|File|string} source 원본 사진 (Blob 또는 data URL)
 * @param {(ratio:number, text:string)=>void} [onProgress]
 * @returns {Promise<{blob: Blob, coverage: number}>} coverage: 옷이 차지하는 비율(0~1). 너무 작거나 크면 실패로 보는 데 쓴다
 */
export async function removeBackground(source, onProgress) {
  const canvas = await toCanvas(source);
  let alpha;
  try {
    alpha = await predictMask(canvas, onProgress);
  } catch (err) {
    // 일부 그래픽카드는 이 모델을 못 돌린다 (예: "Too many storage buffers in shader")
    // → CPU 방식으로 바꿔서 한 번 더
    const current = await loading?.catch(() => null);
    if (current?.device !== "webgpu") throw err;
    console.warn("WebGPU 실패, CPU로 다시 시도:", err);
    blockGpu();
    try { await current.model.dispose?.(); } catch (e) {}
    loading = null;
    onProgress?.(0, "그래픽카드로는 안 돼서 다른 방식으로 바꾸는 중");
    alpha = await predictMask(canvas, onProgress);
  }
  return composeOnWhite(canvas, alpha);
}

/** 마스크로 배경을 흰색으로 바꾸고 옷 둘레만 잘라낸다 (모델과 상관없는 부분 — 테스트에서 따로 쓴다) */
export async function composeOnWhite(canvas, alpha) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  let minX = w, minY = h, maxX = -1, maxY = -1, count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const a = alpha[i] / 255;
      const p = i * 4;
      // 흰 바탕 위에 옷을 a 만큼 얹는다 (가장자리는 부드럽게 섞임)
      px[p] = Math.round(px[p] * a + 255 * (1 - a));
      px[p + 1] = Math.round(px[p + 1] * a + 255 * (1 - a));
      px[p + 2] = Math.round(px[p + 2] * a + 255 * (1 - a));
      px[p + 3] = 255;
      if (alpha[i] > 128) {
        count++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const coverage = count / (w * h);
  if (maxX < 0) throw new Error("사진에서 옷을 찾지 못했어요.");

  // 옷 둘레 여백을 두고 잘라내기 (세로 4:5 칸에 맞게 너무 납작하지 않게)
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const m = Math.round(Math.max(bw, bh) * MARGIN);
  let cw = bw + m * 2, ch = bh + m * 2;
  if (cw / ch > 1.25) ch = Math.round(cw / 1.25);
  const out = document.createElement("canvas");
  out.width = cw; out.height = ch;
  const octx = out.getContext("2d");
  octx.fillStyle = "#ffffff";
  octx.fillRect(0, 0, cw, ch);
  octx.drawImage(canvas, minX, minY, bw, bh, Math.round((cw - bw) / 2), Math.round((ch - bh) / 2), bw, bh);
  const blob = await new Promise((res, rej) => out.toBlob(b => (b ? res(b) : rej(new Error("이미지 만들기 실패"))), "image/png"));
  return { blob, coverage };
}

/** 이 기기에서 쓸 만한지 대략 알려준다 (WebGPU가 있으면 빠름) */
export async function isFastDevice() {
  try { return "gpu" in navigator && !!(await navigator.gpu.requestAdapter()); } catch (e) { return false; }
}
