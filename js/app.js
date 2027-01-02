// 主程式：分頁切換、名單／紀錄狀態、提示訊息與分享面板。
// 四個分頁：運勢（預設）、命盤、占卜、我的。命盤、占卜第一次打開才載入，讓開 App 更快。

import { $, clear, h, fill } from './ui/dom.js';
import { load, save } from './ui/storage.js';
import { readRaw } from './ui/birthform.js';
import { buildNatal } from './core/natal.js';
import { anonymizeSpec, namesOf } from './core/privacy.js';
import * as store from './ui/records-store.js';
import { mountMe } from './views/me.js';
import { mountToday } from './views/today.js';
import { startUpdateWatcher, watchControllerChange } from './ui/update.js';
import { failureText, staleKind } from './ui/stale-module.js';
import { APP_VER } from './version.js';
import { enterView, applyMotion, settle, motionPolicy, whenQuiet, watchJank } from './ui/motion.js';
import { openProcesses, reloadCard } from './ui/fold.js';
import { zoneToday, DEFAULT_TZ } from './core/tz.js';
import { applyHourGuess } from './core/hour-windows.js';
import { lifeAt } from './core/life-stage.js';
import { callOf } from './core/you-name.js';
import { watchGlossary } from './ui/glossary-ui.js';
import { watchYou } from './ui/you-watch.js';
import { mountToTop } from './ui/jump-nav.js';

const VIEWS = ['today', 'destiny', 'oracle', 'me'];
const TITLES = { today: '運勢', destiny: '命盤', oracle: '占卜', me: '我的' };
// 第一次打開才載入的分頁
const LAZY = {
  destiny: () => import('./views/destiny.js').then((m) => m.mountDestiny),
  oracle: () => import('./views/oracle.js').then((m) => m.mountOracle),
};
const viewApis = {};

let state = store.loadAll();
// 不經過各頁重畫的設定：動畫強度（掛在 <html>）、推算過程要不要直接打開
function applySettings() {
  applyMotion(state.settings.motion);
  openProcesses(state.settings.openProcess);
}
applySettings();
// App 進背景（切到別的 App、鎖螢幕）：CSS 動畫全部原地暫停（星空閃爍、脈動點、儀式），回來接著播（app.css 的 data-hidden）
document.addEventListener('visibilitychange', () => document.documentElement.toggleAttribute('data-hidden', document.hidden));
const natalCache = new Map();
const profileListeners = [];
// 目前顯示的分頁（頁首的切換人、go() 都要看；放在最前面，載入時就呼叫也不會碰到還沒宣告的 let）
let current = null;
const historyListeners = [];

// ── 提示訊息。acts：[[按鈕的字, 按了做什麼], …]，有按鈕的等人按，不會自己消失
let toastTimer = null;
function toast(message, acts) {
  const el = $('#toast');
  const hide = () => { el.hidden = true; };
  fill(el, message, acts ? h('div', { class: 'toast-acts' }, acts.map(([text, run]) => h('button', { type: 'button', class: 'btn small', text, onclick: () => { hide(); if (run) run(); } }))) : null);
  el.hidden = false;
  clearTimeout(toastTimer);
  if (!acts) toastTimer = setTimeout(hide, 3500);
}

// ── 分享面板
const sheetEl = $('#sheet');
let onSheetClose = null;
let sheetOpener = null;
const sheet = {
  body: $('#sheet-body'),
  /** title：面板標題（同時是對話框的名稱）；以前寫死「分享圖卡」，羅盤、下載檔案也顯示成分享圖卡 */
  open(onClose, title = '分享圖卡') {
    onSheetClose = onClose;
    sheetOpener = document.activeElement;
    $('#sheet-title').textContent = title;
    sheetEl.setAttribute('aria-label', title);
    sheetEl.hidden = false;
    $('#sheet-close').focus();
  },
  close() {
    sheetEl.hidden = true;
    onSheetClose?.();
    onSheetClose = null;
    // 關掉後焦點回到剛才按的按鈕，鍵盤、螢幕閱讀器使用者才不會被丟回頁首
    if (sheetOpener && sheetOpener.isConnected) sheetOpener.focus({ preventScroll: true });
    sheetOpener = null;
  },
};
$('#sheet-close').addEventListener('click', () => sheet.close());
sheetEl.addEventListener('click', (e) => {
  if (e.target === sheetEl) sheet.close();
});
// 對話框慣例：Esc 關閉（外接鍵盤、電腦上用）
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !sheetEl.hidden) sheet.close();
});

