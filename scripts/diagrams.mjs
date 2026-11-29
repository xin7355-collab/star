// 使用說明裡的圖解（docs/img/*.svg）怎麼重做。來源是 docs/diagrams/<名稱>/candidate.json（archify 的 workflow 圖），
// App 的規則改了就改 candidate.json，再跑：
//   node scripts/diagrams.mjs              全部重做
//   node scripts/diagrams.mjs bazi-how     只做一張
//   node scripts/diagrams.mjs selftest     只測瘦身和檢查（不開瀏覽器）
//
// 步驟：archify finalize（驗證、產生、檢查、真瀏覽器檢查；沒過就停，不會蓋掉舊圖）
//   → 用 archify 檢視器的「匯出 → SVG」拿亮暗兩用的 SVG（跟著系統的深淺色切換，GitHub 兩種主題都看得清楚）
//   → 瘦身 → 檢查（不連外、沒有程式、100KB 以內）才寫進 docs/img。
// 為什麼要瘦身：匯出的 SVG 內嵌 JetBrains Mono 字型（約 90KB），圖裡幾乎都是中文用不到；
// 字型清單裡的中文字型是簡體版（PingFang SC 等），iPhone／Mac 會用大陸字形顯示，換成繁中版本。
// archify 產生的檢視頁（約 800KB）只放暫存資料夾，不進 repo。只在本機跑，不連外。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ARCHIFY = join(ROOT, '.claude/skills/archify/bin/archify.mjs');
const SRC = join(ROOT, 'docs/diagrams');
const OUT = join(ROOT, 'docs/img');
const MAX_BYTES = 100 * 1024;

/** 拿掉內嵌字型和它的授權註解、中文字型換繁中版本；跑兩次結果一樣 */
export function slim(svg) {
  let s = svg.replace(/@font-face\s*\{[^}]*\}\s*/g, '');
  // 字型拿掉後就沒有散布字型，留著它的授權註解反而不準
  s = s.replace(/\/\*(?:(?!\*\/)[\s\S])*JetBrains Mono(?:(?!\*\/)[\s\S])*\*\/\s*/g, '');
  for (const q of ["'", '"']) {
    s = s.split(`${q}JetBrains Mono${q}, `).join('');
    s = s.split(`${q}Noto Sans Mono CJK SC${q}`).join(`${q}PingFang TC${q}, ${q}Noto Sans Mono CJK TC${q}, ${q}Noto Sans CJK TC${q}`);
    s = s.split(`${q}PingFang SC${q}, `).join('');
    s = s.split(`${q}Hiragino Sans GB${q}, `).join('');
    s = s.split(`${q}Microsoft YaHei${q}`).join(`${q}Microsoft JhengHei${q}`);
  }
  // 節點小圖示的線條固定粗細（non-scaling-stroke）：手機上圖縮小時，線條不跟著變細，整個圖示糊成一塊實心
  s = s.replace(/svg \.semantic-sigil (?:&gt;|>) \* \{ vector-effect: non-scaling-stroke; \}\s*/g, '');
  return s.replace(/\n[ \t]*(?=\n)/g, '');
}

/** 放進 repo 前的檢查：回傳問題清單（空的就是過） */
export function check(svg) {
  const bad = [];
  const bytes = Buffer.byteLength(svg);
  if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/.test(svg)) bad.push('不是 SVG');
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\//i.test(svg) || /url\(\s*["']?\s*(?:https?:)?\/\//i.test(svg) || /@import/i.test(svg)) bad.push('有外部連結（GitHub 顯示時會被擋，也會洩漏瀏覽紀錄）');
  if (/<script|\son[a-z]+\s*=/i.test(svg)) bad.push('有程式碼');
  if (/@font-face/.test(svg)) bad.push('還有內嵌字型');
  if (!/prefers-color-scheme/.test(svg)) bad.push('沒有亮暗兩用（匯出時選錯格式？）');
  if (bytes > MAX_BYTES) bad.push(`太大：${Math.round(bytes / 1024)}KB（上限 ${MAX_BYTES / 1024}KB）`);
  return bad;
}

function finalize(slug, work) {
  const html = join(work, `${slug}.html`);
  let out;
  try {
    out = execFileSync(process.execPath, [ARCHIFY, 'finalize', 'workflow', join(SRC, slug, 'candidate.json'), html, '--quality', 'showcase', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    out = e.stdout || '';
  }
  let r = null;
  try { r = JSON.parse(out); } catch { /* 下面一起報 */ }
  if (!r || r.status !== 'pass') {
    const why = r ? (r.diagnostics || []).slice(0, 5).map((d) => `  - ${d.code || ''} ${d.message || JSON.stringify(d).slice(0, 200)}`).join('\n') : out.slice(0, 800);
    throw new Error(`${slug}：archify 檢查沒過，docs/img 沒有更動。改 docs/diagrams/${slug}/candidate.json 後再跑。\n${why}`);
  }
  return { html, gates: r.gates };
}

async function exportSvg(browser, html, dest) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, locale: 'zh-TW' });
  try {
    const page = await ctx.newPage();
    await page.goto(`file://${html}`);
    await page.click('#btn-export');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-menu button[data-format="svg"]')]);
    await dl.saveAs(dest);
  } finally {
    await ctx.close();
  }
}

