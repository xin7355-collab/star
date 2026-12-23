// 一天、一個月、一年的答案怎麼算出來（js/core/verdict.js、verdict-span.js）：一天看八字流日＋占星行運，一個月、一年看八字＋紫微。
// 不拿程式自己的輸出當答案：行運用「每 20 分鐘取一次位置、看哪一刻跨過去」另外算一次，紫微流年流月和 iztro 逐月比。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PEOPLE, chartsOf, crowd, TZ } from './helpers/people.js';
import { baziDay, skyDay, verdictOfDay } from '../js/core/verdict.js';
import { flowAt, verdictOfYear, verdictOfMonth } from '../js/core/verdict-span.js';
import { itemText, countText } from '../js/core/verdict-texts.js';
import { LEVELS, whyOf } from '../js/core/levels.js';
import { bodyLongitude } from '../js/core/astro.js';
import { buildNatal } from '../js/core/natal.js';
import { localToUtcLenient, zoneToday } from '../js/core/tz.js';
import { addDays, isoDate } from '../js/core/date.js';
import { yearGanZhi, liunian } from '../js/core/bazi.js';
import { yearWarnings, monthWarnings, toneSumOf } from '../js/core/warnings.js';
import { buildZiwei, flowYearRange } from '../js/core/ziwei.js';
import { monthsAhead } from '../js/core/lifeline.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const of = (who) => ({ ...PEOPLE[who], ...chartsOf(PEOPLE[who], TODAY) });
const MING = of('王小明');
const JIE = of('阿傑');

test('一天的加減，逐條對得出來：王小明（庚午年壬子日生，喜木火、忌金水）2026/12/22 庚午日', () => {
  const v = verdictOfDay(TODAY, MING);
  // 庚屬金是忌神 -1、午屬火是喜用 +1、午沖日柱的子 -1；沖的不是生肖（午年生），不列沖生肖
  assert.deepEqual(v.sides[0].items, [{ k: '天干', wx: '金', v: -1 }, { k: '地支', wx: '火', v: 1 }, { k: '沖日支', v: -1 }]);
  assert.deepEqual([v.sides[0].dir, v.sides[0].score], ['bad', -1]);
  // 占星：月亮這一天和上升點四分相（-2），也和月亮、金星、木星、天頂成順的角度，加起來 1.75 沒到 2，好壞都有
  assert.deepEqual(v.sides[1].items.map((x) => `${x.body} ${x.point} ${x.angle} ${x.v}`), ['Moon ASC 90 -2', 'Moon Moon 0 1', 'Moon Venus 60 1', 'Moon Jupiter 60 1', 'Moon MC 0 0.75']);
  assert.deepEqual([v.sides[1].dir, v.sides[1].mixed, v.sides[1].score], ['flat', true, 1.75]);
  assert.deepEqual([v.level, v.sure, whyOf(v)], ['偏守', 'mid', '八字看要守，占星好壞參半']);
  // 12/28 丙子日：子沖生肖的午，要另外扣
  const zodiac = baziDay({ y: 2026, m: 12, d: 28 }, MING.bazi);
  assert.deepEqual(zodiac.items.map((x) => [x.k, x.v]), [['天干', 1], ['地支', -1], ['沖生肖', -1]]);
});

test('固定樣本：三個人接下來 7 天的答案（改了判法這裡會紅，要連同 docs/DECISIONS.md 一起改）', () => {
  const WANT = {
    王小明: '偏守 平 平 偏守 順 平 偏守',
    阿傑: '平 平 偏順 偏順 偏守 偏守 偏順',
    林小美: '偏順 偏順 平 偏順 平 守 偏順',
  };
  for (const [who, want] of Object.entries(WANT)) {
    const p = of(who);
    assert.equal(Array.from({ length: 7 }, (_, i) => verdictOfDay(addDays(TODAY, i), p).level).join(' '), want, who);
  }
  // 12/24 王小明八字看要守、占星看順：兩家說相反是「平、把握低」，不是「沒有明顯的好壞」
  const split = verdictOfDay({ y: 2026, m: 12, d: 24 }, MING);
  assert.deepEqual([split.level, split.sure, split.flat, whyOf(split)], ['平', 'low', 'split', '八字看要守，占星看順']);
});

