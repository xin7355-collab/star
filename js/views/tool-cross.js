// 命盤 → 交叉分析（七大系統工作包 7）：選一天、一個月或一年，先寫這段期間的答案（和運勢、人生時間軸同一個），
// 再依主題並列八字、紫微、占星、生命靈數、瑪雅曆各自怎麼看。
// 判斷全部在 core/cross-analysis.js（純函式、有單元測試）；這裡只做三件事：排紫微那一段的流月流日（iztro 要先載入）、
// 快取算過的期間（來回切換不重算）、把結果畫出來。各主題看法相反時兩邊都列，畫面不另外合成一個吉凶。

import { h, fill, segmented, LEVEL_LV } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { asProcess } from '../ui/fold.js';
import { load, save } from '../ui/storage.js';
import { DEFAULT_TZ } from '../core/tz.js';
import { addDays, isoDate, daysInMonth, MAX_YEAR } from '../core/date.js';
import { DIR_WORD, DATA_NOTE, LEVEL_LABEL, STEP_LABEL, LIMITS, TOPIC_GROUPS, groupTitles } from '../core/cross-texts.js';
import { SCHOOLS, citeText } from '../core/sources.js';
import { rolesLine } from '../core/system-roles.js';
import { gapCross } from '../core/data-gap.js';
import { loadProfile, ziweiOpts } from './profile.js';

const TONE = { good: 'tone-good', bad: 'tone-bad', mixed: 'tone-info', info: 'tone-info' };
const LV = { good: 'lv-high', bad: 'lv-poor', mixed: 'lv-mid', info: 'lv-flat' };
const LEVEL_BADGE = { agree: 'danger', differ: 'alt', single: '' };
// 這段期間沒有看法的系統（一個月的生命靈數、瑪雅曆）不在表裡，不標
const ROLE_LABEL = { main: '主要', aid: '參考' };
// 分類的顏色：整體狀態的答案、一致說順＝綠，答案、一致說要小心＝紅，部分一致和觀點不同＝中性底色，資料不足和沒有訊號＝灰
const badgeClass = (row) => (row.direction && (row.cls === 'agree' || row.cls === 'answer') ? (row.direction === 'good' ? 'good' : 'danger') : row.cls === 'partial' || row.cls === 'differ' ? 'alt' : '');
const LAST = { y: MAX_YEAR - 1, m: 12, d: 31 };
const CACHE_MAX = 24;

/** 往前、往後一個月或一年：日子不存在時（1/31 → 2 月、2/29 → 平年）退到那個月的最後一天 */
function shift(date, type, dir) {
  if (type === 'day') return addDays(date, dir);
  const total = type === 'month' ? date.y * 12 + (date.m - 1) + dir : (date.y + dir) * 12 + (date.m - 1);
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return { y, m, d: Math.min(date.d, daysInMonth(y, m)) };
}
const clamp = (date, min) => (isoDate(date) < isoDate(min) ? min : isoDate(date) > isoDate(LAST) ? LAST : date);

