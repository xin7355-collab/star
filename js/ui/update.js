// 版本自動更新：手機上開著舊版頁面時，偵測到 version.json 的版本不同，就請 service worker 更新；新版接手後重新載入一次。
// 為什麼要主動檢查：service worker 先用快取開啟（秒開、離線可用），不檢查的話使用者會一直看到舊版。
// 為什麼「新版接手就重新載入」：新版 service worker 一接手，這一頁之後才載入的檔案都從新版快取來，
// 開著的舊頁面記憶體裡卻是舊版的檔案，兩版混在一起就壞（2026-12-08 使用者回報：每次更新後命盤都顯示
// 「Indirectly exported binding name … is not found」，頁底版本還是舊的）。
// 防止無限重載：只在「新版接手」或「同一個新版本在這個分頁第一次」時重載（sessionStorage 記住）。

import { APP_VER } from '../version.js';

const RELOAD_KEY = 'star.reloadedFor';
// 每一頁（window）各自的狀態：重新載入後是新的 window，狀態自然歸零
const pages = new WeakMap();
function pageState() {
  let s = pages.get(window);
  if (!s) pages.set(window, (s = { reloading: false, wanted: false }));
  return s;
}

function reloadOnce() {
  const s = pageState();
  if (s.reloading) return; // 版本檢查和新版接手同時要重載：只重載一次
  s.reloading = true;
  window.location.reload();
}

async function fetchRemoteVersion() {
  if (navigator.onLine === false) return null; // 離線時不必問，也避免瀏覽器記一筆失敗請求
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.version === 'string' ? data.version : null;
  } catch {
    return null; // 離線或暫時連不上：照用目前版本，不打擾使用者
  }
}

function alreadyReloadedFor(version) {
  try {
    return sessionStorage.getItem(RELOAD_KEY) === version;
  } catch {
    return false;
  }
}

/** 記下「這一版已經重載過」；記不住（瀏覽器封鎖網站資料）就回 false，讓呼叫的人不要重載 */
function markReloaded(version) {
  try {
    sessionStorage.setItem(RELOAD_KEY, version);
    return sessionStorage.getItem(RELOAD_KEY) === version;
  } catch {
    return false;
  }
}

/**
 * 新版 service worker 接手這一頁（controllerchange）就重新載入。開 App 時就要掛上，不能等檢查到新版才掛：
 * 瀏覽器自己也會檢查 sw.js（打開 App 時、隔一段時間），新版裝好就直接接手，不會經過 checkForUpdate——
 * 以前只在 checkForUpdate 裡掛，這種接手沒人重載，舊頁面就混到新版檔案。
 * 第一次安裝（這一頁開啟時還沒有 service worker 管）的接手不重載：這一頁的檔案本來就是從網路抓的同一版。
 * 新版接手只會發生一次，所以這裡的重載不會停不下來。
 */
export function watchControllerChange(container = globalThis.navigator?.serviceWorker) {
  if (!container) return;
  const hadController = !!container.controller;
  container.addEventListener('controllerchange', () => {
    if (hadController || pageState().wanted) reloadOnce();
  });
}

export async function checkForUpdate({ onUpdating } = {}) {
  const remote = await fetchRemoteVersion();
  if (!remote || remote === APP_VER || alreadyReloadedFor(remote)) return false;
  const container = globalThis.navigator?.serviceWorker;
  const reg = container ? await container.getRegistration().catch(() => null) : null;
  if (reg) {
    onUpdating?.(remote);
    pageState().wanted = true; // 這一頁開啟時就算還沒有 service worker 管，新版接手時也要重載
    try {
      await reg.update();
    } catch {
      return false; // 連不上或 sw.js 抓不到：留在目前這一版（整頁同一版，照常能用），下次回到 App 再檢查
    }
    // 新版正在安裝：裝好接手時 watchControllerChange 會重載；安裝失敗就留在目前這一版，下次再試
    if (reg.installing || reg.waiting) return true;
    // 沒有要裝的新版：service worker 早就是新版、只是這一頁錯過了接手，重新載入就是新版
  }
  // 記不住「已經重載過」（瀏覽器封鎖網站資料）就不重載：以前照樣重載，新版一直裝不起來時，每次回到 App 都會再重載、停不下來
  if (!markReloaded(remote)) return false;
  if (!reg) onUpdating?.(remote);
  reloadOnce();
  return true;
}

export function startUpdateWatcher(options) {
  checkForUpdate(options);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate(options);
  });
}
