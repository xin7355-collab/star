// 樂透搖獎機（透明球箱）的物理、版面和軌道：純計算、不碰畫面，單元測試直接量。
// 號碼不是這裡搖出來的：在「開獎」那一刻由 windfall.js 的 luckyNumbers（手機的加密亂數＋命盤加權）決定，
// 這裡只負責球在箱子裡滾、被風吹起來、被吸到箱頂出口、沿軌道滾進托盤的樣子。
//
// 為什麼自己寫物理：只有「圓形箱子裡一堆一樣大的球」這一種情況，兩百多行就夠；物理函式庫（例如 matter.js
// 約 80KB）對這個用途太大。不怕卡：49 顆球兩兩檢查一次約 1200 對，手機上不到 1 毫秒。
// 不怕穿牆：每格切成 1/120 秒的小步，球一小步最多走 maxSpeed／120 ≈ 11px，比球的半徑小。

export const DRUM = Object.freeze({
  gravity: 1800, // px/s²：球箱直徑約 250px 時，看起來像真的球落下的快慢
  blow: 2700, // 箱底吹上來的風：越靠近箱底越強，箱頂只剩 35%（小於重力），球吹上去會落回來，一直翻滾
  swirl: 1100, // 風沿著箱壁順時針繞，球不會只在中間上下跳
  gust: 1500, // 亂流：每顆球每一小步各自的推力，球才會互相撞來撞去
  wallBounce: 0.55,
  ballBounce: 0.7,
  restSpeed: 60, // 撞擊速度小於這個（px/s）就不反彈：疊在箱底的球才停得住，不會一直抖
  drag: 0.9, // 空氣阻力：每秒速度剩 e^-0.9 ≈ 41%
  maxSpeed: 1300, // px/s
  subStep: 1 / 120,
  maxDt: 1 / 20, // 一格超過 50 毫秒（App 切到背景再回來）也只算 50 毫秒，球不會一下子飛出去
});

/** 球箱裡的球大概佔多少面積：四成多，停下來時堆滿下半部，吹起來時有空間翻滾 */
const FILL = 0.42;
/** 每一小步推開重疊幾輪：一堆球疊在一起時，一輪推不乾淨（推開這兩顆又擠到旁邊那顆） */
const ITERATIONS = 4;
/** 一格幾毫秒（60Hz） */
export const FRAME_MS = 1000 / 60;
/** 球沿軌道滾的時候，號碼每一格最多轉幾度。比銅錢翻面（16 度）寬：平面上轉的號碼不會看成倒轉，但超過約 30 度就一跳一跳的 */
export const MAX_ROLL_PER_FRAME = 30;

/** 可重現的亂數（mulberry32）：同一個種子一定得到同一串；只用在球怎麼滾，跟開出哪些號碼無關 */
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

