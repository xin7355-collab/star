// 工作頁老師總評排到 60 歲以後的年份（第三十三輪）。2026-12-18 用 120 位虛構的大人（1967–1976 生，今年 50～59 歲）
// × 9 種填法（沒填、只填現在的工作、準備好再換、副業、全力轉換、先試做、從頭開始、想半年內換…）掃描：79 位、848 處
// 把 60 歲以後的年份講成上班的事——「2028（61 歲）是轉換的好時機」「正式離職排在 2028（61 歲）」
// 「2028（61 歲）：衝的年份，爭取升遷、加薪或更好的位子」「2028 年（61 歲）開口爭取升遷」「…2028（61 歲）再轉」；
// 同一頁的工作時間軸 60 歲起講成動、穩、守、不算升官年（第三十二輪），兩處打架。
// 工作頁又用今天的實歲判斷長輩、其他分頁用年份相減：今年滿 60、生日還沒到的三叔，時間軸是長輩版，
// 老師總評卻寫「2031（65 歲）是轉換的好時機」「面試、簽約、遞辭呈的日子…」。
// 改成：轉換、衝刺、哪幾年別裸辭只排 60 歲前的年份；60 歲前排不到，照長輩講 60 歲以後哪一年適合開始新的事；
// 年紀段一律年份相減（careerPlan 的 life）。60 歲前的判斷一個字都不變。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildCareer } from '../js/core/career.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { lifePath } from '../js/core/numerology.js';
import { careerPlan, careerMaster, recommendJobs, GO_TAGS } from '../js/core/jobs.js';
import { workFitReport } from '../js/core/work-fit.js';
import { ageToday, lifeAt } from '../js/core/age.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const FORMS = {
  empty: {},
  stay: { current: 'accountant', tenure: 'gt10' },
  prep: { current: 'accountant', targets: ['ai_eng'], runway: 'half' },
  soon: { current: 'accountant', targets: ['ai_eng'], when: 'soon' },
};
// 上班的人才用得到的字（換工作、升遷、辭職）
const WORK = /轉換|轉行|換跑道|衝|升遷|加薪|遞辭呈|面試|簽約|離職|裸辭|開新局|副業|正式投入|站穩|往上走|再轉|換工作/;
const texts = (m, plan) => [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so, p.sumSo]),
  ...(m.remedies || []).flatMap((r) => [r.title, ...r.steps]), ...plan.notes.map((n) => n.text)].filter(Boolean);
// 帶歲數的年份（「2028（61 歲）」「2028 年（61 歲）」），60 歲以上的那幾個
const oldYearsIn = (t) => [...t.matchAll(/(\d{4})(?: 年)?（(\d+) 歲）/g)].filter((x) => Number(x[2]) >= 60).map((x) => x[0]);
const workAt60 = (m, plan) => texts(m, plan).filter((t) => oldYearsIn(t).length && WORK.test(t));

// 合成的 10 年：固定種子的亂數，順到小心、有沒有變動和升遷的訊號都排得到
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const LEVELS = ['順', '偏順', '平', '偏守', '守'];
const TAGS = [...GO_TAGS, '比肩年', '劫財年', '正印年', '值太歲', '天干是喜用'];
const decade = (r) => Array.from({ length: 10 }, (_, i) => ({
  year: 2026 + i,
  level: LEVELS[Math.floor(r() * LEVELS.length)],
  tags: [...new Set(Array.from({ length: Math.floor(r() * 3) }, () => TAGS[Math.floor(r() * TAGS.length)]))],
}));

