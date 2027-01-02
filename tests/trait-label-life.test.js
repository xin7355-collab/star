// 特質名稱照被看的人的年紀講（第二十二輪）：孩子不寫「有魅力、桃花多」「有財運、懂理財」，長輩不寫「桃花多」。
// 判斷不變（哪幾項、幾家同斷照算），只換名稱；孩子「長大後的感情」講的是長大以後，照原句。
// 例子都是虛構人物：小寶 2020/5/5 10:00 男、小晴 2016/3/3 09:00 女、小安 2011/9/9 08:00 女、外婆 1953/10/15 09:00 女、
// 王小明 1990/8/15 06:20 男。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAGS, tagLabel, tagLove } from '../js/core/reading-texts.js';
import { buildReading } from '../js/core/reading.js';
import { synthesize, traitConsensus } from '../js/core/synthesis.js';
import { strengthsOf } from '../js/core/people-need.js';
import { traitCheck } from '../js/core/trait-check.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { lifeAt } from '../js/core/age.js';
import { totBad } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const LIVES = ['tot', 'young', 'work', 'old'];
// 孩子看得到的特質名稱不寫桃花、財運、理財（學齡前一樣）；長輩只擋桃花（長輩懂理財照講）
const KID_BAD = /桃花|有財運|懂理財/;
const BAD = { tot: KID_BAD, young: KID_BAD, old: /桃花/, work: null };

const inputOf = (y, m, d, h, mi) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
function readingOf(I, gender, today = TODAY) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today });
  return { natal, bazi, R: buildReading({ natal, bazi, ziwei: buildZiwei(I, { gender, at: today }), birth: I.date, maya: computeMaya(I.date), today, gender }) };
}
const personality = (R) => R.areas.find((a) => a.id === 'personality').summary;
const healthZw = (R) => R.areas.find((a) => a.id === 'health').points.find((p) => p.system === '紫微').text;
const empty = { year: [], career: [], loveStyle: [], loveFate: [], wealth: [], decade: [] };
const fake = (said, signals = {}) => ({ said, signals: { ...empty, ...signals } });
const SUN = (sign) => ({ sun: { sign, certain: true } });

test('名稱表：13 個特質每個年紀都有名稱；孩子不寫桃花、財運、理財，長輩不寫桃花；同一個年紀不會兩個特質同名', () => {
  for (const life of LIVES) {
    const labels = Object.keys(TAGS).map((t) => tagLabel(t, life));
    assert.equal(new Set(labels).size, labels.length, `${life} 有兩個特質同名`);
    for (const [t, label] of Object.keys(TAGS).map((tag, i) => [tag, labels[i]])) {
      assert.ok(label, `${life} ${t}`);
      if (BAD[life]) assert.doesNotMatch(label, BAD[life], `${life} ${t}`);
      if (life === 'tot') assert.equal(totBad(label), null, `學齡前 ${t}：${label}`);
    }
  }
  assert.equal(tagLabel('romance', 'young'), '有魅力、受歡迎');
  assert.equal(tagLabel('wealth', 'young'), '對錢敏感、懂得珍惜');
  assert.equal(tagLabel('romance', 'old'), '有魅力、受歡迎');
  // 長輩懂理財照講；大人、沒給年紀都是原本的名稱
  assert.equal(tagLabel('wealth', 'old'), TAGS.wealth.label);
  for (const t of Object.keys(TAGS)) {
    assert.equal(tagLabel(t), TAGS[t].label);
    assert.equal(tagLabel(t, 'work'), TAGS[t].label);
    assert.equal(tagLove(t, 'work'), TAGS[t].love);
    // 孩子的感情講的是長大以後（「長大後的感情：」開頭），照原句
    assert.equal(tagLove(t, 'young'), TAGS[t].love);
    assert.doesNotMatch(tagLove(t, 'old'), /桃花/, t);
  }
});

