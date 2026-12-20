// 六爻納甲（解惑的第二種看法）：用梅花起出的同一卦（時間或數字起卦，一個動爻），或金錢卦（零到六個動爻），
// 照京房八宮納甲排出世應、六親、六神，依困擾的類型取「用神」，再用起卦時的月建、日辰看它有沒有力、
// 有沒有旬空月破、動了之後變好變壞，最後推「應期」——接下來哪幾天比較可能有消息。
// ・梅花看體用大勢，六爻看「你問的那件事」本身。台灣常見的時間起卦六爻也是這樣用同一卦。
// ・八宮卦序不手抄 64 卦表：本宮 → 初爻到五爻逐一變（一世到五世）→ 第四爻變回（遊魂）→ 內卦回本宮（歸魂），
//   測試會和傳統表對答案。
// ・納甲、六神、世應、旺衰與用神取捨、應期的條目參考 taibu packages/core（MIT，見 NOTICE.md），
//   並對照《增刪卜易》《卜筮正宗》；文字是自己寫的白話。
// ・刻意只做各派一致的部分：日辰的長生、帝旺、墓、絕只在古書明講的情況下才論（本爻有沒有氣）。
//   化進退用《增刪卜易》的配對；戌化丑、丑化戌各書說法不同，但納甲裡戌只在外卦、外卦的丑只在四爻（坤），
//   兩者不會在同一爻互變，不管幾個動爻都碰不到（測試窮舉過 64 卦的所有動爻組合），不影響。
// ・多個動爻（金錢卦）時，動爻變出同一個地支是伏吟、變出相沖的地支是反吟（只在乾震、巽坤互變時出現），
//   一爻變不會發生。
// ・三合局、仇神、八宮資訊照《增刪卜易》（維基文庫錄文）的六合章、用神元神忌神仇神章、元神忌神衰旺章、歸魂遊魂章、
//   千金賦章（貪生貪合忘剋）；版本有出入的地方和取捨寫在 docs/DECISIONS.md。
// ・所有計算都在手機上，不送出任何資料。

import { Solar } from '../../vendor/lunar.js';
import { TRIGRAMS, trigramOf, flipLines, hexagramOf } from './iching-hexagram.js';
import { seasonOf } from './iching.js';
import { addDays } from './date.js';

const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const ZHI_WX = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const WX_ZHI = { 木: '寅卯', 火: '巳午', 土: '辰戌丑未', 金: '申酉', 水: '亥子' };
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const CHONG = Object.fromEntries([...ZHI].map((z, i) => [z, ZHI[(i + 6) % 12]]));
const HE = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

// 納甲：每個卦在內卦（初、二、三爻）和外卦（四、五、上爻）配的地支
const NAJIA = {
  乾: ['子寅辰', '午申戌'], 坎: ['寅辰午', '申戌子'], 艮: ['辰午申', '戌子寅'], 震: ['子寅辰', '午申戌'],
  巽: ['丑亥酉', '未巳卯'], 離: ['卯丑亥', '酉未巳'], 坤: ['未巳卯', '丑亥酉'], 兌: ['巳卯丑', '亥酉未'],
};
// 六神由初爻往上排，起點看日干：甲乙青龍、丙丁朱雀、戊勾陳、己螣蛇、庚辛白虎、壬癸玄武
const SHEN = ['青龍', '朱雀', '勾陳', '螣蛇', '白虎', '玄武'];
const SHEN_START = { 甲: 0, 乙: 0, 丙: 1, 丁: 1, 戊: 2, 己: 3, 庚: 4, 辛: 4, 壬: 5, 癸: 5 };
// 世、應在第幾爻：本宮、一世～五世、遊魂、歸魂
const SHI_YING = [[6, 3], [1, 4], [2, 5], [3, 6], [4, 1], [5, 2], [4, 1], [3, 6]];
export const ORDER_NAME = ['本宮卦', '一世卦', '二世卦', '三世卦', '四世卦', '五世卦', '遊魂卦', '歸魂卦'];
// 化進神；反過來就是化退神（戌丑一組各書不同，納甲裡碰不到，所以不列）
const JIN = { 亥: '子', 寅: '卯', 巳: '午', 申: '酉', 丑: '辰', 辰: '未', 未: '戌' };
const TUI = Object.fromEntries(Object.entries(JIN).map(([a, b]) => [b, a]));
// 十二長生只用到長生、帝旺、墓、絕；卜筮的土跟著水（長生在申、墓在辰）
const CHANG_SHENG = { 木: '亥', 火: '寅', 金: '巳', 水: '申', 土: '申' };
function stageOf(wx, zhi) {
  const k = (ZHI.indexOf(zhi) - ZHI.indexOf(CHANG_SHENG[wx]) + 12) % 12;
  return { 0: '長生', 4: '帝旺', 8: '墓', 9: '絕' }[k] || '';
}
const muOf = (wx) => ZHI[(ZHI.indexOf(CHANG_SHENG[wx]) + 8) % 12];

// 八宮：每宮八個卦，order 0～7
const PALACES = new Map();
const PALACE_SEQ = new Map();
for (const t of TRIGRAMS) {
  const pure = [...t.lines, ...t.lines];
  let cur = pure;
  const seq = [pure];
  for (let k = 0; k < 5; k += 1) {
    const at = k;
    cur = cur.map((v, i) => (i === at ? 1 - v : v));
    seq.push(cur);
  }
  const you = cur.map((v, i) => (i === 3 ? 1 - v : v));
  seq.push(you, [...t.lines, ...you.slice(3)]);
  seq.forEach((code, order) => PALACES.set(code.join(''), { name: t.name, wx: t.wx, order, pure }));
  PALACE_SEQ.set(t.name, seq);
}

/** 卦的所屬宮位、第幾世（測試與畫面用） */
export function palaceOf(lines) {
  return PALACES.get(lines.join(''));
}

// 這一卦在宮裡是怎麼變出來的（京房八宮的卦序規則）。畫面前一句已經講了第幾個、叫什麼卦，這裡只講怎麼變
const PALACE_HOW = [
  '上下兩個卦相同（八純卦），這一宮另外七個卦都是從它一爻一爻變出來的，世爻在上爻。',
  ...[1, 2, 3, 4, 5].map((n) => `本宮卦從初爻往上一爻一爻變，變到第 ${n} 爻就是這一卦，世爻就在第 ${n} 爻。`),
  '本宮卦變到第五爻以後，把第四爻變回來就是這一卦，世爻在四爻。',
  '遊魂卦的下卦整個變回本宮，就是這一卦，世爻在三爻。',
];
// 《增刪卜易·歸魂遊魂章》：「古以遊魂行千里」「古以歸魂不出疆」，野鶴補一句「須以用神爲主」——只當參考
const SOUL_NOTE = {
  6: '遊魂卦：古書說「遊魂行千里」——心思不定、常常改主意，想要長久的事不容易定下來；問出門會走得遠或一直換地方。《增刪卜易》提醒還是以用神為主，這只當參考。',
  7: '歸魂卦：古書說「歸魂不出疆」——事情走不遠、會回到原點，想外出或大變動容易卡住。《增刪卜易》提醒還是以用神為主，這只當參考。',
};

