// 玄空宅盤（工作包 9）：9 個運 × 24 山＝216 張下卦盤逐宮和外部排盤對照；四種格局、伏吟反吟、合十、三般卦；
// 入住年換成運；羅盤度數換成坐向（兼向、出卦）；建議清單（當運星、未來財星、五黃二黑、今年和這個月的飛星疊上去）。
// 對照表是兩個外部排盤 @soul-atelier/xuankong 0.3.0、@nhatnguyet/fengshui 0.4.0（都是 MIT）算出來的結果，
// 只取結果、不抄程式；兩個引擎 216 張逐宮一致，產生方法寫在 docs/DECISIONS.md（2026-12-07）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LunarYear } from '../vendor/lunar.js';
import { MOUNTAINS, mountainOf } from '../js/core/compass.js';
import { flyingStars, badDirs } from '../js/core/fengshui.js';
import { houseChart, periodOfYear, facingFromDegree, facingNote, avoidStars, houseAdvice, HOUSE_HELP, HOUSE_MEASURE, STAR_NAME } from '../js/core/xuankong.js';

const PATH = ['中', '西北', '西', '東北', '南', '北', '西南', '東', '東南'];
const HOME = { 1: '北', 2: '西南', 3: '東', 4: '東南', 5: '中', 6: '西北', 7: '西', 8: '東北', 9: '南' };
const OPPOSITE = { 中: '中', 北: '南', 南: '北', 東: '西', 西: '東', 東北: '西南', 西南: '東北', 東南: '西北', 西北: '東南' };
// 從中宮的星照洛書路線順飛（每宮 +1）或逆飛（−1）：測試自己寫一份，不用 App 的
const flown = (center, forward) => Object.fromEntries(PATH.map((d, k) => [d, ((((center - 1 + (forward ? k : -k)) % 9) + 9) % 9) + 1]));

// 外部排盤的結果：每一運一列，24 格照二十四山的順序（子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬，這是坐山）。
// 每格是「山星入中的星＋順逆、向星入中的星＋順逆」（+ 順飛、- 逆飛）；九宮其他位置由這兩個數決定
const GOLDEN = [
  '6+5- 6+5- 4-7+ 4+7- 4+7- 8-3+ 8+3- 8+3- 9+2- 9-2+ 9-2+ 5+6- 5-6+ 5-6+ 7+4- 7-4+ 7-4+ 3+8- 3-8+ 3-8+ 2-9+ 2+9- 2+9- 6-5+',
  '7-6+ 7-6+ 5-8- 5+8+ 5+8+ 9+4- 9-4+ 9-4+ 1+3+ 1-3- 1-3- 6-7+ 6+7- 6+7- 8-5- 8+5+ 8+5+ 4-9+ 4+9- 4+9- 3+1+ 3-1- 3-1- 7+6-',
  '8+7- 8+7- 6-9+ 6+9- 6+9- 1+5+ 1-5- 1-5- 2-4- 2+4+ 2+4+ 7+8- 7-8+ 7-8+ 9+6- 9-6+ 9-6+ 5+1+ 5-1- 5-1- 4-2- 4+2+ 4+2+ 8-7+',
  '9-8+ 9-8+ 7+1+ 7-1- 7-1- 2-6- 2+6+ 2+6+ 3+5- 3-5+ 3-5+ 8-9+ 8+9- 8+9- 1+7+ 1-7- 1-7- 6-2- 6+2+ 6+2+ 5-3+ 5+3- 5+3- 9+8-',
  '1-9- 1-9- 8-2- 8+2+ 8+2+ 3+7+ 3-7- 3-7- 4-6- 4+6+ 4+6+ 9+1+ 9-1- 9-1- 2-8- 2+8+ 2+8+ 7+3+ 7-3- 7-3- 6-4- 6+4+ 6+4+ 1+9+',
  '2+1- 2+1- 9+3+ 9-3- 9-3- 4-8- 4+8+ 4+8+ 5-7+ 5+7- 5+7- 1+2- 1-2+ 1-2+ 3+9+ 3-9- 3-9- 8-4- 8+4+ 8+4+ 7+5- 7-5+ 7-5+ 2-1+',
  '3-2+ 3-2+ 1+4- 1-4+ 1-4+ 5+9+ 5-9- 5-9- 6-8- 6+8+ 6+8+ 2-3+ 2+3- 2+3- 4-1+ 4+1- 4+1- 9+5+ 9-5- 9-5- 8-6- 8+6+ 8+6+ 3+2-',
  '4+3- 4+3- 2-5- 2+5+ 2+5+ 6-1+ 6+1- 6+1- 7+9+ 7-9- 7-9- 3+4- 3-4+ 3-4+ 5-2- 5+2+ 5+2+ 1+6- 1-6+ 1-6+ 9+7+ 9-7- 9-7- 4-3+',
  '5-4+ 5-4+ 3+6- 3-6+ 3-6+ 7+2- 7-2+ 7-2+ 8-1+ 8+1- 8+1- 4-5+ 4+5- 4+5- 6-3+ 6+3- 6+3- 2-7+ 2+7- 2+7- 1+8- 1-8+ 1-8+ 5+4-',
];

