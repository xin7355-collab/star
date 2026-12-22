// 「老師說」：把一頁的結論合成一段白話，像老師當面講：先一句總結，再分幾段（什麼時候做、要小心、開運、接下來…）。
// 2026-12-13 使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」「平時我要的是老師說的結果」。
// 以前今日 8 張卡各講各的（吉時表、要注意、偏財、幸運小物…），同一件事要在三張卡之間拼起來；
// 現在各頁的 core 模組（today-story.js 這類純函式，可在 Node 測試）先合好字，這裡只負責畫。
// 推算過程（命盤、分數依據、術語）收進 ui/fold.js 的「看推算過程」。

import { h } from './dom.js';

const TONE = { good: 'tone-good', bad: 'tone-bad', info: 'tone-info' };

/**
 * 一段一段的白話。每段開頭一個粗體小標，滑過去一眼找得到「要小心」「吉時與方位」；沒有字的段落不畫（不留空的小標）。
 * @param {{label?:string, lead?:string, paras?:({k?:string, text:string, tone?:string}|null)[], gap?:string}} story
 *   label：放在別的卡裡時（今日的分數卡）上面的小字「老師說今天」，讓人知道下面是老師的話
 *   gap：沒填出生時間少看了什麼（core/data-gap.js），放在最後一行小字；不是老師的話，朗讀、圖卡不唸
 */
export function storyBody({ label = '', lead = '', paras = [], gap = '' } = {}) {
  const list = (paras || []).filter((p) => p && p.text);
  return h('div', { class: 'story-body' },
    label ? h('p', { class: 'kicker story-label', text: label }) : null,
    lead ? h('p', { class: 'story-lead', text: lead }) : null,
    list.map((p) => h('p', { class: `story-p ${TONE[p.tone] || 'tone-info'}` },
      p.k ? h('b', { class: 'story-k', text: p.k }) : null,
      h('span', { text: p.text }))),
    gap ? h('p', { class: 'muted fine data-gap', text: gap }) : null);
}

