// 工作與未來方向：把各系統對「適合什麼工作」的看法放在一起投票，再排出未來三年與十年的方向。
//
// 1. 工作性質：八字（月令格局；十神最多的一組只當補充說明、不投票）、紫微（官祿宮三方四正，本宮為主、另外三宮為輔）、占星（天頂與太陽星座）、生命靈數、血型
//    各投兩種「工作性質」，兩個以上系統都投的才列為最適合；每一票都標出依據。
//    興趣與性格測驗不在這裡投票：它是另外的「興趣相符」「性格相符」指標，和每個工作直接比（jobs.js 的綜合分數），
//    混在命理的票裡，使用者看不出測驗有沒有算進去。
// 2. 適合的行業：依喜用五行（bazi.js 的 yongShen）對照傳統的五行行業分類。
// 3. 未來方向：每一年看八字流年十神（並對照喜用忌神）、生命靈數流年數、木星與土星走到的宮位；
//    十年看八字大運與紫微大限。
// 全部在手機上計算；文字為本 App 撰寫，命理是參考，不是保證。

import { SIGNS } from './zodiac.js';
import { NATURES, GO_TAGS } from './jobs.js';
import { emergingFit, AI_ADVICE, AI_ADVICE_YOUNG, AI_ADVICE_TOT } from './emerging.js';
import { positionsAt } from './astro.js';
import { liunian, yongShen, ganzhiTone, liChunYear, yunPending } from './bazi.js';
import { geju } from './geju.js';
import { dominantShishen, personalYearNumber, personalYearText } from './reading.js';
import { SHISHEN_GROUPS, ZIWEI_STARS, LIFEPATH_DETAIL, SIGN_DETAIL, decadeFocus, joinParts } from './reading-texts.js';
import { BLOOD } from './blood.js';
import { lifeAt, liunianWords, yearAge, OLD_AGE, withTot, isKid } from './age.js';
import { decadalNow, sanFang } from './ziwei-pattern.js';
import { yearOf, shishenTextOf, toneText } from './lifeline-texts.js';
import { isGood, isBad } from './levels.js';

// 工作性質的定義搬到 jobs.js（工作選單也要用；jobs.js 不能依賴這個比較重的模組，名單存檔會用到它）
export { NATURES };

// 各系統投給哪兩種工作性質（依本 App 的文字整理，避免同一系統投太多票）
// 八字用月令格局投票：格局是子平法看「一生主軸、靠什麼成事」的地方，比單純數十神多寡更貼近傳統論事業的方式
const BY_GEJU = {
  zhengguan: ['stable', 'manage'], qisha: ['manage', 'expert'], zhengcai: ['finance', 'stable'], piancai: ['sales', 'finance'],
  zhengyin: ['research', 'care'], pianyin: ['expert', 'research'], shishen: ['create', 'care'], shangguan: ['create', 'free'],
  jianlu: ['free', 'expert'], yuejie: ['sales', 'free'], yangren: ['manage', 'expert'],
};
const BY_STAR = {
  紫微: ['manage', 'public'], 天機: ['research', 'expert'], 太陽: ['public', 'care'], 武曲: ['finance', 'expert'], 天同: ['care', 'stable'],
  廉貞: ['public', 'manage'], 天府: ['finance', 'stable'], 太陰: ['finance', 'create'], 貪狼: ['sales', 'create'], 巨門: ['public', 'research'],
  天相: ['stable', 'care'], 天梁: ['care', 'research'], 七殺: ['manage', 'mobile'], 破軍: ['free', 'mobile'],
};
const BY_SIGN = [
  ['manage', 'free'], ['finance', 'stable'], ['sales', 'public'], ['care', 'stable'], ['public', 'manage'], ['expert', 'research'],
  ['public', 'create'], ['research', 'finance'], ['mobile', 'free'], ['manage', 'stable'], ['research', 'free'], ['create', 'care'],
];
const BY_LIFEPATH = { 1: ['manage', 'free'], 2: ['care', 'stable'], 3: ['create', 'public'], 4: ['stable', 'expert'], 5: ['mobile', 'sales'], 6: ['care', 'create'], 7: ['research', 'expert'], 8: ['finance', 'manage'], 9: ['care', 'public'] };
const BY_BLOOD = { A: ['stable', 'expert'], B: ['create', 'free'], O: ['manage', 'sales'], AB: ['research', 'expert'] };

// 傳統的五行行業分類（各家大同小異，取常見的說法）
export const INDUSTRY = {
  木: ['教育', '出版文創', '服飾紡織', '醫藥保健', '園藝農林', '家具木作', '社會福利'],
  火: ['餐飲', '能源電力', '電子科技', '傳媒廣告', '演藝娛樂', '美容美髮', '照明'],
  土: ['不動產', '建築營造', '農業', '仲介', '倉儲', '保險', '顧問'],
  金: ['金融銀行', '機械五金', '汽車', '科技硬體', '法律', '珠寶', '軍警'],
  水: ['貿易', '物流運輸', '旅遊', '航運', '資訊網路', '行銷傳播', '飲料水產'],
};

