// 金錢卦：三枚銅錢擲六次，第一次是最下面的初爻，往上排成一卦。
// ・坊間通行的算法：背面算 3、字面算 2，三枚加起來——6 老陰（×，會變陽）、7 少陽、8 少陰、9 老陽（○，會變陰）。
//   等於只看有幾個背面：0 個是 6、1 個是 7、2 個是 8、3 個是 9。常有人引作《火珠林》「一背為單、二背為拆、
//   三背為重、三字為交」，但維基文庫的《火珠林》全文找不到這句，所以畫面上不標出處。
// ・每一爻會動的機率是 1/4：六爻都不動約 17.8%、剛好一個動爻約 35.6%、兩個以上約 46.6%。多動爻很常見，
//   不能套梅花的體用（體用要剛好一個動爻），改用《易學啟蒙・考變占》決定讀哪幾句（iching-hexagram.js），六爻另外細看。
// ・手機代擲用 crypto.getRandomValues，每個位元組只取最低位：256 是偶數，正反面剛好各半、沒有偏差；不用 Math.random。

import { hexagramOf, flipLines, mutualOf, oppositeOf, reversedOf, readingPlan } from './iching-hexagram.js';

export const VALUES = {
  6: { name: '老陰', yang: 0, moving: true, mark: '×' },
  7: { name: '少陽', yang: 1, moving: false, mark: '' },
  8: { name: '少陰', yang: 0, moving: false, mark: '' },
  9: { name: '老陽', yang: 1, moving: true, mark: '○' },
};

/** 三枚銅錢（true＝背面）擲出的數：6～9 */
export const valueOfCoins = (coins) => 6 + coins.filter(Boolean).length;

/** 手動輸入「這一次有幾個背面」（0～3）換成 6～9；不合法回傳 null */
export function valueOfBacks(backs) {
  if (backs === '' || backs === null || backs === undefined) return null;
  const n = Number(backs);
  return Number.isInteger(n) && n >= 0 && n <= 3 ? 6 + n : null;
}

const cryptoBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/**
 * 手機代擲一次三枚銅錢
 * @param {(n:number)=>Uint8Array|number[]} [random] 給測試注入固定的位元組；預設用密碼學亂數
 */
export function tossCoins(random = cryptoBytes) {
  const coins = [...random(3)].slice(0, 3).map((b) => (b & 1) === 1);
  return { coins, value: valueOfCoins(coins) };
}

/**
 * 六次的結果排成一卦（第一次是初爻）
 * @param {Array<number|string>} values 六個 6～9
 */
export function castByCoins(values) {
  const vals = Array.isArray(values) ? values.map((v) => (v === '' || v === null ? NaN : Number(v))) : [];
  if (vals.length !== 6 || vals.some((v) => !VALUES[v])) return { ok: false, error: '要擲滿六次，每一次是 6～9（三枚銅錢裡有幾個背面：0～3 個）。' };
  const lines = vals.map((v) => VALUES[v].yang);
  const movingLines = vals.flatMap((v, i) => (VALUES[v].moving ? [i + 1] : []));
  return {
    ok: true,
    method: 'coins',
    basis: `擲銅錢六次（由初爻往上）：${vals.join('、')}`,
    values: vals,
    lines,
    movingLines,
    base: hexagramOf(lines),
    bian: hexagramOf(flipLines(lines, movingLines)),
    hu: mutualOf(lines),
    cuo: oppositeOf(lines),
    zong: reversedOf(lines),
    plan: readingPlan(lines, movingLines),
  };
}
