/**
 * views/pack.js
 * 짐 챙기기: 여행·출장·알바로 집을 떠날 때 가져갈 옷 목록
 * - #/pack            목록 (챙기는 중·가 있는 중 / 다녀온 기록)
 * - #/pack/new        새 목록 만들기
 * - #/pack/{id}       챙긴 옷 체크하기
 * - #/pack/{id}/edit  목록 수정
 */

import {
  getClothes, getPackingLists, getPackingList, addPackingList,
  updatePackingList, setItemPacked, setPackingDone, deletePackingList
} from "../db.js";
import { CATEGORIES, PACK_KINDS } from "../config.js";
import { getKstDateString, diffDays, formatLogDate } from "../dateUtil.js";
import { recordSwitch } from "../recordSwitch.js";

const CHECK_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const REMOVE_ICON = `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

const LOADING = `<div class="loading-state"><div class="spinner"></div><p class="mt-2 text-sm text-muted">짐 목록을 불러오는 중입니다...</p></div>`;

/* ----- 공통 ----- */

function errorState(err) {
  return `
    <div class="empty-state">
      <h3 class="empty-title">짐 목록을 불러오지 못했습니다</h3>
      <p class="text-muted text-sm mt-1">${escapeHtml(err.message || "Firebase 연결 상태를 확인해주세요.")}</p>
      <button type="button" class="btn btn-secondary mt-3" onclick="window.location.reload()">새로고침</button>
    </div>`;
}

const NOT_FOUND = `
  <div class="empty-state">
    <h3 class="empty-title">없는 짐 목록이에요</h3>
    <p class="text-muted text-sm mt-1">이미 삭제했거나 주소가 잘못됐어요.</p>
    <a href="#/pack" class="btn btn-secondary mt-3">짐 목록으로</a>
  </div>`;

function dateRange(list) {
  if (!list.startDate && !list.endDate) return "날짜 미정";
  if (!list.startDate) return `~ ${formatLogDate(list.endDate)}`;
  if (!list.endDate) return `${formatLogDate(list.startDate)} ~`;
  if (list.startDate === list.endDate) return formatLogDate(list.startDate);
  return `${formatLogDate(list.startDate)} ~ ${formatLogDate(list.endDate)}`;
}

function statusText(list, today) {
  if (list.done) return "다녀옴";
  if (!list.startDate) return "준비 중";
  const left = diffDays(list.startDate, today);
  if (left > 0) return `D-${left}`;
  if (left === 0) return "오늘 출발";
  if (list.endDate && list.endDate < today) return "돌아올 날 지남";
  return "가 있는 중";
}

function countText(list) {
  const total = list.itemIds.length;
  if (total === 0) return "아직 고른 옷이 없어요";
  if (list.done) return `${list.packedIds.length}벌 가져감`;
  return list.packedIds.length === total ? `${total}벌 다 챙겼어요` : `${total}벌 중 ${list.packedIds.length}벌 챙김`;
}

function meter(list) {
  const total = list.itemIds.length;
  const percent = total ? Math.round((list.packedIds.length / total) * 100) : 0;
  return `<div class="pack-meter" aria-hidden="true"><span style="width:${percent}%"></span></div>`;
}

const clothLabel = (cloth) => (cloth ? cloth.name || cloth.category : "삭제된 옷");

function byCategory(clothMap) {
  const order = (id) => {
    const i = CATEGORIES.indexOf(clothMap.get(id)?.category);
    return i < 0 ? CATEGORIES.length : i;
  };
  return (a, b) => order(a) - order(b);
}

/* ----- 목록 ----- */

export async function renderPackListView(container) {
  container.innerHTML = `
    <div class="pack-page">
      ${recordSwitch("pack")}
      <div class="page-header">
        <div>
          <h1 class="page-title">짐 챙기기</h1>
          <p class="page-subtitle text-muted">집을 떠날 때 가져갈 옷을 정하고, 가방에 넣으면서 체크하세요</p>
        </div>
        <div class="header-actions">
          <a href="#/pack/new" class="btn btn-primary btn-sm">새 목록 만들기</a>
        </div>
      </div>
      <div class="pack-body">${LOADING}</div>
    </div>`;
  const body = container.querySelector(".pack-body");

  let clothes, lists;
  try {
    [clothes, lists] = await Promise.all([getClothes(), getPackingLists()]);
  } catch (err) {
    console.error("짐 목록 로드 실패:", err);
    body.innerHTML = errorState(err);
    return;
  }

  if (lists.length === 0) {
    body.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-title">아직 만든 짐 목록이 없습니다</h3>
        <p class="text-muted text-sm mt-1">가져가야겠다 싶은 옷을 미리 담아두면, 짐 쌀 때 빠뜨리지 않아요.</p>
        <a href="#/pack/new" class="btn btn-primary mt-3">첫 목록 만들기</a>
      </div>`;
    return;
  }

  const today = getKstDateString();
  const clothMap = new Map(clothes.map((c) => [c.id, c]));
  // 진행 중은 떠나는 날이 빠른 순(날짜 미정은 뒤로), 다녀온 기록은 최근 순
  const open = lists.filter((l) => !l.done)
    .sort((a, b) => (a.startDate || "9999").localeCompare(b.startDate || "9999"));
  const past = lists.filter((l) => l.done)
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));

  const card = (list) => {
    const shown = (list.done ? list.packedIds : list.itemIds).slice().sort(byCategory(clothMap));
    return `
      <a href="#/pack/${encodeURIComponent(list.id)}" class="pack-card">
        <div class="pack-card-top">
          <span class="pack-kind">${escapeHtml(list.kind)}</span>
          <span class="pack-status">${statusText(list, today)}</span>
        </div>
        <h3 class="pack-card-title">${escapeHtml(list.title)}</h3>
        <p class="pack-card-date">${escapeHtml(dateRange(list))}</p>
        ${shown.length ? `
          <div class="pack-card-thumbs">
            ${shown.slice(0, 6).map((id) => {
              const cloth = clothMap.get(id);
              return cloth
                ? `<img src="${escapeHtml(cloth.thumb)}" alt="${escapeHtml(clothLabel(cloth))}" loading="lazy" />`
                : `<span class="pack-thumb-empty" title="삭제된 옷"></span>`;
            }).join("")}
            ${shown.length > 6 ? `<span class="pack-card-more">+${shown.length - 6}</span>` : ""}
          </div>` : ""}
        <div class="pack-card-foot">
          ${list.done ? "" : meter(list)}
          <span class="pack-count">${countText(list)}</span>
        </div>
      </a>`;
  };

  const section = (title, items) => items.length ? `
    <section class="pack-section">
      <h2 class="pack-section-title">${title}</h2>
      <div class="pack-cards">${items.map(card).join("")}</div>
    </section>` : "";

  body.innerHTML = section("진행 중", open) + section("다녀온 기록", past);
}

