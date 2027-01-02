// 離線快取：每一版的檔案在安裝時整批存進那一版的快取（名稱就是 VERSION），之後只從那份快取讀（秒開、沒網路也能用）。
// 快取裝好就不再改：以前「回快取的同時在背景抓網站上的新檔寫回去」，網站換版後舊版快取混進新檔，
// 開著的舊頁面載到新檔就壞（2026-12-08 使用者回報命盤顯示「Indirectly exported binding name … is not found」）。
// 新版靠 sw.js 內容改變（VERSION）觸發安裝；接手後頁面會重新載入（js/ui/update.js）。
// 每打開一次，程式的網址都不同（v/版本~打開的時間/js/…，見 shellResponse）：iPhone 的 Safari 重新載入時，上一頁預先載入
// （modulepreload）過的同網址程式會直接從記憶體拿、不經過 service worker，新版接手、重新載入後同一頁仍有四十個舊檔（2026-12-08 用 WebKit 實測）。
// 只帶版本不夠：同一版裡有一個預先載入的程式拿到壞的，重新載入幾次都是同一份壞的，只能叫人把 App 滑掉重開（2026-12-28 用 WebKit 實測）。
// 只處理同網域的 GET；AI Worker（跨網域）一律直接走網路，不快取。
// 發佈新版時 VERSION 要跟 js/version.js 的 APP_VER、version.json 一致（tests/pwa.test.js 會檢查），
// 舊快取會在新版啟用時清除。

