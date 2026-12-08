// 交叉分析（七大系統工作包 7）：分類規則寫死、可測；各系統用自己的換期界線；不加總、大環境不算票。
// 生日是虛構的（1990/8/15 06:20 台北，其他測試也用這一個），日期都固定，結果不隨今天改變。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei, flowYearRange } from '../js/core/ziwei.js';
import { almanac, solarToLunar } from '../js/core/calendar.js';
import { personalDayNumber } from '../js/core/windfall.js';
import { addDays, isoDate } from '../js/core/date.js';
import { analyzePeriod, compareSystems, buildWarnings, srPlaceFor, TOPICS, PERIOD_TYPES, PERIOD_NOTE, CLASS_LABEL, RULES_TEXT } from '../js/core/cross-analysis.js';
import { returnMoment } from '../js/core/solar-return.js';
import { TOPIC_GROUPS } from '../js/core/cross-texts.js';
import { wallFields } from '../js/core/tz.js';
import { GOOD_SAY, BAD_SAY, GOOD_DO, BAD_DO, PARTIAL_NOTE, NONE_DO, FEW_NOTE, LIMITS } from '../js/core/cross-texts.js';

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

/** 照畫面的做法：有時間、有性別才排紫微，流月流日排到選的那一天 */
function run(p, type, date, extra = {}) {
  let ziwei = null;
  if (p.hasTime && (p.gender === '男' || p.gender === '女')) {
    ziwei = { chart: buildZiwei(p.input, { gender: p.gender, flows: { from: date, to: date } }), yearRange: flowYearRange(date) };
  }
  return analyzePeriod({ type, date, birth: p.birth, gender: p.gender, hasTime: p.hasTime, timeGuess: p.timeGuess, bazi: p.bazi, ziwei, natal: p.natal, tz: TZ, ...extra });
}
const row = (r, topic) => r.rows.find((x) => x.topic === topic);
const sys = (r, id) => r.systems.find((s) => s.id === id);

// ── 分類規則（假資料，不碰天文和曆法） ────────────────────────────────────────

