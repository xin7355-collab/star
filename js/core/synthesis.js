// 綜合解讀的「老師解盤」：把各系統的結果翻成一段結論，像老師看完整份命盤後當面講。
//
// 使用者回饋：「綜合解讀目前就是各別加起來的說明，我要的是你看得懂各項分析，然後去做一個解讀；
// 有用的整併就好，不用硬合併。」所以這裡的規則是：
// 1. 只有兩個以上系統一致的說法才寫進結論（血型性格是流行文化，算半個系統）；只有一個系統說的放在「參考」。
// 2. 做了興趣與性格測驗的話，測驗當裁判：命盤說你有、測驗說不像的特質，不寫成你的特質，改列在「說法不一致」。
// 3. 方向相反的特質（求穩／求變、理性／感性）兩邊都有人說，照實講，有測驗就看測驗偏哪邊。
// 4. 今年、這十年：各系統的訊號（reading.js 的 signals）對到同一組主題，好幾個系統點名同一件事才是重點。
//    今年的好壞只有一個答案（yearView）：主要看八字、紫微，和人生時間軸、運勢同一個等級（levels.js）；其餘各家列在依據裡參考。
// 純函式，可在 Node 測試（tests/synthesis.test.js）。文字由本 App 撰寫，命理僅供參考。
//
// 口吻（2026-12-12 使用者：「要像真的算命老師…專業還有明確簡單」，規範在 docs/specs/teacher-voice.md）：
// 卡片上不寫「3 個系統」「各系統」這種講程式怎麼算的字，改成直接點名「八字、紫微、占星…三家同斷」；
// 斷語不用「老師看你的…：」開場。規則（共識門檻、血型算半票、測驗當裁判）不變，只換講法。
// 年份後面括號實歲（使用者：「年份會發生的事情，都括弧幾歲」）：birthYear 是國曆出生年，沒給就只寫年份、不猜歲數。
// 看未滿 18 歲的孩子（2026-12-16）：判斷照舊，講法換成孩子的（synthesis-texts.js 的 YOUNG_SYN）。

import { TAGS, tagLabel, tagLove, joinParts } from './reading-texts.js';
import { verdictOf, TAG_CHECKS } from './trait-check.js';
import { RIASEC, RIASEC_ORDER } from './quiz.js';
import { yearAge, spanAge, lifeAt } from './age.js';
import { pickTop } from './master-pick.js';
import { natalSpan, decadeSpan, yearSpan, calendarYear, YEAR_RULE } from './span.js';
import { systemRole, backedByMain } from './system-roles.js';
import { combine, whyOf, sayOf, toneSide } from './levels.js';
import { TRAIT_TEXT, TENSIONS, RIASEC_TAG, THEME_FIX, THEME_USE, YOUNG_SYN, OLD_SYN } from './synthesis-texts.js';

const TAG_ORDER = Object.keys(TAGS);
// 血型性格沒有研究支持，只當流行文化參考：和一個系統一起說，還不夠算「好幾個系統一致」
const WEIGHT = { 血型: 0.5 };
const weightOf = (systems) => systems.reduce((a, s) => a + (WEIGHT[s] ?? 1), 0);
const LOVE_FATE = { low: '感情要主動經營，來得晚一點也沒關係', mid: '感情能自然發展，不用急', high: '異性緣好、機會多，選擇時多看人品' };
const FATE_CLAIM = { low: '緣分要主動經營', mid: '緣分能自然發展', high: '異性緣好、機會多' };
// 下一步大運的方向（結論只講方向，前後兩步的好壞寫在「為什麼」）
const NEXT_WORD = { good: '運勢轉順', bad: '要開始守', mixed: '運勢有起伏', neutral: '運勢轉平穩' };
const WEALTH = {
  pian: { claim: '財運：偏財有緣', meaning: '偏財是本業以外、看機會的錢（獎金、投資、副業），這類機會比一般人多。', so: '本業以外的機會可以接，但先設停損、只用閒錢；細節看「人生專題」的財運。' },
  zheng: { claim: '財運：正財型', meaning: '正財是穩定、可預期的錢（薪水、固定客戶），錢主要靠它慢慢累積。', so: '宜守穩定收入、做長期理財，忌投機；細節看「人生專題」的財運。' },
};
const TONE_WORD = { good: '順', bad: '辛苦', mixed: '好壞參半', neutral: '平穩' };
// 依據與限制（V2 第 2 批）：參與的每一家照哪一派算（代號見 sources.js 的 SCHOOLS）；紫微、瑪雅照設定的派別，由呼叫端傳 schools
// 八字這一家：特質用月令格局（GEJU_TAGS）、這十年和今年的好壞照喜用神的喜忌（預設扶抑法，可以改選），和八字老師卡同兩個流派
const SYS_SCHOOLS = { 占星: ['western'], 八字: ['fuyi', 'geju'], 生命靈數: ['numerology'], 血型: ['blood'] };
// 每一家從哪天換年、幾點換日（date-rules.js 的代號，V2 X6）：八字、紫微的命盤本身就要看，一定列；
// 其餘三家出生那一刻沒有換日的問題，有講今年才列（reading.js 的 yearSignals：占星、流年數照國曆年，流年印記從生日起）
const SYS_DATES = { 八字: ['bazi.year', 'bazi.birth'], 紫微: ['ziwei.year', 'ziwei.birth'] };
const YEAR_DATES = { 占星: ['western.year'], 生命靈數: ['numerology.year'], 瑪雅: ['maya.year'] };
const NUM = ['', '一', '兩', '三', '四', '五', '六', '七', '八', '九'];
/** 「三家同斷」：老師的講法。以前寫「3 個系統各自算」，使用者覺得像在講程式（2026-12-12） */
export const agree = (n) => `${NUM[n] || n}家同斷`;
// 依據最後是數字（「生命靈數 4」）又直接接中文時空一格：「生命靈數 4 都說到這一點」，不是「生命靈數 4都說到」（第二十七輪）
const spaceAfter = (t) => (/[0-9A-Za-z]$/.test(t) ? `${t} ` : t);
/** 「戊子大運」：signals 給的是「大運戊子」，老師習慣把干支放前面 */
const yunName = (source) => (/^大運./.test(source) ? `${source.slice(2)}大運` : source);

/**
 * 這十年的依據：八字大運的年份帶實歲（2020–2029（30–39 歲））；紫微大限的歲數本來就是虛歲（傳統排法），
 * 標「虛歲」，免得和年份後面的實歲混在一起看成同一種算法。
 */
