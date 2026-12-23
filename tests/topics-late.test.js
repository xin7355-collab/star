// 人生專題的年份（第三十七輪）。2026-12-18 用 205 位虛構的人（1940～2020 每兩年 × 5 個生日；大人 105、長輩 70、孩子 30）看：
// 12 月還把今年排進財運、感情、貴人、置產、考試的年份（大人考試 54 位、感情 47 位、財運 45 位、置產 39 位、貴人 35 位），
// 叮嚀叫人「想考的證照今年就報」「今年拼一下就有」，那一年的流年到立春只剩七週。
// 改成：離下一個立春 90 天內（age.js 的 lateInYear，和工作頁同一條線）十年從明年排，叮嚀的「今年」看今年（12 月是 thisYear；
// 隔年 1 月看月曆，第五十二輪，見 topics-closing-calendar.test.js）；
// 健康照列今年（要多照顧身體的提醒，和人生時間軸同一套）。年中照舊。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic, TOPIC_LIST, whenClosing } from '../js/core/topics.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildReading } from '../js/core/reading.js';
import { computeMaya } from '../js/core/maya.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { pickTop } from '../js/ui/master.js';
import { lintMaster } from './helpers/copy-lint.js';

const DEC = { y: 2026, m: 12, d: 18 };
const MID = { y: 2026, m: 6, d: 15 };
const table = yearMutagenTable();
const inputOf = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: h === null ? null : { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const range = (from) => Array.from({ length: 10 }, (_, i) => from + i);
const plain = (x) => JSON.parse(JSON.stringify(x));

/** 盤只排一次（12/18），回傳「今天是哪一天」的人生專題資料：兩個日子只差在年份從哪一年排 */
function chartOf(I, gender) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today: DEC });
  const ziwei = I.time && gender ? buildZiwei(I, { gender, at: DEC }) : null;
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today: DEC, gender, bloodType: '' });
  return (today) => topicContext({ bazi, ziwei, natal, reading: R, gender, today, table: ziwei ? table : null, lifePath: R.lifePathNumber });
}
const topOf = (m) => pickTop(m.points).map((p) => p.claim);
const textsOf = (m) => [m.lead, m.badge, m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so, p.sumSo])].filter(Boolean);

test('今年的流年剩不到三個月（11/6 到立春前）：十年從明年排，「今年」照舊是今年；11/5 以前、立春過後照舊', () => {
  const at = chartOf(inputOf(1990, 8, 15, 6, 20), '男');
  const shape = (C) => [C.thisYear, C.late, C.years];
  // 11/5 離立春（2/4）還有 91 天：照舊從今年排
  assert.deepEqual(shape(at({ y: 2026, m: 11, d: 5 })), [2026, false, range(2026)]);
  // 11/6 起從明年排；流年的今年還是 2026（叮嚀的「今年」看它；年紀看日曆的今年，見 topics-calendar-age.test.js）
  assert.deepEqual(shape(at({ y: 2026, m: 11, d: 6 })), [2026, true, range(2027)]);
  // 國曆過年後、立春前：月曆上是 2027，流年還是 2026，從 2027 排
  assert.deepEqual(shape(at({ y: 2027, m: 1, d: 20 })), [2026, true, range(2027)]);
  // 立春過後：2027 的流年剛開始，照舊從今年排
  assert.deepEqual(shape(at({ y: 2027, m: 2, d: 10 })), [2027, false, range(2027)]);
  // 流年跟著年份排
  assert.deepEqual(at(DEC).lns.map((l) => l.year), range(2027));
  // 沒有八字也有今年
  assert.equal(topicContext({ today: DEC }).thisYear, 2026);
});

test('叮嚀的「今年」看今年，不看年份的第一年：12 月年份從明年排，明年的好年份不能講成「今年就報」', () => {
  const o = { now: '今年', later: (y) => `${y}起`, none: '沒有' };
  const dec = { years: range(2027), thisYear: 2026, bazi: null };
  assert.equal(whenClosing(dec, [{ year: 2027 }], o), '2027 年起');
  assert.equal(whenClosing({ ...dec, thisYear: 2027 }, [{ year: 2027 }], o), '今年');
});

test('虛構的王小明（1990/8/15 06:20 男）與姑婆（1948/3/12 10:00 女）12/18：財運、置產不排 2026，叮嚀不叫人今年拼；健康和年中一模一樣', () => {
  const at = chartOf(inputOf(1990, 8, 15, 6, 20), '男');
  const [mid, dec] = [at(MID), at(DEC)];
  // 改以前 12/18 看就是年中這兩句：「財運旺：2026（36 歲）最旺…」「今年拼一下就有」
  assert.ok(topOf(buildTopic('money', mid)).includes('財運旺：2026（36 歲）最旺、2027（37 歲）、2034（44 歲）'));
  assert.equal(buildTopic('money', mid).closing, '今年拼一下就有：賺到的先存起來。');
  assert.ok(topOf(buildTopic('money', dec)).includes('財運旺：2027（37 歲）、2034（44 歲）、2036（46 歲）'));
  assert.equal(buildTopic('money', dec).closing, '現在把本事練好、存款存好：財運到了才接得住，不用急。');
  // 置產：2026 財庫被沖動，12 月只剩七週；下一次是 2036
  assert.ok(topOf(buildTopic('home', mid)).includes('宜買房、搬家：2026（36 歲）'));
  assert.ok(topOf(buildTopic('home', dec)).includes('宜買房、搬家：2036（46 歲）'));
  assert.equal(buildTopic('home', dec).closing, '頭期款從現在開始存：時機到了再出手，不用急。');
  for (const id of ['money', 'love', 'helpers', 'home', 'study']) assert.deepEqual(buildTopic(id, dec).years.all.map((y) => y.year), range(2027), id);
  // 健康：要多照顧身體的提醒照列今年，和人生時間軸同一段
  assert.deepEqual(plain(buildTopic('health', dec)), plain(buildTopic('health', mid)));
  assert.ok(topOf(buildTopic('health', dec)).includes('身體要多照顧：2026（36 歲）、2032（42 歲）'));

  // 長輩：整修、搬家不排 2026，叮嚀用「以後」那一句
  const g = chartOf(inputOf(1948, 3, 12, 10), '女');
  const home = (today) => buildTopic('home', g(today), { name: '姑婆' });
  assert.ok(topOf(home(MID)).includes('宜整修、搬家：2026（78 歲）、2027（79 歲）最好'));
  assert.equal(home(MID).closing, '要整修、換屋的，資金先備好、家人先商量好就動手。');
  assert.ok(topOf(home(DEC)).includes('宜整修、搬家：2027（79 歲）最好、2035（87 歲）'));
  assert.equal(home(DEC).closing, '資金先備好：時機到了再出手，不用急。');
});

