// 運勢「今天」裡「看推算過程」的卡：各系統怎麼看、老師怎麼看今天、吉時表、偏財與幸運號碼、幸運小物、瑪雅印記、行運。
// 第一次打開摺疊才下載（ui/fold.js 的 lazyFold）：老師卡元件、吉時條、彩球、瑪雅圖騰平常用不到（老師的結論在外面的「老師說今天」），
// 不必每次打開 App 都下載。卡上的資料在 day-panel.js 算好傳進來：「老師說今天」也要用，算一次就好。
// 看後面幾天時，這裡寫死的「今天」也要換（d.say）；資料裡的字 day-panel.js 已經換好。

import { h, fill } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { countUp, playWhenVisible } from '../ui/motion.js';
import { hourTimeline, ballsRow, sidesRow } from '../ui/widgets.js';
import { partsList } from '../ui/parts.js';
import { masterCard } from '../ui/master.js';
import { sidesCard, transitCard, aiCard } from './process-cards.js';
import { GAMES, luckyNumbers, personalDayNumber, windfallSides } from '../core/windfall.js';
import { dayNumberText } from '../core/timing-life.js';
import * as MK from '../core/maya-kin.js';
import * as MT from '../core/maya-texts.js';
import { dirShaNote } from '../core/year-sha.js';
import { lifeAt } from '../core/age.js';
import { isGood, isBad } from '../core/levels.js';
import { basisText } from '../core/sources.js';
import { dayBasis } from '../core/master-basis.js';
import { mayaGlyph } from '../ui/maya-glyphs.js';

const WINDFALL_LV = { 偏財旺: 'lv-high', 小有偏財: 'lv-high', 平穩: 'lv-flat', 保守為宜: 'lv-low' };

/**
 * 推算過程的卡（照畫面順序，沒有資料的不列）：給函式，一張算不出來時其他張照常（ui/fold.js 的 lazyFold）
 * @param {object} d day-panel.js 算好的那一天（verdict、factors、master、hours、windfall、lucky…、TITLE 卡名、say 換「這天」）
 */
export function processCards(d, ctx) {
  const { name, natal, date, birth } = d;
  return [
    // 有生日才有等級可以解釋；沒填生日只看吉時、幸運小物
    d.master && (() => daySides(d, ctx)),
    d.master && (() => masterOfDay(d, ctx)),
    () => hoursCard(d),
    d.windfall && (() => luckCard(d, ctx)),
    () => luckyCard(d, ctx),
    () => mayaCard(d, ctx),
    natal && (() => transitCard({ who: name, natal, unit: 'day', from: date, to: date, when: d.say('今天'), life: lifeAt(birth.y, date.y) })),
    d.now && (() => aiCard('today', d.signIndex)),
  ];
}

function daySides(d, ctx) {
  const { factors: f, alm, birth, date } = d;
  const minor = f.warnings.filter((w) => !w.score).map((w) => w.title);
  const n = personalDayNumber(birth, date);
  return sidesCard({
    verdict: d.verdict,
    extra: [
      minor.length ? { system: '八字', text: `另外有${minor.join('、')}：只提醒，不算方向。` } : null,
      { system: '生命靈數', text: `流日數 ${n}：${dayNumberText(n, lifeAt(birth.y, date.y))}。只當參考，不影響等級。` },
      { system: '農民曆', text: `${f.black ? '黑道' : '黃道'}日（${f.tianShen}）${alm.yi.length ? `；宜${alm.yi.slice(0, 5).join('、')}` : ''}${alm.ji.length ? `；忌${alm.ji.slice(0, 4).join('、')}` : ''}。大家都一樣，不影響等級。` },
    ],
    links: [
      h('button', { type: 'button', class: 'btn', text: '各系統逐項對照', onclick: () => ctx.go('destiny', { tool: 'cross' }) }),
      h('button', { type: 'button', class: 'btn', text: '遇到困難？問一卦', onclick: () => ctx.go('oracle', { panel: 'jiehuo' }) }),
    ],
  });
}

