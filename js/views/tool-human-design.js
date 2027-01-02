// 命盤 → 人類圖：老師先講這個人的本事、怎麼做決定、哪裡容易被影響；人體圖點得開；
// 26 格位置、命盤摘要、怎麼排的和準不準收進推算過程。排盤在 core/human-design.js，全部在手機上算，生日不離開手機。
// 樣式跟著這一頁才下載（css/bodygraph.css）：載不到時圖會散掉，所以先等樣式好了再畫。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { asProcess } from '../ui/fold.js';
import { loadStyle } from '../ui/lazy-style.js';
import { bodygraph } from '../ui/bodygraph.js';
import { ANON_LABEL, bodygraphSpec, renderBodygraph } from '../ui/bodygraph-poster.js';
import { buildNatal } from '../core/natal.js';
import { formatOffset, formatZoneTime, offsetMinutes, wallFields } from '../core/tz.js';
import { CENTERS, HD_BODIES, hdAcrossDay, hdNearby, humanDesign } from '../core/human-design.js';
import { figureOf } from '../core/bodygraph.js';
import { centerSay, channelSay, hdMaster, hdNotice, whoOf } from '../core/hd-master.js';
import { ANGLES, ARROWS, AUTHORITIES, BLOCK_NAMES, LINES, TYPES } from '../core/hd-texts.js';
import { HEXAGRAMS } from '../core/iching-texts.js';
import { shortName } from '../core/iching-hexagram.js';
import { humanDesignBasis } from '../core/master-basis.js';
import { basisText } from '../core/sources.js';
import { youTo } from '../core/you-name.js';

// 64 個閘門用的就是周易 64 卦的次序：1 是乾、2 是坤
const GUA = new Map(HEXAGRAMS.map(([num, name]) => [num, shortName({ name })]));
const BODY = Object.fromEntries(HD_BODIES.map((b) => [b.key, b.name]));
const SIDE = { personality: '人格', design: '設計' };
// 調的交界是四個箭頭換邊的地方；星曆和 NASA 比，太陽差不到 2 角秒、月交點差不到 7 角秒（human-design.js 的 SLACK）
const ARROW_EDGE = 8;

const cellText = ({ gate, line }) => `${gate}.${line}`;
const row = (k, v) => h('tr', {}, h('th', { scope: 'row', text: k }), h('td', { text: v }));
const profileName = (profile) => `${profile}（${profile.split('/').map((n) => LINES[n - 1]).join('、')}）`;

export async function drawHumanDesign(p, input, opts, { actions, warnCard }) {
  const natal = buildNatal(input);
  if (!natal.ok) return warnCard(natal.error, true);
  await loadStyle(new URL('../../css/bodygraph.css', import.meta.url));

  const clock = (ms) => formatZoneTime(ms, input.tz);
  const guess = Boolean(input.timeGuess);
  const chart = natal.mode === 'timed' ? humanDesign(natal.utcMs) : null;
  const day = chart ? null : hdAcrossDay(natal.dayStartUtc, natal.dayEndUtc);
  // 推測的時辰本身就差到一兩個小時：看前後一小時會變成什麼
  const near = chart && hdNearby(natal.utcMs, guess ? 60 : 15);
  const who = whoOf(input.date.y, opts.today.y);
  const fig = figureOf({ chart, day });
  const m = hdMaster({ chart, day, birthYear: input.date.y, year: opts.today.y, clock });
  const alert = chart ? hdNotice(chart, near, guess) : '';
  // 存紀錄、圖卡不經過畫面層，「你」要自己換成名字（.claude/rules/who-voice.md）
  const named = (t) => youTo(t, p.self ? '' : p.name);

  const teacher = masterCard({
    id: 'hd-master',
    sub: chart ? '人類圖・天生怎麼運作' : '人類圖・只講一整天都一樣的',
    badge: m.badge ? { text: m.badge, cls: 'alt' } : null,
    verdict: m.verdict,
    points: m.points,
    closing: m.closing,
    basis: basisText(humanDesignBasis({ guess, noHour: !chart }), opts),
    notice: alert ? [h('p', { class: 'warn', id: 'hd-near', text: alert })] : [],
    tail: actions(p, 'humandesign', '人類圖', named(`${m.badge ? `${m.badge}：` : ''}${m.verdict}`),
      bodygraphSpec({ name: p.name, chart, fig, m, named }), [], { render: renderBodygraph, anonLabel: ANON_LABEL }),
  });

  return [teacher, figureCard(chart, day, who, fig), ...(chart ? [cellsCard(chart), sumCard(chart)] : [turnsCard(day, clock)]), trustCard({ chart, near, natal, input, clock })];
}