// 外部排盤（@soul-atelier/xuankong）標出這些特殊格局的盤：「運＋坐山」
const PATTERNS = {
  'mountain-fuyin': '1丙 2艮 2寅 3庚 4乾 4亥 6巽 6巳 7甲 8坤 8申 9壬',
  'mountain-fanyin': '1午 1丁 2丑 3酉 3辛 4戌 6辰 7卯 7乙 8未 9子 9癸',
  'water-fuyin': '1壬 2坤 2申 3甲 4巽 4巳 6乾 6亥 7庚 8艮 8寅 9丙',
  'water-fanyin': '1子 1癸 2未 3卯 3乙 4辰 6戌 7酉 7辛 8丑 9午 9丁',
  'mountain-he10': '1巽 1巳 2未 3午 3丁 4庚 6甲 7子 7癸 8丑 9乾 9亥',
  'water-he10': '1乾 1亥 2丑 3子 3癸 4甲 6庚 7午 7丁 8未 9巽 9巳',
  parents: '2艮 2寅 2坤 2申 4丑 4未 5艮 5寅 5坤 5申 6丑 6未 8艮 8寅 8坤 8申',
  chain: '2辰 2戌 3巽 3巳 3乾 3亥 5巽 5巳 5乾 5亥 7巽 7巳 7乾 7亥 8辰 8戌',
};

/** 216 張盤：{p, sit, c, m, mf, w, wf}，m／w 是外部排盤的山星、向星入中，mf／wf 是順飛與否 */
const ALL = GOLDEN.flatMap((row, p0) => row.split(' ').map((cell, i) => {
  const [, m, mf, w, wf] = cell.match(/^(\d)([+-])(\d)([+-])$/);
  return { p: p0 + 1, sit: MOUNTAINS[i], c: houseChart({ sit: MOUNTAINS[i], period: p0 + 1 }), m: Number(m), mf: mf === '+', w: Number(w), wf: wf === '+' };
}));

test('216 張下卦盤：運盤、山星、向星九宮和外部排盤逐宮一致', () => {
  assert.equal(ALL.length, 216);
  for (const { p, c, m, mf, w, wf } of ALL) {
    const id = `${p}運 ${c.label}`;
    assert.deepEqual(c.base, flown(p, true), `${id} 運盤`);
    assert.deepEqual(c.mountain, flown(m, mf), `${id} 山星`);
    assert.deepEqual(c.water, flown(w, wf), `${id} 向星`);
    assert.deepEqual(c.forward, { mountain: mf, water: wf }, `${id} 順逆`);
    assert.equal(c.face, MOUNTAINS[(MOUNTAINS.indexOf(c.sit) + 12) % 24], `${id} 向首在坐山正對面`);
  }
});

