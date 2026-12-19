// 要升階才撐得到服滿 20 年（第四十七輪）。2026-12-19 用虛構人物重現：46 歲的表哥填士官 13 年，補充想法第一條寫
// 「下士到上士 50 歲就屆齡退伍，要升到士官長（58 歲）才撐得到那一年」，斷語卻是「宜撐到 2033（53 歲）領月退」、
// 路線的原因「2033（53 歲）服滿 20 年（還要 7 年）就能領月退」、最後一步「服滿 20 年後轉換：有月退墊底」，都當作一定撐得到；
// 先換環境的原因「而且再 7 年就能領月退」。只改講法：路線怎麼選、哪一年照算。
// 表單的階級只分士兵、士官、軍官：填士官的可能已經是士官長、填軍官的可能已經是校官，所以只講前提
// （「前提是 50 歲前升上士官長」），不寫「宜升上士官長」。士官服現役只看年齡（第六條：同除役年齡），寫「50 歲前」和屆齡那一年；
// 尉官另有服現役最大年限（少尉、中尉 12 年，上尉 17 年），表單分不出尉官哪一階，不寫期限、那一年寫「最晚」。
// 依據：《陸海空軍軍官士官服役條例》第六條（民國 111 年 1 月 19 日修正公布版）：下士到上士、尉官服現役最大年齡 50 歲，
// 士官長、校官 58 歲；第二十三條：未滿 20 年退伍給一次退伍金（3 年以上）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pensionOf } from '../js/core/work-profile.js';
import { careerPlan, careerMaster, careerClosing } from '../js/core/jobs.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const mil = (years, birthYear, rank = '') => pensionOf({ service: 'mil', years: String(years), thisYear: 2026, birthYear, rank });

test('pensionOf：服滿 20 年那年過了 50 歲、今年還沒過 50 歲，給 rankUp（要升到哪一階、沒升上去哪一年屆齡）；補充想法那一句照舊', () => {
  const nco = mil(13, 1980, 'nco');
  assert.equal(nco.id, 'wait');
  assert.deepEqual(nco.rankUp, { why: '下士到上士 50 歲就屆齡退伍', to: '士官長', capYear: 2030, ageOnly: true });
  // 第四十五輪的補充想法一字不差
  assert.equal(nco.text, '2033（53 歲）服滿 20 年（還要 7 年）才能請領月退俸；下士到上士 50 歲就屆齡退伍，要升到士官長（58 歲）才撐得到那一年；'
    + '現在離開只能依規定領一次退伍金，兩者差多少依官階、年資而定，先請人事單位試算再決定。');
  assert.deepEqual(mil(13, 1980, 'officer').rankUp, { why: '尉官 50 歲就屆齡退伍', to: '校官', capYear: 2030, ageOnly: false });
  // 沒填階級、士兵：兩種都講（志願士兵的年限另有條例，沒有查證）；路線那幾句寫「士官長或校官」，補充想法那一句照舊用頓號
  for (const rank of ['', 'enlisted']) {
    const p = mil(13, 1980, rank);
    assert.deepEqual(p.rankUp, { why: '下士到上士、尉官 50 歲就屆齡退伍', to: '士官長或校官', capYear: 2030, ageOnly: false }, rank);
    assert.match(p.text, /下士到上士、尉官 50 歲就屆齡退伍，要升到士官長、校官（58 歲）才撐得到那一年；/);
  }
  // 邊界：服滿那年剛好 50 歲不給、51 歲給；今年 50 歲給（屆齡就在今年）、51 歲不給（還在現役就已經是士官長、校官）
  assert.equal(mil(13, 1983, 'nco').rankUp, undefined);
  assert.equal(mil(13, 1982, 'nco').rankUp.capYear, 2032);
  assert.equal(mil(13, 1976, 'nco').rankUp.capYear, 2026);
  assert.equal(mil(13, 1975, 'nco').rankUp, undefined);
  // 差 9 年以上（路線不排撐到月退）也給，先換環境那一步用得到；年輕的、沒給出生年不給
  assert.equal(mil(11, 1981, 'nco').rankUp.capYear, 2031);
  assert.equal(mil(15, 1990, 'nco').rankUp, undefined);
  assert.equal(pensionOf({ service: 'mil', years: '13', thisYear: 2026, rank: 'nco' }).rankUp, undefined);
  // 撐不到（cap）、未滿 10 年（early）、滿 20 年（ok）都沒有
  for (const p of [mil(15, 1970, 'nco'), mil(5, 1980, 'nco'), mil(20, 1980, 'nco')]) assert.equal(p.rankUp, undefined, p.id);
});