// ── 狀態
/**
 * 排盤用的出生資料。沒有出生時間、但採用了推測的時辰（person.hourGuess）時，用那個時辰排盤並標 timeGuess；
 * guess:false 拿原本沒有時間的資料（時辰對照、推測時辰本身要用）。
 */
function inputOf(person, { guess = true } = {}) {
  const r = person ? readRaw(person.raw) : { ok: false };
  if (!r.ok) return null;
  // 改選的取用神（ys-methods.js）、生肖從哪天換（排盤設定）跟著出生資料走：每一頁排出來的八字、講的生肖才是同一種
  // （取用神由 buildBazi 對四柱，生日改過就不套）
  const own = { animalYear: state.settings.animalYear, ...(person.ys ? { ys: person.ys } : {}) };
  if (!guess || !person.hourGuess || person.raw.knowTime) return { ...r.value, ...own };
  // 沒填時間時 readRaw 不給出生地和時區：借一個時間讀出來，日期還是用原本的（晚子時、日光節約的換日由 applyHourGuess 處理）
  const placed = readRaw({ ...person.raw, knowTime: true, time: '12:00' });
  const base = { ...(placed.ok ? { ...placed.value, date: r.value.date, time: null } : r.value), ...own };
  return applyHourGuess(base, person.hourGuess);
}

function natalOf(person) {
  if (!person) return null;
  const key = `${person.id}|${JSON.stringify(person.raw)}|${person.hourGuess && !person.raw.knowTime ? person.hourGuess.slot : ''}`;
  if (!natalCache.has(key)) {
    const input = inputOf(person);
    const n = input ? buildNatal(input) : null;
    natalCache.set(key, n && n.ok ? n : null);
  }
  return natalCache.get(key);
}

function activePerson() {
  return state.people.find((p) => p.id === state.settings.activeId) || null;
}

const lifeOf = (p) => lifeAt(inputOf(p)?.date.y, zoneToday(DEFAULT_TZ).y);

// 怎麼叫這一位（core/you-name.js）。看今年幾歲要先讀生日，而畫面每變一批就問一次：同一筆資料只算一次
const calls = new WeakMap();
function callOfPerson(p) {
  if (!p) return '你';
  if (!calls.has(p)) calls.set(p, callOf(p, p.self ? lifeOf(p) : null));
  return calls.get(p);
}

// 頁首的「目前查看的人」：每一頁同一個位置，改的是全域的 activeId，運勢、命盤、占卜一起換。
// 之前命盤有自己的「看誰」，只換命盤一頁，回到運勢還是原本的人。2 人以上才出現；「我的」頁有自己的切換，不重複放。
function paintWho() {
  const sel = $('#who');
  const show = state.people.length >= 2 && current !== 'me';
  sel.hidden = !show;
  if (!show) return;
  fill(sel, ...state.people.map((p) => h('option', { value: p.id, text: p.self ? `${p.name}（我）` : p.name })));
  sel.value = activePerson()?.id || state.people[0].id;
}

/** 存進手機並通知各頁；回傳有沒有存成功（喜好筆記要在卡片上講清楚沒存到，不能只靠一閃而過的提示） */
function commit(kind) {
  const ok = store.persist(state);
  if (!ok) toast('手機儲存空間不足或被瀏覽器封鎖，資料沒有存成功。請先匯出備份。');
  if (kind === 'profile' || kind === 'all') {
    natalCache.clear();
    paintWho();
    tell(profileListeners);
  }
  if (kind === 'history' || kind === 'all') tell(historyListeners);
  return ok;
}

