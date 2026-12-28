// 孩子的貴人、考試、健康年份排到 18 歲以後（第三十九輪）。2026-12-19 用 50 位虛構的孩子（2009～2018 每年 × 5 個生日，含沒填時辰）看：
// 貴人、考試、健康是現在的事，年份從今年起排 10 年（財運、感情、置產從 18 歲起另外排），十幾歲的孩子排到的年份會過 18 歲，
// 整張卡卻只看今年的年紀、全照孩子講——12/18 年份有 18 歲以後的：貴人 39 位（整串都在 18 歲以後 28 位）、考試 31（12）、健康 31（9），
// 逐年看 18 歲以後那幾年寫孩子的原因：貴人 39 位、考試 37 位。
// 17 歲的小華 12 月看：「貴人年：2033（24 歲）、2034（25 歲）、2035（26 歲）」接「找好老師、參加營隊和比賽」，
// 「考運旺：2027（18 歲）…」接「升學考試、檢定、比賽」，逐年看 25 歲那一年寫「偏財年（機會上門）」、22 歲「劫財年（交友、借東西要防）」。
// 改成：每一年的年紀段和人生時間軸同一條線（那一年減出生年滿 18 照大人講），和第三十八輪的 60 歲同一個寫法：
// 整串都在 18 歲以後照大人講，跨過 18 歲分兩段（MIXED_18），全在 18 歲前照舊；逐年看的原因照那一年的年紀。
// 判斷（每一年好壞、挑哪幾年）不動；斷語、標籤、命盤看的點（生肖貴人、文昌、保養哪一行）照今年的年紀。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic, TOPIC_LIST } from '../js/core/topics.js';
import { YOUNG_TOPIC, MIXED_18, HELPER_LIFE } from '../js/core/topics-texts.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildReading } from '../js/core/reading.js';
import { computeMaya } from '../js/core/maya.js';
import { pickTop } from '../js/ui/master.js';
import { lintMaster, soBy } from './helpers/copy-lint.js';

const DEC = { y: 2026, m: 12, d: 18 };
const MID = { y: 2026, m: 6, d: 15 };
const table = yearMutagenTable();
const inputOf = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: h === null ? null : { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });

/** 盤只排一次（2026/12/18），回傳「今天是哪一天」的人生專題資料 */
function chartOf(I, gender) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today: DEC });
  const ziwei = I.time && gender ? buildZiwei(I, { gender, at: DEC }) : null;
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today: DEC, gender, bloodType: '' });
  return (today) => topicContext({ bazi, ziwei, natal, reading: R, gender, today, table: ziwei ? table : null, lifePath: R.lifePathNumber });
}
const topOf = (m) => pickTop(m.points).map((p) => p.claim);
const pointOf = (m, re) => m.points.find((p) => re.test(p.claim));
const rowOf = (m, y) => m.years.all.find((r) => r.year === y).why;
const agesOf = (claim) => [...claim.matchAll(/（(\d+) 歲）/g)].map((x) => Number(x[1]));
const kindOf = (ages) => (ages.every((a) => a >= 18) ? 'work' : ages.every((a) => a < 18) ? 'young' : 'mixed');
// 年份那幾點的「怎麼做」三種講法（孩子、大人、跨過 18 歲）
const SO = {
  helpers: { young: HELPER_LIFE.goodSo.young, work: HELPER_LIFE.goodSo.work, mixed: MIXED_18.helpers.good },
  care: { young: HELPER_LIFE.careSo.young, work: HELPER_LIFE.careSo.work, mixed: MIXED_18.helpers.care },
  study: { young: YOUNG_TOPIC.study.good, work: '報考證照、進修、申請學校排在這幾年。', mixed: MIXED_18.study },
};
const HEALTH = {
  young: YOUNG_TOPIC.health,
  work: { so: '這幾年健康檢查、保險先安排好，作息正常、不過勞。', sumSo: '保險先安排好，作息正常、不過勞。' },
  mixed: MIXED_18.health,
};
// 逐年看的原因（括號裡誰幫得上、要防什麼、印星年和正官年管什麼）：孩子版與大人版。
// 最需要朋友的人碰上劫財年，括號合成一句「（同學、朋友相助，借東西要防）」（第四十輪），兩半各自認得
const ROW_YOUNG = /（師長相助）|（同學、朋友相助[），]|（有表現的機會）|（機會上門）|（有人督促、管得住）|借東西要防）|（適合學習）|正官年（考試、升學）/;
const ROW_WORK = /（長輩、老師相助）|（朋友、同儕相助[），]|（帶的人、學生幫得上忙）|（客戶、資源上門）|（主管提拔）|合夥、借貸要防）|（適合進修）|正官年（考試、證照、升等）/;