/** 洗牌（Fisher–Yates，不改原陣列）：開出的順序只是演出來的，最後會由小到大排好 */
export function shuffle(list, rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 球的半徑：球越多越小，總面積固定約四成；最多是箱子半徑的 13%（球很少時才不會大得不像話） */
export function ballRadius(R, count) {
  return Math.min(R * 0.13, R * Math.sqrt(FILL / Math.max(1, count)));
}

/** 六角形堆疊的位置（從箱底一排一排往上），每一排和上一排錯開半顆，相鄰的球剛好不重疊 */
function hexSlots(R, r, count) {
  const lim = R - r;
  const dx = 2 * r * 1.02;
  const dy = Math.sqrt(3) * r * 1.02;
  const out = [];
  for (let k = 0; out.length < count && lim - k * dy >= -lim; k += 1) {
    const y = lim - k * dy;
    const half = Math.sqrt(Math.max(0, lim * lim - y * y));
    const off = (k % 2) * (dx / 2);
    const row = [];
    const reach = Math.ceil(half / dx) + 1;
    for (let j = -reach; j <= reach; j += 1) {
      const x = off + j * dx;
      if (Math.abs(x) <= half + 1e-9) row.push({ x, y });
    }
    // 最後一排放不滿：從中間開始放，左右才對稱
    row.sort((p, q) => Math.abs(p.x) - Math.abs(q.x));
    out.push(...row.slice(0, count - out.length));
  }
  return out;
}

/**
 * 建一個球箱。balls：[{n, alt?}]（alt＝威力彩第二區的球，畫成另一個顏色）。
 * at：'bottom' 一開始就堆在箱底；'top' 堆在箱頂（剛打開時球從上面倒進來，一放手就落下去）。
 */
export function createDrum({ R, balls, seed = 1, at = 'bottom' }) {
  const rand = prng(seed);
  const r = ballRadius(R, balls.length);
  const slots = hexSlots(R, r, balls.length);
  const order = shuffle(balls, rand);
  const pour = at === 'top';
  // 倒進來的球各自帶一點亂數的速度：整堆一起落下會像一塊三角形的板子掉下去，不像一顆一顆的球
  const kick = (n) => (pour ? (rand() * 2 - 1) * n : 0);
  return {
    R,
    r,
    rand,
    t: 0,
    balls: order.map((b, i) => ({ n: b.n, alt: !!b.alt, x: slots[i].x, y: pour ? -slots[i].y : slots[i].y, vx: kick(90), vy: pour ? 60 + kick(60) : 0, out: false })),
  };
}

const clamp01 = (k) => Math.min(1, Math.max(0, k));

/** 每一小步：先照受力往前走，再把重疊的球推開、拉回箱子裡（幾輪），最後用「實際走了多少」當新的速度。
 * 為什麼這樣做（位置修正法）：只靠碰撞反彈，一堆球疊在箱底時每一小步都會往下陷一點、一直抖；
 * 用修正後的位置回推速度，疊著的球自然停住。反彈另外補：撞得夠快才彈（restitution）。 */
function substep(drum, h, blow, push) {
  const { R, r, balls, rand } = drum;
  const keep = Math.exp(-DRUM.drag * h);
  const px = push ? push.x : 0;
  const py = push ? push.y : 0;
  for (const b of balls) {
    if (b.out) continue;
    let ax = px;
    let ay = DRUM.gravity + py;
    if (blow > 0) {
      const depth = clamp01((b.y / R + 1) / 2);
      ay -= blow * DRUM.blow * (0.35 + 0.65 * depth);
      ax += blow * DRUM.swirl * (-b.y / R);
      ay += blow * DRUM.swirl * (b.x / R);
      ax += blow * DRUM.gust * (rand() * 2 - 1);
      ay += blow * DRUM.gust * (rand() * 2 - 1);
    }
    b.vx = (b.vx + ax * h) * keep;
    b.vy = (b.vy + ay * h) * keep;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > DRUM.maxSpeed) {
      b.vx *= DRUM.maxSpeed / sp;
      b.vy *= DRUM.maxSpeed / sp;
    }
    b.px = b.x;
    b.py = b.y;
    b.ux = b.vx; // 修正前的速度：算反彈要用
    b.uy = b.vy;
    b.x += b.vx * h;
    b.y += b.vy * h;
  }
  const lim = R - r;
  const min = 2 * r;
  for (let pass = 0; pass < ITERATIONS; pass += 1) {
    for (let i = 0; i < balls.length; i += 1) {
      const a = balls[i];
      if (a.out) continue;
      for (let j = i + 1; j < balls.length; j += 1) {
        const b = balls[j];
        if (b.out) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        let nx;
        let ny;
        if (d > 1e-6) {
          nx = dx / d;
          ny = dy / d;
        } else {
          // 疊在同一點（例如再搖一組時，好幾顆球從出口放回同一個位置）：挑一個方向推開，不然方向是 0／0，位置變成 NaN、球整顆消失
          const k = rand() * Math.PI * 2;
          nx = Math.cos(k);
          ny = Math.sin(k);
          d = 0;
        }
        const half = (min - d) / 2;
        a.x -= nx * half;
        a.y -= ny * half;
        b.x += nx * half;
        b.y += ny * half;
      }
    }
    for (const b of balls) {
      if (b.out) continue;
      const d = Math.hypot(b.x, b.y);
      if (d > lim) {
        b.x = (b.x / d) * lim;
        b.y = (b.y / d) * lim;
      }
    }
  }
  for (const b of balls) {
    if (b.out) continue;
    b.vx = (b.x - b.px) / h;
    b.vy = (b.y - b.py) / h;
  }
  bounce(drum, lim, min);
}

