// 我需要的人（2026-12-15 使用者：「我人生中需要哪些人？」）：從八字看一個人需要哪五種人、各對他多重要、
// 名單上誰是哪一種、這十年和下個十年哪一種人緣分多、卡關時先找誰。
//
// ・五種人照十神分（台灣常見的人事看法）：生日主的印、和日主同五行的比劫、日主生的食傷、日主剋的財、剋日主的官殺。
// ・重不重要照喜用、不照數量（和八字卡、貴人專題同一套，people-texts.js 開頭有王小明的例子）：
//   第一喜用那一類「最需要」、第二喜用「也需要」、忌神那幾類「適量就好」、其他「平常」。
// ・名單上誰是哪一種：對方的日主五行對我是哪一類（他的日主生我＝印…）。只加好的記號：天乙貴人生肖（日干、年干都查，
//   和貴人專題同一張表）、生肖六合／半合／拱合。不給人貼負面標籤：適量就好的那幾類只講類別、不列名字（使用者 12/15 規格）。
// ・人生階段看大運天干的十神（和八字卡「接下來十年的主題」同一個取法），大運歲數照傳統標虛歲。
// ・五種人對生活領域、卡關先找誰是 App 整理的對照（people-texts.js 的 domainsFor：孩子另一張），畫面要標明；老師卡只講命理依據。
// ・講法照被看的那個人的年紀（lifeOf：學齡前、上學的孩子、上班年紀、六十歲以上四段）：五種人的名字、盲點、叮嚀都跟著換。
// ・弱點要誰補（#285）：命盤裡太多（又是忌神）、太少（又是喜用）的那一類就是盲點；盲點的白話、要找哪種個性是 App 整理，
//   名單上誰補得到看對方的優點（strengthsOf，四家兩家以上同斷）和對方是哪一類（matchPerson）。
// ・老師卡講這個人自己的事（12/15 使用者：「我怎麼覺得你每個人講的都差不多」）：判斷照舊，三行結論改講他的盲點、
//   命盤裡這一類多還是少、哪一段大運遇得到；看別人的頁面「怎麼做」對看的人說（你能替他做什麼），名字只在斷語出現一次。

import { roleOf, tooMuchOf } from './master-texts.js';
import { TIANYI, GAN_WX, branchRelations } from './bazi.js';
import { ZHI, SHENGXIAO } from './calendar.js';
import { SHISHEN_GROUPS, DAYMASTER, LIFEPATH_DETAIL, SEAL_TAGS, SIGN_DETAIL, tagLabel } from './reading-texts.js';
import { dominantShishen } from './reading.js';
import { traitConsensus, agree } from './synthesis.js';
import { TRAIT_TEXT, synOf } from './synthesis-texts.js';
import { SIGNS, mainSunSign } from './zodiac.js';
import { lifePath } from './numerology.js';
import { mayaKin } from './maya-kin.js';
import { BLOOD } from './blood.js';
import { yearAge, spanAge, lifeAt, isKid } from './age.js';
import { natalSpan, withSpan } from './span.js';
import {
  ROLE_PEOPLE, ROLE_NAME, ROLE_BRIEF, ROLE_GIVE, ENOUGH_PEOPLE, NEED_CLOSING, STAGE_TEXT, QUICK_TIP, LEVEL_TEXT, GAN_CARD, GAN_TOT, say, domainsFor, starOf, whoOf,
  enoughBrief, enoughName,
  WEAK_MUCH, WEAK_LACK, WEAK_WANT, WEAK_DAYUN, FIX_GIVE, COUNT_SAID, HELP_OTHER, OTHER_CLOSING, YOU_CLOSING, YOU_LINE, GIVE_TIP, KID_NAME, KID_TIP,
  KID_GIVE, KID_HELP,
} from './people-texts.js';

/** 五種人的固定順序（重要度一樣時照這個排） */
export const PEOPLE_ROLES = ['印', '比劫', '食傷', '財', '官殺'];
const RANK = { need: 0, also: 1, normal: 2, enough: 3 };
const HE = ['六合', '半合', '拱合'];
const WX5 = ['木', '火', '土', '金', '水'];
const groupOf = (ss) => Object.keys(SHISHEN_GROUPS).find((g) => SHISHEN_GROUPS[g].members.includes(ss));

/**
 * 這個人今年是哪一段年紀（age.js 的 lifeAt：未滿 6 歲 tot、6–17 歲 young、六十歲以上 old，其他 work；和貴人專題、綜合解讀同一條線）：
 * 看孩子不叫他跑客戶、帶新人，看爸媽不叫他跟主管要目標
 */
export const lifeOf = (bazi, year) => lifeAt(bazi.birthYear, year);

/** 五種人的名字（ROLE_NAME 照被看的那個人的年紀）：P 是他的代名詞 */
export const roleName = (role, P, life = 'work') => say(ROLE_NAME[role], life, P);

/**
 * 對方未滿 18 歲、被幫的那個人已經成年：孩子不是大人的幫手（12/15 使用者回報）。
 * 每個人的卡片第一段、剛認識的人改用孩子的講法（people-texts.js 的 KID_NAME、KID_TIP），「我需要的人」的名單對照不列他。
 * 兩個都未滿 18 歲（青少年看同學、弟妹）照原本的五種人：同年紀的朋友、同學本來就互相幫忙。
 * 反過來用（kidOf(看的人, 對方)）：App 主人自己未滿 18 歲、看的是大人——卡片「反過來」、看大人的頁面最上面一行、
 * 怎麼做和叮嚀也用孩子的講法（12/17 第六輪）。
 * @param {'work'|'old'|'young'|'tot'} otherLife 對方的年紀（lifeOf）
 * @param {'work'|'old'|'young'|'tot'} life 被幫的那個人的年紀
 */
export const kidOf = (otherLife, life) => isKid(otherLife) && !isKid(life);

/** 一個人的八字裡，比對時要用的欄位（生肖和家人關係、太歲同一個；animalNote：兩種換年算法不一樣的人才有） */
export function personOf(bazi) {
  return {
    dm: bazi.dayMaster.wx,
    dayGan: bazi.pillars[2].gan,
    yearGan: bazi.pillars[0].gan,
    zodiacZhi: ZHI[bazi.zodiac.index],
    animal: SHENGXIAO[bazi.zodiac.index],
    animalNote: bazi.zodiac.note,
  };
}

/** 五種人各對這個人多重要（need／also／normal／enough） */
export function needLevels(dm, ys) {
  const lv = Object.fromEntries(PEOPLE_ROLES.map((r) => [r, 'normal']));
  for (const wx of ys.avoid) lv[roleOf(dm, wx)] = 'enough';
  lv[roleOf(dm, ys.secondary)] = 'also';
  lv[roleOf(dm, ys.primary)] = 'need';
  return lv;
}

