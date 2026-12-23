// 工作與未來方向看六十歲以上的人（第三十一輪）。2026-12-18 用虛構的姑婆（1948/3/12 10:00 女，78 歲）重現：
// 老師總評寫「轉行也可以考慮：「AI 工程師」「硬體研發工程師」」「2031（83 歲）是轉換的好時機」「面試、簽約、遞辭呈的日子…」，
// 叮嚀「先拚「未分類其他教學專業人員」…方向定了就專心準備」；深入說明列「具體的工作」、行業；
// 工作時間軸排 30 年，寫「近 5 年沒有升官年，要等到 2043（95 歲）」；新興產業和 AI 時代照大人講。
// 改成長輩版：講天賦怎麼用在想找點事做（志工、兼差、幫家裡的忙、上課）、適合做的事、哪幾年適合開始新的事；
// 不排轉換路線與跳板工作、不從全部工作裡挑推薦、不算升官年；還在上班、有想做的工作的，照樣比。大人照舊。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildBazi, yongShen, liunian } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildCareer, careerTimeline, promotionOutlook, NATURES, TIMELINE_MODE, TIMELINE_MODE_OLD } from '../js/core/career.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { yearOf, shishenTextOf, toneText } from '../js/core/lifeline-texts.js';
import { lifePath } from '../js/core/numerology.js';
import { careerPlan, careerMaster, recommendJobs, jobOf, OLD_NATURE } from '../js/core/jobs.js';
import { workFitReport } from '../js/core/work-fit.js';
import { ageToday, OLD_AGE } from '../js/core/age.js';
import { pickTop } from '../js/ui/master.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const mk = (y, m, d, h) => ({ date: { y, m, d }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
// 長輩版看得到的字不該出現的找工作、升遷用語（想做的工作的名稱另外排除）
const JOB_HUNT = /轉行|轉職|換跑道|面試|遞辭呈|辭職|履歷|升遷|加薪|裸辭|好時機|建議路線|升官|往上走|跳板|下班時間|週末/;
const QUIZ = { riasec: { R: 30, I: 70, A: 55, S: 60, E: 40, C: 50 }, big5: { E: 40, A: 60, C: 55, S: 50, O: 65 } };

// age 不給就用今天的實歲（和畫面一樣）；給了就用給的，拿來驗 59／60 歲界線
function person(I, gender, name, age = ageToday(I.date, TODAY)) {
  const bazi = buildBazi(I, { gender, today: TODAY });
  const ziwei = buildZiwei(I, { gender, at: TODAY });
  const natal = buildNatal(I);
  const lp = lifePath(I.date);
  const old = age >= OLD_AGE;
  const career = buildCareer({ natal, bazi, ziwei, birth: I.date, bloodType: '', today: TODAY, lifePathNumber: lp.number ?? lp, who: name, young: false, old });
  const L = buildLifeline({ bazi, ziwei, natal, birth: I.date, today: TODAY, gender, years: old ? 10 : 30 });
  const ys = yongShen(bazi);
  const plan = (input = {}, quiz = null) => careerPlan({ ranked: career.ranked, ys, years: L.years.slice(0, 10), name, age, birthYear: I.date.y, quiz, ...input });
  const master = (input, quiz) => careerMaster(plan(input, quiz), career.natures);
  const fit = (pool = [], quiz = null) => workFitReport({ career, quiz, pool, name, young: false, age });
  return { career, L, old, age, ys, plan, master, fit, timeline: careerTimeline(L.years, career.future, { old }) };
}
const texts = (m) => [m.badge, m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so, p.sumSo]),
  ...(m.remedies || []).flatMap((r) => [r.title, ...r.steps]), ...(m.combos || []).map((c) => c.why), m.remedyTitle].filter(Boolean);
// 想做的工作名稱本身可以含「工程師」這類字，掃描前拿掉名稱
const visible = (m, names = []) => texts(m).map((t) => names.reduce((s, n) => s.split(`「${n}」`).join('「」'), t));

