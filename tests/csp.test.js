// 內容安全政策（index.html 的 CSP）：瀏覽器層級保證「資料不會被送到別的網站」，也擋行內程式與 eval。
// 這裡檢查規則本身沒被放寬；實際在瀏覽器裡擋不擋得住，tests/e2e/app.spec.js 另外驗。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AI_ENDPOINT } from '../js/config.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/** 從 index.html 取出 CSP：{ 指令: [來源…] }，以及 meta 在檔案裡的位置 */
function readCsp(source) {
  const m = source.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  if (!m) return null;
  const directives = {};
  for (const part of m[1].split(';').map((s) => s.trim()).filter(Boolean)) {
    const [name, ...values] = part.split(/\s+/);
    directives[name] = values;
  }
  return { directives, at: m.index };
}

const csp = readCsp(html);

test('index.html 有 CSP，而且放在所有樣式表、程式之前（放在後面的話前面載入的不受管）', () => {
  assert.ok(csp, 'index.html 少了 Content-Security-Policy 的 meta');
  const firstResource = html.search(/<link |<script /);
  assert.ok(csp.at < firstResource, 'CSP 的 meta 要放在第一個 <link>、<script> 之前');
});

test('只准自己的網站：不准行內程式、eval、外部網站（放寬要先問使用者）', () => {
  const d = csp.directives;
  assert.deepEqual(d['default-src'], ["'self'"]);
  assert.deepEqual(d['script-src'], ["'self'", "'wasm-unsafe-eval'"], 'script-src 只能是自己＋WebAssembly（掌紋辨識）');
  assert.deepEqual(d['style-src'], ["'self'"], '不准行內樣式（畫面用 CSSOM 設定樣式，不受影響）');
  assert.deepEqual(d['img-src'], ["'self'", 'blob:']);
  assert.deepEqual(d['object-src'], ["'none'"]);
  assert.deepEqual(d['base-uri'], ["'none'"]);
  assert.deepEqual(d['form-action'], ["'none'"]);
  for (const [name, values] of Object.entries(d)) {
    for (const v of values) {
      assert.ok(!["'unsafe-inline'", "'unsafe-eval'", '*', 'https:', 'http:', 'data:'].includes(v), `${name} 不能有 ${v}`);
    }
  }
});

test('connect-src：只有自己、手機上產生的 blob，以及設定了才有的 AI 短評 Worker', () => {
  const extra = AI_ENDPOINT ? [new URL(AI_ENDPOINT).origin] : [];
  assert.deepEqual(csp.directives['connect-src'], ["'self'", 'blob:', ...extra],
    AI_ENDPOINT ? `js/config.js 設了 AI_ENDPOINT：index.html 的 connect-src 要加上 ${new URL(AI_ENDPOINT).origin}（只加這一個）` : '沒有設定 AI 時 connect-src 只能是自己和 blob:');
});

test('E2E 一律在整個瀏覽器（context）監聽請求：只聽單一頁面會漏掉彈出視窗、service worker 發的請求（V2 L6）', () => {
  const spec = readFileSync(new URL('./e2e/app.spec.js', import.meta.url), 'utf8');
  const listeners = [...spec.matchAll(/(\S*)\.on\('(request|requestfailed|requestfinished)'/g)].map((m) => m[1]);
  assert.ok(listeners.length > 50, `應該找得到大部分測試的請求監聽（現在 ${listeners.length} 個）`);
  const pageLevel = listeners.filter((who) => !who.endsWith('.context()'));
  assert.deepEqual(pageLevel, [], '改成 page.context().on(\'request\', …)；要比較單頁和整個瀏覽器的差別，在測試裡另外寫清楚');
});
