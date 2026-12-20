// 排盤用的「標準時間」與沒填時間時的節氣日（V2 第 1 輪 A1、A2）。
// A1：台灣 1945-09-21 從 UTC+9 改回 +8。以前取「出生那年 1/1 和 7/1 偏移的較小值」當標準時間，1945 年兩天都是 +9，
//     9/21 以後出生的人被當成 +9、多算 1 小時：06:30 排成辰時、12/31 22:30 跨過 23 點連日柱都換。
//     日本統治時期的 UTC+9 在 1937 年 10–12 月被當成日光節約減 1 小時，1938 年起又不減，前後不一致。
// A2：海外出生沒填時間，以前把出生地日期的 0:00、23:59 直接當台灣時間排，交節氣的提醒會放錯天。
// 例子都是虛構的出生資料。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, baziClock } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { standardOffsetMinutes, localToUtc } from '../js/core/tz.js';
import { isDstDay, slotInput } from '../js/core/hour-windows.js';
import { Solar } from '../vendor/lunar.js';

const TW = 'Asia/Taipei';
const at = (y, m, d, h, mi, tz = TW) => ({ date: { y, m, d }, time: { h, mi }, tz, place: null });
const utcOf = (y, m, d, h, mi, tz) => localToUtc({ y, m, d, h, mi }, tz).utcMs;
const gz = (p) => p.gan + p.zhi;
const wall = (y, m, d, h, mi) => Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar().getEightChar();

test('標準時間：台灣 1945-09-21 起是 UTC+8；日本時代的 +9 整段當成當時的標準時間；日光節約才扣', () => {
  assert.equal(standardOffsetMinutes(utcOf(1945, 11, 1, 6, 30, TW), TW), 480);
  assert.equal(standardOffsetMinutes(utcOf(1945, 12, 31, 22, 30, TW), TW), 480);
  // 日本中央標準時（1937-10-01～1945-09-20）：頭尾和中間一樣，都不扣
  for (const [y, m, d] of [[1937, 10, 1], [1937, 11, 1], [1940, 6, 1], [1945, 2, 2], [1945, 9, 20]]) {
    assert.equal(standardOffsetMinutes(utcOf(y, m, d, 12, 0, TW), TW), 540, `${y}-${m}-${d}`);
  }
  // 日光節約（夏令時間）：扣回 +8
  for (const [y, m, d] of [[1946, 7, 1], [1975, 7, 1], [1979, 8, 1]]) {
    assert.equal(standardOffsetMinutes(utcOf(y, m, d, 12, 0, TW), TW), 480, `${y}-${m}-${d}`);
  }
  assert.equal(standardOffsetMinutes(utcOf(1990, 8, 15, 6, 20, TW), TW), 480);
  // 洛杉磯：夏天扣回 -8，冬天本來就是
  assert.equal(standardOffsetMinutes(utcOf(2025, 7, 1, 12, 0, 'America/Los_Angeles'), 'America/Los_Angeles'), -480);
  assert.equal(standardOffsetMinutes(utcOf(2025, 12, 6, 12, 0, 'America/Los_Angeles'), 'America/Los_Angeles'), -480);
  // 香港 1945-11-18 從日本時間改回 +8：12 月出生的以前同樣被當成 +9
  assert.equal(standardOffsetMinutes(utcOf(1945, 12, 1, 12, 0, 'Asia/Hong_Kong'), 'Asia/Hong_Kong'), 480);
  // 前後都比較低、但連續 10 個月以上（伊朗 1977-11～1979 改成 +4）：當時的標準時間，不扣
  assert.equal(standardOffsetMinutes(utcOf(1978, 1, 15, 12, 0, 'Asia/Tehran'), 'Asia/Tehran'), 240);
  // 戰時雙重夏令時（倫敦 1943 夏天 +2）：只扣到一般夏令時那一層（+1），和以前一樣
  assert.equal(standardOffsetMinutes(utcOf(1943, 6, 15, 12, 0, 'Europe/London'), 'Europe/London'), 60);
});

test('A1：1945-11-01 06:30 出生是卯時，不是辰時；不寫日光節約', () => {
  const b = buildBazi(at(1945, 11, 1, 6, 30));
  assert.equal(b.clockText, '1945-11-01 06:30');
  assert.equal(b.pillars[3].zhi, '卯');
  assert.equal(gz(b.pillars[3]), wall(1945, 11, 1, 6, 30).getTime());
  assert.doesNotMatch(b.notes.join(''), /日光節約|中央標準時/);
});

test('A1：1945-12-31 22:30 出生是亥時、日柱還是 12/31，不會跨到隔天的子時', () => {
  const b = buildBazi(at(1945, 12, 31, 22, 30));
  assert.equal(b.clockText, '1945-12-31 22:30');
  assert.equal(b.pillars[3].zhi, '亥');
  assert.equal(gz(b.pillars[2]), wall(1945, 12, 31, 12, 0).getDay());
});

