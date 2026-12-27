// 綜合解讀與紫微的「今年」排月曆上的這一年（第五十三輪）。
// 2026-12-19 用虛構的王小明（1990/8/15 06:20 台北男）把頁面時間調到 2027-01-20 重現：綜合解讀的標題是「2027 年重點」，
// 底下寫「2026 流年 丙午 是你的「偏財」年」；老師解盤寫「2027 年（37 歲）只有八字提到：…變動要小心（值太歲、刑太歲、天剋地沖）」，
// 但值太歲、刑太歲是丙午對屬馬的人，2027 丁未不是；紫微工具「2027 年的紫微流年」列的是丙年的四化（天同化祿…）。
// 根本原因：八字流年照立春換年、iztro 的流年照農曆正月初一換年，1 月到春節前排到的都是上一年，標題和老師解盤卻用月曆的年。
// 還沒過完的上一年流年在今日、人生時間軸看（那裡的年份照立春，tests/warnings.test.js）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReading } from '../js/core/reading.js';
import { synthesize } from '../js/core/synthesis.js';
import { buildBazi, liChunYear } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { ziweiWealth } from '../js/core/windfall.js';
import { lintMaster } from './helpers/copy-lint.js';

// 虛構人物（和文案稽核、E2E 同一批）
const PEOPLE = [
  { who: '王小明', date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男' },
  { who: '王小美', date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, gender: '女' },
  { who: '王小寶', date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, gender: '男' },
  { who: '小傑', date: { y: 2010, m: 9, d: 9 }, time: { h: 22, mi: 0 }, gender: '男' },
  { who: '阿德', date: { y: 1968, m: 9, d: 9 }, time: { h: 22, mi: 0 }, gender: '男' },
  { who: '阿公', date: { y: 1950, m: 9, d: 9 }, time: { h: 22, mi: 0 }, gender: '男' },
  { who: '阿嬤', date: { y: 1951, m: 6, d: 1 }, time: { h: 10, mi: 0 }, gender: '女' },
];
const XM = PEOPLE[0];
const inputOf = (p) => ({ date: p.date, time: p.time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const zwOf = (p, at, extra = {}) => buildZiwei(inputOf(p), { gender: p.gender, at, ...extra });
const readingOf = (p, at) => {
  const input = inputOf(p);
  return buildReading({ natal: buildNatal(input), bazi: buildBazi(input, { gender: p.gender, today: at }), ziwei: zwOf(p, at), birth: p.date, maya: computeMaya(p.date), today: at, gender: p.gender });
};
const yearArea = (r) => r.areas.find((a) => a.id === 'year');
const sysPoints = (r, sys) => yearArea(r).points.filter((x) => x.system === sys).map((x) => x.text);
// 1 月多出來的只有「從哪天起」：拿掉以後要和立春、春節以後看一字不差
const BAZI_NOTE = '（2 月初立春起）';
const zwNote = (d) => `農曆新年（${d.m}/${d.d}）起，`;
const texts = (m) => [m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...m.why.map((w) => w.text), ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...m.conflicts, ...m.singles.map((x) => x.text), ...Object.values(m.brief).flat().filter(Boolean)];
const MAR = { y: 2027, m: 3, d: 1 };
const DING = yearMutagenTable()['丁'];

test('紫微流年排月曆上的這一年：2027 年 1 月到春節（2/6）前排丁未，大限、虛歲照當天；春節起、12 月照舊', () => {
  const mar = zwOf(XM, MAR).horoscope;
  for (const d of [{ y: 2027, m: 1, d: 1 }, { y: 2027, m: 1, d: 20 }, { y: 2027, m: 2, d: 5 }]) {
    const h = zwOf(XM, d).horoscope;
    assert.equal(h.yearlyStemBranch, '丁未', `${d.m}/${d.d}`);
    assert.deepEqual(h.yearlyMutagen, [...DING], `${d.m}/${d.d}`);
    assert.equal(h.yearlyIndex, mar.yearlyIndex, `${d.m}/${d.d}`);
    assert.deepEqual(h.yearlyStart, { y: 2027, m: 2, d: 6 }, `${d.m}/${d.d}`);
    // 虛歲照當天：春節前還是 37 歲（春節起 38）；大限照實際走到哪一步
    assert.equal(h.age, 37, `${d.m}/${d.d}`);
    assert.equal(h.decadalIndex, mar.decadalIndex, `${d.m}/${d.d}`);
  }
  const lny = zwOf(XM, { y: 2027, m: 2, d: 6 }).horoscope;
  assert.deepEqual([lny.yearlyStemBranch, lny.age, lny.yearlyStart], ['丁未', 38, null]);
  assert.deepEqual([mar.yearlyStemBranch, mar.age, mar.yearlyStart], ['丁未', 38, null]);
  const dec = zwOf(XM, { y: 2026, m: 12, d: 19 }).horoscope;
  assert.deepEqual([dec.yearlyStemBranch, dec.yearlyMutagen, dec.yearlyStart], ['丙午', [...yearMutagenTable()['丙']], null]);
  // 另一個換年點：2026-02-16（乙巳年除夕）已經是月曆的 2026 年，排丙午，春節 2/17 起
  const eve = zwOf(XM, { y: 2026, m: 2, d: 16 }).horoscope;
  assert.deepEqual([eve.yearlyStemBranch, eve.yearlyStart, eve.age], ['丙午', { y: 2026, m: 2, d: 17 }, 36]);
  // 排盤設定（立春換年、中州派、子時換日）不影響：流年一樣排月曆上的這一年
  for (const extra of [{ yearDivide: 'exact' }, { school: 'zhongzhou' }, { sect: 2 }]) {
    const h = zwOf(XM, { y: 2027, m: 1, d: 20 }, extra).horoscope;
    assert.equal(h.yearlyStemBranch, '丁未', JSON.stringify(extra));
    assert.deepEqual(h.yearlyMutagen, zwOf(XM, MAR, extra).horoscope.yearlyMutagen, JSON.stringify(extra));
  }
});

test('紫微大限與流年卡、偏財的今年流年化祿：1 月看和 3 月看一樣（都是 2027 丁未）', () => {
  const jan = zwOf(XM, { y: 2027, m: 1, d: 20 });
  const mar = zwOf(XM, MAR);
  assert.deepEqual(ziweiSummary(jan).year, ziweiSummary(mar).year);
  assert.deepEqual(ziweiSummary(jan).year.mutagens.map((m) => m.star), [...DING]);
  // 大限的「現在」照當天的虛歲（37、38 歲都在同一步）
  assert.deepEqual(ziweiSummary(jan).decades.map((d) => d.current), ziweiSummary(mar).decades.map((d) => d.current));
  assert.deepEqual(ziweiWealth(jan), ziweiWealth(mar));
  assert.doesNotMatch(ziweiWealth(jan).lines.join(''), /天同）落在|廉貞）落在/);
});

test('王小明 2027-01-20 的「2027 年重點」：八字排 2027 丁未並點明 2 月初立春起，紫微點明農曆新年起；拿掉這兩句和 3 月一字不差', () => {
  const jan = readingOf(XM, { y: 2027, m: 1, d: 20 });
  const mar = readingOf(XM, MAR);
  assert.equal(yearArea(jan).title, '2027 年重點');
  const [bz] = sysPoints(jan, '八字');
  assert.equal(bz, `2027 流年 丁未${BAZI_NOTE}是你的「正財」年：正職收入穩定，適合理財規劃、腳踏實地累積。`);
  assert.deepEqual(sysPoints(jan, '八字').map((t) => t.replace(BAZI_NOTE, ' ')), sysPoints(mar, '八字'));
  const [zw] = sysPoints(jan, '紫微');
  assert.ok(zw.startsWith(zwNote({ m: 2, d: 6 })), zw);
  assert.deepEqual(sysPoints(jan, '紫微').map((t) => t.replace(zwNote({ m: 2, d: 6 }), '')), sysPoints(mar, '紫微'));
  assert.match(zw, /流年化祿（太陰）/);
  // 2026 丙午的東西整區都不能出現（老師解盤用的訊號也一樣）
  const all = JSON.stringify([yearArea(jan), jan.signals.year]);
  assert.doesNotMatch(all, /丙午|2026 流年|偏財」年|值太歲|刑太歲|化祿（天同）|化忌（廉貞）/);
  for (const sys of ['八字', '紫微']) assert.deepEqual(jan.signals.year.find((s) => s.system === sys), mar.signals.year.find((s) => s.system === sys), sys);
});

test('老師解盤 2027-01-20 講的是 2027 丁未：不再把丙午的偏財、值太歲寫成「2027 年（37 歲）」', () => {
  const at = { y: 2027, m: 1, d: 20 };
  const m = synthesize(readingOf(XM, at), { year: 2027, birthYear: 1990 });
  const all = texts(m).join('\n');
  assert.doesNotMatch(all, /丙午|偏財年|值太歲|刑太歲|天剋地沖/);
  assert.match(all, /八字（丁未是正財年）/);
  assert.match(all, /2027 年（37 歲）只有八字提到：家庭有機會（流年合年柱）。/);
  assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2027 }), []);
});

