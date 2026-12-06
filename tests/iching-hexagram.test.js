// 卦象核心：六爻找卦、本變互錯綜、爻題，以及朱熹《易學啟蒙・考變占》依動爻數決定讀哪幾句。
// 三爻變的前十卦、後十卦對的是《易學啟蒙通釋》（四庫全書本）卷下卦變圖與注文舉的乾、坤兩例。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRIGRAMS, hexagram, hexagramOf, linesOf, trigramOf, shortName, flipLines, mutualOf, oppositeOf, reversedOf, lineTitle, readingPlan,
} from '../js/core/iching-hexagram.js';

const ALL = [];
for (let u = 1; u <= 8; u += 1) for (let l = 1; l <= 8; l += 1) ALL.push(hexagram(u, l));
const byName = (name) => ALL.find((x) => x.name === name);
const combos = (k) => {
  const out = [];
  const walk = (start, picked) => {
    if (picked.length === k) { out.push(picked); return; }
    for (let p = start; p <= 6; p += 1) walk(p + 1, [...picked, p]);
  };
  walk(1, []);
  return out;
};

test('六爻找卦：64 卦由六爻找回同一個卦，八卦由三爻找回同一個卦', () => {
  assert.equal(new Set(ALL.map((x) => x.name)).size, 64);
  for (const hx of ALL) assert.equal(hexagramOf(linesOf(hx)), hx, hx.name);
  for (const t of TRIGRAMS) assert.equal(trigramOf(t.lines), t, t.name);
  assert.deepEqual(linesOf(byName('水火既濟')), [1, 0, 1, 0, 1, 0]);
  assert.equal(hexagramOf([1, 1, 1, 0, 0, 0]).name, '地天泰'); // 下乾上坤
});

test('簡稱與爻題：乾為天→乾、水火既濟→既濟；陽爻稱九、陰爻稱六，初、上放前面', () => {
  assert.deepEqual(['乾為天', '水火既濟', '天地否', '雷風恆'].map((n) => shortName(byName(n))), ['乾', '既濟', '否', '恆']);
  const t = (name) => [1, 2, 3, 4, 5, 6].map((p) => lineTitle(linesOf(byName(name)), p)).join(' ');
  assert.equal(t('乾為天'), '初九 九二 九三 九四 九五 上九');
  assert.equal(t('坤為地'), '初六 六二 六三 六四 六五 上六');
  assert.equal(t('水火既濟'), '初九 六二 九三 六四 九五 上六');
});

test('變卦：只翻動爻；動爻重複或亂序不影響', () => {
  const lines = linesOf(byName('水火既濟'));
  assert.equal(hexagramOf(flipLines(lines, [3, 6])).name, '風雷益');
  assert.deepEqual(flipLines(lines, [6, 3, 3]), flipLines(lines, [3, 6]));
  assert.deepEqual(flipLines(lines, []), lines);
  assert.notEqual(flipLines(lines, []), lines, '回傳新陣列，不改到原本的爻');
});

test('互卦、錯卦、綜卦：既濟三者都是未濟；8 個卦顛倒還是自己；錯兩次、綜兩次都回到原卦', () => {
  const jiji = linesOf(byName('水火既濟'));
  assert.deepEqual([mutualOf(jiji), oppositeOf(jiji), reversedOf(jiji)].map((x) => x.name), ['火水未濟', '火水未濟', '火水未濟']);
  assert.equal(mutualOf(linesOf(byName('澤火革'))).name, '天風姤'); // 觀梅占：革的互卦是姤
  assert.equal(mutualOf(linesOf(byName('乾為天'))).name, '乾為天'); // 通行定義：乾的互卦還是乾（梅花另有規則，在 iching.js）
  const selfZong = ALL.filter((hx) => reversedOf(linesOf(hx)) === hx).map(shortName).sort();
  assert.deepEqual(selfZong, ['中孚', '乾', '坎', '坤', '大過', '小過', '離', '頤'].sort());
  for (const hx of ALL) {
    assert.equal(oppositeOf(linesOf(oppositeOf(linesOf(hx)))), hx, hx.name);
    assert.equal(reversedOf(linesOf(reversedOf(linesOf(hx)))), hx, hx.name);
    assert.notEqual(oppositeOf(linesOf(hx)), hx, `${hx.name}的錯卦不會是自己`);
  }
  assert.equal(reversedOf(linesOf(byName('水雷屯'))).name, '山水蒙');
});

