// 樂透的「老師怎麼看這七天」（V2 第 5 輪 5B，L5）：哪一天偏財最旺、哪一天要把錢看緊、天生靠哪一種財，各一句現況、一句怎麼做。
// 以前這頁一打開是七條長度差不多的進度條和七個數字，「所以呢」要自己想。
//
// 只換講法、不改判斷：哪天最高、哪天最低、旺或平，照 windfall.js 算好的指數；原因挑那天影響最大的一項（十神、當天的答案、流日數）。
// 不能寫成「挑這天去買比較會中」：哪一天、哪一組號碼，中獎機率都一樣（號碼卡和依據與限制都寫明）。
// 看得到的字不寫十神、身強身弱（放「為什麼」）。純函式，可在 Node 測試（tests/lotto-master.test.js）。

import { natalSpan, daySpan } from './span.js';
import { GAP_BAZI } from './data-gap.js';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** 那天錢運好的原因 → [會怎樣, 怎麼做, 週末的做法（和平日一樣就不寫）]；鍵是十神，或 day（當天的答案）、流日數 */
const GOOD = {
  偏財: ['意外的小錢看得到', '獎金、退款、該收回來的錢，這天開口問。', '家裡用不到的東西整理出來賣，也是一筆。'],
  正財: ['該領的錢順順進來', '要請的款、要對的帳，排在這天辦。', '這個月的帳對一對，看錢花到哪裡去。'],
  食神: ['手藝和人緣帶錢來', '有人找你幫忙就接，價錢先講好。'],
  傷官: ['點子換得到錢', '想法講給用得到的人聽，話別說滿。'],
  比肩: ['有人一起分擔，錢守得住', '找信得過的人商量，帳還是分清楚。'],
  劫財: ['朋友會拉你一把', '需要幫忙就開口；借錢、作保不要碰。'],
  正印: ['有長輩替你看著，不容易吃虧', '要決定的錢，這天先問過長輩。'],
  偏印: ['直覺準，看得出哪裡怪', '覺得怪的就先別付錢。'],
  day: ['整天都順手，好處跟著來', '有事要拜託人，這天開口。', '有人約就去，請客、送禮量力而為。'],
  8: ['處理錢的事特別順手', '帳單、保險、存款，這天一次理清楚。', '一家人的開銷，這天坐下來講好。'],
  1: ['主動開口就有', '該問的價、該要的折扣，這天去問。'],
  3: ['說話有人聽，價錢好談', '要談的錢，這天坐下來談。'],
  5: ['變化多，機會也多', '看中的先問清楚，隔一晚再決定。'],
  none: ['這七天裡最平順', '要花的錢，排在這天處理。'],
};
const BAD = {
  比肩: ['錢容易被分走', '各付各的，誰請客先講好。'],
  劫財: ['容易衝動花錢、被借錢', '購物車放三天再結帳；有人開口借，先說要想想。', '出門前先想好要買什麼，逛街別帶信用卡。'],
  七殺: ['壓力大，容易想賭一把', '這天什麼都別簽，先去走一走。'],
  偏財: ['看得到、接不住，越貪越累', '只拿一份，其他的放掉。'],
  正財: ['錢進來要拿力氣換', '接一件就好，別全部攬下來。'],
  食神: ['花的力氣多，進來的少', '先把手上的收尾，別再接新的。'],
  傷官: ['話說太快，錢跟著跑掉', '跟錢有關的話，想過再講。'],
  正官: ['規費、帳單一起來', '要繳的列出來，一筆一筆付。'],
  day: ['整天都要守，錢也一樣', '出門只帶要用的錢。'],
  4: ['一步一步來，急不得', '照平常花，沒試過的先別碰。'],
  7: ['適合想，不適合衝', '想買的先記下來，過了這天再看。'],
  none: ['這七天裡最要省', '大筆的錢，往後挪一天。'],
};
/** 六十歲以上：不講接案、請款、簽約，改成家裡和生活上做得到的 */
const GOOD_OLD = {
  偏財: ['意外的小錢看得到', '退款、保險、該收回來的錢，這天問一聲。', '家裡用不到的東西，請孩子幫忙賣掉也是一筆。'],
  正財: ['固定的錢順順進來', '退休金、利息、租金，這天對一對。'],
  食神: ['人緣好，好處跟著來', '朋友約就去坐坐，好處在人情裡。'],
  傷官: ['懂得多，有人來請教', '教人可以，錢的事別替人作主。'],
  正印: ['有家人替你看著，不容易吃虧', '要決定的錢，這天先問過家人。'],
  3: ['說話有人聽', '家裡錢的事，這天坐下來講清楚。'],
};
const BAD_OLD = {
  劫財: ['容易被借錢、被推銷', '有人開口借、上門推銷，先說要跟家人商量。'],
  正財: ['錢的事要花力氣', '一次辦一件，別全部攬下來。'],
  食神: ['花的力氣多，好處少', '手上的事做完就休息，別再答應新的。'],
};

