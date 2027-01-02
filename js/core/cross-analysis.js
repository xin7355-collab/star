// 交叉分析（七大系統工作包 7）：選一天、一個月或一年，八字、紫微、占星、生命靈數、瑪雅曆各自怎麼看，依主題並列。
// 為什麼另外做：綜合解讀只看本命和「今年」、人生專題只看逐年；
// 這裡是「指定一段期間，各系統分開列，看法相反時兩邊都列」。規格與規則出處：docs/DECISIONS.md（2026-12-07）。
//
// ・「整體狀態」那一列就是 App 的答案（2026-12-22）：一天看八字和占星、一個月和一年看八字和紫微，方向用 verdict.js、verdict-span.js 算，
//   和運勢、人生時間軸、綜合解讀同一份。以前這裡自己另外判一次，同一天會和運勢寫的不一樣。其他主題照舊各系統並列。
// ・各系統一個轉接函式，只把現有的計算結果翻成同一種格式（觀點），不改原本的算法；好壞照 App 原本的規則：
//   八字的干支喜忌、十神主題照綜合解讀（reading.js、synthesis-texts.js），地支沖合、太歲、神煞照預警（有計分的才算方向，
//   只提醒的列在依據裡）；紫微照流月流日卡（化祿、化忌進命宮）和綜合解讀的宮位主題；占星照「我的行運」；
//   生命靈數照綜合解讀的流年數、流日數的表；瑪雅照綜合解讀的流年印記、運勢的五大神諭關係。
// ・分類寫死、可測（compareSystems）。不加總、不換算機率。大家都一樣的（水星逆行、日月食、農民曆）放大環境，不算票。
// ・全部是同步純函式：紫微要用的 iztro 由畫面先載入、排好盤傳進來（views/tool-cross.js），這裡不碰。

import { liunian, ganzhiTone, yongShen, YS_METHOD, shiShen, liChunYear, yearGanZhi, wenchangLookups, ZHI } from './bazi.js';
import { hongLuan } from './shensha-rules.js';
import { yearWarnings, monthWarnings, dayWarnings, toneSumOf, warnRule } from './warnings.js';
import { personalDay, liChunDate, jieMonthOf, retrogradePeriods, eclipsesBetween } from './timing.js';
import { flowReading, palaceLabel } from './ziwei-flow.js';
import { lifeAt, isKid } from './age.js';
import { natalTransits, FAST_BODIES, SLOW_BODIES } from './natal-transits.js';
import { returnYear, buildSolarReturn, srSignals } from './solar-return.js';
import { kinOf, mayaKin, yearKin, dayRelation } from './maya-kin.js';
import { DAY_RELATION_TEXT, SEAL_TEXT } from './maya-texts.js';
import { gzTone, personalYearNumber, personalYearText, YEAR_KIN_REL } from './reading.js';
import { PALACE_THEME, SHISHEN_YEAR as SHISHEN_THEME, PERSONAL_YEAR_SIGNAL } from './synthesis-texts.js';
import { THEME_TOPIC, warningTopics } from './warning-focus.js';
import { yearOf, spouseNoteOf, warnTextOf, MONTH_NOTE } from './lifeline-texts.js';
import { personalDayNumber, DAY_NUMBER_WEALTH } from './windfall.js';
import { dayNumberText } from './timing-life.js';
import { almanac, lunarToSolar } from './calendar.js';
import { addDays, isoDate, daysInMonth } from './date.js';
import { baziDay, skyDay } from './verdict.js';
import { baziYear, baziMonth, ziweiSpan } from './verdict-span.js';
import { combine, toneSide, toneOf, whyOf, SURE_TEXT } from './levels.js';
import { itemText, countText } from './verdict-texts.js';
import { makeContract } from './contract.js';
import { SCHOOLS, citeText } from './sources.js';
import { periodDates, periodRule } from './date-rules.js';
import { systemRole } from './system-roles.js';
import { TOPICS, CLASS_LABEL, PARTIAL_NOTE, NONE_DO, FEW_NOTE, LIMITS, SYSTEM_LIMITS, TOPIC_LABEL_LIFE, crossWords, topicLabel, shishenFlip } from './cross-texts.js';

export { TOPICS, PERIOD_TYPES, PERIOD_NOTE, CLASS_LABEL, RULES_TEXT } from './cross-texts.js';
export { srPlaceFor } from './solar-return.js';

const ALL = TOPICS.map((t) => t.id);
const UNIT = { day: '日', month: '月', year: '年' };

// 能給出方向的主題（沒有出生時間等資料缺口另外算）；只能提醒、不分好壞的主題不算，例如八字月、日的健康只有神煞提醒
const BAZI_COVER = {
  year: ['overall', 'career', 'money', 'study', 'love', 'family', 'health', 'change'],
  month: ['overall', 'career', 'money', 'study', 'love', 'family'],
  day: ['overall', 'career', 'money', 'study', 'love'],
};
// 本命點 → 主題（照「我的行運」本命點管的事：MC 事業、土星工作、金星感情和金錢、月亮家庭、水星溝通與學習）。
// 水星另外算交通：App 的水星逆行一直寫「溝通、合約、交通」；火星、木星管的事對不到 8 個主題
const POINT_TOPICS = { Sun: ['overall'], ASC: ['overall'], MC: ['career'], Saturn: ['career'], Venus: ['love', 'money'], Moon: ['family'], Mercury: ['study', 'travel'] };
const OUTER = ['Uranus', 'Neptune', 'Pluto'];
const LIFE_POINTS = ['Sun', 'Moon', 'ASC', 'MC'];
// 瑪雅五大神諭的位置照綜合解讀的流年印記：主印記、支持、引導、隱藏推動算順，挑戰算要小心，其他不分好壞
const MAYA_DIR = { return: 'good', analog: 'good', guide: 'good', occult: 'good', antipode: 'bad' };
// 農民曆的宜忌 → 主題
const ALMANAC_TOPICS = { 出行: 'travel', 嫁娶: 'love', 納采: 'love', 訂盟: 'love', 入宅: 'family', 移徙: 'family', 開市: 'career', 赴任: 'career', 交易: 'money', 立券: 'money', 納財: 'money', 入學: 'study', 習藝: 'study', 求醫: 'health', 治病: 'health' };
// 看孩子時不把嫁娶、開市、交易這類放進心情與人緣、學校生活、零用錢（只是大環境的參考，不算票；擇日看孩子也不給這幾種，timing-life.js）
const ALMANAC_YOUNG = new Set(['travel', 'family', 'study', 'health']);

const md = (d) => `${d.m}/${d.d}`;
const ymd = (d) => `${d.y}/${d.m}/${d.d}`;
const range = (a, b) => (a.y === b.y ? `${md(a)}～${md(b)}` : `${ymd(a)}～${ymd(b)}`);
const sameDay = (a, b) => isoDate(a) === isoDate(b);
const dirOf = (n) => (n > 0 ? 'good' : n < 0 ? 'bad' : 'info');
// 流日數的方向：1 開始、3 表達、5 變化、8 財務與機會是順；4 辛苦、7 沉澱要小心；其他不好也不壞
const NUMBER_DIR = { 1: 'good', 3: 'good', 5: 'good', 8: 'good', 4: 'bad', 7: 'bad' };
const toneDir = (t) => (t === 'good' || t === 'bad' || t === 'mixed' ? t : 'info');
// 兩句接在一起時才不會黏成一句
const sentence = (s) => (/[。！？]$/.test(s) ? s : `${s}。`);

