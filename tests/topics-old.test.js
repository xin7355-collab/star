// 長輩的人生專題（第三十輪）：財運、置產與居家、考試與進修、健康保養。
// 六十歲以上不寫加薪、換工作、本業、接案、創業、房貸、頭期款、強迫儲蓄、看房、多聽長輩、證照、升等、申請學校、補習、大考、
// 考古題、保險先安排、過勞；判斷（哪一型、接不接得住、有沒有財庫、賺錢方式的排序、文昌、哪幾年）照算，只換講法。
// 2026-12-18 掃 160 個虛構長輩重現：財運寫「加薪」127 人、「本業」「副業」「創業」160 人全中；置產寫「買房就是最好的強迫儲蓄」106 人；
// 考試寫「報考證照、進修、申請學校」、健康寫「保險先安排好」「不過勞」160 人全中。
// 下面都是虛構的生日：姑婆（1948/3/12 10:00 女，78 歲）、1951/5/5 08:00 女（75 歲）、1949/5/17 08:00 女（77 歲）、
// 1945/5/21 08:00 女（81 歲）、1958/9/13 16:00 女（68 歲）；王小明 1990/8/15 06:20 男；小凱 2018/6/24 08:00 男。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic, rankChannels } from '../js/core/topics.js';
import { OLD_TOPIC, ELEMENT_CARE, CHANNELS, KEEP_TIPS } from '../js/core/topics-texts.js';
import { buildReading } from '../js/core/reading.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { voiceProblems, jargonIn } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 18 };
// 年中：叮嚀「今年…」、十年都沒有好年份這些分支看的是今年起的十年；12 月從明年排（第三十七輪，12 月看在 topics-late.test.js）
const MID = { y: 2026, m: 6, d: 15 };
const table = yearMutagenTable();
const IDS = ['money', 'home', 'study', 'health'];
// 長輩看不寫的話（上班、升學、買第一間房的講法）。「薪水」不擋：固定收入的例子是「薪水、退休金」
const OLD_BAD = /加薪|換工作|真實薪資|本業|專業做深|專業長期做|接案|創業|副業|升等|證照|申請學校|補習|大考|考古題|題庫|做專題|讀書環境|房貸|頭期款|強迫儲蓄|看房|多聽長輩|保險先安排|過勞|忙的時候|薪水一進來|自動轉存|賺多少花多少|到老都穩|拼一下/;

const inputOf = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
/** 人生專題用的資料（沒有性別時不排紫微，畫面上也是） */
function ctxOf(I, gender, today = TODAY) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today });
  const ziwei = gender ? buildZiwei(I, { gender, at: today }) : null;
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today, gender });
  return topicContext({ bazi, ziwei, natal, reading: R, gender, today, table: ziwei ? table : null, lifePath: R.lifePathNumber });
}
const of = (id, C, name = '姑婆') => buildTopic(id, C, { name });
/**
 * 同一份資料當上班年紀看：判斷一樣，講法是大人的。年紀段換成上班年紀，出生年也挪到今年 40 歲：第三十八輪起年份那一段照那一年的
 * 年紀講，只換年紀段的話，長輩的 10 年都在 60 歲以後，年份還是照長輩講，對照不出大人的講法（每一年的好壞不看出生年）
 */
const adultOf = (id, C, name = '姑婆') => buildTopic(id, { ...C, life: 'work', bazi: C.bazi && { ...C.bazi, birthYear: C.thisYear - 40 } }, { name });
/** 每一點的吉凶、進不進三行結論、是不是斷語講過的 */
const shape = (m) => m.points.map((p) => [p.tone, !!p.top, !!p.inVerdict]);
const textsOf = (m) => [m.badge, m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so, p.sumSo]),
  ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...m.combos.map((c) => c.why),
  ...(m.channels || []).flatMap((c) => [c.label, c.note, ...c.reasons.map((x) => x.text)])].filter(Boolean);
