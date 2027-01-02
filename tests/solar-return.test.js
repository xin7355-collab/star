// 太陽回歸盤（工作包 8）：回歸時刻、回歸年的起訖、宮位與重點、沒有時間／地點／極圈內的退路、地點設定。
// 回歸時刻除了和 App 自己的太陽黃經比，另外用《天文年曆》的低精度太陽公式（和 astronomy-engine 無關）驗一次，
// 避免兩邊用同一套程式算、錯也錯得一樣。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNatal } from '../js/core/natal.js';
import { bodyLongitude, anglesAt } from '../js/core/astro.js';
import { SIGNS, signOfLongitude } from '../js/core/zodiac.js';
import { wallFields } from '../js/core/tz.js';
import { addDays, isoDate } from '../js/core/date.js';
import { PLACES } from '../js/core/places.js';
import {
  returnMoment, returnYear, buildSolarReturn, srPoints, srSignals, srNote, srPlaceFor, ascCusp, RULERS, HOUSE_TOPICS,
} from '../js/core/solar-return.js';
import {
  SR_NOTE, ANGULAR, ANGULAR_AREA, RISING_YEAR, SUN_HOUSE_YEAR, RISING_YEAR_LIFE, SUN_HOUSE_YEAR_LIFE, ANGULAR_AREA_LIFE, ANGULAR_LIFE,
} from '../js/core/solar-return-texts.js';
import { houseThemeOf } from '../js/core/timing-life.js';
import { HOUSE_THEME } from '../js/core/timing.js';

const TZ = 'Asia/Taipei';
const TAIPEI = { lat: 25.03, lon: 121.56, name: '臺北市' };
const DAY = 86400000;
const natalOf = (date, time, place = TAIPEI, tz = TZ) => buildNatal({ date, time, tz, place });
const ME = natalOf({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 });
const localDate = (ms, tz = TZ) => {
  const f = wallFields(ms, tz);
  return { y: f.y, m: f.m, d: f.d };
};
const diff = (a, b) => ((((a - b) % 360) + 540) % 360) - 180;
// 交叉分析和文案稽核共用的禁用字（打包票、宿命、恐嚇、機率）
const BANNED = /一定|必有|必定|必然|注定|血光|車禍|車關|開刀|橫死|喪命|機率|%|剋夫|剋妻|命硬|守寡|短命|早死|保證|絕對會|普通/;

/** 《天文年曆》低精度太陽視黃經（1950～2050 誤差約 0.01°），只拿來交叉驗證 */
function almanacSunLon(utcMs) {
  const n = utcMs / DAY + 2440587.5 - 2451545.0;
  const L = 280.46 + 0.9856474 * n;
  const g = ((357.528 + 0.9856003 * n) * Math.PI) / 180;
  return ((((L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) % 360) + 360) % 360);
}

test('回歸時刻：太陽回到出生的黃經（差不到 0.0005°），另一套公式也對得上（0.02° 內）', () => {
  const births = [
    natalOf({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }),
    natalOf({ y: 1975, m: 2, d: 28 }, { h: 11, mi: 0 }),
    natalOf({ y: 1950, m: 12, d: 31 }, { h: 23, mi: 50 }),
    natalOf({ y: 2004, m: 3, d: 20 }, { h: 21, mi: 40 }), // 春分前後：黃經從 359° 繞回 0°
  ];
  for (const n of births) {
    for (const y of [n.date.y + 1, 2026, 2049]) {
      const t = returnMoment(n, y);
      assert.ok(Math.abs(diff(bodyLongitude('Sun', t), n.positions.Sun.lon)) < 0.0005, `${isoDate(n.date)} 的 ${y} 年回歸`);
      assert.ok(Math.abs(diff(almanacSunLon(t), almanacSunLon(n.utcMs))) < 0.02, `${isoDate(n.date)} 的 ${y} 年回歸（年曆公式）`);
      // 回歸日在生日前後兩天內
      const d = localDate(t);
      const gap = Math.abs(Date.UTC(d.y, d.m - 1, d.d) - Date.UTC(y, n.date.m - 1, n.date.d)) / DAY;
      assert.ok(gap <= 2 || gap >= 363, `${y} 年回歸日 ${isoDate(d)} 離生日太遠`);
    }
  }
});