// 流年／大運的十神，對工作的意義
const SHISHEN_CAREER = {
  正官: { focus: '升遷、責任與名聲', do: '爭取升遷、考公職或證照、進制度完整的公司', watch: '責任變重，別一口氣答應太多' },
  七殺: { focus: '挑戰與突破', do: '接下有挑戰的任務、開創新局', watch: '壓力大、容易和人起衝突，健康要顧' },
  正印: { focus: '學習與貴人', do: '進修、考證照、找導師與長輩幫忙', watch: '太安逸會錯過機會' },
  偏印: { focus: '專精與轉型', do: '鑽研專門技術、做研究、轉向小眾專業', watch: '容易想太多、孤軍奮戰' },
  正財: { focus: '穩定收入', do: '把本業做穩、加薪、存錢與理財', watch: '別為了穩定放棄成長' },
  偏財: { focus: '機會與副業', do: '跑業務、開發客戶、經營副業', watch: '投機與花費要設上限' },
  食神: { focus: '才華被看見', do: '做作品、經營個人品牌、享受工作', watch: '太舒服時會鬆懈' },
  傷官: { focus: '改變與表現', do: '轉職、創業、提出新做法', watch: '說話直容易得罪主管，合約看清楚' },
  比肩: { focus: '合作與獨立', do: '找夥伴、組團隊、獨立接案', watch: '花費變多，利益分配先講好' },
  劫財: { focus: '競爭', do: '強化自己的不可取代性', watch: '合夥、借貸、作保要特別謹慎' },
};

// 木星（擴張）與土星（考驗）走到的宮位，對應的生活領域
const HOUSE_AREA = ['自我與形象', '收入與價值觀', '學習與溝通', '家庭與居住', '創作與戀愛', '日常工作與健康', '合作與伴侶', '共同資源與投資', '進修與遠行', '事業與名聲', '朋友與團體', '沉澱與幕後'];

// 紫微大限走到的宮位，十年的重點

const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };

// 紫微這一票看官祿宮的三方四正（本宮、對宮、兩個三合宮；V2 B6，2026-12-22 使用者同意改投票）：以前只看官祿宮主星。
// 官祿宮的星（沒有主星就借對宮的）2 分，另外三宮的星 1 分；帶生年化祿、化權、化科的多 1 分，化忌少 1 分。最高的兩型得票，
// 同分時官祿宮自己指向的優先，還是同分就都算。比重各家說法不一，這是本 App 訂的：本宮為主、三方為輔。
// 大限、流年的四化講的是時間、不是天賦：不進投票，列在依據，現在這十年另外講（decadeWork）
const MUTAGEN_POINT = { 化祿: 1, 化權: 1, 化科: 1, 化忌: -1 };
function ziweiNatures(sf) {
  const borrowed = !sf.list[0].palace.major.length;
  const found = {};
  for (const { role, palace } of sf.list) {
    // 官祿宮沒有主星時，對宮的星就當官祿宮的看，不再當對宮算一次
    const own = role === (borrowed ? '對宮' : '本宮');
    const at = own ? `官祿宮${borrowed ? '借對宮' : ''}` : palace.name === '命宮' ? '命宮' : `${palace.name}宮`;
    for (const s of palace.major) {
      for (const key of BY_STAR[s.name] || []) {
        const x = (found[key] ||= { key, score: 0, own: 0, sources: [] });
        x.score += (own ? 2 : 1) + (MUTAGEN_POINT[s.mutagen] || 0);
        x.own += own ? 1 : 0;
        x.sources.push({ source: `紫微：${at}${s.name}`, side: !own });
      }
    }
  }
  const byRank = (a, b) => b.score - a.score || b.own - a.own;
  const list = Object.values(found).filter((x) => x.score > 0).sort(byRank);
  return list.filter((x) => byRank(x, list[Math.min(1, list.length - 1)]) <= 0);
}

