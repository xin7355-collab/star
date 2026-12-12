// 升官年（2026-12-12 使用者：「我要有升官運大約在哪一年，沒有就要等到哪一年」）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerTimeline, promotionOutlook, PROMO_KIND } from '../js/core/career.js';
import { GO_TAGS } from '../js/core/jobs.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildLifeline } from '../js/core/lifeline.js';

const GO = GO_TAGS.find((t) => !t.endsWith('年')) || GO_TAGS[0];
const Y = (year, level, ...tags) => ({ year, age: year - 1988, level, tags });

test('衝的年份裡，正官年是「升官」、七殺年是「扛責升」；不是衝的正官年不算（官來壓身）', () => {
  const tl = careerTimeline([
    Y(2026, '順', '正官年', GO),
    Y(2027, '小順', '七殺年', GO),
    Y(2028, '注意', '正官年', GO),
    Y(2029, '順', '正財年', GO),
    Y(2030, '平', '正官年'),
  ]);
  assert.deepEqual(tl.map((y) => [y.year, y.mode, y.shishen, y.promo]), [
    [2026, 'go', '正官', 'rank'],
    [2027, 'go', '七殺', 'duty'],
    [2028, 'hold', '正官', null],
    [2029, 'go', '正財', null],
    [2030, 'steady', '正官', null],
  ]);
  assert.equal(PROMO_KIND.rank.label, '升官');
  assert.equal(PROMO_KIND.duty.label, '扛責升');
});

test('要等到哪一年：近 5 年有就列出來；沒有就給第一個升官年；整條都沒有就退而求其次給第一個衝的年份', () => {
  const mk = (promoAt, goAt = []) => careerTimeline(Array.from({ length: 30 }, (_, i) => {
    const year = 2026 + i;
    if (promoAt.includes(year)) return Y(year, '順', '正官年', GO);
    if (goAt.includes(year)) return Y(year, '順', '正財年', GO);
    return Y(year, '平', '比肩年');
  }));
  const soon = promotionOutlook(mk([2028, 2034]));
  assert.deepEqual(soon.soon.map((y) => y.year), [2028]);
  assert.equal(soon.waitUntil, null);
  assert.deepEqual(soon.all.map((y) => y.year), [2028, 2034]);
  const wait = promotionOutlook(mk([2034, 2044]));
  assert.deepEqual(wait.soon, []);
  assert.equal(wait.waitUntil.year, 2034);
  assert.equal(wait.first.year, 2034);
  assert.equal(wait.fallback, null);
  const none = promotionOutlook(mk([], [2031]));
  assert.equal(none.first, null);
  assert.equal(none.waitUntil, null);
  assert.equal(none.fallback.year, 2031);
  assert.equal(none.span, 30);
  assert.equal(none.soonYears, 5);
  // 今年就是升官年：算在近 5 年
  assert.deepEqual(promotionOutlook(mk([2026])).soon.map((y) => y.year), [2026]);
  // 時間軸比 5 年短
  assert.equal(promotionOutlook(mk([2026]).slice(0, 3)).soonYears, 3);
});

test('真的盤排 30 年：升官年一定是衝的正官、七殺年，年份連續、歲數＝年份減出生年', () => {
  const TODAY = { y: 2026, m: 12, d: 12 };
  const input = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: null, fold: null };
  const bazi = buildBazi(input, { gender: '男', today: TODAY });
  const L = buildLifeline({ bazi, natal: null, birth: input.date, today: TODAY, gender: '男', years: 30 });
  const tl = careerTimeline(L.years);
  assert.deepEqual(tl.map((y) => y.year), Array.from({ length: 30 }, (_, i) => 2026 + i));
  for (const y of tl) {
    assert.equal(y.age, y.year - 1990);
    if (y.promo) {
      assert.equal(y.mode, 'go', String(y.year));
      assert.ok(['正官', '七殺'].includes(y.shishen), String(y.year));
    }
  }
  // 前 10 年和只排 10 年的結果一樣（30 年不會因為快取或排得比較長而改變前面的判斷）
  const L10 = buildLifeline({ bazi, natal: null, birth: input.date, today: TODAY, gender: '男' });
  assert.deepEqual(careerTimeline(L10.years), tl.slice(0, 10));
});
