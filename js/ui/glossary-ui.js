// 每張卡自動附「名詞白話」：卡片裡用到的命理術語（財星、喜用、化忌、三方四正…）一次列出白話。
// 使用者回饋（2026-11-29）：「敘述都沒有講清楚，感覺在唸標題」——文案稽核找到 121 張卡用了術語卻沒有解釋。
// 一張一張補會漏、新的卡也會再漏，所以在畫面層統一做：任何一張卡畫好或內容換掉，就重新比對一次。
//
// 第二次介面健檢（P4-1）：第一版是一整行「看不懂的名詞？點開看白話」放在每張卡最上面，今日頁就出現 7 次，
// 沒有標題的卡還排在標題前面（第一次打開時，「輸入你的生日」上面第一行就是它）。改成：
// - 有卡片標題的卡：標題右邊一個小按鈕「名詞白話」，點了在標題下面展開；沒有卡片標題的卡放在最下面。
// - 術語只出現在某個摺疊裡的卡（今日分數卡的「這個分數怎麼來的」）：在那個摺疊加 data-gloss-here，按鈕放進摺疊的最後，
//   第一屏的分數卡不多一顆按鈕，打開看分數怎麼來時名詞就在旁邊。
// - 表單、命盤工具選單不放（data-no-glossary）。
// - 不寫個數：一張卡二十幾個名詞時「25 個」看起來嚇人，反而不想點。

import { h } from './dom.js';
import { termsIn } from '../core/glossary.js';

// 這些地方的字不算：圖表裡的小標籤、選單選項、按鈕、輸入框，以及名詞白話自己
const SKIP = 'svg, select, option, button, input, textarea, script, style, .gloss-panel, [data-no-glossary]';
let seq = 0;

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
  // 只找屬於這張卡的（卡片裡如果還包著別張卡，不能動到那張卡的名詞白話）
  const own = (sel) => [...card.querySelectorAll(sel)].find((el) => el.closest('section.card') === card) || null;
  const here = own('[data-gloss-here]');
  const oldBtn = own(':scope > .card-head > .gloss-btn, .gloss-foot > .gloss-btn');
  const oldPanel = own(':scope > .gloss-panel, .gloss-foot > .gloss-panel');
  const terms = termsIn(cardText(card));
  const key = terms.map((t) => t.term).join('、');
  if (oldBtn && oldBtn.dataset.key === key) return;
  const wasOpen = !!(oldBtn && oldBtn.getAttribute('aria-expanded') === 'true');
  if (oldBtn) oldBtn.remove();
  if (oldPanel) oldPanel.remove();
  own('.gloss-foot')?.remove();
  if (!terms.length) return;
  seq += 1;
  const id = `gloss-${seq}`;
  const panel = h('div', { class: 'gloss-panel', id, hidden: !wasOpen },
    h('dl', { class: 'gloss' }, terms.map((t) => [h('dt', { text: t.term }), h('dd', { text: t.text })])));
  const btn = h('button', {
    type: 'button', class: 'gloss-btn', 'data-key': key, 'aria-expanded': String(wasOpen), 'aria-controls': id,
    'aria-label': '看不懂的名詞：點開看白話', text: '名詞白話',
    onclick: () => { const open = btn.getAttribute('aria-expanded') !== 'true'; btn.setAttribute('aria-expanded', String(open)); panel.hidden = !open; },
  });
  const head = card.querySelector(':scope > .card-head');
  if (here) {
    here.append(h('div', { class: 'gloss-foot' }, btn, panel));
  } else if (head) {
    head.append(btn);
    head.after(panel);
  } else {
    card.append(h('div', { class: 'gloss-foot' }, btn, panel));
  }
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
    if (el.closest('.gloss-panel, .gloss-btn, .gloss-foot')) return; // 名詞白話自己的變化不用再算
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
