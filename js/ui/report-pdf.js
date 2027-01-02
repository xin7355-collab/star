// 「整本報告」（綜合解讀的 PDF）的排版：core/report.js 整理好的資料排成一頁一頁 A4 比例的圖，包成 PDF 在 core/pdf.js。
// 和「一張圖看完」（overview-poster.js）同一套畫法，多了分頁、目錄和頁碼。
//
// 分頁的原則（2026-12-28 第一版每一章都從新的一頁開始，王小明排出 23 頁，有四頁只印了一兩行）：
// ・一章接一章往下排，深色的章首和那一章的第一段一定在同一頁；目錄點下去直接跳到章首的位置；
// ・只在列和列之間換頁，不把一句話切成兩半，小標題也不會單獨留在頁尾；
// ・「一頁看完」一定只有一頁：放不下就縮小字，不會流到第二頁。
// 字級：一頁寬 1080，在 390 寬的 iPhone 上滿版看，內文 34 約是 12pt；印成 A4 約是 18pt。
//
// 一次只留一張畫布（一頁約 15MB）：每畫好一頁就交出去，等呼叫的人轉成圖檔再畫下一頁。十幾頁同時攤開，iPhone 會當掉。

import { areaCard, baziCard, closingCard, compass, CW, diamond, font, heading, IW, labeled, luckyCard, M, namingCard, PAD, palaceGrid, palaceNote, panel, para, pill, rule, sealMark, stack, W, yearRow } from './overview-poster.js';
import { PAPER as C } from './palette.js';
import { roundRect } from './poster.js';

// 畫布放大 1.5 倍：在手機上放大一倍看，字的邊緣還是清楚的
const SCALE = 1.5;
const PIXELS = [1620, 2291]; // A4 的比例
const H = PIXELS[1] / SCALE;
const TOP = 40;
const FOOT = 74;
const ROOM = H - TOP - FOOT;
const GAP = 18; // 同一章裡，塊和塊之間
const CHAPTER_GAP = 40; // 上一章和下一章之間
const VPAD = 26; // 卡片上下的留白（左右用 PAD）
const SIZE = 34;
const LH = 48;

const text = (ctx, str, o = {}) => para(ctx, str, { size: SIZE, lh: LH, width: IW, ...o });
const note = (ctx, str) => text(ctx, str, { size: 28, lh: 40, color: C.sub });
const label = (ctx, name, str, o = {}) => labeled(ctx, `${name}　`, str, { size: SIZE, lh: LH, width: IW, ...o });
// 深色塊裡的一行：前面有金色標籤的、沒有標籤的
const nightLabel = (ctx, name, str) => label(ctx, name, str, { labelColor: C.nightGold, color: C.nightText });
const nightText = (ctx, str, o) => text(ctx, str, { color: C.nightText, ...o });

// ── 一列一列的卡片：放不下時在列和列之間拆成兩張
// 列：{ h, draw(x, y), gap 離上一列多遠, line 中間畫一條分隔線, keep 要和下一列在同一頁（小標題） }

const row = (block, { gap = 14, line = false, keep = false } = {}) => ({ ...block, gap, line, keep });
const lined = { gap: 28, line: true };
const heightOf = (rows) => rows.reduce((a, r, i) => a + r.h + (i ? r.gap : 0), VPAD * 2);

function rowsCard(ctx, rows) {
  const h = heightOf(rows);
  return {
    h,
    draw(x, y) {
      panel(ctx, x, y, CW, h);
      let at = y + VPAD;
      rows.forEach((r, i) => {
        if (i && r.line) rule(ctx, x + PAD, at + r.gap / 2 - 1, IW);
        if (i) at += r.gap;
        r.draw(x + PAD, at);
        at += r.h;
      });
    },
  };
}

/** 前面有記號的一段字：記號對齊第一行，字整段縮排 */
const marked = (block, indent, mark) => ({ h: block.h, draw(x, y) { mark(x, y); block.draw(x + indent, y); } });

/** 做法：兩步以上寫 1、2、3；只有一步不編號 */
function stepRows(ctx, steps, first = {}) {
  return steps.map((s, i) => row(marked(text(ctx, s, { width: IW - 54 }), 54, (x, y) => {
    if (steps.length === 1) diamond(ctx, x + 18, y + LH / 2, 8, C.gold);
    else pill(ctx, String(i + 1), x, y + LH / 2 - 18, 36, 36, { fill: C.tone[0].fill, ink: C.goldInk, size: 26, r: 18 });
  }), { gap: 10, ...(i ? {} : first) }));
}

