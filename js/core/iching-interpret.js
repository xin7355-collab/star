// 起卦結果配上《周易》原文與白話：照《易學啟蒙・考變占》（readingPlan）決定讀哪幾句，
// 每一句附原文、本 App 寫的白話，以及解釋它的傳文（卦辭配彖傳、大象，爻辭配小象）。
// 原文與白話兩個資料檔加起來約 90KB（gzip 約 30KB），只在解惑起卦後才用得到：
// 畫面用 import() 載入這個模組，不放進首次開啟的模組圖（scripts/perf-budget.mjs 量的是那張圖）。

import { ZHOUYI } from './iching-zhouyi-data.js';
import { PLAIN } from './iching-plain.js';
import { hexagramOf, flipLines, readingPlan } from './iching-hexagram.js';

/** 原文、白話從哪裡來（畫面在「依據」那行講一次，不在每一句重複） */
export const SOURCE_NOTE = '原文由三個古本逐字核對，白話是本 App 依傳統讀法寫的；「古人怎麼解釋」裡的彖傳、大象、小象是傳統上附在經文後面的解說（《易傳》）。';

/**
 * 一卦的原文與白話。資料照通行本卦序排，hexagramOf() 的 num 就是第幾卦（tests/iching-zhouyi.test.js 會檢查對得上）
 * @param {{num:number}} hx
 */
export function textsOf(hx) {
  const z = ZHOUYI[hx.num - 1];
  const p = PLAIN[hx.num - 1];
  return {
    name: z[0],
    judgement: z[2],
    tuan: z[3],
    image: z[4],
    lines: z[5],
    lineImages: z[6],
    use: z[7] || null,
    plain: { judgement: p[0], lines: p[1], use: p[2] || null },
  };
}

/**
 * 該讀的每一句：原文、白話、附帶的傳文
 * @param {number[]} lines 本卦六爻（由下往上，1＝陽）
 * @param {Iterable<number>} moving 動爻（第幾爻，1～6）
 * @returns {{plan: object, items: Array<{role:string, hexName:string, title:string, kind:string, main:boolean, quote:string, plain:string, notes:Array<{label:string, why:string, text:string}>}>, main: object}}
 */
export function interpret(lines, moving) {
  const mv = [...new Set(moving)];
  const plan = readingPlan(lines, mv);
  const changed = flipLines(lines, mv);
  const items = plan.read.map((r) => sentence(r, hexagramOf(r.hex === 'base' ? lines : changed)));
  return { plan, items, main: items.find((x) => x.main) || items[0] };
}

function sentence(r, hx) {
  const t = textsOf(hx);
  const head = { role: r.hex === 'base' ? '本卦' : '變卦', hexName: hx.name, title: r.title, kind: r.kind, main: r.main };
  // 用九、用六只有乾、坤有：readingPlan 只會在乾、坤六爻全動時排出 use
  // why：傳文名稱沒學過的人看不懂，標籤旁直接寫它在解釋什麼
  if (r.kind === 'use') return { ...head, quote: t.use[0], plain: t.plain.use, notes: [{ label: '小象', why: '解釋這一句', text: t.use[1] }] };
  if (r.kind === 'line') return { ...head, quote: t.lines[r.pos - 1], plain: t.plain.lines[r.pos - 1], notes: [{ label: '小象', why: '解釋這一爻', text: t.lineImages[r.pos - 1] }] };
  return {
    ...head,
    quote: t.judgement,
    plain: t.plain.judgement,
    notes: [{ label: '彖傳', why: '解釋卦辭', text: t.tuan }, { label: '大象', why: '從卦的景象看該怎麼做', text: t.image }],
  };
}
