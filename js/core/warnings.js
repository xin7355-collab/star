// 結構化預警：流年、流月、流日的干支互動與傳統神煞（流日和共用格式在 warnings-base.js）。每筆都有穩定代號、觸發條件、命盤位置與去重後的分數。
// 判斷在這裡、文字在 warning-texts.js：分數和畫面只看 id、型別與 score，不拿說明文字當判斷依據。
//
// 平衡提醒（2026-12-04 使用者確認的規格，docs/DECISIONS.md）：
// ・刑、害、破、半合、拱合與神煞只提醒、不扣分（流年、流月、流日都一樣）。
// ・去重：同一期間、同一對地支只算一次分（沖＞刑＞害＞破）；天剋地沖已經包含地支沖；
//   年柱地支和生肖相同時，年柱的關係就是太歲，只算一次。
// ・會扣分、加分的只有太歲、伏吟、天剋地沖、歲運並臨、沖大運、沖柱、合日支，和流日的沖與合；刻度和干支喜忌同一種（levels.js 的 baziSide）。

import { ganClash, ZHI } from './bazi.js';
import { shenshaHits, baiHu } from './shensha-rules.js';
import { isoDate } from './date.js';
import { TRIGGER, SCHOOL, SHORT } from './warning-texts.js';
import { make, relation, positions, byScore, ok, strongestRelations } from './warnings-base.js';

export { strongestRelations, dayWarnings, markCaution } from './warnings-base.js';

const TAISUI_SCORE = { 值太歲: -1, 沖太歲: -1.5, 刑太歲: -0.5, 害太歲: -0.5, 破太歲: -0.5 };
const TRIGGER_SCORE = { 伏吟: -1, 天剋地沖: -1.5, 沖大運: -1 };
// 流年地支沖到日柱（自己與伴侶）影響最大；年柱只在和生肖不同時另外算（相同時就是沖太歲）
const YEAR_CHONG = { 年柱: -0.5, 月柱: -0.5, 日柱: -1, 時柱: -0.5 };
// 流月：沿用原本的計分（沖日支 -1、合日支 +0.5、沖生肖 -0.5），其他只提醒
const MONTH_CHONG = { 日柱: -1, 生肖: -0.5 };

/** 神煞那幾筆：羊刃、飛刃（日干）、劫煞、災煞（年支或日支） */
function shenshaWarnings(period, label, zhi, bazi) {
  const [yp, , dp] = bazi.pillars;
  // 命盤位置：日干、日支起的算在日柱，年支起的算在年柱（兩支都查到時以年柱為主，條件裡寫明）
  return shenshaHits(zhi, { dayGan: bazi.dayMaster.gan, yearZhi: yp.zhi, dayZhi: dp.zhi }).map((h) => make(period, {
    category: 'shensha', type: h.name, pillar: h.by.startsWith('年支') ? '年柱' : '日柱', from: zhi, to: h.by,
    title: `${label}${TRIGGER[h.name].title}`,
    condition: `${label}${zhi}是你的${h.name}（從${h.by}查）`,
    explanation: TRIGGER[h.name].explanation, advice: TRIGGER[h.name].advice,
  }));
}

/**
 * 一筆預警的規則代號、流派、出處（交叉分析的依據、人生時間軸的「其他傳統說法」用；流派名稱在 sources.js 的 SCHOOLS）。
 * 白虎兩種排法、太歲（民俗）和子平的沖合刑害、神煞分開標，畫面才看得出哪一條是哪一家的說法。
 */
export function warnRule(w) {
  const school = { 白虎: 'baihu-classic', 白虎坊間: 'baihu-almanac' }[w.trigger.type] || (w.category === 'taisui' ? 'folk-taisui' : 'ziping');
  return { id: `warn.${w.category}.${w.trigger.type}`, school, cite: w.cite };
}

const TONE_SCORE = { 喜: 1, 平: 0, 忌: -1 };
/** 流年干支喜忌加總（喜 +1、平 0、忌 −1，天干地支各算）：人生時間軸和人生專題都用它算預警，兩邊才會一樣 */
export const toneSumOf = (ln) => (ln && ln.tone ? TONE_SCORE[ln.tone.gan] + TONE_SCORE[ln.tone.zhi] : 0);

