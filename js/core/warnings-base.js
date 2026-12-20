// 預警的共用部分與流日：每筆預警的格式、地支關係那一筆、要比對的位置，以及今日指數用的流日預警。
// 從 warnings.js 拆出來：今日頁一打開就要用流日，流年、流月和神煞查表等打開命盤才載入（首次下載少約 5KB）。
// 規格與去重規則寫在 warnings.js 開頭；計分：沖生肖 -12、沖日支 -8、合 +5、刑害破 -2（一天各一次）。

import { branchRelations, ZHI } from './bazi.js';
import { personalDay } from './timing.js';
import { isoDate } from './date.js';
import { POSITION_TEXT, SHORT, RELATION, SCHOOL } from './warning-texts.js';

const NEG = ['六沖', '相刑', '自刑', '相害', '相破'];
const POS = ['六合', '半合', '拱合'];
// 流日：沿用原本的計分（沖生肖 -12、沖日支 -8、合 +5 一次），刑害破 -2 一天一次；只有生肖和日支計分
const DAY_CHONG = { 生肖: -12, 日柱: -8 };
const DAY_HARMONY = 5;
const DAY_MINOR = -2;

/** 一對地支最強的壓力關係與助力關係（同一對只算一次：沖＞刑＞害＞破；合＞半合＞拱合） */
export function strongestRelations(a, b) {
  const rels = branchRelations(a, b);
  return { neg: NEG.find((t) => rels.includes(t)) || null, pos: POS.find((t) => rels.includes(t)) || null, all: rels };
}

/** 名稱：沖日支、合日支、月支相害、生肖相刑… */
function relationTitle(type, pillar) {
  if (type === '六沖') return `沖${SHORT[pillar]}`;
  if (type === '六合') return `合${SHORT[pillar]}`;
  return `${SHORT[pillar]}${type}`;
}

export function make(period, { category, type, pillar = null, from = '', to = '', score = 0, sameAs = null, title, condition, explanation, advice, school = SCHOOL[category] }) {
  return {
    id: `${period.id}:${category}:${type}:${pillar || '-'}`,
    category,
    period: period.info,
    trigger: { type, from, to },
    pillar,
    severity: score < 0 ? 'notice' : 'info',
    school,
    cite: category === 'shensha' ? `shensha:${type}` : null, // 出處代號，查 sources.js 的 CITES（打開才載入）
    score,
    sameAs,
    title,
    condition,
    position: pillar ? POSITION_TEXT[pillar] : '',
    explanation,
    advice,
  };
}

/** 地支關係那一筆 */
export function relation(period, { label, type, pillar, own, zhi, score = 0, sameAs = null }) {
  const r = RELATION[type];
  return make(period, {
    category: 'branch', type, pillar, from: zhi, to: own, score, sameAs,
    title: relationTitle(type, pillar),
    condition: `${label}${zhi}和你的${SHORT[pillar]}${own}${type === '六沖' ? '相沖' : type}`,
    explanation: r.explanation, advice: r.advice,
  });
}

/** 要比對的位置：生肖（民俗）、年柱（和生肖不同時才另外比）、月、日柱、時柱（有出生時間才有） */
export function positions(bazi) {
  const [y, m, d, h] = bazi.pillars;
  const animal = ZHI[bazi.zodiac.index];
  const out = [{ pillar: '生肖', zhi: animal }];
  if (y.zhi !== animal) out.push({ pillar: '年柱', zhi: y.zhi });
  out.push({ pillar: '月柱', zhi: m.zhi }, { pillar: '日柱', zhi: d.zhi });
  if (h) out.push({ pillar: '時柱', zhi: h.zhi });
  return out;
}

export const byScore = (a, b) => a.score - b.score;
export const ok = (bazi) => !!(bazi && bazi.ok && bazi.pillars && bazi.pillars[0] && bazi.pillars[2]);

/**
 * 流日的預警（今日指數的八字沖合刑害破都從這裡算分）。
 * 只有生肖和日支計分：沖生肖 -12、沖日支 -8、合 +5（一天一次）、刑害破 -2（一天一次、那個位置當天沒被沖）；
 * 年柱、月柱、時柱只提醒。神煞不套用到流日（四種加起來約三天碰到一次，等於天天提醒；當天的吉凶看農民曆）。
 * @param p personalDay 的結果（已經算過就傳進來，不重算）
 */
export function dayWarnings(date, bazi, p = null) {
  if (!ok(bazi)) return [];
  const day = p || personalDay(date, bazi);
  const period = { id: `d${isoDate(date)}`, info: { kind: 'day', key: isoDate(date), ganzhi: day.ganzhi } };
  const zhi = day.ganzhi[1];
  const out = [];
  let harmonyUsed = false;
  let minorUsed = false;
  for (const { pillar, zhi: own } of positions(bazi)) {
    const { neg, pos } = strongestRelations(own, zhi);
    const counts = pillar === '生肖' || pillar === '日柱';
    if (neg) {
      let score = 0;
      if (counts && neg === '六沖') score = DAY_CHONG[pillar];
      else if (counts && !minorUsed) [score, minorUsed] = [DAY_MINOR, true];
      out.push(relation(period, { label: '流日', type: neg, pillar, own, zhi, score }));
    }
    if (pos) {
      let score = 0;
      if (counts && !harmonyUsed) [score, harmonyUsed] = [DAY_HARMONY, true];
      out.push(relation(period, { label: '流日', type: pos, pillar, own, zhi, score }));
    }
  }
  return out.sort(byScore);
}

/** 所在期間是最低的等級（年、月「小心」，日「宜守」）時，有扣分的那幾筆標成 caution */
export function markCaution(warnings, lowest) {
  if (lowest) for (const w of warnings) if (w.score < 0) w.severity = 'caution';
  return warnings;
}
