// 擲銅錢的全畫面龜殼（俯瞰）：從上往下看紅絨布桌面，龜殼擺在靠近自己的這一頭、殼口朝前（畫面上方）。
// 搖手機（或點龜殼）→ 龜殼在桌上晃、殼口看得到銅錢在裡面撞 → 停下來龜殼往前傾，三枚銅錢從殼口往前滑出，
// 飛起來翻面（越高看起來越大、影子離越遠）、落桌彈一下、像真的硬幣晃幾下才停。用到才載入（樣式表也是）。
// 結果不是搖出來的：每一次在灑出來的那一刻才由 iching-coins.js 的 tossCoins（加密亂數）決定，搖多久、多用力都一樣公平。
// 動畫只動 transform、opacity（交給 GPU）；銅錢的軌跡在 core/toss-path.js 算好（每一格轉幾度有上限，單元測試量過）。
// 動畫強度不是「完整」或系統要求減少動態時根本不會進來（解惑頁直接擲）。

import { h, s, fill } from './dom.js';
import { createShakeDetector } from '../core/shake.js';
import { coinFlight } from '../core/toss-path.js';
import { TRIGRAMS } from '../core/iching-hexagram.js';
import { loadStyle } from './lazy-style.js';
import { openLayer } from './ritual-layer.js';

const TAP_SHAKE_MS = 900; // 點龜殼：自動搖多久再灑
const TIP_MS = 240; // 龜殼往前傾，到第一枚銅錢開始滑出
const FLIGHT_MS = 1250; // 一枚銅錢從殼口滑出、飛起、落桌、晃停
const STAGGER_MS = 120;
const GATHER_MS = 260; // 擲下一次之前，桌上的銅錢滑回殼裡
const COOLDOWN_MS = 1200; // 落定後先看結果，這段時間的搖晃不算下一次
const POLL_MS = 100;
const SHELL_SHADOW = 'translate(4px, 7px) scale(1)'; // 龜殼的影子（光從左上照下來）
const ART_H = 240; // 龜殼圖的 viewBox 高度
const TAG_GAP = 6; // 銅錢落點離殼的前緣至少多遠（標籤之外再留的空）

/** 打開龜殼前先載好樣式表（css/coin-shell.css）：網址跟著這支程式的版本走，載不到就 reject */
export function coinShellReady() {
  return loadStyle(new URL('../../css/coin-shell.css', import.meta.url));
}

/** 加密亂數 0～1（只用在落點的小偏移和轉的角度，跟結果無關） */
function rand() {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0] / 2 ** 32;
}
const jitter = (n) => (rand() * 2 - 1) * n;

// ── 龜殼（俯瞰）。viewBox 200×240：中間一列 5 塊椎甲、兩邊各 4 塊肋甲、外圈一圈緣甲，每塊有兩圈生長紋；
// 殼口的缺口搖的時候看得到銅錢，灑的時候銅錢從這裡出來。
// 下面的形狀照「殼口在下」算（y 往下長，公式好讀），畫的時候整組上下翻過來：殼口朝前（畫面上方），
// 銅錢往前灑、離自己越來越遠（2026-12-10 使用者：灑出來的方向要往上，不是往下）。
const C = { x: 100, y: 118 };
const IN = { rx: 70, ry: 90 }; // 緣甲內圈：椎甲、肋甲都在這圈裡面
const OUT = { rx: 86, ry: 106 }; // 殼的外緣
const SEAM = [16, 13, 13, 13, 13, 16]; // 椎甲之間接縫的半寬（頭尾兩條貼著緣甲內圈）
const WIDE = [24, 29, 31, 29, 24]; // 每塊椎甲最寬處的半寬：左右兩個角是肋甲的分界
const SLANT = [-8, 0, 8]; // 肋甲分界線往外時略往前後斜，看起來是從中心放射出去
const pt = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
const inX = (y) => IN.rx * Math.sqrt(Math.max(0, 1 - ((y - C.y) / IN.ry) ** 2));