const guanluFang = (z) => sanFang(z, z.palaces.find((p) => p.name === '官祿'));
const FOUR = ['化祿', '化權', '化科', '化忌'];
const SF_TONE = { good: '吉多於凶', mid: '吉凶參半', bad: '凶多於吉' };
/** 一組四化（祿權科忌的星名）有哪些落在這個三方四正：[{ m, star, palace }] */
const landed = (sf, stars) => FOUR.flatMap((m, i) => {
  const hit = sf.list.find((x) => [...x.palace.major, ...x.palace.minor].some((s) => s.name === (stars || [])[i]));
  return hit ? [{ m, star: stars[i], palace: hit.palace.name }] : [];
});
function guanluBasis(z, sf, picked) {
  const layer = (stars) => landed(sf, stars).map((x) => `${x.star}${x.m}在${x.palace}`);
  const natal = [...sf.mutagens].sort((a, b) => FOUR.indexOf(a.mutagen) - FOUR.indexOf(b.mutagen)).map((x) => `${x.star}${x.mutagen}在${x.palace}`);
  const hs = z.horoscope;
  // 童限（還沒走第一步大限）沒有大限四化；沒有流運資料（沒給今天）就只列生年
  const now = decadalNow(z);
  const parts = [`生年：${natal.length ? natal.join('、') : '沒有'}`];
  if (now) parts.push(`大限（${now.name}，${hs.decadalStem}干）：${layer(hs.decadalMutagen).join('、') || '沒有'}`);
  if (hs) parts.push(`流年（${hs.yearlyStemBranch}）：${layer(hs.yearlyMutagen).join('、') || '沒有'}`);
  return `官祿宮三方四正（${sf.list.map((x) => x.palace.name).join('、')}）合起來最明顯的是${picked.map((x) => NATURES[x.key].label).join('、')}，${SF_TONE[sf.tone]}。落在這四宮的四化，${parts.join('；')}。`;
}

// 大限四化落在官祿宮三方四正的：現在這十年的工作（天賦看生年四化，時間看大限四化）。只有化權、化科時不寫成一定升官
const WORK_MUTAGEN = { 化祿: '機會和收入比較多', 化權: '比較能作主', 化科: '名聲好、容易遇到貴人', 化忌: '容易卡住，重要的事留紀錄' };
function decadeWork(z) {
  const hits = landed(guanluFang(z), z.horoscope.decadalMutagen);
  return hits.length ? `這十年的${hits.map((x) => `${x.m}（${x.star}）`).join('、')}落在官祿宮的三方四正，工作上${hits.map((x) => WORK_MUTAGEN[x.m]).join('；')}。` : '';
}

function mainStars(ziwei, name) {
  const p = ziwei.palaces.find((x) => x.name === name);
  if (!p) return { stars: [], borrowed: false };
  if (p.major.length) return { stars: p.major, borrowed: false };
  const opposite = ziwei.palaces.find((q) => q.index === (p.index + 6) % 12);
  return { stars: opposite ? opposite.major : [], borrowed: true };
}

/** 木星、土星在某年年中走到的宮位（有上升用整宮制，沒有就以太陽星座當第一宮） */
function transitHouses(natal, year) {
  if (!natal) return null;
  const base = natal.rising !== undefined && natal.rising !== null ? natal.rising : natal.sun && natal.sun.certain !== false ? natal.sun.sign : null;
  if (base === null || base === undefined) return null;
  const pos = positionsAt(Date.UTC(year, 6, 1, 4));
  const house = (sign) => ((sign - base + 12) % 12) + 1;
  return { jupiter: { sign: pos.Jupiter.sign, house: house(pos.Jupiter.sign) }, saturn: { sign: pos.Saturn.sign, house: house(pos.Saturn.sign) }, solar: natal.rising === undefined || natal.rising === null };
}

/**
 * @param {{natal?:object, bazi?:object, ziwei?:object, birth:{y,m,d}, bloodType?:string, today:{y,m,d}, lifePathNumber:number, from?:number|null, young?:boolean, tot?:boolean}} input
 *   from：工作運前三年的細節從哪一年起（不給是今年；看孩子是 18 歲那年，和工作時間軸同一組年份）
 *   young：未滿 18 歲，新興產業的「怎麼開始」和 AI 時代的建議用孩子版（tot：未滿 6 歲用學齡前那一套）
 *   ziwei 由呼叫端先處理好多胞胎借宮（和綜合解讀用同一張盤）
 */
