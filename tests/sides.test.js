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
import { yearMaster } from '../js/core/master-texts.js';
import { topicContext, buildTopic, TOPIC_LIST } from '../js/core/topics.js';
import { careerTimeline } from '../js/core/career.js';
import { windfallOutlook, windfallSides } from '../js/core/windfall.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { verdictOfYear, verdictOfMonth } from '../js/core/verdict-span.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const RETURNS = { 土星回歸: -1, 木星回歸: 1, 天王星對分: -1 };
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

test('人生時間軸：八字、紫微、占星說法不同的年份、月份每一家都列；等級只看八字和紫微，占星照列不影響；紫微憑哪一條寫得出來', () => {
  const SIDE = { good: '順', bad: '要守' };
  const seen = { 八字紫微相反: 0, 占星相反: 0, 一致: 0, 紫微有理由: 0, 月相反: 0, 月紫微有理由: 0 };
  for (const p of PEOPLE.filter((_, i) => i % 2 === 0)) {
    const ziwei = buildZiwei(p.input, { gender: p.gender, at: TODAY });
    const L = buildLifeline({ bazi: p.bazi, ziwei, natal: p.natal, birth: p.input.date, today: TODAY, gender: p.gender });
    const plain = buildLifeline({ bazi: p.bazi, ziwei, birth: p.input.date, today: TODAY, gender: p.gender });
    for (const [i, y] of L.years.entries()) {
      const sky = Object.entries(RETURNS).reduce((s, [t, v]) => s + (y.tags.includes(t) ? v : 0), 0);
      const by = Object.fromEntries(y.sides.map((x) => [x.system, x.side]));
      if (Math.abs(sky) >= 1) assert.equal(by.占星, sky > 0 ? '順' : '要守', `${p.id} ${y.year}`);
      assert.equal(y.level, plain.years[i].level, `${p.id} ${y.year}：占星不影響等級`);
      const v = verdictOfYear(y.year, { bazi: p.bazi, ziwei });
      assert.equal(y.level, v.level);
      const zw = v.sides.find((x) => x.system === '紫微');
      assert.equal(by.紫微, zw.mixed ? '好壞參半' : SIDE[zw.dir], `${p.id} ${y.year}`);
      const note = y.events.filter((e) => e.system === '紫微');
      assert.equal(note.length, zw.items.length ? 1 : 0, `${p.id} ${y.year}`);
      if (note.length) { seen.紫微有理由 += 1; for (const x of zw.items) assert.ok(note[0].text.includes(`${x.k}（${x.star}）`), note[0].text); }
      const text = sidesText(y.sides);
      if (new Set(Object.values(by)).size > 1) {
        assert.equal(text, ['八字', '紫微', '占星'].filter((k) => by[k]).map((k) => `${k}看${by[k]}`).join('、'));
        if (v.flat === 'split') seen.八字紫微相反 += 1;
        if (by.占星) seen.占星相反 += 1;
      } else { assert.equal(text, '', `${p.id} ${y.year}`); seen.一致 += 1; }
    }
    // 工作時間軸的衝、穩、守用同一個等級，各家的方向跟著帶過去（畫面每一家都列）
    assert.deepEqual(careerTimeline(L.years).map((t) => t.sides), L.years.map((y) => y.sides), p.id);
    for (const m of monthsAhead({ bazi: p.bazi, ziwei, today: TODAY })) {
      const v = verdictOfMonth({ start: m.start, ganzhi: m.ganzhi }, { bazi: p.bazi, ziwei });
      assert.equal(m.level, v.level);
      const items = v.sides.find((x) => x.system === '紫微').items;
      const note = m.notes.filter((n) => n.text.startsWith('紫微：'));
      assert.equal(note.length, items.length ? 1 : 0);
      seen.月紫微有理由 += note.length;
      if (v.flat === 'split') { assert.ok(differ(m.sides)); seen.月相反 += 1; }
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

test('偏財七天：每一天列各項自己的方向，天生的偏財緣每天都一樣、不列；「這一天」直接寫運勢的等級', () => {
  const words = new Set();
  let split = 0;
  for (const p of PEOPLE.filter((_, i) => i % 6 === 0)) {
    const { list } = windfallOutlook(TODAY, 7, { bazi: p.bazi, natal: p.natal, birth: p.input.date });
    for (const d of list) {
      const s = windfallSides(d);
      assert.deepEqual(s.map((t) => t.split(' ')[0]), ['八字', '生命靈數', '這一天']);
      // 等級從依據那一句讀：兩邊拿同一個欄位比，欄位寫錯也會過
      const level = /你的這一天「(.+?)」/.exec(d.parts.find((x) => x.system === '當天').text)[1];
      assert.equal(level, verdictOfDay(d.date, { bazi: p.bazi, natal: p.natal }).level);
      assert.equal(s[2].split(' ')[1], level);
      const day = d.parts.find((x) => x.system === '八字').delta;
      assert.equal(s[0].split(' ')[1], day > 1 ? '順' : day < -1 ? '要守' : '普通');
      for (const t of s.slice(0, 2)) words.add(t.split(' ')[1]);
      if (s.some((t) => / (偏?順)$/.test(t)) && s.some((t) => / (要守|偏?守)$/.test(t))) split += 1;
    }
  }
  assert.deepEqual([...words].sort(), ['要守', '順', '普通'].sort());
  assert.ok(split > 20, '相反的日子要測得到');
});

test('流年老師卡：平的三種（兩家說相反、好壞都有、沒有明顯的好壞）斷語不同；為什麼寫八字和紫微各怎麼看；沒有紫微就不提；都過口吻檢查', () => {
  const base = { name: '王小明', year: 2026, animal: '馬', zodiacZhi: '午', taisui: ['值太歲', '刑太歲'], goodYears: [2028, 2031], hardMonths: ['3/5～4/3'], goodMonths: ['5/5～6/4', '9/7～10/7'], birthYear: 1990, ahead: true };
  const WHY = { split: '八字看順，紫微看要守', mixed: '八字好壞參半，紫微沒有明顯的好壞', calm: '八字、紫微都沒有明顯的好壞' };
  for (const life of ['tot', 'young', 'work', 'old']) {
    const flat = Object.keys(WHY).map((k) => yearMaster({ ...base, level: '平', life, flat: k, why: WHY[k], ziwei: true }));
    // 兩家說相反、好壞都有：不能寫成「平穩年」
    assert.match(flat[0].verdict, /好壞都有/);
    assert.equal(flat[0].verdict, flat[1].verdict);
    assert.match(flat[2].verdict, /平穩年/);
    for (const [i, m] of flat.entries()) {
      assert.ok(m.points[0].because.endsWith(`和紫微（流年四化）：${WHY[Object.keys(WHY)[i]]}。`), m.points[0].because);
      assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2026 }), [], `平 ${life} ${i}`);
    }
    for (const [level, why] of [['順', '八字、紫微都看順'], ['偏順', '八字看順，紫微沒有明顯的好壞'], ['偏守', '八字看要守，紫微沒有明顯的好壞'], ['守', '八字、紫微都看要守']]) {
      const m = yearMaster({ ...base, level, life, flat: null, why, ziwei: true });
      assert.ok(m.points[0].because.includes(why));
      assert.ok(m.points.some((p) => p.claim === '最要守：國曆 3/5～4/3') && m.points.some((p) => p.claim === '最順：國曆 5/5～6/4、9/7～10/7'));
      assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2026 }), [], `${level} ${life}`);
      const alone = yearMaster({ ...base, level, life, flat: null, why: why.split('，')[0], ziwei: false });
      assert.doesNotMatch(alone.points.map((p) => p.because).join(''), /和紫微|八字、紫微看/);
    }
  }
});
