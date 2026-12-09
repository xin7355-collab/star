// 梅花補強：外應起卦（數量、聲音、人物動物＋方位）與應期（傳統推法參考）。
// 規則照《梅花易數》維基文庫底本：卷一物數占例、聲音占例、物卦起例（後天端法）、鄰夜扣門借物占、
// 老人有憂色占、少年有喜色占、牛哀鳴占、雞悲鳴占；卷三占卦訣、克應之訣。
// 時辰：子 1、丑 2……卯 4（5～7 點）、午 7（11～13 點）、酉 10（17～19 點）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Solar } from '../vendor/lunar.js';
import { castByOmen, castHexagram, castByNumbers, castByTime, timingOf, OMEN_PEOPLE, OMEN_ANIMALS, OMEN_DIRECTIONS, OMEN_POSTURES } from '../js/core/iching.js';

const at = (h, d = 6) => ({ y: 2026, m: 12, d, h, mi: 0 });
const MAO = at(6);
const WU = at(12);
const YOU = at(18);

test('後天端法：書中老人、少年、牛鳴、雞鳴四例的卦、動爻、體卦與「成卦之數」應期', () => {
  // 老人往巽方、卯時、邊走邊算：乾 1＋巽 5＋卯 4＝10 → 天風姤九四，巽木為體；「中分而取其半」＝5 日
  const old = castByOmen({ kind: 'person', who: 'oldMan', dir: 'SE', posture: 'walk' }, MAO);
  assert.equal(old.ok, true);
  assert.deepEqual([old.base.name, old.moving, old.bian.name, old.ti.name, old.omen.total], ['天風姤', 4, '巽為風', '巽', 10]);
  assert.equal(timingOf(old, MAO).count.days, '5');
  // 少年從離方來、午時：艮 7＋離 3＋午 7＝17 → 山火賁六五，離為體；十七日內
  const boy = castByOmen({ kind: 'person', who: 'boy', dir: 'S', posture: 'stand' }, WU);
  assert.deepEqual([boy.base.name, boy.moving, boy.bian.name, boy.ti.name, boy.omen.total], ['山火賁', 5, '風火家人', '離', 17]);
  assert.equal(timingOf(boy, WU).count.days, '17');
  // 牛鳴於坎方、午時：坤 8＋坎 6＋午 7＝21 → 地水師六三，坤為體；二十一日內
  const ox = castByOmen({ kind: 'animal', who: 'cattle', dir: 'N' }, WU);
  assert.deepEqual([ox.base.name, ox.moving, ox.bian.name, ox.ti.name, ox.omen.total], ['地水師', 3, '地風升', '坤', 21]);
  assert.equal(timingOf(ox, WU).count.days, '21', '沒選動靜時照站著算');
  // 雞鳴於乾方、卯時：巽 5＋乾 1＋卯 4＝10 → 風天小畜六四，乾為體；十日當烹
  const hen = castByOmen({ kind: 'animal', who: 'fowl', dir: 'NW', posture: 'stand' }, MAO);
  assert.deepEqual([hen.base.name, hen.moving, hen.bian.name, hen.ti.name, hen.omen.total], ['風天小畜', 4, '乾為天', '乾', 10]);
  assert.equal(timingOf(hen, MAO).count.days, '10');
  assert.match(old.basis, /乾（1）＋巽（5）＋卯時（4）＝10/);
  assert.deepEqual([old.omen.label, hen.omen.label], ['老先生在東南方', '雞、鳥在西北方']);
});

test('聲音：兩段照鄰夜扣門（先一聲乾、再五聲巽，加酉時取動爻）；一段是聲數加時數作下卦', () => {
  const knock = castByOmen({ kind: 'sound', n: 1, n2: 5 }, YOU);
  assert.deepEqual([knock.base.name, knock.moving], ['天風姤', 4]); // 1＋5＋10＝16，除 6 餘 4
  assert.match(knock.basis, /1＋5＋酉時（10）＝16/);
  assert.equal(knock.omen.label, '聽到 1 聲、5 聲');
  // 一段：3 聲作上卦（離）、3＋午 7＝10 作下卦（兌），10 除 6 餘 4
  const one = castByOmen({ kind: 'sound', n: 3, n2: '' }, WU);
  assert.deepEqual([one.base.name, one.moving], ['火澤睽', 4]);
  assert.equal(castByOmen({ kind: 'sound', n: 3 }, WU).base.name, '火澤睽', '第二段沒填也一樣');
});

test('物數：看到幾個作上卦、只用時數作下卦，數加時數取動爻（和聲音的下卦不同，各照原文）', () => {
  const seen = castByOmen({ kind: 'count', n: 3 }, WU);
  assert.deepEqual([seen.base.name, seen.moving], ['火山旅', 4]); // 上 3 離、下 午 7 艮，3＋7＝10 → 4
  assert.notEqual(seen.base.name, castByOmen({ kind: 'sound', n: 3 }, WU).base.name);
  // 數很大時一樣除 8、除 6：16 → 坤（餘 0 當 8），16＋7＝23 → 5
  const big = castByOmen({ kind: 'count', n: 16 }, WU);
  assert.deepEqual([big.base.upper.name, big.base.lower.name, big.moving], ['坤', '艮', 5]);
  assert.equal(seen.omen.houTian, false);
  assert.deepEqual([seen.omen.label, castByOmen({ kind: 'sound', n: 3 }, WU).omen.label], ['看到 3 個', '聽到 3 聲']);
  assert.equal(timingOf(seen, WU).count, null, '先天起卦不套成卦之數');
});

