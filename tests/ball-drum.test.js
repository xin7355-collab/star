// 樂透搖獎機的物理、版面、軌道（js/core/ball-drum.js）：量「看起來對不對、順不順」的條件。
// 球不能穿出箱子、不能疊在一起、停風後要停住；軌道每一格號碼轉的角度有上限、停下來號碼是正的。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRUM, FRAME_MS, MAX_ROLL_PER_FRAME, prng, shuffle, ballRadius, createDrum, step, restless, exitPoint, lift, liftAt, restore, machineLayout, railPath,
} from '../js/core/ball-drum.js';

const numbers = (n, alt = 0) => [
  ...Array.from({ length: n }, (_, i) => ({ n: i + 1 })),
  ...Array.from({ length: alt }, (_, i) => ({ n: i + 1, alt: true })),
];
const run = (d, sec, opts) => {
  for (let i = 0; i < Math.round(sec * 60); i += 1) step(d, 1 / 60, opts);
};
/** 箱子裡的球：最多穿出箱壁幾 px、最近的兩顆距離是直徑的幾倍、最高的球（y 越小越高）、平均高度 */
function shape(d) {
  const lim = d.R - d.r;
  const bs = d.balls.filter((b) => !b.out);
  let out = 0;
  let pair = Infinity;
  let top = Infinity;
  let avg = 0;
  for (const b of bs) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy), '位置、速度都是數字');
    out = Math.max(out, Math.hypot(b.x, b.y) - lim);
    top = Math.min(top, b.y);
    avg += b.y / bs.length;
  }
  for (let i = 0; i < bs.length; i += 1) for (let j = i + 1; j < bs.length; j += 1) pair = Math.min(pair, Math.hypot(bs[i].x - bs[j].x, bs[i].y - bs[j].y));
  return { out, pair: pair / (2 * d.r), top: top / d.R, avg: avg / d.R };
}
const parse = (k) => {
  const m = k.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\) rotate\((-?[\d.]+)deg\) scale\(([\d.]+)\)/);
  return { x: Number(m[1]), y: Number(m[2]), rot: Number(m[3]), scale: Number(m[4]) };
};

test('亂數與洗牌：同一個種子得到同一串；洗牌不改原陣列、每個號碼剛好一次', () => {
  const a = prng(42);
  const b = prng(42);
  const xs = Array.from({ length: 5 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 5 }, () => b()));
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(xs, Array.from({ length: 5 }, prng(43)));
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = shuffle(list, prng(7));
  assert.deepEqual(list, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...out].sort((x, y) => x - y), list);
  assert.notDeepEqual(out, list);
});

test('球的大小：球越多越小（總面積約四成）；球很少時最大是箱子半徑的 13%', () => {
  assert.ok(ballRadius(100, 49) < ballRadius(100, 39));
  const fill = (n) => (n * ballRadius(100, n) ** 2) / 100 ** 2;
  assert.ok(Math.abs(fill(49) - 0.42) < 0.01 && Math.abs(fill(46) - 0.42) < 0.01);
  assert.equal(ballRadius(100, 3), 13);
  assert.equal(ballRadius(100, 0), 13);
});

test('球箱：大樂透 49 顆、威力彩 38＋8 顆（第二區另外標）；一開始都在箱子裡、不重疊，堆在箱底或箱頂', () => {
  const d = createDrum({ R: 120, balls: numbers(49), seed: 3 });
  assert.equal(d.balls.length, 49);
  assert.deepEqual(d.balls.map((b) => b.n).sort((a, b) => a - b), Array.from({ length: 49 }, (_, i) => i + 1));
  let s = shape(d);
  assert.ok(s.out <= 1e-9, `沒有穿出箱子（${s.out}）`);
  assert.ok(s.pair >= 1, `不重疊（${s.pair}）`);
  assert.ok(s.avg > 0.2, '堆在箱底（y 往下是正的）');
  assert.ok(d.balls.every((b) => b.vx === 0 && b.vy === 0 && !b.out));
  const top = createDrum({ R: 120, balls: numbers(38, 8), seed: 3, at: 'top' });
  assert.equal(top.balls.filter((b) => b.alt).length, 8);
  s = shape(top);
  assert.ok(s.out <= 1e-9 && s.pair >= 1);
  assert.ok(s.avg < -0.2, '倒進來：先堆在箱頂');
  assert.ok(top.balls.some((b) => b.vx !== 0), '倒進來的球各自帶一點速度，不會整堆像一塊板子落下');
});

