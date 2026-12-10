// 樂透星落的版面與軌跡（js/core/star-fall.js）：量「看起來對不對、讀不讀得到、順不順」的條件。
// 星不能疊在一起、不能跑出星空；托盤放得下；道符飛起來不擋到星；流星每一格走不超過 30px、最後停在自己那一格。
import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_MS, MAX_STEP, STAR, prng, shuffle, hash01, bestGrid, skyLayout, stageLayout, beamTo, meteorPath } from '../js/core/star-fall.js';

const GAMES = [
  { name: '大樂透', count: 49, pick: 6, second: 0 },
  { name: '威力彩', count: 38, pick: 6, second: 8 },
  { name: '今彩539', count: 39, pick: 5, second: 0 },
];
// 舞台寬（320、375、390 寬的手機扣掉左右 16px；420 是上限）× 可用的高（很矮、iPhone 13、很高）
const SIZES = [[288, 300], [288, 640], [343, 260], [358, 421], [358, 700], [420, 900], [420, 200]];
/** 星框：亮點中心往上 dotY 是框頂 */
const box = (s) => ({ l: s.x - STAR.w / 2, r: s.x + STAR.w / 2, t: s.y - STAR.dotY, b: s.y - STAR.dotY + STAR.h });
const parse = (k) => {
  const m = k.transform.match(/^translate\((-?[\d.]+)px, (-?[\d.]+)px\)(?: rotate\((-?[\d.]+)deg\))? scaleX?\(([\d.]+)\)$/);
  assert.ok(m, `看不懂的影格：${k.transform}`);
  return { x: Number(m[1]), y: Number(m[2]), rot: m[3] === undefined ? null : Number(m[3]), scale: Number(m[4]), opacity: k.opacity };
};
// 各種落點：近的、遠的、往左下、往右下、正下方
const DROPS = [
  { from: { x: 30, y: 20 }, to: { x: 200, y: 520 } },
  { from: { x: 340, y: 40 }, to: { x: 30, y: 600 } },
  { from: { x: 180, y: 300 }, to: { x: 180, y: 420 } },
  { from: { x: 10, y: 5 }, to: { x: 400, y: 880 } },
  { from: { x: 200, y: 250 }, to: { x: 150, y: 330 } },
];

test('亂數與洗牌：同一個種子得到同一串、都在 0～1；洗牌不改原陣列、每個號碼剛好一次、同一個種子同一個順序', () => {
  const a = prng(42);
  const b = prng(42);
  const xs = Array.from({ length: 200 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 200 }, () => b()));
  assert.ok(xs.every((v) => v >= 0 && v < 1));
  assert.notDeepEqual(xs.slice(0, 20), Array.from({ length: 20 }, prng(43)));
  const list = [3, 14, 15, 26, 35, 46];
  const s1 = shuffle(list, prng(7));
  assert.deepEqual(list, [3, 14, 15, 26, 35, 46], '原陣列不變');
  assert.deepEqual([...s1].sort((p, q) => p - q), list);
  assert.deepEqual(shuffle(list, prng(7)), s1);
  assert.deepEqual(shuffle([], prng(1)), []);
});

test('雜湊：同一顆星、同一個用途永遠同一個值，都在 0～1；不同的星分得開（偏的方向不會全部一樣）', () => {
  const v = Array.from({ length: 49 }, (_, i) => hash01(i + 1));
  assert.deepEqual(v, Array.from({ length: 49 }, (_, i) => hash01(i + 1, 0)), '沒給用途就是用途 0');
  assert.ok(v.every((x) => x >= 0 && x < 1));
  assert.equal(new Set(v).size, 49);
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  assert.ok(mean > 0.35 && mean < 0.65, `平均 ${mean}`);
  assert.ok(v.filter((x) => x < 0.5).length >= 15 && v.filter((x) => x >= 0.5).length >= 15, '往左、往右偏的都有');
  assert.notEqual(hash01(7, 0), hash01(7, 1), '同一顆星，左右和上下的偏移不一樣');
});