/** 通知各頁重畫。一頁出錯不連累後面的頁（以前後面的頁會停在上一個人）；錯誤照樣丟出去，不吞掉 */
function tell(listeners) {
  for (const fn of listeners) {
    try {
      fn();
    } catch (err) {
      queueMicrotask(() => { throw err; });
    }
  }
}

// ── 分頁
const mounted = new Set();
const seenViews = new Set();
async function ensureMounted(view) {
  if (mounted.has(view)) return viewApis[view];
  mounted.add(view);
  const el = $(`#view-${view}`);
  if (LAZY[view]) {
    // 骨架（卡片形狀＋閃光）代替一行「載入中…」：版面先出來，載好換成真的卡片時不會從一行字跳成一整頁。
    // 讀螢幕軟體念的還是「載入中…」（藏起來的字），分頁標成忙碌中
    el.setAttribute('aria-busy', 'true');
    fill(el, h('p', { class: 'visually-hidden', text: '載入中…' }),
      h('section', { class: 'card', 'aria-hidden': 'true' }, h('div', { class: 'skeleton', style: { height: '96px' } }), h('div', { class: 'skeleton', style: { width: '60%' } })),
      h('section', { class: 'card', 'aria-hidden': 'true' }, h('div', { class: 'skeleton', style: { height: '64px' } })));
    try {
      const mount = await LAZY[view]();
      clear(el);
      el.removeAttribute('aria-busy');
      viewApis[view] = mount(el, ctx) || {};
    } catch (err) {
      el.removeAttribute('aria-busy');
      mounted.delete(view);
      // 新舊版檔案混在一起（換版到一半）：先自動重新載入一次；真的下載不到才請人檢查網路
      const card = reloadCard(err, '這一頁');
      if (card) fill(el, card);
    }
  }
  return viewApis[view];
}

async function go(view, opts) {
  if (!VIEWS.includes(view)) view = state.people.length ? 'today' : 'me';
  const changed = view !== current;
  current = view;
  VIEWS.forEach((v, i) => {
    $(`#view-${v}`).hidden = v !== view;
    const tab = $(`.tabbar [data-view="${v}"]`);
    if (v === view) {
      tab.setAttribute('aria-current', 'page');
      $('.tabbar').style.setProperty('--tab', String(i));
    } else tab.removeAttribute('aria-current');
  });
  $('#page-title').textContent = TITLES[view];
  $('#page-sub').textContent = view === 'today' ? todayLabel() : '';
  document.body.dataset.view = view;
  paintWho();
  save('view', view);
  window.scrollTo(0, 0);
  if (changed) {
    const el = $(`#view-${view}`);
    enterView(el);
    // 回到看過的分頁：分頁從 hidden 回來，瀏覽器會把每張卡的進場動畫從頭再播，等於每切一次分頁整頁卡片重新浮上來。
    // 只留分頁自己的滑入，卡片直接停在最後一格（第一次打開還是照常一張張浮上來）
    if (seenViews.has(view)) settle(el);
    seenViews.add(view);
  }
  const api = await ensureMounted(view);
  if (opts && api && api.open) api.open(opts);
}
document.querySelectorAll('.tabbar [data-view]').forEach((btn) => btn.addEventListener('click', () => go(btn.dataset.view)));
$('#who').addEventListener('change', (e) => ctx.setActive(e.target.value));

// 頁首日期和「運勢」內容用同一個時區（台灣）：用手機本地時間的話，人在國外時頁首和內容會差一天
function todayLabel() {
  const t = zoneToday(DEFAULT_TZ);
  return `${t.m}/${t.d}（${'日一二三四五六'[new Date(Date.UTC(t.y, t.m - 1, t.d)).getUTCDay()]}）`;
}

