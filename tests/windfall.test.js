// 偏財指數與樂透號碼：分數範圍、各系統依據、號碼合法、可重現、加權有效、機率正確。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windfallDay, windfallOutlook, natalWealth, ziweiWealth, personalDayNumber, luckyNumbers, luckyProfile, GAMES, LEVELS } from '../js/core/windfall.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { isBad } from '../js/core/levels.js';
import { addDays, isoDate } from '../js/core/date.js';

const INPUT = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const BAZI = buildBazi(INPUT, { gender: '男', today: { y: 2026, m: 11, d: 24 } });
const ZIWEI = buildZiwei(INPUT, { gender: '男', at: { y: 2026, m: 11, d: 24 } });
const DAY = { y: 2026, m: 11, d: 24 };
const NATAL = buildNatal(INPUT);

test('偏財指數：每一項都有依據，分數在 5–95', () => {
  const r = windfallDay(DAY, { bazi: BAZI, natal: NATAL, ziwei: ZIWEI, birth: INPUT.date });
  assert.ok(r.score >= 5 && r.score <= 95);
  assert.deepEqual(r.parts.map((p) => p.system), ['八字', '八字本命', '紫微', '生命靈數', '當天']);
  assert.ok(r.parts.every((p) => p.text.length > 8));
  assert.ok(['偏財旺', '小有偏財', '平穩', '保守為宜'].includes(r.level));
  assert.ok(r.caiPosition.length >= 2); // 財神方位
});

test('沒有命盤時只用有的資料，不會出錯', () => {
  const r = windfallDay(DAY, {});
  assert.equal(r.parts.length, 0);
  assert.equal(r.score, 50);
});

test('本命偏財與「身能擔財」說明', () => {
  const n = natalWealth(BAZI);
  assert.ok(n.lines.length === 2);
  assert.ok(typeof n.pian === 'number');
  const z = ziweiWealth(ZIWEI);
  assert.ok(z.lines.some((l) => l.includes('財帛宮')));
  assert.ok(z.lines.some((l) => l.includes('化忌'))); // 這張盤財帛宮是天同化忌
});

test('流日數：8/15 生在 2026-11-24 是 5', () => {
  assert.equal(personalDayNumber({ m: 8, d: 15 }, DAY), 5);
});

test('未來 7 天走勢與最好的一天', () => {
  const o = windfallOutlook(DAY, 7, { bazi: BAZI, natal: NATAL, birth: INPUT.date });
  assert.equal(o.list.length, 7);
  assert.ok(o.list.every((d) => d.score <= o.best.score));
});

test('偏財和這一天的答案不打架：要守的日子最多到「平穩」，不會一邊寫守、一邊寫偏財旺；列出來的每一項加起來就是指數', () => {
  const seen = { 順: 0, 偏順: 0, 平: 0, 偏守: 0, 守: 0 };
  let capped = 0;
  for (let i = 0; i < 400; i += 1) {
    const date = addDays(DAY, i);
    const r = windfallDay(date, { bazi: BAZI, natal: NATAL, birth: INPUT.date });
    const v = verdictOfDay(date, { bazi: BAZI, natal: NATAL });
    seen[v.level] += 1;
    const day = r.parts.find((p) => p.system === '當天');
    assert.ok(day.text.startsWith(`你的這一天「${v.level}」：`), isoDate(date));
    if (isBad(v.level)) assert.ok(['平穩', '保守為宜'].includes(r.level), `${isoDate(date)} ${v.level} ${r.score}`);
    if (day.text.includes('最多算到「平穩」')) { capped += 1; assert.equal(r.score, 59); }
    const sum = r.parts.reduce((a, p) => a + p.delta, 50);
    assert.equal(r.score, Math.max(5, Math.min(95, sum)), isoDate(date));
  }
  assert.ok(Object.values(seen).every((n) => n > 5) && capped >= 3, `${JSON.stringify(seen)} ${capped}`);
});

test('頭獎機率與組合數一致', () => {
  const C = (n, k) => { let r = 1; for (let i = 0; i < k; i += 1) r = (r * (n - i)) / (i + 1); return Math.round(r); };
  assert.equal(GAMES.lotto649.odds, C(49, 6));
  assert.equal(GAMES.superlotto638.odds, C(38, 6) * 8);
  assert.equal(GAMES.dailycash.odds, C(39, 5));
});

test('號碼合法：不重複、在範圍內、由小到大；威力彩有第二區', () => {
  for (const id of Object.keys(GAMES)) {
    for (let i = 0; i < 200; i += 1) {
      const r = luckyNumbers(id, { random: true, profile: { digits: [1, 6], birthDay: 15, lifePath: 6 } });
      const g = GAMES[id];
      assert.equal(r.main.length, g.pick);
      assert.equal(new Set(r.main).size, g.pick);
      assert.ok(r.main.every((n) => n >= 1 && n <= g.max));
      assert.deepEqual(r.main, [...r.main].sort((a, b) => a - b));
      if (g.second) assert.ok(r.second >= 1 && r.second <= 8);
      else assert.equal(r.second, null);
      assert.ok(r.disclaimer.includes('機率都一樣'));
    }
  }
});

