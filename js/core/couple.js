// 配對的「老師怎麼看」：把星盤合盤（synastry.js）和八字合婚（family.js 的 pairOf）合起來，
// 依兩人現在的關係（還在認識／交往中／已婚或同居）給：斷語、原因、化解（弱的地方逐項給做法）、加分的地方、
// 下一步怎麼走、紅燈與求助專線、搭配看哪些工具，還有兩個人都順的日子。純函式，可在 Node 測試；畫面在 js/views/match.js。
//
// 寫給以後改文案的人：
// - 命盤講的是「哪裡容易卡、要多花多少力氣」，不是「能不能在一起」。不替人決定分手，給判斷的方法（三件事、婚前五件事）。
// - 有暴力、控制、威脅這類紅燈，不管命盤多合都先保護自己，附專線（2026-11 查證：113 保護專線、1925 安心專線
//   都是 24 小時；412-8185 家庭教育諮詢專線，手機撥 02-412-8185，有固定服務時段）。
// - 民俗化解（通關五行、生肖六合）標明是民俗做法；真正的化解寫成做得到的相處方法。
// - 口吻照 docs/specs/teacher-voice.md：斷語直接講這兩個人（不用「老師看…：」開場，2026-12-12 使用者要「像真的命理老師」），
//   原因寫相位、日主這些依據，做法用命令句；不寫分數、算法這類 App 腔，不嚇人、不打包票。

import { branchRelations, ganRelation } from './bazi.js';
import { BRIDGE } from './family.js';
import { liuheAnimal } from './today-master.js';
import { SIGN_ASPECTS } from './zodiac.js';
import { isBad } from './levels.js';
import { relationLabel } from './records.js';
import { lifeAt, isKid } from './age.js';
import { pairSpan, withSpan } from './span.js';

export const STATUSES = [
  { value: 'dating', label: '還在認識' },
  { value: 'couple', label: '交往中' },
  { value: 'married', label: '已婚／同居' },
];

// 名單上「和我的關係」（records.js 的 RELATIONS）不是情侶的：配對的老師解盤只講情侶（要不要交往、走向婚姻），
// 以前照樣套在家人身上，出現「我和媽媽先天拉扯多：…值不值得由你們決定」（2026-12-15）。
// kind 也決定合盤的句子用哪一種講法（synastry.js 的 PAIR_TEXT_KIND）
const NOT_COUPLE = { parent: 'family', child: 'family', sibling: 'family', elder: 'family', relative: 'family', friend: 'friend', colleague: 'work' };
// 兩個都是家人（都不是我）時，只有這幾種組合會是一對：爸媽、阿公阿嬤、伯父伯母（填長輩或親戚）、大哥大嫂、女兒女婿、堂哥堂嫂
const MAY_BE_PAIR = ['parent|parent', 'elder|elder', 'elder|relative', 'relative|sibling', 'child|relative', 'relative|relative'];

/**
 * 兩個人是不是情侶以外的關係。關係欄位寫的是「和我」的關係：
 * - 其中一個是我，或是我的另一半：看另一個人（我×媽媽、老婆×媽媽是家人，老婆×阿傑是朋友）。
 * - 兩個都不是：都是家人、又不會是一對的，就是一家人（2027-01-02：以前媽媽×大哥出「老師不會叫你們分開」「約會照排」）。
 * - 爸爸×媽媽這種多半是夫妻的、朋友×朋友這種看不出來的，不攔。
 * @param {{self?:boolean, relation?:string, name?:string}} a
 * @param {{self?:boolean, relation?:string, name?:string}} b
 * @returns {{kind:'family'|'friend'|'work', person:object|null, names:string[]}|null} person：和我有關係的那一個；兩個都是別人時是 null
 */
export function notCouple(a, b) {
  const ours = (p) => Boolean(p && (p.self || p.relation === 'spouse'));
  const names = [a, b].map((p) => p && p.name);
  const other = ours(a) ? b : ours(b) ? a : null;
  if (other) return NOT_COUPLE[other.relation] ? { kind: NOT_COUPLE[other.relation], person: other, names } : null;
  const kin = [a, b].every((p) => p && NOT_COUPLE[p.relation] === 'family');
  return kin && !MAY_BE_PAIR.includes([a.relation, b.relation].sort().join('|')) ? { kind: 'family', person: null, names } : null;
}

