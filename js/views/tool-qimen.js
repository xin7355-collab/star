// 命盤 → 奇門遁甲（七大系統工作包 10）：這個時辰往哪走順、自己順不順、這一天哪個時辰最順。
// 排盤和吉凶在 core/qimen.js（純函式、有單元測試、和外部排盤逐盤對照過），老師的話在 core/qimen-master.js；
// 這裡只做三件事：選時間（預設現在，一律台灣時間）、把老師的話和這一天 13 個時辰畫在外面、九宮盤收進「看推算過程」。
// V2 第 5 輪 5B：以前一打開就是九宮盤和定局術語，要自己一格一格點才看得到「適合做什麼」。
// 不存任何東西：盤是「時間」的，不是個人資料；年命用八字的年柱（立春換年），只在畫面上算。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { asProcess } from '../ui/fold.js';
import { inPlace } from '../ui/in-place.js';
import { order, settle, swapIn } from '../ui/motion.js';
import { DEFAULT_TZ, wallFields } from '../core/tz.js';
import { addDays, isoDate, MIN_YEAR, MAX_YEAR } from '../core/date.js';
import { lifeAt } from '../core/age.js';
import { HOUR_SLOTS, slotOfHour } from '../core/hour-windows.js';
import { buildBazi } from '../core/bazi.js';
import { qimenChart, palaceReading, yearLife, goodDirections, chartNotes } from '../core/qimen.js';
import { STAR, DOOR, GOD, STEM, QIMEN_HELP, QIMEN_SCHOOLS } from '../core/qimen-texts.js';
import { qimenMaster } from '../core/qimen-master.js';
import { basisText } from '../core/sources.js';
import { dirShaNote } from '../core/year-sha.js';

