// 今日「看推算過程」裡的卡：老師怎麼看今天、今天要注意、吉時表、偏財與幸運號碼、幸運小物、瑪雅印記、近期重點。
// 2026-12-18 從 today.js 搬出來，第一次打開摺疊才下載（ui/fold.js 的 lazyFold）：今日的首次開啟只剩 5 bytes，
// 這些卡要的老師卡元件、吉時條、彩球、瑪雅圖騰平常用不到（老師的結論在外面的「老師說今天」），不必每次打開 App 都下載。
// 卡上的資料（吉時、偏財、幸運小物、近期重點、老師卡）在 today.js 算好傳進來：「老師說今天」也要用，算一次就好。

import { h, fill } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { countUp, playWhenVisible } from '../ui/motion.js';
import { hourTimeline, ballsRow, sidesRow, timelineList } from '../ui/widgets.js';
import { partsList } from '../ui/parts.js';
import { masterCard } from '../ui/master.js';
import * as MK from '../core/maya-kin.js';
import * as MT from '../core/maya-texts.js';
import { dirShaNote } from '../core/year-sha.js';
import { sidesOf } from '../core/daily.js';
import { SIGNS } from '../core/zodiac.js';
import { basisText } from '../core/sources.js';
import { dayBasis } from '../core/master-basis.js';
import { mayaGlyph } from '../ui/maya-glyphs.js';

const LEVEL_CLASS = { 偏財旺: 'lv-high', 小有偏財: 'lv-mid', 平穩: 'lv-low', 保守為宜: 'lv-poor' };

/**
 * 推算過程的卡（照畫面順序；沒有資料的卡是 null）。
 * @param {object} data today.js 算好的今天（daily、hours、windfall、lucky、items、master…）
 * @param {{ctx:object, W:object, TITLE:Record<string,string>}} o W：windfall.js（選彩券、換號碼）；TITLE：卡的標題，摺疊上先列的也是這一份
 */
export function processCards(data, { ctx, W, TITLE }) {
  return [
    // 老師怎麼看今天：有生日才有（八字流日、沖、忌神）；只有星座時分數的原因太少，講不出化解
    data.master ? masterOfDay(data, ctx, TITLE) : null,
    attentionCard(data, ctx, TITLE),
    hoursCard(data, TITLE),
    data.windfall ? luckCard(data, ctx, W, TITLE) : null,
    luckyCard(data, ctx, TITLE),
    mayaCard(data, ctx, TITLE),
    upcomingCard(data, ctx, TITLE),
  ];
}

function masterOfDay(data, ctx, TITLE) {
  const m = data.master;
  return masterCard({
    title: TITLE.master,
    sub: '今天哪裡順、哪裡卡，卡的地方怎麼化解',
    badge: { text: m.badge, cls: data.daily.level === '大吉' || data.daily.level === '小吉' ? 'good' : data.daily.level === '宜守' ? 'danger' : 'alt' },
    verdict: m.verdict,
    points: m.points,
    why: m.why,
    remedies: m.remedies,
    boosts: m.boosts,
    // 只列今天的好壞真的用到的那幾家（換星座那天出生、沒有時間的人就沒有星座那一份）
    basis: basisText(dayBasis({ systems: data.daily.parts.map((x) => x.system), noHour: !ctx.inputOf(data.person).time }), ctx.getSettings()),
    combos: m.combos,
    onGo: (view, opts) => ctx.go(view, opts),
    span: false,
  });
}

// 今天要注意的事：八字流日、今年要注意、農民曆宜忌、沖生肖、要避開的時段、近期最要緊的兩件
function attentionLines(data) {
  const { daily, alm, attention, hourLines } = data;
  const lines = [];
  const bz = daily.parts.find((p) => p.system === '八字');
  if (bz) lines.push(bz.text);
  if (data.yearLine) lines.push(data.yearLine);
  if (alm.yi.length) lines.push(`農民曆宜：${alm.yi.slice(0, 5).join('、')}${alm.ji.length ? `；忌：${alm.ji.slice(0, 4).join('、')}` : ''}。`);
  if (alm.chongShengXiao) {
    const gz = (alm.chong.match(/\((..)\)/) || [])[1];
    lines.push(`今天沖${gz ? `${gz}（屬${alm.chongShengXiao}）` : `屬${alm.chongShengXiao}`}，屬${alm.chongShengXiao}的人重要的事緩一緩。`);
  }
  lines.push(...hourLines.filter((l) => l.startsWith('避開')));
  lines.push(...attention.slice(0, 2));
  return lines.slice(0, 7);
}

