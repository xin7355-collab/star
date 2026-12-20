// 命理結果的共用格式（V2 第 2 輪：資料契約）。各工具的計算結果轉接成同一種欄位，第二層的流派、出處、限制都從這裡取；
// 測試照欄位檢查，不靠比對文字。規格與決定：docs/DECISIONS.md 2026-12-20「V2 第 2 輪」。
//
// ・不另起一套計算：在各模組旁邊加轉接函式（交叉分析是 cross-analysis.js 的 toContracts），原本的算法和畫面上的字不動。
// ・不跨系統加總：契約沒有合計分數的欄位，多出來的欄位 checkContract 會擋（規格：不加總、不換算機率）。
// ・不放名字和生日：subject 只記是「頁首選的人」還是「拿手機的人」。契約只在手機裡用，不送出去。
// ・流派、出處一定要查得到（sources.js 的 SCHOOLS、CITES）：代號打錯，第二層就會少一行，所以寫錯就算不合格。
// ・school：這一份結果主要照哪一個流派算（D7：流派先只寫在第二層）；每一條規則另外有自己的 school。

import { SCHOOLS, CITES } from './sources.js';

export const CONTRACT_FIELDS = ['system', 'topic', 'subject', 'scale', 'period', 'school', 'plain', 'professional', 'dataGaps'];
/** 時間尺度：本命、十年、年、月、日、時辰、這件事（占卜問的一件事） */
export const SCALES = { natal: '本命', decade: '十年', year: '年', month: '月', day: '日', hour: '時辰', event: '這件事' };
/** 看的是誰：頁首選的人，還是拿手機的人（解惑、配對的「你」是拿手機的人） */
export const SUBJECTS = { viewed: '頁首選的人', viewer: '拿手機的人' };
const PERIOD_FIELDS = ['type', 'start', 'end', 'label', 'yearRule', 'dayRule'];
const PLAIN_FIELDS = ['summary', 'highlights', 'cautions', 'advice'];
const PRO_FIELDS = ['inputs', 'results', 'rules', 'reasoning', 'limitations'];
// 規則代號：系統.規則（「bazi.ganzhi-tone」「warn.shensha.羊刃」）；同一條規則固定一個，之後要拿來追「這句話從哪條規則來」。
// 用切字比對，不寫成 (\.[^\s.]+)+ 這種巢狀重複的正規表示式：那一條其實只有一種比對方式、不會拖慢，
// 但程式碼掃描（Semgrep detect-redos）分不出來，警告上限又只能變少（CONSTRAINTS.md），所以換成不會被誤判的寫法
const SYSTEM_PART = /^[a-z][a-z0-9-]*$/;
export function isRuleId(id) {
  const [sys, ...rest] = String(id).split('.');
  return rest.length > 0 && SYSTEM_PART.test(sys) && rest.every((p) => p !== '' && !/\s/u.test(p));
}

const isDate = (d) => !!d && Number.isInteger(d.y) && Number.isInteger(d.m) && Number.isInteger(d.d) && d.m >= 1 && d.m <= 12 && d.d >= 1 && d.d <= 31;
const dateKey = (d) => d.y * 10000 + d.m * 100 + d.d;
const isText = (s) => typeof s === 'string' && s.trim() !== '';
const textList = (a) => Array.isArray(a) && a.every(isText);

/** 組一份契約：選用的欄位補上空值，欄位順序固定（測試和畫面都照這個形狀讀） */
export function makeContract({ system, topic, subject = 'viewed', scale, period, school, plain = {}, professional = {}, dataGaps = [] }) {
  return {
    system, topic, subject, scale, period, school,
    plain: { summary: plain.summary, highlights: plain.highlights || [], cautions: plain.cautions || [], advice: plain.advice || [] },
    professional: {
      inputs: professional.inputs || {}, results: professional.results || {}, rules: professional.rules || [],
      reasoning: professional.reasoning || [], limitations: professional.limitations || [],
    },
    dataGaps,
  };
}

/**
 * 檢查一份契約，回傳不合格的地方（空陣列＝合格）。寫成清單不丟錯誤：測試一次看得到全部問題。
 * @returns {string[]}
 */
