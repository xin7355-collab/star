// 年份後面括號歲數：使用者要「年份會發生的事情，都括弧幾歲」（2026-12-12）。
// 歲數是那一年生日過後的實歲（年份減出生年），和人生時間軸、工作時間軸列上的「N 歲」同一個算法，
// 同一個年份在不同卡片上才不會差一歲。大運、紫微大限傳統上講虛歲，畫面上另外標「虛歲」，不用這裡的寫法。
// 不知道出生年（生日資料不完整）時只寫年份，不猜歲數。

/** 台灣民法 18 歲成年：未滿 18 歲用孩子的講法（我需要的人、人生專題、工作方向共用） */
export const ADULT = 18;

/** 那一年的實歲；出生年不是整數、或年份在出生前，回傳 null */
export const ageAt = (year, birthYear) => (Number.isInteger(birthYear) && Number.isInteger(year) && year >= birthYear ? year - birthYear : null);

/** 2030（42 歲）；unit 給「年」時是 2030 年（42 歲） */
export function yearAge(year, birthYear, unit = '') {
  const a = ageAt(year, birthYear);
  return `${year}${unit}${a === null ? '' : `（${a} 歲）`}`;
}

/** 2028（40 歲）、2029（41 歲） */
export const yearsAge = (years, birthYear, unit = '') => years.map((y) => yearAge(y, birthYear, unit)).join('、');

/** 一段期間：2030–2039（42–51 歲） */
export function spanAge(from, to, birthYear) {
  // 頭尾同一年（例如這步大運今年就結束）：寫「2026（36 歲）」，不寫「2026–2026（36–36 歲）」
  if (from === to) { const a0 = ageAt(from, birthYear); return `${from}${a0 === null ? '' : `（${a0} 歲）`}`; }
  const a = ageAt(from, birthYear);
  const b = ageAt(to, birthYear);
  return `${from}–${to}${a === null || b === null ? '' : `（${a}–${b} 歲）`}`;
}
