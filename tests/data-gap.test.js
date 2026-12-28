// 沒填出生時間的人，每張卡在外面講清楚少看了什麼（V2 第 6 輪 6H，規格「缺資料要說」；js/core/data-gap.js）。離線可跑。
// 以前收在推算過程或「依據與限制」裡，沒打開的人會當成和有時間的人一樣準。畫面上每一頁都有，由 tests/e2e 逐頁看。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/core/data-gap.js';
import * as B from '../js/core/master-basis.js';
import { basisText } from '../js/core/sources.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { natalTransits, transitPlan } from '../js/core/natal-transits.js';
import { personalDirections } from '../js/core/fengshui.js';
import { memberOf, pairOf, familyOverview } from '../js/core/family.js';
import { familyMaster } from '../js/core/family-master.js';
import { baziMaster } from '../js/core/master-texts.js';
import { dayFactors } from '../js/core/daily.js';
import { dailyMaster } from '../js/core/today-master.js';
import { todayStory } from '../js/core/today-story.js';
import { spanStory } from '../js/core/span-story.js';
import { monthCells, yearCells } from '../js/core/span-cells.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { storyText } from '../js/core/speech.js';
import { jiehuoStory } from '../js/core/jiehuo-story.js';
import { castByTime, timingOf } from '../js/core/iching.js';
import { analyzeLiuyao } from '../js/core/liuyao.js';
import { interpret } from '../js/core/iching-interpret.js';
import { TOPICS, overall } from '../js/core/jiehuo.js';
import { analyzePeriod } from '../js/core/cross-analysis.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';

const TODAY = { y: 2026, m: 12, d: 22 };
const TZ = 'Asia/Taipei';
const born = (h, y = 1990, m = 8, d = 15) => ({ date: { y, m, d }, time: h === null ? null : { h, mi: 20 }, lat: 25.04, lon: 121.5, tz: TZ, fold: null });
const chart = (h) => buildBazi(born(h), { gender: '男', today: TODAY });
// 座標要放在 place 才排得出上升和天頂（以前寫在外層，「沒有上升、天頂」那一條兩邊都過、等於沒測到）
const sky = (h) => buildNatal({ ...born(h), place: { lat: 25.04, lon: 121.5 } });

test('每一句：白話、不猜、不用術語，一句講完、手機上一兩行', () => {
  const all = [
    G.GAP_BAZI, G.GAP_HOME, G.GAP_NAME, G.GAP_DAY, G.GAP_HD, G.gapSpan({ noHour: true }), G.gapChart('你'), G.gapChart('王小明'),
    G.gapFamily(['你']), G.gapFamily(['你', '媽媽', '小寶']), G.gapFamily(['你', '媽媽', '小寶', '阿嬤']), G.gapPair(['林小美']), G.gapPair(['王小明', '林小美']),
    G.gapCross([{ gaps: [{ fix: '出生時間', what: '紫微' }] }, { gaps: [{ fix: '出生時間', what: '占星的月亮' }] }]),
  ];
  for (const t of all) {
    assert.deepEqual(voiceProblems(t), [], t);
    assert.deepEqual(jargonIn(t), [], t);
    assert.match(t, /沒填出生時間：[^。]+。$/, t);
    assert.ok([...t].length <= 36, `${[...t].length} 字：${t}`);
  }
  // 少性別、兩樣都少：同一種句子，只是少的東西不同
  for (const t of [G.gapSpan({ noGender: true }), G.gapSpan({ noHour: true, noGender: true })]) {
    assert.deepEqual([...voiceProblems(t), ...jargonIn(t)], [], t);
    assert.match(t, /^沒填(出生時間、)?性別：排不出紫微，只看八字[^。]*。$/, t);
  }
  // 點名是誰沒填：四個人以上只列三個、寫人數；沒有人就不寫
  assert.equal(G.gapFamily(['你', '媽媽', '小寶', '阿嬤']), '你、媽媽、小寶等 4 個人沒填出生時間：八字只看年、月、日，補上更準。');
  assert.equal(G.gapFamily([]) + G.gapPair([]) + G.gapCross([{ gaps: [] }]), '');
});

test('老師卡：沒填時間才帶這一句，經過 basisText 原樣送到畫面；有填、或這張卡和出生時間無關就是空的', () => {
  const gapOf = (b) => basisText(b, { sect: 1, ziweiYear: 'normal' }).gap;
  for (const [make, want] of [[B.yearBasis, G.GAP_BAZI], [B.fengshuiBasis, G.GAP_HOME], [B.humanDesignBasis, G.GAP_HD]]) {
    assert.equal(gapOf(make({ noHour: true })), want);
    assert.equal(gapOf(make({ noHour: false })), '');
  }
  assert.equal(gapOf(B.matchBasis({ full: true, untimed: ['林小美'] })), G.gapPair(['林小美']));
  assert.equal(gapOf(B.matchBasis({ full: true })), '');
  assert.equal(gapOf(B.matchBasis({ untimed: ['林小美'] })), '', '只比太陽星座時用不到出生時間');
  for (const b of [B.numerologyBasis(), B.mayaSelfBasis(), B.palmBasis({}), B.ziweiBasis()]) assert.equal(gapOf(b), '');
  // 八字
  const master = (h) => baziMaster({ ys: yongShen(chart(h)), dm: '庚', image: '刀劍', year: 2026, birthYear: 1990, noHour: h === null });
  assert.equal(gapOf(master(null).basis), G.GAP_BAZI);
  assert.equal(gapOf(master(6).basis), '');
});

