// 看別人的盤時，把分頁上的「你」換成名字（規則 core/you-name.js；為什麼見 .claude/rules/who-voice.md）。
// 之後才畫出來的內容（懶載、按「分析」、打開摺疊）也會換；data-viewer 整塊不換（裡面的「你」是看的人）。
// 記住原文：換人看時從原文重換，不會留著上一個人的名字。在回呼裡同步換，畫面不會先閃「你」。
import { youTo } from '../core/you-name.js';

const SKIP = '[data-viewer], script, style, textarea, [contenteditable]';
const ATTRS = ['aria-label', 'title'];

export function watchYou(root, getWho) {
  const texts = new WeakMap();
  const attrs = new WeakMap();
  // 只看這個範圍裡面的：每個人的卡片會放進「我需要的人」（整塊 data-viewer），卡片自己另外掛一份
  const skipped = (el) => { const s = el && el.closest(SKIP); return !!s && root.contains(s); };
  // 字還是上次換的樣子就從原文重換；被程式改過，現在的字就是新的原文
  const fixText = (n, who) => {
    const rec = texts.get(n);
    const src = rec && n.data === rec.out ? rec.src : n.data;
    const out = youTo(src, who);
    if (out !== n.data) n.data = out;
    if (out !== src) texts.set(n, { src, out });
    else texts.delete(n);
  };
  const fixAttr = (el, name, who) => {
    const v = el.getAttribute(name);
    let m = attrs.get(el);
    const rec = m && m.get(name);
    if (v === null) return void (rec && m.delete(name));
    const src = rec && v === rec.out ? rec.src : v;
    const out = youTo(src, who);
    if (out !== v) el.setAttribute(name, out);
    if (out !== src) {
      if (!m) attrs.set(el, (m = new Map()));
      m.set(name, { src, out });
    } else if (rec) m.delete(name);
  };
  const walk = (node, who) => {
    if (node.nodeType === 3) return void (skipped(node.parentElement) || fixText(node, who));
    if (node.nodeType !== 1 || skipped(node)) return;
    const w = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeType === 1 && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = w.currentNode; n; n = w.nextNode()) {
      if (n.nodeType === 3) fixText(n, who);
      else for (const a of ATTRS) if (n.hasAttribute(a)) fixAttr(n, a, who);
    }
  };

  let last = getWho();
  const obs = new MutationObserver((muts) => {
    const who = getWho();
    if (who !== last) {
      last = who;
      walk(root, who);
    } else if (who !== '你') {
      for (const m of muts) {
        if (m.type === 'childList') {
          for (const n of m.addedNodes) if (n.isConnected) walk(n, who);
        } else if (m.target.isConnected) {
          if (m.type === 'characterData') walk(m.target, who);
          else if (!skipped(m.target)) fixAttr(m.target, m.attributeName, who);
        }
      }
    }
    // 自己換字產生的紀錄丟掉，不再進來一次
    obs.takeRecords();
  });
  obs.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  if (last !== '你') walk(root, last);
  return obs;
}
