// 樂透搖獎機（全畫面）：透明球箱裡裝著這種彩券全部的號碼球。按住球箱（或搖手機）攪拌，風從箱底把球吹得滿箱飛；
// 放開（停下來）就開獎：開出的球一顆一顆被吸到箱頂的出口，沿右邊的軌道滾下來排進托盤，全部開完再由小到大排好。
// 號碼不是搖出來的：開獎那一刻才由 windfall.js 的 luckyNumbers（手機的加密亂數＋命盤加權）決定，攪拌多久、多用力都一樣。
// 球箱裡的球畫在 canvas 上（四、五十顆一起動，用 DOM 要四、五十個圖層）；物理在 core/ball-drum.js（單元測試量過不穿牆、不重疊、會停）。
// 開出來的球改用 DOM：托盤上的號碼要清楚、讀螢幕軟體讀得到；沿軌道滾的關鍵影格也在 core/ball-drum.js 算好，交給 WAAPI。
// 動畫強度不是「完整」或系統要求減少動態時根本不會進來（頁面上直接抽）。用到才載入（樣式表也是）。

import { h, s, fill } from './dom.js';
import { createShakeDetector } from '../core/shake.js';
import { createDrum, step, restless, exitPoint, lift, liftAt, restore, shuffle, machineLayout, railPath } from '../core/ball-drum.js';
import { loadStyle } from './lazy-style.js';
import { openLayer } from './ritual-layer.js';

const MIN_MIX_MS = 700; // 按一下就放開：至少攪拌這麼久才開獎
const KEY_MIX_MS = 1000; // 用鍵盤按：自動攪拌多久再開獎
const FIRST_MS = 260; // 停止攪拌到第一顆球被吸走
const LIFT_MS = 340; // 一顆球從箱子裡被吸到出口
const NEXT_MS = 720; // 下一顆開始被吸的間隔（上一顆還在軌道上滾）
const SORT_MS = 440;
const SETTLE_SPEED = 6; // 箱子裡最快的球比這慢（px/s），就停止重畫（省電）
const POLL_MS = 100;
const PUSH_GAIN = 110; // 手機搖動的加速度（m/s²）換成箱子裡的推力（px/s²）
const MAX_PUSH = 2600;
const LIFT_SCALE = 1.12; // liftAt 到出口時的放大倍數

const pad = (n) => String(n).padStart(2, '0');
const clampAbs = (v, m) => Math.max(-m, Math.min(m, v));

/** 打開搖獎機前先載好樣式表（css/lotto-ritual.css）：網址跟著這支程式的版本走，載不到就 reject */
export function lottoRitualReady() {
  return loadStyle(new URL('../../css/lotto-ritual.css', import.meta.url));
}

/** 只用在球怎麼滾（不是開出哪些號碼）：每次打開都不一樣 */
function freshSeed() {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0];
}

/**
 * @param {{game:{name:string, pick:number, max:number, second?:number}, motion:Promise<string>,
 *   pick:()=>{main:number[], second:number|null}, onResult:(r:object)=>void, opener?:HTMLElement|null, onClose?:()=>void}} o
 *   pick：開獎那一刻才呼叫，回傳這一組號碼；onResult：開出一組就呼叫（頁面上的號碼跟著換，關掉也留著）
 */
