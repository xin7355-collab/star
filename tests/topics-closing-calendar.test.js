// 人生專題老師叮嚀的「今年」看月曆（第五十二輪）。2026-12-19 用虛構人物重現：隔年 1 月（立春前）看，叮嚀還照流年的今年
// （立春年，1 月還是 2026）分支——健康寫「2027 年（77 歲）前把健康檢查排好」（月曆上已經是 2027 年，讀起來像期限過了）、
// 最早要照顧的是還沒過完的 2026 流年時寫「今年健康檢查先排好」（「今年」被讀成 2027）；財運、置產、考試寫
// 「財運到了才接得住，不用急」「時機到了再出手，不用急」「現在開始準備：考運一到…」，好年份的流年兩週後就開始，
// 立春後同一個人寫「今年拼一下就有」「看到對的就出手」「想考的證照今年就報」。201 位虛構的人 × 6 個專題，1 月和立春後的叮嚀 341 組不一樣。
// 改成 whenClosing 的「今年」看 today.y：1 月和立春後同一句；健康最早要照顧的是去年的流年時寫「健康檢查現在就排好」。
// 12 月（月曆和流年同一年）一字不變。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic, TOPIC_LIST, whenClosing } from '../js/core/topics.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildReading } from '../js/core/reading.js';
import { computeMaya } from '../js/core/maya.js';
import { pickTop } from '../js/ui/master.js';
import { lintMaster } from './helpers/copy-lint.js';

const DEC = { y: 2026, m: 12, d: 19 };
const JAN = { y: 2027, m: 1, d: 20 }; // 國曆過年後、立春（2/4）前：流年還是 2026
const FEB = { y: 2027, m: 2, d: 3 }; // 立春前一天
const MAR = { y: 2027, m: 3, d: 1 }; // 立春後
const table = yearMutagenTable();
const inputOf = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });

/** 盤只排一次（12/19），回傳「今天是哪一天」的人生專題資料：幾個日子只差在今天 */
function chartOf(I, gender) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today: DEC });
  const ziwei = buildZiwei(I, { gender, at: DEC });
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today: DEC, gender, bloodType: '' });
  return (today) => topicContext({ bazi, ziwei, natal, reading: R, gender, today, table, lifePath: R.lifePathNumber });
}
// 虛構人物：王小明（1990/8/15 06:20 男）、阿公（1950/9/9 22:00 男，最早要照顧身體的是 2027）、
// 阿嬤（1951/6/1 10:00 女，最早要照顧身體的是 2026 的流年）
const WANG = chartOf(inputOf(1990, 8, 15, 6, 20), '男');
const GONG = chartOf(inputOf(1950, 9, 9, 22), '男');
const MA = chartOf(inputOf(1951, 6, 1, 10), '女');
const close = (at, id, today, name = '你') => buildTopic(id, at(today), { name }).closing;
const health = (weak, mid) => `五行總會偏一邊，顧好「${weak}」就好：${mid}，不舒服就早點看醫生。`;

test('隔年 1 月（立春前）看：叮嚀的「今年」是月曆的今年，健康以外的專題和立春後同一句（王小明的財運、考試，阿公的置產、進修）；12 月照舊', () => {
  for (const day of [JAN, FEB]) {
    // 王小明的財運、考運最早的好年份是 2027：1 月看月曆就是今年
    assert.equal(close(WANG, 'money', day), '今年拼一下就有：賺到的先存起來。');
    assert.equal(close(WANG, 'study', day), '想考的證照今年就報：拼一下就有。');
    // 阿公（77 歲）整修、進修的好年份是 2027
    assert.equal(close(GONG, 'home', day, '阿公'), '要整修、換屋的，資金先備好、家人先商量好就動手。');
    assert.equal(close(GONG, 'study', day, '阿公'), '想學的課今年就報名：學東西不分年紀。');
    for (const [at, name] of [[WANG, '你'], [GONG, '阿公'], [MA, '阿嬤']]) {
      for (const { id } of TOPIC_LIST) if (id !== 'health') assert.equal(close(at, id, day, name), close(at, id, MAR, name), `${name} ${id} ${day.m}/${day.d}`);
    }
  }
  // 對照：12 月（月曆和流年都是 2026）好年份在明年，照舊講現在先準備（第三十七輪）
  assert.equal(close(WANG, 'money', DEC), '現在把本事練好、存款存好：財運到了才接得住，不用急。');
  assert.equal(close(WANG, 'study', DEC), '現在開始準備：考運一到，拼一下就有。');
  assert.equal(close(GONG, 'home', DEC, '阿公'), '資金先備好：時機到了再出手，不用急。');
  assert.equal(close(GONG, 'study', DEC, '阿公'), '想學的先列出來，慢慢準備：學東西不分年紀。');
});