/** 未滿 18 歲（input 是排盤用的生日；快速模式只選星座、沒有生日的看不出來，當大人） */
export const isMinor = (p, year) => Boolean(p && p.input && isKid(lifeAt(p.input.date.y, year)));

// 不是情侶時改看哪裡：家人看「家人關係」（誰幫誰、相處、房間方位），朋友、同事看「我需要的人」
const ELSEWHERE = {
  family: { tool: 'family', button: '看家人關係', how: '家人之間誰幫誰、哪裡容易起摩擦、怎麼相處，到「家人關係」看。' },
  friend: { tool: 'people', button: '看我需要的人', how: (n) => `${n}是你的哪一種人、什麼時候找${n}幫忙，到「我需要的人」看。` },
  work: { tool: 'people', button: '看我需要的人', how: (n) => `${n}是你的哪一種人、工作上什麼時候找${n}，到「我需要的人」看。` },
};

/**
 * 有人未滿 18 歲：整個配對不算，只說原因和去處（2027-01-02）。
 * 合盤的分數和句子是寫給情侶看的，以前照樣套在孩子身上：816 對虛構的大人和孩子，四分之一第一張卡就寫
 * 「吸引力自然…」「一見就有感覺」，沒填關係的還有「要不要交往、走向婚姻」的老師解盤。
 * @param {{name:string}[]} kids 未滿 18 歲的人（至少一個）
 * @param {'family'|'friend'|'work'} [kind] notCouple 的 kind；朋友、同事的孩子去「我需要的人」看
 */
export function minorNote(kids, kind = 'family') {
  const g = ELSEWHERE[kind];
  const first = kids[0].name;
  // 不寫「什麼時候找孩子幫忙」：我需要的人那一頁也不把孩子當大人的幫手
  const how = kind === 'family' ? g.how : `${first}的個性、怎麼跟${first}說話，到「我需要的人」看。`;
  return {
    text: `${kids.map((k) => k.name).join('、')}未滿 18 歲：配對講的是大人的感情（吸引力、要不要交往、走向婚姻），不套在孩子身上。${how}`,
    button: g.button,
    go: ['destiny', { tool: g.tool }],
  };
}

/** 選了家人、朋友、同事時，老師解盤的位置改放這句話和去處（notCouple 的結果） */
export function notCoupleNote(nc) {
  const g = ELSEWHERE[nc.kind];
  const label = nc.person ? relationLabel(nc.person.relation, nc.person.gender) : '';
  const who = nc.person ? `${nc.person.name}是你的${label}` : `${nc.names.join('和')}是一家人`;
  const how = typeof g.how === 'function' ? g.how(nc.person.name) : g.how;
  return {
    text: `${who}：配對的老師解盤講的是情侶（要不要交往、走向婚姻），不套在${nc.kind === 'family' ? '家人' : label}身上。${how}`,
    button: g.button,
    go: ['destiny', { tool: g.tool }],
  };
}

/**
 * 照情侶講的時候，告訴不是情侶的人去哪裡換講法：關係填在名單上，配對頁看不到、也改不了。
 * 有一個是我、另一個沒填關係才說（兩個都是別人時，填了也不一定換）。
 * @param {{self?:boolean, relation?:string, name?:string, input?:object}[]} people 兩個人；快速模式只有名字和星座
 * @returns {string} 空字串：不用說
 */
export function notLoversHint(people) {
  const tail = '就換成家人、朋友的講法。';
  if (!people.some((p) => p.input)) return `不是情侶？用「精準」從名單選人，填了「和我的關係」${tail}`;
  const other = people.some((p) => p.self) ? people.find((p) => !p.self && !p.relation) : null;
  if (!other) return '';
  // 另外輸入生日的人不在名單上（沒有 relation 這個欄位），要先存
  const how = other.relation === undefined ? `把${other.name}存進「我的」、填上「和我的關係」` : `到「我的」幫${other.name}填上「和我的關係」`;
  return `不是情侶？${how}，再配一次${tail}`;
}

/**
 * 精準配對第二格預設放誰（以前放名單上第一個別人，常常是爸媽）：先找配偶、伴侶，再找沒填關係的人；
 * 家人、朋友、同事不預設，要自己選。查看的人不是自己（例如切到媽媽）時，「配偶」是我的配偶不是她的，只找沒填關係的人。
 * @returns {object|null} null：名單上沒有適合的，讓使用者自己輸入生日
 */
export function defaultPartner(people, active) {
  const others = (people || []).filter((p) => p.id !== (active && active.id) && !p.self);
  return (active && active.self ? others.find((p) => p.relation === 'spouse') : null) || others.find((p) => !p.relation) || null;
}

