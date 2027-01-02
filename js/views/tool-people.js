// 命盤 → 我需要的人（2026-12-15 使用者：「我人生中需要哪些人？」，規格第 2 次上線）：
// 老師總評（最需要、也需要、適量就好）→ 五種人各一段（名單上誰是；人生階段、查剛認識的人收在底下）→ 弱點要誰補 → 卡關時先找誰。
// 去模板化（12/15 使用者：「我怎麼覺得你每個人講的都差不多」）：老師總評講這個人自己的事（core 的 peopleMaster）；
// 看別人的頁面最上面一行寫「你是他的哪一種人」；名字下面放他的優點；自己的頁面點名字直接打開那個人的卡片。
// 計算在 core/people-need.js；名單只用手機上存的生日比對，不送出任何東西。
// 「適量就好」那一類只講類別、不列名字（使用者規格：不給名單上的人貼標籤，也不說「他不是你的貴人」）。
// 剛認識的人（#288）：只輸入生日，看對方是哪一種人；不存名單，表單和結果只在畫面上。
// 弱點要誰補（#285）：最明顯的兩個盲點 → 要找哪種個性（App 整理）→ 名單上誰是（第二輪逐人算優點，先出畫面）。
// 這一頁的人已經成年時，名單上未滿 18 歲的孩子不列進名單對照（孩子不是幫手，12/15 使用者回報；core 的 kidOf），
// 卡片底下寫出不列的是誰；剛認識的人輸入的是孩子，也改用孩子的講法。
// 「我」未滿 18 歲、看的是大人的頁面（12/17 第六輪）：最上面一行、怎麼做、叮嚀用孩子的講法（core 的 peopleMaster youLife），
// 名單註記寫「你」，不把「我」當成孩子的名字列出來。
// 2026-12-23 使用者同意收短（以前 7.4 屏）：卡片外面只留「哪一種人、名單上誰是、要找誰」，
// 盲點為什麼、哪個十年找誰、查生日的表單各收在卡片的摺疊裡；分類方法、每種人幫得上什麼、「App 整理」的說明集中到最下面的推算過程。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { asProcess } from '../ui/fold.js';
import { failureText, STALE_TEXT } from '../ui/stale-module.js';
import { load, save } from '../ui/storage.js';
import { createBirthForm } from '../ui/birthform.js';
// 太陽星座（優點的四家之一）：natal.js 第一次打開 App 就載入了，這裡不多下載
import { buildNatal } from '../core/natal.js';
import { basisText } from '../core/sources.js';
import { peopleBasis } from '../core/master-basis.js';

const LV_BADGE = { need: 'good', also: 'good', normal: 'alt', enough: '' };
// 每排 5 個人讓出一次主執行緒：名單 50 人時（每人排一次八字），畫面先出來、捲動也不卡
const BATCH = 5;
// 每一種人先列幾位，最後一格是「還有 N 位」：名單 20 個人時全部往下排，光名字就佔掉一屏多（只多 1 位時直接列，不用再按一次）。
// 需要的兩種各兩排，平常的不用特地找，一排就好
const SHOW = { need: 3, also: 3, normal: 1 };
const yieldFrame = () => new Promise((r) => setTimeout(r, 0));
// 名單比對出錯：還停在「名單比對中…」的格子（五種人、弱點要誰補、卡關找誰）換成這一句，不一直停在比對中
const MATCH_FAIL = '名單比對這次沒跑完：重新整理再試一次。';

