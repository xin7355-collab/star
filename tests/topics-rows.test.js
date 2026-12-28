// 人生專題逐年看的兩個老問題（第四十輪）。2026-12-19 用 190 位虛構的人（1946～2020 每 2 年 × 5 個生日，含沒填時辰）12/18 看：
// 1. 貴人：最需要朋友那一型（比劫）碰上劫財年，加一分（朋友幫得上）又扣一分（錢的事要防），逐年看同一列寫兩次劫財年——
//    「劫財年（朋友、同儕相助）、劫財年（合夥、借貸要防）」，讀起來像兩個不同的記號（3 人）。改成一句「劫財年（朋友、同儕相助，合夥、借貸要防）」。
// 2. 考試：「文書要多檢查」那一點寫了卻從來不出現。考試唯一扣分的記號是流年化忌進父母宮（−0.5），要守的門檻卻是 −1；
//    41 人碰到只有這個記號、沒有任何加分的年份，逐年看標「平」。門檻改 −0.5，怎麼做照那幾年的年紀講（18 歲前講報名資料、答案卡）。
// 判斷（每一年加減幾分）不動：劫財年照樣加一分又扣一分，化忌進父母照樣扣半分。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic } from '../js/core/topics.js';
import { YOUNG_TOPIC, MIXED_18, HELPER_LIFE } from '../js/core/topics-texts.js';
import { lifeAt } from '../js/core/age.js';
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
const inputOf = (y, m, d, h) => ({ date: { y, m, d }, time: h === null ? null : { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });

/** 盤只排一次（2026/12/18），回傳「今天是哪一天」的人生專題資料 */
function chartOf(I, gender) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today: DEC });
  const ziwei = I.time && gender ? buildZiwei(I, { gender, at: DEC }) : null;
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today: DEC, gender, bloodType: '' });
  return (today) => topicContext({ bazi, ziwei, natal, reading: R, gender, today, table: ziwei ? table : null, lifePath: R.lifePathNumber });
}
const topicOf = (y, m, d, h, g, today = DEC) => (id) => buildTopic(id, chartOf(inputOf(y, m, d, h), g)(today), { name: '某人' });
const pointOf = (t, re) => t.points.find((p) => re.test(p.claim));
const rowOf = (t, y) => t.years.all.find((r) => r.year === y);
const JI = '流年化忌進父母宮（文書多檢查）';
const ADULT_CARE = '這幾年文件、合約、報名資料多檢查一次。';
const ONE_CARE = '這一年文件、合約、報名資料多檢查一次。'; // 只點名一個年份
const JIE_SOLO = /^劫財年（(?:朋友、同儕|同學、朋友)相助）$/;

test('虛構的三叔（1976/1/15 06:00 男，50 歲）12/18：貴人逐年看 2027 的劫財年寫成一句；考試「文書要多檢查：2030（54 歲）」照大人講、排進三行結論', () => {
  const of = topicOf(1976, 1, 15, 6, '男');
  // 改以前：「劫財年（朋友、同儕相助）、劫財年（合夥、借貸要防）、流年祿權科進僕役或父母宮、流年化忌進僕役宮」
  const helpers = of('helpers');
  const r27 = rowOf(helpers, 2027);
  assert.deepEqual(r27.why, [`劫財年（${HELPER_LIFE.jieBoth.work}）`, '流年祿權科進僕役或父母宮', '流年化忌進僕役宮']);
  assert.equal(r27.why[0], '劫財年（朋友、同儕相助，合夥、借貸要防）');
  // 分數照算：朋友 +1、劫財 −1、祿權科 +0.5、化忌進僕役 −1
  assert.equal(r27.score, -0.5);
  for (const r of helpers.years.all) assert.ok(!r.why.some((w) => JIE_SOLO.test(w)), `${r.year}`);

  // 改以前：2030 那一年只有化忌進父母（−0.5），門檻 −1 到不了，逐年看標「平」，三行結論沒有這一點
  const study = of('study');
  assert.equal(study.years.careAt, -0.5);
  assert.deepEqual(rowOf(study, 2030).why, [JI]);
  assert.equal(rowOf(study, 2030).score, -0.5);
  assert.deepEqual(study.years.care.map((r) => r.year), [2030]);
  const care = pointOf(study, /^文書要多檢查：/);
  assert.deepEqual([care.claim, care.so, care.tone], ['文書要多檢查：2030（54 歲）', ONE_CARE, 'bad']);
  assert.ok(pickTop(study.points).includes(care));
  // 年中看也一樣（2030 在 10 年裡）
  const mid = topicOf(1976, 1, 15, 6, '男', MID)('study');
  assert.equal(pointOf(mid, /^文書要多檢查：/).claim, '文書要多檢查：2030（54 歲）');
  for (const t of [helpers, study, mid, topicOf(1976, 1, 15, 6, '男', MID)('helpers')]) assert.deepEqual(lintMaster(t, { birthYear: 1976, year: 2026 }), [], t.id);
});

