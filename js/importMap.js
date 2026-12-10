/**
 * importMap.js
 * 무신사 상품 정보 → 내 옷장 카테고리·세부 종류·색상 추정
 * (확장프로그램 "무신사 도우미"의 옷장 담기에서 사용. 추정값이라 등록 전에 직접 확인한다.)
 */

import { CATEGORIES, SUBCATEGORIES, COLORS } from "./config.js";

// 위에서부터 먼저 맞는 규칙을 쓴다. test 는 "1차 > 2차 > 전체경로 > 상품명"을 합친 문자열에 적용.
const CATEGORY_RULES = [
  // 아우터 쪽에 있지만 옷장에서는 니트/스웨트로 분류하는 것들
  { test: /카디건|가디건/, category: "니트", subcategory: "가디건" },
  { test: /니트\s*(집업|짚업)/, category: "니트", subcategory: "니트집업" },
  { test: /니트\s*베스트|스웨터\s*베스트/, category: "니트", subcategory: "니트 베스트" },
  { test: /후드\s*(집업|짚업)/, category: "스웨트", subcategory: "후드집업" },

  // 아우터
  { test: /패딩|헤비\s*아우터|다운/, category: "아우터", subcategory: "패딩" },
  { test: /코트/, category: "아우터", subcategory: "코트" },
  { test: /레더|라이더스|무스탕/, category: "아우터", subcategory: "레더자켓" },
  { test: /트러커|데님\s*(재킷|자켓)/, category: "아우터", subcategory: "데님자켓" },
  { test: /플리스|뽀글이|후리스/, category: "아우터", subcategory: "플리스" },
  { test: /블레이저|슈트\s*\/?\s*블레이저/, category: "아우터", subcategory: "블레이저" },
  { test: /나일론|코치|아노락|윈드브레이커|바람막이/, category: "아우터", subcategory: "윈드브레이커" },
  { test: /사파리|헌팅|워크\s*(재킷|자켓)|초어|커버올/, category: "아우터", subcategory: "워크자켓" },
  { test: /베스트|조끼/, category: "아우터", subcategory: "베스트" },
  { test: /아우터|재킷|자켓|점퍼|블루종|MA-1/i, category: "아우터", subcategory: "" },

  // 상의
  { test: /니트|스웨터/, category: "니트", subcategory: "" },
  { test: /후드\s*티|후디|후드/, category: "스웨트", subcategory: "후드티" },
  { test: /맨투맨|스웨트\s*셔츠|스웨트셔츠|스웻셔츠/, category: "스웨트", subcategory: "맨투맨" },
  { test: /셔츠\s*\/\s*블라우스|(?<!티\s?)셔츠/, category: "셔츠", subcategory: "" },
  { test: /반소매|반팔/, category: "티셔츠", subcategory: "반팔 티셔츠" },
  { test: /긴소매|긴팔|롱슬리브/, category: "티셔츠", subcategory: "긴팔 티셔츠" },
  { test: /티셔츠|상의/, category: "티셔츠", subcategory: "" },

  // 하의
  { test: /데님\s*팬츠|청바지|진\s*팬츠/, category: "하의", subcategory: "데님" },
  { test: /슬랙스|슈트\s*팬츠/, category: "하의", subcategory: "슬랙스" },
  { test: /카고/, category: "하의", subcategory: "카고 팬츠" },
  { test: /퍼티그/, category: "하의", subcategory: "퍼티그 팬츠" },
  { test: /트레이닝|조거|스웨트\s*팬츠|스웻\s*팬츠/, category: "하의", subcategory: "트레이닝 팬츠" },
  { test: /숏\s*팬츠|쇼츠|반바지/, category: "하의", subcategory: "쇼츠" },
  { test: /치노|코튼\s*팬츠/, category: "하의", subcategory: "치노 팬츠" },
  { test: /바지|팬츠/, category: "하의", subcategory: "" },

  // 신발
  { test: /부츠|워커/, category: "부츠", subcategory: "" },
  { test: /로퍼/, category: "구두", subcategory: "로퍼" },
  { test: /구두|더비|옥스퍼드|옥스포드\s*슈즈|윙팁/, category: "구두", subcategory: "" },
  { test: /스니커즈|운동화|러닝화|신발/, category: "스니커즈", subcategory: "" },

  // 모자
  { test: /비니/, category: "모자", subcategory: "비니" },
  { test: /버킷/, category: "모자", subcategory: "버킷햇" },
  { test: /캠프\s*캡/, category: "모자", subcategory: "캠프캡" },
  { test: /헌팅\s*캡|베레/, category: "모자", subcategory: "헌팅캡" },
  { test: /볼캡|야구\s*모자|캡|모자/, category: "모자", subcategory: "볼캡" },

  // 기타
  { test: /벨트/, category: "기타", subcategory: "벨트" },
  { test: /가방|백팩|토트|크로스백|숄더백/, category: "기타", subcategory: "가방" },
  { test: /양말|삭스|레그웨어/, category: "기타", subcategory: "양말" },
  { test: /액세서리|주얼리|목걸이|반지|시계|머플러|목도리|장갑/, category: "기타", subcategory: "액세서리" }
];