/** 椎甲、肋甲的形狀：[{ d: path, mid: 中心點 }]（中心點拿來畫生長紋） */
function scutes() {
  const top = C.y - IN.ry * Math.sqrt(1 - (SEAM[0] / IN.rx) ** 2);
  const ys = SEAM.map((_, k) => top + (k * 2 * (C.y - top)) / 5);
  const mid = WIDE.map((_, k) => (ys[k] + ys[k + 1]) / 2);
  const shape = (pts, tail = '') => ({
    d: `M ${pts.map(pt).join(' L ')}${tail} Z`,
    mid: { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length },
  });
  const arc = (sweep, p) => ` A ${IN.rx} ${IN.ry} 0 0 ${sweep} ${pt(p)}`;
  const out = [];
  for (let k = 0; k < 5; k += 1) {
    const tl = { x: C.x - SEAM[k], y: ys[k] };
    const tr = { x: C.x + SEAM[k], y: ys[k] };
    const r = { x: C.x + WIDE[k], y: mid[k] };
    const br = { x: C.x + SEAM[k + 1], y: ys[k + 1] };
    const bl = { x: C.x - SEAM[k + 1], y: ys[k + 1] };
    const l = { x: C.x - WIDE[k], y: mid[k] };
    // 頭尾兩塊貼著緣甲內圈的那一邊是弧線，中間沒有縫
    const d = `M ${pt(tl)}${k === 0 ? arc(1, tr) : ` L ${pt(tr)}`} L ${pt(r)} L ${pt(br)}${k === 4 ? arc(1, bl) : ` L ${pt(bl)}`} L ${pt(l)} Z`;
    out.push({ d, mid: { x: C.x, y: mid[k] } });
  }
  // 肋甲：右邊算好，左邊鏡射。沿著緣甲內圈往殼尾（上方）走：右邊是逆時針、左邊是順時針
  for (const side of [1, -1]) {
    const P = (x, y) => ({ x: C.x + side * (x - C.x), y });
    const V = ys.map((y, k) => P(C.x + SEAM[k], y));
    const L = mid.map((y, k) => P(C.x + WIDE[k], y));
    const O = SLANT.map((dy, j) => P(C.x + inX(mid[j + 1] + dy), mid[j + 1] + dy));
    const sweep = side === 1 ? 0 : 1;
    out.push(
      shape([V[0], L[0], V[1], L[1], O[0]], arc(sweep, V[0])),
      shape([L[1], V[2], L[2], O[1]], arc(sweep, O[0])),
      shape([L[2], V[3], L[3], O[2]], arc(sweep, O[1])),
      shape([L[3], V[4], L[4], V[5]], arc(sweep, O[2])),
    );
  }
  return out;
}

/** 殼的外緣：正前方有一個往內凹的缺口（殼口） */
function rimPath() {
  const a = (10 * Math.PI) / 180;
  const r = { x: C.x + OUT.rx * Math.sin(a), y: C.y + OUT.ry * Math.cos(a) };
  const l = { x: C.x - OUT.rx * Math.sin(a), y: r.y };
  return `M ${pt(r)} A ${OUT.rx} ${OUT.ry} 0 1 0 ${pt(l)} Q ${C.x} ${C.y + IN.ry - 2} ${pt(r)} Z`;
}

/** 緣甲之間的縫：每 15 度一條，殼口那一條不畫 */
function marginSeams() {
  const seams = [];
  for (let k = 0; k < 24; k += 1) {
    if (k === 12) continue;
    const f = ((-90 + 15 * k) * Math.PI) / 180;
    seams.push(s('line', {
      class: 'cs-seam',
      x1: (C.x + IN.rx * Math.cos(f)).toFixed(1),
      y1: (C.y + IN.ry * Math.sin(f)).toFixed(1),
      x2: (C.x + OUT.rx * Math.cos(f)).toFixed(1),
      y2: (C.y + OUT.ry * Math.sin(f)).toFixed(1),
    }));
  }
  return seams;
}