const ctx = {
  getPeople: () => state.people,
  getActive: activePerson,
  getNatal: () => natalOf(activePerson()),
  natalOf,
  inputOf,
  callOf: callOfPerson,
  // 在別人那一頁提到這一位：寫存的名字。小小孩的名字還是預設的「我」就寫「孩子」：看畫面的是媽媽，「媽媽和我最要磨合」會讀成她和自己
  nameOf: (p) => (callOfPerson(p) === '孩子' ? '孩子' : p.name),
  getSettings: () => state.settings,
  saveSettings(patch) {
    state = { ...state, settings: { ...state.settings, ...patch } };
    applySettings();
    commit('profile');
  },
  savePerson(person, { activate = false } = {}) {
    const r = store.upsertPerson(state, person);
    if (!r.ok) return r;
    state = r.state;
    if (activate || !state.settings.activeId) state = { ...state, settings: { ...state.settings, activeId: r.person.id } };
    commit('profile');
    navigator.storage?.persist?.().catch(() => {});
    return r;
  },
  /**
   * 喜好筆記（每個人的卡片 #284）：只寫進手機、不叫各頁重畫。筆記不影響任何計算，
   * 走 savePerson 會讓運勢、命盤這些頁全部重算，打開中的卡片也會被重畫、捲動位置跳掉
   */
  saveNote(id, note) {
    const p = state.people.find((x) => x.id === id);
    if (!p) return { ok: false, error: '找不到這個人：可能剛被刪除，重新整理再試一次' };
    const r = store.upsertPerson(state, { ...p, note });
    if (!r.ok) return r;
    state = r.state;
    if (!commit('note')) return { ok: false, error: '手機儲存空間不足或被瀏覽器封鎖：先匯出備份，清出空間再存一次。' };
    return r;
  },
  deletePerson(id) {
    state = store.deletePerson(state, id);
    commit('all');
  },
  setActive(id) {
    if (!state.people.some((p) => p.id === id)) return;
    state = { ...state, settings: { ...state.settings, activeId: id } };
    commit('profile');
  },
  getUnread: store.unreadNames,
  dropUnread() {
    store.dropUnread();
    commit('profile');
  },
  getHistory: () => state.history,
  addHistory(entry) {
    state = store.appendHistory(state, { personId: state.settings.activeId, ...entry });
    commit('history');
  },
  deleteHistory(id) {
    state = { ...state, history: state.history.filter((h) => h.id !== id) };
    commit('history');
  },
  clearHistory() {
    state = { ...state, history: [] };
    commit('history');
  },
  /**
   * 匯入備份：整份寫進手機才換畫面。寫不進去（空間不足、瀏覽器擋下）就把原本的寫回去，畫面不換——
   * 不能只換畫面、手機裡卻沒存到，下次打開資料就不見（舊版會先說「已匯入」再跳「沒有存成功」）。
   * restored：原本的資料有沒有寫回去成功（失敗代表手機裡的資料可能一半新一半舊，要請使用者再匯入一次）。
   */
  applyImport(next) {
    if (!store.persist(next)) return { ok: false, restored: store.persist(state) };
    state = next;
    applySettings();
    commit('all');
    return { ok: true };
  },
  wipeAll() {
    state = store.wipeAll();
    applySettings();
    // 自訂牌組的圖在 IndexedDB，也要一起清掉（「清除這支手機上的全部資料」不能漏）
    import('./ui/deck-store.js').then((m) => m.clearDeck()).catch(() => {});
    commit('all');
    go('me');
  },
  onProfile(fn) {
    profileListeners.push(fn);
  },
  onHistory(fn) {
    historyListeners.push(fn);
  },
  go,
  toast,
  sheet,
  share(spec, filename, more) {
    // 匿名版要藏的名字：名單上每個人的暱稱、本名、藝名（配對、家人的圖卡會出現別人的名字）
    const kids = namesOf(state.people.filter((p) => lifeOf(p) === 'tot')).flat();
    const anonymize = (s) => anonymizeSpec(s, namesOf(state.people), kids);
    // 圖卡程式按了分享才載入：第一次打開的下載量預算（360KB）只剩 1KB 多，不放進一開始就下載的檔案（2026-12-15）。
    // 換版途中新舊檔案混用時照全 App 的做法自動重載一次（failureText），沒網路就說要確認網路
    return import('./ui/poster.js')
      .then(({ sharePoster }) => sharePoster(spec, { filename, sheet, anonymize, notify: toast, ...more }))
      .catch((err) => {
        // 不顯示 err.message：瀏覽器交不出圖（記憶體不夠）時只有「圖片產生失敗」，程式出錯時是一串英文，都沒說能怎麼辦
        const text = failureText(err, `${more?.pdf ? '報告沒有排出來' : '圖沒有畫出來'}：再按一次；一直不行，把 App 從多工畫面往上滑掉再打開。`, { net: '圖卡的程式下載不到：確認網路後再按一次分享。' });
        if (text) toast(text);
      });
  },
};

