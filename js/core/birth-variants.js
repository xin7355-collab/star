// 沒填出生時間：把出生那天切成「八字不一樣」的幾段，每段排一張盤、用那段的分鐘數當權重，
// 算出「一天裡有幾成的出生時間會得到同一個結果」（2026-12-12 使用者要的：升官年、感情年份穩不穩）。
//
// 切點：時辰交界（1、3、5…21 點整）、0 點和 23 點（早子、晚子：預設 23 點換日，晚子的日柱是隔天）、
// 當天的節氣交接時刻（月柱換；立春那天年柱也換）。只取每個時辰的中點會漏掉節氣：1995-04-05 清明在 14:09 交接，
// 未時前 69 分鐘還是己卯月、後面是庚辰月，中點 14:00 只排得到前面那張；月柱不同，流年十神、喜忌都可能跟著變，
// 只看中點會把「一部分時辰才是」算成「每個時辰都是」。
// 家人記得的大概時段（hour-windows.js 的 HOUR_WINDOWS）是真的資訊：只算那幾個時辰。
//
// 權重用分鐘數、不是「幾個時辰」：早子、晚子各只有 1 小時，被節氣切開的時辰兩段也不一樣長。
// 這個模組要排十幾張盤、每張排 30 年，只在工作、人生專題而且沒填出生時間時才載入。

import { HOUR_SLOTS, HOUR_WINDOWS, slotInput } from './hour-windows.js';
import { buildBazi, liunian, liChunYear } from './bazi.js';
import { buildLifeline } from './lifeline.js';
import { careerTimeline, promotionOutlook } from './career.js';
import { loveYears } from './topics.js';

/** 每個時辰的起訖（排盤用的標準時間，從 0 點起算的分鐘）：早子 0–60、丑 60–180 … 亥 1260–1380、晚子 1380–1440 */
export const SLOT_RANGE = Object.fromEntries(HOUR_SLOTS.map((s, i) => [s.id, i === 0 ? [0, 60] : i === 12 ? [1380, 1440] : [i * 120 - 60, i * 120 + 60]]));

export const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** 某一分鐘（標準時間）當出生時間的出生資料 */
const inputAt = (input, min) => slotInput(input, { h: Math.floor(min / 60), mi: min % 60 }).input;
/** 某一分鐘（標準時間）排出來的八字 */
const baziAt = (input, min, opts) => buildBazi(inputAt(input, min), { ...opts, solarTime: 'standard' });
const ymKey = (b) => (b && b.ok ? `${b.pillars[0].gan}${b.pillars[0].zhi}${b.pillars[1].gan}${b.pillars[1].zhi}` : '');

/** 當天節氣交接的那一分鐘（從這一分鐘起是新的月柱）；當天沒有交節氣回傳 null。二分搜尋，最多排 13 張盤 */
export function jieMinute(input, opts = {}) {
  const k0 = ymKey(baziAt(input, 0, opts));
  if (!k0 || ymKey(baziAt(input, 1439, opts)) === k0) return null;
  let lo = 0;
  let hi = 1439;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ymKey(baziAt(input, mid, opts)) === k0) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * 出生那天的各種可能的盤。
 * @param input 出生資料（time 是 null；有時間的人不需要這個）
 * @param {{gender?:string|null, sect?:1|2, today?:{y,m,d}|null, window?:string}} o window：大概時段的代碼（hour-windows.js）
 * @returns {{variants:Array<{input:object, id:string, slot:string, label:string, from:string, to:string, minutes:number, bazi:object}>, total:number, jie:{minute:number, at:string}|null, window:string}}
 */
export function birthVariants(input, { gender = null, sect = 1, today = null, window = '' } = {}) {
  const opts = { gender, sect, today };
  const win = HOUR_WINDOWS.find((w) => w.id === window) || HOUR_WINDOWS[0];
  const jie = jieMinute(input, opts);
  const variants = [];
  for (const slot of HOUR_SLOTS) {
    if (!win.slots.includes(slot.id)) continue;
    const [a, b] = SLOT_RANGE[slot.id];
    const name = slot.name.length > 1 ? `${slot.name}時` : slot.label; // 早子時、晚子時；其他就是「丑時」
    const cuts = jie !== null && jie > a && jie < b ? [[a, jie, `${name}（${hm(jie)} 前）`], [jie, b, `${name}（${hm(jie)} 起）`]] : [[a, b, name]];
    for (const [from, to, label] of cuts) {
      const mid = Math.floor((from + to) / 2);
      const bazi = baziAt(input, mid, opts);
      if (!bazi.ok) continue;
      variants.push({ input: inputAt(input, mid), id: cuts.length > 1 ? `${slot.id}@${from}` : slot.id, slot: slot.id, label, from: hm(from), to: hm(to), minutes: to - from, bazi });
    }
  }
  return { variants, total: variants.reduce((s, v) => s + v.minutes, 0), jie: jie === null ? null : { minute: jie, at: hm(jie) }, window: win.id };
}

