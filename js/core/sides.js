// 幾個系統加成一個分數時，各家自己的方向（V2 X4 的最小做法：分數照舊，旁邊把各家各列一次）。
// 加總會互相抵消：八字看要守、占星看順，加起來是「平」，只看等級看不出兩家說法相反。
// 人生時間軸（lifeline.js）、工作時間軸（career.js）、人生專題（topics.js）用；偏財用 windfall.js 的 windfallSides。純函式，可在 Node 測試。

import { toneOf } from './levels.js';

const SIDE = { good: '順', mixed: '好壞參半', bad: '要守' };

/** 加減分 → 好壞（0.01：小數相加可能剩下零點零幾，不算有方向） */
export const scoreTone = (v) => (v > 0.01 ? 'good' : v < -0.01 ? 'bad' : 'neutral');

/** 每一家的好壞（good／mixed／bad）→ [{ system, side }]；沒有方向（neutral）的那一家不列 */
export const sidesFrom = (tones) => Object.entries(tones).filter(([, t]) => SIDE[t]).map(([system, t]) => ({ system, side: SIDE[t] }));

/** 同一段時間的答案（levels.js 的 combine）裡各家的好壞 → [{ system, side }] */
export const sidesOfVerdict = (v) => sidesFrom(Object.fromEntries(v.sides.map((s) => [s.system, toneOf(s)])));

/** 兩家以上、說法不一樣：畫面一定兩邊都列 */
export const differ = (sides) => new Set(sides.map((x) => x.side)).size > 1;

/** 「八字看要守、占星看順」；說法一致時回傳空字串（等級已經講了，不再列一次） */
export const sidesText = (sides) => (differ(sides) ? sides.map((x) => `${x.system}看${x.side}`).join('、') : '');