test('占星的一天：和「每 20 分鐘取一次位置，看哪一刻跨過那個角度」另外算的一模一樣（20 人 × 5 天）', () => {
  const ANGLES = [0, 60, 90, 120, 180, 240, 270, 300];
  const off = (a, b) => ((a - b + 540) % 360) - 180;
  let hits = 0;
  for (let i = 0; i < 5; i += 1) {
    const date = addDays(TODAY, i * 11);
    const [from, to] = [date, addDays(date, 1)].map((d) => localToUtcLenient({ ...d, h: 0, mi: 0 }, TZ));
    const track = Object.fromEntries(['Moon', 'Sun', 'Venus', 'Mars'].map((b) => [b, Array.from({ length: 73 }, (_, k) => bodyLongitude(b, from + ((to - from) * k) / 72))]));
    for (let k = 0; k < 20; k += 1) {
      const p = { ...crowd(k * 3), ...chartsOf(crowd(k * 3), TODAY) };
      const points = { ...Object.fromEntries(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((b) => [b, p.natal.positions[b].lon])), ASC: p.natal.angles.ASC, MC: p.natal.angles.MC };
      const want = [];
      for (const [body, lons] of Object.entries(track)) {
        for (const [point, lon] of Object.entries(points)) {
          for (const deg of ANGLES) {
            // 差距從負的變正的（或反過來）而且很小，就是跨過去了；差 180 度附近的變號不算
            const gap = lons.map((x) => off(x, lon + deg));
            if (gap.some((g, n) => n && Math.abs(g) < 5 && Math.abs(gap[n - 1]) < 5 && Math.sign(g) !== Math.sign(gap[n - 1]))) want.push(`${body} ${point} ${Math.min(deg, 360 - deg)}`);
          }
        }
      }
      const got = skyDay(date, p.natal, TZ).items.map((x) => `${x.body} ${x.point} ${x.angle}`);
      assert.deepEqual([...got].sort(), want.sort(), `${p.who} ${isoDate(date)}`);
      hits += got.length;
    }
  }
  assert.ok(hits > 250, `只比到 ${hits} 條`);
});

test('一天從台灣的半夜起算，不看出生地的時區：在紐約出生的人，今天和台灣每一頁是同一天', () => {
  const natal = buildNatal({ date: PEOPLE.王小明.date, time: PEOPLE.王小明.time, tz: 'America/New_York', place: { lat: 40.7, lon: -74 }, fold: null });
  let differ = 0;
  for (let i = 0; i < 10; i += 1) {
    const date = addDays(TODAY, i);
    const got = verdictOfDay(date, { natal }).sides[0];
    assert.deepEqual(got.items, skyDay(date, natal, 'Asia/Taipei').items, isoDate(date));
    if (JSON.stringify(got.items) !== JSON.stringify(skyDay(date, natal, 'America/New_York').items)) differ += 1;
  }
  assert.ok(differ > 0, '兩地的一天差 13 小時，照紐約的半夜切會碰到不同的角度，這一題才分得出來');
  // 台灣時間半夜 12 點 5 分已經是 12/23，看的就是 12/23
  assert.deepEqual(zoneToday('Asia/Taipei', Date.UTC(2026, 11, 22, 16, 5)), { y: 2026, m: 12, d: 23 });
});

test('沒有出生時間：月亮、上升、天頂位置看不準，不拿來算；門檻跟著降到 1.5 分', () => {
  assert.equal(JIE.natal.mode === 'timed', false);
  let day15 = 0;
  for (let i = 0; i < 60; i += 1) {
    const s = skyDay(addDays(TODAY, i), JIE.natal, TZ);
    for (const x of s.items) assert.ok(!['Moon', 'ASC', 'MC'].includes(x.point), `${i} ${x.point}`);
    assert.equal(s.dir, s.score >= 1.5 ? 'good' : s.score <= -1.5 ? 'bad' : 'flat', `第 ${i} 天 ${s.score} 分`);
    const full = skyDay(addDays(TODAY, i), MING.natal, TZ);
    assert.equal(full.dir, full.score >= 2 ? 'good' : full.score <= -2 ? 'bad' : 'flat', `有時間的第 ${i} 天 ${full.score} 分`);
    if (Math.abs(s.score) === 1.5) day15 += 1;
  }
  assert.ok(day15 > 0, '60 天裡要碰到剛好 1.5 分的日子，門檻才測得到');
});