/** 這一類人對這個日主是哪個五行（推算過程的對照表、忌神那一點用） */
export const roleWx = (dm, role) => WX5.find((x) => roleOf(dm, x) === role);

/** 依重要度排五種人（最需要的在前；同一級照 PEOPLE_ROLES） */
export const byLevel = (levels) => [...PEOPLE_ROLES].sort((a, b) => RANK[levels[a]] - RANK[levels[b]]);

/** 天乙貴人在哪幾個地支、是哪幾個生肖（日干、年干都查） */
export function tianyiOf(me) {
  const zhis = [...new Set([...TIANYI[me.dayGan], ...TIANYI[me.yearGan]])];
  return { zhis, animals: zhis.map((z) => SHENGXIAO[ZHI.indexOf(z)]) };
}

/**
 * 名單上的一個人對「我」是哪一種人。只標好的記號：tianyi（他的生肖是我的天乙貴人）、he（生肖六合、半合或拱合）。
 * 相沖、相刑這些不標：這一頁講的是需要誰，不是挑誰的毛病
 */
export function matchPerson(me, other, levels, tianyi = tianyiOf(me)) {
  const role = roleOf(me.dm, other.dm);
  const he = branchRelations(me.zodiacZhi, other.zodiacZhi).find((r) => HE.includes(r)) || null;
  return { role, level: levels[role], tianyi: tianyi.zhis.includes(other.zodiacZhi), he };
}

/**
 * 剛認識的人（#288，只輸入生日、不存名單）、每個人的卡片（#284）：和名單比對同一套（matchPerson），多帶對方的生肖、
 * 出生那天的天干（說話方式看它，也是優點四家之一）和「晚上 11 點」那一個鐘頭。
 * late：沒填出生時間時，另外照晚上 11 點排的對方（personOf）；子時換日的派別把這個鐘頭算成隔天：
 * 天生的五行換一類，「哪一種人」跟著換（late）；天干換了（甲換乙也算），說話方式跟著換（lateGan），
 * 優點拿 lateGan 重算四家（strengthsOf 的 late，前兩項真的換了才算）。
 * 都要註明（使用者 12/15 規格「會因時辰改變的地方要註明」）。晚子時不換日的派別排出來是同一天，自然不會註明。
 */
export function quickLook(me, levels, other, { tianyi = tianyiOf(me), late = null } = {}) {
  const r = matchPerson(me, other, levels, tianyi);
  const role = late ? roleOf(me.dm, late.dm) : null;
  return {
    ...r,
    animal: other.animal,
    animalNote: other.animalNote,
    gan: other.dayGan,
    late: role && role !== r.role ? { role, level: levels[role] } : null,
    lateGan: late && late.dayGan !== other.dayGan ? late.dayGan : null,
  };
}

/** 十天干的比喻、優點、怎麼說話（表上沒有這個天干就報錯，不畫出 undefined） */
function ganCard(gan) {
  if (!GAN_CARD.hasOwnProperty(gan)) throw new Error(`沒有「${gan}」這個天干`);
  return GAN_CARD[gan];
}

/** 天干的比喻、八字一家看的優點、說話方式兩句（O 是對方的代名詞：他、她、對方） */
/**
 * up：看的人未滿 18 歲、對方已經成年（kidOf(看的人, 對方)）：說話方式裡叫人「不要管太細」的那種，換成孩子做得到的
 * （GAN_CARD 的 talk 第二個參數）；life：對方的年紀，未滿 6 歲用 GAN_TOT 的優點和說話方式
 */
export function traitsOf(gan, O = '對方', { up = false, life = 'work' } = {}) {
  const g = life === 'tot' ? { ...ganCard(gan), ...GAN_TOT[gan] } : ganCard(gan);
  return { image: g.image, good: `${O}像${g.image}：${g.good.join('、')}。`, talk: g.talk.map((f) => f(O, up)) };
}

/**
 * 優點的票（2026-12-15 規格：「優點：兩家以上一致的長處」）：只用不受出生時辰影響的四家——八字（出生那天的天干）、
 * 占星（太陽星座）、生命靈數、瑪雅（銀河印記），填了血型再加半家。上升星座、紫微命宮、八字十神會跟著出生時辰變，
 * 名單上很多人沒有出生時間，這裡不算（綜合解讀有算，那邊可能多一兩項）。來源的寫法和綜合解讀（reading.js 的 said）一樣。
 * @param {{gan:string, sun?:number|null, date:{y:number,m:number,d:number}, mayaCount?:string, bloodType?:string}} x
 */
export function strengthSaid({ gan, sun = null, date, mayaCount = 'dreamspell', bloodType = '' }) {
  ganCard(gan); // 不認得的天干報錯，不默默少算一家
  const said = [{ system: '八字', source: `八字：日主${gan}${GAN_WX[gan]}`, tags: DAYMASTER[gan].tags }];
  if (Number.isInteger(sun)) said.push({ system: '占星', source: `占星：太陽${SIGNS[sun].name}`, tags: SIGN_DETAIL[sun].tags });
  const lp = lifePath(date).number;
  said.push({ system: '生命靈數', source: `生命靈數 ${lp}`, tags: LIFEPATH_DETAIL[lp].tags });
  const kin = mayaKin(date, mayaCount);
  if (kin) said.push({ system: '瑪雅', source: `瑪雅：銀河印記${kin.title}`, tags: SEAL_TAGS[kin.seal.n] });
  if (BLOOD.hasOwnProperty(bloodType)) said.push({ system: '血型', source: `血型 ${bloodType} 型（流行文化）`, tags: BLOOD[bloodType].tags });
  return said;
}

/**
 * 兩家以上同斷的長處，最多兩個（和綜合解讀同一個門檻、同一個排法）；方向相反的兩個都上榜時帶一句兩股力量都在。
 * life：被看的人的年紀，只換特質名稱（孩子的優點不寫「有財運、懂理財」「有魅力、桃花多」，第二十二輪）
 */
function pickStrengths(said, quiz, life) {
  const { accepted, contested, tensions } = traitConsensus(said, quiz, life);
  const top = accepted.slice(0, 2);
  const clash = tensions.find((x) => top.includes(x.a) && top.includes(x.b));
  return { top, said, life, clash: clash ? clash.t.text : null, vetoed: contested.map((e) => e.label) };
}

/** 比的是「哪幾項」，不比順序：同樣兩項只是排名對調，不算換了優點 */
const sameTop = (a, b) => a.top.map((e) => e.tag).sort().join() === b.top.map((e) => e.tag).sort().join();
/** 「換成「穩重踏實」」；一項都沒有兩家同斷時照實說 */
const goodChange = (labels) => (labels.length ? `換成「${labels.join('」「')}」` : '沒有兩家同斷的');

