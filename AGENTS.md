# 給 AI 程式助手（Codex 等）的守則

這個專案的完整守則在 `CLAUDE.md`（寫給 Claude Code，內容一樣適用）；品質底線在 `CONSTRAINTS.md`；
請 AI 檢查、找優化空間時，先讀 `docs/REVIEW-BRIEF.md`。

最重要的幾條：

- 使用者的生日、名單、紀錄只能留在手機（localStorage、IndexedDB）：不得新增任何把資料送出去的請求、分析或追蹤。
- 不能為了讓檢查通過而放寬 `CONSTRAINTS.md`（刪測試、加 skip、拿掉斷言、調低門檻、加忽略註解）；真的要放寬先問使用者。
- 畫面文字、註解、commit 訊息一律用台灣繁體中文；第三方程式只收 MIT 等相容授權，並登記在 `NOTICE.md`。
- 新增前端檔案要加進 `sw.js` 的 `ASSETS`，並同時改 `js/version.js`、`sw.js`、`version.json` 的版本號；
  改了 import 關係要跑 `node scripts/gen-preload.mjs`。
- `vendor/`、`worker/dist/`、`js/core/*-data.js`、`js/core/career-ids.js`、`js/ui/illos/` 是產生的檔案：改來源再重新產生（指令見 `docs/REVIEW-BRIEF.md`）。
- 收尾跑 `npm run check`、`npm test`、`npm run test:e2e`；動到畫面再跑 `npm run qa:design`、`npm run qa:copy`。
- 只被要求「檢查」時，先回報建議、不要直接改程式。
