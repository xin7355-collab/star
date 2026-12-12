// 沒填出生時間：出生那天切成「八字不一樣」的幾段、用分鐘數當權重，算「幾成的出生時間」是同一個結果。離線可跑。
// 虛構的日期：1995-04-05 清明在 14:08 多交接（14:09 起是新的月柱，未時被切成兩段）、1995-02-04 立春在 15:12 交接（年柱、月柱都換）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birthVariants, jieMinute, shareOf, shareWord, careerShares, loveShares, SLOT_RANGE, hm } from '../js/core/birth-variants.js';
import { HOUR_SLOTS } from '../js/core/hour-windows.js';

const TODAY = { y: 2026, m: 12, d: 12 };
const day = (y, m, d) => ({ date: { y, m, d }, time: null, tz: 'Asia/Taipei', place: null, fold: null });
const pillar = (b, i) => `${b.pillars[i].gan}${b.pillars[i].zhi}`;

test('平常的日子：13 段（早子、晚子各 1 小時，其他 2 小時），加起來 1440 分鐘；時柱對得上時辰，晚子是隔天的日柱', () => {
  const vs = birthVariants(day(1990, 8, 15), { gender: '男', today: TODAY });
  assert.equal(vs.jie, null);
  assert.equal(vs.total, 1440);
  assert.deepEqual(vs.variants.map((v) => v.id), HOUR_SLOTS.map((s) => s.id));
  for (const v of vs.variants) {
    const slot = HOUR_SLOTS.find((s) => s.id === v.slot);
    assert.equal(v.minutes, slot.id === 'zi0' || slot.id === 'zi1' ? 60 : 120, v.id);
    assert.equal(v.bazi.pillars[3].zhi, slot.zhi, v.id);
    assert.equal(`${v.from}–${v.to}`, `${hm(SLOT_RANGE[v.slot][0])}–${hm(SLOT_RANGE[v.slot][1])}`);
  }
  const [zi0, zi1] = [vs.variants[0], vs.variants[12]];
  assert.notEqual(pillar(zi0.bazi, 2), pillar(zi1.bazi, 2), '預設 23 點換日：晚子時是隔天的日柱');
});

test('交節氣的那天：交接的時辰切成兩段，前後月柱不同；只取中點會漏掉前面那一段', () => {
  const input = day(1995, 4, 5);
  const j = jieMinute(input, { gender: '男', sect: 1, today: TODAY });
  assert.equal(hm(j), '14:09');
  const vs = birthVariants(input, { gender: '男', today: TODAY });
  assert.equal(vs.jie.at, '14:09');
  assert.equal(vs.variants.length, 14);
  assert.equal(vs.total, 1440);
  const wei = vs.variants.filter((v) => v.slot === 'wei');
  assert.deepEqual(wei.map((v) => [v.label, v.from, v.to, v.minutes]), [['未時（14:09 前）', '13:00', '14:09', 69], ['未時（14:09 起）', '14:09', '15:00', 51]]);
  assert.equal(pillar(wei[0].bazi, 1), '己卯');
  assert.equal(pillar(wei[1].bazi, 1), '庚辰');
  // 交接前的時辰都是舊的月柱、之後都是新的
  for (const v of vs.variants) assert.equal(pillar(v.bazi, 1), v.to <= '14:09' ? '己卯' : '庚辰', v.label);
  // 立春：年柱也換
  const lc = birthVariants(day(1995, 2, 4), { gender: '男', today: TODAY });
  assert.ok(lc.jie, '立春那天要切');
  const before = lc.variants.find((v) => v.to <= lc.jie.at);
  const after = lc.variants.at(-1);
  assert.notEqual(pillar(before.bazi, 0), pillar(after.bazi, 0));
});

test('記得大概時段：只排那幾個時辰；不認得的代碼當不知道', () => {
  const am = birthVariants(day(1990, 8, 15), { gender: '男', today: TODAY, window: 'morning' });
  assert.equal(am.window, 'morning');
  assert.deepEqual(am.variants.map((v) => v.slot), ['chen', 'si']);
  assert.equal(am.total, 240);
  assert.equal(birthVariants(day(1990, 8, 15), { today: TODAY, window: '亂寫' }).variants.length, 13);
});