/* ----- 체크 화면 ----- */

export async function renderPackDetailView(container, { id }) {
  container.innerHTML = `<div class="pack-page">${LOADING}</div>`;
  const page = container.querySelector(".pack-page");

  let clothes, list;
  try {
    [clothes, list] = await Promise.all([getClothes(), getPackingList(id)]);
  } catch (err) {
    console.error("짐 목록 로드 실패:", err);
    page.innerHTML = errorState(err);
    return;
  }
  if (!list) {
    page.innerHTML = NOT_FOUND;
    return;
  }

  const clothMap = new Map(clothes.map((c) => [c.id, c]));
  const packed = new Set(list.packedIds);
  const editHref = `#/pack/${encodeURIComponent(id)}/edit`;

  // 카테고리별 묶음 (삭제된 옷은 맨 뒤)
  const groups = [...CATEGORIES, "삭제된 옷"]
    .map((name) => ({ name, ids: list.itemIds.filter((itemId) => (clothMap.get(itemId)?.category || "삭제된 옷") === name) }))
    .filter((g) => g.ids.length);

  const row = (itemId) => {
    const cloth = clothMap.get(itemId);
    const on = packed.has(itemId);
    const meta = cloth ? [cloth.subcategory, cloth.color].filter((v) => v && v !== "기타").join(" · ") : "";
    return `
      <button type="button" class="pack-item ${on ? "is-packed" : ""}" role="checkbox" aria-checked="${on}" data-id="${escapeHtml(itemId)}">
        <span class="pack-box">${CHECK_ICON}</span>
        ${cloth ? `<img class="pack-item-img" src="${escapeHtml(cloth.thumb)}" alt="" loading="lazy" />` : `<span class="pack-item-img"></span>`}
        <span class="pack-item-text">
          <span class="pack-item-name">${escapeHtml(clothLabel(cloth))}</span>
          ${meta ? `<span class="pack-item-meta">${escapeHtml(meta)}</span>` : ""}
        </span>
      </button>`;
  };

  function renderSummary() {
    const now = { ...list, packedIds: [...packed] };
    page.querySelector("#pack-summary").innerHTML = `${meter(now)}<span class="pack-count" aria-live="polite">${countText(now)}</span>`;
    page.querySelector("#pack-status").textContent = statusText(list, getKstDateString());
    page.querySelector("#btn-pack-done").textContent = list.done ? "다시 진행 중으로" : "다녀왔어요";
  }

  page.innerHTML = `
    <a href="#/pack" class="btn-back">← 짐 목록으로</a>
    <div class="page-header pack-detail-header">
      <div>
        <p class="pack-detail-eyebrow"><span class="pack-kind">${escapeHtml(list.kind)}</span><span class="pack-status" id="pack-status"></span></p>
        <h1 class="page-title">${escapeHtml(list.title)}</h1>
        <p class="page-subtitle text-muted">${escapeHtml(dateRange(list))}</p>
      </div>
      <div class="header-actions">
        <a href="${editHref}" class="btn btn-secondary btn-sm">옷·내용 수정</a>
        <button type="button" id="btn-pack-done" class="btn btn-primary btn-sm"></button>
      </div>
    </div>

    <div class="pack-summary" id="pack-summary"></div>

    ${list.memo ? `
      <section class="pack-memo">
        <h2>옷 말고 챙길 것</h2>
        <p>${escapeHtml(list.memo)}</p>
      </section>` : ""}

    ${groups.length ? groups.map((g) => `
      <section class="pack-group">
        <h2 class="pack-group-title">${g.name} <span>${g.ids.length}</span></h2>
        <div class="pack-items">${g.ids.map(row).join("")}</div>
      </section>`).join("") : `
      <div class="empty-state">
        <h3 class="empty-title">아직 고른 옷이 없습니다</h3>
        <a href="${editHref}" class="btn btn-primary mt-3">가져갈 옷 고르기</a>
      </div>`}

    <div class="pack-detail-foot">
      <button type="button" id="btn-pack-delete" class="btn btn-danger btn-sm">목록 삭제</button>
    </div>`;
  renderSummary();

  function showPacked(item, on) {
    if (on) packed.add(item.dataset.id);
    else packed.delete(item.dataset.id);
    item.classList.toggle("is-packed", on);
    item.setAttribute("aria-checked", String(on));
    renderSummary();
  }

  page.addEventListener("click", async (e) => {
    const item = e.target.closest(".pack-item");
    if (item) {
      // 화면을 먼저 바꾸고 저장한다. 인터넷이 끊겨 있으면 저장은 연결된 뒤에 끝나므로 기다리지 않게 한다.
      const on = !packed.has(item.dataset.id);
      showPacked(item, on);
      try {
        await setItemPacked(id, item.dataset.id, on);
      } catch (err) {
        console.error("체크 저장 실패:", err);
        // 그사이 다시 누르지 않았을 때만 되돌린다
        if (packed.has(item.dataset.id) === on) showPacked(item, !on);
        alert("체크를 저장하지 못했습니다: " + (err.message || "다시 시도해주세요."));
      }
      return;
    }

    const doneBtn = e.target.closest("#btn-pack-done");
    if (doneBtn) {
      doneBtn.disabled = true;
      try {
        await setPackingDone(id, !list.done);
        list.done = !list.done;
        renderSummary();
      } catch (err) {
        console.error("다녀옴 저장 실패:", err);
        alert("저장하지 못했습니다: " + (err.message || "다시 시도해주세요."));
      } finally {
        doneBtn.disabled = false;
      }
      return;
    }

    const delBtn = e.target.closest("#btn-pack-delete");
    if (delBtn) {
      if (!confirm(`"${list.title}" 짐 목록을 삭제할까요? 옷장의 옷은 그대로 있어요.`)) return;
      delBtn.disabled = true;
      try {
        await deletePackingList(id);
        window.location.hash = "#/pack";
      } catch (err) {
        console.error("짐 목록 삭제 실패:", err);
        alert("삭제하지 못했습니다: " + (err.message || "다시 시도해주세요."));
        delBtn.disabled = false;
      }
    }
  });
}

