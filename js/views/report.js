// 「整本報告」：綜合解讀「一張圖看完」旁邊那顆按鈕做的事。按了才載入、才算（人生專題、工作頁、未來 10 年都要排一次），
// 一頁一頁在手機上畫，包成一個 PDF 檔，不連外。

import { pdfParts } from '../core/pdf.js';
import { buildReport } from '../core/report.js';
import { renderReport } from '../ui/report-pdf.js';
import { careerOf, workOf } from './career-of.js';
import { NO_BAZI, animalNote, topicsOf } from './profile.js';

/**
 * @param {object} ctx app.js 的 ctx
 * @param {{p:object, input:object, opts:object, prof:object, synOf:(name:string)=>object, onPage:(n:number)=>void}} o
 *   前面幾項和 shareOverview 一樣（views/overview.js）；onPage：排好第幾頁，按鈕上寫進度
 */
export async function shareReport(ctx, { p, input, opts, prof, synOf, onPage }) {
  const [C, cr] = await Promise.all([topicsOf(p, prof, input, opts), careerOf(p, prof, input, opts)]);
  const make = (anon) => buildReport({ p, input, opts, prof, C, synOf, workOf: (name) => workOf(cr, p, name), anon });
  const spec = make(false);
  if (!spec) return ctx.toast(NO_BAZI);
  return ctx.share(spec, '', {
    render: renderReport,
    pdf: pdfParts,
    onPage,
    anonymize: () => make(true),
    anonLabel: '匿名：不寫名字和生日，也不附命盤那一頁',
    note: animalNote(p, prof),
  });
}