test('最需要朋友的人碰上劫財年：長輩、孩子也寫成一句，分數照算（加一分又扣一分）；不是最需要朋友的人照舊只寫要防的那一半', () => {
  // 1955/9/9 08:00 女（71 歲）：2032（77 歲）長輩版
  const old = rowOf(topicOf(1955, 9, 9, 8, '女')('helpers'), 2032);
  assert.deepEqual([old.why, old.score], [['劫財年（朋友、同儕相助，借錢、作保要防）'], 0]);
  assert.equal(old.why[0], `劫財年（${HELPER_LIFE.jieBoth.old}）`);
  // 2010/3/7 08:00 男（16 歲）：2027（17 歲）孩子版，不寫「交友要防」（同一句前面才說同學、朋友幫得上）
  const kid = rowOf(topicOf(2010, 3, 7, 8, '男')('helpers'), 2027);
  assert.deepEqual([kid.why, kid.score], [['劫財年（同學、朋友相助，借東西要防）'], 0]);
  assert.equal(kid.why[0], `劫財年（${HELPER_LIFE.jieBoth.young}）`);
  // 1950/3/7 08:00 男（76 歲）：最需要的不是朋友，劫財年只扣分、只寫要防
  const solo = rowOf(topicOf(1950, 3, 7, 8, '男')('helpers'), 2030);
  assert.deepEqual([solo.why, solo.score], [[`劫財年（${HELPER_LIFE.jie.old}）`], -1]);
});

test('文書要多檢查照那幾年的年紀講：全在 18 歲前講報名資料、答案卡；跨過 18 歲分兩段；18 歲以後、長輩照大人講；那一年有加分的照舊抵掉', () => {
  const careOf = (...a) => {
    const t = topicOf(...a)('study');
    assert.deepEqual(lintMaster(t, { birthYear: a[0], year: 2026 }), [], a.join('/'));
    const p = pointOf(t, /^文書要多檢查：/);
    return p && [p.claim, p.so];
  };
  assert.deepEqual(careOf(2010, 4, 2, 8, '女'), ['文書要多檢查：2027（17 歲）', '這一年報名資料、答案卡多檢查一次。']);
  assert.equal(YOUNG_TOPIC.study.care, '這幾年報名資料、答案卡多檢查一次。');
  assert.deepEqual(careOf(2011, 9, 9, 8, '女'), ['文書要多檢查：2028（17 歲）、2031（20 歲）', MIXED_18.studyCare]);
  // 孩子的年份全在 18 歲以後照大人講
  assert.deepEqual(careOf(2009, 2, 9, 20, '男'), ['文書要多檢查：2028（19 歲）', ONE_CARE]);
  // 長輩：文件、合約一樣用得上，照大人講（考運旺那一點才換成宜進修）
  assert.deepEqual(careOf(1950, 3, 7, 8, '男'), ['文書要多檢查：2030（80 歲）', ONE_CARE]);
  // 今年 59 歲、那一年已經 64 歲：一樣照大人講
  assert.deepEqual(careOf(1967, 9, 9, 8, '女'), ['文書要多檢查：2031（64 歲）', ONE_CARE]);
  // 化忌進父母那一年也有化科、正官加分：照舊抵掉，不算要守
  const plus = topicOf(1958, 6, 6, 14, '男')('study');
  assert.deepEqual(rowOf(plus, 2029).why, ['流年化科進父母宮', JI]);
  assert.equal(rowOf(plus, 2029).score, 0.5);
  assert.equal(careOf(1958, 6, 6, 14, '男'), undefined);
});