test('排成幾欄幾列：49 顆在方形的地方排 7×7；寬的地方欄多、高的地方列多；不會整列空著；一樣寬鬆時選空格少的', () => {
  assert.deepEqual(bestGrid(49, 7 * 40, 7 * 43), { cols: 7, rows: 7 });
  const wide = bestGrid(49, 600, 150);
  const tall = bestGrid(49, 150, 600);
  assert.ok(wide.cols > wide.rows && tall.rows > tall.cols, `寬 ${JSON.stringify(wide)}、高 ${JSON.stringify(tall)}`);
  for (const [w, h] of SIZES) {
    for (const { count } of GAMES) {
      const g = bestGrid(count, w, h);
      assert.equal(g.rows, Math.ceil(count / g.cols));
      assert.ok(g.cols * g.rows - count < g.cols, '最後一列至少有一顆');
    }
  }
  // 3 顆放在 72×52：一排 3 欄和 2×2 一樣寬鬆（都是 1 倍），選沒有空格的一排
  assert.deepEqual(bestGrid(3, 72, 52), { cols: 3, rows: 1 });
});

test('星空：每顆星都在星空裡（整個框不超出），第一區 1～N、第二區 1～8 各一顆', () => {
  for (const [w, h] of SIZES) {
    for (const g of GAMES) {
      const { stars } = skyLayout({ width: w, height: h, count: g.count, second: g.second });
      const main = stars.filter((s) => !s.alt).map((s) => s.n);
      const alt = stars.filter((s) => s.alt).map((s) => s.n);
      assert.deepEqual(main, Array.from({ length: g.count }, (_, i) => i + 1));
      assert.deepEqual(alt, Array.from({ length: g.second }, (_, i) => i + 1));
      const sky = Math.max(h, 0);
      for (const s of stars) {
        const b = box(s);
        assert.ok(b.l >= 0 && b.r <= w && b.t >= 0, `${g.name} ${w}×${h}：${s.alt ? '第二區 ' : ''}${s.n} 的框 ${JSON.stringify(b)}`);
        assert.ok(b.b <= sky || h < 2 * STAR.h, `${g.name} ${w}×${h}：${s.n} 超出下緣 ${b.b}`);
      }
    }
  }
});

test('星空：任兩顆星的框都不重疊，至少隔 4px（號碼字讀得清楚）', () => {
  for (const [w, h] of SIZES) {
    for (const g of GAMES) {
      // 用舞台算出來的星空高度：太矮時舞台會長高，不會真的把星擠成這樣
      const L = stageLayout({ width: w, height: h, count: g.count, pick: g.pick, second: g.second });
      const { stars } = L.sky;
      for (let i = 0; i < stars.length; i += 1) {
        for (let j = i + 1; j < stars.length; j += 1) {
          const a = box(stars[i]);
          const b = box(stars[j]);
          const gapX = Math.max(b.l - a.r, a.l - b.r);
          const gapY = Math.max(b.t - a.b, a.t - b.b);
          assert.ok(Math.max(gapX, gapY) >= 4, `${g.name} ${w}×${h}：${stars[i].n} 和 ${stars[j].n} 太近（${gapX.toFixed(1)}, ${gapY.toFixed(1)}）`);
        }
      }
    }
  }
});

