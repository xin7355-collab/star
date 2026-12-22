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
import { computeFortune } from '../js/core/fortune.js';
import { dailyIndex } from '../js/core/daily.js';
import { personalDirections } from '../js/core/fengshui.js';
import { memberOf, pairOf, familyOverview } from '../js/core/family.js';
import { familyMaster } from '../js/core/family-master.js';
import { baziMaster, periodMaster } from '../js/core/master-texts.js';
import { todayStory, storyText } from '../js/core/today-story.js';
import { periodStory } from '../js/core/period-story.js';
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
const sky = (h) => buildNatal({ ...born(h), knowTime: h !== null });

test('每一句：白話、不猜、不用術語，一句講完、手機上一兩行', () => {
  const all = [
    G.GAP_BAZI, G.GAP_HOME, G.GAP_NAME, G.gapSky('你'), G.gapSky('王小明'), G.gapChart('你'), G.gapChart('王小明'),
    G.gapFamily(['你']), G.gapFamily(['你', '媽媽', '小寶']), G.gapFamily(['你', '媽媽', '小寶', '阿嬤']), G.gapPair(['林小美']), G.gapPair(['王小明', '林小美']),
    G.gapCross([{ gaps: [{ fix: '出生時間', what: '紫微' }] }, { gaps: [{ fix: '出生時間', what: '占星的月亮' }] }]),
  ];
  for (const t of all) {
    assert.deepEqual(voiceProblems(t), [], t);
    assert.deepEqual(jargonIn(t), [], t);
    assert.match(t, /沒填出生時間：[^。]+。$/, t);
    assert.ok([...t].length <= 36, `${[...t].length} 字：${t}`);
  }
  // 點名是誰沒填：四個人以上只列三個、寫人數；沒有人就不寫
  assert.equal(G.gapFamily(['你', '媽媽', '小寶', '阿嬤']), '你、媽媽、小寶等 4 個人沒填出生時間：八字只看年、月、日，補上更準。');
  assert.equal(G.gapFamily([]) + G.gapPair([]) + G.gapCross([{ gaps: [] }]), '');
});

test('老師卡：沒填時間才帶這一句，經過 basisText 原樣送到畫面；有填、或這張卡和出生時間無關就是空的', () => {
  const gapOf = (b) => basisText(b, { sect: 1, ziweiYear: 'normal' }).gap;
  for (const [make, want] of [[B.yearBasis, G.GAP_BAZI], [B.fengshuiBasis, G.GAP_HOME]]) {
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

test('今日：放在老師說的最後一行小字；朗讀不唸（不是老師的話）', () => {
  const bazi = chart(null);
  const daily = dailyIndex({ date: TODAY, bazi, signIndex: 4, birth: born(null).date });
  const s = todayStory({ daily, sign: '獅子座', today: TODAY, noHour: true });
  assert.equal(s.gap, G.GAP_BAZI);
  assert.ok(!storyText(s).includes('出生時間'));
  assert.equal(todayStory({ daily, sign: '獅子座', today: TODAY }).gap, '');
});

test('時運：有「對你個人」那一段才講少看了月亮和上升；有填時間、看別的星座（沒有那一段）都不講', () => {
  const run = (h, { own = true, name = '你' } = {}) => {
    const natal = sky(h);
    const f = computeFortune(4, 'today', TODAY, TZ);
    const aspects = own ? natalTransits(natal, transitPlan('today', TODAY), { tz: TZ }).aspects : null;
    return periodStory({ fortune: f, master: periodMaster(f, { label: '今日', name }), aspects, name, noHour: natal.mode !== 'timed' });
  };
  const s = run(null);
  assert.ok(s.paras.some((p) => p.k === '對你個人'), '這一天有行運可講');
  assert.equal(s.gap, '沒填出生時間：「對你個人」沒看月亮和上升。');
  assert.equal(run(null, { name: '爸爸' }).gap, '沒填出生時間：「對爸爸個人」沒看月亮和上升。');
  assert.equal(run(6).gap, '');
  assert.equal(run(null, { own: false }).gap, '');
  // 真的沒有看：沒填時間的人，行運裡沒有一條是對出生時的月亮（這天月亮換座時）、上升、天頂
  const points = new Set(natalTransits(sky(null), transitPlan('year', TODAY), { tz: TZ }).aspects.map((a) => a.title.replace(/^.*本命/, '')));
  assert.ok(points.size > 0);
  for (const p of points) assert.doesNotMatch(p, /月亮|上升|天頂/, p);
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