/** 不能算的系統：照樣列出來，畫面才講得出「為什麼這個系統沒有出現」 */
function off(base, reason, gaps = []) {
  return { ...base, available: false, reason, gaps, covers: [], views: [] };
}

/**
 * 同一個系統、同一個主題的訊號合成一筆觀點（規格書的格式）。好壞都有就是 mixed，不在系統內部抵消。
 * 整體狀態例外：主要看的系統給了 side（verdict.js、verdict-span.js 加減出來的方向）就照它，不另外判一次；
 * summary 是那個方向怎麼加減出來的。
 * @param signals {topic, dir:'good'|'bad'|'mixed'|'info', text, rule, ruleId, school?, cite?, source, advice?}
 *   ruleId：規則代號（同一條規則固定一個）；school：流派代號（沒寫用系統的，名稱在 sources.js 的 SCHOOLS）；
 *   cite：出處代號（sources.js 的 CITES，沒有就是 null）。三欄是 V2 第 2 輪 L1 從 source 拆出來的，source 照舊留著給畫面。
 */
function toViews(sys, signals, { side, summary }) {
  const out = [];
  for (const topic of ALL) {
    const s = signals.filter((x) => x.topic === topic);
    if (!s.length) continue;
    const good = s.some((x) => x.dir === 'good' || x.dir === 'mixed');
    const bad = s.some((x) => x.dir === 'bad' || x.dir === 'mixed');
    // 會影響好壞的放前面：結論先講有方向的那幾條，只提醒的放後面
    const sorted = [...s.filter((x) => x.dir !== 'info'), ...s.filter((x) => x.dir === 'info')];
    // 好壞都有時，摘要只寫第一條會把另一面藏起來：順的、要小心的各寫一條（有一條自己就好壞參半時寫那一條）
    const both = s.find((x) => x.dir === 'mixed');
    const pick = both ? [both] : good && bad ? [sorted.find((x) => x.dir === 'good'), sorted.find((x) => x.dir === 'bad')] : [sorted[0]];
    const shared = topic === 'overall' && side;
    out.push({
      system: sys.id, name: sys.name, method: sys.method, school: sys.school, personal: sys.personal, period: sys.period, data: sys.data,
      topic, direction: shared ? toneDir(toneOf(side)) : good && bad ? 'mixed' : good ? 'good' : bad ? 'bad' : 'info',
      finding: shared && summary ? summary : pick.map((x) => sentence(x.text)).join(''),
      advice: [...new Set(sorted.map((x) => x.advice).filter(Boolean))],
      evidence: sorted.map((x) => ({ rule: x.rule, ruleId: x.ruleId, school: x.school || sys.school, cite: x.cite || null, source: x.source, detail: x.text, dir: x.dir })),
      limits: [...SYSTEM_LIMITS[sys.id], ...LIMITS],
    });
  }
  return out;
}

function finish(base, signals, cover, { gaps = [], side = null, summary = '' } = {}) {
  // 能給方向的主題＝規則涵蓋的主題，加上這次真的有方向的主題（不會有「有方向卻不算能看」的情況）
  const covers = [...new Set([...cover, ...signals.filter((x) => x.dir !== 'info').map((x) => x.topic)])];
  return { ...base, available: true, reason: '', gaps, covers, side, views: toViews(base, signals, { side, summary }) };
}

// ── 八字 ────────────────────────────────────────────────────────────────