test('不吹風：倒進來的球落到箱底停住，不穿牆、不疊在一起', () => {
  const d = createDrum({ R: 115, balls: numbers(49), seed: 7, at: 'top' });
  run(d, 0.4);
  assert.ok(shape(d).avg > 0, '0.4 秒後大部分已經落到下半部');
  run(d, 5.6);
  const s = shape(d);
  assert.ok(s.out <= 1e-6, `沒有穿出箱子（${s.out}）`);
  assert.ok(s.pair >= 0.95, `停住時幾乎不重疊（最近的兩顆是直徑的 ${s.pair.toFixed(3)} 倍）`);
  assert.ok(s.avg > 0.3, `堆在箱底（平均高度 ${s.avg.toFixed(2)}）`);
  // 真的停住（不是一直在箱底小小地彈）：畫面靠這個判斷什麼時候可以停止重畫
  assert.ok(restless(d) < 2, `停下來了（最快的球 ${restless(d).toFixed(1)} px/s）`);
});

test('吹風：球被吹到箱頂附近翻滾，一樣不穿牆、不疊；停風後落回箱底', () => {
  const d = createDrum({ R: 115, balls: numbers(49), seed: 11 });
  run(d, 1);
  let tops = 0;
  for (let i = 0; i < 90; i += 1) {
    step(d, 1 / 60, { blow: 1 });
    const s = shape(d);
    tops += s.top / 90;
    assert.ok(s.out <= 1e-6, `吹風時也沒有穿出箱子（${s.out}）`);
    assert.ok(s.pair >= 0.9, `吹風時也不會疊在一起（${s.pair.toFixed(3)}）`);
  }
  assert.ok(tops < -0.7, `最高的球平均到箱頂附近（${tops.toFixed(2)}）`);
  assert.ok(Math.abs(shape(d).avg) < 0.25, `整箱的球被吹散開（平均高度 ${shape(d).avg.toFixed(2)}）`);
  assert.ok(restless(d) > 200, '吹風時球動得很快');
  run(d, 5);
  assert.ok(shape(d).avg > 0.3 && restless(d) < 40, '停風後落回箱底、慢下來');
});

test('一格太久（App 切到背景再回來）只算 50 毫秒；時間不是正數就不動', () => {
  const d = createDrum({ R: 100, balls: numbers(39), seed: 5, at: 'top' });
  const before = d.balls.map((b) => [b.x, b.y]);
  for (const dt of [0, -1, Number.NaN]) {
    step(d, dt);
    assert.deepEqual(d.balls.map((b) => [b.x, b.y]), before);
  }
  step(d, 30);
  assert.equal(d.t, DRUM.maxDt);
  const s = shape(d);
  assert.ok(s.out <= 1e-6 && s.pair >= 0.9);
});

test('搖手機的推力：整箱的球往推的方向偏', () => {
  const d = createDrum({ R: 110, balls: numbers(39), seed: 9 });
  run(d, 1);
  const cx = () => d.balls.reduce((a, b) => a + b.x, 0) / d.balls.length;
  const x0 = cx();
  run(d, 0.5, { push: { x: 2400, y: 0 } });
  assert.ok(cx() - x0 > 8, `往右推，球往右偏（${(cx() - x0).toFixed(1)} px）`);
});

test('開出來的球：拿出箱子後不再動、不擋別的球；找不到回傳 null；從出口放回去會落回箱底', () => {
  const d = createDrum({ R: 115, balls: numbers(49), seed: 13 });
  const target = d.balls.find((b) => b.n === 7);
  const at = lift(d, 7);
  assert.deepEqual(at, { x: target.x, y: target.y });
  assert.equal(lift(d, 7), null, '同一顆不能拿兩次');
  assert.equal(lift(d, 7, true), null, '大樂透沒有第二區的球');
  run(d, 1, { blow: 1 });
  assert.deepEqual({ x: target.x, y: target.y }, at, '拿出來的球不再動');
  assert.equal(exitPoint(d).y, -(d.R - d.r));
  assert.equal(exitPoint(d).x, 0);
  const w = createDrum({ R: 110, balls: numbers(38, 8), seed: 2 });
  assert.ok(lift(w, 3, true));
  assert.deepEqual(w.balls.filter((b) => b.out).map((b) => [b.n, b.alt]), [[3, true]], '拿到的是第二區的 3');
  assert.ok(lift(w, 3, false), '主號 3 和第二區 3 是不同的球');
  for (const n of [1, 2, 4, 5, 6]) lift(w, n);
  const lifted = w.balls.filter((b) => b.out);
  assert.equal(lifted.length, 7);
  restore(w);
  assert.ok(w.balls.every((b) => !b.out));
  assert.ok(lifted.every((b) => b.y < 0 && b.vy > 0), '從箱頂的出口放回去、往下掉');
  run(w, 4);
  const s = shape(w);
  assert.ok(s.out <= 1e-6 && s.pair >= 0.95 && s.avg > 0.3, '落回箱底、擠在一起的被推開');
});

