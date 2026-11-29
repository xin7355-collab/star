// 推測出生時辰（使用者要求：早期常晚報戶口、沒有出生紀錄，還是想用推測的）。
//
// 兩種線索，各自把候選時辰排一次，再合起來：
// 1. 個性：每個時辰的上升星座、紫微命宮主星說你的個性（綜合解讀同一套特質），和興趣與性格測驗逐句比：說中 +1、不像 −1。
// 2. 人生大事：每件事（結婚、生小孩、換工作…）發生的那一年，在每個時辰的紫微盤上有沒有「走到相關的宮位」：
//    流年命宮走到那一宮 +2、流年四化進那一宮 +1（好事看祿權科、壞事看忌）、大限在那一宮 +1。
//    這是命理老師校時辰常用的看法，本 App 整理成固定規則，不是查證過的方法。
//
// 為什麼要附「比亂猜好多少」：13 張盤挑最像的，一定挑得出一張（這也是本 App 原本不做推測的原因）。
// 所以把你的資料打亂重算幾百次——測驗分數換到別的面向、人生大事換成隨機的年份——看打亂後「最像的那張」有多常一樣像。
// 打亂了也常常一樣像，就代表這條線索和亂猜差不多。推出來的只是「最像的時辰」，畫面上一律標「推測」。
// 純函式（不載入函式庫），可在 Node 測試（tests/hour-guess.test.js）。

import { SIGN_DETAIL, ZIWEI_STARS, TAGS } from './reading-texts.js';
import { verdictOf } from './trait-check.js';
import { SIGNS } from './zodiac.js';
import { HOUR_SLOTS, LIFE_EVENTS } from './hour-windows.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const MUT = ['化祿', '化權', '化科', '化忌'];
const POINT = { hit: 1, miss: -1, half: 0 };
export const NULL_RUNS = 300;

/** 固定種子的亂數（同一份資料每次算出一樣的對照，測試才穩定） */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (arr, rand) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** 這個時辰會變的個性說法：上升星座、紫微命宮主星（空宮借對宮） */
export function hourSources(cand) {
  const out = [];
  if (cand.rising !== null && cand.rising !== undefined) out.push({ source: `上升${SIGNS[cand.rising].name}`, tags: SIGN_DETAIL[cand.rising].tags });
  if (cand.ziwei && cand.ziwei.stars.length) {
    const tags = [...new Set(cand.ziwei.stars.flatMap((s) => (ZIWEI_STARS[s] ? ZIWEI_STARS[s].tags : [])))];
    if (tags.length) out.push({ source: `紫微命宮${cand.ziwei.borrowed ? '（借對宮）' : ''}${cand.ziwei.stars.join('、')}`, tags });
  }
  return out;
}

/** 個性線索：這個時辰說的個性和測驗逐句比 */
export function personalityFit(cand, quiz) {
  const lines = [];
  let score = 0;
  for (const s of hourSources(cand)) {
    for (const tag of s.tags) {
      const v = verdictOf(tag, quiz);
      if (v.verdict === 'na') continue;
      score += POINT[v.verdict];
      lines.push({ source: s.source, tag, label: TAGS[tag].label, verdict: v.verdict, detail: v.detail });
    }
  }
  return { score, hit: lines.filter((l) => l.verdict === 'hit').length, miss: lines.filter((l) => l.verdict === 'miss').length, lines };
}

/**
 * 人生大事線索：每件事那一年，這個時辰的紫微盤有沒有走到相關的宮位。
 * @param ctx { table: 天干→四化的星, lunarBirthYear: 農曆出生年（算虛歲、大限用） }
 */
