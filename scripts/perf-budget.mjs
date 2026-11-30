#!/usr/bin/env node
// 效能預算：第一次打開 App 要下載多少（gzip 後）。CONSTRAINTS.md「首次開啟下載量（gzip）」。
//
// 為什麼量這個、不量時間：雲端 CI 的機器快慢不一，量「幾毫秒畫出來」每次差很多，當門檻只會一直誤報；
// 下載量由 index.html 宣告的檔案決定（樣式表、modulepreload 預載清單、入口程式、manifest），同一份程式每次算都一樣。
// 它擋的是真正會讓手機變慢的退步：不小心把大函式庫（紫微、手部模型）改成一開始就載入、預載清單多拉進一大串模組。
// 用 Node 內建的 zlib 算 gzip（和網站實際壓縮的大小接近，當作比較基準用）。
//
// 用法：node scripts/perf-budget.mjs（npm run check:perf）
// 結束碼：0 在預算內、1 超過、2 沒辦法算（讀不到預算、index.html 宣告的檔案不存在）。
import { readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** index.html 第一次打開就會下載的檔案（相對路徑，不重複；index.html 自己另外算） */
export function firstLoadFiles(html) {
  const out = [];
  for (const m of String(html).matchAll(/<(link|script)\b[^>]*>/g)) {
    const tag = m[0];
    const eager = m[1] === 'script' ? /type="module"/.test(tag) : /rel="(stylesheet|modulepreload|manifest)"/.test(tag);
    const ref = tag.match(/\b(?:href|src)="(?:\.\/)?([^"#?]+)"/);
    if (eager && ref && !/^[a-z]+:/i.test(ref[1]) && !out.includes(ref[1])) out.push(ref[1]);
  }
  return out;
}

/** CONSTRAINTS.md 的預算：「| 首次開啟下載量（gzip） | ≤ 數字 KB |」 */
export function budgetOf(text) {
  const row = String(text).split('\n').find((l) => l.trim().startsWith('| 首次開啟下載量（gzip） |'));
  const m = row && row.split('|')[2].match(/≤\s*(\d+(?:\.\d+)?)\s*KB/);
  if (!m) throw new Error('CONSTRAINTS.md 找不到「首次開啟下載量（gzip）」的預算（要寫成「| 首次開啟下載量（gzip） | ≤ 數字 KB |」）。');
  return Number(m[1]);
}

/** 算每個檔案 gzip 後的大小（KB）；不存在的檔案列在 missing */
export function measure(root, files) {
  const rows = [];
  const missing = [];
  for (const f of files) {
    const p = join(root, f);
    if (!existsSync(p)) { missing.push(f); continue; }
    rows.push({ file: f, kb: gzipSync(readFileSync(p)).length / 1024 });
  }
  rows.sort((a, b) => b.kb - a.kb);
  return { rows, missing, total: rows.reduce((a, r) => a + r.kb, 0) };
}

function main() {
  let budget;
  try { budget = budgetOf(readFileSync(join(ROOT, 'CONSTRAINTS.md'), 'utf8')); } catch (e) {
    console.error(`perf-budget：沒辦法算——${e.message}`);
    process.exit(2);
  }
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const res = measure(ROOT, ['index.html', ...firstLoadFiles(html)]);
  if (res.missing.length) {
    console.error(`perf-budget：index.html 宣告了不存在的檔案（打開 App 會壞掉）：${res.missing.join('、')}。改了檔名的話跑 node scripts/gen-preload.mjs。`);
    process.exit(2);
  }
  const kb = (n) => n.toFixed(1);
  console.log(`perf-budget：第一次打開要下載 ${res.rows.length} 個檔、gzip 後 ${kb(res.total)}KB（預算 ${budget}KB）。最大的幾個：`);
  for (const r of res.rows.slice(0, 6)) console.log(`  ${kb(r.kb).padStart(6)}KB  ${r.file}`);
  if (res.total > budget) {
    console.error(`perf-budget：超過預算 ${kb(res.total - budget)}KB。先找出是哪個檔變大或多被預載（用到才載入的模組不要從入口直接 import），`
      + '不要調高預算；真的要調，先問使用者。');
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
