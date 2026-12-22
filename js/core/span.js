// 老師卡每一點講的是哪一段時間（V2 的 L2）：一輩子、這十年、哪一年、哪個月、哪一天、這個時辰、這件事。
// 第一層最後一行「看的是」由這些期間組出來（spanLine），標錯了使用者看得到。
// 把不同系統放在一起比，也只能拿同一種長短的來比——今年的運不和一輩子的個性比；漏標的由 tests/master-scale.test.js 擋。
// ・代號和 contract.js 的 SCALES 同一套（同一個測試對照）；不載入它，免得每張老師卡多載一份出處表。
// ・起訖一律是 {y, m, d}，和交叉分析、大運卡同一種寫法。以前各工具各寫各的：樂透是「2026-12-22」、家人是數字 2026，
//   放在一起比會全部對不上。
// ・只知道是哪一年、不知道從哪天換的（八字從立春、紫微從正月初一），只記年份和換年的規則，不拿 1 月 1 日充當起點。
// ・沒有「一週」的代號：本週的運勢是一天一天看出來的，記成日，起訖寫那七天。
import { spanAge, yearsAge } from './age.js';

/** 換年的規則：第二層「換年換日」那一行（date-rules.js）和交叉分析的契約用同一套字 */
export const YEAR_RULE = { bazi: '立春換年', numerology: '國曆 1 月 1 日換年', maya: '生日換年', sky: '國曆 1 月 1 日換年', mixed: '各家起點不同' };

const range = (start, end) => (start && end ? { start, end } : {});
/** 國曆的一整年（流年數、時運的今年真的是 1 月 1 日到 12 月 31 日）；接在 yearSpan 的選項裡 */
export const calendarYear = (y) => (Number.isInteger(y) ? { start: { y, m: 1, d: 1 }, end: { y, m: 12, d: 31 } } : {});
const span = (scale, label, rest) => ({ scale, period: { type: scale, label, ...rest } });

/** 一輩子的事：個性、天賦、兩個人的緣分 */
export const natalSpan = (label = '一輩子') => span('natal', label);
/** 配對、瑪雅合盤：講的是兩個人天生的盤，寫「一輩子」會像在說這段感情一輩子 */
export const pairSpan = () => natalSpan('兩個人天生合不合');
/** 這步大運、大限；知道交運日才給起訖 */
export const decadeSpan = (label, start, end) => span('decade', label, range(start, end));
/**
 * 哪一年，或點名的那幾年。years 逐年列：「2028、2031」不是從 2028 一路到 2031。
 * @param {number[]} years 沒有年份（呼叫端不知道是哪一年）時只寫名稱
 */
export function yearSpan(years, { birthYear = null, label = '', rule = '', start, end } = {}) {
  const list = [...new Set(years.filter(Number.isInteger))].sort((a, b) => a - b);
  // 連著三年以上寫頭尾：「2027–2035（79–87 歲）」，不把九年一年一年列出來
  const [a, b] = [list[0], list.at(-1)];
  const name = list.length >= 3 && b - a === list.length - 1 ? spanAge(a, b, birthYear) : yearsAge(list, birthYear, ' 年');
  return span('year', label || name || '今年', {
    ...(list.length ? { years: list } : {}), ...range(start, end), ...(rule ? { yearRule: rule } : {}),
    // 「看的是」把好幾點的年份合成頭尾時要寫歲數
    ...(list.length && Number.isInteger(birthYear) ? { birthYear } : {}),
  });
}
export const monthSpan = (label, start, end) => span('month', label, range(start, end));
export const daySpan = (label, start, end = start) => span('day', label, range(start, end));
export const hourSpan = (label) => span('hour', label, {});
/** 占卜問的那一件事 */
export const eventSpan = (label = '眼前這件事') => span('event', label, {});

/** 整張卡（或剩下的點）講的都是同一段時間：沒標的補上，已經標的不動 */
export const withSpan = (points, s) => points.map((p) => (p.scale ? p : { ...p, ...s }));

const LONG_TO_SHORT = ['natal', 'decade', 'year', 'month', 'day', 'hour', 'event'];
/**
 * 第一層最後一行「看的是」後面那幾個字：這張卡講的是哪段時間，由長到短各寫一次（V2 雙層規格的「分析期間」）。
 * 同一張卡常常又講天生的、又講今年的，以前要打開完整解讀、一點一點看才分得出來。
 * 點名好幾年時寫頭尾：哪一年做什麼，上面三行結論已經寫了
 */
export function spanLine(points) {
  const all = (points || []).flatMap((p) => [p, ...(p.also || [])]);
  return LONG_TO_SHORT.flatMap((scale) => {
    const list = all.filter((p) => p.scale === scale && p.period).map((p) => p.period);
    if (!list.length) return [];
    // 看得到的字不寫干支和虛歲（「丁亥大運」「虛歲 34–43 歲」）：大運、大限都說「這十年」
    if (scale === 'decade') return ['這十年'];
    // 稱骨、姓名分幾歲講，合起來還是一輩子
    if (scale === 'natal' && new Set(list.map((q) => q.label)).size > 1) return ['一輩子'];
    const years = [...new Set(list.flatMap((q) => q.years || []))];
    if (years.length < 2) return [...new Set(list.map((q) => q.label))];
    // 沒有列年份的期間（瑪雅「2026/8/15 生日起的一年」）照名稱寫，不會被別的年份蓋掉
    const ends = spanAge(Math.min(...years), Math.max(...years), list.find((q) => q.birthYear)?.birthYear);
    return [...new Set([ends, ...list.filter((q) => !q.years).map((q) => q.label)])];
  }).join('、');
}