test('健康：1 月最早要照顧的是月曆的今年寫「今年健康檢查先排好」、是還沒過完的去年流年寫「健康檢查現在就排好」，不寫已經到了的「2027 年前」', () => {
  for (const day of [JAN, FEB]) {
    // 阿公：最早要照顧的是 2027，月曆上就是今年（以前寫「2027 年（77 歲）前把健康檢查排好」）
    assert.equal(close(GONG, 'health', day, '阿公'), health('水', '今年健康檢查先排好'));
    // 阿嬤、王小明：最早要照顧的是 2026 的流年，到立春才過完（以前寫「今年健康檢查先排好」，「今年」被讀成 2027）
    assert.equal(close(MA, 'health', day, '阿嬤'), health('木', '健康檢查現在就排好'));
    assert.equal(close(WANG, 'health', day), health('火', '健康檢查現在就排好'));
  }
  // 年份照舊：1 月健康照列還沒過完的 2026 流年（和人生時間軸同一段，第三十七輪）
  const jan = buildTopic('health', WANG(JAN));
  assert.equal(jan.years.all[0].year, 2026);
  assert.ok(pickTop(jan.points).some((p) => p.claim === '身體要多照顧：2026（36 歲）、2032（42 歲）'));
  // 對照：12 月照舊；立春後 2026 的流年過完了，照下一個要照顧的年份講
  assert.equal(close(GONG, 'health', DEC, '阿公'), health('水', '2027 年（77 歲）前把健康檢查排好'));
  assert.equal(close(MA, 'health', DEC, '阿嬤'), health('木', '今年健康檢查先排好'));
  assert.equal(close(WANG, 'health', DEC), health('火', '今年健康檢查先排好'));
  assert.equal(close(GONG, 'health', MAR, '阿公'), health('水', '今年健康檢查先排好'));
  assert.equal(close(MA, 'health', MAR, '阿嬤'), health('木', '2029 年（78 歲）前把健康檢查排好'));
  assert.equal(close(WANG, 'health', MAR), health('火', '2030 年（40 歲）前把健康檢查排好'));
});

test('whenClosing 的年份分支：今年看 today.y；1 月最早的年份是去年的流年時用 running（沒給就用 now）；沒有 today 時看 thisYear', () => {
  const o = { now: '今年', running: '現在', later: (y) => `${y}起`, none: '沒有' };
  const jan = { thisYear: 2026, today: JAN, bazi: null };
  assert.equal(whenClosing(jan, [{ year: 2026 }, { year: 2030 }], o), '現在');
  assert.equal(whenClosing(jan, [{ year: 2029 }, { year: 2027 }], o), '今年', '挑最早的一年');
  assert.equal(whenClosing(jan, [{ year: 2028 }], o), '2028 年起');
  assert.equal(whenClosing(jan, [], o), '沒有');
  assert.equal(whenClosing(jan, [{ year: 2026 }], { ...o, running: undefined }), '今年');
  // 12 月：月曆和流年同一年，明年的好年份照舊講以後
  const dec = { thisYear: 2026, today: DEC, bazi: null };
  assert.equal(whenClosing(dec, [{ year: 2026 }], o), '今年');
  assert.equal(whenClosing(dec, [{ year: 2027 }], o), '2027 年起');
  // 手做的資料沒有 today：看 thisYear
  assert.equal(whenClosing({ thisYear: 2027, bazi: null }, [{ year: 2027 }], o), '今年');
  assert.equal(whenClosing({ thisYear: 2026, bazi: null }, [{ year: 2027 }], o), '2027 年起');
});

test('72 位虛構的人（1948～2017 每三年 × 三種生日時辰）：1 月、立春前一天的叮嚀和立春後同一句（健康以外）；健康不寫月曆上已經到了的年份；都過文案檢查', () => {
  const seen = { changed: 0, running: 0, now: 0, later: 0, none: 0 };
  for (let y = 1948; y <= 2017; y += 3) {
    for (const [m, d, h, g] of [[1, 15, 6, '男'], [6, 1, 10, '女'], [9, 9, 22, '男']]) {
      const at = chartOf(inputOf(y, m, d, h), g);
      const tag = `${y}/${m}/${d}`;
      const [dec, jan, feb, mar] = [at(DEC), at(JAN), at(FEB), at(MAR)];
      for (const { id } of TOPIC_LIST) {
        const a = buildTopic(id, jan, { name: '阿明' });
        assert.deepEqual(lintMaster(a, { birthYear: y, year: 2027 }), [], `${tag} ${id}`);
        if (id === 'health') continue;
        const b = buildTopic(id, mar, { name: '阿明' }).closing;
        assert.equal(a.closing, b, `${tag} ${id}`);
        assert.equal(buildTopic(id, feb, { name: '阿明' }).closing, b, `${tag} ${id} 2/3`);
        if (buildTopic(id, dec, { name: '阿明' }).closing !== a.closing) seen.changed += 1;
      }
      // 健康：最早要照顧的那一年決定叮嚀；期限只寫還沒到的年份
      const hj = buildTopic('health', jan, { name: '阿明' });
      const first = hj.years.care.map((x) => x.year).sort((p, q) => p - q)[0];
      const mid = hj.closing.replace(/^五行總會偏一邊，顧好「.」就好：/, '').replace(/，不舒服就早點看醫生。$/, '');
      if (first === undefined) { seen.none += 1; assert.equal(mid, '作息正常、每年健檢', tag); }
      else if (first === 2026) { seen.running += 1; assert.equal(mid, '健康檢查現在就排好', tag); }
      else if (first === 2027) { seen.now += 1; assert.equal(mid, '今年健康檢查先排好', tag); }
      else { seen.later += 1; assert.equal(mid, `${first} 年（${first - y} 歲）前把健康檢查排好`, tag); }
      for (const [, yy] of hj.closing.matchAll(/((?:19|20)\d{2}) 年（\d+ 歲）前/g)) assert.ok(Number(yy) > 2027, `${tag}：${hj.closing}`);
      assert.equal(buildTopic('health', feb, { name: '阿明' }).closing, hj.closing, `${tag} 健康 2/3`);
    }
  }
  // 每一種情形都有測到，不是空轉
  assert.ok(seen.changed >= 20 && seen.running >= 5 && seen.now >= 5 && seen.later >= 5, JSON.stringify(seen));
});
