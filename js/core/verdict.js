// 一天的答案：八字流日＋占星行運，等級和把握的判法在 levels.js。
// 一個月、一年看八字＋紫微（verdict-span.js，要紫微命盤才算得出來，用到才載入）。

import { ganzhiTone } from './bazi.js';
import { personalDay } from './timing.js';
import { dayWarnings } from './warnings-base.js';
import { bodyLongitude } from './astro.js';
import { natalPoints } from './natal.js';
import { localToUtcLenient, DEFAULT_TZ } from './tz.js';
import { addDays, isoDate } from './date.js';
import { memo } from './memo.js';
import { combine, sideOf, baziSide } from './levels.js';

// ── 一天：八字流日

/** 八字的一天：天干、地支各看喜忌，加上沖生肖、沖日支、逢合。p、warnings：personalDay、dayWarnings 的結果（已經算過就傳進來，不重算） */
export const baziDay = (date, bazi, p = personalDay(date, bazi), warnings = dayWarnings(date, bazi, p)) => baziSide(ganzhiTone(bazi, p.ganzhi), warnings);

// ── 一天：占星行運（這一天裡，月亮和三顆走得快的星碰到本命盤的哪些點）

// 月亮一天走 13 度左右，每天碰到的點都不一樣，是「一天」最主要的行運；太陽、金星、火星幾天才碰一個點。
// 水星不分順逆本身中性、木星以外一個角度會停好幾週（那段時間每天都一樣），都不拿來分今天和明天
const MOVERS = [['Moon', 1], ['Sun', 1.5], ['Venus', 1], ['Mars', 1]];
// 太陽、月亮、上升是本命盤最個人的三個點，天頂次之
const POINT_W = { Sun: 2, Moon: 2, ASC: 2, MC: 1.5, Mercury: 1, Venus: 1, Mars: 1, Jupiter: 1, Saturn: 1 };
const PLANETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
// 三分相、六分相順，四分相、對分相不順；240、270、300 度是同一種角度在另一側
const ANGLES = [[0, 0], [60, 1], [90, -1], [120, 1], [180, -1], [240, 1], [270, -1], [300, 1]];
// 合相看是哪顆星：吉星（金、木）順，火、土不順，其他小加
const CONJ = { Venus: 1, Jupiter: 1, Mars: -1, Saturn: -1 };
// 沒有出生時間時，月亮這種一天會動好幾度的點位置不準，不拿來算（natal-transits.js 同一個界線）
const MAX_MARGIN = 1.5;
/** 幾分才算有方向：看得到的點越少，加減的總量越小，門檻跟著降（沒有出生時間就少了月亮、上升、天頂） */
const NEED = { full: 2, less: 1.5 };

const POINTS = new WeakMap();
/** 本命盤上看得準的點；同一張盤只算一次 */
function pointsOf(natal) {
  if (!POINTS.has(natal)) {
    const raw = natalPoints(natal, PLANETS);
    const pts = PLANETS.filter((k) => raw[k].margin <= MAX_MARGIN).map((k) => ({ key: k, lon: raw[k].lon }));
    if (natal.angles) pts.push({ key: 'ASC', lon: natal.angles.ASC }, { key: 'MC', lon: natal.angles.MC });
    POINTS.set(natal, pts);
  }
  return POINTS.get(natal);
}

// 連著看好幾天時，前一天的半夜就是後一天的開始：位置記起來，看 30 天只算 31 次
const MIDNIGHT = memo(400);
const at = (date, tz) => MIDNIGHT.get(`${tz}|${isoDate(date)}`, () => {
  const ms = localToUtcLenient({ ...date, h: 0, mi: 0 }, tz);
  return Object.fromEntries(MOVERS.map(([k]) => [k, bodyLongitude(k, ms)]));
});
const mod360 = (x) => ((x % 360) + 360) % 360;

/** 占星的一天：從當地半夜到隔天半夜，行星掃過哪些本命點的角度，照「點的份量 × 星的份量」加減 */
export function skyDay(date, natal, tz) {
  const [from, to] = [at(date, tz), at(addDays(date, 1), tz)];
  const pts = pointsOf(natal);
  const items = [];
  for (const [body, bw] of MOVERS) {
    // 逆行時往回走，掃過的是後面那一段
    const span = mod360(to[body] - from[body] + 180) - 180;
    for (const p of pts) {
      for (const [deg, g] of ANGLES) {
        const rel = mod360(p.lon + deg - from[body]);
        if (span >= 0 ? rel >= span : mod360(-rel) >= -span) continue;
        items.push({ body, point: p.key, angle: Math.min(deg, 360 - deg), v: (g || (CONJ[p.key] ?? CONJ[body] ?? 0.5)) * POINT_W[p.key] * bw });
      }
    }
  }
  items.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  return sideOf({ system: '占星', items, need: pts.some((p) => p.key === 'Moon') ? NEED.full : NEED.less });
}

/** 這一天的答案：八字流日＋占星行運。一天從哪裡的半夜起算看使用者在哪裡（台灣），不看出生地的時區，每一頁才會是同一天 */
export function verdictOfDay(date, { bazi = null, natal = null, tz = DEFAULT_TZ }) {
  const sides = [];
  if (bazi && bazi.ok) sides.push(baziDay(date, bazi));
  if (natal && natal.ok) sides.push(skyDay(date, natal, tz));
  return { date, ...combine(sides) };
}
