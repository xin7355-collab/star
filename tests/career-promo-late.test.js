// 第四十一輪：工作運卡最上面一句——今年的流年快過完時（立春前三個月），升官年、要等到哪一年、要動挑的衝年、
// 各時辰的第一個升官年都從明年看。2026-12-19 用虛構的人重現：12 月看還寫「近 5 年就有升官年：2026（26 歲）七殺年…」
// 「要動就挑衝的年份，最近的是 2026（56 歲）」，那一年的流年到立春只剩七週；總評的時機第三十六輪起就從明年看了。
// 時間軸那一列照舊標「升官」「衝」：跳過的今年本來會寫在最上面一句時（passed），畫面要講一句為什麼。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerTimeline, promotionOutlook } from '../js/core/career.js';
import { GO_TAGS } from '../js/core/jobs.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { birthVariants, careerShares } from '../js/core/birth-variants.js';
import { lateInYear, yearLeftWord, lifeAt } from '../js/core/age.js';

const GO = GO_TAGS.find((t) => !t.endsWith('年')) || GO_TAGS[0];
// 2026 起 30 年；promoAt 正官年（衝），dutyAt 七殺年（衝），goAt 衝但不是升官，oldFrom 起是 60 歲以後
const mk = ({ promoAt = [], dutyAt = [], goAt = [], oldFrom = 9999 } = {}) => careerTimeline(Array.from({ length: 30 }, (_, i) => {
  const year = 2026 + i;
  const life = year >= oldFrom ? 'old' : 'work';
  if (promoAt.includes(year)) return { year, age: year - 1990, level: '順', tags: ['正官年', GO], life };
  if (dutyAt.includes(year)) return { year, age: year - 1990, level: '偏順', tags: ['七殺年', GO], life };
  if (goAt.includes(year)) return { year, age: year - 1990, level: '順', tags: ['正財年', GO], life };
  return { year, age: year - 1990, level: '平', tags: ['比肩年'], life };
}));
const ys = (list) => list.map((y) => y.year);

test('今年是升官年、近 5 年還有別的：改前列今年；late 時從明年看，今年記在 passed（畫面講一句為什麼）', () => {
  const tl = mk({ dutyAt: [2026], promoAt: [2029] });
  const a = promotionOutlook(tl);
  assert.deepEqual(ys(a.soon), [2026, 2029]);
  assert.equal(a.passed, null);
  const b = promotionOutlook(tl, { late: true });
  assert.deepEqual(ys(b.soon), [2029]);
  assert.equal(b.first.year, 2029);
  assert.equal(b.waitUntil, null);
  assert.equal(b.passed.year, 2026);
  assert.equal(b.passed.promo, 'duty');
  assert.deepEqual(ys(b.all), [2029]);
});

test('今年是近 5 年唯一的升官年：late 時改講要等到哪一年；整條只有今年：沒有升官年、退而求其次的衝年也不排今年', () => {
  const wait = promotionOutlook(mk({ promoAt: [2026, 2037] }), { late: true });
  assert.deepEqual(wait.soon, []);
  assert.equal(wait.waitUntil.year, 2037);
  assert.equal(wait.passed.year, 2026);
  const only = promotionOutlook(mk({ promoAt: [2026], goAt: [2030] }), { late: true });
  assert.equal(only.first, null);
  assert.equal(only.waitUntil, null);
  assert.equal(only.fallback.year, 2030);
  assert.equal(only.passed.year, 2026);
});

test('整條沒有升官年、今年是第一個衝的年份：late 時要動挑下一個衝年，今年記在 passed；今年衝但有升官年，最上面一句本來就不寫今年，不記', () => {
  const tl = mk({ goAt: [2026, 2028] });
  assert.equal(promotionOutlook(tl).fallback.year, 2026);
  const b = promotionOutlook(tl, { late: true });
  assert.equal(b.fallback.year, 2028);
  assert.equal(b.passed.year, 2026);
  assert.equal(b.passed.promo, null);
  // 今年是唯一的衝年：沒有升官年也沒有衝的年份，照樣講為什麼
  const lone = promotionOutlook(mk({ goAt: [2026] }), { late: true });
  assert.equal(lone.fallback, null);
  assert.equal(lone.passed.year, 2026);
  // 今年衝、2030 是升官年：最上面一句講 2030，今年不用交代
  const has = promotionOutlook(mk({ goAt: [2026], promoAt: [2030] }), { late: true });
  assert.deepEqual(ys(has.soon), [2030]);
  assert.equal(has.passed, null);
});

