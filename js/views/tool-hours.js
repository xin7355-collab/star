// 命盤 → 時辰不確定（13 個時辰對照）＋推測時辰。
// 不知道出生時間的人，先看「不管哪個時辰都一樣」的結論，會變的部分並排列出。
// 推測時辰（使用者要求：早期常晚報戶口、沒有出生紀錄，還是想用推測的）：用個性（測驗）和人生大事把時辰排序，
// 每條線索都附「比亂猜好多少」（core/hour-guess.js）。採用後存在名單的 hourGuess（不改出生資料），
// 命盤各工具用那個時辰排盤並標「推測」；家人記得的大概時段可以先縮小範圍。
// 已經填了時間的人也能看：出生證明的時間如果是約略記的，可以看記錯一個時辰會差多少。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { yearAge, ageToday, QUIZ_AGE } from '../core/age.js';

const isoDate = (t) => `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
const METER_TONE = { strong: 'tone-good', weak: 'tone-info', none: 'tone-bad' };

/** 會變的項目：每個時辰都不同就直說（逐一看對照表），否則每種結果一行「值：哪幾個時辰」 */
function varyItem(f, count, slotNames) {
  return h('li', { class: 'tone-info' },
    h('b', { text: `${f.system}・${f.label}` }),
    f.groups.length === count && count > 4
      ? h('div', { class: 'small', text: `${count} 個時辰各不相同（逐一看下面的對照表）。` })
      : f.groups.map((g) => h('div', { class: 'small', text: `${g.value}：${slotNames(g.slots)}` })));
}

/**
 * @param kit { ctx, focus(id)：存檔整頁重畫後捲回這張卡, onTool(id, focus)：換到別的工具 }
 */
export async function drawHours(p, guessedInput, opts, { ctx, focus = () => {}, onTool = null }) {
  const [H, { PLACES }, G, HW, Z, CAL, TC] = await Promise.all([
    import('../core/hours.js'), import('../core/places.js'), import('../core/hour-guess.js'), import('../core/hour-windows.js'),
    import('../core/ziwei.js'), import('../core/calendar.js'), import('../core/trait-check.js')]);
  // 候選一律從「原本沒有時間」的出生資料排：採用了推測的時辰，也不能拿推測的結果再去推測
  const input = ctx.inputOf(p, { guess: false }) || guessedInput;
  // 上升星座要經緯度：沒填時間的人表單不會帶出生地，改用名單裡選的地點（沒選是台北）
  const raw = p.raw || {};
  const custom = raw.placeId === 'custom' && Number.isFinite(raw.lat) && Number.isFinite(raw.lon) ? { lat: raw.lat, lon: raw.lon, name: '自訂座標' } : null;
  const place = input.place || custom || PLACES[raw.placeId] || PLACES.taipei;
  const cands = H.hourCandidates(input, { gender: p.gender, sect: opts.sect, place, today: opts.today, ziweiSchool: opts.ziweiSchool, ziweiYear: opts.ziweiYear });
  const known = H.knownSlot(input, { solarTime: opts.solarTime });
  const guess = !known && p.hourGuess ? p.hourGuess : null;
  const who = p.self ? '你' : p.name;
  const age = ageToday(input.date, opts.today);
  const quizLater = Number.isInteger(age) && age < QUIZ_AGE;
  const risingOf = H.HOUR_FIELDS.find((f) => f.key === 'rising').get;
  const saveP = (patch, msg, id = 'hours-guess') => {
    focus(id);
    const res = ctx.savePerson({ ...p, ...patch });
    if (!res.ok) return ctx.toast(res.error);
    ctx.toast(msg);
  };

  const body = h('div', { class: 'hours-body' });
  let win = known ? '' : p.hourWindow || '';

  // 大概的時段：選了就存（存檔會讓整頁重畫，重畫時從名單讀回來）
  const winSel = known ? null : h('select', {
    'aria-label': '大概的時段',
    onchange: (e) => {
      win = e.target.value;
      paint(); // 先畫：存檔後整頁重排 13 張盤要一點時間
      saveP({ hourWindow: win || undefined }, win ? '已記下大概時段' : '已改回 13 個時辰都看', 'hours-intro');
    },
  }, H.HOUR_WINDOWS.map((w) => h('option', { value: w.id, text: w.label })));
  if (winSel) winSel.value = win;

  function paint() {
    const window = H.HOUR_WINDOWS.find((w) => w.id === win) || H.HOUR_WINDOWS[0];
    const s = H.summarizeHours(cands, window.slots);
    const shown = cands.filter((c) => window.slots.includes(c.id));
    const row = (c) => h('li', { class: c.id === known ? 'hour-row known' : 'hour-row' },
      h('div', { class: 'hour-head' }, h('b', { text: `${c.name}時` }), h('span', { class: 'muted small', text: c.range }),
        c.id === known ? h('span', { class: 'badge good', text: '填寫的時間' }) : null,
        guess && c.id === guess.slot ? h('span', { class: 'badge alt', text: '推測' }) : null),
      h('div', { class: 'small', text: [c.bazi && `八字時柱 ${c.bazi.hour}`, c.bazi && c.bazi.ys && `喜用 ${c.bazi.ys}`, c.chenggu && `骨重 ${c.chenggu.text}`].filter(Boolean).join('・') }),
      h('div', { class: 'small', text: [c.rising !== null && `上升 ${risingOf(c)}`, c.ziwei && `紫微命宮 ${c.ziwei.ming}`].filter(Boolean).join('・') }));
    fill(body,
      h('section', { class: 'card', id: 'hours-stable' },
        cardHead(h, 'shield', '不管哪個時辰都一樣', s.count === 13 ? '13 個時辰排出來都相同：可以放心看' : `${window.label}的 ${s.count} 個時辰排出來都相同`),
        s.stable.length ? h('ul', { class: 'reasons' }, s.stable.map((f) => h('li', { class: 'tone-good' }, h('b', { text: `${f.system}・${f.label}：` }), h('span', { text: f.value })))) : h('p', { class: 'muted', text: '這幾個時辰之間，排出來的項目都不一樣。' }),
        h('p', { class: 'small', text: '另外，生命靈數、瑪雅曆（銀河印記）、姓名學、血型只看日期或名字，本來就不受時辰影響，照常看。' })),
      h('section', { class: 'card', id: 'hours-vary' },
        cardHead(h, 'clock', '會跟著時辰變的', '這些結論先保留，查到出生時間再看'),
        s.vary.length ? h('ul', { class: 'reasons' }, s.vary.map((f) => varyItem(f, s.count, H.slotNames))) : h('p', { class: 'muted', text: '這個時段裡沒有會變的項目。' }),
        h('details', { class: 'more', id: 'hours-table' },
          h('summary', { text: `${s.count} 個時辰逐一看` }),
          h('ol', { class: 'hour-list' }, shown.map(row)))));
  }

  const intro = h('section', { class: 'card feature', id: 'hours-intro' },
    cardHead(h, 'clock', `${who}的時辰對照`, '不知道出生時間時，先看不受時辰影響的結論'),
    known
      ? h('p', { text: `已經填了出生時間（${cands.find((c) => c.id === known).name}時）。出生證明的時間如果是約略記的，下面看得出記錯一個時辰會差多少。` })
      : h('p', { text: '還沒填出生時間：把 13 個時辰（子時分成 0–1 點和 23–24 點）各排一次，只採用「不管哪個時辰都一樣」的結論；想用推測的，看下一張卡。' }),
    winSel ? h('div', { class: 'field' }, h('span', { class: 'field-label', text: '家人記得大概幾點嗎？（選了會存起來，用來縮小範圍）' }), winSel) : null,
    H.isDstDay(input) ? h('p', { class: 'warn', text: '出生那天台灣是日光節約時間：出生證明上的鐘面時間要減 1 小時，才是下面的時辰範圍。' }) : null,
    opts.solarTime === 'true' ? h('p', { class: 'hint', text: '時辰範圍用的是標準時間；「排盤設定」選了真太陽時，邊界會前後差幾十分鐘。' }) : null,
    !(p.gender === '男' || p.gender === '女') ? h('p', { class: 'muted small', text: '紫微要有性別才能排：到「我的」補上性別，這裡會多列紫微命宮。' }) : null,
    !input.place ? h('p', { class: 'muted small', text: `上升星座用「${place.name || '台北'}」的位置算。` }) : null);

  // ── 推測時辰
  const events = p.lifeEvents || [];
  const birthY = input.date.y;
  const todayY = opts.today.y;
  const table = p.gender === '男' || p.gender === '女' ? Z.yearMutagenTable({ school: opts.ziweiSchool, yearDivide: opts.ziweiYear, sect: opts.sect }) : null;
  const windowSlots = known ? null : (H.HOUR_WINDOWS.find((w) => w.id === win) || H.HOUR_WINDOWS[0]).slots;
  const g = G.guessHours({ cands, quiz: p.quiz || null, events, table, lunarBirthYear: CAL.solarToLunar(input.date).year, birthYear: birthY, todayYear: todayY, slots: windowSlots });
  const hasSources = cands.some((c) => G.hourSources(c).length);
  const eventLabel = (id) => HW.LIFE_EVENTS.find((x) => x.id === id).label;
  const slotOf = (id) => HW.HOUR_SLOTS.find((s) => s.id === id);
  const adopt = (r) => saveP({ hourGuess: { slot: r.id, by: g.used, at: isoDate(opts.today) } }, `已採用推測：${r.name}時。命盤各工具會用這個時辰，並標示「推測」`);

  const typeSel = h('select', { 'aria-label': '哪一種人生大事' }, HW.LIFE_EVENTS.map((e) => h('option', { value: e.id, text: e.label })));
  // 欄位窄，提示只寫「西元年」：範圍放在說明文字和錯誤提示裡（整串放進去在 iPhone 上會被切掉）
  const yearIn = h('input', { type: 'number', inputmode: 'numeric', min: String(birthY), max: String(todayY), placeholder: '西元年', 'aria-label': '哪一年（西元）' });
  const addEvent = () => {
    const year = Number(yearIn.value);
    if (!Number.isInteger(year) || year < birthY || year > todayY) return ctx.toast(`年份請填西元 ${birthY}～${todayY} 之間`);
    if (events.length >= HW.LIFE_EVENTS_MAX) return ctx.toast(`最多 ${HW.LIFE_EVENTS_MAX} 件：先刪掉不確定的`);
    const next = HW.sanitizeLifeEvents([...events, { type: typeSel.value, year }]);
    if (next.length === events.length) return ctx.toast('這件事這一年已經加過了');
    saveP({ lifeEvents: next }, '已記下（只存在這支手機）');
  };

  const guessRow = (r) => {
    const adopted = guess && guess.slot === r.id;
    return h('li', { class: adopted ? 'guess-row adopted' : 'guess-row' },
      h('div', { class: 'hour-head' }, h('b', { text: `${r.name}時` }), h('span', { class: 'muted small', text: r.range }),
        adopted ? h('span', { class: 'badge good', text: '目前採用' }) : null,
        r.id === known ? h('span', { class: 'badge good', text: '填寫的時間' }) : null),
      // 分數也寫出來：排序是照分數，只寫「對上幾件」會看不懂為什麼對上少的排前面
      h('div', { class: 'small', text: [r.quiz && `個性 ${r.quiz.score > 0 ? '+' : ''}${r.quiz.score}（說中 ${r.quiz.hit}、不像 ${r.quiz.miss}）`, r.events && `人生大事 ${r.events.score} 分（對上 ${r.events.matched}／${r.events.lines.length} 件）`].filter(Boolean).join('・') }),
      h('details', { class: 'more', id: `guess-why-${r.id}` }, h('summary', { text: '看依據' }),
        h('ul', { class: 'plain small' },
          r.quiz ? r.quiz.lines.map((l) => h('li', { text: `${l.source}說${who}「${l.label}」：${TC.VERDICT[l.verdict].label}（${l.detail}）` })) : null,
          r.events ? r.events.lines.map((l) => h('li', { text: `${yearAge(l.year, birthY)}${l.label}：${l.hits.length ? l.hits.join('、') : '沒有對上'}` })) : null)),
      !known && !adopted ? h('button', { type: 'button', class: 'btn small', text: `用${r.name}時當推測時辰`, onclick: () => adopt(r) }) : null);
  };

  const results = g.used.length ? [
    h('h3', { text: '推測結果' }),
    h('p', { class: 'gold', text: g.best ? `最像的是${g.best.name}時（${g.best.range}）。` : g.tied.length ? `分不出來：${g.tied.map((id) => `${slotOf(id).name}時`).join('、')}一樣像。` : '還分不出來：每個時辰都一樣像。' }),
    h('ul', { class: 'reasons' },
      g.personality ? h('li', { class: METER_TONE[g.personality.meter.level] }, h('b', { text: '個性（測驗）：' }), h('span', { text: g.personality.meter.text })) : null,
      g.life ? h('li', { class: METER_TONE[g.life.meter.level] }, h('b', { text: `人生大事（${g.life.count} 件）：` }), h('span', { text: g.life.meter.text })) : null),
    g.agree === false ? h('p', { class: 'hint', text: `兩條線索最像的時辰不一樣：個性最像${g.quizTop.map((n) => `${n}時`).join('、')}，人生大事最像${g.eventTop.map((n) => `${n}時`).join('、')}。先相信比較不像亂猜的那一條。` }) : null,
    g.life && g.life.count < 3 ? h('p', { class: 'hint', text: '人生大事至少填 3 件，差別才看得出來。' }) : null,
    windowSlots && windowSlots.length < 13 ? h('p', { class: 'muted small', text: `只在家人記得的時段（${H.HOUR_WINDOWS.find((w) => w.id === win).label}）裡挑。` }) : null,
    h('ol', { class: 'guess-list' }, g.rows.slice(0, 5).map(guessRow)),
    g.rows.length > 5 ? h('details', { class: 'more', id: 'guess-more' }, h('summary', { text: `其他 ${g.rows.length - 5} 個時辰` }), h('ol', { class: 'guess-list', start: '6' }, g.rows.slice(5).map(guessRow))) : null,
  ] : h('p', { class: 'muted', text: '加上人生大事，或先做興趣與性格測驗，就能開始推測。' });

  const nowSlot = guess ? slotOf(guess.slot) : null;
  const guessCard = h('section', { class: 'card', id: 'hours-guess' },
    cardHead(h, 'sparkle', '推測時辰（參考）', '用個性和人生大事，挑出最像的時辰'),
    h('p', { text: known
      ? '已經填了出生時間，不用推測；下面的排序可以檢查填寫的時間在兩條線索裡排第幾。'
      : '早期常晚報戶口、沒有出生紀錄時可以用。推出來的是「最像的時辰」，不是查證過的出生時間；每條線索都會標出比亂猜好多少。' }),
    nowSlot ? h('div', { class: 'guess-now' },
      h('p', {}, h('b', { text: `目前採用的推測：${nowSlot.name}時（${nowSlot.range}）` }),
        h('span', { class: 'muted small', text: `　依${guess.by.map((b) => HW.GUESS_BY[b]).join('、')}${guess.at ? `，${guess.at} 推的` : ''}` })),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small ghost', text: '取消推測（回到不知道時間）', onclick: () => saveP({ hourGuess: null }, '已取消推測的時辰') }))) : null,
    h('h3', { text: '線索一：個性（興趣與性格測驗）' }),
    p.quiz
      ? h('p', { class: 'small', text: `用${p.quiz.at ? ` ${p.quiz.at} ` : ''}做的測驗：每個時辰的上升星座、紫微命宮說的個性，和測驗逐句比。` })
      // 未滿 12 歲不叫人去做：測驗的題目給國中以上的人自己作答（age.js 的 QUIZ_AGE）
      : quizLater ? h('p', { class: 'muted small', text: `還沒做測驗：題目給國中以上的人自己作答，${QUIZ_AGE} 歲以後再做。` })
        : h('div', { class: 'actions' }, h('span', { class: 'muted small', text: '還沒做測驗（56 題、約 6 分鐘）。' }),
          onTool ? h('button', { type: 'button', class: 'btn small ghost', text: '去做測驗', onclick: () => onTool('career', 'quiz-card') }) : null),
    !hasSources ? h('p', { class: 'muted small', text: '要有性別（紫微命宮）或出生地（上升星座）才比得了個性。' }) : null,
    h('h3', { text: '線索二：人生大事' }),
    h('p', { class: 'small', text: `填確定的年份就好（西元 ${birthY}～${todayY}）：結婚、生小孩、換工作、搬家、重病開刀、家中長輩離世…越多越準，至少 3 件。只存在這支手機。` }),
    !table ? h('p', { class: 'warn', text: '人生大事要用紫微的流年比對：先到「我的」選性別。' }) : null,
    events.length ? h('ul', { class: 'plain event-list' }, events.map((e, i) => h('li', {},
      h('span', { text: `${yearAge(e.year, birthY)}　${eventLabel(e.type)}` }),
      h('button', { type: 'button', class: 'btn small ghost', text: '刪除', 'aria-label': `刪除 ${e.year} ${eventLabel(e.type)}`, onclick: () => saveP({ lifeEvents: events.filter((_, k) => k !== i) }, '已刪除') })))) : null,
    h('div', { class: 'event-add' }, typeSel, yearIn, h('button', { type: 'button', class: 'btn small', text: '加入', onclick: addEvent })),
    results,
    h('details', { class: 'more', id: 'guess-limits' }, h('summary', { text: '推測準不準？' }),
      h('p', { class: 'small', text: '13 個時辰挑最像的，一定挑得出一張，就算資料是亂填的也一樣。所以每條線索都把資料打亂重算 300 次（測驗分數換到別的面向、人生大事換成隨機的年份），看打亂後最像的那張有多常一樣像：打亂了也常常一樣像，就和亂猜差不多。' }),
      h('p', { class: 'small', text: '人生大事的看法（流年命宮走到相關的宮、流年四化進那一宮、大限在那一宮）是命理老師校時辰常用的規則，本 App 整理成固定的計分，沒有研究證實。' }),
      h('p', { class: 'small', text: '用測驗推的時辰：上升星座、紫微命宮本來就是照測驗挑的，之後在「說中與不像」和老師解盤裡，這兩項不再拿來證明個性（不然就是自己證明自己）。' }),
      h('p', { class: 'small', text: '查得到真的出生時間（最下面「怎麼找到真正的出生時間」），永遠比推測準。' })));

  const help = h('section', { class: 'card', id: 'hours-help' },
    cardHead(h, 'book', '怎麼找到真正的出生時間', '比任何推算都準'),
    h('ul', { class: 'reasons' },
      h('li', { class: 'tone-good', text: '出生證明書上記到幾點幾分：正本在當初辦出生登記的戶政事務所（查驗後留存），可以向那裡申請影本；也可以問當初接生的醫院。' }),
      h('li', { class: 'tone-good', text: '早期在家生、請產婆接生的：問家裡有沒有留下結婚時合八字用的紅紙（庚帖、八字帖），或以前請人算命留下的命書，上面常寫著出生時辰。' }),
      h('li', { class: 'tone-info', text: '早期常晚報戶口：身分證上的日期可能比實際出生晚幾天到幾個月。以家人記得的生日（常是農曆）為準，在「我的」可以用農曆輸入。' }),
      h('li', { class: 'tone-info', text: '戶籍謄本、身分證通常只有日期，沒有時間。' }),
      h('li', { class: 'tone-info', text: '只記得大概（早上、半夜）也有用：在最上面選時段，可以縮小範圍，推測時也只在這幾個時辰裡挑。' })));

  paint();
  return [intro, guessCard, body, help];
}
