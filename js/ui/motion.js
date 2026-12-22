// 動畫小工具。原則：只動 transform／opacity；使用者在系統設定「減少動態效果」時直接顯示結果（CSS 檔尾也會全關）。

/** App 裡選的動畫強度（html 的 data-motion）：full、lite、off */
export function motionLevel() {
  const m = typeof document !== 'undefined' ? document.documentElement.dataset.motion : '';
  return m === 'lite' || m === 'off' ? m : 'full';
}

/** 系統開了「減少動態效果」，或在 App 裡把動畫關掉 */
export function reducedMotion() {
  return motionLevel() === 'off' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** 實際用的動畫強度：系統要求「減少動態效果」時一律當成關閉。full｜lite｜off（儀式只在 full 打開） */
export function motionPolicy() {
  return reducedMotion() ? 'off' : motionLevel();
}

/** 捲到某個元素：關閉動畫或系統要求減少動態時直接跳過去（平滑捲動對容易暈的人一樣不舒服） */
export function scrollToEl(el, block = 'start') {
  if (el) el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block });
}

/**
 * 進場動畫直接跳到最後一格。用在回到看過的分頁、子面板：元素從 hidden 回到畫面，瀏覽器會把 CSS 動畫從頭再播，
 * 切回分頁就整頁卡片重新浮上來、塔羅牌再翻一次。不動：分頁自己的滑入（view-in）、暫停中的（等捲到才播）、無限循環。
 */
export function settle(root) {
  if (!root || !root.getAnimations) return;
  for (const a of root.getAnimations({ subtree: true })) {
    if (a.playState !== 'running' || a.animationName === 'view-in' || !a.effect || a.effect.getComputedTiming().endTime === Infinity) continue;
    a.finish();
  }
}

/** 換內容（換時辰、換期間）時整塊淡淡換過去，不讓裡面每一格重新一個個浮上來；關閉動畫時不動 */
export function swapIn(el) {
  if (el && el.animate && motionPolicy() !== 'off') el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
  return el;
}

/** 把設定套到 html 上（CSS 依 data-motion 縮短或關閉動畫），並通知 onMotionChange 的人 */
export function applyMotion(level) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const before = root.dataset.motion;
  if (level === 'lite' || level === 'off') root.dataset.motion = level;
  else delete root.dataset.motion;
  // 存其他設定也會呼叫這裡：強度真的變了才通知，不然每存一次設定就重畫一次
  if (root.dataset.motion !== before) document.dispatchEvent(new Event('motionchange'));
}

/**
 * 動畫強度改了（App 裡的設定，或系統的「減少動態效果」）就呼叫 fn(新的強度)，回傳取消函式。
 * 已經畫好的東西（塔羅的「進入儀式畫面」選項、會跟手指動的插圖）只在建立時看一次設定，不聽的話要等重畫才跟上。
 */
export function onMotionChange(fn) {
  const mql = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const run = () => fn(motionPolicy());
  document.addEventListener('motionchange', run);
  if (mql && mql.addEventListener) mql.addEventListener('change', run);
  return () => {
    document.removeEventListener('motionchange', run);
    if (mql && mql.removeEventListener) mql.removeEventListener('change', run);
  };
}

/**
 * App 進背景（切到別的 App、鎖螢幕）時呼叫 fn(true)，回來 fn(false)，回傳取消函式。
 * CSS 動畫由 html 的 data-hidden 一起暫停（app.js、app.css）；這個給 JS 自己開的東西：相機、方位感測器。
 */
export function pauseWhenHidden(fn) {
  const run = () => fn(document.hidden);
  document.addEventListener('visibilitychange', run);
  return () => document.removeEventListener('visibilitychange', run);
}

/** 卡片依序浮上來：加上 .rv 並設定順序（CSS 用 --i 算延遲） */
export function reveal(nodes) {
  let i = 0;
  for (const n of nodes) {
    if (n && n.classList) {
      n.classList.add('rv');
      n.style.setProperty('--i', String(i));
      i += 1;
    }
  }
  return nodes;
}

/** 只設定順序（給已經有自己進場動畫的小元素：吉時格、彩球、宮位） */
export function order(nodes) {
  nodes.forEach((n, i) => n && n.style && n.style.setProperty('--i', String(i)));
  return nodes;
}

