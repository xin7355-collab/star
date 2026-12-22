// 梅花易數起卦與解卦（解惑用）。
//
// ・時間起卦（《梅花易數》的通行作法）：農曆年支數＋月＋日 → 除 8 取上卦；再加時支數 → 除 8 取下卦；
//   總數除 6 取動爻（餘 0 當 8、當 6）。年支、時支：子 1、丑 2……亥 12。
// ・數字起卦：第一個數取上卦、第二個數取下卦、第三個數取動爻（三數起卦法，台灣常見）。
// ・本卦看現況、互卦看過程、變卦看結果；動爻所在的卦是「用」（事情），另一卦是「體」（你自己）。
// ・吉凶不只看體用：用卦、體互、用互、變卦四個階段各自對體卦的生剋，依《梅花易數》體用諸訣的先後判斷
//   （互變俱生→吉、互變俱剋→凶、剋多無生氣→凶、先吉後凶／先凶後吉、其餘看用變），體卦旺衰與體黨用黨只論輕重。
//   判斷順序參考 taibu packages/core（MIT，見 NOTICE.md）；「無生氣」改成至少兩個剋體才算——
//   古書牡丹占「剋體之卦多矣」、老人占「俱是剋體」都是多個剋，只有一個剋就判凶會把天澤履這類卦誤判。
// ・乾為天、坤為地六爻全同，互卦還是自己，古法改取變卦的互卦。
// 驗算：書中「觀梅占」辰年十二月十七日申時得澤火革初爻動、互天風姤、變澤山咸，用離火剋體兌金，
//   但變出艮土生體（「幸變艮土，兌金得生」），先凶後吉——女子傷股而不至凶危，和本程式一致（見測試）。
// ・外應起卦（castByOmen）與應期（timingOf）照《梅花易數》卷一、卷三原文，規則與出處寫在各自的函式上方。

import { Solar } from '../../vendor/lunar.js';
import { LINE_POSITION, RELATION, OUTCOME, STAGE_EFFECT, JUDGEMENT, SEASON_NOTE } from './iching-texts.js';
import { hexagram, linesOf, hexagramOf, flipLines, mutualOf, oppositeOf, reversedOf, TRIGRAMS } from './iching-hexagram.js';

const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
// 月支的五行（月令）：寅卯木、巳午火、申酉金、亥子水、辰戌丑未土
const MONTH_WX = { 寅: '木', 卯: '木', 巳: '火', 午: '火', 申: '金', 酉: '金', 亥: '水', 子: '水', 辰: '土', 戌: '土', 丑: '土', 未: '土' };

const mod = (n, m) => ((n % m) + m) % m || m;

/** 五行生剋：a 對 b 的關係，從「用」看「體」 */
function relation(yong, ti) {
  if (yong === ti) return '比和';
  if (SHENG[yong] === ti) return '用生體';
  if (SHENG[ti] === yong) return '體生用';
  return KE[ti] === yong ? '體剋用' : '用剋體';
}

// 對體卦有利：生體、比和、體剋用（我能制事）；不利：體生用（耗）、用剋體
const FAVORABLE = new Set(['用生體', '比和', '體剋用']);

/** 月令旺相休囚死：當令者旺、令生者相、生令者休、剋令者囚、令剋者死 */
export function seasonOf(monthZhi, wx) {
  const m = MONTH_WX[monthZhi];
  if (wx === m) return '旺';
  if (SHENG[m] === wx) return '相';
  if (SHENG[wx] === m) return '休';
  return KE[wx] === m ? '囚' : '死';
}

/**
 * 總斷的先後（不計分，先成立的先算）：
 * 1. 「用不生體，互變生之而吉」：互卦有生體、變卦也生體 → 吉；「互變俱剋之而凶」：互卦有剋體、變卦也剋體 → 凶。
 * 2. 剋體的卦至少兩個、又沒有生體的卦（無生氣）→ 凶。比和、體剋用不算生氣。
 * 3. 「用吉變凶者，先吉後凶；用凶變吉者，先凶後吉」；用、變同吉或同凶就照著論。
 */
