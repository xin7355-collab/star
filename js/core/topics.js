// 人生專題：財運（正財、偏財）、感情婚姻、貴人與人際、置產居家、考試進修、健康保養。
//
// 使用者回饋：「有沒有針對偏財、正財來說明？財運以外有價值的也說明清楚，或者推薦我怎麼做」。
// 每個專題同一個結構：你是哪一型（好幾個系統一起看，一致才下結論、相反照實講）→ 白話的依據 → 推薦做法 →
// 未來 10 年哪幾年比較好、哪幾年要保守。財運另外把常見的賺錢方式依命盤和測驗排出適合程度，每一項寫原因。
// 規則是本 App 依台灣常見的八字、紫微看法整理的（哪個十神、哪一宮管什麼），不是查證過的預測，也不是投資建議。
// 純函式（不載入函式庫，資料由畫面算好傳進來），可在 Node 測試（tests/topics.test.js）。

import { yongShen, liunian, shensha, branchRelations, TIANYI, wenchangLookups, liChunYear, wuxingExtremes } from './bazi.js';
import { hongLuan } from './shensha-rules.js';
import { natalWealth, ziweiWealth } from './windfall.js';
import { baziWealthStore, ziweiWealthStore } from './fengshui.js';
import { dominantShishen } from './reading.js';
import { roleOf, WX_BOOST } from './master-texts.js';
import { sanFang } from './ziwei-pattern.js';
import { SHENGXIAO, ZHI } from './calendar.js';
import { ZIWEI_STARS, SIGN_DETAIL, TAGS } from './reading-texts.js';
import { SIGNS } from './zodiac.js';
import { MONEY_TYPE, CHANNELS, KEEP_TIPS, ELEMENT_CARE, TOPIC_LIST } from './topics-texts.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI_STR = '子丑寅卯辰巳午未申酉戌亥';
const WX5 = ['木', '火', '土', '金', '水'];
const ZHI_WX = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const mod = (a, n) => ((a % n) + n) % n;
const round = (x) => Math.round(x * 10) / 10;
const pal = (n) => (n === '命宮' ? n : `${n}宮`);
const who = (name) => (name && name !== '你' ? name : '你');

/**
 * 各專題共用的資料：喜用、十神份量、未來 10 年的八字流年、紫微流年（流年命宮在哪一宮、四化進哪一宮）。
 * @param {{bazi?:object|null, ziwei?:object|null, natal?:object|null, reading?:object|null, quiz?:object|null, gender?:string,
 *   today:{y,m,d}, table?:object|null, lifePath?:number|null, mayaAnalog?:string|null}} o
 *   ziwei：多胞胎借宮後的盤（loadProfile 的 ziwei）；table：紫微流年四化表（ziwei.js yearMutagenTable）；
 *   mayaAnalog：瑪雅支持位的一句話（畫面算好傳進來，這裡不載入瑪雅模組）
 */
export function topicContext({ bazi = null, ziwei = null, natal = null, reading = null, quiz = null, gender = '', today, table = null, lifePath = null, mayaAnalog = null }) {
  const ok = !!(bazi && bazi.ok);
  const ys = ok ? yongShen(bazi) : null;
  const dmWx = ok ? bazi.dayMaster.wx : null;
  const groups = ok ? dominantShishen(bazi).score : null;
  const wxOf = (role) => WX5.find((wx) => roleOf(dmWx, wx) === role);
  /** 某一類十神對你是喜、忌還是平 */
  const tone = (role) => {
    if (!ys) return '平';
    const wx = wxOf(role);
    return wx === ys.primary || wx === ys.secondary ? '喜' : ys.avoid.includes(wx) ? '忌' : '平';
  };
  // 八字流年以立春換年：1 月到立春前從上一個立春年開始
  const y0 = liChunYear(today);
  const years = Array.from({ length: 10 }, (_, i) => y0 + i);
  const lns = ok ? liunian(bazi, years) : [];
  const starAt = new Map();
  if (ziwei) for (const p of ziwei.palaces) for (const s of [...p.major, ...p.minor]) starAt.set(s.name, p.name);
  /** 某一年的紫微流年：流年命宮在哪一宮、祿權科忌各進哪一宮（四化看那一年的天干、流年命宮看地支） */
  const zyear = (y) => {
    if (!ziwei || !table) return null;
    const stars = table[GAN[mod(y - 4, 10)]] || [];
    const branch = ZHI_STR[mod(y - 4, 12)];
    const [lu, quan, ke, ji] = stars.map((s) => starAt.get(s) || null);
    return { palace: (ziwei.palaces.find((p) => p.branch === branch) || {}).name || null, lu, quan, ke, ji, stars };
  };
  const palace = (n) => (ziwei ? ziwei.palaces.find((p) => p.name === n) || null : null);
  const consensus = new Set(reading && reading.ranked ? reading.ranked.filter((t) => t.count >= 2).map((t) => t.tag) : []);
  return {
    bazi: ok ? bazi : null, ziwei, natal, reading, quiz, gender, today, ys, dmWx, groups, tone, years, lns, zyear, palace, consensus, lifePath, mayaAnalog,
    ss: ok ? shensha(bazi) : [],
    hasShen: (name) => ok && shensha(bazi).some((x) => x.name === name),
  };
}

/** 年份清單 → 比較好的年份（最多 3 個）和要保守的年份（最多 2 個） */
function pickYears(list, { goodAt = 1.5, careAt = -1 } = {}) {
  const good = list.filter((y) => y.score >= goodAt).sort((a, b) => b.score - a.score || a.year - b.year).slice(0, 3).sort((a, b) => a.year - b.year);
  const care = list.filter((y) => y.score <= careAt).sort((a, b) => a.score - b.score || a.year - b.year).slice(0, 2).sort((a, b) => a.year - b.year);
  return { good, care, all: list, goodAt, careAt };
}
const yearLine = (y) => `${y.year}（${y.why.join('、')}）`;
const TONE_V = { 喜: 0.5, 忌: -0.5 };
/**
 * 干支對你的喜忌加減分（天干、地支各半分）和原因。分數有動就一定要寫為什麼：以前只加分不寫原因，
 * 只因干支都是忌神就被列進「要保守」的年份，句子變成「2034：。」、逐年看寫「要保守：沒有特別的訊號」
 * （掃 384 張盤有 118 張）。一喜一忌會互相抵消，分數沒動就不寫。
 */
function gzPoints(t) {
  const gv = t ? TONE_V[t.gan] || 0 : 0;
  const zv = t ? TONE_V[t.zhi] || 0 : 0;
  const v = gv + zv;
  if (!v) return { v: 0, why: '' };
  const what = gv && zv ? (t.ganWx === t.zhiWx ? `干支都屬${t.ganWx}` : `天干屬${t.ganWx}、地支屬${t.zhiWx}`) : gv ? `天干屬${t.ganWx}` : `地支屬${t.zhiWx}`;
  return { v, why: `${what}（對你${v > 0 ? '有利' : '不利'}）` };
}

// ── 財運 ────────────────────────────────────────────────────────────────

/** 紫微財帛宮的型（和 windfall.js 的看法一樣，只取本命，不含今年的流年） */
function ziweiMoneyType(C) {
  const cai = C.palace('財帛');
  if (!cai) return null;
  const major = cai.major.map((s) => s.name);
  const all = [...cai.major, ...cai.minor];
  const names = all.map((s) => s.name);
  const kind = major.some((n) => ['貪狼', '破軍', '七殺', '廉貞'].includes(n)) ? 'pian' : major.some((n) => ['武曲', '天府', '太陰'].includes(n)) ? 'zheng' : null;
  const fireGreed = [cai, C.palace('命宮')].some((p) => { const n = [...p.major, ...p.minor].map((s) => s.name); return n.includes('貪狼') && (n.includes('火星') || n.includes('鈴星')); });
  return {
    kind, major, fireGreed,
    lu: all.some((s) => s.mutagen === '化祿') || names.includes('祿存'),
    ji: all.some((s) => s.mutagen === '化忌'),
    void: names.some((n) => n === '地空' || n === '地劫'),
  };
}

