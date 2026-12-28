// 人生專題的年份排到 60 歲以後（第三十八輪）。2026-12-18 用 60 位虛構的人（1966～1977 每年 × 5 個生日）看，今年未滿 60 的 55 位：
// 50 多歲的大人，10 年的好年份排到 60 歲以後，整張卡卻只看今年的年紀、全照上班的人講——
// 12/18 好年份有 60 歲以後的：財運 21 位（整串都在 60 歲以後 14 位）、感情 36（17）、貴人 39（17）、置產 36（19）、考試 33（13）、健康 35（11）。
// 59 歲的二伯 12 月看，10 年從 2027（60 歲）起排：「財運旺：2028（61 歲）…加薪、換工作」「貴人年…求職、找合作、拜師」
// 「宜買房、搬家：2030（63 歲）…看房、簽約」「考運旺…報考證照、申請學校」，叮嚀「頭期款從現在開始存」。
// 改成：每一年的年紀段和人生時間軸、工作時間軸同一條線（那一年減出生年滿 60 照長輩講）。整串都在 60 歲以後照長輩講
// （標題、怎麼做、叮嚀），跨過 60 歲分兩段講（MIXED_60），全在 60 歲前照舊；逐年看的原因照那一年的年紀。
// 判斷（每一年好壞、挑哪幾年）不動；斷語、是哪一型照今年的年紀。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic, TOPIC_LIST } from '../js/core/topics.js';
import { OLD_TOPIC, MIXED_60, HELPER_LIFE } from '../js/core/topics-texts.js';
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

/** 盤只排一次（預設 2026/12/18），回傳「今天是哪一天」的人生專題資料 */
function chartOf(I, gender, at = DEC) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today: at });
  const ziwei = I.time && gender ? buildZiwei(I, { gender, at }) : null;
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today: at, gender, bloodType: '' });
  return (today) => topicContext({ bazi, ziwei, natal, reading: R, gender, today, table: ziwei ? table : null, lifePath: R.lifePathNumber });
}
const topOf = (m) => pickTop(m.points).map((p) => p.claim);
const pointOf = (m, re) => m.points.find((p) => re.test(p.claim));
const rowOf = (m, y) => m.years.all.find((r) => r.year === y).why;
const GOOD = /^(財運旺|感情運旺|貴人年|宜買房、搬家|宜整修、搬家|考運旺|宜進修)：/;
const agesOf = (claim) => [...claim.matchAll(/（(\d+) 歲）/g)].map((x) => Number(x[1]));
const kindOf = (ages) => (ages.every((a) => a >= 60) ? 'old' : ages.every((a) => a < 60) ? 'work' : 'mixed');
// 好年份的「怎麼做」三種講法
const SO = {
  work: { money: '談加薪、接案子、投資自己排在這幾年。', love: '想認識人、告白、談婚嫁排在這幾年。', helpers: HELPER_LIFE.goodSo.work, home: '看房、簽約排在這幾年。', study: '報考證照、進修、申請學校排在這幾年。' },
  old: { money: OLD_TOPIC.money.good, love: OLD_TOPIC.love.good, helpers: HELPER_LIFE.goodSo.old, home: OLD_TOPIC.home.good.so, study: OLD_TOPIC.study.good.so },
  mixed: { money: MIXED_60.money, love: MIXED_60.love, helpers: MIXED_60.helpers.good, home: MIXED_60.home, study: MIXED_60.study },
};
const HEALTH = {
  work: { so: '這幾年健康檢查、保險先安排好，作息正常、不過勞。', sumSo: '保險先安排好，作息正常、不過勞。' },
  old: { so: OLD_TOPIC.health.so, sumSo: OLD_TOPIC.health.sumSo },
  mixed: MIXED_60.health,
};
// 只有上班年紀才講的字：整串都在 60 歲以後的年份、叮嚀不能出現
const WORK_ONLY = /加薪|換工作|求職|找合作|拜師|告白|談婚嫁|申請學校|報考證照|看房|簽約|頭期款|保險先安排好|不過勞|拼一下|把本事練好/;
// 逐年看的原因（括號裡誰幫得上、要防什麼、正官年管什麼）：上班版與長輩版
const ROW_WORK = /主管提拔|合夥、借貸要防|帶的人、學生幫得上忙|客戶、資源上門|考試、證照、升等/;
const ROW_OLD = /有人督促、管得住|借錢、作保要防|晚輩幫得上忙|資源、機會上門|文書、受肯定/;