function baziSystem({ type, date, bazi, gender, data, life = 'work' }) {
  const base = { id: 'bazi', name: '八字', method: '子平', school: 'ziping', personal: true, data };
  if (!bazi || !bazi.ok) return off(base, '八字排不出來（生日資料不完整）');
  const unit = UNIT[type];
  const signals = [];
  let gz;
  let ws;
  let side;
  let L = null;
  if (type === 'year') {
    L = liChunYear(date);
    const [ln] = liunian(bazi, [L]);
    gz = ln.ganzhi;
    ws = yearWarnings(bazi, ln, { toneSum: toneSumOf(ln) });
    side = baziYear(bazi, ln, ws);
    const [a, b] = [liChunDate(L), addDays(liChunDate(L + 1), -1)];
    base.period = { type, start: a, end: b, edge: '立春換年', label: `${gz}年（${range(a, b)}，立春換年）` };
    const yun = bazi.yun ? bazi.yun.list.find((d) => d.startYear === L) : null;
    if (yun) signals.push({ topic: 'change', dir: 'info', rule: '交大運', ruleId: 'bazi.dayun-change', source: '八字大運', text: `交大運：這一年起換成 ${yun.ganzhi}（${yun.shishen}）大運，接下來十年的重心是「${yearOf(yun.shishen, life).core}」，生活重心會轉換。` });
  } else if (type === 'month') {
    const m = jieMonthOf(date);
    gz = m.ganzhi;
    const y = liChunYear(addDays(m.start, 1));
    const dayun = bazi.yun ? bazi.yun.list.find((d) => y >= d.startYear && y <= d.endYear) || null : null;
    ws = monthWarnings(bazi, { ganzhi: gz, start: m.start }, { yearGz: yearGanZhi(y), dayun });
    side = baziMonth(bazi, gz, ws);
    base.period = { type, start: m.start, end: m.end, edge: '節氣換月', label: `${gz}月（${md(m.start)} ${m.name}～${md(m.end)}，${m.next}前）` };
  } else {
    const p = personalDay(date, bazi);
    gz = p.ganzhi;
    ws = dayWarnings(date, bazi, p);
    side = baziDay(date, bazi, p, ws);
    base.period = { type, start: date, end: date, edge: '當天', label: `${gz}日` };
  }
  // 1. 整體：方向是上面的 side（天干、地支的喜忌加上有計分的沖合太歲），這裡列出加減了什麼。干支對你的喜忌一喜一忌就是好壞參半（gzTone）
  const ys = yongShen(bazi);
  const tone = ganzhiTone(bazi, gz, ys);
  const t = gzTone(tone);
  if (tone) signals.push({ topic: 'overall', dir: toneDir(t), rule: '干支喜忌', ruleId: 'bazi.ganzhi-tone', school: ys.method, source: `${YS_METHOD[ys.method]}喜用神`, text: `${gz}${unit}的${tone.text}` });
  // 2. 十神點名的主題：喜忌明確時照喜忌，一喜一忌或不明顯時看十神本身的性質（綜合解讀同一條規則）
  const ss = shiShen(bazi.dayMaster.gan, gz[0]);
  const st = SHISHEN_THEME[ss];
  const pol = t === 'good' || t === 'bad' ? t : st.nature;
  const dir = pol === 'focus' ? 'info' : pol;
  // 十神白話照年紀（人生時間軸同一套，lifeline-texts.js）：孩子的事業、學業講讀書，長輩講生活，大人講工作
  const plain = yearOf(ss, life);
  const job = { tot: plain.study, young: plain.study, old: plain.life }[life] || plain.work;
  const say = { career: job, money: plain.money, study: job };
  // 好壞是干支喜忌決定的（不是十神本身）要講出來，不然「正官月」被算成要小心會看不懂
  const why = pol === st.nature ? '' : `，干支對你是${t === 'good' ? '助力' : '壓力'}`;
  for (const topic of THEME_TOPIC[st.theme] || []) {
    // 流月流日用十神的重心（core）一句話；孩子、長輩的重心不講錢（偏財是「人緣、新鮮事」），
    // 放在零用錢、財運那一列看不出為什麼，所以那一列也用講錢的那一句（大人的重心本來就有「投資」「收入」）
    const long = type === 'year' || (topic === 'money' && life !== 'work');
    let text = `${gz}是你的「${ss}」${unit}：${long ? say[topic] : `${plain.core}。`}`;
    // 方向被干支翻過來時（第十八輪）：長句換成跟著方向講的（「干支對你是壓力：長輩或主管提拔……」前後相反）；
    // 短句把重心放前面、方向放後面（「干支對你是助力：壓力、挑戰與突破」讀起來像自相矛盾）。方向不變
    if (why) text = long ? `${gz}是你的「${ss}」${unit}${why}：${shishenFlip(pol, ss, life) || say[topic]}` : `${gz}是你的「${ss}」${unit}：${plain.core}這方面${why}。`;
    signals.push({ topic, dir, rule: `${ss}${unit}`, ruleId: 'bazi.shishen-theme', source: '十神主題（綜合解讀）', text });
  }
  // 配偶星：孩子不列（人生時間軸也不講，spouseNoteOf 是 null），長輩講「和伴侶之間的事」，不講交往、結婚
  const sn = spouseNoteOf(gender, ss, life);
  if (sn) signals.push({ topic: 'love', dir, rule: '配偶星（傳統說法）', ruleId: 'bazi.spouse-star', source: '十神主題（綜合解讀）', text: type === 'year' ? sn : `${ss}是${gender === '女' ? '女命的夫星' : '男命的妻星'}（傳統說法）：${life === 'old' ? '這段時間和伴侶之間的事比較多' : '這段時間感情的事比較多'}。` });
  // 文昌（人生專題的考試年份）：神煞不套用到流日，跟預警一樣。日干、年干兩種查法都看，寫明是哪一種查到的。
  // 神煞只往上加、不能單獨讓一段時間變好（2026-12-22，topics.js 的 liftBy）：這裡只列依據、不算方向
  const wy = type === 'day' ? null : wenchangLookups(bazi).find((x) => x.zhi === gz[1]);
  // 學齡前沒有考試，講學說話（2026 年 6 月的小芽，虛構、四個月大：以前寫「主讀書、考試」）
  if (wy) signals.push({ topic: 'study', dir: 'info', rule: '文昌', ruleId: 'bazi.wenchang', school: 'wenchang-folk', cite: 'wenchang:坊間', source: `神煞（以${wy.by.join('、')}查）`, text: `${gz[1]}是你的文昌（以${wy.by.join('、')}查）：${life === 'tot' ? '主聰明、學說話' : '主讀書、考試'}，別的條件好的時候更順。` });
  // 紅鸞、天喜（人生專題的感情年份）：只看流年、虛歲 50 以前（〈安紅鸞天喜訣〉「五十年後不相宜」）。
  // 和文昌一樣只列依據、不算方向
  if (type === 'year' && L - bazi.pillarYear + 1 <= 50) {
    const hx = hongLuan(bazi.pillars[0].zhi);
    // 孩子講喜事、不講姻緣（方向照算）
    const hl = isKid(life) ? '（喜事的星）：家裡、身邊容易有喜事。' : '（姻緣、喜事的星）：感情、喜事的機會比較多。';
    if (gz[1] === hx.紅鸞) signals.push({ topic: 'love', dir: 'info', rule: '紅鸞', ruleId: 'bazi.hongluan', school: 'hongluan', cite: 'shensha:紅鸞', source: '神煞（以出生年的地支查）', text: `${gz}年走到你的紅鸞${hl}` });
    else if (gz[1] === hx.天喜) signals.push({ topic: 'love', dir: 'info', rule: '天喜', ruleId: 'bazi.tianxi', school: 'hongluan', cite: 'shensha:天喜', source: '神煞（以出生年的地支查）', text: `${gz}年走到你的天喜（喜事的星）：容易有值得慶祝的事。` });
  }
  // 3. 地支沖合、太歲、神煞：有計分的才算方向；同一件事已經算過的（sameAs）不重複。
  // 解讀、建議照年紀換（人生時間軸的「其他傳統說法」同一套，warnTextOf），名稱、條件、分數不變
  for (const w0 of ws) {
    if (w0.sameAs) continue;
    const w = warnTextOf(w0, life);
    const wr = warnRule(w0);
    const dir = dirOf(w.score);
    const one = { dir, rule: w.title, ruleId: wr.id, school: wr.school, cite: wr.cite, source: w.school };
    const topics = warningTopics(w, type);
    for (const topic of topics) signals.push({ ...one, topic, advice: w.advice, text: `${w.condition}。${w.explanation}` });
    // 整體的方向把每一筆有計分的都算進去：不屬於整體的也列一行，加減了哪幾條才對得起來
    if (dir !== 'info' && !topics.includes('overall')) signals.push({ ...one, topic: 'overall', text: `${w.condition}。` });
  }
  return finish(base, signals, BAZI_COVER[type], { side, summary: `${gz}${unit}：${countText(side)}` });
}

// ── 紫微 ────────────────────────────────────────────────────────────────

/** 某個節氣月、某個干支年的那個農曆月、農曆年：寅月就是正月，立春換年的那一年就是那個農曆年 */
const lunarFirst = (year, month) => lunarToSolar({ year, month, day: 1 }).value;
/**
 * 紫微要排哪一天的流月流日（畫面排盤時傳給 buildZiwei）：一天就是當天；一個月、一年要和八字同一個干支才比得起來
 * （八字從節氣換月、紫微從初一換月，交界那幾天各照自己的換期會變成拿八字的這個月去比紫微的上個月），
 * 所以給同一個月建的那個農曆月初一、同一個干支年的正月初一。
 */
export function ziweiDay(type, date) {
  if (type === 'year') return lunarFirst(liChunYear(date), 1);
  if (type !== 'month') return date;
  const { start, ganzhi } = jieMonthOf(date);
  // 寅月從立春那天開始，用隔天判斷才不會算成上一年
  return lunarFirst(liChunYear(addDays(start, 1)), ((ZHI.indexOf(ganzhi[1]) + 10) % 12) + 1);
}

