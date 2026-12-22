// 動畫小工具（js/ui/motion.js）：等畫面閒下來再開始、一直掉格才算跑不動、分數環兩個半圓的角度，
// 以及用假的 document／matchMedia 測的強度判斷、設定變更通知、進背景暫停、數字跳動、換內容淡入、回到分頁不重播。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whenQuiet, watchJank, ringAngles, motionPolicy, applyMotion, onMotionChange, pauseWhenHidden, countUp, swapIn, settle } from '../js/ui/motion.js';

// 假的畫面更新：frame(t) 模擬瀏覽器在 t 毫秒畫一格
function fakeFrames() {
  const queue = [];
  let clock = 0;
  return {
    raf: (cb) => queue.push(cb),
    now: () => clock,
    frame(t) {
      clock = t;
      queue.splice(0).forEach((cb) => cb(t));
    },
    get pending() {
      return queue.length;
    },
  };
}

test('whenQuiet：連續兩格都準時（34 毫秒內）才開始；中間卡住就重新數', () => {
  const f = fakeFrames();
  let ran = 0;
  whenQuiet(() => {
    ran += 1;
  }, { raf: f.raf, now: f.now });
  f.frame(16); // 第一格：沒有上一格可以比
  f.frame(32); // 準時 1 格
  f.frame(300); // 卡住 268 毫秒（換頁在排盤）→ 重新數
  f.frame(316); // 準時 1 格
  assert.equal(ran, 0, '卡住之後只準時 1 格，還不能開始');
  f.frame(332); // 準時 2 格
  assert.equal(ran, 1);
  f.frame(348);
  assert.equal(ran, 1, '只執行一次');
  assert.equal(f.pending, 0, '開始以後不再排下一格');
});

test('whenQuiet：手機一直很忙也會在 maxWait 後開始，不會永遠不動', () => {
  const f = fakeFrames();
  let ran = 0;
  whenQuiet(() => {
    ran += 1;
  }, { raf: f.raf, now: f.now, maxWait: 1500 });
  for (let t = 100; t < 1500; t += 100) f.frame(t); // 每格都隔 100 毫秒
  assert.equal(ran, 0);
  f.frame(1500);
  assert.equal(ran, 1);
});

/** 照每格間隔 gaps（毫秒）餵畫面更新，回傳叫了幾次、最後還有沒有在排下一格 */
function jank(gaps) {
  const f = fakeFrames();
  let hits = 0;
  watchJank(() => {
    hits += 1;
  }, { raf: f.raf });
  let t = 0;
  f.frame(t);
  for (const g of gaps) f.frame(t += g);
  return { hits, pending: f.pending };
}
const times = (n, g) => Array(n).fill(g);

test('watchJank：連續 6 格都慢（每格 80 毫秒）才算跑不動，只叫一次、叫完就不再量', () => {
  assert.deepEqual(jank(times(5, 80)), { hits: 0, pending: 1 }, '慢 5 格還不算');
  assert.deepEqual(jank(times(6, 80)), { hits: 1, pending: 0 });
  assert.deepEqual(jank(times(14, 80)), { hits: 1, pending: 0 });
});

test('watchJank：偶爾卡一格不算（排命盤、載入程式）；慢 5 格、順 1 格、再慢 5 格也不算，要連續', () => {
  assert.equal(jank([...times(10, 16), 400, ...times(10, 16), 300, ...times(10, 16)]).hits, 0);
  assert.equal(jank([...times(5, 60), 16, ...times(5, 60)]).hits, 0);
});

test('watchJank：iPhone 低耗電模式（每秒 30 格）不算卡；量滿 1.2 秒就停，之後再慢也不管', () => {
  assert.deepEqual(jank(times(60, 34)), { hits: 0, pending: 0 });
  assert.deepEqual(jank([...times(80, 16), ...times(10, 100)]), { hits: 0, pending: 0 });
});

