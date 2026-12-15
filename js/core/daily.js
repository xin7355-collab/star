// 今日綜合指數與幸運小物：把星座日運、八字流日、農民曆黃道黑道、生命靈數流日數合成一個分數，
// 每一項加減分都列出來源。幸運色／數字取八字的喜用五行（bazi.js 的 yongShen），方位取農民曆的喜神與財神。

import { Solar } from '../../vendor/lunar.js';
import { tw } from './zh.js';
import { dayScores } from './fortune.js';
import { personalDay } from './timing.js';
import { personalDayNumber } from './windfall.js';
import { DEFAULT_TZ } from './tz.js';
import { yongShen, avoidReason } from './bazi.js';
import { dayWarnings } from './warnings-base.js';
import { RELATION, SHORT } from './warning-texts.js';

// 十神本身的性質（權重只占一半）；另一半看這天的五行是不是你的喜用或忌神（扶抑法：同一個十神，對身強、身弱的人好壞相反）
const SHISHEN_DAY = { 正印: 8, 偏印: 2, 正官: 5, 七殺: -6, 正財: 6, 偏財: 5, 食神: 7, 傷官: -3, 比肩: 1, 劫財: -5 };
const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const SHISHEN_PLAIN = {
  正印: '有貴人、適合學習與求助', 偏印: '想法多、適合研究，別鑽牛角尖', 正官: '按部就班、適合處理正事', 七殺: '壓力與挑戰多，凡事三思',
  正財: '務實、適合處理錢與工作', 偏財: '有意外機會、人脈活絡', 食神: '心情放鬆、口福與人緣好', 傷官: '表達欲強，說話留三分',
  比肩: '朋友同儕多，適合合作', 劫財: '容易衝動花錢或起爭執',
};
export const NUMBER_DAY = { 1: 3, 3: 3, 5: 2, 8: 3, 4: -2, 7: -1 };

// 色票顏色放在 css/tokens.css（--lucky-*），這裡只記變數名稱
export const LUCKY_COLORS = {
  木: { name: '綠色', css: 'var(--lucky-wood)' },
  火: { name: '紅色、紫色', css: 'var(--lucky-fire)' },
  土: { name: '黃色、咖啡色', css: 'var(--lucky-earth)' },
  金: { name: '白色、金色', css: 'var(--lucky-metal)' },
  水: { name: '藍色、黑色', css: 'var(--lucky-water)' },
};
const HETU = { 水: [1, 6], 火: [2, 7], 木: [3, 8], 金: [4, 9], 土: [5, 0] };

const LEVELS = [
  [75, '大吉', '順風的一天：適合處理重要的事、主動爭取機會。'],
  [60, '小吉', '整體不錯：照計畫進行，小事順手，大事穩穩推。'],
  [45, '平', '平穩的一天：適合例行公事，重要決定可以再想想。'],
  [0, '宜守', '多一點耐心：少衝動、少爭執，把力氣留給自己。'],
];

/**
 * @param {{date:{y,m,d}, bazi?:object, signIndex?:number|null, birth?:{y,m,d}|null, tz?:string}} input
 * @returns {{score:number, level:string, advice:string, parts:Array<{system,delta,text,note?}>, factors:object}}
 */