// 工作頁
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const YEARS = Array.from({ length: 12 }, (_, i) => ({ year: 2026 + i, level: ['平', '順', '小順', '大順', '平', '順'][i % 6], tags: [] }));
const TALENT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'], count: 2 }];
const FORM = { current: 'mil_comm', service: 'mil', ranked: RANKED, ys: YS, years: YEARS, today: new Date(2026, 5, 1) };
const SOFT = '軟體開發及程式設計師';
const planOf = (o) => careerPlan({ ...FORM, targets: ['2512'], ...o });
const pathPoint = (m) => m.points.find((p) => p.claim.startsWith('建議路線：'));
const timePoint = (m, y) => m.points.find((p) => p.claim.startsWith(y));

test('撐到月退再轉：斷語講前提（50 歲前升上士官長），原因補 50 歲屆齡的規定，步驟多「先問清楚升階條件」和沒升上去那一年的備案', () => {
  const plan = planOf({ name: '表哥', age: 46, birthYear: 1980, svcYears: '13', rank: 'nco' });
  assert.equal(plan.path.id, 'pension');
  assert.equal(plan.path.title, `撐到 2033（53 歲）領月退，先備好「${SOFT}」；前提是 50 歲前升上士官長`);
  assert.deepEqual(plan.path.steps, [
    '2026（46 歲）：下班時間準備「軟體開發及程式設計師」：程式設計、系統思考、持續學新技術；能考的證照先考。',
    '還不是士官長的話，升士官長要的條件和名額先請人事單位講清楚：算算屆齡前趕不趕得上。',
    '退輔會有職業訓練補助、報考國家考試的補習補助（以當年規定為準），能用就用。',
    `2030（50 歲）：沒升上士官長的話，這一年屆齡退伍、只能領一次退伍金：直接轉「${SOFT}」，下班準備的東西正好用上。`,
    '2033（53 歲）：服滿 20 年後轉換：有月退墊底，新工作從基層做起也不怕。',
  ]);
  const m = careerMaster(plan, TALENT);
  assert.equal(m.verdict, `表哥天賦屬專業技術型，宜撐到 2033（53 歲）領月退，先備好「${SOFT}」；前提是 50 歲前升上士官長。`);
  // 結論 40 字內：完整標題 47 字，用短的（化解的標題照用完整的）
  assert.equal(pathPoint(m).claim, '建議路線：撐到 2033（53 歲）領月退，前提是 50 歲前升上士官長');
  assert.ok(m.remedies.some((r) => r.title === `建議路線：${plan.path.title}`));
  assert.equal(pathPoint(m).because, '2033（53 歲）服滿 20 年（還要 7 年）就能領月退，月退和一次退伍金差很多：先準備、滿 20 年再轉最划算。'
    + '下士到上士 50 歲就屆齡退伍，要先升上士官長才撐得到那一年。');
  assert.match(timePoint(m, '2033（53 歲）').because, /^2033（53 歲）服滿 20 年，有月退墊底再轉最划算，前提是 50 歲前升上士官長；/);
  assert.deepEqual(lintMaster(m), []);
  for (const s of plan.path.steps) assert.deepEqual(voiceProblems(s), [], s);
  // 叮嚀：沒有備案工作時不說「有月退墊底」（升不上去就撐不到），講哪一年轉都用得到
  const alone = careerClosing({ ...plan, items: plan.items.slice(0, 1) }, [], 1980);
  assert.equal(alone, '下班時間先把能考的證照考起來：不管哪一年轉，都用得到。');
  // 軍官：校官。尉官另有服役年限（上尉 17 年），不寫「50 歲前」，2030 年寫「最晚」
  const off = planOf({ name: '表姊', age: 46, birthYear: 1980, svcYears: '13', rank: 'officer' });
  assert.equal(off.path.title, `撐到 2033（53 歲）領月退，先備好「${SOFT}」；前提是升上校官`);
  assert.deepEqual(off.path.steps.slice(1, 4), [
    '還不是校官的話，升階的條件、名額和服役年限先請人事單位講清楚：算算趕不趕得上。',
    '退輔會有職業訓練補助、報考國家考試的補習補助（以當年規定為準），能用就用。',
    `沒升上校官的話，最晚 2030（50 歲）就要退伍、只能領一次退伍金：直接轉「${SOFT}」，下班準備的東西正好用上。`,
  ]);
  const offM = careerMaster(off, TALENT);
  assert.equal(pathPoint(offM).claim, '建議路線：撐到 2033（53 歲）領月退，前提是升上校官');
  assert.match(pathPoint(offM).because, /尉官 50 歲就屆齡退伍，要先升上校官才撐得到那一年。$/);
  assert.match(timePoint(offM, '2033（53 歲）').because, /有月退墊底再轉最划算，前提是升上校官；/);
  // 沒填階級：兩種都講，寫「士官長或校官」；可能是尉官，一樣不寫期限
  const any = planOf({ name: '表弟', age: 46, birthYear: 1980, svcYears: '13', rank: '' });
  assert.equal(any.path.title, `撐到 2033（53 歲）領月退，先備好「${SOFT}」；前提是升上士官長或校官`);
  assert.ok(any.path.steps.includes('還不是士官長或校官的話，升階的條件、名額和服役年限先請人事單位講清楚：算算趕不趕得上。'));
  assert.ok(any.path.steps.includes(`沒升上士官長或校官的話，最晚 2030（50 歲）就要退伍、只能領一次退伍金：直接轉「${SOFT}」，下班準備的東西正好用上。`));
  assert.equal(pathPoint(careerMaster(any, TALENT)).claim, '建議路線：撐到 2033（53 歲）領月退，前提是升上士官長或校官');
  for (const p of [off, any]) {
    assert.deepEqual(lintMaster(careerMaster(p, TALENT)), []);
    for (const x of p.path.steps) assert.deepEqual(voiceProblems(x), [], x);
  }
});

