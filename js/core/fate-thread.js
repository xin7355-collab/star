// 配對的兩張玄幻圖的幾何（純函式，Node 可測：tests/fate-thread.test.js）。畫面在 js/views/match.js。
// 兩人「紅線牽星」：兩顆命星各牽一條月老紅線到中間的同心結（分數環），分數越高線拉得越緊、越低垂得越鬆。
// 三到五人「星宿圖」：每個人是一顆星，排在一圈軌道上，兩兩連線，越合的線越粗。
// 兩張圖都用 viewBox 等比例縮放，卡片多寬都一樣的比例。

import { SIGNS } from './zodiac.js';

const round1 = (v) => Math.round(v * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * 兩人圖的座標（viewBox 單位）。名字是 HTML，在圖上方的一列、左右兩欄各寬 31%（星的 x 在 15.5%，和名字置中對齊）。
 * 名字不截短（最多 20 個字，放不下就換行）：名字列至少佔圖頂端 nameBand 那一帶，圖用負的上邊距疊回這一帶，
 * 名字短時就在星的正上方；名字換成好幾行時這一列長高、把圖往下推。所以在圖的座標裡，名字永遠在 y < nameBand。
 * 分數環是固定 92px 的 HTML（js/ui/motion.js ringTo），疊在 knot 上：
 * 卡片在 320 寬的手機上只有 254px，環的半徑換成圖上的單位是 54；390 寬是 43。h 要讓最窄時環也不超出圖的底邊。
 */
export const FATE = Object.freeze({
  w: 300,
  h: 156,
  nameBand: 41, // 最窄（254px）時是 34.7px：名字、星座兩行（約 34px）放得進去，名字短就不會把圖往下推
  knot: Object.freeze({ x: 150, y: 100 }),
  starX: 0.155,
  starY: 60,
  starR: 16, // 命星的光暈半徑（放射漸層，邊緣是透明的）；星芒本身 9
  halo: 60, // 同心結後面那圈金色光暈
  sag: Object.freeze({ min: 3, max: 30 }),
  ringPx: 92,
  minWidthPx: 254,
});

/** 分數越高紅線拉得越緊：100 分只垂 min（幾乎拉直），0 分垂到 max。超出 0–100、不是數字都夾回來 */
export function sagOf(score) {
  const v = clamp(Number(score) || 0, 0, 100);
  return round1(FATE.sag.min + (FATE.sag.max - FATE.sag.min) * (1 - v / 100));
}

/**
 * 從 a 牽到 b 的一條線：二次貝茲曲線，控制點在兩端中點正下方 2×sag——曲線在中點剛好垂 sag（像有重量的線自然垂下）。
 * @returns {{ d: string, at: (t:number) => {x:number,y:number} }} d 給 SVG path；at(t) 給測試量線經過哪裡
 */
export function threadPath(a, b, sag) {
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 2 * sag };
  const at = (t) => ({
    x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t ** 2 * b.y,
  });
  return { d: `M${round1(a.x)} ${round1(a.y)}Q${round1(c.x)} ${round1(c.y)} ${round1(b.x)} ${round1(b.y)}`, at };
}

/** 四角星芒（四段往中心凹的弧）：比圓點更像「星」，又不用表情符號（iPhone 會畫成彩色圖示） */
export function sparklePath(x, y, r) {
  const p = (dx, dy) => `${round1(x + dx)} ${round1(y + dy)}`;
  const c = p(0, 0);
  return `M${p(0, -r)}Q${c} ${p(r, 0)}Q${c} ${p(0, r)}Q${c} ${p(-r, 0)}Q${c} ${p(0, -r)}Z`;
}

// 背景的小星：避開上面兩角的名字、兩條紅線經過的地方和中間的同心結（tests/fate-thread.test.js 會檢查）
const DUST = Object.freeze([
  [112, 10, 1.4], [138, 22, 1], [166, 8, 1.6], [190, 24, 1.1], [151, 4, 0.9],
  [14, 104, 1.2], [26, 140, 1.5], [62, 150, 1], [238, 148, 1.2], [276, 138, 1.5], [288, 102, 1.1],
].map(([x, y, r]) => Object.freeze({ x, y, r })));

