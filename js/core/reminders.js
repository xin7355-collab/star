// 行事曆提醒：從人生時間軸、天象、瑪雅曆挑出接下來的重要日子，變成全天事件（交給 core/ics.js 產生 .ics）。
// 內容只寫提醒和原因，不寫生日；別人的提醒在標題加名字，方便在行事曆裡分辨。純函式，可在 Node 測試。

import { buildLifeline, monthsAhead, WARN_TAGS } from './lifeline.js';
import { levelText, yearOf, MONTH_NOTE } from './lifeline-texts.js';
import { lifeAt, isKid } from './age.js';
import { retrogradePeriods, eclipsesBetween, monthChangesBetween } from './timing.js';
import { mayaKin, nextKinDate } from './maya-kin.js';
import { addDays, isoDate } from './date.js';
import { callOf, youTo } from './you-name.js';
import { isBad } from './levels.js';

export const REMINDER_KINDS = [
  { id: 'months', label: '要注意的月份（每月一開始提醒）' },
  { id: 'mercury', label: '水星逆行（前一天提醒）' },
  { id: 'eclipse', label: '日食、月食' },
  { id: 'kin', label: '銀河生日（瑪雅曆，260 天一次）' },
  { id: 'years', label: '要注意的年份（立春那天）與交大運' },
];

const md = (d) => `${d.m}/${d.d}`;
const dayMs = (d) => Date.UTC(d.y, d.m - 1, d.d);

/** 某一年的立春（八字的一年從立春開始；約 2/3～2/5） */
export function lichunOf(year) {
  const hit = monthChangesBetween({ y: year, m: 1, d: 25 }, 20).find((x) => x.name === '立春');
  return hit ? hit.date : { y: year, m: 2, d: 4 };
}

/**
 * @param {{bazi?:object, ziwei?:object|null, natal?:object, birth:{y,m,d}, today:{y,m,d}, gender?:string, personId?:string, name?:string,
 *          self?:boolean, kinds?:string[], lifeline?:object, months?:object[]}} input kinds 不給就全部；
 *   lifeline、months 是畫面已經算好的 buildLifeline、monthsAhead 結果，給了就不重算（手機上省約 40 毫秒）
 * @returns {Array<{id,kind,date,end?,title,desc,alarm}>} 依日期排序；只有今天以後的
 */
export function reminderEvents({ bazi = null, ziwei = null, natal = null, birth, today, gender = '', personId = 'me', name = '', self = true, kinds = REMINDER_KINDS.map((k) => k.id), lifeline = null, months = null, mayaCount = 'dreamspell' }) {
  const want = new Set(kinds);
  // 提醒的做法照那一年的年紀講（孩子不寫「談加薪、簽約」，lifeline-texts.js）；年份以立春換年，和人生時間軸同一年
  const lifeOf = (year) => lifeAt(birth ? birth.y : null, year);
  // 看別人的盤：提醒內文原本寫給自己看（「這天沖你的生肖」），加到行事曆前換成名字（core/you-name.js）；畫面上的字由畫面層換。
  // 標題也寫是誰的：手機跳通知時只看得到標題，不寫名字，爸媽會當成在提醒自己
  const W = callOf({ name, self }, lifeOf(today.y));
  const who = W === '你' ? '' : `（${W}）`;
  const todayIso = isoDate(today);
  const yearAhead = dayMs(today) + 370 * 86400000;
  const out = [];
  const add = (kind, date, ev) => {
    if (isoDate(date) < todayIso) return;
    out.push({ id: `${personId}-${kind}-${isoDate(date)}`, kind, date, ...ev, title: youTo(ev.title, W), desc: youTo(ev.desc, W) });
  };
  const lifeOn = (d) => lifeOf(isoDate(d) < isoDate(lichunOf(d.y)) ? d.y - 1 : d.y);

  if (want.has('months') && bazi) {
    for (const m of months || monthsAhead({ bazi, ziwei, today })) {
      if (!isBad(m.level)) continue;
      // 這個月已經開始了：提醒放今天
      const start = isoDate(m.start) < todayIso ? today : m.start;
      add('months', start, { title: `本月${m.level === '守' ? '要守' : m.level}${who}：${m.ganzhi}月`, desc: `${md(m.start)}～${md(m.end)}。${m.notes.map((n) => n.text).join(' ')}`, alarm: 'morning' });
    }
  }
  if (want.has('mercury')) {
    for (const p of retrogradePeriods('Mercury', today, 370)) {
      const start = isoDate(p.start) < todayIso ? today : p.start;
      const L = lifeOn(p.start);
      const what = isKid(L) ? MONTH_NOTE[L].水逆 : '溝通、合約、交通、3C 容易出包，重要文件多檢查、簽約多看一次。';
      add('mercury', start, { end: p.end, title: '水星逆行', desc: `${md(p.start)}～${md(p.end)}：${what}`, alarm: 'dayBefore' });
    }
  }
  if (want.has('eclipse')) {
    for (const e of eclipsesBetween(today, 370)) {
      add('eclipse', e.date, { title: `${e.type}${e.kind === 'lunar' ? '月食' : '日食'}`, desc: '傳統上的轉折點，重大決定避開前後幾天。', alarm: 'morning' });
    }
  }
  if (want.has('kin') && birth) {
    const mine = mayaKin(birth, mayaCount);
    let from = today;
    for (let i = 0; mine && i < 3; i += 1) {
      const nx = nextKinDate(from, mine.kin, mayaCount);
      if (!nx || dayMs(nx.date) > yearAhead) break;
      add('kin', nx.date, { title: `銀河生日${who}：KIN ${mine.kin} ${mine.title}`, desc: '260 天一次回到你的主印記：適合回顧這一輪、替下一輪許個願。', alarm: 'morning' });
      from = addDays(nx.date, 1);
    }
  }
  if (want.has('years') && bazi) {
    const L = lifeline || buildLifeline({ bazi, ziwei, natal, birth, today, gender, years: 10, mayaCount });
    for (const y of L.years) {
      if (!isBad(y.level)) continue;
      const why = WARN_TAGS.filter((t) => y.tags.includes(t)).slice(0, 3).join('、') || y.tags[0] || '';
      add('years', lichunOf(y.year), { title: `${y.year} 年${y.level === '守' ? '要守' : y.level}${who}${why ? `：${why}` : ''}`, desc: `${levelText(y.level, lifeOf(y.year), y.flat)}細節在「人生時間軸」的 ${y.year} 年。`, alarm: 'morning' });
    }
    // 交大運：用 buildBazi 的交運日（和大運卡、流年、近期提醒同一個日期，V2 A4）
    if (bazi.yun) {
      for (const d of bazi.yun.list) {
        if (d.start.y > today.y + 10) continue;
        add('years', d.start, { title: `交大運${who}：${d.ganzhi}（${d.shishen}）`, desc: `接下來十年的重心是「${yearOf(d.shishen, lifeOf(d.startYear)).core}」，生活重心會轉換。`, alarm: 'dayBefore' });
      }
    }
  }
  return out.sort((a, b) => isoDate(a.date).localeCompare(isoDate(b.date)) || a.kind.localeCompare(b.kind));
}
