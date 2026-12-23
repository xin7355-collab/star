import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei, timeIndexOf, GRID } from '../js/core/ziwei.js';
import { computeMaya, compareMaya, explainCompare } from '../js/core/maya.js';
import { MAYA_KEYWORD_TEXT } from '../js/core/reading-texts.js';
import { lifePath, birthdayNumber, grid, gridWithTalent, LINES, MEANINGS, MISSING_TEXT, MANY_TEXT } from '../js/core/numerology.js';
import { chengGu, chengGuByLunarYear, shichenIndex, formatWeight } from '../js/core/chenggu.js';
import { yearCells, monthsLeft } from '../js/core/span-cells.js';
import { chartsOf, PEOPLE } from './helpers/people.js';
import { GLOSSARY } from '../js/core/glossary.js';
import { buildReading } from '../js/core/reading.js';
import { ziweiMethod } from '../js/core/schools.js';

test('紫微交界提醒：離換時辰 10 分鐘內列出另一邊的命宮；晚子時和隔天早子時是同一張盤，不提醒', () => {
  const z = (date, h, mi) => buildZiwei({ date, time: { h, mi }, tz: 'Asia/Taipei', place: null }, { gender: '男' });
  const d = { y: 1990, m: 8, d: 15 };
  assert.match(z(d, 13, 5).uncertain.join(''), /早 6 分鐘，就是午時，命宮會在「丑」宮（紫微、破軍），不是現在的「子」宮（天機）/);
  assert.match(z(d, 22, 55).uncertain.join(''), /晚 5 分鐘，就是晚子時，命宮會在「未」宮（天府）/);
  // 23:55 靠近 0 點那條線：兩邊是同一張盤，不出時辰交界提醒；子時換日的設定交界提醒（V2 B4）另外一條測
  assert.deepEqual(z(d, 23, 55).uncertain.filter((t) => !t.startsWith('23 點後出生，')), []);
  assert.deepEqual(z({ y: 1990, m: 8, d: 16 }, 0, 5).uncertain, []);
  assert.deepEqual(z(d, 12, 30).uncertain, []);
});

test('紫微：14 主星位置與 tianji 交叉驗算一致（1990-08-15 06:20 男）', () => {
  const z = buildZiwei({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: null }, { gender: '男', at: { y: 2026, m: 11, d: 24 } });
  assert.equal(z.ok, true);
  assert.equal(z.soulBranch, '辰');
  assert.equal(z.fiveElementsClass, '金四局');
  const stars = {};
  for (const p of z.palaces) for (const s of p.major) stars[s.name] = p.branch;
  assert.deepEqual(stars, { 太陽: '寅', 巨門: '寅', 天相: '卯', 天機: '辰', 天梁: '辰', 紫微: '巳', 七殺: '巳', 廉貞: '酉', 破軍: '酉', 天府: '亥', 天同: '子', 太陰: '子', 武曲: '丑', 貪狼: '丑' });
  assert.equal(z.palaces.length, 12);
  assert.equal(new Set(z.palaces.map((p) => p.grid.join(','))).size, 12);
  assert.ok(z.horoscope && z.horoscope.yearlyMutagen.length === 4);
  assert.ok(z.palaces.some((p) => p.name === '命宮'));
});

test('紫微：命盤中間的農曆日期是台灣繁體（閏月、臘月），雜曜「台輔」不跟著轉', () => {
  const z = (y, m, d) => buildZiwei({ date: { y, m, d }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null }, { gender: '男' });
  // 2020-05-30 是農曆閏四月初八；2021-01-20 是農曆二〇二〇年十二月（臘月）初八
  assert.equal(z(2020, 5, 30).lunarDate, '二〇二〇年閏四月初八');
  assert.equal(z(2021, 1, 20).lunarDate, '二〇二〇年臘月初八');
  // iztro 的星名本來就是繁體，只轉日期那一欄：有台輔的盤不能變成「臺輔」
  const all = [z(2020, 5, 30), z(2021, 1, 20), z(1990, 8, 15)].flatMap((c) => c.palaces.flatMap((p) => [...p.minor.map((x) => x.name), ...p.adjective]));
  assert.ok(all.includes('台輔') && !all.includes('臺輔'));
});

