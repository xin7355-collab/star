// 人類圖排盤（2026-12-28）：兩個時刻各 13 個位置 → 閘門與爻 → 通道、中心、類型、做決定的方式、人生角色。
// 只管排得準不準；怎麼講給人聽在 hd-master.js。全部在手機上算，生日不離開手機。
//
// 排盤規則（和 natalengine、bodygraph-api、hdkit 三個 MIT 專案的表逐格核對過，見 docs/DECISIONS.md）
//   人格＝出生那一刻；設計＝太陽黃經往回剛好 88 度的那一刻。是度數不是天數：太陽一天走 0.95～1.02 度，
//   直接減 88 天，月亮平均差 25 度，設計那 13 格平均錯 6 格。
//   輪盤從水瓶座 2 度（黃經 302 度）的 41 號開始，每個閘門 5.625 度、每爻 0.9375 度。
//   月交點用「真交點」（月亮當下的軌道面），不是平均交點：兩者最多差將近 2 度，用錯的話八成的盤這一格會不同。
//   地球在太陽正對面、南交點在北交點正對面。
//   類型看「已定義的通道連成的圖」有沒有把馬達接到喉嚨，不能只列幾條固定的通道：
//   26–44、10–57、7–31 這種繞兩三個中心才接上的，用清單查會漏，把顯示者排成投射者。
//
// 準度：手機的星曆加上 ephem-fix.js 的修正表，和 NASA JPL DE440 比 36,000 個隨機時刻（1900～2050）：99.6% 每一格都一樣，
// 其餘 148 張不一樣的格子全部壓在兩爻的交界上、都有標出來（edge）。做法寫在 docs/DECISIONS.md，
// tests/human-design.test.js 每次都會拿 220 張重比。

import * as Astronomy from '../../vendor/astronomy.min.js';
import { EPHEM_FIX } from './ephem-fix.js';
import { memo } from './memo.js';

const DAY_MS = 86400000;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const ARCSEC = Math.PI / 180 / 3600;
const norm360 = (x) => ((x % 360) + 360) % 360;
/** 兩個角度差多少（-180～180） */
const gap = (a, b) => norm360(a - b + 180) - 180;

/** 13 個位置，照人類圖慣用的順序 */
export const HD_BODIES = [
  { key: 'Sun', name: '太陽' }, { key: 'Earth', name: '地球' }, { key: 'NorthNode', name: '北交點' }, { key: 'SouthNode', name: '南交點' },
  { key: 'Moon', name: '月亮' }, { key: 'Mercury', name: '水星' }, { key: 'Venus', name: '金星' }, { key: 'Mars', name: '火星' },
  { key: 'Jupiter', name: '木星' }, { key: 'Saturn', name: '土星' }, { key: 'Uranus', name: '天王星' }, { key: 'Neptune', name: '海王星' }, { key: 'Pluto', name: '冥王星' },
];

/** 輪盤上的閘門，從黃經 302 度起每 5.625 度一個 */
export const WHEEL = [
  41, 19, 13, 49, 30, 55, 37, 63, 22, 36, 25, 17, 21, 51, 42, 3, 27, 24, 2, 23, 8, 20, 16, 35, 45, 12, 15, 52, 39, 53, 62, 56,
  31, 33, 7, 4, 29, 59, 40, 64, 47, 6, 46, 18, 48, 57, 32, 50, 28, 44, 1, 43, 14, 34, 9, 5, 26, 11, 10, 58, 38, 54, 61, 60,
];
const WHEEL_START = 302;

/** 九大中心，各有哪些閘門。motor：馬達（薦骨、意志力、情緒、根部） */
export const CENTERS = [
  { id: 'head', name: '頭腦', gates: [64, 61, 63] },
  { id: 'ajna', name: '邏輯', gates: [47, 24, 4, 17, 43, 11] },
  { id: 'throat', name: '喉嚨', gates: [62, 23, 56, 16, 20, 31, 8, 33, 35, 12, 45] },
  { id: 'g', name: '愛與方向', gates: [1, 13, 25, 46, 2, 15, 10, 7] },
  { id: 'heart', name: '意志力', gates: [21, 40, 26, 51], motor: true },
  { id: 'solar', name: '情緒', gates: [6, 37, 22, 36, 30, 55, 49], motor: true },
  { id: 'sacral', name: '薦骨', gates: [5, 14, 29, 59, 9, 3, 42, 27, 34], motor: true },
  { id: 'spleen', name: '直覺', gates: [48, 57, 44, 50, 32, 28, 18] },
  { id: 'root', name: '根部', gates: [53, 60, 52, 19, 39, 41, 58, 38, 54], motor: true },
];
const CENTER_OF = new Map(CENTERS.flatMap((c) => c.gates.map((g) => [g, c.id])));
const MOTORS = CENTERS.filter((c) => c.motor).map((c) => c.id);
export const centerOf = (gate) => CENTER_OF.get(gate);

