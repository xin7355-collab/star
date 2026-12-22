// 老師卡每一點標的「講的是哪一段時間」（V2 的 L2，js/core/span.js）：寫法、年份標示、換年規則，
// 還有共用檢查（tests/helpers/master-scale.js）自己擋不擋得住。各工具的真實老師卡由各自的測試經 lintMaster 檢查。
// 例子都是虛構人物，離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { natalSpan, decadeSpan, yearSpan, monthSpan, daySpan, hourSpan, eventSpan, withSpan, calendarYear, YEAR_RULE } from '../js/core/span.js';
import { SCALES } from '../js/core/contract.js';
import { analyzePeriod, toContracts } from '../js/core/cross-analysis.js';
import { dailyMaster, periodMaster, numerologyMaster } from '../js/core/master-texts.js';
import { computeFortune } from '../js/core/fortune.js';
import { dailyIndex, luckyItems } from '../js/core/daily.js';
import { hourGuide } from '../js/core/timing.js';
import { buildBazi } from '../js/core/bazi.js';
import { mayaSelfMaster } from '../js/core/maya-master.js';
import { mayaKin, yearKin } from '../js/core/maya-kin.js';
import { lifePath, grid, MEANINGS, MISSING_TEXT, MANY_TEXT } from '../js/core/numerology.js';
import { LIFEPATH_DETAIL } from '../js/core/reading-texts.js';
import { PERSONAL_YEAR } from '../js/core/reading.js';
import { scaleProblems } from './helpers/master-scale.js';
import { lintMaster } from './helpers/copy-lint.js';

