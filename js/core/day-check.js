// 準度對照：App 說順、說守的日子，使用者自己過得怎麼樣；再看是不是碰巧（day-log.js 記的，滿 30 天才對）。
//
// ・App 那天怎麼說，用現在的算法重算，不看紀錄（紀錄裡沒存，見 day-log.js）。
// ・「碰巧」怎麼算：把 App 說的整串往前、往後錯開 1～500 天，各再對一次，看有幾成也對得這麼好。
//   不把每天的評分打亂：忙碌、心情常常一連好幾天，打亂了就沒有這種連著的日子，碰巧會被說成準；整串錯開，前後天的關係還在。
//   八字的一天 60 天一輪，錯開 60 的倍數就是原來那一串，所以八字最少也有 1.7% 說「也對得這麼好」。
// ・每滿 30 天才重算一次：天天重算，總有一天會碰巧過關，看到的又偏偏是那一天。
// ・八字、占星分開看等於多比兩次，碰巧過關的機會更多：門檻比合起來的嚴一半，也不排誰比較準。
// 純函式，不碰畫面；畫面在 js/views/day-check-card.js。

import { addDays } from './date.js';
import { NEED_DAYS } from './day-log.js';

const SHIFT = 500;
const SIDE = { good: 1, flat: 0, bad: -1 };
const LINE = 0.05; // 合起來的答案：碰巧對得這麼好的不到 5%，才說對得上
const LINE_EACH = 0.025;
const dayNo = ({ y, m, d }) => Date.UTC(y, m - 1, d) / 86400000;

/** 拿前幾天來對：每滿 30 天算一次，中間多記的留到下一次 */
export const checkDays = (n) => Math.floor(n / NEED_DAYS) * NEED_DAYS;

/** 兩串數字一起高、一起低的程度（相關係數，-1～1）；有一串從頭到尾都一樣就是 0 */
function together(a, b) {
  const n = a.length;
  const [ma, mb] = [a, b].map((l) => l.reduce((s, x) => s + x, 0) / n);
  let [ab, aa, bb] = [0, 0, 0];
  for (let i = 0; i < n; i += 1) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/**
 * 一家（或合起來的答案）的對照。
 * @param {number[]} days 每筆紀錄是哪一天（日數） @param {number[]} vs 那天過得順 1、普通 0、不順 -1
 * @param {(day:number)=>number} said 那一天 App 說順 1、沒有明顯的好壞 0、要守 -1 @param {number} line 碰巧的比例多低才算對得上
 */
function compare(days, vs, said, line) {
  const at = (s) => together(vs, days.map((d) => said(d + s)));
  const now = at(0);
  let [good, bad] = [0, 0];
  for (let s = 1; s <= SHIFT; s += 1) {
    for (const t of [at(s), at(-s)]) {
      if (t >= now - 1e-9) good += 1;
      if (t <= now + 1e-9) bad += 1;
    }
  }
  const p = (k) => (k + 1) / (2 * SHIFT + 1);
  const against = now < 0 && p(bad) <= line;
  const level = against ? 'against' : now > 0 && p(good) <= line ? 'strong' : now > 0 && p(good) <= 4 * line ? 'weak' : 'none';
  const count = (dir) => [1, 0, -1].map((v) => days.filter((d, i) => said(d) === dir && vs[i] === v).length);
  return { level, pct: Math.max(1, Math.round(p(against ? bad : good) * 100)), good: count(1), flat: count(0), bad: count(-1) };
}

/**
 * @param {Array<{date:object, v:number}>} entries 某個人的紀錄，由舊到新（day-log.js 的 entriesOf）
 * @param {(date:object)=>{dir:string, sides:object[]}} verdictOf 那一天的答案（verdict.js 的 verdictOfDay）
 * @param {()=>Promise<void>} pause 每算 60 天讓出一次主執行緒：一共要算一千多天，手機上約一兩秒
 * @returns {Promise<{n:number, next:number, need:string, all:object|null, each:object[]}>}
 *   n：用前幾天對的；next：滿幾天再對一次；need：還缺什麼才比得出來（空字串＝可以比）；all 合起來、each 各家：
 *   level strong（對得上）／weak（有一點）／none（看不出來）／against（常常相反）；pct：錯開之後也對得這麼好的百分比；
 *   good、flat、bad：App 說順、沒有明顯的好壞、要守的日子，你過得順、普通、不順各幾天
 */
export async function checkLog(entries, verdictOf, pause = async () => {}) {
  const n = checkDays(entries.length);
  const used = entries.slice(0, n);
  const vs = used.map((e) => e.v);
  const out = { n, next: n + NEED_DAYS, need: '', all: null, each: [] };
  if (!n) return { ...out, need: `滿 ${NEED_DAYS} 天才對得出來` };
  if (!vs.includes(1) || !vs.includes(-1)) return { ...out, need: `這 ${n} 天裡要有過得順、也有不順的日子才比得出來` };
  const days = used.map((e) => dayNo(e.date));
  const [from, to] = [days[0] - SHIFT, days[n - 1] + SHIFT];
  const all = new Map();
  const each = new Map();
  for (let d = from; d <= to; d += 1) {
    if ((d - from) % 60 === 59) await pause();
    const v = verdictOf(addDays(used[0].date, d - days[0]));
    all.set(d, SIDE[v.dir]);
    for (const s of v.sides) {
      if (!each.has(s.system)) each.set(s.system, new Map());
      each.get(s.system).set(d, SIDE[s.dir]);
    }
  }
  return {
    ...out,
    all: compare(days, vs, (d) => all.get(d), LINE),
    // 只算得出一家時，合起來的就是那一家，不再列一次
    each: each.size > 1 ? [...each].map(([system, m]) => ({ system, ...compare(days, vs, (d) => m.get(d), LINE_EACH) })) : [],
  };
}
