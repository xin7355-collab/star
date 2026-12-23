// 準度對照（day-check.js）：App 說順、說守的日子你過得怎麼樣，是不是碰巧。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDays, checkLog } from '../js/core/day-check.js';
import { NEED_DAYS } from '../js/core/day-log.js';
import { addDays, isoDate } from '../js/core/date.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { verdictOfDay } from '../js/core/verdict.js';

const START = { y: 2027, m: 1, d: 1 };
// 固定的亂數：同一天、同一個種子永遠是同一個數，測試每次跑都一樣
const noise = (date, seed) => {
  let x = seed * 2654435761;
  for (const c of isoDate(date)) {
    x = Math.imul(x ^ c.charCodeAt(0), 2246822519);
    x ^= x >>> 13;
    x = Math.imul(x, 3266489917);
    x ^= x >>> 16;
  }
  return (x >>> 0) / 4294967296;
};
const dirOf = (u) => (u < 0.35 ? 'good' : u < 0.7 ? 'flat' : 'bad');
const V = { good: 1, flat: 0, bad: -1 };
// 假的兩家：合起來的答案就是甲說的，乙和甲沒有關係
const said = (date) => ({ dir: dirOf(noise(date, 11)), sides: [{ system: '甲', dir: dirOf(noise(date, 11)) }, { system: '乙', dir: dirOf(noise(date, 23)) }] });
const logOf = (n, rate, from = START) => Array.from({ length: n }, (_, i) => addDays(from, i)).map((date) => ({ date, v: rate(date) }));

test('每滿 30 天對一次：45 天只用前 30 天，後來多記的不影響；不到 30 天、只記一種都說還缺什麼', async () => {
  assert.equal(NEED_DAYS, 30);
  assert.deepEqual([0, 29, 30, 59, 60, 1100].map(checkDays), [0, 0, 30, 30, 60, 1080]);
  const rate = (date) => V[dirOf(noise(date, 33))];
  const a = await checkLog(logOf(30, rate), said);
  const b = await checkLog([...logOf(30, rate), ...logOf(15, () => 1, addDays(START, 30))], said);
  assert.deepEqual(b, a);
  assert.deepEqual([a.n, a.next, a.need], [30, 60, '']);
  assert.deepEqual(await checkLog(logOf(29, rate), said), { n: 0, next: 30, need: '滿 30 天才對得出來', all: null, each: [] });
  const same = await checkLog(logOf(30, () => 0), said);
  assert.equal(same.need, '這 30 天裡要有過得順、也有不順的日子才比得出來');
  assert.equal(same.all, null);
});

test('天天對得上、天天相反、沒有關係：三種各講各的；次數照每一天實際的評分數', async () => {
  const hit = await checkLog(logOf(60, (d) => V[said(d).dir]), said);
  assert.equal(hit.all.level, 'strong');
  assert.equal(hit.all.pct, 1);
  const days = logOf(60, () => 0).map((e) => said(e.date).dir);
  const count = (dir) => days.filter((d) => d === dir).length;
  assert.deepEqual([hit.all.good, hit.all.flat, hit.all.bad], [[count('good'), 0, 0], [0, count('flat'), 0], [0, 0, count('bad')]]);
  assert.deepEqual(hit.each.map((s) => [s.system, s.level]), [['甲', 'strong'], ['乙', 'none']]);
  const opposite = await checkLog(logOf(60, (d) => -V[said(d).dir]), said);
  assert.deepEqual([opposite.all.level, opposite.all.pct], ['against', 1]);
  assert.deepEqual(opposite.all.good, [0, 0, count('good')]);
  const none = await checkLog(logOf(60, (d) => V[dirOf(noise(d, 44))]), said);
  assert.equal(none.all.level, 'none');
  assert.ok(none.all.pct > 20, `${none.all.pct}`);
});

test('忘了記的日子跳過，拿那一天自己的答案來比，不會往前遞補', async () => {
  const all = logOf(45, (d) => V[said(d).dir]);
  const gaps = all.filter((_, i) => i % 3 !== 1); // 45 天裡記了 30 天
  assert.equal(gaps.length, 30);
  const r = await checkLog(gaps, said);
  assert.equal(r.all.level, 'strong');
  assert.equal(r.all.good[0] + r.all.flat[1] + r.all.bad[2], 30, '每一天都對上自己那一天');
});

test('評分和 App 說的完全無關、但一連好幾天都差不多：說「對得上」的不超過一成（把每天打亂來比的話會變多）', async () => {
  let wrong = 0;
  for (let k = 0; k < 60; k += 1) {
    const from = addDays(START, k * 71);
    let mood = 0;
    // App 說的也一連幾天一樣（占星就是這樣）：最容易把碰巧當成準的情況
    const slow = (date) => { const dir = dirOf((noise(date, 5) + noise(addDays(date, -1), 5) + noise(addDays(date, -2), 5)) / 3 * 1.6 - 0.3); return { dir, sides: [{ system: '甲', dir }] }; };
    const r = await checkLog(logOf(60, (d) => { mood = mood * 0.8 + (noise(d, 100 + k) - 0.5); return mood > 0.18 ? 1 : mood < -0.18 ? -1 : 0; }, from), slow);
    if (r.all && r.all.level === 'strong') wrong += 1;
  }
  assert.ok(wrong <= 6, `60 次裡有 ${wrong} 次說對得上`);
});

test('真的命盤（虛構的王小明）：八字、占星各一行；只算得出一家時不重複列；每算 60 天讓出一次主執行緒', async () => {
  const input = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const bazi = buildBazi(input, { gender: '男', today: START });
  const natal = buildNatal(input);
  const both = (date) => verdictOfDay(date, { bazi, natal });
  let paused = 0;
  const r = await checkLog(logOf(90, (d) => V[both(d).dir]), both, async () => { paused += 1; });
  assert.equal(r.all.level, 'strong');
  assert.deepEqual(r.each.map((s) => s.system), ['八字', '占星']);
  // 八字 60 天一輪：錯開 60 的倍數是原來那一串，再準也不會寫 1%
  const own = await checkLog(logOf(60, (d) => V[both(d).sides[0].dir]), both);
  assert.deepEqual([own.each[0].level, own.each[0].pct], ['strong', 2]);
  assert.ok(paused >= 17, `${paused}`);
  const only = await checkLog(logOf(60, (d) => V[both(d).dir]), (date) => verdictOfDay(date, { bazi }));
  assert.deepEqual(only.each, []);
  assert.ok(only.all.good[0] > 0);
});