/** 補反彈：撞箱壁、撞別的球，撞之前夠快（restSpeed 以上）就照彈性係數彈回去；慢的照位置修正的結果（停住） */
function bounce(drum, lim, min) {
  const { balls } = drum;
  for (const b of balls) {
    if (b.out) continue;
    const d = Math.hypot(b.x, b.y);
    if (d < lim - 0.01) continue;
    const nx = b.x / d;
    const ny = b.y / d;
    const before = b.ux * nx + b.uy * ny;
    if (before <= DRUM.restSpeed) continue;
    const now = b.vx * nx + b.vy * ny;
    const want = -DRUM.wallBounce * before;
    b.vx += (want - now) * nx;
    b.vy += (want - now) * ny;
  }
  for (let i = 0; i < balls.length; i += 1) {
    const a = balls[i];
    if (a.out) continue;
    for (let j = i + 1; j < balls.length; j += 1) {
      const b = balls[j];
      if (b.out) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > (min + 0.01) ** 2 || d2 < 1e-12) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const before = (b.ux - a.ux) * nx + (b.uy - a.uy) * ny;
      if (before >= -DRUM.restSpeed) continue;
      const now = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      const fix = (-DRUM.ballBounce * before - now) / 2;
      a.vx -= fix * nx;
      a.vy -= fix * ny;
      b.vx += fix * nx;
      b.vy += fix * ny;
    }
  }
}

/**
 * 往前走 dt 秒。blow：風力 0～1（按住、搖手機時開）；push：手機搖動的加速度（px/s²），整箱的球一起被推。
 */
export function step(drum, dt, { blow = 0, push = null } = {}) {
  const d = Math.min(Math.max(dt, 0), DRUM.maxDt);
  if (!(d > 0)) return drum;
  const n = Math.ceil(d / DRUM.subStep - 1e-9);
  const h = d / n;
  for (let k = 0; k < n; k += 1) substep(drum, h, blow, push);
  drum.t += d;
  return drum;
}

/** 箱子裡最快的球有多快（px/s）：沒在吹風又都慢下來，畫面就可以停止重畫（省電） */
export function restless(drum) {
  let max = 0;
  for (const b of drum.balls) if (!b.out) max = Math.max(max, Math.hypot(b.vx, b.vy));
  return max;
}

/** 出口（箱頂正中間，球的中心最高能到的地方） */
export function exitPoint(drum) {
  return { x: 0, y: -(drum.R - drum.r) };
}

/** 把開出的那顆球拿出物理（不再撞別的球），回傳它現在的位置；找不到回傳 null */
export function lift(drum, n, alt = false) {
  const b = drum.balls.find((x) => !x.out && x.n === n && x.alt === !!alt);
  if (!b) return null;
  b.out = true;
  return { x: b.x, y: b.y };
}

/** 被吸向出口的那一段（u：0～1）：越來越快（ease-in），到出口時剛好接上軌道的速度；越靠近玻璃前面看起來越大一點 */
export function liftAt(from, to, u) {
  const k = clamp01(u);
  const e = k * k;
  return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, scale: 1 + 0.12 * e };
}

/** 開出來的球全部從出口放回去（再搖一組）：撒在出口附近、往下掉，擠在一起的會被碰撞推開 */
export function restore(drum) {
  const top = exitPoint(drum).y;
  for (const b of drum.balls) {
    if (!b.out) continue;
    b.out = false;
    b.x = (drum.rand() * 2 - 1) * drum.r * 2;
    b.y = top + drum.rand() * drum.r;
    b.vx = (drum.rand() * 2 - 1) * 120;
    b.vy = 200;
  }
}

