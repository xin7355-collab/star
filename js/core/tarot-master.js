// 塔羅的「老師怎麼看這副牌」（V2 第 5 輪 5B，L5）：抽完先講整副牌的答案，再列最關鍵的三張，每張一句現況、一句怎麼做。
// 以前抽完先看到一張一張的牌（凱爾特十字十張要滑好幾頁），整副牌怎麼看排在最底下。
//
// 只看牌陣、主題、每張牌的牌位和性質（順勢 light、中性 neutral、挑戰 shadow，tarot-reading.js 已經判好），
// 不讀使用者打的問題：問題只留在畫面上，這裡也看不懂，寫成「照你的問題回答」就是騙人（依據與限制寫明）。
// 看得到的字不寫逆位、大牌、元素（放「為什麼」和逐張說明）。純函式，可在 Node 測試（tests/tarot-master.test.js）。

import { CARD_SAY } from './tarot-say.js';
import { cardMeta } from './tarot-reading.js';
import { daySpan, eventSpan } from './span.js';

/** 每個主題怎麼稱呼這件事（斷語的開頭）；關係五張不管問哪個主題，講的都是兩個人 */
const SUBJECT = { general: '這件事', love: '感情', work: '工作', money: '錢的事' };

/** 每個牌陣最關鍵的三張（老師卡的三行）：其他張在「看完整解讀」 */
export const KEY_CARDS = { single: [0], three: [0, 1, 2], pob: [0, 1, 2], choice: [1, 2, 3], five: [0, 2, 4], relation: [2, 3, 4], celtic: [0, 1, 9] };

/** 牌位 → 這句話在講誰、講哪一段（L 順勢、N 中性、S 挑戰；鍵是 readCard 的 type） */
const LEAD = {
  daily: { L: '今天', N: '今天', S: '今天留心' },
  past: { L: '過去', N: '過去', S: '過去' },
  present: { L: '現在', N: '現在', S: '現在' },
  future: { L: '接下來', N: '接下來', S: '接下來要防' },
  core: { L: '重點', N: '重點', S: '真正的問題' },
  root: { L: '當初', N: '當初', S: '起因' },
  // 好牌落在阻力：擋路的不是它，是太順、鬆懈下來（和逐張說明的「用過頭」同一種讀法），做法換成 TOO_SMOOTH
  obstacle: { L: '沒什麼擋路的', N: '卡住的地方', S: '卡住的地方' },
  potential: { L: '潛力在這裡', N: '潛力在這裡', S: '要先防的' },
  advice: { L: '照這樣做', N: '照這樣做', S: '照這樣做' },
  self: { L: '你自己', N: '你自己', S: '你自己' },
  other: { L: '對方', N: '對方', S: '對方' },
  bond: { L: '兩個人之間', N: '兩個人之間', S: '兩個人之間' },
  aim: { L: '目標看得見', N: '目標還在想', S: '你給自己的壓力' },
  environment: { L: '外面幫得上忙', N: '外面的情況', S: '外面的壓力' },
  hope: { L: '你心裡盼的', N: '你心裡掛念的', S: '你心裡怕的' },
  outcome: { L: '走到最後', N: '走到最後', S: '照原樣走下去' },
};

/** 這幾個牌位講的不是「現在的你」，牌自己的做法接不上（過去不能重來、對方和外面的事你替不了），改給你這邊做得到的 */
const STEP = {
  past: { L: '這是你的本錢，現在拿出來用。', N: '當時怎麼走過來的，照著再用一次。', S: '記住這個教訓，別帶到下一步。' },
  root: { L: '記得那時候的心情，別走偏。', N: '回頭看那時候，就懂現在為什麼這樣。', S: '從這裡改起，只補表面會再來一次。' },
  other: { L: '大方接受，也讓對方知道你的心意。', N: '給對方一點時間，別一直追問。', S: '先關心、別質問，那不是針對你。' },
  environment: { L: '有人肯幫就接住，別客氣。', N: '外面先這樣，把自己這一塊顧好。', S: '管不了的先放下，做得到的先做。' },
};
const TOO_SMOOTH = '順的時候最容易鬆懈，多留一分心。';

/** 指路的那一張（建議、最後一張）照主題多給一步：問感情的和問錢的，下一步不一樣 */
const NEXT = {
  general: { L: '這星期就開始，別等準備到完美。', N: '手上的先做完，再看下一步。', S: '先停一下，換個做法再試。' },
  love: { L: '這星期就找對方好好吃頓飯。', N: '先好好相處，不急著定下來。', S: '先把話說開，別冷戰。' },
  work: { L: '這星期就跨一步：投履歷、提案子都行。', N: '手上的做完，看清楚再談異動。', S: '先留後路，再談離開。' },
  money: { L: '先從小的做起，賺到的存一半。', N: '先記帳三個月，看清楚再動。', S: '大筆的先別動，借出去的先收回來。' },
};

