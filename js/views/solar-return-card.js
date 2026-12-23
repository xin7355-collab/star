// 運勢 → 今年：太陽回歸盤卡（七大系統工作包 8）。
// 判斷全在 core/solar-return.js（純函式、有單元測試）；這裡只做三件事：選這一次或下一次、選回歸盤的地點
// （存在這支手機，交叉分析的「一年」也用同一個）、畫出來。只在選「今年」時才載入，不算進首次開啟的下載量。

import { h, fill, segmented } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { PLACE_GROUPS } from '../core/places.js';
import { SIGNS, formatDegree, signOfLongitude } from '../core/zodiac.js';
import { zoneToday, formatZoneTime, wallFields } from '../core/tz.js';
import { returnYear, buildSolarReturn, srPoints, srNote, srPlaceFor } from '../core/solar-return.js';
import { lifeAt } from '../core/age.js';
import { SR_BASIS, SR_PLACE_NOTE } from '../core/solar-return-texts.js';

const TONE = { good: 'tone-good', bad: 'tone-bad', info: 'tone-info' };
const ymd = (d) => `${d.y}/${d.m}/${d.d}`;
const md = (d) => `${d.m}/${d.d}`;

/** 手機裡存的回歸盤地點 {人的代號: 地點代號}；被改壞（不是物件）就當沒存過 */
function savedPlaces() {
  const v = load('srPlaces', {});
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

function planetLine(b) {
  const sign = b.options ? `${SIGNS[b.options[0]].name}或${SIGNS[b.options[1]].name}（看出生的時刻）` : `${SIGNS[b.sign].name} ${formatDegree(b.lon)}`;
  return `${b.name}：${sign}${b.house ? `・第 ${b.house} 宮` : ''}${b.retrograde ? '・逆行' : ''}`;
}

/**
 * 把回歸盤畫進 body（卡片的標題由 span-panel.js 先畫好，載入這個模組時使用者已經看到是哪張卡）。
 * @param {HTMLElement} body
 * @param {{person:object, input:object, natal:object}} o input 是 ctx.inputOf(person)，natal 是 ctx.getNatal()
 */
export function fillSolarReturn(body, { person, input, natal }) {
  const timed = natal.mode === 'timed';
  let which = 'this';
  const result = h('div', { class: 'sr-result', 'aria-live': 'polite' });
  const controls = [
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '看哪一次' }),
      segmented({ name: 'sr-which', label: '看哪一次回歸', value: which, options: [{ value: 'this', label: '這一次' }, { value: 'next', label: '下一次' }], onChange: (v) => { which = v; draw(); } })),
  ];
  // 沒有出生時間排不出上升和宮位，換地點不會有差別，就不放地點選單
  if (timed) {
    const sel = h('select', {
      id: 'sr-place',
      'aria-label': '回歸盤地點',
      onchange: (e) => {
        const all = { ...savedPlaces() };
        if (e.target.value) all[person.id] = e.target.value;
        else delete all[person.id];
        save('srPlaces', all);
        draw();
      },
    },
    h('option', { value: '', text: input.place ? `出生地（${input.place.name}）` : '出生地（沒填，請選一個地方）' }),
    ...PLACE_GROUPS.map((g) => h('optgroup', { label: g.label }, ...g.places.map((p) => h('option', { value: p.id, text: p.name })))));
    const now = srPlaceFor(input, savedPlaces()[person.id]);
    sel.value = now && now.id !== 'birth' ? now.id : '';
    controls.push(h('div', { class: 'field' }, h('span', { class: 'field-label', text: '回歸盤地點' }), sel));
  }

  function draw() {
    try {
      const place = srPlaceFor(input, savedPlaces()[person.id]);
      const tz = (place && place.tz) || natal.tz;
      const cur = returnYear(natal, zoneToday(tz), tz);
      const sr = buildSolarReturn(natal, { year: which === 'next' ? cur.year + 1 : cur.year, tz, place, timeGuess: !!input.timeGuess });
      const where = place ? `${place.name}當地時間` : '出生地的時間';
      const at = sr.window
        ? `回歸時刻：大約 ${ymd(sr.from)}，前後可能差半天（${md(wallFields(sr.window.fromUtc, tz))} ${formatZoneTime(sr.window.fromUtc, tz)}～${md(wallFields(sr.window.toUtc, tz))} ${formatZoneTime(sr.window.toUtc, tz)}，${where}）`
        : `回歸時刻：${ymd(sr.local)} ${formatZoneTime(sr.utcMs, tz)}（${where}）`;
      // 看孩子、長輩照回歸那一年的年紀講（「這一次」「下一次」各算各的：17 歲的人看下一次就照大人講）
      const pts = srPoints(sr, lifeAt(input.date.y, sr.year));
      const note = srNote(sr);
      fill(result,
        h('p', { class: 'sr-moment', text: at }),
        h('p', { class: 'muted small', text: `這一年：${ymd(sr.from)}～${ymd(sr.to)}（到下一次回歸的前一天）` }),
        note ? h('p', { class: 'hint', text: note }) : null,
        pts.length ? h('ul', { class: 'reasons sr-points' }, pts.map((p) => h('li', { class: TONE[p.tone] }, h('b', { text: p.title }), h('div', { text: p.text })))) : null,
        h('details', { class: 'more' }, h('summary', { text: '完整的回歸盤（10 顆行星）' }),
          sr.angles ? h('p', { text: `上升：${SIGNS[sr.rising].name} ${formatDegree(sr.angles.ASC)}・天頂：${SIGNS[signOfLongitude(sr.angles.MC)].name} ${formatDegree(sr.angles.MC)}` }) : null,
          h('ul', { class: 'plain sr-chart' }, Object.values(sr.positions).map((b) => h('li', { text: planetLine(b) })))),
        h('details', { class: 'more' }, h('summary', { text: '回歸盤是什麼？地點選哪一個？' }),
          h('p', { text: SR_BASIS }),
          h('p', { class: 'hint', text: SR_PLACE_NOTE })),
      );
    } catch (err) {
      // 程式已經載到、算到一半出錯：是程式的問題，照實寫出來，換個地點或下次重開還能用
      fill(result, h('p', { class: 'warn', text: `回歸盤這次算不出來（${err && err.message ? err.message : '原因不明'}）。換個地點或重新開啟 App 試試；一直出現請截圖回報。` }));
    }
  }

  fill(body, ...controls, result);
  draw();
}
