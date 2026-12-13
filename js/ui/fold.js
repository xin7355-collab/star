// 「看推算過程」：老師的結論留在外面，排盤、分數依據、術語多的卡收進這裡，要看再打開。
// 2026-12-13 使用者：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看，平時我要的是老師說的結果」。
// 以前今日 8 張卡、時運 6 張、八字 7 張全部攤開，老師的話夾在命盤、五行表、相位清單中間，要滑 6～7 屏才看完。

import { h } from './dom.js';
import { jumpNav, cardsIn } from './jump-nav.js';

// 這次打開 App 期間記住每一頁是開還是關：換期間、換人、改選項都會整頁重畫，打開了又被收起來，
// 等於每改一次就要再按一次。不存進手機：下次打開 App 還是先看老師的結論。
const opened = new Map();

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
  const names = cardsIn(list).map((x) => strip(x.title));
  const what = names.length > 4 ? `${names.slice(0, 4).join('、')}等 ${names.length} 項` : names.join('、');
  // 內容框也給 id：裡面的「跳到」和頁面上方的「跳到」結構一樣（div > nav > div > button），沒有 id 時
  // 量鍵盤焦點的程式往上找 4 層組出同一個代號，Tab 走到第二個就以為繞回起點而停下（12/13 design-qa 33 張 FOCUS_UNVERIFIED）
  const fold = h('details', { class: 'process-fold', id: key ? `fold-${key}` : null, open: Boolean(key && opened.get(key)) },
    h('summary', {},
      h('span', { class: 'pf-label', text: label }),
      what ? h('span', { class: 'pf-list', text: what }) : null),
    h('div', { class: 'pf-body', id: key ? `pf-${key}` : null }, jumpNav(list, { name }), ...list));
  fold.addEventListener('toggle', () => { if (key) opened.set(key, fold.open); });
  return fold;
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