function judge(stages) {
  const [use, tiHu, yongHu, bian] = stages;
  const mutual = [tiHu, yongHu];
  const has = (list, rel) => list.some((s) => s.relation === rel);
  if (has(mutual, '用生體') && bian.relation === '用生體') return 'huBianSheng';
  if (has(mutual, '用剋體') && bian.relation === '用剋體') return 'huBianKe';
  if (stages.filter((s) => s.relation === '用剋體').length >= 2 && !has(stages, '用生體')) return 'lifeless';
  if (use.good !== bian.good) return use.good ? 'jiThenXiong' : 'xiongThenJi';
  return use.good ? 'bothGood' : 'bothBad';
}

const PHASE_WORD = (goods) => (goods.every(Boolean) ? '順' : goods.some(Boolean) ? '有起有落' : '卡');

/**
 * 由上卦數、下卦數、動爻排出本卦、互卦、變卦、體用四階段與總斷。
 * @param {number} upperNum 1～8（先天數）
 * @param {number} lowerNum 1～8
 * @param {number} moving 1～6（由下往上）
 * @param {string} [monthZhi] 起卦時的月支（節氣月）；有給才判體卦旺衰
 */
export function castHexagram(upperNum, lowerNum, moving, monthZhi = '') {
  const base = hexagram(upperNum, lowerNum);
  const lines = linesOf(base);
  const changed = flipLines(lines, [moving]);
  const hu = mutualOf(lines.every((v) => v === lines[0]) ? changed : lines);
  const bianHex = hexagramOf(changed);
  const tiIsUpper = moving <= 3;
  const ti = tiIsUpper ? base.upper : base.lower;
  const yong = tiIsUpper ? base.lower : base.upper;
  const stage = (key, label, phase, trigram) => {
    const rel = relation(trigram.wx, ti.wx);
    return { key, label, phase, trigram, relation: rel, good: FAVORABLE.has(rel), effect: STAGE_EFFECT[rel] };
  };
  const stages = [
    stage('use', '用卦', '前段', yong),
    stage('tiHu', '體互', '中段', tiIsUpper ? hu.upper : hu.lower),
    stage('yongHu', '用互', '中段', tiIsUpper ? hu.lower : hu.upper),
    stage('bian', '變卦', '後段', tiIsUpper ? bianHex.lower : bianHex.upper),
  ];
  const key = judge(stages);
  const j = JUDGEMENT[key];
  // 用卦本身就生體（或互變俱生且用卦不差）時升一級為大吉
  const level = (key === 'bothGood' && stages[0].relation === '用生體') || (key === 'huBianSheng' && stages[0].good) ? '大吉' : j.level;
  const others = stages.slice(1).map((s) => s.trigram.wx);
  const tiParty = others.filter((w) => w === ti.wx).length;
  const yongParty = ti.wx === yong.wx ? tiParty : others.filter((w) => w === yong.wx).length;
  let season = null;
  if (MONTH_WX[monthZhi]) {
    const state = seasonOf(monthZhi, ti.wx);
    const extra = state === '死'
      ? `${stages.some((s) => s.relation === '用剋體') ? '又有剋體的卦，壓力更重。' : ''}${stages.some((s) => s.relation === '用生體') ? '好在有生體的卦，會減輕一些。' : ''}`
      : '';
    season = { monthZhi, state, text: `${monthZhi}月起卦，${SEASON_NOTE[state]}${extra}` };
  }
  // 卦義衝突：總斷只看體用生剋，但本卦、變卦的卦義都偏向另一邊時（384 種結果裡約 21 種），提醒使用者打折看。
  // 《梅花易數》書中卦例遇到這種情況，常改看卦名或爻辭判斷（例如「群陰剝陽」），這裡不改總斷，只把衝突講出來。
  const hexTones = [base.tone, bianHex.tone];
  let toneConflict = null;
  if (j.tone === 'good' && hexTones.every((t) => t === 'care')) toneConflict = '提醒：體用生剋判吉，但本卦和變卦的卦義都偏向要小心。古書遇到這種情況常改看卦名、爻辭，所以這次的吉要打折看，別掉以輕心。';
  else if (j.tone === 'care' && hexTones.every((t) => t === 'good')) toneConflict = '提醒：體用生剋判凶，但本卦和變卦的卦義都偏向順利。古書遇到這種情況改看卦名、爻辭：凶象未必應驗，照後面的做法穩穩來即可。';
  return {
    toneConflict,
    base,
    hu,
    bian: bianHex,
    // 錯卦、綜卦只是換個角度看，不進體用吉凶（和擲銅錢的卡片一樣列出來）
    cuo: oppositeOf(lines),
    zong: reversedOf(lines),
    lines,
    moving,
    ti,
    yong,
    relation: stages[0].relation,
    stages,
    judgement: key,
    verdict: { ...j, level },
    start: RELATION[stages[0].relation],
    outcome: OUTCOME[stages[3].relation],
    flow: `走勢：前段${PHASE_WORD([stages[0].good])} → 中段${PHASE_WORD([stages[1].good, stages[2].good])} → 後段${PHASE_WORD([stages[3].good])}`,
    party: tiParty > yongParty ? '互卦、變卦裡跟你同五行的多（體黨多）：你的勢比較強。' : yongParty > tiParty ? '互卦、變卦裡跟事情同五行的多（用黨多）：事情那一方的勢比較強，別硬碰。' : '',
    season,
    position: LINE_POSITION[moving - 1],
  };
}

