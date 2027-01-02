// 化權句看別人時讀得通、長輩的「工作」講擅長的領域、生命靈數 8 號長輩的感情、有孩子的兩人血型相處（第二十五輪）。
// 2026-12-18 用虛構的人重現：紫微工具看阿公（1948/6/6 14:00 男）生年四化寫「化權在官祿：手上的工作與活動阿公想掌控」，
// 十二宮的化權句看別人時都是「…阿公想掌控」，命宮是「阿公自己的個性與一生方向阿公想掌控」，命宮的化祿、化科、化忌也是
// 「…自己的個性與一生方向容易有收穫」（個性和方向「有收穫」「有好名聲」讀不通）；
// 血型工具看舅公（1950/5/19 09:00 男，76 歲，O 型）標題「工作」、底下一排「業務、管理、創業、公關、運動、軍警、專案負責人」，
// 生命靈數工具寫「事業：…」；主命數 8 的長輩感情寫「感情裡別只談條件」（挑對象的講法）；
// 血型 B 和 B 的兩人有孩子時也寫「家事和錢要先分工清楚」。判斷照算，只換講法；上班年紀照舊。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mutagenIn, palaceDomain, lifepathDetail, LIFEPATH_DETAIL } from '../js/core/reading-texts.js';
import { PALACE_SEQ, PERSONAL_YEAR } from '../js/core/reading.js';
import { youTo } from '../js/core/you-name.js';
import { OLD_WORK } from '../js/core/age.js';
import { synOf } from '../js/core/synthesis-texts.js';
import { numerologyMaster } from '../js/core/master-texts.js';
import { lifePath, grid, MEANINGS, MISSING_TEXT, MANY_TEXT } from '../js/core/numerology.js';
import { bloodMatch, BLOOD_TYPES } from '../js/core/blood.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { totBad } from './helpers/tot.js';

const LIVES = ['tot', 'young', 'work', 'old'];

test('化權句：這一宮管的事和「你」之間先斷句，看別人時名字不黏在前一個詞上', () => {
  for (const palace of PALACE_SEQ.filter((x) => x !== '命宮')) {
    for (const life of LIVES) {
      const d = palaceDomain(palace, life);
      const own = mutagenIn('化權', palace, life);
      assert.equal(own, `化權在${palace}：${d}，你想掌控、有主導權，也容易較勁。`, `${palace}／${life}`);
      const seen = youTo(own, '阿公');
      assert.ok(seen.includes(`${d}，阿公想掌控`), `${palace}／${life}：${seen}`);
      assert.equal(seen.split('阿公').length - 1, 1, `名字只出現一次：${seen}`);
      assert.deepEqual(voiceProblems(own), [], own);
    }
  }
  // 阿公的盤化權在官祿（改以前看得到的句子）
  assert.equal(youTo(mutagenIn('化權', '官祿', 'old'), '阿公'), '化權在官祿：手上的工作與活動，阿公想掌控、有主導權，也容易較勁。');
});

test('四化在命宮：命宮管的就是自己，句子直接講「你」，不再接「自己的個性與一生方向」；判斷照舊（祿得、權掌、科名、忌執著）', () => {
  const SELF = {
    化祿: '化祿在命宮：你容易有收穫、做事順利，人緣好。',
    化權: '化權在命宮：你想掌控自己的方向、有主導權，也容易較勁。',
    化科: '化科在命宮：你有好名聲、遇得到貴人，講道理行得通。',
    化忌: '化忌在命宮：你容易牽掛、執著或卡關，是這張盤最需要用心的地方。',
  };
  for (const life of LIVES) {
    for (const [m, want] of Object.entries(SELF)) {
      const own = mutagenIn(m, '命宮', life);
      assert.equal(own, want, `${m}／${life}`);
      const seen = youTo(own, '阿公');
      assert.equal(seen, want.replace('你', '阿公'), seen);
      assert.equal(seen.split('阿公').length - 1, 1, `名字只出現一次：${seen}`);
      assert.ok(!/個性與一生方向/.test(seen), seen);
      assert.deepEqual(voiceProblems(own), [], own);
    }
  }
});

test('其他宮的化祿、化科、化忌照舊（宮管的事接判斷，沒有主詞）', () => {
  for (const palace of PALACE_SEQ.filter((x) => x !== '命宮')) {
    for (const life of LIVES) {
      const d = palaceDomain(palace, life);
      assert.equal(mutagenIn('化祿', palace, life), `化祿在${palace}：${d}容易有收穫、順利，緣分深。`);
      assert.equal(mutagenIn('化科', palace, life), `化科在${palace}：${d}有好名聲、遇得到貴人，講道理行得通。`);
      assert.equal(mutagenIn('化忌', palace, life), `化忌在${palace}：${d}容易牽掛、執著或卡關，是這張盤最需要用心的地方。`);
    }
  }
  assert.equal(mutagenIn('化祿', '官祿', 'old'), '化祿在官祿：手上的工作與活動容易有收穫、順利，緣分深。');
  assert.equal(mutagenIn('化星', '官祿'), '');
  assert.equal(mutagenIn('化星', '命宮'), '');
});

