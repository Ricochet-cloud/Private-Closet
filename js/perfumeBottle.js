/**
 * perfumeBottle.js
 * 향수병 그림(SVG)을 만든다. 병 속 색은 첫 향 → 가운데 향 → 남는 향 순서로 위에서 아래로 번진다.
 * 이미지 파일이 아니라 코드로 그리기 때문에 향을 바꾸면 병 색도 바로 바뀐다.
 */

// 유리에 새긴 햇살 무늬
function starburst(cx, cy, r1, r2, count) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count;
    const at = (r) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
    return `M${at(i % 2 ? r1 + 12 : r1)}L${at(r2)}`;
  }).join("");
}

// 병 모양 선택지. y 좌표는 바닥(262) 기준, body = 병 바깥선
const SHAPES = {
  heritage: {
    label: "각진 병", liquidTop: 122, cap: "ball",
    body: "M70 92H130C150 92 164 104 164 122V250Q164 262 152 262H48Q36 262 36 250V122C36 104 50 92 70 92Z",
    facets: "M56 116L144 116L150 244L50 244Z", half: 64
  },
  moon: {
    label: "둥근 병", liquidTop: 118, cap: "dome",
    body: "M84 88H116C156 98 178 136 178 176C178 224 146 262 100 262C54 262 22 224 22 176C22 136 44 98 84 88Z",
    ring: [100, 178, 58], etch: starburst(100, 178, 20, 54, 28), half: 78
  },
  fluted: {
    label: "골진 병", liquidTop: 112, cap: "dome",
    body: "M66 90H134Q154 92 154 110V252Q154 262 144 262H56Q46 262 46 252V110Q46 92 66 90Z",
    ribs: [62, 78, 94, 110, 126, 142], half: 54
  },
  column: {
    label: "길쭉한 병", liquidTop: 96, cap: "wood",
    body: "M68 74H132Q140 74 140 82V254Q140 262 132 262H68Q60 262 60 254V82Q60 74 68 74Z",
    facets: "M74 92H126V240H74Z", half: 40
  },
  diamond: {
    label: "보석 컷 병", liquidTop: 122, cap: "crystal",
    body: "M76 90H124L174 136V204L138 262H62L26 204V136Z",
    cuts: [[26,136,66,150],[174,136,134,150],[26,204,66,194],[174,204,134,194],[76,90,66,150],[124,90,134,150],[62,262,66,194],[138,262,134,194],[66,150,134,150],[134,150,134,194],[134,194,66,194],[66,194,66,150]],
    planes: ["M26 136L76 90L66 150Z", "M174 136L134 150V194L174 204Z", "M66 194H134L138 262H62Z"], half: 74
  },
  arch: {
    label: "아치형 병", liquidTop: 116, cap: "lacquer",
    body: "M88 84H112C146 92 160 118 160 150V250Q160 262 148 262H52Q40 262 40 250V150C40 118 54 92 88 84Z",
    arch: "M58 246V154C58 126 76 108 100 104C124 108 142 126 142 154V246Z", half: 60
  },
  argyle: {
    label: "아가일 컷 병", liquidTop: 156, cap: "ball",
    body: "M86 128H114L168 140Q176 142 176 150V252Q176 262 166 262H34Q24 262 24 252V150Q24 142 32 140Z",
    etch: "M24 176L62 252M24 252L100 156L176 252M62 156L138 252M138 156L62 252M176 176L138 252M24 230L62 156M176 230L138 156", half: 76
  },
  teardrop: {
    round: true, label: "물방울 병", liquidTop: 146, cap: "spire",
    body: "M90 88H110C112 122 168 154 168 202C168 240 140 262 100 262C60 262 32 240 32 202C32 154 88 122 90 88Z",
    etch: "M100 122C70 160 62 206 78 254M100 122C130 160 138 206 122 254M100 122V256", half: 68
  },
  shell: {
    round: true, label: "조개 병", liquidTop: 126, cap: "ball",
    body: "M88 96H112C150 96 186 132 186 170C186 198 158 214 146 238L142 262H58L54 238C42 214 14 198 14 170C14 132 50 96 88 96Z",
    etch: "M90 256C70 214 40 190 22 148M94 256C82 206 62 160 44 118M97 256C92 200 82 146 72 102M100 256V98M103 256C108 200 118 146 128 102M106 256C118 206 138 160 156 118M110 256C130 214 160 190 178 148", half: 86
  },
  hive: {
    label: "벌집 병", liquidTop: 116, cap: "dome",
    body: "M84 90H116C132 92 140 100 142 112C154 116 158 130 156 142C166 148 168 164 164 174C172 182 172 200 166 208C170 220 168 244 160 254Q154 262 144 262H56Q46 262 40 254C32 244 30 220 34 208C28 200 28 182 36 174C32 164 34 148 44 142C42 130 46 116 58 112C60 100 68 92 84 90Z",
    etch: "M58 112Q100 126 142 112M44 142Q100 158 156 142M36 174Q100 192 164 174M34 208Q100 228 166 208", half: 66
  },
  deco: {
    label: "계단 병", liquidTop: 130, cap: "fan",
    body: "M80 92H120V106H138V122H156V252Q156 262 146 262H54Q44 262 44 252V122H62V106H80Z",
    etch: "M100 252L54 176M100 252L62 148M100 252L80 132M100 252V126M100 252L120 132M100 252L138 148M100 252L146 176M64 252A36 36 0 0 1 136 252M80 252A20 20 0 0 1 120 252", half: 56
  },
  atomizer: {
    round: true, label: "펌프 병", liquidTop: 158, cap: "pump",
    body: "M88 128H112C146 134 160 160 160 192C160 236 134 262 100 262C66 262 40 236 40 192C40 160 54 134 88 128Z",
    etch: "M92 134C58 160 52 216 80 256M108 134C142 160 148 216 120 256M100 134V258", half: 60
  },
  // 속이 안 보이는 검은 통(opaque)이라 향 색이 드러나지 않는다
  bodyspray: {
    label: "바디스프레이", opaque: true, cap: "trigger",
    body: "M80 98H120C142 101 150 112 150 130V252Q150 262 140 262H60Q50 262 50 252V130C50 112 58 101 80 98Z", half: 50
  }
};