/** 有「走向」的牌陣（三張、關係五張、凱爾特十字）：現在 → 最後一張，一句總評（T＝這件事） */
const PATH = {
  LL: 'T走得順：方向對了，照著走下去。',
  LN: 'T目前順，後面還沒定：別因為順就鬆手。',
  LS: 'T目前順，後面有坎：趁早把退路備好。',
  NL: 'T還在醞釀，後面會開：耐住性子，別中途放手。',
  NN: 'T還沒定：你怎麼選，後面就怎麼走。',
  NS: 'T照這樣走會越走越窄：趁還沒定，先調整。',
  SL: 'T先苦後甘：眼前這一關過得去，後面會鬆開。',
  SN: 'T眼前卡著，後面還沒定：先解開眼前這個結。',
  SS: 'T硬撐沒有用：先停下來，整理好再走。',
};
/** 有「建議」的牌陣（現況阻礙建議、五張）：現況（核心）＋擋路的那一張 */
const STATE = { L: 'T底子不錯', N: 'T還沒定', S: 'T眼前不好走' };
const BLOCK = { L: '路是通的，差的是動手。', N: '卡的是一個小結，解開就走得動。', S: '先把擋路的處理掉，別繞過去。' };
const ALONE = {
  L: 'T可以往前走：牌給的是綠燈。',
  N: 'T不用趕：慢半拍，看得比較清楚。',
  S: 'T先求穩：該防的防好，再談往前。',
};

const KEY = { light: 'L', neutral: 'N', shadow: 'S' };
const RANK = { light: 2, neutral: 1, shadow: 0 };
const TONE = { light: 'good', neutral: 'info', shadow: 'bad' };
const k = (c) => KEY[c.tone];
const isRev = (c) => c.orientation === '逆位';
const EVENT = eventSpan();
const TODAY = daySpan('今天');
/** 單張抽的是「今日指引」，話也寫「今天…」；其他牌陣問的是一件事 */
const spanOf = (c) => (c.type === 'daily' ? TODAY : EVENT);
const sayOf = (c, rev = isRev(c)) => CARD_SAY[c.id][rev ? 2 : 0];
const actOf = (c, rev = isRev(c)) => CARD_SAY[c.id][rev ? 3 : 1];
/** 一張牌的白話和做法（放大看、圖卡用；不分牌位） */
export const cardSay = (c) => ({ say: sayOf(c), act: actOf(c) });

/** 二選一：比兩張牌的性質 */
function choiceVerdict(a, b, A, B) {
  if (a.tone === b.tone) return { light: '兩條路都走得通：挑你真心想要的那一條。', neutral: '兩條路差不多：看你願意為哪一條多花力氣。', shadow: '兩條路都不輕鬆：先別急著選，條件談好再說。' }[a.tone];
  const [win, lose, name] = RANK[a.tone] > RANK[b.tone] ? [a, b, A] : [b, a, B];
  if (win.tone === 'neutral') return `${name}比較穩：另一條要付的代價大。`;
  return lose.tone === 'neutral' ? `${name}比較好走：另一條要靠你自己撐。` : `${name}比較好走：另一條一路上坡，別逞強。`;
}

/**
 * 老師叮嚀：看整副牌的樣子，每個牌陣看的地方不一樣（關係看兩個人的步調、凱爾特十字看自己和外面、單張看牌本身），
 * 其他牌陣看整副牌（倒著的多、大題目多、有沒有人物牌；和 tarot-reading.js 的整副牌分析同一套門檻）。
 * 斷語剛講過「先停下來」時，叮嚀不能接「趁現在做完」（兩句打架）：最後一張是挑戰、或前後都順時各有另一句。
 */
function closingOf(cards, spread) {
  const at = (i) => k(cards[i]);
  const end = at(cards.length - 1);
  if (cards.length === 1) return { L: '順的時候早點動手，別放著等。', N: '今天不用急著給答案，睡一晚再想。', S: '把提醒的這件事先做，心就安了。' }[end];
  if (spread === 'relation') {
    const [me, you] = [at(0), at(1)];
    if (me === you) {
      if (me === 'L') return end === 'S' ? '兩個人都有心：先別爭誰對，問題才看得到。' : '兩個人都有心：差的只是誰先開口。';
      if (me === 'N') return '兩個人都在觀望：找一件事一起做，關係就動了。';
      return end === 'L' ? '兩個人都累了，路是對的：休息幾天再往前。' : '兩個人都累了：各自休息幾天，再坐下來談。';
    }
    if (RANK[cards[0].tone] > RANK[cards[1].tone]) return '你走得比對方快：慢一步，並肩走才走得遠。';
    return you === 'L' ? '對方已經準備好了：你先把自己的心結放下。' : '對方在等你的態度：先把自己的心結放下。';
  }
  if (spread === 'celtic') {
    const both = at(6) + at(7);
    const calm = at(0) === 'L' && end === 'L';
    if (both === 'LL') return end === 'S' ? '人和環境都不差：卡的是做法，換一個做法就通。' : '裡外都順：趁這時候把大事做完。';
    if (both === 'SS') return calm ? '路是對的，人累了：走慢一點，不用逞強。' : '裡外都累：事情先減半，不用逞強。';
    if (both === 'LS') return '外面風大，你自己站得穩：不用跟它硬拚。';
    if (both === 'SL') return '身邊有人肯幫：把難處告訴他們。';
  }
  if (spread === 'choice') {
    const [a, b] = [at(1), at(2)];
    if (a !== b) return '選了就別回頭比：路是走出來的，不是比出來的。';
    return { L: '兩條都好，就選早上醒來會想到的那一條。', N: '難選的時候，問問十年後的自己會選哪條。', S: '不用今天就選：再等一個消息也不遲。' }[a];
  }
  const n = cards.length;
  if (cards.filter(isRev).length * 3 >= n * 2) return '事情會慢一點到：先把自己準備好，不用催。';
  if (cards.filter((c) => c.major).length * 2 >= n) return '這是人生的大題目，一次解不完：眼前這一步走穩就好。';
  if (cards.some((c) => c.court)) return '這件事繞著一個人轉：找到那個人，好好聊一次。';
  return '牌講的是目前這條路：路一改，結局就跟著改。';
}