/** 年份和分數（「為什麼」的字可以不同：正官年的括號長輩寫「文書、受肯定」） */
const yearsOf = (yp) => (yp ? { ...yp, ...Object.fromEntries(['good', 'care', 'all'].map((k) => [k, yp[k].map((y) => [y.year, y.score])])) } : yp);
/** 判斷照算：吉凶、三行結論挑的點、年份、賺錢方式的分數都和大人版一樣 */
function sameJudgement(old, adult, label) {
  assert.deepEqual(shape(old), shape(adult), label);
  assert.deepEqual(yearsOf(old.years), yearsOf(adult.years), label);
  assert.equal(old.badge, adult.badge, label);
  if (old.channels) assert.deepEqual(old.channels.map((c) => [c.id, c.score]), adult.channels.map((c) => [c.id, c.score]), label);
}
const flat = (o) => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : typeof v === 'function' ? [v('阿公')] : v && typeof v === 'object' ? flat(v) : []));

test('長輩的財運、置產、考試、健康文字表：每一句過口吻檢查、不寫上班升學買房的話；看得到的不用術語', () => {
  const { money, home, study, health } = OLD_TOPIC;
  const all = [...flat({ money, home, study, health }), ELEMENT_CARE.水.old, OLD_TOPIC.careerWhy];
  assert.ok(all.length > 80, String(all.length));
  for (const t of all) {
    assert.doesNotMatch(t, OLD_BAD, t);
    assert.deepEqual(voiceProblems(t), [], t);
  }
  // 「為什麼」裡的字可以有術語（財星、正官），其他都在斷語、結論、怎麼做、叮嚀、步驟，不打開就看得到
  const inWhy = new Set([money.what, money.talentWhy, study.noneWhy, study.guanYear]);
  for (const t of all.filter((x) => !inWhy.has(x))) assert.deepEqual(jargonIn(t), [], t);
  // 只有「水」的保養講到過勞；孩子版、大人版照舊
  assert.deepEqual(Object.keys(ELEMENT_CARE).filter((k) => ELEMENT_CARE[k].old), ['水']);
  assert.match(ELEMENT_CARE.水.habit, /別過勞/);
});

test('賺錢方式比一比：長輩換講法的理由都是 rankChannels 真的寫的原句，換名稱的都是真的賺錢方式（原句改了這裡會紅，不會默默不換）', () => {
  const f = { zheng: true, pian: true, guansha: true, weak: true, strong: false, yima: true, talent: false, shishang: false, bijie: false, vault: false, vaultOpen: false, noVault: false, zw: null, home: 0 };
  const texts = rankChannels({ quiz: null, consensus: new Set() }, f).rows.flatMap((r) => r.reasons.map((x) => x.text));
  for (const k of Object.keys(OLD_TOPIC.money.reason)) assert.ok(texts.includes(k), k);
  for (const id of Object.keys(OLD_TOPIC.money.channel)) assert.ok(CHANNELS.some((c) => c.id === id), id);
});

