// 八字命盤、大運、流年、犯太歲。曆法交給 lunar-typescript（MIT，6tail）。
//
// 時間處理（命理排盤最容易錯的地方）：
// ・年柱、月柱看「節氣」這個絕對時刻：把出生時刻換成 UTC+8（函式庫的節氣以東八區計算）再排，
//   海外出生也不會錯月（參考 lilith-diviner / tianji 的作法）。
// ・日柱、時柱看當地時間：出生在日光節約時間時，自動扣回標準時間（台灣 1946–1979 年部分夏季要減 1 小時）；
//   台灣 1937-10-01～1945-09-20 的日本中央標準時（UTC+9）是當時的法定時間，照鐘面排、提醒減 1 小時的時辰；
//   可選用真太陽時（經度時差＋均時差，均時差公式參考 tianji，MIT）。
// ・23:00 起算隔天的子時（sect 1，同 lilith-diviner 的選擇）；可改成 0 點換日（sect 2）。
// 五行統計只看字面；喜用神用 yongShen（扶抑法簡化版）。解說文字為本 App 撰寫，僅供參考。

import { Solar, LunarUtil } from '../../vendor/lunar.js';
import { tw } from './zh.js';
import { localToUtc, localToUtcLenient, offsetMinutes, standardOffsetMinutes, formatOffset } from './tz.js';
import { folkZodiac, SHENGXIAO, ZHI } from './calendar.js';
import { YANGREN, FEIREN, jieSha, zaiSha } from './shensha-rules.js';

export const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export { ZHI };
export const WUXING = ['木', '火', '土', '金', '水'];
export const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const ZHI_WX = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };

const pairSet = (pairs) => new Set(pairs.map(([a, b]) => [a, b].sort().join('')));
const has = (set, a, b) => set.has([a, b].sort().join(''));
// 地支關係表（同 tianji fortune_calc.py，MIT）
const LIU_HE = pairSet([['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']]);
const SAN_HE = [['申', '子', '辰'], ['寅', '午', '戌'], ['巳', '酉', '丑'], ['亥', '卯', '未']];
const LIU_CHONG = pairSet([['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']]);
const XIANG_HAI = pairSet([['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']]);
const XIANG_XING = pairSet([['寅', '巳'], ['巳', '申'], ['寅', '申'], ['丑', '戌'], ['戌', '未'], ['丑', '未'], ['子', '卯']]);
const ZI_XING = new Set(['辰', '午', '酉', '亥']);
const GAN_CHONG = pairSet([['甲', '庚'], ['乙', '辛'], ['丙', '壬'], ['丁', '癸']]);
const XIANG_PO = pairSet([['子', '酉'], ['午', '卯'], ['申', '巳'], ['寅', '亥'], ['辰', '丑'], ['戌', '未']]);

const isYang = (gan) => GAN.indexOf(gan) % 2 === 0;
const gen = (wx) => WUXING[(WUXING.indexOf(wx) + 1) % 5]; // 我生
const ovc = (wx) => WUXING[(WUXING.indexOf(wx) + 2) % 5]; // 我剋

/** 十神：以日主看其他天干 */
export function shiShen(dayGan, otherGan) {
  const a = GAN_WX[dayGan];
  const b = GAN_WX[otherGan];
  const same = isYang(dayGan) === isYang(otherGan);
  if (a === b) return same ? '比肩' : '劫財';
  if (gen(a) === b) return same ? '食神' : '傷官';
  if (ovc(a) === b) return same ? '偏財' : '正財';
  if (ovc(b) === a) return same ? '七殺' : '正官';
  return same ? '偏印' : '正印';
}

export const SHISHEN_TEXT = {
  比肩: '同儕與朋友的力量變強，適合合作，但各有主見，權責要先講清楚。',
  劫財: '社交與開銷變多，留意衝動消費、借貸與合夥的金錢往來。',
  食神: '心情較放鬆，創意、口福與學才藝的運氣不錯，適合享受生活。',
  傷官: '表達欲強、想突破框架，有利創作；說話與面對規章時多留一分餘地。',
  偏財: '機會財與人脈帶來收入的機會增加，投資理財記得設停損。',
  正財: '正職收入穩定，適合理財規劃、腳踏實地累積。',
  七殺: '壓力與挑戰增加，也是展現魄力的時機；留意健康與行車安全。',
  正官: '責任、考核與升遷相關的事變多，守規矩、按部就班較順利。',
  偏印: '想法獨特，適合進修、研究、學專業技能；留意想太多或孤單感。',
  正印: '貴人、長輩與學習運較佳，適合考證照、充電與照顧身心。',
};

const WX_TEXT = {
  木: '木：重成長與規劃，仁厚、有理想，像樹一樣需要空間慢慢長大。',
  火: '火：熱情、外向、重表現，行動快，也需要學會讓情緒降溫。',
  土: '土：穩重、包容、重承諾，是團體裡讓人安心的角色。',
  金: '金：講原則、果斷、重效率，做事有標準，也要記得柔軟。',
  水: '水：聰明、靈活、善於溝通與適應，想得多，需要找到方向。',
};

const PILLAR_NAMES = ['年柱', '月柱', '日柱', '時柱'];
const RELATION_SCOPE = { 年柱: '家庭長輩與大環境', 月柱: '工作與兄弟同儕', 日柱: '自己與伴侶', 時柱: '子女晚輩與規劃' };

function fieldsOf(ms) {
  const t = new Date(ms);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() };
}

function eightChar({ y, m, d, h, mi }, sect) {
  const ec = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar().getEightChar();
  ec.setSect(sect);
  return ec;
}

// 交界提醒的範圍：出生證明的時間常是約略值（四捨五入到 5～10 分鐘），醫院的鐘也可能差幾分鐘。
// 落在範圍內時，差幾分鐘就是另一個時柱（或月柱），整張盤的解讀都會變，不提醒的話使用者無從得知。
const HOUR_EDGE_MIN = 10;
// 節氣交接的時刻各家曆書會差幾分鐘，再加上出生時間本身的誤差，範圍抓寬一點
const JIE_EDGE_MIN = 30;
const fieldsMs = (f) => Date.UTC(f.y, f.m - 1, f.d, f.h, f.mi);
export const hhmm = (f) => `${String(f.h).padStart(2, '0')}:${String(f.mi).padStart(2, '0')}`;
const zhiOfHour = (h) => ZHI[Math.floor((h + 1) / 2) % 12];

/**
 * 出生時間離換時辰的整點（奇數點；0 點換日的流派午夜換日柱，所以 0 點也算）在 10 分鐘內時，
 * 回傳交界、差幾分鐘（gap，正數是在交界之後）、實際要早或晚幾分鐘（need）才會落到另一邊，以及另一邊的時間。
 * 只回傳位置，不判斷哪一柱會變：八字、紫微各自用另一邊的時間重排來比。
 */
export function clockEdge(clock) {
  const ms = fieldsMs(clock);
  const edgeMs = Math.round(ms / 3600000) * 3600000;
  const gap = Math.round((ms - edgeMs) / 60000);
  const edge = fieldsOf(edgeMs);
  if (Math.abs(gap) > HOUR_EDGE_MIN || (edge.h % 2 === 0 && edge.h !== 0)) return null;
  return { edge: hhmm(edge), midnight: edge.h === 0, gap, earlier: gap >= 0, need: gap >= 0 ? gap + 1 : -gap, other: fieldsOf(gap >= 0 ? edgeMs - 60000 : edgeMs) };
}

/** 交界提醒的開頭：「出生時間 13:05 離換時辰的 13:00 只差 5 分鐘：實際只要早 6 分鐘，」 */
export function clockEdgeLead(clock, ce) {
  const where = ce.gap === 0 ? `剛好是${ce.midnight ? '換日' : '換時辰'}的時刻` : `離${ce.midnight ? '換日' : '換時辰'}的 ${ce.edge} 只差 ${Math.abs(ce.gap)} 分鐘`;
  return `出生時間 ${hhmm(clock)} ${where}：實際只要${ce.earlier ? '早' : '晚'} ${ce.need} 分鐘，`;
}

