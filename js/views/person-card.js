// 「我的」名單 → 每個人的卡片（2026-12-15 使用者規格第 3 次上線，#284）：
// 他是你的哪一種人 → 優點（兩家以上同斷的長處）→ 怎麼跟他說話 → 喜好筆記 → 什麼時候找他 → 反過來你是他的哪一種人。
// 用到才載入：me.js 是第一次打開 App 就下載的（首次開啟有 360KB 的預算），卡片的計算、文字表和這支畫面都等按了才下載。
// 計算在 core/person-card.js、core/people-need.js，全部在手機上算；喜好筆記只存在這支手機（records.js 的 note），不送出任何東西。
// 看的人一律是名單上的「我」：卡片回答的是「這個人對我是哪一種人」，和頁首正在查看誰無關。
// 「我」未滿 18 歲、他已經成年（12/17 第六輪）：「反過來」用孩子的講法、不標等級（core 的 backText kid）。

import { h, fill } from '../ui/dom.js';
import { watchYou } from '../ui/you-watch.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { isKid } from '../core/age.js';

/** 兩人都順的日子往後看幾天（和配對的「兩個人都順的日子」一樣長） */
const DAYS = 45;
const NOTE_MAX = 200;
const LV_BADGE = { need: 'good', also: 'good', normal: 'alt', enough: '' };
const count = (s) => Array.from(s).length;
const warn = (text) => h('p', { class: 'warn', text });

/**
 * 畫一個人的卡片。先出「計算中…」，再把整張卡換上；兩人都順的日子、各時辰的比較比較慢，各自算好再補，畫面不等它們。
 * @param {HTMLElement} el 卡片的外框（me.js 放在名單那一列裡）
 * @param {object} given 名單上的人（只用代號找現在的那一筆）
 * @param {object} ctx app.js 的 ctx
 * @param {{onClose?:()=>void, inRole?:boolean}} o onClose：按「收起卡片」；inRole：從「我需要的人」五種人卡點名字打開，
 *   「幫得上」就寫在那一類的標題下面，卡片裡不再列一次（12/15 使用者嫌每段講得都差不多）
 */