/**
 * 單張：同一張牌的另一面（倒過來的意思），講它會怎麼變好、怎麼走樣，只給一句也有「要留意什麼」。
 * 另一面真的是好的才寫「調整過來就會變成」：以前比較好就寫，權杖五會變成「調整過來就會變成：悶著不吵，心裡在耗」
 */
function flipPoint(c) {
  const other = !isRev(c);
  const now = RANK[c.tone];
  const then = RANK[cardMeta(c.id, other).tone];
  const better = then > now && then === RANK.light;
  const lead = better ? '調整過來就會變成' : then < now ? '放著不管會變成' : '這張牌的另一面';
  return {
    tone: better ? 'good' : then < now ? 'bad' : 'info',
    top: true,
    claim: `${lead}：${sayOf(c, other)}`,
    because: `${c.card}有正反兩面，這次抽到的是${c.orientation}，另一面是${other ? '逆位' : '正位'}的意思。`,
    so: `${actOf(c, other)}。`,
    ...spanOf(c),
  };
}
/**
 * @param {{cards:object[], spread:string, topic?:string, options?:{a?:string, b?:string}}} o
 *   cards：readCard 之後的牌（照牌位順序）；options：二選一時使用者幫 A、B 取的名字（只留在畫面上）
 * @returns {{verdict:string, points:object[], closing:string, basis:object}}
 */
export function tarotMaster({ cards, spread, topic = 'general', options = {} }) {
  const T = spread === 'relation' ? '這段關係' : SUBJECT[topic] || SUBJECT.general;
  const next = NEXT[topic] || NEXT.general;
  const keys = KEY_CARDS[spread];
  const last = cards.length - 1;
  // 使用者取的名字只在總評寫一次（「選擇 B「換工作」比較好走」）；三行結論用「選擇 A」「選擇 B」，名字長也不會把一行撐成三行
  const nameOf = (raw, letter) => { const t = String(raw || '').trim(); return t ? `選擇 ${letter}「${t}」` : `選擇 ${letter}`; };
  const points = cards.map((c, i) => {
    const lead = c.type === 'option' ? c.position : LEAD[c.type][k(c)];
    const act = `${actOf(c)}。`;
    let claim = `${lead}：${sayOf(c)}`;
    let so = act;
    if (c.type === 'advice') {
      // 建議位：牌的做法就是答案，怎麼做給主題的下一步
      claim = `${lead}：${actOf(c)}`;
      so = next[k(c)];
    } else if (STEP[c.type]) so = STEP[c.type][k(c)];
    else if (c.type === 'obstacle' && k(c) === 'L') so = TOO_SMOOTH;
    else if (i === last && topic !== 'general') so = `${act}${next[k(c)]}`;
    return { tone: TONE[c.tone], top: keys.includes(i), claim, because: `「${c.position.replace('可能', '')}」的位置是${c.card}（${c.orientation}）：${c.keywords}。${c.topicText || ''}`, so, ...spanOf(c) };
  });
  if (cards.length === 1) points.push(flipPoint(cards[0]));
  let verdict;
  if (spread === 'choice') verdict = choiceVerdict(cards[1], cards[2], nameOf(options.a, 'A'), nameOf(options.b, 'B'));
  else if (spread === 'pob') verdict = `${STATE[k(cards[0])]}：${BLOCK[k(cards[1])]}`;
  else if (spread === 'five') verdict = `${STATE[k(cards[0])]}：${BLOCK[k(cards[2])]}`;
  else if (cards.length === 1) verdict = ALONE[k(cards[0])];
  else verdict = PATH[k(cards[{ three: 1, relation: 2, celtic: 0 }[spread]]) + k(cards[last])];
  return {
    verdict: verdict.replace('T', T),
    points,
    closing: closingOf(cards, spread),
    basis: {
      schools: ['tarot'],
      cites: ['tarot:牌義'],
      limits: [
        '牌是隨機抽的，每張機率相同；只看主題、牌位和牌義，沒有讀你打的問題。',
        '每張牌只講一個最主要的意思，其他關鍵字和倒過來的三種讀法在逐張說明裡。',
      ],
    },
  };
}
