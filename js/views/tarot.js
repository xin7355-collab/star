// 「塔羅」（在「占卜」分頁裡）：今日一張、問的主題、牌陣（下拉，標出各主題推薦）、全螢幕抽牌儀式或直接抽、
// 華麗牌面（點牌放大、手指拖曳 3D 傾斜）、凱爾特十字排成真正的十字、逆位三讀法、自訂牌組。
// 抽完先看到牌和老師的答案（core/tarot-master.js），逐張解讀和整副牌分析收進「看每一張牌怎麼讀」（V2 第 5 輪 5B）：
// 以前一張一張往下排，凱爾特十字十張要滑七屏多，整副牌怎麼看排在最底下。
// 抽牌用裝置加密亂數；問題和二選一的選項名稱只留在畫面上，不儲存、不上傳。

import { h, fill, segmented } from '../ui/dom.js';
import { drawSpread, shuffleDeck, fromPicks, dailyCard, SPREADS, TOPIC_SPREAD, DECK } from '../core/tarot.js';
import { readCard, readSpread, cardMark, TOPICS } from '../core/tarot-reading.js';
import { tarotMaster, cardSay } from '../core/tarot-master.js';
import { basisText } from '../core/sources.js';
import { load, save } from '../ui/storage.js';
import { order, motionPolicy, scrollToEl, settle, onMotionChange } from '../ui/motion.js';
import { failureText, STALE_TEXT } from '../ui/stale-module.js';
import { masterCard } from '../ui/master.js';
import { processFold } from '../ui/fold.js';
import { revealResult, remaining, announce } from '../ui/reveal.js';
import { tarotCard, openCardView, cardFace, cardBack } from '../ui/tarot-art.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { illustration } from '../ui/illustration.js';

const NOTE_KEEP = 60; // 今日一張的心得最多留幾天
// 逐張換圖的選單：牌背、大牌、四個花色分組
const CARD_GROUPS = [
  { label: '牌背', ids: ['back'] },
  { label: '大牌', ids: DECK.filter((d) => d.major).map((d) => d.id) },
  ...['權杖', '聖杯', '寶劍', '錢幣'].map((suit) => ({ label: suit, ids: DECK.filter((d) => d.id.startsWith(`${suit}-`)).map((d) => d.id) })),
];
const CARD_NAME = new Map([...DECK.map((d) => [d.id, d.name]), ['back', '牌背']]);
const dateKey = () => {
  const t = zoneToday(DEFAULT_TZ);
  return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
};

