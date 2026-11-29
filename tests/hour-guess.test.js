// 推測時辰：個性和人生大事兩條線索、「比亂猜好多少」的對照、家人記得的時段、採用後怎麼套用。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourCandidates } from '../js/core/hours.js';
import { guessHours, personalityFit, eventFit, meterOf, hourSources } from '../js/core/hour-guess.js';
import { yearMutagenTable, buildZiwei } from '../js/core/ziwei.js';
import { solarToLunar } from '../js/core/calendar.js';
import { LIFE_EVENTS, HOUR_SLOTS, HOUR_WINDOWS, applyHourGuess, sanitizeHourGuess, sanitizeLifeEvents } from '../js/core/hour-windows.js';
import { sanitizePerson } from '../js/core/records.js';

const base = { date: { y: 1990, m: 8, d: 15 }, time: null, tz: 'Asia/Taipei', place: null, fold: null };
const TAIPEI = { lat: 25.04, lon: 121.51 };
const cands = hourCandidates(base, { gender: '男', place: TAIPEI });
const table = yearMutagenTable();
const lunarBirthYear = solarToLunar(base.date).year;
const quizOf = (big5, riasec = {}) => ({ v: 1, big5: { E: 50, A: 50, C: 50, S: 50, O: 50, ...big5 }, riasec: { R: 50, I: 50, A: 50, S: 50, E: 50, C: 50, ...riasec } });

test('流年命宮、大限自己算（看那一年的地支、虛歲落在哪一宮）和 iztro 排出來的一樣', () => {
  const chen = cands.find((c) => c.id === 'chen');
  for (const y of [1995, 2001, 2008, 2016, 2026]) {
    const z = buildZiwei({ ...base, time: { h: 8, mi: 0 } }, { gender: '男', at: { y, m: 7, d: 1 } });
    const branch = '子丑寅卯辰巳午未申酉戌亥'[(((y - 4) % 12) + 12) % 12];
    assert.equal(chen.ziwei.palaces.find((p) => p.branch === branch).index, z.horoscope.yearlyIndex, `${y} 流年命宮`);
    const age = y - lunarBirthYear + 1;
    assert.equal(chen.ziwei.palaces.find((p) => age >= p.decadal[0] && age <= p.decadal[1]).index, z.horoscope.decadalIndex, `${y} 大限`);
  }
  // 流年四化表：10 個天干都有四顆星（甲年廉貞化祿、太陽化忌）
  assert.equal(Object.keys(table).length, 10);
  assert.deepEqual(table.甲, ['廉貞', '破軍', '武曲', '太陽']);
});

test('個性線索：這個時辰的上升、紫微命宮說的特質和測驗逐句比（說中 +1、不像 −1、測不到不算）', () => {
  const c = cands.find((x) => x.id === 'mao');
  const src = hourSources(c);
  assert.ok(src.some((s) => s.source.startsWith('上升')));
  assert.ok(src.some((s) => s.source.startsWith('紫微命宮')));
  const all = personalityFit(c, quizOf({ E: 90, A: 90, C: 90, S: 90, O: 90 }, { R: 90, I: 90, A: 90, S: 90, E: 90, C: 90 }));
  const none = personalityFit(c, quizOf({ E: 10, A: 10, C: 10, S: 10, O: 10 }, { R: 10, I: 10, A: 10, S: 10, E: 10, C: 10 }));
  // 分數都很高的測驗：大部分特質說中；分數都很低：大部分不像（細膩敏感看的是情緒穩定「低」，方向相反）
  assert.ok(all.hit >= 1 && all.hit >= all.miss);
  assert.ok(none.miss >= 1 && none.miss >= none.hit);
  assert.equal(all.score, all.hit - all.miss);
  assert.ok(all.lines.every((l) => l.verdict !== 'na'));
  // 沒有性別、沒有出生地：這個時辰沒有會變的個性說法
  const bare = hourCandidates(base, {});
  assert.deepEqual(hourSources(bare[4]), []);
});

