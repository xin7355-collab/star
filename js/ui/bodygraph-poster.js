// 人類圖的圖卡：類型、人生角色、人體圖（左上設計、右上人格各 13 格，和一般人類圖的排法一樣）、老師的結論。
// 座標和畫面上那張圖是同一份（core/bodygraph.js），這裡只是改用 Canvas 畫。
// 勾了匿名就不附人體圖：26 格位置反推得出生日和時辰，只拿掉名字不算匿名；這時只剩類型、人生角色和老師的結論。

import { FONT, FOOTER, backdrop, wrapLines } from './poster.js';
import { BODYGRAPH as C, POSTER } from './palette.js';
import { CENTERS, HD_BODIES } from '../core/human-design.js';
import { GATE_AT, GATE_R, SHAPES, VIEW, WIRE_OF } from '../core/bodygraph.js';
import { CENTER_SAY, TYPES } from '../core/hd-texts.js';

const W = 1080;
const PAD = 120;
// 340 單位寬的圖放大到 884px：號碼 32px，1080 寬的圖在手機上滿版看約 12px
const K = 2.6;
const LEFT = (W - VIEW.w * K) / 2;
const LINE = 52;
const COL = 200;

export const ANON_LABEL = '匿名：不寫名字，也不附人體圖（看得出生日和時辰）';

/**
 * 圖卡的內容。
 * @param {{name:string, chart:object|null, fig:object, m:object, named:(t:string)=>string}} o
 *   chart：沒填出生時間是 null；fig：core/bodygraph.js 的 figureOf；m：老師卡；named：「你」換成名字
 */
export function bodygraphSpec({ name, chart, fig, m, named }) {
  const cells = chart && Object.fromEntries(['design', 'personality'].map((side) => [side, HD_BODIES.map((b) => {
    const { gate, line: n } = chart[side][b.key];
    return [b.name, `${gate}.${n}`];
  })]));
  return {
    title: `${name}的人類圖`,
    big: chart ? TYPES[chart.type].name : m.badge || '類型未定',
    bigLabel: chart ? `人生角色 ${chart.profile}` : '沒填出生時間',
    lines: [m.verdict, ...m.points.filter((x) => x.top).map((x) => `${x.claim}：${x.so}`)].map(named),
    fig,
    cells,
    legend: chart
      ? ['紅線：設計（出生前約三個月）　白線：人格（出生那一刻）', '金色：有定義的中心']
      : ['只畫一整天都啟動的閘門', '金色：有定義的中心　虛線框：看幾點出生'],
    // 匿名時整欄拿掉（core/privacy.js）
    private: ['fig', 'cells', 'legend'],
  };
}

const font = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };

const line = (ctx, points, top) => points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](LEFT + x * K, top + y * K));

function strokeOf(ctx, color, width, dash = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width * K;
  ctx.setLineDash(dash.map((n) => n * K));
  ctx.stroke();
}

/** 人體圖：先畫 64 段暗的線，再畫有啟動的，最上面是中心和號碼（和 css/bodygraph.css 的順序、粗細一樣） */
function drawFigure(ctx, fig, top) {
  ctx.lineJoin = 'round';
  // 半透明的線要一筆畫完：分開畫的話，兩段重疊的地方會疊成一個亮點
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  for (const w of Object.values(WIRE_OF)) line(ctx, w, top);
  strokeOf(ctx, C.track, 6);
  ctx.globalAlpha = 1;
  for (const { gate, side } of fig.gates) {
    ctx.beginPath();
    line(ctx, WIRE_OF[gate], top);
    strokeOf(ctx, side === 'p' ? C.person : side === 'day' ? C.day : C.design, 6);
    // 兩邊都啟動的：設計的紅線上再疊一條人格的虛線
    if (side === 'both') strokeOf(ctx, C.person, 6, [7, 7]);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { id } of CENTERS) {
    const state = fig.centers[id];
    ctx.beginPath();
    line(ctx, SHAPES[id].points, top);
    ctx.closePath();
    ctx.fillStyle = state === 'defined' ? C.gold : C.open;
    ctx.fill();
    strokeOf(ctx, state === 'defined' ? C.goldEdge : state === 'depends' ? C.gold : C.edge, 1.5, state === 'depends' ? [5, 4] : []);
    font(ctx, 34, 700);
    ctx.fillStyle = state === 'defined' ? C.ink : POSTER.muted;
    const [x, y] = SHAPES[id].label;
    ctx.fillText(CENTER_SAY[id].short, LEFT + x * K, top + (y - 4) * K);
  }
  for (const { gate, side } of fig.gates) {
    const [x, y] = GATE_AT[gate];
    ctx.beginPath();
    ctx.arc(LEFT + x * K, top + y * K, GATE_R * K, 0, Math.PI * 2);
    ctx.fillStyle = side === 'both' ? C.both : C.gate;
    ctx.fill();
    strokeOf(ctx, side === 'd' ? C.design : side === 'day' ? C.day : C.person, 1.6);
    font(ctx, 32, 700);
    ctx.fillStyle = POSTER.text;
    ctx.fillText(String(gate), LEFT + x * K, top + y * K + 1);
  }
  ctx.setLineDash([]);
}

