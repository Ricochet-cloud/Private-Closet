/**
 * perfumeNoteFinder.js
 * 향 재료 찾기: 이름으로 검색하기, 상품 설명 글에서 재료 뽑아내기
 */

import { ALL_NOTES, findNote, plainName } from "./perfumeNotes.js";

/* ----- 검색 ----- */

const INITIALS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const initialOf = (ch) => INITIALS[Math.floor((ch.charCodeAt(0) - 0xac00) / 588)];

// 초성만 적었거나(ㄴㄹㄹ) 아직 글자를 치는 중(네롤ㄹ)이어도 맞는 것으로 본다
const sameChar = (typed, ch) => typed === ch || (INITIALS.includes(typed) && typed === initialOf(ch));

function matchPosition(name, query) {
  for (let i = 0; i + query.length <= name.length; i++) {
    if ([...query].every((ch, j) => sameChar(ch, name[i + j]))) return i;
  }
  return -1;
}

/**
 * 이름·영어 이름·별명으로 재료 찾기 (잘 맞는 순)
 * @returns {Array<{ name: string, matched: string }>} matched = 실제로 걸린 이름
 */
export function searchNotes(text) {
  const query = plainName(text);
  if (!query) return [];
  const results = [];
  for (const { name, names } of ALL_NOTES) {
    let best = null;
    for (const n of names) {
      const plain = plainName(n);
      const at = matchPosition(plain, query);
      if (at < 0) continue;
      const score = plain.length === query.length ? 0 : at === 0 ? 1 : 2;
      if (!best || score < best.score) best = { name, matched: n, score };
    }
    if (best) results.push(best);
  }
  return results.sort((a, b) => a.score - b.score);
}

/* ----- 상품 설명에서 뽑기 ----- */

const LAYER_WORDS = {
  top: "top|head|탑|톱|첫\\s*향",
  heart: "middle|heart|mid|미들|하트|가운데\\s*향",
  base: "base|last|베이스|라스트|남는\\s*향|잔향"
};
const NOTE_WORD = "(?:\\s*(?:notes?|노트))?";
// "Top"만 있는 줄, 줄 맨 앞의 "Top 베르가못", 줄 중간의 "Top: 베르가못"을 모두 단계 제목으로 본다
const LAYER_TITLES = Object.entries(LAYER_WORDS).map(([key, words]) => [key, new RegExp(
  `(?:^[^\\p{L}\\n]*(?:${words})${NOTE_WORD}(?![\\p{L}])\\s*[:：\\-–—|\\])]*|(?<!\\p{L})(?:${words})${NOTE_WORD}\\s*[:：])`, "gimu"
)]);
const SEPARATOR = /[,，、/|•·;+&\n]|\s+and\s+/i;
const ENDS_OPEN = /[,，、/|•·;+&]\s*$/;

function readName(raw) {
  const text = raw.replace(/^[\s\-–—*:]+|[\s.。]+$/g, "");
  if (!/\p{L}/u.test(text)) return null;
  // "베르가못(Bergamot)", "베르가못 Bergamot"처럼 두 말로 적은 경우도 알아본다
  const outside = text.replace(/\([^)]*\)?/g, " ").replace(/\s+/g, " ").trim();
  const korean = outside.replace(/[^가-힣\s]/g, "").trim();
  const known = [text, outside, korean].map((t) => t && findNote(t)).find(Boolean);
  if (known) return { name: known.name, known: true };
  // 문장이 섞여 들어온 것은 재료 이름으로 보지 않는다
  const isName = outside && outside.length <= 30 && outside.split(" ").length <= 3 && !/[.!?]|(?:다|요)$/.test(outside);
  return isName ? { name: outside, known: false } : null;
}

const readNames = (text) => text.split(SEPARATOR).map(readName).filter(Boolean);

/** 한 단계 제목 아래에서 재료 목록이 이어지는 줄까지만 읽는다 */
function readSection(text) {
  let list = "";
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (!list || ENDS_OPEN.test(list)) {
      list += ` ${line}`;
      continue;
    }
    // 이름 중간에서 줄이 바뀐 경우: "Orange" / "Blossom, Musk"
    const lastWord = list.split(SEPARATOR).pop();
    const firstWord = line.split(SEPARATOR)[0];
    if (list.includes(",") && findNote(`${lastWord} ${firstWord}`)) {
      list += ` ${line}`;
      continue;
    }
    const names = readNames(line);
    if (!names.length || !names.every((n) => n.known)) break; // 재료가 아닌 다른 설명이 시작됨
    list += `, ${line}`;
  }
  return [...new Set(readNames(list).map((n) => n.name))];
}

/**
 * 상품 설명 글 → { top, heart, base } 재료 이름.
 * 단계 표시가 없고 재료만 나열돼 있으면 { all } 로 돌려준다.
 */
export function parseNotes(text) {
  const titles = LAYER_TITLES
    .flatMap(([key, pattern]) => [...text.matchAll(pattern)].map((m) => ({ key, start: m.index, end: m.index + m[0].length })))
    .sort((a, b) => a.start - b.start);
  const found = {};
  titles.forEach(({ key, end }, i) => {
    const names = readSection(text.slice(end, titles[i + 1]?.start));
    if (names.length && !found[key]) found[key] = names;
  });
  if (Object.keys(found).length) return found;

  const names = readNames(text).filter((n) => n.known).map((n) => n.name);
  return names.length ? { all: [...new Set(names)] } : {};
}