test('虛構的二伯（1967/1/1 12:00 男，今年 59 歲）12/18：10 年從 2027（60 歲）起排，年份那一段全照長輩講；斷語、是哪一型照今年（和年中一樣）', () => {
  const at = chartOf(inputOf(1967, 1, 1, 12), '男');
  const [mid, dec] = [at(MID), at(DEC)];
  assert.equal(dec.life, 'work');
  const of = (id, C = dec) => buildTopic(id, C, { name: '二伯' });

  // 財運：改以前是「加薪、換工作、投資自己、置產排在這幾年。」「現在把本事練好、存款存好…」
  const money = of('money');
  assert.ok(topOf(money).includes('財運旺：2028（61 歲）最旺、2029（62 歲）'));
  assert.equal(pointOf(money, GOOD).so, OLD_TOPIC.money.good);
  assert.equal(money.closing, '現在先守住存款：財運到了自然接得住，不用急。');
  // 感情
  const love = of('love');
  assert.ok(topOf(love).includes('感情運旺：2028（61 歲）、2032（65 歲）最旺、2036（69 歲）'));
  assert.equal(pointOf(love, GOOD).so, OLD_TOPIC.love.good);
  // 感情的叮嚀講現在的日子怎麼過，照今年的年紀（長輩版「日子照自己的步調過」會重講緣分那一點的「照自己的步調交往」）
  assert.equal(love.closing, '感情不用急：先把自己照顧好，生活圈多走動。');
  // 貴人：不叫人求職、找合作、拜師；要防的不寫合夥、借貸
  const helpers = of('helpers');
  assert.ok(topOf(helpers).includes('貴人年：2028（61 歲）、2032（65 歲）、2035（68 歲）'));
  assert.equal(pointOf(helpers, GOOD).so, HELPER_LIFE.goodSo.old);
  assert.equal(pointOf(helpers, /^人際要防：/).so, '這一年借錢、作保先不要。'); // 只有 2029（62 歲）那一年
  // 置產：標題換成「宜整修、搬家」，叮嚀不講頭期款
  const home = of('home');
  assert.ok(topOf(home).includes('宜整修、搬家：2030（63 歲）、2036（69 歲）'));
  assert.equal(pointOf(home, GOOD).so, '整修、換屋、房子的安排，排在這幾年。');
  assert.equal(home.closing, '資金先備好：時機到了再出手，不用急。');
  // 考試：標題換成「宜進修」，正官年的括號不寫證照、升等
  const study = of('study');
  assert.ok(topOf(study).includes('宜進修：2030（63 歲）、2031（64 歲）、2032（65 歲）'));
  assert.equal(pointOf(study, GOOD).so, OLD_TOPIC.study.good.so);
  assert.equal(study.closing, OLD_TOPIC.study.closing.later);
  assert.ok(rowOf(study, 2030).includes('正官年（文書、受肯定）'));
  // 健康（照列今年）：要多照顧的兩年都在 60 歲以後，不講保險、過勞
  const health = of('health');
  const care = pointOf(health, /^身體要多照顧：/);
  assert.equal(care.claim, '身體要多照顧：2034（67 歲）、2035（68 歲）');
  assert.deepEqual([care.so, care.sumSo], [OLD_TOPIC.health.so, OLD_TOPIC.health.sumSo]);

  for (const { id } of TOPIC_LIST) {
    const [a, b] = [of(id, mid), of(id)];
    assert.deepEqual(lintMaster(b, { birthYear: 1967, year: 2026 }), [], id);
    // 斷語、標籤照今年的年紀（59 歲，上班年紀），和年中一樣
    assert.deepEqual([b.verdict, b.badge], [a.verdict, a.badge], id);
    if (id !== 'health') assert.doesNotMatch(b.closing, WORK_ONLY, id);
  }
});

