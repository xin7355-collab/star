// 運勢「這個月」「今年」的「老師說」（js/core/span-story.js）：把八字和紫微的一段時間合成一段白話。離線可跑。
// 檔名沿用：以前測時運的「老師說這段期間」（只看太陽星座的分數，今年有 88% 的日子四個面向差不多也硬挑一個最強、一個最弱）。
// 2026-12-22 使用者：「今日、時運是不是有點雷同，是否可以合併」「我需要的是準確」：改成照八字、紫微講，沒有訊號寫「沒有明顯的好壞」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spanStory } from '../js/core/span-story.js';
import { monthCells, yearCells, daysLeft, monthsLeft } from '../js/core/span-cells.js';
import { analyzePeriod, ziweiDay } from '../js/core/cross-analysis.js';
import { buildZiwei, flowYearRange } from '../js/core/ziwei.js';
import { worstOf, bestOf, isGood, isBad } from '../js/core/levels.js';
import { isoDate } from '../js/core/date.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { termsIn } from '../js/core/glossary.js';
import { PEOPLE, chartsOf, crowd, TZ } from './helpers/people.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const CHARTS = Object.fromEntries(['王小明', '林小美'].map((k) => [k, { ...chartsOf(PEOPLE[k], TODAY), gender: PEOPLE[k].gender }]));

/** 和運勢頁一樣組資料（js/views/span-panel.js）：第 i 格；看後面的月份寫「2 月」、後面的年份寫「這一年」 */
function storyOf(p, type, i = 0, today = TODAY, o = {}) {
  const c = (type === 'month' ? monthCells : yearCells)({ ...p, today })[i];
  const list = type === 'month' ? daysLeft(c, { ...p, today }) : monthsLeft(c, { ...p, today });
  const when = i ? (type === 'month' ? `${c.start.m} 月` : '這一年') : undefined;
  return { c, list, story: spanStory({ type, verdict: c.verdict, bazi: c, life: c.life || 'work', gender: p.gender, when, list, ...o }) };
}
const by = (s) => Object.fromEntries(s.paras.map((p) => [p.k, p]));

test('一段話講完這個月：總結＋工作、財運、感情與人際、要小心、時機（2026-12-22 小明的大雪月）', () => {
  const { c, story } = storyOf(CHARTS.王小明, 'month');
  assert.deepEqual([c.ganzhi, c.shishen, c.level, c.verdict.flat], ['庚子', '偏印', '平', 'split']);
  assert.equal(story.lead, '這個月好壞都有：順的事照做，沒把握的先緩。');
  assert.deepEqual(story.paras.map((p) => [p.k, p.tone]), [['工作', 'bad'], ['財運', 'info'], ['感情與人際', 'good'], ['要小心', 'bad'], ['時機', 'info']]);
  const p = by(story);
  // 庚（偏印）對他是壓力：不講「靈感多」
  assert.equal(p.工作.text, '想得多、做得慢。一次只學一樣，先動手做一小步。');
  // 紫微一祿一忌都碰到財帛：好壞兩邊都講，做法照要小心的那一條
  assert.equal(p.財運.text, '進帳順，但錢要守。不借錢、不作保；大筆支出先等一週再決定。');
  assert.equal(p.要小心.text, '家裡、長輩的事有變動。多聯絡家人，搬家、裝修先評估好再動。');
  assert.equal(p.時機.text, '12/26（六）、12/29（二）最順，重要的事排這幾天；12/28（一）、1/4（一）要守，不做重大決定。');
});

test('一段話講完今年：犯太歲先講、再講最要注意的兩件事；沒有訊號的面向合成一行；看別的年份寫「這一年」', () => {
  const now = by(storyOf(CHARTS.王小明, 'year').story);
  assert.equal(storyOf(CHARTS.王小明, 'year').story.lead, '今年要守一點：手上的事先顧好，大決定多想一步。');
  assert.equal(now.財運.text, '機會從人脈來，有意外之財；進帳順。談加薪、整理理財計畫，以固定的收入為主。');
  assert.equal(now.其他.text, '工作沒有明顯的好壞，照平常過。');
  assert.match(now.要小心.text, /^今年值太歲、刑太歲，最要注意意外與出門安全、身體健康。開車、騎車放慢/);
  // 今年只剩大雪、小寒兩個月，兩個都平：沒有「最順」「要守」可講就不硬挑
  assert.equal(now.時機, undefined);
  const { c, story } = storyOf(CHARTS.王小明, 'year', 1);
  assert.deepEqual([c.year, c.level], [2027, '偏順']);
  assert.equal(story.lead, '這一年偏順，照計畫走：大事穩穩推，不貪快。');
  assert.equal(by(story).時機.text, '國曆 2/4–3/5、5/6–6/5 最順，想做的事排這段時間；8/8–9/7、9/8–10/7 要守，大決定避開。');
  // 看家人、看別的月份：稱呼和月份都換，數字前空一格
  assert.match(storyOf(CHARTS.林小美, 'month', 2, TODAY, { name: '林小美' }).story.lead, /^林小美 2 月/);
  assert.match(storyOf(CHARTS.林小美, 'year', 0, TODAY, { name: '林小美' }).story.lead, /^林小美今年/);
});