test('今年平平：late 時「近 5 年」是明年起的 5 年（2031 算進來），沒有 passed；年中（late 為假）結果和以前一樣', () => {
  const tl = mk({ promoAt: [2031, 2040] });
  const a = promotionOutlook(tl);
  assert.deepEqual(a.soon, []);
  assert.equal(a.waitUntil.year, 2031);
  const b = promotionOutlook(tl, { late: true });
  assert.deepEqual(ys(b.soon), [2031]);
  assert.equal(b.passed, null);
  assert.deepEqual(promotionOutlook(tl, { late: false }), a);
});

test('跳過今年不會把「有沒有排到 60 歲以後」算錯：沒有 60 歲以後的年份，untilOld 照舊是假；有的照舊是真', () => {
  const young = promotionOutlook(mk({ promoAt: [2040] }), { late: true });
  assert.equal(young.untilOld, false);
  assert.equal(young.workYears, 29);
  assert.equal(young.soonYears, 5);
  const near60 = promotionOutlook(mk({ promoAt: [2027], oldFrom: 2030 }), { late: true });
  assert.equal(near60.untilOld, true);
  assert.equal(near60.workYears, 3);
  // 今年 59 歲、今年是升官年：60 歲前只剩今年，跳過以後一年也沒有
  const last = promotionOutlook(mk({ promoAt: [2026], oldFrom: 2027 }), { late: true });
  assert.equal(last.workYears, 0);
  assert.equal(last.soonYears, 0);
  assert.equal(last.first, null);
  assert.equal(last.fallback, null);
  assert.equal(last.passed.year, 2026);
  assert.equal(last.untilOld, true);
});

test('yearLeftWord：今年的流年到立春剩多久，照實講不到一、兩、三個月', () => {
  const y0 = { year: 2026 };
  assert.equal(yearLeftWord({ y: 2026, m: 11, d: 6 }, y0), '剩不到三個月'); // 90 天
  assert.equal(yearLeftWord({ y: 2026, m: 12, d: 4 }, y0), '剩不到三個月'); // 62 天：比兩個月多，不能講不到兩個月
  assert.equal(yearLeftWord({ y: 2026, m: 12, d: 5 }, y0), '剩不到兩個月'); // 61 天
  assert.equal(yearLeftWord({ y: 2026, m: 12, d: 18 }, y0), '剩不到兩個月'); // 48 天
  assert.equal(yearLeftWord({ y: 2027, m: 1, d: 4 }, y0), '剩不到兩個月'); // 31 天
  assert.equal(yearLeftWord({ y: 2027, m: 1, d: 5 }, y0), '剩不到一個月'); // 30 天
  assert.equal(yearLeftWord({ y: 2027, m: 1, d: 20 }, y0), '剩不到一個月');
  assert.equal(yearLeftWord({ y: 2027, m: 2, d: 4 }, y0), '剩不到一個月'); // 立春當天
});

