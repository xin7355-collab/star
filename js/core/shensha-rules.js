// 神煞查表（純函式，可在 Node 測試）：每一種都寫明起算基準、查法與出處，流派差異寫在註解，不混用。
// 出處逐字核對過維基文庫的四庫全書本（原文摘錄在 docs/DECISIONS.md 2026-12-04）。
// 畫面上「出處」那一行的字在 sources.js（SHENSHA_SOURCE、CITES；打開才載入，不佔首次下載），改查法時兩邊一起改。
//
// ・羊刃：以日干起，只論陽干。《三命通會》卷五〈論陽刃〉「惟甲丙戊庚壬五陽干有刃，乙丁己辛癸五陰干無刃」。
//   卷三〈論羊刃〉另有十干都有刃（祿前一辰：乙辰、丁未、己未、辛戌、癸丑）的說法，不採。
// ・飛刃：羊刃的對沖。卷三〈論羊刃〉「祿前一辰為羊刃，對衝為飛刃」。陰干不論，跟著羊刃。
// ・劫煞：三合局的絕位。卷三〈論刼煞亡神〉「申子辰以巳為刼煞…寅午戌以亥…巳酉丑以寅…亥卯未以申」。
// ・災煞：三合局將星（子午卯酉）的對沖。卷三〈論災煞〉「常居刼煞之前，衝破將星」。書中注「一名白虎煞」，
//   畫面一律寫「災煞」，免得和下面流年的白虎混在一起。
//   劫煞、災煞以年支、日支都查（和 App 的桃花、驛馬、華蓋同一套），每筆寫明是從哪一支查到的。
// ・白虎（流年歲神，民俗）：《欽定協紀辨方書》卷三引《人元祕樞經》「白虎者，歲中凶神也，常居歲後四辰」。
//   古籍講的是方位（那一方不宜動土）；用生肖對照、生肖落在白虎位叫「犯白虎」，是台灣民俗的延伸。
//   坊間多數農民曆把歲前十二神反方向排，白虎變成落在歲前四辰（古籍的官符位）：一篇研究統計 2024 年 133 本
//   台灣農民曆，只有 36 本和古籍的順序相符。兩種都列、各自標出處。
// ・血刃：不做。《三命通會》只在〈浮沉煞〉的注寫「血刃同」，算法是從戌起子逆數到生年再看落在哪一宮，
//   不是八字四柱查表；《淵海子平》沒有血刃；坊間以月支查的表找不到古籍出處。
// ・紅鸞、天喜：以出生年的地支查。《紫微斗數全書》卷二〈安紅鸞天喜訣〉「卯上起子逆數之，數到當生太歲支，
//   坐守此宮紅鸞位，對宮天喜不差移」（和內建紫微函式庫 iztro 的算法逐年比對過）。同一首訣後面說
//   「三十年前為吉曜，五十年後不相宜」，所以感情年份只在虛歲 50 以前把它當喜事的記號，以後不加分也不說壞話。
//   這裡以八字年柱（立春換年）的地支查，和桃花、驛馬同一套；紫微盤上的紅鸞跟著紫微的年分界設定，
//   立春到春節之間出生的人兩邊可能差一年。

import { ZHI } from './calendar.js';

/** 羊刃：日干 → 地支（只有陽干） */
export const YANGREN = { 甲: '卯', 丙: '午', 戊: '午', 庚: '酉', 壬: '子' };
/** 飛刃：羊刃的對沖（只有陽干） */
export const FEIREN = { 甲: '酉', 丙: '子', 戊: '子', 庚: '卯', 壬: '午' };

const GROUPS = ['申子辰', '寅午戌', '巳酉丑', '亥卯未'];
const JIESHA = { 申子辰: '巳', 寅午戌: '亥', 巳酉丑: '寅', 亥卯未: '申' };
const ZAISHA = { 申子辰: '午', 寅午戌: '子', 巳酉丑: '卯', 亥卯未: '酉' };
const groupOf = (zhi) => GROUPS.find((g) => g.includes(zhi));

/** 劫煞：以某個地支（年支或日支）所在的三合局查 */
export const jieSha = (zhi) => JIESHA[groupOf(zhi)];
/** 災煞：以某個地支（年支或日支）所在的三合局查 */
export const zaiSha = (zhi) => ZAISHA[groupOf(zhi)];

/** 流年白虎所在的地支：classic＝古籍（歲後四辰），folk＝坊間多數農民曆（反方向，歲前四辰） */
export function baiHu(yearZhi) {
  const i = ZHI.indexOf(yearZhi);
  return { classic: ZHI[(i + 8) % 12], folk: ZHI[(i + 4) % 12] };
}

/** 紅鸞、天喜所在的地支：卯起子年逆數到出生年支是紅鸞，對宮是天喜 */
export function hongLuan(yearZhi) {
  const i = ZHI.indexOf(yearZhi);
  return { 紅鸞: ZHI[(15 - i) % 12], 天喜: ZHI[(21 - i) % 12] };
}

/**
 * 某一個地支（流年、流月的地支）是不是這個人的羊刃、飛刃、劫煞、災煞。
 * @param {string} zhi 要檢查的地支
 * @param {{dayGan:string, yearZhi:string, dayZhi:string}} keys 日干、年柱地支（立春換年）、日柱地支
 * @returns {Array<{name:string, by:string}>} by：從哪裡查到的（日干、年支、日支）
 */
export function shenshaHits(zhi, { dayGan, yearZhi, dayZhi }) {
  const out = [];
  if (YANGREN[dayGan] === zhi) out.push({ name: '羊刃', by: '日干' });
  if (FEIREN[dayGan] === zhi) out.push({ name: '飛刃', by: '日干' });
  for (const [name, fn] of [['劫煞', jieSha], ['災煞', zaiSha]]) {
    const by = [['年支', yearZhi], ['日支', dayZhi]].filter(([, z]) => z && fn(z) === zhi).map(([label]) => label);
    if (by.length) out.push({ name, by: by.join('、') });
  }
  return out;
}
