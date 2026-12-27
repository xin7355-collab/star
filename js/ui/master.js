// 「老師怎麼看」：各工具共用的講解區塊，像命理老師當面講：
// 斷語（一句話）→ 重點（每一點：結論＋為什麼＋怎麼做）→ 化解（做得到的步驟）→ 加分（好的地方怎麼用）→ 搭配看（下一個該看的工具）。
// 結構固定、文案由各工具的 core 模組產生，這裡只負責畫；區塊的順序和樣式全 App 一致，看過一次就知道去哪裡找「怎麼辦」。
//
// 為什麼改成「重點」逐點講（2026-11-29 使用者回饋）：以前斷語是把依據的標籤串成一段（「接不接得住：財星是喜用」），
// 依據再把同一句講一次，讀起來像在唸標題、真正的原因要到依據裡才看得到。現在每一點的原因和做法就寫在那一點底下，
// 依據只放怎麼算出來的細節（收起來）。術語的白話由 ui/glossary-ui.js 在每張卡自動列出。

import { h } from './dom.js';
import { cardHead } from './icons.js';
import { pickTop } from '../core/master-pick.js';
import { spanLine } from '../core/span.js';

// 三行結論的挑法在計算核心（老師叮嚀組字時也要用）；畫面和測試照舊從這裡拿
export { pickTop };

const TONE = { good: 'tone-good', bad: 'tone-bad', info: 'tone-info' };
const WHY_DEFAULT = '為什麼這樣說';

/** 沒填出生時間少看了什麼（core/data-gap.js）：影響結論準不準，不收進「依據與限制」。沒有老師卡的頁（開運佈置）自己放 */
export const gapLine = (basis) => (basis && basis.gap ? h('p', { class: 'muted fine data-gap', text: basis.gap }) : null);

/**
 * 依據與限制（收著的一段）：照哪一派算、出處、從哪天換年幾點換日、程式沒有看什麼；和交叉分析的「各系統的流派、出處與限制」同一種寫法。
 * 用段落不用 ul.reasons：清單的字級會蓋過 fine，限制句看起來比依據還大
 * @param {{schools:string[], cites:string[], dates:string[], limits:string[]}|null} basis 字已經換好（sources.js 的 basisText）；空的不畫
 */
export function basisDetails(basis) {
  if (!basis || !(basis.schools.length + basis.cites.length + basis.limits.length)) return null;
  return h('details', { class: 'more master-basis' }, h('summary', { text: '依據與限制' }),
    basis.schools.length ? h('p', { class: 'fine', text: `流派：${basis.schools.join('、')}` }) : null,
    basis.cites.length ? h('p', { class: 'fine', text: `出處：${basis.cites.join('；')}` }) : null,
    basis.dates.length ? h('p', { class: 'fine', text: `換年換日：${basis.dates.join('；')}` }) : null,
    basis.limits.map((t) => h('p', { class: 'fine', text: `限制：${t}` })));
}

/**
 * lead：斷語上面要先放的東西（例如配對的「你們現在的關係」切換：斷語和建議都跟著它變，要先選）
 * whyTitle、remedyTitle：小標題（工作的總評講的是「修正你的想法」「怎麼做」，不是化解）
 * points：逐點講的重點 { tone, claim（結論）, because（為什麼，白話的證據）, so（怎麼做） }；
 *   有 points 時，why 是「怎麼算出來的」細節，收在摺疊裡（不和重點重複）。
 *   sumSo：三行結論用的短版「怎麼做」（老師叮嚀已經講過的不再講一次）；完整解讀照樣用 so
 * @param {{title?:string, sub?:string, badge?:{text:string, cls?:string}|null, verdict:string, lead?:Node[], why?:{tone:string,text:string}[],
 *   points?:{tone?:string, claim:string, because?:string, so?:string, sumSo?:string, inVerdict?:boolean}[],
 *   remedies?:{title:string, steps:string[], note?:string}[], boosts?:string[], extra?:Node[], combos?:{label:string, why:string, go:any[]}[],
 *   tail?:Node|Node[], onGo?:(view:string, opts:object)=>void, notice?:Node[], act?:Node|Node[], fullOpen?:boolean, span?:boolean}} o
 * tail：卡底的動作（存到紀錄、存成圖卡、加到行事曆），永遠看得到
 * act：看完結論就會想按的動作（綜合解讀的「一張圖看完」），放在三行結論下面，不用滑過「搭配看」才找得到
 * closing：老師叮嚀（最後一句，口吻範本的「收尾安撫」：什麼時候轉、現在做什麼），放在三行結論下面、不收起來
 * 三行結論（#231）：一張以前 2–5 屏、滑不到化解。斷語下面先列 3 點，其餘（含 extra）收進「看完整解讀」；
 *   lead、notice（缺資料這類影響結論的提醒）、搭配看留在外面。fullOpen：重畫時保持打開（配對換關係）
 * basis：依據與限制（V2 第 2 輪）{ schools, cites, dates, limits }，字已經換好（sources.js 的 basisText）；放在「看完整解讀」最後、收起來。
 * span：最後一行「看的是」哪段時間，由每一點的 scale、period 組出來；標題或副標已經寫了期間的卡（運勢、流年、奇門、樂透、綜合解讀、工作的深入說明、精準配對）
 *   傳 false，不寫兩次
 */