export const LEVELS = [
  { id: 'hard', label: '挑戰較多' },
  { id: 'work', label: '用心經營' },
  { id: 'good', label: '合得來' },
  { id: 'great', label: '天作之合' },
];

const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };

// 星盤四項（synastry.js 的 THEMES）：強的時候怎麼用、弱的時候怎麼化解
const THEME = {
  emotion: {
    name: '情感默契',
    strong: '情緒很合拍，懂得對方需要什麼，這是感情最好的地基。',
    weak: '情緒節奏不同步：一個想說、一個想靜，常常一個在氣頭上、一個還沒進入狀況。',
    use: '把「懂對方」用在關鍵時刻：對方低潮時，你就是他最好的避風港。',
    fix: { title: '化解：情緒不同步', steps: ['每天留十分鐘問「你今天還好嗎」，只聽，不急著給建議。', '吵架時說「我覺得……」，不說「你都……」。', '約好一個暫停暗號：誰說出口就先停二十分鐘，冷靜了再談。'] },
  },
  attraction: {
    name: '吸引力',
    strong: '吸引力強，看到對方就有感覺。',
    weak: '火花比較少，日子一忙容易變成室友。',
    use: '你們的吸引力是天生的優勢，別讓忙碌把它磨掉：約會照排，打扮照做。',
    fix: { title: '化解：火花變少', steps: ['每兩週一次「第一次約會」：去一個兩個人都沒去過的地方。', '每天至少一次擁抱或牽手，身體的親近不要只留在晚上。', '說出對方吸引你的地方，越具體越好，例如「你剛剛專心修東西的樣子很帥」。'] },
  },
  talk: {
    name: '溝通理解',
    strong: '講話對得上，討論事情很少誤會。',
    weak: '說話方式不同，同一句話容易聽成兩個意思。',
    use: '你們很會一起想事情：旅行、買房、創業這種要討論的事，一起規劃特別順。',
    fix: { title: '化解：容易誤會', steps: ['重要的事（時間、錢、答應對方的事）用文字再確認一次。', '回應前先複述：「你的意思是……對嗎？」', '一次只談一件事，不翻舊帳。'] },
  },
  bond: {
    name: '長久穩定',
    strong: '責任感和承諾感相近，適合走長遠。',
    weak: '談到長期的事（錢、責任、未來）壓力比較大。',
    use: '你們適合長跑：一起訂三年、五年的目標，會越走越穩。',
    fix: { title: '化解：長期壓力大', steps: ['把錢、家務、雙方家人的分工寫下來，一年檢查一次。', '每一季開一次「兩人會議」：這段時間哪裡好、哪裡要改。', '壓力大時直接說「我現在需要……」，不要讓對方猜，也別把對方當出氣筒。'] },
  },
};

// 只有太陽星座（快速配對）時：照星座相位給化解（synastry.js 的 relationStory 只有兩句提醒）
// 快速配對的結論：相位名稱（三分相、四分相…）是術語，結論講兩個太陽星座的關係，相位名稱留在為什麼
const SUN_PLAIN = ['太陽星座相同，個性很像', '太陽星座相鄰，個性互補要磨合', '太陽星座相生，相處輕鬆', '太陽星座互相拉扯，要多磨合', '太陽星座同元素，默契天生', '太陽星座重心不同，要多調整', '太陽星座互相吸引又拉扯'];
const QUICK_FIX = {
  0: { title: '化解：太像了，缺點一起放大', steps: ['同樣的脾氣不要一起發：一個人上火時，另一個人先退一步。', '各自保留自己的朋友和興趣，不要把對方當成全世界。', '吵架時先說一件對方做得好的事，再說要改的地方。'] },
  1: THEME.talk.fix,
  3: THEME.emotion.fix,
  5: THEME.talk.fix,
  6: { title: '化解：互相吸引又互相拉扯', steps: ['把對方當成鏡子：他讓你不舒服的地方，常常是你自己也有的課題。', '爭執時找第三個選擇，不要比誰贏。', '輪流當決定的人：這次聽你的，下次聽我的。'] },
};

