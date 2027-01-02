// 交叉分析（七大系統工作包 7）：分類規則寫死、可測；各系統用自己的換期界線；不加總、大環境不算票。
// 生日是虛構的（1990/8/15 06:20 台北，其他測試也用這一個），日期都固定，結果不隨今天改變。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, liChunYear, yearGanZhi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei, flowYearRange } from '../js/core/ziwei.js';
import { almanac, solarToLunar } from '../js/core/calendar.js';
import { jieMonthOf } from '../js/core/timing.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { verdictOfMonth, verdictOfYear } from '../js/core/verdict-span.js';
import { toneOf, whyOf } from '../js/core/levels.js';
import { personalDayNumber } from '../js/core/windfall.js';
import { addDays, isoDate } from '../js/core/date.js';
import { analyzePeriod, compareSystems, buildWarnings, srPlaceFor, toContracts, basisOf, ziweiDay, TOPICS, PERIOD_TYPES, PERIOD_NOTE, CLASS_LABEL, RULES_TEXT } from '../js/core/cross-analysis.js';
import { returnMoment } from '../js/core/solar-return.js';
import { TOPIC_GROUPS, groupTitles, crossWords, topicLabel, SHISHEN_FLIP } from '../js/core/cross-texts.js';
import { wallFields } from '../js/core/tz.js';
import { GOOD_SAY, BAD_SAY, GOOD_DO, BAD_DO, PARTIAL_NOTE, NONE_DO, FEW_NOTE, LIMITS, SYSTEM_LIMITS } from '../js/core/cross-texts.js';
import { checkContract, makeContract, CONTRACT_FIELDS, isRuleId } from '../js/core/contract.js';
import { SCHOOLS, CITES, citeText } from '../js/core/sources.js';
import { SHISHEN_YEAR as SHISHEN_PLAIN, SHISHEN_YEAR_TOT, SHISHEN_YEAR_YOUNG, SHISHEN_YEAR_OLD, yearOf } from '../js/core/lifeline-texts.js';
import { lifeAt } from '../js/core/age.js';
import { DAY_NUMBER_TEXT } from '../js/core/windfall.js';
import { dayNumberText } from '../js/core/timing-life.js';
import { totBad } from './helpers/tot.js';

const TZ = 'Asia/Taipei';
const TAIPEI = { lat: 25.03, lon: 121.56 };
const at = (y, m, d) => ({ y, m, d });
const BIRTH = at(1990, 8, 15);

function person({ time = { h: 6, mi: 20 }, gender = '男', birth = BIRTH, timeGuess = false } = {}) {
  const input = { date: birth, time, tz: TZ, place: TAIPEI };
  const natal = buildNatal(input);
  return { input, gender, birth, timeGuess, hasTime: !!time, bazi: buildBazi(input, { gender, today: at(2026, 12, 6) }), natal: natal.ok ? natal : null };
}
const ME = person();

/** 照畫面的做法：有時間、有性別才排紫微，流月流日排到 ziweiDay 給的那一天（一個月、一年是和八字同一個干支的農曆月、農曆年） */
function run(p, type, date, extra = {}) {
  let ziwei = null;
  if (p.hasTime && (p.gender === '男' || p.gender === '女')) {
    const on = ziweiDay(type, date);
    ziwei = { chart: buildZiwei(p.input, { gender: p.gender, flows: { from: on, to: on } }), yearRange: flowYearRange(on) };
  }
  return analyzePeriod({ type, date, birth: p.birth, gender: p.gender, hasTime: p.hasTime, timeGuess: p.timeGuess, bazi: p.bazi, ziwei, natal: p.natal, tz: TZ, ...extra });
}
const row = (r, topic) => r.rows.find((x) => x.topic === topic);
const sys = (r, id) => r.systems.find((s) => s.id === id);

// ── 分類規則（假資料，不碰天文和曆法） ────────────────────────────────────────

const NAMES = { a: '八字', b: '紫微', c: '占星', d: '生命靈數', e: '天象', f: '瑪雅曆' };
/** views：[[主題, 方向]]；role：主要看的還是參考（system-roles.js），沒給就是還沒分 */
function fake(id, { views = [], covers = ['overall'], personal = true, available = true, gaps = [], role } = {}) {
  return {
    id, name: NAMES[id], personal, role, available, covers: available ? covers : [], gaps,
    views: views.map(([topic, direction]) => ({ system: id, name: NAMES[id], personal, role, topic, direction, finding: `${NAMES[id]}的看法。`, advice: [], evidence: [] })),
  };
}
const overall = (systems) => compareSystems(systems).find((x) => x.topic === 'overall');

test('compareSystems：五種分類照規則判斷——兩個以上同方向才叫一致、只有一個叫部分一致、能看的不到兩個叫資料不足', () => {
  const agree = overall([fake('a', { views: [['overall', 'good']] }), fake('b', { views: [['overall', 'good']] }), fake('c', { views: [['overall', 'info']] })]);
  assert.equal(agree.cls, 'agree');
  assert.equal(agree.direction, 'good');
  assert.equal(agree.badge, '多系統一致・順');
  assert.equal(agree.conclusion, `八字、紫微都說${GOOD_SAY.overall}。`);
  assert.deepEqual(agree.advice, [GOOD_DO.overall]);

  const agreeBad = overall([fake('a', { views: [['overall', 'bad']] }), fake('c', { views: [['overall', 'bad']] })]);
  assert.equal(agreeBad.cls, 'agree');
  assert.equal(agreeBad.direction, 'bad');
  assert.equal(agreeBad.conclusion, `八字、占星都提醒${BAD_SAY.overall}。`);
  assert.deepEqual(agreeBad.advice, [BAD_DO.overall]);

  const partial = overall([fake('a', { views: [['overall', 'bad']] }), fake('b'), fake('c', { views: [['overall', 'info']] })]);
  assert.equal(partial.cls, 'partial');
  assert.equal(partial.direction, 'bad');
  assert.equal(partial.conclusion, `只有八字提醒${BAD_SAY.overall}，紫微、占星沒有特別的訊號：參考就好。`);
  assert.deepEqual(partial.advice, [BAD_DO.overall, PARTIAL_NOTE]);

  const none = overall([fake('a', { views: [['overall', 'info']] }), fake('b')]);
  assert.equal(none.cls, 'none');
  assert.equal(none.direction, null);
  assert.equal(none.conclusion, '八字、紫微這段期間在整體狀態都沒有特別的訊號。');
  assert.deepEqual(none.advice, [NONE_DO]);

  // 只有一個系統能看：就算它有明確的看法，也不夠對照（不升級成一致或部分一致）
  const few = overall([fake('a', { views: [['overall', 'good']] }), fake('b', { covers: ['career'] })]);
  assert.equal(few.cls, 'insufficient');
  assert.equal(few.direction, null);
  assert.equal(few.conclusion, '能判斷整體狀態好壞的系統只有八字，不夠兩個互相對照。下面列出八字的看法，參考就好。');
  assert.deepEqual(few.advice, [FEW_NOTE]);
  assert.equal(overall([fake('b', { covers: ['career'] })]).conclusion, '這段期間沒有系統能判斷整體狀態的好壞。');

  // 不能算的系統：就算列了涵蓋主題也不算能看
  assert.equal(overall([fake('a', { views: [['overall', 'good']] }), fake('b', { available: false, covers: ['overall'] })]).cls, 'insufficient');
});

test('compareSystems：看法相反時兩邊都列、不合成一個結論；一個系統自己就好壞都有也算觀點不同', () => {
  const differ = overall([fake('a', { views: [['overall', 'good']] }), fake('b', { views: [['overall', 'bad']] }), fake('c')]);
  assert.equal(differ.cls, 'differ');
  assert.equal(differ.direction, null, '觀點不同不給方向');
  assert.equal(differ.badge, '觀點不同');
  assert.equal(differ.conclusion, `看法不同：八字說${GOOD_SAY.overall}，紫微提醒${BAD_SAY.overall}。兩邊的依據都列在下面，不合成一個結論。`);
  assert.deepEqual(differ.advice, [`順的那一邊：${GOOD_DO.overall}`, `要小心的那一邊：${BAD_DO.overall}`]);
  // 三方：兩個說順、一個好壞都有
  const three = overall([fake('a', { views: [['overall', 'good']] }), fake('b', { views: [['overall', 'good']] }), fake('c', { views: [['overall', 'mixed']] })]);
  assert.equal(three.cls, 'differ');
  assert.equal(three.conclusion, `看法不同：八字、紫微說${GOOD_SAY.overall}，占星好壞都有。兩邊的依據都列在下面，不合成一個結論。`);
  // 只有一個系統有看法、而且它自己好壞都有：講清楚是同一個系統裡的兩面，不是系統之間不一致
  const self = overall([fake('c', { views: [['overall', 'mixed']] }), fake('a', { views: [['overall', 'info']] })]);
  assert.equal(self.cls, 'differ');
  assert.equal(self.conclusion, '只有占星有明確的看法，而且好壞都有，其他系統沒有特別的訊號。兩邊的依據都列在下面，不合成一個結論。');
  // 多數決不會發生：三個說順、一個說要小心，還是觀點不同
  const many = overall([fake('a', { views: [['overall', 'good']] }), fake('b', { views: [['overall', 'good']] }), fake('c', { views: [['overall', 'good']] }), fake('d', { views: [['overall', 'bad']] })]);
  assert.equal(many.cls, 'differ');
  assert.match(many.conclusion, /生命靈數提醒/);
});

test('6G：看法不同時先照主要看的——主要看的說法一致才有得照；它們自己就不同不挑邊；都沒有訊號就寫參考就好；分類一律不變', () => {
  const M = (id, d) => fake(id, { views: [['overall', d]], role: 'main' });
  const A = (id, d) => fake(id, { views: [['overall', d]], role: 'aid' });
  const tail = '兩邊的依據都列在下面，不合成一個結論。';
  const [good, bad] = [GOOD_SAY.overall, BAD_SAY.overall];
  // 八字要小心、紫微沒意見，占星說順：先照八字，要小心的做法排前面
  const guard = overall([M('a', 'bad'), M('b', 'info'), A('c', 'good')]);
  assert.equal(guard.cls, 'differ');
  assert.equal(guard.conclusion, `看法不同：占星說${good}，八字提醒${bad}。主要看八字，占星當參考。${tail}`);
  assert.deepEqual(guard.advice, [`要小心的那一邊（主要）：${BAD_DO.overall}`, `順的那一邊（參考）：${GOOD_DO.overall}`]);
  // 兩家主要都說順，一家參考唱反調、一家參考好壞都有、一家參考同方向：同方向的不列進「當參考」
  const go = overall([M('a', 'good'), M('b', 'good'), A('c', 'mixed'), A('d', 'bad'), fake('f', { views: [['overall', 'good']], role: 'aid' })]);
  assert.equal(go.lead.note, '主要看八字、紫微，占星、生命靈數當參考。');
  assert.deepEqual(go.advice, [`順的那一邊（主要）：${GOOD_DO.overall}`, `要小心的那一邊（參考）：${BAD_DO.overall}`]);
  // 主要看的自己就不同、或好壞都有：不挑邊，照原本的寫法
  for (const list of [[M('a', 'good'), M('b', 'bad')], [M('a', 'mixed'), A('c', 'good')], [M('a', 'good'), M('b', 'mixed'), A('c', 'bad')]]) {
    const r = overall(list);
    assert.equal(r.cls, 'differ');
    assert.equal(r.lead, null);
    assert.ok(r.conclusion.endsWith(`。${tail}`) && !/主要看|參考/.test(r.conclusion), r.conclusion);
    assert.deepEqual(r.advice, [`順的那一邊：${GOOD_DO.overall}`, `要小心的那一邊：${BAD_DO.overall}`]);
  }
  // 主要看的看得了、但沒有訊號：剩下的都是參考
  const quiet = '主要看的八字、紫微沒有特別的訊號，參考就好。';
  assert.equal(overall([M('a', 'info'), M('b', 'info'), A('c', 'good'), A('d', 'bad')]).conclusion, `看法不同：占星說${good}，生命靈數提醒${bad}。${quiet}${tail}`);
  assert.equal(overall([M('a', 'info'), M('b', 'info'), A('c', 'mixed')]).conclusion, `只有占星有明確的看法，而且好壞都有。${quiet}${tail}`);
  const both = overall([M('a', 'info'), M('b', 'info'), A('c', 'bad'), A('d', 'bad')]);
  assert.deepEqual([both.cls, both.conclusion], ['agree', `占星、生命靈數都提醒${bad}。${quiet}`]);
  // 主要看的本來就看不了這個主題（交通）：不寫「主要看的沒有訊號」，那會像它們看過了
  const cant = overall([fake('a', { covers: ['career'], role: 'main' }), A('c', 'mixed'), A('d', 'info')]);
  assert.equal(cant.conclusion, `只有占星有明確的看法，而且好壞都有，其他系統沒有特別的訊號。${tail}`);
  // 主要看的都同方向、沒有人唱反調：照舊「都說」，不多一句
  assert.equal(overall([M('a', 'good'), A('c', 'good')]).conclusion, `八字、占星都說${good}。`);
});