/**
 * 八宮資訊（京房）：屬哪一宮、宮的五行、這宮的八個卦依序是哪些、這一卦是第幾個、怎麼變出來的、世應在哪、遊魂歸魂的意思。
 * 六親都以宮的五行為「我」來配，所以宮的五行要講出來，使用者才看得懂六親怎麼來的。
 */
export function palaceInfo(lines) {
  const p = PALACES.get(lines.join(''));
  const [shi, ying] = SHI_YING[p.order];
  const seq = PALACE_SEQ.get(p.name).map((code, i) => ({ name: hexagramOf(code).name, orderName: ORDER_NAME[i], current: i === p.order }));
  const qinWx = ['父母', '兄弟', '子孫', '妻財', '官鬼'].map((qin) => ({ qin, wx: Object.keys(SHENG).find((w) => qinOf(p.wx, w) === qin) }));
  return { name: p.name, wx: p.wx, order: p.order, orderName: ORDER_NAME[p.order], shi, ying, seq, qinWx, how: PALACE_HOW[p.order], soul: SOUL_NOTE[p.order] || '' };
}

/** 六爻由初爻到上爻的地支 */
export function branchesOf(lines) {
  return [...NAJIA[trigramOf(lines.slice(0, 3)).name][0], ...NAJIA[trigramOf(lines.slice(3, 6)).name][1]];
}

/** 六親：以宮的五行為「我」 */
export function qinOf(palaceWx, wx) {
  if (wx === palaceWx) return '兄弟';
  if (SHENG[wx] === palaceWx) return '父母';
  if (SHENG[palaceWx] === wx) return '子孫';
  return KE[palaceWx] === wx ? '妻財' : '官鬼';
}

/** src 對 dst 的作用：生、扶（同五行）、剋、泄（dst 生 src）、耗（dst 剋 src） */
function rel(src, dst) {
  if (src === dst) return '扶';
  if (SHENG[src] === dst) return '生';
  if (KE[src] === dst) return '剋';
  return SHENG[dst] === src ? '泄' : '耗';
}

/** 月建對爻：臨月建、月生、月扶有力；月剋傷；月合「衰而逢合也有力」，合中帶剋還是剋。月沖（月破）另外處理 */
function monthEffect(zhi, wx, monthZhi) {
  if (zhi === monthZhi) return { v: 1, note: '臨月建' };
  const r = rel(ZHI_WX[monthZhi], wx);
  const he = HE[monthZhi] === zhi;
  if (r === '剋') return { v: -1, note: he ? '月合帶剋' : '月剋' };
  if (r === '生' || r === '扶') return { v: 1, note: `月${r}${he ? '、月合' : ''}` };
  return he ? { v: 1, note: '月合' } : { v: 0, note: '' };
}

/**
 * 日辰對爻：臨日建、日生、日扶、日合有力，日剋傷。
 * 靜爻逢日沖：月令有氣是「暗動」（被沖起來），沒氣是「日破」；動爻逢沖不散，沖中帶剋才傷。
 * 長生、帝旺要本爻月令有氣才論（金爻逢巳日：有氣論生、無氣論剋）；入墓、逢絕除非本爻有氣又得生扶，否則論傷。
 */
function dayEffect(zhi, wx, dayZhi, moving, monthHelps) {
  if (zhi === dayZhi) return { v: 1, note: '臨日建' };
  const r = rel(ZHI_WX[dayZhi], wx);
  if (CHONG[zhi] === dayZhi) {
    if (moving) return r === '剋' ? { v: -1, note: '日沖帶剋' } : { v: 0, note: '動爻逢日沖不散' };
    if (!monthHelps) return { v: -1, note: '日破（沒力的靜爻被日辰沖散）' };
    return r === '剋'
      ? { v: -1, anDong: true, note: '暗動（被日辰沖起），但沖中帶剋' }
      : { v: 1, anDong: true, note: '暗動（有力的靜爻被日辰沖起來）' };
  }
  const he = HE[dayZhi] === zhi;
  let base = { v: 0, note: he ? '日合' : '' };
  if (r === '剋') base = { v: -1, note: he ? '日合帶剋' : '日剋' };
  else if (r === '生' || r === '扶') base = { v: 1, note: `日${r}${he ? '、日合' : ''}` };
  else if (he) base = { v: 1, note: '日合' };
  const stage = stageOf(wx, dayZhi);
  if (stage === '長生' || stage === '帝旺') {
    if (base.v > 0) return { v: 1, note: `${base.note}、日辰${stage}` };
    if (monthHelps) return { v: 1, note: `日辰${stage}${base.v < 0 ? '（本爻有氣，論生不論剋）' : ''}` };
    return base;
  }
  if (stage === '墓') {
    if (base.v > 0 && monthHelps) return { v: 1, note: `${base.note}（逢墓但有氣，論生不論墓）` };
    return { v: -1, mu: true, note: `${base.v < 0 ? `${base.note}、` : ''}入日墓` };
  }
  if (stage === '絕' && !monthHelps) return { v: -1, note: `${base.v < 0 ? `${base.note}、` : ''}日絕` };
  return base;
}

const KONG_NOTE = {
  zhen: '旬空（真空：靜而無力，到底是空）',
  jia: '旬空（這一旬內還空著，出空的日子就有用）',
  dong: '旬空（動不為空，出空的日子就有用）',
  chongShi: '旬空但被日辰沖起（沖空則實，不算空）',
};

/** 旬空真假：旺不為空、動不為空、有日建或動爻生扶不為空，臨月建在旬內仍空；靜而無力才是真空 */
function kongOf(zhi, t, moving, rooted) {
  if (!t.kong.includes(zhi)) return '';
  if (CHONG[zhi] === t.dayZhi) return moving || rooted ? 'chongShi' : 'zhen';
  if (zhi === t.monthZhi) return 'jia';
  if (moving) return 'dong';
  return rooted ? 'jia' : 'zhen';
}

/**
 * 一爻的力量：先看月破，再把月建、日辰合起來看。
 * level：2 有力、1 一助一傷（相敵）、0 無力。月破的爻這個月內一律算無力。
 */
