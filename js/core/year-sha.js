// 一年的煞位：飛星的五黃、二黑，地支的太歲、歲破。開運佈置、解惑「往哪裡走」、運勢的幸運小物、奇門、家人的房間共用這一份。
//
// 為什麼從 fengshui.js 搬出來（V2 第 4 輪）：運勢的喜神方、財神方常常落在煞位（2026～2028 年 61～70% 的日子），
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
 * 座位「可坐不可向」：不要面向太歲（出處見 tool-fengshui.js 飛星卡的註解）。回傳一個函式：給方位，回傳 null 或那個方位在哪段時間是太歲的講法。
 * 生氣、天醫、延年是建議面向的方位，剛好是太歲時以前照樣叫人面向，和飛星卡「座位不要面向太歲」打架（2026 年坎卦的延年在南）。
 * 1 月立春前：立春前的太歲（上一年的）和立春起的太歲都算，座位一擺就是一整年；兩年的太歲同一個方位（丑寅、辰巳、未申、戌亥）寫「立春前後」。
 * 開運佈置和家人關係的書桌方位共用（V2 F5：以前家人關係只寫「書桌面向生氣」，每年都有一個命卦的生氣剛好是太歲）。
 */
export function taisuiFacing(today) {
  const year = liChunYear(today);
  const before = beforeLiChun(today);
  const when = before ? `立春（${before.m}/${before.d}）` : '';
  return (dir) => {
    const now = taisuiOfYear(year).dir === dir;
    const later = !!before && taisuiOfYear(year + 1).dir === dir;
    if (!now && !later) return null;
    if (!before) return { is: '今年是', also: '今年也是', here: '今年這裡是', lead: '', back: '' };
    if (now && later) return { is: '立春前後都是', also: '立春前後也都是', here: '立春前後這裡都是', lead: '', back: '' };
    if (now) return { is: `${when}前還是`, also: `${when}前也還是`, here: `${when}前這裡還是`, lead: '這段時間', back: `；立春起可以面向${dir}` };
    return { is: `${when}起是`, also: `${when}起也是`, here: `${when}起這裡是`, lead: '那天起', back: '' };
  };
}

/**
 * 這幾個方位在哪段時間有煞。1 月立春前，立春前（上一年的煞）和立春起分開列：床一搬、座位一換就是一整年，兩段都要看；
 * 兩段都有的只寫「立春起」會讓人以為立春前沒事
 * @returns {Array<{when:'今年'|'立春前'|'立春起', list:Array<{dir:string, what:string[]}>}>} 沒有煞的那一段不列
 */
export function shaTimes(dirs, today) {
  const year = liChunYear(today);
  const at = (when, sha) => ({ when, list: dirs.filter((d) => sha[d]).map((dir) => ({ dir, what: sha[dir] })) });
  return (beforeLiChun(today) ? [at('立春前', yearSha(year)), at('立春起', yearSha(year + 1))] : [at('今年', yearSha(year))]).filter((t) => t.list.length);
}

/**
 * 一輩子用的有利方位（八字老師卡「補運」：書桌、床頭朝哪、找工作往哪）碰到這一年的煞時補一句（V2 X5）。沒碰到回空字串。
 * 以前喜火的人 2026 年在八字頁看到「書桌、床頭朝南方；出差、找工作優先往南方」，開運佈置同一年寫南方是五黃、太歲，
 * 解惑也叫人不要特地往那邊，三頁兩種說法。和解惑一樣只寫「有煞」，是哪一種在開運佈置看
 * @param {string} dirs 「南方」「中央、東北、西南」（中央沒有煞可以對，自然不會列）
 */
export function lifeDirNote(dirs, today) {
  const list = dirs.split('、').map((d) => d.replace('方', ''));
  const times = shaTimes(list, today).map((t) => ({ when: t.when, dirs: t.list.map((x) => `${x.dir}方`).join('、') }));
  if (!times.length) return '';
  const both = times.length === 2 && times[0].dirs === times[1].dirs;
  const face = list.filter(taisuiFacing(today)).map((d) => `${d}方`);
  return `${both ? `立春前後${times[0].dirs}都` : times.map((t) => `${t.when}${t.dirs}`).join('、')}有煞：先不要特地往那邊${face.length ? `，座位也不要面向${face.join('、')}` : ''}；擺設照命盤的「開運佈置」。`;
}

/**
 * 今天的喜神、財神方位碰到那一年的煞時補一句（V2 F6）：喜神方只管今天往哪邊走，年煞管一整年的擺設。以前沒講，
 * 運勢「往西北去」和開運佈置「西北有二黑」看起來像兩種說法。沒碰到回空字串。
 * 放在幸運小物卡（方位和「財位與開運擺設」按鈕旁邊），不放進「老師說今天」：六、七成的日子都碰到，第一層天天多一句就成了雜訊。
 * 奇門「這個時辰往哪走順」也用（V2 F7）：一張盤只管一個時辰，八個方位有三、四個在煞位，所以同樣放在推算過程，不放進老師的話。
 * @param {string[]} dirs 農民曆的方位（「正南」「西北」），或奇門的方位（「南」）
 * @param {{y:number,m:number,d:number}} date 看的那一天；立春前的煞還是上一年的
 * @param {{y:number,m:number,d:number}} [today] 今天：看的不是今年（奇門可以挑日期）時寫年份，不寫「今年」
 */
export function dirShaNote(dirs, date, today = date) {
  const year = liChunYear(date);
  const sha = yearSha(year);
  const hit = [...new Set(dirs)].filter((d) => d && sha[d.replace('正', '')]);
  const when = year !== liChunYear(today) ? ` ${year} 年` : beforeLiChun(date) ? '立春前' : '今年';
  return hit.length ? `${hit.join('、')}${when}有煞，長期擺東西照命盤的「開運佈置」。` : '';
}
