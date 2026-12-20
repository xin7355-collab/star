// 解惑的起卦紀錄：存什麼、怎麼驗證、怎麼重算，以及「同一件事 24 小時內又問」怎麼認。
//
// ・只存重算不出來的東西：起卦方式、起卦時間（台灣時間）、困擾類型、問事的人的性別（問感情、問另一半時六爻要看哪一爻）、
//   問誰（家人、人際兩類；沒有這一欄的舊紀錄照以前的取法）、三個數字／六次銅錢／看到聽到的選項。卦、吉凶、應期都不存，打開時用現在的規則重算：
//   存結果的話，規則修正後舊紀錄會一直留著舊答案（規格報告第 6 節）。
// ・RULES 是規則的版本。同一組參數算出來的卦、吉凶、用神、應期只要有變，就要換下一版——
//   tests/iching-log.test.js 用一組固定參數的結果當指紋，規則變了卻忘了換版本，測試會失敗。
//   紀錄的版本和現在不同時，畫面註明「用新規則重算」，不把新答案冒充成當時的答案。
// ・備份檔是不受信任的輸入：紀錄裡的參數一律走 sanitizeCast 白名單，型別、範圍不對就整筆當成不能重開。
// ・同一件事＝困擾類型一樣、問題文字（去掉空白、標點、大小寫）一樣，兩次都沒寫問題也算。
//   「最近起的卦」只存問題的指紋（雜湊），不存問題文字；文字只有使用者按「存到紀錄」才會存。
//   換句話問同一件事認不出來：用字詞相似度去猜，猜錯時會把不同的事擋下來，比漏掉更煩。

import { castByTime, castByNumbers, castByOmen, OMEN_PEOPLE, OMEN_ANIMALS, OMEN_DIRECTIONS, OMEN_POSTURES } from './iching.js';
import { castByCoins } from './iching-coins.js';
import { TOPICS, WHOM } from './jiehuo.js';

// iching-2（V2 第 1 輪）：23 點以後起卦，六爻應期從隔天找（C2）；家人、人際可以選問誰（C1，沒選的照舊）
export const RULES = 'iching-2';
export const DAY_MS = 24 * 60 * 60 * 1000;
export const RECENT_MAX = 20;
export const Q_MAX = 200;

export const METHODS = [
  { id: 'time', label: '現在時間' },
  { id: 'numbers', label: '三個數字' },
  { id: 'coins', label: '擲銅錢' },
  { id: 'omen', label: '看到聽到' },
];

export const RANGES = [
  { id: '7', label: '最近 7 天', days: 7 },
  { id: '30', label: '最近 30 天', days: 30 },
  { id: '365', label: '最近一年', days: 365 },
  { id: 'all', label: '全部', days: null },
];

/**
 * 《周易・蒙》卦辭（原文和 iching-zhouyi-data.js 的蒙卦一字不差，測試會比對）。
 * 出處不寫「卦辭」：提醒卡是給一般人看的，一出現術語就會多一顆「名詞白話」把標題擠成兩行
 */
export const REPEAT = {
  quote: '初筮告，再三瀆，瀆則不告。',
  source: '出自《周易》蒙卦',
  plain: '第一次誠心來問，卦會回答；同一件事一問再問，是不信第一次的答案，再問也問不出東西。所以第一次的結果最有參考價值。',
};

/** 整數（數字欄位的字串也收，小數照起卦的算法捨去）；不在範圍內回傳 null */
const toInt = (v, min, max) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const t = Math.trunc(n);
  return t >= min && t <= max ? t : null;
};
const pick = (list, id) => (typeof id === 'string' && list.some((x) => x.id === id) ? id : null);

function sanitizeWhen(w) {
  if (!w || typeof w !== 'object') return null;
  const when = { y: toInt(w.y, 1900, 2100), m: toInt(w.m, 1, 12), d: toInt(w.d, 1, 31), h: toInt(w.h, 0, 23), mi: toInt(w.mi, 0, 59) };
  if (Object.values(when).includes(null)) return null;
  // 2 月 30 日這種不存在的日子：農曆換算會默默換到下個月，起出另一卦
  return new Date(Date.UTC(when.y, when.m - 1, when.d)).getUTCDate() === when.d ? when : null;
}

