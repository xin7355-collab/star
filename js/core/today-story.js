// 「老師說今天」：把一天合成一段白話，像老師當面講——先一句總結，再三個面向（工作、財運、感情與人際）、要小心什麼、時機。
// 純函式，可在 Node 測試（tests/today-story.test.js）。這個月、今年的在 span-story.js，合句子的規則（pointsText、calmLine）兩邊共用。
//
// 為什麼要合（2026-12-13 使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」）：
// 以前今日有 8 張卡（老師怎麼看、今天要注意、吉時表、偏財、幸運小物、瑪雅、近期重點），同一件事散在三張卡——
// 「11 點到 1 點談錢最順」在吉時表、「今天做事費力」在老師卡、「財神在正東」在幸運小物，要自己拼。
// 這裡只挑結論、用一般人聽得懂的話講；干支、十神、黃道黑道的神名這些推算過程留在「看推算過程」裡（ui/fold.js），
// 看得到的字不用術語（scripts/copy-rules.mjs 的 JARGON，單元測試會擋）。
//
// 老師卡每一點的 topic（today-master.js）決定放哪一段；農民曆是大家都一樣的日子，凶日放「要小心」最後一句、吉日放「時機」開頭，不混進個人的運。
// 沒有訊號的面向合成一行「沒有明顯的好壞」，不硬挑一句來講（2026-12-22：舊的說法有兩成五的日子沒訊號也講強弱）。
// 好壞、時段、方位全部照各模組算出來的結果（dailyMaster、hourGuide、windfallDay、luckyItems），這裡不另外判斷。

import { ACT_LIFE, WINDFALL_OLD } from './timing-life.js';
import { GAP_DAY } from './data-gap.js';
import { isKid } from './age.js';

const AWAKE = (x) => x.start >= '07:00' && x.start <= '21:00';

// 看孩子、長輩時換掉的講法（2026-12-18 第十輪：看 6 歲的孩子寫「07:00–08:59 宜開張、簽約」「偏財普通，把力氣放在本業與正財上」，
// 看 81 歲的長輩也寫「本業與正財」）。年紀跟老師卡（dailyMaster 的 life）走；好壞、時段、方位不變。
// 吉時的事（ACT_LIFE）、財運（WINDFALL_OLD）的字在 timing-life.js：第十二輪吉時表也照年紀講，兩邊用同一份

const minutes = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const end = (t) => (t && !/[。！？]$/.test(t) ? `${t}。` : t);

/** 兩家的結論接在一起時，第二家（second）那句開頭講過的不再講一次（「人緣好、有口福；人緣好，宜約會」→「人緣好、有口福；宜約會」） */
function without(claim, said) {
  const i = claim.indexOf('，');
  return i > 0 && said.includes(claim.slice(0, i)) ? claim.slice(i + 1) : claim;
}
/** 「感情順，但感情要多溝通」→「感情順，但要多溝通」：一好一壞講的是同一件事，主詞不講兩次 */
function sameHead(claim, said) {
  let n = 0;
  while (n < claim.length && claim[n] === said[n]) n += 1;
  return n >= 2 ? claim.slice(n) : without(claim, said);
}
/**
 * 同一個面向的重點合成一段：最多兩個結論，接一個做法（有要小心的先講它的做法，沒有就用最後一點、最具體的）。
 * 兩家都有話講時各講一個，不讓八字的兩點把第二家（今天是占星，這個月、今年是紫微）那點擠掉；一好一壞時先講好的、用「，但」接，用分號並排讀起來像兩件無關的事
 */