/**
 * 流年的預警。
 * @param bazi buildBazi 的結果
 * @param ln bazi.liunian 的一年
 * @param {{toneSum?:number}} o 這一年干支喜忌加總（歲運並臨跟著放大：喜則 +0.5，否則 -1）
 */
export function yearWarnings(bazi, ln, { toneSum = 0 } = {}) {
  if (!ok(bazi) || !ln) return [];
  const period = { id: `y${ln.year}`, info: { kind: 'year', key: String(ln.year), ganzhi: ln.ganzhi } };
  const zhi = ln.ganzhi[1];
  const animal = ZHI[bazi.zodiac.index];
  const yp = bazi.pillars[0];
  const sameBase = yp.zhi === animal;
  const out = [];
  const seen = {};
  // 干支整柱：伏吟、天剋地沖；大運：歲運並臨、沖大運
  for (const t of ln.triggers) {
    if (t.type === '伏吟' || t.type === '天剋地沖') {
      const p = bazi.pillars.find((x) => x && x.label === t.pillar);
      const w = make(period, {
        category: 'ganzhi', type: t.type, pillar: t.pillar, from: ln.ganzhi, to: p.gan + p.zhi, score: TRIGGER_SCORE[t.type],
        title: `${TRIGGER[t.type].title}（${SHORT[t.pillar]}）`, condition: `流年${ln.ganzhi}和你的${t.pillar}${p.gan}${p.zhi}${t.type === '伏吟' ? '相同' : '天干、地支都相沖'}`,
        explanation: TRIGGER[t.type].explanation, advice: TRIGGER[t.type].advice,
      });
      seen[`${t.type}:${t.pillar}`] = w;
      out.push(w);
    } else if (t.type === '歲運並臨') {
      out.push(make(period, {
        category: 'cycle', type: t.type, pillar: '大運', from: ln.ganzhi, to: ln.dayun.ganzhi, score: toneSum > 0 ? 0.5 : -1,
        title: TRIGGER.歲運並臨.title, condition: `流年和大運都是${ln.ganzhi}`, explanation: TRIGGER.歲運並臨.explanation, advice: TRIGGER.歲運並臨.advice,
      }));
    } else if (t.type === '沖大運') {
      const k = t.both ? '歲運天剋地沖' : '沖大運';
      out.push(make(period, {
        category: 'cycle', type: '沖大運', pillar: '大運', from: ln.ganzhi, to: ln.dayun.ganzhi, score: TRIGGER_SCORE.沖大運,
        title: TRIGGER[k].title, condition: t.both ? `流年${ln.ganzhi}和大運${ln.dayun.ganzhi}天干、地支都相沖` : `流年${zhi}沖大運${ln.dayun.ganzhi}的${ln.dayun.ganzhi[1]}`,
        explanation: TRIGGER[k].explanation, advice: TRIGGER[k].advice,
      }));
    }
  }
  // 太歲（民俗，以生肖對照）：年柱地支和生肖相同、同一件事已經算在伏吟或天剋地沖時，只提醒不再扣
  for (const ts of ln.taisui) {
    const dup = sameBase && ((ts === '值太歲' && seen['伏吟:年柱']) || (ts === '沖太歲' && seen['天剋地沖:年柱']));
    out.push(make(period, {
      category: 'taisui', type: ts, pillar: '生肖', from: zhi, to: animal, score: dup ? 0 : TAISUI_SCORE[ts], sameAs: dup ? dup.id : null,
      title: TRIGGER[ts].title, condition: `流年${zhi}和你的生肖${animal}（屬${bazi.zodiac.name}）`, explanation: TRIGGER[ts].explanation, advice: TRIGGER[ts].advice,
    }));
  }
  // 流年地支對四柱：每一柱最強的壓力、助力關係各一筆。年柱和生肖相同時就是太歲（上面算過），跳過
  for (const p of bazi.pillars.filter(Boolean)) {
    if (p.label === '年柱' && sameBase) continue;
    const { neg, pos } = strongestRelations(p.zhi, zhi);
    // 伏吟（干支和這一柱相同）已經是一筆：同一個地支的自刑不再另列
    if (neg && !(neg === '自刑' && seen[`伏吟:${p.label}`])) {
      let score = 0;
      let sameAs = null;
      if (neg === '六沖') {
        const tk = seen[`天剋地沖:${p.label}`];
        if (tk) sameAs = tk.id; // 天剋地沖已經包含地支沖
        else score = YEAR_CHONG[p.label];
      }
      out.push(relation(period, { label: '流年', type: neg, pillar: p.label, own: p.zhi, zhi, score, sameAs }));
    }
    if (pos) out.push(relation(period, { label: '流年', type: pos, pillar: p.label, own: p.zhi, zhi, score: pos === '六合' && p.label === '日柱' ? 0.5 : 0 }));
  }
  // 流年對大運：刑害破只提醒（沖已經在沖大運、同柱已經在歲運並臨）
  if (ln.dayun) {
    const { neg } = strongestRelations(ln.dayun.ganzhi[1], zhi);
    if (neg && neg !== '六沖') out.push(relation(period, { label: '流年', type: neg, pillar: '大運', own: ln.dayun.ganzhi[1], zhi }));
  }
  out.push(...shenshaWarnings(period, '流年', zhi, bazi));
  // 白虎（民俗）：生肖落在流年白虎位。古籍算法和坊間農民曆的排法不同，兩種都列、各自標出處
  const bh = baiHu(zhi);
  for (const [k, at, school] of [['白虎', bh.classic, SCHOOL.baihu], ['白虎坊間', bh.folk, SCHOOL.baihuFolk]]) {
    if (animal !== at) continue;
    out.push(make(period, {
      category: 'shensha', type: k, pillar: '生肖', from: zhi, to: animal, school,
      title: TRIGGER[k].title, condition: `${ln.year} 年（${ln.ganzhi}）的白虎在${at}，你屬${bazi.zodiac.name}`,
      explanation: TRIGGER[k].explanation, advice: TRIGGER[k].advice,
    }));
  }
  return out.sort(byScore);
}