function sanitizeOmen(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.kind === 'count') {
    const n = toInt(o.n, 1, 9999);
    return n ? { kind: 'count', n } : null;
  }
  if (o.kind === 'sound') {
    const n = toInt(o.n, 1, 9999);
    const blank = o.n2 === undefined || o.n2 === null || o.n2 === '';
    const n2 = blank ? null : toInt(o.n2, 1, 9999);
    return n && (blank || n2) ? { kind: 'sound', n, n2 } : null;
  }
  if (o.kind === 'person' || o.kind === 'animal') {
    const who = pick(o.kind === 'person' ? OMEN_PEOPLE : OMEN_ANIMALS, o.who);
    const dir = pick(OMEN_DIRECTIONS, o.dir);
    const posture = pick(OMEN_POSTURES, o.posture) || 'stand';
    return who && dir ? { kind: o.kind, who, dir, posture } : null;
  }
  return null;
}

/**
 * 起卦參數白名單：畫面的輸入、紀錄、備份檔都走這裡。不合法回傳 null。
 * whom（問誰）只在家人、人際兩類、而且是那一類的選項時才收，其他情況不放這一欄：舊紀錄白名單後的樣子和以前一模一樣，
 * 「存過沒有」比對 JSON 時不會因為多一個 null 欄位就認不出來
 * @returns {{method:string, when:{y,m,d,h,mi}, topic:string, g:'男'|'女'|null, whom?:string, nums?:number[], coins?:number[], omen?:object}|null}
 */
export function sanitizeCast(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const method = pick(METHODS, d.method);
  const topic = pick(TOPICS, d.topic);
  const when = sanitizeWhen(d.when);
  if (!method || !topic || !when) return null;
  const out = { method, when, topic, g: d.g === '男' || d.g === '女' ? d.g : null };
  const whom = pick(WHOM[topic] || [], d.whom);
  if (whom) out.whom = whom;
  if (method === 'numbers') {
    const nums = Array.isArray(d.nums) && d.nums.length === 3 ? d.nums.map((n) => toInt(n, 1, 9999)) : [null];
    if (nums.includes(null)) return null;
    out.nums = nums;
  } else if (method === 'coins') {
    const coins = Array.isArray(d.coins) && d.coins.length === 6 ? d.coins.map((n) => toInt(n, 6, 9)) : [null];
    if (coins.includes(null)) return null;
    out.coins = coins;
  } else if (method === 'omen') {
    out.omen = sanitizeOmen(d.omen);
    if (!out.omen) return null;
  }
  return out;
}

/** 照參數起卦（用現在的規則）。輸入不合法時回傳 {ok:false, error}，錯誤訊息是給使用者看的 */
export function castOf(p) {
  if (p.method === 'numbers') return castByNumbers(...(Array.isArray(p.nums) ? p.nums : []), p.when);
  if (p.method === 'coins') return castByCoins(p.coins);
  if (p.method === 'omen') return castByOmen(p.omen, p.when);
  return castByTime(p.when);
}

/**
 * 畫面按「起卦」：先起卦（輸入錯誤由各起卦法給白話的錯誤訊息），成功再整理出要存的參數
 * @returns {{ok:true, cast:object, params:object}|{ok:false, error:string}}
 */
export function castFromInput(raw) {
  const params = sanitizeCast(raw);
  const cast = castOf(params || raw);
  if (!cast.ok) return cast;
  if (!params) return { ok: false, error: '起卦的資料不完整（困擾類型或時間不對），請重新整理頁面再試一次。' };
  return { ok: true, cast, params };
}

/** 存進紀錄的 detail：參數＋規則版本＋問題（使用者按「存到紀錄」才存文字） */
export function recordDetail(params, q = '') {
  return { ...params, rules: RULES, q: String(q).trim().slice(0, Q_MAX) };
}

/**
 * 這一卦（同一組參數）是不是已經存進紀錄：重複起卦時打開第一次的結果，存過的不再給「存到紀錄」，免得存成兩筆。
 * 兩邊都走 sanitizeCast，欄位順序固定，直接比 JSON 字串。
 */