test('綜合解讀個性第一行、健康那行：十五歲的小安不寫「有魅力、桃花多」，六歲的小寶健康那行不寫桃花、財運；大人照舊（健康那行第二十六輪起講壓力一大時的樣子）', () => {
  const an = readingOf(inputOf(2011, 9, 9, 8, 0), '女').R;
  assert.match(personality(an), /「有魅力、受歡迎」/);
  assert.doesNotMatch(personality(an), /桃花/);
  // 判斷不變：同一張盤當成大人看（2040 年 29 歲），一樣是這幾項、一樣幾家，只是名稱換回原本的
  const grown = readingOf(inputOf(2011, 9, 9, 8, 0), '女', { y: 2040, m: 12, d: 18 }).R;
  assert.match(personality(grown), /「有魅力、桃花多」/);
  assert.deepEqual(an.ranked.map((t) => [t.tag, t.count]), grown.ranked.map((t) => [t.tag, t.count]));

  // 健康那行第二十六輪起不列特質名稱，改講壓力一大時的樣子（tests/health-stress.test.js 逐字驗）；
  // 這裡守的是孩子的財運、魅力那兩項換成孩子的講法，不寫桃花、財運
  const bao = readingOf(inputOf(2020, 5, 5, 10, 0), '男').R;
  assert.match(healthZw(bao), /把得失看得太重/);
  assert.match(healthZw(bao), /在意別人的眼光/);
  assert.doesNotMatch(healthZw(bao), BAD.young);
  assert.doesNotMatch(healthZw(bao), /為錢操心/);
  // 大人照舊講財運：王小明疾厄宮天府「為錢操心」
  assert.match(healthZw(readingOf(inputOf(1990, 8, 15, 6, 20), '男').R), /硬撐不喊累、為錢操心/);
});

test('老師卡：十歲的小晴斷語、徽章、圖卡寫「對錢敏感、懂得珍惜」；七十三歲的外婆寫「有魅力、受歡迎」；哪幾項過門檻不變', () => {
  const qing = readingOf(inputOf(2016, 3, 3, 9, 0), '女').R;
  const mq = synthesize(qing, { name: '小晴', year: TODAY.y, birthYear: 2016 });
  assert.match(mq.verdict, /^小晴命中最明顯的是「對錢敏感、懂得珍惜」/);
  assert.equal(mq.badge.text, '核心：對錢敏感');
  assert.ok(mq.brief.traits.includes('對錢敏感、懂得珍惜'));
  const kidTexts = [mq.verdict, mq.badge.text, ...Object.values(mq.brief).flat(), ...mq.conflicts, ...mq.singles.map((s) => s.label),
    ...mq.points.filter((p) => !p.claim.startsWith('長大後的感情')).flatMap((p) => [p.claim, p.because, p.so])];
  for (const t of kidTexts) assert.doesNotMatch(t, BAD.young, t);

  const po = readingOf(inputOf(1953, 10, 15, 9, 0), '女').R;
  const mp = synthesize(po, { name: '外婆', year: TODAY.y, birthYear: 1953 });
  assert.match(mp.verdict, /^外婆命中最明顯的是「愛思考、會分析」和「有魅力、受歡迎」/);
  for (const t of [mp.verdict, ...Object.values(mp.brief).flat(), ...mp.conflicts, ...mp.singles.map((s) => s.label), ...mp.points.flatMap((p) => [p.claim, p.because, p.so])]) {
    assert.doesNotMatch(t, BAD.old, t);
  }
  // 判斷不變：過門檻的特質、說法不一致的都一樣，只是名稱照年紀
  for (const r of [qing, po]) {
    const pick = (life) => traitConsensus(r.said, null, life);
    for (const life of ['tot', 'young', 'old']) {
      assert.deepEqual(pick(life).accepted.map((e) => [e.tag, e.weight]), pick('work').accepted.map((e) => [e.tag, e.weight]));
      assert.deepEqual(pick(life).tensions.map((x) => x.t.text), pick('work').tensions.map((x) => x.t.text));
    }
  }
});