test('6G：「要注意的主題」把主要看的系統提醒的排前面，只有參考的系統在提醒的放後面，並寫清楚先照誰', () => {
  const covers = ['overall', 'career', 'money', 'love', 'health'];
  const w = buildWarnings(compareSystems([
    fake('a', { covers, role: 'main', views: [['money', 'bad'], ['love', 'bad']] }),
    fake('b', { covers, role: 'main', views: [['love', 'bad']] }),
    fake('c', { covers, role: 'aid', views: [['overall', 'bad'], ['career', 'mixed'], ['money', 'good'], ['health', 'bad']] }),
    fake('d', { covers, role: 'aid', views: [['overall', 'bad']] }),
  ]));
  assert.deepEqual(w.map((x) => [x.topic, x.level, x.main]), [
    ['love', 'agree', true], ['money', 'differ', true],
    ['overall', 'agree', false], ['career', 'differ', false], ['health', 'single', false],
  ], '八字一家的提醒排在兩家參考的「多系統一致」前面');
  assert.equal(w[1].text, `八字提醒${BAD_SAY.money}；占星說${GOOD_SAY.money}。主要看八字，占星當參考。`);
  assert.equal(w[3].text, '占星好壞都有。主要看的八字、紫微沒有特別的訊號，參考就好。');
  for (const x of w) assert.doesNotMatch(x.text, /下面/, x.text);
});

test('compareSystems：大環境（水星逆行、農民曆這類大家都一樣的）不算票，只放在 env', () => {
  const env = fake('e', { personal: false, views: [['overall', 'bad']], covers: ['overall'] });
  const r = overall([fake('a', { views: [['overall', 'good']] }), fake('b', { views: [['overall', 'good']] }), env]);
  assert.equal(r.cls, 'agree', '大環境說要小心也不會變成觀點不同');
  assert.equal(r.direction, 'good');
  assert.deepEqual(r.env.map((v) => v.name), ['天象']);
  assert.deepEqual(r.views.map((v) => v.name), ['八字', '紫微']);
  // 大環境也不算「能看的系統」：一個個人系統＋大環境還是資料不足
  assert.equal(overall([fake('a', { views: [['overall', 'good']] }), env]).cls, 'insufficient');
  assert.deepEqual(r.able, ['a', 'b']);
});

test('compareSystems：資料不足時講補什麼資料能多看哪個系統（同一項資料合成一句）', () => {
  const gaps = (topics) => [{ topics, fix: '出生時間', what: '紫微' }];
  const r = overall([
    fake('a', { views: [['overall', 'good']] }),
    fake('b', { available: false, gaps: gaps(['overall', 'career']) }),
    fake('c', { covers: ['career'], gaps: [{ topics: ['overall'], fix: '出生時間', what: '占星的月亮' }] }),
  ]);
  assert.equal(r.cls, 'insufficient');
  assert.deepEqual(r.advice, ['補上出生時間，可以多看紫微、占星的月亮。']);
  assert.deepEqual(r.hints, r.advice);
  // 別的主題的缺口不會跑到這一列
  assert.deepEqual(overall([fake('a'), fake('b', { available: false, gaps: gaps(['career']) })]).advice, [FEW_NOTE]);
});

test('buildWarnings：只列有人說要小心的主題；多系統一致排前面，其次觀點不同，再來是只有一個系統說的', () => {
  const rows = compareSystems([
    fake('a', { covers: ['overall', 'career', 'money', 'love'], views: [['overall', 'bad'], ['career', 'good'], ['money', 'bad'], ['love', 'bad']] }),
    fake('b', { covers: ['overall', 'career', 'money', 'love'], views: [['overall', 'good'], ['career', 'good'], ['love', 'bad']] }),
    fake('c', { covers: ['overall', 'career', 'money', 'love'], views: [['overall', 'mixed']] }),
  ]);
  const w = buildWarnings(rows);
  assert.deepEqual(w.map((x) => [x.topic, x.level, x.systems]), [
    ['love', 'agree', ['八字', '紫微']],
    ['overall', 'differ', ['八字', '占星']],
    ['money', 'single', ['八字']],
  ]);
  assert.equal(w[0].text, rows.find((x) => x.topic === 'love').conclusion);
  assert.ok(!w.some((x) => x.topic === 'career'), '大家都說順的主題不列');
  // 看法不同：說要小心、好壞都有、說順的三邊都講；只有一個系統說的照那一列的結論
  assert.equal(w[1].text, '八字提醒這段時間要保守一點；占星好壞都有；紫微說這段時間的狀態比較順。');
  assert.equal(w[2].text, rows.find((x) => x.topic === 'money').conclusion);
  // 資料不足、只有一個系統而且它自己好壞都有：也要講出是誰、說什麼
  const few = buildWarnings(compareSystems([
    fake('a', { covers: ['health', 'travel'], views: [['health', 'bad'], ['travel', 'mixed']] }),
    fake('b', { covers: ['travel'] }),
  ]));
  assert.deepEqual(few.map((x) => [x.topic, x.cls, x.text]), [
    ['travel', 'differ', '八字好壞都有，其他系統沒有特別的訊號。'],
    ['health', 'insufficient', '八字提醒要多照顧身體；能判斷健康好壞的系統不到兩個，參考就好。'],
  ]);
  // 這張卡下面不是依據：不能出現「列在下面」「下面列出」這種指到別處的話
  for (const x of [...w, ...few]) assert.doesNotMatch(x.text, /下面/, x.text);
});

// ── 真實的盤 ───────────────────────────────────────────────────────────────

test('各系統用自己的換期界線：八字看節氣、立春，紫微看農曆初一、正月初一，占星與生命靈數看國曆，瑪雅流年從生日起算', () => {
  const day = run(ME, 'day', at(2026, 12, 6));
  assert.equal(day.label, '2026/12/6 這一天');
  for (const s of day.systems) {
    assert.ok(s.available, `${s.name}：${s.reason}`);
    assert.deepEqual([s.period.start, s.period.end], [at(2026, 12, 6), at(2026, 12, 6)], `${s.name} 一天就是當天`);
  }
  assert.deepEqual(day.systems.map((s) => s.id), ['bazi', 'ziwei', 'transit', 'numerology', 'maya', 'sky', 'almanac']);
  // 當天的干支用農民曆另外查一次（不同的函式）
  assert.equal(sys(day, 'bazi').period.label, `${almanac(at(2026, 12, 6)).ganzhi.day}日`);
  assert.equal(sys(day, 'numerology').period.label, `流日數 ${personalDayNumber(BIRTH, at(2026, 12, 6))}`);
  // 天象和占星都看國曆：期間的寫法要一樣（以前天象寫成「12/6～12/6」）
  assert.equal(sys(day, 'sky').period.label, '2026/12/6');
  assert.equal(sys(day, 'sky').period.label, sys(day, 'transit').period.label);

  // 一個月：12/6 還沒到大雪（12/7），八字是立冬起的亥月；紫微是農曆十月（初一到月底）
  const month = run(ME, 'month', at(2026, 12, 6));
  const bm = sys(month, 'bazi').period;
  assert.equal(almanac(bm.start).jieqi, '立冬');
  assert.equal(almanac(addDays(bm.end, 1)).jieqi, '大雪');
  assert.ok(isoDate(bm.start) <= '2026-12-06' && isoDate(bm.end) >= '2026-12-06');
  assert.equal(sys(month, 'bazi').period.label, '己亥月（11/7 立冬～12/6，大雪前）');
  const zm = sys(month, 'ziwei').period;
  assert.deepEqual([solarToLunar(zm.start).month, solarToLunar(zm.start).day], [10, 1]);
  assert.equal(solarToLunar(addDays(zm.end, 1)).day, 1, '紫微流月到下個農曆初一的前一天');
  assert.deepEqual([sys(month, 'transit').period.start, sys(month, 'transit').period.end], [at(2026, 12, 1), at(2026, 12, 31)]);
  assert.deepEqual([sys(month, 'sky').period.label, sys(month, 'transit').period.label], ['2026/12 整個月（國曆）', '2026/12 整個月（國曆）']);

  // 一年：八字立春到下一個立春前一天；紫微農曆正月初一到除夕；瑪雅從今年生日到明年生日前一天
  const year = run(ME, 'year', at(2026, 12, 6));
  const by = sys(year, 'bazi').period;
  assert.equal(almanac(by.start).jieqi, '立春');
  assert.equal(almanac(addDays(by.end, 1)).jieqi, '立春');
  assert.deepEqual([by.start.y, by.end.y], [2026, 2027]);
  const zy = sys(year, 'ziwei').period;
  assert.deepEqual([solarToLunar(zy.start).month, solarToLunar(zy.start).day], [1, 1]);
  assert.deepEqual([solarToLunar(addDays(zy.end, 1)).month, solarToLunar(addDays(zy.end, 1)).day], [1, 1]);
  assert.deepEqual([sys(year, 'maya').period.start, sys(year, 'maya').period.end], [at(2026, 8, 15), at(2027, 8, 14)]);
  assert.deepEqual([sys(year, 'numerology').period.start, sys(year, 'numerology').period.end], [at(2026, 1, 1), at(2026, 12, 31)]);
  // 一月、立春前：八字還是上一年（乙巳），紫微也還在上一個農曆年
  const jan = run(ME, 'year', at(2026, 1, 20));
  assert.match(sys(jan, 'bazi').period.label, /^乙巳年/);
  assert.equal(sys(jan, 'ziwei').period.start.y, 2025);
  // 每一筆觀點都帶期間、資料完整度和限制（規格書的格式）
  for (const v of year.rows.flatMap((x) => x.views)) {
    assert.ok(v.period && v.period.label && v.data && v.limits.length && v.evidence.length && v.finding, `${v.name}・${v.topic}`);
  }
  assert.deepEqual(PERIOD_TYPES.map((x) => x.value), ['day', 'month', 'year']);
  assert.deepEqual(Object.keys(PERIOD_NOTE), ['day', 'month', 'year']);
});

test('占星的一年看太陽回歸年（生日前後換年）並加上回歸盤的重點；天象、生命靈數還是國曆；地點在國外時換年照當地日期', () => {
  const localDay = (ms, tz) => {
    const f = wallFields(ms, tz);
    return at(f.y, f.m, f.d);
  };
  const r = run(ME, 'year', at(2026, 12, 6));
  const t = sys(r, 'transit');
  // ME 2026 年的回歸是台北 8/14 晚上，2027 年的是 8/15 清晨
  assert.deepEqual([t.period.start, t.period.end], [at(2026, 8, 14), at(2027, 8, 14)]);
  assert.equal(t.period.edge, '太陽回歸');
  assert.equal(t.period.label, '太陽回歸年（2026/8/14～2027/8/14，生日前後換年）');
  assert.match(t.method, /太陽回歸盤/);
  assert.deepEqual([sys(r, 'sky').period.start, sys(r, 'sky').period.end], [at(2026, 1, 1), at(2026, 12, 31)]);
  // 沒給地點：回歸盤排不出上升和宮位，只剩行運
  const evOf = (res) => res.rows.flatMap((x) => x.views).filter((v) => v.system === 'transit').flatMap((v) => v.evidence.map((e) => ({ ...e, topic: v.topic })));
  assert.ok(!evOf(r).some((e) => e.source === '太陽回歸盤'));
  // 給出生地：回歸上升、太陽的宮位、角宮的行星進到依據（2026 年木星在第 4 宮，家庭算順）
  const placed = run(ME, 'year', at(2026, 12, 6), { srPlace: srPlaceFor(ME.input, null) });
  const ev = evOf(placed).filter((e) => e.source === '太陽回歸盤');
  assert.ok(ev.some((e) => e.topic === 'overall' && e.rule === '回歸盤上升金牛座' && e.dir === 'info'));
  assert.ok(ev.some((e) => e.topic === 'family' && e.rule === '回歸盤木星在第 4 宮（角宮）' && e.dir === 'good'));
  assert.ok(placed.rows.find((x) => x.topic === 'family').views.some((v) => v.system === 'transit' && v.direction !== 'bad'));
  // 選的那天在今年的回歸之前：還是去年的回歸年
  const before = sys(run(ME, 'year', at(2026, 8, 13)), 'transit').period;
  assert.deepEqual([before.start, before.end], [localDay(returnMoment(ME.natal, 2025), TZ), at(2026, 8, 13)]);
  // 回歸盤地點在紐約：2027 年的回歸在紐約是 8/14，台北已經是 8/15
  const ny = srPlaceFor(ME.input, 'newyork');
  assert.equal(sys(run(ME, 'year', at(2027, 8, 14)), 'transit').period.start.y, 2026);
  assert.deepEqual(sys(run(ME, 'year', at(2027, 8, 14), { srPlace: ny }), 'transit').period.start, at(2027, 8, 14));
  // 沒有出生時間：回歸時刻前後差半天，換年那天可能差一天
  const noTime = sys(run(person({ time: null }), 'year', at(2026, 12, 6)), 'transit').period;
  assert.match(noTime.label, /^太陽回歸年（.+，生日前後換年；沒有出生時間，換年那天可能差一天）$/);
  // 一天、一個月照舊看國曆
  assert.equal(sys(run(ME, 'month', at(2026, 12, 6)), 'transit').period.edge, '國曆');
});

