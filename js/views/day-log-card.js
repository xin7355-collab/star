// 準度紀錄的畫面：運勢問一句「昨天過得怎麼樣」（askCard）、「我的 → 準度紀錄」（logBody）。規則在 core/day-log.js。
// 只問「我」：順不順是自己過的感覺，替家人回答等於用猜的，對照出來的結果不能信。

import { h, fill } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { failureText, STALE_TEXT } from '../ui/stale-module.js';
import { RATINGS, NEED_DAYS, ratingLabel, askedDay, logKey, cleanLog, rate, entriesOf, dropPerson } from '../core/day-log.js';

const WEEK = '日一二三四五六';
const dayText = (d) => `${d.m}/${d.d}（${WEEK[new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCDay()]}）`;
const readLog = () => cleanLog(load('dayLog')) || {};
const NOT_SAVED = '沒有存成功：手機儲存空間不足，或瀏覽器不讓 App 存資料。先到「我的 → 備份與隱私」匯出備份，清出空間再按一次。';

const progressText = (n) => (n < NEED_DAYS ? `已經記 ${n} 天，滿 ${NEED_DAYS} 天開始對照。` : `已經記 ${n} 天。`);

// 運勢那張卡現在的畫法：在「我的」改了昨天那筆、整份刪掉，運勢的卡要跟著變，不然兩頁寫的不一樣
let syncAsk = () => {};

/** 三顆按鈕，按了就存；存不進去要講，不能只變顏色 */
function rater({ date, person, value, onSaved }) {
  const note = h('p', { class: 'warn', role: 'alert', hidden: true, text: NOT_SAVED });
  const pick = (v) => {
    // 按下去才讀手機上的紀錄：卡片開著的時候，備份可能剛匯入別天的紀錄
    if (!save('dayLog', rate(readLog(), date, person.id, v))) {
      note.hidden = false;
      return;
    }
    onSaved(v);
  };
  return h('div', {},
    h('div', { class: 'actions fit', role: 'group', 'aria-label': `${dayText(date)}過得怎麼樣` },
      RATINGS.map((r) => h('button', { type: 'button', class: 'btn', 'aria-pressed': value === undefined ? null : String(r.v === value), text: r.label, onclick: () => pick(r.v) }))),
    note);
}

/**
 * 運勢的問題卡：昨天過得怎麼樣。看的不是「我」、昨天記過了就不問（回傳 null）。
 * 不寫昨天 App 說了什麼：看到答案才打分數，分數會往答案靠。
 */
export function askCard({ person, today }) {
  if (!person || !person.self) return null;
  const date = askedDay(today);
  if (readLog()[logKey(date, person.id)] !== undefined) return null;
  const body = h('div', { role: 'status' });
  const ask = () => fill(body,
    h('p', { class: 'hint', text: `${dayText(date)}那一天。記滿 ${NEED_DAYS} 天，就能對照 App 說得準不準；只存在這支手機。` }),
    rater({ date, person, value: readLog()[logKey(date, person.id)], onSaved: done }));
  const again = h('button', { type: 'button', class: 'link', text: '按錯了，改一下', onclick: () => { ask(); body.querySelector('button').focus({ preventScroll: true }); } });
  const saved = (v) => {
    const n = entriesOf(readLog(), person.id).length;
    fill(body, h('p', { text: `記好了：昨天「${ratingLabel(v)}」。${progressText(n)}${n < NEED_DAYS ? '' : '對照結果在「我的 → 準度紀錄」。'}` }), again);
  };
  function done(v) {
    saved(v);
    again.focus({ preventScroll: true });
  }
  syncAsk = () => {
    const v = readLog()[logKey(date, person.id)];
    if (v === undefined) ask();
    else saved(v);
  };
  ask();
  return h('section', { class: 'card', id: 'today-log' }, h('h2', { text: '昨天過得怎麼樣？' }), body);
}

/** 「我的 → 準度紀錄」裡面：記了幾天、三種各幾天、滿 30 天的對照結果、昨天那筆可以改、整份刪掉 */
export function logBody(box, { ctx, person, today }) {
  const changed = () => { draw(); syncAsk(); };
  const draw = () => {
    const list = entriesOf(readLog(), person.id);
    const date = askedDay(today);
    const value = readLog()[logKey(date, person.id)];
    const stuck = h('p', { class: 'warn', role: 'alert', hidden: true, text: '沒有刪掉：瀏覽器不讓 App 改這支手機上的資料。關掉無痕模式、重新打開 App 再試一次。' });
    const drop = () => {
      if (!window.confirm(`準度紀錄 ${list.length} 天都會刪掉，無法復原（除非你有備份檔），確定？`)) return;
      if (save('dayLog', dropPerson(readLog(), person.id))) changed();
      else stuck.hidden = false;
    };
    const result = list.length < NEED_DAYS ? null : h('div', { id: 'log-check' });
    fill(box,
      h('p', { text: '每天在「運勢」記一次昨天過得順不順，再拿來對照 App 說的順、平、守。只存日期和你按的那一個，只存在這支手機；匯出備份檔會一起帶走。' }),
      h('p', {}, h('b', { text: progressText(list.length) }), list.length ? ` ${RATINGS.map((r) => `${r.label} ${list.filter((e) => e.v === r.v).length} 天`).join('、')}。` : ''),
      result || h('p', { class: 'hint', text: `${NEED_DAYS} 天只看得出很明顯的差別，一般要三個月上下；看不出來也會照實寫。` }),
      h('h3', { text: `昨天 ${dayText(date)}` }),
      rater({ date, person, value, onSaved: changed }),
      list.length ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'link danger', text: '刪掉準度紀錄', onclick: drop })) : null,
      stuck,
    );
    // 對照要算一千多天的答案：滿 30 天才載入
    if (result) {
      import('./day-check-card.js').then((m) => m.checkBlock(result, { ctx, person, today, entries: list })).catch((err) => {
        const text = failureText(err, '對照這次沒有打開：收起「準度紀錄」再打開一次；你的紀錄都還在。', { net: STALE_TEXT.fetch });
        if (text) fill(result, h('p', { class: 'warn', text }));
      });
    }
  };
  draw();
}