/**
 * 宮 → 主題（綜合解讀的宮位主題；遷移宮另外算交通：流月流日卡寫「出門、在外面的表現」）。命宮另外看忌入命、祿入命。
 * 孩子的夫妻宮不算進任何主題：紫微工具對孩子講「這一宮講長大以後的感情，現在先不用看」，這裡不拿它算心情與人緣的順或要小心
 */
const palaceTopics = (name, life = 'work') => (name === '命宮' || (isKid(life) && name === '夫妻') ? [] : [...(THEME_TOPIC[PALACE_THEME[name]] || []), ...(name === '遷移' ? ['travel'] : [])]);

function ziweiSystem({ type, date, ziwei, ziweiError, hasTime, gender, data, life = 'work' }) {
  const base = { id: 'ziwei', name: '紫微', method: '斗數（流年、斗君流月、流日）', school: 'ziwei-default', personal: true, data };
  if (!ziwei) {
    if (!hasTime) return off(base, '沒有出生時間：紫微要知道出生的時辰', [{ topics: ALL, fix: '出生時間', what: '紫微' }]);
    if (gender !== '男' && gender !== '女') return off(base, '沒有填性別：紫微要分男女排盤', [{ topics: ALL, fix: '性別', what: '紫微' }]);
    return off(base, ziweiError || '紫微排不出來：請到「我的」確認生日和出生時間');
  }
  const z = ziwei.chart;
  // 派別照排盤的設定（通行版、中州派）：依據的流派跟著寫
  if (z.school === 'zhongzhou') base.school = 'ziwei-zhongzhou';
  const on = ziweiDay(type, date);
  const day = z.flows.days.find((x) => sameDay(x.date, on));
  // 畫面要用這一天排流月流日；拿到別天的盤（例如快取沒更新）寧可明講，也不要默默算成別的月份
  if (!day) throw new RangeError(`紫微的流月流日沒有排到 ${isoDate(on)}（buildZiwei 的 flows 要包含 ziweiDay 給的那一天）`);
  const month = z.flows.months.find((x) => x.key === day.monthKey);
  let flow;
  let unit;
  if (type === 'day') {
    [flow, unit] = [day, '這一天'];
    base.period = { type, start: date, end: date, edge: '當天', label: `農曆${day.lunarText}・${day.stemBranch}日` };
  } else if (type === 'month') {
    [flow, unit] = [month, '這個流月'];
    base.period = { type, start: month.from, end: month.to, edge: '農曆初一換月', label: `${month.label}・${month.stemBranch}月（${range(month.from, month.to)}）` };
  } else {
    [flow, unit] = [month.yearly, '這一年'];
    const r = ziwei.yearRange;
    base.period = { type, start: r.from, end: r.to, edge: '農曆正月初一換年', label: `${flow.stemBranch}年（${range(r.from, r.to)}）` };
  }
  // 1. 整體：化忌進命宮（這段時間的命宮或本命命宮）要小心、化祿進去比較順，兩個都進就是好壞都有
  const side = ziweiSpan(z, flow, { unit, life });
  const r = side.reading;
  const signals = [{ topic: 'overall', dir: toneDir(toneOf(side)), rule: '化祿、化忌進命宮', ruleId: 'ziwei.lu-ji-ming', source: '紫微流月流日', text: r.reason }];
  // 2. 這段時間的命宮走到哪一宮：那一宮管的事比較有感（不分好壞）
  for (const topic of palaceTopics(r.palace, life)) signals.push({ topic, dir: 'info', rule: '命宮走到哪一宮', ruleId: 'ziwei.flow-palace', source: '紫微流月流日', text: `${unit}的命宮走到本命${palaceLabel(r.palace)}：${r.focus}` });
  // 3. 四化落在哪一宮：祿權科算順、忌算要小心（綜合解讀）；化科進命宮、官祿、父母，化忌進父母照人生專題的考試看法
  for (const m of r.mutagens) {
    const d = m.mutagen === '化忌' ? 'bad' : 'good';
    for (const topic of palaceTopics(m.palace, life)) signals.push({ topic, dir: d, rule: `${m.mutagen}在${palaceLabel(m.palace)}`, ruleId: 'ziwei.mutagen-palace', source: '四化落宮（綜合解讀）', text: m.text });
    if (m.mutagen === '化科' && ['命宮', '官祿', '父母'].includes(m.palace)) signals.push({ topic: 'study', dir: 'good', rule: `化科進${palaceLabel(m.palace)}`, ruleId: 'ziwei.study-ke', source: '人生專題（考試）', text: `化科（${m.star}）進到${palaceLabel(m.palace)}：${life === 'tot' ? '念故事、認東西比較專心' : '讀書、考試、證照比較順'}。` });
    if (m.mutagen === '化忌' && m.palace === '父母') signals.push({ topic: 'study', dir: 'bad', rule: '化忌進父母宮', ruleId: 'ziwei.study-ji', source: '人生專題（考試）', text: `化忌（${m.star}）進到父母宮：${life === 'tot' ? '表格、證件多檢查一次；教新東西慢慢來' : '文書、報名資料多檢查'}。` });
  }
  // 閏月上半月兩派不同：照《全書》整個閏月算下個月的結果也列出來（只當依據，不另外算方向）。一個月看的是月建那個月，不會落在閏月裡
  const alt = type === 'day' && day.leapHead ? month.leapAlt : null;
  if (alt) {
    const ra = flowReading(z, alt, { unit: '這段時間' });
    signals.push({ topic: 'overall', dir: 'info', rule: '閏月兩派', ruleId: 'ziwei.leap-alt', school: 'ziwei-leap-quanshu', cite: 'ziwei:閏月', source: '《紫微斗數全書》', text: `${range(alt.from, alt.to)} 是閏月上半月，兩派算法不同：照《全書》整個閏月算下個月，命宮在本命${palaceLabel(ra.palace)}，${ra.reason}` });
  }
  return finish(base, signals, ALL, { side });
}

// ── 占星行運 ──────────────────────────────────────────────────────────────

const isChange = (h) => (OUTER.includes(h.transit) && LIFE_POINTS.includes(h.point))
  || (h.angle === 0 && h.transit === h.point && (h.transit === 'Saturn' || h.transit === 'Jupiter'));

const DAY_RULE = { rule: '一天的行運', ruleId: 'transit.day', source: '這一天碰到的角度' };

