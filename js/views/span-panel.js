// 運勢的「這個月」「今年」：接下來 7 個月、7 年，每一段一格、一張主卡、一條「看推算過程」。第一次切過去才下載（要排紫微命盤）。
// 等級看八字＋紫微（core/verdict-span.js），和人生時間軸、交叉分析、綜合解讀同一份：同一年在 App 裡不會有兩種說法。
// 2026-12-22 以前這裡是「時運」那一頁，只看太陽星座，同一個星座的人看到的都一樣；60 人 × 122 天試算，和八字的這個月有七成說法不同。

import { h } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { lazyFold } from '../ui/fold.js';
import { verdictCard } from '../ui/verdict-card.js';
import { ziweiOf } from './profile.js';
import { spanTitle } from './day-panel.js';
import { AI_ENDPOINT } from '../config.js';
import { isoDate } from '../core/date.js';
import { monthCells, yearCells, daysLeft, monthsLeft } from '../core/span-cells.js';
import { spanStory } from '../core/span-story.js';
import { spanBasis } from '../core/master-basis.js';
import { basisText } from '../core/sources.js';

const md = ({ m, d }) => `${m}/${d}`;
const FOLD_TITLE = { sides: '各系統怎麼看', transits: '你的行運', solar: '太陽回歸盤', ai: 'AI 短評' };

/** @param base 和 dayPanel 同一份（day-panel.js）；一定有八字才會切到這裡 */
export async function spanPanel({ ctx, person, input, natal, bazi, today, name, signIndex }) {
  const settings = ctx.getSettings();
  const ziwei = await ziweiOf(ctx, person, input, { ...settings, today });
  const lists = {};
  const listOf = (unit) => (lists[unit] ||= unit === 'month' ? monthCells({ bazi, ziwei, today }) : yearCells({ bazi, ziwei, today }));
  // 一個月從節氣那天算起，格子寫國曆的月份好認（1/5 起的那個月寫「1月」），第二行寫哪一天起
  const label = {
    month: (c, i) => ({ top: i ? `${c.start.m}月` : '這個月', mid: `${md(c.start)}起`, name: `${c.start.m} 月`, say: `${i ? `${c.start.m} 月` : '這個月'}，${md(c.start)} 到 ${md(c.end)}` }),
    year: (c, i) => ({ top: i ? String(c.year) : '今年', mid: `${c.age}歲`, name: String(c.year), say: `${i ? `${c.year} 年` : '今年'}，${c.age} 歲` }),
  };
  const ownName = (c, unit, i) => (unit === 'month' ? (i ? `${c.start.m} 月` : '這個月') : i ? `${c.year} 年` : '今年');
  const spaced = (text) => (/^\d/.test(text) ? ` ${text}` : text);

  return {
    cells: (unit) => listOf(unit).map((c, i) => ({ ...label[unit](c, i), level: c.level })),
    card(i, unit) {
      const c = listOf(unit)[i];
      const list = unit === 'month' ? daysLeft(c, { bazi, natal, today }) : monthsLeft(c, { bazi, ziwei, today });
      // 看別的月份寫「2 月」，不寫「這個月」：會看成現在這個月
      const when = unit === 'year' && i ? '這一年' : ownName(c, unit, i);
      return verdictCard({
        title: spanTitle(person, ownName(c, unit, i)),
        dateLine: unit === 'month' ? `${md(c.start)}–${md(c.end)}（照節氣換月）` : `${c.year}/${md(c.start)}–${c.year + 1}/${md(c.end)}（立春換年）・${c.age} 歲`,
        when: spaced(when),
        verdict: c.verdict,
        story: spanStory({ type: unit, verdict: c.verdict, bazi: c, name, life: c.life, when, list, gender: person.gender, noHour: !input.time }),
        // 1 月到立春前：國曆已經是新的一年，運還沒換
        note: unit === 'year' && isoDate(c.start) > isoDate(today) ? `${c.year} 年的運從 ${md(c.start)} 立春開始；在那之前還是 ${c.year - 1} 年的運。` : '',
        file: `fortune-${unit}-${isoDate(c.start)}.png`,
      }, ctx);
    },
    fold(i, unit) {
      const c = listOf(unit)[i];
      const solar = unit === 'year' && !i && natal;
      const ai = AI_ENDPOINT && !i && signIndex !== null;
      return lazyFold({
        key: unit,
        titles: [FOLD_TITLE.sides, natal && FOLD_TITLE.transits, solar && FOLD_TITLE.solar, ai && FOLD_TITLE.ai].filter(Boolean),
        holds: [natal && 'my-transits', solar && 'solar-return'].filter(Boolean),
        build: () => import('./process-cards.js').then((P) => [
          () => P.sidesCard({
            verdict: c.verdict,
            basis: basisText(spanBasis({ type: unit, ziwei: ziwei && (settings.ziweiSchool || 'default'), noHour: !input.time }), settings),
            links: [
              h('button', { type: 'button', class: 'btn', text: '人生時間軸', onclick: () => ctx.go('destiny', { tool: 'liunian', focus: unit === 'month' ? 'life-months' : 'life-line' }) }),
              h('button', { type: 'button', class: 'btn', text: '各系統逐項對照', onclick: () => ctx.go('destiny', { tool: 'cross' }) }),
            ],
          }),
          natal && (() => P.transitCard({ person, natal, unit, from: c.start, to: c.end, when: ownName(c, unit, i), life: c.life })),
          solar && solarCard,
          ai && (() => P.aiCard(unit, signIndex)),
        ]),
      });
    },
  };

  // 太陽回歸盤：生日前後太陽回到出生度數的那一刻排的盤，看生日到下一個生日這一年
  async function solarCard() {
    const { fillSolarReturn } = await import('./solar-return-card.js');
    const body = h('div');
    fillSolarReturn(body, { person, input, natal });
    return h('section', { class: 'card', id: 'solar-return' }, cardHead(h, 'star', `${person.self ? '你' : person.name}的太陽回歸盤`, '太陽回到出生度數的那一刻排的盤，看生日到下一個生日這一年'), body);
  }
}
