// 搖手機偵測（js/core/shake.js）：餵假的加速度，看什麼時候「開始搖」、什麼時候「停下來灑出來」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShakeDetector, SHAKE } from '../js/core/shake.js';

const lin = (m) => ({ linear: { x: m, y: 0, z: 0 } });

/** 依序餵 [時間, 力道]，回傳有事件的那幾筆 */
function feed(det, seq, sample = lin) {
  const out = [];
  for (const [t, m] of seq) {
    const ev = det.push(sample(m), t);
    if (ev) out.push([t, ev]);
  }
  return out;
}

/** 每秒 60 筆；fn(t) 給這個時間的力道 */
const samples = (from, to, fn) => {
  const seq = [];
  for (let t = from; t < to; t += 1000 / 60) seq.push([Math.round(t), fn(t)]);
  return seq;
};

/** 用力搖：每 period 毫秒一次峰（力道 peak），中間掉回 1 */
const shaking = (from, to, { period = 150, peak = 14 } = {}) => samples(from, to, (t) => ((t - from) % period < 34 ? peak : 1));

test('走路、拿起手機（2～5 m/s²）一直不會開始', () => {
  const det = createShakeDetector();
  const ev = feed(det, samples(0, 5000, (t) => 3 + 2 * Math.sin(t / 90)));
  assert.deepEqual(ev, []);
  assert.equal(det.phase, 'idle');
});

test('手機被碰一下（加速、煞車兩次峰）不算開始；1.2 秒內第三次峰才開始', () => {
  const det = createShakeDetector();
  const bump = [[0, 1], [16, 15], [33, 1], [50, 1], [66, 13], [83, 1], [100, 1]];
  assert.deepEqual(feed(det, bump), [], '兩次峰不夠');
  assert.equal(det.phase, 'idle');
  assert.deepEqual(feed(det, [[400, 12], [416, 1]]), [[400, 'start']], '第三次峰（還在 1.2 秒內）就開始');
  assert.equal(det.phase, 'shaking');
});

test('峰隔太開（每 0.7 秒一次）湊不到 1.2 秒內三次，不會開始', () => {
  const det = createShakeDetector();
  assert.deepEqual(feed(det, shaking(0, 6000, { period: 700 })), []);
});

test('一直維持在高點只算一次峰：要先掉到門檻一半以下才算下一次', () => {
  const det = createShakeDetector();
  // 一直 12（例如手機往下掉）：1 次峰
  assert.deepEqual(feed(det, samples(0, 600, () => 12)), []);
  // 掉到 5（門檻 9 的一半 4.5 以上）再上去：還是同一次
  assert.deepEqual(feed(det, [[620, 5], [640, 12], [660, 5], [680, 12]]), []);
  // 真的掉下來（4 以下）再上去才是第 2、3 次
  assert.deepEqual(feed(det, [[700, 4], [720, 12], [740, 4], [760, 12]]), [[760, 'start']]);
});

test('門檻剛好 9 算，8.99 不算', () => {
  const below = createShakeDetector();
  assert.deepEqual(feed(below, [[0, 8.99], [16, 1], [150, 8.99], [166, 1], [300, 8.99]]), []);
  const at = createShakeDetector();
  assert.deepEqual(feed(at, [[0, SHAKE.threshold], [16, 1], [150, SHAKE.threshold], [166, 1], [300, SHAKE.threshold]]), [[300, 'start']]);
});

test('搖的時候不會灑；停下來 0.45 秒沒有新的峰就灑，而且只灑一次', () => {
  const det = createShakeDetector();
  const ev = feed(det, shaking(0, 2000));
  assert.equal(ev.length, 1, '搖了 2 秒只有「開始」');
  assert.equal(ev[0][1], 'start');
  assert.ok(ev[0][0] <= 400, `每 0.15 秒一次峰，第三次峰約 0.3 秒就開始，實際 ${ev[0][0]}`);
  const lastPeak = 1950;
  // 停下來：之後都是 1
  const after = feed(det, samples(2000, 3500, () => 1));
  assert.equal(after.length, 1);
  assert.equal(after[0][1], 'spill');
  assert.ok(after[0][0] >= lastPeak + SHAKE.calmMs && after[0][0] <= lastPeak + SHAKE.calmMs + 20, `最後一次峰 ${lastPeak} 毫秒，${after[0][0]} 毫秒才灑`);
  assert.equal(det.phase, 'done');
  assert.deepEqual(feed(det, shaking(3500, 5000)), [], '灑完再搖也不會再開始（要等畫面 reset）');
});