test('好幾顆球疊在同一點（再搖一組時從出口放回去可能發生）：被推開到不重疊，位置不會變成 NaN（球整顆消失）', () => {
  const d = createDrum({ R: 120, balls: numbers(6), seed: 5 });
  for (const b of d.balls.slice(1, 3)) {
    b.x = d.balls[0].x;
    b.y = d.balls[0].y;
  }
  step(d, 1 / 60);
  assert.ok(shape(d).pair > 0.5, '一格就推開大半');
  run(d, 2);
  const s = shape(d);
  assert.ok(s.out <= 1e-6 && s.pair >= 0.95, `推開後不重疊（最近 ${s.pair.toFixed(2)} 個直徑）`);
});

test('吸向出口：從原位出發、越來越快、到出口剛好放大 12%', () => {
  const from = { x: 40, y: 60 };
  const to = { x: 0, y: -100 };
  assert.deepEqual(liftAt(from, to, 0), { x: 40, y: 60, scale: 1 });
  const end = liftAt(from, to, 1);
  assert.deepEqual([end.x, end.y, Math.round(end.scale * 100) / 100], [0, -100, 1.12]);
  assert.deepEqual(liftAt(from, to, 5), end, '超過 1 也停在出口');
  const d1 = Math.hypot(liftAt(from, to, 0.2).x - 40, liftAt(from, to, 0.2).y - 60);
  const d2 = Math.hypot(liftAt(from, to, 1).x - liftAt(from, to, 0.8).x, liftAt(from, to, 1).y - liftAt(from, to, 0.8).y);
  assert.ok(d2 > d1 * 3, '最後一段比第一段走得多（越來越快）');
});

const SIZES = [[288, 300], [288, 560], [343, 293], [343, 600], [358, 640], [398, 420], [420, 900]];
const GAMES = [[6, 0], [5, 0], [6, 1]];

test('版面：各種螢幕、三種彩券，托盤一排放得下，軌道在托盤右邊，球箱在畫面裡', () => {
  for (const [width, height] of SIZES) {
    for (const [main, second] of GAMES) {
      const L = machineLayout({ width, height, main, second });
      const tag = `${width}×${height} ${main}+${second}`;
      assert.equal(L.slots.length, main + second, tag);
      assert.ok(L.ball >= 28 && L.ball <= 44, `${tag} 托盤球 ${L.ball}px`);
      assert.ok(L.slots[0].x - L.ball / 2 >= 4, `${tag} 托盤左邊不超出`);
      for (let i = 1; i < L.slots.length; i += 1) assert.ok(L.slots[i].x - L.slots[i - 1].x >= L.ball + 3, `${tag} 托盤的球不重疊`);
      const right = L.slots.at(-1).x + L.ball / 2;
      assert.ok(right <= L.railX - L.ball / 2 - 2, `${tag} 落下來的軌道在托盤最右邊那顆的右邊（${right} vs ${L.railX}）`);
      assert.ok(L.railX + L.ball / 2 <= width, `${tag} 軌道不超出右邊`);
      assert.ok(L.C.x - L.D / 2 >= 4 && L.C.x + L.D / 2 <= L.railX - L.ball / 2, `${tag} 球箱在畫面裡、不壓到軌道`);
      assert.ok(L.C.y - L.ry - L.ball / 2 >= 0, `${tag} 軌道頂端不超出上面`);
      assert.ok(L.rx >= L.ry - 1e-9, `${tag} 軌道往右繞（橢圓不會往內縮）`);
      assert.ok(L.D >= 160 && L.D <= 300, tag);
      if (height >= 2 * L.ball + 16 + 12 + 160) assert.ok(L.height <= height + 1e-9, `${tag} 高度放得進可用的空間（${L.height}）`);
      assert.ok(L.trayY > L.C.y + L.D / 2, `${tag} 托盤在球箱下面`);
      if (second) {
        assert.ok(L.slots.at(-1).alt && L.sepX > L.slots.at(-2).x && L.sepX < L.slots.at(-1).x, `${tag} 第二區在「＋」後面`);
      } else {
        assert.equal(L.sepX, null);
      }
    }
  }
  const narrow = machineLayout({ width: 343, height: 293, main: 6 });
  assert.ok(Math.abs(narrow.C.x - 343 / 2) < 1, '高度不夠、球箱比較小時置中（軌道改成往右拉長的弧）');
  assert.ok(machineLayout({ width: 343, height: 900, main: 6 }).D > narrow.D, '空間夠時球箱比較大');
});

