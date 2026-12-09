/**
 * views/photoCleanup.js
 * 사진 정리: 직접 찍은 옷 사진(바닥·방 배경)을 골라 배경을 지우고, 한 장씩 확인해서 적용한다.
 * - 배경 지우기는 이 기기 안에서만 처리 (bgRemove.js)
 * - 적용하면 맨 처음 원본을 따로 보관해 두고, "되돌리기"로 언제든 원래 사진으로 돌아갈 수 있다
 */
import { getClothes, replaceClothPhoto, getPhotoBackupIds, restoreClothPhoto } from "../db.js";
import { getImage } from "../imageStore.js";
import { processClothImage } from "../imageResize.js";
import { removeBackground } from "../bgRemove.js";
import { measureSrc } from "../photoFit.js";

// 옷 id -> { status, thumb, detail, coverage, error }
//   status: "todo" | "working" | "ready" | "applied" | "skipped" | "error"
const results = new Map();
let stopRequested = false;

export async function renderPhotoCleanupView(container) {
  container.innerHTML = `
    <div class="cleanup-page">
      <header class="cleanup-head">
        <p class="cleanup-eyebrow">PHOTO STUDIO</p>
        <h1 class="cleanup-title">사진 정리<span class="cleanup-title-period">.</span></h1>
        <p class="cleanup-lead">바닥이나 방에서 직접 찍은 옷 사진의 배경을 지워서, 옷장에서 다른 옷들처럼 깔끔하게 보이게 해요. 사진은 이 기기 안에서만 처리돼요.</p>
      </header>

      <div class="cleanup-note">
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 9v5M10 6.2v.1"/></svg>
        <p>처음 한 번은 배경 지우는 도구(115~224MB)를 받아요. 와이파이에서, 되도록 PC에서 해주세요. 한 장에 몇 초에서 수십 초 걸려요.</p>
      </div>

      <div class="cleanup-bar">
        <div class="cleanup-filter" role="tablist" aria-label="보기">
          <button type="button" class="cleanup-filter-btn active" data-filter="todo" role="tab" aria-selected="true">정리할 사진 <span class="cleanup-count" data-count="todo">–</span></button>
          <button type="button" class="cleanup-filter-btn" data-filter="done" role="tab" aria-selected="false">정리한 사진 <span class="cleanup-count" data-count="done">–</span></button>
          <button type="button" class="cleanup-filter-btn" data-filter="all" role="tab" aria-selected="false">모든 옷 <span class="cleanup-count" data-count="all">–</span></button>
        </div>
        <div class="cleanup-actions">
          <span class="cleanup-status" id="cleanup-status" aria-live="polite"></span>
          <button type="button" class="btn btn-primary btn-sm" id="cleanup-run-all" disabled>모두 배경 지우기</button>
        </div>
      </div>
      <div class="cleanup-meter" id="cleanup-meter" hidden><span></span></div>

      <div id="cleanup-grid" class="cleanup-grid">
        <div class="loading-state"><div class="spinner"></div><p>옷 사진을 살펴보는 중...</p></div>
      </div>
    </div>`;

  const grid = container.querySelector("#cleanup-grid");
  const statusEl = container.querySelector("#cleanup-status");
  const meter = container.querySelector("#cleanup-meter");
  const runAllBtn = container.querySelector("#cleanup-run-all");
  let filter = "todo";

  let clothes = [];
  let backupIds = new Set();
  const isPhoto = new Map(); // id -> boolean (직접 찍은 사진인지)

  try {
    [clothes, backupIds] = await Promise.all([getClothes(), getPhotoBackupIds().then(ids => new Set(ids))]);
  } catch (err) {
    grid.innerHTML = `<div class="alert alert-danger">옷 목록을 불러오지 못했어요: ${escapeHtml(err.message || "")}</div>`;
    return;
  }

  // 사진마다 직접 찍은 사진인지 판정 (썸네일로 빠르게)
  await Promise.all(clothes.map(async c => {
    const fit = c.thumb ? await measureSrc(c.thumb) : null;
    isPhoto.set(c.id, Boolean(fit?.photo));
  }));

  const listFor = (f) => {
    if (f === "done") return clothes.filter(c => backupIds.has(c.id));
    if (f === "all") return clothes.filter(c => c.thumb);
    return clothes.filter(c => c.thumb && isPhoto.get(c.id) && !backupIds.has(c.id) && results.get(c.id)?.status !== "skipped");
  };

  const updateCounts = () => {
    for (const f of ["todo", "done", "all"]) {
      container.querySelector(`[data-count="${f}"]`).textContent = listFor(f).length;
    }
    const pending = listFor(filter).filter(c => !backupIds.has(c.id) && !["ready", "applied", "working"].includes(results.get(c.id)?.status));
    runAllBtn.disabled = filter === "done" || pending.length === 0 || running;
  };

  let running = false;

  const render = () => {
    const list = listFor(filter);
    updateCounts();
    if (!list.length) {
      grid.innerHTML = `<div class="empty-state cleanup-empty"><h3 class="empty-title">${filter === "done" ? "아직 정리한 사진이 없어요" : "정리할 사진이 없어요"}</h3><p class="text-muted text-sm mt-1">${filter === "todo" ? "직접 찍은 사진으로 보이는 옷이 없어요. 빠진 게 있으면 \"모든 옷\"에서 골라주세요." : ""}</p></div>`;
      return;
    }
    grid.innerHTML = list.map(cardHtml).join("");
  };

  const cardHtml = (c) => {
    const r = results.get(c.id) || { status: backupIds.has(c.id) ? "applied" : "todo" };
    const name = c.name || c.category || "이름 없는 옷";
    const after = r.status === "ready" || r.status === "applied" && r.thumb
      ? `<img src="${escapeHtml(r.thumb)}" alt="" class="cleanup-img cleanup-img--after">`
      : r.status === "working"
        ? `<div class="cleanup-working"><div class="spinner"></div><span>${escapeHtml(r.text || "배경 지우는 중")}</span></div>`
        : r.status === "error"
          ? `<div class="cleanup-placeholder is-error">${escapeHtml(r.error || "실패했어요")}</div>`
          : r.status === "applied"
            ? `<img src="${escapeHtml(c.thumb)}" alt="" class="cleanup-img cleanup-img--after">`
            : `<div class="cleanup-placeholder">AFTER</div>`;
    const before = r.status === "applied" ? (r.beforeThumb || "") : c.thumb;
    const warn = r.status === "ready" && (r.coverage < 0.04 || r.coverage > 0.9)
      ? `<p class="cleanup-warn">옷을 잘 못 찾은 것 같아요. 확인하고 골라주세요.</p>` : "";
    let actions = "";
    if (r.status === "todo" || r.status === "skipped" || r.status === "error") {
      actions = `<button type="button" class="btn btn-secondary btn-sm" data-act="run" ${running ? "disabled" : ""}>배경 지우기</button>`;
    } else if (r.status === "ready") {
      actions = `<button type="button" class="btn btn-primary btn-sm" data-act="apply">적용</button>
                 <button type="button" class="btn-text" data-act="skip">건너뛰기</button>`;
    } else if (r.status === "applied") {
      actions = `<span class="cleanup-done">
                   <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5"/></svg>적용됨</span>
                 <button type="button" class="btn-text" data-act="restore">되돌리기</button>`;
    }
    return `
      <article class="cleanup-card" data-id="${escapeHtml(c.id)}">
        <div class="cleanup-pair">
          <figure class="cleanup-side">
            ${before ? `<img src="${escapeHtml(before)}" alt="" class="cleanup-img">` : `<div class="cleanup-placeholder">원본</div>`}
            <figcaption>BEFORE</figcaption>
          </figure>
          <figure class="cleanup-side cleanup-side--after">
            ${after}
            <figcaption>AFTER</figcaption>
          </figure>
        </div>
        <div class="cleanup-info">
          <div class="cleanup-name-wrap">
            ${c.brand ? `<p class="cleanup-brand">${escapeHtml(c.brand)}</p>` : ""}
            <h3 class="cleanup-name">${escapeHtml(name)}</h3>
          </div>
          <div class="cleanup-card-actions">${actions}</div>
        </div>
        ${warn}
      </article>`;
  };

  const rerenderCard = (id) => {
    const card = grid.querySelector(`.cleanup-card[data-id="${CSS.escape(id)}"]`);
    const c = clothes.find(x => x.id === id);
    if (!card || !c) return render();
    card.outerHTML = cardHtml(c);
    updateCounts();
  };

  // 한 벌 처리
  const runOne = async (c) => {
    results.set(c.id, { status: "working", text: "원본 불러오는 중" });
    rerenderCard(c.id);
    try {
      const detail = await getImage(c.id).catch(() => null);
      const source = detail?.dataUrl || c.thumb;
      const { blob, coverage } = await removeBackground(source, (ratio, text) => {
        const r = results.get(c.id);
        if (r?.status === "working") {
          r.text = text;
          const el = grid.querySelector(`.cleanup-card[data-id="${CSS.escape(c.id)}"] .cleanup-working span`);
          if (el) el.textContent = text;
        }
        if (text.startsWith("모델")) { meter.hidden = false; meter.firstElementChild.style.width = `${Math.round(ratio * 100)}%`; statusEl.textContent = text; }
      });
      const processed = await processClothImage(blob);
      results.set(c.id, { status: "ready", thumb: processed.thumb, detail: processed.detail, coverage });
    } catch (err) {
      console.error("배경 지우기 실패:", err);
      results.set(c.id, { status: "error", error: friendlyError(err) });
    }
    rerenderCard(c.id);
  };

  const runMany = async (list) => {
    running = true; stopRequested = false;
    runAllBtn.disabled = true;
    grid.querySelectorAll('[data-act="run"]').forEach(b => (b.disabled = true));
    let done = 0;
    for (const c of list) {
      if (stopRequested) break;
      statusEl.textContent = `${done + 1} / ${list.length}벌 처리 중`;
      await runOne(c);
      done++;
    }
    running = false;
    meter.hidden = true;
    statusEl.textContent = done ? `${done}벌 끝. 한 장씩 보고 "적용"을 눌러주세요.` : "";
    render();
  };

  runAllBtn.addEventListener("click", () => {
    const list = listFor(filter).filter(c => !backupIds.has(c.id) && !["ready", "applied"].includes(results.get(c.id)?.status));
    runMany(list);
  });

  container.querySelector(".cleanup-filter").addEventListener("click", (e) => {
    const btn = e.target.closest(".cleanup-filter-btn");
    if (!btn) return;
    filter = btn.dataset.filter;
    container.querySelectorAll(".cleanup-filter-btn").forEach(b => {
      const on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    render();
  });

  grid.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.closest(".cleanup-card")?.dataset.id;
    const c = clothes.find(x => x.id === id);
    if (!c) return;
    const act = btn.dataset.act;
    if (act === "run") {
      runMany([c]);
    } else if (act === "skip") {
      results.set(id, { status: "skipped" });
      if (filter === "todo") render(); else rerenderCard(id);
    } else if (act === "apply") {
      const r = results.get(id);
      btn.disabled = true; btn.textContent = "저장 중...";
      try {
        await replaceClothPhoto(id, { thumb: r.thumb, detail: r.detail });
        const beforeThumb = c.thumb;
        c.thumb = r.thumb;
        backupIds.add(id);
        results.set(id, { status: "applied", thumb: r.thumb, beforeThumb });
      } catch (err) {
        console.error(err);
        results.set(id, { ...r, status: "ready" });
        statusEl.textContent = `저장 실패: ${err.message || ""}`;
      }
      rerenderCard(id);
    } else if (act === "restore") {
      btn.disabled = true; btn.textContent = "되돌리는 중...";
      try {
        const { thumb } = await restoreClothPhoto(id);
        if (thumb) c.thumb = thumb;
        backupIds.delete(id);
        results.delete(id);
        statusEl.textContent = "원래 사진으로 되돌렸어요.";
      } catch (err) {
        console.error(err);
        statusEl.textContent = `되돌리기 실패: ${err.message || ""}`;
      }
      if (filter === "done") render(); else rerenderCard(id);
    }
  });

  render();
}

function friendlyError(err) {
  const msg = String(err?.message || err || "");
  if (/fetch|network|Failed to load|import/i.test(msg)) return "도구를 받지 못했어요. 인터넷 연결을 확인하고 다시 해주세요.";
  if (/memory|allocation|OOM/i.test(msg)) return "기기 메모리가 부족해요. PC에서 해보세요.";
  return msg || "배경을 지우지 못했어요.";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
