// 太陽回歸盤（七大系統工作包 8）：太陽回到出生時同一個黃經度數的那一刻排的盤，看這個生日到下一個生日的一年。
// 為什麼要做：占星的「一年」原本只有行運（外行星對本命的角度）；回歸盤是占星界看一年最通行的另一半
// （規格第 8 節：占星流年＝行運＋回歸盤，換年用太陽實際回來的時刻，不用國曆 1/1）。規則與出處：docs/DECISIONS.md（2026-12-07）。
// ・宮位用整宮制、守護星用傳統七星，和本命盤（natal.js）一樣；地點可選出生地或現居地，占星界兩派都有。
// ・沒有出生時間：出生時太陽的度數只估得到那天中間（natalPoints），回歸時刻前後可能差半天，
//   上升一天會繞完 12 個星座，所以不排上升和宮位，只列行星的星座（差半天會換座的另外列兩個可能）。

import { positionsAt, anglesAt, searchSunLongitude, bodyLongitude, BODY_NAME } from './astro.js';
import { natalPoints } from './natal.js';
import { SIGNS, signOfLongitude } from './zodiac.js';
import { wallFields } from './tz.js';
import { PLACES } from './places.js';
import { addDays } from './date.js';
import { houseThemeOf } from './timing-life.js';
import {
  RISING_YEAR, SUN_HOUSE_YEAR, ANGULAR, ANGULAR_AREA, SR_NOTE, RISING_YEAR_LIFE, SUN_HOUSE_YEAR_LIFE, ANGULAR_AREA_LIFE, ANGULAR_LIFE,
} from './solar-return-texts.js';

const DAY = 86400000;
// 傳統守護星（牡羊到雙魚）：回歸上升的守護星是這張盤的命主星。不用現代守護星（天王、海王、冥王），
// 因為現代派各家對應不一，傳統七星的對應沒有爭議
export const RULERS = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
// 回歸盤的宮位 → 交叉分析的主題（照 timing.js HOUSE_THEME 的生活領域；11 宮的朋友、願望對不到主題，算整體）
export const HOUSE_TOPICS = {
  1: ['overall'], 2: ['money'], 3: ['study', 'travel'], 4: ['family'], 5: ['love'], 6: ['health', 'career'],
  7: ['love'], 8: ['money', 'change'], 9: ['travel', 'study'], 10: ['career'], 11: ['overall'], 12: ['health'],
};
const ANGLES = [1, 4, 7, 10];
// 角宮行星不列太陽和月亮：太陽一定在回歸盤裡（看它落的宮位），月亮另外講落在哪一宮
const ANGULAR_BODIES = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
const OUTER = ['Uranus', 'Neptune', 'Pluto'];

/**
 * 回歸盤的地點：選了現居地（places.js 的代號）就用那裡，不然用出生地；都沒有是 null。
 * 代號是從手機的偏好設定讀出來的，不認得的（改版拿掉、被改過）一律退回出生地；
 * 用 Object.hasOwn 查，'constructor' 這種字串才不會查到物件內建的東西
 */
export function srPlaceFor(input, placeId) {
  if (typeof placeId === 'string' && Object.hasOwn(PLACES, placeId)) {
    const p = PLACES[placeId];
    return { id: p.id, name: p.name, lat: p.lat, lon: p.lon, tz: p.tz };
  }
  return input.place ? { id: 'birth', name: input.place.name, lat: input.place.lat, lon: input.place.lon, tz: input.tz } : null;
}

const houseOf = (lon, first) => Math.floor(((((lon - first) % 360) + 360) % 360) / 30) + 1;
const localDate = (utcMs, tz) => {
  const f = wallFields(utcMs, tz);
  return { y: f.y, m: f.m, d: f.d };
};

/** 從生日前 3 天找 6 天：回歸日和生日最多差一兩天（閏年、時區），2/29 生日用 Date.UTC 自動進到 3/1 */
function searchReturn(lon, birth, year) {
  const t = searchSunLongitude(lon, Date.UTC(year, birth.m - 1, birth.d) - 3 * DAY, 6);
  // 只有本命資料前後矛盾（生日和太陽度數對不上）才會找不到；丟錯比回傳一個錯的時刻好
  if (t === null) throw new RangeError(`${year} 年找不到太陽回歸的時刻（生日和本命太陽的度數對不上）`);
  return t;
}

/** 某一年的太陽回歸時刻（UTC 毫秒）。沒有出生時間時用出生當天中間的太陽度數 */
export function returnMoment(natal, year) {
  return searchReturn(natalPoints(natal, ['Sun']).Sun.lon, natal.date, year);
}

/**
 * 選的這一天落在哪一個回歸年：這一天以前（含當天）最近的一次回歸開始，到下一次回歸的前一天。
 * 回歸那天就算新的一年（和瑪雅流年「生日換年」一樣）；起訖用 tz 的當地日期。
 * @returns {{year:number, utcMs:number, nextUtcMs:number, from:{y,m,d}, to:{y,m,d}}}
 */
