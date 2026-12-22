#!/usr/bin/env node
// 產生要上線的網站（_site/，不進 git）：和 repo 裡的檔案同樣的資料夾、同樣的檔名，只拿掉註解和空白。
//
// 為什麼：這個專案的註解寫得很多（寫「為什麼」和避開了什麼失敗情境），直接把原始檔放上網站，註解也算手機的下載量——
// 2026-12-22 量到第一次打開 359KB，其中約 86KB 是註解和空白，離 360KB 的預算只剩不到 1KB，之後加任何功能都放不下。
//
// 刻意只做這兩件事：不改變數名稱、不改寫語法、不把檔案併成一個。
// - 手機上出錯時，訊息裡的函式名稱和原始碼對得起來（js/ui/stale-module.js 也靠模組各自獨立）；
// - service worker 的快取清單、預載清單都照檔名列，不用另外維護一份；
// - 改得越少，「測試時沒事、上線後才壞」的機會越小（E2E 在 CI 就是跑這份 _site，不是原始檔）。
// vendor/ 原封不動：已經是壓縮過的，而且開頭的授權聲明要留著。
//
// 用法：node scripts/build-site.mjs [輸出資料夾]（預設 _site；npm run build:site）
// 結束碼：0 做好了、1 有東西不對（不會留下半套的輸出：先做在記憶體裡，全部檢查過才寫檔）。
import { transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { firstLoadFiles, measure } from './perf-budget.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** 網站需要的檔案與資料夾。授權聲明（MIT 等）要跟著程式一起散布，所以 LICENSES、NOTICE.md 也上線 */
export const SITE_FILES = ['index.html', 'sw.js', 'version.json', 'manifest.webmanifest', 'NOTICE.md'];
export const SITE_DIRS = ['css', 'js', 'icons', 'vendor', 'LICENSES'];
/** 整個資料夾照抄、不處理的 */
const VERBATIM = ['icons', 'vendor', 'LICENSES'];

const posix = (p) => p.split(sep).join('/');
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

/** 只拿掉註解和空白；帶授權聲明的註解（@license、/*!）留著 */
const MINIFY = { minifyWhitespace: true, legalComments: 'inline', charset: 'utf8', target: 'esnext', logLevel: 'silent' };

/** 一個檔案要上線的內容 */
export async function shipped(file, text) {
  if (/\.js$/.test(file)) return (await transform(text, { ...MINIFY, loader: 'js' })).code;
  if (/\.css$/.test(file)) return (await transform(text, { ...MINIFY, loader: 'css' })).code;
  if (/\.(webmanifest|json)$/.test(file)) return JSON.stringify(JSON.parse(text));
  if (/\.html$/.test(file)) return text.replace(/[ \t]*<!--[\s\S]*?-->\n?/g, '').replace(/^[ \t]+/gm, '');
  return text;
}

/** 全部要上線的檔案：Map(相對路徑 → 內容)。vendor、圖示、授權不讀進來（模型 22MB），寫檔時直接複製 */
export async function buildFiles(root = ROOT) {
  const files = SITE_FILES.concat(SITE_DIRS.filter((d) => !VERBATIM.includes(d)).flatMap((d) => walk(join(root, d)).map((p) => posix(relative(root, p)))));
  const out = new Map();
  for (const f of files) out.set(f, await shipped(f, readFileSync(join(root, f), 'utf8')));
  return out;
}

/** 檢查做好的檔案：缺檔、版本對不上、service worker 認不得這一版，都會讓手機裝不了新版（而且沒有錯誤訊息） */
export function problemsOf(out, root = ROOT) {
  const bad = [];
  const sw = out.get('sw.js') || '';
  const ver = JSON.parse(out.get('version.json') || '{}').version;
  const has = (f) => out.has(f) || (VERBATIM.includes(f.split('/')[0]) && existsSync(join(root, f)));
  const list = sw.match(/const ASSETS=\[([\s\S]*?)\];/);
  const assets = list ? [...list[1].matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1]).filter(Boolean) : [];
  if (assets.length < 50) bad.push(`sw.js 的快取清單只讀到 ${assets.length} 個檔`);
  for (const f of assets) if (!has(f)) bad.push(`快取清單裡的 ${f} 沒有做出來`);
  if (!ver) bad.push('version.json 讀不到版本號');
  for (const f of ['sw.js', 'js/version.js']) if (!(out.get(f) || '').includes(`"${ver}"`)) bad.push(`${f} 的版本不是 ${ver}`);
  const html = out.get('index.html') || '';
  for (const [what, re] of [['內容安全政策（CSP）', /http-equiv="Content-Security-Policy"/], ['noindex', /<meta name="robots" content="noindex, nofollow">/], ['程式入口', /<script type="module" src="js\/app\.js">/]]) {
    if (!re.test(html)) bad.push(`index.html 少了${what}`);
  }
  for (const [f, text] of out) if (!text.trim()) bad.push(`${f} 是空的`);
  return bad;
}

/** 寫到資料夾。先清掉舊的那份，不然刪掉的檔案會留在網站上 */
export function writeSite(out, dest, root = ROOT) {
  if (!relative(dest, root) || resolve(root).startsWith(resolve(dest) + sep)) throw new Error(`不能輸出到 ${dest}：會蓋掉原始檔`);
  rmSync(dest, { recursive: true, force: true });
  for (const d of VERBATIM) cpSync(join(root, d), join(dest, d), { recursive: true });
  for (const [f, text] of out) {
    mkdirSync(dirname(join(dest, f)), { recursive: true });
    writeFileSync(join(dest, f), text);
  }
}

/** 整份網站的內容雜湊：CI 測的那份和上線的那份各做一次，紀錄裡的雜湊一樣就是同一份 */
export function siteHash(dest) {
  const h = createHash('sha256');
  for (const p of walk(dest).map((x) => posix(relative(dest, x))).sort()) h.update(`${p}\0`).update(readFileSync(join(dest, p)));
  return h.digest('hex').slice(0, 16);
}

async function main() {
  const dest = resolve(process.argv[2] || join(ROOT, '_site'));
  const out = await buildFiles();
  const bad = problemsOf(out);
  if (bad.length) {
    console.error(`build-site：做出來的網站有 ${bad.length} 個問題，沒有寫檔：\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
  writeSite(out, dest);
  const first = (root) => { const html = readFileSync(join(root, 'index.html'), 'utf8'); return measure(root, ['index.html', ...firstLoadFiles(html)]).total; };
  console.log(`build-site：${walk(dest).length} 個檔寫到 ${relative(process.cwd(), dest) || dest}；第一次打開 gzip 後 ${first(ROOT).toFixed(1)}KB → ${first(dest).toFixed(1)}KB；內容雜湊 ${siteHash(dest)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
