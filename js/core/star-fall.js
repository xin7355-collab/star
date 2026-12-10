// 樂透「星落」的版面與軌跡：純計算、不碰畫面，單元測試直接量。
// 號碼不是這裡決定的：在「引星」那一刻由 windfall.js 的 luckyNumbers（手機的加密亂數＋命盤加權）決定，
// 這裡只負責夜空裡每顆號碼星擺在哪、道符和托盤放哪、被光打中的星怎麼化成流星落進托盤。
//
// 星的位置用固定的雜湊、不用亂數：同一種彩券每次打開都是同一片星空（像真的星座，下次還找得到自己的號碼）。
// 號碼照閱讀順序（由左到右、由上到下）一格一格排，只在自己的格子裡偏一點：看起來像星空，又不會擠在一起讀不出來。

export const FRAME_MS = 1000 / 60;
/** 流星每一格最多走幾 px：再多看起來像瞬間移動（拖尾也補不回來） */
export const MAX_STEP = 30;
/** 一顆星佔的框（亮點在上、號碼字在下）：寬、高、亮點中心離框頂多遠。和 css/lotto-ritual.css 的 .lr-star 一致 */
export const STAR = Object.freeze({ w: 24, h: 26, dotY: 5 });

const PAD = 6; // 星空四周留白
const BAND = 46; // 威力彩第二區：上面一行「第二區」小字（18）＋一排星（28）
const GAP_MIN = 6; // 星框和星框之間至少留的空
const JITTER = 0.4; // 在格子裡最多偏「多出來的空間」的幾成：兩顆相鄰的星都往中間偏，也還留 GAP_MIN 的八成以上
const TALISMAN = Object.freeze({ min: 84, max: 120, floor: 64, ratio: 0.4, rise: 0.28 }); // floor：畫面太矮時最小縮到多高
const FLARE_MS = 200; // 流星先在星的位置亮起來
const SETTLE_MS = 200; // 落進格子輕輕彈一下
const MIN_FALL_MS = 560;
const GRAV = 3; // 重力＝落差的 3 倍：一開始先往上彈一點（被光打中），再越落越快
const BOUNCE = 5; // 落進格子彈起來幾 px

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => {
  const x = Math.round(v * 10) / 10;
  return Object.is(x, -0) ? 0 : x;
};
const smooth = (k) => k * k * (3 - 2 * k);