// V2 B3：命盤卡、存紀錄沒標用了哪一種排法；設定提示說年分界「四化跟著變」、中州派漏列截路與空亡，實際影響和提示不符
test('紫微排法：排法字樣照設定換；中州派只差 8 顆雜曜（主星、四化一樣）；年分界讓四化、大限順逆、五行局一定換（V2 B3）', () => {
  assert.equal(ziweiMethod(), '通行版・正月初一換年・23 點換日');
  assert.equal(ziweiMethod({ school: 'zhongzhou', yearDivide: 'exact', sect: 2 }), '中州派・立春換年・0 點換日');
  // 命盤分頁直接把排盤用的那份設定（還有性別、時間校正等欄位）丟進來
  assert.equal(ziweiMethod({ gender: '女', solarTime: 'true', sect: 1, school: 'default', yearDivide: 'exact' }), '通行版・立春換年・23 點換日');
  const z = (date, h, gender, o = {}) => buildZiwei({ date, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null }, { gender, ...o });
  // 中州派：主星、輔星、四化逐宮一樣，差的雜曜全部列在提示裡（以前漏了截路、空亡）
  const diff = new Set();
  for (let y = 1950; y <= 2010; y += 6) {
    for (const m of [1, 4, 7, 10]) {
      const d = { y, m, d: 1 + ((y * m) % 27) };
      const g = m % 2 ? '男' : '女';
      const a = z(d, (y + m) % 24, g);
      const b = z(d, (y + m) % 24, g, { school: 'zhongzhou' });
      assert.deepEqual(b.palaces.map((p) => [p.major, p.minor]), a.palaces.map((p) => [p.major, p.minor]), `${y}/${m}`);
      a.palaces.forEach((p, i) => {
        const q = b.palaces[i].adjective;
        for (const x of p.adjective) if (!q.includes(x)) diff.add(x);
        for (const x of q) if (!p.adjective.includes(x)) diff.add(x);
      });
    }
  }
  assert.deepEqual([...diff].sort(), ['劫殺', '截路', '截空', '空亡', '龍德', '大耗', '天傷', '天使'].sort());
  // 年分界：虛構 1985-02-10 08:00 女（立春後、春節前）從金四局、命宮空宮、大限逆行，變成水二局、命宮天相、順行
  const ming = (c) => c.palaces.find((p) => p.name === '命宮');
  const step = (c) => {
    const i = c.palaces.indexOf(ming(c));
    const next = c.palaces.findIndex((p) => p.decadal[0] === ming(c).decadal[1] + 1);
    return next === (i + 1) % 12 ? '順' : '逆';
  };
  const look = (c) => [c.fiveElementsClass, ming(c).major.map((s) => s.name).join('') || '空宮', step(c)];
  assert.deepEqual(look(z({ y: 1985, m: 2, d: 10 }, 8, '女')), ['金四局', '空宮', '逆']);
  assert.deepEqual(look(z({ y: 1985, m: 2, d: 10 }, 8, '女', { yearDivide: 'exact' })), ['水二局', '天相', '順']);
  // 其他年份立春到春節之間（1966 年春節在立春前，反過來的那段也算）：四化、大限順逆、五行局一定換
  const muts = (c) => c.palaces.flatMap((p) => [...p.major, ...p.minor].filter((s) => s.mutagen).map((s) => `${s.name}${s.mutagen}`)).sort().join();
  const days = [[1948, 2, 7], [1958, 2, 12], [1966, 1, 28], [1975, 2, 8], [1994, 2, 7], [2002, 2, 8], [2013, 2, 7], [2021, 2, 8], [2029, 2, 10]];
  for (const [y, m, d] of days) {
    for (const g of ['男', '女']) {
      const a = z({ y, m, d }, 10, g);
      const b = z({ y, m, d }, 10, g, { yearDivide: 'exact' });
      assert.notEqual(muts(a), muts(b), `${y}/${m}/${d} ${g}：四化`);
      assert.notEqual(step(a), step(b), `${y}/${m}/${d} ${g}：大限順逆`);
      assert.notEqual(a.fiveElementsClass, b.fiveElementsClass, `${y}/${m}/${d} ${g}：五行局`);
    }
  }
  // 平常日子兩種年分界排出來一樣（提示說「只影響立春到農曆新年之間出生的人」）
  assert.deepEqual(look(z({ y: 1985, m: 3, d: 10 }, 8, '女')), look(z({ y: 1985, m: 3, d: 10 }, 8, '女', { yearDivide: 'exact' })));
});