test('老師卡感情那一點：長輩的感情就是現在，標題不寫「桃花旺」；孩子是「長大後的感情」照原句；大人照舊', () => {
  // 斷語點名過魅力（兩家同斷），金星、夫妻宮也說魅力：標題改講它在感情裡的樣子
  const named = fake([
    { system: '占星', source: '占星：太陽天秤座', tags: ['romance'] },
    { system: '瑪雅', source: '瑪雅：銀河印記磁性黃星星', tags: ['romance'] },
  ], { loveStyle: [{ system: '占星', source: '金星', tags: ['romance'] }, { system: '紫微', source: '夫妻宮', tags: ['romance'] }] });
  const loveOf = (birthYear, r = named) => synthesize(r, { year: 2026, birthYear }).points.find((p) => /^(長大後的)?感情/.test(p.claim)).claim;
  assert.equal(loveOf(1950), '感情：有吸引力、受歡迎');
  assert.equal(loveOf(1990), '感情：桃花旺、有吸引力');
  assert.equal(loveOf(2016), '長大後的感情：桃花旺、有吸引力');
  // 斷語沒點名的（只有金星、夫妻宮說魅力）：寫特質名稱，名稱照年紀
  const notNamed = fake([
    { system: '占星', source: '占星：太陽獅子座', tags: ['lead'] },
    { system: '八字', source: '八字：日主丙火', tags: ['lead'] },
  ], { loveStyle: [{ system: '占星', source: '金星', tags: ['romance'] }, { system: '紫微', source: '夫妻宮', tags: ['romance'] }] });
  assert.equal(loveOf(1950, notNamed), '感情裡「有魅力、受歡迎」');
  assert.equal(loveOf(1990, notNamed), '感情裡「有魅力、桃花多」');
});

test('我需要的人的優點（卡片、剛認識的人、名單旁）：照對方的年紀寫名稱；推算過程每一家說了什麼也照年紀', () => {
  // 虛構生日 2012/4/21：太陽金牛座「穩重踏實」「財運」、瑪雅月亮藍夜「細膩敏感」「財運」→ 財運兩家同斷
  const x = { gan: '庚', natal: SUN(1), date: { y: 2012, m: 4, d: 21 } };
  const kid = strengthsOf(x, { other: '小晴', life: 'young' });
  assert.deepEqual(kid.top, [{ tag: 'wealth', label: '對錢敏感、懂得珍惜' }]);
  assert.deepEqual(kid.lines, ['「對錢敏感、懂得珍惜」：對錢和資源敏感，看得到別人沒看到的機會（占星、瑪雅兩家同斷）。']);
  assert.match(kid.why, /占星（太陽金牛座）：「穩重踏實」「對錢敏感、懂得珍惜」/);
  assert.doesNotMatch(`${kid.lines.join('')}${kid.why}`, BAD.young);
  // 晚上 11 點以後出生換天干（甲木多一家說穩重）、換星座那天（虛構：15:00 以後是金牛座）：換成的優點也照年紀
  assert.deepEqual(strengthsOf({ ...x, lateGan: '甲' }, { life: 'young' }).late, ['穩重踏實', '對錢敏感、懂得珍惜']);
  assert.deepEqual(strengthsOf({ ...x, lateGan: '甲' }).late, ['穩重踏實', '有財運、懂理財']);
  const cuspX = { ...x, natal: { sun: { certain: false, options: [0, 1], switchLocal: '15:00' } } };
  assert.match(strengthsOf(cuspX, { life: 'young' }).cusp, /是金牛座，優點換成「對錢敏感、懂得珍惜」：/);
  assert.match(strengthsOf(cuspX).cusp, /是金牛座，優點換成「有財運、懂理財」：/);
  // 大人照舊、判斷不變
  const adult = strengthsOf(x, { other: '小晴' });
  assert.deepEqual(adult.top, [{ tag: 'wealth', label: '有財運、懂理財' }]);
  // 長輩：瑪雅共振白巫師說魅力，推算過程不寫桃花
  const aj = { gan: '丁', natal: SUN(11), date: { y: 1988, m: 3, d: 3 } };
  assert.match(strengthsOf(aj).why, /「有魅力、桃花多」/);
  assert.match(strengthsOf(aj, { life: 'old' }).why, /「有魅力、受歡迎」/);
  assert.doesNotMatch(strengthsOf(aj, { life: 'old' }).why, /桃花/);
});