test('軌道：從出口出來、沿軌道滾到那一格停住，號碼轉正；每一格轉動和移動都有上限；出了出口不會穿過球箱', () => {
  for (const [width, height] of SIZES) {
    for (const [main, second] of GAMES) {
      const L = machineLayout({ width, height, main, second });
      const r = ballRadius(L.R, 49);
      const fromY = L.C.y - (L.R - r);
      const fromScale = (2 * r * 1.12) / L.ball;
      for (const slot of L.slots) {
        const tag = `${width}×${height} ${main}+${second} x=${slot.x}`;
        const p = railPath(L, { slotX: slot.x, fromY, fromScale });
        const k = p.keyframes.map(parse);
        assert.equal(p.keyframes[0].offset, 0);
        assert.equal(p.keyframes.at(-1).offset, 1);
        assert.ok(Math.abs(k[0].x - (L.C.x - slot.x)) < 0.11 && Math.abs(k[0].y - (fromY - L.trayY)) < 0.11, `${tag} 第一格在出口`);
        assert.ok(Math.abs(k[0].scale - fromScale) < 0.002 && k[0].rot === 0, `${tag} 第一格和箱子裡的球一樣大、號碼是正的`);
        assert.deepEqual([k.at(-1).x, k.at(-1).y, k.at(-1).scale], [0, 0, 1], `${tag} 最後停在那一格`);
        assert.ok(k.at(-1).rot % 360 === 0, `${tag} 停下來號碼是正的（${k.at(-1).rot}）`);
        assert.ok(p.turns >= 1, `${tag} 有在滾（${p.turns} 圈）`);
        assert.ok(p.duration >= 700 && p.duration <= 1400);
        const perFrame = (p.duration / (p.keyframes.length - 1)) / FRAME_MS;
        let moved = 0;
        for (let i = 1; i < k.length; i += 1) {
          const rot = Math.abs(k[i].rot - k[i - 1].rot) / perFrame;
          assert.ok(rot <= MAX_ROLL_PER_FRAME + 0.2, `${tag} 第 ${i} 格轉 ${rot.toFixed(1)} 度`);
          assert.ok(k[i].rot <= k[i - 1].rot, `${tag} 一路逆時針`);
          const step1 = Math.hypot(k[i].x - k[i - 1].x, k[i].y - k[i - 1].y);
          assert.ok(step1 <= 26, `${tag} 第 ${i} 格移動 ${step1.toFixed(1)} px（太多會一跳一跳的）`);
          moved += step1;
          // 出了出口直直往上那一段（球箱正上方的中線）之外，球心離球箱中心至少一個球箱半徑
          const ax = k[i].x + slot.x - L.C.x;
          const ay = k[i].y + L.trayY - L.C.y;
          if (!(Math.abs(ax) < 1 && ay < 0)) assert.ok(Math.hypot(ax, ay) >= L.D / 2 - 0.5, `${tag} 第 ${i} 格穿過球箱`);
        }
        assert.ok(Math.abs(moved - p.length) / p.length < 0.03, `${tag} 走的距離就是軌道長度`);
        // 往下掉的那一段越來越快，進托盤後越來越慢
        const speed = k.slice(1).map((q, i) => Math.hypot(q.x - k[i].x, q.y - k[i].y));
        const peakAt = speed.indexOf(Math.max(...speed));
        assert.ok(speed[1] < speed[peakAt] && speed.at(-1) < speed[peakAt] * 0.2, `${tag} 先加速再減速停住`);
      }
    }
  }
});