test('連續兩次回歸相隔一個回歸年（365.22～365.26 天），不會找到前後一天的另一個時刻', () => {
  for (let y = 1991; y < 2060; y += 1) {
    const days = (returnMoment(ME, y + 1) - returnMoment(ME, y)) / DAY;
    assert.ok(days > 365.22 && days < 365.26, `${y}→${y + 1}：${days}`);
  }
});

test('2/29 出生：平年也找得到回歸（2/28 或 3/1），閏年回到 2/29 前後', () => {
  const leap = natalOf({ y: 2004, m: 2, d: 29 }, { h: 20, mi: 0 });
  for (const y of [2005, 2026, 2027, 2028, 2100]) {
    const d = localDate(returnMoment(leap, y));
    assert.ok(['2-28', '2-29', '3-1'].includes(`${d.m}-${d.d}`), `${y}：${isoDate(d)}`);
    assert.equal(d.y, y);
  }
});

test('回歸年：回歸那天算新的一年，前一天還是去年的；起訖首尾相接', () => {
  const sr = returnMoment(ME, 2026);
  const day = localDate(sr);
  const ry = returnYear(ME, day, TZ);
  assert.equal(ry.year, 2026);
  assert.deepEqual(ry.from, day);
  assert.equal(ry.utcMs, sr);
  assert.deepEqual(addDays(ry.to, 1), localDate(returnMoment(ME, 2027)));
  const before = returnYear(ME, addDays(day, -1), TZ);
  assert.equal(before.year, 2025);
  assert.deepEqual(before.to, addDays(day, -1));
  assert.equal(returnYear(ME, { y: 2026, m: 12, d: 31 }, TZ).year, 2026);
  assert.equal(returnYear(ME, { y: 2026, m: 1, d: 1 }, TZ).year, 2025);
});

test('回歸年：1/1 出生、回歸落在前一年 12/31 時，12/31 那天要算新的一年（不能只從今年找）', () => {
  const jan1 = natalOf({ y: 1990, m: 1, d: 1 }, { h: 0, mi: 10 });
  // 2021 年的回歸在 2020/12/31（當地時間），2023 年的在 2023/1/1
  assert.deepEqual(localDate(returnMoment(jan1, 2021)), { y: 2020, m: 12, d: 31 });
  const ry = returnYear(jan1, { y: 2020, m: 12, d: 31 }, TZ);
  assert.equal(ry.year, 2021);
  assert.deepEqual(ry.from, { y: 2020, m: 12, d: 31 });
  assert.deepEqual(ry.to, { y: 2021, m: 12, d: 30 });
  assert.equal(returnYear(jan1, { y: 2020, m: 12, d: 30 }, TZ).year, 2020);
  assert.equal(returnYear(jan1, { y: 2023, m: 1, d: 1 }, TZ).year, 2023);
});

test('回歸年的時區：同一個回歸，台北和紐約的當地日期可以差一天，換年那天跟著地點的日期', () => {
  const ny = 'America/New_York';
  // ME 2027 年的回歸是台北 8/15 清晨，紐約還是 8/14 下午
  const t = returnMoment(ME, 2027);
  assert.deepEqual(localDate(t, TZ), { y: 2027, m: 8, d: 15 });
  assert.deepEqual(localDate(t, ny), { y: 2027, m: 8, d: 14 });
  assert.equal(returnYear(ME, { y: 2027, m: 8, d: 14 }, TZ).year, 2026);
  assert.equal(returnYear(ME, { y: 2027, m: 8, d: 14 }, ny).year, 2027);
  assert.deepEqual(returnYear(ME, { y: 2027, m: 8, d: 14 }, ny).from, { y: 2027, m: 8, d: 14 });
});

