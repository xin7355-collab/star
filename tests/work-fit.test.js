// 適合什麼工作：深入說明（使用者：「我要針對適合什麼工作做一個深入的說明」）。
// 檢查：天賦前兩名寫出誰投的、每天做什麼；工作方式三個方向照投票和測驗算；行業照喜用；比較吃力的型態不亂說「相反」；
// 測驗和命盤一致或不同都講；具體工作照天賦分、不重複；一個月內確認的步驟；文案規則（斷語一句話、為什麼不重複結論）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildCareer } from '../js/core/career.js';
import { recommendJobs, NATURES, familyOf } from '../js/core/jobs.js';
import { workFitReport, workStyle, NATURE_DAY } from '../js/core/work-fit.js';
import { lintMaster } from './helpers/copy-lint.js';
import { youLines } from './helpers/you-lines.js';
import { pickTop } from '../js/ui/master.js';

const INPUT = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const TODAY = { y: 2026, m: 11, d: 30 };
const BAZI = buildBazi(INPUT, { gender: '男', today: TODAY });
const careerOf = (bloodType) => buildCareer({ natal: buildNatal(INPUT), bazi: BAZI, ziwei: buildZiwei(INPUT, { gender: '男', at: TODAY }), birth: INPUT.date, bloodType, today: TODAY, lifePathNumber: 6 });
const CAREER = careerOf('O');
const YS = yongShen(BAZI);
const QUIZ = { riasec: { R: 30, I: 40, A: 75, S: 60, E: 80, C: 20 }, big5: { E: 72, A: 55, C: 35, S: 50, O: 70 } };
const poolOf = (quiz) => recommendJobs({ ranked: CAREER.ranked, ys: YS, quiz, n: 120, age: 36 });

test('每一型工作性質都有「每天做什麼、在哪裡發揮、吃力時怎麼辦」', () => {
  assert.deepEqual(Object.keys(NATURE_DAY).sort(), Object.keys(NATURES).sort());
  for (const [k, d] of Object.entries(NATURE_DAY)) {
    assert.ok(d.day.length > 8 && d.env.length > 4 && d.cope.length > 15, k);
    assert.match(d.short, /^[^、：，]+、[^、：，]+$/, `${k} 短說法是兩個動作`);
  }
});