/** 「八字、占星兩家同斷，血型也這樣說」：看得到的字只點名是哪幾家（日主、太陽星座這些細節在推算過程）；血型是流行文化，不算一家 */
function agreeWho(e) {
  const main = e.systems.filter((s) => s !== '血型');
  return `${main.join('、')}${agree(main.length)}${main.length < e.systems.length ? '，血型也這樣說' : ''}`;
}

/** 太陽星座：沒有出生時間、又剛好是換星座那天時，另一個星座和它的時間界線（主星座照 mainSunSign：取當天佔比較長的那一座） */
function otherSun(natal) {
  if (!natal || !natal.sun || natal.sun.certain) return null;
  const [before, after] = natal.sun.options;
  return mainSunSign(natal) === before ? { sign: after, when: `${natal.sun.switchLocal} 以後` } : { sign: before, when: `${natal.sun.switchLocal} 以前` };
}

/** 推算過程：每一家說了什麼、哪幾項兩家以上同斷、為什麼只看這幾家 */
function strengthWhy({ top, said, vetoed, life }) {
  const who = (src) => {
    const [sys, ...rest] = src.split('：');
    return rest.length ? `${sys}（${rest.join('：')}）` : src;
  };
  const each = said.map((x) => `${who(x.source)}：「${x.tags.map((t) => tagLabel(t, life)).join('」「')}」`);
  const found = top.length ? `兩家以上同斷、最明顯的是「${top.map((e) => e.label).join('」「')}」` : vetoed.length ? '' : '沒有一項兩家以上同斷';
  const veto = vetoed.length ? `${found ? '；' : ''}「${vetoed.join('」「')}」兩家以上同斷，但測驗說不像，不算` : '';
  return `優點怎麼挑：${each.join('；')}。${found}${veto}。`
    + '只看不受出生時辰影響的這幾家（上升星座、紫微命宮、八字十神會跟著時辰變，不算）；血型是流行文化，只算半家。';
}

/**
 * 優點（剛認識的人、每個人的卡片共用）：兩家以上同斷的長處，連同出生時辰會不會改變它。
 * @param {{gan:string, lateGan?:string|null, natal?:object|null, date:{y,m,d}, mayaCount?:string, bloodType?:string, quiz?:object|null}} x
 *   lateGan：沒填出生時間時，晚上 11 點以後出生會換成的天干（quickLook 的 lateGan）；natal：拿太陽星座，換星座那天另一個也算一次；
 *   quiz：這個人做過興趣與性格測驗的話，測驗說不像的不算（和綜合解讀一樣）
 * @param {{other?:string, life?:'tot'|'young'|'work'|'old'}} o other：對方的代名詞；life：對方的年紀（lifeOf），特質名稱照年紀講；
 *   學齡前連長處那句也換（綜合解讀的 TOT_SYN.trait：同一個孩子兩頁說的長處一樣）
 * @returns {{lines:string[], top:{tag:string,label:string}[], late:string[]|null, cusp:string|null, why:string}}
 *   top：兩家以上同斷的長處（最多兩項，弱點要誰補拿來比對個性）；
 *   late：晚上 11 點以後出生時優點換成哪幾項（沒換是 null，quickText 寫進那一句）；cusp：換星座那天、優點會換時的註明
 */
export function strengthsOf({ gan, lateGan = null, natal = null, date, mayaCount = 'dreamspell', bloodType = '', quiz = null }, { other = '他', life = 'work' } = {}) {
  const sun = mainSunSign(natal);
  const base = { date, mayaCount, bloodType };
  const main = pickStrengths(strengthSaid({ ...base, gan, sun }), quiz, life);
  const late = lateGan ? pickStrengths(strengthSaid({ ...base, gan: lateGan, sun }), quiz, life) : null;
  const alt = otherSun(natal);
  const cusp = alt ? pickStrengths(strengthSaid({ ...base, gan, sun: alt.sign }), quiz, life) : null;
  // 沒有一項過門檻：照實講是各家說法不一、還是測驗說不像，再給八字一家的看法當參考，不硬湊
  const lines = main.top.length
    ? main.top.map((e) => `「${e.label}」：${(life === 'tot' ? synOf(life).trait : TRAIT_TEXT)[e.tag].edge.replace(/你/g, other)}（${agreeWho(e)}）。`)
    : [`${main.vetoed.length ? `兩家以上同斷的「${main.vetoed.join('」「')}」，${other}的測驗說不像，先不算` : '各家說法不一，沒有兩家同斷的長處'}；只看八字的話，${traitsOf(gan, other).good}`];
  if (main.clash) lines.push(main.clash);
  return {
    lines,
    // 弱點要誰補拿來比對個性：和畫面上的優點同一份（tag 對 WEAK_WANT 的 tags）
    top: main.top.map((e) => ({ tag: e.tag, label: e.label })),
    late: late && !sameTop(late, main) ? late.top.map((e) => e.label) : null,
    cusp: cusp && !sameTop(cusp, main) ? `換星座那天出生：${alt.when}出生的話是${SIGNS[alt.sign].name}，優點${goodChange(cusp.top.map((e) => e.label))}：問到出生時間再查一次。` : null,
    why: strengthWhy(main),
  };
}

/**
 * 剛認識的人、每個人的卡片的白話：對方是哪一種人、幫得上哪些事（helpLine）、好記號、怎麼來往、怎麼說話（優點另外由 strengthsOf 給）。
 * pron：看的那個人的代名詞（你／他／她）；other：對方的代名詞（剛認識的人不知道性別，叫「對方」）；
 * name：對方的名字（卡片的標題用名字，剛認識的人沒有名字）；lateGood：晚上 11 點以後出生時優點換成哪幾項
 * （strengthsOf 的 late，null＝優點不變：說話方式只看天干、一定跟著換，優點要四家重算才知道換不換）。
 * 適量就好那一類不給等級、只說照平常相處：講的是眼前這個人，標「適量就好」等於替他貼標籤（使用者 12/15 規格）。
 * life 是 pron 那個人的年紀（「我需要的人」是這一頁的人，每個人的卡片是「我」）：名字、幫得上都照他的年紀講。
 * otherLife 是對方的年紀：對方是孩子、pron 那個人已經成年（kidOf）時，名字和怎麼相處用孩子的講法（KID_NAME、KID_TIP），
 * 不標等級、helps 是空字串（畫面不列「幫得上」）；好記號只標生肖合：貴人生肖講的是幫得上這個人的人，
 * 孩子不是大人的幫手（名單對照也不把孩子列進貴人生肖；2026-12-16 以前卡片照標，和名單頁對不起來）
 */
