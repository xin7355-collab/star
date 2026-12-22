// 老師的字對不對得回命盤（V2 第 6 輪 6H：不編造、不引用沒排的盤）。
// 核對程式（scripts/chart-facts.mjs）自己先要抓得到錯，「沒有對不上」才有意義，所以每一種事實都配一句對的和一句只改一個地方的錯句。離線可跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { byYear, chartOf, checkFacts, taisuiOf, tenGod, yearGanZhi } from '../scripts/chart-facts.mjs';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { buildReading } from '../js/core/reading.js';
import { synthesize } from '../js/core/synthesis.js';
import { topicContext, buildTopic, TOPIC_LIST } from '../js/core/topics.js';
import { peopleMaster } from '../js/core/people-need.js';
import { mainSunSign, SIGNS } from '../js/core/zodiac.js';
import { ziweiWealthStore } from '../js/core/fengshui.js';
import { natalSpan } from '../js/core/span.js';
import { crossed, mixedSchools, ungrounded } from '../scripts/copy-rules.mjs';
import { factIssues } from '../scripts/copy-audit.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const PLACE = { lat: 25.033, lon: 121.565 };
// 虛構的王小明：庚午 甲申 壬子 癸卯，屬馬；喜火木、忌金水
const ME = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男', bloodType: 'O' };
const me = chartOf(ME, TODAY);

/** 每一種事實：[種類, 對的句子, 只改一個地方的錯句] */
const PAIRS = [
  ['流年干支', '2027（37 歲）丁未年：財星到位', '2027（37 歲）丙午年：財星到位'],
  ['流年十神', '2027 丁未年：正財年', '2027 丁未年：偏財年'],
  ['太歲', '2032 年沖太歲，2033 年害太歲', '2032 年害太歲，2033 年害太歲'],
  ['沖合日支', '2026 年流年沖日支', '2027 年流年沖日支'],
  ['沖合日支', '2033 年合日支', '2034 年合日支'],
  ['紅鸞天喜', '2029 年紅鸞星動、2035 年天喜星動', '2029 年紅鸞星動、2036 年天喜星動'],
  ['流年五行', '2027 年天干屬火、地支屬土', '2027 年天干屬木、地支屬土'],
  ['流年五行', '2026 年干支都屬火', '2027 年干支都屬火'],
  ['貴人', '2035 年地支逢天乙貴人', '2036 年地支逢天乙貴人'],
  ['貴人', '貴人在卯、巳、丑、未', '貴人在卯、巳、子、申'],
  ['文昌', '2034 年是文昌年（以日干查）', '2031 年是文昌年（以日干查）'],
  ['文昌', '2031 年是文昌年（以年干查）', '2034 年是文昌年（以年干查）'],
  ['沖財庫', '2036 年財庫被沖動', '2030 年財庫被沖動'],
  ['流年四化', '2027 年流年化祿進財帛宮', '2027 年流年化祿進官祿宮'],
  ['大運', '現在走丁亥大運 2018–2027', '現在走丁亥大運 2019–2028'],
  ['大運', '下一步是戊子大運', '下一步是己亥大運'],
  ['大運十神', '走「正財」大運 丁亥', '走「七殺」大運 丁亥'],
  ['日主', '日主是壬水', '日主是壬火'],
  ['主命數', '主命數 6', '主命數 8'],
  ['流年數', '生命靈數流年數 6', '生命靈數流年數 3'],
  ['行星星座', '太陽在獅子座、上升處女座', '太陽在獅子座、上升天秤座'],
  ['喜忌', '天干屬火（對你有利）、地支屬水（對你不利）', '天干屬火（對你不利）、地支屬水（對你不利）'],
  ['喜忌', '喜用（對你最有幫助的五行）是「火」', '喜用（對你最有幫助的五行）是「水」'],
  ['五行多寡', '「火」最少（1）、「水」是你八字裡最多的五行（4）', '「木」最少（2）、「水」是你八字裡最多的五行（4）'],
  ['血型', '血型 O 型', '血型 A 型'],
  ['宮裡的星', '命宮坐的是天機、天梁', '命宮坐的是天機、太陰'],
  ['借對宮', '田宅宮沒有主星，借對宮的武曲、貪狼來看', '命宮沒有主星，借對宮的天機、天梁來看'],
  ['大限', '紫微田宅大限（虛歲 34–43 歲）', '紫微田宅大限（虛歲 35–44 歲）'],
];

