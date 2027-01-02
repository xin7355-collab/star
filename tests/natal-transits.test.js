import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNatal } from '../js/core/natal.js';
import { natalTransits, transitPlan, FAST_BODIES, SLOW_BODIES } from '../js/core/natal-transits.js';
import { bodyLongitude } from '../js/core/astro.js';
import { localToUtcLenient } from '../js/core/tz.js';
import { addDays } from '../js/core/date.js';
import { buildBazi } from '../js/core/bazi.js';
import { monthCells, yearCells } from '../js/core/span-cells.js';

const TZ = 'Asia/Taipei';
const TAIPEI = { lat: 25.03, lon: 121.56 };
const natalOf = (date, h, mi, place = TAIPEI, tz = TZ) => buildNatal({ date, time: h === null ? null : { h, mi }, tz, place });
const A = () => natalOf({ y: 1990, m: 8, d: 15 }, 6, 20); // 太陽獅子 21.9°、上升處女 22.6°、天頂雙子 1.7°
// 測試用的期間：那一天、那一週（週一到週日）、國曆的那個月、那一年。App 裡的起訖由運勢選的那一格決定（節氣月、立春起的一年）
const weekday = ({ y, m, d }) => (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
const SPANS = {
  today: (t) => ({ from: t, to: t }),
  week: (t) => ({ from: addDays(t, -weekday(t)), to: addDays(t, 6 - weekday(t)) }),
  month: ({ y, m }) => ({ from: { y, m, d: 1 }, to: addDays(m === 12 ? { y: y + 1, m: 1, d: 1 } : { y, m: m + 1, d: 1 }, -1) }),
  year: ({ y }) => ({ from: { y, m: 1, d: 1 }, to: { y, m: 12, d: 31 } }),
};
const planOf = (period, today) => transitPlan(period, SPANS[period](today));
const run = (natal, period, today, tz = TZ) => natalTransits(natal, planOf(period, today), { tz });
const find = (r, title) => r.aspects.find((a) => a.title === title);
const ANGLES = { 合相: 0, 六分相: 60, 四分相: 90, 三分相: 120, 對分相: 180 };
// 容許度照規格寫在測試裡（不從模組拿，模組改了容許度這裡才抓得到）
const ORB = { Sun: 1, Mercury: 1, Venus: 1, Mars: 1, Jupiter: 2, Saturn: 2, Uranus: 2, Neptune: 2, Pluto: 2 };
const sep = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** 測試自己暴力算：快行星每小時、慢行星每 6 小時取樣，找出期間內進到容許度的相位（不用模組的取樣與二分法） */
function brute(natal, plan, tz) {
  const start = localToUtcLenient({ ...plan.from, h: 0, mi: 0 }, tz);
  const end = localToUtcLenient({ ...addDays(plan.to, 1), h: 0, mi: 0 }, tz);
  const pts = Object.fromEntries(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((k) => [k, natal.positions[k].lon]));
  if (natal.angles) Object.assign(pts, { ASC: natal.angles.ASC, MC: natal.angles.MC });
  const min = new Map();
  for (const key of plan.bodies) {
    const step = FAST_BODIES.includes(key) ? 3600e3 : 6 * 3600e3;
    for (let t = start; t <= end + 1; t += step) {
      const lon = bodyLongitude(key, Math.min(t, end));
      for (const [p, plon] of Object.entries(pts)) {
        for (const [name, angle] of Object.entries(ANGLES)) {
          const id = `${key}|${p}|${name}`;
          min.set(id, Math.min(min.get(id) ?? 999, Math.abs(sep(lon, plon) - angle)));
        }
      }
    }
  }
  return { start, end, min };
}

test('行運相位和暴力逐時取樣一致：該列的都有、沒有多列；「最準」那一刻角度誤差小於 0.01°（含夏令時間換日那一週）', () => {
  const cases = [
    [A(), 'month', { y: 2026, m: 12, d: 6 }, TZ],
    [A(), 'year', { y: 2026, m: 5, d: 1 }, TZ],
    [natalOf({ y: 1960, m: 1, d: 9 }, 12, 0), 'week', { y: 2026, m: 3, d: 3 }, TZ],
    // 紐約 2026-11-01（週日）結束夏令時間：這一週不是 7×24 小時
    [natalOf({ y: 1985, m: 4, d: 2 }, 21, 45, { lat: 40.71, lon: -74.01 }, 'America/New_York'), 'week', { y: 2026, m: 10, d: 28 }, 'America/New_York'],
  ];
  for (const [natal, period, today, tz] of cases) {
    const plan = planOf(period, today);
    const r = natalTransits(natal, plan, { tz });
    const { start, end, min } = brute(natal, plan, tz);
    const got = new Set(r.aspects.map((a) => `${a.transit}|${a.point}|${a.aspect}`));
    let checked = 0;
    for (const [id, dev] of min) {
      const orb = ORB[id.split('|')[0]];
      if (Math.abs(dev - orb) < 0.03) continue; // 剛好在容許度邊緣，取樣方式不同可能差一點點
      assert.equal(got.has(id), dev < orb, `${period} ${id}：期間內最近 ${dev.toFixed(2)}°`);
      checked += 1;
    }
    assert.ok(checked > 200, `比對了 ${checked} 組`);
    for (const a of r.aspects) {
      const plon = a.point === 'ASC' ? natal.angles.ASC : a.point === 'MC' ? natal.angles.MC : natal.positions[a.point].lon;
      for (const t of a.exact) assert.ok(Math.abs(sep(bodyLongitude(a.transit, t), plon) - a.angle) < 0.01, `${a.title} ${new Date(t).toISOString()}`);
      if (a.exact.some((t) => t >= start && t < end)) assert.equal(a.minDev, 0);
    }
  }
});

test('期間：運勢選哪一格就看哪一段（那一天、節氣月、立春起的一年）；今年只看木星以外的慢行星', () => {
  const today = { y: 2026, m: 12, d: 6 };
  const all = [...FAST_BODIES, ...SLOW_BODIES];
  const day = { from: today, to: today };
  assert.deepEqual(transitPlan('day', day), { ...day, bodies: all });
  // 12/6 還在立冬開始的那個月（11/7～12/6），今年從立春起算
  const bazi = buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: TZ }, { gender: '男', today });
  const [month] = monthCells({ bazi, today });
  assert.deepEqual(transitPlan('month', { from: month.start, to: month.end }), { from: { y: 2026, m: 11, d: 7 }, to: today, bodies: all });
  const [year, next] = yearCells({ bazi, today });
  assert.deepEqual(next.start, addDays(year.end, 1), '下一年接著立春那天開始');
  assert.deepEqual(transitPlan('year', { from: year.start, to: year.end }), { from: { y: 2026, m: 2, d: 4 }, to: { y: 2027, m: 2, d: 3 }, bodies: SLOW_BODIES });
  assert.ok(!all.includes('Moon'), '不看月亮行運');
  assert.throws(() => natalTransits(A(), { from: today, to: { y: 2026, m: 12, d: 5 } }, { tz: TZ }), RangeError);
  assert.ok(natalTransits(A(), transitPlan('month', { from: month.start, to: month.end }), { tz: TZ }).aspects.length > 0);
});