test('先換環境：原因和月退那一步都帶前提（士官「前提是 50 歲前升上士官長」、軍官「前提是升上校官」）', () => {
  // 想做的電信工程技術員沒有比現在的軍職好：路線是先換環境
  const plan = careerPlan({ ...FORM, targets: ['3522'], name: '表哥', age: 46, birthYear: 1980, svcYears: '13', rank: 'nco' });
  assert.equal(plan.path.id, 'move');
  assert.equal(plan.path.steps.at(-1), '2033（53 歲）：服滿 20 年、可以領月退之後，再決定要不要轉到外面；前提是 50 歲前升上士官長。');
  const m = careerMaster(plan, TALENT);
  assert.match(pathPoint(m).because, /不必換行；而且再 7 年就能領月退，前提是 50 歲前升上士官長。$/);
  assert.deepEqual(lintMaster(m), []);
  // 軍官：前提不寫期限
  const off = careerPlan({ ...FORM, targets: ['3522'], name: '表姊', age: 46, birthYear: 1980, svcYears: '13', rank: 'officer' });
  assert.equal(off.path.id, 'move');
  assert.equal(off.path.steps.at(-1), '2033（53 歲）：服滿 20 年、可以領月退之後，再決定要不要轉到外面；前提是升上校官。');
  assert.match(pathPoint(careerMaster(off, TALENT)).because, /不必換行；而且再 7 年就能領月退，前提是升上校官。$/);
});

