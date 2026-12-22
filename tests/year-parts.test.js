// 綜合解讀的「今年」看整年（V2 第 6 輪 X3）：木星、土星換星座，瑪雅流年從生日換，照換的日子切段，同一年哪天打開都一樣。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signParts, since, overlap, partLabel, partsLabel, wholeYear, MIN_PART_DAYS } from '../js/core/year-parts.js';
import { buildReading } from '../js/core/reading.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { SIGNS } from '../js/core/zodiac.js';
import { addDays, isoDate } from '../js/core/date.js';

const day = (y, m, d) => ({ y, m, d });
const said = (parts) => parts.map((p) => `${partLabel(p).trim() || '整年'} ${SIGNS[p.sign].name.replace('座', '')}`);

test('木星、土星換星座的日子和天文年曆一樣（台北時間）；逆行退回前一座也切一段，整年都在同一座就只有一段', () => {
  assert.deepEqual(said(signParts('Jupiter', 2026)), ['6/29 以前 巨蟹', '6/30 起 獅子']);
  assert.deepEqual(said(signParts('Saturn', 2026)), ['2/13 以前 雙魚', '2/14 起 牡羊']);
  assert.deepEqual(said(signParts('Saturn', 2025)), ['5/24 以前 雙魚', '5/25–8/31 牡羊', '9/1 起 雙魚']);
  assert.deepEqual(said(signParts('Jupiter', 2022)), ['5/10 以前 雙魚', '5/11–10/27 牡羊', '10/28–12/19 雙魚', '12/20 起 牡羊']);
  assert.deepEqual(said(signParts('Saturn', 2022)), ['整年 水瓶']);
});

test('每一年的分段頭尾是 1/1 和 12/31、中間一天不漏不疊；算過的年份直接拿上次的（名單上每個人都用同一年）', () => {
  for (const y of [1950, 2000, 2032, 2035, 2060]) {
    for (const k of ['Jupiter', 'Saturn']) {
      const parts = signParts(k, y);
      assert.equal(isoDate(parts[0].from), `${y}-01-01`);
      assert.equal(isoDate(parts.at(-1).to), `${y}-12-31`);
      for (let i = 1; i < parts.length; i += 1) {
        assert.equal(isoDate(parts[i].from), isoDate(addDays(parts[i - 1].to, 1)), `${k} ${y}`);
        assert.notEqual(parts[i].sign, parts[i - 1].sign, `${k} ${y}`);
      }
      assert.equal(signParts(k, y), parts);
    }
  }
});

test('段落的寫法：整年不寫日期、頭一段寫以前、最後一段寫起、中間寫起訖；同一個星座來回兩次併成一句', () => {
  const P = (a, b) => ({ from: day(2026, ...a), to: day(2026, ...b) });
  assert.equal(partLabel(P([1, 1], [12, 31])), '');
  assert.equal(partLabel(P([1, 1], [6, 29])), '6/29 以前');
  assert.equal(partLabel(P([6, 30], [12, 31])), '6/30 起');
  assert.equal(partLabel(P([2, 14], [6, 29])), '2/14–6/29 ', '數字結尾留一格，後面直接接中文');
  assert.equal(partsLabel([P([4, 12], [6, 25]), P([11, 30], [12, 31])]), '4/12–6/25、11/30 起');
});

test('兩顆行星疊在一起：任何一邊換了就切；今年才出生的孩子從生日那天起', () => {
  const got = overlap(signParts('Jupiter', 2026), signParts('Saturn', 2026), (j, t) => ({ pair: `${SIGNS[j.sign].name}${SIGNS[t.sign].name}` }));
  assert.deepEqual(got.map((p) => `${partLabel(p).trim()} ${p.pair}`), ['2/13 以前 巨蟹座雙魚座', '2/14–6/29 巨蟹座牡羊座', '6/30 起 獅子座牡羊座']);
  const born = since(signParts('Jupiter', 2026), day(2026, 7, 15));
  assert.deepEqual(born.map((p) => [isoDate(p.from), isoDate(p.to)]), [['2026-07-15', '2026-12-31']]);
  assert.deepEqual(since(signParts('Jupiter', 2026), day(2026, 3, 1)).map((p) => isoDate(p.from)), ['2026-03-01', '2026-06-30']);
});

test('整年的好壞：順或辛苦的日子加起來滿四個月才算；兩邊都滿是好壞參半，同時好壞都有的那段兩邊都算', () => {
  const days = (...list) => { let from = day(2026, 1, 1); return list.map(([tone, n]) => { const p = { from, to: addDays(from, n - 1), tone }; from = addDays(from, n); return p; }); };
  assert.equal(MIN_PART_DAYS, 120);
  assert.equal(wholeYear(days(['bad', 44], ['good', 321])), 'good', '六個禮拜的考驗不能說整年辛苦');
  assert.equal(wholeYear(days(['good', 119], ['neutral', 246])), 'neutral');
  assert.equal(wholeYear(days(['good', 120], ['neutral', 245])), 'good');
  assert.equal(wholeYear(days(['good', 60], ['neutral', 200], ['good', 60], ['neutral', 45])), 'good', '分兩段加起來滿四個月也算');
  assert.equal(wholeYear(days(['good', 180], ['bad', 185])), 'mixed', '上半年順、下半年辛苦不能只剩一邊');
  assert.equal(wholeYear(days(['mixed', 365])), 'mixed');
  assert.equal(wholeYear(days(['mixed', 100], ['bad', 100], ['neutral', 165])), 'bad', '順的只有 100 天，辛苦的 200 天');
  assert.equal(wholeYear(days(['neutral', 365])), 'neutral');
});

