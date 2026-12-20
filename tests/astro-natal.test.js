import test from 'node:test';
import assert from 'node:assert/strict';
import { positionsAt, anglesAt, searchSunLongitude } from '../js/core/astro.js';
import { buildNatal, signOptions } from '../js/core/natal.js';
import { SIGN_INDEX } from '../js/core/zodiac.js';

// 標準答案由 lilith-diviner（Python, astronomy-engine 2.1.19）產生
const GOLDEN = [
  { iso: '1990-08-15T06:20:00+08:00', lat: 25.0375, lon: 121.5637, ASC: 152.6565, MC: 61.7449, Sun: 141.8582, Moon: 68.6984, Venus: 121.2334 },
  { iso: '1975-07-01T12:00:00+09:00', lat: 22.6273, lon: 120.3014, ASC: 174.3268, MC: 84.3564, Sun: 98.6829, Moon: 2.4614, Venus: 143.4144 },
  { iso: '2010-12-01T22:45:00-05:00', lat: 40.7128, lon: -74.006, ASC: 150.8624, MC: 55.4689, Sun: 249.8456, Moon: 203.4921, Venus: 210.9238 },
];

const close = (a, b, tol = 0.001) => Math.abs((((a - b + 180) % 360) + 360) % 360 - 180) < tol;

test('行星位置、上升、天頂與 lilith-diviner 一致', () => {
  for (const g of GOLDEN) {
    const ms = Date.parse(g.iso);
    const p = positionsAt(ms);
    const a = anglesAt(ms, g.lat, g.lon);
    for (const k of ['Sun', 'Moon', 'Venus']) assert.ok(close(p[k].lon, g[k]), `${g.iso} ${k} ${p[k].lon} vs ${g[k]}`);
    assert.ok(close(a.ASC, g.ASC), `${g.iso} ASC ${a.ASC} vs ${g.ASC}`);
    assert.ok(close(a.MC, g.MC), `${g.iso} MC ${a.MC} vs ${g.MC}`);
  }
});

test('2000 年春分：太陽於 07:35 UTC 進入牡羊座', () => {
  const t = searchSunLongitude(0, Date.parse('2000-03-19T00:00:00Z'), 3);
  const iso = new Date(t).toISOString();
  assert.ok(iso.startsWith('2000-03-20T07:3'), iso);
});

test('沒填出生時間、生日剛好在交界：列出換座時刻（台灣 15:35）', () => {
  const n = buildNatal({ date: { y: 2000, m: 3, d: 20 }, time: null, tz: 'Asia/Taipei' });
  assert.equal(n.ok, true);
  assert.equal(n.sun.certain, false);
  assert.deepEqual(n.sun.options, [SIGN_INDEX.pisces, SIGN_INDEX.aries]);
  assert.match(n.sun.switchLocal, /^15:3[4-6]$/);
});

test('美西出生：換座發生在當地 3/19 晚上 23:35（PST），3/20 全天已是牡羊座', () => {
  const day19 = buildNatal({ date: { y: 2000, m: 3, d: 19 }, time: null, tz: 'America/Los_Angeles' });
  assert.equal(day19.sun.certain, false);
  assert.match(day19.sun.switchLocal, /^23:3[4-6]$/);
  const day20 = buildNatal({ date: { y: 2000, m: 3, d: 20 }, time: null, tz: 'America/Los_Angeles' });
  assert.equal(day20.sun.certain, true);
  assert.equal(day20.sun.sign, SIGN_INDEX.aries);
});

test('一般日期太陽星座確定', () => {
  const n = buildNatal({ date: { y: 2000, m: 3, d: 22 }, time: null, tz: 'Asia/Taipei' });
  assert.equal(n.sun.certain, true);
  assert.equal(n.sun.sign, SIGN_INDEX.aries);
  assert.ok(n.warnings.length > 0);
});

test('有時間有地點：算出上升星座與宮位；台灣 1975 夏令時自動 +9', () => {
  const n = buildNatal({
    date: { y: 1975, m: 7, d: 1 }, time: { h: 12, mi: 0 }, tz: 'Asia/Taipei',
    place: { lat: 22.6273, lon: 120.3014, name: '高雄市' },
  });
  assert.equal(n.ok, true);
  assert.equal(n.offsetLabel, 'UTC+9');
  assert.ok(close(n.angles.ASC, 174.3268));
  assert.equal(n.rising, SIGN_INDEX.virgo);
  for (const b of Object.values(n.positions)) assert.ok(b.house >= 1 && b.house <= 12);
});

