// 年份括號歲數（2026-12-12 使用者：「年份會發生的事情，都括弧幾歲」）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageAt, yearAge, yearsAge, spanAge, ageToday, QUIZ_AGE, ADULT } from '../js/core/age.js';
import { buildBazi } from '../js/core/bazi.js';
import { yearsWithoutAge } from '../scripts/copy-rules.mjs';

test('年份括號實歲：年份減國曆出生年；不知道出生年、或年份早於出生年就只寫年份', () => {
  assert.equal(ageAt(2030, 1988), 42);
  assert.equal(ageAt(1988, 1988), 0);
  assert.equal(ageAt(1987, 1988), null);
  assert.equal(ageAt(2030, null), null);
  assert.equal(ageAt(2030.5, 1988), null);
  assert.equal(yearAge(2030, 1988), '2030（42 歲）');
  assert.equal(yearAge(2030, 1988, ' 年'), '2030 年（42 歲）');
  assert.equal(yearAge(2030, null), '2030');
  assert.equal(yearsAge([2028, 2029], 1988), '2028（40 歲）、2029（41 歲）');
  assert.equal(yearsAge([], 1988), '');
  assert.equal(spanAge(2030, 2039, 1988), '2030–2039（42–51 歲）');
  assert.equal(spanAge(2030, 2039, null), '2030–2039');
  // 頭尾同一年：不寫「2030–2030（42–42 歲）」
  assert.equal(spanAge(2030, 2030, 1988), '2030（42 歲）');
  assert.equal(spanAge(2030, 2030, null), '2030');
});

test('歲數用國曆出生年：1 月（立春前）出生的人，八字的年是前一年，用它會多算一歲', () => {
  const b = buildBazi({ date: { y: 1990, m: 1, d: 15 }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: '男', today: { y: 2026, m: 12, d: 12 } });
  assert.equal(b.pillarYear, 1989);
  assert.equal(b.birthYear, 1990);
  assert.equal(yearAge(2034, b.birthYear), '2034（44 歲）');
});

test('文案檢查認得每一種寫法：單一年份、「年」、區間開頭結尾都算有歲數；講月份不要求；出生前和金額不管', () => {
  assert.deepEqual(yearsWithoutAge('2028（40 歲）、2029 年（41 歲）、2030–2039（42–51 歲）', 1988), []);
  assert.deepEqual(yearsWithoutAge('2026 年 12 月要注意', 1988), []);
  assert.deepEqual(yearsWithoutAge('2028 要守財', 1988), ['2028']);
  assert.deepEqual(yearsWithoutAge('2030–2039 走正官運', 1988), ['2030', '2039']);
  assert.deepEqual(yearsWithoutAge('1975 年的老歌、月薪 2500 元', 1988), []);
  assert.deepEqual(yearsWithoutAge('2028 要守財', null), [], '不知道出生年就不檢查');
});

test('今天的實歲：今年生日還沒過少一歲；還沒出生、資料不完整回傳 null。興趣與性格測驗自己作答的年紀是 12 歲（國中）', () => {
  const b = { y: 2014, m: 9, d: 9 };
  assert.equal(ageToday(b, { y: 2026, m: 9, d: 8 }), 11);
  assert.equal(ageToday(b, { y: 2026, m: 9, d: 9 }), 12);
  assert.equal(ageToday(b, { y: 2026, m: 12, d: 17 }), 12);
  assert.equal(ageToday({ y: 2026, m: 1, d: 1 }, { y: 2026, m: 1, d: 1 }), 0);
  assert.equal(ageToday({ y: 2026, m: 12, d: 18 }, { y: 2026, m: 12, d: 17 }), null);
  assert.equal(ageToday(null, { y: 2026, m: 1, d: 1 }), null);
  assert.equal(ageToday({ y: 2000 }, { y: 2026, m: 1, d: 1 }), null);
  assert.equal(QUIZ_AGE, 12);
  assert.ok(QUIZ_AGE < ADULT);
});