export function isSaved(history, params) {
  const key = JSON.stringify(sanitizeCast(params));
  return key !== 'null' && (Array.isArray(history) ? history : []).some((e) => e && e.type === 'jiehuo' && JSON.stringify(sanitizeCast(e.detail)) === key);
}

/** 問題的指紋：去掉空白、標點、符號、大小寫後取 32 位元 FNV-1a 雜湊；沒寫問題是空字串 */
export function questionKey(q) {
  const s = String(q || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
  if (!s) return '';
  let x = 0x811c9dc5;
  for (const ch of s) {
    x ^= ch.codePointAt(0);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x.toString(16).padStart(8, '0');
}

/** 最近起的卦（存在手機的設定裡）：只留 24 小時內、最多 RECENT_MAX 筆，壞掉的丟掉 */
export function pruneRecent(list, now) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object' || !Number.isFinite(e.at) || e.at > now || now - e.at >= DAY_MS) continue;
    const params = sanitizeCast(e.params);
    if (!params || typeof e.qk !== 'string' || !/^([0-9a-f]{8})?$/.test(e.qk)) continue;
    out.push({ at: e.at, qk: e.qk, params });
    if (out.length >= RECENT_MAX) break;
  }
  return out;
}

/** 起了一卦就記一筆（新的在前） */
export function pushRecent(list, { params, q }, now) {
  return [{ at: now, qk: questionKey(q), params }, ...pruneRecent(list, now)].slice(0, RECENT_MAX);
}

/**
 * 24 小時內有沒有問過同一件事：回傳第一次（古書「初筮告」以第一次為準）和這段時間問了幾次。
 * 問誰也要一樣：都沒寫問題時，問子女、問長輩是兩件事（以前會把第二次當成重問、拿出第一次問子女的結果）
 * @returns {{first:{at:number, params:object}, count:number}|null}
 */
export function findRepeat(list, { topic, whom = null, q }, now) {
  const qk = questionKey(q);
  const same = pruneRecent(list, now).filter((e) => e.params.topic === topic && (e.params.whom || null) === (whom || null) && e.qk === qk);
  if (!same.length) return null;
  return { first: same[same.length - 1], count: same.length };
}

/** 「3 小時前」「25 分鐘前」「剛剛」 */
export function agoText(at, now) {
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return '剛剛';
  if (min < 60) return `${min} 分鐘前`;
  return `${Math.floor(min / 60)} 小時前`;
}

/**
 * 查詢紀錄裡的解惑紀錄，整理成可以篩選、可以重開的樣子。
 * 舊版存的紀錄沒有參數，不能重開：方法從摘要開頭猜（擲銅錢・、看到聽到・；時間和數字分不出來），類型從標題開頭猜。
 */
export function logEntries(history) {
  return (Array.isArray(history) ? history : []).filter((e) => e && e.type === 'jiehuo').map((e) => {
    const d = e.detail && typeof e.detail === 'object' ? e.detail : {};
    const params = sanitizeCast(d);
    const title = typeof e.title === 'string' ? e.title : '';
    const summary = typeof e.summary === 'string' ? e.summary : '';
    const guessMethod = summary.startsWith('擲銅錢・') ? 'coins' : summary.startsWith('看到聽到・') ? 'omen' : null;
    const guessTopic = (TOPICS.find((t) => title.startsWith(`${t.label}・`)) || { id: null }).id;
    return {
      entry: e,
      params,
      method: params ? params.method : guessMethod,
      topic: params ? params.topic : guessTopic,
      q: params && typeof d.q === 'string' ? d.q.slice(0, Q_MAX) : '',
      oldRules: Boolean(params) && d.rules !== RULES,
    };
  });
}

/** 依期間、起卦方式、困擾類型篩選（'all'＝不限）；方法或類型猜不出來的舊紀錄只在「全部」出現 */
export function filterLog(items, { range = 'all', method = 'all', topic = 'all' } = {}, now = Date.now()) {
  const r = RANGES.find((x) => x.id === range) || RANGES[RANGES.length - 1];
  const since = r.days === null ? -Infinity : now - r.days * DAY_MS;
  return items.filter((x) => Date.parse(x.entry.at) >= since
    && (method === 'all' || x.method === method)
    && (topic === 'all' || x.topic === topic));
}