// V2 B4：立春到春節之間、23 點後、閏月上半月出生，換一種設定（或《全書》的閏月算法）命宮就變，以前提醒是空的
test('紫微設定交界提醒：年分界、子時換日、閏月兩種算法會讓命宮變的生日要提醒，平常的日子不提醒（V2 B4）', () => {
  const z = (date, h, mi, gender, o = {}) => buildZiwei({ date, time: { h, mi }, tz: 'Asia/Taipei', place: null }, { gender, ...o });
  const edges = (c) => c.uncertain.filter((t) => /排盤設定|紫微斗數全書/.test(t));
  // 虛構 1985-02-10 08:00 女（立春後、春節前）：命宮主星、五行局、大限順逆、四化全換；切到立春換年後反過來提醒
  assert.deepEqual(edges(z({ y: 1985, m: 2, d: 10 }, 8, 0, '女')), ['出生在立春和農曆新年之間，這張盤照「農曆正月初一換年」排；改用「立春換年」（排盤設定的「紫微年分界」），命宮會在「酉」宮（天相），不是現在的「酉」宮（沒有主星），五行局變成水二局（現在是金四局），大限改成順行，生年四化整組換掉。兩種算法都有老師用，兩張盤都參考。']);
  assert.match(edges(z({ y: 1985, m: 2, d: 10 }, 8, 0, '女', { yearDivide: 'exact' })).join(''), /照「立春換年」排；改用「農曆正月初一換年」.+命宮會在「酉」宮（沒有主星），不是現在的「酉」宮（天相），五行局變成金四局（現在是水二局），大限改成逆行/);
  // 23:30 出生：兩種子時設定的命宮主星分別是天府、天同巨門
  assert.deepEqual(edges(z({ y: 1990, m: 8, d: 15 }, 23, 30, '男')), ['23 點後出生，這張盤照「23 點換日」排；改用「0 點換日」（排盤設定的「子時換日」），命宮會在「未」宮（天同、巨門），不是現在的「未」宮（天府）。兩種算法都有老師用，兩張盤都參考。']);
  assert.match(edges(z({ y: 1990, m: 8, d: 15 }, 23, 30, '男', { sect: 2 })).join(''), /照「0 點換日」排；改用「23 點換日」.+命宮會在「未」宮（天府），不是現在的「未」宮（天同、巨門）/);
  // 2020-05-30（閏四月初八）：iztro 以十五日為界算四月，命宮在子（巨門）；照《全書》整個閏月算五月，命宮在丑（天相）
  assert.deepEqual(edges(z({ y: 2020, m: 5, d: 30 }, 10, 0, '男')), ['出生在閏四月上半月（初一到十五），這張盤照通行的算法以十五日為界、算四月；《紫微斗數全書》整個閏月算下個月（五月），那樣命宮會在「丑」宮（天相），不是現在的「子」宮（巨門）。兩種算法都有老師用，兩張盤都參考。']);
  // 閏月下半月兩派都算下個月、不提醒；晚子時在 23 點換日時已經算隔天（閏四月十五 → 十五還是上半月），日期不能再跨一次
  assert.deepEqual(edges(z({ y: 2020, m: 6, d: 10 }, 10, 0, '男')), []);
  assert.match(edges(z({ y: 2020, m: 6, d: 5 }, 23, 30, '男')).join(''), /閏四月上半月/);
  // 平常的日子：王小明、春節後、立春前沒過春節以外的日子都不提醒，也不多排盤
  for (const [date, h] of [[{ y: 1990, m: 8, d: 15 }, 6], [{ y: 1985, m: 3, d: 10 }, 8], [{ y: 2011, m: 9, d: 9 }, 8], [{ y: 1962, m: 11, d: 20 }, 9]]) {
    assert.deepEqual(edges(z(date, h, 20, '男')), [], `${date.y}/${date.m}/${date.d}`);
  }
  // 多排的那張盤記在同一份快取（鍵含設定）：兩種設定輪流排同一個生日，各自拿到自己的盤，不會拿到對方的
  for (let i = 0; i < 2; i += 1) {
    assert.equal(z({ y: 1985, m: 2, d: 10 }, 8, 0, '女').fiveElementsClass, '金四局');
    assert.equal(z({ y: 1985, m: 2, d: 10 }, 8, 0, '女', { yearDivide: 'exact' }).fiveElementsClass, '水二局');
    assert.equal(z({ y: 1990, m: 8, d: 15 }, 23, 30, '男').palaces.find((p) => p.name === '命宮').major.map((x) => x.name).join(''), '天府');
    assert.equal(z({ y: 1990, m: 8, d: 15 }, 23, 30, '男', { sect: 2 }).palaces.find((p) => p.name === '命宮').major.map((x) => x.name).join(''), '天同巨門');
  }
});