test('星空：號碼照閱讀順序排（同一列由左到右，下一列整列在上一列下面），找得到自己的號碼；最後一列放不滿時置中', () => {
  let partial = 0;
  for (const [w, h] of SIZES) {
    for (const g of GAMES) {
      const { stars, cols, rows } = stageLayout({ width: w, height: h, count: g.count, pick: g.pick, second: g.second }).sky;
      const main = stars.filter((s) => !s.alt);
      // 最後一列放不滿：左右留的空差不到一格（沒置中時整列擠在左邊，差好幾格）
      const last = main.slice((rows - 1) * cols);
      if (cols > 1 && last.length < cols) {
        partial += 1;
        const cell = (main[cols - 1].x - main[0].x) / (cols - 1);
        const left = Math.min(...last.map((s) => s.x));
        const right = w - Math.max(...last.map((s) => s.x));
        assert.ok(Math.abs(left - right) < cell, `${g.name} ${w}×${h}：最後一列左邊留 ${left}、右邊留 ${right}`);
      }
      for (let r = 0; r < rows; r += 1) {
        const row = main.slice(r * cols, (r + 1) * cols);
        for (let k = 1; k < row.length; k += 1) assert.ok(row[k].x > row[k - 1].x, `${g.name} ${w}×${h}：${row[k].n} 在 ${row[k - 1].n} 右邊`);
        if (r > 0) {
          const above = main.slice((r - 1) * cols, r * cols);
          assert.ok(Math.min(...row.map((s) => s.y)) > Math.max(...above.map((s) => s.y)), `${g.name} ${w}×${h}：第 ${r + 1} 列在第 ${r} 列下面`);
        }
      }
    }
  }
  assert.ok(partial > 5, '有量到最後一列放不滿的排法');
});

test('星空：威力彩第二區排在最下面一排、由左到右 1～8；「第二區」小字在那一排上面，不碰到星', () => {
  for (const [w, h] of SIZES) {
    const { stars, band } = stageLayout({ width: w, height: h, count: 38, pick: 6, second: 8 }).sky;
    const main = stars.filter((s) => !s.alt);
    const alt = stars.filter((s) => s.alt);
    const lowestMain = Math.max(...main.map((s) => box(s).b));
    assert.ok(alt.every((s) => box(s).t >= lowestMain), `${w}×${h}：第二區在第一區下面`);
    assert.ok(alt.every((s, k) => k === 0 || s.x > alt[k - 1].x), '由左到右');
    assert.ok(band.top >= lowestMain - 0.5 && band.capY >= band.top, '小字在第一區下面');
    assert.ok(alt.every((s) => box(s).t >= band.capY + 14), '小字（14px 高）不碰到第二區的星');
  }
  assert.equal(skyLayout({ width: 358, height: 400, count: 49 }).band, null, '大樂透沒有第二區');
});

test('星空是固定的：同樣的寬高、同一種彩券每次都一樣（下次還找得到自己的號碼）', () => {
  const a = skyLayout({ width: 358, height: 421, count: 49 });
  const b = skyLayout({ width: 358, height: 421, count: 49 });
  assert.deepEqual(a, b);
  const offsets = a.stars.map((s, i) => s.x - a.stars[i % a.cols].x);
  assert.ok(new Set(offsets.map((v) => v.toFixed(1))).size > 5, '同一欄的星不會排成一直線（像星空，不像表格）');
});

test('托盤：320 寬放得下威力彩 7 格加「＋」，整排置中；空間夠時球 44px，不夠才縮（最小 28px）；「＋」夾在第一區最後一格和第二區中間', () => {
  for (const [w, h] of SIZES) {
    for (const g of GAMES) {
      const { tray } = stageLayout({ width: w, height: h, count: g.count, pick: g.pick, second: g.second });
      const { slots, ball, sepX } = tray;
      assert.equal(slots.length, g.pick + (g.second ? 1 : 0));
      assert.ok(ball >= 28 && ball <= 44);
      const left = slots[0].x - ball / 2;
      const right = slots.at(-1).x + ball / 2;
      assert.ok(left >= 4 - 0.1 && right <= w - 4 + 0.1, `${g.name} ${w}：托盤 ${left}～${right}`);
      assert.ok(Math.abs(left - (w - right)) < 0.2, `${g.name} ${w}：左右留白一樣`);
      for (let k = 1; k < slots.length; k += 1) assert.ok(slots[k].x - slots[k - 1].x >= ball + 3, '球不疊在一起');
      if (g.second) {
        assert.equal(slots.at(-1).alt, true);
        assert.ok(sepX - 8 >= slots.at(-2).x + ball / 2 - 0.1 && sepX + 8 <= slots.at(-1).x - ball / 2 + 0.1, `${w}：「＋」在中間`);
      } else assert.equal(sepX, null);
    }
  }
  assert.equal(stageLayout({ width: 420, height: 700, count: 49, pick: 6 }).tray.ball, 44, '寬的畫面不縮');
  assert.ok(stageLayout({ width: 288, height: 640, count: 38, pick: 6, second: 8 }).tray.ball < 44, '320 寬的威力彩要縮');
});