// 上南下北（奇門排盤的傳統擺法，和其他奇門軟體、老師的盤一樣）：巽離坤／震中兌／艮坎乾
const LAYOUT = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const FIRST = { y: MIN_YEAR, m: 1, d: 1 };
const LAST = { y: MAX_YEAR, m: 12, d: 31 };
const LUCK_CLASS = { good: 'tone-good', bad: 'tone-bad', mid: 'tone-info' };
const TONE_BADGE = { good: 'good', mid: '', bad: 'danger' };
// 老師講的「這一天哪個時辰最順」只挑醒著的時辰：早上 7 點（辰時）到晚上 11 點（亥時）；23 點到 5 點是睡覺時間
const AWAKE = ['chen', 'si', 'wu', 'wei', 'shen', 'you', 'xu', 'hai'];
const NIGHT = ['zi0', 'chou', 'yin', 'zi1'];
const pad = (n) => String(n).padStart(2, '0');
const inRange = (t) => isoDate(t) >= isoDate(FIRST) && isoDate(t) <= isoDate(LAST);
const slotOf = (t) => HOUR_SLOTS.find((s) => s.id === slotOfHour(t.h));
const dayOf = (t) => ({ y: t.y, m: t.m, d: t.d });
const nowTw = () => {
  // 手機時區不是台灣時也用台灣時間（萬年曆的節氣時刻是台灣時間）
  const w = wallFields(Date.now(), DEFAULT_TZ);
  return { y: w.y, m: w.m, d: w.d, h: w.h, mi: w.mi };
};
/** 'YYYY-MM-DD HH:mm' → 時間欄位 */
const parseStamp = (st) => {
  const [y, m, d, hh, mi] = st.split(/[- :]/).map(Number);
  return { y, m, d, h: hh, mi };
};
/** 往後幾分鐘：跨日、跨月、跨年交給 Date 算 */
function addMinutes({ y, m, d, h: hh, mi }, n) {
  const t = new Date(Date.UTC(y, m - 1, d, hh, mi + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() };
}
const sameChart = (a, b) => a.pillars.day === b.pillars.day && a.pillars.hour === b.pillars.hour && a.term === b.term;
const dayText = (t) => `${t.y} 年 ${t.m} 月 ${t.d} 日`;
/** 節氣交接的時刻：子時跨過午夜，交接落在另一天時帶日期 */
const edgeAt = (edge, t) => (edge.full.slice(0, 10) === isoDate(t) ? edge.at : `${Number(edge.full.slice(5, 7))} 月 ${Number(edge.full.slice(8, 10))} 日 ${edge.at}`);
/** 老師講日子的講法：今天、明天、後天，其他寫日期（不同年才寫年份） */
function dayName(t, now) {
  const near = ['今天', '明天', '後天'].find((_, i) => isoDate(addDays(dayOf(now), i)) === isoDate(t));
  return near || (t.y === now.y ? `${t.m} 月 ${t.d} 日` : dayText(t));
}

export async function drawQimen(p, input, opts) {
  const sect = opts.sect === 2 ? 2 : 1;
  const chartOf = (t) => qimenChart(t, { sect });
  // 年命看出生年的天干：八字年柱（立春換年），和八字命盤同一套設定
  const bz = buildBazi(input, opts);
  const yearGz = bz.ok ? bz.pillars[0].gan + bz.pillars[0].zhi : null;
  const age = lifeAt(input.date.y, opts.today.y);
  // 出生時刻靠近立春：年柱可能是另一個，年命也跟著換（有時間時另一個年柱在 edges，沒有時間時只有一句提醒）
  const altYear = bz.ok && bz.edges.month && bz.edges.month.pillars ? bz.edges.month.pillars.年柱 || null : null;
  const lichunNote = bz.ok && !input.time ? bz.uncertain.find((u) => u.includes('年柱')) || null : null;

  let when = nowTw();
  // exact：剛打開或按「現在」用實際的時分；選時辰時用那個時辰的代表時間（和吉時表同一套）
  let exact = true;
  let picked = null;
  let cells = [];
  let current = null;
  let life = null;
  let painted = false;

  const dateInput = h('input', {
    type: 'date', 'aria-label': '日期', min: isoDate(FIRST), max: isoDate(LAST), value: isoDate(when),
    onchange: (e) => {
      const [y, m, d] = String(e.target.value).split('-').map(Number);
      // 清空或打到一半（iPhone 的日期選單可以按「清除」）：留在原本的日期
      if (!y || !m || !d || !inRange({ y, m, d })) { e.target.value = isoDate(when); return; }
      const s = slotOf(when);
      go({ y, m, d, h: s.h, mi: s.mi }, false, dateInput);
    },
  });
  const slotSel = h('select', {
    'aria-label': '時辰',
    onchange: (e) => {
      const s = HOUR_SLOTS.find((x) => x.id === e.target.value);
      go({ ...dayOf(when), h: s.h, mi: s.mi }, false, slotSel);
    },
  }, HOUR_SLOTS.map((s) => h('option', { value: s.id, text: `${s.label}（${s.range}）` })));
  // 上一個／下一個時辰：老師卡下面一排，九宮盤裡也一排（看盤的人一格一格往後翻，不用捲回上面）
  const steps = [];
  function stepRow() {
    const prev = h('button', { type: 'button', class: 'btn small ghost', text: '‹ 上一個時辰', onclick: () => go(neighbor(-1), false, row) });
    const next = h('button', { type: 'button', class: 'btn small ghost', text: '下一個時辰 ›', onclick: () => go(neighbor(1), false, row) });
    const now = h('button', { type: 'button', class: 'btn small', text: '現在', onclick: () => go(nowTw(), true, row) });
    const row = h('div', { class: 'actions' }, prev, next, now);
    steps.push({ prev, next });
    return row;
  }
  const masterBox = h('div', { id: 'qimen-master' });
  const hoursBox = h('div');
  const said = h('p', { class: 'say', 'aria-live': 'polite' });
  const edgeNote = h('div');
  const summary = h('div', { class: 'qm-summary' });
  const gridBox = h('div');
  const goodLine = h('p', { class: 'qm-good' });
  const detail = h('div', { class: 'hour-detail qm-detail', 'aria-live': 'polite' });
  const lifeBody = h('div');

  /** 換時間：老師卡在上面、九宮盤在下面，整頁一起換；按的那一塊（from）留在手指下面 */
  function go(t, isExact, from) {
    if (!t) return;
    when = t;
    exact = isExact;
    picked = null;
    inPlace([() => from], paint);
  }

  /** 上一個／下一個時辰：23 點換日時，晚子和隔天的早子是同一個時辰、同一張盤，跳過去，免得按了畫面沒變 */
  function neighbor(dir) {
    const cur = chartOf(when);
    let day = dayOf(when);
    let i = HOUR_SLOTS.indexOf(slotOf(when));
    for (let k = 0; k < 3; k += 1) {
      i += dir;
      if (i < 0 || i >= HOUR_SLOTS.length) {
        day = addDays(day, dir);
        i = dir > 0 ? 0 : HOUR_SLOTS.length - 1;
      }
      if (!inRange(day)) return null;
      const t = { ...day, h: HOUR_SLOTS[i].h, mi: HOUR_SLOTS[i].mi };
      if (!sameChart(chartOf(t), cur)) return t;
    }
    return null;
  }

  /**
   * 節氣交接落在這個時辰裡：同一個時辰的前後半段是兩張盤，給一個按鈕換到另一邊。
   * 交接時刻帶秒（例如 10:52:32）：10:52 還是交接前、10:53 已經是交接後；另一邊不到一分鐘、或換過去不是同一個時辰就不給按鈕
   */
  function otherSide(c) {
    const toAfter = c.term === c.edge.before;
    const at = parseStamp(c.edge.full);
    const t = toAfter ? addMinutes(at, 1) : at;
    try {
      const o = chartOf(t);
      return o.pillars.hour === c.pillars.hour && o.term === (toAfter ? c.edge.after : c.edge.before) ? { t, term: o.term } : null;
    } catch {
      return null; // 1900 年初、2100 年底超出可以排的範圍
    }
  }

  function edgeEl(c) {
    if (!c.edge) return null;
    const o = otherSide(c);
    return h('div', { class: 'qm-edge' },
      h('p', { class: 'warn', text: `這個時辰在 ${edgeAt(c.edge, when)} 換節氣（${c.edge.before}換成${c.edge.after}），前後是兩張不同的盤：現在講的是${c.term}那一邊。` }),
      o ? h('button', { type: 'button', class: 'btn small ghost', text: `看${o.term}那一邊的盤`, onclick: () => go(o.t, true, masterBox) }) : null);
  }

  /** 看的時辰是現在、還沒到、已經過了：同一張盤就是現在（晚子和隔天的早子是同一個時辰） */
  function tenseOf(c, now) {
    if (sameChart(c, chartOf(now))) return 'now';
    const key = (t) => `${isoDate(t)} ${pad(t.h)}:${pad(t.mi)}`;
    return key(when) > key(now) ? 'ahead' : 'past';
  }

  /** 一天 13 個時辰各自的盤和年命（每個時辰用代表時間，和吉時表同一套） */
  const slotsOf = (day) => HOUR_SLOTS.map((s, i) => {
    const t = { ...day, h: s.h, mi: s.mi };
    const c = chartOf(t);
    const r = yearLife(c, yearGz);
    return { id: s.id, label: s.label, name: s.name, range: s.range, order: i, t, edge: c.edge, term: c.term, tone: r.tone, word: r.word, score: r.score, kong: r.kong, dir: r.dir, door: c.palaces[r.p].door };
  });

  const awakeOf = (slots) => slots.filter((s) => AWAKE.includes(s.id));

  /** 往後一週裡，第一個有順的時辰的日子（老師說「要緊的事排到明天，巳時最順」） */
  function nextGood(day, now) {
    for (let i = 1; i <= 7; i += 1) {
      const d = addDays(day, i);
      if (!inRange(d)) return null;
      const hours = awakeOf(slotsOf(d));
      if (hours.some((s) => s.tone === 'good')) return { hours, label: dayName(d, now) };
    }
    return null;
  }

  /** 老師講「這一天哪個時辰最順」要的清單：看今天只列還沒過完的；今天醒著的時辰都過了就看明天 */
  function dayFor(slots, now) {
    let day = dayOf(when);
    let hours = awakeOf(slots);
    let rest = false;
    if (isoDate(day) === isoDate(now)) {
      hours = hours.filter((s) => s.t.h + 1 > now.h);
      rest = hours.length > 0;
      if (!rest) {
        day = addDays(day, 1);
        if (!inRange(day)) return null;
        hours = awakeOf(slotsOf(day));
      }
    }
    const past = isoDate(day) < isoDate(now);
    const next = past || hours.some((s) => s.tone === 'good') ? null : nextGood(day, now);
    return { hours, label: dayName(day, now), rest, past, next };
  }

  function masterEl(c, slots, now) {
    const s = slotOf(when);
    const tense = tenseOf(c, now);
    const alt = altYear ? yearLife(c, altYear) : null;
    const m = qimenMaster({ chart: c, life, age, tense, night: NIGHT.includes(s.id), day: slots ? dayFor(slots, now) : null, slot: s.id });
    return masterCard({
      sub: `${tense === 'now' ? '現在・' : `${dayName(when, now)} `}${s.label}（${s.range}）`,
      verdict: m.verdict,
      points: m.points,
      closing: m.closing,
      basis: basisText(m.basis, opts),
      notice: [
        edgeEl(c),
        yearGz ? null : h('p', { class: 'warn', text: `排不出${p.name}的出生年（${bz.error || '生日資料不完整'}），只能講方向：請到「我的」確認生日。` }),
        // 立春前後出生：老師說的「你自己」可能是另一種（年命跟著出生年走）
        alt && alt.word !== life.word ? h('p', { class: 'warn', text: `出生時刻靠近立春，算哪一年生的有兩種排法：換成另一種，這個時辰是「${alt.word}」。` }) : null,
        lichunNote ? h('p', { class: 'warn', text: '出生那天剛好是立春，少了出生時間，算哪一年生的還不能確定：補上時間，「你自己」和「哪個時辰順」才準。' }) : null,
      ],
      fullOpen: !!masterBox.querySelector('details.master-full')?.open,
      span: false,
    });
  }

  function cellEl(c, n) {
    const q = c.palaces[n];
    if (n === 5) {
      return h('div', { class: 'qm-cell qm-mid' },
        h('small', { text: '中五宮' }), h('span', { class: 'qm-stem', text: `地盤 ${q.earth}` }), h('small', { text: '寄在坤二宮' }));
    }
    const r = palaceReading(c, n);
    const marks = [life && life.p === n ? ['life', '命'] : null, q.zhishi ? [null, '值使'] : null, q.kong ? [null, '空'] : null, q.horse ? [null, '馬'] : null].filter(Boolean);
    const told = marks.map(([, t]) => ({ 命: `${p.name}的年命在這裡`, 值使: '值使門在這裡', 空: '旬空', 馬: '驛馬' }[t]));
    return h('button', {
      type: 'button',
      class: `qm-cell ${r.tone}`,
      'aria-pressed': 'false',
      'aria-label': `${q.dir}${q.gua}宮：${q.god}、${q.star}${q.star2 ? `帶${q.star2}` : ''}、${q.door}，天盤${q.sky}${q.sky2 || ''}、地盤${q.earth}，${r.word}${told.length ? `；${told.join('、')}` : ''}`,
      dataset: { p: String(n) },
      onclick: () => pick(n),
    },
    h('small', { text: `${q.dir}・${q.gua}` }),
    h('span', { class: 'qm-god', text: q.god }),
    h('span', { class: 'qm-star', text: q.star }, q.star2 ? h('small', { text: '＋禽' }) : null),
    h('b', { class: `qm-door ${DOOR[q.door].luck}`, text: q.door }),
    h('span', { class: 'qm-stem', text: `${q.sky}${q.sky2 || ''}／${q.earth}` }),
    h('span', { class: 'qm-marks' }, marks.map(([cls, t]) => h('i', { class: cls, text: t }))));
  }

  /** 點一格：只換選取和下面的說明，不重畫整張盤（格子不會再跳一次進場動畫） */
  function pick(n) {
    picked = n;
    for (const b of cells) b.setAttribute('aria-pressed', String(b.dataset.p === String(n)));
    const c = current;
    const q = c.palaces[n];
    const r = palaceReading(c, n);
    const lucks = [DOOR[q.door].luck, STAR[q.star].luck, ...(q.star2 ? [STAR[q.star2].luck] : []), GOD[q.god].luck];
    const stem = (label, x) => h('li', { class: 'tone-info' }, h('b', { text: `${label}${x}（${STEM[x].name}）：` }), h('span', { text: STEM[x].text }));
    fill(detail,
      h('h3', {}, h('span', { text: `${q.dir}（${q.gua}${n}宮）` }), ' ', h('span', { class: `badge ${TONE_BADGE[r.tone]}`, text: r.word })),
      life && life.p === n ? h('p', { class: 'gold say', text: `${p.name}的年命在這一宮。` }) : null,
      h('ul', { class: 'reasons' }, r.lines.map((t, i) => h('li', { class: LUCK_CLASS[lucks[i]], text: t }))),
      h('ul', { class: 'reasons' }, stem('天盤', q.sky), q.sky2 ? stem('天禽帶的天盤', q.sky2) : null, stem('地盤', q.earth)),
      r.notes.map((t) => h('p', { class: 'muted say', text: t })));
  }

  function lifeEl(c, timeText) {
    const q = c.palaces[life.p];
    const lucks = [DOOR[q.door].luck, STAR[q.star].luck, ...(q.star2 ? [STAR[q.star2].luck] : []), GOD[q.god].luck];
    const alt = altYear ? yearLife(c, altYear) : null;
    return [
      h('p', {}, h('span', { text: `${yearGz}年生，年命是「${life.stem}」${life.hidden ? `（甲年的甲不上盤，藏在${life.stem}下面）` : ''}；${timeText}落在${life.dir}（${life.gua}宮）` }), ' ',
        h('span', { class: `badge ${TONE_BADGE[life.tone]}`, text: life.word })),
      h('ul', { class: 'reasons' }, life.lines.map((t, i) => h('li', { class: LUCK_CLASS[lucks[i]], text: t }))),
      life.notes.map((t) => h('p', { class: 'muted say', text: t })),
      alt ? h('p', { class: 'warn', text: `出生時刻靠近立春：年柱也可能是${altYear}，那樣年命是「${alt.stem}」，這個時辰落在${alt.dir}（${alt.word}）。` }) : null,
      lichunNote ? h('p', { class: 'warn', text: `${lichunNote}年命也跟著不同，補上出生時間才能確定。` }) : null,
    ];
  }

  /** 這一天 13 個時辰，年命那一宮順不順（點一個時辰，老師的話和九宮盤一起換） */
  function stripEl(slots, now) {
    const nowSlot = isoDate(now) === isoDate(when) ? slotOfHour(now.h) : null;
    const sel = slotOfHour(when.h);
    const buttons = slots.map((s) => h('button', {
      type: 'button',
      class: `hour${s.tone === 'good' ? ' good' : s.tone === 'bad' ? ' bad' : ''}${s.id === nowSlot ? ' now' : ''}`,
      'aria-label': `${s.label}（${s.range}）：年命在${s.dir}，${s.word}`,
      'aria-pressed': String(s.id === sel),
      dataset: { slot: s.id },
      onclick: () => {
        go(s.t, false, hoursBox);
        // 整排重畫，剛剛按的那顆換成新的一顆：鍵盤、讀螢幕軟體的焦點放回同一格
        hoursBox.querySelector(`[data-slot="${s.id}"]`)?.focus({ preventScroll: true });
      },
    }, h('span', { text: s.name })));
    order(buttons);
    return [
      h('h3', { text: `${when.m} 月 ${when.d} 日，哪個時辰對你順` }),
      h('div', { class: 'hours qm-hours', role: 'group', 'aria-label': '這一天各時辰順不順' }, buttons),
      h('p', { class: 'fine muted' },
        h('span', { class: 'legend-dot', style: { background: 'var(--c-positive)' } }), '順',
        h('span', { class: 'legend-dot', style: { background: 'var(--track)' } }), '平',
        h('span', { class: 'legend-dot', style: { background: 'var(--c-risk)' } }), '卡'),
    ];
  }

  function paint() {
    dateInput.value = isoDate(when);
    slotSel.value = slotOfHour(when.h);
    let c;
    try {
      c = chartOf(when);
    } catch (err) {
      const msg = `這個時間排不出來（${err && err.message ? err.message : '計算錯誤'}）：換一個日期或時辰，或按「現在」。`;
      fill(masterBox, h('section', { class: 'card' }, h('p', { class: 'warn', text: msg })));
      for (const box of [hoursBox, said, edgeNote, summary, gridBox, goodLine, detail, lifeBody]) fill(box);
      if (lifeCard) lifeCard.hidden = true; // 沒有盤就沒有年命，不留一張只剩標題的卡
      return;
    }
    const now = nowTw();
    current = c;
    life = yearGz ? yearLife(c, yearGz) : null;
    const slots = yearGz ? slotsOf(dayOf(when)) : null;
    const goods = goodDirections(c);
    // 預設看最順的方向（就是老師說的「往…最順」）；年命那一宮在下面的年命卡講，兩邊不重複
    if (picked === null) picked = goods[0].p;
    const noPrev = !neighbor(-1);
    const noNext = !neighbor(1);
    for (const x of steps) { x.prev.disabled = noPrev; x.next.disabled = noNext; }
    const s = slotOf(when);
    const timeText = exact ? `${pad(when.h)}:${pad(when.mi)}（${s.label}）` : `${s.label}（${s.range}）`;
    const at = (n) => `${c.palaces[n].dir}（${c.palaces[n].gua}）`;
    fill(masterBox, masterEl(c, slots, now));
    fill(hoursBox, slots ? stripEl(slots, now) : null);
    said.textContent = `${s.label}（${s.range}）：${life ? `你自己${{ good: '順', mid: '平平', bad: '卡卡的' }[life.tone]}，` : ''}往${goods[0].dir}最順。`;
    // 這一天有時辰跨節氣：那一格只能講一邊，寫清楚是哪一邊（點進去，老師的話下面有按鈕換到另一邊）
    fill(edgeNote, (slots || []).filter((x) => x.edge).map((x) => h('p', { class: 'muted small', text: `${x.label}（${x.range}）在 ${edgeAt(x.edge, when)} 換節氣（${x.edge.before}換成${x.edge.after}），這一格照 ${pad(x.t.h)}:${pad(x.t.mi)} 的講。` })));
    fill(summary,
      h('h3', { text: `${dayText(when)} ${timeText}` }),
      h('p', { class: 'gold', text: `${c.term}・${c.yang ? '陽遁' : '陰遁'} ${c.ju} 局・${c.yuan}元` }),
      h('p', { class: 'small', text: `四柱：${c.pillars.year}年 ${c.pillars.month}月 ${c.pillars.day}日 ${c.pillars.hour}時` }),
      h('p', { class: 'small', text: `${c.term}在 ${c.termAt} 交接；這天的符頭是${c.futou}（${c.yuan}元），旬首${c.xun}藏在${c.xunYi}下面。` }),
      h('p', { class: 'small', text: `值符${c.zhifu.star}轉到${at(c.zhifu.at)}、值使${c.zhishi.door}轉到${at(c.zhishi.at)}；旬空${c.kong.join('')}，驛馬在${c.horse}。` }),
      chartNotes(c).map((t) => h('p', { class: 'muted say', text: t })));
    cells = LAYOUT.map((n) => cellEl(c, n));
    order(cells);
    fill(gridBox, h('div', { class: 'qm-grid', role: 'group', 'aria-label': '時家奇門九宮盤，上南下北' }, cells));
    // 換日期、換時辰：不要一格格、一張張重新浮上來（一直按「下一個時辰」時很吵），淡淡換過去就好
    if (painted) for (const box of [masterBox, hoursBox, gridBox]) { settle(box); swapIn(box); }
    painted = true;
    cells = cells.filter((b) => b.dataset.p);
    fill(goodLine, `這個時辰比較順的方向：${goods.map((r) => `${r.dir}（${r.gua}${r.kong ? '，空' : ''}）`).join('、')}。${goods.some((r) => r.kong) ? '標「空」的是旬空，好事容易落空、拖延，排在最後。' : ''}${dirShaNote(goods.map((r) => r.dir), when, now)}點格子看為什麼。`);
    pick(picked);
    if (life) fill(lifeBody, ...lifeEl(c, timeText));
    if (lifeCard) lifeCard.hidden = false;
  }

  const whenCard = h('section', { class: 'card', id: 'qimen-when' },
    cardHead(h, 'clock', '換一個時辰', '點一個時辰或選日子，老師的話跟著換'),
    hoursBox,
    said,
    edgeNote,
    stepRow(),
    h('div', { class: 'qm-when' },
      h('label', { class: 'field' }, h('span', { class: 'field-label', text: '日期' }), dateInput),
      h('label', { class: 'field' }, h('span', { class: 'field-label', text: '時辰' }), slotSel)));
  const chartCard = h('section', { class: 'card', id: 'qimen-chart' },
    cardHead(h, 'grid', '奇門遁甲盤', '八個方向的門、星、神，點一格看說明'),
    stepRow(),
    summary,
    gridBox,
    h('p', { class: 'muted small', text: '每一格由上到下：方位、八神、九星、八門、天盤干／地盤干，最下面的標記：命＝年命、值使＝值使門、空＝旬空、馬＝驛馬。綠框比較順、紅框要小心。上南下北（奇門排盤的傳統擺法），點一格看說明。' }),
    goodLine,
    detail,
    h('details', { class: 'more', id: 'qimen-help' }, h('summary', { text: '奇門遁甲怎麼看' }), QIMEN_HELP.map((t) => h('p', { class: 'small', text: t }))),
    h('details', { class: 'more', id: 'qimen-schools' }, h('summary', { text: '為什麼和別的軟體排的不一樣' }), QIMEN_SCHOOLS.map((t) => h('p', { class: 'small', text: t }))));
  const lifeCard = yearGz ? h('section', { class: 'card', id: 'qimen-life' },
    cardHead(h, 'compass', `${p.name}的年命`, '出生年的天干在盤上的哪一宮'),
    lifeBody) : null;
  paint();
  return [masterBox, whenCard, asProcess(chartCard), asProcess(lifeCard)];
}
