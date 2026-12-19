// 預警 → 生活主題的分類（交叉分析和「今年要注意」共用同一份），以及「今年要注意」的歸納。
// 為什麼獨立一個檔：交叉分析（cross-analysis.js）連紫微、占星、瑪雅都載入，今日頁只需要這張對照表；
// 兩邊共用同一份，才不會交叉分析說「交通」、今日頁卻沒提。
// 2026-12-08 使用者要「說詞確定一點，例如今年開車要注意」：把一年的預警歸納成生活領域，直接講要注意什麼、
// 怎麼做，每一項附依據（哪幾筆預警）。仍然不寫「一定、車禍」這類定論。
// 同一天使用者再問「注意開車是不是照我說的刻意做的、會不會失去真實性」：依據的災煞、羊刃在古書是突發的意外、
// 受傷，沒有特指交通；屬鼠碰午年，傳統第一句講的是沖太歲。所以改名「意外與出門安全」、寫出處，碰到太歲先講太歲。

import { PILLAR_THEME } from './warning-texts.js';
import { lifeAt } from './age.js';

/**
 * 「今年要注意」的生活領域（代號和交叉分析的主題相同；整體狀態、學業沒有預警會對到，不列）。
 * 直接講要注意什麼、怎麼做，不再只寫「傳統說…機會高」；不用定論式的字眼（tests/warning-focus.test.js 掃描）。
 * 放這裡不放 warning-texts.js：那個檔流日也要用、第一次打開就下載，這些字只有人生時間軸和今日卡用到時才需要。
 */
export const FOCUS = {
  // 依據只會是災煞、羊刃（SHENSHA_TOPICS）。建議裡講開車，是把古書的「突發的意外」套到現代生活：出處要寫明，
  // 不寫的話看起來像古書說了會出車禍（使用者就是因此懷疑是照他的要求刻意加的）
  travel: {
    label: '意外與出門安全',
    advice: '開車、騎車放慢，不趕時間，長途和夜間能免則免；運動、爬高、用刀具多留意。',
    note: '出處：災煞古書又名白虎煞，主突發的意外；羊刃是剛強衝動、容易和人起衝突或受傷。古書沒有特指交通，提醒開車、騎車放慢是現代生活的套用。',
  },
  health: { label: '身體健康', advice: '作息正常，運動、爬高多留意；身體不舒服早點看醫生，該做的檢查不要拖。' },
  family: { label: '家人與住所', advice: '多關心家中長輩；搬家、裝修先評估好再動。' },
  money: { label: '錢財', advice: '大筆支出、借錢給人、替人作保都先緩，留一筆預備金。' },
  love: { label: '感情與伴侶', advice: '和另一半有摩擦先冷靜再談，重要的事當面講清楚。' },
  career: { label: '工作', advice: '工作上的變動和摩擦比較多，重要的事留文字紀錄；想換工作先找好下一份。' },
  change: { label: '生活變動', advice: '換工作、搬家這類大決定先評估、留退路，不要一次到位。' },
};
/**
 * 孩子（未滿 18 歲）、長輩（六十歲以上）那一年的講法：哪些預警算進哪個領域照舊，只換名稱、做法、出處說明（沒寫的照大人版）。
 * 2026-12-17 人生時間軸看六歲的小寶（虛構）寫「開車、騎車放慢」「感情與伴侶：和另一半有摩擦」「想換工作先找好下一份」；
 * 八十一歲的阿嬤寫「多關心家中長輩」。日柱在孩子是自己的生活與心情、月柱是讀書與同學（age.js 的 YOUNG_LIUNIAN），
 * 所以孩子的感情改「心情」、工作改「學業與同學」。
 */