test('50～59 歲：轉換、衝刺、別裸辭不排到 60 歲以後；60 歲前排不到時照長輩講「適合開始新的事」（30 組 10 年 × 10 個出生年 × 3 種填法）', () => {
  const r = rng(20261218);
  let cases = 0;
  let fallback = 0;
  let before = 0;
  for (let s = 0; s < 30; s += 1) {
    const years = decade(r);
    for (let by = 1967; by <= 1976; by += 1) {
      for (const [fk, form] of Object.entries(FORMS).slice(0, 3)) {
        const base = { ...form, ranked: RANKED, ys: YS, name: '大人', age: 2026 - by - 1, birthYear: by, life: 'work' };
        const plan = careerPlan({ ...base, years });
        const m = careerMaster(plan, []);
        cases += 1;
        const at = `${by} 年生 第 ${s} 組 ${fk}`;
        assert.deepEqual(workAt60(m, plan), [], at);
        // 路線、時機、別裸辭的年份都在 60 歲前
        const yrs = [plan.path && plan.path.year, ...plan.timing.best.map((x) => x.year), plan.timing.soon && plan.timing.soon.year, ...plan.timing.avoid]
          .filter((y) => y !== null && y !== undefined);
        assert.deepEqual(yrs.filter((y) => y - by >= 60), [], at);
        // 「適合開始新的事」只出現在 60 歲以後、而且是動的年份（和時間軸 60 歲起的「動」同一個條件）
        const go = m.points.find((p) => /適合開始新的事$/.test(p.claim));
        if (go) {
          fallback += 1;
          const y = Number(go.claim.slice(0, 4));
          const line = years.find((x) => x.year === y);
          assert.ok(y - by >= 60 && ['順', '偏順'].includes(line.level) && line.tags.some((t) => GO_TAGS.includes(t)), `${at}：${go.claim}`);
          assert.ok(!m.points.some((p) => /時機$|衝的年份$/.test(p.claim)), `${at}：有 60 歲前的時機就不用長輩講法`);
        }
        // 改以前：每一年都當上班年紀（不看 60 歲），同一組資料會講出「60 歲以後是轉換的好時機」這類話
        const legacy = careerPlan({ ...base, years: years.map((y) => ({ ...y, life: 'work' })) });
        if (workAt60(careerMaster(legacy, []), legacy).length) before += 1;
      }
    }
  }
  assert.equal(cases, 900);
  assert.ok(fallback > 50, `60 歲前排不到、改講長輩版的情境要夠多才測得到（${fallback}）`);
  assert.ok(before > 200, `改以前同一批資料會講錯的情境（${before}）：這樣才證明掃描抓得到`);
});

test('59 歲（明年滿 60）：路線不寫年份，「明年再轉」不排到 60 歲；今年流年不好照樣提醒別裸辭，但不說哪年再轉', () => {
  const Y = (year, level, ...tags) => ({ year, level, tags });
  const years = [Y(2026, '守', '七殺年'), Y(2027, '平', '比肩年'), Y(2028, '偏順', '正財年', '交大運'), Y(2029, '順', '傷官年'),
    Y(2030, '平'), Y(2031, '偏守'), Y(2032, '守', '沖月支'), Y(2033, '平'), Y(2034, '順', '正官年'), Y(2035, '平')];
  const plan = careerPlan({ ...FORMS.prep, ranked: RANKED, ys: YS, years, name: '二伯', age: 59, birthYear: 1967, life: 'work' });
  assert.equal(plan.path.id, 'prep');
  assert.equal(plan.path.year, null);
  assert.deepEqual([plan.timing.best, plan.timing.soon, plan.timing.avoid], [[], null, [2026]]);
  assert.equal(plan.path.steps.at(-1), '正式轉換到「AI 工程師」。');
  assert.ok(plan.notes.some((n) => n.text === '今年 2026（59 歲）流年「守」，不建議裸辭：今年先上課、做作品、存錢。'));
  const m = careerMaster(plan, []);
  assert.equal(m.verdict, '二伯宜準備好再換到「AI 工程師」。');
  assert.deepEqual(m.points.at(-1), {
    scale: 'year',
    period: { type: 'year', label: '2028 年（61 歲）', years: [2028], yearRule: '立春換年', birthYear: 1967 },
    kind: 'when',
    tone: 'good',
    claim: '2028（61 歲）適合開始新的事',
    because: '2028（61 歲）流年「偏順」，逢正財年（主安穩、守成）、交大運（換下一個十年運）：宜學新東西、出門走走，想做的事可以開始。',
    so: '2031（64 歲）、2032（65 歲）流年要守，那兩年新的事先緩，顧好身體。',
  });
  assert.equal(m.closing, '準備好再轉「AI 工程師」：這之前補能力、存生活費；沒成，「硬體研發工程師」也走得通。');
  // 同一組 10 年給 36 歲的人：每一年都是上班年紀，排法照舊（路線排在 2029，時機講轉換）
  const young = careerPlan({ ...FORMS.prep, ranked: RANKED, ys: YS, years, name: '你', age: 36, birthYear: 1990, life: 'work' });
  assert.deepEqual([young.path.year, young.timing.best.map((x) => x.year), young.timing.avoid], [2029, [2029, 2028], [2026, 2032]]);
  assert.equal(careerMaster(young, []).verdict, '你宜準備好再換到「AI 工程師」；2029（39 歲）主改變，是轉換的好時機。');
});

