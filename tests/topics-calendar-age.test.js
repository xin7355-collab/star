// 人生專題的年紀段看日曆的今年（第五十一輪）。2026-12-19 用虛構人物重現：隔年 1 月（立春前）看，人生專題的年紀段
// （孩子、大人、長輩）和孩子的「今年 N 歲」用流年的今年（立春年，1 月還是去年），工作頁、我需要的人、綜合解讀用日曆的今年——
// 2009 年生、2027 年滿 18 的小美，1/20 人生專題寫「小美今年 17 歲，賺錢是長大以後的事：財運的年份從 2027（18 歲）起看。」，
// 同一天工作頁已經照大人講；2010 年生的阿翔寫「今年 16 歲」（同一句接著「2028（18 歲）」，今年其實 17）；
// 1967 年生、2027 年滿 60 的大伯財運寫大人的「本業為主、偏財加分」，工作頁已經是長輩版。立春後（3/1）看才對。
// 改成年紀段和孩子的歲數看 today.y；流年的「今年」（thisYear）、年份從哪一年排（late）照舊看立春年。離線可跑。
// 叮嚀的「今年」第五十二輪起也看月曆（topics-closing-calendar.test.js）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic, TOPIC_LIST } from '../js/core/topics.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildReading } from '../js/core/reading.js';
import { computeMaya } from '../js/core/maya.js';
import { lifeAt } from '../js/core/age.js';
import { lintMaster } from './helpers/copy-lint.js';

const DEC = { y: 2026, m: 12, d: 19 };
const JAN = { y: 2027, m: 1, d: 20 }; // 國曆過年後、立春（2/4）前：流年還是 2026
const FEB = { y: 2027, m: 2, d: 3 }; // 立春前一天
const MAR = { y: 2027, m: 3, d: 1 }; // 立春後
const table = yearMutagenTable();
const inputOf = (y, m = 6, d = 1, h = 10) => ({ date: { y, m, d }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
// 虛構人物（6/1 早上 10 點生）：2027 年滿 18、17 歲的孩子，滿 60、59 歲的長輩
const PEOPLE = [['小美', 2009, '女'], ['阿翔', 2010, '男'], ['大伯', 1967, '男'], ['阿姨', 1968, '女']];
const GROWN = ['money', 'love', 'home']; // 孩子的這三個專題講長大以後，斷語上面有一行「今年 N 歲」

/** 盤只排一次（12/19），回傳「今天是哪一天」的人生專題資料：幾個日子只差在今天 */
function chartOf(I, gender) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today: DEC });
  const ziwei = buildZiwei(I, { gender, at: DEC });
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today: DEC, gender, bloodType: '' });
  return (today) => topicContext({ bazi, ziwei, natal, reading: R, gender, today, table, lifePath: R.lifePathNumber });
}
const charts = Object.fromEntries(PEOPLE.map(([name, y, g]) => [name, chartOf(inputOf(y), g)]));
const topic = (name, id, today) => buildTopic(id, charts[name](today), { name });
// 看得到的「把這個人當幾歲的人講」：斷語上面那一行、斷語、標籤、年份從哪一年起、三行結論的標題
const face = (m) => ({ lead: m.lead || '', verdict: m.verdict, badge: m.badge, from: m.grown ? m.grown.from : null, years: m.years ? m.years.all.map((y) => y.year) : null, claims: m.points.map((p) => p.claim) });

