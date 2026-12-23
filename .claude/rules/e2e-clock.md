---
paths:
  - tests/e2e/**
---
# E2E 的日期與時鐘

- `tests/e2e/app.spec.js` 每條測試開始前，`pinDate` 把頁面裡的「現在」固定從 2026-12-18 10:00（台北）開始、照樣會走（只換 `Date`）。
  斷言寫死年紀、年份、輸入範圍、那一年的好壞（例如「2026 年（36 歲）偏守」）不用另外設時鐘；要測別的日子在測試裡呼叫 `page.clock.setFixedTime`／`install`，會蓋過去。
- 不要改成在 beforeEach 呼叫 `page.clock.install`：計時器、requestAnimationFrame、performance 會整套變成假的，
  量捲動的期間列測試和「換版」數載入檔案的測試會壞（假的 `performance.getEntriesByType` 永遠是空的）。
- 測試裡用了 `page.clock` 之後，頁面的 requestAnimationFrame 就是假的計時器，連等三格也可能都在畫面更新之前跑完
  （手機羅盤換寬度後量到舊的字級 10.8px，WebKit 三次紅兩次）。等畫面更新一律用 `frames(page)`，換寬度用 `resizeTo(page, 寬)`，不要自己寫 rAF。
- `browser.newContext()` 開的第二支手機不會套到 `pinDate`，要自己呼叫它的 `page.clock`。
- 期望值不要在 Node 端用 `new Date()`／`Date.now()` 算：頁面裡的日子和真的日子不一樣。
- 懷疑有斷言跟著真的日期走：照 `docs/DECISIONS.md` 第四十二輪的做法，把機器的時鐘挪到未來跑一次整套。