// ── 每一段開頭的深色塊：章名、標籤、結論、叮嚀

/**
 * lead：結論前面的一句（孩子的財運從 18 歲起才排…）；verdict：結論；more：接在下面的其他幾行（畫好的塊）；
 * todo：跟著結論的做法；closing：叮嚀。叮嚀和頁面上一樣放在最前面，看完結論就看到下一步；放在章尾常常單獨掉到下一頁
 */
function band(ctx, { title, badge = '', lead = '', verdict = '', more = [], todo = [], closing = '' }, tint) {
  const name = {
    h: 64,
    draw(x, y) {
      diamond(ctx, x + 14, y + 32, 14, C.nightGold);
      ctx.font = font(50, 700);
      ctx.fillStyle = C.nightText;
      ctx.fillText(title, x + 46, y + 32);
      if (!badge) return;
      ctx.font = font(30, 600);
      const w = ctx.measureText(badge).width + 40;
      roundRect(ctx, x + IW - w, y + 6, w, 52, 26);
      ctx.strokeStyle = C.nightGold;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = C.nightGold;
      ctx.fillText(badge, x + IW - w + 20, y + 33);
    },
  };
  const inner = stack([
    name,
    lead && text(ctx, lead, { color: C.nightSub, size: 32, lh: 45 }),
    verdict && para(ctx, verdict, { size: 40, weight: 700, color: C.nightText, lh: 56 }),
    ...more,
    ...todo.map((t) => marked(nightText(ctx, t, { width: IW - 38 }), 38, (x, y) => diamond(ctx, x + 12, y + LH / 2, 8, C.nightGold))),
    closing && nightLabel(ctx, '叮嚀', closing),
  ], 10);
  const h = inner.h + VPAD * 2;
  return {
    h,
    keep: true,
    draw(x, y) {
      const g = ctx.createLinearGradient(x, y, x + CW, y + h);
      g.addColorStop(0, tint[0]);
      g.addColorStop(1, tint[1]);
      panel(ctx, x, y, CW, h, { fill: g, stroke: null });
      inner.draw(x + PAD, y + VPAD);
    },
  };
}

// ── 一頁看完

/** 天生的樣子放進深色塊；今年明年、四件事照「一張圖看完」的畫法。一頁放不下就縮小字 */
function glanceBlocks(ctx, r, tint) {
  const head = band(ctx, {
    title: '一頁看完',
    verdict: r.traits.join('・') || r.traitText,
    more: [
      r.fit && nightText(ctx, r.fit),
      r.lesson && nightLabel(ctx, r.lessonWord, `${r.lesson}。${r.fix}`),
      // 沒填出生時間、性別：第一眼就要知道少看了什麼，不等到最後一頁
      r.gap && nightText(ctx, r.gap, { size: 28, lh: 40, color: C.nightSub }),
    ],
  }, tint);
  // 81 位虛構人物最小縮到 28。26、24 留給最擠的：兩格都寫滿三件、每一件都要補一句，名字又有三十幾個字母
  let blocks = [];
  for (const size of [34, 32, 30, 28, 26, 24]) {
    blocks = [head, yearRow(ctx, r.years, size), areaCard(ctx, r.areas, { night: tint, size })];
    if (blocks.reduce((a, b) => a + b.h + GAP, -GAP) <= ROOM) break;
  }
  return blocks;
}

// ── 一章

const TONE_MARK = { good: C.tone[1].word, bad: C.tone[-1].word, info: C.gold };

const pointRows = (ctx, points) => points.map((p, i) => row(marked(stack([
  para(ctx, p.claim, { size: 36, weight: 700, width: IW - 38, lh: 50 }),
  p.so && text(ctx, p.so, { width: IW - 38 }),
]), 38, (x, y) => diamond(ctx, x + 12, y + 25, 11, TONE_MARK[p.tone])), i ? lined : {}));

/** 個性的一個特質：長處、發揮、要防的、做法 */
const traitRows = (ctx, t) => [
  row(para(ctx, t.label, { size: 40, weight: 700, lh: 54 }), { keep: true }),
  row(label(ctx, '長處', t.edge, { labelColor: C.tone[1].word }), { gap: 4 }),
  t.use && row(label(ctx, '發揮', t.use, { labelColor: C.tone[1].word }), { gap: 4 }),
  row(label(ctx, '要防', t.risk, { labelColor: C.tone[-1].word }), { gap: 4 }),
  ...stepRows(ctx, t.fix, { gap: 14 }),
].filter(Boolean);