function judge(zhi, wx, t, { moving = false, support = [], harm = [], backKe = false } = {}) {
  const monthChong = CHONG[zhi] === t.monthZhi;
  const month = monthChong ? { v: 0, note: '' } : monthEffect(zhi, wx, t.monthZhi);
  const day = dayEffect(zhi, wx, t.dayZhi, moving, month.v > 0);
  // 臨日建的爻逢月沖不算破；但有動爻來剋、或自己化回頭剋，寡不敵眾，破還是破
  const po = monthChong && !(zhi === t.dayZhi && !harm.length && !backKe);
  let level = 0;
  let mix = '';
  const helped = month.v > 0 || day.v > 0;
  const hurt = month.v < 0 || day.v < 0;
  if (!po && helped && !hurt) level = 2;
  else if (!po && helped) {
    if (support.length && !harm.length) [level, mix] = [2, '日月一助一傷，得動爻相扶'];
    else if (harm.length && !support.length) [level, mix] = [0, '日月一助一傷，又被動爻剋'];
    else [level, mix] = [1, '日月一助一傷（相敵）'];
  }
  const rooted = helped || support.length > 0;
  const kong = kongOf(zhi, t, moving, rooted);
  let poNote = '';
  if (monthChong) {
    if (!po) poNote = '臨日建，逢月沖而不破';
    else if (moving) poNote = '月破（動爻不算真破，出月、逢合的日子可用）';
    else poNote = day.v > 0 || support.length ? '月破（有生扶，出月、逢合的日子可用）' : '月破（靜而無助，是真破）';
  }
  const notes = [
    `月令${seasonOf(t.monthZhi, wx)}`, month.note, poNote, day.note,
    support.length ? `動爻生扶（${support.join('、')}）` : '',
    harm.length ? `動爻剋制（${harm.join('、')}）` : '',
    mix, KONG_NOTE[kong] || '',
  ].filter(Boolean);
  return { level, po, kong, rooted, anDong: !!day.anDong, mu: !!day.mu, hurt: month.v < 0 || day.v < 0, notes };
}

/**
 * 動爻變出的爻：伏吟／反吟 → 化進／化退 → 回頭剋 → 回頭生（兼墓絕時看本爻有沒有氣）→ 化墓、化絕 → 化空。
 * 伏吟（變出同一個地支：原地打轉）、反吟（變出相沖的地支：反反覆覆）要兩個以上的爻一起動才會出現（金錢卦）。
 * 反吟常同時是回頭剋（午化子、卯化酉、巳化亥）：類型記反吟，回頭剋照樣在旺衰裡扣分、照樣不能去生剋別人。
 */
function changeOf(row, t) {
  const { zhi, wx } = row;
  const to = row.change.zhi;
  const toWx = ZHI_WX[to];
  const mu = muOf(wx) === to;
  const jue = stageOf(wx, to) === '絕';
  const backKe = KE[toWx] === wx;
  let type = '';
  if (to === zhi) type = '伏吟';
  else if (CHONG[zhi] === to) type = '反吟';
  else if (JIN[zhi] === to) type = '化進';
  else if (TUI[zhi] === to) type = '化退';
  else if (backKe) type = '回頭剋';
  else if (SHENG[toWx] === wx) type = (mu || jue) && !row.j.rooted ? (mu ? '化墓' : '化絕') : '回頭生';
  else if (mu) type = '化墓';
  else if (jue) type = '化絕';
  else if (t.kong.includes(to)) type = '化空';
  const TEXT = {
    伏吟: '伏吟：變了還是同一個地支，事情原地打轉、心裡鬱悶，想動動不了',
    反吟: `反吟：變出相沖的地支，事情反反覆覆、得而復失${backKe ? '；又是回頭剋，變化對這件事不利' : ''}`,
    化進: '化進神：往前推進，越來越好',
    化退: '化退神：會退縮、後勁不足',
    回頭剋: '回頭剋：變出來的反過來剋自己，變化對這件事不利',
    回頭生: '回頭生：變出來的反過來生自己，越變越好',
    化墓: '化墓：變化之後被困住，要等沖開',
    化絕: '化絕：變化之後沒有後勁',
    化空: '化空：變化落空，要等出空填實',
  };
  const extra = [
    type !== '化空' && t.kong.includes(to) ? '變出的爻旬空，出空才應' : '',
    CHONG[to] === t.monthZhi ? '變出的爻逢月破' : '',
  ].filter(Boolean);
  return { type, backKe, text: [TEXT[type] || '變化平順', ...extra].join('；') };
}

// 問家人、人際時問的是誰（jiehuo.js 的 WHOM；V2 第 1 輪 C1）。只放資料、只認表上自己的鍵：
// 「用變數查表再呼叫函式」會被程式碼掃描擋（unsafe-dynamic-method），whom 是 constructor 這類內建名字時也會叫到不該叫的
const BY_WHOM = {
  family: {
    elder: { qin: '父母', why: '問父母、長輩看父母爻' },
    child: { qin: '子孫', why: '問子女、晚輩看子孫爻' },
    sibling: { qin: '兄弟', why: '問兄弟姊妹看兄弟爻' },
  },
  people: {
    peer: { qin: '兄弟', why: '問同事、朋友看兄弟爻' },
    boss: { qin: '官鬼', why: '問上司、主管看官鬼爻（管你的人）' },
    rival: { qin: '兄弟', why: '問競爭對手看兄弟爻（和你爭同一樣東西的人）' },
  },
};
const byWhom = (table, whom, fallback) => ({ ...(Object.hasOwn(table, whom) ? table[whom] : fallback) });
// 另一半和問感情同一套：男生問妻看妻財、女生問夫看官鬼
const spouseOf = (g) => (g === '男' ? { qin: '妻財', why: '男生問另一半，看妻財爻' }
  : g === '女' ? { qin: '官鬼', why: '女生問另一半，看官鬼爻' }
    : { at: 'ying', why: '沒有填性別，用應爻代表另一半' });

// 沒選「問誰」（舊紀錄）照以前的取法；家人那句以前多寫「問子女改看子孫」，但畫面選不到、算的也不是，拿掉
const TARGET = {
  work: () => ({ qin: '官鬼', why: '問工作、職位看官鬼爻' }),
  money: () => ({ qin: '妻財', why: '問錢財看妻財爻' }),
  love: (g) => (g === '男' ? { qin: '妻財', why: '男生問感情，對方看妻財爻' }
    : g === '女' ? { qin: '官鬼', why: '女生問感情，對方看官鬼爻' }
      : { at: 'ying', why: '沒有填性別，用應爻代表對方' }),
  family: (g, whom) => (whom === 'spouse' ? spouseOf(g) : byWhom(BY_WHOM.family, whom, { qin: '父母', why: '問家裡、長輩看父母爻' })),
  people: (g, whom) => byWhom(BY_WHOM.people, whom, { qin: '兄弟', why: '問同事、朋友、競爭對手看兄弟爻' }),
  health: () => ({ at: 'shi', why: '自己問健康看世爻；官鬼是病，子孫是醫藥' }),
  study: () => ({ qin: '父母', why: '問考試、讀書看父母爻（文書）' }),
  decide: () => ({ at: 'shi', why: '問自己的決定看世爻' }),
  move: () => ({ qin: '父母', why: '問房子、住處看父母爻' }),
};

const lineName = (pos) => ['初', '二', '三', '四', '五', '上'][pos - 1];
const label = (r) => `${lineName(r.pos)}爻${r.qin}${r.zhi}${r.wx}`;

// 三合局：三個字湊齊、動起來，就合成一股同五行的力量（《增刪卜易·六合章》）
const SAN_HE = ['申子辰水', '亥卯未木', '寅午戌火', '巳酉丑金'].map((s) => ({ zhis: [...s.slice(0, 3)], wx: s[3], name: `${s.slice(0, 3)}${s[3]}局` }));
const ACTIVE_RANK = (r) => (r.moving ? 0 : r.j.anDong ? 1 : 2);