test('舞台由上到下：星空 → 道符飛起來的位置（不碰到星）→ 道符平常的位置 → 托盤；按壓範圍比符紙大、不碰到托盤的球', () => {
  for (const [w, h] of SIZES) {
    for (const g of GAMES) {
      const L = stageLayout({ width: w, height: h, count: g.count, pick: g.pick, second: g.second });
      const T = L.talisman;
      const lowestStar = Math.max(...L.sky.stars.map((s) => box(s).b));
      assert.ok(lowestStar <= L.skyH, '星都在星空裡');
      assert.ok(T.hoverTop > L.skyH && T.tip.y > lowestStar, `${g.name} ${w}×${h}：道符飛起來還在星空下面`);
      assert.equal(T.restTop, T.hoverTop + T.lift);
      assert.ok(T.lift > 0 && T.h >= 64 && T.h <= 120 && T.w === Math.round(T.h * 0.4));
      // 道符只在放不下的時候縮：縮了就要剛好放得進來，縮到最小（64）還放不下才讓整層捲
      if (T.h < 84) assert.ok(L.height <= h + 0.1 || T.h === 64, `${g.name} ${w}×${h}：道符縮到 ${T.h}，舞台 ${L.height}`);
      const ballTop = L.tray.y - L.tray.ball / 2;
      assert.ok(T.restTop + T.h < ballTop, '道符平常的位置在托盤上面');
      assert.ok(T.btn.w >= 64 && T.btn.w >= T.w + 24 && T.btn.h === T.h + 16, '按壓範圍比符紙大一圈');
      assert.ok(T.btn.top >= L.skyH - 8 && T.btn.top + T.btn.h <= ballTop, `${g.name} ${w}×${h}：按壓範圍 ${T.btn.top}～${T.btn.top + T.btn.h}，球頂 ${ballTop}`);
      assert.ok(Math.abs(T.btn.left + T.btn.w / 2 - w / 2) < 0.1 && T.x === w / 2, '道符置中');
      assert.ok(L.height >= L.tray.y + L.tray.ball / 2 + 10, '舞台包住托盤');
    }
  }
});

test('舞台高度：畫面太矮時星空不縮到擠在一起（舞台比可用的高，整層可以捲）；畫面很高時星空不超過寬的 1.1 倍；中間用掉空出來的高度', () => {
  const short = stageLayout({ width: 420, height: 200, count: 49, pick: 6 });
  assert.ok(short.height > 200, `太矮：舞台 ${short.height}`);
  const tall = stageLayout({ width: 358, height: 1400, count: 49, pick: 6 });
  assert.ok(tall.skyH <= Math.round(358 * 1.1), `很高：星空 ${tall.skyH}`);
  const phone = stageLayout({ width: 358, height: 421, count: 49, pick: 6 });
  assert.ok(Math.abs(phone.height - 421) <= 12, `iPhone 13：舞台 ${phone.height} 用掉可用的 421`);
  assert.equal(phone.talisman.h, 84, 'iPhone 13 放得下：道符不縮');
});

