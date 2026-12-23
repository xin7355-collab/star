// 工作選單與換跑道：選單資料完整、存檔白名單、適合程度、轉換難度與橋接工作、步驟、時機、修正想法、推薦。離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOB_GROUPS, NATURES, jobOf, jobFit, sanitizeCareer, careerPlan, careerMaster, careerClosing, changeTiming, recommendJobs, overallOf, MAX_TARGETS, TENURES, PRIORITIES, RUNWAYS, TRAIT_KEYS, fitPct, aiNoteOf, familyOf, wageText } from '../js/core/jobs.js';
import { QUESTIONS, scoreQuiz } from '../js/core/quiz.js';
import { lintMaster } from './helpers/copy-lint.js';
import { youLines } from './helpers/you-lines.js';
import { pickTop } from '../js/ui/master.js';
import { readinessOf } from '../js/core/work-profile.js';
import { NATURES as CAREER_NATURES, buildCareer, careerTimeline, TIMELINE_MODE } from '../js/core/career.js';
import { EMERGING } from '../js/core/emerging.js';
import { sanitizePerson } from '../js/core/records.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { personalYearText, PERSONAL_YEAR } from '../js/core/reading.js';

const WX = ['木', '火', '土', '金', '水'];
// 一個「專業技術、研究分析」最強、喜用火木的人
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const YEARS = [
  { year: 2026, level: '偏守', tags: ['正官年', '值太歲'] },
  { year: 2027, level: '順', tags: ['傷官年', '天干是喜用'] },
  { year: 2028, level: '平', tags: ['偏財年'] },
  { year: 2029, level: '守', tags: ['七殺年', '沖太歲'] },
  { year: 2030, level: '偏順', tags: ['正財年'] },
];

test('工作選單：代碼不重複；每個工作都有 1～2 種工作性質、行業五行、要補的能力、怎麼入行、AI 影響；狀態類（學生、待業…）另外標', () => {
  const ids = new Set();
  let jobs = 0;
  for (const g of JOB_GROUPS) {
    for (const x of g.jobs) {
      assert.ok(!ids.has(x.id), `重複：${x.id}`);
      ids.add(x.id);
      if (x.status) continue;
      jobs += 1;
      assert.ok(x.natures.length >= 1 && x.natures.length <= 2 && x.natures.every((k) => NATURES[k]), x.id);
      assert.ok(x.wx.length >= 1 && x.wx.every((w) => WX.includes(w)), x.id);
      assert.ok(x.skills.length > 4 && x.entry.length > 8, x.id);
      assert.ok([0, 1, 2].includes(x.ai), x.id);
    }
  }
  assert.ok(jobs >= 75, `只有 ${jobs} 種工作`);
  assert.deepEqual(JOB_GROUPS.find((g) => g.id === 'status').jobs.map((x) => x.id), ['student', 'jobless', 'homemaker', 'retired']);
  // 工作性質只有一份定義（career.js 轉出 jobs.js 的）
  assert.equal(CAREER_NATURES, NATURES);
});

