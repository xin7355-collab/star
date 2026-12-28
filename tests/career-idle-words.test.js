// 沒在上班的大人，工作頁不照上班族講（第四十九輪）。2026-12-19 用虛構的待業阿美、學生小傑（22 歲）、全職照顧家庭的淑芬、
// 52 歲退休的老陳重現：老師總評天賦的做法「面試、寫履歷、談升遷時…」、三行結論「轉行也可以考慮：…」、搭配看的擇日
// 「面試、簽約、遞辭呈挑順的日子」；深入說明的本錢「面試、談升遷時舉具體的例子講」、比較吃力的做法「在公司裡爭取一塊
// 自己負責的專案…不急著辭職自己做」「上班時間全力照顧，下班把別人的情緒放下」、確認的方法「用週末或下班時間試做」；
// 具體的工作「老師幫你排怎麼轉、什麼時候轉」；新興產業 AI「先把 AI 用進現在的工作」。現在的工作是狀態型（學生、待業中、全職照顧家庭、退休）時換講法，判斷不變；
// 沒填現在的工作不知道有沒有在上班，照上班族講。搭配看的擇日和時機那一點用同一組字（留下往上走的人也不寫遞辭呈）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerPlan, careerMaster, recommendJobs, NATURES } from '../js/core/jobs.js';
import { workFitReport, NATURE_DAY } from '../js/core/work-fit.js';
import { EMERGING } from '../js/core/emerging.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const MID = { y: 2026, m: 6, d: 15 };
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const TALENT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'], count: 2 }];
const YEARS = Array.from({ length: 12 }, (_, i) => ({ year: 2026 + i, level: ['平', '順', '偏順', '順', '平', '順'][i % 6], tags: [] }));
const BY = 1990;
const IDLE = ['student', 'jobless', 'homemaker', 'retired'];
const TARGETS = [[], ['2512'], ['ai_eng', '5120']];
// 上班族才有的事（「沒有現在的工作可以比」是照實講，不算）
const WORK_ONLY = /升遷|加薪|主管|辭呈|辭職|轉行|下班|在公司|上班時間/;

const plan = (form) => careerPlan({ ranked: RANKED, ys: YS, years: YEARS, birthYear: BY, today: MID, ...form });
const master = (p) => careerMaster(p, TALENT, BY);
const textsOf = (m) => [m.verdict, m.closing, ...m.points.flatMap((x) => [x.claim, x.because, x.so]), ...m.why.map((x) => x.text),
  ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.combos.map((c) => c.why)].filter(Boolean);
const talentSo = (m) => m.points.find((x) => x.claim.startsWith('天賦：')).so;
const recClaim = (m) => m.points.find((x) => /可以考慮/.test(x.claim)).claim;
const dayWhy = (m) => m.combos.find((c) => c.label === '挑日子').why;
const timeSo = (m) => (m.points.find((x) => /^\d{4}（/.test(x.claim)) || {}).so;

test('老師總評：學生、待業、全職照顧家庭、退休不寫談升遷、轉行、遞辭呈；天賦講面試和履歷，擇日挑面試、報到的日子', () => {
  for (const current of IDLE) {
    for (const targets of TARGETS) {
      const p = plan({ current, targets });
      const tag = `${current} [${targets}]`;
      assert.equal(p.from.status, true, tag);
      const m = master(p);
      for (const t of textsOf(m)) assert.doesNotMatch(t, WORK_ONLY, `${tag}：${t}`);
      assert.equal(talentSo(m), '面試、寫履歷時，把「專精、可靠」講具體。', tag);
      // 斷語點了名（從「…」開始）才說「也」；先找方向的斷語沒點名
      assert.match(recClaim(m), targets.length ? /^也可以考慮：「/ : /^可以考慮：「/, tag);
      assert.equal(dayWhy(m), '面試、報到挑順的日子', tag);
      // 先找方向（沒選想做的）沒有排年份時沒有時機那一點；選了想做的一定有
      if (targets.length || timeSo(m)) assert.equal(timeSo(m), '面試、報到的日子，用「運勢 → 挑日子」挑順的。', tag);
      assert.deepEqual(lintMaster(m, { birthYear: BY }), [], tag);
      for (const t of textsOf(m)) assert.deepEqual(voiceProblems(t), [], t);
      // 只換講法：同一份結果當成有在上班時，斷語、每一點的結論、原因都一樣，差在天賦的做法和推薦那一行的開頭
      const working = master({ ...p, from: { ...p.from, status: false } });
      assert.equal(m.verdict, working.verdict, tag);
      assert.deepEqual(m.points.map((x) => x.because), working.points.map((x) => x.because), tag);
      assert.equal(talentSo(working), '面試、寫履歷、談升遷時，把「專精、可靠」講具體。', tag);
      assert.equal(recClaim(m).replace(/^也?可以考慮/, ''), recClaim(working).replace(/^轉行也可以考慮/, ''), tag);
      // 工作名稱太長、點名放不進 40 字時改講幾個方向：也不寫「轉行」
      const long = { ...p, recommend: p.recommend.map((s, i) => ({ ...s, job: { ...s.job, name: `${'很長的工作名稱'.repeat(5)}${i}` } })) };
      assert.equal(recClaim(master(long)), `可以考慮的 ${Math.min(3, p.recommend.length)} 個方向`, tag);
      assert.equal(recClaim(master({ ...long, from: { ...p.from, status: false } })), `轉行可以考慮的 ${Math.min(3, p.recommend.length)} 個方向`, tag);
    }
  }
});