export const BOTTLE_SHAPES = Object.entries(SHAPES).map(([id, s]) => ({ id, label: s.label }));
export const DEFAULT_BOTTLE = BOTTLE_SHAPES[0].id;

const EMPTY_COLOR = "#E9E1D0";
let seq = 0;

const grad = (id, stops, dir = 'x1="0" y1="0" x2="1" y2="0"') =>
  `<linearGradient id="${id}" ${dir}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;

// 뚜껑과 목. neck = 유리 목이 시작하는 높이
function capSvg(type, y, u) {
  const collar = `<path d="M84 ${y - 12}H116V${y + 3}H84Z" fill="url(#${u}m)"/><path d="M84 ${y - 7}H116M84 ${y - 2}H116" stroke="#6E5228" stroke-opacity=".45" stroke-width="1"/>`;
  const t = y - 12;
  if (type === "ball") {
    return `${collar}<path d="M92 ${t - 8}H108V${t}H92Z" fill="url(#${u}g)" stroke="var(--bottle-line)"/>
      <circle cx="100" cy="${t - 29}" r="23" fill="url(#${u}b)" stroke="var(--bottle-line)"/>
      <path d="M83 ${t - 17}Q100 ${t - 3} 117 ${t - 17}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="104" cy="${t - 25}" r="13" fill="#fff" fill-opacity=".22"/>
      <ellipse cx="91" cy="${t - 39}" rx="5" ry="7" fill="#fff" fill-opacity=".85" transform="rotate(32 91 ${t - 39})"/>`;
  }
  if (type === "crystal") {
    return `${collar}<path d="M90 ${t}H110L132 ${t - 32}L116 ${t - 52}H84L68 ${t - 32}Z" fill="url(#${u}b)" stroke="var(--bottle-line)" stroke-linejoin="round"/>
      <path d="M68 ${t - 32}H132M84 ${t - 52}L90 ${t - 32}L96 ${t}M116 ${t - 52}L110 ${t - 32}L104 ${t}M90 ${t - 32}L100 ${t - 52}L110 ${t - 32}" fill="none" stroke="#fff" stroke-opacity=".75"/>
      <path d="M68 ${t - 32}L84 ${t - 52}L90 ${t - 32}Z" fill="#fff" fill-opacity=".6"/><path d="M110 ${t - 32}H132L104 ${t}Z" fill="#5B5342" fill-opacity=".16"/>`;
  }
  if (type === "dome") {
    return `${collar}<path d="M76 ${t}V${t - 22}Q76 ${t - 42} 100 ${t - 42}Q124 ${t - 42} 124 ${t - 22}V${t}Z" fill="url(#${u}m)"/>
      <path d="M76 ${t - 7}H124" stroke="#6E5228" stroke-opacity=".5"/><path d="M85 ${t - 10}V${t - 22}Q85 ${t - 32} 93 ${t - 35}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (type === "spire") {
    return `${collar}<path d="M93 ${t}C94 ${t - 14} 82 ${t - 22} 84 ${t - 36}C86 ${t - 50} 97 ${t - 56} 100 ${t - 74}C103 ${t - 56} 114 ${t - 50} 116 ${t - 36}C118 ${t - 22} 106 ${t - 14} 107 ${t}Z" fill="url(#${u}b)" stroke="var(--bottle-line)"/>
      <path d="M100 ${t - 68}V${t - 2}M100 ${t - 60}C92 ${t - 44} 91 ${t - 26} 98 ${t - 4}" fill="none" stroke="#fff" stroke-opacity=".75"/>
      <ellipse cx="91" cy="${t - 38}" rx="3" ry="8" fill="#fff" fill-opacity=".8"/>`;
  }
  if (type === "fan") {
    const rays = [66, 78, 89, 100, 111, 122, 134].map((x) => `M100 ${t}L${x} ${t - 38 - 14 * (1 - ((x - 100) / 38) ** 2)}`).join("");
    return `${collar}<path d="M92 ${t}L58 ${t - 32}Q66 ${t - 56} 100 ${t - 58}Q134 ${t - 56} 142 ${t - 32}L108 ${t}Z" fill="url(#${u}b)" stroke="var(--bottle-line)" stroke-linejoin="round"/>
      <path d="${rays}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.3"/>
      <path d="M58 ${t - 32}Q66 ${t - 56} 100 ${t - 58}L100 ${t}H92Z" fill="#fff" fill-opacity=".28"/>`;
  }
  if (type === "pump") {
    return `<path d="M108 ${t - 15}C132 ${t - 16} 132 ${t - 28} 146 ${t - 28}" fill="none" stroke="#6E2433" stroke-width="5"/>
      ${collar}<path d="M90 ${t}V${t - 14}H78V${t - 21}H110V${t - 14}V${t}Z" fill="url(#${u}m)"/><rect x="74" y="${t - 22}" width="5" height="9" fill="#7D6033"/>
      <path d="M94 ${t - 21}V${t - 29}Q100 ${t - 35} 106 ${t - 29}V${t - 21}Z" fill="url(#${u}m)"/>
      <path d="M184 ${t - 28}Q193 ${t - 24} 190 ${t - 6}" fill="none" stroke="#C9A66B" stroke-width="2"/>
      <path d="M186 ${t - 6}h8l3 36h-14Z" fill="#7A1F2B"/><path d="M187 ${t + 2}l-1 27M190 ${t + 2}v28M193 ${t + 2}l1 27" stroke="#D9A6A0" stroke-opacity=".6"/><rect x="185.5" y="${t - 9}" width="9" height="6" rx="1" fill="#C9A66B"/>
      <ellipse cx="164" cy="${t - 28}" rx="22" ry="17" fill="#7A1F2B" stroke="var(--bottle-line)"/>
      <path d="M144 ${t - 34}Q164 ${t - 44} 184 ${t - 34}M142 ${t - 28}H186M144 ${t - 22}Q164 ${t - 12} 184 ${t - 22}M152 ${t - 42}Q146 ${t - 28} 152 ${t - 14}M164 ${t - 45}V${t - 11}M176 ${t - 42}Q182 ${t - 28} 176 ${t - 14}" fill="none" stroke="#C9A66B" stroke-opacity=".6"/>
      <ellipse cx="157" cy="${t - 35}" rx="7" ry="4" fill="#fff" fill-opacity=".38" transform="rotate(-20 157 ${t - 35})"/>`;
  }
  if (type === "trigger") {
    return `<path d="M82 ${y + 2}V${y - 14}Q82 ${y - 17} 85 ${y - 17}H115Q118 ${y - 17} 118 ${y - 14}V${y + 2}Z" fill="url(#${u}p)" stroke="var(--bottle-line)" stroke-width=".8"/>
      <path d="M88 ${y - 14}V${y - 1}M94 ${y - 14}V${y - 1}M100 ${y - 14}V${y - 1}M106 ${y - 14}V${y - 1}M112 ${y - 14}V${y - 1}" stroke="#fff" stroke-opacity=".2" stroke-width="1.6"/>
      <path d="M76 ${y - 36}C74 ${y - 22} 66 ${y - 14} 58 ${y - 5}L64 ${y - 2}C75 ${y - 9} 84 ${y - 20} 86 ${y - 36}Z" fill="#26262B" stroke="var(--bottle-line)" stroke-width=".8" stroke-linejoin="round"/>
      <path d="M90 ${y - 17}V${y - 34}H62V${y - 54}H108Q130 ${y - 54} 134 ${y - 36}Q124 ${y - 38} 114 ${y - 30}L110 ${y - 17}Z" fill="url(#${u}h)" stroke="var(--bottle-line)" stroke-width=".8" stroke-linejoin="round"/>
      <path d="M50 ${y - 52}H62V${y - 36}H50Z" fill="#33333A" stroke="var(--bottle-line)" stroke-width=".8"/>
      <path d="M68 ${y - 49}H106Q118 ${y - 49} 124 ${y - 43}" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  const wood = type === "wood";
  return `${collar}<path d="M72 ${t}V${t - 38}Q72 ${t - 42} 76 ${t - 42}H124Q128 ${t - 42} 128 ${t - 38}V${t}Z" fill="url(#${u}${wood ? "w" : "n"})" stroke="var(--bottle-line)" stroke-width=".8"/>
    ${wood
      ? `<path d="M78 ${t - 41}Q84 ${t - 20} 79 ${t}M90 ${t - 41}Q86 ${t - 18} 91 ${t}M101 ${t - 41}Q108 ${t - 22} 102 ${t}M113 ${t - 41}Q109 ${t - 20} 115 ${t}M122 ${t - 41}V${t}" fill="none" stroke="#4A2E1A" stroke-opacity=".4"/>`
      : `<path d="M72 ${t - 6}H128" stroke="#C9A66B" stroke-width="1.6"/><path d="M80 ${t - 36}V${t - 11}" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round"/>`}`;
}

// 유리병: 속의 향 색이 다 비치고 유리 두께와 빛이 겹친다
function glassBody(s, u, liquid) {
  const top = s.liquidTop;
  return `<path d="${s.body}" fill="var(--bottle-glass)"/>
    <g clip-path="url(#${u}o)">
      <rect y="${top}" width="200" height="${262 - top}" fill="url(#${u}t)"/>
    </g>
    <path d="${s.body}" fill="url(#${u}g)"/>
    <g clip-path="url(#${u}i)">
      ${liquid}
      <rect x="${100 - s.half}" y="${top - 30}" width="${s.half * 2}" height="180" fill="url(#${u}s)"/>
      <ellipse cx="100" cy="${top}" rx="${s.half}" ry="5" fill="#fff" fill-opacity=".5"/>
      <ellipse cx="112" cy="252" rx="${s.half * 0.7}" ry="13" fill="#fff" fill-opacity=".24"/>
    </g>
    <g clip-path="url(#${u}o)" fill="none" stroke="#fff">
      ${s.facets ? `<path d="${s.facets}" fill="#fff" fill-opacity=".07" stroke-opacity=".5"/>` : ""}
      ${s.arch ? `<path d="${s.arch}" fill="#fff" fill-opacity=".06" stroke-opacity=".5" stroke-width="1.4"/>` : ""}
      ${s.ring ? `<circle cx="${s.ring[0]}" cy="${s.ring[1]}" r="${s.ring[2]}" fill="#fff" fill-opacity=".08" stroke-opacity=".55" stroke-width="1.4"/>` : ""}
      ${s.ribs ? s.ribs.map((x) => `<path d="M${x} 98V254" stroke-opacity=".34" stroke-width="3.4"/><path d="M${x + 5} 98V254" stroke="#1A130A" stroke-opacity=".17" stroke-width="3"/>`).join("") : ""}
      ${s.etch ? `<path d="${s.etch}" stroke="#1A130A" stroke-opacity=".14" stroke-width="1.4" transform="translate(1.4 .8)"/><path d="${s.etch}" stroke-opacity=".5" stroke-width="1.2"/>` : ""}
      ${s.planes ? s.planes.map((d, i) => `<path d="${d}" fill="${i === 1 ? "#1A130A" : "#fff"}" fill-opacity="${i === 1 ? 0.13 : 0.2}" stroke="none"/>`).join("") : ""}
      ${s.cuts ? `<path d="${s.cuts.map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join("")}" stroke-opacity=".6"/>` : ""}
      <path d="M${100 - s.half + 15} ${top + 14}V${s.round || s.ring || s.cuts ? 196 : 232}" stroke-opacity=".62" stroke-width="5" stroke-linecap="round"/>
      <path d="M${100 + s.half - 12} ${top + 40}V${s.round || s.ring || s.cuts ? 188 : 206}" stroke-opacity=".38" stroke-width="2.4" stroke-linecap="round"/>
    </g>`;
}

// 불투명한 통: 향 색 없이 통과 뚜껑만 그린다
function opaqueSvg(s, u, neckY) {
  return `<svg class="bottle-svg" viewBox="0 0 200 268" aria-hidden="true" focusable="false">
    <defs>
      ${grad(`${u}p`, [[0, "#141417"], [0.18, "#5A5A62"], [0.34, "#2B2B30"], [0.75, "#1C1C20"], [0.93, "#44444B"], [1, "#141417"]])}
      ${grad(`${u}h`, [[0, "#4A4A52"], [0.5, "#2A2A2F"], [1, "#17171A"]], 'x1="0" y1="0" x2="0" y2="1"')}
      <radialGradient id="${u}k"><stop offset="0" stop-color="#1A130A" stop-opacity=".45"/><stop offset="1" stop-color="#1A130A" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="100" cy="263" rx="${s.half + 14}" ry="8" fill="url(#${u}k)"/>
    <path d="${s.body}" fill="url(#${u}p)" stroke="var(--bottle-line)" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M${100 - s.half} 136Q100 145 ${100 + s.half} 136M${100 - s.half} 238Q100 247 ${100 + s.half} 238" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.4"/>
    <path d="M${100 - s.half + 11} 124V250" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="4" stroke-linecap="round"/>
    ${capSvg(s.cap, neckY, u)}
  </svg>`;
}

/**
 * @param {string} shapeId 병 모양
 * @param {string[]} colors 위에서부터 향 색 (비어 있으면 빈 병)
 */
export function bottleSvg(shapeId, colors) {
  const s = SHAPES[shapeId] || SHAPES[DEFAULT_BOTTLE];
  const u = `pb${++seq}`;
  const neckY = Number(s.body.match(/^M\S+ (\d+)/)[1]);
  if (s.opaque) return opaqueSvg(s, u, neckY);

  const layers = colors.length ? colors : [EMPTY_COLOR];
  const last = layers[layers.length - 1];
  const top = s.liquidTop;
  const depth = 250 - top;

  // 두 번째 색부터는 물결 모양으로, 윗부분이 투명하게 시작해 앞 색과 섞인다
  const bands = layers.slice(1).map((color, i) => {
    const y = top + (depth * (i + 1)) / layers.length - 20;
    const a = i % 2 ? -11 : 11;
    return {
      def: grad(`${u}l${i}`, [[0, color, 0], [0.32, color, 0.72], [0.55, color, 1]], `gradientUnits="userSpaceOnUse" x1="0" y1="${y - 8}" x2="0" y2="${y + 56}"`),
      svg: `<path d="M10 ${y}Q55 ${y - a} 100 ${y}T190 ${y}V270H10Z" fill="url(#${u}l${i})"/>
        <path d="M10 ${y + 24}Q55 ${y + 24 + a} 100 ${y + 20}T190 ${y + 26}V270H10Z" fill="${color}" fill-opacity=".35"/>`
    };
  });

  const liquid = `
      <rect y="${top}" width="200" height="${270 - top}" fill="${layers[0]}"/>
      ${bands.map((b) => b.svg).join("")}`;

  return `<svg class="bottle-svg" viewBox="0 0 200 268" aria-hidden="true" focusable="false">
    <defs>
      ${grad(`${u}g`, [[0, "#6F6654", 0.42], [0.1, "#fff", 0.6], [0.3, "#fff", 0.16], [0.75, "#fff", 0.12], [0.92, "#fff", 0.5], [1, "#6F6654", 0.45]])}
      ${grad(`${u}b`, [[0, "#fff", 0.95], [0.45, "#D9D3C4", 0.75], [1, "#8F8774", 0.75]], 'x1="0" y1="0" x2="1" y2="1"')}
      ${grad(`${u}m`, [[0, "#7D6033"], [0.2, "#E9D3A2"], [0.38, "#C6A163"], [0.7, "#A07C43"], [0.88, "#DDBF85"], [1, "#74572C"]])}
      ${grad(`${u}w`, [[0, "#6B4528"], [0.25, "#B98B5E"], [0.6, "#94683F"], [1, "#5B3A21"]])}
      ${grad(`${u}n`, [[0, "#0F1A30"], [0.22, "#4A5F8C"], [0.45, "#24365C"], [1, "#0F1A30"]])}
      ${grad(`${u}s`, [[0, "#1A130A", 0.42], [0.16, "#1A130A", 0.08], [0.34, "#fff", 0.2], [0.55, "#fff", 0], [0.86, "#1A130A", 0.1], [1, "#1A130A", 0.4]])}
      ${grad(`${u}t`, [[0, layers[0], 0.12], [0.45, layers[0], 0.3], [1, last, 0.6]], 'x1="0" y1="0" x2="0" y2="1"')}
      <radialGradient id="${u}c"><stop offset="0" stop-color="${last}" stop-opacity=".6"/><stop offset="1" stop-color="${last}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}k"><stop offset="0" stop-color="#1A130A" stop-opacity=".38"/><stop offset="1" stop-color="#1A130A" stop-opacity="0"/></radialGradient>
      ${bands.map((b) => b.def).join("")}
      <clipPath id="${u}o"><path d="${s.body}"/></clipPath>
      <clipPath id="${u}i"><path d="${s.body}" transform="translate(9.5 8) scale(.905 .92)"/></clipPath>
    </defs>
    <ellipse cx="102" cy="264" rx="${s.half + 18}" ry="13" fill="url(#${u}c)"/>
    <ellipse cx="100" cy="263" rx="${s.half + 6}" ry="6" fill="url(#${u}k)"/>
    ${glassBody(s, u, liquid)}
    <path d="${s.body}" fill="none" stroke="var(--bottle-line)" stroke-width="1.3" stroke-linejoin="round"/>
    ${capSvg(s.cap, neckY, u)}
  </svg>`;
}