test('常見的範例盤：八運子山午向是雙星到向，九運子山午向是雙星到坐、山星反吟', () => {
  const c8 = houseChart({ sit: '子', period: 8 });
  assert.equal(c8.label, '子山午向');
  assert.deepEqual([c8.sitDir, c8.faceDir], ['北', '南']);
  assert.deepEqual(c8.base, { 中: 8, 西北: 9, 西: 1, 東北: 2, 南: 3, 北: 4, 西南: 5, 東: 6, 東南: 7 });
  assert.deepEqual(c8.mountain, { 中: 4, 西北: 5, 西: 6, 東北: 7, 南: 8, 北: 9, 西南: 1, 東: 2, 東南: 3 });
  assert.deepEqual(c8.water, { 中: 3, 西北: 2, 西: 1, 東北: 9, 南: 8, 北: 7, 西南: 6, 東: 5, 東南: 4 });
  assert.deepEqual([c8.formation.key, c8.formation.name, c8.formation.tone], ['double-face', '雙星到向', 'info']);
  assert.deepEqual(c8.patterns, []);

  const c9 = houseChart({ sit: '子', period: 9 });
  assert.deepEqual(c9.mountain, { 中: 5, 西北: 4, 西: 3, 東北: 2, 南: 1, 北: 9, 西南: 8, 東: 7, 東南: 6 });
  assert.deepEqual(c9.water, { 中: 4, 西北: 5, 西: 6, 東北: 7, 南: 8, 北: 9, 西南: 1, 東: 2, 東南: 3 });
  assert.equal(c9.formation.name, '雙星到坐');
  assert.deepEqual(c9.patterns.map((x) => x.name), ['山星反吟']);
});

test('四種格局：當運的山星、向星真的落在格局講的位置，也和山星、向星的順逆對得上', () => {
  const where = {
    wang: ['sitDir', 'faceDir'], reversed: ['faceDir', 'sitDir'], 'double-face': ['faceDir', 'faceDir'], 'double-sit': ['sitDir', 'sitDir'],
  };
  // 山星逆飛＝當運的山星回到坐山；向星逆飛＝當運的向星到向首（順飛就跑到對面）
  const byFlight = { '--': 'wang', '++': 'reversed', '+-': 'double-face', '-+': 'double-sit' };
  const NAME = { wang: ['旺山旺向', 'good'], reversed: ['上山下水', 'bad'], 'double-face': ['雙星到向', 'info'], 'double-sit': ['雙星到坐', 'info'] };
  const count = {};
  for (const { c } of ALL) {
    const key = c.formation.key;
    const [mDir, wDir] = where[key];
    assert.equal(c.mountain[c[mDir]], c.period, `${c.period}運 ${c.label} 當運山星`);
    assert.equal(c.water[c[wDir]], c.period, `${c.period}運 ${c.label} 當運向星`);
    assert.equal(key, byFlight[(c.forward.mountain ? '+' : '-') + (c.forward.water ? '+' : '-')], `${c.period}運 ${c.label}`);
    assert.deepEqual([c.formation.name, c.formation.tone], NAME[key]);
    count[key] = (count[key] || 0) + 1;
  }
  assert.deepEqual(Object.keys(count).sort(), Object.keys(where).sort(), '四種格局都要出現過');
});