function shellArt() {
  const rim = rimPath();
  const plates = scutes();
  // 生長紋：同一塊甲縮小到 70%、42%（線寬不跟著縮，CSS 用 non-scaling-stroke）
  const ring = (p, k) => s('path', { class: 'cs-ring', d: p.d, transform: `matrix(${k} 0 0 ${k} ${(p.mid.x * (1 - k)).toFixed(1)} ${(p.mid.y * (1 - k)).toFixed(1)})` });
  return s(
    'svg',
    { class: 'cs-art', viewBox: '0 0 200 240', 'aria-hidden': 'true', focusable: 'false' },
    s(
      'defs',
      {},
      // 漸層的顏色寫在 CSS（stop 的 class）；fill 用屬性指過去：外部樣式表裡的 url(#…) 有的瀏覽器會算成樣式表的網址。
      // 漸層的位置也跟著形狀翻：cy 70% 翻過來是上面 30%，亮的地方才會在左上（光從左上照下來）
      s('radialGradient', { id: 'cs-scute-g', cx: '50%', cy: '55%', r: '62%' }, s('stop', { offset: '0', class: 'cs-g0' }), s('stop', { offset: '0.6', class: 'cs-g1' }), s('stop', { offset: '1', class: 'cs-g2' })),
      s('radialGradient', { id: 'cs-dome-g', cx: '38%', cy: '70%', r: '75%' }, s('stop', { offset: '0', class: 'cs-d0' }), s('stop', { offset: '0.45', class: 'cs-d1' }), s('stop', { offset: '1', class: 'cs-d2' })),
    ),
    s(
      'g',
      { transform: `matrix(1 0 0 -1 0 ${ART_H})` },
      s('ellipse', { class: 'cs-mouth', cx: C.x, cy: 217, rx: 15, ry: 6 }),
      s('g', { class: 'cs-peek' }, s('ellipse', { cx: 93, cy: 217, rx: 6, ry: 2.6 }), s('ellipse', { cx: 106, cy: 215.5, rx: 5, ry: 2.3 })),
      s('path', { class: 'cs-rim', d: rim }),
      marginSeams(),
      plates.map((p) => s('path', { class: 'cs-scute', d: p.d, fill: 'url(#cs-scute-g)' })),
      plates.map((p) => [ring(p, 0.7), ring(p, 0.42)]),
      s('path', { class: 'cs-shade', d: rim, fill: 'url(#cs-dome-g)' }),
    ),
    // 反光不跟著翻（光一直從左上來），停在殼口左下，不畫過殼口
    s('path', { class: 'cs-gloss', d: 'M48 98 C51 72 66 52 86 41' }),
  );
}

// 先天八卦，從上方順時針：乾、巽、坎、艮、坤、震、離、兌（上南下北、左東右西）
const XIANTIAN = [1, 5, 6, 7, 8, 4, 3, 2];

/** 桌巾：繡在紅絨布上的八卦圈（裝飾，淡淡的金線） */
function cloth() {
  const marks = XIANTIAN.map((num, i) => {
    const { lines } = TRIGRAMS.find((t) => t.num === num);
    // 初爻最靠近圓心（下方），三爻在外
    const bars = lines.map((yang, j) => {
      const y = 12 - j * 3;
      return yang
        ? s('line', { x1: -4.5, y1: y, x2: 4.5, y2: y })
        : [s('line', { x1: -4.5, y1: y, x2: -1.2, y2: y }), s('line', { x1: 1.2, y1: y, x2: 4.5, y2: y })];
    });
    return s('g', { transform: `rotate(${i * 45} 50 50) translate(50 0)` }, bars);
  });
  return s(
    'svg',
    { class: 'cs-cloth', viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { cx: 50, cy: 50, r: 47.5 }),
    s('circle', { cx: 50, cy: 50, r: 45.5 }),
    s('circle', { cx: 50, cy: 50, r: 34 }),
    s('g', { class: 'cs-bars' }, marks),
  );
}

/** 一枚銅錢：影子在桌面上、銅錢在空中（位移、在桌面上轉、越高越大），裡面一層負責翻面 */
function coinEl() {
  const front = h('span', { class: 'cs-face front' }, ['乾', '隆', '通', '寶'].map((c, i) => h('b', { class: ['t', 'b', 'r', 'l'][i], text: c })));
  // 背面是滿文（寶泉、寶源這類鑄錢局名）：左右各一個直寫的字，示意成一根主幹加幾個鉤
  const back = h('span', { class: 'cs-face back' }, s(
    'svg',
    { viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { class: 'cs-manchu', d: 'M16 19 V45 M16 23 l-4 3 M16 30 l4 3 M16 37 l-4 3 M16 45 q3 2 5 0' }),
    s('path', { class: 'cs-manchu', d: 'M48 19 V45 M48 24 l4 3 M48 31 l-4 3 M48 38 l4 3 M48 45 q-3 2 -5 0' }),
  ));
  const spin = h('span', { class: 'cs-spin' }, front, back);
  const fly = h('span', { class: 'cs-fly' }, spin);
  const shadow = h('span', { class: 'cs-sh' });
  const tag = h('small', { class: 'cs-tag cs-hide', text: '字' });
  return { el: h('span', { class: 'cs-coin cs-hide' }, shadow, fly, tag), fly, spin, shadow, tag };
}