// 主畫面圖示與名稱是 iPhone 加入當下的快照、頁首顯示分頁名，使用者在 App 裡看不出有沒有更新到最新版；
// 每頁底部寫出正在跑的版本，和線上 version.json 一樣就代表已同步（只讀本機常數，不連網）
$('#app-ver').textContent = `星命玄境　版本 ${APP_VER}`;
// 每張卡用到的術語自動列出白話（要在畫第一張卡之前就開始盯）
watchGlossary($('#main'));
// 看別人的盤時，運勢、命盤畫面上的「你」換成對方的名字（ui/you-watch.js）；占卜（樂透除外）、我的講的是看的人，不換。
// 被看的是誰和各分頁一樣：運勢看頁首選的人，命盤沒選人時看名單第一個
watchYou($('#view-today'), () => callOfPerson(activePerson()));
watchYou($('#view-destiny'), () => callOfPerson(activePerson() || state.people[0]));
// 往下滑超過兩屏才出現的「回到頂端」（長頁面，第二次介面健檢 P5-1）
mountToTop();
// 一頁一頁接錯誤：以前「我的」算錯，接在後面的運勢和整個 App 都跟著空白
for (const [v, mount] of [['me', mountMe], ['today', mountToday]]) {
  mounted.add(v);
  try {
    viewApis[v] = mount($(`#view-${v}`), ctx);
  } catch (err) {
    const card = reloadCard(err, '這一頁');
    if (card) fill($(`#view-${v}`), card);
  }
}

// 有資料就打開上次看的分頁（預設「運勢」）；沒有就先填生日
const lastView = load('view');
go(state.people.length ? (VIEWS.includes(lastView) && lastView !== 'me' ? lastView : 'today') : 'me');

// 動畫一直掉格的手機：問一次要不要改成輕量（只問、不自己改；問過就記在手機裡，不再問）。
// 等排盤、畫卡片忙完才開始量：剛打開那一陣子每支手機都會卡一下，那不是動畫跑不動
if (motionPolicy() === 'full' && !load('motionAsked')) {
  whenQuiet(() => watchJank(() => {
    save('motionAsked', true);
    toast('動畫在這支手機上有點卡，要改成輕量嗎？之後可以在「我的」的「顯示與動畫」改回來。', [['改成輕量', () => ctx.saveSettings({ motion: 'lite' })], ['維持原樣']]);
  }));
}

// 各分頁裡沒有自己接錯誤的延後載入（import()）：新舊版檔案混在一起時一樣先自動重新載入一次，不讓畫面卡在載入中
window.addEventListener('unhandledrejection', (e) => {
  // 只管新舊版混在一起；下載不到（多半是沒網路）重載也沒用，照瀏覽器原本的處理
  if (staleKind(e.reason) !== 'link') return;
  e.preventDefault();
  const text = failureText(e.reason, null);
  if (text) toast(text);
});

// 離線快取（只在 https 或 localhost 註冊）＋偵測新版自動更新
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  // 新版 service worker 接手就重新載入：開 App 就掛上（瀏覽器自己檢查到新版也會接手，不會經過下面的版本檢查）
  watchControllerChange();
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    startUpdateWatcher({ onUpdating: () => toast('發現新版本，更新中…') });
  });
}
