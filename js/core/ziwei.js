// 紫微斗數命盤：交給 iztro（MIT，SylarLong），輸出設定為繁體中文（zh-TW）。
// 時辰用與八字相同的「標準時間」（日光節約時間已扣回），可選真太陽時；23 點起為晚子時（iztro 序號 12）。
// 這個模組只在使用者打開紫微命盤時才被載入（iztro 約 51KB gzip）。

import { astro } from '../../vendor/iztro.js';
import { baziClock, clockEdge, clockEdgeLead, hhmm } from './bazi.js';
import { solarToLunar, leapMonthOf, lunarMonthDays, lunarToSolar } from './calendar.js';
import { addDays } from './date.js';
import { memo } from './memo.js';
import { optionName, settingAsk } from './schools.js';
import { tw } from './zh.js';
import { withTot } from './age.js';

// 命盤格子位置：傳統排法，寅在左下、依逆時針排列地支；4×4 的外圈 12 格
export const GRID = {
  巳: [0, 0], 午: [0, 1], 未: [0, 2], 申: [0, 3],
  辰: [1, 0], 酉: [1, 3],
  卯: [2, 0], 戌: [2, 3],
  寅: [3, 0], 丑: [3, 1], 子: [3, 2], 亥: [3, 3],
};

// 十四主星一句白話（12 宮放大說明裡，沒有專屬文案的宮用這一句再接「這些特質會表現在…」）。
// 太陽原本寫「適合公眾舞台」：「適合……」只在命宮、官祿、財帛講（第二十輪雙星組合同一條線），這一句卻只用在其他宮
const STAR_TEXT = {
  紫微: '帝星，重尊嚴與主導，有領導氣質，也需要被尊重。',
  天機: '智慧星，反應快、善規劃，想得多也容易多變。',
  太陽: '光明熱情，樂於付出、重名譽，在人群裡最能發光。',
  武曲: '財星，務實果斷、重執行，對金錢與目標敏銳。',
  天同: '福星，溫和隨緣、重享受，人緣好。',
  廉貞: '次桃花，精明有原則，情緒與能量都強烈。',
  天府: '庫星，穩重保守、善管理資源，重安全感。',
  太陰: '溫柔細膩，重家庭與內在感受，理財有耐心。',
  貪狼: '多才多藝、交際廣，慾望與好奇心強。',
  巨門: '口才與分析力好，追根究柢，留意口舌是非。',
  天相: '印星，重形象與公平，擅長協調與輔佐。',
  天梁: '蔭星，有長者風範，喜照顧人，重原則。',
  七殺: '將星，獨立有魄力，敢衝敢闖，變動較多。',
  破軍: '開創與破舊立新，勇於改變，起伏也較大。',
};
// 看孩子、長輩時的講法（只換講法，星的特質不變）：「次桃花」講的是感情桃花，孩子和長輩不講（和第二十輪的雙星組合同一條線）；
// 孩子也不講慾望、理財、長者風範。2026-12-18 第二十一輪用虛構的小寶（6 歲）重現：田宅「次桃花，…表現在家庭與居住環境上」、
// 官祿「蔭星，有長者風範，…表現在讀書與學業上」、疾厄「慾望與好奇心強」
const STAR_TEXT_LIFE = withTot({
  tot: {
    武曲: '將星與財星，性子直、說做就做，自己的東西守得緊。', 天府: '庫星，性子穩、愛收東西，重安全感。', 太陰: '溫柔細膩，戀家、黏家人，感受深。',
    巨門: '愛說話、愛問為什麼，不高興也會直接說。', 天相: '印星，愛乾淨、重公平，會看大人的臉色。', 天梁: '蔭星，像個小大人，喜歡照顧人。',
    七殺: '將星，膽子大、不怕生，敢衝敢爬。', 破軍: '好動、愛拆東西，什麼都想重新來過。',
  },
  young: {
    廉貞: '精明有原則，情緒與能量都強烈。',
    太陰: '溫柔細膩，重家庭與內在感受，存錢有耐心。',
    貪狼: '多才多藝、交際廣，好奇心強、想要的東西多。',
    天梁: '蔭星，像個小大人，喜照顧人，重原則。',
  },
  old: { 廉貞: '精明有原則，情緒與能量都強烈。' },
});
/** 星曜一句白話，照被看的人的年紀換講法（life：tot／young／work／old，見 age.js 的 lifeAt） */
export const starTextOf = (name, life = 'work') => STAR_TEXT_LIFE[life]?.[name] || STAR_TEXT[name] || '';