export function mountTarot(root, ctx) {
  let spread = load('tarotSpread', 'three');
  if (!SPREADS.some((s) => s.id === spread)) spread = 'three';
  let topic = load('tarotTopic', 'general');
  if (!TOPICS.some((t) => t.id === topic)) topic = 'general';
  let ritualOn = load('tarotRitual', true) !== false;
  let images = new Map(); // 自訂牌組：牌 id → 圖（object URL）
  let lastResult = null;
  let shownDate = dateKey();

  const question = h('textarea', { rows: 2, maxlength: 200, placeholder: '想問的事（可不填，只留在畫面上，不會儲存或上傳）', 'aria-label': '想問的事' });
  const optA = h('input', { type: 'text', maxlength: 20, placeholder: '例如：留在現在的公司', 'aria-label': '選擇 A 是什麼' });
  const optB = h('input', { type: 'text', maxlength: 20, placeholder: '例如：換工作', 'aria-label': '選擇 B 是什麼' });
  const dailyBox = h('div', {});
  const controls = h('div', {});
  const resultBox = h('div', { class: 'master-box' });
  // 還沒抽牌（或換了主題、牌陣，舊結果拿掉）時：結果的位置不是一片空白，告訴他抽了之後這裡會出現什麼
  const showEmpty = () => fill(resultBox, h('section', { class: 'card', id: 'tarot-empty' },
    h('div', { class: 'illo-row' }, illustration('tarot'),
      h('p', { class: 'hint', text: '還沒抽牌：選好主題和牌陣、想好問題，按上面的「洗牌並抽牌」。老師會先講整副牌的答案，再講最關鍵的幾張。' }))));
  const deckBox = h('div', {});

  const faceOf = (c) => ({ major: c.major, index: c.index, suit: c.suit, rank: c.rank, element: c.element, mark: cardMark(c), name: c.card, image: images.get(c.id) || null });
  const useRitual = () => ritualOn && motionPolicy() === 'full';
  const optionName = (pos) => (pos === '選擇 A' && optA.value.trim() ? `選擇 A（${optA.value.trim()}）` : pos === '選擇 B' && optB.value.trim() ? `選擇 B（${optB.value.trim()}）` : pos);

  /** 一張牌放大時下面的解讀：先白話和做法，再來是牌位、主題的讀法 */
  function zoomBody(c) {
    const { say, act } = cardSay(c);
    return [
      h('div', { class: 'tarot-name' }, h('span', { class: 'badge', text: c.orientation }), c.major ? h('span', { class: 'badge alt', text: '大牌' }) : null, h('span', { class: 'muted small', text: `${c.element}元素` })),
      h('p', { class: 'say' }, h('b', { text: `${say}。` }), `怎麼做：${act}。`),
      h('p', { class: 'muted', text: c.keywords }),
      c.position ? h('p', {}, h('b', { text: `${optionName(c.position)}：` }), h('span', { text: c.frame })) : null,
      c.topicText ? h('p', { class: 'tarot-topic', text: c.topicText }) : null,
      revBlock(c),
      c.person ? h('p', { class: 'muted say', text: c.person }) : null,
    ];
  }
  function zoom(c) {
    openCardView({ face: faceOf(c), reversed: c.orientation === '逆位', title: `${c.card}（${c.orientation}）`, body: zoomBody(c) });
  }
  /** 逆位三種讀法：受阻、過度、轉向內在 */
  function revBlock(c) {
    if (!c.revWays || !c.revWays.length) return null;
    return h('details', { class: 'more rev-ways' }, h('summary', { text: '逆位的三種讀法' }),
      h('ul', { class: 'reasons' }, c.revWays.map((w) => h('li', { class: 'tone-info' }, h('b', { text: `${w.name}：` }), h('span', { text: w.text })))),
      h('p', { class: 'hint', text: '同一張逆位牌可以這三種方向讀，選最貼近你處境的那一種。' }));
  }
  const cardButton = (c, i, extra = '') => {
    const btn = h('button', { type: 'button', class: `tc-btn${extra}`, 'aria-label': `放大看${c.card}（${c.orientation}）`, onclick: () => zoom(c) }, tarotCard(faceOf(c), { reversed: c.orientation === '逆位', back: images.get('back') || null }));
    btn.style.setProperty('--i', String(i));
    return btn;
  };

  /**
   * 重畫同一塊內容（讀完自訂牌圖、換牌圖、改設定）時，新的牌接著舊的牌翻到哪裡繼續，不要每重畫一次就從牌背再翻一次。
   * 用舊動畫裡跑最久的那個時間：都播完了＝新的直接停在最後一格；還在翻＝從同一個地方接下去。看不到（子面板藏著）時不動。
   */
  function redraw(box, paint) {
    const t = Math.max(0, ...box.getAnimations({ subtree: true }).map((a) => Number(a.currentTime) || 0));
    paint();
    if (t) for (const a of box.getAnimations({ subtree: true })) a.currentTime = t;
  }

  // ── 今日一張：同一個人同一天固定同一張
  let dailyKey = '';
  function renderDaily() {
    shownDate = dateKey();
    const p = ctx.getActive();
    const key = `${shownDate}|${p ? p.id : ''}`;
    // 同一天同一個人：接著翻；換人或換日子才是新的一張，從牌背翻
    if (key === dailyKey) redraw(dailyBox, () => paintDaily(key, p));
    else paintDaily(key, p);
    dailyKey = key;
  }
  function paintDaily(key, p) {
    const c = readCard(dailyCard(shownDate, p ? p.id : ''), 'general');
    const [today] = tarotMaster({ cards: [c], spread: 'single' }).points;
    const notes = load('tarotDailyNotes', {}) || {};
    const note = h('input', { type: 'text', maxlength: 60, value: typeof notes[key] === 'string' ? notes[key] : '', placeholder: '今天的心得（可不填，只存在這支手機）', 'aria-label': '今日一張的心得' });
    fill(dailyBox, h('section', { class: 'card daily-tarot' },
      h('div', { class: 'daily-row' },
        cardButton(c, 0),
        h('div', {},
          h('h2', { text: `今日一張${p ? `・${p.name}` : ''}` }),
          h('div', { class: 'tarot-name' }, h('b', { text: c.card }), h('span', { class: 'badge', text: c.orientation })),
          h('p', { class: 'say', text: `${today.claim}。` }),
          h('p', { class: 'say' }, h('b', { text: '怎麼做：' }), today.so))),
      h('div', { class: 'row-input' }, note, h('button', {
        type: 'button',
        class: 'btn small',
        text: '存心得',
        onclick: () => {
          const all = load('tarotDailyNotes', {}) || {};
          const v = note.value.trim();
          if (v) all[key] = v;
          else delete all[key];
          // 只留最近的幾十天
          const kept = Object.fromEntries(Object.entries(all).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, NOTE_KEEP));
          ctx.toast(save('tarotDailyNotes', kept) ? '心得已存在這支手機' : '手機儲存空間不足，心得沒有存成功');
        },
      })),
      h('p', { class: 'hint', text: '每天依日期和人固定配一張（不是隨機抽），當作今天的提醒；明天會換一張。點牌可以放大看。' })));
  }

  // ── 主題、牌陣、問題、抽牌
  function renderControls() {
    const rec = TOPIC_SPREAD[topic];
    const sel = h('select', {
      'aria-label': '牌陣',
      onchange: (e) => {
        spread = e.target.value;
        save('tarotSpread', spread);
        showEmpty();
        renderControls();
      },
    }, SPREADS.map((s) => h('option', { value: s.id, text: `${s.label}${s.id === rec ? '（推薦）' : ''}` })));
    sel.value = spread;
    const recSpread = SPREADS.find((s) => s.id === rec);
    fill(controls, h('section', { class: 'card' },
      segmented({
        name: 'tarot-topic',
        label: '問的主題',
        value: topic,
        options: TOPICS.map((t) => ({ value: t.id, label: t.label })),
        onChange: (next) => {
          topic = next;
          save('tarotTopic', topic);
          showEmpty();
          renderControls();
        },
      }),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '牌陣' }), sel),
      spread !== rec ? h('p', { class: 'small muted' }, `問${TOPICS.find((t) => t.id === topic).label}推薦用「${recSpread.label}」。`, h('button', { type: 'button', class: 'link', text: '改用推薦', onclick: () => { spread = rec; save('tarotSpread', spread); showEmpty(); renderControls(); } })) : null,
      spread === 'choice' ? h('div', { class: 'row2' }, h('div', { class: 'field' }, h('span', { class: 'field-label', text: '選擇 A' }), optA), h('div', { class: 'field' }, h('span', { class: 'field-label', text: '選擇 B' }), optB)) : null,
      question,
      motionPolicy() === 'full'
        ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: ritualOn, onchange: (e) => { ritualOn = e.target.checked; save('tarotRitual', ritualOn); } }), h('span', { text: '抽牌時進入儀式畫面（洗牌、攤牌、自己挑牌）' }))
        : null,
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', text: '洗牌並抽牌', onclick: draw })),
      h('p', { class: 'hint', text: '使用手機的加密亂數洗整副牌：78 張每張機率相同、同一次不會重複，正逆位各半；儀式裡挑哪一張都一樣公平。抽到的牌會存進「我的」查詢紀錄（只在這支手機），問題不會存。' })));
  }

  // 連按兩下：儀式的程式和樣式還在下載時再按一次，會疊兩個儀式、抽兩次存兩筆紀錄
  let drawing = false;
  async function draw() {
    if (drawing) return;
    drawing = true;
    try {
      await drawOnce();
    } catch (err) {
      // 以前沒接：牌抽了、畫面上什麼都沒出現
      lastResult = null;
      fill(resultBox, h('section', { class: 'card' },
        h('p', { class: 'warn', text: `抽到的牌畫到一半出錯（${err && err.message ? err.message : '原因不明'}）。再按一次「洗牌並抽牌」；還是不行請截圖回報。` })));
      scrollToEl(resultBox);
    } finally {
      drawing = false;
    }
  }

  async function drawOnce() {
    const sp = SPREADS.find((s) => s.id === spread);
    const topicLabel = TOPICS.find((t) => t.id === topic).label;
    let r;
    let ritual = null;
    if (useRitual()) {
      // 儀式的程式和樣式表（css/tarot-ritual.css）都是用到才載入：載不到（換版到一半會先自動重新載入、沒網路）就直接抽，
      // 不能讓按鈕按了沒反應，也不能打開一個沒有樣式、整頁亂掉的全畫面
      try {
        ritual = await import('../ui/tarot-ritual.js').then((m) => m.tarotRitualReady().then(() => m));
      } catch (err) {
        const text = failureText(err, '抽牌儀式載入失敗，先直接幫你抽。', { net: '抽牌儀式需要網路下載一次，先直接幫你抽。' });
        if (text === null) return;
        ctx.toast(text);
      }
    }
    if (ritual) {
      const deck = shuffleDeck();
      const picks = await ritual.runRitual({
        backImage: images.get('back') || null,
        title: `${sp.short}・${topicLabel}`,
        positions: sp.positions.map(optionName),
        reveal: (k) => {
          const c = readCard(fromPicks('single', deck, [k]).cards[0], topic);
          return { face: faceOf(c), reversed: c.orientation === '逆位' };
        },
      });
      if (!picks) return; // 關掉儀式＝不抽
      r = fromPicks(spread, deck, picks);
    } else {
      r = drawSpread(spread);
    }
    lastResult = { r, topic, q: question.value.trim() };
    renderResult();
    // 儀式裡已經一張張翻開看過了：下面的解讀直接是翻開的牌，不要再從牌背翻一次
    if (ritual) resultBox.querySelectorAll('.tc').forEach(settle);
    // 牌都翻開了才亮一下整張結果卡；讀螢幕軟體念一次抽到哪幾張
    revealResult(resultBox.firstElementChild, { delay: remaining(resultBox, 'tc-flip') });
    announce(`抽好了：${r.cards.map((c) => `${c.card}（${c.orientation}）`).join('、')}。老師說：${resultBox.querySelector('.master-verdict').textContent}`);
    // 存進本機紀錄：只存牌與主題，不存問題（畫面上承諾問題不儲存）
    ctx.addHistory({ type: 'tarot', title: `${r.label}牌陣・${topicLabel}`, summary: r.cards.map((c) => `${c.position}：${c.card}（${c.orientation}）`).join('；') });
    scrollToEl(resultBox);
  }

  /** 抽到的牌排成一排：位置、牌名，倒著的寫「逆位」；點一張放大看 */
  function cardRow(cards) {
    return h('ol', { class: cards.length > 3 ? 'tc-row many' : 'tc-row', 'aria-label': '抽到的牌', style: { '--n': String(cards.length) } }, cards.map((c, i) => h('li', {},
      cardButton(c, i),
      h('span', { class: 'pos', text: c.position }),
      h('b', { text: c.card }),
      c.orientation === '逆位' ? h('span', { class: 'badge', text: '逆位' }) : null)));
  }

  function renderResult() {
    if (!lastResult) return;
    const { r, q } = lastResult;
    const cards = r.cards.map((c) => readCard(c, lastResult.topic));
    const sp = readSpread(cards, r.spread);
    const topicLabel = TOPICS.find((t) => t.id === lastResult.topic).label;
    const title = `${r.label}牌陣・${topicLabel}`;
    const say = (options) => tarotMaster({ cards, spread: r.spread, topic: lastResult.topic, options });
    const m = say({ a: optA.value, b: optB.value });
    const list = h('ol', { class: 'tarot-list' }, cards.map((c, i) => h(
      'li',
      { class: c.orientation === '逆位' ? 'rev' : '' },
      cardButton(c, i),
      h('div', { class: 'tarot-body' },
        h('span', { class: 'pos', text: r.spread === 'celtic' ? `${i + 1}．${c.position}` : optionName(c.position) }),
        h('div', { class: 'tarot-name' }, h('b', { text: c.card }), h('span', { class: 'badge', text: c.orientation }), c.major ? h('span', { class: 'badge alt', text: '大牌' }) : null),
        h('p', { class: 'muted small', text: c.keywords }),
        h('p', { text: c.frame }),
        c.topicText ? h('p', { class: 'tarot-topic', text: c.topicText }) : null,
        revBlock(c),
        c.person ? h('p', { class: 'muted say', text: c.person }) : null),
    )));
    fill(resultBox,
      masterCard({
        id: 'tarot-result',
        sub: title,
        lead: [
          q ? h('p', { class: 'muted tc-q', text: `問題：${q}` }) : null,
          r.spread === 'celtic' ? celticLayout(cards) : cardRow(cards),
        ],
        verdict: m.verdict,
        points: m.points,
        closing: m.closing,
        basis: basisText(m.basis, ctx.getSettings()),
        // 換牌圖、改設定會整塊重畫：打開的「看完整解讀」照樣開著
        fullOpen: !!resultBox.querySelector('details.master-full')?.open,
        tail: h('div', { class: 'actions' }, h('button', {
          type: 'button',
          class: 'btn',
          text: '存成圖卡',
          onclick: () => ctx.share({
            title: `塔羅・${title}`,
            subtitle: q ? `問題：${q}` : '',
            private: ['subtitle'], // 自己寫的問題：匿名時拿掉
            // 選項的名字也是自己寫的：圖卡上一律寫「選擇 A」「選擇 B」
            lines: [say({}).verdict, ...cards.map((c) => `${c.position}｜${c.card}（${c.orientation}）：${cardSay(c).say}`), `老師叮嚀：${m.closing}`],
          }, 'tarot.png'),
        })),
      }),
      processFold([
        h('section', { class: 'card', id: 'tarot-cards' },
          h('h2', { text: '逐張解讀' }),
          list,
          h('p', { class: 'hint', text: '同一張牌放在不同位置、問不同的事，意思會不一樣：牌位決定怎麼讀（例如好牌落在「阻力」，是提醒你別太樂觀），主題決定看哪個面向。點牌可以放大看。' })),
        cards.length >= 3 ? h('section', { class: 'card', id: 'tarot-whole' },
          h('h2', { text: '整副牌怎麼看' }),
          h('p', { class: 'tarot-summary', text: sp.summary }),
          sp.insights.length ? h('ul', { class: 'reasons' }, sp.insights.map((x) => h('li', { class: 'tone-info' }, h('b', { text: `${x.title}：` }), h('span', { text: x.text })))) : null) : null,
      ], { key: 'tarot', label: cards.length > 1 ? '看每一張牌怎麼讀' : '看這張牌怎麼讀' }));
  }

  /** 凱爾特十字：中間的十字（第 2 張橫壓在第 1 張上）＋右邊一柱（由下往上 7～10） */
  function celticLayout(cards) {
    const SLOT = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10'];
    return h('div', { class: 'celtic', role: 'group', 'aria-label': '凱爾特十字牌陣' }, cards.map((c, i) => {
      const btn = cardButton(c, i, ` celtic-card ${SLOT[i]}`);
      btn.setAttribute('aria-label', `第 ${i + 1} 張「${c.position}」：${c.card}（${c.orientation}），點一下放大`);
      btn.append(h('span', { class: 'celtic-no', 'aria-hidden': 'true', text: String(i + 1) }));
      return btn;
    }));
  }

  // ── 自訂牌組
  async function refreshImages() {
    try {
      const store = await import('../ui/deck-store.js');
      images = await store.loadDeck();
    } catch {
      images = new Map(); // 私密瀏覽等不能用 IndexedDB 時，照常用內建牌面
    }
    renderDeck();
    renderDaily();
    if (lastResult) redraw(resultBox, renderResult);
  }
  let pickId = 'major-0'; // 逐張換圖目前選的牌

  /** 換了牌圖之後：重讀圖片、重畫牌組區、今日一張與結果 */
  async function afterDeckChange(store, message) {
    images = await store.loadDeck();
    renderDeck(message);
    renderDaily();
    if (lastResult) redraw(resultBox, renderResult);
  }

  /** 牌組的動作沒做成：檔案下載不到時不印瀏覽器的英文錯誤；換版到一半會自己重新載入，不用畫 */
  const deckFailed = (what) => (err) => {
    const why = failureText(err, (err && err.message) || '請再試一次', { net: STALE_TEXT.fetch });
    if (why) renderDeck(`${what}${why}`);
  };

  /** 整副自訂圖打包成 zip（檔名是中文牌名），用分享面板存到「檔案」或傳出去（「我的 → 備份與隱私」也用同一個） */
  async function exportDeck() {
    const store = await import('../ui/deck-store.js');
    if (!(await store.exportDeckZip({ sheet: ctx.sheet, date: dateKey() }))) renderDeck('還沒有自訂牌圖可以匯出。');
  }

  /**
   * 選到的檔案 → 要匯入的圖：zip（本 App 匯出的牌組、電腦壓的）展開成一張一張（用到才解開，不整包讀進記憶體）；
   * 選到備份檔或看不懂的檔，說清楚要去哪裡匯入，不當成圖硬讀（以前 zip 會變成「圖片打不開」）。
   */
  async function expandPicked(files) {
    const items = [];
    const notes = [];
    for (const f of files) {
      if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(f.name)) {
        items.push(f);
        continue;
      }
      const { inspectFile } = await import('../core/backup.js');
      const r = await inspectFile(f);
      if (r.kind === 'zip') items.push(...r.cards);
      if (r.kind === 'error') notes.push(`${f.name}：${r.error}`);
      else if (r.backup) notes.push(`${f.name}${r.kind === 'zip' ? ' 裡有' : ' 是'}備份檔（名單、紀錄），請到「我的 → 備份與隱私 → 匯入備份檔」匯入`);
    }
    return { items, notes };
  }

  /**
   * 檔名看不出是哪張牌的圖（使用者回饋：從相簿一次選 5 張，全部「檔名對不到牌」）：
   * 照檔名順序（IMG_4024、IMG_4025…通常就是存進相簿的順序），從第一張還沒換的牌開始依序對，每一張都可以改。
   * 縮圖一次只縮一張（直接用原圖預覽，幾十張一起解開會把 iPhone 的記憶體吃光、頁面重開）。
   */
  async function assignPanel(files, store, done) {
    const list = [...files].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    const order = CARD_GROUPS.filter((g) => g.label !== '牌背').flatMap((g) => g.ids);
    const status = h('p', { class: 'small', 'aria-live': 'polite', text: '準備預覽…' });
    fill(deckBox, status);
    const thumbs = [];
    for (let i = 0; i < list.length; i += 1) {
      status.textContent = `準備預覽 ${i + 1}／${list.length}…`;
      try { thumbs.push(URL.createObjectURL(await store.thumbOf(list[i]))); } catch { thumbs.push(null); }
    }
    const free = () => thumbs.forEach((u) => u && URL.revokeObjectURL(u));
    const firstFree = Math.max(0, order.findIndex((id) => !images.has(id)));
    const cardOptions = (sel) => [h('option', { value: '', text: '（這張不換）' }), ...CARD_GROUPS.map((g) => h('optgroup', { label: g.label }, g.ids.map((id) => h('option', { value: id, text: `${CARD_NAME.get(id)}${images.has(id) ? '（已換）' : ''}`, selected: id === sel }))))];
    const rows = list.map((file, i) => ({ file, sel: h('select', { 'aria-label': `第 ${i + 1} 張（${file.name}）是哪一張牌`, onchange: check }) }));
    const warn = h('p', { class: 'warn', role: 'status', hidden: true });
    const apply = h('button', { type: 'button', class: 'btn primary', onclick: run });
    const start = h('select', { 'aria-label': '從哪一張牌開始依序對', onchange: () => { seq(Number(start.value)); check(); } },
      order.map((id, k) => h('option', { value: String(k), text: `${CARD_NAME.get(id)}${images.has(id) ? '（已換）' : ''}` })));
    start.value = String(firstFree);
    function seq(from) {
      rows.forEach((r, i) => { const id = order[from + i] || ''; fill(r.sel, cardOptions(id)); r.sel.value = id; });
    }
    function check() {
      const picked = rows.map((r) => r.sel.value).filter(Boolean);
      const dup = [...new Set(picked.filter((id, k) => picked.indexOf(id) !== k))];
      warn.hidden = !dup.length;
      warn.textContent = dup.length ? `同一張牌選了兩次：${dup.map((id) => CARD_NAME.get(id)).join('、')}，請改一下。` : '';
      apply.disabled = !!dup.length || !picked.length;
      apply.textContent = picked.length ? `換這 ${picked.length} 張` : '還沒選牌';
    }
    async function run() {
      const chosen = rows.filter((r) => r.sel.value);
      const ok = [];
      const bad = [];
      for (let k = 0; k < chosen.length; k += 1) {
        apply.disabled = true;
        apply.textContent = `處理中 ${k + 1}／${chosen.length}…`;
        try { await store.saveCardImage(chosen[k].sel.value, chosen[k].file); ok.push(CARD_NAME.get(chosen[k].sel.value)); } catch (err) { bad.push(`${chosen[k].file.name}（${err.message || '讀不進來'}）`); }
      }
      free();
      const msg = [done, ok.length ? `已換 ${ok.length} 張：${ok.slice(0, 6).join('、')}${ok.length > 6 ? '…' : ''}` : '', bad.length ? `${bad.length} 張沒有換成功：${bad.slice(0, 3).join('、')}` : ''].filter(Boolean).join('；');
      await afterDeckChange(store, msg);
    }
    seq(firstFree);
    fill(deckBox,
      done ? h('p', { class: 'small', role: 'status', text: done }) : null,
      h('h3', { text: `這 ${list.length} 張要換成哪幾張牌？` }),
      h('p', { class: 'small', text: '照片的檔名（IMG_1234 這種）看不出是哪張牌：先照檔名順序（通常就是存進相簿的順序）從下面選的牌開始依序對，看縮圖不對的再改。' }),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '從哪一張牌開始依序對' }), start),
      h('ol', { class: 'assign-list' }, rows.map((r, i) => h('li', {},
        thumbs[i] ? h('img', { src: thumbs[i], alt: `第 ${i + 1} 張的縮圖`, width: 60, height: 100 }) : h('span', { class: 'assign-none', text: '看不到預覽' }),
        h('div', { class: 'assign-pick' }, h('span', { class: 'small muted', text: r.file.name }), r.sel)))),
      warn,
      h('div', { class: 'actions' }, apply, h('button', { type: 'button', class: 'btn ghost', text: '取消', onclick: () => { free(); renderDeck(`沒有換：${list.length} 張圖還沒指定是哪張牌。`); } })));
    check();
  }

  function renderDeck(message = null) {
    const count = [...images.keys()].filter((k) => k !== 'back').length;
    const hasBack = images.has('back');
    const input = h('input', {
      type: 'file',
      // 也收 zip：換手機時把「匯出牌組」的 zip 直接選進來
      accept: 'image/*,.zip,application/zip',
      multiple: true,
      class: 'visually-hidden',
      tabindex: '-1',
      'aria-label': '選擇牌圖檔案或牌組 zip',
      onchange: async (e) => {
        const files = [...(e.target.files || [])];
        e.target.value = '';
        if (!files.length) return;
        const status = h('p', { class: 'small', 'aria-live': 'polite', text: '處理中…' });
        fill(deckBox, status);
        try {
          const store = await import('../ui/deck-store.js');
          const { items, notes } = await expandPicked(files);
          const res = await store.importFiles(items, { onProgress: (i, n) => { status.textContent = `處理中 ${i}／${n}…（一張一張縮小再存，不會上傳）`; } });
          const parts = [`已匯入 ${res.saved} 張`, ...notes];
          if (res.failed.length) parts.push(`${res.failed.length} 張讀不進來：${res.failed.slice(0, 3).map((x) => `${x.name}（${x.reason}）`).join('、')}`);
          images = await store.loadDeck();
          // iPhone 相簿的照片都叫 IMG_1234、改不了檔名：對不到牌的不丟掉，讓使用者看縮圖指定是哪張牌
          if (res.unmatched.length) await assignPanel(res.unmatched, store, res.saved ? parts.join('；') : '');
          else await afterDeckChange(store, parts.join('；'));
        } catch (err) {
          deckFailed('匯入失敗：')(err);
        }
      },
    });
    // 逐張換圖：先選牌、再從相簿挑一張（iPhone 相簿的照片改不了檔名，靠檔名認牌不方便）
    const one = h('input', {
      type: 'file',
      accept: 'image/*',
      class: 'visually-hidden',
      tabindex: '-1',
      'aria-label': '選擇這張牌的圖',
      onchange: async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        try {
          const store = await import('../ui/deck-store.js');
          await store.saveCardImage(pickId, file);
          await afterDeckChange(store, `已換成你的圖：${CARD_NAME.get(pickId)}`);
        } catch (err) {
          deckFailed(`${CARD_NAME.get(pickId)}沒有換成功：`)(err);
        }
      },
    });
    const pickSel = h('select', {
      'aria-label': '要換圖的牌',
      onchange: (e) => { pickId = e.target.value; renderDeck(); },
    }, CARD_GROUPS.map((g) => h('optgroup', { label: g.label }, g.ids.map((id) => h('option', { value: id, text: `${CARD_NAME.get(id)}${images.has(id) ? '（已換）' : ''}` })))));
    pickSel.value = pickId;
    const meta = DECK.find((d) => d.id === pickId);
    const preview = pickId === 'back'
      ? cardBack(images.get('back') || null)
      : cardFace((() => { const c = readCard({ position: '今日指引', card: meta.name, id: meta.id, major: meta.major, orientation: '正位', keywords: meta.upright }, 'general'); return faceOf(c); })());
    fill(deckBox,
      h('p', { text: count || hasBack ? `目前用自訂牌組：已換 ${count}／78 張${hasBack ? '＋牌背' : ''}，缺的牌用內建牌面。` : '目前用內建牌面（金框、星芒與每張牌的圖騰都是本 App 自己畫的）。' }),
      message ? h('p', { class: /失敗|讀不進來|不能|拒絕|空間不足|沒有換成功/.test(message) ? 'warn' : 'small', role: 'status', text: message }) : null,
      h('h3', { text: '逐張換圖（不用改檔名）' }),
      h('div', { class: 'deck-pick' },
        h('div', { class: 'deck-preview', 'aria-hidden': 'true' }, preview),
        h('div', {},
          h('div', { class: 'field' }, h('span', { class: 'field-label', text: '選一張牌' }), pickSel),
          h('div', { class: 'actions' },
            h('button', { type: 'button', class: 'btn primary', text: images.has(pickId) ? '換一張圖' : '選圖', onclick: () => one.click() }),
            images.has(pickId) ? h('button', {
              type: 'button',
              class: 'btn ghost',
              text: '改回內建',
              onclick: async () => {
                try {
                  const store = await import('../ui/deck-store.js');
                  await store.removeCard(pickId);
                  await afterDeckChange(store, `${CARD_NAME.get(pickId)}改回內建牌面`);
                } catch (err) {
                  deckFailed(`${CARD_NAME.get(pickId)}沒有換成功：`)(err);
                }
              },
            }) : null,
            one))),
      h('h3', { text: '一次匯入很多張' }),
      h('p', { class: 'small', text: '從相簿一次選很多張：檔名對得到牌的直接換；對不到的（相簿的 IMG_1234）會讓你看縮圖指定是哪張牌。' }),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn', text: '匯入牌圖', onclick: () => input.click() }),
        count || hasBack ? h('button', { type: 'button', class: 'btn', text: '匯出牌組（zip）', onclick: () => exportDeck().catch(deckFailed('匯出失敗：')) }) : null,
        count || hasBack ? h('button', {
          type: 'button',
          class: 'btn ghost',
          text: '移除自訂牌組',
          onclick: async () => {
            if (!window.confirm('匯入的牌圖會從這支手機刪除，改回內建牌面，確定？')) return;
            try {
              const store = await import('../ui/deck-store.js');
              await store.clearDeck();
            } catch (err) {
              deckFailed('移除失敗：')(err);
              return;
            }
            images = new Map();
            renderDeck('已移除，改回內建牌面');
            renderDaily();
            if (lastResult) redraw(resultBox, renderResult);
          },
        }) : null,
        input),
      h('details', { class: 'more' }, h('summary', { text: '檔名取成牌名，就不用一張一張指定' }),
        h('p', { class: 'small', text: '從「檔案」App 匯入時，檔名是牌名的會自動認出來，中文或英文都可以：' }),
        h('ul', { class: 'plain small' },
          h('li', { text: '大牌：愚者.jpg、魔術師.jpg…世界.jpg，或 00.jpg～21.jpg、the-fool.jpg' }),
          h('li', { text: '小牌：權杖王牌.jpg、聖杯三.jpg、寶劍侍者.jpg、錢幣國王.jpg，或 cups-03.jpg、ace-of-wands.jpg、Pents14.jpg' }),
          h('li', { text: '牌背：back.jpg 或 牌背.jpg（選用）' })),
        h('p', { class: 'small', text: '對不到的不會亂配到別張牌，會請你指定。用 AI 畫的圖請它不要寫字，牌名會由 App 蓋在牌面下方。' })),
      h('p', { class: 'hint', text: '只匯入你有權使用的圖。圖片縮小後只存在這支手機，不會上傳，也不放進備份檔（圖比較大）。換手機：先按「匯出牌組（zip）」存到「檔案」，到新手機按「匯入牌圖」選那個 zip。' }));
  }

  // 第二天再打開（App 一直開著）時換今日一張
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && dateKey() !== shownDate) renderDaily();
  });
  ctx.onProfile(renderDaily);
  // 動畫強度改了（App 裡的設定或系統的「減少動態效果」），儀式開關要跟著顯示或隱藏
  onMotionChange(renderControls);

  root.append(dailyBox, controls, resultBox, h('section', { class: 'card' }, h('details', { class: 'more first' }, h('summary', { text: '牌組：內建牌面或自訂（例如動漫風牌圖）' }), deckBox)));
  renderDaily();
  renderControls();
  showEmpty();
  renderDeck();
  refreshImages();
  // 在「我的 → 備份與隱私」從 zip 匯入牌圖後，這一頁的牌面跟著換
  window.addEventListener('star-deck-changed', refreshImages);
}