// who：看自己是「你」，看別人是名字（2026-12-16：看媽媽時「你日主身強」「是你的偏財年」會把媽媽的盤講成看的人的）
// old：今天實歲 60 以上（age.js 的 OLD_AGE）。天賦、喜用、流年十神照算，只換講法：未來三年、大運照長輩的一年講
// （第三十一輪：看 78 歲的長輩寫「現在走劫財大運：強化自己的不可取代性」「轉行也可以考慮 AI 工程師」）；
// 新興產業、AI 時代的建議是找工作的人用的，長輩不給（回空的，畫面整段不出現）
export function buildCareer({ natal = null, bazi = null, ziwei = null, birth, bloodType = '', today, lifePathNumber, from = null, who = '你', young = false, tot = false, byAge = false, old = false }) {
  const votes = {};
  const points = [];
  // 每一票記是哪個系統投的：「幾個系統」算系統不算票。以前紫微官祿宮兩顆星、占星天頂和太陽投到同一種，
  // 會寫成「2 個系統（紫微：官祿宮太陽、紫微：官祿宮巨門）」，還被當成兩家同斷排到前面（第二十七輪，240 位虛構的人 109 位）
  // side：紫微另外三宮的星（官祿宮為主），排名時合起來只算一處
  const vote = (keys, source, system, side = false) => {
    for (const k of keys) (votes[k] ||= []).push({ system, source, side });
  };

  if (bazi && bazi.ok) {
    const g = geju(bazi);
    vote(BY_GEJU[g.kind], `八字：${g.name}`, '八字');
    points.push({ system: '八字', text: `格局是${g.name}${g.use ? `（${g.use}）` : ''}、${g.status}：適合${g.info.work}` });
    const dom = dominantShishen(bazi);
    points.push({ system: '八字', text: `${dom.group}較多（${SHISHEN_GROUPS[dom.group].members.join('、')}）：${SHISHEN_GROUPS[dom.group].career}` });
  }
  if (ziwei && ziwei.ok) {
    const { stars, borrowed } = mainStars(ziwei, '官祿');
    for (const s of stars) {
      if (!BY_STAR[s.name]) continue;
      points.push({ system: '紫微', text: `官祿宮${borrowed ? '（無主星，借對宮）' : ''}${s.name}${s.mutagen ? `${s.mutagen}` : ''}：${ZIWEI_STARS[s.name].career}` });
    }
    // 官祿宮沒有主星借對宮的星：依據寫「官祿宮借對宮…」，不寫成官祿宮自己有（第二十七輪）
    const sf = guanluFang(ziwei);
    const picked = ziweiNatures(sf);
    for (const x of picked) for (const { source, side } of x.sources) vote([x.key], source, '紫微', side);
    points.push({ system: '紫微', text: guanluBasis(ziwei, sf, picked) });
  }
  const mc = natal && natal.angles ? Math.floor(natal.angles.MC / 30) : null;
  if (mc !== null) {
    vote(BY_SIGN[mc], `占星：天頂${SIGNS[mc].name}`, '占星');
    points.push({ system: '占星', text: `天頂（社會角色）在${SIGNS[mc].name}：${SIGN_DETAIL[mc].career}。` });
  }
  const sun = natal && natal.sun && natal.sun.certain !== false ? natal.sun.sign : null;
  if (sun !== null) {
    vote(BY_SIGN[sun], `占星：太陽${SIGNS[sun].name}`, '占星');
    points.push({ system: '占星', text: `太陽${SIGNS[sun].name}：${SIGN_DETAIL[sun].career}。` });
  }
  if (BY_LIFEPATH[lifePathNumber]) {
    vote(BY_LIFEPATH[lifePathNumber], `生命靈數 ${lifePathNumber}`, '生命靈數');
    points.push({ system: '生命靈數', text: LIFEPATH_DETAIL[lifePathNumber].career });
  }
  const blood = BLOOD[bloodType] || null;
  if (blood) {
    vote(BY_BLOOD[bloodType], `血型 ${bloodType} 型（流行文化）`, '血型');
    points.push({ system: '血型', text: `${blood.work}常見適合：${blood.jobs.join('、')}。` });
  }

  // 同一個系統的依據合成一條（「紫微：官祿宮太陽、巨門」「占星：天頂金牛座、太陽金牛座」）；
  // 系統一樣多時，依據多的排前面（同一個系統兩處都指向它，比只有一處明顯）；紫微另外三宮的星合起來算一處，
  // 不然三宮各湊一顆就排到官祿宮和占星都明講的前面
  const spots = (list) => list.filter((x) => !x.side).length + (list.some((x) => x.side) ? 1 : 0);
  const sourcesOf = (list) => [...new Set(list.map((x) => x.system))].map((sys) => {
    const items = list.filter((x) => x.system === sys).map((x) => x.source);
    const head = `${sys}：`;
    return items.length > 1 && items.every((s) => s.startsWith(head)) ? `${head}${joinParts(items.map((s) => s.slice(head.length)))}` : items.join('、');
  });
  // 血型是流行文化、只算半家（第二十八輪；和綜合解讀、個性區、我需要的人同一條）：count、bases、sources 只算命理的系統，
  // 血型那一票放在 blood（「血型 O 型（流行文化）」），排序看 weight（血型加 0.5）。以前血型和一個系統投到同一型就算
  // 「2 個系統」、當成天賦（240 位虛構的人 118 位）
  const ranked = Object.entries(votes).map(([key, list]) => {
    const main = list.filter((x) => x.system !== '血型');
    const blood = (list.find((x) => x.system === '血型') || {}).source || null;
    const count = new Set(main.map((x) => x.system)).size;
    return { key, ...NATURES[key], count, weight: count + (blood ? 0.5 : 0), bases: main.length, spots: spots(main), sources: sourcesOf(main), blood };
  }).sort((a, b) => b.weight - a.weight || b.spots - a.spots);
  const consensus = ranked.filter((n) => n.count >= 2).slice(0, 3);
  const natures = consensus.length ? consensus : ranked.slice(0, 2);

  const ys = yongShen(bazi);
  // reason 是「適合什麼工作（深入說明）」老師卡的原因：照老師口吻先講命理依據（日主強弱、喜用、忌神），術語接白話
  const industries = ys
    ? { primary: ys.primary, secondary: ys.secondary, list: [...INDUSTRY[ys.primary], ...INDUSTRY[ys.secondary].slice(0, 3)], reason: `${who}日主${ys.strength}，喜用神（對${who}有利的五行）取${ys.primary}、次取${ys.secondary}：屬${ys.primary}、${ys.secondary}的行業做來順手；${ys.avoid.join('、')}是忌神，那類行業做得來，但要多花力氣。` }
    : null;

  // 新興產業（AI、半導體、資安、綠能、長照……）：工作性質票數＋喜用五行；AI 時代的建議看票數最多的工作性質
  // 看孩子（young）：判斷一樣，「怎麼開始」和 AI 時代的建議改講現在可以做的
  const emerging = old ? [] : emergingFit({ ranked, ys, who, young, tot });
  const aiAdvice = ranked[0] && !old ? { nature: ranked[0].label, text: (tot ? AI_ADVICE_TOT : young ? AI_ADVICE_YOUNG : AI_ADVICE)[ranked[0].key] } : null;
  return { natures, ranked, consensus: consensus.length > 0, points, industries, emerging, aiAdvice, future: buildFuture({ natal, bazi, ziwei, birth, today, ys, from, who, byAge: byAge || old, old }) };
}

