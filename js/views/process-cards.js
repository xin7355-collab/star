// 「看推算過程」裡，今天、這個月、今年共用的卡：各系統怎麼看、你的行運、AI 短評（選用）。打開摺疊才下載。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { partsList } from '../ui/parts.js';
import { basisDetails } from '../ui/master.js';
import { aiEnabled, getAiFortune } from '../ui/ai.js';
import { countText } from '../core/verdict-texts.js';
import { toneOf } from '../core/levels.js';
import { natalTransits, transitPlan } from '../core/natal-transits.js';
import { SIGNS } from '../core/zodiac.js';
import { DEFAULT_TZ } from '../core/tz.js';

const SIDE_TONE = { good: 'good', bad: 'bad', mixed: 'info', neutral: 'info' };
const TRANSIT_TONE = { good: 'tone-good', care: 'tone-bad', mid: 'tone-info' };
// 一次列幾個相位，其他按「顯示全部」：慢的行星一年可以有二十幾個，全攤開看不出重點
const SHOWN = 6;

/**
 * 各系統怎麼看：主要看的兩家各加減了什麼、參考的幾家說什麼，等級和把握是怎麼來的。
 * @param {{verdict:object, extra?:{system:string, text:string}[], basis?:object, links?:Element[]}} o
 *   extra：只當參考、不影響等級的（流日數、農民曆、只提醒的沖害）；
 *   basis：依據與限制（basisText 換好字的）；今天的寫在同一條摺疊的老師卡裡，不寫兩次
 */
export function sidesCard({ verdict, extra = [], basis, links = [] }) {
  const names = verdict.sides.map((s) => s.system);
  const how = names.length > 1
    ? `主要看${names.join('、')}兩家：都說順是「順」、只有一家說順是「偏順」，都說守是「守」、只有一家說守是「偏守」；一順一守，或都沒有明顯的方向，是「平」。`
    : `這裡只有${names[0]}一家可以看，最多寫到「偏順」「偏守」。`;
  return h('section', { class: 'card', id: 'today-sides' },
    cardHead(h, 'grid', '各系統怎麼看', '主要看的兩家怎麼算、其他的只當參考'),
    partsList([...verdict.sides.map((s) => ({ system: s.system, tone: SIDE_TONE[toneOf(s)], text: countText(s) })), ...extra.filter(Boolean).map((x) => ({ ...x, tone: 'info' }))]),
    h('p', { class: 'hint', text: how }),
    h('p', { class: 'hint', text: '把握講的是兩家說得一不一樣：一樣是高，只有一家說是普通，說相反是低。它不是會不會發生的機率。' }),
    links.length ? h('div', { class: 'actions' }, links) : null,
    basisDetails(basis));
}

/**
 * 個人行運：天上的行星和這個人的本命盤成什麼角度
 * @param {{person:object, natal:object, unit:'day'|'month'|'year', from:{y,m,d}, to:{y,m,d}, when:string, life:string}} o when：「今天」「這個月」「2027 年」，句子開頭用
 */
export function transitCard({ person, natal, unit, from, to, when, life }) {
  const who = person.self ? '你' : person.name;
  const r = natalTransits(natal, transitPlan(unit, { from, to }), { tz: DEFAULT_TZ, life });
  const n = r.aspects.length;
  const body = h('div');
  const draw = (all) => fill(body,
    h('p', { class: n ? '' : 'muted', text: n
      ? `${when}有 ${n} 個相位：順的 ${r.counts.good} 個、要小心的 ${r.counts.care} 個${r.counts.mid ? `、看情況的 ${r.counts.mid} 個` : ''}，影響大的排前面。`
      : `${when}天上的行星沒有和${who}的本命盤形成明顯的角度，照自己的步調就好。` }),
    n ? h('ul', { class: 'reasons transit-list' }, r.aspects.slice(0, all ? n : SHOWN).map((a) => h('li', { class: TRANSIT_TONE[a.tone] },
      h('div', { class: 'tr-head' }, h('b', { text: a.title }), h('span', { class: 'muted note', text: a.when })),
      h('div', { text: a.text })))) : null,
    n > SHOWN ? h('button', { type: 'button', class: 'link', text: all ? '收起' : `顯示全部 ${n} 個`, onclick: () => { draw(!all); body.querySelector('button.link').focus({ preventScroll: true }); } }) : null,
    h('details', { class: 'more' }, h('summary', { text: '和上面的等級有什麼不同？' }),
      h('p', { text: unit === 'day'
        ? '等級只算這一天正好碰到的角度（月亮、太陽、金星、火星），每天不一樣；這裡把差一兩度以內的都列出來，一個相位會持續好幾天到好幾個月，當背景看。'
        : '這個月、今年的等級主要看八字和紫微；行運列在這裡參考，不影響等級。' }),
      h('p', { class: 'hint', text: r.basis }),
      h('p', { class: 'hint', text: '三分相、六分相比較順；四分相、對分相比較有壓力；合相看是哪顆行星。土星、天王星、海王星、冥王星走得慢，一個相位會持續好幾個月，影響比較大；太陽、水星、金星、火星只有幾天。僅供參考。' })));
  draw(false);
  return h('section', { class: 'card', id: 'my-transits' }, cardHead(h, 'sparkle', `${who}的行運`, '天上的行星和出生時的星盤成什麼角度（每個人不一樣）'), body);
}

/** AI 短評（選用，js/config.js 填了 Worker 網址才有）：只看太陽星座，同星座的人都一樣，所以放在推算過程裡、標明只當參考 */
export function aiCard(period, signIndex) {
  if (!aiEnabled() || signIndex === null) return null;
  const sign = SIGNS[signIndex];
  const body = h('div');
  const load = () => {
    fill(body, h('p', { class: 'muted', text: '載入 AI 短評中…' }));
    getAiFortune(period).then((data) => {
      const text = data?.signs?.[sign.id];
      fill(body, h('p', { text: typeof text === 'string' && text ? text : '這個期間的短評尚未產生。' }));
    }).catch((err) => fill(body, h('p', { class: 'warn', text: err.message }), h('button', { type: 'button', class: 'btn small', text: '再試一次', onclick: load })));
  };
  load();
  return h('section', { class: 'card' }, cardHead(h, 'star', 'AI 短評', `${sign.name}・同星座的人都一樣`), body,
    h('p', { class: 'hint', text: '由 AI 產生的生活建議，和上面的等級分開計算，只當參考。' }));
}
