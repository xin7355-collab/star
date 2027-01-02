// 「一張圖看完」：綜合解讀老師叮嚀下面那顆按鈕做的事。按了才載入、才算（人生專題、未來 10 年、姓名都要排一次），
// 平常打開綜合解讀不用多等。圖在手機上畫，不連外。

import { buildOverview } from '../core/overview.js';
import { renderOverview } from '../ui/overview-poster.js';
import { NO_BAZI, animalNote, topicsOf } from './profile.js';

/**
 * @param {object} ctx app.js 的 ctx
 * @param {{p:object, input:object, opts:object, prof:object, synOf:(name:string)=>object}} o
 *   prof：這一頁已經排好的命盤；synOf：和老師卡同一套參數的綜合解讀
 */
export async function shareOverview(ctx, { p, input, opts, prof, synOf }) {
  const C = await topicsOf(p, prof, input, opts);
  const make = (anon) => buildOverview({ p, input, opts, prof, C, synOf, anon });
  const spec = make(false);
  if (!spec) return ctx.toast(NO_BAZI);
  return ctx.share(spec, 'reading.png', {
    render: renderOverview,
    anonymize: () => make(true),
    anonLabel: '匿名：不寫名字，也不附命盤圖（那一張看得出生日和時辰）',
    note: animalNote(p, prof),
  });
}
