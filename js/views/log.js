/**
 * views/log.js
 * 착용 기록 화면 (3단계)
 * - 날짜 내림차순 리스트: 날짜(세리프) / 입은 옷 썸네일 / 무드 라벨 / 날씨 요약
 * - 이미 삭제된 옷의 ID는 "삭제된 옷"으로 표시
 * - 기록 삭제(취소)
 * - 추천과 별개로 실제 입은 옷을 직접 골라 날짜별로 기록
 * - 날짜별 블로그 메모(한 줄 코멘트 / 곁다리)와 주간 블로그 초안 복사
 */

import { getClothes, getOutfitLogs, saveOutfitLog, deleteOutfitLog, saveOutfitLogMemo } from "../db.js";
import { weekStart, weekLabel, weekRangeText, logsInWeek, addDays, buildWeeklyDraft } from "../blogExport.js";
import { fetchTodayWeather } from "../weather.js";
import { getKstDateString, formatLogDate } from "../dateUtil.js";
import { recordSwitch } from "../recordSwitch.js";
import { CATEGORIES, MANUAL_LOG_LABEL } from "../config.js";
import { getTopWorn, getCurrentSeason, DEFAULT_EXCLUDED_CATEGORIES } from "../wearStats.js";

export async function renderLogView(container) {
  const todayStr = getKstDateString();

  container.innerHTML = `
    <div class="log-page">
      ${recordSwitch("log")}
      <div class="page-header">
        <div>
          <h1 class="page-title">착용 기록</h1>
          <p class="page-subtitle text-muted">날짜별로 입었던 데일리룩 아카이브</p>
        </div>
        <div class="header-actions">
          <button type="button" id="btn-toggle-manual-log" class="btn btn-primary btn-sm">직접 기록하기</button>
          <a href="#/closet" class="btn btn-secondary btn-sm">옷장 보기</a>
        </div>
      </div>

      <div id="manual-log-panel" class="manual-log-panel" style="display: none;"></div>

      <div id="blog-week-container"></div>

      <div id="top-worn-container"></div>

      <div id="log-list-container">
        <div class="loading-state">
          <div class="spinner"></div>
          <p class="mt-2 text-sm text-muted">착용 기록을 불러오는 중입니다...</p>
        </div>
      </div>
    </div>
  `;

  const topWornContainer = container.querySelector("#top-worn-container");
  const blogWeekContainer = container.querySelector("#blog-week-container");
  const listContainer = container.querySelector("#log-list-container");
  const panel = container.querySelector("#manual-log-panel");
  const toggleBtn = container.querySelector("#btn-toggle-manual-log");

  let clothes = [];
  let logs = [];

  try {
    [clothes, logs] = await Promise.all([getClothes(), getOutfitLogs()]);
  } catch (err) {
    console.error("착용 기록 로드 실패:", err);
    listContainer.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-title">착용 기록을 불러오지 못했습니다</h3>
        <p class="text-muted text-sm mt-1">${escapeHtml(err.message || "Firebase 연결 상태를 확인해주세요.")}</p>
        <button class="btn btn-secondary mt-3" onclick="window.location.reload()">새로고침</button>
      </div>
    `;
    return;
  }

  const clothMap = new Map(clothes.map(c => [c.id, c]));

  let currentPeriod = "30d";

  // ----- 가장 많이 입은 옷 TOP 5 -----
  function renderTopWorn() {
    if (!topWornContainer) return;

    if (logs.length === 0) {
      topWornContainer.innerHTML = "";
      return;
    }

    const seasonInfo = getCurrentSeason(todayStr);
    const topItems = getTopWorn(logs, clothes, 5, DEFAULT_EXCLUDED_CATEGORIES, currentPeriod, todayStr);

    let subtitle = "최근 30일 기준 (모자·기타 제외)";
    if (currentPeriod === "season") {
      subtitle = `이번 계절(${seasonInfo.season}) 기준 (모자·기타 제외)`;
    } else if (currentPeriod === "all") {
      subtitle = "전체 착용 기록 기준 (모자·기타 제외)";
    }

    topWornContainer.innerHTML = `
      <section class="top-worn-card" aria-label="가장 많이 입은 옷 TOP 5">
        <div class="top-worn-header">
          <div class="top-worn-title-wrap">
            <h2 class="top-worn-title">가장 많이 입은 옷 TOP 5</h2>
            <span class="top-worn-subtitle">${escapeHtml(subtitle)}</span>
          </div>
          <div class="top-worn-periods" role="tablist" aria-label="통계 기간 선택">
            <button type="button" class="top-worn-period-btn ${currentPeriod === "30d" ? "active" : ""}" data-period="30d">최근 30일</button>
            <button type="button" class="top-worn-period-btn ${currentPeriod === "season" ? "active" : ""}" data-period="season">이번 계절 (${seasonInfo.season})</button>
            <button type="button" class="top-worn-period-btn ${currentPeriod === "all" ? "active" : ""}" data-period="all">전체</button>
          </div>
        </div>

        ${topItems.length === 0 ? `
          <div class="top-worn-empty-period">
            <p class="text-sm text-muted">선택한 기간 동안의 착용 기록이 없습니다.</p>
          </div>
        ` : `
          <div class="top-worn-list" role="list">
            ${topItems.map(item => {
              const label = item.cloth.name ? item.cloth.name.trim() : (item.cloth.category || "옷");
              const percent = Math.min(100, Math.max(0, Math.round(item.ratio * 100)));
              return `
                <a href="#/cloth/${escapeHtml(item.cloth.id)}" class="top-worn-item" role="listitem">
                  <span class="top-worn-rank">${item.rank}</span>
                  <img class="top-worn-thumb" src="${escapeHtml(item.cloth.thumb || "")}" alt="${escapeHtml(label)}" loading="lazy" />
                  <div class="top-worn-content">
                    <div class="top-worn-row-main">
                      <span class="top-worn-name">${escapeHtml(label)}</span>
                      <span class="top-worn-count">${item.count}회</span>
                    </div>
                    <div class="top-worn-bar-track">
                      <div class="top-worn-bar-fill" style="width: ${percent}%;"></div>
                    </div>
                    <div class="top-worn-meta">
                      <span class="top-worn-date">마지막 착용: ${escapeHtml(formatLogDate(item.lastDate))}</span>
                    </div>
                  </div>
                </a>
              `;
            }).join("")}
          </div>
        `}
      </section>
    `;
  }

  topWornContainer.addEventListener("click", (e) => {
    const btn = e.target.closest(".top-worn-period-btn");
    if (!btn) return;
    const period = btn.getAttribute("data-period");
    if (period && period !== currentPeriod) {
      currentPeriod = period;
      renderTopWorn();
    }
  });

  // ----- 블로그 주간 초안 -----
  const thisMonday = weekStart(todayStr);
  let blogMonday = thisMonday;

  function renderBlogWeek() {
    if (!blogWeekContainer) return;
    if (logs.length === 0) {
      blogWeekContainer.innerHTML = "";
      return;
    }

    const weekLogs = logsInWeek(logs, blogMonday);
    const byDate = new Map(weekLogs.map(log => [log.wearDate, log]));
    const days = ["월", "화", "수", "목", "금", "토", "일"].map((ko, i) => {
      const date = addDays(blogMonday, i);
      const log = byDate.get(date);
      const state = !log ? "none" : (log.blogMemo || log.blogSide) ? "memo" : "worn";
      return { ko, state };
    });
    const memoCount = weekLogs.filter(l => l.blogMemo).length;
    const sideCount = weekLogs.filter(l => l.blogSide).length;

    blogWeekContainer.innerHTML = `
      <section class="blog-week-card" aria-label="블로그 주간 초안">
        <div class="blog-week-header">
          <h2 class="top-worn-title">블로그 주간 초안</h2>
          <div class="blog-week-nav">
            <button type="button" class="blog-week-arrow" data-week="-1" aria-label="이전 주">‹</button>
            <span class="blog-week-label">${escapeHtml(weekLabel(blogMonday))}<small>${escapeHtml(weekRangeText(blogMonday))}</small></span>
            <button type="button" class="blog-week-arrow" data-week="1" aria-label="다음 주" ${blogMonday >= thisMonday ? "disabled" : ""}>›</button>
          </div>
        </div>
        <div class="blog-week-days">
          ${days.map(d => `<span class="blog-week-day is-${d.state}" title="${d.state === "none" ? "기록 없음" : d.state === "memo" ? "메모 있음" : "메모 없음"}">${d.ko}</span>`).join("")}
        </div>
        <div class="blog-week-actions">
          <span class="text-xs text-muted">기록 ${weekLogs.length}일 · 메모 ${memoCount}일${sideCount ? ` · 곁다리 ${sideCount}` : ""}</span>
          <button type="button" id="btn-copy-week" class="btn btn-primary btn-sm" ${weekLogs.length === 0 ? "disabled" : ""}>초안 복사</button>
        </div>
        <p class="text-xs text-muted blog-week-hint">기록마다 아래 "메모"로 한 줄 코멘트를 남겨두면 초안에 같이 들어가요.</p>
        <textarea class="form-control blog-week-fallback" readonly style="display:none;"></textarea>
      </section>
    `;
  }

  blogWeekContainer.addEventListener("click", async (e) => {
    const arrow = e.target.closest(".blog-week-arrow");
    if (arrow && !arrow.disabled) {
      blogMonday = addDays(blogMonday, Number(arrow.getAttribute("data-week")) * 7);
      if (blogMonday > thisMonday) blogMonday = thisMonday;
      renderBlogWeek();
      return;
    }

    const copyBtn = e.target.closest("#btn-copy-week");
    if (!copyBtn || copyBtn.disabled) return;
    const draft = buildWeeklyDraft(logsInWeek(logs, blogMonday), clothMap, blogMonday);
    try {
      await navigator.clipboard.writeText(draft);
      copyBtn.textContent = "복사됨 ✓";
      setTimeout(() => { copyBtn.textContent = "초안 복사"; }, 2000);
    } catch (_) {
      // 클립보드를 못 쓰면 직접 복사할 수 있게 보여준다
      const ta = blogWeekContainer.querySelector(".blog-week-fallback");
      ta.value = draft;
      ta.style.display = "block";
      ta.focus();
      ta.select();
    }
  });

  // ----- 기록 리스트 -----
  function renderList() {
    renderTopWorn();
    renderBlogWeek();

    if (logs.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state">
          <h3 class="empty-title">기록된 착용 내역이 없습니다</h3>
          <p class="text-muted text-sm mt-1">오늘의 코디에서 "입었어요"를 누르거나, 위의 "직접 기록하기"로 입은 옷을 남겨보세요.</p>
          <a href="#/today" class="btn btn-primary mt-3">오늘의 코디 확인하기</a>
        </div>
      `;
      return;
    }

    listContainer.innerHTML = `
      <div class="log-list">
        ${logs.map(log => {
          const items = log.itemIds.map(id => ({ id, cloth: clothMap.get(id) || null }));
          const names = items.map(({ cloth }) => (cloth ? (cloth.name || cloth.category) : "삭제된 옷"));

          return `
            <div class="log-entry-item" data-date="${escapeHtml(log.wearDate)}">
              <div class="log-date-col">
                <div class="log-date-text">${escapeHtml(formatLogDate(log.wearDate))}</div>
              </div>

              <div class="log-content-col">
                <div class="log-thumbs-row">
                  ${items.map(({ id, cloth }) => cloth ? `
                    <a href="#/cloth/${escapeHtml(id)}" class="log-thumb-link" title="${escapeHtml(cloth.name || cloth.category)}">
                      <img class="log-thumb-compact" src="${cloth.thumb}" alt="${escapeHtml(cloth.name || cloth.category)}" loading="lazy" />
                    </a>
                  ` : `
                    <div class="log-thumb-compact log-thumb-deleted" title="삭제된 옷">삭제된 옷</div>
                  `).join("")}
                </div>

                <div class="log-details-wrap">
                  ${log.moodLabel ? `<span class="log-mood-text">${escapeHtml(log.moodLabel)}</span>` : ""}
                  ${log.weatherSummary ? `<span class="log-weather-text">${escapeHtml(log.weatherSummary)}</span>` : ""}
                  <span class="log-item-names" title="${escapeHtml(names.join(" + "))}">${names.map(escapeHtml).join(" + ")}</span>
                  ${log.blogMemo ? `<span class="log-blog-memo">📝 ${escapeHtml(log.blogMemo)}</span>` : ""}
                  ${log.blogSide ? `<span class="log-blog-memo">＋ ${escapeHtml(log.blogSide)}</span>` : ""}
                </div>
              </div>

              <div class="log-entry-actions">
                <button type="button" class="btn btn-secondary btn-sm btn-log-memo" data-date="${escapeHtml(log.wearDate)}">${log.blogMemo || log.blogSide ? "메모 수정" : "메모"}</button>
                <button type="button" class="btn btn-secondary btn-sm btn-log-delete" data-date="${escapeHtml(log.wearDate)}">기록 삭제</button>
              </div>

              <div class="log-memo-editor" data-date="${escapeHtml(log.wearDate)}" style="display: none;">
                <input type="text" class="form-control form-control-sm log-memo-input" maxlength="300"
                  placeholder="한 줄 코멘트 (예: 오늘은 복싱선수 룩.)" value="${escapeHtml(log.blogMemo || "")}" />
                <input type="text" class="form-control form-control-sm log-side-input" maxlength="300"
                  placeholder="곁다리 (선택, 예: 9060 케어 해줬다)" value="${escapeHtml(log.blogSide || "")}" />
                <div class="log-memo-buttons">
                  <button type="button" class="btn btn-secondary btn-sm btn-memo-cancel">닫기</button>
                  <button type="button" class="btn btn-primary btn-sm btn-memo-save">저장</button>
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  listContainer.addEventListener("click", async (e) => {
    // 블로그 메모 열기 / 닫기 / 저장
    const memoBtn = e.target.closest(".btn-log-memo");
    if (memoBtn) {
      const editor = listContainer.querySelector(`.log-memo-editor[data-date="${memoBtn.getAttribute("data-date")}"]`);
      if (editor) {
        const open = editor.style.display === "none";
        editor.style.display = open ? "flex" : "none";
        if (open) editor.querySelector(".log-memo-input").focus();
      }
      return;
    }
    if (e.target.closest(".btn-memo-cancel")) {
      e.target.closest(".log-memo-editor").style.display = "none";
      return;
    }
    const memoSave = e.target.closest(".btn-memo-save");
    if (memoSave) {
      const editor = memoSave.closest(".log-memo-editor");
      const date = editor.getAttribute("data-date");
      const memo = {
        blogMemo: editor.querySelector(".log-memo-input").value,
        blogSide: editor.querySelector(".log-side-input").value
      };
      memoSave.disabled = true;
      memoSave.textContent = "저장 중...";
      try {
        await saveOutfitLogMemo(date, memo);
        logs = logs.map(log => log.wearDate === date
          ? { ...log, blogMemo: memo.blogMemo.trim(), blogSide: memo.blogSide.trim() }
          : log);
        renderList();
      } catch (err) {
        console.error("메모 저장 실패:", err);
        alert("메모를 저장하지 못했습니다: " + (err.message || "다시 시도해주세요."));
        memoSave.disabled = false;
        memoSave.textContent = "저장";
      }
      return;
    }

    const delBtn = e.target.closest(".btn-log-delete");
    if (!delBtn) return;

    const date = delBtn.getAttribute("data-date");
    if (!confirm(`${formatLogDate(date)} 착용 기록을 삭제할까요?`)) return;

    delBtn.disabled = true;
    try {
      await deleteOutfitLog(date);
      logs = logs.filter(log => log.wearDate !== date);
      renderList();
    } catch (err) {
      console.error("기록 삭제 실패:", err);
      alert("기록을 삭제하지 못했습니다: " + (err.message || "다시 시도해주세요."));
      delBtn.disabled = false;
    }
  });

  // ----- 직접 기록하기 패널 -----
  const picker = { selected: new Set(), category: "전체", date: todayStr };

  // 옷 격자만 따로 그린다. 카테고리를 바꿔도 탭 줄은 그대로 두어서
  // 모바일에서 옆으로 밀어둔 탭 위치가 처음으로 돌아가지 않게 한다.
  function renderPickGrid() {
    const visible = picker.category === "전체"
      ? clothes
      : clothes.filter(c => c.category === picker.category);

    return `
      ${visible.length === 0 ? `
        <p class="text-sm text-muted mt-3">이 카테고리에는 옷이 없어요.</p>
      ` : `
        <div class="pick-grid">
          ${visible.map(c => {
            const label = c.name || c.category;
            const isSel = picker.selected.has(c.id);
            return `
              <button type="button" class="pick-item ${isSel ? "selected" : ""}" data-id="${escapeHtml(c.id)}" aria-pressed="${isSel}">
                <img src="${c.thumb}" alt="${escapeHtml(label)}" loading="lazy" />
                <span class="pick-check">✓</span>
                <span class="pick-item-name">${escapeHtml(label)}</span>
              </button>
            `;
          }).join("")}
        </div>
      `}
    `;
  }

  function renderPanel() {
    if (clothes.length === 0) {
      panel.innerHTML = `
        <p class="text-sm text-muted">옷장에 등록된 옷이 없어요. 옷을 먼저 등록해주세요.</p>
        <a href="#/cloth/new" class="btn btn-primary btn-sm mt-3">+ 옷 등록하기</a>
      `;
      return;
    }

    panel.innerHTML = `
      <div class="manual-log-row">
        <div class="form-group manual-log-date">
          <label for="manual-log-date" class="form-label">입은 날짜</label>
          <input type="date" id="manual-log-date" class="form-control" value="${escapeHtml(picker.date)}" max="${todayStr}" />
        </div>
        <p class="text-xs text-muted manual-log-hint">추천과 다르게 입었다면 실제로 입은 옷을 골라 기록하세요. 같은 날짜에 기록이 있으면 새 기록으로 바뀝니다.</p>
      </div>

      <div class="category-tabs manual-log-tabs" role="tablist">
        ${["전체", ...CATEGORIES].map(cat => `
          <button type="button" class="tab-btn ${picker.category === cat ? "active" : ""}" data-category="${cat}">${cat}</button>
        `).join("")}
      </div>

      <div id="manual-log-grid">${renderPickGrid()}</div>

      <div class="manual-log-actions">
        <div class="picked-tray" id="manual-log-picked">${renderPickedTray()}</div>
        <div class="actions-right">
          <button type="button" id="btn-manual-cancel" class="btn btn-secondary btn-sm">닫기</button>
          <button type="button" id="btn-manual-save" class="btn btn-primary btn-sm" ${picker.selected.size === 0 ? "disabled" : ""}>이 옷으로 기록</button>
        </div>
      </div>
    `;
  }

  // 고른 옷을 아래 줄에 작은 사진으로 보여준다 (사진을 누르면 선택 해제)
  const REMOVE_ICON = `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

  function renderPickedTray() {
    const ids = Array.from(picker.selected).sort((a, b) =>
      CATEGORIES.indexOf(clothMap.get(a)?.category) - CATEGORIES.indexOf(clothMap.get(b)?.category));
    return `
      <span class="text-sm text-muted picked-count" id="manual-log-count">${picker.selected.size}벌 선택</span>
      ${ids.length ? `
        <div class="picked-strip">
          ${ids.map(id => {
            const c = clothMap.get(id);
            if (!c) return "";
            const label = c.name || c.category;
            return `
              <button type="button" class="picked-thumb" data-unpick="${escapeHtml(id)}" title="${escapeHtml(label)} 빼기" aria-label="${escapeHtml(label)} 선택 해제">
                <img src="${c.thumb}" alt="" />
                <span class="picked-remove">${REMOVE_ICON}</span>
              </button>
            `;
          }).join("")}
        </div>
      ` : ""}
    `;
  }

  function refreshPicked() {
    panel.querySelector("#manual-log-picked").innerHTML = renderPickedTray();
    panel.querySelector("#btn-manual-save").disabled = picker.selected.size === 0;
  }

  function openPanel() {
    picker.selected = new Set();
    picker.category = "전체";
    picker.date = getKstDateString();
    renderPanel();
    panel.style.display = "block";
    toggleBtn.textContent = "기록 창 닫기";
  }

  function closePanel() {
    panel.style.display = "none";
    toggleBtn.textContent = "직접 기록하기";
  }

  toggleBtn.addEventListener("click", () => {
    if (panel.style.display === "none") openPanel();
    else closePanel();
  });

  panel.addEventListener("change", (e) => {
    if (e.target.id === "manual-log-date") {
      const value = e.target.value;
      // 비어 있거나 미래 날짜면 오늘로 되돌린다
      picker.date = value && value <= getKstDateString() ? value : getKstDateString();
      e.target.value = picker.date;
    }
  });

  panel.addEventListener("click", async (e) => {
    const tab = e.target.closest(".tab-btn");
    if (tab) {
      picker.category = tab.getAttribute("data-category");
      panel.querySelectorAll(".manual-log-tabs .tab-btn").forEach(btn => {
        btn.classList.toggle("active", btn === tab);
      });
      panel.querySelector("#manual-log-grid").innerHTML = renderPickGrid();
      // 누른 탭이 화면 가장자리에 걸려 있으면 살짝 밀어서 다 보이게
      const strip = tab.parentElement;
      const left = tab.offsetLeft - strip.offsetLeft;
      if (left < strip.scrollLeft || left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
        strip.scrollTo({ left: Math.max(0, left - (strip.clientWidth - tab.offsetWidth) / 2), behavior: "smooth" });
      }
      return;
    }

    const pick = e.target.closest(".pick-item");
    if (pick) {
      const id = pick.getAttribute("data-id");
      if (picker.selected.has(id)) picker.selected.delete(id);
      else picker.selected.add(id);

      pick.classList.toggle("selected", picker.selected.has(id));
      pick.setAttribute("aria-pressed", String(picker.selected.has(id)));
      refreshPicked();
      return;
    }

    const unpick = e.target.closest(".picked-thumb");
    if (unpick) {
      const id = unpick.getAttribute("data-unpick");
      picker.selected.delete(id);
      const gridItem = Array.from(panel.querySelectorAll(".pick-item")).find(el => el.getAttribute("data-id") === id);
      if (gridItem) {
        gridItem.classList.remove("selected");
        gridItem.setAttribute("aria-pressed", "false");
      }
      refreshPicked();
      return;
    }

    if (e.target.closest("#btn-manual-cancel")) {
      closePanel();
      return;
    }

    const saveBtn = e.target.closest("#btn-manual-save");
    if (saveBtn) {
      await saveManualLog(saveBtn);
    }
  });

  async function saveManualLog(saveBtn) {
    const date = picker.date;
    const existing = logs.find(log => log.wearDate === date);

    if (existing && !confirm(`${formatLogDate(date)}에는 이미 기록이 있어요. 지금 고른 옷으로 바꿀까요?`)) {
      return;
    }

    // 카테고리 순서(아우터 → 이너 → ...)로 정렬해 저장
    const itemIds = Array.from(picker.selected).sort((a, b) => {
      const ca = CATEGORIES.indexOf(clothMap.get(a)?.category);
      const cb = CATEGORIES.indexOf(clothMap.get(b)?.category);
      return ca - cb;
    });

    saveBtn.disabled = true;
    saveBtn.textContent = "기록 중...";

    try {
      // 오늘 날짜로 기록할 때만 오늘 날씨를 함께 남긴다 (실패해도 기록은 저장)
      let weatherSummary = "";
      if (date === getKstDateString()) {
        const weather = await fetchTodayWeather();
        if (weather.ok) weatherSummary = weather.summary;
      }

      const entry = { wearDate: date, itemIds, weatherSummary, moodLabel: MANUAL_LOG_LABEL };
      await saveOutfitLog(entry);

      // 같은 날짜를 다시 기록해도 블로그 메모는 남아 있다 (db.js에서 merge 저장)
      if (existing) {
        entry.blogMemo = existing.blogMemo || "";
        entry.blogSide = existing.blogSide || "";
      }
      logs = [entry, ...logs.filter(log => log.wearDate !== date)]
        .sort((a, b) => (a.wearDate < b.wearDate ? 1 : a.wearDate > b.wearDate ? -1 : 0));
      renderList();
      closePanel();
    } catch (err) {
      console.error("직접 기록 실패:", err);
      alert("기록을 저장하지 못했습니다: " + (err.message || "다시 시도해주세요."));
      saveBtn.disabled = false;
      saveBtn.textContent = "이 옷으로 기록";
    }
  }

  renderList();
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