test('存檔白名單：只收選單裡的代碼、最多 3 個想做的、不重複、不收現在的工作和狀態類；最在意的、能撐多久只收選項；什麼都沒選就不存', () => {
  assert.equal(sanitizeCareer(null), null);
  assert.equal(sanitizeCareer({ current: '', targets: [] }), null);
  assert.deepEqual(sanitizeCareer({ current: 'accountant', tenure: '5-10', priority: 'stable', runway: 'half', targets: ['ai_eng', 'ai_eng', 'accountant', 'student', 'xxx', 'uiux', 'data', 'swe'] }),
    { current: 'accountant', tenure: '5-10', priority: 'stable', runway: 'half', targets: ['ai_eng', 'uiux', 'data'] });
  assert.deepEqual(sanitizeCareer({ current: '<script>', tenure: 'forever', priority: 'money!!', runway: 'never', targets: ['swe'] }), { current: '', tenure: '', priority: '', runway: '', targets: ['swe'] });
  // 只填了最在意的事也算有填（之後才選工作）
  assert.deepEqual(sanitizeCareer({ priority: 'income' }), { current: '', tenure: '', priority: 'income', runway: '', targets: [] });
  assert.equal(MAX_TARGETS, 3);
  assert.ok(TENURES.some((t) => t.value === 'gt10'));
  assert.deepEqual(PRIORITIES.map((x) => x.value), ['', 'fit', 'income', 'stable', 'freedom', 'balance']);
  assert.deepEqual(RUNWAYS.map((x) => x.value), ['', 'none', 'half', 'year']);
  // 名單存檔帶著工作資料；亂填的欄位丟掉
  const raw = { calendar: 'solar', era: 'ad', year: 1990, month: 8, day: 15, leap: false, knowTime: false, time: '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null };
  const p = sanitizePerson({ name: '我', raw, career: { current: 'swe', priority: 'balance', targets: ['product', 'nope'] } });
  assert.deepEqual(p.career, { current: 'swe', tenure: '', priority: 'balance', runway: '', targets: ['product'] });
  assert.equal('career' in sanitizePerson({ name: '我', raw, career: { current: 'nope' } }), false);
});

test('每個工作都有收入、穩定、自由、生活平衡的傾向（1～3）和趨勢產業代碼（對得上新興產業）', () => {
  const trends = new Set(EMERGING.map((e) => e.id));
  for (const g of JOB_GROUPS) {
    for (const x of g.jobs) {
      if (x.status) continue;
      const j = jobOf(x.id);
      for (const t of TRAIT_KEYS) assert.ok([1, 2, 3].includes(j[t.key]), `${x.id} ${t.key}`);
      assert.ok(j.trend === null || trends.has(j.trend), `${x.id} ${j.trend}`);
      assert.ok(aiNoteOf(j).length > 10);
    }
  }
  // 幾個常識：公務員穩定、自由接案自由、業務收入起伏大
  assert.equal(jobOf('civil').stab, 3);
  assert.equal(jobOf('freelancer').free, 3);
  assert.equal(jobOf('sales').stab, 1);
});

test('適合度 0～100：不從 0 起（很不適合顯示 5 分會嚇到人）；三個等級對照 50、66', () => {
  assert.equal(fitPct(-1), 22);
  assert.equal(fitPct(2.5), 50);
  assert.equal(fitPct(4.5), 66);
  assert.ok(fitPct(20) <= 98 && fitPct(-20) >= 15);
});

test('適合程度：工作性質對上命盤最強的類型、行業五行是喜用就高；狀態類不打分', () => {
  const ai = jobFit(jobOf('ai_eng'), { ranked: RANKED, ys: YS }); // expert＋research、火＝喜用
  assert.equal(ai.level, '很適合');
  assert.equal(ai.score, 7);
  assert.match(ai.why[1], /「火」是你的喜用/);
  const acc = jobFit(jobOf('accountant'), { ranked: RANKED, ys: YS }); // finance＋stable、金＝忌神
  assert.equal(acc.level, '要多花力氣');
  assert.match(acc.why[0], /不是你最強的類型/);
  assert.match(acc.why[1], /忌神/);
  assert.equal(jobFit(jobOf('student'), { ranked: RANKED, ys: YS }), null);
});

test('換跑道的時機：變動的訊號落在平以上的年份才推薦；近三年另外挑一年（最好的常在七八年後）；要守的年份裡最重的兩年列為先別裸辭', () => {
  const t = changeTiming(YEARS);
  assert.deepEqual(t.best.map((y) => y.year), [2027, 2028]);
  assert.deepEqual(t.best[0].signals, ['傷官年']);
  assert.equal(t.soon.year, 2027);
  assert.deepEqual(t.avoid, [2026, 2029]);
  assert.deepEqual(changeTiming([]), { best: [], soon: null, avoid: [] });
  // 最好的年份在很後面：近三年還是給一個可以轉的年份
  const late = changeTiming([
    { year: 2026, level: '偏守', score: -1, tags: [] }, { year: 2027, level: '平', tags: [] }, { year: 2028, level: '偏順', tags: [] },
    { year: 2029, level: '偏守', score: -2, tags: [] }, { year: 2030, level: '偏守', score: -1.5, tags: [] }, { year: 2034, level: '順', tags: ['食神年', '沖月支'] },
  ]);
  assert.equal(late.best[0].year, 2034);
  assert.equal(late.soon.year, 2028);
  assert.deepEqual(late.avoid, [2029, 2030], '偏守的有三年：只列最重的兩年，照年份排');
});

test('會計想轉 AI 工程師（跨很大）：先經過跳板工作（資料、IT、產品，不會是作業員）、先別裸辭；方向對；今年注意就建議明年再轉', () => {
  const r = careerPlan({ current: 'accountant', tenure: '5-10', targets: ['ai_eng'], ranked: RANKED, ys: YS, years: YEARS, age: 36 });
  const it = r.items[0];
  assert.equal(it.distance, 'far');
  assert.ok(['data', 'it_admin', 'product'].includes(it.bridge.id), it.bridge.id);
  assert.match(it.plan[0], /先不要裸辭/);
  assert.match(it.plan[1], new RegExp(`先轉到「${it.bridge.name}」`));
  assert.match(it.plan[3], /做很久了，舊經驗別丟/); // 年資 5～10 年
  assert.ok(it.delta > 0);
  assert.ok(r.notes.some((n) => n.tone === 'good' && /方向是對的/.test(n.text)));
  assert.ok(r.notes.some((n) => /2026.*不建議裸辭.*2027 年再轉/.test(n.text)));
  // 沒填最在意的事、能撐多久：準備好再換；總評一段話講完天賦、現況、路線、時機
  assert.equal(r.path.id, 'prep');
  assert.equal(r.path.year, 2027);
  const m = careerMaster(r, [{ label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'] }]);
  // 斷語一句話；天賦、現況、路線、時機逐點講，原因寫在每一點底下
  assert.equal(m.verdict, '你天賦屬專業技術型，宜準備好再換到「AI 工程師」；2027 年主改變，是轉換的好時機。');
  // 老師叮嚀（口吻範本：先拚一個、時間到再動、不用急）
  assert.equal(m.closing, '2027 年再轉「AI 工程師」：這之前補能力、存生活費；沒成，「硬體研發工程師」也走得通。', '備案：綜合推薦裡不是目標、也不是現在工作的第一個');
  assert.equal(m.badge, '準備好再換');
  assert.equal(m.points[0].claim, '天賦：專業技術型');
  // 依據最後是數字時空一格再接中文（第二十七輪：以前是「生命靈數 7都指向」）
  assert.match(m.points[0].because, /^八字：正印格、生命靈數 7 都指向這一型。把一門技術做深。$/);
  assert.match(careerMaster(r, [{ label: '專業技術型', desc: '把一門技術做深。', edge: '專精', trap: '', sources: ['八字：偏印格'] }]).points[0].because, /^八字：偏印格指向這一型/); // 只有一個依據不說「都」
  const cur = m.points.find((p) => /^現在的「會計」：綜合 \d+$/.test(p.claim));
  assert.equal(cur.tone, 'bad'); // 命理看要多花力氣
  assert.match(cur.because, /^綜合看命理天賦 \d+.*；命理上屬「要多花力氣」。$/);
  const route = m.points.find((p) => p.claim === '建議路線：準備好再換到「AI 工程師」');
  assert.match(route.because, /比現在的工作更適合你，但還沒準備好：先補能力/); // 沒填技能、證照：算不出準備度，只講方向
  assert.equal(route.so, r.path.steps[0]);
  const when = m.points.find((p) => p.claim === '2027 年是轉換的好時機');
  assert.match(when.because, /^2027 年流年「順」，逢傷官年（主改變、表現）：宜轉換、開新局。$/);
  assert.match(when.so, /^正式離職排在 2027 年；2026 年、2029 年流年要守，那兩年先別裸辭/);
  // 「先別裸辭」已經寫在時機那一點的做法，化解只留完整的路線步驟
  assert.deepEqual(m.remedies.map((x) => x.title), ['建議路線：準備好再換到「AI 工程師」']);
  assert.deepEqual(lintMaster(m), []);
  // #287：斷語講過的天賦、路線、那一年不進三行結論（以前三行是「天賦：…」「建議路線：…」，斷語剛講完又唸一次）；
  // 三行改講斷語沒講的：現在的工作合不合、還有哪些方向（直接點名，斷語講過的工作不再列）
  assert.deepEqual(m.points.filter((p) => p.inVerdict).map((p) => p.claim), ['天賦：專業技術型', '建議路線：準備好再換到「AI 工程師」', '2027 年是轉換的好時機']);
  const recClaim = `轉行也可以考慮：${r.recommend.slice(0, 3).map((s) => `「${s.job.name}」`).filter((n) => !m.verdict.includes(n)).join('')}`;
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), [cur.claim, recClaim]);
  assert.ok(!recClaim.includes('「AI 工程師」'), recClaim);
  // 斷語太長、拿掉天賦時，天賦那一點照樣進三行（用斷語實際的字判斷）
  const longTalent = careerMaster(r, [{ label: '專業技術型'.repeat(12), desc: '把一門技術做深。', edge: '專精', trap: '' }]);
  assert.ok(!longTalent.verdict.includes('天賦屬'), longTalent.verdict);
  assert.equal(longTalent.points[0].inVerdict, false);
  assert.equal(pickTop(longTalent.points)[0], longTalent.points[0]);
  assert.ok(m.remedies[0].steps.some((t) => /先到「.+」累積經驗/.test(t)), '跨很大要有跳板');
  assert.ok(m.combos.every((c) => Array.isArray(c.go) && c.go.length === 2));
});

// 2026-12-13 口吻範本（當面算命的老師）：「考不上才去學才藝」——先拚一個、沒成有備案；最後講什麼時候動、不用急
test('工作的老師叮嚀：依建議路線組，先拚一個、沒成有備案；今年就排得上說「今年就轉」；60 字內，工作名稱太長就不帶備案', () => {
  const base = { current: 'accountant', targets: ['ai_eng'], ranked: RANKED, ys: YS, years: YEARS, age: 36 };
  const close = (o) => careerMaster(careerPlan({ ...base, ...o }), []).closing;
  assert.equal(close({ runway: 'none' }), '「AI 工程師」先當副業：每個月有穩定收入再轉，現在不用急著辭。');
  assert.equal(close({ runway: 'year' }), '全力拚「AI 工程師」，沒成「硬體研發工程師」也走得通：給自己一年，拼一下就有。');
  // 直接組路線：每一種都有自己的一句；年份帶實歲
  const job = (name, id = name) => ({ id, name });
  const plan = (path, o = {}) => ({ path, items: [], from: null, years: [{ year: 2026 }], ...o });
  const recs = [{ job: job('資料分析師') }];
  assert.equal(careerClosing(plan({ id: 'prep', target: job('AI 工程師'), year: 2026 }), recs, 1990), '今年就轉「AI 工程師」：這之前補能力、存生活費；沒成，「資料分析師」也走得通。');
  assert.equal(careerClosing(plan({ id: 'prep', target: job('AI 工程師'), year: 2028 }), [], 1990), '2028 年（38 歲）再轉「AI 工程師」：這之前補能力、存生活費，不用急。');
  // 撐到月退：總結已經講「撐到哪一年領月退，先備好…」，叮嚀講現在做什麼和備案（2026-12-13：以前逐字重講總結）
  assert.equal(careerClosing(plan({ id: 'pension', target: job('保全'), year: 2031 }), recs, 1990), '下班時間先把能考的證照考起來；「保全」沒成，「資料分析師」也走得通。');
  assert.equal(careerClosing(plan({ id: 'pension', target: job('保全'), year: 2031 }), [], 1990), '下班時間先把能考的證照考起來：有月退墊底，轉行從基層做起也不怕。');
  assert.equal(careerClosing(plan({ id: 'try', target: job('咖啡師') }), recs, 1990), '先兼職試「咖啡師」：做得來再轉，不合就換「資料分析師」試。');
  assert.equal(careerClosing(plan({ id: 'explore', target: null }), recs, 1990), '方向不用急著定：每個方向試三個月，做了才知道合不合。');
  assert.equal(careerClosing(plan({ id: 'start', target: job('護理師') }), recs, 1990), '先拚「護理師」，沒成「資料分析師」也走得通：做一兩年，方向自然清楚。');
  // 備案不會是目標本身，也不會是現在的工作
  assert.equal(careerClosing(plan({ id: 'switch', target: job('AI 工程師') }, { from: job('資料分析師') }), recs, 1990), '全力拚「AI 工程師」：給自己一年，拼一下就有。');
  // 太長（工作名稱很長）：先拿掉備案，還太長就用不帶名稱的講法；每一句都在 60 字內
  const long = job('電腦系統設計及分析師兼資訊安全與網路架構規劃顧問');
  const longs = [
    careerClosing(plan({ id: 'switch', target: long }), [{ job: long }, { job: job('另一個很長的工作名稱另一個很長的工作名稱') }], 1990),
    careerClosing(plan({ id: 'prep', target: long, year: 2028 }), [{ job: job('另一個很長的工作名稱另一個很長的工作名稱') }], 1990),
    careerClosing(plan({ id: 'try', target: long }), recs, 1990),
  ];
  for (const t of longs) assert.ok(t && t.length <= 60, t);
  assert.equal(longs[0], '全力拚「電腦系統設計及分析師兼資訊安全與網路架構規劃顧問」：給自己一年，拼一下就有。');
  assert.equal(careerClosing({ path: null, items: [], from: null, years: [] }, [], 1990), '', '什麼都沒有就不硬寫');
});

test('建議路線看你最在意的事和能撐多久：收入不能變少→副業先行；能撐一年→全力轉換；最在意穩定卻想去自媒體→副業先行', () => {
  const base = { current: 'accountant', targets: ['ai_eng'], ranked: RANKED, ys: YS, years: YEARS, age: 36 };
  assert.equal(careerPlan({ ...base, runway: 'none' }).path.id, 'side');
  assert.equal(careerPlan({ ...base, runway: 'year' }).path.id, 'switch');
  assert.equal(careerPlan({ ...base, runway: 'half' }).path.id, 'prep');
  // 自媒體的穩定偏低：最在意穩定的人，除非存款撐得了一年，都先當副業；還會直說這一項偏低
  const creator = careerPlan({ current: 'accountant', targets: ['creator'], priority: 'stable', runway: 'half', ranked: [{ key: 'create', label: '創意表達型', count: 3 }, { key: 'public', label: '公眾溝通型', count: 2 }], ys: YS, years: YEARS, age: 30 });
  assert.equal(creator.path.id, 'side');
  assert.ok(creator.notes.some((n) => n.tone === 'bad' && /你最在意「穩定」，但「內容創作者／自媒體」的穩定偏低/.test(n.text)));
  // 最在意收入、想去的收入也高：講出來
  const income = careerPlan({ ...base, priority: 'income' });
  assert.ok(income.notes.some((n) => n.tone === 'good' && /正好符合你最在意的「收入」/.test(n.text)));
  // 最在意的那一項變差：也講
  const worse = careerPlan({ current: 'civil', targets: ['freelancer'], priority: 'stable', ranked: RANKED, ys: YS, years: YEARS, age: 30 });
  assert.ok(worse.notes.some((n) => /你最在意「穩定」，但「自由接案」的穩定偏低/.test(n.text)));
});

test('沒有想做的工作：留下往上走（衝的年份爭取升遷加薪）；還沒選任何東西：總評請他先填', () => {
  const stay = careerPlan({ current: 'swe', ranked: RANKED, ys: YS, years: YEARS, age: 30 });
  assert.equal(stay.path.id, 'stay');
  assert.equal(stay.path.year, 2027); // 2027 偏順以上又有傷官（轉換）的訊號
  assert.ok(stay.path.steps.some((t) => /2027 年：衝的年份，爭取升遷、加薪/.test(t)));
  const sm = careerMaster(stay, []);
  assert.match(sm.verdict, /；2027 年主改變，是衝的年份。$/);
  // 總結已經講「留在…往上走；2027 年…是衝的年份」：叮嚀不再講往上走，只講那一年開口要什麼和備案（2026-12-13）
  assert.equal(sm.closing, '2027 年開口爭取升遷；真的待不下去，「硬體研發工程師」也走得通。');
  assert.ok(sm.points.some((p) => p.claim === '2027 年是衝的年份'));
  assert.deepEqual(lintMaster(sm), []);
  const none = careerPlan({ ranked: RANKED, ys: YS, years: YEARS });
  assert.equal(none.path, null);
  const nm = careerMaster(none, [{ label: '專業技術型', desc: '把一門技術做深。', edge: '專精', trap: '' }]);
  assert.match(nm.verdict, /^你天賦屬專業技術型，最合「.+」；先填「你的狀況」/);
  assert.equal(nm.closing, '先拚「AI 工程師」，沒成「硬體研發工程師」也走得通：方向定了就專心準備。', '還沒填狀況：先拚綜合推薦第一個，第二個是備案');
  assert.deepEqual(lintMaster(nm), []);
});

test('想換的沒有比現在適合：直說，路線是「先換環境，不急著換行」；想換的對你都要多花力氣：不說方向對', () => {
  const worse = careerPlan({ current: 'swe', targets: ['admin'], ranked: RANKED, ys: YS, years: YEARS, age: 36 });
  assert.ok(worse.notes.some((n) => n.tone === 'bad' && /換公司、換部門/.test(n.text)));
  assert.equal(worse.path.id, 'move');
  const wm = careerMaster(worse, []);
  assert.match(wm.verdict, /^你宜先換環境，不急著換行；/);
  // 斷語已經講了「宜先換環境，不急著換行」：叮嚀不再從這句講起
  assert.equal(wm.closing, '「行政／助理」先當興趣：換了環境還是更喜歡它，再換行也不遲。');
  assert.deepEqual(lintMaster(wm), []);
  assert.match(wm.points.find((p) => /^建議路線/.test(p.claim)).because, /綜合都沒有比現在的「軟體工程師」高出 5 分以上/);
  const both = careerPlan({ current: 'accountant', targets: ['admin'], ranked: RANKED, ys: YS, age: 36 });
  assert.ok(!both.notes.some((n) => /方向是對的/.test(n.text)), '兩個都不適合時，比現在稍好不等於方向對');
  assert.ok(both.notes.some((n) => /例行的部分容易被 AI 自動化/.test(n.text))); // 行政 AI 影響高
});

test('方向太分散、養成期長的工作、現在和想去的都適合：各有提醒', () => {
  const r = careerPlan({ current: 'hw_rd', targets: ['nurse', 'realestate', 'ai_eng'], ranked: RANKED, ys: YS, age: 40 });
  assert.ok(r.notes.some((n) => /要相關科系和國考.*先從相關的輔助工作開始/.test(n.text)));
  const scattered = careerPlan({ current: 'student', targets: ['realestate', 'chef', 'psych'], ranked: RANKED, ys: YS, age: 20 });
  assert.ok(scattered.notes.some((n) => /方向差很多/.test(n.text)));
  const good = careerPlan({ current: 'swe', targets: ['ai_eng'], ranked: RANKED, ys: YS, age: 30 });
  assert.ok(good.notes.some((n) => /想離開現在的地方/.test(n.text)));
});

test('還沒有工作（學生、全職照顧家庭、退休）：從頭開始的步驟；相近的工作：內部轉調、同業跳槽', () => {
  const st = careerPlan({ current: 'student', targets: ['swe'], ranked: RANKED, ys: YS, age: 21 });
  assert.equal(st.items[0].distance, 'start');
  assert.match(st.items[0].plan[0], /實習、兼職/);
  const hm = careerPlan({ current: 'homemaker', targets: ['admin'], ranked: RANKED, ys: YS, age: 45 });
  assert.match(hm.items[0].plan[0], /兼職或時間彈性/);
  const near = careerPlan({ current: 'swe', targets: ['data'], ranked: RANKED, ys: YS, age: 30 });
  assert.equal(near.items[0].distance, 'near');
  assert.match(near.items[0].plan[1], /3～6 個月/);
  const mid = careerPlan({ current: 'accountant', tenure: 'gt10', targets: ['purchase'], ranked: RANKED, ys: YS, age: 45 }); // 不同類、都有「理財經營」
  assert.equal(mid.items[0].distance, 'mid');
  assert.ok(mid.items[0].plan.some((t) => /帶著舊專業轉/.test(t)));
});

test('綜合推薦：不含已選的；30 歲以上不推要從頭讀科系、考國考的工作；依綜合分數排', () => {
  const ranked = [{ key: 'care', label: '助人服務型', count: 3 }, { key: 'expert', label: '專業技術型', count: 2 }];
  const ys = { primary: '木', secondary: '土', avoid: ['金'] };
  const young = recommendJobs({ ranked, ys, n: 30, age: 20 });
  assert.ok(young.some((s) => s.job.long), '年輕人可以推醫護');
  const older = recommendJobs({ ranked, ys, n: 30, age: 45, exclude: ['caregiver'] });
  assert.ok(older.every((s) => !s.job.long && s.job.id !== 'caregiver'));
  for (let i = 1; i < older.length; i += 1) assert.ok(older[i - 1].overall.score >= older[i].overall.score);
});

test('職業運動員要從小培訓：30 歲以上不推；自己選了，提醒走教練、運動指導，不說「養成好幾年」也不要求科系', () => {
  const ranked = [{ key: 'public', label: '公眾溝通型', count: 4 }, { key: 'expert', label: '專業技術型', count: 2 }];
  const ys = { primary: '火', secondary: '木', avoid: ['金', '水'] };
  assert.ok(recommendJobs({ ranked, ys, n: 120, age: 22 }).some((s) => s.job.id === '3421'), '年輕人可以推');
  assert.ok(!recommendJobs({ ranked, ys, n: 120, age: 36 }).some((s) => s.job.id === '3421'));
  const plan = careerPlan({ current: 'sales', targets: ['3421'], ranked, ys, age: 36 });
  assert.deepEqual(plan.notes.filter((x) => x.text.startsWith('「運動員」')).map((x) => x.text),
    ['「運動員」要從小培訓、二十幾歲就要有成績；30 歲以後很難從頭當職業選手，喜歡這一行可以走教練、運動指導、賽事或運動用品。'], '不說「方向是對的」');
  const r = readinessOf(jobOf('3421'), { edu: 'ba', major: 'it' });
  assert.ok(!r.gaps.some((t) => /相關科系/.test(t)), '選手不看科系');
});

test('軍職要從志願役或軍校進去（招募年齡多半到 32 歲）：33 歲以上、不在軍中的人不推；已經在軍中的照推（換專長）；選了會照實提醒', () => {
  // 41 歲的平民曾被推「軍職：醫務、衛勤」綜合 89 分（志願士兵 18～32 歲，預官預士班一般 20～32 歲）
  const ranked = [{ key: 'care', label: '助人服務型', count: 3 }, { key: 'expert', label: '專業技術型', count: 2 }];
  const ys = { primary: '木', secondary: '金', avoid: ['火', '土'] };
  const mil = (list) => list.filter((s) => s.job.id.startsWith('mil_') || s.job.id === '0100').map((s) => s.job.id);
  assert.deepEqual(mil(recommendJobs({ ranked, ys, n: 120, age: 41 })), [], '41 歲平民');
  assert.deepEqual(mil(recommendJobs({ ranked, ys, n: 120, age: 33 })), [], '33 歲平民');
  assert.ok(mil(recommendJobs({ ranked, ys, n: 120, age: 32 })).includes('mil_med'), '32 歲還來得及');
  assert.ok(mil(recommendJobs({ ranked, ys, n: 120, age: 41, service: 'mil' })).includes('mil_med'), '已經在軍中，換專長照推');
  // 自己選了：不說「方向是對的」，講年齡上限和走得進去的路
  const plan = careerPlan({ current: 'sales', targets: ['mil_med'], ranked, ys, age: 41 });
  const note = plan.notes.filter((x) => x.text.startsWith('「軍職：醫務、衛勤」'));
  assert.equal(note.length, 1, JSON.stringify(plan.notes));
  assert.match(note[0].text, /招募年齡上限多半是 32 歲.*41 歲從民間入伍已經超過/);
  assert.ok(!plan.recommend.some((s) => s.job.id.startsWith('mil_')));
  // 已經在軍中的人選同一個：不提醒年齡
  const inside = careerPlan({ current: 'mil_comm', targets: ['mil_med'], ranked, ys, age: 41 });
  assert.ok(!inside.notes.some((x) => /招募年齡/.test(x.text)));
  // 準備度不拿「要相關科系才能考照」講軍職
  assert.ok(!readinessOf(jobOf('mil_med'), { edu: 'ba', major: 'it' }).gaps.some((t) => /相關科系的學歷才能考照/.test(t)));
});

test('綜合分數：沒有的指標不算、權重重新分配；在意收入時用真實月薪比，不是本 App 自己判斷的高中低', () => {
  const ranked = [{ key: 'expert', label: '專業技術型', count: 3 }];
  const tele = jobOf('2153');
  const fit = jobFit(tele, { ranked, ys: null });
  const base = overallOf(tele, { fit });
  // 只有命理天賦（0.25）和 AI 與未來性（0.1）：按比例算，不是把沒有的當 0 分
  const [talent, future] = base.parts.map((x) => x.value);
  assert.equal(base.score, Math.round((0.25 * talent + 0.1 * future) / 0.35));
  const income = PRIORITIES.find((x) => x.value === 'income');
  const rich = overallOf(tele, { fit, priority: income }).parts.find((x) => x.key === 'priority');
  assert.equal(rich.label, '你在意的收入');
  assert.equal(rich.value, 85, '月薪 9.7 萬：3 萬到 12 萬之間取對數');
  const courier = jobOf('8321');
  assert.ok(overallOf(courier, { fit: jobFit(courier, { ranked }), priority: income }).parts.find((x) => x.key === 'priority').value < 20);
  // 沒有調查數字（軍職、部分官方職業）：用本 App 判斷的高中低，換成同一級有數字工作的月薪中位數，和有數字的同一把尺。
  // 上一版直接給 90 分，沒有資料的「偏高」會贏過真的月薪 9.7 萬的電信工程師
  const incomeOf = (id) => overallOf(jobOf(id), { fit: jobFit(jobOf(id), { ranked }), priority: income }).parts.find((x) => x.key === 'priority').value;
  assert.equal(jobOf('3155').pay, 3);
  assert.ok(!jobOf('3155').wage.month);
  assert.ok(incomeOf('3155') < incomeOf('2153'));
  assert.ok(incomeOf('mil_comm') > 0);
  // 在意收入的推薦，前 10 名的平均月薪比不填的高
  const avg = (xs) => xs.filter((x) => x.job.wage.month).reduce((a, x, _, arr) => a + x.job.wage.month / arr.length, 0);
  assert.ok(avg(recommendJobs({ ranked, priority: income })) > avg(recommendJobs({ ranked })));
  // 推薦不含沿用常見工作的官方細類（同一個工作不出現兩次）
  assert.ok(recommendJobs({ ranked, n: 60 }).every((x) => !x.job.like && !x.job.status));
});

test('用實際的命盤跑一次：每一行都是真的文字', () => {
  const today = { y: 2026, m: 11, d: 27 };
  const input = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' };
  const bazi = buildBazi(input, { gender: '男', today });
  const r = buildCareer({ bazi, birth: input.date, today, lifePathNumber: 5 });
  const L = buildLifeline({ bazi, ziwei: buildZiwei(input, { gender: '男', at: today }), birth: input.date, today, gender: '男' });
  const plan = careerPlan({ current: 'sales', tenure: '3-5', priority: 'balance', runway: 'half', targets: ['product', 'creator', 'civil'], ranked: r.ranked, ys: yongShen(bazi), years: L.years, age: 36 });
  // 工作運時間軸：10 年、每年衝穩守其中一個；前三年接上未來三年的做什麼、小心什麼
  const tl = careerTimeline(L.years, r.future);
  assert.equal(tl.length, 10);
  assert.ok(tl.every((y) => TIMELINE_MODE[y.mode] && y.focus));
  assert.ok(tl.slice(0, 3).every((y) => y.detail && y.detail.doList.length));
  assert.ok(tl.every((y) => (y.mode === 'hold') === (y.level === '偏守' || y.level === '守')));
  const m = careerMaster(plan, r.natures);
  assert.deepEqual(lintMaster(m), []);
  const lines = [m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...m.why.map((w) => w.text), ...m.remedies.flatMap((x) => [x.title, ...x.steps]), ...m.boosts,
    ...plan.items.flatMap((it) => [...it.fit.why, ...it.plan, it.ai.note]), ...plan.recommend.flatMap((s) => s.fit.why)];
  for (const t of lines) assert.ok(typeof t === 'string' && t.length > 4 && !/undefined|null|NaN/.test(t), t);
});

test('綜合推薦看得到不同方向（使用者回饋：轉行工作不要只有一個、要告訴我原因）：同一類只推 1 個、同一大類最多 3 個，被擠掉的寫在「同一類還有」；每個都附原因和轉換難度；總評列 3 個方向', () => {
  const ranked = ['sales', 'free', 'create', 'public'].map((key, i) => ({ key, label: NATURES[key].label, count: 4 - i }));
  const ys = { primary: '火', secondary: '木', avoid: ['金', '水'] };
  const rec = recommendJobs({ ranked, ys, n: 10 });
  assert.equal(rec.length, 10);
  const fam = (x) => (x.soc ? x.soc.slice(0, 3) : x.group);
  const count = (key) => rec.reduce((m, s) => m.set(key(s.job), (m.get(key(s.job)) || 0) + 1), new Map());
  assert.ok([...count(fam).values()].every((n) => n <= 1), '同一類只推 1 個');
  assert.ok([...count((x) => x.group).values()].every((n) => n <= 3), '同一大類最多 3 個');
  // 原本這個命盤前 10 名有 5 個是擺攤；官方太粗的攤販三類由細分的代表，不另外推
  assert.ok(rec.filter((s) => s.job.group === 'vendor').length <= 2);
  assert.ok(!rec.some((s) => ['5211', '5212', '9402'].includes(s.job.id)));
  assert.ok(rec.some((s) => s.similar.length), '被擠掉的同類工作留在「同一類還有」');
  // 原因：每個 1～3 句；從現在的工作轉過去差多遠
  const plan = careerPlan({ current: '4110', targets: ['9402'], ranked, ys, years: [], name: '你', age: 36 });
  for (const s of plan.recommend) {
    assert.ok(s.reasons.length >= 1 && s.reasons.length <= 3, s.job.name);
    assert.ok(DISTANCE_KEYS.includes(s.distance), `${s.job.name} ${s.distance}`);
  }
  assert.match(plan.recommend[0].reasons[0], /^命理：工作性質是你命盤裡排得前面的「/);
  // 老師總評：不是只推一個，前 3 個各附原因
  const m = careerMaster(plan, []);
  // 結論直接點名斷語沒講過的方向（斷語講的是試做「街頭非餐飲小販」）
  const p = m.points.find((x) => x.claim.startsWith('轉行也可以考慮：'));
  assert.ok(p, m.points.map((x) => x.claim).join('｜'));
  assert.equal(p.claim, `轉行也可以考慮：${plan.recommend.slice(0, 3).map((s) => `「${s.job.name}」`).join('')}`);
  assert.ok(p.claim.length <= 40);
  for (const s of plan.recommend.slice(0, 3)) assert.ok(p.because.includes(`「${s.job.name}」綜合 ${s.overall.score}`), s.job.name);
  assert.deepEqual(lintMaster(m), []);
});
const DISTANCE_KEYS = ['near', 'mid', 'far', 'easy'];

// 一張推薦卡在畫面上看得到的東西：工作性質、綜合分數、每一項分數、收入。這些都一樣，兩張卡就只差名字
const cardOf = (s) => [[...s.job.natures].sort().join(), s.overall.score, s.overall.parts.map((x) => `${x.key}${x.value}`).join(), wageText(s.job)].join('|');

test('綜合推薦不重複（使用者回饋：兩張卡分數、原因、收入一模一樣）：同一個官方小類只推 1 個；工作性質、分數、收入都一樣的只佔一個位置，其餘寫在「同一類還有」', () => {
  // 虛構命盤：專業技術、變動移動排前面，喜用水。以前前 10 名同時有 3151 輪機長和 3152 艙面監管（同一小類 315、
  // 薪資調查是同一筆、分數一樣），AI 工程師和資安工程師（工作性質一樣、分數一樣、同一筆薪資）也各佔一個位置
  const ranked = ['expert', 'mobile', 'research', 'stable'].map((key, i) => ({ key, label: NATURES[key].label, count: 4 - i }));
  const ys = { primary: '水', secondary: '金', avoid: ['火', '土'] };
  const rec = recommendJobs({ ranked, ys, age: 36, n: 10 });
  const ids = rec.map((s) => s.job.id);
  assert.equal(rec.length, 10);
  assert.ok(!(ids.includes('3151') && ids.includes('3152')), ids.join(' '));
  const ship = rec.find((s) => s.job.id === '3151');
  assert.ok(ship && ship.similar.some((x) => x.id === '3152'), '艙面監管沒有不見：寫在輪機長的「同一類還有」');
  assert.ok(!(ids.includes('ai_eng') && ids.includes('security')), ids.join(' '));
  assert.ok(rec.find((s) => s.job.id === 'ai_eng').similar.some((x) => x.id === 'security'));
  assert.equal(new Set(rec.map((s) => familyOf(s.job))).size, rec.length);
  assert.equal(new Set(rec.map(cardOf)).size, rec.length);
});

test('綜合推薦：隨便哪一種命盤（有沒有做測驗、在意什麼、幾歲），前 10 名都不會有兩張只差名字的卡，被併掉的寫在留下來的那一張底下', () => {
  const KEYS = Object.keys(NATURES);
  let seed = 20261213;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const shuffle = (a) => a.map((x) => [rnd(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const quizzes = [null, scoreQuiz(QUESTIONS.map((q, i) => 1 + ((i * 7) % 5))), scoreQuiz(QUESTIONS.map((q) => (q.part === 'interest' ? 3 : 4)))];
  let folded = 0;
  for (let i = 0; i < 240; i += 1) {
    const ranked = shuffle(KEYS).slice(0, 2 + (i % 3)).map((key, j) => ({ key, label: NATURES[key].label, count: 4 - j }));
    const w = shuffle(WX);
    const ys = i % 5 ? { primary: w[0], secondary: w[1], avoid: [w[3], w[4]] } : null;
    const priority = PRIORITIES[i % PRIORITIES.length].attr ? PRIORITIES[i % PRIORITIES.length] : null;
    const rec = recommendJobs({ ranked, ys, quiz: quizzes[i % quizzes.length], priority, age: 22 + (i % 40), n: 10 });
    const tag = `#${i} ${rec.map((s) => s.job.id).join(' ')}`;
    assert.equal(rec.length, 10, tag);
    assert.equal(new Set(rec.map((s) => familyOf(s.job))).size, rec.length, `同一個官方小類只推 1 個：${tag}`);
    assert.equal(new Set(rec.map(cardOf)).size, rec.length, `只差名字的卡只推 1 張：${tag}`);
    for (const s of rec) {
      assert.ok(s.similar.length <= 3, tag);
      // 掛在底下的是同一類（同一個小類、同一大類，或工作性質一樣），不是隨便塞
      for (const x of s.similar) {
        assert.ok(!rec.some((r) => r.job.id === x.id), `${x.id} 已經在推薦裡，不用再列一次：${tag}`);
        assert.ok(familyOf(x) === familyOf(s.job) || x.group === s.job.group || [...x.natures].sort().join() === [...s.job.natures].sort().join(), `${s.job.id} 底下的 ${x.id}：${tag}`);
      }
      folded += s.similar.length;
    }
  }
  assert.ok(folded > 0);
});

test('年份帶實歲（使用者：「年份會發生的事情，都括弧幾歲」）：給了出生年，斷語、時機、路線步驟、提醒都寫「2027（37 歲）」；沒給只寫「2027 年」，不猜歲數', () => {
  const base = { current: 'accountant', tenure: '5-10', targets: ['ai_eng'], ranked: RANKED, ys: YS, years: YEARS, age: 36 };
  const talent = [{ label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'] }];
  const aged = careerPlan({ ...base, birthYear: 1990 });
  assert.equal(aged.birthYear, 1990);
  const m = careerMaster(aged, talent); // 出生年跟著計畫走，畫面只要傳給 careerPlan
  assert.equal(m.verdict, '你天賦屬專業技術型，宜準備好再換到「AI 工程師」；2027（37 歲）主改變，是轉換的好時機。');
  const when = m.points.find((p) => p.claim === '2027（37 歲）是轉換的好時機');
  assert.ok(when, m.points.map((p) => p.claim).join('｜'));
  assert.match(when.so, /^正式離職排在 2027（37 歲）；2026（36 歲）、2029（39 歲）流年要守，那兩年先別裸辭/);
  assert.deepEqual(aged.path.steps.filter((t) => /^\d{4}/.test(t)).map((t) => t.slice(0, 11)), ['2026（36 歲）：', '2027（37 歲）：']);
  assert.ok(aged.notes.some((n) => /^今年 2026（36 歲）流年「偏守」，不建議裸辭.*2027（37 歲）再轉。$/.test(n.text)));
  assert.deepEqual(lintMaster(m, { birthYear: 1990 }), []);
  // 明確傳的出生年蓋過計畫裡的（沒有就用計畫的）
  assert.match(careerMaster(aged, talent, 1991).verdict, /2027（36 歲）/);

  // 沒給出生年：年份照舊、沒有歲數；同一張卡拿去用出生年檢查會被抓到，證明檢查真的在看年份
  const plain = careerPlan(base);
  assert.equal(plain.birthYear, null);
  const pm = careerMaster(plain, talent);
  const text = [pm.verdict, ...pm.points.flatMap((p) => [p.claim, p.because, p.so]), ...pm.why.map((w) => w.text), ...pm.remedies.flatMap((x) => x.steps)].join('\n');
  assert.ok(!/歲）/.test(text), text);
  assert.ok(pm.points.some((p) => p.claim === '2027 年是轉換的好時機'));
  assert.deepEqual(lintMaster(pm), []);
  assert.ok(lintMaster(pm, { birthYear: 1990 }).some((t) => t.startsWith('年份要括號歲數')));
  // 出生年不是整數（資料壞掉）當作沒給，不寫出「NaN 歲」
  assert.equal(careerPlan({ ...base, birthYear: '1990' }).birthYear, null);

  // 軍職月退的年份也帶歲數：15 年、再 5 年（2031）服滿 20 年
  const LIFE10 = Array.from({ length: 10 }, (_, i) => ({ year: 2026 + i, level: i === 1 ? '順' : '平', tags: i === 1 ? ['傷官年'] : [] }));
  const mil = { current: 'mil_comm', service: 'mil', rank: 'nco', svcYears: '15', targets: ['2512'], ranked: RANKED, ys: YS, years: LIFE10, age: 35 };
  const pen = careerPlan({ ...mil, birthYear: 1991 });
  assert.equal(pen.path.id, 'pension');
  assert.match(pen.notes[0].text, /^2031（40 歲）服滿 20 年（還要 5 年）才能請領月退俸/);
  assert.ok(!/可能/.test(pen.notes[0].text));
  assert.match(pen.path.title, /^撐到 2031（40 歲）領月退，先備好「/);
  const pm2 = careerMaster(pen, talent);
  // 2031 流年「平」、沒有變動的訊號，工作時間軸標「穩」：講「照計畫轉換」，不講「好時機」（第三十六輪）
  const penWhen = pm2.points.find((p) => /^2031（40 歲）/.test(p.claim));
  assert.equal(penWhen.claim, '2031（40 歲）照計畫轉換');
  assert.match(penWhen.because, /^2031（40 歲）服滿 20 年，有月退墊底再轉最划算；那一年流年「平」。$/);
  assert.deepEqual(lintMaster(pm2, { birthYear: 1991 }), []);
  assert.match(careerPlan(mil).notes[0].text, /^2031 年服滿 20 年（還要 5 年）/);
});

test('工作方向（未滿 18 歲）：只講天賦和將來的方向——不比現在的工作、不排轉換路線、不講面試和遞辭呈；工作運從 18 歲那年排起', () => {
  // 2026-12-15 用虛構的六歲小孩重現大人版：斷語「先填「小寶的狀況」（現在的工作…）」、三行結論「2031（11 歲）是轉換的好時機」
  // 「面試、簽約、遞辭呈的日子，用「運勢 → 挑日子」挑順的」，天賦的做法是「面試、寫履歷、談升遷時…」
  const today = { y: 2026, m: 12, d: 15 };
  const KID_ADULT = /轉行|面試|遞辭呈|辭職|履歷|升遷|加薪|兼職|下班|裸辭|生活費|現在的工作|擇日|起卦|要不要換|轉換的好時機|建議路線/;
  const QUIZ0 = { riasec: { R: 30, I: 40, A: 75, S: 60, E: 80, C: 20 }, big5: { E: 72, A: 55, C: 35, S: 50, O: 70 } };
  // 存過大人才有的欄位（例如以前誤填）：孩子一律不算
  const saved = { current: '2512', tenure: 'gt10', runway: 'none', when: 'soon', mode: 'office', service: 'mil', svcYears: '15', priority: 'stable' };
  const seen = { rec: 0, mine: 0, quiz: 0, low: 0, multi: 0 };
  for (let i = 0; i < 24; i += 1) {
    const by = 2009 + (i % 12);
    const input = { date: { y: by, m: 1 + ((i * 5) % 12), d: 1 + ((i * 7) % 28) }, time: { h: (i * 3) % 24, mi: 0 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' };
    const age = today.y - by - (today.m < input.date.m || (today.m === input.date.m && today.d < input.date.d) ? 1 : 0);
    assert.ok(age < 18, `${by}`);
    const gender = i % 2 ? '女' : '男';
    const bazi = buildBazi(input, { gender, today });
    const from = by + 18;
    const r = buildCareer({ bazi, birth: input.date, today, lifePathNumber: 1 + (i % 9), from });
    const L = buildLifeline({ bazi, birth: input.date, today, gender, years: 30, from });
    assert.deepEqual([L.years[0].year, L.years[0].age, L.years.length], [from, 18, 30]);
    // 前三年的做什麼、小心什麼也是 18 歲起那三年（不是今年起：對不上就沒有細節）
    assert.ok(careerTimeline(L.years, r.future).slice(0, 3).every((y) => y.detail && y.detail.year === y.year), `${by}`);
    const targets = [[], ['doctor', 'uiux'], ['3421', 'creator', 'mil_comm']][i % 3];
    const plan = careerPlan({ ...saved, targets, ranked: r.ranked, ys: yongShen(bazi), years: L.years.slice(0, 10), name: '小寶', age, birthYear: by, quiz: i % 4 === 0 ? QUIZ0 : null });
    assert.equal(plan.young, true);
    assert.deepEqual([plan.from, plan.path, plan.pension, plan.service], [null, null, null, '']);
    assert.ok(plan.items.every((it) => it.distance === 'start'));
    const m = careerMaster(plan, r.natures);
    assert.deepEqual(lintMaster(m, { birthYear: by, year: 2026 }), [], `${by}`);
    assert.equal(m.badge, null);
    assert.ok(!m.points.some((p) => /^\d{4}/.test(p.claim)), `${by}：不講哪一年動`);
    const visible = [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...plan.notes.map((w) => w.text),
      ...m.remedies.flatMap((x) => [x.title, ...x.steps]), ...m.combos.map((c) => `${c.label}${c.why}`), ...plan.items.flatMap((it) => it.plan)];
    for (const t of visible) assert.ok(typeof t === 'string' && t.length > 4 && !/undefined|null|NaN/.test(t), t);
    for (const t of visible) assert.doesNotMatch(t, KID_ADULT, `${by}：${t}`);
    if (/將來最合「/.test(m.verdict)) seen.rec += 1;
    if (m.points.some((p) => p.claim.startsWith('想做的'))) seen.mine += 1;
    if (m.points.some((p) => p.claim.startsWith('測驗'))) seen.quiz += 1;
    if (plan.notes.some((n) => n.text.includes('將來入行前先存一筆錢'))) seen.low += 1;
    if (plan.notes.some((n) => n.text.includes('現在都可以接觸看看'))) seen.multi += 1;
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `${k} 沒掃到`);

  // 18 歲當年起算大人：照舊比現在的工作、排路線；不知道年紀也當大人
  const base = { current: 'accountant', tenure: '5-10', targets: ['ai_eng'], ranked: RANKED, ys: YS, years: YEARS };
  const at18 = careerPlan({ ...base, age: 18 });
  assert.deepEqual([at18.young, !!at18.from, !!at18.path], [false, true, true]);
  assert.deepEqual([careerPlan({ ...base, age: 17 }).path, careerPlan({ ...base, age: null }).young], [null, false]);
});

test('綜合推薦（未滿 18 歲）：不推官方大類 9「基層技術工及勞力工」——這類工作不用從小準備；18 歲起照推', () => {
  // 2026-12-17 用虛構的小寶（6 歲）、小安（15 歲）重現：孩子的綜合推薦有「街頭服務工」「家庭清潔工及幫工」
  // 「廢棄物收集工及回收資源分類工」。給孩子的是要花時間學、練的方向；技職類（大類 7、8）照推
  const keys = Object.keys(NATURES);
  const YSS = [null, { primary: '土', secondary: '金', avoid: ['木', '水'] }, { primary: '水', secondary: '木', avoid: ['火', '土'] }];
  const t1 = (list) => list.filter((s) => s.job.tier === 1).map((s) => s.job.name);
  let adult = 0;
  let at18 = 0;
  let trade = 0;
  for (let i = 0; i < keys.length; i += 1) {
    for (const j of [(i + 1) % keys.length, (i + 4) % keys.length]) {
      const ranked = [keys[i], keys[j]].map((k, n) => ({ key: k, label: NATURES[k].label, count: 3 - n }));
      const ys = YSS[(i + j) % 3];
      for (const age of [0, 6, 17]) {
        const pool = recommendJobs({ ranked, ys, age, n: 120 });
        assert.ok(pool.length >= 100, `${age} 歲 ${keys[i]}/${keys[j]}：${pool.length}`);
        assert.deepEqual(t1(pool), [], `${age} 歲 ${keys[i]}/${keys[j]}`);
        trade += pool.filter((s) => s.job.soc && /^[78]/.test(s.job.soc)).length;
      }
      adult += t1(recommendJobs({ ranked, ys, age: 36, n: 120 })).length;
      at18 += t1(recommendJobs({ ranked, ys, age: 18, n: 120 })).length;
      // 工作方向的綜合推薦、深入說明挑具體工作的 pool 都走同一個排除
      const plan = careerPlan({ ranked, ys, years: [], name: '小寶', age: 6, birthYear: 2020 });
      assert.deepEqual([...t1(plan.recommend), ...t1(plan.pool)], [], `${keys[i]}/${keys[j]}`);
    }
  }
  assert.ok(adult > 0 && at18 > 0, `大人照推（${adult}、${at18}）：這樣才測得到孩子被排除`);
  assert.ok(trade > 0, '技職類照推');
  // 不知道年紀的照大人
  const any = [{ key: 'stable', label: NATURES.stable.label, count: 3 }, { key: 'care', label: NATURES.care.label, count: 2 }];
  assert.ok(t1(recommendJobs({ ranked: any, ys: YSS[1], n: 120 })).length > 0);
});

test('工作運的流年數照那一年的年紀講（和生命靈數工具、人生時間軸同一句）：長輩不寫換跑道、轉職、升遷加薪', () => {
  // 2026-12-17 看 81 歲的阿嬤（虛構）：工作運「流年數 8：收成與財務的一年：…也是升遷加薪的機會」
  const birth = { y: 1945, m: 2, d: 2 };
  const seen = new Set();
  for (let k = 0; k < 9; k += 1) {
    const today = { y: 2026 + k, m: 6, d: 1 };
    const r = buildCareer({ birth, today, lifePathNumber: 7 });
    for (const y of r.future.years) {
      const line = y.points.find((x) => x.system === '生命靈數').text;
      const py = Number(line.match(/^流年數 (\d)/)[1]);
      seen.add(py);
      assert.equal(line, `流年數 ${py}：${personalYearText(py, birth.y, y.year)}`, `${y.year}`);
      assert.doesNotMatch(line, /換跑道|轉職|升遷|加薪|踏實工作/, `${y.year}`);
    }
  }
  assert.equal(seen.size, 9, '九個流年數都走到');
  // 大人照舊
  const adult = buildCareer({ birth: { y: 1990, m: 8, d: 15 }, today: { y: 2026, m: 6, d: 1 }, lifePathNumber: 5 });
  for (const y of adult.future.years) {
    const py = Number(y.points.find((x) => x.system === '生命靈數').text.match(/^流年數 (\d)/)[1]);
    assert.equal(y.points.find((x) => x.system === '生命靈數').text, `流年數 ${py}：${PERSONAL_YEAR[py]}`);
  }
});

test('看別人時講的是對方：工作計畫和工作方向老師卡用名字或不寫主詞，不把對方寫成「你」；「老師幫你比」這類是對看的人說，保留；自己看照舊對你說', () => {
  const VIEWER = /老師(?:再)?幫你/g;
  // key 和真的天賦一樣帶上：60 歲以上的長輩版用 key 找長輩的做法（OLD_NATURE）
  const NAT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格'] }];
  const QUIZ0 = { riasec: { R: 30, I: 40, A: 75, S: 60, E: 80, C: 20 }, big5: { E: 72, A: 55, C: 35, S: 50, O: 70 } };
  const CREATE = [{ key: 'create', label: '創意表達型', count: 3 }, { key: 'public', label: '公眾溝通型', count: 2 }];
  // 現況、想做的工作、最在意的事、能撐多久都換過一輪：每一種路線（留下、轉換、副業先行、準備、從頭開始）的字都會走到
  const cases = [
    { current: 'accountant', tenure: '5-10', targets: ['ai_eng', 'creator', 'freelancer'], priority: 'income', runway: 'half', quiz: QUIZ0 },
    { current: 'swe', quiz: QUIZ0 },
    {},
    { current: 'homemaker', targets: ['admin', 'realestate', 'chef'], priority: 'stable', runway: 'none' },
    { current: 'civil', targets: ['freelancer'], priority: 'stable' },
    { current: 'accountant', tenure: 'gt10', targets: ['creator'], priority: 'stable', runway: 'year', ranked: CREATE, quiz: QUIZ0 },
    { current: 'student', targets: ['swe'], age: 6, birthYear: 2020 },
  ];
  const paths = new Set();
  // 路線只排給 60 歲以下的人（第三十一輪起 60 歲以上走長輩版，不排轉換路線）：每一種路線用 54 歲的媽媽跑，
  // 同一批輸入再用 64 歲跑一次長輩版，兩邊都不能把媽媽寫成「你」
  for (const o of cases) {
    const plan = careerPlan({ ranked: RANKED, ys: YS, years: YEARS, age: 54, birthYear: 1972, name: '媽媽', ...o });
    if (plan.path) paths.add(plan.path.id);
    assert.deepEqual(youLines({ plan, master: careerMaster(plan, NAT) }, VIEWER), [], JSON.stringify(o));
    const elder = careerPlan({ ranked: RANKED, ys: YS, years: YEARS, age: 64, birthYear: 1962, name: '媽媽', ...o });
    assert.deepEqual(youLines({ plan: elder, master: careerMaster(elder, NAT) }, VIEWER), [], `64 歲 ${JSON.stringify(o)}`);
  }
  assert.ok(paths.size >= 3, [...paths].join());
  // 改前看媽媽寫成「「火」是你的喜用」「你最在意「收入」」
  const mom = careerPlan({ current: 'accountant', targets: ['ai_eng'], priority: 'income', ranked: RANKED, ys: YS, years: YEARS, age: 64, birthYear: 1962, name: '媽媽' });
  assert.ok(mom.items[0].fit.why.some((t) => /「火」是媽媽的喜用/.test(t)));
  const self = careerPlan({ current: 'accountant', targets: ['ai_eng'], priority: 'income', ranked: RANKED, ys: YS, years: YEARS, age: 36 });
  assert.ok(self.items[0].fit.why.some((t) => /「火」是你的喜用/.test(t)));
  assert.equal(overallOf(jobOf('ai_eng'), { fit: self.items[0].fit, priority: PRIORITIES.find((x) => x.value === 'income') }).parts.find((x) => x.key === 'priority').label, '你在意的收入');
  assert.equal(overallOf(jobOf('ai_eng'), { fit: mom.items[0].fit, priority: PRIORITIES.find((x) => x.value === 'income'), who: '媽媽' }).parts.find((x) => x.key === 'priority').label, '媽媽在意的收入');
});
