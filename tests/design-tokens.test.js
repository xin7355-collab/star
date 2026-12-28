// scripts/design-tokens.mjs（css 寫死的字級、間距、動畫時長）的離線測試。
// 要確認：剛好等於設計變數的寫死值一定被抓到並指出該寫哪個變數；不在表上的照類別數；
// 不該算的不算（註解、變數定義、0、減少動態的 0.01ms、動畫延遲、font 簡寫的行高、相對單位）；上限讀得到；
// 用了沒定義的變數、定義了沒人用的變數（顏色也算）會被抓到；實際的 App 通過；分享圖卡的顏色和 tokens.css 同一套。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaleOf, hardcoded, tokenNames, tokenRefs, deadTokens, limitsOf, judge, scan, LABELS } from '../scripts/design-tokens.mjs';
import { BODYGRAPH, LEVEL, POSTER } from '../js/ui/palette.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TOKENS = ':root { --fs-note: 14px; --fs-min: 12px; --sp-2: 8px; --sp-card: 14px; --dur-fast: 250ms; --dur-reveal: 1.2s; --radius: 20px; }';
const scale = scaleOf(TOKENS);
const pick = (css) => hardcoded(css, scale).map((h) => `${h.kind}:${h.value}${h.token ? `→${h.token}` : ''}`);

test('變數表：三組都讀得到，時間換成毫秒比（1.2s＝1200ms），不相干的變數不算；少一組就說清楚', () => {
  assert.equal(scale.fs.get(14), '--fs-note');
  assert.equal(scale.sp.get(14), '--sp-card', '同一個 14px，字級和間距各對各的變數');
  assert.equal(scale.dur.get(1200), '--dur-reveal');
  assert.equal(scale.sp.get(20), undefined, '--radius 不是間距');
  assert.throws(() => scaleOf(':root { --fs-min: 12px; --sp-1: 4px; }'), /找不到動畫時長變數（--dur-…）/);
});

test('字級：剛好在表上的指出該寫哪個變數；不在表上的照算；max() 裡的、font 簡寫的也算，行高不算', () => {
  assert.deepEqual(pick('.a { font-size: 14px; } .b { font-size: 11px; }'), ['fs:14px→--fs-note', 'fs:11px']);
  assert.deepEqual(pick('.c { font-size: max(12px, calc(var(--h, 90px) * 0.17)); }'), ['fs:12px→--fs-min', 'fs:90px']);
  assert.deepEqual(pick('.d { font: 700 11px system-ui, sans-serif; } .e { font: 600 14px/16px serif; }'), ['fs:11px', 'fs:14px→--fs-note']);
  assert.deepEqual(pick('.f { font-size: var(--fs-note); font-size: 1.1em; font-size: 90%; font-family: x; font-weight: 700; }'), []);
});

test('間距：padding、margin、gap 各種寫法；0、auto、百分比不算；負的不算在表上', () => {
  assert.deepEqual(pick('.a { padding: 6px 8px 0; margin: 0 auto; gap: 8px 14px; }'), ['sp:6px', 'sp:8px→--sp-2', 'sp:8px→--sp-2', 'sp:14px→--sp-card']);
  assert.deepEqual(pick('.b { padding-inline-start: 8px; margin-top: -8px; row-gap: 2%; column-gap: 3px; }'), ['sp:8px→--sp-2', 'sp:-8px', 'sp:3px']);
  assert.deepEqual(pick('.c { padding: calc(8px + var(--safe-b)) var(--sp-2); margin: 0px; }'), ['sp:8px→--sp-2']);
  // 寬高、定位、圓角、捲動留白不是間距
  assert.deepEqual(pick('.d { width: 8px; top: 8px; border-radius: 8px; scroll-padding-top: 72px; grid-template-columns: 92px 1fr; }'), []);
});