export async function drawPersonCard(el, given, ctx, { onClose = null, inRole = false } = {}) {
  // 用名單上現在的那一筆，不用呼叫的人手上的：名單列是整頁重畫時建的，存了筆記不會重畫，
  // 收起再打開時拿到的是舊資料——筆記欄出現舊的字，再改再存就把新筆記蓋掉
  const p = ctx.getPeople().find((x) => x.id === given.id) || given;
  fill(el, h('p', { class: 'muted small', text: '計算中…' }));
  const [B, N, C] = await Promise.all([import('../core/bazi.js'), import('../core/people-need.js'), import('../core/person-card.js')]);
  if (!el.isConnected) return; // 載入時就收起來了
  const name = p.name;
  const O = p.gender === '女' ? '她' : '他';
  const settings = ctx.getSettings();
  const today = zoneToday(DEFAULT_TZ);
  // 性別只用在大運，卡片用不到：不帶就不排大運，名單上的人逐一打開時少一半的計算
  const o = { gender: null, sect: settings.sect, solarTime: settings.solarTime, today };
  const self = ctx.getPeople().find((x) => x.self);
  // 「我」就是小小孩（第一位填的是寶寶）：看卡片的是爸媽，卡片上的「你」換成孩子的名字（之後才補上的字也換）
  const W = ctx.callOf(self);
  if (W !== '你') watchYou(el, () => W);
  const myIn = self ? ctx.inputOf(self) : null;
  const hisIn = ctx.inputOf(p);
  const mine = myIn ? B.buildBazi(myIn, o) : null;
  const his = hisIn ? B.buildBazi(hisIn, o) : null;

  const sections = [];
  let why = null;
  let paintLater = null;
  let helps = false; // 第一段有沒有列「幫得上」：頁尾那句「App 整理」的註明跟著寫
  if (!self) sections.push(warn('名單上找不到「我」（自己那一筆刪掉了），卡片不知道是誰看誰：到「備份與隱私」匯入刪除以前的備份檔，「我」就會回來。'));
  else if (!mine || !mine.ok) sections.push(warn('你的生日資料不完整：按自己那一列的「編輯」補上，卡片才算得出來。'));
  else if (!his || !his.ok) sections.push(warn(`${name}的生日資料不完整：按「編輯」補上，卡片才算得出來。`));
  else {
    const myYs = B.yongShen(mine);
    const hisYs = B.yongShen(his);
    const me = N.personOf(mine);
    const other = N.personOf(his);
    const levels = N.needLevels(me.dm, myYs);
    const tianyi = N.tianyiOf(me);
    // 沒填他的出生時間：另外照晚上 11 點排一次（照設定的子時派別），換類、換天干都註明（和剛認識的人同一套）
    const lateB = hisIn.time ? null : B.buildBazi({ ...hisIn, time: { h: 23, mi: 30 } }, o);
    const q = N.quickLook(me, levels, other, { tianyi, late: lateB && lateB.ok ? N.personOf(lateB) : null });
    // 優點：八字、占星、生命靈數、瑪雅四家（加血型半家）兩家以上同斷的長處；做過測驗的話測驗說不像的不算（和綜合解讀同一套）。
    // 優點的名稱照他的年紀講（第二十二輪：六歲的孩子不寫「有財運、懂理財」，長輩不寫「桃花多」）
    const hisLife = N.lifeOf(his, today.y);
    const st = N.strengthsOf({ gan: other.dayGan, lateGan: q.lateGan, natal: ctx.natalOf(p), date: hisIn.date, mayaCount: settings.mayaCount, bloodType: p.bloodType, quiz: p.quiz || null }, { other: O, life: hisLife });
    // 「幫得上」講的是幫你：照你的年紀用詞（六十歲以上不寫介紹客戶）。
    // 他未滿 18 歲、你已經成年：孩子不是你的幫手，名字和相處用孩子的講法、不標等級、不列「幫得上」（core 的 kidOf）
    const myLife = N.lifeOf(mine, today.y);
    const t = N.quickText(q, { pron: W, other: O, name, lateGood: st.late, life: myLife, otherLife: hisLife });
    helps = !inRole && Boolean(t.helps);
    const back = C.backOf(me, other, hisYs);
    // 你未滿 18 歲、他已經成年：孩子不是大人的幫手，「反過來」寫「對媽媽來說，你是「讓她有成就感的孩子」」、不標等級
    // （以前寫「你是媽媽的「帶資源和機會給她的人」」也需要，12/17 用 15 歲的小安重現）
    const up = N.kidOf(myLife, hisLife);
    // 反過來那一段講的是他需要誰：名字照他的年紀（看孩子是「照顧他、教他的人」，看媽媽是「陪她作伴的人」）
    const bt = C.backText(back, { name, other: O, life: hisLife, kid: up, myLife });
    // 你的出生時間沒填（或是推測的）：最需要哪一類照年、月、日三柱（或推測的時辰）看，各時辰的比較在「我需要的人」
    const myNote = myIn.timeGuess ? '你的時辰是推測的：你最需要哪一類照推測的時辰看，補上出生時間才準。'
      : !myIn.time ? '你的出生時間沒填：你最需要哪一類照年、月、日三柱看，補上出生時間才準。' : null;

    const daysOut = h('p', { class: 'muted small', text: '兩人都順的日子計算中…' });
    const backOut = h('div', { class: 'pcard-back-note' });
    const whyList = h('ul', { class: 'plain small' }, [...C.cardWhy({ me, other, myYs, hisYs, fwd: q, back, tianyi, name, kid: N.kidOf(hisLife, myLife), up }), st.why].map((s) => h('li', { text: s })));
    why = h('details', { class: 'more' }, h('summary', { text: '看推算過程' }), whyList);

    let when = [];
    try {
      const b = C.birthdays(hisIn.date, today);
      when = C.birthdayLines(b, today, { lunarFirst: p.raw.calendar === 'lunar' });
      const ts = C.taisuiAhead(other.zodiacZhi, today);
      // 你或他未滿 18 歲：不寫「大事陪他商量」（大人陪 6 歲的孩子、15 歲的孩子陪爸爸商量大事都不像話）
      const young = isKid(myLife) || isKid(hisLife);
      when.push(...(ts.length ? ts.map((x) => C.taisuiText(x, { birthYear: his.birthYear, other: O, young })) : ['今年和明年都沒有犯太歲。']));
    } catch {
      when = ['生日倒數和太歲這次沒算出來（日期超出農曆換算的範圍）；其他照常看。'];
    }

    sections.push(
      h('div', { class: 'pcard-sec' },
        h('div', { class: 'need-role-head' }, h('h3', { text: t.title }), t.badge ? h('span', { class: `badge ${LV_BADGE[q.level]}`, text: t.badge }) : null),
        h('p', { class: 'need-marks' }, h('span', { class: 'small', text: t.animal }), t.marks.map(([text, cls]) => h('span', { class: `badge ${cls}`, text }))),
        helps ? h('p', { class: 'say need-helps', text: `幫得上：${t.helps}` }) : null,
        h('p', { text: t.tip }),
        t.late ? h('p', { class: 'hint', text: t.late }) : null,
        myNote ? h('p', { class: 'hint', text: myNote }) : null),
      h('div', { class: 'pcard-sec' }, h('h3', { text: '優點' }), st.lines.map((s) => h('p', { text: s })), st.cusp ? h('p', { class: 'hint', text: st.cusp }) : null),
      h('div', { class: 'pcard-sec' }, h('h3', { text: `怎麼跟${O}說話` }), h('ul', { class: 'plain' }, t.talk.map((s) => h('li', { text: s })))),
      noteSection(p, ctx, O),
      h('div', { class: 'pcard-sec' }, h('h3', { text: `什麼時候找${O}` }), daysOut, when.map((s) => h('p', { class: 'say', text: s }))),
      h('div', { class: 'pcard-sec' },
        h('div', { class: 'need-role-head' }, h('h3', { text: `反過來：${bt.title}` }), bt.badge ? h('span', { class: `badge ${LV_BADGE[back.level]}`, text: bt.badge }) : null),
        h('p', { text: bt.tip }),
        backOut),
    );

    paintLater = async () => {
      // 兩人都順的日子：兩人各自照擇日的「見面、找人商量」排（不用約會那一套：家人朋友不是情侶）
      try {
        const [T, CP] = await Promise.all([import('../core/choose-days.js'), import('../core/couple.js')]);
        if (!el.isConnected) return;
        const pick = (bz, who) => T.chooseDays('meet', { from: today, days: DAYS, bazi: bz, natal: ctx.natalOf(who) }).days;
        const days = CP.sharedDays(pick(mine, self), pick(his, p), 3, ['你', name]);
        fill(daysOut, C.daysText(days, DAYS));
        daysOut.className = 'small';
        const reasons = days.map((d) => `${d.label}：${d.reasons.map((r) => r.text).join('、') || '兩人都沒碰到要避開的事'}。`);
        if (reasons.length) whyList.append(h('li', { text: `挑中的日子為什麼順——${reasons.join(' ')}` }));
      } catch {
        fill(daysOut, '兩人都順的日子這次沒算出來；生日、太歲照常看，重新打開卡片再試一次。');
        daysOut.className = 'warn';
      }
      // 反過來那一段會不會因為他的出生時間而變：沒填（或是推測的）才逐一排十二個時辰（模組很大，用到才載入）
      if (hisIn.time && !hisIn.timeGuess) return;
      try {
        const BV = await import('../core/birth-variants.js');
        if (!el.isConnected) return;
        const raw = { ...hisIn, time: null };
        delete raw.timeGuess;
        const vs = BV.birthVariants(raw, { gender: null, sect: settings.sect, today, window: p.hourWindow || '' });
        // 孩子看大人不標等級：同一類就是同一個結果（backKey 的 kid 只比類別）
        const share = BV.shareOf(vs, (v) => [C.backKey(C.backOf(me, N.personOf(v.bazi), B.yongShen(v.bazi)), up)]);
        const key = C.backKey(back, up);
        const x = share.get(key) || 0;
        const others = [...share].filter(([k]) => k !== key).sort((a, b) => b[1] - a[1]).map(([k, w]) => ({ key: k, word: BV.shareWord(w) }));
        fill(backOut, h('p', { class: 'hint', text: C.backNote({ same: { all: x >= 0.995, none: x === 0, word: BV.shareWord(x) }, others, name, other: O, life: hisLife, guess: !!hisIn.timeGuess, window: !!vs.window, kid: up }) }));
      } catch {
        fill(backOut, warn('各時辰的比較這次沒算出來；上面照常看，重新打開卡片再試一次。'));
      }
    };
  }

  if (!sections.some((x) => x.classList.contains('pcard-sec'))) sections.push(noteSection(p, ctx, O));
  fill(el,
    sections,
    why,
    h('p', { class: 'muted small', text: `${helps ? '「幫得上」和' : ''}「怎麼跟${O}說話」是 App 整理的生活經驗對照，不是古書原文；全部在這支手機上算。` }),
    onClose ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: '收起卡片', onclick: onClose })) : null);
  if (paintLater) await paintLater();
}