test('完整回歸盤：整宮制、宮位和上升一致，回歸上升落在本命第幾宮', () => {
  const sr = buildSolarReturn(ME, { year: 2026, tz: TZ, place: TAIPEI });
  assert.equal(sr.data, 'full');
  const asc = anglesAt(sr.utcMs, TAIPEI.lat, TAIPEI.lon).ASC;
  assert.equal(sr.rising, signOfLongitude(asc));
  assert.equal(sr.houses.firstSignLon, sr.rising * 30);
  for (const b of Object.values(sr.positions)) assert.equal(b.house, ((b.sign - sr.rising + 12) % 12) + 1, b.key);
  assert.equal(sr.ascInNatal, ((sr.rising - ME.rising + 12) % 12) + 1);
  assert.deepEqual(sr.local, wallFields(sr.utcMs, TZ));
  assert.deepEqual(sr.from, localDate(sr.utcMs));
  assert.deepEqual(addDays(sr.to, 1), localDate(sr.nextUtcMs));
  assert.equal(srNote(sr), '');
  assert.equal(sr.window, null);
});

test('換地點：同一個回歸時刻，台北和倫敦的上升不同（行星位置一樣）', () => {
  const london = srPlaceFor({ place: null, tz: TZ }, 'london');
  const a = buildSolarReturn(ME, { year: 2026, tz: TZ, place: TAIPEI });
  const b = buildSolarReturn(ME, { year: 2026, tz: london.tz, place: london });
  assert.equal(a.utcMs, b.utcMs);
  assert.equal(a.positions.Venus.lon, b.positions.Venus.lon);
  assert.notEqual(a.rising, b.rising);
  assert.equal(b.rising, signOfLongitude(anglesAt(b.utcMs, london.lat, london.lon).ASC));
});