test('長輩的工作那一段：綜合解讀、血型工具、生命靈數工具同一套標題和說法', () => {
  const OLD_SYN = synOf('old');
  assert.equal(OLD_WORK.label, '擅長的領域');
  assert.equal(OLD_SYN.career.lead, `${OLD_WORK.label}：`);
  assert.equal(OLD_SYN.career.so, OLD_WORK.so);
  assert.ok(OLD_SYN.career.none.startsWith(`${OLD_WORK.label}：`));
  // 想找點事做時怎麼挑：不講找工作、升遷、薪水
  assert.ok(!/升遷|薪水|履歷|求職|面試/.test(OLD_WORK.so), OLD_WORK.so);
  assert.deepEqual(voiceProblems(OLD_WORK.so), [], OLD_WORK.so);
});

test('生命靈數老師卡：長輩的工作標「擅長的領域」，孩子、上班年紀照舊', () => {
  const date = { y: 1950, m: 5, d: 19 }; // 舅公：30／3
  const lp = lifePath(date);
  const run = (life) => numerologyMaster({ name: '舅公', lp, grid: grid(date), py: 6, meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: PERSONAL_YEAR, detail: lifepathDetail(life), life });
  const line = (m) => m.why.map((w) => w.text).find((t) => /感情：/.test(t));
  const n = lp.number;
  assert.equal(line(run('old')), `擅長的領域：${LIFEPATH_DETAIL[n].career}感情：${lifepathDetail('old')[n].love}`);
  assert.ok(!/事業：/.test(line(run('old'))), line(run('old')));
  assert.equal(line(run('work')), `事業：${LIFEPATH_DETAIL[n].career}感情：${LIFEPATH_DETAIL[n].love}`);
  assert.equal(line(run('young')), `將來的工作：${LIFEPATH_DETAIL[n].career}長大後的感情：${LIFEPATH_DETAIL[n].love}`);
});

test('生命靈數 8 號：長輩的感情不講挑對象的「條件」，特質（重實際、重承諾）照講', () => {
  const old8 = lifepathDetail('old')[8].love;
  assert.ok(!/條件|伴侶|對象|追求/.test(old8), old8);
  assert.match(old8, /實際/);
  assert.match(old8, /承諾/);
  assert.deepEqual(voiceProblems(old8), [], old8);
  // 上班年紀、孩子照原句；事業不換
  assert.equal(lifepathDetail('work')[8].love, '重視實際與承諾，感情裡別只談條件。');
  assert.equal(lifepathDetail('young')[8].love, '重視實際與承諾，感情裡別只談條件。');
  assert.equal(lifepathDetail('old')[8].career, LIFEPATH_DETAIL[8].career);
  // 長輩看得到的感情句都不講挑對象的條件
  for (const [num, d] of Object.entries(lifepathDetail('old'))) assert.ok(!/只談條件|需要能一起玩的伴侶/.test(d.love), `${num}：${d.love}`);
});

test('血型相處：兩人裡有孩子時，B 和 B 不寫「家事和錢」，其他組合和大人一樣；有學齡前的孩子照大人在旁邊陪的講法', () => {
  const kid = bloodMatch('B', 'B', 'young');
  assert.ok(!/家事|錢/.test(kid.text), kid.text);
  assert.match(kid.text, /隨性/); // 判斷不變：兩個都隨性，要先講好
  assert.equal(kid.pair, 'B 型 × B 型');
  assert.deepEqual(voiceProblems(kid.text), [], kid.text);
  // 大人照舊（預設、明講 work）
  assert.equal(bloodMatch('B', 'B').text, '玩得來、話題多，但兩個都隨性，家事和錢要先分工清楚。');
  assert.equal(bloodMatch('B', 'B', 'work').text, bloodMatch('B', 'B').text);
  // 其他組合孩子和大人同一句（沒有大人才有的事）；學齡前每一種組合都過得了學齡前的檢查
  for (const a of BLOOD_TYPES) {
    for (const b of BLOOD_TYPES) {
      const tot = bloodMatch(a, b, 'tot').text;
      assert.equal(totBad(tot), null, `${a}-${b}：${tot}`);
      assert.ok(!/家事|錢|伴侶|婚/.test(tot), `${a}-${b}：${tot}`);
      assert.deepEqual(voiceProblems(tot), [], tot);
      const young = bloodMatch(a, b, 'young').text;
      assert.ok(!/家事|錢|伴侶|婚/.test(young), `${a}-${b}：${young}`);
      if (!(a === 'B' && b === 'B')) assert.equal(young, bloodMatch(a, b).text, `${a}-${b}`);
    }
  }
  // 沒填血型照舊不給
  assert.equal(bloodMatch('B', '', 'young'), null);
});
