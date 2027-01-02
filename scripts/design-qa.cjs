// design-qa 版面稽核：用真的瀏覽器在 320／390／1440 寬打開各分頁與面板，量對比、觸控大小、鍵盤焦點、水平捲動，
// 再交給 .claude/skills/design-qa/scripts/rendered_audit.py 判定。任何一張快照不是 CLEAN 就失敗（CI 會紅燈）。
//
// 用法：npm run qa:design                （全部：一般、長內容、1440）
//       node scripts/design-qa.cjs long     （只跑其中一組：standard／long／wide）
//       node scripts/design-qa.cjs selftest （只跑 design-qa 自己的檢查，不開 App；完整跑時也會先跑）
// 快照存在 test-results/design-qa/（不進 git）。
//
// 長內容的資料是故意做到上限：名單 50 人、名字 20 字（含沒有空格的英文）、紀錄 300 筆（標題 60 字、摘要 400 字）、
// AI 短評 200 字含長網址（Worker 的上限）、宜忌最多的一天（2027-12-31）。AI 回應只在這裡模擬，不連外。
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const { readFileSync, writeFileSync, mkdirSync } = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'test-results', 'design-qa');
const PORT = 4174; // 和 E2E 的 4173 分開，連接埠不會撞
// 但不要和 E2E 同一時間開跑：Playwright 開跑時會清空 test-results，下面剛複製過去的量測程式就被刪掉，
// 第一張快照載不到它而失敗（2026-12-18 本機踩到；E2E 已經在跑之後再開就沒事，CI 是跑完 E2E 才跑這裡）
const BASE = `http://127.0.0.1:${PORT}/`;
const SKILL = path.join(ROOT, '.claude', 'skills', 'design-qa');
// 量測程式（design-qa 技能附的）複製到輸出資料夾，頁面再用一般的 <script src> 從同網站載入：
// App 的內容安全政策不准行內 <script>；也不靠除錯通道把字串當程式塞進頁面。從同網站載入的檔案 CSP 本來就准，
// 量的就是使用者手上那個有 CSP 的頁面。（.claude 是隱藏資料夾，本機伺服器刻意不提供，所以複製一份出來）
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'collect_snapshot.js'), readFileSync(path.join(SKILL, 'assets', 'collect_snapshot.js')));
const COLLECTOR_URL = `${BASE}test-results/design-qa/collect_snapshot.js`;
const PROPS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderColor', 'backgroundColor', 'textDecorationLine', 'color'];
const WAIVERS = path.join(ROOT, 'docs', 'qa', 'design-qa-waivers.csv');
// 刻意不讓 Tab 走到的（隱藏的檔案選擇器，由旁邊的按鈕開啟；豁免清單有寫原因）：Tab 沒走到是正常的，不印捲動紀錄
const TAB_WAIVED = new Set(readFileSync(WAIVERS, 'utf8').split('\n').map((l) => l.split(',')).filter((c) => c[1] === 'FOCUS_UNVERIFIED').map((c) => c[0]));

const hex = (n) => n.toString(16).padStart(16, '0');
const rawOf = (i) => ({ calendar: 'solar', era: 'ad', year: 1960 + (i % 40), month: (i % 12) + 1, day: (i % 27) + 1, leap: false, knowTime: i % 3 !== 0, time: `${String(i % 24).padStart(2, '0')}:15`, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
const ME = { id: `p-${hex(1)}`, name: '我', fullName: '王小明', bloodType: 'O', gender: '男', self: true, createdAt: '2026-11-24T00:00:00.000Z', raw: { ...rawOf(0), era: 'roc', year: 79, month: 8, day: 15, knowTime: true, time: '06:20' } };
const ZH = '王陳林黃張李吳劉蔡楊許鄭謝洪郭邱曾廖賴徐';
const LONG_PEOPLE = [ME, ...Array.from({ length: 49 }, (_, k) => {
  const i = k + 1;
  const name = i % 2 ? Array.from({ length: 20 }, (_, j) => ZH[(i + j) % ZH.length]).join('') : 'Wolfeschlegelsteinha';
  // 本名取最長的 6 個字（複姓＋四字名），檢查姓名分析的版面
  // 長內容組正在看的人（第 3 個）兩隻手的掌紋都選滿：解讀最長、還有左右手比較
  const palm = i === 2 ? { palm: { dominant: 'right', right: { simian: 'half', life: 'double', head: 'fork', start: 'apart', heart: 'long-curve', fate: 'broken', shape: 'long-long', thick: 'thin' }, left: { simian: 'full', life: 'short', fate: 'none', shape: 'square-short', thick: 'thick' } } } : {};
  return { id: `p-${hex(i + 1)}`, name, fullName: '司馬諸葛美玲', bloodType: ['A', 'B', 'O', 'AB'][i % 4], birthOrder: i % 5, gender: i % 2 ? '女' : '男', self: false, createdAt: '2026-11-24T00:00:00.000Z', raw: rawOf(i), ...palm };
})];
// 解惑放第一個、種類湊成偶數：它的紀錄都分到偶數筆，標題、摘要是沒有空格的長英文，量「起卦紀錄」清單會不會撐出水平捲動
const TYPES = ['jiehuo', 'fortune', 'match', 'tarot', 'bazi', 'liunian', 'ziwei', 'maya', 'numerology', 'chenggu', 'humandesign', 'name'];
const LONG_HISTORY = Array.from({ length: 300 }, (_, i) => ({
  id: `h-${hex(i + 1)}`, type: TYPES[i % TYPES.length], at: new Date(Date.UTC(2026, 10, 24, 12) - i * 3600000).toISOString(), personId: LONG_PEOPLE[i % 50].id,
  title: (i % 2 ? '長標題測試'.repeat(12) : 'LongTitleWithoutSpaces'.repeat(3)).slice(0, 60),
  summary: (i % 2 ? '這是一段很長的摘要，用來檢查換行與版面。'.repeat(20) : 'SummaryWithoutAnySpacesToTestOverflowWrap'.repeat(10)).slice(0, 400), detail: null,
}));
const SIGN_IDS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const AI_TEXT = ('今天適合整理思緒、規劃下一步。' + 'https://example.com/averyveryverylongunbrokenstringwithoutspaces').repeat(3).slice(0, 200);

/**
 * 焦點被蓋住（FOCUS_OBSCURED）時在頁面裡多量一次：三個量測點各打到誰、外層捲動容器和整頁捲到哪，
 * 再等兩格畫面加 1 秒重量，分得出「一時的時間差」和「一直被蓋住」。只多記資料、不改判定（照樣 BLOCKER）。
 * 會走到這裡的都是兩格畫面後還被蓋住的；剛按 Tab 那一瞬間、下一格畫面就看得到的，見 settleObscured。
 * 為什麼要有：CI 的快照附件從開發環境下載不到，偶發的紅燈只能靠記錄檔查。2026-12-04 掌紋描線 320 寬
 * 「跳到」第 4 顆被判蓋住一次，本機一般速度、降速 8 倍、四組同時搶 CPU 跑了約 150 次都沒重現，
 * 記錄檔只有一行選擇器，查不出是誰蓋住、捲動停在哪。
 * 量測程式寫死在 page.evaluate 的函式裡、裝成 window.designQaObscuredDiag：不把函式轉成字串、也不從外面傳值進頁面，
 * 沒有程式注入的路（Semgrep 的 playwright-evaluate-* 規則也就不會多出警告）。
 */
function installObscuredDiag(page) {
  return page.evaluate(() => {
    window.designQaObscuredDiag = async () => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const label = (n) => {
        if (!n) return '（沒有元素）';
        let s = n.tagName.toLowerCase();
        if (n.id) s += `#${n.id}`;
        if (typeof n.className === 'string' && n.className.trim()) s += `.${n.className.trim().split(/\s+/).join('.')}`;
        return s;
      };
      const look = () => {
        const r = el.getBoundingClientRect();
        // 和 design-qa 的焦點量測同樣三個點：中心、左上、右下（各往內 2px）
        const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 2, r.top + 2], [r.right - 2, r.bottom - 2]];
        let seen = false;
        const hits = pts.map(([x, y]) => {
          const at = `${Math.round(x)},${Math.round(y)}`;
          if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return `${at} 在畫面外`;
          const t = document.elementFromPoint(x, y);
          if (t && (t === el || el.contains(t))) seen = true;
          return `${at}→${label(t)}`;
        });
        const scrollers = [];
        for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
          const s = getComputedStyle(n);
          if (/auto|scroll/.test(s.overflowX + s.overflowY) && (n.scrollWidth > n.clientWidth || n.scrollHeight > n.clientHeight)) {
            scrollers.push(`${label(n)} 捲到 ${Math.round(n.scrollLeft)},${Math.round(n.scrollTop)}（最多 ${n.scrollWidth - n.clientWidth},${n.scrollHeight - n.clientHeight}）`);
          }
        }
        return { rect: [r.left, r.top, r.width, r.height].map(Math.round), hits, seen, scrollers, pageY: Math.round(window.scrollY) };
      };
      const now = look();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise((r) => setTimeout(r, 1000));
      return { now, later: look() };
    };
  });
}

/**
 * 捲動紀錄：捲回頂端之後，快照前頁面有沒有又被捲走、被誰捲走。只在出事時印出來。
 * 為什麼要有：2026-12-17 CI 的 long-ziwei-year-390 快照時「回到頂端」按鈕亮著（往上滑才會出現，在頂端一定收著），
 * Tab 往下走時它又收起來，被記成「Tab 沒走到」。本機照同樣的步驟跑 50 次（含降速 4、8 倍、三組同時跑）都重現不出來，
 * 記錄檔只有一行選擇器，看不出快照時頁面停在哪、是誰捲的。
 * 記下每次捲動事件停在哪，和頁面上的程式呼叫 scrollTo／scrollBy／scrollIntoView／focus（沒帶 preventScroll）的位置；
 * 函式照樣執行，只多記一行。和 installObscuredDiag 一樣整段寫死在 page.evaluate 裡、不從外面傳值。
 */