// 斷語接在「A和B」後面，整句只用一個句號（斷語一句話，docs/specs/teacher-voice.md）
const VERDICT = {
  great: '是少見的好組合：彼此懂，也有吸引力；好姻緣也要用心顧，別把順當成理所當然。',
  good: '合得來：個性和相處節奏大致對得上，有一兩處要磨，磨過了就是你們的默契。',
  work: '是要用心經營的組合：不是不合，是相處要多花力氣；方法對了，一樣走得長久。',
  hard: '先天拉扯多：老師不會叫你們分開，但這段要比別人多付出，值不值得由你們決定。',
};
// 相位是兩顆星之間的角度：講原因時順便用白話說角度代表什麼（術語第一次出現就解釋）
const ASPECT_GLOSS = { 合相: '兩顆星疊在一起，影響互相放大', 六分相: '60°，互相幫忙的角度', 三分相: '120°，最順的角度', 四分相: '90°，互相拉扯的角度', 對分相: '180°，互相吸引又拉扯' };
/** 兩句話是不是在講同一件事（雙字組重疊比例）：相位的白話和這一項的通用說明很像時只留一句 */
function same(a, b) {
  const g = (t) => { const x = t.replace(/[\s，。、；：！？「」（）]/g, ''); const o = new Set(); for (let i = 0; i < x.length - 1; i += 1) o.add(x.slice(i, i + 2)); return o; };
  const A = g(a); const B = g(b);
  let n = 0;
  for (const k of A) if (B.has(k)) n += 1;
  return A.size && B.size ? n / Math.min(A.size, B.size) >= 0.25 : false;
}
/** 相位的原因＋這一項的通用說明；兩句在講同一件事（例如都在說情緒不同步）時只留相位那一句 */
const withTheme = (r, text) => (r.text && same(r.text, text) ? `${r.lead}${r.text}` : `${r.lead}${r.text}${text}`);

/** 星盤上這一項最關鍵的相位（strong：最加分的；weak：最扣分的）→ 一句白話的原因 */
function aspectReason(astro, themeId, strong) {
  const list = (astro.aspects || []).filter((x) => x.theme === themeId && (strong ? x.effect > 0 : x.effect < 0))
    .sort((p, q) => (strong ? q.effect - p.effect : p.effect - q.effect));
  const x = list[0];
  if (!x) return { lead: strong ? '' : '兩張星盤在這一項幾乎沒有互相加分的相位，所以偏弱。', text: '' };
  const name = Object.keys(ASPECT_GLOSS).find((k) => x.title.includes(` ${k} `));
  return { lead: `星盤上最關鍵的是「${x.title.replace(/ /g, '')}」${name ? `（${name}：${ASPECT_GLOSS[name]}）` : ''}：`, text: x.text };
}

/**
 * 合盤的依據（放細節）。synastry.js 的 basis 是寫算法的（「不確定的相位標「可能」」），老師卡不講算法、不用猜測語：
 * 只取相位數和容許度；沒有出生時間的那一方改寫成條件（月亮差多少、幾個相位只算一半）。
 * 沒有 basis（測試用的假資料、舊存檔）就不寫，避免留下「依據：undefined。」
 */
function basisText(astro) {
  if (!astro.basis) return '';
  const [count, ...rest] = String(astro.basis).split('；');
  const who = (/^(.+?)沒有出生時間/.exec(rest.join('；')) || [])[1];
  const unsure = (astro.aspects || []).filter((x) => x.certain === false).length;
  const birth = who ? `；${who}沒有出生時間，月亮會差到 6° 左右${unsure ? `，度數不確定的 ${unsure} 個相位只算一半` : ''}` : '';
  return `依據：${count}${birth}。`;
}

const SPARK = '星盤上很來電，八字卻在過日子、誰主導上容易卡：談戀愛甜，同住才是真功課。';
const SLOW = '星盤上個性差得多，八字卻互相幫忙：一開始未必來電，越相處越可靠，是「日久見真情」型。';