test('幾成：用分鐘數加權（被切開的時辰兩段不一樣長）；差不到半個百分點才講整數成', () => {
  const vs = { total: 1440, variants: [{ minutes: 60, k: ['a'] }, { minutes: 120, k: ['a', 'b', 'b'] }, { minutes: 1260, k: ['b'] }] };
  const m = shareOf(vs, (v) => v.k);
  assert.equal(m.get('a'), 180 / 1440);
  assert.equal(m.get('b'), 1380 / 1440, '同一段重複的結果只算一次');
  assert.equal(shareOf({ total: 0, variants: [] }, () => []).size, 0);
  assert.equal(shareWord(1), '每個時辰都是');
  assert.equal(shareWord(1380 / 1440), '九成以上', '只差晚子時那一小時：不能講成十成');
  assert.equal(shareWord(0.92), '九成以上');
  assert.equal(shareWord(0.9), '九成');
  assert.equal(shareWord(0.5), '五成');
  assert.equal(shareWord(0.2), '兩成', '台灣口語講「兩成」');
  assert.equal(shareWord(0.04), '不到一成');
  assert.equal(shareWord(0.05), '不到一成', '5% 只有半成：講「一成」是灌水');
  assert.equal(shareWord(0.1), '一成');
});

// 讀的人把「六成」當 60%、「近六成」當 55%～60%、「六成多」當 60%～65%、「不到一成」當 10% 以下。
// 以前各自四捨五入：虛構的 1995-04-05（清明那天）第一個升官年 59.0%、3.5%、37.5% 寫成「六成、不到一成、四成」，
// 一加就超過十成，講得再像老師也會被挑出來。
const DIGITS = '一兩三四五六七八九';
function readAs(w) {
  if (w === '每個時辰都是') return [0.995, 1];
  if (w === '九成以上') return [0.9, 1];
  if (w === '不到一成') return [0, 0.1];
  const m = new RegExp(`^(近)?([${DIGITS}])成(多)?$`).exec(w);
  assert.ok(m, `沒見過的說法：${w}`);
  const n = (DIGITS.indexOf(m[2]) + 1) / 10;
  return m[1] ? [n - 0.05, n] : m[3] ? [n, n + 0.05] : [n - 0.005, n + 0.005];
}
test('幾成的說法照讀的人的理解要包得住真正的比例：一整組（第一個升官年）加起來不會超過十成', () => {
  for (let i = 1; i < 1000; i += 1) {
    const [lo, hi] = readAs(shareWord(i / 1000));
    assert.ok(i / 1000 >= lo - 1e-9 && i / 1000 <= hi + 1e-9, `${i / 1000} → ${shareWord(i / 1000)}`);
  }
  assert.deepEqual([0.59, 0.035, 0.375].map(shareWord), ['近六成', '不到一成', '近四成']);
  assert.deepEqual([0.41, 0.52, 0.15].map(shareWord), ['四成多', '五成多', '近兩成']);
  // 真的排盤：第一個升官年每張盤剛好一個答案，每個說法都要如實
  const input = day(1995, 4, 5);
  const vs = birthVariants(input, { gender: '女', today: TODAY });
  const first = careerShares(vs, { birth: input.date, today: TODAY, gender: '女', years: 30 }).first;
  for (const x of first.values()) {
    const [lo, hi] = readAs(shareWord(x));
    assert.ok(x >= lo - 1e-9 && x <= hi + 1e-9, `${x} → ${shareWord(x)}`);
  }
});

test('工作和感情年份在各種盤上的結果：每一年的比例在 0～1，升官的比例不會超過衝的比例', () => {
  const input = day(1995, 4, 5);
  const vs = birthVariants(input, { gender: '女', today: TODAY });
  const cs = careerShares(vs, { birth: input.date, today: TODAY, gender: '女', years: 30 });
  assert.equal(cs.count, 14);
  for (const m of [cs.go, cs.promo, cs.hold]) for (const [y, x] of m) {
    assert.ok(y >= 2026 && y < 2056, String(y));
    assert.ok(x > 0 && x <= 1 + 1e-9, `${y}：${x}`);
  }
  // 升官年一定也是衝的年份：升官的比例不會比衝的大
  for (const [y, x] of cs.promo) assert.ok(x <= (cs.go.get(y) || 0) + 1e-9, String(y));
  // 第一個升官年：每張盤剛好一個答案（沒有的算 0），加起來是全部
  const sum = [...cs.first.values()].reduce((s, x) => s + x, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, String(sum));
  for (const y of cs.first.keys()) assert.ok(y === 0 || (cs.promo.get(y) || 0) > 0, `第一個升官年 ${y} 一定也在升官年的比例裡`);
  const ls = loveShares(vs, { gender: '女', today: TODAY });
  assert.equal(ls.count, 14);
  for (const m of [ls.good, ls.care]) for (const [y, x] of m) {
    assert.ok(y >= 2026 && y < 2036, String(y));
    assert.ok(x > 0 && x <= 1 + 1e-9);
  }
});