/* ----- 만들기 / 수정 ----- */

export async function renderPackFormView(container, { mode, id }) {
  const isEdit = mode === "edit";
  container.innerHTML = `<div class="pack-page">${LOADING}</div>`;
  const page = container.querySelector(".pack-page");

  let clothes, list;
  try {
    [clothes, list] = await Promise.all([getClothes(), isEdit ? getPackingList(id) : null]);
  } catch (err) {
    console.error("짐 목록 로드 실패:", err);
    page.innerHTML = errorState(err);
    return;
  }
  if (isEdit && !list) {
    page.innerHTML = NOT_FOUND;
    return;
  }

  const clothMap = new Map(clothes.map((c) => [c.id, c]));
  const original = list ? list.itemIds : [];
  const selected = new Set(original.filter((itemId) => clothMap.has(itemId)));
  // 옷장에서 지운 옷은 고를 수 없지만, 예전 기록에서는 사라지지 않게 그대로 둔다
  const deletedIds = original.filter((itemId) => !clothMap.has(itemId));
  const backHref = isEdit ? `#/pack/${encodeURIComponent(id)}` : "#/pack";
  const kind = list?.kind || PACK_KINDS[0];
  let category = "전체";

  const gridHtml = () => {
    const visible = category === "전체" ? clothes : clothes.filter((c) => c.category === category);
    if (visible.length === 0) return `<p class="text-sm text-muted">이 카테고리에는 옷이 없어요.</p>`;
    return `
      <div class="pick-grid">
        ${visible.map((c) => {
          const on = selected.has(c.id);
          return `
            <button type="button" class="pick-item ${on ? "selected" : ""}" data-id="${escapeHtml(c.id)}" aria-pressed="${on}">
              <img src="${escapeHtml(c.thumb)}" alt="" loading="lazy" />
              <span class="pick-check">${CHECK_ICON}</span>
              <span class="pick-item-name">${escapeHtml(clothLabel(c))}</span>
            </button>`;
        }).join("")}
      </div>`;
  };

  const trayHtml = () => `
    <span class="text-sm text-muted picked-count">${selected.size}벌 선택</span>
    ${selected.size ? `
      <div class="picked-strip">
        ${[...selected].sort(byCategory(clothMap)).map((itemId) => {
          const label = escapeHtml(clothLabel(clothMap.get(itemId)));
          return `
            <button type="button" class="picked-thumb" data-unpick="${escapeHtml(itemId)}" title="${label} 빼기" aria-label="${label} 선택 해제">
              <img src="${escapeHtml(clothMap.get(itemId).thumb)}" alt="" />
              <span class="picked-remove">${REMOVE_ICON}</span>
            </button>`;
        }).join("")}
      </div>` : ""}`;

  page.innerHTML = `
    <a href="${backHref}" class="btn-back">← ${isEdit ? "돌아가기" : "짐 목록으로"}</a>
    <div class="page-header">
      <h1 class="page-title">${isEdit ? "짐 목록 수정" : "새 짐 목록"}</h1>
    </div>

    <form id="pack-form" class="pack-form" novalidate>
      <div class="pack-fields">
        <div class="form-group">
          <label for="pack-title" class="form-label">이름</label>
          <input type="text" id="pack-title" class="form-control" maxlength="60" autocomplete="off"
            placeholder="예: 제주 한 달 알바" value="${escapeHtml(list?.title)}" />
        </div>
        <fieldset class="form-group pack-kinds">
          <legend class="form-label">무슨 일로</legend>
          <div class="checkbox-pill-group">
            ${PACK_KINDS.map((k) => `
              <label class="pill-check-label">
                <input type="radio" name="pack-kind" value="${k}" class="sr-only" ${k === kind ? "checked" : ""} />
                <span class="pill-check-text">${k}</span>
              </label>`).join("")}
          </div>
        </fieldset>
        <div class="form-group">
          <label for="pack-start" class="form-label">떠나는 날</label>
          <input type="date" id="pack-start" class="form-control" value="${escapeHtml(list?.startDate)}" />
        </div>
        <div class="form-group">
          <label for="pack-end" class="form-label">돌아오는 날</label>
          <input type="date" id="pack-end" class="form-control" value="${escapeHtml(list?.endDate)}" />
          <p class="text-xs text-muted mt-1">날짜는 아직 모르면 비워둬도 돼요.</p>
        </div>
        <div class="form-group pack-field-wide">
          <label for="pack-memo" class="form-label">옷 말고 챙길 것</label>
          <textarea id="pack-memo" class="form-control" rows="2" maxlength="1000" placeholder="예: 충전기, 속옷 5벌, 세면도구">${escapeHtml(list?.memo)}</textarea>
        </div>
      </div>

      <h2 class="pack-section-title">가져갈 옷</h2>
      ${clothes.length === 0 ? `
        <p class="text-sm text-muted">옷장에 등록된 옷이 없어요. <a href="#/cloth/new" class="btn-text-link">옷 먼저 등록하기</a></p>` : `
        <div class="category-tabs-container pack-tabs">
          <div class="category-tabs">
            ${["전체", ...CATEGORIES].map((cat) => `<button type="button" class="tab-btn ${cat === category ? "active" : ""}" data-category="${cat}">${cat}</button>`).join("")}
          </div>
        </div>
        <div id="pack-grid">${gridHtml()}</div>`}

      <p class="pack-form-error" id="pack-error" role="alert"></p>
      <div class="manual-log-actions pack-form-actions">
        <div class="picked-tray" id="pack-tray">${trayHtml()}</div>
        <div class="actions-right">
          <a href="${backHref}" class="btn btn-secondary btn-sm">취소</a>
          <button type="submit" id="btn-pack-save" class="btn btn-primary btn-sm">저장</button>
        </div>
      </div>
    </form>`;

  const form = page.querySelector("#pack-form");
  const tray = page.querySelector("#pack-tray");
  const errorBox = page.querySelector("#pack-error");

  function setSelected(itemId, on) {
    if (on) selected.add(itemId);
    else selected.delete(itemId);
    const gridItem = [...page.querySelectorAll(".pick-item")].find((el) => el.dataset.id === itemId);
    if (gridItem) {
      gridItem.classList.toggle("selected", on);
      gridItem.setAttribute("aria-pressed", String(on));
    }
    // 다시 그려도 옆으로 밀어둔 위치가 유지되게 한다
    const scroll = tray.querySelector(".picked-strip")?.scrollLeft || 0;
    tray.innerHTML = trayHtml();
    const strip = tray.querySelector(".picked-strip");
    if (strip) strip.scrollLeft = scroll;
  }

  form.addEventListener("click", (e) => {
    const tab = e.target.closest(".tab-btn");
    if (tab) {
      category = tab.dataset.category;
      form.querySelectorAll(".tab-btn").forEach((btn) => btn.classList.toggle("active", btn === tab));
      page.querySelector("#pack-grid").innerHTML = gridHtml();
      return;
    }
    const pick = e.target.closest(".pick-item");
    if (pick) {
      setSelected(pick.dataset.id, !selected.has(pick.dataset.id));
      return;
    }
    const unpick = e.target.closest(".picked-thumb");
    if (unpick) setSelected(unpick.dataset.unpick, false);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pickedKind = form.querySelector('input[name="pack-kind"]:checked').value;
    const entry = {
      title: form.querySelector("#pack-title").value.trim() || pickedKind,
      kind: pickedKind,
      startDate: form.querySelector("#pack-start").value,
      endDate: form.querySelector("#pack-end").value,
      memo: form.querySelector("#pack-memo").value,
      itemIds: [...[...selected].sort(byCategory(clothMap)), ...deletedIds]
    };

    errorBox.textContent = "";
    if (entry.startDate && entry.endDate && entry.endDate < entry.startDate) {
      errorBox.textContent = "돌아오는 날이 떠나는 날보다 빨라요. 날짜를 확인해주세요.";
      return;
    }

    const saveBtn = form.querySelector("#btn-pack-save");
    saveBtn.disabled = true;
    saveBtn.textContent = "저장 중...";
    try {
      const savedId = isEdit
        ? await updatePackingList(id, entry, original.filter((itemId) => !entry.itemIds.includes(itemId)))
        : await addPackingList(entry);
      window.location.hash = `#/pack/${encodeURIComponent(savedId)}`;
    } catch (err) {
      console.error("짐 목록 저장 실패:", err);
      errorBox.textContent = "저장하지 못했습니다: " + (err.message || "다시 시도해주세요.");
      saveBtn.disabled = false;
      saveBtn.textContent = "저장";
    }
  });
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