test('動畫時長：每一組第一個時間才是長度（第二個是延遲）；ms 和 s 一樣比；0、0.01ms、延遲屬性、括號裡的逗號都不會算錯', () => {
  assert.deepEqual(pick('.a { animation: rise 0.25s var(--ease-out) 0.1s both; }'), ['dur:0.25s→--dur-fast']);
  assert.deepEqual(pick('.b { transition: transform 250ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s; }'), ['dur:250ms→--dur-fast', 'dur:0.2s']);
  assert.deepEqual(pick('.c { transition: visibility 0s linear 0.25s; animation-duration: 0.01ms !important; }'), [], '0 和減少動態不算，0.25s 是延遲');
  assert.deepEqual(pick('.d { animation-delay: calc(var(--i, 0) * 90ms); transition-delay: 0.3s; }'), [], '延遲不算');
  assert.deepEqual(pick('.e { animation: x var(--dur-fast) var(--ease-out) 0.4s both; }'), [], '長度已經是變數，後面的 0.4s 是延遲');
  assert.deepEqual(pick('.f { animation: tw var(--tw, 3s) ease-in-out var(--td, 0s) infinite; }'), ['dur:3s'], '變數的備用值也是寫死的長度');
  assert.deepEqual(pick('.g { transition-duration: 1.2s, 300ms; animation: spin2s 0.5s; }'), ['dur:1.2s→--dur-reveal', 'dur:300ms', 'dur:0.5s']);
});

test('註解、自訂變數的定義、選擇器和 @media 裡的數字不算；行號指得到原檔', () => {
  const css = '/* font-size: 14px; padding: 8px; */\n:root { --fs-x: 14px; --pad: 8px; }\n@media (max-width: 480px) {\n  .a:hover { padding: 8px; }\n}';
  const found = hardcoded(css, scale);
  assert.equal(found.length, 1);
  assert.equal(found[0].line, 4);
  assert.equal(css.slice(found[0].index, found[0].index + found[0].length), '8px', '位置對得上原文（換成變數時用）');
});

test('上限讀得到；寫錯格式時說清楚要怎麼寫', () => {
  const doc = Object.values(LABELS).map((l, i) => `| ${l} | 剛好等於設計變數的寫變數；其他 ≤ ${i + 1}0 個 | x | CI |`).join('\n');
  assert.deepEqual(limitsOf(doc), { fs: 10, sp: 20, dur: 30 });
  assert.throws(() => limitsOf(doc.replace('≤ 20', '20')), /找不到「寫死的間距（css）」的上限/);
});

test('判斷：剛好在表上的寫死值一個就擋（列出檔案、行號、該寫的變數）；不在表上的超過上限才擋', () => {
  const lim = { fs: 1, sp: 1, dur: 1 };
  const at = (kind, value, token = null) => ({ file: 'css/x.css', line: 3, kind, value, token });
  assert.deepEqual(judge([at('fs', '11px'), at('sp', '6px'), at('dur', '0.3s')], lim), [], '剛好等於上限：過');
  const onScale = judge([at('fs', '14px', '--fs-note')], lim);
  assert.equal(onScale.length, 1);
  assert.match(onScale[0], /1 個值剛好等於設計變數卻寫死/);
  assert.match(onScale[0], /css\/x\.css:3 {2}14px → var\(--fs-note\)/);
  const over = judge([at('sp', '6px'), at('sp', '10px')], lim);
  assert.equal(over.length, 1);
  assert.match(over[0], /間距寫死的值有 2 個，比上限 1 個多 1 個/);
  assert.match(over[0], /不要調高上限/);
  const many = judge(Array.from({ length: 23 }, () => at('sp', '8px', '--sp-2')), lim)[0];
  assert.match(many, /…還有 3 個/, '太多時只列前 20 個');
});