/**
 * 喜好筆記：使用者自己寫的，200 字內、只存在這支手機。按「儲存筆記」或離開輸入框（change）就存；
 * 存檔不叫各頁重畫（ctx.saveNote），打開中的卡片和捲動位置不會跳
 */
function noteSection(p, ctx, O) {
  const status = h('p', { class: 'muted small', 'aria-live': 'polite' });
  const counter = h('span', { class: 'muted small pcard-count' });
  const ta = h('textarea', {
    rows: 3,
    maxlength: NOTE_MAX,
    'aria-label': `${p.name}的喜好筆記`,
    placeholder: `${O}喜歡什麼、不吃什麼、在意的事、生日想要的禮物…`,
    text: p.note || '',
  });
  let last = p.note || '';
  const paintCount = () => { counter.textContent = `${count(ta.value)}／${NOTE_MAX}`; };
  const saveNote = () => {
    const text = ta.value;
    if (text === last) {
      // 沒改過又按了「儲存筆記」：照樣回一句，按了沒反應會以為壞了
      if (last && !status.textContent) status.textContent = '已存在這支手機。';
      return;
    }
    const r = ctx.saveNote(p.id, text);
    if (!r.ok) {
      status.className = 'warn';
      status.textContent = `筆記沒有存成功：${r.error}`;
      return;
    }
    last = (r.person && r.person.note) || '';
    status.className = 'muted small';
    // 存進去的和打的不一樣（超過 200 字、貼上的文字帶了看不見的控制字元），照存進去的顯示，不默默少字
    if (last !== text.trim()) {
      ta.value = last;
      paintCount();
      status.textContent = count(text.trim()) > NOTE_MAX ? `超過 ${NOTE_MAX} 字：只存了前 ${NOTE_MAX} 字。` : '已存在這支手機（看不見的符號拿掉了）。';
    } else status.textContent = last ? '已存在這支手機。' : '筆記已清空。';
  };
  ta.addEventListener('input', paintCount);
  ta.addEventListener('change', saveNote);
  paintCount();
  return h('div', { class: 'pcard-sec' },
    h('h3', { text: '喜好筆記' }),
    ta,
    h('div', { class: 'pcard-note-bar' }, counter, h('button', { type: 'button', class: 'btn small', text: '儲存筆記', onclick: saveNote })),
    status,
    h('p', { class: 'muted small', text: '只存在這支手機；匯出的備份檔會帶著，分享出去的圖卡不會有。' }));
}