test('時機：從今天以後挑；真的是剩下的日子裡最順、最要守的那兩個；只剩今天也講得通', () => {
  for (const [who, p] of Object.entries(CHARTS)) {
    for (const today of [{ y: 2026, m: 12, d: 8 }, TODAY, { y: 2027, m: 1, d: 3 }]) {
      for (const type of ['month', 'year']) {
        const { list, story } = storyOf(p, type, 0, today);
        const text = by(story).時機?.text || '';
        const name = type === 'month' ? (x) => `${x.date.m}/${x.date.d}（` : (x) => `${x.start.m}/${x.start.d}–`;
        const [good, bad] = [text.split('；').find((t) => t.includes('最順')) || '', text.split('；').find((t) => t.includes('要守')) || ''];
        const at = `${who} ${type} ${isoDate(today)}：${text}`;
        for (const x of bestOf(list, 2)) assert.ok(good.includes(name(x)), at);
        for (const x of worstOf(list, 2)) assert.ok(bad.includes(name(x)), at);
        assert.equal(!!good, list.some((x) => isGood(x.level)), at);
        assert.equal(!!bad, list.some((x) => isBad(x.level)), at);
      }
    }
  }
  assert.equal(by(storyOf(CHARTS.王小明, 'month', 0, { y: 2027, m: 1, d: 4 }).story).時機.text, '1/4（一）要守，不做重大決定。');
});

test('十神照干支是助力還是壓力換講法；喜忌不明顯才看十神本身的性質；配偶星走到時感情也講（男看財星、女看官殺）', () => {
  const verdict = { level: '平', flat: 'calm', sides: [] };
  const run = (shishen, tone, o = {}) => by(spanStory({ type: 'month', verdict, bazi: { shishen, tone, warnings: [] }, gender: '男', ...o }));
  const T = { 助力: { gan: '喜', zhi: '喜' }, 壓力: { gan: '忌', zhi: '忌' }, 一喜一忌: { gan: '喜', zhi: '忌' } };
  assert.equal(run('正官', T.助力).工作.text, '升遷、考試、正式職位有機會。照規矩走、主動報名，成果整理好給主管看。');
  assert.equal(run('正官', T.壓力).工作.text, '責任變多，升遷不一定跟著來。規矩照走，別為了面子勉強自己。');
  assert.deepEqual([run('偏印', T.一喜一忌).工作.text, run('偏印', T.一喜一忌).工作.tone], ['靈感多，收入慢一步才跟上。先學會再換跑道。', 'info']);
  // 財星對男命、官殺對女命是配偶星：同一段時間感情那一段跟著講，不然和交叉分析對不起來
  assert.equal(run('正財', T.助力).感情與人際.text, '感情的事有進展。單身多認識人，有伴的把以後的打算談清楚。');
  assert.equal(run('正財', T.助力, { gender: '女' }).感情與人際, undefined);
  assert.equal(run('七殺', T.壓力, { gender: '女' }).感情與人際.text, '感情有考驗。有話當面講，不冷戰、不翻舊帳。');
  assert.equal(run('七殺', T.壓力).感情與人際, undefined);
});

test('沖合到日柱、這個月沖生肖：有計分的才講；一年的沖生肖就是沖太歲，不重複講', () => {
  const verdict = { level: '平', flat: 'mixed', sides: [] };
  const w = (pillar, type, score) => ({ pillar, trigger: { type }, score });
  const run = (warnings, type = 'month') => by(spanStory({ type, verdict, bazi: { shishen: '比肩', tone: null, warnings }, gender: '男' }));
  assert.equal(run([w('日柱', '六沖', -1)]).感情與人際.text, '防和另一半、家人起摩擦。有事先冷靜再談，重要的話當面講清楚。');
  assert.equal(run([w('日柱', '六合', 0.5)]).感情與人際.text, '人緣好，談事、合作都順。想約的人、想談的合作排進來。');
  assert.equal(run([w('生肖', '六沖', -0.5)]).要小心.text, '家裡、長輩的事有變動。多聯絡家人，搬家、裝修先評估好再動。');
  // 只提醒、不計分的（和別的提醒是同一件事）不講
  assert.deepEqual([run([w('日柱', '六沖', 0)]).感情與人際, run([w('生肖', '六沖', 0)]).要小心], [undefined, undefined]);
  assert.ok(!(run([w('生肖', '六沖', -0.5)], 'year').要小心?.text || '').includes('家裡、長輩的事有變動'));
});