test('真實的盤：五種分類都找得到例子（虛構生日、固定日期），結論和分類對得上；整體狀態寫的是 App 的答案，不分類', () => {
  const day = run(ME, 'day', at(2026, 12, 6));
  const month = run(ME, 'month', at(2026, 12, 6));
  const pick = { agree: row(day, 'family'), differ: row(day, 'love'), insufficient: row(day, 'health'), none: row(day, 'travel'), partial: row(month, 'money') };
  for (const [cls, r] of Object.entries(pick)) assert.equal(r.cls, cls, `${r.label}：${r.conclusion}`);
  assert.equal(pick.agree.conclusion, `紫微、占星都說${GOOD_SAY.family}。`);
  assert.equal(pick.differ.conclusion, `看法不同：紫微提醒${BAD_SAY.love}，占星好壞都有。兩邊的依據都列在下面，不合成一個結論。`);
  // 以前寫「看法不同：八字說這段時間的狀態比較順，占星提醒這段時間要保守一點…不合成一個結論」，同一天的今日卻寫一個分數
  const o = row(day, 'overall');
  assert.deepEqual([o.cls, o.direction, o.badge], ['answer', 'good', '偏順・把握普通']);
  assert.equal(o.conclusion, '八字看順，占星沒有明顯的好壞。參考：紫微、生命靈數、瑪雅曆都沒有明顯的好壞。');
  assert.deepEqual(o.advice, [GOOD_DO.overall]);
  assert.equal(pick.insufficient.conclusion, '能判斷健康好壞的系統只有紫微，不夠兩個互相對照。');
  assert.equal(pick.partial.conclusion, `只有占星說${GOOD_SAY.money}，八字、紫微沒有特別的訊號：參考就好。`);
  assert.equal(pick.none.badge, CLASS_LABEL.none);
});

test('整體狀態就是 App 的答案（2026-12-22）：一天、一個月、一年都和運勢、人生時間軸算的同一份；大家都一樣的天象、農民曆不影響；「要注意」只在主要看的那兩家說要守時才列', () => {
  const people = [ME, person({ gender: '女', birth: at(1962, 11, 20), time: { h: 9, mi: 0 } }), person({ time: null, birth: at(1988, 3, 3) }), person({ gender: '女', birth: at(1992, 3, 9), time: { h: 14, mi: 30 } })];
  const seen = new Set();
  let warned = 0;
  for (const p of people) {
    const z = p.hasTime ? buildZiwei(p.input, { gender: p.gender }) : null;
    for (let i = 0; i < 40; i += 1) {
      const date = addDays(at(2025, 1, 6), i * 23);
      const type = ['day', 'month', 'year'][i % 3];
      const r = run(p, type, date);
      const tag = `${isoDate(p.birth)} ${type} ${isoDate(date)}`;
      const want = type === 'day' ? verdictOfDay(date, { bazi: p.bazi, natal: p.natal, tz: TZ })
        : type === 'month' ? verdictOfMonth(jieMonthOf(date), { bazi: p.bazi, ziwei: z })
          : verdictOfYear(liChunYear(date), { bazi: p.bazi, ziwei: z });
      assert.deepEqual([r.verdict.level, r.verdict.sure, r.verdict.score], [want.level, want.sure, want.score], tag);
      const [o] = r.rows;
      assert.equal(o.topic, 'overall');
      assert.ok(o.badge.startsWith(want.level) && o.conclusion.startsWith(`${whyOf(want)}。`), `${tag}：${o.badge} ${o.conclusion}`);
      // 主要看的那一家：方向和依據同一份。八字、占星的一天寫得出加減了哪幾條，每一條都在依據裡
      for (const s of r.verdict.sides.filter((x) => x.role === 'main')) {
        const v = o.views.find((x) => x.name === s.system);
        // 占星那一天一個角度都沒有碰到：沒有依據可列，答案照樣寫「占星沒有明顯的好壞」
        if (!v) { assert.deepEqual([s.system, s.dir, s.items.length], ['占星', 'flat', 0], tag); continue; }
        assert.equal(v.direction, { neutral: 'info' }[toneOf(s)] || toneOf(s), `${tag} ${s.system}`);
        const counted = s.items.filter((x) => x.v && x.k !== '天干' && x.k !== '地支');
        const listed = v.evidence.filter((e) => e.dir !== 'info' && e.rule !== '干支喜忌');
        if (s.system === '八字' && type !== 'day') assert.deepEqual(listed.map((e) => e.rule).sort(), counted.map((x) => x.k).sort(), `${tag} 八字加減的每一條都列`);
        if (s.system === '占星') assert.equal(listed.length, counted.length, `${tag} 占星加減的每一條都列`);
      }
      const w = r.warnings.find((x) => x.topic === 'overall');
      const mainCare = r.verdict.sides.some((s) => s.role === 'main' && (s.dir === 'bad' || s.mixed));
      assert.equal(!!w, mainCare, tag);
      if (w) assert.equal(w.text, o.conclusion);
      warned += w ? 1 : 0;
      seen.add(want.level);
    }
  }
  assert.deepEqual([...seen].sort(), ['偏守', '偏順', '守', '平', '順'].sort(), '五個等級都遇得到');
  assert.ok(warned > 40, `只有 ${warned} 段列出整體要注意`);
});

test('一個月、一年的紫微看的是和八字同一個干支的農曆月、農曆年：每個節氣月都對得上，包括閏月、2033 年底的假閏月，和立春到正月初一之間', () => {
  const chart = (on) => buildZiwei(ME.input, { gender: '男', flows: { from: on, to: on } }).flows.months[0];
  // 2025 閏六月、2028 閏五月、2033 閏十一月（2034 年一月只有中氣、二月有兩個），一般年份抽兩年
  for (const y of [2025, 2026, 2028, 2033, 2034]) {
    for (let m = 1; m <= 12; m += 1) {
      for (const d of [1, 20]) {
        const jie = jieMonthOf(at(y, m, d));
        const month = chart(ziweiDay('month', at(y, m, d)));
        assert.equal(month.stemBranch, jie.ganzhi, `${y}/${m}/${d}`);
        assert.equal(month.yearly.stemBranch, yearGanZhi(liChunYear(addDays(jie.start, 1))), `${y}/${m}/${d} 的年`);
      }
    }
    for (const date of [at(y, 1, 15), at(y, 2, 3), at(y, 2, 5), at(y, 12, 31)]) assert.equal(chart(ziweiDay('year', date)).yearly.stemBranch, yearGanZhi(liChunYear(date)), isoDate(date));
  }
  assert.deepEqual(ziweiDay('day', at(2026, 12, 6)), at(2026, 12, 6), '一天就是當天');
});

test('真實的盤：看法相反的主題一定是觀點不同，不會被合成「都說」或單一方向', () => {
  for (const [type, date] of [['day', at(2026, 12, 6)], ['month', at(2026, 12, 6)], ['year', at(2026, 12, 6)], ['day', at(2026, 3, 10)], ['month', at(2025, 7, 30)]]) {
    const r = run(ME, type, date);
    for (const x of r.rows.filter((y) => y.cls !== 'answer')) {
      const dirs = x.views.map((v) => v.direction);
      const both = dirs.includes('mixed') || (dirs.includes('good') && dirs.includes('bad'));
      if (both && x.cls !== 'insufficient') {
        assert.equal(x.cls, 'differ', `${type} ${isoDate(date)} ${x.label}`);
        assert.equal(x.direction, null);
        assert.doesNotMatch(x.conclusion, /都說|都提醒/);
        // 兩邊的做法都給；主要看的說法一致時，那一邊排前面、標明主要
        const [first, second] = !x.lead || !x.lead.dir ? ['順的那一邊：', '要小心的那一邊：']
          : x.lead.dir === 'good' ? ['順的那一邊（主要）：', '要小心的那一邊（參考）：'] : ['要小心的那一邊（主要）：', '順的那一邊（參考）：'];
        assert.ok(x.advice.length === 2 && x.advice[0].startsWith(first) && x.advice[1].startsWith(second), x.advice.join('／'));
      }
      // 好壞都有的觀點，摘要兩面都要寫到（不能只寫第一條）
      for (const v of x.views.filter((y) => y.direction === 'mixed' && !y.evidence.some((e) => e.dir === 'mixed'))) {
        const good = v.evidence.find((e) => e.dir === 'good');
        const bad = v.evidence.find((e) => e.dir === 'bad');
        assert.ok(v.finding.includes(good.detail) && v.finding.includes(bad.detail), `${v.name}・${x.label}：${v.finding}`);
      }
    }
  }
});

test('真實的盤：結論點名的每一家都查得到（V2 6H 可追溯）——說順的、提醒的那一列真的有同方向的依據，沒訊號的真的能看又沒有方向；注意清單也是', () => {
  const SYS = /八字|紫微|占星|生命靈數|瑪雅曆/g;
  const seen = new Set();
  let named = 0;
  const people = [ME, person({ gender: '女', birth: at(1962, 11, 20) }), person({ time: null, birth: at(1988, 3, 3) }), person({ gender: '女', birth: at(2020, 5, 5) })];
  for (const p of people) for (const [type, date] of [['day', at(2026, 12, 6)], ['month', at(2026, 12, 6)], ['year', at(2026, 12, 6)], ['year', at(2028, 6, 1)]]) {
    const r = run(p, type, date);
    for (const x of r.rows) {
      const tag = `${type} ${x.label}：${x.conclusion}`;
      seen.add(x.cls);
      const able = x.able.map((id) => sys(r, id).name);
      const dirOfView = (name) => x.views.filter((v) => v.name === name && v.direction !== 'info').map((v) => v.direction);
      // 一段一段看：這一段點名的系統，和這一段講的方向（說順、提醒、好壞都有、沒有訊號）對得上
      for (const part of x.conclusion.split(/[，。；]/)) {
        for (const name of part.match(SYS) || []) {
          named += 1;
          assert.ok(able.includes(name) || x.views.some((v) => v.name === name), `${tag}\n${name}不在這一列`);
          const dirs = dirOfView(name);
          if (/沒有特別的訊號|沒有明顯的好壞/.test(part)) assert.deepEqual(dirs, [], `${tag}\n${name}明明有看法`);
          else if (/好壞都有|好壞參半/.test(part)) assert.deepEqual(dirs, ['mixed'], tag);
          // 整體狀態的答案：「八字看要守」「占星、生命靈數都看順」
          else if (/看順$/.test(part)) assert.deepEqual(dirs, ['good'], tag);
          else if (/看要守$/.test(part)) assert.deepEqual(dirs, ['bad'], tag);
          else if (/都?說/.test(part) && !/當參考|主要看/.test(part)) assert.deepEqual(dirs, ['good'], tag);
          else if (/提醒/.test(part)) assert.deepEqual(dirs, ['bad'], tag);
          else if (/的看法/.test(part) && !/系統只有/.test(part)) assert.equal(dirs.length, 1, tag);
        }
      }
      // 有方向的看法都要有依據：規則代號、哪一派、寫得出這件事本身
      for (const v of x.views.filter((y) => y.direction !== 'info')) {
        assert.ok(v.evidence.some((e) => e.ruleId && e.detail && Object.hasOwn(SCHOOLS, e.school) && (e.dir === v.direction || v.direction === 'mixed')), `${tag}\n${v.name}沒有同方向的依據`);
      }
    }
    for (const w of r.warnings) {
      const x = row(r, w.topic);
      for (const name of w.systems) assert.ok(x.views.some((v) => v.name === name && ['bad', 'mixed'].includes(v.direction)), `${x.label}：${name}`);
      for (const name of w.text.match(SYS) || []) assert.ok(x.able.some((id) => sys(r, id).name === name) || x.views.some((v) => v.name === name), `${x.label}：${w.text}`);
    }
  }
  assert.deepEqual([...seen].sort(), ['agree', 'answer', 'differ', 'insufficient', 'none', 'partial']);
  assert.ok(named > 300, `只核對到 ${named} 個系統名`);
});

