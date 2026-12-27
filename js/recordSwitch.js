/**
 * recordSwitch.js
 * 착용 기록 맨 위의 "입은 옷 / 짐 챙기기" 전환. 상단 메뉴를 4개로 유지하려고 짐 챙기기를 착용 기록 안에 둔다.
 */
const SECTIONS = [
  { id: "log", label: "입은 옷", href: "#/log" },
  { id: "pack", label: "짐 챙기기", href: "#/pack" }
];

export function recordSwitch(active) {
  return `
    <nav class="record-switch" aria-label="착용 기록 안 보기">
      ${SECTIONS.map((s) => `<a href="${s.href}" ${s.id === active ? 'class="active" aria-current="page"' : ""}>${s.label}</a>`).join("")}
    </nav>`;
}