test('虛構的小華（2009/1/15 06:00 男，今年 17 歲）12/18：貴人、考試的 10 年從 2027（18 歲）起排，年份那一段照大人講；健康跨過 18 歲分兩段；命盤看的點、斷語照今年（17 歲）', () => {
  const at = chartOf(inputOf(2009, 1, 15, 6), '男');
  const [mid, dec] = [at(MID), at(DEC)];
  assert.equal(dec.life, 'young');
  const of = (id, C = dec) => buildTopic(id, C, { name: '小華' });

  // 貴人：改以前是「找好老師、參加營隊和比賽，排在這幾年。」「這幾年交朋友多留心，東西、零用錢不隨便借。」
  const helpers = of('helpers');
  assert.ok(topOf(helpers).includes('貴人年：2033（24 歲）、2034（25 歲）、2035（26 歲）'));
  assert.equal(pointOf(helpers, /^貴人年：/).so, HELPER_LIFE.goodSo.work);
  assert.equal(pointOf(helpers, /^人際要防：/).claim, '人際要防：2031（22 歲）、2036（27 歲）');
  assert.equal(pointOf(helpers, /^人際要防：/).so, HELPER_LIFE.careSo.work);
  // 逐年看：改以前 25 歲寫「偏財年（機會上門）」、22 歲寫「劫財年（交友、借東西要防）」
  assert.ok(rowOf(helpers, 2034).includes('偏財年（客戶、資源上門）'));
  assert.ok(rowOf(helpers, 2031).includes('劫財年（合夥、借貸要防）'));
  // 生肖貴人是命盤看的，照今年（17 歲）講老師、同學
  assert.equal(pointOf(helpers, /^屬/).so, HELPER_LIFE.tianyiSo.young);
  // 考試：改以前是「升學考試、檢定、比賽排在這幾年。」，18 歲那年寫「正官年（考試、升學）」
  const study = of('study');
  assert.ok(topOf(study).includes('考運旺：2027（18 歲）、2028（19 歲）最旺、2029（20 歲）'));
  assert.equal(pointOf(study, /^考運旺：/).so, '報考證照、進修、申請學校排在這幾年。');
  assert.ok(rowOf(study, 2027).includes('正官年（考試、證照、升等）'));
  assert.ok(rowOf(study, 2028).includes('偏印年（適合進修）'));
  // 紫微看的文書運是命盤看的，照今年講升學考試、作文比賽
  assert.equal(pointOf(study, /^考試、寫作、文書有利$/).so, YOUNG_TOPIC.study.zwSo('小華'));
  // 健康（照列今年）：要多照顧的兩年一前一後（17 歲、25 歲），分兩段講
  const care = pointOf(of('health'), /^身體要多照顧：/);
  assert.equal(care.claim, '身體要多照顧：2026（17 歲）、2034（25 歲）');
  assert.deepEqual([care.so, care.sumSo], [MIXED_18.health.so, MIXED_18.health.sumSo]);
  // 年中看：10 年從 2026（17 歲）起排，人際要防跨過 18 歲，借東西和合夥一起講
  const care6 = pointOf(of('helpers', mid), /^人際要防：/);
  assert.deepEqual([care6.claim, care6.so], ['人際要防：2026（17 歲）、2031（22 歲）', MIXED_18.helpers.care]);

  for (const { id } of TOPIC_LIST) {
    const [a, b] = [of(id, mid), of(id)];
    assert.deepEqual(lintMaster(b, { birthYear: 2009, year: 2026 }), [], id);
    assert.deepEqual(lintMaster(a, { birthYear: 2009, year: 2026 }), [], `${id} 年中`);
    // 斷語、標籤照今年的年紀（17 歲，孩子），和年中一樣
    assert.deepEqual([b.verdict, b.badge], [a.verdict, a.badge], id);
  }
});