test('人生大事線索：流年命宮走到相關的宮 +2、流年四化進那一宮 +1（好事看祿權科、壞事看忌）、大限在那一宮 +1', () => {
  const chen = cands.find((c) => c.id === 'chen');
  const ctx = { table, lunarBirthYear };
  // 找一個流年命宮剛好走到夫妻宮的年份
  const spouse = chen.ziwei.palaces.find((p) => p.name === '夫妻');
  const y = [...Array(40).keys()].map((k) => 1990 + k).find((yy) => '子丑寅卯辰巳午未申酉戌亥'[(((yy - 4) % 12) + 12) % 12] === spouse.branch);
  const f = eventFit(chen, [{ type: 'marry', year: y }], ctx);
  assert.ok(f.lines[0].pts >= 2);
  assert.ok(f.lines[0].hits.includes('流年命宮走到夫妻宮'));
  // 每一種人生大事都對到真的宮名
  for (const e of LIFE_EVENTS) assert.ok(chen.ziwei.palaces.some((p) => p.name === e.palace), e.id);
  // 沒有紫微（沒有性別）就不比人生大事
  assert.equal(eventFit(hourCandidates(base, {})[0], [{ type: 'marry', year: 2010 }], ctx), null);
});

test('比亂猜好多少：打亂後最高分 ≥ 實際的次數越少越可信；分三級', () => {
  assert.equal(meterOf(5, Array(299).fill(1)).level, 'strong');
  assert.equal(meterOf(5, [...Array(250).fill(1), ...Array(49).fill(5)]).level, 'weak');
  const none = meterOf(2, Array(299).fill(3));
  assert.equal(none.level, 'none');
  assert.match(none.text, /把資料打亂重算 299 次，有 100% 一樣像或更像：和亂猜差不多/);
});

test('真的有訊號時看得出來：人生大事照某個時辰的流年挑，最像的就是那個時辰、比亂猜明顯好；沒填資料不推測', () => {
  const target = cands.find((c) => c.id === 'wei');
  const zhiOf = (yy) => '子丑寅卯辰巳午未申酉戌亥'[(((yy - 4) % 12) + 12) % 12];
  // 每一種事挑一個「未時的盤流年命宮剛好走到那一宮」的年份（16～36 歲之間）
  const events = ['marry', 'child', 'job', 'move', 'abroad', 'ill', 'gain', 'elder'].map((type) => {
    const def = LIFE_EVENTS.find((x) => x.id === type);
    const pal = target.ziwei.palaces.find((p) => p.name === def.palace);
    return { type, year: [...Array(21).keys()].map((k) => 2006 + k).find((yy) => zhiOf(yy) === pal.branch) };
  });
  const g = guessHours({ cands, events, table, lunarBirthYear, birthYear: 1990, todayYear: 2026 });
  assert.deepEqual(g.used, ['events']);
  assert.equal(g.best.id, 'wei');
  assert.notEqual(g.life.meter.level, 'none');
  // 同樣的資料算兩次一樣（固定種子）
  assert.equal(guessHours({ cands, events, table, lunarBirthYear, birthYear: 1990, todayYear: 2026 }).life.meter.p, g.life.meter.p);
  // 家人記得是上午：只在辰、巳裡挑
  const am = guessHours({ cands, events, table, lunarBirthYear, birthYear: 1990, todayYear: 2026, slots: HOUR_WINDOWS.find((w) => w.id === 'morning').slots });
  assert.deepEqual(am.rows.map((r) => r.id).sort(), ['chen', 'si']);
  // 沒有測驗、沒有人生大事：不推測
  const empty = guessHours({ cands, table, lunarBirthYear, birthYear: 1990, todayYear: 2026 });
  assert.deepEqual(empty.used, []);
  assert.equal(empty.best, null);
  // 早於出生、晚於今年的年份不算
  const bad = guessHours({ cands, events: [{ type: 'marry', year: 1980 }], table, lunarBirthYear, birthYear: 1990, todayYear: 2026 });
  assert.deepEqual(bad.used, []);
});