const PATH = {
  dating: {
    title: '還在認識：要不要繼續？',
    lead: {
      great: '緣分不錯，宜大方往前走；但「合」不等於「對」，用三個月確認這三件事。',
      good: '緣分不錯，宜大方往前走；但「合」不等於「對」，用三個月確認這三件事。',
      work: '走得下去，前提是兩個人都願意為對方調整；用這三件事檢查，比合盤高低更準。',
      hard: '命盤顯示磨合成本高：還在認識，宜放慢腳步、不急著定下來，多看他在壓力下、在你家人朋友面前的樣子。',
    },
    checklist: [
      '吵架之後能好好和好，問題有被解決，不是同一件事一吵再吵。',
      '對未來（要不要結婚、生小孩、錢怎麼管、住哪裡）談得出共識，至少願意好好談。',
      '跟他在一起，你更像自己、更有力量，不是更累、更小心翼翼。',
    ],
    rule: '三件都做到：合盤再低也值得走下去。兩件以上做不到：合盤再高也要認真考慮及早放手，對兩個人都好。',
  },
  couple: {
    title: '交往中：要不要走向婚姻？',
    lead: {
      great: '感情的地基穩，宜開始談長遠的事。',
      good: '感情的地基穩，宜開始談長遠的事。',
      work: '走得下去，結婚前先把容易卡的地方談開。',
      hard: '先天磨合多：結婚前先同住或一起長途旅行，真實的生活最準。',
    },
    checklist: [
      '錢：要不要共同帳戶、誰管錢、能接受多少負債。',
      '家務：誰做什麼，忙的時候怎麼分。',
      '雙方家人：過年怎麼過、要不要和長輩住。',
      '小孩：要不要生、生幾個、誰帶。',
      '工作與住處：誰的工作優先、要不要搬家。',
    ],
    rule: '這五件都談得出共識，命盤上的弱點就只是小摩擦；談不攏的那一件，就是你們最該先處理的功課。',
  },
  married: {
    title: '已經結婚：老師不談分，談怎麼過得更好',
    lead: {
      great: '底子好，婚姻還是要經營。命盤告訴你們「容易在哪裡吵」，知道了就能先繞開。',
      good: '婚姻裡合不合只是起點。命盤告訴你們「容易在哪裡吵」，知道了就能先繞開。',
      work: '婚姻裡合不合只是起點。命盤告訴你們「容易在哪裡吵」，知道了就能先繞開。',
      hard: '婚姻裡合不合只是起點，你們要比別人多用一點心。如果已經很累了，找專業的人一起談不是失敗，是對這段婚姻的投資。',
    },
    checklist: [
      '每週一段兩人時間：不談小孩、不談帳單，只聊彼此。',
      '吵架三不：不翻舊帳、不在孩子面前、冷戰不過夜。',
      '每天說一件感謝對方的事，越具體越好。',
      '各自保留一點空間：自己的朋友、興趣、獨處時間。',
    ],
    rule: '四件做到三件，命盤上的弱點就只是偶爾的摩擦。',
    help: '想找人聊夫妻溝通：家庭教育諮詢專線 412-8185（手機撥 02-412-8185），免費，有固定服務時段。',
  },
};

export const RED_FLAGS = {
  title: '不管命盤怎麼說，先保護自己',
  items: [
    '動手、摔東西，或威脅要傷害你、傷害自己。',
    '控制你的錢、手機、交友和行蹤。',
    '一再說謊、劈腿，答應會改卻一直沒改。',
    '酗酒、賭博、吸毒，不肯處理。',
    '你在他身邊常常害怕、不敢說真話。',
  ],
  note: '有這些情況，再好的命盤都不值得你留下。',
  help: '有危險先打 110；家暴、性暴力打 113 保護專線（24 小時、免付費）；心裡撐不住時打 1925 安心專線（24 小時）。',
};

/** 0～3：星盤總分（和 synastry.js 的 labelFor 同一組門檻） */
const astroLevel = (total) => (total >= 85 ? 3 : total >= 70 ? 2 : total >= 55 ? 1 : 0);
/** 0～3：八字合婚（pairOf 的 tone：good 互相加分／mid 要磨合／care 容易摩擦） */
const baziLevel = (pair) => (pair.tone === 'good' ? (pair.score.plus >= 2 ? 3 : 2) : pair.tone === 'mid' ? 1 : 0);

/**
 * @param {{astro:object, bazi?:{pair:object, a:object, b:object}|null, status?:string, names:[string,string], watch?:{name:string, items:string[]}[]}} o
 *   astro：synastry.scorePair 的結果；bazi：family.pairOf 的結果和兩人的 memberOf；watch：family.familyOverview(...).watch（今年要注意的人）
 */
