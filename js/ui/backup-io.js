// 「我的 → 備份與隱私」的匯出、匯入（打開那一段才載入，不算進第一次開啟的下載量）。
// 規則、文字、計數都在 js/core/backup.js（可在 Node 測）；這裡只管畫面和寫進手機。
// 匯入的順序：先看檔（裡面有什麼、按下去會怎樣）→ 使用者選合併或全部取代 → 寫名單、紀錄、設定（寫不進去就還原，什麼都不改）
// → 寫各工具的選擇（逐項檢查有沒有存成功）→ 牌圖一張一張存 → 結果面板列出匯入、略過、沒存成功的數量和名字。
// 結果放在面板（不放在這一段裡）：寫進名單會讓「我的」整頁重畫，放在這一段裡的結果會跟著消失。

import { h, fill } from './dom.js';
import { load, save } from './storage.js';
import { shareFile } from './poster.js';
import { APP_VER } from '../version.js';
import * as B from '../core/backup.js';

const pad = (n) => String(n).padStart(2, '0');
// 檔名帶到分鐘：同一天匯出兩次，「檔案」App 不會把第二個改名成「… 2.json」讓人分不清哪個新
const stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const sizeText = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`);
const NO_SPACE = '手機的儲存空間不足（或瀏覽器擋下寫入），這次什麼都沒有匯入，手機上原本的資料沒有變。請先刪掉一些查詢紀錄、或清出手機空間，再匯入一次。';
const HALF_DONE = '手機的儲存空間不足，匯入只完成一部分，手機上的資料可能不完整。請先清出手機空間，再用同一個備份檔按「全部取代」匯入一次。';
const UNEXPECTED = '讀檔時出了問題，手機上的資料沒有改。請再試一次；一直不行請把 App 從多工畫面往上滑掉再打開。';
// 寫到一半出錯：不知道寫進去多少，不能說「沒有改」
const UNEXPECTED_RUN = '匯入時出了問題。請把 App 從多工畫面往上滑掉再打開，看名單和紀錄是否完整；不完整就用同一個備份檔再匯入一次。';

/** 匯出備份檔：名單、紀錄、設定、各工具的選擇。交出去之前自己讀一次，讀不回來的筆數要講 */
export async function exportBackup(ctx) {
  const state = { people: ctx.getPeople(), history: ctx.getHistory(), settings: ctx.getSettings(), prefs: B.collectPrefs(load) };
  const out = B.backupText(state, { appVer: APP_VER });
  const lost = out.lost.people + out.lost.history;
  const warn = lost ? `注意：手機上有 ${lost} 筆資料格式不對，沒有放進備份檔。` : '';
  const hint = `${warn}名單 ${state.people.length - out.lost.people} 人、紀錄 ${state.history.length - out.lost.history} 筆、工具設定 ${Object.keys(state.prefs).length} 項（${sizeText(out.bytes)}）。存到「檔案」或雲端硬碟；換手機時在「我的 → 備份與隱私」按「匯入備份檔」選這個檔。`;
  const r = await shareFile(new Blob([out.text], { type: 'application/json' }), `star-backup-${stamp(new Date())}.json`, { sheet: ctx.sheet, hint });
  if (r === 'shared') ctx.toast(warn || '已匯出備份檔');
}

/** 匯出牌組 zip（和塔羅頁的「匯出牌組」同一個） */
export async function exportDeck(ctx) {
  try {
    const store = await import('./deck-store.js');
    if (!(await store.exportDeckZip({ sheet: ctx.sheet, date: day(new Date()) }))) ctx.toast('還沒有自訂牌圖可以匯出');
  } catch (err) {
    ctx.toast(`牌組沒有匯出：${err.message || '請再試一次'}`);
  }
}

/** 有自訂牌圖時提醒：牌圖不在備份檔裡，換手機要另外匯出牌組 */
export async function showDeckNote(box, ctx) {
  let n = 0;
  try {
    n = await (await import('./deck-store.js')).deckCount();
  } catch {
    n = 0; // 私密瀏覽等不能用 IndexedDB：本來就存不了自訂牌圖，不用提醒
  }
  box.hidden = !n;
  if (!n) return;
  fill(box,
    h('p', { class: 'hint', text: `自訂塔羅牌圖 ${n} 張比較大，不放進備份檔。換手機要一起帶走，請另外匯出牌組；到新手機在這裡按「匯入備份檔」選那個 zip 就能匯入。` }),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', text: '匯出牌組（zip）', onclick: () => exportDeck(ctx) })));
}

function showError(box, name, error) {
  fill(box,
    h('p', { class: 'warn', role: 'alert', text: `「${name}」沒有匯入：${error}` }),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', text: '知道了', onclick: () => { box.hidden = true; } })));
  box.hidden = false;
}

const unmatchedText = (list) => `檔名認不出是哪張牌的 ${list.length} 張沒有匯入（例如 ${list.slice(0, 2).map((c) => c.name).join('、')}）：到「塔羅 → 自訂牌組 → 匯入牌圖」選這個 zip，可以看縮圖一張一張指定。`;
const currentOf = (ctx) => ({ people: ctx.getPeople(), history: ctx.getHistory(), settings: ctx.getSettings() });

/** 名單、紀錄、設定寫進手機（寫不進去會還原），再寫各工具的選擇，回傳結果文字 */
function applyBackup(mode, v, ctx) {
  const plan = B.planImport(currentOf(ctx), v.value, mode);
  // 要拿寫入前手機上的選擇來判斷哪些要補，所以先算好
  const prefs = B.planPrefs(B.collectPrefs(load), v.value.prefs, plan);
  const wrote = ctx.applyImport(plan.state);
  if (!wrote.ok) return { ok: false, error: wrote.restored ? NO_SPACE : HALF_DONE };
  let written = 0;
  let failed = 0;
  for (const [key, value] of Object.entries(prefs)) {
    if (save(key, value)) written += 1;
    else failed += 1;
  }
  return { ok: true, text: B.resultText(plan, { skipped: v.skipped, prefs: { written, failed } }) };
}

async function importCards(cards, onProgress) {
  try {
    const store = await import('./deck-store.js');
    const res = await store.importFiles(cards, { onProgress });
    // 塔羅頁已經打開過的話，牌面跟著換
    window.dispatchEvent(new Event('star-deck-changed'));
    const parts = [`牌圖已匯入 ${res.saved} 張`];
    if (res.failed.length) parts.push(`${res.failed.length} 張沒存成功：${res.failed.slice(0, 3).map((x) => `${x.name}（${x.reason}）`).join('、')}`);
    return parts.join('；');
  } catch (err) {
    return `牌圖沒有匯入：${err.message || '請再試一次'}`;
  }
}

/**
 * 使用者選了檔案：先看是什麼、有什麼，在 box 顯示預覽和按鈕；讀不了就說原因和接下來怎麼做。
 * @param {File} file
 * @param {{ctx:object, box:HTMLElement}} o box 是「備份與隱私」裡的匯入框
 */
export async function importFile(file, { ctx, box }) {
  const name = file.name || '選的檔案';
  fill(box, h('p', { class: 'small', role: 'status', text: `正在讀「${name}」…` }));
  box.hidden = false;
  let r;
  try {
    r = await B.inspectFile(file);
  } catch {
    r = { kind: 'error', error: UNEXPECTED }; // inspectFile 自己會接住讀檔錯誤；走到這裡是沒料到的問題，至少不要停在「正在讀」
  }
  if (r.kind === 'error') return showError(box, name, r.error);
  const v = r.backup;
  const cards = r.kind === 'zip' ? r.cards : [];
  const matched = cards.filter((c) => c.match);
  const unmatched = cards.filter((c) => !c.match);
  const cancel = h('button', { type: 'button', class: 'link', text: '取消', onclick: () => { box.hidden = true; } });
  const parts = [h('p', {}, h('b', { text: name }), h('span', { class: 'small muted', text: `（${sizeText(file.size)}）` }))];
  if (v) {
    const d = B.describeBackup(v);
    const replaceText = B.planText(B.planImport(currentOf(ctx), v.value, 'replace'));
    parts.push(
      h('p', { class: 'small', text: d.summary }),
      d.people ? h('p', { class: 'small', text: d.people }) : null,
      d.skipped ? h('p', { class: 'warn', text: d.skipped }) : null,
      cards.length ? h('p', { class: 'small', text: `另有塔羅牌圖 ${cards.length} 張，會一起匯入（同一張牌換成 zip 裡的圖，其他牌不動）。` }) : null,
      h('ul', { class: 'plain small' }, h('li', { text: B.planText(B.planImport(currentOf(ctx), v.value, 'merge')) }), h('li', { text: replaceText })),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn', text: '合併（保留手機上的）', onclick: () => run('merge') }),
        h('button', { type: 'button', class: 'btn ghost', text: '全部取代', onclick: () => { if (window.confirm(`${replaceText}確定？`)) run('replace'); } }),
        cancel),
    );
  } else {
    parts.push(
      h('p', { class: 'small', text: `塔羅牌圖 ${cards.length} 張（同一張牌換成 zip 裡的圖，其他牌不動）。` }),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: `匯入牌圖（${matched.length} 張）`, disabled: !matched.length, onclick: () => run(null) }), cancel),
    );
  }
  if (unmatched.length) parts.push(h('p', { class: 'hint', text: unmatchedText(unmatched) }));
  fill(box, ...parts);

  async function run(mode) {
    box.hidden = true;
    const status = h('p', { text: '匯入中…' });
    const body = h('div', { role: 'status', 'aria-live': 'polite' }, status);
    fill(ctx.sheet.body, body);
    // 關掉面板後焦點回到「備份與隱私」（剛才按的按鈕已經隨著重畫消失）
    ctx.sheet.open(() => document.getElementById('me-backup')?.focus({ preventScroll: true }), '匯入結果');
    const ok = h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', text: '好', onclick: () => ctx.sheet.close() }));
    const lines = [];
    if (mode) {
      let res;
      try {
        res = applyBackup(mode, v, ctx);
      } catch {
        res = { ok: false, error: UNEXPECTED_RUN }; // 不讓面板停在「匯入中」
      }
      if (!res.ok) {
        fill(body, h('p', { class: 'warn', role: 'alert', text: res.error }), ok);
        return;
      }
      // 不另外跳提示訊息：提示訊息疊在面板最下面，剛好蓋住這一行
      lines.push(res.text);
    }
    if (matched.length) lines.push(await importCards(matched, (i, n) => { status.textContent = `牌圖 ${i}／${n}…（一張一張縮小再存，不會上傳）`; }));
    if (unmatched.length) lines.push(unmatchedText(unmatched));
    fill(body, ...lines.map((t) => h('p', { text: t })), ok);
  }
}
