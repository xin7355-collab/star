// 上線的網站（scripts/build-site.mjs 做出來的 _site）：只拿掉註解和空白，其他和原始檔一樣。
// 為什麼要測：手機拿到的是這一份，不是 repo 裡的檔案。做錯了單元測試照樣全過，要等上線才會壞；
// 其中 service worker 裝不起來最難發現——畫面完全正常，只是永遠停在舊版。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFiles, problemsOf, shipped, siteHash, writeSite } from '../scripts/build-site.mjs';
import { firstLoadFiles, measure } from '../scripts/perf-budget.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const out = await buildFiles();
const ver = JSON.parse(out.get('version.json')).version;

test('每個前端檔都有做出來，而且沒有問題', () => {
  assert.deepEqual(problemsOf(out), []);
  assert.ok(out.size > 200, `只做出 ${out.size} 個檔`);
});

test('註解拿掉了、程式的字沒有少：中文字串不變成跳脫碼，匯出的名稱都還在', () => {
  for (const [f, text] of out) {
    if (!/\.(js|css|html)$/.test(f)) continue;
    assert.ok(!/<!--|^\s*\/\/ |\n\/\/ /.test(text), `${f} 還有註解`);
    assert.ok(!/\\u[4-9a-f][0-9a-f]{3}/i.test(text), `${f} 的中文變成跳脫碼（下載量會變大）`);
  }
  const names = (s) => [...s.matchAll(/export (?:async )?(?:function|const|class) (\w+)/g)].map((m) => m[1]).sort();
  for (const f of ['js/core/bazi.js', 'js/core/astro.js', 'js/ui/dom.js']) {
    const src = names(readFileSync(join(ROOT, f), 'utf8').replace(/^\s*(?:\/\/|\*).*$/gm, ''));
    assert.ok(src.length > 3, f);
    for (const n of src) assert.ok(new RegExp(`\\b${n}\\b`).test(out.get(f)), `${f} 少了 ${n}`);
  }
});

test('做出來的模組算出來和原始檔一樣（同一天、同一個人）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'star-site-'));
  try {
    writeSite(out, dir);
    const [a, b] = await Promise.all([ROOT, dir].map((r) => import(join(r, 'js/core/bazi.js'))));
    const input = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lat: 25.03, lon: 121.56 }, fold: null };
    const opts = { gender: '男', today: { y: 2026, m: 12, d: 22 } };
    assert.deepEqual(JSON.parse(JSON.stringify(b.buildBazi(input, opts))), JSON.parse(JSON.stringify(a.buildBazi(input, opts))));
    assert.equal(readFileSync(join(dir, 'vendor/lunar.js'), 'utf8'), readFileSync(join(ROOT, 'vendor/lunar.js'), 'utf8'), '第三方函式庫（含授權聲明）原封不動');
    assert.ok(existsSync(join(dir, 'NOTICE.md')) && existsSync(join(dir, 'LICENSES')), '授權聲明要一起上線');
    assert.match(siteHash(dir), /^[0-9a-f]{16}$/);
    // 第一次打開要下載的量：同一份清單，去掉註解後至少少 15%（少太多或沒少都表示哪裡做錯）
    const total = (r) => measure(r, ['index.html', ...firstLoadFiles(readFileSync(join(r, 'index.html'), 'utf8'))]);
    const [raw, site] = [total(ROOT), total(dir)];
    assert.deepEqual(site.missing, []);
    assert.equal(site.rows.length, raw.rows.length, '檔案數一樣');
    assert.ok(site.total < raw.total * 0.85 && site.total > raw.total * 0.5, `${raw.total.toFixed(1)}KB → ${site.total.toFixed(1)}KB`);
    // 下載量的上限（perf-budget.mjs）不寫檔、直接拿做好的內容算：要和真的寫出去的那一份一模一樣，上限才擋得到手機下載的東西
    assert.deepEqual(measure(ROOT, raw.rows.map((r) => r.file), out).rows, site.rows, '上限量的不是上線的那一份');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/** 在假的 service worker 環境跑一次安裝；versionJs 是網站上 js/version.js 的內容 */
async function install(swCode, versionJs) {
  const handlers = {};
  const added = [];
  let deleted = false;
  const cache = { addAll: async (reqs) => { added.push(...reqs.map((r) => r.url)); }, match: async () => (versionJs === null ? undefined : { text: async () => versionJs }) };
  vm.runInNewContext(swCode, {
    self: { addEventListener: (type, fn) => { handlers[type] = fn; }, skipWaiting: async () => {} },
    caches: { open: async () => cache, delete: async () => { deleted = true; } },
    Request: class { constructor(url) { this.url = url; } },
    URL, Headers, Response,
  });
  await new Promise((ok, fail) => { handlers.install({ waitUntil: (p) => p.then(ok, fail) }); });
  return { added, deleted };
}

test('做出來的 service worker 裝得起來（原始檔的單引號、上線檔的雙引號都認得）；版本不對就不裝', async () => {
  const raw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const rawVer = readFileSync(join(ROOT, 'js/version.js'), 'utf8');
  for (const [what, code, text] of [['上線的那份', out.get('sw.js'), out.get('js/version.js')], ['原始檔', raw, rawVer]]) {
    const { added, deleted } = await install(code, text);
    assert.ok(added.length > 100 && !deleted, `${what}：要把整份快取清單存起來`);
    // 網站部署到一半：version.js 還是別版（多一位數的也算別版），這次不能裝
    for (const other of [text.replace(ver, '2020.01.01-1'), text.replace(ver, `${ver}9`), null]) {
      await assert.rejects(install(code, other), /這次不安裝/, `${what}：版本不對還是裝了`);
    }
  }
});

test('檢查真的會擋：缺檔、版本對不上、少了 CSP 都說得出來', () => {
  const broken = new Map(out);
  broken.delete('js/app.js');
  broken.set('js/version.js', 'export const APP_VER="1";');
  broken.set('index.html', '<html></html>');
  const bad = problemsOf(broken).join('\n');
  assert.match(bad, /快取清單裡的 js\/app\.js 沒有做出來/);
  assert.match(bad, /js\/version\.js 的版本不是/);
  assert.match(bad, /少了內容安全政策/);
  assert.throws(() => writeSite(out, ROOT), /會蓋掉原始檔/);
});

test('授權聲明的註解留著，一般註解拿掉', async () => {
  const code = await shipped('a.js', '/*! MIT © 某人 */\n// 說明\nexport const a = 1; /* 內部 */\n');
  assert.match(code, /MIT © 某人/);
  assert.ok(!/說明|內部/.test(code));
});
