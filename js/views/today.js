// 「運勢」：打開 App 第一眼看到的那一頁。2026-12-22 起「今日」和「時運」合成這一頁（使用者：「今日、時運是不是有點雷同，是否可以合併」）：
// 以前兩頁各算各的，60 人 × 122 天試算有四分之一的日子一頁說順、另一頁說平或要守。
//
// 由上到下：7 格時間列（接下來哪一天順、哪一天要守，點了看那一天）→ 今天／這個月／今年 → 主卡（等級、為什麼、老師說）
// → 昨天過得怎麼樣 → 看推算過程 → 挑日子（擇日、近期提醒、農民曆）。後面兩條收起來，打開才下載、才做卡（ui/fold.js 的 lazyFold）。
// 使用者（2026-12-13）：「平時我要的是老師說的結果」。
//
// 這個檔只管外框和切換：一天的內容在 day-panel.js，這個月、今年在 span-panel.js（第一次切過去才下載，要排紫微）。
// 全部在手機上計算，不送出任何資料。農曆、八字的模組比較大，先顯示骨架，載入完再補上內容。

import { h, fill, segmented } from '../ui/dom.js';
import { lazyFold, reloadCard } from '../ui/fold.js';
import { reveal, swapIn } from '../ui/motion.js';
import { isSpeaking, stopSpeaking } from '../ui/speak.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { mainSunSign } from '../core/zodiac.js';

const UNITS = [{ value: 'day', label: '今天' }, { value: 'month', label: '這個月' }, { value: 'year', label: '今年' }];
const STRIP = { day: '接下來 7 天', month: '接下來 7 個月', year: '接下來 7 年' };

function loadModules() {
  return Promise.all([
    import('../core/bazi.js'),
    import('./day-panel.js'),
    import('./day-log-card.js'),
    import('../ui/verdict-card.js'),
    // 下面這些是 day-panel.js 要的：一起先要，手機不用等它下載完才發現還要再下載
    import('../core/timing.js'),
    import('../core/windfall.js'),
    import('../core/daily.js'),
    import('../core/calendar.js'),
    import('../core/numerology.js'),
    import('../core/today-master.js'),
    import('../core/today-story.js'),
    import('../core/timing-life.js'),
  ]);
}

const bone = (height) => h('div', { class: 'skeleton', style: { height } });
const skeleton = () => h('section', { class: 'card feature' }, bone('118px'), h('div', { class: 'skeleton', style: { width: '70%' } }));