// 木星、土星走到第 10 宮那一行：照那一年的年紀講（byAge 才用到孩子版、長輩版）
const JUPITER_10 = withTot({
  work: '木星進事業宮：適合爭取升遷或曝光',
  tot: '木星進事業宮：學會的本事家人都看得到，多讓孩子表演',
  young: '木星進事業宮：表現容易被看見，適合參加比賽、爭取當幹部',
  old: '木星進事業宮：在家裡、社區受人敬重，適合出面幫忙、傳承經驗',
});
const SATURN_10 = withTot({
  work: '土星在事業宮：責任重、成果慢，但打下的基礎很穩',
  tot: '土星在事業宮：學得慢、要多練幾次，不催、不比較',
  young: '土星在事業宮：要求變多、進步慢，基本功打穩最重要',
  old: '土星在事業宮：要扛的事變多，量力而為，別什麼都攬下來',
});

/**
 * 未來三年（工作頁的工作運、解惑的「今年」）。
 * byAge：照每一年的年紀換講法（age.js 的 lifeAt；用人生時間軸同一套 lifeline-texts.js 的 yearOf），十神、吉凶、太歲照算。
 * 解惑才傳：2026-12-18 頁首選 64 歲的媽媽（虛構）起卦，寫「今年是「機會與副業的一年」：跑業務、開發客戶、經營副業」，
 * 6 歲的孩子也拿到「爭取升遷、考公職或證照」。
 * 工作頁第三十二輪起也傳：孩子從 18 歲排起、上班年紀照舊是大人版；只有快 60 歲的人前三年排到 60 歲以後的那幾年換長輩講
 * （以前 59 歲的人第二年寫「做作品、經營個人品牌、享受工作」，和同一頁的時間軸講法不一樣）。
 * 太歲句和伏吟、天剋地沖、沖大運也照那一年的年紀講（第十六輪）：以前 6 歲的孩子寫「沖太歲：重大變動前多規劃」、
 * 8 歲那年日柱伏吟寫「自己與伴侶方面的事容易重複」。liunian 每一年各自算，逐年傳那一年的柱位和做法，
 * 太歲、伏吟這些判斷不變，只換冒號後面的講法。
 * old：看 60 歲以上的人（工作頁，第三十一輪）。大運照長輩的十年講（lifeline-texts.js 的 yearOf 長輩版：重點、生活、留意），
 * 以前 78 歲的人寫「走劫財大運：適合強化自己的不可取代性」、下一步「找夥伴、組團隊、獨立接案」。
 */
