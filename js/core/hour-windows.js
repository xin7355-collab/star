// 時辰不確定模式的時辰候選、「大概時段」、推測時辰與人生大事的存檔格式。
// 只 import 時區換算（tz.js）：records.js、app.js（App 一開就載入）要用它驗證存檔、套用推測的時辰，不能把八字、紫微函式庫一起拉進來。

import { offsetMinutes, standardOffsetMinutes, localToUtcLenient } from './tz.js';

/**
 * 13 個候選：子時跨午夜，0–1 點（早子）和 23–24 點（晚子）在「23 點換日」的派別是不同的日柱，紫微也分成兩個序號，所以分開列。
 * 每個候選取該時辰的正中間（離換時辰的邊界一小時；早子、晚子取半小時），時鐘差幾十分鐘也不會跑到隔壁時辰。
 * h、mi 是「排盤用的標準時間」（日光節約時間另外換算）。
 */
export const HOUR_SLOTS = [
  { id: 'zi0', zhi: '子', name: '早子', label: '子時', range: '0–1 點', h: 0, mi: 30 },
  { id: 'chou', zhi: '丑', name: '丑', label: '丑時', range: '1–3 點', h: 2, mi: 0 },
  { id: 'yin', zhi: '寅', name: '寅', label: '寅時', range: '3–5 點', h: 4, mi: 0 },
  { id: 'mao', zhi: '卯', name: '卯', label: '卯時', range: '5–7 點', h: 6, mi: 0 },
  { id: 'chen', zhi: '辰', name: '辰', label: '辰時', range: '7–9 點', h: 8, mi: 0 },
  { id: 'si', zhi: '巳', name: '巳', label: '巳時', range: '9–11 點', h: 10, mi: 0 },
  { id: 'wu', zhi: '午', name: '午', label: '午時', range: '11–13 點', h: 12, mi: 0 },
  { id: 'wei', zhi: '未', name: '未', label: '未時', range: '13–15 點', h: 14, mi: 0 },
  { id: 'shen', zhi: '申', name: '申', label: '申時', range: '15–17 點', h: 16, mi: 0 },
  { id: 'you', zhi: '酉', name: '酉', label: '酉時', range: '17–19 點', h: 18, mi: 0 },
  { id: 'xu', zhi: '戌', name: '戌', label: '戌時', range: '19–21 點', h: 20, mi: 0 },
  { id: 'hai', zhi: '亥', name: '亥', label: '亥時', range: '21–23 點', h: 22, mi: 0 },
  { id: 'zi1', zhi: '子', name: '晚子', label: '子時', range: '23–24 點', h: 23, mi: 30 },
];

/** 排盤用的時（0–23）落在哪個候選 */
export function slotOfHour(h) {
  if (h === 23) return 'zi1';
  if (h === 0) return 'zi0';
  return HOUR_SLOTS[Math.floor((h + 1) / 2)].id;
}

/**
 * 家人記得的大概時段（「早上生的」「半夜生的」）：是真的資訊，可以縮小範圍、存起來；
 * 和「用個性去猜時辰」不同，不會挑出一張最像你的盤。
 */
export const HOUR_WINDOWS = [
  { id: '', label: '不知道（13 個時辰都看）', slots: HOUR_SLOTS.map((s) => s.id) },
  { id: 'midnight', label: '半夜（23 點到 3 點）', slots: ['zi0', 'chou', 'zi1'] },
  { id: 'dawn', label: '清晨（3 點到 7 點）', slots: ['yin', 'mao'] },
  { id: 'morning', label: '上午（7 點到 11 點）', slots: ['chen', 'si'] },
  { id: 'noon', label: '中午（11 點到 13 點）', slots: ['wu'] },
  { id: 'afternoon', label: '下午（13 點到 17 點）', slots: ['wei', 'shen'] },
  { id: 'evening', label: '傍晚（17 點到 19 點）', slots: ['you'] },
  { id: 'night', label: '晚上（19 點到 23 點）', slots: ['xu', 'hai'] },
  { id: 'day', label: '白天（7 點到 17 點）', slots: ['chen', 'si', 'wu', 'wei', 'shen'] },
  { id: 'dark', label: '夜裡（19 點到隔天 7 點）', slots: ['zi0', 'chou', 'yin', 'mao', 'xu', 'hai', 'zi1'] },
];

/** 存檔白名單：只收清單裡的代碼，不認得就當「不知道」 */
export const sanitizeHourWindow = (v) => (typeof v === 'string' && v && HOUR_WINDOWS.some((w) => w.id === v) ? v : '');


// ── 候選時辰換成排盤用的出生資料（時辰對照、推測時辰都用）

/** 出生那天當地中午的 UTC 毫秒與標準時差（分鐘）：和 bazi.js baziClock 同一套（tz.js standardOffsetMinutes） */
const noonOf = (date, tz) => localToUtcLenient({ ...date, h: 12, mi: 0 }, tz);
const stdOfDay = (date, tz) => standardOffsetMinutes(noonOf(date, tz), tz);

