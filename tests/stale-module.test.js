// 換版到一半、新舊版檔案混在一起時的錯誤處理（js/ui/stale-module.js）。
// 2026-12-08 使用者截圖：命盤顯示「計算失敗：Indirectly exported binding name 'PILLAR_THEME' is not found.」——
// 瀏覽器的英文錯誤直接給使用者看，使用者也不知道該怎麼辦。離線可跑。
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { staleKind, failureText, STALE_TEXT } from '../js/ui/stale-module.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const setStorage = (s) => Object.defineProperty(globalThis, 'sessionStorage', { value: s, configurable: true, writable: true });
let reloads;
const reload = () => { reloads += 1; };
beforeEach(() => {
  reloads = 0;
  setStorage(memoryStorage());
});

// 各瀏覽器真的會丟的訊息（Safari 是使用者截圖上那一句）
const LINK = [
  "Indirectly exported binding name 'PILLAR_THEME' is not found.",
  "Importing binding name 'PILLAR_THEME' is not found.",
  "The requested module './warning-texts.js' does not provide an export named 'PILLAR_THEME'",
  'import not found: PILLAR_THEME',
  'ambiguous indirect export: PILLAR_THEME',
];
const FETCH = [
  'Importing a module script failed.',
  'Failed to fetch dynamically imported module: https://example.invalid/star/js/views/destiny.js',
  'error loading dynamically imported module: https://example.invalid/star/js/views/destiny.js',
  // 用到才載入的樣式表（js/ui/lazy-style.js）載不到：一樣是沒網路，不是新舊版混用，不能自動重載
  'Failed to load stylesheet（下載不到）：https://example.invalid/star/v/2026.12.09-03/css/coin-shell.css',
];

test('認得 Safari、Chrome、Firefox 的「模組對不上」與「檔案抓不到」；計算出錯等其他錯誤不算', () => {
  for (const m of LINK) assert.equal(staleKind(new SyntaxError(m)), 'link', m);
  for (const m of FETCH) assert.equal(staleKind(new TypeError(m)), 'fetch', m);
  assert.equal(staleKind('Importing a module script failed.'), 'fetch', '丟的是字串也要認得');
  for (const e of [new TypeError("Cannot read properties of undefined (reading 'pillars')"), new RangeError('Invalid time value'), null, undefined, {}]) {
    assert.equal(staleKind(e), null, String(e && e.message));
  }
});

test('新舊版混在一起：第一次自動重新載入（不顯示錯誤）；5 分鐘內再發生就顯示能照著做的說明，不會一直重載', () => {
  const err = new SyntaxError(LINK[0]);
  const t0 = 1_800_000_000_000;
  assert.equal(failureText(err, '計算失敗：…', { reload, now: t0 }), null);
  assert.equal(reloads, 1);
  // 重新載入後還是一樣（不是單純新舊混用）：不再重載，請使用者把 App 滑掉重開
  const text = failureText(err, '計算失敗：…', { reload, now: t0 + 60_000 });
  assert.equal(text, STALE_TEXT.link);
  assert.equal(reloads, 1);
  assert.match(text, /App 剛更新/);
  assert.match(text, /從多工畫面往上滑掉.*重新開啟/);
  assert.doesNotMatch(text, /binding|export|module/i, '不給使用者看英文錯誤');
  // 過了 5 分鐘（例如隔天又換版）：可以再自動重載一次
  assert.equal(failureText(err, '計算失敗：…', { reload, now: t0 + 5 * 60_000 }), null);
  assert.equal(reloads, 2);
});

test('檔案下載不到（多半是沒網路）：不自動重載（重載也下載不到，還會洗掉正在做的事），顯示網路說明、不印英文；其他錯誤照原本的訊息', () => {
  // 呼叫的人給的 fallback 本來就是網路說明（行運、分頁載入）：直接用它
  assert.equal(failureText(new TypeError(FETCH[0]), '行運元件載入失敗，請確認網路後重新開啟 App。', { reload }), '行運元件載入失敗，請確認網路後重新開啟 App。');
  // fallback 會帶出錯誤原文（命盤、起卦）：另外給網路說明，不把瀏覽器的英文錯誤給使用者看
  const text = failureText(new TypeError(FETCH[1]), `計算失敗：${FETCH[1]}`, { reload, net: STALE_TEXT.fetch });
  assert.equal(text, STALE_TEXT.fetch);
  assert.match(text, /確認網路/);
  assert.doesNotMatch(text, /fetch|module/i);
  // 程式算到一半出錯：照實顯示原因（方便截圖回報），不叫人檢查網路
  assert.equal(failureText(new TypeError('Cannot read properties of undefined'), '計算失敗：原因', { reload, net: STALE_TEXT.fetch }), '計算失敗：原因');
  assert.equal(reloads, 0);
});

test('瀏覽器封鎖網站資料（記不住重載過）：不自動重載，直接顯示說明（否則可能每次都重載停不下來）', () => {
  const boom = () => { throw new Error('SecurityError'); };
  setStorage({ getItem: boom, setItem: boom, removeItem: boom });
  assert.equal(failureText(new SyntaxError(LINK[2]), 'x', { reload }), STALE_TEXT.link);
  assert.equal(reloads, 0);
});

test('stale-module.js 不 import 任何檔案：換版途中舊頁面也可能載到新版的它，不能依賴只有新版才有的東西', () => {
  const src = readFileSync(new URL('../js/ui/stale-module.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /^\s*(import|export\s+\*|export\s+\{[^}]*\}\s+from)\b/m);
  assert.doesNotMatch(src, /import\(/);
});