test('伏吟、反吟、合十、三般卦：和外部排盤標出的盤一模一樣，而且九宮逐宮都成立', () => {
  const expected = new Map();
  for (const [key, list] of Object.entries(PATTERNS)) {
    for (const id of list.split(' ')) expected.set(id, [...(expected.get(id) || []), key]);
  }
  const seen = {};
  for (const { p, sit, c } of ALL) {
    const keys = c.patterns.map((x) => x.key);
    assert.deepEqual([...keys].sort(), (expected.get(`${p}${sit}`) || []).sort(), `${p}運 ${c.label}`);
    for (const key of keys) {
      seen[key] = (seen[key] || 0) + 1;
      const role = key.startsWith('water') ? 'water' : 'mountain';
      for (const d of PATH) {
        const t = [c.base[d], c.mountain[d], c.water[d]];
        if (key.endsWith('fuyin')) assert.equal(HOME[c[role][d]], d, `${p}運 ${c.label} ${d} 伏吟要回到原位`);
        if (key.endsWith('fanyin')) assert.equal(HOME[c[role][d]], OPPOSITE[d], `${p}運 ${c.label} ${d} 反吟要在對面`);
        if (key.endsWith('he10')) assert.equal(c.base[d] + c[role][d], 10, `${p}運 ${c.label} ${d} 合十`);
        if (key === 'parents') assert.ok(new Set(t).size === 3 && new Set(t.map((n) => n % 3)).size === 1, `${p}運 ${c.label} ${d} 父母三般卦：${t}`);
        if (key === 'chain') {
          const s = [...t].sort((a, b) => a - b).join('');
          assert.ok(['123', '234', '345', '456', '567', '678', '789', '189', '129'].includes(s), `${p}運 ${c.label} ${d} 連珠：${s}`);
        }
      }
    }
    // 伏吟、反吟只會在五黃入中的時候發生
    for (const role of ['mountain', 'water']) {
      if (c[role]['中'] !== 5) assert.ok(!keys.some((k) => k.startsWith(role) && /yin$/.test(k)), `${p}運 ${c.label}`);
    }
  }
  assert.deepEqual(seen, { 'mountain-fuyin': 12, 'mountain-fanyin': 12, 'water-fuyin': 12, 'water-fanyin': 12, 'mountain-he10': 12, 'water-he10': 12, parents: 16, chain: 16 });
});

test('入住年換成運：1864 年起每 20 年一運、180 年一輪，和萬年曆（lunar-typescript）的三元九運一致', () => {
  const N = '一二三四五六七八九';
  for (let y = 1700; y <= 2400; y += 1) assert.equal(periodOfYear(y), N.indexOf(LunarYear.fromYear(y).getYun()[0]) + 1, String(y));
  assert.deepEqual([2003, 2004, 2023, 2024, 2043, 2044, 1863, 1864].map(periodOfYear), [7, 8, 8, 9, 9, 1, 9, 1]);
});

test('羅盤度數換成坐向：離交界不到 3° 提醒兼向，交界也是兩個方位的分界時算出卦', () => {
  for (let d = 0; d < 360; d += 0.5) {
    const f = facingFromDegree(d);
    assert.equal(f.face, mountainOf(d), `${d}° 要和羅盤畫面顯示的山一致`);
    assert.equal(houseChart({ sit: f.sit, period: 9 }).face, f.face, `${d}° 坐山的對面就是量到的向`);
  }
  assert.deepEqual(facingFromDegree(180), { face: '午', sit: '子', deg: 180, gap: 7.5, near: null, crossDir: false });
  assert.deepEqual(facingFromDegree(186), { face: '午', sit: '子', deg: 186, gap: 1.5, near: '丁', crossDir: false });
  assert.deepEqual(facingFromDegree(201), { face: '丁', sit: '癸', deg: 201, gap: 1.5, near: '未', crossDir: true });
  assert.deepEqual(facingFromDegree(353), { face: '子', sit: '午', deg: 353, gap: 0.5, near: '壬', crossDir: false });
  assert.deepEqual(facingFromDegree(337), { face: '亥', sit: '巳', deg: 337, gap: 0.5, near: '壬', crossDir: true });
  assert.deepEqual(facingFromDegree(-7), facingFromDegree(353), '負的度數要繞回來');
  assert.deepEqual(facingFromDegree(810), facingFromDegree(90));
  // 3° 是界線：剛好 3° 不算兼向，再近一點就算
  assert.equal(facingFromDegree(184.5).near, null);
  assert.equal(facingFromDegree(184.6).near, '丁');
  assert.deepEqual([facingFromDegree(186.04).deg, facingFromDegree(186.04).gap], [186, 1.5]);
});