/** 人體圖：點中心或通道，下面的說明跟著換。一打開先說做決定要看哪裡，不留一塊空白 */
function figureCard(chart, day, who, fig) {
  const data = { chart, day };
  const { centers, channels } = chart || day;
  const names = (state) => CENTERS.filter((c) => centers[c.id] === state).map((c) => c.name).join('、') || '沒有';
  const label = `人體圖。有定義的中心：${names('defined')}。接通的通道：${channels.map((c) => c.id).join('、') || '沒有'}。啟動的閘門：${fig.gates.map((g) => g.gate).join('、')}。`;
  const say = h('div', { class: 'hd-say', id: 'hd-say', 'aria-live': 'polite' });
  const show = ({ title, claim, so, because }) => fill(say,
    h('h3', { text: title }),
    h('p', { class: 'say', text: `${claim.replace(/。$/, '')}。` }),
    so ? h('p', { class: 'say' }, h('span', { class: 'pt-k so', text: '怎麼做' }), h('span', { text: so })) : null,
    because ? h('p', { class: 'muted note', text: because }) : null);
  const { el, mark } = bodygraph(fig, { label, onCenter: (id) => pick({ center: id }) });
  const chips = channels.map((c) => h('button', { type: 'button', class: 'btn small', 'aria-pressed': 'false', 'data-channel': c.id, text: `通道 ${c.id}`, onclick: () => pick({ channel: c }) }));
  function pick({ center = '', channel = null }) {
    show(channel ? channelSay(channel, chart, who) : centerSay(center, data, who));
    mark({ center, gates: channel ? channel.gates : [] });
    for (const b of chips) b.setAttribute('aria-pressed', String(Boolean(channel) && b.dataset.channel === channel.id));
  }
  const decide = chart && centers[chart.authority] ? chart.authority : CENTERS.find((c) => centers[c.id] === 'defined')?.id;
  pick({ center: decide || 'g' });
  const legend = chart
    ? [['p', '人格（出生那一刻）'], ['d', '設計（出生前約三個月）'], ['both', '兩邊都有'], ['defined', '有定義'], ['undefined', '沒有定義']]
    : [['day', '一整天都啟動'], ['defined', '有定義'], ['undefined', '沒有定義'], ['depends', '看幾點出生']];
  return h('section', { class: 'card', id: 'hd-figure' },
    cardHead(h, 'grid', '人體圖', '點中心或通道看說明'),
    el,
    h('div', { class: 'hd-legend' }, legend.map(([cls, text]) => h('span', { class: cls, text }))),
    say,
    chips.length ? h('div', { class: 'hd-chips', role: 'group', 'aria-label': '接通的通道' }, chips) : null);
}

/** 26 格位置：和別的網站對盤就看這一張 */
function cellsCard(chart) {
  const cell = (c) => h('td', {}, h('b', { text: `${cellText(c)}${c.edge ? '※' : ''}` }), ' ', h('small', { text: GUA.get(c.gate) }));
  const edges = ['design', 'personality'].flatMap((side) => HD_BODIES.filter(({ key }) => chart[side][key].edge).map(({ key }) => `${SIDE[side]}${BODY[key]}（另一邊是 ${cellText(chart[side][key].edge)}）`));
  return asProcess(h('section', { class: 'card', id: 'hd-cells' },
    cardHead(h, 'star', '26 格位置', '點號前面是閘門（易經的卦），後面是第幾爻'),
    h('table', { class: 'hd-cells' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: '星' }), h('th', { scope: 'col', text: '設計' }), h('th', { scope: 'col', text: '人格' }))),
      h('tbody', {}, HD_BODIES.map(({ key, name }) => h('tr', {}, h('th', { scope: 'row', text: name }), cell(chart.design[key]), cell(chart.personality[key]))))),
    edges.length ? h('p', { class: 'muted note', text: `※ 壓在兩爻的交界上，換一套星曆就會是隔壁那一格：${edges.join('、')}。` }) : null));
}

/** 命盤摘要：術語都在這裡，和別的網站的摘要表對得起來 */
function sumCard(chart) {
  const t = TYPES[chart.type];
  const list = (state) => CENTERS.filter((c) => chart.centers[c.id] === state).map((c) => c.name).join('、') || '沒有';
  const [ps, pe, ds, de] = chart.cross;
  const arrow = ([key, name, left, right]) => {
    const a = chart.arrows[key];
    return row(name, `${a.side === 'left' ? `朝左：${left}` : `朝右：${right}`}${a.near < ARROW_EDGE ? '（很靠近換邊的地方，換一套星曆就會朝另一邊）' : ''}`);
  };
  return asProcess(h('section', { class: 'card', id: 'hd-sum' },
    cardHead(h, 'book', '命盤摘要', '和別的人類圖網站對照用'),
    h('table', { class: 'hd-sum' }, h('tbody', {},
      row('類型', t.name),
      row('策略', t.way),
      row('內在權威', AUTHORITIES[chart.authority].name),
      row('人生角色', profileName(chart.profile)),
      row('定義', BLOCK_NAMES[chart.blocks]),
      row('走對了', t.yes),
      row('走錯了', t.no),
      row('有定義', list('defined')),
      row('沒有定義', list('undefined')),
      row('完全開放', list('open')),
      row('通道', chart.channels.map((c) => c.id).join('、') || '沒有'),
      row('閘門', [...chart.gates.keys()].sort((a, b) => a - b).join('、')),
      row('輪迴交叉', `${ANGLES[chart.profile]} ${ps}/${pe}｜${ds}/${de}`),
      ARROWS.map(arrow)))));
}