/** 可重現的亂數（mulberry32）：只用在星被打中的順序怎麼演，跟開出哪些號碼無關 */
export function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 洗牌（Fisher–Yates，不改原陣列）：星落下來的順序只是演出來的，最後會由小到大排好 */
export function shuffle(list, rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 整數雜湊 → [0, 1)：同一顆星、同一個用途（salt）永遠得到同一個值 */
export function hash01(n, salt = 0) {
  let x = (Math.imul(n | 0, 0x9e3779b1) ^ Math.imul((salt | 0) + 1, 0x85ebca6b)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * count 顆星排成幾欄幾列：每一格越寬鬆越好（「格寬／星框寬」和「格高／星框高」取小的那個比），一樣寬鬆時空格少的優先。
 * 列數一律是 ceil(count／欄數)，最後一列至少有一顆，不會整列空著。
 */
export function bestGrid(count, w, h) {
  let best = null;
  for (let cols = 1; cols <= count; cols += 1) {
    const rows = Math.ceil(count / cols);
    const room = Math.min(w / cols / STAR.w, h / rows / STAR.h);
    const empty = rows * cols - count;
    if (!best || room > best.room + 1e-9 || (room > best.room - 1e-9 && empty < best.empty)) best = { cols, rows, room, empty };
  }
  return { cols: best.cols, rows: best.rows };
}

/**
 * 夜空裡每顆號碼星的位置（亮點中心，相對於星空左上角）。
 * @param {{width:number, height:number, count:number, second?:number}} o count：第一區有幾個號碼；second：第二區有幾個（威力彩 8）
 * @returns {{stars:{n:number, alt:boolean, x:number, y:number}[], cols:number, rows:number, band:{top:number, capY:number}|null}}
 *   band：第二區那一排的頂、「第二區」小字的頂
 */
export function skyLayout({ width, height, count, second = 0 }) {
  const bandH = second ? BAND : 0;
  const w = width - 2 * PAD;
  const h = Math.max(STAR.h, height - 2 * PAD - bandH);
  const { cols, rows } = bestGrid(count, w, h);
  const cellW = w / cols;
  const cellH = h / rows;
  const stars = [];
  // 框的中心放在格子中心，再照雜湊偏一點；亮點在框頂往下 dotY
  const place = (n, alt, cx, cy, cw, ch) => {
    const ax = Math.max(0, cw - STAR.w - GAP_MIN) * JITTER;
    const ay = Math.max(0, ch - STAR.h - GAP_MIN) * JITTER;
    const salt = alt ? 2 : 0;
    stars.push({
      n,
      alt,
      x: round1(cx + (hash01(n, salt) * 2 - 1) * ax),
      y: round1(cy - STAR.h / 2 + STAR.dotY + (hash01(n, salt + 1) * 2 - 1) * ay),
    });
  };
  for (let i = 0; i < count; i += 1) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    const left = PAD + ((cols - inRow) * cellW) / 2; // 最後一列放不滿：置中
    place(i + 1, false, left + ((i % cols) + 0.5) * cellW, PAD + (row + 0.5) * cellH, cellW, cellH);
  }
  let band = null;
  if (second) {
    const top = PAD + h;
    const cw = w / second;
    for (let k = 0; k < second; k += 1) place(k + 1, true, PAD + (k + 0.5) * cw, top + 18 + (bandH - 18) / 2, cw, bandH - 18);
    band = { top: round1(top), capY: round1(top + 3) };
  }
  return { stars, cols, rows, band };
}

/** 星空最少要多高：每顆星都有自己的格子（星框加 GAP_MIN），不夠高就讓整層捲動，不把星擠到讀不出來 */
function minSky(width, count, second) {
  const cols = Math.max(1, Math.min(count, Math.floor((width - 2 * PAD) / (STAR.w + GAP_MIN))));
  return Math.ceil(count / cols) * (STAR.h + GAP_MIN) + 2 * PAD + (second ? BAND : 0);
}

/**
 * 整個星落舞台：上面夜空、中間道符、下面托盤。
 * 道符平常停在下面（按壓範圍比符紙大一圈），引星時往上飛 lift，正好停在星空下緣：光往上打，不會擋到任何一顆星。
 * @param {{width:number, height:number, count:number, pick:number, second?:number}} o
 *   width、height：畫面上可以放舞台的寬高（px）；count：第一區號碼數；pick：開幾顆主號；second：第二區號碼數（沒有就 0）
 */
export function stageLayout({ width, height, count, pick, second = 0 }) {
  const n = pick + (second ? 1 : 0);
  const sep = second ? 18 : 0;
  let ball = 44;
  let gap = 6;
  // 托盤一排要放得下（左右各留 4px）
  while (ball > 28 && n * ball + (n - 1) * gap + sep > width - 8) {
    ball -= 2;
    gap = Math.max(3, Math.round(ball / 8));
  }
  const trayH = ball + 16;
  const sky0 = minSky(width, count, second);
  const zoneOf = (t) => 6 + Math.round(t * TALISMAN.rise) + t + 6;
  let talH = Math.round(clamp(height * 0.2, TALISMAN.min, TALISMAN.max));
  // 畫面矮（小手機用瀏覽器開、上下有工具列）：先把道符縮小，星空保住每顆星的格子、整個舞台還放得進畫面；
  // 道符縮到 floor 還放不下，才讓整層捲動（不把星擠到讀不出來，也不讓下面的字被按鈕蓋住）
  while (talH > TALISMAN.floor && sky0 + zoneOf(talH) + trayH > height) talH -= 1;
  const talW = Math.round(talH * TALISMAN.ratio);
  const lift = Math.round(talH * TALISMAN.rise);
  const zoneH = zoneOf(talH);
  // 星空：用掉空出來的高度，但不比寬的 1.1 倍高（大螢幕上星散得太開像沒排好）；再矮也要放得下每顆星
  const skyH = Math.max(sky0, Math.min(height - zoneH - trayH, Math.round(width * 1.1)));
  const hoverTop = skyH + 6;
  const restTop = hoverTop + lift;
  const btnW = Math.max(64, talW + 24);
  const btnH = talH + 16;
  const trayY = skyH + zoneH + 4 + ball / 2;
  const total = n * ball + (n - 1) * gap + sep;
  const slots = [];
  let cur = (width - total) / 2;
  for (let i = 0; i < pick; i += 1) {
    slots.push({ x: round1(cur + ball / 2), alt: false });
    cur += ball + gap;
  }
  let sepX = null;
  if (second) {
    sepX = round1(cur + sep / 2 - gap / 2);
    cur += sep;
    slots.push({ x: round1(cur + ball / 2), alt: true });
  }
  return {
    width,
    height: round1(trayY + ball / 2 + 12),
    skyH,
    sky: skyLayout({ width, height: skyH, count, second }),
    talisman: {
      x: width / 2,
      w: talW,
      h: talH,
      lift,
      restTop,
      hoverTop,
      tip: { x: width / 2, y: hoverTop + 6 }, // 光從這裡射出去（飛到半空時符紙的頂）
      btn: { left: round1(width / 2 - btnW / 2), top: restTop - 8, w: btnW, h: btnH },
    },
    tray: { y: round1(trayY), ball, gap, slots, sepX },
  };
}

/** 一道光：從 from 射到 to 的角度（度，0＝往右、-90＝往上）和長度 */
export function beamTo(from, to) {
  return {
    angle: round1((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI),
    length: round1(Math.hypot(to.x - from.x, to.y - from.y)),
  };
}

/**
 * 被光打中的星落進托盤那一格的關鍵影格（WAAPI 用），座標相對於那一格的中心（最後一格是 translate(0px, 0px) scale(1)）。
 * 三段：在星的位置亮起來（放大、變不透明）→ 先往上彈一點再越落越快（拋物線）→ 落進格子輕輕彈一下停住。
 * 落的時間照最快那一格算：每一格最多走 MAX_STEP px，落差越大落越久。
 * 拖尾（trail）和球用同一組時間點：頭在球的位置、轉向前進的方向、越快拖越長；亮起來和停住時看不到。
 * @param {{from:{x:number,y:number}, to:{x:number,y:number}, fromScale?:number}} o
 *   from：星的亮點中心；to：托盤那一格的中心（要在 from 下面）；fromScale：剛亮起來時是托盤球的幾倍大
 */
export function meteorPath({ from, to, fromScale = 0.4 }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const G = GRAV * dy;
  const vy0 = dy - G / 2; // 負的：先往上彈
  const peak = Math.hypot(dx, vy0 + G); // 落到底時最快（每單位時間走幾 px）
  // 取樣的格數是無條件進位，實際每格比 FRAME_MS 短；再留 5% 給四捨五入
  const fallMs = Math.max(MIN_FALL_MS, Math.ceil((peak * FRAME_MS) / (MAX_STEP * 0.95)));
  const ms = FLARE_MS + fallMs + SETTLE_MS;
  const frames = Math.ceil(ms / FRAME_MS);
  const f1 = FLARE_MS / ms;
  const f2 = (FLARE_MS + fallMs) / ms;
  const s0 = fromScale * 0.6;
  const s1 = fromScale * 1.6;
  const x0 = from.x - to.x;
  const y0 = from.y - to.y;
  const keyframes = [];
  const trail = [];
  for (let i = 0; i <= frames; i += 1) {
    const t = i / frames;
    let x = 0;
    let y = 0;
    let s = 1;
    let o = 1;
    let vy = 0;
    let glow = 0;
    if (t < f1) {
      const k = t / f1;
      x = x0;
      y = y0;
      s = s0 + (s1 - s0) * (1 - (1 - k) ** 2);
      o = Math.min(1, k / 0.4);
      vy = vy0;
    } else if (t < f2) {
      const u = (t - f1) / (f2 - f1);
      x = x0 + dx * u;
      y = y0 + vy0 * u + (G * u * u) / 2;
      s = s1 + (1 - s1) * smooth(u);
      vy = vy0 + G * u;
      glow = clamp(Math.min(u / 0.12, (1 - u) / 0.18), 0, 1);
    } else {
      y = -BOUNCE * Math.sin(Math.PI * ((t - f2) / (1 - f2)));
      vy = G; // 停住時拖尾已經看不到，方向沿用落下來的
    }
    const angle = (Math.atan2(vy, dx) * 180) / Math.PI;
    const len = clamp(Math.hypot(dx, vy) / peak, 0.15, 1);
    const at = `translate(${round1(x)}px, ${round1(y)}px)`;
    keyframes.push({ offset: t, transform: `${at} scale(${Math.round(s * 1000) / 1000})`, opacity: Math.round(o * 100) / 100 });
    trail.push({ offset: t, transform: `${at} rotate(${round1(angle)}deg) scaleX(${Math.round(len * 1000) / 1000})`, opacity: Math.round(glow * 100) / 100 });
  }
  return { keyframes, trail, duration: ms, fallMs };
}