function transitSystem({ type, date, natal, tz, data, srPlace, timeGuess, life = 'work' }) {
  const base = { id: 'transit', name: '占星', method: '行運行星對本命盤的角度', school: 'western', personal: true, data };
  if (!natal) return off(base, '本命盤算不出來（生日資料不完整）');
  // 一年用太陽回歸年（太陽回到出生度數那天換年），加上回歸盤的重點；一天、一個月照國曆。
  // 回歸年的起訖用回歸盤地點的時區（住國外的人，生日那天照當地的日期算），沒選地點用出生地的時區
  let g = gregorian(type, date);
  let sr = null;
  let ptz = tz;
  if (type === 'year') {
    ptz = (srPlace && srPlace.tz) || tz;
    const ry = returnYear(natal, date, ptz);
    sr = buildSolarReturn(natal, { year: ry.year, tz: ptz, place: srPlace, timeGuess });
    const fuzzy = natal.mode === 'timed' ? '' : '；沒有出生時間，換年那天可能差一天';
    g = { from: ry.from, to: ry.to, label: `太陽回歸年（${range(ry.from, ry.to)}，生日前後換年${fuzzy}）` };
    base.method = '行運行星對本命盤的角度、太陽回歸盤';
  }
  // 一個月、一年只看木星到冥王星：太陽、水星、金星、火星一個相位只有幾天，不代表整段期間（要看那幾天，選「一天」）
  const plan = { from: g.from, to: g.to, bodies: type === 'day' ? [...FAST_BODIES, ...SLOW_BODIES] : SLOW_BODIES };
  const res = natalTransits(natal, plan, { tz: ptz, life });
  base.period = { type, start: g.from, end: g.to, edge: sr ? '太陽回歸' : '國曆', label: g.label };
  // 一天的整體狀態用運勢同一份方向（skyDay）：慢的星一個角度停好幾週，每天都一樣，在整體那一列只提醒
  const side = type === 'day' ? skyDay(date, natal, tz) : null;
  const dirIn = (topic, h) => (side && topic === 'overall' ? 'info' : h.tone === 'good' ? 'good' : h.tone === 'care' ? 'bad' : 'info');
  const signals = res.aspects.flatMap((h) => [...(POINT_TOPICS[h.point] || []), ...(isChange(h) ? ['change'] : [])].map((topic) => ({
    topic, dir: dirIn(topic, h), rule: h.title, ruleId: 'transit.aspect', source: '行運對本命', text: `${h.title}（${h.when}）：${h.text}`,
  })));
  if (side) signals.push(...side.items.map((x) => ({ ...DAY_RULE, topic: 'overall', dir: dirOf(x.v), text: `${itemText(x)}。` })));
  if (sr) signals.push(...srSignals(sr, life));
  const keys = new Set(res.keys);
  const cover = [...new Set([...keys].flatMap((k) => POINT_TOPICS[k] || [])), 'change'];
  // 沒有出生時間：月亮不算，家庭就少了占星這一票
  const gaps = keys.has('Moon') ? [] : [{ topics: ['family'], fix: '出生時間', what: '占星的月亮' }];
  return finish(base, signals, cover, { gaps, side, summary: side ? countText(side) : '' });
}

// ── 生命靈數 ──────────────────────────────────────────────────────────────

function numerologySystem({ type, date, birth, life = 'work' }) {
  const base = { id: 'numerology', name: '生命靈數', method: '流年數、流日數', school: 'numerology', personal: true, data: 'full' };
  if (type === 'month') return off(base, '生命靈數在 App 裡只有流年數和流日數，沒有逐月的看法');
  if (type === 'year') {
    const n = personalYearNumber(birth, date.y);
    const sig = PERSONAL_YEAR_SIGNAL[n];
    base.period = { type, start: { y: date.y, m: 1, d: 1 }, end: { y: date.y, m: 12, d: 31 }, edge: '國曆', label: `${date.y} 年（國曆），流年數 ${n}` };
    const text = `流年數 ${n}：${personalYearText(n, birth.y, date.y)}`;
    // 綜合解讀：整體看流年數的好壞（4、5 好壞參半），點名的主題只有「好」才算方向，其他是這一年的重點
    const signals = [{ topic: 'overall', dir: toneDir(sig.tone), rule: `流年數 ${n}`, ruleId: 'num.year', source: '生命靈數流年', text }];
    // 依據那一行會寫出點名的主題：孩子、長輩用那一列的名字（「流年數 1（學校生活）」），不寫「（工作）」「（錢）」
    const themeWord = (topic) => (TOPIC_LABEL_LIFE[life] && TOPIC_LABEL_LIFE[life][topic]) || sig.theme;
    for (const topic of THEME_TOPIC[sig.theme] || []) signals.push({ topic, dir: sig.tone === 'good' ? 'good' : 'info', rule: `流年數 ${n}（${themeWord(topic)}）`, ruleId: 'num.year-theme', source: '生命靈數流年', text });
    return finish(base, signals, ['overall', 'career', 'money']);
  }
  const n = personalDayNumber(birth, date);
  base.period = { type, start: date, end: date, edge: '當天', label: `流日數 ${n}` };
  const text = `流日數 ${n}：${dayNumberText(n, life)}。`;
  const overall = { topic: 'overall', dir: NUMBER_DIR[n] || 'info', rule: `流日數 ${n}`, ruleId: 'num.day', source: '生命靈數流日', text };
  // 偏財運那一票孩子不列（運勢看孩子也不放偏財），零用錢這一列就少了生命靈數
  if (isKid(life)) return finish(base, [overall], ['overall']);
  return finish(base, [overall, { topic: 'money', dir: dirOf(DAY_NUMBER_WEALTH[n] || 0), rule: `流日數 ${n}`, ruleId: 'num.day-money', source: '偏財運', text }], ['overall', 'money']);
}

// ── 瑪雅曆 ────────────────────────────────────────────────────────────────

function mayaSystem({ type, date, birth, mayaCount }) {
  const base = { id: 'maya', name: '瑪雅曆', method: mayaCount === 'traditional' ? '傳統馬雅曆（套用五大神諭）' : '13 月亮曆（五大神諭）', school: mayaCount === 'traditional' ? 'maya-traditional' : 'maya-dreamspell', personal: true, data: 'full' };
  if (type === 'month') return off(base, '瑪雅曆沒有對應國曆月份的看法');
  // 生日在名單裡已經驗過（1900～2100 的合法日期），mayaKin、yearKin 不會是 null
  const me = mayaKin(birth, mayaCount);
  let rel;
  let text;
  if (type === 'day') {
    const k = kinOf(date, mayaCount);
    rel = dayRelation(k, me.kin);
    base.period = { type, start: date, end: date, edge: '當天', label: `KIN ${k}` };
    text = DAY_RELATION_TEXT[rel].replace(/^今天/, '這一天');
  } else {
    const yk = yearKin(birth, date, mayaCount);
    rel = dayRelation(yk.kin, me.kin);
    base.period = { type, start: yk.from, end: yk.to, edge: '生日換年', label: `流年印記 KIN ${yk.kin}（${range(yk.from, yk.to)}，生日換年）` };
    text = `流年印記 KIN ${yk.kin}「${yk.title}」${YEAR_KIN_REL[rel]}：這一年的關鍵字是${SEAL_TEXT[yk.seal.n].keys.join('、')}。`;
  }
  return finish(base, [{ topic: 'overall', dir: MAYA_DIR[rel] || 'info', rule: '五大神諭的位置', ruleId: 'maya.oracle', source: base.method, text }], ['overall']);
}

// ── 大環境（大家都一樣，不算票） ─────────────────────────────────────────────

