// 工作頁的「天賦」要兩家以上同斷（第二十九輪）。票數說明寫「兩個以上系統都投的才算天賦」，但沒有一型做到時，
// 深入說明、老師總評照樣拿票最多的兩型寫「天賦屬…」「天賦第一名」。2026-12-18 用虛構的人重現：
// 姨婆（1956/12/24 20:00 女 A 型）穩定制度型只有占星說、專業技術型只有八字說，斷語卻是「姨婆天賦屬穩定制度型＋專業技術型」、
// 總評「姨婆天賦屬穩定制度型，宜留在「會計」，往上走。」；小凱（2018/6/24 08:00 男 AB 型，8 歲）孩子版同樣寫「小凱天賦屬專業技術型」。
// 只有一型同斷的阿哲（1999/11/18 16:00 男 A 型）那一點叫「天賦第一名」，後面卻沒有第二名。
// 掃 240 位虛構的人：沒有一型同斷 2 位、只有一型同斷 21 位。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildCareer, NATURES } from '../js/core/career.js';
import { lifePath } from '../js/core/numerology.js';
import { careerPlan, careerMaster, recommendJobs } from '../js/core/jobs.js';
import { workFitReport } from '../js/core/work-fit.js';
import { lifeAt } from '../js/core/age.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const mk = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const QUIZ0 = { riasec: { R: 30, I: 40, A: 75, S: 60, E: 80, C: 20 }, big5: { E: 72, A: 55, C: 35, S: 50, O: 70 } };

function person(I, gender, bloodType, name) {
  const z = buildZiwei(I, { gender, at: TODAY });
  const bazi = buildBazi(I, { gender, today: TODAY });
  const natal = buildNatal(I);
  const lp = lifePath(I.date);
  const young = lifeAt(I.date.y, TODAY.y) === 'young';
  const age = TODAY.y - I.date.y;
  const career = buildCareer({ natal, bazi, ziwei: z, birth: I.date, bloodType, today: TODAY, lifePathNumber: lp.number ?? lp, who: name, young });
  const ys = yongShen(bazi);
  const fit = (pool = []) => workFitReport({ career, pool, name, young, age });
  // 總評：大人填了現在的工作（會計、5～10 年），孩子不填
  const master = (quiz = null) => careerMaster(careerPlan({ current: young ? '' : 'accountant', tenure: young ? '' : '5-10', targets: [], ranked: career.ranked, ys, years: [], name, age, birthYear: I.date.y, quiz }), career.natures);
  return { career, ys, young, age, fit, master };
}
const texts = (m) => [m.badge, m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so])].filter(Boolean);

// 第三十一輪起 60 歲以上走長輩版：姨婆（1956 年生）改驗長輩版一樣不說「天賦屬…」；大人版的同一批斷言改用阿成
// （1979/12/16 21:00 男 AB 型，47 歲，虛構：八字七殺格投專業技術型和管理決策型，其他系統都沒投到這兩型）
test('阿成（大人，沒有一型兩家同斷）：深入說明不說「天賦屬…」「天賦第一名」，照實講各只有一家說到', () => {
  const p = person(mk(1979, 12, 16, 21), '男', 'AB', '阿成');
  assert.equal(p.career.consensus, false);
  assert.deepEqual(p.career.natures.map((n) => [n.key, n.count]), [['expert', 1], ['manage', 1]]);
  const m = p.fit();
  assert.equal(m.split, true);
  assert.equal(m.badge, '說法分散');
  assert.equal(m.verdict, '阿成的工作天賦沒有兩家同斷：專業技術型、管理決策型各只有一家說到，先不下結論。');
  assert.deepEqual(m.points.slice(0, 2).map((x) => x.claim), ['只有一家說到：專業技術型', '只有一家說到：管理決策型']);
  // 依據照舊寫出來（哪一家說的、血型另外講）
  assert.equal(m.points[0].because.split('。')[0], '八字：七殺格，命理只有這一個依據指向這一型，血型也這樣說');
  assert.equal(m.points[1].because.split('。')[0], '八字：七殺格，只有這一個依據指向這一型');
  // 做法不說「本錢是…：面試、談升遷時舉例」：先試做，做得來再往這一型走
  assert.equal(m.points[0].so, '只當參考：先試做用得到「專精、可靠、越做越值錢」的工作，做得來再往這一型走；要防的是只顧技術，忽略溝通與包裝。');
  for (const t of texts(m)) assert.doesNotMatch(t, /天賦屬|天賦第/, t);
  assert.deepEqual(lintMaster(m), []);
  // 具體工作照「這兩型」分，不說照天賦分
  const withPool = p.fit(recommendJobs({ ranked: p.career.ranked, ys: p.ys, n: 60, age: p.age }));
  assert.ok(withPool.points.some((x) => x.claim === '具體的工作（照這兩型分）'), withPool.points.map((x) => x.claim).join('\n'));
  assert.ok(!withPool.points.some((x) => x.claim === '具體的工作（照天賦分）'));
});

