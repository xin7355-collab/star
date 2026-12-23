// 運勢「今年」、人生時間軸老師卡在隔年 1 月（立春前）的「今年」（第五十四輪）。
// 2026-12-19 用虛構的王小明（1990/8/15 06:20 台北男）把頁面時間調到 2027-01-20 重現：當時的今日頁寫
// 「今年提醒｜今年犯太歲（值太歲、刑太歲），最要注意意外與出門安全…」；人生時間軸的老師卡是「老師怎麼看 2026 年（36 歲）」，
// 點「今年值太歲」、叮嚀「2027 年（37 歲）起放手做：今年穩穩走」。
// 月曆上已經是 2027 年：丁未年對屬馬的人是午未六合、不犯太歲，讀的人會以為 2027 年犯太歲、2027 年還要穩穩走。
// 根本原因：八字流年照立春換年（1/20 還是丙午年），畫面卻直接寫「今年」。
// 怎麼修：人生時間軸的老師卡、運勢的「今年」都講月曆上的今年，寫明從立春起（js/views/destiny.js 的組法，下面 masterAt 照抄；
// 運勢第一格的 start 是立春，畫面照它加一行「在那之前還是去年的運」）。開運佈置的方位照樣要分立春前後（beforeLiChun）。
// 12 月、立春後一字不變。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, liunian, liChunYear, beforeLiChun } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { worstOf, bestOf, inOrder } from '../js/core/levels.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { yearWarnings } from '../js/core/warnings.js';
import { FOCUS, focusWords } from '../js/core/warning-focus.js';
import { spanStory } from '../js/core/span-story.js';
import { yearCells, monthCells, monthsLeft } from '../js/core/span-cells.js';
import { isoDate } from '../js/core/date.js';
import { yearMaster } from '../js/core/master-texts.js';
import { yearAge } from '../js/core/age.js';
import { lichunOf } from '../js/core/reminders.js';
import { lintMaster } from './helpers/copy-lint.js';

