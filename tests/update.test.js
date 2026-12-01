// 版本自動更新（js/ui/update.js）：偵測到新版要重載一次，但絕對不能停不下來。
// 在 Node 裡模擬瀏覽器：fetch 回 version.json、sessionStorage、window.location.reload；沒有 service worker（走直接重載那條路）。
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { APP_VER } from '../js/version.js';
import { checkForUpdate } from '../js/ui/update.js';

let reloads;
let remote;
let fetchFails;

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
// Safari「封鎖所有 Cookie」或網站資料被停用時，碰到 sessionStorage 就丟例外
const blockedStorage = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('SecurityError'); },
  removeItem() { throw new Error('SecurityError'); },
};
const setStorage = (s) => Object.defineProperty(globalThis, 'sessionStorage', { value: s, configurable: true, writable: true });

beforeEach(() => {
  reloads = 0;
  remote = 'next-version';
  fetchFails = false;
  globalThis.window = { location: { reload: () => { reloads += 1; } } };
  globalThis.fetch = async (url) => {
    assert.match(String(url), /^\.\/version\.json\?t=\d+$/);
    if (fetchFails) throw new TypeError('Failed to fetch');
    return { ok: true, json: async () => ({ version: remote }) };
  };
  setStorage(memoryStorage());
});

test('有新版：重載一次；同一個新版再檢查不再重載（不會無限重載）', async () => {
  assert.equal(await checkForUpdate(), true);
  assert.equal(reloads, 1);
  // 重載後如果還是舊版（例如新版安裝失敗），回到前景又檢查一次：已經為這一版重載過，不再重載
  assert.equal(await checkForUpdate(), false);
  assert.equal(reloads, 1);
  // 之後又有更新的版本：可以再重載一次
  remote = 'next-next-version';
  assert.equal(await checkForUpdate(), true);
  assert.equal(reloads, 2);
});

test('同版本、連不上、回應不是版本號：都不重載', async () => {
  remote = APP_VER;
  assert.equal(await checkForUpdate(), false);
  fetchFails = true;
  assert.equal(await checkForUpdate(), false);
  fetchFails = false;
  remote = 123;
  assert.equal(await checkForUpdate(), false);
  assert.equal(reloads, 0);
});

test('記不住「已經重載過」（瀏覽器封鎖網站資料）：不重載，避免每次打開都重載停不下來', async () => {
  setStorage(blockedStorage);
  assert.equal(await checkForUpdate(), false);
  assert.equal(await checkForUpdate(), false);
  assert.equal(reloads, 0);
});
