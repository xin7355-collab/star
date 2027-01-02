// 人類圖的「老師怎麼看」（2026-12-28）：天生的本事、怎麼做決定、怎麼走、最容易被別人影響的地方。
// 句子都在 hd-texts.js，這裡只管挑哪幾句、怎麼接；照排出來的盤講，不另外下判斷。純函式，可在 Node 測試（tests/hd-master.test.js）。
//
// 兩個人的字不一樣，靠的是盤本來就不一樣：斷語拿最重要的兩條通道接成一句（36 條兩兩相接），三行結論各看不同的東西
// （類型和內在權威 13 種、人生角色 12 種、沒有定義的中心 9 個）。類型相同的家人，至少還有兩行不同。

import { CENTERS, HD_BODIES } from './human-design.js';
import { ALL_ON, AUTHORITIES, BLOCKS, CENTER_SAY, CHANNEL_SAY, CLOSING, DECIDE, DECIDE_ANY, KID, OLD, PROFILES, STAGES, TOT, TYPES } from './hd-texts.js';
import { ageAt, lifeAt, withTot } from './age.js';
import { natalSpan } from './span.js';

const SIDE = { p: '人格', d: '設計' };
const BODY = Object.fromEntries(HD_BODIES.map((b) => [b.key, b.name]));
const CENTER = Object.fromEntries(CENTERS.map((c) => [c.id, c]));

