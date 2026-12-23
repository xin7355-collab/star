// 第一次打開要多久（效能量測，不進 CI：雲端機器快慢不一，時間只拿來比前後，門檻用 scripts/perf-budget.mjs 的下載量）。
// 模擬 iPhone 13、CPU 降速 4 倍、不走 service worker 和快取（＝第一次打開），網路分 4G 與慢速 4G；
// 量「骨架出現」（分頁列）和「今天的運勢完成」（老師說的那一句），每個網址量 RUNS 次取中位數，多個網址交錯量（先量的不吃虧）。
// 名單是虛構的範例人物，不連外。用法（docs/qa/performance.md 有前後對照的做法）：
//   node scripts/serve.mjs 4182 &   然後   RUNS=5 node scripts/load-time.mjs http://127.0.0.1:4182/ [另一個網址…]
// 只准量本機伺服器（127.0.0.1、localhost）：這支會開瀏覽器去打網址，不能被拿去打任意網站（Semgrep 的 SSRF 規則），
// 量外部網站也沒有意義（網路條件是模擬的）。
import { chromium, devices } from 'playwright';
import { pathToFileURL } from 'node:url';

/** 網址要是本機的 http(s)；不是就回傳 null */
export function localUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  return /^https?:$/.test(u.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) ? u.href : null;
}

const URLS = process.argv.slice(2);
const RUNS = Number(process.env.RUNS || 5);
const NETS = [
  ['4G', { latency: 85, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 }],
  ['慢速 4G', { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }],
];
const PERSON = {
  id: 'p-0123456789abcdef', name: '我', fullName: '王小明', gender: '男', self: true, createdAt: '2026-11-24T00:00:00.000Z',
  raw: { calendar: 'solar', era: 'ad', year: 1990, month: 8, day: 15, leap: false, knowTime: true, time: '06:20', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null },
};
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function once(browser, url, cond) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  try {
    await ctx.addInitScript((p) => {
      localStorage.setItem('star.v1.people', JSON.stringify([p]));
      localStorage.setItem('star.v1.settings', JSON.stringify({ activeId: p.id, sect: 1, solarTime: 'standard' }));
    }, PERSON);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...cond });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let bytes = 0;
    cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength || 0; });
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'commit' });
    await page.locator('.tabbar').waitFor({ state: 'visible', timeout: 60000 });
    const shell = Date.now() - t0;
    await page.locator('#today-hero .story-lead').waitFor({ state: 'visible', timeout: 90000 });
    return { shell, done: Date.now() - t0, kb: Math.round(bytes / 1024) };
  } finally {
    await ctx.close();
  }
}

async function main() {
  const bad = URLS.filter((u) => !localUrl(u));
  if (!URLS.length || bad.length) {
    if (bad.length) console.error(`只量本機伺服器，這些不是：${bad.join('、')}`);
    console.error('用法：RUNS=5 node scripts/load-time.mjs http://127.0.0.1:4182/ [另一個網址…]（先用 node scripts/serve.mjs 4182 開伺服器）');
    process.exit(2);
  }
  const browser = await chromium.launch();
  try {
    for (const [net, cond] of NETS) {
      const res = new Map(URLS.map((u) => [localUrl(u), []]));
      for (let r = 0; r < RUNS; r += 1) {
        for (const url of r % 2 ? [...res.keys()].reverse() : [...res.keys()]) res.get(url).push(await once(browser, url, cond));
      }
      for (const [url, xs] of res) {
        console.log(`${net}｜${url}：骨架 ${median(xs.map((x) => x.shell))} ms、今天的運勢 ${median(xs.map((x) => x.done))} ms、`
          + `傳輸 ${median(xs.map((x) => x.kb))}KB（${RUNS} 次今天的運勢：${xs.map((x) => x.done).join('/')}）`);
      }
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
