/**
 * blogExport.js
 * 착용 기록 → 네이버 블로그 "N월 N주 차" 데일리룩 초안 만들기 (DOM·Firebase 없음)
 *
 * 결과 텍스트는 "블로그 붙여넣기 도우미" 크롬 확장에 그대로 붙여넣을 수 있는
 * [맨 위] / [이미지 N] 블록 형식이고, Claude에게 다듬어 달라고 줄 재료로도 쓴다.
 */

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];
const WEEKDAY_HANJA = ["日", "月", "火", "水", "木", "金", "土"];

// 카테고리 → 블로그 착장 리스트 이모지 (기타 카테고리는 리스트에서 뺀다)
const CATEGORY_EMOJI = {
  "아우터": "🧥",
  "니트": "👔",
  "스웨트": "👔",
  "티셔츠": "👔",
  "셔츠": "👔",
  "하의": "👖",
  "스니커즈": "👞",
  "부츠": "👞",
  "구두": "👞",
  "모자": "🧢"
};
const EMOJI_ORDER = ["🧥", "👔", "👖", "👞", "🧢"];

function toUtcDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toDateStr(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr, n) {
  const d = toUtcDate(dateStr);
  d.setUTCDate(d.getUTCDate() + n);
  return toDateStr(d);
}

/** 그 날짜가 속한 주의 월요일 (YYYY-MM-DD) */
export function weekStart(dateStr) {
  if (!DATE_ONLY_PATTERN.test(dateStr || "")) throw new Error("날짜 형식이 올바르지 않습니다.");
  const day = toUtcDate(dateStr).getUTCDay(); // 0=일
  return addDays(dateStr, day === 0 ? -6 : 1 - day);
}

/**
 * 주 이름: 월요일이 속한 달 기준 "N월 N주 차"
 * 예) 2026-11-02(월) → 11월 1주 차, 2026-11-30(월) → 11월 5주 차
 */
export function weekLabel(mondayStr) {
  const [, m, d] = mondayStr.split("-").map(Number);
  return `${m}월 ${Math.ceil(d / 7)}주 차`;
}

/** "11/30~12/6" */
export function weekRangeText(mondayStr) {
  const fmt = (s) => {
    const [, m, d] = s.split("-").map(Number);
    return `${m}/${d}`;
  };
  return `${fmt(mondayStr)}~${fmt(addDays(mondayStr, 6))}`;
}

/** 그 주(월~일)에 해당하는 기록만 날짜순으로 */
export function logsInWeek(logs, mondayStr) {
  const end = addDays(mondayStr, 6);
  return (logs || [])
    .filter((log) => log.wearDate >= mondayStr && log.wearDate <= end)
    .sort((a, b) => (a.wearDate < b.wearDate ? -1 : a.wearDate > b.wearDate ? 1 : 0));
}

function clothLabel(cloth) {
  return (cloth.brand || "").trim() || `${(cloth.name || cloth.category || "옷").trim()} [브랜드 확인]`;
}

/** 하루 착장 → ["🧥: Mude Inside", "👔: Bronson", ...] */
export function outfitLines(itemIds, clothMap) {
  const rows = [];
  for (const id of itemIds || []) {
    const cloth = clothMap.get(id);
    if (!cloth) continue;
    const emoji = CATEGORY_EMOJI[cloth.category];
    if (!emoji) continue;
    rows.push({ emoji, text: `${emoji}: ${clothLabel(cloth)}` });
  }
  rows.sort((a, b) => EMOJI_ORDER.indexOf(a.emoji) - EMOJI_ORDER.indexOf(b.emoji));
  return rows.map((r) => r.text);
}

const toTag = (s) => "#" + String(s || "").replace(/[\s#]+/g, "");

/** 해시태그 후보: #데일리룩 + 브랜드 + 세부 카테고리 (중복 제거, 최대 12개) */
export function hashtagCandidates(logs, clothMap, max = 12) {
  const tags = ["#데일리룩"];
  const add = (t) => {
    if (t.length > 1 && !tags.includes(t)) tags.push(t);
  };
  for (const log of logs) {
    for (const id of log.itemIds || []) {
      const c = clothMap.get(id);
      if (!c || !CATEGORY_EMOJI[c.category]) continue;
      if (c.brand) add(toTag(c.brand));
    }
  }
  for (const log of logs) {
    for (const id of log.itemIds || []) {
      const c = clothMap.get(id);
      if (!c || !CATEGORY_EMOJI[c.category]) continue;
      if (c.subcategory && c.subcategory !== "기타") add(toTag(c.subcategory));
    }
  }
  return tags.slice(0, max);
}

/**
 * 주간 데일리룩 블로그 초안 텍스트
 * 사진 순서: [이번 주 대표 사진] → 요일마다 [착장 사진] → (곁다리 메모가 있으면) [곁다리 사진]
 * 실제 발행한 데일리 룩 글의 순서를 따른다 (대표 사진·한마디 → 구분선 → 요일 인용구 → 착장 …).
 * @param {Array} logs 그 주의 기록 (logsInWeek 결과)
 * @param {Map} clothMap id → cloth
 * @param {string} mondayStr
 */
export function buildWeeklyDraft(logs, clothMap, mondayStr) {
  const label = weekLabel(mondayStr);
  const blocks = [];
  // 실제 데일리 룩 글: 이번 주 대표 사진 + 한마디 → 구분선 → 요일 블록들
  let current = { head: "[이미지 1 — 이번 주 대표 사진]", lines: ["[이번 주 한마디: 근황 / 노래 / 명대사]"] };
  blocks.push(current);

  const photoOrder = ["1 대표 사진"];
  let n = 1;

  for (const log of logs) {
    const dow = toUtcDate(log.wearDate).getUTCDay();
    const ko = WEEKDAY_KO[dow];
    // 요일 인용구는 그 요일 착장 사진 "위"에 들어가야 하므로 앞 블록 끝에 붙는다
    current.lines.push("[구분선]", `[인용구-버티컬] ${WEEKDAY_HANJA[dow]} / ${ko}요일`);

    n += 1;
    photoOrder.push(`${n} ${ko} 착장`);
    current = {
      head: `[이미지 ${n} — ${ko}요일 착장]`,
      lines: [...outfitLines(log.itemIds, clothMap), (log.blogMemo || "").trim() || "[코멘트]"]
    };
    blocks.push(current);

    const side = (log.blogSide || "").trim();
    if (side) {
      n += 1;
      photoOrder.push(`${n} ${ko} 곁다리`);
      current = { head: `[이미지 ${n} — ${ko}요일 곁다리]`, lines: [side] };
      blocks.push(current);
    }
  }

  current.lines.push("[구분선]", hashtagCandidates(logs, clothMap).join(" "));

  const header = [
    `[제목] ${label}`,
    `사진 순서: ${photoOrder.join(" / ") || "(기록 없음)"}`
  ].join("\n");
  const body = blocks.map((b) => [b.head, ...b.lines].join("\n")).join("\n\n");
  return `${header}\n\n${body}\n`;
}