const MUTAGEN_NAME = { 祿: '化祿', 權: '化權', 科: '化科', 忌: '化忌' };

// 流月、流日一次最多算幾天：「今年」是整個農曆年，有閏月的年最長 385 天
export const FLOW_MAX_DAYS = 400;
const MONTH_NAME = ['', '正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

/** 時（0–23）→ iztro 時辰序號（0 早子、1 丑 … 11 亥、12 晚子） */
export function timeIndexOf(h) {
  if (h === 23) return 12;
  return Math.floor((h + 1) / 2);
}

function star(s) {
  return { name: s.name, brightness: s.brightness || '', mutagen: s.mutagen ? MUTAGEN_NAME[s.mutagen] || s.mutagen : '' };
}

/**
 * 紫微的派別（iztro 本身支援的設定；選項清單在 schools.js）：
 * - school：default 通行版／zhongzhou 中州派（實測主星、四化相同，只差劫殺、截路、截空、空亡、龍德、大耗、天傷、天使 8 顆雜曜）
 * - yearDivide：normal 農曆正月初一換年（預設）／exact 立春換年（立春到春節之間出生的人年干支不同：四化、大限順逆、五行局
 *   一定換，主星位置多半跟著換）
 * - sect：和八字的「子時換日」一致——1＝23 點起算隔天（iztro 的 forward），2＝0 點換日（current）
 */
// iztro 的設定是全域的：每次排盤前設好、排完改回預設，不讓一次的選擇影響到別的畫面
const DEFAULT_CONFIG = { algorithm: 'default', yearDivide: 'normal', dayDivide: 'forward' };
const keyOfConfig = (c) => `${c.algorithm}|${c.yearDivide}|${c.dayDivide}`;
let configKey = keyOfConfig(DEFAULT_CONFIG);
function withConfig({ school = 'default', yearDivide = 'normal', sect = 1 }, fn) {
  const config = { algorithm: school === 'zhongzhou' ? 'zhongzhou' : 'default', yearDivide: yearDivide === 'exact' ? 'exact' : 'normal', dayDivide: sect === 2 ? 'current' : 'forward' };
  astro.config(config);
  configKey = keyOfConfig(config);
  try {
    return fn();
  } finally {
    astro.config(DEFAULT_CONFIG);
    configKey = keyOfConfig(DEFAULT_CONFIG);
  }
}

// 同一個人的紫微盤，綜合解讀、紫微、交叉分析、流年各排一次，每次約 20 毫秒（CPU 慢 4 倍的手機上 80 毫秒），
// 換頁時一起卡住畫面。排好的盤記起來：鍵要含派別、年分界、子時設定（同一個生日不同設定排出來的盤不同），
// 盤只拿來讀，horoscope() 不改盤（2026-12-08 查過 iztro 原始碼）。名單通常只有幾個人，記 12 張夠用。
const CHARTS = memo(12);
function solarChart(date, timeIndex, gender) {
  return CHARTS.get(`${configKey}|${date}|${timeIndex}|${gender}`, () => astro.bySolar(date, timeIndex, gender, true, 'zh-TW'));
}
// 照農曆日期排（閏月的《全書》算法用）：日期已經是 iztro 實際用的那一天，呼叫的地方負責別讓晚子時再跨一次日
function lunarChart(date, timeIndex, gender) {
  return CHARTS.get(`${configKey}|L${date}|${timeIndex}|${gender}`, () => astro.byLunar(date, timeIndex, gender, false, true, 'zh-TW'));
}
// 在排盤當中換另一種設定排一張（設定交界提醒）：排完改回「這次」的設定，不是預設——後面流年、流月還要照這次的設定算
function withOther(patch, fn) {
  const [algorithm, yearDivide, dayDivide] = configKey.split('|');
  const cur = { algorithm, yearDivide, dayDivide };
  const other = { ...cur, ...patch };
  astro.config(other);
  configKey = keyOfConfig(other);
  try {
    return fn();
  } finally {
    astro.config(cur);
    configKey = keyOfConfig(cur);
  }
}

/**
 * @param {{date, time, tz, place, fold}} input
 * @param {{gender:'男'|'女', solarTime?:'standard'|'true', at?:{y,m,d}, sect?:1|2, school?:string, yearDivide?:string}} options
 */
export function buildZiwei(input, { gender, solarTime = 'standard', at = null, sect = 1, school = 'default', yearDivide = 'normal', flows = null } = {}) {
  if (!input.time) return { ok: false, error: '紫微命盤需要出生時間（命宮看時辰）。請在名單裡補上時間。' };
  if (gender !== '男' && gender !== '女') return { ok: false, error: '紫微命盤需要性別（大限順逆行看性別）。請在名單裡選擇性別。' };
  // 四化表要在 withConfig 外面先取好：沒有先寫好的派別要向 iztro 取，它自己也會設定、還原 iztro，
  // 包在裡面會把這次的派別設定提早改回預設。流日用它；命盤也帶著（mutagenTable），之後看哪一年、哪一個月都不用再叫 iztro
  const table = yearMutagenTable({ school });
  return withConfig({ school, yearDivide, sect }, () => chartOf(input, { gender, solarTime, at, school, flows, table }));
}

/**
 * 向 iztro 取流年四化表（天干 → [化祿, 化權, 化科, 化忌] 的星）：排一張盤、看 10 個流年。很慢（約 80 毫秒），
 * 只給單元測試比對 KNOWN_TABLES 用，以及 KNOWN_TABLES 沒有的派別。
 */
export function iztroMutagenTable({ school = 'default', yearDivide = 'normal', sect = 1 } = {}) {
  return withConfig({ school, yearDivide, sect }, () => {
    const chart = astro.bySolar('1990-6-15', 6, '男', true, 'zh-TW');
    const out = {};
    for (let y = 2000; y < 2010; y += 1) {
      const hs = chart.horoscope(`${y}-7-1`);
      out[hs.yearly.heavenlyStem] = [...hs.yearly.mutagen];
    }
    return out;
  });
}

// 各派別的流年四化表，照 iztro 算出來的結果寫在這裡（不是自己背的表：各派的庚、壬等年有不同說法，以 iztro 為準）。
// 為什麼不現算：開紫微、時辰推測、人生專題都要這張表，現算要排 10 次流年，CPU 慢 4 倍的手機上卡 0.4 秒，
// 是開紫微卡住的主因（2026-12-08 實測）。tests/ziwei-flow.test.js 每次都向 iztro 重新取一次，
// 逐派別、年分界、子時設定比對；iztro 改版、說法變了測試就會失敗，照測試印的結果更新這裡。
const SAME_IN_IZTRO = {
  甲: ['廉貞', '破軍', '武曲', '太陽'],
  乙: ['天機', '天梁', '紫微', '太陰'],
  丙: ['天同', '天機', '文昌', '廉貞'],
  丁: ['太陰', '天同', '天機', '巨門'],
  戊: ['貪狼', '太陰', '右弼', '天機'],
  己: ['武曲', '貪狼', '天梁', '文曲'],
  庚: ['太陽', '武曲', '太陰', '天同'],
  辛: ['巨門', '太陽', '文曲', '文昌'],
  壬: ['天梁', '紫微', '左輔', '武曲'],
  癸: ['破軍', '巨門', '太陰', '貪狼'],
};
const freezeTable = (t) => Object.freeze(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Object.freeze([...v])])));
export const KNOWN_TABLES = Object.freeze({ default: freezeTable(SAME_IN_IZTRO), zhongzhou: freezeTable(SAME_IN_IZTRO) });
const FETCHED = new Map();