test('量到的向要提醒什麼：正向只報度數；兼向、出卦提醒可能要改用替卦', () => {
  assert.deepEqual(facingNote(facingFromDegree(180)), { warn: false, text: '用手機羅盤量到向 180°：子山午向。離兩山的交界還有 7.5°，照下卦排就可以。' });
  const jian = facingNote(facingFromDegree(186));
  assert.equal(jian.warn, true);
  assert.match(jian.text, /^用手機羅盤量到向 186°：子山午向。離午和丁的交界只差 1\.5°（兼向）：很多老師會改用替卦/);
  assert.doesNotMatch(jian.text, /出卦/);
  const out = facingNote(facingFromDegree(201));
  assert.equal(out.warn, true);
  assert.match(out.text, /離丁和未的交界只差 1\.5°（兼向，而且跨到另一個方位，叫出卦）/);
});

test('要小心的星：平常是五黃、二黑；當運或下一運的那一顆不算', () => {
  assert.deepEqual(avoidStars(9), [5, 2]);
  assert.deepEqual(avoidStars(8), [5, 2]);
  assert.deepEqual(avoidStars(5), [2], '五運的五黃是當運的星');
  assert.deepEqual(avoidStars(4), [2], '四運的五黃是下一運的生氣星');
  assert.deepEqual(avoidStars(1), [5], '一運的二黑是下一運的生氣星');
  assert.deepEqual(avoidStars(2), [5], '二運的二黑是當運的星');
});

test('建議：舊運的盤提醒退氣、當運財星與人丁星在哪、未來財星、宅盤的五黃二黑和今年飛星疊上去', () => {
  const c = houseChart({ sit: '子', period: 8 });
  const ys = flyingStars(2026).at; // 2026 年一白入中：五黃到南（這間的向首）、二黑到西北；丙午年太歲也在南、歲破在北
  assert.deepEqual([ys['中'], ys['南'], ys['西北']], [1, 5, 2]);
  const bad = badDirs(flyingStars(2026));
  const list = houseAdvice(c, { now: 9, bad, monthAt: flown(4, true), year: 2026 });
  const by = Object.fromEntries(list.map((x) => [x.key, x]));
  assert.equal(by.formation.title, '子山午向・雙星到向');
  assert.match(by.formation.text, /這是八運的盤；現在是九運，原本當運的八白已經退氣/);
  assert.match(by.formation.text, /大修/);
  assert.deepEqual([by.wealth.dir, by.wealth.title], ['東北', '財星（當運的向星九紫）在東北']);
  assert.match(by.wealth.text, /^宜動/);
  assert.deepEqual([by.people.dir, by.people.title], ['北', '人丁星（當運的山星九紫）在北']);
  assert.match(by.people.text, /^宜靜/);
  assert.deepEqual([by.future.dir, by.future.title], ['西', '未來的財星（一白向星）在西']);
  assert.equal(by['bad-東'].title, '東：五黃向星、二黑山星');
  assert.equal(by['bad-西北'].title, '西北：二黑向星、五黃山星');
  assert.match(by['bad-西北'].text, /2026 年的二黑又飛到這裡/);
  assert.doesNotMatch(by['bad-東'].text, /又飛到這裡/);
  assert.deepEqual([by['year-door'].dir, by['year-door'].title], ['南', '2026 年向首（南）有五黃、太歲']);
  assert.equal(by['month-door'], undefined, '這個月四綠入中，五黃不在南');
  assert.ok(list.every((x) => ['good', 'bad', 'info'].includes(x.tone) && x.title && x.text));

  // 這個月一白入中：五黃也到大門
  assert.equal(houseAdvice(c, { now: 9, bad, monthAt: flown(1, true), year: 2026 }).find((x) => x.key === 'month-door').dir, '南');
  // 同一個運：不提醒退氣；今年的年煞不在大門就不提（2010 年庚寅：二黑、太歲在東北，五黃、歲破在西南，南沒有）
  const same = houseAdvice(c, { now: 8, bad: badDirs(flyingStars(2010)), monthAt: flown(3, true), year: 2010 });
  assert.doesNotMatch(same[0].text, /退氣/);
  assert.ok(!same.some((x) => x.key === 'year-door'));
  // 有特殊格局的盤：格局緊接在第一條後面
  const c9 = houseChart({ sit: '子', period: 9 });
  assert.deepEqual(houseAdvice(c9, { now: 9, bad, monthAt: ys, year: 2026 }).slice(0, 2).map((x) => x.title), ['子山午向・雙星到坐', '山星反吟']);
});