const VERSION = '2026.12.18-95';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/app.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png',
  './vendor/astronomy.min.js',
  './vendor/lunar.js',
  './vendor/iztro.js',
  './vendor/shared-chunk.js',
  './js/app.js',
  './js/config.js',
  './js/version.js',
  './js/core/astro.js',
  './js/core/bazi.js',
  './js/core/calendar.js',
  './js/core/chenggu.js',
  './js/core/chenggu-master.js',
  './js/core/human-design.js',
  './js/core/ephem-fix.js',
  './js/core/hd-texts.js',
  './js/core/hd-master.js',
  './js/core/bodygraph.js',
  './js/core/maya.js',
  './js/core/memo.js',
  './js/core/maya-kin.js',
  './js/core/lifeline.js',
  './js/core/levels.js',
  './js/core/verdict.js',
  './js/core/verdict-span.js',
  './js/core/verdict-texts.js',
  './js/core/choose-days.js',
  './js/core/lifeline-texts.js',
  './js/core/warnings.js',
  './js/core/warnings-base.js',
  './js/core/warning-texts.js',
  './js/core/warning-focus.js',
  './js/core/shensha-rules.js',
  './js/core/ics.js',
  './js/core/reminders.js',
  './js/core/compass.js',
  './js/core/couple.js',
  './js/core/jobs.js',
  './js/core/career-sanitize.js',
  './js/core/career-ids.js',
  './js/core/work-fit.js',
  './js/core/occupations.js',
  './js/core/overview.js',
  './js/core/report.js',
  './js/core/pdf.js',
  './js/core/work-profile.js',
  './js/core/wages.js',
  './js/core/quiz-score.js',
  './js/core/quiz.js',
  './js/core/quiz-life.js',
  './js/core/hour-windows.js',
  './js/core/hours-master.js',
  './js/core/hours.js',
  './js/core/trait-check.js',
  './js/core/synthesis.js', './js/core/system-roles.js',
  './js/core/glossary.js',
  './js/core/topics.js',
  './js/core/topics-texts.js',
  './js/core/hour-guess.js',
  './js/core/quiz-audit.js',
  './js/core/synthesis-texts.js',
  './js/core/maya-master.js',
  './js/core/schools.js',
  './js/core/chart-settings.js',
  './js/core/master-texts.js',
  './js/core/today-master.js',
  './js/core/people-texts.js',
  './js/core/people-need.js',
  './js/core/person-card.js',
  './js/core/sky.js',
  './js/core/palm-lines.js',
  './js/core/emerging.js',
  './js/core/ziwei-summary.js',
  './js/core/speech.js',
  './js/ui/speak.js',
  './js/ui/ics-export.js',
  './js/ui/compass-live.js',
  './js/ui/master.js',
  './js/ui/glossary-ui.js',
  './js/ui/you-watch.js',
  './js/core/you-name.js',
  './js/ui/shishen-chart.js',
  './js/ui/illustration.js',
  './js/ui/illos/money.js',
  './js/ui/illos/love.js',
  './js/ui/illos/helpers.js',
  './js/ui/illos/home.js',
  './js/ui/illos/study.js',
  './js/ui/illos/health.js',
  './js/ui/illos/welcome.js',
  './js/ui/illos/tarot.js',
  './js/ui/illos/records.js',
  './vendor/hairline/kernel.js',
  './js/ui/jump-nav.js',
  './js/ui/in-place.js',
  './js/ui/fold.js',
  './js/ui/story.js',
  './js/ui/scroll-to.js',
  './js/core/find-index.js',
  './js/ui/orientation.js',
  './js/ui/ar-sky.js',
  './js/ui/backup-io.js',
  './js/ui/hand-detect.js',
  './js/core/maya-texts.js',
  './js/core/privacy.js',
  './js/core/numerology.js',
  './js/core/records.js',
  './js/core/ziwei.js',
  './js/core/ziwei-flow.js',
  './js/core/name.js',
  './js/core/name-master.js',
  './js/core/name-texts.js',
  './js/core/zhuyin.js',
  './js/core/kangxi-data.js',
  './js/core/timing.js',
  './js/core/windfall.js',
  './js/core/lotto-master.js',
  './js/core/reading.js',
  './js/core/reading-texts.js',
  './js/core/daily.js',
  './js/core/blood.js',
  './js/core/blood-master.js',
  './js/core/career.js',
  './js/core/age.js',
  './js/core/life-stage.js',
  './js/core/master-basis.js',
  './js/core/master-pick.js',
  './js/core/birth-variants.js',
  './js/core/fengshui.js',
  './js/core/year-parts.js',
  './js/core/sides.js',
  './js/core/year-sha.js',
  './js/core/xuankong.js',
  './js/core/qimen.js',
  './js/core/qimen-texts.js',
  './js/core/qimen-master.js',
  './js/core/fengshui-fix.js',
  './js/core/geju.js',
  './js/core/tiaohou.js',
  './js/core/ys-methods.js',
  './js/core/ziwei-pattern.js',
  './js/core/tarot-reading.js', './js/core/tarot-say.js', './js/core/tarot-master.js',
  './js/core/palm.js',
  './js/core/palm-fields.js',
  './js/core/today-story.js',
  './js/core/sky-day.js',
  './js/core/span-story.js',
  './js/core/span-cells.js',
  './js/core/timing-life.js',
  './js/core/undo.js',
  './js/core/palm-texts.js',
  './js/core/tarot-deck.js',
  './js/core/zip.js',
  './js/core/unzip.js',
  './js/core/backup.js',
  './js/core/family.js',
  './js/core/family-master.js',
  './js/core/iching.js',
  './js/core/iching-hexagram.js',
  './js/core/iching-coins.js',
  './js/core/iching-interpret.js',
  './js/core/iching-log.js',
  './js/core/iching-zhouyi-data.js',
  './js/core/iching-plain.js',
  './js/core/liuyao.js',
  './js/core/iching-texts.js',
  './js/core/jiehuo.js',
  './js/core/jiehuo-story.js',
  './js/core/date.js',
  './js/core/date-rules.js',
  './js/core/day-check.js',
  './js/core/day-log.js',
  './js/core/natal.js',
  './js/core/natal-transits.js',
  './js/core/cross-analysis.js',
  './js/core/solar-return.js',
  './js/core/solar-return-texts.js',
  './js/core/cross-texts.js',
  './js/core/sources.js',
  './js/core/contract.js',
  './js/core/span.js',
  './js/core/data-gap.js',
  './js/core/places.js',
  './js/core/synastry.js',
  './js/core/tarot.js',
  './js/core/tz.js',
  './js/core/zodiac.js',
  './js/core/zh.js',
  './js/core/zh-data.js',
  './js/ui/ai.js',
  './js/ui/birthform.js',
  './js/ui/dom.js',
  './js/ui/charts.js',
  './js/ui/svg-fit.js',
  './js/ui/palm-chart.js',
  './js/ui/palm-photo.js',
  './js/ui/maya-glyphs.js',
  './js/ui/tarot-art.js',
  './js/ui/tarot-ritual.js',
  './css/tarot-ritual.css',
  './js/ui/reveal.js',
  './js/ui/coin-shell.js',
  './css/coin-shell.css',
  './css/jiehuo.css',
  './js/ui/bodygraph.js',
  './js/ui/bodygraph-poster.js',
  './css/bodygraph.css',
  './js/ui/lazy-style.js',
  './js/core/toss-path.js',
  './js/ui/ritual-layer.js',
  './js/ui/lotto-ritual.js',
  './css/lotto-ritual.css',
  './js/core/star-fall.js',
  './js/core/fate-thread.js',
  './js/core/shake.js',
  './js/ui/deck-store.js',
  './js/ui/palette.js',
  './css/ar-sky.css',
  './js/ui/overview-poster.js',
  './js/ui/report-pdf.js',
  './js/ui/poster.js',
  './js/ui/records-store.js',
  './js/ui/storage.js',
  './js/ui/update.js',
  './js/ui/stale-module.js',
  './js/ui/motion.js',
  './js/ui/icons.js',
  './js/ui/widgets.js',
  './js/ui/parts.js',
  './js/ui/verdict-card.js',
  './js/views/destiny.js',
  './js/views/chart-settings.js',
  './js/views/ys-card.js',
  './js/views/match.js',
  './js/views/me.js',
  './js/views/tarot.js',
  './js/views/day-check-card.js',
  './js/views/day-log-card.js',
  './js/views/today.js',
  './js/views/day-panel.js',
  './js/views/span-panel.js',
  './js/views/process-cards.js',
  './js/views/pick-day.js',
  './js/views/today-process.js',
  './js/views/oracle.js',
  './js/views/overview.js',
  './js/views/report.js',
  './js/views/jiehuo.js',
  './js/views/jiehuo-log.js',
  './js/views/profile.js',
  './js/views/tool-blood.js',
  './js/views/tool-chenggu.js',
  './js/views/tool-human-design.js',
  './js/views/tool-name.js',
  './js/views/tool-palm.js',
  './js/views/tool-career.js',
  './js/views/career-of.js',
  './js/views/tool-hours.js',
  './js/views/tool-topics.js',
  './js/views/tool-cross.js',
  './js/views/solar-return-card.js',
  './js/views/job-picker.js',
  './js/views/multi-picker.js',
  './js/views/quiz-card.js',
  './js/views/quiz-edit.js',
  './js/views/tool-fengshui.js',
  './js/views/tool-qimen.js',
  './js/views/tool-family.js',
  './js/views/tool-people.js',
  './js/views/person-card.js',
  './js/views/lotto.js',
];