export async function drawPeople(p, input, opts, { ctx, actions, onTool = null }) {
  const noTime = !input.time || !!input.timeGuess;
  const [B, N, T, BV] = await Promise.all([
    import('../core/bazi.js'), import('../core/people-need.js'), import('../core/people-texts.js'),
    noTime ? import('../core/birth-variants.js') : null]);
  const bazi = B.buildBazi(input, opts);
  const ys = bazi.ok ? B.yongShen(bazi) : null;
  if (!ys) return [h('section', { class: 'card' }, h('p', { class: 'warn', text: '這個人的八字排不出來（生日資料不完整）：到「我的」編輯後重新儲存。' }))];

  const year = opts.today.y;
  const W = ctx.callOf(p);
  const P = W === '你' ? '你' : p.gender === '女' ? '她' : '他';
  const settings = ctx.getSettings();
  // 看別人的頁面：名單上的「我」是他的哪一種人（我的日主五行對他是哪一類，和每個人的卡片「反過來」同一個算法）。
  // 名單上沒有「我」、或「我」的生日排不出來，就不寫那一行。「我」的年紀也帶進去：未滿 18 歲看大人用孩子的講法。
  // 「我」是未滿 6 歲的孩子（第一位填的是寶寶）也不寫：看的人是爸媽，不是名單上的「我」
  let youDm = null;
  let youLife = null;
  if (!p.self) {
    const mine = ctx.getPeople().find((x) => x.self);
    const myIn = ctx.callOf(mine) === '你' ? ctx.inputOf(mine) : null;
    const mb = myIn ? B.buildBazi(myIn, { gender: null, sect: settings.sect, solarTime: settings.solarTime, today: opts.today }) : null;
    if (mb && mb.ok) {
      youDm = mb.dayMaster.wx;
      youLife = N.lifeOf(mb, year);
    }
  }
  const m = N.peopleMaster(bazi, ys, { name: W, pron: P, year, youDm, youLife });
  const { levels, life } = m;
  const me = N.personOf(bazi);
  const tianyi = N.tianyiOf(me);
  const others = ctx.getPeople().filter((x) => x.id !== p.id);

  // 沒填出生時間（或時辰是推測的）：十二個時辰各排一次，最需要的那一類有幾成一樣，看得到的一行寫出來
  let notice = null;
  let vs = null; // 各時辰的盤（弱點要誰補也拿來比）
  const ysOf = new Map();
  const ysAt = (v) => (ysOf.has(v) ? ysOf.get(v) : ysOf.set(v, B.yongShen(v.bazi)).get(v));
  if (BV) {
    try {
      const raw = { ...input, time: null };
      delete raw.timeGuess;
      vs = BV.birthVariants(raw, { gender: null, sect: opts.sect, today: opts.today, window: p.hourWindow || '' });
      const share = BV.shareOf(vs, (v) => [N.needRoleOf(v.bazi, ysAt(v))]);
      const x = share.get(m.need) || 0;
      const rest = [...share].filter(([r]) => r !== m.need).sort((a, b) => b[1] - a[1]).map(([role, w]) => ({ role, word: BV.shareWord(w) }));
      notice = h('p', { class: 'hint', id: 'people-share', text: N.shareNote({ need: m.need, same: { all: x >= 0.995, none: x === 0, word: BV.shareWord(x) }, others: rest, guess: !!input.timeGuess, window: !!vs.window, life }) });
    } catch {
      notice = h('p', { class: 'warn', text: '各時辰的比較這次沒算出來；上面的結論照常看，重新整理再試一次。' });
    }
  }

  const master = masterCard({
    title: W === '你' ? '我需要哪些人' : `${W}需要哪些人`,
    sub: '人生最需要哪一種人',
    badge: { text: m.badge, cls: 'good' },
    lead: m.lead ? [h('p', { class: 'need-you', text: m.lead })] : [],
    verdict: m.verdict,
    points: m.points,
    closing: m.closing,
    why: m.why,
    notice,
    basis: basisText(peopleBasis({ gan: [me.dayGan, me.yearGan], noHour: !input.time }), settings),
    combos: m.combos,
    onGo: (view, o) => (view === 'destiny' && o && o.tool && onTool ? onTool(o.tool) : ctx.go(view, o)),
    tail: actions(p, 'people', '我需要的人', m.verdict),
    id: 'people-master',
  });

  // ── 人生階段：大運換到哪一類，那一類的人緣分就多。老師總評已經寫了最需要的那種人哪幾年遇得到，這裡是整段的細節，
  // 收在五種人卡底下（2026-12-23 收短，以前自己一張卡）；沒選性別排不出來，標題就寫，不用打開才知道
  const stages = N.lifeStages(bazi, levels, year);
  // 同一類的兩步大運合成一段（core 的 lifeStages），標籤跟著寫十年或二十年
  const span = (st) => (st.decades > 1 ? '二十年' : '十年');
  const stageLabel = (st) => (st.when === 'now' ? `這${span(st)}` : st.when === 'first' ? `起運後的${span(st)}`
    : stages[0].when === 'now' && stages[0].decades === 1 ? `下個${span(st)}` : `再來的${span(st)}`);
  const stagesFold = () => h('details', { class: 'more', id: 'people-stages' },
    h('summary', { text: stages === null ? '人生階段：沒填性別，排不出來' : '人生階段：哪個十年找誰' }),
    stages === null ? [
      h('p', { class: 'hint', text: '大運要知道性別才排得出來：到「我的」編輯這個人，選男或女。' }),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: '去「我的」', onclick: () => ctx.go('me') })),
    ] : !stages.length ? h('p', { class: 'hint', text: '大運已經走完一輪，這裡不再往下排；五種人照上面看。' })
      : stages.map((st) => h('div', { class: 'need-stage' },
        h('div', { class: 'need-role-head' }, h('b', { text: stageLabel(st) }), h('span', { class: 'muted small', text: `${st.startYear}–${st.endYear}（虛歲 ${st.startAge}–${st.endAge} 歲）` })),
        h('p', { text: N.stageText(st, levels, { name: W, life: N.lifeOf(bazi, Math.max(year, st.startYear)) }) }))));

  // ── 五種人：照重要度排；名單比對完才把名字填進每一段（先出畫面）。
  // 適量就好的幾類不列名字，合成一段：以前每一類各寫一次「不必刻意多找」，兩類就佔掉三分之一屏
  const cards = N.roleCards(levels, { name: W, pron: P, life });
  const listed = cards.filter((c) => c.level !== 'enough');
  const enough = cards.filter((c) => c.level === 'enough');
  const badge = (level) => h('span', { class: `badge ${LV_BADGE[level]}`, text: T.LEVEL_TEXT[level] });
  const slots = Object.fromEntries(listed.map((c) => [c.role, h('div', { class: 'need-names' }, h('p', { class: 'muted small', text: '名單比對中…' }))]));
  const tail = h('div', { class: 'need-foot' });
  // 名單比對（兩輪）跑完前，五種人、弱點要誰補、卡關找誰三張卡標忙碌中（matchList 跑完或出錯都拿掉）：
  // 讀螢幕軟體知道內容還在補，版面稽核也等做完才量（2026-12-18 wide-people-1440：第二輪還在跑就按 Tab，焦點被蓋住）
  const rolesCard = h('section', { class: 'card', id: 'people-roles', 'aria-busy': 'true' },
    cardHead(h, 'twins', '五種人，名單上誰是', p.self ? '照重要排，點名字打開卡片' : `照對${P}多重要排`),
    listed.map((c) => h('div', { class: `need-role lv-${c.level}` },
      h('div', { class: 'need-role-head' }, h('h3', { text: c.title }), badge(c.level)),
      slots[c.role])),
    enough.length ? h('div', { class: 'need-role lv-enough' },
      h('div', { class: 'need-role-head' }, enough.map((c) => h('h3', { text: c.title }))),
      h('p', { class: 'say' }, badge('enough'), ' 不必刻意多找，名單上的人照常相處。')) : null,
    tail,
    stagesFold());

  // ── 點名字打開那個人的卡片：只在自己的頁面（卡片一律是「我」看對方；看媽媽的頁面時，卡片講的不是媽媽和他的關係，不開）。
  // 一次只開一張，開在那一類的名單底下；和「我的」名單同一張卡片（person-card.js，用到才下載）
  let openId = null;
  let cardMod = null;
  const shutCard = () => {
    rolesCard.querySelectorAll('.pcard').forEach((x) => x.remove());
    rolesCard.querySelectorAll('.need-chip[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    openId = null;
  };
  // 卡片很長：收起後把名字捲回眼前、焦點回到名字上，不會停在卡片原本的位置不知道在哪
  const closeCard = (btn) => {
    shutCard();
    btn.scrollIntoView({ block: 'nearest' });
    btn.focus({ preventScroll: true });
  };
  const openCard = (x, btn, host) => {
    shutCard();
    openId = x.id;
    btn.setAttribute('aria-expanded', 'true');
    const box = h('div', { class: 'pcard', role: 'region', 'aria-label': `${x.name}的卡片` });
    host.append(box);
    const draw = (mod) => mod.drawPersonCard(box, x, ctx, { onClose: () => closeCard(btn), inRole: true });
    const fail = (err) => {
      const text = failureText(err, '卡片這次沒有算出來：再點一次名字；一直不行，把 App 從多工畫面往上滑掉再打開。', { net: STALE_TEXT.fetch });
      if (text && box.isConnected) fill(box, h('p', { class: 'warn', text }));
    };
    (cardMod ? Promise.resolve().then(() => draw(cardMod)) : import('./person-card.js').then((mod) => { cardMod = mod; return draw(mod); })).catch(fail);
  };
  const chipOf = new Map(); // 名單上的人 → 他那一格（第二輪算完優點補在名字下面）

  // ── 剛認識的人（#288）：只輸入生日，看對方是哪一種人。不存名單、也不寫進手機：表單和結果只在這張卡上，
  // 換人、換工具（整頁重畫）就清掉
  const qForm = createBirthForm();
  const qOut = h('div', { class: 'need-quick-out', 'aria-live': 'polite' });
  const runQuick = async () => {
    const r = await qForm.read();
    if (!r.ok) return fill(qOut, h('p', { class: 'warn', text: r.error }));
    const o = { gender: null, sect: settings.sect, solarTime: settings.solarTime, today: opts.today };
    // 沒存名單的生日不經過 ctx.inputOf：生肖從哪天換要自己帶，和名單上的人才是同一種算法
    const his = { ...r.value, animalYear: settings.animalYear };
    const b = B.buildBazi(his, o);
    if (!b.ok) return fill(qOut, h('p', { class: 'warn', text: '這個生日排不出八字：檢查年、月、日再查一次。' }));
    // 沒填出生時間：另外照晚上 11 點排一次（照設定的子時派別），天生的五行換了一類才註明
    const late = his.time ? null : B.buildBazi({ ...his, time: { h: 23, mi: 30 } }, o);
    const q = N.quickLook(me, levels, N.personOf(b), { tianyi, late: late && late.ok ? N.personOf(late) : null });
    const natal = buildNatal(r.value);
    // 優點、怎麼說話（#284 加的，和「我的」每個人的卡片同一套）：優點看四家兩家以上同斷，說話方式看出生那天的天干。
    // 優點的名稱照對方的年紀講（第二十二輪）
    const hisLife = N.lifeOf(b, year);
    const st = N.strengthsOf({ gan: q.gan, lateGan: q.lateGan, natal: natal.ok ? natal : null, date: r.value.date, mayaCount: settings.mayaCount }, { other: '對方', life: hisLife });
    // 對方未滿 18 歲、這一頁的人已經成年：孩子的講法，不標等級、不列「幫得上」（core 的 kidOf）
    const t = N.quickText(q, { pron: P, lateGood: st.late, life, otherLife: hisLife });
    fill(qOut,
      h('div', { class: 'need-role-head' }, h('h3', { text: t.title }), t.badge ? h('span', { class: `badge ${LV_BADGE[q.level]}`, text: t.badge }) : null),
      h('p', { class: 'need-marks' }, h('span', { class: 'small', text: t.animal }), t.marks.map(([text, cls]) => h('span', { class: `badge ${cls}`, text }))),
      t.helps ? h('p', { class: 'say need-helps', text: `幫得上：${t.helps}` }) : null,
      h('p', { text: t.tip }),
      // 優點自成一小段：每一項本身是「「細膩敏感」：…」，前面再接「優點：」會連兩個冒號
      h('p', { class: 'say' }, h('b', { text: '優點' })),
      st.lines.map((s) => h('p', { text: s })),
      st.cusp ? h('p', { class: 'hint', text: st.cusp }) : null,
      h('p', { class: 'say' }, h('b', { text: '怎麼跟對方說話：' }), t.talk.join('')),
      t.late ? h('p', { class: 'hint', text: t.late }) : null);
  };
  // 接在五種人卡底下（名單上沒有的人，在同一張卡查是哪一種）；表單收著，攤開就佔一屏。從「找功能」點過來會自己打開
  rolesCard.append(h('details', { class: 'more', id: 'people-quick' }, h('summary', { text: '剛認識的人：輸入生日查是哪一種' }),
    qForm.el,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', text: '看是哪一種人', onclick: runQuick })),
    qOut,
    h('p', { class: 'muted small', text: '只在這支手機上算，不存進名單；要長期記著，到「我的」新增，還能寫喜好筆記。「幫得上」和說話方式是 App 整理的生活經驗對照。' })));

  // ── 弱點要誰補（#285）：盲點 → 要找哪種個性 → 名單上誰是。名單要逐人算優點（四家，每人排一次星盤拿太陽星座），
  // 放在五種人填完之後的第二輪，先出畫面
  const spots = N.blindSpots(bazi, ys);
  // 沒填出生時間：每個盲點各比一次十二個時辰（整組比太嚴，三成多的人才會一樣；逐個比才講得出哪個穩）
  let spotShare = null;
  let shareFail = false;
  if (vs) {
    try {
      spotShare = BV.shareOf(vs, (v) => N.blindKeys(N.blindSpots(v.bazi, ysAt(v))));
    } catch {
      shareFail = true;
    }
  } else if (BV) shareFail = true; // 十二個時辰在上面就沒排出來：這張卡也講清楚，不是安靜少一行註明
  const spotNote = (key, zero = false) => {
    if (!spotShare) return null;
    const x = spotShare.get(key) || 0;
    return h('p', { class: 'hint', text: N.blindNote({ same: { all: x >= 0.995, none: x === 0, word: BV.shareWord(x) }, guess: !!input.timeGuess, window: !!vs.window, zero }) });
  };
  const weakSlots = [];
  const weakWhy = []; // 收在摺疊裡的：盲點的白話、走到哪步大運自己補得到
  const weakCard = h('section', { class: 'card', id: 'people-weak', 'aria-busy': 'true' },
    cardHead(h, 'shield', '弱點要誰補', '最明顯的盲點，找誰來補'),
    !spots.length ? [h('p', { text: T.WEAK_NONE(W, life) }), spotNote('none', true)]
      : spots.map((s, i) => {
        const t = N.weakText(s, { pron: P, life });
        // 兩個盲點要找的是同一類：「要找」、名單、大運只寫一次，第二個接一句同一種人一起補
        const same = i > 0 && spots[0].fix === s.fix;
        const slot = same ? null : h('div', { class: 'need-names' }, h('p', { class: 'muted small', text: '名單比對中…' }));
        const all = h('div'); // 名單人多時外面只列 3 位，全部的人放在摺疊裡
        if (slot) weakSlots.push({ spot: s, slot, all });
        const dy = same ? null : N.weakDayun(s.fix, stages, { pron: P });
        weakWhy.push(h('div', { class: 'need-stage' }, h('b', { text: t.claim }), h('p', { text: t.text }), dy ? h('p', { class: 'say', text: dy }) : null, all));
        return h('div', { class: 'need-weak' },
          h('h3', { text: t.claim }),
          h('p', {}, h('b', { text: '要找：' }), same ? `一樣是${t.want}：找對一個人，兩個盲點一起補。` : `${t.want}。`),
          slot,
          spotNote(N.spotKey(s)));
      }),
    shareFail ? h('p', { class: 'warn', text: '各時辰的比較這次沒算出來；上面的盲點照常看，重新整理再試一次。' }) : null,
    // 沒有盲點時不放：那時畫面上沒有「個性補得到」「八字上」，說明對不到東西
    spots.length ? h('details', { class: 'more', id: 'people-weak-why' }, h('summary', { text: stages ? '盲點怎麼來、哪幾年自己補得到' : '盲點怎麼來' }),
      weakWhy,
      h('p', { class: 'muted small', text: '盲點的白話、要找哪種個性是 App 整理的生活經驗對照，不是古書原文。「個性補得到」看對方兩家以上同斷的優點（和每個人的卡片同一套）；「八字上」看對方出生那天的天干。' })) : null);

  // ── 卡關時先找誰：選一件事，答案和名單上的人一起出來。
  // 選項照這個人的年紀（domainsFor）：孩子是讀書、才藝、心情交友、身體，沒有「工作」「錢」；六十歲以上的「工作」是「辦事、手續」；
  // 記住的選項這個人沒有（例如看大人時選了「錢」，再看孩子）就換成第一項，不寫回去（回到大人那頁還是「錢」）
  const domains = T.domainsFor(life);
  let domain = load('peopleStuck', 'work');
  if (!domains.some((d) => d.id === domain)) domain = domains[0].id;
  let matched = null; // 名單比對完才有：{ byRole: { 角色: [{ name, r }…] } }（同名的兩個人分開算，不用名字當 key）
  let matchFailed = false;
  const answer = h('div', { class: 'need-answer', 'aria-live': 'polite' });
  // 先找誰用五種人卡的同一個名字：短說法「給目標的主管」放在身體、學東西會變成「找主管顧身體」
  const titleOf = Object.fromEntries(cards.map((c) => [c.role, c.title]));
  const paintStuck = () => {
    const k = N.stuckPick(domain, levels, life);
    const names = matched ? matched.byRole[k.role].map((x) => x.name) : null;
    fill(answer,
      // 卡片標題就是「卡關時先找誰」，答案不再唸一次「先找」：多那兩個字，手機上第二行只剩「戶。」，名單 20 人時整頁超過 5 屏
      h('p', {}, h('b', { text: titleOf[k.role] }), `：${k.help}。`),
      !matched ? (matchFailed ? h('p', { class: 'warn', text: MATCH_FAIL }) : h('p', { class: 'muted small', text: '名單比對中…' }))
        : names.length ? h('p', { class: 'say', text: `名單上是：${names.join('、')}` })
          : h('p', { class: 'say', text: `名單上還沒有。${T.say(T.ROLE_PEOPLE[k.role].find, life, W)}` }));
  };
  const sel = h('select', { 'aria-label': '卡在哪一件事', onchange: (e) => { domain = e.target.value; save('peopleStuck', domain); paintStuck(); } },
    domains.map((d) => h('option', { value: d.id, text: d.label })));
  sel.value = domain;
  paintStuck();
  const stuckCard = h('section', { class: 'card', id: 'people-stuck', 'aria-busy': 'true' },
    cardHead(h, 'compass', '卡關時先找誰', '選一件事，看先找哪一種人'),
    sel,
    answer);

  // ── 推算過程：五種人怎麼分、每一種幫得上什麼（收在摺疊裡；術語放這裡，看得到的字都講白話）
  const reasonOf = (role) => (levels[role] === 'need' ? `第一喜用「${ys.primary}」` : levels[role] === 'also' ? `第二喜用「${ys.secondary}」` : levels[role] === 'enough' ? '忌神' : '不是喜用也不是忌神');
  const processCard = asProcess(h('section', { class: 'card', id: 'people-process' },
    cardHead(h, 'grid', '五種人怎麼分', `日主${bazi.dayMaster.gan}${me.dm}（${ys.strength}）：五行對日主的生剋，換成五種人`),
    h('table', { class: 'need-table' },
      h('thead', {}, h('tr', {}, ['哪種人', '五行', '十神', `對${W}`].map((t) => h('th', { scope: 'col', text: t })))),
      h('tbody', {}, N.PEOPLE_ROLES.map((role) => h('tr', {},
        h('td', { text: T.whoOf(role, life) }),
        h('td', { text: N.roleWx(me.dm, role) }),
        h('td', { text: T.starOf(role, life) }),
        h('td', { text: `${T.LEVEL_TEXT[levels[role]]}（${reasonOf(role)}）` }))))),
    h('h3', { text: '每一種人幫得上什麼' }),
    h('div', { id: 'people-helps' }, cards.map((c) => h('div', { class: 'need-stage' }, h('b', { text: c.title }), h('p', { class: 'say need-helps', text: `幫得上：${c.helps}` }),
      // 平常那一類不用特地找：怎麼找收在這裡，外面只寫名單上有沒有
      c.level === 'normal' ? h('p', { class: 'say', text: `怎麼找：${c.find}` }) : null))),
    stages && stages.length ? h('p', { class: 'small', text: `大運：${stages.map((st) => `${st.parts.map((x) => `${x.ganzhi}（天干${x.shishen}）`).join('、')} → ${T.whoOf(st.role, N.lifeOf(bazi, Math.max(year, st.startYear)))}`).join('；')}。` }) : null,
    h('p', { class: 'small', text: `天乙貴人：日干${me.dayGan}、年干${me.yearGan}查表，貴人在${tianyi.zhis.join('、')}（屬${tianyi.animals.join('、')}）。` }),
    h('p', { class: 'small', text: N.blindWhy(spots, bazi, ys, { name: W, life }) }),
    h('p', { class: 'muted small', text: `名單比對：對方天生的五行（出生那天的天干）對${W}是哪一類；名字下面的優點是兩家以上同斷的長處（和每個人的卡片同一套）；生肖六合、半合、拱合看兩個人屬什麼，從哪天換照排盤設定。沒填出生時間的人照出生那天排：晚上 11 點以後出生的人，是哪一類要看出生時間；生在太陽換星座那天的人，優點也要看出生時間。` }),
    h('p', { class: 'muted small', text: `「幫得上」、哪件事找哪一種人是 App 整理的生活經驗對照，不是古書原文；同一件事有好幾種人幫得上時，先找對${P}最重要的那一種。大運換到哪一類，那一類的人緣分就多。` })));

  // ── 名單比對：畫面出來之後才開始，一次 5 個人；換工具、換人（卡片不在畫面上了）就停
  async function matchList() {
    await yieldFrame();
    const byRole = Object.fromEntries(N.PEOPLE_ROLES.map((r) => [r, []]));
    const tyNames = [];
    const skipped = [];
    const kids = []; // 未滿 18 歲、這一頁的人已經成年：孩子不是幫手，不列進五種人、貴人生肖、弱點和卡關的名單（core 的 kidOf）
    let youKid = false; // 「我」自己也是那樣的孩子：註記寫「你」，不把「我」當成孩子的名字（以前寫「…不列進這五種人：我、小寶」）
    const valid = []; // 第二輪逐人算優點用（名字下面、弱點要誰補）
    for (let i = 0; i < others.length; i++) {
      if (i && i % BATCH === 0) await yieldFrame();
      if (!rolesCard.isConnected) return;
      const x = others[i];
      const inp = ctx.inputOf(x);
      // 對方的性別、大運用不到：不帶性別就不排大運，省一半的時間
      const b = inp ? B.buildBazi(inp, { gender: null, sect: settings.sect, solarTime: settings.solarTime, today: opts.today }) : null;
      if (!b || !b.ok) {
        skipped.push(x.name);
        continue;
      }
      const hisLife = N.lifeOf(b, year);
      if (N.kidOf(hisLife, life)) {
        const call = ctx.callOf(x);
        if (call === '你') youKid = true;
        else kids.push(call);
        continue;
      }
      const r = N.matchPerson(me, N.personOf(b), levels, tianyi);
      byRole[r.role].push({ name: x.name, x, r });
      valid.push({ x, inp, gan: b.pillars[2].gan, role: r.role, life: hisLife });
      if (r.tianyi) tyNames.push(x.name);
    }
    matched = { byRole };
    const untimed = valid.filter((v) => !v.inp.time || v.inp.timeGuess).length;
    // 一個人一格：自己的頁面整格是按鈕（點了打開那個人的卡片），看別人的頁面是字；優點第二輪算完補在名字下面
    const chip = (host, { x, r }) => {
      const inner = [h('b', { class: 'need-name', text: x.name }),
        r.tianyi ? h('span', { class: 'badge good', text: '貴人生肖' }) : null,
        r.he ? h('span', { class: 'badge alt', text: `生肖${r.he}` }) : null];
      const box = p.self
        ? h('button', { type: 'button', class: 'need-chip', 'aria-expanded': 'false', onclick: (e) => (openId === x.id ? closeCard(e.currentTarget) : openCard(x, e.currentTarget, host)) }, inner)
        : h('div', { class: 'need-chip' }, inner);
      chipOf.set(x.id, box);
      return h('li', {}, box);
    };
    const names = (host, list, most) => {
      // 有好記號的排前面：先收起來的是沒有記號的人
      const mark = ({ r }) => (r.tianyi ? 2 : 0) + (r.he ? 1 : 0);
      const items = [...list].sort((a, b) => mark(b) - mark(a)).map((e) => chip(host, e));
      const hidden = items.length > most + 1 ? items.slice(most) : [];
      if (!hidden.length) return h('ul', { class: 'need-chips' }, items);
      const more = h('button', { type: 'button', class: 'need-rest' });
      const show = (on) => {
        // 收起來的人卡片正開著：一起收，不留一張不知道是誰的卡
        if (!on && hidden.some((li) => li.querySelector('.need-chip[aria-expanded="true"]'))) shutCard();
        for (const li of hidden) li.hidden = !on;
        more.textContent = on ? '收起來' : `還有 ${hidden.length} 位`;
        more.setAttribute('aria-expanded', String(on));
      };
      more.addEventListener('click', () => show(more.getAttribute('aria-expanded') !== 'true'));
      show(false);
      return h('ul', { class: 'need-chips' }, items, h('li', {}, more));
    };
    for (const c of listed) {
      const list = byRole[c.role];
      fill(slots[c.role], list.length ? names(slots[c.role], list, SHOW[c.level])
        : h('p', { class: 'say' }, h('span', { class: 'muted', text: '名單上還沒有。' }), c.level === 'normal' ? null : c.find));
    }
    fill(tail,
      h('p', { class: 'say', text: `貴人生肖（${tianyi.animals.join('、')}）：名單上${tyNames.length ? `是${tyNames.join('、')}` : '還沒有'}。` }),
      !others.length ? [
        h('p', { class: 'hint', text: `名單上只有${W === '你' ? '你自己' : W}：到「我的」新增家人朋友（填生日），這裡就會標出誰是哪一種人。` }),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: '去新增', onclick: () => ctx.go('me') })),
      ] : null,
      kids.length || youKid ? h('p', { class: 'muted small', id: 'people-kids', text: T.KID_SKIP(kids, W === '你', youKid) }) : null,
      skipped.length ? h('p', { class: 'muted small', text: `沒有列入：${skipped.join('、')}（生日資料不完整，到「我的」補上）。` }) : null,
      // 沒填出生時間的註明在第一輪就放（以前第二輪算完才補）：第二輪不再往這張卡底下插字，
      // 不會把已經捲到下面幾張卡的人、或剛拿到焦點的按鈕往下推（2026-12-18 wide-people-1440 被推到分頁列後面）
      untimed ? h('p', { class: 'muted small', text: `有 ${untimed} 人沒填出生時間：準不準，打開他的卡片看。` }) : null);
    paintStuck();
    await fillPeople(valid);
  }

  // ── 第二輪：名單上每個人的優點（四家兩家以上同斷，和每個人的卡片同一份），每算一個人讓出一次主執行緒。
  // 第一項補在名字下面（12/15 規格：名字旁邊加這個人的優點），整份拿去比對弱點要誰補
  async function fillPeople(valid) {
    const people = [];
    const failed = [];
    for (const { x, inp, gan, role, life: hisLife } of valid) {
      await yieldFrame();
      if (!rolesCard.isConnected) return;
      try {
        // 名字旁的優點照那個人的年紀講（第二十二輪：名單上的長輩不寫「有魅力、桃花多」）
        const st = N.strengthsOf({ gan, natal: ctx.natalOf(x), date: inp.date, mayaCount: settings.mayaCount, bloodType: x.bloodType, quiz: x.quiz || null }, { life: hisLife });
        people.push({ name: x.name, role, top: st.top });
        const box = chipOf.get(x.id);
        if (box && st.top.length) box.append(h('span', { class: 'need-good', text: st.top[0].label }));
      } catch {
        // 優點沒算出來的人還是看八字那一行，名字列在下面，不默默少一個人
        failed.push(x.name);
        people.push({ name: x.name, role, top: [] });
      }
    }
    for (const { spot, slot, all } of weakSlots) {
      const f = N.fillShort(N.whoFills(spot, people), spot, { name: W, pron: P, life });
      const say = (lines) => lines.map((t) => h('p', { class: 'say', text: t }));
      fill(slot, say(f.lines));
      if (f.all) fill(all, say(f.all));
    }
    // 註明放在名字第一次出現的五種人卡底下（優點也是在那裡第一次看到）
    if (failed.length) tail.append(h('p', { class: 'warn', text: `${failed.join('、')}的優點這次沒算出來，名字下面和弱點要誰補只看八字；重新整理再試一次。` }));
  }
  // 出錯時（以前是沒人接的 Promise，畫面一直停在「名單比對中…」）：還沒填的格子換成說明；
  // 跑完、出錯、換人換工具提早停，三張卡的忙碌中都拿掉
  matchList().catch(() => {
    matchFailed = true;
    for (const slot of [...Object.values(slots), ...weakSlots.map((w) => w.slot)]) {
      if (slot.textContent === '名單比對中…') fill(slot, h('p', { class: 'warn', text: MATCH_FAIL }));
    }
    paintStuck();
  }).finally(() => {
    for (const c of [rolesCard, weakCard, stuckCard]) c.removeAttribute('aria-busy');
  });

  return [master, rolesCard, weakCard, stuckCard, processCard];
}