// 梅花三種起法（時間、數字、外應）都回傳 calc：上卦、下卦、動爻各是哪個數除出來的（除 8、除 6 前的數）。
// 畫面拿它畫「怎麼算出這一卦」的三格算式，數字再飛進本卦的位置；算式和真正排卦用的是同一組數，不會對不起來。

/**
 * 時間起卦：用起卦當下的農曆年支、月、日、時支。
 * 23 點起算隔天（晚子時）：和八字的預設、六爻的日辰同一套。以前梅花用當天的農曆日、六爻已換到隔天，
 * 同一個子時 23:30 和 00:30 會起出兩個不同的卦，同一次解惑裡兩種卦也各用各的「日」。
 */
export function castByTime({ y, m, d, h, mi = 0 }) {
  const lunar = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar();
  const dayLunar = h === 23 ? Solar.fromYmd(y, m, d).next(1).getLunar() : lunar;
  const yearNum = ZHI.indexOf(dayLunar.getYearZhi()) + 1;
  // 閏月照本月的數算（閏六月當六）；算式要寫出「閏」，使用者對農民曆才對得起來。哪一派這樣取數沒查到出處，待考證
  const leap = dayLunar.getMonth() < 0;
  const monthNum = Math.abs(dayLunar.getMonth());
  const dayNum = dayLunar.getDay();
  const hourNum = ZHI.indexOf(lunar.getTimeZhi()) + 1;
  const upper = yearNum + monthNum + dayNum;
  const lower = upper + hourNum;
  return {
    ok: true,
    method: 'time',
    basis: `農曆${dayLunar.getYearZhi()}年（${yearNum}）${leap ? `閏${monthNum}月（算 ${monthNum}）` : `${monthNum}月`}${dayNum}日${lunar.getTimeZhi()}時（${hourNum}）${h === 23 ? '，23 點後的子時算隔天' : ''}`,
    calc: { upper, lower, moving: lower },
    ...castHexagram(mod(upper, 8), mod(lower, 8), mod(lower, 6), lunar.getMonthZhiExact()),
  };
}

/**
 * 數字起卦：三個正整數，第一個取上卦、第二個取下卦、第三個取動爻
 * @param {{y,m,d,h,mi}} [when] 起卦的時間（台灣時間）；有給才判體卦在當月的旺衰
 */