test('不用升階就撐得到的照舊：36 歲士官 15 年、41 歲士官 13 年（服滿那年剛好 48 歲）', () => {
  const me = planOf({ name: '王小明', age: 36, birthYear: 1990, svcYears: '15', rank: 'nco' });
  assert.equal(me.path.title, `撐到 2031（41 歲）領月退，先備好「${SOFT}」`);
  assert.deepEqual(me.path.steps, [
    '2026（36 歲）：下班時間準備「軟體開發及程式設計師」：程式設計、系統思考、持續學新技術；能考的證照先考。',
    '退輔會有職業訓練補助、報考國家考試的補習補助（以當年規定為準），能用就用。',
    '2031（41 歲）：服滿 20 年後轉換：有月退墊底，新工作從基層做起也不怕。',
  ]);
  const m = careerMaster(me, TALENT);
  // 完整標題 40 字內：結論照用完整的
  assert.equal(pathPoint(m).claim, `建議路線：撐到 2031（41 歲）領月退，先備好「${SOFT}」`);
  assert.equal(pathPoint(m).because, '2031（41 歲）服滿 20 年（還要 5 年）就能領月退，月退和一次退伍金差很多：先準備、滿 20 年再轉最划算。');
  assert.match(timePoint(m, '2031（41 歲）').because, /^2031（41 歲）服滿 20 年，有月退墊底再轉最划算/);
  assert.equal(careerClosing({ ...me, items: me.items.slice(0, 1) }, [], 1990), '下班時間先把能考的證照考起來：有月退墊底，轉行從基層做起也不怕。');
  const mid = planOf({ name: '阿成', age: 41, birthYear: 1985, svcYears: '13', rank: 'nco' });
  assert.equal(mid.pension.rankUp, undefined);
  assert.equal(mid.path.title, `撐到 2033（48 歲）領月退，先備好「${SOFT}」`);
  const move = careerPlan({ ...FORM, targets: ['3522'], name: '阿成', age: 41, birthYear: 1985, svcYears: '13', rank: 'nco' });
  assert.match(pathPoint(careerMaster(move, TALENT)).because, /不必換行；而且再 7 年就能領月退。$/);
  assert.equal(move.path.steps.at(-1), '2033（48 歲）：服滿 20 年、可以領月退之後，再決定要不要轉到外面。');
});

test('撐到月退再轉的結論 40 字內：工作名稱長的時候，結論用短標題，斷語和化解的標題照講完整的', () => {
  // 以前「建議路線：撐到 2031（41 歲）領月退，先備好「飲料、冰品攤（手搖飲、果汁、剉冰、豆花）」」47 字，lintMaster 擋「結論要短」
  const STALL = '飲料、冰品攤（手搖飲、果汁、剉冰、豆花）';
  const plan = planOf({ targets: ['stall_drink'], name: '王小明', age: 36, birthYear: 1990, svcYears: '15', rank: 'nco' });
  assert.equal(plan.path.id, 'pension');
  const m = careerMaster(plan, TALENT);
  assert.equal(pathPoint(m).claim, '建議路線：撐到 2031（41 歲）領月退');
  assert.equal(m.verdict, `王小明天賦屬專業技術型，宜撐到 2031（41 歲）領月退，先備好「${STALL}」。`);
  assert.ok(m.remedies.some((r) => r.title === `建議路線：撐到 2031（41 歲）領月退，先備好「${STALL}」`));
  assert.deepEqual(lintMaster(m), []);
  // 路線沒有短標題、完整的又超過 40 字：退回路線的名稱
  const long = careerMaster({ ...plan, path: { ...plan.path, title: '很長'.repeat(20), short: undefined } }, TALENT);
  assert.equal(pathPoint(long).claim, '建議路線：撐到月退再轉');
});
