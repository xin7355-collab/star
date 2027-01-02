// 本機紀錄（名單、查詢紀錄、設定）的資料規則。只存在使用者手機，不上傳。
// 這裡是純邏輯（不碰 localStorage／畫面），方便在 Node 測試；讀寫由 js/ui/records-store.js 負責。
// 手機上存的資料和匯入的備份檔都視為不受信任的輸入：只收白名單欄位、檢查型別與長度、限制筆數，其餘一律丟棄。
// 備份檔的產生、讀檔、合併在 js/core/backup.js（用到才載入，不算進第一次開啟的下載量）。

import { sanitizePalm } from './palm-fields.js';
import { sanitizeQuiz } from './quiz-score.js';
import { sanitizeCareer } from './career-sanitize.js';
import { sanitizeHourWindow, sanitizeHourGuess, sanitizeLifeEvents } from './hour-windows.js';

export const SCHEMA = 1;
export const LIMITS = { people: 50, history: 300, name: 20, title: 60, summary: 400, detailBytes: 4000, note: 200 };
export const HISTORY_TYPES = ['fortune', 'match', 'tarot', 'bazi', 'liunian', 'ziwei', 'humandesign', 'maya', 'numerology', 'chenggu', 'name', 'reading', 'lottery', 'blood', 'career', 'fengshui', 'jiehuo', 'family', 'palm', 'people'];
// 「我的」紀錄清單上的類別標籤。和類別清單放在一起：以前標籤表放在畫面檔、新增類別時沒跟著補，
// 家人關係、掌紋、解惑等 9 種紀錄顯示成英文代號（family、palm…）。tests/records.test.js 檢查兩邊一一對應
export const HISTORY_LABEL = {
  fortune: '運勢', match: '配對', tarot: '塔羅', bazi: '八字', liunian: '流年', ziwei: '紫微', humandesign: '人類圖', maya: '瑪雅', numerology: '生命靈數',
  chenggu: '稱骨', name: '姓名', reading: '綜合解讀', lottery: '偏財樂透', blood: '血型', career: '工作', fengshui: '開運佈置',
  jiehuo: '解惑', family: '家人關係', palm: '掌紋', people: '需要的人',
};

// 和「我」的關係：只存代碼，顯示時再配性別（父母＋男＝父親）。空字串＝沒填
export const RELATIONS = [
  { id: 'spouse', label: '配偶、伴侶' },
  { id: 'parent', label: '父母', m: '父親', f: '母親' },
  { id: 'child', label: '子女', m: '兒子', f: '女兒' },
  { id: 'sibling', label: '兄弟姊妹', m: '兄弟', f: '姊妹' },
  { id: 'elder', label: '祖父母、長輩' },
  { id: 'relative', label: '其他親戚' },
  { id: 'friend', label: '朋友' },
  { id: 'colleague', label: '同事、主管' },
];

/** 關係的顯示名稱：有性別就說「父親／母親」，沒有就說「父母」 */
export function relationLabel(relation, gender) {
  const r = RELATIONS.find((x) => x.id === relation);
  if (!r) return '';
  if (gender === '男' && r.m) return r.m;
  if (gender === '女' && r.f) return r.f;
  return r.label;
}

