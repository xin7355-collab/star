// 「占卜 → 解惑」：選一個困擾、起一卦，梅花看大勢、六爻看事情本身和應期，再把命盤、時機和具體做法放在一起。
// 起卦有四種：現在時間、三個數字、看到聽到（外應；這三種是梅花，剛好一個動爻），
// 擲銅錢（金錢卦，零到六個動爻；梅花的體用用不上，吉凶看六爻）。
// 起卦紀錄只存參數（iching-log.js），重開時用現在的規則重算；24 小時內又問同一件事，先提醒並拿出第一次的結果。
// 結果頁最上面是「老師解卦」（core/jiehuo-story.js 合好的白話＋卦象＋先做這幾件事）；算式、體用、六爻排盤、命盤和時機的細節
// 收進「看起卦和排盤的過程」（2026-12-13 使用者：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看」）。
// 問題的文字只在這支手機上（按「存到紀錄」才存進本機紀錄；重複提醒只記問題的雜湊），任何計算都不送出資料；
// 手機代擲用本機的亂數。

import { h, fill, segmented } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { basisDetails } from '../ui/master.js';
import { reveal, order, motionPolicy, scrollToEl, playWhenVisible } from '../ui/motion.js';
import { loadStyle } from '../ui/lazy-style.js';
import { revealResult, remaining, announce } from '../ui/reveal.js';
import { askMotion } from '../ui/orientation.js';
import { partsList } from '../ui/parts.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { yearAge, lifeAt } from '../core/age.js';
import { youTo } from '../core/you-name.js';
import { TOPICS, WHOM, askerGender, overall, liuyaoVerdict } from '../core/jiehuo.js';
import { basisText } from '../core/sources.js';
import { divineBasis } from '../core/master-basis.js';
import { loadProfile } from './profile.js';
import { failureText, STALE_TEXT } from '../ui/stale-module.js';
import { jumpNav } from '../ui/jump-nav.js';
import { storyBody } from '../ui/story.js';
import { processFold } from '../ui/fold.js';

const LINE_NAME = ['初', '二', '三', '四', '五', '上'];
const CHANGE_TONE = { 回頭生: 'tone-good', 化進: 'tone-good', 回頭剋: 'tone-bad', 化退: 'tone-bad', 化墓: 'tone-bad', 化絕: 'tone-bad', 伏吟: 'tone-bad', 反吟: 'tone-bad' };
const TIMING = { key: { cls: 'tone-info', tag: '應期' }, good: { cls: 'tone-good', tag: '轉機' }, bad: { cls: 'tone-bad', tag: '小心' } };
const TONE_LI = { good: 'tone-good', mid: 'tone-info', care: 'tone-bad' };
// 最近起過的卦（24 小時內、只有參數和問題的雜湊）：重複起卦提醒用，不進備份
const RECENT = 'jiehuoRecent';
const pad = (n) => String(n).padStart(2, '0');

/** 卦名：金錢卦六爻沒動時沒有變卦，只寫本卦 */
const hexName = (cast) => (cast.method === 'coins' && !cast.movingLines.length ? cast.base.name : `${cast.base.name}→${cast.bian.name}`);

/**
 * 起卦和解讀要用到的模組。周易原文與白話約 30KB gzip，起卦時才載入，不算進首次開啟。
 * 卦象、六爻表的樣式（css/jiehuo.css）一起載：樣式還沒到就畫結果，爻會是看不見的空白條。
 */
const loadMods = () => Promise.all([import('../core/iching.js'), import('../core/liuyao.js'), import('../core/iching-texts.js'), import('../core/iching-interpret.js'), import('../core/iching-log.js'), import('../core/jiehuo-story.js'), loadStyle(new URL('../../css/jiehuo.css', import.meta.url))])
  .then(([I, L, T, Z, Log, S]) => ({ I, L, T, Z, Log, S }));

const bars = (yang) => (yang ? [h('i')] : [h('i'), h('i')]);

/**
 * 六爻圖：由上（上爻）畫到下（初爻），動爻標金色。
 * flip：變卦裡變過來的爻——先顯示本卦原本的樣子，再由下往上一條一條翻成新的爻（--m 是第幾個翻；減少動態效果時直接顯示新的）。
 * moving、flip 都是爻位的陣列：梅花只有一個動爻，擲銅錢可能有好幾個。有 flip 的是變卦（.bian）：等箭頭出來才畫（css/jiehuo.css）。
 */
function hexaEl(hx, moving = [], label = '', flip = []) {
  const lines = [...hx.lower.lines, ...hx.upper.lines];
  const flips = flip.slice().sort((a, b) => a - b);
  const rows = [];
  for (let i = 5; i >= 0; i -= 1) {
    if (flip.includes(i + 1)) {
      rows.push(h('span', { class: `yao flip ${lines[i] ? 'yang' : 'yin'}`, style: { '--m': flips.indexOf(i + 1) } }, h('span', { class: 'yao-from' }, bars(!lines[i])), h('span', { class: 'yao-to' }, bars(lines[i]))));
      continue;
    }
    rows.push(h('span', { class: `yao ${lines[i] ? 'yang' : 'yin'}${moving.includes(i + 1) ? ' moving' : ''}` }, bars(lines[i])));
  }
  order(rows.slice().reverse());
  return h('div', { class: flip.length ? 'hexa-box bian' : 'hexa-box' }, h('div', { class: 'hexa', role: 'img', 'aria-label': `${label}${hx.name}${moving.length ? `，第 ${moving.join('、')} 爻動` : ''}` }, rows), h('b', { text: hx.name }), label ? h('small', { class: 'muted', text: label }) : null);
}

/**
 * 梅花：怎麼算出這一卦。上卦、下卦除 8，動爻除 6，除得盡取 8、取 6（iching.js 的 calc，和排卦用的是同一組數）。
 * 每格的圓圈數字在完整動畫時會飛進本卦的位置（flyCalc）。
 */
function calcStrip(cast) {
  const c = cast.calc;
  const step = (label, sum, by, r, name) => h('li', {},
    h('span', { text: label }),
    h('span', { text: sum <= by ? `直接取 ${sum}` : `${sum} 除 ${by} ${sum % by ? `餘 ${r}` : `整除取 ${by}`}` }),
    h('span', { class: 'mh-r' }, h('b', { class: 'mh-n', text: String(r) }), name));
  const items = [
    step('上卦', c.upper, 8, cast.base.upper.num, cast.base.upper.name),
    step('下卦', c.lower, 8, cast.base.lower.num, cast.base.lower.name),
    step('動爻', c.moving, 6, cast.moving, `${LINE_NAME[cast.moving - 1]}爻`),
  ];
  order(items);
  return h('ol', { class: 'mh-calc', 'aria-label': '怎麼算出這一卦' }, items);
}

/**
 * 完整動畫：算式三格的數字一個個飛進本卦——下卦（初爻到三爻）、上卦（四爻到上爻）、動爻那一條，
 * 照畫卦由下往上的順序；本卦等數字飛到才開始畫（css/jiehuo.css 的 --h0）。
 * 數字是另外疊上去的複本，飛完就拿掉；輕量、關閉、減少動態效果時不飛（算式和卦都已經在畫面上）。
 * 兩頭都在同一張卡裡，頁面捲動、卡片浮上來都一起移動：量一次排版位置的差就夠。
 */
