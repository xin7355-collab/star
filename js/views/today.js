// 「今日」：打開 App 第一眼看到的個人運勢。2026-12-13 起一張卡講完：今日指數＋「老師說今天」一段白話
// （工作、財運、感情與人際、要小心、吉時與方位、今年提醒、開運、接下來，由 core/today-story.js 合成）；
// 老師卡、今天要注意、吉時表、偏財與幸運號碼、幸運小物、瑪雅印記、近期重點收進「看推算過程」（ui/fold.js），要看再打開；
// 2026-12-18 起這些卡第一次打開才做，畫卡的程式在 views/today-process.js（打開才下載，首次開啟少下載）。
// 使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」「平時我要的是老師說的結果」。
// 全部在手機上計算，不送出任何資料。用到農曆與八字的模組比較大，畫面先顯示骨架，模組載入完再補上內容。

import { h, clear, fill } from '../ui/dom.js';
import { lazyFold, reloadCard } from '../ui/fold.js';
import { storyBody } from '../ui/story.js';
import { reveal, ringTo, countUp } from '../ui/motion.js';
import { partsList } from '../ui/parts.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { todayScript } from '../core/speech.js';
import { canSpeak, primeVoices, speak, stopSpeaking, isSpeaking } from '../ui/speak.js';
import { SIGNS, mainSunSign } from '../core/zodiac.js';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const LEVEL_CLASS = { 大吉: 'lv-high', 小吉: 'lv-mid', 平: 'lv-low', 宜守: 'lv-poor' };
// 推算過程的卡名：摺疊上先列（卡要打開才做），卡上的標題也用這一份（views/today-process.js），兩邊寫的一樣
const TITLE = { master: '老師怎麼看今天', attention: '今天要注意', hours: '吉時表：什麼時間做什麼', luck: '偏財運與幸運號碼', lucky: '今日幸運小物', maya: '今天的瑪雅印記', soon: '近期重點' };

function loadModules() {
  return Promise.all([
    import('../core/bazi.js'),
    import('../core/timing.js'),
    import('../core/windfall.js'),
    import('../core/daily.js'),
    import('../core/calendar.js'),
    import('../core/numerology.js'),
    import('../core/today-master.js'),
    import('../core/warnings.js'),
    import('../core/warning-focus.js'),
    import('../core/today-story.js'),
    import('../core/timing-life.js'),
    import('./day-log-card.js'),
  ]);
}