/**
 * 出生時刻（北京時間的欄位，函式庫的節氣時刻用北京時間）離「節」（換月的節氣）在 30 分鐘內時，
 * 回傳節氣名、差幾分鐘、實際要早或晚幾分鐘才會落到另一邊，以及另一邊的時間。
 */
export function jieEdge(instant) {
  const lunar = Solar.fromYmdHms(instant.y, instant.m, instant.d, instant.h, instant.mi, 0).getLunar();
  const ms = fieldsMs(instant);
  const msOf = (jq) => {
    const s = jq.getSolar();
    return Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond());
  };
  const prev = lunar.getPrevJie(false);
  const next = lunar.getNextJie(false);
  const after = ms - msOf(prev) <= msOf(next) - ms;
  const jqMs = msOf(after ? prev : next);
  if (Math.abs(ms - jqMs) > JIE_EDGE_MIN * 60000) return null;
  return {
    name: tw((after ? prev : next).getName()),
    minutes: Math.round(Math.abs(ms - jqMs) / 60000),
    earlier: after,
    // 節氣時刻帶秒數：要落到另一邊，早要早到交接前那一分鐘、晚要晚到交接後那一分鐘
    need: after ? Math.floor((ms - jqMs) / 60000) + 1 : Math.ceil((jqMs - ms) / 60000),
    other: fieldsOf(Math.floor((jqMs + (after ? -60000 : 60000)) / 60000) * 60000),
  };
}

/** 兩邊不同的柱：[[柱名, 另一邊, 這一邊], …] */
const pillarDiff = (pairs) => pairs.filter(([, here, there]) => here !== there).map(([name, here, there]) => [name, there, here]);
const diffText = (diff) => `${diff.map((x) => x[0]).join('、')}就是「${diff.map((x) => x[1]).join('」「')}」，不是「${diff.map((x) => x[2]).join('」「')}」`;

/** 均時差（分鐘）：真太陽時 − 平太陽時。公式同 tianji calc_true_solar_time（MIT） */
export function equationOfTime(utcMs) {
  const n = utcMs / 86400000 + 2440587.5 - 2451545.0;
  const rad = Math.PI / 180;
  const L = (((280.46 + 0.9856474 * n) % 360) + 360) % 360;
  const g = ((((357.528 + 0.9856003 * n) % 360) + 360) % 360) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const y = Math.tan(eps / 2) ** 2;
  const e = 0.0167;
  const Lr = L * rad;
  const eot = y * Math.sin(2 * Lr) - 2 * e * Math.sin(g) + 4 * e * y * Math.sin(g) * Math.cos(2 * Lr)
    - 0.5 * y * y * Math.sin(4 * Lr) - 1.25 * e * e * Math.sin(2 * g);
  return (eot / rad) * 4;
}

/**
 * 排盤用的時間。
 * @returns {{ok:true, instantUtc:number, clock:{y,m,d,h,mi}, notes:string[], warnings:string[], jstAlt:{y,m,d,h,mi}|null} | {ok:false, error:string, needFold?:boolean}}
 * warnings：會讓時柱、命宮不同的情況（標準時間與真太陽時落在不同時辰），畫面要顯眼提醒
 * jstAlt：台灣日本時代照鐘面排時，減 1 小時（換回 UTC+8）的時刻；八字、紫微各自比對結果，不同才提醒
 */
export function baziClock({ date, time, tz, place, fold }, { solarTime = 'standard' } = {}) {
  const conv = localToUtc({ ...date, h: time.h, mi: time.mi }, tz, fold);
  if (conv.status === 'nonexistent') return { ok: false, error: '這個時刻因日光節約時間被跳過，在當地不存在，請核對出生證明。' };
  if (conv.status === 'ambiguous') return { ok: false, needFold: true, error: '這個時刻因日光節約時間結束出現兩次，請先在「我的」選擇第一次或第二次。' };
  const utc = conv.utcMs;
  const notes = [];
  const off = offsetMinutes(utc, tz);
  const std = standardOffsetMinutes(utc, tz);
  if (off > std) {
    notes.push(`出生時是日光節約時間（${formatOffset(off)}），已換回標準時間（${formatOffset(std)}）排盤，也就是減 ${(off - std) / 60} 小時。`);
  }
  const stdMs = utc + std * 60000;
  let clockMs = stdMs;
  const warnings = [];
  if (place) {
    const lonMin = place.lon * 4;
    const eot = equationOfTime(utc);
    const trueMs = utc + (lonMin + eot) * 60000;
    // 標準時間和真太陽時落在不同時辰時，兩派排出來的時柱、命宮就不同：用哪一種都要讓使用者知道另一種的結果
    const [stdF, trueF] = [fieldsOf(stdMs), fieldsOf(trueMs)];
    const [stdZhi, trueZhi] = [zhiOfHour(stdF.h), zhiOfHour(trueF.h)];
    if (solarTime === 'true') {
      clockMs = trueMs;
      notes.push(`使用真太陽時：經度修正 ${Math.round(lonMin - std)} 分、均時差 ${Math.round(eot)} 分。`);
      if (stdZhi !== trueZhi) warnings.push(`校正後從${stdZhi}時（${hhmm(stdF)}）變成${trueZhi}時（${hhmm(trueF)}），時柱、命宮都跟著換；用標準時間排的命盤（多數 App 的預設）會和這裡不同。`);
    } else if (stdZhi !== trueZhi) {
      warnings.push(`如果用出生地的真太陽時（經度與均時差校正後是 ${hhmm(trueF)}）排，會是${trueZhi}時，不是${stdZhi}時；有些老師用真太陽時排盤，上方「排盤設定」可以切換比較。`);
    }
  } else if (solarTime === 'true') {
    notes.push('沒有出生地，無法換算真太陽時，改用標準時間。');
  }
  // 台灣日本時代的 UTC+9 照鐘面排；只比時辰不夠（00:30 減 1 小時仍是子時，日柱卻可能不同），交給八字、紫微各自重排比對
  const jstAlt = tz === 'Asia/Taipei' && std === 540 && clockMs === stdMs ? fieldsOf(utc + 480 * 60000) : null;
  return { ok: true, instantUtc: utc, clock: fieldsOf(clockMs), notes, warnings, jstAlt };
}

function pillar(label, gan, zhi, dayGan) {
  const hidden = (LunarUtil.ZHI_HIDE_GAN[zhi] || []).map((g) => ({ gan: g, wx: GAN_WX[g], shishen: shiShen(dayGan, g) }));
  return {
    label,
    gan,
    zhi,
    ganWx: GAN_WX[gan],
    zhiWx: ZHI_WX[zhi],
    shishen: label === '日柱' ? '日主' : shiShen(dayGan, gan),
    hidden,
    nayin: tw(LunarUtil.NAYIN[gan + zhi] || ''),
  };
}

/**
 * 十二長生（星運）：日主在某個地支的狀態。公式同 lunar-typescript 的 EightChar.getDiShi，
 * 但套在我們自己排的四柱上：海外出生時，函式庫 EightChar 的日柱可能和我們依當地時間排的不同。
 */
export function changSheng(dayGan, zhi) {
  const gi = GAN.indexOf(dayGan);
  const zi = ZHI.indexOf(zhi);
  const i = (((LunarUtil.CHANG_SHENG_OFFSET[dayGan] + (gi % 2 === 0 ? zi : -zi)) % 12) + 12) % 12;
  return tw(LunarUtil.CHANG_SHENG[i]);
}