export function returnYear(natal, date, tz) {
  const key = (d) => d.y * 10000 + d.m * 100 + d.d;
  // 從下一年往回找：1/1 前後出生的人，「某一年」的回歸可能落在前一年的 12/31，只從今年找會漏掉
  let year = date.y + 1;
  let utcMs = returnMoment(natal, year);
  let nextUtcMs = null;
  while (key(localDate(utcMs, tz)) > key(date)) {
    year -= 1;
    nextUtcMs = utcMs;
    utcMs = returnMoment(natal, year);
  }
  nextUtcMs ??= returnMoment(natal, year + 1);
  return { year, utcMs, nextUtcMs, from: localDate(utcMs, tz), to: addDays(localDate(nextUtcMs, tz), -1) };
}

/**
 * 沒有出生時間：回歸時刻可能落在出生當天最早到最晚的那兩個時刻之間。
 * 這段時間裡換座的行星（幾乎只有月亮）兩個星座都列，畫面才不會講死一個。
 */
function uncertainWindow(natal, year, positions) {
  const birth = natal.date;
  const from = searchReturn(bodyLongitude('Sun', natal.dayStartUtc), birth, year);
  const to = searchReturn(bodyLongitude('Sun', natal.dayEndUtc), birth, year);
  for (const body of Object.values(positions)) {
    const a = signOfLongitude(bodyLongitude(body.key, from));
    const b = signOfLongitude(bodyLongitude(body.key, to));
    if (a !== b) body.options = [a, b];
  }
  return { fromUtc: from, toUtc: to };
}

/**
 * 排某一年的太陽回歸盤。
 * @param natal buildNatal 的結果（ok）
 * @param {{year:number, tz:string, place?:{lat:number, lon:number, name?:string}|null, timeGuess?:boolean}} opt
 *   place 是回歸盤的地點（出生地或現居地）；tz 是畫面顯示時刻用的時區（地點的時區）
 */
export function buildSolarReturn(natal, { year, tz, place = null, timeGuess = false }) {
  const utcMs = returnMoment(natal, year);
  const nextUtcMs = returnMoment(natal, year + 1);
  const positions = positionsAt(utcMs);
  const timed = natal.mode === 'timed';
  const sr = {
    year, tz, utcMs, nextUtcMs,
    local: wallFields(utcMs, tz),
    from: localDate(utcMs, tz),
    to: addDays(localDate(nextUtcMs, tz), -1),
    place,
    positions,
    // full：完整；guessed-hour：出生時間是推測的；no-hour：沒有出生時間；no-place：有時間、沒有地點
    data: !timed ? 'no-hour' : !place ? 'no-place' : timeGuess ? 'guessed-hour' : 'full',
    window: null,
    angles: null,
    rising: null,
    houses: null,
    warnings: [],
  };
  if (!timed) sr.window = uncertainWindow(natal, year, positions);
  if (timed && place) {
    try {
      const angles = anglesAt(utcMs, place.lat, place.lon);
      const first = Math.floor(angles.ASC / 30) * 30;
      sr.angles = angles;
      sr.rising = signOfLongitude(angles.ASC);
      sr.houses = { system: '整宮制', firstSignLon: first };
      for (const body of Object.values(positions)) body.house = houseOf(body.lon, first);
    } catch (err) {
      // 地點在極圈內：上升點算不準（astro.js 會丟錯），照樣列行星的星座
      sr.warnings.push(err.message);
    }
  }
  // 本命盤有宮位才講得出「回歸上升落在本命第幾宮」
  if (sr.angles && natal.houses) sr.ascInNatal = houseOf(sr.angles.ASC, natal.houses.firstSignLon);
  return sr;
}

/** 年紀版的表裡有就用，沒有照大人版 */
const byLife = (table, life, key) => (table[life] && table[life][key]) || null;

/**
 * 回歸盤的重點（卡片和交叉分析共用）：回歸上升、太陽落的宮位、月亮落的宮位、角宮的行星、命主星、回歸上升落在本命哪一宮。
 * 沒有上升（沒有出生時間、沒有地點、極圈內）就只剩資料說明。
 * @param life 回歸那一年的年紀（age.js 的 lifeAt）：孩子、長輩換講法，挑哪幾點、好壞不變
 * @returns {{key:string, tone:'good'|'bad'|'info', title:string, text:string, house?:number, body?:string}[]}
 */
