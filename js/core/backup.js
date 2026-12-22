// 備份檔：產生、讀檔（編碼、檔案種類、版本）、驗證、合併計畫、各工具設定的白名單。
// 純邏輯（不碰 localStorage、畫面），可在 Node 測試；畫面在 js/ui/backup-io.js，用到才載入（不算進第一次開啟的下載量）。
// 匯入的檔案一律當不受信任的輸入：只收白名單欄位、檢查型別與長度、限制筆數，其餘丟掉。
// 目標是「匯入不會莫名失敗」（使用者在別的 App 吃過虧）：被別的 App 改過編碼、傳到一半、選錯檔、選到照片、
// iCloud 還沒下載完，都要說得出是哪一種、使用者接下來能怎麼做；能讀的部分照常匯入，讀不了的列出名字和數量。

import { SCHEMA, LIMITS, ID_RE, sanitizePerson, sanitizeHistory, sanitizeSettings } from './records.js';
import { cleanLog, newestLogs, personOfKey } from './day-log.js';
import { MOUNTAINS } from './compass.js';
import { isZipHead, listZip, readEntry, readEntryBytes, readBytes } from './unzip.js';

// 備份檔上限：照規則存滿（50 人、300 筆紀錄、每筆細節 4KB）實測 1.6MB；舊版匯出有縮排，同樣的資料大 2～25%。
// 再大就不是本 App 的備份檔（多半選錯檔），先擋下來，不把大檔讀進記憶體。
export const MAX_JSON_BYTES = 8 * 1024 * 1024;
// zip 裡的一張圖最多 30MB（和自訂牌組直接選圖的上限一樣）
export const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i;
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif' };

export const TEXT = {
  empty: '這個檔案是空的（0 位元組）。如果它放在 iCloud 雲碟，請先到「檔案」App 點一下讓它下載完（雲朵圖示消失），再回來匯入。',
  notReadable: '讀不到這個檔案：可能還在 iCloud 沒下載完，或已經被移走。請先到「檔案」App 點開一次確認打得開，再回來匯入。',
  notFound: '找不到這個檔案（可能剛被移動、改名或刪除），請重新選一次。',
  blocked: '瀏覽器不讓 App 讀這個檔案。請先把它存到「檔案」App 的「我的 iPhone」裡，再選一次。',
  readFailed: '讀不到這個檔案。請先把它存到「檔案」App 的「我的 iPhone」裡，再選一次。',
  notStar: '這不是星命玄境的備份檔。備份檔的檔名是 star-backup 開頭、.json 結尾，從「我的 → 備份與隱私 → 匯出備份檔」存下來的。',
  newer: '這個備份檔是比較新版的 App 做的。請先更新 App（把 App 從多工畫面往上滑掉再打開），再匯入一次。',
  badVersion: '這個備份檔的格式版本不認得，可能被別的 App 改過。請改用原本匯出的檔案。',
  tooMuch: '備份檔裡的資料量不合理（遠超過名單 50 人、紀錄 300 筆），可能被改過，已拒絕匯入。請改用原本匯出的檔案。',
  truncated: '備份檔不完整，只有前面一段（可能下載、複製或傳送到一半）。請用原本的手機重新匯出一次，或改用完整的那個檔。',
  corrupt: '備份檔的內容被改壞了（可能被其他 App 打開又存檔）。請改用原本匯出、沒有編輯過的檔案。',
  tooBig: '這個檔案太大，不是本 App 的備份檔（備份檔通常不到 1MB）。請確認選的是 star-backup 開頭的 .json 檔。',
  photo: '你選的是照片，不是備份檔。備份檔是 star-backup 開頭的 .json 檔，通常存在「檔案」App；要換塔羅牌圖，請到「塔羅 → 自訂牌組」。',
  video: '你選的是影片，不是備份檔。備份檔是 star-backup 開頭的 .json 檔，通常存在「檔案」App。',
  pdf: '你選的是 PDF，不是備份檔。備份檔是 star-backup 開頭的 .json 檔，通常存在「檔案」App。',
  html: '這是網頁檔，不是備份檔（可能是下載失敗時存到的錯誤頁）。請重新匯出或重新下載備份檔。',
  rtf: '備份檔被存成 RTF 格式（用文字編輯 App 打開又存過）。請改用原本匯出的 .json 檔。',
  unknown: '看不懂這個檔案，不是本 App 的備份檔。備份檔是 star-backup 開頭的 .json 檔；塔羅牌組是 star-tarot-deck 開頭的 .zip 檔。',
  zipEmpty: '這個 zip 裡沒有備份檔，也沒有圖片。備份檔是 .json 檔，牌組是一張張的 .jpg 或 .png。',
};