/** 兩人圖：命星、紅線（鬆緊看分數）、背景小星 */
export function fateLayout(score) {
  const { w, h, knot, starX, starY } = FATE;
  const stars = [{ x: round1(w * starX), y: starY }, { x: round1(w * (1 - starX)), y: starY }];
  const sag = sagOf(score);
  const threads = stars.map((s) => threadPath(s, knot, sag));
  return { w, h, knot, stars, sag, threads, dust: DUST, halo: FATE.halo, starR: FATE.starR };
}

/** 命星下面那一行：太陽星座（出生時間不確定、太陽剛好在交界時有兩個可能：「金牛或雙子」） */
export function signLabel(options) {
  const list = (Array.isArray(options) ? options : [options]).filter((i) => SIGNS[i]);
  if (!list.length) return '';
  return list.length === 1 ? SIGNS[list[0]].name : list.map((i) => SIGNS[i].short).join('或');
}

/** 字串大約多寬（px）：中日韓文字一個字一個字寬，其他（英文、數字）算 0.6 個字寬 */
export function textWidth(text, size) {
  let wide = 0;
  for (const ch of String(text)) wide += ch.codePointAt(0) >= 0x2e80 ? 1 : 0.6;
  return wide * size;
}

/** 名字放不下就截短、補「…」（SVG 的字沒有 text-overflow，要自己截） */
export function fitText(text, maxWidth, size) {
  const chars = [...String(text)];
  if (textWidth(text, size) <= maxWidth) return String(text);
  while (chars.length > 1 && textWidth(`${chars.join('')}…`, size) > maxWidth) chars.pop();
  return `${chars.join('')}…`;
}

/** 星宿圖的座標（viewBox 單位）。字 12（縮放後在 320 寬的手機上約 12px） */
export const SKY = Object.freeze({ w: 250, cx: 125, cy: 86, r: 58, dot: 6, font: 12, gap: 13, margin: 2 });

/**
 * 三到五人的星宿圖：每個人一顆星，從正上方開始順時針排在軌道上；名字放在星的外側（往圓外推），
 * 左右兩側的名字往外靠齊、上下的置中；放不下就截短。兩兩連線（順序和 scoreGroup 的 pairs 一樣：i < j），
 * 線的兩頭縮進星點外一點，不壓在星上；越合的線越粗。
 * @param {string[]} names
 * @param {number[]} scores 每一對的分數，順序：(0,1)、(0,2)…(1,2)…
 */
export function constellation(names, scores) {
  const n = names.length;
  const { w, cx, cy, r, dot, font, gap, margin } = SKY;
  const stars = names.map((name, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const x = round1(cx + r * dx);
    const y = round1(cy + r * dy);
    const side = Math.abs(dx) > 0.35;
    const anchor = side ? (dx > 0 ? 'start' : 'end') : 'middle';
    const lx = side ? round1(x + dx * gap) : x;
    // 字的基線：側邊的字垂直置中在星旁邊（12px 字的中線約在基線上 4），上下的字離星點留 7
    const ly = side ? round1(y + dy * gap + 4) : round1(dy < 0 ? y - gap : y + gap + 9);
    const room = anchor === 'start' ? w - margin - lx : anchor === 'end' ? lx - margin : 2 * Math.min(lx - margin, w - margin - lx);
    return { x, y, name, label: { x: lx, y: ly, anchor, text: fitText(name, room, font) } };
  });
  const edges = [];
  let k = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const a = stars[i];
      const b = stars[j];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      const inset = dot + 3;
      const score = clamp(Number(scores[k]) || 0, 0, 100);
      edges.push({
        i, j, score,
        x1: round1(a.x + ux * inset), y1: round1(a.y + uy * inset),
        x2: round1(b.x - ux * inset), y2: round1(b.y - uy * inset),
        width: round1(1.2 + (score / 100) * 2.8),
      });
      k += 1;
    }
  }
  // 高度：軌道圈和最低的那個名字（字的底大約在基線下 3）都要在圖裡，再留一點邊（不然軌道的虛線會畫到下面的清單上）
  const h = Math.ceil(Math.max(cy + r, ...stars.map((s) => Math.max(s.y + dot, s.label.y + 3))) + 4);
  return { w, h, cx, cy, r, dot, font, stars, edges };
}
