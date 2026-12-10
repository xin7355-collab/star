// 樂透「星落」（全畫面）：這種彩券的每個號碼都是夜空裡的一顆星。按住道符（或搖手機）蓄力，放開就引星：
// 道符飛到半空，一道光打中一顆星，那顆星亮一下、化成流星落進下面的托盤；威力彩第二區最後落。全部落完由小到大排好，道符燒盡。
// 號碼不是蓄力蓄出來的：引星那一刻才由 windfall.js 的 luckyNumbers（手機的加密亂數＋命盤加權）決定，按多久、搖多用力都一樣。
// 星空、托盤、道符的位置和流星的軌跡都在 core/star-fall.js 算好（單元測試量過星不重疊、不超出、流星每格走不超過 30px），
// 這裡只交給 WAAPI 播，只動 transform／opacity。星和球都是 DOM：號碼要清楚、讀螢幕軟體讀得到、版面稽核量得到對比。
// 動畫強度不是「完整」或系統要求減少動態時根本不會進來（頁面上直接抽）。用到才載入（樣式表也是）。

import { h, s, fill } from './dom.js';
import { createShakeDetector } from '../core/shake.js';
import { stageLayout, meteorPath, beamTo, shuffle, prng, hash01 } from '../core/star-fall.js';
import { loadStyle } from './lazy-style.js';
import { openLayer } from './ritual-layer.js';

const MIN_CHARGE_MS = 700; // 按一下就放開：至少蓄力這麼久才引星
const KEY_CHARGE_MS = 1000; // 用鍵盤按：自動蓄力多久再引星
const RISE_MS = 420; // 道符飛到半空
const FIRST_MS = 460; // 放開到第一道光（道符先飛上去）
const NEXT_MS = 560; // 下一道光的間隔（上一顆還在落）
const BEAM_MS = 420; // 一道光：射出去、打中、淡掉
const HIT_MS = 160; // 光射到星的那一刻：星開始亮、流星出發
const FLARE_MS = 420; // 星在天上亮一下就不見（化成流星了）
const SORT_MS = 440;
const BURN_MS = 560; // 道符燒盡
const POLL_MS = 100;
const BEAM_W = 100; // 光的元素寬度：長度用 scaleX 拉（只動 transform）
const TRAIL_W = 72; // 拖尾的元素寬度（頭在球心，往後拖）
const TRAIL_H = 12;
const GLOW = 18; // 剛亮起來的流星有多大（px）：和星的光暈差不多

// 提示的每一句（量最長那句留高度用，見 reserve）。拒絕權限那句用 iPhone 詢問視窗上的名稱「動作與方向」，使用者才對得起來；
// 拒絕過的 iPhone 要把 App 整個關掉重開才會再問
const HINT = Object.freeze({
  granted: '心裡想著想要的事，搖一搖手機；或按住道符蓄力，放開就引星落下。',
  denied: '沒有「動作與方向」權限：按住道符蓄力，放開就引星落下。想用搖的，把 App 從多工畫面滑掉再打開，選「允許」。',
  pending: '按住道符蓄力，放開就引星落下。',
  motion: '搖……停下來就引星落下。',
  hold: '蓄力中……放開就引星落下。',
  key: '蓄力中……',
  drawing: '星落中……',
  done: '星都落下來了。想再來一次，按「再來一組」。',
});
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (item) => `${item.alt ? 'a' : 'm'}${item.n}`;

/** 打開星落前先載好樣式表（css/lotto-ritual.css）：網址跟著這支程式的版本走，載不到就 reject */
export function lottoRitualReady() {
  return loadStyle(new URL('../../css/lotto-ritual.css', import.meta.url));
}

/**
 * 先量好 el 換成 texts 裡最長那句時有多高，把這個高度留著：字出現、換句時星空不會上下跳；
 * 窄畫面上結果折成兩行也算進去，不會被下面的按鈕蓋到。用一個看不到、讀螢幕軟體不讀的分身量
 * （直接改本人的字再改回來，有些讀螢幕軟體會把同一句再唸一次）。
 */