export const ID_RE = /^[a-z]{1,2}-[0-9a-f]{8,32}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function newId(prefix = 'p') {
  const buf = new Uint8Array(8);
  globalThis.crypto.getRandomValues(buf);
  return `${prefix}-${Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const int = (v, min, max) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d{1,5}$/.test(v.trim()) ? parseInt(v, 10) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const num = (v, min, max) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
// 喜好筆記（每個人的卡片 #284）：使用者自己打的字，留換行、去掉其他控制字元，照字數（不是位元組）截在 200 字。
// 用 Array.from 數字數：一個表情符號在 JavaScript 字串裡佔兩格，用 slice 截會切出半個、變成亂碼
const note = (v) => (typeof v === 'string' ? Array.from(v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim()).slice(0, LIMITS.note).join('').trim() : '');
const isoTime = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);

/**
 * 出生資料（表單原始值）白名單。calendar='lunar' 時另存換算好的國曆 solar，
 * 這樣 App 開啟時不必先載入農曆函式庫就能算星盤。
 */
export function sanitizeRaw(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const calendar = raw.calendar === 'lunar' ? 'lunar' : 'solar';
  const out = {
    calendar,
    era: raw.era === 'ad' ? 'ad' : 'roc',
    year: int(raw.year, -100, 2200),
    month: int(raw.month, 1, 12),
    day: int(raw.day, 1, 31),
    leap: calendar === 'lunar' ? raw.leap === true : false,
    knowTime: raw.knowTime === true,
    time: typeof raw.time === 'string' && TIME_RE.test(raw.time) ? raw.time : '',
    placeId: /^[a-z]{2,20}$/.test(String(raw.placeId || '')) ? raw.placeId : 'taipei',
    lat: num(raw.lat, -90, 90),
    lon: num(raw.lon, -180, 180),
    tz: typeof raw.tz === 'string' && /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(raw.tz) && raw.tz.length <= 40 ? raw.tz : 'Asia/Taipei',
    fold: raw.fold === 0 || raw.fold === 1 ? raw.fold : null,
    solar: null,
  };
  if (out.year === null || out.month === null || out.day === null) return null;
  if (out.knowTime && !out.time) out.knowTime = false;
  if (calendar === 'lunar') {
    const s = raw.solar || {};
    const solar = { y: int(s.y, 1900, 2100), m: int(s.m, 1, 12), d: int(s.d, 1, 31) };
    if (solar.y === null || solar.m === null || solar.d === null) return null;
    out.solar = solar;
  }
  return out;
}

// 藝名、筆名、常用名：姓名學另外分析、和本名並排比較（不影響其他命理）
export const ALT_NAME_KINDS = ['藝名', '筆名', '常用名'];
const ALT_NAME_MAX = 3;

/** 其他名字的白名單：只收 2～6 個中文字、不重複、最多 3 個；種類不認得就當「常用名」 */
export function sanitizeAltNames(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const a of list) {
    if (!a || typeof a !== 'object') continue;
    const name = typeof a.name === 'string' ? a.name.trim() : '';
    if (!/^\p{Script=Han}{2,6}$/u.test(name) || out.some((x) => x.name === name)) continue;
    out.push({ kind: ALT_NAME_KINDS.includes(a.kind) ? a.kind : '常用名', name });
    if (out.length >= ALT_NAME_MAX) break;
  }
  return out;
}

/** 過去的年份（核對取用神用，ys-methods.js）：哪一年過得順 1、普通 0、不順 -1；一年一筆、照年份排，最多 12 年 */
export const PAST_MAX = 12;
function sanitizePastYears(list) {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const y = int(x && x.y, 1900, 2200);
    if (y === null || ![1, 0, -1].includes(x.v) || out.some((o) => o.y === y)) continue;
    out.push({ y, v: x.v });
    if (out.length >= PAST_MAX) break;
  }
  return out.sort((a, b) => a.y - b.y);
}

/** 改選的取用神（ys-methods.js 的 storedPick）：扶抑法是預設、不存；五行、四柱的格式不對就整筆不要，照預設 */
function sanitizeYs(v) {
  if (!v || typeof v !== 'object' || !['tiaohou', 'geju'].includes(v.method)) return null;
  const list = [v.primary, v.secondary, ...(Array.isArray(v.avoid) ? v.avoid.slice(0, 3) : [])];
  if (list.length < 3 || list.some((x) => typeof x !== 'string' || !/^[木火土金水]$/.test(x))) return null;
  if (typeof v.key !== 'string' || !/^\p{Script=Han}{6}(?:\p{Script=Han}{2}|－)$/u.test(v.key)) return null;
  return { method: v.method, primary: v.primary, secondary: v.secondary, avoid: list.slice(2), key: v.key };
}

export function sanitizePerson(p) {
  if (!p || typeof p !== 'object') return null;
  const raw = sanitizeRaw(p.raw);
  if (!raw) return null;
  return {
    id: typeof p.id === 'string' && ID_RE.test(p.id) ? p.id : newId('p'),
    name: str(p.name, LIMITS.name) || '未命名',
    gender: p.gender === '男' || p.gender === '女' ? p.gender : '',
    self: p.self === true,
    // 本名（姓名學用，只收 2～6 個中文字）；暱稱放在 name
    fullName: typeof p.fullName === 'string' && /^\p{Script=Han}{2,6}$/u.test(p.fullName.trim()) ? p.fullName.trim() : '',
    // 多胞胎出生順序：0＝不是多胞胎或沒填，1～5＝第幾個出生
    birthOrder: int(p.birthOrder, 0, 5) ?? 0,
    // 血型：只收 A、B、O、AB，沒填是空字串
    bloodType: ['A', 'B', 'O', 'AB'].includes(p.bloodType) ? p.bloodType : '',
    // 和「我」的關係（家人關係用）；「我」自己沒有這一欄
    relation: p.self !== true && RELATIONS.some((x) => x.id === p.relation) ? p.relation : '',
    // 掌紋選了哪些線形（只有選項代碼，照片從不儲存）；沒選就不多存這一欄
    ...(() => {
      const palm = sanitizePalm(p.palm);
      return palm ? { palm } : {};
    })(),
    // 藝名、筆名、常用名（姓名學用）；沒有就不多存這一欄
    ...(() => {
      const alt = sanitizeAltNames(p.altNames);
      return alt.length ? { altNames: alt } : {};
    })(),
    // 目前的工作、年資、想做的工作（工作選單的代碼，不收自由輸入的文字）；沒填就不多存這一欄
    ...(() => {
      const career = sanitizeCareer(p.career);
      return career ? { career } : {};
    })(),
    // 興趣與性格測驗的分數（只有 0～100 的分數和日期，不存每一題的答案）；沒做就不多存這一欄
    ...(() => {
      const quiz = sanitizeQuiz(p.quiz);
      return quiz ? { quiz } : {};
    })(),
    // 沒有出生時間時，家人記得的大概時段（時辰不確定模式用來縮小範圍）；填了時間就用不到，不存
    ...(() => {
      const hourWindow = raw.knowTime ? '' : sanitizeHourWindow(p.hourWindow);
      return hourWindow ? { hourWindow } : {};
    })(),
    // 推測的時辰（沒有出生時間時才用；填了真的時間就丟掉推測）和人生大事（推測時辰的線索，只存事件種類和年份）
    ...(() => {
      const hourGuess = raw.knowTime ? null : sanitizeHourGuess(p.hourGuess);
      return hourGuess ? { hourGuess } : {};
    })(),
    ...(() => {
      const lifeEvents = sanitizeLifeEvents(p.lifeEvents);
      return lifeEvents.length ? { lifeEvents } : {};
    })(),
    // 過去過得順不順的年份、改選的取用神（八字頁）；沒有就不多存這兩欄
    ...(() => {
      const pastYears = sanitizePastYears(p.pastYears);
      return pastYears.length ? { pastYears } : {};
    })(),
    ...(() => {
      const ys = sanitizeYs(p.ys);
      return ys ? { ys } : {};
    })(),
    // 喜好筆記：只存手機、備份檔會帶（分享圖卡不帶）；沒寫就不多存這一欄
    ...(() => {
      const text = note(p.note);
      return text ? { note: text } : {};
    })(),
    raw,
    createdAt: isoTime(p.createdAt) || new Date().toISOString(),
  };
}

export function sanitizeHistory(e) {
  if (!e || typeof e !== 'object' || !HISTORY_TYPES.includes(e.type)) return null;
  let detail = null;
  if (e.detail !== undefined && e.detail !== null) {
    try {
      const json = JSON.stringify(e.detail);
      if (json && new TextEncoder().encode(json).length <= LIMITS.detailBytes) detail = JSON.parse(json);
    } catch {
      detail = null;
    }
  }
  const at = isoTime(e.at);
  if (!at) return null;
  return {
    id: typeof e.id === 'string' && ID_RE.test(e.id) ? e.id : newId('h'),
    type: e.type,
    at,
    personId: typeof e.personId === 'string' && ID_RE.test(e.personId) ? e.personId : null,
    title: str(e.title, LIMITS.title),
    summary: str(e.summary, LIMITS.summary),
    detail,
  };
}

export function sanitizeSettings(s) {
  const o = s && typeof s === 'object' ? s : {};
  return {
    activeId: typeof o.activeId === 'string' && ID_RE.test(o.activeId) ? o.activeId : null,
    sect: o.sect === 2 ? 2 : 1,
    solarTime: o.solarTime === 'true' ? 'true' : 'standard',
    // 多胞胎的紫微借宮看法：sibling＝弟妹依序借兄弟宮、travel＝老二借遷移宮
    twinMethod: o.twinMethod === 'travel' ? 'travel' : 'sibling',
    // 生肖從哪天換（正月初一／立春）。這一欄 -90 才有：以前只有紫微年分界可以改成立春，改過的人就是要照立春換年，生肖跟著帶過來
    animalYear: (o.animalYear === undefined ? o.ziweiYear : o.animalYear) === 'exact' ? 'exact' : 'normal',
    // 派別：瑪雅曆算法（13 月亮曆／傳統馬雅曆）、紫微派別（通行／中州派）、紫微年分界（正月初一／立春）
    mayaCount: o.mayaCount === 'traditional' ? 'traditional' : 'dreamspell',
    ziweiSchool: o.ziweiSchool === 'zhongzhou' ? 'zhongzhou' : 'default',
    ziweiYear: o.ziweiYear === 'exact' ? 'exact' : 'normal',
    // 動畫強度：full 完整（含抽牌儀式）、lite 輕量（只留短的轉場）、off 關閉（和系統「減少動態效果」一樣）
    motion: ['lite', 'off'].includes(o.motion) ? o.motion : 'full',
    // 推算過程直接打開（ui/fold.js）：預設收著，先看老師的話
    openProcess: o.openProcess === true,
  };
}

/** 新增一筆紀錄到最前面，超過上限就丟掉最舊的 */
export function addHistory(list, entry, max = LIMITS.history) {
  const clean = sanitizeHistory({ at: new Date().toISOString(), ...entry });
  if (!clean) return list;
  return [clean, ...list.filter((x) => x.id !== clean.id)].slice(0, max);
}