test('範例命盤（沒做測驗）：天賦前兩名寫出誰投的、每天做什麼；行業照喜用；比較吃力的型態；提醒做測驗；具體工作照天賦分；過文案規則', () => {
  const m = workFitReport({ career: CAREER, pool: poolOf(null), name: '你' });
  // 斷語講天賦和本錢（總評）；工作方式、行業是三行結論的細節（2026-12-15：以前斷語「宜做常跟人打交道的工作」和第二行同一句）
  assert.equal(m.verdict, '你天賦屬公眾溝通型＋研究分析型：表達力強、有舞台魅力，也邏輯清楚、判斷準。');
  assert.equal(m.badge, '公眾溝通型');
  const [p1, p2] = m.points;
  assert.equal(p1.claim, '天賦第一名：公眾溝通型');
  // 第二十七輪：官祿宮沒有主星、借對宮的太陽巨門要標出來；同一個系統的依據合成一條、系統之間用「；」，
  // 不寫「4 個依據」（以前同一個系統兩處指向被數成兩個，像四家同斷）
  assert.equal(p1.because, '紫微：官祿宮借對宮太陽、巨門；占星：天頂雙子座、太陽獅子座，都指向這一型。這一型每天做的是面對很多人、上台、說明、建立形象，在有舞台、有群眾的地方最能發揮。');
  assert.match(p1.so, /^本錢是「表達力強、有舞台魅力」/);
  assert.equal(p2.claim, '天賦第二名：研究分析型');
  // 工作方式：照投票算，三個方向裡最明顯的寫在結論
  assert.ok(m.points.some((p) => p.claim === '適合常跟人打交道、穩定中帶一點變化的工作'));
  const ind = m.points.find((p) => p.claim === '行業挑屬火、木的');
  // 兩個五行都舉例：火 4 個、木 3 個
  assert.equal(ind.so, '例如餐飲、能源電力、電子科技、傳媒廣告、教育、出版文創、服飾紡織；同一個職位，放在這些行業做得更順。');
  // 原因先講命理依據：日主強弱、喜用神、忌神（術語接白話）
  assert.match(ind.because, /^你日主(身強|身弱|中和)，喜用神（對你有利的五行）取火、次取木：屬火、木的行業做來順手；.+是忌神，那類行業做得來，但要多花力氣。$/);
  // 比較吃力：沒有系統投、而且最不像你的那一型。第二十八輪血型只算半個：業務開拓型（占星天頂＋血型 O）從 2 個系統變
  // 1 個系統＋血型，工作方式「跟人打交道」0.47、「變化」0.2；以前穩定制度型和自由獨立型同分（−0.25）照順序挑了穩定制度型，
  // 現在自由獨立型（−0.27）比穩定制度型（−0.2）更不像你，而且「跟人打交道」很明顯，照實說剛好相反
  const weak = m.points.find((p) => p.tone === 'bad');
  assert.equal(weak.claim, '比較吃力：自由獨立型的工作');
  assert.match(weak.because, /和你偏「常跟人打交道」的方式剛好相反/);
  assert.match(weak.so, /^非做不可時：/);
  // 你在那個方向是中間值時不硬說「剛好相反」：同一張盤 B 型（三個方向都在 ±0.3 內）
  const mid = workFitReport({ career: careerOf('B'), pool: [], name: '你' }).points.find((p) => p.tone === 'bad');
  assert.equal(mid.claim, '比較吃力：穩定制度型的工作');
  assert.match(mid.because, /也不是你命盤裡排得上的類型/);
  assert.ok(m.points.some((p) => p.claim === '做測驗，確認你現在喜不喜歡'));
  // 具體工作：照天賦分，每一型最多 3 個、不重複，30 歲以上不推要從頭讀研究所、考國考的
  const jobs = m.groups.flatMap((g) => g.jobs.map((s) => s.job));
  assert.equal(new Set(jobs.map((x) => x.id)).size, jobs.length);
  for (const g of m.groups) {
    assert.ok(g.jobs.length <= 3);
    for (const s of g.jobs) assert.equal(s.job.natures[0], g.nature.key, s.job.name);
  }
  assert.ok(jobs.every((x) => !x.long));
  for (const g of m.groups) assert.equal(new Set(g.jobs.map((s) => familyOf(s.job))).size, g.jobs.length, `${g.nature.label}：同一小類只挑一個`);
  assert.ok(!jobs.some((x) => x.soc === '3421'), '36 歲不推職業運動員（要從小培訓）');
  for (const g of m.groups) for (let i = 1; i < g.jobs.length; i += 1) assert.ok(g.jobs[i - 1].overall.score >= g.jobs[i].overall.score, '每一型照分數排');
  assert.equal(m.remedies[0].title, '一個月內確認真的適合');
  assert.match(m.remedies[0].steps[0], /^找一位正在做「.+」的人聊 30 分鐘/);
  assert.deepEqual(lintMaster(m), []);
  assert.ok(m.why.length >= 4 && m.why.every((w) => /^(八字|紫微|占星|生命靈數|血型)：/.test(w.text)));
});

test('三行結論（#231）：斷語已經講了天賦和本錢，三行是挑工作先問的三件事、行業、比較吃力的型態（天賦前兩名留在完整解讀）', () => {
  const m = workFitReport({ career: CAREER, pool: poolOf(null), name: '你' });
  // 比較吃力的型態第二十八輪起是自由獨立型（血型只算半個，見上一條）
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), ['適合常跟人打交道、穩定中帶一點變化的工作', '行業挑屬火、木的', '比較吃力：自由獨立型的工作']);
  assert.deepEqual(m.points.slice(0, 2).map((p) => p.inVerdict), [true, true]);
});