/**
 * 流年四化表：推測時辰比對人生大事時，每一年的流年四化只看那一年的天干。年分界、子時設定不影響這張表
 * （測試逐一比對過），參數留著是讓呼叫的地方照樣把設定傳進來。表是唯讀的（大家共用）。
 */
export function yearMutagenTable({ school = 'default', yearDivide = 'normal', sect = 1 } = {}) {
  if (Object.hasOwn(KNOWN_TABLES, school)) return KNOWN_TABLES[school];
  if (!FETCHED.has(school)) FETCHED.set(school, freezeTable(iztroMutagenTable({ school, yearDivide, sect })));
  return FETCHED.get(school);
}

function solarOf(year, month, day, isLeap) {
  const r = lunarToSolar({ year, month, day, isLeap });
  if (!r.ok) throw new RangeError(`農曆 ${year} 年${isLeap ? '閏' : ''}${month} 月 ${day} 日換不成國曆：${r.error}`);
  return r.value;
}

/** 流月是第幾個月：閏月以十五日為界，十六以後算下個月（閏十二月下半是 13） */
const flowMonthOf = (L) => L.month + (L.isLeap && L.day > 15 ? 1 : 0);

/** 這個流月包含哪些農曆日子：一般月份是整個月；閏月以十五日為界，拆給前後兩個月 */
function monthParts(year, month) {
  const leap = leapMonthOf(year);
  const parts = [];
  if (leap && leap === month - 1) parts.push({ month: leap, isLeap: true, from: 16, to: lunarMonthDays(year, leap, true) });
  if (month <= 12) parts.push({ month, isLeap: false, from: 1, to: lunarMonthDays(year, month, false) });
  if (leap && leap === month) parts.push({ month, isLeap: true, from: 1, to: 15 });
  return parts;
}