/** 天生靠哪一種財：偏財星多寡 × 撐不撐得起（natalWealth 的 pian、strength） */
const NATAL = {
  P: [['你天生有偏財緣，機會來了接得住', '進來的先存一半，剩下的才拿去用。'], ['你看得到的機會多，就怕累到自己', '一次只接一件，先把身體顧好。']],
  S: [['你偶爾有外快，主要靠固定收入', '固定的那一份先顧牢，外快當零頭。'], ['外快看得到，體力跟不上', '找人一起做，別一個人扛。']],
  N: [['你的錢是一點一點累積來的', '每個月先存再花，買彩券只用零頭。'], ['你的錢靠穩，不靠拚', '別跟人比誰賺得快，守得住就贏了。']],
};
const NATAL_OLD = {
  P: [['你天生有偏財緣，小錢常自己找上門', '收下就好，不熟的投資不要碰。'], ['看得到的好處多，就怕累到自己', '挑一樣就好，先把身體顧好。']],
  S: [['你偶爾有意外的小錢，主要靠積蓄', '積蓄先顧牢，多的才拿去玩。'], ['小錢看得到，為它跑來跑去不划算', '家人能代辦的，就讓家人跑。']],
  N: [['你的錢是一輩子慢慢存來的', '存摺、印章自己收好，買彩券只用零頭。'], ['你的錢靠穩，不靠拚', '守得住就贏了，不用跟人比。']],
};

/** 七天的總評：旺的那天在前還是在後，做法不一樣（先收後守／先守後收） */
const WEEK = {
  up: ['這七天錢運旺，先守後收：前面省著點，後面有得進。', '這七天錢運旺，先收後守：前面進來的，別在後面花掉。'],
  mid: ['這七天有一點小財氣，先守後收：前面別急著花，小錢在後面。', '這七天有一點小財氣，先收後守：見好就收，到手的先存起來。'],
  flat: ['這七天錢運平平，先緊後鬆：該付的先付，後面就輕鬆了。', '這七天錢運平平，先鬆後緊：要買的早點買，後面把錢看緊。'],
  low: ['這七天都要守：大筆的錢先緩一緩，過了再說。', '這七天都要守：大筆的錢先緩一緩，過了再說。'],
};

/** 老師叮嚀：這七天旺不旺 × 天生靠哪一種財；撐不起的人先講別累到 */
const CLOSE = {
  up: { P: '錢來得快、去得也快：分一半到不好領的帳戶。', S: '難得順手，賺到的當獎金，別當成每個月都有。', N: '好運當作加菜，平常的日子照樣慢慢存。', weak: '機會多反而累人：挑一個做完，再看下一個。' },
  mid: { P: '小錢也是錢：記一筆，月底回頭看會很有感。', S: '見好就收最難，也最值錢。', N: '底子是存出來的，不是中出來的。', weak: '先睡飽、吃飽，錢才留得住。' },
  flat: { P: '手癢的時候先去走一走，錢在口袋裡不會跑。', S: '沒進帳的日子，把帳對清楚就是賺到。', N: '最好的財運，就是沒有亂花。', weak: '不賺也不賠，就當讓自己休息。' },
};

const LEVEL_KIND = { 偏財旺: 'up', 小有偏財: 'mid', 平穩: 'flat', 保守為宜: 'low' };

const weekday = (d) => new Date(Date.UTC(d.date.y, d.date.m - 1, d.date.d)).getUTCDay();

/** 日期的叫法：今天、明天，其他寫幾月幾日星期幾 */
function dayName(d, list) {
  const i = list.indexOf(d);
  const md = `${d.date.m}/${d.date.d}`;
  if (i === 0) return `今天（${md}）`;
  if (i === 1) return `明天（${md}）`;
  return `${md}（${WEEKDAYS[weekday(d)]}）`;
}

/** 那天影響最大的一項（sign 1 往好的方向找、-1 往壞的）：十神、當天的答案、流日數；都沒有就是 none */
function driver(d, sign) {
  const delta = (system) => (d.parts.find((p) => p.system === system) || { delta: 0 }).delta;
  const map = sign > 0 ? GOOD : BAD;
  // 八字只看那一天自己的十神：流月整個月都一樣，不是這天特別好的原因
  const hits = [
    ...(d.ss ? [{ id: d.ss.name, by: d.ss.delta * sign }] : []),
    { id: 'day', by: delta('當天') * sign },
    { id: d.dayNumber, by: delta('生命靈數') * sign },
  ].filter((x) => x.by > 0 && Object.hasOwn(map, x.id)).sort((a, b) => b.by - a.by);
  return hits.length ? hits[0].id : 'none';
}