/**
 * 等畫面閒下來（連續 frames 格都準時畫出來）再執行 fn，最多等 maxWait 毫秒。
 * 為什麼：換分頁時主執行緒要排盤、畫好幾張卡，常連續卡住幾百毫秒；這時才開始的數字跳動、連線描繪
 * （要靠主執行緒一格一格畫）會停在半路、再一口氣跳到底，看起來卡卡的（2026-12-08 實測）。
 * 手機一直很忙也會在 maxWait 後開始，不會永遠不動。raf、now 讓單元測試能換成假的時鐘。
 */
export function whenQuiet(fn, { frames = 2, maxWait = 1500, raf = (cb) => requestAnimationFrame(cb), now = () => performance.now() } = {}) {
  const t0 = now();
  let last = null;
  let smooth = 0;
  const tick = (t) => {
    // 34 毫秒：60Hz 的兩格；比這久就是被卡住了，重新數
    smooth = last !== null && t - last <= 34 ? smooth + 1 : 0;
    last = t;
    if (smooth >= frames || now() - t0 >= maxWait) fn();
    else raf(tick);
  };
  raf(tick);
}

/**
 * 量接下來 ms 毫秒的畫面更新：連續 run 格都慢於 slow 毫秒就呼叫 onJank（只叫一次）。
 * 要「連續」：排命盤卡住是一兩格特別久、之後就順了，每一格都慢才是這支手機跑不動動畫。
 * 50 毫秒：iPhone 開低耗電模式時 Safari 把畫面更新降到每秒 30 格（33 毫秒一格），那是省電不是卡，不能算進來。
 */
export function watchJank(onJank, { run = 6, slow = 50, ms = 1200, raf = (cb) => requestAnimationFrame(cb) } = {}) {
  let first = null;
  let last = null;
  let streak = 0;
  const tick = (t) => {
    if (last === null) first = t;
    else streak = t - last > slow ? streak + 1 : 0;
    last = t;
    if (streak >= run) onJank();
    else if (t - first < ms) raf(tick);
  };
  raf(tick);
}

const RING_MS = 1300;
const RING_STEPS = 24;
const easeOutCubic = (k) => 1 - (1 - k) ** 3;

/**
 * 分數 → 兩個半圓各要轉幾度。每個半圓是只畫上、右兩邊框的整圓（剛好半圈），轉 45 度時蓋住右半邊。
 * 右半圓管 0–50 分（-135 度＝全藏在左邊、看不到；45 度＝右半邊全滿），左半圓管 50–100 分（45 度＝還看不到、225 度＝左半邊全滿）。
 */
export function ringAngles(value) {
  const deg = Math.max(0, Math.min(100, Number(value) || 0)) * 3.6;
  return { r: Math.min(deg, 180) - 135, l: Math.max(deg, 180) - 135 };
}

/** 環裡的兩個半圓（第一次呼叫時建立，放在分數前面，分數字會蓋在環上面） */
function ringHalves(el) {
  const found = [...el.children].filter((c) => c.classList && c.classList.contains('ring-half'));
  if (found.length === 2) return found.map((c) => c.firstElementChild);
  const make = (side) => {
    const half = document.createElement('span');
    half.className = `ring-half ${side}`;
    half.setAttribute('aria-hidden', 'true');
    half.append(document.createElement('i'));
    return half;
  };
  const halves = [make('r'), make('l')];
  el.prepend(...halves);
  return halves.map((c) => c.firstElementChild);
}

/**
 * 分數環從 0 轉到分數。只轉兩個半圓的 transform：交給 GPU 畫，換分頁算命盤時主執行緒卡住也照樣順。
 * 以前用 CSS 的 --p 補間 conic-gradient，每一格都要主執行緒重畫整個環，計算一忙就停住再跳到底。
 * 最後的角度寫在 --r、--l（CSS 靠它們畫出結果）；動畫只在播放期間蓋過去，播完就結束，不留著佔 GPU。
 */