test('建議：向首碰上今年的太歲、歲破、二黑也要提，宅盤的五黃二黑碰上太歲也要講（和同一頁的飛星卡同一份年煞；V2 F4）', () => {
  // 以前只疊今年的五黃：飛星卡寫「南有五黃、太歲」，宅盤只寫五黃；大門朝今年的太歲、歲破、二黑都不提
  // 2027 年（丁未）：九紫入中，五黃在北、二黑在西；太歲在西南（未）、歲破在東北（丑）
  const b27 = badDirs(flyingStars(2027));
  assert.deepEqual(b27, { 北: ['五黃'], 西: ['二黑'], 西南: ['太歲'], 東北: ['歲破'] });
  const list = (sit, bad, year) => houseAdvice(houseChart({ sit, period: 8 }), { now: 9, bad, monthAt: {}, year });
  const door = (sit, bad, year) => list(sit, bad, year).find((x) => x.key === 'year-door');
  // 丑山未向：大門朝西南，2027 年太歲在那裡。金屬是化五黃、二黑的，只有太歲時不叫人擺
  const t = door('丑', b27, 2027);
  assert.deepEqual([t.dir, t.tone, t.title, t.text], ['西南', 'bad', '2027 年向首（西南）有太歲', '大門這一邊今年別動工、別換門；出入保持安靜整齊。']);
  assert.equal(door('未', b27, 2027).title, '2027 年向首（東北）有歲破');
  // 卯山酉向：大門朝西，二黑是土星，照樣擺金屬
  const e = door('卯', b27, 2027);
  assert.equal(e.title, '2027 年向首（西）有二黑');
  assert.match(e.text, /門口放一個金屬擺件/);
  // 2026 年（丙午）：南同時有五黃和太歲，子山午向兩個都講
  assert.equal(door('子', badDirs(flyingStars(2026)), 2026).title, '2026 年向首（南）有五黃、太歲');
  // 宅盤的五黃二黑（子山午向八運：東、西北）碰上年煞。2023 年（癸卯）：四綠入中，二黑飛到東、太歲也在東
  const by23 = Object.fromEntries(list('子', badDirs(flyingStars(2023)), 2023).map((x) => [x.key, x]));
  assert.match(by23['bad-東'].text, /2023 年的二黑又飛到這裡，太歲也在這一邊，和宅盤疊在一起，這一年特別別動工、少久待。$/);
  // 2035 年（乙卯）：太歲在東（沒有飛星），二黑在西北
  const by35 = Object.fromEntries(list('子', badDirs(flyingStars(2035)), 2035).map((x) => [x.key, x]));
  assert.match(by35['bad-東'].text, /2035 年的太歲在這一邊，和宅盤疊在一起，這一年特別別動工、少久待。$/);
  assert.match(by35['bad-西北'].text, /2035 年的二黑又飛到這裡，和宅盤疊在一起/);
});