test('6H 核對程式：每一種事實，寫對的過、只改一個地方的錯句抓得到', () => {
  for (const [kind, right, wrong] of PAIRS) {
    const ok = checkFacts(right, me);
    assert.deepEqual(ok.bad, [], `對的句子被說錯：${right}`);
    assert.ok(ok.kinds[kind] >= 1, `「${right}」沒有核對到${kind}（認不出來）`);
    const no = checkFacts(wrong, me);
    assert.ok(no.bad.some((b) => b.startsWith(`${kind}：`)), `改錯了沒抓到：${wrong}（${no.bad.join('；') || '沒有報錯'}）`);
  }
});

test('6H 核對程式：對照表照口訣，不看 App 的表', () => {
  assert.equal(yearGanZhi(1990), '庚午');
  assert.equal(yearGanZhi(2027), '丁未');
  // 甲日主看十天干：比劫食傷財殺官印，同陰陽的在前
  assert.deepEqual([...'甲乙丙丁戊己庚辛壬癸'].map((g) => tenGod('甲', g)), ['比肩', '劫財', '食神', '傷官', '偏財', '正財', '七殺', '正官', '偏印', '正印']);
  assert.equal(tenGod('癸', '戊'), '正官');
  assert.deepEqual(taisuiOf('午', '午'), ['值', '刑']);
  assert.deepEqual(taisuiOf('午', '子'), ['沖']);
  assert.deepEqual(taisuiOf('寅', '巳'), ['害', '刑']);
  assert.deepEqual(taisuiOf('午', '寅'), []);
});

test('6H 核對程式：一行好幾年要切開看，「2028–2037」這種一段的不切', () => {
  assert.deepEqual(byYear('2027（37 歲）丁未年正財年；2029（39 歲）紅鸞星動').map((x) => x.year), [2027, 2029]);
  assert.deepEqual(byYear('戊子大運 2028–2037（38–47 歲）'), []);
  // 第二年寫錯，只報第二年
  const { bad } = checkFacts('2027 年正財年；2028 年正財年', me);
  assert.equal(bad.length, 1);
  assert.match(bad[0], /^流年十神：2028 戊申/);
});

test('6H：沒有出生時間就沒有紫微盤，寫到紫微哪一宮有什麼星、流年化忌進哪一宮，都算引用沒排的盤', () => {
  const dad = chartOf({ date: { y: 1958, m: 3, d: 9 }, gender: '男', bloodType: 'B' }, TODAY);
  for (const t of ['命宮坐的是天機、天梁', '2027 年流年化忌進財帛宮', '紫微田宅大限（虛歲 34–43 歲）']) {
    assert.ok(checkFacts(t, dad).bad.some((b) => b.startsWith('沒排紫微：')), t);
    assert.ok(checkFacts(t, me).kinds.沒排紫微 === undefined, `有時間的人不該報：${t}`);
  }
  assert.ok(checkFacts('上升天秤座', dad).bad.length === 1, '沒有時間也沒有上升');
});

test('6H：這張卡講到別人時（家人、配對），看不出是誰的就不核對，逐年的事照樣核對', () => {
  assert.equal(checkFacts('日主是甲木、主命數 9', me, { others: true }).n, 0);
  assert.equal(checkFacts('2027 丙午年', me, { others: true }).bad.length, 1);
  assert.equal(checkFacts('生命靈數流年數 3', me, { years: true }).n, 0);
});