/** 36 條通道 */
export const CHANNELS = [
  [1, 8], [2, 14], [3, 60], [4, 63], [5, 15], [6, 59], [7, 31], [9, 52], [10, 20], [10, 34], [10, 57], [11, 56],
  [12, 22], [13, 33], [16, 48], [17, 62], [18, 58], [19, 49], [20, 34], [20, 57], [21, 45], [23, 43], [24, 61], [25, 51],
  [26, 44], [27, 50], [28, 38], [29, 46], [30, 41], [32, 54], [34, 57], [35, 36], [37, 40], [39, 55], [42, 53], [47, 64],
].map(([a, b]) => ({ id: `${a}-${b}`, gates: [a, b], centers: [CENTER_OF.get(a), CENTER_OF.get(b)] }));

const TONES = 13824; // 64 閘門 × 6 爻 × 6 色 × 6 調
const TONE_DEG = 360 / TONES;
const LINE_DEG = 0.9375;

/** 黃經 → 閘門、爻、色、調。離交界不到百萬分之四角秒的算在交界上，免得減法的浮點誤差把整格往前推 */
export function activation(lon) {
  const cell = Math.floor((norm360(lon - WHEEL_START) + 1e-9) / TONE_DEG) % TONES;
  return { gate: WHEEL[Math.floor(cell / 216)], line: (Math.floor(cell / 36) % 6) + 1, color: (Math.floor(cell / 6) % 6) + 1, tone: (cell % 6) + 1 };
}

// 民用時間和力學時的差：1972 年起是公告的閏秒（整數）加 32.184 秒。星曆函式庫 2005 年以後用的是預測值，
// 2026 年已經多了 6 秒、2050 年會多 24 秒，月亮會跟著偏 13 角秒，所以自己帶。最後一次閏秒是 2017 年。
const LEAP_JAN = [1973, 1974, 1975, 1976, 1977, 1978, 1979, 1980, 1988, 1990, 1991, 1996, 1999, 2006, 2009, 2017];
const LEAP_JUL = [1972, 1981, 1982, 1983, 1985, 1992, 1993, 1994, 1997, 2012, 2015];
const LEAPS = [...LEAP_JAN.map((y) => Date.UTC(y, 0, 1)), ...LEAP_JUL.map((y) => Date.UTC(y, 6, 1))].sort((a, b) => a - b);

/** 一個時刻的星曆時間物件；1972 年以前用函式庫自己的推算 */
export function timeOf(utcMs) {
  if (utcMs < Date.UTC(1972, 0, 1)) return Astronomy.MakeTime(new Date(utcMs));
  const leaps = 10 + LEAPS.filter((t) => t <= utcMs).length;
  return Astronomy.AstroTime.FromTerrestrialTime((utcMs - J2000_MS + (leaps + 32.184) * 1000) / DAY_MS);
}

/** 某一顆在某一刻要補多少（角秒）。慢的部分四點三次內插，和 scripts/gen-ephem-fix.py 的 basis 同一條公式；表以外的年份不補 */
function fixOf(key, time) {
  const [jd0, step, tab, waves] = EPHEM_FIX[key];
  const u = (time.tt + 2451545 - jd0) / step;
  const i = Math.floor(u);
  if (i < 1 || i + 2 >= tab.length) return 0;
  const f = u - i;
  const [a, b, c, d] = tab.slice(i - 1, i + 3);
  let fix = (b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))) / 10;
  for (let k = 0; k < waves.length; k += 3) {
    const turn = 2 * Math.PI * waves[k] * time.tt;
    fix += waves[k + 1] * Math.cos(turn) + waves[k + 2] * Math.sin(turn);
  }
  return fix;
}

const EPS = (23.43929111 * Math.PI) / 180;
const POLE = { y: -Math.sin(EPS), z: Math.cos(EPS) }; // J2000 黃道的北極（x 是 0）