test('紫微：沒有時間或性別時給出可行動的錯誤訊息', () => {
  const base = { date: { y: 1990, m: 8, d: 15 }, tz: 'Asia/Taipei', place: null };
  assert.match(buildZiwei({ ...base, time: null }, { gender: '男' }).error, /出生時間/);
  assert.match(buildZiwei({ ...base, time: { h: 6, mi: 0 } }, { gender: '' }).error, /性別/);
});

test('時辰序號：23 點為晚子時（12）、0 點為早子時（0）', () => {
  assert.deepEqual([0, 1, 2, 3, 22, 23].map(timeIndexOf), [0, 1, 1, 2, 11, 12]);
  assert.equal(Object.keys(GRID).length, 12);
});

test('瑪雅密碼：與 V1 規則一致（3,015 組比對過），例外年份與雙胞胎時間', () => {
  const r = computeMaya({ y: 1990, m: 8, d: 15 });
  assert.deepEqual(r.items.map((x) => x.value), [9, 0, 9, 6, 6]);
  const ex = computeMaya({ y: 2015, m: 5, d: 5 });
  assert.deepEqual(ex.items.map((x) => x.value), [null, null, 10, 9, 9]);
  assert.equal(ex.items[2].keyword, '本源');
  const twin = computeMaya({ y: 1990, m: 8, d: 15 }, { h: 8, mi: 30 });
  assert.equal(twin.sum, 1990 + 8 + 15 + 38);
  const big = computeMaya({ y: 1999, m: 9, d: 29 });
  assert.equal(big.digitTotal, 2037 % 10 + 3 + 0 + 2);
  assert.equal(compareMaya(r, r).every((x) => x.same || x.a === null), true);
});

test('生命靈數：1990-08-15 → 33／6；九宮格連線', () => {
  const lp = lifePath({ y: 1990, m: 8, d: 15 });
  assert.equal(lp.label, '33／6');
  assert.equal(lp.number, 6);
  assert.equal(lifePath({ y: 2000, m: 1, d: 1 }).label, '4');
  const g = grid({ y: 1987, m: 6, d: 25 }); // 數字 1、9、8、7、6、2、5
  assert.equal(g.counts[7], 1);
  assert.ok(g.lines.some((l) => l.name === '權力線'));
  assert.deepEqual(g.missing, [3, 4]);
  const none = grid({ y: 2000, m: 1, d: 1 }); // 只有 1、2
  assert.equal(none.lines.length, 0);
});

test('生命靈數：名詞白話、綜合解讀和 lifePath 同一套算法（加到剩一位數，不保留 11、22、33）（G1）', () => {
  // 1990-08-02：加總 29 → 11 → 2，畫面寫 29／11／2、主命數 2；白話以前寫「11、22、33 保留」，同一張卡自相矛盾
  const lp = lifePath({ y: 1990, m: 8, d: 2 });
  assert.deepEqual([lp.label, lp.number], ['29／11／2', 2]);
  assert.doesNotMatch(GLOSSARY.主命數, /11、22、33 保留/);
  assert.match(GLOSSARY.主命數, /不保留/);
  // 綜合解讀用的主命數就是 lifePath 的結果（以前自己重算一次）
  for (const birth of [{ y: 1990, m: 8, d: 2 }, { y: 1990, m: 8, d: 15 }, { y: 2011, m: 9, d: 9 }, { y: 1985, m: 1, d: 1 }]) {
    assert.equal(buildReading({ birth, today: { y: 2026, m: 12, d: 18 } }).lifePathNumber, lifePath(birth).number);
  }
});

