// 興趣與性格測驗的計分與驗證：每一題算在哪一項、是不是反向題，沒有題目的文字。
// 為什麼從 quiz.js 拆出來：名單（records.js）每次打開 App 都要驗證測驗結果（改過的答案和分數對不上時照答案重算），
// 原本整份題目和六型、五大性格的說明（7.5KB gzip）也跟著下載，打開測驗才用得到。
// quiz.js 照舊匯出這裡的函式，工具與測試的 import 不用改。

export const QUIZ_VERSION = 1;
export const RIASEC_ORDER = ['R', 'I', 'A', 'S', 'E', 'C'];
export const BIG5_ORDER = ['E', 'A', 'C', 'S', 'O'];

/**
 * 每一題算在哪一項（順序和 quiz.js 的 QUESTIONS 一樣，tests/quiz.test.js 逐題比對）：
 * 興趣 36 題六型輪流；性格 20 題五項輪流，r＝反向題（下面那一串 1）
 */
export const ITEM_KEYS = [
  ...Array.from({ length: 36 }, (_, i) => ({ part: 'interest', type: RIASEC_ORDER[i % 6] })),
  ...[...'00010111010001111101'].map((r, i) => ({ part: 'personality', trait: BIG5_ORDER[i % 5], r: r === '1' })),
];

const pct = (sum, n) => Math.round(((sum - n) / (n * 4)) * 100); // 每題 1～5 分 → 0～100
export const isAnswer = (a) => Number.isInteger(a) && a >= 1 && a <= 5;

/** 某一項（何倫的一型或五大性格的一項）是第幾題：k＝'ri'（何倫）或 'b5'（五大性格） */
export function itemsOf(k, t) {
  const out = [];
  ITEM_KEYS.forEach((q, i) => {
    if ((k === 'ri' && q.part === 'interest' && q.type === t) || (k === 'b5' && q.part === 'personality' && q.trait === t)) out.push(i);
  });
  return out;
}

/** 一題的「越高越像這一項」分數：性格的反向題要倒過來算 */
export const itemValue = (q, a) => (q.part === 'personality' && q.r ? 6 - a : a);

/** 一項的分數（這一項的題目都答了才算，否則回傳 null） */
function dimScore(k, t, answers) {
  const idx = itemsOf(k, t);
  if (!idx.every((i) => isAnswer(answers[i]))) return null;
  return pct(idx.reduce((sum, i) => sum + itemValue(ITEM_KEYS[i], answers[i]), 0), idx.length);
}

/**
 * 計分。answers：和 QUESTIONS 同順序的 1～5（必須全部作答）；結果連每一題的答案一起存，之後可以逐題改
 * @returns {{v:number, at:string, riasec:Record<string,number>, big5:Record<string,number>, answers:number[]}|null}
 */
export function scoreQuiz(answers, at = '') {
  if (!Array.isArray(answers) || answers.length !== ITEM_KEYS.length || !answers.every(isAnswer)) return null;
  const riasec = Object.fromEntries(RIASEC_ORDER.map((t) => [t, dimScore('ri', t, answers)]));
  const big5 = Object.fromEntries(BIG5_ORDER.map((t) => [t, dimScore('b5', t, answers)]));
  return { v: QUIZ_VERSION, at, riasec, big5, answers: [...answers] };
}

/**
 * 改了某幾題的答案（或舊版結果補做了某一項的題目）之後重算：題目都答了的項目照答案重算，其他項目維持原本的分數。
 * answers 可以有 null（舊版結果沒存的題目）
 */
export function rescoreQuiz(quiz, answers) {
  const riasec = Object.fromEntries(RIASEC_ORDER.map((t) => [t, dimScore('ri', t, answers) ?? quiz.riasec[t]]));
  const big5 = Object.fromEntries(BIG5_ORDER.map((t) => [t, dimScore('b5', t, answers) ?? quiz.big5[t]]));
  return { ...quiz, riasec, big5, answers: answers.map((a) => (isAnswer(a) ? a : null)) };
}

/**
 * 存進名單前的白名單：分數（0～100 的整數）、日期、每一題的答案（1～5 或 null）。
 * 答案和分數對不上時以答案為準（題目都答了的項目重算），避免改過的答案和顯示的分數不一致
 */
export function sanitizeQuiz(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== QUIZ_VERSION) return null;
  const nums = (obj, keys) => {
    if (!obj || typeof obj !== 'object') return null;
    const out = {};
    for (const k of keys) {
      const n = obj[k];
      if (!Number.isInteger(n) || n < 0 || n > 100) return null;
      out[k] = n;
    }
    return out;
  };
  const riasec = nums(raw.riasec, RIASEC_ORDER);
  const big5 = nums(raw.big5, BIG5_ORDER);
  if (!riasec || !big5) return null;
  const at = typeof raw.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.at) ? raw.at : '';
  const base = { v: QUIZ_VERSION, at, riasec, big5 };
  const answers = Array.isArray(raw.answers) && raw.answers.length === ITEM_KEYS.length ? raw.answers.map((a) => (isAnswer(a) ? a : null)) : null;
  return answers && answers.some(isAnswer) ? rescoreQuiz(base, answers) : base;
}
