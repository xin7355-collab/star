// sw.js 的「程式網址帶版本」：iPhone 的 Safari 重新載入時會拿記憶體裡上一頁預先載入過的同網址程式（不經過 service worker），
// 所以 service worker 回的 index.html 把程式網址改成 v/版本~打開的時間/…，再對應回快取裡的檔案。這裡在 Node 的 vm 裡執行 sw.js 測這幾個函式。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(import.meta.dirname, '..');
const swSource = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');

/** 執行 sw.js（事件不會觸發），拿出裡面的函式和版本號 */
function loadSw() {
  const self = { addEventListener() {}, registration: { scope: 'https://example.github.io/star/' }, location: { origin: 'https://example.github.io' } };
  const sandbox = { self, caches: {}, Response, Headers, URL, Request, console };
  return vm.runInNewContext(`${swSource}\n;({ realPath, versionShell, asRequested, shellResponse, VERSION, VDIR })`, sandbox);
}
const sw = loadSw();

test('帶版本的網址對應回快取裡的檔案；不是帶版本的網址原樣回傳', () => {
  const { realPath } = sw;
  assert.equal(realPath('/star/v/2026.12.08-4/js/app.js', '/star/'), '/star/js/app.js');
  assert.equal(realPath('/star/v/2099.01.01-1/vendor/lunar.js', '/star/'), '/star/vendor/lunar.js');
  assert.equal(realPath('/star/v/2099.01.01-1/js/views/destiny.js', '/star/'), '/star/js/views/destiny.js');
  assert.equal(realPath('/v/2026.12.08-4/css/app.css', '/'), '/css/app.css', '本機測試網站在根目錄');
  for (const same of ['/star/js/app.js', '/star/vendor/lunar.js', '/star/version.json', '/star/', '/star/v/', '/star/v/abc', '/star/v//js/app.js', '/other/v/1/js/app.js', '/star/vx/1/js/app.js']) {
    assert.equal(realPath(same, '/star/'), same, same);
  }
});

test('service worker 回的 index.html：程式、樣式、預先載入的網址都帶這一版的資料夾；manifest、圖示不動；改兩次不會疊兩層', () => {
  const { versionShell } = sw;
  const v = '2026.12.08-4';
  const out = versionShell(indexHtml, v);
  const refs = (html, re) => [...html.matchAll(re)].map((m) => m[1]);
  const before = refs(indexHtml, /\s(?:src|href)="((?:js|css|vendor)\/[^"]*)"/g);
  assert.ok(before.length >= 50, `index.html 裡的程式／樣式網址應該很多（預先載入的清單），只找到 ${before.length} 個`);
  const after = refs(out, /\s(?:src|href)="(v\/[^"]*)"/g);
  assert.deepEqual(after, before.map((p) => `v/${v}/${p}`), '每一個程式／樣式網址都要帶版本，順序不變');
  assert.deepEqual(refs(out, /\s(?:src|href)="((?:js|css|vendor)\/[^"]*)"/g), [], '不能留下沒帶版本的程式網址（那一個就會拿到記憶體裡的舊檔）');
  assert.ok(out.includes('<script type="module" src="v/2026.12.08-4/js/app.js"></script>'), '進入點要帶版本');
  for (const keep of ['href="manifest.webmanifest"', 'href="icons/apple-touch-icon.png"', 'href="icons/icon-192.png"']) assert.ok(out.includes(keep), `${keep} 不該改`);
  assert.equal(versionShell(out, v), out, '已經帶版本的不再加一層');
  assert.equal(out.replace(new RegExp(`v/${v.replace(/\./g, '\\.')}/`, 'g'), ''), indexHtml, '除了加上版本資料夾，其他內容一字不改');
});

test('帶版本的請求用請求的網址回應：新的回應物件、內容一樣、拿掉 gzip 和長度標頭（內容已經解開了）', async () => {
  const { asRequested } = sw;
  const cached = new Response('export const A = 1;\n', {
    status: 200,
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'content-encoding': 'gzip', 'content-length': '999', 'cache-control': 'no-cache' },
  });
  const res = asRequested(cached);
  assert.notEqual(res, cached, '要新建一個回應（直接回快取裡那份，瀏覽器會照它的網址算 import）');
  assert.equal(res.url, '', '新建的回應沒有網址，瀏覽器用請求的網址');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(res.headers.get('cache-control'), 'no-cache');
  assert.equal(res.headers.get('content-encoding'), null);
  assert.equal(res.headers.get('content-length'), null);
  assert.equal(await res.text(), 'export const A = 1;\n');
});

test('回給瀏覽器的 index.html 用 sw.js 自己的版本號，標頭只留 text/html；整頁在同一個資料夾，每打開一次換一個資料夾', async () => {
  const { shellResponse, realPath, VERSION } = sw;
  const cached = () => new Response(indexHtml, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip' } });
  const res = await shellResponse(cached());
  const html = await res.text();
  const folders = (text) => [...new Set([...text.matchAll(/\s(?:src|href)="v\/([^/]+)\//g)].map((m) => m[1]))];
  const [folder, ...more] = folders(html);
  assert.deepEqual(more, [], '同一頁的程式都在同一個資料夾：分成兩個，同一個模組會載入兩份');
  assert.ok(folder.startsWith(`${VERSION}~`), folder);
  assert.ok(html.includes(`src="v/${folder}/js/app.js"`));
  assert.equal(realPath(`/star/v/${folder}/js/app.js`, '/star/'), '/star/js/app.js', '這個網址要對得回快取裡的檔案');
  assert.equal(new URL(`v/${folder}/js/app.js`, 'https://example.github.io/star/').pathname, `/star/v/${folder}/js/app.js`, '資料夾名稱不能有會被瀏覽器改寫的字');
  // 同一版重新載入也要換：Safari 預先載入過的同網址程式直接拿記憶體裡那份，壞了一次就一直是壞的
  await new Promise((r) => { setTimeout(r, 5); });
  const [next] = folders(await (await shellResponse(cached())).text());
  assert.ok(next.startsWith(`${VERSION}~`), next);
  assert.notEqual(next, folder, '再打開一次要換一個資料夾');
  assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(res.headers.get('content-encoding'), null);
});