function attentionCard(data, ctx, TITLE) {
  const lines = attentionLines(data);
  return h(
    'section',
    { class: 'card' },
    cardHead(h, 'bell', TITLE.attention, '綜合八字、農民曆、天象與吉時'),
    h('ul', { class: 'reasons' }, lines.map((t) => h('li', { class: /避開|沖|逆行|忌|緩|最要注意/.test(t) ? 'tone-bad' : 'tone-good', text: t }))),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '遇到困難？問一卦', onclick: () => ctx.go('oracle', { panel: 'jiehuo' }) })),
  );
}

function hoursCard(data, TITLE) {
  return h(
    'section',
    { class: 'card', id: 'today-hours' },
    cardHead(h, 'clock', TITLE.hours, '點一格看那個時段適合做的事'),
    hourTimeline(data.hours, { markNow: true }),
    h('ul', { class: 'reasons' }, data.hourLines.map((t) => h('li', { class: t.startsWith('好') ? 'tone-good' : 'tone-bad', text: t }))),
  );
}

function luckCard(data, ctx, W, TITLE) {
  const { windfall, profile, person, today, signIndex } = data;
  const sides = sidesOf(windfall, signIndex !== null ? SIGNS[signIndex].name : null);
  let game = load('lottoGame', 'lotto649');
  if (!Object.hasOwn(W.GAMES, game)) game = 'lotto649';
  const num = h('b', { class: 'gold', style: { fontSize: '40px', lineHeight: '1' } });
  countUp(num, windfall.score);
  const ballsBox = h('div', { 'aria-live': 'polite' });
  const meta = h('p', { class: 'muted small' });
  const drawBalls = (random) => {
    const r = W.luckyNumbers(game, { seedKey: person ? person.id : 'guest', date: today, profile, random });
    fill(ballsBox, ballsRow(r));
    meta.textContent = `${r.game.rule}。${r.odds}。${random ? '（這組是隨機抽的）' : '（今日固定號碼）'}`;
  };
  const gameSel = h('select', { 'aria-label': '選擇彩券', onchange: (e) => { game = e.target.value; save('lottoGame', game); drawBalls(false); } }, Object.values(W.GAMES).map((g) => h('option', { value: g.id, text: g.name })));
  gameSel.value = game;
  drawBalls(false);
  return h(
    'section',
    { class: 'card feature', id: 'today-luck' },
    cardHead(h, 'coin', TITLE.luck, `財神方位：${windfall.caiPosition}`),
    h('div', { class: 'score-hero' }, h('div', { class: 'center', style: { minWidth: '92px' } }, num, h('div', { class: `fine ${LEVEL_CLASS[windfall.level] || ''}`, text: windfall.level })), h('div', {}, h('p', { class: 'summary', text: windfall.advice }), sides.length ? sidesRow(sides) : null)),
    windfall.parts.length ? h('details', { class: 'more' }, h('summary', { text: '偏財指數的依據' }), partsList(windfall.parts)) : null,
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '今日幸運號碼' }), gameSel),
    ballsBox,
    meta,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '再換一組', onclick: () => drawBalls(true) }), h('button', { type: 'button', class: 'btn ghost', text: '選號說明', onclick: () => ctx.go('oracle', { panel: 'lotto' }) })),
    h('p', { class: 'hint', text: '任何一組號碼、哪一天買，中獎的機率都一樣；幸運號碼只是好玩，不會提高中獎機率。未滿 18 歲不得購買彩券，請量力而為。' }),
  );
}

