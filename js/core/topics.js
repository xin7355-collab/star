// 人生專題：財運（正財、偏財）、感情婚姻、貴人與人際、置產居家、考試進修、健康保養。
//
// 使用者回饋：「有沒有針對偏財、正財來說明？財運以外有價值的也說明清楚，或者推薦我怎麼做」。
// 每個專題同一個結構：你是哪一型（好幾個系統一起看，一致才下結論、相反照實講）→ 白話的依據 → 推薦做法 →
// 未來 10 年哪幾年比較好、哪幾年要保守。財運另外把常見的賺錢方式依命盤和測驗排出適合程度，每一項寫原因。
// 規則是本 App 依台灣常見的八字、紫微看法整理的（哪個十神、哪一宮管什麼），不是查證過的預測，也不是投資建議。
// 純函式（不載入函式庫，資料由畫面算好傳進來），可在 Node 測試（tests/topics.test.js）。

import { yongShen, liunian, shensha, branchRelations, TIANYI, wenchangLookups, liChunYear, wuxingExtremes } from './bazi.js';
import { hongLuan } from './shensha-rules.js';
import { natalWealth } from './windfall.js';
import { baziWealthStore, ziweiWealthStore } from './fengshui.js';
import { dominantShishen } from './reading.js';
import { roleOf, tooMuchOf } from './master-texts.js';
import { boostFor } from './today-master.js';
import { ROLE_PEOPLE, ROLE_BRIEF, CROWDED_PEOPLE, say, starOf } from './people-texts.js';
import { sanFang } from './ziwei-pattern.js';
import { SHENGXIAO, ZHI } from './calendar.js';
import { SIGN_DETAIL, TAGS, SHISHEN_GROUPS, TOT_CARE, tagLabel, tagLove, zwStar, signLove } from './reading-texts.js';
import { SIGNS, mainSunSign } from './zodiac.js';
import { MONEY_TYPE, CHANNELS, KEEP_TIPS, ELEMENT_CARE, TOPIC_LIST, HELPER_LIFE, helperWords, PAPERS_CARE, kidTopic, OLD_TOPIC, MIXED_60, MIXED_18, MIXED_6 } from './topics-texts.js';
import { yearWarnings, toneSumOf } from './warnings.js';
import { warningsFor } from './warning-focus.js';
import { yearAge, ADULT, lifeAt, lateInYear, isKid } from './age.js';
import { sidesFrom, sidesText, scoreTone } from './sides.js';
import { natalSpan, yearSpan, withSpan, YEAR_RULE } from './span.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI_STR = '子丑寅卯辰巳午未申酉戌亥';
const WX5 = ['木', '火', '土', '金', '水'];
const ZHI_WX = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const mod = (a, n) => ((a % n) + n) % n;
const round = (x) => Math.round(x * 10) / 10;
const pal = (n) => (n === '命宮' ? n : `${n}宮`);
const who = (name) => (name && name !== '你' ? name : '你');

/**
 * 各專題共用的資料：喜用、十神份量、未來 10 年的八字流年、紫微流年（流年命宮在哪一宮、四化進哪一宮）。
 * @param {{bazi?:object|null, ziwei?:object|null, natal?:object|null, reading?:object|null, quiz?:object|null, gender?:string,
 *   today:{y,m,d}, table?:object|null, lifePath?:number|null, mayaAnalog?:string|null}} o
 *   ziwei：多胞胎借宮後的盤（loadProfile 的 ziwei）；table：紫微流年四化表（ziwei.js yearMutagenTable）；
 *   mayaAnalog：瑪雅支持位的一句話（畫面算好傳進來，這裡不載入瑪雅模組）
 */
export function topicContext({ bazi = null, ziwei = null, natal = null, reading = null, quiz = null, gender = '', today, table = null, lifePath = null, mayaAnalog = null }) {
  const ok = !!(bazi && bazi.ok);
  const ys = ok ? yongShen(bazi) : null;
  const dmWx = ok ? bazi.dayMaster.wx : null;
  const groups = ok ? dominantShishen(bazi).score : null;
  const wxOf = (role) => WX5.find((wx) => roleOf(dmWx, wx) === role);
  /** 某一類十神對你是喜、忌還是平 */
  const tone = (role) => {
    if (!ys) return '平';
    const wx = wxOf(role);
    return wx === ys.primary || wx === ys.secondary ? '喜' : ys.avoid.includes(wx) ? '忌' : '平';
  };
  // 八字流年以立春換年：1 月到立春前從上一個立春年開始。
  // 今年的流年剩不到三個月（lateInYear，約立冬以後）：10 年從明年起排（第三十七輪）。財運、置產、考試、貴人的年份是叫人
  // 「那一年去做」的，排在只剩幾週的流年來不及（12 月看還寫「想考的證照今年就報」「看房、簽約排在這幾年：2026…」）；
  // 工作頁的時機同一條線（jobs.js，第三十六輪）。人生時間軸照舊列今年（那一年還沒過完，剩下幾週的提醒照看）
  const y0 = liChunYear(today);
  const late = lateInYear(today, { year: y0 });
  const years = Array.from({ length: 10 }, (_, i) => y0 + (late ? 1 : 0) + i);
  const lns = ok ? liunian(bazi, years) : [];
  // 年紀三段（未滿 18 歲、上班年紀、六十歲以上）：每個專題的講法跟著換（age.js 的 lifeAt）。
  // 年紀看日曆上的今年（today.y），不看流年的立春年：工作頁、我需要的人、綜合解讀都這樣算。以前隔年 1 月（立春前）這裡還停在去年，
  // 2009 年生、今年滿 18 的小美（虛構）人生專題寫「小美今年 17 歲，賺錢是長大以後的事」，同一天工作頁已經照大人講；
  // 1967 年生、今年滿 60 的大伯財運寫大人的「本業為主、偏財加分」，工作頁已經是長輩版（2026-12-19 第五十一輪重現）
  const life = lifeAt(ok ? bazi.birthYear : null, today.y);
  const starAt = new Map();
  if (ziwei) for (const p of ziwei.palaces) for (const s of [...p.major, ...p.minor]) starAt.set(s.name, p.name);
  /** 某一年的紫微流年：流年命宮在哪一宮、祿權科忌各進哪一宮（四化看那一年的天干、流年命宮看地支） */
  const zyear = (y) => {
    if (!ziwei || !table) return null;
    const stars = table[GAN[mod(y - 4, 10)]] || [];
    const branch = ZHI_STR[mod(y - 4, 12)];
    const [lu, quan, ke, ji] = stars.map((s) => starAt.get(s) || null);
    return { palace: (ziwei.palaces.find((p) => p.branch === branch) || {}).name || null, lu, quan, ke, ji, stars };
  };
  const palace = (n) => (ziwei ? ziwei.palaces.find((p) => p.name === n) || null : null);
  const agree = reading && reading.ranked ? reading.ranked.filter((t) => t.count >= 2) : [];
  const consensus = new Set(agree.map((t) => t.tag));
  /** 哪幾家同斷這個特質（「占星、紫微」）：老師點名講，不說「好幾個系統」 */
  const agreeBy = (tag) => ((agree.find((t) => t.tag === tag) || {}).systems || []).join('、');
  return {
    bazi: ok ? bazi : null, ziwei, natal, reading, quiz, gender, today, ys, dmWx, groups, tone, years, lns, zyear, palace, consensus, agreeBy, lifePath, mayaAnalog, life,
    // thisYear：流年的今年（立春年）：逐年看的標題看它（tool-topics.js：從它起是「未來 10 年」）。
    // 年紀和叮嚀的「今年」看日曆的今年（上面的 life、grownCtx 的 age、whenClosing 都用 today.y）。
    // late 時 years 從明年起，years[0] 就不是今年
    thisYear: y0, late,
    ss: ok ? shensha(bazi) : [],
    hasShen: (name) => ok && shensha(bazi).some((x) => x.name === name),
  };
}

/**
 * 未滿 18 歲的孩子：財運、感情、置產看的是長大以後，年份改從 18 歲那年起排 10 年（算法不變，只換起點）。
 * 以前照今年起排，看虛構的六歲小寶列出「感情運旺：2029（9 歲）」「宜買房、搬家：2030（10 歲）」（12/15 重現）。
 * 畫面算「幾成的出生時間」也用這一組年份（tool-topics.js），兩邊才對得起來
 */
export const grownYears = (birthYear) => Array.from({ length: 10 }, (_, i) => birthYear + ADULT + i);
function grownCtx(C) {
  if (!isKid(C.life) || !C.bazi) return C;
  const years = grownYears(C.bazi.birthYear);
  return { ...C, years, lns: liunian(C.bazi, years), grown: { from: years[0], age: C.today.y - C.bazi.birthYear } };
}
/**
 * 健康的年份是「那一年身體要多照顧」的提醒，不是叫人那一年去做的事：今年的流年快過完（C.late）也照列今年，
 * 和人生時間軸同一段。兩邊是同一套身體提醒（2026-12-12 修過健康專題說沒事、時間軸卻列「身體健康」），
 * 跟著其他專題從明年排，12 月看時間軸今年有「身體健康」、健康專題卻沒講，又打架一次
 */
function nowCtx(C) {
  if (!C.late || !C.bazi) return C;
  const years = C.years.map((y) => y - 1);
  return { ...C, years, lns: liunian(C.bazi, years) };
}
/** 孩子版的斷語上面那一行（年份為什麼從 18 歲起）；不是孩子回空字串 */
const leadOf = (C, id) => (C.grown ? say(kidTopic(C.life).lead, id, who(C.name), C.grown.age, ya(C, C.grown.from)) : '');

/** 年份清單 → 比較好的年份（最多 3 個）和要保守的年份（最多 2 個） */
function pickYears(list, { goodAt = 1.5, careAt = -1 } = {}) {
  const good = list.filter((y) => y.score >= goodAt).sort((a, b) => b.score - a.score || a.year - b.year).slice(0, 3).sort((a, b) => a.year - b.year);
  const care = list.filter((y) => y.score <= careAt).sort((a, b) => a.score - b.score || a.year - b.year).slice(0, 2).sort((a, b) => a.year - b.year);
  return { good, care, all: list, goodAt, careAt };
}
/**
 * 神煞只往上加：別的條件（十神、沖合、紫微四化）本來就好的那一年才算進去，單獨碰到只列出來、不加分，那一年別的條件要守也不拿它抵。
 * 2026-12-22 使用者要的是準確、同意改：以前紅鸞年、文昌年單獨就到門檻，861 個感情年有 33 個、899 個考試年有 173 個只靠它。
 * @param {number} base 別的條件加起來的分數
 * @param {{v:number, name:string, say:string}|null} star 碰到的神煞
 */
function liftBy(base, star, why) {
  if (!star) return base;
  why.push(base > 0 ? `${star.name}（${star.say}）` : `${star.name}（${star.say}，單獨碰到不加分）`);
  return base > 0 ? base + star.v : base;
}
const TONE_V = { 喜: 0.5, 忌: -0.5 };
/**
 * 干支對你的喜忌加減分（天干、地支各半分）和原因。分數有動就一定要寫為什麼：以前只加分不寫原因，
 * 只因干支都是忌神就被列進「要保守」的年份，句子變成「2034：。」、逐年看寫「要保守：沒有特別的訊號」
 * （掃 384 張盤有 118 張）。一喜一忌會互相抵消，分數沒動就不寫。
 */
function gzPoints(t, W = '你') {
  const gv = t ? TONE_V[t.gan] || 0 : 0;
  const zv = t ? TONE_V[t.zhi] || 0 : 0;
  const v = gv + zv;
  if (!v) return { v: 0, why: '' };
  const what = gv && zv ? (t.ganWx === t.zhiWx ? `干支都屬${t.ganWx}` : `天干屬${t.ganWx}、地支屬${t.zhiWx}`) : gv ? `天干屬${t.ganWx}` : `地支屬${t.zhiWx}`;
  // 看別人時寫名字（W）：以前看媽媽的財運年份也寫「干支都屬火（對你有利）」
  return { v, why: `${what}（對${W}${v > 0 ? '有利' : '不利'}）` };
}

// ── 財運 ────────────────────────────────────────────────────────────────

/** 紫微財帛宮的型（和 windfall.js 的看法一樣，只取本命，不含今年的流年） */
function ziweiMoneyType(C) {
  const cai = C.palace('財帛');
  if (!cai) return null;
  const major = cai.major.map((s) => s.name);
  const all = [...cai.major, ...cai.minor];
  const names = all.map((s) => s.name);
  const kind = major.some((n) => ['貪狼', '破軍', '七殺', '廉貞'].includes(n)) ? 'pian' : major.some((n) => ['武曲', '天府', '太陰'].includes(n)) ? 'zheng' : null;
  const fireGreed = [cai, C.palace('命宮')].some((p) => { const n = [...p.major, ...p.minor].map((s) => s.name); return n.includes('貪狼') && (n.includes('火星') || n.includes('鈴星')); });
  return {
    kind, major, fireGreed,
    lu: all.some((s) => s.mutagen === '化祿') || names.includes('祿存'),
    ji: all.some((s) => s.mutagen === '化忌'),
    void: names.some((n) => n === '地空' || n === '地劫'),
  };
}

/** 八字財星的多寡 → 正財、偏財、都有、經營累積 */
function baziMoneyKind(nw) {
  if (!nw) return null;
  const { pian, zheng } = nw;
  if (pian + zheng < 1) return 'build';
  if (pian >= 1.5 && zheng >= 1.5) return 'both';
  if (pian > zheng) return 'pian';
  if (zheng > pian) return 'zheng';
  return 'both';
}