test('老師總評的對照：有在上班、沒填現在的工作照上班族講；搭配看的擇日和時機那一點同一組字（留下往上走不寫遞辭呈）', () => {
  const cases = [
    // 準備好再換（有在上班、想轉）：照舊
    { form: { current: 'accountant', targets: ['2512'], runway: 'half' }, path: 'prep', day: '面試、簽約、遞辭呈', rec: /^轉行也可以考慮：「/ },
    // 留下往上走：以前搭配看寫「面試、簽約、遞辭呈挑順的日子」，時機那一點卻是「談升遷、加薪的日子」
    { form: { current: 'accountant', targets: [] }, path: 'stay', day: '談升遷、加薪', rec: /^轉行也可以考慮：「/ },
    // 沒填現在的工作、也沒選想做的：不知道有沒有在上班，照舊
    { form: { current: '', targets: [] }, path: null, day: '面試、簽約、遞辭呈', rec: /^轉行也可以考慮：「/ },
    // 沒填現在的工作、選了想做的（從頭開始）：時機那一點本來就寫面試、報到，搭配看跟著一致；天賦和推薦照舊
    { form: { current: '', targets: ['2512'] }, path: 'start', day: '面試、報到', rec: /^轉行也可以考慮：「/ },
  ];
  for (const { form, path, day, rec } of cases) {
    const p = plan(form);
    const tag = `${form.current || '(沒填)'} [${form.targets}]`;
    assert.equal(p.path ? p.path.id : null, path, tag);
    const m = master(p);
    assert.equal(talentSo(m), '面試、寫履歷、談升遷時，把「專精、可靠」講具體。', tag);
    assert.match(recClaim(m), rec, tag);
    assert.equal(dayWhy(m), `${day}挑順的日子`, tag);
    if (timeSo(m)) assert.equal(timeSo(m), `${day}的日子，用「運勢 → 挑日子」挑順的。`, tag);
    assert.deepEqual(lintMaster(m, { birthYear: BY }), [], tag);
  }
});

// 深入說明用的天賦資料：每型兩家同斷
const careerOf = (list) => {
  const ranked = list.map(([key, weight]) => ({ key, ...NATURES[key], count: 2, weight, bases: 2, sources: ['八字：正印格', '紫微：官祿宮天機'], blood: null }));
  return { ranked, natures: ranked.slice(0, 2), industries: null, points: [] };
};
// 自由接案型、公眾溝通型最強：比較吃力的是照顧服務型；照顧服務型、穩定制度型最強：比較吃力的是自由接案型
const CARE_WEAK = careerOf([['free', 3], ['public', 1]]);
const FREE_WEAK = careerOf([['care', 2], ['stable', 2]]);
const fitTexts = (m) => [m.verdict, ...m.points.flatMap((x) => [x.claim, x.because, x.so]), ...m.remedies.flatMap((r) => [r.title, ...r.steps])];
const TRY = {
  student: '用課餘或寒暑假試做：實習、打工、志工，或跟著做一天（',
  jobless: '先試做：兼職、志工、接一個小案，或跟著做一天（',
  homemaker: '先試做：兼職、志工、接一個小案，或跟著做一天（',
  retired: '先試做：兼職、志工、接一個小案，或跟著做一天（',
  '': '用週末或下班時間試做：兼職、志工、接一個小案，或跟著做一天（',
};

/** 天賦那兩點的「怎麼做」（第二點接著第一點講，不把同一個做法再講一次） */
const edges = (m) => m.points.filter((x) => x.claim.startsWith('天賦')).map((x) => x.so);

