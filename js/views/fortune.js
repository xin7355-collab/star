// 「時運」：2026-12-13 起先講結論——選星座（下拉，預設查看的人的星座）＋一張「老師說」卡
// （分數環＋這段期間的白話：順的地方、要小心、哪天最順、對你個人的行運，由 core/period-story.js 合成）。
// 分數明細、老師卡、行運相位、太陽回歸盤、AI 短評收進「看推算過程」；近期提醒、擇日、農民曆收進另一個摺疊（ui/fold.js）。
// 使用者：「時運真的太複雜了」——以前一打開是 12 顆星座按鈕＋10 張卡，要滑 9～11 屏。
// 今日／明日／本週／本月／今年切換固定在拇指位置。農曆與八字模組在背景載入，不擋住星座運勢。

import { h, clear, segmented, scoreBar, scoreClass, fill } from '../ui/dom.js';
import { computeFortune, PERIODS, periodLabel } from '../core/fortune.js';
import { areasFor, summaryFor } from '../core/fortune-life.js';
import { SIGNS, mainSunSign } from '../core/zodiac.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { lifeAt } from '../core/age.js';
import { isoDate, addDays } from '../core/date.js';
import { aiEnabled, getAiFortune } from '../ui/ai.js';
import { load, save } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { ringTo, reveal, swapIn } from '../ui/motion.js';
import { hourTimeline, timelineList, heatGrid } from '../ui/widgets.js';
import { masterCard } from '../ui/master.js';
import { periodMaster, FIXED_DATE_FIX } from '../core/master-texts.js';
import { periodStory, scopeNote } from '../core/period-story.js';
import { basisText } from '../core/sources.js';
import { periodBasis } from '../core/master-basis.js';
import { failureText } from '../ui/stale-module.js';
import { processFold } from '../ui/fold.js';
import { storyBody } from '../ui/story.js';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const TRANSIT_TONE = { good: 'tone-good', care: 'tone-bad', mid: 'tone-info' };

