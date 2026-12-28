// 人體圖的座標：九個中心的形狀、64 個閘門的位置、36 條通道怎麼走，和這張盤每一塊要畫成什麼樣子。
// 幾何是這個 App 自己排的，沒有描別人的圖；純資料、純函式，可在 Node 測試（tests/bodygraph.test.js），畫圖在 js/ui/bodygraph.js。
// 為什麼不照一般的畫法：桌機的圖把 64 個號碼全印上去，縮到手機 326px 寬，字只剩 6px。這裡只印有啟動的號碼，
// 號碼圈 22 單位（畫面上約 21px）放得下 12px 的字，相鄰兩個圈不重疊，每個中心在 390 寬都有 44px 以上可以點。

import { CENTERS, CHANNELS } from './human-design.js';

export const VIEW = { w: 340, h: 618 };
export const GATE_R = 11;

/** 中心：points 外框、label 短名寫在哪裡 */
export const SHAPES = {
  head: { points: [[170, 6], [222, 60], [118, 60]], label: [170, 40] },
  ajna: { points: [[118, 94], [222, 94], [170, 152]], label: [170, 128] },
  throat: { points: [[120, 184], [220, 184], [220, 266], [120, 266]], label: [170, 230] },
  g: { points: [[170, 300], [220, 350], [170, 400], [120, 350]], label: [170, 355] },
  heart: { points: [[260, 356], [290, 417], [230, 417]], label: [260, 406] },
  sacral: { points: [[126, 434], [214, 434], [214, 500], [126, 500]], label: [170, 472] },
  spleen: { points: [[4, 426], [92, 480], [4, 534]], label: [33, 485] },
  solar: { points: [[336, 426], [336, 534], [248, 480]], label: [307, 485] },
  root: { points: [[120, 534], [220, 534], [220, 606], [120, 606]], label: [170, 580] },
};

/** 每個閘門的位置，都在自己那個中心的邊上 */
export const GATE_AT = {
  64: [142, 60], 61: [170, 60], 63: [198, 60],
  47: [142, 94], 24: [170, 94], 4: [198, 94], 17: [142, 122], 43: [170, 152], 11: [198, 122],
  62: [142, 184], 23: [170, 184], 56: [198, 184], 16: [120, 208], 20: [120, 240], 35: [220, 203], 12: [220, 227], 45: [220, 251], 31: [142, 266], 8: [170, 266], 33: [198, 266],
  1: [170, 300], 7: [142, 328], 13: [198, 328], 10: [120, 350], 25: [220, 350], 15: [142, 372], 46: [198, 372], 2: [170, 400],
  21: [260, 356], 51: [247, 382], 26: [240, 417], 40: [280, 417],
  5: [142, 434], 14: [170, 434], 29: [198, 434], 34: [126, 454], 27: [126, 480], 59: [214, 480], 42: [142, 500], 3: [170, 500], 9: [198, 500],
  48: [14, 435], 57: [42, 451], 44: [70, 467], 50: [92, 480], 32: [70, 493], 28: [42, 509], 18: [14, 525],
  36: [326, 435], 22: [298, 451], 37: [270, 467], 6: [248, 480], 49: [270, 493], 55: [298, 509], 30: [326, 525],
  53: [142, 534], 60: [170, 534], 52: [198, 534], 54: [120, 555], 38: [120, 579], 58: [120, 603], 19: [220, 555], 39: [220, 579], 41: [220, 603],
};

// 要轉彎的通道，中間經過哪幾個點（從號碼小的那一頭走過去）
const BEND = { '16-48': [[14, 324]], '26-44': [[70, 417]], '12-22': [[298, 344]], '35-36': [[326, 332]] };
// 10、20、34、57 兩兩都是通道（六條）：各自接到同一個交會點，畫成一個岔路，不疊六條線
const HUB = [42, 382];
const HUB_VIA = { 10: [], 20: [[42, 344]], 34: [], 57: [] };
const inHub = (gate) => Object.hasOwn(HUB_VIA, gate);

const dist = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);
/** 折線走到全長一半的地方，再多走 0.4：兩半剛好碰在一起時，中間會留一條看得到的細縫 */
function firstHalf(points) {
  let left = points.slice(1).reduce((sum, p, i) => sum + dist(points[i], p), 0) / 2 + 0.4;
  const out = [points[0]];
  for (let i = 1; ; i += 1) {
    const step = dist(points[i - 1], points[i]);
    if (step >= left) {
      const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
      return [...out, [ax + ((bx - ax) * left) / step, ay + ((by - ay) * left) / step]];
    }
    out.push(points[i]);
    left -= step;
  }
}

/** 每個閘門管通道的哪一段線：一般是自己這頭到中點，10、20、34、57 是到交會點 */
export const WIRE_OF = Object.fromEntries(CHANNELS.flatMap(({ id, gates: [a, b] }) => {
  if (inHub(a) && inHub(b)) return [a, b].map((g) => [g, [GATE_AT[g], ...HUB_VIA[g], HUB]]);
  const path = [GATE_AT[a], ...(BEND[id] || []), GATE_AT[b]];
  return [[a, firstHalf(path)], [b, firstHalf([...path].reverse())]];
}));

/** 點 → SVG 的路徑 */
export const pathOf = (points, closed = false) => `M${points.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join('L')}${closed ? 'Z' : ''}`;

/** 中心在圖上佔的方框，百分比：上面疊一顆看不見的按鈕，圖縮放時跟著走 */
export function boxOf(id) {
  const xs = SHAPES[id].points.map(([x]) => x);
  const ys = SHAPES[id].points.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const pct = (v, all) => `${((v / all) * 100).toFixed(3)}%`;
  return { left: pct(x, VIEW.w), top: pct(y, VIEW.h), width: pct(Math.max(...xs) - x, VIEW.w), height: pct(Math.max(...ys) - y, VIEW.h) };
}

/**
 * 這張盤要怎麼畫。
 * @param {{chart?:object|null, day?:object|null}} o chart：排好的盤；day：沒填出生時間（hdAcrossDay），只畫一整天都有的
 * @returns {{centers:Record<string,string>, gates:Array<{gate:number, side:'p'|'d'|'both'|'day'}>}}
 *   side：人格、設計、兩邊都有；沒填時間時分不出是哪一邊（同一個閘門早上是人格、晚上換成設計），寫 day
 */
export function figureOf({ chart = null, day = null }) {
  const gates = chart
    ? [...chart.gates].map(([gate, { p, d }]) => ({ gate, side: p.length && d.length ? 'both' : p.length ? 'p' : 'd' }))
    : day.gates.map((gate) => ({ gate, side: 'day' }));
  const { centers } = chart || day;
  return { centers: Object.fromEntries(CENTERS.map(({ id }) => [id, centers[id]])), gates: gates.sort((a, b) => a.gate - b.gate) };
}
