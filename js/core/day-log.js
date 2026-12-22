// 準度紀錄：每天問一次「昨天過得怎麼樣」，拿使用者自己過的日子來對 App 說的順、平、守準不準。
// 使用者（2026-12-22）：「我需要的是準確」。哪個系統比較準，書上各說各的，能拿來比的只有自己的紀錄。
//
// ・只存日期、人的代號、三種評分，不存 App 那天說了什麼：各系統怎麼看那一天，用生日就能重算；
//   存下來的話，以後判法改了，舊的紀錄就對不起來。
// ・綁人的代號：備份檔合併時，別人手機上的紀錄才不會混進自己的（core/backup.js）。
// ・純函式，不碰 localStorage 和畫面；讀寫在 js/ui/storage.js，畫面在 js/views/day-log-card.js。

import { addDays, daysInMonth, isoDate } from './date.js';
import { ID_RE } from './records.js';

/** 三種評分。只分三種：一天過得幾分沒有人打得準，順、普通、不順才記得下去 */
export const RATINGS = [{ v: 1, label: '順' }, { v: 0, label: '普通' }, { v: -1, label: '不順' }];
export const ratingLabel = (v) => RATINGS.find((r) => r.v === v).label;

/** 最多留三年：一筆約 40 個位元組，1,100 筆約 44KB，手機和備份檔都放得下 */
export const LOG_KEEP = 1100;

/** 記滿幾天才拿來對照。30 天只看得出很明顯的差別；一般的差別要三個月上下（docs/DECISIONS.md 有試算） */
export const NEED_DAYS = 30;

export const logKey = (date, personId) => `${isoDate(date)}|${personId}`;
export const personOfKey = (key) => key.slice(11);

/** 鍵裡的日期；格式不對、沒有這一天（2026-02-30）回傳 null：之後要拿日期去排四柱、算行星，混進來會算錯或丟例外 */
function dateOf(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})\|/.exec(key);
  if (!m || !ID_RE.test(personOfKey(key))) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return { y, m: mo, d };
}

/** 新的排前面，超過上限丟最舊的 */
export const newestLogs = (entries) => [...entries].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)).slice(0, LOG_KEEP);

/** 讀進來的紀錄（手機、備份檔都當成不可信）：鍵的格式、日期、評分不對的丟掉；不是物件回傳 null */
export function cleanLog(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return Object.fromEntries(newestLogs(Object.entries(raw).filter(([k, v]) => dateOf(k) && RATINGS.some((r) => r.v === v))));
}

/** 記一天；同一天再記一次就換成新的 */
export function rate(log, date, personId, v) {
  return cleanLog({ ...log, [logKey(date, personId)]: v }) || {};
}

/** 某個人的紀錄，照日期由舊到新 */
export function entriesOf(log, personId) {
  return Object.entries(cleanLog(log) || {})
    .filter(([k]) => personOfKey(k) === personId)
    .map(([k, v]) => ({ date: dateOf(k), v }))
    .reverse();
}

/** 刪掉某個人的紀錄，別人的留著（合併過別人的備份檔時，手機裡會有兩個人的） */
export const dropPerson = (log, personId) => Object.fromEntries(Object.entries(cleanLog(log) || {}).filter(([k]) => personOfKey(k) !== personId));

/** 今天要問的那一天：昨天。只問昨天：再早的日子記不清楚，會照著印象補；問今天的話，今天還沒過完 */
export const askedDay = (today) => addDays(today, -1);