/**
 * 每個結果占幾成的出生時間（分鐘加權）。pick(variant) 回傳這張盤得到的結果（年份、代碼…的陣列，重複的只算一次）。
 * @returns {Map<any, number>} 結果 → 0～1
 */
export function shareOf(vs, pick) {
  const m = new Map();
  if (!vs || !vs.total) return m;
  for (const v of vs.variants) for (const k of new Set(pick(v))) m.set(k, (m.get(k) || 0) + v.minutes);
  for (const [k, w] of m) m.set(k, w / vs.total);
  return m;
}

/**
 * 給畫面講「一天裡有幾成的出生時間」。讀的人會把「六成」當 60%，所以差不到半個百分點才講「六成」，
 * 少一點講「近六成」、多一點講「六成多」，不到 9.5% 講「不到一成」：每個說法都如實，一整組加起來就不會超過十成
 * （以前各自四捨五入，59%、3.5%、37.5% 寫成「六成、不到一成、四成」，一加超過十成）。
 * 全部才講「每個時辰都是」；90.5% 以上講「九成以上」——講成「十成」會被讀成百分之百，晚子時那 4% 就被吃掉了。
 */
export function shareWord(x) {
  if (x >= 0.995) return '每個時辰都是';
  const t = x * 10;
  if (t >= 9.05) return '九成以上';
  if (t < 0.95) return '不到一成';
  const n = Math.round(t);
  const d = t - n;
  const w = `${'一兩三四五六七八九'[n - 1]}成`;
  return Math.abs(d) < 0.05 ? w : d > 0 ? `${w}多` : `近${w}`;
}

/**
 * 工作時間軸在各種盤上的結果：每一年有幾成的出生時間是「衝」、是升官年、是「守」；
 * first：第一個升官年是哪一年各占幾成（0＝這段期間都沒有），回答「要等到哪一年」。
 * ctx 和 buildLifeline 一樣（natal 用同一份：行星回歸只算一次，lifeline.js 有快取；from：看孩子時從 18 歲那年排起）。
 * ziwei：(variant) => 那個時辰的紫微命盤；只有時辰是推測的才給（上面的時間軸有看紫微），沒填時間的人兩邊都只看八字。
 * late：今年的流年快過完了，第一個升官年從明年看（和工作運卡最上面一句同一條線，第四十一輪）；每一年的比例照舊含今年
 * @returns {{go:Map<number,number>, promo:Map<number,number>, hold:Map<number,number>, first:Map<number,number>, count:number}}
 */
export function careerShares(vs, { natal = null, birth, today, gender = '', years = 30, mayaCount = 'dreamspell', from = null, late = false, ziwei = null }) {
  const per = new Map(vs.variants.map((v) => [v, careerTimeline(buildLifeline({ bazi: v.bazi, ziwei: ziwei && ziwei(v), natal, birth, today, gender, years, mayaCount, from }).years)]));
  const years0 = (fn) => (v) => per.get(v).filter(fn).map((y) => y.year);
  return {
    go: shareOf(vs, years0((y) => y.mode === 'go')),
    promo: shareOf(vs, years0((y) => !!y.promo)),
    hold: shareOf(vs, years0((y) => y.mode === 'hold')),
    first: shareOf(vs, (v) => { const o = promotionOutlook(per.get(v), { late }); return [o.first ? o.first.year : 0]; }),
    count: vs.variants.length,
  };
}

/**
 * 感情年份在各種盤上的結果：人生專題挑出的「感情事件多」「要多溝通」的年份，各有幾成的出生時間一樣。
 * 只看八字（沒有出生時間就沒有紫微），和人生專題同一套規則（topics.js 的 loveYears）。
 * @param o years：要看的年份（預設和人生專題一樣，從今年起 10 年）
 * @returns {{good:Map<number,number>, care:Map<number,number>, count:number}}
 */
export function loveShares(vs, { gender = '', today, years = null }) {
  const list = years || Array.from({ length: 10 }, (_, i) => liChunYear(today) + i);
  const per = new Map(vs.variants.map((v) => [v, loveYears({ bazi: v.bazi, gender, years: list, lns: liunian(v.bazi, list), zyear: () => null })]));
  return {
    good: shareOf(vs, (v) => per.get(v).good.map((y) => y.year)),
    care: shareOf(vs, (v) => per.get(v).care.map((y) => y.year)),
    count: vs.variants.length,
  };
}
