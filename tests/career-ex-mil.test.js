// 軍職已經是以前的工作（第四十六輪）。2026-12-19 用虛構人物重現：68 歲的王大同填士官 15 年，補充想法第一條說
// 「軍職是以前的工作」，同一張老師卡的斷語卻是「現在的工作做得來就繼續」、三行結論「現在的「軍職：通信、電子、資訊」：
// 綜合 69…想減量時，先把交接安排好」、補充想法還有「…比現在的「軍職」更適合」「後者換單位或申請調職就好」；
// 士官 25 年、75 歲軍官 30 年連「以前的工作」那一句都沒有；59 歲的堂哥（大人）路線排「準備好再換」、提醒「公務、軍事資料
// 不要放進外部 AI 工具…單位內要用 AI 先問清楚」。
// 依據：《陸海空軍軍官士官服役條例》第五、六條（民國 111 年 1 月 19 日修正公布版）：士官長、校官 58 歲，上將服現役最大年齡
// 64 歲、參謀總長可由總統核定延長一年。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pensionOf } from '../js/core/work-profile.js';
import { careerPlan, careerMaster } from '../js/core/jobs.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const CAPS = '士官長、校官 58 歲，下士到上士、尉官 50 歲，將官另有規定';
const CAPS_ALL = '士官長、校官 58 歲，下士到上士、尉官 50 歲，上將 64 歲';
const OLD_OK = '服現役滿 20 年，符合按月領退休俸的資格；有在領的話，想做的事不用先看收入。';
const ADULT_OK = '服現役已滿 20 年，可以請領月退俸（金額依官階、年資計算）：轉換的財務壓力小很多。';
const mil = (years, birthYear, more = {}) => pensionOf({ service: 'mil', years: String(years), thisYear: 2026, birthYear, ...more });
const pastLine = (who, age, caps) => `${who}今年 ${age} 歲，已經過了軍職現役的年齡上限（${caps}），軍職是以前的工作：目前的工作改選現在做的事，或選「退休」。`;

test('滿 20 年也看年齡上限：士官、士兵過了 58 歲，軍官、沒填階級的過了 65 歲（將官做得到 64 歲、參謀總長再延一年）才是以前的工作', () => {
  // 士官 25 年、59 歲（大人的頁面）：已經退伍，不講「轉換的財務壓力」；另給一句以前的工作
  const nco = mil(25, 1967, { rank: 'nco', who: '堂哥' });
  assert.deepEqual([nco.id, nco.tone, nco.past], ['ok', 'good', true]);
  assert.equal(nco.text, OLD_OK);
  assert.equal(nco.pastText, pastLine('堂哥', 59, CAPS));
  // 邊界：58 歲的士官長還可能在現役，照舊
  const edge = mil(25, 1968, { rank: 'nco' });
  assert.deepEqual([edge.id, edge.past, edge.pastText], ['ok', undefined, undefined]);
  assert.equal(edge.text, ADULT_OK);
  assert.equal(mil(25, 1967, { rank: 'enlisted' }).pastText, pastLine('你', 59, CAPS));
  // 軍官、沒填階級：可能是將官，65 歲照舊、66 歲才算以前的工作，上限那一句寫上將
  for (const rank of ['officer', '']) {
    assert.equal(mil(25, 1961, { rank, old: true }).past, undefined, `${rank}：65 歲`);
    const gen = mil(30, 1960, { rank, old: true, who: '伯公' });
    assert.deepEqual([gen.id, gen.past, gen.text], ['ok', true, OLD_OK], `${rank}：66 歲`);
    assert.equal(gen.pastText, pastLine('伯公', 66, CAPS_ALL));
  }
  // 沒給出生年、今年：不算年紀，照舊
  assert.equal(pensionOf({ service: 'mil', years: '25', thisYear: 2026, rank: 'nco' }).past, undefined);
  assert.equal(pensionOf({ service: 'mil', years: '25', birthYear: 1950, rank: 'nco' }).past, undefined);
  // 未滿 20 年、過了 58 歲（第四十五輪的 past）也標 past
  assert.equal(mil(15, 1958).past, true);
  assert.equal(mil(15, 1968).past, undefined);
  for (const p of [nco, mil(30, 1960, { rank: 'officer' })]) assert.deepEqual(voiceProblems(p.pastText), [], p.pastText);
});

// 工作頁
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const YEARS = Array.from({ length: 12 }, (_, i) => ({ year: 2026 + i, level: ['平', '順', '小順', '大順', '平', '順'][i % 6], tags: [] }));
const TALENT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'], count: 2 }];
const FORM = { current: 'mil_comm', service: 'mil', targets: ['2512'], ranked: RANKED, ys: YS, years: YEARS, today: new Date(2026, 5, 1) };
const all = (plan, m) => JSON.stringify([m, plan.notes, plan.path]);
// 把軍職當現在的工作講的字：比現在的工作、照自己的步調做到交接、換單位申請調職、還在單位裡的資安提醒
const AS_CURRENT = /現在的「軍職|現在的工作做得來|交接|調單位|申請調職|換單位|單位內|現在的工作和想去的/;