/** 賺錢方式的適合程度：每一項加減分都寫原因 */
export function rankChannels(C, f) {
  const q = C.quiz;
  const b5 = (k) => (q ? q.big5[k] : null);
  const ri = (k) => (q ? q.riasec[k] : null);
  const rows = CHANNELS.map((c) => ({ ...c, score: 0, reasons: [] }));
  const add = (id, v, text) => { const r = rows.find((x) => x.id === id); r.score += v; r.reasons.push({ v, text }); };
  const has = (...tags) => tags.some((t) => C.consensus.has(t));
  if (f.zheng) add('salary', 2, '正財型：穩定收入最對味');
  if (f.guansha) add('salary', 1, '責任心重、守規矩：在有制度的組織裡最能發揮');
  if (f.weak) add('salary', 1, '能量偏弱：穩定的收入比衝刺更合適');
  if ((b5('C') ?? 0) >= 60 || (ri('C') ?? 0) >= 60) add('salary', 1, '測驗：有條理、守紀律');
  if (has('steady', 'disciplined')) add('salary', 1, '個性穩重自律（兩家以上命理同斷）');
  if (f.talent) add('skill', 2, '才華生財：命裡才華和財都有');
  else if (f.shishang) add('skill', 1, '才華多：本事可以變現');
  if ((b5('O') ?? 0) >= 60 || (ri('A') ?? 0) >= 60 || (ri('I') ?? 0) >= 60) add('skill', 1, '測驗：開放、喜歡創作或研究');
  if (has('creative', 'analytic', 'learning')) add('skill', 1, '有創意、愛思考（兩家以上命理同斷）');
  if (f.pian) add('side', 2, '偏財型：本業以外的機會多');
  if (f.talent) add('side', 1, '才華可以拿來兼差');
  if (f.yima) add('side', 1, '命帶驛馬：跑動、出差、外地的機會多');
  if (f.weak) add('side', -1, '能量偏弱：兼太多會累，挑一個就好');
  if (f.pian && f.strong) add('biz', 2, '偏財型又撐得起財：敢衝也接得住');
  if (has('lead', 'independent')) add('biz', 1, '有主見、獨立（兩家以上命理同斷）');
  if ((ri('E') ?? 0) >= 60) add('biz', 1, '測驗：企業型，喜歡說服和帶領');
  if (f.weak) add('biz', -2, '能量偏弱：創業的壓力和風險扛起來吃力');
  if (f.bijie) add('biz', -1, '錢易被朋友分走：合夥易起糾紛');
  if (f.zw && (f.zw.ji || f.zw.void)) add('biz', -1, '錢的進出容易起伏：資金易卡住');
  if (q && ri('E') <= 40) add('biz', -1, '測驗：不愛談判、說服人');
  if (f.vault) add('invest', 2, '命帶財庫：守得住，適合長期累積');
  if (f.noVault) add('invest', 1, '命裡沒財庫：用定期定額當「制度財庫」');
  if (f.zheng) add('invest', 1, '正財型：細水長流最適合');
  if (f.zw && f.zw.lu) add('invest', 1, '財帛宮有祿：錢財來源順');
  if ((b5('C') ?? 0) >= 60) add('invest', 1, '測驗：有紀律，定期定額做得到');
  add('spec', -1, '短線的勝率對誰都低');
  if (f.pian && f.strong) add('spec', 2, '偏財型又撐得起財：機會財接得住');
  if (f.zw && (f.zw.kind === 'pian' || f.zw.fireGreed)) add('spec', 1, f.zw.fireGreed ? '紫微有火貪或鈴貪：偏財有突發的機會' : '紫微財帛宮是偏財型');
  if (f.weak) add('spec', -2, '能量偏弱：一賠就影響生活和心情');
  if (f.bijie) add('spec', -2, '錢易被朋友分走：防被朋友帶著投資、破財');
  if (f.zw && (f.zw.ji || f.zw.void)) add('spec', -1, '錢的進出容易起伏：來得快去得快');
  if (q && b5('S') <= 40) add('spec', -2, '測驗：情緒容易起伏，盯盤會很累');
  if (q && b5('S') >= 70) add('spec', 1, '測驗：抗壓、情緒穩');
  if (f.home > 0) add('estate', 2, '田宅宮有祿：房地產、家族資源有緣');
  if (f.vault) add('estate', 1, '命帶財庫：適合把錢放進看得到的資產');
  if (f.zheng) add('estate', 1, '正財型：適合穩健的資產');
  if (f.home < 0) add('estate', -1, '房子的事容易卡關：買房要多比較、多看合約');
  if (f.pian) add('lottery', 1, '偏財型：偶爾有小確幸');
  else add('lottery', -1, '偏財不顯：中獎機率和大家一樣低');
  const sorted = [...rows].sort((a, b) => b.score - a.score || CHANNELS.findIndex((x) => x.id === a.id) - CHANNELS.findIndex((x) => x.id === b.id));
  // 彩券不管幾分都不推薦當賺錢方式（只當娛樂）
  const top = sorted.filter((r) => r.id !== 'lottery' && r.score >= 1).slice(0, 3);
  const bad = sorted.filter((r) => r.score <= -1).sort((a, b) => a.score - b.score).slice(0, 3);
  return { rows: sorted, top, bad };
}

const firstReason = (r, sign) => (r.reasons.find((x) => (sign > 0 ? x.v > 0 : x.v < 0)) || { text: '' }).text;
const shortLabel = (c) => c.short || c.label.split('（')[0];
/** 句子結尾補句號（已經有句號、問號就不補） */
const end = (t) => (/[。！？]$/.test(t) ? t : `${t}。`);

// 年份一律帶歲數（2026-12-12 使用者：「年份會發生的事情，都括弧幾歲」）：實歲＝年份減國曆出生年（bazi.birthYear），
// 和人生時間軸、工作時間軸的「N 歲」同一個算法；不用 pillarYear（1 月出生的人是前一年，會多一歲）
const birthYearOf = (C) => (C.bazi ? C.bazi.birthYear : null);
const ya = (C, year) => yearAge(year, birthYearOf(C));
/** 年份的依據（給「為什麼」用）：2026（36 歲）丙午年：正財年、流年化祿進財帛宮。八字和紫微方向相反的年份把兩家都寫出來（V2 X4） */
const yearsWhy = (C, list) => list.map((y) => `${ya(C, y.year)}${y.gz ? `${y.gz}年` : ''}：${[y.why.join('、'), sidesText(y.sides)].filter(Boolean).join('，')}`).join('；');
/**
 * 結論放得下（40 字內）就列全部年份，放不下就少列幾年：完整的年份和原因都在「為什麼」。
 * best：最旺的那一年。以前寫在斷語（「2026（36 歲）財運最旺」），和這一行的年份連看兩遍（2026-12-15）；
 * 現在一定列在這一行，列兩年以上時在它後面標 mark（預設「最旺」；置產講「最好」，買房的年份說「旺」不通）
 */
function yearsClaim(C, label, list, best = null, mark = '最旺') {
  for (let n = list.length; n >= 1; n -= 1) {
    const shown = best && !list.slice(0, n).includes(best) ? [...list.slice(0, n - 1), best].sort((a, b) => a.year - b.year) : list.slice(0, n);
    const t = `${label}：${shown.map((y) => `${ya(C, y.year)}${y === best && shown.length > 1 ? mark : ''}`).join('、')}`;
    if (t.length <= 40 || n === 1) return t;
  }
  return `${label}：`;
}
/** 最旺的那一年：分數比其他好年份都高才算（同分就不點哪一年最旺，不硬挑） */
function bestOf(list) {
  const [a, b] = [...list].sort((x, y) => y.score - x.score || x.year - y.year);
  return a && (!b || a.score > b.score) ? a : null;
}
// 老師叮嚀（2026-12-13 口吻範本：最後一句讓人知道現在做什麼、不用慌）看「最早」的好年份分支：是今年就講今年怎麼做，
// 在以後就講現在怎麼準備。財運、感情、置產、考試的年份斷語和三行結論已經講了，叮嚀不再報（12/13 收尾：同一年看三遍）；
// 健康要講「那一年前把檢查排好」才帶年份：寫「2028 年（38 歲）」，沒有出生年時寫「2028 年」（不會黏成「2028起」）
const firstOf = (list) => [...list].sort((a, b) => a.year - b.year)[0] || null;
const yin = (C, y) => yearAge(y.year, birthYearOf(C), ' 年');
// 六十歲以上（age.js 的 lifeAt 是 old）：感情、財運、置產、考試、健康換長輩的講法（OLD_TOPIC），判斷照算
const isOld = (C) => C.life === 'old';
// 每一年的年紀段：和人生時間軸、工作時間軸同一條線（那一年減出生年）。以前整張卡只看今年——
// 第三十八輪：59 歲的二伯 12 月看，10 年從 2027（60 歲）起排，全照上班的人講（「財運旺：2028（61 歲）…加薪、換工作」）；
// 第三十九輪：17 歲的孩子貴人、考試、健康的 10 年從 18 歲起排，全照孩子講（「貴人年：2033（24 歲）…找好老師、參加營隊和比賽」
// 「考運旺：2027（18 歲）…升學考試、檢定、比賽」，逐年看 24 歲那一年寫「師長相助」）。
// 孩子的財運、感情、置產從 18 歲起另外排（grownCtx），講法本來就是「長大後」（kidTopic），長輩整段本來就是長輩：這兩種照這張卡
const lifeOfYear = (C, y) => (C.life === 'old' || C.grown ? C.life : lifeAt(birthYearOf(C), y));
/**
 * 一串年份照誰講：全部同一段就照那一段（tot、young、work、old），跨過 6 歲、18 歲或 60 歲是 mixed（mixedOf 分兩段講）。
 * 沒有年份時看這 10 年的第一年：12 月看 59 歲的人，10 年從明年（60 歲）起排，整段都是長輩的年份；17 歲的孩子同理是大人的年份。
 * 年份由小到大，跨過一條線時最早的一年一定在線前，所以叮嚀（看最早的好年份）照線前的年紀講
 */
function spanOf(C, list) {
  const ys = list.length ? list.map((y) => y.year) : [C.years[0]];
  const ls = new Set(ys.map((y) => lifeOfYear(C, y)));
  return ls.size === 1 ? [...ls][0] : 'mixed';
}
/** 跨過哪一條線：學齡前是上小學（MIXED_6），上學的孩子是 18 歲（MIXED_18），大人是 60 歲（MIXED_60）。10 年不會同時跨過兩條 */
const mixedOf = (C) => (C.life === 'tot' ? MIXED_6 : isKid(C.life) ? MIXED_18 : MIXED_60);
/** 那幾年裡有上小學以前的：標題照學齡前講（跨過 6 歲時最早那一年一定在線前） */
const hasTot = (C, span) => span === 'tot' || (span === 'mixed' && C.life === 'tot');
/**
 * 老師叮嚀的年份分支：最早的好年份是今年、在以後、沒有，各給一句。
 * 「今年」是月曆上的今年（C.today.y）：看的人讀到「今年」想的是月曆。
 * - 今年的流年快過完（C.late，約立冬到年底）年份從明年起排，明年的好年份不講成「今年就報」（第三十七輪）。
 * - 隔年 1 月（立春前）月曆已經是新的一年，好年份的流年幾週後就開始：和立春後同一句（第五十二輪）。以前看流年的今年
 *   （C.thisYear，1 月還是去年）：健康寫「2027 年（77 歲）前把健康檢查排好」，月曆上已經是 2027 年；
 *   置產、考試寫「時機到了再出手，不用急」「現在開始準備：考運一到…」，立春後同一個人寫「看到對的就出手」「想考的證照今年就報」。
 * - running：最早的年份是還沒過完的去年流年（只有健康照列，nowCtx）。1 月寫「今年」會被讀成月曆的今年；不給就用 now。
 * 手做的資料沒有 today 時看 C.thisYear
 */
export function whenClosing(C, list, { now, later, none, running = now }) {
  const f = firstOf(list);
  if (!f) return none;
  const cal = C.today ? C.today.y : C.thisYear;
  if (f.year === cal) return now;
  return f.year < cal ? running : later(yin(C, f));
}
/** 這一點點名的是哪幾年；看流年和紫微四化一起算出來的，兩家換年的日子不同 */
const yearsSpan = (C, years) => yearSpan(years, { birthYear: birthYearOf(C), rule: C.ziwei ? YEAR_RULE.mixed : YEAR_RULE.bazi });
const inYears = (C, list) => yearsSpan(C, list.map((y) => y.year));
/** 只點名一個年份時，做法不寫「這幾年」（「居家要守：2029（39 歲）」接「這幾年先不裝修」，讀起來像漏列了年份） */
const soFor = (list, so) => (so && list.length === 1 ? so.replace('這幾年', '這一年') : so);
/**
 * 年份的重點：好的年份（列進三行結論）、要守的年份（沒有好年份時才列進結論）、都沒有時的一點。
 * 老師直接報年份和依據，不解說怎麼挑的（2026-12-12 老師口吻）。
 */
function yearPoints(C, yp, { good, care, none }) {
  const out = [];
  if (yp.good.length) out.push({ ...inYears(C, yp.good), top: true, tone: 'good', claim: yearsClaim(C, good.label, yp.good, bestOf(yp.good), good.mark), because: end(yearsWhy(C, yp.good)), so: soFor(yp.good, good.so) });
  if (yp.care.length) out.push({ ...inYears(C, yp.care), top: !yp.good.length, tone: 'bad', claim: yearsClaim(C, care.label, yp.care), because: end(yearsWhy(C, yp.care)), so: soFor(yp.care, care.so) });
  // 都沒有的那一點講的是往後看的這十年（C.years）
  if (!out.length) out.push({ ...yearsSpan(C, C.years), tone: 'info', ...none });
  return out;
}