export const FOCUS_LIFE = {
  young: {
    travel: {
      advice: '上下學、過馬路、騎腳踏車多留意，大人多陪同；運動、爬高、玩耍多留意。',
      note: '出處：災煞古書又名白虎煞，主突發的意外；羊刃是剛強衝動、容易和人起衝突或受傷。古書沒有特指交通，提醒上下學、過馬路留意是現代生活的套用。',
    },
    family: { advice: '家裡有變動（搬家、轉學）先說清楚，給時間適應；家人多陪伴、多照應。' },
    money: { label: '零用錢', advice: '零用錢記帳、有計畫地花，不借錢給同學、不亂買。' },
    love: { label: '心情', advice: '心情起伏比較大，累了先休息，有心事跟家人或老師說。' },
    career: { label: '學業與同學', advice: '功課和同學相處容易有變動、摩擦，多關心學校的事，有狀況早點和老師溝通。' },
    change: { advice: '搬家、轉學這類大事先說清楚，給時間適應，不要一次到位。' },
  },
  old: {
    travel: {
      advice: '出門、上下樓梯、洗澡防滑多留意；開車、騎車放慢，夜間少出門。',
      note: '出處：災煞古書又名白虎煞，主突發的意外；羊刃是剛強衝動、容易和人起衝突或受傷。古書沒有特指交通，提醒出門、上下樓梯留意是現代生活的套用。',
    },
    health: { advice: '作息正常，走路、上下樓梯多留意；身體不舒服早點看醫生，定期檢查不要拖。' },
    family: { advice: '家人多聯絡、多照應；搬家、裝修先評估好再動。' },
    money: { advice: '大筆的錢不借人、不作保，留意詐騙，留一筆預備金。' },
    love: { label: '伴侶與家人', advice: '和另一半、家人有摩擦先冷靜再談，重要的事當面講清楚。' },
    career: { label: '手上的事', advice: '手上的事和朋友來往容易有變動、摩擦，重要的事留文字紀錄，不急著做大改變。' },
    change: { advice: '搬家、大筆花費這類大決定先和家人商量、留退路，不要一次到位。' },
  },
};

/** 某個領域照年紀的講法（label、advice、note）：孩子、長輩蓋在大人版上面 */
export const focusWords = (topic, life = 'work') => ({ ...FOCUS[topic], ...((FOCUS_LIFE[life] && FOCUS_LIFE[life][topic]) || {}) });

/** 安全的排前面：出事的代價最大、預防最便宜；其他照影響生活的範圍排 */
export const FOCUS_ORDER = ['travel', 'health', 'family', 'money', 'love', 'career', 'change'];

/** 綜合解讀的主題（synthesis-texts.js）→ 交叉分析的主題；人際、心情、表達不在 8 個主題裡 */
export const THEME_TOPIC = { 自我: ['overall'], 工作: ['career'], 錢: ['money'], 感情: ['love'], 家庭: ['family'], 子女: ['family'], 身體: ['health'], 學習: ['study'], 變動: ['change'] };
// 預警的類別 → 主題。太歲照綜合解讀都算「變動」，值太歲、沖太歲另照人生專題算健康，沖太歲的說明是「搬家、換工作、家庭變化」
const TAISUI_TOPICS = { 值太歲: ['change', 'health'], 沖太歲: ['change', 'family', 'health'], 刑太歲: ['change'], 害太歲: ['change'], 破太歲: ['change'] };
// 神煞照預警的說明文字（羊刃「開車放慢」、災煞「開車、騎車放慢」）；預警把神煞定為只提醒，交叉分析只拿來當依據、不算方向
const SHENSHA_TOPICS = { 羊刃: ['health', 'travel'], 飛刃: ['health'], 劫煞: ['money'], 災煞: ['travel', 'health'], 白虎: ['family', 'health'], 白虎坊間: ['family', 'health'] };

/** 一筆預警管哪些主題 */
export function warningTopicsOf(w, type) {
  const t = w.trigger.type;
  if (w.category === 'taisui') return TAISUI_TOPICS[t];
  if (w.category === 'shensha') return SHENSHA_TOPICS[t];
  if (w.category === 'cycle') return t === '歲運並臨' ? ['overall'] : ['change'];
  // 伏吟、天剋地沖：那一柱管的事，加上人生專題的健康、綜合解讀的變動
  if (w.category === 'ganzhi') return [...THEME_TOPIC[PILLAR_THEME[w.pillar]], 'health', 'change'];
  // 地支沖合：生肖在流月是「家庭、長輩、居住」（人生時間軸的說法），在流日是「重要決定與簽約能緩就緩」
  if (w.pillar === '生肖') return type === 'day' ? ['overall'] : ['family'];
  if (w.pillar === '大運' || w.pillar === '流年') return ['change'];
  // 人生專題的健康年份也看流年沖日支
  if (w.pillar === '日柱' && t === '六沖' && type === 'year') return ['love', 'health'];
  return THEME_TOPIC[PILLAR_THEME[w.pillar]];
}

/** 綜合解讀的「今年」：犯太歲、伏吟、天剋地沖、沖大運的那一年，整體也要小心（干支是喜用的年份就變成好壞都有） */
export function warningTopics(w, type) {
  const wide = type === 'year' && (w.category === 'taisui' || w.category === 'ganzhi' || (w.category === 'cycle' && w.trigger.type !== '歲運並臨'));
  return wide ? ['overall', ...warningTopicsOf(w, type)] : warningTopicsOf(w, type);
}

