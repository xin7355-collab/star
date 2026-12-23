// 擇日：未來幾天裡，做某件事比較適合的日子（運勢的「挑日子」、配對、每個人的卡片、解惑共用）。
//
// 每一天＝這一天對這個人的答案（verdict.js，和運勢、交叉分析同一份），加上這件事自己的條件（農民曆宜忌、流日十神、民俗忌日）。
// 2026-12-22 以前加的是太陽星座當天的分數（同一個星座的人都一樣）：試算 240 筆「最順的那天」，有 31 筆在今日是平或宜守。
// 現在推薦的日子不會是這個人要守的日子。
// 為什麼從 timing.js 搬出來：timing.js 是第一次打開就要下載的檔，擇日要打開那一塊才用得到。

import { Solar } from '../../vendor/lunar.js';
import { twList } from './zh.js';
import { addDays, isoDate } from './date.js';
import { folkDays, shenSha } from './calendar.js';
import { personalDay, dateText } from './timing.js';
import { verdictOfDay } from './verdict.js';
import { isBad, isGood, whyOf } from './levels.js';

// 想做的事 → 農民曆對應的「宜」、有利的十神
export const ACTIVITIES = [
  { id: 'money', label: '求財、投資理財', dayYi: ['納財', '開市', '交易'], shishen: ['正財', '偏財', '食神'] },
  { id: 'deal', label: '簽約、開業', dayYi: ['開市', '立券', '交易', '掛匾'], shishen: ['正財', '正官', '食神'] },
  { id: 'interview', label: '面試、見主管或客戶', dayYi: ['赴任', '會親友'], shishen: ['正官', '正印', '食神'] },
  // 見面、找人商量（每個人的卡片 #284 的「兩人都順的日子」）：找家人朋友不是面試、也不是約會，
  // 用 interview 會把「赴任」、正官日算成好日子，用 love 會照嫁娶、配偶星挑日子，把家人朋友當情侶
  { id: 'meet', label: '見面、找人商量', dayYi: ['會親友'], shishen: ['正印', '比肩', '食神'] },
  { id: 'love', label: '約會、告白', dayYi: ['會親友', '嫁娶', '訂盟', '納采'], shishen: 'spouse' },
  { id: 'wedding', label: '訂婚、結婚', dayYi: ['嫁娶', '訂盟', '納采'], shishen: 'spouse' },
  { id: 'move', label: '搬家、入厝', dayYi: ['入宅', '移徙'], shishen: ['正印', '正財'] },
  { id: 'travel', label: '出遊、出差', dayYi: ['出行'], shishen: ['食神', '偏財'] },
  { id: 'study', label: '考試、進修', dayYi: ['入學', '習藝'], shishen: ['正印', '偏印', '正官'] },
  { id: 'health', label: '看醫生、手術', dayYi: ['求醫', '治病'], shishen: ['正印', '食神'] },
  // 「破土」在農民曆專指埋葬（陰宅），陽宅裝修看「動土」；以前把破土也算進來，只宜破土的日子會被推薦去裝修
  { id: 'renovate', label: '裝修、動工', dayYi: ['修造', '動土', '上樑', '豎柱'], shishen: ['正財', '正官'] },
  { id: 'beauty', label: '剪髮、美容', dayYi: ['理髮', '沐浴', '整手足甲'], shishen: ['食神', '傷官'] },
  { id: 'pray', label: '拜拜、祈福', dayYi: ['祈福', '祭祀'], shishen: ['正印', '偏印'] },
];

/** 想要的日子不好、又改不了：怎麼把風險降到最低 */
export const FIXED_DATE_FIX = {
  title: '日子改不了怎麼辦？',
  steps: [
    '最關鍵的那一步（簽名、出發、開幕、遞件）挑當天的吉時辦：看「農民曆與時辰吉凶」那一天的吉時，避開沖你生肖的時段。',
    '能拆就拆：準備的部分先做，正式的那一步放到吉時。',
    '能控制的事先做好：文件再看一次、行程多留時間、身體睡飽。',
    '民俗做法：出門前拜拜、穿喜用色，給自己一個「我準備好了」的儀式。',
  ],
};

