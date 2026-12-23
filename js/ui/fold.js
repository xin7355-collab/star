// 「看推算過程」：老師的結論留在外面，排盤、分數依據、術語多的卡收進這裡，要看再打開。
// 2026-12-13 使用者：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看，平時我要的是老師說的結果」。
// 以前今日 8 張卡、時運 6 張、八字 7 張全部攤開，老師的話夾在命盤、五行表、相位清單中間，要滑 6～7 屏才看完。

import { h, fill } from './dom.js';
import { jumpNav, cardsIn } from './jump-nav.js';
import { failureText, staleKind } from './stale-module.js';

// 這次打開 App 期間記住每一頁是開還是關：換期間、換人、改選項都會整頁重畫，打開了又被收起來，
// 等於每改一次就要再按一次。不存進手機：下次打開 App 還是先看老師的結論。
const opened = new Map();

// 「推算過程直接打開」（我的 → 顯示與動畫，V2 D4）：想對照流派和依據的人，每一頁都要按一次才看得到，換一頁又要再按。
// 沒動過的頁照這個設定；自己收起來或打開的那一頁照自己的，換設定時才一起重來
let openAll = false;
export function openProcesses(on) {
  if (Boolean(on) === openAll) return;
  openAll = Boolean(on);
  opened.clear();
}
const isOpen = (key) => (opened.has(key) ? opened.get(key) : openAll);

// 摺疊上列的卡名：超過 4 張只列前 4 張和總數
const listText = (names) => (names.length > 4 ? `${names.slice(0, 4).join('、')}等 ${names.length} 項` : names.join('、'));

// 打開才下載的檔案下載不到時，原地再 import 一次不一定有用：WebKit（iPhone）會記住下載失敗的模組，
// 2026-12-18 Playwright WebKit 擋掉 today-process.js 要用的 master.js，放行後再 import 還是失敗（Chromium 會重抓）。
// 所以下載不到時請人「重新整理」整頁；重新整理前記下要打開哪個摺疊，重新整理完自動打開，不用再找一次。
// 記在 sessionStorage：只在這次打開 App 期間有效，滑掉 App 再開就是一般的收起來
const REOPEN = 'star.reopenFold';
function reloadInto(key) {
  try {
    sessionStorage.setItem(REOPEN, key);
  } catch {
    // 瀏覽器封鎖網站資料：照樣重新整理，只是要自己再按一次摺疊
  }
  window.location.reload();
}
function takeReopen(key) {
  try {
    if (sessionStorage.getItem(REOPEN) !== key) return false;
    sessionStorage.removeItem(REOPEN);
    return true;
  } catch {
    return false;
  }
}

// 程式算錯的話重開也沒用：附上原因，截圖回報才修得到
const report = (err) => `一直這樣請截圖回報（${(err && err.message) || '原因不明'}）。`;

/**
 * 整塊內容（整個分頁、命盤的一個工具、選號）載不出來時的卡，附「重新整理」：iPhone 主畫面的 App 沒有重新整理鍵。
 * 按過還是不行就改叫人滑掉重開：預先下載失敗的檔案，iPhone 重新整理也不會再要（DECISIONS「V2 第 7 輪」有實測）。
 * 剛換版、新舊檔案混在一起會先自動重新載入一次：回 null，不用畫。
 * what 放在句子開頭（「這一頁」）
 */
export function reloadCard(err, what) {
  const key = `card:${what}`;
  const net = takeReopen(key)
    ? `${what}的檔案還是下載不到：確認網路後，把 App 從多工畫面往上滑掉再打開。`
    : `${what}的檔案下載不到：確認網路後按「重新整理」。`;
  const text = failureText(err, `${what}畫到一半出錯：按「重新整理」；還是不行就把 App 從多工畫面往上滑掉再打開。${report(err)}`, { net });
  return text && h('section', { class: 'card' }, h('p', { class: 'warn', text }),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: '重新整理', onclick: () => reloadInto(key) })));
}

