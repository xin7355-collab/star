// 各系統依據清單（今日「這個分數怎麼來的」、偏財依據、工作、解惑共用）。
// 2026-12-18 從 widgets.js 分出來：今日最上面那張卡只用到這一個，其他元件（吉時條、彩球、時間軸）改成打開推算過程才下載，
// 留在 widgets.js 會讓首次開啟為了這幾行多下載整個檔。

import { h } from './dom.js';

/** 各系統依據（{system, delta?, text, note?}），系統名稱用色塊標出；note 是不影響分數的補充，排在下一行、顏色淡一點 */
export function partsList(parts) {
  return h('ul', { class: 'reasons' }, parts.map((p) => h(
    'li',
    { class: p.delta === null || p.delta === undefined ? 'tone-info' : p.delta >= 0 ? 'tone-good' : 'tone-bad' },
    h('span', { class: `sys sys-${p.system.replace('本命', '')}`, text: p.system }),
    h('span', { text: `${p.text}${p.delta ? `（${p.delta > 0 ? '+' : ''}${p.delta}）` : ''}` }),
    p.note ? h('div', { class: 'hint', text: p.note }) : null,
  )));
}