async function run(slugs) {
  const { chromium } = await import('playwright');
  const work = mkdtempSync(join(tmpdir(), 'star-diagrams-'));
  const browser = await chromium.launch();
  let failed = 0;
  try {
    for (const slug of slugs) {
      try {
        const { html, gates } = finalize(slug, work);
        const raw = join(work, `${slug}.svg`);
        await exportSvg(browser, html, raw);
        const before = readFileSync(raw, 'utf8');
        const svg = slim(before);
        const bad = check(svg);
        if (bad.length) throw new Error(`${slug}：${bad.join('；')}，docs/img 沒有更動`);
        writeFileSync(join(OUT, `${slug}.svg`), svg);
        console.log(`${slug}：archify ${Object.entries(gates).map(([k, v]) => `${k} ${v}`).join('、')}；SVG ${Math.round(Buffer.byteLength(before) / 1024)}KB → ${Math.round(Buffer.byteLength(svg) / 1024)}KB，已寫入 docs/img/${slug}.svg`);
      } catch (e) {
        failed += 1;
        console.error(String(e.message || e));
      }
    }
  } finally {
    await browser.close();
    rmSync(work, { recursive: true, force: true });
  }
  if (failed) {
    console.error(`${failed} 張沒有做成（見上面的原因），其他 ${slugs.length - failed} 張已更新。`);
    process.exit(1);
  }
}

function selftest() {
  const font = "@font-face { font-family: 'JetBrains Mono'; src: url(data:font/woff2;base64,AAAA) format('woff2'); }";
  const lic = '/*\nJetBrains Mono variable WOFF2 subsets\nSIL OPEN FONT LICENSE\n*/';
  const css = (q) => `svg { font-family: ${q}JetBrains Mono${q}, ui-monospace, ${q}Noto Sans Mono CJK SC${q}, ${q}PingFang SC${q}, ${q}Hiragino Sans GB${q}, ${q}Microsoft YaHei${q}, monospace; }`;
  const theme = '@media (prefers-color-scheme: light) { svg { --bg: #fff; } }';
  const sigil = 'svg .semantic-sigil &gt; * { vector-effect: non-scaling-stroke; }';
  const legend = 'svg [data-legend-hit] { stroke-width: 1.4; vector-effect: non-scaling-stroke; }';
  const src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>\n${lic}\n${font}\n  \n${font}\n${css("'")}\n${css('"')}\n${theme}\n${sigil}\n${legend}\n/* 保留 */ .a { fill: red; }</style><text>八字</text></svg>`;
  const out = slim(src);
  const t = (ok, msg) => { if (!ok) throw new Error(`selftest 失敗：${msg}`); };
  t(!out.includes('@font-face') && !out.includes('base64'), '內嵌字型要拿掉');
  t(!out.includes('JetBrains') && !out.includes('LICENSE'), '字型名稱和授權註解要拿掉');
  t(!/PingFang SC|CJK SC|YaHei|Hiragino Sans GB/.test(out), '簡體中文字型要換掉');
  t(out.includes("'PingFang TC'") && out.includes('"PingFang TC"') && out.includes("'Microsoft JhengHei'"), '單引號、雙引號的字型清單都要換成繁中');
  t(out.includes('/* 保留 */ .a { fill: red; }') && out.includes(theme) && out.includes('<text>八字</text>'), '其他樣式、亮暗切換和文字要留著');
  t(!out.includes('semantic-sigil') && out.includes(legend), '只拿掉小圖示的固定線寬，其他的留著');
  t(slim(out) === out, '跑兩次結果要一樣');
  const plain = '<svg viewBox="0 0 1 1"><style>@media (prefers-color-scheme: light) {}</style></svg>';
  t(slim(plain) === plain, '沒有字型的 SVG 不能被改動');
  t(check(out).length === 0, `瘦身後要通過檢查：${check(out).join('；')}`);
  t(check(src).some((x) => x.includes('內嵌字型')), '沒瘦身的要被抓到');
  t(check('<svg><image href="https://example.com/a.png"/><style>@media (prefers-color-scheme: dark){}</style></svg>').some((x) => x.includes('外部連結')), '外部圖片要被抓到');
  t(check('<svg><style>.a{background:url(//example.com/a.png)} @media (prefers-color-scheme: dark){}</style></svg>').some((x) => x.includes('外部連結')), '省略 https 的外部連結也要被抓到');
  t(check('<svg><style>@media (prefers-color-scheme: dark){}</style><script>alert(1)</script></svg>').some((x) => x.includes('程式碼')), 'script 要被抓到');
  t(check('<svg onload="alert(1)"><style>@media (prefers-color-scheme: dark){}</style></svg>').some((x) => x.includes('程式碼')), 'onload 要被抓到');
  t(check('<svg><style></style></svg>').some((x) => x.includes('亮暗')), '只有單一主題要被抓到');
  t(check(`<svg><style>@media (prefers-color-scheme: dark){}</style><!--${'x'.repeat(MAX_BYTES)}--></svg>`).some((x) => x.includes('太大')), '超過 100KB 要被抓到');
  t(check('<p>不是圖</p>').some((x) => x.includes('不是 SVG')), '不是 SVG 要被抓到');
  console.log('selftest 通過（瘦身 8 項、檢查 8 項）');
}

const args = process.argv.slice(2);
if (args[0] === 'selftest') {
  selftest();
} else {
  const all = readdirSync(SRC, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(SRC, d.name, 'candidate.json'))).map((d) => d.name).sort();
  const unknown = args.filter((a) => !all.includes(a));
  if (unknown.length) {
    console.error(`找不到 ${unknown.join('、')}；可以做的有：${all.join('、')}`);
    process.exit(1);
  }
  await run(args.length ? args : all);
}