/**
 * 把一頁的推算過程收成一個摺疊。沒有東西可收就回傳 null（不放空的摺疊）。
 * @param {(Element|null|undefined|Element[])[]} cards 要收起來的卡（或卡的外框），照畫面順序
 * @param {{key:string, label?:string, name?:string}} o key：這一頁的代號（記開關、給 id「fold-key」讓找功能和測試找得到）；
 *   name：標題開頭的「某某的」在清單裡拿掉，和「跳到」一樣
 */
export function processFold(cards, { key, label = '看推算過程', name = '' } = {}) {
  const list = cards.flat(Infinity).filter((c) => c && c.nodeType === 1);
  if (!list.length) return null;
  const strip = (t) => (name && t.startsWith(`${name}的`) ? t.slice(name.length + 1) : t);
  // 外框裡的卡也要列（交叉分析三個主題包在一個外框裡）：和「跳到」用同一套點名，摺疊上寫的和打開後的標籤一致
  const what = () => listText(cardsIn(list).map((x) => strip(x.title)));
  const pfList = h('span', { class: 'pf-list', text: what() });
  // 內容框也給 id：裡面的「跳到」和頁面上方的「跳到」結構一樣（div > nav > div > button），沒有 id 時
  // 量鍵盤焦點的程式往上找 4 層組出同一個代號，Tab 走到第二個就以為繞回起點而停下（12/13 design-qa 33 張 FOCUS_UNVERIFIED）
  const fold = h('details', { class: 'process-fold', id: key ? `fold-${key}` : null, open: isOpen(key) },
    h('summary', {}, h('span', { class: 'pf-label', text: label }), pfList),
    h('div', { class: 'pf-body', id: key ? `pf-${key}` : null }, jumpNav(list, { name }), ...list));
  fold.addEventListener('toggle', () => { if (key) opened.set(key, fold.open); });
  // 只收一張卡、標題已經寫了卡名（「看五種人怎麼分」）就不再寫一次
  const showList = () => { pfList.hidden = !pfList.textContent || label.includes(pfList.textContent); };
  // 外框裡的卡整張換掉時（交叉分析往後翻到滿 18 歲那天，卡名從「學校生活」換成「事業」）清單跟著改，和「跳到」一樣
  const boxes = list.filter((el) => !el.matches('section.card'));
  if (boxes.length) {
    const mo = new MutationObserver(() => { pfList.textContent = what(); showList(); });
    boxes.forEach((el) => mo.observe(el, { childList: true }));
  }
  showList();
  return fold;
}

/**
 * 和 processFold 一樣的摺疊，但裡面的卡第一次打開才做：畫卡的程式和它要的元件打開才下載，平常打開 App 不用下載。
 * 2026-12-18 今日的首次開啟只剩 5 bytes，今日推算過程的 7 張卡（老師卡、吉時表、偏財、瑪雅圖騰…）改用這個。
 * 卡還沒做，摺疊上的清單由呼叫的人先給（titles，和卡上的標題同一份）。
 * 這次打開 App 期間開過的，整頁重畫（換人、換日子）時直接做好，和 processFold 一樣記得開關。
 * @param {{key:string, label?:string, titles:string[], holds?:string[], build:()=>Promise<(Element|Function|null|undefined)[]>}} o
 *   holds：裡面的卡會有的 id。找功能要捲到其中一張時，先打開這個摺疊才做得出那張卡（ui/scroll-to.js）
 *   build：給函式的卡一張一張做，做不出來的那張寫原因、其他張照常；順序和 titles 一樣，才寫得出是哪一張
 */