function decadeText(d, birthYear) {
  const m = d.system === '八字' ? /^大運(.+)（(\d{4})–(\d{4})）$/.exec(d.source) : null;
  if (m) return `八字${m[1]}大運 ${spanAge(Number(m[2]), Number(m[3]), birthYear)}`;
  return `${d.system}${d.source.replace(/（(\d+)–(\d+) 歲）/, '（虛歲 $1–$2 歲）')}`;
}

/**
 * 來源依系統分組：「占星（太陽獅子座、上升牡羊座）、生命靈數 1」。
 * inner：要放進括號裡時改用「占星：金星獅子座；紫微：夫妻宮太陽」，避免括號裡再套括號
 */
function sourcesText(sources, inner = false) {
  const groups = new Map();
  for (const src of sources) {
    const [sys, ...rest] = src.split('：');
    const key = rest.length ? sys : src;
    if (!groups.has(key)) groups.set(key, []);
    if (rest.length) groups.get(key).push(rest.join('：'));
  }
  if (inner) return [...groups].map(([k, v]) => (v.length ? `${k}：${joinParts(v)}` : k)).join('；');
  return [...groups].map(([k, v]) => (v.length ? `${k}（${joinParts(v)}）` : k)).join('、');
}

/** 測驗對這個特質的結果（一句話） */
function checkText(c) {
  if (!c) return '';
  if (c.verdict === 'hit') return `測驗也說中（${c.detail}）`;
  if (c.verdict === 'half') return `測驗一半一半（${c.detail}）`;
  if (c.verdict === 'miss') return `測驗不像（${c.detail}）`;
  return '測驗量不到這一項';
}

/**
 * 依系統把同一個特質的票合起來；bySystem 留著每句是哪個系統說的（寫「三家同斷」時血型要分開講）。
 * life：被看的人的年紀，特質名稱照年紀講（tagLabel：孩子不寫「桃花多」「有財運、懂理財」，第二十二輪）
 */
function tally(entries, life = 'work') {
  const map = new Map();
  for (const { system, source, tags } of entries) {
    for (const tag of tags) {
      if (!tag) continue;
      if (!map.has(tag)) map.set(tag, { tag, systems: [], sources: [], bySystem: [] });
      const e = map.get(tag);
      if (!e.systems.includes(system)) e.systems.push(system);
      if (source) { e.sources.push(source); e.bySystem.push({ system, source }); }
    }
  }
  return [...map.values()].map((e) => ({ ...e, label: tagLabel(e.tag, life), weight: weightOf(e.systems) }));
}

/**
 * 特質的依據：「占星（上升處女座）、八字（日主壬水）、紫微（命宮天機），三家同斷」。
 * 血型是流行文化、只算半票，不算進「幾家」，放在後面另外講（不然會出現「四家同斷」把血型也當成一家命理）
 */
function agreeText(e) {
  const half = (s) => WEIGHT[s] !== undefined;
  const main = e.bySystem.filter((x) => !half(x.system)).map((x) => x.source);
  const side = e.bySystem.filter((x) => half(x.system)).map((x) => x.source);
  return `${sourcesText(main)}，${agree(e.systems.filter((s) => !half(s)).length)}${side.length ? `，${side.join('、')}也這樣說` : ''}`;
}

const byStrength = (score) => (a, b) => score(b) - score(a) || TAG_ORDER.indexOf(a.tag) - TAG_ORDER.indexOf(b.tag);

// 今年兩家以上點名要小心的事：老師叮嚀裡一句話講怎麼守（做法的細節在重點和「要注意的地方」）
const GUARD = {
  工作: '工作多確認一次', 錢: '錢守緊一點', 感情: '感情多溝通', 家庭: '多陪家人', 身體: '身體先顧好', 人際: '說話留三分',
  學習: '書照計畫讀', 變動: '大變動多準備', 表達: '話想過再說', 子女: '多聽孩子說', 自我: '別對自己太苛', 心情: '心情先顧好',
};
const GUARD_YOUNG = { ...GUARD, ...YOUNG_SYN.guard };
const GUARD_OLD = { ...GUARD, ...OLD_SYN.guard };

/** 沒有哪件事被兩家以上點名時，今年那一點的怎麼做（老師叮嚀講的是另一句，不重複） */
const YEAR_DO = { good: '計畫往前排一點', bad: '大事多準備、留餘地', mixed: '沒把握的事先試一小步', calm: '照平常的步調就好' };

/**
 * 今年怎麼看：主要看八字、紫微，等級和把握照 levels.js 的 combine（人生時間軸、運勢、交叉分析同一個答案）。
 * 2026-12-22 以前這裡把占星、生命靈數、瑪雅一起比，寫「：八字看辛苦，占星、生命靈數、瑪雅看順」：同一年在人生時間軸是「偏守」，
 * 這裡看起來像四家有三家說順。參考的幾家照樣列在依據裡，不影響等級。
 * @param {{system, tone, text}[]} signals reading.js 的 signals.year
 * @returns {object} combine 的結果，加上 overall（給老師叮嚀、顏色用：good／bad／mixed 好壞都有／calm 沒有明顯的好壞）、
 *   word（接在「2026 年（36 歲）」後面：「偏守：八字看要守，紫微沒有明顯的好壞」）
 */
export function yearView(signals) {
  const v = combine(signals.map((s) => ({ ...toneSide({ ...s, role: systemRole('year', s.system) }), text: s.text })));
  const why = whyOf(v) || '沒有明顯的好壞';
  return { ...v, overall: v.dir !== 'flat' ? v.dir : v.flat === 'calm' ? 'calm' : 'mixed', word: `${v.level}：${why}` };
}

/**
 * 換大運那一年的寫法：「2028 年（38 歲）」。交運日在今年（交運那一年、交運日之前，V2 A4）改寫「今年 8/10 」：
 * 不然「想做的事趁今年做：2028 年起要開始守」「2028 年前先存糧」講的是同一年、讀起來打架
 */
const turnWhen = (nextYun, year, birthYear) => (!nextYun ? ''
  : year && nextYun.next.startYear === year && nextYun.next.start ? `今年 ${nextYun.next.start.m}/${nextYun.next.start.d} ` : yearAge(nextYun.next.startYear, birthYear, ' 年'));

