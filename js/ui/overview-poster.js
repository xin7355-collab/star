// 「一張圖看完」的畫法：core/overview.js 整理好的資料畫成一張或兩張圖（重點、命盤）。
// 為什麼自己用 Canvas 畫、不把網頁截成圖：iPhone 的 Safari 沒有網頁截圖功能，要多裝一個第三方套件；
// App 的圖卡本來就是直接畫的，沿用同一套，離線能用，圖也不會離開手機。
//
// 排版：每一塊先量好高度（{ h, draw }），全部量完才知道畫布要多高，再由上往下畫。
// 字級：寬 1080 在 390 寬的 iPhone 上滿版看，內文 36 約是 13pt；再小就要放大才看得清楚（使用者給的範例圖只有 7pt 左右）。

import { FONT, roundRect, wrapLines } from './poster.js';
import { PAPER as C } from './palette.js';

export const W = 1080;
export const M = 40;
export const PAD = 34;
export const CW = W - M * 2;
export const IW = CW - PAD * 2;
const GAP = 22;

export const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;

/** 一段字：先換行算高度，之後畫在指定位置。first：第一行讓出多少（前面先寫了標籤） */
export function para(ctx, str, { size = 36, weight = 400, color = C.ink, width = IW, lh = Math.round(size * 1.42), first = 0, center = false } = {}) {
  ctx.font = font(size, weight);
  const lines = wrapLines(ctx, str, width, first);
  return {
    h: lines.length * lh,
    draw(x, y) {
      ctx.font = font(size, weight);
      ctx.fillStyle = color;
      ctx.textAlign = center ? 'center' : 'left';
      lines.forEach((l, i) => ctx.fillText(l, center ? x + width / 2 : x + (i ? 0 : first), y + lh * (i + 0.5)));
      ctx.textAlign = 'left';
    },
  };
}

/** 粗體標籤接著一段字（「留意 意外與出門安全、身體健康」）：第二行起對齊最左邊 */
export function labeled(ctx, label, str, { size = 36, labelColor = C.goldInk, lh = Math.round(size * 1.42), ...rest } = {}) {
  ctx.font = font(size, 700);
  const w = ctx.measureText(label).width;
  const body = para(ctx, str, { ...rest, size, lh, first: w });
  return {
    h: body.h,
    draw(x, y) {
      ctx.font = font(size, 700);
      ctx.fillStyle = labelColor;
      ctx.fillText(label, x, y + lh / 2);
      body.draw(x, y);
    },
  };
}

/** 由上往下疊 */
export function stack(items, gap = 0) {
  const list = items.filter(Boolean);
  return {
    h: list.reduce((a, b) => a + b.h, 0) + gap * Math.max(0, list.length - 1),
    draw(x, y) {
      let at = y;
      for (const b of list) {
        b.draw(x, at);
        at += b.h + gap;
      }
    },
  };
}

export function panel(ctx, x, y, w, h, { fill = C.card, stroke = C.line, r = 28 } = {}) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (!stroke) return;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function card(ctx, inner, { w = CW, h = inner.h + PAD * 2 } = {}) {
  return {
    h,
    draw(x, y) {
      panel(ctx, x, y, w, h);
      inner.draw(x + PAD, y + PAD);
    },
  };
}

export function rule(ctx, x, y, w) {
  ctx.fillStyle = C.line;
  ctx.fillRect(x, y, w, 2);
}

