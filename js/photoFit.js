/**
 * photoFit.js
 * 옷 사진이 "상품 사진처럼 밝은 단색 배경"인지, "직접 찍은 사진(바닥·방 배경)"인지 가려낸다.
 * - 옷장 목록: 상품 사진은 크림 매트에 녹이고, 직접 찍은 사진은 꽉 채워 보여준다
 * - 사진 정리 화면: 직접 찍은 사진만 골라 배경 지우기 대상으로 보여준다
 */

/**
 * @param {HTMLImageElement} img 다 불러온 이미지
 * @returns {{photo: boolean, lift: number} | null} 읽을 수 없으면 null
 */
export function measureThumb(img) {
  try {
    const w = 40, h = Math.max(1, Math.round(40 * img.naturalHeight / img.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const lums = [];
    let chroma = 0;
    const take = (x, y) => {
      const i = (y * w + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (data[i + 3] < 200) { lums.push(255); return; } // 투명 배경(누끼)은 흰색으로 본다
      lums.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
      chroma = Math.max(chroma, Math.max(r, g, b) - Math.min(r, g, b));
    };
    for (let x = 0; x < w; x++) { take(x, 0); take(x, h - 1); }
    for (let y = 1; y < h - 1; y++) { take(0, y); take(w - 1, y); }
    // 가장자리의 밝은 쪽 80%만 본다 (옷이 사진 끝에 살짝 걸린 경우를 무시)
    lums.sort((a, b) => b - a);
    const edge = lums.slice(0, Math.max(1, Math.floor(lums.length * 0.8)));
    const mean = edge.reduce((a, v) => a + v, 0) / edge.length;
    const spread = edge[0] - edge[edge.length - 1];
    // 상품 사진으로 보는 배경:
    //  - 무채색 회색 배경(쇼핑몰 스튜디오 사진): 조금 어두워도(205 이상) 색기가 거의 없고 고르면 OK
    //  - 흰색~아주 옅은 배경(222 이상): 살짝 색기가 있어도 OK
    // 마루 바닥·베이지 종이처럼 따뜻한 색이 도는 애매한 배경은 직접 찍은 사진으로 보내서
    // 판정이 오락가락하지 않게 한다.
    const neutralGray = mean >= 205 && spread <= 20 && chroma <= 12;
    const nearWhite = mean >= 222 && spread <= 28 && chroma <= 40;
    const studio = neutralGray || nearWhite;
    if (!studio) return { photo: true, lift: 1 };
    // 배경이 확실히 흰색(255)으로 꽉 차도록 살짝 넘치게
    const lift = Math.min(1.28, Math.max(1, 260 / mean));
    return { photo: false, lift: Math.round(lift * 100) / 100 };
  } catch (e) {
    return null;
  }
}

/** data URL 하나를 불러와서 판정 (사진 정리 화면용) */
export function measureSrc(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(measureThumb(img));
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