test('真實的盤：大環境不算票——拿掉天象、農民曆，每一列的分類都不變', () => {
  for (const [type, date] of [['day', at(2026, 12, 6)], ['day', at(2026, 3, 10)], ['day', at(2026, 3, 7)], ['year', at(2026, 3, 10)]]) {
    const r = run(ME, type, date);
    assert.ok(r.env.length, `${type} ${isoDate(date)} 要有大環境的資料才測得到`);
    const without = compareSystems(r.systems.filter((s) => s.personal));
    // 第一列是整體狀態的答案（只看主要的兩家，見下面「整體狀態就是 App 的答案」），其他 8 列照分類
    assert.deepEqual(without.slice(1).map((x) => x.cls), r.rows.slice(1).map((x) => x.cls), `${type} ${isoDate(date)}`);
    assert.ok(r.verdict.sides.every((s) => !['天象', '農民曆'].includes(s.system)));
    assert.ok(r.env.every((v) => !v.personal));
  }
});

test('大環境：水星逆行的那一天交通、事業列要小心，一整年只列出來；農民曆諸事不宜的日子整體列要小心', () => {
  const retro = run(ME, 'day', at(2026, 3, 10)).env.filter((v) => v.system === 'sky');
  assert.deepEqual(retro.map((v) => [v.topic, v.direction]), [['career', 'bad'], ['travel', 'bad']]);
  assert.match(retro[0].finding, /^水星逆行 2\/26～3\/21：/);
  const year = run(ME, 'year', at(2026, 3, 10)).env.filter((v) => v.system === 'sky');
  assert.ok(year.every((v) => v.direction === 'info'), '一整年裡的逆行只是其中幾段');
  assert.ok(year.some((v) => /月食/.test(v.finding)), '2026/3/3 全月食');
  const bad = run(ME, 'day', at(2026, 3, 7)).env.find((v) => v.system === 'almanac' && v.topic === 'overall');
  assert.equal(bad.direction, 'bad');
  assert.ok(bad.evidence.some((e) => e.rule === '諸事不宜'));
  // 宜出行的日子：交通列在大環境（順），一樣不算票
  const yi = run(ME, 'day', at(2026, 12, 6));
  assert.deepEqual(yi.env.filter((v) => v.topic === 'travel').map((v) => [v.name, v.direction]), [['農民曆', 'good']]);
  assert.equal(row(yi, 'travel').cls, 'none');
});

test('沒有出生時間：紫微不能算、占星少了月亮，家庭與健康資料不足並提示補出生時間；八字、占星標成沒有時辰', () => {
  const p = person({ time: null, gender: '女' });
  const r = run(p, 'day', at(2026, 12, 6));
  const zw = sys(r, 'ziwei');
  assert.equal(zw.available, false);
  assert.match(zw.reason, /出生時間/);
  assert.equal(sys(r, 'bazi').data, 'no-hour');
  assert.equal(sys(r, 'transit').data, 'no-hour');
  for (const topic of ['family', 'health']) {
    assert.equal(row(r, topic).cls, 'insufficient', topic);
    assert.equal(row(r, topic).conclusion, `這段期間沒有系統能判斷${row(r, topic).label}的好壞。`);
  }
  assert.deepEqual(row(r, 'family').advice, ['補上出生時間，可以多看紫微、占星的月亮。']);
  assert.deepEqual(row(r, 'health').advice, ['補上出生時間，可以多看紫微。']);
  assert.ok(!r.rows.flatMap((x) => x.views).some((v) => v.system === 'ziwei'));
});

test('沒有填性別：紫微不能算並提示補性別；排不出來時講原因；推測的時辰標成推測', () => {
  const noGender = run(person({ gender: '' }), 'month', at(2026, 12, 6));
  assert.match(sys(noGender, 'ziwei').reason, /性別/);
  assert.ok(row(noGender, 'health').advice.includes('補上性別，可以多看紫微。'));
  const failed = analyzePeriod({ type: 'day', date: at(2026, 12, 6), birth: BIRTH, gender: '男', hasTime: true, bazi: ME.bazi, ziwei: null, natal: ME.natal, tz: TZ });
  assert.match(sys(failed, 'ziwei').reason, /請到「我的」確認生日和出生時間/);
  const withError = analyzePeriod({ type: 'day', date: at(2026, 12, 6), birth: BIRTH, gender: '男', hasTime: true, bazi: ME.bazi, ziwei: null, ziweiError: '紫微命盤需要出生時間（命宮看時辰）。', natal: ME.natal, tz: TZ });
  assert.equal(sys(withError, 'ziwei').reason, '紫微命盤需要出生時間（命宮看時辰）。');
  const guess = run(person({ timeGuess: true }), 'day', at(2026, 12, 6));
  assert.deepEqual(['bazi', 'ziwei', 'transit'].map((id) => sys(guess, id).data), ['guessed-hour', 'guessed-hour', 'guessed-hour']);
  assert.equal(sys(guess, 'numerology').data, 'full', '生命靈數用不到時辰');
  // 八字、本命盤都排不出來時，照樣列出來並說原因
  const empty = analyzePeriod({ type: 'day', date: at(2026, 12, 6), birth: BIRTH, gender: '男', hasTime: false, bazi: null, ziwei: null, natal: null, tz: TZ });
  assert.match(sys(empty, 'bazi').reason, /八字排不出來/);
  assert.match(sys(empty, 'transit').reason, /本命盤算不出來/);
  assert.deepEqual([row(empty, 'overall').badge, row(empty, 'overall').conclusion], ['平', '主要看的系統都算不出來。參考：生命靈數、瑪雅曆都沒有明顯的好壞。'], '生命靈數、瑪雅曆照樣列，不留空的開頭');
});

test('一個月：生命靈數、瑪雅曆沒有逐月的看法（不能算），占星只看木星到冥王星', () => {
  const r = run(ME, 'month', at(2026, 12, 6));
  assert.match(sys(r, 'numerology').reason, /沒有逐月的看法/);
  assert.match(sys(r, 'maya').reason, /沒有對應國曆月份的看法/);
  const rules = sys(r, 'transit').views.flatMap((v) => v.evidence.map((e) => e.rule));
  assert.ok(rules.length > 0);
  assert.ok(rules.every((t) => /^行運(木星|土星|天王星|海王星|冥王星) /.test(t)), rules.join('、'));
  // 一天就看得到快行星
  const day = sys(run(ME, 'day', at(2026, 12, 6)), 'transit').views.flatMap((v) => v.evidence.map((e) => e.rule));
  assert.ok(day.every((t) => /^行運|^一天的行運$/.test(t)));
});

test('八字：一年犯太歲、天剋地沖時整體也算進去，每一條加減都列在依據裡；交大運的那一年列在人生變動；正官月但干支是壓力時講出原因', () => {
  const y = sys(run(ME, 'year', at(2026, 12, 6)), 'bazi');
  const ov = y.views.find((v) => v.topic === 'overall');
  // 天干、地支都是喜用（+2），天剋地沖日柱 -1.5、值太歲 -1、刑太歲 -0.5：加減後 -1，要守（人生時間軸 2026 年同一個算法）
  assert.equal(ov.direction, 'bad');
  assert.equal(ov.finding, '丙午年：順的有天干屬火（喜用）、地支屬火（喜用）；要小心的有天剋地沖（日支）、值太歲、刑太歲。加減後看要守。');
  assert.deepEqual(ov.evidence.map((e) => [e.rule, e.dir]).slice(0, 3), [['干支喜忌', 'good'], ['天剋地沖（日支）', 'bad'], ['值太歲', 'bad']]);
  assert.equal(y.views.find((v) => v.topic === 'change').direction, 'bad');
  assert.equal(y.views.find((v) => v.topic === 'money').finding, '丙午是你的「偏財」年，干支對你是助力：偏財、投資、獎金的機會比較多，但來得快去得也快。');
  // 大運丁亥 2018～2027，2028 年起換戊子
  const dy = sys(run(ME, 'year', at(2028, 6, 1)), 'bazi').views.find((v) => v.topic === 'change');
  assert.ok(dy.evidence.some((e) => e.rule === '交大運' && /戊子/.test(e.detail)));
  assert.ok(!sys(run(ME, 'year', at(2027, 6, 1)), 'bazi').views.some((v) => v.evidence.some((e) => e.rule === '交大運')));
  // 流月：沖太歲這類只在一年算整體；流月只照預警的計分
  const m = sys(run(ME, 'month', at(2026, 12, 6)), 'bazi');
  const career = m.views.find((v) => v.topic === 'career');
  assert.equal(career.direction, 'bad');
  assert.equal(career.finding, '己亥是你的「正官」月：地位、名聲與責任這方面，干支對你是壓力。');
});

test('紫微：看閏月上半月的某一天附上《全書》的算法，看一個月用不到（月建那個月不會落在閏月裡）；拿到沒排到這一天的盤就明講，不默默算錯月份', () => {
  // 2025 年閏六月，7/30 是閏六月初六（上半月）
  const leapIn = (type) => sys(run(ME, type, at(2025, 7, 30)), 'ziwei').views.flatMap((v) => v.evidence).filter((e) => e.rule === '閏月兩派');
  const leap = leapIn('day');
  assert.equal(leap.length, 1);
  assert.match(leap[0].detail, /是閏月上半月，兩派算法不同：照《全書》整個閏月算下個月/);
  assert.equal(leap[0].dir, 'info', '兩派的差異只當依據，不算方向');
  assert.deepEqual([leapIn('month').length, sys(run(ME, 'month', at(2025, 7, 30)), 'ziwei').period.label], [0, '農曆六月（含閏六月上半）・癸未月（6/25～8/8）']);
  // 2026/11/4：化忌進這一天的命宮、化祿進本命命宮。流月流日卡寫「有收穫也容易卡關」，這裡兩面都算（好壞都有），不只算要小心
  const both = sys(run(ME, 'day', at(2026, 11, 4)), 'ziwei').views.find((v) => v.topic === 'overall');
  assert.equal(both.direction, 'mixed');
  assert.match(both.finding, /有收穫也容易卡關/);
  const chart = buildZiwei(ME.input, { gender: '男', flows: { from: at(2026, 12, 6), to: at(2026, 12, 6) } });
  assert.throws(() => analyzePeriod({ type: 'day', date: at(2026, 12, 7), birth: BIRTH, gender: '男', hasTime: true, bazi: ME.bazi, ziwei: { chart, yearRange: flowYearRange(at(2026, 12, 7)) }, natal: ME.natal, tz: TZ }), /沒有排到 2026-12-07/);
  assert.throws(() => run(ME, 'week', at(2026, 12, 6)), RangeError);
});

test('生命靈數流日數：8 算財運順、4 算要小心（照偏財運的表），瑪雅曆一天看五大神諭的位置', () => {
  const find = (n) => { for (let i = 0; i < 30; i += 1) { const d = addDays(at(2026, 1, 1), i); if (personalDayNumber(BIRTH, d) === n) return d; } return null; };
  const money = (d) => sys(run(ME, 'day', d), 'numerology').views.find((v) => v.topic === 'money').direction;
  assert.equal(money(find(8)), 'good');
  assert.equal(money(find(4)), 'bad');
  const maya = sys(run(ME, 'day', at(2026, 12, 6)), 'maya');
  assert.match(maya.views[0].finding, /^這一天/, '「今天」改成「這一天」：選的不一定是今天');
  const trad = sys(run(ME, 'year', at(2026, 12, 6), { mayaCount: 'traditional' }), 'maya');
  assert.match(trad.method, /傳統馬雅曆/);
});