/** 把日心位置繞黃道的極轉一點點（修正表的角度），回傳轉完差多少 */
function nudge(key, time) {
  const h = Astronomy.HelioVector(Astronomy.Body[key], time);
  const a = fixOf(key, time) * ARCSEC;
  return { x: a * (POLE.y * h.z - POLE.z * h.y), y: a * POLE.z * h.x, z: -a * POLE.y * h.x };
}

/** 行星的視黃經。地心方向＝行星減地球，兩邊的日心位置各補各的 */
function planetLon(key, time, earth = nudge('Earth', time)) {
  const v = Astronomy.GeoVector(Astronomy.Body[key], time, true);
  const own = EPHEM_FIX[key] ? nudge(key, time) : { x: 0, y: 0, z: 0 };
  const at = new Astronomy.Vector(v.x + own.x - earth.x, v.y + own.y - earth.y, v.z + own.z - earth.z, time);
  return norm360(Astronomy.Ecliptic(at).elon);
}

/** 月亮繞的是地球，和地球在哪裡無關，不用補地球那一份；星曆本身差 1 角秒，不補 */
const moonLon = (time) => norm360(Astronomy.Ecliptic(Astronomy.GeoVector(Astronomy.Body.Moon, time, true)).elon);

/** 真交點：月亮這一刻的位置和速度張成的軌道面，由南往北穿過黃道的那一點 */
function nodeLon(time) {
  const s = Astronomy.GeoMoonState(time);
  const rot = Astronomy.Rotation_EQJ_ECT(time);
  const r = Astronomy.RotateVector(rot, new Astronomy.Vector(s.x, s.y, s.z, time));
  const v = Astronomy.RotateVector(rot, new Astronomy.Vector(s.vx, s.vy, s.vz, time));
  return norm360((Math.atan2(r.y * v.z - r.z * v.y, r.x * v.z - r.z * v.x) * 180) / Math.PI + fixOf('NorthNode', time) / 3600);
}

const sunLon = (utcMs) => planetLon('Sun', timeOf(utcMs));

/** 某一刻 13 個位置的黃經 */
export function hdLongitudes(utcMs) {
  const time = timeOf(utcMs);
  const earth = nudge('Earth', time);
  const out = {};
  for (const { key } of HD_BODIES) {
    if (key === 'Earth') out.Earth = norm360(out.Sun + 180);
    else if (key === 'SouthNode') out.SouthNode = norm360(out.NorthNode + 180);
    else if (key === 'NorthNode') out.NorthNode = nodeLon(time);
    else out[key] = key === 'Moon' ? moonLon(time) : planetLon(key, time, earth);
  }
  return out;
}

/** 設計時刻：往回找太陽黃經剛好少 88 度的那一刻（割線＋二分，差到一億分之一度才停） */
export function designMoment(utcMs) {
  const target = norm360(sunLon(utcMs) - 88);
  // 太陽一天走 0.953～1.020 度，答案一定在 86～94 天前
  let lo = utcMs - 94 * DAY_MS;
  let hi = utcMs - 86 * DAY_MS;
  let t = utcMs - 89.3 * DAY_MS;
  for (let i = 0; i < 40; i += 1) {
    const e = gap(sunLon(t), target);
    if (Math.abs(e) < 1e-8) break;
    if (e > 0) hi = t; else lo = t;
    const next = t - (e / 0.9856) * DAY_MS;
    t = next > lo && next < hi ? next : (lo + hi) / 2;
  }
  return t;
}

// 修正以後和 DE440 平均差不到 2 角秒；這裡是每一顆在 36,000 個隨機時刻量到的最大值再放寬一點。
// 離爻的交界比這個近的格子要標出來：換一套星曆可能就是隔壁那一格。
// 沒算進來的只有一種：星剛好躲在太陽正後方（不到 0.1 度），DE440 那邊多算了光線被太陽彎折，木星、天王星各碰到一次
// （差 6.9、4.8 角秒）。72,000 次才一次，為它放寬只會多標沒事的格子。
const SLACK = { Sun: 1.5, Earth: 1.5, NorthNode: 7, SouthNode: 7, Moon: 15, Mercury: 8, Venus: 10, Mars: 9, Jupiter: 4, Saturn: 4, Uranus: 4, Neptune: 4, Pluto: 4 };