/** 胎元、命宮、身宮（公式同 lunar-typescript 的 EightChar，改吃我們的四柱；沒有時柱就不算命宮、身宮） */
export function palacesOf(yearGan, monthGan, monthZhi, timeZhi) {
  const MZ = LunarUtil.MONTH_ZHI; // 以寅為 1 的地支順序
  const G1 = LunarUtil.GAN; // 以甲為 1
  const taiYuan = GAN[(GAN.indexOf(monthGan) + 1) % 10] + ZHI[(ZHI.indexOf(monthZhi) + 3) % 12];
  if (!timeZhi) return { taiYuan, mingGong: null, shenGong: null };
  const ganOf = (offset) => {
    let gi = (GAN.indexOf(yearGan) + 1) * 2 + offset;
    while (gi > 10) gi -= 10;
    return G1[gi];
  };
  let off = MZ.indexOf(monthZhi) + MZ.indexOf(timeZhi);
  off = (off >= 14 ? 26 : 14) - off;
  let off2 = MZ.indexOf(monthZhi) + LunarUtil.ZHI.indexOf(timeZhi);
  if (off2 > 12) off2 -= 12;
  return { taiYuan, mingGong: ganOf(off) + MZ[off], shenGong: ganOf(off2) + MZ[off2] };
}

/** 四柱連起來當鑰匙（沒有時柱寫「－」）：改選的取用神只套在同一張盤 */
export const chartKey = (pillars) => pillars.map((p) => (p ? p.gan + p.zhi : '－')).join('');

/**
 * 屬什麼生肖。從哪天換有兩種算法：一般人照過年（農曆正月初一，預設），八字照立春（和年柱同一條線）。
 * 只有夾在這兩天中間出生的人會不一樣：以前一律照過年、也沒講另一種，2026 年立春後、過年前出生的人年柱是丙午，
 * 畫面只寫「屬蛇」，看起來像算錯。alt 是另一種算法的答案（「照過年算屬蛇」），note 再加上為什麼；兩種一樣時都是空字串。
 * byHour：沒填時間、出生那天就是立春——換年了沒有要看幾點，年柱先照中午排，這裡照實說，不寫成「立春後出生」
 */
function animalOf(date, zhi, { rule, byHour }) {
  const folk = folkZodiac(date).index;
  const solar = ZHI.indexOf(zhi);
  const exact = rule === 'exact';
  const index = exact ? solar : folk;
  const other = folk === solar ? '' : `照${exact ? '過年' : '立春'}算屬${SHENGXIAO[exact ? folk : solar]}`;
  const alt = byHour ? '照立春算要看幾點出生' : other;
  // 年柱已經是下一個生肖：那年立春在過年之前
  const when = (folk + 1) % 12 === solar ? '立春後、過年前出生' : '過年後、立春前出生';
  return { name: SHENGXIAO[index], index, alt, note: alt && `${byHour ? '出生那天是立春' : when}，${alt}` };
}

/**
 * 八字命盤。
 * @param {{date, time, tz, place, fold, ys?, animalYear?:'normal'|'exact'}} input  與 natal.js 相同的出生資料；animalYear 是生肖從哪天換
 * @param {{gender?:'男'|'女'|null, sect?:1|2, solarTime?:'standard'|'true', today?:{y,m,d}}} options
 */