test('長輩填以前的軍職：不當現在的工作比——斷語用沒有工作的版本、沒有「現在的「軍職」」那一點、補充想法第一條講以前的工作', () => {
  for (const [svcYears, rank, name, birthYear] of [['15', 'nco', '王大同', 1958], ['25', 'nco', '王大同', 1958], ['30', 'officer', '伯公', 1951], ['30', '', '伯公', 1951]]) {
    const label = `${name} ${rank || '沒填'} ${svcYears} 年`;
    const plan = careerPlan({ ...FORM, rank, svcYears, name, age: 2026 - birthYear, birthYear, life: 'old' });
    assert.equal(plan.from, null, label);
    assert.equal(plan.was.id, 'mil_comm', label);
    assert.deepEqual([plan.curFit, plan.curOverall], [null, null], label);
    assert.match(plan.notes[0].text, new RegExp(`^${name}今年 \\d+ 歲，已經過了軍職現役的年齡上限`), label);
    if (svcYears !== '15') assert.equal(plan.notes[1].text, OLD_OK, label);
    const m = careerMaster(plan, TALENT);
    assert.equal(m.verdict, `${name}天賦屬專業技術型，想找點事做就把拿手的技術教給晚輩，或接一點修理、手作的工作。`, label);
    assert.doesNotMatch(all(plan, m), AS_CURRENT, label);
    assert.equal(m.why[0].text, plan.notes[0].text, label);
    assert.deepEqual(lintMaster(m, { birthYear, year: 2026 }), [], label);
  }
});

test('63 歲軍官 25 年（可能是將官）、36 歲士官 15 年：還在現役，照舊當現在的工作比', () => {
  const uncle = careerPlan({ ...FORM, rank: 'officer', svcYears: '25', name: '舅舅', age: 63, birthYear: 1963, life: 'old' });
  assert.equal(uncle.from.id, 'mil_comm');
  assert.equal(uncle.was, null);
  assert.equal(uncle.notes[0].text, OLD_OK);
  const um = careerMaster(uncle, TALENT);
  assert.match(um.verdict, /^舅舅天賦屬專業技術型；現在的工作做得來就繼續/);
  assert.ok(um.points.some((p) => p.claim.startsWith('現在的「軍職：通信、電子、資訊」：綜合 ')));

  const me = careerPlan({ ...FORM, rank: 'nco', svcYears: '15', name: '王小明', age: 36, birthYear: 1990, life: 'work' });
  assert.equal(me.from.id, 'mil_comm');
  assert.equal(me.was, null);
  assert.equal(me.path.id, 'pension');
  assert.ok(me.recommend.every((r) => r.distance !== null));
});

test('59 歲的大人填以前的軍職：路線從頭開始（不排「準備好再換」）、不提醒單位內的資安規定；軍中的專長照樣對到民間的工作、照算相關經驗', () => {
  const input = { ...FORM, rank: 'nco', svcYears: '15', name: '堂哥', age: 59, birthYear: 1967, life: 'work', skills: ['radio_op'] };
  const plan = careerPlan(input);
  assert.equal(plan.from, null);
  assert.equal(plan.was.id, 'mil_comm');
  assert.equal(plan.pension.id, 'past');
  assert.equal(plan.notes[0].text, pastLine('堂哥', 59, CAPS));
  assert.equal(plan.path.id, 'start');
  assert.ok(plan.recommend.length > 0 && plan.recommend.every((r) => r.distance === null), '沒有現在的工作，不算轉換差多遠');
  assert.ok(plan.items.every((it) => it.delta === null && it.distance === 'start'));
  assert.ok(!plan.notes.some((n) => /公務、軍事資料/.test(n.text)));
  // 軍中的經驗照算：民間對應的工作照列、準備度照算相關經驗（和還在現役的一樣）
  assert.ok(plan.civil.length > 0);
  const serving = careerPlan({ ...input, name: '表哥', age: 46, birthYear: 1980 });
  assert.deepEqual(plan.civil.map((c) => [c.job.id, c.readiness.pct, c.readiness.sameField]), serving.civil.map((c) => [c.job.id, c.readiness.pct, c.readiness.sameField]));
  const m = careerMaster(plan, TALENT);
  assert.doesNotMatch(all(plan, m), AS_CURRENT);
  assert.deepEqual(lintMaster(m, { birthYear: 1967, year: 2026 }), []);
});
