// 長頁面的「跳到」標籤和回到頂端（第二次介面健檢 P5-1、P8-1）：
// 在 iPhone 13 上量到人生時間軸要滑 13.4 屏、開運佈置 12.8、瑪雅 11.1、八字 10.5，連今日都要 8.1 屏；
// 想找某一段只能一直往下滑、滑過頭再滑回來。每頁最上面列出這一頁有哪幾張卡，點了直接捲到那張。

import { h, s as svg } from './dom.js';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
const titleOf = (card) => ((card.querySelector(':scope > .card-head h2, :scope > h2') || {}).textContent || '').trim();

/**
 * 一頁裡每張有標題的卡做一個標籤（3 張以上才放，太少不需要）。
 * @param {Element[]} cards 這一頁的卡片（依畫面順序）
 * @param {{name?:string}} o name：標題開頭的「某某的」拿掉（「我的八字」→「八字」），標籤短一點
 */
export function jumpNav(cards, { name = '' } = {}) {
  const items = cards.filter((c) => c && c.nodeType === 1 && c.matches('section.card') && !c.matches('[data-no-jump]'))
    .map((card) => ({ card, title: titleOf(card) }))
    .filter((x) => x.title);
  if (items.length < 3) return null;
  const strip = (t) => (name && t.startsWith(`${name}的`) ? t.slice(name.length + 1) : t);
  return h('nav', { class: 'jump', 'aria-label': '這一頁有哪些段落' },
    h('span', { class: 'jump-label', text: '跳到' }),
    // 用鍵盤（或 iPad 外接鍵盤、讀螢幕軟體）一個一個往右移時，把那顆完整捲進來：Chrome 看到標籤還露出幾 px
    // 就當作「看得到」不捲，焦點會停在看不到的地方（design-qa 量到的 FOCUS_OBSCURED，WCAG 2.4.11）
    h('div', { class: 'jump-row', onfocusin: (e) => { if (e.target.classList.contains('jump-chip')) e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }, items.map((x) => h('button', {
      type: 'button', class: 'jump-chip', text: strip(x.title),
      onclick: () => {
        x.card.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
        // 讀螢幕軟體也跟著到那一段：焦點移到那張卡的標題（標題本來不能聚焦，臨時給 tabindex）
        const head = x.card.querySelector('h2');
        if (head) { head.setAttribute('tabindex', '-1'); head.focus({ preventScroll: true }); }
      },
    }))));
}

/**
 * 全 App 一個「回到頂端」：滑超過兩屏、而且是往上滑（想回去）時才出現，往下滑（在讀）就收起來。
 * 一直顯示的話，固定在右下角的按鈕會蓋住卡片右邊的字（實測十神關係圖的圖例、圖下的說明被蓋住）；
 * iPhone Safari 的工具列也是這樣：往上滑才出來。滑最底時不會蓋到最後一張卡（app.css 的 body 底部多留了按鈕的高度）。
 */
export function mountToTop() {
  const btn = h('button', { type: 'button', class: 'to-top', 'aria-label': '回到頂端', hidden: true, onclick: () => window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }) });
  btn.append(svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true' },
    svg('path', { d: 'M12 5l-7 7m7-7l7 7M12 5v14', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  document.body.append(btn);
  let raf = 0;
  // 累積同一個方向滑了多少才切換（24px）：手指慢慢拖或 iPhone 回彈的幾 px 不會讓按鈕一直閃
  let anchor = window.scrollY;
  const update = () => {
    raf = 0;
    const y = window.scrollY;
    if (y < window.innerHeight * 2) { btn.hidden = true; anchor = y; return; }
    if (y - anchor <= -24) { btn.hidden = false; anchor = y; } else if (y - anchor >= 24) { btn.hidden = true; anchor = y; }
  };
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  update();
  return btn;
}