export function mountFortune(root, ctx) {
  // 期間列掛在 body 底下，不放在分頁容器裡：容器有進場動畫（transform），iPhone 的 Safari 會把它當成
  // position: fixed 的定位框，期間列就浮到內容中間、擋住後面的字（使用者回報過）。只在「時運」分頁顯示（CSS）
  const periodSlot = h('div', { class: 'period-slot' });
  document.body.append(periodSlot);
  let selected = null;
  let period = load('period', 'today');
  if (!PERIODS.some((p) => p.id === period)) period = 'today';
  let almanacOffset = 0; // 農民曆看第幾天（0 = 今天）
  let activity = load('pickActivity', 'money');
  let showAllReminders = false;
  let showAllTransits = false;
  const cache = new Map();
  // 行運一次要算幾十毫秒：同一張本命盤、同一個期間只算一次（本命盤物件由 app.js 快取，換人或改生日就是新的物件）
  const transitCache = new WeakMap();
  let renderToken = 0;
  let baziMemo = { key: null, value: null };

  /** 目前查看的人的八字（給沖日、流月、擇日用）；同一個人同一組設定只算一次 */
  function activeBazi(buildBazi) {
    const person = ctx.getActive();
    const input = person ? ctx.inputOf(person) : null;
    if (!input) return null;
    const settings = ctx.getSettings();
    const key = `${person.id}|${JSON.stringify(person.raw)}|${person.gender}|${settings.sect}|${settings.solarTime}`;
    if (baziMemo.key !== key) {
      const b = buildBazi(input, { gender: person.gender || null, sect: settings.sect, solarTime: settings.solarTime, today: zoneToday(tz()) });
      baziMemo = { key, value: b.ok ? b : null };
    }
    return baziMemo.value;
  }

  function mySigns() {
    const natal = ctx.getNatal();
    if (!natal) return [];
    return natal.sun.certain ? [natal.sun.sign] : natal.sun.options;
  }

  function defaultSign() {
    return mainSunSign(ctx.getNatal());
  }

  function tz() {
    return ctx.getNatal()?.tz || DEFAULT_TZ;
  }

  /** 目前查看的人今年的年紀（age.js 的 lifeAt）：孩子、長輩的老師說和行運換講法；沒有生日照大人版 */
  function activeLife() {
    const person = ctx.getActive();
    const input = person ? ctx.inputOf(person) : null;
    return input ? lifeAt(input.date.y, zoneToday(tz()).y) : 'work';
  }

  function getFortune(sign) {
    const today = zoneToday(tz());
    const key = `${sign}|${period}|${isoDate(today)}|${tz()}`;
    if (!cache.has(key)) cache.set(key, computeFortune(sign, period, today, tz()));
    return cache.get(key);
  }

  let painted = false;
  function render() {
    renderToken += 1;
    const token = renderToken;
    clear(root);
    if (selected === null) selected = defaultSign();
    const mine = mySigns();
    const active = ctx.getActive();

    if (!active) {
      root.append(
        h(
          'div',
          { class: 'card tip' },
          h('p', { text: '先到「我的」填生日，之後打開 App 就會直接顯示你的星座。' }),
          h('button', { type: 'button', class: 'btn small', text: '去填生日', onclick: () => ctx.go('me') }),
        ),
      );
    }

    root.append(signPicker(mine, active));

    if (selected === null) {
      root.append(h('p', { class: 'hint center', text: '選一個星座看運勢' }), toolsFold(token));
      fill(periodSlot, periodBar());
      return;
    }

    const f = getFortune(selected);
    const sign = SIGNS[selected];
    const own = mine.includes(selected);
    // 看自己的星座：老師稱「你」或家人的名字；看別的星座：稱星座名（行運是查看的人自己的，不放進別的星座）
    const name = own ? (active?.self ? '你' : active?.name || '你') : sign.name;
    const label = PERIODS.find((x) => x.id === period).label;
    // 看自己（或家人）的星座才照被看的人今年的年紀換講法：孩子講人緣、學業，長輩講辦事（2026-12-18 第十一輪：
    // 看六歲的孩子寫「告白、約會、求婚」「提案、面試、談判」）。別的星座是同星座都一樣的運勢，照大人版
    const life = own ? activeLife() : 'work';
    const areas = areasFor(life);
    const summary = summaryFor(f, life);
    const pm = periodMaster(f, { label, name, life });
    const storyBox = h('div', {}, storyBody({ label: '老師說', ...periodStory({ fortune: f, master: pm, name }) }));
    // 個人行運另外載入：算好再把「對你個人」那段補進老師說（同一份結果，推算過程的行運卡不重算）
    if (own && active && ctx.getNatal()) {
      import('../core/natal-transits.js')
        .then((T) => {
          if (token !== renderToken) return;
          const r = transitsOf(T);
          fill(storyBox, storyBody({ label: '老師說', ...periodStory({ fortune: f, master: pm, aspects: r.aspects, name, noHour: ctx.getNatal().mode !== 'timed' }) }));
        })
        // 載不到或算不出來：老師說照樣顯示，但要說一聲少了「對你個人」那段、去哪裡看原因（推算過程的行運卡會寫是網路還是程式出錯），
        // 不然看起來像這段期間對他個人沒什麼事
        .catch(() => {
          if (token !== renderToken) return;
          storyBox.append(h('p', { class: 'muted small', text: `這次沒算到「對${name}個人」那一段，原因寫在下面「看推算過程」裡。` }));
        });
    }
    const ring = ringTo(h('div', { class: `score-ring ${scoreClass(f.scores.overall)}`, role: 'img', 'aria-label': `整體 ${f.scores.overall} 分` }, h('b', { text: String(f.scores.overall) }), h('small', { text: '整體' })), f.scores.overall);
    const hero = h(
      'section',
      { class: 'card feature', id: 'fortune-hero' },
      h('div', { class: 'score-hero' }, ring, h('div', {}, h('h2', { text: `${sign.glyph} ${sign.name}` }), h('p', { class: 'muted fine', text: periodLabel(period, f.dates) }))),
      storyBox,
      // 講的是誰：時運只看星座、同星座都一樣，和今日（再加八字）講法不同時以今日為準。放在老師說外面，行運載入後重畫老師說不會洗掉
      h('p', { class: 'muted small', id: 'fortune-scope', text: scopeNote({ sign: sign.name, period, own, name }) }),
      h(
        'div',
        { class: 'actions' },
        h('button', {
          type: 'button',
          class: 'btn',
          text: '存成圖卡',
          onclick: () => ctx.share({
            title: `${sign.name}・${periodLabel(period, f.dates)}`,
            subtitle: '依實際行星位置推算',
            big: String(f.scores.overall),
            bigScore: f.scores.overall,
            bigLabel: '整體運勢',
            bars: areas.map((a) => ({ label: a.label, value: f.scores[a.id] })),
            lines: [summary],
          }, `fortune-${sign.id}.png`),
        }),
      ),
    );

    // 分數明細：四運分數、每日（每月）走勢、行星角度——推算用的，收進推算過程
    const scoreCard = h(
      'section',
      { class: 'card', id: 'fortune-scores' },
      cardHead(h, 'star', '分數明細', `${sign.name}・${periodLabel(period, f.dates)}：四運分數與走勢`),
      h('p', { class: 'summary', text: summary }),
      areas.map((a) => scoreBar(a.label, f.scores[a.id])),
      // 用老師卡那份：孩子的水星逆行提醒換成「作業、溝通…」，推算過程不再冒出「簽約」
      pm.notes.map((n) => h('p', { class: 'warn', text: n })),
      f.months ? renderMonths(f) : f.days.length > 1 ? renderDays(f) : null,
      h(
        'details',
        { class: 'more' },
        h('summary', { text: '為什麼是這個分數？' }),
        h('ul', { class: 'reasons' }, f.highlights.map((x) => h('li', { class: `tone-${x.tone}`, text: x.text }))),
        h('p', {
          class: 'hint',
          text: period === 'year'
            ? '今年每月取 1、8、15、22 日的正午行星位置估算，看與這個太陽星座的相對角度（相位）。僅供娛樂參考。'
            : '依期間內每天正午的行星位置，與這個太陽星座的相對角度（相位）推算：三分相、六分相加分；四分相、對分相扣分。僅供娛樂參考。',
        }),
      ),
    );
    // 老師怎麼看這段時間：弱的領域逐項化解、不順的行星角度怎麼應對、強的地方怎麼用
    const master = masterCard({
      title: '老師怎麼看',
      sub: `${sign.name}・${periodLabel(period, f.dates)}：弱的地方怎麼補、強的地方怎麼用`,
      badge: { text: pm.badge, cls: pm.badge === '順' ? 'good' : pm.badge === '宜守' ? 'danger' : 'alt' },
      verdict: pm.verdict,
      points: pm.points,
      why: pm.why,
      remedies: pm.remedies,
      boosts: pm.boosts,
      basis: basisText(periodBasis(period), ctx.getSettings()),
      combos: pm.combos,
      onGo: (view, opts) => ctx.go(view, opts),
      span: false,
    });
    const ai = aiEnabled() ? renderAi(sign, token) : null;
    // 看別的星座：同星座的人都一樣的星座運勢，裡面的「你」是那個星座的人、不是頁首選的人，畫面層不換成名字（ui/you-watch.js）
    if (!own) [hero, scoreCard, master, ai].forEach((el) => el && el.setAttribute('data-viewer', ''));
    const process = processFold([
      scoreCard,
      master,
      renderTransits(token),
      period === 'year' ? renderSolarReturn(token) : null,
      ai,
    ], { key: 'fortune' });
    root.append(...[hero, process, toolsFold(token)].filter(Boolean));
    fill(periodSlot, periodBar());
    // 第一次打開：卡片一張張浮上來。之後換期間、換星座：整頁淡淡換過去，不然每切一次又從頭排隊浮一次
    if (painted) swapIn(root);
    else reveal([...root.children]);
    painted = true;
  }

  // ── 選星座：12 顆按鈕佔掉第一屏的三分之一（使用者：「時運真的太複雜了」），改成一個下拉，
  // 查看的人的星座標「（我）」或名字，預設選它
  function signPicker(mine, active) {
    const who = active?.self ? '我' : active?.name || '';
    const sel = h('select', {
      id: 'fortune-sign',
      'aria-label': '選擇星座',
      onchange: (e) => {
        selected = e.target.value === '' ? null : Number(e.target.value);
        render();
      },
    },
    selected === null ? h('option', { value: '', text: '選擇星座' }) : null,
    SIGNS.map((s, i) => h('option', { value: String(i), text: `${s.glyph} ${s.name}${mine.includes(i) && who ? `（${who}）` : ''}` })));
    sel.value = selected === null ? '' : String(selected);
    return h('div', { class: 'field' }, h('span', { class: 'field-label', text: '星座' }), sel);
  }

  // ── 擇日、農民曆、近期提醒：要用的時候再打開（不跟著期間列變，都從今天算）
  function toolsFold(token) {
    return processFold([
      // 近期提醒、擇日、農民曆不跟著下面的期間列變：切到「今年」還是從今天算，標一行，免得以為切換沒反應
      h('p', { class: 'period-note', text: '以下不分期間，都從今天算起' }),
      ...renderTiming(token),
      renderAlmanac(token),
    ], { key: 'fortune-tools', label: '擇日、農民曆與近期提醒' });
  }

  /** 目前查看的人的行運（期間跟著期間列）：同一張本命盤、同一個期間只算一次 */
  function transitsOf(T) {
    const natal = ctx.getNatal();
    const today = zoneToday(tz());
    const life = activeLife();
    if (!transitCache.has(natal)) transitCache.set(natal, new Map());
    const memo = transitCache.get(natal);
    const key = `${period}|${isoDate(today)}|${tz()}|${life}`;
    if (!memo.has(key)) memo.set(key, T.natalTransits(natal, T.transitPlan(period, today), { tz: tz(), life }));
    return memo.get(key);
  }

  // ── 個人行運：行星對目前查看的人本命盤的角度，期間跟著下面的期間列
  function renderTransits(token) {
    const person = ctx.getActive();
    const natal = ctx.getNatal();
    if (!person || !natal) return null;
    const who = person.self ? '你' : person.name;
    const body = h('div', {}, h('div', { class: 'skeleton', style: { height: '120px' } }));
    import('../core/natal-transits.js')
      .then((T) => {
        if (token !== renderToken) return;
        const r = transitsOf(T);
        const label = PERIODS.find((x) => x.id === period).label;
        const shown = showAllTransits ? r.aspects : r.aspects.slice(0, 6);
        fill(body,
          r.aspects.length
            ? h('p', { text: `${label}有 ${r.aspects.length} 個相位：順的 ${r.counts.good} 個、要小心的 ${r.counts.care} 個${r.counts.mid ? `、看情況的 ${r.counts.mid} 個` : ''}，影響大的排前面。` })
            : h('p', { class: 'muted', text: `${label}天上的行星沒有和${who}的本命盤形成明顯的角度，照自己的步調就好。` }),
          shown.length ? h('ul', { class: 'reasons transit-list' }, shown.map((a) => h('li', { class: TRANSIT_TONE[a.tone] },
            h('div', { class: 'tr-head' }, h('b', { text: a.title }), h('span', { class: 'muted note', text: a.when })),
            h('div', { text: a.text })))) : null,
          r.aspects.length > 6 ? h('button', { type: 'button', class: 'link', text: showAllTransits ? '收起' : `顯示全部 ${r.aspects.length} 個`, onclick: () => { showAllTransits = !showAllTransits; render(); } }) : null,
          h('details', { class: 'more' }, h('summary', { text: '和上面的星座運勢有什麼不同？' }),
            h('p', { text: '上面的星座運勢只看太陽星座，同星座的人都一樣；這裡用出生時每顆行星的度數，看現在天上的行星和它們成什麼角度，每個人都不一樣。' }),
            h('p', { class: 'hint', text: r.basis }),
            h('p', { class: 'hint', text: '三分相、六分相比較順；四分相、對分相比較有壓力；合相看是哪顆行星。土星、天王星、海王星、冥王星走得慢，一個相位會持續好幾個月，影響比較大；太陽、水星、金星、火星只有幾天。僅供參考。' })),
        );
      }, (err) => {
        // 下載不到程式（離線又還沒快取到）：這種才請使用者檢查網路；新舊版檔案混在一起則先自動重新載入一次
        if (token !== renderToken) return;
        const text = failureText(err, '行運元件載入失敗，請確認網路後重新開啟 App。');
        if (text) fill(body, h('p', { class: 'warn', text }));
      })
      .catch((err) => {
        // 程式已經載到、算到一半出錯：是程式的問題，叫人檢查網路只會白忙；照實寫出錯誤，其他卡片不受影響
        if (token !== renderToken) return;
        fill(body, h('p', { class: 'warn', text: `行運這次算不出來（${err && err.message ? err.message : '原因不明'}）。換個期間或重新開啟 App 試試；一直出現請截圖回報。` }));
      });
    return h('section', { class: 'card', id: 'my-transits' }, cardHead(h, 'sparkle', `${who}的行運`, '天上的行星和出生時的星盤成什麼角度（每個人不一樣）'), body);
  }

  // ── 太陽回歸盤（只在「今年」）：生日前後太陽回到出生度數的那一刻排的盤，看生日到下一個生日這一年
  function renderSolarReturn(token) {
    const person = ctx.getActive();
    const natal = ctx.getNatal();
    if (!person || !natal) return null;
    const input = ctx.inputOf(person);
    const who = person.self ? '你' : person.name;
    const body = h('div', {}, h('div', { class: 'skeleton', style: { height: '160px' } }));
    import('./solar-return-card.js')
      .then((m) => {
        if (token !== renderToken) return;
        m.fillSolarReturn(body, { person, input, natal });
      }, () => {
        // 下載不到程式（離線又還沒快取到）：這種才請使用者檢查網路
        if (token !== renderToken) return;
        fill(body, h('p', { class: 'warn', text: '回歸盤元件載入失敗，請確認網路後重新開啟 App。' }));
      });
    return h('section', { class: 'card', id: 'solar-return' }, cardHead(h, 'star', `${who}的太陽回歸盤`, '太陽回到出生度數的那一刻排的盤，看生日到下一個生日這一年'), body);
  }

  // ── 近期提醒＋擇日
  function renderTiming(token) {
    const remindBody = h('div', {}, h('div', { class: 'skeleton', style: { height: '80px' } }));
    const chooseBody = h('div', {}, h('div', { class: 'skeleton', style: { height: '120px' } }));
    const remind = h('section', { class: 'card', id: 'reminders' }, cardHead(h, 'bell', '近期提醒', '未來 45 天：天象、換流月、沖到你的日子'), remindBody);
    const choose = h('section', { class: 'card', id: 'choose-day' }, cardHead(h, 'calendar', '擇日：想做的事挑哪天', '未來 30 天，越綠越適合'), chooseBody);
    Promise.all([import('../core/timing.js'), import('../core/bazi.js'), import('../core/timing-life.js')])
      .then(([T, B, TL]) => {
        if (token !== renderToken) return;
        const person = ctx.getActive();
        const input = person ? ctx.inputOf(person) : null;
        const bazi = activeBazi(B.buildBazi);
        const today = zoneToday(tz());
        // 孩子、長輩照那一則的年份的年紀講（timing-life.js：不寫投資理財、伴侶合作、簽約）；看別的星座時也是查看的人自己的提醒
        const items = TL.itemsFor(T.upcoming({ from: today, days: 45, bazi, birth: input ? input.date : null, signIndex: defaultSign(), tz: tz() }), input ? input.date.y : null);
        const shown = showAllReminders ? items : items.slice(0, 6);
        fill(remindBody, 
          items.length ? timelineList(shown, { withBasis: true }) : h('p', { class: 'muted', text: '最近沒有特別需要注意的天象或沖煞。' }),
          items.length > 6 ? h('button', { type: 'button', class: 'link', text: showAllReminders ? '收起' : `顯示全部 ${items.length} 則`, onclick: () => { showAllReminders = !showAllReminders; render(); } }) : null,
          bazi ? null : h('p', { class: 'hint', text: '填上生日後，會加入換流月對你的意義與沖到你生肖的日子。' }),
        );
        if (!T.ACTIVITIES.some((a) => a.id === activity)) activity = 'money';
        // 選項照查看的人的年紀給（timing-life.js：孩子沒有投資、簽約、面試、約會，長輩沒有面試、約會）。
        // 存的那一項這個年紀沒有時先顯示第一項，不改存的值：看完孩子換回自己，還是自己上次選的
        const life = activeLife();
        const acts = TL.activitiesFor(T.ACTIVITIES, life);
        const act = acts.some((a) => a.id === activity) ? activity : acts[0].id;
        const sel = h('select', { 'aria-label': '想做的事', onchange: (e) => { activity = e.target.value; save('pickActivity', activity); render(); } }, acts.map((a) => h('option', { value: a.id, text: a.label })));
        sel.value = act;
        const sign = defaultSign() ?? selected;
        const r = T.chooseDays(act, { from: today, days: 30, bazi, signIndex: sign, gender: person ? person.gender : null, tz: tz() });
        const fix = TL.fixedDateFor(FIXED_DATE_FIX, life);
        const detail = h('div', { class: 'hour-detail', 'aria-live': 'polite' }, h('p', { class: 'muted small', text: '點日期看理由。' }));
        const pick = (d) => fill(detail, 
          h('h3', { text: `${d.label}・${d.ganzhi}日・${d.score} 分` }),
          h('ul', { class: 'reasons' }, d.reasons.map((x) => h('li', { class: `tone-${x.tone}`, text: x.text }))),
        );
        fill(chooseBody, 
          h('div', { class: 'field' }, h('span', { class: 'field-label', text: '想做的事' }), sel),
          h('h3', { text: '最適合的日子' }),
          h('ol', { class: 'pairs' }, r.best.map((d) => h('li', { class: scoreClass(d.score) }, h('span', { text: `${d.label}・${d.reasons.filter((x) => x.tone === 'good').map((x) => x.text).slice(0, 2).join('、') || '沒有特別加分'}` }), h('b', { text: `${d.score}` })))),
          r.excluded ? h('p', { class: 'muted small', text: `30 天裡有 ${r.excluded} 天是歲破、月破或四離四絕日，傳統上不用來辦這件事，已排除在推薦之外（格子裡點開可以看原因）。` }) : null,
          heatGrid(r.days, pick),
          detail,
          // 日子不能挑的時候（開刀、考試、對方指定的日子）也要有做法，不能只說「能改期就改期」
          h('details', { class: 'more' }, h('summary', { text: fix.title }), h('ol', { class: 'plan' }, fix.steps.map((t) => h('li', { text: t })))),
          h('p', { class: 'hint', text: '分數＝農民曆宜忌＋這天和你八字的沖合與十神＋當天星座分數；歲破、月破、四離四絕日另外排除或扣分。同分時取日期較早的。傳統與占星的推算規則，重要的事仍以實際狀況為準。' }),
        );
      })
      .catch(() => {
        if (token !== renderToken) return;
        fill(remindBody, h('p', { class: 'warn', text: '提醒元件載入失敗，請確認網路後重新開啟 App。' }));
        clear(chooseBody);
      });
    return [remind, choose];
  }

  function renderDays(f) {
    return h(
      'details',
      { class: 'more', open: f.days.length <= 7 },
      h('summary', { text: '每日走勢' }),
      h(
        'ol',
        { class: 'days' },
        f.days.map((d) => {
          const wd = WEEKDAYS[new Date(Date.UTC(d.date.y, d.date.m - 1, d.date.d)).getUTCDay()];
          return trend(`${d.date.m}/${d.date.d}（${wd}）`, d.scores.overall);
        }),
      ),
    );
  }

  function renderMonths(f) {
    return h('details', { class: 'more', open: true }, h('summary', { text: '每月走勢' }), h('ol', { class: 'days' }, f.months.map((mo) => trend(`${mo.m} 月`, mo.scores.overall))));
  }

  function trend(label, s) {
    return h(
      'li',
      { class: scoreClass(s) },
      h('span', { class: 'day-label', text: label }),
      h('span', { class: 'day-track' }, h('span', { class: 'day-fill', style: { width: `${s}%` } })),
      h('b', { text: String(s) }),
    );
  }

  function renderAi(sign, token) {
    const body = h('p', { class: 'muted', text: '載入 AI 短評中…' });
    const card = h('section', { class: 'card' }, h('h3', { text: 'AI 短評' }), body, h('p', { class: 'hint', text: '由 AI 產生的生活建議，與上方分數分開計算，僅供參考。' }));
    getAiFortune(period)
      .then((data) => {
        if (token !== renderToken) return;
        const text = data?.signs?.[sign.id];
        body.className = '';
        body.textContent = typeof text === 'string' && text ? text : '這個期間的短評尚未產生。';
      })
      .catch((err) => {
        if (token !== renderToken) return;
        body.className = 'warn';
        body.textContent = err.message;
        card.append(h('button', { type: 'button', class: 'btn small', text: '再試一次', onclick: () => render() }));
      });
    return card;
  }

  // ── 農民曆
  function renderAlmanac(token) {
    const body = h('div', {}, h('p', { class: 'muted', text: '農民曆載入中…' }));
    // 要有標題才列得進「跳到」（以前只有裡面的小標題「時辰吉凶」，盤點時列成「沒有標題的卡」）
    const card = h('section', { class: 'card almanac', id: 'almanac' }, cardHead(h, 'book', '農民曆與時辰吉凶', '宜忌、沖煞、這天幾點做什麼'), body);
    const day = addDays(zoneToday(tz()), almanacOffset);
    Promise.all([import('../core/calendar.js'), import('../core/timing.js'), import('../core/bazi.js'), import('../core/timing-life.js')])
      .then(([{ almanac, folkZodiac }, T, B, TL]) => {
        if (token !== renderToken) return;
        const a = almanac(day);
        const natal = ctx.getNatal();
        const person = ctx.getActive();
        const input = person ? ctx.inputOf(person) : null;
        // 時辰的「適合做什麼」照查看的人那一天的年紀講（孩子不寫談錢、簽約）；上面的宜忌是農民曆原文，不換
        const hours = TL.hoursFor(T.hourGuide(day, activeBazi(B.buildBazi)), lifeAt(input ? input.date.y : null, day.y));
        const myZodiac = natal ? folkZodiac(natal.date).name : null;
        const clash = myZodiac && a.chongShengXiao === myZodiac;
        fill(body, 
          h(
            'div',
            { class: 'almanac-head' },
            h('button', { type: 'button', class: 'link', 'aria-label': '前一天', text: '‹ 前一天', onclick: () => { almanacOffset -= 1; render(); } }),
            h('div', { class: 'center' }, h('b', { text: `${a.solar.m}/${a.solar.d}（${a.weekday}）` }), h('div', { class: 'muted fine', text: `${a.lunarText}・${a.ganzhi.day}日` })),
            h('button', { type: 'button', class: 'link', 'aria-label': '後一天', text: '後一天 ›', onclick: () => { almanacOffset += 1; render(); } }),
          ),
          almanacOffset !== 0 ? h('div', { class: 'center' }, h('button', { type: 'button', class: 'link', text: '回到今天', onclick: () => { almanacOffset = 0; render(); } })) : null,
          a.festivals.length || a.jieqi ? h('p', { class: 'center festival', text: [a.jieqi, ...a.festivals].filter(Boolean).join('・') }) : null,
          clash ? h('p', { class: 'warn', text: `這天沖${a.chongShengXiao}，${person?.self ? '你' : person?.name || ''}屬${myZodiac}，重要的事多留意、保持低調。` }) : null,
          chipRow('宜', a.yi, 'yi'),
          chipRow('忌', a.ji, 'ji'),
          h('p', { text: `沖煞：沖${a.chong}・煞${a.sha}` }),
          h('h3', { text: '時辰吉凶：這天幾點做什麼' }),
          hourTimeline(hours, { markNow: almanacOffset === 0 }),
          h(
            'details',
            { class: 'more' },
            h('summary', { text: '更多（吉神凶煞、胎神、星宿、節氣、方位、彭祖百忌）' }),
            h('ul', { class: 'plain' },
              h('li', { text: `干支：${a.ganzhi.year}年 ${a.ganzhi.month}月 ${a.ganzhi.day}日` }),
              a.jiShen.length ? h('li', { text: `吉神宜趨：${a.jiShen.join('、')}` }) : null,
              a.xiongSha.length ? h('li', { text: `凶煞宜忌：${a.xiongSha.join('、')}` }) : null,
              h('li', { text: `胎神占方：${a.tai}（家有孕婦，這個位置不要搬動、釘釘子）` }),
              h('li', { text: `二十八宿：${a.xiu}` }),
              h('li', { text: `物候：${a.wuhou}${a.season.length ? `・${a.season.join('・')}` : ''}` }),
              a.nextJieQi ? h('li', { text: `下一個節氣：${a.nextJieQi.name}（${a.nextJieQi.date.m}/${a.nextJieQi.date.d}）` }) : null,
              h('li', { text: `喜神${a.positions.xi}・財神${a.positions.cai}・福神${a.positions.fu}` }),
              h('li', { text: `值星：${a.zhiXing}・值神：${a.tianShen}` }),
              h('li', { text: `彭祖百忌：${a.pengzu.join('；')}` }),
              h('li', { text: `今年農民曆：${a.yearItems.join('・')}` })),
            h('p', { class: 'hint', text: '資料由 lunar-typescript 依傳統曆法推算，與各家農民曆可能略有出入，僅供參考。' }),
          ),
        );
      })
      .catch(() => {
        if (token !== renderToken) return;
        fill(body, h('p', { class: 'warn', text: '農民曆載入失敗，請確認網路後重新開啟 App。' }));
      });
    return card;
  }

  function chipRow(label, items, cls) {
    return h('div', { class: `chip-row ${cls}` }, h('b', { class: 'chip-label', text: label }), items.length ? items.map((t) => h('span', { class: 'chip', text: t })) : h('span', { class: 'muted', text: '—' }));
  }

  function periodBar() {
    return h(
      'div',
      { class: 'period-bar' },
      segmented({
        name: 'period',
        label: '期間',
        value: period,
        options: PERIODS.map((p) => ({ value: p.id, label: p.label })),
        onChange: (next) => {
          period = next;
          save('period', period);
          render();
        },
      }),
    );
  }

  // 往下捲時收起、往上捲（或回到頂端、捲到底）再出現：固定在底部的期間列會擋住正在看的內容。
  // 小幅晃動不算（累積超過 8px 才動作），免得手指一碰就閃
  let lastY = 0;
  let ticking = false;
  function syncTuck() {
    ticking = false;
    const bar = periodSlot.firstElementChild;
    if (!bar || document.body.dataset.view !== 'fortune') return;
    const y = window.scrollY;
    const atTop = y < 80;
    const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 40;
    if (atTop || atEnd || y < lastY - 8) bar.classList.remove('tucked');
    else if (y > lastY + 8) bar.classList.add('tucked');
    else return;
    lastY = y;
  }
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(syncTuck);
  }, { passive: true });

  ctx.onProfile(() => {
    selected = null;
    cache.clear();
    render();
  });
  render();
  return {
    refresh: render,
    // 找功能（#232）：太陽回歸盤只在「今年」才有，先換到今年；捲到那一段由找功能自己做
    open(o) {
      if (!o || !PERIODS.some((p) => p.id === o.period) || o.period === period) return;
      period = o.period;
      save('period', period);
      render();
    },
  };
}