export function eventFit(cand, events, ctx) {
  if (!cand.ziwei) return null;
  const pals = cand.ziwei.palaces;
  const lines = [];
  let score = 0;
  for (const e of events) {
    const def = LIFE_EVENTS.find((x) => x.id === e.type);
    const target = def && pals.find((p) => p.name === def.palace);
    if (!target) continue;
    const hits = [];
    let pts = 0;
    const branch = ZHI[(((e.year - 4) % 12) + 12) % 12];
    const stem = GAN[(((e.year - 4) % 10) + 10) % 10];
    const yearly = pals.find((p) => p.branch === branch);
    if (yearly && yearly.index === target.index) { pts += 2; hits.push(`流年命宮走到${palName(target.name)}`); }
    const stars = ctx.table[stem] || [];
    const want = def.pol === 'good' ? [0, 1, 2] : def.pol === 'bad' ? [3] : [0, 1, 2, 3];
    const k = want.find((i) => stars[i] && target.stars.includes(stars[i]));
    if (k !== undefined) { pts += 1; hits.push(`流年${MUT[k]}（${stars[k]}）進${palName(target.name)}`); }
    const age = e.year - ctx.lunarBirthYear + 1;
    const dec = pals.find((p) => p.decadal && age >= p.decadal[0] && age <= p.decadal[1]);
    if (dec && dec.index === target.index) { pts += 1; hits.push(`大限在${palName(target.name)}`); }
    score += pts;
    lines.push({ type: e.type, label: def.label, year: e.year, pts, hits });
  }
  return { score, matched: lines.filter((l) => l.pts > 0).length, lines };
}

const palName = (n) => (n === '命宮' ? n : `${n}宮`);

/**
 * 打亂後「最像的那張」有多常一樣像（p）：p 越小，這條線索越不像亂猜。
 * p＝(打亂後最高分 ≥ 實際最高分的次數＋1)／(次數＋1)
 */
export function meterOf(best, nullBests) {
  const n = nullBests.length;
  const ge = nullBests.filter((x) => x >= best).length;
  const p = (ge + 1) / (n + 1);
  const pct = Math.round(p * 100);
  if (p <= 0.05) return { p, level: 'strong', text: `把資料打亂重算 ${n} 次，只有 ${pct}% 比得上：這條線索有參考價值。` };
  if (p <= 0.2) return { p, level: 'weak', text: `把資料打亂重算 ${n} 次，有 ${pct}% 比得上：有一點參考價值，別只靠它。` };
  return { p, level: 'none', text: `把資料打亂重算 ${n} 次，有 ${pct}% 一樣像或更像：和亂猜差不多，不建議只靠它決定時辰。` };
}

/** 測驗打亂：興趣六型的分數互換、五大性格的分數互換（保留你作答的極端程度，只打斷和特質的對應） */
function shuffledQuiz(quiz, rand) {
  const ri = Object.keys(quiz.riasec);
  const b5 = Object.keys(quiz.big5);
  const rv = shuffle(ri.map((k) => quiz.riasec[k]), rand);
  const bv = shuffle(b5.map((k) => quiz.big5[k]), rand);
  return { ...quiz, riasec: Object.fromEntries(ri.map((k, i) => [k, rv[i]])), big5: Object.fromEntries(b5.map((k, i) => [k, bv[i]])) };
}

/**
 * @param {{cands:object[], quiz?:object|null, events?:{type:string,year:number}[], table?:object, lunarBirthYear?:number,
 *   birthYear?:number, todayYear?:number, slots?:string[]|null, runs?:number}} o
 *   cands：hourCandidates 的結果；slots：家人記得的時段（只在這幾個時辰裡挑）
 */