export function castByNumbers(a, b, c, when = null) {
  const nums = [a, b, c].map((n) => Math.trunc(Number(n)));
  if (nums.some((n) => !Number.isFinite(n) || n < 1 || n > 9999)) return { ok: false, error: '請輸入三個 1～9999 的整數。' };
  const monthZhi = when ? Solar.fromYmdHms(when.y, when.m, when.d, when.h || 0, when.mi || 0, 0).getLunar().getMonthZhiExact() : '';
  return { ok: true, method: 'numbers', basis: `數字 ${nums.join('、')}`, calc: { upper: nums[0], lower: nums[1], moving: nums[2] }, ...castHexagram(mod(nums[0], 8), mod(nums[1], 8), mod(nums[2], 6), monthZhi) };
}

// ── 外應起卦 ──────────────────────────────────────────────
// 《梅花易數》卷一（維基文庫底本）：
// ・物數占例：「凡見有可數之物，即以此數起作上卦，以時數配作下卦。即以卦數並時數總除六取動爻。」
// ・聲音占例：「凡聞聲音，數得幾數，起作上卦，加時數配作下卦。」
//   兩段的下卦寫法不同（物數只用時數，聲音是聲數加時數），書前提要也寫「以所值之時數作下卦」。
//   這裡各照各的原文、不硬統一成一種；聲音沒寫動爻，照物數「卦數並時數」取：聲數＋時數。
// ・鄰夜扣門借物占：先扣一聲、停一下又扣五聲 →「以一聲屬乾為上卦，以五聲屬巽為下卦」，1＋5＋酉時 10＝16 取動爻。
// ・後天端法（物卦起例）：「以物為上卦，方位為下卦，合物卦之數與方卦之數加時數以取動爻」，
//   書中老人、少年、牛鳴、雞鳴四例都這樣起（見測試）。

const GUA = Object.fromEntries(TRIGRAMS.map((t) => [t.name, t]));

/** 後天八卦方位：離南坎北、震東兌西、巽東南、乾西北、艮東北、坤西南（卷二「複明方卦之應」） */
export const OMEN_DIRECTIONS = [
  { id: 'N', label: '北', gua: '坎' },
  { id: 'NE', label: '東北', gua: '艮' },
  { id: 'E', label: '東', gua: '震' },
  { id: 'SE', label: '東南', gua: '巽' },
  { id: 'S', label: '南', gua: '離' },
  { id: 'SW', label: '西南', gua: '坤' },
  { id: 'W', label: '西', gua: '兌' },
  { id: 'NW', label: '西北', gua: '乾' },
];

/**
 * 看到的人（「觀其人品者，如老人為乾，少女為兌之類」，八卦萬物屬類的人物）。
 * 長男、中男、少男原本是家中排行；看路上的人時照年紀由大到小對應，少年屬艮照書中「少年有喜色占」。
 */
export const OMEN_PEOPLE = [
  { id: 'oldMan', label: '老先生', term: '老人', gua: '乾' },
  { id: 'oldWoman', label: '老太太', term: '老婦', gua: '坤' },
  { id: 'man', label: '年長的成年男性', term: '長男', gua: '震' },
  { id: 'woman', label: '年長的成年女性', term: '長女', gua: '巽' },
  { id: 'youngMan', label: '年輕的成年男性', term: '中男', gua: '坎' },
  { id: 'youngWoman', label: '年輕的成年女性', term: '中女', gua: '離' },
  { id: 'boy', label: '少年、男孩', term: '少男', gua: '艮' },
  { id: 'girl', label: '少女、女孩', term: '少女', gua: '兌' },
];

/**
 * 看到或聽到的動物。書裡有三個對照表（萬物屬類、八卦類象、各卦的「動物」），有些動物在不同表歸不同卦
 * （百禽也列在坤、艮，蟲在震、巽兩邊），這裡每種只取三個表都有列的那一卦；貓不在書裡，不自己編。
 */
