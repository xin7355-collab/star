// 命盤分頁的「排盤設定」面板：七項設定、每一項底下寫名單上誰會不一樣，最上面寫哪幾項改過、可以一次改回預設。
// 選項與預設值在 core/schools.js，誰會不一樣在 core/chart-settings.js。

import { impactOf, settingNotes } from '../core/chart-settings.js';
import { CHART_SETTINGS, changedSettings, changedText, defaultsOf, resettable, valuesOf } from '../core/schools.js';
import { h, segmented } from '../ui/dom.js';

// 人 → 會受哪幾項影響。只看出生資料、和現在選哪一種無關：切一個選項整頁重畫，名單沒改就不重排一次每個人的八字
const seen = new WeakMap();
// 「進階」打開過就留著：在裡面切回預設後整頁重畫，收起來的話剛按的那一排會從手指底下消失
let advancedOpen = false;

/**
 * @param {object} ctx App 共用的函式（getSettings、saveSettings、inputOf、nameOf、toast）
 * @param {{p:object, people:object[], open:boolean, onToggle:(open:boolean)=>void}} o p：正在看的人
 */
export function settingsPanel(ctx, { p, people, open, onToggle }) {
  const settings = ctx.getSettings();
  const impacts = people.map((x) => {
    if (!seen.has(x)) seen.set(x, impactOf({ name: '', input: ctx.inputOf(x), birthOrder: x.birthOrder }));
    return { ...seen.get(x), name: ctx.nameOf(x) };
  });
  const notes = settingNotes(impacts, { viewing: ctx.nameOf(p) });
  const changed = changedSettings(settings);
  const fix = resettable(settings);

  const row = (it) => [
    h('p', { class: 'field-label', text: it.ask }),
    segmented({ name: it.name, label: it.ask, value: String(settings[it.key]), options: it.options, onChange: (v) => ctx.saveSettings({ [it.key]: it.number ? Number(v) : v }) }),
    h('p', { class: 'hint' }, notes[it.key].who ? h('b', { text: notes[it.key].who }) : null, notes[it.key].text),
  ];
  const reset = () => {
    const before = valuesOf(settings, fix);
    ctx.saveSettings(defaultsOf(fix));
    ctx.toast(`已改回預設：${fix.map((it) => it.short).join('、')}。`, [['復原', () => ctx.saveSettings(before)], ['好', null]]);
  };
  const advanced = CHART_SETTINGS.filter((it) => it.advanced);
  // 用得到（名單上有人填出生順序）或已經改過才自己打開：平常這兩項只會讓人多猜兩題
  const showAdvanced = advancedOpen || advanced.some((it) => notes[it.key].who || changed.includes(it));

  return h(
    'details',
    { class: 'more', id: 'chart-settings', open, ontoggle: (e) => onToggle(e.target.open) },
    h('summary', { text: `排盤設定（${changed.length ? `${changed.length} 項改過` : '都是預設'}）` }),
    h('p', { id: 'chart-settings-now', text: changed.length
      ? `和預設不同的有 ${changed.length} 項：${changedText(settings)}。預設是多數老師和排盤軟體的排法，看不懂就用預設。`
      : '七項都是預設，也就是多數老師和排盤軟體的排法。看不懂就不用動。' }),
    fix.length ? h('button', { type: 'button', class: 'btn small', id: 'chart-settings-reset', text: fix.length === changed.length ? `${fix.length} 項全部改回預設` : `其他 ${fix.length} 項改回預設（生肖不動）`, onclick: reset }) : null,
    CHART_SETTINGS.filter((it) => !it.advanced).map(row),
    h('details', { class: 'more', id: 'chart-settings-advanced', open: showAdvanced, ontoggle: (e) => { advancedOpen = e.target.open; } },
      h('summary', { text: `進階：${advanced.map((it) => it.short).join('、')}（一般用不到）` }),
      advanced.map(row)),
    h('p', { class: 'muted small', text: '沒有哪一派被證明比較準：切換是為了看懂不同老師為什麼說法不同，不是挑一個說中自己想聽的。' }),
  );
}