function chapterBlocks(ctx, c, tint) {
  const steps = c.steps.flatMap((s, i) => [
    row(para(ctx, s.title, { size: 36, weight: 700, color: C.goldInk, lh: 50 }), { keep: true, ...(i ? lined : {}) }),
    ...stepRows(ctx, s.steps),
  ]);
  const jobs = c.jobs ? c.jobs.list.map((j) => row(label(ctx, j.label, `${j.items.join('、')}${j.low ? '（當備案）' : ''}`))) : [];
  if (jobs.length) jobs.unshift(row(heading(ctx, c.jobs.title), { keep: true }));
  if (c.promo) jobs.push(row(label(ctx, '升官年', c.promo), lined));
  const pull = (c.pull || []).map((x) => row(text(ctx, `${x.text}${x.pick ? `測驗偏「${x.pick}」。` : ''}`)));
  const cards = [
    ...(c.traits || []).map((t) => traitRows(ctx, t)),
    pull,
    pointRows(ctx, c.points),
    jobs,
    steps,
  ].filter((rows) => rows.length);
  // 小字附註接在最後一張卡裡：單獨放會有一行掉到下一頁
  const small = c.notes.map((n) => row(note(ctx, n)));
  if (small.length) cards.push([...(cards.pop() || []), ...small]);
  return [band(ctx, c, tint), ...cards.map((rows) => ({ rows }))];
}

// ── 未來 10 年：一年一列