// 使用者回饋（2026-11-29）：「敘述都沒有講清楚，感覺在唸標題，反而還要看依據裡面才會講。」
// 所以每個專題改成：斷語一句話 → 重點逐點講（結論＋為什麼＋怎麼做），原因就寫在那一點底下；
// 術語第一次出現就在括號給白話，其餘的由每張卡的「看不懂的名詞」補（ui/glossary-ui.js）。

const MONEY_CLAIM = {
  zheng: '錢靠本業和專業穩穩累積',
  pian: '本業以外的財路比一般人多',
  both: '本業為主，偏財加分',
  build: '錢靠經營，時間越久越有',
};
const MONEY_SO = {
  zheng: '專心把一個專業做深，穩定加薪最有效；投資用定期定額，不追快錢。',
  pian: '本業當底、偏財當加分：機會來了就接，生活費不要押在不固定的收入上。',
  both: '本業收入顧好當底，額外的機會挑和本業相關的接，起伏才小。',
  build: '挑一個專業長期做，定期存錢、定期定額，讓時間慢慢累積。',
};
// 斷語用的一句話：直接斷是什麼命、接不接得住、守不守得住
const MONEY_VERDICT = { zheng: '是正財命，錢靠本業穩穩累積', pian: '偏財旺，本業以外的財路多', both: '正財、偏財都有，本業為主、偏財加分', build: '的錢靠經營慢慢累積，不靠運氣' };

function moneyTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  // 孩子（未滿 18 歲）：年份從 18 歲起（grownCtx），怎麼做講零用錢、壓歲錢、現在學什麼（kidTopic：學齡前講給爸媽聽）
  const Y = C.grown ? kidTopic(C.life).money : null;
  // 六十歲以上：判斷照算，不講加薪、換工作、本業、接案、創業，講固定收入（薪水、退休金）、守住存款（OLD_TOPIC.money，第三十輪）
  const O = isOld(C) ? OLD_TOPIC.money : null;
  const nw = natalWealth(C.bazi);
  // 財庫被沖動的年份和下面的年份同一段（孩子從 18 歲起；大人從今年起，今年的流年快過完時從明年起）
  const bws = baziWealthStore(C.bazi, C.years[0]);
  const zws = ziweiWealthStore(C.ziwei);
  const zw = C.ziwei ? ziweiMoneyType(C) : null;
  const g = C.groups;
  const strength = C.ys.strength;
  // ── 錢從哪裡來：八字財星多寡、紫微財帛宮，兩家同斷才說「同斷」
  const bk = baziMoneyKind(nw);
  let kind = bk;
  // 八字、紫微合起來怎麼斷（接在「為什麼」最後，短短一句）
  let agree = '';
  if (zw && zw.kind) {
    if (bk === zw.kind) agree = '，八字、紫微同斷';
    else if (bk === 'build') { kind = zw.kind; agree = '，以紫微為準'; }
    else if ((bk === 'pian' && zw.kind === 'zheng') || (bk === 'zheng' && zw.kind === 'pian')) { kind = 'both'; agree = '，八字、紫微各見一種，正偏財兩路都有'; }
    else agree = '，以八字為主';
  } else if (zw) agree = bk === 'build' ? '' : '，以八字為主';
  else agree = bk === 'build' ? '' : '（沒有出生時間或性別，紫微不論）';
  const type = MONEY_TYPE[kind];
  const f = {
    zheng: kind === 'zheng' || kind === 'both', pian: kind === 'pian' || kind === 'both',
    talent: g.食傷 >= 1.5 && g.財 >= 1, shishang: g.食傷 >= 1.5, bijie: g.比劫 >= 2, guansha: g.官殺 >= 1.5,
    weak: strength === '身弱', strong: strength !== '身弱',
    vault: bws.have.length > 0 && !bws.opened.length, vaultOpen: bws.opened.length > 0, noVault: !bws.have.length,
    yima: C.hasShen('驛馬'), zw, home: zws ? zws.tone : 0,
  };
  const caiTone = C.tone('財');
  const ch0 = rankChannels(C, f);
  // 孩子不列彩券（12/15 重現：看六歲小孩也有「彩券、抽獎」和樂透連結）：比一比和不建議都拿掉；最適合本來就不挑彩券
  // 長輩：排序照算，名稱和理由換講法（本業薪水→固定收入、副業→兼差、創業→做生意；理由不寫「有制度的組織」「出差」）
  const relabel = (r) => ({ ...r, ...O.channel[r.id], reasons: r.reasons.map((x) => ({ ...x, text: O.reason[x.text] || x.text })) });
  const ch = Y ? { rows: ch0.rows.filter((r) => r.id !== 'lottery'), top: ch0.top, bad: ch0.bad.filter((r) => r.id !== 'lottery') }
    : O ? { rows: ch0.rows.map(relabel), top: ch0.top.map(relabel), bad: ch0.bad.map(relabel) } : ch0;
  // ── 未來 10 年：流年十神、喜忌、紫微流年四化進財帛或田宅、財庫沖開
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      const ss = ln.shishen;
      if (ss === '正財' || ss === '偏財') { s += caiTone === '忌' ? 0.5 : f.strong ? 1.5 : 1; w.push(`${ss}年（財星到位）`); }
      else if (ss === '食神' || ss === '傷官') { s += 0.5; w.push(`${ss}年（才華生財）`); }
      else if (ss === '劫財') { s -= 1.5; w.push('劫財年（劫財奪財，防破財、被借錢）'); }
      else if (ss === '比肩' && f.strong) { s -= 0.5; w.push('比肩年（防錢被分走）'); }
      const gz = gzPoints(ln.tone, W);
      s += gz.v;
      if (gz.why) w.push(gz.why);
    }
    const own = s; // 到這裡都是八字，下面是紫微
    const z = C.zyear(y);
    if (z) {
      if (z.lu === '財帛' || z.lu === '田宅') { s += 1; w.push(`流年化祿進${pal(z.lu)}`); }
      if (z.ji === '財帛') { s -= 1.5; w.push('流年化忌進財帛宮'); }
      if (z.palace === '財帛') { s += 0.5; w.push('流年命宮走到財帛宮'); }
    }
    if (bws.openYears.includes(y)) w.push('財庫被沖動（進出變大）');
    return { year: y, gz: ln ? ln.ganzhi : null, score: round(s), sides: sidesFrom({ 八字: scoreTone(own), 紫微: scoreTone(s - own) }), why: w };
  });
  const yp = pickYears(yrs);

  const points = [];
  // 1. 你是哪一型：直接講正財、偏財是什麼，和你的財星有幾個
  const zwWhy = zw ? `；紫微財帛宮（管錢的宮）主星${zw.major.length ? zw.major.join('、') : '從缺（借對面的宮看）'}，${zw.kind === 'pian' ? '屬敢衝的偏財星' : zw.kind === 'zheng' ? '屬穩定累積的正財星' : '不偏正財也不偏偏財'}${zw.fireGreed ? '，又見火貪或鈴貪（主突發的偏財）' : ''}` : '';
  // inVerdict：斷語講了是哪一型、接不接得住，這兩點不再進三行結論（三行講守財、賺錢方式、年份）
  points.push({
    inVerdict: true,
    tone: 'info',
    claim: `${type.label}：${(O && O.claim[kind]) || MONEY_CLAIM[kind]}`,
    because: `${O ? O.what : '財星是八字裡代表錢的字：正財是穩定、可預期的錢（薪水、固定客戶），偏財是看機會的錢（獎金、副業、投資）。'}${W}命中正財 ${nw.zheng}、偏財 ${nw.pian}（天干算 1、藏干算 0.5），${{ zheng: '正財為主', pian: '偏財為主', both: '正偏財都有', build: '財星不顯' }[bk]}${zwWhy}${agree}。${f.talent ? `食傷（才華、表達）${g.食傷}、財星 ${g.財}，是「才華生財」的格局：${O ? O.talentWhy : '靠作品和專業賺錢最順。'}` : ''}${C.lifePath === 8 ? '生命靈數 8 號人，天生對錢和資源敏銳。' : ''}`,
    so: Y ? Y.so[kind] : O ? O.so[kind] : MONEY_SO[kind],
  });
  // 2. 接不接得住：財星對你是喜是忌、日主強弱
  const dmWhy = `日主（八字裡代表${W}自己的字）${strength}`;
  const carry = caiTone === '喜'
    ? { tone: 'good', claim: O ? O.carryGood(W) : `財來接得住：賺錢的事${W}做得順手`, because: `財星是${W}的喜用（對${W}有幫助的五行），錢越多越有精神；${dmWhy}，${f.strong ? '大機會來了也扛得住' : '體力要顧好'}。`, so: '機會來了就接，同時把守財的規則定好。' }
    : caiTone === '忌'
      ? { tone: 'bad', claim: '錢多事也多：量力而為', because: `財星是${W}的忌神（對${W}不利的五行），${dmWhy}${f.weak && g.財 >= 2 ? `，財星又有 ${g.財}（財多身弱：機會多、扛不住）` : ''}：錢一多，壓力和雜事跟著來。`, so: '一次只接一件、不貪多；先備好體力、專業和靠得住的夥伴，錢才留得住。' }
      : f.weak
        ? { tone: 'info', claim: '先顧好自己，財才接得住', because: `${dmWhy}，財星不喜不忌：財路不缺，要有體力和支援才接得穩。`, so: '求財前先顧好身體和專業，不扛大投資、不開高槓桿。' }
        : { tone: 'good', claim: '精力足、撐得起財：機會來了接得住', because: `${dmWhy}（精力足、扛得起壓力），財星不喜不忌，錢多的時候撐得住。`, so: '財運旺的年份大膽接機會，其他年份穩穩累積。' };
  const ck = caiTone === '喜' ? 'good' : caiTone === '忌' ? 'bad' : f.weak ? 'weak' : 'strong';
  if (Y) carry.so = Y.carry[ck];
  else if (O && O.carry[ck]) carry.so = O.carry[ck];
  points.push({ ...carry, inVerdict: true });
  // 3. 守不守得住：財庫、比劫、紫微財帛宮和田宅宮
  const keepWhy = [
    f.vault && `八字有財庫（收藏財星的地支：${bws.have.join('、')}），還沒被沖開`,
    f.vaultOpen && `八字有財庫（${bws.have.join('、')}），但已經被沖開，錢進出都大`,
    f.noVault && `八字沒有財庫（收藏財星的那個地支不在${W}的命盤裡），錢不會自己留下來`,
    f.bijie && `比劫（代表朋友、同儕的字）有 ${g.比劫}，朋友、合夥容易把錢分走`,
    zw && zw.ji && '紫微管錢的財帛宮有化忌（卡關、放不下的記號），錢財容易起伏',
    zw && zw.void && '財帛宮有地空、地劫，錢來得快也去得快',
    zw && zw.lu && '財帛宮有祿，錢的來源順',
    zws && zws.tone > 0 && '田宅宮（紫微看存錢的宮）有祿，適合把錢放進房子這類看得到的資產',
    zws && zws.tone < 0 && '田宅宮（紫微看存錢的宮）有化忌或空劫，家用支出容易超出預期',
  ].filter(Boolean);
  const leak = f.bijie || (zw && (zw.ji || zw.void));
  // 八字有財庫、紫微卻說家用容易超支：兩邊都講。以前寫「天生存得了錢」，理由裡是「家用支出容易超出預期」
  const homeLeak = !!zws && zws.tone < 0;
  // 「被分走」是比劫（朋友、同儕）的事；只有財帛宮有卡關的星時，錢是進出不穩，不是被人分走
  const vaultClaim = f.bijie ? '有財庫，但要防錢被分走' : leak ? '有財庫，但錢的進出要管好' : homeLeak ? '存得了錢，花費要抓緊' : '守得住：天生存得了錢';
  const keepClaim = f.vault ? vaultClaim : f.vaultOpen ? '大進大出：要靠規則守財' : '錢不會自己留下來：要靠方法守';
  const K = Y ? Y.keep : O ? { ...KEEP_TIPS, ...O.keep } : { ...KEEP_TIPS, vault: '把錢慢慢換成看得到的資產（房子、定存、長期投資），讓財庫發揮作用。' };
  const keepSo = [f.noVault && K.noVault, f.vaultOpen && K.openVault, f.vault && K.vault, f.bijie && K.bijie, zw && (zw.ji || zw.void) && K.leak, homeLeak && K.home].filter(Boolean).slice(0, 2).join('');
  const lucky = !!((zw && zw.lu) || (zws && zws.tone > 0)); // 紫微管錢、存錢的宮有祿
  const keepTone = f.vault ? (leak || homeLeak ? 'info' : 'good') : leak ? 'bad' : f.vaultOpen && !lucky ? 'bad' : 'info';
  points.push({ top: true, tone: keepTone, claim: keepClaim, because: end(keepWhy.join('；')), so: keepSo });
  // 4. 最適合、不建議的賺錢方式（8 種全部比一比在下面）；孩子講的是長大以後
  const topList = ch.top.map(shortLabel).join('、');
  const badList = ch.bad.map((c) => `${shortLabel(c)}（${firstReason(c, -1)}）`).join('；');
  points.push({
    top: true,
    tone: 'good',
    claim: ch.top.length ? (Y ? Y.best(topList) : `最適合：${topList}`) : O ? O.noTop : '沒有特別突出的財路：以本業為主',
    because: ch.top.length ? `最合${W}的三種：${ch.top.map((c) => `${shortLabel(c)}（${firstReason(c, 1)}）`).join('；')}。` : `${ch.rows.length} 種賺錢方式比下來，命盤和測驗沒有一種特別突出。`,
    so: ch.bad.length ? (Y ? Y.avoid(badList) : `不建議或只能小額：${badList}。`) : Y ? Y.grow : O ? O.grow : '先把本業的專業做深。',
  });
  // 5. 什麼時候衝、什麼時候守
  // 孩子的年份從 18 歲起：那十年剛出社會，講找工作、存第一筆錢，不講加薪、置產。
  // 大人只講賺錢的事：以前連換工作、置產都叫人排在這幾年，可是那兩件各有自己的年份（工作頁的時機、置產專題），
  // 整本報告印在一起才看出來對不上（虛構的 39 位大人有 3 位，財運叫他置產的那一年，置產寫「不裝修、不換屋」）
  // 照那幾年的年紀講（第三十八輪）：財運旺的年份全在 60 歲以後照長輩講，跨過 60 歲分兩段（MIXED_60）；叮嚀同一條線
  const gs = spanOf(C, yp.good);
  const OM = OLD_TOPIC.money;
  points.push(...yearPoints(C, yp, {
    good: { label: '財運旺', so: Y ? Y.good : gs === 'old' ? OM.good : gs === 'mixed' ? MIXED_60.money : '談加薪、接案子、投資自己排在這幾年。' },
    // 守不守得住那一點已經講過「不借錢、不作保」的人，這裡換一件事講
    care: { label: '守財', so: keepSo.includes('不作保') ? '這幾年大筆的錢先放著，不加碼、不換新的投資。' : '這幾年不借錢、不作保、不衝動投資。' },
    none: { claim: Y ? Y.none : '未來 10 年財運平穩，沒有大起大落', because: '這十年的流年沒有財星大旺，也沒有劫財奪財，紫微四化沒有集中進財帛宮。', so: spanOf(C, []) === 'old' ? OM.noneSo : '穩穩累積就是最好的策略。' },
  }));

  const carryShort = caiTone === '喜' || (caiTone !== '忌' && !f.weak) ? '財來接得住' : caiTone === '忌' ? '錢多事也多' : '先顧好身體才接得住財';
  const S = Y ? { ...Y.keep, ...Y.steps, emergency: Y.steps.account } : O ? { ...KEEP_TIPS, ...O.keep } : KEEP_TIPS;
  const keep = [S.base, S.emergency];
  if (f.bijie) keep.push(S.bijie);
  if (f.pian) keep.push(S.pian);
  if (zw && (zw.ji || zw.void)) keep.push(S.leak);
  if (homeLeak) keep.push(S.home);
  if (f.noVault) keep.push(S.noVault);
  if (f.vaultOpen) keep.push(S.openVault);
  if (f.weak) keep.push(S.weak);
  return {
    id: 'money', badge: type.label, lead: leadOf(C, 'money'), grown: C.grown || null,
    // 斷語講總評：是什麼命、接不接得住。守不守得住、最旺哪一年是三行結論的細節，斷語不再講（2026-12-15：斷語和第三行的年份連看兩遍）
    verdict: `${W}${((O || Y)?.verdict || {})[kind] || MONEY_VERDICT[kind]}；${carryShort}。`,
    // 財運旺的年份已經寫在三行結論：叮嚀不再說「今年財運就旺」「2028 年起財運轉旺」（12/13 截圖：同一年看三遍），只講現在怎麼做。
    // 孩子的年份從 18 歲起，「今年拼一下」不會發生：叮嚀對爸媽講現在怎麼教
    // 長輩不講「拼一下」「把本事練好」「到老都穩」（OLD_TOPIC.money.closing）
    closing: Y ? (f.pian ? Y.closePian(W) : Y.closeBase(W)) : whenClosing(C, yp.good, gs === 'old' ? { ...OM.closing, later: () => OM.closing.later } : {
      now: '今年拼一下就有：賺到的先存起來。',
      later: () => '現在把本事練好、存款存好：財運到了才接得住，不用急。',
      none: '錢是慢慢存出來的：守住存錢的規則，到老都穩。',
    }),
    points,
    why: [],
    remedies: [{ title: Y ? Y.remedyTitle : '守財做法，一步一步來', steps: keep }],
    // 孩子不帶去樂透（彩券是成年人的事）
    boosts: [
      ...(Y ? [] : ['偏財的好日子：到「占卜 → 樂透」看未來 7 天的偏財走勢（只當參考，彩券只當娛樂）。']),
      '家裡的財位、財庫怎麼擺：看「開運佈置」。',
      ...(f.talent ? [Y ? Y.talent : O ? O.talent : '才華生財：把會的東西整理成作品集或課程，接案、教課比單靠薪水更有成長空間。'] : []),
    ],
    channels: ch.rows,
    years: yp,
    notes: ['這不是投資建議：投資標的和風險要自己研究。'],
    combos: [
      ...(Y ? [] : [{ label: '樂透', why: '未來 7 天的偏財走勢', go: ['oracle', { panel: 'lotto' }] }]),
      { label: '開運佈置', why: '財位、財庫的擺設', go: ['destiny', { tool: 'fengshui' }] },
      { label: '工作與未來方向', why: Y ? kidTopic(C.life).careerWhy : O ? OLD_TOPIC.careerWhy : '適合的工作和真實薪資', go: ['destiny', { tool: 'career' }] },
    ],
  };
}

