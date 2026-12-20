// 紫微童限（還沒走第一步大限）：綜合解讀、紫微工具、工作頁共用同一個「現在這一步大限」判斷（V2 第 1 輪 B1）。
// 重現：虛構的 2023-01-17 16:00 女孩，五行局是火六局（虛歲 6 歲才走第一步大限），2026-12-20 虛歲 5 歲還在童限。
// iztro 童限時的 decadalIndex 指童限那一宮（福德宮），綜合解讀以前直接拿來用，寫成「福德大限（106–115 歲）」；
// 命盤格子把那一宮標成「目前大限」。同一天 10:00 出生（第一步從 5 歲起）已經在命宮大限，照常寫。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei } from '../js/core/ziwei.js';
import { decadalNow } from '../js/core/ziwei-pattern.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { buildReading } from '../js/core/reading.js';
import { buildCareer } from '../js/core/career.js';

const TODAY = { y: 2026, m: 12, d: 20 };
const girl = (h) => ({ date: { y: 2023, m: 1, d: 17 }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null });
const chart = (h) => buildZiwei(girl(h), { gender: '女', at: TODAY });

test('decadalNow：童限是 null；已經進大限是那一宮；沒有流運資料也是 null', () => {
  const z16 = chart(16);
  assert.equal(z16.horoscope.age, 5);
  assert.equal(Math.min(...z16.palaces.map((p) => p.decadal[0])), 6, '火六局：虛歲 6 歲才走第一步大限');
  assert.equal(decadalNow(z16), null);
  const z10 = chart(10);
  const now = decadalNow(z10);
  assert.equal(now.name, '命宮');
  assert.deepEqual(now.decadal, [5, 14]);
  assert.equal(decadalNow(buildZiwei(girl(10), { gender: '女' })), null, '沒有 at 就沒有流運');
});

test('綜合解讀：童限時「這十年」沒有紫微大限，不寫幾十年後的大限歲數', () => {
  const r16 = buildReading({ ziwei: chart(16), birth: girl(16).date, today: TODAY, gender: '女' });
  assert.ok(!r16.signals.decade.some((d) => d.system === '紫微'), JSON.stringify(r16.signals.decade));
  assert.doesNotMatch(JSON.stringify(r16), /106–115/);
  const r10 = buildReading({ ziwei: chart(10), birth: girl(10).date, today: TODAY, gender: '女' });
  assert.deepEqual(r10.signals.decade.filter((d) => d.system === '紫微').map((d) => d.source), ['命宮大限（5–14 歲）']);
});

test('紫微工具與工作頁：童限時沒有「現在」這一步，下一步是第一步大限', () => {
  const z16 = chart(16);
  const S = ziweiSummary(z16, { life: 'young' });
  assert.ok(!S.decades.some((d) => d.current));
  assert.deepEqual(S.preDecade, { age: 5, first: 6 });
  const c = buildCareer({ ziwei: z16, birth: girl(16).date, today: TODAY, young: true });
  assert.equal(c.future.decade.current, null);
  assert.match(c.future.decade.next.ages, /^虛歲 6–15 歲$/);
  const c10 = buildCareer({ ziwei: chart(10), birth: girl(10).date, today: TODAY, young: true });
  assert.equal(c10.future.decade.current.palace, '命宮');
});