test('虛構的姑婆（1948/3/12 10:00 女，78 歲）：財運逐句照長輩講，同一份資料當上班年紀看照大人講；判斷一樣', () => {
  const C = ctxOf(inputOf(1948, 3, 12, 10), '女');
  assert.equal(C.life, 'old');
  const O = OLD_TOPIC.money;
  const m = of('money', C);
  const a = adultOf('money', C);
  sameJudgement(m, a, 'money');
  assert.equal(m.verdict, '姑婆偏財旺，固定收入以外的進帳多；財來接得住。');
  assert.equal(a.verdict, '姑婆偏財旺，本業以外的財路多；財來接得住。');
  assert.deepEqual([m.points[0].claim, m.points[0].so], ['偏財型：固定收入以外的進帳比一般人多', O.so.pian]);
  assert.ok(m.points[0].because.startsWith(O.what), m.points[0].because);
  assert.ok(m.points[0].because.includes(`是「才華生財」的格局：${O.talentWhy}`), m.points[0].because);
  // 財星不喜不忌、身不弱：走「精力足」，怎麼做換長輩講法。V2 A3（中和盤的次要喜用改取和主要喜用相生的）前姑婆的財星是喜用，
  // 走「財來接得住」（換標題、怎麼做和大人一樣），那一支改由下面 1945/5/21 的阿嬤驗
  assert.deepEqual([m.points[1].claim, m.points[1].so], ['精力足、撐得起財：機會來了接得住', O.carry.strong]);
  assert.equal(a.points[1].so, '財運旺的年份大膽接機會，其他年份穩穩累積。');
  // 沒有財庫、財帛宮有空劫：兩句守財做法，前一句換長輩講，記帳那句不分年紀
  assert.equal(m.points[2].so, `${O.keep.noVault}${KEEP_TIPS.leak}`);
  assert.equal(m.points[3].claim, '最適合：兼差、專長變現、做生意');
  assert.equal(m.points[3].because, '最合姑婆的三種：兼差（偏財型：固定收入以外的機會多）；專長變現（才華生財：命裡才華和財都有）；做生意（偏財型又撐得起財：敢衝也接得住）。');
  assert.equal(a.points[3].claim, '最適合：副業、專業接案、創業');
  assert.deepEqual([m.points[4].claim, m.points[4].so], ['財運旺：2030（82 歲）最旺、2031（83 歲）', O.good]);
  assert.equal(a.points[4].so, '加薪、換工作、投資自己、置產排在這幾年。');
  assert.equal(m.points[5].so, a.points[5].so);
  assert.equal(m.closing, O.closing.later);
  assert.equal(a.closing, '現在把本事練好、存款存好：財運到了才接得住，不用急。');
  // 田宅宮有化忌或空劫（理由寫「家用支出容易超出預期」）：做法要跟著有一步（V2 6H）
  assert.match(m.points[2].because, /家用支出容易超出預期/);
  assert.deepEqual(m.remedies[0].steps, [O.keep.base, O.keep.emergency, KEEP_TIPS.pian, KEEP_TIPS.leak, KEEP_TIPS.home, O.keep.noVault]);
  assert.equal(m.boosts[2], O.talent);
  assert.deepEqual(m.channels.map((c) => c.label), ['兼差、額外的小收入', '專長變現（教課、手藝、作品）', '做生意、開店', '固定收入（薪水、退休金、租金）', '長期投資（定期定額、存股）', '短線操作、高風險投資', '彩券、抽獎', '房地產']);
  assert.equal(m.channels.find((c) => c.id === 'biz').note, O.channel.biz.note);
  // 連到「工作與未來方向」的說明不寫「適合的工作和真實薪資」
  assert.deepEqual(m.combos.map((c) => c.why), ['未來 7 天的偏財走勢', '財位、財庫的擺設', OLD_TOPIC.careerWhy]);
  assert.equal(a.combos.at(-1).why, '適合的工作和真實薪資');
  for (const t of textsOf(m)) assert.doesNotMatch(t, OLD_BAD, t);
  assert.deepEqual(lintMaster(m, { birthYear: 1948, year: TODAY.y }), []);
});