function buildFuture({ natal, bazi, ziwei, birth, today, ys, from = null, who = '你', byAge = false, old = false }) {
  const y0 = from ?? liChunYear(today); // 八字流年以立春換年
  const years = [y0, y0 + 1, y0 + 2];
  const wordsAt = (year) => (byAge ? liunianWords(lifeAt(birth.y, year)) : undefined); // 上班年紀回 undefined＝大人版
  const ln = bazi && bazi.ok ? years.map((year) => liunian(bazi, [year], wordsAt(year))[0]) : null;
  const out = years.map((year, i) => {
    const pts = [];
    let headline = '';
    let tone = 'mid';
    let shishen = null;
    const doList = [];
    const watchList = [];
    const life = byAge ? lifeAt(birth.y, year) : 'work';
    if (ln) {
      const y = ln[i];
      const wx = GAN_WX[y.ganzhi[0]];
      shishen = y.shishen;
      if (ys) tone = toneOf(y);
      if (life === 'work') {
        const sc = SHISHEN_CAREER[y.shishen];
        headline = `${sc.focus}的一年`;
        doList.push(sc.do);
        watchList.push(sc.watch);
      } else {
        const t = yearOf(y.shishen, life);
        headline = t.theme;
        doList.push((isKid(life) ? t.study : t.life).replace(/。$/, ''));
        watchList.push(t.watch.replace(/。$/, ''));
      }
      if (y.taisui.length) watchList.push(`${y.taisui.join('、')}：${wordsAt(year)?.careful ?? '重大變動前多規劃'}`);
      for (const t of y.triggers) watchList.push(`${t.type}：${t.text.split('：')[1].replace(/。$/, '')}`);
      const likes = y.tone ? `天干${y.tone.ganWx}（${y.tone.gan}）、地支${y.tone.zhiWx}（${y.tone.zhi}）：${toneText(y.tone, life)}` : `天干屬${wx}`;
      pts.push({ system: '八字', text: `${y.ganzhi}年是${who}的「${y.shishen}」年。${likes}${shishenTextOf(y.shishen, life) || y.shishenText}` });
    }
    // 流年數照那一年的年紀講（和生命靈數工具、人生時間軸同一句）：以前看八十幾歲的人也寫「換跑道」「轉職」「升遷加薪」
    const py = personalYearNumber(birth, year);
    const pyText = personalYearText(py, birth.y, year);
    pts.push({ system: '生命靈數', text: `流年數 ${py}：${pyText}` });
    if (!headline) headline = pyText.split('：')[0];
    const tr = transitHouses(natal, year);
    if (tr) {
      pts.push({ system: '占星', text: `木星（機會）走到第 ${tr.jupiter.house} 宮${SIGNS[tr.jupiter.sign].name}：${HOUSE_AREA[tr.jupiter.house - 1]}方面容易有好機會；土星（考驗）在第 ${tr.saturn.house} 宮${SIGNS[tr.saturn.sign].name}：${HOUSE_AREA[tr.saturn.house - 1]}需要負責與打基礎${tr.solar ? '（沒有出生時間，以太陽星座推算宮位）' : ''}。` });
      if (tr.jupiter.house === 10) doList.push(JUPITER_10[life]);
      if (tr.saturn.house === 10) watchList.push(SATURN_10[life]);
    }
    return { year, shishen, headline, tone, doList, watchList, points: pts };
  });

  let dayun = null;
  if (bazi && bazi.ok && bazi.yun) {
    const list = bazi.yun.list;
    const idx = list.findIndex((d) => d.current);
    // 長輩：focus 是長輩那一年的重點（core），life、watch 照長輩講；沒有 do（不寫「適合跑業務」這類工作上的事）。
    // 大人的大運從 60 歲以後才開始的，也照長輩講（第三十二輪：以前 59 歲的人寫「2030 年起換大運：可以提早準備：找夥伴、組團隊」）
    const oldAt = (d) => old || lifeAt(birth.y, d.startYear) === 'old';
    const wordsOf = (ss, o) => (o ? (({ core, life, watch }) => ({ focus: core, life, watch }))(yearOf(ss, 'old')) : SHISHEN_CAREER[ss]);
    // pending：交運那一年的交運日之前，現在這一步的年份範圍已經過完，補「今年 8/10 才換戊子」（V2 A4）
    const describe = (d) => d && { ganzhi: d.ganzhi, startYear: d.startYear, endYear: d.endYear, shishen: d.shishen, old: oldAt(d), ...wordsOf(d.shishen, oldAt(d)), good: ys ? toneFromGz(ganzhiTone(bazi, d.ganzhi)) === 'good' : null, pending: yunPending(bazi.yun, d, today) };
    dayun = { current: describe(list[idx]), next: describe(list[idx + 1]) };
  }

  let decade = null;
  if (ziwei && ziwei.ok && ziwei.horoscope) {
    // 起運前（童限）還沒進大限，下一步是第一步大限（decadalNow，和紫微工具、綜合解讀同一個判斷）
    const age = Number.isInteger(ziwei.horoscope.age) ? ziwei.horoscope.age : null;
    const cur = decadalNow(ziwei);
    const first = ziwei.palaces.filter((p) => p.decadal).sort((x, y) => x.decadal[0] - y.decadal[0])[0];
    const next = cur ? ziwei.palaces.find((p) => p.decadal && p.decadal[0] === cur.decadal[1] + 1) : first && age !== null && age < first.decadal[0] ? first : null;
    // 現在這一步照今年的年紀講（和紫微工具 ziweiSummary 同一句：長輩那一步可能五十幾歲就開始）
    const describe = (p, at) => p && { palace: p.name, ages: `虛歲 ${p.decadal[0]}–${p.decadal[1]} 歲`, focus: decadeFocus(p.name, p.decadal[0], at) };
    const life = lifeAt(birth.y, today.y);
    // work：這十年的四化對工作的影響，只給上班年紀的人看（孩子、長輩不講工作上的事）
    decade = { current: cur && { ...describe(cur, life), work: life === 'work' ? decadeWork(ziwei) : '' }, next: describe(next, life === 'tot' ? life : undefined) };
  }
  return { years: out, dayun, decade };
}

