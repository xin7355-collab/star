import test from 'node:test';
import assert from 'node:assert/strict';
import { astro } from '../vendor/iztro.js';
import { buildZiwei, flowMonthRange, flowYearRange, timeIndexOf, FLOW_MAX_DAYS, yearMutagenTable, iztroMutagenTable, KNOWN_TABLES } from '../js/core/ziwei.js';
import { ZIWEI_SCHOOLS, ZIWEI_YEARS } from '../js/core/schools.js';
import { solarToLunar } from '../js/core/calendar.js';
import { addDays } from '../js/core/date.js';
import { flowReading, dayMarks, palaceLabel } from '../js/core/ziwei-flow.js';
import { rotateZiwei } from '../js/core/reading.js';

const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const at = (y, m, d) => ({ y, m, d });
const birth = (date, h, mi = 0) => ({ date, time: { h, mi }, tz: 'Asia/Taipei', place: null });
const flowsOf = (input, gender, range, extra = {}) => buildZiwei(input, { gender, flows: range, ...extra });

test('流月照《紫微斗數全書》〈安斗君訣〉：流年太歲宮起正月、逆數到生月、再起子時順數到生時＝斗君（流年正月），之後一月一宮', () => {
  // 測試自己照原文一步一步算（不呼叫 iztro 的 horoscope），和程式的流月比：iztro 換版改了算法會在這裡抓到
  const cases = [
    { input: birth(at(1990, 8, 15), 6, 20), gender: '男' }, // 農曆六月、卯時
    { input: birth(at(1985, 2, 3), 23, 30), gender: '女' }, // 晚子時（算隔天、子時）
    { input: birth(at(2023, 3, 25), 14, 0), gender: '男' }, // 閏二月初四：十五日以前算二月
    { input: birth(at(2023, 4, 10), 9, 0), gender: '女' }, // 閏二月二十：十六以後算三月
    { input: birth(at(1977, 12, 30), 1, 10), gender: '女' }, // 十一月二十、丑時
  ];
  for (const { input, gender } of cases) {
    const lunarYear = solarToLunar(at(2026, 6, 1)).year;
    const z = flowsOf(input, gender, flowYearRange(at(2026, 6, 1)));
    assert.equal(z.ok, true);
    const { date, time } = input;
    const day = time.h === 23 ? addDays(date, 1) : date;
    const L = solarToLunar(day);
    const birthMonth = L.month + (L.isLeap && L.day > 15 ? 1 : 0);
    const hour = Math.floor((time.h + 1) / 2) % 12;
    const taisui = z.palaces.find((p) => p.branch === ZHI[(((lunarYear - 4) % 12) + 12) % 12]).index;
    const doujun = (((taisui - (birthMonth - 1) + hour) % 12) + 12) % 12;
    assert.equal(z.flows.months.length, 12, `${date.y}/${date.m}/${date.d}：2026 年沒有閏月，正月到十二月 12 個流月`);
    for (const m of z.flows.months) {
      assert.equal(m.index, (doujun + m.month - 1) % 12, `${date.y}/${date.m}/${date.d} 生、流月${m.label}`);
      assert.equal(m.yearly.index, taisui, '流年命宮在太歲宮');
    }
  }
});

test('流日：從流月宮起初一順行；宮位、干支、四化逐日和 iztro 的 horoscope() 一樣（含閏六月、大雪、春節前後）', () => {
  const input = birth(at(1990, 8, 15), 6, 20);
  const chart = astro.bySolar('1990-8-15', timeIndexOf(6), '男', true, 'zh-TW');
  for (const range of [{ from: at(2025, 6, 20), to: at(2025, 9, 25) }, { from: at(2026, 11, 25), to: at(2027, 2, 10) }]) {
    const z = flowsOf(input, '男', range);
    for (const d of z.flows.days) {
      const hs = chart.horoscope(`${d.date.y}-${d.date.m}-${d.date.d}`, 6);
      const label = `${d.date.y}/${d.date.m}/${d.date.d}`;
      assert.equal(d.index, hs.daily.index, `${label} 流日宮`);
      assert.equal(d.stemBranch, `${hs.daily.heavenlyStem}${hs.daily.earthlyBranch}`, `${label} 流日干支`);
      assert.deepEqual(d.mutagen, hs.daily.mutagen, `${label} 流日四化`);
      const m = z.flows.months.find((x) => x.key === d.monthKey);
      assert.equal(m.index, hs.monthly.index, `${label} 流月宮`);
      assert.equal(m.stemBranch, `${hs.monthly.heavenlyStem}${hs.monthly.earthlyBranch}`, `${label} 流月干支`);
    }
  }
});