function flyCalc(root, cast) {
  if (motionPolicy() !== 'full' || !cast.calc) return;
  const chips = [...root.querySelectorAll('.mh-calc .mh-n')];
  const hexa = root.querySelector('.hexa-row.mh .hexa-box:not(.bian) .hexa');
  if (chips.length !== 3 || !hexa || typeof hexa.animate !== 'function') return;
  const rows = [...hexa.children]; // 上爻在最前面
  // 量排好版的位置（offsetLeft／offsetTop 不受 transform 影響）：這一刻卡片和算式格都還停在浮上來的第一格（往下 16px、縮一點），
  // 用 getBoundingClientRect 量會把這段位移算進去，數字落點整整高一爻，上爻那顆落到卦外面（2026-12-09 E2E 抓到）
  const at = (el) => {
    let x = 0;
    let y = 0;
    for (let n = el; n; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x, y };
  };
  const center = (els) => {
    const a = at(els[0]);
    const b = at(els[els.length - 1]);
    return { x: a.x + els[0].offsetWidth / 2, y: (a.y + b.y + els[els.length - 1].offsetHeight) / 2 };
  };
  // [從哪一格, 飛到哪幾爻]：先下卦、再上卦、最後動爻
  const plan = [[1, rows.slice(3)], [0, rows.slice(0, 3)], [2, [rows[6 - cast.moving]]]];
  plan.forEach(([k, target], n) => {
    const chip = chips[k];
    const from = center([chip]);
    const to = center(target);
    const token = h('span', { class: 'mh-token', 'aria-hidden': 'true', text: chip.textContent });
    chip.append(token);
    const move = `translate(${Math.round(to.x - from.x)}px, ${Math.round(to.y - from.y)}px)`;
    const a = token.animate([
      { transform: 'none', opacity: 0 },
      { transform: 'scale(1.2)', opacity: 1, offset: 0.12 },
      { transform: `${move} scale(0.8)`, opacity: 1, offset: 0.85 },
      { transform: `${move} scale(0.4)`, opacity: 0 },
    ], { duration: 650, delay: 450 + n * 150, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)', fill: 'backwards' });
    const done = () => token.remove();
    a.finished.then(done, done);
  });
}

/** 一爻的小圖（陽一條、陰兩段），動爻標金色並加 ○（陽變陰）或 ×（陰變陽） */
function lineGlyph(yang, moving, label) {
  return [
    h('span', { class: `ly-line ${yang ? 'yang' : 'yin'}${moving ? ' moving' : ''}`, role: 'img', 'aria-label': label }, h('i'), yang ? null : h('i')),
    moving ? h('b', { class: 'ly-mark', text: yang ? '○' : '×' }) : null,
  ];
}

/** 擲出的數是什麼爻：「7 少陽（陽爻，不變）」「6 老陰（陰爻，會變陽）」 */
function coinText(VALUES, v) {
  const x = VALUES[v];
  return `${v} ${x.name}（${x.yang ? '陽' : '陰'}爻，${x.moving ? `會變${x.yang ? '陰' : '陽'}` : '不變'}）`;
}

/** 起卦當下的台灣時間（農曆日期、時辰、月建日辰都以台灣為準） */
function taiwanNow() {
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const get = (k) => Number(t.find((x) => x.type === k).value);
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour'), mi: get('minute') };
}

/** 六爻排盤表：上爻在上；用神那一行加底色，動爻標 ○（陽變陰）或 ×（陰變陽） */
function liuyaoTable(ly) {
  const yongPos = ly.yong.source ? 0 : ly.yong.pos;
  const rows = [...ly.rows].reverse().map((r) => h(
    'tr',
    { class: r.pos === yongPos ? 'yong' : null },
    h('td', { text: r.shen }),
    h('td', { text: `${r.qin} ${r.zhi}${r.wx}` }),
    h('td', {}, lineGlyph(r.yang, r.moving, `${LINE_NAME[r.pos - 1]}爻${r.yang ? '陽' : '陰'}${r.moving ? '，動' : ''}`)),
    h('td', { class: 'ly-sy', text: r.shi ? '世' : r.ying ? '應' : '' }),
    h('td', { text: r.change ? `${r.change.qin} ${r.change.zhi}${r.change.wx}` : '' }),
  ));
  // 由初爻往上一行行亮起來（css/jiehuo.css），捲到表格才開始
  order(rows.slice().reverse());
  return playWhenVisible(h('div', { class: 'table-wrap' }, h('table', { class: 'liuyao' },
    h('thead', {}, h('tr', {}, ['六神', '六親', '爻', '世應', '變出'].map((t) => h('th', { scope: 'col', text: t })))),
    h('tbody', {}, rows))));
}

/** 原神、忌神、仇神現在的狀態：在動的才會起作用（含成了局的），動了但被剋住的另外講 */
function godsBlock(ly) {
  const status = (g) => {
    const parts = [`${g.qin}${g.wx}，${g.why}`];
    if (g.acting.length) parts.push(`在動：${g.acting.join('、')}`);
    if (g.down.length) parts.push(`動了但被剋住：${g.down.join('、')}`);
    if (!g.acting.length && !g.down.length) parts.push('沒有在動，暫時不起作用');
    return parts.join('；');
  };
  return [
    h('p', { class: 'hint', text: '用神代表你問的事；原神生用神（幫手），忌神剋用神（阻力），仇神生忌神又剋原神（幫倒忙）。只有在動的爻（卦裡會變的動爻，或被當天日子沖起來的暗動）才會去生剋別人。' }),
    h('ul', { class: 'reasons' },
      h('li', { class: 'tone-info' }, h('b', { text: '用神　' }), h('span', { text: `${ly.yong.qin}${ly.yong.wx}` })),
      ly.gods.map((g) => h('li', { class: 'tone-info' }, h('b', { text: `${g.role}　` }), h('span', { text: status(g) })))),
  ];
}

/** 八宮資訊（京房）：這一卦在宮裡排第幾、怎麼變出來、六親怎麼配、遊魂歸魂 */
function palaceBlock(p) {
  return [
    h('p', { text: `這一卦屬${p.name}宮（五行${p.wx}），是${p.name}宮八個卦裡的第 ${p.order + 1} 個：${p.orderName}。${p.how}` }),
    h('ol', { class: 'small palace-seq' }, p.seq.map((s) => h('li', { class: s.current ? 'gold' : null, text: `${s.name}（${s.orderName}）${s.current ? '　← 這一卦' : ''}` }))),
    h('p', { class: 'hint', text: `世爻在${LINE_NAME[p.shi - 1]}爻（代表你），應爻在${LINE_NAME[p.ying - 1]}爻（代表對方或環境）。六親都拿宮的五行「${p.wx}」當作「我」來配：${p.qinWx.map((x) => `${x.qin}屬${x.wx}`).join('、')}。` }),
    p.soul ? h('p', { class: 'hint', text: p.soul }) : null,
  ];
}

export function mountJiehuo(root, ctx) {
  let topicId = load('jiehuoTopic', 'work');
  if (!TOPICS.some((t) => t.id === topicId)) topicId = 'work';
  let method = 'time';
  const out = h('div', { class: 'jiehuo-out' });
  const topicSel = h('select', { 'aria-label': '困擾的類型', onchange: (e) => { topicId = e.target.value; save('jiehuoTopic', topicId); fillWhom(); } }, TOPICS.map((t) => h('option', { value: t.id, text: t.label })));
  topicSel.value = topicId;
  // 問的是誰、問事的人（V2 第 1 輪 C1）：六爻照這兩個取用神。以前問家人一律看父母爻（問子女也一樣），
  // 性別用頁首選的人（選著媽媽時，男生問自己的感情也照女生取）。問事的人預設是拿手機的本人：占卜的「你」是拿手機的人。
  // 問的是誰每一類記上次選的（和困擾類型一樣只是畫面偏好）；問事的人沒動過就跟著「我的」裡本人的性別
  const whomPick = load('jiehuoWhom', {});
  const whomSel = h('select', { 'aria-label': '問的是誰', onchange: (e) => { whomPick[topicId] = e.target.value; save('jiehuoWhom', whomPick); paintGender(); } });
  const whomField = h('div', { class: 'field', hidden: true }, h('span', { class: 'field-label', text: '問的是誰' }), whomSel);
  let genderTouched = false;
  const genderSel = h('select', { 'aria-label': '問事的人', onchange: () => { genderTouched = true; } }, [['男', '男生'], ['女', '女生'], ['', '不填（對方看應爻）']].map(([value, text]) => h('option', { value, text })));
  const genderField = h('div', { class: 'field', hidden: true }, h('span', { class: 'field-label', text: '問事的人' }), genderSel);
  function paintGender() {
    // 「我」是小小孩時（第一位填的是寶寶）問事的是爸媽：不拿孩子的性別當預設
    if (!genderTouched) genderSel.value = askerGender(ctx.getPeople().filter((p) => ctx.callOf(p) === '你')) || '';
    genderField.hidden = !(topicId === 'love' || (topicId === 'family' && whomSel.value === 'spouse'));
  }
  function fillWhom() {
    const list = WHOM[topicId];
    whomField.hidden = !list;
    if (list) {
      fill(whomSel, list.map((x) => h('option', { value: x.id, text: x.label })));
      whomSel.value = list.some((x) => x.id === whomPick[topicId]) ? whomPick[topicId] : list[0].id;
    }
    paintGender();
  }
  fillWhom();
  const question = h('textarea', { rows: 2, maxlength: 200, 'aria-label': '想問的事（可不填）', placeholder: '例如：要不要接下新的主管職？（可不填，只存在這支手機）' });
  const nums = [1, 2, 3].map((i) => h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 9999, 'aria-label': `第 ${i} 個數字`, placeholder: String([3, 8, 5][i - 1]) }));
  const numBox = h('div', { class: 'num-row', hidden: true }, nums);

  // 擲銅錢：六次的結果（第一次是初爻）。每一次可以自己選「幾個背面」，或按「手機幫我擲」。
  // 金錢卦的程式切到這個方式才載入，「占卜」分頁第一次打開不多下載。
  const throws = Array(6).fill(null);
  let coinsMod = null;
  // 下載失敗不記住：以前失敗一次，之後「手機幫我擲」、改背面、重擲按了都沒反應
  const coinsModule = () => {
    if (!coinsMod) coinsMod = import('../core/iching-coins.js').catch((err) => { coinsMod = null; throw err; });
    return coinsMod;
  };
  /** 做不到時把原因寫在 box 裡（換版到一半會自己重新載入，不用寫）；下載不到就請人確認網路，不印瀏覽器的英文錯誤 */
  const say = (box, what) => (err) => {
    const text = failureText(err, `${what}（${err && err.message ? err.message : '原因不明'}）。再試一次；還是不行請截圖回報。`, { net: STALE_TEXT.fetch });
    if (text) fill(box, h('p', { class: 'warn', text }));
  };
  const withCoins = (fn) => coinsModule().then((M) => {
    if (coinStage.querySelector('.warn')) fill(coinStage, stageHint()); // 這次載到了：剛才的說明拿掉
    return fn(M);
  }).catch(say(coinStage, '擲銅錢這次沒有成功'));
  const stageHint = () => h('p', { class: 'muted small', text: '還沒擲。可以自己擲三枚硬幣，或按「手機幫我擲」。' });
  const coinStage = h('div', { class: 'coin-stage', 'aria-live': 'polite' }, stageHint());
  // 硬幣區正在顯示第幾次（-1＝沒有）：使用者手動改掉那一次時要跟著改，不然同一次會在畫面上出現兩個結果
  let stageAt = -1;
  // 動畫強度「完整」：打開全畫面龜殼，搖手機（或點龜殼）灑出來；輕量、關閉、系統要求減少動態：直接在這裡擲
  const tossBtn = h('button', {
    type: 'button',
    class: 'btn',
    text: '手機幫我擲（第 1 次）',
    onclick: () => {
      if (motionPolicy() !== 'full') {
        toss();
        return;
      }
      // iPhone 要在點下去的當下（還沒 await 之前）問搖動權限，晚一步就不會跳出詢問
      openShell(askMotion());
    },
  });
  let shellOpen = false;
  const coinSelects = LINE_NAME.map((n, i) => h(
    'select',
    { 'aria-label': `第 ${i + 1} 次（${n}爻）有幾個背面`, onchange: (e) => pick(i, e.target.value) },
    h('option', { value: '', text: '還沒擲' }),
    [0, 1, 2, 3].map((k) => h('option', { value: String(k), text: `${k} 個背面${k === 0 ? '（三個字）' : ''}` })),
  ));
  const coinNames = LINE_NAME.map((n) => h('small', { text: `${n}爻` }));
  const coinGlyphs = LINE_NAME.map(() => h('span', { class: 'coin-glyph' }));
  const coinBox = h(
    'div',
    { class: 'coin-box', hidden: true },
    h('p', { class: 'hint', text: '心裡想著問題，三枚硬幣一起擲，共擲六次，第一次是最下面的初爻。每次數一數有幾個「背面」選進去；用一般硬幣就先約定哪一面算背面，六次都照同一個約定。' }),
    h('p', { class: 'muted small', text: '已經用別的方式起好卦（例如在廟裡、用紙筆），也可以照每一爻選進來：老陰選 0 個背面、少陽 1 個、少陰 2 個、老陽 3 個。' }),
    coinStage,
    h('div', { class: 'actions' }, tossBtn, h('button', { type: 'button', class: 'btn ghost', text: '清除重擲', onclick: () => resetThrows() })),
    h('ol', { class: 'coin-list' }, LINE_NAME.map((n, i) => h('li', { class: 'coin-row' }, h('span', { class: 'coin-no' }, h('b', { text: `第 ${i + 1} 次` }), coinNames[i]), coinSelects[i], coinGlyphs[i]))),
  );

  // 看到聽到（外應）：起卦當下剛好看到、聽到的事換成數或卦（《梅花易數》物數、聲音、後天端法）。
  // 只用下拉和數字，不收文字；人、動物、方位的對照表在 iching.js，切到這個方式才載入。
  let OM = null;
  let omenSetup = null;
  // 選項字數壓在 12 字內：320 寬的下拉選單約放得下 13 個字，再長會被刪節號截掉
  const OMEN_KINDS = [['count', '看到可以數的東西（幾個）'], ['sound', '聽到聲音（幾聲）'], ['person', '看到一個人（哪個方向）'], ['animal', '看到聽到動物（哪個方向）']];
  const omenKind = h('select', { 'aria-label': '你注意到的是', onchange: () => paintOmen() }, OMEN_KINDS.map(([value, text]) => h('option', { value, text })));
  const omenN = h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 9999, 'aria-label': '看到幾個', placeholder: '例如 3' });
  const omenN2 = h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 9999, 'aria-label': '停一下又響了幾聲（沒有就留空）', placeholder: '沒有就留空' });
  const omenWho = h('select', { 'aria-label': '看到的人' });
  const omenDir = h('select', { 'aria-label': '在你的哪個方向' });
  const omenPosture = h('select', { 'aria-label': '起卦時你在做什麼' });
  const nLabel = h('span', { class: 'field-label', text: '看到幾個' });
  const whoLabel = h('span', { class: 'field-label', text: '看到的人' });
  const fieldN = h('div', { class: 'field' }, nLabel, omenN);
  const fieldN2 = h('div', { class: 'field', hidden: true }, h('span', { class: 'field-label', text: '停一下又響了幾聲（沒有就留空）' }), omenN2);
  const fieldWho = h('div', { class: 'field', hidden: true }, whoLabel, omenWho);
  const fieldDir = h('div', { class: 'field', hidden: true }, h('span', { class: 'field-label', text: '在你的哪個方向（從那邊來、往那邊去、聲音從那邊傳來都算）' }), omenDir);
  const fieldPosture = h('div', { class: 'field', hidden: true }, h('span', { class: 'field-label', text: '起卦時你在（會影響應期天數）' }), omenPosture);
  const omenNote = h('div', { 'aria-live': 'polite' }); // 選單載不到時的說明
  const omenBox = h(
    'div',
    { class: 'omen-box', hidden: true },
    h('p', { class: 'hint', text: '剛好有感覺的那一刻起卦：數一數看到幾個、聽到幾聲，或注意是什麼人、什麼動物、在你的哪個方向（用手機的指南針看）。時辰用現在的。古書說「不動不占，不因事不占」，別為了起卦特地去找東西數。' }),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '你注意到的是' }), omenKind),
    omenNote,
    fieldN,
    fieldN2,
    fieldWho,
    fieldDir,
    fieldPosture,
  );
  // 只填一次選單：切過來馬上按起卦時，兩邊都會等同一個載入，不會重填一次把剛選的方位、動靜洗回預設
  function setupOmen() {
    if (!omenSetup) {
      omenSetup = import('../core/iching.js').then((I) => {
        OM = I;
        fill(omenDir, OM.OMEN_DIRECTIONS.map((x) => h('option', { value: x.id, text: `${x.label}（${x.gua}）` })));
        fill(omenPosture, OM.OMEN_POSTURES.map((x) => h('option', { value: x.id, text: x.label })));
        omenPosture.value = 'stand';
        paintOmen();
        fill(omenNote);
      }).catch((err) => { omenSetup = null; throw err; }); // 失敗不記住：再選一次、按起卦時重試
    }
    return omenSetup;
  }
  function paintOmen() {
    const k = omenKind.value;
    const thing = k === 'person' || k === 'animal';
    fieldN.hidden = thing;
    fieldN2.hidden = k !== 'sound';
    nLabel.textContent = k === 'sound' ? '聽到幾聲（停一下又響的話，這裡填第一段）' : '看到幾個';
    omenN.setAttribute('aria-label', k === 'sound' ? '聽到幾聲' : '看到幾個');
    fieldWho.hidden = !thing;
    fieldDir.hidden = !thing;
    fieldPosture.hidden = !thing;
    if (!thing || !OM) return;
    const list = k === 'person' ? OM.OMEN_PEOPLE : OM.OMEN_ANIMALS;
    whoLabel.textContent = k === 'person' ? '看到的人' : '看到或聽到的動物（清單沒有的，改選「看到可以數的東西」或「聽到聲音」）';
    omenWho.setAttribute('aria-label', k === 'person' ? '看到的人' : '看到或聽到的動物');
    fill(omenWho, list.map((x) => h('option', { value: x.id, text: k === 'person' ? `${x.label}（${x.term}・${x.gua}）` : `${x.label}（${x.gua}）` })));
  }

  function paintRow(M, i) {
    const t = throws[i];
    const x = t ? M.VALUES[t.value] : null;
    coinSelects[i].value = t ? String(t.value - 6) : '';
    coinNames[i].textContent = x ? `${LINE_NAME[i]}爻・${x.name}` : `${LINE_NAME[i]}爻`;
    fill(coinGlyphs[i], x ? lineGlyph(x.yang, x.moving, `${LINE_NAME[i]}爻${x.name}${x.moving ? '，會變' : ''}`) : null);
  }
  function paintToss() {
    const next = throws.indexOf(null);
    tossBtn.disabled = next < 0;
    tossBtn.textContent = next < 0 ? '六次都擲好了' : `手機幫我擲（第 ${next + 1} 次）`;
  }
  const pick = (i, backs) => withCoins((M) => {
    const value = M.valueOfBacks(backs);
    throws[i] = value === null ? null : { value, coins: null };
    if (i === stageAt) {
      stageAt = -1;
      fill(coinStage, h('p', { class: 'small', text: value === null ? `第 ${i + 1} 次（${LINE_NAME[i]}爻）清掉了，可以再擲一次。` : `第 ${i + 1} 次（${LINE_NAME[i]}爻）改成自己選的：${value - 6} 個背面 → ${coinText(M.VALUES, value)}` }));
    }
    paintRow(M, i);
    paintToss();
  });
  /** 記下第 i 次擲出來的三枚硬幣，硬幣區和那一列跟著改。still：龜殼那邊演過了，這裡不再播擲出來的動畫 */
  function record(M, i, t, still = false) {
    throws[i] = { value: t.value, coins: t.coins };
    stageAt = i;
    const backs = t.coins.filter(Boolean).length;
    const text = `${backs} 個背面 → ${coinText(M.VALUES, t.value)}`;
    fill(
      coinStage,
      h('div', { class: 'coins', role: 'img', 'aria-label': `三枚硬幣：${t.coins.map((b) => (b ? '背' : '字')).join('、')}` }, order(t.coins.map((back) => h('span', { class: `coin${back ? ' back' : ''}${still ? ' still' : ''}`, text: back ? '背' : '字' })))),
      h('p', { class: 'small', text: `第 ${i + 1} 次（${LINE_NAME[i]}爻）：${text}` }),
    );
    paintRow(M, i);
    paintToss();
    return text;
  }
  function toss() {
    const i = throws.indexOf(null);
    if (i >= 0) withCoins((M) => record(M, i, M.tossCoins()));
  }
  /** 全畫面龜殼（coin-shell.js，用到才載入）：每灑一次就記一次，六次擲好可以直接看卦 */
  async function openShell(motion) {
    if (shellOpen) return;
    shellOpen = true;
    try {
      // 樣式表（css/coin-shell.css）也是用到才載入：載好才打開，載不到就照下面的方式直接擲
      const [S, M] = await Promise.all([import('../ui/coin-shell.js').then((m) => m.coinShellReady().then(() => m)), coinsModule()]);
      S.openCoinShell({
        motion,
        progress: () => ({ next: throws.indexOf(null), filled: throws.filter(Boolean).length }),
        label: (i) => `第 ${i + 1} 次（${LINE_NAME[i]}爻）`,
        toss: () => {
          const i = throws.indexOf(null);
          const t = M.tossCoins();
          return { i, coins: t.coins, text: record(M, i, t, true) };
        },
        onCast: () => run(),
        opener: tossBtn,
        castTarget: castBtn,
        onClose: () => { shellOpen = false; },
      });
    } catch (err) {
      shellOpen = false;
      // 龜殼畫面載不到（換版到一半會先自動重新載入）：不卡住，直接在這裡擲
      const text = failureText(err, '龜殼畫面載入失敗，先直接幫你擲。', { net: '龜殼畫面需要網路下載一次，先直接幫你擲。' });
      if (text === null) return;
      ctx.toast(text);
      toss();
    }
  }
  const resetThrows = () => withCoins((M) => {
    throws.fill(null);
    stageAt = -1;
    LINE_NAME.forEach((_, i) => paintRow(M, i));
    fill(coinStage, stageHint());
    paintToss();
  });

  const methodSeg = segmented({
    name: 'jiehuo-method',
    label: '起卦方式',
    value: method,
    options: [{ value: 'time', label: '現在時間' }, { value: 'numbers', label: '三個數字' }, { value: 'coins', label: '擲銅錢' }, { value: 'omen', label: '看到聽到' }],
    onChange: (v) => {
      method = v;
      numBox.hidden = v !== 'numbers';
      coinBox.hidden = v !== 'coins';
      omenBox.hidden = v !== 'omen';
      if (v === 'coins') withCoins(() => {});
      if (v === 'omen') setupOmen().catch(say(omenNote, '選單這次沒有載入成功'));
    },
  });
  // 四個選項排一排在 320 寬時每格只剩約 60px，字會擠成兩行，改成兩排兩個
  methodSeg.classList.add('seg-2x2');
  const castBtn = h('button', { type: 'button', class: 'btn primary', text: '起卦', onclick: () => run() });

  // 起卦紀錄：打開時才載入篩選清單（jiehuo-log.js），沒打開就只算筆數
  const logBox = h('div', {});
  const logSummary = h('summary', {});
  let logOpen = false;
  const paintLogSummary = () => {
    logSummary.textContent = `起卦紀錄（${ctx.getHistory().filter((e) => e.type === 'jiehuo').length} 筆）`;
  };
  const paintLog = () => import('./jiehuo-log.js').then((m) => m.paintLog(logBox, { history: ctx.getHistory(), open: openRecord })).catch(say(logBox, '起卦紀錄這次打不開'));
  const logDetails = h('details', { class: 'more first', ontoggle: (e) => { logOpen = e.target.open; if (logOpen) paintLog(); } }, logSummary, logBox);
  paintLogSummary();
  ctx.onHistory(() => {
    paintLogSummary();
    if (logOpen) paintLog();
  });

  root.append(
    h(
      'section',
      { class: 'card feature' },
      // 對照的是頁首選的人的命盤（不一定是拿手機的人），這裡不寫「你的」
      cardHead(h, 'sparkle', '遇到困難？問一卦', '梅花看大勢、六爻看細節，再對照命盤與時機'),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '困擾的類型' }), topicSel),
      whomField,
      genderField,
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '想問的事（可不填）' }), question),
      h('p', { class: 'field-label', text: '易經占卜：選一種起卦方式' }),
      methodSeg,
      numBox,
      coinBox,
      omenBox,
      h('div', { class: 'actions' }, castBtn),
      h('details', { class: 'more' }, h('summary', { text: '怎麼問比較準' }),
        h('p', { class: 'hint', text: '一次只問一件事，心裡想清楚再按。同一件事不要一直重抽，第一次的結果最有參考價值：24 小時內再問同一件事（同一個困擾類型、同一句問題），會先提醒你並拿出第一次的結果。「現在時間」依農曆年、月、日、時起卦；「三個數字」是第一個取上卦、第二個取下卦、第三個取動爻；「擲銅錢」是三枚硬幣擲六次，常有好幾個動爻，吉凶改看六爻；「看到聽到」是《梅花易數》的外應起卦：看到幾個、聽到幾聲，或什麼人、什麼動物在哪個方向，換成卦再加上現在的時辰。問感情、問另一半時，六爻照「問事的人」是男生或女生決定對方看哪一爻（預設是「我的」裡本人的性別，不是頁首選的人）；問家人、人際時選「問的是誰」，六爻照那個人取爻，問子女和問長輩看的爻不同。' })),
    ),
    out,
    // 紀錄放在結果下面：起卦後結果緊接在輸入卡之後；紀錄重開時結果出現在上面，畫面會捲上去
    h('section', { class: 'card' }, logDetails),
  );

  /**
   * 把結果卡換上去並捲到結果：最上面是老師解卦，推算過程收在最後（ui/fold.js）。
   * 「跳到」照舊放最上面：看得到的卡 3 張以上才出現（紀錄重開又帶著重複提醒時），推算過程裡另有自己的「跳到」。
   */
  function show(cards, fold = null) {
    fill(out, ...reveal([jumpNav(cards), ...cards, fold].filter(Boolean)));
    scrollToEl(out);
  }

  /**
   * 起好的卦（新起的、紀錄重開、第一次的結果）：換上結果卡，爻都畫完、翻完以後老師解卦那張卡亮一圈，讀螢幕軟體念一次結論。
   * 梅花的數字飛進卦裡是「這一卦怎麼算出來」的動畫：算式收在推算過程裡，第一次打開時才播
   * （收著時算式沒有排版位置，量不到要從哪裡飛到哪裡）。
   */
  function present(a, more) {
    const { cards, process } = render({ ...a, ...more });
    const fold = processFold(process, { key: 'jiehuo', label: '看起卦和排盤的過程' });
    show(cards, fold);
    if (fold && a.cast.calc) {
      let flown = false;
      fold.addEventListener('toggle', () => {
        if (!fold.open || flown) return;
        flown = true;
        flyCalc(fold, a.cast);
      });
    }
    const main = out.querySelector('.hexa-row');
    const story = main && main.closest('.card');
    // 只等看得到的老師解卦那張卡畫完、翻完：收起來的推算過程裡也有卦（梅花卡）。Safari（WebKit）連收著的摺疊裡的動畫也照跑，
    // 以前從整個結果區（out）算，會把摺疊裡梅花卡的動畫算進去，iPhone 上晚 1 秒才亮（12/13 WebKit E2E 量到 3550ms，應該 2550ms）
    revealResult(story, { delay: Math.max(remaining(story, 'yao-in-flip'), remaining(story, 'yao-in')) });
    announce(`${a.topic.label}：${hexName(a.cast)}，${a.v.level}。解讀在下面。`);
  }

  /**
   * 按「起卦」：先把畫面的輸入整理成參數再起卦（紀錄存的就是這組參數）。
   * force：24 小時內問過同一件事、使用者看過提醒還是要重新起卦
   */
  async function run(force = false) {
    castBtn.disabled = true;
    castBtn.textContent = '起卦中…';
    try {
      const mods = await loadMods();
      const raw = { method, when: taiwanNow(), topic: topicId, g: genderSel.value || null };
      if (WHOM[topicId]) raw.whom = whomSel.value;
      let focusEl = null;
      if (method === 'numbers') {
        raw.nums = nums.map((x) => x.value);
      } else if (method === 'coins') {
        const missing = throws.indexOf(null);
        if (missing >= 0) {
          ctx.toast(`還差 ${throws.filter((t) => !t).length} 次：第 ${missing + 1} 次（${LINE_NAME[missing]}爻）還沒有結果，選幾個背面或按「手機幫我擲」。`);
          coinSelects[missing].focus();
          return;
        }
        raw.coins = throws.map((t) => t.value);
      } else if (method === 'omen') {
        await setupOmen();
        const k = omenKind.value;
        const thing = k === 'person' || k === 'animal';
        raw.omen = thing ? { kind: k, who: omenWho.value, dir: omenDir.value, posture: omenPosture.value } : { kind: k, n: omenN.value, n2: omenN2.value };
        focusEl = thing ? omenWho : omenN;
      }
      const r = mods.Log.castFromInput(raw);
      if (!r.ok) {
        ctx.toast(r.error);
        if (focusEl) focusEl.focus();
        return;
      }
      const q = question.value.trim();
      const now = Date.now();
      const recent = load(RECENT, []);
      const rep = mods.Log.findRepeat(recent, { topic: r.params.topic, whom: r.params.whom, q }, now);
      // 古書「初筮告，再三瀆」：同一件事又問，先不給新結果，讓使用者先看第一次的
      if (rep && !force) {
        show([repeatCard(rep, now, mods, q)]);
        return;
      }
      save(RECENT, mods.Log.pushRecent(recent, { params: r.params, q }, now));
      const a = analyze(r.params, r.cast, mods);
      const extra = await personal(a.topic);
      present(a, { mods, q, extra, mode: 'new', rep: rep ? { ...rep, now } : null, M: await coinsOf(a.cast) });
    } catch (err) {
      // 新舊版檔案混在一起（換版到一半）：先自動重新載入一次
      const text = failureText(err, `起卦失敗：${err && err.message ? err.message : '請確認網路後重新開啟 App'}`, { net: STALE_TEXT.fetch });
      if (text) fill(out, h('section', { class: 'card' }, h('p', { class: 'warn', text })));
    } finally {
      castBtn.disabled = false;
      castBtn.textContent = '起卦';
    }
  }

  /** 擲銅錢的卡要用到「幾個背面是什麼爻」的對照（iching-coins.js） */
  const coinsOf = (cast) => (cast.method === 'coins' ? coinsModule() : null);

  /** 一卦的六爻、吉凶、應期：新起的卦、紀錄重開、看第一次的結果都走這裡 */
  function analyze(params, cast, { I, L }) {
    const topic = TOPICS.find((x) => x.id === params.topic);
    const ly = L.analyzeLiuyao(cast, { when: params.when, topic: topic.id, gender: params.g, whom: params.whom || null });
    const v = cast.method === 'coins' ? liuyaoVerdict(ly) : cast.verdict;
    // 梅花的應期看體用（生體、剋體的卦），金錢卦沒有體用，應期只看六爻
    const timing = cast.method === 'coins' ? null : I.timingOf(cast, params.when);
    return { params, topic, cast, v, verdict: overall(v), ly, timing };
  }

  /** 第一次的結果（重複起卦時）：用參數重算，卦本身照舊；命盤、今年運勢不放 */
  function firstOf(rep, mods) {
    return analyze(rep.first.params, mods.Log.castOf(rep.first.params), mods);
  }

  async function showFirst(rep, now, mods) {
    try {
      const a = firstOf(rep, mods);
      present(a, { mods, q: question.value.trim(), mode: 'first', ago: mods.Log.agoText(rep.first.at, now), M: await coinsOf(a.cast) });
    } catch (err) {
      cantOpen(err, '第一次的結果');
    }
  }

  /** 起卦模組或卦象樣式載不到（沒網路、換版到一半）、算到一半出錯：講清楚怎麼辦，不是點了沒反應 */
  function cantOpen(err, what) {
    const text = failureText(err, `${what}打不開：${err && err.message ? err.message : '請確認網路後重新開啟 App'}`, { net: STALE_TEXT.fetch });
    if (text) fill(out, h('section', { class: 'card' }, h('p', { class: 'warn', text })));
  }

  /** 從起卦紀錄打開：用現在的規則重算 */
  async function openRecord(item) {
    try {
      const mods = await loadMods();
      const a = analyze(item.params, mods.Log.castOf(item.params), mods);
      present(a, { mods, q: item.q, mode: 'record', item, M: await coinsOf(a.cast) });
    } catch (err) {
      cantOpen(err, '紀錄');
    }
  }

  /**
   * 24 小時內又問同一件事：引《蒙》卦辭，第一次的結果放旁邊，要看第一次還是重問由使用者選。
   * 兩次都沒寫問題時只能照類型認，可能其實是另一件事：講清楚怎麼認的，寫下問題就不會再被擋
   */
  function repeatCard(rep, now, mods, q) {
    const { Log } = mods;
    const f = firstOf(rep, mods);
    const how = Log.METHODS.find((m) => m.id === rep.first.params.method).label;
    return h(
      'section',
      { class: 'card feature' },
      cardHead(h, 'bell', '這件事 24 小時內問過了', `${Log.agoText(rep.first.at, now)}第一次問${rep.count > 1 ? `，之後又問了 ${rep.count - 1} 次` : ''}`),
      h('blockquote', { class: 'poem', text: Log.REPEAT.quote }),
      h('p', { class: 'muted fine', text: Log.REPEAT.source }),
      h('p', { text: Log.REPEAT.plain }),
      h('ul', { class: 'reasons' }, h('li', { class: TONE_LI[f.v.tone] }, h('b', { text: '第一次的結果　' }), h('span', { text: `${f.topic.label}・${hexName(f.cast)}，${f.v.level}（${how}）` }))),
      q ? null : h('p', { class: 'hint', text: `這次和第一次都沒寫要問什麼，所以照困擾類型（${f.topic.label}）當成同一件事。問的是另一件事的話，在上面「想問的事」寫下來再按起卦。` }),
      // 12/13 使用者截圖：這張卡寫「2 小時前第一次問」，下面卻是「起卦紀錄（0 筆）」。
      // 重複提醒看的是手機記得的最近 24 小時起過的卦（每次起卦都記、只記參數和問題的代碼），起卦紀錄只收按過「存到紀錄」的，兩邊本來就不同：
      // 第一次沒存時講清楚，並告訴他怎麼補存（第一次的完整結果那頁有「存到紀錄」）
      Log.isSaved(ctx.getHistory(), rep.first.params) ? null : h('p', { class: 'hint jh-unsaved', text: '第一次那一卦沒有按「存到紀錄」，所以下面的起卦紀錄沒有它。這個提醒是手機記得你最近 24 小時起過哪些卦（只記怎麼起的卦，問題只記一個辨認用的代碼、不記問題的字）。想留下第一次的結果，按「看第一次的完整結果」，再按「存到紀錄」。' }),
      // 兩個選擇上下排、整列寬：並排時 320 寬的主要按鈕只剩三個字寬，「看第一次的完整結果」會斷成三行
      h('div', { class: 'actions stack' },
        h('button', { type: 'button', class: 'btn primary', text: '看第一次的完整結果', onclick: () => showFirst(rep, now, mods) }),
        h('button', { type: 'button', class: 'btn ghost', text: '還是要重新起卦', onclick: () => run(true) })),
    );
  }

  /**
   * 有填生日才加上命盤、今年運勢與近期好日子：用頁首選的人的命盤。
   * who：看別人時命盤那幾段寫名字（占卜分頁不換「你」，見 .claude/rules/who-voice.md）；
   * byAge：「今年」照年紀講（64 歲的人以前拿到「跑業務、開發客戶、經營副業」）
   */
  async function personal(topic) {
    const p = ctx.getActive();
    const input = p ? ctx.inputOf(p) : null;
    if (!input) return null;
    const settings = ctx.getSettings();
    const today = zoneToday(DEFAULT_TZ);
    const opts = { gender: p.gender || null, sect: settings.sect, solarTime: settings.solarTime, today, mayaCount: settings.mayaCount, ziweiSchool: settings.ziweiSchool, ziweiYear: settings.ziweiYear };
    const [prof, { buildCareer }, T, { BLOOD }, F] = await Promise.all([
      loadProfile(ctx, p, input, opts, { withName: false }), import('../core/career.js'), import('../core/choose-days.js'), import('../core/blood.js'), import('../core/fengshui.js'),
    ]);
    const who = ctx.callOf(p);
    const career = buildCareer({ natal: prof.natal, bazi: prof.bazi, ziwei: prof.ziwei, birth: input.date, bloodType: p.bloodType || '', today, lifePathNumber: prof.lifePathNumber, who, byAge: true });
    const area = prof.reading.areas.find((a) => a.id === topic.area);
    const days = T.chooseDays(topic.activity, { from: today, days: 30, bazi: prof.bazi, natal: prof.natal, gender: p.gender || null }).best.slice(0, 3);
    const thisYear = career.future.years[0];
    const ys = prof.bazi ? (await import('../core/bazi.js')).yongShen(prof.bazi) : null;
    // walk：老師解卦「往哪個方位走走」避開這一年的煞位（和開運佈置同一張表，V2 第 1 輪 F2）
    return { p, who, area, days, thisYear, noHour: !input.time, birthYear: input.date.y, blood: BLOOD[p.bloodType] || null, ys, items: ys ? F.ELEMENT_ITEMS[ys.primary] : null, room: ys && lifeAt(input.date.y, today.y) === 'tot' ? F.totRoom(ys.primary) : '', walk: F.walkDirs(ys, today) };
  }

  /** 依據與限制：這個工具沒有老師卡，放在推算過程第一張的最後面（照哪一派起卦、斷吉凶，卦讀不到什麼） */
  const basisBox = (coins, extra) => basisDetails(basisText(divineBasis({ coins, chart: !!extra, noHour: !!extra && extra.noHour }), ctx.getSettings()));

  /** 換個角度看：互卦、錯卦、綜卦。梅花的互卦遇乾坤改取變卦的互卦，和上面體用四階段用的是同一個 */
  function anglesBlock(cast, T) {
    return h('details', { class: 'more' }, h('summary', { text: '換個角度看：互卦、錯卦、綜卦' }),
      h('ul', { class: 'reasons' },
        [['hu', cast.hu], ['cuo', cast.cuo], ['zong', cast.zong]].map(([k, hx]) => h('li', { class: 'tone-info' }, h('b', { text: `${hx.name}　` }), h('span', { text: `${T.ANGLE_NOTE[k]}${hx.now}` })))));
  }

  /**
   * 梅花怎麼看（推算過程）：怎麼算出這一卦、體用四階段、應期、原文。問題、卦象和結論在上面的老師解卦。
   * 梅花只有一個動爻：考變占「一爻變，則以本卦變爻辭占」，讀本卦這一爻（R 是 interpret 的結果）；吉凶仍看體用，原文當參考。
   * 有算式時卦圖留在這裡：打開推算過程時，算式的數字飛進這個卦（flyCalc）。
   */
  function meihuaCard({ cast, timing, extra, mods: { Z, T } }, R) {
    return h(
      'section',
      { class: 'card' },
      // 看到聽到的算式很長（320 寬會擠成五行），標題下只放看到什麼，算式放進下面第一條
      cardHead(h, 'sparkle', `梅花：${cast.base.name} → ${cast.bian.name}`, cast.omen ? `看到聽到・${cast.omen.label}` : cast.basis),
      cast.calc ? calcStrip(cast) : null,
      cast.calc ? h('div', { class: 'hexa-row mh' }, hexaEl(cast.base, [cast.moving], '本卦（現況）'), h('span', { class: 'hexa-arrow', 'aria-hidden': 'true', text: '→' }), hexaEl(cast.bian, [], '變卦（結果）', [cast.moving])) : null,
      h('ul', { class: 'reasons' },
        cast.omen ? h('li', { class: 'tone-info', text: `怎麼起的卦：${cast.basis}。` }) : null,
        h('li', { class: 'tone-info', text: `現況（${cast.base.name}）：${cast.base.now}${cast.base.advice}` }),
        h('li', { class: 'tone-info', text: cast.position }),
        h('li', { class: cast.stages[0].good ? 'tone-good' : 'tone-bad', text: `前段（用卦${cast.yong.name}）：${cast.start}` }),
        h('li', { class: 'tone-info', text: `中段（互卦${cast.hu.name}）：${cast.hu.now}` }),
        h('li', { class: cast.stages[3].good ? 'tone-good' : 'tone-bad', text: `後段（變卦${cast.bian.name}）：${cast.bian.now}${cast.outcome}` }),
        h('li', { class: cast.verdict.tone === 'care' ? 'tone-bad' : 'tone-good', text: `${cast.verdict.title}：${cast.verdict.text}` }),
        cast.toneConflict ? h('li', { class: 'tone-info', text: cast.toneConflict }) : null,
        cast.season ? h('li', { class: 'tone-info', text: cast.season.text }) : null,
        cast.party ? h('li', { class: 'tone-info', text: cast.party }) : null),
      h('details', { class: 'more' }, h('summary', { text: `梅花的應期（傳統推法參考）：${timing.headline}` }),
        h('ul', { class: 'reasons' }, timing.lines.map((l) => h('li', { class: `tone-${l.tone}`, text: l.text }))),
        h('p', { class: 'muted small', text: `${timing.note}六爻那張卡另有應期，兩邊推出的日子重疊的那幾天最值得留意。` })),
      h('details', { class: 'more' }, h('summary', { text: `《周易》原文：${R.main.title}` }),
        readList(R),
        h('p', { class: 'muted fine', text: `梅花只有一個動爻，照朱熹《易學啟蒙・考變占》「${R.plan.quote}」讀本卦這一爻的爻辭；吉凶仍以上面的體用生剋為準。${Z.SOURCE_NOTE}` })),
      h('details', { class: 'more' }, h('summary', { text: `體用四個階段（${cast.flow.replace('走勢：', '')}）` }),
        h('ul', { class: 'reasons' }, cast.stages.map((s) => h('li', { class: s.good ? 'tone-good' : 'tone-bad', text: `${s.phase}・${s.label}${s.trigram.name}（${s.trigram.wx}）：${s.relation}，${s.effect}` }))),
        h('p', { class: 'hint', text: `體卦${cast.ti.name}（${cast.ti.wx}）代表你，用卦${cast.yong.name}（${cast.yong.wx}）代表這件事。先看互卦、變卦是不是一起生你或剋你，再看剋你的有沒有兩個以上卻沒有幫你的，最後看開頭（用卦）和結尾（變卦）。卦象是幫你整理思緒的工具，不是命令。` })),
      anglesBlock(cast, T),
      basisBox(false, extra),
    );
  }

  /** 該讀的每一句：原文放引文框、下面是白話；彖傳、大象、小象收在「古人怎麼解釋」裡，不佔版面 */
  function readList(R) {
    const many = R.items.length > 1;
    return h('ul', { class: 'reasons' }, R.items.map((s) => h('li', { class: s.main ? 'tone-good' : 'tone-info' },
      h('b', { text: `${s.role}・${s.title}${s.main && many ? '（為主）' : ''}` }),
      h('blockquote', { class: 'poem', text: s.quote }),
      h('div', { text: s.plain }),
      h('details', { class: 'more' }, h('summary', { text: `古人怎麼解釋（${s.notes.map((n) => n.label).join('、')}）` }),
        s.notes.map((n) => h('p', { class: 'small' }, h('b', { text: `${n.label}（${n.why}）　` }), n.text))))));
  }

  /**
   * 金錢卦（推算過程）：照《易學啟蒙・考變占》該讀哪幾句、哪一句為主（R 是 interpret 的結果），六次擲出的結果；吉凶看六爻用神。
   * 卦圖、結論和問題在上面的老師解卦。
   */
  function coinCard({ cast, M, extra, mods: { T, Z } }, R) {
    const mv = cast.movingLines;
    return h(
      'section',
      { class: 'card' },
      cardHead(h, 'book', `《周易》原文：${cast.base.name}${mv.length ? ` → ${cast.bian.name}` : ''}`, mv.length ? `擲銅錢・${mv.map((p) => LINE_NAME[p - 1]).join('、')}爻動` : '擲銅錢・六爻都沒動'),
      h('h3', { text: '這一卦讀哪幾句' }),
      h('p', { class: 'gold', text: R.plan.text }),
      readList(R),
      h('p', { class: 'muted fine', text: `依據：朱熹《易學啟蒙・考變占》「${R.plan.quote}」${R.plan.note}${Z.SOURCE_NOTE}` }),
      anglesBlock(cast, T),
      h('details', { class: 'more' }, h('summary', { text: '六次擲出的結果、怎麼算' }),
        h('ol', { class: 'plain small' }, cast.values.map((x, i) => h('li', { text: `第 ${i + 1} 次・${LINE_NAME[i]}爻：${x - 6} 個背面 → ${coinText(M.VALUES, x)}` }))),
        h('p', { class: 'hint', text: '背面算 3、字面算 2，三枚加起來：6 老陰、9 老陽會變，7 少陽、8 少陰不變。每一爻會變的機率是四分之一，六爻都不動約 18%、剛好一個約 36%、兩個以上約 47%，所以擲銅錢常有好幾個動爻；這時用不上梅花「一個動爻分體用」的看法，改照《易學啟蒙》決定讀哪幾句，吉凶看下面的六爻。' })),
      basisBox(true, extra),
    );
  }

  function liuyaoCard(cast, ly) {
    const y = ly.yong;
    const where = y.source === 'fu' ? `伏在${LINE_NAME[y.pos - 1]}爻下面` : y.source === 'changed' ? `${LINE_NAME[y.pos - 1]}爻變出` : `${LINE_NAME[y.pos - 1]}爻`;
    // 梅花起卦時，梅花和六爻是同一卦的兩種看法，可以互相對照；金錢卦的吉凶本來就是看六爻，不用比
    let compare = null;
    if (cast.method !== 'coins') compare = ly.tone === cast.verdict.tone ? '梅花（大勢）和六爻（事情本身）的結論一致，參考價值比較高。' : '梅花（大勢）和六爻（事情本身）的結論不同：事情有變數，照下面的步驟穩著走，留意應期。';
    return h(
      'section',
      { class: 'card' },
      cardHead(h, 'clock', '六爻細看：事情本身和應期', `${ly.palace.name}宮${ly.palace.orderName}・${ly.monthZhi}月 ${ly.day}日・旬空${ly.kong}`),
      liuyaoTable(ly),
      h('p', { class: 'muted small', text: y.source ? `用神不在本卦上（${where}），表格沒有標底色。` : '左邊有金線、有底色的那一行是用神（代表你問的事）。' }),
      h('h3', { text: `用神：${y.qin} ${y.zhi}${y.wx}（${where}）・${y.level}` }),
      h('p', { class: 'muted', text: `${ly.target.why}。${ly.pickNote}` }),
      h('ul', { class: 'reasons' },
        h('li', { class: y.j.level === 2 ? 'tone-good' : y.j.level === 0 ? 'tone-bad' : 'tone-info', text: `旺衰：${y.j.notes.join('；')}` }),
        y.change ? h('li', { class: CHANGE_TONE[y.change.type] || 'tone-info', text: `動變：變出${y.change.qin}${y.change.zhi}${y.change.wx}，${y.change.text}` }) : null,
        ly.sanHe.map((L) => h('li', { class: `tone-${L.tone}`, text: L.text })),
        ly.godNotes.map((n) => h('li', { class: `tone-${n.tone}`, text: n.text })),
        h('li', { class: 'tone-info', text: ly.shiYing }),
        ly.shape ? h('li', { class: 'tone-info', text: ly.shape }) : null),
      h('p', { class: ly.tone === 'care' ? 'warn' : 'gold', text: ly.verdict }),
      compare ? h('p', { class: 'hint', text: compare }) : null,
      h('h3', { text: '應期：接下來 30 天比較可能有消息的日子' }),
      h('ul', { class: 'reasons' }, ly.timing.map((c) => h('li', { class: TIMING[c.kind].cls },
        h('b', { text: `${TIMING[c.kind].tag}　` }),
        h('span', { text: c.why }),
        h('div', { class: 'gold small', text: c.dates.length ? `→ ${c.dates.map((d) => d.label).join('、')}` : '→ 30 天內沒有，要看更長的時間' })))),
      h('details', { class: 'more' }, h('summary', { text: '原神、忌神、仇神' }), godsBlock(ly)),
      h('details', { class: 'more' }, h('summary', { text: '八宮資訊（京房）' }), palaceBlock(ly.palace)),
      h('details', { class: 'more' }, h('summary', { text: '六爻怎麼看' }),
        h('p', { class: 'hint', text: '六爻用的是同一卦，照京房八宮配上地支（納甲）和六親：父母是文書、房子、長輩；兄弟是同輩、競爭、花錢；子孫是福氣、醫藥、晚輩；妻財是錢和對象；官鬼是工作、壓力、病。依你選的困擾取「用神」，看它在起卦的月份、日子有沒有力，有沒有旬空、月破，動了之後變好還是變壞。應期是它比較可能有消息的日子：近的事看日，遠的事要看月或年。' })),
    );
  }

  /** 紀錄重開、看第一次的結果時放在最上面：什麼時候、怎麼起的，以及和當時不一樣的地方 */
  function headCard(r) {
    const { params: p, mods: { Log } } = r;
    const w = p.when;
    const how = Log.METHODS.find((m) => m.id === p.method).label;
    const notes = [];
    if (r.mode === 'record' && r.item.oldRules) notes.push(`這筆是用舊版規則起的卦，現在照新規則重算，結論可能和當時存的不一樣。當時存的是：${r.item.entry.summary}`);
    // 不寫「應期」：這張卡只是說明，一出現術語就會多一顆「名詞白話」把標題擠成兩行（術語在下面的卡有解釋）
    notes.push(`下面推算哪幾天比較可能有消息，都是從起卦那天（${w.m}/${w.d}）算起；卡片裡的「今天」指的是那一天。`);
    notes.push('這裡只重算卦本身；你的命盤和今年運勢會隨時間改變，沒有放進來。');
    return h(
      'section',
      { class: 'card' },
      cardHead(h, 'book', r.mode === 'record' ? '從起卦紀錄打開' : '第一次的結果', `${w.y}/${w.m}/${w.d} ${pad(w.h)}:${pad(w.mi)}・${how}${r.ago ? `（${r.ago}）` : ''}`),
      notes.map((t) => h('p', { class: 'hint', text: t })),
      r.mode === 'first' ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', text: '還是要重新起卦', onclick: () => run(true) })) : null,
    );
  }

  /**
   * 老師解卦：卦象（本卦 → 變卦）、白話解卦（core/jiehuo-story.js）、先做這幾件事、存到紀錄。
   * 一打開就看得到的只有這張（紀錄重開、重複起卦時上面多一張說明），算式、排盤、命盤細節在推算過程裡。
   * 紀錄打開的已經存過，不再放「存到紀錄」。
   */
  function storyCard(r, R) {
    const { topic, cast, v, verdict, extra, q, mode } = r;
    const coins = cast.method === 'coins';
    const mv = coins ? cast.movingLines : [cast.moving];
    const s = r.mods.S.jiehuoStory(r, R);
    // 問的是誰（家人、人際兩類）寫在問題下面：六爻照那個人取用神，紀錄重開時也看得出當時問的是誰
    const whom = r.params.whom ? (WHOM[topic.id] || []).find((x) => x.id === r.params.whom) : null;
    const asked = [q ? `你問：${q}` : '', whom ? `問的是${whom.label}` : ''].filter(Boolean).join('　');
    // 存紀錄只存參數（重開時重算）；按過就鎖住，免得連按存成兩筆一樣的。
    // 看第一次的結果時，第一次如果已經存過，直接標「已存到紀錄」
    const saved = mode === 'first' && r.mods.Log.isSaved(ctx.getHistory(), r.params);
    const saveBtn = mode === 'record' ? null : h('button', {
      type: 'button',
      class: 'btn ghost',
      text: saved ? '已存到紀錄' : '存到紀錄',
      disabled: saved,
      onclick: () => {
        ctx.addHistory({
          type: 'jiehuo',
          personId: extra ? extra.p.id : null,
          title: `${topic.label}・${hexName(cast)}`,
          // 紀錄清單看得到這一行：只放吉凶、問題和白話結論，不放「六爻用神官鬼有力」這種推算依據
          summary: `${coins ? '擲銅錢・' : cast.method === 'omen' ? '看到聽到・' : ''}${v.level}${coins ? '' : `（${v.title}）`}${q ? `。問：${q.slice(0, 80)}` : ''}。${verdict.text}`,
          detail: r.mods.Log.recordDetail(r.params, q),
        });
        saveBtn.disabled = true;
        saveBtn.textContent = '已存到紀錄';
        ctx.toast('已存到「我的」的查詢紀錄（只在這支手機）');
      },
    });
    return h(
      'section',
      { class: 'card feature story', id: 'jh-story' },
      cardHead(h, 'sparkle', `${topic.label}：${cast.base.name}${mv.length ? ` → ${cast.bian.name}` : ''}`, '老師解卦・看這件事，接下來幾週'),
      asked ? h('p', { class: 'muted', text: asked }) : null,
      // 卦名下面寫「現在／之後」：寫「本卦／變卦」的話這張卡會多一顆「名詞白話」（這兩個詞在推算過程的卦圖裡）
      h('div', { class: 'hexa-row' },
        hexaEl(cast.base, mv, '現在'),
        mv.length ? h('span', { class: 'hexa-arrow', 'aria-hidden': 'true', text: '→' }) : null,
        mv.length ? hexaEl(cast.bian, [], '之後', mv) : null),
      storyBody({ lead: s.lead, paras: s.paras, gap: s.gap }),
      h('h3', { text: '先做這幾件事' }),
      h('ol', { class: 'plan' }, order(s.steps.map((t) => h('li', { text: t })))),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn', text: '財位與開運擺設', onclick: () => ctx.go('destiny', { tool: 'fengshui' }) }),
        h('button', { type: 'button', class: 'btn', text: '工作與未來方向', onclick: () => ctx.go('destiny', { tool: 'career' }) })),
      saveBtn ? h('div', { class: 'actions' }, saveBtn) : null,
      extra || mode !== 'new' ? null : h('p', { class: 'hint', text: '到「我的」填生日，解惑會加上你的命盤、今年運勢和適合的日子。' }),
    );
  }

  /** 你的命盤怎麼看這件事（推算過程）：老師解卦只講摘要，這裡列命盤的幾個重點和血型；看別人時寫名字 */
  function chartCard(extra) {
    const { who } = extra;
    const area = extra.area ? extra.area.title : '';
    return h(
      'section',
      { class: 'card' },
      cardHead(h, 'book', `${who}的命盤怎麼看這件事`, who === '你' ? `${extra.p.name}・${area}` : area),
      extra.area && extra.area.summary ? h('p', { class: 'gold', text: youTo(extra.area.summary, who) }) : null,
      extra.area ? partsList(extra.area.points.slice(0, 4).map((x) => ({ ...x, text: youTo(x.text, who) }))) : null,
      extra.blood ? h('p', { text: youTo(`血型 ${extra.p.bloodType} 型在困境時：${extra.blood.stress}${extra.blood.cope}`, who) }) : null,
    );
  }

  /** 什麼時候比較順（推算過程）：今年要做、要留意的事，接下來 30 天每個好日子的理由 */
  function timeCard(extra) {
    return h(
      'section',
      { class: 'card' },
      cardHead(h, 'calendar', '什麼時候比較順', `${yearAge(extra.thisYear.year, extra.birthYear, ' 年')}：${extra.thisYear.headline}`),
      h('ul', { class: 'reasons' }, extra.thisYear.doList.map((t) => h('li', { class: 'tone-good', text: youTo(t, extra.who) })), extra.thisYear.watchList.map((t) => h('li', { class: 'tone-bad', text: youTo(t, extra.who) }))),
      extra.days.length ? h('h3', { text: '接下來 30 天適合處理這件事的日子' }) : null,
      extra.days.length ? h('ul', { class: 'reasons' }, extra.days.map((d) => h('li', { class: 'tone-good', text: youTo(`${d.label} ${d.score} 分：${d.reasons.filter((x) => x.tone === 'good').slice(0, 2).map((x) => x.text).join('；') || '沒有特別的沖煞'}`, extra.who) }))) : null,
    );
  }

  /**
   * 結果。mode：new 剛起的卦（含命盤、今年運勢）；record 從紀錄打開；first 重複起卦時看第一次的結果。
   * cards 是看得到的卡（老師解卦）；process 是推算過程：梅花或《周易》原文、六爻、命盤、時機，收進「看起卦和排盤的過程」。
   */
  function render(r) {
    const { cast, ly, extra, mode } = r;
    const coins = cast.method === 'coins';
    const R = r.mods.Z.interpret(cast.lines, coins ? cast.movingLines : [cast.moving]);
    const cards = [];
    if (mode !== 'new') cards.push(headCard(r));
    // 看過提醒還是重新起卦：把第一次的結果放在最上面對照
    if (r.rep) {
      const f = firstOf(r.rep, r.mods);
      cards.push(h(
        'section',
        { class: 'card' },
        h('p', { class: 'warn', text: `這是 24 小時內第 ${r.rep.count + 1} 次問這件事。古書說「${r.mods.Log.REPEAT.quote.replace(/。$/, '')}」，參考價值以第一次為準：第一次（${r.mods.Log.agoText(r.rep.first.at, r.rep.now)}）是${hexName(f.cast)}，${f.v.level}。` }),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '看第一次的完整結果', onclick: () => showFirst(r.rep, r.rep.now, r.mods) })),
      ));
    }
    cards.push(storyCard(r, R));
    const process = [coins ? coinCard(r, R) : meihuaCard(r, R), liuyaoCard(cast, ly)];
    if (extra) process.push(chartCard(extra), timeCard(extra));
    return { cards, process };
  }

  return {};
}