test('兩條線索指向不同的時辰時照實講（agree＝false），並列出各自最像的時辰', () => {
  const target = cands.find((c) => c.id === 'wei');
  const zhiOf = (yy) => '子丑寅卯辰巳午未申酉戌亥'[(((yy - 4) % 12) + 12) % 12];
  const events = ['marry', 'child', 'job', 'move'].map((type) => {
    const pal = target.ziwei.palaces.find((p) => p.name === LIFE_EVENTS.find((x) => x.id === type).palace);
    return { type, year: [...Array(21).keys()].map((k) => 2006 + k).find((yy) => zhiOf(yy) === pal.branch) };
  });
  // 找一份測驗讓個性最像的不是未時
  const quiz = quizOf({ E: 95, O: 95, C: 5, S: 5 }, { E: 95, A: 95, I: 5, C: 5 });
  const g = guessHours({ cands, quiz, events, table, lunarBirthYear, birthYear: 1990, todayYear: 2026 });
  assert.deepEqual(g.used, ['quiz', 'events']);
  assert.ok(g.eventTop.includes('未'));
  if (!g.quizTop.includes('未')) assert.equal(g.agree, false);
  assert.ok(g.rows.every((r) => r.quiz && r.events));
});

test('採用的推測存在名單（不改出生資料）；填了真的時間就丟掉推測；人生大事只收清單裡的事和合理的年份', () => {
  assert.deepEqual(sanitizeHourGuess({ slot: 'chen', by: ['events', 'quiz', 'x', 'quiz'], at: '2026-11-29' }), { slot: 'chen', by: ['events', 'quiz'], at: '2026-11-29' });
  assert.equal(sanitizeHourGuess({ slot: 'xx', by: ['quiz'] }), null);
  assert.equal(sanitizeHourGuess({ slot: 'chen', by: [] }), null);
  assert.deepEqual(sanitizeLifeEvents([{ type: 'child', year: 2010 }, { type: 'marry', year: '2008' }, { type: 'marry', year: 2008 }, { type: 'nope', year: 2000 }, { type: 'job', year: 1800 }]),
    [{ type: 'marry', year: 2008 }, { type: 'child', year: 2010 }]);
  assert.equal(sanitizeLifeEvents(Array.from({ length: 20 }, (_, i) => ({ type: 'job', year: 2000 + i }))).length, 12);
  const raw = { calendar: 'solar', era: 'ad', year: 1990, month: 8, day: 15, knowTime: false, time: '', placeId: 'taipei', tz: 'Asia/Taipei' };
  const p = sanitizePerson({ name: '媽媽', raw, hourGuess: { slot: 'chen', by: ['quiz'] }, lifeEvents: [{ type: 'marry', year: 2016 }] });
  assert.equal(p.hourGuess.slot, 'chen');
  assert.equal(p.raw.knowTime, false);
  assert.deepEqual(p.lifeEvents, [{ type: 'marry', year: 2016 }]);
  assert.equal('hourGuess' in sanitizePerson({ name: '媽媽', raw: { ...raw, knowTime: true, time: '08:30' }, hourGuess: { slot: 'chen', by: ['quiz'] } }), false);
});

test('套用推測：用那個時辰的正中間排盤並標 timeGuess；有真的時間不動；晚子時遇到日光節約換成當時的鐘面時間', () => {
  const g = applyHourGuess(base, { slot: 'chen', by: ['events'] });
  assert.deepEqual(g.time, { h: 8, mi: 0 });
  assert.deepEqual(g.date, base.date);
  assert.equal(g.timeGuess.slot, 'chen');
  assert.deepEqual(g.timeGuess.by, ['events']);
  const timed = { ...base, time: { h: 6, mi: 20 } };
  assert.equal(applyHourGuess(timed, { slot: 'chen', by: ['quiz'] }), timed);
  assert.equal(applyHourGuess(base, null), base);
  // 1975-07-01 台灣日光節約：標準時間 23:30 是鐘面 00:30，日期換成隔天
  const dst = applyHourGuess({ ...base, date: { y: 1975, m: 7, d: 1 } }, { slot: 'zi1', by: ['events'] });
  assert.deepEqual(dst.date, { y: 1975, m: 7, d: 2 });
  assert.deepEqual(dst.time, { h: 0, mi: 30 });
  assert.equal(HOUR_SLOTS.length, 13);
});