export function buildBazi(input, { gender = null, sect = 1, solarTime = 'standard', today = null } = {}) {
  const notes = [];
  const uncertain = [];
  let yearMonthEc;
  let dayTimeEc = null;
  let instantFields;
  let dayFields;

  // 交界：hour＝離換時辰的時刻很近；month＝離換月的節氣很近（byDay：沒填時間、出生當天交節氣）；
  // solar＝標準時間和真太陽時落在不同時辰；jst＝台灣日本時代減 1 小時排，日柱或時柱不同
  const edges = { hour: null, month: null, solar: false, jst: null };
  let yearByHour = false; // 沒填時間、出生那天是立春：年柱是哪一年要看幾點
  if (input.time) {
    const clk = baziClock(input, { solarTime });
    if (!clk.ok) return clk;
    notes.push(...clk.notes);
    uncertain.push(...clk.warnings);
    edges.solar = clk.warnings.length > 0;
    instantFields = fieldsOf(clk.instantUtc + 8 * 3600000);
    dayFields = clk.clock;
    yearMonthEc = eightChar(instantFields, sect);
    dayTimeEc = eightChar(dayFields, sect);
    const ce = clockEdge(dayFields);
    if (ce) {
      const there = eightChar(ce.other, sect);
      const diff = pillarDiff([['日柱', dayTimeEc.getDay(), there.getDay()], ['時柱', dayTimeEc.getTime(), there.getTime()]]);
      if (diff.length) {
        edges.hour = { ...ce, pillars: Object.fromEntries(diff.map((x) => [x[0], x[1]])) };
        const why = diff[0][0] === '日柱' ? '日柱代表你自己（日主），整張盤的解讀都會不同' : '時柱關係到子女、晚年和命宮';
        uncertain.push(`${clockEdgeLead(dayFields, ce)}${diffText(diff)}。${why}；出生證明的時間如果是約略記的，兩種都參考。`);
      }
    }
    if (clk.jstAlt) {
      const alt = clk.jstAlt;
      const there = eightChar(alt, sect);
      const diff = pillarDiff([['日柱', dayTimeEc.getDay(), there.getDay()], ['時柱', dayTimeEc.getTime(), there.getTime()]]);
      const lead = '出生時台灣用的是日本的中央標準時（UTC+9），比台灣平常的時間快 1 小時，這裡照當時的鐘面時間排';
      if (!diff.length) notes.push(`${lead}；換回 UTC+8 也是同一個時辰。`);
      else {
        edges.jst = { pillars: Object.fromEntries(diff.map((x) => [x[0], x[1]])) };
        const [zhi, altZhi] = [zhiOfHour(dayFields.h), zhiOfHour(alt.h)];
        const when = `${alt.d !== dayFields.d ? '前一天 ' : ''}${hhmm(alt)}`;
        uncertain.push(`${lead}。有些老師會先減 1 小時（${when}）再排，那樣${zhi !== altZhi ? `是${altZhi}時，不是${zhi}時，` : ''}${diffText(diff)}。`);
      }
    }
    const je = jieEdge(instantFields);
    if (je) {
      const there = eightChar(je.other, sect);
      const diff = pillarDiff([['年柱', yearMonthEc.getYear(), there.getYear()], ['月柱', yearMonthEc.getMonth(), there.getMonth()]]);
      if (diff.length) {
        edges.month = { byDay: false, ...je, pillars: Object.fromEntries(diff.map((x) => [x[0], x[1]])) };
        uncertain.push(`出生時刻在節氣「${je.name}」交接${je.earlier ? '之後' : '之前'} ${je.minutes} 分鐘：實際只要${je.earlier ? '早' : '晚'} ${je.need} 分鐘，${diffText(diff)}。月柱是月令，格局、身強弱和整排大運都跟著它走，請核對出生證明的時間。`);
      }
    }
  } else {
    // 沒有時間：用當天中午排三柱；若當天交節氣，列出另一個可能的月柱／年柱。
    // 年、月柱先把出生地的時刻換成 UTC+8（函式庫的節氣以東八區算），不然海外出生的交節提醒會放錯天；日柱照出生地的日期
    const utc8 = (h, mi) => fieldsOf(localToUtcLenient({ ...input.date, h, mi }, input.tz) + 8 * 3600000);
    dayFields = { ...input.date, h: 12, mi: 0 };
    instantFields = utc8(12, 0);
    yearMonthEc = eightChar(instantFields, sect);
    const early = eightChar(utc8(0, 0), sect);
    const late = eightChar(utc8(23, 59), 2);
    if (early.getMonth() !== late.getMonth()) {
      edges.month = { byDay: true, pillars: { 月柱: [early.getMonth(), late.getMonth()] } };
      uncertain.push(`出生當天交節氣，月柱可能是 ${early.getMonth()} 或 ${late.getMonth()}，補上出生時間才能確定。`);
    }
    yearByHour = early.getYear() !== late.getYear();
    if (yearByHour) uncertain.push(`出生當天是立春，年柱可能是 ${early.getYear()} 或 ${late.getYear()}。`);
    notes.push('沒有出生時間：只排年、月、日三柱，時柱與起運歲數無法確定。');
  }

  const dayEc = dayTimeEc || eightChar(dayFields, sect);
  const yearGz = yearMonthEc.getYear();
  const monthGz = yearMonthEc.getMonth();
  const dayGz = dayEc.getDay();
  const timeGz = dayTimeEc ? dayTimeEc.getTime() : null;
  const dayGan = dayGz[0];

  const pillars = [
    pillar('年柱', yearGz[0], yearGz[1], dayGan),
    pillar('月柱', monthGz[0], monthGz[1], dayGan),
    pillar('日柱', dayGz[0], dayGz[1], dayGan),
    timeGz ? pillar('時柱', timeGz[0], timeGz[1], dayGan) : null,
  ];

  const counts = Object.fromEntries(WUXING.map((w) => [w, 0]));
  const withHidden = Object.fromEntries(WUXING.map((w) => [w, 0]));
  for (const p of pillars.filter(Boolean)) {
    counts[p.ganWx] += 1;
    counts[p.zhiWx] += 1;
    withHidden[p.ganWx] += 1;
    for (const hg of p.hidden) withHidden[hg.wx] += 1;
  }

  const result = {
    ok: true,
    sect,
    solarTime,
    clockText: input.time ? `${dayFields.y}-${String(dayFields.m).padStart(2, '0')}-${String(dayFields.d).padStart(2, '0')} ${String(dayFields.h).padStart(2, '0')}:${String(dayFields.mi).padStart(2, '0')}` : null,
    notes,
    uncertain,
    edges,
    pillars,
    dayMaster: { gan: dayGan, wx: GAN_WX[dayGan], yinYang: isYang(dayGan) ? '陽' : '陰', text: WX_TEXT[GAN_WX[dayGan]] },
    wuxing: { counts, withHidden, missing: WUXING.filter((w) => counts[w] === 0) },
    zodiac: animalOf(input.date, yearGz[1], { rule: input.animalYear, byHour: yearByHour }),
    // 年柱屬於哪一個立春年（和流年同一套換年）：算某個流年的虛歲用。年柱用出生那一刻排，
    // 國曆年頭到立春前出生的是前一年；時區換算跨過元旦的極端情形再往後找一年
    pillarYear: [input.date.y, input.date.y - 1, input.date.y + 1].find((y) => yearGanZhi(y) === yearGz) ?? input.date.y,
    // 國曆出生年：文案裡「2030（42 歲）」的實歲用它（1 月出生的人 pillarYear 是前一年，會多算一歲）
    birthYear: input.date.y,
    yun: null,
    // 使用者替這個人改選的取用神方法（ys-methods.js 算好、存在名單）。四柱對得上才用：生日、時間改過就不套舊的
    ysPick: input.ys && input.ys.key === chartKey(pillars) ? input.ys : null,
  };
  // 十二長生、日柱空亡（旬空）、胎元、命宮、身宮
  const kong = LunarUtil.getXunKong(dayGz);
  result.extra = {
    changSheng: pillars.map((p) => (p ? changSheng(dayGan, p.zhi) : null)),
    kong,
    kongPillars: pillars.filter((p) => p && p.label !== '日柱' && kong.includes(p.zhi)).map((p) => p.label),
    ...palacesOf(yearGz[0], monthGz[0], monthGz[1], timeGz ? timeGz[1] : null),
  };

  if (gender === '男' || gender === '女') {
    // 起運用出生的絕對時刻計算（與節氣距離），以分鐘數換算（sect 2，同 lilith-diviner）
    const yun = yearMonthEc.getYun(gender === '男' ? 1 : 0, 2);
    const nowYear = (today || {}).y || new Date().getFullYear();
    // 交運日（V2 A4）：函式庫的起運時刻（出生時刻加起運的年、月、日、時），之後每步加 10 年。大運卡、流年、近期提醒、
    // 行事曆都用這一個日期：以前大運卡和流年只比年份（交運那一年整年都算新運），近期提醒固定寫 1 月 1 日，
    // 行事曆自己用出生日加起運年月日算（沒算起運的時辰，跨過半夜會早一天）
    const first = yun.getStartSolar();
    const ymd = (s) => ({ y: s.getYear(), m: s.getMonth(), d: s.getDay() });
    const key = (x) => x.y * 10000 + x.m * 100 + x.d;
    const list = yun.getDaYun(10).slice(1).map((dy, i) => {
      const gz = dy.getGanZhi();
      const start = ymd(first.nextYear(i * 10));
      const next = ymd(first.nextYear((i + 1) * 10));
      return {
        ganzhi: gz,
        startYear: dy.getStartYear(),
        endYear: dy.getEndYear(),
        startAge: dy.getStartAge(),
        endAge: dy.getEndAge(),
        // start：交運當天（含）；next：下一步的交運日（不含）
        start,
        next,
        shishen: shiShen(dayGan, gz[0]),
        // 有今天的月日就照交運日算（交運那一年，交運日之前還是上一步）；只給年份時照舊比年份
        current: today && today.m ? key(today) >= key(start) && key(today) < key(next) : nowYear >= dy.getStartYear() && nowYear <= dy.getEndYear(),
      };
    });
    result.yun = {
      forward: yun.isForward(),
      start: { years: yun.getStartYear(), months: yun.getStartMonth(), days: yun.getStartDay() },
      approx: !input.time,
      list,
    };
  } else {
    notes.push('沒有選性別：大運順逆行要看性別，暫不排大運。');
  }
  return result;
}

// 五行生剋：生我＝印、我生＝食傷、我剋＝財、剋我＝官殺
const MOTHER = { 木: '水', 火: '木', 土: '火', 金: '土', 水: '金' };
const CHILD = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const WEALTH_OF = { 木: '土', 火: '金', 土: '水', 金: '木', 水: '火' };
const OFFICER_OF = { 木: '金', 火: '水', 土: '木', 金: '火', 水: '土' };
const ROLE_NAME = (dm, wx) => (wx === dm ? '比劫' : wx === MOTHER[dm] ? '印' : wx === CHILD[dm] ? '食傷' : wx === WEALTH_OF[dm] ? '財' : '官殺');
// 權重用「十分之一」的整數計：0.3 這類小數相加會有誤差（4.2÷10.5 算成 0.39999…），
// 剛好 40% 的盤曾被判成身弱、畫面卻寫「占 40%」，自相矛盾。整數比較就沒有這個問題。
const STEM_W = 10;
const BRANCH_W = 10;
const MONTH_W = 30; // 月令（月支）最重要：同一個字在月支的影響力約是其他位置的三倍（扶抑法的通則）
const SIDE_QI_W = 3; // 地支藏干的中氣、餘氣
const HE_HUA = { 甲: ['己', '土'], 己: ['甲', '土'], 乙: ['庚', '金'], 庚: ['乙', '金'], 丙: ['辛', '水'], 辛: ['丙', '水'], 丁: ['壬', '木'], 壬: ['丁', '木'], 戊: ['癸', '火'], 癸: ['戊', '火'] };

/** 兩個天干的關係：五合（甲己、乙庚、丙辛、丁壬、戊癸）或相沖（甲庚、乙辛、丙壬、丁癸），都不是回傳空字串 */
export function ganRelation(a, b) {
  if (HE_HUA[a] && HE_HUA[a][0] === b) return '五合';
  if (has(GAN_CHONG, a, b)) return '相沖';
  return '';
}