// ── 感情與婚姻 ───────────────────────────────────────────────────────────

// fix 只講怎麼做：是什麼樣的人，斷語和這一點的標題（TAGS 的 love）已經講了。以前「很會照顧人，也別忘了讓自己被照顧」下面接
// 「很會照顧人：也要讓自己被照顧…」（2026-12-28，整本報告印在一起才看出來）
const LOVE_STYLE = {
  lead: { label: '主動熱烈型', fix: '重要的決定先問對方想怎麼做，聽完再講自己的想法。' },
  independent: { label: '需要空間型', fix: '先講好各自的時間，對方才不會覺得被冷落。' },
  steady: { label: '慢熱穩定型', fix: '喜歡就多表達一點，別讓對方一直猜。' },
  creative: { label: '浪漫表達型', fix: '熱戀期過了，用一起嘗試新事物維持熱度。' },
  social: { label: '人緣好型', fix: '有伴之後和異性互動多一分分寸，聚會帶另一半一起去。' },
  sensitive: { label: '細膩敏感型', fix: '不舒服就說出來，不要等對方發現。' },
  analytic: { label: '理性溝通型', fix: '對方難過時先陪伴、先聽，再講道理。' },
  adventurous: { label: '追求新鮮型', fix: '每個月安排一件兩個人都沒做過的事。' },
  caring: { label: '照顧付出型', fix: '需要幫忙就開口講，別一個人全部做完。' },
  disciplined: { label: '認真負責型', fix: '相處時先不談待辦和開銷，小事做到八十分就好。' },
  learning: { label: '一起成長型', fix: '一起上課、旅行，比送禮更能拉近距離。' },
  wealth: { label: '務實條件型', fix: '條件之外，也看兩個人在一起開不開心。' },
  romance: { label: '魅力桃花型', fix: '先當朋友相處一陣子，看對方怎麼對待家人。' },
};
const AMOUNT_CLAIM = { low: '感情來得慢一點，要主動經營', mid: '緣分自然，感情能順順發展', high: '異性緣好、選擇多' };
/**
 * 配偶星不多不少，但配偶星、配偶宮是忌神，或日支被沖：結論兩邊都講。以前只看配偶星有幾個，一律寫「感情能順順發展」，
 * 下面的理由卻是「感情容易帶來壓力」「相處要多磨合」「變動多」（360 位虛構的人裡 246 位有壞的、137 位只有壞的，2026-12-22）
 */
const MID_CARE = { helped: '另一半幫得上忙，相處要多花心思', plain: '緣分不缺，相處要多花心思' };
const AMOUNT_SO = {
  low: '多參加有興趣的團體、課程，讓感情在相處裡自然發生；別因為年紀焦慮。',
  mid: '照自己的步調交往，重要的事多溝通就好。',
  high: '看人品和價值觀，不急著定下來，也別同時曖昧好幾個。',
};

/**
 * 感情年份：配偶星年、流年合沖日支、紅鸞天喜、紫微四化進夫妻宮。
 * 紅鸞、天喜（shensha-rules.js 寫了出處）只往上加（liftBy）：紅鸞是姻緣喜事加 1 分、天喜是一般喜事加半分。
 * 抽出來給沒填出生時間的「幾成出生時間」用（birth-variants.js）：同一套規則，兩邊才不會說不同的年份。
 * @param C topicContext 的結果；只用到 bazi、gender、years、lns、zyear
 */
export function loveYears(C) {
  const hx = C.bazi ? hongLuan(C.bazi.pillars[0].zhi) : null;
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    let star = null;
    if (ln) {
      const spouse = C.gender === '女' ? ['正官', '七殺'] : C.gender === '男' ? ['正財', '偏財'] : [];
      if (spouse.includes(ln.shishen)) { s += 1; w.push(`${ln.shishen}年（配偶星到位，感情事多）`); }
      if (ln.relations.some((r) => r.pillar === '日柱' && r.type === '六合')) { s += 1; w.push('流年合日支（配偶宮逢合）'); }
      if (ln.relations.some((r) => r.pillar === '日柱' && r.type === '六沖')) { s -= 1; w.push('流年沖日支（感情變動）'); }
      // 〈安紅鸞天喜訣〉「五十年後不相宜」：虛歲過 50 的年份不加分（也不改說成壞事）
      if (hx && y - C.bazi.pillarYear + 1 <= 50) {
        if (ln.ganzhi[1] === hx.紅鸞) star = { v: 1, name: '紅鸞星動', say: '主姻緣、喜事' };
        else if (ln.ganzhi[1] === hx.天喜) star = { v: 0.5, name: '天喜星動', say: '主喜事' };
      }
    }
    const own = s; // 到這裡都是八字，下面是紫微
    const z = C.zyear(y);
    if (z) {
      const good = [['化祿', z.lu], ['化權', z.quan], ['化科', z.ke]].filter(([, p]) => p === '夫妻');
      if (good.length) { s += 1; w.push(`流年${good.map(([m]) => m).join('、')}進夫妻宮`); }
      if (z.ji === '夫妻') { s -= 1; w.push('流年化忌進夫妻宮'); }
      if (z.palace === '夫妻') { s += 0.5; w.push('流年命宮走到夫妻宮'); }
    }
    return { year: y, gz: ln ? ln.ganzhi : null, score: round(liftBy(s, star, w)), sides: sidesFrom({ 八字: scoreTone(own), 紫微: scoreTone(s - own) }), why: w };
  });
  return pickYears(yrs, { goodAt: 1, careAt: -1 });
}

/** 10 年內沒有感情運旺的年份時，往後再找 20 年（同一套規則），回傳第一個；都沒有回 null */
function nextLoveYear(C, span = 20) {
  if (!C.bazi) return null;
  const last = C.years[C.years.length - 1];
  const more = Array.from({ length: span }, (_, i) => last + 1 + i);
  const yp = loveYears({ ...C, years: more, lns: liunian(C.bazi, more) });
  return [...yp.all].filter((y) => y.score >= yp.goodAt).sort((a, b) => a.year - b.year)[0] || null;
}