export async function drawCross(p, input, opts, { ctx }) {
  const [prof, X, Z, R] = await Promise.all([
    loadProfile(ctx, p, input, opts, { withName: false }), import('../core/cross-analysis.js'), import('../core/ziwei.js'), import('../core/reading.js')]);
  const today = opts.today;
  const birth = input.date;
  let type = load('crossPeriod', 'day');
  if (!X.PERIOD_TYPES.some((t) => t.value === type)) type = 'day';
  let date = clamp(today, birth);
  const shiftTwins = prof.reading.twins && prof.reading.twins.shift;
  const cache = new Map();

  // 紫微要排好這一段的流月流日：命盤設定（派別、子時換日、多胞胎借宮）和紫微命盤那一頁一樣
  function ziweiFor() {
    if (!prof.ziwei) return { ziwei: null, error: prof.ziweiError };
    const d = X.ziweiDay(type, date);
    const z = Z.buildZiwei(input, { gender: p.gender, solarTime: opts.solarTime, at: d, ...ziweiOpts(opts), flows: { from: d, to: d } });
    if (!z.ok) return { ziwei: null, error: z.error };
    return { ziwei: { chart: shiftTwins ? R.rotateZiwei(z, shiftTwins) : z, yearRange: Z.flowYearRange(d) }, error: null };
  }
  function compute() {
    // 太陽回歸盤的地點在「運勢 → 今年」選（存在這支手機）；每次都重讀，在那邊改過再回來，這裡的一年才會跟著換
    const srPlace = X.srPlaceFor(input, (load('srPlaces', {}) || {})[p.id]);
    const key = `${type}|${isoDate(date)}|${type === 'year' && srPlace ? srPlace.id : ''}`;
    if (!cache.has(key)) {
      const zw = ziweiFor();
      cache.set(key, X.analyzePeriod({
        type, date, birth, gender: p.gender || '', hasTime: !!input.time, timeGuess: !!input.timeGuess,
        bazi: prof.bazi, ziwei: zw.ziwei, ziweiError: zw.error, natal: prof.natal, tz: DEFAULT_TZ, mayaCount: opts.mayaCount, srPlace,
      }));
      // 只留最近幾段：來回切換不用重算，一直往後翻也不會越吃越多記憶體
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    }
    return cache.get(key);
  }

  const dateInput = h('input', {
    type: 'date', 'aria-label': '選日期', min: isoDate(birth), max: isoDate(LAST), value: isoDate(date),
    onchange: (e) => {
      const [y, m, d] = String(e.target.value).split('-').map(Number);
      // 清空或打到一半（iPhone 的日期選單可以按「清除」）：留在原本的日期，不要算一個不存在的日子
      if (!y || !m || !d) { e.target.value = isoDate(date); return; }
      go(clamp({ y, m, d }, birth));
    },
  });
  const prevBtn = h('button', { type: 'button', class: 'btn small ghost', onclick: () => go(clamp(shift(date, type, -1), birth)) });
  const nextBtn = h('button', { type: 'button', class: 'btn small ghost', onclick: () => go(clamp(shift(date, type, 1), birth)) });
  const todayBtn = h('button', { type: 'button', class: 'btn small', text: '回到今天', onclick: () => go(clamp(today, birth)) });
  const answer = h('div', { class: 'cross-answer', id: 'cross-answer' }); // 這段期間的答案，看得到的第一件事
  const note = h('p', { class: 'muted small', id: 'cross-period-note' });
  const gapBox = h('div'); // 沒填出生時間、性別少看了哪幾家（換期間時跟著換）
  const periods = h('div', { class: 'cross-periods' });
  const warnBody = h('div', { class: 'cross-warn-body' });
  const groupBodies = TOPIC_GROUPS.map(() => h('div', { class: 'cross-rows-body' }));
  const rules = h('details', { class: 'more', id: 'cross-rules' }, h('summary', { text: '怎麼判斷的' }),
    X.RULES_TEXT.map((t) => h('p', { class: 'small', text: t })),
    h('p', { class: 'muted small', text: `${LIMITS[0]}；命理只是參考，重大決定還是看實際情況。` }));
  // 第二層：各系統照哪個流派算、引用哪本書、從哪天換年幾點換日、有什麼限制（V2 第 2 輪、第 6 輪 X6；字在 core/cross-analysis.js 的 basisOf 組好）
  const basisBody = h('div', { class: 'cross-basis-body' });
  const basis = h('details', { class: 'more', id: 'cross-basis' }, h('summary', { text: '各系統的流派、出處與限制' }), basisBody);
  const topicsBox = h('div', { id: 'cross-topics' });
  // 三張主題卡的標題照被看的人在選的那天的年紀（孩子「整體・學校生活・零用錢」、長輩「整體・手上的事・財運」）。
  // 跨過 18 歲、60 歲那天時整張換掉、不只改字：「跳到」和摺疊上的清單看外框換了哪些卡才重新點名（ui/jump-nav.js、ui/fold.js）
  let shownLife = null;
  function topicCards(life) {
    if (life === shownLife) return;
    shownLife = life;
    const titles = groupTitles(life);
    const last = TOPIC_GROUPS.length - 1;
    fill(topicsBox, TOPIC_GROUPS.map((g, i) => h('section', { class: 'card', id: `cross-topics-${i + 1}` },
      cardHead(h, 'book', titles[i], i === 0 ? '每個主題：幾個系統一致、誰說順、誰說要小心' : null),
      groupBodies[i],
      i === last ? [rules, basis] : null)));
  }

  function go(d) {
    date = d;
    dateInput.value = isoDate(d);
    paint();
  }

  // 不能算的原因本身就有冒號（「沒有出生時間：紫微要知道…」），「不能算」改用標籤，不再串一個冒號
  const sysLine = (s) => h('li', { class: s.available ? '' : 'off' },
    h('b', { text: s.name }),
    s.personal && !s.role ? null : h('span', { class: `badge${s.role === 'main' ? ' alt' : ''}`, text: s.personal ? ROLE_LABEL[s.role] : '大環境' }),
    s.available ? null : h('span', { class: 'badge', text: '不能算' }),
    h('span', { class: s.available ? 'small' : 'note', text: s.available ? s.period.label : s.reason }));

  // 一條依據的流派和出處（V2 第 2 輪 L1）：流派和這個系統主要的一樣、又沒有古籍出處的不寫，免得每一條都重複同一句
  // （主要的流派列在最後一張卡的「各系統的流派、出處與限制」）
  const citeLine = (e, v) => {
    const parts = [e.school !== v.school ? `流派：${SCHOOLS[e.school]}` : '', e.cite ? `出處：${citeText(e.cite)}` : ''].filter(Boolean);
    return parts.length ? h('p', { class: 'muted fine cross-cite', text: parts.join('｜') }) : null;
  };

  const viewBlock = (v, topic) => {
    // 依據只有一條、而且就是摘要那一句時不再列一次（那一條的流派和出處接在摘要下面）
    const extra = v.evidence.length > 1 || v.evidence[0].detail !== v.finding;
    // 每個系統的區塊帶 id（一列裡同一個系統只會出現一次）：「列 > 收合 > 系統 > 依據」有 5 層，
    // 沒有 id 時 design-qa 只往上找 4 層組代號，不同列的「依據」會組成同一個代號、量錯焦點
    return h('div', { class: `cross-view ${TONE[v.direction]}`, id: `cross-${topic}-${v.system}` },
      h('div', { class: 'hour-head' }, h('b', { text: v.name }), h('span', { class: 'muted small', text: v.period.label }),
        h('span', { class: `ly-level ${LV[v.direction]}`, text: DIR_WORD[v.direction] })),
      h('p', { class: 'small', text: v.finding }),
      extra ? null : citeLine(v.evidence[0], v),
      DATA_NOTE[v.data] ? h('p', { class: 'muted small', text: DATA_NOTE[v.data] }) : null,
      extra ? h('details', { class: 'cross-evidence' }, h('summary', { text: `依據（${v.evidence.length} 條）` }),
        h('ul', { class: 'reasons' }, v.evidence.map((e) => h('li', { class: TONE[e.dir] },
          h('span', { class: 'note', text: e.detail }),
          // 行運的規則名稱（「行運天王星 合相 本命天頂」）就是那句話的開頭，不再重複一次
          h('span', { class: 'muted small', text: `（${[DIR_WORD[e.dir], e.detail.includes(e.rule) ? null : e.rule, e.source].filter(Boolean).join('・')}）` }),
          citeLine(e, v))))) : null);
  };

  const rowBlock = (row, systems) => {
    const silent = row.able.filter((id) => !row.views.some((v) => v.system === id && v.direction !== 'info'))
      .map((id) => systems.find((s) => s.id === id).name);
    // 只有大環境的列（例如交通只有農民曆宜出行）不寫「0 個系統」
    const count = [row.views.length ? `${row.views.length} 個系統` : '', row.env.length ? `大環境 ${row.env.length} 則` : ''].filter(Boolean).join('＋');
    return h('li', { class: `cross-row cls-${row.cls}${row.direction ? ` dir-${row.direction}` : ''}`, id: `cross-row-${row.topic}` },
      h('div', { class: 'hour-head' }, h('b', { text: row.label }), h('span', { class: `badge ${badgeClass(row)}`, text: row.badge })),
      h('p', { class: 'cross-conclusion', text: row.conclusion }),
      h('ul', { class: 'cross-advice' }, row.advice.map((a) => h('li', { text: a }))),
      count ? h('details', { class: 'more cross-detail' }, h('summary', { text: `各系統怎麼說（${count}）` }),
        row.views.map((v) => viewBlock(v, row.topic)),
        silent.length ? h('p', { class: 'muted small', text: `${silent.join('、')}：這段期間在這個主題沒有好壞的訊號。` }) : null,
        row.env.length ? h('div', { class: 'cross-env' }, h('h4', { text: '大環境（大家都一樣，不算進比較）' }), row.env.map((v) => viewBlock(v, row.topic))) : null) : null);
  };

  function paint() {
    const [prevText, nextText] = STEP_LABEL[type];
    prevBtn.textContent = `‹ ${prevText}`;
    nextBtn.textContent = `${nextText} ›`;
    prevBtn.disabled = isoDate(date) <= isoDate(birth);
    nextBtn.disabled = isoDate(date) >= isoDate(LAST);
    todayBtn.hidden = isoDate(date) === isoDate(clamp(today, birth));
    note.textContent = `${rolesLine(type)}${X.PERIOD_NOTE[type]}`;
    fill(answer);
    fill(gapBox);
    let r;
    try {
      r = compute();
    } catch (err) {
      // 寫在外面看得到的「要注意的主題」；逐題的卡整塊收起來。以前只寫在收著的摺疊裡，外面是一排只剩標題的卡
      const msg = `這一段算不出來（${err && err.message ? err.message : '計算錯誤'}）：換一天再試，或按「回到今天」。`;
      for (const box of [periods, warnBody]) fill(box, h('p', { class: 'warn', text: msg }));
      topicsBox.hidden = true;
      return;
    }
    topicsBox.hidden = false;
    const [overall] = r.rows;
    fill(answer, h('div', { class: 'hour-head' }, h('b', { text: r.label }), h('span', { class: `ly-level ${LEVEL_LV[r.verdict.level]}`, text: overall.badge })),
      h('p', { text: overall.conclusion }));
    const gap = gapCross(r.systems);
    fill(gapBox, gap ? h('p', { class: 'muted fine data-gap', text: gap }) : null);
    fill(periods, h('ul', { class: 'cross-systems' }, r.systems.map(sysLine)));
    fill(warnBody, r.warnings.length
      ? h('ul', { class: 'reasons cross-warn-list' }, r.warnings.map((w) => h('li', { class: 'tone-bad' },
        h('div', { class: 'hour-head' }, h('b', { text: w.label }), h('span', { class: `badge ${LEVEL_BADGE[w.level]}`, text: LEVEL_LABEL[w.level] })),
        h('span', { text: w.text }))))
      : h('p', { class: 'muted', text: '這段期間沒有系統說要小心的主題。' }));
    // 每個主題都分到一張（tests/cross-analysis.test.js 檢查），換期間時三張一起重畫
    topicCards(r.life);
    groupBodies.forEach((body, i) => fill(body, h('ol', { class: 'cross-rows' },
      r.rows.filter((row) => TOPIC_GROUPS[i].ids.includes(row.topic)).map((row) => rowBlock(row, r.systems)))));
    fill(basisBody, X.basisOf(r, opts).map((b) => h('div', { class: 'cross-basis-sys', id: `cross-basis-${b.id}` },
      h('h4', { text: b.name }),
      b.available ? [
        h('p', { class: 'fine', text: `流派：${b.schools.join('、')}` }),
        b.cites.length ? h('p', { class: 'fine', text: `出處：${b.cites.join('；')}` }) : null,
        b.dates ? h('p', { class: 'fine', text: `換年換日：${b.dates}` }) : null,
        b.limits.map((t) => h('p', { class: 'fine', text: `限制：${t}` })),
      ] : h('p', { class: 'muted small', text: b.reason }))));
  }

  const head = h('section', { class: 'card feature', id: 'cross-intro' },
    cardHead(h, 'compass', `${p.name}的交叉分析`, '先看這段時間的答案，再看各系統在每個主題怎麼說'),
    segmented({ name: 'cross-period', label: '看多長的一段', value: type, options: X.PERIOD_TYPES, onChange: (v) => { type = v; save('crossPeriod', v); paint(); } }),
    h('div', { class: 'cross-date' }, h('label', { class: 'field' }, h('span', { class: 'field-label', text: '以哪一天為準' }), dateInput)),
    h('div', { class: 'actions cross-step' }, prevBtn, nextBtn, todayBtn),
    answer,
    note,
    gapBox,
    prof.edgeNote ? h('p', { class: 'warn', text: prof.edgeNote }) : null,
    h('details', { class: 'more', id: 'cross-periods' }, h('summary', { text: '各系統看的期間（起訖不一樣）' }), periods));
  const warnCard = h('section', { class: 'card', id: 'cross-warn' },
    cardHead(h, 'bell', '要注意的主題', '有系統說要小心的，主要看的系統提醒的排前面'), warnBody);
  paint();
  // 三張包在一個 #cross-topics 裡：「跳到」會把裡面的三張各列一顆。
  // 外面留期間選擇和「要注意的主題」（結論）；各主題逐系統的對照是推算過程，收進命盤頁的摺疊
  return [head, warnCard, asProcess(topicsBox)];
}
