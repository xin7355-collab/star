// 軍職的年齡上限、服滿 20 年看日曆的今年（第五十輪）。2026-12-19 用虛構人物重現：隔年 1 月（立春前，人生時間軸的
// 第一年還是 2026）看，月退那一條用時間軸第一年當今年，全部少算一年——
// 1968 年生、士官 15 年的老周 2027 年已經 59 歲（過了 58 歲的上限），補充想法還寫「要到 2031（63 歲）才服滿 20 年…」，
// 斷語「宜準備好再換到「軟體開發及程式設計師」；2027（59 歲）照計畫轉換」把軍職當現在的工作；
// 軍官 12 年的小林「2034（44 歲）服滿 20 年」、士官 13 年的阿忠「2033（56 歲）」都早一年，1960 年生的老吳寫「今年 66 歲」。
// 立春後（時間軸從 2027 起）看才對。App 其他地方的「今年幾歲」都用日曆年（today.y），只有月退這條用了立春年。
// 改成有今天（{y,m,d}）就用今天的年份；沒給今天的舊呼叫方式照舊用時間軸第一年。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerPlan, careerMaster } from '../js/core/jobs.js';
import { lifeAt } from '../js/core/age.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const DEC = { y: 2026, m: 12, d: 19 };
const JAN = { y: 2027, m: 1, d: 15 }; // 立春（2/4）前：時間軸第一年還是 2026
const MAR = { y: 2027, m: 3, d: 1 }; // 立春後：時間軸從 2027 起
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const TALENT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'], count: 2 }];
// 流年好壞跟著年份走（不跟著位置）：1 月和立春後的時間軸裡，同一年才會是同一個流年
const LEVELS = ['平', '順', '小順', '大順', '平', '順'];
const yearsFrom = (y0) => Array.from({ length: 12 }, (_, i) => ({ year: y0 + i, level: LEVELS[(y0 + i) % 6], tags: [] }));
const CAPS = '士官長、校官 58 歲，下士到上士、尉官 50 歲，將官另有規定';
const PEOPLE = {
  老周: { birthYear: 1968, rank: 'nco', svcYears: '15' },
  小林: { birthYear: 1990, rank: 'officer', svcYears: '12' },
  阿忠: { birthYear: 1977, rank: 'nco', svcYears: '13' },
  老吳: { birthYear: 1960, rank: 'nco', svcYears: '15' },
};
// 畫面的算法：年紀段看日曆年（lifeAt），時間軸第一年是立春年（1 月還是去年）
const plan = (name, today, extra = {}) => {
  const p = PEOPLE[name];
  const y0 = today.m === 1 ? today.y - 1 : today.y;
  return careerPlan({
    current: 'mil_comm', service: 'mil', targets: ['2512'], ranked: RANKED, ys: YS, years: yearsFrom(y0), name,
    age: today.y - p.birthYear, life: lifeAt(p.birthYear, today.y), ...p, today, ...extra,
  });
};
const pensionOfPlan = (p) => p.pension && (({ id, tone, past, text, pastText, year, toGo, rankUp }) => ({ id, tone, past, text, pastText, year, toGo, rankUp }))(p.pension);

test('隔年 1 月（立春前）看：月退那一條和立春後一樣，年紀、年份用 2027 算', () => {
  for (const name of Object.keys(PEOPLE)) {
    const jan = plan(name, JAN);
    const mar = plan(name, MAR);
    assert.deepEqual(pensionOfPlan(jan), pensionOfPlan(mar), name);
    assert.equal(jan.notes[0].text, mar.notes[0].text, name);
    assert.deepEqual([jan.from && jan.from.id, jan.was && jan.was.id], [mar.from && mar.from.id, mar.was && mar.was.id], name);
    assert.equal(jan.path ? jan.path.id : null, mar.path ? mar.path.id : null, name);
  }
  // 老周 59 歲：軍職是以前的工作，路線從頭開始，不再把軍職當現在的工作排「準備好再換」
  const zhou = plan('老周', JAN);
  assert.equal(zhou.pension.id, 'past');
  assert.equal(zhou.from, null);
  assert.equal(zhou.was.id, 'mil_comm');
  assert.equal(zhou.notes[0].text, `老周今年 59 歲，已經過了軍職現役的年齡上限（${CAPS}），軍職是以前的工作：目前的工作改選現在做的事，或選「退休」。`);
  assert.equal(zhou.path.id, 'start');
  const zm = careerMaster(zhou, TALENT);
  assert.match(zm.verdict, /^老周天賦屬專業技術型，宜從「軟體開發及程式設計師」開始/);
  assert.doesNotMatch(JSON.stringify([zm, zhou.notes]), /照計畫轉換|準備好再換|2031（63 歲）/);
  // 小林、阿忠：服滿 20 年的年份從 2027 起算
  const lin = plan('小林', JAN);
  assert.match(lin.notes[0].text, /^2035（45 歲）服滿 20 年（還要 8 年）/);
  assert.deepEqual([lin.path.id, lin.path.year], ['pension', 2035]);
  assert.match(careerMaster(lin, TALENT).verdict, /撐到 2035（45 歲）領月退/);
  const zhong = plan('阿忠', JAN);
  assert.match(zhong.notes[0].text, /^2034（57 歲）服滿 20 年（還要 7 年）/);
  assert.match(careerMaster(zhong, TALENT).verdict, /撐到 2034（57 歲）領月退.*前提是 50 歲前升上士官長/);
  assert.match(plan('老吳', JAN).notes[0].text, /^老吳今年 67 歲，已經過了軍職現役的年齡上限/);
  // 改過的字照樣過口吻檢查
  for (const name of Object.keys(PEOPLE)) {
    const p = plan(name, JAN);
    for (const n of p.notes) assert.deepEqual(voiceProblems(n.text), [], `${name}：${n.text}`);
    assert.deepEqual(lintMaster(careerMaster(p, TALENT), { birthYear: PEOPLE[name].birthYear }), [], name);
  }
});

test('12 月看照舊：今天和時間軸第一年是同一年', () => {
  const zhou = plan('老周', DEC);
  assert.deepEqual([zhou.pension.id, zhou.from.id, zhou.path.id], ['cap', 'mil_comm', 'prep']);
  assert.match(zhou.notes[0].text, /^照填的年資，要到 2031（63 歲）才服滿 20 年/);
  assert.match(plan('小林', DEC).notes[0].text, /^2034（44 歲）服滿 20 年（還要 8 年）/);
  assert.match(plan('阿忠', DEC).notes[0].text, /^2033（56 歲）服滿 20 年（還要 7 年）/);
  assert.match(plan('老吳', DEC).notes[0].text, /^老吳今年 66 歲/);
});

test('沒給今天（舊的呼叫方式）或今天不是 {y,m,d}：照舊用時間軸第一年', () => {
  for (const today of [null, new Date(2027, 0, 15)]) {
    const tag = today === null ? '沒給今天' : 'Date 物件';
    assert.match(plan('小林', JAN, { today }).notes[0].text, /^2034（44 歲）服滿 20 年（還要 8 年）/, tag);
    assert.equal(plan('老周', JAN, { today }).pension.id, 'cap', tag);
  }
});
