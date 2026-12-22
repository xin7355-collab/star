// 老師卡每一點都要標「講的是哪一段時間」（V2 的 L2，js/core/span.js）。接在 lintMaster 裡：每個工具的測試都會跑到，
// 新工具忘了標、或結論寫 2028 年期間卻記成別的年份，當下就紅，不用等到放在一起比才發現。
import { SCALES } from '../../js/core/contract.js';
import { daysInMonth } from '../../js/core/date.js';

const isDate = (d) => !!d && [d.y, d.m, d.d].every(Number.isInteger) && d.m >= 1 && d.m <= 12 && d.d >= 1 && d.d <= daysInMonth(d.y, d.m);
const key = (d) => d.y * 10000 + d.m * 100 + d.d;
/** 文字裡點名的西元年 */
const yearsIn = (t) => [...String(t || '').matchAll(/(?<!\d)(?:19|20|21)\d\d(?!\d)/g)].map((m) => Number(m[0]));

/**
 * @param m 老師解盤的結果（要有 points）
 * @param {{year?:number|null}} o year：卡片的「今年」是哪一年，給了才查寫「今年」的那一點記的是不是那一年
 * @returns {string[]} 問題清單（空的才合格）
 */
export function scaleProblems(m, { year = null } = {}) {
  const bad = [];
  for (const p of m.points || []) {
    const say = (t) => bad.push(`${t}：${p.claim}`);
    const q = p.period;
    if (!Object.hasOwn(SCALES, p.scale)) { say(`沒有標講的是哪一段時間（${p.scale}）`); continue; }
    if (!q || q.type !== p.scale) { say('期間的種類和時間尺度對不上'); continue; }
    if (!q.label || /undefined|null|NaN/.test(q.label)) say(`期間沒有名稱（${q.label}）`);
    // 起訖要嘛兩個都有、要嘛都不寫；格式一律 {y, m, d}（以前樂透記「2026-12-22」、家人記數字 2026）
    if (!!q.start !== !!q.end) say('期間的起訖只寫了一個');
    else if (q.start && !(isDate(q.start) && isDate(q.end) && key(q.start) <= key(q.end))) say(`期間的起訖不對（${JSON.stringify([q.start, q.end])}）`);
    const covers = (y) => (q.years ? q.years.includes(y) : !!q.start && q.start.y <= y && y <= q.end.y);
    // 結論點名的每一年都要在期間裡；期間列的年份，卡片上（結論或為什麼）也要講得到——只列得下幾年時其餘寫在為什麼
    const said = yearsIn(p.claim);
    if (said.length && p.scale !== 'year' && p.scale !== 'decade') say(`結論點名 ${said.join('、')} 年，時間尺度卻是「${SCALES[p.scale]}」`);
    if (p.scale === 'year') {
      const miss = said.filter((y) => !covers(y));
      if (miss.length) say(`結論點名 ${miss.join('、')} 年，期間沒有記到`);
      const shown = new Set([...said, ...yearsIn(p.because)]);
      const extra = said.length ? (q.years || []).filter((y) => !shown.has(y)) : [];
      if (extra.length) say(`期間多記了 ${extra.join('、')} 年，卡片上沒有講`);
    }
    if (/今年/.test(p.claim)) {
      if (p.scale !== 'year') say(`寫「今年」，時間尺度卻是「${SCALES[p.scale]}」`);
      else if (year && (q.years || q.start) && !covers(year)) say(`寫「今年」（${year}），期間記的不是這一年`);
    }
    // 只看開頭：「照這樣做：今天就開口」是叫人現在動手，講的還是那件事
    if (/^今天/.test(p.claim) && p.scale !== 'day') say(`寫「今天」，時間尺度卻是「${SCALES[p.scale]}」`);
    // 大運、大限是十年；專題的「這十年」是接下來十個流年，逐年列
    if (/這十年|未來 10 年/.test(p.claim) && p.scale !== 'decade' && !(p.scale === 'year' && (q.years || []).length >= 5)) say(`寫「這十年」，時間尺度卻是「${SCALES[p.scale]}」`);
  }
  return bad;
}
