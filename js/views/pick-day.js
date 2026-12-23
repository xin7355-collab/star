// 運勢的「挑日子」：想做的事挑哪天、近期提醒、農民曆與時辰吉凶。打開那一條才下載、才做卡，都從今天算起，不跟著上面的時間列變。
// 2026-12-22 從「時運」頁搬過來，今日的「近期重點」（30 天）和時運的「近期提醒」（45 天）合成一份。
// 三張卡各畫各的：換想做的事、翻前一天後一天，只重畫那一張；一張算不出來，另外兩張照常。

import { h, fill, scoreClass } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { hourTimeline, timelineList, heatGrid } from '../ui/widgets.js';
import { cardFailure } from '../ui/fold.js';
import { addDays } from '../core/date.js';
import { lifeAt } from '../core/age.js';
import { almanac, folkZodiac } from '../core/calendar.js';
import { hourGuide, upcoming } from '../core/timing.js';
import { ACTIVITIES, FIXED_DATE_FIX, chooseDays } from '../core/choose-days.js';
import { activitiesFor, fixedDateFor, hoursFor, itemsFor } from '../core/timing-life.js';

const DAYS = 30;
const SOON = 45;
const SOON_SHOWN = 6;

/** @param base 和 dayPanel 同一份（day-panel.js）；沒填生日也看得到農民曆和大家都一樣的好日子 */
export function pickDayCards(base) {
  return [
    card('choose-day', 'calendar', '想做的事挑哪天', `未來 ${DAYS} 天，越綠越適合`, (body) => chooseBody(body, base)),
    card('reminders', 'bell', '近期提醒', `未來 ${SOON} 天：天象、換流月、沖到你的日子`, (body) => remindBody(body, base)),
    card('almanac', 'book', '農民曆與時辰吉凶', '宜忌、沖煞、這天幾點做什麼', (body) => almanacBody(body, base, 0), 'almanac'),
  ];
}

function card(id, icon, title, sub, draw, cls = '') {
  const body = h('div');
  try {
    draw(body);
  } catch (err) {
    fill(body, h('p', { class: 'warn', text: cardFailure(err, title) }));
  }
  return h('section', { class: `card ${cls}`.trim(), id }, cardHead(h, icon, title, sub), body);
}

function chooseBody(body, { person, input, bazi, natal, today }) {
  // 選項照查看的人的年紀給（孩子沒有投資、簽約、面試、約會，長輩沒有面試、約會）。
  // 存的那一項這個年紀沒有時先顯示第一項，不改存的值：看完孩子換回自己，還是自己上次選的
  const life = lifeAt(input ? input.date.y : null, today.y);
  const acts = activitiesFor(ACTIVITIES, life);
  const saved = load('pickActivity', 'money');
  const act = acts.some((a) => a.id === saved) ? saved : acts[0].id;
  const sel = h('select', { 'aria-label': '想做的事', onchange: (e) => { save('pickActivity', e.target.value); draw(e.target.value); } }, acts.map((a) => h('option', { value: a.id, text: a.label })));
  sel.value = act;
  const result = h('div');
  const fix = fixedDateFor(FIXED_DATE_FIX, life);
  const draw = (id) => {
    const r = chooseDays(id, { from: today, days: DAYS, bazi, natal, gender: person ? person.gender : null });
    const detail = h('div', { class: 'hour-detail', 'aria-live': 'polite' }, h('p', { class: 'muted small', text: '點日期看理由。' }));
    const show = (d) => fill(detail,
      h('h3', { text: `${d.label}・${d.ganzhi}日・${d.score} 分` }),
      h('ul', { class: 'reasons' }, d.reasons.map((x) => h('li', { class: `tone-${x.tone}`, text: x.text }))));
    // 沒列進推薦的天數講清楚，不要默默少掉
    const left = [
      r.excluded ? `${r.excluded} 天是歲破、月破或四離四絕日，傳統上不用來辦這件事` : '',
      r.guarded ? `${r.guarded} 天是你自己要守的日子` : '',
    ].filter(Boolean);
    fill(result,
      h('h3', { text: '最適合的日子' }),
      r.best.length
        ? h('ol', { class: 'pairs' }, r.best.map((d) => h('li', { class: scoreClass(d.score) }, h('span', { text: `${d.label}・${d.reasons.filter((x) => x.tone === 'good').map((x) => x.text).slice(0, 2).join('、') || '沒有特別加分'}` }), h('b', { text: String(d.score) }))))
        : h('p', { text: `這 ${DAYS} 天沒有適合推薦的日子。日子不能等的話，看下面「${fix.title}」。` }),
      left.length ? h('p', { class: 'muted small', text: `${DAYS} 天裡有 ${left.join('，')}，沒有列進推薦（格子點開可以看原因）。` }) : null,
      heatGrid(r.days, show),
      detail);
  };
  draw(act);
  fill(body,
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '想做的事' }), sel),
    result,
    // 日子不能挑的時候（開刀、考試、對方指定的日子）也要有做法，不能只說「能改期就改期」
    h('details', { class: 'more' }, h('summary', { text: fix.title }), h('ol', { class: 'plan' }, fix.steps.map((t) => h('li', { text: t })))),
    h('p', { class: 'hint', text: '分數＝農民曆宜忌＋這天和你八字的沖合、十神＋你這一天的等級（和上面 7 格同一份）；歲破、月破、四離四絕日另外排除或扣分，你要守的日子不推薦。同分時取日期較早的。傳統與占星的推算規則，重要的事仍以實際狀況為準。' }));
}