/** 一個虛構的人：綜合解讀、六個專題、我需要的人、各系統怎麼說，看得到的和「為什麼」全部的句子 */
function linesOf(who, today) {
  const input = { date: who.date, time: who.time, tz: 'Asia/Taipei', place: PLACE, fold: null };
  const bazi = buildBazi(input, { gender: who.gender, today });
  const natal = buildNatal(input);
  const ziwei = who.time ? buildZiwei(input, { gender: who.gender, at: today }) : null;
  const reading = buildReading({ natal, bazi, ziwei, birth: who.date, maya: computeMaya(who.date), today, gender: who.gender, bloodType: who.bloodType });
  const C = topicContext({ bazi, ziwei, natal, reading, quiz: null, gender: who.gender, today, table: ziwei ? yearMutagenTable() : null, lifePath: reading.lifePathNumber });
  const cards = [synthesize(reading, { year: today.y, birthYear: who.date.y }), peopleMaster(bazi, yongShen(bazi), { year: today.y }), ...TOPIC_LIST.map(({ id }) => buildTopic(id, C))];
  const lines = cards.flatMap((m) => [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...(m.why || []).map((w) => w.text),
    ...((m.years && m.years.all) || []).flatMap((y) => y.why.map((w) => `${y.year} 年 ${w}`))]);
  for (const a of reading.areas) lines.push(a.summary, ...a.points.map((p) => p.text));
  return { lines: lines.filter(Boolean), natal, reading, C };
}
const TIMES = [{ h: 6, mi: 20 }, { h: 23, mi: 30 }, { h: 14, mi: 0 }, null, { h: 0, mi: 30 }, { h: 19, mi: 45 }];

test('6H：90 位虛構人物、三個日子（年底、立春前、六年後），老師的話逐句對回命盤，一件都不能錯', () => {
  const kinds = {};
  let n = 0;
  let k = 0;
  for (const today of [TODAY, { y: 2027, m: 1, d: 20 }, { y: 2032, m: 3, d: 1 }]) {
    for (let i = 0; i < 30; i += 1, k += 1) {
      // 每人差 277 天：生日散在各個月，農曆年和立春之間（屬相和年柱不同年）、換星座那天都會碰到
      const dt = new Date(Date.UTC(1948, 0, 3 + k * 277));
      const who = { date: { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }, time: TIMES[k % TIMES.length], gender: k % 2 ? '女' : '男', bloodType: ['O', 'A', 'B', 'AB'][k % 4] };
      const C = chartOf(who, today);
      const name = `${who.date.y}/${who.date.m}/${who.date.d} ${who.time ? `${who.time.h}:${who.time.mi}` : '沒填時間'} ${who.gender}（今天 ${today.y}/${today.m}/${today.d}）`;
      for (const t of linesOf(who, today).lines) {
        const r = checkFacts(t, C);
        assert.deepEqual(r.bad, [], `${name}：${t}`);
        n += r.n;
        for (const [a, b] of Object.entries(r.kinds)) kinds[a] = (kinds[a] || 0) + b;
      }
    }
  }
  // 認不出寫法時不會報錯，只會少核對：件數掉下來要紅，不能當成沒有錯
  assert.ok(n > 10000, `只核對到 ${n} 件`);
  // 核對到的每一種，上面都要有一句「改錯了抓得到」
  const proven = new Set(PAIRS.map(([p]) => p));
  assert.deepEqual(Object.keys(kinds).filter((x) => !proven.has(x)), []);
  for (const x of ['流年十神', '流年四化', '宮裡的星', '太歲', '貴人', '喜忌', '行星星座', '大運', '借對宮']) assert.ok(kinds[x] > 50, `${x} 只核對到 ${kinds[x] || 0} 件`);
});