test('生命靈數：天賦數、空缺數、重複三次以上、另一派（天賦數與生命數也圈）並列', () => {
  // 1990-08-15：加總 33 → 天賦數 3、3；生日數字只有 1、9、8、5 → 只有事業線，空缺 2、3、4、6、7
  const lp = lifePath({ y: 1990, m: 8, d: 15 });
  assert.deepEqual(lp.talent, [3, 3]);
  const g = grid({ y: 1990, m: 8, d: 15 });
  assert.deepEqual(g.lines.map((l) => l.name), ['事業線']);
  assert.deepEqual(g.missing, [2, 3, 4, 6, 7]);
  // 另一派把 3、3、6 也圈進去：多出智慧線（3-6-9），空缺剩 2、4、7
  const alt = gridWithTalent({ y: 1990, m: 8, d: 15 });
  assert.deepEqual(alt.lines.map((l) => l.name), ['智慧線', '事業線']);
  assert.deepEqual(alt.missing, [2, 4, 7]);
  // 加總只有一位數就沒有天賦數；同一個數字出現三次以上要提醒「過頭」
  assert.deepEqual(lifePath({ y: 2000, m: 1, d: 1 }).talent, []);
  assert.deepEqual(grid({ y: 1999, m: 9, d: 19 }).many, [9]);
  assert.equal(grid({ y: 1999, m: 9, d: 19 }).counts[9], 5);
  // 八條連線、九個空缺數、九個「太多」都有說明
  assert.equal(LINES.length, 8);
  for (const l of LINES) assert.ok(l.text.length > 10, l.name);
  for (let n = 1; n <= 9; n += 1) assert.ok(MISSING_TEXT[n] && MANY_TEXT[n], String(n));
});

test('生日數（V2 G10）：只看幾號出生，1～31 號都算得出來；算式一步一段，等號兩邊相等', () => {
  const of = (d) => birthdayNumber({ d });
  assert.deepEqual([of(15).number, of(15).steps, of(15).title], [6, '15 號：1＋5＝6', '照顧者']);
  assert.equal(of(28).steps, '28 號：2＋8＝10，1＋0＝1');
  assert.equal(of(7).steps, '7 號');
  for (let d = 1; d <= 31; d += 1) {
    const b = of(d);
    assert.equal(b.number, ((d - 1) % 9) + 1, `${d} 號`);
    assert.equal(b.title, MEANINGS[b.number].title);
    for (const eq of (b.steps.split('：')[1] || '').split('，').filter(Boolean)) {
      const [left, right] = eq.split('＝');
      assert.equal(left.split('＋').reduce((n, x) => n + Number(x), 0), Number(right), `${d} 號 ${eq}`);
    }
  }
});

test('稱骨的「年」有兩種算法（V2 G7）：立春和農曆新年中間出生的人兩種都算；其他人只有一種', () => {
  // 1990/1/30：已經過了農曆新年（庚午年正月初四），還沒立春（己巳年）
  const lunar = { yearGanZhi: '庚午', month: 1, day: 4 };
  const other = chengGuByLunarYear({ yearGanZhi: '己巳', lunar, hour: 6 });
  assert.deepEqual([other.yearGanZhi, other.text], ['庚午', '4 兩']);
  assert.match(other.poem, /平生衣祿是綿長/);
  // 只差在年：月、日、時的骨重和本 App 用的那一種一樣
  const mine = chengGu({ yearGanZhi: '己巳', lunarMonth: 1, lunarDay: 4, hour: 6 });
  assert.equal(mine.text, '3 兩 6 錢');
  assert.deepEqual({ ...other.parts, year: 0 }, { ...mine.parts, year: 0 });
  assert.equal(chengGuByLunarYear({ yearGanZhi: '庚午', lunar: { yearGanZhi: '庚午', month: 6, day: 25 }, hour: 6 }), null);
});

test('稱骨：與 tianji 300 組比對一致；23 點與 0 點都是子時', () => {
  assert.deepEqual([23, 0, 1, 2, 3, 22].map(shichenIndex), [0, 0, 1, 1, 2, 11]);
  // 06:00 是卯時（05–07 點）：庚午 9 ＋ 六月 16 ＋ 廿五 15 ＋ 卯時 10 ＝ 50
  const r = chengGu({ yearGanZhi: '庚午', lunarMonth: 6, lunarDay: 25, hour: 6 });
  assert.equal(r.shichen, '卯');
  assert.equal(r.total, 50);
  assert.equal(r.text, '5 兩');
  assert.match(r.poem, /為利為名/);
  assert.equal(formatWeight(30), '3 兩');
});