test('重點：上升、太陽、月亮、命主星一定有；角宮只列 1、4、7、10 宮的水星到冥王星', () => {
  for (let y = 2020; y <= 2031; y += 1) {
    const sr = buildSolarReturn(ME, { year: y, tz: TZ, place: TAIPEI });
    const pts = srPoints(sr);
    const keys = pts.map((p) => p.key);
    for (const k of ['rising', 'sun', 'moon', 'ruler', 'asc-natal']) assert.ok(keys.includes(k), `${y} 少了 ${k}`);
    const angular = pts.filter((p) => p.key.startsWith('angular-'));
    const expect = Object.values(sr.positions).filter((b) => !['Sun', 'Moon'].includes(b.key) && [1, 4, 7, 10].includes(b.house)).map((b) => b.key);
    assert.deepEqual(angular.map((p) => p.body), expect, `${y} 年的角宮行星`);
    const ruler = pts.find((p) => p.key === 'ruler');
    assert.equal(ruler.body, RULERS[sr.rising]);
    assert.equal(ruler.house, sr.positions[RULERS[sr.rising]].house);
    assert.equal(pts.find((p) => p.key === 'rising').text, RISING_YEAR[sr.rising]);
    assert.equal(pts.find((p) => p.key === 'sun').text, SUN_HOUSE_YEAR[sr.positions.Sun.house]);
    for (const p of pts) {
      assert.ok(!/undefined|\{|NaN/.test(p.title + p.text), `${y}：${p.title} ${p.text}`);
      assert.ok(!BANNED.test(p.text), `${y}：${p.text}`);
    }
  }
});

test('交叉分析的訊號：角宮金星木星算順、火星土星算要小心、外行星另外算人生變動，上升和太陽只提醒', () => {
  const pos = (house) => ({ house });
  const sr = {
    houses: { system: '整宮制', firstSignLon: 0 },
    rising: 0,
    ascInNatal: 8,
    positions: {
      Sun: pos(10), Moon: pos(4), Mercury: pos(2), Venus: pos(1), Mars: pos(7), Jupiter: pos(3),
      Saturn: pos(10), Uranus: pos(4), Neptune: pos(5), Pluto: pos(6),
    },
  };
  const sig = srSignals(sr);
  const of = (rule) => sig.filter((s) => s.rule === rule).map((s) => `${s.topic}/${s.dir}`);
  assert.deepEqual(of('回歸盤上升牡羊座'), ['overall/info']);
  assert.deepEqual(of('回歸盤太陽在第 10 宮'), ['career/info']);
  assert.deepEqual(of('回歸盤金星在第 1 宮（角宮）'), ['overall/good']);
  assert.deepEqual(of('回歸盤火星在第 7 宮（角宮）'), ['love/bad']);
  assert.deepEqual(of('回歸盤土星在第 10 宮（角宮）'), ['career/bad']);
  assert.deepEqual(of('回歸盤天王星在第 4 宮（角宮）'), ['family/info', 'change/info']);
  // 月亮、命主星、上升落在本命哪一宮只在卡片上講，不進交叉分析
  assert.ok(!sig.some((s) => /月亮|命主星|本命/.test(s.rule)));
  assert.ok(sig.every((s) => s.source === '太陽回歸盤' && s.text.startsWith(s.rule)));
  // 牡羊上升的命主星是火星（傳統守護星）
  assert.equal(srPoints(sr).find((p) => p.key === 'ruler').title, '命主星火星在第 7 宮');
  assert.equal(ANGULAR.Venus.tone, 'good');
  assert.deepEqual(Object.keys(HOUSE_TOPICS).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('沒有出生時間：不排上升和宮位，回歸時刻前後差半天，那段時間換座的行星兩個星座都列', () => {
  const nh = buildNatal({ date: { y: 1990, m: 8, d: 15 }, time: null, tz: TZ });
  let sawOptions = 0;
  for (let y = 2020; y <= 2030; y += 1) {
    const sr = buildSolarReturn(nh, { year: y, tz: TZ, place: TAIPEI });
    assert.equal(sr.data, 'no-hour');
    assert.equal(sr.houses, null);
    assert.equal(sr.rising, null);
    assert.deepEqual(srPoints(sr), []);
    assert.equal(srNote(sr), SR_NOTE.noHour);
    const span = (sr.window.toUtc - sr.window.fromUtc) / 3600000;
    assert.ok(span > 23.5 && span < 24.5, `${y}：${span} 小時`);
    assert.ok(sr.window.fromUtc < sr.utcMs && sr.utcMs < sr.window.toUtc);
    for (const b of Object.values(sr.positions)) {
      const a = signOfLongitude(bodyLongitude(b.key, sr.window.fromUtc));
      const c = signOfLongitude(bodyLongitude(b.key, sr.window.toUtc));
      assert.deepEqual(b.options, a === c ? undefined : [a, c], `${y} ${b.key}`);
      if (b.options) sawOptions += 1;
    }
  }
  assert.ok(sawOptions >= 3, '十一年裡至少要有幾次月亮在那半天換座，測試才有測到');
});

test('出生時間是推測的、沒有地點、地點在極圈內：各自的說明，不硬排', () => {
  const guessed = buildSolarReturn(ME, { year: 2026, tz: TZ, place: TAIPEI, timeGuess: true });
  assert.equal(guessed.data, 'guessed-hour');
  assert.ok(guessed.houses);
  assert.equal(srNote(guessed), SR_NOTE.guessed);
  const noPlace = buildSolarReturn(ME, { year: 2026, tz: TZ });
  assert.equal(noPlace.data, 'no-place');
  assert.equal(noPlace.houses, null);
  assert.deepEqual(srPoints(noPlace), []);
  assert.equal(srNote(noPlace), SR_NOTE.noPlace);
  const polar = buildSolarReturn(ME, { year: 2026, tz: TZ, place: { lat: 70, lon: 25, name: '自訂座標' } });
  assert.equal(polar.houses, null);
  assert.match(polar.warnings[0], /極圈/);
  assert.deepEqual(srPoints(polar), []);
  assert.equal(srNote(polar), SR_NOTE.polar);
  // 本命沒有出生地（沒有本命宮位）：回歸盤照樣排，只是不講「落在本命第幾宮」
  const noNatalPlace = buildNatal({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: TZ, place: null });
  const sr = buildSolarReturn(noNatalPlace, { year: 2026, tz: TZ, place: TAIPEI });
  assert.ok(sr.houses);
  assert.equal(sr.ascInNatal, undefined);
  assert.ok(!srPoints(sr).some((p) => p.key === 'asc-natal'));
});

test('回歸上升離星座交界不到 0.5°：提醒其他網站可能排成隔壁的星座（兩個方向都對），離交界遠就不提醒', () => {
  // 同一個回歸時刻，地點往東移，上升跟著往後走：逐 0.05° 經度找上升在星座開頭、結尾、中間的地點
  const at = (lon) => buildSolarReturn(ME, { year: 2026, tz: TZ, place: { lat: 25.03, lon, name: '自訂座標' } });
  const found = {};
  for (let lon = 100; lon < 160 && Object.keys(found).length < 3; lon += 0.05) {
    const sr = at(lon);
    const deg = sr.angles.ASC % 30;
    if (deg > 0.1 && deg < 0.4) found.start ??= sr;
    else if (deg > 29.6 && deg < 29.9) found.end ??= sr;
    else if (deg > 10 && deg < 20) found.mid ??= sr;
  }
  assert.ok(found.start && found.end && found.mid, '找不到測試要的地點');
  const prev = (found.start.rising + 11) % 12;
  const next = (found.end.rising + 1) % 12;
  assert.deepEqual(ascCusp(found.start), { other: prev });
  assert.deepEqual(ascCusp(found.end), { other: next });
  assert.equal(srNote(found.start), SR_NOTE.cusp(SIGNS[found.start.rising].name, SIGNS[prev].name));
  assert.match(srNote(found.end), new RegExp(`可能排成上升${SIGNS[next].name}`));
  assert.equal(ascCusp(found.mid), null);
  assert.equal(srNote(found.mid), '');
  // 沒有上升（沒有地點）不判斷交界；推測的出生時間本來就不準，照舊只講推測
  assert.equal(ascCusp(buildSolarReturn(ME, { year: 2026, tz: TZ })), null);
  const guessed = buildSolarReturn(ME, { year: 2026, tz: TZ, place: found.start.place, timeGuess: true });
  assert.equal(srNote(guessed), SR_NOTE.guessed);
  // 白羊 0° 附近（上升 0.x° 的上一個星座是雙魚）也要繞得回來
  assert.deepEqual(ascCusp({ angles: { ASC: 0.2 }, rising: 0 }), { other: 11 });
  assert.deepEqual(ascCusp({ angles: { ASC: 359.8 }, rising: 11 }), { other: 0 });
  assert.doesNotMatch(SR_NOTE.cusp('牡羊座', '雙魚座'), BANNED);
});

test('生日和太陽度數對不上（資料壞了）：丟錯，不回傳一個錯的時刻', () => {
  const broken = { ...ME, date: { y: 1990, m: 2, d: 15 } };
  assert.throws(() => returnMoment(broken, 2026), /找不到太陽回歸的時刻/);
});

test('回歸盤地點：認得的代號用那個地方（含時區），不認得的退回出生地，都沒有是 null', () => {
  const input = { place: { lat: 25.03, lon: 121.56, name: '臺北市' }, tz: TZ };
  assert.deepEqual(srPlaceFor(input, 'tokyo'), { id: 'tokyo', name: PLACES.tokyo.name, lat: PLACES.tokyo.lat, lon: PLACES.tokyo.lon, tz: PLACES.tokyo.tz });
  const birth = { id: 'birth', name: '臺北市', lat: 25.03, lon: 121.56, tz: TZ };
  for (const bad of [undefined, null, '', 'atlantis', 'constructor', '__proto__', 'toString', 42, ['tokyo']]) {
    assert.deepEqual(srPlaceFor(input, bad), birth, String(bad));
  }
  assert.equal(srPlaceFor({ place: null, tz: TZ }, 'nowhere'), null);
});

// 第十七輪（2026-12-18）：看孩子、長輩時回歸盤照回歸那一年的年紀講。改之前六歲的小寶（虛構）寫「這一年的重心在日常工作和健康：
// 工作流程…」「這一年在感情和合作上比較順、氣氛好，適合經營關係、談合作」；八十一歲的阿嬤寫「這一年在事業上機會比較多」。
const KID_ADULT = /工作|事業|升遷|加薪|投資|伴侶|另一半|戀愛|感情|約會|談合作|進修|收入|合約|簽約|開車|結婚|子女|職場|主管|同事/;
const OLD_ADULT = /工作|事業|升遷|加薪|戀愛|談感情|約會|職場|談合作|主管|同事/;

test('照年紀換講法：孩子、長輩的回歸盤句子（上升、太陽、角宮、宮位管的事）不講不合年紀的事；大人照舊', () => {
  for (const [life, bad] of [['young', KID_ADULT], ['old', OLD_ADULT]]) {
    for (let s = 0; s < 12; s += 1) assert.doesNotMatch(RISING_YEAR_LIFE[life][s] || RISING_YEAR[s], bad, `${life} 上升${SIGNS[s].name}`);
    for (let n = 1; n <= 12; n += 1) {
      assert.doesNotMatch(SUN_HOUSE_YEAR_LIFE[life][n] || SUN_HOUSE_YEAR[n], bad, `${life} 太陽第 ${n} 宮`);
      assert.doesNotMatch(houseThemeOf(n, life), bad, `${life} 第 ${n} 宮管的事`);
    }
    for (const h of [1, 4, 7, 10]) {
      for (const b of Object.keys(ANGULAR)) {
        const t = `${ANGULAR_AREA_LIFE[life][h] || ANGULAR_AREA[h]}上${ANGULAR_LIFE[life][b] || ANGULAR[b].text}`;
        assert.doesNotMatch(t, bad, `${life} ${b} 在第 ${h} 宮：${t}`);
        assert.doesNotMatch(t, BANNED, t);
      }
    }
  }
  for (let n = 1; n <= 12; n += 1) assert.equal(houseThemeOf(n), HOUSE_THEME[n]);
});

test('照年紀換講法：同一張回歸盤，孩子、長輩挑的重點、好壞、交叉分析的主題都和大人一樣，只換句子', () => {
  const KID = natalOf({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }); // 虛構的小寶
  const shape = (pts) => pts.map(({ key, tone, house, body, title }) => [key, tone, house, body, title]);
  const sig = (sr, life) => srSignals(sr, life).map(({ topic, dir, rule }) => `${topic}/${dir}/${rule}`);
  let changed = 0;
  for (let y = 2020; y <= 2037; y += 1) {
    const sr = buildSolarReturn(KID, { year: y, tz: TZ, place: TAIPEI });
    const work = srPoints(sr);
    assert.deepEqual(srPoints(sr, 'work'), work, `${y} 大人一字不差`);
    for (const life of ['tot', 'young', 'old']) {
      const pts = srPoints(sr, life);
      assert.deepEqual(shape(pts), shape(work), `${y} ${life}`);
      assert.deepEqual(sig(sr, life), sig(sr), `${y} ${life}`);
      for (const p of pts) assert.ok(!/undefined|NaN/.test(p.text), `${y} ${life}：${p.text}`);
      changed += pts.filter((p, i) => p.text !== work[i].text).length;
    }
  }
  assert.ok(changed > 20, `只有 ${changed} 句換了講法`);
  // 2026 年那一次（虛構的小寶六歲）：太陽在第 6 宮講功課，第 7 宮的金星講交朋友
  const sr = buildSolarReturn(KID, { year: 2026, tz: TZ, place: TAIPEI });
  const text = (life, key) => srPoints(sr, life).find((p) => p.key === key).text;
  assert.equal(sr.positions.Sun.house, 6);
  assert.equal(text('young', 'sun'), SUN_HOUSE_YEAR_LIFE.young[6]);
  assert.equal(text('work', 'sun'), SUN_HOUSE_YEAR[6]);
  assert.equal(text('young', 'angular-Venus'), `這一年在朋友和合作上${ANGULAR_LIFE.young.Venus}`);
  assert.equal(text('old', 'angular-Venus'), `這一年在另一半和親友上${ANGULAR_LIFE.old.Venus}`);
});

// 突變驗證（第十七輪）抓到前一個測試漏掉的：回歸上升、月亮、命主星、上升落本命這幾句改回大人句，十八年加起來換掉的句子還是超過 20 句，
// 前一個測試照樣綠燈。這裡逐點對：那個年紀有自己的說法就一定要用，沒有才照大人的。
test('照年紀換講法：回歸上升、月亮、命主星、上升落本命的宮位也照年紀講；交叉分析用的訊號同一套句子', () => {
  const KID = natalOf({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }); // 虛構的小寶
  const GRANNY = natalOf({ y: 1945, m: 2, d: 2 }, { h: 7, mi: 0 }); // 虛構的阿嬤
  const text = (sr, life, key) => srPoints(sr, life).find((p) => p.key === key).text;
  // 小寶 2026 年（6 歲）：上升射手座、命主星木星在第 8 宮、上升落在本命第 6 宮
  const kid = buildSolarReturn(KID, { year: 2026, tz: TZ, place: TAIPEI });
  assert.equal(text(kid, 'young', 'rising'), '這一年想往外走、學新東西，適合出遊、多看多學；答應別人的事別說太滿。');
  assert.equal(text(kid, 'work', 'rising'), '這一年想往外走、學新東西，適合旅行、進修；承諾別說太滿。');
  assert.equal(text(kid, 'young', 'ruler'), '上升射手的守護星是木星：這一年做事的力氣多半花在家人的支持、內心感受這些事上。');
  assert.equal(text(kid, 'work', 'ruler'), '上升射手的守護星是木星：這一年做事的力氣多半花在共同財務、深層關係這些事上。');
  assert.equal(text(kid, 'young', 'asc-natal'), '這一年的舞台在本命盤管功課、健康的地方，很多事會從這裡開始。');
  // 阿嬤 2026 年（81 歲）：上升天秤座、命主星金星在第 5 宮、上升落在本命第 9 宮
  const granny = buildSolarReturn(GRANNY, { year: 2026, tz: TZ, place: TAIPEI });
  assert.equal(text(granny, 'old', 'rising'), '這一年人際和親友往來是重點，適合多聯絡、經營關係；做決定別一直拖。');
  assert.equal(text(granny, 'old', 'ruler'), '上升天秤的守護星是金星：這一年做事的力氣多半花在興趣、創作、子孫這些事上。');
  assert.equal(text(granny, 'old', 'asc-natal'), '這一年的舞台在本命盤管遠行、學習、信念的地方，很多事會從這裡開始。');
  // 交叉分析拿的訊號：和卡片上同一句，不會卡片換了、交叉分析還是大人的
  const kidSig = srSignals(kid, 'young').map((s) => s.text);
  assert.ok(kidSig.includes(`回歸盤太陽在第 6 宮：${SUN_HOUSE_YEAR_LIFE.young[6]}`), kidSig.join('\n'));
  assert.ok(kidSig.includes('回歸盤上升射手座：這一年想往外走、學新東西，適合出遊、多看多學；答應別人的事別說太滿。'), kidSig.join('\n'));
  for (const t of kidSig) assert.doesNotMatch(t, KID_ADULT, t);
  for (const t of srSignals(granny, 'old').map((s) => s.text)) assert.doesNotMatch(t, OLD_ADULT, t);
  // 兩張盤各掃十八年：每一點都用那個年紀的說法，而且每一種點都掃到年紀版和大人不同的例子（不然這段等於沒測）
  const hit = { rising: 0, moon: 0, ruler: 0, 'asc-natal': 0 };
  for (const natal of [KID, GRANNY]) {
    for (let y = 2020; y <= 2037; y += 1) {
      const sr = buildSolarReturn(natal, { year: y, tz: TZ, place: TAIPEI });
      for (const life of ['tot', 'young', 'old']) {
        for (const p of srPoints(sr, life)) {
          if (p.key === 'rising') {
            const own = RISING_YEAR_LIFE[life][sr.rising];
            assert.equal(p.text, own || RISING_YEAR[sr.rising], `${y} ${life} 上升${SIGNS[sr.rising].name}`);
            if (own && own !== RISING_YEAR[sr.rising]) hit.rising += 1;
            continue;
          }
          if (!(p.key in hit)) continue;
          const mine = houseThemeOf(p.house, life);
          assert.ok(p.text.includes(mine), `${y} ${life} ${p.key}：${p.text}`);
          if (mine === HOUSE_THEME[p.house]) continue;
          assert.ok(!p.text.includes(HOUSE_THEME[p.house]), `${y} ${life} ${p.key} 還是大人的：${p.text}`);
          hit[p.key] += 1;
        }
      }
    }
  }
  for (const [k, n] of Object.entries(hit)) assert.ok(n > 0, `${k} 沒有掃到年紀版和大人不同的例子`);
});