/** 愛的方式只有一家說到時，照哪一家看（金星、夫妻宮的星、個性） */
const LOVE_BY = { 占星: '金星', 紫微: '夫妻宮的星', 個性: '個性' };
function loveTopic(C) {
  const W = who(C.name);
  // 孩子：年份從 18 歲起（grownCtx），怎麼做加「長大後」，叮嚀講現在怎麼交朋友
  const Y = C.grown ? kidTopic(C.life).love : null;
  // 長輩：感情就是現在，不講認識人、告白、談婚嫁、單身的（OLD_TOPIC.love，判斷照算）
  const O = isOld(C) ? OLD_TOPIC.love : null;
  const life = O ? 'old' : 'work';
  const styleOf = (tag) => ({ ...LOVE_STYLE[tag], ...(O && O.style[tag]) });
  const sig = C.reading ? C.reading.signals : null;
  const points = [];
  // 愛的方式：金星、夫妻宮主星、個性的共同點，一起投票
  const votes = new Map();
  const vote = (tags, src) => { for (const t of tags) { if (!votes.has(t)) votes.set(t, new Set()); votes.get(t).add(src); } };
  if (sig) for (const x of sig.loveStyle) vote(x.tags, x.system);
  for (const t of C.consensus) vote([t], '個性');
  const style = [...votes].map(([tag, s]) => ({ tag, n: s.size, systems: [...s] })).filter((x) => LOVE_STYLE[x.tag]).sort((a, b) => b.n - a.n)[0] || null;
  // 沒有出生時間時，金星當天沒換星座才算得準（同 reading.js bodySign）
  const venus = !C.natal ? null : C.natal.mode === 'timed' ? C.natal.positions.Venus.sign : (C.natal.ranges?.Venus?.signs?.length === 1 ? C.natal.ranges.Venus.signs[0] : null);
  // 長輩的金星不寫「追求時很主動」「需要聊得來的伴侶」（signLove，第二十四輪）
  const venusWhy = venus !== null && venus !== undefined ? `金星（代表愛情和品味的行星）在${SIGNS[venus].name}：${signLove(venus, life)}。` : '';
  // inVerdict：斷語講了是哪一型，這一點不再進三行結論
  if (style) {
    const love = tagLove(style.tag, life);
    // 只有一家說到時不寫「同斷」（「占星同斷」讀不通），寫照哪一家看。第二十八輪個性區不再靠血型湊兩家，
    // 「占星、個性同斷」裡的個性常是血型湊的，改完只剩金星說到的從 240 位虛構的人裡 18 位變 34 位
    const by = style.n > 1 ? `${style.systems.join('、')}同斷：` : `照${LOVE_BY[style.systems[0]]}看，`;
    points.push({ inVerdict: true, tone: 'info', claim: `${W}是「${styleOf(style.tag).label}」：${love.split('，')[0]}`, because: `${venusWhy}${by}${W}${love}。`, so: styleOf(style.tag).fix });
  } else if (venusWhy) {
    points.push({ inVerdict: true, tone: 'info', claim: '愛的方式沒有一致的斷法', because: `${venusWhy}八字、紫微沒有斷到同一種愛的方式，這點不下斷語。`, so: '想知道兩個人合不合，用「占卜 → 配對」把對方一起排進來看。' });
  }
  // 緣分：八字配偶星（要有性別）、配偶宮、日支被沖、桃花
  let amount = null;
  // 八字看緣分好不好：命裡有配偶星算一個好，配偶星、配偶宮是喜用各加一個，是忌神、日支被沖各扣一個
  let fateGood = false;
  if (C.bazi && (C.gender === '男' || C.gender === '女')) {
    const stars = C.gender === '女' ? ['正官', '七殺'] : ['正財', '偏財'];
    let n = 0;
    for (const p of C.bazi.pillars.filter(Boolean)) {
      if (p.label !== '日柱' && stars.includes(p.shishen)) n += 1;
      for (const hd of p.hidden) if (stars.includes(hd.shishen)) n += 0.5;
    }
    amount = n === 0 ? 'low' : n >= 3 ? 'high' : 'mid';
    const st = C.tone(C.gender === '女' ? '官殺' : '財');
    const day = C.bazi.pillars[2];
    const dt = C.ys ? (ZHI_WX[day.zhi] === C.ys.primary || ZHI_WX[day.zhi] === C.ys.secondary ? '喜' : C.ys.avoid.includes(ZHI_WX[day.zhi]) ? '忌' : '平') : '平';
    const clashed = C.bazi.pillars.filter((p) => p && p.label !== '日柱' && branchRelations(p.zhi, day.zhi).includes('六沖'));
    const peach = C.ss.find((x) => x.name === '桃花');
    const helps = [st, dt].filter((x) => x === '喜').length;
    const cares = [st, dt].filter((x) => x === '忌').length + (clashed.length ? 1 : 0);
    fateGood = amount !== 'low' && 1 + helps - cares > 0;
    const extra = [
      st === '喜' && `配偶星又是${W}的喜用（對${W}有幫助的五行），另一半是${W}的助力`,
      st === '忌' && `配偶星是${W}的忌神（對${W}不利的五行），${O ? O.starBad : '感情容易帶來壓力，選對人比早結婚重要'}`,
      dt === '喜' && `配偶宮（日支${day.zhi}，代表婚姻生活的位置）是喜用，另一半能幫${W}`,
      dt === '忌' && `配偶宮（日支${day.zhi}，代表婚姻生活的位置）是忌神，${O ? O.dayBad : '相處要多磨合，找個性互補的人'}`,
      clashed.length && `日支被${clashed.map((p) => p.label).join('、')}沖（位置正對面互相衝撞），感情、婚姻變動多`,
      peach && `命帶桃花（${peach.at.join('、')}，主人緣和吸引力）`,
    ].filter(Boolean);
    points.push({
      tone: amount === 'mid' && !cares ? 'good' : 'info',
      claim: amount === 'mid' && cares ? MID_CARE[helps ? 'helped' : 'plain'] : (O && O.amountClaim[amount]) || AMOUNT_CLAIM[amount],
      because: end(`${C.gender === '女' ? '女命以官殺為夫星' : '男命以財星為妻星'}（配偶星，代表伴侶的字），${W}命中有 ${n} 個${extra.length ? `；${extra.join('；')}` : ''}`),
      so: `${Y ? Y.amountSo[amount] : O ? O.amountSo[amount] : AMOUNT_SO[amount]}${clashed.length ? (O ? O.clashSo : '晚一點定下來、多溝通，變動就少。') : ''}`,
    });
  }
  // 紫微夫妻宮
  const wife = C.palace('夫妻');
  let wifeTone = null;
  if (wife) {
    const sf = sanFang(C.ziwei, wife);
    wifeTone = sf.tone;
    const stars = wife.major.length ? wife.major : (C.ziwei.palaces.find((q) => q.index === (wife.index + 6) % 12) || { major: [] }).major;
    const text = stars.map((s) => zwStar(s.name, 'love', life)).filter(Boolean).join('');
    const all = [...wife.major, ...wife.minor];
    const lu = all.some((s) => s.mutagen === '化祿');
    const ji = all.some((s) => s.mutagen === '化忌');
    const adj = [...wife.adjective, ...(C.palace('命宮') || { adjective: [] }).adjective];
    const xi = adj.includes('紅鸞') || adj.includes('天喜');
    const good = sf.tone === 'good' || lu;
    const bad = sf.tone === 'bad' || ji;
    points.push({
      tone: good && !bad ? 'good' : bad && !good ? 'bad' : 'info',
      claim: lu ? `另一半常是${W}的貴人` : ji ? '感情容易牽掛，期待要說出口' : sf.tone === 'good' ? '感情的底子不錯' : sf.tone === 'bad' ? '相處容易有小摩擦' : '感情平穩',
      because: end([
        `紫微管感情的夫妻宮${wife.major.length ? '' : '沒有主星、借對面的宮看，'}主星是${stars.map((s) => s.name).join('、') || '（從缺）'}${text ? `：${text.replace(/。$/, '')}` : ''}`,
        `連同三方四正（相關的三個宮）一起看，${sf.tone === 'good' ? '吉星多' : sf.tone === 'bad' ? '煞星多' : '吉煞平均'}`,
        lu && '夫妻宮有化祿（好運、順利的記號），感情帶福氣',
        ji && '夫妻宮有化忌（卡關、放不下的記號），容易牽掛、計較',
        xi && `命宮或夫妻宮見紅鸞、天喜（${O ? O.xi : '喜事、桃花的星'}），主有好消息`,
      ].filter(Boolean).join('；')),
      so: Y ? Y.wifeSo[ji ? 'ji' : bad ? 'bad' : 'ok'] : ji ? '把期待說出口，不要等對方猜；吵架不過夜。' : bad ? '固定安排兩個人的時間，不高興當下就講開。' : '照現在的方式經營，重要的決定一起商量。',
    });
  }
  // 兩個系統一致才講緣分的結論
  const fateAgree = amount && wifeTone ? ((amount === 'low' && wifeTone === 'bad') ? 'late' : (fateGood && wifeTone === 'good') ? 'good' : null) : null;
  const yp = loveYears(C);
  // 照那幾年的年紀講（第三十八輪）：感情運旺的年份全在 60 歲以後照長輩講，跨過 60 歲分兩段（MIXED_60）
  const OL = OLD_TOPIC.love;
  const gs = spanOf(C, yp.good);
  points.push(...yearPoints(C, yp, {
    good: { label: '感情運旺', so: gs === 'old' ? OL.good : gs === 'mixed' ? MIXED_60.love : '想認識人、告白、談婚嫁排在這幾年。' },
    care: { label: '感情要多溝通', so: '這幾年吵架不過夜，大決定多談幾次。' },
    none: { claim: Y ? Y.none : '未來 10 年感情平穩，沒有大起大落', because: `這十年沒有一年，感情的好條件（${C.gender ? '配偶星年、' : ''}流年合到婚姻的位置${C.ziwei ? '、紫微四化進夫妻宮' : ''}）明顯多過要小心的；紅鸞、天喜單獨碰到不算。`, so: '照自己的步調，重要的事多溝通。' },
  }));
  // 使用者問「哪一年會結婚，沒有就要等到哪一年」：10 年內沒有感情運旺的年份，往後找到 30 年
  const next = yp.good.length ? null : nextLoveYear(C);
  if (next) points.push({ ...inYears(C, [next]), top: true, tone: 'info', claim: `下一個感情運旺的年份：${ya(C, next.year)}`, because: end(yearsWhy(C, [next])), so: spanOf(C, [next]) === 'old' ? OL.next : '這之前照自己的步調經營；到那一年主動一點，想認識人、談婚嫁就排在那時。' });
  const label = style ? styleOf(style.tag).label : '說法分散';
  const fateShort = fateAgree === 'good' ? '；緣分不錯（八字、紫微同斷）' : fateAgree === 'late' ? '；感情要主動經營（八字、紫微同斷）' : '';
  return {
    id: 'love', badge: label, lead: leadOf(C, 'love'), grown: C.grown || null,
    // 斷語講是哪一型（連同要提醒的那一面）和緣分的總評；感情運旺的年份（10 年內沒有就是下一個）是三行結論的細節，
    // 斷語不再講（2026-12-15）。是哪一型那一點不進三行結論，它的提醒就寫在斷語裡，不打開完整解讀也看得到
    verdict: style ? `${W}是「${label}」：${tagLove(style.tag, life)}${fateShort}。` : `${W}愛的方式沒有一致的斷法${fateShort}。`,
    // 感情運旺的年份（10 年內沒有就是下一個）已經寫在三行結論，叮嚀只講現在怎麼做；
    // 也不重講三行結論的「怎麼做」（想認識人、主動一點、重要的事多溝通、吵架不過夜都已經在上面）
    // 孩子的年份從 18 歲起，「單身的、有伴的」都還早：叮嚀講現在怎麼學交朋友
    // 叮嚀照今年的年紀，不跟著年份換（第三十八輪）：感情的叮嚀講現在的日子怎麼過，大人版沒有上班年紀才有的事；
    // 長輩版「日子照自己的步調過」會重講 59 歲的人卡上大人版緣分那一點的「照自己的步調交往」（60 位虛構的人掃到）
    closing: Y ? Y.closing(W) : whenClosing(C, yp.good.length ? yp.good : [next].filter(Boolean), O ? { ...O.closing, later: () => O.closing.later } : {
      now: '別等人來找：單身的多出去走走，有伴的把下一步談定。',
      later: () => '感情不用急：先把自己照顧好，生活圈多走動。',
      none: '感情靠經營不靠運氣：有伴的多花時間相處，單身的多認識新朋友。',
    }),
    points,
    why: [],
    remedies: [],
    boosts: [],
    years: yp,
    notes: !(C.gender === '男' || C.gender === '女') ? ['沒有性別：八字和紫微裡看另一半的地方都不能看，補上性別會更完整。'] : [],
    // 孩子沒有配對可看（couple.js 的 minorNote）
    combos: Y ? [{ label: '家人關係', why: Y.familyWhy, go: ['destiny', { tool: 'family' }] }] : [{ label: '配對', why: '兩個人一起看：相處、化解、兩人都順的日子', go: ['oracle', { panel: 'match' }] }],
  };
}

// ── 貴人與人際 ───────────────────────────────────────────────────────────
// 2026-12-15 和八字卡統一（people-texts.js 開頭有來由）：最大的助力照喜用講，喜用五行對日主是哪一類十神，就最需要那一類的人。
// 以前照印星、比劫的數量講長輩貴人、朋友貴人，和八字卡打架（印星是忌神的人也被說「長輩是最大的助力」）；
// 貴人年也從「印年」改成「流年天干走到最需要的那一類」。天乙貴人、紫微、瑪雅、劫財年照舊。

/** 十神 → 五類（比肩、劫財 → 比劫…） */
const groupOf = (ss) => Object.entries(SHISHEN_GROUPS).find(([, v]) => v.members.includes(ss))?.[0] || null;

function helpersTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const [year, , day] = C.bazi.pillars;
  const zhis = [...new Set([...TIANYI[day.gan], ...TIANYI[year.gan]])];
  const animals = zhis.map((z) => SHENGXIAO[ZHI.indexOf(z)]);
  const has = C.hasShen('天乙貴人');
  const g = C.groups;
  const ys = C.ys;
  const need = roleOf(C.dmWx, ys.primary);
  const P = ROLE_PEOPLE[need];
  // 三段年紀（未滿 18 歲、上班年紀、六十歲以上）：看孩子不講同事、合夥、求職，看爸媽不講主管（HELPER_LIFE）。
  // 看別人時寫名字（W），以前這一題的幾句寫死「你」，看小寶的頁面也寫「屬馬的人是你的貴人」
  const { life } = C;
  const H = HELPER_LIFE;
  const HW = helperWords(life);
  const points = [];
  points.push({
    tone: 'good',
    claim: `屬${animals.join('、')}的人是${W}的貴人`,
    because: `天乙貴人（最有名的貴人星）以日干、年干查：${W}日干${day.gan}、年干${year.gan}，貴人在${zhis.join('、')}，也就是屬${animals.join('、')}的人${has ? `；${W}命中也帶天乙貴人，遇到困難常有人出手` : ''}。`,
    so: H.tianyiSo[life],
  });
  // 最大的助力：喜用是哪一類，就最需要哪一類的人。這一類在命盤裡少，人不會自己上門；強弱在分界附近時，另一種看法下最需要誰也寫出來
  const few = g[need] < 1.5 ? `；這一類在命盤裡${g[need] ? `只有 ${g[need]}` : '沒有'}，這種人不會自己上門，${HW.few}` : '';
  const alt = ys.borderline && ys.alt ? roleOf(C.dmWx, ys.alt.primary) : null;
  const altText = alt && alt !== need ? `${W}的強弱在分界附近，看成${ys.alt.strength}時最需要「${ys.alt.primary}」，就換成${ROLE_BRIEF[alt][life]}。` : '';
  // inVerdict：斷語講了最大的助力是哪一種人，這一點不再進三行結論（三行講生肖、年份、紫微看的人際）
  points.push({
    inVerdict: true,
    tone: 'good',
    claim: say(P.claim, life, W),
    because: `${W}的喜用（對${W}最有幫助的五行）是「${ys.primary}」，${ys.primary}對日主${C.dmWx}來說是${starOf(need, life)}${few}。${altText}`,
    so: say(P.find, life, W),
  });
  let friendsBad = false;
  let zwPoint = null;
  if (C.ziwei) {
    const LUCKY = ['左輔', '右弼', '天魁', '天鉞'];
    const lucky = [C.palace('命宮'), C.palace('遷移')].flatMap((p) => p.minor.filter((s) => LUCKY.includes(s.name)).map((s) => `${s.name}在${pal(p.name)}`));
    const notes = [];
    // 幫得上忙的、相處要有耐心的各是哪些人。以前三個宮只要有一個好，結論就寫「人際是你的資源」，理由裡卻寫著
    // 另外兩個宮煞星多、有化忌（360 位虛構的人裡 130 位看到這句，49 位的理由同時有壞的，2026-12-22）
    const helps = [];
    const cares = [];
    for (const [n, role] of [['僕役', H.zwRoles[life].僕役], ['父母', H.zwRoles[life].父母], ['遷移', '出外遇到的人']]) {
      const p = C.palace(n);
      const sf = sanFang(C.ziwei, p);
      const ji = [...p.major, ...p.minor].some((s) => s.mutagen === '化忌');
      if (n === '僕役' && ji) friendsBad = true;
      if (ji) notes.push(`${pal(n)}（管${role}）有化忌（卡關的記號），${role}的事容易牽掛`);
      else if (sf.tone === 'good') notes.push(`${pal(n)}（管${role}）連同三方四正（相關的三個宮）吉星多，${role}是${W}的助力`);
      else if (sf.tone === 'bad') notes.push(`${pal(n)}（管${role}）煞星多，和${role}相處要多一分耐心`);
      if (ji || sf.tone === 'bad') cares.push(role);
      else if (sf.tone === 'good') helps.push(role);
    }
    const plus = helps.length + (lucky.length ? 1 : 0);
    const bad = plus <= cares.length;
    const good = !plus ? '' : lucky.length ? HW.lucky : cares.length ? `${helps.join('、')}幫得上忙` : HW.asset(W);
    const care = friendsBad ? H.friendsBad[life].claim : !cares.length ? '' : plus ? `和${cares.join('、')}相處要有耐心` : HW.patience;
    if (lucky.length || notes.length) {
      zwPoint = {
        tone: friendsBad ? (bad ? 'bad' : 'info') : bad ? 'info' : 'good',
        claim: [good, care].filter(Boolean).join('，'),
        because: end([lucky.length && `紫微的${lucky.join('、')}（左輔右弼是助力、天魁天鉞是貴人的星）`, ...notes].filter(Boolean).join('；')),
        so: friendsBad ? H.friendsBad[life].so : say(H.thanks, life, W),
      };
    }
  }
  // 份量多、偏偏是忌神的長輩緣或朋友緣：緣分照收，別太依賴（取份量大的一類）。朋友的事紫微已經叫人防了，就不再講朋友
  const crowd = ['比劫', '印'].filter((r) => g[r] >= 1.5 && C.tone(r) === '忌' && !(r === '比劫' && friendsBad)).sort((a, b) => g[b] - g[a])[0];
  if (crowd) {
    const wx = WX5.find((x) => roleOf(C.dmWx, x) === crowd);
    points.push({
      tone: 'info',
      claim: CROWDED_PEOPLE[crowd][life].claim,
      because: `八字裡${starOf(crowd, life)}有 ${g[crowd]}，份量不少，但這一類的五行「${wx}」是忌神（對${W}不利的五行）：太多主${tooMuchOf(crowd, life)}。`,
      so: CROWDED_PEOPLE[crowd][life].so,
    });
  }
  if (zwPoint) points.push(zwPoint);
  if (C.mayaAnalog) points.push({ tone: 'good', claim: `這種個性的人最能補${W}`, because: `瑪雅曆的支持位（最能幫${W}的那種人）是${C.mayaAnalog}。`, so: HW.mayaSo(W) });
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    // 括號裡講誰幫得上、要防什麼：照那一年的年紀（大人 60 歲以後不寫「主管提拔」「合夥、借貸要防」，
    // 孩子 18 歲以後不寫「師長相助」「交友、借東西要防」）
    const L = lifeOfYear(C, y);
    if (ln) {
      if (TIANYI[day.gan].includes(ln.ganzhi[1])) { s += 1; w.push('地支逢天乙貴人（貴人年）'); }
      // 最需要朋友那一型碰上劫財年：加一分又扣一分，照算，括號合成一句（H.jieBoth），不在同一列寫兩次劫財年（第四十輪）
      const jie = ln.shishen === '劫財';
      if (groupOf(ln.shishen) === need) { s += 1; if (!jie) w.push(`${ln.shishen}年（${P.year[L]}）`); }
      if (jie) { s -= 1; w.push(`劫財年（${need === '比劫' ? H.jieBoth[L] : H.jie[L]}）`); }
    }
    const own = s; // 到這裡都是八字，下面是紫微
    const z = C.zyear(y);
    if (z) {
      if ([z.lu, z.quan, z.ke].some((p) => p === '僕役' || p === '父母')) { s += 0.5; w.push('流年祿權科進僕役或父母宮'); }
      if (z.ji === '僕役') { s -= 1; w.push('流年化忌進僕役宮'); }
    }
    return { year: y, gz: ln ? ln.ganzhi : null, score: round(s), sides: sidesFrom({ 八字: scoreTone(own), 紫微: scoreTone(s - own) }), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 1, careAt: -1 });
  // 十年一定有兩年天干屬喜用：沒有貴人年，是那幾年都碰上要防的記號、好壞抵消，照實講
  // 照那幾年的年紀講：貴人年、要防的年份全在 60 歲以後照長輩講、全在 18 歲以後照大人講，跨過一條線分兩段（mixedOf）
  const gs = spanOf(C, yp.good);
  const cs = spanOf(C, yp.care);
  points.push(...yearPoints(C, yp, {
    // 六十歲以上不叫人求職、找合作，孩子不叫他合夥、借貸（和叮嚀同一條線）
    good: { label: '貴人年', so: gs === 'mixed' ? mixedOf(C).helpers.good : H.goodSo[gs] },
    care: { label: '人際要防', so: cs === 'mixed' ? mixedOf(C).helpers.care : H.careSo[cs] },
    none: { claim: '未來 10 年貴人運平穩', because: `這十年逢天乙貴人、天干屬「${ys.primary}」（${W}最需要的五行）的年份，都碰上要防的記號（劫財年${C.ziwei ? '、紫微化忌進僕役宮' : ''}），好壞抵消。`, so: `貴人靠平常累積：${H.keep[spanOf(C, [])]}` },
  }));
  return {
    id: 'helpers', badge: P.badge[life],
    // 斷語講總評：命中帶不帶貴人星、最大的助力是哪一種人、這種人會不會自己上門。屬什麼生肖、哪幾年、朋友的事要防
    // 是三行結論的細節，斷語不再講（2026-12-15：以前斷語把三行結論接起來講一遍）
    // 這一類在命盤裡少（不到 1.5）就要主動去找，和那一點的「為什麼」同一個門檻
    verdict: has
      ? `${W}命中帶貴人星，遇到難關常有人出手；${say(P.claim, life, W)}${g[need] < 1.5 ? `，這種人${HW.few}` : ''}。`
      : g[need] < 1.5 ? `${W}的貴人${HW.few}：${say(P.claim, life, W)}。` : `${W}的貴人就在身邊：${say(P.claim, life, W)}，${HW.near}。`,
    // 老師叮嚀（口吻範本的命令句：「聚餐要去，這叫人際關係」）：依最需要哪一類人給一句怎麼相處；朋友的事要防時不叫人把朋友當資源。
    // 斷語已經說誰是最大的助力，叮嚀不再換句話說一次（12/13 截圖），只講怎麼做；去哪裡找是那一點的「怎麼做」，叮嚀講找到之後怎麼相處。
    // 朋友的事要防時，三行結論的「怎麼做」已經講了「借錢、作保：錢和責任一開始就寫清楚」，叮嚀只給態度
    closing: friendsBad ? HW.closing : say(P.close, life, W),
    points,
    why: [],
    remedies: [{ title: '怎麼找到、留住貴人', steps: [
      say(H.thanksStep, life, W),
      say(H.share, life, W),
      // 錢和責任的話上面那一點已經講了（紫微朋友要防、朋友多又是忌神），這裡不講第二次
      !friendsBad && crowd !== '比劫' && g.比劫 >= 2 ? H.friendsBad[life].so : H.keep[life],
    ] }],
    boosts: [],
    years: yp,
    notes: [],
    combos: [
      { label: '我需要的人', why: '五種人各幫什麼、名單上誰是', go: ['destiny', { tool: 'people' }] },
      { label: '家人關係', why: '家人之間誰幫誰、怎麼相處', go: ['destiny', { tool: 'family' }] },
    ],
  };
}

// ── 置產與居家 ───────────────────────────────────────────────────────────

function homeTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  // 孩子：年份從 18 歲起（grownCtx），斷語和怎麼做講存錢習慣、房間書桌，不講房貸、看房
  const Y = C.grown ? kidTopic(C.life).home : null;
  // 六十歲以上：有沒有財庫、哪幾年動照算，不講買房、房貸、頭期款、強迫儲蓄、多聽長輩，講房子和存款怎麼守、住得安全（OLD_TOPIC.home）
  const O = isOld(C) ? OLD_TOPIC.home : null;
  // 財庫被沖動的年份和下面的年份同一段（孩子從 18 歲起）
  const bws = baziWealthStore(C.bazi, C.years[0]);
  const zws = ziweiWealthStore(C.ziwei);
  const points = [];
  const opened = bws.have.length && bws.opened.length;
  const vk = bws.have.length ? (opened ? 'open' : 'vault') : 'none';
  // inVerdict：斷語講了有沒有財庫，這一點不再進三行結論（三行講紫微看的房子緣、長輩、年份）
  points.push({
    inVerdict: true,
    tone: bws.have.length && !opened ? 'good' : 'info',
    claim: Y ? Y.vaultClaim[vk] : O ? O.vaultClaim[vk] : bws.have.length ? (opened ? `財庫已沖開：置產能幫${W}把錢留住` : '有財庫：適合把錢慢慢換成資產') : '沒有財庫：買房是很好的強迫儲蓄',
    because: bws.have.length
      ? `八字的財庫（收藏財星的地支）在${W}的命盤裡：${bws.have.join('、')}${opened ? '，而且已經被沖開（位置正對面的地支衝到它），錢進出都大' : '，還沒被沖開，錢比較存得住'}。`
      : `八字的財庫（收藏財星的那個地支）不在${W}的命盤裡，錢不會自己留下來，要靠制度存。`,
    so: Y ? (vk === 'vault' ? Y.vaultSo.vault : Y.vaultSo.other)
      : O ? (vk === 'vault' ? O.vaultSo.vault : O.vaultSo.other)
      : bws.have.length && !opened ? '把錢慢慢換成看得到的資產（房子、定存、長期投資），讓財庫發揮作用。' : `房貸、定期定額這種「每個月自動扣」的方式最適合${W}：存錢變成習慣，不靠意志力。`,
  });
  if (zws) {
    points.push({
      tone: zws.tone > 0 ? 'good' : zws.tone < 0 ? 'bad' : 'info',
      claim: Y ? Y.zwClaim[zws.tone > 0 ? 'good' : zws.tone < 0 ? 'bad' : 'mid'] : zws.tone > 0 ? '房地產、家族資源有緣' : zws.tone < 0 ? (O ? O.zwBad : '買房要多比較、多看合約') : '居家運平穩',
      because: end(`紫微管房子和存錢的田宅宮：${zws.lines.map((l) => l.replace(/。$/, '')).join('；')}`),
      so: Y ? (zws.tone < 0 ? Y.zwSo.bad : Y.zwSo.other) : zws.tone < 0 ? '合約、產權、漏水壁癌多檢查，請專業的人一起看。' : O ? O.zwSo : '看房至少看三次（白天、晚上、下雨天），合約細看再簽。',
    });
  }
  if (C.groups.印 >= 1.5) points.push({ tone: 'good', claim: '和房子、家人有緣', because: `八字裡印星（代表長輩、房子、文書的字）有 ${C.groups.印}，主和房產、家人緣深。`, so: Y ? Y.yinSo(W) : O ? O.yinSo(W) : `買房、搬家多聽長輩的意見，家人是${W}的助力。` });
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (bws.openYears.includes(y)) { s += 1; w.push('財庫被沖動（適合置產，也防大花費）'); }
    if (ln) {
      if (ln.shishen === '正印') { s += 0.5; w.push('正印年（文書、房產）'); }
      if (ln.taisui.includes('沖太歲')) w.push('沖太歲（容易搬家、變動）');
    }
    const own = s; // 到這裡都是八字，下面是紫微
    const z = C.zyear(y);
    if (z) {
      const good = [['化祿', z.lu], ['化權', z.quan], ['化科', z.ke]].filter(([, p]) => p === '田宅');
      if (good.length) { s += 1; w.push(`流年${good.map(([m]) => m).join('、')}進田宅宮`); }
      if (z.palace === '田宅') { s += 0.5; w.push('流年命宮走到田宅宮'); }
      if (z.ji === '田宅') { s -= 1.5; w.push('流年化忌進田宅宮'); }
    }
    return { year: y, gz: ln ? ln.ganzhi : null, score: round(s), sides: sidesFrom({ 八字: scoreTone(own), 紫微: scoreTone(s - own) }), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 1, careAt: -1 });
  // 照那幾年的年紀講（第三十八輪）：宜置產的年份全在 60 歲以後，標題、怎麼做、叮嚀照長輩講（宜整修、搬家）；
  // 跨過 60 歲時標題照大人（最早那一年在 60 歲前），怎麼做分兩段（MIXED_60）。孩子從 18 歲起排，不會碰到
  const OH = OLD_TOPIC.home;
  const gs = spanOf(C, yp.good);
  const ns = spanOf(C, []);
  points.push(...yearPoints(C, yp, {
    good: { label: gs === 'old' ? OH.good.label : '宜買房、搬家', mark: '最好', so: Y ? Y.good : gs === 'old' ? OH.good.so : gs === 'mixed' ? MIXED_60.home : '看房、簽約排在這幾年。' },
    care: { label: '居家要守', so: '這幾年先不裝修、不換屋。' },
    none: { claim: Y ? Y.none : ns === 'old' ? OH.none.claim : '未來 10 年沒有特別突出的置產年', because: '這十年財庫沒有被沖動，紫微四化也沒有集中進田宅宮。', so: ns === 'old' ? OH.none.so : '以財務狀況為準：頭期款和緩衝金備好就可以看房。' },
  }));
  return {
    id: 'home', badge: bws.have.length ? '有財庫' : '靠制度存', lead: leadOf(C, 'home'), grown: C.grown || null,
    // 斷語講總評（有沒有財庫、錢怎麼守）；合約要多看、哪幾年宜置產是三行結論的細節，斷語不再講（2026-12-15）
    verdict: Y ? say(Y.verdict, vk, W) : O ? say(O.verdict, vk, W) : `${W}${bws.have.length ? (opened ? '財庫已沖開，置產能幫忙守住錢' : '命帶財庫，適合把錢慢慢換成資產') : '命無財庫，買房就是最好的強迫儲蓄'}。`,
    // 宜置產的年份已經寫在三行結論，叮嚀只講錢怎麼準備；沒有置產年時三行結論的「怎麼做」已經講了
    // 「頭期款和緩衝金備好就可以看房」，叮嚀改講心態（12/13 收尾：同一句在結論和叮嚀各看一次）
    // 孩子的年份從 18 歲起，頭期款還早：叮嚀講現在怎麼整理房間
    // 長輩不講頭期款：資金和家人的意見先備好（OLD_TOPIC.home.closing）
    closing: Y ? Y.closing(W) : whenClosing(C, yp.good, {
      now: gs === 'old' ? OH.closing.now : '頭期款和緩衝金先備好：看到對的就出手。',
      later: () => (gs === 'old' ? OH.closing.later : '頭期款從現在開始存：時機到了再出手，不用急。'),
      none: '房子不用急：不跟風、不硬撐，量力就好。',
    }),
    points,
    why: [],
    remedies: [Y ? { title: Y.remedyTitle, steps: Y.steps } : O ? { title: O.remedyTitle, steps: O.steps } : { title: '買房前先做的事', steps: [
      '頭期款以外，留 6 個月的房貸和生活費當緩衝，再決定買多大。',
      '房貸月付控制在收入的三分之一以內。',
      '房子的方位、擺設：看「開運佈置」的個人吉方和財位。',
    ] }],
    boosts: [],
    years: yp,
    notes: !C.ziwei ? ['沒有出生時間或性別：紫微裡看房子的地方沒有算進來。'] : [],
    combos: [{ label: '開運佈置', why: Y ? Y.fengshuiWhy : '房子的方位、財位與擺設', go: ['destiny', { tool: 'fengshui' }] }],
  };
}