export function dailyIndex({ date, bazi = null, signIndex = null, birth = null, tz = DEFAULT_TZ }) {
  const parts = [];
  // 「老師怎麼看今天」要用的結構化原因（js/core/master-texts.js 依這些給化解）：沖、忌神、黑道、十神……
  const factors = { clash: [], harmony: [], avoid: null, favor: null, shishen: null, black: false, tianShen: '', animal: null };
  let score = 55;
  if (signIndex !== null && signIndex !== undefined) {
    const s = dayScores(signIndex, date, tz).scores.overall;
    score = s;
    parts.push({ system: '星座', delta: null, score: s, text: `星座日運 ${s} 分（當天行星和你的太陽星座的角度）。` });
  }
  if (bazi && bazi.ok) {
    const p = personalDay(date, bazi);
    const ys = yongShen(bazi);
    const wx = GAN_WX[p.ganzhi[0]];
    let d = Math.round((SHISHEN_DAY[p.shishen] || 0) / 2);
    let role = '';
    if (ys && wx === ys.primary) [d, role] = [d + 6, `，日干屬${wx}正是你的喜用`];
    else if (ys && wx === ys.secondary) [d, role] = [d + 3, `，日干屬${wx}是你的次要喜用`];
    else if (ys && ys.avoid.includes(wx)) [d, role] = [d - 6, `，日干屬${wx}是你的忌神（${avoidReason(ys)}）`];
    Object.assign(factors, {
      clash: p.clash, harmony: p.harmony, shishen: p.shishen, animal: bazi.zodiac.name, zodiacIndex: bazi.zodiac.index,
      favor: ys && (wx === ys.primary || wx === ys.secondary) ? wx : null, avoid: ys && ys.avoid.includes(wx) ? wx : null, primary: ys ? ys.primary : null,
    });
    // 沖生肖 -12、沖日支 -8、合 +5、刑害破 -2（一天一次）：計分和去重都在 warnings-base.js 的 dayWarnings
    const ws = dayWarnings(date, bazi, p);
    for (const w of ws) d += w.score;
    const minor = ws.filter((w) => w.score === -2);
    factors.minor = minor.map((w) => ({ pillar: w.pillar, type: w.trigger.type, own: w.trigger.to }));
    factors.warnings = ws;
    score += d;
    const extra = p.notes.length ? ` ${p.notes[0]}` : '';
    const minorText = minor.map((w) => ` 今天的${w.trigger.from}日和你的${SHORT[w.pillar]}${w.trigger.to}${w.trigger.type}：${RELATION[w.trigger.type].advice}`).join('');
    // 年柱、月柱、時柱的關係只列出來、不影響分數（平衡提醒：四柱都比的話，八成五的日子都會有一條）。
    // 放在同一筆的 note、不另起一筆「八字」：分開的話分數依據會出現兩行八字，分數也像是被那一行影響
    const info = ws.filter((w) => w.score === 0 && w.pillar !== '生肖' && w.pillar !== '日柱');
    const note = info.length ? `其他傳統說法（不影響分數）：今天的${p.ganzhi[1]}日和你的${info.map((w) => `${SHORT[w.pillar]}${w.trigger.to}${w.trigger.type === '六沖' ? '相沖' : w.trigger.type}`).join('、')}。` : null;
    parts.push({ system: '八字', delta: d, text: `今天是${p.ganzhi}日，對你是「${p.shishen}」${role}：${SHISHEN_PLAIN[p.shishen]}。${extra}${minorText}`, ...(note ? { note } : {}) });
  }
  const lunar = Solar.fromYmd(date.y, date.m, date.d).getLunar();
  const luck = tw(lunar.getDayTianShenLuck());
  const tianShen = tw(lunar.getDayTianShen());
  const dl = luck === '吉' ? 4 : -4;
  factors.black = luck !== '吉';
  factors.tianShen = tianShen;
  score += dl;
  parts.push({ system: '農民曆', delta: dl, text: `${tianShen}${luck === '吉' ? '黃道吉日' : '黑道日'}，${luck === '吉' ? '傳統上適合辦事' : '傳統上重要的事宜低調'}。` });
  if (birth) {
    const n = personalDayNumber(birth, date);
    const dn = NUMBER_DAY[n] || 0;
    score += dn;
    parts.push({ system: '生命靈數', delta: dn, text: `流日數 ${n}。` });
  }
  score = Math.max(5, Math.min(95, Math.round(score)));
  const { level, advice } = levelOf(score);
  // signScore：只看星座的那一段（時運的「今日」就是這個數），今日的「老師說」拿來比兩邊是不是同一級
  return { score, level, advice, parts, factors, signScore: signIndex !== null && signIndex !== undefined ? parts[0].score : null };
}

/**
 * 分數對到哪一級。時運的期間斷語（master-texts.js 的 PERIOD_HEAD）用同一組門檻 75／60／45：
 * 只看星座沒有加減時，今日和時運講的是同一級；tests/today-story.test.js 檢查兩邊門檻一致
 */
export function levelOf(score) {
  const [, level, advice] = LEVELS.find(([min]) => score >= min);
  return { level, advice };
}

/** 幸運色、幸運數字、喜神與財神方位 */
export function luckyItems({ date, bazi = null }) {
  const lunar = Solar.fromYmd(date.y, date.m, date.d).getLunar();
  const element = yongShen(bazi)?.primary ?? null;
  return {
    element,
    color: element ? LUCKY_COLORS[element] : null,
    numbers: element ? HETU[element] : null,
    xi: tw(lunar.getDayPositionXiDesc()),
    cai: tw(lunar.getDayPositionCaiDesc()),
    fu: tw(lunar.getDayPositionFuDesc()),
  };
}
