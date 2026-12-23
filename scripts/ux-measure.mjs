// 介面健檢的量測（ui-audit 第一階段、第三階段前後對照用）：用真的瀏覽器在 iPhone 13 尺寸打開每一頁、每個命盤工具、
// 每個占卜面板，量使用者在手機上實際會遇到的事——頁面要滑幾個螢幕、最小的字、太小的按鈕、工具切換要等多久、
// 一頁有幾個收起來的摺疊、橫向會不會超出。另外存每一頁最上面一屏的截圖，給人眼看。
//
// 用法：node scripts/ux-measure.mjs [輸出資料夾]   （預設 test-results/ux-measure；只在本機跑，不連外）
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = process.argv[2] || `${ROOT}test-results/ux-measure`;
const hex = (n) => n.toString(16).padStart(16, '0');
const raw = (year, month, day, time) => ({ calendar: 'solar', era: 'ad', year, month, day, leap: false, knowTime: !!time, time: time || '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
const PEOPLE = [
  { id: `p-${hex(1)}`, name: '我', fullName: '王小明', gender: '男', bloodType: 'O', self: true, createdAt: '2026-11-24T00:00:00.000Z', raw: raw(1990, 8, 15, '06:20') },
  { id: `p-${hex(2)}`, name: '媽媽', fullName: '陳美玲', gender: '女', bloodType: 'A', relation: 'parent', createdAt: '2026-11-24T00:00:00.000Z', raw: raw(1962, 11, 20, '09:00') },
];

/** 這一頁（看得到的部分）的量測：在瀏覽器裡跑 */
function measure(viewId) {
  const root = document.querySelector(`#view-${viewId}`);
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('details:not([open]) > :not(summary)'); };
  // 最小的字：有直接文字的元素（不含 svg 圖表裡的標籤，那個另外算）
  let minFont = 99; let small12 = 0; let small14 = 0; const smallEx = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('svg') || !vis(el)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    if (!own) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < minFont) minFont = fs;
    if (fs < 12) { small12 += 1; if (smallEx.length < 4) smallEx.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${fs}px「${el.textContent.trim().slice(0, 12)}」`); }
    if (fs < 14) small14 += 1;
  }
  let svgMin = 99;
  for (const t of root.querySelectorAll('svg text')) { if (!vis(t)) continue; const fs = parseFloat(getComputedStyle(t).fontSize) * (t.ownerSVGElement.getBoundingClientRect().width / (t.ownerSVGElement.viewBox.baseVal?.width || t.ownerSVGElement.getBoundingClientRect().width)); if (fs < svgMin) svgMin = fs; }
  // 太小的按鈕（Apple 建議 44×44）
  const ctrls = [...root.querySelectorAll('button, a[href], summary, select, input:not([type="hidden"]), label.check, .seg label, [role="button"]')].filter(vis);
  const tiny = ctrls.map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.height < 44 || r.width < 44)
    .map(({ el, r }) => `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''}「${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 10)}」${Math.round(r.width)}×${Math.round(r.height)}`);
  const details = [...root.querySelectorAll('details')].filter((d) => vis(d.querySelector('summary') || d));
  return {
    height: Math.round(document.documentElement.scrollHeight),
    screens: Math.round((document.documentElement.scrollHeight / innerHeight) * 10) / 10,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    cards: [...root.querySelectorAll('section.card')].filter(vis).length,
    controls: ctrls.length,
    details: details.length,
    detailsClosed: details.filter((d) => !d.open).length,
    glossaries: [...root.querySelectorAll('.gloss-btn')].filter(vis).length,
    minFont, small12, small14, smallEx, svgMinFont: svgMin === 99 ? null : Math.round(svgMin * 10) / 10,
    tiny: tiny.length, tinyEx: tiny.slice(0, 6),
  };
}

async function run() {
  mkdirSync(OUT, { recursive: true });
  const proc = spawn(process.execPath, [`${ROOT}scripts/serve.mjs`, '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const url = await new Promise((resolve) => proc.stdout.on('data', (d) => { const m = String(d).match(/http:\/\/127\.0\.0\.1:\d+\//); if (m) resolve(m[0]); }));
  const browser = await chromium.launch();
  // 量的是動畫播完後的版面：開「減少動態效果」（有些裝飾動畫很長，等它播完一頁要幾十秒）
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
  await ctx.addInitScript((people) => {
    if (!localStorage.getItem('star.v1.people')) {
      localStorage.setItem('star.v1.people', JSON.stringify(people));
      localStorage.setItem('star.v1.settings', JSON.stringify({ activeId: people[0].id, sect: 1, solarTime: 'standard' }));
    }
  }, PEOPLE);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-11-29T10:00:00+08:00'));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const rows = [];
  const settle = () => page.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 3000))]));
  const shot = async (name, viewId, extra = {}) => {
    await settle();
    await page.evaluate(() => window.scrollTo(0, 0));
    const m = await page.evaluate(measure, viewId);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    rows.push({ name, ...m, ...extra });
  };
  const tab = async (v) => { await page.locator(`.tabbar [data-view="${v}"]`).click(); await page.waitForTimeout(300); };
  // 第一次打開（還沒有任何資料）
  const fresh = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
  const fp = await fresh.newPage();
  await fp.goto(url);
  await fp.waitForTimeout(800);
  rows.push({ name: '第一次打開-我的', ...(await fp.evaluate(measure, 'me')) });
  await fp.screenshot({ path: `${OUT}/第一次打開-我的.png` });
  await fresh.close();

  await page.goto(url);
  await page.waitForSelector('#view-today section.card');
  await shot('運勢-今天', 'today');
  for (const label of ['這個月', '今年']) {
    await page.locator('#view-today .seg label', { hasText: label }).click();
    await page.waitForFunction((t) => (document.querySelector('#today-hero h2') || {}).textContent === `${t}的運勢`, label);
    await shot(`運勢-${label}`, 'today');
  }
  await tab('destiny');
  const sel = page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' });
  for (const [id, label] of await sel.locator('option').evaluateAll((os) => os.map((o) => [o.value, o.textContent]))) {
    const t0 = Date.now();
    await sel.selectOption(id);
    await page.waitForFunction(() => !document.querySelector('#view-destiny .destiny-out .loader'), null, { timeout: 30000 });
    const ms = Date.now() - t0;
    await shot(`命盤-${label.split('（')[0]}`, 'destiny', { loadMs: ms });
  }
  await tab('oracle');
  for (const p of ['解惑', '塔羅', '樂透', '配對']) {
    await page.locator('#view-oracle .seg label', { hasText: p }).click();
    await page.waitForTimeout(400);
    await shot(`占卜-${p}`, 'oracle');
  }
  await tab('me');
  await shot('我的', 'me');
  // 橫拿手機：每一頁會不會超出
  await page.setViewportSize({ width: 844, height: 390 });
  const landscape = [];
  for (const v of ['today', 'destiny', 'oracle', 'me']) {
    await tab(v);
    landscape.push({ view: v, overflowX: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) });
  }
  await browser.close();
  proc.kill();
  writeFileSync(`${OUT}/measure.json`, JSON.stringify({ rows, landscape, errors }, null, 1));
  return { rows, landscape, errors };
}

const { rows, landscape, errors } = await run();
console.log('頁面｜螢幕數｜卡片｜控制項｜摺疊（收起）｜名詞表｜最小字｜<12px｜<44pt 控制項｜載入 ms');
for (const r of rows) console.log(`${r.name}｜${r.screens}｜${r.cards}｜${r.controls}｜${r.details}（${r.detailsClosed}）｜${r.glossaries}｜${r.minFont}｜${r.small12}｜${r.tiny}｜${r.loadMs ?? ''}`);
console.log('橫向超出：', landscape.filter((x) => x.overflowX).map((x) => x.view).join('、') || '沒有');
console.log('頁面錯誤：', errors.length ? errors.slice(0, 3).join('；') : '沒有');
