// 今日「老師說」：把今天的運勢合成一段白話，像老師當面講——先一句總結，再三個面向（工作、財運、感情與人際，沒有可講的不放）、
// 要小心什麼、吉時與方位，後面是今年的提醒、開運、接下來要留意的日子。純函式，可在 Node 測試（tests/today-story.test.js）。
//
// 為什麼要合（2026-12-13 使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」）：
// 以前今日有 8 張卡（老師怎麼看、今天要注意、吉時表、偏財、幸運小物、瑪雅、近期重點），同一件事散在三張卡——
// 「11 點到 1 點談錢最順」在吉時表、「今天做事費力」在老師卡、「財神在正東」在幸運小物，要自己拼。
// 這裡只挑結論、用一般人聽得懂的話講；干支、十神、黃道黑道的神名這些推算過程留在「看推算過程」裡（ui/fold.js），
// 看得到的字不用術語（scripts/copy-rules.mjs 的 JARGON，單元測試會擋）。
//
// 順序（V2 第 4 輪）：以前分「順的地方、要小心」，錢的事一半在「順的地方」、一半在第五段「財運」，方位在第六段「開運」，離吉時很遠。
// 現在照生活的面向分：老師卡每一點的 topic（master-texts.js）決定放哪一段；農民曆是大家都一樣的日子，
// 凶日放「要小心」最後一句、吉日放「吉時與方位」開頭，不混進個人的運。
//
// 只改講法、不改判斷：好壞、時段、方位全部照原本各模組算出來的結果（dailyMaster、hourGuide、windfallDay、
// luckyItems、focusAreas、upcoming），這裡不另外打分數。等級的門檻用 daily.js 的 levelOf、時運的說法用 master-texts.js 的 periodHead。

import { levelOf } from './daily.js';
import { dayVerdict, periodHead } from './master-texts.js';
import { ACT_LIFE, WINDFALL_OLD, SOON_LIFE } from './timing-life.js';
import { GAP_BAZI } from './data-gap.js';

const AWAKE = (x) => x.start >= '07:00' && x.start <= '21:00';

// 看孩子、長輩時換掉的講法（2026-12-18 第十輪：看 6 歲的孩子寫「07:00–08:59 宜開張、簽約」「偏財普通，把力氣放在本業與正財上」
// 「重要決定與簽約能緩就緩」，看 81 歲的長輩也寫「本業與正財」）。年紀跟老師卡（dailyMaster 的 life）走；好壞、時段、方位不變。
// 吉時的事（ACT_LIFE）、財運（WINDFALL_OLD）、接下來的日子（SOON_LIFE）的字在 timing-life.js：第十二輪吉時表、近期重點也照年紀講，兩邊用同一份