test('虛構的姑婆：置產、考試與進修、健康逐句照長輩講；判斷一樣', () => {
  const C = ctxOf(inputOf(1948, 3, 12, 10), '女', MID);
  const { home: H, study: St, health: He } = OLD_TOPIC;
  const h = of('home', C);
  sameJudgement(h, adultOf('home', C), 'home');
  assert.equal(h.verdict, '姑婆命無財庫，房子、存款要靠規矩守。');
  assert.equal(adultOf('home', C).verdict, '姑婆命無財庫，買房就是最好的強迫儲蓄。');
  assert.deepEqual(h.points.map((p) => [p.claim, p.so]), [
    ['沒有財庫：錢要靠規矩守', '存款分開放、固定日子存：姑婆的錢靠規矩守，不靠意志力。'],
    ['房子的事多比較、多看合約', '合約、產權、漏水壁癌多檢查，請專業的人一起看。'],
    ['和房子、家人有緣', '房子的事多和家人商量，家人是姑婆的助力。'],
    ['宜整修、搬家：2026（78 歲）、2027（79 歲）最好', H.good.so],
    ['居家要守：2028（80 歲）', '這幾年先不裝修、不換屋。'],
  ]);
  assert.equal(h.closing, H.closing.now);
  assert.deepEqual(h.remedies, [{ title: H.remedyTitle, steps: H.steps }]);

  const s = of('study', C);
  sameJudgement(s, adultOf('study', C), 'study');
  assert.equal(s.verdict, '姑婆命帶文昌，學新東西快。');
  assert.equal(adultOf('study', C).verdict, '姑婆命帶文昌，讀書考試順。');
  assert.deepEqual(s.points.map((p) => [p.claim, p.so]), [
    ['命帶文昌：學新東西快', St.wcSo],
    ['邊做邊學最有效', '學一段就實際做一次、或教別人一次，當作複習。'],
    ['安靜、固定的環境最重要', `姑婆${St.style.sensitive}`],
    ['宜進修：2033（85 歲）、2034（86 歲）、2035（87 歲）最好', St.good.so],
  ]);
  assert.equal(s.closing, St.closing.later);
  assert.deepEqual(s.remedies, [{ title: St.remedyTitle, steps: [St.style.sensitive, St.second, '學到的東西教給別人或寫成筆記：說得出來才是真的會。'] }]);
  assert.deepEqual([s.combos[0].why, adultOf('study', C).combos[0].why], [OLD_TOPIC.careerWhy, '技能證照、學歷與準備度']);

  const he = of('health', C);
  const ha = adultOf('health', C);
  sameJudgement(he, ha, 'health');
  assert.equal(he.verdict, ha.verdict);
  assert.equal(he.closing, ha.closing);
  assert.equal(he.points[1].so, '別憋尿、多喝水、別累過頭，腰部保暖。');
  assert.equal(ha.points[1].so, '別憋尿、多喝水、別過勞，腰部保暖。');
  assert.deepEqual([he.points[4].so, he.points[4].sumSo], [He.so, He.sumSo]);
  assert.deepEqual([ha.points[4].so, ha.points[4].sumSo], ['這幾年健康檢查、保險先安排好，作息正常、不過勞。', '保險先安排好，作息正常、不過勞。']);
  for (const m of [h, s, he]) {
    for (const t of textsOf(m)) assert.doesNotMatch(t, OLD_BAD, t);
    assert.deepEqual(lintMaster(m, { birthYear: 1948, year: TODAY.y }), [], m.id);
  }
});

