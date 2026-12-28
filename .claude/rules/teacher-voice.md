---
paths:
  - js/core/topics.js
  - js/core/topics-texts.js
  - js/core/master-texts.js
  - js/core/synthesis.js
  - js/core/synthesis-texts.js
  - js/core/*-master.js
  - js/core/master-basis.js
  - js/core/data-gap.js
  - js/core/span.js
  - js/core/couple.js
  - js/core/jobs.js
  - js/core/work-fit.js
  - js/core/palm-texts.js
  - js/core/name.js
  - js/core/today-story.js
  - js/core/span-story.js
  - js/core/sky-day.js
  - js/core/jiehuo-story.js
  - js/ui/master.js
  - js/ui/story.js
  - js/ui/fold.js
  - tests/helpers/copy-lint.js
  - scripts/copy-rules.mjs
  - scripts/chart-facts.mjs
---
# 老師卡文案：硬規則

改老師卡（`masterCard`）或「老師說」（`storyBody`）的字之前先讀 `docs/specs/teacher-voice.md`。

1. 口吻：專業（寫命理依據）、明確（直接斷）、簡單（一句一件事）。斷語不用「老師看你的…：」開場。
2. 不用猜測語（可能、或許、似乎、比較容易…）、App 腔（各系統、分數、算出來…）、解說算法（看每一年…有沒有…）。
   規則在 `scripts/copy-rules.mjs` 的 `VOICE_RULES`，`lintMaster` 和 `npm run qa:copy` 都會擋。
3. 年份帶實歲：`2030（42 歲）`，用 `js/core/age.js`；歲數用 `bazi.birthYear`，不用 `pillarYear`。大運、大限標虛歲。
4. 不寫定論、不嚇人；沒有訊號就寫「沒有明顯的好壞」，不硬挑。判斷不對就改計算，不要只把話講圓（2026-12-22 使用者同意，
   以前寫「只改講法、不改判斷」）：要有依據、全 App 同一個答案、前後差多少記進 `docs/DECISIONS.md`。只是改字時照算出來的寫。
5. 看得到的字不用術語：斷語、結論、怎麼做、搭配看的說明、「老師說」的白話。術語（忌神、身強、日支、相位、化忌…）
   只放在「為什麼」和「看推算過程」裡。規則是 `copy-rules.mjs` 的 `JARGON`；擋到時改講法，不要加白名單。
6. 版面：結論在外面，推算過程用 `asProcess()`／`processFold()` 收起來；存到紀錄、存成圖卡、加到行事曆放在老師卡的 `tail`，
   不要跟著收；看完結論就會想按的（綜合解讀的「一張圖看完」「整本報告」）放 `act`，在三行結論下面，「存到紀錄」跟它們同一排
   （三顆在 390 寬要排得進一行，卡片才不超過 1.6 屏：按鈕的字要短）。
   要帶到摺疊裡的段落用 `scrollToSection()`（會先打開摺疊）。
7. 口吻範本是當面算命的老師（spec 的「口吻範本」）：先總評、比喻、兩面講、人生分大段、具體時間、備案、
   最後一句「老師叮嚀」（`closing`，依算出來的結果組，不能每張都同一句；不重講斷語和三行結論（標題和「怎麼做」都算，
   撞到非講不可的話就給那一點 `sumSo` 短版），`restated()` 會擋；
   不再判一次看得到的年份好壞，只講做法，`restatedYear()` 會擋）。
   總評要有計算依據，不是每個人都說好命。
   斷語講總評、三行結論講細節：斷語不逐字重講三行結論（「」裡的字照算，lintMaster 和文案稽核 I 類擋）；
   斷語已經講完的那一點標 `inVerdict: true`，三行結論跳過、完整解讀照列，非講不可的做法寫進叮嚀。
8. 逐字稿是使用者家人朋友的真實命盤：不進 repo、不引用原話、不寫任何人名、生日、工作、病史；例子用虛構人物。
   不能學的（醫療飲食主張、投資擇時、生男生女、絕對斷言、貶低職業或人、替別人婚姻貼標籤、暗示花錢化解）
   由 `copy-rules.mjs` 的 `VOICE_BANNED` 擋。
9. 每一點（`points`）標講的是哪段時間，用 `js/core/span.js`；`lintMaster` 會核對年份和期間對不對得上。
   第一層最後一行「看的是」由這些期間組出來（`spanLine()`）；標題已經寫了期間的卡傳 `span: false`，不寫兩次。
10. 每張老師卡都要有「依據與限制」（流派、出處、換年換日、限制）：代號登記在 `js/core/sources.js`、`js/core/date-rules.js`，
    句子寫在 `js/core/master-basis.js` 或那張卡自己的 master 檔。限制句寫程式真的沒看什麼，不寫「你」；改了算法，這一句要一起改。沒有老師卡的頁用 `basisDetails()`。
11. 寫的事要對得回命盤：結論和理由同一個方向（好壞都有就兩邊都講，`tone` 用 `info`）；斷語、叮嚀提到的年份和系統，
    重點或「為什麼」裡要有；同一句不混兩派。`copy-rules.mjs` 的 `crossed()`、`ungrounded()`、`mixedSchools()` 和
    `scripts/chart-facts.mjs` 會擋（`lintMaster`、文案稽核 J 類）。
12. 用到時辰的頁，沒填出生時間時第一層就要講少看了什麼：句子放 `js/core/data-gap.js`，不要各頁自己寫。