const NAMES = { a: '八字', b: '紫微', c: '占星', d: '生命靈數', e: '天象' };
/** views：[[主題, 方向]] */
function fake(id, { views = [], covers = ['overall'], personal = true, available = true, gaps = [] } = {}) {
  return {
    id, name: NAMES[id], personal, available, covers: available ? covers : [], gaps,
    views: views.map(([topic, direction]) => ({ system: id, name: NAMES[id], personal, topic, direction, finding: `${NAMES[id]}的看法。`, advice: [], evidence: [] })),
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

test('真實的盤：五種分類都找得到例子（虛構生日、固定日期），結論和分類對得上', () => {
  const day = run(ME, 'day', at(2026, 12, 6));
  const month = run(ME, 'month', at(2026, 12, 6));
  const pick = { agree: row(day, 'family'), differ: row(day, 'overall'), insufficient: row(day, 'health'), none: row(day, 'travel'), partial: row(month, 'money') };
  for (const [cls, r] of Object.entries(pick)) assert.equal(r.cls, cls, `${r.label}：${r.conclusion}`);
  assert.equal(pick.agree.conclusion, `紫微、占星都說${GOOD_SAY.family}。`);
  assert.equal(pick.differ.conclusion, `看法不同：八字說${GOOD_SAY.overall}，占星提醒${BAD_SAY.overall}。兩邊的依據都列在下面，不合成一個結論。`);
  assert.equal(pick.insufficient.conclusion, '能判斷健康好壞的系統只有紫微，不夠兩個互相對照。');
  assert.equal(pick.partial.conclusion, `只有占星說${GOOD_SAY.money}，八字、紫微沒有特別的訊號：參考就好。`);
  assert.equal(pick.none.badge, CLASS_LABEL.none);
});

test('真實的盤：看法相反的主題一定是觀點不同，不會被合成「都說」或單一方向', () => {
  for (const [type, date] of [['day', at(2026, 12, 6)], ['month', at(2026, 12, 6)], ['year', at(2026, 12, 6)], ['day', at(2026, 3, 10)], ['month', at(2025, 7, 30)]]) {
    const r = run(ME, type, date);
    for (const x of r.rows) {
      const dirs = x.views.map((v) => v.direction);
      const both = dirs.includes('mixed') || (dirs.includes('good') && dirs.includes('bad'));
      if (both && x.cls !== 'insufficient') {
        assert.equal(x.cls, 'differ', `${type} ${isoDate(date)} ${x.label}`);
        assert.equal(x.direction, null);
        assert.doesNotMatch(x.conclusion, /都說|都提醒/);
        assert.deepEqual(x.advice.map((a) => a.slice(0, 5)), ['順的那一邊', '要小心的那']);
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

test('真實的盤：大環境不算票——拿掉天象、農民曆，每一列的分類都不變', () => {
  for (const [type, date] of [['day', at(2026, 12, 6)], ['day', at(2026, 3, 10)], ['day', at(2026, 3, 7)], ['year', at(2026, 3, 10)]]) {
    const r = run(ME, type, date);
    assert.ok(r.env.length, `${type} ${isoDate(date)} 要有大環境的資料才測得到`);
    const without = compareSystems(r.systems.filter((s) => s.personal));
    assert.deepEqual(without.map((x) => x.cls), r.rows.map((x) => x.cls), `${type} ${isoDate(date)}`);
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
  assert.equal(row(empty, 'overall').cls, 'none', '生命靈數、瑪雅曆照樣能看整體');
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
  assert.ok(day.every((t) => /^行運/.test(t)));
});

test('八字：一年犯太歲時整體也算要小心（綜合解讀的規則）；交大運的那一年列在人生變動；正官月但干支是壓力時講出原因', () => {
  const y = sys(run(ME, 'year', at(2026, 12, 6)), 'bazi');
  const ov = y.views.find((v) => v.topic === 'overall');
  assert.equal(ov.direction, 'mixed', '丙午干支都是喜用，但值太歲、天剋地沖日柱');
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
  assert.equal(career.finding, '己亥是你的「正官」月，干支對你是壓力：地位、名聲與責任。');
});

test('紫微：閏月上半月附上《全書》的算法；拿到沒排到這一天的盤就明講，不默默算錯月份', () => {
  // 2025 年閏六月，7/30 是閏六月初六（上半月）
  for (const type of ['day', 'month']) {
    const zw = sys(run(ME, type, at(2025, 7, 30)), 'ziwei');
    const leap = zw.views.flatMap((v) => v.evidence).filter((e) => e.rule === '閏月兩派');
    assert.equal(leap.length, 1, type);
    assert.match(leap[0].detail, /是閏月上半月，兩派算法不同：照《全書》整個閏月算下個月/);
    assert.equal(leap[0].dir, 'info', '兩派的差異只當依據，不算方向');
  }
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

test('文字檢查：不出現定論、恐嚇、機率的字眼，也沒有斷掉的句子（多個期間、兩個人掃過一遍）', () => {
  const BANNED = /一定|必有|必定|必然|注定|血光|車禍|車關|開刀|橫死|喪命|機率|%|剋夫|剋妻|命硬|守寡|短命|早死|保證|絕對會|普通/;
  // 例外：明講「不是機率」的免責句（規格書要求每筆觀點都附）、「不一定」（保留的說法，和打包票相反）
  const ALLOWED = ['不換算機率', '不是事件發生的機率', '不一定'];
  const texts = [...LIMITS, ...Object.values(GOOD_SAY), ...Object.values(BAD_SAY), ...Object.values(GOOD_DO), ...Object.values(BAD_DO), PARTIAL_NOTE, NONE_DO, FEW_NOTE, ...RULES_TEXT, ...Object.values(PERIOD_NOTE)];
  const people = [ME, person({ birth: at(1985, 2, 3), time: { h: 23, mi: 30 }, gender: '女' }), person({ time: null, gender: '女', birth: at(2001, 12, 31) })];
  for (const p of people) {
    for (const [type, start, step, n] of [['day', at(2026, 11, 20), 3, 8], ['month', at(2026, 1, 15), 45, 5], ['year', at(2024, 6, 1), 400, 3]]) {
      for (let i = 0; i < n; i += 1) {
        const r = run(p, type, addDays(start, i * step));
        texts.push(r.label, ...r.systems.flatMap((s) => [s.reason, s.period ? s.period.label : '']));
        for (const x of r.rows) {
          texts.push(x.conclusion, x.badge, ...x.advice);
          for (const v of [...x.views, ...x.env]) texts.push(v.finding, ...v.advice, ...v.evidence.flatMap((e) => [e.rule, e.source, e.detail]));
        }
        texts.push(...r.warnings.map((w) => w.text));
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
  assert.deepEqual(TOPIC_GROUPS.map((g) => g.title), ['整體・事業・財運', '感情・家庭・健康', '交通・學業・人生變動']);
});
