// 升官年（2026-12-12 使用者：「我要有升官運大約在哪一年，沒有就要等到哪一年」）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerTimeline, promotionOutlook, promoShort, PROMO_KIND } from '../js/core/career.js';
import { GO_TAGS } from '../js/core/jobs.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { jargonIn, yearsWithoutAge, voiceProblems } from '../scripts/copy-rules.mjs';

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

// 工作運卡收進「看推算過程」之後（V2 U7），老師總評上要留一句短的：哪一年、沒有就要等到哪一年
test('總評上的升官年短句：近 5 年有、要等、整條沒有（退而求其次、守住位子）、快 60 歲，每一種都講得出年份和歲數', () => {
  const mk = ({ promoAt = [], goAt = [], oldFrom = 9999 }) => careerTimeline(Array.from({ length: 30 }, (_, i) => {
    const year = 2026 + i;
    const y = promoAt.includes(year) ? Y(year, '順', '正官年', GO) : goAt.includes(year) ? Y(year, '順', '正財年', GO) : Y(year, '平', '比肩年');
    return { ...y, life: year >= oldFrom ? 'old' : 'work' };
  }));
  const say = (o, { late = false, seen = [] } = {}) => promoShort(promotionOutlook(mk(o), { late }), { birthYear: 1988, seen });
  assert.equal(say({ promoAt: [2028, 2030, 2034] }), '近 5 年就有：2028（40 歲）、2030（42 歲）。');
  assert.equal(say({ promoAt: [2034, 2044] }), '近 5 年沒有，要等到 2034（46 歲）。');
  assert.equal(say({ goAt: [2031] }), '未來 30 年沒有；要動就挑 2031（43 歲）。');
  assert.equal(say({}), '未來 30 年沒有：以累積實力、守住位子為主。');
  // 60 歲以後的年份不算升官年：只講 60 歲前；60 歲前不到 5 年時不寫「近 5 年」
  assert.equal(say({ goAt: [2028], promoAt: [2050], oldFrom: 2048 }), '60 歲前沒有；要動就挑 2028（40 歲）。');
  assert.equal(say({ promoAt: [2027], oldFrom: 2029 }), '60 歲前就有：2027（39 歲）。');
  // 總評看得到的字已經講過要動挑哪一年：同一張卡不把同一個年份報兩次
  assert.equal(say({ goAt: [2031] }, { seen: ['天賦屬照顧型', '2031（43 歲）是轉換的好時機'] }), '未來 30 年沒有；要動就挑好時機那一年。');
  assert.equal(say({ goAt: [2031] }, { seen: ['2030（42 歲）是轉換的好時機'] }), '未來 30 年沒有；要動就挑 2031（43 歲）。');
  // 總評用別的字講那一年（留在原職的人）：沒有「好時機」可指，不寫對不上的字
  assert.equal(say({ goAt: [2031] }, { seen: ['2031（43 歲）是衝的年份', '2030（42 歲）是轉換的好時機'] }), '未來 30 年沒有。');
  assert.equal(promoShort(promotionOutlook([]), { birthYear: 1988 }), '');
});

test('總評上的升官年短句：今年就是、流年快過完了——講清楚今年這個到什麼時候，再講下一個', () => {
  const mk = ({ promoAt = [], goAt = [] }) => careerTimeline(Array.from({ length: 30 }, (_, i) => {
    const year = 2026 + i;
    return promoAt.includes(year) ? Y(year, '順', '七殺年', GO) : goAt.includes(year) ? Y(year, '順', '正財年', GO) : Y(year, '平', '比肩年');
  }));
  const say = (o, late = true) => promoShort(promotionOutlook(mk(o), { late }), { birthYear: 1988 });
  assert.equal(say({ promoAt: [2026, 2029] }), '2026（38 歲）就是，到隔年 2 月初為止；接下來是 2029（41 歲）。');
  assert.equal(say({ promoAt: [2026, 2037] }), '2026（38 歲）就是，到隔年 2 月初為止；下一個要等到 2037（49 歲）。');
  assert.equal(say({ promoAt: [2026] }), '2026（38 歲）就是，到隔年 2 月初為止；未來 30 年沒有下一個。');
  // 年中看：今年照常列在近 5 年裡
  assert.equal(say({ promoAt: [2026, 2029] }, false), '近 5 年就有：2026（38 歲）、2029（41 歲）。');
  // 今年只是衝、不是升官年：照樣講沒有升官年，挑明年以後的衝年
  assert.equal(say({ goAt: [2026, 2030] }), '未來 30 年沒有；要動就挑 2030（42 歲）。');
});

test('升官年短句是看得到的老師字：不寫術語、不猜測、年份都帶歲數', () => {
  const years = Array.from({ length: 30 }, (_, i) => 2026 + i);
  const tl = (promoAt, goAt) => careerTimeline(years.map((y) => (promoAt.includes(y) ? Y(y, '順', '正官年', GO) : goAt.includes(y) ? Y(y, '順', '正財年', GO) : Y(y, '平', '比肩年'))));
  const seen = new Set();
  for (const promoAt of [[], [2026], [2028], [2040], [2026, 2030], [2026, 2045]]) {
    for (const goAt of [[], [2026], [2033]]) {
      for (const late of [false, true]) {
        const t = promoShort(promotionOutlook(tl(promoAt, goAt), { late }), { birthYear: 1988 });
        seen.add(t);
        assert.deepEqual(jargonIn(t), [], t);
        assert.deepEqual(yearsWithoutAge(t, 1988), [], t);
        assert.deepEqual(voiceProblems(t), [], t);
        assert.ok(!/undefined|null|NaN/.test(t), t);
      }
    }
  }
  assert.ok(seen.size >= 9, `樣本只跑出 ${seen.size} 種句子`);
});