// ── 考試與進修 ───────────────────────────────────────────────────────────

// 前面接稱呼（studyTopic 的 W）：以前寫死「你愛思考：…」，看媽媽的考試專題也寫「你」（2026-12-16）。
// 只講怎麼做，不把 STUDY_CLAIM 再說一次：以前「照計畫走就會成功」下面接「照計畫表執行就會成功」（2026-12-28，整本報告印在一起才看出來）
const STUDY_STYLE = {
  analytic: '愛思考：先畫架構圖再寫題庫，寫錯的回頭找原因。',
  creative: '有創意：把要背的畫成圖、編成故事，做成自己的小卡。',
  sensitive: '感受細膩：選一個固定的座位，手機放遠一點；壓力大時先休息。',
  social: '人緣好：參加讀書會，每週約一次互相出題。',
  independent: '獨立：一次排好一週要讀的範圍，給自己清楚的期限。',
  disciplined: '自律：把範圍切成每天一小段，每週留一天只複習。',
  learning: '好學：報一門系統化的課跟著上完，再自己補強。',
};

const STUDY_CLAIM = {
  analytic: '弄懂「為什麼」記得最牢', creative: '做中學比死背有效', sensitive: '安靜、固定的環境最重要', social: '找人一起讀比較有效',
  independent: '自己排進度最自在', disciplined: '照計畫走就會成功', learning: '有老師帶吸收最快',
};

function studyTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  // 孩子：年份和大人同一段（考試是現在的事），只把證照、升等、合約換成升學、檢定、比賽。
  // 考運旺、文書要多檢查那幾年照那幾年的年紀（spanOf，第三十九、四十輪）
  const Y = isKid(C.life) ? kidTopic(C.life).study : null;
  // 六十歲以上：文昌、哪幾年照算，講學新東西、上課（社區大學、長青學苑），不講證照、升等、申請學校、補習、大考（OLD_TOPIC.study）。
  // 學齡前也是整張換掉（還沒有考試）：同一組欄位，講學東西快不快、怎麼陪著學（T 是學齡前才有的那幾句）
  const T = C.life === 'tot' ? Y : null;
  const O = isOld(C) ? OLD_TOPIC.study : T;
  const SS = O ? { ...STUDY_STYLE, ...O.style } : STUDY_STYLE;
  const g = C.groups;
  const wcl = wenchangLookups(C.bazi);
  const wcAt = wcl.filter((x) => x.at.length);
  const wc = wcAt.length > 0;
  const points = [];
  // inVerdict：斷語講了命中有沒有文昌，這一點不再進三行結論（三行講怎麼學最快、年份）
  points.push({
    inVerdict: true,
    tone: wc ? 'good' : 'info',
    claim: O ? O.claim[wc ? 'wc' : 'none'] : wc ? '命帶文昌：讀書考試順' : '命無文昌：靠方法一樣考得好',
    // 兩種查法各自講落在哪一柱：只靠年干查到的人，不能說成「日干查到」
    because: wc ? `八字帶文昌（${T ? T.star.wc : '主聰明、考試、寫作的星'}；${wcAt.map((x) => `以${x.by.join('、')}查在${x.at.join('、')}`).join('，')}），${T ? T.wcWhy : '吸收和表達文字的能力強'}。` : `八字沒有文昌（${T ? T.star.none : '主考試、寫作的星'}；以日干、年干查都沒有）：${O ? O.noneWhy : '考試不會特別「順」，不代表讀不來。'}`,
    so: wc ? (Y ? Y.wcSo : O ? O.wcSo : '走證照和專業路線最有利，大考排在考運旺的年份。') : O ? O.noneSo : '隔天先複習昨天讀的，再往下讀新的；不懂的當天就問。',
  });
  let told = ''; // 這一點已經講了哪一種讀書方法，下面讀書個性不再挑同一種（「有老師帶，學得最快」「有老師帶吸收最快」）
  if (g.印 >= 1.5 || g.食傷 >= 1.5) {
    const yin = g.印 >= g.食傷;
    told = yin ? 'learning' : 'creative';
    points.push({
      tone: 'good',
      claim: T ? T.howClaim[yin ? 'yin' : 'food'] : yin ? '有老師帶，學得最快' : '邊做邊學最有效',
      because: yin ? `八字裡印星（代表學習、長輩的字）有 ${g.印}，${T ? T.howWhy.yin : '吸收快、適合系統化的學習'}。` : `八字裡食傷（代表表達、實作的字）有 ${g.食傷}，${T ? T.howWhy.food : '靠動手和說出來學得最快'}。`,
      so: yin ? (O ? O.yinSo : '報名有老師帶的課程或補習，比自己摸索省時間。') : T ? T.foodSo : '學一段就實際做一次、或教別人一次，當作複習。',
    });
  }
  if (C.ziwei) {
    const keyPals = ['命宮', '官祿', '父母'];
    const wen = keyPals.flatMap((n) => C.palace(n).minor.filter((s) => s.name === '文昌' || s.name === '文曲').map((s) => `${s.name}在${pal(n)}`));
    const ke = C.ziwei.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.mutagen === '化科'));
    const keHere = ke && keyPals.includes(ke.name);
    if (wen.length || keHere) {
      points.push({
        tone: 'good',
        claim: O ? O.zwClaim : '考試、寫作、文書有利',
        because: end([wen.length && `紫微的${wen.join('、')}（${T ? T.zwWhy : '文昌、文曲是讀書、文書的星'}）`, keHere && `出生年的化科（${T ? T.keWhy : '名聲、考試的記號'}）在${pal(ke.name)}`].filter(Boolean).join('；')),
        so: Y ? Y.zwSo(W) : O ? O.zwSo(W) : `證照、升等考試可以積極準備，寫作、報告也是${W}的強項。`,
      });
    }
  }
  const style = Object.keys(STUDY_STYLE).find((t) => t !== told && C.consensus.has(t));
  if (style) points.push({ tone: 'info', claim: (T && T.styleClaim[style]) || STUDY_CLAIM[style], because: `${C.agreeBy(style) || '兩家以上命理'}同斷${W}「${T ? tagLabel(style, C.life) : TAGS[style].label}」：${T ? T.styleWhy : '讀書方法順著個性走，最省力也最持久。'}`, so: `${W}${SS[style]}` });
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    let star = null; // 文昌年只往上加（liftBy）
    // 括號照那一年的年紀：大人 60 歲以後的正官年不寫「證照、升等」，孩子 18 歲以後不寫「升學」「適合學習」
    const L = lifeOfYear(C, y);
    if (ln) {
      if (ln.shishen === '正印' || ln.shishen === '偏印') { s += 1; w.push(`${ln.shishen}年（${isKid(L) ? kidTopic(L).study.yinYear : '適合進修'}）`); }
      if (ln.shishen === '正官') { s += 1; w.push(isKid(L) ? kidTopic(L).study.guanYear : L === 'old' ? OLD_TOPIC.study.guanYear : '正官年（考試、證照、升等）'); }
      // 年干、日干的文昌不同支時，十年裡可能各碰到一次；同一年最多碰到一種（不同支），不會重複加分
      const wy = wcl.find((x) => x.zhi === ln.ganzhi[1]);
      if (wy) star = { v: 1, name: '文昌年', say: `以${wy.by.join('、')}查` };
    }
    const own = s; // 到這裡都是八字，下面是紫微
    const z = C.zyear(y);
    if (z) {
      if (['命宮', '官祿', '父母'].includes(z.ke)) { s += 1; w.push(`流年化科進${pal(z.ke)}`); }
      if (z.ji === '父母') { s -= 0.5; w.push('流年化忌進父母宮（文書多檢查）'); }
    }
    return { year: y, gz: ln ? ln.ganzhi : null, score: round(liftBy(s, star, w)), sides: sidesFrom({ 八字: scoreTone(own), 紫微: scoreTone(s - own) }), why: w };
  });
  // 要守的門檻 −0.5：考試唯一扣分的記號是流年化忌進父母宮（−0.5），以前門檻 −1 永遠到不了，「文書要多檢查」那一點寫了卻從來不出現
  // （第四十輪：190 位虛構的人有 41 位碰到那種年份，逐年看標「平」）。那一年只有這個記號、沒有任何加分才算；有加分的照舊抵掉
  const yp = pickYears(yrs, { goodAt: 1, careAt: -0.5 });
  // 照那幾年的年紀講：考運旺的年份全在 60 歲以後，標題、怎麼做、叮嚀照長輩講（宜進修）；全在 18 歲以後照大人講（第三十九輪）；
  // 跨過一條線時標題照線前（最早那一年在線前），怎麼做分兩段（mixedOf）
  const OS = OLD_TOPIC.study;
  const gs = spanOf(C, yp.good);
  const cs = spanOf(C, yp.care);
  const ns = spanOf(C, []);
  points.push(...yearPoints(C, yp, {
    good: { label: gs === 'old' ? OS.good.label : hasTot(C, gs) ? T.label.good : '考運旺', mark: gs === 'old' ? OS.good.mark : undefined, so: isKid(gs) ? kidTopic(gs).study.good : gs === 'old' ? OS.good.so : gs === 'mixed' ? mixedOf(C).study : '報考證照、進修、申請學校排在這幾年。' },
    // 18 歲前講報名資料、答案卡；18 歲起和長輩照大人講（文件、合約長輩一樣用得上，OLD_TOPIC 不另寫）；跨過 18 歲分兩段
    care: { label: hasTot(C, cs) ? T.label.care : '文書要多檢查', so: isKid(cs) ? kidTopic(cs).study.care : cs === 'mixed' && isKid(C.life) ? mixedOf(C).studyCare : PAPERS_CARE },
    none: {
      claim: ns === 'old' ? OS.none.claim : T ? T.none.claim : '未來 10 年考運平穩',
      because: T ? T.none.because : '這十年沒有一年，考試的好條件（印星年、正官年、紫微化科）明顯多過要小心的；文昌年單獨碰到不算。',
      so: ns === 'old' ? OS.none.so : T ? T.none.so : '以自己的準備為主，想考的時候就排。',
    },
  }));
  return {
    id: 'study', badge: T ? T.badge[wc ? 'wc' : 'none'] : wc ? '命帶文昌' : '靠方法',
    // 斷語講總評（命中有沒有文昌）；怎麼學最快、哪幾年考運旺是三行結論的細節，斷語不再講（2026-12-15：以前斷語把三行接起來講）
    verdict: `${W}${O ? O.verdict[wc ? 'wc' : 'none'] : wc ? '命帶文昌，讀書考試順' : '命無文昌，靠方法和紀律一樣考得好'}。`,
    // 考運旺的年份已經寫在三行結論，叮嚀只講什麼時候報、怎麼準備
    // 長輩不講證照、「拼一下」：想學的課怎麼排（OLD_TOPIC.study.closing）
    // 學齡前還沒有考試：講要不要急著教（TOT_TOPIC.study.closing）
    closing: whenClosing(C, yp.good, gs === 'old' ? { ...OS.closing, later: () => OS.closing.later } : T ? { ...T.closing, later: () => T.closing.later } : {
      now: Y ? Y.now : '想考的證照今年就報：拼一下就有。',
      later: () => '現在開始準備：考運一到，拼一下就有。',
      none: '考試靠準備不靠運氣：照計畫讀，想考就報。',
    }),
    points,
    why: [],
    remedies: [{ title: O ? O.remedyTitle : '準備考試的步驟', steps: [
      O ? O.first : '找出自己最有效率的時段（早上或晚上），固定在那個時段讀。',
      O ? O.second : '大考前三個月開始做考古題、模擬考，抓弱點補強。',
      T ? T.third : '學到的東西教給別人或寫成筆記：說得出來才是真的會。',
    ] }],
    boosts: [],
    years: yp,
    notes: [],
    combos: [{ label: '工作與未來方向', why: Y ? kidTopic(C.life).careerWhy : O ? OLD_TOPIC.careerWhy : '技能證照、學歷與準備度', go: ['destiny', { tool: 'career' }] }],
  };
}