test('紫微的流年、流月：本命盤直接推的命宮、干支、四化，和 iztro 逐月排的一樣（12 人 × 24 個月）', () => {
  for (let k = 0; k < 12; k += 1) {
    const c = crowd(k * 6 + 1);
    const p = { ...c, ...chartsOf(c, TODAY) };
    for (const year of [2026, 2027]) {
      const z = buildZiwei(p.input, { gender: c.gender, flows: flowYearRange({ y: year, m: 6, d: 1 }) });
      const y = flowAt(p.ziwei, yearGanZhi(year));
      assert.equal(p.ziwei.palaces.find((q) => q.index === y.index).branch, yearGanZhi(year)[1], `${year} 流年的命宮在太歲宮`);
      // 閏月和前一個月同一個月建，比第一次出現的那個
      const months = [...new Map(z.flows.months.map((m) => [m.stemBranch, m])).values()];
      assert.equal(months.length, 12);
      for (const m of months) {
        const f = flowAt(p.ziwei, yearGanZhi(year), m.stemBranch);
        assert.deepEqual([f.index, f.stemBranch, f.mutagen], [m.index, m.stemBranch, m.mutagen], `${c.who} ${year} ${m.label}`);
      }
    }
  }
});

test('一年、一個月：預警已經算過就用傳進來的，答案一樣；沒有紫微（沒填時間或性別）最多到偏順、偏守', () => {
  const seen = new Set();
  for (const p of [MING, of('林小美'), of('阿嬤')]) {
    for (let year = 2026; year < 2036; year += 1) {
      const [ln] = liunian(p.bazi, [year]);
      const warnings = yearWarnings(p.bazi, ln, { toneSum: toneSumOf(ln) });
      assert.deepEqual(verdictOfYear(year, { ...p, ln, warnings }), verdictOfYear(year, p));
      const alone = verdictOfYear(year, { bazi: p.bazi });
      assert.equal(alone.sides.length, 1);
      assert.ok(['偏順', '平', '偏守'].includes(alone.level), alone.level);
      seen.add(verdictOfYear(year, p).level);
    }
    for (const m of monthsAhead({ ...p, today: TODAY })) {
      assert.deepEqual(verdictOfMonth(m, { ...p, warnings: monthWarnings(p.bazi, m) }).level, verdictOfMonth(m, p).level);
      assert.notEqual(verdictOfMonth(m, { bazi: p.bazi }).sure, 'high', '只有一家，把握不會是高');
    }
  }
  assert.equal(seen.size, LEVELS.length, [...seen].join());
});

test('固定樣本：王小明 2026～2035 每一年；立春那天起算新的一年，1 月的月份還是上一年', () => {
  assert.equal(Array.from({ length: 10 }, (_, i) => verdictOfYear(2026 + i, MING).level).join(' '), '偏守 偏順 守 偏守 偏守 偏守 平 守 平 順');
  const months = monthsAhead({ ...MING, today: { y: 2027, m: 1, d: 20 }, months: 2 });
  assert.deepEqual(months.map((m) => [isoDate(m.start), m.ganzhi]), [['2027-01-05', '辛丑'], ['2027-02-04', '壬寅']]);
  // 辛丑月在丙午年、壬寅月（立春起）在丁未年：紫微各用那一年的斗君
  const index = (m, gz) => flowAt(MING.ziwei, gz, m.ganzhi).index;
  for (const [m, gz] of [[months[0], '丙午'], [months[1], '丁未']]) {
    const reading = verdictOfMonth(m, MING).sides.find((s) => s.system === '紫微').reading;
    assert.equal(reading.palace, MING.ziwei.palaces.find((q) => q.index === index(m, gz)).name, m.ganzhi);
  }
});

test('加減寫成看得懂的字：行運寫哪顆星碰到哪個點，四化寫哪顆星進命宮；項目多時只寫份量最重的三條', () => {
  const v = verdictOfDay(TODAY, MING);
  assert.equal(countText(v.sides[0]), '順的有地支屬火（喜用）；要小心的有天干屬金（忌神）、沖日支。加減後看要守。');
  assert.equal(countText(v.sides[1]), '順的有月亮和你的本命月亮成合相、月亮和你的本命金星成六分相、月亮和你的本命木星成六分相等 4 項；要小心的有月亮和你的本命上升點成四分相。加減後好壞參半。');
  assert.equal(itemText(v.sides[1].items[0], '媽媽'), '月亮和媽媽的本命上升點成四分相');
  assert.equal(itemText({ k: '化忌', star: '太陽', v: -1 }), '化忌（太陽）進命宮');
  assert.equal(itemText({ k: '天干', wx: '土', v: 0 }), '天干屬土（不好也不壞）');
  assert.equal(countText({ items: [], dir: 'flat', mixed: false }), '沒有明顯順或要小心的地方。');
});