test('阿成的老師總評：斷語不寫天賦，天賦那一點寫哪一家指向哪一型、先不下結論；有測驗時以測驗為準', () => {
  const p = person(mk(1979, 12, 16, 21), '男', 'AB', '阿成');
  const m = p.master();
  assert.equal(m.verdict, '阿成宜留在「會計」，往上走。');
  const t = m.points[0];
  assert.deepEqual([t.tone, t.claim, t.inVerdict], ['info', '天賦：沒有兩家同斷', undefined]);
  assert.match(t.because, /^八字：七殺格指向專業技術型，.*管理決策型，各只有一家說到，先不下結論。$/);
  assert.equal(t.so, '做「興趣與性格測驗」，或先試做一份相關的工作，做得來再定方向。');
  for (const x of texts(m)) assert.doesNotMatch(x, /天賦屬/, x);
  assert.deepEqual(lintMaster(m), []);
  const q = p.master(QUIZ0);
  assert.equal(q.points[0].so, '以測驗的興趣為準：先試做一份相關的工作，做得來再定方向。');
  assert.ok(q.points.some((x) => x.claim.startsWith('測驗：')));
  assert.deepEqual(lintMaster(q), []);
});

test('姨婆（1956 年生，沒有一型兩家同斷）走長輩版：深入說明一樣不說「天賦屬…」，做法講找一件事做做看，具體的工作改成適合做的事', () => {
  const p = person(mk(1956, 12, 24, 20), '女', 'A', '姨婆');
  assert.equal(p.career.consensus, false);
  assert.deepEqual(p.career.natures.map((n) => [n.key, n.count]), [['stable', 1], ['expert', 1]]);
  const m = p.fit();
  assert.equal(m.split, true);
  assert.equal(m.badge, '說法分散');
  assert.equal(m.verdict, '姨婆的工作天賦沒有兩家同斷：穩定制度型、專業技術型各只有一家說到，先不下結論。');
  assert.deepEqual(m.points.slice(0, 2).map((x) => x.claim), ['只有一家說到：穩定制度型', '只有一家說到：專業技術型']);
  assert.equal(m.points[0].because.split('。')[0], '占星：天頂金牛座、太陽摩羯座，都指向這一型，血型也這樣說');
  assert.equal(m.points[1].because.split('。')[0], '八字：偏印格，命理只有這一個依據指向這一型，血型也這樣說');
  assert.equal(m.points[0].so, '只當參考：先找一件用得到「穩定、細心、值得信任」的事做做看，做得來再往這一型走；要防的是太求安穩，新的事都不敢試。');
  for (const t of texts(m)) assert.doesNotMatch(t, /天賦屬|天賦第/, t);
  assert.deepEqual(lintMaster(m), []);
  const withPool = p.fit(recommendJobs({ ranked: p.career.ranked, ys: p.ys, n: 60, age: p.age }));
  assert.ok(withPool.points.some((x) => x.claim === '適合做的事（照這兩型分）'), withPool.points.map((x) => x.claim).join('\n'));
  assert.ok(!withPool.points.some((x) => /^具體的工作/.test(x.claim)));
});