test('隔年 1 月（立春前）看：年紀段和孩子的「今年 N 歲」看日曆的今年，和立春後一樣（今年滿 18 的不當孩子、滿 60 的照長輩講）', () => {
  for (const [name, y] of PEOPLE) {
    for (const today of [JAN, FEB]) {
      const tag = `${name} ${today.m}/${today.d}`;
      assert.equal(charts[name](today).life, lifeAt(y, 2027), tag);
      assert.equal(charts[name](today).life, charts[name](MAR).life, tag);
      // 健康照列流年的今年（2026 的流年還沒過完），年份本來就和立春後不同，下面另外測
      for (const { id } of TOPIC_LIST) if (id !== 'health') assert.deepEqual(face(topic(name, id, today)), face(topic(name, id, MAR)), `${tag} ${id}`);
    }
  }
  // 小美今年滿 18：照大人講，不再寫「今年 17 歲」「長大以後的事」
  assert.equal(charts.小美(JAN).life, 'work');
  for (const id of GROWN) {
    const m = topic('小美', id, JAN);
    assert.equal(m.lead, '', id);
    assert.equal(m.grown, null, id);
  }
  // 阿翔今年 17 歲（月曆上的 2027）：年份照舊從 18 歲那年起
  assert.equal(topic('阿翔', 'money', JAN).lead, '阿翔今年 17 歲，賺錢是長大以後的事：財運的年份從 2028（18 歲）起看。');
  for (const id of GROWN) assert.match(topic('阿翔', id, JAN).lead, /^阿翔今年 17 歲，.*2028（18 歲）起看。$/, id);
  // 大伯今年滿 60：照長輩講
  assert.equal(charts.大伯(JAN).life, 'old');
  assert.match(topic('大伯', 'money', JAN).verdict, /固定收入為主、額外進帳加分/);
  assert.doesNotMatch(topic('大伯', 'money', JAN).verdict, /本業為主/);
  // 阿姨今年 59 歲：照舊是大人
  assert.equal(charts.阿姨(JAN).life, 'work');
  for (const [name, y] of PEOPLE) for (const { id } of TOPIC_LIST) assert.deepEqual(lintMaster(topic(name, id, JAN), { birthYear: y, year: 2027 }), [], `${name} ${id}`);
});

test('12 月看照舊：年紀段和孩子的歲數看 2026（對照組）', () => {
  for (const [name, y] of PEOPLE) assert.equal(charts[name](DEC).life, lifeAt(y, 2026), name);
  assert.equal(charts.小美(DEC).life, 'young');
  assert.equal(topic('小美', 'money', DEC).lead, '小美今年 17 歲，賺錢是長大以後的事：財運的年份從 2027（18 歲）起看。');
  assert.equal(topic('阿翔', 'money', DEC).lead, '阿翔今年 16 歲，賺錢是長大以後的事：財運的年份從 2028（18 歲）起看。');
  assert.equal(charts.大伯(DEC).life, 'work');
  assert.match(topic('大伯', 'money', DEC).verdict, /本業為主、偏財加分/);
});

test('流年的今年照舊看立春年（對照組）：1 月年份從 2027 排、健康照列 2026 的流年；叮嚀和立春後同一句（第五十二輪：叮嚀的「今年」看月曆）', () => {
  for (const [name] of PEOPLE) {
    const [C, M] = [charts[name](JAN), charts[name](MAR)];
    assert.deepEqual([C.thisYear, C.late, C.years[0]], [2026, true, 2027], name);
    assert.deepEqual([M.thisYear, M.late, M.years[0]], [2027, false, 2027], name);
    for (const { id } of TOPIC_LIST) if (id !== 'health') assert.equal(topic(name, id, JAN).closing, topic(name, id, MAR).closing, `${name} ${id}`);
    assert.equal(topic(name, 'health', JAN).years.all[0].year, 2026, name);
    assert.equal(topic(name, 'health', MAR).years.all[0].year, 2027, name);
  }
});

test('跨 18、60 歲兩條線的 36 位虛構的人（1963～1971、2005～2013 年生，1/15 和 7/20 兩個生日）：1 月和立春後同一個年紀段、看得到的字一樣、都過文案檢查', () => {
  const seen = { young: 0, work: 0, old: 0 };
  for (const y of [1963, 1964, 1965, 1966, 1967, 1968, 1969, 1970, 1971, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013]) {
    for (const [m, d, g] of [[1, 15, '男'], [7, 20, '女']]) {
      const at = chartOf(inputOf(y, m, d, 6), g);
      const [jan, mar] = [at(JAN), at(MAR)];
      const tag = `${y}/${m}/${d}`;
      assert.equal(jan.life, lifeAt(y, 2027), tag);
      assert.equal(jan.life, mar.life, tag);
      seen[jan.life] += 1;
      for (const { id } of TOPIC_LIST) {
        const a = buildTopic(id, jan, { name: '阿明' });
        assert.deepEqual(lintMaster(a, { birthYear: y, year: 2027 }), [], `${tag} ${id}`);
        if (id !== 'health') assert.deepEqual(face(a), face(buildTopic(id, mar, { name: '阿明' })), `${tag} ${id}`);
      }
    }
  }
  // 三段都有測到（孩子、大人、長輩）
  assert.ok(seen.young >= 6 && seen.work >= 6 && seen.old >= 6, JSON.stringify(seen));
});
