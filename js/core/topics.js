// 人生專題：財運（正財、偏財）、感情婚姻、貴人與人際、置產居家、考試進修、健康保養。
//
// 使用者回饋：「有沒有針對偏財、正財來說明？財運以外有價值的也說明清楚，或者推薦我怎麼做」。
// 每個專題同一個結構：你是哪一型（好幾個系統一起看，一致才下結論、相反照實講）→ 白話的依據 → 推薦做法 →
// 未來 10 年哪幾年比較好、哪幾年要保守。財運另外把常見的賺錢方式依命盤和測驗排出適合程度，每一項寫原因。
// 規則是本 App 依台灣常見的八字、紫微看法整理的（哪個十神、哪一宮管什麼），不是查證過的預測，也不是投資建議。
// 純函式（不載入函式庫，資料由畫面算好傳進來），可在 Node 測試（tests/topics.test.js）。

import { yongShen, liunian, shensha, branchRelations, TIANYI, WENCHANG } from './bazi.js';
import { natalWealth, ziweiWealth } from './windfall.js';
import { baziWealthStore, ziweiWealthStore } from './fengshui.js';
import { dominantShishen } from './reading.js';
import { roleOf, WX_BOOST } from './master-texts.js';
import { sanFang } from './ziwei-pattern.js';
import { SHENGXIAO, ZHI } from './calendar.js';
import { ZIWEI_STARS, SIGN_DETAIL, TAGS } from './reading-texts.js';
import { SIGNS } from './zodiac.js';
import { MONEY_TERMS, MONEY_TYPE, CHANNELS, KEEP_TIPS, SPOUSE_AMOUNT, HELPER_TEXT, STUDY_TEXT, ELEMENT_CARE, TOPIC_LIST } from './topics-texts.js';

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
  const years = Array.from({ length: 10 }, (_, i) => today.y + i);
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
/** 干支對你的喜忌加減分（天干、地支各半分） */
const gzPoints = (t) => (t ? ({ 喜: 0.5, 忌: -0.5 }[t.gan] || 0) + ({ 喜: 0.5, 忌: -0.5 }[t.zhi] || 0) : 0);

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

const reasonText = (r, sign) => r.reasons.filter((x) => (sign > 0 ? x.v > 0 : x.v < 0)).map((x) => x.text).join('；');

function moneyTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const nw = natalWealth(C.bazi);
  const bws = baziWealthStore(C.bazi, C.today.y);
  const zws = ziweiWealthStore(C.ziwei);
  const zw = C.ziwei ? ziweiMoneyType(C) : null;
  const g = C.groups;
  const strength = C.ys.strength;
  // ── 錢從哪裡來：八字財星多寡、紫微財帛宮，兩個一致才說「一致」
  const bk = baziMoneyKind(nw);
  let kind = bk;
  let agree = '';
  if (zw && zw.kind) {
    if (bk === zw.kind) agree = '八字、紫微一致';
    else if (bk === 'build') { kind = zw.kind; agree = '紫微的看法'; }
    else if ((bk === 'pian' && zw.kind === 'zheng') || (bk === 'zheng' && zw.kind === 'pian')) { kind = 'both'; agree = `八字看${bk === 'pian' ? '偏財' : '正財'}、紫微看${zw.kind === 'pian' ? '偏財' : '正財'}，兩種都有`; }
    else agree = '八字的看法';
  } else agree = bk === 'build' ? '' : '八字的看法';
  const type = MONEY_TYPE[kind];
  const f = {
    zheng: kind === 'zheng' || kind === 'both', pian: kind === 'pian' || kind === 'both',
    talent: g.食傷 >= 1.5 && g.財 >= 1, shishang: g.食傷 >= 1.5, bijie: g.比劫 >= 2, guansha: g.官殺 >= 1.5,
    weak: strength === '身弱', strong: strength !== '身弱',
    vault: bws.have.length > 0 && !bws.opened.length, vaultOpen: bws.opened.length > 0, noVault: !bws.have.length,
    yima: C.hasShen('驛馬'), zw, home: zws ? zws.tone : 0,
  };
  const caiTone = C.tone('財');
  const why = [];
  why.push({ tone: 'info', text: `錢從哪裡來｜八字：正財星 ${nw.zheng}、偏財星 ${nw.pian}（天干算 1、藏干算 0.5）。${{ zheng: '正財比較多：穩定的錢是主力。', pian: '偏財比較多：機會財是特色。', both: '正財、偏財都有。', build: '財星不明顯：錢要靠經營累積。' }[bk]}` });
  if (zw) why.push({ tone: 'info', text: `錢從哪裡來｜紫微：財帛宮${zw.major.length ? `有${zw.major.join('、')}` : '沒有主星（借對宮）'}${zw.kind === 'pian' ? '，偏財型：賺錢方式多變、敢冒險' : zw.kind === 'zheng' ? '，正財型：適合穩定累積' : '，錢財看個人經營'}${zw.fireGreed ? '；又有火貪或鈴貪，偏財有突發的機會' : ''}。` });
  if (f.talent) why.push({ tone: 'good', text: `錢從哪裡來｜才華生財：八字食傷（才華、表達）${g.食傷}、財星 ${g.財}，靠作品和專業賺錢特別順。` });
  if (C.lifePath === 8) why.push({ tone: 'good', text: '錢從哪裡來｜生命靈數 8：對錢和資源特別敏感，懂得管理和累積。' });
  if (caiTone === '喜') why.push({ tone: 'good', text: '接不接得住｜財星是你的喜用：賺錢的事做起來順手，錢越多越有精神。' });
  else if (caiTone === '忌') why.push({ tone: 'bad', text: `接不接得住｜財星是你的忌神（你${strength}）：錢多事也多，或常為錢操心——先顧好自己，錢才留得住。` });
  if (f.weak && g.財 >= 2) why.push({ tone: 'bad', text: '接不接得住｜財多身弱：機會多但容易累，量力而為、別貪多。' });
  else if (f.weak) why.push({ tone: 'info', text: '接不接得住｜身弱：求財前先把體力、專業、人脈顧好，機會來了才接得住。' });
  else if (caiTone !== '忌') why.push({ tone: 'good', text: `接不接得住｜日主${strength}，撐得起財：機會來了接得住。` });
  why.push({ tone: f.vault ? 'good' : 'info', text: `守不守得住｜八字財庫：${f.vault ? `命帶財庫（${bws.have.join('、')}），還沒沖開，天生守得住錢。` : f.vaultOpen ? `命帶財庫（${bws.have.join('、')}），已經沖開，大進大出。` : '命裡沒有財庫，存錢要靠制度。'}` });
  if (f.bijie) why.push({ tone: 'bad', text: `守不守得住｜比劫 ${g.比劫}：朋友、合夥容易把錢分走。` });
  if (zw && zw.ji) why.push({ tone: 'bad', text: '守不守得住｜紫微財帛宮有化忌：錢財容易波動或放不下。' });
  if (zw && zw.void) why.push({ tone: 'bad', text: '守不守得住｜紫微財帛宮有地空或地劫：錢來得快去得也快。' });
  if (zw && zw.lu) why.push({ tone: 'good', text: '守不守得住｜紫微財帛宮有祿：錢財來源順、存得住。' });
  if (zws && zws.tone) why.push({ tone: zws.tone > 0 ? 'good' : 'bad', text: `守不守得住｜紫微田宅宮（財庫）${zws.tone > 0 ? '有祿：靠房地產或家族資源累積' : '有化忌或空劫：財庫有漏洞，家用支出多規劃'}。` });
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
      s += gzPoints(ln.tone);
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
  const keep = [KEEP_TIPS.base, KEEP_TIPS.emergency];
  if (f.bijie) keep.push(KEEP_TIPS.bijie);
  if (f.pian) keep.push(KEEP_TIPS.pian);
  if (zw && (zw.ji || zw.void)) keep.push(KEEP_TIPS.leak);
  if (f.noVault) keep.push(KEEP_TIPS.noVault);
  if (f.vaultOpen) keep.push(KEEP_TIPS.openVault);
  if (f.weak) keep.push(KEEP_TIPS.weak);
  const carry = caiTone === '喜' ? '財星是喜用，賺錢的事做起來順手' : caiTone === '忌' ? '錢多事也多，要先顧好自己' : f.weak ? '身弱，先把自己顧好才接得住' : '日主撐得起財，機會來了接得住';
  // 守財：好的、要注意的分開講（「沒有財庫，但比劫多」這種轉折讀起來不通）；財庫三種情況一定落在其中一邊，這行不會空
  const keepGood = [f.vault && '命帶財庫', zw && zw.lu && '財帛宮有祿'].filter(Boolean);
  const keepWarn = [f.vaultOpen && '財庫已沖開', f.noVault && '沒有財庫（要靠制度存錢）', f.bijie && '比劫多（錢容易被分走）', zw && zw.ji && '財帛宮化忌', zw && zw.void && '財帛宮有空劫'].filter(Boolean);
  const short = (list) => list.map((c) => `「${c.label.split('（')[0]}」`).join('、');
  // 結論一件事一行：手機上一大段看不完（使用者回饋過「看不懂」），分行後掃一眼就知道是哪一型、該做什麼
  const lines = [
    `老師看${W}的財運：${W}是「${type.label}」${agree ? `（${agree}）` : ''}${f.talent ? '，又帶「才華生財」' : ''}——${type.text}。`,
    `接不接得住：${carry}。`,
    `守不守得住：${[keepGood.length && `${keepGood.join('、')}，守得住`, keepWarn.length && `要注意${keepWarn.join('、')}`].filter(Boolean).join('；')}。`,
    [ch.top.length && `最適合：${short(ch.top)}`, ch.bad.length && `不建議或只能小額：${short(ch.bad)}`].filter(Boolean).join('；'),
    [yp.good.length && `財運比較好的年份：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `要保守的年份：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
  ].filter(Boolean).map((t) => (t.endsWith('。') ? t : `${t}。`));
  const verdict = lines.join('\n');
  const remedies = [
    { title: '最適合你的賺錢方式', steps: ch.top.length ? ch.top.map((c) => `${c.label}：${reasonText(c, 1)}。${c.note}`) : ['沒有特別突出的方式：以本業為主，先把專業做深。'] },
    ch.bad.length ? { title: '不建議、或只能小額', steps: ch.bad.map((c) => `${c.label}：${reasonText(c, -1)}。${c.note}`) } : null,
    { title: '守財做法', steps: keep },
    { title: '什麼時候衝、什麼時候守', steps: [
      yp.good.length ? `財運比較好：${yp.good.map(yearLine).join('；')}——加薪、投資自己、置產可以排在這幾年。` : '未來 10 年沒有特別突出的財運年：穩穩累積就是最好的策略。',
      yp.care.length ? `要保守：${yp.care.map(yearLine).join('；')}——不借錢、不作保、不衝動投資。` : '未來 10 年沒有特別要保守的財運年。',
    ] },
  ].filter(Boolean);
  return {
    id: 'money', badge: type.label, verdict, why, remedies,
    boosts: [
      '偏財的好日子：到「占卜 → 樂透」看未來 7 天的偏財走勢（只當參考，彩券只當娛樂）。',
      '家裡的財位、財庫怎麼擺：看「開運佈置」。',
      ...(f.talent ? ['才華生財：把會的東西整理成作品集或課程，接案、教課比單靠薪水更有成長空間。'] : []),
    ],
    terms: MONEY_TERMS,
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

function loveTopic(C) {
  const W = who(C.name);
  const why = [];
  const sig = C.reading ? C.reading.signals : null;
  // 愛的方式：金星、夫妻宮主星、個性的共同點，一起投票
  const votes = new Map();
  const vote = (tags, src) => { for (const t of tags) { if (!votes.has(t)) votes.set(t, new Set()); votes.get(t).add(src); } };
  if (sig) for (const x of sig.loveStyle) vote(x.tags, x.system);
  for (const t of C.consensus) vote([t], '個性');
  const style = [...votes].map(([tag, s]) => ({ tag, n: s.size, systems: [...s] })).filter((x) => LOVE_STYLE[x.tag]).sort((a, b) => b.n - a.n)[0] || null;
  if (style) why.push({ tone: 'info', text: `愛的方式｜${TAGS[style.tag].love}（${style.systems.join('、')}）。` });
  // 沒有出生時間時，金星當天沒換星座才算得準（同 reading.js bodySign）
  const venus = !C.natal ? null : C.natal.mode === 'timed' ? C.natal.positions.Venus.sign : (C.natal.ranges?.Venus?.signs?.length === 1 ? C.natal.ranges.Venus.signs[0] : null);
  if (venus !== null && venus !== undefined) why.push({ tone: 'info', text: `愛的方式｜金星${SIGNS[venus].name}：${SIGN_DETAIL[venus].love}。` });
  // 緣分：八字配偶星（要有性別）、配偶宮、日支被沖、桃花；紫微夫妻宮
  let amount = null;
  if (C.bazi && (C.gender === '男' || C.gender === '女')) {
    const stars = C.gender === '女' ? ['正官', '七殺'] : ['正財', '偏財'];
    let n = 0;
    for (const p of C.bazi.pillars.filter(Boolean)) {
      if (p.label !== '日柱' && stars.includes(p.shishen)) n += 1;
      for (const hd of p.hidden) if (stars.includes(hd.shishen)) n += 0.5;
    }
    amount = n === 0 ? 'low' : n >= 3 ? 'high' : 'mid';
    why.push({ tone: amount === 'mid' ? 'good' : 'info', text: `緣分｜八字（傳統說法：${C.gender === '女' ? '女命看官殺' : '男命看財星'}）：${SPOUSE_AMOUNT[amount]}。` });
    const st = C.tone(C.gender === '女' ? '官殺' : '財');
    if (st === '喜') why.push({ tone: 'good', text: '緣分｜配偶星是你的喜用：伴侶容易是你的助力。' });
    else if (st === '忌') why.push({ tone: 'info', text: '緣分｜配偶星是你的忌神：感情容易帶來壓力，選對人比早結婚重要。' });
  }
  if (C.bazi) {
    const day = C.bazi.pillars[2];
    const dt = C.ys ? (ZHI_WX[day.zhi] === C.ys.primary || ZHI_WX[day.zhi] === C.ys.secondary ? '喜' : C.ys.avoid.includes(ZHI_WX[day.zhi]) ? '忌' : '平') : '平';
    if (dt === '喜') why.push({ tone: 'good', text: `緣分｜配偶宮（日支${day.zhi}）是喜用：另一半能幫你。` });
    else if (dt === '忌') why.push({ tone: 'info', text: `緣分｜配偶宮（日支${day.zhi}）是忌神：相處要多磨合，找個性互補的人。` });
    const clashed = C.bazi.pillars.filter((p) => p && p.label !== '日柱' && branchRelations(p.zhi, day.zhi).includes('六沖'));
    if (clashed.length) why.push({ tone: 'bad', text: `緣分｜日支被${clashed.map((p) => p.label).join('、')}沖：感情、婚姻的變動比較多，晚一點定下來、多溝通。` });
    const peach = C.ss.find((x) => x.name === '桃花');
    if (peach) why.push({ tone: 'good', text: `緣分｜命帶桃花（${peach.at.join('、')}）：異性緣好、有吸引力。` });
  }
  const wife = C.palace('夫妻');
  let wifeTone = null;
  if (wife) {
    const sf = sanFang(C.ziwei, wife);
    wifeTone = sf.tone;
    const stars = wife.major.length ? wife.major : (C.ziwei.palaces.find((q) => q.index === (wife.index + 6) % 12) || { major: [] }).major;
    const text = stars.map((s) => (ZIWEI_STARS[s.name] ? ZIWEI_STARS[s.name].love : '')).filter(Boolean).join('');
    why.push({ tone: sf.tone === 'good' ? 'good' : sf.tone === 'bad' ? 'bad' : 'info', text: `緣分｜紫微夫妻宮${stars.length ? stars.map((s) => s.name).join('、') : ''}${text ? `：${text}` : ''}三方四正${sf.tone === 'good' ? '偏吉' : sf.tone === 'bad' ? '煞星較多，感情要多經營' : '平穩'}。` });
    const all = [...wife.major, ...wife.minor];
    if (all.some((s) => s.mutagen === '化祿')) why.push({ tone: 'good', text: '緣分｜夫妻宮有化祿：感情帶福氣，另一半常是你的貴人。' });
    if (all.some((s) => s.mutagen === '化忌')) why.push({ tone: 'bad', text: '緣分｜夫妻宮有化忌：感情容易牽掛、計較，把期待說出口。' });
    const adj = [...wife.adjective, ...(C.palace('命宮') || { adjective: [] }).adjective];
    if (adj.includes('紅鸞') || adj.includes('天喜')) why.push({ tone: 'good', text: '緣分｜命宮或夫妻宮有紅鸞、天喜：人緣、桃花好，容易有好消息。' });
  }
  // 兩個系統一致才講緣分的結論
  const fateAgree = amount && wifeTone ? ((amount === 'low' && wifeTone === 'bad') ? 'late' : (amount !== 'low' && wifeTone === 'good') ? 'good' : null) : null;
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      const spouse = C.gender === '女' ? ['正官', '七殺'] : C.gender === '男' ? ['正財', '偏財'] : [];
      if (spouse.includes(ln.shishen)) { s += 1; w.push(`${ln.shishen}年（配偶星年，感情事件多）`); }
      if (ln.relations.some((r) => r.pillar === '日柱' && r.type === '六合')) { s += 1; w.push('流年合日支'); }
      if (ln.relations.some((r) => r.pillar === '日柱' && r.type === '六沖')) { s -= 1; w.push('流年沖日支（感情變動）'); }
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
  const label = style ? LOVE_STYLE[style.tag].label : '各系統說法分散';
  const verdict = [
    `老師看${W}的感情：${style ? `${W}是「${label}」——${TAGS[style.tag].love}。` : '各系統對你愛的方式說法分散，看下面的依據。'}`,
    fateAgree === 'good' ? '緣分不錯（八字和紫微一致）。' : fateAgree === 'late' ? '感情要主動經營、來得晚一點也沒關係（八字和紫微一致）。' : '',
    [yp.good.length && `感情事件比較多、適合認識人或談未來的年份：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `容易有變動、要多溝通的年份：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
  ].filter(Boolean).map((t) => (t.endsWith('。') ? t : `${t}。`)).join('\n');
  const steps = [];
  if (style) steps.push(LOVE_STYLE[style.tag].fix);
  if (amount === 'low') steps.push('配偶星不明顯：多參加有興趣的團體、課程，讓感情在相處裡自然發生；別因為年紀焦慮。');
  if (amount === 'high') steps.push('選擇多：看人品和價值觀，不急著定下來，也別同時曖昧好幾個。');
  steps.push('想知道兩個人合不合、怎麼相處：用「占卜 → 配對」把對方一起排進來看。');
  return {
    id: 'love', badge: label, verdict, why,
    remedies: [
      { title: '感情裡最該注意的', steps },
      { title: '感情的時機', steps: [
        yp.good.length ? `適合認識人、告白、談婚嫁：${yp.good.map(yearLine).join('；')}。` : '未來 10 年沒有特別突出的感情年：照自己的步調就好。',
        yp.care.length ? `容易有變動：${yp.care.map(yearLine).join('；')}——吵架不過夜，大決定多談幾次。` : '未來 10 年沒有特別要小心的感情年。',
      ] },
    ],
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
  const why = [];
  const [year, , day] = C.bazi.pillars;
  const zhis = [...new Set([...TIANYI[day.gan], ...TIANYI[year.gan]])];
  const animals = zhis.map((z) => SHENGXIAO[ZHI.indexOf(z)]);
  const has = C.hasShen('天乙貴人');
  why.push({ tone: 'good', text: `貴人是誰｜天乙貴人（傳統說法）：屬${animals.join('、')}的人比較容易是你的貴人${has ? '；你的命盤裡也帶天乙貴人，遇到困難常有人幫' : ''}。` });
  const g = C.groups;
  why.push({ tone: g.印 >= 1.5 ? 'good' : 'info', text: `貴人是誰｜${g.印 >= 1.5 ? HELPER_TEXT.yin : HELPER_TEXT.yinLow}` });
  why.push({ tone: g.比劫 >= 1.5 ? 'good' : 'info', text: `貴人是誰｜${g.比劫 >= 1.5 ? HELPER_TEXT.bi : HELPER_TEXT.biLow}` });
  let friendsBad = false;
  if (C.ziwei) {
    const LUCKY = ['左輔', '右弼', '天魁', '天鉞'];
    const ming = C.palace('命宮');
    const lucky = [ming, C.palace('遷移')].flatMap((p) => p.minor.filter((s) => LUCKY.includes(s.name)).map((s) => `${s.name}在${pal(p.name)}`));
    if (lucky.length) why.push({ tone: 'good', text: `貴人在哪裡｜紫微：${lucky.join('、')}——貴人星照命，做事常有人幫忙。` });
    for (const [n, role] of [['僕役', '朋友、同事、部屬'], ['父母', '長輩、上司'], ['遷移', '出外遇到的人']]) {
      const p = C.palace(n);
      const sf = sanFang(C.ziwei, p);
      const ji = [...p.major, ...p.minor].some((s) => s.mutagen === '化忌');
      if (n === '僕役' && ji) friendsBad = true;
      if (ji) why.push({ tone: 'bad', text: `貴人在哪裡｜紫微${pal(n)}有化忌：${role}的事容易牽掛，慎選合作對象。` });
      else if (sf.tone === 'good') why.push({ tone: 'good', text: `貴人在哪裡｜紫微${pal(n)}三方四正偏吉：${role}容易是你的助力。` });
      else if (sf.tone === 'bad') why.push({ tone: 'info', text: `貴人在哪裡｜紫微${pal(n)}煞星較多：和${role}相處要多一分耐心。` });
    }
  }
  if (C.mayaAnalog) why.push({ tone: 'info', text: `貴人在哪裡｜瑪雅：支持位是${C.mayaAnalog}，這種人最能補你。` });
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
  const verdict = [
    `老師看${W}的貴人：傳統說法裡，屬${animals.join('、')}的人比較容易幫你；${g.印 >= 1.5 ? '長輩、老師、上司是最大的助力' : g.比劫 >= 1.5 ? '朋友、同儕是主要的助力' : '貴人要靠自己主動經營'}${friendsBad ? '，但朋友、同事的事別一肩扛' : ''}。`,
    yp.good.length ? `貴人比較多的年份：${yp.good.map((y) => y.year).join('、')}。` : '',
  ].filter(Boolean).join('\n');
  return {
    id: 'helpers', badge: g.印 >= 1.5 ? '長輩貴人' : g.比劫 >= 1.5 ? '朋友貴人' : '主動經營', verdict, why,
    remedies: [
      { title: '怎麼找到、留住貴人', steps: [
        g.印 >= 1.5 ? '遇到卡關先請教前輩或老師：你很容易得到長輩的提拔。' : '主動開口請教：把問題講清楚，人家才幫得上忙。',
        '別人幫了你，事後回報結果、道謝：貴人會願意再幫第二次。',
        '把你會的分享出去（教人、寫文章、介紹工作）：你也是別人的貴人，緣分會回來。',
        friendsBad || g.比劫 >= 2 ? '合作、借錢、作保：錢和責任一開始就寫清楚，不靠交情。' : '定期和重要的人聯絡，不要有事才找人。',
      ] },
      { title: '貴人的時機', steps: [yp.good.length ? `貴人比較多：${yp.good.map(yearLine).join('；')}——求職、找合作、拜師可以排在這幾年。` : '未來 10 年沒有特別突出的貴人年：貴人靠平常累積。', yp.care.length ? `人際要小心：${yp.care.map(yearLine).join('；')}。` : '未來 10 年沒有特別要小心的人際年。'] },
    ],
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
  const bws = baziWealthStore(C.bazi, C.today.y);
  const zws = ziweiWealthStore(C.ziwei);
  const why = bws.lines.slice(1).map((t) => ({ tone: 'info', text: `八字財庫｜${t}` }));
  if (zws) for (const t of zws.lines) why.push({ tone: zws.tone > 0 ? 'good' : zws.tone < 0 ? 'bad' : 'info', text: `紫微田宅宮｜${t}` });
  if (C.groups.印 >= 1.5) why.push({ tone: 'good', text: '八字印星｜印星多：傳統上印星也代表房屋、文書，和房子、家人有緣。' });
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
  const verdict = [
    `老師看${W}的置產：${bws.have.length ? (bws.opened.length ? '命帶財庫但已沖開，進出大，置產能幫你把錢留住' : '命帶財庫，守得住，適合把錢慢慢換成資產') : '命裡沒有財庫，存錢要靠制度，買房是很好的「強迫儲蓄」'}${zws && zws.tone > 0 ? '；紫微田宅宮有祿，房地產有緣' : zws && zws.tone < 0 ? '；紫微田宅宮有化忌或空劫，買房要多比較、多看合約' : ''}。`,
    [yp.good.length && `適合買房、搬家的年份：${yp.good.map((y) => y.year).join('、')}`, yp.care.length && `買房、裝修要保守：${yp.care.map((y) => y.year).join('、')}`].filter(Boolean).join('；'),
  ].filter(Boolean).map((t) => (t.endsWith('。') ? t : `${t}。`)).join('\n');
  return {
    id: 'home', badge: bws.have.length ? '有財庫' : '靠制度存', verdict, why,
    remedies: [
      { title: '置產的做法', steps: [
        '頭期款以外，留 6 個月的房貸和生活費當緩衝，再決定買多大。',
        zws && zws.tone < 0 ? '田宅宮有化忌或空劫：合約、產權、漏水壁癌多檢查，請專業的人一起看。' : '看房至少看三次（白天、晚上、下雨天），合約細看再簽。',
        '房子的方位、擺設：看「開運佈置」的個人吉方和財位。',
      ] },
      { title: '置產的時機', steps: [yp.good.length ? `比較適合：${yp.good.map(yearLine).join('；')}。` : '未來 10 年沒有特別突出的置產年：以自己的財務狀況為準。', yp.care.length ? `要保守：${yp.care.map(yearLine).join('；')}。` : '未來 10 年沒有特別要小心的置產年。'] },
    ],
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

function studyTopic(C) {
  const W = who(C.name);
  if (!C.bazi) return null;
  const why = [];
  const g = C.groups;
  const wc = C.hasShen('文昌');
  why.push({ tone: wc ? 'good' : 'info', text: `讀書運｜${wc ? STUDY_TEXT.wenchang : STUDY_TEXT.noWenchang}` });
  if (g.印 >= 1.5) why.push({ tone: 'good', text: `讀書運｜${STUDY_TEXT.yin}` });
  if (g.食傷 >= 1.5) why.push({ tone: 'good', text: `讀書運｜${STUDY_TEXT.shishang}` });
  if (C.ziwei) {
    const keyPals = ['命宮', '官祿', '父母'];
    const wen = keyPals.flatMap((n) => C.palace(n).minor.filter((s) => s.name === '文昌' || s.name === '文曲').map((s) => `${s.name}在${pal(n)}`));
    if (wen.length) why.push({ tone: 'good', text: `讀書運｜紫微：${wen.join('、')}——考試、寫作、文書有利。` });
    const ke = C.ziwei.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.mutagen === '化科'));
    if (ke && keyPals.includes(ke.name)) why.push({ tone: 'good', text: `讀書運｜生年化科在${pal(ke.name)}：名聲、考試運好。` });
  }
  const style = Object.keys(STUDY_STYLE).find((t) => C.consensus.has(t));
  const yrs = C.years.map((y, i) => {
    const ln = C.lns[i];
    const w = [];
    let s = 0;
    if (ln) {
      if (ln.shishen === '正印' || ln.shishen === '偏印') { s += 1; w.push(`${ln.shishen}年（適合進修）`); }
      if (ln.shishen === '正官') { s += 1; w.push('正官年（考試、證照、升等）'); }
      if (WENCHANG[C.bazi.dayMaster.gan] === ln.ganzhi[1]) { s += 1; w.push('文昌年'); }
    }
    const z = C.zyear(y);
    if (z) {
      if (['命宮', '官祿', '父母'].includes(z.ke)) { s += 1; w.push(`流年化科進${pal(z.ke)}`); }
      if (z.ji === '父母') { s -= 0.5; w.push('流年化忌進父母宮（文書多檢查）'); }
    }
    return { year: y, score: round(s), why: w };
  });
  const yp = pickYears(yrs, { goodAt: 1, careAt: -1 });
  const verdict = [
    `老師看${W}的考試與進修：${wc ? '命帶文昌，讀書考試比較順' : '沒有文昌不代表不會讀書，靠方法和紀律一樣考得好'}${g.印 >= 1.5 ? '；印星多，有老師帶學得最快' : g.食傷 >= 1.5 ? '；食傷多，邊做邊學最有效' : ''}。`,
    yp.good.length ? `適合考試、進修的年份：${yp.good.map((y) => y.year).join('、')}。` : '',
  ].filter(Boolean).join('\n');
  return {
    id: 'study', badge: wc ? '命帶文昌' : '靠方法', verdict, why,
    remedies: [
      { title: '最適合你的學法', steps: [style ? STUDY_STYLE[style] : '找出自己最有效率的時段（早上或晚上），固定在那個時段讀。', '大考前三個月開始做考古題、模擬考，抓弱點補強。', '學到的東西教給別人或寫成筆記：說得出來才是真的會。'] },
      { title: '考試、進修的時機', steps: [yp.good.length ? `比較順：${yp.good.map(yearLine).join('；')}——報考證照、進修、申請學校可以排在這幾年。` : '未來 10 年沒有特別突出的讀書年：以自己的準備為主。', yp.care.length ? `要多檢查：${yp.care.map(yearLine).join('；')}。` : '未來 10 年沒有特別要小心的考試年。'] },
    ],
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
  const sorted = [...WX5].sort((a, b) => c[b] - c[a]);
  const strong = sorted[0];
  const weak = sorted[4];
  const why = [
    { tone: 'info', text: `五行｜最旺的是「${strong}」（${c[strong]}），對應${ELEMENT_CARE[strong].body}：太旺也是負擔，多注意。` },
    { tone: 'info', text: `五行｜最弱的是「${weak}」（${c[weak]}），對應${ELEMENT_CARE[weak].body}：比較容易累、要多保養。` },
  ];
  if (C.ziwei) {
    const ji = C.palace('疾厄');
    const sf = sanFang(C.ziwei, ji);
    const jiStar = [...ji.major, ...ji.minor].some((s) => s.mutagen === '化忌');
    if (jiStar) why.push({ tone: 'bad', text: '紫微｜疾厄宮有化忌：身體是最該照顧的地方，小毛病早點看。' });
    else if (sf.tone === 'bad') why.push({ tone: 'info', text: '紫微｜疾厄宮煞星較多：壓力容易反映在身體上，記得排休息。' });
    else if (sf.tone === 'good') why.push({ tone: 'good', text: '紫微｜疾厄宮三方四正偏吉：底子不錯，維持好習慣就好。' });
  }
  const sun = C.natal ? C.natal.sun.sign : null;
  if (sun !== null && sun !== undefined) why.push({ tone: 'info', text: `占星｜太陽${SIGNS[sun].name}對應：${SIGN_DETAIL[sun].body}。` });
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
  const verdict = [
    `老師看${W}的健康：保養重點是最弱的「${weak}」（${ELEMENT_CARE[weak].body}）和最旺的「${strong}」（${ELEMENT_CARE[strong].body}）。`,
    yp.care.length ? `要多照顧身體、安排健康檢查的年份：${yp.care.map((y) => y.year).join('、')}。` : '未來 10 年沒有特別要小心的年份，維持好習慣就好。',
  ].join('\n');
  const ys = C.ys;
  return {
    id: 'health', badge: `保養「${weak}」`, verdict, why,
    remedies: [
      { title: '日常保養', steps: [`${weak}：${ELEMENT_CARE[weak].habit}。`, `${strong}：${ELEMENT_CARE[strong].habit}。`, ys && WX_BOOST[ys.primary] ? `喜用「${ys.primary}」：${WX_BOOST[ys.primary].habit}。` : '規律作息、適度運動。'] },
      { title: '要多照顧身體的年份', steps: [yp.care.length ? `${yp.care.map(yearLine).join('；')}——健康檢查、保險先安排好，別過勞。` : '未來 10 年沒有特別要小心的年份。', '身體不舒服一律先看醫生：命理的提醒只是叫你多注意，不能取代醫療。'] },
    ],
    boosts: [],
    years: yp,
    notes: ['命理上的健康提醒只是「多注意」，不能取代醫療；身體不舒服請看醫生。'],
    combos: [{ label: '人生時間軸', why: '每一年要注意的事和月份', go: ['destiny', { tool: 'liunian' }] }],
  };
}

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
