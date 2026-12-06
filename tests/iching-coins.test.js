// 金錢卦：幾個背面換成 6～9、手機代擲沒有偏差、六次排成一卦、多動爻接考變占、不合法的輸入擋下來。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VALUES, valueOfCoins, valueOfBacks, tossCoins, castByCoins } from '../js/core/iching-coins.js';
import { readingPlan } from '../js/core/iching-hexagram.js';

// 擲出來的卦照考變占讀哪幾句（畫面由 iching-interpret.js 用同一個 readingPlan 算）
const planOf = (c) => readingPlan(c.lines, c.movingLines);

test('三枚銅錢：背面算 3、字面算 2 → 幾個背面就是 6 加幾（0 背老陰、1 背少陽、2 背少陰、3 背老陽）', () => {
  for (let mask = 0; mask < 8; mask += 1) {
    const coins = [0, 1, 2].map((i) => Boolean((mask >> i) & 1));
    const sum = coins.reduce((s, back) => s + (back ? 3 : 2), 0);
    assert.equal(valueOfCoins(coins), sum, coins.join());
  }
  assert.deepEqual([6, 7, 8, 9].map((v) => VALUES[v].name), ['老陰', '少陽', '少陰', '老陽']);
  assert.deepEqual([6, 7, 8, 9].map((v) => VALUES[v].moving), [true, false, false, true]);
  assert.deepEqual([6, 7, 8, 9].map((v) => VALUES[v].yang), [0, 1, 0, 1]);
});

test('每一爻動的機率 1/4：六爻都不動 17.8%、剛好一個 35.6%、兩個以上 46.6%（畫面上的說明數字）', () => {
  let moving = 0;
  for (let mask = 0; mask < 8; mask += 1) if (VALUES[valueOfCoins([0, 1, 2].map((i) => Boolean((mask >> i) & 1)))].moving) moving += 1;
  const p = moving / 8;
  assert.equal(p, 1 / 4);
  const none = (1 - p) ** 6;
  const one = 6 * p * (1 - p) ** 5;
  assert.deepEqual([none, one, 1 - none - one].map((x) => (x * 100).toFixed(1)), ['17.8', '35.6', '46.6']);
});

test('手機代擲：每個位元組只取最低位，256 種位元組正反剛好各半；預設用密碼學亂數', () => {
  let backs = 0;
  for (let b = 0; b < 256; b += 1) if (tossCoins(() => [b, 0, 0]).coins[0]) backs += 1;
  assert.equal(backs, 128);
  assert.deepEqual(tossCoins(() => [1, 0, 3]), { coins: [true, false, true], value: 8 });
  assert.deepEqual(tossCoins(() => new Uint8Array([254, 255, 0])), { coins: [false, true, false], value: 7 });
  const seen = new Set();
  for (let i = 0; i < 400; i += 1) {
    const t = tossCoins();
    assert.equal(t.coins.length, 3);
    seen.add(t.value);
  }
  assert.deepEqual([...seen].sort(), [6, 7, 8, 9]);
});

test('手動輸入幾個背面：0～3 才收，字串數字也可以；其他回傳 null', () => {
  assert.deepEqual([0, 1, 2, 3, '2'].map(valueOfBacks), [6, 7, 8, 9, 8]);
  for (const bad of [-1, 4, 1.5, '', 'a', null, undefined, NaN]) assert.equal(valueOfBacks(bad), null, String(bad));
});

test('六次排成一卦：規格書例子 7、8、9、8、7、6 → 既濟三、上爻動，變益；互錯綜都是未濟；讀既濟九三、上六，上六為主', () => {
  const c = castByCoins([7, 8, 9, 8, 7, 6]);
  assert.equal(c.ok, true);
  assert.equal(c.method, 'coins');
  assert.deepEqual(c.lines, [1, 0, 1, 0, 1, 0]);
  assert.deepEqual(c.movingLines, [3, 6]);
  assert.deepEqual([c.base.name, c.bian.name, c.hu.name, c.cuo.name, c.zong.name], ['水火既濟', '風雷益', '火水未濟', '火水未濟', '火水未濟']);
  assert.deepEqual(planOf(c).read.map((x) => `${x.title}${x.main ? '*' : ''}`), ['既濟九三', '既濟上六*']);
  assert.match(c.basis, /7、8、9、8、7、6/);
});

test('六爻安靜、六爻全動、字串輸入', () => {
  const still = castByCoins([7, 7, 7, 8, 8, 8]);
  assert.deepEqual([still.base.name, still.bian.name, still.movingLines.length, planOf(still).count], ['地天泰', '地天泰', 0, 0]);
  const all = castByCoins(['9', '9', '9', '9', '9', '9']);
  assert.deepEqual([all.base.name, all.bian.name], ['乾為天', '坤為地']);
  assert.deepEqual(all.values, [9, 9, 9, 9, 9, 9]);
  assert.equal(planOf(all).read[0].title, '乾用九');
});

test('不合法：不是六次、出現 6～9 以外的數、空白、不是陣列，都擋下來並說明怎麼填', () => {
  for (const bad of [[7, 8, 9, 8, 7], [7, 8, 9, 8, 7, 6, 7], [7, 8, 9, 8, 7, 5], [7, 8, 9, 8, 7, 10], [7, 8, 9, 8, 7, ''], [7, 8, 9, 8, 7, 'x'], [7, 8, 9, 8, 7, 6.5], [7, 8, 9, 8, 7, null], null, '789876']) {
    const r = castByCoins(bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.match(r.error, /六次/);
  }
});