test('年紀段用 life（年份相減）：今年滿 60 生日還沒到照長輩講、今年滿 18 照大人講；沒傳 life 才看今天的實歲', () => {
  const years = Array.from({ length: 10 }, (_, i) => ({ year: 2026 + i, level: i === 5 ? '順' : '平', tags: i === 5 ? ['傷官年'] : [] }));
  const elder = careerPlan({ ranked: RANKED, ys: YS, years, name: '三叔', age: 59, birthYear: 1966, life: 'old' });
  assert.deepEqual([elder.old, elder.young, elder.path, elder.recommend.length], [true, false, null, 0]);
  const em = careerMaster(elder, []);
  assert.equal(em.verdict, '三叔想找點事做，從做得開心、做得順手的事挑起就好。');
  assert.equal(em.points.at(-1).claim, '2031（65 歲）適合開始新的事');
  // 沒傳 life：照舊看今天的實歲（59 歲是大人）
  assert.equal(careerPlan({ ranked: RANKED, ys: YS, years, name: '三叔', age: 59, birthYear: 1966 }).old, false);
  // 今年滿 18（今天 17 歲）：大人版，排得出路線
  const kid = { targets: ['ai_eng'], ranked: RANKED, ys: YS, years, name: '小傑', age: 17, birthYear: 2008 };
  assert.deepEqual([careerPlan({ ...kid, life: 'work' }).young, careerPlan({ ...kid, life: 'work' }).path.id], [false, 'start']);
  assert.deepEqual([careerPlan(kid).young, careerPlan(kid).path], [true, null]);
});

test('綜合推薦的孩子判斷跟著 careerPlan 的年紀段：今年滿 18 的大人照推基層工作', () => {
  const t1 = (list) => list.filter((s) => s.job.tier === 1).length;
  const ranked = [{ key: 'stable', label: '穩定制度型', count: 3 }, { key: 'care', label: '照顧服務型', count: 2 }];
  const ys = { primary: '土', secondary: '金', avoid: ['木', '水'] };
  assert.equal(t1(recommendJobs({ ranked, ys, age: 17, n: 120 })), 0);
  assert.ok(t1(recommendJobs({ ranked, ys, age: 17, young: false, n: 120 })) > 0);
  assert.equal(t1(recommendJobs({ ranked, ys, age: 36, young: true, n: 120 })), 0);
  const plan = careerPlan({ ranked, ys, years: [], name: '小傑', age: 17, birthYear: 2008, life: 'work' });
  assert.ok(t1(plan.pool) > 0, '大人版的深入說明挑工作用的 pool 也照推');
});

