#!/usr/bin/env node
// 設計變數：css 裡寫死的字級、間距、動畫時長（V2 U12、M2）。CONSTRAINTS.md「寫死的字級／間距／動畫時長（css）」。
//
// 為什麼要擋：css/tokens.css 定了字級（--fs-*）、間距（--sp-*）、動畫時長（--dur-*）之後，新寫的樣式還是會順手寫 14px、0.3s，
// 過幾輪又回到二十幾種字級、時長，第一層和第二層的字也對不起來。
// 規則兩條：
// 1. 值剛好等於某個變數的，一律寫變數（14px 的字寫 var(--fs-note)、0.25s 寫 var(--dur-fast)）。tokens.css 加了新變數，
//    等於那個值的寫死值也要一起換掉。
// 2. 不在表上的值（舊的 11px、6px、0.45s…）數量不能比 CONSTRAINTS.md 的上限多：舊的分批換、不回頭要求一次換完，
//    換掉幾個就把上限往下調幾個。
// 另外擋兩種壞掉：用了 tokens.css 沒定義的變數（畫面會變回預設值、看不出錯），定義了卻沒人用的變數（死碼）。
// 沒人用的連顏色一起查（css、js、index.html 都沒有 var(--名字)）：換過一輪配色，最容易留下的就是舊的顏色名字。
// 不算的：0（沒有距離、沒有動畫）、≤ 0.01ms（減少動態時關掉動畫的寫法）、動畫延遲（animation-delay、簡寫裡第二個時間：
// 逐卡錯開的節奏不是時長）、百分比和 em 這類跟著別的東西變的單位、自訂變數的定義本身。
// 範圍：css/*.css。JS 裡的 style、SVG 的 font-size 屬性不在這裡（docs/DECISIONS.md 2026-12-20 V2 第 3 輪 3B）。
//
// 用法：node scripts/design-tokens.mjs（npm run check:tokens）
// 結束碼：0 通過、1 有該寫變數卻寫死的值或超過上限、2 沒辦法檢查（讀不到上限或 tokens.css 的變數）。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const KINDS = { fs: '字級', sp: '間距', dur: '動畫時長' };
/** CONSTRAINTS.md 的列名 */
export const LABELS = { fs: '寫死的字級（css）', sp: '寫死的間距（css）', dur: '寫死的動畫時長（css）' };

/** 拿掉註解但保留位置（行號、位移照舊） */
const strip = (t) => String(t).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
const round = (n) => Math.round(n * 1000) / 1000;
/** 位移 → 行號 */
function lineIndex(bare) {
  const breaks = [...bare.matchAll(/\n/g)].map((m) => m.index);
  return (i) => { let lo = 0; let hi = breaks.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (breaks[mid] < i) lo = mid + 1; else hi = mid; } return lo + 1; };
}
const toMs = (num, unit) => round(Number(num) * (unit === 's' ? 1000 : 1));

/** tokens.css 的三組變數：{ fs: Map(px → 變數名), sp: Map(px → 變數名), dur: Map(ms → 變數名) } */
export function scaleOf(tokensCss) {
  const scale = { fs: new Map(), sp: new Map(), dur: new Map() };
  for (const m of strip(tokensCss).matchAll(/(--(fs|sp|dur)-[a-z0-9-]+)\s*:\s*(\d*\.?\d+)(px|ms|s)\s*;/g)) {
    const [, name, kind, num, unit] = m;
    const want = kind === 'dur' ? unit !== 'px' : unit === 'px';
    if (want) scale[kind].set(kind === 'dur' ? toMs(num, unit) : round(Number(num)), name);
  }
  for (const k of Object.keys(scale)) {
    if (!scale[k].size) throw new Error(`css/tokens.css 找不到${KINDS[k]}變數（--${k}-…）。`);
  }
  return scale;
}

/** 在最外層（不在括號裡）照分隔字元切開，回傳 [起點, 終點] */
function splitTop(s, isSep) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && isSep(c)) { out.push([start, i]); start = i + 1; }
  }
  out.push([start, s.length]);
  return out.filter(([a, b]) => s.slice(a, b).trim());
}