function remindBody(body, { input, bazi, today, signIndex }) {
  // 孩子、長輩照那一則的年份的年紀講（不寫投資理財、伴侶合作、簽約）
  const items = itemsFor(upcoming({ from: today, days: SOON, bazi, birth: input ? input.date : null, signIndex }), input ? input.date.y : null);
  const draw = (all) => fill(body,
    items.length ? timelineList(all ? items : items.slice(0, SOON_SHOWN), { withBasis: true }) : h('p', { class: 'muted', text: '最近沒有特別需要注意的天象或沖煞。' }),
    items.length > SOON_SHOWN ? h('button', { type: 'button', class: 'link', text: all ? '收起' : `顯示全部 ${items.length} 則`, onclick: () => { draw(!all); body.querySelector('button.link').focus({ preventScroll: true }); } }) : null,
    bazi ? null : h('p', { class: 'hint', text: '填上生日後，會加入換流月對你的意義與沖到你生肖的日子。' }));
  draw(false);
}

/** @param {number} off 看第幾天（0 是今天，-1 是昨天） */
function almanacBody(body, base, off) {
  const { person, input, bazi, natal, today } = base;
  const day = addDays(today, off);
  const a = almanac(day);
  // 時辰的「適合做什麼」照查看的人那一天的年紀講（孩子不寫談錢、簽約）；上面的宜忌是農民曆原文，不換
  const hours = hoursFor(hourGuide(day, bazi), lifeAt(input ? input.date.y : null, day.y));
  const zodiac = natal ? folkZodiac(natal.date).name : null;
  const go = (to, label) => {
    almanacBody(body, base, to);
    // 按過的鈕換了一顆新的：焦點接回同一顆，鍵盤才能連著往後翻
    (body.querySelector(`[aria-label="${label}"]`) || body.querySelector('button')).focus({ preventScroll: true });
  };
  const more = [
    `干支：${a.ganzhi.year}年 ${a.ganzhi.month}月 ${a.ganzhi.day}日`,
    a.jiShen.length && `吉神宜趨：${a.jiShen.join('、')}`,
    a.xiongSha.length && `凶煞宜忌：${a.xiongSha.join('、')}`,
    `胎神占方：${a.tai}（家有孕婦，這個位置不要搬動、釘釘子）`,
    `二十八宿：${a.xiu}`,
    `物候：${a.wuhou}${a.season.length ? `・${a.season.join('・')}` : ''}`,
    a.nextJieQi && `下一個節氣：${a.nextJieQi.name}（${a.nextJieQi.date.m}/${a.nextJieQi.date.d}）`,
    `喜神${a.positions.xi}・財神${a.positions.cai}・福神${a.positions.fu}`,
    `值星：${a.zhiXing}・值神：${a.tianShen}`,
    `彭祖百忌：${a.pengzu.join('；')}`,
    `今年農民曆：${a.yearItems.join('・')}`,
  ].filter(Boolean);
  fill(body,
    h('div', { class: 'almanac-head' },
      h('button', { type: 'button', class: 'link', 'aria-label': '前一天', text: '‹ 前一天', onclick: () => go(off - 1, '前一天') }),
      h('div', { class: 'center' }, h('b', { text: `${a.solar.m}/${a.solar.d}（${a.weekday}）` }), h('div', { class: 'muted fine', text: `${a.lunarText}・${a.ganzhi.day}日` })),
      h('button', { type: 'button', class: 'link', 'aria-label': '後一天', text: '後一天 ›', onclick: () => go(off + 1, '後一天') })),
    off ? h('div', { class: 'center' }, h('button', { type: 'button', class: 'link', text: '回到今天', onclick: () => go(0, '後一天') })) : null,
    a.festivals.length || a.jieqi ? h('p', { class: 'center festival', text: [a.jieqi, ...a.festivals].filter(Boolean).join('・') }) : null,
    zodiac && a.chongShengXiao === zodiac ? h('p', { class: 'warn', text: `這天沖${zodiac}，${person.self ? '你' : person.name}屬${zodiac}，重要的事多留意、保持低調。` }) : null,
    chipRow('宜', a.yi, 'yi'),
    chipRow('忌', a.ji, 'ji'),
    h('p', { text: `沖煞：沖${a.chong}・煞${a.sha}` }),
    h('h3', { text: '時辰吉凶：這天幾點做什麼' }),
    hourTimeline(hours, { markNow: !off }),
    h('details', { class: 'more' }, h('summary', { text: '更多（吉神凶煞、胎神、星宿、節氣、方位、彭祖百忌）' }),
      h('ul', { class: 'plain' }, more.map((text) => h('li', { text }))),
      h('p', { class: 'hint', text: '資料由 lunar-typescript 依傳統曆法推算，與各家農民曆可能略有出入，僅供參考。' })));
}

const chipRow = (label, items, cls) => h('div', { class: `chip-row ${cls}` }, h('b', { class: 'chip-label', text: label }), items.length ? items.map((t) => h('span', { class: 'chip', text: t })) : h('span', { class: 'muted', text: '—' }));