test('虛構的孩子 12/18：貴人年、考運旺跨過 18 歲分兩段講；全在 18 歲前照孩子講；大人的年份不寫孩子的原因、孩子的年份不寫大人的原因', () => {
  const kid = (y, m, d, h, g) => (id) => buildTopic(id, chartOf(inputOf(y, m, d, h), g)(DEC), { name: '小安' });
  // 2010/2/3 08:00 男（16 歲）：貴人年 17 歲、23 歲
  const a = kid(2010, 2, 3, 8, '男');
  const helpers = a('helpers');
  assert.ok(topOf(helpers).includes('貴人年：2027（17 歲）、2033（23 歲）最旺'));
  assert.equal(pointOf(helpers, /^貴人年：/).so, '18 歲前：找好老師、參加營隊和比賽；18 歲起：請人引薦、找合作、拜師。');
  // 22 歲、23 歲的印星年：改以前寫「（師長相助）」
  assert.ok(rowOf(helpers, 2032).includes('偏印年（長輩、老師相助）'));
  assert.ok(rowOf(helpers, 2033).includes('正印年（長輩、老師相助）'));
  // 2010/1/9（沒填時辰）男（16 歲）：考運旺 17、24、26 歲；17 歲那年的偏印年照孩子講。
  // 19 歲（2029）只碰到文昌、沒有別的好條件：神煞只往上加，不算考運旺（2026-12-22 以前算）
  const study = kid(2010, 1, 9, null, '男')('study');
  assert.ok(topOf(study).includes('考運旺：2027（17 歲）、2034（24 歲）、2036（26 歲）'));
  assert.ok(rowOf(study, 2029).includes('文昌年（以日干、年干查，單獨碰到不加分）'));
  assert.equal(pointOf(study, /^考運旺：/).so, MIXED_18.study);
  assert.ok(rowOf(study, 2027).includes('偏印年（適合學習）'));
  // 2012/2/9（沒填時辰）男（14 歲）：貴人年、考運旺都在 18 歲前，照舊
  const c = kid(2012, 2, 9, null, '男');
  const [h14, s14] = [c('helpers'), c('study')];
  assert.ok(topOf(h14).includes('貴人年：2027（15 歲）、2028（16 歲）、2029（17 歲）'));
  assert.equal(pointOf(h14, /^貴人年：/).so, HELPER_LIFE.goodSo.young);
  assert.ok(rowOf(h14, 2028).includes('偏印年（師長相助）'));
  assert.ok(topOf(s14).includes('考運旺：2027（15 歲）、2028（16 歲）、2029（17 歲）'));
  assert.equal(pointOf(s14, /^考運旺：/).so, YOUNG_TOPIC.study.good);
  assert.ok(rowOf(s14, 2027).includes('正官年（考試、升學）'));
  // 2010/4/9（沒填時辰）男（16 歲）：身體要多照顧的兩年都在 18 歲前，照孩子講
  const care = pointOf(kid(2010, 4, 9, null, '男')('health'), /^身體要多照顧：/);
  assert.equal(care.claim, '身體要多照顧：2026（16 歲）、2027（17 歲）');
  assert.deepEqual([care.so, care.sumSo], [YOUNG_TOPIC.health.so, YOUNG_TOPIC.health.sumSo]);
  for (const m of [helpers, study, h14, s14]) assert.deepEqual(lintMaster(m, { birthYear: m === h14 || m === s14 ? 2012 : 2010, year: 2026 }), [], m.id);
});

