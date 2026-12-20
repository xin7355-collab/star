// 時家奇門遁甲（七大系統工作包 10）：某個時刻的九宮盤（轉盤、拆補法），和某人的年命落在哪一宮。
// 每條規則都和外部排盤套件逐盤對照過（只對照結果、沒有抄程式），出處與派別差異在 docs/DECISIONS.md（2026-12-07）：
// ・定局（拆補法）：節氣交接的「那一刻」換局（不是當天 0 點）；上中下元看日柱的符頭（最近的甲日或己日）：
//   子午卯酉上元、寅申巳亥中元、辰戌丑未下元。冬至到芒種陽遁、夏至到大雪陰遁。
// ・地盤：戊己庚辛壬癸丁丙乙從局數那一宮起，陽遁照洛書數順排、陰遁逆排。
// ・旬首看時柱；旬首六儀在哪一宮，那一宮原本的星是值符、原本的門是值使。中五宮寄坤二（天禽跟天芮、值使用死門）。
// ・轉盤：值符星轉到地盤時干所在的宮（時干是甲就找旬首六儀），其他星照八宮的順時針次序跟著轉，
//   各自帶著原宮的地盤干成為天盤干；中宮的干跟著天禽（天芮）走。
// ・值使：從旬首那一宮數到這個時辰（陽遁數字往上、陰遁往下），落中五寄坤二；其他門跟著一起轉。
// ・八神：值符神在值符星那一宮，陽遁順時針、陰遁逆時針：值符、螣蛇、太陰、六合、白虎、玄武、九地、九天。
// ・夜子時跟八字的「子時換日」設定（預設 23 點起算隔天，和三個外部套件的預設一樣）。
// 純函式，可在 Node 測試；時間一律當台灣時間（UTC+8），和萬年曆的節氣時刻同一個基準。

import { Solar } from '../../vendor/lunar.js';
import { tw } from './zh.js';
import { MIN_YEAR, MAX_YEAR } from './date.js';
import { PALACE, STAR, DOOR, GOD, TONE_WORD } from './qimen-texts.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
/** 二十四節氣從冬至排起：前 12 個陽遁、後 12 個陰遁 */
export const TERMS = ['冬至', '小寒', '大寒', '立春', '雨水', '驚蟄', '春分', '清明', '穀雨', '立夏', '小滿', '芒種',
  '夏至', '小暑', '大暑', '立秋', '處暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪'];
// 每個節氣的上、中、下元局數（《煙波釣叟歌》的節氣歌訣，各家相同）
const JU = {
  冬至: [1, 7, 4], 小寒: [2, 8, 5], 大寒: [3, 9, 6], 立春: [8, 5, 2], 雨水: [9, 6, 3], 驚蟄: [1, 7, 4],
  春分: [3, 9, 6], 清明: [4, 1, 7], 穀雨: [5, 2, 8], 立夏: [4, 1, 7], 小滿: [5, 2, 8], 芒種: [6, 3, 9],
  夏至: [9, 3, 6], 小暑: [8, 2, 5], 大暑: [7, 1, 4], 立秋: [2, 5, 8], 處暑: [1, 4, 7], 白露: [9, 3, 6],
  秋分: [7, 1, 4], 寒露: [6, 9, 3], 霜降: [5, 8, 2], 立冬: [6, 9, 3], 小雪: [5, 8, 2], 大雪: [4, 7, 1],
};
const YUAN = ['上', '中', '下'];
// 三奇六儀在地盤上的次序；甲不上盤，六個旬首依序藏在戊己庚辛壬癸底下（甲子戊、甲戌己…甲寅癸）
const STEM_ORDER = '戊己庚辛壬癸丁丙乙';
const XUN_YI = '戊己庚辛壬癸';
/** 八宮順時針（上南下北的盤上）：坎→艮→震→巽→離→坤→兌→乾。轉盤的星、門、神都沿著這一圈走，不經過中宮 */
export const RING = [1, 8, 3, 4, 9, 2, 7, 6];
/** 九星、八門的原位（洛書數） */
export const STAR_HOME = { 1: '天蓬', 2: '天芮', 3: '天沖', 4: '天輔', 5: '天禽', 6: '天心', 7: '天柱', 8: '天任', 9: '天英' };
export const DOOR_HOME = { 1: '休門', 2: '死門', 3: '傷門', 4: '杜門', 6: '開門', 7: '驚門', 8: '生門', 9: '景門' };
export const GODS = ['值符', '螣蛇', '太陰', '六合', '白虎', '玄武', '九地', '九天'];
// 地支所在的宮（空亡、驛馬標在盤上用）
const ZHI_PALACE = { 子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4, 午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6 };
// 驛馬：申子辰馬在寅、寅午戌馬在申、巳酉丑馬在亥、亥卯未馬在巳
const HORSE = { 申: '寅', 子: '寅', 辰: '寅', 寅: '申', 午: '申', 戌: '申', 巳: '亥', 酉: '亥', 丑: '亥', 亥: '巳', 卯: '巳', 未: '巳' };
// 門最重要（人事看門），再加星、神：吉門 +2、景門 +1、杜門 −1、凶門 −2；吉星、吉神 +1，凶星、凶神 −1
const DOOR_SCORE = { 開門: 2, 休門: 2, 生門: 2, 景門: 1, 杜門: -1, 傷門: -2, 驚門: -2, 死門: -2 };
const LUCK_SCORE = { good: 1, bad: -1 };