const join = (list) => list.filter(Boolean).join('；');
const minutes = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const end = (t) => (t && !/[。！？]$/.test(t) ? `${t}。` : t);
const iso = (d) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
const addDays = (d, n) => {
  const t = new Date(Date.UTC(d.y, d.m - 1, d.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

const isClash = (daily) => ((daily.factors && daily.factors.clash) || []).includes('生肖');

/** 老師卡裡講同一個面向的重點合成一段：最多兩個結論，接一個做法（有要小心的先講它的做法，沒有就用最後一點、最具體的） */
function pointsText(list) {
  const how = list.find((p) => p.tone === 'bad') || list[list.length - 1];
  return `${end(join(list.slice(0, 2).map((p) => p.claim)))}${how.so ? end(how.so) : ''}`;
}
const toneOf = (list) => {
  const bad = list.filter((p) => p.tone === 'bad').length;
  return !bad ? 'good' : bad === list.length ? 'bad' : 'info';
};

/** 三個面向各一段：工作、財運（接偏財等級的那一句）、感情與人際。小標照年紀（master.areas），孩子不講財運 */
function fromAreas(pts, windfall, areas, life) {
  const wf = fromWindfall(windfall, life);
  return ['work', 'money', 'love'].map((topic) => {
    const list = pts.filter((p) => p.topic === topic);
    // 偏財「平穩」就是沒有特別的事：八字已經講了錢的事時不再多接一句（沒有別的可講才寫）
    const more = topic === 'money' && !(list.length && wf && wf.plain) ? wf : null;
    if (!areas[topic] || (!list.length && !more)) return null;
    return { k: areas[topic], tone: list.length ? toneOf(list) : more.tone, text: `${list.length ? pointsText(list) : ''}${more ? more.text : ''}` };
  });
}

/** 要小心：這個人自己的先講，農民曆凶日最後補一句背景（大家都一樣）。以前最多講兩點，凶日有兩成的日子被擠掉沒講到 */
function fromCare(pts, daily) {
  const list = pts.filter((p) => p.topic === 'care');
  // 沖生肖的做法已經寫「改不了，挑今天的吉時」，凶日那一句不再講一次挑吉時
  const black = daily.factors && daily.factors.black
    ? (isClash(daily) && list.length ? '農民曆今天也是凶日（大家都一樣）。' : '農民曆今天是凶日（大家都一樣），大事挑吉時再辦。') : '';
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

/** 吉時與方位：今天是不是辦事的好日子（農民曆吉日，大家都一樣）→ 幾點做什麼 → 往哪邊去 */
function fromHours({ daily, hours, lucky, dirUse, W, life }) {
  const f = daily.factors || {};
  // 沖生肖那天不講黃道吉日：對這個人不是辦事的好日子（和老師卡一致）
  const good = f.tianShen && !f.black && !isClash(daily) ? '今天是黃道吉日（大家都一樣）。' : '';
  const text = `${good}${hoursText(hours, W, life)}${dirsText(lucky, dirUse)}`;
  return text ? { k: '吉時與方位', tone: 'info', text } : null;
}

/**
 * 今年的提醒：碰到太歲先講太歲，再講最要注意的兩個生活領域和第一個的做法（依據的神煞名稱留在推算過程）。
 * year.before（{ m, d, gz }）：1 月到立春前，今天所在的流年是上一年——小標寫「流年提醒」、開頭寫「立春（2/4）前還是丙午年」，
 * 不寫「今年」（第五十四輪：2027-01-20 寫「今年犯太歲（值太歲、刑太歲）」，月曆上的 2027 丁未年對這個人不犯太歲）
 */
function fromYear(year) {
  if (!year || !year.areas || !year.areas.length) return null;
  const [top, next] = year.areas;
  const ts = year.taisui && year.taisui.length ? `犯太歲（${year.taisui.join('、')}），` : '';
  const b = year.before;
  const lead = b ? `立春（${b.m}/${b.d}）前還是${b.gz}年，` : '今年';
  return { k: b ? '流年提醒' : '今年提醒', tone: 'bad', text: end(`${lead}${ts}最要注意${top.label}${next ? `，其次是${next.label}` : ''}：${top.advice}`) };
}

/** 偏財等級的一句話（孩子不講）；財神方位和喜神方位放在「吉時與方位」 */
function fromWindfall(windfall, life) {
  if (!windfall || life === 'young') return null;
  const tone = /旺|小有/.test(windfall.level) ? 'good' : windfall.level === '保守為宜' ? 'bad' : 'info';
  return { tone, plain: windfall.level === '平穩', text: end((life === 'old' && WINDFALL_OLD.get(windfall.level)) || windfall.advice) };
}

/** 開運：幸運色、幸運數字（有生日才有，依最需要的五行） */
function fromLucky(lucky) {
  if (!lucky) return null;
  const bits = [
    lucky.color ? `幸運色${lucky.color.name}` : '',
    lucky.numbers && lucky.numbers.length ? `幸運數字 ${lucky.numbers.join('、')}` : '',
  ].filter(Boolean);
  return bits.length ? { k: '開運', tone: 'good', text: end(bits.join('，')) } : null;
}

/**
 * 接下來要留意的日子：兩週內最近的一個「要注意」（沖生肖、日月食、逆行…），沒有再找兩週內的好日子（新月、生日）。
 * 流月換月那筆的字有干支和十神（「進入辛丑月。對你是正印月」），沖生肖時另外用白話講，其他的換月不提。
 * 孩子、長輩的沖生肖日、水星／金星逆行、月食換成 SOON_LIFE 的講法。
 */
function soonText(pick, name, W, life, animal) {
  const map = SOON_LIFE[life];
  if (!map) return pick.text;
  if (pick.kind === 'clash') return `這天沖${W}的生肖${animal ? `（屬${animal}）` : ''}，${map.get('clash')}。`;
  const key = pick.kind === 'retro' ? name.replace(/中$/, '') : pick.kind === 'eclipse' && name.startsWith('月') ? '月食' : '';
  return map.get(key) || pick.text;
}

function fromUpcoming(items, today, W, life, animal) {
  if (!items || !items.length || !today) return null;
  const from = iso(today);
  const soon = iso(addDays(today, 14));
  const later = items.filter((x) => {
    const d = iso(x.date);
    return d <= soon && (d > from || (x.kind === 'retro' && x.end && iso(x.end) >= from));
  });
  const pick = later.find((x) => x.level === 'warn') || later.find((x) => x.level === 'good' && x.kind !== 'month');
  if (!pick) return null;
  const [title, when] = String(pick.title).split('・');
  const month = pick.kind === 'month';
  const name = month ? title.replace('換流月', '換月') : title;
  const text = month ? `這個月沖${W}的生肖，變動多，凡事多留彈性。` : soonText(pick, name, W, life, animal);
  // 「12/16（三）沖生肖日」：日期後面是括號就直接接，「12/1–12/20 水星逆行中」這種才空一格
  const head = when ? `${when}${/）$/.test(when) ? '' : ' '}` : '';
  return { k: '接下來', tone: pick.level === 'warn' ? 'bad' : 'good', text: end(`${head}${name}：${text}`) };
}

/**
 * 和時運講法不同時說一聲以哪個為準（2026-12-15：同一天今日說「小吉，大事穩穩推」、時運說「運勢旺，該衝就衝」）。
 * 時運只看太陽星座，同星座的人都一樣；今日再加上八字、生命靈數，講的是這個人自己（農民曆大家都一樣，不加）。
 * 兩邊門檻一樣（75／60／45），只看星座是同一級就不講——今日要精簡，沒打架不多一段。
 */
function fromSign(daily, sign, W) {
  if (!sign || daily.signScore === null || daily.signScore === undefined) return null;
  if (levelOf(daily.signScore).level === daily.level) return null;
  const mine = (daily.parts || []).map((p) => p.system).filter((s) => s !== '星座' && s !== '農民曆');
  return {
    k: '和時運不同',
    tone: 'info',
    text: `時運只看${sign}，今天「${periodHead(daily.signScore)}」，同星座的人都一樣；這裡加上${W}的${mine.join('、')}，以這裡為準。`,
  };
}

/**
 * @param {{daily:{level:string, factors?:object, signScore?:number|null, parts?:object[]}, sign?:string|null, master?:object|null, hours?:object[], windfall?:object|null, lucky?:object|null,
 *   year?:{areas:object[], taisui?:string[]}|null, items?:object[], today?:{y:number,m:number,d:number}|null, name?:string}} o
 *   master：dailyMaster（有生日才有）；hours：hourGuide；year：今年的 focusAreas 和 taisuiOf；items：upcoming；sign：太陽星座名；noHour：沒填出生時間
 * @returns {{lead:string, paras:{k:string, tone:string, text:string}[], gap:string}} gap：少看了什麼（data-gap.js），畫面放最後一行小字，朗讀不唸
 */
export function todayStory({ daily, sign = null, master = null, hours = [], windfall = null, lucky = null, year = null, items = [], today = null, name = '你', noHour = false }) {
  const W = name && name !== '你' ? name : '你';
  // 年紀跟老師卡走（老師卡有出生日才分得出孩子、長輩）；沒有老師卡照上班年紀講，只有財運講得出來
  const life = (master && master.life) || 'work';
  const pts = ((master && master.points) || []).filter((p) => p && p.claim);
  const paras = [
    ...fromAreas(pts, windfall, (master && master.areas) || { money: '財運' }, life),
    fromCare(pts, daily),
    fromHours({ daily, hours, lucky, W, life, dirUse: (master && master.dirUse) || '談事情、見客戶' }),
    fromYear(year),
    fromLucky(lucky),
    fromUpcoming(items, today, W, life, daily.factors && daily.factors.animal),
    fromSign(daily, sign, W),
  ].filter((p) => p && p.text);
  return { lead: master ? master.verdict : dayVerdict(daily, { name }), paras, gap: noHour ? GAP_BAZI : '' };
}

/** 朗讀稿用：「工作：…。要小心：…。」（小標也唸出來，聽的人才知道現在講到哪一段） */
export function storyText(story) {
  return [story.lead, ...story.paras.map((p) => `${p.k}：${p.text}`)].filter(Boolean).join('');
}
