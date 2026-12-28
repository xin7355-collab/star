// 「整本報告」的測試共用：照 App 的路徑（人生專題、綜合解讀同一份 → career-of.js 的工作頁計算 → report.js）排出一個虛構人物的報告。
import { buildReport } from '../../js/core/report.js';
import { careerOf, workOf } from '../../js/views/career-of.js';
import { overviewOf } from './overview.js';

/**
 * @param {object} p helpers/overview.js 的 WHO 裡的一位，或 helpers/people.js 的 crowd 加上 name
 * @returns {Promise<object>} overviewOf 的全部，加上 cr（工作頁的計算）、report（寫名字的）、hidden（匿名的）、
 *   make(o)：換掉 buildReport 的某一項再排一次
 */
export async function reportOf(p, today) {
  const o = await overviewOf(p, today);
  const { person, input, opts, prof, C, synOf } = o;
  const cr = await careerOf(person, prof, input, opts);
  const make = (more = {}) => buildReport({ p: person, input, opts, prof, C, synOf, workOf: (name) => workOf(cr, person, name), ...more });
  return { ...o, cr, make, report: make(), hidden: make({ anon: true }) };
}