export function mountToday(root, ctx) {
  let token = 0;

  async function render() {
    token += 1;
    const my = token;
    // 換人或資料更新會重畫：舊的朗讀停掉，免得唸的是上一個人的內容
    if (isSpeaking()) stopSpeaking();
    primeVoices();
    clear(root);
    root.append(
      h('section', { class: 'card feature' }, h('div', { class: 'skeleton', style: { height: '118px' } }), h('div', { class: 'skeleton', style: { width: '70%' } })),
      h('section', { class: 'card' }, h('div', { class: 'skeleton', style: { height: '64px' } })),
      h('p', { class: 'muted center small', text: '計算今天的運勢中…' }),
    );
    try {
      const mods = await loadModules();
      if (my === token) fill(root, ...reveal(cardsOf(mods)));
    } catch (err) {
      // 算到一半出錯也要接：以前只接下載不到，算錯時畫面永遠停在「計算今天的運勢中…」
      const card = my === token && reloadCard(err, '今日運勢');
      if (card) fill(root, card);
    }
  }

  function cardsOf(mods) {
    const [{ buildBazi, liunian, liChunYear, beforeLiChun }, T, W, D, CAL, NUM, MS, WR, WF, TS, TL, LOG] = mods;
    const person = ctx.getActive();
    const natal = ctx.getNatal();
    const input = person ? ctx.inputOf(person) : null;
    const settings = ctx.getSettings();
    const today = zoneToday(DEFAULT_TZ);
    let bazi = null;
    if (input) {
      const b = buildBazi(input, { gender: person.gender || null, sect: settings.sect, solarTime: settings.solarTime, today });
      bazi = b.ok ? b : null;
    }
    const signIndex = mainSunSign(natal);
    const birth = input ? input.date : null;
    const alm = CAL.almanac(today);
    const data = {
      person,
      today,
      alm,
      jieqi: CAL.jieqiNear(alm),
      daily: D.dailyIndex({ date: today, bazi, signIndex, birth }),
      hours: T.hourGuide(today, bazi),
      windfall: W.windfallDay(today, { bazi, signIndex, birth }),
      lucky: D.luckyItems({ date: today, bazi }),
      birth,
      profile: W.luckyProfile({ bazi, birth, lifePathNumber: birth ? NUM.lifePath(birth).number : null }),
      items: T.upcoming({ from: today, days: 30, bazi, birth, signIndex }),
      signIndex,
    };
    Object.assign(data, TL.todayForLife(data));
    data.sides = D.sidesOf(data.daily, signIndex !== null ? SIGNS[signIndex].name : null);
    // 今年最要注意哪方面（2026-12-08 使用者要「說詞確定一點」）：以立春換年、和人生時間軸同一份預警
    // （yearWarnings → focusAreas），兩邊不會一個說要注意意外、另一個沒提；碰到太歲先講太歲（focusLine 說明）；照今年的年紀講
    let year = null;
    if (bazi) {
      const [ln] = liunian(bazi, [liChunYear(today)]);
      const ws = ln ? WR.yearWarnings(bazi, ln) : null;
      if (ws) {
        // 1 月到立春前，今天所在的流年還是上一年：講「立春（2/4）前還是丙午年」，不講「今年」（第五十四輪）
        const before = beforeLiChun(today);
        year = { areas: WF.yearFocus(ws, birth && birth.y, ln.year), taisui: WF.taisuiOf(ws), before };
        data.yearLine = WF.focusLine(year.areas, ln.ganzhi, { taisui: year.taisui, before });
      }
    }
    // 老師卡和「老師說今天」用同一份 dailyMaster：白話段落裡的結論就是老師卡的結論，打開推算過程不會看到兩種說法
    const name = person && !person.self ? person.name : '你';
    data.master = person && bazi ? MS.dailyMaster(data.daily, { name, lucky: data.lucky, hours: data.hours, dayGz: alm.ganzhi.day, birth, today }) : null;
    data.story = TS.todayStory({ daily: data.daily, sign: signIndex !== null ? SIGNS[signIndex].name : null, master: data.master, hours: data.hours, windfall: data.windfall, lucky: data.lucky, year, items: data.items, today, name, noHour: !!bazi && !input.time });
    // 朗讀稿：畫面上攤開的就是分數和「老師說今天」，唸的也是這些（按下朗讀時才組）
    data.speechInput = () => ({
      title: person ? heroTitle(person) : '今天',
      dateLine: dateLine(data),
      score: data.daily.score,
      level: data.daily.level,
      story: TS.storyText(data.story),
    });
    // 推算過程的 7 張卡第一次打開才做（畫卡的程式打開才下載，views/today-process.js）；
    // 老師卡只有填了生日才有，偏財卡孩子不放（timing-life.js），其他每天都有
    const fold = lazyFold({
      key: 'today',
      label: person ? '看推算過程' : '看今天的吉時與提醒',
      titles: [data.master && TITLE.master, TITLE.attention, TITLE.hours, data.windfall && TITLE.luck, TITLE.lucky, TITLE.maya, TITLE.soon].filter(Boolean),
      holds: ['today-hours', data.windfall && 'today-luck', 'today-lucky', 'today-maya'].filter(Boolean),
      build: () => import('./today-process.js').then((m) => m.processCards(data, { ctx, W, TITLE })),
    });
    return [person ? heroCard(data) : welcomeCard(data), LOG.askCard({ person, today }), fold].filter(Boolean);
  }

  function dateLine({ today, alm, jieqi }) {
    const wd = WEEKDAYS[new Date(Date.UTC(today.y, today.m - 1, today.d)).getUTCDay()];
    // 日柱干支（甲子日）是推算用的，放在老師卡的「為什麼」裡，日期這行只寫一般人看得懂的國曆、農曆
    return `${today.m}/${today.d}（${wd}）・${alm.lunarText}${jieqi ? `・${jieqi}` : ''}`;
  }

  function heroCard(data) {
    const { daily, person } = data;
    const ring = h('div', { class: `score-ring big ${LEVEL_CLASS[daily.level]}`, role: 'img', 'aria-label': `今日指數 ${daily.score} 分，${daily.level}` }, h('b', { text: String(daily.score) }), h('small', { text: daily.level }));
    ringTo(ring, daily.score);
    countUp(ring.querySelector('b'), daily.score);
    const sign = data.signIndex !== null ? SIGNS[data.signIndex] : null;
    // 各系統的方向一塊一塊排（css .sides）：320 寬會換行，只斷在兩個系統中間，不把「要守」拆成兩行
    const sides = data.sides.map((t, i, all) => h('span', { text: `${i || !sign ? '' : `${sign.glyph} `}${t}${i < all.length - 1 ? '・' : ''}` }));
    return h(
      'section',
      { class: 'card feature', id: 'today-hero' },
      h('div', { class: 'kicker', text: 'TODAY ・ 今日運勢' }),
      h('p', { class: 'muted fine', text: dateLine(data) }),
      h('div', { class: 'score-hero' }, ring, h('div', {}, h('h2', { text: heroTitle(person) }), h('p', { class: 'muted fine sides' }, sides))),
      storyBody({ label: '老師說今天', ...data.story }),
      speakButton(data),
      h(
        'details',
        // 正財、喜用這些術語只出現在這裡：名詞白話放在這個摺疊的最後（不在第一屏多一顆按鈕）
        { class: 'more', 'data-gloss-here': '' },
        h('summary', { text: '這個分數怎麼來的' }),
        partsList(daily.parts),
        h('p', { class: 'hint', text: '以星座日運為底，再依八字流日、生命靈數流日數加減分；農民曆的日子大家都一樣，只當背景。娛樂參考，不是科學預測。' }),
      ),
    );
  }

  function welcomeCard(data) {
    return h(
      'section',
      { class: 'card feature' },
      h('div', { class: 'kicker', text: 'WELCOME' }),
      h('p', { class: 'muted fine', text: dateLine(data) }),
      h('h2', { text: '輸入生日，打開你的專屬運勢' }),
      h('p', { text: '有了生日，就能看今日指數、什麼時間做什麼、偏財運與幸運號碼。資料只存在這支手機。' }),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', text: '去填生日', onclick: () => ctx.go('me') })),
    );
  }

  // 自己的資料：「午安，小明」（有本名時取名字部分）；家人朋友：「媽媽的今天」
  function heroTitle(person) {
    if (!person.self) return `${person.name}的今天`;
    if (person.fullName) return `${greeting()}，${person.fullName.slice(person.fullName.length >= 3 ? 1 : 0)}`;
    return person.name && person.name !== '我' ? `${greeting()}，${person.name}` : greeting();
  }

  function greeting() {
    const hr = new Date().getHours();
    if (hr < 5) return '夜深了';
    if (hr < 11) return '早安';
    if (hr < 14) return '午安';
    if (hr < 18) return '下午好';
    return '晚安';
  }

  // 朗讀：用手機內建語音唸今天的重點（指數和「老師說今天」那一段）
  function speakButton(data) {
    if (!canSpeak()) return null;
    const btn = h('button', { type: 'button', class: 'btn small ghost', 'aria-pressed': 'false', text: '朗讀今天的重點' });
    const reset = () => {
      btn.textContent = '朗讀今天的重點';
      btn.setAttribute('aria-pressed', 'false');
    };
    btn.addEventListener('click', () => {
      if (isSpeaking()) return stopSpeaking();
      // 一定要在點擊當下直接呼叫（iOS 規定），不能先 await
      const r = speak(todayScript(data.speechInput()), { onEnd: reset });
      if (!r.ok) return ctx.toast(r.error);
      btn.textContent = '停止朗讀';
      btn.setAttribute('aria-pressed', 'true');
      return null;
    });
    return h('div', { class: 'actions' }, btn);
  }

  ctx.onProfile(render);
  render();
  return { refresh: render };
}