// 列進「要注意」的：太歲、伏吟、天剋地沖、沖大運、神煞、地支六沖。刑、害、破、自刑和各種合不列——
// 流年幾乎每年都碰得到其中幾個（2026-12-04 的規格定為只提醒），列了等於每年都要注意、沒有重點。
const counts = (w) => (w.category === 'branch' ? w.trigger.type === '六沖' : true);

/**
 * 一段期間的預警歸納成要注意的生活領域：安全的排前面（出事的代價最大、預防最便宜），每一項附依據（預警的名稱）。
 * @param warnings yearWarnings／monthWarnings 的結果
 * @param life 那一年的年紀（age.js 的 lifeAt）：哪些領域、依據不變，名稱和做法照年紀講
 * @returns {Array<{topic:string,label:string,advice:string,basis:string[]}>}
 */
export function focusAreas(warnings, type = 'year', life = 'work') {
  const basis = new Map();
  for (const t of FOCUS_ORDER) {
    const titles = [...new Set(warningsFor(warnings, t, type).map((w) => w.title))];
    if (titles.length) basis.set(t, titles);
  }
  return FOCUS_ORDER.filter((t) => basis.has(t)).map((t) => {
    const f = focusWords(t, life);
    return { topic: t, label: f.label, advice: f.advice, basis: basis.get(t), note: f.note || null };
  });
}

/**
 * 今日頁的「今年要注意」：照出生年算今年幾歲再歸納，和人生時間軸今年那一列同一套講法。
 * 放這裡不放 today.js：今日頁是第一次打開就下載的檔，多 import 一個 age.js 會超過首次開啟預算。
 */
export const yearFocus = (warnings, birthYear, year) => focusAreas(warnings, 'year', lifeAt(birthYear, year));

/**
 * 一段期間裡算進某個生活領域的預警（照原本的順序）。focusAreas 和人生專題的「健康」共用：
 * 以前健康專題自己挑（只看伏吟、天剋地沖、沖日支、太歲），不看災煞、白虎、羊刃，
 * 結果時間軸列「身體健康」、健康專題卻說「沒有特別要小心的年份」（虛構的 144 張盤有 40 張打架）。
 */
export function warningsFor(warnings, topic, type = 'year') {
  return (warnings || []).filter((w) => counts(w) && (warningTopicsOf(w, type) || []).includes(topic));
}

/** 這一年碰到的太歲（值、沖、刑、害、破；一年可能同時兩個，例如沖又刑），照預警的先後；沒有就是空陣列 */
export function taisuiOf(warnings) {
  return [...new Set((warnings || []).filter((w) => w.category === 'taisui').map((w) => w.title))];
}

/**
 * 今日頁的一句話：「今年（丙午年）沖太歲，最要注意 A，其次是 B、C（依據：…）。」沒有要注意的回 null，不硬講。
 * 碰到太歲先講太歲，再講生活領域（領域照安全優先排）：傳統上太歲是那一年的第一句話，只講「最要注意意外」
 * 會讓神煞的提醒看起來比太歲重要。開頭講過的太歲不再列進依據。
 * 依據最多列 3 筆、其餘寫「等」：今日卡在手機上一行約 20 字，全列會拉成五六行；完整的在人生時間軸。
 * before（立春的 { m, d }）：1 月到立春前，今天所在的流年是上一年，開頭寫「立春（2/4）前還是丙午年，」不寫「今年」
 * （第五十四輪：月曆上已經是 2027 年，「今年（丙午年）值太歲」讀起來像 2027 年犯太歲）。
 */
export function focusLine(areas, ganzhi, { max = 3, taisui = [], before = null } = {}) {
  if (!areas || !areas.length) return null;
  const top = areas.slice(0, max);
  const basis = [...new Set(top.flatMap((a) => a.basis))].filter((t) => !taisui.includes(t));
  const rest = top.slice(1).map((a) => a.label);
  const head = taisui.length ? `${taisui.join('、')}，` : '';
  const why = basis.length ? `（依據：${basis.slice(0, 3).join('、')}${basis.length > 3 ? '等' : ''}）` : '';
  const lead = before ? `立春（${before.m}/${before.d}）前還是${ganzhi}年，` : `今年（${ganzhi}年）`;
  return `${lead}${head}最要注意${top[0].label}${rest.length ? `，其次是${rest.join('、')}` : ''}${why}。`;
}