test('流月看農曆月、初一換月：12/7 大雪、12/8 還是十月（己亥），12/9 十一月初一才換庚子；四化跟著流月天干', () => {
  const z = flowsOf(birth(at(1990, 8, 15), 6, 20), '男', { from: at(2026, 12, 1), to: at(2026, 12, 31) });
  const months = z.flows.months.map((m) => ({ label: m.label, from: m.from, to: m.to, stemBranch: m.stemBranch, mutagen: m.mutagen }));
  assert.deepEqual(months, [
    { label: '農曆十月', from: at(2026, 11, 9), to: at(2026, 12, 8), stemBranch: '己亥', mutagen: ['武曲', '貪狼', '天梁', '文曲'] },
    { label: '農曆十一月', from: at(2026, 12, 9), to: at(2027, 1, 7), stemBranch: '庚子', mutagen: ['太陽', '武曲', '太陰', '天同'] },
  ]);
  const byDate = (d) => z.flows.days.find((x) => x.date.d === d);
  assert.equal(byDate(7).monthKey, '2026-10');
  assert.equal(byDate(8).monthKey, '2026-10');
  assert.equal(byDate(9).monthKey, '2026-11');
  assert.equal(z.flows.days.length, 31);
  assert.equal(byDate(6).stemBranch, '甲寅');
  assert.deepEqual(byDate(6).mutagen, ['廉貞', '破軍', '武曲', '太陽']);
});

test('閏月以十五日為界：閏六月初一到十五算六月、十六以後算七月；上半月另附照《全書》整個閏月算下個月的流月', () => {
  const z = flowsOf(birth(at(1990, 8, 15), 6, 20), '男', flowYearRange(at(2025, 8, 1)));
  assert.deepEqual(z.flows.months.map((m) => m.label), ['農曆正月', '農曆二月', '農曆三月', '農曆四月', '農曆五月', '農曆六月（含閏六月上半）',
    '農曆七月（含閏六月下半）', '農曆八月', '農曆九月', '農曆十月', '農曆十一月', '農曆十二月']);
  const six = z.flows.months[5];
  const seven = z.flows.months[6];
  assert.deepEqual([six.from, six.to, six.stemBranch], [at(2025, 6, 25), at(2025, 8, 8), '癸未']);
  assert.deepEqual([seven.from, seven.to, seven.stemBranch], [at(2025, 8, 9), at(2025, 9, 21), '甲申']);
  assert.deepEqual(six.leapAlt, { from: at(2025, 7, 25), to: at(2025, 8, 8), index: seven.index, stemBranch: '甲申', mutagen: seven.mutagen });
  assert.equal(seven.leapAlt, null);
  assert.equal(z.flows.months.filter((m) => m.leapAlt).length, 1, '只有含閏月上半的那個流月有對照');
  const day = (m, d) => z.flows.days.find((x) => x.date.m === m && x.date.d === d);
  assert.deepEqual([day(7, 25).lunar, day(7, 25).monthKey, day(7, 25).leapHead], [{ year: 2025, month: 6, day: 1, isLeap: true }, '2025-6', true]);
  assert.deepEqual([day(7, 24).lunarText, day(7, 25).lunarText, day(8, 9).lunarText], ['六月三十', '閏六月初一', '閏六月十六']);
  assert.deepEqual([day(8, 8).lunar.day, day(8, 8).monthKey, day(8, 8).leapHead], [15, '2025-6', true]);
  assert.deepEqual([day(8, 9).lunar.day, day(8, 9).monthKey, day(8, 9).leapHead], [16, '2025-7', false]);
  assert.deepEqual([day(7, 24).monthKey, day(7, 24).leapHead], ['2025-6', false]);
});

