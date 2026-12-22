// 手機尺寸的端對端測試（e2e-testing 技能）。用法：npm run test:e2e
// ・本機：Chromium＋iPhone 13 尺寸（雲端工作階段只預裝 Chromium）
// ・CI：另外設 PW_WEBKIT=1 安裝並跑 WebKit（Safari 的引擎），更接近 iPhone 實機
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// 本機和 CI 用同一組字型（原因見 fonts.conf）：瀏覽器會繼承這個環境變數。要用機器上原本的字型跑，自己先設好 FONTCONFIG_FILE
if (process.platform === 'linux') process.env.FONTCONFIG_FILE ||= fileURLToPath(new URL('./tests/e2e/fonts.conf', import.meta.url));

const iphone = devices['iPhone 13'];
const projects = [{ name: 'iphone-chromium', use: { ...iphone, browserName: 'chromium' } }];
if (process.env.PW_WEBKIT) projects.push({ name: 'iphone-webkit', use: { ...iphone, browserName: 'webkit' } });

// 測的是哪一份網站：平常是原始檔；CI 先跑 npm run build:site，再設 SITE_DIR=_site 測真的要上線的那一份（去掉註解和空白）
const site = process.env.SITE_DIR ? ` "${process.env.SITE_DIR}"` : '';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // 每條測試各開一個全新的頁面、自己準備資料，彼此不共用：同一個檔案裡的也能分頭跑。
  // CI 用 --shard 拆成好幾份，沒有這個設定的話一個檔案只能整份放在同一份裡，拆了等於沒拆
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    // 預設關掉動畫（系統「減少動態效果」）：測的是功能與結果，避免等動畫；另有一組測試專門開著動畫跑
    reducedMotion: 'reduce',
    baseURL: 'http://127.0.0.1:4173',
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects,
  webServer: {
    command: `node scripts/serve.mjs 4173${site}`,
    url: 'http://127.0.0.1:4173/',
    // 指定了要測哪一份時一定自己開伺服器：接到別人開著的（原始檔的）會測錯份
    reuseExistingServer: !process.env.CI && !process.env.SITE_DIR,
  },
});