test('立春（2/4）到春節（2/6）之間：八字已經換年不再加註，紫微還要加註「農曆新年（2/6）起」', () => {
  const r = readingOf(XM, { y: 2027, m: 2, d: 5 });
  const mar = readingOf(XM, MAR);
  assert.deepEqual(sysPoints(r, '八字'), sysPoints(mar, '八字'));
  assert.deepEqual(sysPoints(r, '紫微'), sysPoints(mar, '紫微').map((t) => `${zwNote({ m: 2, d: 6 })}${t}`));
});

test('12 月照舊：2026-12-19 是 2026 丙午、不加註（月曆的今年和流年是同一年）', () => {
  const r = readingOf(XM, { y: 2026, m: 12, d: 19 });
  assert.equal(yearArea(r).title, '2026 年重點');
  const [bz] = sysPoints(r, '八字');
  assert.match(bz, /^2026 流年 丙午 是你的「偏財」年：/);
  assert.doesNotMatch(JSON.stringify(yearArea(r)), /立春起|農曆新年/);
});

test('七個虛構人物、2026 與 2027 年 1 月到春節前的每一週：今年區排月曆上的這一年，拿掉加註和 3 月一字不差，老師解盤過文案檢查', () => {
  for (const y of [2026, 2027]) {
    const mar = { y, m: 3, d: 1 };
    const lny = zwOf(XM, { y, m: 1, d: 1 }).horoscope.yearlyStart;
    const prevGz = y === 2027 ? '丙午' : '乙巳';
    const days = [];
    for (let d = Date.UTC(y, 0, 1); d < Date.UTC(lny.y, lny.m - 1, lny.d); d += 7 * 86400000) {
      const t = new Date(d);
      days.push({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
    }
    assert.ok(days.length >= 5, `${y} 年要掃到 5 週以上`);
    for (const p of PEOPLE) {
      const base = readingOf(p, mar);
      for (const at of days) {
        const tag = `${p.who} ${at.y}/${at.m}/${at.d}`;
        const r = readingOf(p, at);
        // 立春前八字才加註（立春到春節之間只剩紫微加註）
        assert.equal(sysPoints(r, '八字')[0].includes(BAZI_NOTE), liChunYear(at) < at.y, tag);
        assert.deepEqual(sysPoints(r, '八字').map((t) => t.replace(BAZI_NOTE, ' ')), sysPoints(base, '八字'), tag);
        assert.deepEqual(sysPoints(r, '紫微').map((t) => t.replace(zwNote(lny), '')), sysPoints(base, '紫微'), tag);
        assert.ok(sysPoints(r, '紫微')[0].startsWith(zwNote(lny)), tag);
        assert.doesNotMatch(JSON.stringify([yearArea(r), r.signals.year]), new RegExp(`${prevGz}|${y - 1} 流年`), tag);
        const m = synthesize(r, { year: at.y, birthYear: p.date.y, name: p.who === '王小明' ? '你' : p.who });
        assert.deepEqual(lintMaster(m, { birthYear: p.date.y, year: at.y }), [], tag);
        assert.doesNotMatch(texts(m).join('\n'), new RegExp(prevGz), tag);
      }
    }
  }
});