/** 依身強弱決定喜用（扶抑法） */
function pickByStrength(strength, dm, weight) {
  const bi = weight[dm];
  const yin = weight[MOTHER[dm]];
  if (strength === '身弱') {
    return { primary: MOTHER[dm], secondary: dm, avoid: [OFFICER_OF[dm], WEALTH_OF[dm]], reason: `身弱需要生扶：取生你的「${MOTHER[dm]}」（印）為主，同類的「${dm}」（比劫）為輔。` };
  }
  if (strength === '身強') {
    return yin > bi
      ? { primary: WEALTH_OF[dm], secondary: CHILD[dm], avoid: [MOTHER[dm], dm], reason: `身強而且主要是印（生你的${MOTHER[dm]}）多：取「${WEALTH_OF[dm]}」（財）為主，財能制印，把多的能量變成成果；「${CHILD[dm]}」（食傷）為輔，食傷生財。` }
      : { primary: OFFICER_OF[dm], secondary: WEALTH_OF[dm], avoid: [MOTHER[dm], dm], reason: `身強而且主要是比劫（同類的${dm}）多：取「${OFFICER_OF[dm]}」（官殺）為主，用規矩與目標約束過旺的自己；「${WEALTH_OF[dm]}」（財）為輔，財生官殺。` };
  }
  const sorted = [...WUXING].sort((a, b) => weight[a] - weight[b]);
  const primary = sorted[0];
  // 次要喜用不取和主要喜用互剋的：只從「生主要的」和「主要生的」兩個裡挑較弱的。最旺的（忌）只有一個，
  // 這兩個至少一個不是忌，所以一定挑得到。以前直接取第二弱的，中和盤約一半主次互剋（己丑、丙子、戊戌、癸丑：
  // 主木次金，金剋木），幸運色、姓名搭配、樂透尾數同時推兩個互剋的五行（V2 A3）
  const secondary = sorted.slice(1, 4).find((w) => w === MOTHER[primary] || w === CHILD[primary]);
  const skip = sorted[1] === secondary ? ''
    : `（第二弱的「${sorted[1]}」${sorted[1] === WEALTH_OF[primary] ? `被「${primary}」剋` : `剋「${primary}」`}，不一起補）`;
  return { primary, secondary, avoid: [sorted[4]], reason: `日主力量中和：取最弱的「${primary}」補平衡，其次是「${secondary}」${skip}。` };
}

/**
 * 忌神為什麼不好，依身強弱講：身強的忌是幫身的五行（已經夠旺）；身弱的忌是剋身的官殺、耗身的財；
 * 中和的忌是最多的那個五行。不能一律說「已經夠多」——身弱的人忌官殺，是因為官殺剋身，不是因為它多。
 * 不帶主詞：家人關係會寫「老婆的木是爸爸的忌神（…）」，以前寫「你本身已經夠旺」，講的其實是爸爸（2026-12-16）。
 */
export function avoidReason(ys) {
  if (!ys) return '';
  if (ys.method === 'tiaohou') return '和季節最需要的五行相剋';
  if (ys.method === 'geju') return '會干擾出生月份定下的主軸';
  if (ys.strength === '身強') return '本身已經夠旺，再加會過頭';
  if (ys.strength === '身弱') return '本身偏弱，再被壓、被耗會更吃力';
  return '它已經最多，再加會失衡';
}

// 三會方、三合局（專旺格要地支成方或成局，避免只是「比劫偏多」的一般盤被當成專旺）
const SAN_HUI = { 木: ['寅', '卯', '辰'], 火: ['巳', '午', '未'], 金: ['申', '酉', '戌'], 水: ['亥', '子', '丑'] };
const SAN_HE_JU = { 木: ['亥', '卯', '未'], 火: ['寅', '午', '戌'], 金: ['巳', '酉', '丑'], 水: ['申', '子', '辰'] };
const KE_OF = { 木: '金', 火: '水', 土: '木', 金: '火', 水: '土' }; // 剋某五行的五行

/**
 * 可能的特殊格局（化氣、從格、專旺）。命理書對這類盤的喜用和扶抑法相反，App 不替使用者選邊，
 * 只把另一派的看法並列出來。條件取各派共通、最嚴格的部分：寬鬆的條件在 4032 個樣本盤裡會標出一成四，
 * 遠多於命理書說的「少數」，反而讓一般人誤以為自己是特殊格局。現在的條件：從格 0.4%、化氣 0.8%、專旺 0.3%。
 */
function specialPattern(bazi, dm, weight, ratio) {
  const [, month, day, hour] = bazi.pillars;
  const monthWx = ZHI_WX[month.zhi];
  const others = bazi.pillars.filter((p) => p && p.label !== '日柱');
  const branches = bazi.pillars.filter(Boolean).map((p) => p.zhi);
  const strongest = [...WUXING].sort((a, b) => weight[b] - weight[a])[0];
  // 化氣：日干和月干或時干相合、化神當令且是全盤最旺，天干也沒有剋化神的字
  const hua = HE_HUA[day.gan];
  if (hua && [month, hour].some((p) => p && p.gan === hua[0]) && monthWx === hua[1] && strongest === hua[1] && !others.some((p) => p.ganWx === KE_OF[hua[1]])) {
    return { kind: '化氣', name: `化${hua[1]}格`, desc: `日主${day.gan}和旁邊的${hua[0]}相合，化出的「${hua[1]}」當令又是全盤最旺`, alt: { primary: hua[1], secondary: MOTHER[hua[1]] } };
  }
  // 從格：地支（連藏干都算）完全沒有比劫、印的根，天干的比劫印也就虛浮無根；幫身不到兩成，要跟從的五行又當令
  const rooted = bazi.pillars.some((p) => p && p.hidden.some((hg) => hg.wx === dm || hg.wx === MOTHER[dm]));
  const follow = [CHILD[dm], WEALTH_OF[dm], OFFICER_OF[dm]].sort((a, b) => weight[b] - weight[a])[0];
  if (ratio < 0.2 && !rooted && monthWx === follow) {
    const name = follow === WEALTH_OF[dm] ? '從財格' : follow === OFFICER_OF[dm] ? '從殺格' : '從兒格';
    return { kind: '從格', name, desc: `日主在地支和天干都沒有幫手、幫身的力量不到兩成，「${follow}」又特別旺`, alt: { primary: follow, secondary: follow === CHILD[dm] ? WEALTH_OF[dm] : follow === WEALTH_OF[dm] ? CHILD[dm] : WEALTH_OF[dm] } };
  }
  // 專旺：日主當令、地支成方或成局、整盤沒有剋日主的字（土的稼穡格要辰戌丑未四庫）
  const officer = OFFICER_OF[dm];
  const hasOfficer = others.some((p) => p.ganWx === officer) || bazi.pillars.some((p) => p && p.zhiWx === officer);
  const formed = dm === '土' ? ['辰', '戌', '丑', '未'].every((z) => branches.includes(z)) : [SAN_HUI[dm], SAN_HE_JU[dm]].some((g) => g.every((z) => branches.includes(z)));
  if (ratio >= 0.6 && monthWx === dm && formed && !hasOfficer) {
    return { kind: '專旺', name: '專旺格', desc: `日主當令、地支成「${dm}」的方或局，整盤又沒有剋它的「${officer}」`, alt: { primary: dm, secondary: CHILD[dm] } };
  }
  return null;
}

/**
 * 喜用神（扶抑法，簡化版）。
 * 為什麼不用「缺什麼補什麼」：五行最少的那個，可能正好是讓本來就弱的日主更弱的五行（例如身弱還去補財），
 * 和命理書的主流看法相反；開運佈置、幸運色、樂透尾數、姓名搭配都改用這裡的結果，全 App 說法一致。
 * 1. 日主力量：天干各 1，地支本氣各 1、月支本氣 3，藏干中氣餘氣各 0.3；同五行（比劫）與生我（印）算幫身。
 * 2. 幫身的力量不小於剋洩耗（占 50% 以上）算身強，不到 40% 算身弱，中間算中和。
 *    1950–2010 年取 4032 個樣本盤：身強 32%、中和 15%、身弱 53%（比劫＋印只占五行中的兩種，所以身弱較多）。
 * 3. 身弱喜印、比劫；身強時幫身主要來自印就喜財（財制印）、食傷為輔（食傷生財），
 *    主要來自比劫就喜官殺（官殺制比劫）、財為輔（財生官殺）。輔助的五行要和主要的相生，不能互剋（例如官殺配食傷會互相抵消）；
 *    中和取最弱的五行，輔助的從「生它的」和「它生的」兩個裡挑較弱的（同樣不取互剋的，V2 A3）。
 *    調候（看出生季節的寒暖）是另一種取法，在 tiaohou.js 照《窮通寶鑑》查，不改這裡的結果。
 * 4. 落在門檻 ±2% 內的盤（樣本中 14.8%）標成「分界附近」，並列另一種看法；可能是化氣、從格、專旺的盤（合計約 1.5%），
 *    也並列另一派的喜用。主要的喜用仍取扶抑法，其他模組（開運、幸運色、姓名）不會因為「可能」而整套翻轉。
 * 5. 使用者替這個人改選調候法、格局法時（bazi.ysPick，2026-12-22），喜、忌換成那一種，全 App 一起換；
 *    強弱、份量還是照這裡算（接不接得住財看強弱，和取哪個當喜用無關）。
 * @param {{own?:boolean}} [opt] own：不管有沒有改選，都給扶抑法自己的結果（比三種取法時用）
 */