export function quickText(q, { pron = '你', other = '對方', name = '', lateGood = null, life = 'work', otherLife = 'work' } = {}) {
  const P = pron;
  const kid = kidOf(otherLife, life);
  const enough = q.level === 'enough';
  // 反過來：看的人未滿 18 歲、對方已經成年。名字、等級、幫得上照五種人（大人是孩子的幫手），說話方式和做法用孩子的講法
  const t = traitsOf(q.gan, other, { up: kidOf(life, otherLife), life: otherLife });
  const good = lateGood ? `，優點${goodChange(lateGood)}` : '';
  const nameOf = (role) => (kid ? say(KID_NAME, role, P) : roleName(role, P, life));
  return {
    title: `${name || '對方'}是「${nameOf(q.role)}」`,
    badge: kid || enough ? null : LEVEL_TEXT[q.level],
    animal: `屬${q.animal}${q.animalNote ? `（${q.animalNote}）` : ''}`,
    marks: [q.tianyi && !kid ? ['貴人生肖', 'good'] : null, q.he ? [`生肖${q.he}`, 'alt'] : null].filter(Boolean),
    helps: kid ? '' : helpLine(q.role, life),
    // 「來往」對家人不自然（12/15 看媽媽的頁面），一律寫相處
    tip: kid ? say(KID_TIP, q.role, P, other, otherLife) : enough ? '照平常相處就好。' : say(QUICK_TIP, q.role, P, other, life),
    talk: t.talk,
    late: q.late ? `晚上 11 點以後出生的話，${name || '對方'}是「${nameOf(q.late.role)}」，說話方式也換一型${good}：問到出生時間再查一次。`
      : q.lateGan ? `晚上 11 點以後出生的話，說話方式換成像${ganCard(q.lateGan).image}的那一型${good}：問到出生時間再查一次。` : null,
  };
}

/**
 * 人生階段：現在這步大運和下一步（還沒起運的小孩：第一步和第二步）。沒選性別排不出大運時回傳 null；
 * 大運都走完了（超過九十多歲）回傳空陣列。
 */
export function lifeStages(bazi, levels, year) {
  const list = bazi.yun ? bazi.yun.list : [];
  if (!list.length) return null;
  let i = list.findIndex((d) => year >= d.startYear && year <= d.endYear);
  const first = i < 0 && year < list[0].startYear;
  if (first) i = 0;
  if (i < 0) return [];
  // 大運天干兩兩同五行（丙丁、庚辛…），相鄰兩步常是同一類人：合成一段（最多二十年），第二段寫下一次換類的時候。
  // 以前固定列兩步，大約一半的人會看到「這十年」「下個十年」同一句講兩遍，也看不到之後換成哪一類（12/15 E2E 看阿姨的盤時發現）
  const out = [];
  for (let k = i; k < list.length; k++) {
    const d = list[k];
    const role = groupOf(d.shishen);
    const last = out[out.length - 1];
    if (last && last.role === role) {
      Object.assign(last, { endYear: d.endYear, endAge: d.endAge, decades: last.decades + 1 });
      last.parts.push({ ganzhi: d.ganzhi, shishen: d.shishen });
      continue;
    }
    if (out.length === 2) break;
    out.push({
      when: out.length ? 'next' : first ? 'first' : 'now', startYear: d.startYear, endYear: d.endYear, startAge: d.startAge, endAge: d.endAge,
      role, level: levels[role], decades: 1, parts: [{ ganzhi: d.ganzhi, shishen: d.shishen }],
    });
  }
  return out;
}

/** 人生階段那一段的白話：這十年哪種人緣分多、對他多重要、怎麼做 */
export function stageText(st, levels, { name = '你', life = 'work' } = {}) {
  const need = byLevel(levels)[0];
  return `${ROLE_BRIEF[st.role][life]}緣分多，${say(STAGE_TEXT, st.level, name, ROLE_BRIEF[need][life], st.role, life)}`;
}

/**
 * 卡關時先找誰：這個領域相關的幾類裡，對這個人最重要的那一類（一樣重要時照領域裡的順序）。
 * 領域照年紀（domainsFor）：孩子沒有「工作」「錢」；不認得的領域（例如看大人時記住的「錢」）換成第一項
 */
export function stuckPick(domainId, levels, life = 'work') {
  const ds = domainsFor(life);
  const d = ds.find((x) => x.id === domainId) || ds[0];
  const best = [...d.roles].sort((a, b) => RANK[levels[a.role]] - RANK[levels[b.role]])[0];
  return { domain: d, role: best.role, level: levels[best.role], help: helpText(best, life) };
}

/** 六十歲以上有自己的講法就用（不叫爸媽「介紹客戶」），沒有就和上班年紀通用；孩子的領域另外一張（YOUNG_DOMAINS） */
const helpText = (x, life) => (life === 'old' && x.old) || x.help;

/**
 * 這一類人在哪些生活領域、具體做什麼（App 整理，和卡關找誰同一張 domainsFor）。
 * 以前只列領域名稱，朋友和晚輩都是「工作、錢、感情家庭」、五類有四類寫「工作」，看不出差別（12/15 使用者截圖）
 */
export const helpsOf = (role, life = 'work') => domainsFor(life).flatMap((d) => d.roles.filter((x) => x.role === role).map((x) => ({ label: d.label, help: helpText(x, life) })));
/**
 * 「工作（給方向、拉一把）；身體（盯作息、提醒回診）」：五種人卡、每個人的卡片、剛認識的人共用這一行。
 * life 是被幫的那個人的年紀（五種人卡是這一頁的人；每個人的卡片、剛認識的人是「我」）
 */
export const helpLine = (role, life = 'work') => helpsOf(role, life).map((x) => `${x.label}（${x.help}）`).join('；');

/** 五種人卡片的資料：依重要度排，附名字、幫得上什麼、名單上沒有時去哪找 */
export function roleCards(levels, { name = '你', pron = '你', life = 'work' } = {}) {
  return byLevel(levels).map((role) => ({
    role,
    level: levels[role],
    title: levels[role] === 'enough' ? enoughName(role, pron, life) : roleName(role, pron, life),
    helps: helpLine(role, life),
    find: say(ROLE_PEOPLE[role].find, life, name),
  }));
}

// 忌神為什麼是「適量就好」：照身強弱講，不能一律說「已經夠多」（身弱的人忌官殺，是因為官殺剋身）
function enoughWhy(strength, role, W) {
  if (strength === '身強') return `${W}本身已經夠旺，這一類再多就過頭`;
  if (strength === '身弱') return role === '官殺' ? `這一類會壓著${W}` : `這一類會耗${W}的力`;
  return '這一類在命盤裡已經最多，再多就失衡';
}