test('其他分支：正財、錢多事也多、有財庫、沒有文昌、老師帶、愛思考、壓力反映在身體（1951/5/5 08:00 女，75 歲）', () => {
  const C = ctxOf(inputOf(1951, 5, 5, 8), '女', MID);
  assert.equal(C.life, 'old');
  const { money: O, home: H, study: St, health: He } = OLD_TOPIC;
  const m = of('money', C, '阿嬤');
  sameJudgement(m, adultOf('money', C, '阿嬤'), 'money');
  assert.equal(m.verdict, '阿嬤是正財命，錢靠固定收入穩穩累積；錢多事也多。');
  assert.deepEqual([m.points[0].claim, m.points[0].so], ['正財型：錢靠固定收入和存款穩穩累積', O.so.zheng]);
  assert.equal(m.points[1].so, O.carry.bad);
  assert.ok(m.points[2].so.startsWith(O.keep.vault), m.points[2].so);
  // 十年裡只有要守財的年份、沒有財運旺的年份：收尾用 none 那句
  assert.deepEqual(m.years.good, []);
  assert.equal(m.closing, O.closing.none);
  const h = of('home', C, '阿嬤');
  assert.equal(h.verdict, '阿嬤命帶財庫，房子、存款守得住。');
  assert.deepEqual([h.points[0].claim, h.points[0].so], [H.vaultClaim.vault, H.vaultSo.vault]);
  const s = of('study', C, '阿嬤');
  sameJudgement(s, adultOf('study', C, '阿嬤'), 'study');
  assert.equal(s.verdict, '阿嬤命無文昌，靠方法和耐心一樣學得好。');
  assert.deepEqual([s.points[0].claim, s.points[0].so], [St.claim.none, St.noneSo]);
  assert.ok(s.points[0].because.endsWith(St.noneWhy), s.points[0].because);
  assert.equal(s.points.find((p) => p.claim === '有老師帶，學得最快').so, St.yinSo);
  assert.equal(s.points.find((p) => p.claim === '弄懂「為什麼」記得最牢').so, `阿嬤${St.style.analytic}`);
  // 今年（丙午）只碰到文昌、沒有別的好條件：神煞只往上加，不叫人今年就報名（2026-12-22 以前會）；
  // 今年本來就好的（1951/5/1 辛日，丙午是正官年）照舊叮嚀今年就報名
  assert.equal(s.closing, St.closing.later);
  assert.equal(of('study', ctxOf(inputOf(1951, 5, 1, 8), '女', MID), '阿嬤').closing, St.closing.now);
  const he = of('health', C, '阿嬤');
  assert.equal(he.points.find((p) => p.claim === '壓力容易反映在身體上').so, He.busySo);
  for (const x of [m, h, s, he]) {
    for (const t of textsOf(x)) assert.doesNotMatch(t, OLD_BAD, t);
    assert.deepEqual(lintMaster(x, { birthYear: 1951, year: TODAY.y }), [], x.id);
  }
});

test('其他分支：財庫已沖開、田宅宮平穩、水最弱（1949/5/17 08:00 女）；財來接得住、朋友分走、沒有不建議的財路（1945/5/21 08:00 女）', () => {
  const { money: O, home: H } = OLD_TOPIC;
  const C1 = ctxOf(inputOf(1949, 5, 17, 8), '女');
  const m1 = of('money', C1, '阿嬤');
  sameJudgement(m1, adultOf('money', C1, '阿嬤'), 'money1');
  assert.equal(m1.verdict, '阿嬤正財、偏財都有，固定收入為主、額外進帳加分；財來接得住。');
  assert.ok(m1.points[2].so.startsWith(O.keep.openVault), m1.points[2].so);
  const h1 = of('home', C1, '阿嬤');
  assert.equal(h1.verdict, '阿嬤財庫已沖開，錢進出大，房子、定存幫忙守住錢。');
  assert.deepEqual([h1.points[0].claim, h1.points[0].so], [H.vaultClaim.open, H.vaultSo.other('阿嬤')]);
  assert.ok(h1.points.some((p) => p.so === H.zwSo), JSON.stringify(h1.points.map((p) => p.so)));
  assert.equal(of('health', C1, '阿嬤').verdict.endsWith('：別憋尿、多喝水、別累過頭，腰部保暖。'), true);
  const C2 = ctxOf(inputOf(1945, 5, 21, 8), '女');
  const m2 = of('money', C2, '阿嬤');
  const a2 = adultOf('money', C2, '阿嬤');
  sameJudgement(m2, a2, 'money2');
  // 財星是喜用：換標題，怎麼做和大人一樣。V2 A3 前這位阿嬤的財星不喜不忌、走「精力足」，那一支改由姑婆驗
  const take = '機會來了就接，同時把守財的規則定好。';
  assert.deepEqual([m2.points[1].claim, m2.points[1].so, a2.points[1].so], [O.carryGood('阿嬤'), take, take]);
  assert.ok(m2.points[2].so.includes(O.keep.bijie), m2.points[2].so);
  assert.equal(m2.points[3].so, O.grow);
  for (const [x, y] of [[m1, 1949], [h1, 1949], [m2, 1945], [of('home', C2, '阿嬤'), 1945]]) {
    for (const t of textsOf(x)) assert.doesNotMatch(t, OLD_BAD, t);
    assert.deepEqual(lintMaster(x, { birthYear: y, year: TODAY.y }), [], x.id);
  }
});

