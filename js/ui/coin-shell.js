// 擲銅錢的全畫面龜殼：搖手機（或點龜殼）→ 銅錢在殼裡搖 → 停下來就從殼口灑到桌上，翻幾圈落定。用到才載入。
// 結果不是搖出來的：每一次在灑出來的那一刻才由 iching-coins.js 的 tossCoins（加密亂數）決定，搖多久、多用力都一樣公平。
// 動畫只動 transform、opacity（交給 GPU）。翻面每格最多轉約 16 度：以前 1080 度擠在半秒內，一格轉 145 度，
// 看起來像倒轉、卡卡的（2026-12-08 實測）。動畫強度不是「完整」或系統要求減少動態時根本不會進來（解惑頁直接擲）。

import { h, s, fill } from './dom.js';
import { createShakeDetector } from '../core/shake.js';

const TAP_SHAKE_MS = 900; // 點龜殼：自動搖多久再灑
const SPILL_MS = 950; // 一枚銅錢從殼口飛出到落定
const STAGGER_MS = 90;
const COOLDOWN_MS = 1200; // 落定後先看結果，這段時間的搖晃不算下一次
const POLL_MS = 100;
const FLIP = { front: 720, back: 540 }; // 字面兩圈、背面一圈半：落定在對的那一面，每格約 12～16 度

/** 加密亂數 0～1（只用在落點的小偏移和歪斜角度，跟結果無關） */
function rand() {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0] / 2 ** 32;
}
const jitter = (n) => (rand() * 2 - 1) * n;

/** 龜殼：拱起來的背甲、中間的六角盾片和放射狀的分隔線、外圈緣盾；左下是殼口（銅錢從這裡出來） */
function shellArt() {
  const ring = 'M34 110 C36 60 70 40 110 40 C150 40 184 60 186 110';
  // 盾片分隔線：從中間六角形的頂點往外到外圈，外圈到殼邊再分幾格（緣盾）
  const spokes = [
    [110, 48, 110, 40], [128, 58, 152, 46], [128, 80, 176, 92], [110, 90, 110, 120], [92, 80, 44, 92], [92, 58, 68, 46],
    [39.4, 76.8, 28.4, 72.4], [56.8, 54.5, 48.5, 45.8], [81.2, 41.9, 76.8, 30.7], [180.6, 76.8, 191.6, 72.4], [163.2, 54.5, 171.5, 45.8], [138.8, 41.9, 143.2, 30.7],
  ];
  return s(
    'svg',
    { class: 'cs-art', viewBox: '0 0 220 150', 'aria-hidden': 'true', focusable: 'false' },
    s('ellipse', { class: 'cs-shadow', cx: 112, cy: 138, rx: 88, ry: 8 }),
    s('path', { class: 'cs-belly', d: 'M20 112 C58 132 162 132 200 112 L196 121 C160 140 60 140 24 121 Z' }),
    s('ellipse', { class: 'cs-mouth', cx: 32, cy: 114, rx: 13, ry: 7 }),
    s('path', { class: 'cs-dome', d: 'M20 112 C22 50 64 26 110 26 C156 26 198 50 200 112 C160 128 60 128 20 112 Z' }),
    s('path', { class: 'cs-scute', d: ring }),
    s('path', { class: 'cs-scute cs-plate', d: 'M110 48 L128 58 L128 80 L110 90 L92 80 L92 58 Z' }),
    spokes.map(([x1, y1, x2, y2]) => s('line', { class: 'cs-scute', x1, y1, x2, y2 })),
    s('path', { class: 'cs-gloss', d: 'M60 56 C74 42 92 36 110 35' }),
  );
}

/** 一枚銅錢：外層負責飛（位移、落定的歪斜），內層負責翻面；字面四個字依古錢「上下右左」讀作乾隆通寶 */
function coinEl() {
  const front = h('span', { class: 'cs-face front' }, ['乾', '隆', '通', '寶'].map((c, i) => h('b', { class: ['t', 'b', 'r', 'l'][i], text: c })));
  const back = h('span', { class: 'cs-face back' });
  const spin = h('span', { class: 'cs-spin' }, front, back);
  const fly = h('span', { class: 'cs-fly cs-hide' }, spin);
  const tag = h('small', { class: 'cs-tag cs-hide', text: '字' });
  return { el: h('span', { class: 'cs-coin' }, fly, tag), fly, spin, tag };
}

/**
 * @param {{
 *   motion: Promise<'granted'|'denied'|'none'>,
 *   progress: () => { next: number, filled: number },
 *   label: (i: number) => string,
 *   toss: () => { i: number, coins: boolean[], text: string },
 *   onCast: () => void,
 *   opener?: HTMLElement,
 *   castTarget?: HTMLElement,
 *   onClose?: () => void,
 * }} opts
 */