export function pointsText(list) {
  const other = list.find((p) => p.second);
  const own = list.filter((p) => !p.second);
  let [a, b] = other && own.length ? [own[0], other] : list;
  if (b && a.tone === 'bad' && b.tone === 'good') [a, b] = [b, a];
  const how = [a, b].find((p) => p && p.tone === 'bad') || b || a;
  const but = b && a.tone === 'good' && b.tone === 'bad';
  return `${end(b ? `${a.claim}${but ? '，但' : '；'}${but ? sameHead(b.claim, a.claim) : without(b.claim, a.claim)}` : a.claim)}${how.so ? end(how.so) : ''}`;
}
/** 一段的好壞：都要小心 bad、只有好的 good，兩種都有或只是提醒（宜研究、宜找人一起做）是 info */
export const toneOfPoints = (list) => (list.every((p) => p.tone === 'bad') ? 'bad' : list.some((p) => p.tone === 'bad') || !list.some((p) => p.tone === 'good') ? 'info' : 'good');
/** 沒有訊號的面向合成一行；全部都沒有時不講（上面那一句已經說沒有明顯的好壞） */
export const calmLine = (names, all) => (names.length && names.length < all ? { k: '其他', tone: 'info', text: `${names.join('、')}沒有明顯的好壞，照平常過。` } : null);

/** 三個面向各一段：工作、財運（接偏財那一句）、感情與人際。小標照年紀（master.areas），孩子不講財運 */
function fromAreas(pts, windfall, areas, life) {
  const paras = [];
  const calm = [];
  const topics = ['work', 'money', 'love'].filter((t) => areas[t]);
  for (const topic of topics) {
    const list = pts.filter((p) => p.topic === topic);
    const more = topic === 'money' ? fromWindfall(windfall, life) : null;
    if (list.length || more) paras.push({ k: areas[topic], tone: list.length ? toneOfPoints(list) : more.tone, text: `${list.length ? pointsText(list) : ''}${more ? more.text : ''}` });
    else calm.push(areas[topic]);
  }
  return [...paras, calmLine(calm, topics.length)];
}

/** 偏財的一句話（孩子不講）；「平穩」就是沒有訊號，不講。財神方位放在「時機」 */
function fromWindfall(windfall, life) {
  if (!windfall || isKid(life) || windfall.level === '平穩') return null;
  return { tone: windfall.level === '保守為宜' ? 'bad' : 'good', text: end((life === 'old' && WINDFALL_OLD.get(windfall.level)) || windfall.advice) };
}

/** 要小心：這個人自己的先講，農民曆凶日最後補一句背景（大家都一樣）。以前最多講兩點，凶日有兩成的日子被擠掉沒講到 */
function fromCare(pts, f) {
  const list = pts.filter((p) => p.topic === 'care');
  // 沖生肖的做法已經寫「改不了，挑今天的吉時」，凶日那一句不再講一次挑吉時
  const black = f.black
    ? (f.clash.includes('生肖') && list.length ? '農民曆今天也是凶日（大家都一樣）。' : '農民曆今天是凶日（大家都一樣），大事挑吉時再辦。') : '';
  const text = `${list.length ? pointsText(list) : ''}${black}`;
  return text ? { k: '要小心', tone: 'bad', text } : null;
}

/** 這個時段配哪一件事：上班年紀是第一件；孩子、長輩跳過這個年紀不做的事，都不做回 null */
function actOf(x, life) {
  const map = ACT_LIFE[life];
  if (!map) return x.friendly[0];
  return x.friendly.map((a) => (map.has(a) ? map.get(a) : a)).find(Boolean) || null;
}

