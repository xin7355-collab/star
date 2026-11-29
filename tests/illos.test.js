// 線條插圖：產生的檔案和原始碼一致、每張圖的格式對、不連外、大小不失控。
// 為什麼要測：App 載入的 js/ui/illos/*.js 是 scripts/build-illos.mjs 產生的，改了 scripts/illos/ 的原始碼卻忘了重跑，
// 手機上看到的就是舊圖；引擎和 9 張圖會進離線快取，悄悄長大會拖慢第一次載入。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NAMES, SKILL_KERNEL, buildAll, buildKernel, buildFigure, stripComments } from '../scripts/build-illos.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(`${ROOT}${rel}`, 'utf8');

test('產生的檔案是最新的（改了 scripts/illos/ 要重跑 node scripts/build-illos.mjs）', (t) => {
  if (!existsSync(`${ROOT}${SKILL_KERNEL}`)) return t.skip('hairline-create 技能不在 repo 裡，無法比對引擎來源');
  for (const [rel, text] of buildAll(ROOT)) assert.equal(read(rel), text, `${rel} 過期`);
});

test('9 張圖都在，名單和載入器一致', async () => {
  const files = readdirSync(`${ROOT}scripts/illos`).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)).sort();
  assert.deepEqual(files, [...NAMES].sort());
  const src = read('js/ui/illustration.js');
  const list = src.match(/ILLUSTRATIONS = \[([^\]]+)\]/)[1].match(/'([a-z]+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual(list, NAMES);
});

test('每張圖：名字對得上、range 三個遞增的數字、有 mount、說明不超過 140 字', async () => {
  for (const name of NAMES) {
    const fig = (await import(`../js/ui/illos/${name}.js`)).default;
    assert.ok(fig, `${name} 沒有 hairline({...})`);
    assert.equal(fig.name, name);
    assert.equal(typeof fig.mount, 'function');
    assert.equal(fig.range.length, 3);
    assert.ok(fig.range.every((v) => typeof v === 'number' && Number.isFinite(v)), `${name} range 不是數字`);
    assert.ok(fig.range[0] < fig.range[1] && fig.range[1] < fig.range[2], `${name} range 要由小到大`);
    assert.ok(fig.means.length <= 140, `${name} 的 means 超過 140 字`);
  }
});

test('引擎原文不動：vendor 版只多出處註解和 export', (t) => {
  const vendor = read('vendor/hairline/kernel.js');
  assert.match(vendor, /\/\* hairline kernel sha256:[0-9a-f]{64} \*\//);
  assert.match(vendor, /export default HL;\n$/);
  if (!existsSync(`${ROOT}${SKILL_KERNEL}`)) return t.skip('技能不在，只檢查檔頭檔尾');
  assert.ok(vendor.includes(read(SKILL_KERNEL).trimEnd()), '引擎內容和技能附的 kernel.js 不一樣');
});

test('不連外、不載外部字型：插圖相關檔案沒有網址（SVG 命名空間除外）', () => {
  const files = ['js/ui/illustration.js', 'vendor/hairline/kernel.js', ...NAMES.map((n) => `js/ui/illos/${n}.js`)];
  for (const rel of files) {
    const urls = (read(rel).match(/https?:\/\/[^\s'"`)]+/g) || []).filter((u) => u !== 'http://www.w3.org/2000/svg');
    assert.deepEqual(urls, [], `${rel} 有網址`);
    assert.ok(!/@import|@font-face|fetch\(|XMLHttpRequest|sendBeacon/.test(read(rel)), `${rel} 有連外的寫法`);
  }
});

test('大小：引擎＋9 張圖合計不超過 60KB', () => {
  const total = ['vendor/hairline/kernel.js', ...NAMES.map((n) => `js/ui/illos/${n}.js`)].reduce((s, rel) => s + Buffer.byteLength(read(rel)), 0);
  assert.ok(total <= 60 * 1024, `合計 ${total} bytes，超過 60KB`);
});

test('產生器：去註解不動到程式、包裝成 default export', () => {
  assert.equal(stripComments('/** a */\nconst a = 1; // keep\n  // drop\n\nconst b = `x/y`;'), 'const a = 1; // keep\nconst b = `x/y`;');
  const out = buildFigure('demo', 'hairline({ name: "demo" });');
  assert.match(out, /import HL from '\.\.\/\.\.\/\.\.\/vendor\/hairline\/kernel\.js';/);
  assert.match(out, /export default figure;\n$/);
  assert.match(buildKernel('var HL = 1;\n'), /var HL = 1;\nexport default HL;\n$/);
});