// V2 G2：本命盤以前沒有上升交界提醒（八字、紫微、回歸盤都有）。範圍和八字換時辰一樣是前後 10 分鐘；
// 審查原文的例子 06:20 離換座（06:08）有 12 分鐘，不在範圍內，改用 06:15
test('上升交界（V2 G2）：出生時間差 10 分鐘內上升會換星座就提醒，宮位全部差一格', () => {
  const P = { lat: 25.0375, lon: 121.5637, name: '臺北市' };
  const at = (date, h, mi, extra = {}) => buildNatal({ date, time: { h, mi }, tz: 'Asia/Taipei', place: P, ...extra });
  const ming = { y: 1990, m: 8, d: 15 };
  const e = at(ming, 6, 15).risingEdge;
  assert.deepEqual(e.alts, [{ sign: SIGN_INDEX.leo, minutes: 7, earlier: true, at: '06:08' }]);
  assert.equal(e.text, '出生時間 06:15 只要早 7 分鐘（06:08 以前），上升就是獅子座，不是現在的處女座：十顆星的宮位全部差一格。出生證明的時間如果是約略記的，兩種都參考。');
  // 提醒講的是實話：06:08 重排是獅子座，十顆星的宮位每一顆都往後一格
  const a = at(ming, 6, 15);
  const b = at(ming, 6, 8);
  assert.equal(b.rising, SIGN_INDEX.leo);
  assert.equal(Object.keys(a.positions).length, 10);
  for (const k of Object.keys(a.positions)) assert.equal(b.positions[k].house, (a.positions[k].house % 12) + 1, k);
  assert.equal(at(ming, 6, 9).rising, SIGN_INDEX.virgo, '06:09 已經是處女座：早 7 分鐘是第一個換過去的整分');
  // 06:20 離換座 12 分鐘、06:40 離 31 分鐘：不提醒
  assert.equal(at(ming, 6, 20).risingEdge, null);
  assert.equal(at(ming, 6, 40).risingEdge, null);
  // 晚幾分鐘換的一邊：雙子座 29.6°，12:02 起巨蟹座
  const late = at({ y: 1958, m: 3, d: 9 }, 12, 0).risingEdge;
  assert.deepEqual(late.alts, [{ sign: SIGN_INDEX.cancer, minutes: 2, earlier: false, at: '12:02' }]);
  assert.match(late.text, /^出生時間 12:00 只要晚 2 分鐘（12:02 以後），上升就是巨蟹座，不是現在的雙子座：/);
  // 跨過午夜要標哪一天
  assert.equal(at({ y: 1990, m: 1, d: 24 }, 0, 3).risingEdge.alts[0].at, '前一天 23:56');
  assert.equal(at({ y: 1990, m: 1, d: 21 }, 23, 57).risingEdge.alts[0].at, '隔天 00:05');
  // 沒有出生地（算不出上升）、推測的時辰（本身差一兩個小時）：不提醒
  assert.equal(at(ming, 6, 15, { place: null }).risingEdge, null);
  assert.equal(at(ming, 6, 15, { timeGuess: { slot: 'mao' } }).risingEdge, null);
});

test('上升交界：高緯度上升走得快，前後各換一次時兩邊都寫，跳過星座時寫實際差幾格', () => {
  const at = (date, h, mi, lat) => buildNatal({ date, time: { h, mi }, tz: 'UTC', place: { lat, lon: 0 } }).risingEdge;
  // 北緯 64°：雙魚座 20 分鐘內就升完
  const both = at({ y: 2000, m: 3, d: 20 }, 5, 58, 64);
  assert.deepEqual(both.alts, [
    { sign: SIGN_INDEX.aquarius, minutes: 4, earlier: true, at: '05:54' },
    { sign: SIGN_INDEX.aries, minutes: 10, earlier: false, at: '06:08' },
  ]);
  assert.equal(both.text, '出生時間 05:58 只要早 4 分鐘（05:54 以前），上升就是水瓶座；晚 10 分鐘（06:08 以後）就是牡羊座，不是現在的雙魚座：十顆星的宮位全部差一格。出生證明的時間如果是約略記的，兩種都參考。');
  // 極圈邊上（66.49°）一分鐘跳過兩個星座：金牛座早一分鐘是水瓶座，宮位差三格，不能寫成一格
  const skip = at({ y: 2000, m: 3, d: 31 }, 5, 25, 66.49);
  assert.deepEqual(skip.alts.map((a) => a.sign), [SIGN_INDEX.aquarius, SIGN_INDEX.gemini]);
  assert.match(skip.text, /不是現在的金牛座：十顆星的宮位全部差一或三格。/);
});

test('不存在／重複的時刻不會被默默算錯', () => {
  const gap = buildNatal({ date: { y: 1979, m: 7, d: 1 }, time: { h: 0, mi: 30 }, tz: 'Asia/Taipei' });
  assert.equal(gap.ok, false);
  const dup = buildNatal({ date: { y: 1979, m: 9, d: 30 }, time: { h: 23, mi: 30 }, tz: 'Asia/Taipei' });
  assert.equal(dup.ok, false);
  assert.equal(dup.needFold, true);
  assert.equal(dup.options.length, 2);
  const chosen = buildNatal({ date: { y: 1979, m: 9, d: 30 }, time: { h: 23, mi: 30 }, tz: 'Asia/Taipei', fold: 1 });
  assert.equal(chosen.ok, true);
});

test('signOptions：未知時間給可能星座清單', () => {
  const n = buildNatal({ date: { y: 2000, m: 3, d: 20 }, time: null, tz: 'Asia/Taipei' });
  assert.deepEqual(signOptions(n, 'Sun'), [SIGN_INDEX.pisces, SIGN_INDEX.aries]);
});

test('換座日沒有出生時間：各頁一律取當天佔比較長的那一座', async () => {
  const { mainSunSign } = await import('../js/core/zodiac.js');
  assert.equal(mainSunSign(null), null);
  assert.equal(mainSunSign({ sun: { certain: true, sign: 3 } }), 3);
  // 下午才換座：當天大部分時間還是前一座
  assert.equal(mainSunSign({ sun: { certain: false, options: [3, 4], switchLocal: '15:20' } }), 3);
  // 清晨就換座：當天大部分時間已經是下一座
  assert.equal(mainSunSign({ sun: { certain: false, options: [3, 4], switchLocal: '05:10' } }), 4);
});

test('元素與模式分布：十顆行星加上升，同票的都列出來', async () => {
  const { elementBalance } = await import('../js/core/zodiac.js');
  const n = buildNatal({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
  const b = elementBalance(n);
  assert.equal(b.total, 11);
  assert.equal(Object.values(b.el).reduce((a, c) => a + c, 0), 11);
  assert.deepEqual(b.el, { fire: 2, earth: 6, air: 1, water: 2 });
  assert.match(b.lines[0], /^最多的是土象（6 個）/);
  assert.match(b.lines.at(-1), /^模式以開創、固定為主（各 4 個）/);
});