const GUPO = () => person(mk(1948, 3, 12, 10), '女', '姑婆');
const ELDERS = [
  [mk(1950, 5, 19, 9), '男', '舅公'], [mk(1948, 6, 6, 14), '男', '阿公'], [mk(1956, 12, 24, 20), '女', '姨婆'],
  [mk(1964, 4, 4, 10), '男', '阿伯'], [mk(1966, 3, 3, 8), '女', '阿姨'], [mk(1948, 3, 12, 10), '女', '姑婆'],
];
// 存過的大人欄位（年資、能撐多久、作息、每週學習、想何時換）畫面上長輩不問，但名單裡可能還留著：核心也不能拿來講
const FULL = { current: 'accountant', tenure: 'gt10', priority: 'balance', runway: 'none', targets: ['ai_eng', 'creator', 'social'], skills: ['pc_repair'], edu: 'ba', study: 'lt3', when: 'soon', mode: 'office' };

test('長輩的做法和天賦是同一批型：每一型都有做什麼、要防什麼、叮嚀', () => {
  assert.deepEqual(Object.keys(OLD_NATURE).sort(), Object.keys(NATURES).sort());
  for (const [k, o] of Object.entries(OLD_NATURE)) {
    assert.ok(o.do && o.trap && /。$/.test(o.tip), k);
    for (const t of [o.do, o.trap, o.tip]) assert.doesNotMatch(t, JOB_HUNT, `${k} ${t}`);
    // 叮嚀（沒選想做的工作時用 tip）緊接在斷語（用 do）後面：同一段字不講兩次。
    // 以前自由獨立型斷語「…時間自己排。」、叮嚀「時間自己排，吃飯、睡覺…」；專業技術型兩句都寫「拿手的」「教給晚輩」
    const tip = o.tip.replace(/[，、。]/g, '');
    const same = [];
    for (let i = 0; i + 3 <= tip.length; i++) if (o.do.replace(/[，、。]/g, '').includes(tip.slice(i, i + 3))) same.push(tip.slice(i, i + 3));
    assert.deepEqual(same, [], `${k}：叮嚀「${o.tip}」重講斷語「${o.do}」`);
  }
});

test('姑婆（78 歲）的工作頁資料：不列新興產業與 AI 時代；大運、時間軸照長輩講，沒有升官年，時機寫「動」＝適合開始新的事', () => {
  const p = GUPO();
  assert.equal(p.age, 78);
  assert.deepEqual(p.career.emerging, []);
  assert.equal(p.career.aiAdvice, null);
  // 大運：長輩字（重點、生活、留意），沒有「適合做…」
  const cur = p.career.future.dayun.current;
  const w = yearOf(cur.shishen, 'old');
  assert.deepEqual([cur.focus, cur.life, cur.watch, cur.do], [w.core, w.life, w.watch, undefined]);
  // 未來三年也照長輩那一年講（主題是長輩字，不是「升遷與壓力的一年」這類工作字）
  for (const y of p.career.future.years.filter((x) => x.shishen)) assert.equal(y.headline, yearOf(y.shishen, 'old').theme, `${y.year}`);
  // 時間軸 10 年、沒有升官年，每一年的重點是長輩字
  assert.equal(p.timeline.length, 10);
  assert.ok(p.timeline.every((y) => y.promo === null), p.timeline.map((y) => y.promo).join());
  for (const y of p.timeline.filter((x) => x.shishen)) {
    const o = yearOf(y.shishen, 'old');
    assert.deepEqual([y.focus, y.do, y.watch], [o.core, o.life, o.watch], `${y.year}`);
  }
  assert.ok(p.timeline.some((y) => y.mode === 'go'), '姑婆這十年有適合開始新的事的年份');
  assert.deepEqual(promotionOutlook(p.timeline).soon, []);
  assert.deepEqual(Object.keys(TIMELINE_MODE_OLD), Object.keys(TIMELINE_MODE));
  assert.deepEqual(Object.values(TIMELINE_MODE_OLD).map((m) => m.label), ['動', '穩', '守']);
  for (const m of Object.values(TIMELINE_MODE_OLD)) assert.doesNotMatch(m.text, JOB_HUNT, m.text);
});