export const OMEN_ANIMALS = [
  { id: 'horse', label: '馬', gua: '乾' },
  { id: 'cattle', label: '牛', gua: '坤' },
  { id: 'snake', label: '蛇', gua: '震' },
  { id: 'fowl', label: '雞、鳥', gua: '巽' },
  { id: 'pigFish', label: '豬、魚', gua: '坎' },
  { id: 'shell', label: '烏龜、螃蟹、貝類', gua: '離' },
  { id: 'dogRat', label: '狗、老鼠', gua: '艮' },
  { id: 'sheep', label: '羊', gua: '兌' },
];

/** 起卦時自己的動靜：「行則應速……取其半」「立則半遲半速，止以成卦之數」「坐則事應遲，當倍其成卦之數」 */
export const OMEN_POSTURES = [
  { id: 'walk', label: '走路中', as: '在走路', rule: '應得快，取一半', factor: 0.5 },
  { id: 'stand', label: '站著', as: '站著', rule: '照數算', factor: 1 },
  { id: 'sit', label: '坐著', as: '坐著', rule: '應得慢，加倍', factor: 2 },
];

const toCount = (n) => {
  const v = Number(n);
  return Number.isInteger(v) && v >= 1 && v <= 9999 ? v : null;
};

/**
 * 外應起卦：起卦當下看到、聽到的東西換成數或卦。時辰數用起卦這一刻的（子 1……亥 12）。
 * @param {{kind:'count',n:number}|{kind:'sound',n:number,n2?:number}|{kind:'person'|'animal',who:string,dir:string,posture?:string}} spec
 *   count：看到可以數的東西幾個；sound：聽到幾聲，n2 是停一下又響的第二段（可不填）；
 *   person／animal：看到的人或動物、在你的哪個方向（從那邊來、往那邊去、聲音從那邊傳來都算），posture 是你當時的動靜。
 * @param {{y,m,d,h,mi}} when 起卦時間（台灣時間）
 */
export function castByOmen(spec, when) {
  const lunar = Solar.fromYmdHms(when.y, when.m, when.d, when.h || 0, when.mi || 0, 0).getLunar();
  const hourZhi = lunar.getTimeZhi();
  const H = ZHI.indexOf(hourZhi) + 1;
  const hourText = `${hourZhi}時（${H}）`;
  const done = (upper, lower, moving, basis, omen) => ({ ok: true, method: 'omen', basis, omen, calc: { upper, lower, moving }, ...castHexagram(mod(upper, 8), mod(lower, 8), mod(moving, 6), lunar.getMonthZhiExact()) });
  const kind = spec && spec.kind;
  // label 是卡片標題下的短句（320 寬放不下整條算式），完整算式在 basis
  if (kind === 'count') {
    const n = toCount(spec.n);
    if (!n) return { ok: false, error: '請輸入看到幾個（1～9999 的整數）。' };
    return done(n, H, n + H, `看到 ${n} 個作上卦、${hourText}作下卦，${n}＋${H}＝${n + H} 取動爻`, { kind, label: `看到 ${n} 個`, houTian: false });
  }
  if (kind === 'sound') {
    const n = toCount(spec.n);
    const blank = spec.n2 === undefined || spec.n2 === null || spec.n2 === '';
    const second = blank ? 0 : toCount(spec.n2);
    if (!n || second === null) return { ok: false, error: '請輸入聽到幾聲（1～9999 的整數）；沒有第二段就留空。' };
    if (second) return done(n, second, n + second + H, `先聽到 ${n} 聲作上卦、再 ${second} 聲作下卦，${n}＋${second}＋${hourText}＝${n + second + H} 取動爻`, { kind, label: `聽到 ${n} 聲、${second} 聲`, houTian: false });
    return done(n, n + H, n + H, `聽到 ${n} 聲作上卦，${n}＋${hourText}＝${n + H} 作下卦、取動爻`, { kind, label: `聽到 ${n} 聲`, houTian: false });
  }
  if (kind === 'person' || kind === 'animal') {
    const thing = (kind === 'person' ? OMEN_PEOPLE : OMEN_ANIMALS).find((x) => x.id === spec.who);
    const dir = OMEN_DIRECTIONS.find((x) => x.id === spec.dir);
    if (!thing || !dir) return { ok: false, error: `請選看到的${kind === 'person' ? '人' : '動物'}，以及在你的哪個方向。` };
    const posture = OMEN_POSTURES.find((x) => x.id === spec.posture) || OMEN_POSTURES[1];
    const up = GUA[thing.gua];
    const low = GUA[dir.gua];
    const total = up.num + low.num + H;
    const what = kind === 'person' ? `${thing.label}（${thing.term}）屬${up.name}` : `${thing.label}屬${up.name}`;
    return done(up.num, low.num, total, `${what}作上卦、${dir.label}方屬${low.name}作下卦，${up.name}（${up.num}）＋${low.name}（${low.num}）＋${hourText}＝${total} 取動爻`, { kind, label: `${thing.label}在${dir.label}方`, houTian: true, total, posture: posture.id });
  }
  return { ok: false, error: '請先選你注意到的是什麼。' };
}