/** 沒填出生時間：從幾點起換成哪一種，問到大概幾點生就對得出來 */
function turnsCard(day, clock) {
  const { decide, profile } = day.turns;
  const span = (t, i, all) => (all.length === 1 ? '一整天' : i === all.length - 1 ? `${clock(t.from)} 以後` : `${clock(t.from)}～${clock(t.to)}`);
  const table = (title, turns, read) => [h('h3', { text: title }), h('table', { class: 'hd-sum hd-turn', 'aria-label': title },
    h('tbody', {}, turns.map((t, i, all) => row(span(t, i, all), read(t)))))];
  return asProcess(h('section', { class: 'card', id: 'hd-turns' },
    cardHead(h, 'clock', '幾點出生是哪一種', '問到大概幾點生的，就對得出來'),
    table('類型和內在權威', decide, ({ chart }) => `${TYPES[chart.type].name}、${AUTHORITIES[chart.authority].name}`),
    table('人生角色', profile, ({ value }) => profileName(value)),
    h('p', { class: 'muted note', text: `一整天都啟動的閘門：${[...day.gates].sort((a, b) => a - b).join('、')}。` })));
}

const FACT = { type: '類型', authority: '內在權威', profile: '人生角色', blocks: '定義', channels: '通道', centers: '中心' };
/** 怎麼排的、準不準：引擎、規則、時區、和誰比過，都寫出來 */
function trustCard({ chart, near, natal, input, clock }) {
  const stamp = (ms, tz) => { const w = wallFields(ms, tz); return `${w.y}/${w.m}/${w.d} ${formatZoneTime(ms, tz)}`; };
  const zone = (ms) => `${stamp(ms, input.tz)}（${formatOffset(offsetMinutes(ms, input.tz))}）`;
  const when = (n) => `${n < 0 ? '早' : '晚'} ${Math.abs(n)} 分鐘`;
  const moves = chart ? [
    ...near.changes.map((c) => `${when(c.minutes)}，${FACT[c.fact]}會變`),
    ...near.cells.slice(0, 6).map((c) => `${when(c.minutes)}，${SIDE[c.side]}${BODY[c.key]}變成 ${c.to}`),
  ] : [];
  const line = (k, v) => h('li', {}, h('b', { text: `${k}：` }), v);
  return asProcess(h('section', { class: 'card', id: 'hd-trust' },
    cardHead(h, 'compass', '怎麼排的、準不準', '全部在這支手機上算，生日沒有送出去'),
    h('ul', { class: 'plain' },
      chart ? line('出生時刻', `${zone(chart.utcMs)}，換成世界時是 ${stamp(chart.utcMs, 'UTC')}`) : line('出生那天', `${stamp(natal.dayStartUtc, input.tz)} 起一整天，每 15 分鐘排一張`),
      chart ? line('設計時刻', `${zone(chart.designMs)}，太陽往回走剛好 88 度的那一刻，不是往回數 88 天`) : null,
      line('時區', '照 IANA 的歷史時區資料：日治時期用日本時間的那幾年、到 1979 年為止的日光節約時間都算在內；不用真太陽時。'),
      line('輪盤', '41 號閘門從水瓶座 2 度開始，每個閘門 5.625 度、每一爻 0.9375 度；月交點用真交點，地球在太陽正對面。'),
      line('類型', '把接通的通道連成圖，看馬達（薦骨、意志力、情緒、根部）有沒有一路接到喉嚨。'),
      line('星曆', '開源的 astronomy-engine，再用 NASA 的 DE440 星曆做的修正表補過，平均差不到 2 角秒（一爻寬 3,375 角秒）。'),
      line('對過答案', `和公開的參考圖 4 張、104 格全部一致；另外拿 36,000 個隨機時刻（1900～2050 年）和 NASA 的星曆比，99.6% 整張盤每一格都一樣，其餘不一樣的格子都壓在兩爻的交界上${chart ? '，表裡會標 ※' : ''}。`)),
    chart ? h('div', { id: 'hd-moves' },
      h('h3', { text: `出生時間前後 ${near.minutes} 分鐘，會變的是` }),
      moves.length ? h('ul', { class: 'plain' }, moves.map((t) => h('li', { text: t }))) : h('p', { text: '都不會變。' })) : null,
    h('p', { class: 'hint', text: `排盤和參考圖一致，說的是位置排得對，不是算命準不準；人類圖說的個性沒有科學證據。這不是人類圖創始人機構的官方軟體。${chart ? `和別的網站對盤時，先確認兩邊填的都是 ${clock(chart.utcMs)}，上午、下午有沒有填反。` : ''}` })));
}
