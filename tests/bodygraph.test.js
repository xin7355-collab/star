// 人體圖：座標對不對（js/core/bodygraph.js）、圖卡畫得對不對（js/ui/bodygraph-poster.js）。離線可跑，圖卡用假的畫布。
// 為什麼要量：閘門放錯中心、線接到別條通道，排盤再準，看圖的人還是會看錯；圖存進相簿就改不了。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTERS, CHANNELS, HD_BODIES, WHEEL, centerOf, hdAcrossDay, humanDesign } from '../js/core/human-design.js';
import { GATE_AT, GATE_R, SHAPES, VIEW, WIRE_OF, boxOf, figureOf, pathOf } from '../js/core/bodygraph.js';
import { hdMaster } from '../js/core/hd-master.js';
import { TYPES } from '../js/core/hd-texts.js';
import { anonymizeSpec } from '../js/core/privacy.js';
import { youTo } from '../js/core/you-name.js';
import { BODYGRAPH } from '../js/ui/palette.js';
import { fakeCanvas, overlap } from './helpers/canvas.js';

globalThis.document = { createElement: fakeCanvas };
const { bodygraphSpec, renderBodygraph } = await import('../js/ui/bodygraph-poster.js');

const dist = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);
const lengthOf = (points) => points.slice(1).reduce((sum, p, i) => sum + dist(points[i], p), 0);
/** 點到線段的距離 */
const toEdge = ([px, py], [ax, ay], [bx, by]) => {
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return dist([px, py], [ax + t * (bx - ax), ay + t * (by - ay)]);
};
const inside = ([x, y], poly) => poly.reduce((odd, [ax, ay], i) => {
  const [bx, by] = poly[(i + 1) % poly.length];
  return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
}, false);
const last = (list) => list[list.length - 1];
const HUB = [10, 20, 34, 57];

test('64 個閘門都在自己那個中心的邊上，號碼圈互不相疊、不出界', () => {
  assert.deepEqual(Object.keys(GATE_AT).map(Number).sort((a, b) => a - b), [...WHEEL].sort((a, b) => a - b));
  for (const gate of WHEEL) {
    const { points } = SHAPES[centerOf(gate)];
    const off = Math.min(...points.map((p, i) => toEdge(GATE_AT[gate], p, points[(i + 1) % points.length])));
    assert.ok(off <= 3, `${gate} 號離${centerOf(gate)}的邊 ${off.toFixed(1)}`);
    const [x, y] = GATE_AT[gate];
    assert.ok(x >= GATE_R && x <= VIEW.w - GATE_R && y >= GATE_R && y <= VIEW.h - GATE_R, `${gate} 號的圈超出圖外`);
    for (const other of WHEEL) if (other > gate) assert.ok(dist(GATE_AT[gate], GATE_AT[other]) >= GATE_R * 2 + 1.6, `${gate} 和 ${other} 的圈疊在一起`);
  }
});

test('36 條通道：兩個閘門各走一半、在中間接上；10、20、34、57 接到同一個交會點', () => {
  assert.equal(Object.keys(WIRE_OF).length, 64);
  const hub = last(WIRE_OF[10]);
  for (const { id, gates: [a, b] } of CHANNELS) {
    for (const g of [a, b]) assert.deepEqual(WIRE_OF[g][0], GATE_AT[g], `${id}：${g} 號的線要從自己那一圈開始`);
    if (HUB.includes(a) && HUB.includes(b)) {
      for (const g of [a, b]) assert.deepEqual(last(WIRE_OF[g]), hub, id);
      continue;
    }
    // 重疊不到 1 個單位：兩半剛好碰在一起會留一條看得到的細縫，疊太多就會蓋到對面那一半的顏色
    const gap = dist(last(WIRE_OF[a]), last(WIRE_OF[b]));
    assert.ok(gap > 0.1 && gap <= 1, `${id}：兩半差 ${gap.toFixed(2)}`);
    assert.ok(Math.abs(lengthOf(WIRE_OF[a]) - lengthOf(WIRE_OF[b])) < 0.01, `${id}：兩半不一樣長`);
  }
  // 線不能從別的中心底下穿過去：被蓋住的一段看起來就像接到那個中心
  for (const gate of WHEEL) {
    const points = WIRE_OF[gate];
    const own = CHANNELS.filter((c) => c.gates.includes(gate)).flatMap((c) => c.gates.map(centerOf));
    for (const [i, p] of points.slice(1).entries()) {
      const from = points[i];
      const n = Math.ceil(dist(from, p));
      for (let k = 0; k <= n; k += 1) {
        const at = [from[0] + ((p[0] - from[0]) * k) / n, from[1] + ((p[1] - from[1]) * k) / n];
        for (const { id } of CENTERS) if (!own.includes(id)) assert.ok(!inside(at, SHAPES[id].points), `${gate} 號的線穿過${id}`);
      }
    }
  }
});