export function ringTo(el, value) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const [right, left] = ringHalves(el);
  const end = ringAngles(v);
  el.style.setProperty('--r', `${end.r}deg`);
  el.style.setProperty('--l', `${end.l}deg`);
  if (reducedMotion() || typeof right.animate !== 'function') return el;
  // 緩出曲線要套在「分數」上（不是各半圓自己的角度），所以每一小段取一個點，中間直線補
  const steps = Array.from({ length: RING_STEPS + 1 }, (_, i) => ({ offset: i / RING_STEPS, a: ringAngles(v * easeOutCubic(i / RING_STEPS)) }));
  // fill: backwards：等待開始前停在 0 分；播完就回到 --r、--l 畫的結果
  const timing = { duration: RING_MS, easing: 'linear', fill: 'backwards' };
  const anims = [
    right.animate(steps.map((s) => ({ offset: s.offset, transform: `rotate(${s.a.r}deg)` })), timing),
    left.animate(steps.map((s) => ({ offset: s.offset, transform: `rotate(${s.a.l}deg)` })), timing),
  ];
  anims.forEach((a) => a.pause());
  whenQuiet(() => anims.forEach((a) => a.play()));
  return el;
}

/**
 * 數字從 0 數到目標（三次方緩出）。等畫面閒下來才開始數，和分數環同一格起跑。
 * 自己會停：元素被拿掉（換頁、關面板）或同一個元素又開始數新的數字（重畫），舊的那一輪就不再寫，不會兩輪搶著改字。
 */
export function countUp(el, to, { duration = 900, suffix = '' } = {}) {
  const target = Math.round(Number(to) || 0);
  const run = (el._count || 0) + 1;
  el._count = run;
  if (reducedMotion()) {
    el.textContent = `${target}${suffix}`;
    return el;
  }
  el.textContent = `0${suffix}`;
  whenQuiet(() => {
    const start = performance.now();
    const step = (t) => {
      if (el._count !== run) return;
      // 被拿掉了：直接寫上最後的數字就停（之後又被放回畫面時才不會停在半路的數字）
      if (!el.isConnected) {
        el.textContent = `${target}${suffix}`;
        return;
      }
      // 這一格的時間可能比 start 早一點（start 是排進去之後才量的），小於 0 當作 0
      const k = Math.max(0, Math.min(1, (t - start) / duration));
      el.textContent = `${Math.round(target * easeOutCubic(k))}${suffix}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return el;
}

/** 切換分頁時讓新分頁滑入 */
export function enterView(el) {
  if (reducedMotion()) return;
  playEntering(el);
}

/**
 * 分頁、子面板的進場動畫（.entering）。播完就把 class 拿掉：transform 動畫停在最後一格（fill-mode both）時，
 * iPhone 的 Safari 會把這個元素當成 position: fixed 子元素的定位框，「時運」底部的期間列就浮到內容中間擋住畫面。
 * 只聽 animationend（不聽 cancel）：重播時先移除 class 會觸發 cancel，聽它會把剛加回去的 class 又拿掉。
 */
export function playEntering(el) {
  if (el._enterDone) el.removeEventListener('animationend', el._enterDone);
  el.classList.remove('entering');
  // 讀一次版面讓瀏覽器重新開始動畫
  void el.offsetWidth;
  el.classList.add('entering');
  el._enterDone = (e) => {
    if (e.target !== el || e.animationName !== 'view-in') return; // 卡片自己的進場動畫也會冒泡上來
    el.classList.remove('entering');
    el.removeEventListener('animationend', el._enterDone);
    el._enterDone = null;
  };
  el.addEventListener('animationend', el._enterDone);
}

/**
 * 圖在畫面下方時，先暫停動畫，捲到眼前（露出兩成）、畫面也閒下來了才開始播。
 * 一打開就在眼前的圖，常常正好碰上整頁還在排盤、畫卡片：連線描繪要靠主執行緒一格一格畫，會停在半路再跳到底，
 * 所以等 whenQuiet。減少動態效果或瀏覽器沒有 IntersectionObserver 時直接顯示。
 * 回傳同一個元素，方便寫在 h(...) 裡。
 */
export function playWhenVisible(el) {
  if (!el || reducedMotion() || typeof IntersectionObserver !== 'function') return el;
  el.classList.add('await-view');
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      whenQuiet(() => el.classList.remove('await-view'));
    }
  }, { threshold: 0.2 });
  io.observe(el);
  return el;
}