test('最準的日子：期間內就列出（外行星來回兩次都列）；不在期間內看越來越近或越來越遠；跨年的日期寫年份', () => {
  const dec = run(A(), 'month', { y: 2026, m: 12, d: 6 });
  assert.equal(dec.aspects[0].title, '行運天王星 四分相 本命上升點', '慢行星對上升點排最前面');
  assert.deepEqual([dec.aspects[0].tone, dec.aspects[0].minDev, dec.aspects[0].when], ['care', 0, '最準：12/21']);
  assert.equal(find(dec, '行運天王星 合相 本命天頂').when, '還在靠近，2027/1/28 最準');
  // 冥王星一年只走 1.5° 到 2°：一年多前那次最準也要找得到，不能講成沒對準
  assert.equal(find(dec, '行運冥王星 三分相 本命天頂').when, '2025/11/23 最準，影響慢慢變小');
  assert.equal(find(dec, '行運天王星 六分相 本命金星').when, '期間內最近差 1.1°，還在靠近');
  assert.equal(find(run(natalOf({ y: 1960, m: 1, d: 9 }, 12, 0), 'month', { y: 2026, m: 12, d: 6 }), '行運土星 四分相 本命水星').when, '期間內最近差 0.5°，慢慢遠離');
  assert.equal(find(run(A(), 'year', { y: 2026, m: 5, d: 1 }), '行運天王星 四分相 本命上升點').when, '最準：6/11、12/21');
  const today = run(A(), 'today', { y: 2026, m: 12, d: 6 });
  assert.equal(find(today, '行運天王星 四分相 本命上升點').when, '還在靠近，12/21 最準');
  assert.equal(find(today, '行運金星 四分相 本命金星').when, '最準：12/6');
  assert.equal(find(today, '行運火星 合相 本命上升點').when, '12/3 最準，影響慢慢變小');
  // 海王星停在附近轉向、正往回靠：時間上最近的一次（3/6）在反方向，不能講成「影響慢慢變小」
  assert.equal(find(today, '行運海王星 三分相 本命金星').when, '期間內最近差 0.4°，還在靠近');
  // 慢行星幾天才取樣一次：當天最後一刻才進到容許度的也要列（6/17 零點差 2.12°、隔天零點差 1.92°）
  const enter = find(run(A(), 'today', { y: 2026, m: 6, d: 17 }), '行運木星 合相 本命木星');
  assert.deepEqual([enter.minDev, enter.when], [1.9, '還在靠近，6/27 最準']);
  for (let i = 1; i < dec.aspects.length; i += 1) assert.ok(dec.aspects[i - 1].weight >= dec.aspects[i].weight, '照影響大小排');
});