/** 一個時刻 13 格的閘門與爻；edge：壓在交界上的話，另一邊是哪一格 */
function readings(utcMs) {
  const lons = hdLongitudes(utcMs);
  return Object.fromEntries(HD_BODIES.map(({ key }) => {
    const lon = lons[key];
    const at = activation(lon);
    const into = norm360(lon - WHEEL_START) % LINE_DEG;
    const slack = SLACK[key] / 3600;
    const side = into < slack ? -1 : LINE_DEG - into < slack ? 1 : 0;
    const other = side ? activation(lon + side * 2 * slack) : null;
    return [key, { ...at, lon, edge: other && { gate: other.gate, line: other.line } }];
  }));
}

/** 已定義的中心連成幾塊：中心 → 第幾塊 */
function blocksOf(channels) {
  const group = new Map();
  let n = 0;
  for (const { id } of CENTERS) {
    if (group.has(id) || !channels.some((c) => c.centers.includes(id))) continue;
    n += 1;
    const queue = [id];
    while (queue.length) {
      const at = queue.pop();
      if (group.has(at)) continue;
      group.set(at, n);
      for (const c of channels) if (c.centers.includes(at)) queue.push(...c.centers.filter((x) => x !== at));
    }
  }
  return group;
}

function typeOf(group) {
  if (!group.size) return 'reflector';
  const driven = group.has('throat') && MOTORS.some((m) => group.get(m) === group.get('throat'));
  if (group.has('sacral')) return driven ? 'mg' : 'generator';
  return driven ? 'manifestor' : 'projector';
}

/** 做決定的方式：照情緒、薦骨、直覺、意志力、愛與方向的順序，第一個有定義的說了算 */
function authorityOf(group) {
  // 輪到愛與方向時，它一定是接到喉嚨的（它其他的通道都接到前面四個），不用再檢查；剩下只有頭腦、邏輯、喉嚨有定義，或全部沒有
  const first = ['solar', 'sacral', 'spleen', 'heart', 'g'].find((c) => group.has(c));
  return first || (group.size ? 'mental' : 'lunar');
}

/** 從 26 格推出其餘的：通道、中心、類型、做決定的方式、人生角色 */
export function structureOf(personality, design) {
  const gates = new Map();
  for (const [side, set] of [['p', personality], ['d', design]]) {
    for (const { key } of HD_BODIES) {
      const { gate } = set[key];
      if (!gates.has(gate)) gates.set(gate, { p: [], d: [] });
      gates.get(gate)[side].push(key);
    }
  }
  const channels = CHANNELS.filter((c) => c.gates.every((g) => gates.has(g)));
  const group = blocksOf(channels);
  const centers = Object.fromEntries(CENTERS.map((c) => [c.id, group.has(c.id) ? 'defined' : c.gates.some((g) => gates.has(g)) ? 'undefined' : 'open']));
  return {
    gates,
    channels,
    centers,
    blocks: new Set(group.values()).size,
    type: typeOf(group),
    authority: authorityOf(group),
    profile: `${personality.Sun.line}/${design.Sun.line}`,
    cross: [personality.Sun.gate, personality.Earth.gate, design.Sun.gate, design.Earth.gate],
    // 四個箭頭：調 1～3 朝左、4～6 朝右。消化看設計太陽、環境看設計月交點、動機看人格太陽、觀點看人格月交點
    arrows: {
      digest: arrowOf(design.Sun), place: arrowOf(design.NorthNode), motive: arrowOf(personality.Sun), view: arrowOf(personality.NorthNode),
    },
  };
}

function arrowOf({ lon, color, tone }) {
  const into = norm360(lon - WHEEL_START) % (TONE_DEG * 3); // 朝向每三個調換一次邊
  const near = Math.min(into, TONE_DEG * 3 - into) * 3600;
  return { side: tone <= 3 ? 'left' : 'right', color, tone, near };
}

const CHARTS = memo(400);

/** 一張人類圖。utcMs 是出生那一刻（時區已換算好，見 natal.js） */
export function humanDesign(utcMs) {
  return CHARTS.get(String(utcMs), () => {
    const designMs = designMoment(utcMs);
    const personality = readings(utcMs);
    const design = readings(designMs);
    return { utcMs, designMs, personality, design, ...structureOf(personality, design) };
  });
}

/** 比對用的重點：這些變了，講給人聽的話就會變 */
const FACTS = {
  type: (c) => c.type,
  authority: (c) => c.authority,
  profile: (c) => c.profile,
  blocks: (c) => c.blocks,
  channels: (c) => c.channels.map((x) => x.id).join(' '),
  centers: (c) => CENTERS.map((x) => c.centers[x.id]).join(' '),
};
export const FACT_KEYS = Object.keys(FACTS);