test('運勢的一年：看八字和紫微兩家；沒有出生時間排不出紫微，只剩八字、把握不會是「高」；整年 12 個節氣月都有答案', () => {
  const today = { y: 2026, m: 2, d: 4 };
  const main = (c) => c.verdict.sides.filter((s) => s.role === 'main').map((s) => s.system);
  const full = yearCells({ ...chartsOf(PEOPLE.王小明, today), today });
  assert.ok(full.every((c) => main(c).join() === '八字,紫微'));
  const less = yearCells({ ...chartsOf(PEOPLE.阿傑, today), today });
  assert.ok(less.every((c) => main(c).join() === '八字' && c.verdict.sure !== 'high'));
  assert.equal(monthsLeft(full[0], { ...chartsOf(PEOPLE.王小明, today), today }).length, 12);
  assert.deepEqual(less.map((c) => c.year), [2026, 2027, 2028, 2029, 2030, 2031, 2032]);
});

test('瑪雅密碼合盤的白話：幾個位置一樣、每個位置一句話；例外年份的格子寫不適用', () => {
  const me = computeMaya({ y: 1990, m: 8, d: 15 });
  const mom = computeMaya({ y: 1963, m: 3, d: 9 });
  const ex = explainCompare(compareMaya(me, mom), '我', '媽媽', MAYA_KEYWORD_TEXT);
  assert.equal(ex.total, 5);
  assert.equal(ex.same, compareMaya(me, mom).filter((r) => r.same).length);
  assert.equal(ex.lines.length, 5);
  for (const l of ex.lines) assert.ok(!/undefined|null|。）/.test(l.text), l.text);
  const same = ex.lines.find((l) => l.same);
  assert.match(same.text, /兩個人都是/);
  assert.match(ex.lines.find((l) => !l.same).text, /我是 \d+「.+」.*媽媽是 \d+「.+」/);
  const mirror = explainCompare(compareMaya(me, me), '我', '我', MAYA_KEYWORD_TEXT);
  assert.match(mirror.verdict, /像照鏡子/);
  const kid = computeMaya({ y: 2015, m: 5, d: 5 }); // 例外年份：A、B 不適用
  const ek = explainCompare(compareMaya(me, kid), '我', '小孩', MAYA_KEYWORD_TEXT);
  assert.equal(ek.total, 3);
  assert.equal(ek.lines.filter((l) => /不適用/.test(l.text)).length, 2);
});

test('紫微派別：中州派主星、四化和通行版相同、雜曜不同；立春換年讓立春前出生的年柱不同；子時換日跟八字一致；排完設定會還原', () => {
  const input = { date: { y: 1990, m: 2, d: 1 }, time: { h: 6, mi: 30 }, tz: 'Asia/Taipei', place: null, fold: null };
  const base = buildZiwei(input, { gender: '男' });
  const zz = buildZiwei(input, { gender: '男', school: 'zhongzhou' });
  const majors = (z) => z.palaces.map((p) => p.major.map((s) => s.name + s.mutagen).join(',')).join('|');
  const minors = (z) => z.palaces.map((p) => [...p.minor.map((s) => s.name), ...p.adjective].sort().join(',')).join('|');
  assert.equal(majors(zz), majors(base));
  assert.notEqual(minors(zz), minors(base));
  // 1990-02-01 在立春（2/4）前、春節（1/27）後：正月初一換年是庚午年，立春換年還是己巳年
  assert.match(base.chineseDate, /^庚午/);
  assert.match(buildZiwei(input, { gender: '男', yearDivide: 'exact' }).chineseDate, /^己巳/);
  // 23:30 出生：23 點換日算隔天（初六月廿六）、0 點換日算當天
  const late = { ...input, date: { y: 1990, m: 8, d: 15 }, time: { h: 23, mi: 30 } };
  assert.notEqual(buildZiwei(late, { gender: '男', sect: 2 }).lunarDate, buildZiwei(late, { gender: '男' }).lunarDate);
  // iztro 的設定是全域的：前一次選了中州派、立春，下一次用預設排要和最一開始一樣
  assert.equal(minors(buildZiwei(input, { gender: '男' })), minors(base));
  assert.equal(buildZiwei(input, { gender: '男' }).chineseDate, base.chineseDate);
});