test('白話：順的相位＝好、不順的＝要小心、合相看行星性質；生日、木星回歸、土星回歸用專門的說法', () => {
  const aug = run(A(), 'month', { y: 2026, m: 8, d: 10 });
  const sunReturn = find(aug, '行運太陽 合相 本命太陽');
  assert.deepEqual([sunReturn.tone, sunReturn.when, sunReturn.text], ['good', '最準：8/14', '太陽回到出生時的位置（生日前後）：新的一歲開始，適合訂今年的目標。']);
  assert.deepEqual([find(aug, '行運水星 合相 本命太陽').tone, find(aug, '行運水星 合相 本命太陽').text], ['mid', '自我、目標和活力方面：想法多、聯絡多，適合談判、寫東西、收集資料。']);
  assert.equal(find(aug, '行運太陽 合相 本命上升點').tone, 'good');
  assert.equal(find(aug, '行運水星 六分相 本命月亮').tone, 'good');
  assert.deepEqual([find(aug, '行運水星 四分相 本命月亮').tone, find(aug, '行運水星 四分相 本命月亮').text], ['care', '情緒、家庭和安全感方面：容易誤會、說錯話，重要的事寫下來再確認。']);
  assert.equal(find(aug, '行運水星 對分相 本命土星').tone, 'care');
  assert.equal(find(run(A(), 'month', { y: 2026, m: 12, d: 6 }), '行運火星 合相 本命上升點').tone, 'care');
  assert.deepEqual(aug.counts, { good: aug.aspects.filter((a) => a.tone === 'good').length, care: aug.aspects.filter((a) => a.tone === 'care').length, mid: 4 });
  assert.equal(find(run(A(), 'year', { y: 2026, m: 5, d: 1 }), '行運木星 合相 本命木星').text, '木星回歸（約每 12 年一次）：新的成長循環開始，適合規劃接下來幾年的方向。');
  const saturn = find(run(A(), 'year', { y: 2020, m: 5, d: 1 }), '行運土星 合相 本命土星');
  assert.deepEqual([saturn.tone, saturn.when], ['care', '2019/12/19 最準，影響慢慢變小']);
  assert.match(saturn.text, /^土星回歸/);
});

// 2027-01-02 重現（虛構的小芽，2026/2/10 10:00）：十個月大的行運寫「木星回歸（約每 12 年一次）」「土星回歸…人生階段的大考」——
// 出生頭兩年木星、土星還在出生時的位置附近，不是繞了一圈回來
test('剛出生頭兩年：木星、土星還沒離開出生時的位置，不列成回歸；太陽每年回來一次照列，十一歲前後的第一次木星回歸照列', () => {
  const baby = natalOf({ y: 2026, m: 2, d: 10 }, 10, 0);
  const noTime = natalOf({ y: 2026, m: 2, d: 10 }, null);
  const SELF = ['木星', '土星'].map((n) => `行運${n} 合相 本命${n}`);
  const seen = (natal, from, to) => natalTransits(natal, { from, to, bodies: SLOW_BODIES }, { tz: TZ, life: 'tot' }).aspects.map((a) => a.title).filter((t) => SELF.includes(t));
  // 條件真的碰得到：同一段期間，木星、土星離出生時的位置在 2° 內
  const now = Date.UTC(2026, 2, 1);
  for (const k of ['Jupiter', 'Saturn']) assert.ok(sep(bodyLongitude(k, now), baby.positions[k].lon) < 3, k);
  for (const n of [baby, noTime]) {
    assert.deepEqual(seen(n, { y: 2026, m: 2, d: 11 }, { y: 2026, m: 3, d: 1 }), []);
    assert.deepEqual(seen(n, { y: 2026, m: 1, d: 1 }, { y: 2027, m: 12, d: 31 }), []);
  }
  assert.deepEqual(seen(baby, { y: 2037, m: 1, d: 1 }, { y: 2037, m: 12, d: 31 }), ['行運木星 合相 本命木星']);
  const birthday = natalTransits(baby, { from: { y: 2027, m: 2, d: 10 }, to: { y: 2027, m: 2, d: 10 }, bodies: FAST_BODIES }, { tz: TZ, life: 'tot' });
  assert.match(find(birthday, '行運太陽 合相 本命太陽').text, /^太陽回到出生時的位置/);
});