function luckyCard(data, ctx, TITLE) {
  const { lucky } = data;
  const stats = [
    lucky.color ? { v: h('span', {}, h('span', { class: 'swatch', style: { background: lucky.color.css } }), lucky.color.name), l: '幸運色' } : null,
    lucky.numbers ? { v: lucky.numbers.join('、'), l: '幸運尾數' } : null,
    { v: lucky.xi, l: '喜神方位' },
    { v: lucky.cai, l: '財神方位' },
    { v: lucky.fu, l: '福神方位' },
  ].filter(Boolean);
  return h(
    'section',
    { class: 'card', id: 'today-lucky' },
    cardHead(h, 'gem', TITLE.lucky, lucky.element ? `依你的喜用五行「${lucky.element}」` : '填生日後依你的八字推算'),
    h('div', { class: 'stat-row' }, stats.map((s) => h('div', { class: 'stat' }, h('div', { class: 'sv' }, s.v), h('div', { class: 'sl', text: s.l })))),
    h('p', { class: 'hint', text: `幸運色與尾數看你的喜用五行（依日主強弱）；方位取自當天農民曆，只管今天往哪邊走。${dirShaNote([lucky.xi, lucky.cai], data.today)}` }),
    lucky.element ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '財位與開運擺設', onclick: () => ctx.go('destiny', { tool: 'fengshui' }) })) : null,
  );
}

// 今天的瑪雅印記：今天的 KIN、今天問自己的問題、今天的圖騰落在你五大神諭的哪個位置、下次銀河生日
// （算法跟著「排盤設定」的瑪雅曆算法：13 月亮曆或傳統馬雅曆）
function mayaCard(data, ctx, TITLE) {
  const { today, person } = data;
  const count = ctx.getSettings().mayaCount;
  const dayKin = MK.kinOf(today, count);
  if (dayKin === null) return null;
  const day = MK.kinInfo(dayKin);
  const st = MT.SEAL_TEXT[day.seal.n];
  const mine = person && data.birth ? MK.mayaKin(data.birth, count) : null;
  let relation = null;
  if (mine) {
    const type = MK.dayRelation(day.kin, mine.kin);
    const ct = MT.COLOR_TEXT[mine.seal.color];
    const next = type === 'return' ? null : MK.nextKinDate(today, mine.kin, count);
    const when = next ? `${next.date.y === today.y ? '' : `${next.date.y}/`}${next.date.m}/${next.date.d}` : '';
    relation = h('div', { class: `kin-relation ${type}` },
      h('p', { text: type === 'color' ? `今天和你同屬${ct.name}家族（${ct.key}）：${MT.DAY_RELATION_TEXT.color}` : MT.DAY_RELATION_TEXT[type] }),
      h('p', { class: 'muted small', text: `你的主印記是 KIN ${mine.kin} ${mine.title}${next ? `；下次銀河生日 ${when}（還有 ${next.days} 天）` : ''}` }));
  }
  return h(
    'section',
    { class: 'card', id: 'today-maya' },
    cardHead(h, 'sparkle', TITLE.maya, `KIN ${day.kin}・${day.title}`),
    h('div', { class: 'kin-hero compact' },
      playWhenVisible(h('div', { class: 'kin-glyph' }, mayaGlyph(day.seal.n, { tone: day.tone.n, animate: true, label: `今天的圖騰與調性：${day.title}（KIN ${day.kin}）` }))),
      h('div', { class: 'kin-meta' },
        h('div', { class: 'chips' }, st.keys.map((k) => h('span', { class: 'chip', text: k }))),
        h('p', {}, h('b', { text: '今天問自己：' }), h('span', { text: MT.TONE_TEXT[day.tone.n].q })))),
    h('p', { class: 'small', text: `今天的小行動：${st.tip}` }),
    relation || h('p', { class: 'hint', text: '填生日後，會看到今天的圖騰和你的主印記是什麼關係。' }),
    mine ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '看我的瑪雅曆', onclick: () => ctx.go('destiny', { tool: 'maya' }) })) : null,
  );
}

function upcomingCard(data, ctx, TITLE) {
  const items = data.items.slice(0, 5);
  return h(
    'section',
    { class: 'card' },
    cardHead(h, 'calendar', TITLE.soon, '未來 30 天：天象、流月與你的沖合'),
    items.length
      ? timelineList(items)
      : h('p', { class: 'muted', text: '最近沒有特別需要注意的天象或沖煞。' }),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '看全部提醒與擇日', onclick: () => ctx.go('fortune') })),
  );
}
