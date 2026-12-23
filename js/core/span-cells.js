// 運勢頁「這個月」「今年」上面那排的 7 格：每一格是哪一段時間、答案是什麼、原因是什麼（span-story.js 拿去寫成白話）。
// 答案照 verdict-span.js（八字＋紫微），和人生時間軸、交叉分析同一份：同一年在 App 裡不會有兩種說法。

import { liunian } from './bazi.js';
import { yearWarnings, toneSumOf } from './warnings.js';
import { verdictOfYear } from './verdict-span.js';
import { verdictOfDay } from './verdict.js';
import { monthsAhead } from './lifeline.js';
import { liChunDate } from './timing.js';
import { lifeAt } from './age.js';
import { addDays, isoDate } from './date.js';

const CELLS = 7;

/** 這個月起的 7 個節氣月 */
export const monthCells = ({ bazi, ziwei = null, today }) => monthsAhead({ bazi, ziwei, today, months: CELLS });

/**
 * 今年起的 7 年。第一格是國曆的今年：1 月到立春前，那一年的運還沒開始（start 在後面），畫面要講清楚
 * @returns {{year:number, age:number, start:object, end:object, ganzhi:string, shishen:string, tone:object|null, warnings:object[], life:string, level:string, verdict:object}[]}
 */
export function yearCells({ bazi, ziwei = null, today }) {
  const years = Array.from({ length: CELLS }, (_, i) => today.y + i);
  return liunian(bazi, years).map((ln, i) => {
    const year = years[i];
    const life = lifeAt(bazi.birthYear, year);
    const warnings = yearWarnings(bazi, ln, { toneSum: toneSumOf(ln) });
    const verdict = verdictOfYear(year, { bazi, ziwei, ln, warnings, life });
    return {
      year, age: year - bazi.birthYear, start: liChunDate(year), end: addDays(liChunDate(year + 1), -1),
      ganzhi: ln.ganzhi, shishen: ln.shishen, tone: ln.tone, warnings, life, level: verdict.level, verdict,
    };
  });
}

// 還沒過的部分從哪天算起：現在這一段從今天，後面的從那一段的第一天（過去的日子安排不到，不列）
const fromOf = (start, today) => (isoDate(start) > isoDate(today) ? start : today);

/** 一個月裡還沒過的每一天（挑哪幾天最順） */
export function daysLeft({ start, end }, { bazi, natal, today }) {
  const out = [];
  for (let date = fromOf(start, today); isoDate(date) <= isoDate(end); date = addDays(date, 1)) {
    const { level, score } = verdictOfDay(date, { bazi, natal });
    out.push({ date, level, score });
  }
  return out;
}

/** 一年裡還沒過完的每個節氣月（挑哪幾個月最順）；下一年的月份不算 */
export function monthsLeft({ start, end }, { bazi, ziwei = null, today }) {
  return monthsAhead({ bazi, ziwei, today: fromOf(start, today), months: 12 }).filter((m) => isoDate(m.start) >= isoDate(start) && isoDate(m.end) <= isoDate(end));
}