export function openCoinShell({ motion, progress, label, toss, onCast, opener = null, castTarget = null, onClose = () => {} }) {
  let state = 'ready'; // ready → shaking → spilling → landed →（再搖）shaking …
  let source = 'tap';
  let perm = 'pending';
  let closed = false;
  let coinsOut = false;
  let cooldownUntil = 0;
  let rattle = null;
  const timers = new Set();
  const det = createShakeDetector();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!closed) fn();
    }, ms);
    timers.add(id);
  };

  const count = h('span', { class: 'cs-count' });
  const title = h('h2', { class: 'cs-title', id: 'cs-title' }, '擲銅錢', count);
  const hint = h('p', { class: 'cs-hint', 'aria-live': 'polite' });
  const art = shellArt();
  const shell = h('button', { type: 'button', class: 'cs-shell', 'aria-label': '龜殼：點一下，手機幫你搖', onclick: () => tapShake() }, art);
  const coins = [0, 1, 2].map(coinEl);
  const pile = h('div', { class: 'cs-coins', role: 'img', 'aria-label': '還沒擲' }, coins.map((c) => c.el));
  const result = h('p', { class: 'cs-result', 'aria-live': 'polite' });
  const nextBtn = h('button', { type: 'button', class: 'btn primary', hidden: true, onclick: () => tapShake() });
  const castBtn = h('button', { type: 'button', class: 'btn primary', hidden: true, text: '六次擲好了，看卦', onclick: () => finish('cast') });
  const backBtn = h('button', { type: 'button', class: 'btn ghost', text: '回到解惑', onclick: () => finish('back') });
  const closeBtn = h('button', { type: 'button', class: 'link cs-close', 'aria-label': '關閉，回到解惑', text: '✕', onclick: () => finish('back') });
  const overlay = h(
    'div',
    { class: 'cs', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cs-title' },
    h('div', { class: 'cs-top' }, title, closeBtn),
    hint,
    h('div', { class: 'cs-table' }, shell, pile),
    result,
    h('div', { class: 'cs-actions' }, nextBtn, castBtn, backBtn),
  );

  function paintCount() {
    count.textContent = `已擲 ${progress().filled}／6`;
  }
  function paintHint() {
    const { next } = progress();
    if (state === 'shaking') {
      hint.textContent = source === 'motion' ? '搖……停下來，銅錢就灑出來。' : '搖……';
      return;
    }
    if (state === 'spilling') {
      hint.textContent = '灑出來了……';
      return;
    }
    if (next < 0) {
      hint.textContent = '六次都擲好了，按「看卦」。';
      return;
    }
    const which = label(next);
    const how = perm === 'granted'
      ? '拿穩手機搖一搖，停下來銅錢就灑出來；也可以點一下龜殼。'
      : perm === 'denied'
        // 用 iPhone 詢問視窗上的名稱「動作與方向」，使用者才對得起來；拒絕過的 iPhone 要整個關掉 App 重開才會再問
        ? '沒有「動作與方向」權限：點一下龜殼，手機幫你搖。想用搖的，把 App 從多工畫面滑掉再打開，選「允許」。'
        : '點一下龜殼，手機幫你搖。';
    hint.textContent = state === 'landed' ? `看好了就擲${which}：${how}` : `心裡想著問題，擲${which}。${how}`;
  }

  // ── 搖 → 灑 → 落定
  function canStart() {
    return !closed && progress().next >= 0 && (state === 'ready' || state === 'landed');
  }
  function startShake(from) {
    if (!canStart()) return;
    state = 'shaking';
    source = from;
    nextBtn.hidden = true;
    result.textContent = '';
    pile.setAttribute('aria-label', '搖動中');
    if (coinsOut) gather();
    rattle = art.animate([
      { transform: 'translate(-3px, 1px) rotate(-4deg)' },
      { transform: 'translate(3px, -1px) rotate(4deg)' },
    ], { duration: 110, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    paintHint();
    if (from === 'tap') later(spill, TAP_SHAKE_MS);
  }
  function tapShake() {
    if (state === 'landed' || state === 'ready') {
      det.reset();
      startShake('tap');
    }
  }
  /** 上一次的銅錢收回殼裡（淡出），準備下一次 */
  function gather() {
    coinsOut = false;
    for (const c of coins) {
      for (const el of [c.fly, c.tag]) {
        el.classList.add('cs-hide');
        el.getAnimations().forEach((a) => a.cancel());
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-in' });
      }
    }
  }
  function spill() {
    if (closed || state !== 'shaking') return;
    state = 'spilling';
    if (rattle) rattle.cancel();
    rattle = null;
    const r = toss();
    paintCount();
    paintHint();
    art.animate([
      { transform: 'none' },
      { transform: 'rotate(-20deg) translate(-4px, -6px)', offset: 0.25 },
      { transform: 'rotate(-20deg) translate(-4px, -6px)', offset: 0.6 },
      { transform: 'none' },
    ], { duration: SPILL_MS + 2 * STAGGER_MS + 200, easing: 'ease-in-out' });
    const mouth = art.querySelector('.cs-mouth').getBoundingClientRect();
    const mx = mouth.left + mouth.width / 2;
    const my = mouth.top + mouth.height / 2;
    const flights = coins.map((c, k) => {
      const back = !!r.coins[k];
      const end = { x: jitter(8), y: jitter(8), rz: jitter(25) };
      // 先放到落點（靜止的樣子），再量殼口在哪：動畫是「從殼口飛到這裡」
      c.fly.style.transform = `translate(${end.x.toFixed(1)}px, ${end.y.toFixed(1)}px) rotate(${end.rz.toFixed(1)}deg)`;
      c.spin.style.transform = back ? 'rotateX(180deg)' : 'rotateX(0deg)';
      c.tag.textContent = back ? '背' : '字';
      c.fly.getAnimations().forEach((a) => a.cancel());
      const box = c.fly.getBoundingClientRect();
      const start = { x: mx - (box.left + box.width / 2) + end.x, y: my - (box.top + box.height / 2) + end.y };
      const mid = { x: start.x * 0.4 + end.x * 0.6, y: start.y * 0.4 + end.y * 0.6 - 36 };
      const at = (p, rz, sc) => `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${rz.toFixed(1)}deg) scale(${sc})`;
      c.fly.classList.remove('cs-hide');
      const delay = k * STAGGER_MS;
      const fly = c.fly.animate([
        { transform: at(start, 0, 0.5), opacity: 0, offset: 0 },
        { opacity: 1, offset: 0.08 },
        { transform: at(mid, end.rz * 0.6, 1.06), offset: 0.45 },
        { transform: at(end, end.rz, 1), offset: 0.8 },
        { transform: at({ x: end.x, y: end.y - 7 }, end.rz, 1), offset: 0.9 },
        { transform: at(end, end.rz, 1), opacity: 1, offset: 1 },
      ], { duration: SPILL_MS, delay, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'backwards' });
      // 翻面用等速：每格轉的角度一樣，不會一開始轉太快看起來倒轉
      const turn = back ? FLIP.back : FLIP.front;
      c.spin.animate([
        { transform: 'rotateX(0deg)' },
        { transform: `rotateX(${turn}deg)`, offset: 0.8 },
        { transform: `rotateX(${turn}deg)` },
      ], { duration: SPILL_MS, delay, easing: 'linear', fill: 'backwards' });
      return fly.finished;
    });
    coinsOut = true;
    Promise.all(flights).then(() => landed(r), () => {});
  }
  function landed(r) {
    if (closed) return;
    state = 'landed';
    cooldownUntil = performance.now() + COOLDOWN_MS;
    det.reset();
    for (const c of coins) {
      c.tag.classList.remove('cs-hide');
      c.tag.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }
    pile.setAttribute('aria-label', `三枚銅錢：${r.coins.map((b) => (b ? '背' : '字')).join('、')}`);
    // 分兩行：「第幾次」一行、「幾個背面 → 什麼爻」一行，窄螢幕才不會把「背面」拆在兩行
    fill(result, h('span', { class: 'cs-which', text: label(r.i) }), h('span', { class: 'cs-what', text: r.text }));
    const { next } = progress();
    if (next < 0) {
      castBtn.hidden = false;
      castBtn.focus();
    } else {
      nextBtn.textContent = `擲${label(next)}`;
      nextBtn.hidden = false;
    }
    paintHint();
  }

  // ── 搖手機
  const onMotion = (e) => {
    const t = performance.now();
    const ev = det.push({ linear: e.acceleration, withGravity: e.accelerationIncludingGravity }, t);
    if (ev === 'start') {
      if (state === 'ready' || (state === 'landed' && t >= cooldownUntil)) startShake('motion');
      else det.reset(); // 正在灑、剛落定：這次不算，重新數
    } else if (ev === 'spill' && state === 'shaking' && source === 'motion') {
      spill();
    }
  };
  // 手機停送資料時，也要判斷「停下來了」
  const poller = setInterval(() => {
    if (state === 'shaking' && source === 'motion' && det.poll(performance.now()) === 'spill') spill();
  }, POLL_MS);
  motion.then((st) => {
    perm = st;
    if (closed) return;
    if (st === 'granted') window.addEventListener('devicemotion', onMotion);
    paintHint();
  });

  // ── 開、關
  const inerted = [];
  const onKey = (e) => {
    if (e.key === 'Escape') finish('back');
  };
  function finish(how) {
    if (closed) return;
    closed = true;
    state = 'closed';
    timers.forEach(clearTimeout);
    clearInterval(poller);
    window.removeEventListener('devicemotion', onMotion);
    document.removeEventListener('keydown', onKey);
    overlay.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    inerted.forEach((el) => { el.inert = false; });
    document.body.style.overflow = '';
    overlay.classList.add('closing');
    setTimeout(() => overlay.remove(), 220);
    const back = how === 'cast' || !opener || opener.disabled ? castTarget : opener;
    if (back && back.focus) back.focus();
    onClose();
    if (how === 'cast') onCast();
  }

  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  // 背後的頁面暫時不能點、不能用 Tab 跑過去（只能操作龜殼這一層）
  for (const el of document.body.children) {
    if (!el.inert) {
      el.inert = true;
      inerted.push(el);
    }
  }
  document.body.append(overlay);
  paintCount();
  paintHint();
  shell.focus();
  return { close: () => finish('back') };
}