test('做了測驗：外向性、開放性、盡責性算進工作方式；命盤和測驗不一樣時照實講、說清楚各看什麼', () => {
  const style = workStyle(CAREER.ranked, QUIZ);
  assert.deepEqual(style.notes.map((x) => x.trait), ['E', 'O', 'C']);
  assert.ok(style.v[1] > 0.3, '開放性高、盡責性低：偏變化');
  const m = workFitReport({ career: CAREER, quiz: QUIZ, pool: poolOf(QUIZ), name: '小明' });
  assert.match(m.verdict, /^小明天賦屬公眾溝通型＋研究分析型：/);
  const way = m.points.find((p) => p.claim.startsWith('適合'));
  assert.match(way.because, /測驗的外向性 72、開放性 70、盡責性 35，也一併參考。$/);
  // 這時「穩定制度型」真的和他偏變化的方式相反；看的是小明，主詞寫小明（2026-12-16 以前寫成「和你偏…」）
  assert.match(m.points.find((p) => p.tone === 'bad').because, /和小明偏「有變化、節奏快」的方式剛好相反/);
  const q = m.points.find((p) => /測驗/.test(p.claim));
  assert.equal(q.claim, '測驗和命盤說的不太一樣');
  // 兩項以上講平均、只有一項講「這一項」
  assert.match(q.because, /^小明的興趣以「企業型、藝術型」最強。公眾溝通型要的是社會型、企業型，小明這幾項平均 70 分；研究分析型要的是研究型，小明這一項 40 分。/);
  assert.match(q.so, /^選工作內容以測驗為準/);
  assert.deepEqual(lintMaster(m), []);
  // 測驗和命盤一致：講「測驗也支持」
  const fan = { riasec: { R: 20, I: 85, A: 30, S: 80, E: 80, C: 20 }, big5: { E: 50, A: 50, C: 50, S: 50, O: 50 } };
  const ok = workFitReport({ career: CAREER, quiz: fan, pool: poolOf(fan) });
  assert.equal(ok.points.find((p) => /測驗/.test(p.claim)).claim, '測驗也支持：公眾溝通型、研究分析型');
  assert.deepEqual(lintMaster(ok), []);
  // 測驗完全不支持天賦第一名：那一型的具體工作分數不到 50，照實講是哪一項拉低的；一個月內確認改拿分數最高那一組當例子
  const off = { riasec: { R: 90, I: 90, A: 10, S: 10, E: 10, C: 85 }, big5: { E: 15, A: 50, C: 85, S: 50, O: 30 } };
  const lo = workFitReport({ career: CAREER, quiz: off, pool: poolOf(off) });
  const jobs = lo.points.find((p) => p.claim === '具體的工作（照天賦分）');
  assert.match(jobs.so, /^公眾溝通型（最高 4\d 分，拉低的是「(興趣相符|性格相符)」\d+ 分）：命盤說得通，其他條件不支持，當備案。/);
  const research = lo.groups.find((g) => g.nature.key === 'research').jobs[0].job.name;
  assert.equal(lo.remedies[0].steps[0], `找一位正在做「${research}」的人聊 30 分鐘：問他一天在做什麼、最累的是什麼、怎麼入行。`);
  assert.match(lo.remedies[0].steps[1], /（找資料的部分最重要）/);
  assert.deepEqual(lintMaster(lo), []);
});

test('資料很少（只有一個系統投票、沒有八字）：照樣寫得出來，不出現壞掉的字；完全沒有投票就不寫', () => {
  const thin = { ranked: [{ key: 'care', ...NATURES.care, count: 1, sources: ['生命靈數 2'] }], natures: [], industries: null, points: [{ system: '生命靈數', text: '適合照顧人的工作。' }] };
  const m = workFitReport({ career: thin, pool: [] });
  // 只有一家說到就不叫天賦第一名（第二十九輪）
  assert.equal(m.points[0].claim, '只有一家說到：助人服務型');
  assert.equal(m.verdict, '你的工作天賦沒有兩家同斷：助人服務型只有一家說到，先不下結論。');
  assert.match(m.points[0].because, /^生命靈數 2，只有這一個依據指向這一型。/);
  assert.ok(!m.points.some((p) => p.claim.startsWith('行業')), '沒有八字就不講喜用行業');
  assert.deepEqual(lintMaster(m), []);
  assert.equal(workFitReport({ career: { ranked: [] } }), null);
  // 第一、二名是同一批系統投的：第二名不再把同一串來源唸一次
  const src = ['八字：偏印格', '生命靈數 7'];
  const twin = [{ key: 'expert', ...NATURES.expert, count: 2, sources: src }, { key: 'research', ...NATURES.research, count: 2, sources: [...src].reverse() }];
  const tw = workFitReport({ career: { ranked: twin, natures: twin, industries: null, points: [] }, pool: [] });
  assert.equal(tw.points[0].because.split('。')[0], '八字：偏印格、生命靈數 7，都指向這一型');
  assert.equal(tw.points[1].because.split('。')[0], '和第一名一樣，是同一批依據指向的');
  // 工作方式的原因用短說法，不會切出「練到別人取代不了：解決難題」這種半句
  assert.ok(!tw.points.find((p) => p.claim.startsWith('適合')).because.includes('：'));
  assert.deepEqual(lintMaster(tw), []);
});