/**
 * 一年（或一步大運）順不順：天干、地支各自對照喜用（以前只看天干，地支是忌神也照樣寫「整體順」）。
 * 有喜、沒有忌＝順；兩個都忌，或一忌一平＝辛苦；其他（一喜一忌）＝有起有落。
 */
function toneFromGz(t) {
  if (!t) return 'mid';
  const has = (x) => t.gan === x || t.zhi === x;
  if (has('喜') && !has('忌')) return 'good';
  if (has('忌') && !has('喜')) return 'hard';
  return 'mid';
}
function toneOf(y) {
  return toneFromGz(y.tone);
}

/**
 * 工作運時間軸（10 年）：把「未來三年」「十年大方向」「換跑道時機」三個地方合成一條。
 * 每一年標「衝」（順或偏順，而且有升遷、轉換的訊號）、「守」（偏守、守：先準備，不要裸辭）、其他是「穩」；
 * 重點照那一年的流年十神（正官＝升遷與責任、傷官＝改變與表現……）。前三年接上 buildFuture 的做什麼、小心什麼與依據。
 * old（今天 60 歲以上，第三十一輪）：衝、穩、守照算（畫面用 TIMELINE_MODE_OLD 講成動、穩、守），
 * 重點換長輩那一年的重點（yearOf 的 core），不標升官年（以前 78 歲的人寫「近 5 年沒有升官年，要等到 2043（95 歲）」）。
 * 大人的 30 年也排到 60 歲以後（第三十二輪）：那幾年照那一年的年紀（lifeline 的 life，和人生時間軸同一套）一樣講成長輩版、
 * 不標升官年，每一年帶 old 讓畫面換標籤。以前 55 歲的人寫「要等到 2039（68 歲）正官年」「之後的升官年：2048（77 歲）」，
 * 70 幾歲那幾年還寫「找夥伴、組團隊、獨立接案」。
 * @param lifeYears lifeline.buildLifeline(...).years；future：buildCareer(...).future
 */
export function careerTimeline(lifeYears = [], future = null, { old = false } = {}) {
  const detail = new Map(((future && future.years) || []).map((y) => [y.year, y]));
  return lifeYears.map((y) => {
    const ssTag = y.tags.find((t) => t.endsWith('年') && SHISHEN_CAREER[t.slice(0, -1)]);
    const shishen = ssTag ? ssTag.slice(0, -1) : '';
    const sc = shishen ? SHISHEN_CAREER[shishen] : null;
    const go = isGood(y.level) && y.tags.some((t) => GO_TAGS.includes(t));
    const hold = isBad(y.level);
    const isOld = old || y.life === 'old';
    return {
      year: y.year,
      age: y.age,
      level: y.level,
      old: isOld,
      mode: go ? 'go' : hold ? 'hold' : 'steady',
      shishen,
      // 升官年：衝的年份裡，流年是正官（官星：升遷、名分）或七殺（扛下更重的責任才升）。
      // 不是衝的正官年不算：官星來了但干支是忌神或壓力疊在一起，傳統說「官來壓身」，升了也辛苦
      promo: go && !isOld ? PROMO_OF[shishen] || null : null,
      ...(isOld ? oldWords(shishen) : { focus: sc ? sc.focus : '', do: sc ? sc.do : '', watch: sc ? sc.watch : '' }),
      // 衝、穩、守看的是八字和占星加總的等級：兩家說法不同時畫面兩邊都列（sides.js，和人生時間軸同一句）
      sides: y.sides || [],
      detail: detail.get(y.year) || null,
    };
  });
}
// 長輩那一年的重點、生活、留意（和人生時間軸同一套 yearOf 長輩版）；沒有流年十神標籤（八字沒排出來）就空著
const oldWords = (shishen) => {
  if (!shishen) return { focus: '', do: '', watch: '' };
  const t = yearOf(shishen, 'old');
  return { focus: t.core, do: t.life, watch: t.watch };
};
export const TIMELINE_MODE = {
  go: { label: '衝', text: '適合升遷、加薪、轉換、開新局' },
  steady: { label: '穩', text: '照計畫走，累積實力' },
  hold: { label: '守', text: '先準備、進修、存錢，不要裸辭' },
};
// 長輩（60 歲以上）：同一個判斷，講成想找點事做的人用得上的話（不講升遷、加薪、裸辭）
export const TIMELINE_MODE_OLD = {
  go: { label: '動', text: '適合開始新的事：學東西、出門走走、接下想做的事' },
  steady: { label: '穩', text: '照自己的步調過，維持就好' },
  hold: { label: '守', text: '量力而為：新的事先緩，顧好身體和積蓄' },
};
const PROMO_OF = { 正官: 'rank', 七殺: 'duty' };
/** 升官年的兩種：正官＝升遷、名分到位；七殺＝職位跟著更重的責任來 */
export const PROMO_KIND = {
  rank: { label: '升官', text: '正官年：官星到位，主升遷、名分' },
  duty: { label: '扛責升', text: '七殺年：權責加重，扛得住就升' },
};