// ── 各工具的選擇（存在 localStorage 各自的鍵）。只收白名單，畫面讀的時候各自還會再檢查一次。
// 不收：畫面停在哪（期間、分頁、展開的段落）、最近起的卦（隱私：只留 24 小時防重複起卦，不該跟著備份走）。
const shortId = (v) => (typeof v === 'string' && v.length <= 40 && /^[a-z0-9][a-z0-9-]*$/.test(v) ? v : null);
const oneOf = (...list) => (v) => (list.includes(v) ? v : null);
const bool = (v) => (typeof v === 'boolean' ? v : null);
const idList = (max) => (v) => (Array.isArray(v) ? [...new Set(v.map(shortId).filter(Boolean))].slice(0, max) : null);
const plainObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const NOTE_KEY = /^\d{4}-\d{2}-\d{2}\|(?:[a-z]{1,2}-[0-9a-f]{8,32})?$/;
const NOTE_KEEP = 60; // 塔羅今日一張的心得只留最近 60 天（和塔羅頁一樣）

/** 依人存的設定：{人的代號: 值}；匯入合併時人的代號要換成手機上的 */
const PERSON_MAPS = {
  // 回歸盤地點 {人的代號: 地點代號}
  srPlaces: {
    clean: (v) => {
      const o = plainObject(v);
      if (!o) return null;
      return Object.fromEntries(Object.entries(o).filter(([k, x]) => ID_RE.test(k) && typeof x === 'string' && /^[a-z]{2,20}$/.test(x)).slice(0, LIMITS.people));
    },
    personOf: (key) => key,
    rekey: (key, id) => id,
    keep: (entries) => entries.slice(0, LIMITS.people),
  },
  // 塔羅今日一張的心得 {"日期|人的代號": 文字}
  tarotDailyNotes: {
    clean: (v) => {
      const o = plainObject(v);
      if (!o) return null;
      const ok = Object.entries(o).filter(([k, x]) => NOTE_KEY.test(k) && typeof x === 'string' && x.trim());
      return Object.fromEntries(newestNotes(ok.map(([k, x]) => [k, x.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60)])));
    },
    personOf: (key) => key.slice(11) || null,
    rekey: (key, id) => `${key.slice(0, 11)}${id}`,
    keep: (entries) => newestNotes(entries),
  },
  // 準度紀錄 {"日期|人的代號": 1 順、0 普通、-1 不順}
  dayLog: {
    clean: cleanLog,
    personOf: personOfKey,
    rekey: (key, id) => `${key.slice(0, 11)}${id}`,
    keep: newestLogs,
  },
};
const newestNotes = (entries) => [...entries].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)).slice(0, NOTE_KEEP);

const PREFS = {
  ...Object.fromEntries(Object.entries(PERSON_MAPS).map(([k, m]) => [k, m.clean])),
  // 宅盤：坐山（二十四山的一個字）、入住年（四運開始的 1924 年起）、羅盤量到的度數
  fsHouse: (v) => {
    const o = plainObject(v);
    if (!o) return null;
    const sit = typeof o.sit === 'string' && o.sit.length === 1 && MOUNTAINS.includes(o.sit) ? o.sit : '';
    const year = Number.isInteger(o.year) && o.year >= 1924 && o.year <= 2200 ? o.year : 0;
    const deg = typeof o.deg === 'number' && Number.isFinite(o.deg) && o.deg >= 0 && o.deg <= 360 ? o.deg : null;
    return sit || year ? { sit, year, deg } : null;
  },
  fsDoor: oneOf('left', 'middle', 'right'),
  fsArea: shortId,
  fsIssues: idList(60),
  tarotRitual: bool,
  matchMode: oneOf('quick', 'precise'),
  matchStatus: shortId,
  icsKinds: idList(20),
  shareAnon: bool,
  lottoGame: shortId,
  pickActivity: shortId,
  jiehuoTopic: shortId,
};
export const PREF_KEYS = Object.keys(PREFS);