test('適合什麼工作（看未滿 18 歲的孩子）：本錢、做法、怎麼確認講社團和比賽，不講面試、升遷、兼職、辭職；判斷和大人一樣，只換講法', () => {
  // 2026-12-15 用虛構的六歲小孩重現：「面試、談升遷時舉具體的例子講」「用週末或下班時間試做：兼職…」「老師幫你排怎麼轉、什麼時候轉」
  for (const quiz of [null, QUIZ]) {
    const pool = poolOf(quiz);
    const kid = workFitReport({ career: CAREER, quiz, pool, name: '小寶', young: true });
    const adult = workFitReport({ career: CAREER, quiz, pool, name: '小寶' });
    const textOf = (m) => [m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...m.remedies.flatMap((x) => [x.title, ...x.steps])];
    for (const t of textOf(kid)) assert.doesNotMatch(t, /面試|升遷|兼職|下班|辭職|副手|在公司|怎麼轉/, t);
    assert.deepEqual(lintMaster(kid), []);
    assert.equal(kid.remedies[0].title, '從小試試看');
    assert.ok(kid.points.some((p) => /社團、比賽、專題/.test(p.so)));
    assert.ok(textOf(adult).some((t) => /面試、談升遷/.test(t)));
    assert.equal(adult.remedies[0].title, '一個月內確認真的適合');
    assert.deepEqual([kid.verdict, kid.points.map((p) => p.claim)], [adult.verdict, adult.points.map((p) => p.claim)]);
  }
});

test('沒做測驗、未滿 12 歲：不叫孩子做測驗（題目給 12 歲以上的人自己作答），改講現在怎麼觀察喜好；12 歲起請本人做；做過的結果照常對照', () => {
  // 2026-12-17 用虛構的小寶（6 歲）重現：「做測驗，確認小寶現在喜不喜歡」「做「興趣與性格測驗」（約 6 分鐘）」
  const pool = poolOf(null);
  const textOf = (m) => m.points.flatMap((p) => [p.claim, p.because, p.so]);
  for (const age of [0, 6, 11]) {
    const kid = workFitReport({ career: CAREER, quiz: null, pool, name: '小寶', young: true, age });
    const t = textOf(kid).join('\n');
    assert.doesNotMatch(t, /做測驗|約 6 分鐘|做「興趣與性格測驗」/, `${age}`);
    assert.match(t, /先觀察小寶喜歡做什麼/);
    assert.match(t, /12 歲/);
    assert.deepEqual(lintMaster(kid), [], `${age}`);
  }
  for (const age of [12, 17]) {
    const teen = workFitReport({ career: CAREER, quiz: null, pool, name: '小安', young: true, age });
    const p = teen.points.find((x) => x.claim === '做測驗，確認小安現在喜不喜歡');
    assert.ok(p, `${age}`);
    // 看別人：題目問的是本人平常的樣子，請本人做
    assert.match(p.so, /^請小安自己做「興趣與性格測驗」/);
    assert.deepEqual(lintMaster(teen), [], `${age}`);
  }
  // 看自己、不知道年紀的照舊
  const self = workFitReport({ career: CAREER, quiz: null, pool, name: '你' });
  assert.match(self.points.find((x) => x.claim.startsWith('做測驗')).so, /^做「興趣與性格測驗」/);
  assert.ok(workFitReport({ career: CAREER, quiz: null, pool, name: '小寶', young: true }).points.some((x) => x.claim.startsWith('做測驗')));
  // 做過測驗（例如以前做的）：照常對照，不因為年紀小就不看
  const withQuiz = workFitReport({ career: CAREER, quiz: QUIZ, pool: poolOf(QUIZ), name: '小寶', young: true, age: 6 });
  assert.ok(withQuiz.points.some((x) => /^測驗/.test(x.claim)));
});

test('看別人時講的是對方：天賦與行業、新興產業、未來時機、綜合推薦的原因、適合什麼工作都用名字，不把對方寫成「你」；「老師幫你排怎麼轉」是對看的人說，保留', () => {
  const MOM = { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const today = { y: 2026, m: 12, d: 16 };
  const bazi = buildBazi(MOM, { gender: '女', today });
  const career = buildCareer({ natal: buildNatal(MOM), bazi, ziwei: buildZiwei(MOM, { gender: '女', at: today }), birth: MOM.date, bloodType: 'O', today, lifePathNumber: 6, who: '媽媽' });
  assert.deepEqual(youLines(career), []);
  // 改前看媽媽：「你日主…，喜用神（對你有利的五行）」「…年是你的「偏財」年」
  assert.match(career.industries.reason, /^媽媽日主.+喜用神（對媽媽有利的五行）/);
  assert.match(career.future.years[0].points.find((x) => x.system === '八字').text, /^丙午年是媽媽的「/);
  const pool = recommendJobs({ ranked: career.ranked, ys: yongShen(bazi), quiz: QUIZ, n: 120, age: 64, who: '媽媽' });
  assert.deepEqual(youLines(pool), []);
  for (const quiz of [QUIZ, null]) {
    const m = workFitReport({ career, quiz, pool: quiz ? pool : [], name: '媽媽' });
    assert.deepEqual(youLines(m, /老師幫你/g), [], String(!!quiz));
  }
});