function installScrollLog(page) {
  return page.evaluate(() => {
    const old = window.designQaScroll;
    if (old) {
      old.log.push('（開始量下一張）');
      // 每次都再掛一次（同一個函式重複掛不會變兩個）：自我測試換畫面用的 setContent 會清掉 window 上的監聽
      window.addEventListener('scroll', old.onScroll, { passive: true });
      return;
    }
    const rec = { log: [], t0: performance.now() };
    window.designQaScroll = rec;
    const note = (what) => {
      rec.log.push(`${Math.round(performance.now() - rec.t0)}ms ${what}`);
      if (rec.log.length > 30) rec.log.shift();
    };
    // 呼叫的位置：堆疊第 0 行是 Error、1 是 where、2 是下面包起來的函式，3、4 才是頁面上呼叫它的程式
    const where = () => (new Error().stack || '').split('\n').slice(3, 5)
      .map((x) => x.trim().replace(/^at /, '').split(`${location.origin}/`).join('')).join(' ← ');
    const args = (a) => a.map((x) => JSON.stringify(x)).join(', ');
    const tag = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`;
    rec.onScroll = () => note(`捲動事件，停在 ${Math.round(window.scrollY)}`);
    window.addEventListener('scroll', rec.onScroll, { passive: true });
    const scrollTo = window.scrollTo;
    window.scrollTo = function (...a) { note(`scrollTo(${args(a)}) ${where()}`); return scrollTo.apply(this, a); };
    const scrollBy = window.scrollBy;
    window.scrollBy = function (...a) { note(`scrollBy(${args(a)}) ${where()}`); return scrollBy.apply(this, a); };
    const intoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...a) { note(`${tag(this)}.scrollIntoView(${args(a)}) ${where()}`); return intoView.apply(this, a); };
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (...a) {
      if (!(a[0] && a[0].preventScroll)) note(`${tag(this)}.focus() ${where()}`);
      return focus.apply(this, a);
    };
  });
}

/** 等兩格畫面：捲動事件和跟著捲動變的東西（回到頂端按鈕在 requestAnimationFrame 裡更新）都處理完 */
function frames2(page) {
  return page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/**
 * 剛按 Tab 就量到被蓋住時，等兩格畫面再量一次：焦點還在同一個、而且看得到了，回傳 true（不算被蓋住）。
 * 為什麼：按一次 Tab 加量一次只要約 3ms，畫面約 16ms 才更新一格（本機記錄：一格畫面之間走了 3～5 步），
 * 量到的常是「焦點移過去了、畫面還沒更新」的那一瞬間。頁面跟著捲動要改的東西（回到頂端按鈕在捲動後的
 * requestAnimationFrame 裡收起）在畫出下一格之前就做完，那一瞬間不會出現在螢幕上。
 * 2026-12-18 CI long-career-quiz-320：「跳到」第 5 顆被回到頂端按鈕蓋住，頁面停在 1387（兩屏內，按鈕的規則是一定收著），
 * 1 秒後重量就看得到。兩格畫面後還蓋著就是使用者真的會看到的（像 0.3 秒的提示框），照樣算被蓋住（BLOCKER）。
 */
async function settleObscured(page, probe) {
  if (!probe.obscured) return false;
  await frames2(page);
  const again = await page.evaluate(() => window.designQaFocusProbe());
  return !!(again && again.id === probe.id && !again.obscured);
}

/** 最近 6 筆捲動紀錄（印在記錄檔，CI 再發生時看得到焦點移過去之前頁面怎麼捲的；不從外面傳值進頁面，理由同上） */
function recentScroll(page) {
  return page.evaluate(() => (window.designQaScroll ? window.designQaScroll.log.slice(-6) : []));
}

/**
 * 快照要在頂端才拍：檢查和快照放在同一次執行裡，中間插不進別的程式。
 * 被捲走就印出捲動紀錄、捲回頂端等停穩再拍；App 自己的捲動停了就拍得到（例如找功能的 scrollToSection 最多追 3 秒，
 * 它只在使用者滑、點、按鍵時停，程式捲回頂端它會再捲回去）。過了 settleMs 還在捲，就是 App 一直在跟人搶捲動，
 * 直接報錯，不拿一張停在別處的畫面充數。
 */
async function snapAtTop(page, label, settleMs) {
  const t0 = Date.now();
  const moved = [];
  for (;;) {
    const r = await page.evaluate(() => {
      const rec = window.designQaScroll;
      const log = rec.log.slice();
      if (window.scrollY === 0) return { s: window.designQaSnapshot({ focus: false, maxText: 20000 }), log };
      return { y: Math.round(window.scrollY), log };
    });
    if (r.s) {
      if (moved.length) console.log(`  ${label}：捲回頂端 ${moved.length} 次後停穩（${Date.now() - t0}ms），從頂端量`);
      return Object.assign(r.s, { scroll_log: r.log, scroll_moved: moved });
    }
    moved.push(r.y);
    const log = r.log.join('\n    ');
    if (Date.now() - t0 > settleMs) {
      throw new Error(`design-qa：${label} 捲回頂端後頁面一直被捲走（${settleMs}ms 內 ${moved.length} 次，最後停在 ${r.y}），量不到同一個畫面。捲動紀錄：\n    ${log}`);
    }
    if (moved.length === 1) console.log(`  快照前頁面被捲走：${label}（停在 ${r.y}），捲回頂端、等停穩再量。捲動紀錄：\n    ${log}`);
    await page.waitForTimeout(100);
    await page.evaluate(() => window.scrollTo(0, 0));
    await frames2(page);
  }
}

/**
 * 打開才做卡的摺疊（js/ui/fold.js 的 lazyFold，運勢的推算過程和挑日子）：打開後卡要等程式下載完才做出來，
 * 不等就量，裡面 7 張卡一張都量不到、還照樣 CLEAN。做不出來（data-lazy="failed"）直接紅燈，不默默跳過
 */
async function lazyDone(page, label) {
  const pending = () => [...document.querySelectorAll('details[data-lazy]')]
    .filter((d) => d.open && !d.closest('[hidden]') && d.dataset.lazy !== 'done' && d.dataset.lazy !== 'failed').length === 0;
  await page.waitForFunction(pending, null, { timeout: 20000 });
  const failed = await page.evaluate(() => [...document.querySelectorAll('details[data-lazy="failed"]')].filter((d) => !d.closest('[hidden]')).map((d) => d.id));
  if (failed.length) throw new Error(`design-qa：${label} 的 ${failed.join('、')} 打開後卡沒做出來（data-lazy=failed），量不到裡面的卡`);
}

/**
 * 內容還在補（aria-busy="true"，App 做完或出錯都會拿掉）：等做完才量。
 * 2026-12-18 wide-people-1440 偶發 FOCUS_OBSCURED：「我需要的人」名單比對第二輪（50 人約 1 秒）還在跑就開始按 Tab，
 * 跑完補上的內容把剛拿到焦點的按鈕推到分頁列後面——量到的是補到一半的畫面，使用者等一下看到的又不一樣。
 * 一直沒做完直接紅燈、說出是哪一塊，不拍一張做一半的畫面充數
 */
async function busyDone(page, label, ms) {
  const idle = () => ![...document.querySelectorAll('[aria-busy="true"]')].some((el) => !el.closest('[hidden]'));
  try {
    await page.waitForFunction(idle, null, { timeout: ms });
  } catch {
    const ids = await page.evaluate(() => [...document.querySelectorAll('[aria-busy="true"]')].filter((el) => !el.closest('[hidden]'))
      .map((el) => el.id || `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`));
    throw new Error(`design-qa：${label} 的 ${ids.join('、')} 一直標著忙碌中（aria-busy），${ms / 1000} 秒內沒做完，量不到做完的畫面`);
  }
}

/**
 * 展開所有收合區塊，一直到沒有收著的為止。打開才做卡的摺疊（運勢的推算過程）做好以後，卡裡又有新的、收著的摺疊
 * （老師卡的「看完整解讀」「好的地方怎麼用」、偏財的「偏財指數的依據」）。以前只打開一次，量得到是因為 openApp 等網路靜下來
 * （networkidle）才回來，那時推算過程的卡剛好已經做好；開 App 改成不等網路（load）、推算過程的程式晚 0.3 秒下載完，
 * 這三段裡的版面、對比、焦點就都沒量到，還照樣 CLEAN（2026-12-19 第四十四輪重現）。換分頁後才做卡的摺疊也一樣，所以不靠時機。
 * 打開 OPEN_ROUNDS 輪以後還有收著的，直接紅燈並列出是哪幾個，不默默少量
 */
const OPEN_ROUNDS = 5;
async function openAll(page, label, busyMs) {
  for (let round = 1; ; round += 1) {
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { if (!d.closest('[hidden]')) d.open = true; }));
    await lazyDone(page, label);
    await busyDone(page, label, busyMs);
    const closed = await page.evaluate(() => [...document.querySelectorAll('details')].filter((d) => !d.open && !d.closest('[hidden]'))
      .map((d) => ((d.querySelector(':scope > summary') || {}).textContent || d.id || '沒有標題').replace(/\s+/g, ' ').trim()));
    if (!closed.length) return;
    if (round === OPEN_ROUNDS) throw new Error(`design-qa：${label} 打開 ${OPEN_ROUNDS} 輪以後還有收著的摺疊（${closed.join('、')}），量不到裡面`);
  }
}

/** 量現在有焦點的元素被誰蓋住（每次先裝量測程式：換頁、重新整理過也量得到） */
async function obscuredDiag(page) {
  await installObscuredDiag(page);
  return page.evaluate(() => window.designQaObscuredDiag());
}

/** obscuredDiag 的結果寫成兩行白話（印在記錄檔，CI 上也看得到） */
function describeDiag(d) {
  const part = (x) => `位置 ${x.rect.join(',')}（左,上,寬,高）；量測點 ${x.hits.join('｜')}；`
    + `${x.scrollers.length ? `捲動容器 ${x.scrollers.join('｜')}；` : ''}整頁捲到 ${x.pageY}`;
  return `    當下：${part(d.now)}\n    等 1 秒後${d.later.seen ? '已經看得到（一時的時間差，不是一直被蓋住）' : '還是被蓋住'}：${part(d.later)}`;
}

/**
 * design-qa 自己的檢查：「被蓋住的細節」只有出事才會執行，壞了平常不會有人發現（等到真的紅燈才發現量不出東西），
 * 所以每次先用做好的畫面確認它量得對；量測代號重複、往上滑才出現的按鈕這兩種只在特定畫面才碰得到的，也在這裡固定重現。
 */
async function selftest(browser) {
  const page = await browser.newPage({ viewport: { width: 320, height: 400 } });
  const check = (ok, what, d) => { if (!ok) throw new Error(`design-qa 自我測試失敗：${what}\n${JSON.stringify(d)}`); };
  // 測試畫面寫成常數直接交給 setContent（不經過函式參數）：掃描看得出內容是寫死的，不會算成頁面注入
  const COVERED ='<style>body{margin:0}#a{margin:40px;width:120px;height:44px}'
    + '.cover{position:fixed;left:0;top:0;width:320px;height:200px;background:#000}</style><button id="a">A</button><div class="cover"></div>';
  const ROW = '<style>body{margin:0}.row{display:flex;gap:8px;overflow-x:auto;box-sizing:border-box;width:254px;margin:40px 0 0 50px;'
    + 'padding:2px;scrollbar-width:none}.row button{flex:none;box-sizing:border-box;height:44px;padding:0;border:0}</style><div class="row">'
    + '<button style="width:58px">1</button><button style="width:100px">2</button><button style="width:142px">3</button><button id="c4" style="width:86px">4</button></div>';
  const NESTED = '<ol><li><details open><summary>A</summary><div><details open><summary>a</summary></details></div></details></li>'
    + '<li><details open><summary>B</summary><div><details open><summary>b</summary></details></div></details></li></ol>';
  const NESTED_IDS = '<ol><li><details open><summary>A</summary><div id="v1"><details open><summary>a</summary></details></div></details></li>'
    + '<li><details open><summary>B</summary><div id="v2"><details open><summary>b</summary></details></div></details></li></ol>';
  // 8 顆按鈕各隔 300px（頁高約 7 屏）＋固定在右下角、一開始收起來的按鈕
  const SCROLL_UP = '<style>body{margin:0}main button{display:block;width:120px;height:44px;margin:0 0 300px}'
    + '.top{position:fixed;right:8px;bottom:8px;width:44px;height:44px}</style><main><button>1</button><button>2</button>'
    + '<button>3</button><button>4</button><button>5</button><button>6</button><button>7</button><button>8</button></main>'
    + '<button class="top" hidden>頂</button>';
  // 第 2 顆一按鍵就收起來：快照裡有它，Tab 走不到
  const VANISH = '<button>1</button><button class="gone">2</button><button>3</button>';
  // 第 2 顆拿到焦點時被遮罩蓋住、下一格畫面就拿掉（像回到頂端按鈕在捲動後的下一格收起）；第 3 顆被蓋住 0.3 秒（使用者看得到）
  const FLICKER = '<style>body{margin:0}button{display:block;width:120px;height:44px;margin:20px}'
    + '.cover{position:fixed;left:0;top:0;width:320px;height:400px;background:#000}</style>'
    + '<button>1</button><button id="flick">2</button><button id="slow">3</button>';
  // 內容還在補：遮罩蓋著兩顆按鈕、區塊標著忙碌中；藏起來的分頁裡也有一塊一直忙碌中（不該等它）
  const BUSY = '<style>body{margin:0}button{display:block;width:120px;height:44px;margin:20px}'
    + '.cover{position:fixed;left:0;top:0;width:320px;height:400px;background:#000}</style>'
    + '<section id="busy" aria-busy="true"><button>1</button><button>2</button></section><div class="cover"></div>'
    + '<div hidden><section id="off" aria-busy="true"><button>3</button></section></div>';
  // 打開才做卡的摺疊（像 js/ui/fold.js 的 lazyFold）：打開 0.3 秒後才放進卡，卡裡有一個收著的摺疊，裡面有一顆按鈕
  const LAZY_NESTED = '<details id="lazy" data-lazy="idle"><summary>推算過程</summary><div class="pf-body"></div></details>'
    + '<template id="later"><details><summary>看完整解讀</summary><button>裡面</button></details></template>';
  // 每打開一層，就再長出一層收著的（一直打不完）
  const LAZY_FOREVER = '<details data-lazy="idle"><summary>第一層</summary></details>'
    + '<template id="more"><details data-lazy="idle"><summary>下一層</summary></details></template>';
  const injectLocal = () => page.addScriptTag({ path: path.join(SKILL, 'assets', 'collect_snapshot.js') });
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // 和 js/ui/jump-nav.js 的 mountToTop 同一套規則：滑超過兩屏後，往上滑 24px 才出現、往下滑 24px 就收起來
  const mountTop = () => page.evaluate(() => {
    const btn = document.querySelector('.top');
    let anchor = window.scrollY;
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      if (y < window.innerHeight * 2) { btn.hidden = true; anchor = y; return; }
      if (y - anchor <= -24) { btn.hidden = false; anchor = y; } else if (y - anchor >= 24) { btn.hidden = true; anchor = y; }
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  });
  // 捲到 1600 再往上 100：按鈕亮起來，頁面停在 1500
  const showTop = async () => {
    await page.evaluate(() => window.scrollTo(0, 1600));
    await frames();
    await page.evaluate(() => window.scrollBy(0, -100));
    await frames();
  };
  try {
    // 1) 一直被蓋住：固定的遮罩整個蓋住按鈕
    await page.setContent(COVERED);
    await page.focus('#a');
    const d1 = await obscuredDiag(page);
    check(d1 && !d1.now.seen && !d1.later.seen && d1.now.hits.every((x) => x.endsWith('div.cover')), '一直被蓋住：三個量測點都要打到遮罩、1 秒後還是被蓋住', d1);
    check(describeDiag(d1).includes('還是被蓋住'), '一直被蓋住：記錄要寫「還是被蓋住」', d1);
    // 2) 一時的：遮罩 0.2 秒後拿掉（第一次量的時候還在，1 秒後重量要看得到）。
    //    拿掉遮罩的計時和第一次量測排在同一次執行裡：結果不受機器快慢影響
    await page.setContent(COVERED);
    await installObscuredDiag(page);
    await page.focus('#a');
    const d2 = await page.evaluate(() => {
      setTimeout(() => document.querySelector('.cover').remove(), 200);
      return window.designQaObscuredDiag();
    });
    check(d2 && !d2.now.seen && d2.later.seen, '一時的：當下被蓋住、1 秒後看得到', d2);
    check(describeDiag(d2).includes('一時的時間差'), '一時的：記錄要寫「一時的時間差」', d2);
    // 3) 2026-12-04 CI 那次推得出的樣子：橫向捲動列停在上一顆靠右對齊的位置（64），這一顆整個在列外面，
    //    只剩左上量測點落在「列的右緣」和「畫面右緣」中間、另外兩點在畫面外——要列出捲動列停在哪
    await page.setContent(ROW);
    await page.evaluate(() => { document.querySelector('.row').scrollLeft = 64; document.getElementById('c4').focus({ preventScroll: true }); });
    const d3 = await obscuredDiag(page);
    check(d3 && !d3.now.seen && d3.now.scrollers.some((x) => x.startsWith('div.row 捲到 64,0')) && d3.now.hits.filter((x) => x.endsWith('在畫面外')).length === 2,
      '橫向捲動列：要量到列停在 64、兩個量測點在畫面外', d3);
    // 4) 量測代號重複：沒有 id 的巢狀收合區塊（5 層）兩列組出同一個代號，要抓得到；外層加了 id 就不再重複。
    //    量測程式直接從技能資料夾注入（測試畫面沒有內容安全政策，不用開本機伺服器）；
    //    兩個畫面各自直接交給 setContent，不用迴圈變數（同上，掃描才看得出是寫死的）
    const clashes = async () => {
      await injectLocal();
      return duplicateIds((await page.evaluate(() => window.designQaSnapshot({ focus: false }))).elements);
    };
    await page.setContent(NESTED);
    const d4 = await clashes();
    check(JSON.stringify(d4) === JSON.stringify(['details > div > details > summary']), '量測代號重複：沒有 id 的巢狀收合區塊要抓到重複的代號', d4);
    await page.setContent(NESTED_IDS);
    const d5 = await clashes();
    check(d5.length === 0, '量測代號重複：外層加了 id 就不該再報', d5);
    // 5) 往上滑才出現的按鈕（App 的回到頂端）：快照前剛好亮著就會被記進快照；App 的頁面長，Tab 往下走頁面跟著捲、
    //    按鈕又收起來，走到文件最後已經不在，就被記成「Tab 沒走到」（career-mil-320）。這裡的頁面短，按鈕收起來之前
    //    Tab 可能已經走到（收起要等下一格畫面），結果看時間差，所以直接檢查原因：要先回到頂端再量，按鈕收著、不在快照裡。
    //    焦點停在頁面中段（像按完「完成」焦點留在「再加技能」），Tab 繞一圈 8 顆都要走到
    await page.setContent(SCROLL_UP);
    await mountTop();
    await showTop();
    await page.evaluate(() => document.querySelectorAll('main button')[5].focus({ preventScroll: true }));
    check(await page.locator('.top').isVisible(), '往上滑才出現的按鈕：測試畫面要先讓按鈕亮起來', null);
    const s6 = await measure(page, '自我測試', injectLocal);
    check(!s6.elements.some((e) => e.name === '頂'), '往上滑才出現的按鈕：要先回到頂端再量（按鈕收著，不該在快照裡）',
      s6.elements.filter((e) => e.interactive).map((e) => `${e.name}@${e.rect.y}`));
    const missed = s6.elements.filter((e) => e.focus && e.focus.how === 'not reached by Tab').map((e) => e.id);
    check(missed.length === 0 && s6.keyboard_pass.reached === 8, '往上滑才出現的按鈕：8 顆都要用 Tab 走到、不能有「Tab 沒走到」',
      { missed, reached: s6.keyboard_pass.reached });
    // 6) 捲回頂端之後又被捲走（2026-12-17 CI long-ziwei-year-390 快照時按鈕亮著）：頁面上的程式把頁面捲回原處，
    //    像找功能的 scrollToSection——每一格看一次，不在目標就再捲，只在使用者滑、點、按鍵時停，程式捲回頂端它不認。
    //    同一格裡它先把頁面捲回 1500、按鈕的判斷才讀到位置，看起來沒動過，按鈕一直亮著。
    //    要等它停了、從頂端量：按鈕收著、8 顆都走到，捲動紀錄要記到被捲走和是誰捲的（CI 再發生時查得到）
    await page.setContent(SCROLL_UP);
    await mountTop();
    await showTop();
    await page.evaluate(() => {
      let left = -1; // 還沒被捲走時一直等；第一次被捲走之後再追 12 格就停
      const first = document.querySelector('main button');
      const tick = () => {
        if (!first.isConnected) return; // 換了測試畫面就停（setContent 不換 window，這個迴圈會一直跑下去）
        if (Math.abs(window.scrollY - 1500) > 1) {
          window.scrollTo(0, 1500);
          if (left < 0) left = 12;
        }
        if (left > 0) left -= 1;
        if (left !== 0) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    // 焦點停在頁面中段（帶 preventScroll，不會捲動：紀錄裡不該出現）
    await page.evaluate(() => document.querySelectorAll('main button')[5].focus({ preventScroll: true }));
    const s7 = await measure(page, '自我測試', injectLocal);
    check(!s7.elements.some((e) => e.name === '頂'), '快照前又被捲走：要等停穩、從頂端量（按鈕收著，不該在快照裡）',
      s7.elements.filter((e) => e.interactive).map((e) => `${e.name}@${e.rect.y}`));
    check(s7.keyboard_pass.reached === 8 && !s7.elements.some((e) => e.focus && e.focus.how === 'not reached by Tab'),
      '快照前又被捲走：8 顆都要用 Tab 走到', { reached: s7.keyboard_pass.reached });
    // 紀錄跨畫面累積（setContent 不換 window）：只看這一張開始量以後的
    const log7 = (s7.scroll_log || []).slice((s7.scroll_log || []).lastIndexOf('（開始量下一張）') + 1);
    check((s7.scroll_moved || []).includes(1500) && log7.some((x) => /scrollTo\(0, 1500\) tick /.test(x)) && log7.some((x) => x.endsWith('捲動事件，停在 0'))
      && !(s7.scroll_log || []).some((x) => x.includes('.focus()')),
      '快照前又被捲走：要記到被捲到哪、是誰捲的（呼叫的函式），捲動事件也要記；帶 preventScroll 的 focus 不記', { moved: s7.scroll_moved, log: s7.scroll_log });
    // 7) 一直被捲走（App 一直跟人搶捲動）：不拍一張停在別處的畫面充數，要報錯，錯誤訊息帶捲動紀錄。
    //    四種會捲動頁面的呼叫都用一次，紀錄每一種都要記到
    await page.setContent(SCROLL_UP);
    await page.evaluate(() => {
      const b = document.querySelectorAll('main button');
      const tick = () => {
        if (!b[0].isConnected) return; // 換了測試畫面就停
        if (window.scrollY < 100) {
          b[5].focus();
          b[4].scrollIntoView();
          window.scrollBy(0, 100);
          window.scrollTo(0, 1500);
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const e8 = await measure(page, '自我測試', injectLocal, { settleMs: 600 }).then(() => null, (err) => err.message);
    check(e8 && e8.includes('一直被捲走') && ['button.focus() tick', 'button.scrollIntoView() tick', 'scrollBy(0, 100) tick', 'scrollTo(0, 1500) tick'].every((x) => e8.includes(x)),
      '一直被捲走：要報錯，錯誤訊息要帶捲動紀錄（誰用哪一種方式捲的）', e8);
    // 8) Tab 沒走到時，記錄檔要印出是哪一個、快照前的捲動紀錄（CI 的快照附件下載不到，只能靠記錄檔查）
    await page.setContent(VANISH);
    await page.evaluate(() => document.addEventListener('keydown', () => { document.querySelector('.gone').hidden = true; }, { once: true }));
    const printed = [];
    const print = console.log;
    console.log = (...a) => { printed.push(a.join(' ')); };
    let s9;
    try {
      s9 = await measure(page, '自我測試-不見', injectLocal);
    } finally {
      console.log = print;
    }
    check(s9.elements.some((e) => e.name === '2' && e.focus && e.focus.how === 'not reached by Tab'), 'Tab 沒走到：測試畫面的第 2 顆要被記成沒走到', s9.elements.map((e) => e.focus));
    check(printed.some((x) => x.includes('Tab 沒走到：自我測試-不見｜') && x.includes('快照前的捲動紀錄') && x.includes('scrollTo(0, 0)')),
      'Tab 沒走到：記錄檔要印出是哪一個和快照前的捲動紀錄', printed);
    // 9) 剛按 Tab 時被蓋住、下一格畫面就看得到（2026-12-18 CI long-career-quiz-320 回到頂端按鈕還沒收起的那一瞬間）：
    //    不算被蓋住、記錄檔要印一行；蓋住 0.3 秒的（使用者看得到）照樣算被蓋住。
    //    遮罩在量完那一下之後的下一格才拿掉（包住量測函式排進去）：第一次量一定量到被蓋住，結果不受機器快慢影響
    await page.setContent(FLICKER);
    await page.evaluate(() => {
      const cover = () => document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cover' }));
      document.getElementById('flick').addEventListener('focus', () => { window.designQaPendingCover = cover(); });
      document.getElementById('slow').addEventListener('focus', () => { const c = cover(); setTimeout(() => c.remove(), 300); });
    });
    const injectFlicker = async () => {
      await injectLocal();
      await page.evaluate(() => {
        const probe = window.designQaFocusProbe;
        window.designQaFocusProbe = () => {
          const r = probe();
          const c = window.designQaPendingCover;
          if (c) { window.designQaPendingCover = null; requestAnimationFrame(() => c.remove()); }
          return r;
        };
      });
    };
    const printed9 = [];
    console.log = (...a) => { printed9.push(a.join(' ')); };
    let s10;
    try {
      s10 = await measure(page, '自我測試-一瞬間', injectFlicker);
    } finally {
      console.log = print;
    }
    const focusOf = (name) => (s10.elements.find((e) => e.name === name) || {}).focus || {};
    check(focusOf('2').obscured === false && focusOf('2').flicker === true,
      '還沒畫出來的一瞬間：剛按 Tab 被蓋住、下一格畫面看得到，不該算被蓋住', focusOf('2'));
    check(printed9.some((x) => x.includes('焦點量到還沒畫出來的一瞬間：自我測試-一瞬間｜')), '還沒畫出來的一瞬間：記錄檔要印一行', printed9);
    check(focusOf('3').obscured === true && !focusOf('3').flicker, '蓋住 0.3 秒：使用者看得到，要算被蓋住', focusOf('3'));
    // 10) 內容還在補（2026-12-18 wide-people-1440：名單比對第二輪跑完才補上的內容，把剛拿到焦點的按鈕推到分頁列後面）：
    //     遮罩和忙碌中 2 秒後一起拿掉。要等做完才量：兩顆按鈕都看得到；藏起來的那塊一直忙碌中，不該等它
    await page.setContent(BUSY);
    await page.evaluate(() => setTimeout(() => { document.querySelector('.cover').remove(); document.getElementById('busy').removeAttribute('aria-busy'); }, 2000));
    const s11 = await measure(page, '自我測試-忙碌中', injectLocal);
    const busyFocus = s11.elements.filter((e) => e.interactive && (e.name === '1' || e.name === '2')).map((e) => e.focus);
    check(busyFocus.length === 2 && busyFocus.every((f) => f && f.obscured === false), '內容還在補：要等忙碌中拿掉才量，兩顆按鈕都不該被蓋住', busyFocus);
    // 11) 一直沒做完：不量做一半的畫面，要報錯、說出是哪一塊（藏起來的那塊不算）
    await page.setContent(BUSY);
    const e12 = await measure(page, '自我測試-一直忙碌', injectLocal, { busyMs: 500 }).then(() => null, (err) => err.message);
    check(e12 && e12.includes('一直標著忙碌中') && e12.includes('的 busy 一直') && !e12.includes('off'), '一直沒做完：要報錯，說出是哪一塊（藏起來的不算）', e12);
    // 12) 打開以後才長出來的摺疊（2026-12-19 第四十四輪：開 App 不等網路靜下來、今日推算過程的程式晚 0.3 秒下載完時，
    //     做好的老師卡裡「看完整解讀」「偏財指數的依據」是收著的，只打開一次就漏量，還照樣 CLEAN）：
    //     要一直打開到沒有收著的為止，裡面的按鈕要量到、Tab 走得到
    await page.setContent(LAZY_NESTED);
    await page.evaluate(() => {
      const fold = document.getElementById('lazy');
      fold.addEventListener('toggle', () => {
        if (!fold.open || fold.dataset.lazy !== 'idle') return;
        fold.dataset.lazy = 'loading';
        setTimeout(() => { fold.querySelector('.pf-body').append(document.getElementById('later').content.cloneNode(true)); fold.dataset.lazy = 'done'; }, 300);
      });
    });
    const s13 = await measure(page, '自我測試-打開才長出來', injectLocal);
    const inner = s13.elements.find((e) => e.name === '裡面');
    check(inner && inner.focus && inner.focus.how === 'keyboard', '打開才長出來的摺疊：要一直打開到沒有收著的為止，裡面的按鈕要量到、Tab 走得到',
      s13.elements.filter((e) => e.interactive).map((e) => `${e.name}：${e.focus ? e.focus.how : '沒量焦點'}`));
    // 13) 一直打不完（每打開一層就再長出一層收著的）：不默默少量，要報錯、說出還收著的是哪幾個
    await page.setContent(LAZY_FOREVER);
    await page.evaluate(() => {
      const grow = (d) => d.addEventListener('toggle', () => {
        if (!d.open || d.dataset.lazy !== 'idle') return;
        d.dataset.lazy = 'loading';
        setTimeout(() => {
          const next = document.getElementById('more').content.firstElementChild.cloneNode(true);
          d.append(next);
          grow(next);
          d.dataset.lazy = 'done';
        }, 50);
      });
      grow(document.querySelector('details'));
    });
    const e14 = await measure(page, '自我測試-一直長', injectLocal).then(() => null, (err) => err.message);
    check(e14 && e14.includes(`打開 ${OPEN_ROUNDS} 輪以後還有收著的摺疊`) && e14.includes('下一層'), '一直打不完：要報錯，說出還收著的是哪幾個', e14);
  } finally {
    await page.close();
  }
  console.log('design-qa 自我測試通過（被蓋住的細節：一直蓋住、一時的、橫向捲動列；量測代號重複；往上滑才出現的按鈕；快照前又被捲走、一直被捲走；Tab 沒走到的記錄；剛按 Tab 還沒畫出來的一瞬間；內容還在補要等做完、一直沒做完要報錯；打開才長出來的摺疊要打開、一直打不完要報錯）');
}

/**
 * 量測程式替沒有 id 的元素往上最多找 4 層組代號。巢狀的收合區塊（交叉分析的「列 > 收合 > 系統 > 依據」有 5 層）
 * 會組出一樣的代號：焦點結果記到別的元素上、Tab 走到第二個同代號的又以為繞回起點而提早停下，
 * 報告只會說「Tab 沒走到」，看不出真正原因。先找出可操作控制項裡重複的代號，直接講清楚。
 */
function duplicateIds(elements) {
  const ids = elements.filter((e) => e.interactive && !e.disabled).map((e) => e.id);
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}
const idClashes = [];

/**
 * 量一張：展開所有收合區塊、回到頂端，再用真的 Tab 鍵走一遍，記下每個控制項的焦點樣式。
 * 量測程式怎麼裝由呼叫端給：App 有內容安全政策，要從同網站載入；自我測試的畫面直接注入。
 */
async function measure(page, label, inject, { settleMs = 5000, busyMs = 20000 } = {}) {
  await openAll(page, label, busyMs);
  await installScrollLog(page);
  // 從頂端開始量：「回到頂端」按鈕往上滑才出現、往下滑就收起，快照前亮不亮要看前面的步驟怎麼捲過
  // （填表、點按時 Playwright 會把元素捲進畫面；機器忙的時候取樣到的捲動不同，結果就不同）。
  // 快照時剛好亮著，Tab 一路往下走頁面跟著往下捲、它又收起來，走到文件最後已經不在，就被記成「Tab 沒走到」
  // （2026-12-07 和文案稽核同時跑時 career-mil-320 的 FOCUS_UNVERIFIED）。在頂端它一定收著，每張都從同一個狀態量。
  // 放在展開收合之後：展開時瀏覽器的捲動錨定可能把頁面往下推，最後還是停在頂端；下面等的兩格讓捲動處理跑完。
  // 捲回頂端之後還可能被頁面上的程式捲回去（2026-12-17 CI long-ziwei-year-390），所以快照前要再確認（snapAtTop）
  await page.evaluate(() => window.scrollTo(0, 0));
  // 進場動畫的第一格是透明的：剛插入的元素要等瀏覽器畫過下一格、有限長度的動畫都播完再量，
  // 否則會量到「文字和背景一樣」的 1:1 對比（減少動態效果時動畫只有 0.01ms，但仍要等一格）
  await frames2(page);
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
    .map((a) => a.finished.catch(() => null))));
  await inject();
  // maxText 預設 400 是依文件順序取：長內容時隱藏分頁（名單 50 人、紀錄 300 筆）會先佔滿，
  // 眼前分頁的文字反而沒量到對比，所以放寬到 20000（寫在 snapAtTop 裡）
  const s = await snapAtTop(page, label, settleMs);
  const byId = new Map(s.elements.map((e) => [e.id, e]));
  const seen = new Set();
  let diagnosed = 0;
  await page.mouse.move(0, 0);
  let last = null;
  for (let i = 0; i < 1500; i += 1) {
    await page.keyboard.press('Tab');
    const probe = await page.evaluate(() => window.designQaFocusProbe());
    if (!probe) continue;
    // 日期、時間欄位裡面還有月／日／年幾格，Tab 會在格子之間跳、焦點一直是同一個元素：
    // 連續碰到同一個不算「繞回來了」，不然後面的控制項全被判成量不到（交叉分析的日期欄位踩到過）
    if (probe.id === last) continue;
    if (seen.has(probe.id)) break;
    last = probe.id;
    seen.add(probe.id);
    const el = byId.get(probe.id);
    if (!el) continue;
    const changed = el.rest ? PROPS.filter((k) => el.rest[k] !== probe.styles[k]) : [];
    const flicker = await settleObscured(page, probe);
    const obscured = probe.obscured && !flicker;
    el.focus = { indicator: probe.outlineOn || probe.shadowOn || changed.length > 0, obscured, how: 'keyboard', changed };
    if (flicker) {
      el.focus.flicker = true;
      console.log(`  焦點量到還沒畫出來的一瞬間：${label}｜${probe.id}（剛按 Tab 時被蓋住，兩格畫面後看得到，不算被蓋住）`
        + `\n    最近的捲動紀錄：${(await recentScroll(page)).join('｜')}`);
    }
    // 被蓋住時把細節印出來、也存進快照（每張最多 5 個：真的大量壞掉時不會每個都多等 1 秒）
    if (obscured && diagnosed < 5) {
      diagnosed += 1;
      const d = await obscuredDiag(page).catch((err) => ({ error: err.message }));
      el.focus.diag = d;
      console.log(`  焦點被蓋住：${label}｜${probe.id}\n${d && d.now ? describeDiag(d) : `    細節沒量到：${d ? d.error : '焦點已經不在這個元素上'}`}`);
    }
  }
  const missed = s.elements.filter((e) => e.interactive && !e.disabled && !e.focus);
  for (const e of missed) e.focus = { indicator: null, obscured: null, how: 'not reached by Tab' };
  // Tab 沒走到時把快照前的捲動紀錄印出來：CI 的快照附件下載不到，偶發的「Tab 沒走到」只能靠記錄檔查
  const loud = missed.filter((e) => !TAB_WAIVED.has(e.id));
  if (loud.length) console.log(`  Tab 沒走到：${label}｜${loud.map((e) => e.id).join('、')}\n    快照前的捲動紀錄：\n    ${s.scroll_log.join('\n    ')}`);
  s.keyboard_pass = { reached: seen.size };
  return s;
}

/** App 的一張快照：量完存檔，之後交給 rendered_audit.py 判定 */
async function snap(page, name, width) {
  const s = await measure(page, `${name}-${width}`, () => page.addScriptTag({ url: COLLECTOR_URL }));
  const dup = duplicateIds(s.elements);
  if (dup.length) idClashes.push(`${name}-${width}：${dup.join('、')}`);
  const file = path.join(OUT, `${name}-${width}.json`);
  writeFileSync(file, JSON.stringify(s));
  return file;
}

async function openApp(browser, width, { people = null, history = [], activeIdx = 0, fixedTime = null, mockAi = false, motion = false } = {}) {
  // 量的是動畫結束後的樣子：開「減少動態效果」讓畫面直接到最終狀態（動畫中半透明的字會量錯對比）。
  // 例外是 motion：全畫面儀式（樂透星落）在減少動態時根本不會打開，只能讓動畫照常播，measure 會等有限長度的動畫播完再量
  const ctx = await browser.newContext({ viewport: { width, height: 760 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei', serviceWorkers: mockAi ? 'block' : 'allow', reducedMotion: motion ? 'no-preference' : 'reduce' });
  // 「看推算過程」摺疊（js/ui/fold.js）一出現就打開：平常收著的命盤、分數依據、擇日表，使用者打開時也要沒有版面問題，
  // 收著量的話這些卡一張都量不到（12/13 改版後運勢、命盤的大部分卡都收在摺疊裡）
  await ctx.addInitScript(() => {
    new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1) continue;
          (n.matches('details.process-fold') ? [n] : n.querySelectorAll('details.process-fold')).forEach((d) => { d.open = true; });
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  if (people) {
    await ctx.addInitScript(({ people, history, active }) => {
      if (!localStorage.getItem('star.v1.people')) {
        localStorage.setItem('star.v1.people', JSON.stringify(people));
        localStorage.setItem('star.v1.history', JSON.stringify(history));
        localStorage.setItem('star.v1.settings', JSON.stringify({ activeId: active, sect: 1, solarTime: 'standard' }));
      }
    }, { people, history, active: people[activeIdx].id });
  }
  if (mockAi) {
    // 跟真的部署一樣兩邊都改：js/config.js 填 Worker 網址，index.html 的內容安全政策 connect-src 也加上同一個網址
    //（只改 config.js 的話瀏覽器會擋下連線，AI 短評卡永遠出不來）
    await ctx.route(BASE, async (r) => {
      const res = await r.fetch();
      const html = await res.text();
      const body = html.replace("connect-src 'self' blob:", "connect-src 'self' blob: https://ai.example.test");
      if (body === html) throw new Error("index.html 的內容安全政策格式變了：找不到 connect-src 'self' blob:，請同步改 scripts/design-qa.cjs");
      await r.fulfill({ response: res, body });
    });
    await ctx.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const AI_ENDPOINT = 'https://ai.example.test';" }));
    await ctx.route('https://ai.example.test/**', (r) => r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ period: 'today', key: 'qa', validUntil: '2099-01-01T00:00:00Z', signs: Object.fromEntries(SIGN_IDS.map((k) => [k, AI_TEXT])) }),
    }));
  }
  const page = await ctx.newPage();
  if (fixedTime) await page.clock.setFixedTime(new Date(fixedTime));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}

/**
 * 全畫面儀式層（樂透星落）的一張快照。量之前改兩件事，都是為了量得到、而且量的是使用者這時看到的：
 * 1. 背後的頁面設了 inert：被整片不透明的儀式層蓋住、點不到、Tab 也到不了。先藏起來，
 *    不然那些按鈕會被當成「Tab 走不到的控制項」（使用者這時本來就按不到它們）。
 * 2. 儀式層和號碼球的背景是漸層，量測程式遇到漸層就不算對比（只會報「量不到」）。換成漸層裡對比最差的那一格再量：
 *    淺色字的整層背景換成最亮的 --lr-bg-1，深色字的號碼球換成最暗的邊緣色——最差的一格過了，整片漸層都過。
 * 只用 CSSOM 改 style（App 的內容安全政策不准行內 <style>），量完整個瀏覽器分頁就關掉。
 */
async function snapLayer(page, name, width) {
  await page.evaluate(() => {
    for (const el of document.body.children) if (el.inert) el.style.visibility = 'hidden';
    const css = getComputedStyle(document.documentElement);
    const solid = (el, token) => Object.assign(el.style, { backgroundImage: 'none', backgroundColor: css.getPropertyValue(token).trim() });
    solid(document.querySelector('.lr'), '--lr-bg-1');
    for (const b of document.querySelectorAll('.lr-ball')) solid(b, b.classList.contains('alt') ? '--ball-alt-edge' : '--ball-edge');
  });
  return snap(page, name, width);
}

/**
 * 樂透星落：剛打開（提示、整片號碼星、道符、空托盤、回到幸運號碼）和落完（托盤上的球、結果、再來一組、完成）各量一張。
 * 用威力彩：星最多一排（第二區）、托盤最擠（六顆＋「＋」＋第二區一顆），320 寬的結果會折成兩行。
 * 320 寬模擬沒給搖動權限：提示最長（三行），版面最緊。星的亮點一直在閃（無限循環），measure 只等有限長度的動畫
 */
async function starTour(browser, width) {
  const { ctx, page } = await openApp(browser, width, { people: [ME], motion: true });
  if (width < 360) await page.evaluate(() => { DeviceMotionEvent.requestPermission = () => Promise.resolve('denied'); });
  await oracle(page, '樂透');
  const lotto = page.locator('#oracle-lotto');
  await lotto.getByRole('combobox', { name: '選擇彩券' }).selectOption({ label: '威力彩' });
  await lotto.getByRole('button', { name: '隨機抽一組' }).click();
  await page.waitForSelector('.lr .lr-fu');
  const files = [await snapLayer(page, 'lotto-stars', width)];
  // 用鍵盤引星（Enter：自動蓄力一秒再引），等七顆都落進托盤、排好、道符燒完
  await page.locator('.lr-fu').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.lr-result').textContent !== '', null, { timeout: 20000 });
  files.push(await snapLayer(page, 'lotto-stars-done', width));
  await ctx.close();
  return files;
}

const tab = async (page, view) => { await page.locator(`.tabbar [data-view="${view}"]`).click(); await page.waitForTimeout(300); };
const oracle = async (page, label) => { await tab(page, 'oracle'); await page.locator('#view-oracle .seg label', { hasText: label }).click(); await page.waitForTimeout(300); };
const tool = (page, id) => page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' }).selectOption(id);

/**
 * 工作頁正在看的人是不是長輩（滿 60 歲）：用 App 自己的 lifeAt，年份是 App 看到的「今天」（固定時間或真的今天，台北時區）。
 * 長輩不列本事卡（第三十五輪），軍職那一步要等的東西不一樣。長內容組正在看的人 1962 年生，固定時間 2027 年底是 65 歲。
 */
async function isElder(person, fixedTime) {
  const { lifeAt } = await import('../js/core/age.js');
  const birthYear = person.raw.era === 'roc' ? person.raw.year + 1911 : person.raw.year;
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Taipei', year: 'numeric' }).format(fixedTime ? new Date(fixedTime) : new Date()));
  return lifeAt(birthYear, year) === 'old';
}

/** 工作頁填軍職：目前的工作搜「通電資訊」選第一個、年資 13 年、技能加「無線電」（目前的工作挑選器要先打開） */
async function fillMil(page) {
  const plan = page.locator('#job-plan');
  await plan.getByRole('searchbox', { name: '搜尋目前的工作' }).fill('通電資訊');
  await page.locator('#job-plan .job-hit').first().click();
  await plan.getByRole('combobox', { name: '年資' }).selectOption('13');
  // snap() 已經把所有摺疊打開過，用點的會反而收起來：直接設成打開
  await page.locator('#job-plan details.job-extra').evaluate((d) => { d.open = true; });
  await plan.getByRole('button', { name: /加技能/ }).click();
  await plan.getByRole('searchbox', { name: '搜尋技能' }).fill('無線電');
  await page.locator('#job-plan .job-hit').first().click();
  await plan.getByRole('button', { name: '完成' }).click();
}

/**
 * 本事卡（月退提醒、民間對照、準備度，標題和小標帶名字）：長內容組正在看的人是長輩、不列本事卡（第三十五輪），
 * 改看名單上一位大人——第 21 個，1980 年生，固定時間 2027 年底 47 歲，名字一樣是 20 字沒有空格的英文，
 * 本事卡在長名字、1440 寬的樣子才量得到（2026-12-19 第三十五輪全套驗證時長內容組卡在等月退提醒）
 */
const ADULT_IDX = 20;
async function abilityTour(browser, width, prefix, opts) {
  if (await isElder(opts.people[ADULT_IDX], opts.fixedTime)) throw new Error(`量本事卡的第 ${ADULT_IDX + 1} 個人在固定時間已經滿 60 歲（長輩不列本事卡）：請在 scripts/design-qa.cjs 換一位大人`);
  const { ctx, page } = await openApp(browser, width, { ...opts, activeIdx: ADULT_IDX });
  await tab(page, 'destiny');
  await tool(page, 'career');
  await page.waitForSelector('#view-destiny .career-years .cy');
  // 表單平常收著（V2 U7）；這裡還沒量過，沒有 snap() 幫忙打開
  await page.locator('#job-form').evaluate((d) => { d.open = true; });
  await page.locator('#job-plan').getByRole('button', { name: /^目前的工作/ }).click();
  await fillMil(page);
  await page.waitForSelector('#job-ability .pension-note');
  const file = await snap(page, `${prefix}career-ability`, width);
  await ctx.close();
  return file;
}

/** 在範例手掌上點三個校正點、描一條生命線（位置由 App 給，和畫範例手掌用同一套座標） */
async function practiceTrace(page) {
  const cv = page.locator('#view-destiny canvas.palm-canvas');
  const hand = await page.locator('#view-destiny input[name="palm-hand"]:checked').getAttribute('value');
  const pts = await page.evaluate(async (hd) => (await import('/js/ui/palm-chart.js')).practicePoints(hd), hand);
  const toScreen = async ([x, y]) => {
    await cv.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const b = await cv.boundingBox();
    return [b.x + (x / 714) * b.width, b.y + (y / 884) * b.height];
  };
  for (const k of ['index', 'pinky', 'wrist']) await page.mouse.click(...(await toScreen(pts[k])));
  const mid = [(pts.index[0] + pts.pinky[0]) / 2, (pts.index[1] + pts.pinky[1]) / 2];
  const uv = ([u, v]) => [pts.pinky[0] + u * (pts.index[0] - pts.pinky[0]) + v * (pts.wrist[0] - mid[0]), pts.pinky[1] + u * (pts.index[1] - pts.pinky[1]) + v * (pts.wrist[1] - mid[1])];
  const line = [[1.04, 0.34], [0.86, 0.5], [0.78, 0.7], [0.82, 0.88], [0.9, 1.0]];
  const first = await toScreen(uv(line[0]));
  await page.mouse.move(...first);
  await page.mouse.down();
  for (const q of line.slice(1)) {
    const b = await cv.boundingBox();
    const [x, y] = uv(q);
    await page.mouse.move(b.x + (x / 714) * b.width, b.y + (y / 884) * b.height, { steps: 6 });
  }
  await page.mouse.up();
  await page.waitForSelector('#view-destiny .palm-tools');
}

/** 有資料的各分頁：運勢（今天、這個月、今年）→ 我的（名單、一個人的卡片）→ 命盤 19 個工具（一個都不能少）→ 占卜（解惑、配對、塔羅、樂透） */
async function tour(browser, width, prefix, opts) {
  const files = [];
  let { ctx, page } = await openApp(browser, width, { ...opts, activeIdx: 0 });
  await page.waitForSelector('#today-hero');
  // 推算過程、挑日子一出現就打開（openApp），卡要等程式下載完才做：等擇日、農民曆都畫好再量
  await page.waitForSelector('#almanac .chip-row.yi .chip');
  await page.waitForSelector('#choose-day .heat');
  if (opts.mockAi) await page.waitForFunction(() => /averyvery/.test(document.querySelector('#view-today').textContent));
  files.push(await snap(page, `${prefix}today`, width));
  // 今年多一張太陽回歸盤。量測時按 Tab 會捲動，先回到頂端再點切換鈕
  for (const [label, name, ready] of [['這個月', `${prefix}today-month`, '#pf-month #my-transits'], ['今年', `${prefix}today-year`, '#solar-return .sr-moment']]) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('#view-today .seg label', { hasText: label }).click();
    await page.waitForSelector(ready);
    files.push(await snap(page, name, width));
  }
  await tab(page, 'me');
  files.push(await snap(page, `${prefix}me`, width));
  // 每個人的卡片（#284）：打開名單第 4 個（20 字中文名、沒填出生時間）——標題、晚上 11 點的註明、反過來的十二時辰註明都會帶到長名字，
  // 是卡片最長的樣子。兩人都順的日子和時辰比較是畫面出來以後才補上的，等算完再量
  if (opts.people.length > 3) {
    const who = opts.people[3];
    const li = page.locator('#view-me ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: who.name }) }).first();
    await li.getByRole('button', { name: /的卡片$/ }).click();
    await page.waitForSelector('#view-me .pcard .pcard-sec');
    await page.waitForFunction(() => !document.querySelector('#view-me .pcard').textContent.includes('計算中'));
    if (!who.raw.knowTime) await page.waitForFunction(() => document.querySelector('#view-me .pcard-back-note').textContent.length > 0);
    files.push(await snap(page, `${prefix}me-card`, width));
  }
  await ctx.close();
  // 長內容組：正在看的人換成 20 字英文名字，檢查命盤、配對的標題與表格
  ({ ctx, page } = await openApp(browser, width, { ...opts, activeIdx: opts.people.length > 2 ? 2 : 0 }));
  await tab(page, 'destiny');
  await page.waitForSelector('#view-destiny details.area');
  files.push(await snap(page, `${prefix}reading`, width));
  await tool(page, 'bazi');
  await page.waitForSelector('#view-destiny table.pillars');
  files.push(await snap(page, `${prefix}bazi`, width));
  await tool(page, 'ziwei');
  await page.waitForSelector('#view-destiny .ziwei-grid');
  files.push(await snap(page, `${prefix}ziwei`, width));
  // 紫微流月流日切到「今年」：12 個流月的列表（月份、日期、走到哪一宮、現在、順／要小心擠在同一行）
  await page.locator('#ziwei-flow').getByRole('radiogroup', { name: '看哪一段' }).locator('label', { hasText: '今年' }).click();
  await page.waitForSelector('#ziwei-flow ol.zflow-year');
  files.push(await snap(page, `${prefix}ziwei-year`, width));
  // 人生時間軸：每一年的四項、12 個月的條、流年細節（snap 會打開摺疊）。19 個工具裡元素最多的一頁，V2 驗收時才發現一直沒走到
  await tool(page, 'liunian');
  await page.waitForSelector('#life-months');
  files.push(await snap(page, `${prefix}liunian`, width));
  // 時辰對照：13 個時辰的對照表（snap 會打開摺疊）、大概時段的下拉
  await tool(page, 'hours');
  await page.waitForSelector('#hours-master .master-verdict');
  files.push(await snap(page, `${prefix}hours`, width));
  // 人生專題：財運（正財偏財的白話、8 種賺錢方式比一比、逐年；snap 會打開摺疊）
  await tool(page, 'topics');
  await page.waitForSelector('#topic-master .master-verdict');
  files.push(await snap(page, `${prefix}topics`, width));
  // 我需要的人：五種人各段的名單（長內容組 49 人、20 字名字：名字標籤要換行、不撐出水平捲動；一般組名單只有自己）、
  // 人生階段、卡關找誰。名單比對是畫面出來後才分批跑，等「貴人生肖」那一行填好（比對完）才量
  await tool(page, 'people');
  await page.waitForSelector('#people-roles .need-foot p');
  files.push(await snap(page, `${prefix}people`, width));
  // 交叉分析：9 個主題逐列（snap 會打開「各系統怎麼說」和「依據」兩層摺疊，最長的樣子）
  await tool(page, 'cross');
  await page.waitForSelector('#cross-topics .cross-row');
  files.push(await snap(page, `${prefix}cross`, width));
  await tool(page, 'name');
  await page.waitForSelector('#name-master .master-verdict, #view-destiny .card .warn');
  files.push(await snap(page, `${prefix}name`, width));
  await tool(page, 'career');
  await page.waitForSelector('#view-destiny .career-years .cy');
  files.push(await snap(page, `${prefix}career`, width));
  // 工作挑選器打開、有搜尋結果的樣子（結果按鈕的大小、對比、長名稱換行）
  await page.locator('#job-plan').getByRole('button', { name: /^目前的工作/ }).click();
  await page.locator('#job-plan').getByRole('searchbox', { name: '搜尋目前的工作' }).fill('紡織');
  await page.waitForSelector('#job-plan .job-hit');
  files.push(await snap(page, `${prefix}career-picker`, width));
  // 軍職專長＋身分年資＋技能：大人看本事卡（月退提醒、民間對照、準備度）；
  // 長輩不列本事卡（第三十五輪），月退那一句在老師總評「補充或修正…的想法」裡（收在摺疊裡，進到頁面就好），本事卡另外找大人量（abilityTour）。
  // 長輩填軍職 13 年：早就過了現役的年齡上限（58 歲），那一句改講軍職是以前的工作、不提月退（第四十五輪），所以等「年齡上限」
  const elder = await isElder(opts.people[opts.people.length > 2 ? 2 : 0], opts.fixedTime);
  await fillMil(page);
  if (elder) await page.waitForSelector('#job-master .reasons li:has-text("年齡上限")', { state: 'attached' });
  else await page.waitForSelector('#job-ability .pension-note');
  files.push(await snap(page, `${prefix}career-mil`, width));
  // 測驗：作答中的一題
  // 長內容組正在看的人已經做過測驗：按「重新測驗」進到作答畫面
  await page.locator('#quiz-card').getByRole('button', { name: /^(開始測驗|重新測驗)$/ }).click();
  await page.waitForSelector('#quiz-card .quiz-opt');
  files.push(await snap(page, `${prefix}career-quiz`, width));
  // 存過之後：「修改或重新填寫」按鈕、「全部清除，重新填寫」
  await page.locator('#job-plan').getByRole('button', { name: /^存到.*的資料$/ }).click();
  await page.waitForSelector('#job-plan details.job-form:not([open])');
  // 等存檔提示（3.5 秒）消失再量：量的是存好之後的畫面，不是暫時的提示
  await page.waitForSelector('#toast', { state: 'hidden' });
  files.push(await snap(page, `${prefix}career-saved`, width));
  await tool(page, 'fengshui');
  await page.waitForSelector('#view-destiny .luoshu');
  files.push(await snap(page, `${prefix}fengshui`, width));
  // 宅盤填好之後：九宮宅盤＋建議清單。坐向、入住年是整支手機共用的，量完清掉，後面的分頁才從一樣的狀態開始
  const house = page.locator('#fs-house');
  await house.getByRole('combobox', { name: '坐向' }).selectOption('子');
  await house.getByRole('combobox', { name: '入住年' }).selectOption('2010');
  await page.waitForSelector('#fs-house .xk-grid');
  files.push(await snap(page, `${prefix}fengshui-house`, width));
  await house.getByRole('button', { name: '清除坐向和入住年' }).click();
  // 奇門遁甲：九宮盤（上南下北，每格六行字、點選的金框）、交接提醒、年命的 13 個時辰（snap 會打開兩個說明摺疊）
  await tool(page, 'qimen');
  await page.waitForSelector('#qimen-master .master-verdict');
  files.push(await snap(page, `${prefix}qimen`, width));
  await tool(page, 'family');
  await page.waitForSelector('#family-master .master-verdict, #view-destiny .card .btn.primary');
  files.push(await snap(page, `${prefix}family`, width));
  await tool(page, 'blood');
  await page.waitForSelector('#view-destiny select[aria-label="血型"]');
  files.push(await snap(page, `${prefix}blood`, width));
  await tool(page, 'chenggu');
  await page.waitForSelector('#chenggu-master .master-verdict');
  files.push(await snap(page, `${prefix}chenggu`, width));
  // 人類圖：人體圖上疊的九顆按鈕、26 格位置、命盤摘要、怎麼排的
  await tool(page, 'humandesign');
  await page.waitForSelector('#hd-master .master-verdict');
  files.push(await snap(page, `${prefix}humandesign`, width));
  await tool(page, 'numerology');
  await page.waitForSelector('#view-destiny .nine-wrap');
  files.push(await snap(page, `${prefix}numerology`, width));
  await tool(page, 'maya');
  await page.waitForSelector('#view-destiny .kin-hero');
  files.push(await snap(page, `${prefix}maya`, width));
  // 銀河印記合盤：名單有兩個人以上時選第一個人，量主要關係、相處建議、規則說明和瑪雅密碼的逐項白話（snap 會打開摺疊）
  const pairSel = page.locator('#view-destiny').getByRole('combobox', { name: '和誰合盤（銀河印記）' });
  if (await pairSel.count()) {
    await pairSel.selectOption(await pairSel.locator('option').nth(1).getAttribute('value'));
    await page.waitForSelector('#view-destiny .pair-main');
    files.push(await snap(page, `${prefix}maya-pair`, width));
  }
  // 掌紋：一般組還沒選（解讀區是空的提示），長內容組兩隻手都選滿
  await tool(page, 'palm');
  await page.waitForSelector('#view-destiny .palm-options');
  files.push(await snap(page, `${prefix}palm`, width));
  // 掌紋描線：用範例手掌練習，點好三個位置、描一條生命線（工具列、描線按鈕、示範圖、對答案、下一條都會出現）
  await page.locator('#view-destiny').getByRole('button', { name: '用範例手掌練習' }).click();
  await page.waitForSelector('#view-destiny canvas.palm-canvas');
  await practiceTrace(page);
  files.push(await snap(page, `${prefix}palm-trace`, width));
  await oracle(page, '解惑');
  await page.locator('#oracle-jiehuo').getByRole('button', { name: '起卦' }).click();
  await page.waitForSelector('#oracle-jiehuo .hexa');
  files.push(await snap(page, `${prefix}jiehuo`, width));
  // 同一件事馬上再問：重複起卦提醒（引文、第一次的結果、上下排的兩個按鈕）
  const jh = page.locator('#oracle-jiehuo');
  // 精確比對：提醒卡的「還是要重新起卦」也含有「起卦」兩個字
  const castBtn = jh.getByRole('button', { name: '起卦', exact: true });
  await castBtn.click();
  await jh.getByRole('heading', { name: '這件事 24 小時內問過了' }).waitFor();
  files.push(await snap(page, `${prefix}jiehuo-repeat`, width));
  // 底下的擲銅錢、看到聽到是量各種卦的結果卡：每一卦都當成第一次問（清掉「最近起的卦」；提醒上面量過了）
  const firstAsk = () => page.evaluate(() => localStorage.removeItem('star.v1.jiehuoRecent'));
  // 擲銅錢：按一次「手機幫我擲」讓硬幣區有三枚硬幣（亂數暫時固定成背、字、背，每次量到的畫面一樣），
  // 其他五次自己選，起卦後硬幣區、讀哪幾句、六爻一起量
  await page.locator('#oracle-jiehuo .seg label', { hasText: '擲銅錢' }).click();
  await page.evaluate(() => { crypto.getRandomValues = (a) => { a.set([1, 0, 1].slice(0, a.length)); return a; }; });
  await page.locator('#oracle-jiehuo').getByRole('button', { name: '手機幫我擲（第 1 次）' }).click();
  await page.waitForSelector('#oracle-jiehuo .coin-stage .coin');
  await page.evaluate(() => { delete crypto.getRandomValues; }); // 拿掉自己加的那一層，回到瀏覽器原本的亂數
  for (const [i, n] of [2, 3, 2, 1, 0].entries()) await page.locator('#oracle-jiehuo .coin-list select').nth(i + 1).selectOption(String(n));
  await firstAsk();
  await castBtn.click();
  await page.locator('#oracle-jiehuo h3', { hasText: '這一卦讀哪幾句' }).waitFor();
  files.push(await snap(page, `${prefix}jiehuo-coins`, width));
  // 看到聽到：選人＋方位＋動靜（下拉最多的一種），起卦後梅花卡的應期展開一起量
  await jh.locator('.seg label', { hasText: '看到聽到' }).click();
  await jh.getByRole('combobox', { name: '你注意到的是' }).selectOption('person');
  await jh.getByRole('combobox', { name: '起卦時你在做什麼' }).selectOption('walk');
  await firstAsk();
  await castBtn.click();
  await jh.locator('summary', { hasText: '梅花的應期' }).click();
  files.push(await snap(page, `${prefix}jiehuo-omen`, width));
  // 起卦紀錄：存一筆、期間選「全部」（長內容組有舊版存的長標題紀錄），量三個篩選下拉和整列可以點的紀錄。
  // snap 打開過所有摺疊，紀錄這時是打開的，存了就會重畫清單
  await jh.getByRole('button', { name: '存到紀錄' }).click();
  await jh.getByRole('combobox', { name: '期間（篩選紀錄）' }).selectOption('all');
  await jh.locator('.log-item').first().waitFor();
  // 等存檔提示（3.5 秒）消失再量：量的是紀錄清單，不是暫時的提示（提示蓋在畫面最下面，會被當成焦點被蓋住）
  await page.waitForSelector('#toast', { state: 'hidden' });
  files.push(await snap(page, `${prefix}jiehuo-log`, width));
  await oracle(page, '配對');
  if (opts.people.length > 2) {
    await page.locator('#oracle-match .seg label', { hasText: '精準' }).click();
    await page.locator('#oracle-match select').nth(1).selectOption(opts.people[1].id);
  }
  await page.locator('#oracle-match').getByRole('button', { name: '開始配對' }).click();
  await page.waitForSelector('#oracle-match .match-result h2');
  files.push(await snap(page, `${prefix}match`, width));
  await oracle(page, '塔羅');
  if (opts.people.length > 2) {
    // 長內容組：五張牌、問感情，每張牌的解讀與整副牌分析最長
    // 長內容組：凱爾特十字十張牌（十字＋右側一柱的版面在 320 寬也要放得下）、問感情
    await page.locator('#oracle-tarot .seg label', { hasText: '感情' }).click();
    await page.locator('#oracle-tarot').getByRole('combobox', { name: '牌陣' }).selectOption('celtic');
  }
  await page.locator('#oracle-tarot').getByRole('button', { name: '洗牌並抽牌' }).click();
  await page.waitForSelector('#tarot-result .master-verdict');
  files.push(await snap(page, `${prefix}tarot`, width));
  await oracle(page, '樂透');
  await page.waitForSelector('#oracle-lotto .balls');
  files.push(await snap(page, `${prefix}lotto`, width));
  await ctx.close();
  // 正在看的人是長輩：工作頁的本事卡另外找一位大人量（見軍職那一步）
  if (elder) files.push(await abilityTour(browser, width, prefix, opts));
  return files;
}

/**
 * 正在看的人是學齡前的孩子（2027-01-02 起另一套講給照顧的大人聽的字，配對整個不算）：名字 20 字，量字最長的樣子。
 * 只走版面和大人不一樣的幾頁：運勢、綜合解讀、工作（沒有本事卡和時間軸）、開運佈置（多一行安全提醒）、配對（兩張說明卡）。
 * 第一位是自己（App 從自己開始配），第二位選孩子才會出現「不算配對」那張，標題是「我 × 20 字的名字」
 */
const KID = { id: `p-${hex(51)}`, name: LONG_PEOPLE[1].name, fullName: '司馬諸葛小芽', bloodType: 'A', birthOrder: 1, gender: '女', self: false, relation: 'child', createdAt: '2026-11-24T00:00:00.000Z', raw: { ...rawOf(0), year: 2026, month: 2, day: 10, knowTime: true, time: '10:00' } };
async function kidTour(browser, width, prefix) {
  const files = [];
  const { ctx, page } = await openApp(browser, width, { people: [ME, KID], activeIdx: 1, fixedTime: '2027-01-02T10:00:00+08:00' });
  await page.waitForSelector('#today-hero');
  await page.waitForSelector('#almanac .chip-row.yi .chip');
  await page.waitForSelector('#choose-day .heat');
  files.push(await snap(page, `${prefix}today`, width));
  await tab(page, 'destiny');
  await page.waitForSelector('#view-destiny details.area');
  files.push(await snap(page, `${prefix}reading`, width));
  await tool(page, 'career');
  await page.waitForSelector('#job-master .master-verdict');
  files.push(await snap(page, `${prefix}career`, width));
  await tool(page, 'fengshui');
  await page.waitForSelector('#view-destiny .luoshu');
  files.push(await snap(page, `${prefix}fengshui`, width));
  await oracle(page, '配對');
  await page.waitForSelector('#match-kid');
  await page.locator('#oracle-match .seg label', { hasText: '精準' }).click();
  await page.locator('#oracle-match').getByRole('combobox', { name: '第 2 位', exact: true }).selectOption(KID.id);
  await page.locator('#oracle-match').getByRole('button', { name: '開始配對' }).click();
  await page.waitForSelector('#match-minor');
  files.push(await snap(page, `${prefix}match`, width));
  await ctx.close();
  return files;
}

// 長內容組正在看的人（第 3 個）：有逐題答案的測驗（企業型都不喜歡、外向性正反題都選像我、情緒穩定都選中間）
// 和三件人生大事——綜合解讀的「測驗和命盤不一樣」、時辰對照的推測排序才有內容可以量
async function withQuizAndEvents(people) {
  const { QUESTIONS, scoreQuiz, itemsOf } = await import('../js/core/quiz.js');
  const answers = QUESTIONS.map(() => 4);
  for (const i of itemsOf('ri', 'E')) answers[i] = 1;
  for (const i of itemsOf('b5', 'E')) answers[i] = 5;
  for (const i of itemsOf('b5', 'S')) answers[i] = 3;
  const quiz = scoreQuiz(answers, '2027-12-01');
  return people.map((p, i) => (i === 2 ? { ...p, quiz, lifeEvents: [{ type: 'marry', year: 1988 }, { type: 'child', year: 1990 }, { type: 'job', year: 2000 }] } : p));
}

async function capture(browser, group) {
  const files = [];
  const LONG = await withQuizAndEvents(LONG_PEOPLE);
  if (group === 'standard') {
    for (const width of [320, 390]) {
      // 第一次使用（空白狀態）
      const { ctx, page } = await openApp(browser, width);
      files.push(await snap(page, 'empty-me', width));
      await tab(page, 'today');
      await page.waitForSelector('#view-today .card.feature h2');
      files.push(await snap(page, 'empty-today', width));
      await tab(page, 'destiny');
      files.push(await snap(page, 'empty-destiny', width));
      await ctx.close();
      files.push(...(await tour(browser, width, '', { people: [ME] })));
      files.push(...(await starTour(browser, width)));
    }
  } else if (group === 'long') {
    for (const width of [320, 390]) {
      files.push(...(await tour(browser, width, 'long-', { people: LONG, history: LONG_HISTORY, fixedTime: '2027-12-31T10:00:00+08:00', mockAi: true })));
      files.push(...(await kidTour(browser, width, 'long-kid-')));
    }
  } else if (group === 'wide') {
    files.push(...(await tour(browser, 1440, 'wide-', { people: LONG, history: LONG_HISTORY, fixedTime: '2027-12-31T10:00:00+08:00', mockAi: true })));
  } else {
    throw new Error(`不認得的組別「${group}」，請用 standard、long 或 wide`);
  }
  return files;
}

function audit(file) {
  const args = [path.join(SKILL, 'scripts', 'rendered_audit.py'), '--snapshot', file, '--waivers', WAIVERS];
  try {
    return { file, ok: true, text: execFileSync('python3', args, { encoding: 'utf8' }) };
  } catch (err) {
    return { file, ok: false, text: String(err.stdout || err.message) };
  }
}

async function waitForServer() {
  for (let i = 0; i < 50; i += 1) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch { /* 還沒啟動 */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`本機伺服器 ${BASE} 10 秒內沒有回應`);
}

(async () => {
  if (process.argv[2] === 'selftest') {
    const browser = await chromium.launch();
    try {
      await selftest(browser);
    } finally {
      await browser.close();
    }
    return;
  }
  const groups = process.argv[2] ? [process.argv[2]] : ['standard', 'long', 'wide'];
  mkdirSync(OUT, { recursive: true });
  const server = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs'), String(PORT)], { stdio: 'ignore' });
  let failed = 0;
  try {
    await waitForServer();
    const browser = await chromium.launch();
    try {
      // 先確認「被蓋住的細節」量得對：它只在出事時執行，壞了要在這裡就發現，不是等到真的紅燈才量不出東西
      await selftest(browser);
      for (const group of groups) {
        for (const file of await capture(browser, group)) {
          const r = audit(file);
          const first = r.text.split('\n')[0];
          console.log(`${r.ok ? '✓' : '✗'} ${path.basename(file)}  ${first.replace(/^design-qa rendered audit: /, '')}`);
          if (!r.ok) {
            failed += 1;
            console.log(r.text.split('\n').filter((l) => /^\[(BLOCKER|HIGH|WARN)\]|^ {4}/.test(l)).join('\n'));
          }
        }
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
  if (idClashes.length) {
    console.error(`\n量測代號重複 ${idClashes.length} 張（焦點結果會記到別的元素上）：替外層容器加 id，量測程式只往上找 4 層\n${idClashes.join('\n')}`);
  }
  if (failed || idClashes.length) {
    console.error(`\ndesign-qa：${failed} 張快照有問題、${idClashes.length} 張量測代號重複（細節見上方；快照在 test-results/design-qa/）`);
    process.exit(1);
  }
  console.log('\ndesign-qa：全部快照 CLEAN');
})().catch((err) => { console.error(err); process.exit(1); });