/**
 * 流月的預警。分數沿用原本的（沖日支 -1、合日支 +0.5、沖生肖 -0.5），其他都只提醒。
 * @param {{ganzhi:string, start:{y,m,d}}} month
 * @param {{yearGz?:string|null, dayun?:{ganzhi:string}|null}} o 這個月所在的流年干支（以立春換年）與大運
 */
export function monthWarnings(bazi, { ganzhi, start }, { yearGz = null, dayun = null } = {}) {
  if (!ok(bazi)) return [];
  const period = { id: `m${isoDate(start)}`, info: { kind: 'month', key: isoDate(start), ganzhi } };
  const zhi = ganzhi[1];
  const out = [];
  for (const { pillar, zhi: own } of positions(bazi)) {
    const { neg, pos } = strongestRelations(own, zhi);
    if (neg) out.push(relation(period, { label: '流月', type: neg, pillar, own, zhi, score: neg === '六沖' ? MONTH_CHONG[pillar] || 0 : 0 }));
    if (pos) out.push(relation(period, { label: '流月', type: pos, pillar, own, zhi, score: pos === '六合' && pillar === '日柱' ? 0.5 : 0 }));
  }
  if (yearGz && strongestRelations(yearGz[1], zhi).neg === '六沖') {
    const k = ganClash(yearGz[0], ganzhi[0]) ? '月歲天剋地沖' : '月沖歲';
    out.push(make(period, {
      category: 'cycle', type: k, pillar: '流年', from: ganzhi, to: yearGz, title: TRIGGER[k].title,
      condition: k === '月沖歲' ? `流月${zhi}沖流年${yearGz}的${yearGz[1]}` : `流月${ganzhi}和流年${yearGz}天干、地支都相沖`,
      explanation: TRIGGER[k].explanation, advice: TRIGGER[k].advice,
    }));
  }
  if (dayun && strongestRelations(dayun.ganzhi[1], zhi).neg === '六沖') {
    const both = ganClash(dayun.ganzhi[0], ganzhi[0]);
    out.push(make(period, {
      category: 'cycle', type: '月沖大運', pillar: '大運', from: ganzhi, to: dayun.ganzhi, title: TRIGGER.月沖大運.title,
      condition: both ? `流月${ganzhi}和大運${dayun.ganzhi}天干、地支都相沖` : `流月${zhi}沖大運${dayun.ganzhi}的${dayun.ganzhi[1]}`,
      explanation: TRIGGER.月沖大運.explanation, advice: TRIGGER.月沖大運.advice,
    }));
  }
  out.push(...shenshaWarnings(period, '流月', zhi, bazi));
  return out.sort(byScore);
}