/** 各工具設定的白名單：不認得的鍵、型別不對的值一律丟掉 */
export function sanitizePrefs(raw) {
  const o = plainObject(raw);
  if (!o) return {};
  return Object.fromEntries(PREF_KEYS.map((k) => [k, PREFS[k](o[k])]).filter(([, v]) => v !== null));
}

/** 從手機讀出各工具設定（load 是 js/ui/storage.js 的 load） */
export function collectPrefs(load) {
  return sanitizePrefs(Object.fromEntries(PREF_KEYS.map((k) => [k, load(k)])));
}

// ── 產生備份檔

/** 備份檔的內容。prefs 是 2026-12 加的欄位：舊版 App 讀到不認得的欄位會略過，所以不用改版本號 */
export function exportData({ people, history, settings, prefs = {} }, { now = new Date(), appVer = '' } = {}) {
  return { app: 'star', schema: SCHEMA, exportedAt: now.toISOString(), appVer: String(appVer).slice(0, 20), people, history, settings, prefs: sanitizePrefs(prefs) };
}

/**
 * 備份檔的文字（不縮排：照規則存滿實測 1.6MB；縮排會讓有好幾層細節的紀錄大兩成多，舊版 1MB 上限就是這樣被撐破的）。
 * 匯出前自己匯入一次檢查：有資料讀不回來就在畫面上講，不交出「看起來成功、其實少東西」的檔案。
 */
export function backupText(state, opts) {
  const text = JSON.stringify(exportData(state, opts));
  const v = validateBackup(JSON.parse(text));
  const lost = v.ok ? { people: state.people.length - v.value.people.length, history: state.history.length - v.value.history.length } : { people: state.people.length, history: state.history.length };
  return { text, lost, bytes: new TextEncoder().encode(text).length };
}

// ── 讀檔

/**
 * 位元組 → 文字。備份檔是 UTF-8，但被別的 App 或電腦另存過，可能變成有 BOM、UTF-16 或 Big5（Windows 記事本的 ANSI）。
 * 都猜不出來時照 UTF-8 讀（讀不懂的字變成 �），讓後面的 JSON 檢查說出哪裡壞。
 */
export function decodeText(b) {
  const dec = (enc, bytes) => new TextDecoder(enc).decode(bytes);
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return dec('utf-8', b.subarray(3));
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return dec('utf-16le', b.subarray(2));
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return dec('utf-16be', b.subarray(2));
  // 沒有 BOM 的 UTF-16：英數字（JSON 開頭的 { 和空白）有一半的位元組是 0
  if (b.length >= 2 && b[0] !== 0 && b[1] === 0) return dec('utf-16le', b);
  if (b.length >= 2 && b[0] === 0 && b[1] !== 0) return dec('utf-16be', b);
  for (const enc of ['utf-8', 'big5']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(b);
    } catch {
      // 不是這種編碼，試下一種
    }
  }
  return dec('utf-8', b);
}

const ascii = (b, from, to) => String.fromCharCode(...b.subarray(from, to));