test('說中與不像：各系統說的特質照年紀寫名稱，判斷（說中、不像、測不到）不變', () => {
  const said = [
    { system: '占星', source: '占星：太陽金牛座', tags: ['steady', 'wealth'] },
    { system: '紫微', source: '紫微：命宮貪狼', tags: ['social', 'romance'], hour: true },
  ];
  const quiz = { v: 1, big5: { E: 60, A: 55, C: 45, S: 50, O: 65 }, riasec: { R: 40, I: 55, A: 70, S: 60, E: 50, C: 35 } };
  const flat = (c) => c.systems.flatMap((s) => s.items.flatMap((it) => it.tags.map((t) => [t.tag, t.label, t.verdict])));
  const kid = flat(traitCheck(said, quiz, { life: 'young' }));
  const old = flat(traitCheck(said, quiz, { life: 'old' }));
  const adult = flat(traitCheck(said, quiz));
  assert.deepEqual(kid.map((x) => x[1]), ['穩重踏實', '對錢敏感、懂得珍惜', '人緣好、善交際', '有魅力、受歡迎']);
  assert.deepEqual(old.map((x) => x[1]), ['穩重踏實', '有財運、懂理財', '人緣好、善交際', '有魅力、受歡迎']);
  assert.deepEqual(adult.map((x) => x[1]), ['穩重踏實', '有財運、懂理財', '人緣好、善交際', '有魅力、桃花多']);
  assert.deepEqual(kid.map((x) => x[2]), adult.map((x) => x[2]));
  assert.deepEqual(old.map((x) => x[2]), adult.map((x) => x[2]));
});

test('掃 60 個虛構生日（孩子、長輩各半）：個性第一行、健康那行、老師卡、優點、說中與不像都照年紀寫名稱，而且真的掃到換名稱的特質', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const quiz = { v: 1, big5: { E: 60, A: 55, C: 45, S: 50, O: 65 }, riasec: { R: 40, I: 55, A: 70, S: 60, E: 50, C: 35 } };
  const seen = { young: 0, old: 0 };
  for (let i = 0; i < 60; i += 1) {
    const old = i % 2 === 1;
    const y = old ? 1940 + rnd(26) : 2009 + rnd(12);
    const I = inputOf(y, 1 + rnd(12), 1 + rnd(28), rnd(24), rnd(60));
    const life = lifeAt(y, TODAY.y);
    const { natal, bazi, R } = readingOf(I, i % 4 < 2 ? '男' : '女');
    const M = synthesize(R, { name: '小明', year: TODAY.y, birthYear: y, quiz: life === 'young' && y <= 2014 ? quiz : null });
    const st = strengthsOf({ gan: bazi.dayMaster.gan, natal, date: I.date }, { other: '小明', life });
    const tc = traitCheck(R.said, quiz, { life });
    const texts = [
      personality(R), healthZw(R), M.verdict, M.badge.text, ...Object.values(M.brief).flat(), ...M.conflicts, ...M.singles.map((s) => `${s.label}：${s.text}`),
      ...M.points.filter((p) => !p.claim.startsWith('長大後的感情')).flatMap((p) => [p.claim, p.because, p.so]),
      ...st.lines, st.why, ...tc.systems.flatMap((s) => s.items.flatMap((it) => it.tags.map((t) => t.label))),
    ].filter(Boolean);
    for (const t of texts) assert.doesNotMatch(t, BAD[life], `${y} ${life}：${t}`);
    if (texts.some((t) => /有魅力、受歡迎|對錢敏感、懂得珍惜/.test(t))) seen[life] += 1;
  }
  // 沒掃到換名稱的特質，上面的檢查就是空的
  assert.ok(seen.young >= 10 && seen.old >= 10, JSON.stringify(seen));
});