/** 八字財星的多寡 → 正財、偏財、都有、經營累積 */
function baziMoneyKind(nw) {
  if (!nw) return null;
  const { pian, zheng } = nw;
  if (pian + zheng < 1) return 'build';
  if (pian >= 1.5 && zheng >= 1.5) return 'both';
  if (pian > zheng) return 'pian';
  if (zheng > pian) return 'zheng';
  return 'both';
}

/** 賺錢方式的適合程度：每一項加減分都寫原因 */
export function rankChannels(C, f) {
  const q = C.quiz;
  const b5 = (k) => (q ? q.big5[k] : null);
  const ri = (k) => (q ? q.riasec[k] : null);
  const rows = CHANNELS.map((c) => ({ ...c, score: 0, reasons: [] }));
  const add = (id, v, text) => { const r = rows.find((x) => x.id === id); r.score += v; r.reasons.push({ v, text }); };
  const has = (...tags) => tags.some((t) => C.consensus.has(t));
  if (f.zheng) add('salary', 2, '正財型：穩定收入最對味');
  if (f.guansha) add('salary', 1, '官殺多：在有制度的組織裡最能發揮');
  if (f.weak) add('salary', 1, '身弱：穩定的收入比衝刺更適合你');
  if ((b5('C') ?? 0) >= 60 || (ri('C') ?? 0) >= 60) add('salary', 1, '測驗：有條理、守紀律');
  if (has('steady', 'disciplined')) add('salary', 1, '個性穩重自律（好幾個系統一致）');
  if (f.talent) add('skill', 2, '才華生財：八字食傷和財星都有');
  else if (f.shishang) add('skill', 1, '食傷多：有才華可以變現');
  if ((b5('O') ?? 0) >= 60 || (ri('A') ?? 0) >= 60 || (ri('I') ?? 0) >= 60) add('skill', 1, '測驗：開放、喜歡創作或研究');
  if (has('creative', 'analytic', 'learning')) add('skill', 1, '有創意、愛思考（好幾個系統一致）');
  if (f.pian) add('side', 2, '偏財型：本業以外的機會多');
  if (f.talent) add('side', 1, '才華可以拿來兼差');
  if (f.yima) add('side', 1, '命帶驛馬：跑動、出差、外地的機會多');
  if (f.weak) add('side', -1, '身弱：兼太多會累，挑一個就好');
  if (f.pian && f.strong) add('biz', 2, '偏財型又撐得起財：敢衝也接得住');
  if (has('lead', 'independent')) add('biz', 1, '有主見、獨立（好幾個系統一致）');
  if ((ri('E') ?? 0) >= 60) add('biz', 1, '測驗：企業型，喜歡說服和帶領');
  if (f.weak) add('biz', -2, '身弱：創業的壓力和風險扛起來比較吃力');
  if (f.bijie) add('biz', -1, '比劫多：合夥容易起糾紛');
  if (f.zw && (f.zw.ji || f.zw.void)) add('biz', -1, '財帛宮有化忌或空劫：資金容易卡住');
  if (q && ri('E') <= 40) add('biz', -1, '測驗：不太喜歡談判、說服人');
  if (f.vault) add('invest', 2, '命帶財庫：守得住，適合長期累積');
  if (f.noVault) add('invest', 1, '命裡沒財庫：用定期定額當「制度財庫」');
  if (f.zheng) add('invest', 1, '正財型：細水長流最適合');
  if (f.zw && f.zw.lu) add('invest', 1, '財帛宮有祿：錢財來源順');
  if ((b5('C') ?? 0) >= 60) add('invest', 1, '測驗：有紀律，定期定額做得到');
  add('spec', -1, '短線的勝率對誰都低');
  if (f.pian && f.strong) add('spec', 2, '偏財型又撐得起財：機會財接得住');
  if (f.zw && (f.zw.kind === 'pian' || f.zw.fireGreed)) add('spec', 1, f.zw.fireGreed ? '紫微有火貪或鈴貪：偏財有突發的機會' : '紫微財帛宮是偏財型');
  if (f.weak) add('spec', -2, '身弱：一賠就影響生活和心情');
  if (f.bijie) add('spec', -2, '比劫多：容易被朋友帶著投資、破財');
  if (f.zw && (f.zw.ji || f.zw.void)) add('spec', -1, '財帛宮有化忌或空劫：錢來得快去得快');
  if (q && b5('S') <= 40) add('spec', -2, '測驗：情緒容易起伏，盯盤會很累');
  if (q && b5('S') >= 70) add('spec', 1, '測驗：抗壓、情緒穩');
  if (f.home > 0) add('estate', 2, '田宅宮有祿：房地產、家族資源有緣');
  if (f.vault) add('estate', 1, '命帶財庫：適合把錢放進看得到的資產');
  if (f.zheng) add('estate', 1, '正財型：適合穩健的資產');
  if (f.home < 0) add('estate', -1, '田宅宮有化忌或空劫：買房要多比較、多看合約');
  if (f.pian) add('lottery', 1, '偏財型：偶爾有小確幸');
  else add('lottery', -1, '沒有明顯的偏財：中獎機率和大家一樣低');
  const sorted = [...rows].sort((a, b) => b.score - a.score || CHANNELS.findIndex((x) => x.id === a.id) - CHANNELS.findIndex((x) => x.id === b.id));
  // 彩券不管幾分都不推薦當賺錢方式（只當娛樂）
  const top = sorted.filter((r) => r.id !== 'lottery' && r.score >= 1).slice(0, 3);
  const bad = sorted.filter((r) => r.score <= -1).sort((a, b) => a.score - b.score).slice(0, 3);
  return { rows: sorted, top, bad };
}

const firstReason = (r, sign) => (r.reasons.find((x) => (sign > 0 ? x.v > 0 : x.v < 0)) || { text: '' }).text;
const shortLabel = (c) => c.short || c.label.split('（')[0];
/** 年份的依據（給「為什麼」用）：2028（正財年、流年化祿進財帛宮） */
const yearsWhy = (list) => list.map((y) => `${y.year}：${y.why.join('、')}`).join('；');
/** 句子結尾補句號（已經有句號、問號就不補） */
const end = (t) => (/[。！？]$/.test(t) ? t : `${t}。`);

// 使用者回饋（2026-11-29）：「敘述都沒有講清楚，感覺在唸標題，反而還要看依據裡面才會講。」
// 所以每個專題改成：斷語一句話 → 重點逐點講（結論＋為什麼＋怎麼做），原因就寫在那一點底下；
// 術語第一次出現就在括號給白話，其餘的由每張卡的「看不懂的名詞」補（ui/glossary-ui.js）。

const MONEY_CLAIM = {
  zheng: '錢主要靠穩定的工作和專業累積',
  pian: '本業以外的機會比一般人多',
  both: '本業當主力，額外的機會當加分',
  build: '錢看你怎麼經營，靠時間累積',
};
const MONEY_SO = {
  zheng: '把一個專業做深、穩定加薪最有效；投資用定期定額，不必羨慕別人的快錢。',
  pian: '本業當底、偏財當加分：機會來了可以接，但生活費不要押在不固定的收入上。',
  both: '本業的收入顧好當底，額外的機會挑和本業相關的接，起伏才不會太大。',
  build: '挑一個專業長期做，定期存錢、定期定額投資，讓時間幫你累積。',
};

function moneyTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const nw = natalWealth(C.bazi);
  const bws = baziWealthStore(C.bazi, liChunYear(C.today));
  const zws = ziweiWealthStore(C.ziwei);
  const zw = C.ziwei ? ziweiMoneyType(C) : null;
  const g = C.groups;
  const strength = C.ys.strength;
  // ── 錢從哪裡來：八字財星多寡、紫微財帛宮，兩個一致才說「一致」
  const bk = baziMoneyKind(nw);
  let kind = bk;
  // 兩個系統合起來怎麼說（接在「為什麼」最後，短短一句）
  let agree = '';
  if (zw && zw.kind) {
    if (bk === zw.kind) agree = '，八字和紫微一致';
    else if (bk === 'build') { kind = zw.kind; agree = '，所以採用紫微的看法'; }
    else if ((bk === 'pian' && zw.kind === 'zheng') || (bk === 'zheng' && zw.kind === 'pian')) { kind = 'both'; agree = '，八字和紫微各說一種，所以兩種都有'; }
    else agree = '，以八字為主';
  } else if (zw) agree = bk === 'build' ? '' : '，以八字為主';
  else agree = bk === 'build' ? '' : '（沒有出生時間或性別，紫微沒有算進來）';
  const type = MONEY_TYPE[kind];
  const f = {
    zheng: kind === 'zheng' || kind === 'both', pian: kind === 'pian' || kind === 'both',
    talent: g.食傷 >= 1.5 && g.財 >= 1, shishang: g.食傷 >= 1.5, bijie: g.比劫 >= 2, guansha: g.官殺 >= 1.5,
    weak: strength === '身弱', strong: strength !== '身弱',
    vault: bws.have.length > 0 && !bws.opened.length, vaultOpen: bws.opened.length > 0, noVault: !bws.have.length,
    yima: C.hasShen('驛馬'), zw, home: zws ? zws.tone : 0,
  };
  const caiTone = C.tone('財');
  const ch = rankChannels(C, f);
  // ── 未來 10 年：流年十神、喜忌、紫微流年四化進財帛或田宅、財庫沖開
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      const ss = ln.shishen;
      if (ss === '正財' || ss === '偏財') { s += caiTone === '忌' ? 0.5 : f.strong ? 1.5 : 1; w.push(`${ss}年`); }
      else if (ss === '食神' || ss === '傷官') { s += 0.5; w.push(`${ss}年（才華生財）`); }
      else if (ss === '劫財') { s -= 1.5; w.push('劫財年（容易破財、被借錢）'); }
      else if (ss === '比肩' && f.strong) { s -= 0.5; w.push('比肩年（錢容易被分走）'); }
      const gz = gzPoints(ln.tone);
      s += gz.v;
      if (gz.why) w.push(gz.why);
    }
    const z = C.zyear(y);
    if (z) {
      if (z.lu === '財帛' || z.lu === '田宅') { s += 1; w.push(`流年化祿進${pal(z.lu)}`); }
      if (z.ji === '財帛') { s -= 1.5; w.push('流年化忌進財帛宮'); }
      if (z.palace === '財帛') { s += 0.5; w.push('流年命宮走到財帛宮'); }
    }
    if (bws.openYears.includes(y)) w.push('財庫被沖動（進出變大）');
    return { year: y, score: round(s), why: w };
  });
  const yp = pickYears(yrs);

  const points = [];
  // 1. 你是哪一型：直接講正財、偏財是什麼，和你的財星有幾個
  const zwWhy = zw ? `；紫微看管錢的財帛宮，主星${zw.major.length ? zw.major.join('、') : '從缺（借對面的宮看）'}${zw.kind === 'pian' ? '是敢冒險的偏財型' : zw.kind === 'zheng' ? '是穩定累積的正財型' : '沒有明顯偏哪一種'}${zw.fireGreed ? '，又有火貪或鈴貪（突發的偏財機會）' : ''}` : '';
  points.push({
    tone: 'info',
    claim: `${type.label}：${MONEY_CLAIM[kind]}`,
    because: `八字裡代表錢的字叫財星：正財是穩定、可預期的錢（薪水、固定客戶），偏財是看機會的錢（獎金、副業、投資）。你的八字正財 ${nw.zheng}、偏財 ${nw.pian}（天干算 1、地支裡藏的算 0.5），${{ zheng: '正財比較多', pian: '偏財比較多', both: '兩種都有', build: '兩種都不多' }[bk]}${zwWhy}${agree}。${f.talent ? `另外食傷（才華、表達）有 ${g.食傷}、財星有 ${g.財}，屬於「才華生財」：靠作品和專業賺錢特別順。` : ''}${C.lifePath === 8 ? '生命靈數 8 也對錢和資源特別敏感。' : ''}`,
    so: MONEY_SO[kind],
  });
  // 2. 接不接得住：財星對你是喜是忌、日主強弱
  const dmWhy = `日主（八字裡代表你自己的字）${strength}`;
  const carry = caiTone === '喜'
    ? { tone: 'good', claim: '接得住：賺錢的事你做起來順手', because: `財星對你是喜用（對你有幫助的五行），賺錢的事做起來順手、錢越多越有精神；${dmWhy}，${f.strong ? '大機會來了也扛得住' : '但體力要顧好'}。`, so: '機會來了可以接，但先想好怎麼守（下一點）。' }
    : caiTone === '忌'
      ? { tone: 'bad', claim: '錢多事也多：要量力而為', because: `財星對你是忌神（對你不利的五行），${dmWhy}${f.weak && g.財 >= 2 ? `，財星又有 ${g.財}（財多身弱：機會多但扛不住）` : ''}：錢一多，壓力和雜事也跟著來。`, so: '一次只接一件、別貪多；先把體力、專業和靠得住的夥伴準備好，錢才留得住。' }
      : f.weak
        ? { tone: 'info', claim: '先顧好自己，機會來了才接得住', because: `${dmWhy}，財星對你不好也不壞：機會不缺，但要有體力和支援才接得穩。`, so: '求財前先顧好身體和專業，別一次扛大投資或高槓桿。' }
        : { tone: 'good', claim: '撐得起財：機會來了接得住', because: `${dmWhy}（精力足、扛得起壓力），財星對你不好也不壞：錢多的時候撐得住。`, so: '把握財運比較好的年份（最後一點），機會來了可以接。' };
  points.push(carry);
  // 3. 守不守得住：財庫、比劫、紫微財帛宮和田宅宮
  const keepWhy = [
    f.vault && `八字有財庫（收藏財星的地支：${bws.have.join('、')}），還沒被沖開`,
    f.vaultOpen && `八字有財庫（${bws.have.join('、')}），但已經被沖開，錢進出都大`,
    f.noVault && '八字沒有財庫（收藏財星的那個地支不在你的命盤裡），錢不會自己留下來',
    f.bijie && `比劫（代表朋友、同儕的字）有 ${g.比劫}，朋友、合夥容易把錢分走`,
    zw && zw.ji && '紫微管錢的財帛宮有化忌（卡關、放不下的記號），錢財容易起伏',
    zw && zw.void && '財帛宮有地空、地劫，錢來得快也去得快',
    zw && zw.lu && '財帛宮有祿，錢的來源順',
    zws && zws.tone > 0 && '田宅宮（紫微看存錢的宮）有祿，適合把錢放進房子這類看得到的資產',
    zws && zws.tone < 0 && '田宅宮（紫微看存錢的宮）有化忌或空劫，家用支出容易超出預期',
  ].filter(Boolean);
  const leak = f.bijie || (zw && (zw.ji || zw.void));
  const keepClaim = f.vault ? (leak ? '有財庫，但要防錢被分走' : '守得住：天生存得了錢') : f.vaultOpen ? '大進大出：要靠規則守財' : '錢不會自己留下來：要靠方法守';
  const keepSo = [f.noVault && KEEP_TIPS.noVault, f.vaultOpen && KEEP_TIPS.openVault, f.vault && '把錢慢慢換成看得到的資產（房子、定存、長期投資），讓財庫發揮作用。', f.bijie && KEEP_TIPS.bijie, zw && (zw.ji || zw.void) && KEEP_TIPS.leak].filter(Boolean).slice(0, 2).join('');
  points.push({ top: true, tone: f.vault && !leak ? 'good' : leak || f.vaultOpen ? 'bad' : 'info', claim: keepClaim, because: end(keepWhy.join('；')), so: keepSo });
  // 4. 最適合、不建議的賺錢方式（8 種全部比一比在下面）
  points.push({
    top: true,
    tone: 'good',
    claim: ch.top.length ? `最適合：${ch.top.map(shortLabel).join('、')}` : '沒有特別突出的方式：以本業為主',
    because: ch.top.length ? `依命盤和測驗加減分，分數最高的三種：${ch.top.map((c) => `${shortLabel(c)}（${firstReason(c, 1)}）`).join('；')}。` : '8 種賺錢方式依命盤和測驗加減分，沒有一種明顯比較適合。',
    so: ch.bad.length ? `不建議或只能小額：${ch.bad.map((c) => `${shortLabel(c)}（${firstReason(c, -1)}）`).join('；')}。8 種方式全部比一比在下面。` : '先把本業的專業做深；8 種方式全部比一比在下面。',
  });
  // 5. 什麼時候衝、什麼時候守
  if (yp.good.length || yp.care.length) {
    points.push({
      top: true,
      tone: yp.good.length ? 'good' : 'bad',
      claim: [yp.good.length && `財運比較好：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `要保守：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
      because: `看每一年的干支和你的八字、紫微四化有沒有進管錢的宮：${yearsWhy([...yp.good, ...yp.care].sort((a, b) => a.year - b.year))}。`,
      so: '加薪、換工作、投資自己、置產排在比較好的年份；要保守的年份不借錢、不作保、不衝動投資。',
    });
  } else points.push({ tone: 'info', claim: '未來 10 年財運起伏不大', because: '每一年的干支和紫微四化，對你的財運加減分都不多，沒有特別好或特別要小心的年份。', so: '穩穩累積就是最好的策略。' });

  const carryShort = caiTone === '喜' || (caiTone !== '忌' && !f.weak) ? '接得住' : caiTone === '忌' ? '錢多事也多' : '要先顧好自己';
  const keepShort = f.vault ? (leak ? '要防錢被分走' : '守得住') : f.vaultOpen ? '大進大出' : '要靠方法守';
  const keep = [KEEP_TIPS.base, KEEP_TIPS.emergency];
  if (f.bijie) keep.push(KEEP_TIPS.bijie);
  if (f.pian) keep.push(KEEP_TIPS.pian);
  if (zw && (zw.ji || zw.void)) keep.push(KEEP_TIPS.leak);
  if (f.noVault) keep.push(KEEP_TIPS.noVault);
  if (f.vaultOpen) keep.push(KEEP_TIPS.openVault);
  if (f.weak) keep.push(KEEP_TIPS.weak);
  return {
    id: 'money', badge: type.label,
    verdict: `老師看${W}的財運：${type.label}，${carryShort}，${keepShort}。`,
    points,
    why: [],
    remedies: [{ title: '守財做法，一步一步來', steps: keep }],
    boosts: [
      '偏財的好日子：到「占卜 → 樂透」看未來 7 天的偏財走勢（只當參考，彩券只當娛樂）。',
      '家裡的財位、財庫怎麼擺：看「開運佈置」。',
      ...(f.talent ? ['才華生財：把會的東西整理成作品集或課程，接案、教課比單靠薪水更有成長空間。'] : []),
    ],
    channels: ch.rows,
    years: yp,
    notes: ['這不是投資建議：賺錢方式的適合程度只是依命盤和測驗的傾向排出來的，投資標的和風險要自己研究。'],
    combos: [
      { label: '樂透', why: '未來 7 天的偏財走勢', go: ['oracle', { panel: 'lotto' }] },
      { label: '開運佈置', why: '財位、財庫的擺設', go: ['destiny', { tool: 'fengshui' }] },
      { label: '工作與未來方向', why: '適合的工作和真實薪資', go: ['destiny', { tool: 'career' }] },
    ],
  };
}