test('疊在圖上的按鈕：蓋住整個中心，390 寬的手機上每一顆都有 44 以上', () => {
  for (const { id } of CENTERS) {
    const box = Object.fromEntries(Object.entries(boxOf(id)).map(([k, v]) => [k, parseFloat(v) / 100]));
    const [x, y, w, h] = [box.left * VIEW.w, box.top * VIEW.h, box.width * VIEW.w, box.height * VIEW.h];
    for (const [px, py] of SHAPES[id].points) assert.ok(px >= x - 0.01 && px <= x + w + 0.01 && py >= y - 0.01 && py <= y + h + 0.01, id);
    // 390 寬扣掉頁面和卡片的邊距，圖是 326px 寬
    const k = 326 / VIEW.w;
    assert.ok(w * k >= 44 && h * k >= 44, `${id}：${(w * k).toFixed(0)}×${(h * k).toFixed(0)}`);
  }
  assert.equal(pathOf([[1, 2.04], [3.15, 4]], true), 'M1 2L3.1 4Z');
});

const AT = Date.UTC(1962, 10, 20, 1); // 虛構的媽媽：1962/11/20 09:00 台北
const DAY = 86400000;
const START = Date.UTC(1988, 2, 2, 16); // 虛構的阿傑：1988/3/3，沒填時間
const chart = humanDesign(AT);
const day = hdAcrossDay(START, START + DAY);
const fig = figureOf({ chart });

test('圖上畫什麼照盤來：人格、設計、兩邊都有，中心的狀態原樣帶過去；沒填時間分不出是哪一邊', () => {
  const on = (side, gate) => HD_BODIES.some(({ key }) => chart[side][key].gate === gate);
  const want = WHEEL.filter((g) => on('personality', g) || on('design', g)).sort((a, b) => a - b)
    .map((gate) => ({ gate, side: on('personality', gate) && on('design', gate) ? 'both' : on('personality', gate) ? 'p' : 'd' }));
  assert.deepEqual(fig.gates, want);
  assert.deepEqual(new Set(want.map((x) => x.side)), new Set(['p', 'd', 'both']), '這張盤三種都要有，不然沒測到');
  assert.deepEqual(fig.centers, chart.centers);
  const all = figureOf({ day });
  assert.deepEqual(all.gates.map((x) => x.gate), [...day.gates].sort((a, b) => a - b));
  assert.ok(all.gates.every((x) => x.side === 'day'));
  assert.ok(Object.values(all.centers).includes('depends'), '這一天有的中心要看幾點出生');
});

const spec = (name, o) => bodygraphSpec({ name, chart: null, ...o, fig: figureOf(o), m: hdMaster({ ...o, birthYear: 1962, year: 2026, clock: () => '12:00' }), named: (t) => youTo(t, name) });
/** 隨便挑幾十個出生時刻：類型、角色、文字長短都會不一樣；名字也挑很長的 */
const people = [
  ['媽媽', { chart }],
  ['阿傑', { day }],
  ['王小明的弟弟阿哲（住板橋）', { chart }],
  ['小寶', { chart: humanDesign(Date.UTC(2020, 4, 5, 2)) }], // 反映者約百分之一，隨機挑幾十個不一定碰得到
  ...Array.from({ length: 60 }, (_, k) => ['小安', { chart: humanDesign(Date.UTC(1950, 0, 5, 3) + k * 397 * DAY + k * 3700000) }]),
];
const shot = (s) => renderBodygraph(s)[0].canvas;
const mid = (t) => ({ ...t, y: t.base === 'top' ? t.y + t.size / 2 : t.y });