test('家人關係：點名是誰沒填；都有填就不寫', () => {
  const person = (call, y, h, relation = '') => {
    const b = buildBazi(born(h, y), { gender: '男', today: TODAY });
    return { ...memberOf({ id: call, name: call, relation, gender: '男', self: call === '你', bazi: b, ys: yongShen(b), kua: personalDirections(born(h, y).date, '男'), year: 2026 }), call };
  };
  const me = person('你', 1990, 6);
  const dad = person('爸爸', 1958, null, 'parent');
  dad.pair = pairOf(me, dad, '你', '爸爸');
  const o = { me, others: [dad], overview: familyOverview([me, dad], 2026), when: { year: 2027, word: '明年' }, watch: [] };
  assert.equal(familyMaster({ ...o, untimed: ['爸爸'] }).basis.gap, '爸爸沒填出生時間：八字只看年、月、日，補上更準。');
  assert.equal(familyMaster(o).basis.gap, '');
});

test('運勢的今天：放在老師說的最後一行小字；朗讀不唸（不是老師的話）；有填的不寫', () => {
  const run = (h, noHour) => {
    const bazi = chart(h);
    const factors = dayFactors({ date: TODAY, bazi });
    const master = dailyMaster({ ...verdictOfDay(TODAY, { bazi, natal: sky(h) }), factors }, { today: TODAY, birth: born(h).date });
    return todayStory({ factors, master, noHour });
  };
  const s = run(null, true);
  assert.equal(s.gap, G.GAP_DAY);
  assert.ok(!storyText(s).includes('出生時間'));
  assert.equal(run(6, false).gap, '');
  // 真的少看了：沒填時間的人，占星那一家沒有一條是對出生時的月亮、上升、天頂；有填的人有
  const points = (h) => new Set(Array.from({ length: 40 }, (_, i) => verdictOfDay({ y: 2027, m: 1 + (i % 12), d: 1 + (i % 28) }, { bazi: chart(h), natal: sky(h) }).sides.find((x) => x.system === '占星').items.map((x) => x.point)).flat());
  const [without, withHour] = [points(null), points(6)];
  assert.ok(without.size > 0);
  for (const p of ['Moon', 'ASC', 'MC']) assert.deepEqual([without.has(p), withHour.has(p)], [false, true], p);
});

test('運勢的這個月、今年：沒填出生時間或性別就排不出紫微，寫明只看八字、把握最高到「普通」；都有填不寫', () => {
  const run = (h, ziwei, o) => [monthCells({ bazi: chart(h), ziwei, today: TODAY })[0], yearCells({ bazi: chart(h), ziwei, today: TODAY })[0]]
    .map((c, i) => ({ c, s: spanStory({ type: i ? 'year' : 'month', verdict: c.verdict, bazi: c, ...o }) }));
  for (const { c, s } of run(null, null, { gender: '男', noHour: true })) {
    assert.equal(s.gap, '沒填出生時間：排不出紫微，只看八字的年、月、日，把握最高到「普通」。');
    // 真的只剩八字一家，把握不會寫「高」
    assert.deepEqual(c.verdict.sides.filter((x) => x.role === 'main').map((x) => x.system), ['八字']);
    assert.notEqual(c.verdict.sure, 'high');
  }
  for (const { s } of run(6, null, { gender: '' })) assert.equal(s.gap, '沒填性別：排不出紫微，只看八字，把握最高到「普通」。');
  for (const { s } of run(6, null, { gender: '男' })) assert.equal(s.gap, '');
  assert.equal(G.gapSpan({}), '');
});

test('解惑：卦和出生時間無關，只講「你的命盤」那一段少看了什麼；沒填生日的人沒有那一段，不寫', () => {
  const when = { ...TODAY, h: 10, mi: 0 };
  const cast = castByTime(when);
  const topic = TOPICS.find((t) => t.id === 'decide');
  const run = (extra) => jiehuoStory({
    topic, cast, v: cast.verdict, verdict: overall(cast.verdict), ly: analyzeLiuyao(cast, { when, topic: 'decide', gender: '男' }),
    timing: timingOf(cast, when), params: { when }, extra,
  }, interpret(cast.lines, [cast.moving]));
  const extra = (o) => ({ who: '你', days: [], thisYear: { headline: '守成年', tone: 'mid', doList: [], watchList: [] }, area: null, ys: null, ...o });
  assert.equal(run(extra({ noHour: true })).gap, '沒填出生時間：「你的命盤」少看紫微，八字只看年、月、日。');
  assert.equal(run(extra({ noHour: true, who: '爸爸' })).gap, '沒填出生時間：「爸爸的命盤」少看紫微，八字只看年、月、日。');
  assert.equal(run(extra({ noHour: false })).gap, '');
  assert.equal(run(null).gap, '');
});

test('交叉分析：照各系統自己記的缺口寫；補得到的才寫，方法本身沒有的（生命靈數沒有逐月）不寫', () => {
  const gapOf = (h, gender, type = 'day') => G.gapCross(analyzePeriod({ type, date: TODAY, birth: born(h).date, gender, hasTime: h !== null, bazi: chart(h), natal: sky(h), tz: TZ }).systems);
  assert.equal(gapOf(null, '男'), '沒填出生時間：少看紫微、占星的月亮，補上更準。');
  assert.equal(gapOf(6, ''), '沒填性別：少看紫微，補上更準。');
});