// ── 感情與婚姻 ───────────────────────────────────────────────────────────

const LOVE_STYLE = {
  lead: { label: '主動熱烈型', fix: '習慣主導：重要的決定先問對方的想法，留空間給對方。' },
  independent: { label: '需要空間型', fix: '需要自己的空間：先講好各自的時間，對方才不會覺得被冷落。' },
  steady: { label: '慢熱穩定型', fix: '慢熱：喜歡就多表達一點，別讓對方一直猜。' },
  creative: { label: '浪漫表達型', fix: '重新鮮感：熱戀期過了，用一起嘗試新事物維持熱度。' },
  social: { label: '人緣好型', fix: '人緣好、朋友多：有伴之後和異性互動多一分分寸。' },
  sensitive: { label: '細膩敏感型', fix: '感受細膩：不舒服就說出來，不要等對方發現。' },
  analytic: { label: '理性溝通型', fix: '比較理性：對方難過時先陪伴、先聽，再講道理。' },
  adventurous: { label: '追求新鮮型', fix: '怕被綁住：找能一起闖的伴，固定安排兩人的新體驗。' },
  caring: { label: '照顧付出型', fix: '很會照顧人：也要讓自己被照顧，別付出到委屈自己。' },
  disciplined: { label: '認真負責型', fix: '對感情認真：偶爾放鬆一點、少一點要求，相處會更甜。' },
  learning: { label: '一起成長型', fix: '重視一起成長：一起上課、旅行，比送禮更能拉近距離。' },
  wealth: { label: '務實條件型', fix: '重視條件：條件之外，也看兩個人在一起開不開心。' },
  romance: { label: '魅力桃花型', fix: '桃花多：選擇時多看人品和價值觀，不急著定下來。' },
};
const AMOUNT_CLAIM = { low: '感情來得慢一點，要主動經營', mid: '緣分自然，感情能順順發展', high: '異性緣好、選擇多' };
const AMOUNT_SO = {
  low: '多參加有興趣的團體、課程，讓感情在相處裡自然發生；別因為年紀焦慮。',
  mid: '照自己的步調交往，重要的事多溝通就好。',
  high: '看人品和價值觀，不急著定下來，也別同時曖昧好幾個。',
};

