/**
 * views/closet.js
 * 옷장 목록 화면: 요약 통계, 검색/정렬, 카테고리 탭, 썸네일 격자
 */
import { getClothes, getOutfitLogs } from "../db.js";
import { getTopWorn } from "../wearStats.js";
import { CATEGORIES } from "../config.js";
import { getKstDateString, diffDays } from "../dateUtil.js";

let currentCategoryTab = "전체";
// "NEEDS DETAILS" 칸을 누르면 두께 정보가 빈 옷만 모아 본다
let onlyIncomplete = false;

// 🔥 많이 입은 옷 표시: 착용 횟수 TOP 5 중, 최소 이 횟수 이상 입은 옷에만 붙인다
const HOT_LIMIT = 5;
const HOT_MIN_COUNT = 2;
// 옷 id -> { rank, count }  (옷장 화면을 열 때마다 착용 기록으로 다시 계산)
let hotRanks = new Map();

// 옷 id -> { count, lastDate }  (착용 기록에서 계산)
let wearMap = new Map();

// 색상 이름 -> 스와치 색 (config.js 의 COLORS 와 같은 이름)
const COLOR_SWATCH = {
  "블랙": "#1c1c1c", "화이트": "#f7f5ef", "그레이": "#8a8a8a", "네이비": "#1f2b4a",
  "베이지": "#d2bf99", "브라운": "#6b4426", "카키": "#6b6a3f", "블루": "#4a6a9a",
  "그린": "#2f5a3a", "레드": "#9b2a2a", "옐로우": "#e0b93a"
};

// 목록 → 옷 상세 → 뒤로 올 때 보던 위치로 돌아가기
const SCROLL_KEY = "closetScrollY";

const COLS_OPTIONS = [2, 3, 4, 6];
const COLS_STORAGE_KEY = "closetGridCols";

function loadSavedCols() {
  try {
    const n = Number(localStorage.getItem(COLS_STORAGE_KEY));
    return COLS_OPTIONS.includes(n) ? n : null;
  } catch (e) { return null; }
}
function saveCols(n) {
  try { localStorage.setItem(COLS_STORAGE_KEY, String(n)); } catch (e) {}
}
function defaultCols() {
  const w = window.innerWidth;
  return w >= 900 ? 4 : w >= 640 ? 3 : 2;
}

