// 版本自動更新（js/ui/update.js）：偵測到新版要重載一次，但絕對不能停不下來。
// 在 Node 裡模擬瀏覽器：fetch 回 version.json、sessionStorage、window.location.reload、navigator.serviceWorker。
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { APP_VER } from '../js/version.js';
import { checkForUpdate, watchControllerChange } from '../js/ui/update.js';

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
/** 重新載入後是新的一頁（新的 window）：每一頁各自只重載一次 */
const newPage = () => { globalThis.window = { location: { reload: () => { reloads += 1; } } }; };

beforeEach(() => {
  // 預設沒有 service worker（走直接重載那條路）；下面「有 service worker 的情況」的測試自己換
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true, writable: true });
  reloads = 0;
  remote = 'next-version';
  fetchFails = false;
  newPage();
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
  newPage();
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

// ── 有 service worker 的情況（2026-12-08 使用者回報：每次更新後命盤壞掉，頁底版本還是舊的）
// 新版 service worker 接手開著的舊頁面時一定要重新載入，不然舊頁面之後才載入的檔案是新版、和記憶體裡的舊版混在一起。

/** 假的 navigator.serviceWorker：controller＝這一頁開啟時有沒有 service worker 管；afterUpdate＝檢查完 sw.js 後的狀態 */
function fakeSW({ controlled = true, afterUpdate = {}, fail = false } = {}) {
  const listeners = [];
  const reg = {
    installing: null,
    waiting: null,
    checks: 0,
    fail,
    async update() {
      this.checks += 1;
      if (this.fail) throw new TypeError('Failed to update a ServiceWorker');
      Object.assign(this, afterUpdate);
    },
  };
  const container = {
    controller: controlled ? {} : null,
    addEventListener(type, fn) { if (type === 'controllerchange') listeners.push(fn); },
    async getRegistration() { return reg; },
    takeOver() { listeners.forEach((fn) => fn()); },
  };
  Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: container }, configurable: true, writable: true });
  return { container, reg };
}

test('新版 service worker 接手（瀏覽器自己檢查到的也算）：開啟時已經有 service worker 管的頁面重新載入一次；第一次安裝的接手不重載', () => {
  const { container } = fakeSW();
  watchControllerChange(container);
  container.takeOver();
  container.takeOver(); // 同一頁再收到一次也只重載一次
  assert.equal(reloads, 1);
  // 第一次安裝：這一頁本來就是從網路抓的同一版，接手後不用重載
  newPage();
  reloads = 0;
  const first = fakeSW({ controlled: false });
  watchControllerChange(first.container);
  first.container.takeOver();
  assert.equal(reloads, 0);
  // 沒有 service worker 的瀏覽器：什麼都不做、不出錯
  assert.doesNotThrow(() => watchControllerChange(undefined));
});

test('App 檢查到新版：請 service worker 更新；新版安裝中就等它接手再重載，不先重載（先重載還是舊版）', async () => {
  const { container, reg } = fakeSW({ controlled: false, afterUpdate: { installing: {} } });
  watchControllerChange(container);
  let toasts = 0;
  assert.equal(await checkForUpdate({ onUpdating: () => { toasts += 1; } }), true);
  assert.equal(reg.checks, 1);
  assert.equal(toasts, 1);
  assert.equal(reloads, 0);
  // 這一頁開啟時沒有 service worker 管，但 App 已經決定要換新版：接手時也要重載
  container.takeOver();
  assert.equal(reloads, 1);
});

test('service worker 早就是新版、這一頁錯過了接手：直接重新載入一次；同一個新版不再重載', async () => {
  fakeSW({ afterUpdate: {} });
  assert.equal(await checkForUpdate(), true);
  assert.equal(reloads, 1);
  newPage();
  assert.equal(await checkForUpdate(), false);
  assert.equal(reloads, 1);
});

test('更新失敗（連不上、sw.js 抓不到）：不重載，留在目前這一版照常用；下次回到 App 可以再試', async () => {
  const { reg } = fakeSW({ fail: true });
  assert.equal(await checkForUpdate(), false);
  assert.equal(reloads, 0);
  reg.fail = false;
  reg.installing = {};
  assert.equal(await checkForUpdate(), true);
  assert.equal(reg.checks, 2);
  assert.equal(reloads, 0);
});

test('記不住「已經重載過」（瀏覽器封鎖網站資料）：沒有新版要裝時不重載（不會停不下來），新版接手時照樣重載', async () => {
  setStorage(blockedStorage);
  fakeSW({ afterUpdate: {} });
  assert.equal(await checkForUpdate(), false);
  assert.equal(reloads, 0);
  newPage();
  const { container } = fakeSW({ afterUpdate: { installing: {} } });
  watchControllerChange(container);
  assert.equal(await checkForUpdate(), true);
  container.takeOver(); // 接手只會發生一次，重載不會停不下來
  assert.equal(reloads, 1);
});