test('考變占：零到六個動爻各讀哪幾句、哪一句為主', () => {
  const lines = linesOf(byName('水火既濟'));
  const brief = (plan) => plan.read.map((x) => `${x.hex}:${x.title}${x.main ? '*' : ''}`).join(' ');
  const p0 = readingPlan(lines, []);
  assert.equal(brief(p0), 'base:既濟卦辭*');
  assert.match(p0.quote, /^凡卦六爻皆不變，則占本卦彖辭/);
  assert.equal(brief(readingPlan(lines, [3])), 'base:既濟九三*');
  // 規格書的例子：既濟三、上爻動 → 讀既濟九三、上六，以上六為主
  const p2 = readingPlan(lines, [6, 3]);
  assert.equal(brief(p2), 'base:既濟九三 base:既濟上六*');
  assert.match(p2.quote, /仍以上爻為主/);
  // 四爻變：變卦裡沒動的兩爻、以下爻為主（既濟初二三四動 → 變成澤水困，五、上爻不動）
  const p4 = readingPlan(lines, [1, 2, 3, 4]);
  assert.equal(brief(p4), 'bian:困九五* bian:困上六');
  // 五爻變：變卦唯一沒動的那一爻（既濟只有五爻不動 → 天水訟九五）
  assert.equal(brief(readingPlan(lines, [1, 2, 3, 4, 6])), 'bian:訟九五*');
  // 六爻全變：乾用九、坤用六，其他卦看變卦卦辭
  assert.equal(brief(readingPlan(linesOf(byName('乾為天')), [1, 2, 3, 4, 5, 6])), 'base:乾用九*');
  assert.equal(brief(readingPlan(linesOf(byName('坤為地')), [1, 2, 3, 4, 5, 6])), 'base:坤用六*');
  assert.equal(brief(readingPlan(lines, [1, 2, 3, 4, 5, 6])), 'bian:未濟卦辭*');
  for (let n = 0; n <= 6; n += 1) {
    const plan = readingPlan(lines, [1, 2, 3, 4, 5, 6].slice(0, n));
    assert.equal(plan.count, n);
    assert.equal(plan.read.filter((x) => x.main).length, 1, `${n} 個動爻剛好一句為主`);
    assert.ok(plan.text && plan.quote, `${n} 個動爻有白話和原文`);
    // 原文用到的古字才白話：「彖辭」「之卦」「二用」出現在原文裡，說明就要講到
    for (const [word, gloss] of [['彖辭', '卦辭'], ['之卦', '變卦'], ['二用', '用九']]) assert.equal(plan.quote.includes(word), plan.note.includes(gloss), `${n}：${word}`);
  }
});

test('考變占三爻變：卦變圖的前十卦以本卦為主、後十卦以變卦為主（乾、坤兩例和注文一致）', () => {
  // 注：「如乾三爻變自否至恒為前十卦，自益至泰為後十卦」「如坤三爻變自泰至益為前十卦，自恒至否為後十卦」
  const QIAN = '否 漸 旅 咸 渙 未濟 困 蠱 井 恆 益 噬嗑 隨 賁 既濟 豐 損 節 歸妹 泰';
  for (const [name, list] of [['乾為天', QIAN], ['坤為地', QIAN.split(' ').reverse().join(' ')]]) {
    const lines = linesOf(byName(name));
    const sets = combos(3);
    assert.equal(sets.length, 20);
    assert.equal(sets.map((s) => shortName(hexagramOf(flipLines(lines, s)))).join(' '), list, name);
    sets.forEach((s, i) => {
      const main = readingPlan(lines, s).read.find((x) => x.main);
      assert.equal(main.hex, i < 10 ? 'base' : 'bian', `${name} ${s.join('')}`);
    });
  }
  // 其他卦一樣：三個動爻有初爻就以本卦為主
  const lines = linesOf(byName('水火既濟'));
  assert.equal(readingPlan(lines, [1, 4, 6]).read.find((x) => x.main).title, '既濟卦辭');
  assert.equal(readingPlan(lines, [2, 4, 6]).read.find((x) => x.main).title, '乾卦辭'); // 既濟二四上爻動 → 乾為天
});
