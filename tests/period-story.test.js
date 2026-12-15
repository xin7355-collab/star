// 時運「老師說」（js/core/period-story.js）：把這段期間的運勢合成一段白話。離線可跑。
// 2026-12-13 使用者：「時運真的太複雜了」「平時我要的是老師說的結果」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodStory, scopeNote } from '../js/core/period-story.js';
import { computeFortune, PERIODS } from '../js/core/fortune.js';
import { periodMaster } from '../js/core/master-texts.js';
import { buildNatal } from '../js/core/natal.js';
import { natalTransits, transitPlan } from '../js/core/natal-transits.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';

const TZ = 'Asia/Taipei';
// 虛構的人（和其他測試同一組範例）：王小明 1990-08-15 06:20 台北，獅子座
const MING = buildNatal({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, knowTime: true, lat: 25.04, lon: 121.5, tz: TZ });
const LEO = 4;

/** 和時運頁一樣組資料（js/views/fortune.js）：看自己的星座才放個人行運 */
function storyOf(sign, period, today, { name = '你', natal = MING } = {}) {
  const f = computeFortune(sign, period, today, TZ);
  const label = PERIODS.find((p) => p.id === period).label;
  const master = periodMaster(f, { label, name });
  const aspects = natal ? natalTransits(natal, transitPlan(period, today), { tz: TZ }).aspects : null;
  return { f, master, story: periodStory({ fortune: f, master, aspects, name }) };
}
const by = (s) => Object.fromEntries(s.paras.map((p) => [p.k, p]));

test('一段話講完這段期間：總結＋順的地方、要小心、對你個人（2026-12-13 今日，獅子座）', () => {
  const { story, master } = storyOf(LEO, 'today', { y: 2026, m: 12, d: 13 });
  assert.equal(story.lead, master.verdict);
  assert.deepEqual(story.paras.map((p) => p.k), ['順的地方', '要小心', '對你個人']);
  const p = by(story);
  assert.equal(p.順的地方.text, '今日事業運、財運都旺。提案、爭取升遷、談合作，就趁現在。');
  assert.equal(p.要小心.text, '今日感情運偏弱。少用訊息吵架，重要的話見面說。');
  assert.equal(p.要小心.tone, 'bad');
  // 同一方面一好一壞合成一句：「情緒、家庭和安全感方面」只寫一次
  assert.equal(p.對你個人.text, '情緒、家庭和安全感方面：適合按部就班打基礎，努力會被看見，但容易誤會、說錯話，重要的事寫下來再確認。');
});

test('時機：本月講今天以後最順、宜守的那一天；今年講剩下的月份，12 月只剩一個月就不講', () => {
  const month = by(storyOf(LEO, 'month', { y: 2026, m: 12, d: 13 }).story);
  assert.equal(month.時機.text, '12/18（五）最順，重要的事排這天；12/28（一）宜守，不做重大決定。');
  // 週日看本週：只剩今天，沒得比
  assert.equal(by(storyOf(LEO, 'week', { y: 2026, m: 12, d: 13 }).story).時機, undefined);
  assert.equal(by(storyOf(LEO, 'year', { y: 2026, m: 12, d: 13 }).story).時機, undefined);
  // 3 月看今年：照老師卡那一點（「X 月最順，Y 月宜守」＋大事排哪個月），月份都在 3 月以後
  const { story, master } = storyOf(LEO, 'year', { y: 2026, m: 3, d: 1 });
  const point = master.points.find((x) => /月最順/.test(x.claim));
  assert.equal(by(story).時機.text, `${point.claim}。${point.so}`);
  for (const m of point.claim.match(/\d+/g)) assert.ok(Number(m) >= 3, point.claim);
  // 「X 月最順」不混進「順的地方」
  assert.ok(!/月最順/.test(by(story).順的地方 ? by(story).順的地方.text : ''));
});

test('看別的星座不放個人行運；看家人寫「對媽媽個人」', () => {
  const other = storyOf(9, 'today', { y: 2026, m: 12, d: 13 }, { natal: null }).story;
  assert.ok(!other.paras.some((p) => /個人$/.test(p.k)));
  const mom = storyOf(LEO, 'week', { y: 2026, m: 12, d: 13 }, { name: '媽媽' }).story;
  assert.ok(mom.lead.startsWith('媽媽'), mom.lead);
  assert.ok(mom.paras.some((p) => p.k === '對媽媽個人'));
});