// ── 健康保養 ─────────────────────────────────────────────────────────────

function healthTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  // 孩子：年份和大人同一段（今年起），保養習慣換成孩子的（不講喝酒）；身體要多照顧那幾年的做法照那幾年的年紀（spanOf）
  const Y = isKid(C.life) ? kidTopic(C.life).health : null;
  // 學齡前：同一張命盤，做法是大人顧得到的（健兒門診、作息、爬高看著），保養那一行和綜合解讀共用 TOT_CARE
  const T = C.life === 'tot' ? Y : null;
  // 六十歲以上：保養哪一行、哪幾年照算，不講保險先安排、過勞、「忙的時候」（OLD_TOPIC.health、ELEMENT_CARE 的 old）
  const O = isOld(C) ? OLD_TOPIC.health : null;
  const habit = (wx) => (T ? TOT_CARE[wx].habit : (Y && ELEMENT_CARE[wx].kid) || (O && ELEMENT_CARE[wx].old) || ELEMENT_CARE[wx].habit);
  const body = (wx) => (T ? TOT_CARE[wx] : ELEMENT_CARE[wx]).body;
  const c = C.bazi.wuxing.withHidden;
  const { weak, strong, weakTies, strongTies, byWeight } = wuxingExtremes(C.bazi);
  // 同數時要講為什麼挑這一行：畫面上看得到含藏干的數字，只寫「最少（2）」會讓人以為和另一行一樣、挑錯了
  const tie = (x, others, separated, word) => (others.length
    ? `，和${others.join('、')}一樣多${separated ? `；天干和出生月份那格的地支力量比較大，算上位置後「${x}」最${word}` : ''}`
    : '');
  const points = [
    // inVerdict：斷語講了保養重點，這一點不再進三行結論（三行講太旺的一行、紫微看的身體、哪幾年要照顧）
    { inVerdict: true, tone: 'info', claim: `最該保養：${body(weak)}`, because: `${W}八字五行（木火土金水）「${weak}」最少（${c[weak]}${tie(weak, weakTies, byWeight.weak, '輕')}）。五行配臟腑，${weak}主${body(weak)}，最弱的一行最容易累，要多保養。`, so: end(habit(weak)) },
    { tone: 'info', claim: `「${strong}」太旺也是負擔`, because: `「${strong}」是${W}八字裡最多的五行（${c[strong]}${tie(strong, strongTies, byWeight.strong, '重')}），主${body(strong)}：太旺的一行也容易操過頭。`, so: end(habit(strong)) },
  ];
  if (C.ziwei) {
    const ji = C.palace('疾厄');
    const sf = sanFang(C.ziwei, ji);
    const jiStar = [...ji.major, ...ji.minor].some((s) => s.mutagen === '化忌');
    // sumSo：看醫生、健康檢查是叮嚀那句（一定留），三行結論的「怎麼做」換講休息，不先講一次
    if (jiStar) points.push({ tone: 'bad', claim: '身體是最該照顧的地方', because: '紫微疾厄宮（管身體的宮）有化忌（卡關、放不下的記號），身體的小毛病容易拖。', so: T ? T.jiSo : '小毛病早點看醫生，每年固定做健康檢查。', sumSo: T ? T.jiSum : '身體一有狀況就先休息，別硬撐。' });
    else if (sf.tone === 'bad') points.push({ tone: 'info', claim: T ? T.busyClaim : '壓力容易反映在身體上', because: '紫微疾厄宮（管身體的宮）連同三方四正（相關的三個宮）一起看，煞星多。', so: T ? T.busySo : O ? O.busySo : '忙的時候也要排休息，睡眠第一個顧。' });
    else if (sf.tone === 'good') points.push({ tone: 'good', claim: '身體的底子不錯', because: '紫微疾厄宮（管身體的宮）連同三方四正（相關的三個宮）一起看，吉星多。', so: '維持現在的好習慣。' });
  }
  const sun = mainSunSign(C.natal);
  if (sun !== null) points.push({ tone: 'info', claim: `太陽${SIGNS[sun].name}：多留意${SIGN_DETAIL[sun].body.replace(/（.*?）/, '').split('、').slice(0, 2).join('、')}`, because: `占星以星座配身體部位，${W}的太陽星座（出生時太陽在哪一座）是${SIGNS[sun].name}：${SIGN_DETAIL[sun].body}。`, so: '當作日常多留意的方向。' });
  // 身體的年份和人生時間軸同一套（warning-focus.js 的 warningsFor）：時間軸列「身體健康」的年份這裡一定講到。
  // 以前這裡自己挑（只看伏吟、天剋地沖、沖日支、太歲），不看災煞、白虎、羊刃，時間軸列了、這裡卻說「沒有要小心的年份」。
  // 輕重：伏吟、天剋地沖是整柱衝撞（−1），其他每一筆 −0.5；紫微化忌進疾厄宮 −1.5（時間軸沒有紫微，只有這裡多看）
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      // sameAs：同一件事已經由另一筆算過（天剋地沖已含沖日支），不重複扣、不重複列
      for (const x of warningsFor(yearWarnings(C.bazi, ln, { toneSum: toneSumOf(ln) }), 'health').filter((w) => !w.sameAs)) {
        s -= x.category === 'ganzhi' ? 1 : 0.5;
        if (!w.includes(x.title)) w.push(x.title);
      }
    }
    const own = s; // 到這裡都是八字，下面是紫微
    const z = C.zyear(y);
    if (z && z.ji === '疾厄') { s -= 1.5; w.push('流年化忌進疾厄宮'); }
    return { year: y, gz: ln ? ln.ganzhi : null, score: round(s), sides: sidesFrom({ 八字: scoreTone(own), 紫微: scoreTone(s - own) }), why: w };
  });
  // 最要照顧的兩年列進結論；其他有提醒的年份另列一點（年份照列，讓兩邊對得起來）
  const yp = pickYears(yrs, { goodAt: 99, careAt: -0.5 });
  const others = yrs.filter((y) => y.score < 0 && !yp.care.includes(y));
  if (yp.care.length) {
    // sumSo：健康檢查交給叮嚀講（「今年健康檢查先排好」），三行結論的「怎麼做」不再先講一次；完整解讀照樣寫全
    // 照那幾年的年紀講：全在 60 歲以後照長輩講（不講保險、過勞），全在 18 歲前照孩子講（睡飽、學校健康檢查），
    // 跨過一條線分兩段（mixedOf）。以前孩子整張照孩子講，17 歲的孩子 25 歲那一年也寫「玩耍、運動別累過頭」（第三十九輪）
    const cs = spanOf(C, yp.care);
    const HL = isKid(cs) ? kidTopic(cs).health : cs === 'old' ? OLD_TOPIC.health : cs === 'mixed' ? mixedOf(C).health : { so: '這幾年健康檢查、保險先安排好，作息正常、不過勞。', sumSo: '保險先安排好，作息正常、不過勞。' };
    points.push({ ...inYears(C, yp.care), top: true, tone: 'bad', claim: yearsClaim(C, '身體要多照顧', yp.care), because: end(yearsWhy(C, yp.care)), so: soFor(yp.care, HL.so), sumSo: soFor(yp.care, HL.sumSo) });
    if (others.length) points.push({ ...inYears(C, others), tone: 'info', claim: yearsClaim(C, '也要留意', others), because: end(yearsWhy(C, others)), so: soFor(others, T ? T.others : '這幾年運動、爬高多留意，身體不舒服早點看醫生。') });
  } else points.push({ ...yearsSpan(C, C.years), tone: 'good', claim: '未來 10 年身體平穩', because: '這十年的流年沒有伏吟、天剋地沖、沖日支、犯太歲，也沒有逢災煞、白虎、羊刃這類主傷病的神煞。', so: T ? T.noneSo : '維持好習慣，每年固定健康檢查。' });
  const ys = C.ys;
  return {
    id: 'health', badge: `保養「${weak}」`,
    // 斷語講總評（保養重點和怎麼顧）；哪幾年要多照顧是三行結論的細節，斷語不再列（2026-12-15：斷語和第三行列同一串年份）。
    // 保養重點那一點不進三行結論，它的「怎麼做」就寫在斷語裡
    verdict: `${W}的保養重點是「${weak}」（${body(weak)}）：${habit(weak)}。`,
    // 口吻範本：「八字只有四柱，每個人都會欠一個」——缺一樣講成正常，再講怎麼顧；看醫生那句一定留（健康不取代醫療）
    // running：隔年 1 月（立春前）最早要照顧的是還沒過完的去年流年（12 月看寫「今年健康檢查先排好」的那一年），
    // 月曆已經換年，不寫「今年」（第五十二輪）
    closing: `五行總會偏一邊，顧好「${weak}」就好：${T ? T.closing : whenClosing(C, yp.care, {
      now: '今年健康檢查先排好',
      running: '健康檢查現在就排好',
      later: (y) => `${y}前把健康檢查排好`,
      none: '作息正常、每年健檢',
    })}，不舒服就早點看醫生。`,
    points,
    why: [],
    remedies: [{ title: '日常保養', steps: [ys && boostFor(ys.primary, C.life) ? `對${W}有幫助的五行是「${ys.primary}」：${boostFor(ys.primary, C.life).habit}。` : '規律作息、適度運動。', T ? T.doctor : '身體不舒服一律先看醫生：命理的提醒只是叫你多注意，不能取代醫療。'] }],
    boosts: [],
    years: yp,
    notes: ['命理上的健康提醒只是「多注意」，不能取代醫療；身體不舒服請看醫生。'],
    combos: [{ label: '人生時間軸', why: '每一年要注意的事和月份', go: ['destiny', { tool: 'liunian' }] }],
  };
}

// top：老師解盤的三行結論（master-pick.js 的 pickTop）一定要列的點。斷語不講「哪幾年」，機械挑法只挑得到前面幾點，
// 所以每個專題的年份都標；財運另外標守財和最適合的賺錢方式（12/8 介面盤點 #231）。
// inVerdict：斷語已經講的那一點（是哪一型、總評），三行結論不再列（2026-12-15：斷語講總評、三行結論講細節）
const BUILDERS = { money: moneyTopic, love: loveTopic, helpers: helpersTopic, home: homeTopic, study: studyTopic, health: healthTopic };

/**
 * @param id TOPIC_LIST 的 id；C：topicContext 的結果；name：顯示的稱呼（自己用「你」）
 * @returns 給畫面用的 { id, badge, verdict, why, remedies, boosts, years, notes, combos, ... } 或 null（缺八字）
 */
export function buildTopic(id, C, { name = '你' } = {}) {
  const fn = BUILDERS[id];
  // 財運、感情、置產看孩子時是長大以後的事：年份從 18 歲起（grownCtx）；貴人、考試、健康是現在的事，年份照舊。
  // 健康的年份是提醒：今年的流年快過完也從今年起（nowCtx）
  const ctx = GROWN.has(id) ? grownCtx(C) : id === 'health' ? nowCtx(C) : C;
  const card = fn ? fn({ ...ctx, name }) : null;
  return card && { ...card, points: withSpan(card.points, natalSpan()) };
}
const GROWN = new Set(['money', 'love', 'home']);

export { TOPIC_LIST };
