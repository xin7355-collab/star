// 血型只算半家（第二十八輪）：個性區、人生專題、工作頁的「兩個系統一致」不能靠血型湊。
// 2026-12-18 用虛構的人重現：王小明（1990/8/15 06:20 男 O 型）個性區寫「好幾個系統都說你…「有主見、能帶頭」（每一項至少
// 兩個系統一致）」，其實只有占星和血型這樣說；舅公（1950/5/19 09:00 男 O 型）工作頁天賦第一名「管理決策型」是八字七殺格
// 加血型 O；小安（2011/9/9 08:00 女 AB 型）考試專題寫「占星、血型同斷」。綜合解讀（血型 0.5）和我需要的人早就只把血型算半家，
// 這三處沒跟上。掃 240 位虛構的人：個性區 83 位、工作頁天賦 118 位靠血型湊成兩個系統。
// 連帶：愛的方式只有一家說到時寫「占星同斷」讀不通（改完從 18 位變 34 位），改寫「照金星看」。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildCareer, NATURES } from '../js/core/career.js';
import { buildReading } from '../js/core/reading.js';
import { computeMaya } from '../js/core/maya.js';
import { lifePath } from '../js/core/numerology.js';
import { careerPlan, careerMaster } from '../js/core/jobs.js';
import { workFitReport, workStyle } from '../js/core/work-fit.js';
import { topicContext, buildTopic } from '../js/core/topics.js';
import { lifeAt } from '../js/core/age.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const table = yearMutagenTable();
const mk = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });

function person(I, gender, bloodType) {
  const z = buildZiwei(I, { gender, at: TODAY });
  const bazi = buildBazi(I, { gender, today: TODAY });
  const natal = buildNatal(I);
  const reading = buildReading({ natal, bazi, ziwei: z, birth: I.date, maya: computeMaya(I.date), today: TODAY, gender, bloodType });
  const lp = lifePath(I.date);
  const young = lifeAt(I.date.y, TODAY.y) === 'young';
  const career = buildCareer({ natal, bazi, ziwei: z, birth: I.date, bloodType, today: TODAY, lifePathNumber: lp.number ?? lp, young });
  const C = topicContext({ bazi, ziwei: z, natal, reading, gender, today: TODAY, table, lifePath: reading.lifePathNumber });
  return { reading, career, C, young };
}
const pers = (p) => p.reading.areas.find((a) => a.id === 'personality').summary;
const trait = (p, tag) => p.reading.ranked.find((t) => t.tag === tag);
const nature = (p, key) => p.career.ranked.find((n) => n.key === key);
const topicTexts = (m) => (m ? [m.badge, m.verdict, ...m.points.flatMap((x) => [x.claim, x.because, x.so])].filter(Boolean) : []);
const N = (key, count, sources, blood = null) => ({ key, ...NATURES[key], count, weight: count + (blood ? 0.5 : 0), bases: sources.length, sources, blood });

test('王小明（O 型）：有主見只有占星和血型說，不寫進「至少兩個系統一致」；愛的方式不再多一個血型湊的「個性」', () => {
  const p = person(mk(1990, 8, 15, 6, 20), '男', 'O');
  assert.equal(pers(p), '好幾個系統都說你「愛思考、會分析」「會照顧人、重家庭」（每一項至少兩個系統一致），這是你最明顯、最值得參考的特質。');
  const lead = trait(p, 'lead');
  assert.deepEqual([lead.count, lead.weight, lead.systems, lead.blood], [1, 1.5, ['占星'], true]);
  // 血型也投的排在只有一個系統的前面，但不進共識
  assert.deepEqual(p.reading.ranked.slice(0, 3).map((t) => t.tag), ['analytic', 'caring', 'lead']);
  const love = buildTopic('love', p.C, { name: '王小明' }).points.find((x) => x.inVerdict);
  assert.match(love.because, /占星、紫微同斷：王小明習慣主導/);
  assert.doesNotMatch(love.because, /個性同斷/);
});