test('舞台高度：320 寬、偏矮的畫面放威力彩（星多一排第二區），先縮道符讓整個舞台放得進來，星空保住每顆星的格子', () => {
  // 320×640 扣掉標題、提示、兩行的結果、按鈕後大約剩 373px；以前道符固定 84px，舞台 388px，整層要捲、結果的第二行被按鈕蓋住
  const L = stageLayout({ width: 288, height: 373, count: 38, pick: 6, second: 8 });
  assert.ok(L.height <= 373, `舞台 ${L.height} 要放得進 373`);
  assert.ok(L.talisman.h < 84 && L.talisman.h >= 64, `道符縮到 ${L.talisman.h}`);
  const lowestStar = Math.max(...L.sky.stars.map((s) => box(s).b));
  assert.ok(lowestStar <= L.skyH && L.talisman.tip.y > lowestStar, '星都在星空裡，道符飛起來還在星的下面');
  for (let i = 0; i < L.sky.stars.length; i += 1) {
    for (let j = i + 1; j < L.sky.stars.length; j += 1) {
      const a = box(L.sky.stars[i]);
      const b = box(L.sky.stars[j]);
      const apart = Math.max(b.l - a.r, a.l - b.r, b.t - a.b, a.t - b.b);
      assert.ok(apart >= 4, `${L.sky.stars[i].n} 和 ${L.sky.stars[j].n} 只隔 ${apart}px`);
    }
  }
});

test('引星的光：角度和長度（往上是 -90 度、往右是 0 度）', () => {
  assert.deepEqual(beamTo({ x: 100, y: 300 }, { x: 100, y: 100 }), { angle: -90, length: 200 });
  assert.deepEqual(beamTo({ x: 0, y: 0 }, { x: 30, y: 0 }), { angle: 0, length: 30 });
  assert.deepEqual(beamTo({ x: 0, y: 0 }, { x: -30, y: -30 }), { angle: -135, length: 42.4 });
});

test('流星：第一格在星的位置（小、透明），最後一格停在自己那一格 translate(0px, 0px) scale(1)；拖尾和球同一組時間點', () => {
  for (const { from, to } of DROPS) {
    const p = meteorPath({ from, to, fromScale: 0.4 });
    const first = parse(p.keyframes[0]);
    const last = parse(p.keyframes.at(-1));
    assert.deepEqual([first.x, first.y], [Math.round((from.x - to.x) * 10) / 10, Math.round((from.y - to.y) * 10) / 10]);
    assert.ok(first.scale < 0.4 && first.opacity === 0, '剛亮起來：比星大一點點、還看不到');
    assert.equal(p.keyframes.at(-1).transform, 'translate(0px, 0px) scale(1)');
    assert.equal(last.opacity, 1);
    assert.equal(p.keyframes[0].offset, 0);
    assert.equal(p.keyframes.at(-1).offset, 1);
    assert.deepEqual(p.trail.map((k) => k.offset), p.keyframes.map((k) => k.offset));
    p.trail.forEach((k, i) => {
      const a = parse(k);
      const b = parse(p.keyframes[i]);
      assert.deepEqual([a.x, a.y], [b.x, b.y], '拖尾的頭跟著球');
    });
  }
});

