// 結果揭曉（起卦、抽牌、配對、選號共用）：結果算好、畫好之後，主結果亮一下告訴人「看這裡」。
// 完整：金色描邊加光暈亮起再淡掉（只動 opacity／transform，光暈是畫好的陰影，不用 filter: blur）；
// 輕量：同一圈只淡淡亮一下（0.45 秒、不縮放）；關閉或系統「減少動態效果」：不動。
// 動的只有疊在上面的那一圈，結果本身從頭到尾都看得到：以前輕量是把結果整塊淡入，等翻牌的那一秒結果整張是空白的。
// 用到才載入（只有占卜各工具 import），不算進第一次打開的下載量。

import { motionPolicy } from './motion.js';

let live = null;
let clearTimer = 0;

/**
 * 主結果亮一下。delay：等前面的動畫（翻牌、爻翻轉、分數環）播完再亮，一次只有一個主角。
 * @param {HTMLElement} el 主結果（卡片或卡片裡的一塊）
 * @param {{delay?:number}} [o]
 */
export function revealResult(el, { delay = 0 } = {}) {
  const level = motionPolicy();
  if (!el || typeof el.animate !== 'function' || level === 'off') return el;
  const ring = document.createElement('span');
  ring.className = 'glow-ring';
  ring.setAttribute('aria-hidden', 'true');
  // 描邊貼著主結果的外框畫：主結果本來不是定位框的話借一下（卡片本來就是）
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  el.append(ring);
  const lite = level === 'lite';
  const a = ring.animate(lite ? [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }] : [
    { opacity: 0, transform: 'scale(0.97)' },
    { opacity: 1, transform: 'none', offset: 0.35 },
    { opacity: 0, transform: 'scale(1.015)' },
  ], { duration: lite ? 450 : 900, delay, easing: 'ease-out', fill: 'backwards' });
  // 播完（或被取消：換頁、重畫）就拿掉，不留一層透明的東西蓋在結果上
  const done = () => ring.remove();
  a.finished.then(done, done);
  return el;
}

/**
 * root 裡名字是 name 的 CSS 動畫還要多久才全部播完（毫秒，沒有就是 0）：主結果等翻牌、爻翻轉播完才亮。
 * 時間從樣式表讀，不在 JS 另外抄一份（改了 CSS 的間隔也會跟著對）。
 */
export function remaining(root, name) {
  let ms = 0;
  if (!root || !root.getAnimations) return ms;
  for (const a of root.getAnimations({ subtree: true })) {
    if (a.animationName !== name || !a.effect) continue;
    ms = Math.max(ms, a.effect.getComputedTiming().endTime - (Number(a.currentTime) || 0));
  }
  return Math.max(0, ms);
}

/**
 * 讀螢幕軟體念一次結果重點（畫面上看不到）。整個 App 共用一個朗讀區，連續兩次同一句也會再念。
 * @param {string} text
 */
export function announce(text) {
  if (!live || !live.isConnected) {
    live = document.createElement('p');
    // 固定代號：版面稽核的放行（docs/qa/design-qa-waivers.csv）和 E2E 都靠它找到這一塊
    live.id = 'sr-announce';
    live.className = 'visually-hidden';
    live.setAttribute('aria-live', 'polite');
    document.body.append(live);
  }
  clearTimeout(clearTimer);
  live.textContent = '';
  // 先清空、下一格再寫：同一句字直接再寫一次，讀螢幕軟體會當作沒變不念
  requestAnimationFrame(() => {
    live.textContent = text;
    // 念完就清掉：留著的話，VoiceOver 一路往下滑到頁尾會再念到舊結果，換到別的分頁（塔羅抽完去樂透）也還念得到上一頁的結論。
    // 清空不會被念出來（polite 只念新加的字）。至少留 7 秒；長的（凱爾特十字 10 張牌）照字數用慢的語速估（一個字 0.3 秒），
    // 不賭清空會不會打斷念到一半的話
    clearTimer = setTimeout(() => { live.textContent = ''; }, Math.max(7000, text.length * 300));
  });
}