test('外應起卦：輸入不對時回清楚的提示，不丟例外', () => {
  for (const n of [0, -1, 1.5, 'abc', 10000, null]) assert.equal(castByOmen({ kind: 'count', n }, WU).ok, false, `count ${n}`);
  assert.match(castByOmen({ kind: 'count', n: 0 }, WU).error, /1～9999/);
  assert.equal(castByOmen({ kind: 'sound', n: 3, n2: 0 }, WU).ok, false, '第二段填 0 要提醒留空');
  assert.match(castByOmen({ kind: 'sound', n: '' }, WU).error, /留空/);
  assert.match(castByOmen({ kind: 'person', who: 'nobody', dir: 'N' }, WU).error, /人/);
  assert.match(castByOmen({ kind: 'animal', who: 'fowl', dir: '' }, WU).error, /動物/);
  assert.equal(castByOmen({ kind: 'weather' }, WU).ok, false);
  assert.equal(castByOmen(null, WU).ok, false);
});

test('對照表：人、動物、方位各涵蓋八卦一次；方位照後天八卦', () => {
  for (const list of [OMEN_PEOPLE, OMEN_ANIMALS, OMEN_DIRECTIONS]) {
    assert.equal(new Set(list.map((x) => x.gua)).size, 8);
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
  }
  const dir = Object.fromEntries(OMEN_DIRECTIONS.map((x) => [x.label, x.gua]));
  assert.deepEqual(dir, { 北: '坎', 東北: '艮', 東: '震', 東南: '巽', 南: '離', 西南: '坤', 西: '兌', 西北: '乾' });
  assert.equal(OMEN_PEOPLE.find((x) => x.term === '少男').gua, '艮');
  assert.equal(OMEN_ANIMALS.find((x) => x.id === 'cattle').gua, '坤');
  assert.deepEqual(OMEN_POSTURES.map((p) => p.factor), [0.5, 1, 2]);
});

test('成卦之數：走路取一半、站著照數、坐著加倍；除不盡時寫成範圍', () => {
  const days = (posture, who = 'oldMan', dir = 'SE', when = MAO) => timingOf(castByOmen({ kind: 'person', who, dir, posture }, when), when).count;
  assert.equal(days('walk').days, '5');
  assert.equal(days('stand').days, '10');
  assert.equal(days('sit').days, '20');
  assert.equal(days('walk', 'boy', 'S', WU).days, '8～9'); // 17 的一半
  assert.equal(days('lying').posture, 'stand', '不認得的動靜照站著算');
  assert.match(timingOf(castByOmen({ kind: 'person', who: 'oldMan', dir: 'SE', posture: 'walk' }, MAO), MAO).lines.at(-1).text, /在走路（應得快，取一半），大約 5 天內/);
});

test('卦氣應期：生體看五行的日子與快慢（用即成、互漸成、變稍遲），剋體算阻幾日', () => {
  // 少年：體離火，互震、變巽都是木生火 → 寅卯日，先遇到的在互卦 → 漸成；互坎水剋體 → 坎 6，阻 6 日
  const boy = timingOf(castByOmen({ kind: 'person', who: 'boy', dir: 'S' }, WU), WU);
  assert.deepEqual([boy.good.wx, boy.good.zhi, boy.good.speed, boy.good.from], ['木', ['寅', '卯'], 'yongHu', ['震', '巽']]);
  assert.deepEqual([boy.bad.from, boy.bad.delay], [['坎'], [6, 6]]);
  assert.match(boy.lines[0].text, /漸成/);
  assert.match(boy.lines[1].text, /大約卡 6 天/);
  // 火地晉四爻動：坤為體，用卦離火生體 → 事即成
  const jin = timingOf(castHexagram(3, 8, 4), WU);
  assert.equal(jin.good.speed, 'use');
  assert.match(jin.lines[0].text, /事即成/);
  assert.equal(jin.headline, '轉機在火日');
  assert.equal(boy.headline, '大約 17 天內、轉機在木日');
  assert.doesNotMatch(timingOf(castByOmen({ kind: 'count', n: 3 }, WU), WU).headline, /天內/, '先天起卦不套成卦之數，標題只寫卦氣');
  // 觀梅（澤火革初爻）：只有變卦艮土生體 → 稍遲；離剋體 → 阻 3 日
  const mei = timingOf(castHexagram(2, 3, 1), WU);
  assert.deepEqual([mei.good.speed, mei.good.zhi.length, mei.bad.delay], ['bian', 4, [3, 3]]);
  assert.match(mei.lines[0].text, /稍遲/);
  // 澤風大過四爻：巽木為體，兌、乾都剋 → 阻 1～2 日
  assert.match(timingOf(castHexagram(2, 5, 4), WU).lines[1].text, /大約卡 1～2 天/);
});