test('圖卡：每一段字都在面板裡、不小於 30px、互不相疊；5 種類型的大字和人生角色排得下', () => {
  const seen = new Set();
  for (const [name, o] of people) {
    const s = spec(name, o);
    if (o.chart) seen.add(s.big);
    for (const [at, one] of [[name, s], [`${name}（匿名）`, anonymizeSpec(s, [name])]]) {
      const { log, width, height } = shot(one);
      assert.equal(width, 1080);
      const texts = log.map(mid);
      for (const t of texts) {
        assert.ok(t.left >= 60 && t.right <= 1020 && t.y - t.size / 2 >= 60 && t.y + t.size / 2 <= height - 60, `${at}：「${t.text}」超出面板（${Math.round(t.left)}～${Math.round(t.right)}）`);
        assert.ok(t.size >= 30, `${at}：「${t.text}」只有 ${t.size}px`);
      }
      for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) assert.ok(overlap(a, b) < 0.1, `${at}：「${a.text}」和「${b.text}」疊在一起`);
    }
  }
  assert.deepEqual(seen, new Set(Object.values(TYPES).map((t) => t.name)), '五種類型都要量到');
});

test('圖卡的人體圖和盤一樣：26 格、每個啟動的閘門、線的顏色；沒填時間就沒有 26 格', () => {
  const canvas = shot(spec('媽媽', { chart }));
  const texts = canvas.log.map((t) => t.text);
  // 左邊設計、右邊人格，由上到下照順序
  for (const [side, left] of [['design', true], ['personality', false]]) {
    const values = canvas.log.filter((t) => /^\d+\.\d$/.test(t.text) && (t.right < 540) === left).map((t) => t.text);
    assert.deepEqual(values, HD_BODIES.map(({ key }) => `${chart[side][key].gate}.${chart[side][key].line}`), side);
  }
  const numbers = canvas.log.filter((t) => /^\d+$/.test(t.text));
  assert.deepEqual(numbers.map((t) => Number(t.text)), fig.gates.map((g) => g.gate));
  // 每個啟動的閘門：線從自己那一圈的正中間出發，顏色照是哪一邊；兩邊都有的再疊一條白色虛線
  const ink = { p: [BODYGRAPH.person], d: [BODYGRAPH.design], both: [BODYGRAPH.design, BODYGRAPH.person] };
  for (const [i, { gate, side }] of fig.gates.entries()) {
    const [x, y] = [(numbers[i].left + numbers[i].right) / 2, numbers[i].y];
    const wires = canvas.strokes.filter((w) => w.points.length === WIRE_OF[gate].length && Math.abs(w.points[0][0] - x) < 1 && Math.abs(w.points[0][1] - y) < 2);
    assert.deepEqual(wires.map((w) => w.color), ink[side], `${gate} 號`);
    assert.deepEqual(wires.map((w) => w.dash.length > 0), ink[side].map((_, n) => n > 0), `${gate} 號的虛線`);
  }
  assert.ok(texts.includes('媽媽的人類圖') && texts.includes(TYPES[chart.type].name) && texts.includes(`人生角色 ${chart.profile}`));

  const none = shot(spec('阿傑', { day }));
  assert.equal(none.log.filter((t) => /^\d+\.\d$/.test(t.text)).length, 0);
  assert.ok(none.log.some((t) => t.text === '沒填出生時間'));
  assert.equal(none.log.filter((t) => /^\d+$/.test(t.text)).length, day.gates.length);
});

test('匿名：名字、人體圖、26 格都不在圖上（那些位置反推得出生日和時辰），類型和老師的結論照留', () => {
  const s = spec('媽媽', { chart });
  const canvas = shot(anonymizeSpec(s, ['媽媽', '陳美玲']));
  const all = canvas.log.map((t) => t.text).join('');
  assert.doesNotMatch(all, /媽媽|陳美玲/);
  assert.equal(canvas.log.filter((t) => /^\d+(\.\d)?$/.test(t.text)).length, 0, '沒有閘門號碼');
  assert.equal(canvas.strokes.length, 0, '沒有人體圖的線');
  assert.ok(all.includes(TYPES[chart.type].name) && all.includes(chart.profile));
  // 結論一個字都沒有少（換行不會吃掉字）
  for (const l of anonymizeSpec(s, ['媽媽', '陳美玲']).lines) assert.ok(all.replace(/\s/g, '').includes(l.replace(/\s/g, '')), l);
});