test('虛構的 15 歲孩子（2011/7/20 14:00 男）：同學、朋友是最大的助力，紫微看人際是助力時，叮嚀不重講三行結論的「別人幫了…記得當面道謝」', () => {
  // 改以前叮嚀是「同學有事幫一把、有空就約：人家幫了小華，記得道謝。」，緊接在三行結論「別人幫了小華，記得當面道謝」下面
  const m = buildTopic('helpers', chartOf(inputOf(2011, 7, 20, 14), '男')(DEC), { name: '小華' });
  const thanks = pointOf(m, /^做事常有人幫忙$/);
  assert.equal(thanks.so, HELPER_LIFE.thanks.young('小華'));
  assert.ok(pickTop(m.points).includes(thanks));
  assert.equal(m.closing, '同學有事幫一把、有空就約：互相幫忙，交情才走得長。');
  assert.deepEqual(lintMaster(m, { birthYear: 2011, year: 2026 }), []);
});

test('十年貴人平穩看 10 年的第一年：小華（17 歲）年中從 17 歲排照孩子講，12/18 從 18 歲排照大人講', () => {
  // 拿掉流年資料（沒有一年加減分）走到十年平穩的那一句：2009 年生的孩子找不到真的十年平穩的盤
  const at = chartOf(inputOf(2009, 1, 15, 6), '男');
  const keep = (today) => pointOf(buildTopic('helpers', { ...at(today), lns: [], zyear: () => null }, { name: '小華' }), /^未來 10 年貴人運平穩$/).so;
  assert.equal(keep(MID), `貴人靠平常累積：${HELPER_LIFE.keep.young}`);
  assert.equal(keep(DEC), `貴人靠平常累積：${HELPER_LIFE.keep.work}`);
});

test('50 位虛構的孩子（2009～2018 每年 × 5 個生日，含沒填時辰）年中、12/18：貴人、考試、健康的年份那幾點照那幾年的年紀講；逐年看的原因照那一年的年紀；六個專題都過文案檢查', () => {
  const seen = {};
  const hit = (k) => { seen[k] = (seen[k] || 0) + 1; };
  for (let y = 2009; y <= 2018; y++) {
    for (const [m, d, h, g] of [[1, 15, 6, '男'], [4, 2, 9, '女'], [7, 20, 14, '男'], [10, 8, 22, '女'], [12, 25, null, '男']]) {
      const at = chartOf(inputOf(y, m, d, h), g);
      for (const today of [MID, DEC]) {
        const C = at(today);
        assert.equal(C.life, 'young', `${y}/${m}/${d}`);
        for (const { id } of TOPIC_LIST) {
          const tag = `${y}/${m}/${d} ${today.m}月 ${id}`;
          const t = buildTopic(id, C, { name: '小華' });
          assert.deepEqual(lintMaster(t, { birthYear: y, year: 2026 }), [], tag);
          if (id === 'health') {
            const p = pointOf(t, /^身體要多照顧：/);
            if (!p) continue;
            const k = kindOf(agesOf(p.claim));
            hit(`health-${k}`);
            assert.deepEqual([p.so, p.sumSo], [soBy(p.claim, HEALTH[k].so), HEALTH[k].sumSo], tag);
            continue;
          }
          if (id !== 'helpers' && id !== 'study') continue;
          for (const [key, re] of id === 'helpers' ? [['helpers', /^貴人年：/], ['care', /^人際要防：/]] : [['study', /^考運旺：/]]) {
            const p = pointOf(t, re);
            if (!p) continue;
            const k = kindOf(agesOf(p.claim));
            hit(`${key}-${k}`);
            assert.equal(p.so, soBy(p.claim, SO[key][k]), tag);
          }
          for (const r of t.years.all) {
            const why = r.why.join('、');
            if (r.year - y >= 18) {
              assert.doesNotMatch(why, ROW_YOUNG, `${tag} ${r.year}`);
              if (ROW_WORK.test(why)) hit('row-work');
            } else {
              assert.doesNotMatch(why, ROW_WORK, `${tag} ${r.year}`);
              if (ROW_YOUNG.test(why)) hit('row-young');
            }
          }
        }
      }
    }
  }
  // 三種講法、兩種原因都真的碰到（不是沒有案例才過）
  const want = ['helpers', 'care', 'study', 'health'].flatMap((k) => ['young', 'work', 'mixed'].map((x) => `${k}-${x}`)).concat(['row-work', 'row-young']);
  for (const k of want) assert.ok((seen[k] || 0) >= (k === 'care-mixed' ? 3 : 10), `${k} ${seen[k] || 0}`);
});