test('今日號碼可重現：同人同日同彩券固定，換一天就不同', () => {
  const a = luckyNumbers('lotto649', { seedKey: 'p-abc', date: DAY });
  const b = luckyNumbers('lotto649', { seedKey: 'p-abc', date: DAY });
  const c = luckyNumbers('lotto649', { seedKey: 'p-abc', date: { y: 2026, m: 11, d: 25 } });
  assert.deepEqual(a.main, b.main);
  assert.notDeepEqual(a.main, c.main);
});

test('加權有效：幸運尾數出現得比較多（統計檢查）', () => {
  const profile = luckyProfile({ bazi: BAZI, birth: INPUT.date, lifePathNumber: 6 });
  // 幸運五行和開運佈置、姓名搭配一樣取喜用神（這個命盤身強取財＝火）
  assert.equal(profile.element, '火');
  assert.deepEqual(profile.digits, [2, 7]);
  let lucky = 0;
  let other = 0;
  for (let i = 0; i < 3000; i += 1) {
    for (const n of luckyNumbers('dailycash', { random: true, profile: { digits: profile.digits } }).main) {
      if (profile.digits.includes(n % 10)) lucky += 1;
      else other += 1;
    }
  }
  // 39 個號碼裡幸運尾數約 8 個：不加權時約占 20%，加權 2 倍後應明顯更高
  assert.ok(lucky / (lucky + other) > 0.3, `幸運尾數占 ${(lucky / (lucky + other)).toFixed(2)}`);
});

test('身強身弱和喜用神一致：己丑 丁丑 壬子 辛丑（身弱 35%）不可以寫成「身能擔財」', () => {
  const b = buildBazi({ date: { y: 1950, m: 1, d: 17 }, time: { h: 2, mi: 0 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: '男', today: { y: 2026, m: 11, d: 24 } });
  assert.equal(b.pillars.map((p) => p.gan + p.zhi).join(' '), '己丑 丁丑 壬子 辛丑');
  assert.equal(yongShen(b).strength, '身弱');
  const text = natalWealth(b).lines.join('');
  assert.doesNotMatch(text, /身能擔財/);
  assert.match(text, /偏弱/);
});

test('扶抑：身弱的人偏財日不加分、劫財日反而加分（己未 丁丑 壬午 乙巳，身弱喜金水、忌土火）', async () => {
  const { dayFactors } = await import('../js/core/daily.js');
  const b = buildBazi({ date: { y: 1980, m: 1, d: 10 }, time: { h: 10, mi: 0 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: '男', today: { y: 2026, m: 11, d: 24 } });
  assert.equal(yongShen(b).strength, '身弱');
  const part = (r) => r.parts.find((x) => x.system === '八字');
  const bing = windfallDay({ y: 2026, m: 11, d: 28 }, { bazi: b }); // 丙午：偏財
  const gui = windfallDay({ y: 2026, m: 11, d: 25 }, { bazi: b }); // 癸卯：劫財
  assert.ok(part(bing).delta < 0, `偏財日 ${part(bing).delta}`);
  assert.ok(part(gui).delta > 0, `劫財日 ${part(gui).delta}`);
  assert.match(part(bing).text, /身弱/);
  // 同一天的原因講的也是忌神、不是喜用，兩邊不打架
  const f = dayFactors({ date: { y: 2026, m: 11, d: 28 }, bazi: b });
  assert.deepEqual([f.shishen, f.avoid, f.favor], ['偏財', '火', null]);
});

/** 把加密亂數換成固定的一串（xorshift32）：統計型的檢查每次跑結果都一樣 */
function fixedRandom(t, seed) {
  let s = seed >>> 0;
  t.mock.method(globalThis.crypto, 'getRandomValues', (buf) => {
    for (let i = 0; i < buf.length; i += 1) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; buf[i] = s >>> 0; }
    return buf;
  });
}

test('偏財文案不暗示選日子能提高中獎：等級建議不寫「小額嘗試」，說明寫「哪一天買，中獎機率都一樣」（G6）', (t) => {
  // 3,000 次抽出來的比例平均 2.36 倍、標準差 0.16，離下面的「2 倍」只有兩個多標準差：
  // 用真的亂數時每 133 次就會自己紅一次（2026-12-28 擋住一次上線），所以固定亂數，門檻不動
  fixedRandom(t, 20261228);
  for (const [, level, advice] of LEVELS) assert.doesNotMatch(advice, /小額嘗試|試試手氣|買彩券/, level);
  const r = luckyNumbers('lotto649', { seedKey: 'x', date: { y: 2026, m: 12, d: 18 } });
  assert.match(r.disclaimer, /哪一天買，中獎的機率都一樣/);
  // 隨機一組也照命盤加權：同一組權重，生日數字被抽中的次數明顯比其他號碼多
  const profile = { digits: [1, 6], birthDay: 15, lifePath: 6 };
  let hit15 = 0; let hit44 = 0;
  for (let i = 0; i < 3000; i += 1) {
    const x = luckyNumbers('lotto649', { random: true, profile });
    if (x.main.includes(15)) hit15 += 1;
    if (x.main.includes(44)) hit44 += 1;
  }
  assert.ok(hit15 > hit44 * 2, `15 號 ${hit15} 次、44 號 ${hit44} 次`);
  assert.ok(luckyNumbers('lotto649', { random: true, profile }).reasons.length > 0);
});
