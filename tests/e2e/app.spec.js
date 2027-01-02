// 手機尺寸端對端測試：真的打開網頁、點按鈕，確認功能、隱私（不上傳）、離線與版面。
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { test, expect, devices } from '@playwright/test';
import { crc32 } from '../../js/core/zip.js';
import { QUESTIONS, scoreQuiz, itemsOf } from '../../js/core/quiz.js';
import { FEATURES } from '../../js/core/find-index.js';
import { buildBazi } from '../../js/core/bazi.js';
import { buildNatal } from '../../js/core/natal.js';
import { verdictOfDay } from '../../js/core/verdict.js';
import { addDays, isoDate } from '../../js/core/date.js';
import { speakable } from '../../js/core/speech.js';
import { HD_BODIES, hdAcrossDay, humanDesign } from '../../js/core/human-design.js';
import { figureOf } from '../../js/core/bodygraph.js';
import { synthPalm, RIGHT } from '../helpers/synth-palm.js';
import { schoolYears, totBad } from '../helpers/tot.js';
import { LOVE } from '../helpers/lovers.js';

const SERVE = fileURLToPath(new URL('../../scripts/serve.mjs', import.meta.url));

const ME = {
  id: 'p-0123456789abcdef', name: '我', fullName: '王小明', birthOrder: 0, gender: '男', self: true, createdAt: '2026-11-24T00:00:00.000Z',
  raw: { calendar: 'solar', era: 'roc', year: 79, month: 8, day: 15, leap: false, knowTime: true, time: '06:20', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null },
};

const MOM = {
  id: 'p-fedcba9876543210', name: '媽媽', fullName: '陳美玲', birthOrder: 0, gender: '女', createdAt: '2026-11-24T00:00:00.000Z',
  raw: { calendar: 'solar', era: 'roc', year: 51, month: 11, day: 20, leap: false, knowTime: true, time: '09:00', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null },
};

const WIFE = { ...MOM, id: 'p-00000000000000bb', name: '老婆', fullName: '', self: false, relation: 'spouse', raw: { ...MOM.raw, year: 80, month: 12, day: 1, time: '22:10' } };

/** 預先放一筆名單（只在第一次載入時），讓測試直接從有資料的狀態開始 */
async function seed(page, people = [ME], settings = {}) {
  await page.addInitScript(([list, extra]) => {
    if (!localStorage.getItem('star.v1.people')) {
      localStorage.setItem('star.v1.people', JSON.stringify(list));
      // 「動畫有點卡，要改成輕量嗎？」當作問過了：測試機器忙的時候真的會掉格，提示隨機跳出來會擋到別的測試（它有自己的測試）
      localStorage.setItem('star.v1.motionAsked', 'true');
      localStorage.setItem('star.v1.settings', JSON.stringify({ activeId: list[0].id, sect: 1, solarTime: 'standard', ...extra }));
    }
  }, [people, settings]);
}

const tab = (page, view) => page.locator(`.tabbar [data-view="${view}"]`).click();
/** 運勢頁切「今天／這個月／今年」。看的不是第一格時那顆鈕寫的是日期（12/25），所以照位置找，不照字 */
const span = (page, label) => page.locator('#view-today').getByRole('radiogroup', { name: '看哪一段時間' }).locator('label').nth(['今天', '這個月', '今年'].indexOf(label)).click();
/** 運勢頁最上面那 7 格 */
const cells = (page) => page.locator('#view-today .span-strip button');
/** 掌紋分頁裡某一張卡（用標題精確比對：標題卡的副標也寫了「拍照描線」） */
const palmCard = (page, title) => page.locator('#view-destiny section.card').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
/** 「占卜」分頁裡切到某個面板 */
async function oracle(page, label) {
  await tab(page, 'oracle');
  await page.locator('#view-oracle .seg label', { hasText: label }).click();
}
/**
 * 打開某一頁的「看推算過程」摺疊（id「fold-key」）。平常只給老師說的結果，排盤、分數依據、吉時表這些收在裡面，
 * 要測裡面的卡先打開。這次打開 App 期間會記住開關（整頁重畫後還是開的），所以已經開了就不再按（再按會收起來）。
 */
async function openFold(page, key) {
  const fold = page.locator(`#fold-${key}`);
  await expect(fold).toHaveCount(1);
  if (!(await fold.evaluate((d) => d.open))) await fold.locator(':scope > summary').click();
  await expect(fold).toHaveAttribute('open', '');
  // 打開才做卡的摺疊（今日推算過程，ui/fold.js 的 lazyFold）：等卡做好再往下測，
  // 不然「沒有這張卡」（例如孩子不放偏財卡）會在卡還沒做出來時就誤判通過
  if ((await fold.getAttribute('data-lazy')) !== null) await expect(fold).toHaveAttribute('data-lazy', 'done');
  return fold;
}
/**
 * 等分頁畫完：看得到的地方沒有載入圈、骨架、「載入中／排盤中／起卦中…」這類進行中的字，至少有一張卡，畫面連續 300ms 沒有變動、
 * 進場動畫播完。
 * 只看看得到的：折起來的「加到行事曆」裡本來就放著「計算中…」，打開才算，不是還在載入。
 * 取代固定等待：機器慢（CI、WebKit）就多等、快的不白等。以前固定等 0.3 秒，分頁還沒載完就往下測，
 * 隱私測試會漏看那個分頁發出的請求（誤判通過）。
 */
async function settled(page, view) {
  const v = page.locator(`#view-${view}`);
  await expect(v.locator('.loader, .skeleton').filter({ visible: true })).toHaveCount(0);
  await expect(v.getByText(/^(載入中|排盤中|起卦中|計算中|洗牌中)…$/).filter({ visible: true })).toHaveCount(0);
  // 占卜分頁沒選到的面板是藏起來的：要的是「看得到的卡至少一張」（配對面板的卡是 div）
  await expect(v.locator('.card').filter({ visible: true }).first()).toBeVisible();
  await page.evaluate((sel) => new Promise((resolve, reject) => {
    const el = document.querySelector(sel);
    let quiet = 0;
    let cap = 0;
    const mo = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(done, 300); });
    function done() { mo.disconnect(); clearTimeout(cap); resolve(); }
    quiet = setTimeout(done, 300);
    cap = setTimeout(() => { mo.disconnect(); reject(new Error(`${sel} 10 秒內一直在變動，畫不完`)); }, 10000);
    mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
  }), `#view-${view}`);
  // 進場動畫也要播完：減少動態時雖然只有 0.01ms，機器忙的時候 WebKit 超過 300ms 一格都沒畫，卡片還停在起點（往下 20px、透明），
  // 量位置就差 20px（「第一次進命盤」量到 610，停下來是 589）
  await animationsDone(page);
}
/**
 * 等瀏覽器畫三個畫面：捲動事件和 requestAnimationFrame 裡的處理都跑完了（驗「沒出現」之前要先確定處理過，不然一定會過）。
 * 每一格多等一次 ResizeObserver：測試用了 page.clock 之後 requestAnimationFrame 是假的計時器，三格會在畫面更新之前就跑完
 * （手機羅盤換寬度後量到舊的補字級 10.8px），ResizeObserver 不歸它管，一定要真的更新一次才會回呼
 */
const frames = (page) => page.evaluate(async () => {
  for (let i = 0; i < 3; i += 1) {
    await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => { const ro = new ResizeObserver(() => { ro.disconnect(); r(); }); ro.observe(document.documentElement); });
  }
});
/**
 * 換寬度，等頁面真的換過去、圖的縮放比例也跟上（ui/svg-fit.js 在畫面更新時才算）：
 * WebKit 的 setViewportSize 回來時頁面可能還是舊的寬度，馬上量會拿新的寬度配舊的補字級。
 * 減少動態時字級改變也是一段 0.01ms 的轉場，下一格才到新的大小，所以最後還要等轉場結束
 */
async function resizeTo(page, width) {
  await page.setViewportSize({ width, height: page.viewportSize().height });
  await page.waitForFunction((w) => window.innerWidth === w, width);
  await frames(page);
  await animationsDone(page);
}
/**
 * 量「按的地方有沒有跑掉」（js/ui/in-place.js）：按下去之後上面那塊（above）會變長變短，按的那一塊要留在畫面上原來的位置。
 * still(說明, 量哪一塊, 動作)：做完等六格畫面再量——名詞白話的按鈕、瀏覽器自己補的捲動都在下一次畫面更新，太早量抓不到。
 * @returns {{still:Function, near:Function, jumps:string[], changed:() => number}} jumps：跑掉的清單；changed()：上面那塊的高度變過幾次
 */
function stayPut(page, above) {
  const y = (loc) => loc.evaluate((el) => el.getBoundingClientRect().top);
  const tall = () => above.evaluate((el) => el.getBoundingClientRect().height);
  const rest = async () => { await frames(page); await frames(page); };
  const jumps = [];
  let changed = 0;
  return {
    jumps,
    changed: () => changed,
    /** 先把要按的捲到畫面中間偏上：上下都有內容，才量得到往哪邊跑 */
    near: async (loc) => { await loc.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 300)); await rest(); },
    still: async (what, loc, act) => {
      const [y0, h0] = [await y(loc), await tall()];
      await act();
      await rest();
      const [y1, h1] = [await y(loc), await tall()];
      if (Math.abs(h1 - h0) >= 1) changed += 1;
      if (Math.abs(y1 - y0) > 2) jumps.push(`${what}：上面那塊 ${Math.round(h0)}→${Math.round(h1)}，按的地方從 ${Math.round(y0)} 跑到 ${Math.round(y1)}`);
    },
  };
}
/**
 * 等有限長度的動畫都播完再量尺寸：減少動態時動畫只播 0.01ms，但 WebKit 要等下一次畫面更新才開始算時間，在那之前元件停在動畫起點——
 * 浮上來的卡縮成 0.985 倍（CI 的 WebKit 量到 133×43 的按鈕）、吉時格壓扁成兩成高。settled() 只等 DOM 不再變動，等不到這個。
 * 每次查之前先等一格畫面，WebKit 才會往下算；一直在動的（現在時辰的脈動點）和背景星空（閃 18 秒，不影響版面）不等
 */
async function animationsDone(page) {
  await expect.poll(() => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(document.getAnimations()
    .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity && a.animationName !== 'twinkle')
    .every((a) => a.playState !== 'running' && a.playState !== 'pending'))))), { message: '有限長度的動畫播完' }).toBe(true);
}

// 沒自己設時鐘的測試，頁面裡的「現在」一律從 2026-12-18 10:00（台北）開始、照樣會走。斷言寫死的年紀、年份、輸入範圍和那一年的好壞
// （推測時辰「年份請填西元 1983～2026 之間」、小清「（31 歲）」、綜合解讀今年那一點寫「整體」）才不會跟著真的日期過期：
// 第四十二輪把機器的時鐘挪到 2027 年 1 月、立春後、年中、年底和 2031 年各跑一次整套，沒有這段分別壞 1、2、2、2、3 條。
// 只換 Date，計時器、requestAnimationFrame、performance 都用真的：Playwright 的 page.clock 會整套換成假的，
// 量捲動的期間列測試和「換版」數載入檔案的測試（假的 performance 查不到載入紀錄）會因此壞掉。
// 要測別的日子，照舊在測試裡呼叫 page.clock：它接手後這裡自動退回真的時間。它拿這裡當原本的 Date，載入頁面時拿來量
// 真的過了多久；不退回的話，預設時間比真的時間晚時，測試自己設的時鐘會整個跳掉（實測 2027-03-01 跳到 2030-03-13）。
const DEFAULT_NOW = Date.parse('2026-12-18T10:00:00+08:00');
async function pinDate(page) {
  // 掛在 context 上：context 的初始化腳本比 page 的先跑，page.clock 也掛在 context，這段要排在它前面
  await page.context().addInitScript((offset) => {
    const NativeDate = Date;
    const shift = () => (globalThis.Date === PinnedDate ? offset : 0);
    function PinnedDate(...args) {
      if (!new.target) return new NativeDate(NativeDate.now() + shift()).toString();
      return Reflect.construct(NativeDate, args.length ? args : [NativeDate.now() + shift()], new.target);
    }
    PinnedDate.prototype = NativeDate.prototype;
    Object.setPrototypeOf(PinnedDate, NativeDate);
    // now 不能是可列舉的屬性：page.clock 做假 Date 時會把原本 Date 可列舉的屬性抄過去，蓋掉它自己的 now
    Object.defineProperty(PinnedDate, 'now', { value: () => NativeDate.now() + shift(), writable: true, configurable: true });
    globalThis.Date = PinnedDate;
  }, DEFAULT_NOW - Date.now());
}

let errors;
let failedRequests;
test.beforeEach(async ({ page }) => {
  await pinDate(page);
  errors = [];
  failedRequests = [];
  // 內容安全政策（CSP）擋下任何東西都印成錯誤，下面的 afterEach 會抓到：哪個功能需要的來源沒列進 index.html，這裡就紅燈
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP 擋下：${e.effectiveDirective || e.violatedDirective} ${e.blockedURI}`));
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  // 附上來源網址：「Failed to load resource」本身不說是哪個檔案，CI 偶發失敗時才查得出原因
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()} @ ${m.location().url || '?'}`); });
  page.context().on('requestfailed', (r) => failedRequests.push(`${r.url()}（${r.failure()?.errorText || '?'}）`));
});
test.afterEach(() => {
  expect(errors, `不應有執行期錯誤；失敗的請求：${failedRequests.join('、') || '無'}`).toEqual([]);
});

/** 另開一個本機伺服器（系統自動挑連接埠）；stop() 之後網站就連不上，跟手機沒訊號一樣。root：網站資料夾（預設這個 repo） */
async function startServer(root) {
  const proc = spawn(process.execPath, [SERVE, '0', ...(root ? [root] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
  const url = await new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => {
      const m = String(d).match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (m) resolve(m[0]);
    });
    proc.once('exit', (code) => reject(new Error(`測試伺服器沒啟動就結束了（${code}）`)));
  });
  return { url, stop: () => new Promise((r) => { proc.once('exit', r); proc.kill(); }) };
}

test('測試的時鐘：沒自己設時鐘的測試，頁面裡的日期從 2026-12-18 10:00（台北）開始、照樣會走，計時器和載入紀錄是真的；測試自己設的時鐘蓋得過去，換頁後也一樣', async ({ page }) => {
  await page.goto('/');
  // 只比到小時（時間照樣會走）；台北 10 點＝UTC 2 點。拿掉 pinDate，這裡就變成真的日期
  expect(await page.evaluate(() => [new Date().toISOString().slice(0, 13), new Date(Date.now()).toISOString().slice(0, 13)])).toEqual(['2026-12-18T02', '2026-12-18T02']);
  // 計時器照樣會走，載入紀錄查得到（換成 page.clock 的假 performance 會是 0 筆）
  const waited = await page.evaluate(() => new Promise((r) => { const t0 = Date.now(); setTimeout(() => r(Date.now() - t0), 50); }));
  expect(waited).toBeGreaterThanOrEqual(40);
  expect(await page.evaluate(() => performance.getEntriesByType('resource').length)).toBeGreaterThan(0);
  // 測試自己設的時鐘蓋得過去：new Date() 和 Date.now() 都照它（now 做成可列舉的話，Date.now() 會被抄成真的時間）
  await page.clock.setFixedTime(new Date('2027-03-01T09:00:00+08:00'));
  const fixed = ['2027-03-01T01:00:00.000Z', Date.parse('2027-03-01T01:00:00Z')];
  expect(await page.evaluate(() => [new Date().toISOString(), Date.now()])).toEqual(fixed);
  await page.reload();
  expect(await page.evaluate(() => [new Date().toISOString(), Date.now()])).toEqual(fixed);
});

test('測試的字型：英數字和中文都是固定的那一套（tests/e2e/fonts.conf），本機和 CI 折行才會一樣；沒套到時先紅在這裡，不用去猜哪一句話多折了一行', async ({ page }) => {
  await page.goto('/');
  // 字寬是字型自己的比例：十個數字，Liberation Sans 是 5.56 個字寬（沒固定時，CI 用的 DejaVu Sans 是 6.36、雲端工作階段的 Inter 是 5.93）
  const wide = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    c.font = `100px ${getComputedStyle(document.body).fontFamily}`;
    return ['0123456789', '今日運勢老師怎麼看呢'].map((text) => Math.round(c.measureText(text).width));
  });
  expect(wide, '用的不是 tests/e2e/fonts.conf 那套字型：看是不是自己設了 FONTCONFIG_FILE，或那幾個字型資料夾搬家了').toEqual([556, 1000]);
});

test('第一次使用：輸入生日 → 星盤、農曆生日、今天的運勢、這個月、今年與農民曆', async ({ page }) => {
  await page.goto('/');
  const me = page.locator('#view-me');
  // 標題旁的線條小圖是裝飾：讀螢幕軟體跳過，圖在手機上畫（不連外，隱私測試另外驗）
  await expect(me.locator('.illo-row .illo-welcome')).toHaveAttribute('aria-hidden', 'true');
  await expect(me.locator('.illo-welcome svg')).toBeAttached();
  await me.locator('.birth-form input[type="text"]').first().fill('我');
  await me.locator('.seg label', { hasText: '男' }).click();
  await me.locator('input[inputmode="numeric"]').fill('79');
  await me.locator('.birth-form select').nth(0).selectOption('8');
  await me.locator('.birth-form select').nth(1).selectOption('15');
  await me.locator('label.check', { hasText: '我知道出生時間' }).locator('input').check();
  await me.locator('input[type="time"]').fill('06:20');
  await me.getByRole('button', { name: '計算並儲存' }).click();
  await expect(me.locator('.hero-title')).toHaveText('獅子座');
  await expect(me.getByText('上升：處女座')).toBeVisible();
  await expect(me.getByText(/農曆：庚午年 六月廿五・生肖馬/)).toBeVisible();
  // 還沒有紀錄：打開才畫索引盒小圖，旁邊說明哪些東西會存在這裡
  await me.locator('summary', { hasText: '查詢紀錄（0）' }).click();
  await expect(me.locator('.illo-row', { hasText: '還沒有紀錄' }).locator('.illo-records svg')).toBeAttached();

  await me.getByRole('button', { name: '看今天的運勢' }).click();
  const today = page.locator('#view-today');
  // 一打開先看到等級、為什麼、老師說；吉時表在「看推算過程」裡，打開才做（2026-12-18 起）
  await expect(today.locator('#today-hero .verdict b')).toHaveText(/^(順|偏順|平|偏守|守)$/);
  await expect(today.locator('#today-hero .story-lead')).not.toBeEmpty();
  await expect(today.locator('#fold-today')).not.toHaveAttribute('open', '');
  await openFold(page, 'today');
  await expect(today.locator('#today-hours .hour')).toHaveCount(13);

  // 這個月、今年照八字和紫微看，和人生時間軸同一份（以前的「時運」只看太陽星座，同星座的人都一樣）
  for (const [label, key] of [['這個月', 'month'], ['今年', 'year']]) {
    await span(page, label);
    await expect(today.locator('#today-hero h2')).toHaveText(`${label}的運勢`);
    await expect(today.locator('#today-hero .story-lead')).toHaveText(new RegExp(`^${label}`));
    await expect(cells(page)).toHaveCount(7);
    await expect(today.locator(`#fold-${key}`)).not.toHaveAttribute('open', '');
  }
  const proc = await openFold(page, 'year');
  await expect(proc.locator('#today-sides')).toContainText('主要看八字、紫微兩家');
  const tools = await openFold(page, 'pick');
  await expect(tools.locator('.chip-row.yi .chip').first()).toBeVisible();
});

test('運勢：最上面 7 格標出接下來哪一天順、哪一天要守，點一格看那一天；這個月、今年各換 7 格；按過的鈕留在原地，按「今天」回到今天（固定 2026-12-22）', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  const today = page.locator('#view-today');
  const hero = today.locator('#today-hero');
  const strip = cells(page);
  const levels = () => strip.evaluateAll((list) => list.map((b) => b.dataset.level));
  const seg = today.getByRole('radiogroup', { name: '看哪一段時間' }).locator('label');
  await expect(hero.locator('h2')).toHaveText('早安，小明');
  await expect(strip).toHaveCount(7);
  expect(await levels()).toEqual(['偏守', '平', '平', '偏守', '順', '平', '偏守']);
  // 顏色不是唯一的線索：等級寫成字，讀螢幕軟體念得到是哪一天
  await expect(strip.first()).toHaveAttribute('aria-label', '今天，偏守');
  await expect(strip.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(strip.nth(4)).toHaveAttribute('aria-label', '12/26（六），順');
  await expect(hero.locator('.verdict')).toHaveText('偏守八字看要守，占星好壞參半・把握普通');
  // 進場動畫播完才量：CI 的 WebKit 忙的時候，卡片還停在起點（往下 16px、縮成 0.985 倍），先量會剛好差 16.57px，
  // 被當成「按下去跑掉了」（2026-12-23 兩次重跑才過）
  await animationsDone(page);
  // 點 12/26：卡片換成那一天，字也換成「這天」，不會上面寫 12/26、裡面講今天
  const y0 = (await strip.nth(4).boundingBox()).y;
  await strip.nth(4).click();
  await expect(hero.locator('h2')).toHaveText('12/26 的運勢');
  await expect(hero.locator('.verdict b')).toHaveText('順');
  await expect(hero.locator('.story-lead')).toHaveText(/^這天順/);
  await expect(hero).not.toContainText(/今天|今日/);
  await expect(strip.nth(4)).toHaveAttribute('aria-pressed', 'true');
  await expect(strip.first()).toHaveAttribute('aria-pressed', 'false');
  expect(Math.abs((await strip.nth(4).boundingBox()).y - y0), '按過的那一格留在原地').toBeLessThanOrEqual(1);
  // 那顆鈕寫出看的是哪一天；按它回到今天
  await expect(seg).toHaveText(['12/26', '這個月', '今年']);
  await span(page, '今天');
  await expect(hero.locator('h2')).toHaveText('早安，小明');
  await expect(seg).toHaveText(['今天', '這個月', '今年']);
  // 這個月起 7 個月：一個月從節氣那天算，寫出從哪天起
  await span(page, '這個月');
  await expect(hero.locator('h2')).toHaveText('這個月的運勢');
  await expect(strip.first()).toHaveAttribute('aria-label', '這個月，12/7 到 1/4，平');
  expect(await levels()).toEqual(['平', '平', '偏順', '平', '偏順', '順', '平']);
  await strip.nth(2).click();
  await expect(hero.locator('h2')).toHaveText('2 月的運勢');
  await expect(hero).not.toContainText('這個月');
  // 今年起 7 年：和人生時間軸同一份
  await span(page, '今年');
  await expect(strip.first()).toHaveAttribute('aria-label', '今年，36 歲，偏守');
  const years = await levels();
  expect(years).toEqual(['偏守', '偏順', '守', '偏守', '偏守', '偏守', '平']);
  await strip.nth(1).click();
  await expect(hero.locator('h2')).toHaveText('2027 年的運勢');
  await expect(hero.locator('p.warn')).toHaveText('2027 年的運從 2/4 立春開始；在那之前還是 2026 年的運。');
  // 摺疊跟著換：打開看到的是那一年怎麼算，連得到人生時間軸
  const proc = await openFold(page, 'year');
  await proc.getByRole('button', { name: '人生時間軸' }).click();
  await landed(page, 'life-line');
  expect((await page.locator('#life-line details.ly .ly-level').allTextContents()).slice(0, 7), '同一年和人生時間軸是同一個等級').toEqual(years);
  // 關掉再開從今天看起
  await page.reload();
  await expect(hero.locator('h2')).toHaveText('早安，小明');
});

test('分享圖卡：先預覽，可以勾「匿名」拿掉名字和出生時間，勾選會記住', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  await me.getByRole('button', { name: '存成圖卡' }).click();
  const sheet = page.locator('.sheet');
  const img = sheet.locator('img.sheet-img');
  await expect(img).toHaveAttribute('alt', /^我的星盤：/);
  await expect(sheet.getByRole('link', { name: '下載 my-chart.png' })).toBeVisible();
  const anon = sheet.getByRole('checkbox', { name: '匿名：不顯示名字、出生時間和提問' });
  await expect(anon).not.toBeChecked();
  await anon.check();
  await expect(img).toHaveAttribute('alt', /^星盤：/);
  expect(await page.evaluate(() => localStorage.getItem('star.v1.shareAnon'))).toBe('true');
  // 關掉再開：記得上次勾了匿名
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await me.getByRole('button', { name: '存成圖卡' }).click();
  await expect(sheet.getByRole('checkbox', { name: '匿名：不顯示名字、出生時間和提問' })).toBeChecked();
  await expect(sheet.locator('img.sheet-img')).toHaveAttribute('alt', /^星盤：/);
});

test('八字圖卡：寫名字的有四柱和老師說的那幾句；勾匿名後名字、出生時間、四柱、歲數都不在圖上，字都畫得完', async ({ page }) => {
  await seed(page, [ME, MOM]);
  await watchShare(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(MOM.id);
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('bazi');
  const card = dv.locator('.card.master').first();
  await expect(card.locator('.master-verdict')).toContainText('媽媽的命');
  const said = (await card.locator('.master-sum .sum-claim').allTextContents()).map((t) => t.trim());
  expect(said).toHaveLength(3);
  await card.getByRole('button', { name: '存成圖卡' }).click();
  const sheet = page.locator('.sheet');
  const img = sheet.locator('img.sheet-img');
  await expect(img).toHaveAttribute('alt', '媽媽的八字');
  /** 圖上寫的字，換行和空白不算 */
  const drawn = async () => (await page.evaluate(() => window.__drawn.join(''))).replace(/\s/g, '');
  const named = await drawn();
  for (const t of ['1962-11-20', '壬寅', '辛亥', ...said]) expect(named).toContain(t.replace(/\s/g, ''));
  expect(named.replace(/「[^」]*」/g, '')).not.toContain('你');
  expect(named).not.toContain('…');
  await page.evaluate(() => { window.__drawn.length = 0; });
  await sheet.getByRole('checkbox', { name: '匿名：不寫名字、出生時間、四柱和大運（看得出生日），只留共通的重點' }).check();
  await expect(img).toHaveAttribute('alt', '八字');
  const anon = await drawn();
  expect(anon).not.toMatch(/媽媽|陳美玲|\d|[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]|十年|…/);
  expect(anon).toContain('最需要');
  await sheet.getByRole('button', { name: '分享／存到相簿' }).click();
  expect(await page.evaluate(() => window.__shared)).toEqual({ keys: ['files'], files: [['bazi.png', 'image/png', true]] });
});

test('名單：編輯儲存不會洗掉掌紋結果和藝名；「我的」表單可以直接加、改、移除藝名', async ({ page }) => {
  const palm = { school: 'gender', dominant: 'right', left: {}, right: {} };
  await seed(page, [{ ...ME, palm, altNames: [{ kind: '藝名', name: '王明星' }] }]);
  await page.goto('/');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const row = me.locator('ul.people li').first();
  await expect(row).toContainText('藝名 王明星');
  await row.getByRole('button', { name: '編輯' }).click();
  // 有藝名時進階區自動打開，原本的藝名已經填好
  await expect(me.getByRole('textbox', { name: '第 1 個藝名或筆名' })).toHaveValue('王明星');
  await me.getByRole('button', { name: '＋ 加藝名或筆名' }).click();
  await expect(me.getByRole('textbox', { name: '第 2 個藝名或筆名' })).toBeFocused();
  await me.getByRole('combobox', { name: '第 2 個名字的種類' }).selectOption('筆名');
  await me.getByRole('textbox', { name: '第 2 個藝名或筆名' }).fill('abc');
  await me.getByRole('button', { name: '計算並儲存' }).click();
  await expect(page.locator('#toast')).toContainText('「abc」請輸入 2～6 個中文字');
  await me.getByRole('textbox', { name: '第 2 個藝名或筆名' }).fill('林小筆');
  await me.getByRole('button', { name: '計算並儲存' }).click();
  await expect(row).toContainText('藝名 王明星・筆名 林小筆');
  const people = () => page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people')));
  // 名單是整筆覆蓋儲存：表單沒有的欄位（掌紋結果）也要留著
  expect((await people())[0].palm).toEqual(palm);
  expect((await people())[0].altNames).toEqual([{ kind: '藝名', name: '王明星' }, { kind: '筆名', name: '林小筆' }]);
  await row.getByRole('button', { name: '編輯' }).click();
  await me.getByRole('button', { name: '移除第 1 個名字' }).click();
  await me.getByRole('button', { name: '計算並儲存' }).click();
  await expect(row).not.toContainText('王明星');
  expect((await people())[0].altNames).toEqual([{ kind: '筆名', name: '林小筆' }]);
  expect((await people())[0].palm).toEqual(palm);
});

test('切換查看的人：頁首同一個選單，在命盤換人，今日、我的都跟著換；在我的換回來，命盤也跟著回來', async ({ page }) => {
  await seed(page, [ME, MOM]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await expect(who).toHaveValue(ME.id);
  await tab(page, 'destiny');
  await who.selectOption(MOM.id);
  await expect(page.locator('#view-destiny')).toContainText('媽媽的老師解盤');
  await tab(page, 'today');
  await expect(page.locator('#today-hero h2')).toHaveText('媽媽的今天');
  await expect(who).toHaveValue(MOM.id);
  // 「我的」頁有自己的切換，頁首不重複放；兩邊是同一個「目前查看的人」
  await tab(page, 'me');
  await expect(who).toBeHidden();
  const meSwitch = page.locator('#view-me .person-switch select');
  await expect(meSwitch).toHaveValue(MOM.id);
  await meSwitch.selectOption(ME.id);
  await tab(page, 'destiny');
  await expect(who).toHaveValue(ME.id);
  await expect(page.locator('#view-destiny')).toContainText('我的老師解盤');
  await page.reload();
  await expect(page.getByRole('combobox', { name: '目前查看的人' })).toHaveValue(ME.id);
});

test('瑪雅合盤：每一對都有主要關係；老師解盤指名道姓（誰的長處補誰的卡點）、為什麼、卡住時怎麼辦、兩個人都順的日子、搭配工具；瑪雅密碼的合盤每個位置有白話', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T10:00:00+08:00'));
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('maya');
  const card = page.locator('#maya-pair');
  await expect(card).toContainText('選一個人');
  await card.getByRole('combobox', { name: '和誰合盤（銀河印記）' }).selectOption(MOM.id);
  // 1990/8/15＝KIN 109 超頻紅月、1962/11/20＝KIN 126 太陽白世界橋：彼此都不在對方的五大神諭裡（上一版只有這一句，等於沒有結果）
  // → 主要關係看顏色：紅白是支持色；調性 5＋9＝14
  await expect(card.getByRole('img', { name: '媽媽：KIN 126 太陽白世界橋' })).toBeVisible();
  await expect(card.locator('.pair-main')).toContainText('支持色');
  await expect(card.locator('.pair-main')).toContainText('互補的搭檔');
  await card.locator('summary', { hasText: '合盤怎麼看' }).click();
  await expect(card.locator('#maya-pair-howto')).toContainText('大約六成');
  // 老師解盤：指名道姓，帶入兩個人的天賦和卡點（使用者回饋上一版「很普通，不知道在講什麼」）
  const master = dv.locator('section.master').filter({ has: page.getByRole('heading', { name: '老師怎麼看（合盤）' }) });
  await expect(master.locator('.master-verdict')).toContainText('你（紅月）和媽媽（白世界橋）');
  await expect(master.locator('.master-verdict')).toContainText('支持色');
  await expect(master).toContainText('你是紅色（開創）');
  await expect(master).toContainText('相加是 14');
  await expect(master).toContainText('瑪雅密碼（另一套算法）');
  await expect(master.locator('details.remedy summary').first()).toHaveText('媽媽卡住時，你可以這樣做');
  await expect(master.locator('details.remedy summary').nth(1)).toHaveText('你卡住時，媽媽可以這樣做');
  // 兩個人都順的日子收在「看完整解讀」裡（#231 三行結論）
  await master.locator('details.master-full > summary').click();
  await expect(master.getByRole('heading', { name: /兩個人都順的日子/ })).toBeVisible();
  await expect(master.locator('li', { hasText: '對你是「' }).first()).toContainText('對媽媽是「');
  // 搭配工具：配對（星盤＋八字合婚）
  await master.getByRole('button', { name: '配對', exact: true }).click();
  await expect(page.locator('#view-oracle')).toBeVisible();
  await tab(page, 'destiny');
  // 瑪雅密碼（另一套算法）收在「看印記、神諭和瑪雅密碼」裡
  await openFold(page, 'maya');
  await dv.locator('details.maya-code > summary').click();
  await expect(dv.getByRole('combobox', { name: '和誰合盤', exact: true })).toHaveValue(MOM.id);
  await expect(dv.getByText(/合盤是把兩個人的 A～E 並排/)).toBeVisible();
  const code = dv.locator('details.maya-code');
  await expect(code.locator('table.compare')).toBeVisible();
  await expect(code).toContainText(/5 個位置裡有 \d 個一樣：/);
  await expect(code.locator('li', { hasText: '前世 A：我是' })).toContainText('媽媽是');
});

test('派別切換：合盤有算法對照（哪一種會被講成不合）；排盤設定連續切換不會收起；瑪雅曆切傳統馬雅曆後命盤和今日一起換；紫微派別、年分界存在設定', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T10:00:00+08:00'));
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('maya');
  // 算法對照：13 月亮曆是支持色；同一對人用傳統馬雅曆（混合做法）會落在挑戰
  await page.locator('#maya-pair').getByRole('combobox', { name: '和誰合盤（銀河印記）' }).selectOption(MOM.id);
  const methods = page.locator('#maya-methods');
  const method = (name) => methods.locator('.method-list > li').filter({ has: page.locator('.method-head b', { hasText: new RegExp(`^${name}$`) }) });
  await expect(method('13 月亮曆')).toContainText('支持色');
  await expect(method('傳統馬雅曆')).toContainText('會被講成不合');
  await expect(methods).toContainText('兩個 KIN 相加');
  await expect(methods.locator('.gold')).toContainText('多半是用了這幾種算法');
  // 排盤設定：切了整頁重畫，設定區要維持打開
  await dv.locator('#chart-settings > summary').click();
  await dv.getByRole('radiogroup', { name: '瑪雅曆用哪一種' }).locator('label', { hasText: '傳統馬雅曆' }).click();
  await expect(dv.locator('.kin-no')).toHaveText('KIN 56');
  await expect(dv.locator('.maya-kin')).toContainText('混合做法');
  await expect(dv.locator('#chart-settings')).toHaveAttribute('open', '');
  // 紫微派別一般用不到，收在「進階」；改過以後整頁重畫，那一格要自己開著（不然剛按的那一排會從手指底下消失）
  const advanced = dv.locator('#chart-settings-advanced');
  await expect(advanced).not.toHaveAttribute('open', '');
  await advanced.locator(':scope > summary').click();
  await dv.getByRole('radiogroup', { name: '紫微派別' }).locator('label', { hasText: '中州派' }).click();
  await expect(advanced).toHaveAttribute('open', '');
  await dv.getByRole('radiogroup', { name: '紫微從哪天換年' }).locator('label', { hasText: '立春' }).click();
  const settings = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.settings')));
  expect(settings).toMatchObject({ mayaCount: 'traditional', ziweiSchool: 'zhongzhou', ziweiYear: 'exact' });
  // 提示照實際影響寫（V2 B3）：中州派差的 8 顆雜曜都列出來、解讀不變；年分界整張盤都會變
  await expect(dv.locator('#chart-settings')).toContainText('只差劫殺、截路、截空、空亡、龍德、大耗、天傷、天使 8 顆雜曜');
  await expect(dv.locator('#chart-settings')).toContainText('四化、大限順逆、五行局一定換');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('ziwei');
  await openFold(page, 'ziwei');
  await expect(dv.locator('.ziwei-grid')).toBeVisible();
  // 命盤卡標出這張盤用的排法，切了設定字樣跟著換；存到紀錄的摘要也帶排法（V2 B3）
  await expect(dv.locator('.ziwei-method')).toHaveText('排法：中州派・立春換年・23 點換日');
  await dv.locator('section.card.master').first().getByRole('button', { name: '存到紀錄' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.history')));
  expect(saved[0].summary).toMatch(/（排法：中州派・立春換年・23 點換日）$/);
  // 今日的瑪雅印記也用傳統曆：2026-11-27 是 KIN 49 行星紅月（13 月亮曆是 KIN 93）；瑪雅卡在推算過程裡，打開才做
  await tab(page, 'today');
  await openFold(page, 'today');
  await expect(page.locator('#today-maya')).toContainText('KIN 49・行星紅月');
});

/** 小芽（虛構）：2026/2/10 出生，在立春（2/4）之後、過年（2/17）之前——照過年算屬蛇，照立春算（和八字年柱丙午同一條線）屬馬 */
const SPROUT = { ...ME, id: 'p-00000000000000a1', name: '小芽', fullName: '', gender: '女', self: false, relation: 'child', raw: { ...ME.raw, year: 115, month: 2, day: 10, time: '10:00' } };

test('生肖從哪天換：立春到過年之間出生的人，兩種算法都寫出來；以前只能把紫微改成立春，改過的人更新後生肖跟著照立春；改回過年，紫微不動', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  // 手機裡存的是 -89 以前的設定：只有紫微年分界，沒有生肖這一欄。阿月屬牛，2027 羊年家裡有人犯太歲，家人那頁才會寫到太歲
  const OX = { ...MOM, id: 'p-00000000000000a2', name: '阿月', fullName: '', relation: 'sibling', raw: { ...MOM.raw, year: 74, month: 11, day: 25, time: '20:00' } };
  await seed(page, [SPROUT, ME, OX], { ziweiYear: 'exact' });
  await watchShare(page);
  await page.goto('/');
  await tab(page, 'me');
  const lunar = page.locator('#view-me li', { hasText: '農曆：' });
  await expect(lunar).toHaveText('農曆：乙巳年 臘月廿三・生肖馬（立春後、過年前出生，照過年算屬蛇）');

  // 找功能搜「生肖」帶得到，打開就是第一個
  const { box, hits } = await findBox(page);
  await box.fill('生肖');
  await hits.first().click();
  await landed(page, 'chart-settings');
  const dv = page.locator('#view-destiny');
  const set = dv.locator('#chart-settings');
  const pick = (name) => set.getByRole('radiogroup', { name });
  await expect(set.getByRole('radiogroup').first()).toHaveAccessibleName('生肖從哪天換');
  await expect(pick('生肖從哪天換').getByRole('radio', { name: '立春' })).toBeChecked();
  // 底下那一句點名名單上誰會不一樣、兩個答案各是什麼（不管現在選哪一種都寫同一句：選了哪個看上面那一排）
  const WHO = '名單上會不一樣的：小芽（過年換屬蛇、立春換屬馬）。跟著換的有：犯太歲、沖生肖的日子、貴人生肖、家人和配對合不合。命盤不會變。';
  await expect(set.locator('.hint').first()).toHaveText(WHO);
  await expect(set.locator(':scope > summary')).toHaveText('排盤設定（2 項改過）');
  await expect(set.locator('#chart-settings-now')).toHaveText('和預設不同的有 2 項：生肖（立春換）、紫微換年（立春換）。預設是多數老師和排盤軟體的排法，看不懂就用預設。');

  // 圖卡：印章和標籤照設定；另一種寫在有名字的那一張和面板上，匿名的圖不寫（等於說出生日在哪兩三個星期）
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('reading');
  const overview = dv.locator('#reading-overview');
  const sheet = page.locator('.sheet');
  const anon = sheet.getByRole('checkbox', { name: /^匿名/ });
  const drawn = () => page.evaluate(() => window.__drawn.join('|'));
  const NOTE = '小芽屬馬（立春後、過年前出生，照過年算屬蛇）。要換成另一種：命盤的「排盤設定」→「生肖從哪天換」。';
  await overview.click();
  await expect(sheet.locator('img.sheet-img')).toHaveCount(2);
  await expect(sheet.getByText(NOTE, { exact: true })).toBeVisible();
  expect(await drawn()).toContain('|屬馬（照過年算屬蛇）|');
  expect(await drawn()).toContain('|農曆乙巳年臘月廿三・照過年算屬蛇|');
  await page.evaluate(() => { window.__drawn.length = 0; });
  await anon.check();
  await expect(sheet.locator('img.sheet-img')).toHaveCount(1);
  expect(await drawn()).toContain('|屬馬|');
  expect(await drawn()).not.toMatch(/蛇|照過年算/);
  await expect(sheet.getByText(NOTE, { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await dv.locator('#reading-report').click();
  await expect(page.getByRole('dialog', { name: '分享整本報告' }).getByText(NOTE, { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // 犯太歲跟著換：屬馬的沖鼠年（2032 壬子），屬蛇的沖豬年（2031 辛亥）
  await tool.selectOption('liunian');
  await openFold(page, 'liunian');
  const taisui = dv.locator('#liunian-taisui');
  const master = dv.locator('section.master').first();
  await expect(taisui).toContainText('小芽屬馬（立春後、過年前出生，照過年算屬蛇）；生肖照立春換，可以在排盤設定改。');
  await expect(master).toContainText('小芽屬馬（午）：逢鼠年子午相沖，叫沖太歲；逢馬年是本命年，叫值太歲。下一次沖太歲是 2032 年（6 歲）');
  // 第二層「換年換日」會講到犯太歲的三個地方都跟著改：人生時間軸、家人關係、運勢的今年
  const edge = (box) => box.locator('p', { hasText: /^換年換日：/ });
  const BOTH = '犯太歲・今年、生肖都照立春換';
  await expect(edge(dv)).toContainText(BOTH);
  await tool.selectOption('family');
  await expect(edge(dv)).toContainText(BOTH);
  await tab(page, 'today');
  await span(page, '今年');
  await openFold(page, 'year');
  await expect(edge(page.locator('#view-today'))).toContainText(BOTH);
  await tab(page, 'destiny');
  await tool.selectOption('liunian');

  // 只換生肖：紫微年分界留在立春
  if (!(await set.evaluate((d) => d.open))) await set.locator(':scope > summary').click();
  await pick('生肖從哪天換').locator('label', { hasText: '過年換' }).click();
  await expect(pick('生肖從哪天換').getByRole('radio', { name: '過年換' })).toBeChecked();
  await expect(set.locator('.hint').first()).toHaveText(WHO);
  await expect(set.locator('#chart-settings-now')).toContainText('和預設不同的有 1 項：紫微換年（立春換）。');
  await expect(taisui).toContainText('小芽屬蛇（立春後、過年前出生，照立春算屬馬）；生肖照農曆正月初一換');
  await expect(master).toContainText('小芽屬蛇（巳）：逢豬年巳亥相沖，叫沖太歲；逢蛇年是本命年，叫值太歲。下一次沖太歲是 2031 年（5 歲）');
  await expect(pick('紫微從哪天換年').getByRole('radio', { name: '立春' })).toBeChecked();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.settings')))).toMatchObject({ animalYear: 'normal', ziweiYear: 'exact' });
  await tab(page, 'me');
  await expect(lunar).toHaveText('農曆：乙巳年 臘月廿三・生肖蛇（立春後、過年前出生，照立春算屬馬）');

  // 看別人（不在那兩天中間）：不多寫
  await page.locator('#view-me').getByRole('combobox', { name: '切換查看的人' }).selectOption(ME.id);
  await expect(lunar).toHaveText('農曆：庚午年 六月廿五・生肖馬');
});

test('排盤設定看得懂：最上面寫哪幾項改過；每一項點名名單上誰會不一樣；「改回預設」不動生肖、按錯可以復原；用不到的兩項收在進階', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  // 虛構的名單：阿夜晚上 11 點半出生、爸爸 9 點整出生（校正後掉到前一個時辰）、小芽在立春和過年中間出生
  const NIGHT = { ...MOM, id: 'p-00000000000000c1', name: '阿夜', fullName: '', relation: 'friend', raw: { ...MOM.raw, year: 80, month: 6, day: 18, time: '23:30' } };
  const DAD = { ...MOM, id: 'p-00000000000000c2', name: '爸爸', fullName: '', gender: '男', relation: 'parent', raw: { ...MOM.raw, year: 49, month: 3, day: 10, time: '09:00' } };
  // 五項都切到不是預設的那一邊（看不懂、每一項都點過去的人會變成這樣）
  const MINE = { animalYear: 'exact', sect: 2, solarTime: 'true', ziweiYear: 'exact', ziweiSchool: 'zhongzhou' };
  await seed(page, [ME, NIGHT, DAD, SPROUT], MINE);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const set = dv.locator('#chart-settings');
  const top = set.locator(':scope > summary');
  const now = set.locator('#chart-settings-now');
  const reset = set.locator('#chart-settings-reset');
  const toast = page.locator('#toast');
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.settings')));
  const hint = (ask) => set.locator('p.field-label', { hasText: new RegExp(`^${ask}$`) }).locator('xpath=following-sibling::p[contains(@class,"hint")][1]');

  // 沒打開就看得到改過幾項
  await expect(top).toHaveText('排盤設定（5 項改過）');
  await top.click();
  await expect(now).toHaveText('和預設不同的有 5 項：生肖（立春換）、晚上 11 點後出生（算當天）、出生時間（照出生地校正）、紫微換年（立春換）、紫微派別（中州派）。預設是多數老師和排盤軟體的排法，看不懂就用預設。');
  // 每一項是一個問句，選項是結果；前五項照這個順序
  await expect(set.locator(':scope > p.field-label')).toHaveText(['生肖從哪天換', '晚上 11 點後出生，算哪一天', '出生時間要不要校正', '紫微從哪天換年', '瑪雅曆用哪一種']);
  await expect(set.getByRole('radiogroup', { name: '晚上 11 點後出生，算哪一天' }).locator('label')).toHaveText(['算隔天（預設）', '算當天']);
  // 點名：誰會不一樣、差在哪（粗體那一句）
  await expect(hint('生肖從哪天換').locator('b')).toHaveText('名單上會不一樣的：小芽（過年換屬蛇、立春換屬馬）。');
  await expect(hint('晚上 11 點後出生，算哪一天').locator('b')).toHaveText('名單上會不一樣的：阿夜（23:30 出生）。');
  await expect(hint('出生時間要不要校正').locator('b')).toHaveText('名單上會不一樣的：爸爸（09:00 校正成 08:55，巳時變辰時）。');
  await expect(hint('紫微從哪天換年').locator('b')).toHaveText('名單上會不一樣的：小芽。');
  await expect(hint('瑪雅曆用哪一種')).toContainText('每個人的印記都會換：我用 13 月亮曆是「KIN 109 超頻紅月」，用傳統馬雅曆是「KIN 56 自我存在黃戰士」。');
  // 點名的人真的不一樣：爸爸的八字時柱照校正是辰時（不校正是巳時）
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(DAD.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('bazi');
  await openFold(page, 'bazi');
  const hourZhi = dv.locator('table.pillars tr.big').nth(1).locator('td').last();
  await expect(hourZhi).toHaveText('辰');
  // 改過的那一項（紫微派別）在進階裡，所以進階自己開著
  const advanced = set.locator('#chart-settings-advanced');
  await expect(advanced).toHaveAttribute('open', '');
  await expect(advanced.locator(':scope > summary')).toHaveText('進階：多胞胎、紫微派別（一般用不到）');

  // 改回預設：生肖不動（為了孩子屬什麼特地改的），其他四項一次改回
  await expect(reset).toHaveText('其他 4 項改回預設（生肖不動）');
  await reset.click();
  expect(await stored()).toMatchObject({ animalYear: 'exact', sect: 1, solarTime: 'standard', ziweiYear: 'normal', ziweiSchool: 'default' });
  await expect(top).toHaveText('排盤設定（1 項改過）');
  await expect(now).toContainText('和預設不同的有 1 項：生肖（立春換）。');
  await expect(reset).toHaveCount(0);
  await expect(set).toHaveAttribute('open', '');
  await expect(set.getByRole('radiogroup', { name: '生肖從哪天換' }).getByRole('radio', { name: '立春換' })).toBeChecked();
  await expect(hourZhi).toHaveText('巳');
  // 剛按的那一排不會從手指底下消失：進階還開著
  await expect(advanced).toHaveAttribute('open', '');
  // 按錯可以復原：一次回到剛才那五項
  await expect(toast).toContainText('已改回預設：晚上 11 點後出生、出生時間、紫微換年、紫微派別。');
  await toast.getByRole('button', { name: '復原' }).click();
  await expect(toast).toBeHidden();
  expect(await stored()).toMatchObject(MINE);
  await expect(top).toHaveText('排盤設定（5 項改過）');
  await expect(hourZhi).toHaveText('辰');

  // 生肖也切回預設以後，剩下的就是「全部」；都改回去，最上面寫都是預設
  await set.getByRole('radiogroup', { name: '生肖從哪天換' }).locator('label', { hasText: '過年換' }).click();
  await expect(reset).toHaveText('4 項全部改回預設');
  await reset.click();
  await toast.getByRole('button', { name: '好' }).click();
  await expect(toast).toBeHidden();
  await expect(top).toHaveText('排盤設定（都是預設）');
  await expect(now).toHaveText('七項都是預設，也就是多數老師和排盤軟體的排法。看不懂就不用動。');
  await expect(reset).toHaveCount(0);
  expect(await stored()).toMatchObject({ animalYear: 'normal', sect: 1, solarTime: 'standard', ziweiYear: 'normal', ziweiSchool: 'default', mayaCount: 'dreamspell', twinMethod: 'sibling' });
});

test('排盤設定：名單上沒有人受影響的項目直說「選哪個都一樣」；沒有人用得到的兩項平常收著', async ({ page }) => {
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  const set = page.locator('#view-destiny #chart-settings');
  await expect(set.locator(':scope > summary')).toHaveText('排盤設定（都是預設）');
  await set.locator(':scope > summary').click();
  await expect(set.locator(':scope > p.hint')).toHaveText([
    '名單上沒有人在立春（2/4 前後）和過年中間出生：選哪個都一樣。',
    '名單上沒有人在晚上 11 點後出生：每個人的命盤選哪個都一樣。奇門在晚上 11 點後起局也照這一項。',
    /^名單上會不一樣的：媽媽（09:00 校正成 09:\d\d，|^名單上的人校正後四柱都一樣：選哪個，八字和紫微都不變。/,
    /^名單上沒有人的紫微會因為這一項不一樣：選哪個都一樣。要在立春和過年中間出生、有填出生時間的人才會不一樣：改成立春，紫微盤幾乎整張換/,
    /^每個人的印記都會換：我用 13 月亮曆是「KIN 109 超頻紅月」/,
  ]);
  await expect(set.locator(':scope > p.hint b')).toHaveCount(0);
  await expect(set.locator('#chart-settings-reset')).toHaveCount(0);
  // 進階平常收著；打開以後切一個選項整頁重畫，還是開著
  const advanced = set.locator('#chart-settings-advanced');
  await expect(advanced).not.toHaveAttribute('open', '');
  await advanced.locator(':scope > summary').click();
  await expect(advanced.locator('p.hint').first()).toHaveText('名單上沒有人填出生順序：用不到。雙胞胎、多胞胎到「我的」填第幾個出生才會用到。');
  await set.getByRole('radiogroup', { name: '多胞胎的紫微怎麼看' }).locator('label', { hasText: '老二借遷移宮' }).click();
  await expect(set.locator(':scope > summary')).toHaveText('排盤設定（1 項改過）');
  await expect(advanced).toHaveAttribute('open', '');
  await set.getByRole('radiogroup', { name: '多胞胎的紫微怎麼看' }).locator('label', { hasText: '弟妹借兄弟宮' }).click();
  await expect(set.locator(':scope > summary')).toHaveText('排盤設定（都是預設）');
  await expect(advanced).toHaveAttribute('open', '');
});

test('生肖照立春換時，沒存名單、臨時輸入的生日也照立春：剛認識的人、配對的兩個人是同一種算法', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  await seed(page, [ME], { animalYear: 'exact' });
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const fill = async (form, roc, m, d) => {
    await form.locator('input[inputmode="numeric"]').fill(roc);
    await form.locator('.birth-form select').nth(0).selectOption(m);
    await form.locator('.birth-form select').nth(1).selectOption(d);
  };
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('people');
  const quick = dv.locator('#people-quick');
  await quick.locator('summary').click();
  // 虛構的民國 80 年 2 月 10 日：那年立春 2/4、過年 2/15，照立春算屬羊，和屬馬的「我」六合（照過年算屬馬就不是）
  await fill(quick, '80', '2', '10');
  await quick.getByRole('button', { name: '看是哪一種人' }).click();
  await expect(quick.locator('.need-marks')).toContainText('屬羊（立春後、過年前出生，照過年算屬馬）');
  await expect(quick.locator('.need-marks .badge', { hasText: '生肖六合' })).toBeVisible();

  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  await mv.getByRole('radiogroup', { name: '配對方式' }).locator('label', { hasText: '精準（生日）' }).click();
  // 名單上只有自己：第 2 位本來就是另外輸入生日
  await expect(mv.getByRole('combobox', { name: '第 2 位', exact: true })).toHaveValue('manual');
  await fill(mv.locator('.card.person').nth(1), '80', '2', '10');
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('.match-result')).toContainText('生肖六合');
});

test('姓名：藝名和本名並排比較（存在手機、可移除）；匿名試算不儲存、可比多個名字', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('name');
  const card = (title) => dv.locator('section.card').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  const alt = card('藝名、筆名');
  await expect(alt.getByText('還沒有加藝名或筆名。加了會和本名並排比較。')).toBeVisible();
  await alt.getByRole('combobox', { name: '名字種類' }).selectOption('藝名');
  await alt.getByRole('textbox', { name: '藝名或筆名' }).fill('王明星');
  await alt.getByRole('button', { name: '加入比較' }).click();
  await expect(page.locator('#toast')).toContainText('已加入藝名「王明星」');
  const rows = card('藝名、筆名').locator('table.name-cmp tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('王小明');
  await expect(rows.nth(0)).toContainText('本名');
  await expect(rows.nth(1)).toContainText('王明星');
  await expect(card('藝名、筆名').locator('tr.best')).toHaveCount(1);
  // 存在名單裡：重開 App 還在；名單只多存名字，沒有別的
  const people = JSON.parse(await page.evaluate(() => localStorage.getItem('star.v1.people')));
  expect(people[0].altNames).toEqual([{ kind: '藝名', name: '王明星' }]);
  await page.reload();
  await tab(page, 'destiny');
  await expect(card('藝名、筆名').locator('table.name-cmp tbody tr')).toHaveCount(2);
  // 看完整分析：上面的姓名分析換成這個名字
  await card('藝名、筆名').getByRole('button', { name: '看完整分析' }).nth(1).click();
  await expect(card('姓名分析').getByRole('textbox', { name: '姓名（含姓氏）' })).toHaveValue('王明星');
  await expect(dv.locator('.name-chars .hz')).toHaveText(['王', '明', '星']);
  await card('藝名、筆名').getByRole('button', { name: '移除藝名「王明星」' }).click();
  await expect(card('藝名、筆名').getByText('還沒有加藝名或筆名。加了會和本名並排比較。')).toBeVisible();

  // 匿名試算：不存檔，重開 App 就沒了
  const trialCard = card('匿名試算');
  const input = trialCard.getByRole('textbox', { name: '要試算的名字' });
  await input.fill('林小雨');
  await trialCard.getByRole('button', { name: '加入比較' }).click();
  await input.fill('陳大文');
  await input.press('Enter');
  await expect(trialCard.locator('table.name-cmp tbody tr')).toHaveCount(2);
  await expect(trialCard.locator('thead th')).toHaveText(['名字', '綜合分', '人格', '總格', '三才']);
  await trialCard.getByRole('checkbox', { name: /配合我的八字/ }).check();
  await expect(trialCard.locator('thead th').last()).toHaveText('補到喜用');
  const stored = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(''));
  expect(stored).not.toContain('林小雨');
  expect(stored).not.toContain('陳大文');
  await trialCard.getByRole('button', { name: '移除「林小雨」' }).click();
  await expect(trialCard.locator('table.name-cmp tbody tr')).toHaveCount(1);
  await page.reload();
  await tab(page, 'destiny');
  await expect(card('匿名試算').getByText('還沒有加名字。一次可以比 6 個。')).toBeVisible();
});

test('今天：等級有依據、吉時表可點、偏財與幸運號碼可再換一組', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const today = page.locator('#view-today');
  await expect(today.locator('#today-hero h2')).toHaveText(/，小明$/);
  // 吉時表、偏財收在「看推算過程」：老師說今天已經講了幾點做什麼，要看每個時辰再打開
  await openFold(page, 'today');
  // 等級怎麼來的：主要看的兩家各自怎麼算，農民曆、生命靈數只當參考
  const sides = today.locator('#today-sides');
  await expect(sides.locator('.sys', { hasText: '八字' }).first()).toBeVisible();
  await expect(sides.locator('.sys', { hasText: '占星' })).toBeVisible();
  await expect(sides.locator('.sys', { hasText: '農民曆' })).toBeVisible();
  await expect(sides).toContainText('主要看八字、占星兩家');
  // 吉時表：點 11 點那格（2026-11-24 是白虎、諸事不宜，但測試日期不固定，只檢查有說明）
  await today.locator('.hour').nth(6).click();
  await expect(today.locator('.hour').nth(6)).toHaveAttribute('aria-pressed', 'true');
  await expect(today.locator('.hour-detail h3')).toContainText('11:00–12:59');
  // 幸運號碼：大樂透 6 顆，換一組後仍是 6 顆
  const balls = today.locator('.balls .ball');
  await expect(balls).toHaveCount(6);
  await today.getByRole('button', { name: '再換一組' }).click();
  await expect(balls).toHaveCount(6);
  await today.getByRole('combobox', { name: '選擇彩券' }).selectOption('superlotto638');
  await expect(today.locator('.balls .ball')).toHaveCount(7); // 第一區 6＋第二區 1
  await expect(today.getByText('不會提高中獎機率')).toBeVisible();
});

test('挑日子：近期提醒與擇日（換活動、點日期看理由）', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const fv = page.locator('#view-today');
  // 近期提醒、擇日、農民曆收成「挑日子」一條（不跟著上面看哪一天變），要用再打開
  await openFold(page, 'pick');
  await expect(fv.locator('#reminders ol.timeline li').first()).toBeVisible();
  await expect(fv.locator('#reminders .tl-basis').first()).toContainText('依據');
  const choose = fv.locator('#choose-day');
  await choose.getByRole('combobox', { name: '想做的事' }).selectOption('move');
  await expect(choose.locator('.heat button')).toHaveCount(30);
  await expect(choose.locator('ol.pairs li')).toHaveCount(5);
  await choose.locator('.heat button').nth(3).click();
  await expect(choose.locator('.hour-detail h3')).toContainText('分');
  // 農民曆裡也有這天的時辰吉凶
  await expect(fv.locator('.almanac .hours .hour')).toHaveCount(13);
});

test('運勢：我的行運（天上的行星對本命盤的角度）影響大的排前面、寫出哪天最準；只先列 6 個、可以展開；換到今年跟著換（固定 2026-12-06）', async ({ page }) => {
  await seed(page);
  await page.clock.setFixedTime(new Date('2026-12-06T10:00:00+08:00'));
  await page.goto('/');
  const tr = page.locator('#my-transits');
  // 行運清單是推算過程（老師說已經把影響大的講進去了），打開摺疊再看
  await openFold(page, 'today');
  await expect(tr.locator('h2')).toHaveText('你的行運');
  await expect(tr).toContainText('今天有 11 個相位：順的 7 個、要小心的 4 個，影響大的排前面。');
  const items = tr.locator('ul.transit-list > li');
  await expect(items).toHaveCount(6);
  // 天王星四分上升 12/21 才最準：今天還在靠近，不能講成已經過了
  await expect(items.first().locator('.tr-head')).toHaveText(['行運天王星 四分相 本命上升點還在靠近，12/21 最準']);
  await expect(items.first()).toHaveClass(/tone-bad/);
  await expect(items.nth(1).locator('.tr-head')).toHaveText(['行運天王星 合相 本命天頂還在靠近，2027/1/27 最準']);
  // 冥王星最準的那天在去年：寫出年份，說影響慢慢變小
  await expect(tr.locator('li', { hasText: '行運冥王星 三分相 本命天頂' })).toContainText('2025/11/23 最準，影響慢慢變小');
  await tr.getByRole('button', { name: '顯示全部 11 個' }).click();
  await expect(items).toHaveCount(11);
  await expect(tr.getByRole('button', { name: '收起' })).toBeVisible();
  // 換到「今年」：只看走得慢的行星，從立春算到明年立春
  await span(page, '今年');
  await openFold(page, 'year');
  await expect(tr).toContainText('今年有 22 個相位：順的 17 個、要小心的 5 個，影響大的排前面。');
  await expect(items).toHaveCount(6);
  await tr.getByRole('button', { name: '顯示全部 22 個' }).click();
  await expect(items).toHaveCount(22);
  await expect(items.first().locator('.tr-head')).toHaveText(['行運天王星 合相 本命天頂最準：5/26、2027/1/27']);
  await expect(tr.locator('li', { hasText: '行運天王星 四分相 本命上升點' })).toContainText('最準：6/11、12/21');
  // 一年只看走得慢的行星：太陽、水星、金星、火星幾天就過，列一整年會洗版
  await expect(tr.locator('li', { hasText: /行運(太陽|水星|金星|火星)/ })).toHaveCount(0);
});

test('運勢：今年加太陽回歸盤（回歸時刻、這一年的起訖、重點分好壞、完整的盤），可以看下一次；換回歸盤地點會記住，交叉分析的一年跟著換；不連網（固定 2026-12-06）', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  await page.clock.setFixedTime(new Date('2026-12-06T10:00:00+08:00'));
  await page.goto('/');
  await settled(page, 'today');
  // 只有「今年」那一格才有回歸盤：今天、這個月、2027 年的推算過程都沒有
  await openFold(page, 'today');
  await expect(page.locator('#solar-return')).toHaveCount(0);
  await span(page, '今年');
  await cells(page).nth(1).click();
  await openFold(page, 'year');
  await expect(page.locator('#my-transits')).toBeVisible();
  await expect(page.locator('#solar-return')).toHaveCount(0);
  await span(page, '今年');
  await openFold(page, 'year');
  const sr = page.locator('#solar-return');
  await expect(sr.locator('h2')).toHaveText('你的太陽回歸盤');
  await expect(sr.getByRole('radio', { name: '這一次' })).toBeChecked();
  // 1990/8/15 06:20 台北出生：2026 年太陽在台北時間 8/14 晚上回到出生的度數，下一次是 2027/8/15 清晨
  await expect(sr.locator('.sr-moment')).toHaveText('回歸時刻：2026/8/14 23:13（臺北市當地時間）');
  await expect(sr).toContainText('這一年：2026/8/14～2027/8/14（到下一次回歸的前一天）');
  const pts = sr.locator('ul.sr-points > li');
  await expect(pts.locator('b')).toHaveText(['上升金牛座', '太陽在第 4 宮', '月亮在第 5 宮', '水星在第 4 宮（角宮）', '木星在第 4 宮（角宮）', '冥王星在第 10 宮（角宮）', '命主星金星在第 6 宮', '上升落在本命第 9 宮']);
  const jupiter = pts.filter({ hasText: '木星在第 4 宮' });
  await expect(jupiter).toHaveClass(/tone-good/);
  await expect(jupiter).toContainText('這一年在家裡的事上機會比較多');
  // 完整的盤：上升度數、10 顆行星的星座和宮位
  await sr.locator('summary', { hasText: '完整的回歸盤' }).click();
  await expect(sr.locator('ul.sr-chart li')).toHaveCount(10);
  await expect(sr).toContainText('上升：金牛座 24°33′');
  await expect(sr.locator('ul.sr-chart li').first()).toHaveText(/^太陽：獅子座 \d+°\d\d′・第 4 宮$/);
  // 下一次
  await sr.locator('.seg label', { hasText: '下一次' }).click();
  await expect(sr.locator('.sr-moment')).toHaveText('回歸時刻：2027/8/15 05:02（臺北市當地時間）');
  await expect(pts.first().locator('b')).toHaveText('上升獅子座');
  // 換到紐約：同一個回歸時刻，上升和宮位不同，日期照紐約的
  await sr.locator('.seg label', { hasText: '這一次' }).click();
  await sr.getByLabel('回歸盤地點').selectOption('newyork');
  await expect(sr.locator('.sr-moment')).toHaveText('回歸時刻：2026/8/14 11:13（紐約當地時間）');
  await expect(sr).toContainText('這一年：2026/8/14～2027/8/13');
  await expect(pts.filter({ hasText: '火星在第 10 宮' })).toHaveClass(/tone-bad/);
  expect(await page.evaluate(() => localStorage.getItem('star.v1.srPlaces'))).toBe('{"p-0123456789abcdef":"newyork"}');
  // 交叉分析的一年用同一個地點：紐約的日期換年
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('cross');
  await dv.locator('#cross-intro').getByRole('radiogroup', { name: '看多長的一段' }).locator('label', { hasText: '一年' }).click();
  const periods = dv.locator('#cross-periods');
  await periods.locator('summary').click();
  await expect(periods.locator('.cross-systems li', { hasText: '占星' })).toHaveText('占星參考太陽回歸年（2026/8/14～2027/8/13，生日前後換年）');
  // 重開還記得紐約；改回出生地就從手機拿掉
  await page.reload();
  await tab(page, 'today');
  // 重開 App 從今天看起、摺疊回到收起（只記這次打開期間的開關）
  await span(page, '今年');
  await openFold(page, 'year');
  await expect(page.locator('#sr-place')).toHaveValue('newyork');
  await page.locator('#sr-place').selectOption('');
  await expect(page.locator('#solar-return .sr-moment')).toHaveText('回歸時刻：2026/8/14 23:13（臺北市當地時間）');
  expect(await page.evaluate(() => localStorage.getItem('star.v1.srPlaces'))).toBe('{}');
  await expect(page.locator('#view-today')).not.toContainText(/undefined|NaN/);
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url)), '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('紫微流月流日：預設看這個流月（四化、逐日要小心和比較順的日子，過去的變淡）；切今天、今年（12 個流月、標出現在）；選擇會記住（固定 2026-12-06）', async ({ page }) => {
  await seed(page);
  await page.clock.setFixedTime(new Date('2026-12-06T10:00:00+08:00'));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('ziwei');
  // 流月流日是推算過程：收在「看推算過程」裡，先打開
  await openFold(page, 'ziwei');
  const card = dv.locator('#ziwei-flow');
  const seg = card.getByRole('radiogroup', { name: '看哪一段' });
  await expect(seg.getByRole('radio', { name: '這個流月' })).toBeChecked();
  // 1990-08-15 卯時男：今年丙午，斗君起的農曆十月是己亥月，流月命宮在本命子女宮，武曲化祿進來
  await expect(card.locator('.zflow h3')).toHaveText('農曆十月・己亥月（11/9–12/8）');
  await expect(card.locator('.zflow')).toContainText('這個流月的命宮走到本命子女宮：子女、晚輩和桃花的事比較有感。');
  await expect(card.locator('.sf-verdict')).toHaveText('化祿（武曲）進到這個流月的命宮（本命子女宮）：這個流月事情比較順、容易有收穫，適合主動爭取。');
  await expect(card.locator('.sf-verdict')).toHaveClass(/good/);
  await expect(card.locator('.zflow > ul.reasons:not(.zflow-days) > li')).toHaveCount(4);
  const care = card.locator('ul.zflow-days').nth(0).locator('li');
  const good = card.locator('ul.zflow-days').nth(1).locator('li');
  await expect(care).toHaveText(['11/10（二）・戊子日・天機化忌', '11/20（五）・戊戌日・天機化忌', '11/30（一）・戊申日・天機化忌', '12/2（三）・庚戌日・天同化忌']);
  await expect(good).toHaveCount(8);
  // 今天以前的日子變淡，還沒到的（12/7）不變淡
  await expect(card.locator('ul.zflow-days li.past')).toHaveCount(11);
  await expect(good.last()).toHaveText('12/7（一）・乙卯日・天機化祿');
  await expect(good.last()).not.toHaveClass(/past/);

  await seg.locator('label', { hasText: '今天' }).click();
  await expect(card.locator('.zflow h3')).toHaveText('今天 12/6（日）・農曆十月廿八・甲寅日');
  await expect(card.locator('.zflow')).toContainText('今天的命宮走到本命命宮');
  await expect(card.locator('.sf-verdict')).toHaveText('化祿、化忌都沒有進命宮，沒有特別順或特別卡；看四化各落在哪一宮。');
  await expect(card.locator('.zflow')).toContainText('化忌（太陽）在夫妻宮：感情和伴侶這方面容易卡住');
  await expect(card.locator('.zflow')).toContainText('今天屬於農曆十月（己亥月）');

  await seg.locator('label', { hasText: '今年' }).click();
  const rows = card.locator('ol.zflow-year > li');
  await expect(rows).toHaveCount(12);
  await expect(card.locator('.zflow h3')).toHaveText('丙午年的流月（2026/2/17–2027/2/5）');
  await expect(card.locator('ol.zflow-year > li.now')).toHaveCount(1);
  await expect(card.locator('ol.zflow-year > li.now .dc-head')).toContainText('農曆十月11/9–12/8走到子女宮現在順');
  await expect(rows.filter({ hasText: '農曆九月' })).toContainText('要小心');
  await expect(rows.filter({ hasText: '農曆九月' })).toContainText('化忌（天機）進到本命命宮');
  // 宮名讀得通：不會出現「命宮在命宮」
  await expect(rows.first().locator('.dc-head')).toContainText('走到命宮');
  expect(await page.evaluate(() => localStorage.getItem('star.v1.ziweiFlowView'))).toBe('"year"');
  await page.reload();
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('ziwei');
  // 摺疊開關只記在這次打開 App 期間：重載後又是收起來的（先看老師的結論），選的期間則記住
  await expect(page.locator('#fold-ziwei')).not.toHaveAttribute('open', '');
  await openFold(page, 'ziwei');
  await expect(card.getByRole('radiogroup', { name: '看哪一段' }).getByRole('radio', { name: '今年' })).toBeChecked();
  await expect(rows).toHaveCount(12);
});

test('交叉分析：最上面是這段時間的答案（和今日、人生時間軸同一個），下面各系統並列（一天、一個月、一年各用自己的換期界線），看法相反兩邊都列、大環境不算票；前後翻頁、選日期、回到今天；選擇會記住；不連網（固定 2026-12-06）', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  await page.clock.setFixedTime(new Date('2026-12-06T10:00:00+08:00'));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('cross');
  const intro = dv.locator('#cross-intro');
  await expect(intro.locator('h2')).toHaveText('我的交叉分析');
  const seg = intro.getByRole('radiogroup', { name: '看多長的一段' });
  await expect(seg.getByRole('radio', { name: '一天' })).toBeChecked();
  const date = intro.getByLabel('選日期');
  await expect(date).toHaveValue('2026-12-06');
  await expect(intro.getByRole('button', { name: '回到今天' })).toBeHidden();
  // 各系統看的期間：1990-08-15 卯時男，12/6 是甲寅日、農曆十月廿八；天象、農民曆標「大環境」
  const periods = intro.locator('#cross-periods');
  await periods.locator('summary').click();
  // 這一天的答案：一天看八字和占星，其他三家當參考，不影響等級
  const answer = intro.locator('#cross-answer');
  await expect(answer.locator('b')).toHaveText('2026/12/6 這一天');
  await expect(answer.locator('.ly-level')).toHaveText('偏順・把握普通');
  await expect(answer.locator('p')).toHaveText('八字看順，占星沒有明顯的好壞。參考：紫微、生命靈數、瑪雅曆都沒有明顯的好壞。');
  await expect(periods.locator('.cross-systems li')).toHaveText(['八字主要甲寅日', '紫微參考農曆十月廿八・甲寅日', '占星主要2026/12/6', '生命靈數參考流日數 6', '瑪雅曆參考KIN 102', '天象大環境2026/12/6', '農民曆大環境農曆十月廿八']);

  // 要注意的主題：有人說要小心才列；看法不同時說順的一邊也講，不寫「列在下面」
  const warn = dv.locator('#cross-warn li');
  await expect(warn).toHaveCount(4);
  await expect(warn.first()).toContainText('感情觀點不同紫微提醒感情要多溝通；占星好壞都有。');
  // 這一天的答案是「偏順」：整體狀態不列進「要注意」（以前占星另外判一次，寫「占星提醒這段時間要保守一點」）
  await expect(warn.filter({ hasText: '整體狀態' })).toHaveCount(0);
  await expect(dv.locator('#cross-warn')).not.toContainText('下面');

  // 9 個主題：家庭兩個系統都說順＝多系統一致；健康只有紫微能看＝資料不足；交通沒有個人的訊號
  await expect(dv.locator('#cross-topics li.cross-row')).toHaveCount(9);
  const family = dv.locator('#cross-row-family');
  await expect(family.locator('.badge')).toHaveText('多系統一致・順');
  await expect(family).toHaveClass(/cls-agree dir-good/);
  await expect(family.locator('.cross-conclusion')).toHaveText('紫微、占星都說家裡的事比較順。');
  await expect(dv.locator('#cross-row-health .badge')).toHaveText('資料不足');
  await expect(dv.locator('#cross-row-health .cross-conclusion')).toHaveText('能判斷健康好壞的系統只有紫微，不夠兩個互相對照。');
  // 只有大環境（農民曆宜出行）的列：不寫「0 個系統」
  const travel = dv.locator('#cross-row-travel');
  await expect(travel.locator('.badge')).toHaveText('沒有明顯訊號');
  await expect(travel.locator('.cross-detail > summary')).toHaveText('各系統怎麼說（大環境 1 則）');
  // 整體狀態：和最上面同一個答案，依據寫得出加減了哪幾條；農民曆的黑道放大環境、不影響
  const overall = dv.locator('#cross-row-overall');
  await expect(overall.locator('.badge')).toHaveText('偏順・把握普通');
  await expect(overall).toHaveClass(/cls-answer dir-good/);
  await expect(overall.locator('.cross-conclusion')).toHaveText(await answer.locator('p').textContent());
  await expect(overall.locator('.cross-advice li')).toHaveText(['重要的事可以排在這段時間，主動一點。']);
  // 各主題每個系統怎麼說收在摺疊裡（外面是期間、提醒）
  await openFold(page, 'cross');
  await overall.locator('.cross-detail > summary').click();
  await expect(overall.locator('.cross-detail > .cross-view .hour-head b')).toHaveText(['八字', '紫微', '占星', '生命靈數', '瑪雅曆']);
  await expect(overall.locator('.cross-detail > .cross-view').first().locator('.ly-level')).toHaveText('順');
  await expect(overall.locator('#cross-overall-bazi > p').first()).toHaveText('甲寅日：順的有天干屬木（喜用）、地支屬木（喜用）、生肖半合。加減後看順。');
  await expect(overall.locator('.cross-env')).toContainText('農民曆');
  await expect(overall.locator('.cross-env')).toContainText('天牢（黑道）');
  await expect(overall.locator('.cross-env .ly-level')).toHaveText('要小心');

  // 往後一天、選日期（3/10 水星逆行：交通、事業的大環境）、早於生日的日子退回生日、回到今天
  await intro.getByRole('button', { name: '後一天 ›' }).click();
  await expect(date).toHaveValue('2026-12-07');
  await expect(answer.locator('b')).toHaveText('2026/12/7 這一天');
  await expect(intro.getByRole('button', { name: '回到今天' })).toBeVisible();
  await date.fill('2026-03-10');
  await expect(answer.locator('b')).toHaveText('2026/3/10 這一天');
  await expect(dv.locator('#cross-row-travel .cross-env')).toContainText('水星逆行 2/26～3/21');
  await date.fill('1980-01-01');
  await expect(date).toHaveValue('1990-08-15');
  await expect(intro.getByRole('button', { name: '‹ 前一天' })).toBeDisabled();
  await intro.getByRole('button', { name: '回到今天' }).click();
  await expect(date).toHaveValue('2026-12-06');
  await expect(intro.getByRole('button', { name: '回到今天' })).toBeHidden();

  // 一個月：八字看節氣月、紫微看同一個干支的農曆月、占星看國曆月；生命靈數、瑪雅曆沒有逐月的看法。主要的兩家說相反：平、把握低，兩邊都寫
  await seg.locator('label', { hasText: '一個月' }).click();
  await expect(answer.locator('b')).toHaveText('2026/12/6 所在的一個月');
  await expect(answer.locator('.ly-level')).toHaveText('平・把握低');
  await expect(answer.locator('p')).toHaveText('八字看要守，紫微看順。參考：占星看要守。');
  await expect(overall.locator('.cross-advice li')).toHaveText([/^順的那一邊：/, /^要小心的那一邊：/]);
  await expect(periods.locator('.cross-systems li').nth(0)).toHaveText('八字主要己亥月（11/7 立冬～12/6，大雪前）');
  await expect(periods.locator('.cross-systems li').nth(1)).toHaveText('紫微主要農曆十月・己亥月（11/9～12/8）');
  await expect(periods.locator('.cross-systems li').nth(2)).toHaveText('占星參考2026/12 整個月（國曆）');
  // 沒有逐月看法的兩家不標主要或參考，只標不能算
  await expect(periods.locator('.cross-systems li.off .badge')).toHaveText(['不能算', '不能算']);
  await expect(dv.locator('#cross-row-money .badge')).toHaveText('部分一致・順');
  await expect(dv.locator('#cross-row-money .cross-conclusion')).toHaveText('只有占星說財運比較好，八字、紫微沒有特別的訊號：參考就好。');
  await intro.getByRole('button', { name: '下個月 ›' }).click();
  await expect(date).toHaveValue('2027-01-06');
  await expect(answer.locator('b')).toHaveText('2027/1/6 所在的一個月');

  // 一年：八字立春換年、瑪雅從生日起算；選擇記在手機，重開還是一年
  await seg.locator('label', { hasText: '一年' }).click();
  await intro.getByRole('button', { name: '回到今天' }).click();
  await expect(answer.locator('b')).toHaveText('2026/12/6 所在的一年');
  // 和人生時間軸 2026 年同一個等級（那一頁的測試也寫「偏守」）
  await expect(answer.locator('.ly-level')).toHaveText('偏守・把握普通');
  await expect(periods.locator('.cross-systems li').nth(0)).toHaveText('八字主要丙午年（2026/2/4～2027/2/3，立春換年）');
  await expect(periods.locator('.cross-systems li', { hasText: '瑪雅曆' })).toHaveText('瑪雅曆參考流年印記 KIN 249（2026/8/15～2027/8/14，生日換年）');
  // 占星的一年是太陽回歸年：太陽在台北時間 8/14 晚上回到出生的度數，比生日早一天換年
  await expect(periods.locator('.cross-systems li', { hasText: '占星' })).toHaveText('占星參考太陽回歸年（2026/8/14～2027/8/14，生日前後換年）');
  await expect(intro.locator('#cross-period-note')).toHaveText(/^主要看八字、紫微，其他系統當參考。一整年比較長/);
  // 看法不同時寫得出先照誰（V2 第 6 輪 6G）：主要看的八字在提醒的排前面，只有占星在提醒的放後面；以前「事業」排在「健康」前面
  await expect(warn.locator('.hour-head b')).toHaveText(['感情', '人生變動', '整體狀態', '健康', '事業', '財運', '家庭']);
  await expect(warn.filter({ hasText: '人生變動' })).toContainText('八字提醒變動比較多，要預留彈性；占星好壞都有。主要看八字，占星當參考。');
  await expect(warn.filter({ hasText: '財運' })).toContainText('占星好壞都有；八字、紫微說財運比較好。主要看八字、紫微，占星當參考。');
  await expect(warn.filter({ hasText: '事業' })).toContainText('占星好壞都有。主要看的八字、紫微沒有特別的訊號，參考就好。');
  // 八字、占星都是好壞都有：主要看的自己就拿不定，不挑邊
  await expect(warn.first()).toContainText('八字、占星好壞都有，其他系統沒有特別的訊號。');
  await expect(warn.first()).not.toContainText(/主要看|參考/);
  const change = dv.locator('#cross-row-change');
  await expect(change.locator('.cross-conclusion')).toHaveText('看法不同：八字提醒變動比較多，要預留彈性，占星好壞都有。主要看八字，占星當參考。兩邊的依據都列在下面，不合成一個結論。');
  await expect(change.locator('.cross-advice li')).toHaveText([/^要小心的那一邊（主要）：/, /^順的那一邊（參考）：/]);
  expect(await page.evaluate(() => localStorage.getItem('star.v1.crossPeriod'))).toBe('"year"');
  await page.reload();
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('cross');
  await expect(dv.locator('#cross-intro').getByRole('radiogroup', { name: '看多長的一段' }).getByRole('radio', { name: '一年' })).toBeChecked();
  await expect(dv.locator('#cross-topics li.cross-row')).toHaveCount(9);
  await expect(dv.locator('.destiny-out')).not.toContainText(/undefined|null|NaN/);
  // 全部在手機上算：沒有連到別的網站、沒有送出資料
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url)), '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('交叉分析第二層（V2 第 2 輪）：依據標出流派和出處（坊間文昌表、坊間農民曆排法的白虎）、最後一張卡列各系統的流派、出處與限制；原本的字不動（2022 年）', async ({ page }) => {
  await seed(page);
  await page.clock.setFixedTime(new Date('2026-12-06T10:00:00+08:00'));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('cross');
  const intro = dv.locator('#cross-intro');
  const seg = intro.getByRole('radiogroup', { name: '看多長的一段' });
  await seg.locator('label', { hasText: '一年' }).click();
  await intro.getByLabel('選日期').fill('2022-06-01');
  await expect(intro.locator('#cross-answer b')).toHaveText('2022/6/1 所在的一年');
  await openFold(page, 'cross');
  // 只有一條依據、就是摘要那一句（壬寅年的文昌）：流派和出處接在摘要下面；摘要本身照舊
  const study = dv.locator('#cross-row-study');
  await study.locator('.cross-detail > summary').click();
  const wc = study.locator('#cross-study-bazi');
  await expect(wc.locator(':scope > p.small').first()).toHaveText('寅是你的文昌（以日干查）：主讀書、考試，別的條件好的時候更順。');
  await expect(wc.locator('.cross-cite')).toHaveText('流派：坊間文昌表｜出處：坊間通行的文昌表（古籍出處待考證）');
  // 坊間農民曆排法的白虎（屬馬，壬寅年白虎在午）：流派、出處都和古籍那一種分開寫
  await expect(dv.locator('#cross-family-bazi .cross-cite')).toHaveText('流派：民俗・坊間農民曆的排法｜出處：坊間多數農民曆的排法（沒有古籍出處）');
  // 和系統主要流派一樣、又沒有古籍出處的依據不多寫一行（生命靈數、瑪雅曆）；占星的一年多了太陽回歸盤，那幾條標回歸盤的流派
  await expect(dv.locator('#cross-topics .cross-view[id$="-numerology"] .cross-cite, #cross-topics .cross-view[id$="-maya"] .cross-cite')).toHaveCount(0);
  const sr = dv.locator('#cross-topics .cross-view[id$="-transit"] .cross-cite');
  expect(await sr.count()).toBeGreaterThan(0);
  expect(new Set(await sr.allTextContents())).toEqual(new Set(['流派：西洋占星・太陽回歸盤（整宮制）']));
  // 最後一張主題卡：每個系統的流派（主要的排第一）、這一年真的用到的出處、限制
  const basis = dv.locator('#cross-basis');
  await expect(dv.locator('#cross-topics-3 #cross-basis')).toHaveCount(1);
  await basis.locator(':scope > summary').click();
  await expect(basis.locator('.cross-basis-sys h4')).toHaveText(['八字', '紫微', '占星', '生命靈數', '瑪雅曆', '天象']);
  const bz = basis.locator('#cross-basis-bazi');
  await expect(bz.locator('p')).toHaveText(['流派：子平、子平・扶抑法取喜用、民俗・坊間農民曆的排法、坊間文昌表', '出處：坊間多數農民曆的排法（沒有古籍出處）；坊間通行的文昌表（古籍出處待考證）', '換年換日：立春換年、23 點後出生算隔天（排盤設定可改）', /^限制：喜用神預設照扶抑法取/, /^限制：文昌、羊刃、紅鸞這類神煞只列出來/]);
  // 同樣叫「2022 年」，每個系統從哪天換年不一樣，各寫各的（V2 X6）
  const edges = basis.locator('.cross-basis-sys p', { hasText: '換年換日：' });
  await expect(edges).toHaveText(['立春換年、23 點後出生算隔天（排盤設定可改）', '農曆正月初一換年、23 點後出生算隔天（排盤設定可改）', '太陽回到出生度數那天換年（生日前後）', '國曆 1 月 1 日換年', '生日換年', '國曆 1 月 1 日換年'].map((t) => `換年換日：${t}`));
  await expect(basis.locator('#cross-basis-transit p').first()).toHaveText('流派：西洋占星（回歸黃道）、西洋占星・太陽回歸盤（整宮制）');
  await expect(basis.locator('#cross-basis-transit p', { hasText: '出處：' })).toHaveCount(0);
  await expect(basis).not.toContainText(/undefined|null|NaN/);
  // 換成一天：多一個農民曆，第二層跟著重畫
  await seg.locator('label', { hasText: '一天' }).click();
  await expect(basis.locator('.cross-basis-sys h4')).toHaveText(['八字', '紫微', '占星', '生命靈數', '瑪雅曆', '天象', '農民曆']);
  await expect(basis.locator('#cross-basis-almanac p').first()).toHaveText('流派：通行農民曆');
  await expect(edges).toHaveCount(7);
  await expect(edges.last()).toHaveText('換年換日：每天 0 點換日');
});

/**
 * 分享圖卡、整本報告用：圖上寫了什麼（__drawn，從 canvas 畫字的地方記）、送出了什麼檔（__shared 摘要、__sent 原檔）、
 * 還沒收掉的圖片網址（__urls）；window.__hold 為真時先不交出圖（排在 __waiting），才看得到「畫到一半」的樣子
 */
const watchShare = (page) => page.addInitScript(() => {
  window.__drawn = [];
  window.__waiting = [];
  window.__urls = new Set();
  const [make, drop] = [URL.createObjectURL, URL.revokeObjectURL];
  URL.createObjectURL = (b) => { const u = make.call(URL, b); window.__urls.add(u); return u; };
  URL.revokeObjectURL = (u) => { window.__urls.delete(u); drop.call(URL, u); };
  const draw = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function record(text, ...rest) { window.__drawn.push(String(text)); return draw.call(this, text, ...rest); };
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function slow(done, ...rest) { return toBlob.call(this, (b) => (window.__hold ? window.__waiting.push(() => done(b)) : done(b)), ...rest); };
  // 測試的瀏覽器不能分享檔案，換成記下來（iPhone 可以）
  navigator.canShare = () => true;
  navigator.share = async (data) => { window.__sent = data.files; window.__shared = { keys: Object.keys(data), files: data.files.map((f) => [f.name, f.type, f.size > 50_000]) }; };
});

test('一張圖看完（2026/12/27）：畫成重點和命盤兩張，圖上寫的就是老師說的那幾句；看別人不寫「你」；勾匿名只剩重點、沒有名字生日，重畫好之前按不到分享；關掉回到原本的按鈕；不連外', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await seed(page, [ME, MOM]);
  await watchShare(page);
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.goto('/');
  await tab(page, 'destiny');
  const card = page.locator('#view-destiny section.master').first();
  const btn = card.locator('#reading-overview');
  await expect(btn).toHaveText('一張圖看完');
  const close = (await card.locator('.master-close').textContent()).replace(/^老師叮嚀/, '');
  await btn.click();
  const sheet = page.locator('.sheet');
  const imgs = sheet.locator('img.sheet-img');
  const alts = () => imgs.evaluateAll((els) => els.map((e) => e.alt));
  await expect(imgs).toHaveCount(2);
  expect(await alts()).toEqual(['我的命盤重點', '我的命盤']);
  // 真的畫得出來（不是空白的圖），寬度夠大、手機放大看不會糊
  expect(await imgs.evaluateAll((els) => els.map((e) => [e.naturalWidth, e.naturalHeight > 1500]))).toEqual([[1080, true], [1080, true]]);
  const text = () => page.evaluate(() => window.__drawn.join('').replace(/\s/g, ''));
  const flat = (t) => t.replace(/\s/g, '');
  const mine = await text();
  // 老師叮嚀、最明顯的特質、今年的等級，和頁面上是同一個答案
  expect(close).toBe('趁現在多存糧：2028 年（38 歲）起要開始守。');
  for (const t of [close, '愛思考、會分析', '會照顧人、重家庭', '2026 年（36 歲）偏守', '1990 年 8 月 15 日 06:20', '王4 畫小3 畫明8 畫']) expect(mine).toContain(flat(t));
  // 長圖要捲好幾屏：分享和下載放在圖的上面，打開就按得到
  const share = sheet.getByRole('button', { name: '分享／存到相簿' });
  await expect(share).toBeInViewport({ ratio: 1 });
  await expect(sheet.getByRole('link')).toHaveText(['下載第 1 張', '下載第 2 張']);
  await share.click();
  // 只帶檔案：同時帶 title，iOS 會只送出文字、圖被丟掉
  expect(await page.evaluate(() => window.__shared)).toEqual({ keys: ['files'], files: [['reading.png', 'image/png', true], ['reading-2.png', 'image/png', true]] });

  // 勾匿名：圖還沒重畫好之前，按不到分享和下載（不然送出去的是寫著名字的舊圖）
  const box = sheet.getByRole('checkbox', { name: /^匿名：不寫名字，也不附命盤圖/ });
  const waiting = (n) => page.waitForFunction((k) => window.__waiting.length === k, n);
  await page.evaluate(() => { window.__hold = true; });
  await box.check();
  await waiting(1);
  await expect(share).toBeDisabled();
  expect(await sheet.locator('.actions a').evaluateAll((els) => els.map((e) => e.hasAttribute('href')))).toEqual([false, false]);
  expect(await alts(), '舊的圖先留著，不閃空白').toEqual(['我的命盤重點', '我的命盤']);
  // 還沒畫好又取消、再勾一次：最後勾的那一批先好，寫著名字的那一批晚到，不能蓋上去
  await box.uncheck();
  await waiting(2);
  await page.evaluate(() => { window.__drawn.length = 0; });
  await box.check();
  await waiting(3);
  const anon = await text();
  await page.evaluate(() => { window.__hold = false; window.__waiting.pop()(); });
  await expect(imgs).toHaveCount(1);
  await page.evaluate(() => window.__waiting.splice(0).forEach((f) => f()));
  await page.waitForFunction(() => window.__urls.size === 1);
  expect(await alts()).toEqual(['命盤重點']);
  await expect(share).toBeEnabled();
  expect(anon).toContain(flat(close));
  expect(anon).not.toMatch(/王小明|\d畫|我的|8月15日|06:20|日主|生命靈數/);
  await share.click();
  expect((await page.evaluate(() => window.__shared)).files).toEqual([['reading.png', 'image/png', true]]);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(btn).toBeFocused();
  await expect(btn).toHaveText('一張圖看完');
  expect(await page.evaluate(() => window.__urls.size), '關掉就收掉圖片').toBe(0);

  // 看媽媽：圖不經過畫面層的換名字，自己要換；上次勾的匿名記得住，先拿掉再看
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(MOM.id);
  await expect(card.locator('.master-verdict')).toContainText('媽媽');
  await page.evaluate(() => { localStorage.setItem('star.v1.shareAnon', 'false'); window.__drawn.length = 0; });
  await card.locator('#reading-overview').click();
  await expect(imgs).toHaveCount(2);
  expect(await alts()).toEqual(['媽媽的命盤重點', '媽媽的命盤']);
  const hers = await text();
  expect(hers).toContain(flat((await card.locator('.master-close').textContent()).replace(/^老師叮嚀/, '')));
  expect(hers).not.toContain('你');

  // 畫不出來（手機記憶體不夠時瀏覽器會交出空的圖）：面板裡重畫失敗、一按下去就失敗，都要說怎麼辦，不留按了會送出舊圖的按鈕
  await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = (done) => done(null); });
  await sheet.getByRole('checkbox', { name: /^匿名/ }).check();
  await expect(sheet.locator('.warn')).toHaveText('這次沒有畫出來：關掉這個視窗，再按一次。');
  await expect(sheet.locator('.actions > *')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await btn.click();
  await expect(page.locator('#toast')).toHaveText('圖沒有畫出來：再按一次；一直不行，把 App 從多工畫面往上滑掉再打開。');
  await expect(btn).toHaveText('一張圖看完');
  await expect(sheet).toBeHidden();
  expect(requests.filter((r) => r.method !== 'GET' || !(r.url.startsWith(baseURL) || r.url.startsWith('blob:')))).toEqual([]);
});

test('整本報告（2026/12/28）：按鈕寫排到第幾頁、旁邊的不動；好了是一個 PDF，檔名、頁數、目錄對得上，寫的就是老師說的那幾句；勾匿名沒有名字生日和命盤，重排好之前按不到分享；看別人整本不寫「你」；畫不出來會說怎麼辦；不連外', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  // 名字裡有檔名不能用的字：檔名要拿掉，報告裡照寫
  const PAL = { ...MOM, name: '阿月/小月' };
  await seed(page, [ME, PAL]);
  await watchShare(page);
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.goto('/');
  await tab(page, 'destiny');
  const card = page.locator('#view-destiny section.master').first();
  const btn = card.locator('#reading-report');
  await expect(btn).toHaveText('整本報告');
  const close = (await card.locator('.master-close').textContent()).replace(/^老師叮嚀/, '');
  await btn.evaluate((b) => {
    window.__steps = [];
    const others = [...b.parentElement.children].filter((x) => x !== b);
    new MutationObserver(() => window.__steps.push([b.textContent, ...others.map((x) => { const r = x.getBoundingClientRect(); return `${r.left},${r.width}`; })]))
      .observe(b, { childList: true, characterData: true, subtree: true });
  });
  const waiting = (n) => page.waitForFunction((k) => window.__waiting.length === k, n);
  await page.evaluate(() => { window.__hold = true; });
  await btn.click();
  await waiting(1);
  // 還在排的時候按旁邊那顆、又按一次：都不理，不會同時排兩份（又按一次的話，下面按鈕上的字會多出來）
  await card.locator('#reading-overview').click();
  await expect(card.locator('#reading-overview')).toHaveText('一張圖看完');
  await btn.click();
  await page.evaluate(() => { window.__hold = false; window.__waiting.splice(0).forEach((f) => f()); });
  const sheet = page.locator('.sheet');
  const share = sheet.getByRole('button', { name: '分享／存到檔案' });
  await expect(share).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('dialog', { name: '分享整本報告' })).toBeVisible();
  const imgs = sheet.locator('img.sheet-img');
  const pages = await imgs.count();
  expect(pages).toBeGreaterThan(9);
  const steps = await page.evaluate(() => window.__steps);
  expect(steps.map((x) => x[0])).toEqual(['排版中…', ...Array.from({ length: pages }, (_, i) => `第 ${i + 1} 頁`), '整本報告']);
  expect([...new Set(steps.map((x) => x.slice(1).join('｜')))], '頁數在跳，旁邊的按鈕不跟著動').toHaveLength(1);
  const hint = sheet.locator('.hint');
  await expect(hint).toHaveText(/^共 \d+ 頁、\d+\.\d MB。PDF 裡的字是圖，不能選取和搜尋。$/);
  expect(await hint.textContent()).toContain(`共 ${pages} 頁、`);
  expect(await imgs.evaluateAll((els) => els.slice(0, 2).map((e) => e.alt))).toEqual(['我的命盤報告', '第 2 頁']);
  expect(await imgs.first().evaluate((e) => [e.naturalWidth, e.naturalHeight])).toEqual([1620, 2291]);

  const text = () => page.evaluate(() => window.__drawn.join('').replace(/\s/g, ''));
  const flat = (t) => t.replace(/\s/g, '');
  const mine = await text();
  for (const t of [close, '愛思考、會分析', '1990 年 8 月 15 日 06:20', '未來 10 年', '依據與限制', '前面每一章就是照這張盤寫的']) expect(mine).toContain(flat(t));
  // 分享：一個 PDF、只帶檔案（同時帶 title，iOS 會只送出文字、檔案被丟掉）
  await expect(sheet.getByRole('link')).toHaveText(['下載 PDF']);
  await expect(sheet.getByRole('link')).toHaveAttribute('download', '我的命盤報告.pdf');
  await share.click();
  expect(await page.evaluate(() => window.__shared)).toEqual({ keys: ['files'], files: [['我的命盤報告.pdf', 'application/pdf', true]] });
  const pdf = () => page.evaluate(async () => {
    const t = new TextDecoder('latin1').decode(await window.__sent[0].arrayBuffer());
    return { head: t.slice(0, 8), end: t.endsWith('%%EOF\n'), pages: t.match(/\/Type \/Page /g).length, links: t.match(/\/Subtype \/Link /g).length, who: /\/(Info|Title|Author) /.test(t) };
  });
  const full = await pdf();
  expect(full).toEqual({ head: '%PDF-1.4', end: true, pages, links: full.links, who: false });

  // 勾匿名：還沒重排好之前，按不到分享和下載（不然送出去的是寫著名字的那一份）
  const box = sheet.getByRole('checkbox', { name: '匿名：不寫名字和生日，也不附命盤那一頁' });
  await page.evaluate(() => { window.__hold = true; });
  await box.check();
  await waiting(1);
  await expect(share).toBeDisabled();
  expect(await sheet.locator('.actions a').evaluate((e) => e.hasAttribute('href'))).toBe(false);
  await page.evaluate(() => window.__waiting.shift()());
  await expect(hint).toHaveText('正在重排第 1 頁…');
  await waiting(1);
  // 排到一半取消、再勾一次：寫著名字的那一本晚到，不能蓋上去；不要的那兩本也不再往下排
  await box.uncheck();
  await waiting(2);
  await page.evaluate(() => { window.__drawn.length = 0; });
  await box.check();
  await waiting(3);
  await page.evaluate(() => { window.__hold = false; window.__waiting.splice(0).reverse().forEach((f) => f()); });
  await expect(share).toBeEnabled();
  const left = await imgs.count();
  expect(await imgs.first().getAttribute('alt')).toBe('命盤報告');
  await expect(hint).toContainText(`共 ${left} 頁、`);
  const anon = await text();
  expect(anon).toContain(flat(close));
  expect(anon.split('依據與限制')).toHaveLength(3); // 目錄一次、最後一頁一次：只有匿名那一本排完
  expect(anon).not.toMatch(/王小明|我的命盤|8月15日|06:20|農曆庚午|照這張盤寫的/);
  await expect(sheet.getByRole('link')).toHaveAttribute('download', '命盤報告.pdf');
  await share.click();
  expect((await page.evaluate(() => window.__shared)).files).toEqual([['命盤報告.pdf', 'application/pdf', true]]);
  expect(await pdf()).toEqual({ ...full, pages: left, links: full.links - 1 }); // 目錄少「命盤」那一項
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(btn).toBeFocused();
  await expect(btn).toHaveText('整本報告');
  expect(await btn.evaluate((b) => b.style.flex), '排的時候鎖住的寬度要放開，手機轉橫的才會跟著變').toBe('');
  expect(await page.evaluate(() => window.__urls.size), '關掉就收掉圖片和 PDF').toBe(0);

  // 看別人：報告不經過畫面層的換名字，自己要換
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(PAL.id);
  await expect(card.locator('.master-verdict')).toContainText('阿月/小月');
  await page.evaluate(() => { localStorage.setItem('star.v1.shareAnon', 'false'); window.__drawn.length = 0; });
  await btn.click();
  await expect(sheet.getByRole('link')).toHaveAttribute('download', '阿月小月的命盤報告.pdf');
  const hers = await text();
  expect(hers).toContain(flat((await card.locator('.master-close').textContent()).replace(/^老師叮嚀/, '')));
  expect(hers).toContain('阿月/小月的命盤報告');
  expect(hers).not.toContain('你');
  await page.keyboard.press('Escape');

  // 排到第 3 頁失敗（手機記憶體不夠時瀏覽器會交出空的圖）：說怎麼辦、前面排好的收掉，按鈕回到原樣、可以再按
  await page.evaluate(() => {
    const real = HTMLCanvasElement.prototype.toBlob;
    let n = 0;
    HTMLCanvasElement.prototype.toBlob = function broken(done, ...rest) { n += 1; return n > 2 ? done(null) : real.call(this, done, ...rest); };
  });
  await btn.click();
  await expect(page.locator('#toast')).toHaveText('報告沒有排出來：再按一次；一直不行，把 App 從多工畫面往上滑掉再打開。');
  await expect(btn).toHaveText('整本報告');
  await expect(sheet).toBeHidden();
  expect(await page.evaluate(() => window.__urls.size), '前面排好的兩頁也要收掉').toBe(0);
  expect(requests.filter((r) => r.method !== 'GET' || !(r.url.startsWith(baseURL) || r.url.startsWith('blob:')))).toEqual([]);
});

test('命盤：綜合解讀、八字、流年、紫微、姓名、瑪雅、生命靈數、稱骨都算得出來', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  // 預設是綜合解讀：最上面是老師解盤（只採用兩個以上系統一致的說法，括號寫依據），七個面向收在「各系統怎麼說」
  const syn = dv.locator('section.master').first();
  // 斷語一句話；重點逐點講，每一點的原因（哪幾個系統、哪一項）寫在那一點底下（使用者回饋：不要像在唸標題）
  await expect(syn.locator('.master-verdict')).toContainText('你命中最明顯的是「愛思考、會分析」和「會照顧人、重家庭」，宜做');
  // 斷語不接今年：今年那一點在三行結論裡，叮嚀也講今年，斷語再接就是同一句看三遍（2026-12-13）
  await expect(syn.locator('.master-verdict')).not.toContainText(/年（\d+ 歲）整體|今年整體/);
  // 今年和運勢、人生時間軸同一個等級，後面寫出八字、紫微各怎麼看；占星只列參考，不參加（V2 X1：以前 2 比 1 就寫「整體偏順」）
  await expect(syn.locator('.sum-claim', { hasText: /^\d{4} 年（\d+ 歲）/ })).toHaveText(['2026 年（36 歲）偏守：八字看要守，紫微沒有明顯的好壞']);
  // 老師叮嚀（2026-12-13 老師口吻）：三行結論下面一句，依今年幾家看好壞組；「看完整解讀」收著也看得到。
  // 今年的好壞三行結論已經講了（12/13 收尾 2）：叮嚀只講做法，不再用「今年順：」「今年好壞參半：」開頭、不說「轉順」
  await expect(syn.locator('.master-close')).toBeVisible();
  await expect(syn.locator('.master-close')).toContainText(/^老師叮嚀(想做的事趁(過年前|現在)做|順的事趁勢做|推得動的事趁現在做|卡住的事先放慢|過年前穩著走|先穩著走|先把本事練好|照步調穩穩走|趁現在多存糧|把強項做深就好|[^：，。]{2,8}：(守住就是贏|其他照步調走|順的事趁勢做))/);
  // 測試的今天是 12/18，今年只剩兩個禮拜：不叫人「趁今年做」（2026-12-27）
  await expect(syn.locator('.master-close')).not.toContainText(/趁今年|今年穩著走/);
  await expect(syn.locator('.master-close')).not.toContainText(/今年(順|平穩|好壞參半|最要緊)|轉順/);
  await expect(syn.locator('details.master-full .master-close')).toHaveCount(0);
  // 逐點的原因收在「看完整解讀」裡（#231 三行結論）
  await syn.locator('details.master-full > summary').click();
  await expect(syn.locator('ol.points > li', { hasText: '最明顯的特質：「愛思考、會分析」' })).toContainText('紫微（命宮天機）');
  await expect(syn.locator('ol.points > li', { hasText: '適合的工作方向：' })).toContainText('都指向這一類');
  // 完整解讀那一點的「為什麼」列得出每一家的依據，占星寫出哪幾天換星座（V2 X3：看整年，不看打開那一天）
  await expect(syn.locator('ol.points > li', { hasText: '2026 年（36 歲）偏守：八字看要守，紫微沒有明顯的好壞' })).toContainText(/參考：占星看順，木星 6\/30 起和你的太陽成合相（有機會），土星 2\/13 以前/);
  // 依據與限制（V2 第 2 批）：排在完整解讀最後；流派照參與的各家和設定的派別寫，出處只有八字的格局有古書可查，
  // 每一家從哪天換年、幾點換日各列各的（V2 X6），限制講八字大運和紫微大限的十年起訖不同
  const synBasis = syn.locator('details.master-full > details.master-basis');
  await expect(syn.locator('details.master-full > :last-child')).toHaveClass(/master-basis/);
  await synBasis.locator(':scope > summary').click();
  await expect(synBasis.locator(':scope > summary')).toHaveText('依據與限制');
  await expect(synBasis.locator('p')).toHaveText([
    '流派：西洋占星（回歸黃道）、子平・扶抑法取喜用、子平・月令定格、紫微・通行版、生命靈數、瑪雅・13 月亮曆',
    '出處：《子平真詮》的取格與成敗救應（待考證）',
    '換年換日：占星・國曆 1 月 1 日換年；八字・立春換年、23 點後出生算隔天（排盤設定可改）；紫微・農曆正月初一換年、23 點後出生算隔天；生命靈數・國曆 1 月 1 日換年；瑪雅・生日換年',
    '限制：「今年」各家的起點不同，放在一起看的是這一年的大方向。',
    '限制：占星、瑪雅一年裡會換，照日期分開看；順或辛苦的日子加起來不到四個月，不算這一年的好壞。',
    '限制：八字大運照交運日換、紫微大限照虛歲換，兩家的十年起訖不同；兩家都看順或都看守，才寫成這十年的結論。',
  ]);
  await expect(synBasis.locator('p').first()).toBeVisible();
  // 只有一個系統說的不進結論，收在摺疊裡
  await expect(syn.locator('#syn-singles summary')).toContainText('只有一家提到的');
  await expect(syn).not.toContainText(/undefined|null|NaN/);
  await expect(dv.locator('details.area')).toHaveCount(7);
  await expect(dv.locator('details.area[open]')).toHaveCount(0);
  // 瑪雅銀河印記也在綜合解讀裡：個性（印記＋調性）和今年（流年印記）
  // 七個面向固定順序：第一個是個性、最後一個是今年（「個性」兩字也會出現在健康的內文裡，不用文字找）
  await expect(dv.locator('details.area').first()).toContainText('銀河印記 KIN 109「超頻紅月」');
  await expect(dv.locator('details.area').last()).toContainText(/流年印記 8\/14 以前是 KIN 144「磁性黃種子」：.+8\/15 起是 KIN 249「月亮紅月」/);
  // 七個面向的原文是老師解盤的依據：收在「看各系統的原文和說中與不像」
  await expect(page.locator('#fold-reading > summary .pf-label')).toHaveText('看各系統的原文和說中與不像');
  await openFold(page, 'reading');
  await dv.locator('details.area summary', { hasText: '財運' }).click();
  await expect(dv.locator('details.area[open] .sys', { hasText: '紫微' }).first()).toBeVisible();
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('bazi');
  await expect(dv.locator('table.pillars tr.big').first()).toContainText('庚甲壬癸');
  // 八字的老師怎麼看是讀盤：日主像什麼、喜用是哪一種十神（白話）、十神最多的是幫手還是負擔、格局
  const bzm = dv.locator('section.master');
  // 身強、身弱是術語：看得到的斷語講成「能量足」，為什麼是身強寫在第 1 點的原因裡；
  // 老師口吻（2026-12-13）：先下總評（偏印格成格「底子不錯」），日主用比喻（壬水像大江大海）
  await expect(bzm.locator('.master-verdict')).toContainText('你的命底子不錯：壬水像大江大海、能量足，最需要「火」（三種取法一致）——資源、金錢和實際成果');
  // 比喻在總評講過：三行結論第一行只講這個比喻代表什麼，不再出現「壬水像大江大海」（2026-12-13）
  await expect(bzm.locator('.sum-claim').first()).toHaveText('大江要流動，適合變化多、格局大的舞台');
  // 八字的叮嚀講大運：從今年起哪一段順、哪一段壓力多（年份帶實歲），收著也看得到
  await expect(bzm.locator('.master-close')).toBeVisible();
  await expect(bzm.locator('.master-close')).toContainText(/^老師叮嚀(\d{4}–\d{4}（\d+–\d+ 歲）這 \d+ 年(走順運|壓力多一點)|大運起伏不大)/);
  // 原因逐點寫在結論底下：為什麼是身強、為什麼最需要火、格局怎麼來的
  await bzm.locator('details.master-full > summary').click();
  // 斷語已經講「最需要「火」」：那一點的結論改講怎麼補（#287 斷語講總評、三行結論講細節）
  await expect(bzm.locator('ol.points > li', { hasText: '怎麼補「火」' })).toContainText('火對日主水來說是「財」');
  await expect(bzm.locator('ol.points > li', { hasText: '格局是偏印格' })).toBeVisible();
  await expect(bzm.locator('details.remedy summary').first()).toHaveText('補運：多接觸「火」，其次是「木」');
  // 依據與限制（V2 第 2 批）：喜用照扶抑法、格局照月令定格（《子平真詮》沒有逐字核對紀錄，寫待考證）；
  // 三種取法都比過，所以也列調候；有出生時間，不寫只看三柱
  const bzBasis = bzm.locator('details.master-full > details.master-basis');
  await expect(bzBasis).toHaveCount(1);
  await bzBasis.locator(':scope > summary').click();
  await expect(bzBasis.locator('p')).toHaveText([
    '流派：子平・扶抑法取喜用、子平・月令定格、子平・調候法（看出生季節的冷暖）',
    '出處：《子平真詮》的取格與成敗救應（待考證）；《窮通寶鑑》依日干和出生月查的調候用神',
    '換年換日：八字・立春換年、節氣換月、23 點後出生算隔天（排盤設定可改）',
    '限制：喜用神照扶抑法取：看日主強弱，取讓五行平衡的那一個。調候法看季節、格局法看出生月份，三種有時不同；開運佈置、幸運色照扶抑法，在「五行與喜用神」可以核對、改選。',
    '限制：格局只看月令（出生月份那個字）定一生的主軸，和喜用神是兩套看法；兩者說法不同時，開運佈置、幸運色照喜用神。',
    '限制：大運的好壞照喜用神看天干、地支各自的喜忌；交運日照出生時間和節氣推算。',
  ]);
  await expect(bzBasis.locator('p').last()).toBeVisible();
  // 格局：申月本氣庚透年干 → 偏印格；印章與成敗說明都在
  await expect(dv.locator('.geju-head h3')).toContainText('格局：偏印格');
  await expect(dv.locator('.seal')).toHaveText('偏印格');
  await tool.selectOption('liunian');
  await openFold(page, 'liunian');
  await expect(dv.locator('#liunian-taisui').getByRole('heading', { name: '犯太歲' })).toBeVisible();
  // 人生時間軸：10 年、先講哪幾年要注意，點開一年看可能遇到的事；接下來 12 個月（節氣換月）
  const life = dv.locator('section.card.feature', { hasText: '的人生時間軸' });
  await expect(life.locator('details.ly')).toHaveCount(10);
  await expect(life.getByText('最需要注意：')).toBeVisible();
  // 年份裡面還有一個收起來的「其他傳統說法」，它也有 summary：只點年份自己那一層
  await life.locator('details.ly').first().locator(':scope > summary').click();
  await expect(life.locator('details.ly').first()).toContainText('工作：');
  // 只提醒、不影響等級的傳統說法（刑害破、神煞、白虎…）收在每一年裡；犯太歲卡列出白虎的兩種算法
  await expect(life.locator('details.more', { hasText: '其他傳統說法（不影響等級' }).first()).toBeAttached();
  // 第二層（V2 第 2 輪）：神煞那幾條寫出處、白虎兩種排法各寫流派和出處；子平的刑害破合不多寫一行；最後一行是限制
  const extra2026 = life.locator('details.ly').first().locator('details.more', { hasText: '其他傳統說法' });
  await expect(extra2026.locator('li')).toHaveCount(3);
  await expect(extra2026.locator('.warn-cite')).toHaveText(['出處：《三命通會》卷三〈論羊刃〉', '出處：《三命通會》卷三〈論災煞〉']);
  await expect(extra2026.locator('.warn-limit')).toHaveText(/^限制：神煞只看流年和流月，流日不看；/);
  await expect(life.locator('details.ly').nth(4).locator('.warn-cite')).toHaveText(['流派：民俗・古籍的歲神排法｜出處：《欽定協紀辨方書》卷三白虎條']);
  await expect(life.locator('details.ly').nth(8).locator('.warn-cite')).toHaveText(['流派：民俗・坊間農民曆的排法｜出處：坊間多數農民曆的排法（沒有古籍出處）']);
  await expect(dv.getByText('犯白虎（民俗）：').first()).toBeVisible();
  await expect(dv.getByText(/古籍算法（白虎在歲後四辰）是屬.；坊間多數農民曆的排法是屬./).first()).toBeVisible();
  await expect(life.locator('details.ly').first().locator('.sys', { hasText: '生命靈數' })).toBeVisible();
  await expect(dv.locator('ol.months > li')).toHaveCount(12);
  await tool.selectOption('ziwei');
  await openFold(page, 'ziwei');
  await expect(dv.locator('.ziwei-grid .palace')).toHaveCount(12);
  // 預設的排法標在命盤卡上（V2 B3）
  await expect(dv.locator('.ziwei-method')).toHaveText('排法：通行版・正月初一換年・23 點換日');
  // 紫微重點：命宮、身宮、生年四化（庚年：太陽祿、武曲權、太陰科、天同忌）；大限另外一張，只有一步是「現在」
  const zs = dv.locator('section.card.feature', { hasText: '的紫微重點' });
  await expect(zs).toContainText('命宮天機、天梁');
  await expect(zs).toContainText('身宮在遷移宮');
  await expect(zs).toContainText('天同化忌在財帛');
  await expect(dv.locator('#ziwei-decades ol.decades > li.now')).toHaveCount(1);
  // 大限四化（V2 B5）：37 歲走田宅大限（癸干），貪狼化忌在對宮子女 → 從順變平，畫面寫出為什麼
  await expect(dv.locator('#ziwei-decades .decade-mutagens')).toHaveText('現在走田宅大限（癸干）：破軍化祿在僕役宮、巨門化權在夫妻宮、太陰化科在財帛宮、貪狼化忌在子女宮。');
  await expect(dv.locator('#ziwei-decades ol.decades > li.now .ly-level')).toHaveText('平');
  await expect(dv.locator('#ziwei-decades')).toContainText('落在這一宮三方四正的已經算進上面的順或辛苦（只看本命是「順」，加上這十年的四化是「平」）。');
  // 一打開就示範命宮的三方四正：連線、三個被照會的宮；命宮格局列出機月同梁
  await expect(dv.locator('.sf-lines polygon')).toHaveCount(1);
  await expect(dv.locator('.palace.sf-on')).toHaveCount(3);
  await expect(dv.locator('section.card:not(.master) ul.reasons li', { hasText: '機月同梁' })).toBeVisible();
  // 紫微的老師怎麼看是讀盤：命宮主星＋格局和三方四正一起講＋生年祿忌＋現在的大限
  const zm = dv.locator('section.master');
  // 斷語講總評（命宮主星、底子），生年祿忌是三行結論的第一行，斷語不再接（#287：以前斷語把三行的標題接起來講一遍）
  await expect(zm.locator('.master-verdict')).toContainText('命宮坐天機、天梁，聰明反應快、善於規劃與出點子。');
  await expect(zm.locator('.master-verdict')).not.toContainText('感情是福氣');
  await expect(zm.locator('.sum-claim').first()).toHaveText('感情是福氣，錢是功課');
  await expect(zm.locator('ol.points')).toContainText('坐的是天機、天梁');
  await expect(zm.locator('ol.points')).toContainText('命宮格局是機月同梁（吉格）');
  await expect(zm.locator('ol.points')).toContainText('化祿（好運、順利的記號）落在夫妻宮，化忌（卡關、放不下的記號）落在財帛宮');
  await expect(zm.locator('ol.points')).toContainText(/現在這十年（虛歲 \d+–\d+ 歲）/);
  await expect(zm.locator('ol.points')).toContainText('這一宮的三方四正加上這十年的四化，吉星、煞星差不多。');
  // 叮嚀講轉折（後面哪一段辛苦、哪一段順），不重講「現在這十年」的歲數和好壞（2026-12-13）；中間隔著辛苦那十年也要講
  await expect(zm.locator('.master-close')).toHaveText('老師叮嚀虛歲 44–53 歲這 10 年壓力多一點，虛歲 54 歲起轉順：現在先打底。');
  await expect(zm.locator('.master-close')).not.toContainText(/這 \d+ 年走順運/);
  await dv.locator('.palace', { hasText: '財帛' }).click();
  await expect(dv.locator('.palace-detail h3')).toContainText('財帛');
  await expect(dv.locator('.palace-detail')).toContainText('同陰同宮');
  await expect(dv.locator('.palace-detail')).toContainText('化忌在財帛');
  // 以前 map 把索引當宮名傳進去，畫面出現「化忌在0」
  await expect(dv.locator('.palace-detail')).not.toContainText(/在[0-9]/);
  await dv.locator('.palace', { hasText: '命宮' }).click();
  await expect(dv.locator('.palace-detail h3')).toContainText('命宮');
  await tool.selectOption('name');
  // 王小明：天格 5、人格 7、地格 11、外格 9、總格 15
  await expect(dv.locator('.grid-cell .gv')).toHaveText(['5', '7', '11', '9', '15']);
  await expect(dv.locator('.name-char .zy')).toHaveText(['ㄨㄤˊ', 'ㄒㄧㄠˇ', 'ㄇㄧㄥˊ']);
  // 老師先講這是哪一種名字、要不要改（V2 第 5 輪 5C；以前打開先看到輸入框，分數在第二屏）
  await expect(page.locator('#name-master .master-verdict')).toHaveText(/^94 分.*這個名字硬氣，說做就做，自己扛得起事。$/);
  await expect(page.locator('#name-master .sum-claim')).toHaveText(['好名字，不用改', '年輕時有底，中年以後越走越穩', '對身邊的人要求高']);
  await tool.selectOption('maya');
  await expect(dv.locator('.maya-cell')).toHaveCount(5);
  // 銀河印記的老師解盤：五個位置對「你」是什麼（誰幫你、你缺什麼、迷惘時往哪走）
  const sm = page.locator('#maya-self-master');
  await expect(sm.locator('.master-verdict')).toContainText('你是「超頻紅月」');
  // 重點逐點講：誰幫你、你缺什麼，原因（哪個位置的哪個印記）就寫在那一點底下
  await expect(sm.locator('ol.points > li', { hasText: '最好的幫手是擅長「忠誠與陪伴」的人' })).toContainText('支持位「超頻白狗」');
  await expect(sm.locator('ol.points > li', { hasText: '最大的功課是「推動改變」' })).toContainText('挑戰位「超頻藍風暴」');
  // 瑪雅密碼的老師解盤在摺疊裡（另一套算法，不和 KIN 混在一起看）；印記、神諭、卓爾金曆收在「看印記、神諭和瑪雅密碼」
  await openFold(page, 'maya');
  await dv.locator('details.maya-code > summary').click();
  const cm = page.locator('#maya-code-master');
  await expect(cm.locator('ol.points > li', { hasText: '外表和內心一致' })).toContainText('都是「承擔」');
  await expect(cm.locator('ol.points > li', { hasText: '卡關時換個方法：「回到初心想清楚」' })).toContainText('「包容、把事情收好尾」是你的老習慣');
  // 瑪雅曆（13 月亮曆）：1990-08-15＝KIN 109 超頻紅月；五大神諭照規則算（引導同色、支持相加 19、挑戰差 10、隱藏相加 261）
  await expect(dv.locator('.kin-no')).toHaveText('KIN 109');
  await expect(dv.locator('.kin-title')).toHaveText('超頻紅月');
  await expect(dv.getByRole('img', { name: '超頻紅月（KIN 109）的圖騰與調性' })).toBeVisible();
  await expect(dv.locator('.oracle-cell figcaption')).toHaveText(['引導超頻紅地球', '挑戰超頻藍風暴', '主印記超頻紅月', '支持超頻白狗', '隱藏推動太陽黃人']);
  await expect(dv.getByText('你在「紅蛇波符」的第 5 天')).toBeVisible(); // 波符從 KIN 105（紅蛇）開始
  await expect(dv.locator('svg.tzolkin .tz-cell')).toHaveCount(260);
  await expect(dv.locator('svg.tzolkin .tz-cell.ws')).toHaveCount(13);
  await expect(dv.locator('svg.tzolkin .tz-me')).toHaveCount(1);
  // 20 圖騰總覽：先打開自己的，點別的換說明
  await expect(dv.locator('.seal-btn')).toHaveCount(20);
  await expect(dv.locator('.seal-detail h3')).toHaveText('9. 紅月（Muluk）・你的圖騰');
  await dv.getByRole('button', { name: '14. 白巫師' }).click();
  await expect(dv.locator('.seal-detail h3')).toHaveText('14. 白巫師（Ix）');
  await expect(dv.getByRole('button', { name: '14. 白巫師' })).toHaveAttribute('aria-pressed', 'true');
  await tool.selectOption('numerology');
  // 生命靈數的老師解盤：主命數 6 在九宮格是空缺 → 從零練起（不再同時給「別把責任都扛在身上」這種相反的建議）
  const nm = dv.locator('section.master');
  await expect(nm.locator('.master-verdict')).toContainText('主命數 6「照顧者」，但它在生日數字裡空缺，課題要從零練起');
  await expect(nm.locator('details.remedy summary', { hasText: '主命數 6 的功課' })).toHaveCount(0);
  // 圓環只放主命數（整串放進去在 iPhone 會超出圓環），加總過程寫在旁邊
  await expect(dv.locator('.score-ring b')).toHaveText('6');
  await openFold(page, 'numerology');
  await expect(dv.getByText('主命數也叫生命道路數，把生日每個數字加起來：33／6')).toBeVisible();
  // 1990-08-15：只有事業線（1-5-9），空缺 2、3、4、6、7；另一派圈進天賦數 3、3 與生命數 6 會多出智慧線
  await expect(dv.locator('.nine-lines line')).toHaveCount(1);
  await expect(dv.getByRole('heading', { name: '空缺數：2、3、4、6、7' })).toBeVisible();
  await dv.locator('summary', { hasText: '另一派' }).click();
  await expect(dv.getByText(/多了智慧線/)).toBeVisible();
  await tool.selectOption('chenggu');
  // 稱骨：老師先講這副骨頭怎麼走、三十六歲現在走到哪一段（以前一打開是一首文言詩）；歌訣原文和骨重怎麼算收在摺疊裡
  const cg = page.locator('#chenggu-master');
  await expect(cg.locator('.master-verdict')).toHaveText(/^骨重 5 兩.*你忙著賺錢、忙著爭一口氣，忙出來的到老都看得到。$/);
  await expect(cg.locator('.sum-claim')).toHaveText(['三十歲以前走得平穩，沒有大風浪', '現在正是收成的時候', '五十歲以後最輕鬆']);
  await openFold(page, 'chenggu');
  await expect(dv.locator('blockquote.poem')).toBeVisible();
  await expect(dv.getByText(/現代看法/).first()).toBeVisible(); // 白話和骨重區間的說明都有「現代看法」
  // 1990/8/15 卯時：庚午年 9 錢＋六月 1 兩 6 錢＋廿五 1 兩 5 錢＋卯時 1 兩＝5 兩；歌訣「中年福祿也多遭」→ 中年起飛型
  await expect(dv.locator('.cg-weight')).toHaveText('5 兩');
  await expect(dv.locator('.cg-bar .cg-seg')).toHaveCount(4);
  await expect(dv.getByRole('heading', { name: '人生三段：中年起飛型' })).toBeVisible();
  await expect(dv.getByRole('img', { name: '歌訣說：早年平穩、中年順利、晚年順利' })).toBeVisible();
  await dv.getByRole('button', { name: '存到紀錄' }).click();
  await tab(page, 'me');
  await expect(page.locator('#view-me summary', { hasText: '查詢紀錄（1）' })).toBeVisible();
});

// 2026-12-18 第二十四輪寫 E2E 時發現：生日加總是 10、20、30、40（1930–2025 年約一成的生日）時，天賦數那一行拿 0 去查數字的意思，
// 整個生命靈數工具只剩「計算失敗：Cannot read properties of undefined (reading 'title')」（7e51dc5 加天賦數起就這樣）
test('生命靈數：生日加總 30（天賦數有 0）照常算得出來；天賦數只列 3，另一派圈進九宮格也不寫 0；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的舅公：1950/5/19（1+9+5+0+0+5+1+9 = 30 → 3）
  const JIU = { id: 'p-99999999999999ff', name: '舅公', gender: '男', relation: 'elder', createdAt: at, raw: raw(1950, 5, 19, '09:00') };
  await seed(page, [ME, JIU]);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(JIU.id);
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('numerology');
  await expect(dv.locator('section.master .master-verdict')).toContainText('主命數 3「表達者」');
  await expect(dv.locator('section.master')).toContainText('天賦是「表達者」的能力');
  await openFold(page, 'numerology');
  await expect(dv.getByText('主命數也叫生命道路數，把生日每個數字加起來：30／3')).toBeVisible();
  await expect(dv.getByText(/^天賦數 30（3 表達者）：/)).toBeVisible();
  await expect(dv.getByText(/有些老師會把天賦數 3 和生命數 3 也圈進九宮格/)).toHaveCount(1);
  await expect(dv).not.toContainText(/計算失敗|畫到一半出錯/);
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

// ── 人類圖（2026-12-28）
/** 打開命盤的人類圖。who：先切到誰 */
async function openHumanDesign(page, who = '') {
  await page.goto('/');
  await tab(page, 'destiny');
  if (who) await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(who);
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('humandesign');
  await expect(dv.locator('#hd-master .master-verdict')).toBeVisible();
  return dv;
}

test('人類圖（2026/12/28）：老師先講本事、怎麼做決定、怎麼走；點中心和通道，說明跟著換、圖上跟著亮；人體圖和 26 格照出生那一刻的盤；寫得出怎麼排的、準不準；存到紀錄；不連外', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  const dv = await openHumanDesign(page);
  // 王小明 1990/8/15 06:20 台北＝世界時前一天 22:20
  const chart = humanDesign(Date.UTC(1990, 7, 14, 22, 20));
  const card = dv.locator('#hd-master');
  await expect(card.locator('.master-verdict')).toHaveText('投射者 4/6 你看事情的角度和別人不一樣，說對了時機，大家才聽得懂；也很在意自己人有沒有被照顧到。');
  await expect(card.locator('.sum-claim')).toHaveText(['有人請你才出手，答應前先等心情平', '現在退一步看人看事，看準了再投入', '明知道不適合，還是捨不得放手']);
  await expect(card.locator('.master-close')).toContainText('別急著給意見：真正看得懂你的人，會主動來找你。');
  await expect(card.locator('#hd-near'), '這個時間差 15 分鐘結論不會變：不嚇人').toHaveCount(0);

  // 人體圖：啟動的閘門、哪一邊、九個中心，和算出來的盤一樣
  const fig = dv.locator('#hd-figure');
  const { gates, centers } = figureOf({ chart });
  expect(await fig.locator('.hd-wire').evaluateAll((els) => els.map((e) => [Number(e.dataset.gate), e.classList[1]]))).toEqual(gates.map((g) => [g.gate, g.side]));
  expect(await fig.locator('path.hd-center').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.dataset.center, e.classList[1]])))).toEqual(centers);
  await expect(fig.getByRole('img', { name: /^人體圖。有定義的中心：.+。接通的通道：19-49、23-43、24-61。啟動的閘門：.+。$/ })).toBeVisible();
  // 一打開先說做決定看哪裡（情緒），不留一塊空白
  const say = fig.locator('#hd-say');
  await expect(say.locator('h3')).toHaveText('情緒中心：有定義');
  // 每一個中心都點得到（按鈕疊在圖上，被擋住的話 click 會等到逾時）
  const hits = fig.locator('.hd-hit');
  await expect(hits).toHaveCount(9);
  const titles = [];
  for (let i = 0; i < 9; i += 1) {
    await hits.nth(i).click();
    await expect(hits.nth(i)).toHaveAttribute('aria-pressed', 'true');
    await expect(fig.locator('path.hd-center.on')).toHaveCount(1);
    titles.push(await say.locator('h3').textContent());
  }
  expect(titles).toEqual(await hits.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))));
  // 點通道：圖上那兩段線變粗，說明寫得出兩頭是哪兩顆星；中心的框同時收掉
  const chip = fig.getByRole('button', { name: '通道 19-49' });
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(say.locator('h3')).toHaveText('通道 19-49：根部接情緒');
  await expect(say).toContainText('19 號在設計北交點，49 號在人格地球。');
  expect(await fig.locator('.hd-wire.on').evaluateAll((els) => els.map((e) => e.dataset.gate))).toEqual(['19', '49']);
  await expect(fig.locator('path.hd-center.on')).toHaveCount(0);

  // 26 格、摘要、怎麼排的收在摺疊裡
  await expect(dv.locator('#hd-cells')).toBeHidden();
  await openFold(page, 'humandesign');
  const text = ({ gate, line, edge }) => `${gate}.${line}${edge ? '※' : ''}`;
  expect(await dv.locator('#hd-cells tbody tr').evaluateAll((trs) => trs.map((tr) => [tr.querySelector('th').textContent, ...[...tr.querySelectorAll('td b')].map((b) => b.textContent)])))
    .toEqual(HD_BODIES.map(({ key, name }) => [name, text(chart.design[key]), text(chart.personality[key])]));
  const sum = (k) => dv.locator('#hd-sum tr').filter({ has: page.getByRole('rowheader', { name: k, exact: true }) }).locator('td');
  await expect(sum('類型')).toHaveText('投射者');
  await expect(sum('內在權威')).toHaveText('情緒權威');
  await expect(sum('通道')).toHaveText('19-49、23-43、24-61');
  const trust = dv.locator('#hd-trust');
  await expect(trust).toContainText('1990/8/15 06:20（UTC+8），換成世界時是 1990/8/14 22:20');
  await expect(trust).toContainText('太陽往回走剛好 88 度的那一刻，不是往回數 88 天');
  await expect(trust).toContainText('說的是位置排得對，不是算命準不準');
  await expect(trust).toContainText('上午、下午有沒有填反');
  await expect(dv).not.toContainText(/undefined|null|NaN|計算失敗|畫到一半出錯/);

  await card.getByRole('button', { name: '存到紀錄' }).click();
  await tab(page, 'me');
  const log = page.locator('#view-me details').filter({ has: page.locator('summary', { hasText: '查詢紀錄（1）' }) });
  await log.locator('summary').first().click();
  await expect(log).toContainText('人類圖');
  await expect(log).toContainText('投射者 4/6：你看事情的角度和別人不一樣');
  expect(requests.filter((r) => r.method !== 'GET' || !(r.url.startsWith(baseURL) || /^(blob|data):/.test(r.url)))).toEqual([]);
});

test('人類圖沒填出生時間：只講一整天都一樣的；會變的寫幾點以前是哪一種；分不出人格設計、沒有 26 格；圖卡一樣照實寫', async ({ page }) => {
  const JIE = { ...ME, fullName: '', raw: { ...ME.raw, era: 'ad', year: 1988, month: 3, day: 3, knowTime: false, time: '' } };
  await seed(page, [JIE]);
  await watchShare(page);
  const dv = await openHumanDesign(page);
  const start = Date.UTC(1988, 2, 2, 16);
  const day = hdAcrossDay(start, start + 86_400_000);
  const card = dv.locator('#hd-master');
  await expect(card.locator('.master-verdict'), '類型這一天會換：前面不掛牌子').toHaveText('你什麼都想親身走一遭，見過的場面比別人多；也敢第一個跳下去試。');
  await expect(card.locator('.sum-claim')).toHaveText(['大事隔一晚再決定，當下的心情不算數', '人生角色是 1/4、2/4、2/5、3/5 其中一種', '怕被說沒主見，硬裝成很有把握']);
  const fig = dv.locator('#hd-figure');
  expect(await fig.locator('.hd-wire').evaluateAll((els) => els.map((e) => [Number(e.dataset.gate), e.classList[1]]))).toEqual([...day.gates].sort((a, b) => a - b).map((g) => [g, 'day']));
  await expect(fig.locator('.hd-legend')).toHaveText('一整天都啟動有定義沒有定義看幾點出生');
  // 看幾點出生才知道的中心：點了照實說
  await fig.getByRole('button', { name: '薦骨中心：要看幾點出生' }).click();
  await expect(fig.locator('#hd-say')).toContainText('這一天有的時刻接得通，有的接不通。');
  await expect(dv.locator('#hd-cells, #hd-sum, #hd-moves')).toHaveCount(0);
  await openFold(page, 'humandesign');
  const rows = await dv.locator('#hd-turns table[aria-label="人生角色"] tr').evaluateAll((trs) => trs.map((tr) => [tr.querySelector('th').textContent, tr.querySelector('td').textContent.slice(0, 3)]));
  expect(rows).toEqual([['00:00～00:24', '1/4'], ['00:24～19:51', '2/4'], ['19:51～22:50', '2/5'], ['22:50 以後', '3/5']]);
  await expect(dv.locator('#hd-turns table[aria-label="類型和內在權威"] td')).toHaveText(['顯示生產者、情緒權威', '顯示者、情緒權威']);
  await expect(dv.locator('#hd-trust')).not.toContainText(/※|上午、下午/);
  await expect(dv).not.toContainText(/undefined|null|NaN|計算失敗|畫到一半出錯/);
  await card.getByRole('button', { name: '存成圖卡' }).click();
  await expect(page.locator('.sheet img.sheet-img')).toHaveCount(1);
  const drawn = await page.evaluate(() => window.__drawn);
  expect(drawn).toEqual(expect.arrayContaining(['我的人類圖', '類型未定', '沒填出生時間']));
  expect(drawn.filter((t) => /^\d+\.\d$/.test(t))).toEqual([]);
  expect(drawn.filter((t) => /^\d+$/.test(t)).map(Number)).toEqual([...day.gates].sort((a, b) => a - b));
});

test('人類圖看別人：畫面、紀錄、圖卡都寫名字不寫「你」；圖卡畫出 26 格和人體圖，勾匿名就不附（那些位置反推得出生日和時辰）', async ({ page }) => {
  await seed(page, [ME, MOM]);
  await watchShare(page);
  const dv = await openHumanDesign(page, MOM.id);
  await openFold(page, 'humandesign');
  await dv.locator('#hd-master details.master-full > summary').click();
  const fig = dv.locator('#hd-figure');
  // 「」裡是要對別人說的話（說「過兩天回你」），那個「你」是聽話的人，不換
  const bare = (t) => t.replace(/「[^」]*」/g, '');
  const yours = async () => (await dv.locator('.destiny-out').evaluate((el) => [...el.innerText.split('\n'), ...[...el.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label'))])).filter((t) => bare(t).includes('你'));
  for (const loc of [...await fig.locator('.hd-hit').all(), ...await fig.locator('[data-channel]').all()]) {
    await loc.click();
    expect(await yours(), await fig.locator('#hd-say h3').textContent()).toEqual([]);
  }
  const card = dv.locator('#hd-master');
  await expect(card.locator('.master-verdict')).toContainText('媽媽做什麼都有自己的樣子');
  await card.getByRole('button', { name: '存成圖卡' }).click();
  const sheet = page.locator('.sheet');
  const img = sheet.locator('img.sheet-img');
  await expect(img).toHaveCount(1);
  expect(await img.evaluate((e) => [e.alt, e.naturalWidth, e.naturalHeight > 2500])).toEqual(['媽媽的人類圖', 1080, true]);
  const chart = humanDesign(Date.UTC(1962, 10, 20, 1));
  const cells = (side) => HD_BODIES.map(({ key }) => `${chart[side][key].gate}.${chart[side][key].line}`);
  const drawn = () => page.evaluate(() => window.__drawn);
  const full = await drawn();
  expect(full.filter((t) => /^\d+\.\d$/.test(t))).toEqual([...cells('design'), ...cells('personality')]);
  expect(full).toEqual(expect.arrayContaining(['媽媽的人類圖', '投射者', '人生角色 3/6']));
  expect(bare(full.join(''))).not.toContain('你');
  await page.evaluate(() => { window.__drawn.length = 0; });
  await sheet.getByRole('checkbox', { name: '匿名：不寫名字，也不附人體圖（看得出生日和時辰）' }).check();
  await expect(img).toHaveAttribute('alt', '人類圖');
  const anon = await drawn();
  expect(anon.filter((t) => /媽媽|陳美玲|\d+\.\d|^\d+$/.test(t))).toEqual([]);
  expect(anon).toEqual(expect.arrayContaining(['投射者', '人生角色 3/6']));
  await sheet.getByRole('button', { name: '分享／存到相簿' }).click();
  expect(await page.evaluate(() => window.__shared)).toEqual({ keys: ['files'], files: [['humandesign.png', 'image/png', true]] });
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await card.getByRole('button', { name: '存到紀錄' }).click();
  const saved = await page.evaluate(() => localStorage.getItem('star.v1.history'));
  expect(saved).toContain('投射者 3/6：媽媽做什麼都有自己的樣子');
  expect(saved).not.toContain('你');
});

test('人類圖：出生時間差幾分鐘結論就會換的，第一層就提醒；時辰是推測的看前後一小時；孩子照孩子的講法', async ({ page }) => {
  const KID = { ...ME, id: 'p-0000000000000d01', name: '小安', fullName: '', self: false, relation: 'child', gender: '女', raw: { ...ME.raw, era: 'ad', year: 2011, month: 9, day: 9, time: '08:00' } };
  const GUESS = { ...MOM, hourGuess: { slot: 'chen', by: ['quiz'], at: '2026-12-01' }, raw: { ...MOM.raw, knowTime: false, time: '' } };
  await seed(page, [ME, KID, GUESS]);
  const dv = await openHumanDesign(page, KID.id);
  const near = dv.locator('#hd-near');
  await expect(near).toHaveText('出生時間晚 13 分鐘，怎麼做決定就從「等心情平了再決定」變成「換個地方、找人講一遍」。對一下出生證明上寫的時間。');
  await expect(near).toBeVisible();
  await expect(dv.locator('#hd-master .sum-do').first()).toHaveText('怎麼做有人找小安一起玩，先說「我想一下」，隔天還想去再去。');
  await openFold(page, 'humandesign');
  await expect(dv.locator('#hd-moves h3')).toHaveText('出生時間前後 15 分鐘，會變的是');
  await expect(dv.locator('#hd-moves li', { hasText: '晚 13 分鐘，內在權威會變' })).toHaveCount(1);
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(GUESS.id);
  await expect(near).toHaveText('時辰是推測的，差一點就會變：晚 16 分鐘，人生角色就從 3/5 變成 3/6。');
  await expect(dv.locator('#hd-moves h3')).toHaveText('出生時間前後 60 分鐘，會變的是');
});

test('擇日排除歲破月破、農民曆吉神與胎神、八字記號、流年天剋地沖、本月飛星（固定 2026-11-24）', async ({ page }) => {
  // 流年、月份飛星跟日期有關：把時鐘固定住，明年跑也是同一組答案
  await page.clock.setFixedTime(new Date('2026-11-24T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  const fv = page.locator('#view-today');
  const choose = fv.locator('#choose-day');
  // 擇日、近期提醒、農民曆收在「挑日子」
  await openFold(page, 'pick');
  await choose.getByRole('combobox', { name: '想做的事' }).selectOption('move');
  await expect(choose.getByText(/30 天裡有 \d+ 天是歲破、月破或四離四絕日/)).toBeVisible();
  await fv.locator('summary', { hasText: '吉神凶煞、胎神' }).click();
  for (const label of ['吉神宜趨：', '凶煞宜忌：', '胎神占方：', '二十八宿：', '今年農民曆：']) {
    await expect(fv.locator('li', { hasText: label }).first()).toBeVisible();
  }
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('bazi');
  await openFold(page, 'bazi');
  await expect(dv.locator('table.pillars th', { hasText: '十二長生' })).toBeVisible();
  await expect(dv.getByRole('heading', { name: /^喜用神：/ })).toBeVisible();
  // 壬子日柱的旬空是寅卯，時柱癸卯落空
  await expect(dv.getByText(/空亡（日柱旬空）：寅卯，落在時柱/)).toBeVisible();
  await tool.selectOption('liunian');
  await openFold(page, 'liunian');
  await expect(dv.locator('.ln-head').first()).toContainText('2026（36 歲）丙午');
  await expect(dv.locator('.ln-head').first().locator('.badge.danger', { hasText: '天剋地沖' })).toBeVisible();
  await tool.selectOption('fengshui');
  await openFold(page, 'fengshui');
  await expect(dv.locator('.luoshu .ls-month')).toHaveCount(9);
  await expect(dv.getByText(/小字是這個月（11\/7–12\/6）的星/)).toBeVisible();
  // 羅盤標出八宅吉凶（坎卦：生氣東南、絕命西南），九宮格疊上飛星路線
  await expect(dv.locator('svg.luopan')).toHaveAttribute('aria-label', /吉方 生氣東南.*凶方.*絕命西南/);
  await expect(dv.locator('.luoshu-wrap .fly-path polyline')).toHaveCount(1);
  // 格局改不了的化解：勾了之後出現三段做法，重新整理還記得
  const fix = dv.locator('#fs-fix');
  await fix.locator('#fs-fix-pick > summary').click(); // 勾選的清單收在摺疊裡
  await fix.getByRole('combobox', { name: '哪個地方有狀況' }).selectOption('bedroom');
  await fix.locator('label.check', { hasText: '床的上方有橫樑' }).click();
  await expect(fix.locator('details.fix', { hasText: '床的上方有橫樑' }).locator('.fix-tag')).toHaveText(['能改就改', '改不了：擋', '擋不了：化']);
  await dv.locator('#fs-seat-more > summary').click();
  await expect(dv.locator('#fs-seat .fix-alt', { hasText: '改不了：' }).first()).toBeVisible(); // 辦公座位每條都有替代做法
  await page.reload();
  await tab(page, 'destiny');
  await expect(page.locator('#fs-fix details.fix', { hasText: '床的上方有橫樑' })).toBeVisible();
  // 勾過的人打開就看得到勾了什麼（沒勾過的人收著）
  await expect(page.locator('#fs-fix-pick')).toHaveAttribute('open', '');
  // 八字：神煞、五行生剋圖；流年：干支各自對照喜用
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('bazi');
  await expect(page.locator('#view-destiny #bazi-shensha .card-head .sub')).toHaveText('你的盤上有：天乙貴人、羊刃、飛刃、桃花、驛馬、災煞');
  await expect(page.locator('#view-destiny svg.wx-wheel')).toHaveAttribute('aria-label', /日主水.*喜用火、木/);
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('liunian');
  await openFold(page, 'liunian'); // 重載過：摺疊又收起來了
  await expect(page.locator('#view-destiny .ln-head').first().locator('.badge', { hasText: '干喜・支喜' })).toBeVisible();
  // 近期提醒：滿月寫出落在哪一座
  await tab(page, 'today');
  await openFold(page, 'pick');
  await expect(page.locator('#reminders')).toContainText('雙子座滿月');
});

test('八字補強：調候（《窮通寶鑑》）和扶抑法的喜用並列（原文、盤上有沒有、兩種取法一不一致）；文昌寫出用哪一種查；開運佈置附一句調候對照', async ({ page }) => {
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('bazi');
  // 喜用神、調候、神煞是推算過程，收在「看推算過程」裡
  await openFold(page, 'bazi');
  // 我（庚午 甲申 壬子 癸卯）：七月壬水先戊後丁，都藏在地支；戊土在扶抑法不算喜也不算忌
  await expect(dv.getByRole('heading', { name: '調候用神：戊土、丁火（《窮通寶鑑》）' })).toBeVisible();
  await expect(dv.getByText('七月（申月）生的壬水：先用戊土，其次丁火。')).toBeVisible();
  await expect(dv.getByText(/^原文：「.+」$/)).toBeVisible();
  await expect(dv.locator('ul.reasons li.tone-info', { hasText: '戊土：藏在月柱的地支裡，有，但力量小一些。' })).toBeVisible();
  await expect(dv.getByText(/調候先用的戊土，扶抑法不算喜也不算忌/)).toBeVisible();
  const how = dv.locator('details.more', { hasText: '調候和扶抑差在哪' });
  await how.locator('summary').click();
  await expect(how).toContainText('月份照節氣算');
  // 媽媽（壬寅 辛亥 壬戌 乙巳）：年干、日干都是壬，文昌都查到寅（年柱），合成一筆並寫明；十月壬水先用戊土，和扶抑法一致
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(MOM.id);
  await expect(dv.locator('ul.reasons li', { hasText: '文昌（以日干、年干查在年柱）：' })).toBeVisible();
  await expect(dv.getByRole('heading', { name: '調候用神：戊土、庚金（《窮通寶鑑》）' })).toBeVisible();
  await expect(dv.getByText(/調候先用的戊土，也是扶抑法取的喜用神：兩種方法看法一致/)).toBeVisible();
  // 開運佈置照扶抑法，只附一句調候對照
  await tool.selectOption('fengshui');
  // 喜用五行怎麼算出來的收在佈置重點卡的小摺疊裡（結論的擺設照樣攤開）
  await dv.locator('details.more > summary', { hasText: /^「.」怎麼算出來的$/ }).click();
  await expect(dv.getByText(/調候法（看出生季節的寒暖，《窮通寶鑑》）先用戊土，和這裡的喜用一致。/)).toBeVisible();
});

test('喜用神三種取法並列、寫出把握高低；記過去的年份就能核對，改選以後老師卡、開運佈置、運勢一起換，重新打開還在；也能改回來', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+08:00'));
  // 虛構的阿嬤：扶抑法要金、少碰火；調候法要火、少碰金——兩種正好相反
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: '2026-11-24T00:00:00.000Z', raw: { calendar: 'solar', era: 'ad', year: 1945, month: 2, day: 2, leap: false, knowTime: true, time: '07:00', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null } };
  const saved = () => page.evaluate((id) => JSON.parse(localStorage.getItem('star.v1.people')).find((p) => p.id === id), GRAN.id);
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: '2026-11-24T00:00:00.000Z', raw: { calendar: 'solar', era: 'ad', year: 2020, month: 5, day: 5, leap: false, knowTime: true, time: '10:00', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null } };
  await seed(page, [ME, GRAN, BAO], { activeId: GRAN.id });
  await page.goto('/');
  // 今年（丙午，天干地支都是火）：照扶抑法要守
  await span(page, '今年');
  await expect(cells(page).first()).toHaveAttribute('data-level', /守/);
  const before = await cells(page).evaluateAll((l) => l.map((b) => b.dataset.level));
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('bazi');
  const verdict = dv.locator('section.card.master').first().locator('.master-verdict');
  await expect(verdict).toContainText('最需要「金」（取法不同，把握低）');
  await openFold(page, 'bazi');
  const card = dv.locator('#bazi-yongshen');
  await expect(card.getByRole('heading', { name: '換個取法，答案一樣嗎？' })).toBeVisible();
  await expect(card).toContainText('三種取法不同，把握低：先照扶抑法。');
  await expect(card.locator('#ys-methods > li')).toHaveText([
    '扶抑法（現在用的）：要「金」，其次「水」；少碰土、火。看日主強弱：太弱就補，太強就洩。',
    '調候法（看法相反）：要「火」，其次「木」；少碰水、金。看出生季節：冬天生的要暖，夏天生的要潤。',
    '格局法（也要「金」）：要「金」，其次「水」；少碰木、火。看出生月份：月份定下的主軸要什麼幫忙、怕什麼干擾。',
  ]);
  // 記年份：按「順、普通、不順」就記，記過的那一年不再列在選單裡；記一年整頁重畫，這一段還開著
  const past = card.locator('#ys-past');
  await past.locator(':scope > summary').click();
  await expect(past).toContainText('只存在這支手機');
  const year = past.getByRole('combobox', { name: '哪一年' });
  await expect(year.locator('option').first()).toHaveText('2025（80 歲）');
  await expect(year.locator('option').last()).toHaveText('1951（6 歲）');
  const note = async (y, label, n) => {
    await year.selectOption(String(y));
    await past.getByRole('group', { name: '那一年過得怎麼樣' }).getByRole('button', { name: label, exact: true }).click();
    await expect(past.locator(':scope > summary')).toHaveText(`用過去的年份核對（記了 ${n} 年）`);
    await expect(past).toHaveAttribute('open', '');
  };
  await note(1986, '順', 1);
  await expect(page.locator('#toast')).toContainText('記好了：1986 年「順」（只存在這支手機）');
  await expect(past.locator('.event-list li')).toHaveText(['1986（41 歲）　順刪除']);
  await expect(year.locator('option[value="1986"]')).toHaveCount(0);
  await expect(past.getByText('再記 4 年就能比。')).toBeVisible();
  await note(1980, '不順', 2);
  await note(1996, '順', 3);
  await note(1992, '普通', 4);
  await note(2000, '不順', 5);
  // 滿 5 年、順和不順都有：三種各對上幾年，附打亂順序的對照
  await expect(past.locator('ul.reasons > li')).toHaveText([/^扶抑法：5 年裡對上 \d 年、相反 \d 年$/, /^調候法：5 年裡對上 \d 年、相反 \d 年$/, /^格局法：5 年裡對上 \d 年、相反 \d 年$/]);
  await expect(past).toContainText(/打亂順序再對 1,000 次，只?有 \d+% 也對得這麼好/);
  await past.getByRole('button', { name: '刪除 1992 年' }).click();
  await expect(past.locator('.event-list li')).toHaveCount(4);
  await expect(past.getByText('再記 1 年就能比。')).toBeVisible();
  // 改選調候法：老師卡、喜用神、流年的好壞都換；存的只有這個人
  await past.getByRole('combobox', { name: /喜用神照哪一種/ }).selectOption('tiaohou');
  await expect(page.locator('#toast')).toContainText('改照調候法');
  await expect(verdict).toContainText('最需要「火」（照改選的取法）');
  await expect(card).toContainText('這張盤改照調候法取：出生的季節最先要「火」，其次「木」。');
  await expect(card.locator('#ys-methods > li').nth(1)).toContainText('調候法（現在用的）');
  expect((await saved()).ys).toEqual({ method: 'tiaohou', primary: '火', secondary: '木', avoid: ['水', '金'], key: '甲申丁丑壬寅甲辰' });
  await tool.selectOption('fengshui');
  await expect(dv.locator('section.card.feature .card-head .sub')).toHaveText(/^五行補「火」/);
  await expect(dv.locator('#fs-head > li').first()).toHaveText('擺什麼紫水晶、紅邊竹蕉，或紅色、紫色、橘色的東西。');
  await tab(page, 'today');
  await span(page, '今年');
  await expect(cells(page).first()).toHaveAttribute('data-level', /順/);
  expect(await cells(page).evaluateAll((l) => l.map((b) => b.dataset.level))).not.toEqual(before);
  // 重新打開還在；別人不受影響
  await page.reload();
  await tab(page, 'destiny');
  await tool.selectOption('bazi');
  await expect(verdict).toContainText('最需要「火」（照改選的取法）');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await who.selectOption(ME.id);
  await expect(verdict).toContainText('最需要「火」（三種取法一致）');
  await who.selectOption(GRAN.id);
  // 改回扶抑法：存的那一份拿掉
  await openFold(page, 'bazi');
  if (!(await past.evaluate((d) => d.open))) await past.locator(':scope > summary').click();
  await past.getByRole('combobox', { name: /喜用神照哪一種/ }).selectOption('fuyi');
  await expect(verdict).toContainText('最需要「金」（取法不同，把握低）');
  expect(await saved()).toMatchObject({ pastYears: [{ y: 1980, v: -1 }, { y: 1986, v: 1 }, { y: 1996, v: 1 }, { y: 2000, v: -1 }] });
  expect('ys' in (await saved())).toBe(false);
  // 6 歲的孩子還沒有年份可以記：講清楚還差幾年，不是空一塊
  await who.selectOption(BAO.id);
  await openFold(page, 'bazi');
  if (!(await past.evaluate((d) => d.open))) await past.locator(':scope > summary').click();
  await expect(past).toContainText('記 5 年以上才能比，年份從 6 歲那年起算（更小的年紀記不得，也多半是爸媽在決定）：再過 5 年就夠。');
  await expect(past.getByRole('combobox', { name: '哪一年' })).toHaveCount(0);
});

test('家人關係：老師先講誰最幫得上你、跟誰要磨合，點開看每位家人；關係圖、其他家人之間、今年和明年要注意、房間方位收在摺疊裡', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-24T10:00:00+08:00'));
  const raw = (y, m, d, time) => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: !!time, time: time || '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const at = '2026-11-24T00:00:00.000Z';
  await seed(page, [
    ME,
    { id: 'p-1111111111111111', name: '爸爸', gender: '男', relation: 'parent', createdAt: at, raw: raw(1960, 3, 10, '09:00') },
    { id: 'p-2222222222222222', name: '媽媽', gender: '女', relation: 'parent', createdAt: at, raw: raw(1962, 11, 20) },
    { id: 'p-3333333333333333', name: '老婆', gender: '女', relation: 'spouse', createdAt: at, raw: raw(1991, 12, 1, '22:10') },
    { id: 'p-4444444444444444', name: '妹妹', gender: '女', relation: 'sibling', createdAt: at, raw: raw(1993, 5, 5) },
  ]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('family');
  // 以前打開先是一張關係圖和「每個人天生的五行：…」，誰要多留意排在第四張
  const master = page.locator('#family-master');
  await expect(master.locator('.master-verdict')).toHaveText('一家人只有一對會卡住；那一對鬆開，大家都輕鬆。');
  await expect(master.locator('.sum-claim')).toHaveText(['最幫得上你的是老婆', '和媽媽最要磨合', '明年要多留意老婆（36 歲）、爸爸（67 歲）']);
  await expect(dv.locator('#fold-family')).not.toHaveAttribute('open', '');
  await expect(dv.locator('svg.fam-map .fam-edge')).toHaveCount(4);
  await expect(dv.locator('svg.fam-map')).toHaveAttribute('aria-label', /爸爸：爸爸是你的助力/);
  const pairs = dv.locator('section.card', { hasText: '你和每位家人' }).locator('details.fam-pair');
  await expect(pairs).toHaveCount(4);
  await pairs.filter({ hasText: '老婆（配偶、伴侶）' }).locator('summary').click();
  await expect(pairs.filter({ hasText: '老婆' })).toContainText('從你的命盤看另一半');
  await expect(pairs.filter({ hasText: '老婆' })).toContainText('流年午沖到日支（夫妻宮）');
  await openFold(page, 'family');
  await expect(dv.locator('svg.fam-map')).toBeVisible();
  await expect(dv.getByRole('heading', { name: '其他家人之間' })).toBeVisible();
  await expect(dv.getByText(/^爸爸 ↔ 媽媽$/)).toBeVisible();
  // 十一月底離立春不到三個月：老師講明年誰要多留意，推算過程兩年都列
  await expect(dv.getByRole('heading', { name: '2026 年家裡要注意' })).toBeVisible();
  await expect(dv.getByRole('heading', { name: '2027 年家裡要注意' })).toBeVisible();
  await expect(dv.getByRole('heading', { name: '房間怎麼分（八宅）' })).toBeVisible();
  // 「我的」編輯家人時看得到「和我的關係」
  await tab(page, 'me');
  await page.locator('#view-me ul.people li', { hasText: '媽媽' }).getByRole('button', { name: '編輯' }).click();
  await expect(page.getByRole('combobox', { name: '和我的關係' })).toHaveValue('parent');
});

test('我需要的人（12/15）：貴人專題點過來；老師總評、五種人名單（適量就好的不列名字、名字旁邊是優點、點名字開卡片）、人生階段、弱點要誰補、卡關找誰；看媽媽時換說法、最上面寫你是她的哪一種人、沒填時間有註明；只在手機上算', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-15T00:00:00.000Z';
  const raw = (y, m, d) => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: false, time: '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的朋友（都沒填出生時間，照出生那天比對）：阿傑丁火（對王小明的壬水是財）、小美和小陳甲木（食傷）、阿姨庚金（印，屬羊是貴人生肖）；
  // 媽媽壬水是比劫。王小明身強喜火：財最需要、食傷也需要、印和比劫適量就好。小陳沒填性別（排不出大運）
  await seed(page, [ME, MOM,
    { id: 'p-5555555555555555', name: '阿傑', gender: '男', createdAt: at, raw: raw(1988, 3, 3) },
    { id: 'p-6666666666666666', name: '小美', gender: '女', createdAt: at, raw: raw(1992, 7, 7) },
    { id: 'p-7777777777777777', name: '阿姨', gender: '女', createdAt: at, raw: raw(1979, 6, 2) },
    { id: 'p-8888888888888888', name: '小陳', gender: '', createdAt: at, raw: raw(1995, 10, 10) },
  ]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 人生專題「貴人」的搭配看，點了就到這一頁
  await tool.selectOption('topics');
  await dv.getByRole('combobox', { name: '選擇專題' }).selectOption('helpers');
  await dv.locator('section.master').getByRole('button', { name: '我需要的人' }).click();
  await expect(tool).toHaveValue('people');
  const master = dv.locator('#people-master');
  await expect(master.getByRole('heading', { name: '我需要哪些人' })).toBeVisible();
  await expect(master.locator('.master-verdict')).toHaveText('資源貴人 你最需要帶資源、帶案子的人，其次是晚輩和學生；長輩、老師和一起打拚的朋友適量就好。屬兔、蛇、牛、羊的人特別幫得上你。');
  await expect(master.locator('#people-share')).toHaveCount(0);
  // 去模板化（12/15 使用者：每個人講的都差不多）：三行結論講他自己的盲點和年份；自己的頁面沒有「你是他的哪一種人」那一行
  await expect(master.locator('.master-sum .sum-claim').first()).toHaveText('你本事好，卻不太會變成錢：有人帶案子、算價錢，你的付出才換得到錢');
  await expect(master.locator('.master-sum .sum-do').first()).toHaveText('怎麼做到 2027（37 歲）為止，正是遇到這種人的時候；客戶要顧，介紹人更要顧：逢年過節記得問候。');
  // 適量就好那一點接上太多的盲點：講接得上「錢要分清楚」的那一面（以前「你什麼都想自己來：朋友照交…」前後兜不起來）
  await expect(master.locator('.master-sum .sum-claim').nth(2)).toHaveText('你講義氣、出手大方：朋友照交，錢要分清楚');
  await expect(master.locator('.need-you')).toHaveCount(0);
  // 卡片順序：人生階段、剛認識的人收在五種人卡底下的摺疊（2026-12-23 收短，以前各自一張卡）
  expect(await dv.locator('[id^="people-"]').evaluateAll((els) => els.map((e) => e.id).filter((id) => /^people-(master|roles|stages|weak|stuck|quick|process)$/.test(id))))
    .toEqual(['people-master', 'people-roles', 'people-stages', 'people-quick', 'people-weak', 'people-stuck', 'people-process']);
  // 五種人照對你多重要排；名單比對完填進去：適量就好的兩類不列名字（媽媽、阿姨不會被說成「不必找的人」）
  const roles = dv.locator('#people-roles');
  await expect(roles.locator('.need-role h3')).toHaveText(['帶資源和機會給你的人', '你帶的人、聽你說話的人', '給你目標、管得住你的人', '照顧你、指點你的人', '跟你並肩打拚的人']);
  await expect(roles.locator('.need-role-head .badge')).toHaveText(['最需要', '也需要', '平常']);
  await expect(roles.locator('.need-role.lv-enough .badge')).toHaveText(['適量就好']);
  // 幫得上：每一類具體做什麼（以前只列「工作、錢」，五類有四類都寫工作）；收在最下面「看五種人怎麼分、幫得上什麼」，打開才看得到
  const helps = dv.locator('#people-helps');
  await expect(helps.locator('.need-helps').first()).toBeHidden();
  await expect(helps.locator('.need-helps')).toHaveText([
    '幫得上：工作（牽線、介紹客戶）；錢（介紹生意、指點門路）',
    '幫得上：工作（把事做出來、做出口碑）；錢（靠手藝和口碑帶來客人）；感情家庭（聽心事、陪散心）',
    '幫得上：工作（給方向、拉一把）；身體（盯作息、提醒回診）；想學東西（訂進度、盯到做完）',
    '幫得上：感情家庭（出主意、當靠山）；身體（噓寒問暖、提醒休息）；想學東西（教本事、帶入門）',
    '幫得上：工作（分工合作、互相支援）；錢（合力分擔、幫忙想辦法）；感情家庭（陪著商量、互相打氣）']);
  // 自己的頁面：名字是按鈕；旁邊是這個人兩家以上同斷的第一項優點（和每個人的卡片同一套，第二輪算完補上）
  await expect(roles.locator('.need-role.lv-need button.need-chip .need-name')).toHaveText(['阿傑']);
  await expect(roles.locator('.need-role.lv-also button.need-chip .need-name')).toHaveText(['小美', '小陳']);
  await expect(roles.locator('.need-role.lv-need .need-good')).toHaveText(['細膩敏感、直覺強']);
  await expect(roles.locator('.need-role.lv-also .need-good')).toHaveText(['有主見、能帶頭', '有主見、能帶頭']);
  // 平常那一類不用特地找：外面只寫名單上有沒有，怎麼找收在摺疊裡
  await expect(roles.locator('.need-role.lv-normal .need-names')).toHaveText('名單上還沒有。');
  await expect(helps).toContainText('怎麼找：進制度清楚的單位，主動跟主管要目標、爭取扛責任的位置。');
  await expect(roles.locator('.need-role.lv-enough .need-chips')).toHaveCount(0);
  // 適量就好的兩類合成一段，只寫一次（以前各寫一次）
  await expect(roles.locator('.need-role.lv-enough')).toHaveText([/適量就好 不必刻意多找，名單上的人照常相處。$/]);
  await expect(roles).not.toContainText('媽媽');
  await expect(roles.locator('.need-foot')).toContainText('貴人生肖（兔、蛇、牛、羊）：名單上是阿姨。');
  // 名單上四個朋友沒填時間：註明放在名字第一次出現的這張卡（優點也在這裡第一次看到）
  await expect(roles.locator('.need-foot')).toContainText('有 4 人沒填出生時間：準不準，打開他的卡片看。');
  // 點名字：在那一類底下直接打開那個人的卡片（和「我的」同一張），一次只開一張；再點一次收起、焦點回到名字
  const aj = roles.getByRole('button', { name: '阿傑' });
  await expect(aj).toHaveAttribute('aria-expanded', 'false');
  await aj.click();
  await expect(aj).toHaveAttribute('aria-expanded', 'true');
  const ajCard = roles.getByRole('region', { name: '阿傑的卡片' });
  await expect(ajCard.getByRole('heading', { name: '阿傑是「帶資源和機會給你的人」' })).toBeVisible();
  await expect(roles.locator('.need-role.lv-need .pcard')).toHaveCount(1);
  // 「幫得上」就在那一類的標題下面：卡片裡不再列一次
  await expect(ajCard.getByText('多聯絡、多交流：機會和資源常從這種人手上來。')).toBeVisible();
  await expect(ajCard.locator('.need-helps')).toHaveCount(0);
  await expect(ajCard).not.toContainText('「幫得上」和');
  expect(await aj.evaluate((b) => [b.offsetWidth >= 44, b.offsetHeight >= 44]), '名字按鈕至少 44×44').toEqual([true, true]);
  await roles.getByRole('button', { name: '小美' }).click();
  await expect(roles.locator('.pcard')).toHaveCount(1);
  await expect(aj).toHaveAttribute('aria-expanded', 'false');
  await expect(roles.locator('.need-role.lv-also').getByRole('region', { name: '小美的卡片' }).getByRole('heading', { name: '小美是「你帶的人、聽你說話的人」' })).toBeVisible();
  await roles.getByRole('button', { name: '小美' }).click();
  await expect(roles.locator('.pcard')).toHaveCount(0);
  await expect(roles.getByRole('button', { name: '小美' })).toBeFocused();
  // 卡片裡的「收起卡片」也一樣回到名字
  await aj.click();
  await ajCard.getByRole('button', { name: '收起卡片' }).click();
  await expect(roles.locator('.pcard')).toHaveCount(0);
  await expect(aj).toBeFocused();
  // 人生階段：這十年、下一次換類的時候，附年份和虛歲；戊子、己丑都是官殺，合成一段二十年（不會同一句講兩遍）
  const stages = dv.locator('#people-stages .need-stage');
  await expect(stages.first()).toBeHidden();
  await dv.locator('#people-stages > summary').click();
  await expect(stages.first()).toBeVisible();
  await expect(stages.locator('b')).toHaveText(['這十年', '下個二十年']);
  await expect(stages.first()).toContainText('2018–2027（虛歲 29–38 歲）');
  await expect(stages.first()).toContainText('帶資源、帶案子的人緣分多，正是你最需要的人');
  await expect(stages.nth(1)).toContainText('2028–2047（虛歲 39–58 歲）');
  // 弱點要誰補（#285）：比劫太多（什麼都想自己來）→ 找會督促你的人，小美、小陳兩家以上同斷的優點有「有主見、能帶頭」；
  // 財太少（本事不太會變成錢）→ 沒人個性對得上，八字上是帶資源給你的人：阿傑。大運：官殺在下一段、財就是這十年
  const weak = dv.locator('#people-weak');
  await expect(weak.locator('.need-weak h3')).toHaveText(['什麼都想自己來，別人的話聽不進去', '本事好，卻不太會變成錢']);
  await expect(weak.locator('.need-weak').first()).toContainText('要找：有紀律、會督促你、敢對你說不的人。');
  await expect(weak.locator('.need-names')).toHaveText(['個性補得到：小美、小陳（都是有主見、能帶頭）。', '八字上是「帶資源和機會給你的人」：阿傑。']);
  // 盲點的白話、走到哪步大運收在摺疊裡
  const why = weak.locator('#people-weak-why');
  await expect(why.locator('summary')).toHaveText('盲點怎麼來、哪幾年自己補得到');
  await expect(why.locator('.need-stage').first()).toBeHidden();
  await why.locator('summary').click();
  await expect(why.locator('.need-stage').first()).toBeVisible();
  await expect(why.locator('.need-stage').first()).toContainText('下一段大運 2028–2047（虛歲 39–58 歲）走到這一類');
  await expect(why.locator('.need-stage').nth(1)).toContainText('這段大運 2018–2027（虛歲 29–38 歲）正好走到這一類');
  // 你有出生時間：盲點不用註明；名單上沒填時間的註明在五種人那張卡（上面驗過），這裡不重複
  await expect(weak.locator('.hint')).toHaveCount(0);
  await expect(weak.locator('.need-foot')).toHaveCount(0);
  await expect(weak).toContainText('盲點的白話、要找哪種個性是 App 整理的生活經驗對照');
  // 卡關時先找誰：換一件事就換答案，名單上有就寫名字，沒有就說去哪找；選的事情記住
  const stuck = dv.locator('#people-stuck');
  const what = stuck.getByRole('combobox', { name: '卡在哪一件事' });
  const answer = stuck.locator('.need-answer');
  await expect(what).toHaveValue('work');
  await expect(answer.locator('p').first()).toHaveText('帶資源和機會給你的人：牽線、介紹客戶。');
  await expect(answer).toContainText('名單上是：阿傑');
  await what.selectOption('health');
  await expect(answer.locator('p').first()).toHaveText('給你目標、管得住你的人：盯作息、提醒回診。');
  await expect(answer).toContainText('名單上還沒有。');
  // 推算過程收起來；術語放裡面
  await expect(dv.locator('#people-process')).toBeHidden();
  await openFold(page, 'people');
  await expect(helps.locator('.need-helps').first()).toBeVisible();
  await expect(dv.locator('#people-process .need-table tbody tr')).toHaveCount(5);
  await expect(dv.locator('#people-process')).toContainText('弱點怎麼挑：十神最多是比劫（2），又是忌神');
  // 看媽媽（六十歲以上）：標題換人，講法不提案子、主管；卡關的選擇沿用
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(MOM.id);
  await expect(master.getByRole('heading', { name: '媽媽需要哪些人' })).toBeVisible();
  await expect(master.locator('.master-verdict')).toHaveText('督促貴人 媽媽最需要督促、管得住的人，其次是帶資源、帶機會的人；照顧、指點的人和老朋友、同輩適量就好。屬兔、蛇的人特別幫得上她。');
  // 最上面一行對你說：你（王小明，壬水）是媽媽的哪一種人；叮嚀照這個結果換（你是適量就好的那一類，就請你介紹她最需要的人）。
  // 五種人的名字照她的年紀（以前用上班族那一套：「跟她並肩打拚的人」）
  await expect(master.locator('.need-you')).toHaveText('你是她的「陪她作伴的人」：照平常相處就好。');
  await expect(master.locator('.master-close')).toHaveText('老師叮嚀她最需要的那種人，遇到了就介紹給她認識。');
  await expect(roles.locator('.need-role h3')).toHaveText(['督促她、管得住她的人', '帶資源和機會給她的人', '聽她說話、跟她學的人', '照顧她、扶持她的人', '陪她作伴的人']);
  await expect(master.locator('.master-sum .sum-do').nth(1)).toHaveText('怎麼做有好機會、好消息時，先想到她。');
  // 名字只在斷語出現一次，其餘用她（以前每一句都是「媽媽」）
  const shownMom = (await master.locator('.need-you, .master-verdict, .master-sum, .master-close').allInnerTexts()).join('｜');
  expect(shownMom.split('媽媽').length - 1, shownMom).toBe(1);
  // 看別人的頁面：名字不是按鈕（卡片一律是「我」看對方，講的不是媽媽和他的關係）；幫得上用六十歲以上的講法
  await expect(roles.locator('button.need-chip')).toHaveCount(0);
  await expect(helps.locator('.need-helps').nth(1)).toHaveText('幫得上：辦事、手續（介紹熟人、問到對的窗口）；錢（指點門路、通報好消息）');
  await expect(what).toHaveValue('health');
  await expect(answer.locator('p').first()).toHaveText('督促她、管得住她的人：盯作息、提醒回診。');
  // 媽媽沒有明顯的盲點：照實說，不硬湊；她六十歲以上，講平常多走動（12/17 以前是大人的「來往就好」）；說明「個性補得到」的那行跟著不放
  await expect(weak).toContainText('媽媽的命盤沒有特別多、也沒有特別缺的一類，沒有明顯的盲點：照上面五種人的建議，平常多和這些人走動就好。');
  await expect(weak).not.toContainText('個性補得到');
  for (const part of [master.locator('.need-you'), master.locator('.master-verdict'), master.locator('.master-sum'), master.locator('.master-close'), dv.locator('#people-roles'), dv.locator('#people-stages'), weak, answer]) {
    await expect(part).not.toContainText(/案子|主管|客戶|並肩打拚|她帶的人/);
  }
  // 看沒填出生時間的阿姨：看得到的一行註明十二個時辰的比較；甲戌、乙亥都是財，這二十年合成一段
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption('p-7777777777777777');
  await expect(master.getByRole('heading', { name: '阿姨需要哪些人' })).toBeVisible();
  await expect(master.locator('#people-share')).toHaveText(/^沒填出生時間：十二個時辰逐一排過，/);
  await expect(stages.locator('b')).toHaveText(['這二十年', '再來的二十年']);
  await expect(stages.first()).toContainText('2020–2039（虛歲 42–61 歲）');
  // 阿姨的兩個盲點（印太多、財太少）都要找財那一類：「要找」、名單只寫一次；每個盲點各註明幾成的出生時間也有
  await expect(weak.locator('.need-weak h3')).toHaveText(['想得多、做得少，常卡在準備', '本事好，卻不太會變成錢']);
  await expect(weak.locator('.need-weak').nth(1)).toContainText('要找：一樣是務實、算得清楚、講結果的人：找對一個人，兩個盲點一起補。');
  await expect(weak.locator('.need-names')).toHaveText(['八字上是「帶資源和機會給她的人」：小美、小陳。']);
  await expect(weak.locator('.need-weak .hint')).toHaveText(['沒填出生時間：六成多的時辰也有這個盲點。', '沒填出生時間：近四成的時辰也有這個盲點。']);
  // 沒填性別的小陳：大運排不出來，說要去哪裡補
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption('p-8888888888888888');
  await expect(master.getByRole('heading', { name: '小陳需要哪些人' })).toBeVisible();
  await expect(dv.locator('#people-stages > summary')).toHaveText('人生階段：沒填性別，排不出來');
  await expect(dv.locator('#people-stages')).toContainText('大運要知道性別才排得出來');
  // 排不出大運：弱點要誰補不寫大運那一句；名單上的人（含「我」）個性和八字都對得上的，只放個性那一行並標「八字上也是」
  await expect(weak.locator('.need-weak h3')).toHaveText(['遇到難題習慣自己悶著頭做']);
  await expect(weak).not.toContainText('大運');
  await expect(why.locator('summary')).toHaveText('盲點怎麼來');
  await expect(weak.locator('.need-names')).toHaveText(['個性補得到：我（會照顧人、重家庭；八字上也是）、媽媽（愛思考、會分析；八字上也是）、小美（會照顧人、重家庭）、阿姨（愛思考、會分析）。']);
  // 名單、生日都只在手機上算：沒有連到別的網站、沒有送出資料
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子（12/15）：未滿 18 歲用孩子的講法——五種人的名字、老師卡、卡關選項（讀書、才藝）、弱點、推算過程、貴人專題；卡片「反過來」照孩子的年紀；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  // 虛構的小寶：2020/5/5 10:00 生（今年 6 歲，戊土身強喜水）；王小明壬水對他是財，正是他最需要的那一類
  const KID = {
    id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: '2026-12-15T00:00:00.000Z',
    raw: { calendar: 'solar', era: 'ad', year: 2020, month: 5, day: 5, leap: false, knowTime: true, time: '10:00', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null },
  };
  await seed(page, [ME, KID]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('people');
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(KID.id);
  const master = dv.locator('#people-master');
  await expect(master.getByRole('heading', { name: '小寶需要哪些人' })).toBeVisible();
  // 12/15 重現時看六歲小孩抓到的上班族講法：跑客戶、帶新人、晚輩學生、自己拍板、合夥作保、提醒回診
  const WORK = /案子|主管|客戶|合夥|生意|作保|同事|求職|帶新人|教學生|晚輩|回診|人脈|帶的人|並肩打拚|自己拍板|參考就好|錢的事|介紹工作|寫文章/;
  await expect(master.locator('.master-verdict')).toHaveText('機會貴人 小寶最需要給資源、給機會的人，其次是欣賞、捧場的人；照顧、指點的人和同學、朋友適量就好。屬牛、羊的人特別幫得上他。');
  await expect(master.locator('.need-you')).toHaveText('你正是他最需要的「帶他見世面、給他機會的人」。');
  await expect(master.locator('.master-close')).toHaveText('老師叮嚀多陪他、常鼓勵他：有你在他身邊，他的路走得更穩。');
  // 五種人的名字是孩子那一套（以前是「他帶的人、聽他說話的人」「跟他並肩打拚的人」）
  const roles = dv.locator('#people-roles');
  await expect(roles.locator('.need-role h3')).toHaveText(['帶他見世面、給他機會的人', '聽他說、看他表現的人', '替他訂規矩、管得住他的人', '照顧他、教他的人', '跟他一起玩、一起學的人']);
  await expect(dv.locator('#people-helps .need-helps').first()).toHaveText('幫得上：才藝、興趣（找課程、報名比賽）');
  // 卡關的選項換成孩子的事：沒有工作、錢；記住的「工作」對到讀書
  const stuck = dv.locator('#people-stuck');
  const what = stuck.getByRole('combobox', { name: '卡在哪一件事' });
  await expect(what.locator('option')).toHaveText(['讀書', '才藝、興趣', '心情、交友', '身體']);
  const answer = stuck.locator('.need-answer');
  await expect(answer.locator('p').first()).toHaveText('替他訂規矩、管得住他的人：排進度、盯功課。');
  await what.selectOption('learn');
  await expect(answer.locator('p').first()).toHaveText('帶他見世面、給他機會的人：找課程、報名比賽。');
  const weak = dv.locator('#people-weak');
  await expect(weak.locator('.need-weak h3')).toHaveText(['很努力，成果卻常不如付出']);
  // 人生階段：第一段（10 歲起）用孩子的講法；第二段（30 歲起）那時已經在上班，照上班年紀講（不檢查）
  const stages = dv.locator('#people-stages .need-stage');
  await expect(stages.first()).toContainText('給資源、給機會的人緣分多，正是小寶最需要的人');
  for (const part of [master.locator('.need-you'), master.locator('.master-verdict'), master.locator('.master-sum'), master.locator('.master-close'), ...await roles.locator('.need-role').all(), dv.locator('#people-quick'), stages.first(), weak, stuck]) {
    await expect(part).not.toContainText(WORK);
  }
  // 推算過程：表格的「哪種人」、十神的白話也用孩子的講法（以前寫「主管、給目標的人」「代表錢、客戶和資源」）
  await openFold(page, 'people');
  const table = dv.locator('#people-process .need-table tbody');
  await expect(table.locator('tr td:first-child')).toHaveText(['照顧、指點的人', '同學、朋友', '欣賞、捧場的人', '給資源、給機會的人', '訂規矩、管得住的人']);
  await expect(table).not.toContainText(/主管|客戶|晚輩/);
  // 人生專題「貴人」：標籤、斷語、三行結論、叮嚀都不叫孩子跑客戶、找同事
  await tool.selectOption('topics');
  await dv.getByRole('combobox', { name: '選擇專題' }).selectOption('helpers');
  const helpers = dv.locator('section.master').first();
  await expect(helpers.locator('.master-verdict')).toContainText('機會貴人');
  for (const part of [helpers.locator('.master-verdict'), helpers.locator('.master-sum'), helpers.locator('.master-close')]) {
    await expect(part).not.toContainText(WORK);
  }
  // 每個人的卡片：「反過來」講他需要誰，名字照他的年紀
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const row = me.locator('ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: /^小寶$/ }) });
  await row.getByRole('button', { name: '他的卡片' }).click();
  const card = row.locator('.pcard');
  await expect(card.getByRole('heading', { name: '反過來：你是小寶的「帶他見世面、給他機會的人」' })).toBeVisible();
  await expect(card).toContainText('小寶最需要的就是這種人：有機會、有資源時，先想到他。');
  // 孩子的生日、名單都只在手機上算：沒有連到別的網站、沒有送出資料
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第二輪（12/15）：孩子不列成大人的幫手（名單對照、卡關、貴人生肖），卡片第一段用孩子的講法；長輩卡關沒有「工作」；孩子的財運從 18 歲起、不提彩券，工作方向只講天賦和將來；紫微交友宮不寫部屬；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-15T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5，6 歲）戊土，對王小明的壬水是官殺、對媽媽（壬水）也是；小安（2011/9/9，15 歲，屬兔）日主是火，
  // 對王小明是財、又是貴人生肖；阿傑（1988/3/3）丁火是財。改以前小安和阿傑並列王小明「最需要」的人、貴人生肖寫「名單上是小安」，
  // 媽媽卡在辦手續時「名單上是：小寶」
  const KID = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const TEEN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  const AJ = { id: 'p-5555555555555555', name: '阿傑', gender: '男', createdAt: at, raw: raw(1988, 3, 3) };
  await seed(page, [ME, KID, TEEN, AJ, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await tool.selectOption('people');
  // 自己的「我需要的人」：孩子不列進五種人、貴人生肖、卡關的名單，另外一行說到哪裡看
  const roles = dv.locator('#people-roles');
  await expect(roles.locator('#people-kids')).toHaveText('未滿 18 歲的孩子不列入：小寶、小安。你和孩子的關係，到「我的」打開卡片看。');
  await expect(roles.locator('.need-role.lv-need .need-name')).toHaveText(['阿傑']);
  await expect(roles.locator('.need-role.lv-normal')).toContainText('名單上還沒有。');
  await expect(roles.locator('.need-foot')).toContainText('貴人生肖（兔、蛇、牛、羊）：名單上還沒有。');
  await expect(roles.locator('.need-chip', { hasText: /小寶|小安/ })).toHaveCount(0);
  const stuck = dv.locator('#people-stuck');
  const what = stuck.getByRole('combobox', { name: '卡在哪一件事' });
  const answer = stuck.locator('.need-answer');
  await expect(answer).toContainText('名單上是：阿傑');
  // 看媽媽（64 歲）：卡關的「工作」換成「辦事、手續」，找的人做的是記期限、提醒去辦；6 歲的小寶不會被列成幫她辦事的人
  await who.selectOption(MOM.id);
  await expect(dv.locator('#people-master').getByRole('heading', { name: '媽媽需要哪些人' })).toBeVisible();
  await expect(what.locator('option')).toHaveText(['辦事、手續', '錢', '感情家庭', '身體', '想學東西']);
  await expect(what).toHaveValue('work');
  await expect(answer.locator('p').first()).toHaveText('督促她、管得住她的人：記期限、提醒去辦。');
  await expect(answer).toContainText('名單上還沒有。');
  await expect(roles.locator('#people-kids')).toHaveText('未滿 18 歲的孩子不列入：小寶、小安。');
  for (const part of [roles, stuck]) await expect(part).not.toContainText(/工作|客戶|案子|主管/);
  // 「我的」打開孩子的卡片：第一段是孩子的講法，不標「最需要」這類等級、不列「幫得上」（以前小寶是「給你目標、管得住你的人」）
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const rowOf = (name) => me.locator('ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: new RegExp(`^${name}$`) }) });
  await rowOf('小寶').getByRole('button', { name: '他的卡片' }).click();
  const kidCard = rowOf('小寶').locator('.pcard');
  const kidFirst = kidCard.locator('.pcard-sec').first();
  await expect(kidFirst.locator('h3')).toHaveText('小寶是「讓你更有責任感的孩子」');
  await expect(kidFirst.locator('.need-role-head .badge')).toHaveCount(0);
  await expect(kidFirst.locator('.need-helps')).toHaveCount(0);
  await expect(kidFirst).toContainText('該教的規矩好好教；你自己的身體也要顧好，才陪得久。');
  await expect(kidFirst).not.toContainText(/給你目標|管得住|幫得上|工作|主管/);
  // 頁尾的「App 整理」註明跟著第一段：沒有「幫得上」就不提
  await expect(kidCard.getByText(/是 App 整理的生活經驗對照/)).toHaveText('「怎麼跟他說話」是 App 整理的生活經驗對照，不是古書原文；全部在這支手機上算。');
  await rowOf('小安').getByRole('button', { name: '她的卡片' }).click();
  const teenFirst = rowOf('小安').locator('.pcard .pcard-sec').first();
  await expect(teenFirst.locator('h3')).toHaveText('小安是「讓你有成就感的孩子」');
  await expect(teenFirst).toContainText('她有進步時當面誇她：你花的心思，在她身上看得到。');
  await expect(teenFirst.locator('.need-helps')).toHaveCount(0);
  // 大人照舊：阿傑還是「帶資源和機會給你的人」，標最需要、列幫得上
  await rowOf('阿傑').getByRole('button', { name: '他的卡片' }).click();
  const ajFirst = rowOf('阿傑').locator('.pcard .pcard-sec').first();
  await expect(ajFirst.locator('h3')).toHaveText('阿傑是「帶資源和機會給你的人」');
  await expect(ajFirst.locator('.need-role-head .badge')).toHaveText('最需要');
  await expect(ajFirst.locator('.need-helps')).toHaveText('幫得上：工作（牽線、介紹客戶）；錢（介紹生意、指點門路）');
  // 看小寶的人生專題「財運」：賺錢是長大以後的事，年份從 18 歲起；怎麼做講零用錢、壓歲錢；不列彩券、不帶去樂透
  await tab(page, 'destiny');
  await who.selectOption(KID.id);
  await tool.selectOption('topics');
  await dv.getByRole('combobox', { name: '選擇專題' }).selectOption('money');
  const money = page.locator('#topic-master');
  await expect(money.locator('#topic-lead')).toHaveText('小寶今年 6 歲，賺錢是長大以後的事：財運的年份從 2038（18 歲）起看。');
  await money.locator('details.master-full > summary').click();
  await expect(money.locator('#topic-years-money > summary')).toHaveText('2038（18 歲）起 10 年逐年看');
  await money.locator('#topic-years-money > summary').click();
  await expect(money.locator('#topic-years-money li').first()).toContainText(/^2038（18 歲）/);
  await expect(money.locator('#topic-channels > summary')).toHaveText('長大後的 7 種賺錢方式比一比');
  await expect(money).toContainText(/零用錢|壓歲錢/);
  await expect(money).not.toContainText(/樂透|彩券|頭期款|房貸|槓桿/);
  // 看小寶的工作與未來方向：表單收起（不問現在的工作、年資），工作運從 18 歲排起，不列童年那段大運講的工作
  await tool.selectOption('career');
  await expect(dv.locator('details.job-form')).not.toHaveAttribute('open', '');
  await expect(dv.locator('#job-form > summary')).toHaveText('填寫想做的工作');
  const tl = dv.locator('#job-timeline');
  await openFold(page, 'career');
  await expect(tl.getByRole('heading', { name: '工作運：18 歲起 30 年' })).toBeVisible();
  await expect(tl.locator(':scope > ul.reasons')).toHaveCount(0);
  await expect(tl.locator('.cy-head').first()).toContainText('2038（18 歲）');
  // 綜合解讀的原文：紫微交友宮管的人照年紀寫（以前六歲小孩也是「朋友、部屬與人脈」）
  await tool.selectOption('reading');
  await openFold(page, 'reading');
  await dv.locator('details.area summary', { hasText: '人際與貴人' }).click();
  const social = dv.locator('details.area[open]');
  await expect(social.locator('.point', { has: page.locator('.sys', { hasText: '紫微' }) }).first()).toHaveText('紫微交友（僕役）宮有天府：穩重、保守、會照顧人，這些特質會表現在同學、朋友與人緣上。');
  await expect(social).not.toContainText(/部屬|同事/);
  // 名單、生日都只在手機上算：沒有連到別的網站、沒有送出資料
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第三輪（12/16）：看媽媽時講的是媽媽，不把她寫成「你」；小寶的綜合解讀用孩子的講法；孩子的卡片不標貴人生肖', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-16T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5，6 歲）；小安（2011/9/9，15 歲，屬兔：在王小明的天乙貴人表上）
  const KID = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const TEEN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  await seed(page, [ME, KID, TEEN, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  // 看媽媽的財運：財星那一句、年份、十神關係圖都寫媽媽（以前寫「你命中正財…」「（對你有利）」「你的日主是壬水」「你剋的火」）
  await who.selectOption(MOM.id);
  await tool.selectOption('topics');
  const m = page.locator('#topic-master');
  await expect(m.locator('ol.points')).toContainText('媽媽命中正財');
  await expect(m.locator('svg.ssc')).toHaveAttribute('aria-label', /^十神關係圖：媽媽的日主是壬水（身強）。生日主的金是「印」.*日主剋的火是「財」（錢、資源）1\.5 份，是喜用。$/);
  await expect(m.locator('#topic-ssc')).toContainText('財星就是圖右下「日主剋的」那一格');
  // 工作與未來方向：表單、老師總評、深入說明都寫媽媽。媽媽 64 歲，第三十一輪起照長輩講，不列新興產業、AI 時代、綜合推薦
  //（大人看別人時這幾段寫名字、「「木」是阿成的喜用」，改在第三十一輪用 47 歲的阿成驗）
  await tool.selectOption('career');
  await expect(dv.locator('#job-form > summary')).toHaveText('填寫媽媽的狀況');
  await expect(dv.locator('#job-master .master-verdict')).toContainText('媽媽天賦屬公眾溝通型，想找點事做就上台、主持、說故事，社區活動、樂齡班都用得上。');
  await expect(dv.locator('#job-talent .card-head h2')).toHaveText('媽媽適合做什麼（深入說明）');
  await expect(dv.locator('.ai-box')).toHaveCount(0);
  await expect(dv.locator('summary', { hasText: '新興產業適不適合' })).toHaveCount(0);
  await expect(dv).not.toContainText(/是你的喜用|你可以做的角色|新興產業適不適合你|填寫你的狀況|你最在意的/);
  // 綜合解讀：說中與不像、整合說明寫媽媽
  await tool.selectOption('reading');
  await expect(dv.locator('#trait-check')).toContainText('各系統說媽媽的個性，和測驗逐句對照');
  await expect(dv).toContainText('每個系統依媽媽的盤面說有哪些特質');
  await expect(dv).toContainText('命盤說媽媽有、測驗說不像的，不寫成媽媽的特質。');
  // 我需要的人：頁尾講的是媽媽（以前「先找對你最重要的那一種」「對方的日主五行對你是哪一類」）
  await tool.selectOption('people');
  await expect(dv).toContainText('先找對她最重要的那一種。');
  await expect(dv).toContainText('名單比對：對方天生的五行（出生那天的天干）對媽媽是哪一類');
  // 看小寶的綜合解讀：判斷照舊，講法換成孩子的（以前「宜做…的工作」「感情：…專一是功課」）
  await who.selectOption(KID.id);
  await tool.selectOption('reading');
  const syn = dv.locator('section.card.master', { has: page.getByRole('heading', { name: '小寶的老師解盤' }) });
  await expect(syn).toContainText(/小寶命中最明顯的是「.+」，將來宜做/);
  await expect(syn.locator('.sum-claim')).toHaveText([/^長大後的感情：/, /^2026 年（6 歲）/]);
  await expect(syn).not.toContainText(/主管|客戶|同事|升遷|加薪|買房|裝修|專一是功課|聚會/);
  // 「我的」打開小安的卡片：屬兔照寫、不標貴人生肖（名單對照也不把孩子列進貴人生肖）；推算過程寫查到了、為什麼不標
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const row = me.locator('ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: /^小安$/ }) });
  await row.getByRole('button', { name: '她的卡片' }).click();
  const first = row.locator('.pcard .pcard-sec').first();
  await expect(first.locator('.need-marks')).toHaveText('屬兔');
  await expect(first.locator('.need-marks .badge')).toHaveCount(0);
  await row.locator('.pcard details.more > summary').click();
  await expect(row.locator('.pcard details.more')).toContainText('小安屬兔也在表上；貴人講的是幫得上你的人，看孩子不標。');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看別人第四輪（12/17）：看媽媽時運勢、命盤上的「你」都換成媽媽（含收起來的推算過程），自己分清楚看的人的工具不換，換回自己變回「你」；長輩的綜合解讀講平常做的事、孩子的流年換講法', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-16T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5，6 歲）、阿嬤（1945/2/2，81 歲）
  const KID = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, MOM, KID, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  // 打開分頁裡所有摺疊（推算過程、看完整解讀），懶載的內容也畫出來再檢查
  const openAll = async (view) => {
    await page.evaluate((s) => document.querySelectorAll(`${s} details`).forEach((d) => { d.open = true; }), `#view-${view}`);
    await settled(page, view);
  };
  // 畫面上（文字、aria-label、title）引號外還剩下的單獨「你」：data-viewer 整塊跳過（裡面的「你」是拿手機的人），
  // 「你們」「迷你」「」『』裡的不算——和 core/you-name.js 的規則一樣
  const lone = (view) => page.evaluate((s) => {
    const has = (t) => {
      let depth = 0;
      for (let i = 0; i < t.length; i += 1) {
        const c = t[i];
        if (c === '「' || c === '『') depth += 1;
        else if ((c === '」' || c === '』') && depth > 0) depth -= 1;
        else if (c === '你' && !depth && t[i + 1] !== '們' && t[i - 1] !== '迷') return true;
      }
      return false;
    };
    const left = [];
    const w = document.createTreeWalker(document.querySelector(s), NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeType === 1 && n.matches('[data-viewer], script, style, textarea, [contenteditable]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = w.currentNode; n; n = w.nextNode()) {
      if (n.nodeType === 3) { if (has(n.data)) left.push(n.data); } else for (const a of ['aria-label', 'title']) if (has(n.getAttribute(a) || '')) left.push(`${a}=${n.getAttribute(a)}`);
    }
    return left;
  }, `#view-${view}`);
  // 今天：各系統怎麼看寫的是「月亮和媽媽的本命金星」，不是「和你的」
  await who.selectOption(MOM.id);
  await expect(page.locator('#today-hero h2')).toHaveText('媽媽的今天');
  await openAll('today');
  const parts = page.locator('#today-sides');
  await expect(parts).toContainText('占星順的有月亮和媽媽的本命金星成三分相；要小心的有月亮和媽媽的本命月亮成對分相。');
  await expect(page.locator('#my-transits h2')).toHaveText('媽媽的行運');
  expect(await lone('today'), '今天還寫「你」').toEqual([]);
  // 看後面幾天、這個月、今年也一樣（標題寫「媽媽的 12/18」，存成圖卡傳給別人才知道是誰）
  for (const [go, title] of [[() => cells(page).nth(2).click(), '媽媽的 12/18'], [() => span(page, '這個月'), '媽媽的這個月'], [() => span(page, '今年'), '媽媽的今年']]) {
    await go();
    await expect(page.locator('#today-hero h2')).toHaveText(title);
    await openAll('today');
    expect(await lone('today'), `${title}還寫「你」`).toEqual([]);
  }
  // 命盤：姓名學「和八字五行的搭配」以前寫「你的八字身強…剛好是你的喜用五行」
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('name');
  const fit = dv.locator('h3', { hasText: '和八字五行的搭配' }).locator('xpath=following-sibling::ul[1]');
  await expect(fit).toContainText('媽媽的八字身強，喜用五行是「土」');
  await openAll('destiny');
  expect(await lone('destiny'), '姓名學還寫「你」').toEqual([]);
  // 綜合解讀「各系統怎麼說（原始資料）」以前寫「今年是你的流年數」；媽媽 64 歲，流年用長輩的講法（不寫轉職）
  await tool.selectOption('reading');
  await expect(dv.getByRole('heading', { name: '媽媽的老師解盤' })).toBeVisible();
  await openAll('destiny');
  await expect(dv.locator('#reading-systems')).toContainText('今年是媽媽的流年數 5：變動的一年：搬家、旅行、新活動的機會多，保持彈性。');
  expect(await lone('destiny'), '綜合解讀還寫「你」').toEqual([]);
  // 我需要的人自己分清楚誰看誰（data-viewer）：「你是她的…」的你是拿手機的人，不換；沒有盲點那一句用長輩的講法
  await tool.selectOption('people');
  await expect(dv.locator('.need-you')).toHaveText('你是她的「陪她作伴的人」：照平常相處就好。');
  await expect(dv).toContainText('媽媽的命盤沒有特別多、也沒有特別缺的一類，沒有明顯的盲點：照上面五種人的建議，平常多和這些人走動就好。');
  // 換回自己：變回「你」，不留著「媽媽」
  await who.selectOption(ME.id);
  await tool.selectOption('name');
  await expect(fit).toContainText(/^你的八字/);
  await expect(fit).not.toContainText('媽媽');
  await tab(page, 'today');
  await expect(page.locator('#today-hero h2')).toHaveText('今年的運勢');
  await span(page, '今天');
  await openFold(page, 'today');
  await expect(parts).toContainText('和你的本命');
  await expect(parts).not.toContainText('媽媽');
  // 81 歲的阿嬤：綜合解讀的斷語講平常做的事（以前「宜做…的工作」），工作與未來方向的說明換成擅長的領域
  await who.selectOption(GRAN.id);
  await tab(page, 'destiny');
  await tool.selectOption('reading');
  const syn = dv.locator('section.card.master', { has: page.getByRole('heading', { name: '阿嬤的老師解盤' }) });
  await expect(syn.locator('.master-verdict')).toContainText(/平常宜多做.+的事。/);
  await expect(syn.locator('.master-verdict')).not.toContainText(/宜做[^。]*的工作/);
  await expect(dv).toContainText('擅長的領域、想找點事做時參考');
  // 6 歲的小寶：生命靈數的流年講同學朋友（以前「感情與夥伴關係是重點」），事業、感情標明是將來
  await who.selectOption(KID.id);
  await tool.selectOption('numerology');
  await openAll('destiny');
  await expect(dv).toContainText('的流年數是 2：合作與耐心的一年：和同學、朋友的相處是重點，別急。');
  await expect(dv).toContainText('將來的工作：');
  await expect(dv).not.toContainText('感情與夥伴關係是重點');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第五輪（12/17）：6 歲的小寶工作方向不推基層工作、新興產業講將來和現在做得到的、測驗等 12 歲本人作答；紫微老師卡、大限、地圖、流年講孩子的事，還沒走第一步大限的孩子不標「現在」；15 歲的小安自己做測驗；自己的盤照大人講法；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-16T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5，6 歲）、小安（2011/9/9，15 歲）、小豆（2023/8/22 01:00，3 歲：紫微火六局，虛歲 6 歲才走第一步大限）
  const KID = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const TEEN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  const TODDLER = { id: 'p-99999999999999cc', name: '小豆', gender: '男', relation: 'child', createdAt: at, raw: raw(2023, 8, 22, '01:00') };
  await seed(page, [ME, KID, TEEN, TODDLER]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const openAll = async (view) => {
    await page.evaluate((s) => document.querySelectorAll(`${s} details`).forEach((d) => { d.open = true; }), `#view-${view}`);
    await settled(page, view);
  };
  await who.selectOption(KID.id);
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 工作與未來方向：綜合推薦不推基層工作（官方大類 9）；AI 時代講現在練得到的（以前「用 AI 處理行銷、客服、記帳」）；
  // 新興產業的角色標明是將來，怎麼開始改講現在做得到的
  await tool.selectOption('career');
  await openFold(page, 'career');
  await expect(dv.locator('#job-recommend')).toBeVisible();
  await openAll('destiny');
  await expect(dv.locator('#job-recommend')).not.toContainText(/官方分類 9\d{3}/);
  await expect(dv.locator('.ai-box')).toContainText('AI 時代，小寶可以這樣做：');
  await expect(dv.locator('.ai-box')).not.toContainText('行銷、客服、記帳');
  await expect(dv).toContainText('將來可以做的角色：');
  await expect(dv).toContainText('現在可以做的：');
  await expect(dv).not.toContainText('怎麼開始：');
  // 測驗題目給國中以上的人自己作答：6 歲先觀察，不出現「開始測驗」（以前大人代答，量到的是大人的印象）
  const quiz = dv.locator('#quiz-card');
  await expect(quiz).toContainText('小寶還不到 12 歲');
  await expect(quiz.getByRole('button', { name: '開始測驗' })).toHaveCount(0);
  // 綜合解讀的說中與不像：不叫 6 歲的孩子「去做測驗」
  await tool.selectOption('reading');
  await expect(dv.getByRole('heading', { name: '小寶的老師解盤' })).toBeVisible();
  await openAll('destiny');
  await expect(dv).toContainText('（12 歲以後本人作答）');
  await expect(dv.getByRole('button', { name: '去做測驗' })).toHaveCount(0);
  // 紫微老師卡：以前「2026 年（6 歲）家和不動產要多花心力／買房、裝修多比較、多看合約」「錢是福氣…多投入在錢」
  await tool.selectOption('ziwei');
  const zm = dv.locator('section.card.master', { has: page.getByRole('heading', { name: '老師怎麼看' }) });
  await expect(zm).toContainText('2026 年（6 歲）家裡的事要多花心力');
  await openAll('destiny');
  await expect(zm).toContainText('從小學管零用錢、存錢');
  // 命盤格子的圖例：已經走第一步大限（6–15 歲）照常寫「目前大限」（V2 第 1 輪 B1）
  await expect(dv.locator('.legend')).toContainText('目前大限・');
  // 看得到的字（名詞白話是名詞本來的定義，例如「父母宮：管父母、長輩、上司和文書的宮」，收著不算）
  await expect(zm).not.toContainText(/買房|裝修|合約|事業|上司|個人品牌/, { useInnerText: true });
  // 大限：小時候那兩步講孩子的事（以前「6–15 歲…建立個人品牌」「16–25 歲…和主管與制度打交道」），長大以後那幾步照原本
  const decades = dv.locator('#ziwei-decades');
  await expect(decades.locator('ol.decades li.now')).toContainText('6–15 歲');
  await expect(decades.locator('ol.decades li.now')).toContainText('自己的個性和習慣');
  await expect(decades).not.toContainText(/個人品牌|和主管與制度打交道/);
  await expect(decades).toContainText('事業衝刺：升遷、創業、專業成就是主軸。');
  // 流年化權在夫妻宮：不對 6 歲的孩子講感情
  await expect(decades).toContainText('流年化權（天機）在夫妻：這一宮講長大以後的感情，今年先不用看。');
  // 大限四化（V2 B5）的化忌也在夫妻宮：一樣說明現在先不用看
  await expect(decades.locator('.decade-mutagens')).toHaveText('現在走命宮大限（戊干）：貪狼化祿在疾厄宮、太陰化權在遷移宮、右弼化科在疾厄宮、天機化忌在夫妻宮。');
  await expect(decades).toContainText('落在這一宮三方四正的已經算進上面的順或辛苦');
  await expect(decades).toContainText('；夫妻宮講長大以後的感情，現在先不用看。');
  // 12 宮地圖和放大說明：零用錢、讀書（以前「賺錢花錢」「工作」「長輩上司」）
  const map = dv.locator('.pal-map');
  await expect(map).toContainText('零用錢');
  await expect(map).not.toContainText(/賺錢花錢|長輩上司/);
  await map.getByRole('button', { name: /^財帛：管零用錢與金錢觀念/ }).click();
  await expect(dv.locator('.palace-detail')).toContainText('零用錢和金錢觀念：怎麼用錢、存不存得住。');
  // 流月：宮管的事講孩子會碰到的
  await expect(dv.locator('#ziwei-flow')).toContainText(/這個流月的命宮走到本命.+宮：/);
  await expect(dv.locator('#ziwei-flow')).not.toContainText(/賺錢|上司|工作/, { useInnerText: true });
  // 3 歲的小豆還沒走第一步大限：不把童限那一宮標成「現在這十年」（以前標「現在 26–35 歲」）
  await who.selectOption(TODDLER.id);
  await expect(decades).toContainText('虛歲 6 歲才走第一步大限：現在（虛歲 4 歲）還在童限，下面從第一步開始列。');
  await expect(decades.locator('ol.decades li.now')).toHaveCount(0);
  await openAll('destiny');
  await expect(zm).not.toContainText('現在這十年', { useInnerText: true });
  // 圖例：童限那一宮（iztro 的 decadalIndex）框起來的是童限，不是「目前大限」（V2 第 1 輪 B1）
  await expect(dv.locator('.legend')).toContainText('童限・');
  await expect(dv.locator('.legend')).not.toContainText('目前大限');
  // 15 歲的小安：題目合用，請她自己作答
  await who.selectOption(TEEN.id);
  await tool.selectOption('career');
  await expect(quiz.getByRole('button', { name: '開始測驗' })).toBeVisible();
  await expect(quiz).toContainText('請小安自己作答');
  // 自己（36 歲）：現在這步大限照大人的講法，測驗不用請別人作答
  await who.selectOption(ME.id);
  await expect(quiz.getByRole('button', { name: '開始測驗' })).toBeVisible();
  await expect(quiz).not.toContainText('自己作答：');
  await tool.selectOption('ziwei');
  await expect(decades.locator('ol.decades li.now')).toContainText('家庭與資產：買房置產、家庭責任、累積財庫。');
  await expect(map).toContainText('賺錢花錢');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第六輪（12/17）：名單上的「我」15 歲，大人卡片的「反過來」和看大人的「我需要的人」用孩子的講法（不叫孩子介紹人脈、回報、大事陪他商量），名單註記寫「你」；兩個孩子之間照五種人；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-17T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：名單上的「我」是 15 歲的林小安（2011/9/9，丁火）。媽媽（壬水）、爸爸（1975/4/4，庚金、屬兔，2026 破太歲）、
  // 阿傑（1988/3/3 沒填時間，丁火）都成年了；小寶（2020/5/5，6 歲）和「我」一樣未滿 18 歲。
  // 改以前「反過來」寫「你是媽媽的「帶資源和機會給她的人」」標也需要，看爸爸的頁面叫 15 歲的孩子「幫他介紹人脈」、「大事陪他商量」
  const TEEN = { id: 'p-99999999999999aa', name: '我', fullName: '林小安', gender: '女', self: true, createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  const DAD = { id: 'p-99999999999999dd', name: '爸爸', fullName: '林大明', gender: '男', relation: 'parent', createdAt: at, raw: raw(1975, 4, 4, '07:00') };
  const AJ = { id: 'p-5555555555555555', name: '阿傑', gender: '男', createdAt: at, raw: raw(1988, 3, 3) };
  const KID = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'sibling', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  await seed(page, [TEEN, { ...MOM, relation: 'parent' }, DAD, AJ, KID]);
  await page.goto('/');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const rowOf = (name) => me.locator('ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: new RegExp(`^${name}$`) }) });
  const backOf = (card) => card.locator('.pcard-sec').filter({ has: page.locator('h3', { hasText: /^反過來：/ }) });
  // 媽媽的卡片：「反過來」是孩子帶給她什麼、不標等級；說話方式不叫孩子「給她彈性，不要管太細」
  await rowOf('媽媽').getByRole('button', { name: '她的卡片' }).click();
  const momCard = rowOf('媽媽').locator('.pcard');
  const momBack = backOf(momCard);
  await expect(momBack.locator('h3')).toHaveText('反過來：對媽媽來說，你是「讓她有成就感的孩子」');
  await expect(momBack.locator('.need-role-head .badge')).toHaveCount(0);
  await expect(momBack.locator(':scope > p')).toHaveText(['有進步、有好消息，記得告訴她。']);
  await expect(momBack).not.toContainText(/也需要|帶資源/);
  const momTalk = momCard.locator('.pcard-sec').filter({ has: page.getByRole('heading', { name: '怎麼跟她說話' }) });
  await expect(momTalk).toContainText('她有自己的步調，別一直催。');
  await expect(momTalk).not.toContainText('不要管太細');
  // 爸爸：反過來「讓他更有責任感的孩子」；他今年破太歲，15 歲的孩子不寫「大事陪他商量」
  await rowOf('爸爸').getByRole('button', { name: '他的卡片' }).click();
  const dadCard = rowOf('爸爸').locator('.pcard');
  await expect(backOf(dadCard).locator('h3')).toHaveText('反過來：對爸爸來說，你是「讓他更有責任感的孩子」');
  await expect(backOf(dadCard).locator(':scope > p')).toHaveText(['自己的事自己做好，讓他少操心。']);
  await expect(dadCard.locator('.pcard-sec p', { hasText: '馬年他破太歲' })).toHaveText('2026（51 歲）馬年他破太歲：這一年多關心他、多陪他。');
  await expect(dadCard).not.toContainText(/大事陪他商量|給他目標|管得住他/);
  // 阿傑沒填出生時間：各時辰只比是哪一種孩子（不比等級）；第一段不叫孩子「回報」
  await rowOf('阿傑').getByRole('button', { name: '他的卡片' }).click();
  const ajCard = rowOf('阿傑').locator('.pcard');
  await expect(ajCard.locator('.pcard-sec').first()).toContainText('有事找他一起商量、一起做；他幫了你，記得說謝謝。');
  await expect(backOf(ajCard).locator('h3')).toHaveText('反過來：對阿傑來說，你是「跟他個性相近、像朋友的孩子」');
  await expect(ajCard.locator('.pcard-back-note')).toHaveText('沒填阿傑的出生時間：十二個時辰逐一排過，九成以上的出生時間一樣；其他時辰你是「讓他安心、給他力氣的孩子」（不到一成）。');
  await expect(ajCard).not.toContainText(/回報|並肩打拚/);
  // 小寶也未滿 18 歲：兩個孩子之間照五種人（既有的決定）；他今年沖太歲，一樣不寫「大事陪他商量」
  await rowOf('小寶').getByRole('button', { name: '他的卡片' }).click();
  const kidCard = rowOf('小寶').locator('.pcard');
  await expect(backOf(kidCard).locator('h3')).toHaveText('反過來：你是小寶的「照顧他、教他的人」');
  await expect(kidCard.locator('.pcard-sec p', { hasText: '馬年他沖太歲' })).toHaveText('2026（6 歲）馬年他沖太歲：這一年多關心他、多陪他。');
  await expect(kidCard).not.toContainText('大事陪他商量');
  // 命盤→我需要的人，看媽媽的頁面：最上面一行、怎麼做、叮嚀都是 15 歲做得到的事；名單註記寫「你」，不把「我」當成孩子的名字
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('people');
  await who.selectOption(MOM.id);
  const pm = dv.locator('#people-master');
  // 對孩子說的話：最上面一行、三行結論和完整解讀的「怎麼做」、老師叮嚀（五種人的名字和「為什麼」講的是媽媽，不在這裡）
  const told = async () => (await pm.locator('.need-you, .sum-do, .master-close, ol.points .pt-line:has(.so)').allTextContents()).join('\n');
  const ADULT = /介紹|牽線|人脈|案子|生意|夥伴|帶新人|教學生|回診|訂好作息|回報/;
  await expect(pm.getByRole('heading', { name: '媽媽需要哪些人' })).toBeVisible();
  await expect(pm.locator('.need-you')).toHaveText('對她來說，你是「讓她有成就感的孩子」。');
  await expect(pm.locator('.master-close')).toHaveText('老師叮嚀有進步、有好消息，記得告訴她。');
  await expect(pm.locator('.master-sum .sum-do').nth(0)).toContainText('提醒她按時吃飯、早點休息。');
  await expect(pm.locator('.master-sum .sum-do').nth(1)).toHaveText('怎麼做她想試新的事時，替她打氣。');
  expect(await told()).not.toMatch(ADULT);
  await expect(dv.locator('#people-kids')).toHaveText('你和小寶未滿 18 歲，不列進這五種人。');
  // 看爸爸的頁面
  await who.selectOption(DAD.id);
  await expect(pm.getByRole('heading', { name: '爸爸需要哪些人' })).toBeVisible();
  await expect(pm.locator('.need-you')).toHaveText('對他來說，你是「讓他更有責任感的孩子」。');
  await expect(pm.locator('.master-close')).toHaveText('老師叮嚀自己的事自己做好，讓他少操心。');
  expect(await told()).not.toMatch(ADULT);
  await expect(dv.locator('#people-kids')).toHaveText('你和小寶未滿 18 歲，不列進這五種人。');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第七輪（12/17）：家人關係裡大人和孩子之間講大人做得到的相處（孩子有主見、搬家轉學先說清楚、先退一步），今年家裡要注意孩子寫家人多陪伴；八字老師卡看 6 歲的小寶、81 歲的阿嬤講他們做得到的事；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-17T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：「我」王小明（壬水、屬馬）的三個孩子小寶（2020/5/5，6 歲，戊土、屬鼠）、小安（2011/9/9，15 歲，丁火）、
  // 小豆（2023/8/22，3 歲，壬水），還有阿嬤（1945/2/2，81 歲）。
  // 改以前家人關係寫「小寶的土剋你的水：小寶比較強勢、主導，你容易覺得被管」「小寶說話放軟、多問你的想法」
  // 「生肖相沖：買房、換工作這類大事先商量」，三歲的小豆今年「自己與伴侶方面變動大，重大決定多想一步」；
  // 八字老師卡叫六歲的小寶「接案、副業或爭取績效獎金」「出差、找工作優先往北方」，叫阿嬤「進修、考證照」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const AN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  const DOU = { id: 'p-99999999999999cc', name: '小豆', gender: '男', relation: 'child', createdAt: at, raw: raw(2023, 8, 22, '01:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, AN, DOU, GRAN]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('family');
  // 你和每位家人：互相影響（第一個清單）、怎麼相處更好（ol.plan）；「從你的命盤看子女」另外一段，不在這裡比
  const pairOf = (name) => dv.locator('details.fam-pair').filter({ has: page.locator('.fam-who', { hasText: new RegExp(`^${name}（`) }) });
  const notes = (d) => d.locator('ul.reasons').first().locator('li');
  const ADULT_PAIR = /買房|換工作|伴侶|互相吸引|重大決定|多問.{1,3}的想法|有不同意見要早點說|主動分擔|不必無限付出|你容易覺得被管/;
  const bao = pairOf('小寶');
  await bao.locator('summary').click();
  await expect(notes(bao).first()).toHaveText('小寶的土剋你的水：小寶很有主見，你容易拗不過小寶。');
  await expect(bao.locator('ol.plan li', { hasText: '小寶有主見' })).toHaveText('小寶有主見：你把規矩和理由先講清楚，該堅持的溫和堅持，不要硬碰硬。');
  await expect(bao.locator('ol.plan li', { hasText: '生肖相沖' })).toHaveText('生肖相沖：搬家、轉學這類大事，先跟小寶說清楚，不要突然宣布。');
  const an = pairOf('小安');
  await an.locator('summary').click();
  await expect(notes(an).first()).toHaveText('你的水剋小安的火：你比較強勢、主導，小安容易覺得被管。');
  await expect(an.locator('ol.plan li', { hasText: '說話放軟' })).toHaveText('你說話放軟、多聽小安說；小安鬧脾氣或不說話時，先問原因，不要只下命令。');
  await expect(notes(an).filter({ hasText: '相合' })).toHaveText('日主壬、丁相合：彼此有默契、很投緣。');
  const dou = pairOf('小豆');
  await dou.locator('summary').click();
  // 三歲的小豆照學齡前的講法（2027-01-02）：先抱一抱、哄一哄，不講道理、不叫他冷靜
  await expect(notes(dou).first()).toHaveText('你和小豆的日主都屬水：個性很像，一個急起來，另一個也跟著急。');
  await expect(dou.locator('ol.plan li', { hasText: '同一型的人' })).toHaveText('同一型的人：你先靜下來，抱一抱、哄一哄，小豆就跟著靜下來。');
  for (const d of [bao, an, dou]) {
    for (const t of [...await notes(d).allTextContents(), ...await d.locator('ol.plan li').allTextContents()]) expect(t).not.toMatch(ADULT_PAIR);
  }
  // 兩個孩子之間照兄弟姊妹的講法；其中一個還沒上學，講誰比較堅持、誰常讓，不講「強勢、主導」
  const kids = dv.locator('details.fam-pair').filter({ has: page.locator('.fam-who', { hasText: /^小寶 ↔ 小豆$/ }) });
  await expect(kids.locator('ul.reasons li').first()).toHaveText('小寶的土剋小豆的水：小寶想要什麼比較堅持，小豆常常是讓的那個。');
  // 今年家裡要注意（收在摺疊裡）：孩子寫家人多陪伴，不寫伴侶、重大決定；大人照原本的說法
  await openFold(page, 'family');
  const watch = dv.locator('section.card').filter({ has: page.getByRole('heading', { name: '2026 年家裡要注意' }) });
  const watchOf = (name) => watch.locator('ul.reasons > li').filter({ has: page.locator('b', { hasText: new RegExp(`^${name}（`) }) });
  await expect(watchOf('你')).toContainText('重大決定緩一緩，家人多互相照應');
  await expect(watchOf('小寶')).toHaveText('小寶（6 歲）：今年沖太歲：家人多陪伴、多照應；民俗可以安太歲。');
  await expect(watchOf('小豆')).toContainText('流年丙午和日柱壬子天剋地沖（反吟）：自己的生活與心情方面變動大，家人多陪伴、多照應。');
  for (const name of ['小寶', '小安', '小豆']) await expect(watchOf(name)).not.toContainText(/伴侶|重大決定|子女/);
  // 八字老師卡看小寶：怎麼補、化解、叮嚀都是六歲孩子做得到的事；判斷（喜用「水」）照算（textContent 連收起來的完整解讀一起比）
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await who.selectOption(BAO.id);
  await tool.selectOption('bazi');
  const master = dv.locator('section.card.master').first();
  await expect(master.locator('.master-verdict')).toContainText('最需要「水」');
  await expect(master).toContainText('學了就做出東西：作品、比賽、幫家裡做事都是成果。從小學管零用錢：記帳，先存一半再花。');
  await expect(master).toContainText('方位：書桌、床頭朝北方。');
  await expect(master.locator('.master-close')).toHaveText('老師叮嚀2050–2069（30–49 歲）這 20 年走順運：現在先打底，不用急。');
  await expect(master).not.toContainText(/接案|副業|績效|理財計畫|出差|找工作|辦公桌|進修|考證照/);
  // 阿嬤（81 歲）：做法是長輩做得到的
  await who.selectOption(GRAN.id);
  await expect(master.locator('.master-verdict')).toContainText('最需要「金」（取法不同，把握低）');
  // 調候先用火、扶抑法卻要少碰火：斷語寫把握低，細節一句講一種取法（V2 A5；以前只寫在收起來的調候區塊）
  await expect(master).toContainText('三種取法不同，把握低：先照扶抑法。扶抑法（看日主強弱）要「金、水」。調候法（看出生季節）要「火、木」。格局法（看出生月份）要「金、水」。想知道哪一種比較合，到「五行與喜用神」用過去的年份核對。');
  await expect(master).toContainText('遇到不懂的事先問家人或信得過的人，不要自己硬撐。學一樣新東西：書法、樂器、用手機都好，腦筋越用越靈活。');
  await expect(master).toContainText('方位：床頭、常坐的位子朝西方。');
  await expect(master).not.toContainText(/接案|副業|績效|理財計畫|出差|找工作|辦公桌|進修|考證照|創業|換跑道/);
  // 看自己（36 歲）照原本的說法
  await who.selectOption(ME.id);
  await expect(master).toContainText('把專長變成收入：接案、副業或爭取績效獎金。');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

/**
 * 這一頁老師說的每一句（結論、重點、怎麼做，含收著的完整解讀）。一點收成一行（標題＋怎麼做）：
 * 「為什麼」寫的是命理依據（財星代表薪水、客戶），不是叫孩子做的事，不看
 */
const told = (root) => root.evaluate((el) => {
  const out = [];
  const TEACHER = '.story-lead, p.story-p, .master-verdict, .master-close, ol.master-sum > li, ol.points > li, ol.plan > li';
  for (const n of el.querySelectorAll(`${TEACHER}, .cross-conclusion, .cross-advice > li, #fs-head > li`)) {
    const c = n.cloneNode(true);
    for (const p of c.querySelectorAll('.pt-line')) if (p.querySelector('.pt-k')?.textContent === '為什麼') p.remove();
    out.push(c.textContent.replace(/\s+/g, ' ').trim());
  }
  return [...new Set(out)];
});

test('學齡前（2027/1/2）：10 個月大的小芽把運勢三段和每個命盤工具走一遍，老師的結論和怎麼做都講給照顧的大人聽，不講功課、考試、同學，不寫對小小孩有危險的事；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  // 大人替小芽選了三個「想看的工作」和最在意的事：選項卡、補充那一段也要走到
  const career = { targets: ['ai_eng', 'nurse', 'lawyer'], priority: 'income' };
  await seed(page, [{ ...SPROUT, fullName: '王小芽', bloodType: 'A', career }, ME, MOM]);
  await page.goto('/');
  const said = {};
  const today = page.locator('#view-today');
  for (const label of ['今天', '這個月', '今年']) {
    await span(page, label);
    await settled(page, 'today');
    said[`運勢・${label}`] = await told(today);
  }
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await expect(tool).toBeVisible();
  for (const [id, name] of await tool.locator('option').evaluateAll((os) => os.map((o) => [o.value, o.textContent]))) {
    await tool.selectOption(id);
    await settled(page, 'destiny');
    said[name] = await told(dv);
  }
  // 掃得到字才算數：除了還沒描線的掌紋，每一頁至少三句（換了排版、選不到東西時，下面那條檢查會變成永遠都過）
  expect(Object.entries(said).filter(([, t]) => t.length < 3).map(([w]) => w)).toEqual(['掌紋（含斷掌）']);
  // 點名的年份都滿 6 歲的那幾點講的是上學以後，照 6 歲以上的講法
  const bad = Object.entries(said).flatMap(([w, lines]) => lines.filter((t) => !schoolYears(t) && totBad(t)).map((t) => `${w}〔${totBad(t)}〕${t}`));
  expect(bad, `${bad.length} 句`).toEqual([]);
  // 工作頁收著的補充：講合不合、現在不用準備什麼（以前叫 10 個月大的孩子「先做一個解決真實問題的小工具當作品；但要被錄用…」）
  await tool.selectOption('career');
  await settled(page, 'destiny');
  const master = dv.locator('#job-master');
  await master.locator('summary', { hasText: '看完整解讀' }).click();
  const know = master.locator('details').filter({ has: page.locator(':scope > summary', { hasText: /^大人先知道的事$/ }) });
  await know.locator(':scope > summary').click();
  await expect(know.locator('ul.reasons > li')).toHaveText([
    '「護理師」「律師／法務」對小芽都要多花力氣：不是不能做，是將來要比別人多花時間學。',
    '「AI 工程師」「律師／法務」都符合大人最在意的「收入」。',
    '怎麼入行是十幾年後的事：現在不用準備，也不用先選定，孩子喜歡的會一直變。',
  ]);
  await expect(dv.locator('select[aria-label="大人最在意的"]')).toHaveValue('income');
  await expect(dv.locator('#job-compare .opt-parts').first()).toContainText('大人在意的收入');
  // 開運佈置收起來的逐星建議：同一頁寫著水晶、植物、魚缸要放在孩子拿不到的地方，逐星就不能又叫人在地上擺（以前寫四支水養的富貴竹、魚缸、六帝錢）
  await tool.selectOption('fengshui');
  await settled(page, 'destiny');
  const stars = dv.locator('#fs-flying ul.reasons');
  await expect(stars.locator(':scope > li')).toHaveCount(8);
  await expect(stars).toContainText('圖畫書、玩具箱放這裡');
  await expect(stars).not.toContainText(/富貴竹|水養|魚缸|葫蘆|六帝錢|讀書、考試|升職/);
  // 時辰不確定：推時辰的兩條線索（測驗、結婚換工作這些大事）孩子都還沒有，只講去哪裡查（以前請爸媽「填三件確定年份的大事：結婚、生小孩、換工作」）
  await tool.selectOption('hours');
  await settled(page, 'destiny');
  await expect(dv.locator('#hours-guess')).toContainText('測驗和人生大事都要長大才有，現在排不出填寫的時間對不對。想確認，對一下出生證明上的幾點幾分。');
  await expect(dv.locator('#hours-clues, #guess-limits')).toHaveCount(0);
  await expect(dv.locator('#hours-help li')).toHaveCount(2);
  await expect(dv.locator('#hours-guess')).not.toContainText(/結婚|生小孩|換工作/);
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('學齡前（2027/1/2）：孩子就是「我的」（第一個填的就是孩子）——看畫面的是大人，全 App 叫孩子的名字，不把大人當孩子寫「你」；名字沒改過的叫「孩子」；匿名的圖卡寫「孩子」；不連外', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  // 以前「你」只看是不是 App 主人：第一個就填孩子的人，滿頁都是「現在多陪你玩」「小芽睡不好…」混著「你」
  const BABY = { ...SPROUT, id: ME.id, self: true, relation: '', fullName: '王小芽', bloodType: 'A' };
  const MAMA = { ...MOM, fullName: '林小美', bloodType: 'O', relation: 'parent', raw: { ...MOM.raw, year: 81, month: 3, day: 9, time: '14:30' } };
  const BRO = { ...ME, id: 'p-00000000000000a3', name: '小寶', fullName: '', self: false, relation: 'sibling', raw: { ...ME.raw, year: 109, month: 5, day: 5, time: '10:00' } };
  await seed(page, [BABY, MAMA, BRO]);
  await watchShare(page);
  await page.goto('/');
  const you = [];
  const look = async (where, root) => {
    const lines = await told(root);
    expect(lines.length, where).toBeGreaterThan(2);
    you.push(...lines.filter((t) => t.includes('你')).map((t) => `${where}：${t}`));
  };

  // 運勢三段：標題就是孩子的名字，老師說的字連引號裡都沒有「你」
  const title = page.locator('#view-today h2').first();
  for (const label of ['今天', '這個月', '今年']) {
    await span(page, label);
    await settled(page, 'today');
    await expect(title).toHaveText(`小芽的${label}`);
    await look(`運勢・${label}`, page.locator('#view-today'));
  }
  // 收著的推算過程由畫面層換名字：也換成孩子的名字
  await span(page, '今天');
  await openFold(page, 'today');
  await settled(page, 'today');
  await expect(page.locator('#fold-today')).toContainText('小芽');
  await expect(page.locator('#view-today')).not.toContainText('你');

  // 每個命盤工具（掌紋要先描線才有老師說的話）
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await expect(tool).toBeVisible();
  for (const [id, name] of await tool.locator('option').evaluateAll((os) => os.map((o) => [o.value, o.textContent]))) {
    if (id === 'palm') continue;
    await tool.selectOption(id);
    await settled(page, 'destiny');
    await look(name, dv);
  }
  expect(you, `${you.length} 句`).toEqual([]);

  // 看媽媽的「我需要的人」：孩子都不列入，主人自己也寫名字（以前對著看畫面的大人寫「你和小寶未滿 18 歲，不列進這五種人」）
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await tool.selectOption('people');
  await who.selectOption(MAMA.id);
  await expect(dv.locator('#people-kids')).toHaveText('未滿 18 歲的孩子不列入：小芽、小寶。');
  await who.selectOption(BABY.id);
  // 孩子自己那一頁：點名字打開的卡片放在整頁「你是看的人」的範圍裡，卡片自己還是要換成孩子的名字
  const roles = dv.locator('#people-roles');
  await roles.getByRole('button', { name: '媽媽' }).click();
  const inRoles = roles.getByRole('region', { name: '媽媽的卡片' });
  await expect(inRoles.getByRole('heading', { name: '反過來：對媽媽來說，小芽是「跟她個性相近、像朋友的孩子」' })).toBeVisible();
  await expect(inRoles).not.toContainText('你');

  // 家人關係：從孩子的命盤看媽媽，寫的是怎麼陪、怎麼帶（以前「從你的命盤看母親」，大人的相處功課）
  await tool.selectOption('family');
  await settled(page, 'destiny');
  const seen = dv.locator('h3', { hasText: '從小芽的命盤看母親' });
  await expect(seen).toHaveCount(1);
  expect(await seen.evaluate((el) => el.nextElementSibling.textContent)).not.toMatch(/你|界線|觀念|聚少離多|經營|強勢|主導|心結/);

  // 加到手機行事曆：標題寫是誰的，跳通知時爸媽才不會當成在提醒自己
  await tool.selectOption('liunian');
  await settled(page, 'destiny');
  const ics = dv.locator('#liunian-ics');
  await ics.locator('summary').click();
  await expect(ics.locator('.ics-count')).toHaveText(/共 \d+ 個提醒/);
  for (const k of ['水星逆行', '日食']) {
    const box = ics.locator('label.check', { hasText: k }).locator('input');
    if (await box.count() && await box.isEnabled()) await box.uncheck();
  }
  await ics.getByRole('button', { name: '分享檔案' }).click();
  await page.waitForFunction(() => window.__sent);
  const cal = (await page.evaluate(() => window.__sent[0].text())).replace(/\r\n /g, '');
  expect(cal).toContain('X-WR-CALNAME:星命玄境・小芽');
  const heads = [...cal.matchAll(/^SUMMARY:(.*)$/gm)].map((m) => m[1]);
  expect(heads.length).toBeGreaterThan(5);
  expect(heads.filter((t) => !t.includes('（小芽）'))).toEqual([]);

  // 一張圖看完：寫名字的寫「小芽」，匿名的寫「孩子」（以前匿名的對誰都寫「你」：「幫你把作息帶穩的人是最大的助力」）
  await tool.selectOption('reading');
  await settled(page, 'destiny');
  const drawn = () => page.evaluate(() => window.__drawn.join('').replace(/\s/g, ''));
  await dv.locator('#reading-overview').click();
  const sheet = page.locator('.sheet');
  await expect(sheet.locator('img.sheet-img')).toHaveCount(2);
  expect(await drawn()).toContain('小芽');
  expect(await drawn()).not.toContain('你');
  await page.evaluate(() => { window.__drawn.length = 0; });
  await sheet.getByRole('checkbox', { name: /^匿名/ }).check();
  await expect(sheet.locator('img.sheet-img')).toHaveCount(1);
  const anon = await drawn();
  expect(anon).toContain('孩子');
  expect(anon).not.toMatch(/你|小芽/);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // 其他圖卡的匿名版同一個叫法（以前寫「某人今天要守一點：作息照平常」）。匿名的勾選會記住，打開就是匿名的
  await tab(page, 'today');
  await settled(page, 'today');
  await page.evaluate(() => { window.__drawn.length = 0; });
  await page.locator('#today-hero').getByRole('button', { name: '存成圖卡' }).click();
  // 關掉的面板裡還留著上一張圖：要等面板打開，只數圖會馬上成立
  await expect(sheet).toBeVisible();
  expect(await drawn()).toContain('孩子今天');
  expect(await drawn()).not.toMatch(/你|小芽|某人/);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // 「我的」：星盤說明是大人怎麼帶（以前寫大人自己的個性和工作：「有毅力、能堅持，但不喜歡改變」「工作日顧事業」）；媽媽的卡片第一段和「反過來」都講給大人聽
  await tab(page, 'me');
  const mv = page.locator('#view-me');
  await settled(page, 'me');
  const el = mv.locator('details', { has: page.locator(':scope > summary', { hasText: '元素與模式' }) });
  await el.locator(':scope > summary').click();
  await expect(el.locator('ul.plain > li')).toHaveText([
    '最多的是風象、水象（各 4 個）：好奇、愛跟人互動，多陪著說話、念故事；感受細膩，大人的表情和語氣都看在眼裡。',
    '模式以固定為主（6 個）：喜歡照舊，換東西、換地方先讓孩子看過。',
  ]);
  const asp = mv.locator('details', { has: page.locator(':scope > summary', { hasText: '主要相位' }) });
  await asp.locator(':scope > summary').click();
  await expect(asp.locator('ul.plain')).not.toContainText(/你|工作|逼/);
  await mv.getByRole('button', { name: '她的卡片' }).click();
  const card = mv.getByRole('region', { name: '媽媽的卡片' });
  await expect(card.getByRole('heading', { name: '媽媽是「跟小芽一起玩的人」' })).toBeVisible();
  await expect(card).toContainText('讓她多跟孩子一起玩，玩什麼都有伴。');
  await expect(card).not.toContainText('你');

  // 占卜：解惑問事的是大人，不拿孩子的性別當預設；樂透寫清楚是誰未滿 18 歲
  await oracle(page, '解惑');
  await settled(page, 'oracle');
  await expect(page.locator('select[aria-label="問事的人"]')).toHaveValue('');
  await oracle(page, '樂透');
  await expect(page.locator('#lotto-young p.summary')).toHaveText('小芽未滿 18 歲，不看偏財走勢、不選幸運號碼：壓歲錢不是偏財，彩券也要滿 18 歲才能買。');

  // 配對不算孩子：說明用名字，兩格空著
  await oracle(page, '配對');
  await settled(page, 'oracle');
  const note = page.locator('#match-kid');
  await expect(note).toContainText('頁首選的是小芽，未滿 18 歲：配對講的是大人的感情，下面先空著。');
  await expect(note).not.toContainText('你');

  // 名字還是預設的「我」：寫「孩子」，不寫「我的今天」「我未滿 18 歲」
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('star.v1.people'));
    localStorage.setItem('star.v1.people', JSON.stringify(list.map((p) => (p.self ? { ...p, name: '我' } : p))));
  });
  await page.reload();
  await tab(page, 'today'); // 重新打開會停在上次的分頁
  await settled(page, 'today');
  await expect(title).toHaveText('孩子的今天');
  await look('運勢・今天', page.locator('#view-today'));
  expect(you).toEqual([]);
  await oracle(page, '配對');
  await expect(note).toContainText('頁首選的是孩子，未滿 18 歲');

  // 頁首選媽媽，名字沒改過的孩子也寫「孩子」：以前寫「媽媽帶我容易累」「先把我放在安全的地方」，看畫面的媽媽會讀成自己
  await tab(page, 'destiny');
  await who.selectOption(MAMA.id);
  await tool.selectOption('family');
  await settled(page, 'destiny');
  await expect(dv.locator('#family-master')).toContainText('媽媽帶孩子容易累');
  await expect(dv.locator('#family-master')).not.toContainText('我');
  await tool.selectOption('maya');
  await settled(page, 'destiny');
  await dv.locator('#maya-with').selectOption(BABY.id);
  const pair = dv.locator('section.master').filter({ has: page.getByRole('heading', { name: '老師怎麼看（合盤）' }) });
  await expect(pair.locator('.master-verdict')).toContainText('媽媽（黃太陽）和孩子（藍夜）');
  await expect(pair).not.toContainText(/和我|對我|我是/);
  await expect(dv.locator('#maya-pair .pair-row')).toContainText('孩子');
  await tool.selectOption('blood');
  await openFold(page, 'blood');
  await expect(dv.locator('#blood-others')).toContainText('孩子（A 型）');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第八輪（12/17）：人生時間軸、接下來 12 個月、八字流年細節、流年老師卡、運勢的今年照每一年的年紀講——6 歲的小寶講學習和相處、不叫他開車，81 歲的阿嬤講生活和家人；上班年紀照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-17T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5，6 歲）、小豆（2023/8/22，3 歲）、阿嬤（1945/2/2，81 歲）。
  // 改以前：小寶的時間軸每年寫「工作：適合學新技術…」「感情：…」，意外與出門安全「開車、騎車放慢」，
  // 流年老師卡「換跑道、談加薪、進修，排在今年」；阿嬤寫「工作：業務、接案、兼職機會多」「多關心家中長輩」；
  // 今年要注意對三歲的小豆寫「感情與伴侶」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const DOU = { id: 'p-99999999999999cc', name: '小豆', gender: '男', relation: 'child', createdAt: at, raw: raw(2023, 8, 22, '01:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, DOU, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  // 運勢的今年：做法照今年的年紀講（三歲的小豆沒有感情、開車、財運；2027-01-02 起學齡前講給照顧的大人聽，以前寫上下學、騎腳踏車），犯太歲照算
  await who.selectOption(DOU.id);
  await span(page, '今年');
  const story = page.locator('#today-hero .story-body');
  await expect(story.locator('.story-lead')).toHaveText('小豆今年好壞都有：順的照做，沒把握的先緩。');
  await expect(story.locator('p.story-p', { hasText: /^要小心/ }).locator('span')).toHaveText('今年破太歲，最要注意意外與出門安全、身體健康。過馬路抱好、牽好，坐車坐安全座椅；家裡的桌角、插座包好，窗邊、樓梯口擋好。身體要顧。作息固定、勤洗手，不舒服就看醫生。');
  await expect(story).not.toContainText(/感情|伴侶|開車|財運|投資/);
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await who.selectOption(BAO.id);
  await tool.selectOption('liunian');
  // 流年老師卡（textContent 連收起來的完整解讀一起比；斷語前面有等級徽章）：判斷照算（八字看要守、紫微看順，今年沖太歲），做法是六歲孩子的事
  const master = dv.locator('section.card.master').first();
  await expect(master.locator('.master-verdict')).toContainText('2026（6 歲）丙午年，小寶好壞都有：順的事照做，沒把握的先跟家人商量。');
  await expect(master).toContainText('順的事照做；搬家、轉學這類大事先和家人商量。');
  await expect(master).toContainText('比賽、考試、才藝發表，排在這段。');
  await expect(master).not.toContainText(/換跑道|談加薪|進修|面試|簽約|提案|看房|買房|結婚|換工作/);
  await openFold(page, 'liunian');
  const life = dv.locator('section.card.feature', { hasText: '小寶的人生時間軸' });
  await expect(life.locator('p.muted.small', { hasText: '點年份看' })).toHaveText('點年份看那一年可能遇到的事（學習、相處）和建議。');
  const y2026 = life.locator('details.ly').first();
  await y2026.locator(':scope > summary').click();
  await expect(y2026.locator('.ly-advice')).toHaveText('好壞都有：順的事照做，沒把握的先跟家人商量。');
  await expect(y2026.locator('ul.reasons > li', { hasText: '學習：' })).toContainText('學習：適合學新東西、鑽研有興趣的題目；想法多，成績不一定馬上看得到。');
  await expect(y2026.locator('ul.reasons > li', { hasText: '相處：' })).toContainText('相處：想獨處、話變少，家人多陪伴、多聊天。');
  await expect(y2026.locator('.ly-focus li').first()).toContainText('意外與出門安全：上下學、過馬路、騎腳踏車多留意，大人多陪同；運動、爬高、玩耍多留意。');
  await expect(y2026.locator('.ly-focus .focus-note')).toContainText('提醒上下學、過馬路留意是現代生活的套用');
  // 十年都是孩子：沒有工作、財務、感情三行，不叫他開車
  await expect(life).not.toContainText(/工作：|財務：|感情：|開車|談加薪|換跑道|伴侶|家中長輩/);
  // 接下來 12 個月：孩子的流月、水星逆行講孩子的事；說明不叫孩子避開簽約
  const months = dv.locator('#life-months');
  await expect(months.locator('ol.months > li').first()).toContainText('食神月：才藝、玩樂與表達');
  await expect(months).toContainText('作業和要帶的東西多檢查');
  await expect(months.locator('p.hint')).toContainText('出遠門、搬家這類安排可以避開或多準備');
  await expect(months).not.toContainText(/合約|簽約|伴侶|感情/);
  // 八字流年細節（近 5 年）：十神那一句、各柱管的事、干支喜忌那一句是孩子的
  const ln = dv.locator('#life-liunian');
  await expect(ln.locator('ol.liunian > li').first()).toContainText('想像力豐富、愛鑽研，適合學新東西；留意想太多或孤單感。');
  await expect(ln.locator('ol.liunian > li').first()).toContainText('家庭長輩與大環境方面變動與拉扯');
  await expect(ln.locator('ol.liunian > li').first()).toContainText('天干、地支都是忌神：壓力大的一段，作息顧好、注意安全，家人多陪伴。');
  // 只看各年的內容：卡片底下的名詞白話是名詞本身的定義（劫財「代表競爭者、合夥人」），不是對孩子的建議
  await expect(ln.locator('ol.liunian')).not.toContainText(/工作|伴侶|投資|合夥/);
  // 阿嬤（81 歲）：生活、財務、家人；天剋地沖叫她和家人商量；老師卡講長輩做得到的事
  await who.selectOption(GRAN.id);
  await expect(master.locator('.master-verdict')).toContainText('2026（81 歲）丙午年是阿嬤要用心的一年：提早準備、穩住不冒進，就能平安過。');
  await expect(master).toContainText('出遊、聚會、辦重要的事，排在這段。');
  await expect(master).not.toContainText(/換跑道|談加薪|面試|提案|換工作/);
  await openFold(page, 'liunian');
  const glife = dv.locator('section.card.feature', { hasText: '阿嬤的人生時間軸' });
  await expect(glife.locator('p.muted.small', { hasText: '點年份看' })).toHaveText('點年份看那一年可能遇到的事（生活、財務、家人）和建議。');
  const g2026 = glife.locator('details.ly').first();
  await g2026.locator(':scope > summary').click();
  await expect(g2026.locator('.ly-advice')).toHaveText('要注意：變動或壓力比較多，重大決定和家人商量，健康與積蓄留點緩衝。');
  await expect(g2026.locator('ul.reasons > li', { hasText: '生活：' })).toContainText('生活：朋友、聚會、活動多，人脈活絡。');
  await expect(g2026.locator('ul.reasons > li', { hasText: '家人：' })).toContainText('家人：社交活躍，和家人、朋友來往熱絡。');
  await expect(glife.locator('details.ly').nth(4)).toContainText('子女晚輩與規劃方面變動大，重大決定和家人商量。');
  await expect(glife).not.toContainText(/工作：|感情：|業務|接案|談加薪|換跑道|家中長輩/);
  // 看自己（36 歲）照原本的說法
  await who.selectOption(ME.id);
  await openFold(page, 'liunian');
  const mlife = dv.locator('section.card.feature', { hasText: '的人生時間軸' });
  await expect(mlife.locator('p.muted.small', { hasText: '點年份看' })).toHaveText('點年份看那一年可能遇到的事（工作、財務、感情）和建議。');
  await expect(mlife.locator('details.ly').first()).toContainText('工作：');
  await expect(dv.locator('#life-months p.hint')).toContainText('重要的決定和簽約可以避開或多準備');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第九輪（12/17）：八字格局照年紀講——6 歲的小寶講天生的樣子、長大往哪走，格局卡不寫祖業、合夥；81 歲的阿嬤講晚年照這個長處過，格局卡不寫上司、體制；斷語不跟孩子講金錢、不跟長輩講長輩的支持；上班年紀照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-17T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：「我」王小明（偏印格）、孩子小寶（2020/5/5 10:00，6 歲，建祿格、格局有缺口）、阿嬤（1945/2/2 07:00，81 歲，正官格）。
  // 改以前小寶的老師卡寫「主軸是靠自己、白手起家，但有缺口／先把一兩個強項做深」「最需要「水」——資源、金錢和實際成果」，
  // 格局卡「祖業與長輩的幫助通常不多」「朋友借錢、合夥分利」；阿嬤「往「名分、規矩與責任」的方向發展，最順手」
  // 「最需要「金」——貴人、學習和長輩的支持」，格局卡「容易得到上司和制度的信任；適合在體制裡一步步往上」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, GRAN]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await who.selectOption(BAO.id);
  await tool.selectOption('bazi');
  // 老師卡（textContent 連收起來的完整解讀一起比）：斷語前面有等級徽章，用 toContainText
  const master = dv.locator('section.card.master').first();
  await expect(master.locator('.master-verdict')).toContainText('小寶的命要靠後天補：戊土像高山、能量足，最需要「水」（三種取法一致）——資源和看得到的成果。');
  await expect(master).toContainText('天生有主見、自己的事自己來，但有缺口');
  await expect(master).toContainText('先把一兩樣拿手的學紮實，缺的靠環境和家人的引導慢慢補。');
  await expect(master).toContainText('大運走到喜用的十年是發揮期，多學多試；走到忌神的十年把身體和讀書的底子顧好。');
  await expect(master).not.toContainText(/白手起家，但有缺口|先把一兩個強項做深，再用後天的環境補缺口|以守成、學習為主|資源、金錢和實際成果/);
  // 格局卡收在「看推算過程」裡
  await openFold(page, 'bazi');
  const gj = dv.locator('#bazi-geju');
  await expect(gj.locator('.seal')).toHaveText('建祿格');
  await expect(gj).toContainText('從小自尊心強、有主見，自己的事自己來；能吃苦、肯練習，長大憑本事打天下');
  await expect(gj.locator('ul.plain > li').first()).toHaveText('將來適合：自己能掌握節奏的工作：專業技術、業務、創業、主管。');
  await expect(gj.locator('ul.plain > li').nth(1)).toHaveText('要小心：比劫已經很旺，怕再遇到比劫（同學朋友來分、來比），零用錢和東西要分清楚。');
  await expect(gj).not.toContainText(/祖業與長輩的幫助通常不多|朋友借錢、合夥分利/);
  // 阿嬤（81 歲）：晚年照這個長處過；格局卡講晚年的樣子
  await who.selectOption(GRAN.id);
  await expect(master.locator('.master-verdict')).toContainText('最需要「金」（取法不同，把握低）——貴人、學習和家人的照顧。');
  await expect(master).toContainText('主軸是名分、規矩與責任，先天條件好');
  await expect(master).toContainText('晚年照這個長處過日子：守信用、按部就班，家人晚輩信得過。');
  await expect(master).not.toContainText(/往「名分、規矩與責任」的方向發展|貴人、學習和長輩的支持/);
  await expect(gj.locator('.seal')).toHaveText('正官格');
  await expect(gj).toContainText('月令是正官：一生的主軸在「名分與責任」。重紀律、守信用，做事按部就班，靠信用累積人望；晚年說話有分量。');
  await expect(gj.locator('ul.plain > li').first()).toHaveText(/^這一型適合的工作：公職、大企業/);
  await expect(gj.locator('ul.plain > li').nth(1)).toHaveText('要小心：最怕「傷官見官」：話說太重、和人硬碰硬，會傷了累積一輩子的人望；有不同的意見好好說。');
  await expect(gj).not.toContainText(/容易得到上司和制度的信任|在體制裡一步步往上|說話衝撞上司/);
  // 看自己（36 歲）照原本的說法
  await who.selectOption(ME.id);
  await expect(master.locator('.master-verdict')).toContainText('最需要「火」（三種取法一致）——資源、金錢和實際成果。');
  await expect(master).toContainText('往「專精、偏門學問與獨到見解」的方向發展，最順手。');
  await expect(gj.locator('.seal')).toHaveText('偏印格');
  await expect(gj).toContainText('思考和一般人不同，適合鑽研冷門或高門檻的技術');
  await expect(gj.locator('ul.plain > li').first()).toHaveText(/^適合：研究、技術專家/);
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第十輪（12/22）：老師說今天和老師卡照年紀講——6 歲的小寶沖生肖講出遠門改期、吉時見老師長輩、不講財運，81 歲的阿嬤吉時講處理錢的事、財運講穩；上班年紀照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-22T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲，屬鼠：12/22 庚午日沖他的生肖）、阿嬤（1945/2/2 07:00，81 歲，屬猴）。
  // 改以前小寶的老師說今天寫「簽約、提案、告白能改期就改期」「談事情、見客戶往西北（喜神方）去」「偏財普通，把力氣放在本業與正財上」
  // 「重要決定與簽約能緩就緩」，老師卡「出門前把行程再確認一次，開車騎車放慢」「聚餐、創作排今天」「送件、簽約、拜訪排今天」；
  // 阿嬤也是「宜談錢、求財」「本業與正財」「談事情、見客戶」「約人、談合作」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const hero = page.locator('#today-hero');
  const story = hero.locator('.story-body');
  const para = (k) => story.locator('p.story-p', { has: page.locator('b.story-k', { hasText: new RegExp(`^${k}$`) }) }).locator('span');
  const master = page.locator('#view-today section.card.master');
  await who.selectOption(BAO.id);
  await expect(hero.locator('h2')).toHaveText('小寶的今天');
  await expect(story.locator('.story-lead')).toHaveText('小寶今天好壞都有：順的事照做，重要的決定隔一晚再定。');
  // 段落照生活的面向分（V2 第 4 輪），小標跟著年紀：孩子是學業、人緣，不講財運
  await expect(para('學業')).toHaveText('今天做事順手、省力；有人幫忙，學得快。想學的東西今天開口問。');
  await expect(para('人緣')).toHaveText('人緣好、有口福。畫畫、唱歌、做手作排今天，想法說出來。');
  await expect(para('要小心')).toHaveText('沖生肖，大事宜緩不宜急。出遠門、新的安排能改期就改期；改不了，挑今天的吉時 15:00–16:59、17:00–18:59 辦。');
  // 沖他生肖的日子不說「黃道吉日」；喜神、財神方位和時段放在一起
  await expect(para('時機')).toHaveText('15:00–16:59 宜見老師、長輩。11:00–12:59 沖小寶的生肖，重要的事避開。今天喜神在西北、財神在正東，出門、出遊往這兩邊去。');
  // 零用錢不是偏財：孩子不講財運
  await expect(para('財運')).toHaveCount(0);
  await expect(story).not.toContainText(/簽約|提案|告白|談事情、見客戶|本業與正財|談錢|開車/);
  // 老師卡收在「看推算過程」裡（textContent 連收起來的為什麼一起比）：好壞照算，化解和做法是孩子做得到的事
  await openFold(page, 'today');
  await expect(master).toContainText('出門前把東西再確認一次，上下學、過馬路多留意，大人多陪同。');
  await expect(master).toContainText('畫畫、唱歌、做手作排今天，想法說出來。');
  // 沖生肖那天老師卡也不放「黃道吉日，宜辦事」（以前同一張卡一邊叫人改期、一邊寫「報名、出遊、拜訪親友排今天」）
  await expect(master).not.toContainText('黃道吉日');
  await expect(master).not.toContainText('報名、出遊、拜訪親友排今天');
  await expect(master).toContainText('今天喜神在西北、財神在正東：出門、出遊往這兩個方位去（民俗說法）。');
  await expect(master).not.toContainText(/簽約|提案|告白|開車騎車|聚餐|送件|談事情、見客戶/);
  // 阿嬤（81 歲）：吉時講處理錢的事，財運講穩，方位講出門走走、拜訪親友
  await who.selectOption(GRAN.id);
  await expect(hero.locator('h2')).toHaveText('阿嬤的今天');
  await expect(para('辦事')).toHaveText('今天做事順手、省力；想法多，宜研究、獨處。查資料、做規劃；想太多時先動手做一小步。');
  await expect(para('時機')).toHaveText('今天是黃道吉日（大家都一樣）。11:00–12:59、15:00–18:59 宜處理錢的事。今天喜神在西北、財神在正東，出門走走、拜訪親友往這兩邊去。');
  await expect(para('財運')).toHaveText('有小確幸的機會，見好就收。');
  await expect(master).toContainText('約朋友、請人幫忙，排今天。');
  await expect(master).toContainText('辦手續、拜訪親友排今天。');
  await expect(master).toContainText('今天喜神在西北、財神在正東：出門走走、拜訪親友往這兩個方位去（民俗說法）。');
  await expect(story).not.toContainText(/談錢、求財|本業與正財|談事情、見客戶/);
  await expect(master).not.toContainText(/送件|談合作|談事情、見客戶/);
  // 看自己（36 歲）照原本的說法
  await who.selectOption(ME.id);
  await expect(para('工作')).toHaveText('想法多，宜研究、獨處。查資料、做規劃；想太多時先動手做一小步。');
  await expect(para('財運')).toHaveText('不適合賭運氣：大額投資、借貸、博弈都先緩一緩，錢放在穩的地方。');
  await expect(para('感情與人際')).toHaveText('人緣好，宜約會、聚會，但防情緒起伏、和親近的人拌嘴。和另一半、家人說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。');
  await expect(para('要小心')).toHaveText('今天做事費力、易累；防被誤會，話要講清楚。重要的事排在精神最好的時段，做完再檢查一次。');
  await expect(para('時機')).toHaveText('今天是黃道吉日（大家都一樣）。11:00–12:59、15:00–18:59 宜談錢、求財。今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。');
  // 沒有明顯好壞的面向不湊話；這三段都有話講就不放「其他」
  await expect(para('其他')).toHaveCount(0);
  // 這天是「偏守」，第一句寫「新的事緩一緩」：黃道吉日那一點不再叫人「送件、簽約、拜訪排今天」
  await expect(master).toContainText('早就說定的事排今天，新的決定不急。');
  await expect(master).not.toContainText('送件、簽約、拜訪排今天');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第十一輪（2027/1/9）：這個月、今年的老師說照年紀講——6 歲的小寶講學業、人緣，81 歲的阿嬤講辦事；挑的日子照他自己的盤，做什麼照年紀；行運跟著換；上班年紀照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-09T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-22T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲）、阿嬤（1945/2/2 07:00，81 歲）。
  // 時運還在的時候，小寶的老師說寫過「提案、爭取升遷、談合作，就趁現在」「大額消費、投資、借貸、作保都先緩一緩」，
  // 阿嬤寫過「告白、約會、求婚，趁這段時間」「重要的提案、面試、談判，挑運勢比較順的日子再談」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const hero = page.locator('#today-hero');
  const story = hero.locator('.story-body');
  const para = (k) => story.locator('p.story-p', { has: page.locator('b.story-k', { hasText: new RegExp(`^${k}$`) }) }).locator('span');
  const transits = page.locator('#my-transits');
  await who.selectOption(BAO.id);
  await span(page, '這個月');
  await expect(hero.locator('h2')).toHaveText('小寶的這個月');
  await expect(story.locator('.story-lead')).toHaveText('小寶這個月好壞都有：順的事照做，沒把握的先跟家人商量。');
  await expect(para('人緣')).toHaveText('說話直，防和老師、同學頂嘴；防和同學鬧彆扭。生氣時先停十秒再開口。');
  await expect(para('其他')).toHaveText('學業沒有明顯的好壞，照平常過。');
  await expect(para('時機')).toHaveText('1/13（三）、2/1（一）最順，比賽、出遊排這幾天；1/16（六）、1/28（四）要守，行程排鬆一點。');
  await expect(story).not.toContainText(/告白|約會|求婚|提案|面試|談判|升遷|投資|借貸|作保|簽約|事業|工作|財運|感情/);
  await span(page, '今年');
  // 1 月到立春前：國曆已經是新的一年，運還沒換，第一格就是 2027 年、寫明從哪天開始
  await expect(hero.locator('p.warn')).toHaveText('2027 年的運從 2/4 立春開始；在那之前還是 2026 年的運。');
  await expect(para('學業')).toHaveText('讀書要多花力氣。每天複習一點，自己動手做。');
  await expect(para('要小心')).toHaveText('今年害太歲，最要注意生活變動。搬家、轉學這類大事先說清楚，給時間適應，不要一次到位。零用錢要有計畫。壓歲錢先存一部分，不跟同學借錢。');
  await expect(para('時機')).toHaveText('國曆 3/6–4/4、11/7–12/6 最順，比賽、學新東西排這段時間；6/6–7/6、7/7–8/7 要守，轉學、搬家這類大變動避開。');
  // 推算過程的行運也照他的年紀叫名字
  await openFold(page, 'year');
  await expect(transits).toContainText('學業、表現和將來的方向方面：責任變重、壓力變大，是重新整理、定規矩的時候。');
  await expect(transits).toContainText('人緣、喜好和零用錢方面：容易樂觀過頭、承諾太多，計畫要落地。');
  await expect(transits).not.toContainText(/事業、名聲|感情/);
  // 阿嬤（81 歲）：講辦事、和家人；大事先和家人商量
  await who.selectOption(GRAN.id);
  await expect(hero.locator('h2')).toHaveText('阿嬤的今年');
  await expect(story.locator('.story-lead')).toHaveText('阿嬤今年要守一點：大決定先和家人商量，身體顧好。');
  await expect(para('辦事')).toHaveText('手上的事順，但多波折。答應的事寫下來、多確認一次。');
  await expect(para('財運')).toHaveText('手頭寬裕，但開銷和人情往來變多。照計畫花用，大筆支出先和家人商量。');
  await expect(para('時機')).toHaveText('國曆 11/7–12/6、12/7–1/5 最順，出遊、要辦的大事排這段時間；6/6–7/6、7/7–8/7 要守，大決定避開。');
  await openFold(page, 'year');
  await expect(transits).toContainText('情緒、家庭和安全感方面：容易看不清、被誤導，簽名、付錢前先問過家人，留意詐騙。');
  await span(page, '這個月');
  await expect(para('感情與人際')).toHaveText('親友幫得上忙。多和老朋友聚聚。');
  await expect(para('要小心')).toHaveText('防和子女、晚輩起摩擦。多聽、少下指令，有話好好說。');
  await expect(para('時機')).toHaveText('1/12（二）、1/31（日）最順，要辦的事排這幾天；1/16（六）、1/28（四）要守，大筆的錢先不動。');
  await expect(story).not.toContainText(/告白|約會|求婚|提案|面試|談判|升遷|事業/);
  // 看自己（36 歲）照上班年紀
  await who.selectOption(ME.id);
  await expect(hero.locator('h2')).toHaveText('這個月的運勢');
  await expect(hero.locator('.verdict')).toHaveText('平八字、紫微都沒有明顯的好壞');
  await expect(para('工作')).toHaveText('進修、考試要多花力氣。別人幫得上的有限，自己按部就班準備。');
  await expect(para('感情與人際')).toHaveText('人緣好，談事、合作都順；感情順。單身多參加聚會，有伴的談談未來。');
  await expect(para('時機')).toHaveText('1/26（二）、1/27（三）最順，重要的事排這幾天；1/11（一）、2/1（一）要守，不做重大決定。');
  await span(page, '今年');
  await expect(para('財運')).toHaveText('收入穩，努力有回報；進帳順。談加薪、整理理財計畫，以固定的收入為主。');
  await openFold(page, 'year');
  await expect(transits).toContainText('事業、名聲和人生方向方面：突然的變化多，會想打破原本的框架。');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第十二輪（2027/1/30）：今天的推算過程和挑日子的近期提醒、農民曆時辰照年紀講——6 歲的小寶吉時見老師長輩、不放偏財卡、提醒講學業和零用錢，81 歲的阿嬤吉時講處理錢的事、財運講穩；上班年紀照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-30T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-22T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲，屬鼠）、阿嬤（1945/2/2 07:00，81 歲，屬猴）。
  // 改以前小寶的吉時表寫「好時段：13:00–14:59（談錢、求財）」、13:00 那格「適合談錢、求財、見重要的人（面試、客戶、主管）、談感情、婚事」，
  // 偏財卡「不適合賭運氣：大額投資、借貸、博弈都先緩一緩」，分數依據「容易衝動花錢或起爭執」，近期重點「金星管感情、人緣、美感與花錢」
  // 「對你是「偏財」月：機會財與人脈帶來收入的機會增加，投資理財記得設停損」；阿嬤也是「（談錢、求財）」「把力氣放在本業與正財上」
  // 「同儕與朋友的力量變強，適合合作…權責要先講清楚」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const hero = page.locator('#today-hero');
  const hours = page.locator('#today-hours');
  const sides = page.locator('#today-sides');
  const story = hero.locator('.story-body');
  // 點一個時段看「適合做什麼」；換人後整頁重畫，點到舊的格子就重點一次
  const slotSays = (root, start, text) => expect(async () => {
    await root.locator(`button.hour[aria-label^="${start} 到 "]`).click();
    await expect(root.locator('.hour-detail p').first()).toHaveText(text, { timeout: 1000 });
  }).toPass();
  await who.selectOption(BAO.id);
  await expect(hero.locator('h2')).toHaveText('小寶的今天');
  await openFold(page, 'today');
  await expect(hours.locator('ul.reasons li')).toHaveText(['好時段：13:00–14:59（見老師、長輩）、17:00–18:59（見老師、長輩）。', '避開：11:00–12:59（沖小寶的生肖）。']);
  await slotSays(hours, '13:00', '適合見老師、長輩。');
  // 零用錢不是偏財，彩券未滿 18 歲也不能買：孩子不放偏財卡
  await expect(page.locator('#today-luck')).toHaveCount(0);
  // 各系統怎麼看：沖生肖、流日數照孩子的講法；主卡沒有明顯好壞的面向照實寫，不湊話
  await expect(sides.locator('li').first()).toHaveText('八字順的有地支屬金（喜用）；要小心的有天干屬土（忌神）。加減後好壞參半。');
  await expect(sides).toContainText('流日數 7：適合研究、思考，不宜冒險。');
  await expect(story.locator('p.story-p', { hasText: /^其他/ })).toHaveText('其他學業沒有明顯的好壞，照平常過。');
  // 格子下面的「傳統宜：見貴、求財…」是農民曆原文，標題旁的名詞白話是共用解釋，都不換，所以只比提醒本身
  const ADULT = /談錢|求財|簽約|投資|本業與正財|花錢|文件與交通|面試|客戶|主管|婚事|進修/;
  await expect(hours.locator('ul.reasons')).not.toContainText(ADULT);
  await expect(story).not.toContainText(ADULT);
  // 挑日子的近期提醒和農民曆的時辰：同一套孩子的講法（農民曆宜忌和「傳統宜」是原文，不換）
  await openFold(page, 'pick');
  const remind = page.locator('#reminders');
  const almanac = page.locator('#almanac');
  // 先列 6 則，其他按「顯示全部」
  const showAll = remind.getByRole('button', { name: /^顯示全部 \d+ 則$/ });
  await expect(remind.locator('ol.timeline li')).toHaveCount(6);
  await showAll.click();
  await expect(remind).toContainText('水星管溝通、學習與交通。接下來它在小寶的第 11 宮');
  await expect(remind).toContainText('金星管人緣、喜好、美感與零用錢。接下來它在小寶的第 9 宮，遠行、學習、信念這方面的事會比較有動靜。');
  await expect(remind).toContainText('對小寶是「偏財」月：興趣和活動變多，人緣好；什麼都想試，挑一兩樣專心學。');
  await expect(remind.locator('ol.timeline')).not.toContainText(ADULT);
  await slotSays(almanac, '13:00', '適合見老師、長輩。');
  // 阿嬤（81 歲）：流月講親友來往，時辰講處理錢的事、拜訪親友
  await who.selectOption(GRAN.id);
  await expect(hero.locator('h2')).toHaveText('阿嬤的今天');
  await openFold(page, 'pick');
  await showAll.click();
  await expect(remind).toContainText('對阿嬤是「比肩」月：親友之間的來往變多，各有主見，借錢、分攤的事先講清楚。');
  await expect(remind).not.toContainText('同儕與朋友的力量變強');
  await slotSays(almanac, '13:00', '適合處理錢的事、見重要的人、拜訪親友、辦喜事。');
  // 看自己（36 歲）照原本的說法
  await who.selectOption(ME.id);
  await expect(hero.locator('h2')).toHaveText(/，小明$/);
  await openFold(page, 'pick');
  await showAll.click();
  await expect(remind).toContainText('水星管溝通、學習、文件與交通。接下來它在你的第 8 宮');
  await expect(remind).toContainText('對你是「比肩」月：同儕與朋友的力量變強，適合合作，但各有主見，權責要先講清楚。');
  await slotSays(almanac, '13:00', '適合談錢、求財、見重要的人（面試、客戶、主管）、談感情、婚事。');
  await expect(remind).toContainText('金星管感情、人緣、美感與花錢。接下來它在你的第 6 宮，工作、健康這方面的事會比較有動靜。');
  await expect(remind).toContainText('這天沖你的生肖（屬馬），重要決定與簽約能緩就緩。');
  await openFold(page, 'today');
  await expect(hours.locator('ul.reasons li')).toHaveText(['好時段：11:00–12:59（談錢、求財）、13:00–14:59（談錢、求財）、17:00–18:59（談錢、求財）。']);
  await expect(page.locator('#today-luck p.summary')).toHaveText('不適合賭運氣：大額投資、借貸、博弈都先緩一緩，錢放在穩的地方。');
  // 阿嬤的今天：吉時、偏財、要小心
  await who.selectOption(GRAN.id);
  await expect(hero.locator('h2')).toHaveText('阿嬤的今天');
  await openFold(page, 'today');
  await expect(hours.locator('ul.reasons li')).toHaveText(['好時段：11:00–12:59（處理錢的事）、13:00–14:59（處理錢的事）、17:00–18:59（處理錢的事）。']);
  await expect(page.locator('#today-luck p.summary')).toHaveText('偏財普通，錢放在穩的地方就好。');
  await expect(story.locator('p.story-p', { hasText: /^辦事/ }).locator('span')).toHaveText('宜照規矩辦正事。要辦的手續、申請排今天，照流程走。');
  await expect(story).not.toContainText(/談錢|求財|投資|主管/);
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('看孩子第十三輪（2026/12/24）：擇日的選項、日子改不了、和日支相合的那一句照年紀講；占卜樂透看孩子不給號碼、看別人寫名字——6 歲的小寶挑考試入學、相合講跟人相處，81 歲的阿嬤沒有面試約會、偏財講穩；上班年紀照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-22T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲）、阿嬤（1945/2/2 07:00，81 歲）、媽媽（1962/11/20，64 歲）。
  // 改以前小寶的擇日第一個選項是「求財、投資理財」，還列簽約開業、面試、約會告白、訂婚結婚；「日子改不了怎麼辦」寫
  // 「最關鍵的那一步（簽名、出發、開幕、遞件）」「文件再看一次」；07:00 那格寫「這個時辰和小寶的日支相合，談事情更順」；
  // 占卜的樂透給小寶一組今日號碼、偏財走勢；看阿嬤、媽媽時寫「這是你今天固定的幸運號碼」「你的喜用五行是…」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, GRAN, MOM]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const hero = page.locator('#today-hero');
  const hours = page.locator('#today-hours');
  const slotSays = (root, start, text) => expect(async () => {
    await root.locator(`button.hour[aria-label^="${start} 到 "]`).click();
    await expect(root.locator('.hour-detail p').first()).toHaveText(text, { timeout: 1000 });
  }).toPass();
  await who.selectOption(BAO.id);
  await expect(hero.locator('h2')).toHaveText('小寶的今天');
  await openFold(page, 'today');
  // 和日支相合的吉時：宜的事全是大人的（07:00）或本來就有孩子的事（09:00），後面那一句都講跟人相處
  await slotSays(hours, '07:00', '吉時，適合處理重要的事。這個時辰和小寶的日支相合，跟人相處比較順。');
  await slotSays(hours, '09:00', '適合出門。這個時辰和小寶的日支相合，跟人相處比較順。');
  await expect(page.locator('#today-sides li').first()).toHaveText('八字順的有天干屬水（喜用）、地支屬金（喜用）、生肖半合。加減後看順。');
  await expect(hero.locator('.story-body')).not.toContainText('談事情');
  // 挑日子：孩子只列孩子的事，預設第一項（存的「求財」不改，換回自己還是原本選的）；日子改不了講出發、報到和要帶的東西
  await openFold(page, 'pick');
  const choose = page.locator('#choose-day');
  const what = choose.getByRole('combobox', { name: '想做的事' });
  const steps = choose.locator('ol.plan li');
  await expect(what.locator('option')).toHaveText(['考試、入學、學才藝', '出遊、遠行', '見朋友、拜訪親友', '剪頭髮', '看醫生、手術', '搬家、入厝', '拜拜、祈福']);
  await expect(what).toHaveValue('study');
  await expect(choose.locator('ol.pairs li')).toHaveCount(5);
  await expect(choose.locator('ol.pairs li').first()).toHaveText('1/6（三）・流日是小寶的「正官」，對這件事有利、小寶的這一天「順」：八字、占星都看順79');
  await expect(choose.locator('ol.pairs li').nth(1)).toContainText('1/1（五）・農民曆宜「入學」、這天和小寶的生肖、日支相合');
  await expect(choose).toContainText('30 天裡有 9 天是小寶自己要守的日子，沒有列進推薦');
  await expect(steps.nth(0)).toHaveText('最關鍵的那一步（出發、報到、搬進去）挑當天的吉時辦：看「農民曆與時辰吉凶」那一天的吉時，避開沖小寶生肖的時段。');
  await expect(steps.nth(2)).toHaveText('能控制的事先做好：要帶的東西前一晚準備好、行程多留時間、睡飽。');
  await expect(choose.locator('ol.plan')).not.toContainText(/簽名|開幕|遞件|文件/);
  // 阿嬤：沒有面試、約會，錢的事講處理錢、簽約講辦手續；日子改不了不寫開幕
  await who.selectOption(GRAN.id);
  await expect(hero.locator('h2')).toHaveText('阿嬤的今天');
  await openFold(page, 'pick');
  await expect(what.locator('option')).toHaveText(['處理錢的事、理財', '簽約、辦手續', '見面、找人商量', '訂婚、結婚', '搬家、入厝', '出遊、旅行', '上課、學新東西', '看醫生、手術', '裝修、動工', '剪髮、美容', '拜拜、祈福']);
  await expect(what).toHaveValue('money');
  await expect(steps.nth(0)).toContainText('（簽名、出發、辦手續）');
  await expect(choose.locator('ol.plan')).not.toContainText('開幕');
  // 看自己（36 歲）照原本的 13 項和原句
  await who.selectOption(ME.id);
  await expect(hero.locator('h2')).toHaveText(/，小明$/);
  await openFold(page, 'pick');
  await expect(what.locator('option')).toHaveCount(13);
  await expect(what).toHaveValue('money');
  await expect(what.locator('option:checked')).toHaveText('求財、投資理財');
  await expect(steps.nth(0)).toContainText('（簽名、出發、開幕、遞件）');
  await openFold(page, 'today');
  await slotSays(hours, '07:00', '適合談錢、求財、開張、簽約、交易、買賣。這個時辰和你的日支相合，談事情更順。');
  // 占卜的樂透看孩子：不算偏財走勢、不給號碼，說為什麼；按「看我的號碼」全 App 換回自己
  await who.selectOption(BAO.id);
  await oracle(page, '樂透');
  const lv = page.locator('#oracle-lotto');
  const young = lv.locator('#lotto-young');
  // 號碼依據（「號碼怎麼選的」）；偏財走勢的「…的依據」也是 ul.reasons
  const numWhy = lv.locator('#lotto-how ul.reasons');
  await expect(young.locator('p.summary')).toHaveText('小寶未滿 18 歲，不看偏財走勢、不選幸運號碼：零用錢不是偏財，彩券也要滿 18 歲才能買。');
  await expect(lv.locator('.balls')).toHaveCount(0);
  await expect(lv.locator('ol.days')).toHaveCount(0);
  await expect(lv.locator('#lotto-master')).toHaveCount(0);
  await expect(lv).not.toContainText(/副業、投資機會|今日號碼/);
  await young.getByRole('button', { name: '看我的號碼' }).click();
  await expect(who).toHaveValue(ME.id);
  await expect(young).toHaveCount(0);
  await expect(lv.locator('.balls')).toHaveCount(1);
  await expect(lv).toContainText('這是你今天固定的幸運號碼，重新整理也不會變。');
  await expect(numWhy).toContainText('你的喜用五行是「火」');
  // 看阿嬤、媽媽：號碼和依據是她們的命盤，「你」換成名字；阿嬤的偏財建議不講本業與正財
  await who.selectOption(GRAN.id);
  await expect(lv.locator('#lotto-days p.summary')).toHaveText('有小確幸的機會，見好就收。');
  await expect(lv).toContainText('這是阿嬤今天固定的幸運號碼，重新整理也不會變。');
  // 老師的話也照長輩講：不叫八十歲的人請款、接案，「你」換成名字
  const lotto = lv.locator('#lotto-master');
  await expect(lotto.locator('.sum-claim')).toHaveCount(3);
  // 只查老師的話；標題旁的「名詞白話」是名詞定義（偏財的例子有「副業」），不分年紀
  for (const part of ['.master-verdict', 'ol.master-sum', '.master-close', 'details.master-full']) {
    await expect(lotto.locator(part)).not.toContainText(/副業|本業|正職|求財|請的款|接一件/);
    await expect(lotto.locator(part)).not.toContainText('你');
  }
  await expect(numWhy).toContainText('阿嬤的喜用五行是「金」');
  await expect(lv).toContainText('依阿嬤的幸運五行');
  // 第十四輪：偏財走勢的依據也照長輩講（以前阿嬤寫「合作的帳要算清楚」「主要還是靠正職與累積」，
  // 媽媽寫「意外之財、投資與副業的機會變多」）；日干、十神照原句
  const dayWhy = lv.locator('details.more', { has: page.locator('summary', { hasText: /的依據$/ }) });
  await expect(dayWhy).toContainText('今天的日干「壬」是阿嬤的「比肩」，阿嬤身弱，同類幫身反而接得住錢；借錢、分攤的帳要算清楚');
  await expect(dayWhy).toContainText('偏財偶爾有，主要還是靠積蓄與穩定的收入。');
  await expect(dayWhy).not.toContainText(/副業|本業|正職|合夥|合作的帳/);
  await who.selectOption(MOM.id);
  await expect(lv).toContainText('這是媽媽今天固定的幸運號碼，重新整理也不會變。');
  await expect(numWhy).toContainText('媽媽的喜用五行是「土」');
  // 最高的那天是 12/29：依據講的是那一天，不能寫成「今天的日干」
  await expect(dayWhy.locator('summary')).toHaveText('12/29 的依據');
  await expect(dayWhy).toContainText('這天的日干「丁」是媽媽的「正財」，固定收入與穩健理財有利');
  await expect(dayWhy).toContainText('這天的流日數是 1');
  await expect(dayWhy).not.toContainText('今天的');
  await expect(dayWhy).not.toContainText(/副業|本業|正職|合夥|合作的帳/);
  // 解惑的「你」是拿手機的人，不換
  await page.locator('#view-oracle .seg label', { hasText: '解惑' }).click();
  await expect(page.locator('#oracle-jiehuo')).toContainText('你');
  await expect(page.locator('#oracle-jiehuo')).not.toContainText('媽媽');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('解惑看別人（第十四輪，2026/12/24）：命盤那幾段寫頁首選的人的名字、「今年」照年紀講——64 歲的媽媽不寫跑業務、6 歲的小寶不寫升遷；你問的事照寫你；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：媽媽（1962/11/20 09:00，64 歲）、小寶（2020/5/5 10:00，6 歲）。
  // 改以前頁首選媽媽起卦：老師解卦寫「你的命盤」「對你有幫助的五行是「土」」「今年的運勢也幫你」（都是媽媽的命盤），
  // 「今年是「機會與副業的一年」：跑業務、開發客戶、經營副業」；推算過程「你的命盤怎麼看這件事」、好日子「這天和你的日支相合」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: '2026-12-22T00:00:00.000Z', raw: raw(2020, 5, 5, '10:00') };
  await seed(page, [ME, BAO, MOM]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await who.selectOption(MOM.id);
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  await expect(jv.locator('section.card.feature .card-head').first()).toContainText('梅花看大勢、六爻看細節，再對照命盤與時機');
  await jv.getByRole('combobox', { name: '困擾的類型' }).selectOption('people');
  await jv.getByRole('button', { name: '起卦' }).click();
  const story = jv.locator('#jh-story');
  const para = (k) => story.locator('p.story-p', { has: page.locator('b.story-k', { hasText: new RegExp(`^${k}$`) }) });
  const WORK = /跑業務|開發客戶|副業|升遷|加薪|公職|證照|曝光|客戶/;
  await expect(para('媽媽的命盤')).toHaveCount(1);
  await expect(para('你的命盤')).toHaveCount(0);
  await expect(para('媽媽的命盤')).toContainText('貴人常出現在媽媽願意主動交流');
  await expect(para('媽媽的命盤')).toContainText(/今年是「[^」]+的一年」/);
  await expect(para('開運')).toContainText('對媽媽有幫助的五行是「土」');
  // V2 第 1 輪 F2：方位照這一年的煞位挑（畫面要把 walk 傳給老師解卦，沒傳就不寫方位）；土的「中央」不寫成「往中央方走走」
  await expect(para('開運')).toContainText('往東北、西南方走走；');
  for (const k of ['媽媽的命盤', '開運']) await expect(para(k)).not.toContainText('你');
  await expect(para('哪幾天')).not.toContainText('照你的命盤');
  // 第一句只講卦（V2 X2）：不拿媽媽今年的運勢改這一卦的吉凶
  await expect(story.locator('.story-lead')).toHaveText(/^卦象(大吉|吉|小吉|中平|小凶|凶)：/);
  await expect(story.locator('.story-lead')).not.toContainText(/幫你|今年|媽媽/);
  await expect(story).not.toContainText(WORK);
  // 問事的人還是拿手機的人
  await expect(para('現在')).toContainText(/^現在你問的事正處在「/);
  // 推算過程：標題寫名字、「今年」是 64 歲那一年的講法、好日子的理由寫媽媽的日支
  await openFold(page, 'jiehuo');
  await expect(jv.getByRole('heading', { name: '媽媽的命盤怎麼看這件事' })).toBeVisible();
  await expect(jv.getByRole('heading', { name: '你的命盤怎麼看這件事' })).toHaveCount(0);
  const chart = jv.locator('section.card', { has: page.getByRole('heading', { name: '媽媽的命盤怎麼看這件事' }) });
  // 第十五輪：64 歲用長輩的講法（分享經驗，不是分享專業）
  await expect(chart.locator('p.gold')).toHaveText('貴人常出現在媽媽願意主動交流、分享經驗的場合。');
  const timeCard = jv.locator('section.card', { has: page.getByRole('heading', { name: '什麼時候比較順' }) });
  // 只看卡裡的清單：卡頭的「名詞白話」解釋（例如正印「證照和文書」、沖太歲「和你的生肖正對面」）是通用的名詞說明
  await expect(timeCard.locator('.card-head')).toContainText(/2026 年（64 歲）：[^：]+的一年/);
  await expect(timeCard.locator('ul.reasons')).not.toHaveCount(0);
  for (const list of await timeCard.locator('ul.reasons').all()) {
    await expect(list).not.toContainText(WORK);
    await expect(list).not.toContainText(/你的日支|你的生肖|是你的「/);
  }
  await expect(timeCard.locator('li', { hasText: / \d+ 分：/ }).first()).toContainText('媽媽的');

  // 換小寶（6 歲）問考試：今年講讀書，不講升遷、證照
  await who.selectOption(BAO.id);
  await jv.getByRole('combobox', { name: '困擾的類型' }).selectOption('study');
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(para('小寶的命盤')).toHaveCount(1);
  await expect(para('小寶的命盤')).toContainText(/今年是「[^」]+的一年」/);
  await expect(story).not.toContainText(WORK);
  const timeBao = jv.locator('section.card', { has: page.getByRole('heading', { name: '什麼時候比較順' }) });
  await openFold(page, 'jiehuo');
  await expect(timeBao.locator('.card-head')).toContainText(/2026 年（6 歲）：[^：]+的一年/);
  for (const list of await timeBao.locator('ul.reasons').all()) await expect(list).not.toContainText(WORK);
  // 第十六輪：太歲句也照孩子講（以前寫「沖太歲：重大變動前多規劃」）
  await expect(timeBao.locator('li.tone-bad', { hasText: '太歲：' })).toHaveText('沖太歲：家人多陪伴、多照應');
  await expect(timeBao.locator('ul.reasons').first()).not.toContainText('重大變動前多規劃');
  await expect(jv.getByRole('heading', { name: '小寶的命盤怎麼看這件事' })).toBeVisible();

  // 看自己照舊寫「你」
  await who.selectOption(ME.id);
  await jv.getByRole('combobox', { name: '困擾的類型' }).selectOption('love');
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(para('你的命盤')).toHaveCount(1);
  await expect(para('開運')).toContainText(/^開運對你有幫助的五行是「/);
  // 第十六輪：36 歲的太歲句照大人講
  await openFold(page, 'jiehuo');
  const timeMe = jv.locator('section.card', { has: page.getByRole('heading', { name: '什麼時候比較順' }) });
  await expect(timeMe.locator('li.tone-bad', { hasText: '太歲：' })).toHaveText('值太歲、刑太歲：重大變動前多規劃');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('解惑六爻用神看問的是誰、問事的人（V2 第 1 輪 C1）：頁首選媽媽時，男生問感情照男生取妻財；問家人選子女取子孫爻；不連外', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  // 以前問事的人的性別跟著頁首選的人（選著媽媽，拿手機的男生問自己的感情也照女生取官鬼），問家人一律看父母爻
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(MOM.id);
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  const topic = jv.getByRole('combobox', { name: '困擾的類型' });
  const whom = jv.getByRole('combobox', { name: '問的是誰' });
  const asker = jv.getByRole('combobox', { name: '問事的人' });
  // 問感情：只出現「問事的人」，預設是「我的」裡本人（王小明，男）
  await topic.selectOption('love');
  await expect(asker).toBeVisible();
  await expect(asker).toHaveValue('男');
  await expect(whom).toBeHidden();
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(jv.locator('#jh-story')).toBeVisible();
  await openFold(page, 'jiehuo');
  await expect(jv.getByText(/^男生問感情，對方看妻財爻。/)).toBeVisible();
  // 問家人：出現「問的是誰」，選子女；「問事的人」只有問另一半才出現
  await topic.selectOption('family');
  await expect(whom).toBeVisible();
  await expect(asker).toBeHidden();
  await expect(whom.locator('option')).toHaveText(['父母、長輩', '子女、晚輩', '兄弟姊妹', '另一半']);
  await whom.selectOption('child');
  await jv.getByRole('button', { name: '起卦' }).click();
  // 剛剛問過感情、這次問家人：不是同一件事，不會跳重複提醒
  await expect(jv.getByRole('heading', { name: '這件事 24 小時內問過了', exact: true })).toHaveCount(0);
  await expect(jv.locator('#jh-story')).toContainText('問的是子女、晚輩');
  await openFold(page, 'jiehuo');
  await expect(jv.getByText(/^問子女、晚輩看子孫爻。/)).toBeVisible();
  // 另一半：「問事的人」出現，女生問另一半看官鬼
  await whom.selectOption('spouse');
  await expect(asker).toBeVisible();
  await asker.selectOption('女');
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(jv.locator('#jh-story')).toContainText('問的是另一半');
  await openFold(page, 'jiehuo');
  await expect(jv.getByText(/^女生問另一半，看官鬼爻。/)).toBeVisible();
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('綜合解讀「各系統怎麼說」看孩子與長輩（第十五輪，2026/12/24）：事業、財運、感情、人際、今年照年紀講——6 歲的小寶標明長大後、不寫重大變動先規劃，81 歲的阿嬤不寫升遷、正職、工作與兄弟同儕；解惑命盤那一段跟著換；自己照原句；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-22T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲）、阿嬤（1945/2/2 07:00，81 歲）。改以前各面向的第一行照上班族寫：
  // 小寶「適合的方向：…」「正財型：…長期理財最適合你」「在感情裡：…」「分享專業的場合」「沖太歲…重大變動先規劃」；
  // 阿嬤「大運…責任、考核與升遷」「主要還是靠正職與累積」「求財前先把自己顧好（體力、專業、人脈）」「工作與兄弟同儕方面」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const systems = dv.locator('#reading-systems');
  // 七個面向的標題固定：事業、財運（正財與偏財）、感情、人際與貴人、2026 年重點
  const area = (title) => systems.locator('details.area', { has: page.locator(':scope > summary', { hasText: title }) });
  const gold = (title) => area(title).locator('p.gold');
  const reading = async (name) => {
    await tab(page, 'destiny');
    await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('reading');
    await expect(dv.getByRole('heading', { name: `${name}的老師解盤` })).toBeVisible();
    await openFold(page, 'reading');
  };

  await who.selectOption(BAO.id);
  await reading('小寶');
  await expect(gold('事業')).toHaveText('將來適合的工作方向：業務、公關、服務、需要人脈的工作；穩定、能長期累積的領域（財務、行政、工程）；教育、醫療、照顧、人資這類助人的工作。');
  await expect(gold('財運')).toHaveText('長大後的財運：正財型，穩定收入、專業加值與長期累積最適合；現在先把存錢的習慣養好。');
  await expect(gold('感情')).toHaveText(/^長大後的感情：人緣好、選擇多，專一是功課；/);
  await expect(gold('人際與貴人')).toHaveText('貴人常出現在小寶願意主動交流、分享所學的場合（班上、社團、營隊）。');
  await expect(area('年重點')).toContainText('2026 流年 丙午 是小寶的「偏印」年：想像力豐富、愛鑽研，適合學新東西；留意想太多或孤單感。');
  await expect(area('年重點')).toContainText('今年沖太歲：民俗上會安太歲；重點是凡事多一分謹慎，家人多陪伴、多照應。');
  await expect(systems).not.toContainText(/升遷|借貸|合夥|停損|重大變動先規劃|分享專業|工作與兄弟同儕|自己與伴侶|長期理財最適合/);
  // 第十六輪：占星木星、第二宮那兩句讀得通（以前「好運常來自「適合管理、制度與長期經營的工作」相關的人與機會」）
  await expect(area('人際與貴人')).toContainText('木星（幸運與貴人）在摩羯座：好運和貴人常和「管理、制度、長期經營」這類事一起出現。');
  await expect(area('財運')).toContainText('第二宮（金錢）在獅子座：賺錢方式偏向「表現、帶頭、被看見」這一類。');
  await expect(systems).not.toContainText(/好運常來自|偏向「適合/);

  await who.selectOption(GRAN.id);
  await reading('阿嬤');
  await expect(gold('事業')).toHaveText('擅長的領域：業務、公關、服務、需要人脈的工作；創意、設計、內容、表演這類表達型工作；有變化、能移動的工作（業務、旅遊、新創）。想找點事做（兼差、志工、幫家裡的忙），挑這一類最順手。');
  await expect(area('事業')).toContainText('目前大運 己巳（2024–2033）是「正官」運：在家裡、社區被倚重，受人敬重；按部就班最順。');
  await expect(gold('財運')).toHaveText('正財型：退休金、存款這類穩定、可預期的錢最適合，守穩比投機好。');
  await expect(area('財運')).toContainText('偏財偶爾有，主要還是靠積蓄與穩定的收入。日主「壬水」偏弱：錢的事量力而為，先把身體顧好，機會來了才接得住。');
  await expect(gold('感情')).toHaveText('感情裡：「人緣好、善交際」「有創意、愛表達」「愛冒險、求變化」。常和另一半一起出門走走、聊聊心情；一個人的，多和老朋友來往。');
  await expect(gold('人際與貴人')).toHaveText('貴人常出現在阿嬤願意主動交流、分享經驗的場合。');
  await expect(area('年重點')).toContainText('流年午與月柱丑相害：兄弟朋友與手上的事方面小人或誤會，溝通要清楚。');
  await expect(systems).not.toContainText(/正職|升遷|停損|工作與兄弟同儕|分享專業|專一是功課|求財前|長期理財最適合|機會財與人脈帶來收入/);

  // 解惑選這個人時，命盤那一段引的就是這幾行：阿嬤問錢、小寶問考試
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  const story = jv.locator('#jh-story');
  const para = (k) => story.locator('p.story-p', { has: page.locator('b.story-k', { hasText: new RegExp(`^${k}$`) }) });
  const chartOf = (name) => jv.locator('section.card', { has: page.getByRole('heading', { name: `${name}的命盤怎麼看這件事` }) });
  await jv.getByRole('combobox', { name: '困擾的類型' }).selectOption('money');
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(para('阿嬤的命盤')).toContainText('正財型：退休金、存款這類穩定、可預期的錢最適合，守穩比投機好。');
  await openFold(page, 'jiehuo');
  await expect(chartOf('阿嬤').locator('p.gold')).toHaveText('正財型：退休金、存款這類穩定、可預期的錢最適合，守穩比投機好。');
  await expect(chartOf('阿嬤')).toContainText('主要還是靠積蓄與穩定的收入');
  await expect(chartOf('阿嬤')).not.toContainText(/正職|求財前|長期理財|停損/);
  await who.selectOption(BAO.id);
  await jv.getByRole('combobox', { name: '困擾的類型' }).selectOption('study');
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(para('小寶的命盤')).toContainText('將來適合的工作方向：業務、公關、服務、需要人脈的工作；');
  await openFold(page, 'jiehuo');
  await expect(chartOf('小寶').locator('p.gold')).toHaveText(/^將來適合的工作方向：/);

  // 自己（36 歲）照原句
  await who.selectOption(ME.id);
  await reading('我');
  await expect(gold('事業')).toHaveText(/^適合的方向：/);
  await expect(gold('人際與貴人')).toHaveText('貴人常出現在你願意主動交流、分享專業的場合。');
  await expect(area('年重點')).toContainText('今年值太歲、刑太歲：民俗上會安太歲；重點是凡事多一分謹慎，重大變動先規劃。');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('交叉分析與太陽回歸盤看孩子與長輩（第十七輪，2026/12/24）：卡片標題、列名、結論、做法照選的那天的年紀講——6 歲的小寶講學校生活、零用錢、心情與人緣，15 歲的小安往後翻到滿 18 歲那年整張換回大人的、「跳到」和摺疊上的清單跟著換，81 歲的阿嬤講手上的事、學習；回歸盤講功課和朋友；自己照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-22T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲）、小安（2011/9/9 08:00，2029 年滿 18）、阿嬤（1945/2/2 07:00，81 歲）。
  // 改以前小寶的列名是「事業」「財運」「感情」，做法寫「適合提案、爭取升遷」「適合談加薪、接新案」「開車放慢」；
  // 阿嬤寫「適合提案、爭取升遷」；回歸盤小寶寫「日常工作和健康：工作流程」「感情和合作上……談合作」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const AN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  await seed(page, [ME, BAO, AN, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const chips = dv.locator('#fold-cross nav.jump .jump-chip');
  const pfList = dv.locator('#fold-cross > summary .pf-list');
  const titles = dv.locator('#cross-topics section.card h2');
  const row = (topic) => dv.locator(`#cross-row-${topic}`);
  const label = (topic) => row(topic).locator(':scope > .hour-head b');
  // 列和「要注意的主題」所有的字（連收起來的「各系統怎麼說」）
  const words = async () => (await dv.locator('#cross-topics ol.cross-rows, #cross-warn').allTextContents()).join('\n');
  const KID_ADULT = /工作|加薪|升遷|投資|伴侶|另一半|合約|簽約|開車|騎車|約會|表白|出差|事業|收入|姻緣|財運|感情|上司|同事|客戶/;
  const OLD_ADULT = /工作|事業|升遷|加薪|約會|表白|提案|上司|同事|接新案|職場/;
  const YOUNG = ['整體・學校生活・零用錢', '心情與人緣・家庭・健康', '交通・學業・人生變動'];
  const WORK = ['整體・事業・財運', '感情・家庭・健康', '交通・學業・人生變動'];
  const cross = async () => {
    await tab(page, 'destiny');
    await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('cross');
    await openFold(page, 'cross');
  };
  const span = (name) => dv.locator('#cross-intro').getByRole('radiogroup', { name: '看多長的一段' }).locator('label', { hasText: name });

  // 小寶（6 歲）：12/24 這一天
  await who.selectOption(BAO.id);
  await cross();
  await expect(chips).toHaveText(YOUNG);
  await expect(titles).toHaveText(YOUNG);
  await expect(pfList).toHaveText(YOUNG.join('、'));
  await expect(label('career')).toHaveText('學校生活');
  await expect(label('money')).toHaveText('零用錢');
  await expect(label('love')).toHaveText('心情與人緣');
  await expect(row('career')).toContainText('只有占星說學校的事比較順，八字、紫微沒有特別的訊號：參考就好。');
  await expect(row('career')).toContainText('適合參加比賽、競選幹部、上台表現。');
  // 錢那一列：流日的八字依據用講零用錢的那一句；生命靈數的流日偏財那一票孩子不列。
  // 干支對小寶是助力，講順的那一面（第十八輪：以前接「活動和想買的東西變多，花零用錢的地方也多」，冒號前後相反）
  await expect(row('money')).toContainText('只有八字說零用錢、花錢這方面比較順，紫微、占星沒有特別的訊號：參考就好。');
  await expect(row('money')).toContainText('壬申是小寶的「偏財」日，干支對小寶是助力：人緣好、活動多，零用錢比較有餘裕；想買的東西還是先想好再花。');
  await expect(row('money')).toContainText('零用錢可以存一部分，養成記帳的習慣。');
  await expect(row('travel')).toContainText('上下學、過馬路多留意，出門有大人陪同。');
  expect(await words()).not.toMatch(KID_ADULT);
  // 一年：也是孩子的講法
  await span('一年').click();
  await expect(dv.locator('#cross-answer b')).toHaveText('2026/12/24 所在的一年');
  await expect(row('change')).toContainText('紫微說新的開始比較順，八字提醒生活上的變動比較多，要給時間適應。');
  await expect(chips).toHaveText(YOUNG);
  expect(await words()).not.toMatch(KID_ADULT);

  // 小安（15 歲）：一年往後翻，2029 年滿 18 歲那年卡片整張換回大人的，「跳到」和摺疊上的清單跟著換；往回翻再換回來
  await who.selectOption(AN.id);
  await cross();
  await span('一年').click();
  await expect(chips).toHaveText(YOUNG);
  const next = dv.locator('#cross-intro').getByRole('button', { name: '後一年' });
  await next.click();
  await next.click();
  await expect(dv.locator('#cross-answer b')).toHaveText('2028/12/24 所在的一年');
  await expect(chips).toHaveText(YOUNG);
  await expect(label('career')).toHaveText('學校生活');
  await next.click();
  await expect(dv.locator('#cross-answer b')).toHaveText('2029/12/24 所在的一年');
  await expect(chips).toHaveText(WORK);
  await expect(titles).toHaveText(WORK);
  await expect(pfList).toHaveText(WORK.join('、'));
  await expect(label('career')).toHaveText('事業');
  await expect(label('love')).toHaveText('感情');
  await expect(dv.locator('#cross-topics li.cross-row')).toHaveCount(9);
  await dv.locator('#cross-intro').getByRole('button', { name: '前一年' }).click();
  await expect(chips).toHaveText(YOUNG);
  await expect(pfList).toHaveText(YOUNG.join('、'));
  // 換過卡以後「跳到」還點得到：點第二顆到「心情與人緣・家庭・健康」那張
  await chips.nth(1).click();
  await expect(dv.locator('#cross-topics-2')).toBeInViewport();

  // 阿嬤（81 歲）：講手上的事、學習
  await who.selectOption(GRAN.id);
  await cross();
  await span('一天').click();
  await expect(chips).toHaveText(['整體・手上的事・財運', '感情・家庭・健康', '交通・學習・人生變動']);
  await expect(label('career')).toHaveText('手上的事');
  await expect(label('study')).toHaveText('學習');
  expect(await words()).not.toMatch(OLD_ADULT);
  await span('一年').click();
  await expect(dv.locator('#cross-warn li', { hasText: '學習' })).toContainText('紫微、占星都提醒文件、表格要多檢查。');
  expect(await words()).not.toMatch(OLD_ADULT);

  // 自己（36 歲）照原本的
  await who.selectOption(ME.id);
  await cross();
  await span('一天').click();
  await expect(chips).toHaveText(WORK);
  await expect(label('career')).toHaveText('事業');

  // 運勢→今年→回歸盤：照回歸那一年的年紀講（小寶 2026/5/5 那次）。這條測試裡的 span 是交叉分析的期間，切今年要照位置點
  await who.selectOption(BAO.id);
  await tab(page, 'today');
  await page.getByRole('radiogroup', { name: '看哪一段時間' }).locator('label').nth(2).click();
  await openFold(page, 'year');
  const sr = page.locator('#solar-return');
  await expect(sr.locator('h2')).toHaveText('小寶的太陽回歸盤');
  const pts = sr.locator('ul.sr-points > li');
  await expect(pts.filter({ hasText: '太陽在第 6 宮' })).toContainText('這一年的重心在功課和健康：讀書的步調、作息、運動，適合調整生活習慣。');
  await expect(pts.filter({ hasText: '金星在第 7 宮' })).toContainText('這一年在朋友和合作上比較順、氣氛好，適合交朋友、和人合作。');
  await expect(pts.filter({ hasText: '金星在第 7 宮' })).toHaveClass(/tone-good/);
  await expect(pts.filter({ hasText: '上升落在本命第 6 宮' })).toContainText('這一年的舞台在本命盤管功課、健康的地方');
  await expect(sr.locator('ul.sr-points')).not.toContainText(/工作|感情|進修|共同財務|深層關係/);
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第十八輪（2026/12/12）：交叉分析的十神被干支翻過方向時，短句重心放前面、方向放後面；媽媽 2031 年月柱伏吟不再寫「手上的事方面的事」；身強的小寶八字老師卡講自己的事、紫微子女宮講學弟妹和才藝；自己的老師卡照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-12T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲，身強）。改以前：自己這一天寫「庚申是你的「偏印」日，干支對你是壓力：學習、研究與轉型。」；
  // 媽媽 2031 年「兄弟朋友與手上的事方面的事容易重複」；小寶老師卡「大事接得住，重要的決定多聽一個人的意見」；
  // 小寶的子女宮「比自己小的晚輩」、12/12 流日「晚輩和創作的事比較有感」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  await seed(page, [ME, MOM, BAO]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });

  // 自己這一天的交叉分析：偏印日、干支對你是壓力（以前冒號後面接偏印的重心，讀起來像「壓力：學習……」）
  await tool.selectOption('cross');
  await openFold(page, 'cross');
  await dv.locator('#cross-intro').getByRole('radiogroup', { name: '看多長的一段' }).locator('label', { hasText: '一天' }).click();
  await expect(dv.locator('#cross-row-study')).toContainText('庚申是你的「偏印」日：學習、研究與轉型這方面，干支對你是壓力。');

  // 媽媽的人生時間軸 2031 年（第 6 年）：月柱伏吟
  await who.selectOption(MOM.id);
  await tool.selectOption('liunian');
  await openFold(page, 'liunian');
  const mlife = dv.locator('section.card.feature', { hasText: '媽媽的人生時間軸' });
  const y2031 = mlife.locator('details.ly').nth(5);
  await expect(y2031.locator(':scope > summary')).toContainText('2031');
  await expect(y2031).toContainText('流年辛亥和月柱一模一樣（伏吟）：兄弟朋友與手上的事容易重複、反覆，宜靜不宜動。');
  await expect(mlife).not.toContainText('手上的事方面的事');

  // 小寶（6 歲）：八字老師卡第 1 點講孩子自己的事
  await who.selectOption(BAO.id);
  await tool.selectOption('bazi');
  const master = dv.locator('section.card.master').first();
  await expect(master).toContainText('講好聽是有主見，講難聽是固執：自己的事肯扛，做決定前多聽家人、老師的意見。');
  await expect(master).not.toContainText('大事接得住');
  // 紫微：12 宮地圖的子女宮、今天（12/12）的流日走到子女宮
  await tool.selectOption('ziwei');
  await openFold(page, 'ziwei');
  await dv.locator('summary', { hasText: '12 宮各管什麼（大字地圖）' }).click();
  await dv.locator('.pal-map').getByRole('button', { name: /^子女：管學弟妹、創作與才藝/ }).click();
  await expect(dv.locator('.palace-detail')).toContainText('學弟妹這些比自己小的孩子，也看創作與才藝；子女是長大以後的事。');
  const flow = dv.locator('#ziwei-flow');
  await flow.getByRole('radiogroup', { name: '看哪一段' }).locator('label', { hasText: '今天' }).click();
  await expect(flow.locator('.zflow')).toContainText('今天的命宮走到本命子女宮：學弟妹和才藝的事比較有感。');
  await expect(dv).not.toContainText(/晚輩和創作|比自己小的晚輩/);

  // 自己（36 歲，也是身強）照原本的說法
  await who.selectOption(ME.id);
  await tool.selectOption('bazi');
  await expect(master).toContainText('講好聽是有主見，講難聽是固執：大事接得住，重要的決定多聽一個人的意見。');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第十九輪（2026/12/18）：紫微工具看 81 歲的阿嬤講長輩的事（12 宮地圖、宮位說明、官祿和財帛宮的星、身宮、大限、老師卡、叮嚀），看 6 歲的小寶身宮、格局、地圖子女、官祿財帛的星講孩子的事；自己照原本', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：阿嬤（1945/2/2 07:00，81 歲）、小寶（2020/5/5 10:00，6 歲）。改以前阿嬤的紫微：老師卡「長輩和上司是福氣，出外發展是功課」
  // 「重心放在人脈與團隊：朋友、客戶、下屬的品質決定成果」「這步好運走得長：想做的大事趁現在做，拼一下就有成果」、身宮「中年以後的重心在賺錢和理財」、
  // 大限「事業衝刺：升遷、創業」「買房置產」、地圖「長輩上司」「工作」「賺錢花錢」、官祿宮「適合服務、餐飲、福利、需要和氣的工作」、
  // 財帛宮「靠腦袋賺錢，收入多元但起伏」；
  // 小寶：身宮「中年以後很重視伴侶」、格局「財源不只一條，越經營越有」、官祿宮（借天機、天梁）「適合企劃、幕僚、技術」、財帛宮「先有名後有利」
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  await seed(page, [ME, MOM, BAO, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 打開分頁裡所有摺疊（推算過程、看完整解讀、12 宮地圖），懶載的內容也畫出來再檢查。
  // 打開兩輪：12 宮地圖在「看推算過程」裡面，第一輪打開時還沒畫出來（沒打開的地圖按鈕是隱藏的，點不到）
  const openAll = async () => {
    for (let i = 0; i < 2; i += 1) {
      await page.evaluate(() => document.querySelectorAll('#view-destiny details').forEach((d) => { d.open = true; }));
      await settled(page, 'destiny');
    }
  };

  // 阿嬤：老師卡的福氣和功課、現在這十年、叮嚀
  await who.selectOption(GRAN.id);
  await tool.selectOption('ziwei');
  await openAll();
  const zm = dv.locator('section.card.master', { has: page.getByRole('heading', { name: '老師怎麼看' }) });
  await expect(zm).toContainText('長輩和文件是福氣，出外是功課');
  await expect(zm).toContainText('重心放在朋友與人脈：身邊來往的朋友影響最大。');
  await expect(zm).toContainText('這步好運走得長：身體顧好，好運才用得上。');
  await expect(zm).not.toContainText(/上司|客戶|下屬|拼一下|大事趁/, { useInnerText: true });
  // 紫微重點的身宮、大限（現在這步和以後幾步講長輩的事）
  await expect(dv.locator('section.card.feature', { hasText: '阿嬤的紫微重點' })).toContainText('身宮（中年以後的重心）：身宮在財帛宮：重心在守住積蓄、理財，安全感來自財務穩定。');
  const decades = dv.locator('#ziwei-decades');
  await expect(decades.locator('ol.decades li.now')).toContainText('74–83 歲');
  await expect(decades.locator('ol.decades li.now')).toContainText('朋友與人脈：身邊來往的朋友影響最大。');
  await expect(decades).toContainText('手上的事：還在做的工作、志工、社團是主軸。');
  await expect(decades).not.toContainText(/出差|外派|換跑道|升遷|創業|客戶|下屬|買房置產/);
  // 12 宮地圖和官祿宮的放大說明：星的特質講在手上的事，不寫適合什麼工作
  const map = dv.locator('.pal-map');
  for (const t of ['手足、老友', '子孫晚輩', '積蓄花用', '手上的事', '長輩文書']) await expect(map).toContainText(t);
  await expect(map).not.toContainText(/長輩上司|賺錢花錢|工作|手足、同事/);
  await map.getByRole('button', { name: /^官祿：管手上的工作與活動/ }).click();
  const detail = dv.locator('.palace-detail');
  await expect(detail).toContainText('手上的事：還在做的工作、志工、社團或學習。');
  await expect(detail).toContainText('落在官祿，這些特質會表現在手上的工作與活動上。');
  await expect(detail).not.toContainText('適合服務、餐飲、福利、需要和氣的工作');
  // 財帛宮（天機）：宮位說明講積蓄，星的特質也講在積蓄與花錢上，不寫「靠腦袋賺錢」
  await map.getByRole('button', { name: /^財帛：管積蓄與花錢的方式/ }).click();
  await expect(detail).toContainText('積蓄和理財態度：錢怎麼花、守不守得住。');
  await expect(detail).toContainText('落在財帛，這些特質會表現在積蓄與花錢的方式上。');
  await expect(detail).not.toContainText('靠腦袋賺錢');

  // 小寶：身宮、格局、地圖的子女宮、官祿和財帛的星
  await who.selectOption(BAO.id);
  await openAll();
  await expect(dv.locator('section.card.feature', { hasText: '小寶的紫微重點' })).toContainText('身宮（將來的重心）：身宮在夫妻宮：長大以後很重視伴侶和合作關係；現在先學會和身邊的人好好相處。');
  await expect(dv.locator('#ziwei-pattern')).toContainText('祿存和化祿都在三方四正：福氣厚，長大以後財源不只一條，越經營越有。');
  await expect(map.getByRole('button', { name: /^子女：管學弟妹、創作與才藝/ })).toContainText('學弟妹才藝');
  await map.getByRole('button', { name: /^官祿：管讀書與學業/ }).click();
  await expect(detail).toContainText('落在官祿，這些特質會表現在讀書與學業上。');
  await expect(detail).not.toContainText('適合企劃、幕僚、技術');
  await map.getByRole('button', { name: /^財帛：管零用錢與金錢觀念/ }).click();
  await expect(detail).toContainText('落在財帛，這些特質會表現在零用錢與金錢觀念上。');
  await expect(detail).not.toContainText('先有名後有利');

  // 自己（36 歲）照原本：身宮標中年以後、地圖寫長輩上司和工作
  await who.selectOption(ME.id);
  await openAll();
  await expect(dv.locator('section.card.feature', { hasText: '的紫微重點' })).toContainText('身宮（中年以後的重心）：身宮在遷移宮：常在外面跑、適合外地發展');
  await expect(map).toContainText('長輩上司');
  await expect(map).toContainText('工作');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十輪（2026/12/18）：紫微 12 宮放大說明的雙星組合照年紀和宮位講——小寶、阿嬤不寫適合什麼工作；王小明只在命宮、官祿、財帛寫「適合……」', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲）、阿嬤（1945/2/2 07:00，81 歲）、自己（王小明，36 歲）。改以前：
  // 小寶命宮「同陰同宮…適合服務、藝術、照顧人的工作」、官祿（借天機、天梁）「機梁同宮…有軍師與顧問的特質，適合策劃、教育、宗教哲學」；
  // 阿嬤官祿「同巨同宮…適合需要細心與口才的工作」；王小明夫妻宮「陽巨同宮…適合以口為業（教學、業務、法律、媒體）…這組特質會表現在感情與婚姻上」
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  await seed(page, [ME, BAO, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  // 12 宮地圖在「看推算過程」裡面：打開兩輪，第一輪打開時地圖還沒畫出來
  const openAll = async () => {
    for (let i = 0; i < 2; i += 1) {
      await page.evaluate(() => document.querySelectorAll('#view-destiny details').forEach((d) => { d.open = true; }));
      await settled(page, 'destiny');
    }
  };
  const map = dv.locator('.pal-map');
  const pair = dv.locator('.palace-detail p').filter({ hasText: '雙星組合：' });

  await who.selectOption(BAO.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('ziwei');
  await openAll();
  await map.getByRole('button', { name: /^命宮：/ }).click();
  await expect(pair).toHaveText('雙星組合：「同陰同宮」：溫柔體貼、重感情與生活品味，人緣好；依賴心與惰性要靠目標克服。');
  await map.getByRole('button', { name: /^官祿：管讀書與學業/ }).click();
  await expect(pair).toHaveText('雙星組合：「機梁同宮」：善謀略、愛講道理，像個小軍師，很會出主意；要避免紙上談兵、管太多閒事。這組特質會表現在讀書與學業上。');

  await who.selectOption(GRAN.id);
  await openAll();
  await map.getByRole('button', { name: /^官祿：管手上的工作與活動/ }).click();
  await expect(pair).toHaveText('雙星組合：「同巨同宮」：外表隨和、內心多慮，敏感容易擔心；擔心要說出來，不要悶在心裡。這組特質會表現在手上的工作與活動上。');

  // 自己（36 歲）：夫妻宮拿掉「適合以口為業」，官祿宮照原本
  await who.selectOption(ME.id);
  await openAll();
  await map.getByRole('button', { name: /^夫妻：管感情與婚姻/ }).click();
  await expect(pair).toHaveText('雙星組合：「陽巨同宮」：表達力與說服力出色；巨門的是非由太陽照亮，坦白比辯解有效。這組特質會表現在感情與婚姻上。');
  await map.getByRole('button', { name: /^官祿：管事業與工作/ }).click();
  await expect(pair).toContainText('「陽巨同宮」：表達力與說服力出色，適合以口為業（教學、業務、法律、媒體）；');
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十一輪（2026/12/18）：紫微 12 宮放大說明的星白話照年紀講、兄弟宮不寫「之間上」——孩子不寫次桃花、慾望、長者風範，長輩不寫次桃花，太陽不寫「適合公眾舞台」', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲）、小安（2011/9/9 08:00，15 歲）、阿嬤（1945/2/2 07:00，81 歲）、自己（王小明，36 歲）。改以前：
  // 小寶田宅「廉貞：次桃花，…表現在家庭與居住環境上」、疾厄「貪狼：…慾望與好奇心強」「武貪同宮：財星遇上慾望之星」、
  // 兄弟「…表現在兄弟姊妹、同學之間上」、福德「太陽：…適合公眾舞台」、官祿「天梁：蔭星，有長者風範」；
  // 小安命宮（借遷移的廉貞、貪狼）「欲望也強，懂得享受」；阿嬤父母「廉貞：次桃花」；王小明兄弟「…同事與合作夥伴之間上」
  const GRAN = { id: 'p-99999999999999bb', name: '阿嬤', gender: '女', relation: 'elder', createdAt: at, raw: raw(1945, 2, 2, '07:00') };
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const AN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  await seed(page, [ME, BAO, AN, GRAN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  // 12 宮地圖在「看推算過程」裡面：打開兩輪，第一輪打開時地圖還沒畫出來
  const openAll = async () => {
    for (let i = 0; i < 2; i += 1) {
      await page.evaluate(() => document.querySelectorAll('#view-destiny details').forEach((d) => { d.open = true; }));
      await settled(page, 'destiny');
    }
  };
  const map = dv.locator('.pal-map');
  const detail = dv.locator('.palace-detail');
  const pair = detail.locator('p').filter({ hasText: '雙星組合：' });
  /** 放大說明裡某顆主星那一行的白話（星名後面可能接亮度、四化） */
  const star = (name) => detail.locator('li').filter({ has: page.locator('b', { hasText: new RegExp(`^${name}`) }) }).locator('span').first();

  await who.selectOption(BAO.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('ziwei');
  await openAll();
  await map.getByRole('button', { name: /^田宅：/ }).click();
  await expect(star('廉貞')).toHaveText('：精明有原則，情緒與能量都強烈。落在田宅，這些特質會表現在家庭與居住環境上。');
  await map.getByRole('button', { name: /^疾厄：/ }).click();
  await expect(star('貪狼')).toHaveText('：多才多藝、交際廣，好奇心強、想要的東西多。落在疾厄，這些特質會表現在身體狀況與面對壓力的方式上。');
  await expect(pair).toContainText('「武貪同宮」：財星遇上貪狼，企圖心強、想要的東西多');
  await map.getByRole('button', { name: /^兄弟：/ }).click();
  await expect(star('紫微')).toHaveText('：帝星，重尊嚴與主導，有領導氣質，也需要被尊重。落在兄弟，這些特質會表現在兄弟姊妹、同學之間。');
  await expect(pair).toHaveText(/這組特質會表現在兄弟姊妹、同學之間。$/);
  await map.getByRole('button', { name: /^福德：/ }).click();
  await expect(star('太陽')).toHaveText('：光明熱情，樂於付出、重名譽，在人群裡最能發光。落在福德，這些特質會表現在內心、興趣與享受生活的方式上。');
  await map.getByRole('button', { name: /^官祿：/ }).click();
  await expect(star('天梁')).toHaveText('：蔭星，像個小大人，喜照顧人，重原則。落在官祿，這些特質會表現在讀書與學業上。');

  // 小安（15 歲）：命宮沒有主星，借遷移的廉貞、貪狼；命宮的白話也照孩子講（老師卡引的是同一句）
  await who.selectOption(AN.id);
  await openAll();
  await map.getByRole('button', { name: /^命宮：/ }).click();
  await expect(star('貪狼')).toHaveText('：多才多藝、交際廣、好奇心強，想要的東西多，也很會玩。');
  await expect(detail).not.toContainText(/[慾欲]望/);

  // 阿嬤（81 歲）：不寫次桃花；長者風範照講
  await who.selectOption(GRAN.id);
  await openAll();
  await map.getByRole('button', { name: /^父母：/ }).click();
  await expect(star('廉貞')).toHaveText('：精明有原則，情緒與能量都強烈。落在父母，這些特質會表現在長輩、文書與手續上。');
  await map.getByRole('button', { name: /^兄弟：/ }).click();
  await expect(star('破軍')).toHaveText('：開創與破舊立新，勇於改變，起伏也較大。落在兄弟，這些特質會表現在兄弟姊妹、老朋友之間。');
  await map.getByRole('button', { name: /^遷移：/ }).click();
  await expect(star('天梁')).toHaveText('：蔭星，有長者風範，喜照顧人，重原則。落在遷移，這些特質會表現在出外、在外面的表現與機運上。');
  await expect(star('太陽')).toHaveText('：光明熱情，樂於付出、重名譽，在人群裡最能發光。落在遷移，這些特質會表現在出外、在外面的表現與機運上。');

  // 自己（36 歲）：兄弟宮不接「上」；次桃花是廉貞本來的意思，大人照講
  await who.selectOption(ME.id);
  await openAll();
  await map.getByRole('button', { name: /^兄弟：/ }).click();
  await expect(star('天相')).toHaveText('：印星，重形象與公平，擅長協調與輔佐。落在兄弟，這些特質會表現在兄弟姊妹、同事與合作夥伴之間。');
  await map.getByRole('button', { name: /^僕役：/ }).click();
  await expect(star('廉貞')).toHaveText('：次桃花，精明有原則，情緒與能量都強烈。落在僕役，這些特質會表現在朋友、部屬與人脈上。');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十二輪（2026/12/18）：特質名稱照年紀講——孩子不寫「有魅力、桃花多」「有財運、懂理財」，長輩不寫「桃花多」；個性、健康、老師卡、說中與不像、我需要的人的優點都換，大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：小寶（2020/5/5 10:00，6 歲）、小安（2011/9/9 08:00，15 歲，做過測驗）、小晴（2016/3/3 09:00，10 歲）、
  // 外婆（1953/10/15 09:00，73 歲）、自己（王小明，36 歲）。改以前：小安個性第一行和說中與不像寫「有魅力、桃花多」；
  // 小寶健康那行「有財運、懂理財…有魅力、桃花多」、卡片推算過程「占星（太陽金牛座）：「穩重踏實」「有財運、懂理財」」；
  // 小晴斷語「最明顯的是「有財運、懂理財」」、徽章「核心：有財運」；外婆斷語、名單旁的優點、卡片都是「有魅力、桃花多」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const AN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00'), quiz: scoreQuiz(QUESTIONS.map(() => 4), '2026-11-29') };
  const QING = { id: 'p-99999999999999cc', name: '小晴', gender: '女', relation: 'child', createdAt: at, raw: raw(2016, 3, 3, '09:00') };
  const PO = { id: 'p-99999999999999dd', name: '外婆', gender: '女', relation: 'elder', createdAt: at, raw: raw(1953, 10, 15, '09:00') };
  await seed(page, [ME, BAO, AN, QING, PO]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const systems = dv.locator('#reading-systems');
  const area = (title) => systems.locator('details.area', { has: page.locator(':scope > summary', { hasText: title }) });
  const syn = (name) => dv.locator('section.card.master', { has: page.getByRole('heading', { name: `${name}的老師解盤` }) });
  const reading = async (name) => {
    await tab(page, 'destiny');
    await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('reading');
    await expect(dv.getByRole('heading', { name: `${name}的老師解盤` })).toBeVisible();
    await openFold(page, 'reading');
  };
  const KID_BAD = /桃花|有財運|懂理財/;

  // 小安（15 歲）：個性第一行、說中與不像；測驗量不到的那句也照孩子講
  await who.selectOption(AN.id);
  await reading('小安');
  await expect(area('個性').locator('p.gold')).toContainText('「自律負責、守規矩」「人緣好、善交際」「有魅力、受歡迎」');
  await expect(area('個性')).not.toContainText('桃花');
  const tc = dv.locator('#trait-check');
  await expect(tc).toContainText('說小安「有魅力、受歡迎」：');
  await expect(tc).toContainText('對錢的敏感、個人魅力、獨立自主這類測驗量不到，標「測不到」。');
  await expect(tc).not.toContainText(KID_BAD);

  // 小寶（6 歲）：健康那行（疾厄宮武曲、貪狼）。第二十六輪起講壓力一大時的樣子，不列特質名稱（以前「（對錢敏感、懂得珍惜、自律負責、守規矩；…）」分不開）
  await who.selectOption(BAO.id);
  await reading('小寶');
  await expect(area('健康')).toContainText('疾厄宮有武曲、貪狼：壓力一大就把得失看得太重、繃得太緊、不好意思拒絕別人、在意別人的眼光，累積下來容易反映在身體上，記得適度放鬆。');
  await expect(area('健康')).not.toContainText(KID_BAD);

  // 小晴（10 歲）：斷語、徽章；判斷照舊（還是這兩項）
  await who.selectOption(QING.id);
  await reading('小晴');
  await expect(syn('小晴').locator('.master-verdict')).toContainText('小晴命中最明顯的是「對錢敏感、懂得珍惜」和「穩重踏實」');
  await expect(syn('小晴').locator('.master-verdict .badge')).toHaveText('核心：對錢敏感');
  await expect(syn('小晴')).not.toContainText(/有財運|懂理財/);

  // 外婆（73 歲）：斷語不寫桃花；感情區照列特質名稱
  await who.selectOption(PO.id);
  await reading('外婆');
  await expect(syn('外婆').locator('.master-verdict')).toContainText('外婆命中最明顯的是「愛思考、會分析」和「有魅力、受歡迎」');
  await expect(syn('外婆')).not.toContainText('桃花');
  await expect(area('感情').locator('p.gold')).toHaveText('感情裡：「愛思考、會分析」「有魅力、受歡迎」。常和另一半一起出門走走、聊聊心情；一個人的，多和老朋友來往。');

  // 自己（36 歲）：大人照舊
  await who.selectOption(ME.id);
  await reading('我');
  await expect(area('健康')).toContainText('疾厄宮有天府：壓力一大就硬撐不喊累、為錢操心，累積下來容易反映在身體上，記得適度放鬆。');

  // 我需要的人：名單旁外婆的優點、剛認識的人（虛構：民國 101 年 4 月 21 日，14 歲，沒填時間）的優點都照對方的年紀
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('people');
  const roles = dv.locator('#people-roles');
  await expect(roles.locator('ul.need-chips > li', { has: page.locator('.need-name', { hasText: /^外婆$/ }) }).locator('.need-good')).toHaveText('有魅力、受歡迎');
  const quick = dv.locator('#people-quick');
  await quick.locator('summary').click();
  await quick.locator('input[inputmode="numeric"]').fill('101');
  await quick.locator('.birth-form select').nth(0).selectOption('4');
  await quick.locator('.birth-form select').nth(1).selectOption('21');
  await quick.getByRole('button', { name: '看是哪一種人' }).click();
  const out = quick.locator('.need-quick-out');
  await expect(out).toContainText('「對錢敏感、懂得珍惜」：對錢和資源敏感，看得到別人沒看到的機會（占星、瑪雅兩家同斷）。');
  await expect(out).not.toContainText(KID_BAD);

  // 「我的」打開卡片：小寶推算過程每一家說了什麼、外婆的優點
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const rowOf = (name) => me.locator('ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: new RegExp(`^${name}$`) }) });
  await rowOf('小寶').getByRole('button', { name: '他的卡片' }).click();
  await rowOf('小寶').locator('.pcard details.more > summary').click();
  await expect(rowOf('小寶').locator('.pcard details.more')).toContainText('占星（太陽金牛座）：「穩重踏實」「對錢敏感、懂得珍惜」');
  await expect(rowOf('小寶').locator('.pcard')).not.toContainText(KID_BAD);
  await rowOf('外婆').getByRole('button', { name: '她的卡片' }).click();
  await expect(rowOf('外婆').locator('.pcard')).toContainText('「有魅力、受歡迎」：有魅力、容易被喜歡，人脈和機會因此比較多（占星、瑪雅兩家同斷）。');
  await expect(rowOf('外婆').locator('.pcard')).not.toContainText('桃花');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十三輪（2026/12/18）：長輩的感情照長輩講——阿公的人生專題感情、綜合解讀感情區、紫微夫妻宮不寫想認識人、談婚嫁、挑對象的話；判斷照算、大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：阿公（1948/6/6 14:00 男，78 歲）、自己（王小明，36 歲）。改以前阿公的人生專題感情寫「配偶星是阿公的忌神…選對人比早結婚重要」
  // 「配偶宮…是忌神，相處要多磨合，找個性互補的人」「天機：…需要聊得來的對象」「想認識人、告白、談婚嫁排在這幾年」，
  // 叮嚀「別等人來找：單身的多出去走走，有伴的把下一步談定。」；綜合解讀感情區、紫微夫妻宮的放大說明也是「需要聊得來的對象」，
  // 夫妻宮的宮位說明寫「感情與婚姻，也看阿公喜歡什麼樣的人。」
  const GONG = { id: 'p-99999999999999ee', name: '阿公', gender: '男', relation: 'elder', createdAt: at, raw: raw(1948, 6, 6, '14:00') };
  await seed(page, [ME, GONG]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const BAD = /想認識人|告白|談婚嫁|選對人比早結婚|找個性互補|聊得來的對象|單身的|下一步談定|定下來|喜歡什麼樣的人/;
  // 12 宮地圖在「看推算過程」裡面：打開兩輪，第一輪打開時地圖還沒畫出來
  const openAll = async () => {
    for (let i = 0; i < 2; i += 1) {
      await page.evaluate(() => document.querySelectorAll('#view-destiny details').forEach((d) => { d.open = true; }));
      await settled(page, 'destiny');
    }
  };
  const map = dv.locator('.pal-map');
  const detail = dv.locator('.palace-detail');
  const m = page.locator('#topic-master');
  const openFull = async () => {
    const full = m.locator('details.master-full');
    if (!(await full.evaluate((d) => d.open))) await full.locator(':scope > summary').click();
    await expect(full).toHaveAttribute('open', '');
  };
  const pts = m.locator('ol.points > li');

  // 紫微工具：夫妻宮（沒有主星，借對宮的天機、太陰）的放大說明
  await who.selectOption(GONG.id);
  await tab(page, 'destiny');
  await tool.selectOption('ziwei');
  await openAll();
  await map.getByRole('button', { name: /^夫妻：/ }).click();
  await expect(detail).toContainText('感情與婚姻，也看阿公和另一半怎麼相處。');
  await expect(detail).toContainText('感情裡愛分析，變化多，兩個人要常聊天、多溝通。');
  await expect(detail).not.toContainText(BAD);

  // 綜合解讀感情區：紫微那一行同一句，四化講長輩宮管的事
  await tool.selectOption('reading');
  await expect(dv.getByRole('heading', { name: '阿公的老師解盤' })).toBeVisible();
  await openFold(page, 'reading');
  const love = dv.locator('#reading-systems details.area', { has: page.locator(':scope > summary', { hasText: '感情' }) });
  await expect(love).toContainText('夫妻（無主星，借對宮）有天機（化忌）、太陰（化權）：感情裡愛分析，變化多，兩個人要常聊天、多溝通。浪漫重情調，需要細心呵護。');
  await expect(love).toContainText('化忌在官祿：手上的工作與活動容易牽掛、執著或卡關');
  await expect(love).not.toContainText(BAD);

  // 人生專題感情：配偶星、配偶宮是忌神的講法、夫妻宮的星、好年份怎麼做、叮嚀
  await tool.selectOption('topics');
  await dv.getByRole('combobox', { name: '選擇專題' }).selectOption('love');
  await expect(m.locator('.master-verdict')).toContainText('阿公是「照顧付出型」：很會照顧人，也別忘了讓自己被照顧。');
  await openFull();
  // 理由全是要磨合的，結論不寫「感情能順順發展」（V2 6H）
  await expect(pts.filter({ hasText: '緣分不缺，相處要多花心思' })).toContainText('感情容易帶來壓力，相處多互相體諒；配偶宮（日支戌，代表婚姻生活的位置）是忌神，相處要多磨合，多體諒對方的個性。');
  await expect(pts.filter({ hasText: '相處容易有小摩擦' })).toContainText('主星是天機、太陰：感情裡愛分析，變化多，兩個人要常聊天、多溝通。');
  await expect(pts.filter({ hasText: '感情運旺：' })).toContainText('和另一半出遊、一起完成想做的事，排在這幾年；一個人的，多參加聚會、認識新朋友。');
  // 叮嚀是長輩「以後」那一句：12/18 看，2026 的流年剩不到三個月，感情年份從 2027 起（第三十七輪）。
  // 今年就是好年份時的「別等人來找：有伴的多一起出門走走…」在單元測試 love-old 用年中測
  await expect(m.locator('.master-close')).toContainText('日子照自己的步調過：先把身體顧好，生活圈多走動。');
  await expect(m).not.toContainText(BAD);

  // 自己（36 歲）：大人照舊（人生專題的好年份、紫微夫妻宮太陽）
  await who.selectOption(ME.id);
  await expect(m.locator('.master-verdict')).toContainText('「主動熱烈型」');
  await openFull();
  await expect(pts.filter({ hasText: '感情運旺：' })).toContainText('想認識人、告白、談婚嫁排在這幾年。');
  await tool.selectOption('ziwei');
  await openAll();
  await map.getByRole('button', { name: /^夫妻：/ }).click();
  await expect(detail).toContainText('感情與婚姻，也看你喜歡什麼樣的人。');
  await expect(detail).toContainText('對伴侶付出多，男生通常照顧家，女生容易遇到強勢的另一半。');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十四輪（2026/12/18）：家人關係看孩子不寫「慾望強」、血型照年紀講、長輩的愛的方式不寫追求、長輩事業區紫微講手上的工作與活動；判斷照算、大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：自己（王小明，36 歲，O 型）、小寶（6 歲，O 型）、舅公（1950/5/19 09:00 男，76 歲，O 型）、阿公（1948/6/6 14:00 男，78 歲）。
  // 改以前「從你的命盤看子女」看小寶寫「多才多藝、交際廣、慾望強」；小寶的血型寫「工作」「感情」、建議「學會授權」；
  // 舅公的綜合解讀感情區寫「追求時很主動」「容易被「…」的人吸引」「需要能一起玩的伴侶」「會主動追」，血型工具也是「會主動追」；
  // 阿公的事業區紫微寫「化忌在官祿：事業與工作容易牽掛」（同一頁的感情區已經講「手上的工作與活動」）
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', bloodType: 'O', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const JIU = { id: 'p-99999999999999ff', name: '舅公', gender: '男', relation: 'elder', bloodType: 'O', createdAt: at, raw: raw(1950, 5, 19, '09:00') };
  const GONG = { id: 'p-99999999999999ee', name: '阿公', gender: '男', relation: 'elder', createdAt: at, raw: raw(1948, 6, 6, '14:00') };
  await seed(page, [{ ...ME, bloodType: 'O' }, BAO, JIU, GONG]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const PURSUE = /追求時很主動|需要聊得來的伴侶|先當朋友再當情人|對伴侶很大方|的人吸引|需要能一起玩的伴侶|會主動追/;
  const openAll = async () => {
    for (let i = 0; i < 2; i += 1) {
      await page.evaluate(() => document.querySelectorAll('#view-destiny details').forEach((d) => { d.open = true; }));
      await settled(page, 'destiny');
    }
  };
  const area = (name) => dv.locator('#reading-systems details.area', { has: page.locator(':scope > summary', { hasText: name }) });
  const blood = dv.locator('#blood-tool');

  // 家人關係（看的是自己）：從你的命盤看子女，星的白話照小寶的年紀講
  await tab(page, 'destiny');
  await tool.selectOption('family');
  const bao = dv.locator('details.fam-pair').filter({ has: page.locator('.fam-who', { hasText: /^小寶（/ }) });
  await bao.locator('summary').click();
  await expect(bao.getByRole('heading', { name: '從你的命盤看子女' })).toBeVisible();
  await expect(bao).toContainText('紫微子女宮是武曲（廟）、貪狼（廟）：你眼中的子女務實、直接、重承諾，多才多藝、交際廣、想要的東西多。');
  await expect(bao).not.toContainText('慾望');

  // 血型：小寶的工作是將來的事、感情是長大以後的事，建議講分工（工作、感情收在摺疊裡，打開後換人、換工具都還開著）
  await who.selectOption(BAO.id);
  await tool.selectOption('blood');
  await openFold(page, 'blood');
  await expect(blood.getByRole('heading', { name: '將來的工作' })).toBeVisible();
  await expect(blood.getByRole('heading', { name: '長大後的感情' })).toBeVisible();
  await expect(blood.getByRole('heading', { name: '工作', exact: true })).toHaveCount(0);
  await expect(blood).toContainText('學會分工和傾聽');
  await expect(blood).not.toContainText('授權');

  // 血型：舅公（長輩）的感情不寫追求
  await who.selectOption(JIU.id);
  await expect(blood.getByRole('heading', { name: '感情', exact: true })).toBeVisible();
  await expect(blood).toContainText('熱情、保護慾強，對在乎的人會主動付出；也要留空間讓對方表達意見。');
  await expect(blood).not.toContainText(PURSUE);

  // 綜合解讀感情區：金星、第七宮、主命數、血型都照長輩講
  await tool.selectOption('reading');
  await expect(dv.getByRole('heading', { name: '舅公的老師解盤' })).toBeVisible();
  await openFold(page, 'reading');
  const love = area('感情');
  await expect(love).toContainText('金星牡羊座（愛的方式）：喜歡直接、熱烈的感情，對在乎的人很主動。');
  await expect(love).toContainText('第七宮（伴侶）在摩羯座：和「有責任感、目標明確，越老越有成就」的人最合得來。');
  await expect(love).toContainText('浪漫有趣，喜歡生活裡有人一起玩、一起找樂子。');
  await expect(love).toContainText('熱情、保護慾強，對在乎的人會主動付出；也要留空間讓對方表達意見。');
  await expect(love).not.toContainText(PURSUE);

  // 生命靈數工具：感情那一行和老師解盤照長輩講
  await tool.selectOption('numerology');
  await openAll();
  await expect(dv.getByText('感情：浪漫有趣，喜歡生活裡有人一起玩、一起找樂子。', { exact: true })).toBeVisible();
  await expect(dv.locator('section.master')).toContainText('感情：浪漫有趣，喜歡生活裡有人一起玩、一起找樂子。');
  await expect(dv).not.toContainText(PURSUE);

  // 人生專題感情：金星那一句
  await tool.selectOption('topics');
  await dv.getByRole('combobox', { name: '選擇專題' }).selectOption('love');
  await openAll();
  await expect(page.locator('#topic-master')).toContainText('金星（代表愛情和品味的行星）在牡羊座：喜歡直接、熱烈的感情，對在乎的人很主動。');
  await expect(page.locator('#topic-master')).not.toContainText(PURSUE);

  // 阿公：綜合解讀事業區紫微的四化講長輩手上的事，和感情區同一句
  await who.selectOption(GONG.id);
  await tool.selectOption('reading');
  await expect(dv.getByRole('heading', { name: '阿公的老師解盤' })).toBeVisible();
  await openFold(page, 'reading');
  const career = area('事業');
  await expect(career).toContainText('官祿有天機（化忌）、太陰（化權）：適合企劃、幕僚、技術與需要動腦的工作。');
  await expect(career).toContainText('化忌在官祿：手上的工作與活動容易牽掛、執著或卡關');
  await expect(career).not.toContainText('事業與工作');

  // 自己（36 歲）：大人照舊（第七宮講被誰吸引、血型會主動追、血型工具標題是工作、感情）
  await who.selectOption(ME.id);
  await expect(dv.getByRole('heading', { name: '我的老師解盤' })).toBeVisible();
  await openFold(page, 'reading');
  await expect(area('感情')).toContainText('的人吸引。');
  await expect(area('感情')).toContainText('熱情、保護慾強、會主動追；也要留空間讓對方表達意見。');
  await tool.selectOption('blood');
  await expect(blood.getByRole('heading', { name: '工作', exact: true })).toBeVisible();
  await expect(blood).toContainText('學會授權和傾聽');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十五輪（2026/12/18）：化權句先斷句再接名字、長輩的血型與生命靈數工具講擅長的領域（不列職業）、兩人裡有孩子時血型相處不寫家事和錢；判斷照算、大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：自己（王小明，36 歲，B 型）、小寶（6 歲，B 型）、阿傑（1988/3/3 08:00 男，38 歲，B 型）、
  // 舅公（1950/5/19 09:00 男，76 歲，O 型）、阿公（1948/6/6 14:00 男，78 歲，化權在官祿）。
  // 改以前：阿公的紫微寫「化權在官祿：手上的工作與活動阿公想掌控」；舅公的血型工具標題「工作」、底下一排「業務、管理、創業、公關、運動、軍警、專案負責人」，
  // 生命靈數工具寫「事業：…」；小寶和 B 型的我相處寫「家事和錢要先分工清楚」（配對頁也是）
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', bloodType: 'B', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const AJ = { id: 'p-5555555555555555', name: '阿傑', gender: '男', bloodType: 'B', createdAt: at, raw: raw(1988, 3, 3, '08:00') };
  const JIU = { id: 'p-99999999999999ff', name: '舅公', gender: '男', relation: 'elder', bloodType: 'O', createdAt: at, raw: raw(1950, 5, 19, '09:00') };
  const GONG = { id: 'p-99999999999999ee', name: '阿公', gender: '男', relation: 'elder', createdAt: at, raw: raw(1948, 6, 6, '14:00') };
  await seed(page, [{ ...ME, bloodType: 'B' }, BAO, AJ, JIU, GONG]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const openAll = async () => {
    for (let i = 0; i < 2; i += 1) {
      await page.evaluate(() => document.querySelectorAll('#view-destiny details').forEach((d) => { d.open = true; }));
      await settled(page, 'destiny');
    }
  };
  const blood = dv.locator('#blood-tool');
  const KID_BB = '玩得來、話題多，但兩個都隨性，約好的事和誰負責什麼要先講清楚。';
  const ADULT_BB = '玩得來、話題多，但兩個都隨性，家事和錢要先分工清楚。';
  const OLD_SO = '想找點事做（兼差、志工、幫家裡的忙），挑這一類最順手。';

  // 阿公的紫微：化權在官祿，名字前先斷句
  await tab(page, 'destiny');
  await who.selectOption(GONG.id);
  await tool.selectOption('ziwei');
  await openAll();
  await expect(dv).toContainText('化權在官祿：手上的工作與活動，阿公想掌控、有主導權，也容易較勁。');
  await expect(dv).not.toContainText('活動阿公想掌控');

  // 舅公的血型：工作那段標「擅長的領域」、補一句怎麼用，不列職業
  await who.selectOption(JIU.id);
  await tool.selectOption('blood');
  await openFold(page, 'blood');
  await expect(blood.getByRole('heading', { name: '擅長的領域' })).toBeVisible();
  await expect(blood.getByRole('heading', { name: '工作', exact: true })).toHaveCount(0);
  await expect(blood).toContainText('需要舞台和成就感，適合有目標、有挑戰的工作。');
  await expect(blood).toContainText(OLD_SO);
  await expect(blood.locator('#blood-work .chip')).toHaveCount(0);
  await expect(blood).not.toContainText('軍警');

  // 舅公的生命靈數（30／3）：事業那一行標「擅長的領域」，老師解盤的完整解讀同一個標題
  await tool.selectOption('numerology');
  await openAll();
  await expect(dv.getByText(`擅長的領域：適合表達、創意、教學與表演。${OLD_SO}`, { exact: true })).toBeVisible();
  await expect(dv.locator('section.master')).toContainText('擅長的領域：適合表達、創意、教學與表演。感情：');
  await expect(dv.locator('li', { hasText: /^事業：/ })).toHaveCount(0);

  // 小寶的血型：和名單上 B 型的人都用孩子的講法
  await who.selectOption(BAO.id);
  await tool.selectOption('blood');
  await expect(blood.locator('li', { hasText: /^我（B 型）：/ })).toHaveText(`我（B 型）：${KID_BB}`);
  await expect(blood.locator('li', { hasText: /^阿傑（B 型）：/ })).toHaveText(`阿傑（B 型）：${KID_BB}`);
  await expect(blood).not.toContainText('家事和錢');

  // 自己（36 歲）：和小寶用孩子的講法、和阿傑照大人；工作標題與職業照舊
  await who.selectOption(ME.id);
  await expect(blood.locator('li', { hasText: /^小寶（B 型）：/ })).toHaveText(`小寶（B 型）：${KID_BB}`);
  await expect(blood.locator('li', { hasText: /^阿傑（B 型）：/ })).toHaveText(`阿傑（B 型）：${ADULT_BB}`);
  await expect(blood.getByRole('heading', { name: '工作', exact: true })).toBeVisible();
  await expect(blood.locator('#blood-work .chip').first()).toBeVisible();

  // 配對（精準）：有孩子就不算（2027-01-02；以前我和小寶也給分數、列兩張星盤的戀人相位），我和阿傑照大人
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(BAO.id);
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('#match-minor h2')).toHaveText('我 × 小寶');
  await expect(mv.locator('.match-result section.card')).toHaveCount(1);
  await expect(mv.locator('.match-result')).not.toContainText(/B 型|家事和錢/);
  await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(AJ.id);
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('.match-result h2').first()).toHaveText('我 × 阿傑');
  await expect(mv.locator('.match-result')).toContainText(`B 型 × B 型：${ADULT_BB}（流行文化說法，不計分）`);

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十七輪（2026/12/18）：工作頁「幾個系統」同一個系統只算一次、依據標出借對宮、同一宮名只寫一次、系統之間用「；」；數字後面空一格；紫微老師卡借來的命宮主星標「借」；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：自己（王小明，36 歲，O 型；官祿宮沒有主星，借對宮的太陽、巨門）、小寶（2020/5/5 10:00 男，6 歲；命宮、官祿宮都沒有主星）、
  // 小安（2011/9/9 08:00 女，15 歲；主命數 4）。改以前：工作頁「公眾溝通型：4 個系統（紫微：官祿宮太陽、紫微：官祿宮巨門、
  // 占星：天頂雙子座、占星：太陽獅子座）」、深入說明「…，4 個依據都指向這一型」；小寶的綜合解讀「紫微（命宮天同）」、
  // 紫微老師卡徽章「命宮天同太陰」、「坐的是天同、太陰（命宮沒有主星，借對宮的星來看）」；小安「生命靈數 4都說到這一點」
  const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const AN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  await seed(page, [{ ...ME, bloodType: 'O' }, BAO, AN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const syn = (name) => dv.locator('section.card.master', { has: page.getByRole('heading', { name: `${name}的老師解盤` }) });
  const reading = async (name) => {
    await tool.selectOption('reading');
    await expect(dv.getByRole('heading', { name: `${name}的老師解盤` })).toBeVisible();
  };

  // 自己的工作頁：公眾溝通型是紫微、占星兩個系統（以前數成 4 個），借對宮的星標出來，系統之間用「；」
  await tab(page, 'destiny');
  await tool.selectOption('career');
  const fit = dv.locator('#job-talent');
  await fit.locator('details.master-full > summary').click();
  const votes = fit.locator('#job-votes ul.reasons > li');
  await expect(votes.first().locator('b')).toHaveText('公眾溝通型：');
  await expect(votes.first().locator('.count')).toHaveText('2 個系統');
  await expect(votes.first()).toContainText('（紫微：官祿宮借對宮太陽、巨門；占星：天頂雙子座、太陽獅子座）');
  await expect(votes.filter({ hasText: '研究分析型：' })).toContainText('2 個系統（八字：偏印格；紫微：官祿宮借對宮巨門、命宮天機、天梁）');
  // 票數下面的說明照新的算法講（以前寫「各投兩型」）
  await expect(fit.locator('#job-votes p.hint')).toContainText('同一個系統投到同一型，只算一票；兩個以上系統都投的才算天賦。');
  await expect(fit.locator('ol.points > li').first()).toContainText('紫微：官祿宮借對宮太陽、巨門；占星：天頂雙子座、太陽獅子座，都指向這一型。');
  // 「紫微：官祿宮」後面要嘛接「借對宮」（票數、天賦），要嘛接「（無主星，借對宮）」（各系統逐條的依據），不能直接接星名；
  // 「官祿宮三方四正」是 V2 B6 加的依據（不是星名）
  await expect(fit).not.toContainText(/\d 個依據|紫微：官祿宮(?!借對宮|（無主星，借對宮）|三方四正（)/);
  // V2 B6：紫微看官祿宮三方四正投票，依據寫出合起來最明顯的是哪幾型和三層四化落點；大限、流年講的是時間，不投票（票數說明講清楚）
  await expect(fit.locator('ul.reasons > li', { hasText: '紫微：官祿宮三方四正' })).toHaveText('紫微：官祿宮三方四正（官祿、夫妻、財帛、命宮）合起來最明顯的是公眾溝通型、助人服務型、研究分析型，吉凶參半。落在這四宮的四化，生年：太陽化祿在夫妻、太陰化科在財帛、天同化忌在財帛；大限（田宅，癸干）：巨門化權在夫妻、太陰化科在財帛；流年（丙午）：天同化祿在財帛、天機化權在命宮。');
  await expect(fit.locator('#job-votes p.hint')).toContainText('紫微看官祿宮的三方四正（官祿、夫妻、財帛、命宮）：官祿宮的星 2 分，另外三宮的星 1 分');
  await expect(fit.locator('#job-votes p.hint')).toContainText('大限、流年的四化講的是時間，只列在依據，不投票。');
  // 這十年的工作看大限四化，寫在十年大方向的紫微那一行
  await expect(dv.locator('#job-timeline')).toContainText('這十年的化權（巨門）、化科（太陰）落在官祿宮的三方四正，工作上比較能作主；名聲好、容易遇到貴人。');

  // 小寶：工作頁研究分析型是官祿宮借對宮的兩顆星和財帛宮巨門，算一個系統；綜合解讀、紫微老師卡的命宮標出借對宮
  await who.selectOption(BAO.id);
  await tool.selectOption('career');
  await expect(dv.locator('#job-votes ul.reasons > li', { hasText: '研究分析型：' })).toContainText('1 個系統（紫微：官祿宮借對宮天機、天梁、財帛宮巨門）');
  await reading('小寶');
  await expect(syn('小寶')).toContainText('紫微（命宮借對宮天同）');
  await expect(syn('小寶')).not.toContainText('紫微（命宮天同');
  await tool.selectOption('ziwei');
  const zm = dv.locator('section.master');
  await expect(zm.locator('.master-verdict .badge')).toHaveText('命宮借天同太陰');
  await expect(zm).toContainText('沒有主星，借對宮的天同、太陰來看。');
  await expect(zm).not.toContainText('坐的是天同');

  // 小安：愛的方式最後一個依據是生命靈數，數字後面空一格再接中文
  await who.selectOption(AN.id);
  await reading('小安');
  await expect(syn('小安')).toContainText('生命靈數 4 都說到這一點');
  // 逐行看（最內層的每個 li、p 自己的字）：整張卡的字會把相鄰兩行黏在一起（「穩重踏實：生命靈數 4」接下一行「細膩敏感…」），
  // 那不是畫面上看到的樣子
  const anLines = await syn('小安').locator('li, p').evaluateAll((els) => els.filter((e) => !e.querySelector('li, p')).map((e) => e.textContent));
  expect(anLines.filter((t) => /生命靈數 \d[\u4e00-\u9fff]/.test(t))).toEqual([]);

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十八輪（2026/12/18）：血型只算半家——工作頁票數寫「1 個系統＋血型」「只有血型」、靠血型湊的不算天賦；個性區、人生專題的「同斷」不靠血型湊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：自己（王小明，O 型）、舅公（1950/5/19 09:00 男，O 型）、阿傑（1988/3/3 08:00 男，B 型）、小安（2011/9/9 08:00 女，AB 型）。
  // 改以前：自己的工作頁「業務開拓型：2 個系統（占星：天頂雙子座、血型 O 型（流行文化））」、個性區多一項「有主見、能帶頭」（占星＋血型）、
  // 感情「占星、紫微、個性同斷」；舅公天賦第一名「管理決策型」（八字七殺格＋血型 O）、考試「紫微、生命靈數、血型同斷」；
  // 阿傑「創意表達型：3 個系統」、依據寫「…、血型 B 型（流行文化），都指向這一型」；小安考試「占星、血型同斷」
  const JIU = { id: 'p-99999999999999ff', name: '舅公', gender: '男', relation: 'elder', bloodType: 'O', createdAt: at, raw: raw(1950, 5, 19, '09:00') };
  const AJ = { id: 'p-5555555555555555', name: '阿傑', gender: '男', bloodType: 'B', createdAt: at, raw: raw(1988, 3, 3, '08:00') };
  const AN = { id: 'p-99999999999999aa', name: '小安', gender: '女', relation: 'child', bloodType: 'AB', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  await seed(page, [{ ...ME, bloodType: 'O' }, JIU, AJ, AN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const topic = async (id) => {
    await tool.selectOption('topics');
    await dv.getByRole('combobox', { name: '選擇專題' }).selectOption(id);
    return dv.locator('#topic-master');
  };
  const vote = (label) => dv.locator('#job-votes ul.reasons > li', { has: page.locator('b', { hasText: new RegExp(`^${label}：$`) }) });

  // 自己的工作頁：占星和血型投的業務開拓型、管理決策型是「1 個系統＋血型」，不算天賦（不是綠色）；票數下面說明血型只算半個
  await tab(page, 'destiny');
  await tool.selectOption('career');
  await expect(vote('業務開拓型').locator('.count')).toHaveText('1 個系統＋血型');
  await expect(vote('業務開拓型')).toContainText('（占星：天頂雙子座、血型 O 型（流行文化））');
  await expect(vote('業務開拓型')).toHaveClass(/tone-info/);
  await expect(vote('管理決策型')).toContainText('1 個系統＋血型（占星：太陽獅子座、血型 O 型（流行文化））');
  await expect(dv.locator('#job-votes ul.reasons > li.tone-good')).toHaveCount(3);
  await expect(dv.locator('#job-votes p.hint')).toContainText('血型是流行文化，也投兩型，但只算半個：靠血型湊成兩個的不算天賦。');
  // 個性區：「有主見、能帶頭」只有占星和血型說，不寫成至少兩個系統一致
  await tool.selectOption('reading');
  await expect(dv.getByRole('heading', { name: '我的老師解盤' })).toBeVisible();
  await expect(dv.locator('details.area', { has: page.locator('summary', { hasText: /^個性$/ }) }).locator('p.gold'))
    .toHaveText('好幾個系統都說你「愛思考、會分析」「會照顧人、重家庭」（每一項至少兩個系統一致），這是你最明顯、最值得參考的特質。');
  // 感情：愛的方式是占星、紫微同斷，不再多一個血型湊出來的「個性」
  const love = await topic('love');
  await expect(love).toContainText('占星、紫微同斷：你習慣主導，記得留空間給對方。');
  await expect(love).not.toContainText('個性同斷');

  // 舅公：管理決策型是八字七殺格加血型，天賦改成穩定制度型＋理財經營型；只有血型投的業務開拓型寫「只有血型」
  await who.selectOption(JIU.id);
  await tool.selectOption('career');
  await expect(dv.locator('#job-talent .master-verdict')).toContainText('舅公天賦屬穩定制度型＋理財經營型');
  await expect(vote('管理決策型')).toContainText('1 個系統＋血型（八字：七殺格、血型 O 型（流行文化））');
  await expect(vote('業務開拓型').locator('.count')).toHaveText('只有血型');
  await expect(vote('業務開拓型')).toContainText('（流行文化）');
  const jiuStudy = await topic('study');
  await expect(jiuStudy).toContainText('紫微、生命靈數同斷舅公「人緣好、善交際」');
  await expect(jiuStudy).not.toContainText('血型同斷');

  // 阿傑：創意表達型是紫微、占星兩個系統，血型放在後面講
  await who.selectOption(AJ.id);
  await tool.selectOption('career');
  await expect(vote('創意表達型').locator('.count')).toHaveText('2 個系統＋血型');
  const fit = dv.locator('#job-talent');
  await fit.locator('details.master-full > summary').click();
  await expect(fit.locator('ol.points > li').first()).toContainText('紫微：官祿宮借對宮太陰、占星：太陽雙魚座，都指向這一型，血型也這樣說。');

  // 小安：考試的讀書方法照占星、紫微同斷的個性，不寫「占星、血型同斷」
  await who.selectOption(AN.id);
  const anStudy = await topic('study');
  await expect(anStudy).toContainText('占星、紫微同斷小安「人緣好、善交際」');
  await expect(anStudy).not.toContainText('血型同斷');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第二十九輪（2026/12/18）：工作頁沒有一型兩家同斷時不說「天賦屬…」、標「說法分散」，只有一型同斷時不叫「第一名」；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：姨婆（1956/12/24 20:00 女，A 型）穩定制度型只有占星說、專業技術型只有八字說；小凱（2018/6/24 08:00 男，AB 型）也沒有一型兩家同斷；
  // 阿哲（1999/11/18 16:00 男，A 型）只有研究分析型是三個系統一致。
  // 改以前：姨婆深入說明「姨婆天賦屬穩定制度型＋專業技術型：…」、綠色標籤「穩定制度型」、「天賦第一名：穩定制度型」，總評「天賦：穩定制度型」；
  // 小凱總評「小凱天賦屬專業技術型…」；阿哲「天賦第一名：研究分析型」，後面沒有第二名
  const YIPO = { id: 'p-2929292929292929', name: '姨婆', gender: '女', relation: 'elder', bloodType: 'A', createdAt: at, raw: raw(1956, 12, 24, '20:00') };
  const ZHE = { id: 'p-292929292929292a', name: '阿哲', gender: '男', bloodType: 'A', createdAt: at, raw: raw(1999, 11, 18, '16:00') };
  const KAI = { id: 'p-292929292929292b', name: '小凱', gender: '男', relation: 'child', bloodType: 'AB', createdAt: at, raw: raw(2018, 6, 24, '08:00') };
  await seed(page, [ME, YIPO, ZHE, KAI]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const fit = dv.locator('#job-talent');
  const master = dv.locator('#job-master');
  const claims = fit.locator('ol.points > li .pt-claim');
  const talentPoint = master.locator('ol.points > li', { hasText: '天賦：沒有兩家同斷' });

  // 姨婆：深入說明照實講沒有兩家同斷，標籤「說法分散」不是綠色；兩點寫「只有一家說到」；總評不講天賦屬哪一型
  await tab(page, 'destiny');
  await who.selectOption(YIPO.id);
  await tool.selectOption('career');
  await expect(fit.locator('.master-verdict')).toContainText('姨婆的工作天賦沒有兩家同斷：穩定制度型、專業技術型各只有一家說到，先不下結論。');
  await expect(fit.locator('.master-verdict .badge')).toHaveText('說法分散');
  await expect(fit.locator('.master-verdict .badge')).toHaveClass(/\balt\b/);
  await fit.locator('details.master-full > summary').click();
  await expect(claims.nth(0)).toHaveText('只有一家說到：穩定制度型');
  await expect(claims.nth(1)).toHaveText('只有一家說到：專業技術型');
  // 姨婆 69 歲：第三十一輪起照長輩講，列「適合做的事」不列具體的工作
  await expect(fit.locator('ol.points > li', { hasText: '適合做的事（照這兩型分）' })).toHaveCount(1);
  await expect(fit).not.toContainText('天賦屬');
  await expect(fit).not.toContainText(/天賦第[一二]名/);
  await expect(master.locator('.master-verdict')).not.toContainText('天賦屬');
  await master.locator('details.master-full > summary').click();
  await expect(talentPoint).toHaveCount(1);
  await expect(talentPoint).toContainText('占星：天頂金牛座、太陽摩羯座都指向穩定制度型，八字：偏印格指向專業技術型，各只有一家說到，先不下結論。');

  // 阿哲：只有研究分析型同斷，那一點寫「天賦：研究分析型」，不叫第一名；斷語照舊、綠色標籤
  await who.selectOption(ZHE.id);
  await expect(fit.locator('.master-verdict')).toContainText('阿哲天賦屬研究分析型：邏輯清楚、判斷準。');
  await expect(fit.locator('.master-verdict .badge')).toHaveText('研究分析型');
  await expect(fit.locator('.master-verdict .badge')).toHaveClass(/\bgood\b/);
  await fit.locator('details.master-full > summary').click();
  await expect(claims.first()).toHaveText('天賦：研究分析型');
  await expect(fit).not.toContainText(/天賦第[一二]名/);

  // 小凱（孩子）：深入說明同樣說沒有兩家同斷；總評斷語不寫天賦屬，天賦那一點叫家人多觀察
  await who.selectOption(KAI.id);
  await expect(fit.locator('.master-verdict')).toContainText('小凱的工作天賦沒有兩家同斷：專業技術型、管理決策型各只有一家說到，先不下結論。');
  await expect(master.locator('.master-verdict')).not.toContainText('天賦屬');
  await master.locator('details.master-full > summary').click();
  await expect(talentPoint).toContainText('多接觸不同的活動，記下小凱做得最起勁的是哪一類，再定方向。');
  await expect(master).toContainText('社團、營隊、比賽：不同類的各試一種，玩一學期看看。');
  await expect(master).not.toContainText('用得到天賦');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十輪（2026/12/18）：人生專題看六十歲以上照長輩講——姑婆的財運、置產、考試與進修、健康不寫加薪、副業創業、買房強迫儲蓄、報考證照、保險先安排、過勞；判斷照算、大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：姑婆（1948/3/12 10:00 女，78 歲，B 型）、自己（王小明，36 歲）。改以前姑婆的財運寫「偏財旺，本業以外的財路多」
  // 「最適合：副業、專業接案、創業」「加薪、換工作、投資自己、置產排在這幾年」，連到工作頁寫「適合的工作和真實薪資」；
  // 置產寫「命無財庫，買房就是最好的強迫儲蓄」「買房、搬家多聽長輩的意見」；考試寫「讀書考試順」「報考證照、進修、申請學校排在這幾年」
  // 「技能證照、學歷與準備度」；健康寫「保險先安排好，作息正常、不過勞」「別過勞」
  const GUPO = { id: 'p-3030303030303030', name: '姑婆', gender: '女', relation: 'elder', bloodType: 'B', createdAt: at, raw: raw(1948, 3, 12, '10:00') };
  await seed(page, [ME, GUPO]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const pick = dv.getByRole('combobox', { name: '選擇專題' });
  const BAD = /加薪|換工作|真實薪資|本業|接案|創業|副業|升等|證照|申請學校|補習|大考|考古題|房貸|頭期款|強迫儲蓄|看房|多聽長輩|保險先安排|過勞|拼一下/;
  const m = page.locator('#topic-master');
  const verdict = m.locator('.master-verdict');
  const sum = m.locator('ol.master-sum > li');
  const close = m.locator('.master-close');
  const combos = m.locator('ul.combos');
  const pts = m.locator('ol.points > li');
  // 查老師的話（斷語、三行結論、叮嚀、完整解讀、搭配看）；標題旁的「名詞白話」是名詞定義、不分年紀（偏財的例子有「副業」），不在這裡查
  const noBad = async () => {
    for (const part of [verdict, m.locator('ol.master-sum'), close, m.locator('details.master-full'), combos]) await expect(part).not.toContainText(BAD);
  };
  const openFull = async () => {
    const full = m.locator('details.master-full');
    if (!(await full.evaluate((d) => d.open))) await full.locator(':scope > summary').click();
    await expect(full).toHaveAttribute('open', '');
  };

  await who.selectOption(GUPO.id);
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');

  // 財運：哪一型、最適合的賺錢方式、財運旺的年份怎麼做、叮嚀、比一比的名稱與註記、連到工作頁的說明
  await pick.selectOption('money');
  await expect(verdict).toContainText('姑婆偏財旺，固定收入以外的進帳多；財來接得住。');
  await expect(sum.filter({ hasText: '最適合：兼差、專長變現、做生意' })).toHaveCount(1);
  // V2 A3（中和盤的次要喜用改取和主要喜用相生的）後姑婆的次要喜用從金換成土：2030 的分數比 2031 高、標「最旺」
  // （單元測試 topics-old 同一句已改）；長輩講法和年份都沒變
  await expect(sum.filter({ hasText: '財運旺：2030（82 歲）最旺、2031（83 歲）' })).toContainText('資產安排、大筆的錢要動，排在這幾年。');
  await expect(close).toContainText('現在先守住存款：財運到了自然接得住，不用急。');
  await expect(combos).toContainText('擅長的事、想找點事做時參考');
  await openFull();
  const ch = m.locator('#topic-channels');
  await ch.locator(':scope > summary').click();
  await expect(ch).toHaveAttribute('open', '');
  await expect(ch).toContainText('固定收入（薪水、退休金、租金）');
  await expect(ch.locator('li', { hasText: '做生意、開店' })).toContainText('先小規模試，養老的錢不拿去投入。');
  await noBad();

  // 置產與居家：有沒有財庫的講法、宜整修搬家的年份、和家人商量、叮嚀
  await pick.selectOption('home');
  await expect(verdict).toContainText('姑婆命無財庫，房子、存款要靠規矩守。');
  // 12/18 看，2026 的流年剩不到三個月，年份從 2027 起（第三十七輪）：叮嚀是「以後」那一句，長輩版不寫頭期款。
  // 今年就是好年份時的「要整修、換屋的，資金先備好…就動手」在單元測試 topics-old 用年中測
  await expect(sum.filter({ hasText: '宜整修、搬家：2027（79 歲）最好、2035（87 歲）' })).toContainText('整修、換屋、房子的安排，排在這幾年。');
  await expect(close).toContainText('資金先備好：時機到了再出手，不用急。');
  await openFull();
  await expect(pts.filter({ hasText: '和房子、家人有緣' })).toContainText('房子的事多和家人商量，家人是姑婆的助力。');
  await noBad();

  // 考試與進修：文昌、宜進修的年份、叮嚀、連到工作頁的說明。2028 只碰到文昌年、別的條件都沒有，不算好年份（2026-12-23 起神煞只往上加）
  await pick.selectOption('study');
  await expect(verdict).toContainText('姑婆命帶文昌，學新東西快。');
  await expect(sum.filter({ hasText: '宜進修：2033（85 歲）、2034（86 歲）、2035（87 歲）最好' })).toContainText('想學的課、想培養的興趣，排在這幾年開始。');
  await expect(close).toContainText('想學的先列出來，慢慢準備：學東西不分年紀。');
  await expect(combos).toContainText('擅長的事、想找點事做時參考');
  await openFull();
  await noBad();

  // 健康：要多照顧的年份怎麼做（三行結論是短版）、水的保養
  await pick.selectOption('health');
  await expect(sum.filter({ hasText: '身體要多照顧：2026（78 歲）、2027（79 歲）' })).toContainText('作息正常、量力而為，起身、上下樓慢一點。');
  await openFull();
  await expect(pts.filter({ hasText: '身體要多照顧：' })).toContainText('這幾年健康檢查按時做，作息正常、量力而為。');
  await expect(pts.filter({ hasText: '「水」太旺也是負擔' })).toContainText('別憋尿、多喝水、別累過頭，腰部保暖。');
  await noBad();

  // 自己（36 歲）：大人照舊
  await who.selectOption(ME.id);
  await expect(sum.filter({ hasText: '身體要多照顧：2026（36 歲）、2032（42 歲）' })).toContainText('保險先安排好，作息正常、不過勞。');
  await pick.selectOption('money');
  await expect(verdict).toContainText('是正財命，錢靠本業穩穩累積；財來接得住。');
  await expect(sum.filter({ hasText: '財運旺：2027（37 歲）、2034（44 歲）、2036（46 歲）' })).toContainText('談加薪、接案子、投資自己排在這幾年。');
  await expect(combos).toContainText('適合的工作和真實薪資');
  await pick.selectOption('home');
  await expect(verdict).toContainText('命無財庫，買房就是最好的強迫儲蓄。');
  await pick.selectOption('study');
  await expect(sum.filter({ hasText: '考運旺：2027（37 歲）' })).toContainText('報考證照、進修、申請學校排在這幾年。');
  await expect(combos).toContainText('技能證照、學歷與準備度');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十一輪（2026/12/18）：工作與未來方向看六十歲以上照長輩講——姑婆的總評、深入說明、時間軸不寫轉行、面試、遞辭呈、升官年，不列新興產業、AI 時代，表單不問年資、能撐多久、想何時換；大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：姑婆（1948/3/12 10:00 女，78 歲，B 型）、阿成（1979/12/16 21:00 男，47 歲，AB 型）、自己（王小明，36 歲）。
  // 改以前姑婆的工作頁：總評「姑婆天賦屬自由獨立型，最合「未分類其他個人服務工作人員」；先填…老師再幫你比、排時間」、
  // 三行「轉行也可以考慮：「經營者／老闆」「水電／冷氣技師」」「2031（83 歲）是轉換的好時機」「面試、簽約、遞辭呈的日子…」、
  // 叮嚀「先拚…方向定了就專心準備」；深入說明「行業挑屬火、金的」「具體的工作」；工作運 30 年＋升官年、綜合推薦、新興產業 13 個、
  // AI 時代；大運「重點是競爭。適合強化自己的不可取代性」；表單問做了多久、收入變少能撐多久、工作型態、每週能學多久、想什麼時候換
  const GUPO = { id: 'p-3131313131313131', name: '姑婆', gender: '女', relation: 'elder', bloodType: 'B', createdAt: at, raw: raw(1948, 3, 12, '10:00') };
  const CHENG = { id: 'p-313131313131313a', name: '阿成', gender: '男', bloodType: 'AB', createdAt: at, raw: raw(1979, 12, 16, '21:00') };
  // 叔公（1942/2/10 10:00 男，84 歲）做過測驗（外向性 30＝I 人）。改以前測驗卡寫「專業技術、幕後、研究型的位置比較順」
  // 「這份結果會用在上面的「綜合推薦」」，長輩的工作頁沒有綜合推薦
  const SHUGONG = { id: 'p-313131313131313b', name: '叔公', gender: '男', relation: 'elder', createdAt: at, raw: raw(1942, 2, 10, '10:00'),
    quiz: { v: 1, at: '2026-12-01', riasec: { R: 30, I: 70, A: 55, S: 60, E: 40, C: 50 }, big5: { E: 30, A: 60, C: 55, S: 50, O: 65 } } };
  await seed(page, [ME, GUPO, CHENG, SHUGONG]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const master = dv.locator('#job-master');
  const fit = dv.locator('#job-talent');
  const tl = dv.locator('#job-timeline');
  const sel = (label) => dv.locator(`#job-plan select[aria-label="${label}"]`);
  // 找工作、換工作才用得到的字（老師總評、深入說明、時間軸都不該出現）
  const JOB_HUNT = /轉行|轉職|換跑道|面試|遞辭呈|辭職|履歷|升遷|加薪|裸辭|好時機|建議路線|升官|往上走|跳板|下班時間|週末/;

  await tab(page, 'destiny');
  await who.selectOption(GUPO.id);
  await tool.selectOption('career');

  // 老師總評：天賦照算（自由獨立型），講想找點事做時怎麼用；三行只有「哪一年適合開始新的事」；叮嚀照天賦換，不重講斷語
  await expect(master.locator('.master-verdict')).toContainText('姑婆天賦屬自由獨立型，想找點事做就接一點零工、當顧問，或自己安排旅行，時間自己排。');
  await expect(master.locator('ol.master-sum > li')).toHaveCount(1);
  await expect(master.locator('ol.master-sum > li').first()).toContainText('2028（80 歲）適合開始新的事');
  await expect(master.locator('ol.master-sum > li').first()).toContainText('2032（84 歲）、2035（87 歲）流年要守，那兩年新的事先緩，顧好身體。');
  await expect(master.locator('.master-close')).toContainText('自由歸自由，吃飯、睡覺照樣固定。');
  await expect(master.locator('.master-verdict .badge')).toHaveCount(0);

  // 深入說明：標題、吃力的是「事」、不排行業和具體的工作，改列適合做的事
  await expect(fit.locator('.card-head h2')).toHaveText('姑婆適合做什麼（深入說明）');
  const claims = fit.locator('ol.points > li .pt-claim');
  await expect(claims.filter({ hasText: '比較吃力：專業技術型的事' })).toHaveCount(1);
  await expect(claims.filter({ hasText: '適合做的事（照天賦分）' })).toHaveCount(1);
  await expect(claims.filter({ hasText: /^行業挑屬|^具體的工作/ })).toHaveCount(0);

  // 時間軸：未來 10 年、動穩守，標出適合開始新的事的年份，不排升官年；大運照長輩的十年講
  await expect(tl.locator('.card-head h2')).toHaveText('做事的時機：未來 10 年');
  // V2 A3 後姑婆的次要喜用從金換成土，2033（癸丑，85 歲）也標「動」；長輩講法（適合開始新的事、不排升官年）照舊
  await expect(tl.locator('#job-go')).toHaveText('未來 10 年適合開始新的事：2028（80 歲）、2030（82 歲）、2033（85 歲）。');
  await expect(tl.locator('#job-promo')).toHaveCount(0);
  await expect(tl.locator('ol.career-years > li')).toHaveCount(10);
  await expect(tl.locator('#job-years-later')).toHaveCount(0);
  await expect(tl.locator('ul.reasons > li', { hasText: '走「劫財」大運' })).toContainText('重點是花費與人情往來。人情往來、聚會變多，量力而為。別作保、別借大筆錢，留意詐騙。');
  await expect(tl.locator('ul.reasons > li', { hasText: '起換「比肩」大運' })).toContainText('重點轉為自主、獨立，想照自己的步調過日子，時間和興趣自己安排。');

  // 不列綜合推薦、新興產業、AI 時代
  await expect(dv.locator('#job-recommend')).toHaveCount(0);
  await expect(dv.locator('.ai-box')).toHaveCount(0);
  await expect(dv.locator('summary', { hasText: '新興產業適不適合' })).toHaveCount(0);
  for (const part of [master, fit, tl]) await expect(part).not.toContainText(JOB_HUNT);

  // 表單：先收起來；不問做了多久、能撐多久、工作型態、每週能學多久、想什麼時候換（學歷、科系照問）
  await expect(dv.locator('#job-form')).not.toHaveAttribute('open', '');
  await expect(dv.locator('#job-plan .card-head')).toContainText('現在的工作（退休也可以選）、最在意的事、想做的工作；都可以不填');
  for (const label of ['做了多久', '收入變少能撐多久', '工作型態', '每週能學多久', '想什麼時候換']) await expect(sel(label), label).toHaveCount(0);
  for (const label of ['學歷', '科系', '姑婆最在意的']) await expect(sel(label), label).toHaveCount(1);
  await expect(dv.locator('#job-extra p.hint')).toHaveText('技能、證照、科系決定「準備度」：已經會的，做起來就比較順手。以前工作、軍中、興趣學的都算。');

  // 叔公（84 歲，做過測驗）：測驗卡講挑什麼樣的事做、結果拿去和命盤的天賦對照，不寫綜合推薦、對外窗口；老師總評的測驗那一點也一樣
  await who.selectOption(SHUGONG.id);
  const quiz = dv.locator('#quiz-card');
  await expect(quiz).toContainText('獨處、專心做事最有精神：手作、閱讀、園藝這類可以自己來的事比較順；常和人互動的事也做得來，記得排獨處充電的時間。');
  await expect(quiz.locator('p.hint', { hasText: '這份結果會拿去' })).toHaveText('這份結果會拿去和命盤說的天賦對照（看「叔公適合做什麼（深入說明）」），選了想做的工作也會比興趣相不相符；不混進命理的天賦投票。');
  await expect(quiz).toContainText('所以本 App 不用四個字母下判斷，對照用的是上面的分數。');
  await expect(quiz).not.toContainText(/綜合推薦|對外窗口|帶團隊/);
  await expect(master.locator('ol.points > li', { hasText: '測驗：興趣' })).toContainText('想做的事挑興趣相符的；測驗和命盤合不合，看「叔公適合做什麼（深入說明）」。');
  for (const part of [master, fit, tl]) await expect(part).not.toContainText(JOB_HUNT);

  // 阿成（47 歲，看別人）：照舊列新興產業、AI 時代、綜合推薦、升官年、30 年，寫阿成的名字
  await who.selectOption(CHENG.id);
  await expect(fit.locator('.card-head h2')).toHaveText('阿成適合什麼工作（深入說明）');
  await expect(dv.locator('.ai-box')).toContainText('AI 時代，阿成可以這樣做：');
  await expect(dv.locator('summary', { hasText: /^新興產業適不適合阿成（\d+ 個）$/ })).toHaveCount(1);
  await expect(dv).toContainText('「木」是阿成的喜用');
  await expect(dv.locator('#job-recommend')).toHaveCount(1);
  await expect(tl.locator('.card-head h2')).toHaveText('工作運：未來 30 年');
  await expect(tl.locator('#job-promo')).toHaveCount(1);
  for (const label of ['做了多久', '收入變少能撐多久', '工作型態', '每週能學多久', '想什麼時候換']) await expect(sel(label), label).toHaveCount(1);

  // 自己（36 歲）：大人照舊
  await who.selectOption(ME.id);
  await expect(fit.locator('.card-head h2')).toHaveText('你適合什麼工作（深入說明）');
  await expect(master.locator('ol.master-sum > li', { hasText: '是轉換的好時機' })).toHaveCount(1);
  await expect(tl.locator('#job-promo')).toHaveCount(1);
  // 表單大人也先收著（V2 U7）：以前整張攤開，老師總評排在一屏半之後
  await expect(dv.locator('#job-form')).not.toHaveAttribute('open', '');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十二輪（2026/12/18）：大人的工作時間軸排到 60 歲以後——那幾年講成動、穩、守，不標升官年，「要等到哪一年」只算 60 歲前；大運、前三年的做法照那一年的年紀；準備度提示寫名字；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：大舅（1971/5/17 20:00 男，55 歲，「讓分析更準」只填了學歷）、姑丈（1967/1/3 12:00 男，59 歲）、
  // 堂叔（1971/5/3 13:00 男，55 歲）、自己（王小明，36 歲）。
  // 改以前大舅的工作運寫「近 5 年沒有升官年，要等到 2039（68 歲）正官年。」「之後的升官年：2048（77 歲）七殺年。」，
  // 60 歲以後的年份照樣標衝、寫「機會與副業」「穩定收入」；2035 年起的大運寫「可以提早準備：跑業務、開發客戶、經營副業」；
  // 「本事能去哪裡」原樣印出「再補幾項${who}會的」。二伯（1967/1/1 12:00）寫「近 5 年就有升官年：2030（63 歲）正官年。」，
  // 2027（60 歲）「這一年做什麼」寫「做作品、經營個人品牌、享受工作」。
  // V2 A3（中和盤的次要喜用改取和主要喜用相生的）後，大舅的次要喜用從土換成水、二伯從金換成火：大舅 68、77 歲那兩年變成「穩」，
  // 二伯今年變成衝的年份，上面的情境示範不到。以前標升官的那兩列改看堂叔（64 歲 2035 正官、73 歲 2044 七殺，照大人版算是衝的官殺年），
  // 二伯換成晚兩天生的姑丈（前三年一樣是守、守、動）；大舅其他斷言不受喜用影響、照舊。單元 career-timeline-old 同一批人
  const DAJIU = { id: 'p-323232323232323b', name: '大舅', gender: '男', createdAt: at, raw: raw(1971, 5, 17, '20:00'), career: { edu: 'hs' } };
  const GUZHANG = { id: 'p-323232323232323c', name: '姑丈', gender: '男', createdAt: at, raw: raw(1967, 1, 3, '12:00') };
  const TANGSHU = { id: 'p-323232323232323f', name: '堂叔', gender: '男', createdAt: at, raw: raw(1971, 5, 3, '13:00') };
  // 小舅：和大舅同一天生、沒填出生時間（各時辰的比例）；三叔：1966/12/25 10:00 男，今天 59 歲、今年就滿 60（整條時間軸都在 60 歲以後）
  const XIAOJIU = { id: 'p-323232323232323e', name: '小舅', gender: '男', createdAt: at, raw: raw(1971, 5, 17, '') };
  const SANSHU = { id: 'p-323232323232323d', name: '三叔', gender: '男', createdAt: at, raw: raw(1966, 12, 25, '10:00') };
  await seed(page, [ME, DAJIU, GUZHANG, TANGSHU, XIAOJIU, SANSHU]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const tl = dv.locator('#job-timeline');
  // 每一年：歲數、衝穩守（60 歲起是動穩守）、有沒有升官的標籤、那一年的重點
  const rows = () => tl.locator('ol.career-years > li').evaluateAll((lis) => lis.map((li) => ({
    age: Number(li.querySelector('.cy-head small').textContent.match(/\d+/)[0]),
    mode: li.querySelector('.cy-head .badge').textContent,
    promo: Boolean(li.querySelector('.cy-promo')),
    focus: li.querySelector('.cy-focus').textContent,
    share: li.querySelector('.cy-share') ? li.querySelector('.cy-share').textContent : '',
  })));
  const LEGEND = '升官＝正官年：官星到位，主升遷、名分；扛責升＝七殺年：權責加重，扛得住就升（只算 60 歲前衝的年份）。60 歲起：動＝適合開始新的事：學東西、出門走走、接下想做的事；穩＝照自己的步調過，維持就好；守＝量力而為：新的事先緩，顧好身體和積蓄。';

  await tab(page, 'destiny');
  await who.selectOption(DAJIU.id);
  await tool.selectOption('career');
  await expect(tl.locator('.card-head h2')).toHaveText('工作運：未來 30 年');
  // 60 歲前（2026–2030）沒有官星年，也沒有衝的年份；60 歲以後的年份講成動、穩、守
  await expect(tl.locator('#job-promo')).toHaveText('60 歲前沒有升官年，也沒有衝的年份：以累積實力、守住位子為主。');
  await expect(tl.locator('.cy-promo')).toHaveCount(0);
  const r1 = await rows();
  expect(r1).toHaveLength(30);
  expect(r1.filter((y) => y.age < 60).map((y) => y.mode).filter((m) => !/^(衝|穩|守)$/.test(m))).toEqual([]);
  expect(r1.filter((y) => y.age >= 60).map((y) => y.mode).filter((m) => !/^(動|穩|守)$/.test(m))).toEqual([]);
  await expect(tl.locator('p.muted.small', { hasText: '升官＝' })).toContainText(LEGEND);
  // 大運：2035 年起（虛歲 65 歲）那一步照長輩講
  const nextYun = tl.locator('ul.reasons > li', { hasText: '起換「偏財」大運' });
  await expect(nextYun).toContainText('2035 年（虛歲 65 歲）起換「偏財」大運 丙戌：重點轉為人脈與活動，朋友、聚會、活動多，人脈活絡。');
  await expect(nextYun).not.toContainText('可以提早準備');
  // 只填學歷：還沒有準備度到 60 的工作，提示寫大舅（以前原樣印出「${who}」）
  const hint = dv.locator('#job-ability p.muted', { hasText: '目前選的技能、證照' });
  await expect(hint).toHaveText('目前選的技能、證照還沒有準備度到 60 的工作：再補幾項大舅會的（軍中、興趣學的都算），或看想做的工作「可以考的證照」。');
  await expect(dv.locator('#job-ability')).not.toContainText('${');

  // 堂叔（55 歲）：60 歲前（2026–2030）都是守；64 歲（2035 正官）、73 歲（2044 七殺）照大人版算是衝的官殺年，
  // 以前標升官，60 歲起標「動」、不標升官，重點換長輩的講法（名聲與責任、壓力與挑戰）
  await who.selectOption(TANGSHU.id);
  await expect(tl.locator('#job-promo')).toHaveText('60 歲前沒有升官年，也沒有衝的年份：以累積實力、守住位子為主。');
  await expect(tl.locator('.cy-promo')).toHaveCount(0);
  const r6 = await rows();
  expect(r6.find((y) => y.age === 64)).toEqual({ age: 64, mode: '動', promo: false, focus: '名聲與責任', share: '' });
  expect(r6.find((y) => y.age === 73)).toEqual({ age: 73, mode: '動', promo: false, focus: '壓力與挑戰', share: '' });

  // 姑丈（59 歲）：60 歲前只剩今年；60、61 歲那兩年「這一年做什麼」照長輩講，59 歲那年照舊
  await who.selectOption(GUZHANG.id);
  await expect(tl.locator('#job-promo')).toHaveText('60 歲前沒有升官年，也沒有衝的年份：以累積實力、守住位子為主。');
  await expect(tl.locator('.cy-promo')).toHaveCount(0);
  const r2 = await rows();
  expect(r2.slice(0, 3).map((y) => [y.age, y.mode])).toEqual([[59, '守'], [60, '守'], [61, '動']]);
  const first3 = tl.locator('ol.career-years').first().locator(':scope > li');
  // 59 歲（2026 劫財）照大人版；60 歲（2027 比肩）、61 歲（2028 傷官）換長輩版，不寫大人版的「找夥伴、組團隊」「轉職、創業」
  await expect(first3.nth(0).locator('details.more').first()).toContainText('強化自己的不可取代性');
  await expect(first3.nth(1).locator('details.more').first()).toContainText('想照自己的步調過日子，時間和興趣自己安排');
  await expect(first3.nth(1)).not.toContainText('找夥伴、組團隊、獨立接案');
  await expect(first3.nth(2).locator('details.more').first()).toContainText('想法多、想改變現狀，適合學新東西、做有興趣的事');
  await expect(first3.nth(2)).not.toContainText('轉職、創業、提出新做法');
  await expect(tl.locator('ul.reasons > li', { hasText: '起換「比肩」大運' })).toContainText('2027 年（虛歲 61 歲）起換「比肩」大運 丁未：重點轉為自主、獨立，想照自己的步調過日子，時間和興趣自己安排。');

  // 小舅（沒填出生時間）：各時辰的比例 60 歲起寫「是動」、不寫升官年；第一個升官年只看 60 歲前
  await who.selectOption(XIAOJIU.id);
  await expect(tl.locator('#job-promo')).toContainText('60 歲前沒有升官年，也沒有衝的年份：以累積實力、守住位子為主。');
  // V2 A3 後 13 種出生時間裡有 5 種（丑、申、酉、戌、亥時）的次要喜用改了，第一個升官年的比例跟著變；照樣只列 60 歲前的年份
  await expect(tl.locator('#job-promo')).toContainText('沒填出生時間，第一個升官年看時辰：2029（58 歲）占近兩成、60 歲前都沒有的占八成多。');
  const r4 = await rows();
  const oldShares = r4.filter((y) => y.age >= 60 && y.share).map((y) => y.share);
  expect(oldShares.length).toBeGreaterThan(0);
  expect(oldShares.filter((t) => !/^出生時間：\S+是動$/.test(t))).toEqual([]);
  expect(r4.filter((y) => y.age < 60 && y.share).map((y) => y.share).filter((t) => !/是衝/.test(t))).toEqual([]);

  // 三叔（今天 59 歲、今年滿 60）：整條時間軸都在 60 歲以後，和長輩一樣只排 10 年、講哪幾年適合開始新的事
  await who.selectOption(SANSHU.id);
  await expect(tl.locator('.card-head h2')).toHaveText('做事的時機：未來 10 年');
  await expect(tl.locator('#job-go')).toHaveText('未來 10 年適合開始新的事：2031（65 歲）。');
  await expect(tl.locator('#job-promo')).toHaveCount(0);
  const r5 = await rows();
  expect(r5.map((y) => y.age)).toEqual([60, 61, 62, 63, 64, 65, 66, 67, 68, 69]);
  expect(r5.map((y) => y.mode).filter((m) => !/^(動|穩|守)$/.test(m))).toEqual([]);
  await expect(tl.locator('p.muted.small').last()).toHaveText('動＝適合開始新的事：學東西、出門走走、接下想做的事；穩＝照自己的步調過，維持就好；守＝量力而為：新的事先緩，顧好身體和積蓄。');

  // 自己（36 歲）：59 歲那年（2049）的升官年照算；60 歲起（2050–2055）講成動穩守，前面照舊
  await who.selectOption(ME.id);
  await expect(tl.locator('#job-promo .gold')).toHaveText('近 5 年沒有升官年，要等到 2049（59 歲）正官年。');
  const r3 = await rows();
  expect(r3.filter((y) => y.promo).map((y) => y.age)).toEqual([59]);
  expect(r3.filter((y) => y.age >= 60).map((y) => y.mode)).toEqual(['守', '守', '穩', '穩', '動', '動']);
  expect(r3.filter((y) => y.age < 60).map((y) => y.mode).filter((m) => !/^(衝|穩|守)$/.test(m))).toEqual([]);

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十三輪（2026/12/18）：老師總評不把 60 歲以後的年份講成換工作；今年滿 60 的三叔整頁照長輩講（總評、深入說明、表單和時間軸同一套）；大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：三叔（1966/12/25 10:00 男，今天 59 歲、今年滿 60）、姑丈（1967/1/3 12:00 男，59 歲）、
  // 表舅（1971/3/9 12:00 男，55 歲，只填了學歷）、小舅（1971/5/17、沒填出生時間）、自己（王小明，36 歲）；三叔、姑丈、小舅和第三十二輪同一組。
  // 改以前三叔的時間軸是長輩版（做事的時機：未來 10 年），老師總評、深入說明、表單卻是大人版：
  // 「三叔天賦屬穩定制度型，最合「供給、配送及倉儲經理人員」；先填…」「2031（65 歲）是轉換的好時機」「面試、簽約、遞辭呈的日子…」、
  // 綜合推薦、AI 時代、「行業挑屬水、金的」「具體的工作」。其他人的總評把 60 歲以後的年份講成換工作：
  // 二伯（1967/1/1 12:00）「2028（61 歲）是轉換的好時機」、大舅（1971/5/17 20:00）「2035（64 歲）是轉換的好時機」、
  // 小舅「2031（60 歲）是轉換的好時機」，同一頁的時間軸那幾年是動、穩、守（第三十二輪）。
  // V2 A3（中和盤的次要喜用改取和主要喜用相生的）後二伯的次要喜用從金換成火（今年變成衝的年份）、大舅從土換成水（2030 變成要守的年份，
  // 60 歲前沒有能轉換的年份），上面的情境不成立：二伯換成姑丈、大舅換成表舅（單元 career-plan-60 同樣換人）
  const BIAOJIU = { id: 'p-323232323232323a', name: '表舅', gender: '男', createdAt: at, raw: raw(1971, 3, 9, '12:00'), career: { edu: 'hs' } };
  const GUZHANG = { id: 'p-323232323232323c', name: '姑丈', gender: '男', createdAt: at, raw: raw(1967, 1, 3, '12:00') };
  const XIAOJIU = { id: 'p-323232323232323e', name: '小舅', gender: '男', createdAt: at, raw: raw(1971, 5, 17, '') };
  const SANSHU = { id: 'p-323232323232323d', name: '三叔', gender: '男', createdAt: at, raw: raw(1966, 12, 25, '10:00') };
  // 四嬸（1966/12/31 08:00 女，今天 59 歲、今年滿 60，做過測驗、外向性 30＝I 人）：改以前測驗卡照大人講——
  // 「專業技術、幕後、研究型的位置比較順」「本 App 不用四個字母推薦工作，綜合推薦用的是上面的分數」，同一頁卻沒有綜合推薦
  const SISHEN = { id: 'p-323232323232323f', name: '四嬸', gender: '女', createdAt: at, raw: raw(1966, 12, 31, '08:00'),
    quiz: { v: 1, at: '2026-12-01', riasec: { R: 30, I: 70, A: 55, S: 60, E: 40, C: 50 }, big5: { E: 30, A: 60, C: 55, S: 50, O: 65 } } };
  await seed(page, [ME, BIAOJIU, GUZHANG, XIAOJIU, SANSHU, SISHEN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const master = dv.locator('#job-master');
  const sum = master.locator('ol.master-sum > li');
  const fit = dv.locator('#job-talent');
  const tl = dv.locator('#job-timeline');
  const sel = (label) => dv.locator(`#job-plan select[aria-label="${label}"]`);
  const JOB_HUNT = /轉行|轉職|換跑道|面試|遞辭呈|辭職|履歷|升遷|加薪|裸辭|好時機|建議路線|升官|往上走|跳板|下班時間|週末/;
  // 老師總評裡（斷語、三行結論、完整解讀、叮嚀）把 60 歲以後的年份配上換工作、升遷的句子
  const workAt60 = async () => (await master.locator('.master-verdict, ol.master-sum > li, ol.points > li, .master-close').allTextContents())
    .filter((t) => [...t.matchAll(/\d{4}(?: 年)?（(\d+) 歲）/g)].some((x) => Number(x[1]) >= 60) && /轉換|衝的|升遷|加薪|遞辭呈|面試|簽約|離職|裸辭|開新局|再轉/.test(t));

  await tab(page, 'destiny');
  await who.selectOption(SANSHU.id);
  await tool.selectOption('career');
  // 三叔：總評、深入說明、時間軸都是長輩版，講的年份對得上（2031（65 歲）適合開始新的事）
  await expect(master.locator('.master-verdict')).toContainText('三叔天賦屬管理決策型，想找點事做就出面張羅社區、社團、宗親會的事，拿主意、分派工作。');
  await expect(sum).toHaveCount(1);
  await expect(sum.first()).toContainText('2031（65 歲）適合開始新的事');
  // 12/18 今年的流年剩不到兩個月（立春 2/4 換年），叮嚀不再拿今年要守來排（第三十六輪）
  await expect(sum.first()).toContainText('2027（61 歲）、2029（63 歲）流年要守，那兩年新的事先緩，顧好身體。');
  await expect(sum.first()).not.toContainText('2026（60 歲）流年');
  await expect(master.locator('.master-close')).toContainText('大方向自己定，跑腿的事放手給年輕人。');
  await expect(fit.locator('.card-head h2')).toHaveText('三叔適合做什麼（深入說明）');
  const fitClaims = fit.locator('ol.points > li .pt-claim');
  await expect(fitClaims.filter({ hasText: '適合做的事（照天賦分）' })).toHaveCount(1);
  await expect(fitClaims.filter({ hasText: /^行業挑屬|^具體的工作/ })).toHaveCount(0);
  await expect(tl.locator('.card-head h2')).toHaveText('做事的時機：未來 10 年');
  await expect(tl.locator('#job-go')).toHaveText('未來 10 年適合開始新的事：2031（65 歲）。');
  await expect(dv.locator('#job-recommend')).toHaveCount(0);
  await expect(dv.locator('.ai-box')).toHaveCount(0);
  for (const part of [master, fit, tl]) await expect(part).not.toContainText(JOB_HUNT);
  for (const label of ['做了多久', '收入變少能撐多久', '想什麼時候換']) await expect(sel(label), label).toHaveCount(0);

  // 四嬸：測驗卡也照長輩講（挑什麼樣的事做、結果拿去和天賦對照），不寫綜合推薦、對外窗口
  await who.selectOption(SISHEN.id);
  const quiz = dv.locator('#quiz-card');
  await expect(quiz).toContainText('獨處、專心做事最有精神：手作、閱讀、園藝這類可以自己來的事比較順；常和人互動的事也做得來，記得排獨處充電的時間。');
  await expect(quiz.locator('p.hint', { hasText: '這份結果會拿去' })).toHaveText('這份結果會拿去和命盤說的天賦對照（看「四嬸適合做什麼（深入說明）」），選了想做的工作也會比興趣相不相符；不混進命理的天賦投票。');
  await expect(quiz).toContainText('所以本 App 不用四個字母下判斷，對照用的是上面的分數。');
  await expect(quiz).not.toContainText(/綜合推薦|對外窗口|帶團隊/);
  await expect(tl.locator('.card-head h2')).toHaveText('做事的時機：未來 10 年');

  // 姑丈（59 歲）：60 歲前只剩今年（流年要守），改講 60 歲以後哪一年適合開始新的事，和時間軸 61 歲那年的「動」對得上
  await who.selectOption(GUZHANG.id);
  await expect(fit.locator('.card-head h2')).toHaveText('姑丈適合什麼工作（深入說明）');
  await expect(sum.filter({ hasText: '2028（61 歲）適合開始新的事' })).toContainText('2027（60 歲）、2035（68 歲）流年要守，那兩年新的事先緩，顧好身體。');
  await expect(sum.filter({ hasText: '好時機' })).toHaveCount(0);
  expect(await workAt60()).toEqual([]);
  // 表舅、小舅（55 歲）：轉換的時機排在 60 歲前。2029、2030 在時間軸標「穩」（流年平），
  // 第三十六輪起只有標「衝」的年份才叫好時機，穩的年份講「可以考慮轉換」；表舅 60 歲以後有更順的 2032（61 歲），時機照樣排在 60 歲前
  await who.selectOption(BIAOJIU.id);
  await expect(sum.filter({ hasText: '可以考慮轉換' })).toContainText('2029（58 歲）可以考慮轉換');
  expect(await workAt60()).toEqual([]);
  await who.selectOption(XIAOJIU.id);
  await expect(sum.filter({ hasText: '可以考慮轉換' })).toContainText('2030（59 歲）可以考慮轉換');
  expect(await workAt60()).toEqual([]);

  // 自己（36 歲）：照舊
  await who.selectOption(ME.id);
  await expect(sum.filter({ hasText: '是轉換的好時機' })).toContainText('2035（45 歲）是轉換的好時機');
  await expect(sum.filter({ hasText: '適合開始新的事' })).toHaveCount(0);
  await expect(dv.locator('#job-recommend')).toHaveCount(1);
  for (const label of ['做了多久', '收入變少能撐多久', '想什麼時候換']) await expect(sel(label), label).toHaveCount(1);

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十四輪（2026/12/18）：長輩工作頁剩下的求職字——測驗卡的六型和五大性格講平常的事、選項比一比寫「上手」和長輩的 AI 影響、補充想法不寫錄用；今年滿 60 的四嬸同一套；大人照舊，測驗卡不寫「是你的強項」；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const quizOf = (riasec, big5) => ({ v: 1, at: '2026-12-01', riasec, big5 });
  // 虛構的人：姑婆（1948/3/12 10:00 女，78 歲，做過測驗；現在「會計」，想做「記帳士／稅務」「AI 應用開發」「內容創作者」）、
  // 四嬸（1966/12/31 08:00 女，今天 59 歲、今年滿 60，做過測驗）、媽媽（1975/4/2 09:00 女，51 歲，做過測驗；現在「會計」，想做「AI 應用開發」）、
  // 自己（王小明）。改以前姑婆的測驗卡：「實作型：喜歡動手、看得到成果的工作…適合的環境：維修現場、工廠、工地、戶外、船艦、設備機房。
  // 例如：技術員、維修、工程、駕駛、農漁、通信設備。」「盡責性偏高：…制度清楚、要求精準的工作（行政、財務、品管、勤務）是你的強項。」；
  // 選項比一比「轉換：跨很大」、AI 的影響「…要在這行長久…」「…越早把 AI 用進日常工作越吃香。」、
  // 最下面「綜合分數和下面的「綜合推薦」同一把尺（怎麼算寫在那張卡的摺疊裡）」——長輩的工作頁沒有綜合推薦卡
  const GUPO = { id: 'p-3434343434343401', name: '姑婆', gender: '女', bloodType: 'B', createdAt: at, raw: raw(1948, 3, 12, '10:00'),
    quiz: quizOf({ R: 72, I: 40, A: 55, S: 70, E: 30, C: 45 }, { E: 30, A: 70, C: 75, S: 35, O: 72 }),
    career: { current: 'accountant', targets: ['tax', 'ai_builder', 'creator'] } };
  const SISHEN = { id: 'p-323232323232323f', name: '四嬸', gender: '女', createdAt: at, raw: raw(1966, 12, 31, '08:00'),
    quiz: quizOf({ R: 30, I: 70, A: 55, S: 60, E: 40, C: 50 }, { E: 30, A: 60, C: 55, S: 50, O: 65 }) };
  const MAMA = { id: 'p-3434343434343402', name: '媽媽', gender: '女', createdAt: at, raw: raw(1975, 4, 2, '09:00'),
    quiz: quizOf({ R: 40, I: 50, A: 45, S: 65, E: 40, C: 75 }, { E: 60, A: 65, C: 80, S: 70, O: 40 }),
    career: { current: 'accountant', targets: ['ai_builder'] } };
  await seed(page, [ME, GUPO, SISHEN, MAMA]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const quiz = dv.locator('#quiz-card');
  const reason = (label) => quiz.locator('ul.reasons > li', { hasText: `${label}：` });
  const cmp = dv.locator('#job-compare');
  const opt = (name) => cmp.locator('.opt').filter({ has: page.locator('.opt-head > b', { hasText: new RegExp(`^${name}`) }) });
  const aiLine = (name) => opt(name).locator('details p', { hasText: 'AI 的影響' });
  const master = dv.locator('#job-master');
  // 職場、求職的字（長輩的測驗卡結果、徽章、AI 的影響、卡片說明、補充想法都不該出現）
  const WORKPLACE = /維修現場|工廠|工地|設備機房|技術員|行政、財務|品管|勤務|指揮|急救|工作的一部分|錄用|履歷|在這行|越吃香|當作品|轉換：|綜合推薦|是你的強項/;

  await tab(page, 'destiny');
  await who.selectOption(GUPO.id);
  await tool.selectOption('career');
  // 測驗卡：六型講做起來自在的地方和例如做什麼；五大性格的前半句（個性）照舊，後半句講平常的事
  await expect(reason('實作型')).toHaveText('實作型：喜歡動手、看得到成果的事，習慣用工具、機器、身體解決問題，不愛空談。適合的環境：家裡、菜園、工作室、戶外。例如：修理家裡的東西、種菜種花、木工、手作。');
  await expect(reason('社會型')).toHaveText('社會型：喜歡和人相處、幫別人解決問題，在乎人的感受，從別人的進步得到成就感。適合的環境：社區、廟宇、志工團體、家裡。例如：當志工、關懷鄰居、照顧孫子、教別人拿手的事。');
  await expect(reason('盡責性偏高')).toHaveText('盡責性偏高：有條理、守時、守紀律，交代的事會做完。管帳、排班、整理家裡這類要細心的事是強項。');
  await expect(reason('情緒穩定偏低')).toHaveText('情緒穩定偏低：感受敏銳，情緒起伏比較明顯。挑節奏慢、有人作伴的活動；作息、睡眠照時間顧好。');
  await expect(quiz.locator('ul.reasons').first()).not.toContainText(WORKPLACE);
  await expect(quiz.locator('ul.reasons').nth(1)).not.toContainText(WORKPLACE);
  await expect(quiz).toContainText('不決定一個人能不能做。');

  // 選項比一比：徽章寫上手要多久、AI 的影響講做這件事時 AI 幫得上什麼、最下面直接寫一起比了哪幾項
  await expect(opt('記帳士／稅務').locator('.opt-head')).toContainText('上手：和做過的相近');
  await expect(opt('AI 應用開發').locator('.opt-head')).toContainText('上手：要從頭學');
  await expect(aiLine('會計')).toHaveText('AI 的影響（高）：例行的部分 AI 做得來：挑需要和人互動、靠經驗判斷的部分來做。');
  await expect(aiLine('AI 應用開發')).toHaveText('AI 的影響（低）：AI 取代不了這件事的核心（現場判斷、人際信任、手藝，或是打造 AI 本身）；查資料、寫文書可以請 AI 幫忙。');
  await expect(aiLine('內容創作者')).toHaveText('AI 的影響（中）：做法會被 AI 改變：會用 AI 的人做起來輕鬆很多，先學會用手機問 AI、查資料。');
  await expect(cmp.locator(':scope > p.hint')).toHaveText('綜合分數一起比：命理天賦、興趣相符、性格相符、準備度、姑婆在意的、AI 與未來性（沒有的項目不算 0 分）；現在的工作不算準備度（已經在做了）。穩定、自由、生活平衡是台灣這類工作的大致傾向，實際看公司和個人。');
  for (const part of [cmp.locator('.opt-head'), cmp.locator('details p', { hasText: 'AI 的影響' }), cmp.locator(':scope > p.hint')]) {
    for (const t of await part.allTextContents()) expect(t).not.toMatch(WORKPLACE);
  }
  // 老師總評的補充想法：AI 影響高的工作講做得來的部分（補充想法以前寫「要被錄用」「留在這行」）
  await expect(master).toContainText('「記帳士／稅務」例行的部分 AI 做得來：要做的話，挑需要和人互動、靠經驗判斷的部分。');
  await expect(master).toContainText('「AI 應用開發（用說的做 App、自動化）」：現在用 AI（用說的描述需求）就能做出 App 和小工具，入門門檻低很多：先做一個自己或家人用得到的小工具。');
  await expect(master).not.toContainText(WORKPLACE);

  // 四嬸（今年滿 60）：測驗卡同一套長輩字
  await who.selectOption(SISHEN.id);
  await expect(reason('研究型')).toHaveText('研究型：喜歡思考、研究、分析，遇到問題想知道「為什麼」，習慣用資料和邏輯判斷。適合的環境：圖書館、社區大學、網路課程。例如：查資料、上課學新東西、下棋、整理家族的老照片和故事。');
  await expect(quiz.locator('ul.reasons').first()).not.toContainText(WORKPLACE);

  // 媽媽（51 歲，大人）：工作的講法照舊，只有「是你的強項」→「是強項」、「不決定你能不能做」→「不決定一個人能不能做」
  //（工作頁的「你」是拿手機的人，講的卻是媽媽）
  await who.selectOption(MAMA.id);
  await expect(reason('盡責性偏高')).toHaveText('盡責性偏高：有條理、守時、守紀律，交代的事會做完。制度清楚、要求精準的工作（行政、財務、品管、勤務）是強項。');
  await expect(reason('事務型')).toContainText('適合的環境：辦公室、機關、金融、會計、倉儲。例如：行政、會計、稽核、倉管、公務員。');
  await expect(quiz).toContainText('不決定一個人能不能做。');
  await expect(quiz).not.toContainText(/是你的強項|不決定你能不能做/);
  await expect(opt('AI 應用開發').locator('.opt-head')).toContainText('轉換：跨很大');
  await expect(aiLine('會計')).toHaveText('AI 的影響（高）：例行的部分容易被 AI 自動化：要在這行長久，往需要判斷、溝通、客製的那一端走，或成為設計自動化流程的人。');
  await expect(cmp.locator(':scope > p.hint')).toContainText('綜合分數和下面的「綜合推薦」同一把尺（怎麼算寫在那張卡的摺疊裡）');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十五輪（2026/12/18）：長輩的選項比一比不列怎麼入行、要補的能力，準備度不叫人回去讀書，擺攤照講法規；「本事能去哪裡」整張不出現；大人照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：姑婆（1948/3/12 10:00 女，78 歲；現在「會計」，想做「記帳士／稅務」「AI 應用開發」「內容創作者」；高中、會 Office、有會計證照）、
  // 姨丈（1961/2/3 14:00 男，65 歲；現在「司機／外送」，想做「開小店」「自由接案」「小吃攤、餐車」）、媽媽（1975/4/2 09:00 女，51 歲；填法同姑婆）。
  // 改以前姨丈的「自由接案」寫「怎麼入行：先在下班時間接 1～2 個小案，案源穩定再轉全職。」，同一張卡的步驟才說「不用一開始就全職」；
  // 「要補的能力」和步驟的第二步列同一串；姑婆的「內容創作者」準備度寫「多半要大學以上學歷：可以讀二技、在職專班或空中大學補上。」；
  // 「姑婆的本事能去哪裡」列「會計及簿記事務人員」和「加到想做的工作」
  const GUPO = { id: 'p-3535353535353501', name: '姑婆', gender: '女', createdAt: at, raw: raw(1948, 3, 12, '10:00'),
    career: { current: 'accountant', targets: ['tax', 'ai_builder', 'creator'], edu: 'hs', skills: ['office'], certs: ['tc_account'] } };
  const YIZHANG = { id: 'p-3535353535353505', name: '姨丈', gender: '男', createdAt: at, raw: raw(1961, 2, 3, '14:00'),
    career: { current: 'driver', targets: ['shop', 'freelancer', 'stall_food'], skills: ['drive_car', 'vehicle'] } };
  const MAMA = { id: 'p-3535353535353506', name: '媽媽', gender: '女', createdAt: at, raw: raw(1975, 4, 2, '09:00'),
    career: { current: 'accountant', targets: ['tax', 'ai_builder', 'creator'], edu: 'hs', skills: ['office'], certs: ['tc_account'] } };
  await seed(page, [ME, GUPO, YIZHANG, MAMA]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const cmp = dv.locator('#job-compare');
  const opt = (name) => cmp.locator('.opt').filter({ has: page.locator('.opt-head > b', { hasText: new RegExp(`^${name}`) }) });
  const chip = (text) => dv.locator('nav.jump .jump-chip', { hasText: text });
  // 找工作、回學校的字（長輩的選項卡連收起來的摺疊裡都不該有）
  const HUNT = /怎麼入行|要補的能力|轉全職|下班時間|打工|助教|在職|二技|學士後|徵才|一年生活費/;

  await tab(page, 'destiny');
  await who.selectOption(YIZHANG.id);
  await tool.selectOption('career');
  // 想做的工作：摺疊是「為什麼、怎麼開始」，裡面是長輩的步驟；小吃攤多一句開賣前要問清楚的法規
  await expect(opt('自由接案').locator('details.more > summary')).toHaveText('為什麼、怎麼開始');
  await expect(opt('自由接案').locator('ol.plan > li').first()).toHaveText('先用志工、兼職或顧問的方式接觸，不用一開始就全職。');
  await expect(opt('小吃攤').locator('ol.plan')).toContainText('各縣市對攤販、食品衛生有規定，開賣前先問清楚。');
  await expect(cmp).not.toContainText(HUNT);
  await expect(dv.locator('#job-ability')).toHaveCount(0);

  // 姑婆：準備度照算（要從頭準備），學歷門檻照講、不叫人回去讀書；填了技能證照也沒有「本事能去哪裡」，「跳到」也沒有那一顆
  await who.selectOption(GUPO.id);
  await expect(opt('內容創作者').locator('.ready-line')).toHaveText('準備度：要從頭準備。多半要大學以上學歷。');
  await expect(opt('內容創作者').locator('details.more > summary')).toHaveText('為什麼、怎麼開始');
  await expect(cmp).not.toContainText(HUNT);
  await expect(dv.locator('#job-ability')).toHaveCount(0);
  await expect(chip('選項比一比')).toHaveCount(1);
  await expect(chip('本事能去哪裡')).toHaveCount(0);

  // 媽媽（51 歲，大人）：照舊
  await who.selectOption(MAMA.id);
  await expect(opt('內容創作者').locator('.ready-line')).toHaveText('準備度：要從頭準備。多半要大學以上學歷：可以讀二技、在職專班或空中大學補上。');
  await expect(opt('內容創作者').locator('details.more > summary')).toHaveText('為什麼、怎麼轉、怎麼入行');
  await expect(opt('內容創作者')).toContainText('怎麼入行：選一個能長期講的主題，固定頻率發 3 個月看數據；先兼職。');
  await expect(opt('內容創作者')).toContainText('要補的能力：');
  await expect(dv.locator('#job-ability h2')).toHaveText('媽媽的本事能去哪裡');
  await expect(chip('本事能去哪裡')).toHaveCount(1);

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十六輪（2026/12/18）：工作頁總評的時機——今年的流年剩不到三個月不排今年；「好時機」只講時間軸標「衝」的年份，標「穩」的照計畫、標「守」的宜守；長輩從明年看起；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：阿成（1979/12/16 21:00 男，47 歲，沒填工作）、媽媽（1975/4/2 09:00 女，51 歲；現在「會計」，想做「AI 工程師」，想半年內換）、
  // 阿傑（1988/10/10 15:00 男，38 歲；同樣想從會計換到 AI 工程師，收入變少能撐 3～6 個月）、阿嬤（1953/10/10 06:00 女，73 歲）。
  // 改以前 12/18 看：阿成「2026（47 歲）是轉換的好時機」、媽媽「2026（51 歲）主轉型，是轉換的好時機」、阿嬤「2026（73 歲）適合開始新的事」，
  // 2026 的流年到立春（2/4）只剩七週；阿傑「2027（39 歲）是轉換的時機」（綠色），同一頁時間軸 2027 標「守」、為什麼寫流年要守
  const ACHENG = { id: 'p-3636363636363601', name: '阿成', gender: '男', createdAt: at, raw: raw(1979, 12, 16, '21:00') };
  const MAMA = { id: 'p-3636363636363602', name: '媽媽', gender: '女', createdAt: at, raw: raw(1975, 4, 2, '09:00'),
    career: { current: 'accountant', targets: ['ai_eng'], when: 'soon' } };
  const AJIE = { id: 'p-3636363636363603', name: '阿傑', gender: '男', createdAt: at, raw: raw(1988, 10, 10, '15:00'),
    career: { current: 'accountant', targets: ['ai_eng'], runway: 'half' } };
  const AMA = { id: 'p-3636363636363604', name: '阿嬤', gender: '女', createdAt: at, raw: raw(1953, 10, 10, '06:00') };
  await seed(page, [ME, ACHENG, MAMA, AJIE, AMA]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const master = dv.locator('#job-master');
  const sum = master.locator('ol.master-sum > li');
  // 完整解讀（收在「看完整解讀」裡）的每一點；斷語講過的那一點只在這裡和斷語
  const point = (text) => master.locator('ol.points > li').filter({ has: page.locator('.pt-claim', { hasText: text }) });
  // 總評裡以年份開頭的時機（「2034（55 歲）是轉換的好時機」這種）
  const timingClaims = async () => (await master.locator('ol.points > li .pt-claim').allTextContents()).filter((t) => /^\d{4}（\d+ 歲）/.test(t));
  // 同一頁工作時間軸那一年那一列（class 是 cy-go／cy-steady／cy-hold，徽章是衝、穩、守）
  const row = (y) => dv.locator('#job-timeline li.cy').filter({ has: page.locator('.cy-head > b', { hasText: new RegExp(`^${y}$`) }) });

  await tab(page, 'destiny');
  await who.selectOption(ACHENG.id);
  await tool.selectOption('career');
  // 阿成：今年不排，好時機是時間軸標「衝」的 2034（綠色）
  await expect(sum.filter({ hasText: '是轉換的好時機' })).toHaveCount(1);
  await expect(sum.filter({ hasText: '是轉換的好時機' }).locator('.sum-claim')).toHaveText('2034（55 歲）是轉換的好時機');
  await expect(sum.filter({ hasText: '是轉換的好時機' })).toHaveClass(/tone-good/);
  await expect(row(2034)).toHaveClass(/cy-go/);
  expect(await timingClaims()).toEqual(['2034（55 歲）是轉換的好時機']);

  // 媽媽（想半年內換）：排到明年 2027，時間軸標「穩」，講「照計畫轉換」（藍色，不是綠色的好時機）
  await who.selectOption(MAMA.id);
  await expect(master.locator('.master-verdict')).toContainText('媽媽天賦屬管理決策型，宜準備好再換到「AI 工程師」；2027（52 歲）照計畫轉換。');
  await expect(point('2027（52 歲）照計畫轉換')).toHaveClass(/tone-info/);
  await expect(point('2027（52 歲）照計畫轉換')).toContainText('沒有大變動的氣，照計畫走，不必搶快。');
  await expect(row(2027)).toHaveClass(/cy-steady/);
  expect(await timingClaims()).toEqual(['2027（52 歲）照計畫轉換']);
  await expect(master).not.toContainText('好時機');

  // 阿傑（能撐 3～6 個月）：路線排在 2027，時間軸標「守」（流年要守），講「宜守，轉換先求穩」，不講轉換的時機
  await who.selectOption(AJIE.id);
  await expect(master.locator('.master-verdict')).toContainText('阿傑天賦屬自由獨立型，宜準備好再換到「AI 工程師」；2027（39 歲）宜守，轉換先求穩。');
  await expect(point('2027（39 歲）宜守，轉換先求穩')).toHaveClass(/tone-info/);
  await expect(point('2027（39 歲）宜守，轉換先求穩')).toContainText('動之前先找好下一份，不要裸辭。');
  await expect(row(2027)).toHaveClass(/cy-hold/);
  expect(await timingClaims()).toEqual(['2027（39 歲）宜守，轉換先求穩']);
  await expect(master).not.toContainText(/轉換的時機|好時機/);

  // 阿嬤（長輩）：時間軸照舊列 2026（標「動」），總評從 2027 看起：接下來九年沒有順又逢變動的年份，照自己的步調過
  await who.selectOption(AMA.id);
  await expect(dv.locator('#job-timeline .card-head h2')).toHaveText('做事的時機：未來 10 年');
  await expect(row(2026)).toHaveClass(/cy-go/);
  await expect(sum.filter({ hasText: '接下來這幾年照自己的步調過' })).toHaveCount(1);
  await expect(point('接下來這幾年照自己的步調過')).toContainText('2027（74 歲）起的 9 年沒有流年順又逢變動的年份');
  expect(await timingClaims()).toEqual([]);
  await expect(master).not.toContainText('2026（73 歲）適合開始新的事');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test.describe('我需要的人：名單比對跑完前標忙碌中、出錯時說清楚（2026-12-18 wide-people-1440）', () => {
  // service worker 會先接手請求，page.route 就攔不到；這組測試關掉 service worker
  test.use({ serviceWorkers: 'block' });
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d) => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: false, time: '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的朋友，都沒填出生時間：阿傑是王小明最需要的那一類
  const AJ = { id: 'p-5555555555555555', name: '阿傑', gender: '男', createdAt: at, raw: raw(1988, 3, 3) };
  const MEI = { id: 'p-6666666666666666', name: '小美', gender: '女', createdAt: at, raw: raw(1992, 7, 7) };
  const BUSY = '#people-roles[aria-busy], #people-weak[aria-busy], #people-stuck[aria-busy]';
  const FAIL = '名單比對這次沒跑完：重新整理再試一次。';
  const openPeople = async (page) => {
    await tab(page, 'destiny');
    await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('people');
  };

  test('第一輪填完名字時：三張卡標忙碌中、沒填出生時間的註明已經在（以前第二輪算完才補，把下面幾張卡往下推）；第二輪跑完拿掉忙碌中；不連外', async ({ page, baseURL }) => {
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
    const requests = [];
    page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
    // 五種人卡底下第一次出現字（第一輪填完）的那一刻記下來：那時第二輪（名字旁的優點）還沒開始
    await page.addInitScript(() => {
      new MutationObserver((recs, ob) => {
        if (!document.querySelector('#people-roles .need-foot p')) return;
        ob.disconnect();
        window.firstPass = {
          busy: ['people-roles', 'people-weak', 'people-stuck'].map((id) => document.getElementById(id).getAttribute('aria-busy')),
          untimed: document.querySelector('#people-roles .need-foot').textContent.includes('沒填出生時間'),
          good: document.querySelectorAll('#people-roles .need-good').length,
        };
      }).observe(document, { childList: true, subtree: true });
    });
    await seed(page, [ME, MOM, AJ, MEI]);
    await page.goto('/');
    await openPeople(page);
    const roles = page.locator('#people-roles');
    await expect(roles.locator('.need-role.lv-need .need-good')).toHaveText(['細膩敏感、直覺強']);
    await expect(page.locator('#people-weak .need-names').first()).not.toContainText('名單比對中');
    expect(await page.evaluate(() => window.firstPass)).toEqual({ busy: ['true', 'true', 'true'], untimed: true, good: 0 });
    await expect(page.locator(BUSY)).toHaveCount(0);
    // 註明只放一次（第二輪不再補一次）
    await expect(roles.locator('.need-foot p').filter({ hasText: '沒填出生時間' })).toHaveText(['有 2 人沒填出生時間：準不準，打開他的卡片看。']);
    const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
    expect(foreign, '不可連到其他網站').toEqual([]);
    expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
  });

  test('名單比對出錯（以前沒人接，一直停在「名單比對中…」）：第一輪出錯時五種人、弱點要誰補、卡關找誰都換成說明，第二輪出錯時只有弱點要誰補換；都拿掉忙碌中', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
    const src = await readFile(fileURLToPath(new URL('../../js/core/people-need.js', import.meta.url)), 'utf8');
    // 只換掉一個函式（丟出測試用的錯誤），其餘照原檔；找不到那一行就紅燈，不會默默沒換到
    const broken = (name) => {
      const body = src.replace(`export function ${name}(`, `export function ${name}() { throw new Error('測試用的錯誤'); }\nfunction ${name}Orig(`);
      expect(body, `people-need.js 找不到 ${name}`).not.toBe(src);
      return (route) => route.fulfill({ contentType: 'text/javascript', body });
    };
    await seed(page, [ME, MOM, AJ]);
    // 第一輪（誰是哪一種人）出錯
    await page.route('**/js/core/people-need.js', broken('matchPerson'));
    await page.goto('/');
    await openPeople(page);
    const dv = page.locator('#view-destiny');
    // 列名字的三類（適量就好的兩類本來就不列名字）
    await expect(page.locator('#people-roles .need-names')).toHaveText([FAIL, FAIL, FAIL]);
    await expect(page.locator('#people-weak .need-names').first()).toHaveText(FAIL);
    await expect(page.locator('#people-stuck .need-answer')).toContainText(FAIL);
    await expect(page.locator(BUSY)).toHaveCount(0);
    await expect(dv).not.toContainText('名單比對中');
    // 卡關換一件事：還是寫說明，不回到「名單比對中…」
    await page.locator('#people-stuck select').selectOption({ index: 1 });
    await expect(page.locator('#people-stuck .need-answer')).toContainText(FAIL);
    await expect(dv).not.toContainText('名單比對中');
    // 第二輪（優點、弱點要誰補）出錯：名字和名字旁的優點照常，只有弱點要誰補換成說明
    await page.unroute('**/js/core/people-need.js');
    await page.route('**/js/core/people-need.js', broken('whoFills'));
    await page.reload();
    await openPeople(page);
    await expect(page.locator('#people-roles .need-role.lv-need .need-name')).toHaveText(['阿傑']);
    await expect(page.locator('#people-roles .need-role.lv-need .need-good')).toHaveText(['細膩敏感、直覺強']);
    await expect(page.locator('#people-weak .need-names').first()).toHaveText(FAIL);
    await expect(page.locator(BUSY)).toHaveCount(0);
    await expect(page.locator('#people-roles')).not.toContainText(FAIL);
    await expect(page.locator('#people-stuck .need-answer')).not.toContainText(FAIL);
    await expect(dv).not.toContainText('名單比對中');
  });
});

test.describe('推算過程打開才下載（第十四輪）', () => {
  // 擋掉 Service Worker：要攔截、擋掉檔案下載（Service Worker 接手的請求 page.route 攔不到）；
  // 有 Service Worker 時離線也打得開，另一條「離線」測試會測
  test.use({ serviceWorkers: 'block' });
  // 打開摺疊才下載的檔案：畫推算卡的程式、老師卡、吉時表等元件、瑪雅曆、卡片標題的圖示、行運；
  // 「這個月」「今年」和挑日子也是用到才下載（今年要排紫微、挑日子要算 30 天）
  const LAZY = /\/js\/(views\/(today-process|process-cards|span-panel|pick-day|solar-return-card)|ui\/(master|widgets|icons|maya-glyphs)|core\/(maya-(kin|texts)|natal-transits|choose-days|span-cells|span-story))\.js$/;
  const SEVEN = ['各系統怎麼看', '老師怎麼看今天', '吉時表：什麼時間做什麼', '偏財運與幸運號碼', '今日幸運小物', '今天的瑪雅印記', '你的行運'];

  test('平常打開 App 不下載畫推算卡的程式；打開後的卡和摺疊上列的一樣；換人時直接做好，孩子沒有偏財卡；收起來再換人就不做；不連外', async ({ page, baseURL }) => {
    await page.clock.setFixedTime(new Date('2026-12-24T10:00:00+08:00'));
    const requests = [];
    page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
    const at = '2026-12-22T00:00:00.000Z';
    const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
    const BAO = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
    await seed(page, [ME, BAO]);
    await page.goto('/');
    await settled(page, 'today');
    const fold = page.locator('#fold-today');
    const body = page.locator('#pf-today');
    // 改以前：今日一打開就把 7 張卡做好收在摺疊裡，畫卡的程式和瑪雅曆三個檔每次打開 App 都要下載
    expect(requests.map((r) => r.url).filter((u) => LAZY.test(u)), '還沒打開推算過程就下載了').toEqual([]);
    await expect(fold).toHaveAttribute('data-lazy', 'idle');
    await expect(body.locator('section.card')).toHaveCount(0);
    await expect(fold.locator('.pf-list')).toHaveText('各系統怎麼看、老師怎麼看今天、吉時表：什麼時間做什麼、偏財運與幸運號碼等 7 項');
    await openFold(page, 'today');
    await expect(body).not.toHaveAttribute('aria-busy', 'true');
    await expect(body.locator('nav.jump .jump-chip')).toHaveText(SEVEN);
    await expect(body.locator(':scope > section.card h2, :scope > section.card h3').first()).toBeVisible();
    for (const id of ['today-sides', 'today-hours', 'today-luck', 'today-lucky', 'today-maya', 'my-transits']) await expect(body.locator(`#${id}`)).toHaveCount(1);
    expect(requests.some((r) => /\/js\/views\/today-process\.js$/.test(r.url)), '打開後要下載畫卡的程式').toBe(true);
    // 這次打開 App 期間開過：換人整頁重畫時直接做好，不用再按一次；孩子不放偏財卡，摺疊上也不列
    await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(BAO.id);
    await expect(page.locator('#today-hero h2')).toHaveText('小寶的今天');
    await expect(fold).toHaveAttribute('open', '');
    await expect(fold).toHaveAttribute('data-lazy', 'done');
    await expect(fold.locator('.pf-list')).toHaveText('各系統怎麼看、老師怎麼看今天、吉時表：什麼時間做什麼、今日幸運小物等 6 項');
    await expect(body.locator('nav.jump .jump-chip')).toHaveText(SEVEN.filter((t) => t !== '偏財運與幸運號碼').map((t) => t.replace('你的', '小寶的')));
    await expect(body.locator('#today-luck')).toHaveCount(0);
    // 收起來再換人：重畫後還是收著，也不先做卡
    await fold.locator(':scope > summary').click();
    await expect(fold).not.toHaveAttribute('open', '');
    await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(ME.id);
    await expect(page.locator('#today-hero h2')).not.toHaveText('小寶的今天');
    await expect(fold).not.toHaveAttribute('open', '');
    await expect(fold).toHaveAttribute('data-lazy', 'idle');
    await expect(body.locator('section.card')).toHaveCount(0);
    // 切到「今年」才下載這個月、今年的程式；打開挑日子才下載擇日的程式
    const loaded = (name) => requests.some((r) => r.url.endsWith(`/js/${name}.js`));
    expect([loaded('views/span-panel'), loaded('views/pick-day'), loaded('core/choose-days')], '還沒用到就下載了').toEqual([false, false, false]);
    await span(page, '今年');
    await expect(page.locator('#today-hero h2')).toHaveText('今年的運勢');
    expect(loaded('views/span-panel')).toBe(true);
    await openFold(page, 'pick');
    expect(loaded('core/choose-days')).toBe(true);
    const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
    expect(foreign, '不可連到其他網站').toEqual([]);
    expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
  });

  test('檔案下載不到：說清楚、按「重新整理」回到運勢自動打開，卡都做得出來；只自動打開一次', async ({ page }) => {
    await seed(page);
    // 擋的是畫卡程式要用的檔（不是畫卡程式本身）：WebKit 會記住下載失敗，原地再 import 一次還是失敗，所以要重新整理
    await page.route('**/js/ui/master.js', (route) => route.abort());
    await page.goto('/');
    await settled(page, 'today');
    const fold = page.locator('#fold-today');
    const body = page.locator('#pf-today');
    await fold.locator(':scope > summary').click();
    await expect(fold).toHaveAttribute('data-lazy', 'failed');
    await expect(body.locator('p.warn')).toHaveText('推算過程要用的檔案下載不到。請確認網路後按「重新整理」，會自動回到這裡打開。');
    await expect(body.getByRole('button', { name: '再試一次' })).toHaveCount(0);
    await expect(body).not.toHaveAttribute('aria-busy', 'true');
    // 故意擋掉的那個檔，瀏覽器會印「Failed to load resource」；其他錯誤照樣要抓
    errors = errors.filter((e) => !/Failed to load resource.*\/js\/ui\/master\.js/.test(e));
    await page.unroute('**/js/ui/master.js');
    await Promise.all([page.waitForEvent('load'), body.getByRole('button', { name: '重新整理' }).click()]);
    await expect(fold).toHaveAttribute('open', '');
    await expect(fold).toHaveAttribute('data-lazy', 'done');
    await expect(body.locator('nav.jump .jump-chip')).toHaveText(SEVEN);
    expect(await page.evaluate(() => sessionStorage.getItem('star.reopenFold'))).toBeNull();
    // 只自動打開那一次：之後重新整理照常收著
    await page.reload();
    await settled(page, 'today');
    await expect(fold).not.toHaveAttribute('open', '');
    await expect(fold).toHaveAttribute('data-lazy', 'idle');
  });

  test('畫卡畫到一半出錯：說清楚、原地按「再試一次」重畫', async ({ page }) => {
    await seed(page);
    // 第一次畫卡丟錯、第二次正常（回一張卡）：看「再試一次」真的重畫，而不是只把字換掉
    await page.route('**/js/views/today-process.js', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: "let n = 0;\nexport function processCards() {\n  n += 1;\n  if (n === 1) throw new Error('第一次畫卡出錯');\n  const s = document.createElement('section');\n  s.className = 'card';\n  s.id = 'retry-ok';\n  const t = document.createElement('h2');\n  t.textContent = '重畫成功';\n  s.append(t);\n  return [s];\n}\n",
    }));
    await page.goto('/');
    await settled(page, 'today');
    const fold = page.locator('#fold-today');
    const body = page.locator('#pf-today');
    await fold.locator(':scope > summary').click();
    await expect(fold).toHaveAttribute('data-lazy', 'failed');
    await expect(body.locator('p.warn')).toHaveText(/^推算過程畫到一半出錯，按「再試一次」；還是不行就把 App 滑掉重開。一直這樣請截圖回報（.+）。$/);
    await expect(body.getByRole('button', { name: '重新整理' })).toHaveCount(0);
    await body.getByRole('button', { name: '再試一次' }).click();
    await expect(fold).toHaveAttribute('data-lazy', 'done');
    await expect(body.locator('#retry-ok')).toHaveText('重畫成功');
    await expect(body.locator('p.warn')).toHaveCount(0);
  });
});

test('第三十七輪（2026/12/18）：人生專題的年份——今年的流年剩不到三個月不排今年：財運、置產、考試從明年起，叮嚀不講「今年就…」，逐年看寫從哪一年起；健康照列今年（和人生時間軸同一套）；沒填出生時間的感情比例算同一組年份；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：自己（王小明，36 歲）、小寶（2020/5/5 10:00 男，6 歲）、小舅（1971/5/17 男，55 歲，沒填出生時間）。
  // 改以前 12/18 看：王小明財運「財運旺：2026（36 歲）最旺」、叮嚀「今年拼一下就有：賺到的先存起來。」，置產「宜買房、搬家：2026（36 歲）」
  // 「頭期款和緩衝金先備好：看到對的就出手。」，2026 的流年到立春（2027/2/4）只剩七週；小寶考試「考運旺：2026（6 歲）…」
  // 「想參加的檢定、比賽今年就報名：拼一下就有。」。專題的年份從 2027 起以後，感情的比例也要算同一組年份：
  // 照舊自己從 2026 起算，小舅專題列的 2036（65 歲）對不到比例，會寫成「不到一成」（其實每個時辰都是）
  const KID = { id: 'p-3737373737373701', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  const UNCLE = { id: 'p-3737373737373702', name: '小舅', gender: '男', createdAt: at, raw: raw(1971, 5, 17) };
  await seed(page, [ME, KID, UNCLE]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const pick = dv.getByRole('combobox', { name: '選擇專題' });
  const m = page.locator('#topic-master');
  const sum = m.locator('ol.master-sum > li');
  const close = m.locator('.master-close');
  // 老師看得到的話（斷語、三行結論、叮嚀）不寫今年（2026）的流年
  const noThisYear = async () => {
    for (const part of [m.locator('.master-verdict'), m.locator('ol.master-sum'), close]) await expect(part).not.toContainText('2026（');
    await expect(close).not.toContainText('今年');
  };
  // 打開「看完整解讀」裡的逐年看（已經開著就不再按，再按會收起來）
  const openYears = async (id) => {
    const full = m.locator('details.master-full');
    if (!(await full.evaluate((d) => d.open))) await full.locator(':scope > summary').click();
    const box = m.locator(`#topic-years-${id}`);
    if (!(await box.evaluate((d) => d.open))) await box.locator(':scope > summary').click();
    await expect(box).toHaveAttribute('open', '');
    return box;
  };

  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');

  // 自己的財運：年份從 2027 起，叮嚀講現在先準備
  await pick.selectOption('money');
  await expect(sum.filter({ hasText: '財運旺：' })).toContainText('財運旺：2027（37 歲）、2034（44 歲）、2036（46 歲）');
  await expect(sum.filter({ hasText: '財運旺：' })).toContainText('談加薪、接案子、投資自己排在這幾年。');
  await expect(close).toContainText('現在把本事練好、存款存好：財運到了才接得住，不用急。');
  await noThisYear();
  const moneyYears = await openYears('money');
  await expect(moneyYears.locator(':scope > summary')).toHaveText('2027（37 歲）起 10 年逐年看');
  await expect(moneyYears.locator('li')).toHaveCount(10);
  await expect(moneyYears.locator('li').first()).toContainText(/^2027（37 歲）/);
  await expect(moneyYears.locator('li').last()).toContainText(/^2036（46 歲）/);

  // 置產：宜買房的年份從 2027 起挑，叮嚀講頭期款先存
  await pick.selectOption('home');
  await expect(sum.filter({ hasText: '宜買房、搬家：' })).toContainText('宜買房、搬家：2036（46 歲）');
  await expect(close).toContainText('頭期款從現在開始存：時機到了再出手，不用急。');
  await noThisYear();

  // 健康：身體要多照顧是提醒，照列今年，和人生時間軸同一段
  await pick.selectOption('health');
  await expect(sum.filter({ hasText: '身體要多照顧：' })).toContainText('身體要多照顧：2026（36 歲）、2032（42 歲）');
  const healthYears = await openYears('health');
  await expect(healthYears.locator(':scope > summary')).toHaveText('未來 10 年逐年看');
  await expect(healthYears.locator('li').first()).toContainText(/^2026（36 歲）/);

  // 感情：年份從 2027 起挑，最旺的那一年照樣標在年份這一行（斷語不講年份）。
  // 2029 只碰到紅鸞、別的條件都沒有，不列（2026-12-23 起神煞只往上加）；2031 是流年化祿、化權進夫妻宮
  await pick.selectOption('love');
  await expect(m.locator('.sum-claim', { hasText: '感情運旺：' })).toHaveText(/^感情運旺：2030（40 歲）、2031（41 歲）、2033（43 歲）最旺/);
  await expect(m.locator('.master-verdict')).not.toContainText('最旺');
  await noThisYear();

  // 小寶（6 歲）：考試從 2027 起、叮嚀講現在開始準備；財運是長大以後的事，說明行的「今年 6 歲」照今年算
  await who.selectOption(KID.id);
  await pick.selectOption('study');
  await expect(sum.filter({ hasText: '考運旺：' })).toContainText('考運旺：2027（7 歲）、2035（15 歲）、2036（16 歲）');
  await expect(close).toContainText('現在開始準備：考運一到，拼一下就有。');
  await noThisYear();
  await pick.selectOption('money');
  await expect(m.locator('#topic-lead')).toHaveText('小寶今年 6 歲，賺錢是長大以後的事：財運的年份從 2038（18 歲）起看。');
  await expect((await openYears('money')).locator(':scope > summary')).toHaveText('2038（18 歲）起 10 年逐年看');
  await pick.selectOption('health');
  await expect(sum.filter({ hasText: '身體要多照顧：' })).toContainText('身體要多照顧：2026（6 歲）、2032（12 歲）');

  // 小舅（沒填出生時間）：感情年份從 2027 起，各有幾成的出生時間也是這樣——比例算的是同一組年份
  await who.selectOption(UNCLE.id);
  await pick.selectOption('love');
  await expect(m.locator('#topic-love-share')).toContainText('沒填出生時間，十二個時辰逐一排過，各有幾成的出生時間也是這樣——感情運旺：2027（56 歲）全部、2031（60 歲）九成以上、2036（65 歲）全部；感情要多溝通：2028（57 歲）九成以上。');
  const loveYears = await openYears('love');
  await expect(loveYears.locator(':scope > summary')).toHaveText('2027（56 歲）起 10 年逐年看');
  await expect(loveYears.locator('li', { hasText: '2036（65 歲）' })).toContainText('（每個時辰都是）');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十八輪（2026/12/18）：人生專題的年份排到 60 歲以後照長輩講——59 歲的二伯整串都在 60 歲以後（標題、怎麼做、叮嚀、逐年看的原因都換），55 歲的大舅跨過 60 歲分兩段講；王小明照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：二伯（1967/1/1 12:00 男，今年 59 歲）、大舅（1971/5/17 20:00 男，55 歲）。
  // 改以前整張卡只看今年的年紀：12 月看二伯，10 年從 2027（60 歲）起排，全照上班的人講——
  // 「財運旺：2028（61 歲）最旺…加薪、換工作、投資自己、置產排在這幾年。」「宜買房、搬家：2030（63 歲）…看房、簽約」
  // 叮嚀「頭期款從現在開始存」、貴人年「求職、找合作、拜師」、逐年看「正官年（考試、證照、升等）」
  const UNCLE2 = { id: 'p-3838383838383801', name: '二伯', gender: '男', createdAt: at, raw: raw(1967, 1, 1, '12:00') };
  const UNCLE5 = { id: 'p-3838383838383802', name: '大舅', gender: '男', createdAt: at, raw: raw(1971, 5, 17, '20:00') };
  await seed(page, [ME, UNCLE2, UNCLE5]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const pick = dv.getByRole('combobox', { name: '選擇專題' });
  const m = page.locator('#topic-master');
  const sum = m.locator('ol.master-sum > li');
  const close = m.locator('.master-close');
  // 只有上班年紀才講的事：好年份整串都在 60 歲以後時，年份那一點和叮嚀都不能出現。
  // 三行結論的其他點講命盤是哪一型（例如置產的「居家運平穩：看房至少看三次」），照今年的年紀（59 歲），不在這裡檢查
  const WORK_ONLY = /加薪|換工作|求職|找合作|拜師|告白|談婚嫁|申請學校|報考證照|看房|簽約|頭期款|保險先安排好|不過勞|拼一下|把本事練好/;
  const noWorkWords = async (label) => {
    await expect(sum.filter({ hasText: label })).toHaveCount(1);
    for (const part of [sum.filter({ hasText: label }), close]) await expect(part).not.toContainText(WORK_ONLY);
  };
  // 打開「看完整解讀」裡的逐年看（已經開著就不再按，再按會收起來）
  const openYears = async (id) => {
    const full = m.locator('details.master-full');
    if (!(await full.evaluate((d) => d.open))) await full.locator(':scope > summary').click();
    const box = m.locator(`#topic-years-${id}`);
    if (!(await box.evaluate((d) => d.open))) await box.locator(':scope > summary').click();
    await expect(box).toHaveAttribute('open', '');
    return box;
  };

  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');

  // 王小明（36 歲）：年份全在 60 歲前，照舊
  await pick.selectOption('money');
  await expect(sum.filter({ hasText: '財運旺：' })).toContainText('財運旺：2027（37 歲）、2034（44 歲）、2036（46 歲）');
  await expect(sum.filter({ hasText: '財運旺：' })).toContainText('談加薪、接案子、投資自己排在這幾年。');

  // 二伯：財運旺的年份都在 60 歲以後
  await who.selectOption(UNCLE2.id);
  await pick.selectOption('money');
  await expect(sum.filter({ hasText: '財運旺：' })).toContainText('財運旺：2028（61 歲）最旺、2029（62 歲）');
  await expect(sum.filter({ hasText: '財運旺：' })).toContainText('資產安排、大筆的錢要動，排在這幾年。');
  await expect(close).toContainText('現在先守住存款：財運到了自然接得住，不用急。');
  await noWorkWords('財運旺：');
  // 置產：標題換成整修、搬家，叮嚀不講頭期款
  await pick.selectOption('home');
  await expect(sum.filter({ hasText: '宜整修、搬家：' })).toContainText('宜整修、搬家：2030（63 歲）、2036（69 歲）');
  await expect(sum.filter({ hasText: '宜整修、搬家：' })).toContainText('整修、換屋、房子的安排，排在這幾年。');
  await expect(close).toContainText('資金先備好：時機到了再出手，不用急。');
  await noWorkWords('宜整修、搬家：');
  // 貴人：不叫人求職、找合作
  await pick.selectOption('helpers');
  await expect(sum.filter({ hasText: '貴人年：' })).toContainText('貴人年：2028（61 歲）、2032（65 歲）、2035（68 歲）');
  await expect(sum.filter({ hasText: '貴人年：' })).toContainText('要找人幫忙的事、想拜訪的人，排在這幾年。');
  await noWorkWords('貴人年：');
  // 考試：標題換成宜進修；逐年看 63 歲那年的正官年不寫證照、升等
  await pick.selectOption('study');
  await expect(sum.filter({ hasText: '宜進修：' })).toContainText('宜進修：2030（63 歲）、2031（64 歲）、2032（65 歲）');
  await noWorkWords('宜進修：');
  const studyYears = await openYears('study');
  await expect(studyYears.locator('li', { hasText: '2030（63 歲）' })).toContainText('正官年（文書、受肯定）');
  await expect(studyYears).not.toContainText('證照、升等');

  // 大舅：感情運旺的年份跨過 60 歲，怎麼做分兩段講
  await who.selectOption(UNCLE5.id);
  await pick.selectOption('love');
  await expect(sum.filter({ hasText: '感情運旺：' })).toContainText('感情運旺：2027（56 歲）、2031（60 歲）、2036（65 歲）');
  await expect(sum.filter({ hasText: '感情運旺：' })).toContainText('60 歲前：想認識人、告白、談婚嫁；60 歲起：和另一半出遊，一個人的多參加聚會。');
  // 健康（照列今年）：要多照顧的兩年一前一後
  await pick.selectOption('health');
  await expect(sum.filter({ hasText: '身體要多照顧：' })).toContainText('身體要多照顧：2029（58 歲）、2032（61 歲）');
  await expect(sum.filter({ hasText: '身體要多照顧：' })).toContainText('60 歲前：保險先安排好、不過勞；60 歲起：量力而為，起身、上下樓慢一點。');
  // 貴人：逐年看 62 歲那年的劫財年寫借錢、作保，不寫合夥、借貸
  await pick.selectOption('helpers');
  const helperYears = await openYears('helpers');
  await expect(helperYears.locator('li', { hasText: '2033（62 歲）' })).toContainText('劫財年（借錢、作保要防）');
  await expect(helperYears).not.toContainText('合夥、借貸要防');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第三十九輪（2026/12/18）：孩子的貴人、考試、健康年份排到 18 歲以後照大人講——17 歲的小華整串都在 18 歲以後（怎麼做、逐年看的原因都換）、健康跨過 18 歲分兩段，16 歲的小安貴人年分兩段；命盤看的點照孩子講；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的孩子：小華（2009/1/15 06:00 男，今年 17 歲）、小安（2010/2/3 08:00 男，16 歲）。
  // 改以前整張卡只看今年的年紀：12 月看小華，貴人、考試的 10 年從 2027（18 歲）起排，全照孩子講——
  // 「貴人年：2033（24 歲）、2034（25 歲）、2035（26 歲）」接「找好老師、參加營隊和比賽，排在這幾年。」、
  // 「考運旺：2027（18 歲）…」接「升學考試、檢定、比賽排在這幾年。」，逐年看 25 歲那一年寫「偏財年（機會上門）」
  const KID17 = { id: 'p-3939393939393901', name: '小華', gender: '男', createdAt: at, raw: raw(2009, 1, 15, '06:00') };
  const KID16 = { id: 'p-3939393939393902', name: '小安', gender: '男', createdAt: at, raw: raw(2010, 2, 3, '08:00') };
  await seed(page, [ME, KID17, KID16]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const pick = dv.getByRole('combobox', { name: '選擇專題' });
  const m = page.locator('#topic-master');
  const sum = m.locator('ol.master-sum > li');
  // 打開「看完整解讀」裡的逐年看（已經開著就不再按，再按會收起來）
  const openYears = async (id) => {
    const full = m.locator('details.master-full');
    if (!(await full.evaluate((d) => d.open))) await full.locator(':scope > summary').click();
    const box = m.locator(`#topic-years-${id}`);
    if (!(await box.evaluate((d) => d.open))) await box.locator(':scope > summary').click();
    await expect(box).toHaveAttribute('open', '');
    return box;
  };
  // 逐年看括號裡的孩子講法：18 歲以後的年份不能出現
  const ROW_YOUNG = /師長相助|同學、朋友相助|（機會上門）|有表現的機會|交友、借東西要防|適合學習|正官年（考試、升學）/;

  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');
  await who.selectOption(KID17.id);

  // 小華的貴人：年份都在 18 歲以後，怎麼做照大人講；屬什麼生肖的人是貴人是命盤看的，照今年（17 歲）講老師、同學
  await pick.selectOption('helpers');
  await expect(sum.filter({ hasText: '貴人年：' })).toContainText('貴人年：2033（24 歲）、2034（25 歲）、2035（26 歲）');
  await expect(sum.filter({ hasText: '貴人年：' })).toContainText('請人引薦、找合作、拜師排在這幾年。');
  await expect(sum.filter({ hasText: '人際要防：' })).toContainText('人際要防：2031（22 歲）、2036（27 歲）');
  await expect(sum.filter({ hasText: '人際要防：' })).toContainText('這幾年合夥、借貸先不要。');
  await expect(sum.filter({ hasText: '的貴人' })).toContainText('多和這些生肖的老師、同學來往');
  const helperYears = await openYears('helpers');
  await expect(helperYears.locator('li', { hasText: '2034（25 歲）' })).toContainText('偏財年（客戶、資源上門）');
  await expect(helperYears).not.toContainText(ROW_YOUNG);
  // 考試：18 歲那年的正官年寫證照、升等，不寫升學
  await pick.selectOption('study');
  await expect(sum.filter({ hasText: '考運旺：' })).toContainText('考運旺：2027（18 歲）、2028（19 歲）最旺、2029（20 歲）');
  await expect(sum.filter({ hasText: '考運旺：' })).toContainText('報考證照、進修、申請學校排在這幾年。');
  const studyYears = await openYears('study');
  await expect(studyYears.locator('li', { hasText: '2027（18 歲）' })).toContainText('正官年（考試、證照、升等）');
  await expect(studyYears).not.toContainText(ROW_YOUNG);
  // 健康（照列今年）：要多照顧的兩年一前一後（17 歲、25 歲），分兩段講
  await pick.selectOption('health');
  await expect(sum.filter({ hasText: '身體要多照顧：' })).toContainText('身體要多照顧：2026（17 歲）、2034（25 歲）');
  await expect(sum.filter({ hasText: '身體要多照顧：' })).toContainText('18 歲前：睡飽，玩耍、運動別累過頭；18 歲起：保險先安排好、不過勞。');

  // 小安：貴人年跨過 18 歲，怎麼做分兩段講；23 歲那年的印星年寫長輩、老師相助
  await who.selectOption(KID16.id);
  await pick.selectOption('helpers');
  await expect(sum.filter({ hasText: '貴人年：' })).toContainText('貴人年：2027（17 歲）、2033（23 歲）最旺');
  await expect(sum.filter({ hasText: '貴人年：' })).toContainText('18 歲前：找好老師、參加營隊和比賽；18 歲起：請人引薦、找合作、拜師。');
  const kidYears = await openYears('helpers');
  await expect(kidYears.locator('li', { hasText: '2033（23 歲）' })).toContainText('正印年（長輩、老師相助）');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第四十輪（2026/12/18）：人生專題逐年看的兩個老問題——最需要朋友的三叔碰上劫財年寫成一句；考試「文書要多檢查」真的會出現，逐年看標要守，15 歲的小晴跨過 18 歲分兩段；王小明沒有那種年份就沒有這一點；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的三叔（1976/1/15 06:00 男，今年 50 歲），最需要的人是朋友、同儕。改以前：
  // 貴人逐年看 2027 寫「劫財年（朋友、同儕相助）、劫財年（合夥、借貸要防）…」，同一列兩個劫財年；
  // 考試 2030 只有流年化忌進父母宮（扣半分），要守的門檻是 −1 到不了，逐年看標「平」，「文書要多檢查」那一點從來不出現
  const UNCLE = { id: 'p-4040404040404001', name: '三叔', gender: '男', createdAt: at, raw: raw(1976, 1, 15, '06:00') };
  // 虛構的小晴（2011/9/9 08:00 女，15 歲）：文書要多檢查的兩年一前一後跨過 18 歲
  const KID = { id: 'p-4040404040404002', name: '小晴', gender: '女', createdAt: at, raw: raw(2011, 9, 9, '08:00') };
  await seed(page, [ME, UNCLE, KID]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const pick = dv.getByRole('combobox', { name: '選擇專題' });
  const m = page.locator('#topic-master');
  const sum = m.locator('ol.master-sum > li');
  // 打開「看完整解讀」裡的逐年看（已經開著就不再按，再按會收起來）
  const openYears = async (id) => {
    const full = m.locator('details.master-full');
    if (!(await full.evaluate((d) => d.open))) await full.locator(':scope > summary').click();
    const box = m.locator(`#topic-years-${id}`);
    if (!(await box.evaluate((d) => d.open))) await box.locator(':scope > summary').click();
    await expect(box).toHaveAttribute('open', '');
    return box;
  };

  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');
  await who.selectOption(UNCLE.id);

  // 三叔的考試：2030（54 歲）排進三行結論，照大人講文件、合約；逐年看那一年標要守
  await pick.selectOption('study');
  const care = sum.filter({ hasText: '文書要多檢查：' });
  await expect(care).toContainText('文書要多檢查：2030（54 歲）');
  await expect(care).toContainText('這一年文件、合約、報名資料多檢查一次。'); // 只點名一個年份，不寫「這幾年」
  const studyYears = await openYears('study');
  const r2030 = studyYears.locator('li', { hasText: '2030（54 歲）' });
  await expect(r2030).toContainText('2030（54 歲）　要守');
  await expect(r2030).toContainText('流年化忌進父母宮（文書多檢查）');
  await expect(r2030).toHaveClass(/tone-bad/);
  // 三叔的貴人：2027（51 歲）的劫財年寫成一句（朋友幫得上、錢的事要防），整個逐年看沒有單獨的「劫財年（朋友、同儕相助）」
  await pick.selectOption('helpers');
  const helperYears = await openYears('helpers');
  await expect(helperYears.locator('li', { hasText: '2027（51 歲）' })).toContainText('劫財年（朋友、同儕相助，合夥、借貸要防）');
  await expect(helperYears).not.toContainText('劫財年（朋友、同儕相助）');

  // 小晴：17 歲那年講報名資料、答案卡，20 歲那年講文件、合約，分兩段
  await who.selectOption(KID.id);
  await pick.selectOption('study');
  await expect(care).toContainText('文書要多檢查：2028（17 歲）、2031（20 歲）');
  await expect(care).toContainText('18 歲前：報名資料、答案卡多檢查；18 歲起：文件、合約、報名資料多檢查一次。');

  // 王小明的考試沒有只扣分的年份：沒有這一點（不是每個人都多一句要注意）
  await who.selectOption(ME.id);
  await pick.selectOption('study');
  await expect(sum.filter({ hasText: '考運旺：' })).toContainText('考運旺：2027（37 歲）、2029（39 歲）、2031（41 歲）');
  await expect(m).not.toContainText('文書要多檢查：');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第四十一輪（2026/12/18）：工作運卡最上面一句——今年的流年剩不到兩個月，升官年、要動挑的衝年、長輩適合開始新的事都從明年看，跳過的今年講一句為什麼；時間軸照舊列今年；王小明不受影響；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人。改以前 12 月看：小芸寫「近 5 年就有升官年：2026（45 歲）七殺年、2027（46 歲）正官年。」；
  // 阿珍寫「近 5 年就有升官年：2026（41 歲）正官年。」；阿德寫「60 歲前沒有升官年；要動就挑衝的年份，最近的是 2026（56 歲）。」；
  // 伯公寫「未來 10 年適合開始新的事：2026（77 歲）、2028（79 歲）、2029（80 歲）。」——2026 的流年到 2027 年 2 月初就結束。
  // V2 A3（中和盤的次要喜用改取和主要喜用相生的）後阿德（1970/11/11 11:00）的次要喜用從金換成火，60 歲前沒有衝的年份了，
  // 換成阿輝（1968/11/11 11:00 男，58 歲：今年、明年都是衝的年份；單元 career-promo-late 同樣換人）。
  // 小芸原本是 2000/9/9：同一段時間只給一個答案以後，那個盤的明年變成「平」、不是升官年，換成 1981/3/3（45 歲）
  const YUN = { id: 'p-4141414141414101', name: '小芸', gender: '女', createdAt: at, raw: raw(1981, 3, 3, '08:00') };
  const ZHEN = { id: 'p-4141414141414102', name: '阿珍', gender: '女', createdAt: at, raw: raw(1985, 3, 3, '08:00') };
  const HUI = { id: 'p-4141414141414103', name: '阿輝', gender: '男', createdAt: at, raw: raw(1968, 11, 11, '11:00') };
  const BOGONG = { id: 'p-4141414141414104', name: '伯公', gender: '男', relation: 'elder', createdAt: at, raw: raw(1949, 11, 11, '11:00') };
  // 阿珍的同一天、沒填時辰：四成多的時辰排出來今年是升官年（V2 A3 前六成多）
  const ZHEN0 = { id: 'p-4141414141414105', name: '小珍', gender: '女', createdAt: at, raw: raw(1985, 3, 3) };
  await seed(page, [ME, YUN, ZHEN, HUI, BOGONG, ZHEN0]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tl = dv.locator('#job-timeline');
  const promo = tl.locator('#job-promo');
  const firstRow = tl.locator('ol.career-years > li').first();

  await tab(page, 'destiny');
  await who.selectOption(YUN.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  // 小芸：今年是扛責升，最上面一句講明年起「還有」的；下一行講為什麼今年不算
  await expect(promo.locator('.gold')).toHaveText('近 5 年還有升官年：2027（46 歲）正官年。');
  await expect(promo.locator('p.say').first()).toHaveText('2026（45 歲）標「扛責升」，但流年到 2027 年 2 月初就結束，剩不到兩個月，所以從 2027（46 歲）起看。');
  // 時間軸照舊從今年列起，今年那一列照樣標扛責升
  await expect(firstRow.locator('.cy-head')).toContainText('2026（45 歲）');
  await expect(firstRow.locator('.cy-promo')).toHaveText('扛責升');

  // 阿珍：今年是近 5 年唯一的升官年，改講要等到哪一年
  await who.selectOption(ZHEN.id);
  await expect(promo.locator('.gold')).toHaveText('近 5 年沒有別的升官年，要等到 2037（52 歲）七殺年。');
  await expect(promo.locator('p.say').first()).toHaveText('2026（41 歲）標「升官」，但流年到 2027 年 2 月初就結束，剩不到兩個月，所以從 2027（42 歲）起看。');

  // 阿輝：60 歲前沒有升官年，要動挑的衝年從明年看
  await who.selectOption(HUI.id);
  await expect(promo.locator('.gold')).toHaveText('60 歲前沒有升官年；要動就挑衝的年份，最近的是 2027（59 歲）。');
  await expect(promo.locator('p.say').first()).toHaveText('2026（58 歲）標「衝」，但流年到 2027 年 2 月初就結束，剩不到兩個月，所以從 2027（59 歲）起看。');
  await expect(firstRow.locator('.cy-head .badge').first()).toHaveText('衝');

  // 伯公（77 歲）：適合開始新的事也從明年看（總評第三十六輪起就從明年看）
  await who.selectOption(BOGONG.id);
  await expect(tl.locator('.card-head h2')).toHaveText('做事的時機：未來 10 年');
  await expect(tl.locator('#job-go .gold')).toHaveText('未來 10 年適合開始新的事：2028（79 歲）、2029（80 歲）。');
  await expect(tl.locator('#job-go p.say')).toHaveText('2026（77 歲）標「動」，但流年到 2027 年 2 月初就結束，剩不到兩個月，所以從 2027（78 歲）起看。');
  await expect(firstRow.locator('.cy-head .badge').first()).toHaveText('動');

  // 小珍（沒填時辰）：各時辰的第一個升官年也從明年看，寫明從哪一年起
  await who.selectOption(ZHEN0.id);
  await expect(promo).toContainText('沒填出生時間，從 2027（42 歲）起，第一個升官年看時辰：');
  await expect(promo).not.toContainText('2026（41 歲）占');

  // 王小明：今年平平，最上面一句和以前一樣，沒有多一句
  await who.selectOption(ME.id);
  await expect(promo.locator('.gold')).toHaveText('近 5 年沒有升官年，要等到 2049（59 歲）正官年。');
  await expect(promo).not.toContainText('流年到');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('剛認識的人（#288）：只輸入生日看對方是哪一種人；沒填時間時晚上 11 點會換一類有註明；適量就好不貼在人身上；不存名單、不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page, [ME]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('people');
  const card = dv.locator('#people-quick');
  // 收在五種人卡底下的摺疊：打開才看得到表單
  await expect(card.locator('summary')).toHaveText('剛認識的人：輸入生日查是哪一種');
  await expect(card.getByRole('button', { name: '看是哪一種人' })).toBeHidden();
  await card.locator('summary').click();
  await expect(card.getByRole('button', { name: '看是哪一種人' })).toBeVisible();
  await expect(dv.locator('#people-roles .need-foot')).toContainText('貴人生肖');
  // 手機裡存的所有東西：查前查後要一模一樣（不存名單、也不偷存表單）
  const dump = () => page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  const before = await dump();
  const out = card.locator('.need-quick-out');
  const ask = async (roc, m, d) => {
    await card.locator('input[inputmode="numeric"]').fill(roc);
    await card.locator('.birth-form select').nth(0).selectOption(m);
    await card.locator('.birth-form select').nth(1).selectOption(d);
    await card.getByRole('button', { name: '看是哪一種人' }).click();
  };
  // 虛構的阿傑：民國 77 年 3 月 3 日（丁火，對王小明的壬水是財），沒填出生時間
  await ask('77', '3', '3');
  await expect(out.locator('h3')).toHaveText('對方是「帶資源和機會給你的人」');
  await expect(out.locator('.need-role-head .badge')).toHaveText('最需要');
  await expect(out.locator('.need-marks')).toHaveText('屬龍');
  await expect(out.locator('.need-helps')).toHaveText('幫得上：工作（牽線、介紹客戶）；錢（介紹生意、指點門路）');
  await expect(out).toContainText('多聯絡、多交流：機會和資源常從這種人手上來。');
  // 優點（#284，和每個人的卡片同一套）：八字、占星、生命靈數、瑪雅四家，兩家以上同斷才寫，標明哪幾家
  await expect(out).toContainText('優點「細膩敏感、直覺強」：察覺力強，別人沒說出口的對方感覺得到（八字、占星、瑪雅三家同斷）。');
  await expect(out).toContainText('怎麼跟對方說話：找安靜的時候慢慢聊，對方才講心裡話。肯定對方的用心和專業，對方會記在心裡。');
  // 晚上 11 點出生時子時換日，隔天是戊土：換一類就註明；優點還是占星、瑪雅同斷的那一項，不說優點換了
  await expect(out.locator('.hint')).toHaveText('晚上 11 點以後出生的話，對方是「給你目標、管得住你的人」，說話方式也換一型：問到出生時間再查一次。');
  // 問到出生時間（早上 10 點）：不用再註明
  const know = card.locator('label.check', { hasText: '我知道出生時間' }).locator('input');
  await know.check();
  await card.locator('input[type="time"]').fill('10:00');
  await card.getByRole('button', { name: '看是哪一種人' }).click();
  await expect(out.locator('.hint')).toHaveCount(0);
  await expect(out.locator('h3')).toHaveText('對方是「帶資源和機會給你的人」');
  // 虛構的阿姨：民國 68 年 6 月 2 日（庚金是印，對王小明適量就好）：不標等級、只說照平常相處；屬羊是貴人生肖、和屬馬六合
  await know.uncheck();
  await ask('68', '6', '2');
  await expect(out.locator('h3')).toHaveText('對方是「照顧你、指點你的人」');
  await expect(out.locator('.need-role-head .badge')).toHaveCount(0);
  await expect(out.locator('.need-marks .badge')).toHaveText(['貴人生肖', '生肖六合']);
  await expect(out).toContainText('照平常相處就好。');
  await expect(out).not.toContainText('適量就好');
  await expect(out).toContainText('優點「愛思考、會分析」：看得透、會抓重點，適合解決複雜的問題（占星、生命靈數兩家同斷）。');
  // 晚上 11 點換成隔天辛金：還是同一類，但說話方式換一型，照樣註明（優點沒換，不提）
  await expect(out.locator('.hint')).toHaveText('晚上 11 點以後出生的話，說話方式換成像珠寶的那一型：問到出生時間再查一次。');
  // 換星座那天出生（虛構的民國 74 年 1 月 20 日，太陽 10:57 進水瓶座）：沒填時間就註明另一個星座的優點；占星有說的排前面
  await ask('74', '1', '20');
  await expect(out.locator('.hint', { hasText: '換星座那天' })).toHaveText('換星座那天出生：10:57 以前出生的話是摩羯座，優點換成「穩重踏實」「有主見、能帶頭」：問到出生時間再查一次。');
  // 年份沒填：說要補什麼
  await card.locator('input[inputmode="numeric"]').fill('');
  await card.getByRole('button', { name: '看是哪一種人' }).click();
  await expect(out.locator('.warn')).toHaveText('請輸入出生年份（數字）');
  // 不存名單：存的東西查前查後一樣，名單還是只有自己；只在手機上算，不連外、不送出
  expect(await dump()).toBe(before);
  await tab(page, 'me');
  await expect(page.locator('#view-me ul.people li')).toHaveCount(1);
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('每個人的卡片（#284）：他是你的哪一種人、優點（四家兩家以上同斷）、怎麼說話、喜好筆記（只存手機、重新整理還在、編輯表單不會蓋掉）、什麼時候找他、反過來；一次開一張；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-15T00:00:00.000Z';
  const raw = (y, m, d) => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: false, time: '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的朋友（沒填出生時間）：阿傑丁火（對王小明的壬水是財、最需要）、小美甲木（食傷；反過來王小明是她最需要的印）
  await seed(page, [ME, MOM,
    { id: 'p-5555555555555555', name: '阿傑', gender: '男', createdAt: at, raw: raw(1988, 3, 3) },
    { id: 'p-6666666666666666', name: '小美', gender: '女', createdAt: at, raw: raw(1992, 7, 7) },
  ]);
  await page.goto('/');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const row = (name) => me.locator('ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: new RegExp(`^${name}$`) }) });
  // 「我」沒有卡片；其他人都有，按鈕照性別寫他、她
  await expect(row('我').getByRole('button', { name: /的卡片$/ })).toHaveCount(0);
  await expect(row('媽媽').getByRole('button', { name: '她的卡片' })).toBeVisible();
  const ajBtn = row('阿傑').getByRole('button', { name: '他的卡片' });
  await expect(ajBtn).toHaveAttribute('aria-expanded', 'false');
  await ajBtn.click();
  const aj = row('阿傑').locator('.pcard');
  await expect(row('阿傑').getByRole('button', { name: '收起卡片' })).toHaveAttribute('aria-expanded', 'true');
  // 1. 他是你的哪一種人（加記號）
  await expect(aj.getByRole('heading', { name: '阿傑是「帶資源和機會給你的人」' })).toBeVisible();
  await expect(aj.locator('.need-role-head').first().locator('.badge')).toHaveText('最需要');
  await expect(aj.locator('.need-marks')).toHaveText('屬龍');
  await expect(aj.locator('.need-helps')).toHaveText('幫得上：工作（牽線、介紹客戶）；錢（介紹生意、指點門路）');
  await expect(aj.locator('.pcard-sec').first().locator('.hint')).toHaveText('晚上 11 點以後出生的話，阿傑是「給你目標、管得住你的人」，說話方式也換一型：問到出生時間再查一次。');
  // 2. 優點：八字、占星、生命靈數、瑪雅四家，兩家以上同斷才寫，標明哪幾家　3. 怎麼跟他說話
  await expect(aj.locator('.pcard-sec').nth(1)).toHaveText('優點「細膩敏感、直覺強」：察覺力強，別人沒說出口的他感覺得到（八字、占星、瑪雅三家同斷）。');
  await expect(aj.getByRole('heading', { name: '怎麼跟他說話' })).toBeVisible();
  await expect(aj.locator('.pcard-sec').nth(2).locator('li')).toHaveText(['找安靜的時候慢慢聊，他才講心裡話。', '肯定他的用心和專業，他會記在心裡。']);
  // 5. 什麼時候找他：兩人都順的日子（算好才補上）、國曆和農曆生日倒數、太歲
  const when = aj.locator('.pcard-sec').nth(4);
  await expect(when.getByRole('heading', { name: '什麼時候找他' })).toBeVisible();
  await expect(when).toContainText(/接下來 45 天，兩人都順的日子：\d+\/\d+（.）/);
  await expect(when).toContainText('國曆生日 3/3，還有 78 天。');
  await expect(when).toContainText('農曆生日 正月十六（國曆 2027/2/21），還有 68 天。');
  await expect(when).toContainText('今年和明年都沒有犯太歲。');
  // 6. 反過來：你是他的哪一種人；沒填他的出生時間，十二個時辰比過後看得到的一行註明
  const back = aj.locator('.pcard-sec').nth(5);
  await expect(back.getByRole('heading', { name: '反過來：你是阿傑的「給他目標、管得住他的人」' })).toBeVisible();
  await expect(back.locator('.badge')).toHaveText('平常');
  await expect(back).toContainText('該提醒他的事就提醒：他聽得進你的話。');
  await expect(back.locator('.pcard-back-note')).toHaveText('沒填阿傑的出生時間：十二個時辰逐一排過，近八成的出生時間一樣；其他時辰你是他最需要的「給他目標、管得住他的人」（近兩成）、「帶資源和機會給他的人」（不到一成）。');
  // 推算過程收著；App 整理的兩樣有標明
  const why = aj.locator('details.more');
  await expect(why).not.toHaveAttribute('open', '');
  await why.locator('summary').click();
  await expect(why).toContainText('阿傑出生那天的天干是丁（五行屬火），對你的日主壬水是「財」');
  await expect(why).toContainText('挑中的日子為什麼順');
  await expect(why).toContainText('優點怎麼挑：八字（日主丁火）：「細膩敏感、直覺強」「好學、有貴人」；占星（太陽雙魚座）：');
  await expect(why).toContainText('只看不受出生時辰影響的這幾家');
  await expect(aj).toContainText('「幫得上」和「怎麼跟他說話」是 App 整理的生活經驗對照，不是古書原文');
  // 4. 喜好筆記：字數、儲存、只存在手機
  const note = aj.getByRole('textbox', { name: '阿傑的喜好筆記' });
  await expect(note).toHaveAttribute('maxlength', '200');
  await note.fill('喜歡喝無糖綠茶\n週末爬山');
  await expect(aj.locator('.pcard-count')).toHaveText('12／200');
  await aj.getByRole('button', { name: '儲存筆記' }).click();
  await expect(aj.locator('.pcard-sec').nth(3)).toContainText('已存在這支手機。');
  const stored = (name) => page.evaluate((n) => JSON.parse(localStorage.getItem('star.v1.people')).find((p) => p.name === n).note ?? null, name);
  expect(await stored('阿傑')).toBe('喜歡喝無糖綠茶\n週末爬山');
  // 存筆記不叫整頁重畫：卡片還開著、打的字還在
  await expect(note).toHaveValue('喜歡喝無糖綠茶\n週末爬山');
  // 一次只開一張：打開小美的，阿傑的收起來、按鈕換回原本的字
  await row('小美').getByRole('button', { name: '她的卡片' }).click();
  await expect(me.locator('.pcard')).toHaveCount(1);
  await expect(ajBtn).toHaveAttribute('aria-expanded', 'false');
  const xm = row('小美').locator('.pcard');
  await expect(xm.getByRole('heading', { name: '小美是「你帶的人、聽你說話的人」' })).toBeVisible();
  await expect(xm.locator('.pcard-sec').nth(1).locator('p')).toHaveText(['「有主見、能帶頭」：能拍板、敢扛責任，事情亂的時候大家會看她（八字、生命靈數、瑪雅三家同斷）。', '「會照顧人、重家庭」：會照顧人，大家信任她、願意跟她合作（占星、瑪雅兩家同斷）。']);
  // 打完字點別的地方（輸入框失去焦點）也會存，不用一定按「儲存筆記」
  const xmNote = xm.getByRole('textbox', { name: '小美的喜好筆記' });
  await xmNote.fill('不吃辣');
  await xmNote.blur();
  await expect(xm.locator('.pcard-sec').nth(3)).toContainText('已存在這支手機。');
  expect(await stored('小美')).toBe('不吃辣');
  // 甲木換乙木：同一類，但說話方式換一型，照樣註明（優點只是兩項順序對調，不算換）
  await expect(xm.locator('.pcard-sec').first().locator('.hint')).toHaveText('晚上 11 點以後出生的話，說話方式換成像藤蔓的那一型：問到出生時間再查一次。');
  const xmBack = xm.locator('.pcard-sec').nth(5);
  await expect(xmBack.getByRole('heading', { name: '反過來：你是小美的「照顧她、指點她的人」' })).toBeVisible();
  await expect(xmBack.locator('.need-role-head .badge')).toHaveText('最需要');
  await expect(xmBack.locator('.pcard-back-note')).toHaveText('沒填小美的出生時間：十二個時辰逐一排過，結果都一樣。');
  // 收起卡片：回到那一列
  await xm.getByRole('button', { name: '收起卡片' }).click();
  await expect(me.locator('.pcard')).toHaveCount(0);
  await expect(row('小美').getByRole('button', { name: '她的卡片' })).toBeFocused();
  // 沒重新整理就再打開阿傑的卡片：筆記是剛存的那份，不是名單畫出來當時的舊資料（舊的再改再存，會把新筆記蓋掉）
  await ajBtn.click();
  await expect(row('阿傑').getByRole('textbox', { name: '阿傑的喜好筆記' })).toHaveValue('喜歡喝無糖綠茶\n週末爬山');
  // 媽媽：對王小明是適量就好的那一類 → 不標等級、只說照平常相處；有出生時間就沒有時辰的註明
  await row('媽媽').getByRole('button', { name: '她的卡片' }).click();
  const mom = row('媽媽').locator('.pcard');
  await expect(mom.getByRole('heading', { name: '媽媽是「跟你並肩打拚的人」' })).toBeVisible();
  await expect(mom.locator('.pcard-sec').first().locator('.need-role-head .badge')).toHaveCount(0);
  await expect(mom.locator('.pcard-sec').first()).toContainText('照平常相處就好。');
  // 反過來講的是她需要誰：名字照她的年紀（六十歲以上），不是上班年紀的「跟她並肩打拚的人」
  await expect(mom.getByRole('heading', { name: '反過來：你是媽媽的「陪她作伴的人」' })).toBeVisible();
  // 「適量就好」不貼在人身上：卡片各段都不出現，只在推算過程講「這一類」
  await expect(mom.locator('.pcard-sec', { hasText: '適量就好' })).toHaveCount(0);
  await expect(mom.locator('details.more')).toContainText('這一類對你是適量就好');
  await expect(mom).toContainText('國曆生日 11/20，還有 340 天。');
  await expect(mom.locator('.pcard-sec').nth(4)).toContainText(/接下來 45 天/);
  await expect(mom.locator('.pcard-back-note')).toBeEmpty();
  // 重新整理：筆記還在（只存在這支手機）
  await page.reload();
  await tab(page, 'me');
  await row('阿傑').getByRole('button', { name: '他的卡片' }).click();
  const note2 = row('阿傑').getByRole('textbox', { name: '阿傑的喜好筆記' });
  await expect(note2).toHaveValue('喜歡喝無糖綠茶\n週末爬山');
  // 編輯表單開著時在卡片改筆記，再按表單的儲存：筆記不會被蓋回舊的（表單要用存檔當下的那一筆）
  await row('阿傑').getByRole('button', { name: '編輯' }).click();
  await expect(me.getByRole('heading', { name: '編輯：阿傑' })).toBeVisible();
  const note3 = row('阿傑').getByRole('textbox', { name: '阿傑的喜好筆記' });
  await note3.fill('改成喜歡烏龍茶');
  await row('阿傑').getByRole('button', { name: '儲存筆記' }).click();
  await expect(row('阿傑').locator('.pcard-sec').nth(3)).toContainText('已存在這支手機。');
  await me.getByRole('button', { name: '計算並儲存' }).click();
  await expect(me.getByRole('heading', { name: '編輯：阿傑' })).toHaveCount(0);
  expect(await stored('阿傑')).toBe('改成喜歡烏龍茶');
  // 清空筆記：這一欄不存了
  await row('阿傑').getByRole('textbox', { name: '阿傑的喜好筆記' }).fill('');
  await row('阿傑').getByRole('button', { name: '儲存筆記' }).click();
  await expect(row('阿傑').locator('.pcard-sec').nth(3)).toContainText('筆記已清空。');
  expect(await stored('阿傑')).toBe(null);
  // 全部在手機上算：沒有連到別的網站、沒有送出資料
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('多胞胎：第 2 個出生時紫微借兄弟宮，解讀說明哪裡一樣哪裡不同', async ({ page }) => {
  await seed(page, [{ ...ME, name: '弟弟', fullName: '', birthOrder: 2, self: false }]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  // 多胞胎怎麼看是綜合解讀的依據，收在摺疊裡
  await openFold(page, 'reading');
  await expect(dv.getByRole('heading', { name: '多胞胎怎麼看' })).toBeVisible();
  await expect(dv.getByText(/上升星座平均每 2 小時換一個/)).toBeVisible();
  // 填了出生順序就要自動把出生時分加進瑪雅曆（否則兩個雙胞胎的瑪雅結果一模一樣）；各系統原文收在「各系統怎麼說」
  await dv.locator('details.area > summary', { hasText: '個性' }).click();
  await expect(dv.getByText(/已把出生時分加進計算/)).toBeVisible();
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('ziwei');
  await openFold(page, 'ziwei');
  await expect(dv.getByText(/多胞胎第 2 個出生/)).toBeVisible();
  await dv.locator('.palace', { hasText: '命宮' }).click();
  await expect(dv.locator('.palace-detail h3')).toContainText('原本的兄弟');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('maya');
  await expect(dv.locator('#maya-twin')).toBeChecked();
});

/**
 * 分數環播完以後實際畫出來的弧要剛好到分數：沿著環的中線每 10 度取一個點，分數以前要是環的顏色、以後要是灰底。
 * 只看元素或樣式會漏掉「弧沒畫出來」「整圈都亮」「露出不該露的半圓」這種錯，所以看截圖。
 */
/**
 * 元素截圖。WebKit 截圖前，Playwright 會在頁面插一個「body {}」的 <style> 再拿掉（讓動畫對齊；playwright-core 的
 * shouldToggleStyleSheetToSyncAnimations 只有 WebKit 是 true），App 的 CSP 不准插樣式，就多出兩行錯誤：
 * 瀏覽器的「Refused to apply a stylesheet…」和上面 beforeEach 印的「CSP 擋下：style-src-elem inline」。
 * 那是測試工具自己造成的（2026-12-08 CI 在 WebKit 紅燈）：每截一次圖只拿掉這兩種各一行；
 * 多出來的（例如 App 自己插樣式被擋）照樣留著讓測試紅燈。Chromium 截圖不插樣式，全部照樣檢查。
 */
async function shot(locator) {
  const page = locator.page();
  const from = errors.length;
  const png = await locator.screenshot();
  // CSP 的違規事件是排進下一個工作才發：等頁面跑完一輪，該來的錯誤都進來了再挑
  await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
  if (page.context().browser()?.browserType().name() === 'webkit') {
    const added = errors.splice(from);
    for (const re of [/^console: Refused to apply a stylesheet because .*style-src directive/, /^console: CSP 擋下：style-src-elem inline /]) {
      const k = added.findIndex((e) => re.test(e));
      if (k >= 0) added.splice(k, 1);
    }
    errors.push(...added);
  }
  return png;
}

async function ringMistakes(page, ring, value) {
  await expect.poll(() => ring.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  const png = await shot(ring);
  const { width } = await ring.boundingBox();
  const color = await ring.evaluate((el) => getComputedStyle(el).color);
  const blank = await page.context().newPage(); // 空白頁沒有 App 的 CSP，才能讀截圖的像素
  try {
    return await blank.evaluate(async ({ b64, arc, cssWidth, v }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const [R, G, B] = arc.match(/\d+/g).map(Number);
      const k = c.width / cssWidth;
      const mid = (cssWidth / 2 - 4) * k; // 8px 寬的環，中線在外緣往內 4px
      const end = v * 3.6;
      const out = [];
      for (let deg = 5; deg < 360; deg += 10) {
        if (Math.abs(deg - end) < 8) continue; // 弧的尾端有反鋸齒，不判斷
        const rad = (deg * Math.PI) / 180;
        const [r, g, b] = ctx.getImageData(Math.round(c.width / 2 + mid * Math.sin(rad)), Math.round(c.height / 2 - mid * Math.cos(rad)), 1, 1).data;
        const isArc = Math.abs(r - R) + Math.abs(g - G) + Math.abs(b - B) < 60;
        if (isArc !== deg < end) out.push(`${deg}°${isArc ? '有弧' : '沒弧'}`);
      }
      return out;
    }, { b64: png.toString('base64'), arc: color, cssWidth: width, v: value });
  } finally {
    await blank.close();
  }
}

/**
 * 測試機沒有能用的動作感測器（Chromium、WebKit 的測試模式都拿不到 DeviceMotionEvent）：換成假的。
 * 記下每次問權限時是不是正在處理點擊：iPhone 只在點下去的當下跳出詢問，先 await 別的東西再問就直接被當成拒絕，
 * 使用者連問都沒被問到。也記下目前掛著幾個 devicemotion 監聽（沒權限不該聽、關掉龜殼要拿掉）。
 */
async function fakeMotion(page, answer) {
  await page.addInitScript((ans) => {
    let clicking = false;
    window.addEventListener('click', () => { clicking = true; }, true);
    window.addEventListener('click', () => { clicking = false; });
    const asks = [];
    const live = new Set();
    const add = window.addEventListener;
    const remove = window.removeEventListener;
    window.addEventListener = function (type, fn, ...rest) {
      if (type === 'devicemotion') live.add(fn);
      return add.call(this || window, type, fn, ...rest);
    };
    window.removeEventListener = function (type, fn, ...rest) {
      if (type === 'devicemotion') live.delete(fn);
      return remove.call(this || window, type, fn, ...rest);
    };
    window.__motion = { asks, live: () => live.size };
    class FakeMotionEvent extends Event {
      constructor(type, init = {}) {
        super(type, init);
        this.acceleration = init.acceleration ?? null;
        this.accelerationIncludingGravity = init.accelerationIncludingGravity ?? null;
        this.rotationRate = null;
        this.interval = 16;
      }

      static requestPermission() {
        asks.push(clicking);
        return Promise.resolve(ans);
      }
    }
    Object.defineProperty(window, 'DeviceMotionEvent', { value: FakeMotionEvent, configurable: true, writable: true });
  }, answer);
}

/** 在頁面裡搖手機：每 50 毫秒送一筆加速度，每 0.15 秒用力一次（14 m/s²），搖 ms 毫秒後停下來 */
const shakePhone = (page, ms = 900) => page.evaluate(async (dur) => {
  const send = (m) => window.dispatchEvent(new DeviceMotionEvent('devicemotion', {
    acceleration: { x: m, y: 0, z: 0 },
    accelerationIncludingGravity: { x: m, y: 0, z: 9.81 },
  }));
  for (let t = 0; t < dur; t += 50) {
    send(t % 150 === 0 ? 14 : 1);
    await new Promise((r) => setTimeout(r, 50));
  }
}, ms);

/**
 * 開始記：龜殼的提示換過哪些字、動畫動到哪些屬性，記到結果出現 label（例如「第 1 次（初爻）」）為止。
 * 先掛好再搖、再點：「搖……」只出現不到一秒，事後才去看會漏掉。回傳拿結果的函式
 */
async function watchToss(page, label) {
  await page.evaluate((want) => {
    const box = document.querySelector('.cs');
    const hint = document.querySelector('.cs-hint');
    const hints = [];
    const props = new Set();
    let lift = 0;
    let tips = false;
    const look = (a) => {
      for (const k of a.effect.getKeyframes()) {
        for (const p of Object.keys(k)) props.add(p);
        // 俯瞰：銅錢飛起來看起來變大（scale）、龜殼往前傾倒出銅錢（殼口在上面：rotateX 正的＝殼尾抬起來）
        const sc = String(k.transform || '').match(/scale\(([\d.]+)\)/);
        if (sc && a.effect.target.matches('.cs-fly')) lift = Math.max(lift, Number(sc[1]));
        if (a.effect.target.matches('.cs-art') && /rotateX\([1-9]/.test(String(k.transform || ''))) tips = true;
      }
    };
    // element.animate() 一呼叫就記：只靠每格查一次 getAnimations()，機器慢時兩格之間可能隔很久（本機加 CPU 負載量到將近 1 秒），
    // 1.7 秒的往前傾會整段落在兩次查詢之間、播完就不見了（2026-12-09 CI 的 WebKit：龜殼往前傾沒看到，重跑才過）
    const play = Element.prototype.animate;
    Element.prototype.animate = function animate(...args) {
      const a = play.apply(this, args);
      if (box.contains(this)) look(a);
      return a;
    };
    const mo = new MutationObserver(() => { if (hints.at(-1) !== hint.textContent) hints.push(hint.textContent); });
    mo.observe(hint, { childList: true, characterData: true, subtree: true });
    window.__tossWatch = (async () => {
      const until = performance.now() + 15000;
      // 換 class 開始的 CSS 動畫不經過 element.animate()，照樣每格查一次。
      // 結果出現後再記一次：標籤的淡入和結果是同一刻開始的，先判斷「出現了」就停會漏掉它
      for (;;) {
        for (const a of box.getAnimations({ subtree: true })) look(a);
        if (document.querySelector('.cs-which')?.textContent === want || performance.now() > until) break;
        await new Promise((r) => requestAnimationFrame(r));
      }
      Element.prototype.animate = play;
      mo.disconnect();
      return { hints, lift, tips, props: [...props].filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p)).sort() };
    })();
  }, label);
  return () => page.evaluate(() => window.__tossWatch);
}

/**
 * 開始記星落：提示換過哪些字、動畫動到哪些屬性、每一道光射到哪、每顆被打中的星、每顆流星的第一格和最後一格，記到結果出現為止。
 * element.animate() 一呼叫就記：光只亮 0.42 秒、星的亮點閃一下就收起來，機器慢時（CI 的 WebKit 兩格之間量過將近 1 秒）
 * 每格查一次 getAnimations() 會整段漏掉。先掛好再按、再搖：「星落中……」只出現一下，事後才去看會漏掉。回傳拿結果的函式。
 * 座標都是舞台上的：星的 left、top 是亮點中心；光的 left 和中線是射出去的那一點；球的 left 加半徑是托盤那一格的中心
 */
async function watchStars(page) {
  await page.evaluate(() => {
    const box = document.querySelector('.lr');
    const hint = box.querySelector('.lr-hint');
    const hints = [hint.textContent];
    const props = new Set();
    const beams = [];
    const flares = [];
    const meteors = [];
    const note = () => { if (hints.at(-1) !== hint.textContent) hints.push(hint.textContent); };
    const px = (v) => parseFloat(v);
    const play = Element.prototype.animate;
    Element.prototype.animate = function animate(...args) {
      const a = play.apply(this, args);
      if (!box.contains(this)) return a;
      const frames = a.effect.getKeyframes();
      for (const k of frames) for (const p of Object.keys(k)) props.add(p);
      if (this.matches('.lr-beam')) {
        beams.push({ x: px(this.style.left), y: px(this.style.top) + this.offsetHeight / 2, w: this.offsetWidth, hit: frames[1].transform });
      } else if (this.matches('.lr-dot')) {
        const star = this.closest('.lr-star');
        const num = star.querySelector('.lr-num');
        flares.push({ n: num.textContent, alt: star.classList.contains('alt'), x: px(star.style.left), y: px(star.style.top), numShown: getComputedStyle(num).visibility !== 'hidden' });
      } else if (this.matches('.lr-ball') && frames.length > 3) {
        // 流星是一格一格算好的關鍵影格；排順序、淡出只有兩三格
        meteors.push({ n: this.textContent, alt: this.classList.contains('alt'), first: frames[0], last: frames.at(-1), x: px(this.style.left) + this.offsetWidth / 2, y: px(this.style.top) + this.offsetHeight / 2 });
      }
      return a;
    };
    const mo = new MutationObserver(note);
    mo.observe(hint, { childList: true, characterData: true, subtree: true });
    window.__starWatch = (async () => {
      const until = performance.now() + 20000;
      while (!box.querySelector('.lr-result').textContent && performance.now() < until) await new Promise((r) => requestAnimationFrame(r));
      Element.prototype.animate = play;
      note();
      mo.disconnect();
      return { hints, beams, flares, meteors, props: [...props].filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p)).sort() };
    })();
  });
  return () => page.evaluate(() => window.__starWatch);
}

/** 關鍵影格的 transform → 往右、往下（translate）、轉幾度（rotate）、放大倍數（scale 或 scaleX）；沒寫的用預設值 */
function tf(t) {
  const s = String(t);
  const num = (re, d) => {
    const m = s.match(re);
    return m ? Number(m[1]) : d;
  };
  const tr = s.match(/translate\((-?[\d.]+)px(?:,\s*(-?[\d.]+)px)?\)/);
  return { x: tr ? Number(tr[1]) : 0, y: tr ? Number(tr[2] ?? 0) : 0, rot: num(/rotate\((-?[\d.]+)deg\)/, 0), scale: num(/scaleX?\(([\d.]+)\)/, 1) };
}

/** 等星落層裡播得完的動畫都播完（星的閃爍、道符的浮動是無限循環，等不完；被取消的也算結束） */
const settleStars = (page) => page.evaluate(() => Promise.allSettled(document.querySelector('.lr').getAnimations({ subtree: true })
  .filter((a) => a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished)).then((r) => r.length));

/**
 * 星落畫面哪裡沒排好：左右超出、（fit 時）要捲動才看得完、號碼字疊在一起、道符蓋到星、星擠成一團、結果的字被按鈕蓋到。
 * 號碼和結果量的是字本身（Range），不是框：號碼的框比字寬；結果的段落會被 flex 壓扁，框沒碰到按鈕、字照樣跑進按鈕底下
 * （2026-12-10 在 320×640 的威力彩量到：結果折成兩行，第二行被「再來一組」「完成」蓋住）
 */
const skyProblems = (page, { fit }) => page.evaluate((needFit) => {
  const box = document.querySelector('.lr');
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const out = [];
  if (box.scrollWidth > box.clientWidth) out.push(`內容寬 ${box.scrollWidth}`);
  if (needFit && box.scrollHeight > box.clientHeight + 1) out.push(`要捲動才看得完：內容高 ${box.scrollHeight}，畫面 ${box.clientHeight}`);
  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const textRect = (el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return r.getBoundingClientRect();
  };
  const meet = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  for (const el of box.querySelectorAll('.lr-top, .lr-hint, .lr-num, .lr-band, .lr-fu-paper, .lr-socket, .lr-sep, .lr-ball, .lr-result, .lr-actions button')) {
    if (!shown(el)) continue;
    const r = el.matches('.lr-num, .lr-result') ? textRect(el) : el.getBoundingClientRect();
    if (r.width === 0) continue;
    if (r.left < -0.5 || r.right > vw + 0.5 || (needFit && (r.top < -0.5 || r.bottom > vh + 0.5))) out.push(`${el.className}「${el.textContent.slice(0, 12)}」：${Math.round(r.left)},${Math.round(r.top)}～${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  const nums = [...box.querySelectorAll('.lr-num')].filter(shown).map((el) => ({ t: `${el.closest('.alt') ? '第二區 ' : ''}${el.textContent}`, r: textRect(el) }));
  for (let i = 0; i < nums.length; i += 1) {
    for (let j = i + 1; j < nums.length; j += 1) if (meet(nums[i].r, nums[j].r)) out.push(`號碼 ${nums[i].t} 和 ${nums[j].t} 疊在一起`);
  }
  if (nums.length) {
    const spread = Math.max(...nums.map((x) => x.r.right)) - Math.min(...nums.map((x) => x.r.left));
    if (spread < vw * 0.7) out.push(`星擠在中間：只散開 ${Math.round(spread)}px`);
  }
  const paper = box.querySelector('.lr-fu-paper');
  if (shown(paper)) {
    const p = paper.getBoundingClientRect();
    for (const s of box.querySelectorAll('.lr-star')) if (shown(s) && meet(p, s.getBoundingClientRect())) out.push(`道符蓋到 ${s.textContent}`);
  }
  const res = box.querySelector('.lr-result');
  if (res.textContent) {
    const t = textRect(res);
    for (const b of box.querySelectorAll('.lr-actions button')) if (shown(b) && meet(t, b.getBoundingClientRect())) out.push(`結果的字（${Math.round(t.top)}～${Math.round(t.bottom)}）被「${b.textContent}」蓋到`);
  }
  return out;
}, fit);

/** 托盤上每顆球的中心、每一格的中心（照順序）：球都放對格子時兩邊一樣 */
const traySpots = (page) => page.evaluate(() => {
  const mid = (el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
  };
  return { balls: [...document.querySelectorAll('.lr-ball')].map(mid), sockets: [...document.querySelectorAll('.lr-socket')].map(mid) };
});

/** 按住道符（符紙中間）→ 回傳放開的函式 */
async function holdTalisman(page) {
  const box = await page.locator('.lr-fu').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  return () => page.mouse.up();
}

/**
 * 記下每一次 element.animate()：哪個元素、關鍵影格、延遲與長度、當下在頁面上的位置。
 * 為什麼不直接查 getAnimations()：亮一圈、數字飛進卦位這類效果播完就把元素拿掉，
 * 機器慢（CI、WebKit）時測試還沒查到就播完了，會誤判成「沒有動畫」；在呼叫的當下記下來就不會錯過。
 */
async function recordAnimate(page) {
  await page.addInitScript(() => {
    const seen = [];
    window.__animate = seen;
    const play = Element.prototype.animate;
    Element.prototype.animate = function animate(keyframes, options) {
      const r = this.getBoundingClientRect();
      seen.push({
        cls: this.getAttribute('class') || '',
        id: this.id || '',
        parent: (this.parentElement && this.parentElement.getAttribute('class')) || '',
        text: (this.textContent || '').slice(0, 40),
        keyframes: JSON.parse(JSON.stringify(keyframes)),
        timing: typeof options === 'number' ? { duration: options } : { ...options },
        box: { x: r.left + scrollX, y: r.top + scrollY },
      });
      return play.call(this, keyframes, options);
    };
  });
}
/** 讀螢幕軟體念的那一句（App 共用的朗讀區，畫面上看不到） */
// 讀螢幕軟體念了哪幾句（依序）：播報區（#sr-announce）念完幾秒就清空，直接讀畫面上的字會跟時間賽跑，
// 所以從開頁就把每一句記下來；也看得出是不是只念一次
async function recordSpoken(page) {
  await page.addInitScript(() => {
    const said = [];
    window.__said = said;
    let prev = '';
    new MutationObserver(() => {
      const el = document.getElementById('sr-announce');
      const text = el ? el.textContent : '';
      if (text && text !== prev) said.push(text);
      prev = text;
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
}
const said = (page) => page.evaluate(() => window.__said);

/** 快速配對：依序填名字和星座（SIGNS 的序號），人數不夠就按「加一個人」，再開始配對 */
async function quickMatch(page, people) {
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '快速' }).click();
  while (await mv.getByRole('textbox', { name: /^第 \d 位名字$/ }).count() < people.length) await mv.getByRole('button', { name: '＋ 加一個人' }).click();
  for (const [i, [name, sign]] of people.entries()) {
    await mv.getByRole('textbox', { name: `第 ${i + 1} 位名字` }).fill(name);
    await mv.getByRole('combobox', { name: `第 ${i + 1} 位星座` }).selectOption(String(sign));
  }
  await mv.getByRole('button', { name: '開始配對' }).click();
  return mv;
}
/**
 * 對照表（table.compare）在畫面上的樣子：框裡還要不要左右滑（overflow）、哪些格子的字露在框外（要滑才看得到）、
 * 每格的字排成幾行（用字當 key）。名字很長時，表頭的名字要換行，整張表放得進框裡。
 */
function compareFacts(wrap) {
  const wb = wrap.getBoundingClientRect();
  const hidden = [];
  const lines = {};
  for (const c of wrap.querySelectorAll('th, td')) {
    const t = c.textContent.trim();
    if (!t) continue;
    const r = document.createRange();
    r.selectNodeContents(c);
    const b = r.getBoundingClientRect();
    if (b.left < wb.left - 0.5 || b.right > wb.right + 0.5) hidden.push(t);
    lines[t] = new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
  }
  return { overflow: wrap.scrollWidth - wrap.clientWidth, hidden, lines };
}
/**
 * 兩人「紅線牽星」量到的樣子（畫面上的 px）：分數環是不是在結上、紅線是不是從星牽進環裡、
 * 露在環外的線有沒有跑出圖或穿過名字、名字有沒有被環蓋到或壓到命星；也回傳線在中點垂了幾 px（比鬆緊）、
 * 每個名字和星座排成幾行（太長要換行、整個顯示，不截短）。
 * 預期的線直接用 App 的幾何算（js/core/fate-thread.js），比對畫出來的 path 是不是照著顯示的分數畫。
 */
function fateFacts(fig) {
  return fig.evaluate(async (el) => {
    const { fateLayout } = await import('/js/core/fate-thread.js');
    const problems = [];
    const svg = el.querySelector('svg.fate-sky');
    const ring = el.querySelector('.score-ring');
    const score = Number(ring.querySelector('b').textContent);
    const L = fateLayout(score);
    const sb = svg.getBoundingClientRect();
    const k = sb.width / L.w;
    const toScreen = (p) => ({ x: sb.left + p.x * k, y: sb.top + p.y * k });
    const rb = ring.getBoundingClientRect();
    const rc = { x: rb.left + rb.width / 2, y: rb.top + rb.height / 2 };
    const rr = rb.width / 2;
    const knot = toScreen(L.knot);
    const fb = el.getBoundingClientRect();
    if (Math.hypot(rc.x - knot.x, rc.y - knot.y) > 1) problems.push(`分數環中心 (${rc.x.toFixed(1)}, ${rc.y.toFixed(1)}) 不在結上 (${knot.x.toFixed(1)}, ${knot.y.toFixed(1)})`);
    if (rb.top < fb.top - 0.5 || rb.bottom > fb.bottom + 0.5 || rb.left < fb.left - 0.5 || rb.right > fb.right + 0.5) problems.push('分數環超出圖');
    // 名字、星座的字本身（Range 量字，不是量整個方塊）。萬一被截短，Range 量到的是整串字（含被藏起來的那段），
    // 要再和自己的方塊取交集，才是畫面上看得到的字；排成幾行看 Range 的每一段落在幾個不同的高度
    const words = [...el.querySelectorAll('.fate-name b, .fate-name small')].map((n) => {
      const r = document.createRange();
      r.selectNodeContents(n);
      const b = r.getBoundingClientRect();
      const box = n.getBoundingClientRect();
      const lines = new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
      return { text: n.textContent, l: Math.max(b.left, box.left), r: Math.min(b.right, box.right), t: Math.max(b.top, box.top), b: Math.min(b.bottom, box.bottom), lines, clip: n.scrollWidth > n.clientWidth + 1 };
    });
    const sparkles = [...svg.querySelectorAll('.fate-star path')].map((p) => p.getBoundingClientRect());
    for (const w of words) {
      if (w.l < rb.right && rb.left < w.r && w.t < rb.bottom && rb.top < w.b) problems.push(`「${w.text}」被分數環蓋到`);
      if (w.l < fb.left - 0.5 || w.r > fb.right + 0.5) problems.push(`「${w.text}」超出圖`);
      for (const s of sparkles) if (w.l < s.right && s.left < w.r && w.t < s.bottom && s.top < w.b) problems.push(`「${w.text}」壓到命星`);
    }
    const stars = sparkles.map((b) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 }));
    const ctm = svg.getScreenCTM();
    const cores = [...svg.querySelectorAll('path.fate-thread:not(.glow)')];
    if (cores.length !== 2) problems.push(`紅線 ${cores.length} 條`);
    const shownPx = [];
    for (const [i, p] of cores.entries()) {
      if (p.getAttribute('d') !== L.threads[i].d) problems.push(`第 ${i + 1} 條線沒照 ${score} 分的鬆緊畫：${p.getAttribute('d')}`);
      const len = p.getTotalLength();
      const at = (s) => new DOMPoint(p.getPointAtLength(len * s).x, p.getPointAtLength(len * s).y).matrixTransform(ctm);
      const a = at(0);
      const z = at(1);
      if (Math.hypot(a.x - stars[i].x, a.y - stars[i].y) > 1) problems.push(`第 ${i + 1} 條線不是從命星出發`);
      if (Math.hypot(z.x - rc.x, z.y - rc.y) > 1) problems.push(`第 ${i + 1} 條線沒有牽進分數環的中心`);
      let shown = 0;
      let prev = a;
      for (let s = 1; s <= 120; s += 1) {
        const q = at(s / 120);
        if (Math.hypot(q.x - rc.x, q.y - rc.y) > rr) {
          shown += Math.hypot(q.x - prev.x, q.y - prev.y);
          if (q.x < fb.left || q.x > fb.right || q.y < fb.top || q.y > fb.bottom) problems.push(`第 ${i + 1} 條線跑出圖`);
          for (const w of words) if (q.x > w.l && q.x < w.r && q.y > w.t && q.y < w.b) problems.push(`第 ${i + 1} 條線穿過「${w.text}」`);
        }
        prev = q;
      }
      shownPx.push(Math.round(shown));
      if (shown < 30) problems.push(`第 ${i + 1} 條線露在環外只有 ${shown.toFixed(1)}px`);
    }
    // 線在中點垂了幾 px：中點和兩端連線中點的高度差
    const t = L.threads[0];
    const sagPx = (t.at(0.5).y - (t.at(0).y + t.at(1).y) / 2) * k;
    return { problems: [...new Set(problems)], score, sagPx, shownPx, words: words.map((w) => w.text), lines: words.map((w) => w.lines), clipped: words.filter((w) => w.clip).map((w) => w.text) };
  });
}

test.describe('動畫開啟時', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('姓名的分數環轉到分數；今天的偏財指數數到分數、彩球與吉時條都出現，沒有錯誤', async ({ page }) => {
    // 「推算過程直接打開」：分數環在姓名的推算過程裡，收著等打開時動畫早就播完，看不到怎麼動
    await seed(page, [ME], { openProcess: true });
    await page.goto('/');
    await tab(page, 'destiny');
    await page.getByRole('combobox', { name: '選擇命理工具' }).selectOption('name');
    const ring = page.locator('#view-destiny .name-score .score-ring');
    const score = await ring.locator('b').textContent();
    expect(score).toMatch(/^\d+$/);
    // 環只能轉 transform（交給 GPU）：換頁排盤時主執行緒卡住也照樣順。以前補間 --p 畫 conic-gradient，
    // 每格都要主執行緒重畫，忙的時候環停住再跳到底（2026-12-08 實測）
    const animated = await ring.evaluate(async (el) => {
      for (let i = 0; i < 180; i += 1) {
        const anims = el.getAnimations({ subtree: true });
        if (anims.length) {
          const props = anims.flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k)));
          return [...new Set(props)].filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p)).sort();
        }
        await new Promise((r) => requestAnimationFrame(r));
      }
      return [];
    });
    expect(animated, '分數環的動畫').toEqual(['transform']);
    await expect(ring.locator('b')).toHaveText(score);
    expect(await ringMistakes(page, ring, Number(score)), `姓名 ${score} 分：環上畫錯的位置`).toEqual([]);
    // 只看一個分數不夠（例如 95 分時，只露出一半的框拿掉也看不出錯）：另外排幾個固定分數，
    // 涵蓋只用到右半圓、剛好一半、跨到左半圓、全滿
    const SAMPLES = [8, 33, 50, 72, 100];
    await page.evaluate(async (values) => {
      const { ringTo } = await import(new URL('js/ui/motion.js', document.baseURI).href);
      const box = document.createElement('div');
      box.id = 'ring-samples';
      box.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;padding:8px';
      for (const v of values) {
        const el = document.createElement('div');
        el.className = 'score-ring lv-high';
        el.dataset.value = String(v);
        el.append(Object.assign(document.createElement('b'), { textContent: String(v) }));
        box.append(ringTo(el, v));
      }
      document.querySelector('#view-destiny').prepend(box);
    }, SAMPLES);
    for (const v of SAMPLES) {
      expect(await ringMistakes(page, page.locator(`#ring-samples .score-ring[data-value="${v}"]`), v), `${v} 分：環上畫錯的位置`).toEqual([]);
    }
    // 彩球、吉時條、偏財指數在今天的「看推算過程」裡（ui/fold.js 的 lazyFold，這個設定下一打開就做好）
    await tab(page, 'today');
    await openFold(page, 'today');
    await expect(page.locator('#today-luck .balls .ball')).toHaveCount(6);
    await expect(page.locator('#today-hours .hours .hour')).toHaveCount(13);
    // 偏財指數從 0 數到分數，停在和占卜「樂透」同一天一樣的數字
    await oracle(page, '樂透');
    const luck = await page.locator('#lotto-days ol.days > li').first().locator('b').textContent();
    await tab(page, 'today');
    await expect(page.locator('#today-luck .score-hero b.gold')).toHaveText(luck);
  });

  test('塔羅儀式：洗牌、扇形、點牌與停留抽牌、翻牌；關掉＝不抽；動畫強度「輕量」不進儀式', async ({ page }) => {
    await seed(page);
    await page.goto('/');
    await oracle(page, '塔羅');
    const tv = page.locator('#oracle-tarot');
    await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
    const rt = page.getByRole('dialog', { name: /抽牌儀式/ });
    await expect(rt).toBeVisible();
    // 關掉＝不抽：沒有結果
    await rt.getByRole('button', { name: '關閉，不抽牌' }).click();
    await expect(page.locator('.rt')).toHaveCount(0);
    await expect(tv.locator('ol.tarot-list')).toHaveCount(0);
    // 點一張、手指停在一張上 0.6 秒（金邊畫滿）抽一張、剩下的「幫我隨機挑」
    await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
    await expect(page.locator('.rt-fan:not(.shuffling)')).toHaveCount(1, { timeout: 5000 });
    // 等 78 張牌攤開的過場跑完再點（CI 機器慢時，過場中途量到的位置會點空）
    await page.waitForFunction(() => [...document.querySelectorAll('.rt-card')].every((c) => c.getAnimations().every((a) => a.playState !== 'running')), null, { timeout: 5000 });
    const fanCards = page.locator('.rt-card:not(.taken)');
    let b = await fanCards.nth(20).boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + 10);
    await expect(page.locator('.rt-count')).toHaveText('已選 1／3');
    b = await fanCards.nth(50).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + 10);
    await page.mouse.down();
    await expect(page.locator('.rt-count')).toHaveText('已選 2／3', { timeout: 3000 });
    await page.mouse.up();
    await expect(page.locator('.rt-count')).toHaveText('已選 2／3'); // 放開不會多抽一張
    await page.getByRole('button', { name: '幫我隨機挑' }).click();
    await expect(page.locator('.rt-slot .tc')).toHaveCount(3);
    expect((await page.evaluate(textSizes, { root: '.rt' })).tiny, '抽牌儀式小於 12px 的字').toEqual([]);
    await page.getByRole('button', { name: '看完整解讀' }).click();
    await expect(page.locator('.rt')).toHaveCount(0);
    await expect(tv.locator('ol.tarot-list > li')).toHaveCount(3);
    // 輕量：不進儀式、直接出結果
    await tab(page, 'me');
    await page.locator('#view-me summary', { hasText: '顯示與動畫' }).click();
    await page.locator('#view-me .seg label', { hasText: '輕量' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
    await oracle(page, '塔羅');
    await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
    await expect(tv.locator('ol.tarot-list > li')).toHaveCount(3);
    await expect(page.locator('.rt')).toHaveCount(0);
  });

  test('擲銅錢龜殼：點下去的當下問搖動權限，搖手機停下來就灑出來、也能點龜殼代搖；朝上的那一面就是記下來的結果；擲滿六次直接看卦', async ({ page }) => {
    await seed(page);
    await fakeMotion(page, 'granted');
    const urls = [];
    page.context().on('request', (r) => urls.push(r.url()));
    await page.goto('/');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
    expect(await page.locator('link[href*="coin-shell.css"]').count(), '龜殼的樣式表用到才載入（第一次開 App 不用下載）').toBe(0);
    await jv.getByRole('button', { name: '手機幫我擲（第 1 次）' }).click();
    const cs = page.getByRole('dialog', { name: /擲銅錢/ });
    await expect(cs).toBeVisible();
    // 樣式表載好才打開：桌面有版面（不是一堆沒有樣式的元素）
    expect(await page.evaluate(() => ({
      link: !!document.querySelector('link[rel="stylesheet"][href*="coin-shell.css"]'),
      table: getComputedStyle(document.querySelector('.cs-table')).position,
    }))).toEqual({ link: true, table: 'relative' });
    expect(await page.evaluate(() => window.__motion.asks), '問搖動權限要在點下去的當下（載入龜殼的程式之前）').toEqual([true]);
    await expect(cs.locator('.cs-hint')).toHaveText('心裡想著問題，擲第 1 次（初爻）。拿穩手機搖一搖，停下來銅錢就灑出來；也可以點一下龜殼。');
    await expect(cs.getByRole('button', { name: /^龜殼/ })).toBeFocused();
    await expect(cs.locator('.cs-count')).toHaveText('已擲 0／6');
    // 背後的頁面暫時不能點、不能捲；有權限才聽感測器
    expect(await page.evaluate(() => ({
      inert: [...document.body.children].filter((el) => !el.matches('.cs')).every((el) => el.inert),
      overflow: document.body.style.overflow,
      live: window.__motion.live(),
    }))).toEqual({ inert: true, overflow: 'hidden', live: 1 });

    // 搖：殼跟著晃，停下來就灑出來；動畫只動 transform、opacity
    let watched = await watchToss(page, '第 1 次（初爻）');
    await shakePhone(page);
    let seen = await watched();
    expect(seen.hints).toEqual([
      '搖……停下來，銅錢就灑出來。',
      '灑出來了……',
      '看好了就擲第 2 次（二爻）：拿穩手機搖一搖，停下來銅錢就灑出來；也可以點一下龜殼。',
    ]);
    expect(seen.props).toEqual(['opacity', 'transform']);
    expect(seen.tips, '龜殼往前傾，銅錢從殼口倒出來').toBe(true);
    expect(seen.lift, '銅錢飛起來（俯瞰：越高看起來越大）').toBeGreaterThan(1.2);
    await expect(cs.locator('.cs-count')).toHaveText('已擲 1／6');
    // 俯瞰：殼口朝前（畫面上方），三枚都往前落在桌面上、殼口前方，彼此不疊在一起；
    // 銅錢和下面的標籤都在桌面裡、在殼的前緣以上（龜殼疊在銅錢上面，碰到會被蓋住）
    expect(await page.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const table = r(document.querySelector('.cs-table'));
      const mouth = r(document.querySelector('.cs-mouth'));
      const rim = r(document.querySelector('.cs-rim'));
      const coins = [...document.querySelectorAll('.cs-coin')].map(r);
      const tags = [...document.querySelectorAll('.cs-tag')].map(r);
      const inside = (b) => b.left >= table.left && b.right <= table.right && b.top >= table.top && b.bottom <= table.bottom;
      return {
        onTable: [...coins, ...tags].every(inside),
        beyondMouth: coins.every((c) => c.top + c.height / 2 < mouth.top),
        clearOfShell: [...coins, ...tags].every((b) => b.bottom <= rim.top),
        apart: coins.every((a, i) => coins.every((b, j) => i >= j || Math.hypot(a.x - b.x, a.y - b.y) >= a.width)),
      };
    })).toEqual({ onTable: true, beyondMouth: true, clearOfShell: true, apart: true });
    const pile = cs.locator('.cs-coins');
    await expect(pile).toHaveAttribute('aria-label', /^三枚銅錢：[字背]、[字背]、[字背]$/);
    const faces = (await pile.getAttribute('aria-label')).replace('三枚銅錢：', '').split('、');
    const backs = faces.filter((f) => f === '背').length;
    await expect(cs.locator('.cs-what')).toHaveText(new RegExp(`^${backs} 個背面 → `));
    await expect(cs.locator('.cs-tag')).toHaveText(faces);
    // 落定後朝上的那一面和標籤、結果一樣：背面朝上的銅錢翻了 180 度
    const up = await cs.locator('.cs-spin').evaluateAll((els) => els.map((el) => (new DOMMatrix(getComputedStyle(el).transform).m22 < 0 ? '背' : '字')));
    expect(up).toEqual(faces);
    // 解惑頁同一次跟著記下來；硬幣區不再播一次擲出來的動畫
    await expect(jv.locator('.coin-row select').first()).toHaveValue(String(backs));
    await expect(jv.locator('.coin-stage .coin.still')).toHaveCount(3);

    // 點按鈕或龜殼：手機幫你搖一下就灑出來
    watched = await watchToss(page, '第 2 次（二爻）');
    await cs.getByRole('button', { name: '擲第 2 次（二爻）' }).click();
    seen = await watched();
    expect(seen.hints).toEqual(['搖……', '灑出來了……', '看好了就擲第 3 次（三爻）：拿穩手機搖一搖，停下來銅錢就灑出來；也可以點一下龜殼。']);
    for (let i = 3; i <= 6; i += 1) {
      await cs.getByRole('button', { name: /^龜殼/ }).click();
      await expect(cs.locator('.cs-which')).toHaveText(`第 ${i} 次（${'初二三四五上'[i - 1]}爻）`);
    }
    await expect(cs.locator('.cs-count')).toHaveText('已擲 6／6');
    await expect(cs.locator('.cs-hint')).toHaveText('六次都擲好了，按「看卦」。');
    const cast = cs.getByRole('button', { name: '六次擲好了，看卦' });
    await expect(cast).toBeFocused();
    await cast.click();
    await expect(page.locator('.cs')).toHaveCount(0);
    await expect(jv.locator('.hexa').first()).toBeVisible();
    for (const [i, n] of [...'初二三四五上'].entries()) await expect(jv.getByRole('combobox', { name: `第 ${i + 1} 次（${n}爻）有幾個背面` })).not.toHaveValue('');
    // 關掉後：背後的頁面恢復可以點、可以捲，感測器不再聽
    expect(await page.evaluate(() => ({
      inert: [...document.body.children].some((el) => el.inert),
      overflow: document.body.style.overflow,
      live: window.__motion.live(),
    }))).toEqual({ inert: false, overflow: '', live: 0 });
    // 擲銅錢用手機自己的亂數，沒有連到任何外部網站
    expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
  });

  test('擲銅錢龜殼：沒給搖動權限就改點龜殼、320 寬不超出、Esc 關掉回到按鈕；動畫強度「輕量」不開龜殼也不問權限', async ({ page }) => {
    await seed(page);
    await fakeMotion(page, 'denied');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
    await jv.getByRole('button', { name: '手機幫我擲（第 1 次）' }).click();
    const cs = page.getByRole('dialog', { name: /擲銅錢/ });
    await expect(cs.locator('.cs-hint')).toHaveText('心裡想著問題，擲第 1 次（初爻）。沒有「動作與方向」權限：點一下龜殼，手機幫你搖。想用搖的，把 App 從多工畫面滑掉再打開，選「允許」。');
    expect(await page.evaluate(() => window.__motion.live()), '沒權限就不聽感測器').toBe(0);
    await cs.getByRole('button', { name: /^龜殼/ }).click();
    await expect(cs.locator('.cs-which')).toHaveText('第 1 次（初爻）');
    await expect(cs.getByRole('button', { name: '擲第 2 次（二爻）' })).toBeVisible();
    // 320 寬：標題、提示、龜殼、銅錢、結果、按鈕都在畫面內，不會左右捲
    expect(await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const box = document.querySelector('.cs');
      const out = box.scrollWidth > box.clientWidth ? [`龜殼畫面內容寬 ${box.scrollWidth}`] : [];
      for (const el of box.querySelectorAll('.cs-top, .cs-hint, .cs-shell, .cs-coin, .cs-result, .cs-actions button:not([hidden])')) {
        const r = el.getBoundingClientRect();
        if (r.left < 0 || r.right > vw) out.push(`${el.className}：${Math.round(r.left)}～${Math.round(r.right)}`);
      }
      return out;
    })).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.cs')).toHaveCount(0);
    await expect(jv.getByRole('button', { name: '手機幫我擲（第 2 次）' })).toBeFocused();
    expect(await page.evaluate(() => [...document.body.children].some((el) => el.inert))).toBe(false);

    // 輕量：直接在解惑頁擲，不開龜殼、不跳出搖動權限的詢問
    await tab(page, 'me');
    await page.locator('#view-me summary', { hasText: '顯示與動畫' }).click();
    await page.locator('#view-me .seg label', { hasText: '輕量' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
    await oracle(page, '解惑');
    const asked = await page.evaluate(() => window.__motion.asks.length);
    await jv.getByRole('button', { name: '手機幫我擲（第 2 次）' }).click();
    await expect(jv.locator('.coin-stage .coin:not(.still)')).toHaveCount(3);
    await expect(jv.locator('.coin-row select').nth(1)).not.toHaveValue('');
    await expect(page.locator('.cs')).toHaveCount(0);
    expect(await page.evaluate(() => window.__motion.asks.length)).toBe(asked);
  });

  test('樂透星落：點下去的當下問搖動權限；每個號碼一顆星；按住道符蓄力、放開引星，光一道道打中星、星化成流星落進托盤再由小到大排好、道符燒盡；再來一組改搖手機、跳過動畫；頁面上的號碼跟著換、不再掉一次、亮一圈', async ({ page }) => {
    await seed(page);
    await fakeMotion(page, 'granted');
    await recordAnimate(page);
    const urls = [];
    page.context().on('request', (r) => urls.push(r.url()));
    await page.goto('/');
    await oracle(page, '樂透');
    const lv = page.locator('#oracle-lotto');
    const randomBtn = lv.getByRole('button', { name: '隨機抽一組' });
    expect(await page.locator('link[href*="lotto-ritual.css"]').count(), '星落的樣式表用到才載入（第一次開 App 不用下載）').toBe(0);
    // 連點兩下也只打開一層
    await randomBtn.dblclick();
    const lr = page.getByRole('dialog', { name: /星落選號/ });
    await expect(lr).toBeVisible();
    await expect(page.locator('.lr')).toHaveCount(1);
    // 樣式表載好才打開：舞台有版面（不是一堆沒有樣式的元素）
    expect(await page.evaluate(() => ({
      link: !!document.querySelector('link[rel="stylesheet"][href*="lotto-ritual.css"]'),
      stage: getComputedStyle(document.querySelector('.lr-stage')).position,
    }))).toEqual({ link: true, stage: 'relative' });
    const asks = await page.evaluate(() => window.__motion.asks);
    expect(asks.length > 0 && asks.every(Boolean), '問搖動權限要在點下去的當下（載入星落的程式之前）').toBe(true);
    await expect(lr.locator('.lr-game')).toHaveText('大樂透');
    const hint = lr.locator('.lr-hint');
    const READY = '心裡想著想要的事，搖一搖手機；或按住道符蓄力，放開就引星落下。';
    const DONE = '星都落下來了。想再來一次，按「再來一組」。';
    await expect(hint).toHaveText(READY);
    const fu = lr.getByRole('button', { name: /^道符/ });
    await expect(fu).toBeFocused();
    const tray = lr.locator('.lr-tray');
    const balls = tray.locator('.lr-ball');
    const result = lr.locator('.lr-result');
    await expect(tray).toHaveAttribute('aria-label', '還沒有星落下');
    // 每個號碼一顆星（01～49），照閱讀順序排
    expect(await lr.locator('.lr-star .lr-num').allTextContents()).toEqual(Array.from({ length: 49 }, (_, i) => String(i + 1).padStart(2, '0')));
    // 背後的頁面暫時不能點、不能捲；有權限才聽感測器
    expect(await page.evaluate(() => ({
      inert: [...document.body.children].filter((el) => !el.matches('.lr')).every((el) => el.inert),
      overflow: document.body.style.overflow,
      live: window.__motion.live(),
    }))).toEqual({ inert: true, overflow: 'hidden', live: 1 });
    // iPhone 13 一個畫面放得下：標題、提示、每顆星、道符、托盤、按鈕都看得到，不用捲；星散開到畫面寬的七成以上；
    // 號碼字兩兩不疊、道符不蓋到星
    expect(await skyProblems(page, { fit: true })).toEqual([]);

    // 按住道符：符紙發抖、光暈亮起來；放開就引星
    let watched = await watchStars(page);
    const letGo = await holdTalisman(page);
    await expect(hint).toHaveText('蓄力中……放開就引星落下。');
    await expect(fu).toHaveClass(/charging/);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.lr-fu-paper')).animationName), '蓄力時符紙在發抖').toBe('lr-tremble');
    await letGo();
    let seen = await watched();
    expect(seen.hints).toEqual([READY, '蓄力中……放開就引星落下。', '星落中……', ...[1, 2, 3, 4, 5, 6].map((k) => `星落中：第 ${k}／6 顆`), DONE]);
    expect(seen.props.filter((p) => p !== 'opacity' && p !== 'transform'), '動畫只動 transform、opacity').toEqual([]);
    // 每一道光都從飛起來的道符頂端射出去、往上打，剛好打在一顆星的亮點上；被打中的星號碼字先收起來（號碼已經在流星上），亮點亮一下；
    // 流星從那顆星的位置出發（剛亮起來：小、透明），最後停在托盤那一格（translate(0px, 0px) scale(1)、不透明）
    expect([seen.beams.length, seen.flares.length, seen.meteors.length]).toEqual([6, 6, 6]);
    expect(new Set(seen.beams.map((b) => `${b.x},${b.y}`)).size, '光都從同一點射出去').toBe(1);
    seen.beams.forEach((b, i) => {
      const { rot, scale } = tf(b.hit);
      const end = { x: b.x + Math.cos((rot * Math.PI) / 180) * b.w * scale, y: b.y + Math.sin((rot * Math.PI) / 180) * b.w * scale };
      const f = seen.flares[i];
      const m = seen.meteors[i];
      expect(Math.hypot(end.x - f.x, end.y - f.y), `第 ${i + 1} 道光打在 ${f.n} 的亮點上`).toBeLessThan(1.5);
      expect(end.y, '光往上打').toBeLessThan(b.y);
      expect(f.numShown, `${f.n} 被打中時號碼字已經收起來（不會和流星上的號碼疊成兩個）`).toBe(false);
      expect(m.n, '流星就是被打中的那顆星').toBe(f.n);
      const first = tf(m.first.transform);
      expect(Math.hypot(m.x + first.x - f.x, m.y + first.y - f.y), `${m.n} 從星的位置出發`).toBeLessThan(1);
      expect(first.scale < 1 && Number(m.first.opacity) === 0, `${m.n} 剛亮起來是小的、透明的`).toBe(true);
      expect([tf(m.last.transform), Number(m.last.opacity)]).toEqual([{ x: 0, y: 0, rot: 0, scale: 1 }, 1]);
    });
    // 落完：托盤上由小到大排好、每顆都在自己那一格；天上少了的就是落下來的這幾顆；道符燒完了；結果、托盤的朗讀文字都對得上
    await settleStars(page);
    let nums = await balls.allTextContents();
    expect(nums).toHaveLength(6);
    expect(new Set(nums).size).toBe(6);
    expect([...nums].sort()).toEqual(nums);
    expect(seen.meteors.map((m) => m.n).sort(), '落下來的就是開出的這幾顆').toEqual(nums);
    expect(await lr.locator('.lr-star.taken .lr-num').allTextContents(), '天上少了的就是落下來的這幾顆').toEqual(nums);
    await expect(lr.locator('.lr-fu')).toBeHidden();
    await expect(result).toHaveText(`大樂透：${nums.join('、')}`);
    await expect(tray).toHaveAttribute('aria-label', `已落下：${nums.join('、')}`);
    const spots = await traySpots(page);
    expect(spots.balls).toEqual(spots.sockets);
    expect(await skyProblems(page, { fit: true })).toEqual([]);
    await expect(lr.getByRole('button', { name: '完成' })).toBeFocused();
    // 頁面上的號碼已經換成這一組（關掉也留著）
    const pageBalls = lv.locator('.balls');
    await expect(pageBalls).toHaveAttribute('aria-label', `大樂透：${nums.map(Number).join('、')}`);

    // 再來一組：托盤清空、落下的星回到天上、道符重新出現；這次搖手機，星落中按「跳過動畫」
    await lr.getByRole('button', { name: '再來一組' }).click();
    await expect(balls).toHaveCount(0);
    await expect(result).toHaveText('');
    await expect(tray).toHaveAttribute('aria-label', '還沒有星落下');
    await expect(hint).toHaveText(READY);
    await expect(lr.locator('.lr-star.taken, .lr-star.hit')).toHaveCount(0);
    await expect(fu).toBeFocused();
    watched = await watchStars(page);
    await shakePhone(page);
    await lr.getByRole('button', { name: '跳過動畫' }).click();
    seen = await watched();
    expect(seen.hints.slice(0, 2)).toEqual([READY, '搖……停下來就引星落下。']);
    expect(seen.hints.at(-1)).toBe(DONE);
    nums = await balls.allTextContents();
    expect(nums).toHaveLength(6);
    expect([...nums].sort()).toEqual(nums);
    expect(await lr.locator('.lr-star.taken .lr-num').allTextContents(), '跳過：還沒落下的星也直接收起來').toEqual(nums);
    expect(await balls.evaluateAll((els) => els.flatMap((el) => el.getAnimations()).length), '跳過：托盤上沒有還在落的球').toBe(0);
    expect(await page.evaluate(() => document.querySelector('.lr-fx').childElementCount), '跳過：光和拖尾都清掉').toBe(0);
    const skipped = await traySpots(page);
    expect(skipped.balls, '跳過：每顆球直接放進自己那一格').toEqual(skipped.sockets);
    await expect(result).toHaveText(`大樂透：${nums.join('、')}`);
    await expect(pageBalls).toHaveAttribute('aria-label', `大樂透：${nums.map(Number).join('、')}`);

    await lr.getByRole('button', { name: '完成' }).click();
    await expect(page.locator('.lr')).toHaveCount(0);
    await expect(randomBtn).toBeFocused();
    // 關掉後：背後的頁面恢復可以點、可以捲，感測器不再聽
    expect(await page.evaluate(() => ({
      inert: [...document.body.children].some((el) => el.inert),
      overflow: document.body.style.overflow,
      live: window.__motion.live(),
    }))).toEqual({ inert: false, overflow: '', live: 0 });
    // 頁面上的彩球：在星落裡已經看過落下來，回到頁面不再掉一次；整組亮一圈告訴你「號碼在這裡」，亮完就拿掉
    expect(await lv.locator('.balls .ball').evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName))).toEqual(Array(6).fill('none'));
    expect(await page.evaluate(() => window.__animate.filter((a) => a.cls === 'glow-ring').map((a) => [a.parent, a.timing.delay, a.timing.duration]))).toEqual([[expect.stringMatching(/\bballs\b/), 200, 900]]);
    await expect(lv.locator('.balls > .glow-ring')).toHaveCount(0);
    // 號碼用手機自己的亂數，沒有連到任何外部網站
    expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
  });

  test('樂透星落：威力彩第二區的星排在最下面一排、最後落、排在「＋」後面；沒給搖動權限用按的；鍵盤也能引星；320 寬一個畫面放得下、結果折成兩行也不被按鈕蓋到；星落中 Esc 關掉，頁面上已經是整組；動畫強度「輕量」不開星落', async ({ page }) => {
    await seed(page);
    await fakeMotion(page, 'denied');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await oracle(page, '樂透');
    const lv = page.locator('#oracle-lotto');
    await lv.getByRole('combobox', { name: '選擇彩券' }).selectOption('superlotto638');
    const randomBtn = lv.getByRole('button', { name: '隨機抽一組' });
    await randomBtn.click();
    const lr = page.getByRole('dialog', { name: /星落選號/ });
    await expect(lr.locator('.lr-game')).toHaveText('威力彩');
    const hint = lr.locator('.lr-hint');
    const READY = '沒有「動作與方向」權限：按住道符蓄力，放開就引星落下。想用搖的，把 App 從多工畫面滑掉再打開，選「允許」。';
    await expect(hint).toHaveText(READY);
    expect(await page.evaluate(() => window.__motion.live()), '沒權限就不聽感測器').toBe(0);
    // 第一區 01～38、第二區 01～08 各一顆星；第二區在最下面一排，「第二區」小字夾在兩區中間
    expect(await lr.locator('.lr-star:not(.alt) .lr-num').allTextContents()).toEqual(Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')));
    expect(await lr.locator('.lr-star.alt .lr-num').allTextContents()).toEqual(['01', '02', '03', '04', '05', '06', '07', '08']);
    expect(await page.evaluate(() => {
      const main = Math.max(...[...document.querySelectorAll('.lr-star:not(.alt)')].map((el) => el.getBoundingClientRect().bottom));
      const band = document.querySelector('.lr-band').getBoundingClientRect();
      const alt = Math.min(...[...document.querySelectorAll('.lr-star.alt')].map((el) => el.getBoundingClientRect().top));
      return main <= band.top + 0.5 && band.bottom <= alt + 0.5;
    }), '第二區的星在第一區下面、「第二區」小字夾在中間').toBe(true);
    // 320×640：一個畫面放得下（畫面矮就把道符縮小一點），都在畫面內、號碼字不疊在一起
    expect(await skyProblems(page, { fit: true })).toEqual([]);

    // 鍵盤：道符有焦點，按 Enter 自動蓄力一下就引星
    const fu = lr.getByRole('button', { name: /^道符/ });
    await expect(fu).toBeFocused();
    const watched = await watchStars(page);
    await page.keyboard.press('Enter');
    const seen = await watched();
    expect(seen.hints).toEqual([READY, '蓄力中……', '星落中……', ...[1, 2, 3, 4, 5, 6, 7].map((k) => `星落中：第 ${k}／7 顆`), '星都落下來了。想再來一次，按「再來一組」。']);
    expect(seen.meteors.map((m) => m.alt), '第二區（紫色）的星最後落').toEqual([false, false, false, false, false, false, true]);
    expect(seen.flares.map((f) => f.n), '被打中的星就是落下來的那幾顆').toEqual(seen.meteors.map((m) => m.n));
    await settleStars(page);
    const tray = lr.locator('.lr-tray');
    const balls = tray.locator('.lr-ball');
    await expect(balls).toHaveCount(7);
    await expect(balls.last()).toHaveClass(/alt/);
    const nums = await balls.allTextContents();
    const main = nums.slice(0, 6);
    const second = nums[6];
    expect([...main].sort()).toEqual(main);
    expect(Number(second) >= 1 && Number(second) <= 8).toBe(true);
    expect(await lr.locator('.lr-star.alt.taken .lr-num').allTextContents(), '第二區天上少的就是落下來的那一顆').toEqual([second]);
    await expect(lr.locator('.lr-result')).toHaveText(`威力彩：${main.join('、')}，第二區 ${second}`);
    await expect(tray).toHaveAttribute('aria-label', `已落下：${main.join('、')}，第二區 ${second}`);
    // 「＋」夾在第一區最後一顆和第二區中間
    expect(await page.evaluate(() => {
      const b = [...document.querySelectorAll('.lr-ball')].map((el) => el.getBoundingClientRect());
      const sep = document.querySelector('.lr-sep').getBoundingClientRect();
      return b[5].right <= sep.left + 1 && sep.right <= b[6].left + 1;
    })).toBe(true);
    // 落完：結果在 320 寬折成兩行，字不被「再來一組」「完成」蓋到，也一樣不用捲
    expect(await skyProblems(page, { fit: true })).toEqual([]);
    const firstSet = `威力彩：${main.map(Number).join('、')}，第二區 ${Number(second)}`;
    await expect(lv.locator('.balls')).toHaveAttribute('aria-label', firstSet);

    // 再來一組，按住道符馬上放開：照樣蓄滿 0.7 秒才引星（不會一碰就落）；落到一半按 Esc：星落關掉，頁面上已經是開出的整組，焦點回到按鈕
    await lr.getByRole('button', { name: '再來一組' }).click();
    await expect(balls).toHaveCount(0);
    // 按下去和開始引星的時間在頁面裡記：setTimeout 不會提早，量到的間隔不受機器快慢影響（機器慢只會更長）
    await page.evaluate(() => {
      const hintEl = document.querySelector('.lr-hint');
      const tap = {};
      window.__tap = tap;
      document.querySelector('.lr-fu').addEventListener('pointerdown', () => {
        tap.down = performance.now();
      }, { capture: true, once: true });
      const mo = new MutationObserver(() => {
        if (!hintEl.textContent.startsWith('星落中')) return;
        tap.draw = performance.now();
        mo.disconnect();
      });
      mo.observe(hintEl, { childList: true, characterData: true, subtree: true });
    });
    const letGo = await holdTalisman(page);
    await expect(hint).toHaveText('蓄力中……放開就引星落下。');
    await letGo();
    await expect(hint).toHaveText(/^星落中/);
    const tap = await page.evaluate(() => window.__tap);
    expect(tap.draw - tap.down, '按一下就放開：照樣蓄滿 0.7 秒才引星').toBeGreaterThanOrEqual(690);
    await expect(balls.first()).toBeAttached();
    await expect(hint).toHaveText(/^星落中：第 [1-6]／7 顆$/);
    await page.keyboard.press('Escape');
    await expect(page.locator('.lr')).toHaveCount(0);
    await expect(randomBtn).toBeFocused();
    expect(await page.evaluate(() => [...document.body.children].some((el) => el.inert))).toBe(false);
    await expect(lv.locator('.balls .ball')).toHaveCount(7);
    await expect(lv.locator('.balls')).toHaveAttribute('aria-label', /^威力彩：(\d+、){5}\d+，第二區 \d$/);
    await expect(lv.locator('.balls'), '引星一開始就換成新的這一組（不是落完才換）').not.toHaveAttribute('aria-label', firstSet);

    // 輕量：直接在頁面上抽，不開星落、不跳出搖動權限的詢問
    const asked = await page.evaluate(() => window.__motion.asks.length);
    await tab(page, 'me');
    await page.locator('#view-me summary', { hasText: '顯示與動畫' }).click();
    await page.locator('#view-me .seg label', { hasText: '輕量' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
    await oracle(page, '樂透');
    const before = await lv.locator('.balls').getAttribute('aria-label');
    await randomBtn.click();
    await expect(lv.locator('.balls')).not.toHaveAttribute('aria-label', before);
    await expect(lv.locator('.balls')).not.toHaveClass(/still/);
    await expect(page.locator('.lr')).toHaveCount(0);
    expect(await page.evaluate(() => window.__motion.asks.length)).toBe(asked);
  });

  test('解惑梅花（三個數字）：老師解卦的卦象一起卦就畫（本卦由初爻往上、箭頭出來才畫變卦、動爻翻完才亮一圈）；念一次結論；算式收在推算過程，打開才寫出怎麼除、數字依下卦、上卦、動爻飛進本卦；六爻表捲到才由初爻往上亮', async ({ page }) => {
    await seed(page);
    await recordAnimate(page);
    await recordSpoken(page);
    await page.goto('/');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    expect(await page.locator('link[href*="jiehuo.css"]').count(), '卦象的樣式表起卦才載入（第一次開 App 不用下載）').toBe(0);
    await jv.locator('.seg label', { hasText: '三個數字' }).click();
    // 16 除 8 整除取 8＝坤（上卦）、27 除 8 餘 3＝離（下卦）、12 除 6 整除取 6＝上爻動：地火明夷變山火賁
    for (const [i, n] of ['16', '27', '12'].entries()) await jv.getByRole('spinbutton', { name: `第 ${i + 1} 個數字` }).fill(n);
    await jv.getByRole('button', { name: '起卦' }).click();
    const card = jv.locator('#jh-story');
    await expect(card.locator('.card-head h2')).toContainText('地火明夷 → 山火賁');
    expect(await page.locator('link[rel="stylesheet"][href*="jiehuo.css"]').count()).toBe(1);
    // 順序寫在 css/jiehuo.css。老師解卦沒有算式要等：本卦一出來就由初爻往上畫、0.9 秒箭頭、1.1 秒變卦、1.65 秒上爻開始翻
    const delaysOf = (el) => {
      const d = (node, name) => Math.round(node.getAnimations().find((a) => a.animationName === name)?.effect.getTiming().delay ?? -1);
      const rows = (box) => [...el.querySelectorAll(`${box} .hexa > .yao`)].reverse(); // 畫面上上爻在最上面：倒過來變成初爻在前
      return {
        base: rows('.hexa-box:not(.bian)').map((y) => d(y, 'yao-in')),
        arrow: d(el.querySelector('.hexa-arrow'), 'arrow-in'),
        bian: rows('.hexa-box.bian').map((y) => d(y, 'yao-in')),
        flip: [d(el.querySelector('.yao-from'), 'yao-out'), d(el.querySelector('.yao-to'), 'yao-in-flip')],
      };
    };
    expect(await card.evaluate(delaysOf)).toEqual({ base: [0, 90, 180, 270, 360, 450], arrow: 900, bian: Array(6).fill(1100), flip: [1650, 2100] });
    // 亮一圈：等動爻翻完（2.1 秒開始翻、翻 0.45 秒）才亮，亮在老師解卦那張卡上；亮完就拿掉
    const rings = await page.evaluate(() => window.__animate.filter((a) => a.cls === 'glow-ring'));
    expect(rings.map((r) => [/\bcard\b/.test(r.parent), r.timing.duration])).toEqual([[true, 900]]);
    expect(Math.round(rings[0].timing.delay)).toBeGreaterThan(2400);
    expect(Math.round(rings[0].timing.delay)).toBeLessThanOrEqual(2550);
    await expect(card.locator('.glow-ring')).toHaveCount(0);
    // 讀螢幕軟體念一次：問的類型、本卦→變卦、吉凶（和老師解卦第一句「卦象○」同一個字）
    const topic = await jv.getByRole('combobox', { name: '困擾的類型' }).evaluate((s) => s.selectedOptions[0].textContent);
    const level = (await card.locator('.story-lead').textContent()).match(/^卦象(大吉|吉|小吉|小凶|凶)/)[1];
    await expect.poll(() => said(page), { message: '念一次結論' }).toEqual([`${topic}：地火明夷→山火賁，${level}。解讀在下面。`]);
    // 算式是推算過程：沒打開就不飛數字（收著時算式沒有排版位置，量不到要飛去哪）
    expect(await page.evaluate(() => window.__animate.filter((a) => a.cls === 'mh-token'))).toEqual([]);
    await openFold(page, 'jiehuo');
    const mh = jv.locator('#fold-jiehuo section.card').first();
    await expect(mh.locator('.card-head h2')).toHaveText('梅花：地火明夷 → 山火賁');
    // 推算過程裡的卦等數字飛到才畫（--h0 一秒）：本卦 1 秒開始由初爻往上畫、1.9 秒箭頭、2.1 秒變卦、2.65 秒上爻開始翻
    expect(await mh.evaluate(delaysOf)).toEqual({ base: [1000, 1090, 1180, 1270, 1360, 1450], arrow: 1900, bian: Array(6).fill(2100), flip: [2650, 3100] });
    // 算式：怎麼除、餘幾、對到哪個卦
    const calc = mh.getByRole('list', { name: '怎麼算出這一卦' });
    await expect(calc.locator('li > span:first-child')).toHaveText(['上卦', '下卦', '動爻']);
    await expect(calc.locator('li > span:nth-child(2)')).toHaveText(['16 除 8 整除取 8', '27 除 8 餘 3', '12 除 6 整除取 6']);
    // 數字照畫卦由下往上的順序飛：先下卦、再上卦、最後動爻；飛完就拿掉（圓圈裡不會留兩個數字）；只在第一次打開時飛
    const flights = await page.evaluate(() => window.__animate.filter((a) => a.cls === 'mh-token'));
    expect(flights.map((f) => [f.text, f.timing.delay, f.timing.duration])).toEqual([['3', 450, 650], ['8', 600, 650], ['6', 750, 650]]);
    await expect(mh.locator('.mh-token')).toHaveCount(0);
    await expect(calc.locator('.mh-r')).toHaveText(['8坤', '3離', '6上爻']);
    // 每個數字飛到的地方：下卦那三爻、上卦那三爻、上爻那一條的中心（全部畫完之後量）
    const want = await mh.evaluate((el) => {
      const chips = [...el.querySelectorAll('.mh-calc .mh-n')];
      const rows = [...el.querySelectorAll('.hexa-box:not(.bian) .hexa > .yao')];
      const mid = (els) => {
        const a = els[0].getBoundingClientRect();
        const b = els[els.length - 1].getBoundingClientRect();
        return [(a.left + a.right) / 2, (a.top + b.bottom) / 2];
      };
      const vec = (chip, els) => {
        const from = mid([chip]);
        return mid(els).map((v, k) => v - from[k]);
      };
      return [vec(chips[1], rows.slice(3)), vec(chips[0], rows.slice(0, 3)), vec(chips[2], [rows[0]])];
    });
    flights.forEach((f, i) => {
      const got = f.keyframes[2].transform.match(/translate\((-?\d+)px, (-?\d+)px\)/).slice(1).map(Number);
      expect(Math.abs(got[0] - want[i][0]) + Math.abs(got[1] - want[i][1]), `飛的數字 ${f.text} 落點偏了幾 px（要 ${want[i].map(Math.round)}，飛到 ${got}）`).toBeLessThanOrEqual(4);
    });
    await jv.locator('#fold-jiehuo > summary').click();
    await expect(jv.locator('#fold-jiehuo')).not.toHaveAttribute('open', '');
    await openFold(page, 'jiehuo');
    expect(await page.evaluate(() => window.__animate.filter((a) => a.cls === 'mh-token').length), '收起來再打開不重播').toBe(3);
    // 六爻表：捲到才開始，由初爻（最下面一行）往上一行行亮
    const wrap = jv.locator('.table-wrap').filter({ has: page.locator('table.liuyao') });
    expect(await wrap.locator('tbody tr').evaluateAll((rows) => rows.map((r) => r.style.getPropertyValue('--i')))).toEqual(['5', '4', '3', '2', '1', '0']);
    await expect(wrap).not.toBeInViewport();
    await expect(wrap).toHaveClass(/await-view/);
    await wrap.scrollIntoViewIfNeeded();
    await expect(wrap).not.toHaveClass(/await-view/);
  });

  test('解惑擲銅錢三個動爻：變卦由下往上一爻一爻翻（初爻先、五爻最後），全部翻完卦象卡才亮一圈；擲銅錢沒有算式，不飛數字', async ({ page }) => {
    await seed(page);
    await recordAnimate(page);
    await page.goto('/');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
    // 幾個背面 0、1、3、2、0、1（＝6、7、9、8、6、7）：初爻、三爻、五爻動
    for (const [i, n] of [0, 1, 3, 2, 0, 1].entries()) await jv.getByRole('combobox', { name: `第 ${i + 1} 次（${'初二三四五上'[i]}爻）有幾個背面` }).selectOption(String(n));
    await jv.getByRole('button', { name: '起卦' }).click();
    const card = jv.locator('#jh-story');
    await expect(card.locator('.hexa-box.bian .yao.flip')).toHaveCount(3);
    // 每個動爻：[開始收起舊爻, 開始畫出新爻]（毫秒）。一個翻完再翻下一個（隔 0.55 秒），初爻最先
    const flips = await card.evaluate((el) => {
      const d = (node, name) => Math.round(node.getAnimations().find((a) => a.animationName === name)?.effect.getTiming().delay ?? -1);
      return [...el.querySelectorAll('.hexa-box.bian .yao.flip')].reverse().map((y) => [d(y.querySelector('.yao-from'), 'yao-out'), d(y.querySelector('.yao-to'), 'yao-in-flip')]);
    });
    expect(flips).toEqual([[1650, 2100], [2200, 2650], [2750, 3200]]);
    const seen = await page.evaluate(() => window.__animate.map((a) => [a.cls, a.timing.delay]));
    expect(seen.filter(([c]) => c === 'mh-token'), '擲銅錢沒有算式，不飛數字').toEqual([]);
    const ring = seen.filter(([c]) => c === 'glow-ring');
    expect(ring).toHaveLength(1);
    expect(Math.round(ring[0][1]), '最後一個動爻（五爻）3.2 秒開始翻、翻 0.45 秒').toBeGreaterThan(3500);
    expect(Math.round(ring[0][1])).toBeLessThanOrEqual(3650);
  });

  test('動畫強度「輕量」：解惑不飛數字、卦象卡只淡淡亮一下（結果本身一直看得到）；換命盤工具只淡入；背景星空不閃', async ({ page }) => {
    await seed(page, [ME], { motion: 'lite' });
    await recordAnimate(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
    expect(await page.evaluate(() => getComputedStyle(document.body, '::after').animationName), '背景星空不閃').toBe('none');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    await jv.locator('.seg label', { hasText: '三個數字' }).click();
    for (const [i, n] of ['16', '27', '12'].entries()) await jv.getByRole('spinbutton', { name: `第 ${i + 1} 個數字` }).fill(n);
    await jv.getByRole('button', { name: '起卦' }).click();
    // 算式在推算過程裡（收著也已經排好）
    await expect(jv.locator('#jh-story .hexa-row')).toBeVisible();
    await expect(jv.locator('#fold-jiehuo .mh-calc li')).toHaveCount(3);
    const seen = await page.evaluate(() => window.__animate.map((a) => ({
      cls: a.cls,
      props: [...new Set(a.keyframes.flatMap((k) => Object.keys(k)))].filter((k) => !['offset', 'easing', 'composite'].includes(k)).sort(),
      duration: a.timing.duration,
    })));
    expect(seen.filter((a) => a.cls === 'mh-token'), '輕量不飛數字').toEqual([]);
    expect(seen.filter((a) => a.cls === 'glow-ring'), '只淡淡亮一下、不縮放').toEqual([{ cls: 'glow-ring', props: ['opacity'], duration: 450 }]);
    // 結果卡本身不動：以前輕量是把整張結果卡從透明淡入，等爻畫完的那一秒整張是空白的
    expect(seen.filter((a) => /\bcard\b/.test(a.cls))).toEqual([]);
    await tab(page, 'destiny');
    await page.locator('#tool-grid > summary').click();
    await page.locator('#view-destiny #tool-grid .tool-chip', { hasText: '紫微' }).click();
    await expect.poll(() => page.evaluate(() => window.__animate.filter((a) => a.cls === 'destiny-out').map((a) => [a.keyframes, a.timing.duration]))).toEqual([[[{ opacity: 0 }, { opacity: 1 }], 200]]);
  });

  test('背景星空閃三輪就停在中間亮度（V2 M1），四個分頁打開都沒有停不下來的動畫；App 進背景（切到別的 App、鎖螢幕）：動畫原地暫停，回來接著播', async ({ page }) => {
    await seed(page);
    await page.goto('/');
    await settled(page, 'today');
    const star = () => page.evaluate(() => {
      const a = document.getAnimations().find((x) => x.animationName === 'twinkle');
      return a ? { state: a.playState, rounds: a.effect.getComputedTiming().iterations, ms: a.effect.getComputedTiming().duration } : null;
    });
    // 只數畫得出來的：收起來的摺疊（推算過程）裡的元素不畫、不重算樣式（Chromium 的 content-visibility），
    // 進背景時樣式表的暫停套不到它們，getAnimations 照樣報 running；打開摺疊才會重算、跟著暫停
    const loops = () => page.evaluate(() => [...new Set(document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().endTime === Infinity && a.effect.target && a.effect.target.checkVisibility()).map((a) => `${a.animationName} ${a.playState}`))]);
    const background = (hidden) => page.evaluate((v) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => v });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    expect(await star(), '剛打開：星空在閃，一輪 6 秒、閃三輪').toEqual({ state: 'running', rounds: 3, ms: 6000 });
    await background(true);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-hidden'))).toBe(true);
    expect((await star()).state, '進背景：暫停').toBe('paused');
    await background(false);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-hidden'))).toBe(false);
    expect((await star()).state, '回來：接著播').toBe('running');
    // 快轉到第三輪播完：停在中間亮度、之後不再有動畫（以前一直閃，每一頁都有一個停不下來的動畫）
    const rest = await page.evaluate(() => {
      document.getAnimations().find((x) => x.animationName === 'twinkle').finish();
      return Number(getComputedStyle(document.body, '::after').opacity);
    });
    expect(rest).toBeCloseTo(0.65, 2);
    expect(await star()).toBeNull();
    const still = { today: await loops() };
    for (const label of ['這個月', '今年']) {
      await span(page, label);
      await settled(page, 'today');
      still[label] = await loops();
    }
    for (const view of ['destiny', 'oracle', 'me']) {
      await tab(page, view);
      await settled(page, view);
      still[view] = await loops();
    }
    expect(still, '停不下來的動畫').toEqual({ today: [], 這個月: [], 今年: [], destiny: [], oracle: [], me: [] });
    // 打開推算過程：只有吉時表「現在時辰」的脈動點一直在動，進背景也跟著停、回來接著動
    await tab(page, 'today');
    await span(page, '今天');
    await openFold(page, 'today');
    expect(await loops()).toEqual(['pulse running']);
    await background(true);
    expect(await loops(), '進背景：暫停').toEqual(['pulse paused']);
    await background(false);
    expect(await loops(), '回來：接著動').toEqual(['pulse running']);
  });

  test('動畫一直掉格的手機（V2 M3）：打開 App 問一次要不要改成輕量，按了才改；問過就不再問', async ({ page }) => {
    await seed(page);
    // 每格隔 90 毫秒：這支手機跑不動動畫（App 量的是 requestAnimationFrame 給的時間）。排在 seed 後面：
    // seed 平常都當作問過了，第一次打開要拿掉；重新載入時照手機裡存的
    await page.addInitScript(() => {
      window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 90);
      window.cancelAnimationFrame = (id) => clearTimeout(id);
      if (!sessionStorage.getItem('opened')) localStorage.removeItem('star.v1.motionAsked');
      sessionStorage.setItem('opened', '1');
    });
    await page.goto('/');
    const toast = page.locator('#toast');
    await expect(toast).toContainText('動畫在這支手機上有點卡，要改成輕量嗎？');
    expect(await page.evaluate(() => document.documentElement.dataset.motion), '只問，不自己改').toBeUndefined();
    // 等人按，不會像一般提示 3.5 秒就消失；兩顆按鈕都按得到
    await page.waitForTimeout(4000);
    for (const name of ['改成輕量', '維持原樣']) {
      const box = await toast.getByRole('button', { name }).boundingBox();
      expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(44);
    }
    await toast.getByRole('button', { name: '改成輕量' }).click();
    await expect(toast).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
    // 改回完整、再打開一次：還是一樣卡，但問過就不再問
    await page.evaluate(() => localStorage.setItem('star.v1.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('star.v1.settings')), motion: 'full' })));
    await page.reload();
    await settled(page, 'today');
    await page.waitForTimeout(3500);
    expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBeUndefined();
    await expect(toast).toBeHidden();
  });

  test('紫微點一宮：這一宮的框先亮，兩個三合宮和對宮跟著亮一下就收掉；剛打開示範命宮時不亮', async ({ page }) => {
    await seed(page);
    await recordAnimate(page);
    await page.goto('/');
    await tab(page, 'destiny');
    const dv = page.locator('#view-destiny');
    await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('ziwei');
    await openFold(page, 'ziwei');
    await settled(page, 'destiny');
    const lit = () => page.evaluate(() => window.__animate.filter((a) => a.cls === 'glow-ring').map((a) => a.timing.delay));
    expect(await lit(), '剛打開不亮').toEqual([]);
    const cell = dv.locator('.ziwei-grid .palace', { hasText: '財帛' });
    await cell.click();
    expect(await lit(), '本宮先亮，另外三宮慢一點').toEqual([0, 200, 200, 200]);
    // 亮的就是命盤上被照會的那三宮
    expect(await dv.locator('.ziwei-grid .palace.sf-self, .ziwei-grid .palace.sf-on').count()).toBe(4);
    await expect(dv.locator('.glow-ring'), '亮完就拿掉，不留東西蓋在命盤上').toHaveCount(0);
  });

  test('回到看過的分頁：卡片直接停在最後一格，不再一張張重新浮上來（第一次打開照常浮上來）', async ({ page }) => {
    await seed(page);
    await page.goto('/');
    await settled(page, 'today');
    // 運勢外面四塊：時間列、切換鈕、主卡那一塊（老師說、昨天過得怎麼樣、推算過程）、挑日子，依序浮上來
    expect(await page.locator('#view-today .rv').count(), '運勢第一次打開：一塊塊浮上來').toBe(4);
    await tab(page, 'destiny');
    await settled(page, 'destiny');
    expect(await page.locator('#view-destiny .rv').count(), '命盤第一次打開：卡片一張張浮上來').toBeGreaterThan(1);
    // 切分頁的當下（同一個工作裡）數還在浮上來的卡：不受機器快慢影響
    const rising = (view) => page.evaluate((v) => {
      document.querySelector(`.tabbar [data-view="${v}"]`).click();
      return document.querySelector(`#view-${v}`).getAnimations({ subtree: true }).filter((a) => a.animationName === 'rise' && a.playState === 'running').length;
    }, view);
    expect(await rising('today'), '回到「運勢」').toBe(0);
    await settled(page, 'today');
    expect(await rising('destiny'), '回到「命盤」').toBe(0);
  });

  test('塔羅儀式：牌挑好、正在翻牌時按 ✕＝收下這幾張（不是不抽），下面的解讀不再從牌背翻一次；連按兩下只開一個儀式；樣式表用到才載入；念出抽到哪幾張', async ({ page }) => {
    await seed(page);
    await recordAnimate(page);
    await recordSpoken(page);
    await page.goto('/');
    await oracle(page, '塔羅');
    const tv = page.locator('#oracle-tarot');
    expect(await page.locator('link[href*="tarot-ritual.css"]').count(), '儀式的樣式表用到才載入（第一次開 App 不用下載）').toBe(0);
    await tv.getByRole('button', { name: '洗牌並抽牌' }).dblclick();
    const rt = page.getByRole('dialog', { name: /抽牌儀式/ });
    await expect(rt).toBeVisible();
    await expect(page.locator('.rt'), '連按兩下：只開一個儀式').toHaveCount(1);
    expect(await page.locator('link[rel="stylesheet"][href*="tarot-ritual.css"]').count()).toBe(1);
    await expect(page.locator('.rt-fan:not(.shuffling)')).toHaveCount(1, { timeout: 5000 });
    await rt.getByRole('button', { name: '幫我隨機挑' }).click();
    await expect(page.locator('.rt-slot .tc')).toHaveCount(3);
    // 翻牌中：✕ 的說明換成「關閉，看解讀」，按了收下這三張
    await rt.getByRole('button', { name: '關閉，看解讀' }).click();
    await expect(page.locator('.rt')).toHaveCount(0);
    const items = tv.locator('ol.tarot-list > li');
    await expect(items).toHaveCount(3);
    // 儀式裡已經一張張翻開看過：下面的牌直接是翻開的（老師的話上面那一排、打開逐張解讀都不再翻）
    const flips = () => tv.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.animationName === 'tc-flip' && a.playState === 'running').length);
    await expect(tv.locator('#tarot-result .tc-row .tc')).toHaveCount(3);
    expect(await flips()).toBe(0);
    await openFold(page, 'tarot');
    await expect(items.first()).toBeVisible();
    expect(await flips(), '打開逐張解讀，牌又從牌背翻一次').toBe(0);
    // 念一次抽到哪幾張（和下面列出來的是同三張）；整張結果卡亮一圈
    await expect.poll(() => said(page).then((list) => list.length), { message: '只念一次抽到哪幾張' }).toBe(1);
    const [line] = await said(page);
    expect(line).toMatch(/^抽好了：[^、]+（[正逆]位）、[^、]+（[正逆]位）、[^、]+（[正逆]位）。老師說：.+。$/);
    expect(line.endsWith(`老師說：${await tv.locator('#tarot-result .master-verdict').textContent()}`), `念的結論和畫面上的一樣：${line}`).toBe(true);
    const names = line.replace(/^抽好了：|。老師說：.+$/g, '').split('、').map((x) => x.replace(/（[正逆]位）$/, ''));
    for (const [i, name] of names.entries()) await expect(items.nth(i)).toContainText(name);
    expect(await page.evaluate(() => window.__animate.filter((a) => a.cls === 'glow-ring').length)).toBe(1);
  });

  test('配對（精準）：兩張星盤的連線圖（最多 10 條，線的兩頭接在有相位的星上，顏色數目和圖說對得上）、捲到才畫；分數環轉完才亮一圈；念出分數', async ({ page }) => {
    await seed(page, [ME, MOM]);
    await recordAnimate(page);
    await recordSpoken(page);
    await page.goto('/');
    await oracle(page, '配對');
    const mv = page.locator('#oracle-match');
    await mv.locator('.seg label', { hasText: '精準' }).click();
    await mv.getByRole('button', { name: '開始配對' }).click();
    await openFold(page, 'match');
    const map = mv.locator('.match-result svg.syn-map');
    await expect(map).toHaveAttribute('role', 'img');
    const m = (await map.getAttribute('aria-label')).match(/^兩張星盤的連線圖：(\d+) 條主要相位，互相加分 (\d+) 條、容易摩擦 (\d+) 條、有好有壞 (\d+) 條。逐條說明在下面的相位清單。$/);
    expect(m, '圖說寫出幾條線、各是哪一種').not.toBeNull();
    const [n, good, hard, mixed] = m.slice(1).map(Number);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(10);
    expect(good + hard + mixed).toBe(n);
    await expect(map.locator('line.fam-edge')).toHaveCount(n);
    await expect(map.locator('line.fam-edge.good')).toHaveCount(good);
    await expect(map.locator('line.fam-edge.care')).toHaveCount(hard);
    await expect(map.locator('line.fam-edge.mid')).toHaveCount(mixed);
    // 線的兩頭都接在「有相位」的星（放大的點）上：左邊是第一位、右邊是第二位
    const ends = await map.evaluate((svg) => {
      const big = [...svg.querySelectorAll('circle.fam-dot')].filter((c) => c.getAttribute('r') === '6').map((c) => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))]);
      const on = (x, y) => big.some(([cx, cy]) => Math.abs(cx - x) <= 7 && cy === y);
      return [...svg.querySelectorAll('line.fam-edge')].map((l) => on(Number(l.getAttribute('x1')), Number(l.getAttribute('y1'))) && on(Number(l.getAttribute('x2')), Number(l.getAttribute('y2'))));
    });
    expect(ends).toEqual(Array(n).fill(true));
    await expect(mv.locator('.match-result .fam-legend span')).toHaveText(['互相加分', '有好有壞', '容易摩擦']);
    // 圖在畫面下方：捲到才開始畫線
    await map.scrollIntoViewIfNeeded();
    await expect(map).not.toHaveClass(/await-view/);
    // 分數那一塊：分數環轉完（1.3 秒）才亮一圈；念出兩個人的分數
    const rings = await page.evaluate(() => window.__animate.filter((a) => a.cls === 'glow-ring').map((a) => [a.parent, a.timing.delay]));
    expect(rings).toEqual([['score-hero', 1300]]);
    const score = await mv.locator('.match-result .score-ring b').first().textContent();
    const label = await mv.locator('.match-result .score-ring small').first().textContent();
    await expect.poll(() => said(page), { message: '念一次兩個人的分數' }).toEqual([`我和媽媽：${score} 分，${label}。`]);
    // 念完就清掉（短的一句留 7 秒）：不然 VoiceOver 滑到頁尾、換到別的分頁還會念到這一句
    await expect.poll(() => page.locator('#sr-announce').textContent(), { message: '播報區念完要清空', timeout: 12000 }).toBe('');
  });

  test('配對：紅線牽星——兩顆命星先亮、紅線再從星畫進中間的同心結（分數環）；分數越高線拉得越緊；名字、星座不被環或線蓋到', async ({ page }) => {
    await seed(page);
    await page.goto('/');
    await oracle(page, '配對');
    const mv = await quickMatch(page, [['測試甲', 0], ['測試乙', 4]]); // 牡羊 × 獅子：100 分
    const fig = mv.locator('.match-result .fate');
    await expect(fig.locator('.score-ring b')).toHaveText('100');
    // 捲到、畫面閒下來才開始播（和分數環同一格起跑）
    await expect(fig).not.toHaveClass(/await-view/);
    const anims = await fig.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.animationName).map((a) => ({
      name: a.animationName,
      cls: a.effect.target.getAttribute('class') || '',
      delay: a.effect.getComputedTiming().delay,
      end: a.effect.getComputedTiming().endTime,
      props: [...new Set(a.effect.getKeyframes().flatMap((f) => Object.keys(f)).filter((x) => !['offset', 'computedOffset', 'easing', 'composite'].includes(x)))],
    })));
    const of = (cls) => anims.filter((a) => a.cls.split(' ').includes(cls));
    // 兩顆命星依序彈出來；四層線（兩條線、各一層光暈）同時從星往結畫，比第一顆星晚一點開始
    expect(of('fate-star').map((a) => [a.name, a.delay])).toEqual([['fam-pop', 0], ['fam-pop', 110]]);
    expect(of('fate-thread').map((a) => [a.name, a.delay])).toEqual(Array(4).fill(['fam-draw', 250]));
    expect(anims.every((a) => Number.isFinite(a.end)), '都會播完（沒有無限循環，省電也不擋測試等動畫結束）').toBe(true);
    expect([...new Set(anims.flatMap((a) => a.props))].sort(), '只動 transform、opacity 和描線').toEqual(['opacity', 'strokeDashoffset', 'transform']);
    await expect.poll(() => fig.evaluate((el) => el.getAnimations({ subtree: true }).every((a) => a.playState === 'finished')), { message: '動畫播完' }).toBe(true);
    const tight = await fateFacts(fig);
    expect(tight.problems).toEqual([]);
    expect(tight.words).toEqual(['測試甲', '牡羊座', '測試乙', '獅子座']);
    expect(tight.clipped).toEqual([]);
    expect(tight.lines, '名字短：名字、星座各一行').toEqual([1, 1, 1, 1]);
    // 圖、名字是裝飾（名字在標題、星座在表格都有），讀螢幕軟體只念分數環
    await expect(fig.locator('svg.fate-sky')).toHaveAttribute('aria-hidden', 'true');
    await expect(fig.locator('.fate-name')).toHaveCount(2);
    for (const n of await fig.locator('.fate-name').all()) await expect(n).toHaveAttribute('aria-hidden', 'true');
    expect(await fig.locator('.score-ring').evaluate((r) => r.closest('[aria-hidden="true"]'))).toBeNull();
    // 換成 13 分（牡羊 × 處女）：線垂得比較深，環照樣在結上
    await quickMatch(page, [['測試甲', 0], ['測試乙', 5]]);
    await expect(fig.locator('.score-ring b')).toHaveText('13');
    await expect.poll(() => fig.evaluate((el) => !el.classList.contains('await-view') && el.getAnimations({ subtree: true }).every((a) => a.playState === 'finished')), { message: '動畫播完' }).toBe(true);
    const slack = await fateFacts(fig);
    expect(slack.problems).toEqual([]);
    expect(slack.sagPx, `13 分垂 ${slack.sagPx.toFixed(1)}px，要比 100 分（${tight.sagPx.toFixed(1)}px）深得多`).toBeGreaterThan(tight.sagPx + 15);
  });

  test('運勢：第一次打開一塊塊浮上來；換到這個月、點別的一格，只有主卡那一塊淡淡換過去，時間列和挑日子不會又從頭浮上來', async ({ page }) => {
    await seed(page);
    await recordAnimate(page);
    await page.goto('/');
    const tv = page.locator('#view-today');
    await expect(tv.locator('#today-hero .story-lead')).toBeVisible();
    expect(await tv.locator(':scope > .rv').count(), '第一次打開：一塊塊浮上來').toBe(4);
    await settled(page, 'today');
    const swaps = () => page.evaluate(() => window.__animate.filter((a) => /\bspan-body\b/.test(a.cls)).map((a) => [a.keyframes, a.timing.duration]));
    const rising = () => tv.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.animationName === 'rise' && a.playState === 'running').length);
    const fade = [[{ opacity: 0.35 }, { opacity: 1 }], 180];
    const from = (await swaps()).length;
    await span(page, '這個月');
    await expect(tv.locator('#today-hero h2')).toHaveText('這個月的運勢');
    expect(await rising(), '換到這個月：沒有東西重新浮上來').toBe(0);
    expect((await swaps()).slice(from)).toEqual([fade]);
    await cells(page).nth(2).click();
    await expect(tv.locator('#today-hero h2')).toHaveText('2 月的運勢');
    expect(await rising(), '點別的一格：沒有東西重新浮上來').toBe(0);
    expect((await swaps()).slice(from)).toEqual([fade, fade]);
  });

  test('命盤工具格：點哪一顆，新工具的內容就從那顆按鈕的位置長出來（等比例放大加淡入）', async ({ page }) => {
    await seed(page);
    await recordAnimate(page);
    await page.goto('/');
    await tab(page, 'destiny');
    await page.locator('#tool-grid > summary').click();
    const chip = page.locator('#view-destiny #tool-grid .tool-chip', { hasText: '紫微' });
    await chip.scrollIntoViewIfNeeded();
    const at = await chip.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 + scrollX, y: r.top + r.height / 2 + scrollY };
    });
    await chip.click();
    await expect.poll(() => page.evaluate(() => window.__animate.filter((a) => a.cls === 'destiny-out').length)).toBe(1);
    const grow = await page.evaluate(() => window.__animate.find((a) => a.cls === 'destiny-out'));
    expect(grow.keyframes.map((k) => [k.transform, k.opacity])).toEqual([['scale(0.88)', 0], ['none', 1]]);
    expect(grow.timing.duration).toBe(320);
    // 放大的中心＝剛剛點的那顆按鈕（換成新內容自己的座標）
    const [ox, oy] = grow.keyframes[0].transformOrigin.match(/-?\d+/g).map(Number);
    expect(Math.abs(ox - (at.x - grow.box.x)), '橫的位置').toBeLessThanOrEqual(2);
    expect(Math.abs(oy - (at.y - grow.box.y)), '直的位置').toBeLessThanOrEqual(2);
    expect(grow.keyframes[1].transformOrigin).toBe(grow.keyframes[0].transformOrigin);
  });
});

test.describe('動畫開啟時、沒有離線快取', () => {
  // 擋掉 service worker：快取裡有樣式表的話，模擬不了「沒網路又還沒存進手機」
  test.use({ reducedMotion: 'no-preference', serviceWorkers: 'block' });

  test('擲銅錢龜殼：樣式表下載不到（沒網路、還沒存進手機）就不打開沒有樣式的龜殼，直接幫你擲並說明原因', async ({ page }) => {
    await seed(page);
    await fakeMotion(page, 'granted');
    await page.route('**/coin-shell.css', (r) => r.abort('internetdisconnected'));
    await page.goto('/');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
    await jv.getByRole('button', { name: '手機幫我擲（第 1 次）' }).click();
    await expect(page.locator('#toast')).toContainText('龜殼畫面需要網路下載一次，先直接幫你擲。');
    await expect(jv.locator('.coin-stage .coin')).toHaveCount(3);
    await expect(jv.locator('.coin-row select').first()).not.toHaveValue('');
    await expect(page.locator('.cs')).toHaveCount(0);
    expect(await page.evaluate(() => [...document.body.children].some((el) => el.inert)), '背後的頁面沒有被鎖住').toBe(false);
    await expect(jv.getByRole('button', { name: '手機幫我擲（第 2 次）' })).toBeEnabled();
    // 故意讓樣式表下載失敗：瀏覽器主控台會記一筆「Failed to load resource」，只放過這一個檔案，其他錯誤照樣算
    errors = errors.filter((e) => !/Failed to load resource.*coin-shell\.css/.test(e));
  });

  test('樂透星落：樣式表下載不到就不打開沒有樣式的星落畫面，直接在頁面上抽並說明原因；網路回來再按就打得開', async ({ page }) => {
    await seed(page);
    let offline = true;
    await page.route('**/lotto-ritual.css', (r) => (offline ? r.abort('internetdisconnected') : r.continue()));
    await page.goto('/');
    await oracle(page, '樂透');
    const lv = page.locator('#oracle-lotto');
    const before = await lv.locator('.balls').getAttribute('aria-label');
    const randomBtn = lv.getByRole('button', { name: '隨機抽一組' });
    await randomBtn.click();
    await expect(page.locator('#toast')).toContainText('星落畫面需要網路下載一次，先直接幫你抽。');
    await expect(lv.locator('.balls')).not.toHaveAttribute('aria-label', before);
    // 副標換成「隨機號碼」；怎麼抽出來的收在「號碼怎麼選的」
    await expect(lv.locator('#lotto-pick .sub')).toHaveText('我的隨機號碼');
    await openFold(page, 'lotto');
    await expect(lv.getByText('這組是用手機加密亂數另外抽的，一樣照你的命盤加重。')).toBeVisible();
    await expect(page.locator('.lr')).toHaveCount(0);
    expect(await page.evaluate(() => [...document.body.children].some((el) => el.inert)), '背後的頁面沒有被鎖住').toBe(false);
    // 網路回來：再按一次就重新下載、打開星落（下載失敗的不記住）
    offline = false;
    await randomBtn.click();
    await expect(page.getByRole('dialog', { name: /星落選號/ })).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.lr-stage')).position)).toBe('relative');
    // 故意讓樣式表下載失敗：瀏覽器主控台會記一筆「Failed to load resource」，只放過這一個檔案，其他錯誤照樣算
    errors = errors.filter((e) => !/Failed to load resource.*lotto-ritual\.css/.test(e));
  });

  test('第一次打開的分頁：程式還在下載時先畫出骨架（讀螢幕軟體念「載入中…」），下載好換成內容', async ({ page }) => {
    await seed(page);
    let release;
    const gate = new Promise((r) => { release = r; });
    // 網路慢：命盤分頁的程式先卡住，看骨架；放行後換成內容
    await page.route('**/js/views/destiny.js', async (r) => {
      await gate;
      await r.continue();
    });
    await page.goto('/');
    await tab(page, 'destiny');
    const dv = page.locator('#view-destiny');
    await expect(dv).toHaveAttribute('aria-busy', 'true');
    await expect(dv.locator('.skeleton').first()).toBeVisible();
    await expect(dv.locator('p.visually-hidden')).toHaveText('載入中…');
    release();
    await expect(dv.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
    await expect(dv.locator('section.master .master-verdict').first()).toBeVisible();
    await expect(dv.locator('.skeleton')).toHaveCount(0);
    expect(await dv.evaluate((el) => el.hasAttribute('aria-busy'))).toBe(false);
  });

  test('運勢第一次切到「今年」：程式還在下載時先畫骨架，切換鈕、挑日子照樣在；這時改按「今天」，晚到的「今年」不會蓋回來', async ({ page }) => {
    await seed(page);
    let release;
    const gate = new Promise((r) => { release = r; });
    await page.route('**/js/views/span-panel.js', async (r) => {
      await gate;
      await r.continue();
    });
    await page.goto('/');
    const tv = page.locator('#view-today');
    await expect(tv.locator('#today-hero .story-lead')).toBeVisible();
    await span(page, '今年');
    await expect(tv.locator('.span-body .skeleton').first()).toBeVisible();
    await expect(tv.locator('#today-hero')).toHaveCount(0);
    await expect(tv.locator('#fold-pick > summary')).toBeVisible();
    await span(page, '今天');
    await expect(tv.locator('#today-hero h2')).toHaveText(/，小明$/);
    release();
    await page.waitForResponse((r) => r.url().endsWith('/js/views/span-panel.js')).catch(() => null);
    await settled(page, 'today');
    await expect(tv.locator('#today-hero h2')).toHaveText(/，小明$/);
    await expect(cells(page).first()).toHaveAttribute('aria-label', /^今天，/);
    await expect(tv.locator('.skeleton')).toHaveCount(0);
    // 再切一次就有了
    await span(page, '今年');
    await expect(tv.locator('#today-hero h2')).toHaveText('今年的運勢');
    await expect(cells(page).first()).toHaveAttribute('aria-label', /^今年，36 歲，/);
  });
});

test('名單：新增農曆生日的家人（不搶走「我」）、從名單配對、塔羅，都記到本機紀錄', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  await me.getByRole('button', { name: '＋ 新增家人朋友' }).click();
  const form = me.locator('.card').first();
  await form.locator('.birth-form input[type="text"]').first().fill('媽媽');
  await form.locator('.seg label', { hasText: '女' }).click();
  await form.locator('.seg label', { hasText: '農曆生日' }).click();
  await form.locator('input[inputmode="numeric"]').fill('89');
  await form.locator('.birth-form select').nth(0).selectOption('2');
  await form.locator('.birth-form select').nth(1).selectOption('16');
  await form.locator('summary', { hasText: '進階' }).click();
  await form.getByRole('textbox', { name: '本名（姓名學用）' }).fill('陳美玲');
  await form.getByRole('button', { name: '計算並儲存' }).click();
  await expect(me.locator('ul.people li')).toHaveCount(2);
  await expect(me.getByText('民國 89 年 農曆二月十六')).toBeVisible();
  await expect(me.getByText(/本名 陳美玲/)).toBeVisible();
  await expect(me.locator('.person-switch select')).toHaveValue(ME.id);

  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('.match-result h2').first()).toHaveText('我 × 媽媽'); // 第二個標題是「老師怎麼看」
  // 精準配對看兩張星盤的度數相位：四項分類、主要相位附度數差（收在看推算過程裡）
  await openFold(page, 'match');
  await expect(mv.locator('#match-score .bar')).toHaveCount(4);
  await expect(mv.getByRole('heading', { name: '兩張星盤的主要相位' })).toBeVisible();
  await expect(mv.locator('#match-aspects ul.reasons li').first()).toContainText('°');
  // 配對圖卡勾匿名：兩個人換成 A、B（不是兩個「某人」，相位才看得出是誰的行星）
  await mv.locator('.match-result').getByRole('button', { name: '存成圖卡' }).click();
  const sheet = page.locator('.sheet');
  await expect(sheet.locator('img.sheet-img')).toHaveAttribute('alt', '我 × 媽媽');
  await sheet.getByRole('checkbox', { name: '匿名：不顯示名字、出生時間和提問' }).check();
  await expect(sheet.locator('img.sheet-img')).toHaveAttribute('alt', 'A × B');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await oracle(page, '塔羅');
  const tv = page.locator('#oracle-tarot');
  await tv.locator('.seg label', { hasText: '工作' }).click();
  // 還沒抽牌：結果的位置不是空白，說明抽了之後會出現什麼（換主題也會回到這個樣子）
  await expect(tv.locator('#tarot-empty')).toContainText('還沒抽牌');
  // 插圖滑到附近才載入、才畫（大部分頁面用不到）：在畫面外時只有外框
  await expect(tv.locator('#tarot-empty .illo-tarot')).toBeAttached();
  await tv.locator('#tarot-empty').scrollIntoViewIfNeeded();
  await expect(tv.locator('#tarot-empty .illo-tarot svg')).toBeAttached();
  await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
  await expect(tv.locator('ol.tarot-list > li')).toHaveCount(3);
  await expect(tv.locator('#tarot-empty')).toHaveCount(0);
  // 先是抽到的牌和老師的答案，逐張解讀收在下面
  await expect(tv.locator('#tarot-result .card-head .sub')).toHaveText('三張牌陣・工作');
  await expect(tv.locator('#tarot-result .master-verdict')).toHaveText(/^工作.+。$/);
  await expect(tv.locator('#tarot-result .sum-claim')).toHaveCount(3);
  await expect(tv.locator('#fold-tarot')).not.toHaveAttribute('open', '');
  // 每張牌有牌面圖、依主題的解讀；三張以上有整副牌的總結
  await expect(tv.locator('ol.tarot-list .tc')).toHaveCount(3);
  await expect(tv.locator('.tarot-topic').first()).toHaveText(/^工作：/);
  await expect(tv.locator('.tarot-summary')).toHaveText(/^從.+到.+，可能走向/);

  await tab(page, 'me');
  await expect(page.locator('#view-me summary', { hasText: '查詢紀錄（2）' })).toBeVisible();
});

test('配對不把家人當情侶（12/15）：精準配對第二格先放配偶、不放排在前面的媽媽；選了媽媽，分數照給，但不出情侶的老師解盤，改指去家人關係', async ({ page }) => {
  const MOM_P = { ...MOM, id: 'p-00000000000000aa', self: false, relation: 'parent' };
  await seed(page, [ME, MOM_P, WIFE]);
  await page.goto('/');
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  const second = mv.getByRole('combobox', { name: '第 2 位' });
  await expect(second).toHaveValue(WIFE.id);
  await second.selectOption(MOM_P.id);
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('.match-result h2').first()).toHaveText('我 × 媽媽');
  await expect(mv.locator('.match-result .score-ring b')).toHaveText(/^\d{1,3}$/);
  const note = mv.locator('#match-not-couple');
  await expect(note).toHaveText(/^媽媽是你的母親：配對的老師解盤講的是情侶（要不要交往、走向婚姻），不套在家人身上。/);
  // 情侶的那套（老師怎麼看、你們現在的關係、約會告白的日子）都不出現
  await expect(mv.locator('section.master')).toHaveCount(0);
  await expect(mv.locator('#match-path')).toHaveCount(0);
  await expect(mv.getByText('還在認識')).toHaveCount(0);
  await note.getByRole('button', { name: '看家人關係' }).click();
  const dv = page.locator('#view-destiny');
  await expect(dv.getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('family');
  await expect(page.locator('#family-master .master-verdict')).toBeVisible();
  // 換回老婆：情侶的老師解盤回來
  await oracle(page, '配對');
  await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(WIFE.id);
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('section.master').getByRole('heading', { name: '老師怎麼看' })).toBeVisible();
  await expect(mv.locator('#match-not-couple')).toHaveCount(0);
});

test('配對不算孩子（2027/1/2）：頁首選著小芽，兩格從自己和配偶開始、最上面講原因；選了未滿 18 歲的人不給分、不列相位、不記查詢紀錄，帶去家人關係；自己也未滿 18 歲就空著', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  // 以前頁首選著孩子打開配對，第一格就是他、第二格是名單上的大人，按下去給分數、寫「吸引力自然」這類情侶的話
  await seed(page, [SPROUT, ME, WIFE]);
  await page.goto('/');
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  const kid = mv.locator('#match-kid');
  await expect(kid).toContainText('頁首選的是小芽，未滿 18 歲：配對講的是大人的感情，下面先從你自己開始。想看小芽和家人怎麼相處，到「家人關係」。');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  const [first, second] = [mv.getByRole('combobox', { name: '第 1 位' }), mv.getByRole('combobox', { name: '第 2 位' })];
  await expect(first).toHaveValue(ME.id);
  await expect(second).toHaveValue(WIFE.id);
  const start = mv.getByRole('button', { name: '開始配對' });
  const history = () => page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.history') || '[]').map((x) => x.title));
  const minor = mv.locator('#match-minor');
  const noScore = async (title, text) => {
    await start.click();
    await expect(minor.locator('h2')).toHaveText(title);
    await expect(minor).toContainText(text);
    await expect(mv.locator('.match-result section.card')).toHaveCount(1);
    await expect(mv.locator('.match-result .score-ring, .match-result section.master, .match-result table')).toHaveCount(0);
  };
  // 我 × 小芽：不算；多一個人、裡面有孩子也整組不算
  await second.selectOption(SPROUT.id);
  await noScore('我 × 小芽', '小芽未滿 18 歲：配對講的是大人的感情（吸引力、要不要交往、走向婚姻），不套在孩子身上。');
  await mv.getByRole('button', { name: '＋ 加一個人' }).click();
  await mv.getByRole('combobox', { name: '第 3 位' }).selectOption(WIFE.id);
  await noScore('3 人合盤', '小芽未滿 18 歲');
  expect(await history(), '沒有算的不記進查詢紀錄').toEqual([]);
  // 大人和大人照算、照記
  await second.selectOption(WIFE.id);
  await mv.locator('.person-head', { hasText: '第 3 位' }).getByRole('button', { name: '移除' }).click();
  await start.click();
  await expect(mv.locator('.match-result .score-ring b')).toHaveText(/^\d{1,3}$/);
  await expect(minor).toHaveCount(0);
  await expect.poll(history).toEqual(['我 × 老婆']);
  // 帶去家人關係；頁首換回大人，提示就不見
  await kid.getByRole('button', { name: '看家人關係' }).click();
  await expect(page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('family');
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(ME.id);
  await oracle(page, '配對');
  await expect(mv.getByRole('button', { name: '開始配對' })).toBeVisible();
  await expect(kid).toHaveCount(0);

  // 拿手機的人自己也未滿 18 歲：不幫他挑對象，兩格都空著讓人自己填
  await page.evaluate((p) => {
    localStorage.setItem('star.v1.people', JSON.stringify(p));
    localStorage.setItem('star.v1.settings', JSON.stringify({ sect: 1, solarTime: 'standard', activeId: p[0].id }));
  }, [{ ...SPROUT, self: true, relation: '' }, WIFE]);
  await page.reload();
  await oracle(page, '配對');
  await expect(kid).toContainText('下面先空著');
  await expect(first).toHaveValue('manual');
  await expect(second).toHaveValue('manual');
});

/** 名單上的一個虛構的人（生日不是未成年就好） */
const kinOf = (n, name, relation, gender, bloodType, year, month, day, time) => ({ ...MOM, id: `p-00000000000000${n}`, name, fullName: '', gender, bloodType, self: false, relation, raw: { ...MOM.raw, era: 'ad', year, month, day, time } });

test('配對：家人、朋友、同事換講法（2027/1/2）——連推算過程都沒有情侶的話，牽的是金線、圖卡寫「星盤合盤」；媽媽和大哥是一家人；沒填關係的照講情侶，告訴去哪裡填，填好再配一次就換', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  // 以前配媽媽、朋友也寫「吸引力很強」「情緒和慾望綁在一起」；媽媽 × 大哥（兩個都不是「我」）更是整套情侶的老師解盤
  await watchShare(page);
  const mom = kinOf('c1', '媽媽', 'parent', '女', 'O', 1962, 11, 20, '09:00');
  const bro = kinOf('c2', '大哥', 'sibling', '男', 'B', 1986, 5, 9, '11:00');
  const pal = kinOf('c3', '阿傑', 'friend', '男', 'B', 1988, 3, 3, '10:00');
  const mate = kinOf('c4', '小林', 'colleague', '女', 'B', 1994, 10, 2, '20:00');
  const crush = kinOf('c5', '阿芳', '', '女', 'B', 1991, 6, 18, '08:00');
  await seed(page, [{ ...ME, bloodType: 'B' }, mom, bro, pal, mate, crush, WIFE]);
  await page.goto('/');
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  const result = mv.locator('.match-result');
  const pair = async (a, b) => {
    await mv.locator('.seg label', { hasText: '精準' }).click();
    await mv.getByRole('combobox', { name: '第 1 位' }).selectOption(a.id);
    await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(b.id);
    await mv.getByRole('button', { name: '開始配對' }).click();
    await expect(result.locator('h2').first()).toHaveText(`${a.name} × ${b.name}`);
    await expect(mv.locator('#match-aspects ul.reasons li').first()).toHaveText(/°/);
  };
  /** 結果的每一個字（收起來的推算過程也算）；說明「為什麼不照情侶講」的那張卡本來就要提到情侶 */
  const words = () => result.evaluate((el) => { const c = el.cloneNode(true); c.querySelector('#match-not-couple')?.remove(); return c.textContent; });
  const threads = () => mv.locator('.fate-thread:not(.glow)').evaluateAll((e) => [...new Set(e.map((p) => getComputedStyle(p).stroke))]);
  const cardSays = async (title) => {
    await page.evaluate(() => { window.__drawn.length = 0; });
    await result.getByRole('button', { name: '存成圖卡' }).click();
    // 上一張圖還留在關掉的視窗裡：等這一組的圖出現，不然視窗還沒開就先按了關閉
    await expect(page.locator('.sheet').getByRole('img', { name: title, exact: true })).toBeVisible();
    const t = await page.evaluate(() => window.__drawn.join('|'));
    await page.keyboard.press('Escape');
    await expect(page.locator('.sheet')).toBeHidden();
    return t;
  };
  const [GOLD, RED] = ['rgb(233, 196, 106)', 'rgb(242, 61, 85)'];
  for (const [a, b, said] of [[ME, mom, '媽媽是你的母親：'], [ME, pal, '阿傑是你的朋友：'], [ME, mate, '小林是你的同事、主管：'], [mom, bro, '媽媽和大哥是一家人：'], [WIFE, mom, '媽媽是你的母親：']]) {
    await pair(a, b);
    await expect(mv.locator('#match-not-couple')).toContainText(said);
    await expect(mv.locator('section.master, #match-path')).toHaveCount(0);
    await expect(mv.locator('#match-score')).toContainText('喜好與步調（金星、火星）');
    expect(await words(), `${a.name} × ${b.name}`).not.toMatch(LOVE);
    expect(await threads()).toEqual([GOLD]);
  }
  expect(await cardSays('老婆 × 媽媽')).toContain('|星盤合盤|');
  await pair(ME, pal);
  await expect(mv.locator('#match-score')).toContainText('B 型 × B 型：玩得來、話題多，但兩個都隨性，約好的事和誰負責什麼要先講清楚。');

  // 配偶照舊：情侶的話、月老紅線、星座配對，也不問「不是情侶？」
  await pair(ME, WIFE);
  await expect(mv.locator('section.master').getByRole('heading', { name: '老師怎麼看' })).toBeVisible();
  await expect(mv.locator('#match-score')).toContainText('吸引力（金星、火星）');
  expect(await words()).toMatch(LOVE);
  expect(await threads()).toEqual([RED]);
  await expect(mv.locator('#match-path')).not.toContainText('不是情侶？');
  expect(await cardSays('我 × 老婆')).toContain('|星座配對|');

  // 沒填關係：照講情侶，告訴去哪裡填；真的去填、再配一次就換
  await pair(ME, crush);
  await expect(mv.locator('#match-path')).toContainText('不是情侶？到「我的」幫阿芳填上「和我的關係」，再配一次就換成家人、朋友的講法。');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  await me.locator('ul.people li', { hasText: '阿芳' }).getByRole('button', { name: '編輯' }).click();
  await me.getByRole('combobox', { name: '和我的關係' }).selectOption('friend');
  await me.getByRole('button', { name: '計算並儲存' }).click();
  await expect(page.locator('#toast')).toBeVisible();
  await oracle(page, '配對');
  await pair(ME, crush);
  await expect(mv.locator('#match-not-couple')).toContainText('阿芳是你的朋友：');
  expect(await words()).not.toMatch(LOVE);

  // 快速模式只選星座，看不出關係：指去「精準」
  await mv.locator('.seg label', { hasText: '快速' }).click();
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('#match-path')).toContainText('不是情侶？用「精準」從名單選人，填了「和我的關係」就換成家人、朋友的講法。');
});

test('配對的講法連到別頁也一致（2027/1/2）：血型工具的朋友不講家事和錢、大哥照講；瑪雅合盤看媽媽，去配對的那一行不寫合婚，看老婆照舊', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+08:00'));
  const mom = kinOf('c1', '媽媽', 'parent', '女', 'O', 1962, 11, 20, '09:00');
  const bro = kinOf('c2', '大哥', 'sibling', '男', 'B', 1986, 5, 9, '11:00');
  const pal = kinOf('c3', '阿傑', 'friend', '男', 'B', 1988, 3, 3, '10:00');
  await seed(page, [{ ...ME, bloodType: 'B' }, mom, bro, pal, WIFE]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('blood');
  await openFold(page, 'blood');
  const blood = dv.locator('#blood-tool');
  await expect(blood).toContainText('約好的事和誰負責什麼要先講清楚。');
  await expect(blood).toContainText('家事和錢要先分工清楚。');
  await tool.selectOption('maya');
  const sel = page.locator('#maya-pair').getByRole('combobox', { name: '和誰合盤（銀河印記）' });
  const master = dv.locator('section.master').filter({ has: page.getByRole('heading', { name: '老師怎麼看（合盤）' }) });
  await sel.selectOption(mom.id);
  await expect(master).toContainText('兩張星盤合不合：哪裡合得來、哪裡要磨合');
  await expect(master).not.toContainText('合婚');
  await sel.selectOption(WIFE.id);
  await expect(master).toContainText('星盤＋八字合婚：感情相處的細節、兩人都順的日子');
});

test('配對：老師怎麼看——星盤＋八字合婚一起看，依關係（還在認識／交往中／已婚）換建議，有化解、兩人都順的日子、紅燈專線、搭配工具', async ({ page }) => {
  const WIFE = {
    id: 'p-fedcba9876543210', name: '小美', gender: '女', birthOrder: 0, self: false, relation: 'spouse', createdAt: '2026-11-24T00:00:00.000Z',
    raw: { calendar: 'solar', era: 'roc', year: 80, month: 12, day: 1, leap: false, knowTime: true, time: '22:10', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null },
  };
  await seed(page, [ME, WIFE]);
  await page.goto('/');
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  await mv.getByRole('button', { name: '開始配對' }).click();
  const card = mv.locator('section.master');
  await expect(card.getByRole('heading', { name: '老師怎麼看' })).toBeVisible();
  await expect(card.locator('.sub')).toHaveText('兩個人天生合不合：星盤＋八字');
  // 斷語前面是等級徽章，接著直接斷（不用「老師看…：」開場，2026-12-12 老師口吻）
  await expect(card.locator('.master-verdict')).toContainText(/^(\S+ )?我和小美(是少見的好組合|合得來|是要用心經營的組合|先天拉扯多|星盤上)/);
  await expect(card.locator('.master-verdict')).not.toContainText('老師看');
  await expect(card.locator('ol.points > li').filter({ hasText: '八字合婚：' })).toHaveCount(1);
  // 兩個人都順的日子收在「看完整解讀」裡（#231 三行結論）
  await card.locator('details.master-full > summary').click();
  await expect(card.getByRole('heading', { name: '兩個人都順的日子（約會、告白、重要的談話）' })).toBeVisible();
  // 關係狀態：換了就換建議（記在這支手機）；選關係和它換掉的建議、紅燈拆成自己一張卡（#231）
  const rel = mv.locator('#match-path');
  const status = rel.getByRole('radiogroup', { name: '你們現在的關係' });
  await status.locator('label', { hasText: '已婚／同居' }).click();
  await expect(rel.getByRole('heading', { name: '已經結婚：老師不談分，談怎麼過得更好' })).toBeVisible();
  await expect(rel.getByText(/412-8185/)).toBeVisible();
  await status.locator('label', { hasText: '還在認識' }).click();
  await expect(rel.getByRole('heading', { name: '還在認識：要不要繼續？' })).toBeVisible();
  await expect(rel.getByText(/及早放手/)).toBeVisible();
  // 紅燈：收在摺疊裡，打開有 113、1925
  await rel.locator('summary', { hasText: '不管命盤怎麼說，先保護自己' }).click();
  await expect(rel.getByText(/113 保護專線/)).toBeVisible();
  await expect(rel.getByText(/1925 安心專線/)).toBeVisible();
  // 重新整理後記得上次選的關係
  await page.reload();
  await oracle(page, '配對');
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(rel.getByRole('heading', { name: '還在認識：要不要繼續？' })).toBeVisible();
  // 搭配工具：開運佈置 → 命盤分頁的開運佈置
  await mv.locator('section.master').getByRole('button', { name: '開運佈置' }).click();
  await expect(page.locator('#view-destiny')).toBeVisible();
  await expect(page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('fengshui');
});

test('配對（減少動態效果）：紅線牽星直接畫好、不播動畫；320 寬名字長就換行、整個看得到，不壓到星和環、不左右捲動', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page);
  await page.goto('/');
  await oracle(page, '配對');
  // 名字很長：換成好幾行、整個顯示（不截短），名字列長高、把圖往下推，不擠到中間的環、不壓到星
  const mv = await quickMatch(page, [['Christopher Columbus', 2], ['王大明的好朋友小美', 9]]);
  const fig = mv.locator('.match-result .fate');
  await expect(fig.locator('.score-ring b')).toHaveText(/^\d+$/);
  // 「不播」＝每段動畫都縮成 1 毫秒以內（減少動態效果的 CSS 把時間改成 0.01ms）。不看 playState：
  // WebKit 剛建立的動畫要等下一格才開始，那一瞬間還算 running（2026-12-10 實測）
  expect(await fig.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.effect.getComputedTiming().endTime > 1).map((a) => a.animationName || 'WAAPI')), '沒有要播一段時間的動畫').toEqual([]);
  await expect.poll(() => fig.locator('path.fate-thread').evaluateAll((ps) => ps.map((p) => getComputedStyle(p).strokeDashoffset)), { message: '線直接是畫好的', timeout: 2000 }).toEqual(Array(4).fill('0px'));
  const f = await fateFacts(fig);
  expect(f.problems).toEqual([]);
  expect(f.words).toEqual(['Christopher Columbus', '雙子座', '王大明的好朋友小美', '摩羯座']);
  expect(f.clipped, '名字再長也整個看得到，不截短').toEqual([]);
  expect(f.lines.map((n) => n > 1), '放不下的名字換行；星座一行').toEqual([true, false, true, false]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('對照表：名字很長也整個看得到——表頭的名字換行、整張表放得進來，不用在框裡左右滑才看到第二個人（配對精準／快速、瑪雅合盤，320 寬）', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  // 名字上限 20 個字：沒有空格的英文、20 個中文字
  const A = { ...ME, name: 'Wolfeschlegelsteinha' };
  const B = { ...MOM, name: '王陳林黃張李吳劉蔡楊許鄭謝洪郭邱曾廖賴徐' };
  await seed(page, [A, B]);
  await page.goto('/');
  const check = async (wrap, where) => {
    const t = await wrap.evaluate(compareFacts);
    expect(t.overflow, `${where}：表格不用左右滑`).toBe(0);
    expect(t.hidden, `${where}：每一格都在框裡看得到`).toEqual([]);
    expect([t.lines[A.name] > 1, t.lines[B.name] > 1], `${where}：放不下的名字換行`).toEqual([true, true]);
    return t;
  };
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  const table = () => mv.locator('#match-signs .table-wrap');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('.match-result h2').first()).toHaveText(`${A.name} × ${B.name}`);
  await openFold(page, 'match');
  const precise = await check(table(), '精準配對');
  // 只有名字換行：星座照舊一行
  expect(Object.entries(precise.lines).filter(([k, n]) => n > 1 && k !== A.name && k !== B.name), '精準配對：星座一行').toEqual([]);
  await quickMatch(page, [[A.name, 2], [B.name, 9]]);
  await openFold(page, 'match');
  await expect(mv.locator('.match-result table.compare tbody th')).toHaveText(['太陽']);
  await check(table(), '快速配對');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('maya');
  await openFold(page, 'maya');
  await dv.locator('details.maya-code > summary').click();
  await dv.getByRole('combobox', { name: '和誰合盤', exact: true }).selectOption(B.id);
  await expect(dv.locator('details.maya-code table.compare tbody tr')).toHaveCount(5);
  await check(dv.locator('details.maya-code .table-wrap'), '瑪雅合盤');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('配對多人：星宿圖——每個人一顆星、兩兩連線，線的顏色和下面清單的分數同一套、越合越粗、最合的先畫；名字在圖裡不互相疊、不被線穿過；320 寬不左右捲動', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page);
  await page.goto('/');
  await oracle(page, '配對');
  // 牡羊、金牛、天秤、巨蟹：六對裡很合、還不錯、要磨合、挑戰多四種都有（93、73、53、33、33、13 分）
  const mv = await quickMatch(page, [['測試甲', 0], ['測試乙', 1], ['測試丙', 6], ['測試丁', 3]]);
  const sky = mv.locator('.match-result svg.group-sky');
  await expect(sky).toHaveAttribute('role', 'img');
  await expect(sky).toHaveAttribute('aria-label', '4 人的星宿圖：最合的是測試乙和測試丁（93 分），最需要磨合的是測試乙和測試丙（13 分）。線越粗越合，各組分數在下面的清單。');
  // 結論一句話放在分數旁邊：誰和誰最合、誰和誰要磨合（以前這裡寫的是平均怎麼算）
  await expect(mv.locator('.match-result .score-hero .summary')).toHaveText('最合的是測試乙和測試丁，最需要磨合的是測試乙和測試丙。');
  await expect(sky.locator('.sky-star')).toHaveCount(4);
  await expect(sky.locator('line.fam-edge')).toHaveCount(6);
  const facts = await mv.locator('.match-result').evaluate((root) => {
    const svg = root.querySelector('svg.group-sky');
    const hero = root.querySelector('.score-hero');
    const list = root.querySelector('ol.pairs');
    const between = Boolean(hero.compareDocumentPosition(svg) & Node.DOCUMENT_POSITION_FOLLOWING) && Boolean(svg.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
    const stars = [...svg.querySelectorAll('.sky-star')].map((g) => {
      const b = g.querySelector('path').getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, name: g.querySelector('text').textContent };
    });
    const nearest = (p) => stars.reduce((m, s) => (Math.hypot(s.x - p.x, s.y - p.y) < Math.hypot(m.x - p.x, m.y - p.y) ? s : m)).name;
    const ctm = svg.getScreenCTM();
    const pt = (l, a) => new DOMPoint(Number(l.getAttribute(`x${a}`)), Number(l.getAttribute(`y${a}`))).matrixTransform(ctm);
    const lines = [...svg.querySelectorAll('line.fam-edge')].map((l) => {
      const a = pt(l, 1);
      const b = pt(l, 2);
      const cs = getComputedStyle(l);
      return { pair: [nearest(a), nearest(b)].sort().join('×'), stroke: cs.stroke, width: parseFloat(cs.strokeWidth), order: Number(l.style.getPropertyValue('--i')), a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
    });
    const rows = [...root.querySelectorAll('ol.pairs li')].map((li) => ({ pair: li.querySelector('span').textContent.split(' × ').sort().join('×'), color: getComputedStyle(li).color, score: parseInt(li.querySelector('b').textContent, 10) }));
    const sb = svg.getBoundingClientRect();
    const labels = [...svg.querySelectorAll('text')].map((t) => { const b = t.getBoundingClientRect(); return { text: t.textContent, l: b.left, r: b.right, t: b.top, b: b.bottom }; });
    const running = root.getAnimations({ subtree: true }).filter((a) => a.effect.getComputedTiming().endTime > 1).length;
    return { between, stars: stars.map((s) => s.name), lines, rows, labels, box: { l: sb.left, r: sb.right, t: sb.top, b: sb.bottom }, running, scroll: document.documentElement.scrollWidth };
  });
  expect(facts.between, '星宿圖在分數下面、清單上面').toBe(true);
  expect(facts.stars).toEqual(['測試甲', '測試乙', '測試丙', '測試丁']);
  expect(facts.running, '減少動態效果：沒有要播一段時間的動畫（都縮成 1 毫秒以內）').toBe(0);
  expect(facts.scroll).toBeLessThanOrEqual(320);
  // 每一對剛好一條線，顏色和清單那一列的分數顏色一樣
  expect(facts.rows.map((r) => r.score)).toEqual([93, 73, 53, 33, 33, 13]);
  for (const row of facts.rows) {
    const mine = facts.lines.filter((l) => l.pair === row.pair);
    expect(mine.length, `${row.pair} 的線`).toBe(1);
    expect(mine[0].stroke, `${row.pair}（${row.score} 分）的線色`).toBe(row.color);
  }
  expect(new Set(facts.rows.map((r) => r.color)).size, '四種分數顏色都有').toBe(4);
  // 越合越粗；最合的那條先畫（--i 0），越不合越晚
  const byScore = facts.rows.map((r) => ({ ...r, line: facts.lines.find((l) => l.pair === r.pair) }));
  for (let i = 1; i < byScore.length; i += 1) {
    const [hi, lo] = [byScore[i - 1], byScore[i]];
    if (hi.score > lo.score) {
      expect(hi.line.width, `${hi.pair}（${hi.score}）要比 ${lo.pair}（${lo.score}）粗`).toBeGreaterThan(lo.line.width);
      expect(hi.line.order, `${hi.pair} 要比 ${lo.pair} 先畫`).toBeLessThan(lo.line.order);
    }
  }
  expect(byScore[0].line.order).toBe(0);
  // 名字：在圖裡、彼此不疊、沒有線穿過
  const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  for (const [i, lb] of facts.labels.entries()) {
    expect(lb.l >= facts.box.l - 0.5 && lb.r <= facts.box.r + 0.5 && lb.t >= facts.box.t - 0.5 && lb.b <= facts.box.b + 0.5, `「${lb.text}」超出圖`).toBe(true);
    for (const other of facts.labels.slice(i + 1)) expect(overlap(lb, other), `「${lb.text}」和「${other.text}」疊在一起`).toBe(false);
    for (const ln of facts.lines) {
      const hit = Array.from({ length: 41 }, (_, s) => ({ x: ln.a.x + ((ln.b.x - ln.a.x) * s) / 40, y: ln.a.y + ((ln.b.y - ln.a.y) * s) / 40 })).some((q) => q.x > lb.l && q.x < lb.r && q.y > lb.t && q.y < lb.b);
      expect(hit, `${ln.pair} 的線穿過「${lb.text}」`).toBe(false);
    }
  }
});

test('工作與未來：照問題排——老師總評（建議路線）→ 你的狀況（要填再打開）→ 適合什麼工作（深入說明）→ 測驗 → 收起來的選項比一比（綜合分數、月薪）、綜合推薦、工作運 30 年；存檔帶回老師總評、編輯資料不會洗掉', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  const form = page.locator('#job-plan');
  await expect(form.getByRole('heading', { name: '你的狀況' })).toBeVisible();
  await expect(form.locator('.job-summary')).toHaveText('還沒填：先選現在的工作，老師才能幫你比。');
  // 表單先收著，按「填寫」才打開（V2 U7：老師總評排最上面）
  await expect(form.locator('#job-form')).not.toHaveAttribute('open', '');
  await form.locator('#job-form > summary', { hasText: '填寫你的狀況' }).click();
  // 目前的工作：打字搜尋（常見工作＋官方職業分類全部 380 種）
  await form.getByRole('button', { name: /^目前的工作/ }).click();
  await form.getByRole('searchbox', { name: '搜尋目前的工作' }).fill('會計');
  await form.locator('.job-hit', { has: page.locator('b', { hasText: /^會計$/ }) }).click();
  await expect(form.getByRole('button', { name: /^目前的工作/ })).toContainText('會計');
  await expect(form.locator('.job-panel:visible')).toHaveCount(0);
  await form.getByRole('combobox', { name: '做了多久' }).selectOption('5-10');
  await form.getByRole('combobox', { name: '你最在意的' }).selectOption('stable');
  await form.getByRole('combobox', { name: '收入變少能撐多久' }).selectOption('none');
  // 想做的工作：從類別找（先選類別、再選工作）
  await form.getByRole('button', { name: /^想做的工作 1/ }).click();
  await form.getByRole('combobox', { name: '想做的工作 1：類別' }).selectOption('common');
  await form.getByRole('combobox', { name: '想做的工作 1：工作' }).selectOption('ai_eng');
  await expect(form.locator('.job-summary')).toHaveText('現在：會計（5～10 年）・最在意：穩定・收入：不能變少・想做：AI 工程師');
  // 老師總評：收入不能變少 → 副業先行
  const master = page.locator('#view-destiny section.master').filter({ has: page.getByRole('heading', { name: '老師總評' }) });
  await expect(master.locator('.master-verdict')).toContainText('宜留著現職，「AI 工程師」先當副業');
  await expect(master.locator('.master-verdict .badge')).toHaveText('副業先行');
  await expect(master.locator('details.remedy summary').first()).toHaveText('建議路線：留著現職，「AI 工程師」先當副業');
  // 選項比一比、綜合推薦、工作運收在「看推算過程」：先打開
  await openFold(page, 'career');
  // 選項比一比：現在和想做的並排，綜合分數（各項指標）、真實月薪和現實面的傾向
  const opts = page.locator('#view-destiny section.card').filter({ has: page.getByRole('heading', { name: '你的選項比一比' }) });
  await expect(opts.locator('.opt')).toHaveCount(2);
  await expect(opts.locator('.opt').first()).toContainText('會計');
  await expect(opts.locator('.opt').first()).toContainText('現在');
  await expect(opts.locator('.opt').nth(1)).toContainText('想做');
  await expect(opts.locator('.opt .bar-head').first()).toContainText('綜合');
  await expect(opts.locator('.opt').first().locator('.opt-parts')).toHaveText(/^命理天賦 \d+・你在意的穩定 \d+・AI 與未來性 \d+$/);
  await expect(opts.locator('.opt').first().locator('.opt-wage')).toHaveText('收入：月薪約 5.1 萬、年薪約 78 萬（會計人員）');
  await expect(opts.locator('.opt').nth(1).locator('.chip', { hasText: '收入 高' })).toBeVisible();
  await expect(opts.locator('.opt').nth(1)).toContainText('轉換：跨很大');
  // 綜合推薦：各項指標一起比、附月薪；說清楚哪些還沒算進來；可以一鍵加到想做的工作
  const recCard = page.locator('#job-recommend');
  await expect(recCard.getByRole('heading', { name: '你的綜合推薦' })).toBeVisible();
  await expect(recCard).toContainText('這次一起比的：命理天賦、你在意的穩定、AI 與未來性。');
  await expect(recCard).toContainText('還沒算進來：興趣、性格（做「興趣與性格」測驗）；準備度');
  await expect(recCard.locator(':scope > ul.reasons > li')).toHaveCount(5);
  const rec = recCard.locator('li').first();
  await expect(rec).toContainText('收入：');
  await expect(rec.locator('.badge').first()).toHaveText(/^綜合 \d+$/);
  const recName = await rec.locator('b').first().textContent();
  await rec.getByRole('button', { name: '加到想做的工作' }).click();
  await expect(form.getByRole('button', { name: /^想做的工作 2/ }).locator('.job-pick-name')).toHaveText(recName);
  // 表單在畫面外：加進去了用提示講一聲，也提醒要存
  await expect(page.locator('#toast')).toHaveText(`已加「${recName}」，記得按「存到我的資料」`);
  await recCard.locator('summary', { hasText: '分數怎麼算' }).click();
  await expect(recCard).toContainText('勞動部 114 年職類別薪資調查');
  // 適合什麼工作（深入說明，使用者要「針對適合什麼工作做一個深入的說明」）：排在總評、你的狀況下面，不收起來；
  // 天賦前兩名、工作方式、行業、比較吃力、具體工作、一個月內確認；票數和新興產業收在同一張卡
  const fit = page.locator('#job-talent');
  await expect(fit.getByRole('heading', { name: '你適合什麼工作（深入說明）' })).toBeVisible();
  // 逐點的說明、票數、新興產業收在「看完整解讀」裡（#231 三行結論）
  await fit.locator('details.master-full > summary').click();
  await expect(fit.locator('ol.points > li .pt-claim').first()).toHaveText(/^天賦第一名：/);
  await expect(fit.locator('ol.points > li', { hasText: '比較吃力：' })).toHaveCount(1);
  await expect(fit.locator('ol.points > li', { hasText: '具體的工作（照天賦分）' })).toHaveCount(1);
  await expect(fit.locator('details.remedy > summary')).toHaveText('一個月內確認真的適合');
  await expect(fit.locator('#job-votes .count').first()).toHaveText(/\d 個系統/);
  await expect(fit.locator('summary', { hasText: '新興產業適不適合你' })).toBeVisible();
  const top = async (sel) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const order = ['#job-master', '#job-plan', '#job-talent', '#quiz-card', '#job-compare', '#job-recommend', '#job-ability', '#job-timeline'];
  const tops = [];
  for (const sel of order) tops.push(await top(sel));
  expect(tops, order.join(' → ')).toEqual([...tops].sort((a, b) => a - b));
  // 工作運：30 年（前 10 年攤開、後 20 年收起）、衝穩守，標出建議轉換的那一年；最上面一句話回答升官年在哪一年
  const tl = page.locator('#view-destiny section.card').filter({ has: page.getByRole('heading', { name: '工作運：未來 30 年' }) });
  await expect(tl.locator('ol.career-years').first().locator(':scope > .cy')).toHaveCount(10);
  await expect(tl.locator('#job-years-later .cy')).toHaveCount(20);
  await expect(tl.locator('#job-years-later > summary')).toHaveText(/^再看後面 20 年：\d{4}–\d{4}（\d+–\d+ 歲）$/);
  // 60 歲起的年份講成動、穩、守（第三十二輪）
  await expect(tl.locator('.cy .badge', { hasText: /^(衝|穩|守|動)$/ })).toHaveCount(30);
  await expect(tl.locator('.cy-head small').first()).toHaveText(/^（\d+ 歲）$/);
  await expect(tl.locator('.badge', { hasText: '建議轉換' })).toHaveCount(1);
  await expect(tl.locator('#job-promo .gold')).toHaveText(/^(近 5 年就有升官年：\d{4}（\d+ 歲）(正官|七殺)年|近 5 年沒有升官年，要等到 \d{4}（\d+ 歲）(正官|七殺)年。|60 歲前沒有升官年)/);
  // 有出生時間：不用算各時辰的比例
  await expect(tl.locator('.cy-share')).toHaveCount(0);
  // 存檔：重新整理還在；到「我的」編輯、儲存不會洗掉
  await expect(form.getByText('有變更還沒儲存')).toBeVisible();
  await form.getByRole('button', { name: '存到我的資料' }).click();
  await expect(page.locator('#toast')).toContainText('已存在這支手機');
  // 存好：表單收起來，畫面帶回老師總評看新的結果
  await expect(page.locator('#job-form')).not.toHaveAttribute('open', '');
  await expect(page.locator('#job-master h2')).toBeFocused();
  await expect(page.locator('#job-master .master-verdict')).toBeInViewport();
  const people = () => page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people')));
  const saved = (await people())[0].career;
  expect(saved).toMatchObject({ current: 'accountant', tenure: '5-10', priority: 'stable', runway: 'none' });
  expect(saved.targets).toHaveLength(2);
  await tab(page, 'me');
  const me = page.locator('#view-me');
  await me.locator('ul.people li').first().getByRole('button', { name: '編輯' }).click();
  await me.getByRole('button', { name: '計算並儲存' }).click();
  await expect(page.locator('#toast')).toContainText('已儲存');
  expect((await people())[0].career).toEqual(saved);
  await page.reload();
  await tab(page, 'destiny');
  const form2 = page.locator('#job-plan');
  await expect(form2.locator('.job-summary')).toContainText('現在：會計（5～10 年）・最在意：穩定');
  // 存過了：表單收起來，只留一行現況和「修改」
  await expect(form2.locator('details.job-form')).not.toHaveAttribute('open', '');
  await form2.locator('summary', { hasText: '修改或重新填寫' }).click();
  await expect(form2.getByRole('button', { name: /^想做的工作 1/ })).toContainText('AI 工程師');
  // 全部清除、重新填寫：先問一次，清掉後表單打開、回到還沒填（使用者回饋：存了之後找不到地方重填）
  page.once('dialog', (d) => d.accept());
  await form2.getByRole('button', { name: '全部清除，重新填寫' }).click();
  await expect(page.locator('#toast')).toContainText('已清除，可以重新填寫');
  expect((await people())[0].career).toBeUndefined();
  const form3 = page.locator('#job-plan');
  await expect(form3.locator('.job-summary')).toHaveText('還沒填：先選現在的工作，老師才能幫你比。');
  await expect(form3.locator('details.job-form')).toHaveAttribute('open', '');
  await expect(form3.getByRole('button', { name: '全部清除，重新填寫' })).toHaveCount(0);
  await expect(form3.getByRole('heading', { name: '你的狀況' })).toBeInViewport();
});

test('沒填出生時間：工作運每一年標「幾成的出生時間」是衝、是升官年，要等到哪一年也分時辰講；感情年份同樣標比例（虛構人物 1995-04-05，清明那天）', async ({ page }) => {
  const NOTIME = { ...ME, id: 'p-00000000000000bb', name: '小清', fullName: '林小清', gender: '女', raw: { ...ME.raw, year: 84, month: 4, day: 5, knowTime: false, time: '' } };
  await seed(page, [NOTIME]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  // 總評上的升官年短句（工作運收在推算過程裡）：升官年跟著時辰走，幾成的時辰是這樣也要講
  await expect(dv.locator('#job-promo-line')).toHaveText(/^升官年.+（沒填出生時間，.+的時辰是這樣）。$/);
  await openFold(page, 'career');
  const tl = dv.locator('section.card').filter({ has: page.getByRole('heading', { name: '工作運：未來 30 年' }) });
  await expect(tl.locator('ol.career-years').first().locator(':scope > .cy')).toHaveCount(10);
  // 年份帶實歲：2026 − 1995 = 31
  await expect(tl.locator('.cy-head').first()).toContainText('（31 歲）');
  // 每個時辰各排一次（清明那天，節氣前後分開排）；主盤是衝的年份一定寫比例
  await expect(tl).toContainText('沒填出生時間：一天每個時辰各排一次盤（交節氣那天，節氣前後分開排）');
  const share = tl.locator('.cy-share');
  expect(await share.count()).toBeGreaterThan(0);
  await expect(share.first()).toHaveText(/^出生時間：(每個時辰都|九成以上|不到一成|近?[一兩三四五六七八九]成多?)是(衝|升官年)/);
  const goRows = tl.locator('ol.career-years').first().locator(':scope > .cy-go');
  for (let i = 0; i < await goRows.count(); i += 1) await expect(goRows.nth(i).locator('.cy-share')).toContainText('是衝');
  // 升官年：一句話回答；有升官年時，第一個升官年也照時辰分開講
  const head = tl.locator('#job-promo .gold');
  // 30 年排到 60 歲（2055）：升官年只算 60 歲前（第三十二輪起不會再寫「未來 30 年沒有升官年」）
  await expect(head).toHaveText(/^(近 5 年就有升官年|近 5 年沒有升官年，要等到 |60 歲前沒有升官年)/);
  if (!/60 歲前沒有升官年/.test(await head.innerText())) await expect(tl.locator('#job-promo')).toContainText(/第一個升官年(看時辰：|都是)/);
  // 人生專題 → 感情：感情年份各有幾成的出生時間一樣
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');
  await dv.getByRole('combobox', { name: '選擇專題' }).selectOption('love');
  const m = page.locator('#topic-master');
  await m.locator('details.master-full > summary').click();
  await expect(m.locator('#topic-love-share')).toContainText(/沒填出生時間，十二個時辰逐一排過，各有幾成的出生時間也是這樣——感情(運旺|要多溝通)：\d{4}（\d+ 歲）(全部|九成以上|不到一成|近?[一兩三四五六七八九]成多?)/);
  await m.locator('#topic-years-love > summary').click();
  await expect(m.locator('#topic-years-love li').first()).toContainText(/^\d{4}（\d+ 歲）　(旺|要守|平)/);
  await expect(m.locator('#topic-years-love li', { hasText: '旺：' }).first()).toContainText(/（(每個時辰都是|(九成以上|不到一成|近?[一兩三四五六七八九]成多?)的出生時間也是)）/);
});

test('工作選單包含官方職業分類全部職業：口語搜尋、注音組字中不搜尋、找不到的提示、從大類找、存的是官方代碼、門檻高的提醒', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  const form = page.locator('#job-plan');
  await form.locator('#job-form > summary').click();
  await form.getByRole('button', { name: /^目前的工作/ }).click();
  const search = form.getByRole('searchbox', { name: '搜尋目前的工作' });
  await expect(search).toBeFocused();
  // 注音組字中：不搜尋（不然每打一個注音就跳「找不到」）
  await search.dispatchEvent('compositionstart');
  await search.fill('ㄨㄞˋ');
  await expect(form.locator('.job-panel [role="status"]').first()).toHaveText('');
  await search.fill('外送');
  await search.dispatchEvent('compositionend');
  const hit = form.locator('.job-hit', { has: page.locator('b', { hasText: '機車駕駛人員' }) });
  await expect(hit).toContainText('官方分類 8321');
  await hit.click();
  await expect(form.locator('.job-summary')).toContainText('現在：機車駕駛人員');
  // 找不到：給換說法的建議
  await form.getByRole('button', { name: /^想做的工作 1/ }).click();
  const s1 = form.getByRole('searchbox', { name: '搜尋想做的工作 1' });
  await s1.fill('zzzz');
  await expect(form.getByText('找不到「zzzz」')).toBeVisible();
  // 鍵盤的「搜尋」鍵收起鍵盤（不自動選）
  await s1.press('Enter');
  await expect(s1).not.toBeFocused();
  await expect(form.locator('.job-summary')).toContainText('現在：機車駕駛人員');
  // 現在的工作不會出現在想做的工作裡（選了會被濾掉，像按了沒反應）
  await s1.fill('機車駕駛');
  await expect(form.getByText('找不到「機車駕駛」')).toBeVisible();
  await s1.fill('土木');
  await form.locator('.job-hit', { has: page.locator('b', { hasText: /^土木工程師$/ }) }).click();
  // 從大類找：0 軍人
  await form.getByRole('button', { name: /^想做的工作 2/ }).click();
  await form.getByRole('combobox', { name: '想做的工作 2：類別' }).selectOption('0');
  await form.getByRole('combobox', { name: '想做的工作 2：工作' }).selectOption('0100');
  await expect(form.locator('.job-summary')).toContainText('想做：土木工程師、軍人');
  // 選項比一比：官方職業標出分類；基層想轉專業人員，提醒入行門檻
  await openFold(page, 'career');
  const opts = page.locator('#view-destiny section.card').filter({ has: page.getByRole('heading', { name: '你的選項比一比' }) });
  await expect(opts.locator('.opt')).toHaveCount(3);
  await expect(opts.locator('.opt', { hasText: '機車駕駛人員' }).locator('.opt-meta')).toHaveText('官方分類 8321・駕駛及移運設備操作人員');
  const civil = opts.locator('.opt', { hasText: '土木工程師' });
  await civil.locator('summary', { hasText: '怎麼轉' }).click();
  await expect(civil).toContainText('入行門檻比現在高');
  // 存的是官方代碼
  await form.getByRole('button', { name: '存到我的資料' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people'))[0].career);
  expect(saved).toMatchObject({ current: '8321', targets: ['2142', '0100'] });
});

test('擺攤與小販照賣什麼分：官方「街頭非餐飲小販」是沿街叫賣，選項卡說清楚並可改選賣什麼，分數跟著換、存的是新的；打「擺攤」找得到', async ({ page }) => {
  await seed(page, [{ ...ME, career: { current: '4110', targets: ['9402'] } }]);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  await openFold(page, 'career');
  const opts = page.locator('#job-compare');
  const card = opts.locator('.opt', { hasText: '街頭非餐飲小販' });
  // 官方這一類講清楚是什麼：沒有固定攤位、沿街叫賣；收入用主計總處的攤販調查（沿街叫賣沒有單獨統計，照實寫）
  await expect(card.locator('.refine')).toContainText('沒有固定攤位、沿街叫賣');
  await expect(card.locator('.opt-wage')).toContainText('主計總處 112 年攤販調查');
  await expect(card.locator('.opt-wage')).toContainText('沿街叫賣沒有單獨統計');
  // 轉行推薦不只一個：老師總評列 3 個方向；綜合推薦每一個都有原因、轉換難度，官方的攤販三類不出現（由細分的代表）
  // 三行結論直接點名斷語沒講過的方向（#287：以前只寫「轉行可以考慮的 3 個方向」）
  await expect(page.locator('section.master .sum-claim', { hasText: /^轉行也可以考慮：「[^」]+」/ })).toHaveCount(1);
  const recs = page.locator('#job-recommend > ul.reasons > li');
  await expect(recs).toHaveCount(5);
  await expect(recs.first().locator('.rec-why li').first()).toBeVisible();
  await expect(recs.first()).toContainText('轉換：');
  await expect(page.locator('#job-recommend')).not.toContainText('攤販及市場銷售人員');
  // 不重複（使用者回饋「重複」：輪機長和艙面監管兩張卡的綜合分數、各項分數、收入一模一樣，只差名字）：
  // 攤開的 5 個加收起來的 5 個，沒有兩張只差名字；被併掉的寫在留下來那張的「同一類還有」
  const looks = await page.locator('#job-recommend ul.reasons > li.tone-good').evaluateAll((lis) => lis.map((li) => [
    li.querySelector(':scope > span.badge').textContent, ...[...li.querySelectorAll(':scope > div')].slice(0, 2).map((d) => d.textContent)].join('｜')));
  expect(looks.length).toBe(10);
  expect(new Set(looks).size, looks.join('\n')).toBe(10);
  await expect(page.locator('#job-recommend')).toContainText('同一類還有：');
  const pick = card.getByRole('combobox', { name: '街頭非餐飲小販：改選更細的一種' });
  await expect(pick.locator('option')).toHaveCount(11); // （選一種）＋ 10 種（不含流動叫賣，就是這一類本身）
  const scoreOf = (loc) => loc.locator('.bar-head b').first().textContent().then(Number);
  const before = await scoreOf(card);
  // 上面的總評、表單（會自動打開）都變長：換掉的那一格停在原地
  const { still, near, jumps } = stayPut(page, page.locator('#job-master'));
  await near(pick);
  await still('改選更細的一種', opts.locator('.opt').nth(1), () => pick.selectOption('stall_wear'));
  expect(jumps, '改選更細的一種，那一格跑掉').toEqual([]);
  // 換成「擺攤：服飾…」：舊的那張卡不見、新卡標官方 5211、不再有改選（已經是細的）
  const wear = opts.locator('.opt', { hasText: '擺攤：服飾、包包、鞋子' });
  await expect(wear.locator('.opt-meta')).toHaveText('常見工作・官方分類 5211 攤販及市場銷售人員');
  await expect(opts.locator('.opt', { hasText: '街頭非餐飲小販' })).toHaveCount(0);
  await expect(wear.locator('.refine')).toHaveCount(0);
  await expect(wear.locator('.opt-wage')).toContainText('全部攤販平均每攤一年營收 169.4 萬、利潤 53.3 萬');
  await expect(wear.locator('.opt-wage')).toContainText('這一類沒有單獨統計（本 App 估計收入中等）');
  // 賣衣服（木）和沿街叫賣（土、水）五行、性質不同：分數變了，為什麼也跟著講
  expect(await scoreOf(wear)).not.toBe(before);
  await wear.locator('summary', { hasText: '為什麼' }).click();
  await expect(wear.locator('ul.reasons')).toContainText('行業屬木');
  // 改的是畫面上的選擇：表單打開，按「存」才進名單
  const form = page.locator('#job-plan');
  await expect(form.locator('details.job-form')).toHaveAttribute('open', '');
  await expect(form.locator('.job-summary')).toContainText('想做：擺攤：服飾、包包、鞋子');
  await form.getByRole('button', { name: '存到我的資料' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people'))[0].career);
  expect(saved).toMatchObject({ current: '4110', targets: ['stall_wear'] });
  // 選單打「擺攤」找得到細分的和官方的固定攤位（原本找不到任何東西）；存檔後表單收起，先打開
  await form.locator('#job-form > summary').click();
  await form.getByRole('button', { name: /^想做的工作 2/ }).click();
  await form.getByRole('searchbox', { name: '搜尋想做的工作 2' }).fill('擺攤');
  await expect(form.locator('.job-hit', { has: page.locator('b', { hasText: '擺攤：飾品、配件、眼鏡手錶' }) })).toBeVisible();
  await expect(form.locator('.job-hit', { has: page.locator('b', { hasText: /^攤販及市場銷售人員$/ }) })).toBeVisible();
});

test('軍職海巡：通電資訊專長、身分與年資（月退門檻）、技能證照（準備度）、民間對照與轉換管道，存檔後還在', async ({ page }) => {
  // 月退的年份照今年算：固定時鐘
  await page.clock.setFixedTime(new Date('2026-11-27T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  const form = page.locator('#job-plan');
  await form.locator('#job-form > summary').click();
  await form.getByRole('button', { name: /^目前的工作/ }).click();
  await form.getByRole('searchbox', { name: '搜尋目前的工作' }).fill('通電資訊');
  await form.locator('.job-hit').first().click();
  await expect(form.getByRole('button', { name: /^目前的工作/ })).toContainText('軍職：通信、電子、資訊');
  // 軍警公職才問身分、單位、階級、年資；身分預設軍職
  await expect(form.getByRole('combobox', { name: '身分' })).toHaveValue('mil');
  await form.getByRole('combobox', { name: '單位' }).selectOption('cga');
  await form.getByRole('combobox', { name: '階級' }).selectOption('nco');
  await form.getByRole('combobox', { name: '年資' }).selectOption('13');
  // 讓分析更準：技能（搜尋、點一下加入）、證照（從類別找）、移除再加回
  await form.locator('summary', { hasText: '讓分析更準' }).click();
  await form.getByRole('combobox', { name: '工作型態' }).selectOption('office');
  await form.getByRole('button', { name: /加技能/ }).click();
  const skill = form.getByRole('searchbox', { name: '搜尋技能' });
  await skill.fill('無線電');
  await form.locator('.job-hit', { hasText: '無線電通訊操作' }).click();
  await form.locator('.job-hit', { hasText: '無線電與通信設備維修' }).click();
  await skill.fill('電腦');
  await form.locator('.job-hit', { hasText: '電腦組裝與維修' }).click();
  await expect(form.locator('.job-hit', { hasText: '電腦組裝與維修' })).toHaveAttribute('aria-pressed', 'true');
  await form.getByRole('button', { name: '完成' }).click();
  await expect(form.locator('.pick-chip')).toHaveCount(3);
  await form.getByRole('button', { name: '移除「電腦組裝與維修」' }).click();
  await expect(form.locator('.pick-chip')).toHaveCount(2);
  await form.getByRole('button', { name: /再加技能/ }).click();
  await form.getByRole('combobox', { name: '技能：類別' }).selectOption('it');
  await form.getByRole('combobox', { name: '技能：項目' }).selectOption('pc_repair');
  await form.getByRole('button', { name: '完成' }).click();
  await form.getByRole('button', { name: /加證照/ }).click();
  await form.getByRole('combobox', { name: '證照：類別' }).selectOption('tech');
  await form.getByRole('combobox', { name: '證照：項目' }).selectOption('tc_pc');
  await form.getByRole('button', { name: '完成' }).click();
  await expect(form.locator('.job-summary')).toContainText('年資 13 年・技能 3 項・證照 1 張');
  await form.getByRole('button', { name: /^想做的工作 1/ }).click();
  await form.getByRole('searchbox', { name: '搜尋想做的工作 1' }).fill('電信');
  await form.locator('.job-hit', { has: page.locator('b', { hasText: /^電信工程技術員$/ }) }).click();
  // 老師總評：電信工程技術員和現在的專長是同一種工作，綜合分數沒有明顯比較高 → 不急著換行（調單位），2033 年滿 20 年再決定
  const master = page.locator('#view-destiny section.master').filter({ has: page.getByRole('heading', { name: '老師總評' }) });
  await expect(master.locator('.master-verdict .badge')).toHaveText('先換環境');
  await expect(master.locator('.master-verdict')).toContainText('先換環境，不急著換行');
  await expect(master.locator('ul.reasons li').first()).toContainText(/2033（\d+ 歲）服滿 20 年（還要 7 年）才能請領月退俸/);
  // 建議的做法收在「看完整解讀」裡（#231 三行結論）
  await master.locator('details.master-full > summary').click();
  await master.locator('details.remedy summary').first().click();
  await expect(master.locator('details.remedy').first()).toContainText('申請調單位或換職務');
  await expect(master.locator('details.remedy').first()).toContainText(/2033（\d+ 歲）：服滿 20 年、可以領月退之後，再決定要不要轉到外面。/);
  // 選項比一比、本事卡收在看推算過程裡（V2 U7）
  await openFold(page, 'career');
  // 選項比一比：綜合分數多一項準備度，寫出你已經有的；月薪照調查，軍職照實寫不在調查裡
  const opts = page.locator('#view-destiny section.card').filter({ has: page.getByRole('heading', { name: '你的選項比一比' }) });
  const tele = opts.locator('.opt', { hasText: '電信工程技術員' });
  await expect(tele.locator('.opt-parts')).toContainText(/準備度 \d+/);
  await expect(tele.locator('.ready-line')).toContainText('你已經有無線電通訊操作');
  await expect(tele.locator('.opt-wage')).toContainText('月薪約 6.4 萬、年薪約 116 萬（電信技術員）');
  await expect(opts.locator('.opt').first().locator('.opt-wage')).toContainText('軍職依俸額表');
  // 本事卡：月退提醒、專長在民間對應的工作（有準備度）、轉換管道
  const ab = page.locator('#job-ability');
  await expect(ab.locator('.pension-note')).toContainText(/2033（\d+ 歲）服滿 20 年（還要 7 年）/);
  await expect(ab.getByRole('heading', { name: '「軍職：通信、電子、資訊」在民間對應的工作' })).toBeVisible();
  await expect(ab.locator('.badge', { hasText: /^準備度 \d+$/ }).first()).toBeVisible();
  await ab.locator('summary', { hasText: '軍職轉換的管道' }).click();
  await expect(ab).toContainText('退除役特考');
  // 存檔：只存代碼；重新整理還在
  await form.getByRole('button', { name: '存到我的資料' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people'))[0].career);
  expect(saved).toMatchObject({ current: 'mil_comm', org: 'cga', rank: 'nco', svcYears: '13', mode: 'office', certs: ['tc_pc'], targets: ['3522'] });
  expect([...saved.skills].sort()).toEqual(['pc_repair', 'radio_maint', 'radio_op']);
  await page.reload();
  await tab(page, 'destiny');
  await expect(page.locator('#job-plan .job-summary')).toContainText('現在：軍職：通信、電子、資訊・年資 13 年');
});

test('第四十六輪（2026/12/19）：軍職已經是以前的工作——68 歲的王大同、59 歲的堂哥填了軍職，摘要寫「以前」、老師總評和選項比一比不當現在的工作比；堂哥的民間對應工作照列；36 歲的自己照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-19T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const career = { current: 'mil_comm', service: 'mil', rank: 'nco', svcYears: '15', targets: ['2512'] };
  // 虛構的人：王大同（1958/3/9 男，68 歲）、堂哥（1967/6/1 10:00 男，59 歲）、自己（王小明，36 歲），都填軍職通電資訊士官 15 年。
  // 改以前王大同的總評：補充想法第一條說「軍職是以前的工作」，斷語卻是「現在的工作做得來就繼續」、三行結論「現在的「軍職：通信、
  // 電子、資訊」：綜合…先把交接安排好」，選項比一比把軍職標「現在」；堂哥的路線排「準備好再換」
  const DAD = { id: 'p-4646464646464646', name: '王大同', gender: '男', relation: 'elder', createdAt: at, raw: raw(1958, 3, 9), career };
  const COUSIN = { id: 'p-464646464646464a', name: '堂哥', gender: '男', createdAt: at, raw: raw(1967, 6, 1, '10:00'), career };
  await seed(page, [{ ...ME, career }, DAD, COUSIN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const master = dv.locator('#job-master');
  const summary = dv.locator('#job-plan .job-summary');
  const nowTag = dv.locator('#job-compare .opt-head .badge', { hasText: /^現在$/ });
  // 把軍職當現在的工作講的字
  const AS_CURRENT = /現在的「軍職|現在的工作做得來|交接|調單位|申請調職|單位內/;
  await tab(page, 'destiny');
  await who.selectOption(DAD.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');

  // 王大同：摘要寫「以前」；補充想法第一條講以前的工作；總評、選項比一比不把軍職當現在的工作
  await expect(summary).toContainText('以前：軍職：通信、電子、資訊・年資 15 年');
  await expect(master.locator('ul.reasons li').first()).toContainText('王大同今年 68 歲，已經過了軍職現役的年齡上限');
  // 斷語用沒有工作的版本（「想找點事做…」），不是「現在的工作做得來就繼續」
  await expect(master.locator('.master-verdict')).toContainText('王大同想找點事做');
  await expect(master).not.toContainText(AS_CURRENT);
  await expect(dv.locator('#job-compare .opt')).toHaveCount(1);
  await expect(nowTag).toHaveCount(0);

  // 堂哥（59 歲，大人）：路線從頭開始；本事卡照列軍中專長在民間對應的工作、轉換的管道
  await who.selectOption(COUSIN.id);
  await expect(summary).toContainText('以前：軍職：通信、電子、資訊・年資 15 年');
  await expect(master.locator('.master-verdict .badge')).toHaveText('從頭開始');
  await expect(master).not.toContainText(AS_CURRENT);
  await expect(nowTag).toHaveCount(0);
  await openFold(page, 'career');
  const ab = dv.locator('#job-ability');
  await expect(ab.locator('.pension-note')).toContainText('堂哥今年 59 歲，已經過了軍職現役的年齡上限');
  await expect(ab.getByRole('heading', { name: '「軍職：通信、電子、資訊」在民間對應的工作' })).toBeVisible();
  await expect(ab.locator('summary', { hasText: '軍職轉換的管道' })).toHaveCount(1);

  // 自己（36 歲）：還在現役，照舊
  await who.selectOption(ME.id);
  await expect(summary).toContainText('現在：軍職：通信、電子、資訊・年資 15 年');
  await expect(nowTag).toHaveCount(1);
  await expect(master).toContainText('現在的「軍職：通信、電子、資訊」');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第四十七輪（2026/12/19）：要升階才撐得到服滿 20 年——46 歲的表哥填士官 13 年，總評的斷語、結論、原因、步驟講「前提是 50 歲前升上士官長」和沒升上去那一年的備案；表姊（軍官）先換環境的原因帶「前提是升上校官」；36 歲的自己照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-19T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const mil = (rank, svcYears, target) => ({ current: 'mil_comm', service: 'mil', rank, svcYears, targets: [target] });
  // 虛構的人：表哥（1980/6/1 10:00）、表姊（1980/6/13 16:00）都 46 歲，填軍職通電資訊 13 年，服滿 20 年那年 53 歲；自己（王小明，36 歲）士官 15 年、
  // 服滿那年 41 歲。表姊以前和表哥同一個生日：天賦改看官祿宮三方四正以後，那個生日不再走「先換環境」，換一個還會走的，才驗得到那條路線的前提
  // 改以前表哥的斷語「宜撐到 2033（53 歲）領月退，先備好「電信工程技術員」」，原因、步驟都當作一定撐得到；
  // 「下士到上士 50 歲就屆齡退伍」只有補充想法第一條講。表單分不出已經是士官長的人，所以只講前提，不叫人去升
  const COUSIN = { id: 'p-4747474747474701', name: '表哥', gender: '男', createdAt: at, raw: raw(1980, 6, 1, '10:00'), career: mil('nco', '13', '3522') };
  const SIS = { id: 'p-4747474747474702', name: '表姊', gender: '女', createdAt: at, raw: raw(1980, 6, 13, '16:00'), career: mil('officer', '13', '2512') };
  await seed(page, [{ ...ME, career: mil('nco', '15', '2512') }, COUSIN, SIS]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const master = dv.locator('#job-master');
  const verdict = master.locator('.master-verdict');
  const route = master.locator('.master-full .pt-claim', { hasText: /^建議路線：/ });
  const steps = master.locator('details.remedy', { has: page.locator('summary', { hasText: /^建議路線：/ }) }).locator('li');
  await tab(page, 'destiny');
  await who.selectOption(COUSIN.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');

  // 表哥：撐到月退再轉。斷語講前提；結論 40 字內用短的；原因補規定；步驟多「升階條件先問清楚」和 2030 年屆齡的備案
  await expect(verdict).toContainText('宜撐到 2033（53 歲）領月退，先備好「電信工程技術員」；前提是 50 歲前升上士官長。');
  await expect(route).toHaveText('建議路線：撐到 2033（53 歲）領月退，前提是 50 歲前升上士官長');
  await expect(master).toContainText('下士到上士 50 歲就屆齡退伍，要先升上士官長才撐得到那一年。');
  await expect(steps.filter({ hasText: '還不是士官長的話，升士官長要的條件和名額先請人事單位講清楚' })).toHaveCount(1);
  await expect(steps.filter({ hasText: '2030（50 歲）：沒升上士官長的話，這一年屆齡退伍、只能領一次退伍金' })).toHaveCount(1);

  // 表姊（軍官）：先換環境。原因和最後一步帶前提（校官；尉官另有服役年限，不寫「50 歲前」）
  await who.selectOption(SIS.id);
  await expect(verdict).toContainText('宜先換環境，不急著換行');
  await expect(master).toContainText('不必換行；而且再 7 年就能領月退，前提是升上校官。');
  await expect(steps.last()).toHaveText('2033（53 歲）：服滿 20 年、可以領月退之後，再決定要不要轉到外面；前提是升上校官。');

  // 自己：服滿那年 41 歲，不用升階，照舊
  await who.selectOption(ME.id);
  await expect(verdict).toContainText('宜撐到 2031（41 歲）領月退，先備好「軟體開發及程式設計師」。');
  await expect(route).toHaveText('建議路線：撐到 2031（41 歲）領月退，先備好「軟體開發及程式設計師」');
  await expect(master).not.toContainText(/前提是|屆齡/);

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第四十八輪（2027/1/15）：建議路線的第一步在今年的流年快過完時不寫年份——隔年 1 月（立春前）看，王小明、阿珍（準備好再換）、阿凱（先試做）的第一步和「怎麼做」不寫已經過去的 2026；阿德、阿珍的補充想法講 2026 的流年到 2027 年 2 月初才結束；阿惠（留下往上走）講「現在就開始學會用 AI」；換到年中照舊寫「2026（36 歲）：」；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-15T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2027-01-15T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const prep = { current: 'accountant', targets: ['ai_eng'], runway: 'half' };
  // 虛構的人：阿德（1985/3/3 09:00 男，2026 流年要守，路線是先換環境）、阿珍（1992/2/2 14:00 女，2026 流年要守、後面沒有排得上的轉換年）、
  // 阿凱（1993/4/4 10:00 男，會計想做清潔：先試做）、阿惠（1980/1/20 10:00 女，會計、沒選想做的工作：留下往上走）。
  // 改以前 1 月看：第一步「2026（36 歲）：準備：補能力…」「2026（33 歲）：用兼職、打工或假日班試做…」，2026 已經過去；
  // 補充想法「今年 2026（41 歲）流年「守」，不建議裸辭：今年先上課…」；留下往上走「今年開始學會用 AI 做事」
  const ADE = { id: 'p-4848484848484801', name: '阿德', gender: '男', createdAt: at, raw: raw(1985, 3, 3, '09:00'), career: prep };
  const ZHEN = { id: 'p-4848484848484802', name: '阿珍', gender: '女', createdAt: at, raw: raw(1992, 2, 2, '14:00'), career: prep };
  const KAI = { id: 'p-4848484848484803', name: '阿凱', gender: '男', createdAt: at, raw: raw(1993, 4, 4, '10:00'), career: { current: 'accountant', targets: ['9112'] } };
  const HUI = { id: 'p-4848484848484804', name: '阿惠', gender: '女', createdAt: at, raw: raw(1980, 1, 20, '10:00'), career: { current: 'accountant', targets: [] } };
  await seed(page, [{ ...ME, career: prep }, ADE, ZHEN, KAI, HUI]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const master = dv.locator('#job-master');
  const steps = master.locator('details.remedy', { has: page.locator('summary', { hasText: /^建議路線：/ }) }).locator('li');
  // 建議路線那一點的「怎麼做」（就是第一步，看得到）
  const routeDo = master.locator('.master-full ol.points > li', { has: page.locator('.pt-claim', { hasText: /^建議路線：/ }) }).locator('.pt-line').last();
  const naked = master.locator('ul.reasons li', { hasText: '不建議裸辭' });
  const PREP = '準備：補能力（Python、機器學習、資料處理）、做作品、存 6 個月生活費。';
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');

  // 王小明（準備好再換）：第一步不寫 2026，轉換那一步照舊排 2027
  await expect(master.locator('.master-verdict')).toContainText('宜準備好再換到「AI 工程師」');
  await expect(steps.first()).toHaveText(PREP);
  await expect(routeDo).toHaveText(`怎麼做${PREP}`);
  await expect(steps.last()).toHaveText('2027（37 歲）：正式轉換到「AI 工程師」。');
  await expect(steps.filter({ hasText: '2026（' })).toHaveCount(0);

  // 阿德：補充想法講 2026 的流年到幾月結束，不叫它「今年」
  await who.selectOption(ADE.id);
  await expect(master.locator('.master-verdict')).toContainText('宜先換環境，不急著換行');
  await expect(naked).toHaveText('2026（41 歲）的流年「偏守」到 2027 年 2 月初才結束：這段期間不建議裸辭，先上課、做作品、存錢，2028（43 歲）再轉。');
  await expect(master).not.toContainText('今年 2026');

  // 阿珍：第一步不寫 2026；後面沒有排得上的轉換年，裸辭那句不寫「哪一年再轉」
  await who.selectOption(ZHEN.id);
  await expect(steps.first()).toHaveText(PREP);
  await expect(naked).toHaveText('2026（34 歲）的流年「偏守」到 2027 年 2 月初才結束：這段期間不建議裸辭，先上課、做作品、存錢。');
  await expect(master).not.toContainText('今年 2026');

  // 阿凱（先試做）
  await who.selectOption(KAI.id);
  await expect(master.locator('.master-verdict')).toContainText('宜先兼職試做「辦公室、旅館及類似場所清潔工及幫工」');
  await expect(steps.first()).toHaveText('用兼職、打工或假日班試做「辦公室、旅館及類似場所清潔工及幫工」一兩個月，確認體力、工時和收入能接受。');
  await expect(steps.filter({ hasText: '2026（' })).toHaveCount(0);

  // 阿惠（留下往上走）：例行工作容易被 AI 取代的那一步不說「今年開始」
  await who.selectOption(HUI.id);
  await expect(master.locator('.master-verdict')).toContainText('宜留在「會計」，往上走');
  await expect(steps.filter({ hasText: 'AI 自動化' })).toHaveText('現在工作裡例行的部分容易被 AI 自動化：現在就開始學會用 AI 做事，往需要判斷、溝通的內容靠。');

  // 換到年中（2026/6/15）：第一步照舊寫今年
  await page.clock.setFixedTime(new Date('2026-06-15T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'destiny');
  await who.selectOption(ME.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  await expect(steps.first()).toHaveText(`2026（36 歲）：${PREP}`);

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第四十九輪：沒在上班的大人——待業的阿美、學生小傑、全職照顧家庭的淑芬、52 歲退休的老陳，工作頁不寫談升遷、轉行、遞辭呈、下班試做、在公司爭取；王小明（會計）照舊；不連外', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2026-12-18T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人。改以前四個人的老師總評都寫「面試、寫履歷、談升遷時，把「…」講具體」「轉行也可以考慮：…」、挑日子「面試、簽約、遞辭呈挑順的日子」；
  // 深入說明寫「面試、談升遷時舉具體的例子講」「用週末或下班時間試做」「老師幫你排怎麼轉」，淑芬比較吃力的照顧型寫「上班時間全力照顧，
  // 下班把別人的情緒放下」；選項卡寫「怎麼轉：」「現在的工作不算準備度」
  const MEI = { id: 'p-4949494949494901', name: '阿美', gender: '女', createdAt: at, raw: raw(1996, 5, 20, '10:00'), career: { current: 'jobless', targets: ['2512'] } };
  const JIE = { id: 'p-4949494949494902', name: '小傑', gender: '男', createdAt: at, raw: raw(2004, 9, 9, '08:00'), career: { current: 'student', targets: [] } };
  const FEN = { id: 'p-4949494949494903', name: '淑芬', gender: '女', createdAt: at, raw: raw(1986, 11, 11, '14:00'), career: { current: 'homemaker', targets: ['5120'] } };
  const CHEN = { id: 'p-4949494949494904', name: '老陳', gender: '男', createdAt: at, raw: raw(1974, 7, 7, '09:00'), career: { current: 'retired', targets: [] } };
  await seed(page, [{ ...ME, career: { current: 'accountant', targets: ['ai_eng'], runway: 'half' } }, MEI, JIE, FEN, CHEN]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const master = dv.locator('#job-master');
  const fit = dv.locator('#job-talent');
  const talentDo = master.locator('ol.points > li', { has: page.locator('.pt-claim', { hasText: /^天賦：/ }) }).locator('.pt-line').last();
  const dayWhy = master.locator('ul.combos li', { hasText: '挑日子' }).locator('span');
  const compare = dv.locator('#job-compare');
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');

  // 王小明（會計，準備好再換）：照上班族講
  await expect(master.locator('.master-verdict')).toContainText('宜準備好再換到「AI 工程師」');
  await expect(talentDo).toHaveText(/^怎麼做面試、寫履歷、談升遷時，把「[^」]+」講具體。$/);
  await expect(master.locator('.pt-claim', { hasText: /^轉行也可以考慮：「/ })).toHaveCount(1);
  await expect(dayWhy).toHaveText('面試、簽約、遞辭呈挑順的日子');
  await expect(fit).toContainText('面試、談升遷時舉具體的例子講');
  await expect(fit).toContainText('用週末或下班時間試做：兼職、志工、接一個小案，或跟著做一天');
  await expect(fit).toContainText('在公司裡爭取一塊自己負責的專案');
  await expect(fit).toContainText('老師幫你排怎麼轉、什麼時候轉');
  await expect(compare).toContainText('怎麼轉：');
  await expect(compare).toContainText('現在的工作不算準備度');

  for (const [p, rec, tryOut] of [
    [MEI, /^也可以考慮：「/, '先試做：兼職、志工、接一個小案，或跟著做一天'],
    [JIE, /^可以考慮：「/, '用課餘或寒暑假試做：實習、打工、志工，或跟著做一天'],
    [FEN, /^也可以考慮：「/, '先試做：兼職、志工、接一個小案，或跟著做一天'],
    [CHEN, /^可以考慮：「/, '先試做：兼職、志工、接一個小案，或跟著做一天'],
  ]) {
    await who.selectOption(p.id);
    await expect(fit.locator('h2')).toHaveText(`${p.name}適合什麼工作（深入說明）`);
    await expect(talentDo, p.name).toHaveText(/^怎麼做面試、寫履歷時，把「[^」]+」講具體。$/);
    await expect(master.locator('.pt-claim', { hasText: rec }), p.name).toHaveCount(1);
    await expect(dayWhy, p.name).toHaveText('面試、報到挑順的日子');
    for (const w of ['升遷', '遞辭呈', '辭職', '轉行', '下班', '在公司']) await expect(master, `${p.name}：${w}`).not.toContainText(w);
    await expect(fit, p.name).toContainText('面試、寫履歷時舉具體的例子講');
    await expect(fit, p.name).toContainText(tryOut);
    for (const w of ['升遷', '下班', '辭職', '在公司', '上班時間', '用進現在的工作', '怎麼轉']) await expect(fit, `${p.name}：${w}`).not.toContainText(w);
    await expect(fit, p.name).toContainText('先把 AI 用在手邊的事');
    await expect(fit, p.name).toContainText('老師幫你排怎麼起步、什麼時候開始');
    // 選了想做的工作的人（阿美、淑芬）：選項卡的步驟是從頭開始，沒有現在的工作可比
    if (p.career.targets.length) {
      await expect(compare, p.name).toContainText('怎麼開始：');
      for (const w of ['怎麼轉', '現在的工作不算準備度']) await expect(compare, `${p.name}：${w}`).not.toContainText(w);
    }
  }
  // 淑芬比較吃力的是照顧型：做法不講上下班
  await who.selectOption(FEN.id);
  await expect(fit).toContainText('非做不可時：設好界線：該照顧的時候全力照顧，結束後把別人的情緒放下；累了要找人輪替。');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第五十輪（2027/1/15）：軍職的年齡上限、服滿 20 年看日曆的今年——隔年 1 月（立春前）看，59 歲的老周補充想法講軍職是以前的工作、路線從頭開始；小林、阿忠服滿 20 年的年份和歲數從 2027 起算；換回 12 月照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-15T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2027-01-15T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const mil = (rank, svcYears) => ({ current: 'mil_comm', service: 'mil', rank, svcYears, targets: ['2512'] });
  // 虛構的人：老周（1968/3/3 10:00 男，士官 15 年）、小林（1990/6/1 10:00 男，軍官 12 年）、阿忠（1977/8/18 10:00 男，士官 13 年）。
  // 改以前 1 月看（時間軸第一年還是 2026）：老周補充想法「要到 2031（63 歲）才服滿 20 年…」、斷語「宜準備好再換到…；2027（59 歲）照計畫轉換」，
  // 摘要寫「現在：軍職…」；小林「2034（44 歲）服滿 20 年」、阿忠「2033（56 歲）」都早一年。立春後才對
  const ZHOU = { id: 'p-5050505050505001', name: '老周', gender: '男', createdAt: at, raw: raw(1968, 3, 3, '10:00'), career: mil('nco', '15') };
  const LIN = { id: 'p-5050505050505002', name: '小林', gender: '男', createdAt: at, raw: raw(1990, 6, 1, '10:00'), career: mil('officer', '12') };
  const ZHONG = { id: 'p-5050505050505003', name: '阿忠', gender: '男', createdAt: at, raw: raw(1977, 8, 18, '10:00'), career: mil('nco', '13') };
  await seed(page, [ME, ZHOU, LIN, ZHONG]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const master = dv.locator('#job-master');
  const summary = dv.locator('#job-plan .job-summary');
  const firstReason = master.locator('ul.reasons li').first();
  const note = dv.locator('#job-ability .pension-note');
  const nowTag = dv.locator('#job-compare .opt-head .badge', { hasText: /^現在$/ });
  await tab(page, 'destiny');
  await who.selectOption(ZHOU.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');

  // 老周 2027 年 59 歲：軍職是以前的工作，不當現在的工作比、不排「準備好再換」
  await expect(summary).toContainText('以前：軍職：通信、電子、資訊・年資 15 年');
  await expect(firstReason).toContainText('老周今年 59 歲，已經過了軍職現役的年齡上限');
  await expect(note).toContainText('老周今年 59 歲，已經過了軍職現役的年齡上限');
  await expect(master.locator('.master-verdict .badge')).toHaveText('從頭開始');
  await expect(master).not.toContainText(/照計畫轉換|準備好再換|2031（63 歲）|現在的「軍職/);
  await expect(nowTag).toHaveCount(0);

  // 小林、阿忠：服滿 20 年那一年從 2027 起算
  await who.selectOption(LIN.id);
  await expect(firstReason).toContainText('2035（45 歲）服滿 20 年（還要 8 年）才能請領月退俸');
  await expect(note).toContainText('2035（45 歲）服滿 20 年（還要 8 年）');
  await expect(master).not.toContainText('2034（44 歲）');
  await who.selectOption(ZHONG.id);
  await expect(firstReason).toContainText('2034（57 歲）服滿 20 年（還要 7 年）才能請領月退俸');
  await expect(master).not.toContainText('2033（56 歲）');

  // 換回 12 月（今天和時間軸第一年同一年）：照舊
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'destiny');
  await who.selectOption(ZHOU.id);
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  await expect(summary).toContainText('現在：軍職：通信、電子、資訊・年資 15 年');
  await expect(firstReason).toContainText('照填的年資，要到 2031（63 歲）才服滿 20 年');
  await who.selectOption(LIN.id);
  await expect(firstReason).toContainText('2034（44 歲）服滿 20 年（還要 8 年）');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第五十一輪（2027/1/20）：人生專題的年紀段看日曆的今年——隔年 1 月（立春前）看，今年滿 18 的小美照大人講（和工作頁一致）、阿翔寫今年 17 歲、滿 60 的大伯照長輩講；換回 12 月照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-20T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2027-01-20T00:00:00.000Z';
  const raw = (y) => ({ calendar: 'solar', era: 'ad', year: y, month: 6, day: 1, leap: false, knowTime: true, time: '10:00', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人（6/1 10:00 生）：小美 2009 女、阿翔 2010 男、大伯 1967 男。
  // 改以前 1 月看（流年還是 2026）：人生專題的年紀照 2026 算——小美「今年 17 歲，賺錢是長大以後的事」，同一天工作頁已經照大人講；
  // 阿翔「今年 16 歲」；大伯財運寫大人的「本業為主、偏財加分」。立春後才對
  const MEI = { id: 'p-5151515151515101', name: '小美', gender: '女', createdAt: at, raw: raw(2009) };
  const XIANG = { id: 'p-5151515151515102', name: '阿翔', gender: '男', createdAt: at, raw: raw(2010) };
  const BO = { id: 'p-5151515151515103', name: '大伯', gender: '男', createdAt: at, raw: raw(1967) };
  await seed(page, [ME, MEI, XIANG, BO]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const money = page.locator('#topic-master');
  const verdict = money.locator('.master-verdict');
  const lead = money.locator('#topic-lead');
  await tab(page, 'destiny');
  await who.selectOption(MEI.id);
  // 工作頁：小美今年滿 18，照大人講（不是「將來最合…」的孩子版）
  await tool.selectOption('career');
  await expect(dv.locator('#job-master .master-verdict')).toContainText('小美天賦屬');
  await expect(dv.locator('#job-master .master-verdict')).not.toContainText('將來');
  // 人生專題也照大人講：沒有「今年 17 歲，賺錢是長大以後的事」那一行，賺錢方式不寫「長大後」
  await tool.selectOption('topics');
  await dv.getByRole('combobox', { name: '選擇專題' }).selectOption('money');
  await expect(verdict).toContainText('小美');
  await expect(lead).toHaveCount(0);
  await expect(money).not.toContainText(/長大以後|今年 17 歲|零用錢|壓歲錢/);
  await money.locator('details.master-full > summary').click();
  await expect(money.locator('#topic-channels > summary')).toHaveText(/^\d+ 種賺錢方式全部比一比$/);

  // 阿翔今年 17 歲（月曆上的 2027），年份照舊從 18 歲那年起
  await who.selectOption(XIANG.id);
  await expect(lead).toHaveText('阿翔今年 17 歲，賺錢是長大以後的事：財運的年份從 2028（18 歲）起看。');

  // 大伯今年滿 60：照長輩講
  await who.selectOption(BO.id);
  await expect(verdict).toContainText('固定收入為主、額外進帳加分');
  await expect(verdict).not.toContainText('本業為主');

  // 換回 12 月（日曆和流年同一年）：照舊
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'destiny');
  await who.selectOption(MEI.id);
  await tool.selectOption('topics');
  await expect(lead).toHaveText('小美今年 17 歲，賺錢是長大以後的事：財運的年份從 2027（18 歲）起看。');
  await who.selectOption(XIANG.id);
  await expect(lead).toHaveText('阿翔今年 16 歲，賺錢是長大以後的事：財運的年份從 2028（18 歲）起看。');
  await who.selectOption(BO.id);
  await expect(verdict).toContainText('本業為主、偏財加分');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第五十二輪（2027/1/20）：人生專題老師叮嚀的「今年」看月曆——隔年 1 月（立春前）看，王小明的財運、考試和立春後同一句，健康寫「健康檢查現在就排好」；阿公不寫已經到了的「2027 年前」；換回 12 月照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-20T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  const at = '2027-01-20T00:00:00.000Z';
  const raw = (y, m, d, time) => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: true, time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  // 虛構的人：阿公（1950/9/9 22:00 男）最早要照顧身體的是 2027；阿嬤（1951/6/1 10:00 女）是還沒過完的 2026 流年。
  // 改以前 1 月看，叮嚀照流年的今年（2026）分支：阿公寫「2027 年（77 歲）前把健康檢查排好」（月曆上已經是 2027 年），
  // 阿嬤、王小明寫「今年健康檢查先排好」；王小明的財運、考試寫「…不用急」「現在開始準備…」，立春後才寫「今年拼一下就有」「今年就報」
  const GONG = { id: 'p-5252525252525201', name: '阿公', gender: '男', createdAt: at, raw: raw(1950, 9, 9, '22:00') };
  const MA = { id: 'p-5252525252525202', name: '阿嬤', gender: '女', createdAt: at, raw: raw(1951, 6, 1, '10:00') };
  await seed(page, [ME, GONG, MA]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const card = page.locator('#topic-master');
  const close = card.locator('.master-close');
  const pick = (id) => dv.getByRole('combobox', { name: '選擇專題' }).selectOption(id);
  const health = (weak, mid) => `老師叮嚀五行總會偏一邊，顧好「${weak}」就好：${mid}，不舒服就早點看醫生。`;
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');
  // 王小明：財運、考運最早的好年份是 2027，月曆上就是今年
  await pick('money');
  await expect(close).toHaveText('老師叮嚀今年拼一下就有：賺到的先存起來。');
  await pick('study');
  await expect(close).toHaveText('老師叮嚀想考的證照今年就報：拼一下就有。');
  // 健康：最早要照顧的是 2026 的流年（到立春才過完），三行結論照列；叮嚀不寫「今年」
  await pick('health');
  await expect(card).toContainText('身體要多照顧：2026（36 歲）、2032（42 歲）');
  await expect(close).toHaveText(health('火', '健康檢查現在就排好'));
  await who.selectOption(GONG.id);
  await expect(close).toHaveText(health('水', '今年健康檢查先排好'));
  await expect(card).not.toContainText('2027 年（77 歲）前');
  await who.selectOption(MA.id);
  await expect(close).toHaveText(health('木', '健康檢查現在就排好'));

  // 換回 12 月（月曆和流年同一年）：照舊
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('topics');
  await who.selectOption(GONG.id);
  await pick('health');
  await expect(close).toHaveText(health('水', '2027 年（77 歲）前把健康檢查排好'));
  await who.selectOption(MA.id);
  await expect(close).toHaveText(health('木', '今年健康檢查先排好'));
  await who.selectOption(ME.id);
  await pick('money');
  await expect(close).toHaveText('老師叮嚀現在把本事練好、存款存好：財運到了才接得住，不用急。');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第五十三輪（2027/1/20）：綜合解讀的「2027 年重點」和紫微的「今年」排月曆上的這一年——隔年 1 月（立春、春節前）看，八字排 2027 丁未並點明 2 月初立春起、紫微點明農曆新年（2/6）起，老師解盤不把丙午的偏財、值太歲講成 2027 年的；紫微的流年四化、流年命宮、今年的流月跟著換；換回 12 月照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-20T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  // 王小明（1990 庚午屬馬）：2026 丙午是偏財年、值太歲、刑太歲；2027 丁未是正財年，午未六合不犯太歲。
  // 改以前 1 月看：八字照立春換年排 2026 丙午、紫微照農曆正月初一換年排丙午（丙年四化），標題卻是「2027 年重點」「2027 年的紫微流年」，
  // 老師解盤寫「2027 年（37 歲）只有八字提到：…變動要小心（值太歲、刑太歲、天剋地沖）」
  await seed(page);
  await page.goto('/');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const yearArea = dv.locator('#reading-systems details.area', { has: page.locator(':scope > summary', { hasText: '年重點' }) });
  const line = (re) => yearArea.locator('.point > span:not(.sys)', { hasText: re });
  const syn = dv.locator('section.card.master', { has: page.getByRole('heading', { name: '我的老師解盤' }) });
  const decades = dv.locator('#ziwei-decades');
  const flow = dv.locator('#ziwei-flow');
  const flowYear = async () => {
    await flow.getByRole('radiogroup', { name: '看哪一段' }).locator('label', { hasText: '今年' }).click();
    await expect(flow.locator('ol.zflow-year > li')).toHaveCount(12);
  };
  await tab(page, 'destiny');
  await tool.selectOption('reading');
  await expect(syn).toBeVisible();
  await openFold(page, 'reading');
  await expect(yearArea.locator(':scope > summary')).toContainText('2027 年重點');
  await expect(line(/^20\d\d 流年 /)).toHaveText('2027 流年 丁未（2 月初立春起）是你的「正財」年：正職收入穩定，適合理財規劃、腳踏實地累積。');
  await expect(line(/流年化祿/)).toHaveText('農曆新年（2/6）起，流年化祿（太陰）在財帛、化權（天同）在財帛、化科（天機）在命宮：這些宮位代表的事今年比較順；化忌（巨門）在夫妻，這方面要多花心力。');
  await expect(yearArea).not.toContainText(/丙午|2026 流年|值太歲|刑太歲/);
  await expect(syn).toContainText('「錢」：八字（丁未是正財年）、紫微（流年化祿在財帛、流年化權在財帛）都點名有機會');
  await expect(syn).toContainText('2027 年（37 歲）只有八字提到：家庭有機會（流年合年柱）。');
  await expect(syn).not.toContainText(/丙午|偏財年|值太歲|刑太歲|天剋地沖/);

  await tool.selectOption('ziwei');
  await openFold(page, 'ziwei');
  await expect(decades).toContainText('2027 年的紫微流年紫微的流年從農曆正月初一起算：2027 年的流年 2/6 起。流年命宮走到「田宅」：今年最受影響的是家庭、居住環境與不動產。');
  await expect(decades).toContainText('流年化忌（巨門）在夫妻：這方面今年要多花心力。');
  await expect(dv.getByText('今年流年四化：太陰化祿、天同化權、天機化科、巨門化忌', { exact: true })).toHaveCount(1);
  await expect(dv.locator('.palace-center')).toContainText('2027 流年 丁未');
  await flowYear();
  await expect(flow.locator('.zflow h3')).toHaveText('丁未年的流月（2027/2/6–2028/1/25）');
  // 今天（1/20）還在上一年的臘月：今年的十二個流月都還沒到，沒有「現在」
  await expect(flow.locator('ol.zflow-year > li.now')).toHaveCount(0);

  // 換回 12 月（月曆和流年同一年）：照舊
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'destiny');
  await tool.selectOption('ziwei');
  await openFold(page, 'ziwei');
  await expect(decades).toContainText('2026 年的紫微流年流年命宮走到「福德」');
  await expect(decades).not.toContainText('農曆正月初一起算');
  await expect(dv.getByText('今年流年四化：天同化祿、天機化權、文昌化科、廉貞化忌', { exact: true })).toHaveCount(1);
  await flowYear();
  await expect(flow.locator('.zflow h3')).toHaveText('丙午年的流月（2026/2/17–2027/2/5）');
  await expect(flow.locator('ol.zflow-year > li.now')).toHaveCount(1);
  await tool.selectOption('reading');
  await openFold(page, 'reading');
  await expect(yearArea.locator(':scope > summary')).toContainText('2026 年重點');
  await expect(line(/^20\d\d 流年 /)).toHaveText('2026 流年 丙午 是你的「偏財」年：機會財與人脈帶來收入的機會增加，投資理財記得設停損。');
  await expect(line(/流年化祿/)).toHaveText('流年化祿（天同）在財帛、化權（天機）在命宮、化科（文昌）在田宅：這些宮位代表的事今年比較順；化忌（廉貞）在僕役，這方面要多花心力。');
  await expect(syn).toContainText('「錢」：八字（丙午是偏財年）、紫微（流年化祿在財帛）都點名有機會');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('第五十四輪（2027/1/20）：運勢的今年、人生時間軸的老師卡不把還沒過完的丙午年講成今年——隔年 1 月（立春前）看，運勢的今年講 2027、寫「從 2/4 立春開始」，人生時間軸的老師卡講月曆上的 2027 年（2 月初立春起）、不犯太歲，存到紀錄和近 5 年細節跟著換；換回 12 月照舊；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2027-01-20T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  // 王小明（1990 庚午屬馬）：2026 丙午值太歲、刑太歲；2027 丁未是午未六合，不犯太歲。八字流年照立春換年，1/20 還是丙午年。
  // 改以前 1 月看：運勢寫「今年提醒｜今年犯太歲（值太歲、刑太歲）…」（那是 2026 年的事），
  // 人生時間軸的老師卡是「老師怎麼看 2026 年（36 歲）」，寫「今年值太歲」「2027 年（37 歲）起放手做：今年穩穩走」「農曆正月到廟裡安太歲」
  await seed(page);
  await page.goto('/');
  const hero = page.locator('#today-hero');
  const para = (k) => hero.locator('p.story-p', { has: page.locator('b.story-k', { hasText: new RegExp(`^${k}$`) }) }).locator('span');
  await span(page, '今年');
  await expect(cells(page).first()).toHaveAttribute('aria-label', '今年，37 歲，偏順');
  await expect(hero.locator('p.warn')).toHaveText('2027 年的運從 2/4 立春開始；在那之前還是 2026 年的運。');
  await expect(hero.locator('.story-lead')).toHaveText('今年偏順，照計畫走：大事穩穩推，不貪快。');
  await expect(para('時機')).toHaveText('國曆 2/4–3/5、5/6–6/5 最順，想做的事排這段時間；8/8–9/7、9/8–10/7 要守，大決定避開。');
  await expect(hero).not.toContainText(/太歲|丙午/);

  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('liunian');
  // 老師卡（textContent 連收起來的完整解讀一起比；斷語前面有等級徽章）
  const master = dv.locator('section.card.master').first();
  await expect(master.locator('h2')).toHaveText('老師怎麼看 2027 年（37 歲）');
  await expect(master.locator('.master-verdict')).toContainText('2027（37 歲）丁未年（2 月初立春起）是你的順風年：主動爭取，努力會有回報。');
  await expect(master).toContainText('今年不犯太歲');
  await expect(master.locator('.master-close')).toContainText('今年拼一下就有成果：想做的事別再拖。');
  // 「每 12 年一輪」照樣講屬馬逢馬年叫值太歲（通則）：只擋講成今年的
  await expect(master).not.toContainText(/今年值太歲|今年刑太歲|廟裡安太歲|今年穩穩走|2026/);
  // 時間軸、近 5 年細節照舊從還沒過完的丙午年排；細節攤開的是老師卡講的 2027
  await openFold(page, 'liunian');
  const years = dv.locator('#life-liunian ol.liunian > li > details');
  await expect(years.first().locator(':scope > summary')).toContainText('丙午');
  await expect(years.first()).not.toHaveAttribute('open', '');
  await expect(years.nth(1).locator(':scope > summary')).toContainText('丁未');
  await expect(years.nth(1)).toHaveAttribute('open', '');
  await expect(dv.locator('section.card.feature', { hasText: '的人生時間軸' }).locator('details.ly').first().locator(':scope > summary')).toContainText('2026');
  // 存到紀錄：存的是老師卡講的那一年
  await master.getByRole('button', { name: '存到紀錄' }).click();
  await tab(page, 'me');
  const me = page.locator('#view-me');
  await expect(me.locator('summary', { hasText: '查詢紀錄（1）' })).toBeVisible();
  await expect(me).toContainText('我・2027 流年');
  await expect(me).toContainText('丁未年：正財');
  await expect(me).not.toContainText('2026 流年');

  // 換回 12 月（月曆和流年同一年）：照舊講今年
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'today');
  await span(page, '今年');
  await expect(cells(page).first()).toHaveAttribute('aria-label', '今年，36 歲，偏守');
  await expect(para('要小心')).toHaveText(/^今年值太歲、刑太歲，最要注意意外與出門安全、身體健康。開車、騎車放慢/);
  await expect(hero.locator('p.warn')).toHaveCount(0);
  await tab(page, 'destiny');
  await tool.selectOption('liunian');
  await expect(master.locator('h2')).toHaveText('老師怎麼看 2026 年（36 歲）');
  await expect(master.locator('.master-verdict')).toContainText('2026（36 歲）丙午年值太歲、刑太歲，是你要用心的一年');
  await expect(master.locator('.master-verdict')).not.toContainText('立春');
  await expect(master).toContainText('今年值太歲');
  await openFold(page, 'liunian');
  await expect(years.first()).toHaveAttribute('open', '');
  await expect(years.nth(1)).not.toHaveAttribute('open', '');

  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('興趣與性格測驗：一題一頁、可以上一題、先停下次接著做；做完自動存、結果變成綜合推薦的興趣與性格兩項、看得到 E／I', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  const quiz = page.locator('#quiz-card');
  await quiz.getByRole('button', { name: '開始測驗' }).click();
  await expect(quiz.locator('.quiz-progress')).toHaveText('第 1／56 題・職業興趣');
  // 固定的答法：實作、研究的活動「很喜歡」，其他「不太喜歡」；性格每題「一半一半」
  const pick = (i) => (i < 36 ? (i % 6 < 2 ? '很喜歡' : '不太喜歡') : '一半一半');
  await quiz.getByRole('button', { name: pick(0), exact: true }).click();
  await expect(quiz.locator('.quiz-progress')).toContainText('第 2／56 題');
  await quiz.getByRole('button', { name: '上一題' }).click();
  await expect(quiz.getByRole('button', { name: pick(0), exact: true })).toHaveAttribute('aria-pressed', 'true');
  await quiz.getByRole('button', { name: pick(0), exact: true }).click();
  for (let i = 1; i < 10; i += 1) await quiz.getByRole('button', { name: pick(i), exact: true }).click();
  await quiz.getByRole('button', { name: '先停在這裡' }).click();
  // 重新整理：作答進度還在
  await page.reload();
  await tab(page, 'destiny');
  const quiz2 = page.locator('#quiz-card');
  await quiz2.getByRole('button', { name: '繼續作答（第 11 題）' }).click();
  for (let i = 10; i < 56; i += 1) {
    if (i === 36) await expect(quiz2.locator('.quiz-progress')).toHaveText('第 37／56 題・性格');
    await quiz2.getByRole('button', { name: pick(i), exact: true }).click();
  }
  await expect(page.locator('#toast')).toContainText('測驗結果已存在這支手機');
  // 結果：興趣代碼只列 40 分以上的（實作、研究），性格中等 → 中間型；綜合推薦多了興趣相符、性格相符兩項
  const result = page.locator('#quiz-card');
  await expect(result.locator('.master-verdict')).toContainText('興趣代碼 RI：實作型、研究型。');
  // 存好會整頁重畫：畫面要停在結果上，剛做完分數直接攤開（V2 U7 把測驗移到前面之後，iPhone 上曾跳回頁首，答了 56 題看不到結果）
  await expect(page.locator('h2:focus')).toHaveText('你的興趣與性格');
  await expect(result.locator('.master-verdict')).toBeInViewport();
  await expect(result.locator('.quiz-bars').first()).toBeVisible();
  await expect(result.locator('.quiz-row', { hasText: '實作型 R' }).locator('.quiz-num')).toHaveText('100');
  await expect(result.getByRole('heading', { name: 'E 人還是 I 人' })).toBeVisible();
  await expect(result).toContainText('中間型（E、I 都行），外向性 50。');
  await result.locator('summary', { hasText: 'E／I 有用嗎' }).click();
  await expect(result).toContainText('換算成類 MBTI：XXXX');
  const recCard = page.locator('#job-recommend');
  await expect(recCard).toContainText('這次一起比的：命理天賦、興趣相符、性格相符、AI 與未來性。');
  await expect(recCard).toContainText('測驗：興趣偏「實作型、研究型」，中間型（E、I 都行），外向性 50。');
  await expect(recCard.locator('li').first()).toContainText(/興趣相符 \d+・性格相符 \d+/);
  // 命理的天賦投票不混進測驗；深入說明把測驗和命盤對照講
  await expect(page.locator('#job-votes')).not.toContainText('興趣測驗');
  await expect(page.locator('#job-talent ol.points')).toContainText(/測驗(也支持|和命盤說的不太一樣|只支持一部分)/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people'))[0].quiz);
  expect(saved.riasec).toEqual({ R: 100, I: 100, A: 25, S: 25, E: 25, C: 25 });
  expect(saved.big5).toEqual({ E: 50, A: 50, C: 50, S: 50, O: 50 });
  // 每一題的答案也存（使用者要能逐題看、直接改那一題）
  expect(saved.answers).toHaveLength(56);
  expect(await page.evaluate(() => localStorage.getItem('star.v1.quiz-draft'))).toBeNull();
  // 之後再打開 App：留興趣代碼和一句性格，分數和逐項說明收著、要看再打開（攤開的話這張卡 2.6 屏）
  await page.reload();
  await tab(page, 'destiny');
  await expect(result.locator('.master-verdict')).toContainText('興趣代碼 RI：實作型、研究型。');
  await expect(result).toContainText('性格：中間型（E、I 都行）；其他四項都在中間。');
  await expect(result.locator('.quiz-bars').first()).toBeHidden();
  await result.locator('#quiz-detail > summary').click();
  await expect(result.locator('.quiz-bars').first()).toBeVisible();
  // 測驗結果 → 綜合解讀的「說中與不像」：換工具、捲到那張卡
  await result.getByRole('button', { name: '看各系統說中幾句' }).click();
  await expect(page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('reading');
  await expect(page.locator('#trait-check')).toBeInViewport();
  await expect(page.locator('#trait-check')).toContainText('說中與不像');
});

test('說中與不像：各系統說的個性和測驗逐句對照，固定順序、附「隨便挑也會說中多少」；沒做測驗時引導去做', async ({ page }) => {
  const quiz = { v: 1, at: '2026-11-27', riasec: { R: 80, I: 75, A: 30, S: 35, E: 25, C: 60 }, big5: { E: 30, A: 55, C: 70, S: 60, O: 65 } };
  const MOM = { ...ME, id: 'p-00000000000000aa', name: '媽媽', fullName: '', self: false, relation: 'parent', gender: '女' };
  await seed(page, [{ ...ME, bloodType: 'O', quiz }, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('reading');
  await openFold(page, 'reading');
  const card = page.locator('#trait-check');
  await expect(card.getByRole('heading', { name: '說中與不像' })).toBeVisible();
  // 太陽獅子座說有主見、能帶頭；測驗企業型 25、外向性 30 → 不像
  await expect(card.locator('li', { hasText: '太陽獅子座說你「有主見、能帶頭」' })).toContainText('不像（企業型 25、外向性 30）');
  await expect(card).toContainText('隨便挑一個特質，也有大約 40% 會說中');
  // 系統照固定順序，不依說中多少排
  const order = await card.locator('.tc-sys h3').evaluateAll((els) => els.map((e) => e.firstChild.textContent.trim()));
  expect(order).toEqual(['占星', '八字', '紫微', '生命靈數', '瑪雅', '血型']);
  // 沒做測驗的人：引導去做，按了換到工作與未來方向的測驗卡
  await page.locator('#who').selectOption({ label: '媽媽' });
  await expect(card).toContainText('做了「興趣與性格測驗」');
  await card.getByRole('button', { name: '去做測驗' }).click();
  await expect(dv.getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('career');
  await expect(page.locator('#quiz-card')).toBeInViewport();
});

test('人生專題：財運逐點講（結論＋為什麼＋怎麼做）、看不懂的名詞有白話、8 種賺錢方式比一比、未來 10 年；切換專題會記住；從綜合解讀連得過來；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-11-29T10:00:00+08:00'));
  await seed(page);
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 綜合解讀的老師解盤 → 「人生專題」換工具
  await tool.selectOption('reading');
  await dv.locator('section.card.master', { has: page.getByRole('heading', { name: '我的老師解盤' }) }).getByRole('button', { name: '人生專題' }).click();
  await expect(tool).toHaveValue('topics');
  const intro = page.locator('#topic-intro');
  await expect(intro.getByRole('heading', { name: '我的人生專題' })).toBeVisible();
  await expect(intro.locator('.topic-pick .illo-money svg')).toBeAttached();
  const m = page.locator('#topic-master');
  // 範例盤：八字財星不明顯、紫微財帛宮天同太陰 → 正財型（採用紫微的看法）；斷語講總評：什麼命、接不接得住。
  // 守不守得住、最旺的一年是三行結論的細節（#287：以前斷語和第三行的年份連看兩遍）
  await expect(m.locator('.master-verdict')).toHaveText('正財型 你是正財命，錢靠本業穩穩累積；財來接得住。');
  await expect(m.locator('.master-verdict .badge')).toHaveText('正財型');
  // 逐點的完整說明、圖表、8 種方式、逐年表收在「看完整解讀」裡（#231 三行結論）
  await m.locator('details.master-full > summary').click();
  // 重點逐點講：原因（為什麼）就寫在結論底下，不用到依據裡找（使用者回饋）
  const pts = m.locator('ol.points > li');
  await expect(pts).toHaveCount(6);
  await expect(pts.first().locator('.pt-claim')).toHaveText('正財型：錢靠本業和專業穩穩累積');
  await expect(pts.first()).toContainText('為什麼財星是八字裡代表錢的字：正財是穩定、可預期的錢');
  // 八字財星不顯、紫微財帛宮是正財星：直接說以哪一家為準（老師口吻），不解說怎麼選
  await expect(pts.first()).toContainText('以紫微為準');
  await expect(pts.nth(2)).toContainText('怎麼做命裡沒有財庫：把「制度」當財庫');
  // 名詞白話：標題右邊的小按鈕，點了在標題下面展開（不再每張卡占一整行、擋在標題前面）
  await m.locator(':scope > .card-head > .gloss-btn').click();
  const gl = m.locator(':scope > .gloss-panel');
  await expect(gl.locator('dt', { hasText: /^財星$/ })).toBeVisible();
  await expect(gl).toContainText('被日主剋的五行（正財、偏財）：代表錢和資源');
  // 推薦做法：守財一步一步來
  await expect(m.locator('details.remedy[open] > summary')).toHaveText('守財做法，一步一步來');
  // 財運附十神關係圖（預設打開）：財星就是「你剋的」那一格，份數和上面「正財 N、偏財 N」的加總一致
  const ssc = m.locator('#topic-ssc[open] svg.ssc');
  await expect(ssc).toHaveAttribute('aria-label', /你剋的火是「財」（錢、資源）0\.5 份，是喜用。$/);
  await expect(m.locator('#topic-ssc')).toContainText('正財、偏財的份數加起來就是這一格的份數');
  // 8 種賺錢方式全部比一比（收起來）：每一項有適合程度，彩券只當娛樂
  await m.locator('#topic-channels > summary').click();
  const ch = m.locator('.channel-list > li');
  await expect(ch).toHaveCount(8);
  await expect(ch.first()).toContainText('本業薪水');
  await expect(ch.first().locator('.badge')).toHaveText(/^(很適合|適合)$/);
  await expect(ch.filter({ hasText: '彩券' })).toContainText('只當娛樂');
  await expect(m).toContainText('這不是投資建議');
  // 未來 10 年逐年看
  await m.locator('#topic-years-money > summary').click();
  await expect(m.locator('#topic-years-money li')).toHaveCount(10);
  await expect(m.locator('#topic-years-money li', { hasText: '2033' })).toContainText('劫財年');
  // 切換專題：貴人（天乙貴人看日干、年干）、健康（不能取代醫療）
  const sel = intro.getByRole('combobox', { name: '選擇專題' });
  await sel.selectOption('helpers');
  // 換專題就換圖，舊的那張拆掉（只留一張）
  await expect(intro.locator('.illo')).toHaveClass(/illo-helpers/);
  await expect(m.getByRole('heading', { name: '我的貴人與人際' })).toBeVisible();
  // 斷語講總評（命中帶不帶貴人星、最大的助力是哪一種人），屬什麼生肖是三行結論的細節
  await expect(m.locator('.master-verdict')).toContainText('帶資源、帶機會給你的人是最大的助力');
  await expect(m.locator('.sum-claim').first()).toHaveText('屬兔、蛇、牛、羊的人是你的貴人');
  await expect(m.locator('.channel-list')).toHaveCount(0);
  await sel.selectOption('health');
  await expect(m).toContainText('不能取代醫療');
  // 重新整理：工具和專題都記住
  await page.reload();
  await tab(page, 'destiny');
  await expect(tool).toHaveValue('topics');
  await expect(sel).toHaveValue('health');
  await expect(m.getByRole('heading', { name: '我的健康保養' })).toBeVisible();
  // 搭配看：感情 → 配對
  await sel.selectOption('love');
  await m.getByRole('button', { name: '配對' }).click();
  await expect(page.locator('#oracle-match')).toBeVisible();
  await expect(m).not.toContainText('[object Object]');
  expect(urls.filter((u) => !u.startsWith(baseURL)), '人生專題全部在手機上算，不連外').toEqual([]);
});

test('時辰不確定：不知道出生時間的人看 13 個時辰對照，只採用都一樣的結論；家人記得的大概時段會存起來、縮小範圍', async ({ page }) => {
  const MOM = { ...ME, id: 'p-00000000000000aa', name: '媽媽', fullName: '', self: false, relation: 'parent', gender: '女',
    raw: { ...ME.raw, year: 52, month: 3, day: 9, knowTime: false, time: '' } };
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#who').selectOption({ label: '媽媽' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 紫微排不出來：直接給「看 13 個時辰對照」
  await tool.selectOption('ziwei');
  await expect(dv.getByText('紫微命盤需要出生時間')).toBeVisible();
  await dv.getByRole('button', { name: '不知道時間？看 13 個時辰對照' }).click();
  await expect(tool).toHaveValue('hours');
  // 老師先講哪些照樣看得準、哪些先別看、去哪裡查（V2 第 5 輪 5C；以前一打開是一段說明和 13 個時辰的對照）
  const master = page.locator('#hours-master');
  await expect(master.locator('.master-verdict')).toHaveText(/^13 個時辰.*少了時辰，/);
  await expect(master.locator('.sum-claim')).toHaveText(['不是半夜十一點後生的，個性就看得準', '紫微和上升星座，先不要看', '老一輩的時辰，寫在紅紙上']);
  await openFold(page, 'hours');
  const stable = page.locator('#hours-stable');
  const vary = page.locator('#hours-vary');
  await expect(stable.locator('li', { hasText: '八字・年柱' })).toContainText('癸卯');
  await expect(stable.locator('li', { hasText: '太陽星座' })).toContainText('雙魚座');
  await expect(vary.locator('li', { hasText: '八字・時柱' })).toContainText('13 個時辰各不相同');
  // 23 點換日：日柱只有晚子時不同
  await expect(vary.locator('li', { hasText: '八字・日柱' })).toContainText('辛亥（辛金）：早子～亥時');
  await vary.locator('summary', { hasText: '13 個時辰逐一看' }).click();
  await expect(vary.locator('.hour-row')).toHaveCount(13);
  // 家人記得是上午：存起來，範圍縮到辰、巳兩個時辰；日柱、喜用變成「都一樣」
  await dv.getByRole('combobox', { name: '大概的時段' }).selectOption('morning');
  await expect(page.locator('#toast')).toContainText('已記下大概時段');
  await expect(master.locator('.master-verdict')).toHaveText(/^剩 2 個時辰.*範圍縮小了，看得清楚的又多了幾樣。$/);
  await expect(master.locator('.sum-claim').first()).toHaveText('個性和每年的運，照樣看得準');
  await expect(stable.locator('li', { hasText: '八字・日柱' })).toContainText('辛亥');
  await expect(vary.locator('li', { hasText: '八字・時柱' })).toContainText('壬辰：辰時');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people')).find((x) => x.name === '媽媽'));
  expect(saved.hourWindow).toBe('morning');
  expect(saved.raw.knowTime).toBe(false);
  await page.reload();
  await tab(page, 'destiny');
  await expect(dv.getByRole('combobox', { name: '大概的時段' })).toHaveValue('morning');
  // 說明：怎麼找到真正的時間（早期的八字帖、命書，晚報戶口的日期）；推測準不準
  await expect(page.locator('#hours-help')).toContainText('庚帖');
  await expect(page.locator('#hours-help')).toContainText('晚報戶口');
  await page.locator('#guess-limits summary').click();
  await expect(page.locator('#guess-limits')).toContainText('打亂重算 300 次');
});

test('推測時辰：沒有出生時間的人用測驗和人生大事排序（附比亂猜好多少），採用後命盤各工具用推測的時辰並標示、上升和紫微命宮不拿來證明個性；名單標出來；可以取消', async ({ page }) => {
  const answers = QUESTIONS.map(() => 4);
  const quiz = scoreQuiz(answers, '2026-11-29');
  const MOM = { ...ME, id: 'p-00000000000000aa', name: '媽媽', fullName: '', self: false, relation: 'parent', gender: '女', quiz,
    raw: { ...ME.raw, year: 72, month: 5, day: 20, knowTime: false, time: '' } };
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#who').selectOption({ label: '媽媽' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('hours');
  const card = page.locator('#hours-guess');
  // 測驗做過了，結果直接排出來；要加人生大事，打開「線索」（加完一件還開著，可以接著加）
  const clues = card.locator('#hours-clues');
  await expect(clues).not.toHaveAttribute('open', '');
  await clues.locator(':scope > summary').click();
  await expect(clues).toContainText('線索一：個性');
  // 人生大事：選種類、填西元年；年份不合理有提示
  await card.getByRole('combobox', { name: '哪一種人生大事' }).selectOption('marry');
  await card.getByRole('spinbutton', { name: '哪一年（西元）' }).fill('1970');
  await card.getByRole('button', { name: '加入' }).click();
  await expect(page.locator('#toast')).toContainText('年份請填西元 1983～2026 之間');
  for (const [type, year] of [['marry', '2008'], ['child', '2010'], ['job', '2015']]) {
    await card.getByRole('combobox', { name: '哪一種人生大事' }).selectOption(type);
    await card.getByRole('spinbutton', { name: '哪一年（西元）' }).fill(year);
    await card.getByRole('button', { name: '加入' }).click();
    await expect(card.locator('.event-list li', { hasText: year })).toBeVisible();
  }
  // 兩條線索都附「比亂猜好多少」，13 個時辰都排到
  await expect(card.locator('li', { hasText: '個性（測驗）：' })).toContainText('把資料打亂重算 300 次');
  await expect(card.locator('li', { hasText: '人生大事（3 件）：' })).toContainText('把資料打亂重算 300 次');
  await expect(clues).toHaveAttribute('open', '');
  await expect(card.locator('.guess-row')).toHaveCount(13);
  // 先列前三名，其他收在「其他 10 個時辰」
  await expect(card.locator('.guess-row').filter({ visible: true })).toHaveCount(3);
  await card.locator('.guess-row').first().locator('summary', { hasText: '看依據' }).click();
  // 人生大事的年份也帶當年歲數（媽媽 1983 年生）
  await expect(card.locator('.guess-row').first()).toContainText('2008（25 歲）結婚：');
  // 採用第一名
  const first = card.locator('.guess-row').first();
  const name = (await first.locator('.hour-head b').innerText()).trim();
  await first.getByRole('button', { name: `用${name}當推測時辰` }).click();
  await expect(card.locator('.guess-now')).toContainText(`目前採用的推測：${name}`);
  await expect(page.locator('#hours-master .master-verdict')).toContainText(`先照${name}打草稿，查到真的再謄一次。`);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people')).find((x) => x.name === '媽媽'));
  expect(saved.hourGuess.by).toEqual(['quiz', 'events']);
  expect(saved.raw.knowTime).toBe(false); // 不改出生資料
  expect(saved.lifeEvents).toEqual([{ type: 'marry', year: 2008 }, { type: 'child', year: 2010 }, { type: 'job', year: 2015 }]);
  // 八字有時柱，最上面講清楚時間是推測的
  await tool.selectOption('bazi');
  await expect(page.locator('#guess-note')).toContainText(`出生時間是推測的：${name}`);
  await expect(dv.locator('table.pillars thead th')).toHaveText(['', '年柱', '月柱', '日柱', '時柱']);
  await expect(dv.locator('table.pillars tr.big').first().locator('td').nth(3)).not.toHaveText('—');
  // 綜合解讀：時辰是用測驗推的，上升、紫微命宮標「不算」
  await tool.selectOption('reading');
  await expect(page.locator('#trait-check')).toContainText('不算（時辰是用測驗推的）');
  await expect(dv.locator('section.master').first()).toContainText('出生時間是用測驗推的');
  // 名單上也標出來
  await tab(page, 'me');
  await expect(page.locator('#view-me .people-main', { hasText: '媽媽' })).toContainText(`時辰推測：${name}`);
  // 取消推測：回到不知道時間
  await tab(page, 'destiny');
  await tool.selectOption('hours');
  await card.getByRole('button', { name: '取消推測（回到不知道時間）' }).click();
  await expect(card.locator('.guess-now')).toHaveCount(0);
  await tool.selectOption('bazi');
  await expect(page.locator('#guess-note')).toHaveCount(0);
});

test('測驗和命盤不一樣：逐題看答案（和命盤相反、反向題矛盾），直接改那一題會重算、記住打開的地方；舊版只存分數的結果可以只補答那一項', async ({ page }) => {
  const answers = QUESTIONS.map(() => 4);
  for (const i of itemsOf('ri', 'E')) answers[i] = 1; // 企業型都很不喜歡
  for (const i of itemsOf('b5', 'E')) answers[i] = 5; // 外向性正反題都選非常像我（矛盾）
  const quiz = scoreQuiz(answers, '2026-11-29');
  const OLD = { v: 1, at: '2026-11-20', riasec: { R: 50, I: 50, A: 50, S: 50, E: 10, C: 50 }, big5: { E: 20, A: 50, C: 50, S: 50, O: 50 } };
  const MOM = { ...ME, id: 'p-00000000000000aa', name: '媽媽', fullName: '', self: false, relation: 'parent', quiz: OLD };
  await seed(page, [{ ...ME, quiz }, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  // 說中與不像在「看推算過程」裡
  await openFold(page, 'reading');
  const diff = page.locator('#tc-diff-lead');
  // 太陽獅子座說有主見、能帶頭；測驗企業型 0、外向性 50 → 不像
  await expect(diff.locator('summary')).toContainText('「有主見、能帶頭」');
  await diff.locator('summary').click();
  await expect(diff).toContainText('企業型 0：答案很一致地說不是這樣（6 題和命盤相反）');
  await expect(diff).toContainText('外向性：第 37、47 題和第 42、52 題意思相反');
  await expect(diff.locator('li.contra')).toHaveCount(4);
  // 直接改第 5 題：分數重算、這一項還是打開的
  await diff.getByRole('combobox', { name: /^第 5 題：/ }).selectOption('5');
  await expect(page.locator('#toast')).toContainText('第 5 題已改');
  await expect(page.locator('#tc-diff-lead')).toHaveJSProperty('open', true);
  await expect(page.locator('#tc-diff-lead h4').first()).toContainText('企業型 17 分');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people'))[0].quiz);
  expect(saved.answers[4]).toBe(5);
  expect(saved.riasec.E).toBe(17);
  // 舊版結果：只有分數 → 題目顯示「還沒答」，補答那一項的題目
  await page.locator('#who').selectOption({ label: '媽媽' });
  const old = page.locator('#tc-diff-lead');
  await old.locator('summary').click();
  await expect(old).toContainText('還有 6 題沒有答案');
  await old.getByRole('combobox', { name: /^第 5 題：/ }).selectOption('2');
  await expect(page.locator('#tc-diff-lead h4').first()).toContainText('已答 1／6 題');
  const mom = await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people')).find((x) => x.name === '媽媽').quiz);
  expect(mom.answers.filter((a) => a !== null)).toEqual([2]);
  expect(mom.riasec.E).toBe(10); // 這一項還沒答完：分數維持原本的
});

// 老師解盤「說法不一致」底下的「看測驗哪幾題不一樣」：要去的那一段（說中與不像）收在「看推算過程」裡。
// 修之前按鈕直接 scrollIntoView：摺疊收著時目標沒有版面，點了沒反應（12/13 把推算過程收起來後出現）
test('老師解盤的「看測驗哪幾題不一樣」：推算過程收著也帶得過去（先打開摺疊再捲）', async ({ page }) => {
  const answers = QUESTIONS.map(() => 4);
  // 親和性正向題都選很不像、反向題都選非常像，社會型都很不喜歡：命盤三家同斷的「會照顧人」被測驗否定，列進「說法不一致」
  for (const i of itemsOf('b5', 'A')) answers[i] = QUESTIONS[i].r ? 5 : 1;
  for (const i of itemsOf('ri', 'S')) answers[i] = 1;
  await seed(page, [{ ...ME, quiz: scoreQuiz(answers, '2026-11-29') }]);
  await page.goto('/');
  await tab(page, 'destiny');
  const fold = page.locator('#fold-reading');
  await expect(fold).not.toHaveAttribute('open', '');
  const syn = page.locator('#view-destiny section.master').first();
  await syn.locator('details.master-full > summary').click();
  await expect(syn.locator('.syn-conflicts')).toContainText('會照顧人');
  await syn.getByRole('button', { name: '看測驗哪幾題不一樣' }).click();
  await expect(fold).toHaveAttribute('open', '');
  await expect(page.locator('#tc-diff')).toBeInViewport();
});

test('占卜：樂透選號（今日固定、隨機一組、機率表、存紀錄）；號碼底下就寫頭獎機率，老師講這七天哪天旺、哪天要守，走勢和機率表收著；沒填生日只請人填，不亂講哪天旺', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await oracle(page, '樂透');
  const lv = page.locator('#oracle-lotto');
  // 中獎機率不收進摺疊：跟著選的彩券換
  const odds = lv.locator('#lotto-pick p.hint');
  await expect(odds).toBeVisible();
  await expect(odds).toHaveText('頭獎機率 1/13,983,816：哪一組、哪一天買都一樣。未滿 18 歲不得購買彩券。');
  // 固定 12/18（週五）：這七天是 12/18～12/24。老師說的最旺、要守，就是走勢裡最長、最短的那兩天
  const teacher = lv.locator('#lotto-master');
  await expect(teacher.locator('.sum-claim')).toHaveCount(3);
  await expect(lv.locator('ol.days li').first()).toBeHidden();
  await openFold(page, 'lotto');
  await expect(lv.locator('ol.days li')).toHaveCount(7);
  await expect(lv.locator('ol.days li').first()).toBeVisible();
  const days = await lv.locator('ol.days li').evaluateAll((els) => els.map((li) => ({ day: li.querySelector('.day-label').textContent.split('（')[0], n: Number(li.querySelector('b').textContent) })));
  const by = [...days].sort((a, b) => b.n - a.n || days.indexOf(a) - days.indexOf(b));
  const low = days.find((d) => d.n === Math.min(...days.map((x) => x.n)));
  expect(by[0].n).toBeGreaterThan(low.n);
  await expect(teacher.locator('.sum-claim').nth(0)).toContainText(by[0].day);
  await expect(teacher.locator('.sum-claim').nth(1)).toContainText(low.day);
  const first = await lv.locator('.balls').getAttribute('aria-label');
  const sub = lv.locator('#lotto-pick .sub');
  await expect(sub).toHaveText('我的今日號碼');
  await lv.getByRole('button', { name: '隨機抽一組' }).click();
  await expect(sub).toHaveText('我的隨機號碼');
  await lv.getByRole('button', { name: '今日號碼' }).click();
  await expect(sub).toHaveText('我的今日號碼');
  await expect(lv.locator('.balls')).toHaveAttribute('aria-label', first); // 今日號碼固定
  await lv.getByRole('combobox', { name: '選擇彩券' }).selectOption('dailycash');
  await expect(lv.locator('.balls .ball')).toHaveCount(5);
  await expect(odds).toContainText('頭獎機率 1/575,757：');
  await expect(lv.locator('table.compare tbody tr')).toHaveCount(3);
  await lv.getByRole('button', { name: '存到紀錄' }).click();
  await expect(page.locator('#toast')).toContainText('已存到');
  // 沒有生日：號碼照給，七天的偏財每天都一樣，不挑一天說它旺；按鈕帶去填生日
  await page.evaluate(() => localStorage.setItem('star.v1.people', '[]'));
  await page.reload();
  await oracle(page, '樂透');
  await expect(lv.locator('.balls')).toHaveCount(1);
  await expect(teacher).toHaveCount(0);
  await expect(lv.locator('ol.days')).toHaveCount(0);
  await lv.locator('#lotto-birth').getByRole('button', { name: '去填生日' }).click();
  await expect(page.locator('#view-me')).toBeVisible();
});

/** 第一次使用的生日表單填「農曆」生日（會用到延後載入的農曆函式庫） */
async function fillLunarFirstUse(page) {
  const me = page.locator('#view-me');
  await me.locator('.birth-form input[type="text"]').first().fill('我');
  await me.locator('.seg label', { hasText: '農曆生日' }).click();
  await me.locator('input[inputmode="numeric"]').fill('79');
  await me.locator('.birth-form select').nth(0).selectOption('6');
  await me.locator('.birth-form select').nth(1).selectOption('25');
  return me;
}

test.describe('送出狀態（攔截農曆函式庫的下載）', () => {
  // service worker 會先接手請求，page.route 就攔不到；這組測試關掉 service worker
  test.use({ serviceWorkers: 'block' });

  test('送出中：按鈕顯示「計算中…」並鎖住，不會重複送出', async ({ page }) => {
    let release;
    const gate = new Promise((r) => { release = r; });
    await page.route('**/vendor/lunar.js', async (route) => { await gate; await route.continue(); });
    await page.goto('/', { waitUntil: 'domcontentloaded' }); // 函式庫被卡住，不能等 networkidle
    const me = await fillLunarFirstUse(page);
    const btn = me.locator('.actions .btn.primary');
    await btn.click();
    await expect(btn).toHaveText('計算中…');
    await expect(btn).toBeDisabled();
    release();
    await expect(me.locator('.hero-title')).toHaveText('獅子座');
  });

  // 「再按一次」會不會成功看瀏覽器：Chrome 157 會重抓失敗的模組，Chrome 153 會記住失敗（CI 實測），
  // 所以這裡只驗提示與保留資料；提示裡已給「仍失敗請重新開啟 App」的退路
  test('載入失敗：提示能做什麼、已填資料保留', async ({ page }) => {
    await page.route('**/vendor/lunar.js', (route) => route.abort());
    await page.goto('/');
    const me = await fillLunarFirstUse(page);
    await me.locator('.actions .btn.primary').click();
    await expect(page.locator('#toast')).toContainText('農曆換算元件載入失敗：請確認網路後再按一次；仍失敗請重新開啟 App');
    await expect(me.locator('.birth-form input[type="text"]').first()).toHaveValue('我');
    await expect(me.locator('input[inputmode="numeric"]')).toHaveValue('79');
    await expect(me.locator('.actions .btn.primary')).toBeEnabled(); // 失敗後按鈕要恢復，才能再試
    // 瀏覽器會記「資源載入失敗」，這是本測試故意造成的
    errors = errors.filter((e) => !/Failed to load resource|lunar\.js|module script/i.test(e));
  });
});

/**
 * 給某個程式檔的匯出函式裝開關：window.__broken 設成它的名字，它就一叫就丟錯（模擬程式有 bug、算到一半出錯）。
 * 用開關不用換檔：同一次載入裡就能切換好壞，不受 WebKit「載過的檔案直接拿記憶體裡那份」影響
 */
async function breakable(page, list) {
  // 同一個檔要換好幾個函式時併成一次換：分開攔的話，後面攔的會蓋掉前面的
  for (const file of new Set(list.map(([f]) => f))) {
    await page.route(`**/js/${file}`, async (route) => {
      const res = await route.fetch();
      let body = await res.text();
      for (const [, name] of list.filter(([f]) => f === file)) {
        const src = body;
        body = src.replace(`export function ${name}(`, `export function ${name}(...a) { if (window.__broken === '${name}') throw new Error('測試用的錯誤'); return ${name}Real(...a); }\nfunction ${name}Real(`);
        expect(body, `${file} 有 ${name}`).not.toBe(src);
      }
      await route.fulfill({ response: res, body });
    });
  }
}
const breakNow = (page, name) => page.evaluate((n) => { window.__broken = n; }, name);

test.describe('算到一半出錯、檔案下載不到都說得出原因（攔截程式檔）', () => {
  // service worker 會先接手請求，page.route 就攔不到；這組測試關掉 service worker
  test.use({ serviceWorkers: 'block' });

  test('下載不到行運程式才請人檢查網路；程式算到一半出錯時照實寫出錯誤、不叫人查網路；兩種情況其他卡片都照常', async ({ page }) => {
    await seed(page);
    await page.route('**/js/core/natal-transits.js', (route) => route.abort());
    await page.goto('/');
    const hero = page.locator('#today-hero');
    const body = page.locator('#pf-today');
    await expect(hero.locator('.story-lead')).toBeVisible();
    await page.locator('#fold-today > summary').click();
    await expect(body.locator('p.warn')).toHaveText('推算過程要用的檔案下載不到。請確認網路後按「重新整理」，會自動回到這裡打開。');
    // 老師說照樣在，挑日子照常
    await expect(hero.locator('.story-lead')).toBeVisible();
    await openFold(page, 'pick');
    await expect(page.locator('#reminders ol.timeline li').first()).toBeVisible();
    // 程式載得到、但算到一半丟出錯誤（模擬程式有 bug）：以前也顯示「請確認網路」，使用者會白忙
    await page.unroute('**/js/core/natal-transits.js');
    await page.route('**/js/core/natal-transits.js', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: "export function transitPlan() { throw new Error('測試用的錯誤'); }\nexport function natalTransits() { return null; }\n",
    }));
    await page.reload();
    await openFold(page, 'today');
    // 只有行運那一張寫原因（寫得出是哪一張），其他六張照常：以前一張卡出錯，整條推算過程都換成「畫到一半出錯」
    const bad = body.locator(':scope > section.card', { has: page.getByRole('heading', { name: '你的行運', exact: true }) });
    await expect(bad.locator('p.warn')).toHaveText('你的行運這次算不出來。重新開啟 App 試試；一直這樣請截圖回報（測試用的錯誤）。');
    await expect(bad).not.toContainText('網路');
    await expect(body.locator(':scope > section.card')).toHaveCount(7);
    await expect(body.locator('p.warn')).toHaveCount(1);
    await expect(page.locator('#today-sides li').first()).toContainText('加減後');
    await expect(page.locator('#today-hours .hours .hour')).toHaveCount(13);
    await expect(hero.locator('.story-lead')).toBeVisible();
    // 今年也一樣：行運出錯，各系統怎麼看、太陽回歸盤照常
    await span(page, '今年');
    await openFold(page, 'year');
    await expect(page.locator('#pf-year p.warn')).toHaveText(/^你的行運這次算不出來。/);
    await expect(page.locator('#pf-year #today-sides')).toBeVisible();
    await expect(page.locator('#solar-return')).toContainText('回歸時刻');
    // 下載失敗是這個測試故意造成的
    errors = errors.filter((e) => !/Failed to load resource|natal-transits\.js|dynamically imported module|module script/i.test(e));
  });

  test('挑日子的擇日、提醒、農民曆算到一半出錯：哪一張寫哪一張、不叫人查網路，另外兩張照常；整頁算錯不會永遠轉圈；下載不到才請人檢查網路', async ({ page }) => {
    await seed(page);
    await breakable(page, [['core/choose-days.js', 'chooseDays'], ['core/timing.js', 'upcoming'], ['core/timing.js', 'hourGuide'], ['ui/widgets.js', 'hourTimeline']]);
    await page.addInitScript(() => { window.__broken = sessionStorage.getItem('test.broken'); });
    const breakNext = (name) => page.evaluate((n) => sessionStorage.setItem('test.broken', n), name);
    // 先測下載不到，再測算錯：WebKit 重新整理後會直接拿記憶體裡載過的檔案，順序反過來就擋不到了
    await page.route('**/js/views/pick-day.js', (route) => route.abort());
    await page.goto('/');
    const hero = page.locator('#today-hero');
    await expect(hero.locator('.story-lead')).toBeVisible();
    await page.locator('#fold-pick > summary').click();
    await expect(page.locator('#pf-pick p.warn')).toHaveText('挑日子要用的檔案下載不到。請確認網路後按「重新整理」，會自動回到這裡打開。');
    await expect(hero.locator('.story-lead')).toBeVisible();
    await page.unroute('**/js/views/pick-day.js');
    // 程式載得到、一叫就丟錯（模擬程式有 bug）。以前提醒、農民曆寫「請確認網路」，擇日整張只剩標題
    const cards = { 'choose-day': ['chooseDays', '想做的事挑哪天'], reminders: ['upcoming', '近期提醒'], almanac: ['hourTimeline', '農民曆與時辰吉凶'] };
    for (const [id, [name, title]] of Object.entries(cards)) {
      await breakNext(name);
      await page.reload();
      await openFold(page, 'pick');
      await expect(page.locator(`#${id} p.warn`)).toHaveText(`${title}這次算不出來。重新開啟 App 試試；一直這樣請截圖回報（測試用的錯誤）。`);
      for (const other of Object.keys(cards).filter((x) => x !== id)) {
        await expect(page.locator(`#${other} h2`)).toBeVisible();
        await expect(page.locator(`#${other} p.warn`), `${title}出錯時 ${other} 照常`).toHaveCount(0);
      }
    }
    // 主卡用到的程式算錯：以前永遠停在「計算運勢中…」；現在只有主卡那一塊寫原因，下面的挑日子還在
    await breakNext('hourGuide');
    await page.reload();
    const today = page.locator('#view-today');
    await expect(today.locator('p.warn')).toHaveText('這一段的運勢畫到一半出錯：按「重新整理」；還是不行就把 App 從多工畫面往上滑掉再打開。一直這樣請截圖回報（測試用的錯誤）。');
    await expect(today.locator('.skeleton')).toHaveCount(0);
    await expect(page.locator('#fold-pick > summary')).toBeVisible();
    // 下載失敗是這個測試故意造成的
    errors = errors.filter((e) => !/Failed to load resource|pick-day\.js|dynamically imported module|module script/i.test(e));
  });

  test('「這個月」「今年」的程式下載不到：只有主卡那一塊寫原因，按「重新整理」回來；網路好了再切就有', async ({ page }) => {
    await seed(page);
    await page.route('**/js/views/span-panel.js', (route) => route.abort());
    await page.goto('/');
    const tv = page.locator('#view-today');
    await expect(tv.locator('#today-hero .story-lead')).toBeVisible();
    await span(page, '這個月');
    await expect(tv.locator('.span-body p.warn')).toHaveText('這一段的運勢的檔案下載不到：確認網路後按「重新整理」。');
    await expect(tv.locator('.skeleton')).toHaveCount(0);
    // 挑日子、切換鈕還在；按「今天」看得到今天
    await expect(tv.locator('#fold-pick > summary')).toBeVisible();
    await span(page, '今天');
    await expect(tv.locator('#today-hero .story-lead')).toBeVisible();
    await span(page, '這個月');
    await page.unroute('**/js/views/span-panel.js');
    await Promise.all([page.waitForEvent('load'), tv.locator('.span-body').getByRole('button', { name: '重新整理' }).click()]);
    await span(page, '這個月');
    await expect(tv.locator('#today-hero h2')).toHaveText('這個月的運勢');
    errors = errors.filter((e) => !/Failed to load resource|span-panel\.js|dynamically imported module|module script/i.test(e));
  });

  test('星盤算到一半出錯：只有那一頁、那一張換成說明，名單和備份照樣能用——以前「我的」一出錯，今日跟著整頁空白', async ({ page }) => {
    await seed(page, [ME, MOM]);
    await breakable(page, [['core/natal.js', 'buildNatal']]);
    await page.addInitScript(() => { window.__broken = 'buildNatal'; });
    await page.goto('/');
    await expect(page.locator('#view-today p.warn')).toHaveText(/^運勢畫到一半出錯：按「重新整理」/);
    await expect(page.locator('#app-ver')).toContainText('版本');
    await tab(page, 'me');
    const me = page.locator('#view-me');
    await expect(me.locator('section.card').first()).toContainText('我的星盤畫到一半出錯');
    await expect(me.locator('section.card').first().getByRole('button', { name: '重新整理' })).toBeVisible();
    // 名單還在、改得到生日；備份匯得出來
    await expect(me.getByText('媽媽').first()).toBeVisible();
    await expect(me.getByRole('button', { name: /編輯/ }).first()).toBeEnabled();
    await me.locator('details', { hasText: '備份' }).locator('summary').first().click();
    await expect(me.getByRole('button', { name: /匯出/ }).first()).toBeEnabled();
  });

  test('「我的」畫不出來時今日照常、換人也照樣換：以前「我的」排在前面，一出錯後面的頁就停在上一個人、打開時整個 App 空白', async ({ page }) => {
    await seed(page, [ME, MOM]);
    await breakable(page, [['ui/birthform.js', 'describeRaw']]);
    await page.addInitScript(() => { window.__broken = sessionStorage.getItem('test.broken'); });
    await page.goto('/');
    const who = page.locator('#today-hero h2');
    await expect(who).toBeVisible();
    await breakNow(page, 'describeRaw');
    await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(MOM.id);
    await expect(who).toHaveText('媽媽的今天');
    expect(errors.some((e) => /測試用的錯誤/.test(e)), '錯誤照樣丟出來，不吞掉').toBe(true);
    // 一打開就出錯：「我的」換成說明，今日照常
    await page.evaluate(() => sessionStorage.setItem('test.broken', 'describeRaw'));
    await page.reload();
    await expect(who).toHaveText('媽媽的今天');
    await expect(page.locator('#app-ver')).toContainText('版本');
    await tab(page, 'me');
    await expect(page.locator('#view-me p.warn')).toHaveText('這一頁畫到一半出錯：按「重新整理」；還是不行就把 App 從多工畫面往上滑掉再打開。一直這樣請截圖回報（測試用的錯誤）。');
    errors = errors.filter((e) => !/測試用的錯誤/.test(e));
  });

  test('名單裡有一個人的資料讀不出來：寫出是誰、怎麼辦，存檔不會把原始資料洗掉，按了才刪（以前默默不見，改一個設定就永遠沒了）', async ({ page }) => {
    const bad = { ...MOM, raw: { ...MOM.raw, month: 13 } };
    await seed(page, [ME, bad]);
    await page.goto('/');
    await tab(page, 'me');
    const list = page.locator('#me-people');
    await expect(list.locator('h2')).toHaveText('名單（1）');
    await expect(list.locator('p.warn')).toHaveText('有 1 個人（媽媽）的資料讀不出來，沒有列出來。原始資料還留在這支手機裡：從備份匯入或重新加一次都可以，也請截圖回報。');
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people')).map((p) => [p.name, p.raw.month]));
    // 改一個設定就會整份存回去：讀不出來的那個人要原樣留著
    await page.locator('#view-me summary', { hasText: '顯示與動畫' }).click();
    await page.locator('#view-me .seg label', { hasText: '輕量' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
    await expect.poll(stored).toEqual([['我', 8], ['媽媽', 13]]);
    await page.reload();
    await tab(page, 'me');
    page.once('dialog', (d) => d.accept());
    await list.getByRole('button', { name: '刪掉讀不出來的' }).click();
    await expect(list.locator('p.warn')).toHaveCount(0);
    expect(await stored()).toEqual([['我', 8]]);
  });

  test('手機裡存的設定值亂掉（匯入壞掉的備份、舊版留下的）：每一頁都用預設值照樣打得開——以前彩種存到怪字，樂透和今日的推算過程整塊出錯', async ({ page }) => {
    // 會讀的設定直接從程式裡找，以後多一個設定也會測到；名單壞掉另有一條
    const keys = new Set(['settings', 'history']);
    const js = fileURLToPath(new URL('../../js/', import.meta.url));
    for (const f of await readdir(js, { recursive: true })) {
      if (f.endsWith('.js')) for (const m of (await readFile(join(js, f), 'utf8')).matchAll(/\bload\('([\w-]+)'/g)) keys.add(m[1]);
    }
    for (const k of ['people', 'profile']) keys.delete(k);
    expect(keys.size, '找得到程式會讀的設定').toBeGreaterThan(25);
    await seed(page, [ME, MOM]);
    await page.goto('/');
    for (const junk of ['"constructor"', '{"a":1}', '[null]']) {
      await page.evaluate(([ks, v]) => ks.forEach((k) => localStorage.setItem(`star.v1.${k}`, v)), [[...keys], junk]);
      await page.reload();
      await tab(page, 'today');
      await openFold(page, 'today');
      const broken = async (where) => expect(await page.locator('p.warn').filter({ hasText: /出錯|算不出來|沒有成功|打不開/ }).allTextContents(), `${where}，設定值＝${junk}`).toEqual([]);
      await broken('今天');
      await openFold(page, 'pick');
      await broken('挑日子');
      for (const [label, key] of [['這個月', 'month'], ['今年', 'year']]) {
        await span(page, label);
        await openFold(page, key);
        await broken(label);
      }
      for (const v of ['destiny', 'me']) {
        await tab(page, v);
        await settled(page, v);
        await broken(v);
      }
      for (const label of ['解惑', '塔羅', '配對', '樂透']) {
        await oracle(page, label);
        await settled(page, 'oracle');
        await broken(label);
      }
    }
  });

  test('占卜算到一半出錯：樂透、配對、塔羅、擲銅錢都寫哪裡出錯、怎麼辦——以前樂透永遠轉圈，配對和塔羅按了什麼都沒出現；修好後再按一次就有結果', async ({ page }) => {
    await seed(page, [ME, MOM]);
    await breakable(page, [['core/lotto-master.js', 'lottoMaster'], ['core/synastry.js', 'scorePair'], ['core/couple.js', 'coupleReading'], ['core/tarot-reading.js', 'readSpread'], ['core/iching-coins.js', 'tossCoins']]);
    await page.goto('/');
    await breakNow(page, 'lottoMaster');
    await oracle(page, '樂透');
    const lotto = page.locator('#oracle-lotto');
    await expect(lotto.locator('p.warn')).toHaveText('選號畫到一半出錯：按「重新整理」；還是不行就把 App 從多工畫面往上滑掉再打開。一直這樣請截圖回報（測試用的錯誤）。');
    await expect(lotto.locator('.skeleton')).toHaveCount(0);

    await breakNow(page, 'scorePair');
    await oracle(page, '配對');
    const mv = await quickMatch(page, [['我', 4], ['阿傑', 11]]);
    const result = mv.locator('.match-result');
    await expect(result.locator('p.warn')).toHaveText('配對結果算到一半出錯（測試用的錯誤）。再按一次「開始配對」；還是不行請截圖回報。');
    // 分數算得出來、老師的話算不出來：分數照樣給，只有那一張換成說明
    await breakNow(page, 'coupleReading');
    await mv.getByRole('button', { name: '開始配對' }).click();
    await expect(result.locator('.score-ring b').first()).toBeVisible();
    await expect(result.locator('.master-box p.warn')).toHaveText('老師怎麼看算到一半出錯（測試用的錯誤）。再按一次「開始配對」；還是不行請截圖回報。');
    await breakNow(page, '');
    await mv.getByRole('button', { name: '開始配對' }).click();
    await expect(result.locator('.master-verdict')).toBeVisible();

    await oracle(page, '塔羅');
    const tarot = page.locator('#oracle-tarot');
    await breakNow(page, 'readSpread');
    await tarot.getByRole('button', { name: '洗牌並抽牌' }).click();
    await expect(tarot.locator('.master-box p.warn')).toHaveText('抽到的牌畫到一半出錯（測試用的錯誤）。再按一次「洗牌並抽牌」；還是不行請截圖回報。');
    await breakNow(page, '');
    await tarot.getByRole('button', { name: '洗牌並抽牌' }).click();
    await expect(page.locator('#tarot-result .master-verdict')).toBeVisible();

    await breakNow(page, 'tossCoins');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
    await jv.getByRole('button', { name: /^手機幫我擲/ }).click();
    const stage = jv.locator('.coin-stage');
    await expect(stage.locator('p.warn')).toHaveText('擲銅錢這次沒有成功（測試用的錯誤）。再試一次；還是不行請截圖回報。');
    await breakNow(page, '');
    // 改成自己選幾個背面、成功了：剛才的說明要拿掉，不然看起來還是壞的
    await jv.getByRole('combobox', { name: '第 1 次（初爻）有幾個背面' }).selectOption('2');
    await expect(stage).toContainText('還沒擲');
    await expect(stage.locator('p.warn')).toHaveCount(0);
  });

  test('命盤的工具算到一半出錯：交叉分析的說明寫在外面看得到的卡、奇門不留只剩標題的年命卡、行事曆不會永遠「計算中…」', async ({ page }) => {
    await seed(page);
    await breakable(page, [['core/warning-focus.js', 'warningTopics'], ['core/qimen.js', 'qimenChart'], ['core/reminders.js', 'reminderEvents']]);
    await page.addInitScript(() => localStorage.setItem('star.v1.destinyTool', JSON.stringify('cross')));
    await page.goto('/');
    await settled(page, 'today');
    await breakNow(page, 'warningTopics');
    await tab(page, 'destiny');
    const warn = page.locator('#cross-warn');
    await expect(warn.locator('p.warn')).toHaveText('這一段算不出來（測試用的錯誤）：換一天再試，或按「回到今天」。');
    await openFold(page, 'cross');
    await expect(page.locator('#cross-topics'), '逐題的卡沒有內容，整塊收起來').toBeHidden();
    await breakNow(page, '');
    await page.locator('#cross-intro .cross-step button').nth(1).click();
    await expect(warn.locator('p.warn')).toHaveCount(0);
    await expect(page.locator('#cross-topics .cross-row').first()).toBeVisible();
    // 看得到之後換一天才算錯：前一天的逐題內容不能留著
    await breakNow(page, 'warningTopics');
    await page.locator('#cross-intro .cross-step button').nth(1).click();
    await expect(warn.locator('p.warn')).toHaveCount(1);
    await expect(page.locator('#cross-topics'), '前一天的逐題內容').toBeHidden();
    await breakNow(page, '');

    const pickTool = (id) => page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption(id);
    await breakNow(page, 'qimenChart');
    await pickTool('qimen');
    const out = page.locator('#view-destiny .destiny-out');
    await expect(out.locator('p.warn').first()).toHaveText('這個時間排不出來（測試用的錯誤）：換一個日期或時辰，或按「現在」。');
    await openFold(page, 'qimen');
    await expect(page.locator('#qimen-chart')).toBeVisible();
    await expect(page.locator('#qimen-life'), '沒有盤就沒有年命').toBeHidden();
    await breakNow(page, '');
    await page.locator('#qimen-when').getByRole('button', { name: '現在' }).click();
    await expect(page.locator('#qimen-life')).toBeVisible();

    await breakNow(page, 'reminderEvents');
    await pickTool('liunian');
    const ics = page.locator('#liunian-ics');
    const say = ics.locator(':scope > summary');
    await say.click();
    await expect(ics.locator('p.warn')).toHaveText('要提醒的日子這次算不出來（測試用的錯誤）：收起來再打開一次；還是不行請截圖回報。');
    await expect(ics).not.toContainText('計算中');
    await breakNow(page, '');
    await say.click();
    await say.click();
    await expect(ics.getByRole('checkbox').first()).toBeVisible();
    await expect(ics.locator('p.warn')).toHaveCount(0);
  });

  test('解惑要用的檔案下載不到：擲銅錢、看到聽到、起卦紀錄都寫清楚——以前按「手機幫我擲」沒反應、選單是空的、紀錄打開一片空白', async ({ page }) => {
    await seed(page);
    for (const f of ['core/iching-coins.js', 'core/iching.js', 'views/jiehuo-log.js']) await page.route(`**/js/${f}`, (route) => route.abort());
    await page.goto('/');
    await oracle(page, '解惑');
    const jv = page.locator('#oracle-jiehuo');
    const net = '有檔案下載不到，請確認網路後重新開啟 App。';
    await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
    await expect(jv.locator('.coin-stage p.warn')).toHaveText(net);
    await jv.getByRole('button', { name: /^手機幫我擲/ }).click();
    await expect(jv.locator('.coin-stage p.warn'), '再按還是有說明，不是沒反應').toHaveText(net);
    await jv.locator('.seg label', { hasText: '看到聽到' }).click();
    await expect(jv.locator('.omen-box p.warn')).toHaveText(net);
    await jv.locator('summary', { hasText: '起卦紀錄' }).click();
    await expect(jv.locator('details', { hasText: '起卦紀錄' }).locator('p.warn')).toHaveText(net);
    // 下載失敗是這個測試故意造成的
    errors = errors.filter((e) => !/Failed to load resource|iching(-coins)?\.js|jiehuo-log\.js|dynamically imported module|module script/i.test(e));
  });

  test('第一次打開就有檔案沒下載到：以前只剩標題列、什麼都沒說，現在 8 秒後說明怎麼辦', async ({ page }) => {
    await seed(page);
    // 最底層的一個檔案沒下載到，整組程式都不會執行
    await page.route('**/js/core/zodiac.js', (route) => route.abort());
    await page.goto('/');
    const note = page.locator('.boot-wait');
    await expect(note).toHaveCount(1);
    await expect(note, '剛打開先不說，免得正常打開也閃一下').toBeHidden();
    // 不真的等 8 秒：把那條動畫快轉到 8 秒之後
    await note.evaluate((el) => { for (const a of el.getAnimations()) a.currentTime = 8500; });
    await expect(note).toBeVisible();
    await expect(note).toContainText('還沒打開');
    await expect(note).toContainText('名單和紀錄都還在這支手機裡');
    errors = errors.filter((e) => !/Failed to load resource|zodiac\.js|module script/i.test(e));
  });

  test('命盤下載不到計算程式：請人檢查網路、不印瀏覽器的英文錯誤，也不自動重新載入（重載也下載不到，還會洗掉正在看的東西）', async ({ page }) => {
    await seed(page);
    await page.addInitScript(() => localStorage.setItem('star.v1.destinyTool', JSON.stringify('chenggu')));
    await page.route('**/js/core/chenggu.js', (route) => route.abort());
    let loads = 0;
    page.on('load', () => { loads += 1; });
    await page.goto('/');
    await tab(page, 'destiny');
    const out = page.locator('#view-destiny .destiny-out');
    await expect(out.locator('.card p.warn')).toHaveText('這個工具的檔案下載不到：確認網路後按「重新整理」。');
    await expect(out).not.toContainText(/計算失敗|畫到一半出錯|fetch|module|import/i);
    await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
    expect(loads, '不自動重新載入').toBe(1);
    // 網路回來按「重新整理」：回到同一個分頁、同一個工具
    await page.unroute('**/js/core/chenggu.js');
    await out.getByRole('button', { name: '重新整理' }).click();
    await expect(page.locator('#chenggu-master .master-verdict')).toBeVisible();
    expect(loads, '按了才重新整理一次').toBe(2);
    // 下載失敗是這個測試故意造成的
    errors = errors.filter((e) => !/Failed to load resource|chenggu\.js|dynamically imported module/i.test(e));
  });

  test('整頁載不出來（V2 驗收）：分頁的程式、選號下載不到時，一張卡說清楚、按「重新整理」就回到同一頁；以前分頁只剩一行字，連按鈕都沒有', async ({ page }) => {
    await seed(page);
    for (const [file, open, box, what, ready] of [
      ['views/oracle.js', () => tab(page, 'oracle'), '#view-oracle', '這一頁', '#oracle-jiehuo'],
      ['core/lotto-master.js', () => oracle(page, '樂透'), '#oracle-lotto', '選號', '#lotto-master .master-verdict'],
    ]) {
      const url = `**/js/${file}`;
      await page.route(url, (route) => route.abort());
      await page.goto('/');
      await open();
      const root = page.locator(box);
      await expect(root.locator('.card p.warn'), what).toHaveText(`${what}的檔案下載不到：確認網路後按「重新整理」。`);
      await expect(root.locator('.skeleton'), `${what}：不留著骨架`).toHaveCount(0);
      await page.unroute(url);
      await root.getByRole('button', { name: '重新整理' }).click();
      await expect(page.locator(ready), `${what}：重新整理後回到同一頁`).toBeVisible();
    }
    // 下載失敗是這個測試故意造成的
    errors = errors.filter((e) => !/Failed to load resource|oracle\.js|lotto-master\.js|dynamically imported module/i.test(e));
  });

  test('整頁載不出來（V2 驗收）：按過「重新整理」還是下載不到，改叫人把 App 從多工畫面滑掉重開——iPhone 會記住預先下載失敗的檔案，一直按重新整理也不會再要', async ({ page }) => {
    await seed(page);
    await page.route('**/js/core/daily.js', (route) => route.abort());
    await page.goto('/');
    const tv = page.locator('#view-today');
    await expect(tv.locator('.card p.warn')).toHaveText('運勢的檔案下載不到：確認網路後按「重新整理」。');
    await expect(tv.locator('.skeleton'), '不留著骨架').toHaveCount(0);
    await tv.getByRole('button', { name: '重新整理' }).click();
    await expect(tv.locator('.card p.warn')).toHaveText('運勢的檔案還是下載不到：確認網路後，把 App 從多工畫面往上滑掉再打開。');
    // 下載失敗是這個測試故意造成的
    errors = errors.filter((e) => !/Failed to load resource|daily\.js|dynamically imported module/i.test(e));
  });

  test('人類圖：樣式表下載不到，不畫一張散掉的圖，說得出原因和怎麼辦；網路回來按「重新整理」，回到同一頁就畫得出來', async ({ page }) => {
    await seed(page);
    await page.route('**/bodygraph.css', (route) => route.abort('internetdisconnected'));
    await page.goto('/');
    await tab(page, 'destiny');
    const dv = page.locator('#view-destiny');
    await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('humandesign');
    await expect(dv.locator('p.warn')).toHaveText('這個工具的檔案下載不到：確認網路後按「重新整理」。');
    await expect(dv.locator('#hd-figure, #hd-master')).toHaveCount(0);
    await page.unroute('**/bodygraph.css');
    await dv.getByRole('button', { name: '重新整理' }).click();
    await expect(dv.locator('#hd-master .master-verdict')).toBeVisible();
    // 樣式真的套上去：點中心的按鈕要疊在圖上，沒有樣式就會一顆顆排在圖下面
    expect(await dv.locator('.hd-hit').first().evaluate((e) => getComputedStyle(e).position)).toBe('absolute');
    // 故意讓樣式表下載失敗：瀏覽器主控台會記一筆「Failed to load resource」，只放過這一個檔案，其他錯誤照樣算
    errors = errors.filter((e) => !/Failed to load resource.*bodygraph\.css/.test(e));
  });
});

test('備份：匯出 → 清除 → 匯入，名單與紀錄都還原', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await oracle(page, '塔羅');
  await page.locator('#oracle-tarot').getByRole('button', { name: '洗牌並抽牌' }).click();
  await tab(page, 'me');
  const me = page.locator('#view-me');
  await me.locator('summary', { hasText: '備份與隱私' }).click();
  await me.getByRole('button', { name: '匯出備份檔' }).click();
  const link = page.locator('#sheet a[download]');
  await expect(link).toBeVisible();
  const backup = await page.evaluate(async (u) => (await fetch(u)).text(), await link.getAttribute('href'));
  const data = JSON.parse(backup);
  expect(data.app).toBe('star');
  expect(data.people).toHaveLength(1);
  expect(data.history).toHaveLength(1);
  await page.click('#sheet-close');

  page.once('dialog', (d) => d.accept());
  await me.getByRole('button', { name: '清除這支手機上的全部資料' }).click();
  await expect(me.getByRole('heading', { name: '輸入你的生日' })).toBeVisible();
  await me.locator('summary', { hasText: '備份與隱私' }).click();
  await me.locator('input[type="file"]').setInputFiles({ name: 'star-backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await me.getByRole('button', { name: '合併（保留手機上的）' }).click();
  await expect(page.getByRole('dialog', { name: '匯入結果' })).toContainText('已匯入：名單 1 人、紀錄 1 筆');
  await expect(me.locator('ul.people li')).toHaveCount(1);
});

/** 備份檔的內容（和 App 匯出的格式一樣） */
const backupOf = (people, extra = {}) => JSON.stringify({
  app: 'star', schema: 1, exportedAt: '2026-11-24T12:00:00.000Z', appVer: '2026.11.24-01', people, history: [], settings: { activeId: people[0].id }, prefs: {}, ...extra,
});

/**
 * 用 deflate 壓縮的 zip：iPhone「檔案」App 的「壓縮」、Windows、Mac 做出來的都是這種（App 自己匯出的牌組 zip 沒有壓縮）。
 * 檔名用 UTF-8（旗標 0x0800）。
 */
function deflateZip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const raw = Buffer.from(data);
    const comp = deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    parts.push(local, nameBytes, comp);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(comp.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += 30 + nameBytes.length + comp.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

/** 用程式畫一張牌圖（不用網路上的圖），回傳 PNG 的位元組 */
const drawCard = async (page, color) => Buffer.from(await page.evaluate((fill) => {
  const c = document.createElement('canvas');
  c.width = 300;
  c.height = 500;
  const g = c.getContext('2d');
  g.fillStyle = fill;
  g.fillRect(0, 0, 300, 500);
  return c.toDataURL('image/png').split(',')[1];
}, color), 'base64');

const PREF_KEYS_SHOWN = ['dayLog', 'fsHouse', 'srPlaces', 'shareAnon', 'tarotDailyNotes'];
const readPrefs = (page) => page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(`star.v1.${k}`)])), PREF_KEYS_SHOWN);

test('準度紀錄：今日只問一次昨天過得怎麼樣，不寫昨天 App 說了什麼；按錯能改、存不進去要講；看別人不問；「我的」看得到天數，能改能刪', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00:00+08:00'));
  await seed(page, [ME, MOM]);
  await page.goto('/');
  const ask = page.locator('#today-log');
  await expect(ask.getByRole('heading', { name: '昨天過得怎麼樣？' })).toBeVisible();
  // 跨月也要問對天；看得到昨天 App 說什麼的話，打的分數會往那邊靠
  await expect(ask).toContainText('11/30（一）那一天');
  await expect(ask).not.toContainText(/大吉|小吉|宜守|指數|分/);
  await ask.getByRole('button', { name: '不順', exact: true }).click();
  await expect(ask).toContainText('記好了：昨天「不順」。已經記 1 天，滿 30 天開始對照。');
  await ask.getByRole('button', { name: '按錯了，改一下' }).click();
  await expect(ask.getByRole('button', { name: '不順', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await ask.getByRole('button', { name: '順', exact: true }).click();
  await expect(ask).toContainText('記好了：昨天「順」。已經記 1 天');
  const stored = () => page.evaluate(() => localStorage.getItem('star.v1.dayLog'));
  expect(JSON.parse(await stored())).toEqual({ [`2026-11-30|${ME.id}`]: 1 });

  // 在「我的」改了昨天那筆，今日的卡跟著變：兩頁寫的不能不一樣
  await tab(page, 'me');
  const box = page.locator('#view-me details:has(> #me-log)');
  await box.locator('#me-log').click();
  await box.getByRole('button', { name: '不順', exact: true }).click();
  await expect(box).toContainText('順 0 天、普通 0 天、不順 1 天。');
  await tab(page, 'today');
  await expect(ask).toContainText('記好了：昨天「不順」。');

  // 記過就不再問；「我的」看得到記了幾天，昨天那筆可以改
  await page.goto('/');
  await expect(page.locator('#today-hero')).toBeVisible();
  await settled(page, 'today');
  await expect(ask).toHaveCount(0);
  await tab(page, 'me');
  await box.locator('#me-log').click();
  await expect(box).toContainText('已經記 1 天，滿 30 天開始對照。 順 0 天、普通 0 天、不順 1 天。');
  await box.getByRole('button', { name: '普通', exact: true }).click();
  await expect(box).toContainText('順 0 天、普通 1 天、不順 0 天。');
  page.once('dialog', (d) => d.accept());
  await box.getByRole('button', { name: '刪掉準度紀錄' }).click();
  await expect(box).toContainText('已經記 0 天');
  await expect(box.getByRole('button', { name: '刪掉準度紀錄' })).toHaveCount(0);
  expect(await stored()).toBe('{}');

  // 看的是媽媽：順不順是自己過的感覺，不替別人記
  await page.goto('/');
  await expect(ask).toBeVisible();
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  await who.selectOption(MOM.id);
  await expect(page.locator('#today-hero h2')).toHaveText('媽媽的今天');
  await settled(page, 'today');
  await expect(ask).toHaveCount(0);
  await who.selectOption(ME.id);

  // 手機不讓存：要講，不能看起來像記好了
  await expect(ask).toBeVisible();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('滿了', 'QuotaExceededError'); }; });
  await ask.getByRole('button', { name: '普通', exact: true }).click();
  await expect(ask.getByRole('alert')).toContainText('沒有存成功');
  await expect(ask).not.toContainText('記好了');
});

test('準度紀錄滿 30 天：對照結果寫 App 說順、說守的日子你過得怎麼樣，附錯開日期的對照；看不出來照實寫、不排誰比較準；改了昨天那筆照樣重畫', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.clock.setFixedTime(new Date('2027-03-02T09:00:00+08:00'));
  // 虛構的王小明：60 天都照 App 說的過（說順就順、說守就不順），看得出「對得上」；三種各幾天直接用同一份判法數
  const input = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5654, lat: 25.033 }, fold: null };
  const today = { y: 2027, m: 3, d: 2 };
  const [bazi, natal] = [buildBazi(input, { gender: '男', today }), buildNatal(input)];
  const dirs = Array.from({ length: 60 }, (_, i) => addDays(today, -i - 1)).map((date) => ({ date, dir: verdictOfDay(date, { bazi, natal }).dir }));
  const n = (dir) => dirs.filter((x) => x.dir === dir).length;
  const put = (list) => page.evaluate((v) => localStorage.setItem('star.v1.dayLog', JSON.stringify(v)), Object.fromEntries(list.map(({ date, v }) => [`${isoDate(date)}|${ME.id}`, v])));
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await put(dirs.slice(1).map(({ date, dir }) => ({ date, v: { good: 1, flat: 0, bad: -1 }[dir] })));
  // 運勢記完第 60 天：說對照結果在哪裡
  await page.reload();
  const ask = page.locator('#today-log');
  await ask.getByRole('button', { name: { good: '順', flat: '普通', bad: '不順' }[dirs[0].dir], exact: true }).click();
  await expect(ask).toContainText('已經記 60 天。對照結果在「我的 → 準度紀錄」。');
  await tab(page, 'me');
  const box = page.locator('#view-me details:has(> #me-log)');
  await box.locator('#me-log').click();
  const check = box.locator('#log-check');
  await expect(check.getByRole('heading')).toHaveText('對照結果（前 60 天）');
  await expect(check.locator('.gold')).toHaveText('對得上：這 60 天裡，App 說順的日子你過得比較順。把日期往前、往後錯開，再對 1,000 次，只有 1% 也對得這麼好，不像碰巧。');
  await expect(check.locator('tbody tr')).toHaveText([`順、偏順（${n('good')} 天）${n('good')}00`, `平（${n('flat')} 天）0${n('flat')}0`, `偏守、守（${n('bad')} 天）00${n('bad')}`]);
  await expect(check.locator('ul.reasons > li')).toHaveText([/^八字（.+）：說順的 \d+ 天，你順 \d+ 天；說守的 \d+ 天，你順 \d+ 天。錯開再對，\d+% 也對得這麼好。$/, /^占星（.+）：說順的 \d+ 天/]);
  await expect(check).toContainText('滿 90 天再對一次。');
  expect(await page.evaluate(() => document.documentElement.scrollWidth), '沒有左右捲動').toBeLessThanOrEqual(390);
  // 改了昨天那筆：整塊重畫，結果跟著換
  await box.getByRole('button', { name: { good: '不順', flat: '順', bad: '順' }[dirs[0].dir], exact: true }).click();
  await expect(check.locator('tbody')).not.toContainText(`（${n(dirs[0].dir)} 天）${{ good: `${n('good')}00`, flat: `0${n('flat')}0`, bad: `00${n('bad')}` }[dirs[0].dir]}`);
  await expect(check.getByRole('heading')).toHaveText('對照結果（前 60 天）');

  // 和 App 說的沒有關係（順、不順輪流）：寫看不出來，不說準也不說不準
  await put(dirs.slice(0, 40).map(({ date }, i) => ({ date, v: i % 2 ? -1 : 1 })));
  await page.reload();
  await tab(page, 'me');
  await box.locator('#me-log').click();
  await expect(check.getByRole('heading')).toHaveText('對照結果（前 30 天）');
  await expect(check.locator('p').first()).toHaveText(/^還看不出來準不準：把日期往前、往後錯開，再對 1,000 次，有 \d+% 也對得這麼好。$/);
  // 一直都記「普通」：說還缺什麼，不硬湊一個結果
  await put(dirs.slice(0, 31).map(({ date }) => ({ date, v: 0 })));
  await page.reload();
  await tab(page, 'me');
  await box.locator('#me-log').click();
  await expect(check).toContainText('這 30 天裡要有過得順、也有不順的日子才比得出來。滿 60 天再對一次。');
  await expect(check.locator('table')).toHaveCount(0);
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url)), '不可連到其他網站').toEqual([]);
});

test('備份：換手機——舊手機匯出備份檔和牌組 zip，新手機（全新的瀏覽器）匯入後名單、紀錄、各工具的選擇、牌圖都在', async ({ page, browser, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await seed(page, [ME, MOM]);
  // 各工具的選擇：宅盤、媽媽的回歸盤地點、分享時匿名、塔羅今日一張的心得（以前都不在備份檔裡，換手機要重設）
  await page.addInitScript(([me, mom]) => {
    if (localStorage.getItem('star.v1.fsHouse')) return;
    localStorage.setItem('star.v1.fsHouse', JSON.stringify({ sit: '子', year: 2005, deg: 2.5 }));
    localStorage.setItem('star.v1.srPlaces', JSON.stringify({ [mom]: 'tokyo' }));
    localStorage.setItem('star.v1.shareAnon', 'true');
    localStorage.setItem('star.v1.tarotDailyNotes', JSON.stringify({ [`2026-11-25|${me}`]: '先把手上的事做完' }));
  }, [ME.id, MOM.id]);
  await page.goto('/');
  // 舊手機：記一次昨天過得怎麼樣（準度紀錄）、抽一次塔羅（一筆紀錄）、換一張自訂牌圖
  await page.locator('#today-log').getByRole('button', { name: '順', exact: true }).click();
  await expect(page.locator('#today-log')).toContainText('記好了');
  await oracle(page, '塔羅');
  const tv = page.locator('#oracle-tarot');
  await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
  await tv.locator('summary', { hasText: '牌組：' }).click();
  await tv.locator('input[type="file"][multiple]').setInputFiles({ name: '權杖三.png', mimeType: 'image/png', buffer: await drawCard(page, '#d94f8a') });
  await expect(tv.locator('p[role="status"]', { hasText: /^已匯入/ })).toHaveText('已匯入 1 張');
  const oldPrefs = await readPrefs(page);

  await tab(page, 'me');
  const me = page.locator('#view-me');
  await me.locator('#me-backup').click();
  // 牌圖太大不放進備份檔：有自訂牌圖時要提醒另外匯出，按鈕就在旁邊
  await expect(me.getByText(/^自訂塔羅牌圖 1 張比較大，不放進備份檔/)).toBeVisible();
  await me.getByRole('button', { name: '匯出備份檔' }).click();
  const link = page.locator('#sheet a[download]');
  await expect(link).toHaveAttribute('download', 'star-backup-20261125-1000.json');
  await expect(page.locator('#sheet')).toContainText('名單 2 人、紀錄 1 筆、工具設定 5 項');
  const backup = await page.evaluate(async (u) => (await fetch(u)).text(), await link.getAttribute('href'));
  expect(Object.keys(JSON.parse(backup).prefs).sort()).toEqual([...PREF_KEYS_SHOWN].sort());
  await page.click('#sheet-close');
  await me.getByRole('button', { name: '匯出牌組（zip）' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#sheet a[download]').click()]);
  const deckZip = await readFile(await download.path());
  await page.click('#sheet-close');

  // 新手機：全新的瀏覽器（沒有任何資料）
  const phone = await browser.newContext({ ...devices['iPhone 13'], baseURL, locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
  const p2 = await phone.newPage();
  // 和 beforeEach 對主頁面做的一樣：CSP 擋下什麼都印出來（第二支手機不會自動套用）
  await p2.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP 擋下：${e.effectiveDirective || e.violatedDirective} ${e.blockedURI} ${e.sample || ''} ${e.sourceFile || ''}:${e.lineNumber || ''}`));
  });
  // 新手機的錯誤另外收、在關掉之前檢查：關掉時 Playwright 會先截一張圖備用，截圖時塞進頁面的 <style>
  // 會被網站的 CSP 擋下，WebKit 把這件事印成錯誤（不是 App 的問題）
  const errors2 = [];
  p2.on('pageerror', (e) => errors2.push(`pageerror: ${e.message}`));
  p2.on('console', (m) => { if (m.type() === 'error') errors2.push(`console: ${m.text()}`); });
  p2.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await p2.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await p2.goto('/');
  const me2 = p2.locator('#view-me');
  await expect(me2.getByRole('heading', { name: '輸入你的生日' })).toBeVisible();
  await me2.locator('#me-backup').click();
  // 從通訊軟體存下來的檔常常沒有副檔名：一樣認得出是備份檔
  await me2.locator('input[type="file"]').setInputFiles({ name: 'star-backup', mimeType: 'application/octet-stream', buffer: Buffer.from(backup) });
  const box = me2.locator('.import-box');
  await expect(box).toContainText('2026/11/25 10:00 匯出・名單 2 人・紀錄 1 筆・工具設定 5 項');
  await expect(box).toContainText('名單：我、媽媽');
  await box.getByRole('button', { name: '合併（保留手機上的）' }).click();
  const result = p2.getByRole('dialog', { name: '匯入結果' });
  await expect(result).toContainText('已匯入：名單 2 人、紀錄 1 筆、工具設定 5 項');
  await result.getByRole('button', { name: '好' }).click();
  await expect(me2.locator('ul.people li')).toHaveCount(2);
  expect(await readPrefs(p2), '各工具的選擇和舊手機一樣').toEqual(oldPrefs);

  // 牌組 zip 在「我的」也能匯入（不用先找到塔羅頁）
  await me2.locator('#me-backup').click();
  await me2.locator('input[type="file"]').setInputFiles({ name: 'star-tarot-deck-2026-11-25.zip', mimeType: 'application/zip', buffer: deckZip });
  await expect(box).toContainText('塔羅牌圖 1 張');
  await box.getByRole('button', { name: '匯入牌圖（1 張）' }).click();
  await expect(result).toContainText('牌圖已匯入 1 張');
  await result.getByRole('button', { name: '好' }).click();
  await oracle(p2, '塔羅');
  await expect(p2.locator('#oracle-tarot .daily-tarot .ta-face.custom .ta-name')).toHaveText('權杖三');
  expect(errors2, '新手機不應有執行期錯誤').toEqual([]);
  await phone.close();
  // 全部在手機裡處理：沒有對外請求、沒有送出資料
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url))).toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
});

test('備份：被轉成 UTF-16、沒有副檔名、壓縮成 zip 的備份檔照樣匯得進來；照片、網頁、只傳到一半的檔說得出原因，手機上的資料不變', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  const box = me.locator('.import-box');
  // 匯入成功後「我的」整頁重畫、這一段會收起來：收起來就先打開
  const pick = async (file) => {
    if (!(await me.locator('details:has(#me-backup)').evaluate((d) => d.open))) await me.locator('#me-backup').click();
    await me.locator('input[type="file"]').setInputFiles(file);
  };
  const json = backupOf([ME, MOM]);
  const bad = [
    [{ name: 'IMG_2041.HEIC', mimeType: 'image/heic', buffer: Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(16)]) }, '你選的是照片，不是備份檔'],
    [{ name: 'star-backup.json', mimeType: 'application/json', buffer: Buffer.from(json.slice(0, Math.floor(json.length / 2))) }, '備份檔不完整，只有前面一段'],
    [{ name: 'star-backup.json', mimeType: 'text/html', buffer: Buffer.from('<!DOCTYPE html><html><body>Not Found</body></html>') }, '這是網頁檔，不是備份檔'],
    [{ name: 'star-backup.json', mimeType: 'application/json', buffer: Buffer.alloc(0) }, '這個檔案是空的'],
    [{ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"title":"購物清單","items":["牛奶"]}') }, '這不是星命玄境的備份檔'],
  ];
  for (const [file, text] of bad) {
    await pick(file);
    await expect(box.getByRole('alert')).toContainText(text);
    await box.getByRole('button', { name: '知道了' }).click();
    await expect(box).toBeHidden();
  }
  // Windows 記事本另存成 Unicode、從通訊軟體存下來沒有副檔名（還帶 BOM）、在 Mac 壓縮成 zip（多一個 __MACOSX 資料夾）
  const ok = [
    { name: 'star-backup.txt', mimeType: 'text/plain', buffer: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(json, 'utf16le')]) },
    { name: 'star-backup', mimeType: 'application/octet-stream', buffer: Buffer.from(`﻿${json}`) },
    { name: 'star-backup.zip', mimeType: 'application/zip', buffer: deflateZip([{ name: '__MACOSX/._star-backup.json', data: Buffer.from([0, 5, 22, 7]) }, { name: 'star-backup.json', data: Buffer.from(json) }]) },
  ];
  for (const file of ok) {
    await pick(file);
    await expect(box).toContainText('名單 2 人・紀錄 0 筆');
    await expect(box).toContainText('合併：新增名單 1 人、紀錄 0 筆；1 人手機上已經有（我），保留手機上的。');
    await box.getByRole('button', { name: '取消' }).click();
  }
  // 上面都只是看看：手機上的資料一筆都沒動
  await expect(me.locator('ul.people li')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.people')).map((p) => p.name))).toEqual(['我']);
  // 真的匯入壓縮檔；同一個檔再匯入一次不會多出重複的人
  await pick(ok[2]);
  await box.getByRole('button', { name: '合併（保留手機上的）' }).click();
  const result = page.getByRole('dialog', { name: '匯入結果' });
  await expect(result).toContainText('已匯入：名單 1 人、紀錄 0 筆；1 人手機上已經有，保留手機上的');
  await result.getByRole('button', { name: '好' }).click();
  await expect(me.locator('ul.people li')).toHaveCount(2);
  await pick(ok[2]);
  await expect(box).toContainText('合併：新增名單 0 人、紀錄 0 筆；2 人手機上已經有（我、媽媽），保留手機上的。');
});

test('備份：手機空間不足寫不進去時什麼都不改，說清楚要怎麼做（不會先說「已匯入」）', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'me');
  const me = page.locator('#view-me');
  // 模擬空間不足：名單變大（多了媽媽）寫不進去；寫回原本那份可以
  await page.evaluate((momId) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, value) {
      if (key === 'star.v1.people' && String(value).includes(momId)) throw new DOMException('空間不足', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  }, MOM.id);
  await me.locator('#me-backup').click();
  await me.locator('input[type="file"]').setInputFiles({ name: 'star-backup.json', mimeType: 'application/json', buffer: Buffer.from(backupOf([ME, MOM], { prefs: { shareAnon: true } })) });
  await me.getByRole('button', { name: '合併（保留手機上的）' }).click();
  const result = page.getByRole('dialog', { name: '匯入結果' });
  await expect(result.getByRole('alert')).toContainText('這次什麼都沒有匯入，手機上原本的資料沒有變');
  await expect(result).not.toContainText('已匯入');
  await expect(page.locator('#toast')).toBeHidden();
  await result.getByRole('button', { name: '好' }).click();
  await expect(me.locator('ul.people li')).toHaveCount(1);
  expect(await page.evaluate(() => [JSON.parse(localStorage.getItem('star.v1.people')).length, localStorage.getItem('star.v1.shareAnon')])).toEqual([1, null]);
});

test('塔羅：匯入牌圖可以直接選牌組 zip（壓縮過、放在資料夾裡也行）；選到備份檔會說要去哪裡匯入', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  await oracle(page, '塔羅');
  const tv = page.locator('#oracle-tarot');
  await tv.locator('summary', { hasText: '牌組：' }).click();
  // Mac 壓縮的 zip 會多 __MACOSX 資料夾，裡面的 ._權杖三.png 看起來像牌圖、其實不是圖：要略過，不能算成讀不進來的牌
  const zip = deflateZip([
    { name: 'deck/權杖三.png', data: await drawCard(page, '#3a7bd5') },
    { name: 'deck/.DS_Store', data: Buffer.from('junk') },
    { name: '__MACOSX/deck/._權杖三.png', data: Buffer.from([0, 5, 22, 7, 0, 2, 0, 0]) },
  ]);
  await tv.locator('input[type="file"][multiple]').setInputFiles([
    { name: 'my-deck.zip', mimeType: 'application/zip', buffer: zip },
    { name: 'star-backup.json', mimeType: 'application/json', buffer: Buffer.from(backupOf([ME])) },
  ]);
  await expect(tv.locator('p[role="status"]', { hasText: /^已匯入/ })).toHaveText('已匯入 1 張；star-backup.json 是備份檔（名單、紀錄），請到「我的 → 備份與隱私 → 匯入備份檔」匯入');
  await expect(tv.locator('.daily-tarot .ta-face.custom .ta-name')).toHaveText('權杖三');
});

test('隱私：所有請求都在同網域、沒有送出任何資料，網址不含生日', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method(), post: r.postData() }));
  await seed(page);
  await page.goto('/');
  await expect(page.locator('#today-hero')).toBeVisible();
  // 運勢的三段和挑日子：用到才下載的程式也都從同網域來
  await openFold(page, 'today');
  await openFold(page, 'pick');
  for (const [label, key] of [['這個月', 'month'], ['今年', 'year']]) {
    await span(page, label);
    await openFold(page, key);
  }
  for (const view of ['destiny', 'oracle', 'me']) {
    await tab(page, view);
    await settled(page, view);
  }
  await oracle(page, '樂透');
  await expect(page.locator('#oracle-lotto .balls')).toBeVisible();
  await tab(page, 'destiny');
  const tool = page.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('ziwei');
  await openFold(page, 'ziwei');
  await expect(page.locator('.ziwei-grid')).toBeVisible();
  await tool.selectOption('name');
  await openFold(page, 'name');
  await expect(page.locator('.grids')).toBeVisible();
  const foreign = requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url));
  expect(foreign, '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
  expect(requests.filter((r) => /1990|0815|06(%3A|:)20/.test(r.url)), '網址不可帶生日').toEqual([]);
});

// V2 L6：E2E 的請求一律在整個瀏覽器（context）監聽。只聽單一頁面的話，彈出視窗、service worker 發的請求收不到——
// 那兩種剛好是 CSP 管不到或容易漏看的地方（window.open 是整頁換過去）。App 不准新增 window.open（floor-guard 擋），
// 這裡是測試自己開一個同網站的視窗，確認監聽收得到。
test('隱私守門（V2 L6）：彈出視窗發出的請求，在整個瀏覽器層的監聽也收得到', async ({ page }) => {
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await page.waitForLoadState('load');
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => { window.open('/version.json?l6=popup'); }),
  ]);
  await popup.waitForLoadState();
  // service worker 接手時同一個網址會記到兩次（頁面一次、service worker 去抓一次），所以只看有沒有收到
  expect(urls.some((u) => u.endsWith('/version.json?l6=popup')), '彈出視窗的請求要收得到').toBe(true);
  await popup.close();
});

// 不用 context.setOffline：CI 的 WebKit 在模擬離線後重新整理直接失敗（WebKit encountered an internal error），
// 分不出是 App 還是模擬本身的問題。改成真的把網站關掉：請求一律連不上，只能靠 service worker 的快取，跟手機沒訊號一樣。
test('離線：載入過一次後，連不上網站也能開啟並計算', async ({ page }) => {
  const server = await startServer();
  try {
    await seed(page);
    await page.goto(server.url);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  } finally {
    await server.stop();
  }
  await page.reload();
  await expect(page.locator('#today-hero .verdict b')).toHaveText(/^(順|偏順|平|偏守|守)$/);
  // 推算過程打開才下載畫卡的程式（today-process.js）：離線也要打得開（service worker 有存）
  await openFold(page, 'today');
  await expect(page.locator('#today-hours .hours .hour')).toHaveCount(13);
  // 這個月、今年切過去才下載（要排紫微）
  for (const label of ['這個月', '今年']) {
    await span(page, label);
    await expect(page.locator('#today-hero h2')).toHaveText(`${label}的運勢`);
  }
  await openFold(page, 'pick'); // 農民曆（農曆函式庫）也要能離線算
  await expect(page.locator('#almanac .chip-row.yi .chip').first()).toBeVisible();
  await tab(page, 'destiny');
  const tool = page.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('ziwei');
  await expect(page.locator('.ziwei-grid .palace')).toHaveCount(12);
  await tool.selectOption('name'); // 康熙筆畫資料也要能離線載入
  await expect(page.locator('.grids .grid-cell')).toHaveCount(5);
  // 檢查新版的 version.json 刻意不快取：連不上時瀏覽器會記一筆載入失敗，App 照常使用、不提示
  errors = errors.filter((e) => !/version\.json/.test(e));
});

// ── 換版（2026-12-08 使用者回報：每次更新後，命盤顯示「Indirectly exported binding name 'PILLAR_THEME' is not found」，
// 頁底版本還是舊的）。原因：新版 service worker 接手了開著的舊頁面卻沒有重新載入，舊頁面之後才載入的檔案是新版，
// 對上記憶體裡一開始就載入的舊版檔案就壞了；而且舊寫法會在背景把網站上的新檔寫進舊版的快取，同一版的快取也混到新檔。
// 下面把網站複製一份到暫存資料夾，改出「新版」，看手機上的頁面怎麼換版。
// SITE_DIR：CI 測的是去掉註解、真的要上線的那一份（playwright.config.js 的伺服器讀同一個設定）
const SITE = resolve(fileURLToPath(new URL('../../', import.meta.url)), process.env.SITE_DIR || '.');
const V2 = '2099.01.01-1';
/** 網站複製一份（不含 22MB 的掌紋辨識模型，換版測試用不到） */
async function siteCopy() {
  const dir = await mkdtemp(join(tmpdir(), 'star-site-'));
  for (const f of ['index.html', 'sw.js', 'version.json', 'manifest.webmanifest']) await cp(join(SITE, f), join(dir, f));
  for (const d of ['css', 'js', 'icons']) await cp(join(SITE, d), join(dir, d), { recursive: true });
  await cp(join(SITE, 'vendor'), join(dir, 'vendor'), { recursive: true, filter: (src) => !src.includes(`${sep}mediapipe`) });
  return dir;
}
const editSite = async (dir, file, fn) => writeFile(join(dir, file), fn(await readFile(join(dir, file), 'utf8')));
/** 「新版」的命盤（用到才載入）要用到新版 version.js（一開始就載入）才有的東西：舊頁面載到新版命盤就會出錯，和使用者遇到的一樣 */
async function deployV2(dir, v1, { sw, versionJs = true }) {
  if (versionJs) await editSite(dir, 'js/version.js', (s) => `${s.replace(v1, V2)}\nexport const ONLY_IN_V2 = true;\n`);
  await editSite(dir, 'js/views/destiny.js', (s) => `${s}\nexport { ONLY_IN_V2 } from '../version.js';\n`);
  await editSite(dir, 'version.json', (s) => s.replace(v1, V2));
  // 去掉註解的那一份沒有空白、字串變成雙引號，兩種寫法都要換；沒換到就是測試自己壞了，直接講
  if (sw) {
    await editSite(dir, 'sw.js', (s) => {
      const out = s.replace(`const VERSION = '${v1}'`, `const VERSION = '${V2}'`).replace(`const VERSION="${v1}"`, `const VERSION="${V2}"`);
      if (out === s) throw new Error('sw.js 裡找不到版本號，換版測試沒辦法改出新版');
      return out;
    });
  }
}
/** 打開網站並等 service worker 接手這一頁（跟手機上第二次打開一樣：檔案都從快取來），回傳目前的版本 */
async function openControlled(page, url) {
  await seed(page);
  await page.goto(url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const v1 = (await page.locator('#app-ver').textContent()).replace('星命玄境　版本 ', '');
  expect(v1).not.toBe(V2);
  // 畫完才開始換版：WebKit 在兩版交接的那一刻，舊頁面剛好要的檔案不經過 service worker 直接打到網站（v/舊版/… 網站上沒有）得到 404。
  // 手機上看不到（這一頁馬上就重新載入），在這裡卻會被當成 App 的執行期錯誤，偶發紅燈（2026-12-28 加隨機延遲 90 次紅 6 次）
  await settled(page, 'today');
  return v1;
}

/**
 * 叫瀏覽器去檢查 sw.js（跟瀏覽器自己隔一段時間去檢查一樣），不等結果——換版成不成功看後面的檢查。
 * Chromium 在頁面最後一次要檔案後約 1 秒會自己檢查一次；那次還沒做完時再叫，會併進那一次、不另外檢查，剛好撞上就一直停在舊版
 * （2026-12-28 CI 重試也紅；本機把時間點對上，下面兩種各 4 次全停在舊版。WebKit 不會併）。所以：
 * 正在裝（部署到一半，抓到舊的 version.js，等一下就失敗）的，等它收場再叫；併進「抓到的 sw.js 還沒換」那一次的，再叫一次。
 * 錯誤一定要接住：WebKit 是由頁面自己去抓 sw.js，新版接手後頁面會重新載入，還在路上的那次抓取被取消，
 * 這個 promise 就以「Script …/sw.js load failed」失敗；沒接住會被當成 App 的執行期錯誤，測試偶發紅燈
 * （2026-12-08 CI 與本機完整 E2E 各一次）。App 自己的檢查（update.js、app.js 的 register）本來就有接住。
 */
const nudgeUpdate = (page) => page.evaluate(() => {
  (async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const busy = reg.installing;
    if (busy) await new Promise((r) => { busy.addEventListener('statechange', r, { once: true }); });
    for (let i = 0; i < 3 && !reg.installing && !reg.waiting; i += 1) await reg.update();
  })().catch(() => { /* 頁面重新載入取消了這次抓取：見上面說明 */ });
});

/**
 * 這一頁載入過的程式裡，網址沒帶 v/版本~打開的時間/ 的。iPhone 的 Safari 重新載入時，上一頁預先載入過的同網址程式會直接從記憶體拿、
 * 不經過 service worker（2026-12-08 WebKit 實測），所以 service worker 給的頁面每個程式網址都要帶版本。
 */
async function unversionedScripts(page, ver) {
  const urls = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name)
    .filter((u) => /\.m?js$/.test(new URL(u).pathname) && !new URL(u).pathname.endsWith('/sw.js')));
  expect(urls.length, '至少要載入 20 個程式才算有檢查到').toBeGreaterThan(20);
  return urls.filter((u) => !new URL(u).pathname.includes(`/v/${ver}~`));
}

test('換版：新版 service worker 接手時，開著的舊頁面自動重新載入成新版，命盤不會混到兩版的檔案', async ({ page }) => {
  const dir = await siteCopy();
  const server = await startServer(dir);
  try {
    const v1 = await openControlled(page, server.url);
    expect(await unversionedScripts(page, v1), '程式網址要帶這一版的資料夾').toEqual([]);
    await deployV2(dir, v1, { sw: true });
    // 瀏覽器自己發現 sw.js 變了（打開 App 時、或隔一段時間）：不經過 App 的版本檢查，新版直接接手這一頁
    await nudgeUpdate(page);
    await expect(page.locator('#app-ver')).toHaveText(`星命玄境　版本 ${V2}`);
    // 重新載入後的每個程式都是新版的網址：模組裡的相對 import 也要跟著帶版本（service worker 要用請求的網址回應）
    expect(await unversionedScripts(page, V2), '重新載入後還有沒帶新版資料夾的程式').toEqual([]);
    await tab(page, 'destiny');
    await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
    await expect(page.locator('#view-destiny')).not.toContainText(/計算失敗|畫到一半出錯|載入失敗|App 剛更新/);
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test('換版：service worker 還沒換版前，網站上的新檔案不會混進舊版的快取（同一頁的檔案永遠是同一版）', async ({ page }) => {
  const dir = await siteCopy();
  const server = await startServer(dir);
  try {
    const v1 = await openControlled(page, server.url);
    // 網站上已經是新版的檔案，sw.js 卻還沒換（部署到一半、或瀏覽器還沒檢查到）
    await deployV2(dir, v1, { sw: false });
    await editSite(dir, 'version.json', (s) => s.replace(V2, v1)); // 不讓 App 的版本檢查先去更新，只看快取本身
    await page.reload();
    await expect(page.locator('#today-hero')).toBeVisible();
    // 舊寫法：回快取裡的檔案，同時在背景抓網站上的新檔寫回同一個快取。給它 2 秒，寫進去了就提早結束
    const polluted = await page.evaluate(async ([ver, next]) => {
      for (let i = 0; i < 20; i += 1) {
        const text = await caches.open(ver).then((c) => c.match('./js/version.js')).then((r) => r.text());
        if (text.includes(next)) return true;
        await new Promise((r) => { setTimeout(r, 100); });
      }
      return false;
    }, [v1, V2]);
    expect(polluted, '舊版的快取被寫進新版的 version.js').toBe(false);
    await page.reload();
    await expect(page.locator('#app-ver')).toHaveText(`星命玄境　版本 ${v1}`);
    await tab(page, 'destiny');
    await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test('換版：網站部署到一半（sw.js 已是新版、version.js 還是舊的）不安裝半新半舊的版本；部署完成後才換版', async ({ page }) => {
  const dir = await siteCopy();
  const server = await startServer(dir);
  /** 請瀏覽器檢查 sw.js，等新版安裝出結果：activated（換版了）、redundant（安裝失敗、留在舊版） */
  const update = () => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    // 抓到新的 sw.js 就算成功；安裝失敗是之後的事，看下面的 state。沒抓到新的就再叫，理由見 nudgeUpdate
    for (let i = 0; i < 3 && !reg.installing && !reg.waiting; i += 1) await reg.update();
    const w = reg.installing || reg.waiting;
    if (!w) return 'none';
    const done = () => w.state === 'redundant' || w.state === 'activated';
    if (done()) return w.state;
    return new Promise((r) => { w.addEventListener('statechange', () => { if (done()) r(w.state); }); });
  });
  try {
    const v1 = await openControlled(page, server.url);
    await deployV2(dir, v1, { sw: true, versionJs: false });
    expect(await update()).toBe('redundant');
    expect(await page.evaluate(() => caches.keys())).not.toContain(V2);
    await expect(page.locator('#app-ver')).toHaveText(`星命玄境　版本 ${v1}`);
    await tab(page, 'destiny');
    await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
    await settled(page, 'destiny'); // 理由同 openControlled：命盤還在載檔案時換版會有 404
    // 部署完成：這次裝得起來，接手後自動重新載入成新版
    await editSite(dir, 'js/version.js', (s) => `${s.replace(v1, V2)}\nexport const ONLY_IN_V2 = true;\n`);
    await nudgeUpdate(page);
    await expect(page.locator('#app-ver')).toHaveText(`星命玄境　版本 ${V2}`);
    await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
    await expect(page.locator('#view-destiny')).not.toContainText(/計算失敗|畫到一半出錯|載入失敗|App 剛更新/);
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test('換版：預先下載的程式有一次拿到壞的，自動重新載入一次就好；iPhone 重新載入時同網址的直接拿記憶體裡那份，所以每打開一次網址都要不同', async ({ page }) => {
  const dir = await siteCopy();
  // 第一次來要 levels.js 時回空的，之後照常。它在 index.html 的預先下載清單裡、主程式用不到：壞了整個 App 照樣打得開，只有運勢和命盤畫不出來
  await editSite(dir, 'sw.js', (s) => `{
    const answer = FetchEvent.prototype.respondWith;
    let spoiled = false;
    FetchEvent.prototype.respondWith = function (res) {
      const bad = !spoiled && /\\/v\\/.+\\/js\\/core\\/levels\\.js$/.test(new URL(this.request.url).pathname);
      if (bad) spoiled = true;
      return answer.call(this, bad ? new Response('', { headers: { 'content-type': 'text/javascript' } }) : res);
    };
  }\n${s}`);
  const server = await startServer(dir);
  /** 這一頁的程式都在同一個資料夾底下（v/版本~打開的時間/），回那個資料夾 */
  const folder = async () => {
    const urls = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname).filter((u) => /\/js\/.*\.js$/.test(u)));
    const names = new Set(urls.map((u) => u.replace(/^\/(?:v\/([^/]+)\/)?js\/.*/, '$1')));
    expect([...names], '同一頁的程式要在同一個資料夾').toHaveLength(1);
    return [...names][0];
  };
  let loads = 0;
  page.on('load', () => { loads += 1; });
  try {
    await seed(page);
    await page.goto(server.url);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload(); // 這次開始由 service worker 給檔案：levels.js 是空的，運勢畫不出來，App 自己再重新載入一次
    await expect(page.locator('#today-hero .verdict b')).toHaveText(/^(順|偏順|平|偏守|守)$/);
    expect(loads, '打開、重新載入、App 自動重新載入，共三次（少一次就是沒拿到壞的，這條測試沒測到東西）').toBe(3);
    await tab(page, 'destiny');
    await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/計算失敗|畫到一半出錯|載入失敗|下載不到|App 剛更新/);
    // Chromium 重新載入時本來就會再要，光看畫面在那裡量不出差別：直接看兩次打開的網址是不是真的不同
    const first = await folder();
    await page.reload();
    await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
    expect(await folder(), '重新載入以後要換一個資料夾').not.toBe(first);
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test('換版：手機上的檔案已經新舊混在一起時，不顯示看不懂的錯誤——自動重新載入一次；還是不行就請使用者把 App 滑掉重開', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  const ver = (await page.locator('#app-ver').textContent()).replace('星命玄境　版本 ', '');
  // 快取裡的命盤換成「新版」：用到這一頁記憶體裡的 version.js 沒有的東西（Safari 會說 Indirectly exported binding name … is not found）
  const destinySrc = await page.evaluate(async (v) => {
    const cache = await caches.open(v);
    const text = await (await cache.match('./js/views/destiny.js')).text();
    await cache.put('./js/views/destiny.js', new Response(`${text}\nexport { ONLY_IN_V2 } from '../version.js';\n`, { headers: { 'content-type': 'text/javascript; charset=utf-8' } }));
    return text;
  }, ver);
  let loads = 0;
  page.on('load', () => { loads += 1; });
  await tab(page, 'destiny');
  const view = page.locator('#view-destiny');
  await expect(view).toContainText('App 剛更新');
  await expect(view).toContainText('從多工畫面往上滑掉');
  expect(loads, '自動重新載入一次，不會一直重載').toBe(1);
  await expect(view).not.toContainText(/binding|export named|請確認網路/);

  // 使用者截圖的那一條路：命盤本身載入了，「綜合解讀」排盤時才載入的 synthesis-texts.js 是新版，
  // 要從記憶體裡的舊版 warning-texts.js 拿它沒有的東西。以前畫面顯示「計算失敗：Indirectly exported binding name …」
  await page.evaluate(async ([v, orig]) => {
    const js = { headers: { 'content-type': 'text/javascript; charset=utf-8' } };
    const cache = await caches.open(v);
    await cache.put('./js/views/destiny.js', new Response(orig, js));
    const text = await (await cache.match('./js/core/synthesis-texts.js')).text();
    await cache.put('./js/core/synthesis-texts.js', new Response(`${text}\nexport { ONLY_IN_V2 } from './warning-texts.js';\n`, js));
    localStorage.setItem('star.v1.destinyTool', JSON.stringify('reading'));
    sessionStorage.setItem('star.staleReloadAt', '0'); // 當作已經過了 5 分鐘：可以再自動重載一次
  }, [ver, destinySrc]);
  await page.reload();
  // 命盤本身載入成功（工具選單在），失敗的是排盤那一步：換成說明，不再顯示「計算失敗：」加英文
  await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toBeVisible();
  await expect(view.locator('.destiny-out')).toContainText('App 剛更新');
  expect(loads, '手動開一次＋自動重新載入一次').toBe(3);
  await expect(view).not.toContainText(/計算失敗|畫到一半出錯|binding|export named/);
});

test('換版：今日（一打開就看到的那一頁）的檔案新舊混在一起時，也先自動重新載入一次，還是不行就請使用者把 App 滑掉重開；以前今日、選號把所有錯誤都說成「請確認網路」', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  const ver = (await page.locator('#app-ver').textContent()).replace('星命玄境　版本 ', '');
  // 快取裡的 daily.js 換成「新版」：要從 tz.js 拿記憶體裡的舊版沒有的東西
  await page.evaluate(async (v) => {
    const cache = await caches.open(v);
    const text = await (await cache.match('./js/core/daily.js')).text();
    await cache.put('./js/core/daily.js', new Response(`${text}\nexport { ONLY_IN_V2 } from './tz.js';\n`, { headers: { 'content-type': 'text/javascript; charset=utf-8' } }));
  }, ver);
  let loads = 0;
  page.on('load', () => { loads += 1; });
  await page.reload();
  const tv = page.locator('#view-today');
  await expect(tv.locator('.card p.warn')).toHaveText('App 剛更新，手機上新舊版的檔案混在一起了。請把 App 從多工畫面往上滑掉，再重新開啟一次。');
  expect(loads, '手動開一次＋自動重新載入一次').toBe(2);
  await expect(tv).not.toContainText(/請確認網路|binding|export named/);
});

// iPhone 主畫面的圖示和名稱是加入當下的快照、頁首只寫分頁名：沒有這行，使用者在 App 裡無從確認新版到了沒
test('每頁最下面寫出 App 名稱和正在跑的版本（和 version.json 相同），不用重新加入主畫面也能確認有沒有更新', async ({ page }) => {
  const { version } = JSON.parse(await readFile(new URL('../../version.json', import.meta.url), 'utf8'));
  await seed(page);
  await page.goto('/');
  await expect(page.locator('#today-hero')).toBeVisible();
  await expect(page.locator('main .footnote #app-ver')).toHaveText(`星命玄境　版本 ${version}`);
});

// 使用者 2026-12-08：「說詞幫我調整確定一點，比如說今年要開車要注意」。運勢的今年和人生時間軸要講同一件事、直接講領域和做法。
// 同一天再改：改名「意外與出門安全」並寫出處（災煞、羊刃古書講的是突發的意外，開車是現代套用），碰到太歲先講太歲。
// 虛構的屬鼠（壬子年）：2026 丙午年沖太歲、年柱天剋地沖，午又是子年的災煞；屬牛的阿月（乙丑年 11 月生）2026 八字、紫微合起來偏順，但害太歲
test('今年要注意：運勢的今年和人生時間軸講同一件事——屬鼠碰丙午年先講沖太歲，最要注意意外與出門安全，寫出怎麼做、依據和出處；順的年份改口（固定 2026-12-08）', async ({ page }) => {
  const RAT = { ...ME, id: 'p-00000000000000aa', name: '阿鼠', fullName: '林小鼠', raw: { ...ME.raw, year: 61, month: 3, day: 1, time: '10:00' } };
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00+08:00'));
  const OX = { ...ME, id: 'p-00000000000000ab', name: '阿月', fullName: '林小月', gender: '女', self: false, raw: { ...ME.raw, year: 74, month: 11, day: 25, time: '20:00' } };
  await seed(page, [RAT, OX]);
  await page.goto('/');
  await span(page, '今年');
  const hero = page.locator('#today-hero');
  await expect(hero.locator('p.story-p', { hasText: /^要小心/ }).locator('span')).toHaveText('今年沖太歲，最要注意意外與出門安全、身體健康。開車、騎車放慢，不趕時間，長途和夜間能免則免；運動、爬高、用刀具多留意。');
  await expect(hero).not.toContainText('開車與出門安全');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('liunian');
  await openFold(page, 'liunian');
  const life = dv.locator('section.card.feature', { hasText: '的人生時間軸' });
  // 標題那行：要注意的年份直接帶出原因（沖太歲在內）和最要注意的兩項，不用點開
  await expect(life.locator('p', { hasText: '最需要注意：' })).toContainText('2026（54 歲）天剋地沖、沖太歲，留意意外與出門安全、身體健康');
  const y2026 = life.locator('details.ly').first();
  await y2026.locator(':scope > summary').click();
  await expect(y2026.locator('.ly-focus > p')).toHaveText('這一年沖太歲，要注意：意外與出門安全、身體健康、家人與住所、生活變動');
  const first = y2026.locator('.ly-focus li').first();
  await expect(first).toContainText('意外與出門安全：開車、騎車放慢，不趕時間，長途和夜間能免則免；運動、爬高、用刀具多留意。');
  await expect(first).toContainText('（依據：流年逢災煞）');
  // 出處另起一行：分得出哪句是古書、哪句是現代套用；只有這一項有
  const note = first.locator('.focus-note');
  await expect(note).toHaveText('出處：災煞古書又名白虎煞，主突發的意外；羊刃是剛強衝動、容易和人起衝突或受傷。古書沒有特指交通，提醒開車、騎車放慢是現代生活的套用。');
  await expect(note).toHaveCSS('display', 'block');
  await expect(y2026.locator('.ly-focus .focus-note')).toHaveCount(1);
  await expect(y2026.locator('.ly-focus li').nth(1)).not.toContainText('出處');
  // 2028 是偏順的一年：照樣列（白虎、劫煞和等級無關），開頭改口
  const y2028 = life.locator('details.ly').nth(2);
  await y2028.locator(':scope > summary').click();
  await expect(y2028.locator('.ly-level')).toHaveText('偏順');
  await expect(y2028.locator('.ly-focus > p')).toContainText('整體順，這幾方面還是留意：');
  // 2029 要守、又破太歲：先講太歲
  const y2029 = life.locator('details.ly').nth(3);
  await y2029.locator(':scope > summary').click();
  await expect(y2029.locator('.ly-level')).toHaveText('偏守');
  await expect(y2029.locator('.ly-focus > p')).toHaveText('這一年破太歲，要注意：意外與出門安全、身體健康、感情與伴侶、生活變動');
  await expect(life).not.toContainText(/undefined|null|NaN/);
  // 阿月 2026 偏順但害太歲：改口之外，太歲照樣先講；運勢的今年講同一件事
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(OX.id);
  const ox = life.locator('details.ly').first();
  await expect(life).toContainText('阿月的人生時間軸');
  await openFold(page, 'liunian');
  await ox.locator(':scope > summary').click();
  await expect(ox.locator('.ly-level')).toHaveText('偏順');
  await expect(ox.locator('.ly-focus > p')).toHaveText('整體順，但害太歲，這幾方面還是留意：意外與出門安全、身體健康、生活變動');
  await tab(page, 'today');
  await expect(hero.locator('.verdict b')).toHaveText('偏順');
  await expect(hero.locator('p.story-p', { hasText: /^要小心/ }).locator('span')).toHaveText(/^今年害太歲，最要注意意外與出門安全、身體健康。/);
});

test('命盤：工作與方向、開運佈置（財庫、財位、九宮飛星、擺設）、血型', async ({ page }) => {
  // 年度飛星、流年都是 2026 年的答案：固定時鐘，跨年後才不會變成假失敗
  await page.clock.setFixedTime(new Date('2026-11-24T10:00:00+08:00'));
  await seed(page, [{ ...ME, bloodType: 'O' }]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('career');
  // 適合什麼工作（深入說明）：天賦第一名寫出是哪幾個依據指向的（第二十七輪起同一個系統合成一條、不寫「幾個依據」）
  await expect(dv.locator('#job-talent .pt-claim').first()).toHaveText(/^天賦第一名：/);
  await expect(dv.locator('#job-talent ol.points > li').first()).toContainText('紫微：官祿宮借對宮太陽、巨門；占星：天頂雙子座、太陽獅子座，都指向這一型。');
  // 工作運：一條時間軸（以前分成未來三年、十年兩張卡），前 10 年攤開、後 20 年收起
  await expect(dv.locator('ol.career-years').first().locator(':scope > .cy')).toHaveCount(10);
  await expect(dv.locator('.career-years .cy').first()).toContainText('2026（36 歲）');
  // 新興產業：收在天賦卡的摺疊裡，13 個產業依適配度排序、寫出角色和怎麼開始；AI 時代的建議放在新興產業外面
  // （兩個都在「看完整解讀」裡，#231 三行結論）
  await dv.locator('#job-talent details.master-full > summary').click();
  await expect(dv.getByText('AI 時代，你可以這樣做：')).toBeVisible();
  await dv.locator('summary', { hasText: '新興產業適不適合你' }).click();
  await expect(dv.locator('details.em')).toHaveCount(13);
  await expect(dv.locator('details.em').first()).toContainText('你可以做的角色：');
  await expect(dv.locator('details.em').first()).toContainText('怎麼開始：');
  await openFold(page, 'career');
  await expect(dv.getByText(/大運 丁亥/)).toBeVisible();
  await tool.selectOption('fengshui');
  await expect(dv.getByRole('heading', { name: '開運佈置重點' })).toBeVisible();
  // 第一屏：一句放哪裡、四件事各一行（2026-12-23 收短，以前第一屏只看得到八條重點的第一條）
  await expect(dv.locator('#fs-lead')).toHaveText('今年開運的東西放在屋子的「東、東南」。');
  await expect(dv.locator('#fs-head > li .fix-tag')).toHaveText(['擺什麼', '別動工', '坐哪裡', '睡哪裡']);
  await expect(dv.locator('.luoshu .ls-cell')).toHaveCount(9);
  // 大字是年星（小字「本月五黃」是月星，不算）
  await expect(dv.locator('.ls-cell', { has: page.locator('b', { hasText: '五黃' }) })).toContainText('南');
  // 羅盤方位、今年飛星收在「看羅盤方位、今年飛星和宅盤」（摺疊上直接寫出宅盤，要填坐向的人找得到）
  await expect(page.locator('#fold-fengshui > summary .pf-label')).toHaveText('看羅盤方位、今年飛星和宅盤');
  await openFold(page, 'fengshui');
  await expect(dv.getByText(/你是坎卦（東四命）/)).toBeVisible();
  // 八條重點和原因、每一樣的用處收在各自的摺疊裡
  await dv.locator('#fs-plan > summary').click();
  await expect(dv.getByText(/「南」今年剛好是五黃、太歲所在/)).toBeVisible();
  await expect(dv.locator('#fs-items .fix-steps > li').last()).toHaveText('養魚不建議養魚');
  await dv.locator('#fs-items-more > summary').click();
  await expect(dv.getByText('養魚：不建議養魚')).toBeVisible();
  await dv.locator('.seg label', { hasText: '左邊' }).click();
  await expect(dv.getByText(/右手邊最裡面/).first()).toBeVisible();
  await tool.selectOption('blood');
  await expect(dv.getByRole('combobox', { name: '血型' })).toHaveValue('O');
  await expect(page.locator('#blood-master .master-verdict')).toHaveText(/^O 型.*你目標清楚、衝得快；要走得遠，得有人幫你補細節。$/);
  await openFold(page, 'blood');
  await expect(dv.getByText(/個性：目標明確/)).toBeVisible();
  await tool.selectOption('reading');
  // 血型列在「各系統怎麼說」（收在推算過程裡，點開個性才看得到）
  await openFold(page, 'reading');
  await dv.locator('details.area > summary', { hasText: '個性' }).click();
  await expect(dv.locator('.sys.sys-血型').first()).toBeVisible();
});

test('占卜：解惑（選困擾、起卦、命盤、好日子、具體做法、存紀錄；問題文字不送出）', async ({ page }) => {
  await seed(page);
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  await jv.getByRole('combobox', { name: '困擾的類型' }).selectOption('health');
  const q = '最近壓力很大睡不好怎麼辦';
  await jv.getByRole('textbox', { name: '想問的事（可不填）' }).fill(q);
  await jv.getByRole('button', { name: '起卦' }).click();
  // 一打開只看到老師解卦（12/13 使用者：「平時我要的是老師說的結果」）：卦象現在 → 之後、一句結論、
  // 分段的白話（現況、往哪裡走、卦裡最要緊的一句、時間怎麼走、哪幾天、命盤、開運）、先做這幾件事
  const story = jv.locator('#jh-story');
  await expect(story.locator('.card-head h2')).toHaveText(/^健康、壓力、睡不好：\S+ → \S+$/);
  await expect(story.getByText(`你問：${q}`)).toBeVisible();
  await expect(story.locator('.story-lead')).toHaveText(/^卦象(大吉|吉|小吉|小凶|凶)[：、，]/);
  await expect(story.locator('.hexa').first().locator('.yao')).toHaveCount(6);
  await expect(story.locator('.yao.moving')).toHaveCount(1);
  await expect(story.locator('.hexa').nth(1).locator('.yao.flip')).toHaveCount(1); // 變卦裡變過來的那一爻會翻轉
  await expect(story.locator('.story-k')).toHaveText(['現在', '往哪裡走', '卦裡最要緊的一句', '細看這件事', '時間怎麼走', '哪幾天', '你的命盤', '開運']);
  await expect(story.locator('ol.plan li')).toHaveCount(4);
  await expect(story.getByText(/1925 安心專線/)).toBeVisible();
  // 看得到的這張卡沒有術語，也沒有「名詞白話」按鈕（術語都在推算過程裡）
  await expect(story).not.toContainText(/用神|忌神|體卦|用卦|互卦|旬空|月破|應期|本卦|變卦/);
  await expect(story.locator('.gloss-btn')).toHaveCount(0);
  // 起卦和排盤的過程收著，打開才看
  await expect(jv.locator('#fold-jiehuo')).not.toHaveAttribute('open', '');
  await expect(jv.locator('#fold-jiehuo .pf-list')).toHaveText(/^梅花：.+、六爻細看：事情本身和應期、你的命盤怎麼看這件事、什麼時候比較順$/);
  await openFold(page, 'jiehuo');
  await expect(jv.getByText('本卦（現況）')).toBeVisible();
  // 梅花總斷：用卦、互卦、變卦一起看
  await expect(jv.locator('#fold-jiehuo li', { hasText: /^(互變俱生|互變俱剋|剋多無生|先吉後凶|先凶後吉|始終皆順|始終不利)：/ })).toHaveCount(1);
  // 梅花一個動爻：《周易》原文收在展開裡，讀本卦動的那一爻（原文、白話、小象）
  const zhouyi = jv.locator('details.more', { has: page.locator('summary', { hasText: /^《周易》原文：/ }) });
  await zhouyi.locator('summary').first().click();
  await expect(zhouyi.locator('blockquote.poem')).toHaveCount(1);
  await expect(zhouyi.locator('blockquote.poem')).toHaveText(/[。！？]$/);
  await expect(zhouyi.getByText(/一爻變，則以本卦變爻辭占/)).toBeVisible();
  // 六爻：同一卦排出六行；問健康看世爻，用神那一行有底色、標著「世」
  await expect(jv.getByRole('heading', { name: '六爻細看：事情本身和應期' })).toBeVisible();
  await expect(jv.locator('table.liuyao tbody tr')).toHaveCount(6);
  await expect(jv.locator('table.liuyao tr.yong')).toHaveCount(1);
  await expect(jv.locator('table.liuyao tr.yong .ly-sy')).toHaveText('世');
  await expect(jv.locator('table.liuyao .ly-line.moving')).toHaveCount(1);
  await expect(jv.getByText('應期：接下來 30 天比較可能有消息的日子')).toBeVisible();
  // 找標題：推算過程最上面的「跳到」也有一顆同名的標籤
  await expect(jv.getByRole('heading', { name: '你的命盤怎麼看這件事' })).toBeVisible();
  await expect(jv.getByText('接下來 30 天適合處理這件事的日子')).toBeVisible();
  await expect(jv.getByText(/1925 安心專線/)).toBeVisible();
  await expect(jv).not.toContainText('[object Object]');
  // 數字起卦：8、16 都是坤、6 是上爻。同一個問題剛剛才問過：先提醒、不給新的卦，按「還是要重新起卦」才起
  await jv.locator('.seg label', { hasText: '三個數字' }).click();
  await jv.getByRole('spinbutton', { name: '第 1 個數字' }).fill('8');
  await jv.getByRole('spinbutton', { name: '第 2 個數字' }).fill('16');
  await jv.getByRole('spinbutton', { name: '第 3 個數字' }).fill('6');
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(jv.getByRole('heading', { name: '這件事 24 小時內問過了', exact: true })).toBeVisible();
  await expect(jv.locator('.hexa')).toHaveCount(0);
  await jv.getByRole('button', { name: '還是要重新起卦' }).click();
  await expect(jv.locator('#jh-story .card-head h2')).toHaveText('健康、壓力、睡不好：坤為地 → 山地剝');
  await jv.getByRole('button', { name: '存到紀錄' }).click();
  await tab(page, 'me');
  await page.locator('#view-me summary', { hasText: '查詢紀錄（1）' }).click();
  await expect(page.locator('#view-me').getByText(/健康、壓力、睡不好・坤為地/)).toBeVisible();
  // 問題文字只存在手機：只向自己的網站拿程式檔，網址裡沒有問題內容
  expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
  expect(urls.some((u) => decodeURIComponent(u).includes(q))).toBe(false);
});

test('占卜：解惑擲銅錢（手機代擲、自己選幾個背面；沒擲滿不起卦；兩個動爻讀哪兩爻、以上爻為主；六爻排出兩個動爻；不連網）', async ({ page }) => {
  await seed(page);
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
  // 手機代擲：三枚硬幣、填進第 1 次，按鈕換成第 2 次
  await jv.getByRole('button', { name: '手機幫我擲（第 1 次）' }).click();
  await expect(jv.locator('.coin-stage .coin')).toHaveCount(3);
  await expect(jv.getByRole('combobox', { name: '第 1 次（初爻）有幾個背面' })).not.toHaveValue('');
  await expect(jv.getByRole('button', { name: '手機幫我擲（第 2 次）' })).toBeVisible();
  // 沒擲滿六次：講還差幾次、哪一次沒結果，不出卦
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(page.locator('#toast')).toContainText('還差 5 次：第 2 次（二爻）還沒有結果');
  await expect(jv.locator('.hexa')).toHaveCount(0);
  // 規格書的例子：幾個背面 1、2、3、2、1、0（＝7、8、9、8、7、6）→ 水火既濟三、上爻動，變風雷益
  for (const [i, n] of [1, 2, 3, 2, 1, 0].entries()) await jv.getByRole('combobox', { name: `第 ${i + 1} 次（${'初二三四五上'[i]}爻）有幾個背面` }).selectOption(String(n));
  // 手機擲的第 1 次被手動改掉：上面的硬幣區跟著改，不會同一次出現兩個結果
  await expect(jv.locator('.coin-stage')).toHaveText('第 1 次（初爻）改成自己選的：1 個背面 → 7 少陽（陽爻，不變）');
  await expect(jv.locator('.coin-stage .coin')).toHaveCount(0);
  await expect(jv.getByRole('button', { name: '六次都擲好了' })).toBeDisabled();
  await jv.getByRole('button', { name: '起卦' }).click();
  const story = jv.locator('#jh-story');
  await expect(story.locator('.card-head h2')).toContainText('水火既濟 → 風雷益');
  await expect(story.locator('.hexa').first().locator('.yao.moving')).toHaveCount(2);
  await expect(story.locator('.hexa').nth(1).locator('.yao.flip')).toHaveCount(2);
  // 金錢卦用不了梅花體用：結論看六爻（沒有梅花的「時間怎麼走」）。老師解卦講兩個動爻各對你的意思：
  // 照考變占以上面那一爻（上六）為主，九三是「另一句」
  await expect(story.locator('.story-lead')).toHaveText(/^卦象(吉|中平|凶)：/);
  await expect(story.locator('.story-k')).toHaveText(['現在', '往哪裡走', '卦裡最要緊的一句', '另一句', '細看這件事', '哪幾天', '你的命盤', '開運']);
  await expect(story.locator('.story-p', { hasText: '卦裡最要緊的一句' }).locator('span')).toHaveText('「濡其首，厲。」這句話的意思：過頭了，要趕快收手。');
  await expect(story.locator('.story-p', { hasText: '另一句' }).locator('span')).toHaveText(/^「高宗伐鬼方，三年克之，小人勿用。」提醒你：/);
  // 原文、白話、小象、六爻表是推算過程
  await openFold(page, 'jiehuo');
  await expect(jv.getByText('兩個動爻：看本卦這兩爻的爻辭，以上面那一爻為主。')).toBeVisible();
  await expect(jv.getByText('本卦・既濟九三', { exact: true })).toBeVisible();
  await expect(jv.getByText('本卦・既濟上六（為主）', { exact: true })).toBeVisible();
  await expect(jv.getByText(/易學啟蒙・考變占》「二爻變，則以本卦二變爻辭占，仍以上爻為主。」/)).toBeVisible();
  // 每一句附《周易》原文（引文框）和白話；小象收在「古人怎麼解釋」裡，展開才看到
  await expect(jv.locator('blockquote.poem', { hasText: '高宗伐鬼方，三年克之，小人勿用。' })).toBeVisible();
  await expect(jv.locator('blockquote.poem', { hasText: '濡其首，厲。' })).toBeVisible();
  await expect(jv.getByText('頭都沾溼了，有危險：過頭了，要趕快收手。', { exact: true })).toBeVisible();
  const smallImage = jv.locator('p', { hasText: '濡其首厲，何可久也。' });
  await expect(smallImage).toBeHidden();
  await jv.locator('summary', { hasText: '古人怎麼解釋（小象）' }).nth(1).click();
  await expect(smallImage).toBeVisible();
  await expect(jv.locator('table.liuyao .ly-line.moving')).toHaveCount(2);
  await expect(jv.locator('table.liuyao tbody tr')).toHaveCount(6);
  await expect(jv).not.toContainText('[object Object]');
  await expect(jv).not.toContainText('undefined');
  await jv.getByRole('button', { name: '存到紀錄' }).click();
  await tab(page, 'me');
  await page.locator('#view-me summary', { hasText: '查詢紀錄（1）' }).click();
  await expect(page.locator('#view-me').getByText(/水火既濟→風雷益/)).toBeVisible();
  // 手機代擲用本機亂數，沒有連到任何外部網站
  expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
});

test('占卜：解惑六爻細看三合局、原神忌神仇神、八宮資訊（震為雷上爻動，問家人）', async ({ page }) => {
  // 2026-05-14 巳月 10:00：用神子水；戌土（忌神）擲出動爻、午火被日辰沖起暗動，和安靜的寅木成寅午戌火局，
  // 戌土合進局就不剋子水（貪合忘剋）。單元測試 tests/liuyao-sanhe.test.js 有同一卦的規則細節，這裡看畫面接得上
  await page.clock.setFixedTime(new Date('2026-05-14T10:00:00+08:00'));
  await seed(page);
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  await jv.getByRole('combobox', { name: '困擾的類型' }).selectOption('family');
  await jv.locator('.seg label', { hasText: '擲銅錢' }).click();
  // 幾個背面 1、2、2、1、2、0（＝7、8、8、7、8、6）
  for (const [i, n] of [1, 2, 2, 1, 2, 0].entries()) await jv.getByRole('combobox', { name: `第 ${i + 1} 次（${'初二三四五上'[i]}爻）有幾個背面` }).selectOption(String(n));
  await jv.getByRole('button', { name: '起卦' }).click();
  // 六爻表在「看起卦和排盤的過程」裡
  await openFold(page, 'jiehuo');
  const card = jv.locator('section.card').filter({ has: page.getByRole('heading', { name: '六爻細看：事情本身和應期' }) });
  await expect(card.locator('.card-head')).toContainText('震宮本宮卦');
  const ju = card.locator('ul.reasons li', { hasText: '寅午戌火局（兩個字在動、一個字安靜）' });
  await expect(ju).toHaveClass(/tone-good/);
  // 忌神在動卻沒算成阻力，要講出原因，不然看起來像漏算
  await expect(ju).toContainText('局裡的上爻妻財戌土本來會剋用神，合進局就不剋了（古書叫「貪合忘剋」）');
  // 原神、忌神、仇神：收起來，展開才看到；仇神的五行成了局，在動
  const gods = card.locator('details', { has: page.locator('summary', { hasText: '原神、忌神、仇神' }) });
  // 用粗體的角色名找那一行（「原神」那行的說明也有「用神」兩個字）
  const godRow = (role) => gods.locator('li').filter({ has: page.locator('b', { hasText: role }) });
  await expect(godRow('仇神')).toBeHidden();
  await gods.locator('summary').click();
  await expect(godRow('用神')).toHaveText('用神　父母水');
  await expect(godRow('仇神')).toHaveText('仇神　子孫火，生忌神、剋原神；在動：寅午戌火局');
  await expect(godRow('原神')).toHaveText('原神　官鬼金，生用神；沒有在動，暫時不起作用');
  // 八宮資訊：震宮八個卦依序列出，這一卦是第一個；六親怎麼配要講出宮的五行
  const palace = card.locator('details', { has: page.locator('summary', { hasText: '八宮資訊（京房）' }) });
  await palace.locator('summary').click();
  await expect(palace).toContainText('這一卦屬震宮（五行木），是震宮八個卦裡的第 1 個：本宮卦。');
  const seqItems = palace.locator('ol.palace-seq li');
  await expect(seqItems).toHaveText(['震為雷', '雷地豫', '雷水解', '雷風恆', '地風升', '水風井', '澤風大過', '澤雷隨'].map((n) => new RegExp(`^${n}（`)));
  await expect(seqItems.first()).toContainText('← 這一卦');
  await expect(seqItems.first()).toHaveClass(/gold/);
  await expect(palace.locator('ol.palace-seq li.gold')).toHaveCount(1);
  await expect(palace).toContainText('世爻在上爻（代表你），應爻在三爻（代表對方或環境）');
  await expect(palace).toContainText('父母屬水、兄弟屬木、子孫屬火、妻財屬土、官鬼屬金');
  await expect(jv).not.toContainText('undefined');
  await expect(jv).not.toContainText('[object Object]');
  expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
});

test('占卜：解惑看到聽到（外應）：老人往東南、卯時邊走邊算＝天風姤九四、應期 5 天內；先一聲再五聲＝鄰夜扣門；沒填有提示；不連網', async ({ page }) => {
  // 《梅花易數》老人有憂色占：乾 1＋巽 5＋卯時 4＝10 → 四爻動，巽木為體、乾金剋之，邊走邊算「取其半」＝五日內。
  // 規則細節在 tests/meihua-omen.test.js，這裡看下拉選單、起卦、應期段落接得上
  await page.clock.setFixedTime(new Date('2026-12-06T06:00:00+08:00'));
  await seed(page);
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  await jv.locator('.seg label', { hasText: '看到聽到' }).click();
  // 梅花、六爻、周易在這一頁：起卦方式那一組寫明是「易經占卜」（V2 第 4 輪）
  await expect(jv.getByText('易經占卜：選一種起卦方式', { exact: true })).toBeVisible();
  // 四個起卦方式排成兩排兩個，每顆至少 44 高
  const box = async (t) => jv.locator('.seg label', { hasText: t }).boundingBox();
  const [b1, b2, b4] = [await box('現在時間'), await box('三個數字'), await box('看到聽到')];
  expect(Math.abs(b1.y - b2.y)).toBeLessThan(2);
  expect(b4.y).toBeGreaterThan(b1.y + b1.height - 1);
  for (const b of [b1, b2, b4]) expect(b.height).toBeGreaterThanOrEqual(44);
  // 沒填數量就按起卦：提示要填幾個，不起卦
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(page.locator('#toast')).toContainText('請輸入看到幾個（1～9999 的整數）');
  await expect(jv.getByText('梅花的應期（傳統推法參考）', { exact: false })).toHaveCount(0);
  await jv.getByRole('combobox', { name: '你注意到的是' }).selectOption('person');
  await expect(jv.getByRole('spinbutton', { name: '看到幾個' })).toBeHidden();
  await jv.getByRole('combobox', { name: '看到的人' }).selectOption({ label: '老先生（老人・乾）' });
  await jv.getByRole('combobox', { name: '在你的哪個方向' }).selectOption({ label: '東南（巽）' });
  await jv.getByRole('combobox', { name: '起卦時你在做什麼' }).selectOption({ label: '走路中' });
  await jv.getByRole('button', { name: '起卦' }).click();
  // 老師解卦在最上面；怎麼起的卦、梅花的應期在「看起卦和排盤的過程」的第一張（梅花卡）
  await expect(jv.locator('#jh-story .card-head h2')).toContainText('天風姤 → 巽為風');
  await openFold(page, 'jiehuo');
  const card = jv.locator('#fold-jiehuo section.card').first();
  await expect(card.locator('.card-head h2')).toHaveText('梅花：天風姤 → 巽為風');
  await expect(card.locator('.card-head')).toContainText('看到聽到・老先生在東南方');
  await expect(card.locator('ul.reasons li').first()).toHaveText('怎麼起的卦：老先生（老人）屬乾作上卦、東南方屬巽作下卦，乾（1）＋巽（5）＋卯時（4）＝10 取動爻。');
  const timing = card.locator('details', { has: page.locator('summary', { hasText: '梅花的應期（傳統推法參考）' }) });
  await expect(timing.locator('summary')).toHaveText('梅花的應期（傳統推法參考）：大約 5 天內、小心金日');
  await timing.locator('summary').click();
  await expect(timing.locator('li.tone-bad')).toContainText('只有剋你的乾，古書說這樣「事不諧」：要小心的是金日（申、酉日）');
  await expect(timing.locator('li', { hasText: '數的推法' })).toHaveText('數的推法：成卦之數 10，起卦時你在走路（應得快，取一半），大約 5 天內。');
  await expect(timing).toContainText('只當參考，不是預言');
  // 動物：清單沒有貓，選單要說改用數量或聲音
  await jv.getByRole('combobox', { name: '你注意到的是' }).selectOption('animal');
  await expect(jv.getByText('清單沒有的，改選「看到可以數的東西」或「聽到聲音」')).toBeVisible();
  await expect(jv.getByRole('combobox', { name: '看到或聽到的動物' }).locator('option')).toHaveCount(8);
  // 鄰夜扣門：酉時先一聲、停一下又五聲 → 一聲乾為上卦、五聲巽為下卦，1＋5＋10＝16 → 四爻動
  await page.clock.setFixedTime(new Date('2026-12-06T18:00:00+08:00'));
  // 這是另一件事：寫下要問什麼（兩次都沒寫、類型又一樣，會被當成同一件事先提醒）
  await jv.getByRole('textbox', { name: '想問的事（可不填）' }).fill('晚上有人來敲門，是為了什麼事？');
  await jv.getByRole('combobox', { name: '你注意到的是' }).selectOption('sound');
  await jv.getByRole('spinbutton', { name: '聽到幾聲' }).fill('1');
  await jv.getByRole('spinbutton', { name: '停一下又響了幾聲（沒有就留空）' }).fill('5');
  await jv.getByRole('button', { name: '起卦' }).click();
  await expect(card.locator('.card-head h2')).toContainText('天風姤 → 巽為風');
  await expect(card.locator('.card-head')).toContainText('看到聽到・聽到 1 聲、5 聲');
  await expect(jv.locator('#jh-story')).toContainText('你問：晚上有人來敲門，是為了什麼事？');
  await expect(card.locator('ul.reasons li').first()).toContainText('先聽到 1 聲作上卦、再 5 聲作下卦，1＋5＋酉時（10）＝16 取動爻');
  // 聲音是先天起卦：應期只有卦氣的日子，不套成卦之數
  await expect(card.locator('summary', { hasText: '梅花的應期' })).not.toContainText('天內');
  await jv.getByRole('button', { name: '存到紀錄' }).click();
  await tab(page, 'me');
  await page.locator('#view-me summary', { hasText: '查詢紀錄（1）' }).click();
  // 每筆紀錄的內容收在展開裡：打開這一卦那筆，內容開頭標明是用「看到聽到」起的卦
  const rec = page.locator('#view-me ul.history details', { has: page.locator('summary', { hasText: '天風姤→巽為風' }) });
  await rec.locator('summary').click();
  await expect(rec.locator('p')).toContainText(/^看到聽到・/);
  expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
});

test('占卜：解惑起卦紀錄（存參數、篩選、重開照現在的規則重算、舊紀錄不能重開）＋24 小時內再問同一件事先提醒「初筮告，再三瀆」；最近起的卦不存問題文字；不連網', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-06T10:00:00+08:00'));
  await seed(page);
  // 舊版存的解惑紀錄只有文字（沒有起卦參數）：列得出來、猜得出方法和類型，但不能重開
  await page.addInitScript(() => {
    if (!localStorage.getItem('star.v1.history')) {
      localStorage.setItem('star.v1.history', JSON.stringify([{ id: 'h-0123456789abcdef', type: 'jiehuo', at: '2026-11-20T02:00:00.000Z', title: '感情、婚姻・地水師→地風升', summary: '看到聽到・小凶（剋多無生）。先穩住自己。' }]));
    }
  });
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  const byTitle = (t) => jv.locator('section.card').filter({ has: page.getByRole('heading', { name: t, exact: true }) });
  const ask = jv.getByRole('textbox', { name: '想問的事（可不填）' });
  // 精確比對：提醒卡的「還是要重新起卦」也含有「起卦」兩個字
  const cast = jv.getByRole('button', { name: '起卦', exact: true });
  const logSummary = jv.locator('summary', { hasText: /^起卦紀錄（/ });
  await expect(logSummary).toHaveText('起卦紀錄（1 筆）');
  // 10:00 數字 3、8、5：上離下坤、五爻動＝火地晉變天地否，存進紀錄
  await jv.locator('.seg label', { hasText: '三個數字' }).click();
  for (const [i, n] of ['3', '8', '5'].entries()) await jv.getByRole('spinbutton', { name: `第 ${i + 1} 個數字` }).fill(n);
  await ask.fill('要不要接下新的主管職？');
  await cast.click();
  await expect(jv.locator('#jh-story .card-head h2')).toHaveText('工作、事業：火地晉 → 天地否');
  await jv.getByRole('button', { name: '存到紀錄' }).click();
  await expect(jv.getByRole('button', { name: '已存到紀錄' })).toBeDisabled();
  await expect(logSummary).toHaveText('起卦紀錄（2 筆）');
  // 13:20 同一件事換「現在時間」再問（多了空白、少了問號也算同一句）：先提醒，不給新的卦
  await page.clock.setFixedTime(new Date('2026-12-06T13:20:00+08:00'));
  await jv.locator('.seg label', { hasText: '現在時間' }).click();
  await ask.fill('要不要接下 新的主管職');
  await cast.click();
  const rep = byTitle('這件事 24 小時內問過了');
  await expect(rep.locator('.card-head .sub')).toHaveText('3 小時前第一次問');
  await expect(rep.locator('blockquote.poem')).toHaveText('初筮告，再三瀆，瀆則不告。');
  await expect(rep).toContainText('出自《周易》蒙卦');
  await expect(rep.locator('ul.reasons li')).toHaveText('第一次的結果　工作、事業・火地晉→天地否，小凶（三個數字）');
  await expect(rep).not.toContainText('都沒寫要問什麼');
  // 第一次有存到紀錄：不用說明「起卦紀錄裡為什麼沒有它」
  await expect(rep.locator('.jh-unsaved')).toHaveCount(0);
  await expect(jv.locator('.hexa')).toHaveCount(0);
  // 看第一次的完整結果：照存的參數重算同一卦；已經存過，不再給「存到紀錄」
  await rep.getByRole('button', { name: '看第一次的完整結果' }).click();
  const first = byTitle('第一次的結果');
  await expect(first.locator('.card-head .sub')).toHaveText('2026/12/6 10:00・三個數字（3 小時前）');
  await expect(first).toContainText('都是從起卦那天（12/6）算起');
  await expect(jv.locator('.card-head h2', { hasText: '工作、事業：' })).toHaveText('工作、事業：火地晉 → 天地否');
  await expect(jv.getByRole('button', { name: '已存到紀錄' })).toBeDisabled();
  await expect(jv.getByRole('button', { name: '存到紀錄', exact: true })).toHaveCount(0);
  // 還是要重新起卦：給新的一卦，最上面標明是第 2 次、參考價值以第一次為準
  await first.getByRole('button', { name: '還是要重新起卦' }).click();
  await expect(jv.locator('p.warn', { hasText: '24 小時內第' })).toHaveText('這是 24 小時內第 2 次問這件事。古書說「初筮告，再三瀆，瀆則不告」，參考價值以第一次為準：第一次（3 小時前）是火地晉→天地否，小凶。');
  await expect(jv.locator('.hexa').first()).toBeVisible();
  await expect(jv.getByRole('button', { name: '存到紀錄', exact: true })).toBeEnabled();
  // 第三次：提醒算得出之後又問了幾次
  await cast.click();
  await expect(rep.locator('.card-head .sub')).toHaveText('3 小時前第一次問，之後又問了 1 次');
  // 最近起的卦（認同一件事用）只記參數和問題的雜湊，沒有問題文字；被提醒擋下的那兩次不算
  const recent = await page.evaluate(() => localStorage.getItem('star.v1.jiehuoRecent'));
  expect(JSON.parse(recent)).toHaveLength(2);
  expect(recent).not.toContain('主管');
  // 起卦紀錄：篩選
  await logSummary.click();
  const log = jv.locator('details', { has: page.locator('summary', { hasText: /^起卦紀錄（/ }) });
  const items = log.locator('.log-item');
  const old = log.locator('.log-old');
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('工作、事業・火地晉→天地否');
  await expect(items).toContainText('2026/12/6 10:00・三個數字');
  await expect(items).toContainText('問：要不要接下新的主管職？');
  await expect(old).toContainText('11/20 10:00（存檔時間）・看到聽到');
  await expect(old).toContainText('舊版只存了文字，不能重開。');
  await expect(old.getByRole('button')).toHaveCount(0);
  await log.getByRole('combobox', { name: '起卦方式（篩選紀錄）' }).selectOption('coins');
  await expect(log.getByText('這個條件下沒有紀錄，換個期間或類型看看。')).toBeVisible();
  await log.getByRole('combobox', { name: '起卦方式（篩選紀錄）' }).selectOption('all');
  await log.getByRole('combobox', { name: '困擾的類型（篩選紀錄）' }).selectOption('love');
  await expect(items).toHaveCount(0);
  await expect(old).toHaveCount(1);
  await log.getByRole('combobox', { name: '期間（篩選紀錄）' }).selectOption('7');
  await expect(old).toHaveCount(0);
  await log.getByRole('combobox', { name: '困擾的類型（篩選紀錄）' }).selectOption('work');
  // 重開：照現在的規則重算那一卦，從起卦那天算應期；已經在紀錄裡，不放「存到紀錄」
  await items.click();
  const rec = byTitle('從起卦紀錄打開');
  await expect(rec.locator('.card-head .sub')).toHaveText('2026/12/6 10:00・三個數字');
  await expect(rec).not.toContainText('舊版規則');
  await expect(jv.locator('.card-head h2', { hasText: '工作、事業：' })).toHaveText('工作、事業：火地晉 → 天地否');
  await expect(jv.getByText('你問：要不要接下新的主管職？')).toBeVisible();
  await expect(jv.getByRole('button', { name: /存到紀錄/ })).toHaveCount(0);
  // 梅花卡（推算過程）也列互卦、錯卦、綜卦（換個角度看，不進吉凶）
  await openFold(page, 'jiehuo');
  const angles = jv.locator('details.more', { has: page.locator('summary', { hasText: '換個角度看：互卦、錯卦、綜卦' }) });
  await angles.locator('summary').click();
  await expect(angles.locator('li b')).toHaveText([/^水山蹇/, /^水天需/, /^地火明夷/]);
  // 兩次都沒寫問題：只能照類型當成同一件事，提醒裡講清楚怎麼認的；照提醒寫下另一件事再按起卦，就不會被擋
  await ask.fill('');
  await jv.getByRole('combobox', { name: '困擾的類型', exact: true }).selectOption('health');
  await cast.click();
  await expect(jv.locator('.card-head h2', { hasText: '健康、壓力、睡不好：' })).toBeVisible();
  await cast.click();
  await expect(rep.locator('.card-head .sub')).toHaveText('剛剛第一次問');
  await expect(rep.locator('p.hint:not(.jh-unsaved)')).toHaveText('這次和第一次都沒寫要問什麼，所以照困擾類型（健康、壓力、睡不好）當成同一件事。問的是另一件事的話，在上面「想問的事」寫下來再按起卦。');
  // 12/13 使用者截圖：提醒寫「2 小時前第一次問」，下面卻是「起卦紀錄（0 筆）」。第一次沒按存到紀錄時講清楚為什麼、怎麼補存；
  // 補存以後再問，這段說明就不見了
  await expect(rep.locator('.jh-unsaved')).toContainText('第一次那一卦沒有按「存到紀錄」，所以下面的起卦紀錄沒有它');
  await expect(rep.locator('.jh-unsaved')).toContainText('不記問題的字');
  await rep.getByRole('button', { name: '看第一次的完整結果' }).click();
  await jv.getByRole('button', { name: '存到紀錄', exact: true }).click();
  await expect(logSummary).toHaveText('起卦紀錄（3 筆）');
  await cast.click();
  await expect(rep.locator('.card-head .sub')).toHaveText('剛剛第一次問');
  await expect(rep.locator('.jh-unsaved')).toHaveCount(0);
  await ask.fill('最近睡不好，要不要去看醫生？');
  await cast.click();
  await expect(jv.locator('.card-head h2', { hasText: '健康、壓力、睡不好：' })).toBeVisible();
  await expect(rep).toHaveCount(0);
  await expect(jv).not.toContainText('undefined');
  await expect(jv).not.toContainText('[object Object]');
  expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
  expect(urls.some((u) => decodeURIComponent(u).includes('主管'))).toBe(false);
});

test('運勢：朗讀今天的重點（只用內建語音、可以停止），唸的內容和畫面一致；看這個月就唸這個月', async ({ page }) => {
  // 換成假的語音引擎：記下要唸的句子，不真的出聲；一個內建的台灣語音、一個雲端語音（不能被選到）
  await page.addInitScript(() => {
    window.__spoken = [];
    window.__voice = null;
    const voices = [{ name: 'Google 國語', lang: 'zh-TW', localService: false }, { name: 'Mei-Jia', lang: 'zh-TW', localService: true }];
    const fake = {
      getVoices: () => voices,
      speak(u) { window.__spoken.push(u.text); window.__voice = u.voice ? u.voice.name : null; window.__last = u; },
      cancel() { window.__cancelled = (window.__cancelled || 0) + 1; },
      addEventListener() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    window.SpeechSynthesisUtterance = function SpeechSynthesisUtterance(text) { this.text = text; };
  });
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  const btn = page.locator('#today-hero').getByRole('button', { name: '朗讀今天的重點' });
  await btn.click();
  await expect(page.locator('#today-hero').getByRole('button', { name: '停止朗讀' })).toHaveAttribute('aria-pressed', 'true');
  const spoken = (await page.evaluate(() => window.__spoken)).join('');
  expect(await page.evaluate(() => window.__voice)).toBe('Mei-Jia');
  // 標題、日期、等級和為什麼、把握都唸（只聽不看的人才知道這一天是順是守）
  expect(spoken).toContain('早安，小明。11月25日星期三，');
  await expect(page.locator('#today-hero .verdict b')).toHaveText('偏守');
  expect(spoken).toContain('偏守：八字好壞參半，占星看要守，把握普通。');
  // 唸的就是畫面上「老師說今天」那一段，每一段都唸到（吉時表、幸運小物、瑪雅印記收在推算過程，不另外拼一份稿）
  const heard = spoken.replace(/\s/g, '');
  const flat = (t) => speakable(t).replace(/\s/g, '');
  expect(heard).toContain(flat(await page.locator('#today-hero .story-lead').textContent()));
  const paras = page.locator('#today-hero .story-p');
  expect(await paras.count()).toBeGreaterThan(2);
  for (const p of await paras.all()) expect(heard).toContain(flat(`${await p.locator('.story-k').textContent()}：${await p.locator('span').textContent()}`));
  // 唸完（最後一句的 onend）按鈕恢復；唸到一半按停止也會恢復
  await page.evaluate(() => window.__last.onend());
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await btn.click();
  await page.locator('#today-hero').getByRole('button', { name: '停止朗讀' }).click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.__cancelled)).toBeGreaterThan(0);
  // 唸到一半換到這個月：先停掉，再按唸的是這個月
  await btn.click();
  await page.evaluate(() => { window.__spoken = []; window.__cancelled = 0; });
  await span(page, '這個月');
  const month = page.locator('#today-hero').getByRole('button', { name: '朗讀這個月的重點' });
  await expect(month).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.__cancelled), '換到別段先停掉').toBeGreaterThan(0);
  await month.click();
  const heardMonth = (await page.evaluate(() => window.__spoken)).join('').replace(/\s/g, '');
  expect(heardMonth).toContain('這個月的運勢。');
  expect(heardMonth).toContain(flat(await page.locator('#today-hero .story-lead').textContent()));
});

test('運勢第一屏：等級、結論和第一段重點不用捲就看得到、等級旁寫出各系統怎麼看、日期行有節氣；農民曆凶日不寫「諸事大吉」、也不影響等級（V2 第 4 輪）', async ({ page }) => {
  // 改以前 12/18 的王小明：第一句「今天諸事大吉：天時人和都到位，是出手的好日子。」，下一段「要小心」寫「農民曆凶日，大事宜低調」；
  // 農民曆的日子大家都一樣，卻每天加減 4 分算進個人的分數；有一家說順、另一家說要守的日子，只看得到一個合起來的分數
  await seed(page);
  const hero = page.locator('#today-hero');
  const lead = hero.locator('.story-lead');
  const dateLine = hero.locator('p').first();
  const open = async (day) => {
    await page.clock.setFixedTime(new Date(`${day}T10:00:00+08:00`));
    await page.goto('/');
    await settled(page, 'today');
  };
  await open('2026-12-18');
  await expect(hero.locator('.verdict b')).toHaveText('順');
  await expect(hero.locator('.verdict p')).toHaveText('八字、占星都看順・把握高');
  await expect(page.locator('.boot-wait'), '「還沒打開」那句話只在程式沒載到時才有').toHaveCount(0);
  await expect(lead).toHaveText('今天順，但不是辦大事的日子：小事放手做。');
  // 第一層的順序：工作、財運、感情 → 要小心 → 時機
  await expect(hero.locator('.story-k')).toHaveText(['工作', '財運', '感情與人際', '要小心', '時機']);
  const care = hero.locator('.story-p').filter({ has: page.locator('.story-k', { hasText: /^要小心$/ }) });
  await expect(care).toContainText('農民曆今天是凶日（大家都一樣），大事挑吉時再辦。');
  await expect(dateLine).toHaveText('12/18（五）・農曆冬月初十');
  // 為什麼是「順」：兩家各看哪幾項；農民曆列在旁邊，不影響等級
  await openFold(page, 'today');
  const why = page.locator('#today-sides li');
  await expect(why.filter({ hasText: /^八字順/ })).toContainText('順的有天干屬火（喜用）、地支屬木（喜用）、生肖半合。加減後看順。');
  await expect(why.filter({ hasText: /^占星順/ })).toContainText('順的有月亮和你的本命月亮成六分相、月亮和你的本命天頂成六分相、月亮和你的本命金星成三分相。加減後看順。');
  await expect(why.filter({ hasText: /^農民曆/ })).toHaveText(/黑道日（白虎）；.*大家都一樣，不影響等級。$/);
  // 第一屏：最小的手機（320×568）也看得到等級、結論和第一段重點，不被底下的分頁列蓋住；三段都一樣；7 格的字都不斷行
  for (const [width, height, day, solar] of [[390, 664, '2026-12-19', '冬至前 3 天'], [320, 568, '2026-12-22', '今天冬至']]) {
    await page.setViewportSize({ width, height });
    await open(day);
    await expect(dateLine).toHaveText(new RegExp(`・${solar}$`));
    for (const label of ['今天', '這個月', '今年']) {
      await span(page, label);
      await settled(page, 'today');
      const m = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        return {
          width: innerWidth,
          bar: box('.tabbar').top,
          lead: box('#today-hero .story-lead').bottom,
          first: box('#today-hero .story-p').bottom,
          lines: [...document.querySelectorAll('#view-today .span-strip button > *')].filter((e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().height > 20).map((e) => e.textContent),
        };
      });
      expect(m.width).toBe(width);
      expect(m.lead, `${width} 寬${label}：結論要在第一屏`).toBeLessThan(m.bar);
      expect(m.first, `${width} 寬${label}：第一段重點要在第一屏`).toBeLessThan(m.bar);
      expect(m.lines, `${width} 寬${label}：7 格的字不能斷行、不能超出格子`).toEqual([]);
    }
  }
  // 12/22 喜神方「西北」今年有二黑：今天往哪邊走和一整年的擺設是兩件事，寫在幸運小物卡（方位旁邊）
  await span(page, '今天');
  await openFold(page, 'today');
  await expect(page.locator('#today-lucky .hint')).toContainText('方位取自當天農民曆，只管今天往哪邊走。西北今年有煞，長期擺東西照命盤的「開運佈置」。');
});

test('運勢：遇到困難直接到解惑，幸運小物直接到財位與開運擺設', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const tv = page.locator('#view-today');
  // 這兩個捷徑在推算過程的「各系統怎麼看」和「幸運小物」卡裡
  await openFold(page, 'today');
  await tv.getByRole('button', { name: '遇到困難？問一卦' }).click();
  await expect(page.locator('#oracle-jiehuo')).toBeVisible();
  await tab(page, 'today');
  await tv.getByRole('button', { name: '財位與開運擺設' }).click();
  await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('fengshui');
  await expect(page.getByRole('heading', { name: '開運佈置重點' })).toBeVisible();
});

test('今日：今天的瑪雅印記、和主印記的關係、下次銀河生日；直接到瑪雅曆，瑪雅密碼預設收起', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  // 今天的瑪雅印記在「看推算過程」裡
  await openFold(page, 'today');
  const card = page.locator('#today-maya');
  // 2026/11/25＝KIN 91 宇宙藍猴；1990/8/15 的主印記是 KIN 109 超頻紅月，18 天後（12/13）回到 KIN 109
  await expect(card.getByRole('heading', { name: '今天的瑪雅印記' })).toBeVisible();
  await expect(card).toContainText('KIN 91・宇宙藍猴');
  await expect(card.getByRole('img', { name: '今天的圖騰與調性：宇宙藍猴（KIN 91）' })).toBeVisible();
  await expect(card).toContainText('今天問自己：我如何超越？');
  await expect(card).toContainText('今天的圖騰和你的五大神諭沒有直接連結');
  await expect(card).toContainText('你的主印記是 KIN 109 超頻紅月；下次銀河生日 12/13（還有 18 天）');
  await card.getByRole('button', { name: '看我的瑪雅曆' }).click();
  const dv = page.locator('#view-destiny');
  await expect(dv.locator('.kin-no')).toHaveText('KIN 109');
  // 瑪雅密碼是另一套算法：預設收起；打開後勾雙胞胎分流會重畫，打開的狀態要留著
  const code = dv.locator('details.maya-code');
  await expect(code).toHaveJSProperty('open', false);
  await openFold(page, 'maya');
  await code.locator(':scope > summary').click(); // 裡面還有「白話解說」的小收合
  await expect(dv.locator('.maya-cell').first()).toBeVisible();
  await dv.locator('#maya-twin').check();
  await expect(dv.locator('details.maya-code')).toHaveJSProperty('open', true);
  expect(await page.evaluate(() => localStorage.getItem('star.v1.mayaCodeOpen'))).toBe('true');
  // 銀河生日當天
  await page.clock.setFixedTime(new Date('2026-12-13T10:00:00+08:00'));
  await page.reload();
  // 重新整理後推算過程照預設收起，卡要打開才做（2026-12-18 起）：再打開一次
  await tab(page, 'today');
  await openFold(page, 'today');
  await expect(page.locator('#today-maya')).toContainText('今天是你的銀河生日');
  await expect(page.locator('#today-maya')).not.toContainText('下次銀河生日');
});

test('人生時間軸：把要注意的日子加到手機行事曆（service worker 回 text/calendar、勾選會記住、內容不含生日、不連外）', async ({ page, browserName, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  await page.goto('/');
  // 等 service worker 接手這一頁：iPhone 要靠它回 text/calendar 才會問要不要加入行事曆
  if (browserName === 'chromium') await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('liunian');
  // 加到行事曆是對老師結論的動作：放在老師卡底下，不用打開「看每一年、每個月的細節」就按得到
  // （12/13 收摺疊時一度跟著時間軸收進去，E2E 抓到）
  const box = dv.locator('section.master #liunian-ics');
  await expect(page.locator('#fold-liunian')).not.toHaveAttribute('open', '');
  await expect(page.locator('#fold-liunian details.ics')).toHaveCount(0);
  await box.locator('summary').click();
  const count = box.locator('.ics-count');
  await expect(count).toHaveText(/共 \d+ 個提醒/);
  const total = Number((await count.textContent()).match(/共 (\d+) 個/)[1]);
  // 1990/8/15 卯時男命、2026/11/25：銀河生日 12/13、交大運 2028/8/10 都在預覽或清單裡
  await expect(box.locator('label.check')).toHaveCount(5);
  await expect(box.locator('.ics-list li').first()).toContainText('2026/');
  const merc = box.locator('label.check', { hasText: '水星逆行' });
  const nMerc = Number((await merc.textContent()).match(/・(\d+) 個/)[1]);
  expect(nMerc).toBeGreaterThan(0);
  await merc.locator('input').uncheck();
  await expect(count).toHaveText(new RegExp(`共 ${total - nMerc} 個提醒`));
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('star.v1.icsKinds')))).not.toContain('mercury');
  if (browserName === 'chromium') {
    // 等放進快取（勾選後非同步寫入），再按：桌機 Chromium 會把 text/calendar 當下載，iPhone Safari 會問要不要加入
    await page.waitForFunction(async () => {
      const res = await (await caches.open('star-ics')).match(new URL('cal/reminders.ics', document.baseURI).href);
      return !!res && !/SUMMARY:水星逆行/.test(await res.text()); // 流月的說明裡也會提到水逆，只看標題
    });
    const [dl] = await Promise.all([page.waitForEvent('download'), box.getByRole('button', { name: '加到行事曆' }).click()]);
    expect(dl.url()).toBe(`${baseURL}/cal/reminders.ics`); // service worker 回的，不是 blob
    const text = await readFile(await dl.path(), 'utf8');
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect((text.match(/BEGIN:VEVENT/g) || []).length).toBe(total - nMerc);
    expect(text).toContain('SUMMARY:銀河生日：KIN 109 超頻紅月');
    expect(text).toContain('DTSTART;VALUE=DATE:20280810');
    expect(text).not.toContain('SUMMARY:水星逆行');
    expect(text).not.toMatch(/1990|0815/);
    // 頁面留在原地
    await expect(count).toBeVisible();
    // 快取被清掉時（換手機、清除資料），那個網址給說明和回 App 的連結，不會去問伺服器
    await page.evaluate(() => caches.delete('star-ics'));
    await page.goto('/cal/reminders.ics');
    await expect(page.getByText('提醒檔已經過期了')).toBeVisible();
    await expect(page.getByRole('link', { name: '回到 App' })).toBeVisible();
    // 這一頁本來就回 404（檔案不在了），瀏覽器主控台會記一筆「Failed to load resource」，不算執行期錯誤
    errors = errors.filter((e) => !/status of 404.*\/cal\/reminders\.ics/.test(e));
  } else {
    // 不支援分享檔案時，「分享檔案」改開面板給下載連結
    await box.getByRole('button', { name: '分享檔案' }).click();
    await expect(page.locator('#sheet-body a[download="star-reminders.ics"]')).toBeVisible();
  }
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url))).toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
});

test('開運佈置：手機羅盤（iPhone 要權限、跟著轉、往哪轉、對準提示、換目標、Android 絕對方位；拒絕和沒感測器都有替代做法）', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  // 模擬直拿的 iPhone：第一次按「不允許」、第二次按「允許」。
  // 螢幕方向固定成直立：Linux 版 WebKit 的虛擬螢幕是橫的（angle 90），程式會照橫拿的手機多轉 90°
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'orientation', { configurable: true, value: { angle: 0, type: 'portrait-primary', addEventListener() {}, removeEventListener() {} } });
    let n = 0;
    if (!window.DeviceOrientationEvent) window.DeviceOrientationEvent = class extends Event {};
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve(n++ === 0 ? 'denied' : 'granted');
  });
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('fengshui');
  // 手機羅盤是動手找方位的工具：在外面的「開運佈置重點」卡，不跟羅盤圖收進推算過程（12/13 E2E 抓到收進去就找不到）
  const btn = dv.locator('section.card.feature').getByRole('button', { name: '用手機羅盤找方位' });
  await expect(page.locator('#fold-fengshui button', { hasText: '用手機羅盤找方位' })).toHaveCount(0);
  const sheet = page.locator('#sheet');
  await btn.click();
  await expect(sheet).toHaveAttribute('aria-label', '手機羅盤');
  await expect(page.locator('#sheet-title')).toHaveText('手機羅盤');
  await expect(sheet).toContainText('沒有拿到「動作與方向」的權限');
  await expect(sheet).toContainText('跳出詢問時選「允許」');
  await page.locator('#sheet-close').click();
  await btn.click();
  // iPhone 的事件：webkitCompassHeading（一般 Event 加屬性，各瀏覽器都能模擬）
  const ios = (v) => page.evaluate((hd) => { const e = new Event('deviceorientation'); Object.defineProperty(e, 'webkitCompassHeading', { value: hd }); window.dispatchEvent(e); }, v);
  const now = page.locator('.cp-now');
  const guide = page.locator('.cp-guide');
  await expect(guide).toHaveText('');
  await ios(100);
  await expect(now).toHaveText('手機頭朝：東（乙山 100°）');
  // 2026 年一白入中：九紫在東南、八白在東、五黃在南；太歲（午）也在南
  await expect(guide).toHaveText('往右轉 35°，就會對準東南的今年財星（九紫）');
  await expect(page.locator('.lp-rot')).toHaveAttribute('transform', 'rotate(-100.0 150 150)');
  await expect(page.locator('.lp-mark.on')).toHaveCount(1);
  // 羅盤縮到手機寬度，上面的字還是至少 12px（V2 U10）
  await resizeTo(page, 320);
  const { tiny, count } = await page.evaluate(textSizes, { root: '#sheet-body' });
  expect(tiny, '320 寬手機羅盤小於 12px 的字').toEqual([]);
  expect(count).toBeGreaterThan(40);
  await resizeTo(page, 390);
  await ios(200); // 一次轉超過 60° 直接跳過去
  await expect(guide).toHaveText('往左轉 65°，就會對準東南的今年財星（九紫）');
  await ios(135);
  await expect(guide).toHaveText('✓ 對準了：前面就是東南的今年財星（九紫）');
  await expect(guide).toHaveClass(/\bon\b/);
  await expect(page.locator('#sheet-body [aria-live="polite"]')).toHaveText('對準了，前面就是東南的今年財星（九紫）');
  // 換成要避開的五黃（南）
  await page.getByRole('combobox', { name: '要找哪個方位' }).selectOption('five');
  await expect(guide).toHaveText('往右轉 45°，就會對準南的五黃煞（要避開）');
  await expect(page.locator('.cp-legend')).toContainText('今年財星');
  await expect(page.locator('.cp-legend')).toContainText('太歲（避開）');
  await page.locator('#sheet-close').click();
  // Android：先來一筆全是 null 的絕對事件（沒有磁力計的情況），不能把之後的有效事件擋掉；有效的絕對事件用 360－alpha
  await btn.click();
  const android = (alpha) => page.evaluate((a) => { const e = new Event('deviceorientationabsolute'); Object.defineProperty(e, 'alpha', { value: a }); Object.defineProperty(e, 'absolute', { value: true }); window.dispatchEvent(e); }, alpha);
  await android(null);
  await android(180);
  await expect(now).toHaveText('手機頭朝：南（午山 180°）');
  await page.locator('#sheet-close').click();
  // 都沒有資料（電腦）：幾秒後說明替代做法
  await btn.click();
  await expect(now).toHaveText('收不到指南針的資料', { timeout: 10_000 });
  await expect(sheet).toContainText('內建的「指南針」App');
});

test('開運佈置：宅盤（選坐向和入住年排出山星向星、疊上今年飛星、存在手機；手機羅盤量坐向，靠近交界提醒兼向和出卦；清除；不連外）', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'orientation', { configurable: true, value: { angle: 0, type: 'portrait-primary', addEventListener() {}, removeEventListener() {} } });
    if (!window.DeviceOrientationEvent) window.DeviceOrientationEvent = class extends Event {};
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted');
  });
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  await page.goto('/');
  const open = async () => {
    await tab(page, 'destiny');
    await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('fengshui');
    // 宅盤要自己填坐向、入住年，收在「看羅盤方位、今年飛星和宅盤」裡
    await openFold(page, 'fengshui');
  };
  await open();
  const card = page.locator('#fs-house');
  const sit = card.getByRole('combobox', { name: '坐向' });
  const year = card.getByRole('combobox', { name: '入住年' });
  const clear = card.getByRole('button', { name: '清除坐向和入住年' });
  await expect(card.getByRole('heading', { name: '宅盤（玄空飛星）' })).toBeVisible();
  // 沒填：只有提示，不排盤
  await expect(card.locator('.xk-grid')).toHaveCount(0);
  await expect(card).toContainText('選好坐向和入住年');
  await expect(clear).toBeHidden();
  await sit.selectOption('子');
  await expect(card).toContainText('選好入住年');
  await expect(card.locator('.xk-grid')).toHaveCount(0);
  // 2010 年入住是八運：子山午向雙星到向。2026 年一白入中（五黃到南）；這個月（11/7～12/6）四綠入中
  await year.selectOption('2010');
  const grid = card.getByRole('group', { name: '子山午向的宅盤，上北下南' });
  const cells = grid.locator('.xk-cell');
  await expect(cells).toHaveText([
    '西北山5向2運9年2・月9', '北・坐山9向7運4年6・月4', '東北山7向9運2年4・月2',
    '西山6向1運1年3・月1', '房子中央山4向3運8年1・月8', '東山2向5運6年8・月6',
    '西南山1向6運5年7・月5', '南・向山8向8運3年5・月3', '東南山3向4運7年9・月7',
  ]);
  // 綠字是現在當運的九紫，紅字是要小心的五黃、二黑
  await expect(grid.locator('.now')).toHaveText(['山9', '向9']);
  await expect(cells.nth(5).locator('.bad')).toHaveText(['山2', '向5']);
  await expect(card.locator('p.gold')).toHaveText('子山午向・八運的房子（2010 年入住）');
  const advice = card.locator('ul.reasons').first().locator('li');
  await expect(advice.first()).toContainText('子山午向・雙星到向');
  await expect(advice.first()).toContainText('這是八運的盤；現在是九運');
  await expect(advice.filter({ hasText: '財星（當運的向星九紫）在東北' })).toHaveClass(/tone-good/);
  await expect(advice.filter({ hasText: '西北：二黑向星、五黃山星' })).toContainText('2026 年的二黑又飛到這裡');
  await expect(advice.filter({ hasText: '2026 年向首（南）有五黃、太歲' })).toHaveClass(/tone-bad/);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('star.v1.fsHouse')))).toEqual({ sit: '子', year: 2010, deg: null });
  // 重開還在
  await page.reload();
  await open();
  await expect(sit).toHaveValue('子');
  await expect(year).toHaveValue('2010');
  await expect(cells).toHaveCount(9);
  // 手機羅盤量坐向：頭朝 186°（午向，離丁只差 1.5°）＝兼向；收到方向之前不能按
  const measure = card.getByRole('button', { name: '用手機羅盤量坐向' });
  const ios = (v) => page.evaluate((hd) => { const e = new Event('deviceorientation'); Object.defineProperty(e, 'webkitCompassHeading', { value: hd }); window.dispatchEvent(e); }, v);
  const pick = page.getByRole('button', { name: '用這個方向當向' });
  await measure.click();
  await expect(page.locator('#sheet-title')).toHaveText('量坐向');
  await expect(page.locator('#sheet')).toContainText('站在大門內、面向門外');
  await expect(pick).toBeDisabled();
  await ios(186);
  await expect(page.locator('.cp-guide')).toHaveText('量到：子山午向（靠近丁，兼向）');
  await pick.click();
  await expect(page.locator('#sheet')).toBeHidden();
  await expect(measure).toBeFocused();
  await expect(sit).toHaveValue('子');
  await expect(card.locator('p.warn')).toHaveText(/^用手機羅盤量到向 186°：子山午向。離午和丁的交界只差 1\.5°（兼向）：很多老師會改用替卦/);
  // 23°：丑向、離癸只差 0.5°，而且癸在北、丑在東北＝出卦。八運未山丑向是旺山旺向，還有山星反吟、向星合十
  await measure.click();
  await ios(23);
  await expect(page.locator('.cp-guide')).toHaveText('量到：未山丑向（靠近癸，兼向）');
  await pick.click();
  await expect(sit).toHaveValue('未');
  await expect(card.locator('p.warn')).toContainText('跨到另一個方位，叫出卦');
  await expect(advice.first()).toContainText('未山丑向・旺山旺向');
  await expect(advice.filter({ hasText: '山星反吟' })).toHaveClass(/tone-bad/);
  await expect(advice.filter({ hasText: '向星合十' })).toHaveClass(/tone-good/);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('star.v1.fsHouse')))).toEqual({ sit: '未', year: 2010, deg: 23 });
  // 手動改坐向：量到的度數不算數了，兼向提醒拿掉
  await sit.selectOption('午');
  await expect(card.locator('p.warn')).toHaveCount(0);
  await expect(card.locator('p.gold')).toHaveText('午山子向・八運的房子（2010 年入住）');
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('star.v1.fsHouse')))).toEqual({ sit: '午', year: 2010, deg: null });
  // 再手動改回未山：舊的量測已經作廢，不能把 23° 的出卦提醒又叫回來
  await sit.selectOption('未');
  await expect(card.locator('p.gold')).toHaveText('未山丑向・八運的房子（2010 年入住）');
  await expect(card.locator('p.warn')).toHaveCount(0);
  // 清除：從手機拿掉
  await clear.click();
  await expect(card.locator('.xk-grid')).toHaveCount(0);
  await expect(sit).toHaveValue('');
  await expect(year).toHaveValue('');
  expect(await page.evaluate(() => localStorage.getItem('star.v1.fsHouse'))).toBeNull();
  await expect(card).not.toContainText(/undefined|NaN/);
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url)), '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('開運佈置：隔年 1 月（立春前）講「立春前還是 2026 年」的飛星並列出立春起 2027 年的方位，羅盤、飛星卡、宅盤、擺什麼都不寫「今年」；12 月照舊（第五十五輪）', async ({ page }) => {
  // 第五十五輪重現：2027-01-20 的佈置重點寫「2026 年的財星…」「「南」今年剛好是五黃、太歲所在」，羅盤叫「今年財星」，
  // 月曆上已經是 2027 年；兩週後立春（2/4）就換方位，畫面卻沒講換到哪裡
  await page.clock.setFixedTime(new Date('2027-01-20T10:00:00+08:00'));
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'orientation', { configurable: true, value: { angle: 0, type: 'portrait-primary', addEventListener() {}, removeEventListener() {} } });
    if (!window.DeviceOrientationEvent) window.DeviceOrientationEvent = class extends Event {};
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted');
    // 宅盤先選好：子山午向、2010 年入住（2026 年五黃、太歲在向首「南」）
    if (!localStorage.getItem('star.v1.fsHouse')) localStorage.setItem('star.v1.fsHouse', JSON.stringify({ sit: '子', year: 2010, deg: null }));
  });
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('fengshui');
  const feature = dv.locator('section.card.feature');
  const plan = feature.locator('ol.plan');
  await expect(feature.locator('.card-head .sub')).toHaveText('五行補「火」・2026 年（到 2/3）');
  // 第一句就講兩段時間各放哪裡，別動工也是
  await expect(feature.locator('#fs-lead')).toHaveText('立春（2/4）前，開運的東西先放在屋子的「東、東南」；立春起換到「南」。');
  await expect(feature.locator('#fs-head > li').filter({ hasText: '招財' })).toHaveText('招財立春（2/4）前財星在「東南、東」，立春起換到「房子中央、東南」：保持明亮乾淨，也可以放。');
  await expect(feature.locator('#fs-head > li').filter({ hasText: '別動工' })).toHaveText('別動工「南、北」立春（2/4）前不要動土、裝修，立春起換成「北、西南、東北」；這個月「東南」也先不要。');
  await expect(plan).toContainText('立春（2/4）前還是 2026 年的財星：九紫在「東南」、八白在「東」');
  await expect(plan).toContainText('立春前要避開：五黃在「南」');
  await expect(plan).toContainText('你的有利方位「南」立春前還是五黃、太歲所在。立春前那裡只做化解（金屬擺件、保持安靜），開運擺設先放在次要喜用「木」的方位「東、東南」。');
  await expect(plan).toContainText('立春（2/4）起換成 2027 年的飛星：九紫到「房子中央」、八白到「東南」；五黃到「北」，太歲在「西南」、歲破在「東北」。那天起擺設照新的方位調整：「南」不再有五黃、太歲，開運擺設可以放回「南」。');
  await expect(plan).not.toContainText('今年');
  await expect(feature).toContainText('會指出現在（立春前）的財星、你的生氣方和要避開的方位');
  await expect(dv.locator('p.warn', { hasText: '開運擺設先放' })).toHaveText('立春（2/4）前「南」有五黃、太歲，開運擺設先放「東、東南」；立春起可以放回「南」。');

  // 手機羅盤：選單和圖例寫「立春前財星」，提示句寫「東南的財星（九紫）」
  await feature.getByRole('button', { name: '用手機羅盤找方位' }).click();
  await expect(page.locator('#sheet-title')).toHaveText('手機羅盤');
  await page.evaluate(() => { const e = new Event('deviceorientation'); Object.defineProperty(e, 'webkitCompassHeading', { value: 100 }); window.dispatchEvent(e); });
  await expect(page.locator('.cp-guide')).toHaveText('往右轉 35°，就會對準東南的財星（九紫）');
  await expect(page.getByRole('combobox', { name: '要找哪個方位' }).locator('option').first()).toHaveText('立春前財星（九紫）：東南');
  await expect(page.locator('.cp-legend')).toContainText('立春前財星');
  await expect(page.locator('#sheet-body')).not.toContainText('今年');
  await page.locator('#sheet-close').click();

  // 推算過程：飛星卡、宅盤
  await openFold(page, 'fengshui');
  const fly = dv.locator('#fs-flying');
  await expect(fly.locator('.card-head .sub')).toHaveText('九宮飛星：用到 2/3，立春（2/4）起換 2027 年');
  await expect(fly.locator('p.warn')).toHaveText('太歲在南（午）、歲破在北：這兩個方位立春前避免動土、裝修，座位不要面向太歲。立春（2/4）起太歲換到西南、歲破換到東北。');
  const advice = dv.locator('#fs-house ul.reasons').first().locator('li');
  await expect(advice.filter({ hasText: '2026 年向首（南）有五黃、太歲' })).toContainText('大門這一邊立春（2/4）前別動工、別換門');
  await expect(advice.filter({ hasText: '西北：二黑向星、五黃山星' })).toContainText('2026 年的二黑又飛到這裡，和宅盤疊在一起，立春（2/4）前特別別動工、少久待。');

  // 換回 12 月：一字照舊
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('fengshui');
  await expect(plan).toContainText('2026 年的財星：九紫在「東南」、八白在「東」');
  await expect(plan).toContainText('你的有利方位「南」今年剛好是五黃、太歲所在。今年那裡只做化解');
  await expect(plan).not.toContainText('立春');
  await expect(feature.locator('.card-head .sub')).toHaveText('五行補「火」・2026 年');
  await expect(dv.locator('p.warn', { hasText: '開運擺設改放' })).toHaveText('2026 年「南」有五黃、太歲，今年開運擺設改放「東、東南」。');
  await openFold(page, 'fengshui');
  await expect(fly.locator('.card-head .sub')).toHaveText('九宮飛星：今年財星、五黃、太歲各在哪個方向');
  await expect(advice.filter({ hasText: '2026 年向首（南）有五黃、太歲' })).toContainText('大門這一邊今年別動工、別換門');
});

test('開運佈置：有利方位在歲破也提醒，改放的方位跳過碰上二黑的；飛星卡寫「座位不要面向太歲」；王小明照舊（第五十六輪）', async ({ page }) => {
  // 第五十六輪重現：小寶（虛構，2020/5/5）喜用水，2026 年「北」是歲破，佈置重點沒有提醒、擺什麼卡也沒寫改放哪裡；
  // 同一張表上面寫「歲破在北，避免動土裝修」。飛星卡寫「座位不要背對太歲」，和《欽定協紀辨方書》太歲「不可向之」相反
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  const at = '2026-12-19T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const KID = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  await seed(page, [ME, KID]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('fengshui');
  const feature = dv.locator('section.card.feature');
  const plan = feature.locator('ol.plan');
  const placeWarn = dv.locator('p.warn', { hasText: '開運擺設改放' });
  // 王小明：「南」五黃、太歲，次要「木」的東、東南都沒碰上，一字照舊
  await expect(plan).toContainText('注意：你的有利方位「南」今年剛好是五黃、太歲所在。今年那裡只做化解（金屬擺件、保持安靜），開運擺設改放在次要喜用「木」的方位「東、東南」。');
  await expect(placeWarn).toHaveText('2026 年「南」有五黃、太歲，今年開運擺設改放「東、東南」。');
  await openFold(page, 'fengshui');
  await expect(dv.locator('#fs-flying p.warn')).toHaveText('太歲在南（午）、歲破在北：這兩個方位今年避免動土、裝修，座位不要面向太歲。');
  // 小寶：「北」是歲破；次要「金」的「西北」是二黑，只放「西」
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(KID.id);
  await expect(feature.locator('.card-head .sub')).toHaveText('五行補「水」・2026 年');
  await expect(feature.locator('#fs-lead')).toHaveText('今年開運的東西放在屋子的「西」。');
  await expect(plan).toContainText('注意：小寶的有利方位「北」今年剛好是歲破所在。今年那裡只做化解（金屬擺件、保持安靜），開運擺設改放在次要喜用「金」的方位「西」（「西北」有二黑）。');
  await expect(placeWarn).toHaveText('2026 年「北」有歲破，今年開運擺設改放「西」。');
  await expect(plan).toContainText('2026 年的財星：九紫在「東南」、八白在「東」，這兩個方位保持明亮乾淨，擺黑曜石或水耕黃金葛。');
});

test('開運佈置：生氣、天醫、延年碰上太歲不叫人面向，吉方吉星碰上煞不叫人加強，養魚寫出實際方位，羅盤指出歲破和改放的方位（第五十七輪）', async ({ page }) => {
  // 第五十七輪重現：王小明（虛構，坎卦）2026 年延年在「南」，辦公座位卡寫「其次是天醫「東」或延年「南」」，方位卡寫延年「適合…談合作時坐的方向」
  // 「加強：放金屬…」，同一頁的飛星卡卻寫南是五黃、太歲，「座位不要面向太歲」；飛星卡還寫「北・六白：可以擺金屬」，北是歲破。
  // 小寶（虛構，2020/5/5）養魚寫「最好在你的生氣方或今年一白、九紫的方位」，生氣方西北是二黑。手機羅盤沒有歲破，喜用方位指到碰煞的那一個
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'orientation', { configurable: true, value: { angle: 0, type: 'portrait-primary', addEventListener() {}, removeEventListener() {} } });
    if (!window.DeviceOrientationEvent) window.DeviceOrientationEvent = class extends Event {};
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted');
  });
  const at = '2026-12-19T00:00:00.000Z';
  const raw = (y, m, d, time = '') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
  const KID = { id: 'p-9999999999999999', name: '小寶', gender: '男', relation: 'child', createdAt: at, raw: raw(2020, 5, 5, '10:00') };
  await seed(page, [ME, KID]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('fengshui');
  const desk = dv.locator('section.card', { has: page.locator('h2', { hasText: '辦公室與座位' }) });
  await expect(desk.locator('ul.reasons > li').first().locator('span').first()).toHaveText('面向你的生氣方「東南」最好；其次是天醫「東」。延年「南」今年是太歲所在，座位不要面向南。');
  const fold = await openFold(page, 'fengshui');
  const kua = fold.locator('#fs-direction ul.reasons > li');
  await expect(kua.filter({ hasText: '南・延年' })).toHaveText('南・延年（武曲金）：感情、人際、婚姻。適合主臥；今年這裡是太歲所在，約會、談合作時不要面向這裡。今年這裡有五黃、太歲：只做化解、保持安靜，先不加強。');
  await expect(kua.filter({ hasText: '北・伏位' })).toHaveText('北・伏位（輔弼）：穩定、讀書、靜心。適合書桌、神明桌。今年這裡有歲破：只做化解、保持安靜。');
  // 沒碰上的吉方照舊
  await expect(kua.filter({ hasText: '東南・生氣' })).toHaveText('東南・生氣（貪狼木）：財運、事業、升遷。辦公桌面向這裡、大門或常待的位置在這裡最好。加強：放綠色植物或木製品加強。');
  const fly = fold.locator('#fs-flying ul.reasons > li');
  await expect(fly.filter({ hasText: '北・六白武曲' })).toHaveText('北・六白武曲：偏財、貴人、權力。今年這裡是歲破所在：保持明亮乾淨就好，不另外擺東西。');
  await expect(fly.filter({ hasText: '東南・九紫右弼' })).toHaveText('東南・九紫右弼：喜慶、名聲。擺紅色、紫色物品或綠色植物，燈要亮。');
  // 手機羅盤：多了歲破；喜用「火」的南有五黃、太歲，指改放的次要喜用「木」
  const btn = dv.locator('section.card.feature').getByRole('button', { name: '用手機羅盤找方位' });
  const pick = page.getByRole('combobox', { name: '要找哪個方位' });
  await btn.click();
  await expect(pick.locator('option')).toHaveText(['今年財星（九紫）：東南', '今年財星（八白）：東', '你的生氣方（個人財位）：東南', '次要喜用「木」的方位：東', '要避開：五黃：南', '要避開：太歲：南', '要避開：歲破：北']);
  await page.locator('#sheet-close').click();
  // 小寶：生氣方西北是二黑、一白入中，養魚只推九紫的東南；喜用「水」的北是歲破，羅盤指次要喜用「金」的西
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(KID.id);
  await expect(dv.locator('section.card.feature .card-head .sub')).toHaveText('五行補「水」・2026 年');
  await expect(dv.locator('section.card', { hasText: '養魚：很適合養魚' }).locator('li', { hasText: '放在客廳或辦公室' })).toHaveText('放在客廳或辦公室的明亮處，最好在「東南」（今年九紫的方位）；不要放臥室、灶台旁、神桌下。今年「西北」（小寶的生氣方）有二黑，先不放。');
  await btn.click();
  // 羅盤面板開在分頁外面（#sheet），畫面層換名字管不到：生氣方那一項、圖例要自己寫小寶，整個面板不能剩「你」（V2 F3）
  await expect(pick.locator('option')).toHaveText(['今年財星（九紫）：東南', '今年財星（八白）：東', '小寶的生氣方（個人財位）：西北', '次要喜用「金」的方位：西', '要避開：五黃：南', '要避開：太歲：南', '要避開：歲破：北']);
  await expect(page.locator('#sheet-body .cp-legend')).toContainText('小寶的生氣方');
  await expect(page.locator('#sheet-body')).not.toContainText('你');
  await page.locator('#sheet-close').click();
  // 2032 年九紫在北是太歲、八白在南是歲破：羅盤不把它們當財位指過去；這個月九紫到西北（今年五黃）不叫人加強
  await page.clock.setFixedTime(new Date('2032-03-01T10:00:00+08:00'));
  await page.reload();
  await tab(page, 'destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('fengshui');
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(ME.id);
  await expect(dv.locator('section.card.feature .card-head .sub')).toHaveText('五行補「火」・2032 年');
  await expect(dv.locator('section.card.feature ol.plan')).toContainText('九紫到「西北」，那裡今年有五黃，保持乾淨就好、不加強擺設。');
  await btn.click();
  await expect(pick.locator('option')).toHaveText(['你的生氣方（個人財位）：東南', '次要喜用「木」的方位：東南', '要避開：五黃：西北', '要避開：太歲：北', '要避開：歲破：南']);
});

test('奇門遁甲：打開就是老師講這個時辰往哪走、自己順不順、哪個時辰最順；九宮盤在推算過程裡（上南下北，逐宮和外部排盤一致）、點格子看說明不重畫；年命落宮和這一天 13 個時辰；節氣交接的時辰可以看另一邊；換時辰、換日期、回到現在；不存東西、不連外（固定 2026-12-07 14:35）', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  await page.clock.setFixedTime(new Date('2026-12-07T14:35:00+08:00'));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.locator('#tool-grid > summary').click();
  await dv.locator('#tool-grid .tool-chip', { hasText: '奇門遁甲' }).click();
  // 老師的話在外面：總評、往哪走、自己順不順、今天哪個時辰；門、星、神這些推算收著
  const master = dv.locator('#qimen-master');
  const when = dv.locator('#qimen-when');
  await expect(master.locator('.card-head .sub')).toHaveText('現在・未時（13–15 點）');
  await expect(master.locator('.master-verdict')).toHaveText('這個時辰可以動，不用搶快：挑對方向，照計畫走就好。');
  await expect(master.locator('.sum-claim')).toHaveText(['往西北最順，事情打得開', '你自己平平：事情推不太動', '今天接下來對你最順：戌時（19–21 點）、亥時（21–23 點）']);
  await expect(when.locator('p.say')).toHaveText('未時（13–15 點）：你自己平平，往西北最順。');
  await master.locator('details.master-full > summary').click();
  await master.locator('details.master-basis > summary').click();
  await expect(master.locator('details.master-basis')).toContainText('出處：《煙波釣叟歌》的節氣歌訣（待考證）');
  const chart = dv.locator('#qimen-chart');
  const sum = chart.locator('.qm-summary');
  await expect(chart).toBeHidden();
  await openFold(page, 'qimen');
  // 預設是現在（台灣時間）：大雪 10:52 交接以後，乙卯日（符頭甲寅＝中元）癸未時
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 7 日 14:35（未時）');
  await settled(page, 'destiny');
  const keys = await page.evaluate(() => Object.entries(localStorage).sort());
  await expect(sum.locator('p.gold')).toHaveText('大雪・陰遁 7 局・中元');
  await expect(sum).toContainText('四柱：丙午年 庚子月 乙卯日 癸未時');
  await expect(sum).toContainText('值符天心轉到西南（坤）、值使開門轉到西北（乾）；旬空申酉，驛馬在巳。');
  await expect(sum).toContainText('八門伏吟');
  // 九宮上南下北（巽離坤／震中兌／艮坎乾）；每格的八神、九星、八門、天盤／地盤和單元測試裡外部排盤的那一張一樣
  const grid = chart.locator('.qm-grid');
  await expect(grid.locator('.qm-cell')).toHaveCount(9);
  await expect(grid.locator('.qm-cell').nth(4)).toContainText('地盤 庚');
  expect(await grid.locator('button.qm-cell').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')))).toEqual([
    '東南巽宮：太陰、天芮帶天禽、杜門，天盤癸庚、地盤辛，平；我的年命在這裡、驛馬',
    '南離宮：螣蛇、天柱、景門，天盤戊、地盤丙，平',
    '西南坤宮：值符、天心、死門，天盤己、地盤癸，平；旬空',
    '東震宮：六合、天英、傷門，天盤丙、地盤壬，卡',
    '西兌宮：九天、天蓬、驚門，天盤丁、地盤戊，卡；旬空',
    '東北艮宮：白虎、天輔、生門，天盤辛、地盤乙，順',
    '北坎宮：玄武、天沖、休門，天盤壬、地盤丁，順',
    '西北乾宮：九地、天任、開門，天盤乙、地盤己，順；值使門在這裡',
  ]);
  await expect(chart.locator('.qm-good')).toHaveText('這個時辰比較順的方向：西北（乾）、北（坎）、東北（艮）。西北、北今年有煞，長期擺東西照命盤的「開運佈置」。點格子看為什麼。');
  // 預設看最順的方向；點東南（年命那一宮）只換選取和說明
  const detail = chart.locator('.qm-detail');
  await expect(detail.locator('h3')).toHaveText('西北（乾6宮） 順');
  const se = grid.getByRole('button', { name: /^東南巽宮/ });
  await se.evaluate((el) => { el.dataset.mark = 'same'; });
  await se.click();
  await expect(se).toHaveAttribute('aria-pressed', 'true');
  await expect(grid.locator('button[aria-pressed="true"]')).toHaveCount(1);
  await expect(se).toHaveAttribute('data-mark', 'same');
  await expect(detail.locator('h3')).toHaveText('東南（巽4宮） 平');
  await expect(detail).toContainText('我的年命在這一宮。');
  await expect(detail).toContainText('天禽帶的天盤庚（甲申庚）：阻礙、對手、硬碰硬的事。');
  await expect(detail).toContainText('驛馬在這一宮');

  // 年命：八字年柱庚午（1990 年 8 月出生，立春後）→ 庚在天禽帶的天盤，落東南
  const life = dv.locator('#qimen-life');
  const lifeLine = life.locator('p', { hasText: '年命是' });
  await expect(lifeLine).toHaveText('庚午年生，年命是「庚」；14:35（未時）落在東南（巽宮） 平');
  const hours = when.locator('.hour');
  await expect(hours).toHaveCount(13);
  expect(await hours.evaluateAll((bs) => bs.map((b) => `${b.textContent}${b.classList.contains('good') ? '順' : b.classList.contains('bad') ? '卡' : '平'}`)))
    .toEqual(['早子平', '丑順', '寅平', '卯順', '辰平', '巳順', '午順', '未平', '申卡', '酉平', '戌順', '亥順', '晚子平']);
  await expect(hours.nth(7)).toHaveClass(/\bnow\b/);
  await expect(hours.nth(7)).toHaveAttribute('aria-pressed', 'true');
  await expect(when).toContainText('巳時（9–11 點）在 10:52 換節氣（小雪換成大雪），這一格照 10:00 的講。');
  // 點申時：老師的話、九宮盤、年命一起換；打開的「看完整解讀」照樣開著，焦點還在這一格
  await hours.nth(8).click();
  await expect(master.locator('.card-head .sub')).toHaveText('今天 申時（15–17 點）');
  await expect(master.locator('.master-verdict')).toHaveText('這個時辰別排大事：外面的路是通的，只是你狀況不在最好。');
  await expect(master.locator('details.master-full')).toHaveAttribute('open', '');
  await expect(hours.nth(8)).toBeFocused();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 7 日 申時（15–17 點）');
  await expect(when.getByRole('combobox', { name: '時辰' })).toHaveValue('shen');
  await expect(lifeLine).toHaveText('庚午年生，年命是「庚」；申時（15–17 點）落在西南（坤宮） 卡');
  // 巳時 10:52 交接：10 點排的是小雪那一邊，按一下看大雪那一邊（10:53）
  await hours.nth(5).click();
  await expect(sum.locator('p.gold')).toHaveText('小雪・陰遁 8 局・中元');
  await expect(master.locator('.qm-edge')).toContainText('這個時辰在 10:52 換節氣（小雪換成大雪），前後是兩張不同的盤：現在講的是小雪那一邊。');
  await master.getByRole('button', { name: '看大雪那一邊的盤' }).click();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 7 日 10:53（巳時）');
  await expect(sum.locator('p.gold')).toHaveText('大雪・陰遁 7 局・中元');
  await expect(master.getByRole('button', { name: '看小雪那一邊的盤' })).toBeVisible();
  // 下一個時辰、換日期（時辰不變）、回到現在
  await chart.getByRole('button', { name: '下一個時辰 ›' }).click();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 7 日 午時（11–13 點）');
  await chart.getByRole('button', { name: '下一個時辰 ›' }).click();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 7 日 未時（13–15 點）');
  // 換日期：時辰留在未時（不是跳回中午或現在）
  await when.getByLabel('日期').fill('2026-12-08');
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 8 日 未時（13–15 點）');
  await expect(master.locator('.card-head .sub')).toHaveText('明天 未時（13–15 點）');
  await expect(when.locator('h3')).toHaveText('12 月 8 日，哪個時辰對你順');
  await expect(when.locator('.hour.now')).toHaveCount(0);
  // 23 點換日（預設）時，晚子和隔天的早子是同一張盤：上一個／下一個時辰跳過，不會按了畫面沒變
  await when.getByRole('combobox', { name: '時辰' }).selectOption('zi1');
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 8 日 子時（23–24 點）');
  await chart.getByRole('button', { name: '下一個時辰 ›' }).click();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 9 日 丑時（1–3 點）');
  await chart.getByRole('button', { name: '‹ 上一個時辰' }).click();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 9 日 子時（0–1 點）');
  await chart.getByRole('button', { name: '‹ 上一個時辰' }).click();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 8 日 亥時（21–23 點）');
  await chart.getByRole('button', { name: '現在' }).click();
  await expect(sum.locator('h3')).toHaveText('2026 年 12 月 7 日 14:35（未時）');
  await expect(master.locator('.card-head .sub')).toHaveText('現在・未時（13–15 點）');
  // 盤是時間的、不是個資：看了、點了、換了都不存東西
  expect(await page.evaluate(() => Object.entries(localStorage).sort())).toEqual(keys);
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url)), '不可連到其他網站').toEqual([]);
});

test('AR 星空：跟著手機轉、對準月亮看說明、iPhone 指南針換算與校正、沒權限改拖曳、相機打不開有說明、定位、Esc 關閉；不連外', async ({ page, baseURL }) => {
  // 2026/11/25 晚上 8 點的台北：月亮在東方高 29°（雙子座 15°，滿月剛過）、土星在南方高 66°
  await page.clock.setFixedTime(new Date('2026-11-25T20:00:00+08:00'));
  await page.addInitScript(() => {
    if (!window.DeviceOrientationEvent) window.DeviceOrientationEvent = class extends Event {};
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve(window.__deny ? 'denied' : 'granted');
  });
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  await page.goto('/');
  await tab(page, 'me');
  const open = page.getByRole('button', { name: '看現在的天空（AR）' });
  await open.click();
  const ar = page.getByRole('dialog', { name: 'AR 星空' });
  await expect(ar).toBeVisible();
  await expect(ar.getByRole('button', { name: '關閉' })).toBeFocused();
  // 文字版清單（螢幕閱讀器也讀得到）
  await ar.locator('.ar-list summary').click();
  await expect(ar.locator('.ar-list-items')).toContainText('月亮：東方、高 29°（雙子座 15°，滿月）');
  await expect(ar.locator('.ar-list-items')).toContainText('土星：南方、高 66°');
  await expect(ar.locator('.ar-mine')).toContainText('你的太陽星座獅子座：');
  // Android：絕對方位。鏡頭朝方位 71.6°、高 29°（alpha＝360－71.6、beta＝90＋29）
  const fire = (type, v) => page.evaluate(([t, o]) => { const e = new Event(t); for (const [k, x] of Object.entries(o)) Object.defineProperty(e, k, { value: x }); window.dispatchEvent(e); }, [type, v]);
  await fire('deviceorientationabsolute', { alpha: 288.4, beta: 119, gamma: 0, absolute: true });
  const info = ar.locator('.ar-info');
  await expect(info).toContainText('月亮・雙子座 15°（滿月）');
  await expect(info).toContainText('情緒、安全感與家。東方、高 29°。');
  await fire('deviceorientationabsolute', { alpha: 186, beta: 150, gamma: 0, absolute: true });
  await expect(info).toContainText('土星・牡羊座 8°');
  await page.keyboard.press('Escape');
  await expect(ar).toHaveCount(0);
  await expect(open).toBeFocused();

  // iPhone：相對 alpha＋指南針。指南針偏了 20°（室內常見）→ 月亮不在中間 → 按「校正方向」用月亮對回來
  await open.click();
  await expect(ar).toBeVisible(); // AR 是按了才載入：畫面出來前送的方向事件沒人收
  await fire('deviceorientation', { alpha: 10, beta: 119, gamma: 0, webkitCompassHeading: 51.6 });
  await expect(info).toContainText('鏡頭朝：東北、高 29°');
  await ar.getByRole('button', { name: '校正方向' }).click();
  await expect(page.locator('#toast')).toHaveText('已用月亮校正方向（差了 20°）');
  await fire('deviceorientation', { alpha: 10, beta: 119, gamma: 0, webkitCompassHeading: 51.6 });
  await expect(info).toContainText('月亮・雙子座 15°');
  // 相機：測試瀏覽器沒有鏡頭 → 說明不開相機也能看，按鈕維持「開相機」
  await ar.getByRole('button', { name: '開相機' }).click();
  await expect(page.locator('#toast')).toContainText('不開相機也能看星空');
  await expect(ar.getByRole('button', { name: '開相機' })).toHaveAttribute('aria-pressed', 'false');
  // 定位：按了才問；只拿來算位置
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 22.63, longitude: 120.3 });
  await ar.getByRole('button', { name: '用我現在的位置' }).click();
  await expect(ar).toContainText('位置：目前位置（北緯 22.6°）');
  await ar.getByRole('button', { name: '關閉' }).click();
  await expect(ar).toHaveCount(0);

  // 沒給「動作與方向」權限：直接改拖曳，先對著月亮；拖了就換方向
  await page.evaluate(() => { window.__deny = true; });
  await open.click();
  await expect(ar.locator('.ar-status').first()).toContainText('沒有「動作與方向」權限：用手指拖曳畫面來看');
  await expect(ar.getByRole('button', { name: '校正方向' })).toBeHidden();
  await expect(info).toContainText('月亮・雙子座 15°');
  const box = await ar.locator('canvas.ar-sky').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 3, { steps: 5 });
  await page.mouse.up();
  await expect(info).toContainText('鏡頭朝：');
  await ar.getByRole('button', { name: '關閉' }).click();
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url))).toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
});

test('找東西更快：每頁的「跳到」標籤、往上滑才出現的回到頂端、名詞白話只在講解型的卡；命盤工具格（點了切換並收起）、紫微 12 宮大字地圖、八字十神關係圖', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const tv = page.locator('#view-today');
  // 運勢：外面只有主卡和兩條摺疊，不放「跳到」；打開摺疊，裡面一排「跳到」，
  // 點了捲到那張卡、焦點移到那張卡的標題（讀螢幕軟體也跟著到）
  await expect(tv.locator(':scope > nav.jump')).toHaveCount(0);
  await openFold(page, 'today');
  const jump = tv.locator('#fold-today nav.jump');
  await expect(jump.locator('.jump-chip').first()).toHaveText('各系統怎麼看');
  await jump.locator('.jump-chip', { hasText: '吉時表' }).click();
  await expect(page.locator(':focus')).toHaveText('吉時表：什麼時間做什麼');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  // 名詞白話：主卡沒有術語，不放按鈕；講解型的卡在標題右邊，點開才列出名詞（喜用、忌神出現在「各系統怎麼看」）
  await expect(tv.locator('#today-hero .gloss-btn')).toHaveCount(0);
  await tv.locator('#today-sides > .card-head > .gloss-btn').click();
  await expect(tv.locator('#today-sides > .gloss-panel dt', { hasText: '喜用' })).toBeVisible();
  const master = tv.locator('section.master').first();
  const gloss = master.locator(':scope > .card-head > .gloss-btn');
  await expect(gloss).toHaveAttribute('aria-expanded', 'false');
  await gloss.click();
  await expect(gloss).toHaveAttribute('aria-expanded', 'true');
  await expect(master.locator(':scope > .gloss-panel dt').first()).toBeVisible();
  // 回到頂端：往下滑（在讀）不出現、不擋字；往上滑才出現；按了回到最上面
  const toTop = page.locator('.to-top');
  await page.evaluate(() => window.scrollTo(0, innerHeight * 4));
  await frames(page);
  await expect(toTop).toBeHidden();
  await page.evaluate(() => window.scrollBy(0, -200));
  await expect(toTop).toBeVisible();
  await toTop.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(toTop).toBeHidden();

  // 命盤：打開工具格，19 個工具分四組；目前的工具標出來；工具選單那張卡不放名詞白話
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const grid = dv.locator('#tool-grid');
  await grid.locator('> summary').click();
  await expect(grid.locator('.tool-chip[aria-current="true"]')).toHaveText('綜合解讀');
  await expect(dv.locator('section.controls .gloss-btn')).toHaveCount(0);
  // 點「八字」：切過去、工具格收起來（選過一次就不再占第一屏），上面的下拉選單同步
  await grid.locator('.tool-chip', { hasText: '八字' }).click();
  await expect(dv.getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('bazi');
  await expect(dv.locator('#tool-grid')).not.toHaveAttribute('open', '');
  // 十神關係圖：中間是日主，五類字各有幾份、喜用還是忌神；圖的內容寫在 aria-label（讀螢幕軟體念得出來）
  await expect(dv.locator('#bazi-shishen svg.ssc')).toHaveAttribute('aria-label', /^十神關係圖：你的日主是壬水（身強）。生你的金是「印」（貴人、學習）1\.5 份，是忌神；.*你剋的火是「財」（錢、資源）0\.5 份，是喜用。$/);
  // 外面只剩老師怎麼看（一張不用「跳到」）；推算過程的摺疊裡列它自己的
  await expect(dv.locator('.destiny-out > nav.jump')).toHaveCount(0);
  await expect(dv.locator('#fold-bazi nav.jump .jump-chip')).toHaveText(['十神關係圖', '八字命盤', '五行與喜用神', '格局', '神煞', '大運']);
  // 紫微：12 宮大字地圖（宮名＋管什麼），點「財帛」捲到下面的放大說明
  await dv.locator('#tool-grid > summary').click();
  await dv.locator('#tool-grid .tool-chip', { hasText: '紫微' }).click();
  const map = dv.locator('#palace-map');
  await openFold(page, 'ziwei');
  await map.locator('summary').click();
  await expect(map.locator('.pal-map-cell')).toHaveCount(12);
  await expect(map.getByRole('button', { name: /^財帛：管/ })).toContainText('賺錢花錢');
  await map.getByRole('button', { name: /^財帛：管/ }).click();
  await expect(dv.locator('.palace-detail h3')).toContainText('財帛');
  await expect(dv.locator('.palace-detail h3')).toBeInViewport();
});

test('回到頂端不蓋住有焦點的元素（2026-12-20 CI：工作頁「跳到」第 5 顆橫向捲到右下角被蓋住）：亮著時焦點移到它的位置就收起；焦點在那裡時往上滑也不出來；焦點在別處照常出來', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const toTop = page.locator('.to-top');
  // 測試用的一排兩顆按鈕：左邊一顆、右邊一顆（右邊那顆和回到頂端在同一條直線上），前後墊高讓頁面夠長。
  // 放在 body 最後面：今日頁開 App 後還會重畫，放在分頁裡會被洗掉
  await expect(page.locator('#view-today .card.feature h2')).toBeVisible();
  await page.evaluate(() => {
    const gap = (h) => { const d = document.createElement('div'); d.style.height = `${h}px`; return d; };
    const btn = (id) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = id; b.style.width = '44px'; b.style.height = '44px'; return b; };
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.append(btn('qa-left'), btn('qa-right'));
    document.body.append(gap(3000), row, gap(2000));
  });
  // 右邊那顆的上緣要停在畫面的哪個高度 → 頁面捲到多少
  const place = (top) => page.evaluate((t) => Math.round(document.getElementById('qa-right').getBoundingClientRect().top + window.scrollY - t), top);
  const overlap = () => page.evaluate(() => {
    const a = document.getElementById('qa-right').getBoundingClientRect();
    const b = document.querySelector('.to-top').getBoundingClientRect();
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  });
  // 使用者看不看得到：右邊那顆正中間點到的是誰
  const atCenter = () => page.evaluate(() => {
    const r = document.getElementById('qa-right').getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).id || document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).className;
  });

  // 1) 按鈕亮著，焦點移到它的位置、頁面不上下捲（CI 那次「跳到」第 5 顆只在列裡橫向捲）：下一格畫面就收起
  const edge = await page.evaluate(() => innerHeight - parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom));
  const y1 = await place(edge - 44 - 4); // 貼著「捲進畫面」的下緣上方：焦點移過去瀏覽器不用捲
  await page.evaluate((y) => window.scrollTo(0, y + 200), y1);
  await frames(page);
  await page.evaluate((y) => window.scrollTo(0, y), y1);
  await expect(toTop).toBeVisible();
  expect(await overlap()).toBe(true);
  const tt = await toTop.boundingBox();
  // 焦點先在左邊那顆（不在按鈕的位置）：按鈕照常亮著
  await page.evaluate(() => document.getElementById('qa-left').focus());
  await frames(page);
  await expect(toTop).toBeVisible();
  await page.evaluate(() => document.getElementById('qa-right').focus());
  await frames(page);
  expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(y1);
  await expect(toTop).toBeHidden();
  expect(await atCenter()).toBe('qa-right');

  // 2) 焦點在右邊那顆，往上滑 30px 讓它移到按鈕的位置：按鈕不出來
  const y2 = await place(tt.y - 44 - 4);
  await page.evaluate((y) => window.scrollTo(0, y - 300), y2);
  await frames(page);
  await page.evaluate((y) => window.scrollTo(0, y), y2);
  await frames(page);
  await expect(toTop).toBeHidden();
  await page.evaluate(() => window.scrollBy(0, -30));
  await frames(page);
  // 右邊那顆現在在按鈕的位置上（第 1 段亮著時量的位置）：按鈕出來就會蓋住它
  const r2 = await page.locator('#qa-right').boundingBox();
  expect(r2.y < tt.y + tt.height && r2.y + r2.height > tt.y && r2.x < tt.x + tt.width && r2.x + r2.width > tt.x).toBe(true);
  await expect(toTop).toBeHidden();
  expect(await atCenter()).toBe('qa-right');

  // 3) 焦點換到左邊那顆再往上滑：按鈕照常出來（不是一律不出來）
  await page.evaluate(() => document.getElementById('qa-left').focus());
  await frames(page);
  await page.evaluate(() => window.scrollBy(0, -30));
  await expect(toTop).toBeVisible();
});

test('「跳到」補齊（12/8 介面盤點）：運勢的推算過程和挑日子各有一排，換到今年跟著換；工作頁跟著選擇重畫的卡、時辰不確定的兩張都在，重畫或多出卡後點了還跳得到；解惑起卦後也有', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  // 運勢：外面只有主卡和兩條摺疊，「跳到」放在摺疊裡，各列各的卡
  await settled(page, 'today');
  const tv = page.locator('#view-today');
  await expect(tv.locator(':scope > nav.jump')).toHaveCount(0);
  const DAY = ['各系統怎麼看', '老師怎麼看今天', '吉時表：什麼時間做什麼', '偏財運與幸運號碼', '今日幸運小物', '今天的瑪雅印記', '你的行運'];
  const PICK = ['想做的事挑哪天', '近期提醒', '農民曆與時辰吉凶'];
  await openFold(page, 'today');
  await expect(tv.locator('#fold-today nav.jump .jump-chip')).toHaveText(DAY);
  await openFold(page, 'pick');
  const pj = tv.locator('#fold-pick nav.jump');
  await expect(pj.locator('.jump-chip')).toHaveText(PICK);
  await pj.locator('.jump-chip', { hasText: '近期提醒' }).click();
  await expect(page.locator('h2:focus')).toHaveText('近期提醒');
  await expect(tv.locator('#reminders h2')).toBeInViewport();
  // 換到今年：推算過程換成今年的三張（多一張太陽回歸盤）；挑日子不分期間，照樣開著、不重做
  await page.evaluate(() => window.scrollTo(0, 0));
  await frames(page);
  await tv.locator('#reminders').evaluate((el) => { el.dataset.same = 'yes'; });
  await span(page, '今年');
  await openFold(page, 'year');
  await expect(tv.locator('#fold-year nav.jump .jump-chip')).toHaveText(['各系統怎麼看', '你的行運', '你的太陽回歸盤']);
  await expect(tv.locator('#fold-today')).toHaveCount(0);
  await expect(tv.locator('#fold-pick')).toHaveAttribute('open', '');
  await expect(tv.locator('#reminders')).toHaveAttribute('data-same', 'yes');
  await expect(pj.locator('.jump-chip')).toHaveText(PICK);

  // 工作與未來方向：老師總評、深入說明、綜合推薦包在跟著選擇重畫的外框裡，原本「跳到」漏掉這三張（正好是最長的）。
  // V2 U7 起逐個工作、逐年的細節收在「看推算過程」，外面和摺疊裡各一排、各列各的卡；摺疊裡還沒填工作時只有兩張，不放
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  await settled(page, 'destiny');
  const dj = dv.locator('.destiny-out > nav.jump');
  const cj = dv.locator('#fold-career nav.jump');
  await expect(dj.locator('.jump-chip')).toHaveText(['老師總評', '你的狀況', '你適合什麼工作（深入說明）', '你的興趣與性格']);
  await openFold(page, 'career');
  await expect(dv.locator('#fold-career > summary .pf-list')).toHaveText('你的綜合推薦、工作運：未來 30 年');
  await expect(cj).toBeHidden();
  // 改了選項，外框裡的卡整張換掉：標籤要跳到現在那一張（記住舊的卡，重畫後點了不會動）
  await dv.locator('#job-form > summary').click();
  await dv.locator('#job-plan').getByRole('combobox', { name: '你最在意的' }).selectOption('stable');
  await page.evaluate(() => window.scrollTo(0, 0));
  await dj.locator('.jump-chip', { hasText: '老師總評' }).click();
  await expect(page.locator('h2:focus')).toHaveText('老師總評');
  await expect(dv.locator('#job-master h2')).toBeInViewport();
  // 選了現在的工作，外框裡多出「選項比一比」「本事能去哪裡」：摺疊裡的「跳到」出來、列四顆，點了跳得到
  const form = dv.locator('#job-plan');
  await form.getByRole('button', { name: /^目前的工作/ }).click();
  await form.getByRole('searchbox', { name: '搜尋目前的工作' }).fill('會計');
  await form.locator('.job-hit', { has: page.locator('b', { hasText: /^會計$/ }) }).click();
  await expect(dj.locator('.jump-chip')).toHaveText(['老師總評', '你的狀況', '你適合什麼工作（深入說明）', '你的興趣與性格']);
  await expect(cj.locator('.jump-chip')).toHaveText(['你的選項比一比', '你的綜合推薦', '你的本事能去哪裡', '工作運：未來 30 年']);
  await cj.locator('.jump-chip', { hasText: '你的選項比一比' }).click();
  await expect(page.locator('h2:focus')).toHaveText('你的選項比一比');
  await expect(dv.locator('#job-compare h2')).toBeInViewport();

  // 時辰不確定（填了時間的人）：外面只有老師一張，不放「跳到」；推測、怎麼查、逐項比對收在摺疊裡，摺疊有自己的「跳到」
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('hours');
  await settled(page, 'destiny');
  await expect(dj).toHaveCount(0);
  await openFold(page, 'hours');
  const hj = dv.locator('#fold-hours nav.jump');
  await expect(hj.locator('.jump-chip')).toHaveText(['推測時辰（參考）', '怎麼找到真正的出生時間', '不管哪個時辰都一樣', '會跟著時辰變的']);
  await hj.locator('.jump-chip', { hasText: '會跟著時辰變的' }).click();
  await expect(page.locator('h2:focus')).toHaveText('會跟著時辰變的');
  await expect(dv.locator('#hours-vary h2')).toBeInViewport();

  // 解惑：外面是老師解卦一張（具體做法併進「先做這幾件事」）；起卦和排盤的四張收在摺疊裡，摺疊裡有自己的「跳到」
  await oracle(page, '解惑');
  const jv = page.locator('#oracle-jiehuo');
  await jv.getByRole('button', { name: '起卦' }).click();
  await settled(page, 'oracle');
  await expect(jv.locator('#jh-story')).toBeVisible();
  const jfold = await openFold(page, 'jiehuo');
  const jj = jfold.locator('nav.jump');
  await expect(jj.locator('.jump-chip')).toHaveText([/^梅花：.+→.+$/, '六爻細看：事情本身和應期', '你的命盤怎麼看這件事', '什麼時候比較順']);
  await jj.locator('.jump-chip', { hasText: '什麼時候比較順' }).click();
  await expect(page.locator('h2:focus')).toHaveText('什麼時候比較順');
  await expect(jv.locator('h2', { hasText: '什麼時候比較順' })).toBeInViewport();
});

test('拆大卡（12/8 介面盤點）：八字命盤以前一張 7 屏，拆成命盤、五行與喜用神、格局、神煞、大運，一個主題一張、都在「跳到」裡、都不超過 3 屏；大運不用點開', async ({ page }) => {
  await seed(page);
  await page.addInitScript(() => localStorage.setItem('star.v1.destinyTool', JSON.stringify('bazi')));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  // 命盤、五行、格局、神煞、大運收在「看推算過程」裡（12/13）：打開才量得到高度
  await openFold(page, 'bazi');
  await expect(dv.locator('table.pillars')).toBeVisible();
  // 量每張卡的高度（老師怎麼看另外處理：先給三行結論）；以前「我的八字命盤」一張 7.1 屏
  const tall = await dv.locator('.destiny-out section.card:not(.master)').evaluateAll((cs) => cs.map((c) => [(c.querySelector('h2') || {}).textContent, Math.round((c.getBoundingClientRect().height / innerHeight) * 10) / 10]));
  expect(tall.filter(([, n]) => n > 3)).toEqual([]);
  // 每張的內容放對地方：盤面和其他記號；「字面上缺土」和「缺的不一定要補」在同一張（不會只看到缺什麼就嚇到）、
  // 喜用神和調候並列；格局的印章；神煞列在標題下；大運直接攤開
  await expect(dv.locator('#bazi-chart')).toContainText(/空亡（日柱旬空）：寅卯/);
  // 存到紀錄、存成圖卡跟著老師卡留在外面（命盤卡收進摺疊後，以前要打開推算過程才存得了）
  await expect(dv.locator('#bazi-chart button', { hasText: '存到紀錄' })).toHaveCount(0);
  await expect(dv.locator('.destiny-out > section.master').getByRole('button', { name: '存到紀錄' })).toBeVisible();
  await expect(dv.locator('.destiny-out > section.master').getByRole('button', { name: '存成圖卡' })).toBeVisible();
  await expect(dv.locator('#bazi-yongshen')).toContainText('字面上缺：土');
  await expect(dv.locator('#bazi-yongshen')).toContainText('字面上缺的五行不一定要補');
  await expect(dv.locator('#bazi-yongshen').getByRole('heading', { name: /^調候用神：/ })).toBeVisible();
  await expect(dv.locator('#bazi-geju .seal')).toHaveText('偏印格');
  await expect(dv.locator('#bazi-shensha .card-head .sub')).toHaveText('你的盤上有：天乙貴人、羊刃、飛刃、桃花、驛馬、災煞');
  await expect(dv.locator('#bazi-dayun details')).toHaveCount(0);
  // 點「大運」：捲到大運那張、焦點在標題，目前這步運看得到
  await dv.locator('nav.jump .jump-chip', { hasText: '大運' }).click();
  await expect(page.locator('h2:focus')).toHaveText('大運');
  await expect(dv.locator('#bazi-dayun h2')).toBeInViewport();
  await expect(dv.locator('#bazi-dayun ol.dayun > li.current')).toBeVisible();
});

test('拆大卡（12/8 介面盤點）：人生時間軸的接下來 12 個月、八字流年細節只攤開最近的一個月、一年，其他收成一行（看得到日期和等級），點了才展開；每張都不超過 3 屏', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00+08:00'));
  await seed(page);
  await page.addInitScript(() => localStorage.setItem('star.v1.destinyTool', JSON.stringify('liunian')));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  // 時間軸、12 個月、流年細節收在「看每一年、每個月的細節」裡：打開才量得到高度、才分得出收起來的月份
  await openFold(page, 'liunian');
  const months = dv.locator('#life-months');
  await expect(months.locator('ol.months > li')).toHaveCount(12);
  // 以前 12 個月全部攤開（4.5 屏）、近 5 年全部攤開（3.6 屏）
  const tall = await dv.locator('.destiny-out section.card:not(.master)').evaluateAll((cs) => cs.map((c) => [(c.querySelector('h2') || {}).textContent, Math.round((c.getBoundingClientRect().height / innerHeight) * 10) / 10]));
  expect(tall.filter(([, n]) => n > 3)).toEqual([]);
  // 這個月攤開，其他 11 個月收起來，但一行裡看得到日期、干支月和等級
  await expect(months.locator('ol.months > li > details[open]')).toHaveCount(1);
  await expect(months.locator('ol.months > li').first().locator(':scope > details')).toHaveAttribute('open', '');
  // 月份裡面還有「其他傳統說法」的小摺疊，只認月份本身那一層
  const next = months.locator('ol.months > li').nth(1).locator(':scope > details');
  await expect(next.locator(':scope > summary')).toHaveText(/^\d+\/\d+～\d+\/\d+.+月.*(順|偏順|平|偏守|守)$/);
  await expect(next.locator(':scope > ul.reasons')).toBeHidden();
  await next.locator(':scope > summary').click();
  await expect(next.locator(':scope > ul.reasons')).toBeVisible();
  // 八字流年：今年攤開、後面 4 年收起來（標題列的徽章照樣看得到）
  const years = dv.locator('#life-liunian');
  await expect(years.locator('ol.liunian > li')).toHaveCount(5);
  await expect(years.locator('ol.liunian > li > details[open]')).toHaveCount(1);
  await expect(years.locator('.ln-head').first()).toContainText('2026（36 歲）丙午');
  const y2 = years.locator('ol.liunian > li').nth(1).locator(':scope > details');
  await expect(y2.locator('.ln-head .badge').first()).toBeVisible();
  await expect(y2.locator(':scope > p').first()).toBeHidden();
  await y2.locator(':scope > summary').click();
  await expect(y2.locator(':scope > p').first()).toBeVisible();
});

test('交運日（V2 A4）：2028/3/1 王小明還在走丁亥、8/10 才交戊子——大運卡的「目前」是丁亥並寫交運日，流年細節寫交接日，運勢的近期提醒寫 8/10 交戊子（以前交運那一年整年都算新運、提醒整個漏掉）；不連外', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2028-03-01T10:00:00+08:00'));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await seed(page);
  await page.addInitScript(() => localStorage.setItem('star.v1.destinyTool', JSON.stringify('bazi')));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await openFold(page, 'bazi');
  const cur = dv.locator('#bazi-dayun ol.dayun > li.current');
  await expect(cur).toHaveCount(1);
  await expect(cur.locator('b')).toHaveText('丁亥');
  await expect(cur).toContainText('29–38 歲（虛歲，2018/8/10 交運）');
  await expect(dv.locator('#bazi-dayun ol.dayun > li', { hasText: '戊子' })).toContainText('39–48 歲（虛歲，2028/8/10 交運）');
  // 流年細節：「目前大運」寫交運日和下一步什麼時候換；2028 年那一列寫交接日
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('liunian');
  await openFold(page, 'liunian');
  const ln = dv.locator('#life-liunian');
  await expect(ln.locator(':scope > p').first()).toHaveText('目前大運：丁亥（正財） 2018/8/10 交運（虛歲 29–38 歲），2028/8/10 換戊子');
  await expect(ln.locator('ol.liunian > li', { hasText: '2028（' }).locator('p.muted.small', { hasText: '大運' })).toHaveText('所在大運：丁亥，8/10 起換戊子');
  // 挑日子的近期提醒：一年內要交的大運寫交運日（排在最後，要按「顯示全部」）
  await tab(page, 'today');
  await openFold(page, 'pick');
  const remind = page.locator('#reminders');
  await remind.getByRole('button', { name: /^顯示全部/ }).click();
  await expect(remind.locator('ol.timeline')).toContainText('2028/8/10（四）起換大運：戊子（虛歲 39 歲）');
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url)), '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('上升交界（V2 G2）：06:15 出生早 7 分鐘上升就換成獅子座——「我的」星盤在上升底下提醒、綜合解讀開頭點出上升星座；06:40 出生不提醒（以前本命盤沒有交界提醒，八字、紫微、回歸盤都有）；不連外', async ({ page, baseURL }) => {
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  // 審查原文的例子 06:20 離換座（06:08）有 12 分鐘，不在和八字一樣的 10 分鐘範圍內，改用 06:15
  const early = { ...ME, raw: { ...ME.raw, time: '06:15' } };
  const late = { ...ME, id: 'p-0123456789abcdee', name: '小明', self: false, raw: { ...ME.raw, time: '06:40' } };
  // 時柱、紫微命宮和上升星座都在交界：綜合解讀要同時指到命盤上方和「我的」星盤
  const both = { ...ME, id: 'p-0123456789abcded', name: '阿明', self: false, raw: { ...ME.raw, day: 3, time: '09:05' } };
  await seed(page, [early, late, both]);
  await page.goto('/');
  await tab(page, 'me');
  const natal = page.locator('#me-natal');
  await expect(natal.getByText('上升：處女座')).toBeVisible();
  await expect(natal.locator('p.warn')).toHaveText('出生時間 06:15 只要早 7 分鐘（06:08 以前），上升就是獅子座，不是現在的處女座：十顆星的宮位全部差一格。出生證明的時間如果是約略記的，兩種都參考。');
  // 綜合解讀用到上升星座：開頭的交界提醒要點出來，並指到「我的」星盤（這張盤八字、紫微都不在交界）
  await tab(page, 'destiny');
  await expect(page.locator('#view-destiny section.master p.warn', { hasText: '出生時間靠近交界' })).toHaveText('出生時間靠近交界：上升星座可能不同，下面的解讀也會跟著變；細節看「我的」星盤的提醒。');
  // 06:40 離換座 31 分鐘：星盤和綜合解讀都不提醒
  await tab(page, 'me');
  await natal.getByRole('combobox', { name: '切換查看的人' }).selectOption(late.id);
  await expect(natal.locator('.person-switch select')).toHaveValue(late.id);
  await expect(natal.getByText('上升：處女座')).toBeVisible();
  await expect(natal.locator('p.warn')).toHaveCount(0);
  await tab(page, 'destiny');
  await expect(page.getByRole('heading', { name: '小明的老師解盤' })).toBeVisible();
  await expect(page.locator('#view-destiny section.master p.warn', { hasText: '出生時間靠近交界' })).toHaveCount(0);
  await tab(page, 'me');
  await natal.getByRole('combobox', { name: '切換查看的人' }).selectOption(both.id);
  await expect(natal.locator('p.warn')).toHaveText(/^出生時間 09:05 只要晚 4 分鐘（09:09 以後），上升就是天秤座，不是現在的處女座：/);
  await tab(page, 'destiny');
  await expect(page.getByRole('heading', { name: '阿明的老師解盤' })).toBeVisible();
  await expect(page.locator('#view-destiny section.master p.warn', { hasText: '出生時間靠近交界' })).toHaveText('出生時間靠近交界：時柱、紫微命宮、上升星座可能不同，下面的解讀也會跟著變；細節看八字、紫微命盤上方和「我的」星盤的提醒。');
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url)), '不可連到其他網站').toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET'), '不可送出資料（只能有 GET）').toEqual([]);
});

test('拆大卡（12/8 介面盤點）：姓名、開運佈置的方位、紫微重點和命盤、交叉分析的 9 個主題拆成一個主題一張，每張都不超過 3 屏、拆出來的卡都在「跳到」裡', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 以前（iPhone 13 大小）：姓名分析 4.3 屏（結果卡包在輸入卡裡）、方位 4.2、紫微重點 3.1、紫微命盤 3.2、9 個主題 3.3
  const tall = () => dv.locator('.destiny-out section.card:not(.master)').evaluateAll((cs) => cs
    .map((c) => [(c.querySelector('h2') || {}).textContent, Math.round((c.getBoundingClientRect().height / innerHeight) * 10) / 10])
    .filter(([, n]) => n > 3));
  // 姓名：分數在老師卡，五格、三才、唸法各自一張（以前包在輸入卡裡面，「跳到」看不到）
  await tool.selectOption('name');
  await expect(dv.locator('.name-chars .hz')).toHaveText(['王', '小', '明']);
  // 五格、三才、唸法是推算過程：收在摺疊裡，摺疊裡有自己的「跳到」；外面的「跳到」只列外面的卡
  await openFold(page, 'name');
  expect(await tall()).toEqual([]);
  await expect(dv.locator('section.card section.card')).toHaveCount(0);
  await expect(dv.locator('.destiny-out > nav.jump .jump-chip')).toHaveText(['老師怎麼看', '姓名分析', '藝名、筆名', '匿名試算']);
  await expect(dv.locator('#fold-name nav.jump .jump-chip')).toHaveText(['五格白話', /^三才「/, '唸法與音律']);
  // 存檔、圖卡在外面的老師卡
  await expect(dv.locator('#name-master').getByRole('button', { name: '存成圖卡' })).toBeVisible();
  // 改名字重新分析：結果卡整組換掉，不會多出一份
  const nameBox = dv.getByRole('textbox', { name: '姓名（含姓氏）' });
  await nameBox.fill('王大明');
  await dv.getByRole('button', { name: '分析', exact: true }).click();
  await expect(dv.locator('.name-chars .hz')).toHaveText(['王', '大', '明']);
  await expect(dv.locator('section.card', { has: page.getByRole('heading', { name: '五格白話' }) })).toHaveCount(1);
  await expect(dv.locator('#name-master')).toHaveCount(1);
  // 開運佈置：方位拆成「方位」（羅盤、八宅）和「今年的財位與煞位」（九宮飛星）
  await tool.selectOption('fengshui');
  await openFold(page, 'fengshui');
  await expect(dv.locator('#fs-flying .luoshu .ls-cell')).toHaveCount(9);
  await expect(dv.locator('#fs-direction')).toContainText('你的吉方與凶方（八宅）');
  expect(await tall()).toEqual([]);
  await expect(dv.locator('#fold-fengshui nav.jump .jump-chip')).toHaveText(['方位', '2026 年的財位與煞位', '宅盤（玄空飛星）']);
  // 紫微：大限和今年流年、命宮格局各自一張
  await tool.selectOption('ziwei');
  await openFold(page, 'ziwei');
  await expect(dv.locator('#ziwei-decades ol.decades > li.now')).toHaveCount(1);
  await expect(dv.locator('#ziwei-decades')).toContainText('2026 年的紫微流年');
  await expect(dv.locator('#ziwei-pattern ul.reasons li', { hasText: '機月同梁' })).toBeVisible();
  expect(await tall()).toEqual([]);
  await expect(dv.locator('#fold-ziwei nav.jump .jump-chip')).toHaveText(['紫微重點', '大限與流年', '紫微流月流日', '紫微命盤', '命宮格局']);
  // 交叉分析：9 個主題分三張；換「一個月」三張一起重畫，9 列都還在
  await tool.selectOption('cross');
  await openFold(page, 'cross');
  await expect(dv.locator('#cross-topics li.cross-row')).toHaveCount(9);
  expect(await tall()).toEqual([]);
  await expect(dv.locator('#fold-cross nav.jump .jump-chip')).toHaveText(['整體・事業・財運', '感情・家庭・健康', '交通・學業・人生變動']);
  await expect(dv.locator('#cross-topics-2 li.cross-row')).toHaveCount(3);
  await dv.locator('#cross-intro').getByRole('radiogroup', { name: '看多長的一段' }).locator('label', { hasText: '一個月' }).click();
  await expect(dv.locator('#cross-topics li.cross-row')).toHaveCount(9);
  await expect(dv.locator('#cross-topics-2 li.cross-row')).toHaveCount(3);
});

test('老師解盤先給三行結論（12/8 介面盤點）：斷語下面三點（結論＋怎麼做），原因、化解、圖表按「看完整解讀」才展開，每張不超過 1.6 屏；財運、工作、綜合解讀列斷語沒講的三點；配對的關係建議自己一張卡、換關係後完整解讀照樣開著', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00+08:00'));
  await seed(page, [ME, MOM]);
  await page.goto('/');
  // 以前（iPhone 13 大小）：財運 5.2 屏、工作深入說明 4.6、綜合解讀 4.4、八字 3.5、配對 4.6，滑不到最後的化解和「搭配看」
  const tallMasters = () => page.locator('.view:not([hidden]) section.card.master').evaluateAll((cs) => cs
    .map((c) => [(c.querySelector('h2') || {}).textContent, Math.round((c.getBoundingClientRect().height / innerHeight) * 100) / 100])
    .filter(([, n]) => n > 1.6));
  // 今日的老師卡在推算過程裡，打開才做；打開後也量得到高度
  await openFold(page, 'today');
  await expect(page.locator('#view-today section.master ol.master-sum > li')).toHaveCount(3);
  expect(await tallMasters()).toEqual([]);
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 財運：斷語已經講了正財型，三行是守財、最適合的方式、哪幾年；圖表、8 種方式、逐年表都收進完整解讀
  await tool.selectOption('topics');
  const m = page.locator('#topic-master');
  // 年份標在三行結論這一行（斷語不再講年份）。12/8 看，2026 的流年剩不到三個月，財運從 2027 起排（第三十七輪），
  // 這三年沒有特別旺的一年；「最旺」標在年份這一行，在第三十七輪那條看感情
  await expect(m.locator('.sum-claim')).toHaveText(['錢不會自己留下來：要靠方法守', '最適合：本業薪水、專業接案、長期投資', /^財運旺：2027（37 歲）、2034（44 歲）、2036（46 歲）/]);
  await expect(m.locator('ol.master-sum > li').first()).toContainText('怎麼做命裡沒有財庫：把「制度」當財庫');
  await expect(m.locator('ol.points')).toBeHidden();
  // 圖表也收在完整解讀裡。十神關係圖自己是打開的 details：WebKit 的 Playwright 只看最近一層 details，用結構判斷
  await expect(m.locator('details.master-full:not([open]) #topic-ssc svg.ssc')).toHaveCount(1);
  await expect(m.getByRole('heading', { name: '搭配看，看得更準' })).toBeVisible();
  expect(await tallMasters()).toEqual([]);
  const full = m.locator('details.master-full > summary');
  // 財運旺、守財的年份分成兩點（併成一點時結論超過 40 字）：範例盤兩種都有，共 6 點
  await expect(full).toHaveText('看完整解讀（6 個重點、推薦做法）');
  await full.click();
  await expect(m.locator('ol.points > li')).toHaveCount(6);
  await expect(m.locator('ol.points > li').first()).toBeVisible();
  await expect(m.locator('#topic-ssc svg.ssc')).toBeVisible();
  // 名詞白話照樣列出收起來那些段落用到的術語（財星只出現在完整解讀和圖表裡）
  await m.locator(':scope > .card-head > .gloss-btn').click();
  await expect(m.locator(':scope > .gloss-panel dt', { hasText: /^財星$/ })).toBeVisible();
  // 綜合解讀：斷語講了特質和工作方向，三行講斷語沒講的錢、感情、今年怎麼做（#287：特質那一點不再進三行）
  await tool.selectOption('reading');
  const syn = dv.locator('section.card.master', { has: page.getByRole('heading', { name: '我的老師解盤' }) });
  await expect(syn.locator('.sum-claim')).toHaveText(['財運：正財型', /^感情：/, '2026 年（36 歲）偏守：八字看要守，紫微沒有明顯的好壞']);
  // 老師叮嚀講了換運那一年，三行結論的「怎麼做」就不再講一次（12/13 加叮嚀時看得到的地方講兩次、卡片變 1.67 屏）
  await expect(syn.locator('.master-close')).toContainText('2028 年（38 歲）起要開始守');
  await expect(syn.locator('ol.master-sum')).not.toContainText('2028 年');
  expect(await tallMasters()).toEqual([]);
  // 八字：有要注意的點時，三行裡一定有一行是提醒（不會只列好話）
  await tool.selectOption('bazi');
  const bz = dv.locator('section.card.master');
  await expect(bz.locator('ol.master-sum > li')).toHaveCount(3);
  await expect(bz.locator('ol.master-sum > li.tone-bad')).toHaveCount(1);
  expect(await tallMasters()).toEqual([]);
  for (const t of ['liunian', 'ziwei', 'numerology', 'maya']) {
    await tool.selectOption(t);
    await expect(dv.locator('section.card.master ol.master-sum').first()).toBeVisible();
    expect(await tallMasters(), t).toEqual([]);
  }
  // 工作：深入說明的斷語講了天賦前兩名，三行是挑工作先問的三件事、行業、比較吃力的型態（#287：天賦不再進三行）
  await tool.selectOption('career');
  const fit = page.locator('#job-talent');
  await expect(fit.locator('.sum-claim')).toHaveText([/^適合.+的工作$/, /^行業挑屬/, /^比較吃力：/]);
  await expect(fit.locator('ol.points')).toBeHidden();
  expect(await tallMasters()).toEqual([]);
  // 配對：依關係換的建議和紅燈自己一張卡，不收進完整解讀（換關係要看得到變了什麼，保護自己的資訊不多藏一層）
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  await mv.getByRole('button', { name: '開始配對' }).click();
  const card = mv.locator('section.master');
  await expect(card.locator('ol.master-sum > li')).toHaveCount(3);
  expect(await tallMasters()).toEqual([]);
  const rel = mv.locator('#match-path');
  await expect(rel.getByRole('heading', { name: '交往中：要不要走向婚姻？' })).toBeVisible();
  await expect(rel.locator('summary', { hasText: '不管命盤怎麼說，先保護自己' })).toBeVisible();
  // 分數、老師怎麼看、你們現在的關係、看推算過程之間有間距（以前黏在一起）。
  // 等進場動畫播完再量：WebKit 在下一次畫面更新之前，剛加進來的分數卡和老師那塊都停在動畫起點（往下 16px、各自縮成 98.5%），
  // getBoundingClientRect 量到的是動畫中的位置、不是排版的間距（2026-12-09 CI 的 WebKit 量到 [37, 14]）
  await expect.poll(() => mv.locator('.match-result').evaluate((r) => r.getAnimations({ subtree: true }).every((a) => a.playState === 'finished')), { message: '配對結果的進場動畫播完' }).toBe(true);
  const gaps = await mv.locator('.match-result').evaluate((r) => {
    const cs = [...r.querySelectorAll('section.card, details.process-fold')].filter((c) => !c.parentElement.closest('details.process-fold')).map((c) => c.getBoundingClientRect());
    return cs.slice(1).map((c, i) => Math.round(c.top - cs[i].bottom));
  });
  expect(gaps).toEqual([14, 14, 14]);
  // 換關係會連老師解盤一起重畫（搭配看跟著換）：打開的完整解讀照樣開著，不然上面突然縮短、畫面跳走
  await card.locator('details.master-full > summary').click();
  const status = rel.getByRole('radiogroup', { name: '你們現在的關係' });
  await status.locator('label', { hasText: '已婚／同居' }).click();
  await expect(rel.getByRole('heading', { name: '已經結婚：老師不談分，談怎麼過得更好' })).toBeVisible();
  await expect(card.locator('details.master-full')).toHaveAttribute('open', '');
  await expect(card.locator('ol.points > li').first()).toBeVisible();
});

test.describe('內容安全政策', () => {
  // 離線快取接手頁面之後，page.route 攔不到頁面要的檔案（兩個瀏覽器都一樣）：探測用的 csp-probe.js 會真的去跟伺服器要、拿到 404。
  // 電腦忙的時候接手剛好排在插入探測檔之前，這條就紅（2026-12-22 WebKit 366 條一起跑時出現一次）；被不被擋和離線快取無關，不用它
  test.use({ serviceWorkers: 'block' });
  test('內容安全政策：程式就算想把生日送到別的網站或執行字串程式，瀏覽器也會擋下（請求根本沒送出）', async ({ page }) => {
    // 往外的請求最後怎麼了：Chromium 會先發出「要請求」的事件再擋下，所以看的是結果——一定要是被 CSP 擋、沒有真的連出去
    const outside = new Map();
    page.context().on('request', (q) => { if (!q.url().startsWith('http://127.0.0.1')) outside.set(q.url(), '還沒結束'); });
    page.context().on('requestfailed', (q) => { if (outside.has(q.url())) outside.set(q.url(), q.failure()?.errorText || '?'); });
    page.context().on('requestfinished', (q) => { if (outside.has(q.url())) outside.set(q.url(), '送出去了'); });
    await seed(page);
    await page.goto('/');
    await expect(page.locator('#today-hero')).toBeVisible();
    const r = await page.evaluate(async () => {
      const seen = [];
      const both = new Promise((resolve) => {
        document.addEventListener('securitypolicyviolation', (e) => {
          seen.push(e.effectiveDirective || e.violatedDirective);
          if (seen.includes('connect-src') && seen.includes('img-src')) resolve();
        });
      });
      const fetched = await fetch('https://example.invalid/collect?birth=1990-08-15').then(() => 'sent', () => 'blocked');
      new Image().src = 'https://example.invalid/pixel.gif?birth=1990-08-15';
      // 等兩個違規事件都到（瀏覽器排進工作佇列才送）；5 秒還沒到就照目前結果判斷
      await Promise.race([both, new Promise((done) => setTimeout(done, 5000))]);
      return { fetched, seen };
    });
    expect(r.fetched).toBe('blocked');
    // 字串當程式執行（eval）：要用一般的 <script> 檔測，page.evaluate 走除錯通道、本來就不受 CSP 管
    await page.route('**/csp-probe.js', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: "try { window.cspProbe = String(eval('1 + 1')); } catch (e) { window.cspProbe = e.name; }",
    }));
    await page.addScriptTag({ url: '/csp-probe.js' });
    expect(await page.evaluate(() => window.cspProbe)).toBe('EvalError');
    expect(r.seen).toEqual(expect.arrayContaining(['connect-src', 'img-src']));
    await expect.poll(() => [...outside].filter(([, how]) => !/CSP|Content Security Policy|blocked/i.test(how)), { message: '往外的請求一定要被 CSP 擋下' }).toEqual([]);
    // 上面是故意的違規：主控台裡這幾筆「被擋下」是預期中的，不算這個測試的錯誤
    errors = errors.filter((e) => !/example\.invalid|unsafe-eval|CSP 擋下：script-src eval/.test(e));
  });
});

/**
 * 找功能帶到的那一段：看得到、而且停在標題列下面（不是只露出一角）。
 * 捲完才把焦點給標題（scroll-to.js）：等焦點到了再量，量的是停下來的位置；沒有標題的卡（我的本命星盤）等位置對了就好。
 */
async function landed(page, id) {
  const el = page.locator(`#${id}`);
  await expect(el, `${id} 要看得到`).toBeVisible();
  // 收起來的段落（顯示與動畫、紫微 12 宮放大說明）要打開，不是只捲到標題。
  // id 在 summary 上的（備份與隱私）：summary 收著也看得到，要另外看外面的 details 有沒有打開
  const tag = await el.evaluate((n) => n.tagName);
  if (tag === 'DETAILS') await expect(el, `${id} 要打開`).toHaveAttribute('open', '');
  if (tag === 'SUMMARY') await expect.poll(() => el.evaluate((n) => n.parentElement.open), { message: `${id} 外面的 details 要打開` }).toBe(true);
  const head = await el.evaluate((n) => !!(n.tagName === 'DETAILS' ? n.querySelector(':scope > summary') : n.tagName === 'SUMMARY' ? n : n.querySelector('h2, h3')));
  if (head) await expect.poll(() => el.evaluate((n) => n.contains(document.activeElement)), { message: `${id} 的標題要拿到焦點` }).toBe(true);
  await expect.poll(() => el.evaluate((n) => Math.round(n.getBoundingClientRect().top)), { message: `${id} 要停在畫面上方` }).toBeLessThanOrEqual(140);
  expect(await el.evaluate((n) => n.getBoundingClientRect().top), `${id} 不能被捲過頭`).toBeGreaterThanOrEqual(0);
}
/** 命盤工具格裡的找功能（沒攤開就先攤開） */
async function findBox(page) {
  await tab(page, 'destiny');
  const grid = page.locator('#tool-grid');
  if (!(await grid.evaluate((d) => d.open))) await grid.locator('> summary').click();
  return { grid, box: grid.getByRole('searchbox', { name: '找功能' }), status: grid.getByRole('status'), hits: grid.locator('.job-hit') };
}

test('第一次進命盤（V2 第 4 輪）：結論在第一屏，工具只露出「整體分析」一排、其他收在「看全部工具」；選過就不再佔第一屏；工具格和選單照四組分；一個人時也寫正在看誰', async ({ page }) => {
  await seed(page);
  const dv = page.locator('#view-destiny');
  const first = dv.getByRole('navigation', { name: '整體分析' });
  const grid = dv.locator('#tool-grid');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 以前第一次進來整個工具格攤開：390 寬結論在 832、320 寬在 1039，都要先捲一屏才看得到
  for (const [width, height] of [[390, 664], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await tab(page, 'destiny');
    await settled(page, 'destiny');
    const at = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      return { top: box('#view-destiny .master-verdict').top, bottom: box('#view-destiny .master-verdict').bottom, bar: box('.tabbar').top };
    });
    if (width === 390) expect(at.bottom, '390 寬：結論整段都在分頁列上面').toBeLessThanOrEqual(at.bar);
    expect(at.top, `${width} 寬：結論在第一屏`).toBeLessThan(at.bar);
    // 一排：放不下的往右滑，不換成好幾行；用鍵盤移到最後一顆會整顆捲進來
    await expect(first.locator('.tool-chip')).toHaveText(['綜合解讀', '交叉分析', '人生時間軸', '人生專題', '工作方向']);
    expect(new Set(await first.locator('.tool-chip').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))).size, `${width} 寬：只有一排`).toBe(1);
    await first.locator('.tool-chip').last().focus();
    await expect(first.locator('.tool-chip').last()).toBeInViewport({ ratio: 1 });
  }
  await expect(first.locator('.tool-chip[aria-current="true"]')).toHaveText('綜合解讀');
  // 只有一個人：也寫正在看誰（沒有別人可以換，不寫「換人在右上角」）
  await expect(dv.locator('section.controls .field-label').first()).toHaveText('工具（正在看：我）');
  // 打開「看全部工具」：四組 19 個都在裡面，外面那一排收起來（同一顆不列兩次）；按的那一行停在原地，不會從手指底下跑掉
  await expect(grid).not.toHaveAttribute('open', '');
  const summary = grid.locator('> summary');
  const y = (await summary.boundingBox()).y;
  await summary.click();
  await expect(first).toBeHidden();
  expect(Math.abs((await summary.boundingBox()).y - y)).toBeLessThan(1);
  const groups = await grid.locator('.tool-group').evaluateAll((els) => els.map((g) => [g.querySelector('.tool-group-label').textContent, g.querySelectorAll('.tool-chip').length]));
  expect(groups).toEqual([['整體分析', 5], ['命理核心', 8], ['時空風水', 2], ['人與生活', 4]]);
  // 下拉選單照同樣的四組、同樣的順序
  const ids = await tool.locator('optgroup').evaluateAll((els) => els.map((g) => [g.label, g.children.length]));
  expect(ids).toEqual(groups);
  // 收起來再選外面那一排的：選過一次就不再佔位置，工具格也收著
  await summary.click();
  await first.locator('.tool-chip', { hasText: '工作方向' }).click();
  await expect(tool).toHaveValue('career');
  await expect(first).toHaveCount(0);
  await expect(grid).not.toHaveAttribute('open', '');
  // 重新打開 App：選過了，一樣只有收著的工具格
  await page.goto('/');
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  await expect(first).toHaveCount(0);
  await expect(grid).not.toHaveAttribute('open', '');
});

/** 某個元件在畫面上的上下緣，和分頁列的上緣（結論要在它上面才看得到） */
const onScreen = async (loc) => {
  // settled() 只等內容不再變動：WebKit 忙的時候卡片還停在進場動畫的起點（往下 16px），結論底緣量成 612，停下來其實是 592
  await animationsDone(loc.page());
  return loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), bar: Math.round(document.querySelector('.tabbar').getBoundingClientRect().top) };
  });
};

test('長頁結論在第一屏（V2 第 5 輪 U7、U9、5B）：工作方向一打開就是老師總評，表單收在下面；奇門一打開就是老師講這個時辰，不是九宮盤；樂透一打開就是號碼和老師的話；配對按下「開始配對」就看到分數和老師怎麼看——以前要再滑兩三屏', async ({ page }) => {
  const MOM_P = { ...MOM, self: false, relation: 'parent' };
  await seed(page, [ME, WIFE, MOM_P]);
  const mv = page.locator('#oracle-match');
  const start = () => mv.getByRole('button', { name: '開始配對' }).click();
  for (const [width, height] of [[390, 664], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await tab(page, 'destiny');
    await page.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
    await settled(page, 'destiny');
    const seen = { 工作方向: await onScreen(page.locator('#job-master .master-verdict')) };
    // 表單收著，標題下面寫要填什麼；順序：總評 → 你的狀況
    await expect(page.locator('#job-form')).not.toHaveAttribute('open', '');
    await page.getByRole('combobox', { name: '選擇命理工具' }).selectOption('qimen');
    await settled(page, 'destiny');
    seen.奇門 = await onScreen(page.locator('#qimen-master .master-verdict'));
    await oracle(page, '配對');
    await start();
    await expect(mv.locator('.match-result .master-verdict')).toBeVisible();
    await settled(page, 'oracle');
    seen['配對（快速）'] = await onScreen(mv.locator('.match-result .master-verdict'));
    await mv.locator('.seg label', { hasText: '精準' }).click();
    await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(WIFE.id);
    await start();
    // 八字合婚算好會把老師解盤重畫一次：等到重畫完再量，量到的才是停下來的位置
    await expect(mv.locator('.match-result .master-box')).toContainText('星盤＋八字');
    await settled(page, 'oracle');
    seen['配對（配偶）'] = await onScreen(mv.locator('.match-result .master-verdict'));
    // 家人不套情侶的老師解盤：最關鍵的連結那句就是結論，和分數在同一張卡
    await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(MOM.id);
    await start();
    await expect(page.locator('#match-not-couple')).toBeVisible();
    await settled(page, 'oracle');
    seen['配對（家人）'] = await onScreen(mv.locator('.match-result .score-hero .summary'));
    // 樂透先給號碼，老師的話在下面一張：320×568 只放得下號碼
    await oracle(page, '樂透');
    await expect(page.locator('#lotto-master .master-verdict')).toBeVisible();
    await settled(page, 'oracle');
    seen['樂透（號碼）'] = await onScreen(page.locator('#oracle-lotto .balls'));
    if (width === 390) seen['樂透（老師）'] = await onScreen(page.locator('#lotto-master .master-verdict'));
    for (const [where, { top, bottom, bar }] of Object.entries(seen)) {
      expect(top, `${width} 寬 ${where}：結論不能躲在頁首後面`).toBeGreaterThan(60);
      expect(top, `${width} 寬 ${where}：結論在第一屏`).toBeLessThan(bar);
      if (width === 390) expect(bottom, `390 寬 ${where}：結論整段都在分頁列上面`).toBeLessThanOrEqual(bar);
    }
  }
});

test('填工作方向的表單（V2 第 5 輪 U7）：每選一項，上面的老師總評跟著變長變短，正在選的那一格停在原地；加到想做的工作，清單也停在原地；存檔帶回總評', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('career');
  await settled(page, 'destiny');
  const summary = dv.locator('#job-form > summary');
  await summary.click();
  const form = dv.locator('#job-plan');
  const { still, near, jumps, changed } = stayPut(page, dv.locator('#job-master'));
  // 從還沒填到選了現在的工作：總評整段換掉，變化最大
  await form.getByRole('button', { name: /^目前的工作/ }).click();
  await form.getByRole('searchbox', { name: '搜尋目前的工作' }).fill('會計');
  const hit = form.locator('.job-hit', { has: page.locator('b', { hasText: /^會計$/ }) });
  await near(hit);
  await still('目前的工作＝會計', summary, () => hit.click());
  for (const name of ['這份工作做了多久', '你最在意的', '換工作時收入變少，能撐多久']) {
    const pick = form.locator('.field', { hasText: name }).locator('select').first();
    await near(pick);
    for (const value of await pick.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean))) {
      await still(`${name}＝${value}`, pick, () => pick.selectOption(value));
    }
  }
  // 總評真的有跟著變長變短，不然這條什麼都沒測到
  expect(changed(), '總評的高度變過幾次').toBeGreaterThanOrEqual(3);
  expect(jumps, '選了一項，按的地方跑掉').toEqual([]);
  // 「加到想做的工作」在摺疊裡的綜合推薦：總評、表單、選項卡都變長，前面幾項的字也跟著變。
  // 加進去的那一項從推薦清單拿掉、下一項補上來：補上來的要停在同一格，不是整張清單跑掉
  await openFold(page, 'career');
  const fifth = dv.locator('#job-recommend > ul.reasons > li').nth(4);
  const added = await fifth.locator('> b').textContent();
  const add = fifth.getByRole('button', { name: '加到想做的工作' });
  await near(add);
  await still('加到想做的工作', fifth, () => add.click());
  await expect(dv.locator('#job-compare .opt-head b')).toHaveText(['會計', added]);
  await expect(fifth.locator('> b')).not.toHaveText(added);
  expect(jumps, '加了想做的工作，按的那一格跑掉').toEqual([]);
  // 存檔：表單收起、帶回老師總評（填完就是想看老師怎麼說）
  await form.getByRole('button', { name: '存到我的資料' }).click();
  await expect(dv.locator('#job-form')).not.toHaveAttribute('open', '');
  await expect(dv.locator('#job-master h2')).toBeFocused();
  await expect(dv.locator('#job-master .master-verdict')).toBeInViewport();
});

test('奇門換時辰（V2 第 5 輪 5B）：點時辰、按上一個下一個、換日子，上面老師的話跟著變長變短，按的地方停在原地；半夜講先睡、過去的時辰只回頭對照；看孩子換成孩子的事', async ({ page }) => {
  const KID = { ...ME, id: 'p-00000000000000cc', name: '小寶', self: false, relation: 'child', raw: { ...ME.raw, era: 'ad', year: 2020, month: 5, day: 5, time: '10:00' } };
  await seed(page, [ME, KID]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('qimen');
  await settled(page, 'destiny');
  const master = dv.locator('#qimen-master');
  const when = dv.locator('#qimen-when');
  const { still, near, jumps, changed } = stayPut(page, master);
  const strip = when.locator('.qm-hours');
  await near(strip);
  for (const id of ['zi0', 'mao', 'chen', 'wu', 'shen', 'hai', 'zi1']) {
    const cell = when.locator(`.hour[data-slot="${id}"]`);
    await still(`點 ${id}`, strip, () => cell.click());
    await expect(cell).toHaveAttribute('aria-pressed', 'true');
    await expect(cell, '整排重畫後，焦點還在剛剛按的那一格').toBeFocused();
    // 固定的時鐘是 12/18 早上 10 點：0 點、5 點、7 點那三個時辰已經過了；晚上 11 點以後是睡覺時間
    const verdict = master.locator('.master-verdict');
    if (['zi0', 'mao', 'chen'].includes(id)) await expect(verdict).toHaveText(/^這個時辰已經過了，回頭對照：/);
    if (id === 'zi1') await expect(verdict).toHaveText(/^半夜的時辰，盤再順也是睡覺時間/);
  }
  const next = when.getByRole('button', { name: '下一個時辰 ›' });
  await near(next);
  for (let i = 0; i < 4; i += 1) await still(`下一個時辰 ${i + 1}`, next, () => next.click());
  const date = when.getByLabel('日期');
  await near(date);
  for (const day of ['2026-12-20', '2026-12-25', '2026-12-01']) await still(`日期 ${day}`, date, () => date.fill(day));
  // 看盤的人在推算過程裡一格一格往後翻：上面老師卡、換時辰卡都在變，那排按鈕一樣不動
  await openFold(page, 'qimen');
  const inChart = dv.locator('#qimen-chart').getByRole('button', { name: '下一個時辰 ›' });
  await near(inChart);
  for (let i = 0; i < 4; i += 1) await still(`九宮盤的下一個時辰 ${i + 1}`, inChart, () => inChart.click());
  expect(changed(), '老師卡的高度變過幾次').toBeGreaterThanOrEqual(3);
  expect(jumps, '換時辰，按的地方跑掉').toEqual([]);
  // 六歲的小寶：叫他找同學、念書、好好睡覺，不叫他見主管談生意
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(KID.id);
  await expect(master.locator('.sum-claim').nth(1)).toHaveText(/^小寶自己/);
  for (const id of ['chen', 'wu', 'shen', 'xu']) {
    await when.locator(`.hour[data-slot="${id}"]`).click();
    await expect(master).not.toContainText(/主管|案子|生意|談錢|簽名|開車/);
  }
});

test('五個工具先講答案（V2 第 5 輪 5C）：稱骨、血型、家人關係、姓名、時辰不確定一打開就是老師的話，整段在第一屏、推算過程收著、頁面不會左右滑；看孩子、看長輩、沒填時間的人都一樣', async ({ page }) => {
  test.setTimeout(240_000);
  const raw = (year, month, day, time) => ({ ...ME.raw, era: 'ad', year, month, day, knowTime: Boolean(time), time });
  // 虛構的人：自己、六歲的小寶、八十一歲的阿嬤、沒填出生時間的阿傑（稱骨要時辰，他那一頁是「需要出生時間」）
  const PEOPLE = [
    { ...ME, bloodType: 'O' },
    { ...ME, id: 'p-00000000000000cc', name: '小寶', fullName: '王小寶', self: false, relation: 'child', bloodType: 'B', raw: raw(2020, 5, 5, '10:00') },
    { ...ME, id: 'p-00000000000000dd', name: '阿嬤', fullName: '王美玉', gender: '女', self: false, relation: 'elder', bloodType: 'AB', raw: raw(1945, 2, 2, '07:00') },
    { ...ME, id: 'p-00000000000000ee', name: '阿傑', fullName: '', self: false, relation: 'friend', bloodType: 'A', raw: raw(1988, 3, 3, '') },
  ];
  await seed(page, PEOPLE);
  const dv = page.locator('#view-destiny');
  const bad = [];
  let looked = 0;
  // 320 寬最擠：四個人都看；390 寬看自己
  for (const [width, height, people] of [[320, 568, PEOPLE], [390, 664, PEOPLE.slice(0, 1)]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await tab(page, 'destiny');
    for (const p of people) {
      await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(p.id);
      for (const id of ['chenggu', 'blood', 'family', 'name', 'hours']) {
        if (id === 'chenggu' && !p.raw.knowTime) continue;
        await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption(id);
        const master = dv.locator(`#${id}-master`);
        await expect(master.locator('.master-verdict')).toBeVisible();
        await settled(page, 'destiny');
        const at = `${width} 寬 ${p.name} ${id}`;
        const { top, bottom, bar } = await onScreen(master.locator('.master-verdict'));
        // 整段要在第一屏。最小的 320×568 上，多了「跳到」那一排的頁面（姓名、沒填時間的時辰）放不下三行，第一行要完整露出來
        const short = width === 320 && await dv.locator('.destiny-out > .jump').isVisible();
        if (top <= 60 || (short ? top + 38 : bottom) > bar) bad.push(`${at}：老師的話在 ${top}–${bottom}，分頁列在 ${bar}`);
        // 老師的話是頁面上第一張卡；三行結論、叮嚀都有；推算過程收著
        expect(await dv.locator('.destiny-out section.card').first().getAttribute('id'), at).toBe(`${id}-master`);
        expect(await master.locator('.sum-claim').count(), `${at}：結論幾行`).toBeGreaterThanOrEqual(2);
        await expect(master.locator('.master-close')).toHaveCount(1);
        await expect(dv.locator(`#fold-${id}`)).not.toHaveAttribute('open', '');
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 0) bad.push(`${at}：左右可以滑 ${over}px`);
        looked += 1;
      }
    }
  }
  expect(bad).toEqual([]);
  expect(looked).toBe(24);
});

test('換血型、換名字看、加人生大事（V2 第 5 輪 5C）：換血型只是預覽、選單停在原地；換名字看會帶回老師的話，查不到筆畫時停在按鈕這裡；加人生大事停在線索這裡，選時段帶回老師的話', async ({ page }) => {
  const MOM_P = { ...MOM, self: false, relation: 'parent', raw: { ...MOM.raw, knowTime: false, time: '' } };
  await seed(page, [{ ...ME, bloodType: 'O' }, MOM_P]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 血型：上面的老師卡跟著變長變短，選單停在手指下、焦點還在；名單沒有被改掉
  await tool.selectOption('blood');
  const blood = page.locator('#blood-master');
  const pick = dv.getByRole('combobox', { name: '血型' });
  const a = stayPut(page, blood);
  await a.near(pick);
  for (const type of ['A', 'B', 'AB', 'O']) {
    await a.still(`${type} 型`, pick, () => pick.selectOption(type));
    await expect(blood.locator('.master-verdict .badge')).toHaveText(`${type} 型`);
    await expect(blood.getByText(/^這是預覽。我在名單裡填的是 O 型/)).toHaveCount(type === 'O' ? 0 : 1);
    await expect(pick).toBeFocused();
  }
  expect(a.jumps, '換血型，選單跑掉').toEqual([]);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('star.v1.people')))[0].bloodType).toBe('O');

  // 姓名：結果在輸入卡上面，按了要帶回去並唸出來，不然看起來像沒反應
  await tool.selectOption('name');
  const name = page.locator('#name-master');
  const box = dv.getByRole('textbox', { name: '姓名（含姓氏）' });
  const go = dv.getByRole('button', { name: '分析', exact: true });
  await box.fill('林小雨');
  await go.click();
  await expect(name.locator('.card-head .sub')).toHaveText('林小雨・照你的年紀和八字看');
  await expect(page.locator('#sr-announce')).toHaveText(/^林小雨，77 分.*越到後面越順。$/);
  await expect(name.locator('.master-verdict')).toBeInViewport();
  // 查不到筆畫：上面的老師卡收掉，按鈕留在原地，要填的筆畫就在下面；填了照填的算、標明是手動的
  const b = stayPut(page, dv.locator('.destiny-out'));
  await b.near(go);
  await box.fill('林𠮷');
  await b.still('查不到筆畫', go, () => go.click());
  expect(b.jumps).toEqual([]);
  await expect(name).toHaveCount(0);
  await expect(dv.getByText(/查不到「𠮷」的康熙筆畫/)).toBeVisible();
  await dv.getByRole('textbox', { name: '「𠮷」的康熙筆畫' }).fill('6');
  await dv.getByRole('button', { name: '用這些筆畫分析' }).click();
  await expect(name).toContainText('「𠮷」是手動填的筆畫（手動筆畫）');
  await expect(name.locator('.master-verdict')).toBeInViewport();
  await expect(dv.getByText(/查不到「𠮷」的康熙筆畫/)).toHaveCount(0);

  // 沒有出生時間的人：選了大概的時段，帶回老師的話（範圍變小，講的也變了）
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(MOM.id);
  await tool.selectOption('hours');
  const hours = page.locator('#hours-master');
  await dv.getByRole('combobox', { name: '大概的時段' }).selectOption('dark');
  await expect(hours.locator('.card-head .sub')).toHaveText(/^家人記得：/);
  await expect(hours.locator('.master-verdict')).toBeInViewport();
  // 加人生大事：每加一件整頁重畫，線索那一段還開著、還在畫面上，可以接著加；結果排在上面，先列前三名
  const clues = page.locator('#hours-clues');
  await expect(clues).toHaveAttribute('open', '');
  for (const [type, year] of [['marry', '1986'], ['child', '1989'], ['job', '1995']]) {
    await clues.getByRole('combobox', { name: '哪一種人生大事' }).selectOption(type);
    await clues.getByRole('spinbutton', { name: '哪一年（西元）' }).fill(year);
    await clues.getByRole('button', { name: '加入' }).click();
    await expect(page.locator('#toast')).toContainText('已記下（只存在這支手機），上面的結果更新了');
    await expect(clues.locator('.event-list li', { hasText: year })).toBeInViewport();
    await expect(clues).toHaveAttribute('open', '');
  }
  await expect(page.locator('#hours-guess .guess-row').filter({ visible: true })).toHaveCount(3);
});

test('推算過程直接打開（V2 D4，我的 → 顯示與動畫）：預設收著；勾了以後每一頁直接攤開、今日的也載好，重開 App 還在；自己收起來的那一頁不再彈開；取消就全部收回去。改設定時按的地方停在原位', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const today = page.locator('#fold-today');
  const bazi = page.locator('#fold-bazi');
  const numerology = page.locator('#fold-numerology');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await expect(today).toHaveAttribute('data-lazy', 'idle');
  await tab(page, 'destiny');
  await tool.selectOption('bazi');
  await expect(bazi).toHaveCount(1);
  await expect(bazi).not.toHaveAttribute('open', '');

  // 改設定會整頁重畫：那一段還開著、按的那一格停在手指下、焦點還在（以前選「輕量」，這一段收起來、整頁跳回最上面）
  await tab(page, 'me');
  const box = page.locator('#me-display');
  await box.locator(':scope > summary').click();
  const { still, near, jumps } = stayPut(page, page.locator('#view-me'));
  const lite = box.locator('.seg label', { hasText: '輕量' });
  const all = box.getByRole('checkbox', { name: '每一頁的推算過程直接打開' });
  await near(lite);
  await still('動畫改輕量', lite, () => lite.click());
  await expect(box.getByRole('radio', { name: '輕量' })).toBeFocused();
  await expect(all).not.toBeChecked();
  await still('推算過程直接打開', all, () => all.click());
  await expect(all).toBeChecked();
  await expect(all).toBeFocused();
  expect(jumps, '改設定，按的地方跑掉').toEqual([]);
  await expect(box).toHaveAttribute('open', '');

  // 換到哪一頁都不用再按：八字的排盤看得到，今日的（打開才下載）也自己載好
  await tab(page, 'destiny');
  await expect(bazi).toHaveAttribute('open', '');
  await expect(bazi.locator('section.card').first()).toBeVisible();
  await tab(page, 'today');
  await expect(today).toHaveAttribute('data-lazy', 'done');
  await expect(today.locator('section.card').first()).toBeVisible();
  // 重開 App 還在
  await page.reload();
  await expect(today).toHaveAttribute('data-lazy', 'done');
  await expect(today).toHaveAttribute('open', '');
  // 這一頁不想看就自己收起來：換頁回來還是收著，別的頁照樣攤開
  await tab(page, 'destiny');
  await tool.selectOption('bazi');
  await bazi.locator(':scope > summary').click();
  await expect(bazi).not.toHaveAttribute('open', '');
  await tool.selectOption('numerology');
  await expect(numerology).toHaveAttribute('open', '');
  await tool.selectOption('bazi');
  await expect(bazi).toHaveCount(1);
  await expect(bazi).not.toHaveAttribute('open', '');
  // 取消：全部收回去
  await tab(page, 'me');
  await box.locator(':scope > summary').click();
  await all.click();
  await expect(all).not.toBeChecked();
  await tab(page, 'destiny');
  await tool.selectOption('numerology');
  await expect(numerology).toHaveCount(1);
  await expect(numerology).not.toHaveAttribute('open', '');
});

test('瑪雅換合盤的人：「和誰合盤」選了人，選單停在手指下、焦點還在（銀河印記和瑪雅密碼各有一個）——以前整頁清掉重畫，選單從畫面上跑掉兩千多 px', async ({ page }) => {
  const KID = { ...ME, id: 'p-00000000000000cc', name: '小寶', self: false, relation: 'child', raw: { ...ME.raw, era: 'ad', year: 2020, month: 5, day: 5, time: '10:00' } };
  await seed(page, [ME, WIFE, KID]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('maya');
  await settled(page, 'destiny');
  const { still, near, jumps, changed } = stayPut(page, dv.locator('.destiny-out'));
  const swap = async (name, result) => {
    const pick = dv.getByRole('combobox', { name, exact: true });
    await near(pick);
    for (const [id, who] of [[WIFE.id, '老婆'], [KID.id, '小寶'], ['', '']]) {
      await still(`${name}：${who || '不合盤'}`, pick, async () => {
        await pick.selectOption(id);
        // 整頁是算好才換上去的：看到這個人的結果才量
        if (who) await expect(result).toContainText(who);
        else await expect(result).toHaveCount(0);
        await settled(page, 'destiny');
      });
      await expect(pick).toHaveValue(id);
      await expect(pick).toBeFocused();
    }
  };
  await swap('和誰合盤（銀河印記）', dv.locator('#maya-pair .pair-row'));
  await openFold(page, 'maya');
  await dv.locator('details.maya-code > summary').click();
  await swap('和誰合盤', dv.locator('details.maya-code table.compare'));
  expect(changed(), '頁面的高度變過幾次').toBeGreaterThanOrEqual(4);
  expect(jumps, '換合盤的人，選單跑掉').toEqual([]);
});

test('第二層的說明（V2 第 5 輪）：紫微宮位標出現在的大限、輔星煞星各寫一句；瑪雅寫起算基準；稱骨在立春和農曆新年中間出生時兩種年都列；生命靈數補生日數；五行圖寫怎麼數', async ({ page }) => {
  // 小冬（虛構）1990/1/30：過了農曆新年（1/27）、還沒立春（2/4）
  const JAN = { ...ME, id: 'p-00000000000000ab', name: '小冬', fullName: '', self: false, relation: 'friend', raw: { ...ME.raw, era: 'ad', year: 1990, month: 1, day: 30 } };
  await seed(page, [ME, JAN]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const show = async (tool) => {
    await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption(tool);
    return openFold(page, tool);
  };
  const bazi = await show('bazi');
  await expect(bazi).toContainText('左邊的數字：天干、地支每個字算 1。');
  await expect(bazi).toContainText('圈的大小是份量：出生月的地支算 3');
  // 紫微：36 歲（虛歲 37）走田宅宮的大限；點別的宮沒有這個標記
  await show('ziwei');
  const detail = dv.locator('.palace-detail');
  await dv.locator('.palace', { hasText: '田宅' }).click();
  await expect(detail.locator('h3').first()).toContainText('田宅');
  await expect(detail.locator('.pal-runs')).toHaveText('大限 34–43 歲（虛歲）現在的大限');
  await expect(detail.locator('li', { hasText: '陀羅' }).first()).toHaveText('陀羅：拖、反覆，要多磨幾次才成；時間抓寬一點。');
  await dv.locator('.palace', { hasText: '命宮' }).click();
  await expect(detail.locator('h3').first()).toContainText('命宮');
  await expect(detail.locator('.pal-runs .badge', { hasText: '現在的大限' })).toHaveCount(0);
  const maya = await show('maya');
  await expect(maya.locator('#maya-base')).toHaveText('起算基準：13 月亮曆，2013/7/26 是 KIN 164，2 月 29 日不算一天。別的網站或書給的號碼不一樣，多半是算法不同：傳統馬雅曆是 KIN 56 自我存在黃戰士；13 月亮曆沒扣掉 2 月 29 日是 KIN 103 水晶藍夜。');
  const numerology = await show('numerology');
  await expect(numerology).toContainText('生日數 6（15 號：1＋5＝6）「照顧者」：只看幾號出生。');
  await expect(numerology).toContainText('流年數每年國曆 1 月 1 日換');
  // 稱骨：八月出生的人兩種年一樣，不多這一段；小冬兩種都列、另一種的歌訣打開看得到
  await show('chenggu');
  await expect(dv.locator('#chenggu-how')).toBeVisible();
  await expect(dv.locator('#chenggu-two')).toHaveCount(0);
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(JAN.id);
  const two = dv.locator('#chenggu-two');
  await expect(two).toContainText('立春換年是己巳年，骨重 3 兩 6 錢，本 App 用這一種');
  await expect(two).toContainText('農曆新年換年是庚午年，骨重 4 兩。');
  await two.locator('summary').click();
  await expect(two.locator('blockquote')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('加總的分數旁邊列各系統自己的方向（V2 第 6 輪 X4）：人生時間軸、接下來 12 個月、工作時間軸、人生專題、七天偏財、今天的偏財卡；320 寬不超出', async ({ page }) => {
  // 以前只看得到加總後的等級：王小明 2032 八字要守、紫微順，時間軸只寫「平」、財運只寫「要守」；
  // 七天偏財只有一個數字（288 位虛構的人，53% 的日子有一家看順、另一家看要守）
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await openFold(page, 'today');
  const luck = page.locator('#today-luck .sides span');
  await expect(luck).toHaveText(['八字 順・', '生命靈數 普通・', '這一天 順']);
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await tool.selectOption('liunian');
  // 老師卡和人生時間軸講同一個等級：2026 要守、又值太歲
  await expect(dv.locator('.master-verdict')).toContainText('2026（36 歲）丙午年值太歲、刑太歲，是你要用心的一年：提早準備、穩住不冒進，就能平安過。');
  await openFold(page, 'liunian');
  const year = (y) => dv.locator('.ly', { has: page.locator('.ly-year b', { hasText: String(y) }) });
  await expect(year(2026).locator('.two-sides')).toHaveText('八字看要守、占星看順');
  await expect(year(2026).locator('.ly-level')).toHaveText('偏守');
  await expect(year(2027).locator('.two-sides')).toHaveCount(0); // 說的一樣：不多一行
  await expect(year(2032).locator('.two-sides')).toHaveText('八字看要守、紫微看順'); // 兩家相反：等級是「平」，看不出來所以要寫
  await expect(year(2032).locator('.ly-level')).toHaveText('平');
  await expect(dv.getByText('最需要注意：').locator('..')).not.toContainText('undefined');
  const mo = dv.locator('#life-months .mo', { has: page.locator('.two-sides') });
  await expect(mo.first().locator('.two-sides')).toHaveText('八字看要守、紫微看順'); // 這個月（12/7–1/4）是「平」
  // 右邊的＋和等級同一行：多出來的這一句排在最後，不把＋擠到下一行
  const rows = await mo.locator('summary').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  for (const hh of rows) expect(hh).toBeLessThan(64);
  // 工作頁的衝、穩、守用的是同一個等級：2034 標「穩」、2035 標「衝」，說不同的那一家也要講
  await tool.selectOption('career');
  await openFold(page, 'career');
  const work = (y) => dv.locator('#job-timeline li.cy').filter({ has: page.locator('.cy-head > b', { hasText: new RegExp(`^${y}$`) }) });
  await expect(work(2034).locator('.cy-head .badge').first()).toHaveText('穩');
  await expect(work(2034).locator('.two-sides')).toHaveText('八字看順、紫微看要守、占星看要守');
  await expect(work(2035).locator('.cy-head .badge').first()).toHaveText('衝');
  await expect(work(2035).locator('.two-sides')).toHaveText('八字看順、紫微看順、占星看要守');
  await expect(work(2027).locator('.two-sides')).toHaveCount(0);
  await tool.selectOption('topics');
  const m = dv.locator('#topic-master');
  await m.locator('details.master-full > summary').first().click();
  await m.locator('#topic-years-money > summary').click();
  const y32 = m.locator('#topic-years-money li', { hasText: '2032（42 歲）' });
  await expect(y32).toContainText('要守（八字看要守、紫微看順）：');
  // 加起來是「平」的年份更看不出來：2035 八字順、紫微要守
  await expect(m.locator('#topic-years-money li', { hasText: '2035（45 歲）' })).toContainText('平（八字看順、紫微看要守）：');
  await tab(page, 'oracle');
  await oracle(page, '樂透');
  await openFold(page, 'lotto');
  const days = page.locator('#lotto-days ol.days > li');
  await expect(days).toHaveCount(7);
  for (const li of await days.all()) await expect(li.locator('.sides span')).toHaveText([/^八字 (順|普通|要守)・$/, /^生命靈數 (順|普通|要守)・$/, /^這一天 (順|偏順|平|偏守|守)$/]);
  await resizeTo(page, 320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // 一天一行排得下：方向那一行不折成兩行
  const lines = await days.locator('.sides').evaluateAll((els) => els.map((e) => new Set([...e.children].map((x) => Math.round(x.getBoundingClientRect().top))).size));
  expect(lines).toEqual([1, 1, 1, 1, 1, 1, 1]);
});

test('每個工具的第二層都看得到流派、出處、限制（V2 第 5 輪 5E）：運勢的今天、這個月、今年、命盤 19 個工具、占卜四種，每張老師卡最後都有「依據與限制」；開運佈置、解惑沒有老師卡，接在第一張卡最後；預設收著，打開看得到', async ({ page }) => {
  test.setTimeout(240_000);
  await seed(page, [{ ...ME, bloodType: 'O' }, WIFE, MOM]);
  await page.goto('/');
  const bad = [];
  const seen = {};
  const edges = {};
  // 一頁裡每張老師卡都要有這一段，三種行都要有字、整段收著（一打開只多一行標題）；數一頁有幾段，少了一張就對不上
  const look = async (at, view, box = `#view-${view}`) => {
    await settled(page, view);
    const { bare, list } = await page.locator(box).evaluate((el) => {
      const all = [...el.querySelectorAll('details.master-basis')];
      return {
        bare: [...el.querySelectorAll('.master')].filter((m) => !all.some((d) => d.closest('.master') === m)).map((m) => m.querySelector('h2, h3')?.textContent || '沒有標題的老師卡'),
        list: all.map((d) => ({ open: d.open, lines: [...d.querySelectorAll('p')].map((p) => p.textContent) })),
      };
    });
    for (const t of bare) bad.push(`${at}：「${t}」沒有依據與限制`);
    for (const { open, lines } of list) {
      if (open) bad.push(`${at}：預設就打開了`);
      for (const k of ['流派', '出處', '限制']) if (!lines.some((t) => t.startsWith(`${k}：`) && t.length > k.length + 3)) bad.push(`${at}：沒有寫${k}`);
      for (const t of lines) if (/undefined|null|NaN|\[object/.test(t)) bad.push(`${at}：${t}`);
    }
    seen[at] = list.length;
    edges[at] = list.flatMap(({ lines }) => lines.filter((t) => t.startsWith('換年換日：')).map((t) => t.slice(5)));
  };
  await openFold(page, 'today');
  await look('今天', 'today');
  for (const [label, key] of [['這個月', 'month'], ['今年', 'year']]) {
    await span(page, label);
    await openFold(page, key);
    await look(label, 'today');
  }

  await tab(page, 'destiny');
  await settled(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  for (const id of await tool.locator('option').evaluateAll((os) => os.map((o) => o.value))) {
    await tool.selectOption(id);
    // 掌紋要先選線形才有老師卡；瑪雅選了合盤的人才有合盤那一張
    if (id === 'palm') await dv.locator('.palm-options').getByRole('button', { name: '半斷掌', exact: true }).click();
    if (id === 'maya') { await openFold(page, 'maya'); await dv.locator('#maya-with').selectOption(WIFE.id); await expect(dv.locator('#maya-pair .pair-main')).toBeAttached(); }
    await look(id, 'destiny');
  }
  // 交叉分析沒有老師卡，每個系統各列一段（最後一張主題卡的「各系統的流派、出處與限制」）
  await tool.selectOption('cross');
  await settled(page, 'destiny');
  await expect(dv.locator('#cross-basis')).toHaveCount(1);
  await expect(dv.locator('#cross-basis .cross-basis-sys').first()).toContainText(/流派：.*限制：/);

  await oracle(page, '解惑');
  const jh = page.locator('#oracle-jiehuo');
  await jh.getByRole('button', { name: '起卦', exact: true }).click();
  await expect(jh.locator('#jh-story')).toBeVisible();
  await look('解惑', 'oracle', '#oracle-jiehuo');
  await oracle(page, '塔羅');
  await page.locator('#oracle-tarot').getByRole('button', { name: '洗牌並抽牌' }).click();
  await expect(page.locator('#tarot-result .master-verdict')).toBeVisible();
  await look('塔羅', 'oracle', '#oracle-tarot');
  await oracle(page, '樂透');
  await expect(page.locator('#lotto-master')).toBeVisible();
  await look('樂透', 'oracle', '#oracle-lotto');
  await oracle(page, '配對');
  await quickMatch(page, [['小明', 4], ['小美', 11]]);
  await look('配對 快速', 'oracle', '#oracle-match');
  expect(bad).toEqual([]);
  // 工作有兩張老師卡，瑪雅有三張（印記、合盤、密碼）
  expect(seen).toEqual({
    // 這個月、今年沒有老師卡，寫在「各系統怎麼看」最後
    今天: 1, 這個月: 1, 今年: 1, reading: 1, cross: 0, liunian: 1, topics: 1, career: 2, bazi: 1, ziwei: 1, humandesign: 1, maya: 3, numerology: 1, name: 1, blood: 1, chenggu: 1,
    fengshui: 1, qimen: 1, family: 1, people: 1, hours: 1, palm: 1, 解惑: 1, 塔羅: 1, 樂透: 1, '配對 快速': 1,
  });
  // 從哪天換年、幾點換日（V2 第 6 輪 X6）：照那張卡用到的系統寫；抽牌、掌紋、姓名、血型、只比星座和年份、時刻無關，不寫；
  // 人類圖看出生那一刻的星，不換年也不換日
  const bazi = '八字・立春換年、23 點後出生算隔天（排盤設定可改）';
  const later = '紫微・農曆正月初一換年、23 點後出生算隔天';
  const daily = '每天・每一家都從半夜 0 點換日；八字・23 點後出生算隔天（排盤設定可改）';
  const others = '占星・國曆 1 月 1 日換年；生命靈數・國曆 1 月 1 日換年；瑪雅・生日換年';
  expect(edges).toEqual({
    今天: [daily],
    這個月: ['八字・立春換年、節氣換月、23 點後出生算隔天（排盤設定可改）；紫微・流年、流月跟八字用同一個干支年、干支月、23 點後出生算隔天'],
    今年: ['八字・立春換年、23 點後出生算隔天（排盤設定可改）；紫微・流年、流月跟八字用同一個干支年、干支月、23 點後出生算隔天；犯太歲・今年照立春換、生肖照農曆正月初一換'],
    reading: [`占星・國曆 1 月 1 日換年；${bazi}；${later}；生命靈數・國曆 1 月 1 日換年；瑪雅・生日換年`], cross: [],
    liunian: [`八字・立春換年、節氣換月、23 點後出生算隔天（排盤設定可改）；紫微・流年、流月跟八字用同一個干支年、干支月、23 點後出生算隔天；犯太歲・今年照立春換、生肖照農曆正月初一換；${others}`],
    topics: [`${bazi}；${later}`], career: [`${bazi}；${later}`, `${bazi}；${later}`],
    bazi: ['八字・立春換年、節氣換月、23 點後出生算隔天（排盤設定可改）'], ziwei: [`${later}（排盤設定可改）`], humandesign: [], maya: ['瑪雅・生日換年'],
    numerology: ['生命靈數・國曆 1 月 1 日換年'], name: [], blood: [], chenggu: ['稱骨・立春換年、23 點後出生算當天'],
    fengshui: [`命卦・立春換年；飛星・年飛星和煞位立春換、月飛星節氣換；宅盤・入住年照立春換；${bazi}`],
    qimen: ['奇門・23 點後算隔天（排盤設定可改）、節氣照交接那一刻換、出生年照立春換'],
    family: [`${bazi}；犯太歲・今年照立春換、生肖照農曆正月初一換`], people: [bazi], hours: [`${bazi}；稱骨・立春換年、23 點後出生算當天`], palm: [],
    解惑: [`梅花・年照農曆正月初一換；六爻・月照節氣換；起卦・23 點後固定算隔天、不跟排盤設定走，存下來的紀錄才能照原樣重算；${bazi}`],
    塔羅: [], 樂透: [daily], '配對 快速': [],
  });

  // 打開真的看得到：老師卡裡是「看完整解讀」的最後一段；開運佈置在第一張卡、解惑在推算過程第一張卡的最後
  const readable = async (basis) => {
    await expect(basis.locator('p').first()).toBeHidden();
    await basis.locator(':scope > summary').click();
    await expect(basis.locator('p').first()).toBeVisible();
    await expect(basis.locator('p').last()).toHaveText(/^限制：/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  };
  await oracle(page, '解惑');
  await openFold(page, 'jiehuo');
  await expect(jh.locator('#fold-jiehuo .card').first().locator(':scope > :last-child')).toHaveClass(/master-basis/);
  await readable(jh.locator('details.master-basis'));
  await tab(page, 'destiny');
  await tool.selectOption('ziwei');
  await dv.locator('details.master-full > summary').click();
  await readable(dv.locator('details.master-full > details.master-basis'));
  await tool.selectOption('fengshui');
  await settled(page, 'destiny');
  await readable(dv.locator('.destiny-out .card').first().locator(':scope > details.master-basis'));
});

test('第一層寫得出在看哪段時間（V2 第 6 輪 6F）：每張老師卡最後一行「看的是」，由長到短、一行放得下；標題已經寫了期間的（運勢、流年、奇門、樂透、綜合解讀、工作的深入說明、精準配對）不寫兩次；開運佈置、解惑寫在標題下面', async ({ page }) => {
  test.setTimeout(240_000);
  await seed(page, [{ ...ME, bloodType: 'O' }, WIFE, MOM]);
  await page.goto('/');
  const seen = {};
  const twoLines = [];
  /** 每張看得到的老師卡：有那一行就取那一行，沒有就取標題列（標題、副標） */
  const look = async (at, view, box = `#view-${view}`) => {
    await settled(page, view);
    const list = await page.locator(box).evaluate((el) => [...el.querySelectorAll('.master')].filter((m) => m.checkVisibility()).map((m) => {
      const p = m.querySelector(':scope > .master-span');
      const head = m.querySelector('.card-head');
      return p ? { t: p.textContent, h: p.getBoundingClientRect().height } : { t: [head.querySelector('h2, h3'), head.querySelector('.sub')].map((x) => x?.textContent || '').join('｜'), h: 0 };
    }));
    seen[at] = list.map((x) => x.t);
    for (const x of list) if (x.h > 30) twoLines.push(`${at}：${x.t}`);
    // 三個人都填了出生時間：哪一頁都沒有「沒填出生時間」那一行（V2 6H）
    await expect(page.locator(box).locator('.data-gap'), at).toHaveCount(0);
  };
  await settled(page, 'today');
  await openFold(page, 'today');
  await look('今天', 'today');
  for (const [label, key] of [['這個月', 'month'], ['今年', 'year']]) {
    await span(page, label);
    await openFold(page, key);
    await look(label, 'today');
  }
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  for (const id of await tool.locator('option').evaluateAll((os) => os.map((o) => o.value))) {
    await tool.selectOption(id);
    if (id === 'palm') await dv.locator('.palm-options').getByRole('button', { name: '半斷掌', exact: true }).click();
    if (id === 'maya') { await openFold(page, 'maya'); await dv.locator('#maya-with').selectOption(WIFE.id); await expect(dv.locator('#maya-pair .pair-main')).toBeAttached(); }
    await look(id, 'destiny');
  }
  await oracle(page, '塔羅');
  await page.locator('#oracle-tarot').getByRole('button', { name: '洗牌並抽牌' }).click();
  await expect(page.locator('#tarot-result .master-verdict')).toBeVisible();
  await look('塔羅', 'oracle', '#oracle-tarot');
  await oracle(page, '樂透');
  await expect(page.locator('#lotto-master')).toBeVisible();
  await look('樂透', 'oracle', '#oracle-lotto');
  await oracle(page, '配對');
  await quickMatch(page, [['小明', 4], ['小美', 11]]);
  await look('配對 快速', 'oracle', '#oracle-match');
  await page.locator('#oracle-match .seg label', { hasText: '精準' }).click();
  await page.locator('#oracle-match').getByRole('combobox', { name: '第 2 位' }).selectOption(WIFE.id);
  await page.locator('#oracle-match').getByRole('button', { name: '開始配對' }).click();
  // 八字的部分晚一點才算好、整張卡重畫一次：等到兩種都有了再看
  await expect(page.locator('#oracle-match .master .card-head .sub')).toHaveText(/八字$/);
  await look('配對 精準', 'oracle', '#oracle-match');
  const life = '看的是：一輩子';
  expect(seen).toEqual({
    // 標題列已經寫了期間：不再重複一行
    今天: ['老師怎麼看今天｜今天哪裡順、哪裡卡，卡的地方怎麼化解'], liunian: ['老師怎麼看 2026 年（36 歲）｜今年哪裡要小心、怎麼化解、哪幾年可以衝'],
    qimen: ['老師怎麼看｜現在・巳時（9–11 點）'], 樂透: ['老師怎麼看｜這七天的偏財'],
    // 這個月、今年、交叉分析、開運佈置沒有老師卡：下面另外核對標題寫得出期間
    這個月: [], 今年: [], cross: [], fengshui: [],
    reading: ['我的老師解盤｜看一輩子、這十年、2026 年（36 歲）：6 家合參'], topics: [`${life}、2027–2036（37–46 歲）`], career: [`${life}、2035 年（45 歲）`, '你適合什麼工作（深入說明）｜看一輩子：天賦、行業、工作'],
    bazi: [`${life}、這十年`], ziwei: [`${life}、這十年、2026 年（36 歲）`], humandesign: [life],
    maya: [`${life}、2026/8/15 生日起的一年`, '看的是：兩個人天生合不合'], numerology: [`${life}、2026 年（36 歲）`],
    name: [life], blood: [life], chenggu: [life], family: [`${life}、2027 年`], people: [life], hours: [life], palm: [life],
    塔羅: ['看的是：眼前這件事'], '配對 快速': ['看的是：兩個人天生合不合'], '配對 精準': ['老師怎麼看｜兩個人天生合不合：星盤＋八字'],
  });
  expect(twoLines).toEqual([]);

  // 沒有老師卡在外面的頁：標題自己寫得出期間
  await oracle(page, '解惑');
  const jh = page.locator('#oracle-jiehuo');
  await jh.getByRole('button', { name: '起卦', exact: true }).click();
  await expect(jh.locator('#jh-story .card-head .sub')).toHaveText('老師解卦・看這件事，接下來幾週');
  await tab(page, 'today');
  const dates = page.locator('#today-hero > p').first();
  for (const [label, title, text] of [['今天', /，小明$/, /^12\/18（五）・農曆冬月初十$/], ['這個月', '這個月的運勢', '12/7–1/4（照節氣換月）'], ['今年', '今年的運勢', '2026/2/4–2027/2/3（立春換年）・36 歲']]) {
    await span(page, label);
    await expect(page.locator('#today-hero h2')).toHaveText(title);
    await expect(dates).toHaveText(text);
  }
  await tab(page, 'destiny');
  await tool.selectOption('fengshui');
  await settled(page, 'destiny');
  await expect(dv.locator('.destiny-out .card-head .sub').first()).toHaveText(/・2026 年$/);
  await tool.selectOption('cross');
  await settled(page, 'destiny');
  await expect(dv.locator('#cross-period-note')).toBeVisible();
});

test('沒填出生時間（V2 第 6 輪 6H）：用到時辰的頁，第一層就寫少看了什麼；和時間無關的頁不寫；生在換星座那天的，寫出照哪一座看；同一個人補上時間，那一行就不見', async ({ page }) => {
  test.setTimeout(240_000);
  const noTime = (id, name, fullName, gender, year, month, day) => ({ ...ME, id, name, fullName, gender, bloodType: 'O', self: false, raw: { ...ME.raw, era: 'ad', year, month, day, knowTime: false, time: '' } });
  const JIE = { ...noTime('p-0000000000000c01', '阿傑', '王大明', '男', 1988, 3, 3), self: true };
  const FANG = noTime('p-0000000000000c02', '阿芳', '王小芳', '女', 1980, 11, 22);
  await seed(page, [JIE, FANG]);
  await page.goto('/');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const seen = {};
  const look = async (at, view, box = `#view-${view}`) => {
    await settled(page, view);
    seen[at] = await page.locator(box).evaluate((el) => [...el.querySelectorAll('.data-gap')].filter((p) => p.checkVisibility()).map((p) => p.textContent));
  };
  await look('今天', 'today');
  for (const label of ['這個月', '今年']) {
    await span(page, label);
    await look(label, 'today');
  }
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  for (const id of ['cross', 'liunian', 'bazi', 'humandesign', 'name', 'fengshui', 'family', 'maya', 'numerology', 'blood', 'palm']) {
    await tool.selectOption(id);
    if (id === 'palm') await dv.locator('.palm-options').getByRole('button', { name: '半斷掌', exact: true }).click();
    await look(id, 'destiny');
  }
  await oracle(page, '樂透');
  await expect(page.locator('#lotto-master')).toBeVisible();
  await look('樂透', 'oracle', '#oracle-lotto');
  await oracle(page, '解惑');
  const jh = page.locator('#oracle-jiehuo');
  await jh.getByRole('button', { name: '起卦', exact: true }).click();
  await expect(jh.locator('#jh-story')).toBeVisible();
  await look('解惑', 'oracle', '#oracle-jiehuo');
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  await mv.getByRole('button', { name: '開始配對' }).click();
  await expect(mv.locator('.master-box')).toContainText('星盤＋八字');
  await look('配對 精準', 'oracle', '#oracle-match');
  const BAZI = '沒填出生時間：八字只看年、月、日，補上更準。';
  expect(seen).toEqual({
    liunian: [BAZI], bazi: [BAZI], 樂透: [BAZI],
    humandesign: ['沒填出生時間：人生角色和做決定的方式看幾點出生，補上才準。'],
    今天: ['沒填出生時間：八字只看年、月、日，占星少看月亮和上升，補上更準。'],
    這個月: ['沒填出生時間：排不出紫微，只看八字的年、月、日，把握最高到「普通」。'],
    今年: ['沒填出生時間：排不出紫微，只看八字的年、月、日，把握最高到「普通」。'],
    cross: ['沒填出生時間：少看紫微、占星的月亮，補上更準。'],
    name: ['沒填出生時間：八字需要的五行只看年、月、日。'],
    fengshui: ['沒填出生時間：五行只看年、月、日，財庫少看紫微。'],
    family: [`你、阿芳${BAZI}`],
    解惑: ['沒填出生時間：「你的命盤」少看紫微，八字只看年、月、日。'],
    '配對 精準': ['阿傑、阿芳沒填出生時間：月亮的位置差幾度，感情看得比較粗。'],
    // 只看生日、血型、手掌的，有沒有出生時間都一樣
    maya: [], numerology: [], blood: [], palm: [],
  });

  // 生在太陽換星座那天（11:41 從天蠍座換到射手座）：近期提醒照佔那天比較久的那一座，綜合解讀、專題以前照半夜那一座，同一個人兩邊寫不同
  const NOTE = '出生那天 11:41 太陽從天蠍座換到射手座：沒有出生時間，先照佔那天比較久的射手座看。';
  await tab(page, 'destiny');
  await who.selectOption(FANG.id);
  for (const id of ['cross', 'topics', 'reading']) {
    await tool.selectOption(id);
    await settled(page, 'destiny');
    await expect(dv.getByText(NOTE), id).toBeVisible();
  }
  await openFold(page, 'reading');
  await expect(dv.locator('#reading-systems')).toContainText('太陽射手座');
  await expect(dv.locator('#reading-systems')).not.toContainText('太陽天蠍座');
  await tab(page, 'today');
  await settled(page, 'today');
  // 射手座當第 1 宮：巨蟹座滿月落在第 8 宮（照天蠍座看會是第 9 宮）
  await openFold(page, 'pick');
  await expect(page.locator('#reminders')).toContainText('滿月落在巨蟹座（阿芳的第 8 宮：');

  // 補上時間：缺資料那一行就不見
  await page.evaluate((id) => {
    const list = JSON.parse(localStorage.getItem('star.v1.people'));
    Object.assign(list.find((x) => x.id === id).raw, { knowTime: true, time: '14:30' });
    localStorage.setItem('star.v1.people', JSON.stringify(list));
  }, FANG.id);
  await page.reload();
  await settled(page, 'today');
  await expect(who).toHaveValue(FANG.id);
  await expect(page.locator('#view-today .data-gap')).toHaveCount(0);
  await tab(page, 'destiny');
  for (const id of ['cross', 'bazi', 'fengshui']) {
    await tool.selectOption(id);
    await settled(page, 'destiny');
    await expect(dv.locator('.data-gap'), id).toHaveCount(0);
  }
});

test('排盤設定改成 0 點換日，第二層「換年換日」跟著改（V2 第 6 輪 X6）：八字、紫微、交叉分析、奇門、樂透都換成算當天；稱骨本來就算當天、解惑起卦固定 23 點，兩個都不動', async ({ page }) => {
  test.setTimeout(120_000);
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const edge = (box) => box.locator('p', { hasText: /^換年換日：/ });
  await tool.selectOption('ziwei');
  await expect(edge(dv)).toHaveText('換年換日：紫微・農曆正月初一換年、23 點後出生算隔天（排盤設定可改）');
  // 命盤的「排盤設定」就是那句話說的地方：兩個選項都在那裡
  await dv.locator('#chart-settings > summary').click();
  await dv.getByRole('radiogroup', { name: '晚上 11 點後出生，算哪一天' }).locator('label', { hasText: '算當天' }).click();
  await dv.getByRole('radiogroup', { name: '紫微從哪天換年' }).locator('label', { hasText: '立春' }).click();
  await expect(edge(dv)).toHaveText('換年換日：紫微・農曆正月初一換年、本命盤改用立春換年、23 點後出生算當天（排盤設定可改）');
  for (const [id, text] of [
    ['bazi', '八字・立春換年、節氣換月、23 點後出生算當天（排盤設定可改）'],
    ['chenggu', '稱骨・立春換年、23 點後出生算當天'],
    ['qimen', '奇門・23 點後算當天（排盤設定可改）、節氣照交接那一刻換、出生年照立春換'],
  ]) {
    await tool.selectOption(id);
    await expect(edge(dv), id).toHaveText(`換年換日：${text}`);
  }
  await tool.selectOption('cross');
  await openFold(page, 'cross');
  await expect(edge(dv.locator('#cross-basis-bazi'))).toHaveText(/、23 點後出生算當天（排盤設定可改）$/);
  await oracle(page, '樂透');
  await expect(edge(page.locator('#lotto-master'))).toHaveText('換年換日：每天・每一家都從半夜 0 點換日；八字・23 點後出生算當天（排盤設定可改）');
  // 解惑的紀錄沒有存設定，跟著設定走的話舊紀錄會重算成另一天的卦（V2 C8）：固定 23 點，並寫出為什麼
  await oracle(page, '解惑');
  const jh = page.locator('#oracle-jiehuo');
  await jh.getByRole('button', { name: '起卦', exact: true }).click();
  await expect(jh.locator('#jh-story')).toBeVisible();
  await openFold(page, 'jiehuo');
  await expect(edge(jh.locator('details.master-basis'))).toHaveText('換年換日：梅花・年照農曆正月初一換；六爻・月照節氣換；起卦・23 點後固定算隔天、不跟排盤設定走，存下來的紀錄才能照原樣重算；八字・立春換年、23 點後出生算當天（排盤設定可改）');
});

test('名單只有自己、沒有紀錄（V2 驗收）：每一頁、每個工具、每個占卜面板都看得到內容或「接下來做什麼」，沒有空白的卡；沒填出生時間的人，要時間的工具給兩條路', async ({ page }) => {
  test.setTimeout(120_000);
  await seed(page, [{ ...ME, fullName: '', bloodType: undefined }]);
  await page.goto('/');
  const blank = [];
  let looked = 0;
  // 看得到的卡（不含卡裡的卡）：每張至少講一句話；整頁要有一句話，或是要填的欄位加一顆主要按鈕（配對的「開始配對」）。
  // 收在摺疊裡的不算（checkVisibility）：Chrome 的 details 收著時，裡面的卡照樣有位置、讀出來是空的。
  // 字自己收、不用 innerText：Chrome 會把下拉選單的每個選項都算成字，Safari 不會，同一張卡兩邊量出來差兩百字
  const look = async (at, view) => {
    await settled(page, view);
    const { cards, go } = await page.locator(`#view-${view}`).evaluate((el) => {
      const words = (c) => {
        const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
        let s = '';
        for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement.closest('option') && n.parentElement.checkVisibility()) s += n.nodeValue;
        return s.replace(/\s+/g, '');
      };
      return {
        cards: [...el.querySelectorAll('.card')].filter((c) => c.checkVisibility() && !c.parentElement.closest('.card'))
          .map((c) => ({ title: c.querySelector('h2, h3, summary')?.textContent || '', text: words(c), form: !!c.querySelector('input, select, textarea') })),
        go: [...el.querySelectorAll('.btn.primary')].some((b) => b.checkVisibility()),
      };
    });
    if (!cards.some((c) => c.text.length >= 20) && !(go && cards.some((c) => c.form))) blank.push(`${at}：整頁沒有一張卡講得出一句話，也沒有要填的欄位`);
    for (const c of cards) if ((!c.form && c.text.length < 5) || /undefined|null|NaN|\[object/.test(c.text)) blank.push(`${at}：「${c.title}」只有「${c.text.slice(0, 40)}」`);
    looked += 1;
  };
  await look('今天', 'today');
  for (const label of ['這個月', '今年']) {
    await span(page, label);
    await look(label, 'today');
  }
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  await expect(tool.locator('option')).not.toHaveCount(0);
  const tools = await tool.locator('option').evaluateAll((os) => os.map((o) => o.value));
  for (const id of tools) {
    await tool.selectOption(id);
    await look(`命盤 ${id}`, 'destiny');
  }
  const ov = page.locator('#view-oracle');
  for (const name of ['解惑', '塔羅', '樂透', '配對']) {
    await oracle(page, name);
    await look(`占卜 ${name}`, 'oracle');
  }
  await tab(page, 'me');
  await look('我的', 'me');
  expect(blank).toEqual([]);
  expect(looked, '看過幾頁').toBe(tools.length + 8);
  expect(tools.length).toBeGreaterThanOrEqual(19);

  // 缺什麼就講缺什麼、按哪裡補
  const mv = page.locator('#view-me');
  await mv.locator('summary', { hasText: '查詢紀錄（0）' }).click();
  await expect(mv.getByText(/^還沒有紀錄。/)).toBeVisible();
  await oracle(page, '解惑');
  await ov.locator('summary', { hasText: '起卦紀錄（0 筆）' }).click();
  await expect(ov.getByText(/^還沒有起卦紀錄。/)).toBeVisible();
  await tab(page, 'destiny');
  await tool.selectOption('blood');
  await expect(dv.getByText(/^選一個血型看看。/)).toBeVisible();
  await tool.selectOption('name');
  await expect(dv.getByRole('textbox', { name: '姓名（含姓氏）' })).toBeVisible();
  await tool.selectOption('people');
  await expect(dv.getByText(/^名單上只有你自己：到「我的」新增家人朋友/)).toBeVisible();
  await tool.selectOption('family');
  await dv.getByRole('button', { name: '去新增家人' }).click();
  await expect(mv).toBeVisible();

  // 沒填出生時間：紫微、稱骨排不出來，說明要什麼、給兩條路（看 13 個時辰、去補時間）
  await page.evaluate(() => {
    const people = JSON.parse(localStorage.getItem('star.v1.people'));
    Object.assign(people[0].raw, { knowTime: false, time: '' });
    localStorage.setItem('star.v1.people', JSON.stringify(people));
  });
  await page.reload();
  for (const id of ['ziwei', 'chenggu']) {
    await tab(page, 'destiny');
    await tool.selectOption(id);
    await expect(dv.getByText(/需要出生時間/)).toBeVisible();
    await dv.getByRole('button', { name: '到「我的」補時間' }).click();
    await expect(mv).toBeVisible();
    await tab(page, 'destiny');
    await dv.getByRole('button', { name: '不知道時間？看 13 個時辰對照' }).click();
    await expect(tool).toHaveValue('hours');
    await expect(page.locator('#hours-master .master-verdict')).toBeVisible();
  }
});

test('配對換「你們現在的關係」（V2 第 5 輪 U9）：老師解盤跟著變長變短，那排按鈕停在手指下、鍵盤焦點還在、打開的紅燈照樣開著——以前整張卡拆掉重做，Chrome 往回跳一千多 px，iPhone 跑掉 108px', async ({ page }) => {
  await seed(page, [ME, WIFE]);
  await page.goto('/');
  await oracle(page, '配對');
  const mv = page.locator('#oracle-match');
  const card = mv.locator('.match-result section.master');
  const { still, near, jumps, changed } = stayPut(page, card);
  for (const mode of ['快速', '精準']) {
    await mv.locator('.seg label', { hasText: mode }).click();
    await mv.getByRole('button', { name: '開始配對' }).click();
    // 精準要等八字合婚算好、老師解盤重畫完
    if (mode === '精準') await expect(mv.locator('.master-box')).toContainText('星盤＋八字');
    else await expect(card).toBeVisible();
    await settled(page, 'oracle');
    const rel = mv.locator('#match-path');
    const status = rel.getByRole('radiogroup', { name: '你們現在的關係' });
    const flags = rel.locator('details.red-flags');
    await flags.locator('summary').click();
    await near(status);
    for (const label of ['還在認識', '交往中', '已婚／同居', '還在認識']) {
      await still(`${mode}・${label}`, status, () => status.locator('label', { hasText: label }).click());
      await expect(status.getByRole('radio', { name: label })).toBeChecked();
    }
    await expect(rel.getByRole('heading', { name: '還在認識：要不要繼續？' })).toBeVisible();
    await expect(flags).toHaveAttribute('open', '');
    // 用鍵盤（或切換控制）選：換到下一個，焦點還在這排按鈕上，才能再按下一次
    await status.getByRole('radio', { name: '還在認識' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(status.getByRole('radio', { name: '交往中' })).toBeChecked();
    await expect(status.getByRole('radio', { name: '交往中' })).toBeFocused();
    await expect(rel.getByRole('heading', { name: '交往中：要不要走向婚姻？' })).toBeVisible();
  }
  expect(changed(), '老師解盤的高度變過幾次').toBeGreaterThanOrEqual(2);
  expect(jumps, '換關係，那排按鈕跑掉').toEqual([]);
});

test('找功能（12/8 介面盤點）：工具格裡打「大運」「農民曆」，點了直接帶到那一段（也會換分頁）；選字中不搜、找不到和缺資料都會說', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00+08:00'));
  const AUNT = { ...MOM, id: 'p-00000000000a0b0c', name: '阿姨', fullName: '林小華', raw: { ...MOM.raw, knowTime: false, time: '' } };
  await seed(page, [ME, MOM, AUNT]);
  await page.goto('/');
  // 工具格打開後最上面就是找功能（不另外佔第一屏）
  let { grid, box, status, hits } = await findBox(page);
  await expect(grid.locator('> summary')).toHaveText('找功能・看全部工具（19 個）');
  // 大運：寫出在哪裡；點了換到八字、大運那張卡停在標題列下面，焦點在它的標題；工具格收起來、搜尋清掉
  await box.fill('大運');
  await expect(status).toHaveText('找到 1 個');
  await expect(hits).toHaveCount(1);
  await expect(hits.first()).toContainText('大運');
  await expect(hits.first()).toContainText('命盤・八字命盤');
  await hits.first().click();
  await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('bazi');
  await landed(page, 'bazi-dayun');
  await expect(grid).not.toHaveAttribute('open', '');
  ({ grid, box, status, hits } = await findBox(page));
  await expect(box).toHaveValue('');
  await expect(hits).toHaveCount(0);
  // 已經在八字：不重畫，直接捲到喜用神；工具格一樣收起來（不然捲回上面還攤著上次的結果）
  await box.fill('喜用神');
  await hits.first().click();
  await landed(page, 'bazi-yongshen');
  await expect(page.locator('#tool-grid')).not.toHaveAttribute('open', '');

  // 打注音選字中不搜（每打一個符號就跳「找不到」會一直閃）；選好字才搜
  ({ grid, box, status, hits } = await findBox(page));
  await box.evaluate((el) => el.dispatchEvent(new CompositionEvent('compositionstart', { data: '' })));
  await box.fill('ㄋㄨㄥˊ');
  await page.waitForTimeout(300);
  await expect(status).toHaveText('');
  await expect(hits).toHaveCount(0);
  await box.evaluate((el) => {
    el.value = '農民曆';
    el.dispatchEvent(new CompositionEvent('compositionend', { data: '農民曆' }));
  });
  await expect(status).toHaveText('找到 1 個');
  // iPhone 鍵盤的「搜尋」鍵：收起鍵盤（不自動選第一個）
  await box.focus();
  await box.press('Enter');
  await expect(box).not.toBeFocused();
  await expect(page.locator('body')).toHaveAttribute('data-view', 'destiny');
  // 農民曆在運勢的「挑日子」：換分頁、打開那條摺疊，再捲到那張卡。第一次打開分頁時，捲過去之後上面的卡才陸續畫完、把它往下推：
  // 這裡在捲過去 50ms 後故意在上面塞 600px，要追著捲到新的位置，不能停在原本的地方（那時候它已經被推出畫面）
  await page.evaluate(() => {
    const push = () => {
      if (window.scrollY < 100) return;
      removeEventListener('scroll', push);
      setTimeout(() => document.querySelector('#view-today').prepend(Object.assign(document.createElement('div'), { style: 'height: 600px' })), 50);
    };
    addEventListener('scroll', push);
  });
  await hits.first().click();
  await expect(page.locator('body')).toHaveAttribute('data-view', 'today');
  await landed(page, 'almanac');
  // 回到命盤：工具格收著、搜尋清掉（換分頁前就收好）
  await tab(page, 'destiny');
  await expect(page.locator('#tool-grid')).not.toHaveAttribute('open', '');

  // 找不到要說怎麼辦；太多筆先列 6 個並說可以多打幾個字
  ({ grid, box, status, hits } = await findBox(page));
  await box.fill('量子力學');
  await expect(status).toHaveText('找不到「量子力學」：換個說法（例如「財運」「八字」「流年」），或從下面的工具找。');
  await expect(hits).toHaveCount(0);
  await box.fill('運');
  await expect(status).toHaveText(/^找到 \d+ 個，先列前 6 個；多打幾個字可以縮小範圍。$/);
  await expect(hits).toHaveCount(6);

  // 缺出生時間：紫微排不出來，大限那一段不會出現。照樣帶到紫微，但要說為什麼停在最上面（不默默失敗）
  await page.locator('#who').selectOption({ label: '阿姨' });
  ({ grid, box, status, hits } = await findBox(page));
  await box.fill('大限');
  await hits.first().click();
  await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('ziwei');
  await expect(page.locator('#toast')).toHaveText('這個人的資料還看不到「大限」，先停在最上面。多半是缺出生時間，可以到「我的」補上。');
  await expect(page.locator('#ziwei-decades')).toHaveCount(0);
});

// 每一筆都真的點過：卡片改了 id、搬到別的工具或分頁，這裡會紅（單元測試只看得到 id 有沒有寫在程式裡）
for (const [label, list] of [['命盤的工具', FEATURES.filter((f) => f.go.tool)], ['運勢、占卜、我的', FEATURES.filter((f) => f.go.view)]]) {
  test(`找功能：每一筆都帶得到、看得到（${label}，${list.length} 筆）`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.clock.setFixedTime(new Date('2026-12-08T10:00:00+08:00'));
    await seed(page, [ME, MOM]);
    await page.goto('/');
    for (const f of list) {
      const { hits } = await findBox(page);
      await page.locator('#tool-grid').getByRole('searchbox', { name: '找功能' }).fill(f.name);
      await hits.filter({ has: page.getByText(f.name, { exact: true }) }).click();
      const g = f.go;
      if (g.tool) await expect(page.getByRole('combobox', { name: '選擇命理工具' }), f.name).toHaveValue(g.tool);
      else await expect(page.locator('body'), f.name).toHaveAttribute('data-view', g.view);
      if (g.topic) await expect(page.getByRole('combobox', { name: '選擇專題' }), f.name).toHaveValue(g.topic);
      if (g.panel) await expect(page.locator(`#oracle-${g.panel}`), f.name).toBeVisible();
      if (g.unit) await expect(page.locator(`#view-today .seg input[value="${g.unit}"]`), f.name).toBeChecked();
      if (g.focus) await landed(page, g.focus);
    }
  });
}

// 找功能跳到「工具本身」（沒有要捲的段落）後，「捲不到時要說的話」不能留著給下一次捲動用。
// 修之前：改測驗答案、那一項改完消失時，跳出「這個人的資料還看不到「綜合解讀」…多半是缺出生時間」，這個人明明有出生時間
test('找功能跳到工具本身之後，改測驗答案、那一項改完消失，不會跳出「看不到」的提示', async ({ page }) => {
  const answers = QUESTIONS.map(() => 4);
  // 企業型 6 題：4 題非常喜歡、2 題很不喜歡 → 「有主見、能帶頭」算一半一半；再改 1 題就說中，這一項從清單消失
  const E = itemsOf('ri', 'E');
  E.forEach((i, k) => { answers[i] = k < 4 ? 5 : 1; });
  await seed(page, [{ ...ME, quiz: scoreQuiz(answers, '2026-11-29') }]);
  await page.goto('/');
  let { box, hits } = await findBox(page);
  await box.fill('八字命盤');
  await hits.first().click();
  await landed(page, 'bazi-chart');
  ({ box, hits } = await findBox(page));
  await box.fill('綜合解讀');
  await hits.first().click();
  await expect(page.getByRole('combobox', { name: '選擇命理工具' })).toHaveValue('reading');
  // 跳到工具本身不會替你打開推算過程；測驗對照收在裡面
  await openFold(page, 'reading');
  await page.locator('#tc-half > summary').click();
  const diff = page.locator('#tc-diff-lead');
  await diff.locator('summary').click();
  const q = E[4] + 1;
  await diff.getByRole('combobox', { name: new RegExp(`^第 ${q} 題：`) }).selectOption('5');
  await expect(page.locator('#toast')).toHaveText(`第 ${q} 題已改，分數重算好了`);
  await expect(page.locator('#tc-diff-lead')).toHaveCount(0);
  // 要確認的是「1.5 秒後沒有發生的事」（捲不到時最多等 1.5 秒才說），只能等過那個時間再看
  await page.waitForTimeout(2500);
  await expect(page.locator('#toast')).toHaveText(`第 ${q} 題已改，分數重算好了`);
});

test('版面：320px 寬的手機，各分頁與面板都沒有水平捲動、沒有「null／undefined」字樣', async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const stops = [['today'], ['today', '這個月'], ['today', '今年'], ['today', '今天'], ['destiny'], ['destiny', 'name'], ['destiny', 'career'], ['destiny', 'fengshui'], ['destiny', 'family'], ['destiny', 'bazi'], ['destiny', 'blood'], ['destiny', 'numerology'], ['destiny', 'maya'], ['destiny', 'ziwei'], ['destiny', 'humandesign'], ['destiny', 'liunian'], ['destiny', 'cross'], ['destiny', 'chenggu'], ['oracle', '解惑'], ['oracle', '塔羅'], ['oracle', '樂透'], ['oracle', '配對'], ['me']];
  for (const [view, sub] of stops) {
    if (view === 'oracle') await oracle(page, sub);
    else await tab(page, view);
    // 運勢的三段連推算過程、挑日子一起量
    if (view === 'today' && sub) {
      await span(page, sub);
      await openFold(page, { 今天: 'today', 這個月: 'month', 今年: 'year' }[sub]);
      await openFold(page, 'pick');
    }
    if (view === 'destiny' && sub) await page.getByRole('combobox', { name: '選擇命理工具' }).selectOption(sub);
    // 解惑要起過卦，結果（卦象、好日子）才會出現
    if (sub === '解惑') await page.locator('#oracle-jiehuo').getByRole('button', { name: '起卦' }).click();
    await settled(page, view);
    const visible = await page.locator(`#view-${view}`).innerText();
    expect(visible, `${view}${sub ? `／${sub}` : ''} 出現程式值`).not.toMatch(/\bnull\b|\bundefined\b|NaN|\[object /);
    // 圓環裡的數字不能超出圓環（生命靈數「32／5」曾在 iPhone 上超出去）：字寬要小於圓環內徑（扣掉兩邊 8px 的環）
    const ringOverflow = await page.locator(`#view-${view} .score-ring`).evaluateAll((rings) => rings
      .filter((r) => r.offsetParent)
      .map((r) => ({ ring: Math.round(r.getBoundingClientRect().width), text: Math.round(r.querySelector('b')?.getBoundingClientRect().width || 0), label: r.textContent }))
      .filter((x) => x.text > x.ring - 16));
    expect(ringOverflow, `${view}${sub ? `／${sub}` : ''} 圓環裡的字超出圓環`).toEqual([]);
    const { overflow, culprits } = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      // 列出超出右邊界最多的元素：CI 的 WebKit 才會溢出時，靠這份清單就知道要修哪裡
      const culprits = [...document.querySelectorAll('body *')]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ el, r }) => r.width > 0 && r.right > vw + 0.5 && !el.closest('[hidden]'))
        .sort((a, b) => b.r.right - a.r.right)
        .slice(0, 6)
        .map(({ el, r }) => {
          const cs = getComputedStyle(el);
          const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
          return `${el.tagName.toLowerCase()}${cls}「${(el.textContent || '').trim().slice(0, 16)}」left ${Math.round(r.left)} width ${Math.round(r.width)} right ${Math.round(r.right)}（position ${cs.position}、min-width ${cs.minWidth}、white-space ${cs.whiteSpace}）`;
        });
      const overflowNow = () => document.documentElement.scrollWidth - vw;
      const overflow = overflowNow();
      // 外框都沒超出卻還能捲動時（文字、偽元素、表單元件內部溢出）：逐層「只留一個子元素、其他先藏起來」，
      // 留下它仍會捲動就往裡面找，最後停在自己造成溢出的元素（同時有好幾個也找得到其中一個）
      const path = [];
      if (overflow > 0) {
        const pinned = []; // 往下找時把其他分支先藏著，免得別的分支（例如另一張一樣的卡片）干擾判斷；最後全部還原
        const hide = (els) => els.map((el) => { const keep = el.style.display; el.style.display = 'none'; return [el, keep]; });
        const restore = (list) => list.forEach(([el, keep]) => { el.style.display = keep; });
        let node = document.body;
        for (let depth = 0; depth < 30; depth += 1) {
          const kids = [...node.children].filter((k) => getComputedStyle(k).display !== 'none');
          const all = hide(kids);
          const selfCause = overflowNow() > 0;
          restore(all);
          if (selfCause) {
            if (path.length) path.push('（子元素全藏仍會捲動：是它自己的文字、::before／::after 或表單元件內部）');
            break;
          }
          const hit = kids.find((k) => {
            const others = hide(kids.filter((o) => o !== k));
            const still = overflowNow() > 0;
            restore(others);
            return still;
          });
          if (!hit) break;
          pinned.push(...hide(kids.filter((o) => o !== hit)));
          const r = hit.getBoundingClientRect();
          const cls = typeof hit.className === 'string' && hit.className ? `.${hit.className.trim().split(/\s+/).join('.')}` : '';
          path.push(`${hit.tagName.toLowerCase()}${cls}（left ${Math.round(r.left)}、width ${Math.round(r.width)}、scrollWidth ${hit.scrollWidth}、overflow ${getComputedStyle(hit).overflowX}）`);
          node = hit;
        }
        restore(pinned.reverse());
      }
      return { overflow, culprits: culprits.length ? culprits : path.length ? [`只留這一路就會捲動：${path.join(' > ')}`] : [] };
    });
    expect(overflow, `${view}${sub ? `／${sub}` : ''} 不應水平捲動；超出的元素：${culprits.join('；') || '無'}`).toBeLessThanOrEqual(0);
  }
});

// ── V2 第 3 輪：UI 量測（V2 驗收文件第 3 節第 1～4、7、8 條）。判準和 V2 規劃時實測的一樣，寫在下面的函式裡。
// 規劃時量到：390 寬只有右上角換人選單 36px 高（U2）、命盤結果區相鄰的卡 0px（U1）、320 和 1440 寬的吉時格字 11px（U4）。
/** 走一遍的 17 個畫面：四個分頁（運勢分今天、這個月、今年）、命盤常用的 9 個工具、占卜按一下才有結果的三個面板（塔羅在減少動態時不進儀式） */
const UI_STOPS = [
  { name: '今天', view: 'today', go: (page) => expect(page.locator('#today-hero')).toBeVisible() },
  { name: '這個月', view: 'today', go: (page) => span(page, '這個月') },
  { name: '今年', view: 'today', go: (page) => span(page, '今年') },
  { name: '命盤（第一次進來）', view: 'destiny', go: (page) => tab(page, 'destiny') },
  ...['bazi', 'ziwei', 'reading', 'topics', 'liunian', 'cross', 'career', 'fengshui', 'qimen'].map((id) => ({
    name: `命盤／${id}`, view: 'destiny', go: (page) => page.getByRole('combobox', { name: '選擇命理工具' }).selectOption(id),
  })),
  { name: '解惑', view: 'oracle', go: async (page) => {
    await oracle(page, '解惑');
    await page.locator('#oracle-jiehuo').getByRole('button', { name: '起卦', exact: true }).click();
    await expect(page.locator('#jh-story')).toBeVisible();
  } },
  { name: '塔羅', view: 'oracle', go: async (page) => {
    await oracle(page, '塔羅');
    await page.locator('#oracle-tarot').getByRole('button', { name: '洗牌並抽牌' }).click();
    await expect(page.locator('#tarot-result .master-verdict')).toBeVisible();
  } },
  { name: '配對', view: 'oracle', go: async (page) => {
    await oracle(page, '配對');
    const mv = page.locator('#oracle-match');
    await mv.locator('.seg label', { hasText: '精準' }).click();
    await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(MOM.id);
    await mv.getByRole('button', { name: '開始配對' }).click();
    await expect(mv.locator('.match-result h2').first()).toBeVisible();
  } },
  { name: '我的', view: 'me', go: (page) => tab(page, 'me') },
];

/**
 * 頁面上看得到、不到 44×44 的可點元件。判準照規劃時的實測：radio、checkbox 量外面的 label（點的是它）；
 * 由旁邊按鈕觸發的隱藏檔案選擇器不算；寬高四捨五入到整數 px。行內連結也算（目前一個都沒有；有了再談例外）
 */
function smallTargets() {
  const shown = (el) => !el.closest('[hidden]') && el.getClientRects().length > 0 && (!el.checkVisibility || el.checkVisibility({ visibilityProperty: true }));
  const seen = new Set();
  const out = [];
  for (const el of document.querySelectorAll('button, a, select, input:not([type=hidden]), textarea, [role=button], summary')) {
    if (el.tagName === 'INPUT' && el.type === 'file') continue;
    const t = el.tagName === 'INPUT' && /^(radio|checkbox)$/.test(el.type) && el.labels && el.labels[0] ? el.labels[0] : el;
    if (seen.has(t) || !shown(t)) continue;
    seen.add(t);
    const r = t.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const [w, hh] = [Math.round(r.width), Math.round(r.height)];
    if (w >= 44 && hh >= 44) continue;
    const cls = typeof t.className === 'string' && t.className.trim() ? `.${t.className.trim().split(/\s+/).join('.')}` : '';
    out.push(`${t.tagName.toLowerCase()}${cls}「${(t.getAttribute('aria-label') || t.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 12)}」${w}×${hh}`);
  }
  return out;
}

test('觸控 ≥44px（V2 U2）：390 寬 17 個畫面裡看得到的可點元件都至少 44×44——以前右上角的換人選單只有 36px 高；頁首變高後，捲動留給頁首的空間還夠', async ({ page }) => {
  test.setTimeout(240_000);
  await seed(page, [ME, MOM]);
  await page.goto('/');
  const small = [];
  let bar = 0;
  for (const stop of UI_STOPS) {
    await stop.go(page);
    await settled(page, stop.view);
    small.push(...(await page.evaluate(smallTargets)).map((x) => `${stop.name}：${x}`));
    bar = Math.max(bar, await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().height));
  }
  expect(small, '390 寬不到 44×44 的可點元件').toEqual([]);
  // 頁首不能比捲動時留給它的空間（css/app.css 的 scroll-padding-top）高：不然 Tab 移到的元素、找功能捲過去的段落會躲在頁首底下
  const pad = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop));
  expect(bar, `頁首最高 ${bar}px，捲動留給頁首 ${pad}px`).toBeLessThanOrEqual(pad);
});

/**
 * 照畫面順序相鄰的兩張卡之間的距離；「跳到」那一排也算一塊（第 5 輪 5A 前它下面多留 12px，離第一張卡 26px）。
 * 推算過程摺疊量它看得到的那一條（打開時下面接裡面的卡）；
 * 卡外面包了幾層 div 都算（工作方向的總評、深入說明各包一層，只比同一個外框裡的兄弟元素會漏掉）。
 * 只量上下排（左緣、寬度都對齊）、中間沒有別的看得到的東西的
 */
function cardGaps() {
  const shown = (el) => el.getClientRects().length > 0 && (!el.checkVisibility || el.checkVisibility());
  const title = (el) => (el.querySelector('h2, h3, .pf-label, .jump-label') || el).textContent.replace(/\s+/g, ' ').trim().slice(0, 12);
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
  const after = (x) => { let n = x; while (n && !n.nextElementSibling) n = n.parentElement; return n && n.nextElementSibling; };
  // a 的內容結束後、b 開始前的元素（b 的外框不算）：有看得到、有高度的，兩張卡就不算相鄰
  const between = (a, b) => {
    let n = after(a);
    while (n && n !== b) {
      if (n.contains(b)) { n = n.firstElementChild; continue; }
      if (shown(n) && n.getBoundingClientRect().height >= 1) return n;
      n = after(n);
    }
    return null;
  };
  const boxes = [...document.querySelectorAll('.view:not([hidden]) .card, .view:not([hidden]) nav.jump, .view:not([hidden]) details.process-fold > summary')]
    .filter((el) => shown(el) && !el.parentElement.closest('.card'));
  const out = [];
  for (let i = 1; i < boxes.length; i += 1) {
    const [a, b] = [boxes[i - 1], boxes[i]];
    const [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
    if (Math.abs(ra.left - rb.left) >= 1 || Math.abs(ra.width - rb.width) >= 1 || between(a, b)) continue;
    const gap = Math.round(rb.top - ra.bottom);
    let box = b.parentElement;
    while (box && !box.contains(a)) box = box.parentElement;
    out.push({ gap, text: `「${title(a)}」→「${title(b)}」${gap}px（外框 ${name(box)}）` });
  }
  return out;
}

test('卡片間距 14px（V2 U1）：命盤 19 個工具（預設和打開推算過程）、解惑結果、配對的人物卡，相鄰的卡都隔 14px——以前結果區沒有排版設定，開運佈置、工作方向、家人關係、我需要的人、交叉分析、奇門、掌紋…的卡邊框黏在一起', async ({ page }) => {
  test.setTimeout(300_000);
  await seed(page, [ME, MOM]);
  await page.goto('/');
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  const picker = page.getByRole('combobox', { name: '選擇命理工具' });
  const tools = await picker.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  expect(tools.length).toBeGreaterThanOrEqual(19);
  const bad = [];
  let pairs = 0;
  const measure = async (where) => {
    // 等進場動畫播完再量：WebKit 剛加進來的卡會停在動畫起點一格（見配對間距那條，CI 曾量到 37px）
    await expect.poll(() => page.evaluate(() => document.getAnimations().every((a) => a.playState !== 'running'))).toBe(true);
    const found = await page.evaluate(cardGaps);
    pairs += found.length;
    bad.push(...found.filter((x) => x.gap !== 14).map((x) => `${where}：${x.text}`));
  };
  for (const id of tools) {
    await picker.selectOption(id);
    await settled(page, 'destiny');
    await measure(id);
    if (await page.locator(`#fold-${id}`).count()) {
      await openFold(page, id);
      await settled(page, 'destiny');
      await measure(`${id}（打開推算過程）`);
    }
  }
  // 占卜也有同樣的外框：解惑的老師解卦和推算過程摺疊、配對精準模式的兩張人物卡
  await oracle(page, '解惑');
  await page.locator('#oracle-jiehuo').getByRole('button', { name: '起卦', exact: true }).click();
  await expect(page.locator('#jh-story')).toBeVisible();
  await settled(page, 'oracle');
  await measure('解惑');
  await oracle(page, '配對');
  await page.locator('#oracle-match .seg label', { hasText: '精準' }).click();
  await settled(page, 'oracle');
  await measure('配對');
  expect(bad, '相鄰的卡不是隔 14px').toEqual([]);
  // 量到的對數：防止選擇器改名後什麼都沒量到也通過
  expect(pairs).toBeGreaterThanOrEqual(40);
});

test('頁長（V2 驗收第 6 條）：390 寬每個畫面打開時都不超過 5 屏——以前工作方向 10.2 屏、開運佈置 8.4、我需要的人 7.4、配對 6.2', async ({ page }) => {
  test.setTimeout(240_000);
  await seed(page, [ME, WIFE, MOM]);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/');
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  const tools = await page.getByRole('combobox', { name: '選擇命理工具' }).locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  expect(tools.length).toBeGreaterThanOrEqual(19);
  const others = tools.filter((id) => !UI_STOPS.some((stop) => stop.name === `命盤／${id}`)).map((id) => ({
    name: `命盤／${id}`, view: 'destiny', go: () => page.getByRole('combobox', { name: '選擇命理工具' }).selectOption(id),
  }));
  const at = UI_STOPS.findIndex((stop) => stop.view === 'oracle');
  const couple = { name: '配對（配偶）', view: 'oracle', go: async () => {
    const mv = page.locator('#oracle-match');
    await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(WIFE.id);
    await mv.getByRole('button', { name: '開始配對' }).click();
    await expect(mv.locator('.match-result .master-box')).toContainText('星盤＋八字');
  } };
  const stops = [...UI_STOPS.slice(0, at), ...others, ...UI_STOPS.slice(at).flatMap((stop) => (stop.name === '配對' ? [stop, couple] : [stop]))];
  const long = [];
  await tab(page, 'today');
  for (const stop of stops) {
    await stop.go(page);
    await settled(page, stop.view);
    const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
    if (screens > 5) long.push(`${stop.name} ${screens.toFixed(2)} 屏`);
  }
  // 天天在用的人：狀況填好、測驗也做完（改之前這一頁 14.8 屏；只量空白狀態看不出來）
  await page.evaluate((more) => {
    const people = JSON.parse(localStorage.getItem('star.v1.people'));
    Object.assign(people[0], more);
    localStorage.setItem('star.v1.people', JSON.stringify(people));
    localStorage.setItem('star.v1.destinyTool', JSON.stringify('career'));
  }, {
    quiz: { v: 1, at: '2026-12-01', riasec: { R: 40, I: 70, A: 45, S: 55, E: 60, C: 50 }, big5: { E: 45, A: 60, C: 70, S: 55, O: 65 } },
    career: { current: 'accountant', years: '3-5', targets: ['ai_builder', 'creator'] },
  });
  await page.reload();
  await tab(page, 'destiny');
  await expect(page.locator('#quiz-card .master-verdict')).toContainText('興趣代碼');
  await expect(page.locator('#job-plan .job-summary')).toContainText('會計');
  await settled(page, 'destiny');
  const filled = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
  if (filled > 5) long.push(`工作方向（狀況填好、測驗做完） ${filled.toFixed(2)} 屏`);
  expect(long, '390 寬超過 5 屏的畫面').toEqual([]);
});

test('開運佈置、我需要的人：結論在第一屏（2026-12-23 收短）——以前開運佈置第一屏只看得到八條重點的第一條；長清單收進摺疊、字都還在，勾選和查生日從別的地方點過來會自己打開', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T10:00:00+08:00'));
  await seed(page, [ME, WIFE, MOM]);
  await page.goto('/');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  const pm = dv.locator('#people-master');
  // 不用滑就看得到整段（最小的 320×568 看得到開頭就好）
  for (const [width, height] of [[320, 568], [390, 664]]) {
    await page.setViewportSize({ width, height });
    await tab(page, 'destiny');
    const seen = {};
    await tool.selectOption('people');
    await expect(pm.locator('.master-verdict')).toContainText('你最需要帶資源、帶案子的人');
    await settled(page, 'destiny');
    seen.我需要的人 = await onScreen(pm.locator('.master-verdict'));
    await tool.selectOption('fengshui');
    await expect(dv.locator('#fs-lead')).toHaveText('今年開運的東西放在屋子的「東、東南」。');
    await settled(page, 'destiny');
    seen['開運佈置（放哪裡）'] = await onScreen(dv.locator('#fs-lead'));
    if (width === 390) seen['開運佈置（擺什麼）'] = await onScreen(dv.locator('#fs-head > li').first());
    for (const [where, { top, bottom, bar }] of Object.entries(seen)) {
      expect(top, `${width} 寬 ${where}：結論在第一屏`).toBeLessThan(bar);
      if (width === 390) expect(bottom, `390 寬 ${where}：整段都在分頁列上面`).toBeLessThanOrEqual(bar);
    }
  }
  // 收起來的都還在：重點 8 條、財位要與不要、每一樣的用處、座位原則；預設都收著
  for (const id of ['fs-plan', 'fs-corner', 'fs-store', 'fs-fix-pick', 'fs-items-more', 'fs-seat-more']) await expect(dv.locator(`#${id}`), id).not.toHaveAttribute('open', '');
  await expect(dv.locator('#fs-plan > summary')).toHaveText('看全部 8 條重點和原因');
  await expect(dv.locator('#fs-plan ol.plan > li')).toHaveCount(8);
  await expect(dv.locator('#fs-corner ul.reasons > li')).toHaveCount(10);
  await expect(dv.locator('#fs-seat-more ul.reasons > li')).toHaveCount(6);
  // 方塊以前寫「有利方位 南」，和今年改放「東、東南」打架：擺什麼那張卡外面不再寫方位
  await expect(dv.locator('#fs-items .fix-steps')).not.toContainText(/方位|「南」/);
  // 財位、座位卡的「看化解」：勾選的清單自己打開，停在那一類
  await dv.locator('#fs-corner > summary').click();
  await dv.getByRole('button', { name: '財位是窗戶、走道或廁所？看化解' }).click();
  await expect(dv.locator('#fs-fix-pick')).toHaveAttribute('open', '');
  await expect(dv.getByRole('combobox', { name: '哪個地方有狀況' })).toHaveValue('wealth');
  // 找功能「查剛認識的人」：收著的表單自己打開
  const { box, hits } = await findBox(page);
  await box.fill('剛認識');
  await hits.first().click();
  await landed(page, 'people-quick');
  await expect(dv.locator('#people-quick')).toHaveAttribute('open', '');
  await expect(dv.locator('#people-quick').getByRole('button', { name: '看是哪一種人' })).toBeVisible();
});

/** 名單很長的人：連自己和媽媽共 21 位（虛構）。兩位沒填出生時間、兩位未滿 18 歲 */
const FOLK = [['小美', '女', 1992, 3, 9, '14:30'], ['阿傑', '男', 1988, 3, 3, ''], ['阿芳', '女', 1980, 11, 22, ''], ['小寶', '男', 2020, 5, 5, '10:00'], ['阿嬤', '女', 1945, 2, 2, '07:00'], ['阿月', '女', 1985, 11, 25, '20:00'], ['三姨', '女', 1954, 6, 7, '13:00'],
  ['四姨', '女', 1958, 6, 18, '13:00'], ['五姨', '女', 1964, 12, 28, '07:00'], ['三嬸', '女', 1961, 6, 8, '14:00'], ['三叔', '男', 1966, 12, 25, '10:00'], ['姑婆', '女', 1948, 3, 12, '10:00'], ['舅公', '男', 1950, 5, 19, '09:00'],
  ['姨婆', '女', 1956, 12, 24, '20:00'], ['二伯', '男', 1967, 1, 1, '12:00'], ['小凱', '男', 2018, 6, 24, '08:00'], ['阿哲', '男', 1999, 11, 18, '16:00'], ['表哥', '男', 1980, 6, 1, '10:00'], ['表姊', '女', 1980, 6, 13, '16:00']]
  .map(([name, gender, year, month, day, time], i) => ({ id: `p-00000000000000${i + 10}`, name, gender, createdAt: '2026-12-15T00:00:00.000Z',
    raw: { calendar: 'solar', era: 'ad', year, month, day, leap: false, knowTime: Boolean(time), time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null } }));

test('我需要的人：名單 21 個人也在 5 屏內（2026-12-23）——每一種人先列 3 位、有好記號的排前面，按「還有 4 位」就地展開；弱點要誰補只列最合適的 3 位，其他人在摺疊裡', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.clock.setFixedTime(new Date('2026-12-23T10:00:00+08:00'));
  await seed(page, [ME, MOM, ...FOLK]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('people');
  const roles = dv.locator('#people-roles');
  const also = roles.locator('.need-role.lv-also');
  const shown = also.locator('button.need-chip:visible .need-name');
  const more = also.locator('.need-rest');
  await expect(roles).not.toHaveAttribute('aria-busy', /./);
  // 有好記號（貴人生肖、生肖合）的排前面，剩下的收成一格；平常的那一種只佔一排
  await expect(shown).toHaveText(['阿哲', '舅公', '小美']);
  await expect(also.locator('button.need-chip:visible .badge')).toHaveText(['貴人生肖', '生肖半合']);
  await expect(more).toHaveText('還有 4 位');
  await expect(roles.locator('.need-role.lv-need .need-rest')).toHaveCount(0); // 剛好 4 位：直接列完，不收
  await expect(roles.locator('.need-role.lv-normal button.need-chip:visible .need-name')).toHaveText(['阿月']);
  // 弱點要誰補：外面只列最合適的 3 位（個性和八字都對得上的先），五位都在摺疊裡
  const weak = dv.locator('#people-weak');
  await expect(weak.locator('.need-names').first()).toHaveText('個性補得到：三叔（自律負責、守規矩；八字上也是）、小美、三姨（都是有主見、能帶頭）等 5 位。');
  await expect(weak.locator('#people-weak-why .need-stage').first()).toContainText('、小美、三姨、姑婆、舅公（都是有主見、能帶頭）。');
  await expect(weak.locator('#people-weak-why .need-stage').first()).toContainText('八字上是「給你目標、管得住你的人」：阿芳、阿月。');
  await settled(page, 'destiny');
  const screens = await page.evaluate(() => document.documentElement.scrollHeight / 664);
  expect(screens, `${screens.toFixed(2)} 屏`).toBeLessThanOrEqual(5);
  // 展開：同一格變「收起來」，全部的人都點得開
  await more.click();
  await expect(shown).toHaveCount(7);
  await expect(more).toHaveText('收起來');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const last = await shown.last().innerText();
  await also.getByRole('button', { name: last }).click();
  await expect(also.getByRole('region', { name: `${last}的卡片` })).toBeVisible();
  // 收起來：那個人的卡片一起收，焦點還在這一格
  await more.click();
  await expect(shown).toHaveCount(3);
  await expect(roles.locator('.pcard')).toHaveCount(0);
  await expect(more).toHaveText('還有 4 位');
  await expect(more).toBeFocused();
});

test('我需要的人：名單 21 個人、名字都三個字，看誰的頁面都在 5 屏內（2026-12-23）——以前沒填出生時間的那位超過，優點一樣的三個人各寫一次佔四行', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.clock.setFixedTime(new Date('2026-12-23T10:00:00+08:00'));
  // 名字長短會多出好幾行：兩個字的名單量得過，換成常見的三個字就不一定
  const folk = FOLK.map((x, i) => ({ ...x, name: `${'甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申'[i]}${x.name}` }));
  await seed(page, [ME, MOM, ...folk]);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('people');
  const who = page.getByRole('combobox', { name: '目前查看的人' });
  const all = {};
  for (const x of [ME, MOM, ...folk]) {
    await who.selectOption(x.id);
    await expect(dv.locator('#people-master h2')).toHaveText(`${x.self ? '我' : x.name}需要哪些人`);
    // 名單、弱點、卡關三張都比對完，才是真正的高度
    for (const id of ['people-roles', 'people-weak', 'people-stuck']) await expect(dv.locator(`#${id}`)).not.toHaveAttribute('aria-busy', /./);
    all[x.name] = await page.evaluate(() => document.documentElement.scrollHeight / 664);
  }
  expect(Object.keys(all).length).toBe(21);
  expect(Object.entries(all).filter(([, screens]) => screens > 5).map(([name, screens]) => `${name} ${screens.toFixed(2)} 屏`)).toEqual([]);
});

/** 第一層：老師說的結論和建議（V2 U3：不小於 15px）。每一個都要在走過的畫面裡真的出現過，改名後才不會什麼都沒量到也通過 */
const FIRST_LAYER = ['.story-lead', '.story-p', '.master-verdict', '.sum-claim', '.sum-do', '.master-close', '.pt-claim', '.pt-line', '.plan > li',
  '.cross-conclusion', '.cross-advice > li', '.need-helps', '.fix-alt', '.say'];
/**
 * 看得到的每一段字在畫面上有幾 px（圖裡的字乘上圖縮放的比例），挑出三種不合規格的：
 * tiny：小於 12px；low：第一層小於 15px（裡面的「怎麼做」、吉凶徽章是標籤，不算）；
 * long：一整句話（15 個字以上、有逗號或句號）小於 14px，而且不在標籤、副標、依據、出處、頁尾的位置——說明句要用 .note 或段落的 .small。
 * 塔羅牌面（svg.ta-face）的數字和牌名是牌圖的一部分，不量
 */
function textSizes({ root = 'body', first = [] } = {}) {
  const shown = (el) => !el.closest('[hidden]') && el.getClientRects().length > 0 && (!el.checkVisibility || el.checkVisibility({ visibilityProperty: true }));
  const name = (el) => { const c = el.getAttribute('class'); return `${el.tagName.toLowerCase()}${c && c.trim() ? `.${c.trim().split(/\s+/).join('.')}` : ''}`; };
  const out = { count: 0, seen: [], tiny: [], low: [], long: [] };
  const seen = new Set();
  const known = new Map();
  const add = (list, el, px, text) => {
    const line = `${name(el.parentElement)} > ${name(el)} ${px}px「${text.slice(0, 14)}」`;
    if (!list.includes(line)) list.push(line);
  };
  for (const box of document.querySelectorAll(root)) {
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent.replace(/\s+/g, '');
      const el = n.parentElement;
      if (!text || !el) continue;
      if (!known.has(el)) known.set(el, !el.closest('svg.ta-face, script, style, noscript, option') && shown(el));
      if (!known.get(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue; // 給朗讀用的隱藏字
      let px = parseFloat(getComputedStyle(el).fontSize);
      if (el instanceof SVGElement) { const m = el.getScreenCTM(); px *= Math.hypot(m.a, m.b); }
      px = Math.round(px * 10) / 10;
      out.count += 1;
      if (px < 12) add(out.tiny, el, px, text);
      const layer = el.closest('.pt-k, .badge') ? undefined : first.find((sel) => el.closest(sel));
      if (layer) {
        seen.add(layer);
        if (px < 15) add(out.low, el, px, text);
      } else if (px < 14 && text.length >= 15 && /[，。；]/.test(text) && !el.closest('.fine, .sub, .pf-list, .tl-basis, .footnote, small')) add(out.long, el, px, text);
    }
  }
  out.seen = [...seen];
  return out;
}

/** 摺疊標題、小標、圖示裡還是金色的（V2 U11：金色只給頁面標題、結果、目前選的和按得下去的，到處都金色就看不出哪個重要） */
function goldLabels() {
  const probe = document.createElement('i');
  probe.style.color = 'var(--gold)';
  document.body.append(probe);
  const gold = getComputedStyle(probe).color;
  probe.remove();
  return [...document.querySelectorAll('main summary, main h2, main h3, main h4, main .ico, main .kicker, main .pf-label, main .story-k, main .pt-k, main dt')]
    .filter((el) => el.getClientRects().length && getComputedStyle(el).color === gold)
    .map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') || ''}「${el.textContent.trim().slice(0, 12)}」`);
}

test.describe('1 倍像素', () => {
  // 量的是 css 的 px，和像素密度無關：照 iPhone 的 3 倍像素畫 1440 寬，WebKit 一個畫面要 4～9 秒
  test.use({ deviceScaleFactor: 1 });

  test('字級（V2 U3、U4、U10）：25 個畫面摺疊全打開，320、390、1440 寬的字都至少 12px（圖裡的字照縮放後算）；老師說的結論和建議至少 15px；整句的說明至少 14px；摺疊標題、小標、圖示不是金色（U11）', async ({ page }) => {
    test.setTimeout(300_000);
    await seed(page, [ME, MOM]);
    await page.goto('/');
    await tab(page, 'destiny');
    await settled(page, 'destiny'); // 選單還沒畫出來就讀會拿到空的清單，下面只走 16 個畫面
    const tools = await page.getByRole('combobox', { name: '選擇命理工具' }).locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
    expect(tools.length).toBeGreaterThanOrEqual(19);
    const others = tools.filter((id) => !UI_STOPS.some((stop) => stop.name === `命盤／${id}`)).map((id) => ({
      name: `命盤／${id}`, view: 'destiny', go: async () => { await tab(page, 'destiny'); await page.getByRole('combobox', { name: '選擇命理工具' }).selectOption(id); },
    }));
    const found = { tiny: [], low: [], long: [] };
    const gold = [];
    const seen = new Set();
    let least = Infinity;
    await tab(page, 'today'); // 前面為了讀工具清單停在命盤，第一個畫面（這個月）要從運勢頁切
    for (const stop of [...UI_STOPS.slice(1), ...others, { name: '今天', view: 'today', go: async () => { await tab(page, 'today'); await span(page, '今天'); } }]) {
      await stop.go(page);
      await settled(page, stop.view);
      // 打開到沒有收著的為止：打開之後才做卡的摺疊，裡面還有摺疊
      await expect.poll(async () => {
        const n = await page.evaluate(() => {
          const shut = [...document.querySelectorAll('details:not([open])')].filter((d) => !d.closest('[hidden]') && d.getClientRects().length > 0);
          shut.forEach((d) => { d.open = true; });
          return shut.length;
        });
        await settled(page, stop.view);
        return n;
      }, { message: `${stop.name}：摺疊全打開`, timeout: 30_000 }).toBe(0);
      for (const width of [390, 320, 1440]) {
        await resizeTo(page, width);
        const res = await page.evaluate(textSizes, { first: FIRST_LAYER });
        least = Math.min(least, res.count);
        res.seen.forEach((sel) => seen.add(sel));
        for (const kind of Object.keys(found)) found[kind].push(...res[kind].map((x) => `${stop.name}（${width} 寬）${x}`));
      }
      await resizeTo(page, 390);
      gold.push(...(await page.evaluate(goldLabels)).map((x) => `${stop.name} ${x}`));
    }
    expect.soft(gold, '摺疊標題、小標、圖示用了金色').toEqual([]);
    expect.soft(found.tiny, '小於 12px 的字').toEqual([]);
    expect.soft(found.low, '老師說的結論和建議小於 15px').toEqual([]);
    expect.soft(found.long, '整句的說明小於 14px').toEqual([]);
    // 防止選擇器改名、頁面沒畫出來就量，什麼都沒量到也通過
    expect.soft(FIRST_LAYER.filter((sel) => !seen.has(sel)), '走完都沒看到的第一層元素').toEqual([]);
    expect.soft(least, '一個畫面最少量到幾段字').toBeGreaterThanOrEqual(20);
  });
});

test('減少動態時結果都看得到（V2 動畫規格第 6 節）：16 個畫面裡浮上來的卡（.rv）不透明度都是 1、沒有一直在動的動畫', async ({ page }) => {
  test.setTimeout(240_000);
  await seed(page, [ME, MOM]);
  await page.goto('/');
  let checked = 0;
  for (const stop of UI_STOPS) {
    await stop.go(page);
    await settled(page, stop.view);
    // 一直在動的（星空、現在時辰的脈動點、轉圈）：系統設了減少動態效果就要停
    const forever = await page.evaluate(() => document.getAnimations()
      .filter((a) => a.effect && a.effect.getComputedTiming().endTime === Infinity)
      .map((a) => `${a.animationName || '程式做的動畫'}@${a.effect.target ? a.effect.target.tagName.toLowerCase() + (a.effect.target.id ? `#${a.effect.target.id}` : '') : '?'}${a.effect.pseudoElement || ''}`));
    expect(forever, `${stop.name}：減少動態時還在一直動`).toEqual([]);
    await expect.poll(() => page.evaluate(() => document.getAnimations().every((a) => a.playState !== 'running'))).toBe(true);
    const { n, faded } = await page.evaluate(() => {
      const shown = (el) => el.getClientRects().length > 0 && (!el.checkVisibility || el.checkVisibility());
      const list = [...document.querySelectorAll('.rv')].filter(shown);
      return {
        n: list.length,
        faded: list.filter((el) => getComputedStyle(el).opacity !== '1')
          .map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}「${el.textContent.replace(/\s+/g, ' ').trim().slice(0, 12)}」不透明度 ${getComputedStyle(el).opacity}`),
      };
    });
    expect(faded, `${stop.name}：減少動態時停在半透明的卡`).toEqual([]);
    checked += n;
  }
  // 量到的卡數：防止 .rv 改名後什麼都沒量到也通過
  expect(checked).toBeGreaterThanOrEqual(40);
});

test('吉時格（V2 U4）：320 寬改成一排 5 格、每格至少 44 寬，320 和 1440 寬的字都至少 12px——以前 320 寬一排 7 格只有 35 寬、字 11px，1440 寬也是 11px', async ({ page }) => {
  await seed(page);
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await tab(page, 'destiny');
    await page.getByRole('combobox', { name: '選擇命理工具' }).selectOption('qimen');
    await settled(page, 'destiny');
    // 奇門的「這一天 13 個時辰」預設就看得到
    const cells = await page.locator('#view-destiny .hours .hour').evaluateAll((els) => els.filter((el) => el.getClientRects().length).map((el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width * 10) / 10, top: Math.round(r.top), font: parseFloat(getComputedStyle(el).fontSize) };
    }));
    expect(cells, `${width} 寬`).toHaveLength(13);
    expect(cells.filter((c) => c.font < 12), `${width} 寬的吉時格字小於 12px`).toEqual([]);
    if (width === 320) {
      expect(Math.min(...cells.map((c) => c.w)), '320 寬每格的寬度').toBeGreaterThanOrEqual(44);
      expect(new Set(cells.map((c) => c.top)).size, '320 寬 13 格排成幾排（一排 5 格＝3 排）').toBe(3);
    }
  }
});

test.describe('版面不跳（V2 M4，動畫開著）', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('結論卡在出現的那一刻和進場動畫播完後，排版位置差不到 1px：今日、命盤第一次進來、八字、工作方向、配對（量排版位置，不算浮上來的位移）', async ({ page }) => {
    test.setTimeout(180_000);
    await seed(page, [ME, MOM]);
    // 結論卡第一次看得到時記下它在頁面上的排版位置：暫時用 !important 把 transform 全部關掉再量（!important 蓋得過動畫），
    // 進場浮上來的位移不算跳動。不用 offsetTop 一路加：每一層都捨入成整數，CI 的 WebKit（字型和本機不同）實際差不到 1px 也量成 765→766
    await page.addInitScript(() => {
      const SEL = '#today-hero, section.master, .match-result > section.card';
      const first = new Map();
      window.__firstTop = first;
      // 建構的樣式表走 CSSOM：index.html 的 CSP 擋 <style> 和 style 屬性，不擋這個（Chromium、WebKit 都沒有 CSP 錯誤）
      const flat = new CSSStyleSheet();
      flat.replaceSync('*, *::before, *::after { transform: none !important; translate: none !important; scale: none !important; rotate: none !important; }');
      flat.disabled = true;
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, flat];
      window.__layoutTop = (el) => {
        flat.disabled = false;
        const y = el.getBoundingClientRect().top + scrollY;
        flat.disabled = true;
        return y;
      };
      const scan = () => document.querySelectorAll(SEL).forEach((el) => {
        if (!first.has(el) && el.getClientRects().length) first.set(el, window.__layoutTop(el));
      });
      new MutationObserver(scan).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open'] });
    });
    const jumps = [];
    let seen = 0;
    const check = async (where) => {
      await animationsDone(page);
      await frames(page);
      const r = await page.evaluate(() => [...window.__firstTop].filter(([el]) => el.isConnected && el.getClientRects().length)
        .map(([el, y]) => ({ y, now: window.__layoutTop(el), text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 14) })));
      expect(r.length, `${where}：沒有量到結論卡`).toBeGreaterThan(0);
      seen += r.length;
      jumps.push(...r.filter((x) => Math.abs(x.now - x.y) >= 1).map((x) => `${where}「${x.text}」出現時 ${x.y.toFixed(2)}px、動畫播完 ${x.now.toFixed(2)}px`));
    };
    await page.goto('/');
    await settled(page, 'today');
    await check('今日');
    await tab(page, 'destiny');
    await settled(page, 'destiny');
    await check('命盤第一次進來');
    for (const id of ['bazi', 'career']) {
      await page.getByRole('combobox', { name: '選擇命理工具' }).selectOption(id);
      await settled(page, 'destiny');
      await check(`命盤／${id}`);
    }
    await oracle(page, '配對');
    const mv = page.locator('#oracle-match');
    await mv.locator('.seg label', { hasText: '精準' }).click();
    await mv.getByRole('combobox', { name: '第 2 位' }).selectOption(MOM.id);
    await mv.getByRole('button', { name: '開始配對' }).click();
    await expect(mv.locator('.match-result h2').first()).toBeVisible();
    await settled(page, 'oracle');
    await check('配對');
    expect(jumps, '結論卡被推動').toEqual([]);
    expect(seen).toBeGreaterThanOrEqual(5);
  });
});

test('掌紋：看圖選線形（含斷掌）、拍照描線自動判斷、左右手比較、存進名單；照片不上傳', async ({ page, baseURL }) => {
  await seed(page);
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('palm');
  const opts = dv.locator('.palm-options');
  const picker = palmCard(page, '看圖選線形');
  const photo = palmCard(page, '拍照描線（選用）');
  // 預設傳統「男左女右」：「我」是男生，一打開就看左手
  await expect(dv.getByRole('combobox', { name: '看哪隻手的看法' })).toHaveValue('gender');
  await expect(dv.locator('input[name="palm-hand"]:checked')).toHaveValue('left');
  await expect(dv.getByText('這是主要看的手：傳統「男左女右」，男生看左手。')).toBeVisible();
  await expect(dv.getByRole('combobox', { name: '慣用手' })).toBeHidden(); // 只有「看慣用手」這派才問
  // 看圖自選：第一題是斷掌，選完自動跳到下一題
  await expect(dv.getByRole('heading', { name: /感情線和智慧線是分開的/ })).toBeVisible();
  await opts.getByRole('button', { name: '半斷掌', exact: true }).click();
  await expect(dv.getByRole('heading', { name: /生命線（繞著拇指根部的弧線）/ })).toBeVisible();
  await opts.getByRole('button', { name: '短（到掌中）', exact: true }).click();
  await expect(dv.locator('.palm-item')).toHaveCount(2);
  // 老師怎麼看（使用者回饋「掌紋沒有老師說明」）：斷語直接斷最明顯的兩項
  const master = dv.locator('#palm-master');
  await expect(master.locator('.master-verdict')).toHaveText('左手 半斷掌，主在乎的事想得深、認定就堅持；生命線停在掌中，主獨立、習慣靠自己。');
  await expect(master).toContainText('主要看的手（男左女右）');
  // 只選兩項：兩項都在斷語裡，沒有三行結論（#287：以前三行就是「半斷掌：…」「生命線停在掌中：…」，名稱又唸一次），
  // 兩點直接攤開（防什麼、為什麼、怎麼做），不用再按「看完整解讀」；要防的習慣老師叮嚀也點名
  await expect(master.locator('.sum-claim')).toHaveCount(0);
  await expect(master.locator('summary', { hasText: '看完整解讀' })).toHaveCount(0);
  await expect(master.locator('ol.points .pt-claim')).toHaveText(['半斷掌：防情緒帶著判斷走', '生命線停在掌中：防一個人硬扛']);
  await expect(master.locator('ol.points')).toBeVisible();
  await expect(master.locator('.master-close')).toHaveText('老師叮嚀手相看的是習慣，不是命定：把「情緒帶著判斷走」和「一個人硬扛」改掉，好處就出得來。');
  await expect(master.getByRole('button', { name: '八字命盤' })).toBeVisible();
  // 好處、要注意的、怎麼做只在老師卡講一次，逐項說明不再列一遍
  await expect(dv.locator('.palm-item ul.reasons')).toHaveCount(0);
  await expect(master.locator('ol.points')).toContainText('生命線停在手掌中段（和壽命長短無關）');
  // 還沒儲存就整頁重載（iPhone 切到別的 App 再回來常這樣）：選擇要接回來
  await page.reload();
  await tab(page, 'destiny');
  await expect(dv.locator('.palm-step', { hasText: '斷掌' }).first()).toContainText('半斷掌');
  // 存檔的按鈕和提醒在選線形的卡底（12/13 收摺疊時一度跟著逐項解讀收進「看推算過程」，選完找不到存檔，E2E 抓到）
  await expect(picker.getByText('上次還沒儲存的選擇已經接回來了，記得按儲存')).toBeVisible();
  await expect(page.locator('#fold-palm button', { hasText: '存到我的資料' })).toHaveCount(0);
  // 逐項解讀、示意圖、左右手比較是老師結論的依據：收在推算過程裡
  await openFold(page, 'palm');
  await expect(dv.locator('.palm-item')).toHaveCount(2);
  await expect(dv.locator('.palm-item').getByText(/和壽命長短無關/)).toBeVisible();
  await expect(dv.getByText(/這些說法沒有根據/)).toBeVisible();
  await expect(dv.locator('#palm-master .master-verdict')).toContainText('半斷掌，主在乎的事想得深');
  await expect(dv.locator('.trait-scale')).toHaveCount(2);

  // 壞掉的照片：說清楚怎麼辦，不會卡住
  await dv.locator('input[type="file"]').setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await expect(dv.getByText(/這張照片打不開.+請改用「拍照」直接拍一張/)).toBeVisible();
  // 拍照描線：用程式畫一張手掌圖當照片（測試不用真人照片）
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600;
    c.height = 800;
    const g = c.getContext('2d');
    g.fillStyle = '#6f6a73';
    g.fillRect(0, 0, 600, 800);
    g.fillStyle = '#e2b59c';
    g.beginPath();
    g.ellipse(300, 520, 170, 230, 0, 0, Math.PI * 2);
    g.fill();
    for (const [x, w] of [[200, 36], [260, 40], [325, 40], [390, 38]]) g.fillRect(x - w / 2, 120, w, 260);
    return c.toDataURL('image/png').split(',')[1];
  });
  await dv.locator('input[type="file"]').setInputFiles({ name: 'palm.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const cv = dv.locator('canvas.palm-canvas');
  await expect(cv).toBeVisible();
  await expect(dv.getByText('點照片上的「食指根部的中間」')).toBeVisible();
  // 畫布要整個在畫面裡（下緣會被分頁列蓋住）；點完校正點版面會變，之後要重新量位置
  let box;
  const center = async () => {
    await cv.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    box = await cv.boundingBox();
  };
  const at = ([x, y]) => [box.x + (x / 600) * box.width, box.y + (y / 800) * box.height];
  const IDX = [390, 300];
  const PNK = [190, 330];
  const WRS = [300, 720];
  await expect(photo.getByRole('img', { name: '示範：第 1 個點在食指根部的中間' })).toBeVisible();
  await center();
  await page.mouse.click(...at(IDX));
  await expect(dv.getByText('點照片上的「小指根部的中間」')).toBeVisible();
  // 復原：第 1 個點拿掉，再點一次
  await photo.getByRole('button', { name: '復原：點第 1 個位置（食指根部）' }).click();
  await expect(dv.getByText('點照片上的「食指根部的中間」')).toBeVisible();
  await center();
  await page.mouse.click(...at(IDX));
  await center();
  await page.mouse.click(...at(PNK));
  await expect(dv.getByText('點照片上的「手腕橫紋的中間」')).toBeVisible();
  await center();
  await page.mouse.click(...at(WRS));
  // 合成的照片是右手的方向（食指在小指右邊），現在看的是左手：提醒，確認沒拍錯就繼續
  await expect(photo.getByText(/從你點的三個位置看，這張像是右手；現在選的是左手/)).toBeVisible();
  await photo.getByRole('button', { name: '沒錯，是左手' }).click();
  await expect(photo.locator('.palm-side')).toHaveCount(0);
  await expect(photo.locator('.palm-instr')).toHaveText('描生命線');
  // 掌心框座標 → 照片座標（和 App 用同一個定義：小指根部＝0、食指根部＝1、手腕＝v 1）
  const mid = [(IDX[0] + PNK[0]) / 2, (IDX[1] + PNK[1]) / 2];
  const uv = ([u, v]) => [PNK[0] + u * (IDX[0] - PNK[0]) + v * (WRS[0] - mid[0]), PNK[1] + u * (IDX[1] - PNK[1]) + v * (WRS[1] - mid[1])];
  async function trace(points) {
    const pts = points.map(uv).map(at);
    await page.mouse.move(...pts[0]);
    await page.mouse.down();
    for (const q of pts.slice(1)) await page.mouse.move(...q, { steps: 6 });
    await page.mouse.up();
  }
  await photo.locator('.palm-step', { hasText: '感情線' }).click();
  await expect(photo.getByRole('img', { name: /示範：感情線的位置/ })).toBeVisible();
  await center();
  await trace([[-0.12, 0.22], [0.2, 0.2], [0.5, 0.18], [0.78, 0.11], [0.95, 0.02]]);
  await expect(dv.getByText(/依你描的線推測：感情線「長、尾端上揚」/)).toBeVisible();
  await expect(photo.locator('.palm-step', { hasText: '感情線' })).toContainText('已描 1 筆');
  await photo.locator('.palm-step', { hasText: '生命線' }).click();
  await center();
  await trace([[1.04, 0.34], [0.86, 0.5], [0.78, 0.7], [0.82, 0.88], [0.9, 1.0]]);
  // 描的是生命線本身：覆蓋掉剛才手選的「短」，選項列也跟著更新
  await expect(picker.locator('.palm-step', { hasText: '生命線' })).toContainText('長、弧度大');
  await expect(dv.locator('.palm-diagram .palm-line.traced')).toHaveCount(2);
  // 自己把生命線改回「短」，再描事業線：生命線要保留自己選的（以前會被描線的判斷蓋回去）
  await picker.locator('.palm-step', { hasText: '生命線' }).click();
  await opts.getByRole('button', { name: '短（到掌中）', exact: true }).click();
  await photo.getByRole('button', { name: '下一條：智慧線' }).click();
  await photo.locator('.palm-step', { hasText: '事業線' }).click();
  await center();
  await trace([[0.55, 1.0], [0.56, 0.72], [0.58, 0.45], [0.6, 0.2]]);
  await expect(picker.locator('.palm-step', { hasText: '事業線' })).toContainText('從手腕直上');
  await expect(picker.locator('.palm-step', { hasText: '生命線' })).toContainText('短（到掌中）');
  await expect(photo.getByText(/生命線「長、弧度大」（你選了「短（到掌中）」，保留你的）/)).toBeVisible();
  // 復原、重做：事業線那一筆拿掉又放回來，選項跟著變；手選的生命線不受影響
  await photo.getByRole('button', { name: '復原：描事業線' }).click();
  await expect(photo.locator('.palm-note')).toHaveText('已復原：描事業線');
  await expect(photo.locator('.palm-step', { hasText: '事業線' })).toContainText('未描');
  await expect(picker.locator('.palm-step', { hasText: '事業線' })).toContainText('未選');
  await photo.getByRole('button', { name: '重做：描事業線' }).click();
  await expect(photo.locator('.palm-step', { hasText: '事業線' })).toContainText('已描 1 筆');
  await expect(picker.locator('.palm-step', { hasText: '事業線' })).toContainText('從手腕直上');
  await expect(picker.locator('.palm-step', { hasText: '生命線' })).toContainText('短（到掌中）');
  // 放大鏡：手指按著時出現、放開就收起來；太短的一筆當成「點一下重描」，這張照片那裡沒有紋路，就說看不到
  await center();
  const q0 = at(uv([0.4, 0.55]));
  await page.mouse.move(...q0);
  await page.mouse.down();
  await page.mouse.move(q0[0] + 3, q0[1] + 2, { steps: 2 });
  await expect(photo.locator('.palm-loupe')).toBeVisible();
  await page.mouse.up();
  await expect(photo.locator('.palm-loupe')).toBeHidden();
  await expect(photo.locator('.palm-note')).toHaveText(/你點的地方看不到明顯的.{3}：點在紋路正上方再試一次/);

  // 存進名單：重開 App 還在；名單裡只有選項代碼，沒有照片
  await picker.getByRole('button', { name: '存到我的資料' }).click();
  await expect(page.locator('#toast')).toContainText('照片沒有儲存');
  const saved = await page.evaluate(() => localStorage.getItem('star.v1.people'));
  expect(saved).not.toContain('data:image');
  expect(JSON.parse(saved)[0].palm).toMatchObject({ school: 'gender', left: { simian: 'half', life: 'short', heart: 'long-curve', fate: 'wrist' } });
  await page.reload();
  await tab(page, 'destiny');
  await expect(picker.locator('.palm-step', { hasText: '感情線' })).toContainText('長、尾端上揚');
  await expect(dv.locator('canvas.palm-canvas')).toHaveCount(0); // 照片重開就沒了

  // 右手（參考手）選真斷掌：感情線、智慧線的題目拿掉；比較時以男左女右的左手為準
  await dv.locator('.seg label', { hasText: '右手' }).click();
  await expect(dv.getByText('這隻手當參考：傳統「男左女右」以左手為主。').first()).toBeVisible();
  await opts.getByRole('button', { name: '真斷掌', exact: true }).click();
  await expect(picker.locator('.palm-step')).toHaveCount(5);
  await openFold(page, 'palm'); // 重載過：摺疊又收起來了
  await expect(dv.getByRole('heading', { name: '左右手比較' })).toBeVisible();
  await expect(dv.getByText(/斷掌：主要看的左手是「半斷掌：兩線有一段接在一起」，右手是「真斷掌：一條橫線貫穿手掌」。照男左女右以左手為準，右手當參考/)).toBeVisible();
  // 換成「看慣用手」：才出現慣用手的選單；選了右手就講天生（左手）和後天（右手）
  await dv.getByRole('combobox', { name: '看哪隻手的看法' }).selectOption('dominant');
  await expect(dv.getByText(/選了慣用手，就能看出哪一邊是後天的發展/)).toBeVisible();
  await dv.getByRole('combobox', { name: '慣用手' }).selectOption('right');
  await expect(dv.getByText(/斷掌：天生（左手）是「半斷掌：兩線有一段接在一起」，後天（右手）是「真斷掌：一條橫線貫穿手掌」/)).toBeVisible();

  // 隱私：照片和選項都沒有送出去
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url))).toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
});

test('掌紋描線：範例手掌練習（示範圖、對答案、不填選項）、照片左右手提醒與搬移、清除照片可以復原、加強掌紋', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  const dv = page.locator('#view-destiny');
  await dv.getByRole('combobox', { name: '選擇命理工具' }).selectOption('palm');
  const picker = palmCard(page, '看圖選線形');
  const photo = palmCard(page, '拍照描線（選用）');
  // 還沒拍照：拍照範例三張（好的、太遠、手腕沒拍到）
  await expect(photo.locator('.palm-shot')).toHaveCount(3);
  await expect(photo.getByRole('img', { name: '可以：整隻手和手腕都入鏡、手指併攏' })).toBeVisible();
  await expect(photo.getByRole('img', { name: '不行：手腕沒拍到：第 3 個點沒地方點' })).toBeVisible();

  const cv = photo.locator('canvas.palm-canvas');
  let box;
  const center = async () => {
    await cv.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    box = await cv.boundingBox();
  };
  // 範例手掌是 714×884 的畫布；三個校正點的位置由 App 自己給（和畫的時候同一套座標）
  const at = ([x, y]) => [box.x + (x / 714) * box.width, box.y + (y / 884) * box.height];
  const points = (hand) => page.evaluate(async (hd) => (await import('/js/ui/palm-chart.js')).practicePoints(hd), hand);
  async function calibrate(pts) {
    for (const k of ['index', 'pinky', 'wrist']) {
      await center();
      await page.mouse.click(...at(pts[k]));
    }
  }
  async function trace(pts, list) {
    const mid = [(pts.index[0] + pts.pinky[0]) / 2, (pts.index[1] + pts.pinky[1]) / 2];
    const uv = ([u, v]) => [pts.pinky[0] + u * (pts.index[0] - pts.pinky[0]) + v * (pts.wrist[0] - mid[0]), pts.pinky[1] + u * (pts.index[1] - pts.pinky[1]) + v * (pts.wrist[1] - mid[1])];
    await center();
    const q = list.map(uv).map(at);
    await page.mouse.move(...q[0]);
    await page.mouse.down();
    for (const r of q.slice(1)) await page.mouse.move(...r, { steps: 6 });
    await page.mouse.up();
  }
  const LIFE = [[1.04, 0.34], [0.86, 0.5], [0.78, 0.7], [0.82, 0.88], [0.9, 1.0]];

  // 練習：畫出來的範例手掌（「我」是男生，男左女右先看左手，範例也是左手）
  await photo.getByRole('button', { name: '用範例手掌練習' }).click();
  await expect(photo.getByText(/練習模式：這是畫出來的範例手掌，描的線不會填進你的選項/)).toBeVisible();
  await expect(photo.getByRole('img', { name: '示範：第 1 個點在食指根部的中間' })).toBeVisible();
  // 示範圖很小，三個點的編號以前在畫面上只有 5.4px（V2 U10）
  await frames(page); // 圖的縮放比例是 ResizeObserver 算的，要等畫面更新過
  await animationsDone(page);
  const guide = await page.evaluate(textSizes, { root: '.palm-guide' });
  expect(guide.tiny, '示範圖小於 12px 的編號').toEqual([]);
  expect(guide.count).toBe(3);
  const left = await points('left');
  await calibrate(left);
  await expect(photo.getByRole('img', { name: '示範：生命線的位置，從圓點描到箭頭' })).toBeVisible();
  await expect(photo.locator('.palm-side')).toHaveCount(0); // 範例就是左手，不會提醒
  await trace(left, LIFE);
  await expect(photo.getByText('生命線：判斷成「長、弧度大」，和範例一樣。')).toBeVisible();
  await expect(photo.getByText('還沒描：智慧線、感情線、事業線。')).toBeVisible();
  await expect(picker.locator('.palm-step', { hasText: '生命線' })).toContainText('未選'); // 練習不填選項
  await photo.getByRole('button', { name: '下一條：智慧線' }).click();
  await expect(photo.locator('.palm-step.on')).toContainText('智慧線');
  // 加強掌紋：開關有狀態
  await photo.getByRole('button', { name: '加強掌紋' }).click();
  await expect(photo.getByRole('button', { name: '加強掌紋' })).toHaveAttribute('aria-pressed', 'true');
  await photo.getByRole('button', { name: '結束練習' }).click();
  await expect(cv).toHaveCount(0);
  await expect(photo.locator('.palm-shot')).toHaveCount(3);

  // 右手的範例手掌當成照片，但現在看的是左手：提醒，一鍵移到右手
  const png = await page.evaluate(async () => (await import('/js/ui/palm-chart.js')).practicePalm('right').canvas.toDataURL('image/png').split(',')[1]);
  await photo.locator('input[type="file"]').setInputFiles({ name: 'right.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const right = await points('right');
  await calibrate(right);
  await expect(photo.getByText(/從你點的三個位置看，這張像是右手；現在選的是左手/)).toBeVisible();
  await photo.getByRole('button', { name: '移到右手' }).click();
  await expect(dv.locator('input[name="palm-hand"]:checked')).toHaveValue('right');
  await expect(photo.locator('.palm-note')).toHaveText('照片已經移到右手。');
  await trace(right, LIFE);
  await expect(picker.locator('.palm-step', { hasText: '生命線' })).toContainText('長、弧度大');
  // 清除照片按錯了：可以復原，描過的線還在
  await photo.getByRole('button', { name: '清除照片' }).click();
  await expect(cv).toHaveCount(0);
  await photo.getByRole('button', { name: '復原：清除照片' }).click();
  await expect(cv).toHaveCount(1);
  await expect(photo.locator('.palm-step', { hasText: '生命線' })).toContainText('已描 1 筆');
  // 加強掌紋換照片也維持開著（這次開在練習時）
  await expect(photo.getByRole('button', { name: '加強掌紋' })).toHaveAttribute('aria-pressed', 'true');
});

test('塔羅：今日一張固定、牌陣推薦、凱爾特十字排成十字、點牌放大、逆位三讀法、二選一的選項名稱', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await seed(page);
  await page.goto('/');
  await oracle(page, '塔羅');
  const tv = page.locator('#oracle-tarot');
  const daily = tv.locator('.daily-tarot');
  // 同一個人同一天固定同一張（日期＋人算出來，Chromium 和 WebKit 一樣）
  await expect(daily.getByRole('heading', { name: '今日一張・我' })).toBeVisible();
  await expect(daily.locator('.tarot-name b')).toHaveText('權杖三');
  await expect(daily.locator('p.say')).toHaveText([/^今天(留心)?：.+。$/, /^怎麼做：.+。$/]);
  await daily.getByRole('textbox', { name: '今日一張的心得' }).fill('今天很順');
  await daily.getByRole('button', { name: '存心得' }).click();
  await expect(page.locator('#toast')).toContainText('心得已存在這支手機');
  await page.reload();
  await oracle(page, '塔羅');
  await expect(daily.locator('.tarot-name b')).toHaveText('權杖三');
  await expect(daily.getByRole('textbox', { name: '今日一張的心得' })).toHaveValue('今天很順');
  // 換主題不會自動換牌陣，但會標推薦、可一鍵改用
  const spreadSel = tv.getByRole('combobox', { name: '牌陣' });
  await tv.locator('.seg label', { hasText: '感情' }).click();
  await expect(spreadSel).toHaveValue('three');
  await expect(tv.getByText(/問感情推薦用「關係五張」/)).toBeVisible();
  await tv.getByRole('button', { name: '改用推薦' }).click();
  await expect(spreadSel).toHaveValue('relation');
  // 凱爾特十字：中間十字（第 2 張橫壓在第 1 張上）＋右邊一柱由下往上
  await spreadSel.selectOption('celtic');
  await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
  await expect(tv.locator('.celtic .celtic-card')).toHaveCount(10);
  await expect(tv.locator('ol.tarot-list > li')).toHaveCount(10);
  await expect(tv.locator('.tarot-summary')).toContainText('最後的結果牌');
  const box = (i) => tv.locator(`.celtic .c${i}`).boundingBox();
  const [b1, b2, b7, b10] = [await box(1), await box(2), await box(7), await box(10)];
  expect(Math.abs(b1.x + b1.width / 2 - (b2.x + b2.width / 2))).toBeLessThan(2);
  expect(b2.width).toBeGreaterThan(b2.height);
  expect(b7.y).toBeGreaterThan(b10.y);
  expect(b7.x).toBeGreaterThan(b1.x + 100);
  // 逆位牌都有三種讀法
  const revCount = await tv.locator('ol.tarot-list > li.rev').count();
  await expect(tv.locator('ol.tarot-list .rev-ways')).toHaveCount(revCount);
  // 點牌放大，關掉後回到原本的牌：老師的話上面那一副、摺疊裡逐張解讀的牌都可以點
  const zoomDlg = page.locator('.tz[role="dialog"]');
  await openFold(page, 'tarot');
  for (const card of [tv.locator('.celtic .tc-btn').nth(9), tv.locator('ol.tarot-list .tc-btn').first()]) {
    await card.click();
    await expect(zoomDlg).toBeVisible();
    await expect(zoomDlg.locator('.tz-card svg')).toHaveCount(1);
    await expect(zoomDlg.locator('p.say').first()).toHaveText(/。怎麼做：.+。$/);
    await zoomDlg.getByRole('button', { name: '關閉' }).click();
    await expect(page.locator('.tz')).toHaveCount(0);
    await expect(card).toBeFocused();
  }
  // 二選一：選項名稱寫進牌位（只在畫面上）
  await spreadSel.selectOption('choice');
  await tv.getByRole('textbox', { name: '選擇 A 是什麼' }).fill('留在台北');
  await tv.getByRole('textbox', { name: '選擇 B 是什麼' }).fill('去台中');
  await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
  await expect(tv.locator('ol.tarot-list .pos').nth(1)).toHaveText('選擇 A（留在台北）');
  await expect(tv.locator('.tarot-summary')).toContainText('選擇 A 是');
});

test('塔羅抽完先講答案（V2 第 5 輪 5B）：七種牌陣的老師結論都在第一屏、每張牌點得到、頁面不會左右滑；選項名稱只寫在總評，圖卡和紀錄都不寫', async ({ page }) => {
  test.setTimeout(120_000);
  await seed(page);
  // 每次抽到固定的一副：版面（牌名幾個字、逆位幾張）才不會每次不一樣。圖卡上寫了什麼，從 canvas 畫字的地方記
  await page.addInitScript(() => {
    let s = 20261222;
    const next = () => { s = (s + 0x6D2B79F5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return (x ^ (x >>> 14)) >>> 0; };
    Crypto.prototype.getRandomValues = function fixed(a) { for (let i = 0; i < a.length; i += 1) a[i] = next(); return a; };
    window.__drawn = [];
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function record(text, ...rest) { window.__drawn.push(String(text)); return draw.call(this, text, ...rest); };
  });
  const tv = page.locator('#oracle-tarot');
  const result = tv.locator('#tarot-result');
  const [A, B] = ['留在現在的公司', '跳槽去小公司'];
  for (const [width, height] of [[390, 664], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await oracle(page, '塔羅');
    const sel = tv.getByRole('combobox', { name: '牌陣' });
    const spreads = await sel.locator('option').evaluateAll((os) => os.map((o) => o.value));
    expect(spreads).toHaveLength(7);
    for (const id of spreads) {
      await sel.selectOption(id);
      if (id === 'choice') {
        await tv.getByRole('textbox', { name: '選擇 A 是什麼' }).fill(A);
        await tv.getByRole('textbox', { name: '選擇 B 是什麼' }).fill(B);
      }
      await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
      await expect(result.locator('.master-verdict')).toBeVisible();
      await settled(page, 'oracle');
      const { top, bottom, bar } = await onScreen(result.locator('.master-verdict'));
      expect(top, `${width} 寬 ${id}：結論不能躲在頁首後面`).toBeGreaterThan(60);
      expect(top, `${width} 寬 ${id}：結論在第一屏`).toBeLessThan(bar);
      // 凱爾特十字十張牌要點得到，320×568 只放得下牌，結論露出上緣；其他六種、和 390 寬的凱爾特十字，整段都看得到
      if (width === 390 || id !== 'celtic') expect(bottom, `${width} 寬 ${id}：結論整段都在分頁列上面`).toBeLessThanOrEqual(bar);
      // 每張牌都點得到、名字都寫出來；星屑灑開也不會把頁面撐寬（320 寬五張牌時撐寬過 8px）
      const cards = await result.locator('.tc-btn').evaluateAll((els) => els.map((el) => { const q = el.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }));
      expect(cards.length).toBe({ single: 1, three: 3, pob: 3, choice: 4, five: 5, relation: 5, celtic: 10 }[id]);
      expect(cards.filter(([w, hh]) => Math.min(w, hh) < 44), `${width} 寬 ${id}：不到 44px 的牌`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width} 寬 ${id}：左右可以滑`).toBeLessThanOrEqual(0);
      if (id !== 'choice') continue;
      // 選項名稱是使用者自己打的：總評寫出來（比得出高下才寫），三行結論寫「選擇 A」，紀錄不寫
      await expect(result.locator('.sum-claim').nth(0)).toHaveText(/^選擇 A：/);
      await expect(result.locator('.sum-claim').nth(1)).toHaveText(/^選擇 B：/);
      expect(await page.evaluate(() => localStorage.getItem('star.v1.history') || '')).not.toMatch(/現在的公司|小公司/);
    }
  }
  // 圖卡：斷語、每張牌的白話、叮嚀；選項名稱不寫
  await tv.getByRole('combobox', { name: '牌陣' }).selectOption('choice');
  await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
  await expect(result.locator('.card-head .sub')).toHaveText(/^二選一牌陣/);
  await page.evaluate(() => { window.__drawn.length = 0; });
  await result.getByRole('button', { name: '存成圖卡' }).click();
  await expect.poll(() => page.evaluate(() => window.__drawn.join('')), { message: '圖卡畫出老師叮嚀' }).toContain('老師叮嚀：');
  expect(await page.evaluate(() => window.__drawn.join(''))).not.toMatch(/現在的公司|小公司/);
  await page.keyboard.press('Escape');
});

test('塔羅：自訂牌組（檔名認牌、對不到的看縮圖指定是哪張牌、逐張換圖、牌背、改回內建、匯出 zip、移除）；圖只存在手機', async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00+08:00'));
  await seed(page);
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.goto('/');
  await oracle(page, '塔羅');
  const tv = page.locator('#oracle-tarot');
  await tv.locator('summary', { hasText: '牌組：' }).click();
  // 用程式畫牌圖（不用網路上的圖）：今日一張是權杖三，匯入它就能看到換成自訂圖
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 500;
    const g = c.getContext('2d');
    g.fillStyle = '#d94f8a';
    g.fillRect(0, 0, 300, 500);
    return c.toDataURL('image/png').split(',')[1];
  });
  const buffer = Buffer.from(png, 'base64');
  await tv.locator('input[type="file"][multiple]').setInputFiles([
    { name: '權杖三.png', mimeType: 'image/png', buffer },
    { name: 'ace-of-cups.png', mimeType: 'image/png', buffer },
    { name: 'IMG_0001.png', mimeType: 'image/png', buffer },
  ]);
  // 檔名對得到的直接換；對不到的（iPhone 相簿的 IMG_1234，改不了檔名）看縮圖指定是哪張牌
  // （使用者回饋：從相簿一次選 5 張，全部「檔名對不到牌」、一張都沒匯入）
  await expect(tv.getByRole('heading', { name: '這 1 張要換成哪幾張牌？' })).toBeVisible();
  await expect(tv.locator('p[role="status"]', { hasText: /^已匯入/ })).toHaveText('已匯入 2 張');
  await expect(tv.locator('ol.assign-list img')).toHaveCount(1);
  const slot = tv.getByRole('combobox', { name: '第 1 張（IMG_0001.png）是哪一張牌' });
  await expect(slot).toHaveValue('major-0'); // 從第一張還沒換的牌開始依序對
  await tv.getByRole('button', { name: '換這 1 張' }).click();
  await expect(tv.locator('p', { hasText: /^已匯入/ })).toHaveText('已匯入 2 張；已換 1 張：愚者');
  await expect(tv.getByText('目前用自訂牌組：已換 3／78 張，缺的牌用內建牌面。')).toBeVisible();
  // 自訂圖沒有字：牌名由 App 蓋在牌面下方
  await expect(tv.locator('.daily-tarot .ta-face.custom')).toHaveCount(1);
  await expect(tv.locator('.daily-tarot .ta-face.custom .ta-name')).toHaveText('權杖三');
  // 逐張換圖（iPhone 相簿的照片改不了檔名）：選牌 → 選圖；牌背也能換，翻牌前看到的就是它
  const pick = tv.getByRole('combobox', { name: '要換圖的牌' });
  await pick.selectOption('major-0');
  await tv.locator('input[aria-label="選擇這張牌的圖"]').setInputFiles({ name: 'IMG_5678.png', mimeType: 'image/png', buffer });
  await expect(tv.getByText('已換成你的圖：愚者')).toBeVisible();
  await expect(pick.locator('option[value="major-0"]')).toHaveText('愚者（已換）');
  // 已經抽好的牌跟著換圖，打開的「看完整解讀」照樣開著（換一張圖，整塊結果會重畫）
  await tv.getByRole('button', { name: '洗牌並抽牌' }).click();
  await tv.locator('#tarot-result details.master-full > summary').click();
  await pick.selectOption('back');
  await tv.locator('input[aria-label="選擇這張牌的圖"]').setInputFiles({ name: 'IMG_9999.png', mimeType: 'image/png', buffer });
  await expect(tv.locator('#tarot-result .tc-row .ta-back.custom')).toHaveCount(3);
  await expect(tv.locator('#tarot-result details.master-full')).toHaveAttribute('open', '');
  await expect(tv.getByText('目前用自訂牌組：已換 3／78 張＋牌背，缺的牌用內建牌面。')).toBeVisible();
  await expect(tv.locator('.daily-tarot .tc-back .ta-back.custom')).toHaveCount(1);
  // 改回內建
  await pick.selectOption('major-0');
  await tv.getByRole('button', { name: '改回內建' }).click();
  await expect(tv.getByText('愚者改回內建牌面')).toBeVisible();
  await expect(pick.locator('option[value="major-0"]')).toHaveText('愚者');
  // 匯出整副（zip，檔名是中文牌名）：沒有分享面板的瀏覽器改成下載連結
  await tv.getByRole('button', { name: '匯出牌組（zip）' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#sheet a[download]').click()]);
  expect(download.suggestedFilename()).toBe('star-tarot-deck-2026-11-25.zip');
  const zipBytes = await readFile(await download.path());
  for (const name of ['權杖三.jpg', '聖杯王牌.jpg', '牌背.jpg']) expect(zipBytes.includes(Buffer.from(name))).toBe(true);
  expect(zipBytes.includes(Buffer.from('愚者.jpg'))).toBe(false);
  await page.locator('#sheet-close').click();
  // 存在 IndexedDB：重開還在
  await page.reload();
  await oracle(page, '塔羅');
  await expect(tv.locator('.daily-tarot .ta-face.custom')).toHaveCount(1);
  await tv.locator('summary', { hasText: '牌組：' }).click();
  page.once('dialog', (d) => d.accept());
  await tv.getByRole('button', { name: '移除自訂牌組' }).click();
  await expect(tv.getByText(/目前用內建牌面/)).toBeVisible();
  await expect(tv.locator('.daily-tarot .ta-face.custom')).toHaveCount(0);
  // 圖片只在手機裡處理：沒有對外請求、沒有送出資料
  expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url))).toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
});

test('掌紋自動描線：手動點好三個位置後一鍵描四條線（判成範例手掌的答案）、自己描過的線不會被動到、可以重新自動描', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('palm');
  const picker = palmCard(page, '看圖選線形');
  const photo = palmCard(page, '拍照描線（選用）');
  // 範例手掌當成自己的照片（練習模式不提供自動描線，免得直接看到答案）
  const png = await page.evaluate(async () => (await import('/js/ui/palm-chart.js')).practicePalm('left').canvas.toDataURL('image/png').split(',')[1]);
  await photo.locator('input[type="file"]').setInputFiles({ name: 'left.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const cv = photo.locator('canvas.palm-canvas');
  let box;
  const center = async () => {
    await cv.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    box = await cv.boundingBox();
  };
  const at = ([x, y]) => [box.x + (x / 714) * box.width, box.y + (y / 884) * box.height];
  const pts = await page.evaluate(async () => (await import('/js/ui/palm-chart.js')).practicePoints('left'));
  for (const k of ['index', 'pinky', 'wrist']) {
    await center();
    await page.mouse.click(...at(pts[k]));
  }
  // 先自己描生命線
  const mid = [(pts.index[0] + pts.pinky[0]) / 2, (pts.index[1] + pts.pinky[1]) / 2];
  const uv = ([u, v]) => [pts.pinky[0] + u * (pts.index[0] - pts.pinky[0]) + v * (pts.wrist[0] - mid[0]), pts.pinky[1] + u * (pts.index[1] - pts.pinky[1]) + v * (pts.wrist[1] - mid[1])];
  await center();
  const q = [[1.04, 0.34], [0.86, 0.5], [0.78, 0.7], [0.82, 0.88], [0.9, 1.0]].map(uv).map(at);
  await page.mouse.move(...q[0]);
  await page.mouse.down();
  for (const r of q.slice(1)) await page.mouse.move(...r, { steps: 6 });
  await page.mouse.up();
  await expect(picker.locator('.palm-step').filter({ has: page.locator('b', { hasText: /^生命線$/ }) })).toContainText('長、弧度大');
  // 一鍵描其他三條：自己描的生命線不動
  await photo.getByRole('button', { name: '自動描四條線' }).click();
  await expect(photo.locator('.palm-note')).toContainText('自動描好：智慧線、感情線、事業線（虛線）');
  await expect(photo.locator('.palm-note')).not.toContainText('生命線');
  for (const [line, label] of [['生命線', '長、弧度大'], ['智慧線', '往下彎'], ['感情線', '長、尾端上揚'], ['事業線', '從手腕直上']]) {
    await expect(picker.locator('.palm-step').filter({ has: page.locator('b', { hasText: new RegExp(`^${line}$`) }) })).toContainText(label); // 「智慧線起點：和生命線相連」也含「生命線」，要比對項目名稱
  }
  await expect(photo.getByText('上一步：自動描線')).toBeVisible();
  // 線名和畫線同一個顏色：描線按鈕、提示訊息裡的線名
  const css = (loc) => loc.evaluate((el) => getComputedStyle(el).color);
  const tokens = await page.evaluate(() => ['life', 'head', 'heart', 'fate'].map((k) => getComputedStyle(document.documentElement).getPropertyValue(`--pl-${k}`).trim()));
  expect(tokens).toEqual(['#5fe0b5', '#7cc4ff', '#ff8fa3', '#f6c453']);
  expect(await css(photo.locator('.palm-steps b.pl-life'))).toBe('rgb(95, 224, 181)');
  expect(await css(photo.locator('.palm-steps b.pl-heart'))).toBe('rgb(255, 143, 163)');
  expect(await css(photo.locator('.palm-note .pl-head').first())).toBe('rgb(124, 196, 255)');
  expect(await css(picker.locator('.palm-steps b.pl-fate'))).toBe('rgb(246, 196, 83)');
  // 點一下重描：選感情線、在感情線上點一下 → 沿著它重描，判定不變；點在沒有紋路的地方 → 說看不到
  await photo.locator('.palm-steps .palm-step').filter({ has: page.locator('b', { hasText: /^感情線$/ }) }).click();
  await center();
  await page.mouse.click(...at(uv([0.5, 0.18])));
  await expect(photo.locator('.palm-note')).toHaveText('已沿著你點的位置重描感情線（虛線）。還是不對就換個位置再點，或直接用手指描。');
  await expect(picker.locator('.palm-step').filter({ has: page.locator('b', { hasText: /^感情線$/ }) })).toContainText('長、尾端上揚');
  await expect(photo.getByText('上一步：點一下重描感情線')).toBeVisible();
  await photo.locator('.palm-steps .palm-step').filter({ has: page.locator('b', { hasText: /^事業線$/ }) }).click();
  await center();
  await page.mouse.click(...at(uv([0.3, 0.75])));
  await expect(photo.locator('.palm-note')).toHaveText('你點的地方看不到明顯的事業線：點在紋路正上方再試一次，或直接用手指描。');
  await expect(picker.locator('.palm-step').filter({ has: page.locator('b', { hasText: /^事業線$/ }) })).toContainText('從手腕直上');
  // 再按一次：只重描自動描的那三條
  await photo.getByRole('button', { name: '重新自動描線' }).click();
  await expect(photo.locator('.palm-note')).toContainText('自動描好：智慧線、感情線、事業線');
  // 練習模式沒有自動描線
  await photo.getByRole('button', { name: '清除照片' }).click();
  await photo.getByRole('button', { name: '用範例手掌練習' }).click();
  for (const k of ['index', 'pinky', 'wrist']) {
    await center();
    await page.mouse.click(...at(pts[k]));
  }
  await expect(photo.locator('.palm-instr')).toContainText('描生命線');
  await expect(photo.getByRole('button', { name: /自動描/ })).toHaveCount(0);
});

test('掌紋自動描線：真斷掌的手描成斷掌線（紫色虛線、不另外描感情線和智慧線）；清掉斷掌線再自動描，就改描感情線', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await tab(page, 'destiny');
  await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('palm');
  const picker = palmCard(page, '看圖選線形');
  const photo = palmCard(page, '拍照描線（選用）');
  // 合成的真斷掌手掌（和單元測試同一個產生器；真實照片是生物特徵，不放 repo）
  // 在測試程式裡先算好再交給頁面畫：以前是頁面自己從網站載入 tests/ 底下的產生器，可是上線的那一份沒有測試檔
  const calib = RIGHT;
  const palm = synthPalm({ lines: { life: 'long-wide', simian: 'full', fate: 'wrist' }, seed: 61, real: true, bg: 'bright' });
  const png = await page.evaluate(({ w, h, b64 }) => {
    const gray = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const img = cv.getContext('2d').createImageData(w, h);
    for (let i = 0; i < gray.length; i += 1) img.data.set([gray[i], gray[i], gray[i], 255], i * 4);
    cv.getContext('2d').putImageData(img, 0, 0);
    return cv.toDataURL('image/png').split(',')[1];
  }, { w: palm.w, h: palm.h, b64: Buffer.from(palm.gray).toString('base64') });
  await photo.locator('input[type="file"]').setInputFiles({ name: 'right.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const cv = photo.locator('canvas.palm-canvas');
  for (const k of ['index', 'pinky', 'wrist']) {
    await cv.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = await cv.boundingBox();
    await page.mouse.click(box.x + (calib[k][0] / 720) * box.width, box.y + (calib[k][1] / 960) * box.height);
  }
  await photo.getByRole('button', { name: '自動描四條線' }).click();
  const note = photo.locator('.palm-note');
  await expect(note).toContainText('斷掌線');
  await expect(note).toContainText('描成斷掌線');
  await expect(note).not.toContainText('沒找到');
  const step = (name) => photo.locator('.palm-steps .palm-step').filter({ has: page.locator('b', { hasText: new RegExp(`^${name}$`) }) });
  await expect(step('斷掌線')).toContainText('已描 1 筆');
  await expect(step('感情線')).toContainText('未描');
  await expect(step('智慧線')).toContainText('未描');
  await expect(picker.locator('.palm-step').filter({ has: page.locator('b', { hasText: /^斷掌$/ }) })).toContainText('真斷掌');
  // 生命線、斷掌線、事業線都描了就算描完：不會再叫你描感情線、智慧線（斷掌線取代它們）
  await step('生命線').click();
  await expect(photo.getByRole('button', { name: '主要的線都描好了，看解讀' })).toBeVisible();
  await expect(photo.getByRole('button', { name: /^下一條：/ })).toHaveCount(0);
  // 不是斷掌：清掉斷掌線、重新自動描 → 改描感情線，不再放回斷掌線
  await step('斷掌線').click();
  await photo.getByRole('button', { name: '清除斷掌線' }).click();
  await photo.getByRole('button', { name: '重新自動描線' }).click();
  await expect(note).toContainText('感情線');
  await expect(note).not.toContainText('描成斷掌線');
  await expect(step('斷掌線')).toContainText('有才描');
  await expect(step('感情線')).toContainText('已描');
  // 復原兩步：回到有自動斷掌線的狀態
  await photo.getByRole('button', { name: '復原' }).click();
  await photo.getByRole('button', { name: '復原' }).click();
  await expect(step('斷掌線')).toContainText('已描 1 筆');
});

test.describe('掌紋自動定位（手部辨識模型）', () => {
  // page.route 攔不到 service worker 代抓的請求：這組關掉 service worker，直接看頁面發出的請求
  test.use({ serviceWorkers: 'block' });

  /** 打開掌紋工具，把 App 畫的範例手掌當成「自己的照片」上傳（不是練習模式，才有自動找的按鈕） */
  async function openWithPhoto(page, hand) {
    await seed(page);
    await page.goto('/');
    await tab(page, 'destiny');
    await page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption('palm');
    const photo = palmCard(page, '拍照描線（選用）');
    const png = await page.evaluate(async (hd) => (await import('/js/ui/palm-chart.js')).practicePalm(hd).canvas.toDataURL('image/png').split(',')[1], hand);
    await photo.locator('input[type="file"]').setInputFiles({ name: `${hand}.png`, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect(photo.locator('canvas.palm-canvas')).toHaveCount(1);
    return photo;
  }

  test('真的模型：按了才下載、在手機上跑、沒有任何外部請求（使用量回報已關）；畫的手掌認不出來就請他手動點', async ({ page, baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'Linux 版 WebKit 沒有 WebGL，跑不了 MediaPipe；iPhone 要實機驗證');
    test.setTimeout(120_000);
    const requests = [];
    page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
    const photo = await openWithPhoto(page, 'left');
    expect(requests.filter((r) => r.url.includes('/vendor/mediapipe/'))).toEqual([]); // 還沒按：一個位元組都不抓
    await expect(photo.getByText(/第一次要下載約 22MB/)).toBeVisible();
    await photo.getByRole('button', { name: '自動找位置並描線' }).click();
    await expect(photo.locator('.palm-note')).toContainText('照片裡沒找到手', { timeout: 90_000 });
    await expect(photo.getByRole('button', { name: '自動找位置並描線' })).toBeEnabled();
    await expect(photo.locator('.palm-instr')).toContainText('1／3'); // 還在等手動點
    const mp = requests.filter((r) => r.url.includes('/vendor/mediapipe/')).map((r) => r.url.split('/').pop());
    expect(mp).toEqual(expect.arrayContaining(['vision_wasm_internal.wasm', 'hand_landmarker.task', 'vision_bundle.mjs', 'vision_wasm_internal.js']));
    expect(requests.filter((r) => !r.url.startsWith(baseURL) && !/^(blob|data):/.test(r.url))).toEqual([]);
    expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  test('找到手：三個位置自動放好（和手動點的一樣，描線判斷也一樣）、可以復原；下載失敗有說明、可以再試', async ({ page }) => {
    test.setTimeout(120_000);
    // 假的辨識模組：直接回傳手部關鍵點。指根的兩個關節放在同一點，換算出來就剛好是範例手掌的校正點
    await page.route('**/vendor/mediapipe/vision_bundle.mjs', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: `export class HandLandmarker {
        static async createFromOptions() { return new HandLandmarker(); }
        detect(c) { const f = globalThis.__fakeHand; return f ? { landmarks: [f(c.width, c.height)], handedness: [[{ score: 0.97, categoryName: 'Left' }]] } : { landmarks: [], handedness: [] }; }
        close() {}
      }`,
    }));
    const photo = await openWithPhoto(page, 'left');
    await page.evaluate(async () => {
      const p = (await import('/js/ui/palm-chart.js')).practicePoints('left');
      globalThis.__fakeHand = (w, hh) => {
        const n = ([x, y]) => ({ x: x / w, y: y / hh, z: 0 });
        const lm = Array.from({ length: 21 }, () => n([w / 2, hh / 2]));
        lm[0] = n(p.wrist);
        lm[5] = n(p.index);
        lm[6] = n(p.index);
        lm[17] = n(p.pinky);
        lm[18] = n(p.pinky);
        return lm;
      };
    });
    // 第一次：模型檔下載失敗（網路斷掉）→ 說明，按鈕可以再按
    await page.route('**/vendor/mediapipe/hand_landmarker.task', (route) => route.abort());
    await photo.getByRole('button', { name: '自動找位置並描線' }).click();
    await expect(photo.locator('.palm-note')).toContainText('辨識模型載入失敗');
    await page.unroute('**/vendor/mediapipe/hand_landmarker.task');
    // 故意讓下載失敗：瀏覽器主控台會記一筆「Failed to load resource」，不算執行期錯誤
    errors = errors.filter((e) => !/Failed to load resource.*hand_landmarker\.task/.test(e));
    // 第二次：找到了，接著自動描四條線（範例手掌的答案：長弧生命線、往下彎的智慧線、尾端上揚的感情線、從手腕直上的事業線）
    await photo.getByRole('button', { name: '自動找位置並描線' }).click();
    await expect(photo.locator('.palm-note')).toContainText('已自動放好三個位置');
    await expect(photo.locator('.palm-note')).toContainText('自動描好：生命線、智慧線、感情線、事業線');
    await expect(photo.locator('.palm-instr')).toContainText('描生命線');
    await expect(photo.getByText('上一步：自動描線')).toBeVisible();
    await expect(photo.locator('.palm-side')).toHaveCount(0); // 選左手、照片也是左手
    const picker = palmCard(page, '看圖選線形');
    for (const [line, label] of [['生命線', '長、弧度大'], ['智慧線', '往下彎'], ['感情線', '長、尾端上揚'], ['事業線', '從手腕直上']]) {
      await expect(picker.locator('.palm-step').filter({ has: page.locator('b', { hasText: new RegExp(`^${line}$`) }) })).toContainText(label); // 「智慧線起點：和生命線相連」也含「生命線」，要比對項目名稱
    }
    // 描生命線：判斷結果和手動點三個位置時一樣（長、弧度大），而且填進選項
    const cv = photo.locator('canvas.palm-canvas');
    await cv.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = await cv.boundingBox();
    const pts = await page.evaluate(async () => (await import('/js/ui/palm-chart.js')).practicePoints('left'));
    const at = ([x, y]) => [box.x + (x / 714) * box.width, box.y + (y / 884) * box.height];
    const mid = [(pts.index[0] + pts.pinky[0]) / 2, (pts.index[1] + pts.pinky[1]) / 2];
    const uv = ([u, v]) => [pts.pinky[0] + u * (pts.index[0] - pts.pinky[0]) + v * (pts.wrist[0] - mid[0]), pts.pinky[1] + u * (pts.index[1] - pts.pinky[1]) + v * (pts.wrist[1] - mid[1])];
    const q = [[1.04, 0.34], [0.86, 0.5], [0.78, 0.7], [0.82, 0.88], [0.9, 1.0]].map(uv).map(at);
    await page.mouse.move(...q[0]);
    await page.mouse.down();
    for (const r of q.slice(1)) await page.mouse.move(...r, { steps: 6 });
    await page.mouse.up();
    // 自己描的取代自動描的那條（不會變成兩筆、被判成斷開）
    await expect(photo.locator('.palm-note')).toHaveText('已改用你描的生命線（自動描的那條拿掉了）。');
    await expect(picker.locator('.palm-step').filter({ has: page.locator('b', { hasText: /^生命線$/ }) })).toContainText('長、弧度大');
    // 復原三次：自己描的 → 自動描線 → 自動找位置，回到等著點第 1 個位置
    await photo.getByRole('button', { name: '復原：描生命線' }).click();
    await photo.getByRole('button', { name: '復原：自動描線' }).click();
    await photo.getByRole('button', { name: '復原：自動找三個位置' }).click();
    await expect(photo.locator('.palm-instr')).toContainText('1／3');
  });
});

test('往哪邊走、朝哪邊坐，碰到今年的煞都有提醒（V2 第 6 輪 X5）：八字補運、家人房間、奇門和開運佈置講同一件事——以前八字寫「書桌、床頭朝南方」、家人寫「書桌面向生氣（南）」，同一年開運佈置寫座位不要面向南', async ({ page }) => {
  // 2026 年南是五黃、太歲，北是歲破，西北是二黑。王小明喜火，有利方位在南；阿震（虛構，1979/6/15 男）是震卦，生氣方也在南
  const ZHEN = { ...ME, id: 'p-00000000000000dd', name: '阿震', fullName: '', self: false, relation: 'sibling', raw: { ...ME.raw, year: 68, month: 6, day: 15, time: '10:00' } };
  await seed(page, [ME, ZHEN]);
  await page.goto('/');
  await tab(page, 'destiny');
  await settled(page, 'destiny');
  const dv = page.locator('#view-destiny');
  const tool = dv.getByRole('combobox', { name: '選擇命理工具' });
  // 八字老師卡「補運」：方位照寫，後面接這一年的提醒
  await tool.selectOption('bazi');
  const full = dv.locator('section.card.master details.master-full').first();
  await full.locator('> summary').click();
  await expect(full.getByText('方位：書桌、床頭朝南方；出差、找工作優先往南方。今年南方有煞：先不要特地往那邊，座位也不要面向南方；擺設照命盤的「開運佈置」。')).toBeVisible();
  // 家人關係「房間怎麼分」：生氣在南的人，書桌改面向天醫；臥室的方位有煞也講
  await tool.selectOption('family');
  await openFold(page, 'family');
  const rooms = dv.locator('section.card').filter({ has: page.getByRole('heading', { name: '房間怎麼分（八宅）' }) }).locator('ul.reasons > li');
  await expect(rooms.filter({ hasText: '阿震' })).toContainText('書桌改面向天醫（北）：生氣（南）今年是太歲，座位不要面向那邊。今年北有歲破：已經住在那邊的照舊，先不要搬過去、不要裝修。');
  // 開運佈置看阿震：座位是同一個答案
  await page.getByRole('combobox', { name: '目前查看的人' }).selectOption(ZHEN.id);
  await tool.selectOption('fengshui');
  await expect(dv.getByText('阿震的生氣方「南」今年是太歲所在，座位不要面向南，改面向天醫「北」或延年「東南」。')).toHaveCount(1);
  // 奇門：這一天 13 個時辰，好方向碰到南、北、西北的都有提醒，沒碰到的不寫（一張盤只管一個時辰，所以放在推算過程）
  await tool.selectOption('qimen');
  await openFold(page, 'qimen');
  const good = dv.locator('#qimen-chart .qm-good');
  const hours = dv.locator('#qimen-when .hour');
  await expect(hours).toHaveCount(13);
  const seen = { sha: 0, clean: 0 };
  for (let i = 0; i < 13; i += 1) {
    await hours.nth(i).click();
    await expect(hours.nth(i)).toHaveAttribute('aria-pressed', 'true');
    const text = await good.textContent();
    if (!text.startsWith('這個時辰比較順的方向：')) continue;
    const dirs = text.split('。')[0].split('：')[1].split('、').map((t) => t.split('（')[0]);
    const hit = dirs.filter((d) => ['南', '北', '西北'].includes(d));
    expect(text, `第 ${i + 1} 個時辰`).toContain(hit.length ? `。${hit.join('、')}今年有煞，長期擺東西照命盤的「開運佈置」。` : dirs.at(-1));
    if (!hit.length) expect(text).not.toContain('有煞');
    seen[hit.length ? 'sha' : 'clean'] += 1;
  }
  expect(seen.sha, JSON.stringify(seen)).toBeGreaterThan(3);
});