/** 一邊 13 格：星名靠左、位置靠右 */
function drawCells(ctx, rows, { title, color, x, top }) {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  font(ctx, 36, 700);
  ctx.fillStyle = color;
  ctx.fillText(title, x, top);
  rows.forEach(([name, value], i) => {
    const y = top + 52 + i * 42;
    ctx.textAlign = 'left';
    font(ctx, 30, 400);
    ctx.fillStyle = POSTER.muted;
    ctx.fillText(name, x, y);
    ctx.textAlign = 'right';
    font(ctx, 30, 700);
    ctx.fillStyle = POSTER.text;
    ctx.fillText(value, x + COL, y);
  });
  ctx.textAlign = 'left';
}

function draw(spec) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  // 先量字要幾行，才知道圖要多高；之後改畫布大小會整張清掉，字級要重設
  font(ctx, 64, 700);
  const title = wrapLines(ctx, spec.title, W - PAD * 2);
  font(ctx, 36, 400);
  const lines = spec.lines.map((l) => wrapLines(ctx, l, W - PAD * 2));
  const bodyTop = 120 + title.length * 80 + 170;
  const legendTop = bodyTop + VIEW.h * K + 30;
  const textTop = spec.fig ? legendTop + spec.legend.length * 44 + 30 : bodyTop;
  canvas.width = W;
  canvas.height = textTop + lines.reduce((sum, l) => sum + l.length * LINE + 14, 0) + 40 + 30 + 120;
  backdrop(ctx, W, canvas.height);

  ctx.textBaseline = 'top';
  font(ctx, 64, 700);
  ctx.fillStyle = POSTER.text;
  title.forEach((l, i) => ctx.fillText(l, PAD, 120 + i * 80));
  const bigTop = 120 + title.length * 80 + 10;
  font(ctx, 110, 800);
  ctx.fillStyle = POSTER.accent;
  ctx.fillText(spec.big, PAD, bigTop);
  const after = PAD + ctx.measureText(spec.big).width + 30;
  font(ctx, 44, 600);
  ctx.fillStyle = POSTER.text;
  ctx.fillText(spec.bigLabel, after, bigTop + 58);

  if (spec.fig) {
    drawFigure(ctx, spec.fig, bodyTop);
    if (spec.cells) {
      drawCells(ctx, spec.cells.design, { title: '設計', color: C.design, x: PAD, top: bodyTop });
      drawCells(ctx, spec.cells.personality, { title: '人格', color: C.person, x: W - PAD - COL, top: bodyTop });
    }
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    font(ctx, 30, 400);
    ctx.fillStyle = POSTER.muted;
    spec.legend.forEach((l, i) => ctx.fillText(l, W / 2, legendTop + i * 44));
    ctx.textAlign = 'left';
  }
  font(ctx, 36, 400);
  ctx.fillStyle = POSTER.body;
  let y = textTop;
  for (const l of lines) {
    l.forEach((t, i) => ctx.fillText(t, PAD, y + i * LINE));
    y += l.length * LINE + 14;
  }
  font(ctx, 30, 400);
  ctx.fillStyle = POSTER.footer;
  ctx.fillText(FOOTER, PAD, canvas.height - 150);
  return canvas;
}

/** 給 sharePoster 的 render */
export const renderBodygraph = (spec) => [{ title: spec.title, canvas: draw(spec) }];
