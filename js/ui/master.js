// 「老師怎麼看」：各工具共用的講解區塊，像命理老師當面講：
// 斷語（一句話）→ 重點（每一點：結論＋為什麼＋怎麼做）→ 化解（做得到的步驟）→ 加分（好的地方怎麼用）→ 搭配看（下一個該看的工具）。
// 結構固定、文案由各工具的 core 模組產生，這裡只負責畫；區塊的順序和樣式全 App 一致，看過一次就知道去哪裡找「怎麼辦」。
//
// 為什麼改成「重點」逐點講（2026-11-29 使用者回饋）：以前斷語是把依據的標籤串成一段（「接不接得住：財星是喜用」），
// 依據再把同一句講一次，讀起來像在唸標題、真正的原因要到依據裡才看得到。現在每一點的原因和做法就寫在那一點底下，
// 依據只放怎麼算出來的細節（收起來）。術語的白話由 ui/glossary-ui.js 在每張卡自動列出。

import { h } from './dom.js';
import { cardHead } from './icons.js';

const TONE = { good: 'tone-good', bad: 'tone-bad', info: 'tone-info' };
const WHY_DEFAULT = '為什麼這樣說';

/**
 * lead：斷語上面要先放的東西（例如配對的「你們現在的關係」切換：斷語和建議都跟著它變，要先選）
 * whyTitle、remedyTitle：小標題（工作的總評講的是「修正你的想法」「怎麼做」，不是化解）
 * points：逐點講的重點 { tone, claim（結論）, because（為什麼，白話的證據）, so（怎麼做） }；
 *   有 points 時，why 是「怎麼算出來的」細節，收在摺疊裡（不和重點重複）
 * @param {{title?:string, sub?:string, badge?:{text:string, cls?:string}|null, verdict:string, lead?:Node[], why?:{tone:string,text:string}[],
 *   points?:{tone?:string, claim:string, because?:string, so?:string}[],
 *   remedies?:{title:string, steps:string[], note?:string}[], boosts?:string[], extra?:Node[], combos?:{label:string, why:string, go:any[]}[],
 *   onGo?:(view:string, opts:object)=>void}} o
 */
/* inline：放在別的卡片裡面（例如瑪雅密碼的摺疊區塊），不再包一層卡片；id 給 design-qa 和捲動定位用 */
export function masterCard({ title = '老師怎麼看', sub = '斷語、原因、化解，一次講清楚', badge = null, verdict, lead = [], points = [], pointsTitle = '重點：為什麼、怎麼做', why = [], remedies = [], boosts = [], extra = [], combos = [], onGo = null, whyTitle = WHY_DEFAULT, remedyTitle = '怎麼化解', boostTitle = '好的地方怎麼用', inline = false, id = null }) {
  const pts = (points || []).filter((p) => p && p.claim);
  return h(
    inline ? 'div' : 'section',
    { class: inline ? 'master master-inline' : 'card master', id },
    cardHead(h, 'sparkle', title, sub),
    lead,
    h('p', { class: 'master-verdict' }, badge ? h('span', { class: `badge ${badge.cls || ''}`, text: badge.text }) : null, badge ? ' ' : null, verdict),
    pts.length ? [
      h('h3', { text: pointsTitle }),
      h('ol', { class: 'points' }, pts.map((p) => h('li', { class: TONE[p.tone] || 'tone-info' },
        h('b', { class: 'pt-claim', text: p.claim }),
        p.because ? h('p', { class: 'pt-line' }, h('span', { class: 'pt-k', text: '為什麼' }), h('span', { text: p.because })) : null,
        p.so ? h('p', { class: 'pt-line' }, h('span', { class: 'pt-k so', text: '怎麼做' }), h('span', { text: p.so })) : null))),
    ] : null,
    // 有逐點的重點時，依據只是「怎麼算出來的」細節：收起來，不和重點搶位置
    why.length && pts.length ? h('details', { class: 'more' }, h('summary', { text: whyTitle === WHY_DEFAULT ? '細節：怎麼看出來的' : whyTitle }), h('ul', { class: 'reasons' }, why.map((w) => h('li', { class: TONE[w.tone] || 'tone-info', text: w.text })))) : null,
    why.length && !pts.length ? [h('h3', { text: whyTitle }), h('ul', { class: 'reasons' }, why.map((w) => h('li', { class: TONE[w.tone] || 'tone-info', text: w.text })))] : null,
    // 化解一項一項收起來（第一項打開）：手機上一張卡太長會找不到後面的「下一步」
    remedies.length ? [
      h('h3', { text: remedyTitle }),
      remedies.map((r, k) => h('details', { class: 'remedy', open: k === 0 },
        h('summary', { text: r.title }),
        h('ol', { class: 'plan' }, r.steps.map((t, i) => h('li', { style: { '--i': String(i) }, text: t }))),
        r.note ? h('p', { class: 'muted small', text: r.note }) : null)),
    ] : null,
    boosts.length ? h('details', { class: 'more' }, h('summary', { text: boostTitle }), h('ul', { class: 'reasons' }, boosts.map((t) => h('li', { class: 'tone-good', text: t })))) : null,
    extra,
    combos.length && onGo ? [
      h('h3', { text: '搭配看，看得更準' }),
      h('ul', { class: 'combos' }, combos.map((c) => h('li', {},
        h('button', { type: 'button', class: 'btn small', text: c.label, onclick: () => onGo(...c.go) }),
        h('span', { class: 'muted small', text: c.why })))),
    ] : null,
  );
}