export function diamond(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

/** 小標題：菱形＋字＋拉到右邊的細線 */
export function heading(ctx, str) {
  return {
    h: 56,
    draw(x, y) {
      diamond(ctx, x + 12, y + 26, 12, C.gold);
      ctx.font = font(40, 700);
      ctx.fillStyle = C.ink;
      ctx.fillText(str, x + 38, y + 26);
      const from = x + 38 + ctx.measureText(str).width + 24;
      rule(ctx, from, y + 25, x + IW - from);
    },
  };
}

/** 圓角標籤：字置中 */
export function pill(ctx, str, x, y, w, h, { fill, ink, size = 30, weight = 700, r = 12 }) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.font = font(size, weight);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.fillText(str, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
}

// ── 頁首：夜空、羅盤、朱砂印

// 先天八卦，從正上方順時針：乾、巽、坎、艮、坤、震、離、兌；每卦由內（初爻）往外，1 陽 0 陰（和 App 圖示同一組）
const TRIGRAMS = ['111', '011', '010', '001', '000', '100', '101', '110'];

export function compass(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = C.nightGold;
  ctx.fillStyle = C.nightGold;
  ctx.lineWidth = 3;
  for (const k of [1, 0.6]) {
    ctx.beginPath();
    ctx.arc(0, 0, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 24; i += 1) {
    const major = i % 3 === 0;
    ctx.fillRect(-1, -r * 0.95, major ? 3 : 2, r * (major ? 0.09 : 0.05));
    if (major) {
      [...TRIGRAMS[i / 3]].forEach((yang, line) => {
        const y = -r * (0.65 + line * 0.075);
        const half = r * 0.13;
        if (yang === '1') ctx.fillRect(-half, y - r * 0.045, half * 2, r * 0.045);
        else for (const side of [-half, half * 0.25]) ctx.fillRect(side, y - r * 0.045, half * 0.75, r * 0.045);
      });
    }
    ctx.rotate(Math.PI / 12);
  }
  ctx.restore();
}

export function sealMark(ctx, char, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.06);
  panel(ctx, -size / 2, -size / 2, size, size, { fill: C.seal, stroke: null, r: size * 0.14 });
  roundRect(ctx, -size / 2 + 8, -size / 2 + 8, size - 16, size - 16, size * 0.09);
  ctx.strokeStyle = C.sealText;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = font(size * 0.6, 700);
  ctx.fillStyle = C.sealText;
  ctx.textAlign = 'center';
  ctx.fillText(char, 0, 3);
  ctx.textAlign = 'left';
  ctx.restore();
}

/** 頁首（滿版）：左邊標題和標籤，右邊羅盤和生肖印 */
function header(ctx, { title, seal, tags = [], subs = [] }) {
  const width = W - 56 - 330;
  // 名字長就縮小字，縮到 52 還放不下才折兩行
  let size = 80;
  for (; size > 52; size -= 4) {
    ctx.font = font(size, 700);
    if (ctx.measureText(title).width <= width) break;
  }
  const head = para(ctx, title, { size, weight: 700, color: C.nightText, width, lh: Math.round(size * 1.3) });
  const lines = subs.map((s) => para(ctx, s, { size: 34, color: C.nightSub, width }));
  ctx.font = font(34, 600);
  const rows = [];
  for (const t of tags) {
    const w = ctx.measureText(t).width + 40;
    const last = rows[rows.length - 1];
    if (last && last.w + 12 + w <= width) {
      last.items.push({ t, w });
      last.w += 12 + w;
    } else {
      rows.push({ w, items: [{ t, w }] });
    }
  }
  const chips = rows.length ? {
    h: rows.length * 56 + (rows.length - 1) * 12,
    draw(x, y) {
      rows.forEach((row, i) => {
        let at = x;
        for (const { t, w } of row.items) {
          roundRect(ctx, at, y + i * 68, w, 56, 28);
          ctx.strokeStyle = C.nightGold;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = font(34, 600);
          ctx.fillStyle = C.nightGold;
          ctx.fillText(t, at + 20, y + i * 68 + 29);
          at += w + 12;
        }
      });
    },
  } : null;
  const left = stack([head, ...lines, chips], subs.length ? 6 : 22);
  const h = Math.max(left.h + 104, 320);
  return {
    h,
    draw() {
      const g = ctx.createLinearGradient(0, 0, W, h);
      g.addColorStop(0, C.night[0]);
      g.addColorStop(1, C.night[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, h);
      // 星點固定位置：同一個人每次畫出來都一樣
      ctx.fillStyle = C.nightText;
      for (let i = 0; i < 60; i += 1) {
        const [x, y] = [(i * 337) % W, (i * 211) % h];
        // 字的範圍裡不畫：小點貼著字，看起來像多了標點
        if (x < 56 + width && y > (h - left.h) / 2 - 8 && y < (h + left.h) / 2 + 8) continue;
        ctx.globalAlpha = 0.3 + (i % 4) * 0.15;
        ctx.beginPath();
        ctx.arc(x, y, (i % 3) * 0.7 + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      compass(ctx, W - 190, h / 2, 138);
      sealMark(ctx, seal, W - 190, h / 2, 104);
      left.draw(56, (h - left.h) / 2);
      ctx.fillStyle = C.gold;
      ctx.fillRect(0, h - 6, W, 6);
    },
  };
}

// ── 第一張：重點

function traitCard(ctx, spec) {
  if (spec.traitText) return card(ctx, stack([heading(ctx, '天生的樣子'), para(ctx, spec.traitText, { size: 40, weight: 600 })], 14));
  ctx.font = font(48, 700);
  const wide = spec.traits.map((t) => ctx.measureText(t).width);
  const oneRow = wide.reduce((a, b) => a + b, 0) + 64 * (wide.length - 1) <= IW;
  const traits = {
    h: oneRow ? 68 : 68 * wide.length,
    draw(x, y) {
      let at = x;
      spec.traits.forEach((t, i) => {
        ctx.font = font(48, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(t, oneRow ? at : x, y + 34 + (oneRow ? 0 : 68 * i));
        at += wide[i] + 64;
        if (oneRow && i < wide.length - 1) diamond(ctx, at - 32, y + 34, 9, C.gold);
      });
    },
  };
  return card(ctx, stack([
    heading(ctx, '天生的樣子'),
    stack([traits, para(ctx, spec.fit)], 2),
    stack([labeled(ctx, `${spec.lessonWord}　`, spec.lesson, { weight: 700, labelColor: C.seal }), para(ctx, spec.fix)], 2),
  ], 18));
}

/** 五格刻度：由守到順，亮的那一格是這一年 */
function gauge(ctx, tone, x, y) {
  for (let i = -2; i <= 2; i += 1) {
    roundRect(ctx, x + (i + 2) * 38, y - (i === tone ? 12 : 7), 32, i === tone ? 24 : 14, 7);
    ctx.fillStyle = i === tone ? C.tone[tone].word : C.line;
    ctx.fill();
  }
  ctx.font = font(26, 600);
  ctx.fillStyle = C.sub;
  ctx.fillText('守', x, y + 36);
  ctx.textAlign = 'right';
  ctx.fillText('順', x + 4 * 38 + 32, y + 36);
  ctx.textAlign = 'left';
}

/** size：整本報告的「一頁看完」放不下時縮小一點（圖卡是 34） */
export function yearRow(ctx, years, size = 34) {
  const w = (CW - GAP * (years.length - 1)) / years.length;
  const inner = years.map((y) => {
    const width = w - PAD * 2;
    const level = {
      h: 100,
      draw(x, at) {
        ctx.font = font(84, 800);
        ctx.fillStyle = C.tone[y.tone].word;
        ctx.fillText(y.level, x - 4, at + 52);
        gauge(ctx, y.tone, x + width - 188, at + 42);
      },
    };
    return stack([
      para(ctx, y.label, { size: 36, weight: 700, color: C.goldInk, width }),
      level,
      para(ctx, y.text, { size, width }),
      y.chance ? labeled(ctx, '機會　', y.chance, { size, width, labelColor: C.tone[1].word }) : null,
      y.care ? labeled(ctx, '留意　', y.care, { size, width, labelColor: C.tone[-1].word }) : null,
    ], 8);
  });
  const h = Math.max(...inner.map((b) => b.h)) + PAD * 2;
  return {
    h,
    draw(x, y) {
      inner.forEach((b, i) => {
        const at = x + i * (w + GAP);
        panel(ctx, at, y, w, h);
        b.draw(at + PAD, y + PAD);
      });
    },
  };
}

export function areaCard(ctx, areas, { night = C.night, size = 36 } = {}) {
  const labelW = 148;
  const rows = areas.map((a) => {
    const body = para(ctx, a.text, { size, width: IW - labelW });
    const h = Math.max(body.h, 62);
    return {
      h,
      draw(x, y) {
        pill(ctx, a.label, x, y + (body.h > 62 ? 2 : 0), 116, 58, { fill: night[1], ink: C.nightText, size: 36, r: 14 });
        body.draw(x + labelW, y + (h - body.h) / 2);
      },
    };
  });
  const lined = rows.flatMap((r, i) => (i ? [{ h: 2, draw: (x, y) => rule(ctx, x, y, IW) }, r] : [r]));
  return card(ctx, stack(lined, 20));
}

/** 未來 10 年：一列一年、一欄一件事（字才夠大；一欄一年的話，手機上一格只有 80px 寬） */
function decadeCard(ctx, table) {
  const yearW = 240;
  const rowH = 56;
  const colW = (IW - yearW) / table.rows.length;
  const grid = {
    h: 56 + rowH * table.years.length,
    draw(x, y) {
      ctx.textAlign = 'center';
      ctx.font = font(32, 700);
      ctx.fillStyle = C.sub;
      table.rows.forEach((r, i) => ctx.fillText(r.label, x + yearW + colW * (i + 0.5), y + 24));
      ctx.textAlign = 'left';
      table.years.forEach((yr, j) => {
        const top = y + 56 + rowH * j;
        rule(ctx, x, top - 1, IW);
        ctx.font = font(32, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(String(yr.year), x, top + rowH / 2);
        const at = x + ctx.measureText(String(yr.year)).width;
        ctx.font = font(30, 400);
        ctx.fillStyle = C.sub;
        ctx.fillText(`（${yr.age} 歲）`, at, top + rowH / 2);
        table.rows.forEach((r, i) => {
          const cell = r.cells[j];
          const mid = x + yearW + colW * (i + 0.5);
          if (cell.text) {
            const w = Math.min(colW - 12, 88);
            pill(ctx, cell.text, mid - w / 2, top + 6, w, rowH - 12, { fill: C.tone[cell.tone].fill, ink: C.tone[cell.tone].ink, size: 32, r: 10 });
          } else {
            ctx.fillStyle = C.dot;
            ctx.beginPath();
            ctx.arc(mid, top + rowH / 2, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      });
    },
  };
  return card(ctx, stack([
    heading(ctx, '未來 10 年'),
    stack([
      table.best ? labeled(ctx, `${table.best.word}　`, table.best.years, { labelColor: C.tone[1].word }) : null,
      table.worst ? labeled(ctx, `${table.worst.word}　`, table.worst.years, { labelColor: C.tone[-1].word }) : null,
    ]),
    grid,
    para(ctx, table.note, { size: 30, color: C.sub }),
  ], 14));
}

export function luckyCard(ctx, lucky) {
  const dot = 17;
  // 幾個顏色就幾個小圓（疊一點點），後面再寫字
  const lead = (l) => (l.colors ? dot * 2 + (l.colors.length - 1) * 24 + 12 : 0);
  const items = lucky.map((l) => {
    ctx.font = font(30, 600);
    const label = ctx.measureText(l.label).width;
    ctx.font = font(38, 700);
    return { ...l, w: Math.max(ctx.measureText(l.value).width + lead(l), label) };
  });
  const free = IW - items.reduce((a, b) => a + b.w, 0);
  const gap = Math.max(14, free / Math.max(1, items.length - 1));
  return card(ctx, {
    h: 96,
    draw(x, y) {
      let at = x;
      for (const l of items) {
        ctx.font = font(30, 600);
        ctx.fillStyle = C.goldInk;
        ctx.fillText(l.label, at, y + 18);
        (l.colors || []).forEach((name, i) => {
          ctx.beginPath();
          ctx.arc(at + dot + i * 24, y + 70, dot, 0, Math.PI * 2);
          ctx.fillStyle = C.swatch[name];
          ctx.fill();
          ctx.strokeStyle = C.card;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(at + dot + i * 24, y + 70, dot, 0, Math.PI * 2);
          ctx.strokeStyle = C.dot;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
        ctx.font = font(38, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(l.value, at + lead(l), y + 72);
        at += l.w + gap;
      }
    },
  });
}

export function closingCard(ctx, text, night = C.night) {
  const inner = stack([
    para(ctx, '老師叮嚀', { size: 32, weight: 700, color: C.nightGold }),
    para(ctx, text, { size: 42, weight: 600, color: C.nightText }),
  ], 6);
  const h = inner.h + PAD * 2;
  return {
    h,
    draw(x, y) {
      const g = ctx.createLinearGradient(x, y, x + CW, y + h);
      g.addColorStop(0, night[0]);
      g.addColorStop(1, night[1]);
      panel(ctx, x, y, CW, h, { fill: g, stroke: null });
      inner.draw(x + PAD, y + PAD);
    },
  };
}

const footer = (ctx, lines) => stack(lines.filter(Boolean).map((l) => para(ctx, l, { size: 30, color: C.sub, width: CW, center: true })), 2);

// ── 第二張：命盤（依據）

function tile(ctx, char, wx, x, y, size) {
  roundRect(ctx, x, y, size, size, 14);
  if (!char) {
    ctx.strokeStyle = C.dot;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  ctx.fillStyle = C.wx[wx];
  ctx.fill();
  ctx.fillStyle = C.wxInk[wx];
  ctx.font = font(size * 0.58, 700);
  ctx.fillText(char, x + size * 0.12, y + size * 0.47);
  ctx.font = font(size * 0.27, 600);
  ctx.textAlign = 'right';
  ctx.fillText(wx, x + size * 0.93, y + size * 0.8);
  ctx.textAlign = 'left';
}

/** 四柱：天干在上、地支在下，每一格寫著是哪一行 */
function pillarBlock(ctx, pillars, width) {
  const size = Math.min(92, (width - 36) / 4);
  const gap = (width - size * 4) / 3;
  return {
    h: 38 + size * 2 + 8,
    draw(x, y) {
      pillars.forEach((p, i) => {
        const at = x + i * (size + gap);
        ctx.font = font(28, 600);
        ctx.fillStyle = C.sub;
        ctx.textAlign = 'center';
        ctx.fillText(p.label, at + size / 2, y + 16);
        ctx.textAlign = 'left';
        tile(ctx, p.gan, p.ganWx, at, y + 38, size);
        tile(ctx, p.zhi, p.zhiWx, at, y + 46 + size, size);
      });
    },
  };
}

function wuxingBlock(ctx, wuxing, width) {
  const max = Math.max(...wuxing.map((w) => w.n), 1);
  const rowH = 38;
  return {
    h: rowH * wuxing.length,
    draw(x, y) {
      wuxing.forEach((w, i) => {
        const mid = y + rowH * (i + 0.5);
        ctx.font = font(30, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(w.wx, x, mid);
        ctx.fillText(String(w.n), x + width - 22, mid);
        const full = width - 44 - 44;
        roundRect(ctx, x + 44, mid - 9, full, 18, 4);
        ctx.fillStyle = C.tone[0].fill;
        ctx.fill();
        if (!w.n) return;
        roundRect(ctx, x + 44, mid - 9, (full * w.n) / max, 18, 4);
        ctx.fillStyle = C.wx[w.wx];
        ctx.fill();
      });
    },
  };
}

const MARK_TONE = (mark) => (mark === '忌' ? C.tone[-2] : C.tone[2]);

/** 輔星一顆一顆排，放不下就換行（星名不拆開）；有四化的後面接小標籤 */
function minorStars(ctx, stars, width) {
  const lh = 36;
  ctx.font = font(28, 400);
  const at = [];
  let [x, row] = [0, 0];
  for (const s of stars) {
    const w = ctx.measureText(s.name).width + (s.mark ? 36 : 0);
    if (x && x + w > width) [x, row] = [0, row + 1];
    at.push({ ...s, x, row, tag: x + w - 30 });
    x += w + 10;
  }
  return {
    h: stars.length ? (row + 1) * lh : 0,
    draw(left, top) {
      for (const s of at) {
        const mid = top + lh * (s.row + 0.5);
        ctx.font = font(28, 400);
        ctx.fillStyle = C.sub;
        ctx.fillText(s.name, left + s.x, mid);
        if (s.mark) pill(ctx, s.mark, left + s.tag, mid - 15, 30, 30, { fill: MARK_TONE(s.mark).fill, ink: MARK_TONE(s.mark).ink, size: 22, r: 7 });
      }
    },
  };
}

function palaceCell(ctx, p, w, night) {
  const majorH = Math.max(1, p.major.length) * 48;
  const minor = minorStars(ctx, p.minor, w - 28);
  return {
    h: 58 + majorH + minor.h + 52,
    draw(x, y, h) {
      const soul = p.name === '命宮';
      ctx.fillStyle = soul ? C.tone[0].fill : C.card;
      ctx.fillRect(x, y, w, h);
      ctx.font = font(34, 700);
      ctx.fillStyle = soul ? C.seal : C.goldInk;
      ctx.fillText(p.name, x + 14, y + 34);
      if (p.body) pill(ctx, '身', x + 22 + ctx.measureText(p.name).width, y + 17, 34, 34, { fill: night[1], ink: C.nightText, size: 24, r: 8 });
      ctx.font = font(26, 400);
      ctx.fillStyle = C.sub;
      ctx.textAlign = 'right';
      ctx.fillText(p.short, x + w - 12, y + 35);
      ctx.textAlign = 'left';
      let at = y + 58;
      if (!p.major.length) {
        ctx.font = font(34, 400);
        ctx.fillStyle = C.sub;
        ctx.fillText('空宮', x + 14, at + 24);
      }
      for (const s of p.major) {
        ctx.font = font(40, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(s.name, x + 14, at + 24);
        if (s.mark) pill(ctx, s.mark, x + 24 + ctx.measureText(s.name).width, at + 6, 36, 36, { fill: MARK_TONE(s.mark).fill, ink: MARK_TONE(s.mark).ink, size: 26, r: 8 });
        at += 48;
      }
      minor.draw(x + 14, y + 58 + majorH);
      ctx.font = font(28, 400);
      ctx.fillStyle = C.sub;
      ctx.fillText(p.gz, x + 14, y + h - 28);
      const ages = `${p.ages} 歲`;
      const ageW = ctx.measureText(ages).width;
      if (p.now) pill(ctx, ages, x + w - 26 - ageW, y + h - 47, ageW + 16, 38, { fill: night[1], ink: C.nightText, size: 28, weight: 400, r: 8 });
      else ctx.fillText(ages, x + w - 14 - ageW, y + h - 28);
    },
  };
}

export function palaceGrid(ctx, chart, night = C.night) {
  const w = CW / 4;
  const cells = chart.palaces.map((p) => ({ p, ...palaceCell(ctx, p, w, night) }));
  const inner = w * 2 - 48;
  const middle = stack([
    para(ctx, `八字：日主${chart.dayMaster}`, { size: 32, weight: 700, width: inner }),
    pillarBlock(ctx, chart.pillars, inner),
    para(ctx, '五行（含藏在地支裡的）', { size: 28, color: C.sub, width: inner }),
    wuxingBlock(ctx, chart.wuxing, inner),
  ], 8);
  const cellH = Math.max(...cells.map((c) => c.h), (middle.h + 40) / 2);
  const h = cellH * 4;
  return {
    h,
    draw(x, y) {
      ctx.save();
      roundRect(ctx, x, y, CW, h, 28);
      ctx.fillStyle = C.card;
      ctx.fill();
      ctx.clip();
      for (const c of cells) c.draw(x + c.p.col * w, y + c.p.row * cellH, cellH);
      ctx.fillStyle = C.line;
      for (const k of [1, 2, 3]) {
        // 中間 2×2 是八字，格線只畫外圈
        if (k === 2) {
          ctx.fillRect(x, y + cellH * 2 - 1, w, 2);
          ctx.fillRect(x + w * 3, y + cellH * 2 - 1, w, 2);
          ctx.fillRect(x + w * 2 - 1, y, 2, cellH);
          ctx.fillRect(x + w * 2 - 1, y + cellH * 3, 2, cellH);
        } else {
          ctx.fillRect(x, y + cellH * k - 1, CW, 2);
          ctx.fillRect(x + w * k - 1, y, 2, h);
        }
      }
      ctx.restore();
      roundRect(ctx, x, y, CW, h, 28);
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 3;
      ctx.stroke();
      middle.draw(x + w + 24, y + cellH + (cellH * 2 - middle.h) / 2);
    },
  };
}

/** 宮格上沒寫字的記號講清楚。lead：整本報告在前面多一句 */
export function palaceNote(ctx, chart, lead = '') {
  const now = chart.palaces.some((p) => p.now) ? '歲數是虛歲，深色那一格是現在走的十年。' : '歲數是虛歲。';
  return para(ctx, `${lead}紫微${chart.bureau}：${now}身：身宮。祿、權、科、忌：四化。`, { size: 28, color: C.sub, width: CW - 20 });
}

/** 沒有紫微命盤（沒填出生時間或性別）：只畫八字 */
export function baziCard(ctx, chart) {
  const half = (IW - 56) / 2;
  const left = pillarBlock(ctx, chart.pillars, half);
  const right = wuxingBlock(ctx, chart.wuxing, half);
  const both = {
    h: Math.max(left.h, right.h),
    draw(x, y) {
      left.draw(x, y);
      right.draw(x + half + 56, y + (this.h - right.h) / 2);
    },
  };
  return card(ctx, stack([heading(ctx, `八字：日主${chart.dayMaster}`), both], 16));
}

export function namingCard(ctx, n) {
  const chars = {
    h: 124,
    draw(x, y) {
      n.chars.forEach((c, i) => {
        const at = x + i * 116;
        ctx.textAlign = 'center';
        ctx.font = font(80, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(c.char, at + 46, y + 44);
        ctx.font = font(28, 400);
        ctx.fillStyle = C.sub;
        ctx.fillText(`${c.strokes} 畫`, at + 46, y + 106);
      });
      ctx.textAlign = 'right';
      ctx.font = font(36, 700);
      ctx.fillStyle = C.sub;
      ctx.fillText('分', x + IW, y + 58);
      const unit = ctx.measureText('分').width;
      ctx.font = font(96, 800);
      ctx.fillStyle = C.ink;
      ctx.fillText(String(n.score), x + IW - unit - 8, y + 46);
      ctx.textAlign = 'left';
    },
  };
  const colW = IW / n.grids.length;
  const grids = {
    h: 168,
    draw(x, y) {
      n.grids.forEach((g, i) => {
        const mid = x + colW * (i + 0.5);
        ctx.textAlign = 'center';
        ctx.font = font(30, 700);
        ctx.fillStyle = C.goldInk;
        ctx.fillText(g.key, mid, y + 18);
        ctx.font = font(56, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(String(g.value), mid, y + 66);
        pill(ctx, `${g.wx}・${g.grade}`, mid - colW / 2 + 8, y + 100, colW - 16, 36, { fill: C.tone[g.tone].fill, ink: C.tone[g.tone].ink, size: 26, r: 8 });
        ctx.textAlign = 'center';
        ctx.font = font(26, 400);
        ctx.fillStyle = C.sub;
        ctx.fillText(g.short, mid, y + 156);
        ctx.textAlign = 'left';
      });
    },
  };
  return card(ctx, stack([
    heading(ctx, '姓名'),
    chars,
    stack([para(ctx, n.advice, { weight: 700 }), para(ctx, n.verdict)]),
    grids,
    labeled(ctx, '三才　', `${n.sancai.wx.join('、')}（${n.sancai.grade}）`, { size: 34 }),
  ], 16));
}

/** 一張圖：第一塊是頁首（滿版），其他依序往下排 */
function paint(build) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const [head, ...body] = build(ctx).filter(Boolean);
  const h = Math.ceil(head.h + body.reduce((a, b) => a + b.h + GAP, 0) + GAP + 12);
  canvas.width = W;
  canvas.height = h;
  // 改畫布大小會清掉前面的設定，量字用的字型要每一塊畫的時候自己再設一次
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, h);
  head.draw(0, 0);
  let y = head.h + GAP;
  for (const b of body) {
    b.draw(M, y);
    y += b.h + GAP;
  }
  return canvas;
}

/**
 * @param {object} spec core/overview.js 的 buildOverview（匿名版沒有 chart）
 * @returns {{title:string, canvas:HTMLCanvasElement}[]} 重點一張；有命盤時再一張
 */
export function renderOverview(spec) {
  const pages = [{ title: spec.title, canvas: paint((ctx) => [
    header(ctx, spec),
    traitCard(ctx, spec),
    yearRow(ctx, spec.years),
    areaCard(ctx, spec.areas),
    decadeCard(ctx, spec.table),
    luckyCard(ctx, spec.lucky),
    closingCard(ctx, spec.closing),
    footer(ctx, [spec.gap, spec.footer]),
  ]) }];
  const { chart } = spec;
  if (chart) {
    pages.push({ title: chart.title, canvas: paint((ctx) => [
      header(ctx, { title: chart.title, seal: spec.seal, subs: [chart.born, chart.lunar, chart.sky] }),
      chart.palaces ? stack([palaceGrid(ctx, chart), palaceNote(ctx, chart)], 10) : baziCard(ctx, chart),
      chart.naming ? namingCard(ctx, chart.naming) : null,
      footer(ctx, [spec.gap, spec.footer]),
    ]) });
  }
  return pages;
}