test('建議：當運星在房子中央另外講；當運和下一運的星（五運的五黃、一運的二黑）不叫人避開', () => {
  const c = houseChart({ sit: '子', period: 8 }); // 山星 4、向星 3 入中
  const quiet = flown(9, true);
  // 這裡只看宅盤本身：今年沒有年煞疊上來
  const at = (now) => Object.fromEntries(houseAdvice(c, { now, bad: {}, monthAt: quiet, year: 2026 }).map((x) => [x.key, x]));
  assert.equal(at(3).wealth.dir, '中');
  assert.match(at(3).wealth.title, /在房子中央/);
  assert.match(at(3).wealth.text, /^在房子中央/);
  assert.equal(at(4).people.dir, '中');
  assert.match(at(4).people.text, /^在房子中央/);
  assert.equal(at(2).future.dir, '中');
  const titles = (now) => Object.values(at(now)).filter((x) => x.key.startsWith('bad-')).map((x) => x.title).join('；');
  assert.match(titles(9), /五黃/);
  assert.match(titles(9), /二黑/);
  assert.doesNotMatch(titles(5), /五黃/, '五運的五黃是當運的星');
  assert.match(titles(5), /二黑/);
  assert.doesNotMatch(titles(1), /二黑/, '一運的二黑是下一運的生氣星');
  assert.doesNotMatch(titles(4), /五黃/, '四運的五黃是下一運的生氣星');
  assert.match(at(1).future.title, /二黑向星/, '一運的未來財星是二黑');
});

test('九星名稱：繁體、和年月飛星同一套叫法', () => {
  assert.deepEqual(Object.values(STAR_NAME), ['一白', '二黑', '三碧', '四綠', '五黃', '六白', '七赤', '八白', '九紫']);
});

test('輸入不對要講清楚，不排出錯的盤', () => {
  for (const sit of ['X', '', '子山', undefined, 1]) assert.throws(() => houseChart({ sit, period: 8 }), RangeError, String(sit));
  for (const period of [0, 10, 8.5, '8', undefined]) assert.throws(() => houseChart({ sit: '子', period }), RangeError, String(period));
});

test('宅盤的文字：不出現宿命、恐嚇、打包票的字眼（216 張盤 × 九個運的建議都掃一次）', () => {
  const WORDS = ['剋夫', '剋妻', '克夫', '克妻', '命硬', '守寡', '寡婦', '短命', '早死', '早逝', '橫死', '刑剋', '敗家', '命不好', '注定', '必定', '保證', '一定會', '絕對會', '壽命'];
  const RE = /一定|必有|必定|必然|注定|血光|車禍|車關|開刀|橫死|喪命|機率|%|剋夫|剋妻|命硬|守寡|短命|早死|保證|絕對會|普通/;
  const texts = new Set([...HOUSE_HELP, HOUSE_MEASURE]);
  for (let d = 0; d < 360; d += 0.5) texts.add(facingNote(facingFromDegree(d)).text);
  for (const { c } of ALL) {
    for (let now = 1; now <= 9; now += 1) {
      // 這個月的五黃排在向首；今年的年煞每個方位都放（飛星和太歲一起、只有歲破、只有二黑），「疊上去」「到大門」的各種句子都會出現
      const five = flown(((5 - PATH.indexOf(c.faceDir) - 1 + 18) % 9) + 1, true);
      for (const kinds of [['五黃', '太歲'], ['歲破'], ['二黑']]) {
        const bad = Object.fromEntries(PATH.map((d) => [d, kinds]));
        for (const x of houseAdvice(c, { now, bad, monthAt: five, year: 2026 })) texts.add(x.title).add(x.text);
      }
    }
  }
  assert.ok(texts.size > 200, `只收到 ${texts.size} 段文字`);
  for (const re of [/又飛到這裡，太歲也在這一邊/, /年的歲破在這一邊/, /二黑又飛到這裡，和宅盤/, /這個月五黃到向首/, /向首（.+）有五黃、太歲/, /向首（.+）有歲破/]) {
    assert.ok([...texts].some((t) => re.test(t)), `疊上去的句子要掃到：${re}`);
  }
  for (const t of texts) {
    for (const w of WORDS) assert.ok(!t.includes(w), `「${w}」出現在：${t}`);
    assert.doesNotMatch(t, RE);
  }
});