export function yongShen(bazi, { own = false } = {}) {
  if (!bazi || !bazi.ok || !Array.isArray(bazi.pillars)) return null;
  const dm = bazi.dayMaster.wx;
  const w10 = Object.fromEntries(WUXING.map((w) => [w, 0]));
  for (const p of bazi.pillars.filter(Boolean)) {
    if (p.label !== '日柱') w10[p.ganWx] += STEM_W;
    w10[p.zhiWx] += p.label === '月柱' ? MONTH_W : BRANCH_W;
    for (const hg of p.hidden.slice(1)) w10[hg.wx] += SIDE_QI_W;
  }
  const self = w10[dm] + w10[MOTHER[dm]];
  const total = WUXING.reduce((a, w) => a + w10[w], 0);
  const ratio = total ? self / total : 0.5;
  // 整數比較：self/total ≥ 1/2 身強；self/total < 2/5 身弱
  const strength = self * 2 >= total ? '身強' : self * 5 < total * 2 ? '身弱' : '中和';
  const near40 = Math.abs(self * 100 - total * 40) <= total * 2;
  const near50 = Math.abs(self * 100 - total * 50) <= total * 2;
  const monthZhi = bazi.pillars[1].zhi;
  const monthWx = ZHI_WX[monthZhi];
  const deLing = monthWx === dm || monthWx === MOTHER[dm];
  const reasons = [`日主「${bazi.dayMaster.gan}${dm}」生在${monthZhi}月：月令屬${monthWx}，${deLing ? `${monthWx === dm ? '和日主同五行' : `${monthWx}生${dm}`}，算「得令」` : '不幫日主，算「失令」'}。`];
  reasons.push(`幫身的力量（比劫＋印）占 ${Math.round(ratio * 100)}%：${strength}。`);
  const pick = pickByStrength(strength, dm, w10);
  reasons.push(pick.reason);
  let alt = null;
  if (near40 || near50) {
    const other = near50 ? (strength === '身強' ? '中和' : '身強') : (strength === '身弱' ? '中和' : '身弱');
    const o = pickByStrength(other, dm, w10);
    alt = { strength: other, primary: o.primary, secondary: o.secondary };
    reasons.push(`幫身的比例在分界附近（差不到 2%）：也有人會看成「${other}」，那樣喜用會是「${o.primary}」。兩種都可以參考。`);
  }
  const special = specialPattern(bazi, dm, w10, ratio);
  if (special) {
    reasons.push(`這個盤合「${special.name}」的條件：${special.desc}。從格一派主張順勢，喜用取「${special.alt.primary}、${special.alt.secondary}」，${special.alt.primary === pick.primary ? '和扶抑法一樣先要這個五行' : '和扶抑法相反；兩派說法並列'}。`);
  }
  const fuyi = {
    method: 'fuyi',
    strength,
    ratio: Math.round(ratio * 100) / 100,
    weight: Object.fromEntries(WUXING.map((w) => [w, w10[w] / 10])),
    primary: pick.primary,
    secondary: pick.secondary,
    avoid: pick.avoid,
    roles: { primary: ROLE_NAME(dm, pick.primary), secondary: ROLE_NAME(dm, pick.secondary) },
    reasons,
    borderline: !!alt,
    alt,
    special,
  };
  const my = own ? null : bazi.ysPick;
  if (!my) return fuyi;
  return {
    ...fuyi,
    method: my.method,
    primary: my.primary,
    secondary: my.secondary,
    avoid: my.avoid,
    roles: { primary: ROLE_NAME(dm, my.primary), secondary: ROLE_NAME(dm, my.secondary) },
    // 只留強弱的兩句；為什麼取這個五行換成改選的那一種（扶抑、分界、從格的理由都不是這次用的）
    reasons: [...reasons.slice(0, 2), `這張盤改照${YS_METHOD[my.method]}取：${my.method === 'geju' ? '出生月份定下的主軸' : '出生的季節'}最先要「${my.primary}」，其次「${my.secondary}」。`],
    borderline: false,
    alt: null,
  };
}
/** 取用神的方法（代號 → 名字）。預設扶抑法；三種怎麼並列、怎麼改選在 ys-methods.js */
export const YS_METHOD = { fuyi: '扶抑法', tiaohou: '調候法', geju: '格局法' };

/**
 * 含藏干五行最多、最少的是哪一行（健康保養、綜合解讀用）。同數時再比份量（和 yongShen 同一套：天干、
 * 地支本氣算整個，月支加重，藏干的中氣餘氣算一點），再比天干地支的字數，最後才照木火土金水的順序。
 * 以前同數直接照順序挑：「只藏在地支餘氣」的五行和「透在天干」的五行被當成一樣少，
 * 挑出來的保養重點和畫面上的「五行缺某行」自相矛盾。
 * @returns {{weak:string, strong:string, weakTies:string[], strongTies:string[], byWeight:{weak:boolean, strong:boolean}}}
 *   ties：和它同數的其他五行；byWeight：同數時是不是靠份量分出來的（份量也一樣就不能說「它比較輕／重」）
 */
export function wuxingExtremes(bazi) {
  const c = bazi.wuxing.withHidden;
  const v = bazi.wuxing.counts;
  const w = (yongShen(bazi) || {}).weight || {};
  const wt = (x) => w[x] || 0;
  const order = [...WUXING].sort((a, b) => c[b] - c[a] || wt(b) - wt(a) || v[b] - v[a]);
  const [strong, weak] = [order[0], order[4]];
  const weakTies = WUXING.filter((x) => x !== weak && c[x] === c[weak]);
  const strongTies = WUXING.filter((x) => x !== strong && c[x] === c[strong]);
  return {
    weak,
    strong,
    weakTies,
    strongTies,
    byWeight: { weak: weakTies.length > 0 && weakTies.every((x) => wt(x) > wt(weak)), strong: strongTies.length > 0 && strongTies.every((x) => wt(x) < wt(strong)) },
  };
}

/** 某個西元年的流年干支（以立春為界的那一年） */
export function yearGanZhi(year) {
  const i = (((year - 4) % 60) + 60) % 60;
  return GAN[i % 10] + ZHI[i % 12];
}

/**
 * 以立春為界的年份（例如 2026-02-03 還算 2025 年）。八字的「今年流年」都要用這個：
 * 用國曆年的話，每年 1 月到立春前約五週，「今年」會變成下一年的干支。
 */
export function liChunYear({ y, m, d }) {
  const gz = Solar.fromYmd(y, m, d).getLunar().getYearInGanZhiByLiChun();
  return gz === yearGanZhi(y) ? y : y - 1;
}

/**
 * 1 月到立春前（今天所在的流年還是上一年）回傳 { m: 2, d: 今年立春是幾日, gz: 上一年的干支 }，其他日子回傳 null。
 * 用它把「今年」改講「立春（2/4）前還是丙午年」：月曆上已經是新的一年，寫「今年犯太歲（值太歲…）」會被讀成
 * 新的一年犯太歲（第五十四輪，2027-01-20 的王小明：丁未年對屬馬的人其實不犯太歲）。
 * 立春日用 liChunYear 自己換年的那天找（2/3～2/5），畫面寫的日子和流年真正換過去的日子不會差一天。
 */
