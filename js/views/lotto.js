// 樂透選號（在「占卜」分頁裡）：未來 7 天偏財走勢、三種彩券的今日幸運號碼與隨機一組、選號依據、真實中獎機率。
// 號碼只在手機上產生，不會送出；中獎機率不會因為「幸運號碼」改變，畫面上一定要講清楚。

import { h, clear, scoreClass, fill } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { order, reveal, motionPolicy } from '../ui/motion.js';
import { askMotion } from '../ui/orientation.js';
import { failureText } from '../ui/stale-module.js';
import { revealResult } from '../ui/reveal.js';
import { ballsRow } from '../ui/widgets.js';
import { partsList } from '../ui/parts.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { mainSunSign } from '../core/zodiac.js';
import { lifeAt } from '../core/age.js';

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
      mods = await Promise.all([import('../core/bazi.js'), import('../core/windfall.js'), import('../core/numerology.js'), import('../core/timing-life.js')]);
    } catch {
      if (my === token) fill(root, h('section', { class: 'card' }, h('p', { class: 'warn', text: '選號元件載入失敗，請確認網路後重新開啟 App。' })));
      return;
    }
    if (my !== token) return;
    const [{ buildBazi }, W, NUM, TL] = mods;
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
    const outlook = W.windfallOutlook(today, 7, { bazi, signIndex, birth });
    // 長輩的建議不講「副業、投資機會」「本業與正財」（和今日頁同一份 WINDFALL_OLD）；等級、分數不變
    const best = TL.windfallFor(outlook.best, life);
    fill(root, ...reveal([outlookCard({ list: outlook.list, best }), pickCard(W, person, today, profile), oddsCard(W)]));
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

  function outlookCard({ list, best }) {
    const rows = list.map((d) => {
      const wd = WEEKDAYS[new Date(Date.UTC(d.date.y, d.date.m - 1, d.date.d)).getUTCDay()];
      return h(
        'li',
        { class: scoreClass(d.score) },
        h('span', { class: 'day-label', text: `${d.date.m}/${d.date.d}（${wd}）` }),
        h('span', { class: 'day-track' }, h('span', { class: 'day-fill', style: { width: `${d.score}%` } })),
        h('b', { text: String(d.score) }),
      );
    });
    order(rows);
    return h(
      'section',
      { class: 'card' },
      cardHead(h, 'coin', '偏財走勢・未來 7 天', `偏財指數最高：${best.date.m}/${best.date.d}（${best.level}）`),
      h('ol', { class: 'days' }, rows),
      h('p', { class: 'summary', text: best.advice }),
      best.parts.length ? h('details', { class: 'more' }, h('summary', { text: `${best.date.m}/${best.date.d} 的依據` }), partsList(best.parts)) : h('p', { class: 'hint', text: '填上生日後會加入八字、星座與生命靈數的看法。' }),
      h('p', { class: 'hint', text: '偏財＝薪水以外的錢（獎金、中獎、投資、副業）。指數是命理推算，不是投資建議；哪一天買彩券，中獎機率都一樣。' }),
    );
  }

  function pickCard(W, person, today, profile) {
    let game = load('lottoGame', 'lotto649');
    if (!W.GAMES[game]) game = 'lotto649';
    const ballsBox = h('div', { 'aria-live': 'polite' });
    const reasons = h('ul', { class: 'reasons' });
    const meta = h('p', { class: 'muted small' });
    let last = null;
    const numbers = (random) => W.luckyNumbers(game, { seedKey: person ? person.id : 'guest', date: today, profile, random });
    // still：星落畫面裡已經看過星落進托盤，回到頁面時不再播一次彩球掉下來
    const show = (r, random, { still = false } = {}) => {
      last = r;
      fill(ballsBox, ballsRow(r, { still }));
      // 隨機一組也照命盤加權（luckyNumbers 的權重不分今日號碼或隨機），以前只寫加密亂數，看起來像完全隨機
      meta.textContent = `${r.game.rule}。${random ? `這組是用手機加密亂數另外抽的${r.reasons.length ? '，一樣照下面的依據加權' : ''}。` : '這是你今天固定的幸運號碼，重新整理也不會變。'}`;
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
    return h(
      'section',
      { class: 'card feature' },
      cardHead(h, 'balls', '幸運號碼', person ? `${person.name}的今日號碼` : '填生日後會依你的命盤加權'),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '彩券' }), sel),
      ballsBox,
      meta,
      h('div', { class: 'actions' },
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
      h('h3', { text: '號碼怎麼選的' }),
      reasons,
      h('p', { class: 'hint', text: '依你的幸運五行（河圖數：水 1、6，火 2、7，木 3、8，金 4、9，土 5、0）、生日與生命靈數，提高那些號碼被抽到的權重，再隨機抽出。' }),
    );
  }

  function oddsCard(W) {
    return h(
      'section',
      { class: 'card' },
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