test('少見的分支：先顧好身體才接得住財（同一份資料改條件）；十年沒有財運旺、置產、進修的年份', () => {
  const { money: O, home: H, study: St } = OLD_TOPIC;
  const C = ctxOf(inputOf(1948, 3, 12, 10), '女');
  // 財星不喜不忌又身弱（掃 400 個虛構長輩沒碰到，條件照算出來的欄位改）
  const weak = { ...C, tone: (r) => (r === '財' ? '平' : C.tone(r)), ys: { ...C.ys, strength: '身弱' } };
  const mw = of('money', weak);
  assert.deepEqual([mw.points[1].claim, mw.points[1].so], ['先顧好自己，財才接得住', O.carry.weak]);
  assert.equal(mw.remedies[0].steps.at(-1), O.keep.weak);
  assert.equal(adultOf('money', weak).points[1].so, '求財前先顧好身體和專業，不扛大投資、不開高槓桿。');
  // 十年流年都平平（沒有流年資料）：財運、進修沒有特別的年份
  const flatC = { ...C, lns: [], zyear: () => null };
  const mf = of('money', flatC);
  assert.equal(mf.points.find((p) => p.claim.startsWith('未來 10 年財運平穩')).so, O.noneSo);
  assert.equal(mf.closing, O.closing.none);
  const s = of('study', flatC);
  assert.equal(s.points.find((p) => p.claim === St.none.claim).so, St.none.so);
  assert.equal(s.closing, St.closing.none);
  assert.equal(adultOf('study', flatC).closing, '考試靠準備不靠運氣：照計畫讀，想考就報。');
  // 置產年看財庫有沒有被沖動，改流年資料拿不掉：用真的十年都沒有置產年的虛構長輩（1958/9/13 16:00 女，68 歲）
  const C3 = ctxOf(inputOf(1958, 9, 13, 16), '女', MID);
  assert.equal(C3.life, 'old');
  const h = of('home', C3);
  sameJudgement(h, adultOf('home', C3), 'home3');
  assert.deepEqual(h.years.good, []);
  assert.equal(h.points.find((p) => p.claim === H.none.claim).so, H.none.so);
  assert.equal(h.closing, '房子不用急：不跟風、不硬撐，量力就好。');
  for (const x of [mw, mf, s, h]) for (const t of textsOf(x)) assert.doesNotMatch(t, OLD_BAD, t);
  assert.deepEqual(lintMaster(h, { birthYear: 1958, year: TODAY.y }), []);
});

test('正官年的括號：長輩寫「文書、受肯定」，大人照舊（考試、證照、升等）', () => {
  // 找一個十年內有正官年的虛構長輩：1936–1966 年生依序找，第一個找到的就用
  let hit = null;
  for (let y = 1940; y <= 1966 && !hit; y += 1) {
    const C = ctxOf(inputOf(y, 3, 12, 10), '女');
    const s = of('study', C);
    if (s.points.some((p) => p.because.includes(OLD_TOPIC.study.guanYear))) hit = { C, s };
  }
  assert.ok(hit, '沒有找到正官年');
  const a = adultOf('study', hit.C);
  assert.ok(a.points.some((p) => p.because.includes('正官年（考試、證照、升等）')));
  assert.deepEqual(yearsOf(hit.s.years), yearsOf(a.years));
});

