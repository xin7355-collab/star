// 十神關係圖的資料：五類字和日主的關係、五行、白話、份量、喜忌（和人生專題、喜用神一致）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shishenGraph, capOf } from '../js/ui/shishen-chart.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { topicContext } from '../js/core/topics.js';

const TODAY = { y: 2026, m: 11, d: 29 };
const at = (y, m, d, time) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: null, fold: null });
const CASES = [
  [at(1990, 8, 15, { h: 6, mi: 20 }), '男'],
  [at(1985, 1, 1, { h: 10, mi: 0 }), '女'],
  [at(1958, 3, 9, null), '男'],
];
const REL = { 印: '生你', 比劫: '跟你一樣', 食傷: '你生', 財: '你剋', 官殺: '剋你' };

test('範例盤（1990-08-15 06:20 男，日主壬水）：印是金、比劫是水、食傷是木、財是火、官殺是土；喜用火木、忌金水', () => {
  const g = shishenGraph(buildBazi(CASES[0][0], { gender: '男', today: TODAY }));
  assert.equal(g.dm.text, '壬水');
  assert.equal(g.dm.strength, '身強');
  const by = Object.fromEntries(g.nodes.map((n) => [n.role, n]));
  assert.deepEqual(Object.fromEntries(g.nodes.map((n) => [n.role, n.wx])), { 印: '金', 比劫: '水', 食傷: '木', 官殺: '土', 財: '火' });
  assert.deepEqual(Object.fromEntries(g.nodes.map((n) => [n.role, n.tone])), { 印: '忌', 比劫: '忌', 食傷: '喜', 官殺: '平', 財: '喜' });
  assert.deepEqual(Object.fromEntries(g.nodes.map((n) => [n.role, n.amount])), { 印: 1.5, 比劫: 2, 食傷: 1.5, 官殺: 1, 財: 0.5 });
  assert.equal(by.財.meaning, '錢、資源');
  assert.equal(g.summary, '十神關係圖：你的日主是壬水（身強）。生你的金是「印」（貴人、學習）1.5 份，是忌神；跟你一樣的水是「比劫」（朋友、同儕）2 份，是忌神；你生的木是「食傷」（才華、表達）1.5 份，是喜用；剋你的土是「官殺」（壓力、規矩）1 份，對你不好也不壞；你剋的火是「財」（錢、資源）0.5 份，是喜用。');
});

test('三種人（有時間的男生、有時間的女生、不知道時間的長輩）：五類都有、關係和五行對、喜忌和喜用神與人生專題一致、份量加總對', () => {
  for (const [input, gender] of CASES) {
    const bazi = buildBazi(input, { gender, today: TODAY });
    const g = shishenGraph(bazi);
    const ys = yongShen(bazi);
    assert.deepEqual(g.nodes.map((n) => n.role).sort(), ['印', '官殺', '比劫', '財', '食傷'].sort());
    // 五類剛好是五個不同的五行，其中「比劫」就是日主自己的五行
    assert.equal(new Set(g.nodes.map((n) => n.wx)).size, 5);
    assert.equal(g.nodes.find((n) => n.role === '比劫').wx, bazi.dayMaster.wx);
    const C = topicContext({ bazi, today: TODAY });
    for (const n of g.nodes) {
      assert.equal(n.rel, REL[n.role]);
      assert.equal(n.tone, C.tone(n.role), `${input.date.y} ${n.role}`);
      if (n.wx === ys.primary || n.wx === ys.secondary) assert.equal(n.tone, '喜');
      if (ys.avoid.includes(n.wx)) assert.equal(n.tone, '忌');
    }
    // 份量：日主以外的天干各 1、每個藏干 0.5
    const pillars = bazi.pillars.filter(Boolean);
    const expected = (pillars.length - 1) + 0.5 * pillars.reduce((s, p) => s + p.hidden.length, 0);
    assert.equal(g.nodes.reduce((s, n) => s + n.amount, 0), expected, `${input.date.y} 份量`);
    assert.doesNotMatch(g.summary, /undefined|null|NaN/);
    assert.match(g.summary, /^十神關係圖：你的日主是/);
  }
});

test('八字排不出來時不畫', () => {
  assert.equal(shishenGraph(null), null);
  assert.equal(shishenGraph({ ok: false }), null);
});

test('財運的圖說「正財、偏財的份數加起來就是這一格的份數」：和人生專題寫的「正財 N、偏財 N」用同一套算法，三種人都對得起來', async () => {
  const { natalWealth } = await import('../js/core/windfall.js');
  for (const [input, gender] of CASES) {
    const bazi = buildBazi(input, { gender, today: TODAY });
    const nw = natalWealth(bazi);
    const cai = shishenGraph(bazi).nodes.find((n) => n.role === '財');
    assert.equal(nw.zheng + nw.pian, cai.amount, `${input.date.y} 年：正財 ${nw.zheng}＋偏財 ${nw.pian} 應該等於圖上的財 ${cai.amount}`);
  }
});

test('看別人時講的是對方：圖說和格子標題用「日主」和名字，不把對方的日主寫成「你」；自己看照舊', () => {
  const b = buildBazi(CASES[0][0], { gender: '男', today: TODAY });
  const g = shishenGraph(b, '媽媽');
  assert.match(g.summary, /^十神關係圖：媽媽的日主是壬水（身強）。生日主的金是「印」（貴人、學習）1\.5 份，是忌神；跟日主一樣的水是「比劫」/);
  assert.match(g.summary, /剋日主的土是「官殺」（壓力、規矩）1 份，對媽媽不好也不壞；日主剋的火是「財」/);
  assert.ok(!g.summary.includes('你'), g.summary);
  assert.deepEqual(Object.fromEntries(g.nodes.map((n) => [n.role, n.rel])), { 印: '生日主', 比劫: '跟日主一樣', 食傷: '日主生', 官殺: '剋日主', 財: '日主剋' });
  // 人生專題財運的圖說寫「財星就是圖右下「…」那一格」
  assert.equal(capOf('財', '媽媽'), '日主剋的');
  assert.equal(capOf('比劫', '媽媽'), '跟日主一樣');
  assert.equal(capOf('財'), '你剋的');
  assert.equal(capOf('比劫'), '跟你一樣');
  assert.match(shishenGraph(b).summary, /^十神關係圖：你的日主是壬水（身強）。生你的金是「印」/);
  assert.deepEqual(Object.fromEntries(shishenGraph(b).nodes.map((n) => [n.role, n.rel])), REL);
});
