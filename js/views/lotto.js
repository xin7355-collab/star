// 樂透選號（在「占卜」分頁裡）：今日幸運號碼（三種彩券、可以隨機再抽一組）→ 老師怎麼看這七天的偏財 →
// 收起來的：號碼怎麼選的、七天走勢、中獎機率表（V2 第 5 輪 5B；以前一打開是七條長度差不多的進度條，號碼在第二屏）。
// 號碼只在手機上產生，不會送出；中獎機率不會因為「幸運號碼」改變：號碼底下就寫頭獎機率和「哪一組、哪一天買都一樣」，不收進摺疊。

import { h, clear, scoreClass, fill } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { order, reveal, motionPolicy } from '../ui/motion.js';
import { askMotion } from '../ui/orientation.js';
import { failureText } from '../ui/stale-module.js';
import { revealResult } from '../ui/reveal.js';
import { ballsRow, sidesRow } from '../ui/widgets.js';
import { partsList } from '../ui/parts.js';
import { masterCard } from '../ui/master.js';
import { processFold } from '../ui/fold.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { mainSunSign, SIGNS } from '../core/zodiac.js';
import { lifeAt } from '../core/age.js';
import { sidesOf } from '../core/daily.js';
import { basisText } from '../core/sources.js';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function mountLotto(root, ctx) {
  let token = 0;

  async function render() {
    token += 1;
    const my = token;
    clear(root);
    root.append(h('section', { class: 'card' }, h('div', { class: 'skeleton', style: { height: '90px' } })));
    let mods;
    try {
      mods = await Promise.all([import('../core/bazi.js'), import('../core/windfall.js'), import('../core/numerology.js'), import('../core/timing-life.js'), import('../core/lotto-master.js')]);
    } catch {
      if (my === token) fill(root, h('section', { class: 'card' }, h('p', { class: 'warn', text: '選號元件載入失敗，請確認網路後重新開啟 App。' })));
      return;
    }
    if (my !== token) return;
    const [{ buildBazi }, W, NUM, TL, { lottoMaster }] = mods;
    const person = ctx.getActive();
    const natal = ctx.getNatal();
    const input = person ? ctx.inputOf(person) : null;
    const settings = ctx.getSettings();
    const today = zoneToday(DEFAULT_TZ);
    const life = lifeAt(input ? input.date.y : null, today.y);
    // 頁首選的是孩子：不算偏財走勢、不給號碼（今日頁第十二輪起也不放孩子的偏財卡），只說為什麼、給一顆換回自己的按鈕
    if (life === 'young') {
      fill(root, ...reveal([youngCard(person, today), oddsCard(W)]));
      return;
    }
    let bazi = null;
    if (input) {
      const b = buildBazi(input, { gender: person.gender || null, sect: settings.sect, solarTime: settings.solarTime, today });
      bazi = b.ok ? b : null;
    }
    const signIndex = mainSunSign(natal);
    const birth = input ? input.date : null;
    const profile = W.luckyProfile({ bazi, birth, lifePathNumber: birth ? NUM.lifePath(birth).number : null });
    const pick = pickCard(W, person, today, profile);
    // 沒有生日：七天都是 50，講哪天旺就是亂講，只說填了會多什麼
    if (!bazi) {
      fill(root, ...reveal([pick.card, birthCard(), folded([pick.how, oddsCard(W)])]));
      return;
    }
    const outlook = W.windfallOutlook(today, 7, { bazi, signIndex, birth });
    const natal7 = W.natalWealth(bazi);
    const m = lottoMaster({ list: outlook.list, natal: natal7, life, natalText: TL.natalWealthText(natal7, life), noHour: !input.time });
    const teacher = masterCard({ id: 'lotto-master', sub: '這七天的偏財', verdict: m.verdict, points: m.points, closing: m.closing, basis: basisText(m.basis, ctx.getSettings()), span: false });
    // 長輩的建議不講「副業、投資機會」「本業與正財」（和今日頁同一份 WINDFALL_OLD）；等級、分數不變
    const best = TL.windfallFor(outlook.best, life);
    fill(root, ...reveal([pick.card, teacher, folded([pick.how, outlookCard({ list: outlook.list, best }, signIndex !== null ? SIGNS[signIndex].name : null), oddsCard(W)])]));
  }

  const folded = (cards) => processFold(cards, { key: 'lotto' });

  function birthCard() {
    return h('section', { class: 'card', id: 'lotto-birth' },
      cardHead(h, 'coin', '這七天的偏財', '要有生日才看得出來'),
      h('p', { text: '填上生日，老師會講這七天哪一天偏財最旺、哪一天要把錢看緊，號碼也會照你的五行加重。' }),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '去填生日', onclick: () => ctx.go('me') })));
  }

  // 為什麼孩子不給號碼（第十三輪）：以前選到 6 歲的小寶（虛構），這裡照大人的講法寫「可以留意獎金、副業、投資機會」，
  // 還給一組「小寶的今日號碼」。零用錢不是偏財，彩券未滿 18 歲不能買；財運專題看孩子時也不列彩券。
  // 頁首選著孩子來這裡，多半是剛看完孩子的今日、想看自己的號碼：自己滿 18 歲就給一顆按鈕換回自己（和頁首選單一樣，全 App 一起換）
  function youngCard(person, today) {
    const me = ctx.getPeople().find((p) => p.self && p !== person);
    const meInput = me ? ctx.inputOf(me) : null;
    const canSwitch = meInput && lifeAt(meInput.date.y, today.y) !== 'young';
    return h(
      'section',
      { class: 'card', id: 'lotto-young' },
      cardHead(h, 'balls', '幸運號碼', '滿 18 歲才看'),
      h('p', { class: 'summary', text: `${person.self ? '' : person.name}未滿 18 歲，不看偏財走勢、不選幸運號碼：零用錢不是偏財，彩券也要滿 18 歲才能買。` }),
      canSwitch ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', text: '看我的號碼', onclick: () => ctx.setActive(me.id) })) : null,
    );
  }

  /** sign：太陽星座名。每一天底下列各系統自己的方向：指數是加總，八字看順、星座看要守會抵成「平穩」（V2 X4） */
  function outlookCard({ list, best }, sign) {
    const rows = list.map((d) => {
      const wd = WEEKDAYS[new Date(Date.UTC(d.date.y, d.date.m - 1, d.date.d)).getUTCDay()];
      return h(
        'li',
        { class: scoreClass(d.score) },
        h('span', { class: 'day-label', text: `${d.date.m}/${d.date.d}（${wd}）` }),
        h('span', { class: 'day-track' }, h('span', { class: 'day-fill', style: { width: `${d.score}%` } })),
        h('b', { text: String(d.score) }),
        sidesRow(sidesOf(d, sign)),
      );
    });
    order(rows);
    return h(
      'section',
      { class: 'card', id: 'lotto-days' },
      cardHead(h, 'coin', '偏財走勢・未來 7 天', `偏財指數最高：${best.date.m}/${best.date.d}（${best.level}）`),
      h('ol', { class: 'days' }, rows),
      h('p', { class: 'summary', text: best.advice }),
      h('details', { class: 'more' }, h('summary', { text: `${best.date.m}/${best.date.d} 的依據` }), partsList(best.parts)),
      h('p', { class: 'hint', text: '偏財＝薪水以外的錢（獎金、中獎、投資、副業）。指數是命理推算，不是投資建議；哪一天買彩券，中獎機率都一樣。' }),
    );
  }

  function pickCard(W, person, today, profile) {
    let game = load('lottoGame', 'lotto649');
    if (!W.GAMES[game]) game = 'lotto649';
    const ballsBox = h('div', { 'aria-live': 'polite' });
    const reasons = h('ul', { class: 'reasons' });
    const meta = h('p', { class: 'muted small' });
    const odds = h('p', { class: 'hint' });
    const todaySub = person ? `${person.name}的今日號碼` : '填生日後會依你的命盤加權';
    const head = cardHead(h, 'balls', '幸運號碼', todaySub);
    let last = null;
    const numbers = (random) => W.luckyNumbers(game, { seedKey: person ? person.id : 'guest', date: today, profile, random });
    // still：星落畫面裡已經看過星落進托盤，回到頁面時不再播一次彩球掉下來
    const show = (r, random, { still = false } = {}) => {
      last = r;
      fill(ballsBox, ballsRow(r, { still }));
      // 這組是今天固定的還是另外抽的，副標講一次就好；怎麼抽出來的寫在「號碼怎麼選的」（收著）。
      // 整句放在號碼下面會多一行，名單有兩個人以上時（頁首多了換人選單）老師的話就掉出第一屏
      head.querySelector('.sub').textContent = random ? `${person ? `${person.name}的` : ''}隨機號碼` : todaySub;
      // 隨機一組也照命盤加權（luckyNumbers 的權重不分今日號碼或隨機），以前只寫加密亂數，看起來像完全隨機
      meta.textContent = random ? `這組是用手機加密亂數另外抽的${r.reasons.length ? '，一樣照你的命盤加重' : ''}。` : '這是你今天固定的幸運號碼，重新整理也不會變。';
      odds.textContent = `${r.odds}：哪一組、哪一天買都一樣。未滿 18 歲不得購買彩券。`;
      fill(reasons, ...(r.reasons.length ? r.reasons : ['目前沒有生日資料，號碼沒有加權。']).map((t) => h('li', { class: 'tone-info', text: t })));
    };
    const draw = (random) => show(numbers(random), random);
    // 動畫強度「完整」：打開星落（按住道符或搖手機，號碼星一顆顆被擊落）；輕量、關閉、系統要求減少動態：直接在這裡抽
    let ritualOpen = false;
    const randomBtn = h('button', {
      type: 'button',
      class: 'btn primary',
      text: '隨機抽一組',
      onclick: () => {
        if (motionPolicy() !== 'full') {
          draw(true);
          return;
        }
        // iPhone 要在點下去的當下（還沒 await 之前）問搖動權限，晚一步就不會跳出詢問
        openStarFall(askMotion());
      },
    });
    async function openStarFall(motion) {
      if (ritualOpen) return;
      ritualOpen = true;
      try {
        // 樣式表（css/lotto-ritual.css）也是用到才載入：載好才打開，載不到就直接在頁面上抽
        const R = await import('../ui/lotto-ritual.js').then((m) => m.lottoRitualReady().then(() => m));
        let drew = false;
        R.openLottoRitual({
          game: W.GAMES[game],
          motion,
          pick: () => numbers(true),
          onResult: (r) => {
            drew = true;
            show(r, true, { still: true });
          },
          opener: randomBtn,
          onClose: () => {
            ritualOpen = false;
            // 有開出號碼才亮：星落畫面淡出（0.22 秒）的同時，頁面上那排號碼描一圈金邊，告訴人號碼已經換成這組
            if (drew) revealResult(ballsBox.firstElementChild, { delay: 200 });
          },
        });
      } catch (err) {
        ritualOpen = false;
        // 星落畫面載不到（換版到一半會先自動重新載入）：不卡住，直接在這裡抽
        const text = failureText(err, '星落畫面載入失敗，先直接幫你抽。', { net: '星落畫面需要網路下載一次，先直接幫你抽。' });
        if (text === null) return;
        ctx.toast(text);
        draw(true);
      }
    }
    const sel = h('select', { 'aria-label': '選擇彩券', onchange: (e) => { game = e.target.value; save('lottoGame', game); draw(false); } }, Object.values(W.GAMES).map((g) => h('option', { value: g.id, text: g.name })));
    sel.value = game;
    draw(false);
    // 選彩券放在標題右邊：多一列「彩券」，老師的話就掉出第一屏
    head.append(sel);
    const card = h(
      'section',
      { class: 'card feature', id: 'lotto-pick' },
      head,
      ballsBox,
      h('div', { class: 'actions fit' },
        randomBtn,
        h('button', { type: 'button', class: 'btn', text: '今日號碼', onclick: () => draw(false) }),
        h('button', {
          type: 'button',
          class: 'btn ghost',
          text: '存到紀錄',
          onclick: () => {
            ctx.addHistory({ type: 'lottery', title: `${last.game.name}幸運號碼`, summary: `${last.main.join(' ')}${last.second ? ` ＋ ${last.second}` : ''}` });
            ctx.toast('已存到「我的」的查詢紀錄（只在這支手機）');
          },
        })),
      odds,
    );
    const how = h('section', { class: 'card', id: 'lotto-how' },
      h('h2', { text: '號碼怎麼選的' }),
      meta,
      reasons,
      h('p', { class: 'hint', text: '依你的幸運五行（河圖數：水 1、6，火 2、7，木 3、8，金 4、9，土 5、0）、生日與生命靈數，提高那些號碼被抽到的權重，再隨機抽出。' }));
    return { card, how };
  }

  function oddsCard(W) {
    return h(
      'section',
      { class: 'card', id: 'lotto-odds' },
      cardHead(h, 'shield', '真實中獎機率', '先知道機率，再決定要不要買'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'compare' },
        h('thead', {}, h('tr', {}, h('th', { text: '彩券' }), h('th', { text: '玩法' }), h('th', { text: '頭獎機率' }))),
        h('tbody', {}, Object.values(W.GAMES).map((g) => h('tr', {}, h('th', { scope: 'row', text: g.name }), h('td', { style: { whiteSpace: 'normal' }, text: g.rule }), h('td', { text: `1/${g.odds.toLocaleString('en-US')}` })))))),
      h('p', { class: 'warn', text: '任何一組號碼、哪一天買，中獎的機率都一樣；幸運號碼只是好玩，不會提高中獎機率。' }),
      h('p', { class: 'hint', text: '未滿 18 歲不得購買彩券。請量力而為，把買彩券當娛樂，不要當投資。' }),
    );
  }

  ctx.onProfile(render);
  return { refresh: render };
}