/**
 * 哪一段大運遇得到這種人（和人生階段同一份 lifeStages，最多兩段）：三行結論「怎麼做」的前半句。
 * 年份帶實歲（yearAge），和人生時間軸同一個算法；大運的虛歲只放在人生階段那張卡。
 * 沒選性別排不出大運（null）、大運走完了（空陣列）回傳 null，不寫這半句。
 * plenty：命盤裡這一類本來就不少（結論寫了「身邊本來就有這種人」），都沒走到時不能再叫他「自己去找」（12/15 試算時抓到兩句打架）
 * life：這個人今年的年紀。學齡前的孩子不會「自己去找」，現在是爸媽安排；那段期間多半到三、四十歲，所以兩段都講
 * @returns {{when:'now'|'first'|'next'|'none', st:object|null, text:string}|null}
 */
export function dayunWhen(role, stages, birthYear, plenty = false, life = 'work') {
  if (!stages || !stages.length) return null;
  const st = stages.find((x) => x.role === role);
  if (!st) {
    const end = yearAge(stages[stages.length - 1].endYear, birthYear);
    return { when: 'none', st: null, text: plenty ? `到 ${end}這種人不會再多來，身邊的要顧好` : life === 'tot' ? `現在靠爸媽多安排，到 ${end}都要主動找這種人` : `到 ${end}都要自己去找這種人` };
  }
  const text = st.when === 'now' ? `到 ${yearAge(st.endYear, birthYear)}為止，正是遇到這種人的時候`
    : st.when === 'first' ? `${yearAge(st.startYear, birthYear)}起，就遇得到這種人`
      : `${yearAge(st.startYear, birthYear)}起，這種人才會多起來`;
  return { when: st.when, st, text };
}

/** 盲點的短句（老師總評的三行結論接在代名詞後面）：「什麼都想自己來」；life 是這個人的年紀（孩子另有講法） */
const spotShort = (s, P, life) => say(s.kind === 'much' ? WEAK_MUCH : WEAK_LACK, s.role, P, life).short;
/** 太多的那一類落在「適量就好」那一點時的短句：有 enough 的用 enough（要接得上「適量就好」的做法，見 WEAK_MUCH 的說明） */
const enoughShort = (s, P, life) => { const t = say(WEAK_MUCH, s.role, P, life); return t.enough || t.short; };

/** 太多的那一類的命理依據（放「為什麼」）；太少的由「命盤裡只有…」講。孩子的「太多主…」另一句（tooMuchOf） */
function muchWhy(s, life) {
  const head = `十神最多是${s.role}（${s.count}），又是忌神，太多主${tooMuchOf(s.role, life)}`;
  return s.via === 'control' ? `${head}，剋${s.role}的就是${s.fix}` : `${head}，剋${s.role}的${CONTROL[s.role]}也是忌神，改找最需要的這一類化開`;
}

/**
 * 「我需要的人」的老師卡：斷語排出最需要、也需要、適量就好，再講屬哪些生肖的人特別幫得上（天乙貴人）。
 * 三行結論講這個人自己的事：有盲點講盲點配要找的人（FIX_GIVE），沒有就講命盤裡這一類多還是少；
 * 「怎麼做」前面接哪一段大運遇得到（dayunWhen）。命理依據放在為什麼。判斷（誰最需要哪一類）和以前一樣。
 * 看別人的頁面：名字只在斷語出現一次（以前一張卡名字出現 6 次），其餘用代名詞；「怎麼做」對看的人說（HELP_OTHER），
 * 「我」正是他需要的那一類時，那一點改成「你自己就能做的」（GIVE_TIP）。
 * @param {{name?:string, pron?:string, year:number, youDm?:string|null, youLife?:'work'|'old'|'young'|null}} o name：稱呼（看自己是「你」，看別人是名字）；
 *   pron：代名詞（你、她、他）；youDm：看別人的頁面時「我」的日主五行（名單上沒有「我」、或「我」沒填生日時不給）；
 *   youLife：「我」今年是哪一段年紀（lifeOf）。「我」未滿 18 歲、這一頁的人已經成年時，最上面一行、怎麼做、叮嚀用孩子的講法
 */
