// 命盤 → 時辰不確定（13 個時辰對照）＋推測時辰。
// V2 第 5 輪 5C：打開先看老師講「哪些照樣看得準、哪些先別看、去哪裡查時間」（core/hours-master.js）；
// 13 個時辰的逐項比對收進「看 13 個時辰排出來差在哪裡」。以前是一段說明加整張對照表，要自己從「時柱：13 個時辰各不相同」看出該怎麼辦。
// 推測時辰（使用者要求：早期常晚報戶口、沒有出生紀錄，還是想用推測的）：用個性（測驗）和人生大事把時辰排序，
// 每條線索都附「比亂猜好多少」（core/hour-guess.js）。採用後存在名單的 hourGuess（不改出生資料），
// 命盤各工具用那個時辰排盤並標「推測」；家人記得的大概時段可以先縮小範圍。
// 已經填了時間的人：老師講離換時辰還有幾分鐘、記錯一個時辰會差什麼，其他都收起來。

import { h } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { asProcess } from '../ui/fold.js';
import { yearAge, ageToday, lifeAt, QUIZ_AGE } from '../core/age.js';

const isoDate = (t) => `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
const METER_TONE = { strong: 'tone-good', weak: 'tone-info', none: 'tone-bad' };
const SHOW = 3; // 推測結果先列前三名，其餘收起來：後面的幾乎沒有人會採用

// 13 個時辰各排一次約半秒。選時段、加人生大事、採用推測都會存檔、整頁重畫：出生資料和派別沒變就用上一份（只留一份、只在記憶體）
let memo = { key: '', cands: [] };
function candidatesOf(H, input, o) {
  const key = JSON.stringify([input.date, input.time, input.tz, input.fold, o]);
  if (memo.key !== key) memo = { key, cands: H.hourCandidates(input, o) };
  return memo.cands;
}
// 填線索的那一段開著還是收著（每個人分開記）：加一件人生大事就整頁重畫，收起來的話每加一件都要再打開一次
const cluesOpen = new Map();

/** 會變的項目：每個時辰都不同就直說（逐一看對照表），否則每種結果一行「值：哪幾個時辰」 */
function varyItem(f, count, slotNames) {
  return h('li', { class: 'tone-info' },
    h('b', { text: `${f.system}・${f.label}` }),
    f.groups.length === count && count > 4
      ? h('div', { text: `${count} 個時辰各不相同（逐一看下面的對照表）。` })
      : f.groups.map((g) => h('div', { text: `${g.value}：${slotNames(g.slots)}` })));
}

/**
 * @param kit { ctx, focus(id)：存檔整頁重畫後捲回這張卡, onTool(id, focus)：換到別的工具 }
 */
export async function drawHours(p, guessedInput, opts, { ctx, focus = () => {}, onTool = null }) {
  const [H, M, { PLACES }, G, HW, Z, CAL, TC, { baziClock }, { basisText }] = await Promise.all([
    import('../core/hours.js'), import('../core/hours-master.js'), import('../core/places.js'), import('../core/hour-guess.js'),
    import('../core/hour-windows.js'), import('../core/ziwei.js'), import('../core/calendar.js'), import('../core/trait-check.js'),
    import('../core/bazi.js'), import('../core/sources.js')]);
  // 候選一律從「原本沒有時間」的出生資料排：採用了推測的時辰，也不能拿推測的結果再去推測
  const input = ctx.inputOf(p, { guess: false }) || guessedInput;
  // 上升星座要經緯度：沒填時間的人表單不會帶出生地，改用名單裡選的地點（沒選是台北）
  const raw = p.raw || {};
  const custom = raw.placeId === 'custom' && Number.isFinite(raw.lat) && Number.isFinite(raw.lon) ? { lat: raw.lat, lon: raw.lon, name: '自訂座標' } : null;
  const place = input.place || custom || PLACES[raw.placeId] || PLACES.taipei;
  const cands = candidatesOf(H, input, { gender: p.gender, sect: opts.sect, place, today: opts.today, ziweiSchool: opts.ziweiSchool, ziweiYear: opts.ziweiYear });
  const known = H.knownSlot(input, { solarTime: opts.solarTime });
  const guess = !known && p.hourGuess ? p.hourGuess : null;
  const slotOf = (id) => HW.HOUR_SLOTS.find((x) => x.id === id);
  const who = ctx.callOf(p);
  const age = ageToday(input.date, opts.today);
  const quizLater = Number.isInteger(age) && age < QUIZ_AGE;
  const risingOf = H.HOUR_FIELDS.find((f) => f.key === 'rising').get;
  const saveP = (patch, msg, id = 'hours-guess') => {
    focus(id);
    const res = ctx.savePerson({ ...p, ...patch });
    if (!res.ok) return ctx.toast(res.error);
    ctx.toast(msg);
  };

  const span = H.HOUR_WINDOWS.find((w) => w.id === (known ? '' : p.hourWindow || '')) || H.HOUR_WINDOWS[0];
  const shown = cands.filter((c) => span.slots.includes(c.id));
  const s = H.summarizeHours(cands, span.slots);

  // ── 推測：線索是測驗和人生大事
  const events = p.lifeEvents || [];
  const birthY = input.date.y;
  const todayY = opts.today.y;
  const table = p.gender === '男' || p.gender === '女' ? Z.yearMutagenTable({ school: opts.ziweiSchool, yearDivide: opts.ziweiYear, sect: opts.sect }) : null;
  const g = G.guessHours({ cands, quiz: p.quiz || null, events, table, lunarBirthYear: CAL.solarToLunar(input.date).year, birthYear: birthY, todayYear: todayY, slots: known ? null : span.slots });

  // ── 老師怎麼看
  const life = lifeAt(birthY, todayY);
  // 學齡前兩條線索都還沒有（測驗要國中以上才做，人生大事是結婚、換工作這些）：以前照樣請爸媽「填三件確定年份的大事」，
  // 改成只講去哪裡查出生時間。已經填過的照樣列得出來、刪得掉
  const tooYoung = life === 'tot' && !events.length && !p.quiz;
  const guessBy = guess ? guess.by.map((b) => HW.GUESS_BY[b]).join('、') : '';
  const master = () => {
    if (!known) return M.hoursMaster({ life, cands: shown, s, narrowed: !!span.id, guess: guess ? { name: slotOf(guess.slot).name, by: guessBy } : null, g, canGuess: !quizLater });
    const { clock } = baziClock(input, { solarTime: opts.solarTime });
    const near = H.nearSlots(known);
    // 排盤用的時間和填的不一樣時要講為什麼（日光節約時間減一小時、真太陽時），不然看起來像算錯
    const adjust = opts.solarTime === 'true' ? '換成真太陽時' : clock.h !== input.time.h ? '那天是日光節約時間，鐘面減 1 小時' : '';
    return M.hoursMaster({ life, known: slotOf(known), clock, adjust, margin: H.marginOf(clock), near: H.summarizeHours(cands, near), nearCands: cands.filter((c) => near.includes(c.id)) });
  };
  const m = master();
  const badge = known ? { text: `${slotOf(known).name}時`, cls: 'good' }
    : guess ? { text: `推測：${slotOf(guess.slot).name}時`, cls: 'alt' }
      : { text: shown.length === 1 ? `${shown[0].name}時` : `${span.id ? '剩 ' : ''}${shown.length} 個時辰`, cls: 'alt' };
  // 大概的時段：選了就存（存檔會讓整頁重畫）
  const winSel = known ? null : h('select', {
    'aria-label': '大概的時段',
    onchange: (e) => saveP({ hourWindow: e.target.value || undefined }, e.target.value ? '已記下大概時段' : '已改回 13 個時辰都看', 'hours-master'),
  }, H.HOUR_WINDOWS.map((w) => h('option', { value: w.id, text: w.label })));
  if (winSel) winSel.value = span.id;
  const teacher = masterCard({
    id: 'hours-master',
    sub: known ? `出生時間：${raw.time}` : guess ? '照推測的時辰在看' : span.id ? `家人記得：${span.label}` : '沒有出生時間',
    badge,
    verdict: m.verdict,
    points: m.points,
    closing: m.closing,
    basis: basisText(m.basis, opts),
    notice: winSel ? [h('div', { class: 'field' }, h('span', { class: 'field-label', text: '家人記得大概幾點嗎？（選了會存起來，用來縮小範圍）' }), winSel)] : [],
  });

  // ── 逐項比對（收在摺疊裡）
  const row = (c) => h('li', { class: c.id === known ? 'hour-row known' : 'hour-row' },
    h('div', { class: 'hour-head' }, h('b', { text: `${c.name}時` }), h('span', { class: 'muted small', text: c.range }),
      c.id === known ? h('span', { class: 'badge good', text: '填寫的時間' }) : null,
      guess && c.id === guess.slot ? h('span', { class: 'badge alt', text: '推測' }) : null),
    h('div', { class: 'small', text: [c.bazi && `八字時柱 ${c.bazi.hour}`, c.bazi && c.bazi.ys && `喜用 ${c.bazi.ys}`, c.chenggu && `骨重 ${c.chenggu.text}`].filter(Boolean).join('・') }),
    h('div', { class: 'small', text: [c.rising !== null && `上升 ${risingOf(c)}`, c.ziwei && `紫微命宮 ${c.ziwei.ming}`].filter(Boolean).join('・') }));
  const stable = h('section', { class: 'card', id: 'hours-stable' },
    cardHead(h, 'shield', '不管哪個時辰都一樣', span.id ? `${span.label}的 ${s.count} 個時辰排出來都相同` : '13 個時辰排出來都相同：可以放心看'),
    s.stable.length ? h('ul', { class: 'reasons' }, s.stable.map((f) => h('li', { class: 'tone-good' }, h('b', { text: `${f.system}・${f.label}：` }), h('span', { text: f.value })))) : h('p', { class: 'muted', text: '這幾個時辰之間，排出來的項目都不一樣。' }),
    h('p', { class: 'small', text: '另外，生命靈數、瑪雅曆（銀河印記）、姓名學、血型只看日期或名字，本來就不受時辰影響，照常看。' }));
  const vary = h('section', { class: 'card', id: 'hours-vary' },
    cardHead(h, 'clock', '會跟著時辰變的', known ? '時間記錯的話，差在這幾項' : '這些結論先保留，查到出生時間再看'),
    s.vary.length ? h('ul', { class: 'reasons' }, s.vary.map((f) => varyItem(f, s.count, H.slotNames))) : h('p', { class: 'muted', text: '這個時段裡沒有會變的項目。' }),
    H.isDstDay(input) ? h('p', { class: 'warn', text: '出生那天台灣是日光節約時間：出生證明上的鐘面時間要減 1 小時，才是這裡的時辰範圍。' }) : null,
    opts.solarTime === 'true' ? h('p', { class: 'hint', text: '時辰範圍用的是標準時間；「排盤設定」選了照出生地校正（真太陽時），邊界會前後差幾十分鐘。' }) : null,
    !(p.gender === '男' || p.gender === '女') ? h('p', { class: 'muted small', text: '紫微要有性別才能排：到「我的」補上性別，這裡會多列紫微命宮。' }) : null,
    !input.place ? h('p', { class: 'muted small', text: `上升星座用「${place.name || '台北'}」的位置算。` }) : null,
    h('details', { class: 'more', id: 'hours-table' },
      h('summary', { text: `${s.count} 個時辰逐一看` }),
      h('ol', { class: 'hour-list' }, shown.map(row))));

  // ── 推測時辰
  const hasSources = cands.some((c) => G.hourSources(c).length);
  const eventLabel = (id) => HW.LIFE_EVENTS.find((x) => x.id === id).label;
  const adopt = (r) => saveP({ hourGuess: { slot: r.id, by: g.used, at: isoDate(opts.today) } }, `已採用推測：${r.name}時。命盤各工具會用這個時辰，並標示「推測」`);
  const typeSel = h('select', { 'aria-label': '哪一種人生大事' }, HW.LIFE_EVENTS.map((e) => h('option', { value: e.id, text: e.label })));
  // 欄位窄，提示只寫「西元年」：範圍放在說明文字和錯誤提示裡（整串放進去在 iPhone 上會被切掉）
  const yearIn = h('input', { type: 'number', inputmode: 'numeric', min: String(birthY), max: String(todayY), placeholder: '西元年', 'aria-label': '哪一年（西元）' });
  // 結果排在線索上面：加一件就捲回線索這一段，接著加下一件；結果有沒有變，在提示裡講
  const saveEvents = (lifeEvents, msg) => saveP({ lifeEvents }, table && lifeEvents.length ? `${msg}，上面的結果更新了` : msg, 'hours-clues');
  const addEvent = () => {
    const year = Number(yearIn.value);
    if (!Number.isInteger(year) || year < birthY || year > todayY) return ctx.toast(`年份請填西元 ${birthY}～${todayY} 之間`);
    if (events.length >= HW.LIFE_EVENTS_MAX) return ctx.toast(`最多 ${HW.LIFE_EVENTS_MAX} 件：先刪掉不確定的`);
    const next = HW.sanitizeLifeEvents([...events, { type: typeSel.value, year }]);
    if (next.length === events.length) return ctx.toast('這件事這一年已經加過了');
    saveEvents(next, '已記下（只存在這支手機）');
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
    h('p', { class: 'gold', text: g.best ? `最像的是${g.best.name}時（${g.best.range}）。` : g.tied.length ? `分不出來：${g.tied.map((id) => `${slotOf(id).name}時`).join('、')}一樣像。` : '還分不出來：每個時辰都一樣像。' }),
    h('ul', { class: 'reasons' },
      g.personality ? h('li', { class: METER_TONE[g.personality.meter.level] }, h('b', { text: '個性（測驗）：' }), h('span', { text: g.personality.meter.text })) : null,
      g.life ? h('li', { class: METER_TONE[g.life.meter.level] }, h('b', { text: `人生大事（${g.life.count} 件）：` }), h('span', { text: g.life.meter.text })) : null),
    g.agree === false ? h('p', { class: 'hint', text: `兩條線索最像的時辰不一樣：個性最像${g.quizTop.map((n) => `${n}時`).join('、')}，人生大事最像${g.eventTop.map((n) => `${n}時`).join('、')}。先相信比較不像亂猜的那一條。` }) : null,
    g.life && g.life.count < 3 ? h('p', { class: 'hint', text: '人生大事至少填 3 件，差別才看得出來。' }) : null,
    span.id ? h('p', { class: 'muted small', text: `只在家人記得的時段（${span.label}）裡挑。` }) : null,
    h('ol', { class: 'guess-list' }, g.rows.slice(0, SHOW).map(guessRow)),
    g.rows.length > SHOW ? h('details', { class: 'more', id: 'guess-more' }, h('summary', { text: `其他 ${g.rows.length - SHOW} 個時辰` }), h('ol', { class: 'guess-list', start: String(SHOW + 1) }, g.rows.slice(SHOW).map(guessRow))) : null,
  ] : h('p', { class: 'muted', text: tooYoung ? (known ? '測驗和人生大事都要長大才有，現在排不出填寫的時間對不對。想確認，對一下出生證明上的幾點幾分。' : '測驗和人生大事都要長大才有，現在推不出來。出生證明上有幾點幾分，照「怎麼找到真正的出生時間」去查最準。') : known ? '還沒有線索：做過測驗，或填了人生大事，這裡會排出填寫的時間排第幾。' : '推出來的是最像的時辰，不是查證過的出生時間。先給線索：做測驗，或填三件確定年份的大事。' });

  const nowSlot = guess ? slotOf(guess.slot) : null;
  const clues = tooYoung ? null : h('details', { class: 'more', id: 'hours-clues', open: cluesOpen.get(p.id) ?? !g.used.length, ontoggle: (e) => cluesOpen.set(p.id, e.target.open) },
    h('summary', { text: `線索：個性測驗、人生大事${events.length ? `（${events.length} 件）` : ''}` }),
    h('h3', { text: '線索一：個性（興趣與性格測驗）' }),
    p.quiz
      ? h('p', { class: 'small', text: `用${p.quiz.at ? ` ${p.quiz.at} ` : ''}做的測驗：每個時辰的上升星座、紫微命宮說的個性，和測驗逐句比。` })
      // 未滿 12 歲不叫人去做：測驗的題目給國中以上的人自己作答（age.js 的 QUIZ_AGE）
      : quizLater ? h('p', { class: 'muted small', text: `還沒做測驗：題目給國中以上的人自己作答，${QUIZ_AGE} 歲以後再做。` })
        : h('div', { class: 'actions' }, h('span', { class: 'muted note', text: '還沒做測驗（56 題、約 6 分鐘）。' }),
          onTool ? h('button', { type: 'button', class: 'btn small ghost', text: '去做測驗', onclick: () => onTool('career', 'quiz-card') }) : null),
    !hasSources ? h('p', { class: 'muted small', text: '要有性別（紫微命宮）或出生地（上升星座）才比得了個性。' }) : null,
    h('h3', { text: '線索二：人生大事' }),
    h('p', { class: 'small', text: `填確定的年份就好（西元 ${birthY}～${todayY}）：結婚、生小孩、換工作、搬家、重病開刀、家中長輩離世…越多越準，至少 3 件。只存在這支手機。` }),
    !table ? h('p', { class: 'warn', text: '人生大事要用紫微的流年比對：先到「我的」選性別。' }) : null,
    events.length ? h('ul', { class: 'plain event-list' }, events.map((e, i) => h('li', {},
      h('span', { text: `${yearAge(e.year, birthY)}　${eventLabel(e.type)}` }),
      h('button', { type: 'button', class: 'btn small ghost', text: '刪除', 'aria-label': `刪除 ${e.year} ${eventLabel(e.type)}`, onclick: () => saveEvents(events.filter((_, k) => k !== i), '已刪除') })))) : null,
    h('div', { class: 'event-add' }, typeSel, yearIn, h('button', { type: 'button', class: 'btn small', text: '加入', onclick: addEvent })));

  const guessCard = h('section', { class: 'card', id: 'hours-guess' },
    cardHead(h, 'sparkle', '推測時辰（參考）', tooYoung ? '長大以後才有線索' : known ? '檢查填寫的時間在兩條線索裡排第幾' : '用個性和人生大事，挑出最像的時辰'),
    nowSlot ? h('div', { class: 'guess-now' },
      h('p', {}, h('b', { text: `目前採用的推測：${nowSlot.name}時（${nowSlot.range}）` }),
        h('span', { class: 'muted small', text: `　依${guessBy}${guess.at ? `，${guess.at} 推的` : ''}` })),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small ghost', text: '取消推測（回到不知道時間）', onclick: () => saveP({ hourGuess: null }, '已取消推測的時辰') }))) : null,
    results,
    clues,
    tooYoung ? null : h('details', { class: 'more', id: 'guess-limits' }, h('summary', { text: '推測準不準？' }),
      h('p', { class: 'small', text: '13 個時辰挑最像的，一定挑得出一張，就算資料是亂填的也一樣。所以每條線索都把資料打亂重算 300 次（測驗分數換到別的面向、人生大事換成隨機的年份），看打亂後最像的那張有多常一樣像：打亂了也常常一樣像，就和亂猜差不多。' }),
      h('p', { class: 'small', text: '人生大事的看法（流年命宮走到相關的宮、流年四化進那一宮、大限在那一宮）是命理老師校時辰常用的規則，本 App 整理成固定的計分，沒有研究證實。' }),
      h('p', { class: 'small', text: '用測驗推的時辰：上升星座、紫微命宮本來就是照測驗挑的，之後在「說中與不像」和老師解盤裡，這兩項不再拿來證明個性（不然就是自己證明自己）。' }),
      h('p', { class: 'small', text: '查得到真的出生時間（「怎麼找到真正的出生時間」），永遠比推測準。' })));

  const help = h('section', { class: 'card', id: 'hours-help' },
    cardHead(h, 'book', '怎麼找到真正的出生時間', '比任何推算都準'),
    h('ul', { class: 'reasons' },
      h('li', { class: 'tone-good', text: '出生證明書上記到幾點幾分：正本在當初辦出生登記的戶政事務所（查驗後留存），可以向那裡申請影本；也可以問當初接生的醫院。' }),
      // 這兩條是講早年出生的人，學齡前的孩子用不上
      life === 'tot' ? null : h('li', { class: 'tone-good', text: '早期在家生、請產婆接生的：問家裡有沒有留下結婚時合八字用的紅紙（庚帖、八字帖），或以前請人算命留下的命書，上面常寫著出生時辰。' }),
      life === 'tot' ? null : h('li', { class: 'tone-info', text: '早期常晚報戶口：身分證上的日期可能比實際出生晚幾天到幾個月。以家人記得的生日（常是農曆）為準，在「我的」可以用農曆輸入。' }),
      h('li', { class: 'tone-info', text: '戶籍謄本、身分證通常只有日期，沒有時間。' })));

  // 有時間的人：時辰已經定了，比對、推測、怎麼查都是要用才打開的細節；還沒做測驗的小孩也不推（出生證明上就有）
  const extra = (card, open) => (open ? card : asProcess(card));
  return [teacher, extra(guessCard, !known && !quizLater), extra(help, !known), asProcess(stable), asProcess(vary)];
}
