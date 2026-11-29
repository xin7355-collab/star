// 每張卡自動加「看不懂的名詞」：卡片裡用到的命理術語（財星、喜用、化忌、三方四正…）一次列出白話。
// 使用者回饋（2026-11-29）：「敘述都沒有講清楚，感覺在唸標題」——文案稽核找到 121 張卡用了術語卻沒有解釋。
// 一張一張補會漏、新的卡也會再漏，所以在畫面層統一做：任何一張卡畫好或內容換掉，就重新比對一次。
// 位置固定在卡片標題正下方（每張卡同一個地方找得到說明），預設收起來，不搶內容；
// 不寫個數：一張卡二十幾個名詞時，「25 個」看起來很嚇人，反而不想點。

import { h } from './dom.js';
import { termsIn } from '../core/glossary.js';

// 這些地方的字不算：圖表裡的小標籤、選單選項、按鈕、輸入框，以及名詞表自己
const SKIP = 'svg, select, option, button, input, textarea, script, style, details.glossary, [data-no-glossary]';

function cardText(card) {
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  let out = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out += `${n.nodeValue} `;
  return out;
}

/** 比對一張卡用到的術語，放上（或更新、拿掉）名詞白話；術語沒變就不動（打開的狀態保留） */
export function attachGlossary(card) {
  if (!card.isConnected || card.matches('[data-no-glossary]')) return;
  const old = card.querySelector(':scope > details.glossary');
  const terms = termsIn(cardText(card));
  const key = terms.map((t) => t.term).join('、');
  if (old && old.dataset.key === key) return;
  const wasOpen = !!(old && old.open);
  if (old) old.remove();
  if (!terms.length) return;
  const box = h('details', { class: 'more glossary', 'data-key': key, open: wasOpen },
    h('summary', { text: '看不懂的名詞？點開看白話' }),
    h('dl', { class: 'gloss' }, terms.map((t) => [h('dt', { text: t.term }), h('dd', { text: t.text })])));
  const head = card.querySelector(':scope > .card-head');
  if (head) head.after(box); else card.prepend(box);
}

/** 盯著整個 App：卡片新增或內容改變時，下一個畫面更新前重新比對（同一張卡一次只算一次） */
export function watchGlossary(root) {
  const pending = new Set();
  let raf = 0;
  const flush = () => {
    raf = 0;
    for (const c of pending) attachGlossary(c);
    pending.clear();
  };
  const queue = (el) => {
    if (!el || el.nodeType !== 1) return;
    if (el.closest('details.glossary')) return; // 名詞表自己的變化不用再算
    const card = el.closest('section.card');
    if (card) pending.add(card);
    if (el.querySelectorAll) el.querySelectorAll('section.card').forEach((c) => pending.add(c));
  };
  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      queue(m.target.nodeType === 1 ? m.target : m.target.parentElement);
      for (const n of m.addedNodes) queue(n);
    }
    if (pending.size && !raf) raf = requestAnimationFrame(flush);
  });
  obs.observe(root, { childList: true, subtree: true, characterData: true });
  root.querySelectorAll('section.card').forEach((c) => pending.add(c));
  if (pending.size) raf = requestAnimationFrame(flush);
  return obs;
}