function masterOfDay(d, ctx) {
  const m = d.master;
  return masterCard({
    title: d.TITLE.master,
    sub: d.say('今天哪裡順、哪裡卡，卡的地方怎麼化解'),
    badge: { text: m.badge, cls: isGood(m.badge) ? 'good' : isBad(m.badge) ? 'danger' : 'alt' },
    verdict: m.verdict,
    points: m.points,
    why: m.why,
    remedies: m.remedies,
    boosts: m.boosts,
    combos: m.combos,
    basis: basisText(dayBasis({ systems: d.verdict.sides.map((s) => s.system), noHour: !d.input.time }), ctx.getSettings()),
    onGo: (view, opts) => ctx.go(view, opts),
    span: false,
  });
}

function hoursCard(d) {
  return h('section', { class: 'card', id: 'today-hours' },
    cardHead(h, 'clock', d.TITLE.hours, '點一格看那個時段適合做的事'),
    hourTimeline(d.hours, { markNow: d.now }),
    h('ul', { class: 'reasons' }, d.hourLines.map((t) => h('li', { class: t.startsWith('好') ? 'tone-good' : 'tone-bad', text: t }))));
}

function luckCard(d, ctx) {
  const { windfall, profile, person, date } = d;
  let game = load('lottoGame', 'lotto649');
  if (!Object.hasOwn(GAMES, game)) game = 'lotto649';
  const num = h('b', { class: 'gold', style: { fontSize: '40px', lineHeight: '1' } });
  countUp(num, windfall.score);
  const ballsBox = h('div', { 'aria-live': 'polite' });
  const meta = h('p', { class: 'muted small' });
  const drawBalls = (random) => {
    const r = luckyNumbers(game, { seedKey: person ? person.id : 'guest', date, profile, random });
    fill(ballsBox, ballsRow(r));
    meta.textContent = `${r.game.rule}。${r.odds}。${random ? '（這組是隨機抽的）' : d.say('（今日固定號碼）')}`;
  };
  const gameSel = h('select', { 'aria-label': '選擇彩券', onchange: (e) => { game = e.target.value; save('lottoGame', game); drawBalls(false); } }, Object.values(GAMES).map((g) => h('option', { value: g.id, text: g.name })));
  gameSel.value = game;
  drawBalls(false);
  return h('section', { class: 'card feature', id: 'today-luck' },
    cardHead(h, 'coin', d.TITLE.luck, `財神方位：${windfall.caiPosition}`),
    h('div', { class: 'score-hero' }, h('div', { class: 'center', style: { minWidth: '92px' } }, num, h('div', { class: `fine ${WINDFALL_LV[windfall.level] || ''}`, text: windfall.level })),
      h('div', {}, h('p', { class: 'summary', text: windfall.advice }), sidesRow(windfallSides(windfall)))),
    windfall.parts.length ? h('details', { class: 'more' }, h('summary', { text: '偏財指數的依據' }), partsList(windfall.parts)) : null,
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: d.say('今日幸運號碼') }), gameSel),
    ballsBox,
    meta,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '再換一組', onclick: () => drawBalls(true) }), h('button', { type: 'button', class: 'btn ghost', text: '選號說明', onclick: () => ctx.go('oracle', { panel: 'lotto' }) })),
    h('p', { class: 'hint', text: '任何一組號碼、哪一天買，中獎的機率都一樣；幸運號碼只是好玩，不會提高中獎機率。未滿 18 歲不得購買彩券，請量力而為。' }));
}

