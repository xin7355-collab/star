// 人體圖：九個中心、接通的通道、啟動的閘門。座標和要畫什麼在 js/core/bodygraph.js，這裡只管畫和點。
// 圖本身是一張圖片（role=img，念得出整張圖在講什麼）；點中心用疊在上面的真按鈕，不是點 SVG 的形狀：
// 讀螢幕軟體、鍵盤都用得到，點得到的範圍是整個方框，三角形的尖角旁邊也點得中。

import { h, s } from './dom.js';
import { legible } from './svg-fit.js';
import { playWhenVisible } from './motion.js';
import { CENTERS } from '../core/human-design.js';
import { GATE_AT, GATE_R, SHAPES, VIEW, WIRE_OF, boxOf, pathOf } from '../core/bodygraph.js';
import { CENTER_SAY } from '../core/hd-texts.js';
import { CENTER_STATE } from '../core/hd-master.js';

const at = ([x, y]) => ({ x, y });

/**
 * @param {ReturnType<import('../core/bodygraph.js').figureOf>} fig 要畫什麼
 * @param {{label:string, onCenter:(id:string)=>void}} o label：整張圖念出來的那一句
 * @returns {{el:HTMLElement, mark:(o:{center?:string, gates?:number[]})=>void}} mark：現在看的是哪個中心或哪條通道，圖上跟著亮
 */
export function bodygraph(fig, { label, onCenter }) {
  const wires = fig.gates.map(({ gate, side }, i) => {
    const d = pathOf(WIRE_OF[gate]);
    // 兩邊都啟動的：設計的紅線上再疊一條人格的虛線，不靠第三種顏色
    return s('g', { class: `hd-wire ${side}`, 'data-gate': gate, style: { '--i': i } }, s('path', { d }), side === 'both' ? s('path', { class: 'over', d }) : null);
  });
  const shapes = CENTERS.map(({ id }) => s('path', { class: `hd-center ${fig.centers[id]}`, 'data-center': id, d: pathOf(SHAPES[id].points, true) }));
  const svg = legible(s('svg', { viewBox: `0 0 ${VIEW.w} ${VIEW.h}`, class: 'hd-map', role: 'img', 'aria-label': label },
    s('path', { class: 'hd-track', d: Object.values(WIRE_OF).map((w) => pathOf(w)).join('') }),
    wires,
    shapes,
    CENTERS.map(({ id }) => s('text', { class: `hd-name ${fig.centers[id]}`, ...at(SHAPES[id].label), text: CENTER_SAY[id].short })),
    fig.gates.map(({ gate, side }) => s('g', { class: `hd-gate ${side}`, 'data-gate': gate },
      s('circle', { cx: GATE_AT[gate][0], cy: GATE_AT[gate][1], r: GATE_R }),
      s('text', { ...at(GATE_AT[gate]), dy: '0.36em', text: gate })))));
  const hits = CENTERS.map(({ id, name }) => h('button', {
    type: 'button', class: 'hd-hit', style: boxOf(id), 'data-center': id, 'aria-pressed': 'false', 'aria-label': `${name}中心：${CENTER_STATE[fig.centers[id]]}`, onclick: () => onCenter(id),
  }));
  const mark = ({ center = '', gates = [] }) => {
    for (const el of shapes) el.classList.toggle('on', el.dataset.center === center);
    for (const el of hits) el.setAttribute('aria-pressed', String(el.dataset.center === center));
    for (const el of wires) el.classList.toggle('on', gates.includes(Number(el.dataset.gate)));
  };
  return { el: h('div', { class: 'hd-figure' }, playWhenVisible(svg), hits), mark };
}