test('6H 規則：結論和理由方向相反的抓得到（以前真的寫出來的句子），改過的、一般的句子不誤抓', () => {
  const LOVE = '男命以財星為妻星（配偶星，代表伴侶的字），阿明命中有 1.5 個；配偶星是阿明的忌神（對阿明不利的五行），感情容易帶來壓力，選對人比早結婚重要；日支被年柱沖（位置正對面互相衝撞），感情、婚姻變動多。';
  const TWO_BAD = '僕役宮（管朋友、晚輩）煞星多，和朋友、晚輩相處要多一分耐心；父母宮（管長輩）有化忌（卡關的記號），長輩的事容易牽掛；遷移宮（管出外遇到的人）連同三方四正（相關的三個宮）吉星多，出外遇到的人是阿明的助力。';
  assert.match(crossed('good', LOVE), /標成好的，理由裡要小心的比較多/);
  assert.match(crossed('good', TWO_BAD), /標成好的/);
  assert.equal(crossed('info', LOVE), '', '兩邊都講的（info）不算');
  assert.match(crossed('bad', '配偶星又是阿明的喜用（對阿明有幫助的五行），另一半是阿明的助力。'), /標成壞的，理由裡幫得上的比較多/);
  for (const [tone, t] of [['good', '「阻礙」的位置是戰車（正位）：意志、前進、克服阻礙。'], ['good', '日主弱，但有印星生扶，貴人的星在命宮。'], ['bad', '流年化忌進夫妻宮，沖日支。'], ['good', '']]) assert.equal(crossed(tone, t), '', t);
});

test('6H 規則：同一句混用兩派抓得到；分開兩句、明講在比較的不算', () => {
  for (const t of ['文昌方位坊間查東南，《三命通會》查西北，兩個都是你的文昌位。', '你的 KIN 照 13 月亮曆和傳統瑪雅曆算出來是藍風暴。', '喜用照扶抑和調候取火。', '床頭照八宅和飛星朝東。']) assert.match(mixedSchools(t), /寫在同一句/, t);
  for (const t of ['坊間查東南。《三命通會》查西北，兩版分開列。', '從出生季節的冷暖看（調候）先用丁火，而火在扶抑法裡是要少碰的五行。', '扶抑和調候兩種取法相反，兩派並列。', '']) assert.equal(mixedSchools(t), '', t);
});

test('6H 規則：斷語、叮嚀寫到的年份和系統，理由裡找得到才算；一段年份裡的每一年都算有寫；叫人去看別的工具不算引用', () => {
  assert.deepEqual(ungrounded('2071–2080（61–70 歲）這 10 年走順運', '現在走丁亥運，2028 年交戊子運。'), ['2071']);
  assert.deepEqual(ungrounded('2033 年要守', '2030–2039（40–49 歲）走甲申大運：天干甲木是忌神。'), []);
  assert.deepEqual(ungrounded('今年 2026 年先守', '沒有寫年份。', 2026), [], '今年不用再寫一次');
  assert.deepEqual(ungrounded('紫微、晚年和孩子，先不要看', '這幾樣每兩個小時換一次：時柱、上升星座都跟著時辰變。'), ['紫微']);
  assert.deepEqual(ungrounded('紫微、晚年和孩子，先不要看', '這幾樣每兩個小時換一次：紫微的命宮主星、身宮都跟著時辰變。'), []);
  assert.deepEqual(ungrounded('一輩子的事看八字，不看這張盤。', '東北遇到開門。'), []);
});

test('6H：這三條規則都接進老師卡的檢查', () => {
  const m = {
    verdict: '你的底子不錯，後面會更順。', closing: '2071 年再衝一次。',
    points: [
      { ...natalSpan(), tone: 'good', claim: '感情能順順發展', because: '配偶星是你的忌神（對你不利的五行），感情容易帶來壓力，相處多互相體諒。', so: '重要的事多溝通。' },
      { ...natalSpan(), tone: 'info', claim: '文昌位在東南', because: '文昌坊間查東南，《三命通會》查西北，兩個都是你的文昌位。', so: '書桌放東南。' },
    ],
  };
  const out = lintMaster(m).join('\n');
  for (const want of [/標成好的，理由裡要小心的比較多/, /坊間文昌和《三命通會》寫在同一句/, /寫到「2071」，重點和細節裡都沒有/]) assert.match(out, want);
});