/**
 * 三合局（《增刪卜易·六合章》：成局有四種）：
 *   一、三個字都在卦裡而且都在動；二、兩個在動、一個安靜；
 *   三、內卦初爻、三爻都動，由這兩爻變出的爻補上第三個字；四、外卦四爻、上爻都動，同上（變會）。
 * 另外照書上的話補兩條：「一爻明動一爻暗動亦作兩爻動」；兩個字在動、差一個字，「虛一待用，待後時之月日可以填之」——
 * 所以當天的日辰或月建剛好是那個字，就算已經補上；不是的話記成「差一個字」，等那個字的日子（遠的事看月份）。
 * 成了局但有字旬空、月破，「待填實之日月成之」；有字入日墓，「待沖開之日成之」。
 * 取捨：錄文第一種寫「一爻動而合局」，但同一段把「虛一待用」錄成「虛三待用」，一、三互誤；第二種說「兩爻動一爻不動『亦』成合局」，
 * 表示第一種比它嚴，所以第一種是三爻都動——一爻動、兩爻靜不算成局（寧可少算，不把沒成的局說成成了）。
 * 變會只算書上寫的初三、四上兩種（窮舉 64 卦還有別的位置也湊得出來，書上沒寫就不算）。
 */
function sanHeOf(rows, t) {
  const active = (r) => r.moving || r.j.anDong;
  const out = [];
  for (const g of SAN_HE) {
    const lineOf = Object.fromEntries(g.zhis.map((z) => [z, rows.filter((r) => r.zhi === z).sort((a, b) => ACTIVE_RANK(a) - ACTIVE_RANK(b))[0] || null]));
    const present = g.zhis.filter((z) => lineOf[z]);
    const act = present.filter((z) => active(lineOf[z]));
    let members = null;
    let how = '';
    if (present.length === 3 && act.length >= 2) {
      members = g.zhis.map((z) => ({ zhi: z, row: lineOf[z], from: 'line' }));
      how = act.length === 3 ? '三個字都在動' : '兩個字在動、一個字安靜';
    } else {
      for (const [p, q, side] of [[1, 3, '內卦初爻、三爻'], [4, 6, '外卦四爻、上爻']]) {
        const a = rows[p - 1];
        const b = rows[q - 1];
        if (!a.moving || !b.moving || a.zhi === b.zhi || !g.zhis.includes(a.zhi) || !g.zhis.includes(b.zhi)) continue;
        const third = g.zhis.find((z) => z !== a.zhi && z !== b.zhi);
        const src = [a, b].find((r) => r.change.zhi === third);
        if (!src) continue;
        members = [{ zhi: a.zhi, row: a, from: 'line' }, { zhi: b.zhi, row: b, from: 'line' }, { zhi: third, row: src, from: 'change' }];
        how = `${side}都動，${lineName(src.pos)}爻變出${third}補上第三個字`;
        break;
      }
    }
    if (!members && act.length === 2 && present.length === 2) {
      const need = g.zhis.find((z) => !lineOf[z]);
      const pair = act.map((z) => lineOf[z]);
      const by = need === t.dayZhi ? '日辰' : need === t.monthZhi ? '月建' : '';
      if (!by) {
        out.push({ ...g, state: 'missing', need, rows: pair, how: `${act.join('、')}在動，差${need}` });
        continue;
      }
      members = [...pair.map((r) => ({ zhi: r.zhi, row: r, from: 'line' })), { zhi: need, row: null, from: by }];
      how = `${act.join('、')}在動，${by}是${need}，補上第三個字`;
    }
    if (!members) continue;
    // 局裡的字有空、破、墓：成局要等那一天
    const waits = [];
    for (const m of members) {
      if (m.from === 'line') {
        const { j } = m.row;
        if (j.po || (j.kong && j.kong !== 'chongShi')) waits.push({ zhis: [m.zhi], why: `${m.zhi}${j.po ? '月破' : '旬空'}，逢${m.zhi}日填實` });
        else if (j.mu) waits.push({ zhis: [CHONG[t.dayZhi]], why: `${m.zhi}入日墓，逢${CHONG[t.dayZhi]}日沖開墓庫` });
      } else if (m.from === 'change' && (t.kong.includes(m.zhi) || CHONG[m.zhi] === t.monthZhi)) {
        waits.push({ zhis: [m.zhi], why: `變出的${m.zhi}${t.kong.includes(m.zhi) ? '旬空' : '月破'}，逢${m.zhi}日填實` });
      }
    }
    const rowsIn = [...new Set(members.filter((m) => m.from === 'line').map((m) => m.row))];
    // 同一個字在卦裡出現兩次、兩爻都在動的，都算進局裡（都跟著局走）
    for (const r of rows) if (!rowsIn.includes(r) && g.zhis.includes(r.zhi) && active(r)) rowsIn.push(r);
    out.push({ ...g, state: waits.length ? 'pending' : 'formed', how, members, rows: rowsIn, waits });
  }
  return out;
}

/**
 * 誰能去生剋別人（都照《增刪卜易》）：
 * ・成了局的字合成一股：對局外的爻用局的五行生剋，局裡各爻原本對局外的生剋不算
 *   （千金賦章：用爻臨巳，亥水動來剋，「若得卯木同動，亥卯未合成木局，反來生火」——貪合忘剋）。
 *   局裡的爻彼此照舊（身命章卦例：「世爻子水是申子辰三合水局…動爻辰土又克」）。
 * ・貪生忘剋：動爻生著另一個動爻或一個局，就不去剋別人（千金賦章：「申金貪水之生，不來克木」）。
 * ・休囚的動爻被別的動爻或局剋住，生剋不了別人（元神忌神衰旺章：元神「動而休囚又被傷克」、忌神「動休囚被日、月動爻克」，
 *   都是「雖有如無」）。先定下沒人剋得到的，再一層層推：甲剋乙、乙剋丙，乙被剋倒了，丙就沒事。
 * 休囚用第一輪的月建日辰判斷（level 0＝月日都沒幫它）；月日一助一傷（level 1）的爻被剋又沒有動爻生扶，
 * 第二輪旺衰會變成無力，所以也算剋倒。月日都幫它（level 2）的剋不倒；化回頭生、成局的中心字也剋不倒
 * （書上「化回頭生」是元神有用、「休囚動而被傷」是元神無用，兩條撞在一起沒講，這裡取有用）。
 */