test('每個面向和「交叉分析」同一家的方向不相反（36 位虛構人物的這個月、今年）；整體第一句和等級講同一件事', () => {
  const TOPIC = { 工作: 'career', 辦事: 'career', 學業: 'career', 財運: 'money', 感情與人際: 'love', 人緣: 'love' };
  const HEAD = { 順: /(今年|這個月)順[，：]/, 偏順: /(今年|這個月)偏順/, 平: /(今年|這個月)(沒有明顯的好壞|好壞都有)：/, 偏守: /(今年|這個月)要守一點：/, 守: /(今年|這個月)宜守不宜攻：/ };
  let n = 0;
  for (let k = 0; k < 72; k += 2) {
    const p = crowd(k);
    const c = { ...chartsOf(p, TODAY), gender: p.gender };
    for (const type of ['month', 'year']) {
      const on = ziweiDay(type, TODAY);
      const chart = buildZiwei(c.input, { gender: p.gender, at: on, flows: { from: on, to: on } });
      const r = analyzePeriod({ type, date: TODAY, birth: p.date, gender: p.gender, hasTime: true, bazi: c.bazi, ziwei: { chart, yearRange: flowYearRange(on) }, natal: c.natal, tz: TZ });
      const { c: cell, story } = storyOf(c, type, 0, TODAY, { life: r.life });
      assert.match(story.lead, HEAD[cell.level], `${p.who} ${cell.level}`);
      for (const q of story.paras.filter((x) => TOPIC[x.k] && x.tone !== 'info')) {
        for (const id of ['bazi', 'ziwei']) {
          const v = r.systems.find((x) => x.id === id).views.find((x) => x.topic === TOPIC[q.k]);
          if (!v) continue;
          assert.notEqual(v.direction, q.tone === 'good' ? 'bad' : 'good', `${p.who} ${type} ${q.k}：老師說「${q.text}」，交叉分析 ${id} 說「${v.finding}」`);
          n += 1;
        }
      }
    }
  }
  assert.ok(n > 100, `比了 ${n} 組`);
});

/** 犯太歲是這一年的第一句話，照講；主卡的「名詞白話」就是給它用的 */
const TAISUI = ['太歲', '值太歲', '沖太歲', '刑太歲', '害太歲', '破太歲', '犯太歲'];
test('36 位虛構人物 × 7 個月、7 年：沒有術語、猜測語、壞掉的字；同一個面向不重複列；每段和總長不超過上限', () => {
  let n = 0;
  for (let k = 1; k < 72; k += 2) {
    const p = crowd(k);
    const c = { ...chartsOf(p, TODAY), gender: p.gender };
    for (const type of ['month', 'year']) {
      for (let i = 0; i < 7; i += 1) {
        const { story } = storyOf(c, type, i, TODAY, { name: k % 4 === 1 ? '你' : '媽媽' });
        const where = `${p.who} ${type} 第 ${i} 格`;
        const all = [story.lead, ...story.paras.map((x) => x.text)];
        for (const t of all) {
          assert.deepEqual([...jargonIn(t), ...voiceProblems(t), ...termsIn(t).map((x) => x.term).filter((x) => !TAISUI.includes(x))], [], `${where}：${t}`);
          assert.ok(!/undefined|null|NaN|\[object|。。|；。|：。|，，|（）/.test(t), `${where}：${t}`);
          // 看後面的月份、年份：不能寫成現在
          if (i) assert.doesNotMatch(t, type === 'month' ? /這個月/ : /今年/, `${where}：${t}`);
        }
        const names = story.paras.map((x) => x.k);
        assert.equal(new Set(names).size, names.length, `${where} ${names}`);
        for (const x of story.paras) assert.ok(x.text.length <= 160, `${where} ${x.k} ${x.text.length} 字`);
        assert.ok(all.join('').length <= 420, `${where} 共 ${all.join('').length} 字`);
        n += 1;
      }
    }
  }
  assert.equal(n, 36 * 14);
});