// 虛構人物：照畫面的算法（年紀段年份相減，人生時間軸排 30 年、長輩 10 年，總評看前 10 年）
const mk = (y, m, d, h) => ({ date: { y, m, d }, time: h === null ? null : { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
function person(I, gender, name) {
  const age = ageToday(I.date, TODAY);
  const life = lifeAt(I.date.y, TODAY.y);
  const young = life === 'young';
  const old = life === 'old';
  const bazi = buildBazi(I, { gender, today: TODAY });
  const ziwei = buildZiwei(I, { gender, at: TODAY });
  const career = buildCareer({ natal: buildNatal(I), bazi, ziwei, birth: I.date, bloodType: '', today: TODAY,
    lifePathNumber: lifePath(I.date).number ?? lifePath(I.date), who: name, young, old, byAge: true });
  const L = buildLifeline({ bazi, ziwei, natal: buildNatal(I), birth: I.date, today: TODAY, gender, years: old ? 10 : 30 });
  const ys = yongShen(bazi);
  const years = L.years.slice(0, 10);
  const plan = (form = {}, list = years) => careerPlan({ ...form, ranked: career.ranked, ys, years: list, name, age, life, birthYear: I.date.y });
  return { career, years, plan, master: (form) => careerMaster(plan(form), career.natures), age, life };
}
// 時機那一點：結論以年份開頭（第三十六輪起講法照時間軸那一年的衝、穩、守換：好時機、照計畫、宜守…，不能只認「時機」兩個字）
const timing = (m) => m.points.find((p) => /^\d{4}(?: 年)?（\d+ 歲）/.test(p.claim));

// V2 A3（中和盤的次要喜用不取和主要互剋的）後換人：以前用二伯（1967/1/1 12:00），次要喜用從金換成火，
// 2026（59 歲）變成衝的年份，「60 歲前排不到好年份」的情境不成立。姑丈也是今年 59 歲，身強的盤不受中和規則影響
test('姑丈（1967/1/3，59 歲）：60 歲前排不到好年份，照長輩講「2028（61 歲）適合開始新的事」——留下往上走不寫衝的年份，準備好再換不寫正式離職排哪年', () => {
  const p = person(mk(1967, 1, 3, 12), '男', '姑丈');
  const NEW = {
    scale: 'year',
    period: { type: 'year', label: '2028 年（61 歲）', years: [2028], yearRule: '立春換年', birthYear: 1967 },
    kind: 'when',
    tone: 'good',
    claim: '2028（61 歲）適合開始新的事',
    because: '2028（61 歲）流年「偏順」，逢傷官年（主改變、表現）：宜學新東西、出門走走，想做的事可以開始。',
    so: '2027（60 歲）、2035（68 歲）流年要守，那兩年新的事先緩，顧好身體。',
  };
  assert.equal(p.years[0].level, '偏守', '60 歲前只有 2026 一年，而且不順');
  const stay = p.master(FORMS.stay);
  assert.equal(stay.verdict, '姑丈天賦屬管理決策型，宜留在「會計」，往上走。');
  assert.deepEqual(timing(stay), NEW);
  assert.ok(stay.remedies[0].steps.includes('每年檢查一次：能力、收入、成就感是不是在進步。'));
  assert.equal(stay.closing, '升遷要自己開口爭取；真的待不下去，「主管／經理」也走得通。');
  const prep = p.master(FORMS.prep);
  assert.equal(prep.verdict, '姑丈天賦屬管理決策型，宜準備好再換到「AI 工程師」。');
  assert.deepEqual(timing(prep), NEW);
  assert.equal(prep.remedies[0].steps.at(-1), '正式轉換到「AI 工程師」。');
  assert.equal(prep.closing, '準備好再轉「AI 工程師」：這之前補能力、存生活費；沒成，「供給、配送及倉儲經理人員」也走得通。');
  assert.deepEqual(timing(p.master({})), NEW);
  for (const [fk, form] of Object.entries(FORMS)) {
    const plan = p.plan(form);
    const m = careerMaster(plan, p.career.natures);
    assert.deepEqual(workAt60(m, plan), [], fk);
    assert.deepEqual(lintMaster(m, { birthYear: 1967, year: 2026 }), [], fk);
  }
});

// V2 A3 後大舅換成表舅：大舅（1971/5/17 20:00）中和盤的次要喜用從土換成水，2026–2030 都要守，60 歲前沒有能轉換的年份，
// 情境不成立。表舅 60 歲前有「平」的 2029、2030，60 歲以後有更順的 2032（61 歲），時機照樣排在 60 歲前；小舅沒填出生時間，喜用沒變
test('表舅（1971/3/9）、小舅（1971/5/17 沒填出生時間），55 歲：轉換的時機排在 60 歲前（第三十三輪前小舅排在 2031（60 歲））', () => {
  // 2029 流年「平」、工作時間軸標「穩」：第三十六輪起講「可以考慮轉換」，不講「好時機」（和時間軸同一個判斷）
  const p = person(mk(1971, 3, 9, 12), '男', '表舅');
  assert.deepEqual(['2029', '2032'].map((y) => p.years.find((x) => x.year === Number(y)).level), ['平', '偏順']);
  const biaojiu = p.master({ edu: 'hs' });
  assert.equal(timing(biaojiu).claim, '2029（58 歲）可以考慮轉換');
  assert.equal(timing(biaojiu).so, '面試、簽約、遞辭呈的日子，用「運勢 → 挑日子」挑順的。');
  const xiaojiu = person(mk(1971, 5, 17, null), '男', '小舅').master({});
  assert.equal(timing(xiaojiu).claim, '2030（59 歲）可以考慮轉換');
  for (const m of [biaojiu, xiaojiu]) assert.deepEqual(lintMaster(m, { birthYear: 1971, year: 2026 }), []);
});

test('三叔（1966/12/25，今天 59 歲、今年滿 60）：整頁照長輩講——總評、深入說明和時間軸同一套（以前總評寫「2031（65 歲）是轉換的好時機」）', () => {
  const p = person(mk(1966, 12, 25, 10), '男', '三叔');
  assert.deepEqual([p.age, p.life], [59, 'old']);
  const m = p.master({});
  // 官祿宮廉貞、財帛宮七殺、命宮紫微和占星太陽摩羯座都指向管理決策（V2 B6 起紫微看三方四正）
  assert.equal(m.verdict, '三叔天賦屬管理決策型，想找點事做就出面張羅社區、社團、宗親會的事，拿主意、分派工作。');
  assert.deepEqual(timing(m), {
    scale: 'year',
    period: { type: 'year', label: '2031 年（65 歲）', years: [2031], yearRule: '立春換年', birthYear: 1966 },
    kind: 'when',
    tone: 'good',
    claim: '2031（65 歲）適合開始新的事',
    because: '2031（65 歲）流年「偏順」，逢傷官年（主改變、表現）：宜學新東西、出門走走，想做的事可以開始。',
    so: '2026（60 歲）、2027（61 歲）流年要守，那兩年新的事先緩，顧好身體。',
  });
  assert.deepEqual(lintMaster(m, { birthYear: 1966, year: 2026 }), []);
  // 深入說明：畫面傳 old（年紀段），就算今天的實歲是 59 也是長輩版
  const claims = (o) => workFitReport({ career: p.career, pool: [], name: '三叔', young: false, age: 59, ...o }).points.map((x) => x.claim);
  assert.ok(claims({ old: true }).includes('適合做的事（照天賦分）'));
  assert.ok(!claims({ old: true }).some((c) => /^行業挑屬/.test(c)));
  assert.ok(claims({}).some((c) => /^行業挑屬/.test(c)), '沒傳 old 照舊看實歲（59 歲是大人版）');
});

test('王小明（1990/8/15，36 歲）：10 年都是上班年紀，總評和以前（每一年都當上班年紀）一字不差', () => {
  const p = person(mk(1990, 8, 15, 6), '男', '王小明');
  assert.ok(p.years.length === 10 && p.years.every((y) => lifeAt(1990, y.year) === 'work'));
  for (const [fk, form] of Object.entries(FORMS)) {
    const now = careerMaster(p.plan(form), p.career.natures);
    const before = careerMaster(p.plan(form, p.years.map((y) => ({ ...y, life: 'work' }))), p.career.natures);
    assert.deepEqual(now, before, fk);
    assert.ok(!now.points.some((x) => /適合開始新的事$/.test(x.claim)), fk);
  }
});