test('虛構的大舅（1971/5/17 20:00 男，55 歲）12/18：好年份跨過 60 歲分兩段講、叮嚀照最早那一年（60 歲前）；整串在 60 歲以後的照長輩講；逐年看的原因照那一年的年紀', () => {
  const at = chartOf(inputOf(1971, 5, 17, 20), '男');
  const of = (id) => buildTopic(id, at(DEC), { name: '大舅' });

  // 財運：V2 A3（中和盤的次要喜用改取和主要喜用相生的）後大舅次要喜用換了，財運年份變成整串在 60 歲以後，照長輩講；
  // 跨過 60 歲的財運改看虛構的三舅（1971/5/21 12:00 男，身強，不受中和規則影響）。A3 前大舅是「2030（59 歲）、2035（64 歲）最旺」
  const late = of('money');
  assert.ok(topOf(late).includes('財運旺：2032（61 歲）、2035（64 歲）最旺'));
  assert.deepEqual([pointOf(late, GOOD).so, late.closing], [OLD_TOPIC.money.good, OLD_TOPIC.money.closing.later]);
  const money = buildTopic('money', chartOf(inputOf(1971, 5, 21, 12), '男')(DEC), { name: '三舅' });
  assert.ok(topOf(money).includes('財運旺：2030（59 歲）最旺、2031（60 歲）'));
  assert.equal(pointOf(money, GOOD).so, '60 歲前：談加薪、接案子、投資自己；60 歲起：資產安排、大筆的錢要動。');
  assert.equal(money.closing, '現在把本事練好、存款存好：財運到了才接得住，不用急。');
  const love = of('love');
  assert.ok(topOf(love).includes('感情運旺：2027（56 歲）、2031（60 歲）、2036（65 歲）'));
  assert.equal(pointOf(love, GOOD).so, MIXED_60.love);
  assert.equal(love.closing, '感情不用急：先把自己照顧好，生活圈多走動。');
  const study = of('study');
  assert.ok(topOf(study).includes('考運旺：2028（57 歲）、2030（59 歲）、2032（61 歲）'));
  assert.equal(pointOf(study, GOOD).so, MIXED_60.study);
  assert.equal(study.closing, '現在開始準備：考運一到，拼一下就有。');
  // 正官年：58 歲那年照上班的人講
  assert.ok(rowOf(study, 2029).includes('正官年（考試、證照、升等）'));
  const health = pointOf(of('health'), /^身體要多照顧：/);
  assert.equal(health.claim, '身體要多照顧：2029（58 歲）、2032（61 歲）');
  assert.deepEqual([health.so, health.sumSo], [MIXED_60.health.so, MIXED_60.health.sumSo]);

  // 貴人年、要防的年份、置產都在 60 歲以後：照長輩講
  const helpers = of('helpers');
  assert.ok(topOf(helpers).includes('貴人年：2034（63 歲）、2035（64 歲）最旺'));
  assert.equal(pointOf(helpers, GOOD).so, HELPER_LIFE.goodSo.old);
  assert.equal(pointOf(helpers, /^人際要防：/).claim, '人際要防：2031（60 歲）、2033（62 歲）');
  assert.equal(pointOf(helpers, /^人際要防：/).so, HELPER_LIFE.careSo.old);
  // 改以前：「劫財年（合夥、借貸要防）」「食神年（帶的人、學生幫得上忙）」
  assert.ok(rowOf(helpers, 2033).includes('劫財年（借錢、作保要防）'));
  assert.ok(rowOf(helpers, 2034).includes('食神年（晚輩幫得上忙）'));
  const home = of('home');
  assert.ok(topOf(home).includes('宜整修、搬家：2034（63 歲）'));
  assert.equal(home.closing, OLD_TOPIC.home.closing.later);
});