/**
 * 候選時辰的出生資料：h、mi 是排盤用的標準時間。出生那天如果是日光節約時間，換成當時的鐘面時間再交給排盤
 * （排盤會再扣回去）；晚子時加一小時可能變成隔天的鐘面時間，日期也一起換。
 */
export function slotInput(input, slot) {
  const { y, m, d } = input.date;
  const std = stdOfDay(input.date, input.tz);
  const utcMs = Date.UTC(y, m - 1, d, slot.h, slot.mi) - std * 60000;
  const off = offsetMinutes(utcMs, input.tz);
  const local = new Date(utcMs + off * 60000);
  return {
    utcMs,
    input: {
      ...input,
      date: { y: local.getUTCFullYear(), m: local.getUTCMonth() + 1, d: local.getUTCDate() },
      time: { h: local.getUTCHours(), mi: local.getUTCMinutes() },
      // 日光節約結束那一小時會出現兩次：用第一次（還是夏令）或第二次（已回標準）由實際時差決定
      fold: off > std ? 0 : 1,
    },
  };
}

/** 出生那天是不是日光節約時間（畫面要提醒：出生證明上的鐘面時間要減 1 小時才是這裡的範圍） */
export function isDstDay(input) {
  const noon = noonOf(input.date, input.tz);
  return offsetMinutes(noon, input.tz) > standardOffsetMinutes(noon, input.tz);
}

// ── 推測的時辰（使用者要求：早期常晚報戶口、沒有出生紀錄，想用推測的）
// 存在名單的 hourGuess，不改出生資料（raw）：「我的」編輯表單存檔會重建 raw，推測的時間放進 raw 會悄悄變成「真的時間」。

export const GUESS_BY = { quiz: '個性（測驗）', events: '人生大事' };

/** 推測時辰的白名單：時辰代碼、用了哪些線索、哪一天推的 */
export function sanitizeHourGuess(g) {
  if (!g || typeof g !== 'object') return null;
  if (!HOUR_SLOTS.some((s) => s.id === g.slot)) return null;
  const by = Array.isArray(g.by) ? [...new Set(g.by.filter((x) => Object.hasOwn(GUESS_BY, x)))] : [];
  if (!by.length) return null;
  const at = typeof g.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.at) ? g.at : '';
  return { slot: g.slot, by, at };
}

/**
 * 沒有出生時間、但採用了推測的時辰：用那個時辰的正中間排盤，並在出生資料上標 timeGuess，
 * 畫面看到它就提醒「時間是推測的」。base 是沒有時間的出生資料（readRaw 的結果）
 */
export function applyHourGuess(base, guess) {
  const slot = guess ? HOUR_SLOTS.find((s) => s.id === guess.slot) : null;
  if (!base || base.time || !slot) return base;
  const { input } = slotInput({ ...base, tz: base.tz || 'Asia/Taipei' }, slot);
  return { ...input, timeGuess: { slot: slot.id, label: slot.label, name: slot.name, range: slot.range, by: guess.by } };
}

// ── 人生大事（推測時辰的另一種線索）：哪一年發生什麼事，對到紫微的哪一宮
// pol：好事看流年化祿、化權、化科進那一宮，壞事看流年化忌，兩種都可能的看四化任何一個；minAge：隨機年份對照時的最小年齡
export const LIFE_EVENTS = [
  { id: 'marry', label: '結婚', palace: '夫妻', pol: 'good', minAge: 16 },
  { id: 'split', label: '分手或離婚', palace: '夫妻', pol: 'bad', minAge: 16 },
  { id: 'child', label: '生小孩', palace: '子女', pol: 'good', minAge: 16 },
  { id: 'job', label: '換工作或創業', palace: '官祿', pol: 'any', minAge: 15 },
  { id: 'promote', label: '升遷、考上學校或證照', palace: '官祿', pol: 'good', minAge: 12 },
  { id: 'move', label: '搬家或買房', palace: '田宅', pol: 'any', minAge: 1 },
  { id: 'abroad', label: '出國或到外地生活', palace: '遷移', pol: 'any', minAge: 1 },
  { id: 'ill', label: '重病、開刀或受傷', palace: '疾厄', pol: 'bad', minAge: 0 },
  { id: 'loss', label: '破財或負債', palace: '財帛', pol: 'bad', minAge: 16 },
  { id: 'gain', label: '賺到一大筆錢', palace: '財帛', pol: 'good', minAge: 16 },
  { id: 'elder', label: '家中長輩重病或離世', palace: '父母', pol: 'bad', minAge: 0 },
];
export const LIFE_EVENTS_MAX = 12;

/** 人生大事的白名單：只收清單裡的事、合理的西元年，同一件事同一年只留一次，最多 12 件 */
export function sanitizeLifeEvents(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object' || !LIFE_EVENTS.some((x) => x.id === e.type)) continue;
    const year = Number(e.year);
    if (!Number.isInteger(year) || year < 1900 || year > 2200) continue;
    if (out.some((x) => x.type === e.type && x.year === year)) continue;
    out.push({ type: e.type, year });
    if (out.length >= LIFE_EVENTS_MAX) break;
  }
  return out.sort((a, b) => a.year - b.year);
}