test('190 位虛構的人（1946～2020 每 2 年 × 5 個生日，含沒填時辰）年中、12/18：逐年看沒有一列寫兩次劫財年；只有化忌進父母的年份都進文書要多檢查（最早兩年）、照年紀講；考試、貴人過文案檢查', () => {
  const seen = {};
  const hit = (k) => { seen[k] = (seen[k] || 0) + 1; };
  for (let y = 1946; y <= 2020; y += 2) {
    for (const [m, d, h, g] of [[1, 15, 6, '男'], [4, 2, 9, '女'], [7, 20, 14, '男'], [10, 8, 22, '女'], [12, 25, null, '男']]) {
      const at = chartOf(inputOf(y, m, d, h), g);
      for (const today of [MID, DEC]) {
        const C = at(today);
        const lifeOf = (yr) => (C.life === 'old' ? 'old' : lifeAt(y, yr));
        const tag = `${y}/${m}/${d} ${today.m}月`;
        const helpers = buildTopic('helpers', C, { name: '某人' });
        const study = buildTopic('study', C, { name: '某人' });
        for (const t of [helpers, study]) assert.deepEqual(lintMaster(t, { birthYear: y, year: 2026 }), [], `${tag} ${t.id}`);
        // 貴人：一列最多一個劫財年，括號是那一年年紀的「要防」或「相助＋要防」
        for (const r of helpers.years.all) {
          const jie = r.why.filter((w) => w.startsWith('劫財年（'));
          assert.ok(jie.length <= 1, `${tag} ${r.year} ${r.why.join('、')}`);
          if (!jie.length) continue;
          const L = lifeOf(r.year);
          if (jie[0] === `劫財年（${HELPER_LIFE.jieBoth[L]}）`) hit(`both-${L}`);
          else assert.equal(jie[0], `劫財年（${HELPER_LIFE.jie[L]}）`, `${tag} ${r.year}`);
        }
        // 考試：分數 −0.5 就是只有化忌進父母、沒有加分的年份（加分都是一分）；剛好碰到文昌的列出來、不拿它抵（神煞只往上加，2026-12-22）
        const only = study.years.all.filter((r) => r.score < 0);
        for (const r of only) {
          const rest = r.why.filter((w) => !/^文昌年（.+，單獨碰到不加分）$/.test(w));
          assert.deepEqual([rest, r.score], [[JI], -0.5], `${tag} ${r.year}`);
          if (rest.length < r.why.length) hit('care-wenchang');
        }
        assert.deepEqual(study.years.care.map((r) => r.year), only.slice(0, 2).map((r) => r.year), tag);
        const p = pointOf(study, /^文書要多檢查：/);
        assert.equal(!!p, only.length > 0, tag);
        if (!p) continue;
        const ls = new Set(only.slice(0, 2).map((r) => lifeOf(r.year)));
        const k = ls.size > 1 ? (C.life === 'young' ? 'mixed18' : 'mixed60') : [...ls][0];
        hit(`care-${k}`);
        assert.equal(p.so, soBy(p.claim, k === 'young' ? YOUNG_TOPIC.study.care : k === 'mixed18' ? MIXED_18.studyCare : ADULT_CARE), tag);
        if (pickTop(study.points).includes(p)) hit('care-top');
      }
    }
  }
  // 合併的一句（大人、長輩）、文書要多檢查三種講法（孩子、大人、長輩）都真的碰到；孩子的合併句、跨過 18 歲分兩段
  // 這 190 人碰不到，由上面兩條測試的人物補
  for (const k of ['both-work', 'both-old', 'care-young', 'care-work', 'care-old', 'care-wenchang']) assert.ok((seen[k] || 0) >= 1, `${k} ${seen[k] || 0}`);
  // 改以前一張也沒有；改以後年中、12/18 共 80 張考試卡有這一點，都排進三行結論
  assert.ok((seen['care-top'] || 0) >= 40, JSON.stringify(seen));
});
