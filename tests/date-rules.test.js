// 第二層「換年換日」那一行（V2 第 6 輪 X6，js/core/date-rules.js）：畫面上寫的每一句，拿程式實際排出來的結果對照。
// 做法：把 2026 年一天一天走過去，看程式的結果在哪一天變，再和那句話寫的界線比。
// 只檢查「字裡有沒有立春」測不到問題——算法改了、字沒跟著改，那種測試照樣會過。離線可跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dateLines, periodDates as crossDates, periodRule } from '../js/core/date-rules.js';
import { addDays, isoDate } from '../js/core/date.js';
import { zoneToday } from '../js/core/tz.js';
import { buildBazi, liChunYear, yearGanZhi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei, flowMonthRange, flowYearRange } from '../js/core/ziwei.js';
import { analyzePeriod, ziweiDay } from '../js/core/cross-analysis.js';
import { monthsAhead } from '../js/core/lifeline.js';
import { yearCells } from '../js/core/span-cells.js';
import { folkZodiac, solarToLunar } from '../js/core/calendar.js';
import { taisuiAhead } from '../js/core/person-card.js';
import { signParts } from '../js/core/year-parts.js';
import { returnYear } from '../js/core/solar-return.js';
import { bodyLongitude } from '../js/core/astro.js';
import { yearKin } from '../js/core/maya-kin.js';
import { qimenChart } from '../js/core/qimen.js';
import { castByTime } from '../js/core/iching.js';
import { analyzeLiuyao } from '../js/core/liuyao.js';
import { hourCandidates } from '../js/core/hours.js';
import { chengGu } from '../js/core/chenggu.js';
import { buildFengshui, monthlyStars, personalDirections } from '../js/core/fengshui.js';
import { HOUSE_HELP } from '../js/core/xuankong.js';

