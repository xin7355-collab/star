// 今日卡、人生時間軸老師卡在隔年 1 月（立春前）的「今年」（第五十四輪）。
// 2026-12-19 用虛構的王小明（1990/8/15 06:20 台北男）把頁面時間調到 2027-01-20 重現：今日「老師說今天」寫
// 「今年提醒｜今年犯太歲（值太歲、刑太歲），最要注意意外與出門安全…」，今天要注意寫「今年（丙午年）值太歲、刑太歲…」；
// 人生時間軸的老師卡是「老師怎麼看 2026 年（36 歲）」，點「今年值太歲」、叮嚀「2027 年（37 歲）起放手做：今年穩穩走」。
// 月曆上已經是 2027 年：丁未年對屬馬的人是午未六合、不犯太歲，讀的人會以為 2027 年犯太歲、2027 年還要穩穩走。
// 根本原因：八字流年照立春換年（1/20 還是丙午年），今日卡、老師卡卻直接寫「今年」。
// 怎麼修：今日卡照舊講今天所在的丙午年，寫明「立春（2/4）前還是丙午年」；人生時間軸的老師卡改講月曆上的今年，
// 斷語寫「（2 月初立春起）」（js/views/destiny.js 的組法，下面 masterAt 照抄）。12 月、立春後一字不變。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, liunian, liChunYear, beforeLiChun } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { yearWarnings } from '../js/core/warnings.js';
import { yearFocus, focusLine, taisuiOf } from '../js/core/warning-focus.js';
import { todayStory } from '../js/core/today-story.js';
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

/** 今日頁「今年」那兩句（js/views/today.js 的組法）：今天要注意的一行、老師說今天的提醒段 */
function todayYear(p, today) {
  const b = baziOf(p, today);
  const [ln] = liunian(b, [liChunYear(today)]);
  const ws = yearWarnings(b, ln);
  const before = beforeLiChun(today);
  const year = { areas: yearFocus(ws, p.date.y, ln.year), taisui: taisuiOf(ws), before };
  const story = todayStory({ daily: { level: '平', advice: '照計畫走。' }, year, today });
  return { ln, line: focusLine(year.areas, ln.ganzhi, { taisui: year.taisui, before }), para: story.paras.find((x) => /提醒$/.test(x.k)) || null };
}

/** 人生時間軸的老師卡（js/views/destiny.js drawLiunian 的組法）：講月曆上的今年 */
function masterAt(p, today, name = '你') {
  const b = baziOf(p, today);
  const natal = p.time ? buildNatal(inputOf(p)) : null;
  const L = buildLifeline({ bazi: b, natal, birth: p.date, today, gender: p.gender });
  const M = monthsAhead({ bazi: b, today });
  const y0 = liChunYear(today);
  const LM = L.years.find((y) => y.year === today.y) || L.years[0];
  const [lnM] = liunian(b, [LM.year]);
  const span = (m) => `${m.start.m}/${m.start.d}～${m.end.m}/${m.end.d}`;
  const m = yearMaster({
    name, year: LM.year, animal: b.zodiac.name, zodiacZhi: ZHI[b.zodiac.index], taisui: lnM.taisui, level: LM.level,
    goodYears: L.good.map((y) => y.year).filter((y) => y >= LM.year), hardMonths: M.filter((x) => x.level === '小心').map(span),
    goodMonths: (M.some((x) => x.level === '順') ? M.filter((x) => x.level === '順') : M.filter((x) => x.level === '小順')).slice(0, 2).map(span),
    birthYear: b.birthYear, life: LM.life, ahead: LM.year > y0,
  });
  return { m, year: LM.year, title: `老師怎麼看 ${yearAge(LM.year, p.date.y, ' 年')}`, taisui: lnM.taisui };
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
  // 換年日用 lunar 函式庫找，行事曆提醒的立春用天文曆算：二十年都要是同一天，不然今日卡和提醒會差一天
  for (let y = 2020; y <= 2040; y += 1) {
    const at = lichunOf(y);
    assert.deepEqual([at.m, beforeLiChun({ y, m: 1, d: 15 }).d], [2, at.d], `${y} 年的立春`);
  }
});

test('王小明 2027-01-20：今日卡講「立春（2/4）前還是丙午年」，不寫「今年」；值太歲、刑太歲和做法一字不變', () => {
  const { ln, line, para } = todayYear(XM, JAN);
  assert.equal(ln.year, 2026);
  assert.equal(line, '立春（2/4）前還是丙午年，值太歲、刑太歲，最要注意意外與出門安全，其次是身體健康、感情與伴侶（依據：流年逢災煞、天剋地沖（日支）、沖日支等）。');
  assert.equal(para.k, '流年提醒');
  assert.match(para.text, /^立春（2\/4）前還是丙午年，犯太歲（值太歲、刑太歲），最要注意意外與出門安全，其次是身體健康：開車、騎車放慢/);
  for (const t of [line, para.text]) assert.doesNotMatch(t, /今年/);
  // 只換開頭：拿掉開頭以後和 12 月看的同一句
  const dec = todayYear(XM, DEC);
  assert.equal(dec.para.k, '今年提醒');
  assert.equal(dec.line, '今年（丙午年）值太歲、刑太歲，最要注意意外與出門安全，其次是身體健康、感情與伴侶（依據：流年逢災煞、天剋地沖（日支）、沖日支等）。');
  assert.equal(line.replace('立春（2/4）前還是丙午年，', ''), dec.line.replace('今年（丙午年）', ''));
  assert.equal(para.text.replace('立春（2/4）前還是丙午年，', ''), dec.para.text.replace(/^今年/, ''));
  // 立春前一天照樣是丙午年
  assert.equal(todayYear(XM, EVE).para.k, '流年提醒');
});

