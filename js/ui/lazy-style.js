// 用到才載入的樣式表（擲銅錢龜殼、樂透星落這類全畫面儀式）：第一次打開 App 不用下載，第一次打開儀式時才抓。
// 網址由呼叫的模組用 import.meta.url 算：新版接手前後，程式和樣式都從同一個 v/版本~打開的時間/ 資料夾拿，不會新舊混用。
// 載不到（沒網路又還沒存進手機）或太久沒回應就 reject，訊息讓 stale-module.js 認得是「檔案下載不到」：
// 呼叫的地方改用不需要這份樣式的做法（例如解惑頁直接擲），不會打開一個沒有樣式、整頁亂掉的全畫面。
// 失敗的不記住：網路恢復後再按一次就會重新抓。

const loading = new Map();

/**
 * @param {string|URL} url 樣式表網址
 * @param {{ timeout?: number, doc?: Document }} [opts] doc 讓單元測試換成假的 document
 * @returns {Promise<void>}
 */
export function loadStyle(url, { timeout = 8000, doc = globalThis.document } = {}) {
  const href = String(url);
  const known = loading.get(href);
  if (known) return known;
  const job = new Promise((resolve, reject) => {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    const fail = (why) => {
      clearTimeout(timer);
      link.remove();
      loading.delete(href);
      reject(new Error(`Failed to load stylesheet（${why}）：${href}`));
    };
    const timer = setTimeout(() => fail('太久沒有回應'), timeout);
    link.addEventListener('load', () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
    link.addEventListener('error', () => fail('下載不到'), { once: true });
    doc.head.append(link);
  });
  loading.set(href, job);
  return job;
}