function luckyCard(d, ctx) {
  const { lucky } = d;
  const stats = [
    lucky.color ? { v: h('span', {}, h('span', { class: 'swatch', style: { background: lucky.color.css } }), lucky.color.name), l: '幸運色' } : null,
    lucky.numbers ? { v: lucky.numbers.join('、'), l: '幸運尾數' } : null,
    { v: lucky.xi, l: '喜神方位' },
    { v: lucky.cai, l: '財神方位' },
    { v: lucky.fu, l: '福神方位' },
  ].filter(Boolean);
  return h('section', { class: 'card', id: 'today-lucky' },
    cardHead(h, 'gem', d.TITLE.lucky, lucky.element ? `依你的喜用五行「${lucky.element}」` : '填生日後依你的八字推算'),
    h('div', { class: 'stat-row' }, stats.map((s) => h('div', { class: 'stat' }, h('div', { class: 'sv' }, s.v), h('div', { class: 'sl', text: s.l })))),
    h('p', { class: 'hint', text: `幸運色與尾數看你的喜用五行（依日主強弱）；方位取自當天農民曆，只管${d.say('今天')}往哪邊走。${dirShaNote([lucky.xi, lucky.cai], d.date)}` }),
    lucky.element ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '財位與開運擺設', onclick: () => ctx.go('destiny', { tool: 'fengshui' }) })) : null);
}

// 瑪雅印記：這一天的 KIN、問自己的問題、圖騰落在自己五大神諭的哪個位置、下次銀河生日
// （算法跟著「排盤設定」的瑪雅曆算法：13 月亮曆或傳統馬雅曆）
function mayaCard(d, ctx) {
  const { say, today } = d;
  const count = ctx.getSettings().mayaCount;
  const dayKin = MK.kinOf(d.date, count);
  if (dayKin === null) return null;
  const day = MK.kinInfo(dayKin);
  const st = MT.SEAL_TEXT[day.seal.n];
  const mine = d.birth ? MK.mayaKin(d.birth, count) : null;
  // 學齡前：今天的圖騰講大人可以陪著做什麼，不叫孩子「問自己」
  const tot = !!d.birth && lifeAt(d.birth.y, d.date.y) === 'tot';
  let relation = null;
  if (mine) {
    const type = MK.dayRelation(day.kin, mine.kin);
    const ct = MT.COLOR_TEXT[mine.seal.color];
    // 下次銀河生日從真正的今天數：看後天那格也是「離現在還有幾天」
    const next = type === 'return' ? null : MK.nextKinDate(today, mine.kin, count);
    const when = next ? `${next.date.y === today.y ? '' : `${next.date.y}/`}${next.date.m}/${next.date.d}` : '';
    relation = h('div', { class: `kin-relation ${type}` },
      h('p', { text: say(type === 'color' ? `今天和你同屬${ct.name}家族（${ct.key}）：${MT.DAY_RELATION_TEXT.color}` : MT.DAY_RELATION_TEXT[type]) }),
      h('p', { class: 'muted small', text: `你的主印記是 KIN ${mine.kin} ${mine.title}${next ? `；下次銀河生日 ${when}（還有 ${next.days} 天）` : ''}` }));
  }
  return h('section', { class: 'card', id: 'today-maya' },
    cardHead(h, 'sparkle', d.TITLE.maya, `KIN ${day.kin}・${day.title}`),
    h('div', { class: 'kin-hero compact' },
      playWhenVisible(h('div', { class: 'kin-glyph' }, mayaGlyph(day.seal.n, { tone: day.tone.n, animate: true, label: `${say('今天')}的圖騰與調性：${day.title}（KIN ${day.kin}）` }))),
      h('div', { class: 'kin-meta' },
        h('div', { class: 'chips' }, st.keys.map((k) => h('span', { class: 'chip', text: k }))),
        h('p', {}, h('b', { text: say(tot ? '今天的問題：' : '今天問自己：') }), h('span', { text: say(MT.TONE_TEXT[day.tone.n].q) })))),
    h('p', { class: 'small', text: say(`今天的小行動：${tot ? `${MT.SEAL_TOT[day.seal.n].practice}。` : st.tip}`) }),
    relation || h('p', { class: 'hint', text: '填生日後，會看到今天的圖騰和你的主印記是什麼關係。' }),
    mine ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '看我的瑪雅曆', onclick: () => ctx.go('destiny', { tool: 'maya' }) })) : null);
}