test('姨婆（1956 年生）的老師總評走長輩版：天賦那一點照樣寫哪一家指向哪一型、先不下結論；不寫「宜留在…往上走」', () => {
  const p = person(mk(1956, 12, 24, 20), '女', 'A', '姨婆');
  const m = p.master();
  assert.equal(m.verdict, '姨婆現在的工作做得來就繼續；想多找點事，從做得開心、做得順手的事挑起。');
  const t = m.points[0];
  assert.deepEqual([t.tone, t.claim, t.inVerdict], ['info', '天賦：沒有兩家同斷', undefined]);
  assert.equal(t.because, '占星：天頂金牛座、太陽摩羯座都指向穩定制度型，八字：偏印格指向專業技術型，各只有一家說到，先不下結論。');
  assert.equal(t.so, '這幾類各試一次，做得順手的再往下做。');
  for (const x of texts(m)) assert.doesNotMatch(x, /天賦屬|往上走|建議路線/, x);
  assert.deepEqual(lintMaster(m), []);
  const q = p.master(QUIZ0);
  assert.ok(q.points.some((x) => x.claim.startsWith('測驗：')));
  assert.deepEqual(lintMaster(q), []);
});

test('小凱（孩子，沒有一型兩家同斷）：深入說明與總評都不寫「天賦屬…」，做法講讀書社團', () => {
  const p = person(mk(2018, 6, 24, 8), '男', 'AB', '小凱');
  assert.equal(p.young, true);
  const m = p.fit();
  assert.equal(m.verdict, '小凱的工作天賦沒有兩家同斷：專業技術型、管理決策型各只有一家說到，先不下結論。');
  assert.equal(m.points[0].so, `只當參考：社團、比賽、專題先挑用得到「${NATURES.expert.edge}」的試試看，做得來再往這一型走；要防的是${NATURES.expert.trap}。`);
  assert.deepEqual(lintMaster(m), []);
  const k = p.master();
  assert.equal(k.verdict, '小凱將來最合「汽機車維修」這一類的工作。');
  const t = k.points.find((x) => x.claim.startsWith('天賦'));
  assert.equal(t.claim, '天賦：沒有兩家同斷');
  assert.equal(t.because, '八字：建祿格指向專業技術型，紫微：官祿宮紫微、財帛宮廉貞都指向管理決策型，各只有一家說到，先不下結論。');
  assert.equal(t.so, '多接觸不同的活動，記下小凱做得最起勁的是哪一類，再定方向。');
  // 「從小試試看」也不叫人挑「用得到天賦的」：沒有天賦可挑
  assert.equal(k.remedies[0].steps[0], '社團、營隊、比賽：不同類的各試一種，玩一學期看看。');
  for (const x of [...texts(m), ...texts(k), ...k.remedies.flatMap((r) => r.steps)]) assert.doesNotMatch(x, /天賦屬|天賦第|用得到天賦/, x);
  assert.deepEqual(lintMaster(k), []);
});

test('阿哲（只有一型同斷）：那一點叫「天賦：研究分析型」，不叫第一名；斷語照舊', () => {
  const p = person(mk(1999, 11, 18, 16), '男', 'A', '阿哲');
  assert.deepEqual(p.career.natures.map((n) => [n.key, n.count]), [['research', 3]]);
  const m = p.fit(recommendJobs({ ranked: p.career.ranked, ys: p.ys, n: 60, age: p.age }));
  assert.equal(m.split, false);
  assert.equal(m.badge, '研究分析型');
  assert.equal(m.verdict, '阿哲天賦屬研究分析型：邏輯清楚、判斷準。');
  assert.equal(m.points[0].claim, '天賦：研究分析型');
  assert.ok(!m.points.slice(1).some((x) => x.claim.startsWith('天賦')), '只有一型同斷：後面沒有第二名');
  assert.ok(m.points.some((x) => x.claim === '具體的工作（照天賦分）'));
  for (const t of texts(m)) assert.doesNotMatch(t, /天賦第/, t);
  assert.equal(p.master().verdict, '阿哲天賦屬研究分析型，宜留在「會計」，往上走。');
  assert.deepEqual(lintMaster(m), []);
});