/** 干支 → 六十甲子序號（甲子 0 … 癸亥 59） */
export function ganzhiIndex(gz) {
  const ok = typeof gz === 'string' && gz.length === 2;
  const g = ok ? GAN.indexOf(gz[0]) : -1;
  const z = ok ? ZHI.indexOf(gz[1]) : -1;
  // 陽干配陽支、陰干配陰支，「甲丑」這種不存在
  if (g < 0 || z < 0 || g % 2 !== z % 2) throw new Error(`不是干支：${gz}`);
  return (6 * g - 5 * z + 60) % 60;
}
const ganzhiOf = (i) => GAN[i % 10] + ZHI[i % 12];
/** 洛書數往前（陽遁）或往後（陰遁）走 n 步，1～9 循環（會經過中五宮） */
const step = (p, n, forward) => ((((p - 1 + (forward ? n : -n)) % 9) + 9) % 9) + 1;
/** 中五宮寄坤二 */
const lodge = (p) => (p === 5 ? 2 : p);
/** 萬年曆的時刻 → 'YYYY-MM-DD HH:mm'（台灣時間） */
const stamp = (s) => s.toYmdHms().slice(0, 16);

function checkTime({ y, m, d, h, mi = 0 }) {
  const ok = [y, m, d, h, mi].every(Number.isInteger) && y >= MIN_YEAR && y <= MAX_YEAR && m >= 1 && m <= 12 && d >= 1 && h >= 0 && h <= 23 && mi >= 0 && mi <= 59;
  const t = new Date(Date.UTC(y, m - 1, d, h, mi));
  if (!ok || t.getUTCDate() !== d) throw new Error(`時間不對：${y}-${m}-${d} ${h}:${mi}`);
  return t.getTime();
}

/**
 * 某個時刻的時家奇門盤（轉盤、拆補法）。
 * @param {{y:number,m:number,d:number,h:number,mi?:number}} when 台灣時間
 * @param {{sect?:1|2}} [opts] 子時換日：1＝23 點起算隔天（預設），2＝0 點換日
 */