/**
 * 老師叮嚀（docs/specs/teacher-voice.md 的「收尾安撫」）：今年怎麼過、什麼時候換運。
 * 依今年怎麼看（yearView 的 overall、sure）、兩家以上點名要小心的事（hotBad）、三年內換大運（nextYun）組：
 * 壞的照講，叮嚀講怎麼守、哪一年轉；不是每個人都說「不用急」。
 * kid：看的是未滿 18 歲的孩子（不叫孩子「多存糧」「多聽孩子說」，改講功課、零用錢、基本功）；old：六十歲以上（講生活，不講存糧、工作）；
 * late：今年的流年剩不到三個月（lateInYear，11 月初到年底）。各家的「今年」到立春或春節才換，月曆上卻只剩幾天：還叫人「趁今年做」
 * 等於沒講（2026-12-27 做圖卡時發現），改寫到過年前；後面接著講換運那一年的，寫「先…」「趁現在…」，中間那一年才不會漏掉
 */
export function synthClosing({ overall, sure = 'high', hotBad = [], nextYun = null, birthYear = null, kid = false, old = false, year = null, late = false }) {
  const turn = nextYun ? nextYun.next.tone : null;
  const Y = turnWhen(nextYun, year, birthYear);
  const soon = Y.startsWith('今年');
  const now = late ? '過年前' : '今年';
  // 只有一家這樣說（偏順、偏守）：做法講得輕一點，不叫人全力衝、也不叫人什麼都別做
  const half = sure !== 'high';
  // 換運時已經 50 歲以上：不叫人「先把本事練好」（和八字、紫微的叮嚀同一個分法）
  const under50 = !nextYun || !Number.isInteger(birthYear) || nextYun.next.startYear - birthYear < 50;
  const guard = hotBad.length ? (kid ? GUARD_YOUNG : old ? GUARD_OLD : GUARD)[hotBad[0].theme] || '' : '';
  const turnBad = (head) => `${head}${kid ? YOUNG_SYN.store : old ? OLD_SYN.store : '多存糧'}：${Y}起要開始守。`;
  // 今年的好壞已經寫在三行結論（「2026 年（36 歲）整體偏順，最該花心思的是「錢」」）：叮嚀不再從「今年順：」「今年最要緊的是…」
  // 判一次（12/13 截圖：同一年的好壞連看兩遍，只是換了講法），只講做法；換運那一年也只講到時候怎麼做，不再說「轉順」
  if (overall === 'bad') {
    if (turn === 'good') return `${guard || (late ? '先穩著走' : '今年穩著走')}：守住就是贏，${Y}起再放手做。`;
    // 要守的一年後面接著要守的大運：叮嚀講哪一年起，三行結論就不用再寫一次（不然卡片超過 1.6 屏）
    if (turn === 'bad' && !guard) return turnBad(soon || late ? '趁現在' : '今年穩著走、');
    // 不寫「大決定多想一步」：這十年宜守成那一點的做法就是「重大決定多想一步」，那點進三行結論時叮嚀會重講（2026-12-15 大範圍掃描）
    return guard ? `${guard}：其他照步調走，守住就是贏。` : half ? `${now}穩著走：機會來了挑一件做，其餘守住。` : `${now}穩著走：不冒進、不硬撐，守住就是贏。`;
  }
  if (overall === 'good') return turn === 'bad' ? (soon ? `想做的事趁${Y}前做：之後要開始守。` : `想做的事趁${late ? '現在' : '今年'}做：${Y}起要開始守。`)
    : half ? `想做的事趁${now}做：一次做一件，留點餘力。` : `想做的事趁${now}做：拼一下就有成果。`;
  if (overall === 'mixed') {
    if (guard) return `${guard}：順的事趁勢做。`;
    // 不寫「順的事趁今年做」：同一句有「今年」又有「順」等於再判一次今年（restatedYear 會擋）
    if (turn === 'bad') return soon ? `推得動的事趁${Y}前做：之後要開始守。` : `推得動的事趁${late ? '現在' : '今年'}做：${Y}起要開始守。`;
    return turn === 'good' ? `卡住的事先放慢：${Y}起再放手做。` : '順的事趁勢做，卡住的事先放慢。';
  }
  if (turn === 'good') return under50 ? `先把本事練好：${Y}起就用得上。` : `照步調穩穩走：${Y}起再放手做。`;
  if (turn === 'bad') return turnBad('趁現在');
  return '把強項做深就好：不用急，穩穩累積。';
}

/**
 * 個性的共同點：兩家以上同斷（血型算半家）、測驗不反對的特質。主要看的系統（八字、紫微、占星）有說的排前面，
 * 再照強弱排（測驗也說中的多算一分）：以前只照強弱，288 位虛構人物有 17 位「最明顯的特質」只有生命靈數和瑪雅這樣說。
 * 綜合解讀和每個人的卡片（people-need.js 的 strengthsOf）共用：以前卡片的優點只看八字一家，
 * 和規格「兩家以上一致的長處」不合，也可能和同一個人的綜合解讀講得不一樣。
 * 方向相反的兩個特質（求穩／求變…）都過門檻時：有測驗就留測驗分數高的那一邊；沒有測驗兩邊都留，放在 tensions 交給呼叫的人照實講。
 * @param {{system:string, source?:string, tags:string[]}[]} said 每一家說了哪些特質
 * @param {object|null} quiz 興趣與性格測驗（sanitizeQuiz 過的）
 * @param {'young'|'work'|'old'} life 被看的人的年紀：只換特質名稱（label），哪幾項過門檻照算
 * @returns {{traits:object[], accepted:object[], contested:object[], tensions:{t:object, a:object, b:object, pick:object|null}[]}}
 *   traits：每個特質的票（含只有一家說的，綜合解讀列在「參考」）
 */
export function traitConsensus(said, quiz = null, life = 'work') {
  const traits = tally(said, life).map((e) => ({ ...e, check: quiz ? verdictOf(e.tag, quiz) : null }));
  const consensus = traits.filter((e) => e.weight >= 2);
  const contested = consensus.filter((e) => e.check && e.check.verdict === 'miss');
  const strength = byStrength((e) => e.weight + (e.check && e.check.verdict === 'hit' ? 1 : 0));
  let accepted = consensus.filter((e) => !contested.includes(e)).sort((a, b) => backedByMain('natal', b.systems) - backedByMain('natal', a.systems) || strength(a, b));
  const tensions = [];
  for (const t of TENSIONS) {
    const a = accepted.find((e) => e.tag === t.a);
    const b = accepted.find((e) => e.tag === t.b);
    if (!a || !b) continue;
    const pick = quiz && a.check.avg !== undefined && b.check.avg !== undefined && a.check.avg !== b.check.avg ? (a.check.avg > b.check.avg ? a : b) : null;
    tensions.push({ t, a, b, pick });
    if (pick) accepted = accepted.filter((e) => e !== (pick === a ? b : a));
  }
  return { traits, accepted, contested, tensions };
}

