// 「一張圖看完」畫得對不對（js/ui/overview-poster.js、圖卡共用的換行 js/ui/poster.js）。離線可跑，用假的畫布記下每一段字畫在哪。
// 為什麼要量：圖存進相簿就改不了；字疊在一起、超出邊界、顏色太淡，都要有人看到圖才會發現。真的瀏覽器裡的樣子由 tests/e2e 看。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAPER } from '../js/ui/palette.js';
import { crowd } from './helpers/people.js';
import { overviewOf, WHO } from './helpers/overview.js';

const DEC = { y: 2026, m: 12, d: 27 };
const JUN = { y: 2026, m: 6, d: 15 };

/** 字寬：中文字、全形標點一個字身，英數字約 0.6、空格 0.3（蘋方、思源黑體都差不多） */
const em = (c) => (c === ' ' ? 0.3 : /[\x21-\x7e–]/.test(c) ? 0.6 : 1);
const sizeOf = (font) => Number(font.match(/(\d+(?:\.\d+)?)px/)[1]);

/** 假的 2D 畫布：只記 fillText 和目前的位移（印章、羅盤是移到中心再畫） */
function fakeContext(log) {
  const stack = [];
  let [dx, dy] = [0, 0];
  const noop = () => {};
  const ctx = {
    font: '10px x', textAlign: 'left', fillStyle: '',
    measureText: (s) => ({ width: [...s].reduce((a, c) => a + em(c), 0) * sizeOf(ctx.font) }),
    save: () => stack.push([dx, dy]),
    restore: () => { [dx, dy] = stack.pop(); },
    translate: (x, y) => { dx += x; dy += y; },
    fillText(text, x, y) {
      const size = sizeOf(ctx.font);
      const w = ctx.measureText(text).width;
      const left = dx + x - (ctx.textAlign === 'center' ? w / 2 : ctx.textAlign === 'right' ? w : 0);
      // 行尾的標點只佔左半格：凸出去的那半個字是空的（wrapLines 故意讓它凸出去）
      const right = left + w - (/[、，。；：！？）」』》]$/.test(text) ? size / 2 : 0);
      log.push({ text, size, left, right, y: dy + y });
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return new Proxy(ctx, { get: (t, k) => (k in t ? t[k] : noop) });
}
globalThis.document = {
  createElement() {
    const log = [];
    return { width: 0, height: 0, log, getContext: () => fakeContext(log) };
  },
};
const { renderOverview } = await import('../js/ui/overview-poster.js');
const { wrapLines } = await import('../js/ui/poster.js');

const long = { name: '王小明的弟弟阿哲（住板橋）', fullName: '歐陽小明' };
const cases = [
  ...Object.entries(WHO).map(([who, p]) => [who, p, DEC]),
  ['名字很長', { ...WHO.王小明, ...long }, JUN],
  ['英文名字很長', { ...WHO.林小美, name: 'Alexandria-Montgomery-Wellington-III', fullName: '' }, DEC],
  ...Array.from({ length: 72 }, (_, k) => [`第 ${k} 位`, { name: '某某某', ...crowd(k), fullName: k % 2 ? '王小明' : '' }, k % 3 ? DEC : JUN]),
];
const drawn = [];
for (const [at, p, today] of cases) {
  const { spec, anon } = await overviewOf(p, today);
  for (const [kind, s] of [['', spec], ['（匿名）', anon]]) for (const { title, canvas } of renderOverview(s)) drawn.push({ at: `${at}${kind}・${title}`, title, canvas, spec: s });
}

test('每一段字都在畫布裡、不小於 22px、互不相疊', () => {
  for (const { at, canvas } of drawn) {
    assert.equal(canvas.width, 1080, at);
    const texts = canvas.log;
    assert.ok(texts.length > 30, `${at}：沒畫到字`);
    for (const t of texts) {
      assert.ok(t.left >= 0 && t.right <= 1080, `${at}：「${t.text}」超出左右（${Math.round(t.left)}～${Math.round(t.right)}）`);
      assert.ok(t.y - t.size / 2 >= 0 && t.y + t.size / 2 <= canvas.height, `${at}：「${t.text}」超出上下`);
      assert.ok(t.size >= 22, `${at}：「${t.text}」只有 ${t.size}px，手機上看不清楚`);
    }
    for (const [i, a] of texts.entries()) {
      for (const b of texts.slice(i + 1)) {
        // 蓋住小的那一塊一成以上才算疊：字身四周本來就有留白，四柱那一格右下角的「金」會貼著大字的角
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const small = Math.min((a.right - a.left) * a.size, (b.right - b.left) * b.size);
        const high = Math.min(a.y + a.size / 2, b.y + b.size / 2) - Math.max(a.y - a.size / 2, b.y - b.size / 2);
        if (w > 0 && high > 0) assert.ok((w * high) / small < 0.1, `${at}：「${a.text}」和「${b.text}」疊在一起`);
      }
    }
  }
});

test('兩張圖：重點一張、命盤一張；匿名只有重點；長度在手機看得完的範圍（iPhone 畫布上限也不會碰到）', () => {
  for (const { at, title, canvas, spec } of drawn) {
    // 寬 1080 在 390 寬的手機上，一屏約 1840px 高：重點不超過兩屏，兩張都離 iOS 的畫布面積上限（1677 萬像素）很遠
    assert.ok(canvas.height <= 3700, `${at}：${canvas.height}px 太長`);
    assert.ok(title === spec.title || title === spec.chart.title, at);
  }
  const of = (who) => drawn.filter((x) => x.at.startsWith(who));
  assert.deepEqual(of('王小明').map((x) => x.title), ['王小明的命盤重點', '王小明的命盤', '命盤重點']);
});

test('圖上的字就是資料裡的字：一個字都沒有少（換行不會吃掉字，欄位不會漏畫）', () => {
  for (const { at, title, canvas, spec } of drawn) {
    const all = canvas.log.map((t) => t.text).join('').replace(/\s/g, '');
    const has = (t) => assert.ok(all.includes(String(t).replace(/\s/g, '')), `${at}：圖上沒有「${t}」`);
    has(title);
    if (title === spec.title) {
      [...spec.tags, ...spec.traits, spec.closing, spec.table.note, spec.gap, spec.footer].forEach(has);
      for (const a of spec.areas) [a.label, a.text].forEach(has);
      for (const y of spec.years) [y.label, y.level, y.text, y.chance, y.care].forEach(has);
      for (const l of spec.lucky) [l.label, l.value].forEach(has);
      for (const [i, y] of spec.table.years.entries()) has(`${y.year}（${y.age}歲）${spec.table.rows.map((r) => r.cells[i].text).join('')}`);
      if (spec.traits.length) [spec.fit, spec.lesson, spec.fix].forEach(has);
      else has(spec.traitText);
    } else {
      const { chart } = spec;
      [chart.born, chart.lunar, chart.sky].forEach(has);
      for (const p of chart.pillars) if (p.gan) [`${p.gan}${p.ganWx}`, `${p.zhi}${p.zhiWx}`].forEach(has);
      for (const p of chart.palaces || []) [`${p.name}${p.body ? '身' : ''}${p.short}`, ...p.major.map((s) => s.name + s.mark), ...p.minor.map((s) => s.name + s.mark), `${p.gz}${p.ages}歲`].forEach(has);
      if (chart.naming) [chart.naming.verdict, chart.naming.advice, ...chart.naming.grids.map((g) => `${g.key}${g.value}${g.wx}・${g.grade}`)].forEach(has);
    }
  }
});

test('換行：年份歲數、詞不拆開，行首沒有標點、行尾沒有開括號，最後一行不會只剩一兩個字', () => {
  const ctx = fakeContext([]);
  ctx.font = '400 36px x';
  const say = [
    '趁現在多存糧：2028 年（38 歲）起要開始守。',
    '命中帶貴人星，遇到難關常有人出手；帶資源、帶機會給你的人是最大的助力，這種人要主動去找。',
    '保養重點是「火」（心臟、睡眠）：情緒別悶著，規律運動，睡前少滑手機。',
    '2027（37 歲）、2029（39 歲）、2034（44 歲）',
    '1990 年 8 月 15 日 06:20（推測）',
  ];
  for (const t of say) {
    for (let w = 330; w <= 1000; w += 7) {
      const lines = wrapLines(ctx, t, w);
      const at = `${w}px：${lines.join('／')}`;
      assert.equal(lines.join('').replace(/\s/g, ''), t.replace(/\s/g, ''), `${at} 吃掉字`);
      for (const l of lines) {
        assert.doesNotMatch(l, /^[、，。；：！？）」』》]/, at);
        assert.doesNotMatch(l, /[「『（《]$/, at);
        assert.ok(ctx.measureText(l).width <= w + 18, `${at} 太寬`);
      }
      // 每一個「2028 年（38 歲）」「2027（37 歲）」都完整留在同一行；「身體」「手機」這種詞也是
      for (const unit of t.match(/\d{4}(?: 年)?（\d+ 歲）|身體|手機|貴人|運動|15 日|06:20/g)) assert.ok(lines.some((l) => l.includes(unit)), `${at} 把「${unit}」拆開`);
    }
  }
  // 最後一行太短就縮窄一點，讓上一行的字下來陪它；行數不會變多
  const tail = wrapLines(ctx, '規律運動、早點睡覺、少滑手機，身體自然會變好的。', 36 * 22);
  assert.equal(tail.length, 2, tail.join('／'));
  assert.ok([...tail[1]].length >= 5, `最後一行太短：${tail.join('／')}`);
  // 第一行讓出標籤的位置（「留意　」），第二行回到最左邊
  const led = wrapLines(ctx, '意外與出門安全、身體健康、家人與住所、錢財', 360, 108);
  assert.ok(ctx.measureText(led[0]).width <= 360 - 108 + 18 && ctx.measureText(led[1]).width > 360 - 108, led.join('／'));
  // 比一整行還寬的英文名字：逐字拆，不會整串畫到外面
  const name = wrapLines(ctx, 'Alexandria-Montgomery-Wellington', 200);
  assert.ok(name.length > 2 && name.every((l) => ctx.measureText(l).width <= 200), name.join('／'));
  assert.deepEqual(wrapLines(ctx, '', 300), []);
});

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
test('文字和底色的對比都有 4.5:1 以上（頁首的漸層兩端都算）；五行那五塊大字 3:1 以上', () => {
  const C = PAPER;
  const pairs = [
    ...['ink', 'sub', 'goldInk', 'seal'].map((k) => [k, C[k], C.card]),
    ...['ink', 'sub', 'seal'].map((k) => [`${k}（命宮那一格）`, C[k], C.tone[0].fill]),
    ['頁尾', C.sub, C.bg],
    ...C.night.flatMap((bg) => [['nightText', C.nightText, bg], ['nightGold', C.nightGold, bg], ['nightSub', C.nightSub, bg]]),
    ['印章', C.sealText, C.seal],
    ...Object.entries(C.tone).flatMap(([k, t]) => [[`格子 ${k}`, t.ink, t.fill], [`大字 ${k}`, t.word, C.card]]),
  ];
  for (const [name, a, b] of pairs) assert.ok(contrast(a, b) >= 4.5, `${name}：${a} 在 ${b} 上只有 ${contrast(a, b).toFixed(2)}`);
  for (const [wx, bg] of Object.entries(C.wx)) assert.ok(contrast(C.wxInk[wx], bg) >= 3, `${wx}：${contrast(C.wxInk[wx], bg).toFixed(2)}`);
});