const D = (m, d, y = 2026) => ({ y, m, d });
const TPE = { lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' };
const at = (date, h = 12, mi = 0) => ({ date, time: { h, mi }, ...TPE });
const BIRTH = D(8, 15, 1990);
const ME = { input: at(BIRTH, 6, 20), gender: '男' };
const pillar = (i, date, h, mi, sect = 1) => { const p = buildBazi(at(date, h, mi), { sect }).pillars[i]; return p.gan + p.zhi; };

/** 2026 年裡，讀出來的值和前一天不一樣的日子（1/1 和去年 12/31 比） */
function changes(read) {
  const out = [];
  let prev = read(D(12, 31, 2025));
  for (let day = D(1, 1); day.y === 2026; day = addDays(day, 1)) {
    const now = read(day);
    if (now !== prev) out.push(isoDate(day));
    prev = now;
  }
  return out;
}
const iso = (list) => list.map(([m, d]) => isoDate(D(m, d)));

/** 那一段話（去掉系統名）：dateLines 只給一個代號時就是一段 */
const say = (code, o) => { const [line] = dateLines([code], o); return line.slice(line.indexOf('・') + 1); };

// 話裡的界線 → 2026 年是哪幾天（農民曆：立春 2/4、春節 2/17，這一年沒有閏月）
const YEAR_EDGE = [['立春', [[2, 4]]], ['農曆正月初一', [[2, 17]]], ['國曆 1 月 1 日', [[1, 1]]], ['生日換年', [[8, 15]]]];
const MONTH_EDGE = [
  ['節氣', [[1, 5], [2, 4], [3, 5], [4, 5], [5, 5], [6, 5], [7, 7], [8, 7], [9, 7], [10, 8], [11, 7], [12, 7]]],
  ['農曆初一', [[1, 19], [2, 17], [3, 19], [4, 17], [5, 17], [6, 15], [7, 14], [8, 13], [9, 11], [10, 10], [11, 9], [12, 9]]],
  ['國曆 1 日', Array.from({ length: 12 }, (_, i) => [i + 1, 1])],
];
/** 這句話寫的界線換成日期；一句話只能寫一種界線，寫兩種就對不出是哪一天 */
function daysSaid(text, edges) {
  const hit = edges.filter(([word]) => text.includes(word));
  assert.equal(hit.length, 1, `「${text}」對到 ${hit.length} 種界線`);
  return iso(hit[0][1]);
}

/** 交叉分析：某一天、某種期間，某個系統的那一段從哪天開始 */
function crossStart(id, type, date, sect = 1) {
  const bazi = buildBazi(ME.input, { gender: ME.gender, sect });
  const on = ziweiDay(type, date);
  const ziwei = id === 'ziwei' ? { chart: buildZiwei(ME.input, { gender: ME.gender, sect, flows: { from: on, to: on } }), yearRange: flowYearRange(on) } : null;
  const r = analyzePeriod({ type, date, birth: BIRTH, gender: ME.gender, hasTime: true, timeGuess: false, bazi, ziwei, natal: buildNatal(ME.input), tz: TPE.tz });
  return isoDate(r.systems.find((s) => s.id === id).period.start);
}
/** 交叉分析的界線：在話裡寫的那一天前後各算一次，前一天還是上一段、當天起就是新的一段 */
function crossTurns(id, type, day) {
  assert.notEqual(crossStart(id, type, addDays(day, -1)), isoDate(day), `${id} ${type} ${isoDate(day)} 的前一天`);
  assert.equal(crossStart(id, type, day), isoDate(day), `${id} ${type} ${isoDate(day)} 當天`);
}

test('X6：從哪天換年——八字、稱骨、命卦、飛星、奇門年命照立春，紫微照正月初一，生命靈數、占星照國曆，瑪雅照生日，都和程式排出來的同一天', () => {
  const READ = {
    'bazi.year': (d) => pillar(0, d),
    'ziwei.year': (d) => isoDate(flowYearRange(d).from),
    'western.year': (d) => isoDate(signParts('Jupiter', d.y)[0].from),
    'maya.year': (d) => yearKin(BIRTH, d).kin,
    // 年命落宮用的是八字的年柱（tool-qimen.js 傳 bazi.pillars[0]）
    'qimen.year': (d) => pillar(0, d),
    'meihua.year': (d) => castByTime({ ...d, h: 12 }).basis.slice(0, 4),
    'bazhai.year': (d) => personalDirections(d, '男').year,
    'feixing.year': (d) => buildFengshui({ birth: BIRTH, gender: '男', today: d }).year,
  };
  for (const [code, read] of Object.entries(READ)) assert.deepEqual(changes(read), daysSaid(say(code), YEAR_EDGE), `${code}：${say(code)}`);
  // 生命靈數的流年數由畫面傳國曆年進去；交叉分析寫的那一段就是 1/1 到 12/31
  for (const [id, day] of [['bazi', D(2, 4)], ['numerology', D(1, 1)], ['maya', D(8, 15)], ['sky', D(1, 1)]]) {
    assert.deepEqual([isoDate(day)], daysSaid(say(`${id}.year`), YEAR_EDGE), id);
    crossTurns(id, 'year', day);
  }
  // 紫微那一段的第一天就是正月初一；交叉分析看哪一段跟著八字（同一個干支年）：立春到正月初一之間，看的是接下來那個農曆年
  assert.deepEqual([D(2, 3), D(2, 4), D(2, 16), D(2, 17)].map((d) => crossStart('ziwei', 'year', d)), ['2025-01-29', '2026-02-17', '2026-02-17', '2026-02-17']);
  assert.deepEqual(['2026-02-17'], daysSaid(say('ziwei.year'), YEAR_EDGE));
  // 犯太歲兩邊各照一種：今年是哪個地支照立春、屬什麼生肖照正月初一
  const [now, animal] = say('taisui.year').split('、');
  assert.match(now, /^今年/);
  assert.match(animal, /^生肖/);
  assert.deepEqual(changes((d) => yearGanZhi(liChunYear(d))), daysSaid(now, YEAR_EDGE));
  assert.deepEqual(changes((d) => folkZodiac(d).name), daysSaid(animal, YEAR_EDGE));
  const born = (animalYear) => (d) => buildBazi({ ...at(d), animalYear }).zodiac.name;
  assert.deepEqual(changes(born('normal')), daysSaid(animal, YEAR_EDGE));
  // 排盤設定的「生肖從哪天換」改成立春：這一行跟著改，兩邊就是同一條線
  const both = say('taisui.year', { animalYear: 'exact' });
  assert.match(both, /^今年、生肖都照立春換/);
  assert.deepEqual(changes(born('exact')), daysSaid(both, YEAR_EDGE));
  // 名片上的提醒看今年和明年：屬鼠的人 2026 沖太歲、2027 害太歲，2/4 立春那天起才輪到把 2027 當明年
  assert.deepEqual([D(2, 3), D(2, 4)].map((d) => taisuiAhead('子', d).map((x) => x.year)), [[2026], [2026, 2027]]);
  // 稱骨：1990/1/30 在春節（1/27）之後、立春（2/4）之前，年柱照立春還是己巳
  const bone = hourCandidates({ date: D(1, 30, 1990), time: null, ...TPE })[6].chenggu.total;
  const byYear = (yearGanZhi) => chengGu({ yearGanZhi, lunarMonth: 1, lunarDay: 4, hour: 12 }).total;
  assert.match(say('chenggu.year'), /^立春/);
  assert.deepEqual([bone === byYear('己巳'), bone === byYear('庚午')], [true, false]);
  // 宅盤的入住年由使用者選：選單旁的說明和這一行講同一條線
  assert.match(say('house.year'), /立春/);
  assert.ok(HOUSE_HELP.some((t) => /立春前搬的，算前一年/.test(t)));
});

test('X6：占星在交叉分析看太陽回歸年——換年那天太陽正好回到出生時的度數，不是 1 月 1 日', () => {
  assert.match(say('transit.year'), /^太陽回到出生度數那天換年（生日前後）$/);
  const natal = buildNatal(ME.input);
  const { from } = returnYear(natal, D(12, 18), TPE.tz);
  crossTurns('transit', 'year', from);
  assert.ok(Math.abs(Date.UTC(from.y, from.m - 1, from.d) - Date.UTC(2026, 7, 15)) <= 864e5, `${isoDate(from)} 在生日前後一天內`);
  // 那一天裡太陽走過出生時的度數：前一個半夜還沒到、當天半夜已經過了
  const sun = (day) => bodyLongitude('Sun', Date.UTC(day.y, day.m - 1, day.d) - 8 * 36e5);
  const mine = bodyLongitude('Sun', Date.UTC(1990, 7, 14, 22, 20));
  assert.ok(sun(from) <= mine && mine < sun(addDays(from, 1)), `${sun(from)} ${mine} ${sun(addDays(from, 1))}`);
});

test('X6：從哪天換月——八字、六爻、月飛星照節氣，紫微照農曆初一，占星和天象照國曆', () => {
  const READ = {
    // 節氣比到分鐘：看當天最後一刻的月柱，交節那天就換
    'bazi.month': (d) => pillar(1, d, 23, 59),
    'ziwei.month': (d) => isoDate(flowMonthRange(d).from),
    'feixing.month': (d) => monthlyStars(d).center,
    'liuyao.month': (d) => { const when = { ...d, h: 23, mi: 59 }; return analyzeLiuyao(castByTime(when), { when, topic: 'money' }).monthZhi; },
  };
  for (const [code, read] of Object.entries(READ)) assert.deepEqual(changes(read), daysSaid(say(code), MONTH_EDGE), `${code}：${say(code)}`);
  for (const [id, day] of [['bazi', D(3, 5)], ['transit', D(3, 1)], ['sky', D(3, 1)]]) {
    assert.ok(daysSaid(say(`${id}.month`), MONTH_EDGE).includes(isoDate(day)), id);
    crossTurns(id, 'month', day);
  }
  // 紫微那一段的第一天就是初一；看哪個月跟著八字（同一個月建）：驚蟄 3/5 起看二月（3/19 起），前一天還是正月（2/17 起）
  assert.deepEqual([D(3, 4), D(3, 5), D(3, 18), D(3, 19)].map((d) => crossStart('ziwei', 'month', d)), ['2026-02-17', '2026-03-19', '2026-03-19', '2026-03-19']);
  assert.ok(daysSaid(say('ziwei.month'), MONTH_EDGE).includes('2026-03-19'));
  // 奇門的節氣比到分鐘：2026 冬至 12/22 04:50，前一刻還是大雪
  const term = (h, mi) => qimenChart({ ...D(12, 22), h, mi }).term;
  assert.match(say('qimen.month'), /節氣照交接那一刻換/);
  assert.deepEqual([term(4, 0), term(5, 0)], ['大雪', '冬至']);
});

test('X6：運勢、人生時間軸的紫微跟八字比同一個干支年、干支月——立春、交節那天兩家一起換，不從正月初一、農曆初一換', () => {
  assert.equal(say('ziwei.span'), '流年、流月跟八字用同一個干支年、干支月');
  const bazi = buildBazi(ME.input, { gender: ME.gender });
  const ziwei = buildZiwei(ME.input, { gender: ME.gender });
  const palace = (c) => c.verdict.sides.find((x) => x.system === '紫微').reading.palace;
  // 「今年」每一格從立春那天算到隔年立春前一天；紫微的命宮就在那個干支年的太歲宮。立春另外從年柱哪天換讀出來，不拿同一支函式對答案
  const spring = (y) => D(2, [3, 4, 5].find((d) => pillar(0, D(2, d, y), 23, 59) === yearGanZhi(y)), y);
  for (const c of yearCells({ bazi, ziwei, today: D(1, 10) })) {
    assert.deepEqual([isoDate(c.start), isoDate(c.end)], [isoDate(spring(c.year)), isoDate(addDays(spring(c.year + 1), -1))], `${c.year}`);
    assert.deepEqual([c.ganzhi, palace(c)], [yearGanZhi(c.year), ziwei.palaces.find((q) => q.branch === c.ganzhi[1]).name], `${c.year}`);
  }
  // 「這個月」：每一格從交節那天開始，紫微的命宮跟著每個月往前一宮
  const months = monthsAhead({ bazi, ziwei, today: D(12, 31, 2025), months: 13 }).slice(1);
  assert.deepEqual(months.map((m) => isoDate(m.start)), daysSaid(say('bazi.month'), MONTH_EDGE));
  for (const [i, m] of months.entries()) if (i) assert.notEqual(palace(m), palace(months[i - 1]), m.ganzhi);
  // 同一個干支月，就是紫微自己排的那個農曆月：命宮在同一宮
  for (const m of months) {
    const day = addDays(m.start, 20);
    const flow = buildZiwei(ME.input, { gender: ME.gender, flows: { from: day, to: day } }).flows.months.find((x) => x.stemBranch === m.ganzhi);
    if (flow) assert.equal(palace(m), ziwei.palaces.find((q) => q.index === flow.index).name, m.ganzhi);
  }
});

test('X6：23 點後出生算哪一天——八字、紫微照排盤設定，稱骨固定算當天；字跟著設定換，和排出來的盤同一天', () => {
  const day = D(8, 15, 1990);
  const next = addDays(day, 1);
  const SECT = { 1: ['算隔天', next], 2: ['算當天', day] };
  for (const [key, [word, date]] of Object.entries(SECT)) {
    const sect = Number(key);
    assert.match(say('bazi.birth', { sect }), new RegExp(`^23 點後出生${word}`));
    assert.equal(pillar(2, day, 23, 30, sect), pillar(2, date, 12, 0, sect), `八字 ${sect}`);
    assert.match(say('ziwei.birth', { sect }), new RegExp(`23 點後出生${word}`));
    const zw = (d, h, mi) => buildZiwei(at(d, h, mi), { gender: '男', sect }).chineseDate.split(' ')[2];
    assert.equal(zw(day, 23, 30), zw(date, 12, 0), `紫微 ${sect}`);
    assert.match(say('qimen.hour', { sect }), new RegExp(`^23 點後${word}`));
    assert.equal(qimenChart({ ...day, h: 23, mi: 30 }, { sect }).pillars.day, qimenChart({ ...date, h: 12 }, { sect }).pillars.day, `奇門 ${sect}`);
  }
  // 換日只看 23 點：22:59 出生的兩種設定都是當天
  for (const sect of [1, 2]) assert.equal(pillar(2, day, 22, 59, sect), pillar(2, day, 12, 0, sect));
  // 稱骨：晚子時那一格用的是當天的農曆日，兩種設定都一樣
  assert.equal(say('chenggu.birth', { sect: 1 }), '23 點後出生算當天');
  assert.equal(say('chenggu.birth', { sect: 2 }), '23 點後出生算當天');
  const L = solarToLunar(day);
  for (const sect of [1, 2]) {
    const late = hourCandidates({ date: day, time: null, ...TPE }, { sect }).at(-1);
    assert.deepEqual([late.id, late.chenggu.total], ['zi1', chengGu({ yearGanZhi: late.bazi.year, lunarMonth: L.month, lunarDay: L.day, hour: 23 }).total]);
  }
});

test('X6：紫微年分界選立春，只換本命盤；流年照樣正月初一換，那一行兩件事都寫', () => {
  const o = { sect: 1, ziweiYear: 'exact' };
  assert.deepEqual(dateLines(['ziwei.year', 'ziwei.birth'], o), ['紫微・農曆正月初一換年、本命盤改用立春換年、23 點後出生算隔天（排盤設定可改）']);
  assert.doesNotMatch(dateLines(['ziwei.year', 'ziwei.birth'], { sect: 1, ziweiYear: 'normal' })[0], /立春/);
  // 1991/2/10 在立春（2/4）之後、春節（2/15）之前
  const year = (yearDivide) => buildZiwei(at(D(2, 10, 1991)), { gender: '男', yearDivide }).chineseDate.slice(0, 2);
  assert.deepEqual([year('normal'), year('exact')], ['庚午', '辛未']);
  // 流年的起訖不吃這個設定
  assert.equal(flowYearRange.length, 1);
});

test('X6、C8：起卦固定 23 點換日——梅花和六爻同一天、不吃排盤設定，同一筆紀錄什麼時候重算都一樣', () => {
  assert.equal(say('cast.hour', { sect: 1 }), say('cast.hour', { sect: 2 }));
  assert.match(say('cast.hour'), /^23 點後固定算隔天、不跟排盤設定走，存下來的紀錄才能照原樣重算$/);
  const late = { ...D(12, 18), h: 23, mi: 30 };
  const early = { ...D(12, 19), h: 0, mi: 30 };
  const before = { ...D(12, 18), h: 22, mi: 30 };
  const upper = (when) => castByTime(when).calc.upper;
  assert.deepEqual([upper(late) === upper(early), upper(late) === upper(before)], [true, false]);
  const day = (when) => analyzeLiuyao(castByTime(when), { when, topic: 'money' }).day;
  assert.deepEqual([day(late) === day(early), day(late) === day(before)], [true, false]);
  // 帶了 0 點換日的設定也一樣：哪天起卦開始照設定換日，這裡會紅，那一句和舊紀錄都要一起處理
  assert.equal(upper({ ...late, sect: 2 }), upper(late));
  assert.equal(analyzeLiuyao(castByTime(late), { when: late, topic: 'money', sect: 2 }).day, day(late));
});

test('X6：每天的運勢從半夜 0 點換——今天是哪一天照台灣的日期，和 23 點換日的設定無關', () => {
  assert.deepEqual([zoneToday(TPE.tz, Date.UTC(2026, 11, 18, 15, 59)), zoneToday(TPE.tz, Date.UTC(2026, 11, 18, 16, 0))], [D(12, 18), D(12, 19)]);
  for (const id of ['bazi', 'ziwei', 'transit', 'numerology', 'maya', 'sky', 'almanac']) assert.equal(say(`${id}.day`), '每天 0 點換日', id);
  assert.equal(say('daily.day'), '每一家都從半夜 0 點換日');
  // 交叉分析選「一天」：每一家都只有那一天，換日設定兩種都一樣
  for (const id of ['bazi', 'ziwei', 'transit', 'numerology', 'maya', 'sky', 'almanac']) {
    for (const sect of [1, 2]) assert.equal(crossStart(id, 'day', D(12, 18), sect), '2026-12-18', id);
  }
});

test('X6：一個系統併成一段、順序照第一次出現、重複的只寫一次；「排盤設定可改」只講一次；代號寫錯直接丟錯，不靜靜少一句', () => {
  assert.deepEqual(dateLines(['numerology.year', 'bazi.year', 'maya.year', 'bazi.birth', 'bazi.year', 'ziwei.birth'], { sect: 2 }), [
    '生命靈數・國曆 1 月 1 日換年', '八字・立春換年、23 點後出生算當天（排盤設定可改）', '瑪雅・生日換年', '紫微・23 點後出生算當天',
  ]);
  assert.deepEqual(dateLines([]), []);
  for (const bad of ['bazi.years', 'bazi', 'bazi.name', 'tarot.year', 'numerology.birth', 'constructor.name', 'bazi.toString', '__proto__.year', '']) {
    assert.throws(() => dateLines([bad]), /沒有登記的換年換日規則/, bad);
  }
});

test('X6：交叉分析的契約和第二層讀同一張表——換年、換日每個系統都有字；選哪一種期間就列哪一種界線，出生算哪一天只有八字、紫微列', () => {
  for (const id of ['bazi', 'ziwei', 'transit', 'numerology', 'maya', 'sky', 'almanac']) {
    assert.deepEqual(periodRule(id), { yearRule: say(`${id}.year`), dayRule: say(`${id}.day`) }, id);
  }
  const three = (id, o) => ['day', 'month', 'year'].map((t) => crossDates(id, t, o));
  assert.deepEqual(three('bazi', { sect: 2 }), ['每天 0 點換日', '節氣換月', '立春換年'].map((t) => `${t}、23 點後出生算當天（排盤設定可改）`));
  // 瑪雅、生命靈數沒有一個月的看法：那一行不畫
  assert.deepEqual(three('maya'), ['每天 0 點換日', '', '生日換年']);
});

test('X6：畫面每次把依據換成字，都要帶排盤設定——漏帶的話，選了 0 點換日的人會看到「算隔天」', () => {
  const dir = new URL('../js/views/', import.meta.url);
  const calls = readdirSync(dir).filter((f) => f.endsWith('.js')).flatMap((f) => {
    const src = readFileSync(new URL(f, dir), 'utf8');
    return [...src.matchAll(/\b(?:basisText|X\.basisOf)\(/g)].map((m) => {
      let depth = 1;
      let i = m.index + m[0].length;
      const from = i;
      for (; depth > 0; i += 1) depth += { '(': 1, ')': -1 }[src[i]] || 0;
      return [f, src.slice(from, i - 1)];
    });
  });
  assert.ok(calls.length >= 26, `找到 ${calls.length} 處`);
  for (const [f, args] of calls) assert.match(args, /, (?:opts|settings|ctx\.getSettings\(\))$/, `${f}：${args}`);
});