test('文字檢查：不出現定論、恐嚇、機率的字眼，也沒有斷掉的句子（多個期間，大人、孩子、長輩都掃過一遍）', () => {
  const BANNED = /一定|必有|必定|必然|注定|血光|車禍|車關|開刀|橫死|喪命|機率|%|剋夫|剋妻|命硬|守寡|短命|早死|保證|絕對會|普通/;
  // 例外：明講「不是機率」的免責句（規格書要求每筆觀點都附）、「不一定」（保留的說法，和打包票相反）
  // 「普通」擋的是把看法相反的合成一句「普通」；「把握普通」講的是兩家說得一不一樣（levels.js 的 SURE_TEXT）
  const ALLOWED = ['不換算機率', '不是事件發生的機率', '不一定', '把握普通'];
  const texts = [...LIMITS, ...Object.values(SYSTEM_LIMITS).flat(), ...Object.values(GOOD_SAY), ...Object.values(BAD_SAY), ...Object.values(GOOD_DO), ...Object.values(BAD_DO), PARTIAL_NOTE, NONE_DO, FEW_NOTE, ...RULES_TEXT, ...Object.values(PERIOD_NOTE)];
  // 學齡前、孩子、長輩的列名、卡片標題、結論與做法（第十七輪；學齡前 2027-01-02）
  for (const life of ['tot', 'young', 'old']) {
    const w = crossWords(life);
    texts.push(...groupTitles(life), ...TOPICS.map((t) => topicLabel(t.id, life)), ...[w.goodSay, w.badSay, w.goodDo, w.badDo].flatMap((o) => Object.values(o)));
  }
  // 十神方向被干支翻過來時換的那幾句（第十八輪）：不一定每個期間都碰得到，整張表都掃
  texts.push(...Object.values(SHISHEN_FLIP).flatMap((o) => Object.values(o).flatMap((x) => Object.values(x))));
  // 虛構：十個月大的寶寶、六歲的孩子、八十一歲的長輩（和檔尾「照年紀換講法」用的是同一組生日）
  const people = [ME, person({ birth: at(1985, 2, 3), time: { h: 23, mi: 30 }, gender: '女' }), person({ time: null, gender: '女', birth: at(2001, 12, 31) }),
    person({ birth: at(2026, 2, 10), time: { h: 10, mi: 0 }, gender: '女' }),
    person({ birth: at(2020, 5, 5), time: { h: 10, mi: 0 }, gender: '男' }), person({ birth: at(1945, 2, 2), time: { h: 7, mi: 0 }, gender: '女' })];
  for (const p of people) {
    for (const [type, start, step, n] of [['day', at(2026, 11, 20), 3, 8], ['month', at(2026, 1, 15), 45, 5], ['year', at(2024, 6, 1), 400, 3]]) {
      for (let i = 0; i < n; i += 1) {
        const r = run(p, type, addDays(start, i * step));
        texts.push(r.label, ...r.systems.flatMap((s) => [s.reason, s.period ? s.period.label : '']));
        for (const x of r.rows) {
          texts.push(x.label, x.conclusion, x.badge, ...x.advice);
          for (const v of [...x.views, ...x.env]) texts.push(v.finding, ...v.advice, ...v.evidence.flatMap((e) => [e.rule, e.source, e.detail]));
        }
        texts.push(...r.warnings.flatMap((w) => [w.label, w.text]));
        // 第二層「各系統的流派、出處與限制」（V2 第 2 輪）
        for (const b of basisOf(r)) texts.push(b.reason, ...b.schools, ...b.cites, b.dates, ...b.limits);
      }
    }
  }
  for (const t of texts.filter(Boolean)) {
    assert.doesNotMatch(ALLOWED.reduce((x, ok) => x.split(ok).join(''), t), BANNED, t);
    assert.doesNotMatch(t, /undefined|null|NaN|\[object/, t);
    assert.doesNotMatch(t, /：[。；，、：]|（）|。。|，，|^[，。]/, `斷掉的句子：${t}`);
  }
  assert.equal(TOPICS.length, 9);
});

test('9 個主題分三張卡（12/8 拆大卡）：每個主題剛好分到一張、順序和原本一樣，以後多一個主題沒分組會在這裡紅', () => {
  // 少分一個主題，那一列就從畫面上消失；分兩次會出現兩列
  assert.deepEqual(TOPIC_GROUPS.flatMap((g) => g.ids), TOPICS.map((t) => t.id));
  assert.deepEqual(groupTitles(), ['整體・事業・財運', '感情・家庭・健康', '交通・學業・人生變動']);
  assert.deepEqual(groupTitles('work'), groupTitles());
});

// ── 照年紀換講法（第十七輪，2026-12-18）：判斷不變，只換看得到的字 ───────────────────────────
// 改之前看六歲的小寶（虛構）：列名寫「事業」「財運」「感情」，做法寫「適合約會、表白、談重要的事」「適合談加薪、接新案」，
// 八字寫「這一年感情的事件比較多（交往、結婚，或是感情的考驗）」；看八十一歲的阿嬤（虛構）做法寫「適合提案、爭取升遷」。
const KID = person({ birth: at(2020, 5, 5), time: { h: 10, mi: 0 }, gender: '男' }); // 小寶，2026 年滿 6（上小學）
const SPROUT = person({ birth: at(2026, 2, 10), time: { h: 10, mi: 0 }, gender: '女' }); // 小芽，十個月大（學齡前）
const TEEN = person({ birth: at(2011, 9, 9), time: { h: 8, mi: 0 }, gender: '女' }); // 小安，2029 年滿 18
const GRANNY = person({ birth: at(1945, 2, 2), time: { h: 7, mi: 0 }, gender: '女' }); // 阿嬤
const SIXTY = person({ birth: at(1966, 6, 6), time: { h: 9, mi: 0 }, gender: '男' }); // 2026 年滿 60
/** 同一個盤當成大人看：只把出生年換成 1990（八字、紫微、占星用的盤都不變；生命靈數流日數只看月日） */
const asAdult = (p) => ({ ...p, birth: { ...p.birth, y: 1990 } });
/** 一天（隔 11 天）、一個月（隔 47 天）、一年各掃幾次 */
const SPANS = [['day', at(2026, 12, 1), 11, 8], ['month', at(2026, 1, 20), 47, 8], ['year', at(2024, 6, 1), 365, 5]];
const sweep = (p, fn) => SPANS.forEach(([type, start, step, n]) => { for (let i = 0; i < n; i += 1) fn(run(p, type, addDays(start, i * step))); });
/** 畫面上看得到的字：列名、結論、做法、各系統的看法和依據、要注意的那幾條 */
function visible(r) {
  const out = [r.label, ...r.systems.flatMap((s) => [s.reason, s.period ? s.period.label : ''])];
  for (const x of r.rows) {
    out.push(x.label, x.conclusion, x.badge, ...x.advice);
    for (const v of [...x.views, ...x.env]) out.push(v.finding, ...v.advice, ...v.evidence.flatMap((e) => [e.rule, e.detail]));
  }
  return [...out, ...r.warnings.map((w) => `${w.label}：${w.text}`)].filter(Boolean);
}
// 孩子的事不出現這些（人生時間軸測試的 KID_BAD，加上交叉分析的列名和做法用過的字）；長輩不講上班的事、不講約會表白
const KID_ADULT = /工作|加薪|升遷|投資|伴侶|另一半|作保|合夥|合約|買房|簽約|開車|騎車|異性緣|第三者|桃花|換跑道|創業|面試|提案|看房|結婚|職位|主管|上司|同事|接案|業務|約會|表白|出差|轉職|事業|婚|收入|進修|貸款|交易|開市|嫁娶|姻緣|財運|感情|戀愛|曖昧|妻星|夫星|老闆|客戶/;
const OLD_ADULT = /工作|事業|升遷|加薪|換工作|約會|表白|轉職|主管|同事|接新案|接案|面試|提案|業務|職位|上司|換跑道|創業|出差|職場/;
const evOf = (r, id, topic) => { const v = sys(r, id).views.find((x) => x.topic === topic); return v ? v.evidence : []; };

test('照年紀換講法：列名照選的那一天的年紀——孩子講學校生活、零用錢、心情與人緣，學齡前講學新東西、東西與花費，長輩講手上的事、學習；大人一字不差', () => {
  const labels = (r) => r.rows.map((x) => x.label);
  const me = run(ME, 'day', at(2026, 12, 6));
  assert.equal(me.life, 'work');
  assert.deepEqual(labels(me), TOPICS.map((t) => t.label));
  assert.deepEqual(crossWords('work'), { goodSay: GOOD_SAY, badSay: BAD_SAY, goodDo: GOOD_DO, badDo: BAD_DO });
  assert.deepEqual(crossWords(), crossWords('work'));
  const kid = run(KID, 'year', at(2026, 12, 24));
  assert.equal(kid.life, 'young');
  assert.deepEqual(labels(kid), ['整體狀態', '學校生活', '零用錢', '心情與人緣', '家庭', '健康', '交通', '學業', '人生變動']);
  const sprout = run(SPROUT, 'year', at(2026, 12, 24));
  assert.equal(sprout.life, 'tot');
  assert.deepEqual(labels(sprout), TOPICS.map((t) => topicLabel(t.id, 'tot')));
  for (const t of labels(sprout)) assert.equal(totBad(t), null, t);
  const granny = run(GRANNY, 'year', at(2026, 12, 24));
  assert.equal(granny.life, 'old');
  assert.deepEqual(labels(granny), ['整體狀態', '手上的事', '財運', '感情', '家庭', '健康', '交通', '學習', '人生變動']);
  // 要注意的那幾條、三張卡的標題用同一個名字
  const warned = [sprout, kid, granny].flatMap((r) => r.warnings.map((w) => [w.label, r.rows.find((x) => x.topic === w.topic).label]));
  assert.ok(warned.length > 0);
  for (const [a, b] of warned) assert.equal(a, b);
  assert.deepEqual(groupTitles('young'), ['整體・學校生活・零用錢', '心情與人緣・家庭・健康', '交通・學業・人生變動']);
  assert.deepEqual(groupTitles('old'), ['整體・手上的事・財運', '感情・家庭・健康', '交通・學習・人生變動']);
  assert.equal(topicLabel('career', 'young'), '學校生活');
  assert.equal(topicLabel('health', 'old'), '健康');
  // 邊界：用選的那一天是哪一年算（和人生時間軸一樣），不是今天幾歲
  assert.equal(run(KID, 'day', at(2025, 12, 31)).life, 'tot');
  assert.equal(run(KID, 'day', at(2026, 1, 1)).life, 'young');
  assert.equal(run(TEEN, 'day', at(2028, 12, 31)).life, 'young');
  assert.equal(run(TEEN, 'day', at(2029, 1, 1)).life, 'work');
  assert.equal(run(SIXTY, 'day', at(2025, 12, 31)).life, 'work');
  assert.equal(run(SIXTY, 'day', at(2026, 1, 1)).life, 'old');
});

test('照年紀換講法：分類和方向不變——同一組看法，孩子、長輩、大人每一列的分類、方向、要注意的順序都一樣，只有字不同', () => {
  const all = TOPICS.map((t) => t.id);
  const systems = [
    fake('a', { views: [['overall', 'good'], ['career', 'bad'], ['money', 'good'], ['love', 'good'], ['study', 'bad']], covers: all }),
    fake('b', { views: [['overall', 'good'], ['career', 'good'], ['family', 'bad'], ['study', 'bad']], covers: all }),
    fake('c', { views: [['money', 'mixed'], ['travel', 'bad'], ['change', 'good']], covers: all }),
  ];
  const shape = (rows) => rows.map((x) => [x.topic, x.cls, x.direction, x.badge]);
  const warnShape = (ws) => ws.map((w) => [w.topic, w.level, w.cls, w.systems]);
  const work = compareSystems(systems);
  assert.deepEqual(new Set(work.map((x) => x.cls)), new Set(['agree', 'differ', 'partial', 'none']));
  for (const life of ['tot', 'young', 'old']) {
    const rows = compareSystems(systems, life);
    assert.deepEqual(shape(rows), shape(work), life);
    assert.deepEqual(warnShape(buildWarnings(rows, life)), warnShape(buildWarnings(work)), life);
    assert.notDeepEqual(rows.map((x) => x.advice), work.map((x) => x.advice), `${life} 的做法有換`);
  }
  const kidCareer = compareSystems(systems, 'young').find((x) => x.topic === 'career');
  assert.match(kidCareer.conclusion, /學校的事比較順/);
  assert.deepEqual(kidCareer.advice, [`順的那一邊：${crossWords('young').goodDo.career}`, `要小心的那一邊：${crossWords('young').badDo.career}`]);
});

test('照年紀換講法：判斷不變——小寶的盤當成大人看，八字、紫微、占星每個主題的依據和方向都一樣；孩子只少配偶星、紫微夫妻宮、流日數的偏財運', () => {
  const ev = (v) => (v ? v.evidence.map((e) => `${e.rule}／${e.dir}`) : []);
  const gone = new Set();
  const lives = new Set();
  let same = 0;
  for (const [type, start, step, n] of SPANS) {
    for (let i = 0; i < n; i += 1) {
      const d = addDays(start, i * step);
      const kid = run(KID, type, d);
      const adult = run(asAdult(KID), type, d);
      // 2024、2025 年小寶還沒滿 6 歲：學齡前的講法，判斷一樣要和大人相同
      assert.deepEqual([kid.life, adult.life], [d.y < 2026 ? 'tot' : 'young', 'work']);
      lives.add(kid.life);
      for (const id of ['bazi', 'ziwei', 'transit']) {
        const kv = sys(kid, id).views;
        const av = sys(adult, id).views;
        // 孩子不會多出大人沒有的主題
        for (const k of kv) assert.ok(av.some((a) => a.topic === k.topic), `${kid.label} ${id} 多了 ${k.topic}`);
        for (const a of av) {
          const k = kv.find((v) => v.topic === a.topic);
          if (a.topic !== 'love') {
            assert.deepEqual([k && k.direction, ev(k)], [a.direction, ev(a)], `${kid.label} ${id} ${a.topic}`);
            same += 1;
            continue;
          }
          // 心情與人緣：孩子少掉的依據只能是配偶星、紫微夫妻宮（四化落在夫妻宮、這段時間的命宮走到夫妻宮）
          const rest = ev(a);
          for (const e of ev(k)) {
            const j = rest.indexOf(e);
            assert.ok(j >= 0, `${kid.label} ${id} 孩子多了 ${e}`);
            rest.splice(j, 1);
          }
          for (const e of rest) {
            assert.match(e, /^配偶星|在夫妻宮／|^命宮走到哪一宮／/, `${kid.label} ${id} 少了 ${e}`);
            gone.add(e.split('／')[0]);
          }
        }
      }
      // 生命靈數：流日數的偏財運那一票孩子不列，整體那一票不變
      const kn = sys(kid, 'numerology');
      const an = sys(adult, 'numerology');
      if (type === 'day') {
        assert.deepEqual([kn.covers, an.covers], [['overall'], ['overall', 'money']]);
        assert.deepEqual(kn.views.map((v) => [v.topic, v.direction]), an.views.filter((v) => v.topic === 'overall').map((v) => [v.topic, v.direction]));
      } else {
        assert.deepEqual(kn.views.map((v) => [v.topic, v.direction]), an.views.map((v) => [v.topic, v.direction]));
      }
    }
  }
  assert.ok(same > 100, `比對了 ${same} 個主題`);
  assert.deepEqual([...lives].sort(), ['tot', 'young'], '學齡前、上學的孩子都掃到');
  assert.ok([...gone].some((r) => r.startsWith('配偶星')), '有掃到配偶星被拿掉的例子');
  assert.ok([...gone].some((r) => r !== '配偶星（傳統說法）'), '有掃到紫微夫妻宮被拿掉的例子');
});

test('照年紀換講法：看孩子時看得到的字不講工作、投資、感情、開車，學齡前也不講功課、考試、同學（三個孩子，一天、一個月、一年各掃幾次）', () => {
  const n = { tot: 0, young: 0 };
  for (const p of [SPROUT, KID, TEEN]) {
    sweep(p, (r) => {
      assert.ok(r.life === 'tot' || (r.life === 'young' && p !== SPROUT), `${p.birth.y} 年生 ${r.label}：${r.life}`);
      for (const t of visible(r)) {
        n[r.life] += 1;
        assert.doesNotMatch(t, KID_ADULT, `${r.label}：${t}`);
        if (r.life === 'tot') assert.equal(totBad(t), null, `${r.label}：${t}`);
      }
    });
  }
  assert.ok(n.tot > 1000 && n.young > 1000, `學齡前掃了 ${n.tot} 段字、上學的孩子 ${n.young} 段`);
});

test('照年紀換講法：看長輩時不講升遷、加薪、換工作、約會表白（八十一歲的阿嬤、剛滿六十的人）', () => {
  let n = 0;
  for (const p of [GRANNY, SIXTY]) {
    sweep(p, (r) => {
      // 1966 年生的人 2024、2025 年還是大人的講法
      if (r.life !== 'old') return;
      for (const t of visible(r)) {
        n += 1;
        assert.doesNotMatch(t, OLD_ADULT, `${r.label}：${t}`);
      }
    });
  }
  assert.ok(n > 1000, `掃了 ${n} 段字`);
});

test('照年紀換講法：十神講錢的那一句、配偶星、紅鸞、水星逆行、農民曆、流日數的孩子版與長輩版', () => {
  // 1. 零用錢、財運那一列的流月流日：孩子、長輩的十神重心不講錢（偏財是「人緣、新鮮事」），用講錢的那一句；大人照舊用重心
  for (const [p, table, life] of [[SPROUT, SHISHEN_YEAR_TOT, 'tot'], [KID, SHISHEN_YEAR_YOUNG, 'young'], [GRANNY, SHISHEN_YEAR_OLD, 'old'], [ME, SHISHEN_PLAIN, 'work']]) {
    let seen = 0;
    for (const [type, start, step, n] of SPANS.slice(0, 2)) {
      for (let i = 0; i < n * 2; i += 1) {
        const r = run(p, type, addDays(start, i * step));
        for (const e of evOf(r, 'bazi', 'money').filter((x) => x.source === '十神主題（綜合解讀）')) {
          const ss = e.rule.slice(0, 2);
          // 干支把方向翻過來時（第十八輪）：短句重心放前面、方向放後面；講錢的那一句換成跟著方向講的（沒換的照用）
          const flip = e.detail.match(/干支對你是(壓力|助力)/);
          const money = (flip && SHISHEN_FLIP[e.dir] && SHISHEN_FLIP[e.dir][ss] && SHISHEN_FLIP[e.dir][ss][life]) || table[ss].money;
          const want = life !== 'work' ? `：${money}` : flip ? `：${table[ss].core}這方面，${flip[0]}。` : `：${table[ss].core}。`;
          assert.ok(e.detail.endsWith(want), `${life} ${r.label}：${e.detail}`);
          seen += 1;
        }
      }
    }
    assert.ok(seen > 0, `${life} 有掃到財星的月或日`);
  }
  // 2. 配偶星：長輩講「和伴侶之間的事」，不講交往、結婚；孩子不列（上一個測試）
  let spouse = 0;
  sweep(GRANNY, (r) => {
    for (const e of evOf(r, 'bazi', 'love').filter((x) => x.rule === '配偶星（傳統說法）')) {
      assert.match(e.detail, /和伴侶之間的事比較多/, `${r.label}：${e.detail}`);
      assert.doesNotMatch(e.detail, /交往|結婚|感情的事/, `${r.label}：${e.detail}`);
      spouse += 1;
    }
  });
  assert.ok(spouse > 0, '有掃到阿嬤的配偶星');
  // 3. 紅鸞：2035 乙卯年，小寶屬鼠、紅鸞在卯；孩子講喜事、不講姻緣，大人照舊
  const hl = (p) => evOf(run(p, 'year', at(2035, 6, 1)), 'bazi', 'love').find((e) => e.rule === '紅鸞').detail;
  assert.equal(hl(KID), '乙卯年走到你的紅鸞（喜事的星）：家裡、身邊容易有喜事。');
  assert.equal(hl(asAdult(KID)), '乙卯年走到你的紅鸞（姻緣、喜事的星）：感情、喜事的機會比較多。');
  // 4. 水星逆行（大家都一樣，不算票）：孩子講作業和要帶的東西，不講合約
  const mercury = (p) => run(p, 'year', at(2026, 6, 1)).env.find((v) => v.system === 'sky' && v.topic === 'travel').evidence.find((e) => e.rule === '水星逆行').detail;
  assert.match(mercury(KID), /作業和要帶的東西多檢查/);
  assert.doesNotMatch(mercury(KID), /合約/);
  assert.match(mercury(ME), /溝通、合約、交通、3C 容易出包，重要文件多檢查/);
  // 5. 農民曆：孩子不把嫁娶、開市、交易放進心情與人緣、學校生活、零用錢
  const ADULT_ONLY = ['嫁娶', '納采', '訂盟', '開市', '赴任', '交易', '立券', '納財'];
  const days = [];
  for (let i = 0; days.length < 3 && i < 60; i += 1) {
    const d = addDays(at(2026, 12, 1), i);
    const a = almanac(d);
    if ([...a.yi, ...a.ji].some((w) => ADULT_ONLY.includes(w))) days.push(d);
  }
  assert.equal(days.length, 3);
  for (const d of days) {
    const topics = (p) => run(p, 'day', d).env.filter((v) => v.system === 'almanac').map((v) => v.topic);
    for (const t of topics(KID)) assert.ok(['overall', 'travel', 'family', 'study', 'health'].includes(t), `${isoDate(d)} 孩子的農民曆放進了 ${t}`);
    assert.ok(topics(ME).some((t) => ['love', 'career', 'money'].includes(t)), `${isoDate(d)} 大人照舊`);
  }
  // 6. 流日數 8：孩子講機會多的日子、不講錢，偏財運那一票不列；大人照舊
  let d8 = null;
  for (let i = 0; !d8 && i < 30; i += 1) if (personalDayNumber(KID.birth, addDays(at(2026, 12, 1), i)) === 8) d8 = addDays(at(2026, 12, 1), i);
  const kn = sys(run(KID, 'day', d8), 'numerology');
  assert.deepEqual(kn.views.map((v) => [v.topic, v.finding]), [['overall', `流日數 8：${dayNumberText(8, 'young')}。`]]);
  const an = sys(run(asAdult(KID), 'day', d8), 'numerology');
  assert.deepEqual(an.views.map((v) => [v.topic, v.finding]), [['overall', `流日數 8：${DAY_NUMBER_TEXT[8]}。`], ['money', `流日數 8：${DAY_NUMBER_TEXT[8]}。`]]);
});

// 突變驗證（第十七輪）抓到前面的測試漏掉的：上面的 run() 沒給回歸盤地點，一年的占星沒有回歸盤那幾票，回歸盤句子改回大人的也是綠燈；
// 交大運那句的年份也沒掃到。這裡用畫面預設的回歸盤地點（出生地），挑實際會出現的年份逐句對。
test('照年紀換講法：一年的回歸盤依據和交大運那句也照年紀講——依據、主題、方向和大人一樣，只換句子', () => {
  const pick = (r) => ['transit', 'bazi'].flatMap((id) => sys(r, id).views.flatMap((v) => v.evidence
    .filter((e) => e.source === '太陽回歸盤' || e.rule === '交大運')
    .map((e) => ({ topic: v.topic, rule: e.rule, dir: e.dir, detail: e.detail }))));
  const cases = [
    // 小寶（虛構）2026 年：回歸盤上升射手座、太陽第 6 宮、金星在第 7 宮
    [KID, at(2026, 12, 24), 'young', KID_ADULT, [
      '回歸盤上升射手座：這一年想往外走、學新東西，適合出遊、多看多學；答應別人的事別說太滿。',
      '回歸盤太陽在第 6 宮：這一年的重心在功課和健康：讀書的步調、作息、運動，適合調整生活習慣。',
      '回歸盤金星在第 7 宮（角宮）：這一年在朋友和合作上比較順、氣氛好，適合交朋友、和人合作。',
    ]],
    // 小寶 2030 年交大運（壬午，偏財）
    [KID, at(2030, 12, 24), 'young', KID_ADULT, ['交大運：這一年起換成 壬午（偏財）大運，接下來十年的重心是「人緣、新鮮事」，生活重心會轉換。']],
    // 阿嬤（虛構）2024 年交大運（己巳，正官），回歸盤金星、火星、水星在第 10 宮
    [GRANNY, at(2024, 12, 24), 'old', OLD_ADULT, [
      '交大運：這一年起換成 己巳（正官）大運，接下來十年的重心是「名聲與責任」，生活重心會轉換。',
      '回歸盤金星在第 10 宮（角宮）：這一年在生活重心上比較順、氣氛好，適合經營關係、多和親友聚聚。',
    ]],
  ];
  for (const [p, d, life, bad, want] of cases) {
    const srPlace = srPlaceFor(p.input, null);
    const mine = run(p, 'year', d, { srPlace });
    const adult = run(asAdult(p), 'year', d, { srPlace });
    assert.deepEqual([mine.life, adult.life], [life, 'work']);
    const a = pick(mine);
    const b = pick(adult);
    const tag = `${p.birth.y} 年生、${d.y} 年`;
    assert.deepEqual(a.map(({ topic, rule, dir }) => [topic, rule, dir]), b.map(({ topic, rule, dir }) => [topic, rule, dir]), tag);
    const texts = a.map((x) => x.detail);
    for (const w of want) assert.ok(texts.includes(w), `${tag} 少了「${w}」\n${texts.join('\n')}`);
    for (const t of texts) assert.doesNotMatch(t, bad, `${tag}：${t}`);
    // 換了講法的句子，大人版不會混在孩子、長輩的依據裡
    const adultOnly = b.map((x) => x.detail).filter((t) => !texts.includes(t));
    assert.ok(adultOnly.length >= want.length, `${tag} 只有 ${adultOnly.length} 句換了講法`);
  }
});

test('十神被干支喜忌翻過方向時，句子跟著方向講：壓力後面不接好話、助力後面不接壞話；方向、依據、主題不變（大人也一樣，第十八輪）', () => {
  // 2026-12-18 第十八輪重現（虛構）：王小明 2021 年「辛丑是你的「正印」年，干支對你是壓力：長輩或主管提拔，進修、考試順利，
  // 適合拿學位或證照。」；阿嬤 2023 年「癸卯是你的「劫財」年，干支對你是助力：開銷變多，容易被借錢……」；
  // 流日「戊寅是你的「七殺」日，干支對你是助力：壓力、挑戰與突破。」冒號前後方向相反
  const MOM = person({ birth: at(1962, 11, 20), time: { h: 9, mi: 0 }, gender: '女' }); // 媽媽
  const HAN = person({ birth: at(2009, 9, 9), time: { h: 8, mi: 0 }, gender: '女' }); // 小涵，2027 年滿 18
  const SHI = /^(比肩|劫財|食神|傷官|正財|偏財|正官|七殺|正印|偏印)[日月年]$/;
  const shi = (p, type, d) => {
    const r = analyzePeriod({ type, date: d, birth: p.birth, gender: p.gender, hasTime: true, timeGuess: false, bazi: p.bazi, ziwei: null, natal: null, tz: TZ });
    return sys(r, 'bazi').views.flatMap((v) => v.evidence.filter((e) => SHI.test(e.rule)).map((e) => ({ topic: v.topic, rule: e.rule, dir: e.dir, detail: e.detail })));
  };
  const one = (p, type, d) => {
    const list = shi(p, type, d);
    assert.equal(list.length, 1, JSON.stringify(list));
    return list[0];
  };
  const cases = [
    // [人, 期間, 日期, 主題, 方向, 句子]
    [ME, 'year', at(2021, 6, 1), 'study', 'bad', '辛丑是你的「正印」年，干支對你是壓力：進修、考試要多花力氣，能靠長輩、主管提拔的少一點；自己按部就班準備。'],
    [ME, 'year', at(2029, 6, 1), 'career', 'bad', '己酉是你的「正官」年，干支對你是壓力：責任和要求變多，升遷、名分不一定跟著來；規矩照走，別為了面子勉強自己。'],
    [TEEN, 'year', at(2030, 6, 1), 'money', 'bad', '庚戌是你的「正財」年，干支對你是壓力：收入要多花力氣才穩得住，開銷也跟著變多；先存再花，大筆支出先做好規劃。'],
    // 大人的劫財翻成助力：V2 A3 前用小安 2036 丙辰（次要喜用是火）；次要喜用改成木以後丙辰不再是助力，改看 2046 丙寅
    [TEEN, 'year', at(2046, 6, 1), 'money', 'good', '丙寅是你的「劫財」年，干支對你是助力：朋友、同事幫得上忙，合作比單打獨鬥有利；錢的往來還是講清楚。'],
    // 孩子
    [KID, 'year', at(2027, 6, 1), 'study', 'bad', '丁未是你的「正印」年，干支對你是壓力：讀書要多花力氣，不能只靠老師、長輩幫；每天複習一點，自己動手做。'],
    [SPROUT, 'year', at(2040, 6, 1), 'career', 'bad', '庚申是你的「正官」年，干支對你是壓力：規矩和要求變多，考試、比賽要多花力氣；按部就班，別為了面子勉強自己。'],
    [KID, 'year', at(2032, 6, 1), 'money', 'good', '壬子是你的「偏財」年，干支對你是助力：人緣好、活動多，零用錢比較有餘裕；想買的東西還是先想好再花。'],
    // 學齡前（2027-01-02）：沒有考試、零用錢；正財以前接「花費穩定」，和前面的「壓力」相反
    [KID, 'year', at(2025, 6, 1), 'career', 'bad', '乙巳是你的「正官」年，干支對你是壓力：規矩和要求變多，孩子容易悶；一次教一樣，多留時間玩。'],
    [KID, 'year', at(2022, 6, 1), 'money', 'good', '壬寅是你的「偏財」年，干支對你是助力：人緣好、活動多，收到的東西也多；玩具一次拿一兩樣就好。'],
    [SPROUT, 'year', at(2028, 6, 1), 'money', 'bad', '戊申是你的「正財」年，干支對你是壓力：孩子的花費比平常多，夠用就好；壓歲錢爸媽先幫忙存好。'],
    // V2 A3 前用小安 2026；小安的次要喜用從火改成木以後丙午不再是助力，改看身弱、喜木火的小涵（今年 17 歲）
    [HAN, 'year', at(2026, 6, 1), 'money', 'good', '丙午是你的「劫財」年，干支對你是助力：同學、朋友之間互相幫忙，借東西、零用錢的往來都順；借出去的還是先講清楚。'],
    // 長輩
    [GRANNY, 'year', at(2027, 6, 1), 'money', 'bad', '丁未是你的「正財」年，干支對你是壓力：錢守得辛苦一點，開銷和人情往來變多；照計畫花用，大筆支出先和家人商量。'],
    [GRANNY, 'year', at(2023, 6, 1), 'money', 'good', '癸卯是你的「劫財」年，干支對你是助力：親友之間互相幫忙，人情往來順；大筆的錢還是先和家人商量。'],
    [GRANNY, 'year', at(2039, 6, 1), 'career', 'bad', '己未是你的「正官」年，干支對你是壓力：家裡、社區要扛的事變多；量力而為，別為了面子勉強自己。'],
    [MOM, 'year', at(2031, 6, 1), 'study', 'bad', '辛亥是你的「正印」年，干支對你是壓力：能靠別人照顧的少一點；自己能做的自己做，身心先照顧好。'],
    [MOM, 'year', at(2040, 6, 1), 'study', 'bad', '庚申是你的「偏印」年，干支對你是壓力：容易想太多、心情悶；多出門走走，和家人多聊聊。'],
    [MOM, 'year', at(2038, 6, 1), 'career', 'good', '戊午是你的「七殺」年，干支對你是助力：要處理的事變多，但扛得住；該出面的事可以出面，量力而為就好。'],
    // 孩子、長輩的零用錢、財運那一列一天、一個月也用講錢的那一句
    [GRANNY, 'day', at(2026, 2, 18), 'money', 'good', '癸亥是你的「劫財」日，干支對你是助力：親友之間互相幫忙，人情往來順；大筆的錢還是先和家人商量。'],
    // 一天、一個月的短句：重心放前面，方向放後面（「助力：壓力、挑戰與突破」看起來像自相矛盾）
    [ME, 'day', at(2026, 1, 4), 'career', 'good', '戊寅是你的「七殺」日：壓力、挑戰與突破這方面，干支對你是助力。'],
    [ME, 'month', at(2026, 12, 6), 'career', 'bad', '己亥是你的「正官」月：地位、名聲與責任這方面，干支對你是壓力。'],
    // 本來就兩面講的照用：偏財「機會多，但來得快去得也快」、七殺「扛得住就是升遷的機會」
    [ME, 'year', at(2026, 6, 1), 'money', 'good', '丙午是你的「偏財」年，干支對你是助力：偏財、投資、獎金的機會比較多，但來得快去得也快。'],
    [ME, 'year', at(2038, 6, 1), 'career', 'good', '戊午是你的「七殺」年，干支對你是助力：工作量和責任變重，可能換主管、被派到難的任務；扛得住就是升遷的機會。'],
    // 方向和十神本來的性質一樣時照舊，不加「干支對你是」
    [ME, 'year', at(2027, 6, 1), 'money', 'good', '丁未是你的「正財」年：正財穩，適合儲蓄、理財、做買房或長期規劃。'],
  ];
  for (const [p, type, d, topic, dir, text] of cases) {
    const e = one(p, type, d);
    assert.deepEqual([e.topic, e.dir, e.detail], [topic, dir, text], `${p.birth.y} 年生、${JSON.stringify(d)}`);
  }
  // 掃七個虛構的人從出生隔年到 2045 年：壓力後面不接十神本來的好話、助力後面不接本來的壞話，短句不出現「助力：壓力」
  const job = (ss, life) => { const x = yearOf(ss, life); return { tot: x.study, young: x.study, old: x.life }[life] || x.work; };
  const GOOD_TALK = [...['work', 'tot', 'old'].map((l) => yearOf('正財', l).money), ...['work', 'tot', 'young', 'old'].flatMap((l) => [job('正官', l), job('正印', l)]), job('偏印', 'old')];
  const BAD_TALK = [...['work', 'tot', 'young', 'old'].map((l) => yearOf('劫財', l).money), job('七殺', 'old'), yearOf('偏財', 'tot').money, yearOf('偏財', 'young').money];
  const flipped = new Set();
  for (const p of [ME, MOM, SPROUT, KID, TEEN, HAN, GRANNY]) {
    for (let y = p.birth.y + 1; y <= 2045; y += 1) {
      for (const e of shi(p, 'year', at(y, 6, 1))) {
        const m = e.detail.match(/干支對你是(壓力|助力)：(.*)$/);
        if (!m) continue;
        flipped.add(m[2]);
        assert.equal(m[1], e.dir === 'bad' ? '壓力' : '助力', e.detail);
        assert.ok(!(m[1] === '壓力' ? GOOD_TALK : BAD_TALK).includes(m[2]), `${p.birth.y} 年生、${y} 年：${e.detail}`);
      }
    }
  }
  // 換掉的每一句都掃得到（沒掃到就測不到）
  for (const [, , , , , text] of cases.slice(0, 18)) assert.ok(flipped.has(text.split('：').slice(1).join('：')) || /日，/.test(text), `沒掃到：${text}`);
});

// ── V2 第 2 輪：依據拆三欄（L1）、資料契約、第二層的流派出處與限制 ─────────────────────────────

const ruleEv = (r, id) => r.systems.flatMap((s) => s.views.flatMap((v) => v.evidence.filter((e) => e.ruleId === id).map((e) => ({ ...e, system: s.id, topic: v.topic }))));

test('依據拆三欄（V2 L1）：每筆依據都有規則代號、登記過的流派、查得到的出處（沒有古籍出處的是 null）；同一個系統的同一條規則每次都標同一個流派和出處', () => {
  // 和「文字檢查」同一組虛構的人；一年的地點給出生地（回歸盤的依據才會出來），其中一人用傳統馬雅曆
  const people = [ME, person({ birth: at(1985, 2, 3), time: { h: 23, mi: 30 }, gender: '女' }), person({ time: null, gender: '女', birth: at(2001, 12, 31) }),
    person({ birth: at(2020, 5, 5), time: { h: 10, mi: 0 }, gender: '男' }), person({ birth: at(1945, 2, 2), time: { h: 7, mi: 0 }, gender: '女' })];
  const seen = new Map();
  const ids = new Set();
  let n = 0;
  for (const [i, p] of people.entries()) {
    for (const [type, start, step, k] of [['day', at(2026, 11, 20), 3, 4], ['month', at(2025, 7, 30), 45, 3], ['year', at(2020, 6, 1), 365, 11]]) {
      for (let j = 0; j < k; j += 1) {
        const date = addDays(start, j * step);
        const extra = type === 'year' ? { srPlace: srPlaceFor(p.input, null), mayaCount: i === 1 ? 'traditional' : 'dreamspell' } : {};
        const r = run(p, type, date, extra);
        for (const s of r.systems) {
          for (const v of s.views) {
            for (const e of v.evidence) {
              n += 1;
              ids.add(e.ruleId);
              const where = `${p.birth.y} 年生 ${type} ${isoDate(date)} ${s.name}「${e.rule}」`;
              assert.ok(isRuleId(e.ruleId), `${where}：規則代號 ${e.ruleId} 格式不對`);
              assert.ok(Object.hasOwn(SCHOOLS, e.school), `${where}：流派 ${e.school} 沒登記`);
              assert.ok(e.cite === null || citeText(e.cite) !== '', `${where}：出處 ${e.cite} 查不到`);
              // 系統的流派（紫微派別、瑪雅曆算法）會跟著設定換，所以照「系統的流派＋規則代號」比
              const key = `${s.school}|${e.ruleId}`;
              const val = `${e.school}|${e.cite}`;
              if (seen.has(key)) assert.equal(seen.get(key), val, `${where}：同一條規則標了兩種流派或出處`);
              seen.set(key, val);
            }
          }
        }
      }
    }
  }
  assert.ok(n > 1000, `只掃到 ${n} 筆依據`);
  // 掃到的規則要涵蓋八字、紫微、占星（含回歸盤）、生命靈數、瑪雅、天象、農民曆，以及預警的三類
  for (const prefix of ['bazi.', 'ziwei.', 'transit.', 'sr.', 'num.', 'maya.', 'sky.', 'almanac.', 'warn.shensha.', 'warn.taisui.', 'warn.branch.']) {
    assert.ok([...ids].some((id) => id.startsWith(prefix)), `沒掃到 ${prefix} 開頭的規則`);
  }
});

test('依據拆三欄（V2 L1）：古籍、坊間、民俗分得出來——羊刃標《三命通會》、太歲是民俗沒有古籍出處、文昌是坊間表（出處待考證）、白虎兩種排法各標各的、紅鸞天喜與閏月標《全書》', () => {
  const expectRule = (r, id, school, cite) => {
    const es = ruleEv(r, id);
    assert.ok(es.length, `${r.label} 要有 ${id}`);
    for (const e of es) assert.deepEqual([e.school, e.cite], [school, cite], `${r.label} ${id}・${e.topic}`);
    return es;
  };
  // 2020 庚子年：羊刃、災煞、沖太歲、地支相刑
  const y2020 = run(ME, 'year', at(2020, 6, 1));
  expectRule(y2020, 'warn.shensha.羊刃', 'ziping', 'shensha:羊刃');
  expectRule(y2020, 'warn.shensha.災煞', 'ziping', 'shensha:災煞');
  expectRule(y2020, 'warn.taisui.沖太歲', 'folk-taisui', null);
  expectRule(y2020, 'warn.branch.相刑', 'ziping', null);
  // 畫面上原本的「來源」那一格不動（第一批只加資料，不改字）
  assert.ok(ruleEv(y2020, 'warn.shensha.羊刃').every((e) => typeof e.source === 'string' && e.source !== ''));
  // 2022 壬寅年：坊間文昌、坊間農民曆排法的白虎
  const y2022 = run(ME, 'year', at(2022, 6, 1));
  const wc = expectRule(y2022, 'bazi.wenchang', 'wenchang-folk', 'wenchang:坊間');
  assert.match(wc[0].source, /^神煞（以.+查）$/);
  expectRule(y2022, 'warn.shensha.白虎坊間', 'baihu-almanac', 'shensha:白虎坊間');
  assert.equal(ruleEv(y2022, 'warn.shensha.白虎').length, 0, '古籍排法的白虎 2022 年沒碰到，不能混在一起');
  // 2023 天喜、2029 紅鸞、2030 古籍排法的白虎
  expectRule(run(ME, 'year', at(2023, 6, 1)), 'bazi.tianxi', 'hongluan', 'shensha:天喜');
  expectRule(run(ME, 'year', at(2029, 6, 1)), 'bazi.hongluan', 'hongluan', 'shensha:紅鸞');
  expectRule(run(ME, 'year', at(2030, 6, 1)), 'warn.shensha.白虎', 'baihu-classic', 'shensha:白虎');
  // 2025 年閏六月上半月：《全書》的閏月算法
  expectRule(run(ME, 'day', at(2025, 7, 30)), 'ziwei.leap-alt', 'ziwei-leap-quanshu', 'ziwei:閏月');
  // 干支喜忌是扶抑法取的喜用神；占星、回歸盤沒有古籍出處
  expectRule(y2020, 'bazi.ganzhi-tone', 'fuyi', null);
  const placed = run(ME, 'year', at(2026, 12, 6), { srPlace: srPlaceFor(ME.input, null) });
  expectRule(placed, 'sr.rising', 'solar-return', null);
  expectRule(placed, 'transit.aspect', 'western', null);
  // 出處的字：古籍有書名卷篇；坊間、民俗的寫明沒有古籍出處或待考證（文昌坊間表不能寫成出自《三命通會》）
  assert.equal(citeText(ruleEv(y2020, 'warn.shensha.羊刃')[0].cite), '《三命通會》卷五〈論陽刃〉');
  assert.doesNotMatch(citeText(wc[0].cite), /三命通會/);
  assert.match(citeText(wc[0].cite), /待考證/);
});

test('資料契約（V2 第 2 輪）：交叉分析每個系統、每個主題轉成一份契約，全部過 checkContract；字和原本的觀點一樣（先加資料，不改字）', () => {
  const kid = person({ birth: at(2020, 5, 5), time: { h: 10, mi: 0 }, gender: '男' });
  const noTime = person({ time: null, gender: '女', birth: at(2001, 12, 31) });
  const cases = [[ME, 'day', at(2026, 12, 6)], [ME, 'month', at(2025, 7, 30)], [ME, 'year', at(2026, 12, 6), { srPlace: srPlaceFor(ME.input, null) }],
    [ME, 'year', at(2022, 6, 1)], [noTime, 'year', at(2022, 6, 1), { mayaCount: 'traditional' }], [noTime, 'day', at(2026, 3, 10)], [kid, 'day', at(2026, 11, 20)], [kid, 'month', at(2026, 1, 15)]];
  for (const [p, type, date, extra] of cases) {
    const r = run(p, type, date, extra);
    const cs = toContracts(r);
    const where = `${p.birth.y} 年生 ${type} ${isoDate(date)}`;
    const views = r.systems.filter((s) => s.available).flatMap((s) => s.views);
    assert.equal(cs.length, views.length, `${where}：每個能算的系統、每個主題一份`);
    for (const [i, c] of cs.entries()) {
      const v = views[i];
      assert.deepEqual(checkContract(c), [], `${where} ${c.system}・${c.topic}`);
      assert.deepEqual([c.system, c.topic, c.scale, c.subject], [v.system, v.topic, type, 'viewed']);
      assert.equal(c.plain.summary, v.finding);
      assert.deepEqual(c.plain.advice, v.advice);
      assert.deepEqual(c.professional.reasoning, v.evidence.map((e) => e.detail));
      assert.equal(c.professional.results.direction, v.direction);
      // 每一條依據的規則都在契約裡，同一條只記一次
      assert.deepEqual(new Set(c.professional.rules.map((x) => `${x.id}|${x.school}|${x.cite}`)), new Set(v.evidence.map((e) => `${e.ruleId}|${e.school}|${e.cite}`)));
      assert.deepEqual(c.professional.limitations, v.limits);
      assert.ok(c.professional.limitations.length > LIMITS.length, `${where} ${c.system}：要有這個系統自己的限制`);
    }
    // 不能算的系統沒有契約（不硬湊一份空的）；缺的資料寫在 dataGaps
    for (const s of r.systems.filter((x) => !x.available)) assert.ok(!cs.some((c) => c.system === s.id), `${where} ${s.name}`);
  }
  // 沒有出生時間：占星的每一份都寫少看了月亮（缺資料的家庭主題本來就沒有觀點，掛在系統上才講得出來）；有時間的沒有
  const noTimeCs = toContracts(run(noTime, 'day', at(2026, 3, 10)));
  const astro = noTimeCs.filter((c) => c.system === 'transit');
  assert.ok(astro.length);
  for (const c of astro) assert.deepEqual(c.dataGaps, [{ fix: '出生時間', what: '占星的月亮' }]);
  assert.ok(noTimeCs.filter((c) => c.system !== 'transit').every((c) => !c.dataGaps.length));
  assert.ok(toContracts(run(ME, 'day', at(2026, 3, 10))).every((c) => !c.dataGaps.length));
});

test('資料契約（V2 第 2 輪）：少欄、多欄（例如合計分數）、流派亂寫、出處查不到、規則代號格式不對、起訖顛倒、沒寫限制、組字組壞都會被擋', () => {
  const good = toContracts(run(ME, 'year', at(2020, 6, 1))).find((c) => c.professional.rules.some((x) => x.cite));
  assert.deepEqual(checkContract(good), []);
  const broken = (f) => { const c = structuredClone(good); f(c); return checkContract(c); };
  const has = (msgs, re) => assert.ok(msgs.some((m) => re.test(m)), `沒擋到：${re}（實際：${msgs.join('；') || '合格'}）`);
  has(broken((c) => { delete c.school; }), /^少了 school$/);
  has(broken((c) => { c.total = 3; }), /^多了 total（契約沒有這一欄）$/);
  has(broken((c) => { c.school = 'made-up'; }), /^school 沒有登記：made-up$/);
  has(broken((c) => { c.subject = 'someone'; }), /^subject 不認得：someone$/);
  has(broken((c) => { c.scale = 'week'; }), /^scale 不認得：week$/);
  has(broken((c) => { c.professional.rules[0].school = 'made-up'; }), /流派沒有登記：made-up$/);
  has(broken((c) => { c.professional.rules.find((x) => x.cite).cite = 'shensha:不存在'; }), /出處查不到：shensha:不存在$/);
  has(broken((c) => { c.professional.rules[0].id = 'Bazi tone'; }), /^規則代號格式不對/);
  // 規則代號改用切字比對（不用巢狀重複的正規表示式）：沒有點、點在頭尾、兩個點連在一起、中間有空白都要擋
  for (const id of ['bazi', 'bazi.', '.tone', 'bazi..tone', 'bazi.ganzhi tone', 'Bazi.tone', undefined]) {
    has(broken((c) => { c.professional.rules[0].id = id; }), /^規則代號格式不對/);
  }
  for (const id of ['bazi.ganzhi-tone', 'warn.shensha.羊刃', 'sr.sun-house']) assert.equal(isRuleId(id), true, id);
  has(broken((c) => { c.professional.rules = []; }), /^professional\.rules 至少要有一條規則$/);
  has(broken((c) => { c.period.start = at(2031, 1, 1); }), /^period 的起日晚於訖日$/);
  has(broken((c) => { c.period.end = null; }), /^period 的起訖要是日期$/);
  has(broken((c) => { delete c.period.dayRule; }), /^period 少了 dayRule$/);
  has(broken((c) => { c.professional.limitations = []; }), /^professional\.limitations 至少要有一句限制$/);
  has(broken((c) => { c.plain.summary = ' '; }), /^plain\.summary 要有一句白話$/);
  has(broken((c) => { c.plain.advice = ['', '多休息']; }), /^plain\.advice 要是一串文字$/);
  has(broken((c) => { c.plain.summary = `${c.plain.summary}undefined`; }), /^文字裡有 undefined、NaN 或 null$/);
  has(broken((c) => { c.dataGaps = [{ fix: '補出生時間' }]; }), /^dataGaps 每一筆/);
  assert.deepEqual(checkContract(null), ['不是一份契約（要是物件）']);
  assert.deepEqual(checkContract([good]), ['不是一份契約（要是物件）']);
  // makeContract 只收契約的欄位：轉接時多帶一欄（例如合計分數）不會被帶進去，欄位順序固定
  assert.deepEqual(Object.keys(good), CONTRACT_FIELDS);
  assert.deepEqual(Object.keys(makeContract({ ...good, total: 3 })), CONTRACT_FIELDS);
});

test('第二層「各系統的流派、出處與限制」（V2 第 2 輪）：每個系統一筆、順序和系統一樣；主要流派排第一個；出處只列這段期間真的用到的；不能算的寫原因', () => {
  const r = run(ME, 'year', at(2022, 6, 1));
  const b = basisOf(r);
  assert.deepEqual(b.map((x) => x.id), r.systems.map((s) => s.id));
  for (const [i, s] of r.systems.entries()) {
    assert.equal(b[i].name, s.name);
    assert.equal(b[i].available, true);
    assert.equal(b[i].schools[0], SCHOOLS[s.school], `${s.name}：主要流派排第一個`);
    assert.equal(new Set(b[i].schools).size, b[i].schools.length);
    assert.deepEqual(b[i].limits, SYSTEM_LIMITS[s.id]);
    assert.ok(b[i].dates.startsWith(toContracts(r).find((c) => c.system === s.id).period.yearRule), `${s.name}：從哪天換年，契約和畫面同一句（V2 X6）`);
  }
  const bazi = b.find((x) => x.id === 'bazi');
  // 2022：坊間文昌、坊間農民曆排法的白虎、扶抑法的干支喜忌都列；沒走到紅鸞、羊刃，就不列那兩個出處
  for (const k of ['wenchang-folk', 'baihu-almanac', 'fuyi']) assert.ok(bazi.schools.includes(SCHOOLS[k]), k);
  assert.ok(bazi.cites.includes('坊間通行的文昌表（古籍出處待考證）'));
  assert.ok(bazi.cites.includes('坊間多數農民曆的排法（沒有古籍出處）'));
  assert.ok(!bazi.cites.some((c) => /紅鸞|陽刃/.test(c)), bazi.cites.join('、'));
  assert.equal(new Set(bazi.cites).size, bazi.cites.length, '同一個出處只列一次');
  assert.deepEqual(b.find((x) => x.id === 'transit').cites, [], '占星沒有古籍出處');
  // 閏月上半月：紫微多列《全書》的閏月算法和出處
  const zw = basisOf(run(ME, 'day', at(2025, 7, 30))).find((x) => x.id === 'ziwei');
  assert.deepEqual(zw.schools, [SCHOOLS['ziwei-default'], SCHOOLS['ziwei-leap-quanshu']]);
  assert.deepEqual(zw.cites, ['《紫微斗數全書》安身命的閏月規則（待考證）']);
  // 一天多一個農民曆；沒有出生時間、沒有性別：紫微不能算，寫原因、不列流派和限制
  const day = basisOf(run(person({ time: null, gender: '女', birth: at(2001, 12, 31) }), 'day', at(2026, 12, 6)));
  assert.equal(day.at(-1).id, 'almanac');
  assert.deepEqual(day.at(-1).schools, [SCHOOLS.almanac]);
  const off = day.find((x) => x.id === 'ziwei');
  assert.equal(off.available, false);
  assert.match(off.reason, /出生時間/);
  assert.deepEqual([off.schools, off.cites, off.dates, off.limits], [[], [], '', []]);
  // 每個系統都有自己的限制，而且不重複講共用的那幾句
  for (const [id, lines] of Object.entries(SYSTEM_LIMITS)) {
    assert.ok(lines.length >= 1, id);
    for (const t of lines) assert.ok(!LIMITS.includes(t), `${id}：${t}`);
  }
  // 出處代號都查得到（CITES 刪掉一筆，這裡和上面的依據測試會紅）
  for (const id of Object.keys(CITES)) assert.notEqual(citeText(id), '');
});
