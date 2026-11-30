# 效能紀錄（performance-optimization）

## 改了什麼

`index.html` 加上 `<link rel="modulepreload">` 清單（由 `node scripts/gen-preload.mjs` 從 `js/app.js` 的靜態 import 產生，
`tests/pwa.test.js` 檢查清單和程式同步）。原本瀏覽器要一層一層下載 import 才知道下一個檔案，
改成一開始就平行下載，網路越慢差越多。

## 量測方式（2026-11-24）

- Chromium 模擬 iPhone 13、CPU 降速 4 倍、關閉 service worker（模擬第一次開啟）
- 網路：4G（延遲 85ms、下載 9Mbps）、慢速 4G（延遲 150ms、下載 1.6Mbps）
- 每種各跑 3 次取中位數；量「運勢分數出現」與「農民曆出現」的時間（從開始載入算起）

| 網路 | 項目 | 沒有 preload | 有 preload |
|---|---|---|---|
| 4G | 農民曆出現 | 1448 ms | 1329 ms |
| 慢速 4G | 運勢分數出現 | 1724 ms | 1659 ms |
| 慢速 4G | 農民曆出現 | 3068 ms | 2542 ms |

第二次以後開啟由 service worker 快取直接提供，運勢分數約 0.3～0.4 秒出現。

## 沒驗到

- 真的 iPhone Safari 的時間（雲端只有 Chromium 模擬）
- 4G 的「運勢分數出現」那次量測數字沒有留存，表格不列

## 2026-11-24 改版：「今日」成為預設分頁

「今日」一打開就要八字、農曆、時機、偏財模組（含 lunar 約 100KB gzip）。`scripts/gen-preload.mjs` 增加
`EAGER` 清單，把這些動態載入的模組也預載；並修正產生器抓不到壓縮過的 vendor 寫法（`import{…}from"…"`），
原本漏了 `vendor/shared-chunk.js`。

量測方式同上（Chromium 模擬 iPhone 13、CPU 降速 4 倍、模擬第一次開啟、3 次中位數），量「骨架出現」與「今日運勢完成」：

| 網路 | 預載方式 | 骨架出現 | 今日運勢完成 |
|---|---|---|---|
| 4G | 只預載靜態模組 | 1055 ms | 1609 ms |
| 4G | 加預載，大檔排最前 | 1524 ms | 1590 ms |
| 4G | 加預載，畫面模組先、大檔在後（採用） | 1451 ms | 1516 ms |
| 慢速 4G | 只預載靜態模組 | 1615 ms | 2846 ms |
| 慢速 4G | 加預載，大檔排最前 | 2512 ms | 2592 ms |
| 慢速 4G | 加預載，畫面模組先、大檔在後（採用） | 1785 ms | 2376 ms |

結論：大檔排最前面會搶走頻寬，骨架延後近 1 秒；畫面模組先、大檔在後，內容完成時間在慢速 4G 快約 17%，
骨架只晚 0.2 秒、內容緊接著出現。第一次開啟傳輸約 244KB；姓名分析用的康熙筆畫資料（約 85KB）只有打開那個工具才下載。

## 2026-11-30：第一次打開不再下載職業目錄

`node scripts/perf-budget.mjs`（index.html 宣告的樣式表、預載模組、入口程式，gzip 後）：

| | 檔案數 | 第一次打開要下載 |
|---|---|---|
| 改之前 | 54 | 413.9KB |
| 改之後 | 52 | 332.9KB（少 81KB，約兩成） |

原因：載入名單時（records.js）要檢查「工作與未來方向」存的代號有效，原本因此 import 整份職業目錄
（jobs 36.9KB、occupations 27.6KB、wages 6.9KB、work-profile 14.5KB），每次打開都下載，其實只有打開工作工具才用得到。
改成名單驗證只用代號清單（`js/core/career-ids.js`，`node scripts/gen-career-ids.mjs` 產生，3.6KB），驗證規則不變：
新舊兩版用 2 萬組隨機輸入比對，結果完全一樣。效能預算從 450KB 收到 360KB，職業目錄被拉回首屏會被擋
（`tests/career-ids.test.js` 也直接檢查預載清單）。

沒驗到：真的 iPhone 上快多少（雲端只有模擬）。照前面的量測，慢速 4G 每 100KB 大約多 0.5 秒下載，加上手機解析 JavaScript 的時間。