/** 為什麼：那天的指數和每一項加減多少（術語放這裡） */
function because(d, which) {
  const name = (p) => (p.system === '八字' ? `流日「${d.ss.name}」和流月` : p.system === '生命靈數' ? `流日數 ${d.dayNumber}` : p.system);
  const items = d.parts.filter((p) => p.delta).map((p) => `${name(p)} ${p.delta > 0 ? '+' : '−'}${Math.abs(p.delta)}`);
  return `偏財指數 ${d.score}，七天裡${which}：從 50 起算，${items.length ? items.join('、') : '每一項都沒有加減'}。`;
}

/**
 * 老師怎麼看這七天的偏財。沒有八字（沒填生日）回傳 null：每一天都是 50，講哪天旺就是亂講。
 * @param {object} o
 * @param {object[]} o.list windfallOutlook().list（七天，第一天是今天）
 * @param {object|null} o.natal natalWealth(bazi)
 * @param {'tot'|'young'|'work'|'old'} [o.life]
 * @param {string} [o.natalText] 「天生靠哪一種財」的為什麼（長輩先換好講法）；沒給就用 natal.lines
 * @param {boolean} [o.noHour] 沒有出生時間：「換年換日」不講 23 點後出生算哪一天，外面多一行少看了什麼
 */
export function lottoMaster({ list, natal, life = 'work', natalText = '', noHour = false }) {
  if (!natal || !list || list.length < 2) return null;
  const old = life === 'old';
  const say = (sign, d) => {
    const id = driver(d, sign);
    const [text, act, weekend] = (old && (sign > 0 ? GOOD_OLD : BAD_OLD)[id]) || (sign > 0 ? GOOD : BAD)[id];
    return { text, act: weekend && [0, 6].includes(weekday(d)) ? weekend : act };
  };
  // 同樣高（低）取最早的一天，和 windfallOutlook 一致
  const best = list.reduce((a, b) => (b.score > a.score ? b : a));
  const worst = list.reduce((a, b) => (b.score < a.score ? b : a));
  const point = (d, sign, title, tone, which) => {
    const s = say(sign, d);
    return { tone, top: true, claim: `${dayName(d, list)}${title}：${s.text}`, so: s.act, because: because(d, which), ...daySpan(dayName(d, list), d.date) };
  };
  const kind = LEVEL_KIND[best.level];
  const weak = natal.strength === '身弱';
  const group = natal.pian >= 1.5 ? 'P' : natal.pian > 0 ? 'S' : 'N';
  const points = [];
  if (best.score !== worst.score) {
    points.push(point(best, 1, kind === 'up' ? '最旺' : '比較順', kind === 'up' || kind === 'mid' ? 'good' : 'info', '最高'));
    points.push(point(worst, -1, worst.level === '保守為宜' ? '要守' : '省著點', worst.level === '保守為宜' ? 'bad' : 'info', '最低'));
  }
  const [claim, act] = (old ? NATAL_OLD : NATAL)[group][weak ? 1 : 0];
  points.push({ tone: group === 'P' && !weak ? 'good' : 'info', top: true, claim, so: act, because: natalText || natal.lines.join(''), ...natalSpan() });
  // 備案：最旺那天沒空，還有哪一天（小有偏財以上才講）
  const second = list.filter((d) => d !== best && (d.level === '偏財旺' || d.level === '小有偏財')).sort((a, b) => b.score - a.score || list.indexOf(a) - list.indexOf(b))[0];
  if (second) {
    const p = point(second, 1, '也不錯', 'good', '排第二');
    // 和最旺那天同一個原因：不把同一句講兩遍，直接當備案
    const same = p.so === points[0].so || say(1, second).text === say(1, best).text;
    const later = list.indexOf(second) > list.indexOf(best);
    const spare = { claim: `${dayName(second, list)}也不錯：${later ? '那天沒空，就排這天' : '等不到那天，先排這天'}`, so: `同樣的事，${later ? '晚' : '早'}幾天辦也行。` };
    points.push({ ...p, top: false, ...(same ? spare : {}) });
  }
  const order = list.indexOf(worst) < list.indexOf(best) ? 0 : 1;
  const close = CLOSE[kind === 'low' ? 'flat' : kind];
  return {
    verdict: WEEK[kind][order],
    points,
    closing: weak ? close.weak : close[group],
    basis: {
      schools: ['fuyi', 'western', 'numerology'],
      cites: ['windfall:指數'],
      dates: ['daily.day', ...(noHour ? [] : ['bazi.birth'])],
      limits: ['哪一天買、選哪一組號碼，中獎機率都一樣；這裡講的是錢運，不是中獎的日子。', '只看這七天，沒有看大運和流年。'],
      gap: noHour ? GAP_BAZI : '',
    },
  };
}
