// 一個月、一年的答案：八字＋紫微（等級和把握的判法在 levels.js，這裡只算兩家各自的方向）。
// 要有紫微命盤（出生時間、性別）才看得到兩家；只有八字時最多到「偏順」「偏守」，畫面要講清楚只有一家。
//
// 「這個月」「這一年」是同一個干支月、干支年：八字從節氣、立春換，紫微從農曆初一、正月初一換，差幾天到幾星期。
// 兩家各照自己的換期算的話，交界那幾天會拿八字的這個月去比紫微的上個月，所以這裡固定比同一個干支。

import { ganzhiTone, liunian, yearGanZhi, liChunYear, ZHI } from './bazi.js';
import { yearWarnings, monthWarnings, toneSumOf } from './warnings.js';
import { flowReading } from './ziwei-flow.js';
import { addDays } from './date.js';
import { combine, sideOf, baziSide } from './levels.js';

/** 八字的一年。ln：liunian 的那一年；warnings：yearWarnings 的結果（時間軸已經算過就傳進來） */
export const baziYear = (bazi, ln, warnings = yearWarnings(bazi, ln, { toneSum: toneSumOf(ln) })) => baziSide(ln.tone, warnings);

/** 八字的一個節氣月。warnings：monthWarnings 的結果 */
export const baziMonth = (bazi, ganzhi, warnings) => baziSide(ganzhiTone(bazi, ganzhi), warnings);

const at = (zhi) => (ZHI.indexOf(zhi) + 10) % 12; // 紫微的宮從寅宮（0）數起
/**
 * 紫微某一年、某個月的命宮在哪一宮、四化是哪四顆星，只靠本命盤推出來，不用逐月叫 iztro（一次 6 毫秒，30 年要好幾秒）：
 * 流年的命宮在太歲那一宮；流月照〈安斗君訣〉：從太歲宮逆數到生月、再順數到生時，就是正月，之後一月一宮；
 * 四化看那一年、那個月的天干。單元測試逐月和 iztro 比對。
 * @param z buildZiwei 的結果；yearGz：流年干支；monthGz：流月干支（節氣月和農曆月同一個月建：寅月＝正月）
 */
export function flowAt(z, yearGz, monthGz = null) {
  const y = at(yearGz[1]);
  if (!monthGz) return { index: y, stemBranch: yearGz, mutagen: z.mutagenTable[yearGz[0]] };
  return { index: (y - at(z.soulBranch) + at(monthGz[1]) + 12) % 12, stemBranch: monthGz, mutagen: z.mutagenTable[monthGz[0]] };
}

/** 紫微的方向：化祿進命宮 +1、化忌進命宮 -1（這段時間的命宮或本命命宮），兩個都進就是好壞都有 */
export function ziweiSpan(z, flow, opt) {
  const r = flowReading(z, flow, opt);
  const items = [];
  if (r.into.lu) items.push({ k: '化祿', star: r.mutagens[0].star, v: 1 });
  if (r.into.ji) items.push({ k: '化忌', star: r.mutagens[3].star, v: -1 });
  return { ...sideOf({ system: '紫微', items }), reading: r };
}

/**
 * 某一年的答案（立春換年的那個干支年）。
 * @param {number} year 西元年
 * @param {{bazi?:object|null, ziwei?:object|null, ln?:object, warnings?:object[], aid?:object[], life?:string}} o
 *   ziwei：排好的命盤（多胞胎傳借宮後的），沒有出生時間、性別就是 null；ln、warnings：已經算過的流年和預警，不重算；
 *   aid：參考的那幾家（sideOf 的結果，role 是 aid），照列、不影響等級
 */
export function verdictOfYear(year, { bazi = null, ziwei = null, ln = null, warnings, aid = [], life = 'work' }) {
  const sides = [];
  if (bazi && bazi.ok) sides.push(baziYear(bazi, ln || liunian(bazi, [year])[0], warnings));
  if (ziwei && ziwei.ok) sides.push(ziweiSpan(ziwei, flowAt(ziwei, yearGanZhi(year)), { unit: '這一年', life }));
  return combine([...sides, ...aid]);
}

/**
 * 某個節氣月的答案。
 * @param {{start:{y,m,d}, ganzhi:string}} month 節氣月的第一天和月干支
 * @param o 和 verdictOfYear 一樣
 */
export function verdictOfMonth({ start, ganzhi }, { bazi = null, ziwei = null, warnings = null, aid = [], life = 'work' }) {
  const sides = [];
  if (bazi && bazi.ok) sides.push(baziMonth(bazi, ganzhi, warnings || monthWarnings(bazi, { ganzhi, start })));
  // 寅月從立春那天開始，用隔天判斷才不會算成上一年
  if (ziwei && ziwei.ok) sides.push(ziweiSpan(ziwei, flowAt(ziwei, yearGanZhi(liChunYear(addDays(start, 1))), ganzhi), { unit: '這個月', life }));
  return combine([...sides, ...aid]);
}
