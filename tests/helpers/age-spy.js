// 年紀表的記錄器：tests/tot-tables.test.js 把各檔引入的 js/core/age.js 換成這一份。
// 內容全部照轉，只多記下 withTot 做出來的每一張表——那些表多半不匯出，從外面讀不到；
// 改 age.js 的原始碼來記會讓覆蓋率對不上行號，所以用轉接、不動原檔。
import { withTot as build } from '../../js/core/age.js';

export * from '../../js/core/age.js';

/** 每一張表：at 是定義的地方（core/檔名.js:行:欄），table 是補好學齡前的結果 */
export const TABLES = [];

export function withTot(t) {
  const table = build(t);
  const at = new Error().stack.split('\n')[2].replace(/^.*\/js\//, '').replace(/\)$/, '');
  TABLES.push({ at, table });
  return table;
}