export function coupleReading({ astro, bazi = null, status = 'couple', names, watch = [] }) {
  const [A, B] = names;
  const st = PATH[status] ? status : 'couple';
  const a = astroLevel(astro.total);
  const b = bazi ? baziLevel(bazi.pair) : null;
  // 兩套都有時取平均（四捨五入到整數）；八字只有 0～3 的粗分，星盤是細分數，兩邊一樣重
  const n = b === null ? a : Math.round((a + b) / 2 - 0.01);
  const level = LEVELS[Math.max(0, Math.min(3, n))].id;
  let pattern = null;
  if (b !== null && a >= 2 && b <= 1) pattern = 'spark';
  else if (b !== null && a <= 1 && b >= 2) pattern = 'slow';
  const verdict = `${A}和${B}${pattern === 'spark' ? SPARK : pattern === 'slow' ? SLOW : VERDICT[level]}`;

  // 重點：每一點是「結論＋為什麼（哪個相位、八字哪一點）＋怎麼做」；細節（四項分數、算法）收起來
  // 使用者回饋（2026-11-29）：以前「依據」只寫「星盤・情感默契最好：情緒很合拍…」，看不出為什麼
  const points = [];
  const why = [];
  const remedies = [];
  const boosts = [];
  if (astro.mode === 'aspects') {
    const bands = [...astro.bands].sort((x, y) => y.score - x.score);
    // 強項：60 分以上的前兩項；弱項：60 分以下的最後兩項
    for (const t of bands.filter((x) => x.score >= 60).slice(0, 2)) {
      points.push({ tone: 'good', claim: `${THEME[t.id].name}是你們的強項（${t.score} 分）`, because: withTheme(aspectReason(astro, t.id, true), THEME[t.id].strong), so: THEME[t.id].use });
    }
    for (const w of bands.slice(-2).reverse().filter((x) => x.score < 60)) {
      points.push({ tone: 'bad', claim: `${THEME[w.id].name}要多經營（${w.score} 分）`, because: withTheme(aspectReason(astro, w.id, false), THEME[w.id].weak), so: THEME[w.id].fix.steps[0] });
      remedies.push(THEME[w.id].fix);
    }
    why.push({ tone: 'info', text: `星盤四項（滿分 100，60 分以上算強）：${astro.bands.map((x) => `${THEME[x.id].name} ${x.score}`).join('、')}。${basisText(astro)}` });
  } else if (astro.story) {
    const steps = SIGN_ASPECTS.findIndex((x) => x.name === astro.story.aspect);
    const fix = QUICK_FIX[steps];
    points.push({
      tone: steps === 2 || steps === 4 ? 'good' : steps === 0 ? 'info' : 'bad',
      claim: `${SUN_PLAIN[steps] || '太陽星座的關係'}（${astro.story.elements}）`,
      because: `${astro.story.summary}${astro.story.flavor}`,
      so: fix ? fix.steps[0] : '相處起來輕鬆：把這份輕鬆拿來一起做新的事，感情才不會停在原地。',
    });
    if (fix) remedies.push(fix);
    // 快速配對只看太陽星座：老實說看得比較粗，告訴他怎麼看得更準
    points.push({ tone: 'info', claim: '想看得更準：用「精準」配對', because: '快速配對只比兩個人的太陽星座，代表個性的大方向；精準配對會用兩張完整星盤的度數相位，再加上八字合婚。', so: '在名單填好兩個人的生日（知道出生時間更好），選「精準」重新配對。' });
  }

  if (bazi) {
    const { pair, a: ma, b: mb } = bazi;
    const keyNotes = pair.notes.filter((x) => x.tone !== 'info').slice(0, 3);
    const baziPoint = {
      tone: pair.tone === 'good' ? 'good' : pair.tone === 'care' ? 'bad' : 'info',
      claim: `八字合婚：${pair.label}`,
      because: keyNotes.length ? keyNotes.map((x) => x.text.replace(/[。]$/, '')).join('；') + '。'
        : `八字合婚看兩個人的日主（出生那天代表自己的字）：${ma.name}是${ma.dm}、${mb.name}是${mb.dm}，沒有明顯互相加分或卡住的地方。`,
      so: '',
    };
    points.push(baziPoint);
    for (const note of pair.notes.filter((x) => x.tone === 'info').slice(0, 2)) why.push({ tone: 'info', text: `八字合婚的細節：${note.text}` });
    // 通關：一方的日主五行剋另一方
    if (pair.bridge) {
      const [X, Y] = KE[ma.dm] === mb.dm ? [ma.dm, mb.dm] : [mb.dm, ma.dm];
      const br = BRIDGE[pair.bridge];
      remedies.push({
        title: `民俗化解：用「${pair.bridge}」通關`,
        steps: [`${X}剋${Y}，但${X}生${pair.bridge}、${pair.bridge}又生${Y}：用${pair.bridge}把兩個人接起來，強的那方的力氣轉成照顧。`, `家裡多放${br.items}。`, `有空${br.together}。`],
        note: '這是傳統合婚的化解思路，當作提醒；真正的通關，是強勢的那方說話放軟、多問對方的想法。',
      });
    }
    // 生肖六沖：民俗擺雙方的六合生肖
    const zr = branchRelations(ma.zodiacZhi, mb.zodiacZhi);
    if (zr.includes('六沖')) {
      remedies.push({
        title: `化解：生肖相沖（${ma.animal}、${mb.animal}）`,
        steps: [`民俗做法：家裡擺${liuheAnimal(ma.zodiacZhi)}和${liuheAnimal(mb.zodiacZhi)}的小擺件（分別和${ma.animal}、${mb.animal}六合），取「合」來緩和「沖」。`, '實際的做法：買房、換工作、搬家這種大事，先私下商量好再對外說，不要一方突然宣布。'],
      });
    } else if (zr.some((r) => r === '六合' || r === '半合')) boosts.push(`生肖相合（${ma.animal}、${mb.animal}）：一起出門、一起規劃的事，民俗說運勢會互相加分。`);
    // 日柱天剋地沖：觀念差很多
    if (ganRelation(ma.dayGan, mb.dayGan) === '相沖' && branchRelations(ma.dayZhi, mb.dayZhi).includes('六沖')) {
      remedies.push({ title: '化解：日柱天剋地沖（觀念差很多）', steps: ['重大決定先各自寫下想法和理由，交換看完再談。', '接受「我們想法不同」本身不是問題，問題是不肯聽完。', '找一個雙方都信任的長輩或朋友，大事卡住時請他當中間人。'] });
    }
    // 一方是另一方的忌神：相處容易累
    const tired = [[ma, mb], [mb, ma]].filter(([x, y]) => x.ys && x.ys.avoid.includes(y.dm)).map(([x]) => x.name);
    if (tired.length) {
      remedies.push({ title: `化解：${tired.join('和')}相處容易累`, steps: ['各自保留獨處的時間，每週至少一個晚上做自己的事。', `${tired.join('、')}多接觸自己的喜用五行（命盤→八字可以看到喜用和幸運色），把能量補回來。`, '累的時候直接說「我需要休息一下」，不是不愛，是充電。'] });
    }
    // 喜用相生：一方的日主生另一方的日主（誰照顧誰）
    if (SHENG[ma.dm] === mb.dm || SHENG[mb.dm] === ma.dm) {
      const giver = SHENG[ma.dm] === mb.dm ? ma.name : mb.name;
      boosts.push(`${giver}天生比較會照顧對方：被照顧的那方多說謝謝、也主動分擔，關係會更穩。`);
    }
    // 八字那一點的做法：有化解就用第一步（完整的步驟在「怎麼化解」），沒有就用加分的做法
    const baziFix = remedies.find((r) => /通關|生肖相沖|天剋地沖|相處容易累/.test(r.title));
    // 通關、生肖相沖的第一步是民俗說法，第二步才是具體做的事；其他化解第一步就是做法
    if (baziFix) baziPoint.so = baziFix.steps[/通關|生肖相沖/.test(baziFix.title) ? 1 : 0];
    else if (boosts.length) baziPoint.so = boosts.shift();
    else baziPoint.so = '一起出門、一起規劃的事多做，默契會越來越好。';
  }

  // 老師叮嚀（2026-12-13 口吻範本：配對講「怎麼說話」——「講話要修飾，婉轉一點」）：
  // 八字一方剋另一方 → 強的那方說話放軟；一方生另一方 → 被照顧的多說謝謝；同五行 → 吵架先停；其他照合不合的程度給一句。
  // 名字用畫面傳進來的稱呼（分享匿名時是 A、B），bazi.a、bazi.b 和 names 同一個順序
  const closing = closingOf({ bazi, level, names: [A, B] });

  // 今年要多體諒誰（交往中、已婚才講：還在認識不用背對方的流年）
  const thisYear = st === 'dating' ? [] : watch.filter((w) => w.items.length).map((w) => `${w.name}：${w.items[0]}`);

  const path = PATH[st];
  return {
    level,
    levelLabel: LEVELS.find((x) => x.id === level).label,
    pattern,
    verdict,
    closing,
    points: withSpan(points.slice(0, 6), pairSpan()),
    why: why.slice(0, 6),
    remedies: remedies.slice(0, 4),
    boosts: boosts.slice(0, 3),
    path: { title: path.title, lead: path.lead[level], checklist: path.checklist, rule: path.rule, help: st === 'married' ? path.help : null },
    thisYear,
    redFlags: RED_FLAGS,
    combos: combosFor(st, !!bazi),
  };
}

