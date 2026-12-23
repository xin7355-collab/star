// 大人的工作時間軸排到 60 歲以後（第三十二輪）。2026-12-18 用 120 位虛構的大人（1967–2007 生，今天 18～59 歲）掃描：
// 87 位的 30 年時間軸排到 60 歲以後，28 位在 60 歲以後標升官年（55 歲的大舅寫「要等到 2039（68 歲）正官年」，
// 59 歲的二伯寫「近 5 年就有升官年：2030（63 歲）正官年」），60 歲以後的年份還寫「找夥伴、組團隊」「加薪、存錢與理財」；
// 大運從 60 歲以後才開始的，也寫「可以提早準備：跑業務、開發客戶」。
// 改成和人生時間軸同一套：每一年照那一年的年紀，60 歲以後照長輩講、不算升官年；60 歲前一個字都不變。離線可跑。
// V2 A3（中和盤的次要喜用不取和主要互剋的）後，大舅、二伯的流年好壞變了，「以前標的升官年」那條改用堂叔、姑丈（身強的盤）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { yearOf } from '../js/core/lifeline-texts.js';
import { lifePath } from '../js/core/numerology.js';
import { buildCareer, careerTimeline, promotionOutlook } from '../js/core/career.js';
import { birthVariants, careerShares } from '../js/core/birth-variants.js';
import { GO_TAGS } from '../js/core/jobs.js';
import { ageToday, OLD_AGE } from '../js/core/age.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const GO = GO_TAGS.find((t) => !t.endsWith('年')) || GO_TAGS[0];
const mk = (y, m, d, h) => ({ date: { y, m, d }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
// 和工作頁一樣：大人排 30 年
const lifeOf = (I, gender) => buildLifeline({ bazi: buildBazi(I, { gender, today: TODAY }), ziwei: buildZiwei(I, { gender, at: TODAY }), natal: buildNatal(I), birth: I.date, today: TODAY, gender, years: 30 });
// 改之前的判斷：拿掉每一年的年紀（life），整條都當上班年紀
const legacy = (years) => careerTimeline(years.map(({ life, ...y }) => y));
const at = (tl, year) => tl.find((y) => y.year === year);
const yearAge = (y) => `${y.year}（${y.age}）`;

const DAJIU = () => mk(1971, 5, 17, 20); // 大舅：55 歲，男
const ERBO = () => mk(1967, 1, 1, 12); // 二伯：59 歲，男
const TANGSHU = () => mk(1971, 5, 3, 13); // 堂叔：55 歲，男
const GUZHANG = () => mk(1967, 1, 3, 12); // 姑丈：59 歲，男
const CHENG = () => mk(1979, 12, 16, 21); // 阿成：47 歲，男
const XIAOMING = () => mk(1990, 8, 15, 6); // 王小明：36 歲，男

test('60 歲以後的年份：衝穩守照算，不標升官年，重點和做法照長輩講；59 歲那年照舊', () => {
  const Y = (year, level, life, ...tags) => ({ year, age: year - 1970, level, life, tags });
  const tl = careerTimeline([
    Y(2029, '順', 'work', '正官年', GO),
    Y(2030, '順', 'old', '正官年', GO),
    Y(2031, '偏順', 'old', '七殺年', GO),
    Y(2032, '守', 'old', '傷官年'),
  ]);
  assert.deepEqual(tl.map((y) => [y.year, y.age, y.old, y.mode, y.promo]), [
    [2029, 59, false, 'go', 'rank'],
    [2030, 60, true, 'go', null],
    [2031, 61, true, 'go', null],
    [2032, 62, true, 'hold', null],
  ]);
  for (const y of tl.slice(1)) {
    const o = yearOf(y.shishen, 'old');
    assert.deepEqual([y.focus, y.do, y.watch], [o.core, o.life, o.watch], `${y.year}`);
  }
  assert.deepEqual([tl[0].focus, tl[0].do], ['升遷、責任與名聲', '爭取升遷、考公職或證照、進制度完整的公司']);
  // 沒帶年紀（舊的呼叫方式）照上班年紀算
  assert.equal(careerTimeline([{ year: 2030, age: 60, level: '順', tags: ['正官年', GO] }])[0].promo, 'rank');
});

test('升官年只算 60 歲前：近 5 年、要等到哪一年、退而求其次的衝年都不會落在 60 歲以後', () => {
  // by：出生年；promoAt：衝的正官年；goAt：衝但不是官星的年份
  const line = (by, promoAt = [], goAt = [], opt = {}) => careerTimeline(Array.from({ length: 30 }, (_, i) => {
    const year = 2026 + i;
    const age = year - by;
    const base = { year, age, life: age >= OLD_AGE ? 'old' : 'work' };
    if (promoAt.includes(year)) return { ...base, level: '順', tags: ['正官年', GO] };
    if (goAt.includes(year)) return { ...base, level: '順', tags: ['正財年', GO] };
    return { ...base, level: '平', tags: ['比肩年'] };
  }), null, opt);
  // 55 歲：60 歲前只有 5 年（2026–2030）；68、77 歲的官星年不算，63 歲的衝年也不拿來當退而求其次
  const a = promotionOutlook(line(1971, [2039, 2048], [2034]));
  assert.deepEqual([a.all, a.soon, a.first, a.waitUntil, a.fallback], [[], [], null, null, null]);
  assert.deepEqual([a.span, a.workYears, a.untilOld, a.soonYears], [30, 5, true, 5]);
  assert.equal(promotionOutlook(line(1971, [2039], [2028, 2034])).fallback.year, 2028);
  // 59 歲：60 歲前只剩今年，「近 5 年」只看這 1 年
  const b = promotionOutlook(line(1967, [2030]));
  assert.deepEqual([b.soon, b.workYears, b.soonYears, b.untilOld], [[], 1, 1, true]);
  assert.equal(promotionOutlook(line(1967, [2026])).soon[0].year, 2026);
  // 36 歲：59 歲那年照算，62 歲的不算
  const c = promotionOutlook(line(1990, [2049, 2052]));
  assert.deepEqual(c.all.map((y) => y.year), [2049]);
  assert.equal(c.waitUntil.year, 2049);
  assert.deepEqual([c.workYears, c.untilOld], [24, true]);
  // 20 歲：30 年都在 60 歲前，照舊
  const d = promotionOutlook(line(2006, [2050]));
  assert.deepEqual([d.waitUntil.year, d.workYears, d.untilOld, d.soonYears], [2050, 30, false, 5]);
  // 長輩（old）：整條都不算
  const e = promotionOutlook(line(1950, [2030], [2027], { old: true }));
  assert.deepEqual([e.all, e.fallback, e.workYears, e.soonYears], [[], null, 0, 0]);
});

test('堂叔（55 歲）、姑丈（59 歲）：以前 60 歲以後標的升官年都不算了，60 歲前沒有升官年也沒有衝的年份', () => {
  for (const [I, gender, name, before, work] of [
    [TANGSHU(), '男', '堂叔', ['2034（63）', '2035（64）', '2044（73）'], 5],
    [GUZHANG(), '男', '姑丈', ['2042（75）', '2043（76）', '2052（85）'], 1],
  ]) {
    const L = lifeOf(I, gender);
    const tl = careerTimeline(L.years);
    // 改之前：這幾年是衝的正官、七殺年，標成升官年
    assert.deepEqual(legacy(L.years).filter((y) => y.promo).map(yearAge), before, name);
    for (const yr of before.map((t) => Number(t.slice(0, 4)))) {
      const y = at(tl, yr);
      assert.deepEqual([y.old, y.mode, y.promo], [true, 'go', null], `${name} ${yr}`);
      assert.equal(y.focus, yearOf(y.shishen, 'old').core, `${name} ${yr}`);
    }
    const o = promotionOutlook(tl);
    assert.deepEqual([o.all, o.soon, o.waitUntil, o.fallback, o.workYears, o.untilOld], [[], [], null, null, work, true], name);
  }
});

test('阿成（47 歲）60 歲前沒有升官年，退而求其次挑 2034；王小明（36 歲）59 歲那年的升官年照算，60 歲起的年份照長輩講', () => {
  const cheng = promotionOutlook(careerTimeline(lifeOf(CHENG(), '男').years));
  assert.deepEqual([cheng.first, cheng.fallback.year, cheng.fallback.age, cheng.workYears], [null, 2034, 55, 13]);
  const L = lifeOf(XIAOMING(), '男');
  const tl = careerTimeline(L.years);
  const o = promotionOutlook(tl);
  assert.deepEqual(o.all.map(yearAge), ['2049（59）']);
  assert.equal(o.waitUntil.year, 2049);
  assert.deepEqual(tl.filter((y) => y.old).map((y) => y.year), [2050, 2051, 2052, 2053, 2054, 2055]);
  // 60 歲前和改之前一模一樣
  assert.deepEqual(tl.filter((y) => !y.old), legacy(L.years).filter((y) => y.age < OLD_AGE).map((y) => ({ ...y, old: false })));
});

test('120 位虛構的大人（18～59 歲）：60 歲前每一年和改之前一樣；60 歲以後衝穩守照算、不標升官年、講長輩的話', () => {
  const people = [];
  for (let i = 0; people.length < 120; i += 1) {
    const I = mk(1967 + (i % 41), 1 + ((i * 7) % 12), 1 + ((i * 11) % 28), (i * 5) % 24);
    const age = ageToday(I.date, TODAY);
    if (age < 18 || age >= OLD_AGE) continue;
    people.push({ I, gender: i % 2 ? '女' : '男' });
  }
  let cross = 0;
  let oldPromoPeople = 0;
  let oldPromoYears = 0;
  let waitOld = 0;
  for (const { I, gender } of people) {
    const L = lifeOf(I, gender);
    const tl = careerTimeline(L.years);
    const was = legacy(L.years);
    const tag = `${I.date.y}/${I.date.m}/${I.date.d}`;
    if (tl.some((y) => y.old)) cross += 1;
    const op = was.filter((y) => y.age >= OLD_AGE && y.promo);
    if (op.length) oldPromoPeople += 1;
    oldPromoYears += op.length;
    const wo = promotionOutlook(was).waitUntil;
    if (wo && wo.age >= OLD_AGE) waitOld += 1;
    tl.forEach((y, k) => {
      if (y.age < OLD_AGE) assert.deepEqual(y, { ...was[k], old: false }, `${tag} ${y.year}`);
      else {
        assert.deepEqual([y.old, y.mode, y.promo], [true, was[k].mode, null], `${tag} ${y.year}`);
        if (y.shishen) assert.equal(y.do, yearOf(y.shishen, 'old').life, `${tag} ${y.year}`);
      }
    });
    const o = promotionOutlook(tl);
    for (const y of [...o.all, o.first, o.waitUntil, o.fallback].filter(Boolean)) assert.ok(y.age < OLD_AGE, `${tag} ${y.year}（${y.age}）`);
  }
  // 掃描真的有掃到問題：改之前 25 位在 60 歲以後標了 45 個升官年，14 位「要等到」的升官年在 60 歲以後
  // （人數跟著流年好壞的判法變：V2 A3 前是 28、59、12，同一段時間只給一個答案前是 26、56、11）
  assert.deepEqual([people.length, cross, oldPromoPeople, oldPromoYears, waitOld], [120, 87, 25, 45, 14]);
});

test('沒填出生時間：各時辰「是升官年」「第一個升官年」也只算 60 歲前（大舅不填時辰）', () => {
  const I = { date: { y: 1971, m: 5, d: 17 }, time: null, tz: 'Asia/Taipei', place: null, fold: null };
  const vs = birthVariants(I, { gender: '男', today: TODAY });
  const s = careerShares(vs, { birth: I.date, today: TODAY, gender: '男', years: 30 });
  const born = I.date.y;
  assert.ok([...s.go.keys()].some((yr) => yr - born >= OLD_AGE), '60 歲以後照樣算衝（畫面講成「動」）');
  assert.deepEqual([...s.promo.keys()].filter((yr) => yr - born >= OLD_AGE), []);
  assert.deepEqual([...s.first.keys()].filter((yr) => yr && yr - born >= OLD_AGE), []);
});

test('大運：下一步從 60 歲以後才開始的照長輩講（大舅 2035、二伯 2028），60 歲前開始的照舊（阿成 2032）', () => {
  const dayunOf = (I, gender, name) => {
    const bazi = buildBazi(I, { gender, today: TODAY });
    const lp = lifePath(I.date);
    return buildCareer({ natal: buildNatal(I), bazi, ziwei: buildZiwei(I, { gender, at: TODAY }), birth: I.date, today: TODAY, lifePathNumber: lp.number ?? lp, who: name }).future.dayun;
  };
  for (const [I, name, start] of [[DAJIU(), '大舅', 2035], [ERBO(), '二伯', 2028]]) {
    const d = dayunOf(I, '男', name);
    assert.equal(d.next.startYear, start, name);
    const w = yearOf(d.next.shishen, 'old');
    assert.deepEqual([d.next.old, d.next.focus, d.next.life, d.next.watch, d.next.do], [true, w.core, w.life, w.watch, undefined], name);
    // 現在這步大運是 60 歲前開始的：照舊講工作
    assert.equal(d.current.old, false, name);
    assert.ok(d.current.do, name);
  }
  const c = dayunOf(CHENG(), '男', '阿成');
  assert.deepEqual([c.next.startYear, c.next.old, c.next.do], [2032, false, '把本業做穩、加薪、存錢與理財']);
});