test('沒有好年份時看 10 年的第一年：虛構的 1967/8/17 08:00 男（今年 59 歲）財運十年平穩，年中從 59 歲排照大人講，12/18 從 60 歲排照長輩講', () => {
  const at = chartOf(inputOf(1967, 8, 17, 8), '男');
  const money = (today) => buildTopic('money', at(today), { name: '阿明' });
  const none = (m) => pointOf(m, /^未來 10 年財運平穩/);
  assert.equal(none(money(MID)).so, '穩穩累積就是最好的策略。');
  assert.equal(money(MID).closing, '錢是慢慢存出來的：守住存錢的規則，到老都穩。');
  assert.equal(none(money(DEC)).so, OLD_TOPIC.money.noneSo);
  assert.equal(money(DEC).closing, OLD_TOPIC.money.closing.none);
  assert.deepEqual(lintMaster(money(DEC), { birthYear: 1967, year: 2026 }), []);
});

test('少見的分支（虛構人物）：十年貴人平穩、下一個感情年、考試平穩、置產平穩，那幾年在 60 歲以後照長輩講', () => {
  // 貴人十年平穩（1967/6/7 08:00 男，59 歲）：年中從 59 歲排照大人，12/18 從 60 歲排照長輩
  const h = chartOf(inputOf(1967, 6, 7, 8), '男');
  const keep = (today) => pointOf(buildTopic('helpers', h(today), { name: '阿明' }), /^未來 10 年貴人運平穩$/).so;
  assert.equal(keep(MID), `貴人靠平常累積：${HELPER_LIFE.keep.work}`);
  assert.equal(keep(DEC), `貴人靠平常累積：${HELPER_LIFE.keep.old}`);
  // 1967/1/7（沒填出生時間和性別）12/18 看：10 年裡沒有感情運旺的年份，下一個是 2038（71 歲），
  // 不叫人「到那一年主動一點，想認識人、談婚嫁」
  const love = buildTopic('love', chartOf(inputOf(1967, 1, 7, null), '')(DEC), { name: '阿明' });
  const next = pointOf(love, /^下一個感情運旺的年份：/);
  assert.deepEqual([next.claim, next.so], ['下一個感情運旺的年份：2038（71 歲）', OLD_TOPIC.love.next]);
  // 考試十年平穩（二伯，拿掉流年資料）：年中照大人，12/18 照長輩（標題、怎麼做、叮嚀）
  const s = chartOf(inputOf(1967, 1, 1, 12), '男');
  const study = (today) => buildTopic('study', { ...s(today), lns: [], zyear: () => null }, { name: '二伯' });
  const [sm, sd] = [study(MID), study(DEC)];
  const flat = (m) => pointOf(m, /^未來 10 年/);
  assert.deepEqual([flat(sm).claim, flat(sm).so, sm.closing], ['未來 10 年考運平穩', '以自己的準備為主，想考的時候就排。', '考試靠準備不靠運氣：照計畫讀，想考就報。']);
  assert.deepEqual([flat(sd).claim, flat(sd).so, sd.closing], [OLD_TOPIC.study.none.claim, OLD_TOPIC.study.none.so, OLD_TOPIC.study.closing.none]);
  // 置產年看財庫被沖動：2027～2036 每一種財庫都會被沖到，2026 年 12 月看沒有十年平穩的人；
  // 2028～2037 只有財庫在丑（日主屬火）的人碰不到。1968/3/7 16:00 男（2027 年 59 歲）2027/12/18 看，從 2028（60 歲）起十年沒有置產年
  const DEC27 = { y: 2027, m: 12, d: 18 };
  const home = buildTopic('home', chartOf(inputOf(1968, 3, 7, 16), '男', DEC27)(DEC27), { name: '阿明' });
  assert.deepEqual([flat(home).claim, flat(home).so], [OLD_TOPIC.home.none.claim, OLD_TOPIC.home.none.so]);
  assert.deepEqual(home.years.good, []);
  for (const [m, by] of [[love, 1967], [sd, 1967], [home, 1968]]) {
    assert.deepEqual(lintMaster(m, { birthYear: by, year: by === 1968 ? 2027 : 2026 }), [], m.id);
    assert.doesNotMatch(m.closing, WORK_ONLY, m.id);
  }
});

