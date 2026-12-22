// 加總分數旁邊列各系統自己的方向（V2 第 6 輪，X4 的最小做法）：偏財指數、人生時間軸（每年、每月）、工作時間軸、人生專題（逐年）。
// 分數照舊；說法不同的日子、年份，畫面要用的資料一定兩邊都有。人生時間軸和老師解盤講同一年的八字，好壞要同一個說法。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sidesFrom, sidesText, scoreTone, differ } from '../js/core/sides.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { computeMaya } from '../js/core/maya.js';
import { buildReading } from '../js/core/reading.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { oppositeText } from '../js/core/lifeline-texts.js';
import { yearMaster } from '../js/core/master-texts.js';
import { topicContext, buildTopic, TOPIC_LIST } from '../js/core/topics.js';
import { careerTimeline } from '../js/core/career.js';
import { windfallOutlook } from '../js/core/windfall.js';
import { sidesOf, levelOf } from '../js/core/daily.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const RETURNS = { 土星回歸: -1, 木星回歸: 1, 天王星對分: -0.5 };
// 虛構生日：1950～2005 年每五年、每個月 3 日，時辰輪著排
const PEOPLE = [];
for (let y = 1950; y <= 2005; y += 5) for (let m = 1; m <= 12; m += 1) {
  const input = { date: { y, m, d: 3 }, time: { h: (m * 2 + 3) % 24, mi: 10 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const gender = (y + m) % 2 ? '男' : '女';
  const bazi = buildBazi(input, { gender, today: TODAY });
  PEOPLE.push({ id: `${y}/${m}/3`, input, gender, bazi, natal: buildNatal(input) });
}

test('各家的方向：沒有方向的那一家不列；說法不同才組成句子，說法一致等級已經講了', () => {
  assert.deepEqual([0.5, 0, -0.5, 1e-9].map(scoreTone), ['good', 'neutral', 'bad', 'neutral']);
  assert.deepEqual(sidesFrom({ 八字: 'bad', 占星: 'neutral' }), [{ system: '八字', side: '要守' }]);
  assert.equal(sidesText(sidesFrom({ 八字: 'bad', 占星: 'good' })), '八字看要守、占星看順');
  assert.equal(sidesText(sidesFrom({ 八字: 'mixed', 占星: 'good' })), '八字看好壞參半、占星看順');
  assert.equal(sidesText(sidesFrom({ 八字: 'good', 占星: 'good' })), '');
  assert.equal(sidesText(sidesFrom({ 八字: 'good', 占星: 'neutral' })), '');
});

test('人生時間軸：八字和占星說法不同的年份、月份兩邊都列；只有一家看得出方向時不列', () => {
  // 改以前只看得到加總後的等級：八字「注意」＋木星回歸＝「平」
  const seen = { 要守順: 0, 順要守: 0, 好壞參半順: 0, 好壞參半要守: 0, one: 0, month: 0 };
  for (const p of PEOPLE.filter((_, i) => i % 2 === 0)) {
    const L = buildLifeline({ bazi: p.bazi, natal: p.natal, birth: p.input.date, today: TODAY, gender: p.gender });
    for (const y of L.years) {
      const sky = Object.entries(RETURNS).reduce((s, [t, v]) => s + (y.tags.includes(t) ? v : 0), 0);
      const by = Object.fromEntries(y.sides.map((x) => [x.system, x.side]));
      assert.equal(by.占星, sky > 0 ? '順' : sky < 0 ? '要守' : undefined, `${p.id} ${y.year}`);
      const text = sidesText(y.sides);
      if (by.占星 && by.八字 && by.占星 !== by.八字) {
        assert.equal(text, `八字看${by.八字}、占星看${by.占星}`);
        seen[by.八字 + by.占星] += 1;
      } else {
        assert.equal(text, '', `${p.id} ${y.year}`);
        if (by.占星) seen.one += 1;
      }
    }
    // 工作時間軸的衝、穩、守用同一個等級，兩家的方向跟著帶過去（畫面兩邊都列）
    assert.deepEqual(careerTimeline(L.years).map((t) => t.sides), L.years.map((y) => y.sides), p.id);
    for (const m of monthsAhead({ bazi: p.bazi, today: TODAY })) {
      const by = Object.fromEntries(m.sides.map((x) => [x.system, x.side]));
      assert.equal(by.占星, m.notes.some((n) => n.text.startsWith('水星逆行')) ? '要守' : undefined);
      if (by.占星 && by.八字 && by.八字 !== '要守') { assert.ok(differ(m.sides)); seen.month += 1; }
    }
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `${k} 沒有測到`);
});

test('人生時間軸和老師解盤講同一年的八字，好壞同一個說法', () => {
  const WORD = { good: '順', mixed: '好壞參半', bad: '要守' };
  const seen = new Set();
  for (const p of PEOPLE.filter((_, i) => i % 3 === 0)) {
    const y = buildLifeline({ bazi: p.bazi, natal: p.natal, birth: p.input.date, today: TODAY, gender: p.gender }).years.find((x) => x.year === TODAY.y);
    const r = buildReading({ natal: p.natal, bazi: p.bazi, ziwei: null, birth: p.input.date, maya: computeMaya(p.input.date), today: TODAY, gender: p.gender });
    const own = y.sides.find((x) => x.system === '八字');
    assert.equal(own && own.side, WORD[r.signals.year.find((s) => s.system === '八字').tone], p.id);
    seen.add(own && own.side);
  }
  assert.ok(seen.has('順') && seen.has('好壞參半') && seen.has('要守'));
});

test('人生專題：八字和紫微方向相反的年份，逐年看標得出兩家；列進「旺」「要守」的那一點，為什麼也寫兩家', () => {
  const table = yearMutagenTable();
  let split = 0;
  let named = 0;
  for (const p of PEOPLE.filter((_, i) => i % 4 === 0)) {
    const ziwei = buildZiwei(p.input, { gender: p.gender, at: TODAY });
    const reading = buildReading({ natal: p.natal, bazi: p.bazi, ziwei, birth: p.input.date, maya: computeMaya(p.input.date), today: TODAY, gender: p.gender });
    const C = topicContext({ bazi: p.bazi, ziwei, natal: p.natal, reading, gender: p.gender, today: TODAY, table, lifePath: reading.lifePathNumber });
    for (const { id } of TOPIC_LIST) {
      const m = buildTopic(id, C);
      const because = m.points.map((x) => x.because).join('\n');
      for (const y of m.years.all) {
        // 八字說的、紫微說的混在同一份「為什麼」裡：紫微的每一項都寫「流年化…」「流年命宮…」「流年祿權科…」
        const zw = y.why.filter((t) => /^流年(化|命宮|祿)/.test(t));
        if (!zw.length) assert.ok(!y.sides.some((x) => x.system === '紫微'), `${p.id} ${id} ${y.year}`);
        if (!differ(y.sides)) continue;
        split += 1;
        assert.ok(zw.length && zw.length < y.why.length, `${p.id} ${id} ${y.year}：${y.why.join('、')}`);
        if (![...m.years.good, ...m.years.care].includes(y)) continue;
        named += 1;
        assert.ok(because.includes(`${y.why.join('、')}，${sidesText(y.sides)}`), `${p.id} ${id} ${y.year}`);
      }
    }
  }
  assert.ok(split > 30 && named > 3, `${split}／${named}`);
});

test('偏財七天：每一天列各系統自己的方向，天生的偏財緣每天都一樣、不列；星座照財運分數的等級', () => {
  const words = new Set();
  let split = 0;
  for (const p of PEOPLE.filter((_, i) => i % 6 === 0)) {
    const { list } = windfallOutlook(TODAY, 7, { bazi: p.bazi, signIndex: p.natal.sun.sign, birth: p.input.date });
    for (const d of list) {
      const s = sidesOf(d, '獅子座');
      assert.deepEqual(s.map((t) => t.split(' ')[0]), ['八字', '獅子座', '生命靈數']);
      // 分數從依據那一句讀：兩邊拿同一個欄位比，欄位寫錯也會過
      const star = levelOf(Number(/財運 (\d+) 分/.exec(d.parts.find((x) => x.system === '星座').text)[1])).level;
      assert.equal(s[1].split(' ')[1], { 大吉: '順', 小吉: '順', 平: '普通', 宜守: '要守' }[star]);
      const day = d.parts.find((x) => x.system === '八字').delta;
      assert.equal(s[0].split(' ')[1], day > 1 ? '順' : day < -1 ? '要守' : '普通');
      for (const t of s) words.add(t.split(' ')[1]);
      if (s.some((t) => t.endsWith('順')) && s.some((t) => t.endsWith('要守'))) split += 1;
    }
  }
  assert.deepEqual([...words].sort(), ['要守', '順', '普通'].sort());
  assert.ok(split > 20, '相反的日子要測得到');
});

test('流年老師卡：今年八字和占星說法不同，斷語補另一邊、「為什麼」列兩家；一致時一字不變；最長的斷語不超過 90 字', () => {
  const y = (bazi, sky, tags) => ({ sides: sidesFrom({ 八字: bazi, 占星: sky }), tags });
  assert.equal(oppositeText(y('bad', 'good', ['木星回歸'])), '八字看要守、12 年一次的機會年看順：機會接，步子放小。');
  assert.equal(oppositeText(y('good', 'bad', ['土星回歸'])), '八字看順、29 年一次的大整理看要守：責任先扛好。');
  assert.equal(oppositeText(y('mixed', 'bad', ['天王星對分'])), '八字看好壞參半、中年轉變看要守：想換先試一點。');
  assert.equal(oppositeText(y('good', 'good', ['木星回歸'])), '');
  assert.equal(oppositeText(y('good', 'neutral', [])), '');
  const base = { name: '王小明', year: 2026, animal: '馬', zodiacZhi: '午', taisui: ['值太歲', '刑太歲'], goodYears: [2028, 2031], hardMonths: ['3/5～4/3'], birthYear: 1990, ahead: true };
  for (const level of ['順', '小順', '平', '注意', '小心']) for (const life of ['young', 'work', 'old']) {
    const plain = yearMaster({ ...base, level, life });
    for (const own of ['good', 'mixed', 'bad']) for (const [sky, tag] of [['good', '木星回歸'], ['bad', '土星回歸'], ['bad', '天王星對分']]) {
      const one = y(own, sky, [tag]);
      const m = yearMaster({ ...base, level, life, opposite: oppositeText(one), sides: sidesText(one.sides) });
      if (own === sky) { assert.deepEqual(m, plain); continue; }
      assert.equal(m.verdict, plain.verdict + oppositeText(one));
      assert.ok(m.points[0].because.endsWith(`（${sidesText(one.sides)}）。`), m.points[0].because);
      assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2026 }), [], `${level} ${life} ${own} ${tag}`);
    }
  }
});
