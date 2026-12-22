// 一年的煞位：飛星的五黃、二黑，地支的太歲、歲破。開運佈置、解惑「往哪裡走」、今日的幸運小物共用這一份。
//
// 為什麼從 fengshui.js 搬出來（V2 第 4 輪）：今日的喜神方、財神方常常落在煞位（2026～2028 年 61～70% 的日子），
// 要講清楚兩種方位用途不同（dirShaNote）；為了四個方位載入整個風水模組（連同它要的解讀文字）太重。
// 只有方位的算法在這裡，星的意義、擺設建議留在 fengshui.js。

import { yearGanZhi, liChunYear, beforeLiChun } from './bazi.js';

// 洛書飛行順序：中宮 → 西北 → 西 → 東北 → 南 → 北 → 西南 → 東 → 東南
export const FLY_ORDER = ['中', '西北', '西', '東北', '南', '北', '西南', '東', '東南'];
const ZHI_DIR = { 子: '北', 丑: '東北', 寅: '東北', 卯: '東', 辰: '東南', 巳: '東南', 午: '南', 未: '西南', 申: '西南', 酉: '西', 戌: '西北', 亥: '西北' };
const OPPOSITE = { 北: '南', 南: '北', 東: '西', 西: '東', 東北: '西南', 西南: '東北', 東南: '西北', 西北: '東南' };

/** 某顆星入中宮後，依洛書順序飛到八方：{方位: 星} */
export function flyAt(center) {
  return Object.fromEntries(FLY_ORDER.map((dir, i) => [dir, ((center - 1 + i) % 9) + 1]));
}

/** 那一年（以立春為界）入中的星：(11－西元年 mod 9) mod 9，0 當 9 */
export const yearCenter = (year) => (11 - (year % 9)) % 9 || 9;

/** 那一年的太歲與歲破方位 */
export function taisuiOfYear(year) {
  const zhi = yearGanZhi(year)[1];
  const dir = ZHI_DIR[zhi];
  return { dir, zhi, breaker: OPPOSITE[dir] };
}

/**
 * 那一年開運擺設不放的方位：飛星的五黃、二黑，地支的太歲、歲破。
 * 歲破照《欽定協紀辨方書》卷三歲破條：引《廣聖曆》「歲破者，太歲所衝之辰也，其地不可興造、移徙」，按語「歲破為最凶之神」，和太歲一起算；
 * 以前只算五黃、二黑、太歲，有利方位落在歲破時不提醒，同一張表上面叫人避開、下面又叫人擺。
 * @returns {Record<string, string[]>} {方位: ['五黃'|'二黑'|'太歲'|'歲破', …]}，五黃、二黑入中時方位是「中」
 */
export function yearSha(year) {
  const at = flyAt(yearCenter(year));
  const { dir, breaker } = taisuiOfYear(year);
  const bad = {};
  const add = (d, what) => (bad[d] ||= []).push(what);
  add(FLY_ORDER.find((d) => at[d] === 5), '五黃');
  add(FLY_ORDER.find((d) => at[d] === 2), '二黑');
  add(dir, '太歲');
  add(breaker, '歲破');
  return bad;
}

/**
 * 今天的喜神、財神方位碰到那一年的煞時補一句（V2 F6）：喜神方只管今天往哪邊走，年煞管一整年的擺設。以前沒講，
 * 今日「往西北去」和開運佈置「西北有二黑」看起來像兩種說法。沒碰到回空字串。
 * 放在幸運小物卡（方位和「財位與開運擺設」按鈕旁邊），不放進「老師說今天」：六、七成的日子都碰到，第一層天天多一句就成了雜訊。
 * @param {string[]} dirs 農民曆的方位（「正南」「西北」）
 * @param {{y:number,m:number,d:number}} today 立春前的煞還是上一年的
 */
export function dirShaNote(dirs, today) {
  const sha = yearSha(liChunYear(today));
  const hit = [...new Set(dirs)].filter((d) => d && sha[d.replace('正', '')]);
  return hit.length ? `${hit.join('、')}${beforeLiChun(today) ? '立春前' : '今年'}有煞，長期擺東西照命盤的「開運佈置」。` : '';
}
