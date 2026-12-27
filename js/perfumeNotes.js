/**
 * perfumeNotes.js
 * 향 재료 목록: [이름, 그림 파일(images/scents/*.svg), 병 속 색]
 * 재료를 늘리려면 그림을 images/scents/에 넣고 여기에 한 줄 추가하면 된다.
 */

export const NOTE_GROUPS = [
  { label: "시트러스·과일", notes: [
    ["베르가못", "bergamot", "#D9B93B"], ["레몬", "lemon", "#EBD04A"], ["유자", "yuzu", "#E6C83A"],
    ["오렌지", "orange", "#E08A2E"], ["자몽", "grapefruit", "#E8957A"], ["무화과", "fig", "#6F8F59"],
    ["복숭아", "peach", "#EBAE8C"], ["배", "pear", "#C6C76A"], ["사과", "apple", "#C4574C"],
    ["블랙커런트", "blackcurrant", "#5D3A69"]
  ] },
  { label: "꽃", notes: [
    ["장미", "rose", "#B5485A"], ["작약", "peony", "#E7A9B0"], ["자스민", "jasmine", "#F1E7C4"],
    ["오렌지꽃", "neroli", "#EFE0B8"], ["은방울꽃", "muguet", "#DCE5C8"], ["라벤더", "lavender", "#8E86B5"],
    ["아이리스", "iris", "#8F83BD"], ["바이올렛", "violet", "#7C5FA0"]
  ] },
  { label: "허브·풀", notes: [
    ["민트", "mint", "#A9CDB4"], ["바질", "basil", "#6E9A52"], ["세이지", "sage", "#A3B09B"],
    ["유칼립투스", "eucalyptus", "#8FB0A6"], ["녹차", "tea", "#9BAA6E"], ["풀잎", "grass", "#7B9460"]
  ] },
  { label: "향신료", notes: [
    ["핑크페퍼", "pinkpepper", "#E2A196"], ["블랙페퍼", "blackpepper", "#574D43"], ["시나몬", "cinnamon", "#B5622E"],
    ["카다멈", "cardamom", "#A9B878"], ["생강", "ginger", "#D6AE74"]
  ] },
  { label: "나무·흙", notes: [
    ["샌달우드", "sandalwood", "#8A5A3C"], ["시더우드", "cedarwood", "#B48A62"], ["소나무", "pine", "#2F5540"],
    ["주니퍼", "juniper", "#51688A"], ["베티버", "vetiver", "#6E5C38"], ["파출리", "patchouli", "#6E6A3C"],
    ["오크모스", "moss", "#8A8C52"], ["우드(침향)", "oud", "#4A3226"]
  ] },
  { label: "따뜻하고 포근한", notes: [
    ["앰버", "amber", "#D99B3A"], ["바닐라", "vanilla", "#EBD9A8"], ["통카빈", "tonka", "#5B3F31"],
    ["머스크", "musk", "#CDB99C"], ["꿀", "honey", "#E2AA3E"], ["커피", "coffee", "#5B3A28"],
    ["타바코", "tobacco", "#9A7240"], ["가죽", "leather", "#8C5A38"], ["인센스", "incense", "#8E887D"]
  ] },
  { label: "물·공기", notes: [
    ["바다 소금", "salt", "#BFD8E0"], ["코튼", "cotton", "#EFEBE0"], ["비누·알데하이드", "aldehyde", "#DDE3E8"]
  ] }
];

// 향이 나는 순서. key 는 저장할 때 쓰는 이름
export const NOTE_LAYERS = [
  { key: "top", label: "첫 향", hint: "뿌리자마자 나는 향" },
  { key: "heart", label: "가운데 향", hint: "첫 향이 날아간 뒤 나는 향" },
  { key: "base", label: "남는 향", hint: "마지막까지 남는 향" }
];

export const MAX_NOTES_PER_LAYER = 5;

const NOTE_MAP = new Map(NOTE_GROUPS.flatMap((g) => g.notes).map(([name, file, color]) => [name, { file, color }]));
const CUSTOM_COLOR = "#CFC3AC"; // 목록에 없어서 직접 적은 재료

export const isKnownNote = (name) => NOTE_MAP.has(name);
export const noteImage = (name) => `images/scents/${NOTE_MAP.get(name)?.file || "custom"}.svg`;

/** 향 단계마다 색 하나: 그 단계에서 맨 앞에 고른 재료의 색. 비어 있는 단계는 건너뛴다. */
export function layerColors(notes) {
  return NOTE_LAYERS
    .map(({ key }) => notes[key] || [])
    .filter((names) => names.length)
    .map((names) => NOTE_MAP.get(names.find(isKnownNote))?.color || CUSTOM_COLOR);
}