// ── 應期（傳統推法參考）────────────────────────────────────
// 卷三「占卦訣」：「看卦中有生體之卦……於八卦時序類決其日時。如生體是用卦，則事即成。生體是互卦，則漸成。
//   生體是變卦，則稍遲耳。若有生體之卦，又有克體之卦，則事有阻節……便看克體卦氣阻於幾日，若乾克體，阻一日，
//   兌克體，阻二日之類推之。如占吉事，無生體之卦，有克體之卦，則事不諧矣。」
//   「看卦中有生體之卦，則事應於生體卦氣之日；有克體之卦，則事敗於克體卦氣之日。」
// ・卦氣之日看五行的地支（木寅卯、火巳午、土辰戌丑未、金申酉、水亥子）：卷三「克應之訣」自己的實例
//   「卦中有坤、艮，則斷其辰、戌、丑、未之土月日」「卦中有離……死於巳午火日」都是看五行，
//   和八卦類象「時序」各卦只配一兩個地支（坤未申、艮丑寅、離午）不同；兩處寫法不一樣時照有實例的那一處。
// ・阻幾日照「乾一、兌二」＝剋體那一卦的先天數。
// ・數的應期只給後天起卦（人、動物＋方位）：克應之訣「後天老年、少年、雞牛之占，以方卦物卦之數合而計之……
//   亦只可以日計也」，書中四例都在「成卦之數」天內（老人邊走邊算取一半＝5 天）。先天起卦（時間、數字）書裡
//   改用卦理推（觀梅「明晚」），不套數。書裡也說「又在變通」，枯枝占邊走邊算卻沒取一半，所以整段只當參考。

const WX_ZHI = { 木: ['寅', '卯'], 火: ['巳', '午'], 土: ['辰', '戌', '丑', '未'], 金: ['申', '酉'], 水: ['亥', '子'] };
const WEEK = '日一二三四五六';
const SPEED = {
  use: '生你的是用卦（事情本身），古書說「事即成」，會很快有結果',
  tiHu: '生你的在互卦（過程裡），古書說「漸成」，會慢慢有進展',
  yongHu: '生你的在互卦（過程裡），古書說「漸成」，會慢慢有進展',
  bian: '生你的在變卦（結果），古書說「稍遲」，會晚一點才成',
};