/** 國曆的一天、整個月、整年（占星和天象共用：兩邊的期間要一字不差，畫面上才不會一個寫「12/6～12/6」一個寫「2026/12/6」） */
function gregorian(type, date) {
  if (type === 'day') return { from: date, to: date, label: ymd(date) };
  if (type === 'month') return { from: { y: date.y, m: date.m, d: 1 }, to: { y: date.y, m: date.m, d: daysInMonth(date.y, date.m) }, label: `${date.y}/${date.m} 整個月（國曆）` };
  return { from: { y: date.y, m: 1, d: 1 }, to: { y: date.y, m: 12, d: 31 }, label: `${date.y} 年（國曆）` };
}

function skySystem({ type, date, tz, life = 'work' }) {
  const base = { id: 'sky', name: '天象', method: '水星逆行、日月食', school: 'astronomy', personal: false, data: 'full' };
  const { from, to, label } = gregorian(type, date);
  const days = Math.round((Date.UTC(to.y, to.m - 1, to.d) - Date.UTC(from.y, from.m - 1, from.d)) / 86400000) + 1;
  base.period = { type, start: from, end: to, edge: '國曆', label };
  const signals = [];
  for (const p of retrogradePeriods('Mercury', from, days, tz)) {
    // 孩子不講合約（人生時間軸的流月同一句）
    const text = `水星逆行 ${range(p.start, p.end)}：${MONTH_NOTE[life].水逆}`;
    // 一整年裡的逆行只是其中幾段：年只列出來，月和日碰到才算要小心（一樣不算票）
    const d = type === 'year' ? 'info' : 'bad';
    for (const topic of ['travel', 'career']) signals.push({ topic, dir: d, rule: '水星逆行', ruleId: 'sky.mercury-rx', source: '天象（大家都一樣）', text });
  }
  for (const e of eclipsesBetween(from, days, tz)) {
    signals.push({ topic: 'overall', dir: 'info', rule: '日月食', ruleId: 'sky.eclipse', source: '天象（大家都一樣）', text: `${e.type}${e.kind === 'lunar' ? '月食' : '日食'}（${md(e.date)}）：傳統上的轉折點，重大決定避開前後幾天。` });
  }
  return finish(base, signals, []);
}

function almanacSystem({ date, life = 'work' }) {
  const base = { id: 'almanac', name: '農民曆', method: '黃道黑道、宜忌', school: 'almanac', personal: false, data: 'full' };
  const a = almanac(date);
  base.period = { type: 'day', start: date, end: date, edge: '當天', label: a.lunarText };
  const black = a.tianShen.includes('黑道');
  const signals = [{ topic: 'overall', dir: black ? 'bad' : 'good', rule: '黃道黑道', ruleId: 'almanac.huangdao', source: '農民曆（大家都一樣）', text: `${a.tianShen}：傳統上${black ? '重要的事宜低調' : '適合辦事'}。` }];
  // 擇日也這樣算：宜或忌寫「諸事不宜」都是大事避開的日子
  if (a.yi.includes('諸事不宜') || a.ji.includes('諸事不宜')) signals.push({ topic: 'overall', dir: 'bad', rule: '諸事不宜', ruleId: 'almanac.zhushi-buyi', source: '農民曆（大家都一樣）', text: '農民曆這天諸事不宜：大事能改期就改期。' });
  for (const [list, d, word] of [[a.yi, 'good', '宜'], [a.ji, 'bad', '忌']]) {
    const by = new Map();
    for (const w of list) if (ALMANAC_TOPICS[w] && (!isKid(life) || ALMANAC_YOUNG.has(ALMANAC_TOPICS[w]))) by.set(ALMANAC_TOPICS[w], [...(by.get(ALMANAC_TOPICS[w]) || []), w]);
    for (const [topic, ws] of by) signals.push({ topic, dir: d, rule: `${word}${ws.join('、')}`, ruleId: d === 'good' ? 'almanac.yi' : 'almanac.ji', source: '農民曆（大家都一樣）', text: `農民曆這天${word}${ws.join('、')}。` });
  }
  return finish(base, signals, []);
}

// ── 分類與文字 ───────────────────────────────────────────────────────────────

const names = (list) => [...new Set(list.map((x) => x.name))].join('、');

/**
 * 說法不同時先照誰（主要、參考見 system-roles.js；views、able 帶著 role）：
 * ・主要看的說法一致、只有參考的說不同：先照主要看的，note 寫出是哪幾家
 * ・主要看的能看這個主題、但都沒有訊號：剩下的都是參考，note 寫參考就好
 * ・主要看的自己就說法不同、或好壞都有：不挑邊，回 null。主要看的本來就看不了這個主題（交通）也是
 * @returns {{dir: 'good'|'bad'|null, note: string}|null}
 */
function leadOf(dirs, able) {
  const main = dirs.filter((v) => v.role === 'main');
  if (!main.length) {
    const quiet = able.filter((s) => s.role === 'main');
    return dirs.length && quiet.length ? { dir: null, note: `主要看的${names(quiet)}沒有特別的訊號，參考就好。` } : null;
  }
  const dir = main[0].direction;
  const others = dirs.filter((v) => v.direction !== dir);
  if (dir === 'mixed' || !others.length || main.some((v) => v.direction !== dir)) return null;
  return { dir, note: `主要看${names(main)}，${names(others)}當參考。` };
}

/** 一列的結論、怎麼做（文字範本；不同觀點並列，不寫成「普通」）。W：crossWords(life)，這個年紀的講法 */
function rowText(row, label, dirs, able, hints, W) {
  const { topic: id, lead } = row;
  const note = lead ? lead.note : '';
  if (row.cls === 'agree') {
    return row.direction === 'good'
      ? { conclusion: `${names(dirs)}都說${W.goodSay[id]}。${note}`, advice: [W.goodDo[id]] }
      : { conclusion: `${names(dirs)}都提醒${W.badSay[id]}。${note}`, advice: [W.badDo[id]] };
  }
  if (row.cls === 'partial') {
    const others = able.filter((s) => s.id !== dirs[0].system);
    const what = row.direction === 'good' ? `說${W.goodSay[id]}` : `提醒${W.badSay[id]}`;
    return { conclusion: `只有${dirs[0].name}${what}，${names(others)}沒有特別的訊號：參考就好。`, advice: [row.direction === 'good' ? W.goodDo[id] : W.badDo[id], PARTIAL_NOTE] };
  }
  if (row.cls === 'differ') {
    const by = (d) => dirs.filter((v) => v.direction === d);
    const mark = (d) => (!lead || !lead.dir ? '' : lead.dir === d ? '（主要）' : '（參考）');
    const advice = [`順的那一邊${mark('good')}：${W.goodDo[id]}`, `要小心的那一邊${mark('bad')}：${W.badDo[id]}`];
    // 先照著做的那一邊放前面
    if (lead && lead.dir === 'bad') advice.reverse();
    const tail = `${note}兩邊的依據都列在下面，不合成一個結論。`;
    // 只有一個系統有看法、而且它自己好壞都有（例如一整年裡不同時間的相位）：不是系統之間吵架，要講清楚
    if (dirs.length === 1) return { conclusion: `只有${dirs[0].name}有明確的看法，而且好壞都有${lead ? '。' : '，其他系統沒有特別的訊號。'}${tail}`, advice };
    const parts = [
      by('good').length && `${names(by('good'))}說${W.goodSay[id]}`,
      by('bad').length && `${names(by('bad'))}提醒${W.badSay[id]}`,
      by('mixed').length && `${names(by('mixed'))}好壞都有`,
    ].filter(Boolean);
    return { conclusion: `看法不同：${parts.join('，')}。${tail}`, advice };
  }
  if (row.cls === 'insufficient') {
    const who = able.length ? `能判斷${label}好壞的系統只有${names(able)}，不夠兩個互相對照。` : `這段期間沒有系統能判斷${label}的好壞。`;
    const one = dirs.length ? `下面列出${names(dirs)}的看法，參考就好。` : '';
    return { conclusion: `${who}${one}`, advice: hints.length ? hints : [FEW_NOTE] };
  }
  return { conclusion: `${names(able)}這段期間在${label}都沒有特別的訊號。`, advice: [NONE_DO] };
}