test('卦氣應期：沒有生體只有剋體 → 事不諧、標出要小心的日子；生剋都沒有 → 說明用不上', () => {
  const hen = timingOf(castByOmen({ kind: 'animal', who: 'fowl', dir: 'NW' }, MAO), MAO);
  assert.equal(hen.good, null);
  assert.deepEqual([hen.bad.wx, hen.bad.zhi], ['火', ['巳', '午']]);
  assert.equal(hen.lines[0].tone, 'bad');
  assert.match(hen.lines[0].text, /事不諧.*巳、午日/);
  const ox = timingOf(castByOmen({ kind: 'animal', who: 'cattle', dir: 'N' }, WU), WU);
  assert.deepEqual(ox.bad.delay, [4, 5], '震、巽都剋坤');
  const qian = timingOf(castHexagram(1, 1, 1), WU);
  assert.deepEqual([qian.good, qian.bad], [null, null]);
  assert.match(qian.lines[0].text, /用不上/);
  assert.equal(qian.headline, '卦裡看不出明確的日子');
  assert.equal(timingOf(castByOmen({ kind: 'person', who: 'oldMan', dir: 'SE', posture: 'walk' }, MAO), MAO).headline, '大約 5 天內、小心金日');
  assert.equal(timingOf(castByNumbers(3, 8, 4), WU).count, null);
  assert.match(qian.note, /只當參考/);
});

test('卦氣日子：30 天內依序找日支相符的前 3 天，今天、明天有標示；23 點後從隔天算', () => {
  const cast = castByOmen({ kind: 'person', who: 'boy', dir: 'S' }, WU);
  // 2026-12-06 是寅日、12-07 卯日
  const day = timingOf(cast, at(10)).good.days;
  assert.deepEqual(day.map((x) => x.ymd), ['2026-12-06', '2026-12-07', '2026-12-18']);
  assert.match(day[0].text, /^今天 12\/6（日，寅日）$/);
  assert.match(day[1].text, /^明天 12\/7（一，卯日）$/);
  const late = timingOf(cast, at(23)).good.days;
  assert.deepEqual(late.map((x) => x.ymd), ['2026-12-07', '2026-12-18', '2026-12-19']);
  // 逐日對照萬年曆：每一天都相符、而且是最早的那幾天
  const want = [];
  for (let i = 0, s = Solar.fromYmd(2026, 12, 6); want.length < 3; i += 1, s = s.next(1)) {
    if (['巳', '午'].includes(s.getLunar().getDayZhi())) want.push(s.toYmd());
  }
  assert.deepEqual(timingOf(castHexagram(3, 8, 4), at(10)).good.days.map((x) => x.ymd), want);
});

// 畫面上的「怎麼算出這一卦」三格算式（數字飛進本卦位置的動畫）讀 calc：上卦、下卦、動爻除 8、除 6 前的數。
// 除得盡取 8（上下卦）、取 6（動爻），和排卦用的是同一組數。
test('calc：三種梅花起法都附上卦、下卦、動爻除之前的數，除完正好是排出來的卦和動爻', () => {
  const m8 = (n) => n % 8 || 8;
  const m6 = (n) => n % 6 || 6;
  const casts = [
    castByNumbers(16, 27, 12), // 16、12 都除得盡：上卦取 8（坤）、動爻取 6（上爻）
    castByNumbers(3, 5, 4),
    castByTime({ y: 2026, m: 12, d: 9, h: 16 }),
    castByTime({ y: 2026, m: 11, d: 24, h: 23, mi: 30 }), // 晚子時算隔天
    castByOmen({ kind: 'count', n: 13 }, at(6)),
    castByOmen({ kind: 'sound', n: 1, n2: 5 }, at(18)),
    castByOmen({ kind: 'sound', n: 7 }, at(12)),
    castByOmen({ kind: 'person', who: OMEN_PEOPLE[0].id, dir: OMEN_DIRECTIONS[3].id }, at(6)),
    castByOmen({ kind: 'animal', who: OMEN_ANIMALS[2].id, dir: OMEN_DIRECTIONS[6].id }, at(18)),
  ];
  for (const c of casts) {
    assert.equal(c.ok, true);
    const { upper, lower, moving } = c.calc;
    for (const n of [upper, lower, moving]) assert.ok(Number.isInteger(n) && n >= 1, `${c.basis}：${n} 要是正整數`);
    assert.equal(m8(upper), c.base.upper.num, `${c.basis}：上卦`);
    assert.equal(m8(lower), c.base.lower.num, `${c.basis}：下卦`);
    assert.equal(m6(moving), c.moving, `${c.basis}：動爻`);
  }
  assert.deepEqual(casts[0].calc, { upper: 16, lower: 27, moving: 12 });
  assert.equal(casts[0].base.upper.name, '坤');
  assert.equal(casts[0].moving, 6);
  // 數量起卦：看到幾個作上卦、時數作下卦、兩個加起來取動爻（卯時 4）
  assert.deepEqual(casts[4].calc, { upper: 13, lower: 4, moving: 17 });
});