const partsRange = (year, parts) => {
  const a = parts[0];
  const b = parts[parts.length - 1];
  return { from: solarOf(year, a.month, a.from, a.isLeap), to: solarOf(year, b.month, b.to, b.isLeap) };
};

function monthLabel(month, parts) {
  if (month > 12) return '閏十二月下半';
  const leap = parts.find((p) => p.isLeap);
  const base = `農曆${MONTH_NAME[month]}月`;
  return leap ? `${base}（含閏${MONTH_NAME[leap.month]}月${leap.from === 1 ? '上' : '下'}半）` : base;
}

/** 某一天所在的流月從哪天到哪天（國曆，含頭尾） */
export function flowMonthRange(date) {
  const L = solarToLunar(date);
  return partsRange(L.year, monthParts(L.year, flowMonthOf(L)));
}

/** 某一天所在的流年（農曆年，正月初一到除夕） */
export function flowYearRange(date) {
  const L = solarToLunar(date);
  return { from: solarOf(L.year, 1, 1, false), to: addDays(solarOf(L.year + 1, 1, 1, false), -1) };
}

// 午時：流月、流日以白天為準，不碰子時換日（23 點後算隔天是時辰的事）
const horoscopeOn = (chart, { y, m, d }) => chart.horoscope(`${y}-${m}-${d}`, 6);
const sb = (x) => `${x.heavenlyStem}${x.earthlyBranch}`;

function monthFlow(chart, year, month, date) {
  const hs = horoscopeOn(chart, date);
  const parts = monthParts(year, month);
  const head = parts.find((p) => p.isLeap && p.from === 1);
  let leapAlt = null;
  if (head) {
    // 閏月上半月照《全書》整個閏月算下個月：閏月十六（iztro 也已經算下個月）那天的流月
    const alt = horoscopeOn(chart, solarOf(year, head.month, 16, true));
    leapAlt = { from: solarOf(year, head.month, 1, true), to: solarOf(year, head.month, 15, true), index: alt.monthly.index, stemBranch: sb(alt.monthly), mutagen: [...alt.monthly.mutagen] };
  }
  return {
    key: `${year}-${month}`, lunarYear: year, month, label: monthLabel(month, parts), ...partsRange(year, parts),
    index: hs.monthly.index, stemBranch: sb(hs.monthly), mutagen: [...hs.monthly.mutagen],
    yearly: { index: hs.yearly.index, stemBranch: sb(hs.yearly), mutagen: [...hs.yearly.mutagen] },
    leapAlt,
  };
}