export function qimenChart(when, { sect = 1 } = {}) {
  if (sect !== 1 && sect !== 2) throw new Error(`子時換日只有 1 或 2：${sect}`);
  const ms = checkTime(when);
  const { y, m, d, h, mi = 0 } = when;
  const lunar = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar();
  const ec = lunar.getEightChar();
  ec.setSect(sect);
  const pillars = { year: ec.getYear(), month: ec.getMonth(), day: ec.getDay(), hour: ec.getTime() };

  // 定局：交接那一刻換節氣（getPrevJieQi(false) 比到時分秒）；元看日柱的符頭
  const prev = lunar.getPrevJieQi(false);
  const term = tw(prev.getName());
  const termNo = TERMS.indexOf(term);
  const yang = termNo < 12;
  const dayNo = ganzhiIndex(pillars.day);
  const yuanNo = Math.floor(dayNo / 5) % 3;
  const ju = JU[term][yuanNo];

  const earth = {};
  for (let k = 0; k < 9; k += 1) earth[step(ju, k, yang)] = STEM_ORDER[k];
  const where = (stem) => Number(Object.keys(earth).find((p) => earth[p] === stem));

  // 旬首、值符、值使
  const hourNo = ganzhiIndex(pillars.hour);
  const xunNo = hourNo - (hourNo % 10);
  const xunYi = XUN_YI[xunNo / 10];
  const head = where(xunYi);
  const hourGan = pillars.hour[0];
  const lead = where(hourGan === '甲' ? xunYi : hourGan);
  const from = lodge(head);
  const to = lodge(lead);
  const starShift = (RING.indexOf(to) - RING.indexOf(from) + 8) % 8;
  const land = step(head, hourNo % 10, yang);
  const useAt = lodge(land);
  const doorShift = (RING.indexOf(useAt) - RING.indexOf(from) + 8) % 8;

  const kongZhi = [ZHI[(xunNo + 10) % 12], ZHI[(xunNo + 11) % 12]];
  const kong = new Set(kongZhi.map((z) => ZHI_PALACE[z]));
  const horseZhi = HORSE[pillars.hour[1]];

  const palaces = {};
  for (let p = 1; p <= 9; p += 1) palaces[p] = { p, ...PALACE[p], earth: earth[p], kong: kong.has(p), horse: ZHI_PALACE[horseZhi] === p };
  RING.forEach((home, i) => {
    const starAt = palaces[RING[(i + starShift) % 8]];
    starAt.star = STAR_HOME[home];
    starAt.sky = earth[home];
    // 天禽寄坤：跟著天芮轉，中宮的地盤干也一起上天盤
    if (home === 2) Object.assign(starAt, { star2: '天禽', sky2: earth[5] });
    palaces[RING[(i + doorShift) % 8]].door = DOOR_HOME[home];
    palaces[RING[(RING.indexOf(to) + (yang ? i : 8 - i)) % 8]].god = GODS[i];
  });
  palaces[to].zhifu = true;
  palaces[useAt].zhishi = true;

  const next = lunar.getNextJieQi(false);
  return {
    when: { y, m, d, h, mi },
    sect,
    pillars,
    term,
    termAt: stamp(prev.getSolar()),
    edge: termEdge(ms, h, prev, next),
    yang,
    ju,
    yuan: YUAN[yuanNo],
    futou: ganzhiOf(dayNo - (dayNo % 5)),
    xun: ganzhiOf(xunNo),
    xunYi,
    zhifu: { star: STAR_HOME[head], from: head, at: to },
    zhishi: { door: head === 5 ? '死門' : DOOR_HOME[head], from: head, at: useAt, land },
    kong: kongZhi,
    horse: horseZhi,
    fu: { star: starShift === 0, door: doorShift === 0 },
    fan: { star: starShift === 4, door: doorShift === 4 },
    palaces,
  };
}

/**
 * 節氣交接落在同一個時辰裡（兩小時，單數點起算）：同一個時辰的前後半段是不同的局，畫面要講清楚用的是哪一邊。
 * full 帶日期：子時跨過半夜，只有時分的話分不出交接是在今天還是昨天。
 */