test('立春當天起講丁未年的「今年」：王小明不犯太歲，今日卡不再出現值太歲、刑太歲', () => {
  for (const at of [LICHUN, MAR]) {
    const { ln, line, para } = todayYear(XM, at);
    assert.equal(ln.year, 2027);
    for (const t of [line, para && para.text].filter(Boolean)) {
      assert.match(t, /^今年/);
      assert.doesNotMatch(t, /太歲/);
    }
    if (para) assert.equal(para.k, '今年提醒');
  }
});

test('姊姊、爸爸、小寶 1/20：開頭都換成立春前還是丙午年；沒碰太歲的爸爸直接講最要注意什麼', () => {
  const mei = todayYear(MEI, JAN);
  assert.match(mei.para.text, /^立春（2\/4）前還是丙午年，犯太歲（沖太歲），最要注意意外與出門安全/);
  assert.match(mei.line, /^立春（2\/4）前還是丙午年，沖太歲，最要注意/);
  const tong = todayYear(TONG, JAN);
  assert.match(tong.para.text, /^立春（2\/4）前還是丙午年，最要注意身體健康，其次是家人與住所：/);
  assert.match(tong.line, /^立春（2\/4）前還是丙午年，最要注意身體健康/);
  const bao = todayYear(BAO, JAN);
  // 孩子的做法照孩子講（上下學、過馬路），開頭一樣換
  assert.match(bao.para.text, /^立春（2\/4）前還是丙午年，犯太歲（沖太歲），最要注意意外與出門安全，其次是身體健康：上下學、過馬路/);
  for (const x of [mei, tong, bao]) {
    assert.equal(x.para.k, '流年提醒');
    for (const t of [x.line, x.para.text]) assert.doesNotMatch(t, /今年/);
  }
});

test('王小明 1/20 的人生時間軸老師卡：講月曆上的 2027 年（2 月初立春起），不犯太歲、順風年，和 3/1 看的同一張', () => {
  const jan = masterAt(XM, JAN);
  assert.equal(jan.title, '老師怎麼看 2027 年（37 歲）');
  assert.deepEqual(jan.taisui, []);
  assert.equal(jan.m.verdict, '2027（37 歲）丁未年（2 月初立春起）是你的順風年：主動爭取，努力會有回報。');
  assert.ok(jan.m.points.some((p) => p.claim === '今年不犯太歲'));
  const all = [jan.m.verdict, jan.m.closing, ...jan.m.points.flatMap((p) => [p.claim, p.because, p.so]), ...jan.m.remedies.flatMap((r) => [r.title, ...r.steps])].join('\n');
  // 還沒過完的丙午年（今年值太歲、刑太歲，正月到廟裡安太歲）不進這張卡；那一年在時間軸、今日卡看。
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
  const stable = (m) => m.points.filter((p) => !/^(接下來 12 個月|最順)/.test(p.claim)).map((p) => [p.claim, p.because, p.so]);
  assert.deepEqual(stable(jan.m), stable(mar.m));
});

test('12 月、立春當天看：老師卡照舊（斷語不加從哪天起），12 月講的是還沒過完的丙午年', () => {
  const dec = masterAt(XM, DEC);
  assert.equal(dec.title, '老師怎麼看 2026 年（36 歲）');
  assert.match(dec.m.verdict, /^2026（36 歲）丙午年是你的平穩年/);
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
      const t = todayYear(p, at);
      if (t.para) assert.match(t.para.text, /^立春（2\/4）前還是丙午年，/, tag);
      if (t.line) assert.match(t.line, /^立春（2\/4）前還是丙午年，/, tag);
    }
    for (const at of [DEC, LICHUN, MAR]) {
      const tag = `${p.who} ${at.y}/${at.m}/${at.d}`;
      const x = masterAt(p, at, p.who);
      assert.equal(x.year, at.y, tag);
      assert.doesNotMatch(x.m.verdict, /立春/, tag);
      assert.deepEqual(lintMaster(x.m, { birthYear: p.date.y, year: at.y }), [], tag);
      const t = todayYear(p, at);
      if (t.para) assert.match(t.para.text, /^今年/, tag);
      if (t.line) assert.match(t.line, /^今年（/, tag);
    }
  }
});