/**
 * 一段期間的紫微流月、流日。
 * ・流月照《紫微斗數全書》卷二〈安斗君訣〉：「於流年太歲宮起正月逆至本生月，又從本生月起子順數至本生時安斗君」，
 *   斗君就是流年的正月（同卷「斗君，正月初一日管事……依月限斷之」），之後一月一宮順行。iztro 的 horoscope() 就是這個算法
 *   （tests/ziwei-flow.test.js 照〈安斗君訣〉的步驟另外算一次來比），這裡直接用它的流年、流月。
 * ・流月的干支、四化看農曆月（五虎遁），初一換月、不看節氣：斗君「正月初一日管事」。
 * ・流日從流月宮起初一順行（流月宮＋農曆日－1），四化看當天日柱的天干。不逐日呼叫 horoscope()：一次要 6 毫秒，
 *   一整年在舊手機上要好幾秒；測試逐日和 horoscope() 比過，宮位、干支、四化都一樣。
 * ・閏月照 iztro 以十五日為界：初一到十五算上個月，十六以後算下個月。《全書》安身命另有一說：「閏月正月生者要在二月內
 *   起安身命，凡有閏月俱要依此為例」（整個閏月算下個月）。閏月上半月兩派不同，另外附上照《全書》算的流月（leapAlt），
 *   畫面兩種都列。出生在閏月的人，斗君的生月和命盤一樣用十五日為界（iztro 排命宮也是這樣）。
 * @param chart iztro 的命盤
 * @param {{from:{y,m,d}, to:{y,m,d}}} range 國曆日期（含頭尾），最多 FLOW_MAX_DAYS 天
 * @param table 天干 → 四化星
 */
function flowsOf(chart, { from, to }, table) {
  const span = Math.round((Date.UTC(to.y, to.m - 1, to.d) - Date.UTC(from.y, from.m - 1, from.d)) / 86400000) + 1;
  if (!(span >= 1 && span <= FLOW_MAX_DAYS)) throw new RangeError(`流月、流日的期間要在 1 到 ${FLOW_MAX_DAYS} 天之間（現在是 ${span} 天）`);
  const months = [];
  const days = [];
  let cur = null;
  for (let i = 0; i < span; i += 1) {
    const date = addDays(from, i);
    const L = solarToLunar(date);
    const month = flowMonthOf(L);
    if (!cur || cur.key !== `${L.year}-${month}`) {
      cur = monthFlow(chart, L.year, month, date);
      months.push(cur);
    }
    days.push({
      date,
      lunar: { year: L.year, month: L.month, day: L.day, isLeap: L.isLeap },
      lunarText: `${L.monthName}${L.dayName}`, // 畫面用，例如「十月廿八」「閏六月初一」
      monthKey: cur.key,
      index: (cur.index + L.day - 1) % 12,
      stemBranch: L.dayGanZhi,
      mutagen: [...table[L.dayGanZhi[0]]],
      leapHead: L.isLeap && L.day <= 15,
    });
  }
  return { months, days };
}

// 畫面上那一項、那個選項叫什麼照 schools.js：這裡自己寫一份的話，面板改了字，這句就會叫人去找不存在的選項
const SETTING_NAME = { normal: optionName('ziweiYear', 'normal'), exact: optionName('ziweiYear', 'exact'), forward: optionName('sect', 1), current: optionName('sect', 2) };
const mutagensOf = (c) => c.palaces.flatMap((p) => [...p.majorStars, ...p.minorStars].filter((s) => s.mutagen).map((s) => `${s.name}${s.mutagen}`)).sort().join();
function stepOf(c) {
  const i = c.palaces.findIndex((p) => p.name === '命宮');
  return c.palaces[(i + 1) % 12].decadal.range[0] === c.palaces[i].decadal.range[1] + 1 ? '順' : '逆';
}

/**
 * 設定交界提醒（V2 B4）：立春到春節之間、23 點後、閏月上半月出生的人，換一種排盤設定（或《紫微斗數全書》的閏月算法），
 * 命宮、五行局、大限順逆會變，以前畫面一句都沒提（1985-02-10、23:30、2020-05-30 都是空的）。
 * 比照時辰交界：用另一種設定真的再排一張來比，不自己推算；只有可能變的日子才多排（約一成三的生日，每張約 20 毫秒）。
 * 年分界的窗口抓 1/20～2/21：春節最早 1/21、最晚 2/20，立春在 2/3～2/5，兩者之間一定落在這段。
 */