function actingForces(base, formed) {
  const juOf = new Map(formed.flatMap((L) => L.rows.map((r) => [r, L])));
  const movers = base.map((r) => ({ label: label(r), wx: r.wx, row: r, inJu: juOf.get(r) || null }));
  const jus = formed.map((L) => ({ label: L.name, wx: L.wx, ju: L }));
  const all = [...movers, ...jus];
  const applies = (f, target) => {
    if (f.ju) return !(target && f.ju.rows.includes(target));
    if (f.row === target) return false;
    return f.inJu ? Boolean(target) && f.inJu.rows.includes(target) : true;
  };
  // 貪生忘剋對動爻和局一樣：生著另一股生得到的力量就不去剋別人。
  // 生局要自己沒有被別的局合走；生動爻要生得到它（局裡的爻只對同局的爻照舊）
  const reach = (f, g) => (g.ju ? !f.inJu : applies(f, g.row));
  for (const f of all) {
    f.feeds = all.filter((g) => g !== f && SHENG[f.wx] === g.wx && reach(f, g)).map((g) => g.label);
    f.greedy = f.feeds.length > 0;
  }
  const state = new Map();
  const live = (f) => f.ju || state.get(f) === 'in';
  const attackers = (m) => all.filter((f) => f !== m && applies(f, m.row) && KE[f.wx] === m.wx && !f.greedy);
  // 一助一傷的爻有動爻生扶就撐得住（和第二輪 judge 的規則一樣，畫面上那一爻的旺衰才不會和這裡說的打架）
  const helpers = (m) => all.filter((f) => f !== m && applies(f, m.row) && (SHENG[f.wx] === m.wx || f.wx === m.wx));
  const selfHelp = (m) => (m.row.change && SHENG[m.row.change.wx] === m.wx) || (m.inJu && m.inJu.wx === m.wx);
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of movers) {
      if (state.has(m)) continue;
      const att = attackers(m);
      const { level } = m.row.j;
      const help = helpers(m);
      // 化回頭生、或是成局的中心字，自己就有靠山（《增刪卜易》把「化回頭生」列在元神有用的條件裡）
      const self = selfHelp(m);
      const propped = self || (level === 1 && help.some(live));
      const fallen = !self && (level === 0 || (level === 1 && help.every((f) => state.get(f) === 'out')));
      if (level === 2 || propped || att.every((f) => state.get(f) === 'out')) state.set(m, 'in');
      else if (fallen && att.some(live)) {
        state.set(m, 'out');
        m.downBy = att.filter(live).map((f) => f.label);
      } else continue;
      changed = true;
    }
  }
  // 互相剋成一圈（要五行都在動）判不出先後的，照舊算有力
  return { effective: all.filter((f) => f.ju || state.get(f) !== 'out'), down: movers.filter((m) => state.get(m) === 'out'), applies, juOf };
}

/**
 * 用神多現時的取捨（《卜筮正宗》《增刪卜易·兩現章》）：持世 → 臨月日 → 旺衰 → 動靜 → 沒有空破。
 * 空破的那一個不搶主用，但它出空、填實的日子另外是應期。
 */
function pickYong(cands, t) {
  const key = (r) => [
    r.shi ? 0 : 1,
    r.zhi === t.monthZhi || r.zhi === t.dayZhi ? 0 : 1,
    2 - r.j.level,
    r.moving ? 0 : r.j.anDong ? 1 : 2,
    r.j.po || (r.j.kong && r.j.kong !== 'chongShi') ? 1 : 0,
    r.pos,
  ];
  return [...cands].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i += 1) if (ka[i] !== kb[i]) return ka[i] - kb[i];
    return 0;
  });
}