// version.json 用來偵測新版，必須每次都問伺服器，不能被快取住
const NETWORK_ONLY = ['version.json'];

// 行事曆檔：頁面在手機上產生後放進這個快取（js/ui/ics-export.js），這裡用 text/calendar 回給瀏覽器，
// iPhone 的 Safari 才會問要不要加入行事曆。換版時不能清掉；一律不連網路（伺服器上沒有這個檔，內容只在手機上）。
const ICS_CACHE = 'star-ics';
const ICS_PATH = '/cal/reminders.ics';
// 掌紋自動定位的辨識模型與程式（vendor/mediapipe，約 22MB）：不放進上面的預先快取（每個人安裝都要多抓 22MB），
// 按了才下載，存進這個獨立快取，App 換版也不重抓；MediaPipe 換版本時改這個名稱，舊的會在啟用時清掉。
const MP_CACHE = 'star-mediapipe-1.2.2';
const MP_DIR = '/vendor/mediapipe/';
const icsMissing = () => new Response(
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<meta name="robots" content="noindex, nofollow"><title>行事曆提醒</title>'
  + '<p style="font:17px/1.6 system-ui,sans-serif;padding:24px">提醒檔已經過期了。請回到 App 的「人生時間軸」，再按一次「加到行事曆」。</p>'
  + '<p style="font:17px/1.6 system-ui,sans-serif;padding:0 24px"><a href="../">回到 App</a></p>',
  { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } },
);

// 帶版本的程式網址放在這個資料夾底下：網站上沒有這個資料夾，只有 service worker 認得（對應回快取裡的檔案）
const VDIR = 'v/';

/** 帶版本的網址 → 快取裡的真正路徑：/star/v/2026.12.08-4~mfx3k2a1/js/app.js → /star/js/app.js；不是帶版本的網址就原樣回傳 */
function realPath(pathname, scopePath) {
  const prefix = `${scopePath}${VDIR}`;
  if (!pathname.startsWith(prefix)) return pathname;
  const rest = pathname.slice(prefix.length);
  const slash = rest.indexOf('/');
  return slash > 0 ? scopePath + rest.slice(slash + 1) : pathname;
}

/**
 * 離線快取裡的 index.html，程式和樣式的網址前面加上這一次的資料夾（js/app.js → v/資料夾/js/app.js）。
 * 模組裡的 import 都是相對路徑，會跟著進同一個資料夾，所以整頁的程式網址都帶版本，舊版的不可能被拿來用。
 * 只改 service worker 回的這份：第一次打開（還沒有 service worker）用網站上的原檔、原本的網址。
 */