function reserve(el, texts) {
  const ruler = el.cloneNode(false);
  ruler.removeAttribute('aria-live');
  ruler.setAttribute('aria-hidden', 'true');
  ruler.style.visibility = 'hidden';
  ruler.style.minHeight = '0px';
  el.after(ruler);
  let most = 0;
  for (const t of texts) {
    ruler.textContent = t;
    most = Math.max(most, ruler.offsetHeight);
  }
  ruler.remove();
  el.style.minHeight = `${most}px`;
}

/** 只用在星被打中的順序怎麼演（不是開出哪些號碼）：每次打開都不一樣 */
function freshSeed() {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0];
}

/** 道符：黃色符紙、硃砂寫的「敕令」和符文。純裝飾（按鈕有自己的名稱），字是實色的紙底，量得到對比 */
function talismanArt() {
  return h('span', { class: 'lr-fu-paper', 'aria-hidden': 'true' },
    h('span', { class: 'lr-fu-word', text: '敕' }),
    h('span', { class: 'lr-fu-word', text: '令' }),
    s('svg', { class: 'lr-fu-rune', viewBox: '0 0 24 44', preserveAspectRatio: 'xMidYMin meet' },
      s('circle', { cx: 12, cy: 5, r: 3.5 }),
      s('path', { d: 'M12 9v5M4 14h16M12 14c-8 4 8 7 0 11s8 7 0 11v6M6 21l3 3M18 21l-3 3M7 33l2 2M17 33l-2 2' })));
}

/**
 * @param {{game:{name:string, pick:number, max:number, second?:number}, motion:Promise<string>,
 *   pick:()=>{main:number[], second:number|null}, onResult:(r:object)=>void, opener?:HTMLElement|null, onClose?:()=>void}} o
 *   pick：引星那一刻才呼叫，回傳這一組號碼；onResult：開出一組就呼叫（頁面上的號碼跟著換，關掉也留著）
 */