/**
 * 依主題分類（規格書第 9 節，寫死、可測）。只有個人化的系統算票；非個人的放 env，不影響分類。
 * ・資料不足：能給方向的個人化系統少於 2 個
 * ・觀點不同：同時有順和要小心（一個系統自己就好壞都有也算），兩邊並列、不合成一個吉凶
 * ・多系統一致：2 個以上同方向、沒有反方向；部分一致：只有 1 個有方向；沒有明顯訊號：都沒有方向
 * @param systems 各系統轉接後的結果（{id, name, personal, role, available, covers, gaps, views}）；role 只決定先講誰、先照誰做，不影響分類
 * @param life 被看的人在這段期間的年紀（age.js 的 lifeAt）：列名、結論、做法照年紀講，分類不變
 */
export function compareSystems(systems, life = 'work') {
  const personal = systems.filter((s) => s.personal);
  const envSystems = systems.filter((s) => !s.personal);
  const W = crossWords(life);
  return TOPICS.map(({ id }) => {
    const label = topicLabel(id, life);
    const views = personal.flatMap((s) => s.views.filter((v) => v.topic === id));
    const env = envSystems.flatMap((s) => s.views.filter((v) => v.topic === id));
    const able = personal.filter((s) => s.available && s.covers.includes(id));
    const dirs = views.filter((v) => v.direction !== 'info');
    const good = dirs.some((v) => v.direction !== 'bad');
    const bad = dirs.some((v) => v.direction !== 'good');
    let cls = 'none';
    let direction = null;
    if (able.length < 2) cls = 'insufficient';
    else if (good && bad) cls = 'differ';
    else if (dirs.length >= 2) [cls, direction] = ['agree', good ? 'good' : 'bad'];
    else if (dirs.length === 1) [cls, direction] = ['partial', good ? 'good' : 'bad'];
    // 補什麼資料能多看哪個系統（只列補得到的：沒有出生時間、性別；方法本身沒有的不算）。同一項資料合成一句
    const byFix = new Map();
    for (const g of personal.flatMap((s) => s.gaps.filter((x) => x.topics.includes(id)))) byFix.set(g.fix, [...(byFix.get(g.fix) || []), g.what]);
    const hints = [...byFix].map(([fix, what]) => `補上${fix}，可以多看${what.join('、')}。`);
    const lead = cls === 'agree' || cls === 'differ' ? leadOf(dirs, able) : null;
    const row = { topic: id, label, cls, direction, lead, badge: direction ? `${CLASS_LABEL[cls]}・${direction === 'good' ? '順' : '要小心'}` : CLASS_LABEL[cls], views, env, able: able.map((s) => s.id), hints };
    return { ...row, ...rowText(row, label, dirs, able, hints, W) };
  });
}

/** 這段期間的答案：主要看的兩家給等級，其他能看整體的當參考（levels.js 的 combine；和運勢、人生時間軸、綜合解讀同一份） */
function verdictOf(systems) {
  return combine(systems.filter((s) => s.personal && s.available).flatMap((s) => {
    if (s.side) return [{ ...s.side, role: s.role }];
    const v = s.views.find((x) => x.topic === 'overall');
    return v ? [toneSide({ system: s.name, role: s.role, tone: v.direction })] : [];
  }));
}

/** 「整體狀態」那一列直接寫答案：等級＋把握、主要看的兩家怎麼看，參考的接在後面。分類（一致、觀點不同）留給其他主題 */
function answerRow(row, verdict, life) {
  const { level, dir, sure, flat } = verdict;
  const W = crossWords(life);
  const [good, bad] = [W.goodDo.overall, W.badDo.overall];
  const aid = whyOf(verdict, 'aid');
  return {
    ...row, cls: 'answer', direction: dir === 'flat' ? null : dir, lead: null,
    badge: sure ? `${level}・${SURE_TEXT[sure]}` : level,
    // 八字、占星都排不出來（生日資料壞掉）時沒有主要的可講，不留一個空的開頭
    conclusion: `${whyOf(verdict) || '主要看的系統都算不出來'}。${aid ? `參考：${aid}。` : ''}`,
    advice: dir === 'good' ? [good] : dir === 'bad' ? [bad] : flat === 'calm' ? [NONE_DO] : [`順的那一邊：${good}`, `要小心的那一邊：${bad}`],
  };
}

/**
 * 這段期間要注意的主題（預警的 8 個主題＋整體）：有個人化系統說要小心的列出來。主要看的系統提醒的排前面，同樣是主要的，多系統一致的先；
 * 只有參考的系統在提醒的放後面（以前排在八字一家的提醒前面，先看到的反而是份量輕的）。只是把分類結果換個角度列，不另外加總。
 * 整體狀態只看主要的兩家：答案是「順」的日子，不會因為參考的一家說要小心就又列進「要注意」。
 */
export function buildWarnings(rows, life = 'work') {
  const ORDER = { agree: 0, differ: 1, single: 2 };
  const rank = (w) => (w.main ? 0 : 3) + ORDER[w.level];
  const W = crossWords(life);
  return rows.map((r) => {
    const answer = r.cls === 'answer';
    const views = answer ? r.views.filter((v) => v.role === 'main') : r.views;
    const bad = views.filter((v) => v.direction === 'bad' || v.direction === 'mixed');
    if (!bad.length) return null;
    const both = views.some((v) => v.direction === 'good' || v.direction === 'mixed');
    const cls = !answer ? r.cls : both ? 'differ' : bad.length > 1 ? 'agree' : 'single';
    const level = cls === 'agree' || cls === 'differ' ? cls : 'single';
    return { topic: r.topic, label: r.label, level, cls: r.cls, main: bad.some((v) => v.role === 'main'), systems: bad.map((v) => v.name), text: answer ? r.conclusion : warningText(r, W) };
  }).filter(Boolean).sort((a, b) => rank(a) - rank(b) || b.systems.length - a.systems.length);
}

/**
 * 「要注意的主題」那一句：誰提醒什麼先講，說順的也一起列（看法不同時不只講壞的一邊）。
 * 不直接用整列的結論：結論裡的「兩邊的依據都列在下面」「下面列出…的看法」指的是那一列底下的依據，放在這張卡會指錯地方。
 */
