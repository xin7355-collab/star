import test from 'node:test';
import assert from 'node:assert/strict';
import { RATINGS, LOG_KEEP, NEED_DAYS, ratingLabel, logKey, cleanLog, rate, entriesOf, dropPerson, askedDay, newestLogs } from '../js/core/day-log.js';
import { addDays, isoDate } from '../js/core/date.js';

// 測試用的虛構人物代號（不是真人）
const ME = 'p-0123456789abcdef';
const MOM = 'p-fedcba9876543210';

test('準度紀錄：問的是昨天，跨月跨年都對', () => {
  assert.deepEqual(askedDay({ y: 2026, m: 12, d: 22 }), { y: 2026, m: 12, d: 21 });
  assert.deepEqual(askedDay({ y: 2027, m: 1, d: 1 }), { y: 2026, m: 12, d: 31 });
  assert.deepEqual(askedDay({ y: 2028, m: 3, d: 1 }), { y: 2028, m: 2, d: 29 });
});

test('準度紀錄：記一天、同一天改一次只留最後那個；照日期由舊到新，只拿那個人的', () => {
  let log = rate({}, { y: 2026, m: 12, d: 21 }, ME, 1);
  log = rate(log, { y: 2026, m: 12, d: 19 }, ME, -1);
  log = rate(log, { y: 2026, m: 12, d: 20 }, MOM, 0);
  log = rate(log, { y: 2026, m: 12, d: 21 }, ME, 0);
  assert.deepEqual(entriesOf(log, ME), [{ date: { y: 2026, m: 12, d: 19 }, v: -1 }, { date: { y: 2026, m: 12, d: 21 }, v: 0 }]);
  assert.deepEqual(entriesOf(log, MOM), [{ date: { y: 2026, m: 12, d: 20 }, v: 0 }]);
  assert.equal(ratingLabel(log[logKey({ y: 2026, m: 12, d: 21 }, ME)]), '普通');
  assert.deepEqual(entriesOf(dropPerson(log, ME), ME), []);
  assert.equal(entriesOf(dropPerson(log, ME), MOM).length, 1, '刪自己的紀錄，別人的留著');
  assert.deepEqual(RATINGS.map((r) => r.label), ['順', '普通', '不順']);
  assert.ok(NEED_DAYS >= 30);
});

test('準度紀錄：讀進來的一律當成不可信——沒有這一天、代號不對、評分不是那三種的都丟掉', () => {
  const ok = { [`2026-12-21|${ME}`]: 1 };
  const bad = {
    [`2026-02-30|${ME}`]: 1, [`2026-13-01|${ME}`]: 1, [`1999-12-31|${ME}`]: 1, [`2101-01-01|${ME}`]: 1,
    '2026-12-20|': 1, '2026-12-20|<b>': 1, 'x|y': 1, [`2026-12-18|${ME}`]: 2, [`2026-12-17|${ME}`]: '1', [`2026-12-16|${ME}`]: null,
  };
  assert.deepEqual(cleanLog({ ...ok, ...bad }), ok);
  assert.equal(cleanLog([1]), null);
  assert.equal(cleanLog('x'), null);
  assert.deepEqual(entriesOf(null, ME), []);
  assert.deepEqual(cleanLog(JSON.parse('{"__proto__":{"x":1}}')), {});
});

test('準度紀錄：最多留三年，先丟最舊的', () => {
  const start = { y: 2026, m: 1, d: 1 };
  const all = Object.fromEntries(Array.from({ length: LOG_KEEP + 5 }, (_, i) => [logKey(addDays(start, i), ME), 1]));
  const list = entriesOf(all, ME);
  assert.equal(list.length, LOG_KEEP);
  assert.equal(isoDate(list[0].date), isoDate(addDays(start, 5)));
  assert.equal(newestLogs(Object.entries(all))[0][0], logKey(addDays(start, LOG_KEEP + 4), ME));
});
