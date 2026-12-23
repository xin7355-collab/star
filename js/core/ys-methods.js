// 喜用神三種取法並列，和「用過去的年份核對」（2026-12-22：使用者要的是準確）。
//
// 為什麼：全 App 的喜忌都從扶抑法（日主強弱）來。老師和書上常用的還有調候（出生季節的冷暖）、格局（出生月份的主軸），
// 同一張盤三種取法常常不一樣：1,464 張樣本盤裡約四成看法相反。以前只把調候列在八字頁，看的人不知道「最需要金」站不站得住，也沒有辦法自己驗。
// ・三種都算、並列，寫出一不一致（agreementOf）。「把握」講的是三種說得一不一樣，不是會不會準的機率。
// ・使用者記得的過去年份（順、普通、不順）照三種各對一次（checkPast），附打亂順序的對照；要不要換由使用者決定，程式不自動換。
// ・換了存進這個人的資料（records.js 的 ys），全 App 的 yongShen 都照那一種；四柱變了就不套（bazi.js 的 ysPick）。
//
// 調候、格局的「忌」：《窮通寶鑑》只講先用什麼、沒有列忌神，這裡照通行的定義取「剋掉它的五行」；格局照《子平真詮》取運的喜忌
//（geju.js 的 LUCK）換成五行。都是本 App 為了三種能放在一起比而整理的。

import { GAN_WX, WUXING, yongShen, ganzhiTone, yearGanZhi, chartKey, YS_METHOD } from './bazi.js';
import { tiaohou } from './tiaohou.js';
import { geju } from './geju.js';
import { toneItems } from './levels.js';

export const METHODS = [
  { id: 'fuyi', name: YS_METHOD.fuyi, look: '看日主強弱', how: '太弱就補，太強就洩' },
  { id: 'tiaohou', name: YS_METHOD.tiaohou, look: '看出生季節', how: '冬天生的要暖，夏天生的要潤' },
  { id: 'geju', name: YS_METHOD.geju, look: '看出生月份', how: '月份定下的主軸要什麼幫忙、怕什麼干擾' },
];

// 五行照相生的順序（木火土金水）往後數：1 我生的、2 我剋的、3 剋我的、4 生我的；十神就是這樣定的
const stepOf = (wx, n) => WUXING[(WUXING.indexOf(wx) + n) % 5];
const childOf = (wx) => stepOf(wx, 1);
const keOf = (wx) => stepOf(wx, 3);
const motherOf = (wx) => stepOf(wx, 4);
const SS_STEP = { 比肩: 0, 劫財: 0, 食神: 1, 傷官: 1, 偏財: 2, 正財: 2, 七殺: 3, 正官: 3, 偏印: 4, 正印: 4 };
const uniq = (list) => [...new Set(list)];

/**
 * 忌的五行至少要有一個（看流年要知道什麼不好）：照給的順序拿掉已經當喜用的；都拿掉了就取全盤份量最重、又不是喜用的那一個
 * （它再多就失衡，和扶抑法中和盤的取法一樣）
 */
function avoidOf(list, like, weight) {
  const out = uniq(list).filter((w) => !like.includes(w));
  return out.length ? out : [...WUXING].filter((w) => !like.includes(w)).sort((a, b) => weight[b] - weight[a]).slice(0, 1);
}

/** 這張盤照某一種方法取的喜用：{method, primary, secondary, avoid}；listed：書上真的列出來的五行（其次的那個可能是我們補的） */
export function pickOf(bazi, method) {
  const own = yongShen(bazi, { own: true });
  if (!own) return null;
  if (method === 'tiaohou') {
    const like = uniq(tiaohou(bazi).use.map((g) => GAN_WX[g]));
    // 只列一個用神的月份，其次取生它的五行（用神的來源）
    const pair = [like[0], like[1] || motherOf(like[0])];
    return { method, primary: pair[0], secondary: pair[1], avoid: avoidOf(like.slice(0, 2).map(keOf), uniq([...like, pair[1]]), own.weight), listed: like };
  }
  if (method === 'geju') {
    const g = geju(bazi);
    const dm = bazi.dayMaster.wx;
    const like = uniq(g.likes.map((ss) => stepOf(dm, SS_STEP[ss])));
    const fear = uniq(g.fears.map((ss) => stepOf(dm, SS_STEP[ss]))).filter((w) => !like.includes(w));
    // 只喜一種的格局（例如身弱的食神格只喜比劫），其次取生它或它生的，挑格局不怕的那個
    const second = like[1] || [motherOf(like[0]), childOf(like[0])].find((w) => !fear.includes(w)) || motherOf(like[0]);
    return { method, primary: like[0], secondary: second, avoid: avoidOf([...fear, keOf(like[0])], uniq([...like, second]), own.weight).slice(0, 2), listed: like };
  }
  return { method: 'fuyi', primary: own.primary, secondary: own.secondary, avoid: own.avoid, listed: [own.primary, own.secondary] };
}

/** 存進名單的那一份：換成別的取法才存，改回扶抑法就拿掉（回傳 null） */
export function storedPick(bazi, method) {
  if (method === 'fuyi' || !YS_METHOD[method]) return null;
  const { primary, secondary, avoid } = pickOf(bazi, method);
  return { method, primary, secondary, avoid, key: chartKey(bazi.pillars) };
}

/** 另一種取法對「現在用的那個五行」怎麼看：same 也要它、near 方向接近、none 沒有意見、differ 相反 */
function viewOf(x, cur) {
  if (x.avoid.includes(cur.primary) || cur.avoid.includes(x.primary)) return 'differ';
  if (x.listed.includes(cur.primary)) return 'same';
  return x.primary === cur.secondary ? 'near' : 'none';
}