test('變數定義：用了沒定義的（畫面會變回預設值）列出位置；定義了沒人用的（死碼）列出名字', () => {
  const defined = tokenNames(':root { --fs-display: clamp(28px, 8vw, 36px); --sp-2: 8px; /* --sp-9: 1px; */ --space: 3px; }');
  assert.deepEqual([...defined], ['--fs-display', '--sp-2'], '不管值怎麼寫都算定義；註解和別的變數不算');
  const refs = tokenRefs('.a {\n  gap: var(--sp-2);\n  /* var(--fs-gone) */\n  font-size: calc(var( --fs-big) + 1px);\n}').map((r) => ({ file: 'css/x.css', ...r }));
  assert.deepEqual(refs.map((r) => `${r.name}@${r.line}`), ['--sp-2@2', '--fs-big@4']);
  const lim = { fs: 9, sp: 9, dur: 9 };
  const problems = judge([], lim, { refs, defined });
  assert.equal(problems.length, 2);
  assert.match(problems[0], /沒定義的變數[\s\S]*css\/x\.css:4 {2}var\(--fs-big\)/);
  assert.match(problems[1], /沒有人用的變數：--fs-display（沒用到就拿掉/);
  assert.deepEqual(judge([], lim, { refs: refs.slice(0, 1), defined: new Set(['--sp-2']) }), []);
});

test('沒人用的變數連顏色一起查：css、js 都沒有 var(--名字) 才算；只在註解裡提到的不算有用；字級同時被兩邊查到只報一次', () => {
  const tokens = ':root { --gold: #e9c46a; --accent: #e9c46a; --lucky-wood: #5bbf7a; --glyph-2: #161d45; }';
  assert.deepEqual(deadTokens(tokens, ['.a { color: var(--gold); } /* var(--accent) */', "const c = { css: 'var(--lucky-wood)' };"]), ['--accent', '--glyph-2']);
  const lim = { fs: 9, sp: 9, dur: 9 };
  const problems = judge([], lim, { defined: new Set(['--fs-big']), dead: ['--accent', '--fs-big'] });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /沒有人用的變數：--accent、--fs-big（/);
});

test('分享圖卡的顏色（js/ui/palette.js，Canvas 讀不到 css 變數）和 css/tokens.css 同一套：改主題時兩邊一起改', () => {
  const css = readFileSync(join(ROOT, 'css/tokens.css'), 'utf8');
  const token = (name) => css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6});`))?.[1];
  assert.deepEqual(LEVEL, { high: token('--c-positive'), mid: token('--c-caution'), low: token('--c-low'), poor: token('--c-risk') });
  const { bgTop, text, muted, accent } = POSTER;
  assert.deepEqual({ bgTop, text, muted, accent }, { bgTop: token('--bg'), text: token('--text'), muted: token('--muted'), accent: token('--gold') });
  // 人體圖：圖卡和畫面上那張同色（css/bodygraph.css 用的就是這幾個變數）
  const USED = {
    person: '--text', design: '--fate-red', day: '--illo-mid', track: '--illo-lo', open: '--card-2', edge: '--illo-mid',
    gold: '--gold', goldEdge: '--gold-2', ink: '--on-accent', gate: '--card', both: '--c-risk-bg',
  };
  assert.deepEqual(BODYGRAPH, Object.fromEntries(Object.entries(USED).map(([k, name]) => [k, token(name)])));
  const map = readFileSync(join(ROOT, 'css/bodygraph.css'), 'utf8');
  for (const name of Object.values(USED)) assert.ok(map.includes(`var(${name})`), `css/bodygraph.css 沒有用到 ${name}：畫面換色了，圖卡要一起換`);
});

test('實際的 App：css 沒有剛好在表上卻寫死的值，三類都沒超過 CONSTRAINTS.md 的上限；用到的變數都有定義、定義的都有人用', () => {
  const res = scan(ROOT);
  const lim = limitsOf(readFileSync(join(ROOT, 'CONSTRAINTS.md'), 'utf8'));
  assert.deepEqual(judge(res.found, lim, res), []);
  assert.ok(res.found.length > 100 && res.refs.length > 100, '真的有掃到 css（不是讀到空的）');
});