test('流星：每一格最多走 30px（不會像瞬間移動），近的、遠的、斜的都一樣', () => {
  for (const { from, to } of DROPS) {
    const p = meteorPath({ from, to });
    const pts = p.keyframes.map(parse);
    let worst = 0;
    for (let i = 1; i < pts.length; i += 1) {
      const dt = (p.keyframes[i].offset - p.keyframes[i - 1].offset) * p.duration;
      assert.ok(dt <= FRAME_MS + 1e-9, '一格不超過 1／60 秒');
      worst = Math.max(worst, Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    assert.ok(worst <= MAX_STEP, `${JSON.stringify(from)}→${JSON.stringify(to)}：最快一格 ${worst.toFixed(1)}px`);
  }
});

test('流星：被光打中先往上彈一點，過了最高點就一路往下落，落進格子只往上彈幾 px 再停住，不會穿過托盤往下', () => {
  for (const { from, to } of DROPS) {
    const pts = meteorPath({ from, to }).keyframes.map(parse);
    const y0 = pts[0].y;
    const top = Math.min(...pts.map((p) => p.y));
    const apex = pts.findIndex((p) => p.y === top);
    const rise = y0 - top;
    assert.ok(rise >= 1 && rise <= (to.y - from.y) * 0.06 + 1, `往上彈 ${rise.toFixed(1)}px`);
    // 落到最低的那一格（之後開始彈起來）：取樣的格子不一定剛好落在 0，差不到 1px
    const landed = pts.findIndex((p, i) => i > apex && (i === pts.length - 1 || pts[i + 1].y < p.y));
    assert.ok(pts[landed].y >= -1, `落到 ${pts[landed].y}`);
    for (let i = apex + 1; i <= landed; i += 1) assert.ok(pts[i].y >= pts[i - 1].y, '過了最高點一路往下');
    assert.ok(pts.every((p) => p.y <= 0.05), '不會落到格子下面');
    const settle = pts.slice(landed);
    assert.ok(Math.min(...settle.map((p) => p.y)) >= -5.05 && Math.min(...settle.map((p) => p.y)) < -3, '落進去彈起來 3～5px');
    assert.ok(settle.every((p) => p.x === 0 && p.scale === 1), '停住時在格子正中、大小不變');
  }
});

test('流星的拖尾：轉向前進的方向（往右下落 0～90 度、往左下落 90～180 度），越快越長；亮起來和停住時看不到', () => {
  const right = meteorPath(DROPS[0]);
  const left = meteorPath(DROPS[1]);
  const visible = (p) => p.trail.map(parse).filter((k) => k.opacity > 0);
  const r = visible(right);
  const l = visible(left);
  assert.ok(r.length > 10 && l.length > 10);
  assert.ok(r.slice(-5).every((k) => k.rot > 0 && k.rot < 90), '往右下');
  assert.ok(l.slice(-5).every((k) => k.rot > 90 && k.rot < 180), '往左下');
  for (const p of [right, left]) {
    const t = p.trail.map(parse);
    assert.equal(t[0].opacity, 0, '剛亮起來還沒有拖尾');
    assert.equal(t.at(-1).opacity, 0, '停住時拖尾收掉');
    const v = visible(p);
    assert.ok(v.at(-1).scale > v[0].scale, '越落越快、拖得越長');
    // 淡入淡出：開始落時慢慢亮、快落進格子前慢慢收，不會一下子出現、一下子消失
    assert.ok(v[0].opacity < 0.5 && v.at(-1).opacity < 0.5, `拖尾頭尾的亮度 ${v[0].opacity}、${v.at(-1).opacity}`);
    assert.ok(Math.max(...v.map((k) => k.opacity)) === 1, '中間整條亮起來');
    assert.ok(t.every((k) => k.scale >= 0.15 && k.scale <= 1));
  }
});

test('流星的長度：落差越大落越久；最短也有 0.56 秒的落下（加上亮起來、停住約 1 秒）', () => {
  const near = meteorPath({ from: { x: 100, y: 300 }, to: { x: 100, y: 340 } });
  const mid = meteorPath({ from: { x: 100, y: 50 }, to: { x: 100, y: 500 } });
  const far = meteorPath({ from: { x: 0, y: 0 }, to: { x: 400, y: 900 } });
  assert.equal(near.fallMs, 560);
  assert.ok(near.duration >= 960);
  assert.ok(mid.fallMs > near.fallMs && far.fallMs > mid.fallMs, `${near.fallMs}、${mid.fallMs}、${far.fallMs}`);
  assert.ok(far.duration < 2400, '再遠也不會拖太久');
});
