// 假的畫布：在 Node 裡記下圖卡、報告的每一段字畫在哪，不開瀏覽器就能查超出邊界、相疊、字太小。真的瀏覽器裡的樣子由 tests/e2e 看。

/** 字寬：中文字、全形標點一個字身，英數字約 0.6、空格 0.3（蘋方、思源黑體都差不多） */
const em = (c) => (c === ' ' ? 0.3 : /[\x21-\x7e–]/.test(c) ? 0.6 : 1);
const sizeOf = (font) => Number(font.match(/(\d+(?:\.\d+)?)px/)[1]);

/**
 * 假的 2D 畫布：記 fillText、圓（circles：羅盤佔多大）、描過的線（strokes：經過哪些點、什麼顏色、是不是虛線）、
 * 目前的位移（印章、羅盤是移到中心再畫）和放大倍率
 */
export function fakeContext(log, circles = [], strokes = []) {
  const stack = [];
  let path = [];
  let dash = [];
  let [dx, dy, k] = [0, 0, 1];
  const noop = () => {};
  const fresh = { font: '10px x', textAlign: 'left', textBaseline: 'alphabetic', fillStyle: '' };
  const ctx = {
    ...fresh,
    measureText: (s) => ({ width: [...s].reduce((a, c) => a + em(c), 0) * sizeOf(ctx.font) }),
    save: () => stack.push([dx, dy]),
    restore: () => { [dx, dy] = stack.pop(); },
    translate: (x, y) => { dx += x; dy += y; },
    scale: (s) => { k *= s; },
    fillText(text, x, y) {
      const size = sizeOf(ctx.font);
      const w = ctx.measureText(text).width;
      const left = dx + x - (ctx.textAlign === 'center' ? w / 2 : ctx.textAlign === 'right' ? w : 0);
      // 行尾的標點只佔左半格：凸出去的那半個字是空的（wrapLines 故意讓它凸出去）
      const right = left + w - (/[、，。；：！？）」』》]$/.test(text) ? size / 2 : 0);
      log.push({ text, size, left, right, y: dy + y, color: ctx.fillStyle, base: ctx.textBaseline, k });
    },
    arc: (x, y, r) => circles.push({ x: dx + x, y: dy + y, r }),
    beginPath: () => { path = []; },
    moveTo: (x, y) => path.push([dx + x, dy + y]),
    lineTo: (x, y) => path.push([dx + x, dy + y]),
    setLineDash: (d) => { dash = d; },
    stroke: () => strokes.push({ points: path, color: ctx.strokeStyle, dash }),
    createLinearGradient: () => ({ addColorStop: noop }),
    /** 真的畫布改了大小，字、對齊、位移、放大倍率全部回到一開始 */
    reset() {
      Object.assign(ctx, fresh);
      [dx, dy, k] = [0, 0, 1];
      stack.length = 0;
      [path, dash] = [[], []];
    },
  };
  return new Proxy(ctx, { get: (t, key) => (key in t ? t[key] : noop) });
}

/** 假的 <canvas>：改寬度就像真的一樣整張清掉 */
export function fakeCanvas() {
  const log = [];
  const circles = [];
  const strokes = [];
  const ctx = fakeContext(log, circles, strokes);
  let width = 0;
  return {
    log,
    circles,
    strokes,
    height: 0,
    get width() { return width; },
    set width(w) { width = w; log.length = 0; circles.length = 0; strokes.length = 0; ctx.reset(); },
    getContext: () => ctx,
  };
}

/** 兩段字疊在一起的面積，佔比較小的那一段幾成（字身四周本來就有留白，一成以下不算疊） */
export function overlap(a, b) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const high = Math.min(a.y + a.size / 2, b.y + b.size / 2) - Math.max(a.y - a.size / 2, b.y - b.size / 2);
  return w > 0 && high > 0 ? (w * high) / Math.min((a.right - a.left) * a.size, (b.right - b.left) * b.size) : 0;
}