function settingEdges(chart, { y, m, d, h, gender, ming }) {
  const out = [];
  const [, yd, dd] = configKey.split('|');
  const ti = timeIndexOf(h);
  const what = (alt, all) => {
    const list = [];
    if (ming(alt) !== ming(chart)) list.push(`命宮會在${ming(alt)}，不是現在的${ming(chart)}`);
    if (!all) return list;
    if (alt.fiveElementsClass !== chart.fiveElementsClass) list.push(`五行局變成${alt.fiveElementsClass}（現在是${chart.fiveElementsClass}）`);
    if (stepOf(alt) !== stepOf(chart)) list.push(`大限改成${stepOf(alt)}行`);
    if (mutagensOf(alt) !== mutagensOf(chart)) list.push('生年四化整組換掉');
    return list;
  };
  const tail = '兩種算法都有老師用，兩張盤都參考。';
  // 年分界：年干支不同，四化、大限順逆、五行局一定換，命宮一樣也要講
  if ((m === 1 && d >= 20) || (m === 2 && d <= 21)) {
    const ny = yd === 'exact' ? 'normal' : 'exact';
    const alt = withOther({ yearDivide: ny }, () => solarChart(`${y}-${m}-${d}`, ti, gender));
    const list = what(alt, true);
    if (list.length) out.push(`出生在立春和農曆新年之間，這張盤照「${SETTING_NAME[yd]}」排；改用「${SETTING_NAME[ny]}」（排盤設定的「${settingAsk('ziweiYear')}」），${list.join('，')}。${tail}`);
  }
  // 子時換日：23 點後出生差一天，命宮不同才提醒（同一個農曆年，四化不變）
  if (ti === 12) {
    const nd = dd === 'current' ? 'forward' : 'current';
    const alt = withOther({ dayDivide: nd }, () => solarChart(`${y}-${m}-${d}`, ti, gender));
    const list = what(alt, false);
    if (list.length) out.push(`23 點後出生，這張盤照「${SETTING_NAME[dd]}」排；改用「${SETTING_NAME[nd]}」（排盤設定的「${settingAsk('sect')}」），${list.join('，')}。${tail}`);
  }
  // 閏月上半月：iztro 以十五日為界算上個月；《全書》「閏月正月生者要在二月內起安身命」，整個閏月算下個月。
  // 日期用 iztro 實際排的那一天（23 點換日時晚子時已經算隔天），時辰就用早子時，免得再跨一次日。閏十二月沒有下個月，不比
  const L = chart.rawDates.lunarDate;
  if (L.isLeap && L.lunarDay <= 15 && L.lunarMonth < 12) {
    const t = ti === 12 && dd === 'forward' ? 0 : ti;
    const alt = lunarChart(`${L.lunarYear}-${L.lunarMonth + 1}-${L.lunarDay}`, t, gender);
    const list = what(alt, false);
    if (list.length) out.push(`出生在閏${MONTH_NAME[L.lunarMonth]}月上半月（初一到十五），這張盤照通行的算法以十五日為界、算${MONTH_NAME[L.lunarMonth]}月；《紫微斗數全書》整個閏月算下個月（${MONTH_NAME[L.lunarMonth + 1]}月），那樣${list.join('，')}。${tail}`);
  }
  return out;
}