// ── 版面：球箱、右邊繞下來的軌道、下面一排托盤。全部用量到的寬高算，球箱、軌道、托盤才對得起來。
const STAND = 16; // 球箱底座的高度
const MIN_D = 160;
const MAX_D = 300;

/**
 * @param {{width:number, height:number, main:number, second?:number}} o
 *   width、height：畫面上可以放搖獎機的寬高（px）；main：開幾顆主號；second：有第二區（威力彩）就是 1
 * @returns 球箱直徑 D、中心 C、內半徑 R、軌道（右上的橢圓弧 rx、ry，右邊直線段 railX、轉角 corner）、
 *   托盤高度 trayY、托盤球的大小 ball、每一格的 x（slots）、第二區前面「＋」的 x（sepX）
 */
export function machineLayout({ width, height, main, second = 0 }) {
  const n = main + (second ? 1 : 0);
  const sep = second ? 16 : 0;
  let ball = 44;
  let gap = 6;
  // 托盤一排要放得下，最右邊還要空出一顆球寬，給從軌道掉下來的球
  while (ball > 28 && 8 + n * ball + (n - 1) * gap + sep + ball > width) {
    ball -= 2;
    gap = Math.max(3, Math.round(ball / 8));
  }
  const railX = width - 2 - ball / 2;
  const D = Math.max(MIN_D, Math.min(MAX_D, railX - ball / 2 - 8, height - 2 * ball - STAND - 12));
  const ry = D / 2 + ball / 2 + 4; // 軌道貼著球箱頂繞過去，中間留一點縫
  // 球箱盡量置中；畫面窄時往左靠，右邊才擺得下軌道（這時軌道是正圓弧）
  const cx = Math.min(width / 2, railX - ry);
  const C = { x: cx, y: ry + ball / 2 + 2 };
  const trayY = C.y + D / 2 + STAND + ball / 2;
  const slots = [];
  let cur = 4;
  for (let i = 0; i < main; i += 1) {
    slots.push({ x: cur + ball / 2, alt: false });
    cur += ball + gap;
  }
  let sepX = null;
  if (second) {
    sepX = cur + sep / 2 - gap / 2;
    cur += sep;
    slots.push({ x: cur + ball / 2, alt: true });
  }
  return { width, height: trayY + ball / 2 + 6, D, R: D / 2 - 5, C, rx: railX - cx, ry, railX, trayY, corner: ball / 2 + 6, ball, gap, slots, sepX };
}

/** 橢圓弧（從正上方順時針到正右方）切成小段，記下每一點走了多遠：照距離找位置，球在弧上才是等速的 */
function arcTable(C, rx, ry) {
  const K = 48;
  const pts = [];
  const len = [0];
  for (let i = 0; i <= K; i += 1) {
    const k = -Math.PI / 2 + (Math.PI / 2) * (i / K);
    pts.push({ x: C.x + rx * Math.cos(k), y: C.y + ry * Math.sin(k) });
    if (i > 0) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  const at = (s) => {
    let i = 0;
    while (i < K - 1 && len[i + 1] < s) i += 1;
    const f = clamp01((s - len[i]) / (len[i + 1] - len[i]));
    return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f };
  };
  return { length: len[K], at };
}

/**
 * 球從出口出來、沿軌道滾到托盤那一格的關鍵影格（WAAPI 用）。座標相對於那一格（最後一格是 translate(0, 0)）。
 * 軌道：出口往上 → 沿球箱右上方的弧繞到右邊 → 直直往下 → 轉角 → 往左滾到那一格。
 * 速度：往下這一段越來越快（像真的掉下來），進托盤後越來越慢、停在那一格。
 * 轉動：一路都是逆時針（貼著軌道外側滾），轉的角度和走的距離成正比；總共轉整數圈，停下來號碼是正的；
 * 每一格最多轉 MAX_ROLL_PER_FRAME 度（太快就少轉幾圈，看起來是邊滾邊滑）。
 * @param {object} layout machineLayout 的結果
 * @param {{slotX:number, fromY:number, fromScale:number, duration?:number}} o fromY：出口球心的 y；fromScale：出口的球是托盤球的幾倍大
 */
