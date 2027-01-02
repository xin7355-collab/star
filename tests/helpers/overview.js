// 「一張圖看完」的測試共用：照 App 的路徑（views/profile.js 的 loadProfile、topicsOf → synthesis → overview）排出一個虛構人物的圖卡資料。
// 為什麼不自己湊假資料：圖上每一句都要和頁面是同一個答案，假資料測不到「換了一份輸入」這種錯。
import { buildOverview } from '../../js/core/overview.js';
import { buildNatal } from '../../js/core/natal.js';
import { synthesize } from '../../js/core/synthesis.js';
import { lateInYear, lifeAt } from '../../js/core/age.js';
import { callOf } from '../../js/core/you-name.js';
import { loadProfile, topicsOf } from '../../js/views/profile.js';
import { PEOPLE, TZ } from './people.js';

const PLACE = { lat: 25.033, lon: 121.565, label: '臺北市' };

/** 圖卡測試用的人：大人、孩子、長輩、少填一兩樣的。name 是稱呼、fullName 是本名 */
export const WHO = {
  小明: { ...PEOPLE.王小明, name: '小明', fullName: '王小明', self: true },
  王小明: { ...PEOPLE.王小明, name: '王小明', fullName: '王小明' },
  林小美: { ...PEOPLE.林小美, name: '林小美', fullName: '林小美' },
  阿傑: { ...PEOPLE.阿傑, name: '阿傑' },
  小寶: { ...PEOPLE.小寶, name: '小寶' },
  小安: { ...PEOPLE.小安, name: '小安' },
  媽媽: { ...PEOPLE.媽媽, name: '媽媽', fullName: '陳美玲' },
  阿嬤: { ...PEOPLE.阿嬤, name: '阿嬤' },
  // 時間、性別都沒填
  阿芳: { date: { y: 1980, m: 11, d: 22 }, time: null, gender: '', name: '阿芳' },
};

/**
 * @param {object} p WHO 裡的一位（或 helpers/people.js 的 crowd，加上 name）
 * @returns {Promise<{spec:object, anon:object, C:object, prof:object, syn:object, input:object, person:object, opts:object, synOf:Function}>}
 *   spec：寫名字的；anon：匿名的；person、opts、synOf：餵給 buildOverview 的那一份（整本報告用同一份，見 helpers/report.js）
 */
export async function overviewOf(p, today) {
  const input = { date: p.date, time: p.time, tz: TZ, place: p.time ? PLACE : null, fold: null, ...(p.timeGuess ? { timeGuess: p.timeGuess } : {}), ...(p.animalYear ? { animalYear: p.animalYear } : {}) };
  const opts = { gender: p.gender, sect: 1, solarTime: false, today, mayaCount: 'dreamspell', ziweiSchool: 'default', ziweiYear: 'normal' };
  const person = { bloodType: '', fullName: '', ...p };
  const prof = await loadProfile({ natalOf: () => buildNatal(input), getSettings: () => ({ twinMethod: 'none' }) }, person, input, opts, {});
  const synOf = (name) => synthesize(prof.reading, { quiz: person.quiz || null, name, year: today.y, birthYear: p.date.y, noHour: !p.time, late: lateInYear(today, { year: today.y }) });
  const C = await topicsOf(person, prof, input, opts);
  const make = (anon) => buildOverview({ p: person, input, opts, prof, C, synOf, anon });
  return { spec: make(false), anon: make(true), C, prof, syn: synOf(callOf(p, lifeAt(p.date.y, today.y))), input, person, opts, synOf };
}