test('60 位虛構的人（1966～1977 每年 × 5 個生日，含沒填時辰）年中、12/18：好年份整串在 60 歲以後照長輩講、跨過 60 歲分兩段、全在 60 歲前照舊；逐年看的原因照那一年的年紀；都過文案檢查', () => {
  const seen = { old: 0, mixed: 0, work: 0, rowOld: 0, rowWork: 0, 'care-old': 0, 'care-mixed': 0, 'care-work': 0 };
  for (let y = 1966; y <= 1977; y++) {
    for (const [m, d, h, g] of [[1, 15, 6, '男'], [4, 2, 9, '女'], [7, 20, 14, '男'], [10, 8, 22, '女'], [12, 25, null, '男']]) {
      const at = chartOf(inputOf(y, m, d, h), g);
      for (const today of [MID, DEC]) {
        const C = at(today);
        for (const { id } of TOPIC_LIST) {
          const tag = `${y}/${m}/${d} ${today.m}月 ${id}`;
          const t = buildTopic(id, C, { name: '阿明' });
          assert.deepEqual(lintMaster(t, { birthYear: y, year: 2026 }), [], tag);
          // 今年已滿 60（1966 年生）整張卡本來就是長輩，第三十二輪起照長輩講，不在這一輪的範圍
          if (C.life !== 'work') continue;
          if (id === 'health') {
            const p = pointOf(t, /^身體要多照顧：/);
            if (!p) continue;
            const k = kindOf(agesOf(p.claim));
            assert.deepEqual([p.so, p.sumSo], [soBy(p.claim, HEALTH[k].so), HEALTH[k].sumSo], tag);
            continue;
          }
          // 貴人「人際要防」：要防的年份也照那幾年的年紀（跨過 60 歲時合夥、借錢、作保一起講）
          const careP = id === 'helpers' ? pointOf(t, /^人際要防：/) : null;
          if (careP) {
            const k = kindOf(agesOf(careP.claim));
            seen[`care-${k}`] += 1;
            assert.equal(careP.so, soBy(careP.claim, k === 'mixed' ? MIXED_60.helpers.care : HELPER_LIFE.careSo[k]), tag);
          }
          const p = pointOf(t, GOOD);
          if (p) {
            const k = kindOf(agesOf(p.claim));
            seen[k] += 1;
            assert.equal(p.so, soBy(p.claim, SO[k][id]), tag);
            if (k === 'old') {
              assert.doesNotMatch(p.claim, /^(宜買房|考運旺)/, tag);
              // 叮嚀：財運、置產、考試照那幾年講；感情、貴人的叮嚀講現在怎麼做，照今年，但也不能有上班年紀才有的事
              if (id === 'love' || id === 'helpers') assert.doesNotMatch(t.closing, WORK_ONLY, tag);
              else assert.equal(t.closing, OLD_TOPIC[id].closing.later, tag);
            } else assert.match(p.claim, id === 'home' ? /^宜買房、搬家：/ : id === 'study' ? /^考運旺：/ : /./, tag);
          }
          for (const r of t.years.all) {
            const why = r.why.join('、');
            if (r.year - y >= 60) {
              assert.doesNotMatch(why, ROW_WORK, `${tag} ${r.year}`);
              if (ROW_OLD.test(why)) seen.rowOld += 1;
            } else {
              assert.doesNotMatch(why, ROW_OLD, `${tag} ${r.year}`);
              if (ROW_WORK.test(why)) seen.rowWork += 1;
            }
          }
        }
      }
    }
  }
  // 三種講法、兩種原因都真的碰到（不是沒有案例才過）
  for (const k of Object.keys(seen)) assert.ok(seen[k] >= (k === 'care-mixed' ? 3 : 10), `${k} ${seen[k]}`);
});