export function beforeLiChun(today) {
  const y = liChunYear(today);
  if (y >= today.y) return null;
  const d = [3, 4, 5].find((x) => liChunYear({ y: today.y, m: 2, d: x }) === today.y) || 4;
  return { m: 2, d, gz: yearGanZhi(y) };
}

/** 兩個天干相沖（甲庚、乙辛、丙壬、丁癸）：天剋地沖要天干相沖、地支六沖同時成立 */
export const ganClash = (a, b) => has(GAN_CHONG, a, b);

/** 兩個地支的關係（可能同時有好幾種） */
export function branchRelations(a, b) {
  const out = [];
  if (a === b) {
    out.push('同支');
    if (ZI_XING.has(a)) out.push('自刑');
    return out;
  }
  if (has(LIU_HE, a, b)) out.push('六合');
  // 兩個地支只能算「半合」（含中間的旺支子午卯酉，例如申子）或「拱合」（外側兩支，例如申辰，力量較弱）；三支到齊才是三合局
  const sanHe = SAN_HE.find((g) => g.includes(a) && g.includes(b));
  if (sanHe) out.push(a === sanHe[1] || b === sanHe[1] ? '半合' : '拱合');
  if (has(LIU_CHONG, a, b)) out.push('六沖');
  if (has(XIANG_XING, a, b)) out.push('相刑');
  if (has(XIANG_HAI, a, b)) out.push('相害');
  if (has(XIANG_PO, a, b)) out.push('相破');
  return out;
}

const RELATION_TEXT = {
  六合: '和合，人際與合作的助力',
  半合: '同氣相助，容易得到支持',
  拱合: '暗中相助（拱合，力量比半合弱）',
  六沖: '變動與拉扯，宜預留彈性',
  相刑: '摩擦與規範壓力，留意健康與法規',
  相害: '小人或誤會，溝通要清楚',
  相破: '計畫容易被打亂，重要事多確認',
  自刑: '自我要求高，容易鑽牛角尖',
};

/**
 * 犯太歲（民俗：拿生肖對照流年地支）
 * @returns {string[]} 例如 ['值太歲','刑太歲']；空陣列 = 沒有犯太歲
 */
export function taiSui(personZhi, yearZhi) {
  const rel = branchRelations(personZhi, yearZhi);
  const out = [];
  if (rel.includes('同支')) out.push('值太歲');
  if (rel.includes('六沖')) out.push('沖太歲');
  if (rel.includes('相刑') || rel.includes('自刑')) out.push('刑太歲');
  if (rel.includes('相害')) out.push('害太歲');
  if (rel.includes('相破')) out.push('破太歲');
  return out;
}

/** 某年犯太歲的生肖一覽 */
export function taiSuiList(year) {
  const yz = yearGanZhi(year)[1];
  return ZHI.map((z, i) => ({ zhi: z, animal: SHENGXIAO[i], types: taiSui(z, yz) })).filter((x) => x.types.length);
}

// ── 神煞（子平通行查法；派別差異在註解裡說明）
// 天乙貴人：日干、年干都查（甲戊庚丑未、乙己子申、丙丁亥酉、壬癸卯巳、辛午寅；庚另有「午寅」一說，不採）
// 人生專題（topics.js）也要用：貴人是哪幾個生肖；文昌年改用 wenchangLookups（日干、年干兩種查法）
export const TIANYI = { 甲: '丑未', 戊: '丑未', 庚: '丑未', 乙: '子申', 己: '子申', 丙: '亥酉', 丁: '亥酉', 壬: '卯巳', 癸: '卯巳', 辛: '午寅' };
// 文昌用坊間通行的表（甲巳、乙午…）：《三命通會》「文昌貴」那張不一樣、通行表也查不到古籍出處，
// 換不換表等使用者決定（docs/DECISIONS.md 2026-12-07 八字補強）
const WENCHANG = { 甲: '巳', 乙: '午', 丙: '申', 丁: '酉', 戊: '申', 己: '酉', 庚: '亥', 辛: '子', 壬: '寅', 癸: '卯' };
export const LU = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
// 羊刃、飛刃、劫煞、災煞的查表和出處在 shensha-rules.js（羊刃只論陽干）
// 桃花、驛馬、華蓋：依年支或日支所在的三合局查
const SAN_HE_GROUP = (zhi) => SAN_HE.find((g) => g.includes(zhi));
const BY_GROUP = (g) => ({ 申子辰: { 桃花: '酉', 驛馬: '寅', 華蓋: '辰' }, 寅午戌: { 桃花: '卯', 驛馬: '申', 華蓋: '戌' }, 巳酉丑: { 桃花: '午', 驛馬: '亥', 華蓋: '丑' }, 亥卯未: { 桃花: '子', 驛馬: '巳', 華蓋: '未' } }[g.join('')]);
const KUIGANG = new Set(['庚辰', '庚戌', '壬辰', '戊戌']);
const SHENSHA_TEXT = {
  天乙貴人: '最吉的貴人星：遇到困難容易有人伸手幫忙，常能逢凶化吉。',
  文昌: '聰明好學、考運與文筆好，適合讀書、寫作、考證照。',
  祿神: '衣食有著落，靠自己的本事賺錢，工作運穩。',
  羊刃: '個性剛強、有魄力，做事果斷；也容易衝動，留意意外與口角。',
  飛刃: '羊刃的對沖：傳統說性子急、容易和人起衝突；做事放慢一步，運動、開車和用刀具多留心。',
  劫煞: '傳統說主競爭和突然的損失：反應快、敢衝，也容易遇到搶生意或破財；重要的錢多一道把關。',
  災煞: '傳統說主突發的意外（書中又名白虎煞）：開車、騎車和運動放慢，重要的事預留備案；神煞是輔助，不是定數。',
  桃花: '人緣好、有魅力，異性緣佳；感情上要分清楚欣賞和越界。',
  驛馬: '好動，適合跑業務、出差、外派；一生搬家或出國的機會多。',
  華蓋: '有藝術、宗教或哲學的天分，思想獨立，有時會覺得孤單。',
  魁罡: '日柱魁罡：個性剛直、聰明有決斷，愛恨分明；人生起伏較大，宜修身養性。',
};

/**
 * 文昌的兩種查法：子平法以日干查；年干查法依《三命通會》錄文推定（待考證）——卷三「文昌貴」錄文 A 寫「甲人」（甲年生的人）、
 * 錄文 B 寫「甲乙」，沒有刻本可對，不能說成出自《三命通會》（.claude/rules/wenchang.md 第 4 條、docs/specs/wenchang.md §5）。
 * 兩種分開回傳、各自標明，畫面和文昌年才不會把「年干查到的」說成「日干查到的」；
 * 年干、日干查到同一個地支（同干，或丙戊同在申、丁己同在酉）時合成一筆。
 * @returns {Array<{by:string[], zhi:string, at:string[]}>} zhi：文昌在哪一支；at：命盤上落在哪幾柱（可能是空的）
 */
export function wenchangLookups(bazi) {
  const [year, , day] = bazi.pillars;
  const out = [];
  for (const [by, gan] of [['日干', day.gan], ['年干', year.gan]]) {
    const zhi = WENCHANG[gan];
    const same = out.find((x) => x.zhi === zhi);
    if (same) same.by.push(by);
    else out.push({ by: [by], zhi, at: bazi.pillars.filter((p) => p && p.zhi === zhi).map((p) => p.label) });
  }
  return out;
}

/**
 * 命盤上的神煞：每一項列出落在哪幾柱。只列子平通行、各派爭議小的八種；
 * 神煞是輔助，判斷吉凶仍以日主強弱與喜用為主（畫面會講明）。
 */