test('深入說明：沒在上班的人本錢講面試和履歷、比較吃力的做法不講公司和下班、試做不叫人用下班時間；學生用課餘和寒暑假', () => {
  for (const [career, weak] of [[CARE_WEAK, 'care'], [FREE_WEAK, 'free']]) {
    const base = workFitReport({ career, pool: [], name: '阿美' });
    assert.equal(base.weak, weak);
    const weakSo = (m) => m.points.find((x) => x.claim.startsWith('比較吃力')).so;
    assert.equal(weakSo(base), `非做不可時：${NATURE_DAY[weak].cope}`);
    assert.equal(base.remedies[0].steps[1].startsWith(TRY['']), true, base.remedies[0].steps[1]);
    for (const status of IDLE) {
      const m = workFitReport({ career, pool: [], name: '阿美', status });
      const tag = `${weak} ${status}`;
      for (const t of fitTexts(m)) assert.doesNotMatch(t, /升遷|下班|辭職|在公司|上班時間/, `${tag}：${t}`);
      assert.deepEqual(edges(m).map((so) => so.replace(/「[^」]+」/, '「」').split('；')[0]), ['本錢是「」：面試、寫履歷時舉具體的例子講', '本錢還有「」：兩樣一起講更有說服力'], tag);
      assert.ok(edges(m).every((so) => so.includes('；要防的是')), tag);
      assert.equal(weakSo(m), `非做不可時：${NATURE_DAY[weak].idleCope}`, tag);
      assert.equal(m.remedies[0].steps[1].startsWith(TRY[status]), true, `${tag}：${m.remedies[0].steps[1]}`);
      assert.deepEqual(lintMaster(m), [], tag);
      // 只換講法：斷語、每一點的結論和原因、比較吃力的是哪一型都不變
      assert.equal(m.verdict, base.verdict, tag);
      assert.deepEqual(m.points.map((x) => [x.claim, x.because]), base.points.map((x) => [x.claim, x.because]), tag);
      assert.equal(m.weak, base.weak, tag);
    }
    // 沒填現在的工作：照上班族講
    assert.match(edges(base)[0], /^本錢是「[^」]+」：面試、談升遷時舉具體的例子講；要防的是/);
    assert.match(edges(base)[1], /^本錢還有「[^」]+」：兩樣一起講更有說服力；要防的是/);
  }
});

test('深入說明「具體的工作」：沒在上班的人，老師排的是怎麼起步、什麼時候開始，不是怎麼轉', () => {
  const pool = recommendJobs({ ranked: CARE_WEAK.ranked, ys: YS, quiz: null, n: 120, age: 30 });
  const jobsSo = (status) => workFitReport({ career: CARE_WEAK, pool, name: '阿美', status }).points.find((x) => x.claim.startsWith('具體的工作')).so;
  assert.match(jobsSo(''), /老師幫你排怎麼轉、什麼時候轉。$/);
  for (const status of IDLE) {
    assert.match(jobsSo(status), /老師幫你排怎麼起步、什麼時候開始。$/, status);
    assert.doesNotMatch(jobsSo(status), /轉/, status);
    assert.equal(jobsSo(status).replace('怎麼起步、什麼時候開始', ''), jobsSo('').replace('怎麼轉、什麼時候轉', ''), status);
  }
});

test('深入說明：孩子版、長輩版不看現在的工作（本來就不講上班）；每一型比較吃力的做法，沒在上班的人讀起來都通', () => {
  for (const career of [CARE_WEAK, FREE_WEAK]) {
    assert.deepEqual(workFitReport({ career, pool: [], name: '小寶', young: true, status: 'student' }), workFitReport({ career, pool: [], name: '小寶', young: true }));
    assert.deepEqual(workFitReport({ career, pool: [], name: '姑婆', old: true, status: 'retired' }), workFitReport({ career, pool: [], name: '姑婆', old: true }));
  }
  for (const [k, d] of Object.entries(NATURE_DAY)) {
    const said = d.idleCope || d.cope;
    assert.doesNotMatch(said, /升遷|下班|辭職|在公司|上班時間/, `${k}：${said}`);
    assert.deepEqual(voiceProblems(said), [], said);
    if (d.idleCope) assert.notEqual(d.idleCope, d.cope, k);
  }
});

test('新興產業的「怎麼開始」不寫「現在的工作」：沒在上班的大人也會看到', () => {
  for (const e of EMERGING) assert.doesNotMatch(e.entry, /現在的工作|現職/, `${e.id}：${e.entry}`);
  assert.match(EMERGING.find((e) => e.id === 'ai').entry, /^不一定要會寫程式：先把 AI 用在手邊的事（寫文案、整理資料、做簡報）/);
});