function termEdge(ms, h, prev, next) {
  const start = Date.UTC(...ymdh(new Date(ms)), h % 2 === 1 ? h : h - 1);
  const inBlock = (s) => {
    const t = Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond());
    return t >= start && t < start + 2 * 3600e3;
  };
  const edge = (s, before, after) => ({ at: stamp(s).slice(11), full: stamp(s), before, after });
  if (inBlock(prev.getSolar())) return edge(prev.getSolar(), TERMS[(TERMS.indexOf(tw(prev.getName())) + 23) % 24], tw(prev.getName()));
  if (inBlock(next.getSolar())) return edge(next.getSolar(), tw(prev.getName()), tw(next.getName()));
  return null;
}
const ymdh = (t) => [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()];

/** 一宮順不順：門、星、神的傳統吉凶加起來（門最重要）；旬空、驛馬、天禽另外提醒 */
export function palaceReading(chart, p) {
  const c = chart.palaces[p];
  if (p === 5 || !c) throw new Error(`中宮沒有門、星、神，寄在坤宮：${p}`);
  const score = DOOR_SCORE[c.door] + LUCK_SCORE[STAR[c.star].luck] + LUCK_SCORE[GOD[c.god].luck];
  const tone = score >= 2 ? 'good' : score <= -2 ? 'bad' : 'mid';
  const notes = [];
  if (c.kong) notes.push('這一宮旬空：好的事容易落空、拖延，壞的事也減輕，等出了這一旬（約一天內）再看。');
  if (c.horse) notes.push('驛馬在這一宮：事情動得快，適合出門、跑業務、搬動東西。');
  return {
    p,
    gua: c.gua,
    dir: c.dir,
    kong: !!c.kong,
    score,
    tone,
    word: TONE_WORD[tone],
    lines: [`${c.door}：${DOOR[c.door].text}`, `${c.star}：${STAR[c.star].text}`, ...(c.star2 ? [`${c.star2}：${STAR[c.star2].text}`] : []), `${c.god}：${GOD[c.god].text}`],
    notes,
  };
}

/**
 * 年命落宮：出生年（八字年柱，立春換年）的天干在天盤哪一宮；甲年找旬首六儀（甲子年看戊、甲戌年看己…）
 * @param {string} yearGz 八字年柱，例如「丙寅」
 */
export function yearLife(chart, yearGz) {
  const no = ganzhiIndex(yearGz);
  const hidden = yearGz[0] === '甲';
  const stem = hidden ? XUN_YI[(no - (no % 10)) / 10] : yearGz[0];
  const p = RING.find((q) => chart.palaces[q].sky === stem || chart.palaces[q].sky2 === stem);
  return { gz: yearGz, stem, hidden, ...palaceReading(chart, p) };
}

/**
 * 這個時辰比較順的方向：順的宮由好到差（同分照八宮的順序），中宮不算。
 * 旬空的宮排到最後：分數只加門、星、神，沒算旬空（好的事容易落空），以前 2026 全年判成「順」的宮約兩成是旬空，
 * 預設打開的「最順方向」常是一個自己都寫著「好事容易落空」的宮。格局、十干克應、門迫、擊刑、入墓也沒算進去（說明裡寫明）
 */
export function goodDirections(chart) {
  return RING.map((p) => palaceReading(chart, p)).filter((r) => r.tone === 'good').sort((a, b) => (a.kong - b.kong) || (b.score - a.score));
}

/** 整張盤的提醒：伏吟（原地踏步）、反吟（反覆來回） */
export function chartNotes(chart) {
  const out = [];
  if (chart.fu.star) out.push('九星伏吟（星都在自己原本的宮）：事情容易原地踏步，適合守、整理、等待，不適合大動作。');
  if (chart.fan.star) out.push('九星反吟（星都跑到對面的宮）：事情容易反覆、來回奔波，做決定前多確認一次。');
  if (chart.fu.door) out.push('八門伏吟：門都在原位，事情推不太動，按部就班就好。');
  if (chart.fan.door) out.push('八門反吟：門都跑到對面，計畫容易變卦，保留一點彈性。');
  return out;
}
