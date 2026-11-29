// 線條插圖（hairline 等角單線圖）：人生專題 6 個主題、3 個空白畫面各一張。
// illustration(name) 先回傳一個空的外框，進到畫面附近才載入引擎和那一張圖（9 張圖＋引擎約 58KB，
// 大部分頁面用不到，只有看得到的那張才付下載和繪製的成本）；外框被拿出畫面（重畫分頁、換專題）就拆掉，
// 不留動畫迴圈和事件。圖完全在手機上畫，不連外、不載外部字型。
//
// 動態：手指滑過時圖會跟著動，只在系統沒有開「減少動態效果」、App 的「顯示與動畫」沒有關掉時才動；
// 否則顯示靜止的一張（停在休息的構圖，不接手指）。設定中途改了，已經畫好的圖會重畫成對應的樣子。
import { reducedMotion } from './motion.js';
import { clear } from './dom.js';

export const ILLUSTRATIONS = ['money', 'love', 'helpers', 'home', 'study', 'health', 'welcome', 'tarot', 'records'];

const live = new Map(); // 外框 → { stage, fig, HL, handle }：已經畫上去的圖
const pending = new Set(); // 已經建立、還沒畫的外框
const seen = new WeakSet(); // 曾經放進畫面的外框：呼叫端可能先建好外框、稍後才插入，沒插入過的不能當成「被拿掉」
let io = null;
let removal = null;
let motionWatch = null;

/**
 * 一張線條插圖的外框。
 * @param name ILLUSTRATIONS 之一；不認得的名字回傳空外框（不發任何請求）
 * @param label 有意義的圖才給：給了就當成圖片念出來（role=img），沒給就是純裝飾（讀螢幕軟體跳過）
 */
export function illustration(name, { label = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `illo illo-${name}`;
  if (label) {
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', label);
  } else wrap.setAttribute('aria-hidden', 'true');
  if (!ILLUSTRATIONS.includes(name)) return wrap;
  const stage = document.createElement('div');
  stage.dataset.hairline = name;
  wrap.append(stage);
  pending.add(wrap);
  watchRemoval();
  if (typeof IntersectionObserver === 'function') {
    io = io || new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        seen.add(e.target);
        io.unobserve(e.target);
        mount(e.target);
      }
    }, { rootMargin: '200px' });
    io.observe(wrap);
  } else {
    // 沒有 IntersectionObserver 的瀏覽器：等空閒時再畫，不搶第一個畫面
    (window.requestIdleCallback || ((fn) => setTimeout(fn, 200)))(() => mount(wrap));
  }
  return wrap;
}

async function mount(wrap) {
  if (!pending.has(wrap) || !wrap.isConnected) return;
  pending.delete(wrap);
  const stage = wrap.firstElementChild;
  const name = stage.dataset.hairline;
  let HL;
  let fig;
  try {
    [{ default: HL }, { default: fig }] = await Promise.all([import('../../vendor/hairline/kernel.js'), import(`./illos/${name}.js`)]);
  } catch {
    // 離線又還沒快取到：留一個空外框，不影響頁面其他內容（插圖是裝飾）
    return;
  }
  if (!wrap.isConnected || !fig) return;
  HL.inject(document);
  const entry = { stage, fig, HL, handle: null };
  live.set(wrap, entry);
  draw(entry);
  watchMotion();
}

/** 畫（或重畫）一張圖：靜止時不接手指，停在休息的構圖 */
function draw(entry) {
  const { stage, fig, HL } = entry;
  if (entry.handle) entry.handle.destroy();
  clear(stage);
  const svg = HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true', focusable: 'false' }, stage);
  // read-out（現在指到哪一個部件）是給技能的工作台看的，App 裡不顯示：給一個不會出現在畫面上的物件
  const read = { textContent: '' };
  entry.handle = fig.mount({ stage, svg, read }, fig.range[1]);
  applyMotion(HL);
  stage.style.pointerEvents = reducedMotion() ? 'none' : '';
}

/**
 * 引擎自己只看系統的「減少動態效果」，而且第一張圖註冊時、系統設定改變時都會用系統值蓋掉；
 * App 的「顯示與動畫」關掉也要算，所以每次畫完、每次設定改變都再套一次。
 */
function applyMotion(HL) {
  HL.setReducedMotion(reducedMotion());
}

function watchMotion() {
  if (motionWatch) return;
  const redraw = () => {
    // 等引擎自己的 change 處理完再套（它會先用系統值蓋掉），所以延到下一輪
    setTimeout(() => { for (const entry of live.values()) draw(entry); }, 0);
  };
  const mql = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (mql) mql.addEventListener('change', redraw);
  const mo = new MutationObserver(redraw);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  motionWatch = () => {
    if (mql) mql.removeEventListener('change', redraw);
    mo.disconnect();
    motionWatch = null;
  };
}

/**
 * 外框離開 DOM 就拆：停掉這張圖的動畫迴圈和手指事件；全部拆完就連觀察者一起收掉。
 * 外框只用一次：拆掉後再插回去是空的，重畫畫面時請重新呼叫 illustration()（各分頁本來就是整段重建）。
 */
function watchRemoval() {
  if (removal) return;
  let queued = false;
  const sweep = () => {
    queued = false;
    for (const [wrap, entry] of live) {
      if (wrap.isConnected) continue;
      entry.handle.destroy();
      live.delete(wrap);
    }
    for (const wrap of pending) {
      if (wrap.isConnected) { seen.add(wrap); continue; }
      if (!seen.has(wrap)) continue;
      pending.delete(wrap);
      if (io) io.unobserve(wrap);
    }
    if (!live.size && !pending.size) {
      removal.disconnect();
      removal = null;
      if (motionWatch) motionWatch();
    }
  };
  removal = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(sweep);
  });
  removal.observe(document.body, { childList: true, subtree: true });
}