test('6H 文案稽核 J 類：每張卡對回卡片上那個人的命盤；同一張卡同一個錯只列一次；不是本命盤的卡不核對；核對到的件數太少也算錯', () => {
  const card = (where, verdict, title = '老師怎麼看') => ({ where, title, verdict: [verdict], why: [], points: [], story: [], combos: [] });
  const J = (...cards) => factIssues(cards).issues.filter((x) => x.card !== '全部').map((x) => [x.kind, x.card, x.text]);
  assert.deepEqual(J(card('我｜命盤｜八字', '2027（37 歲）丁未年：正財年。日主是壬水。')), []);
  const wrong = card('我｜命盤｜八字', '2027（37 歲）丁未年：偏財年。');
  assert.deepEqual(J(wrong, wrong), [['J', '我｜命盤｜八字｜老師怎麼看', '流年十神：2027 丁未 對日主壬寫偏財年，是正財：2027（37 歲）丁未年：偏財年。']]);
  // 同一句話換一個人就不對：照卡片最前面的名字找命盤；沒填時間的爸爸沒有紫微盤
  assert.match(J(card('姊姊｜命盤｜八字', '日主是壬水。'))[0][2], /^日主：寫日主是壬水，是庚金/);
  assert.match(J(card('爸爸｜命盤｜八字', '命宮坐的是天機、天梁。'))[0][2], /^沒排紫微/);
  // 太陽回歸盤是另一張盤；占卜的卡沒有寫是誰的
  assert.deepEqual(J(card('我｜時運', '上升天秤座。', '2026 年的太陽回歸盤'), card('占卜｜塔羅', '2027 丁未年：偏財年。')), []);
  assert.match(J(card('我｜命盤｜八字', '文昌坊間查東南，《三命通會》查西北，兩個都是你的文昌位。'))[0][2], /坊間文昌和《三命通會》寫在同一句/);
  assert.match(factIssues([wrong]).issues.at(-1).text, /^只核對到 2 件命盤上的事，至少要 600 件/);
});

test('6H：田宅宮沒有主星、借對宮來看時，不在同一句又說有主星（開運佈置的命裡財庫）', () => {
  const line = (d, h) => ziweiWealthStore(buildZiwei({ date: d, time: { h, mi: 20 }, tz: 'Asia/Taipei', place: PLACE, fold: null }, { gender: '男', at: TODAY })).lines[0];
  assert.match(line(ME.date, 6), /^田宅宮沒有主星，借對宮的武曲、貪狼來看：/);
  const seen = { has: 0, borrow: 0 };
  for (let h = 0; h < 24; h += 2) {
    const t = line({ y: 1985, m: 4, d: 12 }, h);
    if (/^田宅宮主星是/.test(t)) seen.has += 1;
    else { seen.borrow += 1; assert.match(t, /^田宅宮沒有主星，借對宮的.+來看：/); }
    assert.doesNotMatch(t, /沒有主星.*主星是|無主星.*主星是/);
  }
  assert.ok(seen.has && seen.borrow, JSON.stringify(seen));
});

test('6H：沒填出生時間、又生在太陽換星座那天，綜合解讀和健康專題取的星座和今日、時運同一座（當天佔比較久的）', () => {
  // 1980/11/22 上午 11:41 換射手座；1988/7/22 下午 16:51 才換獅子座
  for (const [date, late] of [[{ y: 1980, m: 11, d: 22 }, true], [{ y: 1988, m: 7, d: 22 }, false]]) {
    const { natal, reading, lines } = linesOf({ date, time: null, gender: '女', bloodType: 'A' }, TODAY);
    assert.equal(natal.sun.certain, false, '要是換星座那天');
    const sign = SIGNS[mainSunSign(natal)].name;
    assert.equal(mainSunSign(natal), natal.sun.options[late ? 1 : 0]);
    const other = SIGNS[natal.sun.options[late ? 0 : 1]].name;
    assert.ok(reading.areas[0].points.some((p) => p.text.startsWith(`太陽${sign}：`)), `個性那一區要寫太陽${sign}`);
    assert.ok(lines.some((t) => t.startsWith(`太陽${sign}：多留意`)), `健康專題要寫太陽${sign}`);
    assert.deepEqual(lines.filter((t) => t.includes(`太陽${other}`)), []);
  }
});
