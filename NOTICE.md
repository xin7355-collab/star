# 第三方來源與授權

## 直接內含的程式（`vendor/`，由 `npm run build:vendor` 從固定版本重新產生）

| 檔案 | 來源 | 授權 |
|---|---|---|
| `vendor/astronomy.min.js` | [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1.19（Don Cross） | MIT，`LICENSES/astronomy-engine-MIT.txt`，檔頭保留 |
| `vendor/lunar.js`、`vendor/shared-chunk.js` | [lunar-typescript](https://github.com/6tail/lunar-typescript) 1.8.6（6tail）：農曆、節氣、八字、大運、黃曆宜忌 | MIT，`LICENSES/lunar-typescript-MIT.txt` |
| `vendor/iztro.js` | [iztro](https://github.com/SylarLong/iztro) 2.6.5（SylarLong）：紫微斗數排盤；連同 lunar-lite 0.2.9、i18next 26.7.2、dayjs 1.11.23 | 皆 MIT，`LICENSES/iztro-MIT.txt`、`lunar-lite-MIT.txt`、`i18next-MIT.txt`、`dayjs-MIT.txt` |

i18next 以 `overrides` 從 iztro 預設的 23.x 升到 26.7.2，修掉 npm audit 回報的 GHSA-6jcc-5g8w-32mx；
升級前後 6 組紫微命盤輸出逐字相同。

## 按了才下載的手部辨識（`vendor/mediapipe/`，由 `npm run build:mediapipe` 從固定版本重新產生，逐檔核對 SHA-256）

| 檔案 | 來源 | 授權 |
|---|---|---|
| `vendor/mediapipe/vision_bundle.mjs`、`vision_wasm_internal.js`、`vision_wasm_internal.wasm` | [@mediapipe/tasks-vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.2.2（Google）：手部關鍵點辨識的執行環境 | Apache-2.0，`LICENSES/mediapipe-Apache-2.0.txt`；**已修改** `vision_bundle.mjs`：關掉原本一定會開的使用量回報（每 60 秒 POST 到 odml.pa.googleapis.com），檔頭有說明 |
| `vendor/mediapipe/hand_landmarker.task` | [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) 模型 float16/1 | Apache-2.0，同上；未修改 |

這組約 22MB，不放進 service worker 的預先快取：使用者在掌紋按「自動找三個位置」才下載，存進獨立快取（App 換版不重抓）。
照片只在手機上辨識，不上傳（`tests/e2e` 用真的模型跑一次，確認沒有任何外部請求）。

## 來自 skl 技能庫

| 檔案 | 來源 | 授權 |
|---|---|---|
| `worker/model_router.cjs`、`worker/router_cases.json` | [xin7355-collab/skl](https://github.com/xin7355-collab/skl) `xin-toolkit/skills/ai-model-router/assets/`（原封不動複製；更新時從 skl 重新複製） | skl repo 為 MIT（Copyright (c) 2025 Alireza Rezvani），`LICENSES/skl-MIT.txt` |
| `.claude/skills/` | 同上，由 app-bootstrap 安裝的開發用技能（不會部署到網站） | 同上；個別技能另附的 LICENSE 以該檔為準 |
| `vendor/hairline/kernel.js` | 同上 repo 的 hairline-create 技能附的 `kernel.js`（npm 套件 @lucasmarkes/hairline 的 src/core，檔頭 sha256:8e2abcbd…）：線條插圖的繪圖引擎。原文不動，只加出處註解和檔尾的 `export default HL;`；由 `node scripts/build-illos.mjs` 重新產生 | MIT（Copyright (c) 2026 Lucas Marques），`LICENSES/hairline-MIT.txt` |
| `scripts/illos/*.js`（產生 `js/ui/illos/*.js`） | 本專案自己畫的 9 張線條插圖，照 hairline-create 技能的格式和十條規則寫、用技能的 look.mjs 檢查；`records`（分隔卡前傾後仰）參考技能範例 riffle 的做法 | 參考部分同上（MIT，Lucas Marques） |
| `scripts/floor-guard.mjs` | 同上 repo 的 constraint-driven-development 技能附的 `references/floor-guard.md` 參考實作（原出處 [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills)）改寫：加上本專案的規則、斷言改成看淨增減、中文訊息 | MIT（Copyright (c) 2025 Addy Osmani），`LICENSES/agent-skills-MIT.txt` |

## 由工具產生的資料

| 檔案 | 產生方式 | 授權 |
|---|---|---|
| `js/core/zh-data.js` | `scripts/gen-zh-map.py` 用 [OpenCC](https://github.com/BYVoid/OpenCC)（opencc-python-reimplemented 0.1.7）把 lunar-typescript 的簡體字串轉成台灣繁體 | 對照資料源自 OpenCC 字典，Apache-2.0，`LICENSES/opencc-Apache-2.0.txt` |
| `js/core/kangxi-data.js` | `scripts/gen-kangxi.py` 由 Unicode Unihan 資料庫（經 npm 套件 [cjk-unihan](https://github.com/texh/cjk-unihan) 0.0.3 取得，下載時核對 sha512）的 kRSKangXi 換算康熙筆畫、kMandarin 改成數字聲調拼音；只收 Big5 範圍 13063 字 | Unihan © Unicode, Inc.，Unicode 授權，`LICENSES/unicode-LICENSE.txt`（資料已修改）；cjk-unihan 套件本身 MIT |
| `js/core/iching-zhouyi-data.js` | `scripts/gen-zhouyi.py` 把[維基文庫](https://zh.wikisource.org/)三份錄文逐字比對後產生：「周易/各卦」64 頁、《十三經注疏》阮元校刻本《周易注疏》卷一到卷六、《四部叢刊》影宋本《周易》王弼注（頁面版本固定在 `scripts/zhouyi-sources.json`）；每個字至少兩個版本支持，取捨逐條記在 `docs/zhouyi-text.md`。只收經文與彖傳、大象、小象（不收注疏、文言） | 《周易》原文屬公有領域；標點與分段取自維基文庫「周易/各卦」頁，依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 標示出處，本 App 改動了字形與 61 處字句、標點（見 `docs/zhouyi-text.md`） |
| `js/core/ephem-fix.js`（星曆修正表） | `scripts/gen-ephem-fix.py` 算出 [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1.19 和 NASA JPL DE440 星曆的差距（1899～2050 年），只存差距，不含星曆檔本身；DE440 經 PyPI 套件 naif-de440 2020.12.21.1 取得，用 jplephem 2.24 讀 | DE440 是美國政府的公開資料；astronomy-engine、naif-de440、jplephem 皆 MIT |
| `tests/fixtures/human-design-de440.csv`（人類圖的標準答案，只用在測試） | `scripts/gen-hd-reference.py` 用 [bodygraph-api](https://github.com/AnthonyDavidAdams/bodygraph-api)（21a7c5a）和 DE440 算 220 個隨機挑的時刻，不是任何人的生日 | 程式 MIT，`LICENSES/bodygraph-api-MIT.txt` |
| `js/core/tiaohou.js`（調候引文） | 清代《窮通寶鑑》（余春台編，原名《欄江網》）十天干 × 12 個月的調候用神與摘句，手工整理；`scripts/check-tiaohou.py` 把每條引文和兩份錄文逐字比對：[維基文庫](https://zh.wikisource.org/)「穷通宝鉴」第 2294674 版、udn 部落格 DejaVu 的繁體錄文（兩份只用來核對，例外記在 `docs/DECISIONS.md` 2026-12-07 八字補強）。白話補充是本 App 自己寫的 | 《窮通寶鑑》原文屬公有領域；標點是本 App 加的；維基文庫錄文依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 標示為核對來源 |

## 政府公告的分類標準

| 檔案 | 來源 | 收錄內容 |
|---|---|---|
| `js/core/occupations.js` | 中華民國職業標準分類（第 6 次修訂），行政院主計處 2010 年 5 月公告、同年 5 月 1 日起實施；2023 年 9 月起由勞動部統計處維護。取自勞動部統計處網站的「職業標準分類電子書」與「第 6 次修訂版與國際職業標準分類對照表」（PDF） | 10 大類、39 中類、125 小類、380 細類的代碼與名稱（照原文；PDF 抽出的相容字已轉成一般字）。搜尋用的口語叫法有一部分取自官方說明裡「某職稱應歸入某細類」的職稱，其餘為本 App 自編 |

每個職業的工作性質、行業五行、收入／穩定／自由／生活平衡、AI 影響、入行方式，是本 App 依工作內容自行歸類，不是官方內容，與官方無關。

## 政府統計資料

| 檔案 | 來源 | 收錄內容 |
|---|---|---|
| `js/core/wages.js` | 勞動部「114 年職類別薪資調查報告」表 3（全時受僱員工人數、薪資－按職類分），勞動部統計處 | 約 180 個職類的 114 年 7 月平均經常性薪資、113 年全年平均薪資所得（照原文數字）。職類對到官方職業代碼、常見工作，是本 App 依職類名稱對照，不是官方內容 |
| `js/core/wages.js` 的 `STALL_STATS` | 行政院主計總處「112 年攤販經營概況調查」（111 年 7 月～112 年 6 月）新聞稿，以及中央社 2024-05-29、2024-06-01 引用該調查的報導 | 全部攤販、小吃食品及飲料類、服務類（含遊戲攤）的平均每攤年營收與利潤，生鮮蔬菜、水果類的利潤（照原文數字，萬元）。攤販種類對到哪一大類是本 App 的對照；服飾、飾品雜貨沒有找到 112 年的單項數字，用全部攤販的平均並在畫面標明 |

## 心理測驗題目

| 檔案 | 來源 | 授權 |
|---|---|---|
| `js/core/quiz.js`（性格 20 題） | Mini-IPIP（Donnellan, Oswald, Baird & Lucas, 2006, *Psychological Assessment*），題目出自 [International Personality Item Pool（IPIP）](https://ipip.ori.org/) | IPIP 題目為公開領域；中文由本 App 翻譯 |
| `js/core/quiz.js`（職業興趣 36 題） | 本 App 依何倫（Holland）職業興趣理論自行撰寫 | 本專案 |

常用的 O*NET Interest Profiler 是 CC BY-ND 4.0（不允許改作），翻成中文就違反授權，所以沒有使用它的題目。

## 參考後以 JavaScript 重寫（MIT，保留原作者聲明）

| 本專案檔案 | 參考來源 | 參考內容 |
|---|---|---|
| `js/core/astro.js` | lilith-diviner `scripts/astrology.py`；tianji `scripts/fortune_calc.py` | 行星視黃經算法、上升點與天頂公式（以 lilith-diviner 結果交叉驗算） |
| `js/core/natal.js` | lilith-diviner `scripts/astrology.py` `date_ranges()` | 出生時間未知時以當天抽樣給範圍，而非假設午夜 |
| `js/core/tz.js` | lilith-diviner `scripts/astrology.py` `parse_datetime()` | 日光節約「不存在／重複」時刻的檢查 |
| `js/core/zodiac.js` | lilith-diviner `scripts/astrology.py` | 相位容許度 |
| `js/core/tarot.js` | lilith-diviner `scripts/draw.py` | 均勻不放回抽牌、逆位機率、牌陣位置 |
| `js/core/synastry.js` | tianji `scripts/fortune_calc.py` | 星座相位分數表、多人合盤取「人對均值」 |
| `js/core/bazi.js` | lilith-diviner `scripts/bazi_engine.py`；tianji `scripts/fortune_calc.py` | 23 點換日（sect 1）的選擇；地支六沖、相刑、相害、相破表；真太陽時的均時差公式 |
| `js/core/chenggu.js` | tianji `scripts/fortune_calc.py`、`references/weight-tables.md` | 袁天罡稱骨的年、月、日、時骨重表（歌訣為古代流傳文本，轉為繁體） |
| `js/core/iching.js` | taibu `packages/core/src/domains/meihua/calculate.ts`（taibu-core 4.1.0，commit 4b2a51a） | 梅花總斷的先後（互變俱生／俱剋、無生氣、先吉後凶）、乾坤取變卦之互、體卦旺衰與體黨用黨只論輕重；「無生氣」改成至少兩個剋體才算 |
| `js/core/liuyao.js` | taibu `packages/core/src/domains/liuyao/calculate.ts`（同上版本） | 納甲、六神、世應表；月建日辰旺衰、月破、暗動日破、旬空真假、動變、用神多現的取捨、伏神、應期的條目；八宮卦序改用演算法推出並與其表逐卦核對（64/64 一致） |
| `js/core/human-design.js`、`js/core/bodygraph.js` | natalengine（3bc979b）`src/calculators/`；bodygraph-api（21a7c5a）`bodygraph/`；hdkit（95af7ee） | 三份的輪盤順序、九個中心的閘門、36 條通道逐格核對；四個箭頭看哪一顆、第幾調；人體圖的座標是自己排的。公開參考圖的 104 格由前兩個專案的測試轉錄，放在 `tests/human-design.test.js` |

- lilith-diviner：Copyright (c) 2026 Erfan (Erfan817)，MIT，`LICENSES/lilith-diviner-MIT.txt`
- tianji：Copyright (c) 2026，MIT，`LICENSES/tianji-MIT.txt`
- taibu-core（[hhszzzz/taibu](https://github.com/hhszzzz/taibu) 的 `packages/core`）：Copyright (c) 2026 hhszzzz，MIT，`LICENSES/taibu-core-MIT.txt`。
  注意 taibu repo 根目錄（`src/` 等）是 AGPL-3.0，本專案只參考 MIT 的 `packages/core`，沒有碰 AGPL 部分。
- [natalengine](https://github.com/Unforced-Dev/natalengine)：Copyright (c) 2024 unforced，MIT，`LICENSES/natalengine-MIT.txt`。
  `src/data/gene-key-labels.js` 的文字不在它的 MIT 範圍內，沒有使用。
- [bodygraph-api](https://github.com/AnthonyDavidAdams/bodygraph-api)：Copyright (c) 2026 Anthony David Adams，MIT，`LICENSES/bodygraph-api-MIT.txt`。
  `contrib/swisseph_engine` 用的 Swiss Ephemeris 是 AGPL，沒有使用。
- [hdkit](https://github.com/jdempcy/hdkit)：Copyright (c) 2023 Jonah Dempcy，MIT，`LICENSES/hdkit-MIT.txt`

人類圖（Human Design System）的原書解讀有著作權、名稱有商標申請：類型、閘門、通道這些名稱只用來指同一個東西，
每一句解說都是本專案自己寫的，沒有引用或翻譯原書；本 App 和創始人的機構沒有關係。

## 只參考做法、沒有複製任何程式碼或文案

下列專案沒有 LICENSE 檔（預設保留所有權利），本專案只參考「概念」，程式、文案、圖片皆為自行撰寫：

- rita860503-sketch/-V1：瑪雅密碼 A～E 的計算規則（規則本身依 V1 程式行為重寫，關鍵字為自行撰寫；規則出處沒驗到）、勾選才展開欄位的漸進式表單
- YX-NAS/sbti-miniapp：分享海報、期間切換、分數長條、配對表資料結構的概念
- yushuangming/Horoscope：記住使用者星座的概念

塔羅牌義、運勢計分規則、配對文案、八字十神與流年解說、紫微主星簡介、生命靈數解說皆為本專案自行撰寫。
姓名學 81 數理的白話解說、三才生剋說明、綜合解讀與稱骨白話、時機與偏財說明也都是自行撰寫；
81 數理的傳統名稱（如「旱苗逢雨」）為通行說法。曾用 shunshi-naming-core（MIT）的 81 數理與三才分級做交叉比對，
但沒有複製它的資料或文字。