// 虛構人物（和文案稽核、E2E 同一批）
const PEOPLE = [
  { who: '王小明', date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男' },
  { who: '王小美', date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, gender: '女' },
  { who: '王大同', date: { y: 1958, m: 3, d: 9 }, time: null, gender: '男' },
  { who: '王小寶', date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, gender: '男' },
  { who: '小傑', date: { y: 2010, m: 9, d: 9 }, time: { h: 22, mi: 0 }, gender: '男' },
  { who: '阿德', date: { y: 1968, m: 9, d: 9 }, time: { h: 22, mi: 0 }, gender: '男' },
  { who: '阿公', date: { y: 1950, m: 9, d: 9 }, time: { h: 22, mi: 0 }, gender: '男' },
  { who: '阿嬤', date: { y: 1951, m: 6, d: 1 }, time: { h: 10, mi: 0 }, gender: '女' },
];
const [XM, MEI, TONG, BAO] = PEOPLE;
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const JAN = { y: 2027, m: 1, d: 20 };
const EVE = { y: 2027, m: 2, d: 3 }; // 立春前一天
const LICHUN = { y: 2027, m: 2, d: 4 };
const DEC = { y: 2026, m: 12, d: 19 };
const MAR = { y: 2027, m: 3, d: 1 };
const inputOf = (p) => ({ date: p.date, time: p.time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const baziOf = (p, today) => buildBazi(inputOf(p), { gender: p.gender, today });

/** 運勢「今年」的第一格和它的話（js/views/span-panel.js 的組法） */
function thisYear(p, today) {
  const bazi = baziOf(p, today);
  const ziwei = p.time ? buildZiwei(inputOf(p), { gender: p.gender, at: today }) : null;
  const [cell] = yearCells({ bazi, ziwei, today });
  const story = spanStory({ type: 'year', verdict: cell.verdict, bazi: cell, life: cell.life });
  const care = story.paras.find((x) => x.k === '要小心');
  return { cell, bazi, story, care: care ? care.text : '', all: [story.lead, ...story.paras.map((x) => x.text)].join('') };
}

/** 人生時間軸的老師卡（js/views/destiny.js drawLiunian 的組法）：講月曆上的今年 */
function masterAt(p, today, name = '你') {
  const b = baziOf(p, today);
  const natal = p.time ? buildNatal(inputOf(p)) : null;
  const ziwei = p.time ? buildZiwei(inputOf(p), { gender: p.gender, at: today }) : null;
  const L = buildLifeline({ bazi: b, ziwei, natal, birth: p.date, today, gender: p.gender });
  const M = monthsAhead({ bazi: b, ziwei, today });
  const y0 = liChunYear(today);
  const LM = L.years.find((y) => y.year === today.y) || L.years[0];
  const [lnM] = liunian(b, [LM.year]);
  const span = (m) => `${m.start.m}/${m.start.d}～${m.end.m}/${m.end.d}`;
  const m = yearMaster({
    name, year: LM.year, animal: b.zodiac.name, zodiacZhi: ZHI[b.zodiac.index], taisui: lnM.taisui, level: LM.level,
    goodYears: L.good.map((y) => y.year).filter((y) => y >= LM.year), hardMonths: inOrder(worstOf(M, 2), M).map(span), goodMonths: inOrder(bestOf(M, 2), M).map(span),
    birthYear: b.birthYear, life: LM.life, ahead: LM.year > y0, flat: LM.flat, why: LM.why, ziwei: !!ziwei,
  });
  return { m, year: LM.year, level: LM.level, title: `老師怎麼看 ${yearAge(LM.year, p.date.y, ' 年')}`, taisui: lnM.taisui };
}

test('立春前一天以前回傳立春是幾日和還沒過完的那一年；立春當天起、12 月都是 null；日子和天文算的立春同一天', () => {
  assert.deepEqual(beforeLiChun(JAN), { m: 2, d: 4, gz: '丙午' });
  assert.deepEqual(beforeLiChun(EVE), { m: 2, d: 4, gz: '丙午' });
  assert.equal(beforeLiChun(LICHUN), null);
  assert.equal(beforeLiChun(DEC), null);
  assert.equal(beforeLiChun(MAR), null);
  // 2025、2029 的立春是 2/3：寫 2/4 就差一天
  assert.deepEqual(beforeLiChun({ y: 2025, m: 2, d: 2 }), { m: 2, d: 3, gz: '甲辰' });
  assert.equal(beforeLiChun({ y: 2025, m: 2, d: 3 }), null);
  assert.deepEqual(beforeLiChun({ y: 2029, m: 1, d: 1 }), { m: 2, d: 3, gz: '戊申' });
  // 換年日用 lunar 函式庫找，行事曆提醒的立春用天文曆算：二十年都要是同一天，不然開運佈置和提醒會差一天
  for (let y = 2020; y <= 2040; y += 1) {
    const at = lichunOf(y);
    assert.deepEqual([at.m, beforeLiChun({ y, m: 1, d: 15 }).d], [2, at.d], `${y} 年的立春`);
  }
});

test('王小明 2027-01-20：運勢「今年」講月曆上的 2027 年、從立春 2/4 起算，不把還沒過完的丙午年（值太歲、刑太歲）寫成今年；「這個月」還是丙午年的辛丑月', () => {
  const { cell, story, all } = thisYear(XM, JAN);
  assert.deepEqual([cell.year, cell.ganzhi, cell.age], [2027, '丁未', 37]);
  assert.deepEqual([isoDate(cell.start), isoDate(cell.end)], ['2027-02-04', '2028-02-03']);
  assert.match(story.lead, /^今年/);
  assert.doesNotMatch(all, /太歲/);
  const [month] = monthCells({ bazi: baziOf(XM, JAN), today: JAN });
  assert.deepEqual([month.ganzhi, isoDate(month.start), isoDate(month.end)], ['辛丑', '2027-01-05', '2027-02-03']);
  // 12 月看的「今年」是丙午年：太歲、最要注意的照講
  const dec = thisYear(XM, DEC);
  assert.deepEqual([dec.cell.year, dec.cell.ganzhi, isoDate(dec.cell.start)], [2026, '丙午', '2026-02-04']);
  assert.ok(dec.care.startsWith(`今年值太歲、刑太歲，最要注意意外與出門安全、身體健康。${FOCUS.travel.advice}`), dec.care);
  // 「哪幾個月最順」只挑那一年裡還沒過的：1 月看從立春那個月起，12 月看只剩子月、丑月
  const left = monthsLeft(cell, { bazi: baziOf(XM, JAN), today: JAN });
  assert.deepEqual([left.length, left[0].ganzhi, isoDate(left[0].start), left[11].ganzhi], [12, '壬寅', '2027-02-04', '癸丑']);
  assert.deepEqual(monthsLeft(dec.cell, { bazi: baziOf(XM, DEC), today: DEC }).map((m) => m.ganzhi), ['庚子', '辛丑']);
  assert.match(spanStory({ type: 'year', verdict: cell.verdict, bazi: cell, list: left }).paras.at(-1).text, /^國曆 \d+\/\d+–\d+\/\d+/);
  // 立春前一天照樣講 2027 年
  assert.equal(thisYear(XM, EVE).all, all);
});

test('立春當天起講的是同一格：等級、起訖、每一句都和 1 月看的一樣，不會跨過立春就換說法', () => {
  for (const p of PEOPLE) {
    const jan = thisYear(p, JAN);
    for (const at of [LICHUN, MAR]) {
      const x = thisYear(p, at);
      assert.deepEqual([x.cell.year, x.cell.level, x.cell.start, x.cell.end], [2027, jan.cell.level, jan.cell.start, jan.cell.end], `${p.who} ${at.m}/${at.d}`);
      assert.equal(x.all, jan.all, `${p.who} ${at.m}/${at.d}`);
    }
  }
});

test('姊姊、爸爸、小寶 1/20：講丁未年碰到的太歲（害、刑），不是丙午年的沖太歲；孩子的做法照孩子講', () => {
  const mei = thisYear(MEI, JAN);
  assert.match(mei.care, /^今年害太歲，最要注意/);
  const tong = thisYear(TONG, JAN);
  assert.match(tong.care, /^今年刑太歲、破太歲，最要注意/);
  const bao = thisYear(BAO, JAN);
  assert.match(bao.care, /^今年害太歲，最要注意/);
  for (const [who, x] of [['姊姊', mei], ['爸爸', tong], ['小寶', bao]]) assert.doesNotMatch(x.all, /沖太歲|值太歲/, who);
  // 12 月看的丙午年：鼠年生的姊姊、小寶是沖太歲
  assert.match(thisYear(MEI, DEC).care, /^今年沖太歲，最要注意意外與出門安全/);
  assert.ok(thisYear(BAO, DEC).care.startsWith(`今年沖太歲，最要注意意外與出門安全、身體健康。${focusWords('travel', 'young').advice}`), thisYear(BAO, DEC).care);
  assert.match(focusWords('travel', 'young').advice, /上下學、過馬路/);
});

test('王小明 1/20 的人生時間軸老師卡：講月曆上的 2027 年（2 月初立春起），不犯太歲、順風年，和 3/1 看的同一張', () => {
  const jan = masterAt(XM, JAN);
  assert.equal(jan.title, '老師怎麼看 2027 年（37 歲）');
  assert.deepEqual(jan.taisui, []);
  assert.equal(jan.m.verdict, '2027（37 歲）丁未年（2 月初立春起）是你的順風年：主動爭取，努力會有回報。');
  assert.ok(jan.m.points.some((p) => p.claim === '今年不犯太歲'));
  const all = [jan.m.verdict, jan.m.closing, ...jan.m.points.flatMap((p) => [p.claim, p.because, p.so]), ...jan.m.remedies.flatMap((r) => [r.title, ...r.steps])].join('\n');
  // 還沒過完的丙午年（今年值太歲、刑太歲，正月到廟裡安太歲）不進這張卡；那一年在時間軸看。
  // 「每 12 年一輪」那一點照樣講屬馬逢馬年叫值太歲，那是通則，不是講今年
  assert.doesNotMatch(jan.m.points.map((p) => p.claim).join('｜'), /今年(值|刑)太歲/);
  assert.doesNotMatch(all, /廟裡安太歲|2026/);
  assert.equal(jan.m.closing, '今年拼一下就有成果：想做的事別再拖。');
  assert.deepEqual(lintMaster(jan.m, { birthYear: 1990, year: 2027 }), []);
  // 和立春後看同一張：斷語只多了從哪天起，太歲、叮嚀、好年份一樣（月份是「接下來 12 個月」，跟著看的日子走）
  const mar = masterAt(XM, MAR);
  assert.equal(mar.title, jan.title);
  assert.equal(mar.m.verdict, jan.m.verdict.replace('（2 月初立春起）', ''));
  assert.equal(mar.m.closing, jan.m.closing);
  const stable = (m) => m.points.filter((p) => !/^(最要守|最順)：/.test(p.claim)).map((p) => [p.claim, p.because, p.so]);
  // 十年的範圍到立春才往後移一年：2036 年只有 3/1 看得到，其他一字不差
  assert.ok(stable(mar.m).some(([claim]) => claim === '運勢最旺：2027（37 歲）、2035（45 歲）、2036（46 歲）'));
  assert.deepEqual(stable(jan.m), stable(mar.m).map((row) => row.map((t) => t.replace('、2036（46 歲）', ''))));
});

test('12 月、立春當天看：老師卡照舊（斷語不加從哪天起），12 月講的是還沒過完的丙午年', () => {
  const dec = masterAt(XM, DEC);
  assert.equal(dec.title, '老師怎麼看 2026 年（36 歲）');
  assert.match(dec.m.verdict, /^2026（36 歲）丙午年值太歲、刑太歲，是你要用心的一年/);
  assert.deepEqual(dec.taisui, ['值太歲', '刑太歲']);
  const li = masterAt(XM, LICHUN);
  assert.equal(li.title, '老師怎麼看 2027 年（37 歲）');
  assert.equal(li.m.verdict, '2027（37 歲）丁未年是你的順風年：主動爭取，努力會有回報。');
});

test('八個人在 1 月、立春前一天看：老師卡都講 2027 年並點明立春起、口吻檢查全過；12 月、立春後不加', () => {
  for (const p of PEOPLE) {
    for (const at of [JAN, EVE]) {
      const tag = `${p.who} ${at.m}/${at.d}`;
      const x = masterAt(p, at, p.who);
      assert.equal(x.year, 2027, tag);
      assert.match(x.m.verdict, /^2027（\d+ 歲）丁未年（2 月初立春起）/, tag);
      // 好年份從月曆上的今年起算：還沒過完的 2026 不列
      assert.doesNotMatch(x.m.points.map((q) => q.claim).join('｜'), /2026/, tag);
      assert.deepEqual(lintMaster(x.m, { birthYear: p.date.y, year: 2027 }), [], tag);
      // 運勢「今年」和這張老師卡講同一年、同一個等級；那一年的運還沒開始（畫面照 start 加一行說明）
      const { cell } = thisYear(p, at);
      assert.deepEqual([cell.year, cell.level], [x.year, x.level], tag);
      assert.ok(isoDate(cell.start) > isoDate(at), tag);
    }
    for (const at of [DEC, LICHUN, MAR]) {
      const tag = `${p.who} ${at.y}/${at.m}/${at.d}`;
      const x = masterAt(p, at, p.who);
      assert.equal(x.year, at.y, tag);
      assert.doesNotMatch(x.m.verdict, /立春/, tag);
      assert.deepEqual(lintMaster(x.m, { birthYear: p.date.y, year: at.y }), [], tag);
      const { cell } = thisYear(p, at);
      assert.deepEqual([cell.year, cell.level], [x.year, x.level], tag);
      assert.ok(isoDate(cell.start) <= isoDate(at), tag);
    }
  }
});