const LEVEL_CLOSING = {
  great: '底子好也要經營：想到對方的好，就當面說出來。',
  good: '小摩擦當下講開：說話婉轉一點，感情會越來越穩。',
  work: '話先修飾一下再出口：多一點耐心，磨合期過了就順。',
  hard: '你們要比別人多用一點心：講話放軟，先聽完再回，不急著爭對錯。',
};
function closingOf({ bazi, level, names: [A, B] }) {
  if (bazi && bazi.a && bazi.b) {
    const x = bazi.a.dm;
    const y = bazi.b.dm;
    if (KE[x] === y) return `${A}講話容易壓過${B}：說話放軟一點，先講好聽的，再講重點。`;
    if (KE[y] === x) return `${B}講話容易壓過${A}：說話放軟一點，先講好聽的，再講重點。`;
    if (SHENG[x] === y) return `${A}天生會照顧${B}：${B}要多說謝謝，有事兩個人一起扛。`;
    if (SHENG[y] === x) return `${B}天生會照顧${A}：${A}要多說謝謝，有事兩個人一起扛。`;
    if (x === y) return '兩個人個性像，吵架容易硬碰硬：先停十分鐘，再好好講。';
  }
  return LEVEL_CLOSING[level] || '';
}

/** 搭配看哪些工具（go：畫面要切去哪裡） */
function combosFor(status, hasBazi) {
  const list = [];
  if (status !== 'dating') list.push({ label: '家人關係', why: '同住怎麼分房間、全家誰幫誰', go: ['destiny', { tool: 'family' }] });
  list.push({ label: '開運佈置', why: hasBazi ? '臥室、桃花位怎麼擺，用通關的顏色布置' : '臥室、桃花位怎麼擺', go: ['destiny', { tool: 'fengshui' }] });
  if (status !== 'dating') list.push({ label: '人生時間軸', why: '看各自今年、明年的起伏，對方低潮的年份多體諒', go: ['destiny', { tool: 'liunian' }] });
  list.push({ label: '塔羅', why: '問一個具體的問題，例如「我們接下來三個月會怎樣」', go: ['oracle', { panel: 'tarot' }] });
  list.push({ label: '解惑', why: status === 'married' ? '卡在一件事（搬家、生小孩、誰換工作）時起一卦看做法' : '卡在一個決定（要不要繼續、要不要結婚）時起一卦看趨勢和做法', go: ['oracle', { panel: 'jiehuo' }] });
  return list;
}