/** 從檔案開頭（前 64 byte）判斷是什麼檔：zip、照片、影片、PDF、網頁、RTF、JSON，或看不懂 */
export function sniffKind(head) {
  if (isZipHead(head)) return 'zip';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'photo';
  if (ascii(head, 0, 4) === '\u0089PNG' || ascii(head, 0, 4) === 'GIF8' || (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP')) return 'photo';
  if (ascii(head, 4, 8) === 'ftyp') return /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1|avif)$/.test(ascii(head, 8, 12)) ? 'photo' : 'video';
  if (ascii(head, 0, 5) === '%PDF-') return 'pdf';
  const t = decodeText(head).replace(/^[\s﻿]+/, '');
  if (t.startsWith('{\\rtf')) return 'rtf';
  if (/^<(!doctype|html|\?xml|head|body)/i.test(t)) return 'html';
  if (!t || /^[{["]/.test(t)) return 'json';
  return 'unknown';
}

/**
 * 文字 → 備份資料（只檢查是不是本 App 的備份、版本對不對；欄位由 validateBackup 檢查）
 * @returns {{ok:true, data:object} | {ok:false, error:string}}
 */
export function parseBackupText(text) {
  const t = String(text).replace(/^[\s﻿]+/, '').trimEnd();
  if (!t) return { ok: false, error: TEXT.empty };
  let data;
  try {
    data = JSON.parse(t);
    // 被別的工具多包了一層字串（"{\"app\":\"star\",…}"）：再解一次
    if (typeof data === 'string') data = JSON.parse(data);
  } catch {
    // 開頭像物件、結尾卻不是：多半是傳到一半
    return { ok: false, error: t.startsWith('{') && !t.endsWith('}') ? TEXT.truncated : TEXT.corrupt };
  }
  return { ok: true, data };
}

const cleanName = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, LIMITS.name) : '');

/**
 * 驗證備份檔（不受信任的輸入）
 * @returns {{ok:true, value:{people,history,settings,prefs}, skipped:number, skippedPeople:string[], exportedAt:Date|null}
 *   | {ok:false, error:string}}
 *   skipped：格式不對或超過上限被略過的筆數；skippedPeople：略過的人的名字（有名字的才列）
 */
export function validateBackup(data) {
  if (!plainObject(data) || data.app !== 'star') return { ok: false, error: TEXT.notStar };
  if (data.schema !== SCHEMA) return { ok: false, error: typeof data.schema === 'number' && data.schema > SCHEMA ? TEXT.newer : TEXT.badVersion };
  const rawPeople = Array.isArray(data.people) ? data.people : [];
  const rawHistory = Array.isArray(data.history) ? data.history : [];
  if (rawPeople.length > LIMITS.people * 4 || rawHistory.length > LIMITS.history * 4) return { ok: false, error: TEXT.tooMuch };
  const people = [];
  const seen = new Set();
  const skippedPeople = [];
  let skipped = 0;
  for (const p of rawPeople) {
    const c = sanitizePerson(p);
    if (!c || seen.has(c.id)) {
      skipped += 1;
      const name = cleanName(p && p.name);
      if (name) skippedPeople.push(name);
      continue;
    }
    seen.add(c.id);
    people.push(c);
  }
  const history = [];
  for (const h of rawHistory) {
    const c = sanitizeHistory(h);
    if (c) history.push(c);
    else skipped += 1;
  }
  skippedPeople.push(...people.slice(LIMITS.people).map((p) => p.name));
  const at = typeof data.exportedAt === 'string' ? Date.parse(data.exportedAt) : NaN;
  return {
    ok: true,
    value: { people: people.slice(0, LIMITS.people), history: history.slice(0, LIMITS.history), settings: sanitizeSettings(data.settings), prefs: sanitizePrefs(data.prefs) },
    skipped: skipped + Math.max(0, people.length - LIMITS.people) + Math.max(0, history.length - LIMITS.history),
    skippedPeople,
    exportedAt: Number.isNaN(at) ? null : new Date(at),
  };
}

/** 讀檔失敗的原因 → 使用者能照著做的說明 */
export function readErrorText(err) {
  const name = err && err.name;
  if (name === 'ZipError') return err.message;
  if (name === 'NotReadableError') return TEXT.notReadable;
  if (name === 'NotFoundError') return TEXT.notFound;
  if (name === 'SecurityError' || name === 'NotAllowedError') return TEXT.blocked;
  return TEXT.readFailed;
}

const mimeOf = (name) => MIME[(name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase()] || '';

async function backupFromBytes(bytes) {
  const parsed = parseBackupText(decodeText(bytes));
  return parsed.ok ? validateBackup(parsed.data) : parsed;
}

/** zip：找裡面的備份檔（.json）和圖片（牌組）；圖片只列出來，用到才一張一張解 */
async function inspectZip(file) {
  let entries;
  try {
    entries = await listZip(file);
  } catch (err) {
    return { kind: 'error', error: readErrorText(err) };
  }
  const jsons = entries.filter((e) => /\.json$/i.test(e.name));
  const images = entries.filter((e) => IMAGE_EXT.test(e.name));
  let backup = null;
  let backupError = null;
  // 最多試 5 個 .json（正常只有一個；一直試下去，惡意檔可以讓手機忙很久）
  for (const e of jsons.slice(0, 5)) {
    try {
      const v = await backupFromBytes(await readEntryBytes(file, e, { max: MAX_JSON_BYTES }));
      if (v.ok) {
        backup = v;
        break;
      }
      backupError = v.error;
    } catch (err) {
      backupError = readErrorText(err);
    }
  }
  if (!backup && !images.length) return { kind: 'error', error: backupError || TEXT.zipEmpty };
  // 認牌的規則和牌名資料比較大，只有 zip 裡真的有圖才載入
  const { matchCardFile } = images.length ? await import('./tarot-deck.js') : { matchCardFile: () => null };
  const cards = images.map((e) => ({ name: e.name, size: e.size, match: matchCardFile(e.name), load: () => readEntry(file, e, { max: MAX_IMAGE_BYTES, type: mimeOf(e.name) }) }));
  return { kind: 'zip', backup, cards, other: entries.length - jsons.length - images.length };
}

/**
 * 使用者選的檔案是什麼、讀不讀得進來。照片、影片、網頁、被截斷、iCloud 沒下載完……都回能照著做的說明。
 * @param {Blob & {name?:string}} file
 * @returns {Promise<{kind:'backup', backup:object} | {kind:'zip', backup:object|null, cards:object[], other:number} | {kind:'error', error:string}>}
 */
export async function inspectFile(file) {
  if (!file || !file.size) return { kind: 'error', error: TEXT.empty };
  try {
    const kind = sniffKind(await readBytes(file.slice(0, 64)));
    if (kind === 'zip') return await inspectZip(file);
    if (kind !== 'json' && kind !== 'unknown') return { kind: 'error', error: TEXT[kind] };
    if (file.size > MAX_JSON_BYTES) return { kind: 'error', error: TEXT.tooBig };
    const v = await backupFromBytes(await readBytes(file));
    // 開頭看不出是什麼、內容也不是 JSON：說「看不懂」比說「被改壞了」準
    if (!v.ok) return { kind: 'error', error: kind === 'unknown' && v.error === TEXT.corrupt ? TEXT.unknown : v.error };
    return { kind: 'backup', backup: v };
  } catch (err) {
    return { kind: 'error', error: readErrorText(err) };
  }
}

// ── 合併計畫

/** 同一個人：出生資料、地點、性別、多胞胎順序、名字都一樣（民國、西元寫法不同也算一樣） */
function personKey(p) {
  const r = p.raw;
  const year = r.era === 'roc' ? r.year + 1911 : r.year;
  return JSON.stringify([r.calendar, year, r.month, r.day, r.leap, r.knowTime ? r.time : '', r.placeId, p.gender, p.birthOrder, p.fullName || p.name]);
}

const newestFirst = (a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);

/** 名單裡只能有一個「我」：第一個保留，其他的改成一般的人 */
function oneSelf(people) {
  let seen = false;
  return people.map((p) => {
    if (!p.self) return p;
    if (!seen) {
      seen = true;
      return p;
    }
    return { ...p, self: false };
  });
}

/**
 * 匯入後會變成什麼樣子（還沒寫進手機）：畫面先拿來顯示「會新增幾人、幾人原本就有」，使用者按了才寫。
 * merge（合併，保留手機上的）：
 *   - 同一個人（同代號，或出生資料、性別、名字都一樣）以手機上的為準，紀錄改掛到手機上的那個人；
 *     手機上沒寫喜好筆記、備份檔有寫的，筆記補上
 *   - 名單滿了（50 人）就不加，列出沒加進來的名字
 *   - 手機上的紀錄一筆都不丟；備份檔的紀錄從新的開始補，補到 300 筆為止
 *   - 設定：手機上還沒有任何名單和紀錄（新手機）時用備份檔的，否則保留手機上的
 * replace（全部取代）：名單、紀錄、設定整份換成備份檔的。
 */
export function planImport(current, incoming, mode) {
  const curSettings = sanitizeSettings(current.settings);
  const incSettings = sanitizeSettings(incoming.settings);
  const idMap = new Map();
  if (mode === 'replace') {
    const people = oneSelf(incoming.people);
    const history = [...incoming.history].sort(newestFirst).slice(0, LIMITS.history);
    people.forEach((p) => idMap.set(p.id, p.id));
    const pids = new Set(people.map((p) => p.id));
    const hids = new Set(history.map((h) => h.id));
    const settings = { ...incSettings, activeId: pids.has(incSettings.activeId) ? incSettings.activeId : people[0]?.id || null };
    return {
      mode,
      state: { people, history, settings },
      idMap,
      fresh: true,
      people: { added: people.map((p) => p.name), same: [], full: [] },
      history: { added: history.length, same: 0, dropped: incoming.history.length - history.length },
      removed: { people: current.people.filter((p) => !pids.has(p.id)).length, history: current.history.filter((h) => !hids.has(h.id)).length },
    };
  }
  const fresh = current.people.length === 0 && current.history.length === 0;
  const people = [...current.people];
  const byId = new Map(people.map((p) => [p.id, p]));
  const byKey = new Map(people.map((p) => [personKey(p), p]));
  const added = [];
  const same = [];
  const full = [];
  let hasSelf = people.some((p) => p.self);
  for (const p of incoming.people) {
    const local = byId.get(p.id) || byKey.get(personKey(p));
    if (local) {
      idMap.set(p.id, local.id);
      same.push(p.name);
      // 喜好筆記（#284）：手機上的這個人還沒寫、備份檔有寫，就補上。換手機時常先手動加了媽媽再匯入，
      // 以手機上的為準的話，備份檔裡寫給媽媽的筆記就默默不見了。手機上寫過的照舊以手機為準
      if (!local.note && p.note) {
        const filled = { ...local, note: p.note };
        people[people.indexOf(local)] = filled;
        byId.set(filled.id, filled);
        byKey.set(personKey(filled), filled);
      }
      continue;
    }
    if (people.length >= LIMITS.people) {
      full.push(p.name);
      continue;
    }
    // 手機上已經有「我」：備份檔的「我」當成一般的人加進來（不會有兩個「我」）
    const q = p.self && hasSelf ? { ...p, self: false } : p;
    hasSelf = hasSelf || q.self;
    people.push(q);
    byId.set(q.id, q);
    byKey.set(personKey(q), q);
    idMap.set(p.id, q.id);
    added.push(q.name);
  }
  const hids = new Set(current.history.map((h) => h.id));
  const newOnes = [];
  for (const h of incoming.history) {
    if (hids.has(h.id)) continue;
    hids.add(h.id);
    const pid = h.personId && idMap.has(h.personId) ? idMap.get(h.personId) : h.personId;
    newOnes.push(pid === h.personId ? h : { ...h, personId: pid });
  }
  const room = Math.max(0, LIMITS.history - current.history.length);
  const take = newOnes.sort(newestFirst).slice(0, room);
  const history = [...current.history, ...take].sort(newestFirst);
  const base = fresh ? incSettings : curSettings;
  const ids = new Set(people.map((p) => p.id));
  const activeId = [curSettings.activeId, idMap.get(incSettings.activeId)].find((id) => id && ids.has(id)) || people[0]?.id || null;
  return {
    mode,
    state: { people, history, settings: { ...base, activeId } },
    idMap,
    fresh,
    people: { added, same, full },
    history: { added: take.length, same: incoming.history.length - newOnes.length, dropped: newOnes.length - take.length },
    removed: { people: 0, history: 0 },
  };
}

/** 依人存的設定：人的代號換成手機上的（合併時同一個人在兩支手機的代號不一樣） */
function remapPrefs(prefs, idMap) {
  const out = { ...prefs };
  for (const [key, m] of Object.entries(PERSON_MAPS)) {
    if (!out[key]) continue;
    const entries = [];
    const seen = new Set();
    for (const [k, v] of Object.entries(out[key])) {
      const pid = m.personOf(k);
      const nk = pid && idMap.has(pid) ? m.rekey(k, idMap.get(pid)) : k;
      if (seen.has(nk)) continue;
      seen.add(nk);
      entries.push([nk, v]);
    }
    out[key] = Object.fromEntries(entries);
  }
  return out;
}

/**
 * 匯入後各工具設定要寫成什麼（只回要寫的鍵）。
 * merge：新手機整份用備份檔的；不然手機上有的保留、沒有的才用備份檔的；
 *   依人存的（回歸盤地點、塔羅心得、準度紀錄）一筆一筆補，手機上的同一筆不蓋掉。
 * replace：備份檔有的鍵整個換掉，備份檔沒有的保留手機上的。
 */
export function planPrefs(local, incoming, plan) {
  const loc = sanitizePrefs(local);
  const inc = remapPrefs(sanitizePrefs(incoming), plan.idMap);
  const out = [];
  for (const key of Object.keys(inc)) {
    if (plan.mode === 'replace' || plan.fresh || loc[key] === undefined) {
      out.push([key, inc[key]]);
      continue;
    }
    const m = PERSON_MAPS[key];
    if (!m) continue;
    // 手機上的排前面：名單上限、心得只留 60 天時，先丟的是備份檔多出來的
    const mine = loc[key];
    const merged = m.keep([...Object.entries(mine), ...Object.entries(inc[key]).filter(([k]) => mine[k] === undefined)]);
    if (merged.some(([k]) => mine[k] === undefined)) out.push([key, Object.fromEntries(merged)]);
  }
  return Object.fromEntries(out);
}

// ── 畫面上的文字（放在這裡才能在 Node 測數字對不對）

// 名字放在括號裡、前面先講人數：名單上的人常叫「我」「媽媽」，直接接在句子裡會讀成「我手機上已經有」
const names = (list, max = 3) => `${list.slice(0, max).join('、')}${list.length > max ? '…' : ''}`;
const pad = (n) => String(n).padStart(2, '0');

/** 這個備份檔裡有什麼：匯出時間、名單、紀錄、工具設定 */
export function describeBackup(v) {
  const { people, history, prefs } = v.value;
  const d = v.exportedAt;
  const when = d ? `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())} 匯出` : '';
  const counts = [`名單 ${people.length} 人`, `紀錄 ${history.length} 筆`, Object.keys(prefs).length ? `工具設定 ${Object.keys(prefs).length} 項` : ''];
  return {
    summary: [when, ...counts].filter(Boolean).join('・'),
    people: people.length ? `名單：${names(people.map((p) => (p.self && p.name !== '我' ? `${p.name}（我）` : p.name)), 6)}` : '',
    skipped: v.skipped ? `有 ${v.skipped} 筆格式不正確，會略過${v.skippedPeople.length ? `（${names(v.skippedPeople)}）` : ''}` : '',
  };
}

/** 按下去之前先講會發生什麼事 */
export function planText(plan) {
  const { people: p, history: h } = plan;
  if (plan.mode === 'replace') {
    return `全部取代：手機上現在的名單、紀錄、設定換成備份檔的（名單 ${p.added.length} 人、紀錄 ${h.added} 筆）${plan.removed.people || plan.removed.history ? `；手機上另外的 ${plan.removed.people} 人、${plan.removed.history} 筆紀錄會刪掉` : ''}。`;
  }
  const parts = [`合併：新增名單 ${p.added.length} 人、紀錄 ${h.added} 筆`];
  if (p.same.length) parts.push(`${p.same.length} 人手機上已經有（${names(p.same)}），保留手機上的`);
  if (p.full.length) parts.push(`名單最多 ${LIMITS.people} 人，${p.full.length} 人加不進來（${names(p.full)}）`);
  if (h.dropped) parts.push(`紀錄最多 ${LIMITS.history} 筆，備份檔較舊的 ${h.dropped} 筆放不下`);
  return `${parts.join('；')}。`;
}

/**
 * 匯入完的結果（提示訊息和結果欄共用）。
 * prefs：{written, failed}；寫不進手機的設定要講，不能說「已匯入」卻少東西。
 */
export function resultText(plan, { skipped = 0, prefs = { written: 0, failed: 0 } } = {}) {
  const { people: p, history: h } = plan;
  const head = `已匯入：名單 ${p.added.length} 人、紀錄 ${h.added} 筆${prefs.written ? `、工具設定 ${prefs.written} 項` : ''}`;
  const notes = [];
  if (p.same.length) notes.push(`${p.same.length} 人手機上已經有，保留手機上的`);
  if (p.full.length) notes.push(`名單已滿，${p.full.length} 人沒有加進來（${names(p.full)}）`);
  if (h.dropped) notes.push(`紀錄已滿 ${LIMITS.history} 筆，較舊的 ${h.dropped} 筆沒有匯入`);
  if (skipped) notes.push(`略過 ${skipped} 筆格式不正確的資料`);
  if (prefs.failed) notes.push(`${prefs.failed} 項工具設定沒存進手機（空間不足）`);
  return notes.length ? `${head}；${notes.join('；')}` : head;
}