/** 幾點做什麼：醒著的時段裡，黃道吉時又不沖生肖的最多三段（每段配它最適合的一件事），再講要避開的時段 */
function hoursText(hours, W, life) {
  if (!hours || !hours.length) return '';
  const best = hours.filter((x) => AWAKE(x) && x.good && x.friendly && x.friendly.length && actOf(x, life)).slice(0, 3);
  const span = (list) => list.map((x) => `${x.start}–${x.end}`).join('、');
  const clash = hours.filter((x) => AWAKE(x) && x.clashMe);
  const none = hours.filter((x) => AWAKE(x) && !x.clashMe && (x.ji || []).includes('諸事不宜'));
  const parts = [];
  // 宜同一件事的時段寫在一起（「11:00–12:59、17:00–18:59 宜談錢、求財」，不寫兩次），相連的併成一段（15:00–18:59）
  const acts = [];
  for (const x of best) {
    const act = actOf(x, life);
    const same = acts.find((a) => a.act === act);
    const last = same && same.runs[same.runs.length - 1];
    if (last && minutes(last.end) + 1 === minutes(x.start)) last.end = x.end;
    else if (same) same.runs.push({ start: x.start, end: x.end });
    else acts.push({ act, runs: [{ start: x.start, end: x.end }] });
  }
  if (acts.length) parts.push(acts.map((a) => `${span(a.runs)} 宜${a.act}`).join('；'));
  const avoid = [clash.length ? `${span(clash)} 沖${W}的生肖` : '', none.length ? `${span(none)} 諸事不宜` : ''].filter(Boolean);
  if (avoid.length) parts.push(`${avoid.join('；')}，重要的事避開`);
  return end(parts.join('。'));
}

/** 今天往哪邊去：喜神、財神方位（當天農民曆），拿來做什麼跟老師卡的加分同一句。和年煞的關係寫在幸運小物卡（year-sha.js 的 dirShaNote） */
function dirsText(lucky, dirUse) {
  if (!lucky || !lucky.xi) return '';
  return lucky.xi === lucky.cai ? `今天喜神、財神都在${lucky.xi}，${dirUse}往那邊去。` : `今天喜神在${lucky.xi}、財神在${lucky.cai}，${dirUse}往這兩邊去。`;
}

/** 時機：今天是不是辦事的好日子（農民曆吉日，大家都一樣）→ 幾點做什麼 → 往哪邊去 */
function fromHours({ factors: f, hours, lucky, dirUse, W, life }) {
  // 沖生肖那天不講黃道吉日：對這個人不是辦事的好日子（和老師卡一致）
  const good = !f.black && !f.clash.includes('生肖') ? '今天是黃道吉日（大家都一樣）。' : '';
  const text = `${good}${hoursText(hours, W, life)}${dirsText(lucky, dirUse)}`;
  return text ? { k: '時機', tone: 'info', text } : null;
}

/**
 * @param {{factors:object, master:object, hours?:object[], windfall?:object|null, lucky?:object|null, name?:string, noHour?:boolean}} o
 *   factors：dayFactors；master：dailyMaster；hours：hourGuide；windfall：windfallDay（孩子是 null）；lucky：luckyItems；noHour：沒填出生時間
 * @returns {{lead:string, paras:{k:string, tone:string, text:string}[], gap:string}} gap：少看了什麼（data-gap.js），畫面放最後一行小字，朗讀不唸
 */
export function todayStory({ factors, master, hours = [], windfall = null, lucky = null, name = '你', noHour = false }) {
  // 年紀跟老師卡走（老師卡有出生日才分得出孩子、長輩）
  const { life, areas, dirUse } = master;
  const pts = master.points.filter((p) => p.claim);
  const paras = [
    ...fromAreas(pts, windfall, areas, life),
    fromCare(pts, factors),
    fromHours({ factors, hours, lucky, W: name || '你', life, dirUse }),
  ].filter((p) => p && p.text);
  return { lead: master.verdict, paras, gap: noHour ? GAP_DAY : '' };
}

// 看別天時換掉的字：整份先照「今天」寫好再換，字才不會有兩份。先換「明天」，換完的「隔天」不會再被動到
const OTHER_DAY = [['明天', '隔天'], ['今天', '這天'], ['今日', '這天']];
/** 看別天的卡、老師說：把所有字串裡的「今天」換成「這天」（物件、陣列一路換進去） */
export function forOtherDay(x) {
  if (typeof x === 'string') return OTHER_DAY.reduce((t, [from, to]) => t.split(from).join(to), x);
  if (Array.isArray(x)) return x.map(forOtherDay);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, forOtherDay(v)]));
  return x;
}