test('資料不完整：沒有出生時間不看月亮、上升點、天頂；沒有出生地不看上升點、天頂；都會講清楚少看了什麼', () => {
  const today = { y: 2026, m: 12, d: 6 };
  const dateOnly = run(natalOf({ y: 1990, m: 8, d: 15 }, null), 'month', today);
  assert.deepEqual(dateOnly.points, ['太陽', '水星', '金星', '火星', '木星', '土星']);
  assert.ok(dateOnly.aspects.length > 10);
  assert.ok(dateOnly.aspects.every((a) => !['Moon', 'ASC', 'MC'].includes(a.point)));
  assert.match(dateOnly.basis, /沒有出生時間，不看月亮、上升點、天頂/);
  const noPlace = run(natalOf({ y: 1990, m: 8, d: 15 }, 6, 20, null), 'month', today);
  assert.deepEqual(noPlace.points, ['太陽', '月亮', '水星', '金星', '火星', '木星', '土星']);
  assert.ok(noPlace.aspects.every((a) => !['ASC', 'MC'].includes(a.point)));
  assert.match(noPlace.basis, /上升點、天頂要有出生地才算得出來/);
  const full = run(A(), 'month', today);
  assert.deepEqual(full.points.slice(-2), ['上升點', '天頂']);
  assert.doesNotMatch(full.basis, /不看/);
  assert.match(full.basis, /^行運太陽、水星、金星、火星、木星、土星、天王星、海王星、冥王星對本命太陽、月亮/);
});

test('句子都完整：沒有空值、斷句；說明一句話講完', () => {
  for (const [natal, period, today] of [[A(), 'week', { y: 2026, m: 12, d: 6 }], [A(), 'year', { y: 2027, m: 3, d: 1 }],
    [natalOf({ y: 1977, m: 12, d: 30 }, 1, 10), 'month', { y: 2026, m: 6, d: 15 }], [natalOf({ y: 2001, m: 2, d: 28 }, null), 'year', { y: 2026, m: 1, d: 1 }]]) {
    const r = run(natal, period, today);
    assert.ok(r.aspects.length > 0);
    for (const a of r.aspects) {
      for (const t of [a.title, a.text, a.when]) assert.doesNotMatch(t, /undefined|null|NaN|：[。；，]|（）/, t);
      assert.match(a.title, /^行運.+ (合相|六分相|四分相|三分相|對分相) 本命.+$/);
      assert.match(a.text, /。$/);
      assert.ok(a.text.length <= 90, a.text);
      assert.match(a.when, /^(最準：[\d/、]+|還在靠近，[\d/]+ 最準|[\d/]+ 最準，影響慢慢變小|期間內最近差 \d\.\d°，(還在靠近|慢慢遠離))$/);
    }
  }
});

test('第十七輪：長輩的土星回歸不寫「29 到 30 歲、59 歲前後」（八十八歲前後還有一次）；相位、好壞、時間不變，大人照舊', () => {
  // 虛構的阿嬤（1945/2/2 07:00 台北）：2032 年 87 歲碰到第三次土星回歸，改之前寫「約 29 到 30 歲、59 歲前後」
  const gran = natalOf({ y: 1945, m: 2, d: 2 }, 7, 0);
  const plan = planOf('year', { y: 2032, m: 1, d: 1 });
  const old = natalTransits(gran, plan, { tz: TZ, life: 'old' });
  const adult = natalTransits(gran, plan, { tz: TZ });
  const s = find(old, '行運土星 合相 本命土星');
  const a = find(adult, '行運土星 合相 本命土星');
  assert.deepEqual([s.tone, s.when], [a.tone, a.when]);
  assert.match(a.text, /29 到 30 歲、59 歲前後/);
  assert.match(s.text, /^土星回歸（約每 29 年一次）/);
  assert.doesNotMatch(s.text, /29 到 30 歲|59 歲/);
  assert.deepEqual(old.aspects.map((x) => [x.title, x.tone, x.when]), adult.aspects.map((x) => [x.title, x.tone, x.when]));
  // 孩子、上班年紀不會碰到第三次回歸，照原本的說法
  assert.equal(find(natalTransits(gran, plan, { tz: TZ, life: 'young' }), '行運土星 合相 本命土星').text, a.text);
});
