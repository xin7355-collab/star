// 捲到某一段（#232 找功能；命盤換工具後要捲到的卡也用這個）。
// 只捲一次常停錯地方：分頁和工具是非同步畫的，目標可能還沒出現；出現後上面的卡陸續畫完，又把它往下推。
// 這裡每一格畫面看一次：還沒出現就等，位置變了就再捲，穩定一下才停；逾時、或使用者自己滑、點、按鍵、改選單就停，不跟人搶。
// 位置用排版位置（offsetTop），不用 getBoundingClientRect：卡片進場動畫會位移 16px，量到動畫中的位置會停偏。

// 改選單、打字也算：換人、換工具會整頁重畫，同一個 id 已經是另一個人的那一段，
// 繼續追會把它打開（換人時本來收著），使用者再點一下反而收起來（#232 驗證時重現）
const USER = ['touchstart', 'wheel', 'keydown', 'pointerdown', 'input', 'change'];
let cancelLast = null;

// 從頁面最上面到這個元素的排版距離（不含 transform）
function docTop(el) {
  let y = 0;
  for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
  return y;
}

// 收起來的外層 details 都打開，自己是 details 也打開（例如「顯示與動畫」、紫微 12 宮放大說明）
function openAround(el) {
  for (let n = el; n; n = n.parentElement) if (n.tagName === 'DETAILS' && !n.open) n.open = true;
}

// 摺疊上的 data-holds 列著打開後會有哪些 id：收著的就打開（打開才開始做卡）
function holderOf(id) {
  for (const d of document.querySelectorAll('details[data-holds]')) {
    if (!d.open && d.dataset.holds.split(' ').includes(id)) d.open = true;
  }
}

// 讀螢幕軟體也跟著到那一段：焦點移到標題（和「跳到」一樣；標題本來不能聚焦，臨時給 tabindex）。
// 目標本身就是 summary（例如「備份與隱私」）時給它自己
function focusHead(el) {
  const head = el.tagName === 'DETAILS' ? el.querySelector(':scope > summary') : el.tagName === 'SUMMARY' ? el : el.querySelector('h2, h3');
  if (!head) return;
  if (head.tagName !== 'SUMMARY') head.setAttribute('tabindex', '-1');
  head.focus({ preventScroll: true });
}

/**
 * 捲到 id 那一段，畫面頂端扣掉固定標題（html 的 scroll-padding-top）。
 * @param {string} id
 * @param {{wait?:number, settle?:number, max?:number, onMissing?:()=>void}} o
 *   wait：等目標出現最多幾毫秒；settle：位置多久沒變就算穩定；max：出現後最多再追幾毫秒；
 *   onMissing：等不到目標時呼叫（例如缺出生時間，那一段不會畫出來），讓呼叫的人告訴使用者，不默默停在最上面
 * @returns {Promise<boolean>} 有沒有捲到（使用者中途自己動手、或等不到目標是 false）
 */
export function scrollToSection(id, { wait = 6000, settle = 400, max = 3000, onMissing = null } = {}) {
  if (cancelLast) cancelLast();
  return new Promise((resolve) => {
    const t0 = performance.now();
    let found = 0;
    let goal = null;
    let since = 0;
    let done = false;
    const finish = (ok, el) => {
      if (done) return;
      done = true;
      if (cancelLast === cancel) cancelLast = null;
      USER.forEach((t) => window.removeEventListener(t, cancel, true));
      if (ok && el) focusHead(el);
      resolve(ok);
    };
    const cancel = () => finish(false);
    cancelLast = cancel;
    USER.forEach((t) => window.addEventListener(t, cancel, { capture: true, passive: true }));
    const tick = (now) => {
      if (done) return;
      const el = document.getElementById(id);
      if (el) openAround(el);
      // 打開才做卡的摺疊（ui/fold.js 的 lazyFold，例如運勢的吉時表）：卡還沒做出來，先打開它，下一格就等得到
      else holderOf(id);
      if (el && el.getClientRects().length) {
        if (!found) found = now;
        const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        const room = document.documentElement.scrollHeight - window.innerHeight;
        const want = Math.max(0, Math.min(docTop(el) - pad, room));
        // 目標的位置變了（上面的卡畫完）、或有別的程式把頁面捲走（換分頁會先捲回頂端）：再捲一次
        if (goal === null || Math.abs(want - goal) > 1 || Math.abs(window.scrollY - want) > 1) {
          // 兩個參數的寫法：舊版 iPhone Safari 不認得 behavior: 'instant'，會整個丟錯（CSS 沒有設平滑捲動，本來就是直接跳）
          window.scrollTo(0, want);
          goal = want;
          since = now;
        } else if (now - since >= settle || now - found >= max) {
          finish(true, el);
          return;
        }
      } else if (now - t0 >= wait) {
        finish(false);
        if (onMissing) onMissing();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