test('姑婆什麼都沒填：不排路線、不從全部工作挑推薦；老師總評講天賦怎麼用、哪一年適合開始新的事', () => {
  const p = GUPO();
  const plan = p.plan();
  assert.equal(plan.old, true);
  assert.equal(plan.path, null);
  assert.deepEqual(plan.recommend, []);
  assert.deepEqual(plan.pool, []);
  const m = careerMaster(plan, p.career.natures);
  // 官祿宮紫微、對宮七殺、財帛宮廉貞和生命靈數 1 都指向管理決策（V2 B6 起紫微看三方四正；以前紫微只看官祿宮，三型同分、照先後取研究分析）
  assert.equal(m.verdict, '姑婆天賦屬管理決策型，想找點事做就出面張羅社區、社團、宗親會的事，拿主意、分派工作。');
  // 天賦已經寫在斷語裡，三行結論只剩時機那一行：哪一年適合開始新的事、哪幾年先緩
  assert.deepEqual(pickTop(m.points).map((x) => [x.claim, x.sumSo || x.so]),
    [['2028（80 歲）適合開始新的事', '2032（84 歲）、2035（87 歲）流年要守，那兩年新的事先緩，顧好身體。']]);
  assert.equal(m.closing, '大方向自己定，跑腿的事放手給年輕人。');
  assert.equal(m.badge, null);
  assert.deepEqual(m.remedies.map((r) => r.title), ['怎麼開始']);
  for (const t of visible(m)) assert.doesNotMatch(t, JOB_HUNT, t);
  assert.deepEqual(lintMaster(m, { birthYear: 1948, year: 2026 }), []);
});

test('姑婆填滿（還在當會計、想做 AI 工程師等）：照樣比想做的工作，但不排跳板、不講裸辭、作息、每週學習時數和想多快換', () => {
  const p = GUPO();
  const plan = p.plan(FULL, QUIZ);
  assert.equal(plan.path, null);
  assert.deepEqual(plan.recommend, []);
  assert.ok(plan.items.length >= 2);
  for (const it of plan.items) {
    assert.equal(it.bridge, null, it.job.name);
    // 前兩步是長輩版（不是「先做副業」「上課拿證照、投履歷」）；有證照可考的照樣列出來
    assert.deepEqual(it.plan.slice(0, 2), ['先用志工、兼職或顧問的方式接觸，不用一開始就全職。', `把過去的經驗帶進來：${it.job.skills}裡，哪些本來就會？`]);
    for (const t of it.plan.slice(2)) assert.match(t, /^可以考的證照：/, t);
  }
  const notes = plan.notes.map((n) => n.text);
  for (const t of notes) assert.doesNotMatch(t, /裸辭|每週能學新東西|想半年內換|輪班、加班或外勤/, t);
  const m = careerMaster(plan, p.career.natures);
  assert.equal(m.verdict, '姑婆天賦屬管理決策型；現在的工作做得來就繼續，想多找點事就出面張羅社區、社團、宗親會的事，拿主意、分派工作。');
  const names = plan.items.map((it) => it.job.name).concat(plan.from.name);
  assert.match(m.closing, /^「[^」]+」先試一陣子：累了就停，開心才做得久。$/);
  // 想做的工作的 AI 影響說明照舊列在為什麼（範圍外）：這裡只掃斷語、三行、叮嚀和各點
  const shown = [m.verdict, m.closing, ...m.points.flatMap((x) => [x.claim, x.because, x.so, x.sumSo])].filter(Boolean)
    .map((t) => names.reduce((s, n) => s.split(`「${n}」`).join('「」'), t));
  for (const t of shown) assert.doesNotMatch(t, JOB_HUNT, t);
  assert.deepEqual(lintMaster(m, { birthYear: 1948, year: 2026 }), []);
});