const DECL = /(^|[;{\s])(font-size|font|padding(?:-[a-z]+)*|margin(?:-[a-z]+)*|gap|row-gap|column-gap|animation(?:-duration)?|transition(?:-duration)?)\s*:\s*([^;{}]+)/g;
const kindOf = (prop) => (prop.startsWith('font') ? 'fs' : /^(padding|margin|gap|row-gap|column-gap)/.test(prop) ? 'sp' : 'dur');
// 前面是 / 的是 font 簡寫裡的行高，不是字級
const PX = /(?<![\w.#/-])(-?\d*\.?\d+)px\b/g;
const TIME = /(?<![\w.#-])(\d*\.?\d+)(ms|s)\b/g;

/**
 * 一個 css 檔裡寫死的值：[{ kind, value（原字）, n（px 或 ms）, line, index, length, token（剛好等於的變數，沒有是 null） }]
 * index／length 是在原檔的位置（換成變數的一次性工具和錯誤訊息用）。
 */
export function hardcoded(css, scale) {
  const bare = strip(css);
  const lineAt = lineIndex(bare);
  const out = [];
  const push = (kind, value, n, index) => out.push({ kind, value, n, index, length: value.length, line: lineAt(index), token: scale[kind].get(n) || null });
  for (const m of bare.matchAll(DECL)) {
    const prop = m[2];
    const value = m[3];
    const at = m.index + m[0].length - value.length;
    const kind = kindOf(prop);
    if (kind !== 'dur') {
      for (const p of value.matchAll(PX)) {
        const n = round(Number(p[1]));
        if (n !== 0) push(kind, p[0], n, at + p.index);
      }
      continue;
    }
    // 動畫：逗號分開的每一組裡，第一個「時間」是長度、第二個是延遲（CSS 規格）。
    // 時間可能寫成 0.3s、var(--dur-fast)、var(--tw, 3s)、calc(…)；裡面的寫死值都算。
    for (const [a, b] of splitTop(value, (c) => c === ',')) {
      const item = value.slice(a, b);
      const parts = splitTop(item, (c) => /\s/.test(c)).map(([x, y]) => ({ x: a + x, s: item.slice(x, y) }));
      const dur = parts.find((p) => /--dur-/.test(p.s) || new RegExp(TIME.source).test(p.s));
      if (!dur) continue;
      for (const t of dur.s.matchAll(TIME)) {
        const n = toMs(t[1], t[2]);
        if (n > 0.01) push('dur', t[0], n, at + dur.x + t.index);
      }
    }
  }
  return out;
}

/** tokens.css 定義的字級、間距、時長變數名稱（不管值怎麼寫，clamp() 也算） */
export function tokenNames(tokensCss) {
  return new Set([...strip(tokensCss).matchAll(/(--(?:fs|sp|dur)-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
}

/** 一個 css 檔用到的字級、間距、時長變數：[{ name, line }] */
export function tokenRefs(css) {
  const bare = strip(css);
  const lineAt = lineIndex(bare);
  return [...bare.matchAll(/var\(\s*(--(?:fs|sp|dur)-[a-z0-9-]+)/g)].map((m) => ({ name: m[1], line: lineAt(m.index) }));
}

/** tokens.css 裡（不只字級、間距、時長，顏色也算）sources 都沒有用到的變數 */
export function deadTokens(tokensCss, sources) {
  const used = new Set(sources.flatMap((t) => [...strip(t).matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map((m) => m[1])));
  return [...strip(tokensCss).matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]).filter((n) => !used.has(n));
}

/** CONSTRAINTS.md 的上限：「| 寫死的字級（css） | …≤ 數字 個 |」 */
export function limitsOf(text) {
  const lim = {};
  for (const [k, label] of Object.entries(LABELS)) {
    const row = String(text).split('\n').find((l) => l.trim().startsWith(`| ${label} |`));
    const m = row && row.split('|')[2].match(/≤\s*(\d+)/);
    if (!m) throw new Error(`CONSTRAINTS.md 找不到「${label}」的上限（要寫成「| ${label} | … ≤ 數字 個 |」）。`);
    lim[k] = Number(m[1]);
  }
  return lim;
}

/**
 * 和規則比：回傳要說的問題（空陣列＝通過）。found：[{ file, ...hardcoded() 的一筆 }]；
 * refs：[{ file, name, line }] 用到的變數；defined：tokens.css 定義的變數名稱（沒給就不查定義）；dead：deadTokens() 找到的
 */
export function judge(found, lim, { refs = [], defined = null, dead = [] } = {}) {
  const problems = [];
  const unused = new Set(dead);
  if (defined) {
    const missing = refs.filter((r) => !defined.has(r.name));
    if (missing.length) {
      problems.push(`用了 css/tokens.css 沒定義的變數（畫面上會變回預設值）：\n`
        + missing.slice(0, 20).map((r) => `  ${r.file}:${r.line}  var(${r.name})`).join('\n'));
    }
    const used = new Set(refs.map((r) => r.name));
    for (const n of defined) if (!used.has(n)) unused.add(n);
  }
  if (unused.size) problems.push(`css/tokens.css 定義了沒有人用的變數：${[...unused].join('、')}（沒用到就拿掉，用到再加）。`);
  const onScale = found.filter((f) => f.token);
  if (onScale.length) {
    problems.push(`有 ${onScale.length} 個值剛好等於設計變數卻寫死，改寫成變數：\n`
      + onScale.slice(0, 20).map((f) => `  ${f.file}:${f.line}  ${f.value} → var(${f.token})`).join('\n')
      + (onScale.length > 20 ? `\n  …還有 ${onScale.length - 20} 個` : ''));
  }
  for (const k of Object.keys(LABELS)) {
    const n = found.filter((f) => f.kind === k && !f.token).length;
    if (n > lim[k]) {
      problems.push(`${KINDS[k]}寫死的值有 ${n} 個，比上限 ${lim[k]} 個多 ${n - lim[k]} 個：新寫的樣式要用 css/tokens.css 的變數`
        + `（不在表上的值先想能不能改用表上最接近的）。不要調高上限；真的要調，先問使用者。`);
    }
  }
  return problems;
}

/** css/ 底下每個檔的寫死值、用到的變數，tokens.css 定義的變數，和整個前端都沒人用的變數 */
export function scan(root) {
  const dir = join(root, 'css');
  const tokens = readFileSync(join(dir, 'tokens.css'), 'utf8');
  const scale = scaleOf(tokens);
  const found = [];
  const refs = [];
  const sources = [readFileSync(join(root, 'index.html'), 'utf8')];
  for (const f of readdirSync(join(root, 'js'), { recursive: true })) if (f.endsWith('.js')) sources.push(readFileSync(join(root, 'js', f), 'utf8'));
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.css')).sort()) {
    const css = readFileSync(join(dir, f), 'utf8');
    sources.push(css);
    for (const h of hardcoded(css, scale)) found.push({ file: `css/${f}`, ...h });
    for (const r of tokenRefs(css)) refs.push({ file: `css/${f}`, ...r });
  }
  return { found, refs, defined: tokenNames(tokens), dead: deadTokens(tokens, sources) };
}

function main() {
  let lim;
  let res;
  try {
    lim = limitsOf(readFileSync(join(ROOT, 'CONSTRAINTS.md'), 'utf8'));
    res = scan(ROOT);
  } catch (e) {
    console.error(`design-tokens：沒辦法檢查——${e.message}`);
    process.exit(2);
  }
  const { found } = res;
  const count = (k) => found.filter((f) => f.kind === k && !f.token).length;
  console.log(`design-tokens：css 寫死的值（不在變數表上）字級 ${count('fs')} 個（上限 ${lim.fs}）、間距 ${count('sp')} 個（上限 ${lim.sp}）、`
    + `動畫時長 ${count('dur')} 個（上限 ${lim.dur}）；剛好等於變數卻寫死的 ${found.filter((f) => f.token).length} 個。`);
  const problems = judge(found, lim, res);
  if (problems.length) {
    for (const p of problems) console.error(`design-tokens：${p}`);
    process.exit(1);
  }
  const room = Object.keys(LABELS).filter((k) => count(k) < lim[k]);
  if (room.length) console.log(`design-tokens：${room.map((k) => `${KINDS[k]}比上限少 ${lim[k] - count(k)} 個`).join('、')}，可以把 CONSTRAINTS.md 的上限往下調。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
