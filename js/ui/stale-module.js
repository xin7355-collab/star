// 換版到一半、手機上新舊版的檔案混在一起時，用到才載入的檔案會對不上記憶體裡一開始就載入的檔案，
// 瀏覽器丟出看不懂的錯誤（2026-12-08 使用者截圖：Safari 的「Indirectly exported binding name 'PILLAR_THEME' is not found」）。
// 重新載入一次通常就好（整頁換成同一版）；只自動試一次，再壞就請使用者把 App 滑掉重開，不會一直重載停不下來。
// 這個檔案刻意不 import 任何東西：換版途中舊頁面也可能載到新版的它，不能依賴別的檔案「只有新版才有」的東西。

const KEY = 'star.staleReloadAt';
// 5 分鐘內只自動重載一次：重載後還是壞，代表不是單純新舊混用，再重載也沒用
const WINDOW_MS = 5 * 60 * 1000;

// 模組對不上（Safari、Chrome、Firefox 的說法）：一定是新舊版混在一起
const LINK = /binding name .+ is not found|does not provide an export named|import not found|ambiguous indirect export/i;
// 檔案下載不到：多半是沒網路、又還沒存進手機（最後一種是 lazy-style.js 載不到用到才載入的樣式表）
const FETCH = /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Failed to load stylesheet/i;

/** 'link'（新舊版混在一起）、'fetch'（檔案下載不到）或 null（其他錯誤，例如計算到一半出錯） */
export function staleKind(err) {
  const msg = String((err && err.message) || err || '');
  if (LINK.test(msg)) return 'link';
  if (FETCH.test(msg)) return 'fetch';
  return null;
}

export const STALE_TEXT = {
  link: 'App 剛更新，手機上新舊版的檔案混在一起了。請把 App 從多工畫面往上滑掉，再重新開啟一次。',
  fetch: '有檔案下載不到，請確認網路後重新開啟 App。',
};

/** 5 分鐘內還沒自動重載過就記下來並回 true；瀏覽器封鎖網站資料（記不住）回 false，免得每次都重載 */
function claimReload(now) {
  try {
    const last = Number(sessionStorage.getItem(KEY)) || 0;
    if (now - last < WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(now));
    return sessionStorage.getItem(KEY) === String(now);
  } catch {
    return false;
  }
}

/**
 * 失敗時畫面要顯示的字；回 null 代表馬上就會自動重新載入，不用顯示。
 * - 新舊版混在一起：先自動重新載入一次；5 分鐘內又發生、或記不住重載過，回能照著做的說明。
 * - 檔案下載不到：不自動重載——重載也一樣下載不到，還會洗掉使用者正在做的事；回網路說明 net
 *   （預設就是 fallback：呼叫的人給的 fallback 本來就是網路說明時不用另外給）。
 * - 其他錯誤：回 fallback。
 */
export function failureText(err, fallback, { net = fallback, reload = () => window.location.reload(), now = Date.now() } = {}) {
  const kind = staleKind(err);
  if (kind === 'fetch') return net;
  if (kind !== 'link') return fallback;
  if (!claimReload(now)) return STALE_TEXT.link;
  reload();
  return null;
}