test('掃 160 個虛構長輩（1936–1966 年生）：四個專題都不寫上班升學買房的話、過口吻檢查；真的掃到換講法的地方；判斷和大人版一樣', () => {
  let seed = 30;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const seen = new Set();
  let checked = 0;
  const marks = {
    'money:verdict': /固定收入/, 'money:carryGood': /錢的事阿公處理得順手/, 'money:bad': /不急著讓錢變多/, 'money:strong': /機會可以接，其他年份穩穩守住/,
    'money:noVault': /存款不輕易動/, 'money:open': /別有多少花多少/, 'money:vault': /大筆的錢不輕易動/, 'money:bijie': /親友來談投資/,
    'money:channel': /最適合：.*(固定收入|專長變現|兼差|做生意)/, 'money:good': /資產安排/, 'money:closing': /守得住才是自己的|現在先守住存款|錢是慢慢守出來的/,
    'home:verdict': /房子、存款/, 'home:zwBad': /房子的事多比較/, 'home:zwSo': /浴室防滑/, 'home:yin': /房子的事多和家人商量/, 'home:good': /宜整修、搬家/,
    'study:verdict': /學新東西快|靠方法和耐心/, 'study:yin': /長青學苑/, 'study:zw': /書法、寫作、讀書會/, 'study:style': /整理成筆記|動手做作品|累了先休息|和同學一起學/, 'study:good': /宜進修/,
    'health:care': /起身、上下樓慢一點/, 'health:busy': /行程別排太滿/, 'health:water': /別累過頭/,
  };
  for (let i = 0; i < 160; i += 1) {
    const y = 1936 + rnd(31);
    const g = i % 4 === 3 ? '' : i % 2 ? '男' : '女';
    const I = inputOf(y, 1 + rnd(12), 1 + rnd(28), rnd(24), rnd(60));
    // 夏令時間跳過的時刻在當地不存在，表單本來就不收
    if (!buildNatal(I).ok) continue;
    checked += 1;
    const C = ctxOf(I, g);
    assert.equal(C.life, 'old', String(y));
    for (const id of IDS) {
      const m = of(id, C, '阿公');
      const texts = textsOf(m);
      for (const t of texts) assert.doesNotMatch(t, OLD_BAD, `${y} ${id}：${t}`);
      assert.deepEqual(lintMaster(m, { birthYear: y, year: TODAY.y }), [], `${y} ${id}`);
      sameJudgement(m, adultOf(id, C, '阿公'), `${y} ${id}`);
      for (const [k, re] of Object.entries(marks)) if (k.startsWith(`${id}:`) && texts.some((t) => re.test(t))) seen.add(k);
    }
  }
  assert.ok(checked >= 150, String(checked));
  // 沒掃到換講法的地方，上面的檢查就是空的
  assert.deepEqual(Object.keys(marks).filter((k) => !seen.has(k)), []);
});

test('大人、孩子照舊：王小明（36 歲）和小凱（8 歲）的四個專題沒有長輩的字', () => {
  const { money, home, study, health } = OLD_TOPIC;
  // 開運佈置那一步長輩、大人同一句（看房子的方位不分年紀）
  const oldOnly = [...flat({ money, home, study, health }), OLD_TOPIC.careerWhy].filter((t) => t.length >= 8 && !t.startsWith('房子的方位、擺設'));
  for (const [I, g, name, life] of [[inputOf(1990, 8, 15, 6, 20), '男', '王小明', 'work'], [inputOf(2018, 6, 24, 8), '男', '小凱', 'young']]) {
    const C = ctxOf(I, g);
    assert.equal(C.life, life);
    for (const id of IDS) {
      const texts = textsOf(of(id, C, name)).join('｜');
      for (const t of oldOnly) assert.ok(!texts.includes(t), `${name} ${id}：${t}`);
    }
  }
  const me = ctxOf(inputOf(1990, 8, 15, 6, 20), '男');
  assert.match(of('money', me, '王小明').verdict, /本業/);
  assert.equal(of('home', me, '王小明').remedies[0].title, '買房前先做的事');
  assert.equal(of('study', me, '王小明').remedies[0].title, '準備考試的步驟');
});