export function peopleMaster(bazi, ys, { name = '你', pron = name === '你' ? '你' : '他', year, youDm = null, youLife = null } = {}) {
  const W = name;
  const P = pron;
  const self = P === '你';
  const dm = bazi.dayMaster.wx;
  const by = bazi.birthYear;
  const levels = needLevels(dm, ys);
  const need = roleOf(dm, ys.primary);
  const also = roleOf(dm, ys.secondary);
  const enough = PEOPLE_ROLES.filter((r) => levels[r] === 'enough');
  const life = lifeOf(bazi, year);
  const g = dominantShishen(bazi).score;
  const brief = (r) => ROLE_BRIEF[r][life];
  const spots = blindSpots(bazi, ys);
  const stages = lifeStages(bazi, levels, year);
  // 「我」是他的哪一種人：和每個人的卡片「反過來」同一個算法（我的日主五行對他是哪一類）
  const youRole = !self && youDm ? roleOf(dm, youDm) : null;
  const you = youRole ? { role: youRole, level: levels[youRole] } : null;
  // 看的人（「我」）未滿 18 歲、這一頁的人已經成年：孩子不是大人的幫手（kidOf 反過來用）。以前 15 歲的孩子看爸爸的頁面，
  // 最上面寫「你是他的「給他目標、管得住他的人」」，怎麼做叫孩子「他接案子、談生意時，幫他介紹人脈」（12/17 重現）。
  // 最上面一行用孩子的名字（KID_NAME，和大人打開孩子的卡片同一句）、不標等級；怎麼做（KID_HELP）、叮嚀（KID_GIVE）寫孩子做得到的事
  const up = Boolean(you) && kidOf(youLife, life);
  const used = new Set(); // 同一個盲點在看得到的字裡只講一次
  // 命盤裡這一類有多少：天干算 1、地支藏的算 0.5，不到 1.5 算少（和弱點要誰補同一個門檻）
  const countWhy = (r) => (g[r] >= FEW ? `命盤裡有 ${g[r]}，身邊本來就有這種人` : `命盤裡${g[r] ? `只有 ${g[r]}（不到 1.5）` : '沒有'}，這種人不會自己上門`);
  let noneSaid = false;
  const wanted = (r, head) => {
    const s = spots.find((x) => x.fix === r && !used.has(spotKey(x)));
    if (s) used.add(spotKey(s));
    const key = s ? spotKey(s) : '';
    const give = s && FIX_GIVE[life].hasOwnProperty(key) ? say(FIX_GIVE[life], key, P) : say(ROLE_GIVE[r], life, P);
    const claim = s ? `${P}${spotShort(s, P, life)}：${give}` : `${give}；${say(COUNT_SAID, g[r] === 0 ? 'none' : g[r] < FEW ? 'few' : 'some', P)}`;
    const when = dayunWhen(r, stages, by, g[r] >= FEW, life);
    // 兩類都要自己找時，「到哪一年都要自己找」只講一次（不然三行結論連兩行同一句開頭）
    const whenText = when && !(when.when === 'none' && noneSaid) ? when.text : '';
    if (when && when.when === 'none') noneSaid = true;
    // 自己的頁面：正走到這一類、或身邊本來就有的，講怎麼相處；要等、要自己找的，講去哪裡找。
    // 看別人的頁面：講你能替他做什麼；你正是這一類的話，講你自己就能做的
    const act = up ? say(KID_HELP, r, P) : !self ? (youRole === r ? say(GIVE_TIP, r, P, life) : say(HELP_OTHER[r], life, P))
      : (when && when.when === 'now') || g[r] >= FEW ? say(ROLE_PEOPLE[r].close, life, P) : say(ROLE_PEOPLE[r].find, life, P);
    const dy = !when ? '' : when.st ? `；大運 ${spanAge(when.st.startYear, when.st.endYear, by)}走${when.st.parts.map((x) => x.shishen).join('、')}，正是這一類`
      : `；接下來${stages.length > 1 ? '兩段' : '這段'}大運都沒走到這一類`;
    return {
      tone: 'good',
      claim,
      because: `${head}對日主${dm}來說是${starOf(r, life)}，${countWhy(r)}${s && s.kind === 'much' ? `；${muchWhy(s, life)}` : ''}${dy}。`,
      so: whenText ? `${whenText}；${act}` : act,
    };
  };
  const alt = ys.borderline && ys.alt ? roleOf(dm, ys.alt.primary) : null;
  const altText = alt && alt !== need ? `${P}的強弱在分界附近，看成${ys.alt.strength}時最需要「${ys.alt.primary}」，就換成${brief(alt)}。` : '';
  const first = wanted(need, `${P}的喜用（對${P}最有幫助的五行）是「${ys.primary}」，${ys.primary}`);
  first.top = true;
  first.because += altText;
  const second = wanted(also, `第二個喜用是「${ys.secondary}」，${ys.secondary}`);
  // 適量就好：太多的那一類排第一（三行結論只列第一個適量就好，盲點才排得進去）
  const muchOf = (r) => spots.find((x) => x.kind === 'much' && x.role === r) || null;
  const rest = [...enough].sort((a, b) => Number(Boolean(muchOf(b))) - Number(Boolean(muchOf(a)))).map((r) => {
    const wx = roleWx(dm, r);
    const s = muchOf(r);
    const fresh = Boolean(s) && !used.has(spotKey(s));
    if (fresh) used.add(spotKey(s));
    const t = ENOUGH_PEOPLE[r][life];
    return {
      tone: 'info',
      claim: fresh ? `${P}${enoughShort(s, P, life)}：${t.claim}` : g[r] >= FEW ? `${t.claim}；${t.many(P)}` : t.claim,
      because: `「${wx}」是忌神（對${P}不利的五行），${wx}對日主${dm}來說是${starOf(r, life)}：${enoughWhy(ys.strength, r, P)}，太多主${tooMuchOf(r, life)}${g[r] ? `；命盤裡有 ${g[r]}${s ? '，是十神最多的一類' : ''}` : ''}。`,
      so: t.so,
    };
  });
  const me = personOf(bazi);
  const ty = tianyiOf(me);
  // 五種人的名字和畫面上同一套（照年紀換）：以前推算過程寫死上班年紀的名字，看孩子的頁面也寫「並肩打拚的人」
  const nm = (r) => roleName(r, P, life);
  const why = [
    { tone: 'info', text: `五種人照十神分：生日主的印，是${nm('印')}；和日主同五行的比劫，是${nm('比劫')}；日主生的食傷，是${nm('食傷')}；日主剋的財，是${nm('財')}；剋日主的官殺，是${nm('官殺')}。十神對到哪種人，是台灣常見的人事看法。` },
    { tone: 'info', text: `對${P}多重要照喜用、不照數量：喜用「${ys.primary}」那一類最需要、「${ys.secondary}」也需要，忌神「${ys.avoid.join('、')}」那幾類適量就好，其他平常。` },
    { tone: 'info', text: `特別幫得上的生肖照天乙貴人查：日干${me.dayGan}、年干${me.yearGan}查到${ty.zhis.join('、')}，也就是屬${ty.animals.join('、')}的人（和貴人專題、名單上的「貴人生肖」同一張表）。` },
  ];
  // 從格：兩派說法並列（八字卡也是這樣寫），不只講一邊；兩派取的主要五行一樣就不用講
  if (ys.special && ys.special.alt.primary !== ys.primary) {
    const sp = roleOf(dm, ys.special.alt.primary);
    why.push({ tone: 'info', text: `這個盤合「${ys.special.name}」的條件：從格一派主張順勢，喜用改取「${ys.special.alt.primary}」，最需要的就換成${brief(sp)}。` });
  }
  return {
    levels,
    need,
    also,
    enough,
    life,
    you,
    // 看別人的頁面最上面一行：你是他的哪一種人（斷語上面，masterCard 的 lead）
    lead: up ? `對${P}來說，你是「${say(KID_NAME, you.role, P)}」。` : you ? say(YOU_LINE, you.level, P, nm(you.role)) : null,
    badge: ROLE_PEOPLE[need].badge[life],
    // 忌神至少一類（身強、身弱各兩類，中和一類，都不會和喜用重疊），「適量就好」這半句一定有
    verdict: `${W}最需要${brief(need)}，其次是${brief(also)}；${enough.map((r) => enoughBrief(r, life)).join('和')}適量就好。屬${ty.animals.join('、')}的人特別幫得上${P}。`,
    points: withSpan([first, second, ...rest], natalSpan()),
    // 叮嚀：自己的頁面照最需要的那一類；看別人的頁面對你說——你是他平常的那一類，講你能做的；
    // 你正是他需要的（做法已經寫在那一點），講常來往；名單上沒有你、或你是他適量就好的那一類，講幫他牽線。
    // 你未滿 18 歲、他已經成年：照你是他的哪一種孩子講你做得到的（五種說法，和卡片「反過來」同一句）
    closing: self ? say(NEED_CLOSING, need, P, life)
      : up ? say(KID_GIVE, you.role, P)
      : !you || you.level === 'enough' ? say(OTHER_CLOSING, life, P)
        : you.level === 'normal' ? say(GIVE_TIP, you.role, P, life) : say(YOU_CLOSING, life, P),
    why,
    combos: [{ label: '家人關係', why: '家人之間誰幫誰、怎麼相處', go: ['destiny', { tool: 'family' }] }],
  };
}