test('期間：流月、流年從哪天到哪天（閏月的流月跨兩段）；超過上限或頭尾顛倒直接報錯', () => {
  assert.deepEqual(flowMonthRange(at(2026, 12, 6)), { from: at(2026, 11, 9), to: at(2026, 12, 8) });
  assert.deepEqual(flowMonthRange(at(2026, 12, 9)), { from: at(2026, 12, 9), to: at(2027, 1, 7) });
  assert.deepEqual(flowMonthRange(at(2025, 7, 30)), { from: at(2025, 6, 25), to: at(2025, 8, 8) });
  assert.deepEqual(flowMonthRange(at(2025, 8, 9)), { from: at(2025, 8, 9), to: at(2025, 9, 21) });
  assert.deepEqual(flowYearRange(at(2026, 12, 6)), { from: at(2026, 2, 17), to: at(2027, 2, 5) });
  assert.deepEqual(flowYearRange(at(2026, 2, 16)), { from: at(2025, 1, 29), to: at(2026, 2, 16) });
  const input = birth(at(1990, 8, 15), 6, 20);
  assert.throws(() => flowsOf(input, '男', { from: at(2026, 1, 1), to: addDays(at(2026, 1, 1), FLOW_MAX_DAYS) }), RangeError);
  assert.throws(() => flowsOf(input, '男', { from: at(2026, 1, 2), to: at(2026, 1, 1) }), RangeError);
  assert.equal(flowsOf(input, '男', { from: at(2026, 1, 1), to: addDays(at(2026, 1, 1), FLOW_MAX_DAYS - 1) }).flows.days.length, FLOW_MAX_DAYS);
  assert.equal(buildZiwei(input, { gender: '男' }).flows, null, '沒要流月流日就不算');
});

test('排流月流日不會把這次的派別設定提早改回預設（中州派的雜曜和不排流月時一樣）', () => {
  const input = birth(at(1990, 8, 15), 6, 20);
  const adj = (z) => z.palaces.map((p) => p.adjective.join('、'));
  const plain = buildZiwei(input, { gender: '男', school: 'zhongzhou' });
  const withFlows = buildZiwei(input, { gender: '男', school: 'zhongzhou', flows: { from: at(2026, 12, 6), to: at(2026, 12, 6) } });
  const def = buildZiwei(input, { gender: '男' });
  assert.notDeepEqual(adj(plain), adj(def), '前提：中州派的雜曜和通行版不同');
  assert.deepEqual(adj(withFlows), adj(plain));
  assert.deepEqual(adj(buildZiwei(input, { gender: '男' })), adj(def), '排完改回預設，不影響下一張盤');
});

// 以下是白話（js/core/ziwei-flow.js）。這張盤（1990-08-15 06:20 男）：命宮辰〔天機、天梁〕、財帛子〔天同、太陰〕、僕役酉〔廉貞、破軍〕
const YEAR_2026 = () => flowsOf(birth(at(1990, 8, 15), 6, 20), '男', flowYearRange(at(2026, 12, 6)));
const dayOf = (z, y, m, d) => z.flows.days.find((x) => x.date.y === y && x.date.m === m && x.date.d === d);
const head = (r) => r.reason.split('：')[0];