// ── 真的盤（虛構的人，2026-12-18 看，含星盤）：和工作頁同一條算法
const DEC = { y: 2026, m: 12, d: 18 };
const MID = { y: 2026, m: 6, d: 15 };
const chart = (y, m, d, h, g, today = DEC) => {
  const input = { date: { y, m, d }, time: h === null ? null : { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const bazi = buildBazi(input, { gender: g, today });
  const old = lifeAt(y, today.y) === 'old';
  const L = buildLifeline({ bazi, ziwei: buildZiwei(input, { gender: g, at: today }), natal: buildNatal(input), birth: input.date, today, gender: g, years: old ? 10 : 30 });
  return careerTimeline(L.years, null, { old });
};

test('真的盤：12 月看四個虛構的人，今年（2026）的升官年、衝年不排進最上面一句', () => {
  // 小芸（1981/3/3 08:00 女，45 歲）：今年七殺（扛責升）、明年正官。同一段時間只給一個答案以後
  // 用 2000/9/9 排，明年變成「平」、不是升官年，情境不成立，換人
  const yun = chart(1981, 3, 3, 8, '女');
  assert.equal(lateInYear(DEC, yun[0]), true);
  assert.deepEqual(promotionOutlook(yun).soon.map((y) => `${y.year}${y.shishen}`), ['2026七殺', '2027正官']);
  const yunL = promotionOutlook(yun, { late: true });
  assert.deepEqual(yunL.soon.map((y) => `${y.year}${y.shishen}`), ['2027正官']);
  assert.equal(yunL.passed.year, 2026);
  // 阿珍（1985/3/3 08:00 女，41 歲）：今年正官，下一個要等到 2037
  const zhen = promotionOutlook(chart(1985, 3, 3, 8, '女'), { late: true });
  assert.deepEqual(zhen.soon, []);
  assert.equal(zhen.waitUntil.year, 2037);
  assert.equal(zhen.passed.shishen, '正官');
  // 老周（1969/6/15 06:00 男，57 歲）：今年正官是 60 歲前唯一的升官年，也沒有別的衝年（原本用 1973/1/15，今年變成「平」，換人）
  const zhou = promotionOutlook(chart(1969, 6, 15, 6, '男'), { late: true });
  assert.equal(zhou.first, null);
  assert.equal(zhou.fallback, null);
  assert.equal(zhou.passed.year, 2026);
  // 阿輝（1968/11/11 11:00 男，58 歲）：60 歲前沒有升官年，改前要動挑今年，改後挑 2027。
  // V2 A3 前用阿德（1970/11/11 11:00），中和盤的次要喜用改了以後今年不再是衝的年份，換人
  const de = chart(1968, 11, 11, 11, '男');
  assert.equal(promotionOutlook(de).first, null);
  assert.equal(promotionOutlook(de).fallback.year, 2026);
  const deL = promotionOutlook(de, { late: true });
  assert.equal(deL.fallback.year, 2027);
  assert.equal(deL.passed.year, 2026);
  // 年中看同一個人：late 為假，和以前一樣排今年
  const deMid = chart(1968, 11, 11, 11, '男', MID);
  assert.equal(lateInYear(MID, deMid[0]), false);
  assert.equal(promotionOutlook(deMid, { late: lateInYear(MID, deMid[0]) }).fallback.year, 2026);
});

test('掃 120 個虛構的大人（12 月看）：late 時最上面一句的年份都不是今年；passed 只在今年本來會寫進去時才有', () => {
  const seen = { passedPromo: 0, passedGo: 0, quiet: 0 };
  for (let y = 1968; y <= 2005; y += 1) for (const [m, d, h, g] of [[1, 15, 6, '男'], [9, 9, 8, '女'], [11, 11, 11, '男']]) {
    if (lifeAt(y, DEC.y) !== 'work') continue;
    const tl = chart(y, m, d, h, g);
    const late = lateInYear(DEC, tl[0]);
    assert.equal(late, true, `${y}/${m}/${d}`);
    const a = promotionOutlook(tl);
    const b = promotionOutlook(tl, { late });
    const named = [...b.soon, b.waitUntil, b.fallback, b.first].filter(Boolean);
    assert.ok(named.every((r) => r.year !== tl[0].year), `${y}/${m}/${d}：${named.map((r) => r.year)}`);
    const wouldName = [...a.soon, a.waitUntil, a.fallback].filter(Boolean).some((r) => r.year === tl[0].year);
    assert.equal(Boolean(b.passed), wouldName, `${y}/${m}/${d}`);
    if (b.passed) seen[b.passed.promo ? 'passedPromo' : 'passedGo'] += 1;
    else seen.quiet += 1;
    assert.equal(b.untilOld, a.untilOld, `${y}/${m}/${d}`);
  }
  assert.ok(seen.passedPromo >= 1 && seen.passedGo >= 1 && seen.quiet >= 50, JSON.stringify(seen));
});

test('沒填出生時間：late 時各時辰的第一個升官年也從明年看；每一年的比例照舊含今年（時間軸那一列用）', () => {
  // 虛構的阿蓉沒填時辰（1983/9/9 女）：九成多的時辰排出來今年是升官年。
  // 原本用 1983/10/10，同一段時間只給一個答案以後只剩不到一成，換一個今年明顯是升官年的人
  const input = { date: { y: 1983, m: 9, d: 9 }, time: null, tz: 'Asia/Taipei', place: null, fold: null };
  const vs = birthVariants(input, { gender: '女', today: DEC });
  const a = careerShares(vs, { birth: input.date, today: DEC, gender: '女', years: 30 });
  const b = careerShares(vs, { birth: input.date, today: DEC, gender: '女', years: 30, late: true });
  assert.ok((a.first.get(2026) || 0) > 0.5, JSON.stringify([...a.first]));
  assert.equal(b.first.has(2026), false, JSON.stringify([...b.first]));
  const sum = [...b.first.values()].reduce((s, x) => s + x, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, String(sum));
  for (const y of b.first.keys()) assert.ok(y === 0 || y > 2026, String(y));
  // 每一年的比例不受影響：今年那一列照樣標幾成是升官年
  assert.deepEqual([...b.promo], [...a.promo]);
  assert.deepEqual([...b.go], [...a.go]);
});
