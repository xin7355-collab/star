// 八字頁「五行與喜用神」裡的三種取法：並列、用過去的年份核對、改選（計算在 core/ys-methods.js）。
// 為什麼放在推算過程裡：平常只看老師的結論；想知道「最需要火」站不站得住、或別的老師說的用神不一樣時，才打開來對。
import { h } from '../ui/dom.js';
import { yearAge } from '../core/age.js';
import { PAST_MAX } from '../core/records.js';
import { YS_METHOD } from '../core/bazi.js';
import { RATINGS, ratingLabel } from '../core/day-log.js';
import { METHODS, PAST_MIN, PAST_RUNS, agreementOf, checkPast, storedPick } from '../core/ys-methods.js';

const viewText = (view, p) => ({ now: '現在用的', same: `也要「${p}」`, near: '方向接近', none: '不衝突', differ: '看法相反' })[view];
const TONE = { now: 'tone-good', same: 'tone-good', near: 'tone-info', none: 'tone-info', differ: 'tone-info' };
// 太小的年紀記不得、也多半是爸媽在決定：從 6 歲那年開始選
const FIRST_AGE = 6;
// 「用過去的年份核對」開著還是收著（每個人分開記）：記一年就整頁重畫，收起來的話每記一年都要再打開一次
const pastOpen = new Map();

/** 三種各對上幾年、比亂猜好多少 */
function resultOf(c, cur) {
  if (!c.ready) return c.n ? [h('p', { class: 'hint', text: `${c.need}。` })] : [];
  const names = c.best.map((id) => YS_METHOD[id]).join('、');
  const chance = `把「順、普通、不順」打亂順序再對 ${PAST_RUNS.toLocaleString('en-US')} 次，有 ${c.pct}% 也對得這麼好`;
  const say = c.level === 'strong' ? `${names}和過去最合：${chance.replace('，有 ', '，只有 ')}。有參考價值。`
    : c.level === 'weak' ? `${names}對得多一點：${chance}。有一點參考價值，別只靠它。`
      : `看不出哪一種比較合：${chance}，和亂猜差不多。先照${YS_METHOD[cur]}。`;
  return [
    h('ul', { class: 'reasons' }, c.rows.map((r) => h('li', { class: 'tone-info' }, h('b', { text: `${r.name}：` }), h('span', { text: `${c.n} 年裡對上 ${r.hit} 年、相反 ${r.miss} 年` })))),
    h('p', { class: c.level === 'none' ? 'hint' : 'gold', text: say }),
  ];
}

/**
 * @param {{ctx, p:object, b:object, today:{y,m,d}, focus:(id:string)=>void}} o b：這個人的八字（buildBazi，照現在用的取法）
 */
export function methodsBlock({ ctx, p, b, today, focus }) {
  const a = agreementOf(b);
  if (!a) return null;
  const years = p.pastYears || [];
  const birthY = b.birthYear;
  const save = (patch, msg) => {
    focus('ys-past');
    const res = ctx.savePerson({ ...p, ...patch });
    ctx.toast(res.ok ? msg : res.error);
  };
  const left = [];
  for (let y = today.y - 1; y >= birthY + FIRST_AGE; y -= 1) if (!years.some((x) => x.y === y)) left.push(y);
  // 孩子能記的年份還不到 5 年：講清楚還差幾年，不然畫面只剩說明、沒有地方可以記，像壞掉
  const short = PAST_MIN - left.length - years.length;
  const yearSel = h('select', {}, left.map((y) => h('option', { value: String(y), text: yearAge(y, birthY) })));
  // 按下去就記（和運勢的「昨天過得怎麼樣」一樣）：做成下拉的話預設停在「順」，沒選就按會記錯
  const add = (v) => {
    if (years.length >= PAST_MAX) return ctx.toast(`最多記 ${PAST_MAX} 年：先刪掉不確定的`);
    const y = Number(yearSel.value);
    return save({ pastYears: [...years, { y, v }] }, `記好了：${y} 年「${ratingLabel(v)}」（只存在這支手機）`);
  };
  const methodSel = h('select', {
    'aria-label': '喜用神照哪一種取法',
    onchange: (e) => save({ ys: storedPick(b, e.target.value) }, e.target.value === 'fuyi' ? '改回扶抑法了' : `改照${YS_METHOD[e.target.value]}：運勢、開運佈置、幸運色都跟著換了`),
  }, METHODS.map((m) => h('option', { value: m.id, text: m.id === 'fuyi' ? `${m.name}（預設）` : m.name })));
  methodSel.value = a.cur;
  const first = a.rows.find((r) => r.view === 'now').pick.primary;
  const pickText = ({ pick }) => `要「${pick.primary}」，其次「${pick.secondary}」；少碰${pick.avoid.join('、')}。`;
  return [
    // 小標用問的：答案和把握高低在下一句，標題也寫一次就是把同一句唸兩遍
    h('h3', { text: '換個取法，答案一樣嗎？' }),
    p.ys && !b.ysPick ? h('p', { class: 'warn', text: `生日或時間改過：原本選的${YS_METHOD[p.ys.method]}先停用，現在照扶抑法。要用就在下面再選一次。` }) : null,
    h('p', { text: a.text }),
    h('ul', { class: 'reasons', id: 'ys-methods' }, a.rows.map((r) => h('li', { class: TONE[r.view] },
      h('b', { text: `${r.name}（${viewText(r.view, first)}）：` }), h('span', { text: pickText(r) }), h('small', { class: 'muted', text: `${r.look}：${r.how}。` })))),
    h('details', { class: 'more', id: 'ys-past', open: pastOpen.get(p.id) || false, ontoggle: (e) => pastOpen.set(p.id, e.target.open) },
      h('summary', { text: `用過去的年份核對${years.length ? `（記了 ${years.length} 年）` : ''}` }),
      h('p', { class: 'small', text: short > 0
        ? `記 ${PAST_MIN} 年以上才能比，年份從 ${FIRST_AGE} 歲那年起算（更小的年紀記不得，也多半是爸媽在決定）：再過 ${short} 年就夠。`
        : `挑記得清楚的年份，那一年整體過得順、普通還是不順。記 ${PAST_MIN} 年以上，順和不順都要有，就能看三種取法哪一種比較合。只存在這支手機。` }),
      years.length ? h('ul', { class: 'plain event-list' }, years.map((x) => h('li', {},
        h('span', { text: `${yearAge(x.y, birthY)}　${ratingLabel(x.v)}` }),
        h('button', { type: 'button', class: 'btn small ghost', text: '刪除', 'aria-label': `刪除 ${x.y} 年`, onclick: () => save({ pastYears: years.filter((o) => o.y !== x.y) }, '已刪除') })))) : null,
      left.length ? [
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: '哪一年' }), yearSel),
        h('div', { class: 'actions fit', role: 'group', 'aria-label': '那一年過得怎麼樣' }, RATINGS.map((r) => h('button', { type: 'button', class: 'btn', text: r.label, onclick: () => add(r.v) }))),
      ] : null,
      resultOf(checkPast(b, years), a.cur),
      h('label', { class: 'field' }, h('span', { class: 'field-label', text: '喜用神照哪一種（換了以後，運勢、開運佈置、幸運色、姓名搭配一起換）' }), methodSel),
      h('p', { class: 'muted small', text: '這裡只對流年的天干、地支，沒有算大運和當時的環境；人也容易只記得特別好、特別壞的年份，所以只當參考。' })),
  ];
}