// 세부 종류를 상품명으로 한 번 더 좁히는 규칙 (카테고리가 정해진 뒤 적용)
const SUB_REFINE = {
  "부츠": [
    [/첼시/, "첼시 부츠"], [/서비스/, "서비스 부츠"], [/모카신|목토/, "모카신 부츠"], [/워크|워커/, "워크 부츠"]
  ],
  "구두": [
    [/더비/, "더비 슈즈"], [/옥스퍼드|옥스포드/, "옥스퍼드 슈즈"], [/로퍼/, "로퍼"], [/윙팁/, "윙팁"]
  ],
  "스니커즈": [
    [/하이/, "하이탑"], [/러닝|런닝/, "러닝화"], [/캔버스|척/, "캔버스화"], [/트레일/, "트레일화"], [/로우/, "로우탑"]
  ],
  "셔츠": [
    [/옥스포드|옥스퍼드|OCBD/i, "옥스포드 셔츠"], [/데님|샴브레이/, "데님 셔츠"], [/체크|깅엄|플란넬/, "체크 셔츠"]
  ],
  "티셔츠": [
    [/포켓/, "포켓 티셔츠"], [/프린팅|그래픽|로고/, "프린팅 티셔츠"]
  ],
  "하의": [
    [/카고/, "카고 팬츠"], [/퍼티그/, "퍼티그 팬츠"], [/치노/, "치노 팬츠"]
  ]
};

// 구체적인 이름을 먼저 본다 (예: "스카이 블루"를 "블루"보다 먼저)
const COLOR_WORDS = [
  ["라이트 그레이", /라이트\s*그레이|light\s*gr[ae]y|멜란지/i], ["차콜", /차콜(\s*그레이)?|charcoal(\s*gr[ae]y)?/i],
  ["다크 브라운", /다크\s*브라운|dark\s*brown|초코/i], ["스카이 블루", /스카이(\s*블루)?|sky\s*blue|라이트\s*블루|light\s*blue/i],
  ["아이보리", /아이보리|ivory|크림|cream|에크루|ecru/i], ["오트밀", /오트밀|oatmeal/i], ["카멜", /카멜|camel|\btan\b/i],
  ["인디고", /인디고|indigo|데님\s*블루/i], ["버건디", /버건디|burgundy|와인|wine/i], ["머스타드", /머스타드|mustard/i],
  ["블랙", /블랙|black/i], ["화이트", /화이트|white/i], ["그레이", /그레이|gray|grey/i],
  ["네이비", /네이비|navy/i], ["베이지", /베이지|beige|샌드|sand/i], ["브라운", /브라운|brown|모카/i],
  ["카키", /카키|khaki|올리브|olive/i], ["블루", /블루|blue/i], ["민트", /민트|mint/i], ["그린", /그린|green/i],
  ["레드", /레드|\bred\b/i], ["핑크", /핑크|pink/i], ["오렌지", /오렌지|orange/i], ["옐로우", /옐로우|yellow/i],
  ["퍼플", /퍼플|purple|라벤더|lavender/i]
];

/**
 * @param {{categoryDepth1?: string, categoryDepth2?: string, categoryPath?: string, name?: string, colorHint?: string}} item
 * @returns {{category: string, subcategory: string, color: string}}
 */
export function mapMusinsaItem(item = {}) {
  const head = [item.categoryDepth1, item.categoryDepth2, item.categoryPath].filter(Boolean).join(" > ");
  const name = item.name || "";

  // 무신사 분류를 먼저 보고, 못 찾으면 상품명까지 포함해서 본다
  let rule = CATEGORY_RULES.find(r => r.test.test(head)) || CATEGORY_RULES.find(r => r.test.test(`${head} ${name}`));
  let category = rule && CATEGORIES.includes(rule.category) ? rule.category : "";
  let subcategory = rule ? rule.subcategory : "";

  if (category && SUB_REFINE[category]) {
    const hit = SUB_REFINE[category].find(([re]) => re.test(name));
    if (hit) subcategory = hit[1];
  }
  if (subcategory && !(SUBCATEGORIES[category] || []).includes(subcategory)) subcategory = "";

  return { category, subcategory, color: guessColor(item.colorHint || name) };
}

// 색이 딱 하나만 언급됐을 때만 채운다 (여러 색 상품은 비워 둠)
function guessColor(text) {
  if (!text || /\d+\s*(color|컬러|col)/i.test(text)) return "";
  // 찾은 글자는 지워 가며 본다 ("스카이 블루"가 "블루"로 한 번 더 잡히지 않게)
  let rest = text;
  const hits = [];
  for (const [c, re] of COLOR_WORDS) {
    if (re.test(rest)) {
      hits.push(c);
      rest = rest.replace(new RegExp(re.source, "gi"), " ");
    }
  }
  return hits.length === 1 && COLORS.includes(hits[0]) ? hits[0] : "";
}