function spouseStars(gender) {
  if (gender === '男') return ['正財', '偏財'];
  if (gender === '女') return ['正官', '七殺'];
  return ['正財', '正官'];
}

// 傳統擇日「大事不用」的日子。為什麼要自己判斷：函式庫的每日宜忌不會標出歲破、月破、四離、四絕，
// 照宜忌打分時，2026-12-04（丙午年歲破）搬家拿 70 分、2026-02-03（四絕）簽約也拿 70 分，都進了前五名。
const ZHI_CHONG = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
const SI_LI = ['春分', '夏至', '秋分', '冬至'];
const SI_JUE = ['立春', '立夏', '立秋', '立冬'];
// 三娘煞：農曆初三、初七、十三、十八、廿二、廿七（只忌嫁娶）
const SAN_NIANG = new Set([3, 7, 13, 18, 22, 27]);
const GOOD_GODS = ['天赦', '天德', '月德', '天德合', '月德合'];
// 歲破、月破、四離四絕對這些事算「不用」（排除在推薦之外）；看醫生、考試這類日子常常不能自己選，只扣分提醒
const MAJOR = new Set(['money', 'deal', 'wedding', 'move', 'travel', 'renovate']);

/** 這一天是不是歲破、月破、四離、四絕（年以立春、月以節為界，取中午） */
export function badDayMarks({ y, m, d }) {
  const noon = Solar.fromYmdHms(y, m, d, 12, 0, 0).getLunar();
  const dayZhi = noon.getDayZhi();
  const marks = [];
  if (ZHI_CHONG[noon.getYearZhiByLiChun()] === dayZhi) marks.push('歲破日（這天沖太歲）');
  if (ZHI_CHONG[noon.getMonthZhiExact()] === dayZhi) marks.push('月破日（這天沖月建）');
  const nextJq = Solar.fromYmdHms(y, m, d, 12, 0, 0).next(1).getLunar().getJieQi();
  if (SI_LI.includes(nextJq)) marks.push(`四離日（${nextJq}前一天）`);
  if (SI_JUE.includes(nextJq)) marks.push(`四絕日（${nextJq}前一天）`);
  return marks;
}

// 這一天的答案換成加減分：和農民曆宜（+20）、沖生肖（-20）比，份量小一點
const LEVEL_SCORE = { 順: 15, 偏順: 8, 平: 0, 偏守: -8, 守: -15 };

/**
 * 未來 days 天裡，做某件事比較適合的日子（分數高到低）。
 * @param {string} activityId ACTIVITIES 的 id
 * @param {{from:{y,m,d}, days?:number, bazi?:object|null, natal?:object|null, gender?:string}} options
 *   bazi、natal：這個人的八字和本命盤（這一天的答案兩家都要）；兩個都沒有就只看農民曆
 * @returns {{activity, days:object[], best:object[], excluded:number, guarded:number}}
 *   excluded：歲破、月破、四離四絕排除了幾天；guarded：這個人要守（守、偏守）而沒有列進推薦的有幾天
 */