function yearRows(ctx, decade) {
  const left = 236;
  const width = IW - left;
  return decade.map((y, i) => {
    const body = stack([
      y.text && text(ctx, y.text, { width }),
      y.chance && label(ctx, '機會', y.chance, { width, labelColor: C.tone[1].word }),
      y.care && label(ctx, '留意', y.care, { width, labelColor: C.tone[-1].word }),
    ]);
    const h = Math.max(body.h, 92);
    return row({
      h,
      draw(x, at) {
        const [year, age] = y.label.split(/(?=（)/);
        ctx.font = font(38, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(year, x, at + 23);
        ctx.font = font(28, 400);
        ctx.fillStyle = C.sub;
        ctx.fillText(age, x - 10, at + 68);
        const t = C.tone[y.tone];
        pill(ctx, y.level, x + 128, at + 49, 84, 40, { fill: t.fill, ink: t.ink, size: 28, r: 10 });
        body.draw(x + left, at + (h - body.h) / 2);
      },
    }, i ? { gap: 24, line: true } : {});
  });
}

const guardRows = (ctx, guard) => (guard.length ? [
  row(heading(ctx, '要留意的事，這樣做'), { keep: true }),
  ...guard.map((g) => row(label(ctx, g.label, g.text, { labelColor: C.tone[-1].word }))),
] : []);

// ── 最後一頁：依據

/** 流派、換年各寫成一段（一條一行要多佔半頁）；出處、限制一條一條列。size：頁尾多出兩三行時縮小一點，不為它多印一頁 */
function basisRows(ctx, b, say, size) {
  const lh = Math.round(size * 1.42);
  const tiny = { size, lh, color: C.sub };
  const line = (k, list) => list.length && row(labeled(ctx, `${k}　`, list, { ...tiny, width: IW }));
  const part = (k, list) => (list.length ? [
    row(para(ctx, k, { ...tiny, weight: 700, color: C.goldInk }), { keep: true }),
    ...list.map((t) => row(marked(para(ctx, t, { ...tiny, width: IW - 26 }), 26, (x, y) => diamond(ctx, x + 8, y + lh / 2, 5, C.dot)), { gap: 2 })),
  ] : []);
  return [
    row(heading(ctx, '依據與限制'), { keep: true }),
    row(para(ctx, say, { size: size + 2, color: C.ink, width: IW })),
    line('流派', b.schools.join('、')),
    line('從哪天算新的一年', b.dates.join('；')),
    ...part('出處', b.cites),
    ...part('限制', b.limits),
  ].filter(Boolean);
}

// ── 封面

function cover(ctx, r, toc, tint) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, tint[0]);
  g.addColorStop(1, tint[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const mid = (str, y, size, weight, color) => {
    const b = para(ctx, str, { size, weight, color, width: CW - 60, center: true });
    return { h: b.h, draw: () => b.draw(M + 30, y) };
  };
  // 由下往上排：底下兩行、目錄、名字和生日；剩下的高度給羅盤，名字很長、目錄很多時羅盤自己縮小
  const half = Math.ceil(toc.length / 2);
  const rowH = 60;
  const listTop = H - 160 - half * rowH;
  const w = (CW - 60) / 2;
  let size = 96;
  for (; size > 56; size -= 4) {
    ctx.font = font(size, 700);
    if (ctx.measureText(r.name).width <= CW - 60) break;
  }
  const lines = [
    ...(r.name ? [[r.name, size, 700, C.nightText], ['命盤報告', 50, 600, C.nightGold]] : [['命盤報告', 96, 700, C.nightText]]),
    ...(r.chart ? [r.chart.born, r.chart.lunar, r.chart.sky] : [r.tags.join('・')]).map((s) => [s, 34, 400, C.nightSub]),
  ];
  const tall = lines.reduce((a, l) => a + mid(l[0], 0, ...l.slice(1)).h, 0);
  const nameTop = listTop - 50 - tall;
  const radius = Math.min(270, (nameTop - 100) / 2);
  const middle = nameTop / 2 + 8;
  // 星點位置固定：同一個人每次排出來都一樣；不撒在羅盤和字上
  ctx.fillStyle = C.nightText;
  for (let i = 0; i < 80; i += 1) {
    const [x, y] = [(i * 337) % W, (i * 211) % nameTop];
    if (Math.hypot(x - W / 2, y - middle) < radius + 30) continue;
    ctx.globalAlpha = 0.3 + (i % 4) * 0.15;
    ctx.beginPath();
    ctx.arc(x, y, (i % 3) * 0.7 + 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  compass(ctx, W / 2, middle, radius);
  sealMark(ctx, r.seal, W / 2, middle, radius * 0.72);
  let y = nameTop;
  for (const [str, ...style] of lines) {
    const b = mid(str, y, ...style);
    b.draw();
    y += b.h;
  }
  mid(r.say.cover, H - 134, 28, 400, C.nightText).draw();
  mid(r.footer, H - 84, 26, 400, C.nightSub).draw();

  // 目錄：兩欄，照頁碼由上往下、再換右邊
  return toc.map(({ title, page, y: to }, i) => {
    const x = M + (i < half ? 0 : w + 60);
    const at = listTop + (i % half) * rowH;
    ctx.font = font(36, 600);
    ctx.fillStyle = C.nightText;
    ctx.fillText(title, x, at + rowH / 2);
    const from = x + ctx.measureText(title).width + 16;
    const no = String(page + 1);
    const end = x + w - ctx.measureText(no).width;
    ctx.fillStyle = C.nightGold;
    ctx.fillText(no, end, at + rowH / 2);
    ctx.globalAlpha = 0.5;
    for (let d = from; d < end - 18; d += 14) ctx.fillRect(d, at + rowH / 2 + 8, 3, 3);
    ctx.globalAlpha = 1;
    return { x: x / W, y: at / H, w: w / W, h: rowH / H, page, to };
  });
}

// ── 分頁

/** 這一塊最少要多高才開得了頭：卡片是第一段（小標題要帶著下一列） */
function headOf(b) {
  if (!b.rows) return b.h;
  const n = b.rows.findIndex((r) => !r.keep) + 1;
  return heightOf(b.rows.slice(0, n || b.rows.length));
}

/**
 * @param {Array<{title:string, blocks:object[]}>} sections 一塊有兩種：{ h, draw } 不能拆；{ rows } 是一張可以拆成好幾頁的卡片。
 *   keep：要和下一塊的開頭在同一頁（章首）
 * @returns {{pages:Array<Array<{block:object, y:number}>>, starts:Array<{page:number, y:number}>}}
 */
function flow(ctx, sections) {
  const pages = [];
  let y = 0;
  const turn = () => {
    pages.push([]);
    y = 0;
  };
  const place = (block) => {
    pages[pages.length - 1].push({ block, y });
    y += block.h + GAP;
  };
  turn();
  const starts = sections.map(({ blocks }) => {
    if (y) y += CHAPTER_GAP - GAP;
    let start = null;
    blocks.forEach((b, i) => {
      const need = headOf(b) + (b.keep && blocks[i + 1] ? GAP + headOf(blocks[i + 1]) : 0);
      if (y && y + need > ROOM) turn();
      if (!start) start = { page: pages.length - 1, y };
      if (!b.rows) return place(b);
      let { rows } = b;
      while (rows.length) {
        let n = rows.length;
        while (n > 1 && y + heightOf(rows.slice(0, n)) > ROOM) n -= 1;
        // 只剩最後一列流到下一頁：多帶一列過去作伴
        if (n > 2 && n === rows.length - 1) n -= 1;
        while (n > 1 && n < rows.length && rows[n - 1].keep) n -= 1;
        place(rowsCard(ctx, rows.slice(0, n)));
        rows = rows.slice(n);
        if (rows.length) turn();
      }
      return null;
    });
    return start;
  });
  return { pages, starts };
}

/**
 * 一頁一頁畫。同一張畫布重複用：先把這一頁轉成圖檔，再要下一頁。
 * @param {object} r core/report.js 的 buildReport（匿名版沒有 chart、name 是空的）
 * @returns {Generator<{canvas:HTMLCanvasElement, title:string, links:Array<{x:number, y:number, w:number, h:number, page:number, to:number}>}>}
 *   links：封面目錄可以點的區塊，位置用佔整頁的比例；page 從 0 起，to 是那一頁的哪個高度
 */
export function* renderReport(r) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const tint = C.element[r.element];
  const { table, chart } = r;
  const front = [
    { title: '一頁看完', blocks: glanceBlocks(ctx, r, tint) },
    { title: '未來 10 年', blocks: [
      band(ctx, { title: '未來 10 年', more: [
        ...[table.best, table.worst].filter(Boolean).map((t) => nightLabel(ctx, t.word, t.years)),
        nightText(ctx, r.say.decade),
      ] }, tint),
      { rows: yearRows(ctx, r.decade) },
      { rows: guardRows(ctx, r.guard) },
    ] },
    ...r.chapters.map((c) => ({ title: c.title, blocks: chapterBlocks(ctx, c, tint) })),
  ];
  const words = { title: '叮嚀', blocks: [closingCard(ctx, r.closing, tint), luckyCard(ctx, r.lucky)] };
  const map = chart && { title: '命盤', blocks: [
    band(ctx, { title: '命盤' }, tint),
    chart.palaces ? stack([palaceGrid(ctx, chart, tint), palaceNote(ctx, chart, r.say.chart)], 10) : stack([baziCard(ctx, chart), note(ctx, r.say.chart)], 10),
    chart.naming && namingCard(ctx, chart.naming),
  ].filter(Boolean) };
  // 命盤一定要一整頁：前一章的最後一小段會自己佔一頁。叮嚀放命盤前面、後面各排一次，依據的小字再縮一點各排一次，
  // 挑頁數最少、沒有幾乎空白的頁的那一種（81 位虛構人物有 18 位會有一頁只印一行）
  const tries = (map ? [[map, words], [words, map]] : [[words]]).flatMap((mid) => [27, 25, 23].map((size) => {
    const sections = [...front, ...mid, { title: '依據與限制', blocks: [{ rows: basisRows(ctx, r.basis, r.say.basis, size) }] }];
    const laid = flow(ctx, sections);
    const thin = laid.pages.slice(0, -1).filter((page) => page.at(-1).y + page.at(-1).block.h < ROOM * 0.3);
    return { sections, ...laid, cost: laid.pages.length + thin.length * 0.5 };
  }));
  const { sections, pages, starts } = tries.reduce((a, b) => (b.cost < a.cost ? b : a));
  const reset = () => {
    // 改畫布大小會清掉前面的設定
    [canvas.width, canvas.height] = PIXELS;
    ctx.scale(SCALE, SCALE);
    ctx.textBaseline = 'middle';
  };
  reset();
  const toc = sections.map((s, i) => ({ title: s.title, page: starts[i].page + 1, y: Math.max(0, TOP + starts[i].y - 12) / H }));
  yield { canvas, title: r.title, links: cover(ctx, r, toc, tint) };
  for (const [i, page] of pages.entries()) {
    reset();
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    for (const { block, y } of page) block.draw(M, TOP + y);
    rule(ctx, M, H - 58, CW);
    ctx.font = font(26, 400);
    ctx.fillStyle = C.sub;
    ctx.fillText(r.title, M, H - 31);
    ctx.textAlign = 'right';
    ctx.fillText(`${i + 2}／${pages.length + 1}`, W - M, H - 31);
    ctx.textAlign = 'left';
    yield { canvas, title: `第 ${i + 2} 頁`, links: [] };
  }
}