/**
 * 三種取法放在一起：現在用的是哪一種、另外兩種同不同意、把握高低。
 * @returns {null|{cur:string, rows:Array<{id, name, look, how, pick, view:'now'|'same'|'near'|'none'|'differ'}>, sure:'high'|'mid'|'low', edge:boolean, text:string, detail:string, short:string}}
 *   edge：身強弱在分界附近、換一邊看喜用就不同（只跟扶抑法有關）；text：一句結論；detail：三種各要什麼，一句講一種
 *  （同一句不寫兩派，scripts/copy-rules.mjs 的 mixedSchools）；short：接在老師斷語後面的幾個字
 */
export function agreementOf(bazi) {
  const now = yongShen(bazi);
  if (!now) return null;
  const own = yongShen(bazi, { own: true });
  const cur = pickOf(bazi, now.method);
  const rows = METHODS.map((m) => {
    const pick = m.id === cur.method ? cur : pickOf(bazi, m.id);
    return { ...m, pick, view: m.id === cur.method ? 'now' : viewOf(pick, cur) };
  });
  const others = rows.filter((r) => r.view !== 'now');
  const against = others.filter((r) => r.view === 'differ');
  const p = cur.primary;
  // 從格、化氣、專旺的盤（約 1.5%）還有順勢取用的一派，主要的五行不同就是又多一種相反的看法
  const outer = own.special && own.special.alt.primary !== p ? own.special : null;
  const edge = cur.method === 'fuyi' && own.borderline && own.alt.primary !== p;
  const sure = against.length || outer ? 'low' : others.every((r) => r.view === 'same') && !edge ? 'high' : 'mid';
  const allSame = others.every((r) => r.view === 'same');
  const text = sure === 'high' ? `三種取法都要「${p}」，把握高。`
    : sure === 'low' ? `${against.length ? '三種取法不同' : `這張盤合「${outer.name}」的條件，順勢取用的一派反而要「${outer.alt.primary}」`}，把握低：先照${YS_METHOD[cur.method]}。`
      : allSame ? `三種取法都要「${p}」，但強弱在分界附近，也有人會取「${own.alt.primary}」：把握普通。`
        : `另外兩種沒有反對「${p}」，也沒有都要它：把握普通。`;
  const detail = rows.map((r) => `${r.name}（${r.look}）要「${r.pick.listed.join('、')}」。`).join('');
  return { cur: cur.method, rows, sure, edge: !!edge, text, detail, short: { high: '三種取法一致', mid: '把握普通', low: '取法不同，把握低' }[sure] };
}

// ── 用過去的年份核對

/** 最少記幾年才比（最多幾年在 records.js 的 PAST_MAX） */
export const PAST_MIN = 5;
export const PAST_RUNS = 1000;

/** 某一年照某一種取法是順（1）、普通（0）、要守（-1）：看流年天干、地支各是喜還是忌 */
export const yearToneBy = (bazi, pick, year) => Math.sign(toneItems(ganzhiTone(bazi, yearGanZhi(year), pick)).reduce((a, x) => a + x.v, 0));

/** 固定種子的亂數（mulberry32）：同一份資料每次算出一樣的對照 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 使用者記得的過去年份，照三種取法各對一次。
 * 對上＝說的和過的一樣；相反＝說順卻不順、說要守卻過得順；其他（一邊普通）不加不減。分數＝對上減相反。
 * 對照：年份不動，把「順、普通、不順」打亂重配 1,000 次，每次一樣從三種裡挑最好的——三種挑最好，本來就容易剛好，對照也要這樣挑才公平。
 * @param {Array<{y:number, v:1|0|-1}>} years
 * @returns {{n:number, ready:boolean, need:string, rows:Array<{id, name, hit:number, miss:number, score:number}>, best:string[], pct:number, level:'strong'|'weak'|'none'}}
 *   ready：夠不夠比（至少 5 年，而且順和不順都要有）；best：分數最高的那幾種；pct：打亂後也一樣好的百分比
 */
export function checkPast(bazi, years) {
  const picks = METHODS.map((m) => ({ ...m, pick: pickOf(bazi, m.id) }));
  const vs = years.map((x) => x.v);
  const tones = picks.map(({ pick }) => years.map((x) => yearToneBy(bazi, pick, x.y)));
  const count = (t, list) => {
    const hit = list.filter((v, i) => v === t[i]).length;
    const miss = list.filter((v, i) => v * t[i] < 0).length;
    return { hit, miss, score: hit - miss };
  };
  const rows = picks.map((m, i) => ({ id: m.id, name: m.name, ...count(tones[i], vs) }));
  const n = years.length;
  const need = n < PAST_MIN ? `再記 ${PAST_MIN - n} 年就能比` : !vs.includes(1) ? '還要有過得順的年份才比得出來' : !vs.includes(-1) ? '還要有不順的年份才比得出來' : '';
  if (need) return { n, ready: false, need, rows, best: [], pct: 100, level: 'none' };
  const top = Math.max(...rows.map((r) => r.score));
  const rand = rng(20261222);
  let ge = 0;
  for (let k = 0; k < PAST_RUNS; k += 1) {
    const mixed = shuffled(vs, rand);
    if (Math.max(...tones.map((t) => count(t, mixed).score)) >= top) ge += 1;
  }
  const p = (ge + 1) / (PAST_RUNS + 1);
  return { n, ready: true, need: '', rows, best: rows.filter((r) => r.score === top).map((r) => r.id), pct: Math.max(1, Math.round(p * 100)), level: p <= 0.05 ? 'strong' : p <= 0.2 ? 'weak' : 'none' };
}