const D = (y, m, d) => ({ y, m, d });
const TODAY = D(2026, 12, 18);
/** 虛構人物王小明 */
const ME = { date: D(1990, 8, 15), time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const point = (o) => ({ tone: 'info', claim: '個性偏急', because: '這是測試用的原因說明。', so: '先數到十。', ...o });
const problems = (o, opt) => scaleProblems({ points: [point(o)] }, opt);

test('期間的寫法：七種尺度代號都認得；起訖一律是 {y, m, d}，不知道就不寫，不寫 null 占位', () => {
  const all = [natalSpan(), decadeSpan('丁亥大運'), yearSpan([2028]), monthSpan('3 月'), daySpan('今天'), hourSpan('這個時辰'), eventSpan()];
  assert.deepEqual(all.map((s) => s.scale), Object.keys(SCALES), '和共用契約同一套代號');
  for (const s of all) {
    assert.equal(s.period.type, s.scale);
    assert.ok(s.period.label, s.scale);
    assert.ok(!('start' in s.period) && !('end' in s.period), `${s.scale} 沒給日子就不該有起訖`);
  }
  assert.deepEqual(natalSpan('早年'), { scale: 'natal', period: { type: 'natal', label: '早年' } });
  // 一天的起訖是同一天；只給一頭（知道哪天交運、不知道走到哪天）等於不知道
  assert.deepEqual(daySpan('12/22（週二）', D(2026, 12, 22)).period, { type: 'day', label: '12/22（週二）', start: D(2026, 12, 22), end: D(2026, 12, 22) });
  assert.deepEqual(decadeSpan('丁亥大運', D(2018, 8, 10)).period, { type: 'decade', label: '丁亥大運' });
});

test('年份逐年列：跳著的年不連成一段，連著三年以上寫頭尾；有出生年就帶實歲；重複、不是年份的不算', () => {
  assert.deepEqual(yearSpan([2031, 2028], { birthYear: 1990 }).period, { type: 'year', label: '2028 年（38 歲）、2031 年（41 歲）', years: [2028, 2031] });
  assert.deepEqual(yearSpan([2028, 2029, 2030], { birthYear: 1990 }).period, { type: 'year', label: '2028–2030（38–40 歲）', years: [2028, 2029, 2030] });
  assert.deepEqual(yearSpan([2028, 2029]).period, { type: 'year', label: '2028 年、2029 年', years: [2028, 2029] });
  assert.deepEqual(yearSpan([2028, 2028, null, undefined], { rule: YEAR_RULE.bazi }).period, { type: 'year', label: '2028 年', years: [2028], yearRule: '立春換年' });
  // 呼叫端不知道是哪一年：寫「今年」，不編年份
  assert.deepEqual(yearSpan([undefined]).period, { type: 'year', label: '今年' });
  assert.deepEqual(yearSpan([2026], { label: '今年', ...calendarYear(2026) }).period, { type: 'year', label: '今年', years: [2026], start: D(2026, 1, 1), end: D(2026, 12, 31) });
  assert.deepEqual(calendarYear(undefined), {});
});

test('整張卡同一段時間：沒標的補上，已經標的不動，原本的點不被改', () => {
  const pts = [point(), point({ ...yearSpan([2028]) })];
  const out = withSpan(pts, natalSpan());
  assert.deepEqual(out.map((p) => p.scale), ['natal', 'year']);
  assert.equal(pts[0].scale, undefined);
});

test('換年的規則和交叉分析寫的是同一句（同一家不能兩個說法）', () => {
  const r = analyzePeriod({ type: 'year', date: TODAY, birth: ME.date, gender: '男', hasTime: true, bazi: buildBazi(ME, { gender: '男', today: TODAY }), tz: ME.tz });
  const contracts = toContracts(r);
  const rule = (id) => contracts.find((c) => c.system === id)?.period.yearRule;
  for (const id of ['bazi', 'numerology', 'maya', 'sky']) assert.equal(rule(id), YEAR_RULE[id], id);
});

test('共用檢查擋得住：沒標、種類對不上、起訖只寫一個、日期格式不對、頭尾顛倒', () => {
  assert.deepEqual(problems({ ...natalSpan() }), []);
  assert.match(problems({})[0], /沒有標講的是哪一段時間/);
  assert.match(problems({ scale: 'week', period: { type: 'week', label: '本週' } })[0], /沒有標講的是哪一段時間（week）/);
  assert.match(problems({ scale: 'year', period: { type: 'natal', label: '一輩子' } })[0], /對不上/);
  assert.match(problems({ scale: 'year' })[0], /對不上/);
  assert.match(problems({ scale: 'natal', period: { type: 'natal' } })[0], /沒有名稱/);
  assert.match(problems({ ...yearSpan([2028], { label: 'undefined 年' }) })[0], /沒有名稱/);
  assert.match(problems({ scale: 'day', period: { type: 'day', label: '今天', start: D(2026, 12, 22) } })[0], /只寫了一個/);
  // 以前樂透記「2026-12-22」、家人記數字 2026：放在一起比會全部對不上
  for (const bad of ['2026-12-22', 2026, D(2026, 2, 29), D(2026, 13, 1)]) assert.match(problems({ ...daySpan('那一天', bad) })[0], /起訖不對/, JSON.stringify(bad));
  assert.match(problems({ ...daySpan('那幾天', D(2026, 12, 22), D(2026, 12, 21)) })[0], /起訖不對/);
});

test('共用檢查擋得住：結論點名的年份和期間記的不一樣、「今年」「今天」「這十年」標成別的長短', () => {
  const claim = '2028（38 歲）是轉換的好時機';
  assert.deepEqual(problems({ claim, ...yearSpan([2028]) }), []);
  assert.match(problems({ claim, ...yearSpan([2029]) })[0], /結論點名 2028 年，期間沒有記到/);
  assert.match(problems({ claim, ...natalSpan() })[0], /結論點名 2028 年，時間尺度卻是「本命」/);
  // 大運那一點可以寫西元年：它講的本來就是一段
  assert.deepEqual(problems({ claim: '2018–2028（28–38 歲）是順的十年', ...decadeSpan('丁亥大運') }), []);
  // 多記了年份：卡片上沒講的不能混進來；結論只列得下幾年、其餘寫在為什麼的不算
  assert.match(problems({ claim, ...yearSpan([2028, 2031]) })[0], /多記了 2031 年/);
  assert.deepEqual(problems({ claim, because: '2028、2031 逢傷官年，主改變。', ...yearSpan([2028, 2031]) }), []);
  // 用起訖記的（時運的今年）：年份要落在裡面
  assert.deepEqual(problems({ claim: '2026 走得順', ...yearSpan([], { label: '今年', ...calendarYear(2026) }) }), []);
  assert.match(problems({ claim: '2027 走得順', ...yearSpan([], { label: '今年', ...calendarYear(2026) }) })[0], /期間沒有記到/);

  assert.match(problems({ claim: '今年要多留意身體', ...natalSpan() })[0], /寫「今年」，時間尺度卻是「本命」/);
  assert.match(problems({ claim: '今年要多留意身體', ...yearSpan([2027]) }, { year: 2026 })[0], /期間記的不是這一年/);
  assert.deepEqual(problems({ claim: '今年要多留意身體', ...yearSpan([2026]) }, { year: 2026 }), []);
  assert.match(problems({ claim: '今天留心：守過頭', ...eventSpan() })[0], /寫「今天」，時間尺度卻是「這件事」/);
  assert.deepEqual(problems({ claim: '照這樣做：今天就動手', ...eventSpan() }), [], '叫人現在動手，講的還是那件事');
  assert.match(problems({ claim: '這十年照自己的步調過', ...natalSpan() })[0], /寫「這十年」/);
  assert.deepEqual(problems({ claim: '這十年照自己的步調過', ...yearSpan([2026, 2027, 2028, 2029, 2030, 2031]) }), []);
  // 接在 lintMaster 裡：每個工具的測試都會跑到
  assert.ok(lintMaster({ verdict: '測試。', points: [point(), point()] }).some((t) => t.startsWith('沒有標講的是哪一段時間')));
});

test('今日、時運、生命靈數、瑪雅：期間寫死核對（今天那一天、本週七天、整個月、整年、生日那年）', () => {
  const today = TODAY;
  const bazi = buildBazi(ME, { gender: '男', today });
  const daily = dailyMaster(dailyIndex({ date: today, bazi }), { today, lucky: luckyItems({ date: today, bazi }), hours: hourGuide(today, bazi) });
  for (const p of daily.points) assert.deepEqual([p.scale, p.period.start, p.period.end], ['day', today, today], p.claim);

  // 今年那張卡另外點名最順、最要守的兩個月，那一點記的是月份
  const of = (period, label) => periodMaster(computeFortune(4, period, today), { label }).points.filter((p) => period !== 'year' || p.scale !== 'month');
  const seen = (pts) => [...new Set(pts.map((p) => JSON.stringify([p.scale, p.period.start, p.period.end])))].map((t) => JSON.parse(t));
  assert.deepEqual(seen(of('today', '今天')), [['day', today, today]]);
  assert.deepEqual(seen(of('month', '本月')), [['month', D(2026, 12, 1), D(2026, 12, 31)]]);
  assert.deepEqual(seen(of('year', '今年')), [['year', D(2026, 1, 1), D(2026, 12, 31)]]);
  const [[scale, from, to]] = seen(of('week', '本週'));
  const days = (Date.UTC(to.y, to.m - 1, to.d) - Date.UTC(from.y, from.m - 1, from.d)) / 86400000 + 1;
  assert.deepEqual([scale, days], ['day', 7], '沒有「週」的代號：記成日，起訖寫那七天');

  // 流年數：國曆 1 月 1 日換；其餘是一輩子的事
  const birth = ME.date;
  const num = numerologyMaster({ lp: lifePath(birth), grid: grid(birth), py: 6, year: 2026, birthYear: 1990, meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: PERSONAL_YEAR, detail: LIFEPATH_DETAIL });
  const yearly = num.points.filter((p) => p.scale !== 'natal');
  assert.equal(yearly.length, 1);
  assert.deepEqual(yearly[0].period, { type: 'year', label: '2026 年（36 歲）', years: [2026], start: D(2026, 1, 1), end: D(2026, 12, 31), yearRule: '國曆 1 月 1 日換年' });
  assert.deepEqual(lintMaster(num, { birthYear: 1990, year: 2026 }), []);

  // 流年印記：這次生日到下次生日的前一天。2/29 出生的人平年從 2/28 起算，頭尾都要跟著挪
  const mayaYear = (b, t) => mayaSelfMaster(mayaKin(b), { yearKin: yearKin(b, t) }).points.filter((p) => p.scale === 'year').map((p) => p.period);
  assert.deepEqual(mayaYear(birth, today), [{ type: 'year', label: '2026/8/15 生日起的一年', start: D(2026, 8, 15), end: D(2027, 8, 14), yearRule: '生日換年' }]);
  const leap = D(1992, 2, 29);
  assert.deepEqual(mayaYear(leap, D(2027, 3, 1)).map((p) => [p.start, p.end]), [[D(2027, 2, 28), D(2028, 2, 28)]], '隔年是閏年：2028/2/29 才換');
  assert.deepEqual(mayaYear(leap, D(2028, 3, 1)).map((p) => [p.start, p.end]), [[D(2028, 2, 29), D(2029, 2, 27)]], '隔年是平年：2029/2/28 就換');
});