function dateText({ y, m, d }, i) {
  if (i === 0) return '今天';
  return `${m}/${d}（${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
}

/**
 * 接下來 days 天內，每個條件最先符合的兩天。first＝1：23 點以後起卦，日辰已經是隔天（晚子時，和時間起卦、梅花應期同一套），
 * 從隔天開始找——以前 12/1 23:30 起卦（日辰庚戌）還把當天的酉日列成「今天」，那一天只剩半小時、日辰也已經換了
 */
function datesFor(conds, start, days = 30, first = 0) {
  const list = [];
  for (let i = first; i <= days + first; i += 1) {
    const day = addDays(start, i);
    list.push({ ...day, i, zhi: Solar.fromYmd(day.y, day.m, day.d).getLunar().getDayZhi() });
  }
  return conds.map((c) => {
    const hit = list.filter((x) => c.zhis.includes(x.zhi) && (!c.after || x.i >= c.after)).slice(0, 2);
    return { ...c, dates: hit.map((x) => ({ y: x.y, m: x.m, d: x.d, zhi: x.zhi, label: dateText(x, x.i) })) };
  });
}

/**
 * 應期（《增刪卜易·各門類應期總注》：旬空最愛填沖、月破喜填合、入墓喜沖開、合住待沖、
 * 動而逢值逢合、靜而逢值逢沖、太旺逢墓逢沖、衰弱遇生旺）。先看用神的「病」，病在就應在去病的日子。
 */
function timingOf(y, t, nextJieAfter) {
  const x = y.zhi;
  const out = [];
  const add = (kind, zhis, why, after = 0) => out.push({ kind, zhis: [...new Set(zhis)], why, after });
  if (y.source === 'fu') {
    add('key', [x, CHONG[y.fei.zhi]], `用神伏藏：等它出現（${x}日）或沖開上面的飛神（${CHONG[y.fei.zhi]}日）`);
    return out;
  }
  const j = y.j;
  if (j.kong === 'zhen') add('key', [x, CHONG[x]], `用神真空：逢${x}日填實或${CHONG[x]}日沖空，才有轉機`);
  else if (j.kong === 'jia' || j.kong === 'dong') add('key', [x, CHONG[x]], `用神旬空：出空（${x}日）或沖空（${CHONG[x]}日）的時候應`);
  else if (j.kong === 'chongShi') add('key', [HE[x]], `用神被日辰沖起：逢${HE[x]}日合住的時候應`);
  if (j.po) add('key', [x, HE[x]], `用神月破，這個月使不上力；下個節氣以後，逢${x}日填實或${HE[x]}日相合的時候應`, nextJieAfter);
  if (j.mu || (y.change && y.change.type === '化墓')) {
    const opener = CHONG[muOf(y.wx)];
    add('key', [opener], `用神入墓：逢${opener}日沖開墓庫的時候應`);
  }
  const heMonth = HE[t.monthZhi] === x;
  const heDay = HE[t.dayZhi] === x;
  if ((heMonth || heDay) && CHONG[x] !== t.dayZhi) {
    add('key', heMonth ? [CHONG[x], CHONG[t.monthZhi]] : [CHONG[x]], `用神被${heMonth ? '月建' : '日辰'}合住：逢${heMonth ? `${CHONG[x]}或${CHONG[t.monthZhi]}` : CHONG[x]}日沖開的時候應`);
  }
  const sick = out.length > 0;
  const changed = y.change ? y.change.zhi : '';
  if (y.moving && y.change.type === '化退') {
    add('bad', [changed, CHONG[changed]], `用神化退：逢${changed}日或${CHONG[changed]}日容易退縮，重要的事避開`);
  } else if (!sick && y.moving) {
    add('key', [x, HE[x]], `用神發動：逢${x}日（值日）或${HE[x]}日（相合）的時候應`);
  } else if (!sick && j.anDong) {
    add('key', [HE[x]], `用神暗動：逢${HE[x]}日相合的時候應`);
  } else if (!sick && j.level > 0) {
    const tooStrong = j.level === 2 && (ZHI_WX[t.monthZhi] === y.wx || ZHI_WX[t.dayZhi] === y.wx);
    if (tooStrong) add('key', [muOf(y.wx), CHONG[x]], `用神太旺：逢${muOf(y.wx)}日（入墓）或${CHONG[x]}日（逢沖）的時候應`);
    else add('key', [x, CHONG[x]], `用神安靜：逢${x}日（值日）或${CHONG[x]}日（逢沖）的時候應`);
  }
  if (j.level === 0 && !j.po && j.kong !== 'zhen') {
    const yuan = Object.keys(SHENG).find((w) => SHENG[w] === y.wx);
    add('good', [...WX_ZHI[yuan], ...WX_ZHI[y.wx]], `用神偏弱：遇到${yuan}、${y.wx}的日子（${WX_ZHI[yuan]}${WX_ZHI[y.wx]}日）比較有轉機`);
  }
  for (const a of new Set(y.harmWx || [])) {
    if (j.level === 0) {
      const feed = Object.keys(SHENG).find((w) => SHENG[w] === a);
      add('bad', [...WX_ZHI[a], ...WX_ZHI[feed]], `用神沒力又被${a}剋：逢${WX_ZHI[a]}${WX_ZHI[feed]}日要多小心`);
    } else {
      const breaker = Object.keys(KE).find((w) => KE[w] === a);
      add('good', [...WX_ZHI[breaker]], `用神被${a}剋但有力：逢${WX_ZHI[breaker]}日剋去剋神就順`);
    }
  }
  return out;
}

const SHI_YING_NOTE = {
  生: '應爻生世爻：對方或環境對你有利，願意配合。',
  扶: '世應比和：雙方立場接近，好談。',
  剋: '應爻剋世爻：對方或環境對你不利，要多防一手。',
  泄: '世爻生應爻：你付出比較多，對方受益。',
  耗: '世爻剋應爻：你比較能主導。',
};

/**
 * @param {object} cast castHexagram / castByTime / castByNumbers 的結果（lines 由下往上、moving 1～6）
 * @param {{when:{y,m,d,h,mi}, topic:string, gender?:'男'|'女'|null, whom?:string|null}} opts when 是起卦的台灣時間；
 *   gender 是問事的人的性別（不是頁首選的人）；whom 是家人、人際問的是誰（jiehuo.js 的 WHOM）
 */
export function analyzeLiuyao(cast, { when, topic, gender = null, whom = null }) {
  const lunar = Solar.fromYmdHms(when.y, when.m, when.d, when.h ?? 12, when.mi ?? 0, 0).getLunar();
  // 日辰以子時（23 點）換日，和梅花時間起卦的時辰一致
  const t = { monthZhi: lunar.getMonthZhiExact(), dayGan: lunar.getDayGanExact(), dayZhi: lunar.getDayZhiExact(), kong: lunar.getDayXunKongExact() };
  const palace = PALACES.get(cast.lines.join(''));
  const [shiPos, yingPos] = SHI_YING[palace.order];
  const zhis = branchesOf(cast.lines);
  // 梅花起卦只有一個動爻（moving）；金錢卦是零到六個（movingLines）
  const movingSet = new Set(cast.movingLines || [cast.moving]);
  const changedLines = flipLines(cast.lines, movingSet);
  const bianZhis = branchesOf(changedLines);
  const start = SHEN_START[t.dayGan];

  // 第一輪：每一爻自己的月日（先知道誰暗動，才知道誰能去生剋別人）
  const rows = zhis.map((zhi, i) => {
    const pos = i + 1;
    const wx = ZHI_WX[zhi];
    const moving = movingSet.has(pos);
    const row = {
      pos, zhi, wx, yang: cast.lines[i] === 1, moving, qin: qinOf(palace.wx, wx), shen: SHEN[(start + i) % 6],
      shi: pos === shiPos, ying: pos === yingPos,
    };
    row.j = judge(zhi, wx, t, { moving });
    if (moving) {
      row.change = { zhi: bianZhis[i], wx: ZHI_WX[bianZhis[i]], qin: qinOf(palace.wx, ZHI_WX[bianZhis[i]]) };
      Object.assign(row.change, changeOf(row, t));
    }
    return row;
  });
  // 能生剋別人的只有明動、暗動的爻（《增刪卜易》元神忌神衰旺章）：月破、化回頭剋的沒有力；
  // 本身無力又被月日剋、或化退、化墓、化絕、變出的爻逢月破的，也生剋不了別人
  const base = rows.filter((r) => {
    if (!(r.moving || r.j.anDong) || r.j.po) return false;
    if (r.change && r.change.backKe) return false;
    if (r.j.level > 0) return true;
    return !(r.j.hurt || (r.change && (['化退', '化墓', '化絕'].includes(r.change.type) || CHONG[r.change.zhi] === t.monthZhi)));
  });
  // 三合局看的是字齊不齊、動不動（不論強弱），用第一輪的結果判斷；成了局再決定誰去生剋誰
  const ju = sanHeOf(rows, t);
  const { effective, down, applies, juOf } = actingForces(base, ju.filter((L) => L.state === 'formed'));
  for (const r of rows) {
    const reaching = effective.filter((f) => applies(f, r));
    const support = reaching.filter((f) => SHENG[f.wx] === r.wx || f.wx === r.wx).map((f) => f.label);
    const harm = reaching.filter((f) => KE[f.wx] === r.wx && !f.greedy);
    // 局裡和局同五行的字（子、卯、午、酉）是局的中心，局的力量集中在它身上
    const L = juOf.get(r);
    if (L && L.wx === r.wx) support.push(`${L.name}成局`);
    r.harmWx = harm.map((f) => f.wx);
    const harmNames = harm.map((f) => f.label);
    let backKe = false;
    if (r.change) {
      if (SHENG[r.change.wx] === r.wx) support.push('變爻回頭生');
      if (KE[r.change.wx] === r.wx) {
        harmNames.push('變爻回頭剋');
        r.harmWx.push(r.change.wx);
        backKe = true;
      }
    }
    r.j = judge(r.zhi, r.wx, t, { moving: r.moving, support, harm: harmNames, backKe });
    if (r.change) Object.assign(r.change, changeOf(r, t));
  }

  // 取用神
  const target = (TARGET[topic] || TARGET.decide)(gender, whom);
  let yong;
  let pickNote = '';
  if (target.at) {
    yong = rows[(target.at === 'shi' ? shiPos : yingPos) - 1];
  } else {
    const cands = rows.filter((r) => r.qin === target.qin);
    if (cands.length) {
      const sorted = pickYong(cands, t);
      yong = sorted[0];
      if (sorted.length > 1) pickNote = `${target.qin}出現 ${sorted.length} 次，取${lineName(yong.pos)}爻（依序看：持世、臨月日、旺衰、動靜、有沒有空破）。`;
    } else {
      const mover = rows.find((r) => r.moving && r.change.qin === target.qin);
      if (mover) {
        // 本卦沒有用神但動爻變出來（「用神不出現，查變爻有不必尋伏神」）
        const j = judge(mover.change.zhi, mover.change.wx, t, { moving: true });
        yong = { source: 'changed', pos: mover.pos, zhi: mover.change.zhi, wx: mover.change.wx, qin: target.qin, moving: false, j, harmWx: [] };
        pickNote = `本卦沒有${target.qin}，由${lineName(mover.pos)}爻變出${mover.change.zhi}${mover.change.wx}：要等事情起變化才看得到。`;
      } else {
        // 伏神：到本宮卦找同一個六親，伏在同位置的爻（飛神）下面
        const pureZhis = branchesOf(palace.pure);
        const i = pureZhis.findIndex((z) => qinOf(palace.wx, ZHI_WX[z]) === target.qin);
        const fei = rows[i];
        const zhi = pureZhis[i];
        const wx = ZHI_WX[zhi];
        const j = judge(zhi, wx, t);
        const r = rel(fei.wx, wx);
        const FEI = {
          生: '飛神生伏神：伏神得生，容易出現', 扶: '飛伏比和', 剋: '飛神剋伏神：伏神被壓住，不容易出現',
          泄: '伏神生飛神：自己洩氣', 耗: '伏神剋飛神：有力的話能自己衝出來',
        };
        const hard = j.level === 0 || r === '剋' || j.po || j.kong === 'zhen';
        yong = { source: 'fu', pos: fei.pos, zhi, wx, qin: target.qin, moving: false, j, fei, hard, harmWx: [] };
        pickNote = `本卦沒有${target.qin}，伏在${lineName(fei.pos)}爻（飛神${fei.qin}${fei.zhi}${fei.wx}）下面：${FEI[r]}。${hard ? '伏而難出，事情一時看不到。' : '伏神有力，等它出現就有消息。'}`;
      }
    }
  }

  // 原神（生用神）、忌神（剋用神）、仇神（生忌神、剋原神＝用神所剋的五行；《增刪卜易》用神元神忌神仇神章）
  const yuanWx = Object.keys(SHENG).find((w) => SHENG[w] === yong.wx);
  const jiWx = Object.keys(KE).find((w) => KE[w] === yong.wx);
  const chouWx = KE[yong.wx];
  const yongRow = yong.source ? null : yong;
  const near = effective.filter((f) => applies(f, yongRow));
  const names = (list) => list.map((f) => f.label).join('、');
  const yuanM = near.filter((f) => !f.ju && f.wx === yuanWx);
  const jiM = near.filter((f) => !f.ju && f.wx === jiWx);
  // 仇神不直接生剋用神，動爻或成局都只是透過忌神、原神起作用，所以兩種一起看
  const chouM = near.filter((f) => f.wx === chouWx);
  const jiHit = jiM.filter((f) => !f.greedy);
  const jiBusy = jiM.filter((f) => f.greedy);
  const downNear = down.filter((m) => applies(m, yongRow));
  const yuanDown = downNear.filter((m) => m.wx === yuanWx);
  const godNotes = [];
  if (yuanM.length) godNotes.push({ tone: 'good', text: `原神發動（${names(yuanM)}）：生助用神，是助力。` });
  for (const m of yuanDown) godNotes.push({ tone: 'bad', text: `原神（${m.label}）動了，但力量不夠又被${m.downBy.join('、')}剋住，生不了用神（古書說「雖有如無」）。` });
  for (const m of downNear.filter((x) => x.wx === jiWx)) godNotes.push({ tone: 'good', text: `忌神（${m.label}）動了，但力量不夠又被${m.downBy.join('、')}剋住，剋不了用神。` });
  if (jiBusy.length) {
    godNotes.push(chouM.length && yuanM.length
      ? { tone: 'good', text: `仇神（${names(chouM)}）、忌神（${names(jiBusy)}）、原神一起動：仇神生忌神、忌神生原神、原神生用神，一路接續相生，反而是助力。` }
      : { tone: 'info', text: `忌神也動（${names(jiBusy)}），但忌神生原神、原神生用神，反而有救（貪生忘剋）。` });
  }
  if (jiHit.length) {
    godNotes.push({ tone: 'bad', text: `忌神發動（${names(jiHit)}）：剋用神，是阻力。` });
    if (chouM.length) godNotes.push({ tone: 'bad', text: `仇神也動（${names(chouM)}）：仇神生忌神，忌神剋得更重（《增刪卜易》把「忌神與仇神同動」列為最凶的忌神）。` });
  }
  // 忌神、原神都沒動時仇神碰不到用神，不另外講（只在下面的四神清單列出來）
  if (chouM.length && !jiM.length && (yuanM.length || yuanDown.length)) {
    let hit = '上面那個原神就是被它剋住的';
    if (yuanM.length) hit = yuanDown.length ? '有的原神被它剋住，但還有撐得住的原神照樣能生用神' : '原神撐得住，照樣能生用神';
    godNotes.push({ tone: 'info', text: `仇神發動（${names(chouM)}）：仇神會生忌神、剋原神；${hit}。` });
  }

  // 問健康另外看病（官鬼）和醫藥（子孫）有沒有動
  if (topic === 'health') {
    const acting = effective.filter((f) => !f.ju);
    const ill = acting.filter((f) => f.row.qin === '官鬼');
    const cure = acting.filter((f) => f.row.qin === '子孫');
    if (ill.length) godNotes.push({ tone: 'bad', text: `官鬼（病）發動（${names(ill)}）：身體狀況有變化，該看醫生就去。` });
    if (cure.length) godNotes.push({ tone: 'good', text: `子孫（醫藥）發動（${names(cure)}）：治療、調養會有效果。` });
  }

  // 三合局對用神、對世爻的作用（《增刪卜易·六合章》：局生用神、局即用神為吉；「必要世爻在局者為美，若不在局內，局生世爻為吉，局克世爻為凶」）
  const shiRow = rows[shiPos - 1];
  const yingRow = rows[yingPos - 1];
  // 成了局的才有 feeds（貪生）；還沒成的局照成局後的樣子說
  const feedsOf = (L) => (effective.find((f) => f.ju === L) || { feeds: [] }).feeds;
  const juEffect = (L) => {
    const inside = yongRow && L.rows.includes(yongRow);
    if (L.wx === yong.wx) {
      if (!inside) return { tone: 'good', tag: '局扶用神', text: '和用神同五行，幫用神壯聲勢' };
      return yong.j.level > 0 ? { tone: 'good', tag: '用神成局', text: '用神就在局裡，力量集中' }
        : { tone: 'info', tag: '', text: '用神雖然在局裡，但本身沒力，局也撐不起來（古書說「用若失陷無益」）' };
    }
    if (inside) return { tone: 'info', tag: '', text: '用神被合進這個局，事情和別的因素綁在一起，想單獨抽身不容易' };
    if (SHENG[L.wx] === yong.wx) return { tone: 'good', tag: '原神成局', text: '局生用神，是很大的助力' };
    if (KE[L.wx] === yong.wx) {
      const feeds = feedsOf(L);
      return feeds.length ? { tone: 'info', tag: '', text: `局本來剋用神，但它忙著生${feeds.join('、')}，不來剋用神（貪生忘剋）` }
        : { tone: 'bad', tag: '忌神成局', text: '局剋用神，阻力成群結隊' };
    }
    if (L.wx === chouWx) return { tone: 'info', tag: '', text: '這是仇神的五行（生忌神、剋原神），不直接生剋用神' };
    return { tone: 'info', tag: '', text: '用神去生這個局，對用神本身影響不大' };
  };
  const shiEffect = (L) => {
    if (yongRow === shiRow) return null;
    if (L.rows.includes(shiRow)) return { tone: 'good', tag: '世爻在局', text: '世爻也在局裡，這股力量站在你這邊' };
    if (SHENG[L.wx] === shiRow.wx || L.wx === shiRow.wx) return { tone: 'good', tag: '局生世爻', text: '局生扶世爻，對你有利' };
    if (KE[L.wx] === shiRow.wx && !feedsOf(L).length) return { tone: 'bad', tag: '局剋世爻', text: '局剋世爻，對你不利' };
    return null;
  };
  const juGood = [];
  const juBad = [];
  const juTiming = [];
  const sanHe = ju.map((L) => {
    const eff = juEffect(L);
    const shi = shiEffect(L);
    const tail = `${eff.text}${shi ? `；${shi.text}` : ''}`;
    if (L.state === 'formed') {
      for (const x of [eff, shi]) if (x && x.tag) (x.tone === 'good' ? juGood : juBad).push(x.tag);
      const tones = new Set([eff, shi].filter(Boolean).map((x) => x.tone));
      // 一吉一凶（例如局生用神但剋世爻）標中性，讓文字自己講清楚
      const tone = tones.has('bad') && tones.has('good') ? 'info' : tones.has('bad') ? 'bad' : tones.has('good') ? 'good' : 'info';
      // 忌神在動卻沒算阻力，要講出原因。不算的兩種：用神也在同一局（局裡照舊相剋）；
      // 局本身就是忌神的五行（忌神的力量併進局一起剋，上面 eff 已經講了，再說「不剋了」會自相矛盾）
      const absorbed = (yongRow && L.rows.includes(yongRow)) || L.wx === jiWx ? [] : L.rows.filter((r) => r.wx === jiWx && base.includes(r));
      const why = absorbed.length ? `；局裡的${absorbed.map(label).join('、')}本來會剋用神，合進局就不剋了（古書叫「貪合忘剋」）` : '';
      return { name: L.name, state: L.state, tone, text: `${L.name}（${L.how}）：${tail}${why}。` };
    }
    // 還沒成的局，成了也碰不到用神和世爻的就不講（真實擲錢約兩成的卦有局，全講太吵）
    if (eff.tone === 'info' && !shi && !(yongRow && L.rows.includes(yongRow))) return null;
    let text = `${L.name}差${L.need}（${L.how}）：逢${L.need}日（遠的事看${L.need}月）補上才成局，古書叫「虛一待用」`;
    let due = { zhis: [L.need], why: `${L.name}差${L.need}，逢${L.need}日補上就成了` };
    if (L.state === 'pending') {
      const one = L.waits.length === 1;
      text = `${L.name}（${L.how}）：${L.waits.map((w) => w.why).join('；')}，${one ? '那天' : '這幾個都等到了'}才成局`;
      // 要等兩件事都發生的，排不出單一個日子，只講不排應期
      due = one ? { zhis: L.waits[0].zhis, why: `${L.waits[0].why}，${L.name}就成了` } : null;
    }
    if (eff.tone !== 'info' && due) juTiming.push({ kind: eff.tone, zhis: due.zhis, why: `${due.why}：${eff.text}`, after: 0 });
    return { name: L.name, state: L.state, tone: 'info', text: `${text}；到時${tail}。` };
  }).filter(Boolean);

  const bad = [
    yong.j.po ? '月破' : '',
    yong.j.kong === 'zhen' ? '真空' : '',
    yong.change && ['回頭剋', '化退', '化墓', '化絕', '伏吟', '反吟'].includes(yong.change.type) ? yong.change.type : '',
    yong.j.mu ? '入日墓' : '',
    jiHit.length ? '忌神發動' : '',
    jiHit.length && chouM.length ? '仇神助忌神' : '',
    ...juBad,
    yong.hard ? '伏藏難出' : '',
  ].filter(Boolean);
  const good = [
    yong.change && ['回頭生', '化進'].includes(yong.change.type) ? yong.change.type : '',
    yuanM.length ? '原神發動' : '',
    ...juGood,
  ].filter(Boolean);
  let tone = 'mid';
  if (!bad.length && (yong.j.level === 2 || (yong.j.level === 1 && good.length))) tone = 'good';
  else if (yong.j.level === 0 && bad.length) tone = 'care';
  const LEVEL = ['無力', '一助一傷', '有力'];
  let verdict = '用神一助一傷：事情可以成，但要等時機或補強弱點。';
  if (tone === 'good') verdict = '用神有力、沒有受傷：這件事有底氣，照計畫推進。';
  else if (tone === 'care') verdict = `用神沒力又受傷（${bad.join('、')}）：短期不容易如願，先保守，等應期再動。`;
  else if (bad.length) verdict = `用神${LEVEL[yong.j.level]}，又有${bad.join('、')}的問題：做得成，要先處理卡住的地方。`;
  else if (yong.j.level === 0) verdict = '用神偏弱，但沒有受傷：力道還不夠，等生旺的日子（看下面的轉機）再推進。';

  const pairs = [0, 1, 2].map((i) => [zhis[i], zhis[i + 3]]);
  let shape = '';
  if (pairs.every(([a, b]) => CHONG[a] === b)) shape = '六沖卦：事情容易散、變動快，談的事難持久（煩惱、病痛逢沖反而容易散）。';
  else if (pairs.every(([a, b]) => HE[a] === b)) shape = '六合卦：事情容易聚合、談得攏（想抽身就不容易）。';

  const castDate = { y: when.y, m: when.m, d: when.d };
  const nextJie = lunar.getNextJie(true).getSolar();
  const jieAfter = Math.round((Date.UTC(nextJie.getYear(), nextJie.getMonth() - 1, nextJie.getDay()) - Date.UTC(when.y, when.m - 1, when.d)) / 86400000);
  const timing = datesFor([...timingOf(yong, t, jieAfter), ...juTiming], castDate, 30, when.h === 23 ? 1 : 0);
  const godOf = (role, wx, why) => ({
    role, wx, why, qin: qinOf(palace.wx, wx),
    acting: near.filter((f) => f.wx === wx).map((f) => f.label),
    down: downNear.filter((m) => m.wx === wx).map((m) => m.label),
  });

  return {
    palace: palaceInfo(cast.lines),
    monthZhi: t.monthZhi,
    day: `${t.dayGan}${t.dayZhi}`,
    kong: t.kong,
    rows,
    target: { ...target, label: target.qin || (target.at === 'shi' ? '世爻' : '應爻') },
    yong: { ...yong, level: LEVEL[yong.j.level] },
    pickNote,
    godNotes,
    gods: [godOf('原神', yuanWx, '生用神'), godOf('忌神', jiWx, '剋用神'), godOf('仇神', chouWx, '生忌神、剋原神')],
    sanHe,
    shiYing: SHI_YING_NOTE[rel(yingRow.wx, shiRow.wx)],
    shape,
    tone,
    verdict,
    bad,
    good,
    timing,
  };
}