test('姑婆的深入說明：講適合做的事，不列行業和具體的工作；確認的做法是找一件事試做', () => {
  const p = GUPO();
  const pool = recommendJobs({ ranked: p.career.ranked, ys: p.ys, n: 60, age: p.age });
  for (const m of [p.fit(), p.fit(pool), p.fit(pool, QUIZ)]) {
    const claims = m.points.map((x) => x.claim);
    assert.ok(!claims.some((c) => /^具體的工作|^行業/.test(c)), claims.join('\n'));
    assert.ok(claims.some((c) => /^適合做的事/.test(c)), claims.join('\n'));
    assert.ok(!claims.some((c) => /的工作$/.test(c)), claims.join('\n'));
    assert.deepEqual(m.remedies.map((r) => r.title), ['一兩個月內試做看看']);
    for (const t of visible(m)) assert.doesNotMatch(t, JOB_HUNT, t);
    assert.deepEqual(lintMaster(m, { birthYear: 1948, year: 2026 }), []);
  }
});

test('六位長輩（60～78 歲）空的和填滿的都走長輩版：口吻檢查全過、不講找工作與升遷', () => {
  for (const [I, g, name] of ELDERS) {
    const p = person(I, g, name);
    assert.ok(p.age >= OLD_AGE, `${name} ${p.age}`);
    for (const [input, quiz] of [[{}, null], [FULL, QUIZ]]) {
      const plan = p.plan(input, quiz);
      assert.equal(plan.path, null, name);
      assert.deepEqual(plan.recommend, [], name);
      const m = careerMaster(plan, p.career.natures);
      const names = plan.items.map((it) => it.job.name).concat(plan.from ? plan.from.name : []);
      const shown = [m.verdict, m.closing, ...m.points.flatMap((x) => [x.claim, x.because, x.so, x.sumSo])].filter(Boolean)
        .map((t) => names.reduce((s, n) => s.split(`「${n}」`).join('「」'), t));
      for (const t of shown) assert.doesNotMatch(t, JOB_HUNT, `${name}：${t}`);
      assert.deepEqual(lintMaster(m, { birthYear: I.date.y, year: 2026 }), [], name);
      const f = p.fit([], quiz);
      for (const t of visible(f)) assert.doesNotMatch(t, JOB_HUNT, `${name}：${t}`);
      assert.deepEqual(lintMaster(f, { birthYear: I.date.y, year: 2026 }), [], name);
    }
    assert.ok(p.timeline.every((y) => y.promo === null), name);
  }
});

test('流年的兩個分支：「動」的年份剛好是正官、七殺時不標升官年；今年流年差時不講裸辭', () => {
  // 叔公（1942/2/10 10:00 男，84 歲，虛構）：2030 是「動」又是七殺年，大人版會標成升官年
  const s = person(mk(1942, 2, 10, 10), '男', '叔公');
  const goOfficer = s.timeline.filter((y) => y.mode === 'go' && /^(正官|七殺)$/.test(y.shishen));
  assert.deepEqual(goOfficer.map((y) => y.year), [2030]);
  assert.ok(goOfficer.every((y) => y.promo === null));
  // 伯公（1940/5/10 10:00 男，86 歲，虛構）：今年流年「偏守」、想做的工作跨很大，大人版會講「不建議裸辭」
  const b = person(mk(1940, 5, 10, 10), '男', '伯公');
  assert.equal(b.L.years[0].level, '偏守');
  const plan = b.plan(FULL);
  assert.ok(plan.items.some((x) => x.distance === 'far' || x.distance === 'mid'));
  for (const n of plan.notes) assert.doesNotMatch(n.text, /裸辭/, n.text);
});