/** 沒填出生時間：每一張可能的盤最需要的是哪一類（給 birth-variants 的 shareOf 用） */
export const needRoleOf = (bazi, ys) => roleOf(bazi.dayMaster.wx, ys.primary);

/**
 * 沒填出生時間（或時辰是推測的）時，最需要的那一類穩不穩：看得到的一行註明（使用者 12/15 規格「會因時辰改變的地方要註明」）。
 * @param {{need:string, same:{all?:boolean, none?:boolean, word?:string}, others:{role:string, word:string}[], guess?:boolean, window?:boolean, life?:'work'|'old'|'young'}} s
 *   same：和畫面上同一類的比例（word 是 birth-variants 的 shareWord）；none：沒有一個時辰排出這一類
 *   （沒時辰時畫面照三柱看，四柱排出來全部換成別類也是有的，這時不能說「不到一成」）；others：其他時辰最需要的類別和比例
 */
export function shareNote({ need, same, others = [], guess = false, window = false, life = 'work' }) {
  const head = `${guess ? '時辰是推測的' : '沒填出生時間'}：`;
  const scan = `${window ? '記得的時段裡' : '十二個'}時辰逐一排過`;
  // 和斷語同一套說法（ROLE_BRIEF）；說法裡本身有頓號（長輩、老師），一個一個用「」框起來才分得出是幾類
  const list = others.map((o) => `「${ROLE_BRIEF[o.role][life]}」（${o.word}）`).join('、');
  if (same.none) return `${head}上面照${guess ? '推測的時辰' : '年、月、日三柱'}看；${scan}，最需要的換成${list}。補上出生時間才準。`;
  if (same.all || !others.length) return `${head}${scan}，最需要的都是${ROLE_BRIEF[need][life]}。`;
  return `${head}${scan}，${same.word}的出生時間最需要的也是${ROLE_BRIEF[need][life]}；其他時辰換成${list}。`;
}

// ── 弱點要誰補（#285，規格第 4 次上線：「兩個盲點 → 互補個性 → 名單上誰是」）

/** 剋這一類的是哪一類：官殺剋比劫、財剋印、印剋食傷、比劫剋財、食傷剋官殺（太多的那一類，傳統上用剋它的來制） */
export const CONTROL = { 比劫: '官殺', 印: '財', 食傷: '印', 財: '比劫', 官殺: '食傷' };
// 和老師總評「這種人不會自己上門」同一個門檻（few）：天干算 1、地支藏的算 0.5，不到 1.5 就是少
const FEW = 1.5;

/**
 * 盲點，最多兩個（太多的排前面）：
 * 1. 太多：十神最多的那一類（和八字卡、老師總評同一套 dominantShishen）又是忌神 → 找剋它的那一類來制。
 *    最多的也不到 1.5（沒時辰只排三柱，各類都只有一點點）不算太多。剋它的那一類也是忌神時改找最需要的那一類：
 *    現在的喜用（身弱忌財官、身強忌印比、中和只忌一類）不會走到這一步，留著是怕喜用的取法改了，把適量就好的那一類推給使用者。
 * 2. 太少：喜用那兩類在命盤裡不到 1.5 → 找同一類補。少的先、一樣少時最需要的先。
 * 適量就好的那一類永遠不會變成要找的人（規格：只講類別、不給名單上的人貼標籤）。沒有就回傳空陣列，畫面照實說沒有明顯的盲點。
 * @returns {{kind:'much'|'lack', role:string, count:number, fix:string, via?:'control'|'need'}[]}
 */
export function blindSpots(bazi, ys) {
  const dm = bazi.dayMaster.wx;
  const levels = needLevels(dm, ys);
  const dom = dominantShishen(bazi);
  const g = dom.score;
  const out = [];
  if (levels[dom.group] === 'enough' && dom.value >= FEW) {
    const ctl = CONTROL[dom.group];
    const via = levels[ctl] === 'enough' ? 'need' : 'control';
    out.push({ kind: 'much', role: dom.group, count: dom.value, fix: via === 'need' ? roleOf(dm, ys.primary) : ctl, via });
  }
  const lacks = PEOPLE_ROLES.filter((r) => (levels[r] === 'need' || levels[r] === 'also') && g[r] < FEW)
    .sort((a, b) => g[a] - g[b] || RANK[levels[a]] - RANK[levels[b]]);
  for (const r of lacks) out.push({ kind: 'lack', role: r, count: g[r], fix: r });
  return out.slice(0, 2);
}

/**
 * 沒填出生時間時，十二個時辰各排一張，逐個盲點比有沒有（盲點和要找的人都一樣才算有）。不整組比：
 * 整組一樣的中位數只有三成多，逐個比是六成多（12/15 用 600 個隨機生日試算），講「這個盲點幾成的出生時間也有」才有用
 */
export const spotKey = (s) => `${s.kind}${s.role}>${s.fix}`;
/** 一張盤的盲點代碼（給 birth-variants 的 shareOf）；沒有盲點的盤是 none */
export const blindKeys = (spots) => (spots.length ? spots.map(spotKey) : ['none']);

/** 盲點的白話（App 整理）：claim 放標題、text 先講好的那面再講盲點、want 是要找的個性；life 是這個人的年紀（孩子另有講法） */
export function weakText(spot, { pron = '你', life = 'work' } = {}) {
  const t = say(spot.kind === 'much' ? WEAK_MUCH : WEAK_LACK, spot.role, pron, life);
  return { claim: t.claim, text: t.text, want: WEAK_WANT[spot.fix].who(pron, life) };
}

/**
 * 名單上誰補得到這個盲點，兩條路：個性（對方兩家以上同斷的優點有要找的那幾項，和每個人的卡片同一份優點）、
 * 八字（對方是要找的那一類，和五種人同一套 matchPerson）。兩條都符合的人只放個性那一行、標「八字上也是」，
 * 同一個名字不在兩行各出現一次。
 * @param {{name:string, role:string, top:{tag:string,label:string}[]}[]} people
 */
export function whoFills(spot, people) {
  const want = WEAK_WANT[spot.fix].tags;
  const byTrait = [];
  const byRole = [];
  for (const x of people) {
    const hit = x.top.filter((e) => want.includes(e.tag)).map((e) => e.label);
    if (hit.length) byTrait.push({ name: x.name, labels: hit, also: x.role === spot.fix });
    else if (x.role === spot.fix) byRole.push(x.name);
  }
  return { byTrait, byRole };
}