test('舅公（O 型）：管理決策型是八字七殺格加血型，1 個系統＋血型，不再是天賦第一名', () => {
  const p = person(mk(1950, 5, 19, 9), '男', 'O');
  const manage = nature(p, 'manage');
  assert.deepEqual({ count: manage.count, weight: manage.weight, bases: manage.bases, sources: manage.sources, blood: manage.blood },
    { count: 1, weight: 1.5, bases: 1, sources: ['八字：七殺格'], blood: '血型 O 型（流行文化）' });
  // 穩定制度型排前面：官祿宮天府、財帛宮天相和占星太陽都指向它（V2 B6 起紫微看三方四正；理財經營型是天府和占星太陽）
  assert.deepEqual(p.career.natures.map((n) => n.key), ['stable', 'finance', 'create']);
  const m = workFitReport({ career: p.career, pool: [], name: '舅公' });
  assert.equal(m.verdict, '舅公天賦屬穩定制度型＋理財經營型：穩定、細心、值得信任，也對數字敏感、懂得配置資源。');
  assert.deepEqual(lintMaster(m), []);
});

test('阿傑（B 型）：創意表達型是兩個系統，血型放在後面講「血型也這樣說」，不和命理的依據並列', () => {
  const p = person(mk(1988, 3, 3, 8), '男', 'B');
  const create = nature(p, 'create');
  assert.deepEqual([create.count, create.weight, create.sources, create.blood], [2, 2.5, ['紫微：官祿宮借對宮太陰', '占星：太陽雙魚座'], '血型 B 型（流行文化）']);
  const m = workFitReport({ career: p.career, pool: [], name: '阿傑' });
  assert.equal(m.points[0].because.split('。')[0], '紫微：官祿宮借對宮太陰、占星：太陽雙魚座，都指向這一型，血型也這樣說');
  // 換工作的老師卡（careerMaster）同一句
  const plan = careerPlan({ current: 'accountant', tenure: '5-10', targets: ['ai_eng'], ranked: p.career.ranked, ys: null, years: [], age: 38 });
  assert.equal(careerMaster(plan, [create]).points[0].because.split('。')[0], '紫微：官祿宮借對宮太陰、占星：太陽雙魚座都指向這一型，血型也這樣說');
  assert.deepEqual(lintMaster(m), []);
});

test('小安（AB 型）考試不寫「占星、血型同斷」；姑姑（AB 型）愛的方式只有金星說到，寫「照金星看」不寫「占星同斷」', () => {
  const an = person(mk(2011, 9, 9, 8), '女', 'AB');
  const study = topicTexts(buildTopic('study', an.C, { name: '小安' }));
  assert.ok(study.includes('占星、紫微同斷小安「人緣好、善交際」：讀書方法順著個性走，最省力也最持久。'), study.join('\n'));
  assert.ok(!study.some((t) => /血型同斷|血型、/.test(t)), study.join('\n'));
  const aunt = person(mk(1962, 10, 12, 5), '女', 'AB');
  const love = buildTopic('love', aunt.C, { name: '姑姑' });
  assert.equal(love.points.find((x) => x.inVerdict).because, '金星（代表愛情和品味的行星）在天蠍座：感情專一深刻，信任一旦建立就很牢固。照金星看，姑姑感受細膩、需要安全感與被理解。');
  assert.deepEqual(lintMaster(love), []);
});

test('工作頁只有血型撐著的寫法：命理只有一個依據、只有血型、和第一名依據一樣但只有一邊有血型', () => {
  const blood = '血型 A 型（流行文化）';
  const points = [{ system: '八字', text: '適合專業技術的工作。' }];
  const thin = { ranked: [N('expert', 1, ['八字：偏印格'], blood), N('stable', 0, [], blood)], natures: [], industries: null, points };
  const m = workFitReport({ career: thin, pool: [] });
  // 「只有這一個依據…血型也這樣說」前後矛盾：寫「命理只有這一個依據」
  assert.equal(m.points[0].because.split('。')[0], '八字：偏印格，命理只有這一個依據指向這一型，血型也這樣說');
  assert.equal(m.points[1].because.split('。')[0], '只有血型這樣說（流行文化，只當參考）');
  assert.deepEqual(lintMaster(m), []);
  // 命理依據一樣、但第二名多了血型：不說「和第一名一樣，是同一批依據指向的」
  const both = ['紫微：官祿宮天府', '占星：太陽金牛座'];
  const same = { ranked: [N('finance', 2, both), N('stable', 2, both, blood)], natures: [], industries: null, points };
  const s = workFitReport({ career: same, pool: [] });
  assert.equal(s.points[1].because.split('。')[0], '紫微：官祿宮天府、占星：太陽金牛座，都指向這一型，血型也這樣說');
  const twin = { ranked: [N('finance', 2, both, blood), N('stable', 2, both, blood)], natures: [], industries: null, points };
  assert.equal(workFitReport({ career: twin, pool: [] }).points[1].because.split('。')[0], '和第一名一樣，是同一批依據指向的');
});