test('王小明（三型同斷）照舊：天賦第一名、第二名，斷語寫天賦屬；自己組的資料沒有系統數時當作同斷', () => {
  const p = person(mk(1990, 8, 15, 6, 20), '男', null, '你');
  const m = p.fit();
  assert.equal(m.split, false);
  assert.equal(m.badge, '公眾溝通型');
  assert.deepEqual(m.points.slice(0, 2).map((x) => x.claim), ['天賦第一名：公眾溝通型', '天賦第二名：研究分析型']);
  assert.match(m.verdict, /^你天賦屬公眾溝通型＋研究分析型：/);
  assert.equal(p.master().verdict, '你天賦屬公眾溝通型，宜留在「會計」，往上走。');
  // 沒有 count（自己組的）：照舊當天賦
  const own = [{ key: 'care', ...NATURES.care, sources: ['生命靈數 2'] }, { key: 'expert', ...NATURES.expert, sources: ['八字：正印格'] }];
  const f = workFitReport({ career: { ranked: own, natures: [], industries: null, points: [] }, pool: [] });
  assert.deepEqual([f.split, f.badge, f.points[0].claim], [false, '助人服務型', '天賦第一名：助人服務型']);
  const plan = careerPlan({ current: 'accountant', tenure: '5-10', targets: [], ranked: own, ys: null, years: [], name: '你', age: 36 });
  assert.equal(careerMaster(plan, own).points[0].claim, '天賦：助人服務型');
  // 只有一型、沒有任何一家說到兩次：資料很少時那一點不寫「各」
  const one = [{ key: 'care', ...NATURES.care, count: 1, sources: ['生命靈數 2'] }];
  assert.equal(careerMaster(plan, one).points[0].because, '生命靈數 2 指向助人服務型，只有一家說到，先不下結論。');
  const lone = workFitReport({ career: { ranked: one, natures: [], industries: null, points: [] }, pool: recommendJobs({ ranked: one, ys: null, n: 60, age: 36 }) });
  assert.ok(lone.points.some((x) => x.claim === '具體的工作（照這一型分）'), lone.points.map((x) => x.claim).join('\n'));
});

test('隨機 40 位虛構的人（長輩、大人、孩子，血型隨機）：沒有兩家同斷就不說天賦屬；只有一型同斷不叫第一名', () => {
  let seed = 20261229;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const groups = { old: [1936, 1966], work: [1970, 2000], young: [2010, 2020] };
  const seen = { agreed: 0, one: 0 };
  for (const [g, [a, b]] of Object.entries(groups)) {
    for (let i = 0; i < (g === 'old' ? 16 : 12); i++) {
      const y = a + Math.floor(rnd() * (b - a + 1));
      const [m, d, h, gender, bt] = [1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28), Math.floor(rnd() * 24), rnd() < 0.5 ? '男' : '女', ['A', 'B', 'O', 'AB'][Math.floor(rnd() * 4)]];
      const who = `${g} ${y}/${m}/${d} ${h}時 ${bt}`;
      const p = person(mk(y, m, d, h), gender, bt, '他');
      const f = p.fit();
      const tm = p.master();
      // split 就是「沒有一型兩家同斷」
      assert.equal(f.split, !p.career.consensus, who);
      const talents = f.points.filter((x) => x.inVerdict);
      if (f.split) {
        assert.equal(f.badge, '說法分散', who);
        for (const x of talents) assert.match(x.claim, /^只有一家說到：/, who);
        for (const t of [...texts(f), ...texts(tm)]) assert.doesNotMatch(t, /天賦屬|天賦第/, `${who}：${t}`);
        assert.ok(tm.points.some((x) => x.claim === '天賦：沒有兩家同斷'), who);
        for (const t of (tm.remedies || []).flatMap((r) => r.steps)) assert.doesNotMatch(t, /用得到天賦/, `${who}：${t}`);
      } else {
        assert.ok(f.verdict.startsWith('他天賦屬'), `${who}：${f.verdict}`);
        assert.deepEqual(talents.map((x) => x.claim), p.career.natures.length > 1
          ? [`天賦第一名：${p.career.natures[0].label}`, `天賦第二名：${p.career.natures[1].label}`]
          : [`天賦：${p.career.natures[0].label}`], who);
        assert.ok(tm.points.some((x) => x.claim === `天賦：${p.career.natures[0].label}`), who);
        if (p.young) assert.equal(tm.remedies[0].steps[0], '社團、營隊、比賽：挑用得到天賦的那一種，玩一學期看看。', who);
        seen.agreed++;
        if (p.career.natures.length === 1) seen.one++;
      }
      assert.deepEqual(lintMaster(f), [], who);
      assert.deepEqual(lintMaster(tm), [], who);
    }
  }
  // 抽到的人裡要真的有同斷的人和只有一型同斷的人，才驗得到兩邊
  assert.ok(seen.agreed >= 30 && seen.one >= 1, JSON.stringify(seen));
});