test('孩子（小寶 2020/5/5 10:00 男，6 歲）12/18：財運、感情、置產照舊從 18 歲起，說明行寫今年的歲數；考試從明年排，叮嚀不叫孩子今年報名；健康照列今年', () => {
  const at = chartOf(inputOf(2020, 5, 5, 10), '男');
  const [mid, dec] = [at(MID), at(DEC)];
  const of = (id, C) => buildTopic(id, C, { name: '小寶' });
  for (const id of ['money', 'love', 'home']) {
    assert.deepEqual(of(id, dec).years.all.map((y) => y.year), range(2038), id);
    assert.match(of(id, dec).lead, /^小寶今年 6 歲，/, id);
    assert.deepEqual(plain(of(id, dec)), plain(of(id, mid)), `${id}：長大以後的年份和今天是幾月無關`);
  }
  const s = of('study', dec);
  assert.deepEqual(s.years.all.map((y) => y.year), range(2027));
  // 2028、2031 只碰到文昌、沒有別的好條件，不算考運旺（神煞只往上加，2026-12-22）
  assert.ok(topOf(s).includes('考運旺：2027（7 歲）、2035（15 歲）、2036（16 歲）'));
  assert.equal(of('study', mid).closing, '想參加的檢定、比賽今年就報名：拼一下就有。');
  assert.equal(s.closing, '現在開始準備：考運一到，拼一下就有。');
  assert.deepEqual(of('health', dec).years.all.map((y) => y.year), range(2026));
});

test('63 位虛構的人（1940～2020 每四年 × 3 個生日，含沒填時辰）12/18 看：財運、感情、貴人、置產、考試不寫 2026、叮嚀不講今年；斷語、標籤、孩子的說明行和年中一樣；健康和年中一模一樣；都過文案檢查', () => {
  const seen = { midNow: 0, mid2026: 0 };
  for (let y = 1940; y <= 2020; y += 4) {
    for (const [m, d, h, g] of [[1, 15, 6, '男'], [7, 20, 14, '女'], [12, 25, null, '男']]) {
      const at = chartOf(inputOf(y, m, d, h), g);
      const [mid, dec] = [at(MID), at(DEC)];
      for (const { id } of TOPIC_LIST) {
        const tag = `${y}/${m}/${d} ${id}`;
        const [a, b] = [buildTopic(id, mid, { name: '阿明' }), buildTopic(id, dec, { name: '阿明' })];
        assert.deepEqual(lintMaster(b, { birthYear: y, year: 2026 }), [], tag);
        if (id === 'health') {
          assert.deepEqual(plain(b), plain(a), tag);
          continue;
        }
        assert.equal(b.years.all[0].year, b.grown ? b.grown.from : 2027, tag);
        assert.deepEqual(textsOf(b).filter((t) => /2026（/.test(t)), [], tag);
        assert.doesNotMatch(b.closing, /今年/, tag);
        assert.deepEqual([b.verdict, b.badge, b.lead || ''], [a.verdict, a.badge, a.lead || ''], tag);
        if (/今年/.test(a.closing)) seen.midNow += 1;
        if (textsOf(a).some((t) => /2026（/.test(t))) seen.mid2026 += 1;
      }
    }
  }
  // 年中確實有「今年…」的叮嚀和排在 2026 的年份（不然上面沒測到東西）
  assert.ok(seen.midNow >= 20 && seen.mid2026 >= 60, JSON.stringify(seen));
});

test('健康和人生時間軸 12 月也是同一套：時間軸列「身體健康」的年份（含今年）健康專題都講到', () => {
  let thisYear = 0;
  for (const I of [inputOf(1960, 1, 3, 10), inputOf(1960, 3, 3, 10), inputOf(1960, 5, 3, 10), inputOf(1990, 8, 15, 6, 20)]) {
    const bazi = buildBazi(I, { gender: '男', today: DEC });
    const L = buildLifeline({ bazi, natal: null, birth: I.date, today: DEC, gender: '男' });
    const lineYears = L.years.filter((y) => y.focus.some((f) => f.topic === 'health')).map((y) => y.year);
    const m = buildTopic('health', topicContext({ bazi, gender: '男', today: DEC }));
    const text = [m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so])].join('\n');
    const label = `${I.date.y}-${I.date.m}-${I.date.d}`;
    assert.ok(lineYears.length, `${label} 這張盤時間軸要有身體健康（測試資料不對）`);
    for (const y of lineYears) assert.ok(text.includes(String(y)), `${label}：時間軸 ${y} 有身體健康，健康專題沒講`);
    if (lineYears.includes(2026)) thisYear += 1;
  }
  assert.ok(thisYear >= 1, '至少一張盤今年就有身體健康（12 月還列在時間軸上）');
});
