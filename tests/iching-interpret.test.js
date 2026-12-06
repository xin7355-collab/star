// 起卦結果配原文與白話：考變占排出的每一句都要拿到「那一卦、那一爻」的原文，不能錯卦、錯爻。
// 六爻 64 卦 × 動爻 64 種組合全部跑一遍，再對幾個書上的例子逐字比。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpret, textsOf, SOURCE_NOTE } from '../js/core/iching-interpret.js';
import { hexagram, linesOf } from '../js/core/iching-hexagram.js';
import { ZHOUYI } from '../js/core/iching-zhouyi-data.js';
import { PLAIN } from '../js/core/iching-plain.js';

const ALL = [];
for (let u = 1; u <= 8; u += 1) for (let l = 1; l <= 8; l += 1) ALL.push(hexagram(u, l));
const byName = (name) => ALL.find((x) => x.name === name);
const L = (name) => linesOf(byName(name));
const quotes = (r) => r.items.map((x) => `${x.role}・${x.title}：${x.quote}`);

test('沒有動爻讀本卦卦辭，附彖傳和大象', () => {
  const r = interpret(L('乾為天'), []);
  assert.deepEqual(quotes(r), ['本卦・乾卦辭：乾：元亨。利貞。']);
  assert.equal(r.main, r.items[0]);
  assert.deepEqual(r.main.notes.map((n) => n.label), ['彖傳', '大象']);
  assert.equal(r.main.notes[1].text, '天行健，君子以自強不息。');
  assert.equal(r.main.plain, PLAIN[0][0]);
});

test('一個、兩個動爻讀本卦的爻辭，兩個時以上面那一爻為主；附小象', () => {
  const one = interpret(L('水火既濟'), [3]);
  assert.deepEqual(quotes(one), ['本卦・既濟九三：高宗伐鬼方，三年克之，小人勿用。']);
  assert.deepEqual(one.main.notes, [{ label: '小象', why: '解釋這一爻', text: '三年克之，憊也。' }]);
  const two = interpret(L('水火既濟'), [6, 3, 3]); // 順序、重複不影響
  assert.deepEqual(quotes(two), ['本卦・既濟九三：高宗伐鬼方，三年克之，小人勿用。', '本卦・既濟上六：濡其首，厲。']);
  assert.equal(two.main.title, '既濟上六');
  assert.equal(two.main.plain, PLAIN[62][1][5]);
});

test('三個動爻讀本卦、變卦的卦辭：有初爻以本卦為主，沒有初爻以變卦為主', () => {
  const front = interpret(L('乾為天'), [1, 2, 3]);
  assert.deepEqual(quotes(front), ['本卦・乾卦辭：乾：元亨。利貞。', '變卦・否卦辭：否之匪人，不利君子貞，大往小來。']);
  assert.equal(front.main.role, '本卦');
  const back = interpret(L('乾為天'), [4, 5, 6]);
  assert.equal(back.main.role, '變卦');
  assert.equal(back.main.hexName, '地天泰');
});

test('四個、五個動爻讀變卦沒動的爻；六個全動時乾讀用九、坤讀用六，其他卦讀變卦卦辭', () => {
  const four = interpret(L('乾為天'), [1, 2, 3, 4]);
  assert.deepEqual(quotes(four), ['變卦・觀九五：觀我生，君子無咎。', '變卦・觀上九：觀其生，君子無咎。']);
  assert.equal(four.main.title, '觀九五');
  const five = interpret(L('乾為天'), [1, 2, 3, 4, 5]);
  assert.deepEqual(quotes(five), ['變卦・剝上九：碩果不食，君子得輿，小人剝廬。']);
  const qian = interpret(L('乾為天'), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(quotes(qian), ['本卦・乾用九：見群龍無首，吉。']);
  assert.deepEqual(qian.main.notes, [{ label: '小象', why: '解釋這一句', text: '用九，天德不可為首也。' }]);
  assert.equal(qian.main.plain, PLAIN[0][2]);
  assert.deepEqual(quotes(interpret(L('坤為地'), [1, 2, 3, 4, 5, 6])), ['本卦・坤用六：利永貞。']);
  assert.deepEqual(quotes(interpret(L('水火既濟'), [1, 2, 3, 4, 5, 6])), ['變卦・未濟卦辭：未濟：亨。小狐汔濟，濡其尾，無攸利。']);
});

test('64 卦 × 64 種動爻組合：每一句都來自該卦、該爻的原文，剛好一句為主，白話與傳文都有內容', () => {
  for (const hx of ALL) {
    for (let mask = 0; mask < 64; mask += 1) {
      const moving = [1, 2, 3, 4, 5, 6].filter((p) => mask & (1 << (p - 1)));
      const r = interpret(linesOf(hx), moving);
      assert.ok(r.items.length >= 1 && r.items.length <= 2, `${hx.name} ${moving}`);
      assert.equal(r.items.filter((x) => x.main).length, 1, `${hx.name} ${moving}`);
      for (const s of r.items) {
        const rec = ZHOUYI.find((z) => z[0] === s.title.replace(/(卦辭|初[九六]|[九六][二三四五]|上[九六]|用[九六])$/, ''));
        assert.ok(rec, s.title);
        assert.ok([rec[2], ...rec[5], ...(rec[7] || [])].includes(s.quote), `${s.title} 的原文不是這一卦的：${s.quote}`);
        assert.ok(s.plain && s.notes.every((n) => n.text && n.why), s.title);
      }
    }
  }
});

test('textsOf 依卦序對到同一卦；出處說明講原文怎麼來、白話是誰寫的', () => {
  const t = textsOf(byName('雷風恆'));
  assert.equal(t.name, '恆');
  assert.equal(t.lines.length, 6);
  assert.equal(t.use, null);
  for (const w of ['三個古本', '白話是本 App', '《易傳》']) assert.ok(SOURCE_NOTE.includes(w), w);
});