function loveTopic(C) {
  const W = who(C.name);
  const sig = C.reading ? C.reading.signals : null;
  const points = [];
  // 愛的方式：金星、夫妻宮主星、個性的共同點，一起投票
  const votes = new Map();
  const vote = (tags, src) => { for (const t of tags) { if (!votes.has(t)) votes.set(t, new Set()); votes.get(t).add(src); } };
  if (sig) for (const x of sig.loveStyle) vote(x.tags, x.system);
  for (const t of C.consensus) vote([t], '個性');
  const style = [...votes].map(([tag, s]) => ({ tag, n: s.size, systems: [...s] })).filter((x) => LOVE_STYLE[x.tag]).sort((a, b) => b.n - a.n)[0] || null;
  // 沒有出生時間時，金星當天沒換星座才算得準（同 reading.js bodySign）
  const venus = !C.natal ? null : C.natal.mode === 'timed' ? C.natal.positions.Venus.sign : (C.natal.ranges?.Venus?.signs?.length === 1 ? C.natal.ranges.Venus.signs[0] : null);
  const venusWhy = venus !== null && venus !== undefined ? `金星（代表愛情和品味的行星）在${SIGNS[venus].name}：${SIGN_DETAIL[venus].love}。` : '';
  if (style) {
    points.push({ tone: 'info', claim: `你是「${LOVE_STYLE[style.tag].label}」：${TAGS[style.tag].love.split('，')[0]}`, because: `${venusWhy}${style.systems.join('、')}都說你${TAGS[style.tag].love}。`, so: LOVE_STYLE[style.tag].fix });
  } else if (venusWhy) {
    points.push({ tone: 'info', claim: '愛的方式各系統說法分散', because: `${venusWhy}其他系統沒有說到同一種愛的方式，所以不下結論。`, so: '想知道兩個人合不合，用「占卜 → 配對」把對方一起排進來看。' });
  }
  // 緣分：八字配偶星（要有性別）、配偶宮、日支被沖、桃花
  let amount = null;
  if (C.bazi && (C.gender === '男' || C.gender === '女')) {
    const stars = C.gender === '女' ? ['正官', '七殺'] : ['正財', '偏財'];
    let n = 0;
    for (const p of C.bazi.pillars.filter(Boolean)) {
      if (p.label !== '日柱' && stars.includes(p.shishen)) n += 1;
      for (const hd of p.hidden) if (stars.includes(hd.shishen)) n += 0.5;
    }
    amount = n === 0 ? 'low' : n >= 3 ? 'high' : 'mid';
    const st = C.tone(C.gender === '女' ? '官殺' : '財');
    const day = C.bazi.pillars[2];
    const dt = C.ys ? (ZHI_WX[day.zhi] === C.ys.primary || ZHI_WX[day.zhi] === C.ys.secondary ? '喜' : C.ys.avoid.includes(ZHI_WX[day.zhi]) ? '忌' : '平') : '平';
    const clashed = C.bazi.pillars.filter((p) => p && p.label !== '日柱' && branchRelations(p.zhi, day.zhi).includes('六沖'));
    const peach = C.ss.find((x) => x.name === '桃花');
    const extra = [
      st === '喜' && '配偶星又是你的喜用（對你有幫助的五行），伴侶容易是你的助力',
      st === '忌' && '配偶星是你的忌神（對你不利的五行），感情容易帶來壓力，選對人比早結婚重要',
      dt === '喜' && `配偶宮（日支${day.zhi}，代表婚姻生活的位置）是喜用，另一半能幫你`,
      dt === '忌' && `配偶宮（日支${day.zhi}，代表婚姻生活的位置）是忌神，相處要多磨合，找個性互補的人`,
      clashed.length && `日支被${clashed.map((p) => p.label).join('、')}沖（位置正對面互相衝撞），感情、婚姻的變動比較多`,
      peach && `命帶桃花（${peach.at.join('、')}，主人緣和吸引力）`,
    ].filter(Boolean);
    points.push({
      tone: amount === 'mid' ? 'good' : 'info',
      claim: AMOUNT_CLAIM[amount],
      because: end(`傳統說法${C.gender === '女' ? '女命看官殺' : '男命看財星'}當配偶星（代表伴侶的字），你的八字有 ${n} 個${extra.length ? `；${extra.join('；')}` : ''}`),
      so: clashed.length ? `${AMOUNT_SO[amount]}晚一點定下來、多溝通，變動就少。` : AMOUNT_SO[amount],
    });
  }
  // 紫微夫妻宮
  const wife = C.palace('夫妻');
  let wifeTone = null;
  if (wife) {
    const sf = sanFang(C.ziwei, wife);
    wifeTone = sf.tone;
    const stars = wife.major.length ? wife.major : (C.ziwei.palaces.find((q) => q.index === (wife.index + 6) % 12) || { major: [] }).major;
    const text = stars.map((s) => (ZIWEI_STARS[s.name] ? ZIWEI_STARS[s.name].love : '')).filter(Boolean).join('');
    const all = [...wife.major, ...wife.minor];
    const lu = all.some((s) => s.mutagen === '化祿');
    const ji = all.some((s) => s.mutagen === '化忌');
    const adj = [...wife.adjective, ...(C.palace('命宮') || { adjective: [] }).adjective];
    const xi = adj.includes('紅鸞') || adj.includes('天喜');
    const good = sf.tone === 'good' || lu;
    const bad = sf.tone === 'bad' || ji;
    points.push({
      tone: good && !bad ? 'good' : bad && !good ? 'bad' : 'info',
      claim: lu ? '另一半常是你的貴人' : ji ? '感情容易牽掛，期待要說出口' : sf.tone === 'good' ? '感情的底子不錯' : sf.tone === 'bad' ? '感情要多經營、多溝通' : '感情平穩',
      because: end([
        `紫微管感情的夫妻宮${wife.major.length ? '' : '沒有主星、借對面的宮看，'}主星是${stars.map((s) => s.name).join('、') || '（從缺）'}${text ? `：${text}` : ''}`,
        `連同相關的三個宮一起看（三方四正）${sf.tone === 'good' ? '吉星比較多' : sf.tone === 'bad' ? '煞星比較多' : '平穩'}`,
        lu && '夫妻宮有化祿（好運、順利的記號），感情帶福氣',
        ji && '夫妻宮有化忌（卡關、放不下的記號），容易牽掛、計較',
        xi && '命宮或夫妻宮有紅鸞、天喜（喜事、桃花的星），容易有好消息',
      ].filter(Boolean).join('；')),
      so: ji ? '把期待說出口，不要等對方猜；吵架不過夜。' : bad ? '固定安排兩人的時間，小摩擦當下講開。' : '照現在的方式經營，重要的決定一起商量。',
    });
  }
  // 兩個系統一致才講緣分的結論
  const fateAgree = amount && wifeTone ? ((amount === 'low' && wifeTone === 'bad') ? 'late' : (amount !== 'low' && wifeTone === 'good') ? 'good' : null) : null;
  // 紅鸞、天喜（shensha-rules.js 寫了出處）：紅鸞是姻緣喜事，和配偶星年同分；天喜是一般喜事，要再碰到別的才算感情年
  const hx = C.bazi ? hongLuan(C.bazi.pillars[0].zhi) : null;
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      const spouse = C.gender === '女' ? ['正官', '七殺'] : C.gender === '男' ? ['正財', '偏財'] : [];
      if (spouse.includes(ln.shishen)) { s += 1; w.push(`${ln.shishen}年（配偶星年，感情事件多）`); }
      if (ln.relations.some((r) => r.pillar === '日柱' && r.type === '六合')) { s += 1; w.push('流年合日支'); }
      if (ln.relations.some((r) => r.pillar === '日柱' && r.type === '六沖')) { s -= 1; w.push('流年沖日支（感情變動）'); }
      // 〈安紅鸞天喜訣〉「五十年後不相宜」：虛歲過 50 的年份不加分（也不改說成壞事）
      if (hx && y - C.bazi.pillarYear + 1 <= 50) {
        if (ln.ganzhi[1] === hx.紅鸞) { s += 1; w.push('紅鸞年（姻緣、喜事的星）'); }
        else if (ln.ganzhi[1] === hx.天喜) { s += 0.5; w.push('天喜年（喜事的星）'); }
      }
    }
    const z = C.zyear(y);
    if (z) {
      const good = [['化祿', z.lu], ['化權', z.quan], ['化科', z.ke]].filter(([, p]) => p === '夫妻');
      if (good.length) { s += 1; w.push(`流年${good.map(([m]) => m).join('、')}進夫妻宮`); }
      if (z.ji === '夫妻') { s -= 1; w.push('流年化忌進夫妻宮'); }
      if (z.palace === '夫妻') { s += 0.5; w.push('流年命宮走到夫妻宮'); }
    }
    return { year: y, score: round(s), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 1, careAt: -1 });
  if (yp.good.length || yp.care.length) {
    points.push({
      top: true,
      tone: yp.good.length ? 'good' : 'bad',
      claim: [yp.good.length && `感情事件比較多：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `要多溝通：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
      because: `看每一年的干支有沒有碰到${C.gender ? '配偶星、' : ''}日支（婚姻的位置）、紅鸞天喜（喜事的星，以出生年的地支查），和紫微四化有沒有進夫妻宮：${yearsWhy([...yp.good, ...yp.care].sort((a, b) => a.year - b.year))}。`,
      so: '想認識人、告白、談婚嫁排在感情事件多的年份；要多溝通的年份吵架不過夜，大決定多談幾次。',
    });
  } else points.push({ tone: 'info', claim: '未來 10 年感情沒有特別起伏的年份', because: `每一年的干支沒有特別碰到${C.gender ? '配偶星、' : ''}婚姻的位置（日支）和紅鸞天喜，紫微四化也沒有集中進夫妻宮。`, so: '照自己的步調就好，重要的事多溝通。' });
  const label = style ? LOVE_STYLE[style.tag].label : '說法分散';
  const fateShort = fateAgree === 'good' ? '，緣分不錯（八字和紫微一致）' : fateAgree === 'late' ? '，感情要主動經營（八字和紫微一致）' : '';
  return {
    id: 'love', badge: label,
    verdict: style ? `老師看${W}的感情：${W}是「${label}」${fateShort}。` : `老師看${W}的感情：愛的方式各系統說法分散${fateShort}，看下面的重點。`,
    points,
    why: [],
    remedies: [],
    boosts: [],
    years: yp,
    notes: !(C.gender === '男' || C.gender === '女') ? ['沒有性別：八字的配偶星、紫微夫妻宮都不能看，補上性別會更完整。'] : [],
    combos: [{ label: '配對', why: '兩個人一起看：相處、化解、兩人都順的日子', go: ['oracle', { panel: 'match' }] }],
  };
}

// ── 貴人與人際 ───────────────────────────────────────────────────────────

function helpersTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const [year, , day] = C.bazi.pillars;
  const zhis = [...new Set([...TIANYI[day.gan], ...TIANYI[year.gan]])];
  const animals = zhis.map((z) => SHENGXIAO[ZHI.indexOf(z)]);
  const has = C.hasShen('天乙貴人');
  const g = C.groups;
  const points = [];
  points.push({
    tone: 'good',
    claim: `屬${animals.join('、')}的人比較容易幫你`,
    because: `傳統的天乙貴人（最有名的貴人星）看出生日和出生年的天干：你的日干${day.gan}、年干${year.gan}，對到的地支是${zhis.join('、')}，也就是屬${animals.join('、')}${has ? '；你的命盤裡也帶天乙貴人，遇到困難常有人出手' : ''}。`,
    so: '和這些生肖的長輩、同事多來往；但看人還是看人品，生肖只是參考。',
  });
  const main = g.印 >= 1.5 ? 'yin' : g.比劫 >= 1.5 ? 'bi' : 'self';
  points.push({
    tone: main === 'self' ? 'info' : 'good',
    claim: { yin: '長輩、老師、上司是最大的助力', bi: '朋友、同儕是主要的助力', self: '貴人要靠自己主動經營' }[main],
    because: `八字裡印星（代表長輩、貴人、學習的字）有 ${g.印}、比劫（代表朋友、同儕的字）有 ${g.比劫}：${{ yin: '印星多，長輩緣好', bi: '比劫多，朋友圈是你的資源', self: '兩種都不多，貴人不會自己上門' }[main]}。`,
    so: { yin: '遇到卡關先請教前輩或老師，你很容易得到長輩的提拔。', bi: '多和同業、同學交流；合作時錢和責任先講清楚。', self: '主動開口請教，把問題講清楚，人家才幫得上忙。' }[main],
  });
  let friendsBad = false;
  if (C.ziwei) {
    const LUCKY = ['左輔', '右弼', '天魁', '天鉞'];
    const lucky = [C.palace('命宮'), C.palace('遷移')].flatMap((p) => p.minor.filter((s) => LUCKY.includes(s.name)).map((s) => `${s.name}在${pal(p.name)}`));
    const notes = [];
    let good = lucky.length > 0;
    for (const [n, role] of [['僕役', '朋友、同事、部屬'], ['父母', '長輩、上司'], ['遷移', '出外遇到的人']]) {
      const p = C.palace(n);
      const sf = sanFang(C.ziwei, p);
      const ji = [...p.major, ...p.minor].some((s) => s.mutagen === '化忌');
      if (n === '僕役' && ji) friendsBad = true;
      if (ji) notes.push(`${pal(n)}（管${role}）有化忌（卡關的記號），${role}的事容易牽掛`);
      else if (sf.tone === 'good') { notes.push(`${pal(n)}（管${role}）連同相關的宮一起看吉星比較多，${role}容易是助力`); good = true; }
      else if (sf.tone === 'bad') notes.push(`${pal(n)}（管${role}）煞星比較多，和${role}相處要多一分耐心`);
    }
    if (lucky.length || notes.length) {
      points.push({
        tone: friendsBad ? 'bad' : good ? 'good' : 'info',
        claim: friendsBad ? '朋友、同事的事別一肩扛' : lucky.length ? '做事常有人幫忙' : good ? '人際是你的資源' : '人際要多一分耐心',
        because: end([lucky.length && `紫微的${lucky.join('、')}（左輔右弼是助力、天魁天鉞是貴人的星）`, ...notes].filter(Boolean).join('；')),
        so: friendsBad ? '合作、借錢、作保：錢和責任一開始就寫清楚，不靠交情。' : '別人幫了你，事後回報結果、道謝，貴人會願意再幫第二次。',
      });
    }
  }
  if (C.mayaAnalog) points.push({ tone: 'good', claim: '這種個性的人最能補你', because: `瑪雅曆的支持位（最能幫你的那種人）是${C.mayaAnalog}。`, so: '遇到瓶頸，找身邊這種個性的人聊聊，常會看到你沒想到的路。' });
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      if (TIANYI[day.gan].includes(ln.ganzhi[1])) { s += 1; w.push(`${ln.ganzhi}年地支是天乙貴人（貴人年）`); }
      if (ln.shishen === '正印' || ln.shishen === '偏印') { s += 1; w.push(`${ln.shishen}年（長輩、老師相助）`); }
      if (ln.shishen === '劫財') { s -= 1; w.push('劫財年（合夥、借貸要小心）'); }
    }
    const z = C.zyear(y);
    if (z) {
      if ([z.lu, z.quan, z.ke].some((p) => p === '僕役' || p === '父母')) { s += 0.5; w.push('流年祿權科進僕役或父母宮'); }
      if (z.ji === '僕役') { s -= 1; w.push('流年化忌進僕役宮'); }
    }
    return { year: y, score: round(s), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 1, careAt: -1 });
  if (yp.good.length || yp.care.length) {
    points.push({
      top: true,
      tone: yp.good.length ? 'good' : 'bad',
      claim: [yp.good.length && `貴人比較多：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `人際要小心：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
      because: `看每一年的地支是不是你的天乙貴人、天干是不是印星，和紫微四化進不進管人際的宮：${yearsWhy([...yp.good, ...yp.care].sort((a, b) => a.year - b.year))}。`,
      so: '求職、找合作、拜師排在貴人多的年份；人際要小心的年份合夥、借貸先不要。',
    });
  } else points.push({ tone: 'info', claim: '未來 10 年貴人起伏不大', because: '每一年的地支、天干和紫微四化，沒有特別碰到你的貴人星或管人際的宮。', so: '貴人靠平常累積：定期和重要的人聯絡，不要有事才找人。' });
  return {
    id: 'helpers', badge: { yin: '長輩貴人', bi: '朋友貴人', self: '主動經營' }[main],
    verdict: `老師看${W}的貴人：屬${animals.join('、')}的人比較會幫你，${{ yin: '長輩、上司是最大的助力', bi: '朋友、同儕是主要的助力', self: '貴人要靠自己主動經營' }[main]}${friendsBad ? '，但朋友的事別一肩扛' : ''}。`,
    points,
    why: [],
    remedies: [{ title: '怎麼找到、留住貴人', steps: [
      '別人幫了你，事後回報結果、道謝：貴人會願意再幫第二次。',
      '把你會的分享出去（教人、寫文章、介紹工作）：你也是別人的貴人，緣分會回來。',
      friendsBad || g.比劫 >= 2 ? '合作、借錢、作保：錢和責任一開始就寫清楚，不靠交情。' : '定期和重要的人聯絡，不要有事才找人。',
    ] }],
    boosts: [],
    years: yp,
    notes: [],
    combos: [{ label: '家人關係', why: '家人之間誰幫誰、怎麼相處', go: ['destiny', { tool: 'family' }] }],
  };
}

// ── 置產與居家 ───────────────────────────────────────────────────────────

function homeTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const bws = baziWealthStore(C.bazi, liChunYear(C.today));
  const zws = ziweiWealthStore(C.ziwei);
  const points = [];
  const opened = bws.have.length && bws.opened.length;
  points.push({
    tone: bws.have.length && !opened ? 'good' : 'info',
    claim: bws.have.length ? (opened ? '財庫已沖開：置產能幫你把錢留住' : '有財庫：適合把錢慢慢換成資產') : '沒有財庫：買房是很好的強迫儲蓄',
    because: bws.have.length
      ? `八字的財庫（收藏財星的地支）在你的命盤裡：${bws.have.join('、')}${opened ? '，而且已經被沖開（位置正對面的地支衝到它），錢進出都大' : '，還沒被沖開，錢比較存得住'}。`
      : '八字的財庫（收藏財星的那個地支）不在你的命盤裡，錢不會自己留下來，要靠制度存。',
    so: bws.have.length && !opened ? '把錢慢慢換成看得到的資產（房子、定存、長期投資），讓財庫發揮作用。' : '房貸、定期定額這種「每個月自動扣」的方式最適合你：存錢變成習慣，不靠意志力。',
  });
  if (zws) {
    points.push({
      tone: zws.tone > 0 ? 'good' : zws.tone < 0 ? 'bad' : 'info',
      claim: zws.tone > 0 ? '房地產、家族資源有緣' : zws.tone < 0 ? '買房要多比較、多看合約' : '居家運平穩',
      because: end(`紫微管房子和存錢的田宅宮：${zws.lines.join('；')}`),
      so: zws.tone < 0 ? '合約、產權、漏水壁癌多檢查，請專業的人一起看。' : '看房至少看三次（白天、晚上、下雨天），合約細看再簽。',
    });
  }
  if (C.groups.印 >= 1.5) points.push({ tone: 'good', claim: '和房子、家人有緣', because: `八字裡印星（代表長輩、房子、文書的字）有 ${C.groups.印}，傳統上和房產、家人的緣分比較深。`, so: '買房、搬家可以多聽長輩的意見，家人常是你的助力。' });
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (bws.openYears.includes(y)) { s += 1; w.push('財庫被沖動（適合置產，也防大花費）'); }
    if (ln) {
      if (ln.shishen === '正印') { s += 0.5; w.push('正印年（文書、房產）'); }
      if (ln.taisui.includes('沖太歲')) w.push('沖太歲（容易搬家、變動）');
    }
    const z = C.zyear(y);
    if (z) {
      const good = [['化祿', z.lu], ['化權', z.quan], ['化科', z.ke]].filter(([, p]) => p === '田宅');
      if (good.length) { s += 1; w.push(`流年${good.map(([m]) => m).join('、')}進田宅宮`); }
      if (z.palace === '田宅') { s += 0.5; w.push('流年命宮走到田宅宮'); }
      if (z.ji === '田宅') { s -= 1.5; w.push('流年化忌進田宅宮'); }
    }
    return { year: y, score: round(s), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 1, careAt: -1 });
  if (yp.good.length || yp.care.length) {
    points.push({
      top: true,
      tone: yp.good.length ? 'good' : 'bad',
      claim: [yp.good.length && `適合買房、搬家：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `要保守：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
      because: `看財庫哪幾年被沖動、哪幾年是正印年，和紫微四化進不進田宅宮：${yearsWhy([...yp.good, ...yp.care].sort((a, b) => a.year - b.year))}。`,
      so: '看房、簽約排在比較適合的年份；要保守的年份先不要裝修、換屋。',
    });
  } else points.push({ tone: 'info', claim: '未來 10 年沒有特別突出的置產年', because: '財庫沒有在這十年被沖動，紫微四化也沒有集中進田宅宮。', so: '以自己的財務狀況為準：頭期款和緩衝金準備好就可以看房。' });
  return {
    id: 'home', badge: bws.have.length ? '有財庫' : '靠制度存',
    verdict: `老師看${W}的置產：${bws.have.length ? (opened ? '財庫已沖開，置產能幫你守住錢' : '有財庫，適合慢慢換成資產') : '沒有財庫，買房是很好的強迫儲蓄'}${zws && zws.tone < 0 ? '，但買房要多看合約' : ''}。`,
    points,
    why: [],
    remedies: [{ title: '買房前先做的事', steps: [
      '頭期款以外，留 6 個月的房貸和生活費當緩衝，再決定買多大。',
      '房貸月付控制在收入的三分之一以內。',
      '房子的方位、擺設：看「開運佈置」的個人吉方和財位。',
    ] }],
    boosts: [],
    years: yp,
    notes: !C.ziwei ? ['沒有出生時間或性別：紫微田宅宮沒有算進來。'] : [],
    combos: [{ label: '開運佈置', why: '房子的方位、財位與擺設', go: ['destiny', { tool: 'fengshui' }] }],
  };
}

// ── 考試與進修 ───────────────────────────────────────────────────────────

const STUDY_STYLE = {
  analytic: '你愛思考：用題庫、整理架構圖，弄懂「為什麼」記得最牢。',
  creative: '你有創意：做專題、做作品學最快，死背會讓你無聊。',
  sensitive: '你感受細膩：固定、安靜的讀書環境最重要，壓力大時先休息。',
  social: '你人緣好：讀書會、找人互相考，比自己讀有效。',
  independent: '你獨立：自己排進度、自修，給自己清楚的期限。',
  disciplined: '你自律：照計畫表執行就會成功，記得留複習的時間。',
  learning: '你好學：有老師帶、上系統化的課，吸收最快。',
};

const STUDY_CLAIM = {
  analytic: '弄懂「為什麼」記得最牢', creative: '做中學比死背有效', sensitive: '安靜、固定的環境最重要', social: '找人一起讀比較有效',
  independent: '自己排進度最自在', disciplined: '照計畫走就會成功', learning: '有老師帶吸收最快',
};

function studyTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const g = C.groups;
  const wcl = wenchangLookups(C.bazi);
  const wcAt = wcl.filter((x) => x.at.length);
  const wc = wcAt.length > 0;
  const points = [];
  points.push({
    tone: wc ? 'good' : 'info',
    claim: wc ? '命帶文昌：讀書考試比較順' : '沒有文昌：靠方法一樣考得好',
    // 兩種查法各自講落在哪一柱：只靠年干查到的人，不能說成「日干查到」
    because: wc ? `八字帶文昌（主聰明、考試、寫作的星；${wcAt.map((x) => `以${x.by.join('、')}查在${x.at.join('、')}`).join('，')}），吸收和表達文字的能力比較好。` : '八字沒有文昌（主考試、寫作的星；以日干、年干查都沒有），只代表考試不會特別「順」，不代表讀不來。',
    so: wc ? '適合走證照和專業路線，把重要的考試排在比較順的年份。' : '固定時間讀、做筆記、大考前三個月開始寫考古題：方法對、紀律夠就考得好。',
  });
  if (g.印 >= 1.5 || g.食傷 >= 1.5) {
    const yin = g.印 >= g.食傷;
    points.push({
      tone: 'good',
      claim: yin ? '有老師帶，學得最快' : '邊做邊學最有效',
      because: yin ? `八字裡印星（代表學習、長輩的字）有 ${g.印}，吸收快、適合系統化的學習。` : `八字裡食傷（代表表達、實作的字）有 ${g.食傷}，靠動手和說出來學得最快。`,
      so: yin ? '報名有老師帶的課程或補習，比自己摸索省時間。' : '學一段就實際做一次、或教別人一次，當作複習。',
    });
  }
  if (C.ziwei) {
    const keyPals = ['命宮', '官祿', '父母'];
    const wen = keyPals.flatMap((n) => C.palace(n).minor.filter((s) => s.name === '文昌' || s.name === '文曲').map((s) => `${s.name}在${pal(n)}`));
    const ke = C.ziwei.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.mutagen === '化科'));
    const keHere = ke && keyPals.includes(ke.name);
    if (wen.length || keHere) {
      points.push({
        tone: 'good',
        claim: '考試、寫作、文書有利',
        because: end([wen.length && `紫微的${wen.join('、')}（文昌、文曲是讀書、文書的星）`, keHere && `出生年的化科（名聲、考試的記號）在${pal(ke.name)}`].filter(Boolean).join('；')),
        so: '證照、升等考試可以積極準備，寫作、報告也是你的強項。',
      });
    }
  }
  const style = Object.keys(STUDY_STYLE).find((t) => C.consensus.has(t));
  if (style) points.push({ tone: 'info', claim: STUDY_CLAIM[style], because: `好幾個系統都說你「${TAGS[style].label}」：讀書方法順著個性走，最省力也最持久。`, so: STUDY_STYLE[style] });
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      if (ln.shishen === '正印' || ln.shishen === '偏印') { s += 1; w.push(`${ln.shishen}年（適合進修）`); }
      if (ln.shishen === '正官') { s += 1; w.push('正官年（考試、證照、升等）'); }
      // 年干、日干的文昌不同支時，十年裡可能各碰到一次；同一年最多碰到一種（不同支），不會重複加分
      const wy = wcl.find((x) => x.zhi === ln.ganzhi[1]);
      if (wy) { s += 1; w.push(`文昌年（以${wy.by.join('、')}查）`); }
    }
    const z = C.zyear(y);
    if (z) {
      if (['命宮', '官祿', '父母'].includes(z.ke)) { s += 1; w.push(`流年化科進${pal(z.ke)}`); }
      if (z.ji === '父母') { s -= 0.5; w.push('流年化忌進父母宮（文書多檢查）'); }
    }
    return { year: y, score: round(s), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 1, careAt: -1 });
  if (yp.good.length || yp.care.length) {
    points.push({
      top: true,
      tone: yp.good.length ? 'good' : 'bad',
      claim: [yp.good.length && `適合考試、進修：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `文書要多檢查：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
      because: `看每一年是不是印星年（學習）、正官年（考試、升等）、文昌年（日干、年干兩種查法都看），和紫微的化科有沒有進命宮、官祿宮、父母宮：${yearsWhy([...yp.good, ...yp.care].sort((a, b) => a.year - b.year))}。`,
      so: '報考證照、進修、申請學校排在比較順的年份。',
    });
  } else points.push({ tone: 'info', claim: '未來 10 年考運起伏不大', because: '這十年沒有特別集中的印星年、正官年、文昌年，紫微化科也沒有集中進讀書相關的宮。', so: '以自己的準備為主，想考的時候就排。' });
  return {
    id: 'study', badge: wc ? '命帶文昌' : '靠方法',
    verdict: `老師看${W}的考試與進修：${wc ? '命帶文昌，讀書考試比較順' : '沒有文昌，靠方法和紀律一樣考得好'}${g.印 >= 1.5 ? '，有老師帶學得最快' : g.食傷 >= 1.5 ? '，邊做邊學最有效' : ''}。`,
    points,
    why: [],
    remedies: [{ title: '準備考試的步驟', steps: [style ? STUDY_STYLE[style] : '找出自己最有效率的時段（早上或晚上），固定在那個時段讀。', '大考前三個月開始做考古題、模擬考，抓弱點補強。', '學到的東西教給別人或寫成筆記：說得出來才是真的會。'] }],
    boosts: [],
    years: yp,
    notes: [],
    combos: [{ label: '工作與未來方向', why: '技能證照、學歷與準備度', go: ['destiny', { tool: 'career' }] }],
  };
}

