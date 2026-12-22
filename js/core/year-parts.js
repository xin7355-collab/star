// 「2026 年」裡中途會換的東西（V2 第 6 輪 X3）：木星、土星換星座，瑪雅的流年印記從生日那天換。
// 以前拿打開 App 那一天的位置代表一整年：同一個 2026 年，3 月 1 日和 12 月 19 日打開，264 位虛構人物有 173 位的今年結論不同。
// 現在把國曆這一年照換的日子切段，每一段各自看好壞，哪一天打開都一樣。
// ・用國曆 1 月 1 日到 12 月 31 日：標題寫的就是「2026 年」，占星也沒有立春換年的說法（八字、紫微照自己的換年日，各算各的）。
// ・合成一整年時，加起來不到四個月的那一邊不算數：2026 年土星 2 月 14 日就離開雙魚座，不能拿那六個禮拜說整年辛苦。
//   那一段照樣寫在依據和各系統怎麼說裡，不是藏起來。門檻訂四個月：訂兩個月的話，2020–2035 年十二個星座有 57% 都變成
//   好壞參半，等於沒講；訂半年的話，上半年順、下半年辛苦的年份會只剩一邊。
// ・這是同一個系統自己前後不同，不是把幾個系統加起來（那是 synthesis.js 的 yearView，也不加總）。

import { addDays, isoDate } from './date.js';
import { bodyLongitude, findIngress } from './astro.js';
import { signOfLongitude } from './zodiac.js';

const DAY = 864e5;
const STEP = 5;
/** 順或辛苦的日子加起來至少幾天（四個月），才算得上「這一年」怎麼樣 */
export const MIN_PART_DAYS = 120;

const utc = (d) => Date.UTC(d.y, d.m - 1, d.d);
const fromMs = (ms) => { const t = new Date(ms); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const daysOf = (part) => Math.round((utc(part.to) - utc(part.from)) / DAY) + 1;

// 行星在哪個星座跟誰的盤無關，算過的年份留著：一年要找幾十個位置，名單上每個人都要用同一年
const cache = new Map();

/**
 * 這一年某顆慢行星在哪些星座：[{ from, to, sign }]，頭尾就是 1/1 和 12/31。逆行退回前一座也切一段。
 * 每五天看一次、換了座再二分找那一天（木星一天走不到四分之一度，不會五天內換兩次）。日期照台北時間。
 */
export function signParts(key, year) {
  const id = `${key}:${year}`;
  if (cache.has(id)) return cache.get(id);
  const last = { y: year, m: 12, d: 31 };
  const noon = (d) => utc(d) + 4 * 36e5;
  let from = { y: year, m: 1, d: 1 };
  let at = noon(from);
  let sign = signOfLongitude(bodyLongitude(key, at));
  const out = [];
  while (at < noon(last)) {
    const next = Math.min(at + STEP * DAY, noon(last));
    const s = signOfLongitude(bodyLongitude(key, next));
    if (s !== sign) {
      const on = fromMs(findIngress(key, at, next) + 8 * 36e5);
      out.push({ from, to: addDays(on, -1), sign });
      [from, sign] = [on, s];
    }
    at = next;
  }
  out.push({ from, to: last, sign });
  cache.set(id, out);
  return out;
}

/** 從某一天起的那幾段（今年才出生的孩子：出生以前的不算） */
export const since = (parts, day) => parts.filter((p) => utc(p.to) >= utc(day)).map((p) => (utc(p.from) < utc(day) ? { ...p, from: day } : p));

/** 兩份分段（木星、土星）疊在一起：任何一邊換了就切一段。read(甲, 乙) 給這一段的內容 */
export function overlap(a, b, read) {
  const starts = [...new Map([...a, ...b].map((p) => [isoDate(p.from), p.from])).values()].sort((x, y) => utc(x) - utc(y));
  const end = a.at(-1).to;
  const inside = (list, d) => list.find((p) => utc(p.from) <= utc(d) && utc(d) <= utc(p.to));
  return starts.map((from, i) => ({ from, to: i + 1 < starts.length ? addDays(starts[i + 1], -1) : end, ...read(inside(a, from), inside(b, from)) }));
}

const md = (d) => `${d.m}/${d.d}`;
/** 「6/30 起」「6/29 以前」「2/14–6/29 」（數字結尾空一格，後面直接接中文）；整年都是就不寫 */
export function partLabel(part) {
  const head = part.from.m === 1 && part.from.d === 1;
  const tail = part.to.m === 12 && part.to.d === 31;
  if (head && tail) return '';
  if (tail) return `${md(part.from)} 起`;
  return head ? `${md(part.to)} 以前` : `${md(part.from)}–${md(part.to)} `;
}
/** 同一個星座來回幾次，日期併成一串：「4/12–6/25、11/30 起」 */
export const partsLabel = (parts) => parts.map(partLabel).filter(Boolean).map((t, i, all) => (i < all.length - 1 ? t.trimEnd() : t)).join('、');

/**
 * 幾段合成這一年怎麼看：順的日子、辛苦的日子各加起來，都滿四個月就是好壞參半；只有一邊滿就看那一邊；都沒有就是平穩。
 * 同時好壞都有的一段（木星幫忙、土星考驗）兩邊都算。
 * @param {{from, to, tone: 'good'|'bad'|'mixed'|'neutral'}[]} parts
 */
export function wholeYear(parts) {
  const enough = (tone) => parts.filter((p) => p.tone === tone || p.tone === 'mixed').reduce((a, p) => a + daysOf(p), 0) >= MIN_PART_DAYS;
  const [good, bad] = [enough('good'), enough('bad')];
  return good && bad ? 'mixed' : good ? 'good' : bad ? 'bad' : 'neutral';
}