export function checkContract(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['不是一份契約（要是物件）'];
  const bad = [];
  for (const k of CONTRACT_FIELDS) if (!(k in c)) bad.push(`少了 ${k}`);
  // 多出來的欄位（例如跨系統的合計分數）不收：要加欄位先改規格和這裡
  for (const k of Object.keys(c)) if (!CONTRACT_FIELDS.includes(k)) bad.push(`多了 ${k}（契約沒有這一欄）`);
  if (!isText(c.system)) bad.push('system 要寫是哪個系統');
  if (!isText(c.topic)) bad.push('topic 要寫是哪個主題');
  if (!Object.hasOwn(SUBJECTS, c.subject)) bad.push(`subject 不認得：${c.subject}`);
  if (!Object.hasOwn(SCALES, c.scale)) bad.push(`scale 不認得：${c.scale}`);
  if (!Object.hasOwn(SCHOOLS, c.school)) bad.push(`school 沒有登記：${c.school}`);
  const p = c.period;
  if (!p || typeof p !== 'object') bad.push('period 要是物件');
  else {
    for (const k of PERIOD_FIELDS) if (!(k in p)) bad.push(`period 少了 ${k}`);
    if (!Object.hasOwn(SCALES, p.type)) bad.push(`period.type 不認得：${p.type}`);
    if (!isText(p.label)) bad.push('period.label 要寫期間');
    // 本命沒有起訖；其他尺度的起訖要是日期，而且起不晚於訖
    if (p.type !== 'natal') {
      if (!isDate(p.start) || !isDate(p.end)) bad.push('period 的起訖要是日期');
      else if (dateKey(p.start) > dateKey(p.end)) bad.push('period 的起日晚於訖日');
    }
    for (const k of ['yearRule', 'dayRule']) if (typeof p[k] !== 'string') bad.push(`period.${k} 要是文字`);
  }
  const pl = c.plain;
  if (!pl || typeof pl !== 'object') bad.push('plain 要是物件');
  else {
    for (const k of PLAIN_FIELDS) if (!(k in pl)) bad.push(`plain 少了 ${k}`);
    if (!isText(pl.summary)) bad.push('plain.summary 要有一句白話');
    for (const k of ['highlights', 'cautions', 'advice']) if (!textList(pl[k])) bad.push(`plain.${k} 要是一串文字`);
  }
  const pro = c.professional;
  if (!pro || typeof pro !== 'object') bad.push('professional 要是物件');
  else {
    for (const k of PRO_FIELDS) if (!(k in pro)) bad.push(`professional 少了 ${k}`);
    if (!Array.isArray(pro.rules) || !pro.rules.length) bad.push('professional.rules 至少要有一條規則');
    else {
      for (const r of pro.rules) {
        if (!r || !isRuleId(r.id)) bad.push(`規則代號格式不對：${r && r.id}`);
        if (!r || !Object.hasOwn(SCHOOLS, r.school)) bad.push(`規則 ${r && r.id} 的流派沒有登記：${r && r.school}`);
        if (!r || !(r.cite === null || Object.hasOwn(CITES, r.cite))) bad.push(`規則 ${r && r.id} 的出處查不到：${r && r.cite}`);
      }
    }
    if (!textList(pro.reasoning)) bad.push('professional.reasoning 要是一串文字');
    // 每一份都要講限制（規格：第二層一定有「限制與不確定」）
    if (!textList(pro.limitations) || !pro.limitations.length) bad.push('professional.limitations 至少要有一句限制');
  }
  if (!Array.isArray(c.dataGaps) || !c.dataGaps.every((g) => g && isText(g.fix) && isText(g.what))) bad.push('dataGaps 每一筆要寫缺什麼（fix）、少看什麼（what）');
  // 組字組壞（undefined、NaN、null 跑進看得到的字）
  const texts = [p && p.label, ...(pl ? [pl.summary, pl.highlights, pl.cautions, pl.advice].flat() : []), ...(pro ? [pro.reasoning, pro.limitations].flat() : [])];
  if (texts.some((t) => typeof t === 'string' && /undefined|NaN|null/.test(t))) bad.push('文字裡有 undefined、NaN 或 null');
  return bad;
}
