/**
 * views/perfume.js
 * 향수칸: 가진 향수를 선반에 놓고, 병 속 색으로 어떤 향인지 보여준다
 * - #/perfume            선반 (?id= 로 처음 펼칠 향수를 정한다)
 * - #/perfume/new        향수 추가
 * - #/perfume/{id}/edit  향수 수정·삭제
 */

import { getPerfumes, getPerfume, addPerfume, updatePerfume, deletePerfume } from "../db.js";
import { bottleSvg, BOTTLE_SHAPES, DEFAULT_BOTTLE } from "../perfumeBottle.js";
import { NOTE_GROUPS, NOTE_LAYERS, MAX_NOTES_PER_LAYER, findNote, noteImage, layerColors } from "../perfumeNotes.js";
import { searchNotes, parseNotes } from "../perfumeNoteFinder.js";

const LOADING = `<div class="loading-state"><div class="spinner"></div><p class="mt-2 text-sm text-muted">향수를 불러오는 중입니다...</p></div>`;
const REMOVE_ICON = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
const SHELF_COLUMNS = 3;

/* ----- 공통 ----- */

function errorState(err) {
  return `
    <div class="empty-state">
      <h3 class="empty-title">향수를 불러오지 못했습니다</h3>
      <p class="text-muted text-sm mt-1">${escapeHtml(err.message || "Firebase 연결 상태를 확인해주세요.")}</p>
      <button type="button" class="btn btn-secondary mt-3" onclick="window.location.reload()">새로고침</button>
    </div>`;
}

const bottle = (p) => bottleSvg(p.bottle, layerColors(p.notes));

/* ----- 선반 ----- */

export async function renderPerfumeView(container) {
  const wantedId = new URLSearchParams(window.location.hash.split("?")[1] || "").get("id");
  container.innerHTML = `
    <div class="perfume-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">나의 향수</h1>
          <p class="page-subtitle text-muted" id="perfume-count">병 속 색으로 보는 향</p>
        </div>
        <div class="header-actions">
          <a href="#/perfume/new" class="btn btn-primary btn-sm">향수 추가</a>
        </div>
      </div>
      <div class="perfume-body">${LOADING}</div>
    </div>`;
  const body = container.querySelector(".perfume-body");

  let perfumes;
  try {
    perfumes = await getPerfumes();
  } catch (err) {
    console.error("향수 로드 실패:", err);
    body.innerHTML = errorState(err);
    return;
  }

  if (perfumes.length === 0) {
    body.innerHTML = `
      <div class="perfume-empty">
        <div class="perfume-empty-shelf">${BOTTLE_SHAPES.slice(0, 3).map((s) => bottleSvg(s.id, [])).join("")}</div>
        <h3 class="empty-title">선반이 비어 있어요</h3>
        <p class="text-muted text-sm mt-1">향을 고르면 빈 병에 그 향의 색이 채워져요.</p>
        <a href="#/perfume/new" class="btn btn-primary mt-3">첫 향수 놓기</a>
      </div>`;
    return;
  }

  container.querySelector("#perfume-count").textContent = `${perfumes.length}병 · 눌러서 향 들여다보기`;
  let current = perfumes.find((p) => p.id === wantedId) || perfumes[0];

  // 마지막 줄이 덜 차도 선반 널이 끝까지 이어지게 빈칸을 채운다
  const blanks = (SHELF_COLUMNS - (perfumes.length % SHELF_COLUMNS)) % SHELF_COLUMNS;
  body.innerHTML = `
    <div class="perfume-layout">
      <section class="perfume-detail" id="perfume-detail" aria-live="polite"></section>
      <div class="perfume-shelf">
        ${perfumes.map((p) => `
          <button type="button" class="shelf-item" data-id="${escapeHtml(p.id)}">
            <span class="shelf-bottle">${bottle(p)}</span>
            <span class="shelf-board"></span>
            <span class="shelf-name">${escapeHtml(p.name)}</span>
            ${p.brand ? `<span class="shelf-brand">${escapeHtml(p.brand)}</span>` : ""}
          </button>`).join("")}
        ${`<span class="shelf-item is-blank" aria-hidden="true"><span class="shelf-bottle"></span><span class="shelf-board"></span></span>`.repeat(blanks)}
      </div>
    </div>`;

  const detail = body.querySelector("#perfume-detail");

  function showCurrent() {
    const layers = NOTE_LAYERS.filter(({ key }) => current.notes[key].length);
    const colors = layerColors(current.notes);
    detail.innerHTML = `
      ${current.brand ? `<p class="perfume-brand">${escapeHtml(current.brand)}</p>` : ""}
      <h2 class="perfume-name">${escapeHtml(current.name)}</h2>
      ${current.memo ? `<p class="perfume-memo">${escapeHtml(current.memo)}</p>` : ""}
      <div class="perfume-anatomy">
        <div class="perfume-big">${bottle(current)}</div>
        <div class="perfume-layers">
          ${layers.length ? layers.map(({ key, label }, i) => `
            <div class="perfume-layer">
              <h3><span class="perfume-dot" style="background:${colors[i]}"></span>${label}</h3>
              <ul>${current.notes[key].map((name) => `
                <li><img src="${noteImage(name)}" alt="" loading="lazy" /><span>${escapeHtml(name)}</span></li>`).join("")}</ul>
            </div>`).join("") : `<p class="text-sm text-muted">아직 고른 향이 없어요. 향을 고르면 병에 색이 채워져요.</p>`}
        </div>
      </div>
      <a href="#/perfume/${encodeURIComponent(current.id)}/edit" class="btn btn-secondary btn-sm perfume-edit">수정</a>`;
    body.querySelectorAll("button.shelf-item").forEach((el) => {
      el.setAttribute("aria-pressed", String(el.dataset.id === current.id));
    });
  }
  showCurrent();

  body.addEventListener("click", (e) => {
    const item = e.target.closest("button.shelf-item");
    if (!item) return;
    current = perfumes.find((p) => p.id === item.dataset.id);
    showCurrent();
    // 휴대폰에서는 향 설명이 위에 있으니, 화면 밖이면 보이게 올린다
    if (detail.getBoundingClientRect().top < 0) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      detail.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    }
  });
}