/* inline：放在別的卡片裡面（例如瑪雅密碼的摺疊區塊），不再包一層卡片；id 給 design-qa 和捲動定位用 */
export function masterCard({ title = '老師怎麼看', sub = '斷語、原因、化解，一次講清楚', badge = null, verdict, lead = [], points = [], pointsTitle = '重點：為什麼、怎麼做', why = [], remedies = [], boosts = [], extra = [], combos = [], tail = [], closing = '', onGo = null, whyTitle = WHY_DEFAULT, remedyTitle = '怎麼化解', boostTitle = '好的地方怎麼用', inline = false, id = null, notice = [], act = [], fullOpen = false, basis = null, span = true }) {
  const pts = (points || []).filter((p) => p && p.claim);
  const top = pickTop(pts);
  const hasExtra = [extra].flat(Infinity).some(Boolean);
  const basisBox = basisDetails(basis);
  // 老師叮嚀不收進「看完整解讀」：老師講完重點的最後一句，是看完三行結論就該知道的下一步
  const close = closing ? h('p', { class: 'master-close' }, h('span', { class: 'pt-k so', text: '老師叮嚀' }), h('span', { text: closing })) : null;
  // 這張卡講的是一輩子還是今年：放在最後一行小字，不和結論搶位置
  const when = span ? spanLine(pts) : '';
  const about = when ? h('p', { class: 'muted fine master-span', text: `看的是：${when}` }) : null;
  // 沒東西可收就不收：摺起來只是多按一下
  const fold = top.length > 0 && (pts.length > top.length || pts.some((p) => p.because) || why.length > 0 || remedies.length > 0 || boosts.length > 0 || hasExtra || !!basisBox);
  const full = [
    pts.length ? [
      h('h3', { text: pointsTitle }),
      h('ol', { class: 'points' }, pts.map((p) => h('li', { class: TONE[p.tone] || 'tone-info' },
        h('b', { class: 'pt-claim', text: p.claim }),
        p.because ? h('p', { class: 'pt-line' }, h('span', { class: 'pt-k', text: '為什麼' }), h('span', { text: p.because })) : null,
        p.so ? h('p', { class: 'pt-line' }, h('span', { class: 'pt-k so', text: '怎麼做' }), h('span', { text: p.so })) : null))),
    ] : null,
    // 有逐點的重點時，依據只是「怎麼算出來的」細節：收起來，不和重點搶位置
    why.length && pts.length ? h('details', { class: 'more' }, h('summary', { text: whyTitle === WHY_DEFAULT ? '細節：怎麼看出來的' : whyTitle }), h('ul', { class: 'reasons' }, why.map((w) => h('li', { class: TONE[w.tone] || 'tone-info', text: w.text })))) : null,
    why.length && !pts.length ? [h('h3', { text: whyTitle }), h('ul', { class: 'reasons' }, why.map((w) => h('li', { class: TONE[w.tone] || 'tone-info', text: w.text })))] : null,
    // 化解一項一項收起來（第一項打開）：手機上一張卡太長會找不到後面的「下一步」
    remedies.length ? [
      h('h3', { text: remedyTitle }),
      remedies.map((r, k) => h('details', { class: 'remedy', open: k === 0 },
        h('summary', { text: r.title }),
        h('ol', { class: 'plan' }, r.steps.map((t, i) => h('li', { style: { '--i': String(i) }, text: t }))),
        r.note ? h('p', { class: 'muted small', text: r.note }) : null)),
    ] : null,
    boosts.length ? h('details', { class: 'more' }, h('summary', { text: boostTitle }), h('ul', { class: 'reasons' }, boosts.map((t) => h('li', { class: 'tone-good', text: t })))) : null,
  ];
  return h(
    inline ? 'div' : 'section',
    { class: inline ? 'master master-inline' : 'card master', id },
    cardHead(h, 'sparkle', title, sub),
    lead,
    h('p', { class: 'master-verdict' }, badge ? h('span', { class: `badge ${badge.cls || ''}`, text: badge.text }) : null, badge ? ' ' : null, verdict),
    // 用自己的 class 不用 pt-claim：展開後同一句出現兩次，E2E 和文案稽核只數完整的那份
    fold ? [
      h('ol', { class: 'master-sum' }, top.map((p) => h('li', { class: TONE[p.tone] || 'tone-info' },
        h('b', { class: 'sum-claim', text: p.claim }),
        (p.sumSo || p.so) ? h('p', { class: 'sum-do' }, h('span', { class: 'pt-k so', text: '怎麼做' }), h('span', { text: p.sumSo || p.so })) : null))),
      close,
      about,
      gapLine(basis),
      notice,
      act,
      h('details', { class: 'more master-full', open: fullOpen },
        h('summary', { text: `看完整解讀（${pts.length} 個重點${remedies.length ? `、${remedyTitle}` : ''}）` }),
        full,
        extra,
        basisBox),
    ] : [full, close, about, gapLine(basis), notice, act, extra, basisBox],
    combos.length && onGo ? [
      h('h3', { text: '搭配看，看得更準' }),
      h('ul', { class: 'combos' }, combos.map((c) => h('li', {},
        h('button', { type: 'button', class: 'btn small', text: c.label, onclick: () => onGo(...c.go) }),
        h('span', { class: 'muted note', text: c.why })))),
    ] : null,
    // 存到紀錄、存成圖卡、加到行事曆：對這份結論的動作，放在卡底、不收進「看完整解讀」。
    // 以前跟著命盤卡一起收進「看推算過程」，要先打開推算過程才存得了（12/13 E2E 抓到）
    tail,
  );
}