export function mountToday(root, ctx) {
  let token = 0;
  // 現在看哪一段：哪種長度、第幾格。換人照舊看同一段（比較家人同一天）；關掉 App 再開一律從今天開始
  const at = { unit: 'day', i: 0 };
  let show = () => {};

  async function render() {
    token += 1;
    const my = token;
    // 換人或資料更新會重畫：舊的朗讀停掉，免得唸的是上一個人的內容
    if (isSpeaking()) stopSpeaking();
    show = () => {};
    fill(root, skeleton(), h('section', { class: 'card' }, bone('64px')), h('p', { class: 'muted center small', text: '計算運勢中…' }));
    try {
      const mods = await loadModules();
      if (my === token) page(mods, my);
    } catch (err) {
      // 算到一半出錯也要接：以前只接下載不到，算錯時畫面永遠停在「計算運勢中…」
      const card = my === token && reloadCard(err, '運勢');
      if (card) fill(root, card);
    }
  }

  function page([{ buildBazi }, { dayPanel, dateLine }, LOG, { spanStrip, stripSkeleton }], my) {
    const person = ctx.getActive();
    const input = person ? ctx.inputOf(person) : null;
    const natal = ctx.getNatal();
    const settings = ctx.getSettings();
    // 一天從哪裡的半夜起算看使用者在哪裡（台灣），不看出生地的時區（core/verdict.js 同一條規則）
    const today = zoneToday(DEFAULT_TZ);
    const bazi = input ? buildBazi(input, { gender: person.gender || null, sect: settings.sect, solarTime: settings.solarTime, today }) : null;
    const base = { ctx, person, input, natal, bazi, today, name: person && !person.self ? person.name : '你', signIndex: mainSunSign(natal) };
    const day = dayPanel(base);
    const pick = lazyFold({
      key: 'pick',
      label: '挑日子',
      titles: ['想做的事挑哪天', '近期提醒', '農民曆與時辰吉凶'],
      holds: ['choose-day', 'reminders', 'almanac'],
      build: () => import('./pick-day.js').then((m) => m.pickDayCards(base)),
    });
    if (!bazi) return void fill(root, ...reveal([welcomeCard(person, dateLine(today)), day.fold(0), pick]));

    const strip = h('div');
    const body = h('div', { class: 'span-body' });
    // 換到別的長度一律從第一格看起：按「今天」就是今天，不會停在上次點的 12/25
    const seg = segmented({ name: 'span', label: '看哪一段時間', value: at.unit, options: UNITS, onChange: (unit) => go(unit, 0) });
    // 看的是 12/26 時那顆鈕寫著「12/26」、本來就選著：再按一次瀏覽器不會發 change，要自己接，不然回不到今天
    seg.addEventListener('click', (e) => { if (at.i && e.target.value === at.unit) go(at.unit, 0); });
    let steps = 0;
    // 這個月、今年的面板：還在下載時是 Promise，好了就換成面板本身（再按才不會又閃一次骨架）；失敗的不留著，確認網路後再按一次就重來
    let span = null;
    const panelOf = (unit) => {
      if (unit === 'day') return day;
      span ||= import('./span-panel.js').then((m) => m.spanPanel(base)).then((p) => { span = p; return p; }, (err) => { span = null; throw err; });
      return span;
    };

    function go(unit, i) {
      Object.assign(at, { unit, i });
      return show();
    }

    // 只換時間列和下面那幾塊，切換鈕和挑日子不動：按過的鈕還在原地，鍵盤和讀螢幕軟體不會被丟回頁首
    show = async () => {
      steps += 1;
      const step = steps;
      if (isSpeaking()) stopSpeaking();
      const { unit, i } = at;
      paintSeg(seg, unit, null);
      let panel;
      try {
        panel = panelOf(unit);
        if (panel instanceof Promise) {
          fill(strip, stripSkeleton());
          strip.dataset.unit = '';
          fill(body, skeleton());
          panel = await panel;
        }
        if (my !== token || step !== steps) return;
        const cells = panel.cells(unit);
        const same = strip.dataset.unit === unit;
        if (same) strip.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
        else fill(strip, spanStrip(cells, { at: i, label: STRIP[unit], onPick: (k) => go(unit, k) }));
        strip.dataset.unit = unit;
        paintSeg(seg, unit, i ? cells[i].name : null);
        fill(body, panel.card(i, unit), unit === 'day' && !i ? LOG.askCard({ person, today }) : null, panel.fold(i, unit));
        if (body.isConnected) swapIn(body);
      } catch (err) {
        const card = my === token && step === steps && reloadCard(err, '這一段的運勢');
        if (!card) return;
        strip.dataset.unit = '';
        fill(strip);
        fill(body, card);
      }
    };
    show();
    fill(root, ...reveal([strip, seg, body, pick]));
  }

  ctx.onProfile(render);
  render();
  return {
    refresh: render,
    /**
     * 別的地方連過來（找功能、老師卡的「搭配看」）：unit 換到哪種長度（從第一格看起），focus 捲到哪一張卡。
     * 挑日子那一條不分長度，只給 focus 就好
     */
    open({ unit, focus }) {
      if (unit && UNITS.some((u) => u.value === unit) && (unit !== at.unit || at.i)) {
        Object.assign(at, { unit, i: 0 });
        show();
      }
      if (focus) import('../ui/scroll-to.js').then((m) => m.scrollToSection(focus));
    },
  };

  /** 沒填生日，或存的生日讀不出來（手動改過的備份檔）：先請人去填，下面照樣看得到今天的吉時、挑日子和農民曆 */
  function welcomeCard(person, dateText) {
    return h('section', { class: 'card feature', id: 'today-welcome' },
      h('div', { class: 'kicker', text: 'WELCOME' }),
      h('p', { class: 'muted fine', text: dateText }),
      h('h2', { text: person ? `${person.name}的生日讀不出來` : '輸入生日，打開你的專屬運勢' }),
      h('p', { text: person ? '到「我的」把生日重新填一次，運勢就會回來。' : '有了生日，就能看今天、這個月、今年順不順，什麼時間做什麼。資料只存在這支手機。' }),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', text: '去填生日', onclick: () => ctx.go('me') })));
  }
}

/** 切換鈕：選到哪個；看的不是第一格時，那顆鈕寫出是哪一段（12/25、1 月、2027），免得上面寫「今天」、卡片講的是 12/25 */
function paintSeg(seg, unit, name) {
  seg.querySelectorAll('input').forEach((el) => { el.checked = el.value === unit; });
  seg.querySelectorAll('label').forEach((el, k) => { el.textContent = (UNITS[k].value === unit && name) || UNITS[k].label; });
}