/**
 * 名單那幾行的白話。名單上一個都沒有時，給去哪裡找（和五種人卡同一句 find）。
 * 優點一樣的人寫在一起、優點只講一次（2026-12-23）：名單長時三個人常常是同一項，
 * 「（有主見、能帶頭；八字上也是）」連寫三遍，手機上佔四行，重點反而看不到。
 * @param {{name?:string, pron?:string, life?:'work'|'old'|'young'}} o name：稱呼（看自己是「你」）；pron：代名詞；life：這個人的年紀
 */
export function fillLines(f, spot, { name = '你', pron = '你', life = 'work' } = {}) {
  const lines = [];
  const same = new Map(); // 括號裡的字 → 名字（照第一次出現的順序）
  for (const x of f.byTrait) {
    const why = `${x.labels.join('、')}${x.also ? '；八字上也是' : ''}`;
    same.set(why, [...(same.get(why) || []), x.name]);
  }
  if (same.size) lines.push(`個性補得到：${[...same].map(([why, names]) => `${names.join('、')}（${names.length > 1 ? '都是' : ''}${why}）`).join('、')}。`);
  if (f.byRole.length) lines.push(`八字上是「${roleName(spot.fix, pron, life)}」：${f.byRole.join('、')}。`);
  if (!lines.length) lines.push(`名單上還沒有。${say(ROLE_PEOPLE[spot.fix].find, life, name)}`);
  return lines;
}

/**
 * 卡片外面那幾行（2026-12-23）：名單 20 個人時，一個盲點常有七、八個人「補得到」，全部列出來看不出先找誰。
 * 只列最合適的 3 位、每位一項優點：個性和八字都對得上的先、對得上比較多項的其次；個性就有 3 位時，只有八字對得上的那行也不列。
 * 有省略時 all 是完整的那幾行（畫面收在摺疊裡），沒省略是 null。只多 1 位時直接列完，不寫「等 4 位」。
 * @returns {{lines:string[], all:string[]|null}}
 */
export function fillShort(f, spot, o = {}) {
  const PICK = 3;
  const byTrait = [...f.byTrait].sort((a, b) => Number(b.also) - Number(a.also) || b.labels.length - a.labels.length);
  const cut = (list) => (list.length > PICK + 1 ? list.slice(0, PICK) : list);
  const some = { byTrait: cut(byTrait).map((x) => ({ ...x, labels: x.labels.slice(0, 1) })), byRole: byTrait.length >= PICK ? [] : cut(f.byRole) };
  const lines = fillLines(some, spot, o).map((t) => {
    const total = t.startsWith('個性') ? byTrait.length : f.byRole.length;
    const shown = t.startsWith('個性') ? some.byTrait.length : some.byRole.length;
    return total > shown ? t.replace(/。$/, `等 ${total} 位。`) : t;
  });
  const whole = some.byTrait.length === byTrait.length && some.byRole.length === f.byRole.length && byTrait.every((x) => x.labels.length < 2);
  return { lines, all: whole ? null : fillLines({ byTrait, byRole: f.byRole }, spot, o) };
}

/**
 * 大運有沒有走到要找的那一類（人生階段同一份 lifeStages：最多兩段）。沒選性別排不出大運（null）、
 * 大運走完了（空陣列）就不寫這一句。
 */
export function weakDayun(fix, stages, { pron = '你' } = {}) {
  if (!stages || !stages.length) return null;
  const st = stages.find((x) => x.role === fix);
  if (!st) return WEAK_DAYUN.none(stages.length);
  const range = `${st.startYear}–${st.endYear}（虛歲 ${st.startAge}–${st.endAge} 歲）`;
  const when = st.when === 'next' && stages[0].when === 'first' ? 'second' : st.when;
  return say(WEAK_DAYUN, when, pron, range);
}

/**
 * 推算過程：盲點怎麼挑出來的（術語放這裡，看得到的字都講白話）。
 * @param {{name?:string}} o name：稱呼
 */
export function blindWhy(spots, bazi, ys, { name = '你', life = 'work' } = {}) {
  const dm = bazi.dayMaster.wx;
  const levels = needLevels(dm, ys);
  // 名字照年紀（whoOf）：看孩子不寫「找主管、給目標的人那一類來制」
  const who = (r) => `${whoOf(r, life)}那一類`;
  const tail = '天干算 1、地支藏的算 0.5，和八字卡同一個算法；盲點的白話、要找哪種個性是 App 整理的生活經驗對照。';
  if (!spots.length) return `弱點怎麼挑：十神最多的那一類不是忌神，喜用那兩類在命盤裡也都有 1.5 以上，${name}沒有特別明顯的盲點。${tail}`;
  const parts = spots.map((s) => {
    if (s.kind === 'much') {
      const head = `十神最多是${s.role}（${s.count}），又是忌神，太多主${tooMuchOf(s.role, life)}`;
      return s.via === 'control' ? `${head}；剋${s.role}的是${s.fix}，所以找${who(s.fix)}來制`
        : `${head}；剋${s.role}的${CONTROL[s.role]}也是忌神，改找最需要的${who(s.fix)}化開`;
    }
    const wx = roleWx(dm, s.role);
    return `${levels[s.role] === 'need' ? '第一' : '第二'}喜用「${wx}」是${s.role}，在命盤裡${s.count ? `只有 ${s.count}` : '沒有'}（不到 1.5），找${who(s.fix)}補`;
  });
  return `弱點怎麼挑：${parts.join('；')}。${tail}`;
}

/**
 * 沒填出生時間（或時辰是推測的）時，這個盲點穩不穩：每個盲點底下一行註明（使用者 12/15 規格「會因時辰改變的地方要註明」）。
 * 寫法和 shareNote 同一套；same.none：沒有一個時辰排出這個盲點（畫面照三柱看，四柱全部換掉也是有的）；
 * zero：畫面上沒有盲點，比的是「沒有明顯的盲點」這個結果
 */
export function blindNote({ same, guess = false, window = false, zero = false }) {
  const head = `${guess ? '時辰是推測的' : '沒填出生時間'}：`;
  // 十二個時辰怎麼排的，同一頁老師卡的註明已經講過；這裡每個盲點各一句，只留結果，一行放得下
  const scan = window ? '記得的時段裡' : '';
  const it = zero ? '沒有明顯的盲點' : '有這個盲點';
  if (same.none) return `${head}上面照${guess ? '推測的時辰' : '年、月、日三柱'}看；${scan}${zero ? '排上時辰都看得到盲點' : '排上時辰都沒有這個盲點'}。補上出生時間才準。`;
  return `${head}${scan}${same.all ? '每個時辰都' : `${same.word}的時辰也`}${it}。`;
}