export function openLottoRitual({ game, motion, pick, onResult, opener = null, onClose = () => {} }) {
  let state = 'ready'; // ready → charging → drawing → done →（再來一組）ready
  let source = 'hold';
  let perm = 'pending';
  let closed = false;
  let current = null;
  let order = [];
  let landedCount = 0;
  let started = 0; // 這一輪已經打出幾道光
  let holding = false;
  let holdAt = 0;
  const fallen = []; // 托盤上的球：{el, item, slot, landed}
  const timers = new Set();
  // 這一層用 WAAPI 播、還沒播完的動畫：跳過時一次取消（星的閃爍、道符的浮動是 CSS 動畫，不在這裡）
  const running = new Set();
  const det = createShakeDetector();
  const rand = prng(freshSeed());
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
  const play = (el, keyframes, options) => {
    const a = el.animate(keyframes, options);
    running.add(a);
    const off = () => running.delete(a);
    a.finished.then(off, off);
    return a;
  };
  const total = game.pick + (game.second ? 1 : 0);

  const title = h('h2', { class: 'lr-title', id: 'lr-title' }, '星落選號', h('span', { class: 'lr-game', text: game.name }));
  const closeBtn = h('button', { type: 'button', class: 'link lr-close', 'aria-label': '關閉，回到幸運號碼', text: '✕', onclick: () => finish() });
  const hint = h('p', { class: 'lr-hint', 'aria-live': 'polite' });
  // 每個號碼一顆星（第一區 1～max，威力彩再加第二區 1～8）；位置在 layout() 照畫面算。閃爍的快慢、起點每顆不一樣（固定的雜湊）
  const stars = new Map();
  const starEl = (n, alt) => h('span', {
    class: `lr-star${alt ? ' alt' : ''}`,
    style: { '--tw': `${(2.4 + 2.8 * hash01(n, alt ? 9 : 7)).toFixed(2)}s`, '--td': `${(-4 * hash01(n, alt ? 10 : 8)).toFixed(2)}s` },
  }, h('i', { class: 'lr-dot' }), h('b', { class: 'lr-num', text: pad(n) }));
  for (let n = 1; n <= game.max; n += 1) stars.set(keyOf({ n, alt: false }), starEl(n, false));
  for (let n = 1; n <= (game.second || 0); n += 1) stars.set(keyOf({ n, alt: true }), starEl(n, true));
  const bandCap = game.second ? h('span', { class: 'lr-band', text: '第二區' }) : null;
  const sky = h('div', { class: 'lr-sky', 'aria-hidden': 'true' }, [...stars.values()], bandCap);
  const sockets = h('div', { class: 'lr-sockets', 'aria-hidden': 'true' });
  const fx = h('div', { class: 'lr-fx', 'aria-hidden': 'true' });
  const glow = h('span', { class: 'lr-fu-glow', 'aria-hidden': 'true' });
  const fu = h('button', { type: 'button', class: 'lr-fu', 'aria-label': '道符：按住蓄力，放開就引星落下' }, glow, talismanArt());
  const tray = h('div', { class: 'lr-tray', role: 'img', 'aria-label': '還沒有星落下' });
  // 疊的順序：星空、托盤的格子 < 道符 < 光和拖尾 < 落下來的球（流星從道符前面經過）
  const stage = h('div', { class: 'lr-stage' }, sky, sockets, fu, fx, tray);
  const result = h('p', { class: 'lr-result', 'aria-live': 'polite' });
  const skipBtn = h('button', { type: 'button', class: 'btn ghost', text: '跳過動畫', hidden: true, onclick: () => skip() });
  const againBtn = h('button', { type: 'button', class: 'btn', text: '再來一組', hidden: true, onclick: () => again() });
  const doneBtn = h('button', { type: 'button', class: 'btn primary', text: '完成', hidden: true, onclick: () => finish() });
  const backBtn = h('button', { type: 'button', class: 'btn ghost', text: '回到幸運號碼', onclick: () => finish() });
  const topBar = h('div', { class: 'lr-top' }, title, closeBtn);
  const actions = h('div', { class: 'lr-actions' }, skipBtn, againBtn, doneBtn, backBtn);
  const overlay = h('div', { class: 'lr', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lr-title' }, topBar, hint, stage, result, actions);

  // ── 版面：量到可用的寬高才算得出星空多大；畫面轉向時重排（星落中先不動，落完再排）
  let L = null;
  let needLayout = false;
  const pos = new Map(); // 每顆星的亮點中心（舞台座標）

  function layout() {
    // 可用高度＝整層的高度扣掉上下留白、標題、提示、結果、按鈕和間距（整層的 scrollHeight 不能用：內容比畫面矮時它就等於畫面高）。
    // 提示、結果先照最長的那句留好高度（威力彩的結果在 320 寬會折成兩行）
    reserve(hint, [...Object.values(HINT), `星落中：第 ${total}／${total} 顆`]);
    const longest = `${game.name}：${Array(game.pick).fill('00').join('、')}${game.second ? '，第二區 00' : ''}`;
    reserve(result, [longest]);
    const css = getComputedStyle(overlay);
    const others = [topBar, hint, result, actions].reduce((sum, el) => sum + el.offsetHeight, 0);
    const room = overlay.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - (parseFloat(css.rowGap) || 0) * 4 - others;
    L = stageLayout({ width: stage.clientWidth, height: room, count: game.max, pick: game.pick, second: game.second || 0 });
    stage.style.height = `${L.height}px`;
    stage.style.setProperty('--lr-b', `${L.tray.ball}px`);
    for (const p of L.sky.stars) {
      const k = keyOf(p);
      pos.set(k, p);
      Object.assign(stars.get(k).style, { left: `${p.x}px`, top: `${p.y}px` });
    }
    if (bandCap) bandCap.style.top = `${L.sky.band.capY}px`;
    const T = L.talisman;
    Object.assign(fu.style, { left: `${T.btn.left}px`, top: `${T.btn.top}px`, width: `${T.btn.w}px`, height: `${T.btn.h}px` });
    fu.style.setProperty('--fu-w', `${T.w}px`);
    fu.style.setProperty('--fu-h', `${T.h}px`);
    const { slots, ball, y, sepX } = L.tray;
    fill(sockets, slots.map((p) => h('span', { class: `lr-socket${p.alt ? ' alt' : ''}`, style: { left: `${p.x - ball / 2}px`, top: `${y - ball / 2}px` } })));
    if (sepX !== null) sockets.append(h('span', { class: 'lr-sep', text: '＋', style: { left: `${sepX - 8}px`, top: `${y - 10}px` } }));
    for (const it of fallen) placeBall(it.el, it.slot);
  }

  // ── 文字
  function paintHint() {
    if (state === 'charging') hint.textContent = HINT[source];
    else if (state === 'drawing') hint.textContent = started ? `星落中：第 ${started}／${total} 顆` : HINT.drawing;
    else if (state === 'done') hint.textContent = HINT.done;
    else hint.textContent = HINT[perm] || HINT.pending;
  }
  function trayLabel() {
    const down = fallen.filter((x) => x.landed);
    const main = down.filter((x) => !x.item.alt).map((x) => pad(x.item.n));
    const alt = down.find((x) => x.item.alt);
    tray.setAttribute('aria-label', down.length ? `已落下：${main.join('、')}${alt ? `，第二區 ${pad(alt.item.n)}` : ''}` : '還沒有星落下');
  }

  // ── 蓄力 → 引星
  function startCharge(from) {
    if (state !== 'ready' || closed) return;
    state = 'charging';
    source = from;
    fu.classList.add('charging', 'lit');
    backBtn.hidden = true;
    paintHint();
  }
  function startDraw() {
    if (state !== 'charging' || closed) return;
    state = 'drawing';
    fu.classList.remove('charging');
    det.reset();
    current = pick();
    onResult(current);
    // 落下的順序只是演出來的（最後由小到大排好）；第二區最後落
    order = shuffle(current.main, rand).map((n) => ({ n, alt: false }));
    if (current.second) order.push({ n: current.second, alt: true });
    landedCount = 0;
    started = 0;
    skipBtn.hidden = false;
    paintHint();
    play(fu, [{ transform: 'translateY(0px) scale(1)' }, { transform: `translateY(${-L.talisman.lift}px) scale(1.05)` }], { duration: RISE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' });
    let k = 0;
    const next = () => {
      if (state !== 'drawing') return;
      const item = order[k];
      const slot = item.alt ? L.tray.slots.length - 1 : k;
      k += 1;
      started = k;
      paintHint();
      strike(item, slot);
      if (k < order.length) later(next, NEXT_MS);
    };
    later(next, FIRST_MS);
  }
  /** 一道光從道符頂端射向那顆星（只轉角度、用 scaleX 拉長），射到的那一刻星亮起來、流星出發 */
  function strike(item, slot) {
    const p = pos.get(keyOf(item));
    const { tip } = L.talisman;
    const b = beamTo(tip, p);
    const rot = `rotate(${b.angle}deg)`;
    const k = Math.round((b.length / BEAM_W) * 1000) / 1000;
    const beam = h('span', { class: 'lr-beam', style: { left: `${tip.x}px`, top: `${tip.y - 1.5}px`, width: `${BEAM_W}px` } });
    fx.append(beam);
    play(beam, [
      { transform: `${rot} scaleX(0)`, opacity: 0 },
      { transform: `${rot} scaleX(${k})`, opacity: 1, offset: HIT_MS / BEAM_MS },
      { transform: `${rot} scaleX(${k})`, opacity: 0 },
    ], { duration: BEAM_MS, easing: 'ease-out' }).finished.then(() => beam.remove(), () => {
      // 跳過動畫或關掉：光已經和整個特效層一起清掉
    });
    play(glow, [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: BEAM_MS, easing: 'ease-out' });
    later(() => hit(item, slot, p), HIT_MS);
  }
  function placeBall(el, slot) {
    const { ball, y, slots } = L.tray;
    el.style.left = `${slots[slot].x - ball / 2}px`;
    el.style.top = `${y - ball / 2}px`;
  }
  function ballEl(item) {
    return h('span', { class: `lr-ball${item.alt ? ' alt' : ''}`, text: pad(item.n) });
  }
  function hit(item, slot, p) {
    if (state !== 'drawing') return;
    // 號碼這時已經在流星上（剛亮起來的流星就在星的位置）：星的號碼字馬上收起來，不然同一個號碼會疊成兩個；
    // 只剩亮點亮一下就收起來（visibility: hidden，版面稽核不會量到半透明的字）
    const star = stars.get(keyOf(item));
    star.classList.add('hit');
    const flare = play(star.querySelector('.lr-dot'), [
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(3)', opacity: 1, offset: 0.3 },
      { transform: 'scale(0.5)', opacity: 0 },
    ], { duration: FLARE_MS, easing: 'ease-out', fill: 'forwards' });
    flare.finished.then(() => {
      star.classList.add('taken');
      flare.cancel();
    }, () => {
      // 跳過動畫：skip() 直接把打中的星都收起來；關掉：整層移除
    });
    // 流星：球放在托盤那一格，關鍵影格從星的位置開始；拖尾在特效層（球的下面），頭跟著球心
    const to = { x: L.tray.slots[slot].x, y: L.tray.y };
    const path = meteorPath({ from: p, to, fromScale: GLOW / L.tray.ball });
    const el = ballEl(item);
    placeBall(el, slot);
    const trail = h('span', { class: `lr-trail${item.alt ? ' alt' : ''}`, style: { left: `${to.x - TRAIL_W}px`, top: `${to.y - TRAIL_H / 2}px`, width: `${TRAIL_W}px`, height: `${TRAIL_H}px` } });
    fx.append(trail);
    tray.append(el);
    const it = { el, item, slot, landed: false };
    fallen.push(it);
    play(trail, path.trail, { duration: path.duration, easing: 'linear', fill: 'both' }).finished.then(() => trail.remove(), () => {
      // 跳過動畫或關掉：拖尾已經和整個特效層一起清掉
    });
    play(el, path.keyframes, { duration: path.duration, easing: 'linear', fill: 'backwards' }).finished.then(() => landed(it), () => {
      // 跳過動畫或關掉：動畫被取消，球已經直接放好或整層要關了，不用再做什麼
    });
  }
  function landed(it) {
    if (state !== 'drawing') return;
    it.landed = true;
    landedCount += 1;
    trayLabel();
    if (landedCount === order.length) later(sortTray, 220);
  }
  /** 全部落完：主號由小到大排好（球從原本那格抬起來、換到新的那格；用 FLIP，只動 transform），同時道符燒盡 */
  function sortTray() {
    if (state !== 'drawing') return;
    const mains = fallen.filter((x) => !x.item.alt).sort((a, b) => a.item.n - b.item.n);
    mains.forEach((x, i) => {
      const dx = L.tray.slots[x.slot].x - L.tray.slots[i].x;
      x.slot = i;
      placeBall(x.el, i);
      if (dx) play(x.el, [{ transform: `translate(${dx}px, 0px)` }, { transform: `translate(${dx / 2}px, -12px)` }, { transform: 'translate(0px, 0px)' }], { duration: SORT_MS, easing: 'ease-in-out' });
    });
    fallen.sort((a, b) => a.slot - b.slot || Number(a.item.alt) - Number(b.item.alt));
    fill(tray, fallen.map((x) => x.el));
    const { lift } = L.talisman;
    play(fu, [
      { transform: `translateY(${-lift}px) scale(1.05)`, opacity: 1 },
      { transform: `translateY(${-lift - 16}px) scale(0.85)`, opacity: 0 },
    ], { duration: BURN_MS, easing: 'ease-in', fill: 'forwards' });
    later(done, Math.max(SORT_MS, BURN_MS) + 40);
  }
  /** 道符用完了：藏起來（按不到、Tab 也不會停在上面），回到原位等下一次 */
  function spend() {
    fu.hidden = true;
    fu.classList.remove('charging', 'lit');
    fu.getAnimations().forEach((a) => a.cancel());
  }
  function done() {
    state = 'done';
    clearTimers();
    spend();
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
  }
  /** 跳過動畫：還沒落下的星直接收起來，全部照大小放進托盤 */
  function skip() {
    if (state !== 'drawing') return;
    clearTimers();
    [...running].forEach((a) => a.cancel());
    fill(fx);
    for (const item of order) stars.get(keyOf(item)).classList.add('taken');
    fallen.length = 0;
    const mains = order.filter((x) => !x.alt).sort((a, b) => a.n - b.n);
    mains.forEach((item, i) => fallen.push({ el: ballEl(item), item, slot: i, landed: true }));
    const alt = order.find((x) => x.alt);
    if (alt) fallen.push({ el: ballEl(alt), item: alt, slot: L.tray.slots.length - 1, landed: true });
    fallen.forEach((x) => placeBall(x.el, x.slot));
    fill(tray, fallen.map((x) => x.el));
    landedCount = order.length;
    done();
  }
  /** 再來一組：托盤上的球淡出，落下來的星回到天上，道符重新出現 */
  function again() {
    if (state !== 'done') return;
    state = 'ready';
    for (const x of fallen) {
      const el = x.el;
      play(el, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.6)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.then(
        () => el.remove(),
        () => {
          // 淡出到一半就關掉整層：整層都會移除，不用另外處理
        },
      );
    }
    fallen.length = 0;
    current = null;
    trayLabel();
    result.textContent = '';
    for (const el of stars.values()) {
      if (!el.classList.contains('taken')) continue;
      el.classList.remove('taken', 'hit');
      play(el, [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 360, easing: 'ease-out' });
    }
    fu.hidden = false;
    play(fu, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'translateY(0px)' }], { duration: 320, easing: 'ease-out' });
    againBtn.hidden = true;
    doneBtn.hidden = true;
    backBtn.hidden = false;
    det.reset();
    paintHint();
    fu.focus();
  }

  // ── 按住道符：按下開始蓄力，放開引星（太快放開也至少蓄力 MIN_CHARGE_MS）；鍵盤按 Enter／空白鍵自動蓄力一下
  fu.addEventListener('pointerdown', (e) => {
    if (state !== 'ready') return;
    holding = true;
    holdAt = performance.now();
    if (fu.setPointerCapture) {
      try {
        fu.setPointerCapture(e.pointerId);
      } catch {
        // 有些瀏覽器在指標已經離開時不給抓：放開時一樣會收到 pointerup，照常引星
      }
    }
    startCharge('hold');
  });
  const release = () => {
    if (!holding) return;
    holding = false;
    if (state !== 'charging' || source !== 'hold') return;
    later(startDraw, Math.max(0, MIN_CHARGE_MS - (performance.now() - holdAt)));
  };
  fu.addEventListener('pointerup', release);
  fu.addEventListener('pointercancel', release);
  fu.addEventListener('lostpointercapture', release);
  // 長按時不要跳出選單（Android／桌機的右鍵選單）
  fu.addEventListener('contextmenu', (e) => e.preventDefault());
  fu.addEventListener('click', (e) => {
    if (e.detail !== 0 || state !== 'ready') return;
    startCharge('key');
    later(startDraw, KEY_CHARGE_MS);
  });

  // ── 搖手機：搖幾下算開始蓄力、停下來就引星（core/shake.js）
  const onMotion = (e) => {
    const ev = det.push({ linear: e.acceleration, withGravity: e.accelerationIncludingGravity }, performance.now());
    if (ev === 'start') {
      if (state === 'ready') startCharge('motion');
      else det.reset();
    } else if (ev === 'spill' && state === 'charging' && source === 'motion') {
      startDraw();
    }
  };
  // 手機停送資料時，也要判斷「停下來了」
  const poller = setInterval(() => {
    if (state === 'charging' && source === 'motion' && det.poll(performance.now()) === 'spill') startDraw();
  }, POLL_MS);
  motion.then((st) => {
    perm = st;
    if (closed) return;
    if (st === 'granted') window.addEventListener('devicemotion', onMotion);
    if (state === 'ready') paintHint();
  });

  const onResize = () => {
    if (state === 'drawing' || state === 'charging') needLayout = true;
    else layout();
  };

  // ── 開、關
  function finish() {
    if (closed) return;
    closed = true;
    clearTimers();
    clearInterval(poller);
    window.removeEventListener('devicemotion', onMotion);
    window.removeEventListener('resize', onResize);
    layer.close(opener);
    onClose();
  }

  const layer = openLayer(overlay, { onEscape: () => finish() });
  window.addEventListener('resize', onResize);
  paintHint();
  layout();
  fu.focus();
  return { close: () => finish() };
}
