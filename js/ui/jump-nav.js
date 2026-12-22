// 長頁面的「跳到」標籤和回到頂端（第二次介面健檢 P5-1、P8-1）：
// 在 iPhone 13 上量到人生時間軸要滑 13.4 屏、開運佈置 12.8、瑪雅 11.1、八字 10.5，連今日都要 8.1 屏；
// 想找某一段只能一直往下滑、滑過頭再滑回來。每頁最上面列出這一頁有哪幾張卡，點了直接捲到那張。

import { h, fill, s as svg } from './dom.js';
import { scrollToEl, reducedMotion } from './motion.js';

const titleOf = (card) => ((card.querySelector(':scope > .card-head h2, :scope > h2') || {}).textContent || '').trim();
const isCard = (el) => el.matches('section.card');

/**
 * 這一頁現在有哪些有標題的卡。卡也可以包在外框裡（外框的下一層），例如工作的老師總評、深入說明、綜合推薦，
 * 時辰不確定的兩張對照：外框跟著選擇重畫，裡面的卡會整張換掉，也可能多一張、少一張。
 * 以前只收直接放在頁面上的卡，12/8 盤點量到工作頁 6 張卡只有 3 張進「跳到」，漏掉的正好是最長的三張。
 * 「看推算過程」摺疊上列的標題也用這個（ui/fold.js），兩邊寫的才會一致。
 */
export const cardsIn = (list) => list.flatMap((el) => (isCard(el) ? [el] : [...el.querySelectorAll(':scope > section.card')]))
  .map((card) => ({ card, title: titleOf(card) }))
  .filter((x) => x.title);

function go(card) {
  scrollToEl(card);
  // 讀螢幕軟體也跟著到那一段：焦點移到那張卡的標題（標題本來不能聚焦，臨時給 tabindex）
  const head = card.querySelector('h2');
  if (head) { head.setAttribute('tabindex', '-1'); head.focus({ preventScroll: true }); }
}

/**
 * 一排可以左右滑的標籤（class 要有 jump-chip）。用鍵盤（或 iPad 外接鍵盤、讀螢幕軟體）一個一個往右移時，把那顆完整捲進來：
 * Chrome 看到標籤還露出幾 px 就當作「看得到」不捲，焦點會停在看不到的地方（design-qa 量到的 FOCUS_OBSCURED，WCAG 2.4.11）
 */
export const slideRow = (chips = []) => h('div', { class: 'jump-row', onfocusin: (e) => { if (e.target.classList.contains('jump-chip')) e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }, chips);

/**
 * 一頁裡每張有標題的卡做一個標籤（3 張以上才放，太少不需要；外框裡的卡會變多的，先藏著、夠 3 張再出來）。
 * @param {Element[]} cards 這一頁的卡片或卡片的外框（依畫面順序）
 * @param {{name?:string}} o name：標題開頭的「某某的」拿掉（「我的八字」→「八字」），標籤短一點
 */
export function jumpNav(cards, { name = '' } = {}) {
  const list = cards.filter((c) => c && c.nodeType === 1);
  const boxes = list.filter((el) => !isCard(el));
  let items = cardsIn(list);
  if (items.length < 3 && !boxes.length) return null;
  const strip = (t) => (name && t.startsWith(`${name}的`) ? t.slice(name.length + 1) : t);
  const row = slideRow();
  // 點的時候才拿 items[i]：外框重畫後 items 換成新的卡，記住舊的卡的話點了不會動（舊卡已經不在頁面上）
  const paint = () => fill(row, items.map((x, i) => h('button', { type: 'button', class: 'jump-chip', text: strip(x.title), onclick: () => go(items[i].card) })));
  paint();
  // 還不到 3 張的先藏起來：工作頁的摺疊沒填工作時只有兩張，選了工作才多出「選項比一比」「本事能去哪裡」（V2 U7）
  const nav = h('nav', { class: 'jump', 'aria-label': '這一頁有哪些段落', hidden: items.length < 3 }, h('span', { class: 'jump-label', text: '跳到' }), row);
  if (boxes.length) {
    const sig = () => items.map((x) => x.title).join('\n');
    // 外框換內容時重新點名：標題一樣只換掉記住的卡（標籤不重畫，橫向捲到一半的位置不會跳回去）
    const mo = new MutationObserver(() => {
      const before = sig();
      items = cardsIn(list);
      nav.hidden = items.length < 3;
      if (sig() !== before) paint();
    });
    boxes.forEach((el) => mo.observe(el, { childList: true }));
  }
  return nav;
}

/**
 * 全 App 一個「回到頂端」：滑超過兩屏、而且是往上滑（想回去）時才出現，往下滑（在讀）就收起來。
 * 一直顯示的話，固定在右下角的按鈕會蓋住卡片右邊的字（實測十神關係圖的圖例、圖下的說明被蓋住）；
 * iPhone Safari 的工具列也是這樣：往上滑才出來。滑最底時不會蓋到最後一張卡（app.css 的 body 底部多留了按鈕的高度）。
 */
export function mountToTop() {
  const btn = h('button', { type: 'button', class: 'to-top', 'aria-label': '回到頂端', hidden: true, onclick: () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }) });
  btn.append(svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true' },
    svg('path', { d: 'M12 5l-7 7m7-7l7 7M12 5v14', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  document.body.append(btn);
  let raf = 0;
  // 累積同一個方向滑了多少才切換（24px）：手指慢慢拖或 iPhone 回彈的幾 px 不會讓按鈕一直閃
  let anchor = window.scrollY;
  // 有焦點的元素（外接鍵盤、讀螢幕軟體移過去的，或正在填的欄位）在按鈕的位置上時，按鈕不出來、出來了就收起：
  // 固定在右下角的按鈕會整個蓋住那裡的小元素（WCAG 2.4.11）。2026-12-20 CI：工作頁「跳到」第 5 顆只在列裡橫向捲到右下角，
  // 頁面沒有上下捲，按鈕照舊亮著把它蓋住。iPhone 點按鈕不會把焦點給按鈕，點一般按鈕不受影響
  const coversFocus = () => {
    const a = document.activeElement;
    if (!a || a === document.body || a === btn || btn.hidden) return false;
    const r = a.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
  };
  const update = () => {
    raf = 0;
    const y = window.scrollY;
    if (y < window.innerHeight * 2) { btn.hidden = true; anchor = y; return; }
    if (y - anchor <= -24) { btn.hidden = false; btn.hidden = coversFocus(); anchor = y; } else if (y - anchor >= 24) { btn.hidden = true; anchor = y; }
  };
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  // 焦點移過去不一定會上下捲（像上面那顆只在列裡橫向捲），等不到捲動事件：焦點一換就看一次，
  // 等下一格畫面再量（focusin 在瀏覽器把元素捲進畫面之前就發出）
  document.addEventListener('focusin', () => { if (!btn.hidden) requestAnimationFrame(() => { if (coversFocus()) btn.hidden = true; }); });
  update();
  return btn;
}