export function openLottoRitual({ game, motion, pick, onResult, opener = null, onClose = () => {} }) {
  let state = 'ready'; // ready → mixing → drawing → done →（再搖一組）ready
  let source = 'hold';
  let perm = 'pending';
  let closed = false;
  let current = null;
  let order = [];
  let landedCount = 0;
  let started = 0; // 這一輪已經開始被吸出來的球
  let holding = false;
  let holdAt = 0;
  let push = { x: 0, y: 0 };
  let pushAt = -1e9;
  const lifting = [];
  const rolled = []; // 托盤上的球：{el, item}
  const timers = new Set();
  const det = createShakeDetector();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!closed) fn();
    }, ms);
    timers.add(id);
  };
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers.clear();
  };
  const balls = Array.from({ length: game.max }, (_, i) => ({ n: i + 1, alt: false }));
  if (game.second) for (let i = 1; i <= game.second; i += 1) balls.push({ n: i, alt: true });
  const total = game.pick + (game.second ? 1 : 0);

  const title = h('h2', { class: 'lr-title', id: 'lr-title' }, '搖號碼', h('span', { class: 'lr-game', text: game.name }));
  const closeBtn = h('button', { type: 'button', class: 'link lr-close', 'aria-label': '關閉，回到幸運號碼', text: '✕', onclick: () => finish() });
  const hint = h('p', { class: 'lr-hint', 'aria-live': 'polite' });
  const canvas = h('canvas', { class: 'lr-canvas', 'aria-hidden': 'true' });
  const air = h('span', { class: 'lr-air', 'aria-hidden': 'true' });
  const drumBtn = h('button', { type: 'button', class: 'lr-drum', 'aria-label': '球箱：按住攪拌，放開就開獎' }, air, canvas, h('span', { class: 'lr-glass', 'aria-hidden': 'true' }), h('span', { class: 'lr-hole', 'aria-hidden': 'true' }));
  const tube = s('path', { class: 'lr-tube' });
  const tubeHi = s('path', { class: 'lr-tube-hi' });
  const rail = s('svg', { class: 'lr-rail', 'aria-hidden': 'true' }, tube, tubeHi);
  const stand = h('span', { class: 'lr-stand', 'aria-hidden': 'true' });
  const sockets = h('div', { class: 'lr-sockets', 'aria-hidden': 'true' });
  const tray = h('div', { class: 'lr-tray', role: 'img', 'aria-label': '還沒開獎' });
  const machine = h('div', { class: 'lr-machine' }, rail, stand, sockets, drumBtn, tray);
  const result = h('p', { class: 'lr-result', 'aria-live': 'polite' });
  const skipBtn = h('button', { type: 'button', class: 'btn ghost', text: '跳過動畫', hidden: true, onclick: () => skip() });
  const againBtn = h('button', { type: 'button', class: 'btn', text: '再搖一組', hidden: true, onclick: () => again() });
  const doneBtn = h('button', { type: 'button', class: 'btn primary', text: '完成', hidden: true, onclick: () => finish() });
  const backBtn = h('button', { type: 'button', class: 'btn ghost', text: '回到幸運號碼', onclick: () => finish() });
  const topBar = h('div', { class: 'lr-top' }, title, closeBtn);
  const actions = h('div', { class: 'lr-actions' }, skipBtn, againBtn, doneBtn, backBtn);
  const overlay = h('div', { class: 'lr', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lr-title' }, topBar, hint, machine, result, actions);

  // ── 版面與球箱：量到可用的寬高才算得出球箱多大；畫面轉向時重排（開獎中先不動，開完再排）
  let L = null;
  let drum = null;
  let ctx2d = null;
  let dpr = 1;
  let sprites = new Map();
  let needLayout = false;

  function layout() {
    // 可用高度＝整層的高度扣掉上下留白、標題、提示、結果、按鈕和間距（整層的 scrollHeight 不能用：內容比畫面矮時它就等於畫面高）
    const css = getComputedStyle(overlay);
    const others = [topBar, hint, result, actions].reduce((sum, el) => sum + el.offsetHeight, 0);
    const room = overlay.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - (parseFloat(css.rowGap) || 0) * 4 - others;
    L = machineLayout({ width: machine.clientWidth, height: room, main: game.pick, second: game.second ? 1 : 0 });
    machine.style.height = `${L.height}px`;
    machine.style.setProperty('--lr-b', `${L.ball}px`);
    Object.assign(drumBtn.style, { left: `${L.C.x - L.D / 2}px`, top: `${L.C.y - L.D / 2}px`, width: `${L.D}px`, height: `${L.D}px` });
    const standTop = L.C.y + L.D / 2 - 8;
    // 底座接到托盤軌道的上緣為止（軌道從底座前面經過）
    Object.assign(stand.style, { left: `${L.C.x - L.D * 0.2}px`, top: `${standTop}px`, width: `${L.D * 0.4}px`, height: `${L.trayY - L.ball / 2 - 4 - standTop}px` });
    rail.setAttribute('viewBox', `0 0 ${L.width} ${L.height}`);
    const q = L.corner;
    const d = `M ${L.C.x} ${L.C.y - L.D / 2 + 6} V ${L.C.y - L.ry} A ${L.rx} ${L.ry} 0 0 1 ${L.railX} ${L.C.y} V ${L.trayY - q} A ${q} ${q} 0 0 1 ${L.railX - q} ${L.trayY} H ${L.ball / 2 + 2}`;
    tube.setAttribute('d', d);
    tube.setAttribute('stroke-width', String(L.ball + 8));
    tubeHi.setAttribute('d', d);
    tubeHi.setAttribute('transform', `translate(${-L.ball * 0.22} ${-L.ball * 0.22})`);
    fill(sockets, L.slots.map((p) => h('span', { class: `lr-socket${p.alt ? ' alt' : ''}`, style: { left: `${p.x - L.ball / 2}px`, top: `${L.trayY - L.ball / 2}px` } })));
    if (L.sepX !== null) sockets.append(h('span', { class: 'lr-sep', text: '＋', style: { left: `${L.sepX - 8}px`, top: `${L.trayY - 10}px` } }));
    dpr = Math.min(3, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(L.D * dpr);
    canvas.height = Math.round(L.D * dpr);
    ctx2d = canvas.getContext('2d');
    const out = drum ? drum.balls.filter((b) => b.out) : [];
    drum = createDrum({ R: L.R, balls, seed: freshSeed(), at: drum ? 'bottom' : 'top' });
    for (const b of out) lift(drum, b.n, b.alt);
    makeSprites();
    for (const it of rolled) placeBall(it.el, it.slot);
    draw(performance.now());
    wake();
  }

  /** 每顆球先畫成一張小圖（漸層＋號碼），每一格只要貼圖，不用每格重畫字 */
  function makeSprites() {
    const css = getComputedStyle(overlay);
    const v = (name) => css.getPropertyValue(name).trim();
    const font = getComputedStyle(document.body).fontFamily;
    const r = drum.r;
    sprites = new Map();
    for (const b of balls) {
      const size = Math.ceil((2 * r + 2) * dpr);
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      const m = r + 1;
      const grad = g.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.1, m, m, r);
      grad.addColorStop(0, v('--ball-hi'));
      grad.addColorStop(0.55, v(b.alt ? '--ball-alt' : '--ball'));
      grad.addColorStop(1, v(b.alt ? '--ball-alt-edge' : '--ball-edge'));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(m, m, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = v('--ball-text');
      g.font = `800 ${Math.max(7, Math.round(r * 1.02))}px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(pad(b.n), m, m + r * 0.08);
      sprites.set(`${b.alt ? 'a' : 'm'}${b.n}`, c);
    }
  }
  const spriteOf = (b) => sprites.get(`${b.alt ? 'a' : 'm'}${b.n}`);

  // ── 每一格：物理往前走、重畫；沒在攪拌、沒有球在出口、箱子裡也都停了，就不再要下一格
  let raf = 0;
  let lastT = 0;
  function frame(t) {
    raf = 0;
    if (closed || !drum) return;
    const dt = lastT ? (t - lastT) / 1000 : 1 / 60;
    lastT = t;
    const blow = state === 'mixing' ? 1 : state === 'drawing' ? 0.55 : 0;
    const shaking = t - pushAt < 120;
    step(drum, dt, { blow, push: shaking ? push : null });
    draw(t);
    if (blow > 0 || shaking || lifting.length || restless(drum) > SETTLE_SPEED) raf = requestAnimationFrame(frame);
    else lastT = 0;
  }
  function wake() {
    if (!raf && !closed) raf = requestAnimationFrame(frame);
  }
  function draw(t) {
    if (!ctx2d) return;
    const D = L.D;
    ctx2d.setTransform(dpr, 0, 0, dpr, (D / 2) * dpr, (D / 2) * dpr);
    ctx2d.clearRect(-D / 2, -D / 2, D, D);
    const r = drum.r + 1;
    for (const b of drum.balls) if (!b.out) ctx2d.drawImage(spriteOf(b), b.x - r, b.y - r, 2 * r, 2 * r);
    // 正被吸向出口的球畫在最上面（從其他球前面經過），越靠近出口越大一點
    for (let i = lifting.length - 1; i >= 0; i -= 1) {
      const it = lifting[i];
      const u = (t - it.t0) / LIFT_MS;
      const p = liftAt(it.from, exitPoint(drum), u);
      const k = r * p.scale;
      ctx2d.drawImage(spriteOf(it), p.x - k, p.y - k, 2 * k, 2 * k);
      if (u >= 1) {
        lifting.splice(i, 1);
        it.done();
      }
    }
  }

  // ── 文字
  function paintHint() {
    if (state === 'mixing') {
      hint.textContent = source === 'motion' ? '搖……停下來就開獎。' : source === 'hold' ? '攪拌中……放開就開獎。' : '攪拌中……';
      return;
    }
    if (state === 'drawing') {
      hint.textContent = started ? `開獎中：第 ${started}／${total} 顆` : '開獎中……';
      return;
    }
    if (state === 'done') {
      hint.textContent = '開好了。想再來一次，按「再搖一組」。';
      return;
    }
    hint.textContent = perm === 'granted'
      ? '心裡想著想要的事，搖一搖手機；或按住球箱攪拌，放開就開獎。'
      : perm === 'denied'
        // 用 iPhone 詢問視窗上的名稱「動作與方向」，使用者才對得起來；拒絕過的 iPhone 要整個關掉 App 重開才會再問
        ? '沒有「動作與方向」權限：按住球箱攪拌，放開就開獎。想用搖的，把 App 從多工畫面滑掉再打開，選「允許」。'
        : '按住球箱攪拌，放開就開獎。';
  }
  function trayLabel() {
    const main = rolled.filter((x) => !x.item.alt).map((x) => pad(x.item.n));
    const alt = rolled.find((x) => x.item.alt);
    tray.setAttribute('aria-label', rolled.length ? `已開出：${main.join('、')}${alt ? `，第二區 ${pad(alt.item.n)}` : ''}` : '還沒開獎');
  }

  // ── 攪拌 → 開獎
  function startMix(from) {
    if (state !== 'ready' || closed) return;
    state = 'mixing';
    source = from;
    drumBtn.classList.add('blowing');
    backBtn.hidden = true;
    paintHint();
    wake();
  }
  function startDraw() {
    if (state !== 'mixing' || closed) return;
    state = 'drawing';
    drumBtn.classList.remove('blowing');
    det.reset();
    current = pick();
    onResult(current);
    // 開出的順序只是演出來的（最後由小到大排好）；第二區最後開
    order = shuffle(current.main, drum.rand).map((n) => ({ n, alt: false }));
    if (current.second) order.push({ n: current.second, alt: true });
    landedCount = 0;
    started = 0;
    skipBtn.hidden = false;
    paintHint();
    let k = 0;
    const next = () => {
      if (state !== 'drawing') return;
      const item = order[k];
      const slot = item.alt ? L.slots.length - 1 : k;
      k += 1;
      started = k;
      const from = lift(drum, item.n, item.alt) || exitPoint(drum);
      lifting.push({ ...item, from, t0: performance.now(), done: () => rollOut(item, slot) });
      paintHint();
      wake();
      if (k < order.length) later(next, NEXT_MS);
    };
    later(next, FIRST_MS);
  }
  function placeBall(el, slot) {
    const p = L.slots[slot];
    el.style.left = `${p.x - L.ball / 2}px`;
    el.style.top = `${L.trayY - L.ball / 2}px`;
  }
  function ballEl(item) {
    return h('span', { class: `lr-ball${item.alt ? ' alt' : ''}`, text: pad(item.n) });
  }
  function rollOut(item, slot) {
    if (state !== 'drawing') return;
    const el = ballEl(item);
    placeBall(el, slot);
    tray.append(el);
    const it = { el, item, slot };
    rolled.push(it);
    const path = railPath(L, { slotX: L.slots[slot].x, fromY: L.C.y + exitPoint(drum).y, fromScale: (2 * drum.r * LIFT_SCALE) / L.ball });
    el.animate(path.keyframes, { duration: path.duration, easing: 'linear', fill: 'backwards' }).finished.then(
      () => landed(it),
      () => {
        // 跳過動畫或關掉：動畫被取消，球已經直接放好或整層要關了，不用再做什麼
      },
    );
  }
  function landed() {
    if (state !== 'drawing') return;
    landedCount += 1;
    trayLabel();
    paintHint();
    if (landedCount === order.length) later(sortTray, 260);
  }
  /** 全部開完：主號由小到大排好（球從原本那格抬起來、換到新的那格；用 FLIP，只動 transform） */
  function sortTray() {
    if (state !== 'drawing') return;
    const mains = rolled.filter((x) => !x.item.alt).sort((a, b) => a.item.n - b.item.n);
    mains.forEach((x, i) => {
      const dx = L.slots[x.slot].x - L.slots[i].x;
      x.slot = i;
      placeBall(x.el, i);
      if (dx) x.el.animate([{ transform: `translate(${dx}px, 0px)` }, { transform: `translate(${dx / 2}px, -12px)` }, { transform: 'translate(0px, 0px)' }], { duration: SORT_MS, easing: 'ease-in-out' });
    });
    rolled.sort((a, b) => a.slot - b.slot || Number(a.item.alt) - Number(b.item.alt));
    fill(tray, rolled.map((x) => x.el));
    later(done, SORT_MS);
  }
  function done() {
    state = 'done';
    clearTimers();
    lifting.length = 0;
    trayLabel();
    const main = current.main.map(pad).join('、');
    result.textContent = `${game.name}：${main}${current.second ? `，第二區 ${pad(current.second)}` : ''}`;
    skipBtn.hidden = true;
    againBtn.hidden = false;
    doneBtn.hidden = false;
    backBtn.hidden = true;
    paintHint();
    doneBtn.focus();
    if (needLayout) {
      needLayout = false;
      layout();
    }
    wake();
  }
  /** 跳過動畫：還沒開出的球直接拿出箱子，全部照大小放進托盤 */
  function skip() {
    if (state !== 'drawing') return;
    clearTimers();
    lifting.length = 0;
    for (const it of rolled) it.el.getAnimations().forEach((a) => a.cancel());
    for (const item of order) lift(drum, item.n, item.alt);
    rolled.length = 0;
    const mains = order.filter((x) => !x.alt).sort((a, b) => a.n - b.n);
    mains.forEach((item, i) => rolled.push({ el: ballEl(item), item, slot: i }));
    const alt = order.find((x) => x.alt);
    if (alt) rolled.push({ el: ballEl(alt), item: alt, slot: L.slots.length - 1 });
    rolled.forEach((x) => placeBall(x.el, x.slot));
    fill(tray, rolled.map((x) => x.el));
    landedCount = order.length;
    done();
  }
  /** 再搖一組：托盤上的球淡出，開出的球從出口落回箱子裡 */
  function again() {
    if (state !== 'done') return;
    state = 'ready';
    for (const x of rolled) {
      const el = x.el;
      el.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.6)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.then(
        () => el.remove(),
        () => {
          // 淡出到一半就關掉整層：整層都會移除，不用另外處理
        },
      );
    }
    rolled.length = 0;
    current = null;
    trayLabel();
    restore(drum);
    result.textContent = '';
    againBtn.hidden = true;
    doneBtn.hidden = true;
    backBtn.hidden = false;
    det.reset();
    paintHint();
    drumBtn.focus();
    wake();
  }

  // ── 按住球箱：按下開始攪拌，放開開獎（太快放開也至少攪拌 MIN_MIX_MS）；鍵盤按 Enter／空白鍵自動攪拌一下
  drumBtn.addEventListener('pointerdown', (e) => {
    if (state !== 'ready') return;
    holding = true;
    holdAt = performance.now();
    if (drumBtn.setPointerCapture) {
      try {
        drumBtn.setPointerCapture(e.pointerId);
      } catch {
        // 有些瀏覽器在指標已經離開時不給抓：放開時一樣會收到 pointerup，照常開獎
      }
    }
    startMix('hold');
  });
  const release = () => {
    if (!holding) return;
    holding = false;
    if (state !== 'mixing' || source !== 'hold') return;
    later(startDraw, Math.max(0, MIN_MIX_MS - (performance.now() - holdAt)));
  };
  drumBtn.addEventListener('pointerup', release);
  drumBtn.addEventListener('pointercancel', release);
  drumBtn.addEventListener('lostpointercapture', release);
  // 長按時不要跳出選單（Android／桌機的右鍵選單）
  drumBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  drumBtn.addEventListener('click', (e) => {
    if (e.detail !== 0 || state !== 'ready') return;
    startMix('key');
    later(startDraw, KEY_MIX_MS);
  });

  // ── 搖手機：搖的力道直接推箱子裡的球（手機往右甩，球被甩向左）；搖幾下算開始、停下來就開獎（core/shake.js）
  const onMotion = (e) => {
    const t = performance.now();
    const a = e.acceleration;
    if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) {
      push = { x: clampAbs(-a.x * PUSH_GAIN, MAX_PUSH), y: clampAbs(a.y * PUSH_GAIN, MAX_PUSH) };
      pushAt = t;
      wake();
    }
    const ev = det.push({ linear: e.acceleration, withGravity: e.accelerationIncludingGravity }, t);
    if (ev === 'start') {
      if (state === 'ready') startMix('motion');
      else det.reset();
    } else if (ev === 'spill' && state === 'mixing' && source === 'motion') {
      startDraw();
    }
  };
  // 手機停送資料時，也要判斷「停下來了」
  const poller = setInterval(() => {
    if (state === 'mixing' && source === 'motion' && det.poll(performance.now()) === 'spill') startDraw();
  }, POLL_MS);
  motion.then((st) => {
    perm = st;
    if (closed) return;
    if (st === 'granted') window.addEventListener('devicemotion', onMotion);
    if (state === 'ready') paintHint();
  });

  const onResize = () => {
    if (state === 'drawing' || state === 'mixing') needLayout = true;
    else layout();
  };

  // ── 開、關
  function finish() {
    if (closed) return;
    closed = true;
    clearTimers();
    clearInterval(poller);
    if (raf) cancelAnimationFrame(raf);
    window.removeEventListener('devicemotion', onMotion);
    window.removeEventListener('resize', onResize);
    layer.close(opener);
    onClose();
  }

  const layer = openLayer(overlay, { onEscape: () => finish() });
  window.addEventListener('resize', onResize);
  paintHint();
  layout();
  drumBtn.focus();
  return { close: () => finish() };
}