export function lazyFold({ key, label = '看推算過程', titles, holds = [], build }) {
  if (!titles.length) return null;
  const body = h('div', { class: 'pf-body', id: `pf-${key}` });
  const fold = h('details', { class: 'process-fold', id: `fold-${key}`, 'data-holds': holds.join(' ') || null },
    h('summary', {}, h('span', { class: 'pf-label', text: label }), h('span', { class: 'pf-list', text: listText(titles) })),
    body);
  // data-lazy：idle（還沒做）→ loading → done，失敗是 failed（畫卡出錯可以原地再試，下載不到要重新整理）。E2E、文案稽核、版面稽核打開後等到 done 才看裡面，
  // 不然「沒有這張卡」會在卡還沒做出來時就誤判通過；做卡期間的 aria-busy 給讀螢幕軟體
  const setState = (v) => { fold.dataset.lazy = v; };
  setState('idle');
  const what = label.replace(/^看/, ''); // 失敗時寫「推算過程」「挑日子」哪一條
  const makeCards = async () => {
    const made = [];
    for (const [k, card] of (await build()).filter(Boolean).entries()) made.push(typeof card === 'function' ? await oneCard(card, titles[k]) : card);
    return made.filter((c) => c && c.nodeType === 1);
  };
  const load = () => {
    if (fold.dataset.lazy === 'loading' || fold.dataset.lazy === 'done') return;
    setState('loading');
    body.setAttribute('aria-busy', 'true');
    fill(body, h('p', { class: 'muted center small', text: '載入中…' }));
    makeCards().then((list) => {
      fill(body, jumpNav(list), ...list);
      body.removeAttribute('aria-busy');
      setState('done');
    }, (err) => {
      // 下載不到：確認網路後重新整理（原地再試在 iPhone 上沒用，見 REOPEN）；畫卡出錯：原地再試一次
      const net = staleKind(err) === 'fetch';
      const text = failureText(err, `${what}畫到一半出錯，按「再試一次」；還是不行就把 App 滑掉重開。${report(err)}`, { net: `${what}要用的檔案下載不到。請確認網路後按「重新整理」，會自動回到這裡打開。` });
      if (text) {
        fill(body, h('p', { class: 'warn', text }), h('div', { class: 'actions' }, net
          ? h('button', { type: 'button', class: 'btn small', text: '重新整理', onclick: () => reloadInto(key) })
          : h('button', { type: 'button', class: 'btn small', text: '再試一次', onclick: load })));
      }
      body.removeAttribute('aria-busy');
      setState('failed');
    });
  };
  fold.addEventListener('toggle', () => {
    opened.set(key, fold.open);
    if (fold.open) load();
  });
  if (isOpen(key) || takeReopen(key)) {
    opened.set(key, true);
    fold.open = true;
    load();
  }
  return fold;
}

/** 一張卡做不出來時寫的字（剛換版、馬上會自動重新載入時是 null，不用畫） */
export const cardFailure = (err, title) => failureText(err, `${title}這次算不出來。重新開啟 App 試試；${report(err)}`, { net: `${title}的檔案下載不到，請確認網路後重新開啟 App。` });

/** 做一張卡；做不出來就換成寫原因的卡 */
async function oneCard(make, title) {
  try {
    return await make();
  } catch (err) {
    const text = cardFailure(err, title);
    return text && h('section', { class: 'card' }, h('h2', { text: title }), h('p', { class: 'warn', text }));
  }
}

/**
 * 標成推算過程（命盤、五行表、分數依據、各系統原文）。命盤各工具只負責標，收不收由命盤頁統一決定（splitProcess）：
 * 老師的結論和要操作的卡（輸入名字、選合盤對象、選期間）不標，留在外面。
 * @template {Element|null|undefined} T
 * @param {T} el
 * @returns {T}
 */
export function asProcess(el) {
  if (el && el.nodeType === 1) el.dataset.fold = '';
  return el;
}

/**
 * 一頁的卡分成留在外面的和要收起來的（各自照原本順序）。
 * 外面一張都不剩（例如八字排不出喜用、沒有老師的話）時不收：整頁只剩一個摺疊，等於多按一下才看得到東西。
 * @param {(Element|null|undefined|Element[])[]} cards
 * @returns {{shown: Element[], folded: Element[]}}
 */
export function splitProcess(cards) {
  const list = cards.flat(Infinity).filter((c) => c && c.nodeType === 1);
  const folded = list.filter((c) => 'fold' in c.dataset);
  const shown = list.filter((c) => !('fold' in c.dataset));
  return shown.length ? { shown, folded } : { shown: list, folded: [] };
}