export function chooseDays(activityId, { from, days = 30, bazi = null, natal = null, gender = null }) {
  const act = ACTIVITIES.find((a) => a.id === activityId);
  if (!act) throw new Error(`不認得的活動：${activityId}`);
  const helpful = act.shishen === 'spouse' ? spouseStars(gender) : act.shishen;
  const list = [];
  for (let i = 0; i < days; i += 1) {
    const date = addDays(from, i);
    const lunar = Solar.fromYmd(date.y, date.m, date.d).getLunar();
    const yi = twList(lunar.getDayYi());
    const ji = twList(lunar.getDayJi());
    const reasons = [];
    let score = 50;
    const yiHit = act.dayYi.filter((x) => yi.includes(x));
    const jiHit = act.dayYi.filter((x) => ji.includes(x));
    if (yiHit.length) { score += 20; reasons.push({ tone: 'good', text: `農民曆宜「${yiHit.join('、')}」` }); }
    if (jiHit.length) { score -= 25; reasons.push({ tone: 'bad', text: `農民曆忌「${jiHit.join('、')}」` }); }
    if (yi.includes('諸事不宜') || ji.includes('諸事不宜')) { score -= 25; reasons.push({ tone: 'bad', text: '農民曆「諸事不宜」' }); }
    const p = personalDay(date, bazi);
    if (p.clash.includes('生肖')) { score -= 20; reasons.push({ tone: 'bad', text: '這天沖你的生肖' }); }
    if (p.clash.includes('日支')) { score -= 12; reasons.push({ tone: 'bad', text: '這天沖你的日支' }); }
    if (p.harmony.length) { score += 8; reasons.push({ tone: 'good', text: `這天和你的${p.harmony.join('、')}相合` }); }
    if (p.shishen && helpful.includes(p.shishen)) { score += 10; reasons.push({ tone: 'good', text: `流日是你的「${p.shishen}」，對這件事有利` }); }
    const v = verdictOfDay(date, { bazi, natal });
    if (v.sides.length) {
      score += LEVEL_SCORE[v.level];
      reasons.push({ tone: isGood(v.level) ? 'good' : isBad(v.level) ? 'bad' : 'info', text: `你的這一天「${v.level}」：${whyOf(v)}` });
    }
    if (act.id === 'pray') {
      const folk = folkDays(lunar);
      if (folk.length) { score += 8; reasons.push({ tone: 'good', text: `這天是${folk.join('、')}` }); }
    }
    // 民俗忌日只扣分並說明（不像歲破、月破那樣直接排除）：楊公忌諸事不宜，三娘煞只忌嫁娶、訂婚
    if (MAJOR.has(act.id) && lunar.getFoto().isDayYangGong()) { score -= 10; reasons.push({ tone: 'bad', text: '楊公忌日：民俗說諸事不宜，大事能改期就改期' }); }
    if (act.id === 'wedding' && SAN_NIANG.has(Math.abs(lunar.getDay()))) { score -= 12; reasons.push({ tone: 'bad', text: `三娘煞（農曆${lunar.getDay()}日）：民俗說不宜嫁娶、訂婚` }); }
    // 天赦、天德、月德：傳統的大吉神，遇到加分
    const goodGods = shenSha(lunar.getDayJiShen()).filter((x) => GOOD_GODS.includes(x));
    if (goodGods.length) { score += goodGods.includes('天赦') ? 6 : 4; reasons.push({ tone: 'good', text: `${goodGods.join('、')}日：傳統的吉神，辦事較順` }); }
    const marks = badDayMarks(date);
    const blocked = marks.length && MAJOR.has(act.id);
    if (marks.length) {
      if (blocked) score = Math.min(score, 20);
      else score -= 10;
      reasons.unshift({ tone: 'bad', text: `${marks.join('、')}：傳統擇日${blocked ? '不用來辦這件事' : '建議避開，能改期就改期'}` });
    }
    list.push({ date, iso: isoDate(date), label: dateText(date), ganzhi: p.ganzhi, score: Math.max(0, Math.min(100, score)), level: v.level, reasons, yi, ji, marks });
  }
  const allowed = list.filter((x) => !(x.marks.length && MAJOR.has(act.id)));
  // 運勢寫「守」的那一天，不在這裡推薦成「最適合」
  const usable = allowed.filter((x) => !isBad(x.level));
  return {
    activity: act,
    days: list,
    best: [...usable].sort((a, b) => b.score - a.score || a.iso.localeCompare(b.iso)).slice(0, 5),
    // 被排除的天數，畫面要說清楚（不要默默少掉）
    excluded: list.length - allowed.length,
    guarded: allowed.length - usable.length,
  };
}