/**
 * 三個落點（桌面座標 px）：桌子上緣到殼口前方之間，左中右各一，各自偏一點。
 * near：銅錢的中心最多落到哪（再下去，銅錢或下面的標籤會碰到龜殼——龜殼疊在銅錢上面，會被蓋住）。
 * 中間那枚飛得遠一點（比較靠上），看起來是從殼口往前散開的扇形。
 */
function landingSpots(w, near, size) {
  const far = size / 2 + 12;
  const lo = Math.max(far, near);
  const cy = (far + lo) / 2;
  const spread = (lo - far) / 2;
  const edge = size / 2 + 8;
  return [0.22, 0.5, 0.78].map((f, k) => ({
    x: Math.min(w - edge, Math.max(edge, w * f + jitter(w * 0.035))),
    y: Math.min(lo, Math.max(far, cy + (k === 1 ? -spread * 0.35 : spread * 0.15) + jitter(spread * 0.4))),
  }));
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
  let rattle = [];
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
  const peek = art.querySelector('.cs-peek');
  const shellShadow = h('span', { class: 'cs-shell-sh', 'aria-hidden': 'true', style: { transform: SHELL_SHADOW } });
  const shell = h('button', { type: 'button', class: 'cs-shell', 'aria-label': '龜殼：點一下，手機幫你搖', onclick: () => tapShake() }, shellShadow, art);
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
    h('div', { class: 'cs-table' }, cloth(), pile, shell),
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
  /** 龜殼拿起來晃（俯瞰：位移、轉一點、稍微變大＝離桌面近一點），影子留在桌上，殼口看得到銅錢在撞 */
  function startRattle() {
    const opts = { duration: 130, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' };
    rattle = [
      art.animate([{ transform: 'translate(-5px, 2px) rotate(-6deg) scale(1.05)' }, { transform: 'translate(5px, -2px) rotate(5deg) scale(1.06)' }], opts),
      shellShadow.animate([{ transform: 'translate(8px, 12px) scale(0.95)' }, { transform: 'translate(10px, 11px) scale(0.95)' }], opts),
      peek.animate([{ opacity: 1, transform: 'translate(-2px, 0px)' }, { opacity: 1, transform: 'translate(2px, 1px)' }], { ...opts, duration: 80 }),
    ];
  }
  function stopRattle() {
    rattle.forEach((a) => a.cancel());
    rattle = [];
  }
  function startShake(from) {
    if (!canStart()) return;
    state = 'shaking';
    source = from;
    nextBtn.hidden = true;
    result.textContent = '';
    pile.setAttribute('aria-label', '搖動中');
    if (coinsOut) gather();
    startRattle();
    paintHint();
    if (from === 'tap') later(spill, TAP_SHAKE_MS);
  }
  function tapShake() {
    if (state === 'landed' || state === 'ready') {
      det.reset();
      startShake('tap');
    }
  }
  /** 殼口的中心（相對於桌面左上角） */
  function mouthAt(table) {
    const m = art.querySelector('.cs-mouth').getBoundingClientRect();
    return { x: m.left + m.width / 2 - table.left, y: m.top + m.height / 2 - table.top };
  }
  /** 上一次的銅錢滑回殼裡（往殼口縮小、淡出），準備下一次 */
  function gather() {
    coinsOut = false;
    const table = pile.getBoundingClientRect();
    const mouth = mouthAt(table);
    coins.forEach((c, k) => {
      c.tag.getAnimations().forEach((a) => a.cancel());
      c.tag.classList.add('cs-hide');
      const box = c.el.getBoundingClientRect();
      const dx = mouth.x - (box.left + box.width / 2 - table.left);
      const dy = mouth.y - (box.top + box.height / 2 - table.top);
      c.el.classList.add('cs-hide');
      c.el.animate([
        { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
        { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.6)`, opacity: 0 },
      ], { duration: GATHER_MS, delay: k * 40, easing: 'ease-in', fill: 'backwards' });
    });
  }
  /** 龜殼往前傾（殼口在上面：以殼口為軸，殼尾抬起來、殼口壓向桌面），銅錢倒完再放平 */
  function tip(total) {
    const rest = 'perspective(700px) translateY(0px) rotateX(0deg) scale(1)';
    const lean = 'perspective(700px) translateY(-6px) rotateX(28deg) scale(1.05)';
    const a = TIP_MS / total;
    const b = (TIP_MS + 2 * STAGGER_MS + 260) / total;
    art.animate([
      { transform: rest },
      { transform: lean, offset: a },
      { transform: lean, offset: b },
      { transform: rest, offset: Math.min(1, b + 0.25) },
      { transform: rest },
    ], { duration: total, easing: 'ease-in-out' });
    shellShadow.animate([
      { transform: SHELL_SHADOW, opacity: 1 },
      { transform: 'translate(7px, 10px) scale(0.92)', opacity: 0.75, offset: a },
      { transform: 'translate(7px, 10px) scale(0.92)', opacity: 0.75, offset: b },
      { transform: SHELL_SHADOW, opacity: 1, offset: Math.min(1, b + 0.25) },
      { transform: SHELL_SHADOW, opacity: 1 },
    ], { duration: total, easing: 'ease-in-out' });
  }
  function spill() {
    if (closed || state !== 'shaking') return;
    state = 'spilling';
    stopRattle();
    const r = toss();
    paintCount();
    paintHint();
    const table = pile.getBoundingClientRect();
    const mouth = mouthAt(table);
    const size = coins[0].el.offsetWidth;
    // 殼的前緣（畫面上最上面那一點）以上：要放得下半個銅錢、下面的標籤，再留一點空
    const { tag } = coins[0];
    const front = art.querySelector('.cs-rim').getBoundingClientRect().top - table.top;
    const spots = landingSpots(table.width, front - (tag.offsetTop + tag.offsetHeight - size / 2) - TAG_GAP, size);
    tip(TIP_MS + 2 * STAGGER_MS + FLIGHT_MS);
    const flights = coins.map((c, k) => {
      const back = !!r.coins[k];
      const spot = spots[k];
      for (const el of [c.el, c.fly, c.spin, c.shadow]) el.getAnimations().forEach((a) => a.cancel());
      c.el.style.left = `${(spot.x - size / 2).toFixed(1)}px`;
      c.el.style.top = `${(spot.y - size / 2).toFixed(1)}px`;
      const path = coinFlight({ from: { x: mouth.x - spot.x, y: mouth.y - spot.y }, back, spinFrom: jitter(80), spinTo: jitter(30), duration: FLIGHT_MS });
      // 先放成落定的樣子，動畫是「從殼口飛到這裡」，播完就停在這裡
      c.fly.style.transform = path.rest.fly;
      c.spin.style.transform = path.rest.spin;
      c.shadow.style.transform = path.rest.shadow;
      c.shadow.style.opacity = String(path.rest.shadowOpacity);
      c.tag.textContent = back ? '背' : '字';
      c.el.classList.remove('cs-hide');
      const timing = { duration: FLIGHT_MS, delay: TIP_MS + k * STAGGER_MS, easing: 'linear', fill: 'backwards' };
      c.spin.animate(path.spin, timing);
      c.shadow.animate(path.shadow, timing);
      return c.fly.animate(path.fly, timing).finished;
    });
    coinsOut = true;
    Promise.all(flights).then(() => landed(r), () => {
      // 關掉龜殼時動畫被取消：不用再顯示結果
    });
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

  // ── 開、關（背後的頁面暫時不能點、不能用 Tab 跑過去：見 ritual-layer.js）
  function finish(how) {
    if (closed) return;
    closed = true;
    state = 'closed';
    timers.forEach(clearTimeout);
    clearInterval(poller);
    window.removeEventListener('devicemotion', onMotion);
    layer.close(how === 'cast' || !opener || opener.disabled ? castTarget : opener);
    onClose();
    if (how === 'cast') onCast();
  }

  const layer = openLayer(overlay, { onEscape: () => finish('back') });
  // 龜殼放到桌上：從高一點的地方落下來，影子從遠處靠過來
  art.animate([{ transform: 'translateY(-24px) scale(1.14)', opacity: 0 }, { transform: 'translateY(0px) scale(1)', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' });
  shellShadow.animate([{ transform: 'translate(16px, 24px) scale(0.85)', opacity: 0 }, { transform: SHELL_SHADOW, opacity: 1 }], { duration: 480, easing: 'ease-out' });
  paintCount();
  paintHint();
  shell.focus();
  return { close: () => finish('back') };
}