/**
 * 兩個人都順的日子：兩人各自用 choose-days.js 的 chooseDays 算同一段日期，挑兩人都沒被排除、都不是要守的日子、分數都至少 60 的，
 * 依「比較低的那個分數」排（一方很順、一方很衰的日子不推薦）。
 * @param a chooseDays(...).days（第一個人）
 * @param b chooseDays(...).days（第二個人，同一段日期）
 * @param names 兩人的稱呼：擇日的理由寫的是「你的日支」，兩個人一起看時換成名字才知道是誰的
 */
export function sharedDays(a, b, n = 3, names = null) {
  const byIso = new Map(b.map((d) => [d.iso, d]));
  const out = [];
  for (const x of a) {
    const y = byIso.get(x.iso);
    if (!y || x.marks.length || y.marks.length || isBad(x.level) || isBad(y.level)) continue;
    const low = Math.min(x.score, y.score);
    if (low < 60) continue;
    // 農民曆宜忌是那一天的，兩人一樣：同一句只留一次
    const who = (r, k) => (names ? { ...r, text: r.text.replace(/你的/g, `${names[k]}的`) } : r);
    const reasons = [...x.reasons.filter((r) => r.tone === 'good').slice(0, 2).map((r) => who(r, 0)), ...y.reasons.filter((r) => r.tone === 'good').slice(0, 2).map((r) => who(r, 1))];
    out.push({ iso: x.iso, label: x.label, score: low, ganzhi: x.ganzhi, reasons: reasons.filter((r, i) => reasons.findIndex((q) => q.text === r.text) === i).slice(0, 2) });
  }
  return out.sort((p, q) => q.score - p.score || p.iso.localeCompare(q.iso)).slice(0, n);
}