export function shensha(bazi) {
  const [year, , day] = bazi.pillars;
  const pillars = bazi.pillars.filter(Boolean);
  const out = [];
  const where = (zhis, skip = null) => pillars.filter((p) => p !== skip && zhis.includes(p.zhi)).map((p) => p.label);
  const push = (name, at, by = '') => {
    const list = [...new Set(at)];
    if (list.length) out.push({ name, at: list, by: by ? [by] : [], text: SHENSHA_TEXT[name] });
  };
  push('天乙貴人', [...where(TIANYI[day.gan]), ...where(TIANYI[year.gan])], '日干、年干');
  // 文昌兩種查法並列：lookups 保留「哪一種查法落在哪幾柱」，畫面照這個分開寫
  const wc = wenchangLookups(bazi).filter((x) => x.at.length);
  if (wc.length) out.push({ name: '文昌', at: [...new Set(wc.flatMap((x) => x.at))], by: wc.flatMap((x) => x.by), lookups: wc, text: SHENSHA_TEXT.文昌 });
  push('祿神', where(LU[day.gan]), '日干');
  if (YANGREN[day.gan]) push('羊刃', where(YANGREN[day.gan]), '日干');
  if (FEIREN[day.gan]) push('飛刃', where(FEIREN[day.gan]), '日干');
  for (const base of [year, day]) {
    const g = BY_GROUP(SAN_HE_GROUP(base.zhi));
    const by = base === year ? '年支' : '日支';
    for (const name of ['桃花', '驛馬', '華蓋']) push(name, where(g[name], base), by);
    push('劫煞', where(jieSha(base.zhi), base), by);
    push('災煞', where(zaiSha(base.zhi), base), by);
  }
  // 同一個神煞從年支、日支各查到一次時合併
  const merged = [];
  for (const x of out) {
    const old = merged.find((m) => m.name === x.name);
    if (old) {
      old.at = [...new Set([...old.at, ...x.at])];
      old.by = [...new Set([...old.by, ...x.by])];
    } else merged.push(x);
  }
  if (KUIGANG.has(day.gan + day.zhi)) merged.push({ name: '魁罡', at: ['日柱'], by: ['日柱'], text: SHENSHA_TEXT.魁罡 });
  return merged;
}

/** 某個五行對這張盤是喜、忌還是閒（流年、大運用） */
function toneOfWx(ys, wx) {
  if (!ys) return '';
  if (wx === ys.primary || wx === ys.secondary) return '喜';
  if (ys.avoid.includes(wx)) return '忌';
  return '平';
}
const GZ_TONE_TEXT = {
  喜喜: '天干、地支都是喜用：整體順，適合積極爭取。',
  喜平: '天干是喜用、地支平穩：前段較順，後段持平。',
  平喜: '天干平穩、地支是喜用：慢熱，越往後越順。',
  喜忌: '天干是喜用、地支是忌神：傳統說天干管上半段、地支管下半段，前順後難，好時機要把握。',
  忌喜: '天干是忌神、地支是喜用：先難後易，撐過前段就好轉。',
  平平: '天干、地支都不偏不倚：平穩，照自己的節奏走。',
  平忌: '地支是忌神：後段壓力較大，凡事預留餘地。',
  忌平: '天干是忌神：前段阻力較多，先穩住。',
  忌忌: '天干、地支都是忌神：壓力大的一段，守成為主，重大決定多想一步。',
};
/** 干支各自對照喜用：回傳 {gan, zhi, text}。ys：要照哪一種取法看（預設是這個人現在用的那一種） */
export function ganzhiTone(bazi, gz, ys = yongShen(bazi)) {
  if (!ys) return null;
  const gan = toneOfWx(ys, GAN_WX[gz[0]]);
  const zhi = toneOfWx(ys, ZHI_WX[gz[1]]);
  return { gan, zhi, ganWx: GAN_WX[gz[0]], zhiWx: ZHI_WX[gz[1]], text: GZ_TONE_TEXT[gan + zhi] };
}

/**
 * 流年：日主看流年天干的十神，流年地支與命盤四柱地支的關係，加上犯太歲。
 * @param bazi buildBazi 的結果
 * @param {number[]} years 西元年
 * @param {{scope?:object, careful?:string}} [opt] 看孩子時換各柱管的事和提醒（age.js 的 YOUNG_LIUNIAN），判斷不變
 */
/**
 * 交運那一年、交運日之前（V2 A4）：目前大運還是上一步，它的年份範圍卻已經過完（今天 2028 年 3 月，寫「2018–2027」），
 * 回傳「今年 8/10 才換戊子」補在年份後面；其他時候回傳空字串
 */
export function yunPending(yun, d, today) {
  const nx = yun && d ? yun.list[yun.list.indexOf(d) + 1] : null;
  return nx && d.current && today && today.y === nx.start.y ? `今年 ${nx.start.m}/${nx.start.d} 才換${nx.ganzhi}` : '';
}

export function liunian(bazi, years, { scope = RELATION_SCOPE, careful = '重大決定多想一步' } = {}) {
  const dayGan = bazi.dayMaster.gan;
  const personZhi = ZHI[bazi.zodiac.index];
  return years.map((year) => {
    const gz = yearGanZhi(year);
    const zhi = gz[1];
    const ss = shiShen(dayGan, gz[0]);
    const relations = [];
    for (const p of bazi.pillars.filter(Boolean)) {
      for (const r of branchRelations(p.zhi, zhi)) {
        if (r === '同支') continue;
        relations.push({ pillar: p.label, type: r, text: `流年${zhi}與${p.label}${p.zhi}${r}：${scope[p.label]}方面${RELATION_TEXT[r]}。` });
      }
    }
    const dayun = bazi.yun ? bazi.yun.list.find((d) => year >= d.startYear && year <= d.endYear) || null : null;
    // 交運那一年：交運日之前還是上一步大運，列出交接日和上一步（V2 A4；第一步之前是童限，from 是 null）
    const prev = dayun ? bazi.yun.list[bazi.yun.list.indexOf(dayun) - 1] : null;
    const dayunSwitch = dayun && dayun.start.y === year ? { date: dayun.start, from: prev ? prev.ganzhi : null } : null;
    // 台灣命理最常提醒的四種：伏吟、天剋地沖（反吟）、歲運並臨、流年沖大運
    const triggers = [];
    for (const p of bazi.pillars.filter(Boolean)) {
      // 柱位以「事」結尾（長輩月柱）不再接「方面的事」，免得寫成「手上的事方面的事」
      if (p.gan === gz[0] && p.zhi === zhi) triggers.push({ type: '伏吟', pillar: p.label, text: `流年${gz}和${p.label}一模一樣（伏吟）：${scope[p.label]}${/事$/.test(scope[p.label]) ? '' : '方面的事'}容易重複、反覆，宜靜不宜動。` });
      else if (has(GAN_CHONG, p.gan, gz[0]) && has(LIU_CHONG, p.zhi, zhi)) triggers.push({ type: '天剋地沖', pillar: p.label, text: `流年${gz}和${p.label}${p.gan}${p.zhi}天剋地沖（反吟）：${scope[p.label]}方面變動大，${careful}。` });
    }
    if (dayun && dayun.ganzhi === gz) triggers.push({ type: '歲運並臨', pillar: '大運', text: `流年和大運都是${gz}（歲運並臨）：這一年大運的影響加倍，好的更好、壞的更明顯。` });
    else if (dayun && has(LIU_CHONG, dayun.ganzhi[1], zhi)) {
      const both = has(GAN_CHONG, dayun.ganzhi[0], gz[0]);
      triggers.push({ type: '沖大運', pillar: '大運', both, text: both
        ? `流年${gz}和大運${dayun.ganzhi}天剋地沖（天干、地支都相沖）：這十年的運勢在這一年轉折更明顯，${careful}。`
        : `流年${zhi}沖大運${dayun.ganzhi}的${dayun.ganzhi[1]}：這十年的運勢在這一年有轉折或變動。` });
    }
    return {
      year,
      ganzhi: gz,
      animal: SHENGXIAO[ZHI.indexOf(zhi)],
      shishen: ss,
      shishenText: SHISHEN_TEXT[ss],
      tone: ganzhiTone(bazi, gz),
      relations,
      taisui: taiSui(personZhi, zhi),
      dayun,
      dayunSwitch,
      triggers,
    };
  });
}