const read = (date, today) => {
  const I = { date, time: null, tz: 'Asia/Taipei', place: null, fold: null };
  return buildReading({ natal: buildNatal(I), bazi: buildBazi(I, { gender: '女', today }), birth: date, maya: computeMaya(date), today, gender: '女' });
};
const point = (r, system) => r.areas.find((a) => a.id === 'year').points.find((p) => p.system === system).text;

test('同一年哪天打開都一樣：3 月 1 日和 12 月 19 日，各家今年的好壞、點名的事、占星和瑪雅的原文都一字不差', () => {
  // 以前占星看打開那天的木星土星、瑪雅看當下那一輪：264 位虛構人物有 165 位占星不同、209 位瑪雅不同
  let changed = 0;
  for (const [y, m, d] of [[1948, 3, 12], [1962, 11, 20], [1969, 5, 5], [1975, 9, 28], [1988, 3, 3], [1990, 8, 15], [1992, 3, 9], [2004, 2, 29], [2011, 9, 9], [2020, 5, 5]]) {
    for (const year of [2025, 2026]) {
      const [a, b] = [day(year, 3, 1), day(year, 12, 19)].map((t) => read(day(y, m, d), t));
      assert.deepEqual(a.signals.year, b.signals.year, `${y}/${m}/${d} ${year}`);
      for (const s of ['占星', '瑪雅']) assert.equal(point(a, s), point(b, s), `${y}/${m}/${d} ${year} ${s}`);
      if (/\d+\/\d+ (以前|起)/.test(point(a, '占星'))) changed += 1;
    }
  }
  assert.equal(changed, 20, '這兩年木星、土星都有換座，每個人都要寫出日期');
});

test('占星寫出哪幾天在哪個星座、是什麼意思；依據連不到四個月、沒算進整年的那一段也列出來', () => {
  const r = read(day(1990, 8, 15), day(2026, 3, 1));
  assert.equal(point(r, '占星'), '木星 6/29 以前在巨蟹座，和你的太陽成半六分相：好運要自己去創造，別只等機會。6/30 起在獅子座，成合相：機會與貴人比較多，適合擴展。'
    + '土星 2/13 以前在雙魚座，和你的太陽成梅花相位：責任與考驗變多，穩紮穩打最重要。2/14 起在牡羊座，成三分相：壓力可控，適合長期規劃、累積實力。');
  const sky = r.signals.year.find((s) => s.system === '占星');
  assert.equal(sky.tone, 'good');
  assert.equal(sky.text, '木星 6/30 起和你的太陽成合相（有機會），土星 2/13 以前和你的太陽成梅花相位（有考驗）、2/14 起成三分相（穩定）');
  // 逆行退回前一座：同一個星座只講一次，兩段日期併在一起；整年都在同一座寫「整年」
  const retro = read(day(1990, 8, 15), day(2022, 7, 1));
  assert.match(point(retro, '占星'), /^木星 5\/10 以前、10\/28–12\/19 在雙魚座，和你的太陽成梅花相位：.+5\/11–10\/27、12\/20 起在牡羊座，成三分相：.+土星整年在水瓶座，和你的太陽成對分相：/);
});

test('瑪雅的流年從生日換：生日前後兩個都寫；生日是 1 月 1 日、今年才出生的只有一個，出生以前的不算', () => {
  const r = read(day(1990, 8, 15), day(2026, 3, 1));
  assert.equal(point(r, '瑪雅'), '流年印記 8/14 以前是 KIN 144「磁性黃種子」：關鍵字「目標、覺察、開花」，常問自己：我想完成的是什麼？8/15 起是 KIN 249「月亮紅月」：關鍵字「淨化、流動、宇宙之水」，常問自己：擋在前面的是什麼？');
  // 小寶 2020/5/5：前一輪是支持位、後一輪是挑戰位，兩段都滿四個月 → 好壞參半，依據寫出各是哪幾天
  const kid = read(day(2020, 5, 5), day(2026, 12, 19)).signals.year.find((s) => s.system === '瑪雅');
  assert.equal(kid.tone, 'mixed');
  assert.equal(kid.text, '5/4 以前的流年印記電力白風是你的支持位，5/5 起的流年印記自我存在藍手是你的挑戰位');
  const first = point(read(day(1991, 1, 1), day(2026, 7, 1)), '瑪雅');
  assert.match(first, /^流年印記是 KIN \d+「[^」]+」：關鍵字/);
  assert.equal(first.match(/KIN/g).length, 1);
  // 2026/9/20 出生：占星、瑪雅都從那天起，不寫出生以前的日子
  const baby = read(day(2026, 9, 20), day(2026, 12, 19));
  assert.match(point(baby, '占星'), /^木星 9\/20 起在獅子座.+土星 9\/20 起在牡羊座/);
  assert.match(point(baby, '瑪雅'), /^流年印記 9\/20 起是 KIN \d+「[^」]+」：/);
  assert.equal(baby.signals.year.find((s) => s.system === '占星').tone, 'neutral', '出生到年底不到四個月，不判整年好壞');
});