function chartOf(input, { gender, solarTime, at, school, flows = null, table }) {
  const clk = baziClock(input, { solarTime });
  if (!clk.ok) return clk;
  const { y, m, d, h } = clk.clock;
  const chart = solarChart(`${y}-${m}-${d}`, timeIndexOf(h), gender);
  const uncertain = [...clk.warnings];
  // 命宮看時辰：出生時間靠近換時辰的時刻，差幾分鐘命宮就移一格、主星全換。用另一邊的時間重排一次來比，
  // 不自己推算：iztro 把 23 點後的晚子時當成隔天，0 點那條線兩邊其實是同一張盤，比過才知道要不要提醒。
  const ming = (c) => {
    const p = c.palaces.find((q) => q.name === '命宮');
    return `「${c.earthlyBranchOfSoulPalace}」宮（${p && p.majorStars.length ? p.majorStars.map((s) => s.name).join('、') : '沒有主星'}）`;
  };
  const chartAt = (o) => solarChart(`${o.y}-${o.m}-${o.d}`, timeIndexOf(o.h), gender);
  const ce = clockEdge(clk.clock);
  if (ce) {
    const alt = chartAt(ce.other);
    if (ming(alt) !== ming(chart)) {
      uncertain.push(`${clockEdgeLead(clk.clock, ce)}就是${alt.time}，命宮會在${ming(alt)}，不是現在的${ming(chart)}。出生證明的時間如果是約略記的，兩張盤都參考。`);
    }
  }
  // 台灣日本時代照鐘面排（同八字）；有些老師先減 1 小時，命宮不同才提醒
  if (clk.jstAlt) {
    const o = clk.jstAlt;
    const alt = chartAt(o);
    if (ming(alt) !== ming(chart)) {
      uncertain.push(`出生時台灣用的是日本的中央標準時（UTC+9），這裡照當時的鐘面時間排；有些老師會先減 1 小時（${o.d !== clk.clock.d ? '前一天 ' : ''}${hhmm(o)}）再排，那樣是${alt.time}，命宮會在${ming(alt)}，不是現在的${ming(chart)}。`);
    }
  }
  uncertain.push(...settingEdges(chart, { y, m, d, h, gender, ming }));
  const palaces = chart.palaces.map((p) => ({
    index: p.index,
    name: p.name,
    stem: p.heavenlyStem,
    branch: p.earthlyBranch,
    isBody: p.isBodyPalace,
    major: p.majorStars.map(star),
    minor: p.minorStars.map(star),
    adjective: p.adjectiveStars.map((s) => s.name),
    decadal: p.decadal.range,
    grid: GRID[p.earthlyBranch],
  }));
  let horoscope = null;
  if (at) {
    const hs = chart.horoscope(`${at.y}-${at.m}-${at.d}`);
    // 流年排月曆上的這一年（第五十三輪）：iztro 的流年在農曆正月初一換年，1 月到春節前排出來的還是上一年
    // （2027-01-20 是丙午），畫面卻寫「2027 年的紫微流年」「今年流年四化」，綜合解讀把丙午的四化講成 2027 年的。
    // 春節前改排年中那天（一定落在這一年的農曆年裡）；大限、虛歲照當天（春節前虛歲還沒加一，大限照實際走到哪一步）
    const start = solarOf(at.y, 1, 1, false);
    const ahead = Date.UTC(at.y, at.m - 1, at.d) < Date.UTC(start.y, start.m - 1, start.d);
    const yr = ahead ? chart.horoscope(`${at.y}-7-1`) : hs;
    horoscope = {
      age: hs.age ? hs.age.nominalAge : null,
      decadalIndex: hs.decadal.index,
      // 大限四化（這步大限的宮干帶出的四化）：iztro 已經算好，以前沒帶出來，只有生年和流年兩層（V2 B5）
      decadalStem: hs.decadal.heavenlyStem,
      decadalMutagen: hs.decadal.mutagen,
      yearlyIndex: yr.yearly.index,
      yearlyMutagen: yr.yearly.mutagen,
      yearlyStemBranch: `${yr.yearly.heavenlyStem}${yr.yearly.earthlyBranch}`,
      // 這一年的流年還沒開始（1 月到春節前）：從哪天起（農曆正月初一），畫面要講「農曆新年起」；已經開始是 null
      yearlyStart: ahead ? start : null,
    };
  }
  return {
    ok: true,
    school,
    notes: clk.notes,
    uncertain,
    gender,
    solarDate: chart.solarDate,
    // iztro 的農曆日期是簡體（閏月寫「闰」、十二月寫「腊月」），命盤中間那一格直接顯示，要轉台灣繁體；
    // 只轉這一欄：星名本來就是繁體，整盤套 tw() 會把雜曜「台輔」轉成「臺輔」
    lunarDate: tw(chart.lunarDate),
    chineseDate: chart.chineseDate,
    time: `${chart.time}（${chart.timeRange}）`,
    soul: chart.soul,
    body: chart.body,
    fiveElementsClass: chart.fiveElementsClass,
    soulBranch: chart.earthlyBranchOfSoulPalace,
    bodyBranch: chart.earthlyBranchOfBodyPalace,
    palaces,
    horoscope,
    mutagenTable: table,
    flows: flows ? flowsOf(chart, flows, table) : null,
  };
}
