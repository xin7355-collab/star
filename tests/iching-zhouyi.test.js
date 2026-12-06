// 《周易》原文（scripts/gen-zhouyi.py 產生的 iching-zhouyi-data.js）與白話（iching-plain.js）的完整性。
// 為什麼要測：卦序或六爻陰陽只要錯一卦，擲出來的卦就會配到別卦的原文，使用者看不出來；
// 字形回到簡體或異體（维基錄文原本就混了「济、愿、云」），台灣使用者會以為是亂碼或錯字。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZHOUYI } from '../js/core/iching-zhouyi-data.js';
import { PLAIN } from '../js/core/iching-plain.js';
import { hexagramOf, shortName } from '../js/core/iching-hexagram.js';
import { termsIn } from '../js/core/glossary.js';
import { STROKES } from '../js/core/kangxi-data.js';

const BIG5 = new Set(STROKES.join(''));
const bitsOf = (r) => [...r[1]].map(Number);
const texts = (r) => [r[2], r[3], r[4], ...r[5], ...r[6], ...(r[7] || [])];
const plains = (p) => [p[0], ...p[1], ...(p[2] ? [p[2]] : [])];
const get = (name) => ZHOUYI.find((r) => r[0] === name);
// 原錄文出現過的簡體字、以及定案不用的異體（原典「无」一律寫「無」）
const NOT_TW = [...'无羣衆牀蔾内济觌愿云丑'];

test('64 卦照通行本卦序，卦名和六爻陰陽跟卦象核心對得上', () => {
  assert.equal(ZHOUYI.length, 64);
  ZHOUYI.forEach((r, i) => {
    assert.match(r[1], /^[01]{6}$/, r[0]);
    const hx = hexagramOf(bitsOf(r));
    assert.equal(hx.num, i + 1, `${r[0]} 的六爻對到第 ${hx.num} 卦`);
    assert.equal(shortName(hx), r[0]);
  });
});

test('每卦都有卦辭、彖傳、大象和六爻的爻辭、小象；只有乾、坤有用九、用六', () => {
  for (const r of ZHOUYI) {
    assert.equal(r[5].length, 6, `${r[0]} 爻辭`);
    assert.equal(r[6].length, 6, `${r[0]} 小象`);
    // 卦辭開頭是卦名；坎卦經文作「習坎」，履、否、同人、艮的卦辭直接接在卦名後面沒有冒號
    assert.ok(r[2].startsWith(r[0]) || r[2].startsWith(`習${r[0]}`), `${r[0]} 卦辭：${r[2]}`);
    if (r[0] === '乾' || r[0] === '坤') assert.equal(r[7].length, 2, r[0]);
    else assert.equal(r.length, 7, `${r[0]} 不該有用九、用六`);
  }
  assert.deepEqual(get('乾')[7], ['見群龍無首，吉。', '用九，天德不可為首也。']);
  assert.deepEqual(get('坤')[7], ['利永貞。', '用六永貞，以大終也。']);
});

test('每一句都完整（句號結尾），沒有殘留的維基標記、簡體字或非台灣標準字形，全部是 Big5 字', () => {
  for (const r of ZHOUYI) {
    for (const s of texts(r)) {
      assert.match(s, /[。！？]$/, `${r[0]}：${s}`);
      assert.doesNotMatch(s, /[{}<>[\]|⟨⟩A-Za-z0-9]/, `${r[0]}：${s}`);
      for (const ch of s) {
        assert.ok(!NOT_TW.includes(ch), `${r[0]} 有「${ch}」：${s}`);
        if (!/\p{P}/u.test(ch)) assert.ok(BIG5.has(ch), `${r[0]} 的「${ch}」不在 Big5：${s}`);
      }
    }
  }
});

test('三個版本比對後定案的字句（錄文錯字、異文、斷句）沒有退回去', () => {
  // 阮刻本錄文誤作「白我致寇」；維基作簡體「济」、異文「樽酒簋，貳用缶」
  assert.equal(get('需')[6][2], '需于泥，災在外也。自我致寇，敬慎不敗也。');
  assert.equal(get('坎')[5][3], '樽酒簋貳，用缶，納約自牖，終無咎。');
  assert.equal(get('坎')[6][3], '樽酒簋貳，剛柔際也。');
  // 維基作簡體「云」；「已上」是王弼本
  assert.equal(get('小過')[6][4], '密雲不雨，已上也。');
  // 維基斷成「不利。有攸往。」意思會變成可以去
  assert.equal(get('剝')[2], '剝：不利有攸往。');
  // 王弼本作「曰閑」、沒有「吉」；革卦作「已日」（王弼注「即日不孚，已日乃孚」）
  assert.equal(get('大畜')[5][2], '良馬逐，利艱貞。曰閑輿衛，利有攸往。');
  assert.equal(get('革')[2], '革：已日乃孚，元亨。利貞。悔亡。');
  // 王弼本彖傳沒有「剛柔交錯」
  assert.ok(!get('賁')[3].includes('剛柔交錯'));
  assert.equal(get('中孚')[5][3], '月幾望，馬匹亡，無咎。');
});

test('白話：64 卦都有卦辭和六爻，只有乾、坤有用九、用六；每句都有生活建議、沒有沒解釋的術語', () => {
  assert.equal(PLAIN.length, 64);
  PLAIN.forEach((p, i) => {
    const name = ZHOUYI[i][0];
    assert.equal(p[1].length, 6, name);
    assert.equal(Boolean(p[2]), name === '乾' || name === '坤', `${name} 用九、用六`);
    for (const s of plains(p)) {
      // 格式是「原文在說什麼：放到生活裡怎麼做」。擲到這一爻時畫面主要就讀這句，只有字面翻譯（例如「守正吉。」）等於沒解讀
      assert.ok(s.includes('：') && s.split('：').pop().length >= 8, `${name} 缺少生活建議：${s}`);
      assert.match(s, /[。！？]$/, `${name}：${s}`);
      assert.deepEqual(termsIn(s), [], `${name}：${s}`);
      for (const ch of s) if (!/\p{P}/u.test(ch)) assert.ok(BIG5.has(ch), `${name} 的「${ch}」不在 Big5：${s}`);
    }
  });
});