export async function renderClosetView(container) {
  container.innerHTML = `
    <div class="closet-page closet-page--refined">
      <section class="closet-hero">
        <img class="closet-hero-img" src="images/banner.webp" alt="" />
        <div class="closet-hero-copy">
          <p class="closet-eyebrow">YOUR PERSONAL ARCHIVE</p>
          <h1 class="page-title">내 옷장<span class="closet-title-period">.</span></h1>
          <p class="page-subtitle">가지고 있는 옷을 기록하고, 나만의 스타일을 쌓아보세요.</p>
        </div>
        <a href="#/cloth/new" class="btn btn-primary closet-hero-add"><span aria-hidden="true">＋</span> 옷 등록</a>
      </section>

      <section class="closet-overview" aria-label="옷장 요약">
        <div class="closet-stat">
          <span class="closet-stat-label">TOTAL</span>
          <div class="closet-stat-value"><strong id="closet-total-count">—</strong><span>벌</span></div>
        </div>
        <div class="closet-stat">
          <span class="closet-stat-label">CATEGORIES</span>
          <div class="closet-stat-value"><strong id="closet-category-count">—</strong><span>종류</span></div>
        </div>
        <button type="button" class="closet-stat closet-stat--action" id="closet-incomplete-filter" aria-pressed="false" title="두께 정보가 비어 있는 옷만 보기">
          <span class="closet-stat-label">NEEDS DETAILS</span>
          <div class="closet-stat-value"><strong id="closet-incomplete-count">—</strong><span>벌</span></div>
          <span class="closet-stat-note">눌러서 모아보기</span>
        </button>
      </section>

      <section class="closet-library" aria-label="옷 목록">
        <div class="closet-section-heading">
          <div>
            <p class="closet-eyebrow">THE COLLECTION</p>
            <h2>옷장 아카이브</h2>
          </div>
          <span class="closet-result-count" id="closet-result-count">불러오는 중</span>
        </div>

        <div class="closet-tools">
          <label class="closet-search">
            <svg class="closet-search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20"/></svg>
            <span class="sr-only">옷 검색</span>
            <input id="closet-search-input" type="search" placeholder="옷 이름, 브랜드, 색상, 무드 검색" autocomplete="off">
          </label>
          <div class="closet-view-row">
            <label class="sr-only" for="closet-sort-select">정렬</label>
            <select id="closet-sort-select" class="form-control closet-sort-select">
              <option value="recent">최근 등록순</option>
              <option value="unworn">오래 안 입은 순</option>
              <option value="most">많이 입은 순</option>
              <option value="name">이름순</option>
              <option value="brand">브랜드순</option>
              <option value="category">카테고리순</option>
            </select>
            <div class="grid-size-switch" role="group" aria-label="한 줄에 보이는 옷 개수">
              ${COLS_OPTIONS.map(n => `<button type="button" class="grid-size-btn" data-cols="${n}" aria-pressed="false" aria-label="한 줄에 ${n}개" title="한 줄에 ${n}개">${gridIcon(n)}</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="category-tabs-container closet-category-wrap closet-sticky-bar">
          <div class="category-tabs" id="category-tabs" role="tablist" aria-label="카테고리 필터">
            <button type="button" class="tab-btn ${currentCategoryTab === '전체' ? 'active' : ''}" data-category="전체" role="tab" aria-selected="${currentCategoryTab === '전체'}">
              전체 <span class="tab-count" data-count-category="전체">0</span>
            </button>
            ${CATEGORIES.map(cat => `
              <button type="button" class="tab-btn ${currentCategoryTab === cat ? 'active' : ''}" data-category="${escapeHtml(cat)}" role="tab" aria-selected="${currentCategoryTab === cat}">
                ${escapeHtml(cat)} <span class="tab-count" data-count-category="${escapeHtml(cat)}">0</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="closet-active-filters" id="closet-active-filters" aria-live="polite"></div>

        <div id="closet-grid-container" class="closet-grid-wrapper">
          <div class="loading-state"><div class="spinner"></div><p>옷장 목록을 불러오는 중입니다...</p></div>
        </div>
      </section>
    </div>
  `;

  const gridContainer = container.querySelector("#closet-grid-container");
  const tabButtons = [...container.querySelectorAll(".tab-btn")];
  const searchInput = container.querySelector("#closet-search-input");
  const sizeButtons = container.querySelectorAll(".grid-size-btn");
  const applyCols = (n) => {
  gridContainer.dataset.cols = String(n);
  gridContainer.style.setProperty("--cols", String(n));
  sizeButtons.forEach(btn => {
    const on = Number(btn.dataset.cols) === n;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", String(on));
      });
  };
  applyCols(loadSavedCols() || defaultCols());
    sizeButtons.forEach(btn => {
    btn.addEventListener("click", () => {
  const n = Number(btn.dataset.cols);
    applyCols(n);
    saveCols(n);
          });
      });
  const sortSelect = container.querySelector("#closet-sort-select");
  let allClothes = [];

  // 카드를 눌러 상세로 갈 때 현재 스크롤 위치를 기억
  gridContainer.addEventListener("click", (e) => {
    if (e.target.closest(".cloth-card")) {
      try { sessionStorage.setItem(SCROLL_KEY, String(window.scrollY)); } catch (err) {}
    }
  });

  // 적용된 필터 칩의 ✕ / 모두 지우기
  container.querySelector("#closet-active-filters").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-clear]");
    if (!btn) return;
    const what = btn.dataset.clear;
    if (what === "category" || what === "all") {
      currentCategoryTab = "전체";
      tabButtons.forEach(tab => {
        const active = tab.dataset.category === "전체";
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
    }
    if (what === "search" || what === "all") searchInput.value = "";
    if (what === "incomplete" || what === "all") {
      onlyIncomplete = false;
      const b = container.querySelector("#closet-incomplete-filter");
      b.classList.remove("active"); b.setAttribute("aria-pressed", "false");
    }
    renderGrid(allClothes, currentCategoryTab, searchInput.value, sortSelect.value, gridContainer, container);
  });

  try {
    // 착용 기록을 못 불러와도 옷장 목록은 보여 준다 (🔥 표시만 빠진다)
    const [clothes, logs] = await Promise.all([
      getClothes(),
      getOutfitLogs().catch(err => {
        console.warn("착용 기록을 불러오지 못해 🔥 표시를 건너뜁니다:", err);
        return [];
      })
    ]);
    allClothes = clothes;
    hotRanks = buildHotRanks(logs, allClothes);
    wearMap = buildWearMap(logs);
    updateOverview(allClothes, container);
    updateCategoryCounts(allClothes, container);
    renderGrid(allClothes, currentCategoryTab, searchInput.value, sortSelect.value, gridContainer, container);
    restoreScroll();
  } catch (error) {
    console.error("옷장 데이터를 가져오는 중 오류:", error);
    gridContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">!</div>
        <h3>데이터를 불러오지 못했습니다</h3>
        <p class="text-muted">${escapeHtml(error.message || "Firebase 연결 상태 또는 보안 규칙을 확인해주세요.")}</p>
        <button type="button" class="btn btn-secondary mt-3" id="closet-reload-button">새로고침</button>
      </div>`;
    container.querySelector("#closet-reload-button")?.addEventListener("click", () => window.location.reload());
    return;
  }

  tabButtons.forEach(button => {
    button.addEventListener("click", () => {
      currentCategoryTab = button.dataset.category;
      tabButtons.forEach(tab => {
        const active = tab === button;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      renderGrid(allClothes, currentCategoryTab, searchInput.value, sortSelect.value, gridContainer, container);
    });
  });

  const incompleteBtn = container.querySelector("#closet-incomplete-filter");
  const syncIncompleteBtn = () => {
    incompleteBtn.classList.toggle("active", onlyIncomplete);
    incompleteBtn.setAttribute("aria-pressed", String(onlyIncomplete));
  };
  syncIncompleteBtn();
  incompleteBtn.addEventListener("click", () => {
    onlyIncomplete = !onlyIncomplete;
    syncIncompleteBtn();
    renderGrid(allClothes, currentCategoryTab, searchInput.value, sortSelect.value, gridContainer, container);
  });

  searchInput.addEventListener("input", () => {
    renderGrid(allClothes, currentCategoryTab, searchInput.value, sortSelect.value, gridContainer, container);
  });
  sortSelect.addEventListener("change", () => {
    renderGrid(allClothes, currentCategoryTab, searchInput.value, sortSelect.value, gridContainer, container);
  });
}

/**
 * 많이 입은 옷 TOP 5 → Map(옷 id -> {rank, count}). 입은 횟수가 HOT_MIN_COUNT 미만이면 제외한다.
 * 집계 규칙(삭제된 옷·모자·기타 제외, 동점 처리)은 wearStats.js 의 getTopWorn 과 같다.
 */
function buildHotRanks(logs, clothes) {
  const ranks = new Map();
  try {
    for (const entry of getTopWorn(logs, clothes, HOT_LIMIT)) {
      if (entry.count >= HOT_MIN_COUNT) {
        ranks.set(entry.cloth.id, { rank: entry.rank, count: entry.count });
      }
    }
  } catch (err) {
    console.warn("🔥 집계 중 오류:", err);
  }
  return ranks;
}

function updateOverview(clothes, container) {
  container.querySelector("#closet-total-count").textContent = clothes.length;
  container.querySelector("#closet-category-count").textContent = new Set(clothes.map(item => item.category).filter(Boolean)).size;
  container.querySelector("#closet-incomplete-count").textContent = clothes.filter(item => !item.thickness).length;
}

function updateCategoryCounts(clothes, container) {
  container.querySelectorAll("[data-count-category]").forEach(countEl => {
    const category = countEl.dataset.countCategory;
    const count = category === "전체" ? clothes.length : clothes.filter(item => item.category === category).length;
    countEl.textContent = count;
  });
}

function renderGrid(clothes, activeCategory, searchText, sortBy, container, pageContainer) {
  const query = searchText.trim().toLocaleLowerCase();
  let filtered = clothes.filter(item => {
    const categoryMatch = activeCategory === "전체" || item.category === activeCategory;
    const searchable = [item.name, item.brand, item.category, item.subcategory, item.color, item.thickness, ...(Array.isArray(item.moods) ? item.moods : [])]
      .filter(Boolean).join(" ").toLocaleLowerCase();
    const detailMatch = !onlyIncomplete || !item.thickness;
    return categoryMatch && detailMatch && (!query || searchable.includes(query));
  });

  filtered = [...filtered].sort((a, b) => {
    if (sortBy === "name") return valueOf(a.name || a.category).localeCompare(valueOf(b.name || b.category), "ko");
    if (sortBy === "brand") return valueOf(a.brand).localeCompare(valueOf(b.brand), "ko") || valueOf(a.name).localeCompare(valueOf(b.name), "ko");
    if (sortBy === "category") return valueOf(a.category).localeCompare(valueOf(b.category), "ko") || valueOf(a.name).localeCompare(valueOf(b.name), "ko");
    if (sortBy === "unworn") return wornSortKey(a) - wornSortKey(b);
    if (sortBy === "most") return (wearMap.get(b.id)?.count || 0) - (wearMap.get(a.id)?.count || 0);
    return 0; // 기본값은 DB에서 반환된 순서를 유지
  });

  pageContainer.querySelector("#closet-result-count").textContent = `${filtered.length} / ${clothes.length}벌`;
  renderActiveFilters(pageContainer, activeCategory, searchText);

  if (filtered.length === 0) {
    const hasQuery = Boolean(query);
    container.innerHTML = `
      <div class="empty-state closet-empty-state">
        <div class="closet-empty-mark" aria-hidden="true">${hasQuery ? "⌕" : "＋"}</div>
        <h3 class="empty-title">${hasQuery ? "검색 결과가 없습니다" : activeCategory === "전체" ? "아직 등록된 옷이 없습니다" : `${escapeHtml(activeCategory)} 카테고리에 옷이 없습니다`}</h3>
        <p class="text-muted text-sm mt-1">${hasQuery ? "다른 검색어를 입력하거나 카테고리를 바꿔보세요." : "자주 입는 옷부터 하나씩 기록해보세요."}</p>
        ${hasQuery ? `<button type="button" class="btn btn-secondary mt-3" id="closet-clear-search">검색 초기화</button>` : `<a href="#/cloth/new" class="btn btn-primary mt-3">＋ 첫 번째 옷 등록하기</a>`}
      </div>`;
    pageContainer.querySelector("#closet-clear-search")?.addEventListener("click", () => {
      pageContainer.querySelector("#closet-search-input").value = "";
      renderGrid(clothes, activeCategory, "", pageContainer.querySelector("#closet-sort-select").value, container, pageContainer);
    });
    return;
  }

  container.innerHTML = `<div class="cloth-grid">${filtered.map(item => {
    const displayName = item.name && item.name.trim() ? item.name : item.category || "이름 없는 옷";
    const brand = item.brand || "";
    const moods = Array.isArray(item.moods) ? item.moods : [];
    const image = item.thumb || "";
    const hot = hotRanks.get(item.id);
    return `
      <a href="#/cloth/${encodeURIComponent(item.id)}" class="cloth-card" title="${escapeHtml(displayName)}">
        <div class="cloth-thumb-wrap">
          ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(displayName)}" class="cloth-thumb${thumbFitClass(image)}"${thumbFitStyle(image)} loading="lazy" onerror="this.style.display='none';this.nextElementSibling.hidden=false">` : ""}
          <div class="closet-image-fallback" ${image ? "hidden" : ""}>NO IMAGE</div>
          ${!item.thickness ? `<span class="badge badge-warning" title="두께 정보가 없어 날씨 추천에서 제외됩니다">정보 부족</span>` : ""}
          ${hot ? `<span class="badge-hot" title="가장 많이 입은 옷 ${hot.rank}위 · ${hot.count}회" aria-label="가장 많이 입은 옷 ${hot.rank}위, ${hot.count}회 착용"><span class="badge-hot-no" aria-hidden="true">No.</span><span class="badge-hot-rank" aria-hidden="true">${hot.rank}</span></span>` : ""}
        </div>
        <div class="cloth-info">
          <p class="cloth-brand${brand ? "" : " closet-no-brand"}"${brand ? "" : ` aria-hidden="true"`}>${brand ? escapeHtml(brand) : "&nbsp;"}</p>
          <h4 class="cloth-name">${escapeHtml(displayName)}</h4>
          ${metaRow(item)}
          <p class="cloth-wear ${wearClass(item.id)}">${wearText(item.id)}</p>
          ${moods.length ? `<div class="cloth-moods">${moods.slice(0, 3).map(mood => `<span class="mood-tag">#${escapeHtml(mood)}</span>`).join("")}${moods.length > 3 ? `<span class="mood-tag-more">+${moods.length - 3}</span>` : ""}</div>` : ""}
        </div>
      </a>`;
  }).join("")}</div>`;
  fitThumbs(container);
}

// 칸 수 버튼용 얇은 선 아이콘: 세로 칸을 n개로 나눈 사각형
function gridIcon(n) {
  const x0 = 3, w = 14;
  const lines = Array.from({ length: n - 1 }, (_, i) => {
    const x = x0 + (w * (i + 1)) / n;
    return `<path d="M${x.toFixed(2)} 3v14"/>`;
  }).join("");
  return `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true"><rect x="3" y="3" width="14" height="14"/>${lines}</svg>`;
}

// ---------------------------------------------------------------------------
// 사진 배경 맞추기
// 쇼핑몰 사진은 흰색·연회색 등 배경이 제각각이라 격자에 놓으면 상자처럼 보인다.
// 사진 가장자리 색을 재서
//  - 단색 밝은 배경(상품 사진)이면: 그 배경이 딱 흰색이 되도록 밝기를 살짝 올린다
//    → CSS의 multiply가 흰색을 크림 매트 색으로 녹여, 모든 옷이 같은 바탕 위에 놓인다
//  - 직접 찍은 사진처럼 배경이 어둡거나 얼룩덜룩하면: 손대지 않고 꽉 채워 보여준다
// 결과는 사진별로 기억해 두어 탭을 바꿀 때 다시 계산하지 않는다.
// ---------------------------------------------------------------------------
const thumbFit = new Map(); // src -> { photo: boolean, lift: number }

function thumbFitClass(src) {
  const fit = thumbFit.get(src);
  return fit ? (fit.photo ? " is-photo" : " is-studio") : "";
}
function thumbFitStyle(src) {
  const fit = thumbFit.get(src);
  return fit && !fit.photo ? ` style="--lift:${fit.lift}"` : "";
}

function fitThumbs(root) {
  root.querySelectorAll("img.cloth-thumb:not(.is-photo):not(.is-studio)").forEach(img => {
    const apply = () => {
      const src = img.getAttribute("src");
      let fit = thumbFit.get(src);
      if (!fit) {
        fit = measureThumb(img);
        if (!fit) return;
        thumbFit.set(src, fit);
      }
      img.classList.add(fit.photo ? "is-photo" : "is-studio");
      if (!fit.photo) img.style.setProperty("--lift", String(fit.lift));
    };
    if (img.complete && img.naturalWidth) apply();
    else img.addEventListener("load", apply, { once: true });
  });
}

function measureThumb(img) {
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
    const studio = mean >= 180 && spread <= 40 && chroma <= 60;
    if (!studio) return { photo: true, lift: 1 };
    // 배경이 확실히 흰색(255)으로 꽉 차도록 살짝 넘치게. 너무 올리면 옷 색이 바래니 1.3배까지만
    const lift = Math.min(1.3, Math.max(1, 260 / mean));
    return { photo: false, lift: Math.round(lift * 100) / 100 };
  } catch (e) {
    return null; // 읽을 수 없는 사진은 기본 모양 그대로
  }
}

// 사진 아래 한 줄 설명: "종류 · ● 색" (기타·미입력은 빼서 군더더기를 줄인다)
function metaRow(item) {
  const kind = item.subcategory && item.subcategory !== "기타" ? item.subcategory
    : item.category && item.category !== "기타" ? item.category : "";
  const color = item.color && item.color !== "기타" ? item.color : "";
  const swatch = color && COLOR_SWATCH[color];
  const parts = [];
  if (kind) parts.push(`<span class="cloth-meta-text">${escapeHtml(kind)}</span>`);
  if (color) parts.push(`<span class="cloth-meta-color">${swatch ? `<span class="cloth-swatch" style="--swatch:${swatch}" aria-hidden="true"></span>` : ""}<span class="cloth-meta-text">${escapeHtml(color)}</span></span>`);
  if (!parts.length) return "";
  return `<div class="cloth-meta-row">${parts.join(`<span class="cloth-meta-dot" aria-hidden="true">·</span>`)}</div>`;
}

function buildWearMap(logs) {
  const map = new Map();
  for (const log of logs || []) {
    for (const id of log.itemIds || []) {
      const cur = map.get(id) || { count: 0, lastDate: null };
      cur.count += 1;
      if (!cur.lastDate || log.wearDate > cur.lastDate) cur.lastDate = log.wearDate;
      map.set(id, cur);
    }
  }
  return map;
}

function daysSinceWorn(id) {
  const w = wearMap.get(id);
  if (!w || !w.lastDate) return null;
  try { return diffDays(getKstDateString(), w.lastDate); } catch (e) { return null; }
}

// 오래 안 입은 순: 한 번도 안 입은 옷이 가장 먼저
function wornSortKey(item) {
  const d = daysSinceWorn(item.id);
  return d === null ? -Infinity : -d;
}

function wearText(id) {
  const w = wearMap.get(id);
  const d = daysSinceWorn(id);
  if (!w || d === null) return "아직 안 입음";
  const when = d <= 0 ? "오늘" : d === 1 ? "어제" : `${d}일 전`;
  return `${when} 착용 · ${w.count}회`;
}

function wearClass(id) {
  const d = daysSinceWorn(id);
  if (d === null) return "is-unworn";
  return d >= 30 ? "is-stale" : "";
}

function renderActiveFilters(pageContainer, activeCategory, searchText) {
  const box = pageContainer.querySelector("#closet-active-filters");
  const chips = [];
  if (activeCategory !== "전체") chips.push({ key: "category", label: activeCategory });
  if (searchText.trim()) chips.push({ key: "search", label: `“${searchText.trim()}”` });
  if (onlyIncomplete) chips.push({ key: "incomplete", label: "정보 부족만" });
  // 카테고리만 골랐을 때는 위 탭 밑줄이 이미 보여주므로 칩을 따로 띄우지 않는다
  if (!chips.length || (chips.length === 1 && chips[0].key === "category")) { box.innerHTML = ""; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = chips.map(c => `<button type="button" class="filter-chip" data-clear="${c.key}" aria-label="${escapeHtml(c.label)} 필터 해제">${escapeHtml(c.label)} <span aria-hidden="true">✕</span></button>`).join("")
    + (chips.length > 1 ? `<button type="button" class="filter-chip-clear" data-clear="all">모두 지우기</button>` : "");
}

function restoreScroll() {
  try {
    const y = Number(sessionStorage.getItem(SCROLL_KEY));
    sessionStorage.removeItem(SCROLL_KEY);
    if (y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
  } catch (e) {}
}

function valueOf(value) {
  return String(value || "").toLocaleLowerCase();
}

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