// ── 健康保養 ─────────────────────────────────────────────────────────────

function healthTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const c = C.bazi.wuxing.withHidden;
  const { weak, strong, weakTies, strongTies, byWeight } = wuxingExtremes(C.bazi);
  // 同數時要講為什麼挑這一行：畫面上看得到含藏干的數字，只寫「最少（2）」會讓人以為和另一行一樣、挑錯了
  const tie = (x, others, separated, word) => (others.length
    ? `，和${others.join('、')}一樣多${separated ? `；天干和出生月份那格的地支力量比較大，算上位置後「${x}」最${word}` : ''}`
    : '');
  const points = [
    { tone: 'info', claim: `最該保養：${ELEMENT_CARE[weak].body}`, because: `八字的五行（木火土金水）裡，「${weak}」最少（${c[weak]}${tie(weak, weakTies, byWeight.weak, '輕')}）。傳統的五行對應裡，${weak}管${ELEMENT_CARE[weak].body}，最少的那一行比較容易累、要多保養。`, so: end(ELEMENT_CARE[weak].habit) },
    { tone: 'info', claim: `「${strong}」太旺也是負擔`, because: `「${strong}」是你八字裡最多的五行（${c[strong]}${tie(strong, strongTies, byWeight.strong, '重')}），對應${ELEMENT_CARE[strong].body}：太多的那一行也容易過度使用。`, so: end(ELEMENT_CARE[strong].habit) },
  ];
  if (C.ziwei) {
    const ji = C.palace('疾厄');
    const sf = sanFang(C.ziwei, ji);
    const jiStar = [...ji.major, ...ji.minor].some((s) => s.mutagen === '化忌');
    if (jiStar) points.push({ tone: 'bad', claim: '身體是最該照顧的地方', because: '紫微管身體的疾厄宮有化忌（卡關、放不下的記號），身體的小毛病容易拖。', so: '小毛病早點看醫生，每年固定做健康檢查。' });
    else if (sf.tone === 'bad') points.push({ tone: 'info', claim: '壓力容易反映在身體上', because: '紫微管身體的疾厄宮，連同相關的三個宮一起看（三方四正）煞星比較多。', so: '忙的時候也要排休息，睡眠是第一個要顧的。' });
    else if (sf.tone === 'good') points.push({ tone: 'good', claim: '身體的底子不錯', because: '紫微管身體的疾厄宮，連同相關的三個宮一起看（三方四正）吉星比較多。', so: '維持現在的好習慣就好。' });
  }
  const sun = C.natal ? C.natal.sun.sign : null;
  if (sun !== null && sun !== undefined) points.push({ tone: 'info', claim: `太陽${SIGNS[sun].name}：多留意${SIGN_DETAIL[sun].body.split('，')[0].split('、').slice(0, 2).join('和')}`, because: `占星傳統上每個星座對應身體的一個部位，你的太陽星座（出生時太陽在哪一座）是${SIGNS[sun].name}：${SIGN_DETAIL[sun].body}。`, so: '這是傳統的對應，當作多留意的方向就好。' });
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      for (const t of ln.triggers) if (t.type === '天剋地沖' || t.type === '伏吟') { s -= 1; w.push(t.type); }
      if (ln.relations.some((r) => r.pillar === '日柱' && r.type === '六沖')) { s -= 0.5; w.push('流年沖日支'); }
      if (ln.taisui.includes('值太歲') || ln.taisui.includes('沖太歲')) { s -= 0.5; w.push(ln.taisui.filter((t) => t === '值太歲' || t === '沖太歲').join('、')); }
    }
    const z = C.zyear(y);
    if (z && z.ji === '疾厄') { s -= 1.5; w.push('流年化忌進疾厄宮'); }
    return { year: y, score: round(s), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 99, careAt: -1 });
  points.push(yp.care.length
    ? { top: true, tone: 'bad', claim: `要多照顧身體：${yp.care.map((y) => y.year).join('、')}`, because: `看每一年的干支和你的八字有沒有劇烈的衝撞（天剋地沖、伏吟、沖日支、犯太歲），和紫微的化忌有沒有進疾厄宮：${yearsWhy(yp.care)}。`, so: '這幾年健康檢查、保險先安排好，別過勞。' }
    : { tone: 'good', claim: '未來 10 年沒有特別要小心的年份', because: '每一年的干支和紫微四化，都沒有碰到身體相關的劇烈衝撞。', so: '維持好習慣，每年固定健康檢查。' });
  const ys = C.ys;
  return {
    id: 'health', badge: `保養「${weak}」`,
    verdict: `老師看${W}的健康：保養重點是「${weak}」（${ELEMENT_CARE[weak].body}）${yp.care.length ? `，${yp.care.map((y) => y.year).join('、')} 要多照顧身體` : ''}。`,
    points,
    why: [],
    remedies: [{ title: '日常保養', steps: [ys && WX_BOOST[ys.primary] ? `喜用「${ys.primary}」（對你有幫助的五行）：${WX_BOOST[ys.primary].habit}。` : '規律作息、適度運動。', '身體不舒服一律先看醫生：命理的提醒只是叫你多注意，不能取代醫療。'] }],
    boosts: [],
    years: yp,
    notes: ['命理上的健康提醒只是「多注意」，不能取代醫療；身體不舒服請看醫生。'],
    combos: [{ label: '人生時間軸', why: '每一年要注意的事和月份', go: ['destiny', { tool: 'liunian' }] }],
  };
}

// top：老師解盤的三行結論（ui/master.js 的 pickTop）一定要列的點。斷語講不到「哪幾年」，機械挑法只挑得到前面幾點，
// 所以每個專題的年份都標；財運的斷語已經講了是哪一型，另外標守財和最適合的賺錢方式（12/8 介面盤點 #231）
const BUILDERS = { money: moneyTopic, love: loveTopic, helpers: helpersTopic, home: homeTopic, study: studyTopic, health: healthTopic };

/**
 * @param id TOPIC_LIST 的 id；C：topicContext 的結果；name：顯示的稱呼（自己用「你」）
 * @returns 給畫面用的 { id, badge, verdict, why, remedies, boosts, years, notes, combos, ... } 或 null（缺八字）
 */
export function buildTopic(id, C, { name = '你' } = {}) {
  const fn = BUILDERS[id];
  return fn ? fn({ ...C, name }) : null;
}

export { TOPIC_LIST };