test('白話：化忌進這段時間的命宮或本命命宮＝要小心、化祿進去＝比較順、兩個都進兩個都講、都沒進不下結論', () => {
  const z = YEAR_2026();
  const read = (m, d, y = 2026) => flowReading(z, dayOf(z, y, m, d), { unit: '這一天' });
  // 庚日：天同化忌，這天走到財帛宮，天同就在財帛
  assert.deepEqual([read(12, 2).palace, read(12, 2).tone, read(12, 2).reason],
    ['財帛', 'care', '化忌（天同）進到這一天的命宮（本命財帛宮）：這一天做事比較卡、容易多花心力，重要的決定多確認一次。']);
  assert.deepEqual([read(12, 10).tone, head(read(12, 10))], ['care', '化忌（天機）進到本命命宮'], '戊日天機化忌，天機在本命命宮');
  assert.deepEqual([read(12, 4).tone, read(12, 4).reason], ['good', '化祿（天梁）進到本命命宮：這一天事情比較順、容易有收穫，適合主動爭取。']);
  assert.deepEqual([read(12, 16).tone, head(read(12, 16))], ['good', '化祿（廉貞）進到這一天的命宮（本命僕役宮）']);
  assert.deepEqual([read(6, 23).palace, read(6, 23).tone, head(read(6, 23))], ['命宮', 'care', '化忌（天機）進到本命命宮（這一天的命宮也在這裡）']);
  assert.deepEqual([read(2, 17).palace, read(2, 17).tone, head(read(2, 17))], ['命宮', 'good', '化祿（天梁）進到本命命宮（這一天的命宮也在這裡）']);
  // 乙日走到財帛：化忌太陰進這天的命宮、化祿天機進本命命宮 → 兩個都講，歸要小心
  assert.deepEqual([read(9, 8).tone, read(9, 8).reason], ['care', '化忌（太陰）進到這一天的命宮（本命財帛宮），化祿（天機）也進到本命命宮：有收穫也容易卡關，好事多磨，重要的決定多確認一次。']);
  assert.deepEqual([read(12, 6).palace, read(12, 6).tone, read(12, 6).reason], ['命宮', 'mid', '化祿、化忌都沒有進命宮，沒有特別順或特別卡；看四化各落在哪一宮。']);
  // 祿忌兩顆星在同一宮（命宮天機太陰同宮、乙日）：說「都進到」，不把同一個宮講兩次
  const twin = flowsOf(birth(at(1990, 1, 18), 10, 0), '女', { from: at(2026, 3, 22), to: at(2026, 3, 22) });
  assert.equal(flowReading(twin, twin.flows.days[0], { unit: '這一天' }).reason, '化忌（太陰）和化祿（天機）都進到本命命宮：有收穫也容易卡關，好事多磨，重要的決定多確認一次。');
  // 流月：沒指定稱呼就說「這段時間」；四化逐顆說落在哪一宮、管什麼事
  const m11 = flowReading(z, z.flows.months.find((m) => m.label === '農曆十一月'));
  assert.deepEqual([m11.palace, m11.tone, head(m11)], ['夫妻', 'good', '化祿（太陽）進到這段時間的命宮（本命夫妻宮）']);
  assert.deepEqual(m11.mutagens.map((m) => m.text), [
    '化祿（太陽）在夫妻宮：感情和伴侶這方面比較順，有收穫或好機會。',
    '化權（武曲）在子女宮：子女、晚輩和桃花這方面你比較有主導權，適合拍板、出手。',
    '化科（太陰）在財帛宮：收入和花錢這方面容易有好名聲、遇到貴人幫忙。',
    '化忌（天同）在財帛宮：收入和花錢這方面容易卡住、多花心力，凡事多確認、別硬來。',
  ]);
  assert.deepEqual([palaceLabel('命宮'), palaceLabel('財帛')], ['命宮', '財帛宮']);
});

test('白話：一個月裡要小心、比較順的日子（2026 年 12 月逐日核對）', () => {
  const z = flowsOf(birth(at(1990, 8, 15), 6, 20), '男', { from: at(2026, 12, 1), to: at(2026, 12, 31) });
  const { care, good } = dayMarks(z, z.flows.days);
  const brief = (xs) => xs.map((x) => `${x.date.d}${x.stemBranch}${x.star}${x.palace}`);
  assert.deepEqual(brief(care), ['2庚戌天同財帛', '9丁巳巨門夫妻', '10戊午天機兄弟', '20戊辰天機子女', '28丙子廉貞僕役', '30戊寅天機疾厄']);
  assert.deepEqual(brief(good), ['4壬子天梁夫妻', '7乙卯天機父母', '14壬戌天梁田宅', '16甲子廉貞僕役', '17乙丑天機遷移', '19丁卯太陰財帛', '24壬申天梁父母', '27乙亥天機官祿']);
});