function warningText(r, W) {
  if (r.cls === 'partial') return r.conclusion;
  const id = r.topic;
  const by = (d) => r.views.filter((v) => v.direction === d);
  const [bad, mixed, good] = [by('bad'), by('mixed'), by('good')];
  const parts = [
    bad.length && `${names(bad)}${bad.length > 1 ? '都' : ''}提醒${W.badSay[id]}`,
    mixed.length && `${names(mixed)}好壞都有`,
    good.length && `${names(good)}說${W.goodSay[id]}`,
  ].filter(Boolean);
  if (r.cls === 'insufficient') return `${parts.join('；')}；能判斷${r.label}好壞的系統不到兩個，參考就好。`;
  if (r.lead) return `${parts.join('；')}。${r.lead.note}`;
  // 觀點不同卻只有一段：只有一個系統有看法、而且它自己好壞都有
  return r.cls === 'differ' && parts.length === 1 ? `${parts[0]}，其他系統沒有特別的訊號。` : `${parts.join('；')}。`;
}

/** 同一條規則（代號、流派、出處都一樣）在一個觀點裡只記一次 */
function uniqRules(evidence) {
  const seen = new Map();
  for (const e of evidence) seen.set(`${e.ruleId}|${e.school}|${e.cite}`, { id: e.ruleId, school: e.school, cite: e.cite });
  return [...seen.values()];
}

/**
 * 交叉分析轉成資料契約（contract.js）：每個系統、每個主題一份。第二層的流派、出處、限制從這裡取，
 * 測試檢查每一份都過 checkContract。原本的 systems、rows 不變，畫面其他地方照舊讀。
 */
export function toContracts(r) {
  return r.systems.filter((s) => s.available).flatMap((s) => s.views.map((v) => makeContract({
    system: s.id, topic: v.topic, subject: 'viewed', scale: r.type,
    period: { type: v.period.type, start: v.period.start, end: v.period.end, label: v.period.label, ...periodRule(s.id) },
    school: s.school,
    plain: { summary: v.finding, advice: v.advice },
    professional: {
      inputs: { data: v.data, method: v.method },
      results: { direction: v.direction },
      rules: uniqRules(v.evidence),
      reasoning: v.evidence.map((e) => e.detail),
      limitations: v.limits,
    },
    // 記整個系統缺什麼：缺資料少看的主題（沒有出生時間時占星的家庭）本來就沒有觀點可以掛，只按主題過濾會永遠是空的
    dataGaps: s.gaps.map(({ fix, what }) => ({ fix, what })),
  })));
}

/**
 * 第二層「各系統的流派、出處與限制」：每個系統一筆（照 systems 的順序）。流派、出處從這段期間的契約收集
 * （系統主要的流派排第一個），換年換日照選的期間（date-rules.js），限制照系統（cross-texts.js 的 SYSTEM_LIMITS）。
 * 字都在這裡組好，畫面只排版。
 * @param {object} r analyzePeriod 的結果
 * @param {{sect?:1|2, ziweiYear?:string}} settings 排盤設定（出生那天算到幾點、紫微本命盤從哪天換年）
 */
export function basisOf(r, settings) {
  const cs = toContracts(r);
  return r.systems.map((s) => {
    if (!s.available) return { id: s.id, name: s.name, available: false, reason: s.reason, schools: [], cites: [], dates: '', limits: [] };
    const rules = cs.filter((c) => c.system === s.id).flatMap((c) => c.professional.rules);
    return {
      id: s.id, name: s.name, available: true, reason: '',
      schools: [...new Set([s.school, ...rules.map((x) => x.school)])].map((k) => SCHOOLS[k]),
      cites: [...new Set(rules.map((x) => x.cite).filter(Boolean))].map(citeText),
      dates: periodDates(s.id, r.type, settings),
      limits: SYSTEM_LIMITS[s.id],
    };
  });
}

/**
 * 某一段期間的交叉分析。
 * @param {{type:'day'|'month'|'year', date:{y,m,d}, birth:{y,m,d}, gender?:string, hasTime?:boolean, timeGuess?:boolean,
 *   bazi?:object|null, ziwei?:{chart:object, yearRange:{from,to}}|null, ziweiError?:string|null, natal?:object|null, tz:string, mayaCount?:string,
 *   srPlace?:{lat:number, lon:number, tz:string, name?:string}|null}} I
 *   ziwei.chart 要排好涵蓋 ziweiDay(type, date) 那一天的流月流日（buildZiwei 的 flows，多胞胎借宮後的盤）；yearRange 是那一天的 flowYearRange；
 *   srPlace 是太陽回歸盤的地點（srPlaceFor：選的現居地或出生地），只有「一年」會用到
 * @returns {{type, date, label, life, verdict, systems, rows, warnings, env}} life：被看的人在選的那天的年紀段（tot／young／work／old），畫面的卡片標題跟著換；
 *   verdict：這段期間的答案（levels.js 的 combine），整體狀態那一列照它寫
 */
export function analyzePeriod(I) {
  const { type, date } = I;
  if (!['day', 'month', 'year'].includes(type)) throw new RangeError(`未知的期間：${type}`);
  const hourData = I.hasTime ? (I.timeGuess ? 'guessed-hour' : 'full') : 'no-hour';
  const natalData = I.natal && I.natal.mode === 'timed' ? hourData : 'no-hour';
  const mayaCount = I.mayaCount || 'dreamspell';
  // 看孩子、長輩時照選的那天的年紀講（12/17 起紫微先換，12/18 第十七輪八字、占星、生命靈數、各列的結論和做法一起換）。
  // 判斷不變，只有三票孩子不列：配偶星、紫微夫妻宮、流日數的偏財運——各工具看孩子本來就不講這三樣
  const life = lifeAt(I.birth && I.birth.y, date.y);
  const systems = [
    baziSystem({ type, date, bazi: I.bazi, gender: I.gender, data: hourData, life }),
    ziweiSystem({ type, date, ziwei: I.ziwei, ziweiError: I.ziweiError, hasTime: I.hasTime, gender: I.gender, data: hourData, life }),
    transitSystem({ type, date, natal: I.natal, tz: I.tz, data: natalData, srPlace: I.srPlace || null, timeGuess: !!I.timeGuess, life }),
    numerologySystem({ type, date, birth: I.birth, life }),
    mayaSystem({ type, date, birth: I.birth, mayaCount }),
    skySystem({ type, date, tz: I.tz, life }),
    ...(type === 'day' ? [almanacSystem({ date, life })] : []),
  ].map((s) => {
    const role = systemRole(type, s.name);
    return { ...s, role, views: s.views.map((v) => ({ ...v, role })) };
  });
  const verdict = verdictOf(systems);
  const rows = compareSystems(systems, life).map((r) => (r.topic === 'overall' ? answerRow(r, verdict, life) : r));
  const label = `${ymd(date)} ${{ day: '這一天', month: '所在的一個月', year: '所在的一年' }[type]}`;
  return { type, date, label, life, verdict, systems, rows, warnings: buildWarnings(rows, life), env: rows.flatMap((r) => r.env) };
}