/** 從起卦那天起 30 天內，日支是 zhis 的前幾天。23 點後的子時算隔天，和時間起卦同一套。 */
function nextDays(when, zhis, limit = 3) {
  const today = Solar.fromYmd(when.y, when.m, when.d);
  const names = { [today.toYmd()]: '今天 ', [today.next(1).toYmd()]: '明天 ' };
  const out = [];
  let s = when.h === 23 ? today.next(1) : today;
  for (let i = 0; i < 30 && out.length < limit; i += 1, s = s.next(1)) {
    const zhi = s.getLunar().getDayZhi();
    if (zhis.includes(zhi)) out.push({ ymd: s.toYmd(), zhi, text: `${names[s.toYmd()] || ''}${s.getMonth()}/${s.getDay()}（${WEEK[s.getWeek()]}，${zhi}日）` });
  }
  return out;
}

/**
 * 應期（傳統推法參考）：卦裡生你、剋你的卦落在哪些日子，後天起卦再加上「成卦之數」推的天數。
 * @param {object} cast castHexagram／castByTime／castByNumbers／castByOmen 的結果
 * @param {{y,m,d,h?}} when 起卦時間（台灣時間）
 */
export function timingOf(cast, when) {
  const sheng = cast.stages.filter((s) => s.relation === '用生體');
  const ke = cast.stages.filter((s) => s.relation === '用剋體');
  const names = (list) => [...new Set(list.map((s) => s.trigram.name))];
  const dayList = (days) => days.map((d) => d.text).join('、');
  const lines = [];
  let good = null;
  let bad = null;
  if (sheng.length) {
    const wx = sheng[0].trigram.wx;
    good = { wx, zhi: WX_ZHI[wx], from: names(sheng), speed: sheng[0].key, days: nextDays(when, WX_ZHI[wx]) };
    lines.push({ tone: 'good', text: `有進展、有轉機，應期多在${wx}日（${good.zhi.join('、')}日），最近是 ${dayList(good.days)}。${SPEED[good.speed]}。` });
  }
  if (ke.length) {
    const wx = ke[0].trigram.wx;
    const nums = names(ke).map((n) => GUA[n].num);
    bad = { wx, zhi: WX_ZHI[wx], from: names(ke), delay: [Math.min(...nums), Math.max(...nums)], days: nextDays(when, WX_ZHI[wx]) };
    const span = bad.delay[0] === bad.delay[1] ? `${bad.delay[0]}` : `${bad.delay[0]}～${bad.delay[1]}`;
    lines.push(good
      ? { tone: 'info', text: `卦裡也有剋你的${bad.from.join('、')}，好中不足，中間會卡一下：古書「乾剋體阻一日、兌剋體阻二日」照先天數推，大約卡 ${span} 天。` }
      : { tone: 'bad', text: `卦裡沒有生你的卦、只有剋你的${bad.from.join('、')}，古書說這樣「事不諧」：要小心的是${wx}日（${bad.zhi.join('、')}日），最近是 ${dayList(bad.days)}，那幾天先別做重大決定。` });
  }
  if (!good && !bad) lines.push({ tone: 'info', text: '卦裡沒有生你或剋你的卦，古書的卦氣應期用不上：時機照前面的走勢看。' });
  let count = null;
  if (cast.omen && cast.omen.houTian) {
    const p = OMEN_POSTURES.find((x) => x.id === cast.omen.posture) || OMEN_POSTURES[1];
    const raw = cast.omen.total * p.factor;
    const days = Number.isInteger(raw) ? String(raw) : `${Math.floor(raw)}～${Math.ceil(raw)}`;
    count = { total: cast.omen.total, posture: p.id, days };
    lines.push({ tone: 'info', text: `數的推法：成卦之數 ${cast.omen.total}，起卦時你${p.as}（${p.rule}），大約 ${days} 天內。` });
  }
  const headline = [count ? `大約 ${count.days} 天內` : '', good ? `轉機在${good.wx}日` : bad ? `小心${bad.wx}日` : ''].filter(Boolean).join('、') || '卦裡看不出明確的日子';
  return {
    good,
    bad,
    count,
    lines,
    headline,
    note: '應期是古書的推法，只當參考，不是預言：書裡自己也說「又在變通」，卦例也沒有每次照算。久遠的事（房子、長期計畫）古書改成以月、以年計。',
  };
}