test('A1：日本時代整段同一套——1937-11 和 1940-11 的 07:30 都照鐘面時間排，提醒減 1 小時是另一個時辰', () => {
  for (const y of [1937, 1940]) {
    const b = buildBazi(at(y, 11, 1, 7, 30));
    assert.equal(b.clockText, `${y}-11-01 07:30`, `${y}`);
    assert.equal(b.pillars[3].zhi, '辰', `${y}`);
    assert.doesNotMatch(b.notes.join(''), /日光節約/, `${y}`);
    const w = b.uncertain.join('');
    assert.match(w, /日本的中央標準時（UTC\+9）/, `${y}`);
    assert.match(w, /先減 1 小時（06:30）再排，那樣是卯時，不是辰時/, `${y}`);
  }
  // 減 1 小時也是同一個時辰：只放在說明裡，不當成交界提醒
  const same = buildBazi(at(1940, 11, 1, 8, 30));
  assert.ok(!same.uncertain.some((s) => s.includes('中央標準時')));
  assert.match(same.notes.join(''), /中央標準時.*換回 UTC\+8 也是同一個時辰/);
  // 00:30 出生：減 1 小時是前一天 23:30，一樣是子時。只比時辰會漏掉日柱——
  // 23 點換日（預設）兩邊是同一柱；0 點換日時日柱不同，要提醒
  const mid1 = buildBazi(at(1940, 11, 1, 0, 30));
  assert.ok(!mid1.uncertain.some((s) => s.includes('中央標準時')));
  assert.match(mid1.notes.join(''), /換回 UTC\+8 也是同一個時辰/);
  assert.equal(mid1.edges.jst, null);
  const mid2 = buildBazi(at(1940, 11, 1, 0, 30), { sect: 2 });
  const prev = wall(1940, 10, 31, 23, 30);
  prev.setSect(2);
  assert.ok(mid2.uncertain.join('').includes(`先減 1 小時（前一天 23:30）再排，那樣日柱就是「${prev.getDay()}」`));
  assert.deepEqual(Object.keys(mid2.edges.jst.pillars), ['日柱']);
  // 23:30 出生（23 點換日）：減 1 小時是 22:30 亥時，日柱、時柱都換
  const late = buildBazi(at(1940, 11, 1, 23, 30));
  const alt = wall(1940, 11, 1, 22, 30);
  assert.ok(late.uncertain.join('').includes(`那樣是亥時，不是子時，日柱、時柱就是「${alt.getDay()}」「${alt.getTime()}」`));
  assert.deepEqual(Object.keys(late.edges.jst.pillars), ['日柱', '時柱']);
  // 用真太陽時排：本來就不看鐘面時間，不提日本時間；選了真太陽時但沒填出生地（改用標準時間）照樣提醒
  const solar = buildBazi({ ...at(1940, 11, 1, 7, 30), place: { lat: 25.03, lon: 121.56 } }, { solarTime: 'true' });
  assert.ok(![...solar.notes, ...solar.uncertain].some((s) => s.includes('中央標準時')));
  assert.match(buildBazi(at(1940, 11, 1, 7, 30), { solarTime: 'true' }).uncertain.join(''), /日本的中央標準時/);
});

test('A1：紫微也照鐘面排，減 1 小時命宮不同才提醒；1945-11 以後不提', () => {
  const zw = buildZiwei(at(1940, 11, 1, 7, 30), { gender: '男' });
  assert.equal(zw.ok, true);
  assert.match(zw.uncertain.join(''), /日本的中央標準時（UTC\+9）.*先減 1 小時（06:30）再排，那樣是卯時，命宮會在/);
  const after = buildZiwei(at(1945, 11, 1, 6, 30), { gender: '男' });
  assert.ok(!after.uncertain.some((s) => s.includes('中央標準時')));
});

test('A1：夏令時間照舊減 1 小時（1946 年第一次、1975 年）', () => {
  const a = buildBazi(at(1946, 7, 1, 13, 30));
  assert.equal(a.clockText, '1946-07-01 12:30');
  assert.match(a.notes.join(''), /日光節約時間（UTC\+9）/);
  const c = baziClock(at(1975, 7, 1, 13, 30));
  assert.equal(c.ok, true);
  assert.deepEqual([c.clock.h, c.clock.mi], [12, 30]);
});

test('A1：時辰對照用同一套標準時間（1945-11 不是日光節約日；卯時對到 06:30 的鐘面時間）', () => {
  const input = at(1945, 11, 1, 6, 30);
  assert.equal(isDstDay(input), false);
  assert.equal(isDstDay(at(1975, 7, 1, 12, 0)), true);
  assert.equal(isDstDay(at(1937, 11, 1, 12, 0)), false);
  const s = slotInput(input, { h: 6, mi: 0 });
  assert.deepEqual(s.input.time, { h: 6, mi: 0 });
  assert.deepEqual(s.input.date, { y: 1945, m: 11, d: 1 });
  const j = slotInput(at(1937, 11, 1, 12, 0), { h: 6, mi: 0 });
  assert.deepEqual(j.input.time, { h: 6, mi: 0 });
});

test('A2：洛杉磯 2025-12-06 當地 13:04 交大雪——沒填時間時這天要提醒月柱不確定，12-07 不用', () => {
  const LA = 'America/Los_Angeles';
  const d6 = buildBazi({ date: { y: 2025, m: 12, d: 6 }, time: null, tz: LA, place: null });
  assert.equal(d6.edges.month?.byDay, true);
  assert.deepEqual(d6.edges.month.pillars.月柱, ['丁亥', '戊子']);
  assert.match(d6.uncertain.join(''), /出生當天交節氣，月柱可能是 丁亥 或 戊子/);
  const d7 = buildBazi({ date: { y: 2025, m: 12, d: 7 }, time: null, tz: LA, place: null });
  assert.equal(d7.edges.month, null);
  assert.equal(gz(d7.pillars[1]), '戊子');
  // 日柱照出生地的日期，不跟著換成台灣日期
  assert.equal(gz(d7.pillars[2]), wall(2025, 12, 7, 12, 0).getDay());
  // 台灣出生、沒填時間：結果和以前一樣（2025-12-07 台灣 05:04 交大雪）
  const tw7 = buildBazi({ date: { y: 2025, m: 12, d: 7 }, time: null, tz: TW, place: null });
  assert.deepEqual(tw7.edges.month.pillars.月柱, ['丁亥', '戊子']);
});