test('59 歲照大人講、60 歲起照長輩講（同一張盤只差年紀）', () => {
  const I = mk(1966, 3, 3, 8);
  const a59 = person(I, '女', '阿姨', 59);
  const a60 = person(I, '女', '阿姨', 60);
  assert.equal(a59.plan().old, false);
  assert.ok(a59.plan().recommend.length > 0);
  assert.ok(a59.career.emerging.length > 0);
  assert.ok(a59.timeline.length > 10);
  assert.equal(a60.plan().old, true);
  assert.deepEqual(a60.plan().recommend, []);
  assert.deepEqual(a60.career.emerging, []);
  assert.equal(a60.timeline.length, 10);
  const f59 = a59.fit(), f60 = a60.fit();
  assert.ok(f59.points.some((x) => /的工作$/.test(x.claim)));
  assert.ok(f60.points.some((x) => /^適合做的事/.test(x.claim)));
  assert.notEqual(careerMaster(a59.plan(), a59.career.natures).verdict, careerMaster(a60.plan(), a60.career.natures).verdict);
});

test('大人（王小明，36 歲）照舊：有推薦、新興產業、30 年時間軸與升官年的大人字', () => {
  const p = person(mk(1990, 8, 15, 6), '男', '王小明');
  assert.equal(p.old, false);
  const plan = p.plan();
  assert.equal(plan.old, false);
  assert.ok(plan.recommend.length > 0);
  assert.ok(p.career.emerging.length > 0);
  assert.ok(p.career.aiAdvice);
  assert.ok(p.timeline.length > 10);
  // 大運、時間軸是工作字（有「適合做…」），不是長輩字；時間軸排到 60 歲以後的年份（2050 起）照長輩講
  // （第三十二輪，tests/career-timeline-old.test.js）
  const cur = p.career.future.dayun.current;
  assert.ok(cur.do, JSON.stringify(cur));
  assert.notEqual(cur.focus, yearOf(cur.shishen, 'old').core);
  for (const y of p.timeline.filter((x) => x.shishen && x.age < OLD_AGE)) assert.notEqual(y.focus, yearOf(y.shishen, 'old').core, `${y.year}`);
  assert.deepEqual(p.timeline.filter((x) => x.age >= OLD_AGE).map((x) => [x.year, x.old]), [2050, 2051, 2052, 2053, 2054, 2055].map((x) => [x, true]));
  const m = careerMaster(plan, p.career.natures);
  assert.doesNotMatch(m.verdict, /想找點事做/);
  assert.ok(p.fit(recommendJobs({ ranked: p.career.ranked, ys: p.ys, n: 60, age: p.age })).points.some((x) => /^具體的工作/.test(x.claim)));
  assert.ok(jobOf('accountant'));
});

// V2 第 7 輪驗收掃到：總評、時間軸的重點都照長輩講了，展開某一年的依據還寫「正職收入穩定」「考核與升遷」「投資理財記得設停損」
test('長輩工作時間軸每一年的依據：喜忌、流年十神那兩句也照長輩講（和人生時間軸、綜合解讀同一句）；大人照舊', () => {
  let changed = 0;
  let hard = 0;
  for (const [I, g, name] of ELDERS) {
    const bazi = buildBazi(I, { gender: g, today: TODAY });
    for (const y of person(I, g, name).career.future.years) {
      const line = y.points.find((x) => x.system === '八字').text;
      assert.doesNotMatch(line, /正職|考核|升遷|停損|合夥|職位|考證照/, `${name} ${y.year}：${line}`);
      const own = shishenTextOf(y.shishen, 'old');
      if (own) { assert.ok(line.endsWith(own), line); changed += 1; }
      const { tone } = liunian(bazi, [y.year])[0];
      assert.ok(line.includes(toneText(tone, 'old')), line);
      if (tone.gan + tone.zhi === '忌忌') { assert.match(line, /重大決定和家人商量/); hard += 1; }
    }
  }
  assert.ok(changed >= 6, `走到幾年：${changed}`);
  assert.ok(hard >= 1, '要有干支都是忌神的那一年');
  const adult = person(mk(1990, 8, 15, 6), '男', '我').career.future.years.find((y) => y.shishen === '正財');
  assert.match(adult.points.find((x) => x.system === '八字').text, /正職收入穩定，適合理財規劃、腳踏實地累積。$/);
});