test('沒有新資料時用 poll 判斷停下來了（感測器停送資料也會灑）', () => {
  const det = createShakeDetector();
  assert.deepEqual(feed(det, [[0, 14], [16, 1], [150, 14], [166, 1], [300, 14], [316, 1]]), [[300, 'start']]);
  assert.equal(det.poll(700), null, '最後一次峰後 0.4 秒：還在搖');
  assert.equal(det.poll(750), 'spill', '0.45 秒：停了');
  assert.equal(det.poll(800), null, '只灑一次');
});

test('沒開始時 poll 不會灑', () => {
  const det = createShakeDetector();
  assert.equal(det.poll(10_000), null);
  assert.equal(det.phase, 'idle');
});

test('一直搖不停：開始後 4 秒直接灑', () => {
  const det = createShakeDetector();
  const ev = feed(det, shaking(0, 8000));
  assert.equal(ev.length, 2);
  const [[startAt, a], [spillAt, b]] = ev;
  assert.equal(a, 'start');
  assert.equal(b, 'spill');
  assert.ok(spillAt - startAt >= SHAKE.maxMs && spillAt - startAt <= SHAKE.maxMs + 20, `開始 ${startAt}、灑 ${spillAt}`);
});

test('reset 之後可以再擲一次', () => {
  const det = createShakeDetector();
  feed(det, shaking(0, 1000));
  feed(det, samples(1000, 2000, () => 1));
  assert.equal(det.phase, 'done');
  det.reset();
  assert.equal(det.phase, 'idle');
  const ev = feed(det, shaking(3000, 4000));
  assert.deepEqual(ev.map(([, e]) => e), ['start']);
});

test('只有含重力的加速度（沒有 acceleration 的手機）：靜止不動不會開始，搖起來會開始', () => {
  const withG = (z) => ({ linear: null, withGravity: { x: 0.2, y: 0.1, z } });
  const still = createShakeDetector();
  assert.deepEqual(feed(still, samples(0, 3000, () => 9.81), withG), [], '平放：只有重力');
  const det = createShakeDetector();
  // 平放一下讓重力估計穩定，再上下搖（±15）
  feed(det, samples(0, 500, () => 9.81), withG);
  const ev = feed(det, samples(500, 1500, (t) => 9.81 + ((t - 500) % 150 < 34 ? 15 : -2)), withG);
  assert.equal(ev[0] && ev[0][1], 'start');
});

test('兩種加速度都有時用去掉重力的那個', () => {
  // 含重力的值用上面「搖起來會開始」同一種訊號；去掉重力的值一直只有 0.5（手機自己判斷沒在搖）
  const both = (z) => ({ linear: { x: 0.5, y: 0, z: 0 }, withGravity: { x: 0, y: 0, z } });
  const det = createShakeDetector();
  feed(det, samples(0, 500, () => 9.81), both);
  assert.deepEqual(feed(det, samples(500, 1500, (t) => 9.81 + ((t - 500) % 150 < 34 ? 15 : -2)), both), []);
});

test('不是數字、缺值、null 的資料不算數，也不會出錯', () => {
  const det = createShakeDetector();
  for (const bad of [null, undefined, {}, { linear: null }, { linear: { x: NaN, y: 0, z: 0 } }, { linear: { x: 1, y: 2 } }, { withGravity: { x: Infinity, y: 0, z: 0 } }]) {
    assert.equal(det.push(bad, 100), null);
  }
  assert.equal(det.phase, 'idle');
  // 搖到一半感測器送來壞資料：照樣照時間判斷停下來了
  feed(det, [[0, 14], [16, 1], [150, 14], [166, 1], [300, 14], [316, 1]]);
  assert.equal(det.phase, 'shaking');
  assert.equal(det.push({ linear: null }, 600), null);
  assert.equal(det.push(null, 760), 'spill');
});

test('去掉重力的值是壞的（NaN）時，改用含重力的值', () => {
  const det = createShakeDetector();
  const mixed = (z) => ({ linear: { x: NaN, y: 0, z: 0 }, withGravity: { x: 0, y: 0, z } });
  feed(det, samples(0, 500, () => 9.81), mixed);
  const ev = feed(det, samples(500, 1500, (t) => 9.81 + ((t - 500) % 150 < 34 ? 15 : -2)), mixed);
  assert.equal(ev[0] && ev[0][1], 'start');
});

test('門檻可以換（給測試或之後調整）', () => {
  const det = createShakeDetector({ threshold: 20, peaks: 2 });
  assert.deepEqual(feed(det, [[0, 15], [16, 1], [150, 15]]), [], '15 不到 20');
  assert.deepEqual(feed(det, [[300, 21], [316, 1], [450, 21]]), [[450, 'start']], '兩次就開始');
});