/**
 * @param reading buildReading 的結果（要有 said、signals）
 * @param {{quiz?:object|null, name?:string, year?:number, circular?:boolean, birthYear?:number|null, schools?:{ziwei?:string, maya?:string}}} o quiz：興趣與性格測驗（sanitizeQuiz 過的）；
 *   circular：出生時辰是用測驗推的（跟著時辰變的說法不算）；
 *   birthYear：國曆出生年（bazi.birthYear），有給才在年份後面寫「（42 歲）」。不能傳 pillarYear：1 月出生的人會多一歲；
 *   schools：紫微、瑪雅照設定排的是哪一派（sources.js 的 SCHOOLS 代號），「依據與限制」的流派照它寫；沒給就是預設的派別；
 *   noHour：沒有出生時間，「換年換日」不講 23 點後出生算哪一天；
 *   late：今年的流年剩不到三個月（age.js 的 lateInYear），叮嚀不叫人「趁今年做」
 */
export function synthesize(reading, { quiz = null, name = '你', year = null, circular = false, birthYear = null, schools = {}, noHour = false, late = false } = {}) {
  const W = name && name !== '你' ? name : '你';
  // 看別人時，「說法不一致」的裁判是平常相處看到的樣子（以前寫死「以你自己的經驗為準」，看媽媽的盤也叫你用自己的經驗判斷）
  const judge = W === '你' ? '以你自己的經驗為準' : '以平常相處看到的為準';
  // 未滿 18 歲（今年的實歲，和人生專題、我需要的人同一條線）：講法換成孩子的；沒有今年或出生年就照大人版
  const kid = Number.isInteger(year) && lifeAt(birthYear, year) === 'young';
  // 六十歲以上（同一條線）：工作、錢、感情的做法換成生活上的（以前看 81 歲的阿嬤寫「宜做跟人打交道的工作」「專一是功課」）
  const old = Number.isInteger(year) && lifeAt(birthYear, year) === 'old';
  const AGE = kid ? YOUNG_SYN : old ? OLD_SYN : null;
  // 特質名稱照年紀講（第二十二輪）：孩子不寫「有魅力、桃花多」「有財運、懂理財」，長輩不寫「桃花多」
  const life = kid ? 'young' : old ? 'old' : 'work';
  const FIX = kid ? YOUNG_SYN.fix : old ? { ...THEME_FIX, ...OLD_SYN.fix } : THEME_FIX;
  const USE = kid ? YOUNG_SYN.use : old ? { ...THEME_USE, ...OLD_SYN.use } : THEME_USE;
  const tn = (t) => (kid && YOUNG_SYN.theme[t]) || t;
  const fixOf = (t) => FIX[t];
  const useOf = (t) => USE[t];
  const traitOf = (tag) => (AGE ? { ...TRAIT_TEXT[tag], ...AGE.trait[tag] } : TRAIT_TEXT[tag]);
  const later = kid ? '長大後的' : '';
  // 時辰是用測驗推出來的：上升星座、紫微命宮是照測驗挑的，再拿來和測驗「互相證明」就是循環論證，整句不用
  const said = (reading.said || []).filter((x) => !(circular && x.hour));
  const sig = reading.signals || { year: [], career: [], loveStyle: [], loveFate: [], wealth: [], decade: [] };
  const systems = [...new Set(said.map((x) => x.system))];

  // ── 1. 個性：好幾個系統一致、測驗不反對的才算（每個人的卡片挑優點也用這一套）
  const { traits, accepted, contested, tensions } = traitConsensus(said, quiz, life);
  const conflicts = tensions.map(({ t, a, b, pick }) => `${t.text}（「${a.label}」：${a.systems.join('、')}；「${b.label}」：${b.systems.join('、')}）${pick ? `測驗比較偏「${pick.label}」，以它為主。` : `哪一邊比較像${W}，${judge}。`}`);
  for (const e of contested) {
    conflicts.push(`命盤說${W}「${e.label}」（${e.systems.join('、')}），${checkText(e.check)}：這一面還沒發揮出來，或被環境收起來了；${W === '你' ? '以你自己的感覺為準' : '以平常相處看到的為準'}，不用硬套。`);
  }
  // 命盤沒有一致的特質時，有測驗就用測驗最明顯的兩項（標明是測驗說的）
  let quizOnly = [];
  if (!accepted.length && quiz) {
    quizOnly = TAG_ORDER.filter((t) => TAG_CHECKS[t]).map((tag) => ({ tag, label: TAGS[tag].label, ...verdictOf(tag, quiz) }))
      .filter((x) => x.verdict === 'hit').sort((a, b) => b.avg - a.avg).slice(0, 2);
  }
  const core = accepted.slice(0, 2);
  const lead = core.length ? core : quizOnly;
  // 測驗說不像的特質，事業、感情的結論也不用（不只是個性的共同點）
  const vetoed = (tag) => !!quiz && verdictOf(tag, quiz).verdict === 'miss';

  // ── 2. 事業：個性的票＋事業專屬的指標（紫微官祿、天頂、八字格局）＋興趣測驗最高的類型
  const careerEntries = [...said, ...sig.career];
  if (quiz && quiz.riasec) {
    const top = RIASEC_ORDER.filter((k) => quiz.riasec[k] >= 60).sort((a, b) => quiz.riasec[b] - quiz.riasec[a]).slice(0, 2);
    for (const k of top) if (RIASEC_TAG[k]) careerEntries.push({ system: '測驗', source: `測驗：${RIASEC[k].name} ${quiz.riasec[k]}`, tags: [RIASEC_TAG[k]] });
  }
  const careerTop = tally(careerEntries).filter((e) => e.weight >= 2 && !vetoed(e.tag))
    .sort(byStrength((e) => e.weight)).slice(0, 2);

  // ── 3. 感情：愛的方式（金星、夫妻宮主星、個性）＋緣分（八字配偶星、紫微夫妻宮）兩邊一致才講
  // 至少要有一個感情專屬的指標（金星或夫妻宮）支持：只有個性的票，講的是個性不是感情
  const loveTags = new Set(sig.loveStyle.flatMap((x) => x.tags));
  const loveTop = tally([...sig.loveStyle, ...said.filter((x) => accepted.some((e) => x.tags.includes(e.tag)))])
    .filter((e) => e.weight >= 2 && loveTags.has(e.tag) && !vetoed(e.tag)).sort(byStrength((e) => e.weight))[0] || null;
  const fates = sig.loveFate;
  let fate = null;
  if (fates.length >= 2) {
    if (fates.every((f) => f.level === fates[0].level)) fate = { level: fates[0].level, by: fates };
    else if (fates.some((f) => f.level === 'low') && fates.some((f) => f.level === 'high')) {
      conflicts.push(`${later}感情緣分：${fates.map((f) => `${f.system}說${f.source}`).join('、')}，兩家說法相反；以實際相處為準。`);
    }
  }

  // ── 4. 財運：八字和紫微都說偏財（或都說正財）才下結論
  const wealthVotes = sig.wealth.filter((w) => w.kind === 'pian' || w.kind === 'zheng');
  let wealth = null;
  if (wealthVotes.length >= 2) {
    if (wealthVotes.every((w) => w.kind === wealthVotes[0].kind)) wealth = { kind: wealthVotes[0].kind, by: wealthVotes };
    else conflicts.push(`${later}財運：${wealthVotes.map((w) => `${w.system}看是${w.kind === 'pian' ? '偏財' : '正財'}（${w.source}）`).join('、')}。說法不同時，${kid ? '將來以本業' : old ? '以固定收入' : '以本業'}為主、偏財當額外。`);
  }

  // ── 5. 今年：整體好壞＋被兩個以上系統點名的主題
  const themes = new Map();
  const mark = (theme, pol, system, reason) => {
    if (!themes.has(theme)) themes.set(theme, { theme, good: [], bad: [], focus: [] });
    themes.get(theme)[pol].push({ system, reason });
  };
  for (const s of sig.year) {
    // 同一個系統對同一件事又說好又說壞（例如偏財是妻星、流年又沖日柱）：算「有變數」，不重複計
    for (const t of s.good) mark(t, s.bad.includes(t) ? 'focus' : 'good', s.system, s.reasons && s.reasons[t]);
    for (const t of s.bad) if (!s.good.includes(t)) mark(t, 'bad', s.system, s.reasons && s.reasons[t]);
    for (const t of s.focus) mark(t, 'focus', s.system, s.reasons && s.reasons[t]);
  }
  const view = yearView(sig.year);
  const { overall } = view;
  const T = [...themes.values()].map((t) => ({ ...t, all: [...t.good, ...t.bad, ...t.focus] }));
  const hotBad = T.filter((t) => t.bad.length >= 2).sort((a, b) => b.bad.length - a.bad.length);
  const hotGood = T.filter((t) => t.good.length >= 2 && !hotBad.includes(t)).sort((a, b) => b.good.length - a.good.length);
  const hotFocus = T.filter((t) => !hotBad.includes(t) && !hotGood.includes(t) && new Set(t.all.map((x) => x.system)).size >= 2);
  const evid = (list) => list.map((x) => (x.reason ? `${x.system}：${x.reason}` : x.system)).join('；');

  // ── 6. 這十年：八字大運和紫微大限說法一致才講
  let decade = null;
  const dec = sig.decade;
  if (dec.length >= 2 && dec.every((d) => d.tone === dec[0].tone) && (dec[0].tone === 'good' || dec[0].tone === 'bad')) decade = { tone: dec[0].tone, by: dec };
  else if (dec.length >= 2 && dec.some((d) => d.tone === 'good') && dec.some((d) => d.tone === 'bad')) {
    conflicts.push(`這十年：${dec.map((d) => `${decadeText(d, birthYear)}看${TONE_WORD[d.tone]}`).join('、')}，兩家說法相反；逐年的細節看「人生時間軸」。`);
  }
  // 下一步在今年交運也算（V2 A4）：目前大運照交運日算，交運那一年的交運日之前，下一步的起運年就是今年
  const nextYun = dec.find((d) => d.system === '八字' && d.next && year && d.next.startYear - year <= 3 && d.next.startYear >= year && d.next.tone !== d.tone);

  // ── 斷語：一句話（最明顯的特質、適合的工作、今年）；每一件事的原因和做法逐點寫在 points。
  // 使用者回饋（2026-11-29）：以前斷語把依據的標籤串成一段、依據再講一次同一句，讀起來像在唸標題，
  // 真正的原因要到依據裡才看得到。現在斷語只講結論，原因寫在每一點底下，依據只放細節。
  const yearLabel = year ? yearAge(year, birthYear, ' 年') : '今年';
  const yearWord = view.word;
  // 長輩的魅力特質不寫「靠個人魅力的事」（第二十三輪，OLD_SYN.trait 的 job）
  const jobs = (careerTop.length ? careerTop : lead).map((e) => traitOf(e.tag).job);
  // 孩子的工作是將來的事（以前看六歲小孩寫「宜做跟人打交道的工作」）；長輩講平常做的事（判斷同一組）
  const fit = old ? `平常宜多做${jobs.join('，或')}的事` : `${kid ? '將來' : ''}宜做${jobs.join('，或')}的工作`;
  let head;
  if (core.length) head = `${W}命中最明顯的是「${core[0].label}」${core[1] ? `和「${core[1].label}」` : ''}，${fit}`;
  else if (quizOnly.length) head = `${W}的命盤沒有兩家同斷的特質，先以測驗最明顯的「${quizOnly.map((x) => x.label).join('」「')}」為準，${fit}`;
  else head = `${W}的個性多面，命盤沒有兩家同斷的特質，不宜用一句話定型`;
  // 斷語講了特質和工作方向：特質那幾點和工作方向那一點標 inVerdict，三行結論不再列（2026-12-15：斷語「最明顯的是「愛思考、會分析」…
  // 宜做動腦分析、規劃…的工作」下面第一行是「最明顯的特質：「愛思考、會分析」」，怎麼做是「工作挑「動腦分析、規劃」的」）
  const saysJob = lead.length > 0;
  // 有今年的訊號就有「今年」那一點（top，三行結論一定列），它的標題就是「2026 年（36 歲）整體偏順…」：
  // 斷語再接一次，加上老師叮嚀的「今年順：…」，畫面上同一件事連講三次（12/13 截圖：好壞參半、整體平穩的人是逐字一樣）。
  // 存到紀錄的摘要（summary）沒有三行結論可以對照，照舊接今年
  const summary = `${head}；${yearLabel}${yearWord}。`;
  const verdict = sig.year.length ? `${head}。` : summary;
  // 圖卡（core/overview.js）用：特質、適合做什麼、最大的功課和怎麼改、今年的機會與要小心的事，各自一段，版面自己排
  const brief = {
    traits: lead.map((e) => e.label),
    fit: lead.length ? fit : '',
    lesson: lead.length ? traitOf(lead[0].tag).riskShort : '',
    fix: lead.length ? traitOf(lead[0].tag).fix[0] : '',
    chance: hotGood.map((t) => tn(t.theme)),
    care: hotBad.map((t) => tn(t.theme)),
  };
  // 整本報告（core/report.js）的「個性」那一章用：長處、怎麼發揮、要防的、怎麼改，和老師卡、盲點那幾段同一份文字。
  // 大人怎麼發揮就是斷語的「宜做…的工作」，不重講；pull：兩股方向相反的力量都在
  const detail = {
    traits: lead.map((e) => ({ label: e.label, edge: TRAIT_TEXT[e.tag].edge.replace(/你/g, W), use: AGE ? AGE.grow[e.tag] : '', risk: traitOf(e.tag).risk, fix: [...traitOf(e.tag).fix] })),
    pull: tensions.map(({ t, pick }) => ({ text: t.text, pick: pick ? pick.label : '' })),
  };

  // ── 重點：每一點是「結論＋為什麼（哪幾個系統、哪一項）＋怎麼做」
  const points = [];
  // top：三行結論（master-pick.js 的 pickTop）列哪幾點。斷語已經講了特質和工作方向（inVerdict），三行講斷語沒講的：
  // 錢、感情、今年怎麼做（12/8 介面盤點 #231；2026-12-15 特質和工作方向不再進三行）
  for (const e of core) {
    points.push({
      ...natalSpan(),
      inVerdict: true,
      tone: 'good',
      claim: `最明顯的特質：「${e.label}」`,
      because: `${agreeText(e)}${e.check ? `；${checkText(e.check)}` : ''}。好處是${TRAIT_TEXT[e.tag].edge.replace(/你/g, W)}。`,
      so: AGE ? AGE.grow[e.tag] : `工作挑「${TRAIT_TEXT[e.tag].job}」的，最能做出成績。`,
    });
  }
  for (const x of quizOnly) {
    points.push({
      ...natalSpan(),
      inVerdict: true,
      tone: 'info',
      claim: `測驗最明顯：「${x.label}」`,
      because: `命盤上沒有兩家同斷的特質；${W}的測驗這一項最突出（${x.detail}），先以測驗為準。`,
      so: AGE ? AGE.grow[x.tag] : `工作挑「${TRAIT_TEXT[x.tag].job}」的，最能發揮。`,
    });
  }
  if (careerTop.length) {
    const [c, c2] = careerTop;
    points.push({
      ...natalSpan(),
      inVerdict: saysJob,
      tone: 'info',
      claim: `${AGE ? AGE.career.lead : '適合的工作方向：'}${TAGS[c.tag].career}`,
      // 「都指向這一類」不寫成「三家同斷」：事業的票可能有興趣測驗，測驗不是命理的一家
      because: `${spaceAfter(sourcesText(c.sources))}都指向這一類${c2 ? `；其次是「${TAGS[c2.tag].career}」（${c2.systems.join('、')}）` : ''}。`,
      so: AGE ? AGE.career.so : '具體的職業、真實薪資和準備度，看「工作與未來方向」。',
    });
  } else {
    points.push({
      ...natalSpan(),
      // 斷語已經用個性給了工作方向時，這一點留在完整解讀，不在三行結論和斷語唱反調
      inVerdict: saysJob,
      tone: 'info',
      claim: AGE ? AGE.career.none : '工作方向：命盤沒有一致的答案',
      // 有測驗時，測驗說不像的方向也會被拿掉（不一定是各說各話），括號講清楚，不讓人以為命盤完全沒交集
      because: `沒有兩家指向同一類工作${quiz ? '（測驗說不像的不算）' : ''}，先不下結論。`,
      so: AGE ? (quiz ? AGE.career.noneQuizSo : AGE.career.noneSo)
        : quiz ? '看「工作與未來方向」的綜合推薦，測驗結果一併參考。' : '做「興趣與性格測驗」，或看「工作與未來方向」的綜合推薦。',
    });
  }
  if (wealth) {
    // 孩子：財運照講、標明是長大以後，怎麼做講現在學存錢（大人版講停損、閒錢、長期理財）；長輩講退休金、存款守穩
    const w = AGE ? { ...WEALTH[wealth.kind], ...AGE.wealth[wealth.kind] } : WEALTH[wealth.kind];
    points.push({ ...natalSpan(), top: true, tone: 'info', claim: w.claim, because: `八字和紫微都這樣看（${wealth.by.map((x) => `${x.system}：${x.source}`).join('；')}）。${w.meaning}`, so: w.so });
  }
  if (loveTop || fate) {
    // 愛的方式是斷語點名過的特質時，標題不再寫一次特質名稱，改講它在感情裡的樣子（2026-12-15：斷語「最明顯的是「愛思考、會分析」」
    // 下面又是「感情裡「愛思考、會分析」」）；那句話的後半（做法）放在怎麼做
    const named = !!loveTop && core.some((e) => e.tag === loveTop.tag);
    // 長輩的感情就是現在：tagLove 換掉「桃花旺」；孩子這段標明「長大後的感情」，照原句
    const [loveHead, ...loveRest] = loveTop ? tagLove(loveTop.tag, life).split('，') : [''];
    const style = !loveTop ? '' : named ? loveHead.replace(/^(感情上|對感情)/, '') : `「${tagLabel(loveTop.tag, life)}」`;
    // 怎麼做最多兩件事：愛的方式、緣分各一句；只有一句時才補「兩個人合不合」的去處
    const steps = [loveTop && (named ? loveRest.join('，') : TAGS[loveTop.tag].love), fate && LOVE_FATE[fate.level]].filter(Boolean);
    if (steps.length < 2) steps.push('兩個人合不合，用「占卜 → 配對」一起看');
    // 孩子：感情是長大以後的事（以前看六歲小孩寫「專一是功課；兩個人合不合，用「占卜 → 配對」一起看」）
    const lead2 = kid ? YOUNG_SYN.love.lead : named ? '感情：' : '感情裡';
    points.push({
      ...natalSpan(),
      tone: fate && fate.level === 'low' ? 'info' : 'good',
      claim: style && fate ? `${lead2}${style}，${FATE_CLAIM[fate.level]}` : style ? `${lead2}${style}` : `${kid ? YOUNG_SYN.love.lead : '感情：'}${FATE_CLAIM[fate.level]}`,
      because: `${[loveTop && `愛的方式：${spaceAfter(sourcesText(loveTop.sources))}都說到這一點`, fate && `緣分：${fate.by.map((f) => `${f.system}${f.source}`).join('、')}，${agree(fate.by.length)}`].filter(Boolean).join('；')}。`,
      so: AGE ? AGE.love.so : `${steps.join('；')}。`,
    });
  }
  // 今年：哪幾家看順、看辛苦，各自的原因；被兩家以上點名的事（同一件事有人說相反也寫出來）
  const sysOf = (list) => [...new Set(list.map((x) => x.system))].join('、');
  const evidOf = (list) => list.map((x) => (x.reason ? `${x.system}（${x.reason}）` : x.system)).join('、');
  let yearPoint = null;
  if (sig.year.length) {
    // 主要看的兩家：標題已經寫怎麼看，這裡只寫依據；參考的幾家有方向的才列，連怎麼看一起寫
    const basisText = (x) => (x.text ? x.text.replace(/你/g, W) : '');
    const mainText = view.sides.filter((x) => x.role === 'main' && x.text).map((x) => `${x.system}：${basisText(x)}`).join('；');
    const aidText = view.sides.filter((x) => x.role === 'aid' && (x.dir !== 'flat' || x.mixed)).map((x) => `${x.system}${sayOf(x)}${x.text ? `，${basisText(x)}` : ''}`).join('；');
    const tones = [mainText, aidText && `參考：${aidText}`].filter(Boolean).join('。');
    const against = (list, word) => (list.length ? `，${evidOf(list)}${word}` : '');
    const named = [
      ...hotBad.map((t) => `「${tn(t.theme)}」：${evidOf(t.bad)}都點名要小心${against(t.good, '說有機會')}`),
      ...hotGood.map((t) => `「${tn(t.theme)}」：${evidOf(t.good)}都點名有機會${against(t.bad, '說要小心')}`),
      ...hotFocus.map((t) => `「${tn(t.theme)}」有變數：${sysOf(t.all)}都提到`),
    ];
    // 沒有一件事兩家同時點名：點名是哪幾家點的，不籠統寫「各系統」
    const pointers = [...new Set(T.flatMap((t) => t.all.map((x) => x.system)))];
    const quiet = pointers.length >= 2 ? `${pointers.join('、')}點到的事各不相同，沒有一件兩家同時點名。`
      : pointers.length ? `只有${pointers[0]}點到具體的事，沒有第二家印證。` : '沒有哪一件事被特別點名。';
    const useTheme = !hotBad.length && hotGood.length && useOf(hotGood[0].theme) ? hotGood[0].theme : null;
    // 最要緊的那件事放在怎麼做的開頭：標題要寫等級和哪一家怎麼看，再接就超過 40 字
    const theme = hotBad.length ? `最該花心思的是「${tn(hotBad[0].theme)}」` : hotGood.length ? `最有機會的是「${tn(hotGood[0].theme)}」` : '';
    const todoYear = hotBad.length && fixOf(hotBad[0].theme) ? fixOf(hotBad[0].theme)[0] : useTheme ? useOf(useTheme) : '';
    yearPoint = {
      // 標題的「2026 年（36 歲）」就是這個期間；各家的一年從哪天起不同，寫在依據與限制
      ...yearSpan([year], { label: yearLabel, rule: YEAR_RULE.mixed, ...calendarYear(year) }),
      top: true,
      tone: overall === 'good' || overall === 'bad' ? overall : 'info',
      claim: `${yearLabel}${yearWord}`,
      because: `${tones ? `${tones}。` : ''}${named.length ? `${named.join('；')}。` : quiet}`,
      so: todoYear ? `${theme}。${todoYear}` : `${YEAR_DO[overall]}；每個月的起伏看「運勢」，逐年的細節看「人生時間軸」。`,
      // 外面三行的短版（sumSo）：去哪裡看細節留在完整解讀
      ...(todoYear ? {} : { sumSo: `${YEAR_DO[overall]}。` }),
      useTheme,
    };
    points.push(yearPoint);
  }
  // 老師叮嚀先組好：今年那一點併進換大運的做法時，要知道叮嚀是不是已經講了換運那一年
  let closing = synthClosing({ overall, sure: view.sure, hotBad, nextYun, birthYear, kid, old, year, late });
  if (decade || nextYun) {
    const parts = [];
    const steps = [];
    if (decade) {
      parts.push(`${decade.by.map((d) => decadeText(d, birthYear)).join('、')}都看${TONE_WORD[decade.tone]}`);
      steps.push(AGE ? AGE.decade[decade.tone] : decade.tone === 'good' ? '大事（創業、換跑道、置產）排在這十年做' : '這十年宜守成、累積實力，重大決定多想一步');
    }
    // 換大運的年份：年份後面寫那一年的實歲（和人生時間軸同一個算法），大運本身照傳統的虛歲另外標，這裡不混寫；今年交運寫月日
    const Y = turnWhen(nextYun, year, birthYear);
    const turnStep = !nextYun ? null : nextYun.next.tone === 'bad' ? (AGE ? AGE.turnBad(Y) : `${Y}前先存糧、打底：存好緊急預備金、把專業做穩`)
      : nextYun.next.tone === 'good' ? `${Y}起運勢轉好：現在先準備，機會來了接得住` : `${Y}前把手上的事收好尾，換運時從容一點`;
    if (nextYun) {
      parts.push(`八字的大運是每 10 年換一次的運勢階段：現在這步大運${TONE_WORD[nextYun.tone]}，${Y}起換${yunName(nextYun.next.source)}，轉為${TONE_WORD[nextYun.next.tone]}`);
      steps.push(turnStep);
    }
    // 這十年的期間照八字這步大運的交運日（紫微大限照虛歲換，起訖和它不同，寫在依據與限制）
    const d8 = dec.find((d) => d.system === '八字');
    const decade8 = decadeSpan(d8 ? decadeText(d8, birthYear) : '這十年', d8 && d8.start, d8 && d8.end);
    const dp = {
      ...decade8,
      tone: decade ? (decade.tone === 'good' ? 'good' : 'bad') : nextYun.next.tone === 'bad' ? 'bad' : nextYun.next.tone === 'good' ? 'good' : 'info',
      claim: decade ? `這十年${decade.tone === 'good' ? '整體順' : '以守為主'}${nextYun ? `，${Y}起換運` : ''}` : `${Y}起換大運，${NEXT_WORD[nextYun.next.tone] || '運勢有變化'}`,
      because: `${parts.join('；')}。`,
      so: `${steps.join('；')}。`,
    };
    // 最多 6 點：放不下時併進今年那一點（同樣是「時機」）
    if (points.length < 6 || !yearPoint) {
      points.push(dp);
      // 換大運這一點進了三行結論，換運那一年就看得到了：叮嚀改講今年怎麼做，不再報那一年
      // （2026-12-15 大範圍掃描：「2027 年（65 歲）起換大運，運勢轉順」下面叮嚀又是「…2027 年（65 歲）起再放手做」；
      // 特質那一點不進三行之後，換大運這一點更常進三行）。這一點只在完整解讀時，叮嚀照舊講那一年，寧可重複不漏講
      if (nextYun && pickTop(points).includes(dp)) closing = synthClosing({ overall, sure: view.sure, hotBad, nextYun: null, birthYear, kid, old, year, late });
    } else {
      const sep = /[。！？]$/.test(yearPoint.so) ? '' : '。';
      // 外面三行只加換運那一年的一小句，老師叮嚀講過那一年就連這句也不加；這十年的做法、怎麼準備留在完整解讀。
      // 以前全部接在今年的「怎麼做」後面：同一年看得到的地方講兩次，24 位虛構人物有一半的卡片超過 1.6 屏
      const turnShort = turnStep && !closing.includes(Y) ? `${turnStep.split(/[：，]/)[0]}。` : '';
      yearPoint.sumSo = `${yearPoint.sumSo || yearPoint.so}${turnShort}`;
      yearPoint.because += `另外，${dp.because}`;
      yearPoint.so += `${sep}${dp.so}`;
      // 標題講的是今年（scale 照舊是年），併進來的換大運另外記十年的期間
      yearPoint.also = [decade8];
    }
  }

  // ── 細節（收起來）：今年只有一個系統提到的事和原因；被兩個以上系統點名的已經寫在重點裡
  const hot = new Set([...hotBad, ...hotGood, ...hotFocus].map((t) => t.theme));
  const why = [];
  for (const s of sig.year) {
    const seen = new Set();
    const parts = [];
    const add = (t, word) => {
      if (hot.has(t) || seen.has(t)) return;
      seen.add(t);
      parts.push(`${tn(t)}${word}${s.reasons && s.reasons[t] ? `（${s.reasons[t]}）` : ''}`);
    };
    for (const t of s.good) add(t, s.bad.includes(t) ? '有變數' : '有機會');
    for (const t of s.bad) add(t, '要小心');
    for (const t of s.focus) add(t, '有變數');
    if (parts.length) why.push({ tone: s.tone === 'good' ? 'good' : s.tone === 'bad' ? 'bad' : 'info', text: `${yearLabel}只有${s.system}提到：${parts.join('、')}。` });
  }

  // ── 化解：最大的盲點、今年最該小心的事
  const remedies = [];
  // 盲點的完整說法放在標題，底下只列做法：以前第一步是把標題再說一次（文案稽核的「唸標題」）
  for (const e of lead.slice(0, 2)) remedies.push({ title: `盲點：${traitOf(e.tag).risk}`, steps: [...traitOf(e.tag).fix] });
  if (hotBad.length) remedies.push({ title: `${yearLabel}要小心：${tn(hotBad[0].theme)}`, steps: fixOf(hotBad[0].theme) || [] });
  // 加分：重點裡沒用到的「今年有機會」主題（第一個已經寫在今年那一點的做法裡）
  const boosts = [];
  for (const t of hotGood) if (useOf(t.theme) && (!yearPoint || t.theme !== yearPoint.useTheme)) boosts.push(`${yearLabel}${useOf(t.theme)}`);
  if (yearPoint) delete yearPoint.useTheme;

  // 只有一個系統說的（沒寫進結論），列出來參考
  const singles = traits.filter((e) => e.weight < 2).sort(byStrength((e) => e.weight))
    .map((e) => ({ label: e.label, text: `${sourcesText(e.sources)}${e.systems.length > 1 ? '（血型只算一半，不足兩家同斷）' : ''}` }));

  // ── 依據與限制（V2 第 2 批，放在「看完整解讀」最後）：兩家同斷、血型算半家、測驗當裁判已經寫在「老師解盤怎麼整合的」，
  // 這裡只寫各家的流派、從哪天換年，和兩個容易誤會的地方：「今年」各家的起點不同、八字大運和紫微大限的十年起訖不同
  const schoolOf = { ...SYS_SCHOOLS, 紫微: [schools.ziwei || 'ziwei-default'], 瑪雅: [schools.maya || 'maya-dreamspell'] };
  const yearSys = new Set(sig.year.map((s) => s.system));
  const limits = [];
  // 只有一家講今年時沒有起點不一樣的問題（生命靈數每個人都有，實際上一定有兩家以上）
  if (yearSys.size > 1) limits.push('「今年」各家的起點不同，放在一起看的是這一年的大方向。');
  const turning = ['占星', '瑪雅'].filter((x) => yearSys.has(x));
  if (turning.length) limits.push(`${turning.join('、')}一年裡會換，照日期分開看；順或辛苦的日子加起來不到四個月，不算這一年的好壞。`);
  if (dec.some((d) => d.system === '八字') && dec.some((d) => d.system === '紫微')) limits.push('八字大運照交運日換、紫微大限照虛歲換，兩家的十年起訖不同；兩家都看順或都看守，才寫成這十年的結論。');
  // 出處：只有八字的格局有古書可查（其餘各家沒有古籍出處，不硬湊）
  const basis = {
    schools: [...new Set(systems.flatMap((s) => schoolOf[s] || []))],
    cites: systems.includes('八字') ? ['bazi:格局'] : [],
    dates: systems.flatMap((s) => SYS_DATES[s] || (yearSys.has(s) && YEAR_DATES[s]) || []).filter((k) => !noHour || !k.endsWith('.birth')),
    limits,
  };

  const notes = circular && (reading.said || []).some((x) => x.hour)
    ? ['出生時間是用測驗推的：上升星座、紫微命宮就是照測驗挑出來的，本來就會像測驗，這裡不拿來當證據。']
    : [];
  return {
    notes,
    badge: core.length ? { text: `核心：${core[0].label.split('、')[0]}`, cls: 'good' } : { text: '說法分散', cls: 'alt' },
    verdict,
    summary,
    closing,
    points,
    why,
    remedies: remedies.slice(0, 3),
    boosts,
    conflicts,
    singles,
    systems,
    core: core.map((e) => e.tag),
    brief,
    detail,
    basis,
    year: { level: view.level, sure: view.sure, overall, hotBad: hotBad.map((t) => t.theme), hotGood: hotGood.map((t) => t.theme), focus: hotFocus.map((t) => t.theme) },
    // 畫面用：看孩子、長輩時「搭配看」的說明也跟著換（工作與未來方向講將來或擅長的領域，不講薪水）
    young: kid,
    old,
  };
}
