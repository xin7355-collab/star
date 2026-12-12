---
paths:
  - js/core/topics.js
  - js/core/topics-texts.js
  - js/core/master-texts.js
  - js/core/synthesis.js
  - js/core/synthesis-texts.js
  - js/core/maya-master.js
  - js/core/couple.js
  - js/core/jobs.js
  - js/core/work-fit.js
  - js/ui/master.js
  - tests/helpers/copy-lint.js
  - scripts/copy-rules.mjs
---
# 老師卡文案：硬規則

改老師卡（`masterCard`）的字之前先讀 `docs/specs/teacher-voice.md`。

1. 口吻：專業（寫命理依據）、明確（直接斷）、簡單（一句一件事）。斷語不用「老師看你的…：」開場。
2. 不用猜測語（可能、或許、似乎、比較容易…）、App 腔（各系統、分數、算出來…）、解說算法（看每一年…有沒有…）。
   規則在 `scripts/copy-rules.mjs` 的 `VOICE_RULES`，`lintMaster` 和 `npm run qa:copy` 都會擋。
3. 年份帶實歲：`2030（42 歲）`，用 `js/core/age.js`；歲數用 `bazi.birthYear`，不用 `pillarYear`。大運、大限標虛歲。
4. 不寫定論、不嚇人；只改講法，不改計算出來的判斷。