test('工作方式（跟人或專心、變化或穩定、帶頭或專精）：血型那一票只算半個權重', () => {
  // 業務開拓型 [1,1,0] 一個系統＋血型（權重 1.5）、研究分析型 [-1,0,-1] 一個系統（權重 1）：跟人＝(1.5−1)÷2.5＝0.2；
  // 血型算一整個時是 (2−1)÷3＝0.33，血型不算時是 0
  const { v } = workStyle([N('sales', 1, ['占星：天頂雙子座'], '血型 O 型（流行文化）'), N('research', 1, ['八字：偏印格'])]);
  assert.deepEqual(v, [0.2, 0.6, -0.4]);
  // 自己組的資料沒有 weight 時照系統數
  assert.deepEqual(workStyle([{ key: 'sales', count: 1 }, { key: 'research', count: 1 }]).v, [0, 0.5, -0.5]);
});

test('隨機 60 位虛構的人（長輩、大人、孩子，血型隨機）：兩個系統一致不靠血型；血型不和命理並列「同斷」', () => {
  let seed = 20261219;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const groups = { old: [1936, 1966], work: [1970, 2000], young: [2010, 2020] };
  let boosted = 0;
  for (const [g, [a, b]] of Object.entries(groups)) {
    for (let i = 0; i < 20; i++) {
      const y = a + Math.floor(rnd() * (b - a + 1));
      const [m, d, h, gender, bt] = [1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28), Math.floor(rnd() * 24), rnd() < 0.5 ? '男' : '女', ['A', 'B', 'O', 'AB'][Math.floor(rnd() * 4)]];
      const p = person(mk(y, m, d, h), gender, bt);
      const who = `${g} ${y}/${m}/${d} ${h}時 ${bt}`;
      // 個性：系統數不算血型、血型另記；主要看的系統有說的排前面（V2 6G），再照 weight 排
      const R = p.reading.ranked;
      for (const t of R) {
        const said = p.reading.said.filter((x) => x.tags.includes(t.tag));
        assert.ok(!t.systems.includes('血型'), `${who} ${t.label}`);
        assert.equal(t.count, t.systems.length, `${who} ${t.label}`);
        assert.equal(t.blood, said.some((x) => x.system === '血型'), `${who} ${t.label}`);
        assert.equal(t.weight, t.count + (t.blood ? 0.5 : 0), `${who} ${t.label}`);
        if (t.blood && t.count === 1) boosted++;
      }
      const main = (t) => t.systems.some((s) => ['八字', '紫微', '占星'].includes(s));
      for (let k = 1; k < R.length; k++) {
        const [a1, b1] = [R[k - 1], R[k]];
        assert.ok(main(a1) === main(b1) ? a1.weight >= b1.weight : main(a1), `${who}：排序 ${a1.label}、${b1.label}`);
      }
      const summary = pers(p);
      if (summary.startsWith('好幾個系統都說你')) {
        for (const [, label] of summary.matchAll(/「([^」]+)」/g)) {
          assert.ok(R.some((t) => t.label === label && t.count >= 2), `${who}：「${label}」不到兩個系統：${summary}`);
        }
      }
      // 工作頁：依據不含血型；當成天賦的每一型至少兩個系統
      for (const n of p.career.ranked) assert.ok(!n.sources.some((s) => s.startsWith('血型')), `${who} ${n.label}`);
      if (p.career.consensus) for (const n of p.career.natures) assert.ok(n.count >= 2, `${who} ${n.label}`);
      const fit = workFitReport({ career: p.career, pool: [], name: '他', young: p.young });
      for (const x of fit.points) assert.ok(!/血型[^。]*都指向這一型/.test(x.because || ''), `${who}：${x.because}`);
      // 人生專題：血型不和命理並列「同斷」；只有一家說到不寫「同斷」
      for (const id of ['love', 'study', 'money']) {
        for (const t of topicTexts(buildTopic(id, p.C, { name: '他' }))) {
          assert.ok(!/血型同斷|血型、[^。]*同斷/.test(t), `${who} ${id}：${t}`);
          const one = t.match(/(?:^|。)([^。：，、]+)同斷：/);
          assert.ok(!one, `${who} ${id}：只有一家卻寫同斷：${t}`);
        }
      }
    }
  }
  // 抽到的人裡要真的有「一個系統＋血型」的特質，才驗得到
  assert.ok(boosted >= 20, `一個系統＋血型的特質只有 ${boosted} 個`);
});