/**
 * 出生時間前後差幾分鐘，哪些結論會變。出生證明的時間常是約略記的，差幾分鐘就換掉的要講出來。
 * @returns {{minutes:number, changes:Array<{fact:string, minutes:number, chart:object}>, cells:Array<{side:'personality'|'design', key:string, minutes:number, to:string}>}}
 *   minutes 負的是早、正的是晚；每一項只列最近的那一次
 */
export function hdNearby(utcMs, minutes = 15) {
  const base = humanDesign(utcMs);
  const changes = [];
  const cells = [];
  const step = Math.max(1, Math.round(minutes / 15));
  for (const dir of [-1, 1]) {
    const seen = new Set();
    for (let k = step; k <= minutes; k += step) {
      const chart = humanDesign(utcMs + dir * k * 60000);
      for (const fact of FACT_KEYS) {
        const read = FACTS[fact];
        if (seen.has(fact) || read(chart) === read(base)) continue;
        seen.add(fact);
        changes.push({ fact, minutes: dir * k, chart });
      }
      for (const side of ['personality', 'design']) {
        for (const { key } of HD_BODIES) {
          const a = base[side][key];
          const b = chart[side][key];
          if (seen.has(side + key) || (a.gate === b.gate && a.line === b.line)) continue;
          seen.add(side + key);
          cells.push({ side, key, minutes: dir * k, to: `${b.gate}.${b.line}` });
        }
      }
    }
  }
  changes.sort((a, b) => Math.abs(a.minutes) - Math.abs(b.minutes));
  cells.sort((a, b) => Math.abs(a.minutes) - Math.abs(b.minutes));
  return { minutes, changes, cells };
}

/** 一天裡某個結論從幾點起換成哪一種：先看每 15 分鐘那一張，換掉的地方再對半找到一分鐘內 */
function turnsOf(read, charts) {
  const out = [];
  charts.forEach((c, i) => {
    const value = read(c);
    const last = out.at(-1);
    if (last && last.value === value) return;
    let from = c.utcMs;
    if (last) {
      let before = charts[i - 1].utcMs;
      while (from - before > 60000) {
        const mid = Math.round((from + before) / 2);
        if (read(humanDesign(mid)) === last.value) before = mid; else from = mid;
      }
    }
    out.push({ value, from });
  });
  const end = charts.at(-1).utcMs;
  return out.map((t, i) => ({ ...t, to: i + 1 < out.length ? out[i + 1].from : end }));
}

/**
 * 不知道出生時間：把出生那天切成每 15 分鐘一張，看哪些結論一整天都一樣、哪些要看幾點出生。
 * 太陽一天走過的角度比一爻還寬，人生角色一天至少換兩次；類型和做決定的方式約一半的日子整天不變。
 * @returns {{chart:object, turns:{decide:Array<{value:string, from:number, to:number, chart:object}>, profile:Array}, blocks:number|null, channels:object[], centers:Record<string,string>, gates:number[]}}
 *   chart：中間那一張（只拿來讀一整天都一樣的東西）；turns：從幾點到幾點是哪一種；blocks：一整天都一樣才給；
 *   channels、gates：一整天都有的；centers：會變的寫 depends
 */
export function hdAcrossDay(startMs, endMs) {
  const n = Math.max(2, Math.round((endMs - startMs) / 900000));
  const charts = Array.from({ length: n + 1 }, (_, i) => humanDesign(Math.round(startMs + ((endMs - startMs) * i) / n)));
  const every = (test) => charts.every(test);
  const turns = (read) => turnsOf(read, charts).map((t) => ({ ...t, chart: humanDesign(t.from) }));
  const [first] = charts;
  return {
    chart: charts[Math.floor(n / 2)],
    turns: { decide: turns((c) => `${c.type}/${c.authority}`), profile: turns(FACTS.profile) },
    blocks: every((c) => c.blocks === first.blocks) ? first.blocks : null,
    channels: CHANNELS.filter((ch) => every((c) => c.channels.includes(ch))),
    centers: Object.fromEntries(CENTERS.map(({ id }) => [id, every((c) => c.centers[id] === first.centers[id]) ? first.centers[id] : 'depends'])),
    gates: [...first.gates.keys()].filter((g) => every((c) => c.gates.has(g))),
  };
}