export function railPath(layout, { slotX, fromY, fromScale, duration = null }) {
  const { C, rx, ry, railX, trayY, corner: q, ball } = layout;
  const arc = arcTable(C, rx, ry);
  const L0 = Math.max(0, fromY - (C.y - ry));
  const L1 = arc.length;
  const L2 = Math.max(0, trayY - q - C.y);
  const L3 = (Math.PI / 2) * q;
  const L4 = Math.max(0, railX - q - slotX);
  const sA = L0 + L1 + L2 + L3;
  const L = sA + L4;
  const ms = duration || Math.min(1400, Math.max(700, 380 + L * 1.1));
  // 一路加速到托盤，再減速停在那一格。最右邊那幾格離轉角很近，只靠托盤那一小段減速會一兩格就急停；
  // 所以減速至少留 80px（或全長的四分之一），不夠就從落下來那段就開始慢下來
  const sDec = Math.max(L4, Math.min(80, L * 0.25));
  const sAcc = L - sDec;
  // 加速段 s = sAcc(0.3u + 0.7u²)，減速段 s = sAcc + sDec(1 − (1 − w)²)；交接那一刻兩邊速度一樣
  const tf = (1.7 * sAcc) / (1.7 * sAcc + 2 * sDec);
  const distAt = (t) => {
    if (t <= tf) {
      const u = t / tf;
      return sAcc * (0.3 * u + 0.7 * u * u);
    }
    const w = (t - tf) / (1 - tf);
    return sAcc + sDec * (1 - (1 - w) ** 2);
  };
  const pointAt = (s) => {
    if (s <= L0) return { x: C.x, y: fromY - s };
    if (s <= L0 + L1) return arc.at(s - L0);
    if (s <= L0 + L1 + L2) return { x: railX, y: C.y + (s - L0 - L1) };
    if (s <= sA) {
      const k = (s - L0 - L1 - L2) / q;
      return { x: railX - q + q * Math.cos(k), y: trayY - q + q * Math.sin(k) };
    }
    return { x: railX - q - (s - sA), y: trayY };
  };
  // 號碼轉幾圈：照滾的距離算（半徑＝托盤球），再用最快那一格的速度限制，最後取整數圈
  const peak = (1.7 * sAcc) / tf; // 每單位時間走幾 px（最快的是加速段結束那一刻）
  const perFrame = (peak * FRAME_MS) / ms;
  const rolled = ((L / (ball / 2)) * 180) / Math.PI;
  // 轉的角度和距離成正比：最快那一格轉 total × perFrame ／ L 度，不能超過上限
  const capped = (MAX_ROLL_PER_FRAME * L) / perFrame;
  const turns = Math.floor(Math.min(rolled, capped) / 360);
  const total = -360 * turns;
  const grow = L0 + L1;
  const frames = Math.max(2, Math.ceil(ms / FRAME_MS));
  const round = (v) => {
    const x = Math.round(v * 10) / 10;
    return Object.is(x, -0) ? 0 : x;
  };
  const keyframes = [];
  for (let i = 0; i <= frames; i += 1) {
    const t = i / frames;
    const s = distAt(t);
    const p = pointAt(s);
    const g = clamp01(s / grow);
    const scale = fromScale + (1 - fromScale) * (g * g * (3 - 2 * g));
    keyframes.push({
      offset: t,
      transform: `translate(${round(p.x - slotX)}px, ${round(p.y - trayY)}px) rotate(${round((total * s) / L)}deg) scale(${Math.round(scale * 1000) / 1000})`,
    });
  }
  return { keyframes, duration: ms, length: L, turns };
}