export function srPoints(sr, life = 'work') {
  if (!sr.houses) return [];
  const p = sr.positions;
  const theme = (n) => houseThemeOf(n, life);
  const out = [
    { key: 'rising', tone: 'info', title: `上升${SIGNS[sr.rising].name}`, text: byLife(RISING_YEAR_LIFE, life, sr.rising) || RISING_YEAR[sr.rising] },
    { key: 'sun', tone: 'info', house: p.Sun.house, title: `太陽在第 ${p.Sun.house} 宮`, text: byLife(SUN_HOUSE_YEAR_LIFE, life, p.Sun.house) || SUN_HOUSE_YEAR[p.Sun.house] },
    { key: 'moon', tone: 'info', house: p.Moon.house, title: `月亮在第 ${p.Moon.house} 宮`, text: `這一年心情最常繫在${theme(p.Moon.house)}這些事上，情緒的起落也多半從這裡來。` },
  ];
  for (const key of ANGULAR_BODIES) {
    const h = p[key].house;
    if (!ANGLES.includes(h)) continue;
    const area = byLife(ANGULAR_AREA_LIFE, life, h) || ANGULAR_AREA[h];
    out.push({ key: `angular-${key}`, body: key, tone: ANGULAR[key].tone, house: h, title: `${BODY_NAME[key]}在第 ${h} 宮（角宮）`, text: `這一年在${area}上${byLife(ANGULAR_LIFE, life, key) || ANGULAR[key].text}` });
  }
  const ruler = RULERS[sr.rising];
  const rh = p[ruler].house;
  out.push({ key: 'ruler', tone: 'info', house: rh, body: ruler, title: `命主星${BODY_NAME[ruler]}在第 ${rh} 宮`, text: `上升${SIGNS[sr.rising].short}的守護星是${BODY_NAME[ruler]}：這一年做事的力氣多半花在${theme(rh)}這些事上。` });
  if (sr.ascInNatal) out.push({ key: 'asc-natal', tone: 'info', house: sr.ascInNatal, title: `上升落在本命第 ${sr.ascInNatal} 宮`, text: `這一年的舞台在本命盤管${theme(sr.ascInNatal)}的地方，很多事會從這裡開始。` });
  return out;
}

// 回歸時刻和 Swiss Ephemeris（多數占星網站用的星曆）比：抽 200 個生日最多差 75 秒，上升最多差 0.44°
// （天文函式庫的太陽位置有 1～2 角秒的誤差，本命和回歸兩端方向相反時會疊起來）。離交界比這個近，別的網站可能排成隔壁星座
const CUSP_DEG = 0.5;

/** 回歸上升離星座交界不到 0.5° 時，回傳另一個可能的星座；不在交界（或沒有上升）是 null */
export function ascCusp(sr) {
  if (!sr.angles) return null;
  const deg = sr.angles.ASC - sr.rising * 30;
  if (deg < CUSP_DEG) return { other: (sr.rising + 11) % 12 };
  if (deg > 30 - CUSP_DEG) return { other: (sr.rising + 1) % 12 };
  return null;
}

/** 資料不夠或上升剛好在交界時的說明（沒有出生時間、沒有地點、地點在極圈內、時間是推測的、上升在交界）；都沒有就是空字串 */
export function srNote(sr) {
  if (sr.data === 'no-hour') return SR_NOTE.noHour;
  if (sr.data === 'no-place') return SR_NOTE.noPlace;
  if (!sr.houses) return SR_NOTE.polar;
  if (sr.data === 'guessed-hour') return SR_NOTE.guessed;
  const cusp = ascCusp(sr);
  return cusp ? SR_NOTE.cusp(SIGNS[sr.rising].name, SIGNS[cusp.other].name) : '';
}

/**
 * 交叉分析用的訊號：角宮的吉星（金星、木星）算順、凶星（火星、土星）算要小心，其他只提醒（不算票）。
 * 外行星在角宮另外算進「人生變動」。回歸上升、太陽的宮位是這一年的重心，只提醒、不分好壞。
 * @param life 同 srPoints：只換講法，主題和方向不變
 */
export function srSignals(sr, life = 'work') {
  const source = '太陽回歸盤';
  const signals = [];
  // 規則代號、流派（交叉分析的依據拆欄，V2 第 2 輪 L1）：回歸盤是整宮制，和本命盤的行運分開標
  const RULE_ID = { rising: 'sr.rising', sun: 'sr.sun-house' };
  const add = (topics, dir, pt) => {
    const ruleId = RULE_ID[pt.key] || 'sr.angular';
    for (const topic of topics) signals.push({ topic, dir, rule: `回歸盤${pt.title}`, ruleId, school: 'solar-return', source, text: `回歸盤${pt.title}：${pt.text}` });
  };
  for (const pt of srPoints(sr, life)) {
    if (pt.key === 'rising') add(['overall'], 'info', pt);
    if (pt.key === 'sun') add(HOUSE_TOPICS[pt.house], 'info', pt);
    if (pt.key.startsWith('angular-')) {
      add([...HOUSE_TOPICS[pt.house], ...(OUTER.includes(pt.body) ? ['change'] : [])], pt.tone, pt);
    }
  }
  return signals;
}