test('兩個面向合成一句，期間只講一次：「本週感情運、健康運都偏弱」；句型不同的照原樣接', () => {
  // 四運只給分數的範例：感情 30、健康 35 都低於 45（偏弱），沒有旺的面向
  const f = { period: 'week', scores: { overall: 40, love: 30, career: 55, money: 60, health: 35 }, highlights: [], notes: [] };
  const master = periodMaster(f, { label: '本週' });
  assert.deepEqual(master.points.map((x) => x.claim), ['本週感情運偏弱', '本週健康運偏弱']);
  const p = by(periodStory({ fortune: f, master }));
  assert.equal(p.要小心.text, '本週感情運、健康運都偏弱。少用訊息吵架，重要的話見面說。');
  assert.equal(p.順的地方, undefined);
  // 同一期間、一旺一相對旺（periodMaster 不會這樣出，防日後改規則）：期間只講一次
  const mixed = { points: [{ tone: 'good', claim: '本月事業運旺', so: '' }, { tone: 'good', claim: '本月財運相對旺', so: '' }] };
  assert.equal(by(periodStory({ fortune: {}, master: mixed })).順的地方.text, '本月事業運旺，財運相對旺。');
  // 不是「期間＋哪一運」的句子不硬合
  const other = { points: [{ tone: 'good', claim: '貴人到，宜請教', so: '' }, { tone: 'good', claim: '今日財運旺', so: '' }] };
  assert.equal(by(periodStory({ fortune: {}, master: other })).順的地方.text, '貴人到，宜請教；今日財運旺。');
});

test('沒有行運、只有要小心的行運：段落照樣成立', () => {
  const f = computeFortune(LEO, 'today', { y: 2026, m: 12, d: 13 }, TZ);
  const master = periodMaster(f, { label: '今日' });
  assert.ok(!periodStory({ fortune: f, master, aspects: [] }).paras.some((p) => p.k === '對你個人'));
  const care = periodStory({ fortune: f, master, aspects: [{ tone: 'care', text: '行動、衝勁和競爭方面：容易衝突、受傷、上火，放慢一點、別逞強。' }] });
  const p = by(care).對你個人;
  assert.equal(p.text, '要小心行動、衝勁和競爭方面：容易衝突、受傷、上火，放慢一點、別逞強。');
  assert.equal(p.tone, 'bad');
  // 行星回歸那種沒有「方面」的固定句子：不硬合，分開寫
  const ret = periodStory({ fortune: f, master, aspects: [
    { tone: 'good', text: '木星回歸（約每 12 年一次）：新的成長循環開始，適合規劃接下來幾年的方向。' },
    { tone: 'care', text: '自我、目標和活力方面：容易和人意見不合、硬碰硬，先退一步。' },
  ] });
  assert.equal(by(ret).對你個人.text, '木星回歸（約每 12 年一次）：新的成長循環開始，適合規劃接下來幾年的方向；要小心自我、目標和活力方面：容易和人意見不合、硬碰硬，先退一步。');
});

test('12 星座 × 5 種期間 × 兩個日子：看得到的字沒有術語、猜測語、壞掉的字，每段和總長不超過上限', () => {
  for (const today of [{ y: 2026, m: 3, d: 4 }, { y: 2026, m: 12, d: 13 }]) {
    for (let sign = 0; sign < 12; sign += 1) {
      for (const p of PERIODS) {
        const { story } = storyOf(sign, p.id, today, { natal: sign === LEO ? MING : null });
        const where = `${sign} ${p.id} ${today.m}/${today.d}`;
        assert.ok(story.lead, where);
        const texts = [story.lead, ...story.paras.map((x) => x.text)];
        for (const t of texts) {
          assert.deepEqual(jargonIn(t), [], `${where}：${t}`);
          assert.deepEqual(voiceProblems(t), [], `${where}：${t}`);
          assert.ok(!/undefined|null|NaN|\[object/.test(t), `${where}：${t}`);
          // 不指向畫面上的圖（「（看走勢）」）：走勢圖收在推算過程裡，看今日時也只有一天
          assert.ok(!/（看[^）]*）/.test(t), `${where}：${t}`);
        }
        for (const x of story.paras) assert.ok(x.text.length <= 160, `${where} ${x.k} ${x.text.length} 字`);
        // 一段裡期間只講一次：不能像「今日事業運旺；今日財運旺」那樣拼
        for (const x of story.paras) assert.ok(x.text.split(p.label).length <= 2, `${where} ${x.k}：${x.text}`);
        assert.ok(texts.join('').length <= 420, `${where} 共 ${texts.join('').length} 字`);
      }
    }
  }
});

test('講的是誰：時運只看星座、同星座都一樣；看自己的今日才說以「今日」為準（2026-12-15）', () => {
  assert.equal(scopeNote({ sign: '獅子座', period: 'today', own: true }), '這是獅子座今天的大方向，同星座的人都一樣；你自己今天怎麼過以「今日」為準，那裡再加上你的八字、生命靈數和農民曆。');
  assert.match(scopeNote({ sign: '摩羯座', period: 'today', own: true, name: '媽媽' }), /媽媽自己今天怎麼過以「今日」為準，那裡再加上媽媽的八字/);
  for (const p of PERIODS) {
    const other = scopeNote({ sign: '牡羊座', period: p.id, own: false, name: '牡羊座' });
    const mine = scopeNote({ sign: '獅子座', period: p.id, own: true });
    assert.equal(other, '這是牡羊座的大方向，同星座的人都一樣。', '看別的星座：今日頁講的不是這個星座');
    if (p.id !== 'today') assert.equal(mine, '這是獅子座的大方向，同星座的人都一樣。', `${p.label}：今日頁沒有對應的說法`);
    for (const x of [other, mine]) {
      assert.deepEqual(voiceProblems(x), [], x);
      assert.deepEqual(jargonIn(x), [], x);
    }
  }
});