test('白話：多胞胎借宮後，宮名和要小心的日子都照借宮後的盤（不動到原本的盤）', () => {
  const z = flowsOf(birth(at(1990, 8, 15), 6, 20), '男', { from: at(2026, 12, 1), to: at(2026, 12, 31) });
  const second = rotateZiwei(z, 1); // 老二：原本的兄弟宮當命宮
  const day2 = z.flows.days.find((d) => d.date.d === 2);
  assert.equal(head(flowReading(second, day2, { unit: '這一天' })), '化忌（天同）進到這一天的命宮（本命子女宮）');
  const brief = (xs) => xs.map((x) => `${x.date.d}${x.star}${x.palace}`);
  const marks = dayMarks(second, second.flows.days);
  assert.deepEqual(brief(marks.care), ['2天同子女', '9巨門兄弟', '28廉貞遷移']);
  assert.deepEqual(brief(marks.good), ['16廉貞遷移', '19太陰子女', '20貪狼夫妻']);
  assert.equal(head(flowReading(z, day2, { unit: '這一天' })), '化忌（天同）進到這一天的命宮（本命財帛宮）', '原本的盤不受影響');
});

test('白話：整年逐日、逐月的句子都完整（沒有斷句、空值）；四化星不在盤上直接報錯，不默默少講', () => {
  const charts = [YEAR_2026(), flowsOf(birth(at(1985, 2, 3), 23, 30), '女', flowYearRange(at(2025, 8, 1))),
    flowsOf(birth(at(1977, 12, 30), 1, 10), '女', flowYearRange(at(2026, 12, 6)), { school: 'zhongzhou' })];
  let n = 0;
  for (const z of charts) {
    const readings = [...z.flows.months.map((m) => flowReading(z, m)), ...z.flows.days.map((d) => flowReading(z, d, { unit: '這一天' }))];
    for (const r of readings) {
      for (const t of [r.reason, ...r.mutagens.map((m) => m.text)]) {
        assert.doesNotMatch(t, /undefined|null|NaN|：[。；，]|（）/, t);
        assert.match(t, /。$/, t);
        assert.ok(t.length <= 90, `一句話講完（${t.length} 字）：${t}`);
      }
      assert.ok(['good', 'mid', 'care'].includes(r.tone));
      n += 1;
    }
  }
  assert.ok(n > 1000, `檢查了 ${n} 段`);
  const z = YEAR_2026();
  assert.throws(() => flowReading(z, { index: 0, stemBranch: '甲子', mutagen: ['不存在的星', '破軍', '武曲', '太陽'] }), /不存在的星/);
});

test('流年四化表：先寫好的表和向 iztro 現算的一模一樣（每個派別 × 年分界 × 子時設定都比；不一樣就照這裡印的更新 ziwei.js）', () => {
  for (const { value: school } of ZIWEI_SCHOOLS) {
    assert.ok(Object.hasOwn(KNOWN_TABLES, school), `派別 ${school} 沒有先寫好的表：開紫微會慢 0.4 秒`);
    for (const { value: yearDivide } of ZIWEI_YEARS) {
      for (const sect of [1, 2]) {
        const fresh = iztroMutagenTable({ school, yearDivide, sect });
        assert.deepEqual(yearMutagenTable({ school, yearDivide, sect }), fresh, `${school}／${yearDivide}／子時 ${sect}：iztro 現在算出 ${JSON.stringify(fresh)}`);
      }
    }
  }
  // 表是大家共用的：誰改了別人就拿到錯的四化
  assert.throws(() => {
    yearMutagenTable().甲[0] = '天府';
  }, TypeError);
  // 沒寫好的派別照樣向 iztro 取（iztro 不認得的派別用通行版排）
  assert.deepEqual(yearMutagenTable({ school: 'constructor' }), iztroMutagenTable({ school: 'constructor' }));
});