test('分數環角度：0 分兩半都藏起來、50 分右半滿、100 分全滿；超出範圍或不是數字就夾在 0–100', () => {
  const close = (got, want) => {
    assert.ok(Math.abs(got.r - want.r) < 1e-9 && Math.abs(got.l - want.l) < 1e-9, `${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
  };
  close(ringAngles(0), { r: -135, l: 45 });
  close(ringAngles(25), { r: -45, l: 45 }); // 右半圓轉到 3 點鐘方向
  close(ringAngles(50), { r: 45, l: 45 });
  close(ringAngles(75), { r: 45, l: 135 }); // 左半圓開始露出來
  close(ringAngles(100), { r: 45, l: 225 });
  close(ringAngles(150), ringAngles(100));
  close(ringAngles(-5), ringAngles(0));
  close(ringAngles('abc'), ringAngles(0));
});

// ── 假的瀏覽器環境：只做 motion.js 用到的部分（html 的 data-motion、事件、document.hidden、系統「減少動態效果」）
const mql = Object.assign(new EventTarget(), { matches: false });
globalThis.matchMedia = () => mql;
const doc = Object.assign(new EventTarget(), { documentElement: { dataset: {} }, hidden: false });
globalThis.document = doc;
const frames = [];
globalThis.requestAnimationFrame = (cb) => frames.push(cb);
/** 把排著的畫面更新跑完：每格間隔 16 毫秒（whenQuiet 看到連續準時的格才開始），從 t0 開始算 */
function flushFrames(t0, max = 20) {
  for (let i = 0; i < max && frames.length; i += 1) frames.splice(0).forEach((cb) => cb(t0 + i * 16));
}
function setEnv({ level = 'full', reduced = false } = {}) {
  if (level === 'full') delete doc.documentElement.dataset.motion;
  else doc.documentElement.dataset.motion = level;
  mql.matches = reduced;
}

test('motionPolicy：系統要求減少動態時一律是 off，不然照 App 裡選的強度（6 種組合）', () => {
  const want = { full: 'full', lite: 'lite', off: 'off' };
  for (const level of ['full', 'lite', 'off']) {
    setEnv({ level, reduced: false });
    assert.equal(motionPolicy(), want[level], `${level}／系統沒要求`);
    setEnv({ level, reduced: true });
    assert.equal(motionPolicy(), 'off', `${level}／系統要求減少動態`);
  }
  setEnv();
});

test('applyMotion＋onMotionChange：強度真的變了才通知、系統設定改了也通知、取消後不再通知', () => {
  setEnv();
  const got = [];
  const stop = onMotionChange((p) => got.push(p));
  applyMotion('lite');
  applyMotion('lite'); // 存別的設定也會呼叫，強度沒變：不通知
  applyMotion('full');
  mql.matches = true;
  mql.dispatchEvent(new Event('change'));
  assert.deepEqual(got, ['lite', 'full', 'off']);
  stop();
  mql.matches = false;
  mql.dispatchEvent(new Event('change'));
  applyMotion('off');
  assert.equal(got.length, 3, '取消之後不再通知');
  setEnv();
});

test('pauseWhenHidden：進背景收到 true、回來收到 false；取消後不再收到', () => {
  const got = [];
  const stop = pauseWhenHidden((hidden) => got.push(hidden));
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  stop();
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  doc.hidden = false;
  assert.deepEqual(got, [true, false]);
});

test('countUp：同一個元素開始數新的數字，舊的那一輪不再寫字（不會兩輪搶著改）', () => {
  setEnv();
  frames.length = 0;
  const el = { textContent: '', isConnected: true };
  countUp(el, 50);
  // 重畫時改成直接顯示（例如剛把動畫關掉）：80 要留著，舊的 50 那一輪不能在之後的畫面更新裡蓋回去
  setEnv({ level: 'off' });
  countUp(el, 80);
  assert.equal(el.textContent, '80');
  setEnv();
  flushFrames(performance.now() + 5000);
  assert.equal(el.textContent, '80');
});

test('countUp：數到一半元素被拿掉，直接寫上最後的數字並停下來，不再排下一格', () => {
  setEnv();
  frames.length = 0;
  const el = { textContent: '', isConnected: true };
  countUp(el, 40, { suffix: '分' });
  assert.equal(el.textContent, '0分');
  el.isConnected = false;
  // 時間停在開始附近（還沒數完）：被拿掉的元素要直接是最後的數字
  flushFrames(performance.now());
  assert.equal(el.textContent, '40分');
  assert.equal(frames.length, 0, '停下來，不再排下一格');
});

test('swapIn：關閉動畫時不動；完整、輕量時淡淡換過去（只動 opacity）', () => {
  const calls = [];
  const el = { animate: (k, o) => calls.push({ k, o }) };
  setEnv({ level: 'off' });
  swapIn(el);
  setEnv({ reduced: true });
  swapIn(el);
  assert.equal(calls.length, 0);
  setEnv({ level: 'lite' });
  swapIn(el);
  setEnv();
  assert.equal(swapIn(el), el);
  assert.equal(calls.length, 2);
  for (const c of calls) assert.deepEqual(Object.keys(Object.assign({}, ...c.k)), ['opacity']);
});

test('settle：只把播放中、會結束的進場動畫跳到最後；分頁滑入、暫停中（等捲到）、無限循環、沒有效果的不動', () => {
  const anim = (over) => {
    const a = { playState: 'running', animationName: 'rise', effect: { getComputedTiming: () => ({ endTime: 500 }) }, done: false, finish() { a.done = true; }, ...over };
    return a;
  };
  const list = [
    anim(),
    anim({ animationName: 'tc-flip' }),
    anim({ animationName: 'view-in' }),
    anim({ playState: 'paused' }),
    anim({ effect: { getComputedTiming: () => ({ endTime: Infinity }) } }),
    anim({ effect: null }),
  ];
  settle({ getAnimations: () => list });
  assert.deepEqual(list.map((a) => a.done), [true, true, false, false, false, false]);
  settle(null);
  settle({});
});