// 哪一條通道先講：太陽、地球最重要，再來是走得快的。天王、海王、冥王同一年出生的人都落在同一兩格，
// 排在前面的話，全班同學的斷語都會一樣
const ORDER = ['Sun', 'Earth', 'Moon', 'Mercury', 'Venus', 'Mars', 'NorthNode', 'SouthNode', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
const weight = (chart, gate) => {
  const { p, d } = chart.gates.get(gate);
  return Math.min(...p.map((k) => ORDER.indexOf(k) * 2), ...d.map((k) => ORDER.indexOf(k) * 2 + 1));
};
/** 通道照重要的排：兩頭裡比較重要的那一頭先比，一樣再比另一頭 */
export function rankChannels(channels, chart) {
  const key = new Map(channels.map((c) => [c.id, c.gates.map((g) => weight(chart, g)).sort((a, b) => a - b)]));
  return [...channels].sort((a, b) => key.get(a.id)[0] - key.get(b.id)[0] || key.get(a.id)[1] - key.get(b.id)[1]);
}

/**
 * 沒有定義的中心哪個先講：完全開放的先，其次照平常最常碰到的排。
 * 薦骨排最後：薦骨沒有定義的人一定不是生產者，類型那一行已經講過；排前面的話，全家的投射者第三行都是同一句
 */
const OPEN_ORDER = ['solar', 'heart', 'spleen', 'root', 'g', 'throat', 'ajna', 'head'];
export function openCenters(centers) {
  const pick = (state) => OPEN_ORDER.filter((id) => centers[id] === state);
  return [...pick('open'), ...pick('undefined'), ...(centers.sacral === 'open' || centers.sacral === 'undefined' ? ['sacral'] : [])];
}

/** 斷語：一條直接講；兩條以上拿前兩條接起來。前一句已經有「也」就換用「又」 */
function verdictOf(ranked) {
  const [a, b] = ranked.map((c) => CHANNEL_SAY[c.id]);
  if (!b) return `你${a[0]}，這是你一輩子最靠得住的本事。`;
  return `你${a[0]}；${a[0].includes('也') ? '又' : '也'}${b[1]}。`;
}
const MIRROR = '你像一面鏡子，身邊的人和地方是什麼樣子，你就照出什麼樣子；待對地方，比做對事更要緊。';
const UNSEEN = '光看生日，還看不出你最突出的是哪一樣；出生時間一補上就清楚了。';

const point = ([claim, so, because], rest = {}) => ({ tone: 'info', claim, so, because, ...natalSpan(), ...rest });

/** 孩子、長輩另有講法的換上去；為什麼多半不變，只有大人的事講不通的才另寫。who：{ age 今年幾歲, life 年紀段 } */
const VOICE = withTot({ tot: TOT, young: KID, old: OLD });
function aged([claim, so, because], kind, key, { life }) {
  const alt = VOICE[life]?.[kind]?.[key];
  return alt ? [alt[0] || claim, alt[1], alt[2] || because] : [claim, so, because];
}
/** 通道的「怎麼做」：學齡前另有一套（大人怎麼帶），其他人共用 */
const useOf = (id, { life }) => VOICE[life]?.use?.[id] || CHANNEL_SAY[id][2];
const closingFor = ({ life }) => VOICE[life]?.closing || CLOSING;

/** 人生角色那一點；有六爻的照年紀講現在這一段。沒有出生年就講中間那段 */
function profileSay(profile, who) {
  const say = PROFILES[profile];
  if (typeof say[0] === 'string') return { say: aged(say, 'role', profile, who), label: '一輩子' };
  const at = who.age === null ? 1 : who.age < 30 ? 0 : who.age < 50 ? 1 : 2;
  return { say: aged([...say[at], say[3]], 'role', profile, who), label: STAGES[at] };
}

/** 沒有定義的中心：為什麼那一句先講這張盤的情形（一個閘門都沒有，或只有哪幾號在等人接上） */
export function openPoint(id, centers, gates, who) {
  const { name, gates: own } = CENTER[id];
  const [claim, so, why] = aged(CENTER_SAY[id].off, 'open', id, who);
  const on = own.filter((g) => gates.has(g)).sort((a, b) => a - b);
  const fact = centers[id] === 'open' ? `${name}中心完全開放，一個閘門都沒有啟動` : `${name}中心沒有定義${on.length ? `，${on.join('、')} 號閘門有啟動，但沒有接成通道` : ''}`;
  return [claim, so, `${fact}。${why}`];
}

const where = (chart, gate) => {
  const { p, d } = chart.gates.get(gate);
  return [...p.map((k) => SIDE.p + BODY[k]), ...d.map((k) => SIDE.d + BODY[k])].join('、');
};
/** 通道接起哪兩個中心、兩頭各由哪一顆啟動（同一條通道，每個人啟動的星不一樣） */
export function channelFact(c, chart) {
  const [a, b] = c.gates;
  return `通道 ${c.id} 接起${CENTER[c.centers[0]].name}和${CENTER[c.centers[1]].name}：${a} 號在${where(chart, a)}，${b} 號在${where(chart, b)}。`;
}

/** 完整解讀裡逐條講的通道；斷語用掉的兩條標 inVerdict（三行結論跳過），換另一種講法，不把斷語再唸一次 */
function channelPoints(ranked, factOf, who) {
  return ranked.map((c, i) => {
    const [main, short] = CHANNEL_SAY[c.id];
    const because = `${factOf(c)}${i ? '' : '兩頭的閘門都啟動，通道才算接通，這個本事就一直都在。'}`;
    return point([i ? main : short, useOf(c.id, who), because], { tone: 'good', inVerdict: i < 2 });
  });
}

/** 出生時間確定（或用推測的時辰）的人 */
function timedMaster(chart, who) {
  const ranked = rankChannels(chart.channels, chart);
  const open = openCenters(chart.centers);
  const role = profileSay(chart.profile, who);
  const way = `${chart.type}/${chart.authority}`;
  return {
    badge: `${TYPES[chart.type].name} ${chart.profile}`,
    verdict: ranked.length ? verdictOf(ranked) : MIRROR,
    points: [
      point(aged(DECIDE[way], 'decide', way, who), { top: true }),
      point(role.say, { top: true, ...natalSpan(role.label) }),
      point(open.length ? openPoint(open[0], chart.centers, chart.gates, who) : aged(ALL_ON, 'all', 'on', who), { top: true }),
      ...channelPoints(ranked, (c) => channelFact(c, chart), who),
      ...(chart.blocks ? [point(aged(BLOCKS[chart.blocks], 'blocks', chart.blocks, who))] : []),
    ],
    closing: closingFor(who)[chart.type][Math.max(0, Math.min(chart.blocks, 3) - 1)],
  };
}

/** 哪幾段時間是哪一種：「09:12 以前、21:40 以後出生」 */
function whenOf(turns, value, clock) {
  const parts = turns.flatMap((t, i) => {
    if (t.value !== value) return [];
    return [i === 0 ? `${clock(t.to)} 以前` : i === turns.length - 1 ? `${clock(t.from)} 以後` : `${clock(t.from)} 到 ${clock(t.to)} `];
  });
  return `${parts.join('、')}出生`;
}
const kindsOf = (turns) => [...new Map(turns.map((t) => [t.value, t.chart])).entries()];
const count = (n) => '一兩三四五六七八九'[n - 1] || String(n);

/** 沒填出生時間的「怎麼做決定」：整天一樣就照講；只有類型會變，照內在權威講；連內在權威都會變，才說要看幾點出生 */
function dayDecide(ways, clock, who) {
  const kinds = kindsOf(ways);
  if (kinds.length === 1) return aged(DECIDE[kinds[0][0]], 'decide', kinds[0][0], who);
  const by = [...new Set(kinds.map(([, c]) => c.authority))];
  const types = kinds.map(([v, c]) => `${whenOf(ways, v, clock)}是${TYPES[c.type].name}${by.length > 1 ? `，${AUTHORITIES[c.authority].plain}` : ''}`).join('；');
  if (by.length > 1) return aged([`怎麼做決定要看幾點出生，有${count(kinds.length)}種`, '先照最穩的做：有人來問再答應，大事隔一晚。', `${types}。`], 'decide', 'unsure', who);
  // 孩子版借類型一樣是「等別人來問」的那一句：生產者沒有直覺、意志力權威，改拿投射者的
  const kid = KID.decide[`generator/${by[0]}`] ? `generator/${by[0]}` : `projector/${by[0]}`;
  return aged([...DECIDE_ANY[by[0]], `這一天不管幾點出生，內在權威都是${AUTHORITIES[by[0]].name.slice(0, -2)}；類型要看時間：${types}。`], 'decide', kid, who);
}

/**
 * 沒填出生時間：只講一整天都一樣的。要看幾點出生的（人生角色每天至少換兩次）照實寫幾點以前是哪一種，
 * 不挑佔最多的那一種當答案：佔最多的常常也只有四成
 */
function dayMaster(day, who, clock) {
  const ranked = rankChannels(day.channels, day.chart);
  const open = openCenters(day.centers);
  const { decide: ways, profile: roles } = day.turns;
  const types = new Set(ways.map((t) => t.chart.type));
  const [type] = types;
  const names = kindsOf(roles).map(([v]) => v);
  const role = point([
    `人生角色是 ${names.join('、')} 其中一種`,
    roles.length === 3 ? `問家人是 ${clock(roles[1].from)} 以前、${clock(roles[2].from)} 以後，還是中間生的，就分得出來。` : '問家人是早上、下午還是晚上生的，就分得出來。',
    `${names.map((v) => `${whenOf(roles, v, clock)}是 ${v}：${profileSay(v, who).say[0]}`).join('；')}。`,
  ], { top: true });
  return {
    badge: types.size === 1 ? TYPES[type].name : '',
    verdict: ranked.length ? verdictOf(ranked) : UNSEEN,
    points: [
      point(dayDecide(ways, clock, who), { top: true }),
      role,
      ...(open.length ? [point(openPoint(open[0], day.centers, new Set(day.gates), who), { top: true })] : []),
      ...channelPoints(ranked, (c) => `通道 ${c.id} 接起${CENTER[c.centers[0]].name}和${CENTER[c.centers[1]].name}，這一天不管幾點出生都有。`, who),
      ...(day.blocks ? [point(aged(BLOCKS[day.blocks], 'blocks', day.blocks, who))] : []),
    ],
    closing: types.size === 1 ? closingFor(who)[type][0] : closingFor(who).any || '不知道幾點生的也沒關係，照做起來最順手的那一種過日子。',
  };
}

/**
 * @param {object} o
 * @param {object|null} o.chart humanDesign() 的結果；沒填出生時間給 null
 * @param {object|null} o.day hdAcrossDay() 的結果（沒填出生時間才給）
 * @param {number|null} o.birthYear 國曆出生年
 * @param {number} o.year 今年
 * @param {(utcMs:number)=>string} [o.clock] 時刻 → 出生地的「HH:MM」（沒填出生時間才用到）
 * @returns {{badge:string, verdict:string, points:object[], closing:string}}
 */
export function hdMaster({ chart = null, day = null, birthYear = null, year, clock = String }) {
  const who = whoOf(birthYear, year);
  return chart ? timedMaster(chart, who) : dayMaster(day, who, clock);
}
/** 照年紀講話要知道的兩件事：今年幾歲、在哪個年紀段 */
export const whoOf = (birthYear, year) => ({ age: ageAt(year, birthYear), life: lifeAt(birthYear, year) });

/** 中心的四種狀態；depends 是沒填出生時間、這一天有時接通有時沒有 */
export const CENTER_STATE = { defined: '有定義', undefined: '沒有定義', open: '完全開放', depends: '要看幾點出生' };
/**
 * 點人體圖上的中心：對這個人是什麼意思
 * @param {{chart?:object|null, day?:object|null}} o
 * @returns {{title:string, claim:string, so:string, because:string}}
 */
export function centerSay(id, { chart = null, day = null }, who) {
  const { centers, channels, gates } = chart || day;
  const state = centers[id];
  const title = `${CENTER[id].name}中心：${CENTER_STATE[state]}`;
  if (state === 'defined') {
    const on = channels.filter((c) => c.centers.includes(id)).map((c) => c.id);
    // 沒填時間時，一整天都有定義、但接的通道會換：說得出來的只有整天都在的那幾條
    return { title, claim: CENTER_SAY[id].on, so: '', because: on.length ? `接通的通道：${on.join('、')}。` : '這一天不管幾點出生都接得通，只是接的通道會換。' };
  }
  if (state === 'depends') return { title, claim: '這一天有的時刻接得通，有的接不通', so: '補上出生時間，就知道是哪一種。', because: '' };
  const [claim, so, because] = openPoint(id, centers, chart ? gates : new Set(gates), who);
  return { title, claim, so, because };
}
/** 點通道：這個本事是什麼、怎麼用、由哪兩顆星接起來 */
export function channelSay(c, chart = null, who = {}) {
  const [claim] = CHANNEL_SAY[c.id];
  const so = useOf(c.id, who);
  return { title: `通道 ${c.id}：${CENTER[c.centers[0]].name}接${CENTER[c.centers[1]].name}`, claim: `你${claim}`, so, because: chart ? channelFact(c, chart) : '這一天不管幾點出生都有。' };
}

const FACT = {
  type: ['類型', (c) => TYPES[c.type].name],
  authority: ['怎麼做決定', (c) => `「${AUTHORITIES[c.authority].plain}」`],
  profile: ['人生角色', (c) => ` ${c.profile} `],
};
/**
 * 出生時間差一點點，上面講的就會換掉：第一層就要說，不能只收在推算過程。不會變就是空字串。
 * @param near hdNearby() 的結果
 * @param guess 時辰是推測的
 */
export function hdNotice(chart, near, guess = false) {
  const list = near.changes.filter((c) => FACT[c.fact]).slice(0, 2);
  if (!list.length) return '';
  const say = list.map((c) => {
    const [name, read] = FACT[c.fact];
    return `${c.minutes < 0 ? '早' : '晚'} ${Math.abs(c.minutes)} 分鐘，${name}就從${read(chart)}變成${read(c.chart).trimEnd()}`;
  }).join('；');
  return guess ? `時辰是推測的，差一點就會變：${say}。` : `出生時間${say}。對一下出生證明上寫的時間。`;
}