function versionShell(html, folder) {
  return html.replace(/(<(?:script|link)\b[^>]*?\s(?:src|href)=")((?:js|css|vendor)\/)/g, `$1${VDIR}${folder}/$2`);
}

/**
 * 回給瀏覽器的 index.html（帶版本的網址）。新建一個回應：快取裡的標頭可能寫著 gzip，內容其實已經解開了。
 * 資料夾除了版本還帶打開的時間：每次打開、重新載入都重新跟 service worker 要，拿到過一次壞的，重新載入一次就好。
 */
async function shellResponse(res) {
  const html = versionShell(await res.text(), `${VERSION}~${Date.now().toString(36)}`);
  return new Response(html, { status: res.status, statusText: res.statusText, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
const isHtml = (res) => (res.headers.get('content-type') || '').includes('text/html');

/**
 * 帶版本的請求，用「請求的網址」回應（新建一個回應，內容一樣）。瀏覽器照回應的網址算模組裡的相對 import：
 * 直接回快取裡那份（網址是 js/app.js），app.js 的 import 就算回沒帶版本的舊網址，又拿到記憶體裡的舊檔
 * （2026-12-08 WebKit 實測：只改 index.html 不夠，113 個程式裡還有 60 個是舊網址）。
 */
function asRequested(res) {
  const headers = new Headers(res.headers);
  // 內容已經解開了：留著 gzip、長度標頭，瀏覽器可能當成還沒解開
  headers.delete('content-encoding');
  headers.delete('content-length');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then(async (cache) => {
        // cache: 'reload' 跳過瀏覽器 HTTP 快取（GitHub Pages 會快取 10 分鐘），確保存進來的是新版檔案
        await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
        // 網站部署到一半（或 CDN 還有舊檔）時，抓到的 version.js 可能不是這一版：這份快取會新舊混在一起，不能裝。
        // 讓這次安裝失敗、留在目前的版本，瀏覽器下次檢查再裝。
        // 引號兩種都認：上線的檔案去掉了註解和空白（scripts/build-site.mjs），字串的單引號會變成雙引號，
        // 只認單引號的話每一次安裝都會失敗，手機永遠停在舊版，而且沒有任何錯誤訊息。
        const ver = await cache.match('./js/version.js');
        const text = ver ? await ver.text() : '';
        if (!text.includes(`'${VERSION}'`) && !text.includes(`"${VERSION}"`)) {
          await caches.delete(VERSION);
          throw new Error(`js/version.js 不是 ${VERSION}，這次不安裝`);
        }
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== ICS_CACHE && k !== MP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const asked = event.request;
  if (asked.method !== 'GET') return;
  const url = new URL(asked.url);
  if (url.origin !== self.location.origin) return;
  const path = realPath(url.pathname, new URL(self.registration.scope).pathname);
  // 帶版本的網址改成真正的檔案網址再查快取、上網抓（網站上沒有 v/ 資料夾），回應時再換回請求的網址（asRequested）。
  // 帶版本的只有程式和樣式，不會是頁面本身（navigate），所以換成一般請求沒關係。
  const versioned = path !== url.pathname;
  const req = versioned ? new Request(new URL(path + url.search, url.origin).href) : asked;
  const reply = (res) => (versioned && res ? asRequested(res) : res);
  if (NETWORK_ONLY.some((name) => path.endsWith(`/${name}`))) return;
  if (path.includes(MP_DIR)) {
    event.respondWith(caches.open(MP_CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return reply(hit);
      const res = await fetch(req); // guardrails: ignore（同網域靜態檔，失敗時頁面會說明並讓使用者手動點）
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return reply(res);
    }));
    return;
  }
  if (path.endsWith(ICS_PATH)) {
    event.respondWith(caches.open(ICS_CACHE).then((c) => c.match(req, { ignoreSearch: true })).then((res) => res || icsMissing()));
    return;
  }

  // 這一版的檔案只從這一版的快取拿，不在背景更新（理由見檔案開頭）。
  // 快取裡沒有的才走網路，而且不寫進這一版的快取：網站上的可能已經是下一版，寫進來就新舊混在一起。
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return req.mode === 'navigate' && isHtml(cached) ? shellResponse(cached) : reply(cached);
      // 失敗不重試：離線時重試只會拖慢回應，下面改回離線說明
      const network = fetch(req) // guardrails: ignore（同網域靜態檔，快取優先，不需退避）
        .catch(() => null);
      const res = await network;
      if (res) return reply(res);
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shellResponse(shell);
      }
      return new Response('離線中，且此檔案尚未快取。請連上網路後重新開啟。', {
        status: 503,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }),
  );
});