export function guessHours({ cands, quiz = null, events = [], table = null, lunarBirthYear = null, birthYear = null, todayYear = null, slots = null, runs = NULL_RUNS }) {
  const list = slots && slots.length ? cands.filter((c) => slots.includes(c.id)) : cands;
  const rows = list.map((c) => ({ id: c.id, name: c.name, label: HOUR_SLOTS.find((s) => s.id === c.id).label, range: c.range, cand: c }));
  // ── 個性
  const hasPersonality = !!quiz && list.some((c) => hourSources(c).length);
  let personality = null;
  if (hasPersonality) {
    for (const r of rows) r.quiz = personalityFit(r.cand, quiz);
    const best = Math.max(...rows.map((r) => r.quiz.score));
    const rand = rng(20261129);
    const nullBests = Array.from({ length: runs }, () => {
      const q = shuffledQuiz(quiz, rand);
      return Math.max(...list.map((c) => personalityFit(c, q).score));
    });
    personality = { best, meter: meterOf(best, nullBests) };
  }
  // ── 人生大事（只用紫微：要有性別才排得出來）
  const validEvents = events.filter((e) => (!birthYear || e.year >= birthYear) && (!todayYear || e.year <= todayYear));
  const hasEvents = !!table && !!lunarBirthYear && validEvents.length > 0 && list.some((c) => c.ziwei);
  let life = null;
  if (hasEvents) {
    const ctx = { table, lunarBirthYear };
    for (const r of rows) r.events = eventFit(r.cand, validEvents, ctx);
    const best = Math.max(...rows.map((r) => (r.events ? r.events.score : 0)));
    const rand = rng(1129);
    const nullBests = Array.from({ length: runs }, () => {
      const fake = validEvents.map((e) => {
        const def = LIFE_EVENTS.find((x) => x.id === e.type);
        const lo = Math.min((birthYear || lunarBirthYear) + def.minAge, todayYear || e.year);
        const hi = todayYear || e.year;
        return { type: e.type, year: lo + Math.floor(rand() * (hi - lo + 1)) };
      });
      return Math.max(...list.map((c) => { const f = eventFit(c, fake, ctx); return f ? f.score : 0; }));
    });
    life = { best, meter: meterOf(best, nullBests), count: validEvents.length };
  }
  // ── 合起來：每條線索各自換算成 0～1（最低到最高），相加；只有一條就看那一條
  const norm = (get) => {
    const vals = rows.map(get).filter((v) => v !== null);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    return (r) => (hi > lo && get(r) !== null ? (get(r) - lo) / (hi - lo) : 0);
  };
  const nq = hasPersonality ? norm((r) => r.quiz.score) : () => 0;
  const ne = hasEvents ? norm((r) => (r.events ? r.events.score : null)) : () => 0;
  for (const r of rows) r.total = nq(r) + ne(r);
  rows.sort((a, b) => b.total - a.total || (b.quiz ? b.quiz.score : 0) - (a.quiz ? a.quiz.score : 0) || (b.events ? b.events.score : 0) - (a.events ? a.events.score : 0));
  const used = [hasPersonality && 'quiz', hasEvents && 'events'].filter(Boolean);
  const topTotal = rows.length ? rows[0].total : 0;
  const tied = rows.filter((r) => r.total === topTotal);
  // 每條線索各自最像的時辰：兩條都有、卻指向不同的時辰時要照實講
  const bestOf = (key) => rows.filter((r) => r[key] && r[key].score === Math.max(...rows.filter((x) => x[key]).map((x) => x[key].score))).map((r) => r.id);
  const quizTop = hasPersonality ? bestOf('quiz') : [];
  const eventTop = hasEvents ? bestOf('events') : [];
  // 用候選自己的名字（早子、晚子分開），不用「子時」：兩個子時會分不出來
  const nameOfId = (id) => { const r = rows.find((x) => x.id === id); return r ? r.name : id; };
  return {
    used,
    rows,
    quizTop: quizTop.map(nameOfId),
    eventTop: eventTop.map(nameOfId),
    best: used.length && topTotal > 0 && tied.length === 1 ? rows[0] : null,
    tied: used.length && tied.length > 1 ? tied.map((r) => r.id) : [],
    personality,
    life,
    agree: quizTop.length && eventTop.length ? quizTop.some((id) => eventTop.includes(id)) : null,
    count: list.length,
  };
}