/**
 * 升官年要等到哪一年（使用者問「升官運在哪一年，沒有就要等到哪一年」）。
 * 近 soon 年（含今年）有升官年就列出來；沒有就給第一個升官年；整條時間軸都沒有，回報沒有，
 * 並給第一個「衝」的年份當退而求其次（衝也包含加薪、轉換）。
 * 60 歲以後的年份（careerTimeline 的 old）不算：升官年、退而求其次的衝年、「近幾年」都只看 60 歲前（第三十二輪）。
 * workYears＝60 歲前有幾年；untilOld＝時間軸排到 60 歲以後（畫面上的範圍改講「60 歲前」）。
 * late：今年的流年快過完了（age.js 的 lateInYear），時間軸第一年（今年）不算，近幾年、要等到哪一年、退而求其次的衝年
 * 都從明年看（第四十一輪：12 月看還寫「近 5 年就有升官年：2026…」「要動就挑衝的年份，最近的是 2026…」，
 * 那一年的流年到立春只剩七週；和總評的時機同一條線，第三十六輪）。
 * passed＝被跳過、本來會寫在最上面一句的那一年（今年是升官年；或整條沒有升官年、今年是第一個衝的年份）：
 * 時間軸那一列照舊標「升官」「衝」，畫面要講一句為什麼從明年看，不然兩邊打架。
 * @param timeline careerTimeline 的結果（建議 30 年）
 * @returns {{all:object[], soon:object[], first:object|null, waitUntil:object|null, fallback:object|null, passed:object|null, span:number, soonYears:number, workYears:number, untilOld:boolean}}
 */
export function promotionOutlook(timeline = [], { soon = 5, late = false } = {}) {
  const skip = late ? timeline[0] || null : null;
  const work = timeline.filter((y) => !y.old && y !== skip);
  const all = work.filter((y) => y.promo);
  const head = work.slice(0, soon);
  const near = all.filter((y) => head.includes(y));
  const first = all[0] || null;
  return {
    all,
    soon: near,
    first,
    // 近幾年沒有，才需要「等到哪一年」
    waitUntil: near.length ? null : first,
    fallback: first ? null : work.find((y) => y.mode === 'go') || null,
    passed: skip && !skip.old && (skip.promo || (!first && skip.mode === 'go')) ? skip : null,
    span: timeline.length,
    soonYears: Math.min(soon, work.length),
    workYears: work.length,
    // 看有沒有 60 歲以後的年份：跳過今年時 work 也少一年，不能用 work.length < timeline.length 判斷
    untilOld: timeline.some((y) => y.old),
  };
}

/**
 * 升官年的短句（大人的老師總評用，前面有「升官年」標籤）：使用者要的是「哪一年、沒有就要等到哪一年」，
 * 工作運卡收進「看推算過程」之後（V2 U7），這一句不能跟著收。
 * 只講年份，不寫正官年、七殺年（術語在工作運卡）；總評看得到的字（seen）已經講過要動挑哪一年，就不再報一次年份。
 * @param promo promotionOutlook 的結果
 * @param {{birthYear:number, seen?:string[]}} o seen：總評看得到的句子（斷語、三行結論、叮嚀）
 */
export function promoShort(promo, { birthYear, seen = [] } = {}) {
  if (!promo.span) return '';
  const ya = (y) => yearAge(y.year, birthYear);
  const before60 = `${OLD_AGE} 歲前`;
  const near = promo.untilOld && promo.workYears <= promo.soonYears ? before60 : `近 ${promo.soonYears} 年`;
  const whole = promo.untilOld ? before60 : `未來 ${promo.span} 年`;
  const soon = promo.soon.map(ya).join('、');
  // 今年就是升官年、流年快過完了：先講今年這個到什麼時候，再講下一個
  if (promo.passed && promo.passed.promo) {
    const next = soon ? `接下來是 ${soon}` : promo.waitUntil ? `下一個要等到 ${ya(promo.waitUntil)}` : `${whole}沒有下一個`;
    return `${ya(promo.passed)}就是，到隔年 2 月初為止；${next}。`;
  }
  if (soon) return `${near}就有：${soon}。`;
  if (promo.waitUntil) return `${near}沒有，要等到 ${ya(promo.waitUntil)}。`;
  if (!promo.fallback) return `${whole}沒有：以累積實力、守住位子為主。`;
  const y = ya(promo.fallback);
  const named = seen.filter((t) => t.includes(y));
  if (!named.length) return `${whole}沒有；要動就挑 ${y}。`;
  // 總評已經點名那一年：寫「好時機」的照樣指過去；用別的字講的（留在原職的人寫「衝的年份」）不再提，免得對不上
  return `${whole}沒有${named.some((t) => t.includes('好時機')) ? '；要動就挑好時機那一年' : ''}。`;
}
