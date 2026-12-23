// 準度紀錄的對照結果（「我的 → 準度紀錄」裡面，滿 30 天才載入）：App 說順、說守的日子，你過得怎麼樣；是不是碰巧。
// 計算在 core/day-check.js。看不出來就寫看不出來，不挑好聽的講；八字、占星各列一行，不排誰比較準。

import { h, fill } from '../ui/dom.js';
import { failureText, STALE_TEXT } from '../ui/stale-module.js';
import { buildBazi } from '../core/bazi.js';
import { verdictOfDay } from '../core/verdict.js';
import { checkDays, checkLog } from '../core/day-check.js';

const total = (list) => list.reduce((a, x) => a + x, 0);
// 錯開幾次寫在說明裡，才知道這個百分比怎麼來的
const chance = (pct, few) => `把日期往前、往後錯開，再對 1,000 次，${few ? '只有' : '有'} ${pct}% 也對得這麼好`;
/** 結論那一句：看不出來就寫看不出來 */
function sayOf(level, n, pct) {
  if (level === 'strong') return `對得上：這 ${n} 天裡，App 說順的日子你過得比較順。${chance(pct, true)}，不像碰巧。`;
  if (level === 'weak') return `有一點對得上，還不能當真：${chance(pct)}。`;
  if (level === 'against') return `常常相反：這 ${n} 天裡，App 說順的日子你反而過得比較不順；把日期錯開再對 1,000 次，只有 ${pct}% 差成這樣。先核對你的出生日期和時間對不對。`;
  return `還看不出來準不準：${chance(pct)}。`;
}
const EACH = { strong: '對得上', weak: '有一點對得上', none: '看不出來', against: '常常相反' };
const rows = (r) => [['順、偏順', r.good], ['平', r.flat], ['偏守、守', r.bad]];

/** 一家一行：說順的日子順了幾天、說守的日子順了幾天。那一家這段時間沒說過順（或守）就照實講 */
function eachLine({ system, level, pct, good, bad }) {
  const part = (word, list) => (total(list) ? `說${word}的 ${total(list)} 天，你順 ${list[0]} 天` : `沒有說${word}的日子`);
  return h('li', { class: 'tone-info' }, h('b', { text: `${system}（${EACH[level]}）：` }),
    h('span', { text: `${part('順', good)}；${part('守', bad)}。錯開再對，${level === 'against' ? `只有 ${pct}% 差成這樣` : `${pct}% 也對得這麼好`}。` }));
}

function resultOf(r) {
  if (r.need) return [h('p', { class: 'hint', text: `${r.need}。滿 ${r.next} 天再對一次。` })];
  const { level, pct } = r.all;
  return [
    h('p', { class: level === 'none' ? 'hint' : 'gold', text: sayOf(level, r.n, pct) }),
    h('table', { class: 'need-table' },
      h('thead', {}, h('tr', {}, ['App 說', '你過得順', '普通', '不順'].map((t) => h('th', { scope: 'col', text: t })))),
      h('tbody', {}, rows(r.all).map(([word, list]) => h('tr', {}, h('th', { scope: 'row', text: `${word}（${total(list)} 天）` }), list.map((x) => h('td', { text: String(x) })))))),
    r.each.length ? h('ul', { class: 'reasons' }, r.each.map(eachLine)) : null,
    h('p', { class: 'hint', text: `滿 ${r.next} 天再對一次。一般要三個月上下才看得出來；你看過當天的運勢才過那一天，打的分數多少會受影響，所以對得上也不全是算得準。` }),
  ];
}

// 同一批紀錄、同一份命盤算過就留著：改昨天那筆、收起再打開都會重畫，不用每次再算一兩秒
let last = { key: '', result: null };

/**
 * @param {HTMLElement} slot 放結果的框
 * @param {{ctx:object, person:object, today:{y,m,d}, entries:Array<{date:object, v:number}>}} o entries：這個人的紀錄，由舊到新，至少 30 筆
 */
export async function checkBlock(slot, { ctx, person, today, entries }) {
  const title = h('h3', { text: `對照結果（前 ${checkDays(entries.length)} 天）` });
  const input = ctx.inputOf(person);
  const { sect, solarTime } = ctx.getSettings();
  const bazi = input ? buildBazi(input, { gender: person.gender || null, sect, solarTime, today }) : null;
  const natal = ctx.natalOf(person);
  if (!(bazi && bazi.ok) && !(natal && natal.ok)) {
    fill(slot, title, h('p', { class: 'warn', text: '你的生日資料不完整，排不出每天的答案：到名單按自己那一列的「編輯」補上，再打開這裡。' }));
    return;
  }
  const key = JSON.stringify([entries.slice(0, checkDays(entries.length)), input, sect, solarTime]);
  if (last.key !== key) {
    fill(slot, title, h('p', { class: 'muted small', role: 'status', text: '對照中…' }));
    // 每算一段就讓出一次主執行緒，畫面照樣能捲；這一塊已經不在畫面上（換頁、又改了一筆）就停
    const pause = async () => {
      await new Promise((r) => setTimeout(r, 0));
      if (!slot.isConnected) throw new Error('換頁了');
    };
    try {
      last = { key, result: await checkLog(entries, (date) => verdictOfDay(date, { bazi, natal }), pause) };
    } catch (err) {
      const text = slot.isConnected && failureText(err, '對照這次沒有算出來：收起「準度紀錄」再打開一次；你的紀錄都還在。', { net: STALE_TEXT.fetch });
      if (text) fill(slot, title, h('p', { class: 'warn', text }));
      return;
    }
  }
  fill(slot, title, ...resultOf(last.result));
}