/* ----- 추가 / 수정 ----- */

export async function renderPerfumeFormView(container, { mode, id }) {
  const isEdit = mode === "edit";
  container.innerHTML = `<div class="perfume-page">${LOADING}</div>`;
  const page = container.querySelector(".perfume-page");

  let saved = null;
  if (isEdit) {
    try {
      saved = await getPerfume(id);
    } catch (err) {
      console.error("향수 로드 실패:", err);
      page.innerHTML = errorState(err);
      return;
    }
    if (!saved) {
      page.innerHTML = `
        <div class="empty-state">
          <h3 class="empty-title">없는 향수예요</h3>
          <p class="text-muted text-sm mt-1">이미 삭제했거나 주소가 잘못됐어요.</p>
          <a href="#/perfume" class="btn btn-secondary mt-3">향수칸으로</a>
        </div>`;
      return;
    }
  }

  const draft = {
    bottle: saved?.bottle || DEFAULT_BOTTLE,
    notes: Object.fromEntries(NOTE_LAYERS.map(({ key }) => [key, [...(saved?.notes[key] || [])]]))
  };
  let layer = NOTE_LAYERS[0].key;
  let group = NOTE_GROUPS[0].label;
  const backHref = isEdit ? `#/perfume?id=${encodeURIComponent(id)}` : "#/perfume";

  page.innerHTML = `
    <a href="${backHref}" class="btn-back">← 향수칸으로</a>
    <div class="page-header">
      <h1 class="page-title">${isEdit ? "향수 수정" : "향수 추가"}</h1>
    </div>
    <form id="perfume-form" class="perfume-form" novalidate>
      <aside class="perfume-preview" aria-hidden="true"><div data-preview></div><span class="shelf-board"></span></aside>
      <div class="perfume-fields">
        <div class="perfume-text-fields">
          <div class="form-group">
            <label for="perfume-name" class="form-label">향수 이름</label>
            <input type="text" id="perfume-name" class="form-control" maxlength="60" autocomplete="off" value="${escapeHtml(saved?.name)}" />
          </div>
          <div class="form-group">
            <label for="perfume-brand" class="form-label">브랜드</label>
            <input type="text" id="perfume-brand" class="form-control" maxlength="60" autocomplete="off" value="${escapeHtml(saved?.brand)}" />
          </div>
          <div class="form-group perfume-field-wide">
            <label for="perfume-memo" class="form-label">한 줄 느낌</label>
            <input type="text" id="perfume-memo" class="form-control" maxlength="120" autocomplete="off" placeholder="예: 비 온 뒤 정원 같은 향" value="${escapeHtml(saved?.memo)}" />
          </div>
        </div>

        <fieldset class="form-group perfume-shapes">
          <legend class="form-label">병 모양</legend>
          <div class="perfume-shape-grid">
            ${BOTTLE_SHAPES.map((s) => `
              <label class="perfume-shape">
                <input type="radio" name="perfume-bottle" value="${s.id}" class="sr-only" ${s.id === draft.bottle ? "checked" : ""} />
                <span class="perfume-shape-card"><span data-shape="${s.id}"></span><span>${s.label}</span></span>
              </label>`).join("")}
          </div>
        </fieldset>

        <h2 class="form-label">향 고르기</h2>
        <details class="perfume-paste">
          <summary>상품 설명 붙여넣고 한 번에 채우기</summary>
          <label for="perfume-paste" class="text-xs text-muted">Top · Middle · Base가 적힌 부분을 복사해서 그대로 붙여넣으면 돼요.</label>
          <textarea id="perfume-paste" class="form-control" rows="5" placeholder="Top: Bergamot, Neroli&#10;Middle: Almond, Heliotrope&#10;Base: Sandalwood, Musk"></textarea>
          <button type="button" id="btn-paste-notes" class="btn btn-secondary btn-sm">향 채우기</button>
        </details>
        <p class="perfume-paste-result" id="perfume-paste-result" role="status"></p>
        <div class="category-tabs-container perfume-tabs">
          <div class="category-tabs">
            ${NOTE_LAYERS.map(({ key, label }) => `<button type="button" class="tab-btn" data-layer="${key}">${label}<span class="tab-count"></span></button>`).join("")}
          </div>
        </div>
        <p class="text-xs text-muted" id="perfume-layer-hint"></p>
        <div class="perfume-picked" id="perfume-picked"></div>
        <label for="perfume-search" class="sr-only">향 재료 찾기</label>
        <input type="search" id="perfume-search" class="form-control perfume-search" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="네롤리, neroli, ㄴㄹㄹ로 찾기" />
        <div class="perfume-groups" id="perfume-groups" role="group" aria-label="향 종류">
          ${NOTE_GROUPS.map((g) => `<button type="button" class="perfume-group" data-group="${g.label}">${g.label}</button>`).join("")}
        </div>
        <div id="perfume-notes"></div>
        ${isEdit ? `<button type="button" id="btn-perfume-delete" class="btn btn-danger btn-sm">향수 삭제</button>` : ""}
      </div>

      <div class="perfume-actions">
        <span class="perfume-mini" data-preview aria-hidden="true"></span>
        <p class="perfume-form-error" id="perfume-error" role="alert"></p>
        <a href="${backHref}" class="btn btn-secondary btn-sm">취소</a>
        <button type="submit" id="btn-perfume-save" class="btn btn-primary btn-sm">저장</button>
      </div>
    </form>`;

  const form = page.querySelector("#perfume-form");
  const errorBox = page.querySelector("#perfume-error");
  const nameInput = page.querySelector("#perfume-name");
  const searchInput = page.querySelector("#perfume-search");
  const noteBox = page.querySelector("#perfume-notes");
  const pasteResult = page.querySelector("#perfume-paste-result");

  function drawBottles() {
    page.querySelectorAll("[data-preview]").forEach((el) => { el.innerHTML = bottle(draft); });
    const colors = layerColors(draft.notes);
    page.querySelectorAll("[data-shape]").forEach((el) => { el.innerHTML = bottleSvg(el.dataset.shape, colors); });
  }

  function drawNotes() {
    const names = draft.notes[layer];
    page.querySelectorAll("[data-layer]").forEach((tab) => {
      const on = tab.dataset.layer === layer;
      tab.classList.toggle("active", on);
      tab.setAttribute("aria-pressed", String(on));
      tab.querySelector(".tab-count").textContent = draft.notes[tab.dataset.layer].length || "";
    });
    page.querySelector("#perfume-layer-hint").textContent =
      `${NOTE_LAYERS.find((l) => l.key === layer).hint} · 맨 앞에 고른 재료가 병 색이 돼요`;
    page.querySelector("#perfume-picked").innerHTML = names.map((name) => `
      <button type="button" class="perfume-chip" data-unpick="${escapeHtml(name)}" aria-label="${escapeHtml(name)} 빼기">${escapeHtml(name)}${REMOVE_ICON}</button>`).join("");
    markPicked();
  }

  function markPicked() {
    noteBox.querySelectorAll("[data-note]").forEach((el) => {
      el.setAttribute("aria-pressed", String(draft.notes[layer].includes(el.dataset.note)));
    });
  }

  // 목록에 없는 이름인지 (초성만 적은 것은 이름이 아니라 검색어로 본다)
  const canAddAsIs = (query) => /[^ㄱ-ㅎㅏ-ㅣ\s]/.test(query) && !findNote(query);

  // 검색어가 있으면 전체에서 찾고, 없으면 고른 종류의 재료만 보여준다
  function drawNoteList() {
    const query = searchInput.value.trim();
    const groups = page.querySelector("#perfume-groups");
    groups.hidden = Boolean(query);
    groups.querySelectorAll("[data-group]").forEach((el) => {
      el.setAttribute("aria-pressed", String(el.dataset.group === group));
    });
    const found = query
      ? searchNotes(query)
      : NOTE_GROUPS.find((g) => g.label === group).notes.map(([name]) => ({ name, matched: name }));
    noteBox.innerHTML = `
      <div class="perfume-note-grid">
        ${found.map(({ name, matched }) => `
          <button type="button" class="perfume-note" data-note="${name}">
            <img src="${noteImage(name)}" alt="" loading="lazy" />
            <span>${name}${matched === name ? "" : `<small>${matched}</small>`}</span>
          </button>`).join("")}
      </div>
      ${canAddAsIs(query) ? `
        <div class="perfume-custom">
          <p class="text-sm text-muted">${found.length ? "찾는 향이 아니면 적은 이름 그대로 넣을 수 있어요." : "목록에는 없는 향이에요. 적은 이름 그대로 넣을 수 있어요."}</p>
          <button type="button" id="btn-custom-note" class="btn btn-secondary btn-sm">“${escapeHtml(query)}” 넣기</button>
        </div>` : ""}`;
    markPicked();
  }

  function clearSearch() {
    searchInput.value = "";
    drawNoteList();
  }

  function toggleNote(name) {
    const names = draft.notes[layer];
    errorBox.textContent = "";
    if (names.includes(name)) {
      names.splice(names.indexOf(name), 1);
    } else if (names.length >= MAX_NOTES_PER_LAYER) {
      errorBox.textContent = `한 단계에 ${MAX_NOTES_PER_LAYER}개까지 고를 수 있어요.`;
      return;
    } else {
      names.push(name);
    }
    drawNotes();
    drawBottles();
  }

  function addNote(name) {
    if (!draft.notes[layer].includes(name)) toggleNote(name);
    if (draft.notes[layer].includes(name)) clearSearch();
  }

  function fillFromPaste() {
    const pasteInput = page.querySelector("#perfume-paste");
    const { all, ...found } = parseNotes(pasteInput.value);
    if (all) found[layer] = all;
    const filled = NOTE_LAYERS.filter(({ key }) => found[key]);
    if (!filled.length) {
      pasteResult.textContent = "향 재료를 찾지 못했어요. Top, Middle, Base와 재료 이름이 있는 부분을 붙여넣어 주세요.";
      return;
    }
    filled.forEach(({ key }) => { draft.notes[key] = found[key].slice(0, MAX_NOTES_PER_LAYER); });
    if (!all) layer = filled[0].key;
    const dropped = filled.reduce((sum, { key }) => sum + found[key].length - draft.notes[key].length, 0);
    pasteResult.textContent = [
      `${filled.map(({ key, label }) => `${label} ${draft.notes[key].length}개`).join(", ")}를 채웠어요.`,
      all ? "단계 표시가 없어서 지금 고른 단계에 넣었어요." : "",
      dropped ? `한 단계에 ${MAX_NOTES_PER_LAYER}개까지라 ${dropped}개는 뺐어요.` : ""
    ].filter(Boolean).join(" ");
    errorBox.textContent = "";
    pasteInput.value = "";
    page.querySelector(".perfume-paste").open = false;
    drawNotes();
    drawBottles();
  }

  drawNoteList();
  drawNotes();
  drawBottles();

  form.addEventListener("change", (e) => {
    if (e.target.name !== "perfume-bottle") return;
    draft.bottle = e.target.value;
    drawBottles();
  });
  searchInput.addEventListener("input", drawNoteList);
  searchInput.addEventListener("focus", () => searchInput.select()); // 이어서 다른 향을 바로 찾게
  searchInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // 엔터로 향수 전체가 저장되지 않게
    const query = searchInput.value.trim();
    if (e.isComposing) return;
    const name = searchNotes(query)[0]?.name || (canAddAsIs(query) ? query : "");
    if (name) addNote(name);
  });

  form.addEventListener("click", async (e) => {
    const tab = e.target.closest("[data-layer]");
    if (tab) {
      layer = tab.dataset.layer;
      errorBox.textContent = "";
      drawNotes();
      return;
    }
    const pick = e.target.closest("[data-note], [data-unpick]");
    if (pick) {
      toggleNote(pick.dataset.note || pick.dataset.unpick);
      return;
    }
    const groupBtn = e.target.closest("[data-group]");
    if (groupBtn) {
      group = groupBtn.dataset.group;
      drawNoteList();
      return;
    }
    if (e.target.closest("#btn-custom-note")) {
      addNote(searchInput.value.trim());
      return;
    }
    if (e.target.closest("#btn-paste-notes")) {
      fillFromPaste();
      return;
    }
    const delBtn = e.target.closest("#btn-perfume-delete");
    if (delBtn) {
      if (!confirm(`"${saved.name}" 향수를 삭제할까요?`)) return;
      delBtn.disabled = true;
      try {
        await deletePerfume(id);
        window.location.hash = "#/perfume";
      } catch (err) {
        console.error("향수 삭제 실패:", err);
        errorBox.textContent = "삭제하지 못했습니다: " + (err.message || "다시 시도해주세요.");
        delBtn.disabled = false;
      }
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.textContent = "";
    if (!nameInput.value.trim()) {
      errorBox.textContent = "향수 이름을 적어주세요.";
      nameInput.focus();
      return;
    }
    const entry = {
      name: nameInput.value,
      brand: form.querySelector("#perfume-brand").value,
      memo: form.querySelector("#perfume-memo").value,
      bottle: draft.bottle,
      notes: draft.notes
    };
    const saveBtn = form.querySelector("#btn-perfume-save");
    saveBtn.disabled = true;
    saveBtn.textContent = "저장 중...";
    try {
      const savedId = isEdit ? await updatePerfume(id, entry) : await addPerfume(entry);
      window.location.hash = `#/perfume?id=${encodeURIComponent(savedId)}`;
    } catch (err) {
      console.error("향수 저장 실패:", err);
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
