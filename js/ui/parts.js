// 各系統依據清單（運勢「各系統怎麼看」、偏財依據、工作、解惑共用）。
// 和 widgets.js 分開：工作、解惑只用到這一個，不必為了這幾行多下載吉時條、彩球、時間軸。

import { h } from './dom.js';

/**
 * 各系統依據（{system, delta?, tone?, text, note?}），系統名稱用色塊標出；note 是不影響分數的補充，排在下一行、顏色淡一點。
 * 前面那顆點的顏色照 delta 的加減；沒有加減分的可以直接給 tone（good／bad／info）
 */
export function partsList(parts) {
  return h('ul', { class: 'reasons' }, parts.map((p) => h(
    'li',
    { class: `tone-${p.tone || (p.delta === null || p.delta === undefined ? 'info' : p.delta >= 0 ? 'good' : 'bad')}` },
    h('span', { class: `sys sys-${p.system.replace('本命', '')}`, text: p.system }),
    h('span', { text: `${p.text}${p.delta ? `（${p.delta > 0 ? '+' : ''}${p.delta}）` : ''}` }),
    p.note ? h('div', { class: 'hint', text: p.note }) : null,
  )));
}
