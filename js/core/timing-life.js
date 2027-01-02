// 吉時表、近期提醒、偏財、流日數照年紀講（看孩子、長輩時）。純函式，可在 Node 測試（tests/timing-life.test.js）。
//
// 為什麼（2026-12-18 第十二輪）：第十輪、第十一輪把「老師說今天」「老師說這段期間」換成孩子、長輩的講法，
// 打開「看推算過程」卻還是大人的話：6 歲的小寶（虛構）吉時表寫「適合談錢、求財、開張、簽約」，近期重點寫
// 「對你是「偏財」月：…投資理財記得設停損」「滿月落在天秤座（你的第 6 宮：工作、健康）」，偏財卡寫「把力氣放在本業與正財上」；
// 81 歲的阿嬤（虛構）也是「本業與正財」「伴侶、合作」。
//
// 為什麼另開一個檔：timing.js、windfall.js 第一次打開 App 就要下載（首次開啟有預算），
// 換講法的字放在這個動態載入的檔，運勢只多一行呼叫。
// 只改講法、不改判斷：吉凶、時段、日期、分數全部照原本算出來的，換的是原句裡「這個年紀不做的事」。
// 年紀用 age.js 的 lifeAt（未滿 18 歲 young、60 歲以上 old）；近期提醒每一則照那一則的年份算（跨年就換）。
// 原句（timing.js 的 TIME_LABEL、HOUSE_THEME、行星主題，windfall.js 的 DAY_NUMBER_TEXT）一改，
// tests/timing-life.test.js 會抓到這裡對不上。

import { lifeAt, NATAL_WEALTH_OLD, withTot, isKid } from './age.js';
import { SHISHEN_TEXT } from './bazi.js';
import { HOUSE_THEME, hourSummary } from './timing.js';
import { DAY_NUMBER_TEXT } from './windfall.js';

// 吉時的事：農民曆的「宜」換成這個年紀會做的事，null＝這個年紀不做（拿掉）。沒列的照原句。
// 第十輪先用在「老師說今天」（today-story.js），這裡搬過來讓吉時表、好時段跟老師說用同一份
export const ACT_LIFE = withTot({
  tot: new Map([['見重要的人（面試、客戶、主管）', '見長輩'], ['報到、面試', null], ['整理臥室', '整理孩子的房間']]),
  young: new Map([
    ['談錢、求財', null], ['開張、簽約', null], ['交易、買賣', null], ['見重要的人（面試、客戶、主管）', '見老師、長輩'], ['報到、面試', '報到'],
    ['出門、出差', '出門'], ['談感情、婚事', null], ['約會、提親', null], ['裝修', null], ['動工', null], ['整理臥室', '整理房間'],
    ['求子', null], ['招募新人', null], ['進貨、盤點', null], ['處理糾紛', null],
  ]),
  old: new Map([
    ['談錢、求財', '處理錢的事'], ['開張、簽約', '簽約'], ['見重要的人（面試、客戶、主管）', '見重要的人、拜訪親友'], ['報到、面試', null], ['出門、出差', '出門'],
    ['談感情、婚事', '辦喜事'], ['約會、提親', null], ['求子', null], ['招募新人', null], ['進貨、盤點', null],
  ]),
});
// 財運：孩子不講（零用錢不是偏財，「本業與正財」「博弈、借貸」都不是孩子的事，彩券也不能買）；
// 長輩換掉「副業、投資機會」「本業與正財」，等級和好壞不變
export const WINDFALL_OLD = new Map([
  ['偏財旺', '機會比較多的一天，有小收穫就收下；錢的事照樣量力而為，不碰不熟的投資。'],
  ['平穩', '偏財普通，錢放在穩的地方就好。'],
]);
// 偏財的依據（windfall.js 的 SHISHEN_LINE、WEAK_LINE、natalWealth）也是上班族的講法：第十四輪起長輩一起換，
// 十神、分數、等級不變。以前看 64 歲的媽媽（虛構）寫「意外之財、投資與副業的機會變多」，81 歲的阿嬤寫「先顧好本業」
// 「合作的帳要算清楚」，兩人都寫「主要還是靠正職與累積」。偏財那一句和流月的長輩版（SHISHEN_LIFE.old）同一個講法。
// 本命那一句（八字本命）和綜合解讀的財運區共用 age.js 的 NATAL_WEALTH_OLD（第十五輪搬過去）
const WINDFALL_PARTS_OLD = [
  ['意外之財、投資與副業的機會變多', '意外之財的機會變多，來得快也去得快；不熟的投資、借貸不碰'],
  ['正規收入與穩健理財有利', '固定收入與穩健理財有利'],
  ['先顧好本業，別一次扛太多', '先顧好身體和日常開銷，別一次扛太多'],
  ['靠才華、人緣與口碑帶來收入', '才華、人緣與口碑帶來好處'],
  ['容易衝動花錢、借錢或合夥出問題', '容易衝動花錢，留意被借錢、被推銷'],
  ['借錢、合夥仍要小心', '借錢、作保仍要小心'],
  ['合作的帳要算清楚', '借錢、分攤的帳要算清楚'],
  ...NATAL_WEALTH_OLD,
];
// 近期的日子：換掉簽約、合約、醫美、閃婚、結束一份工作這類講法；沒列的（日食、生日、上學以後的火星逆行…）照原句
export const SOON_LIFE = withTot({
  tot: new Map([
    ['水星逆行', '溝通、交通、3C 容易出狀況：外出的東西多檢查一次，出門早一點。'],
    ['金星逆行', '花錢、相處容易反覆：想買的玩具先等一等，鬧脾氣先安撫。'],
    ['火星逆行', '容易急躁、碰撞：行程排鬆一點，爬高、奔跑時大人多看著。'],
    ['月食', '占星上象徵情緒浮上檯面：作息照平常，多抱一抱。'],
  ]),
  young: new Map([
    ['clash', '出遠門、新的安排能緩就緩'],
    ['水星逆行', '溝通、交通、3C 容易出狀況：作業和要帶的東西多檢查，說話多一分耐心。'],
    ['金星逆行', '花錢、交朋友容易反覆：想買的東西先等一等，和朋友有誤會先說開。'],
    ['月食', '占星上象徵情緒浮上檯面，適合整理、放下，有心事先說出來。'],
  ]),
  old: new Map([
    ['clash', '出遠門、辦大事能緩就緩'],
    ['金星逆行', '花錢容易反覆，防舊人舊物回頭擾亂；大筆消費先緩一緩。'],
    ['月食', '占星上象徵情緒與關係浮上檯面，適合整理、放下，不急著做決定。'],
  ]),
});
// 以太陽星座起算的宮位管的事（timing.js 的 HOUSE_THEME）：孩子沒有伴侶、事業、子女，長輩不談戀愛、不進修；沒列的照原句。
// 孩子的 10 宮和行運（natal-transits.js 的 AREA_LIFE）同一套「學業、表現」
const HOUSE_LIFE = withTot({
  tot: { 2: '喜好、自己的東西', 5: '玩樂、唱歌塗鴉', 6: '作息、健康', 7: '玩伴', 9: '出遊、學新東西', 10: '學習、表現' },
  young: { 2: '零用錢、喜好', 5: '玩樂、創作、才藝', 6: '功課、健康', 7: '好朋友、分組合作', 8: '家人的支持、內心感受', 9: '遠行、學習、信念', 10: '學業、表現' },
  old: { 5: '興趣、創作、子孫', 6: '日常作息、健康', 7: '另一半、親友往來', 9: '遠行、學習、信念', 10: '名聲、生活重心' },
});
/** 某一宮管的事照年紀講（近期提醒和太陽回歸盤共用）；大人、沒列的宮照 timing.js 的 HOUSE_THEME */
export const houseThemeOf = (n, life = 'work') => (HOUSE_LIFE[life] && HOUSE_LIFE[life][n]) || HOUSE_THEME[n];
// 行星管的事（timing.js 換星座那一則的開頭「金星管…」）：原句 → 孩子版
const PLANET_LIFE = withTot({
  young: [['感情、人緣、美感與花錢', '人緣、喜好、美感與零用錢'], ['溝通、學習、文件與交通', '溝通、學習與交通']],
  tot: [['感情、人緣、美感與花錢', '人緣與喜好'], ['溝通、學習、文件與交通', '學說話、學習與交通']],
});
// 流月、換大運的十神（bazi.js 的 SHISHEN_TEXT 是大人版：「投資理財記得設停損」「升遷」）。
// 和人生時間軸流年細節同一套（lifeline-texts.js 的 SHISHEN_TEXT_LIFE，一字不差，測試比對）；lifeline-texts.js 有 25KB，運勢不載它
const SHISHEN_LIFE = withTot({
  tot: {
    比肩: '玩伴的影響變大，適合一起玩；各有主見，玩具多準備幾樣。',
    劫財: '好勝心強，和兄弟姊妹、玩伴容易搶東西、爭寵；東西分清楚，輪流玩。',
    食神: '心情輕鬆，愛玩、愛唱歌塗鴉；睡覺照時間，別玩過頭。',
    傷官: '意見多、想表現，愛唱反調；大人先聽完，再說不行的原因。',
    偏財: '出門和新鮮事變多，人緣好；什麼都想摸、想試，大人跟在旁邊看著。',
    正財: '照平常的作息一步步來，適合養成好習慣。',
    七殺: '活動力大、累得快，碰撞也多；家裡的邊角、插座先包好，出門牽好。',
    正官: '適合立規矩、固定作息，大人講法一致最有效。',
    偏印: '想像力豐富、愛自己玩，適合學新東西；多抱、多陪著說話。',
    正印: '長輩疼、照顧的人用心，適合多念故事、教新東西。',
  },
  young: {
    比肩: '同學、朋友的影響變大，適合一起做事，但各有主見，分工先講清楚。',
    劫財: '好勝心強，和同學、兄弟姊妹容易比較、競爭；零用錢容易亂花。',
    食神: '心情輕鬆，學才藝、做作品的運氣不錯；玩心重，功課別拖。',
    傷官: '想表現、點子多，有利創作和上台；說話比較直，面對老師和規定時多留一分餘地。',
    偏財: '興趣和活動變多，人緣好；什麼都想試，挑一兩樣專心學。',
    正財: '踏實、按部就班，照進度一步步來，適合打好基本功。',
    七殺: '功課和要求變重，撐過去能力就上一層；注意安全，壓力大時要有人陪。',
    正官: '考試、比賽、當幹部的機會多，守規矩、按部就班最順。',
    偏印: '想像力豐富、愛鑽研，適合學新東西；留意想太多或孤單感。',
    正印: '老師、長輩緣好，學習運佳，適合考試、檢定與照顧身心。',
  },
  old: {
    比肩: '親友之間的來往變多，各有主見，借錢、分攤的事先講清楚。',
    劫財: '人情往來和開銷變多，留意被借錢、被推銷，大筆的錢先和家人商量。',
    偏財: '人緣好、活動多，意外之財來得快也去得快；不熟的投資、借貸不碰。',
    正財: '收入和積蓄穩，適合整理財務、預先規劃。',
    七殺: '要處理的事變多，量力而為；留意健康與出門安全。',
    正官: '在家裡、社區被倚重，受人敬重；按部就班最順。',
    偏印: '想法多、想靜下來，適合學新東西、讀書；留意想太多或孤單感。',
    正印: '有人照顧、幫忙，適合學新東西、照顧身心。',
  },
});
// 吉時表裡和日支相合的時辰（timing.js hourGuide 加在建議後面的那一句）：孩子換講法，長輩照原句
export const HOUR_HARMONY = '這個時辰和你的日支相合，談事情更順。';
const HOUR_HARMONY_LIFE = withTot({ young: '這個時辰和你的日支相合，跟人相處比較順。' });
// 擇日工具（運勢「挑日子」）的選項照年紀給（第十三輪）。id 和計分照 choose-days.js 的 ACTIVITIES，只換列哪些、叫什麼：
// 6 歲的小寶（虛構）以前第一個選項是「求財、投資理財」，後面還有簽約開業、面試、約會告白、訂婚結婚。
// 孩子只列孩子會做、或大人幫孩子挑日子的事；長輩拿掉面試、約會（和吉時表的 ACT_LIFE 一樣），上班族的講法換掉；沒寫名稱的照原名
const CHOOSE_LIFE = withTot({
  // 學齡前不列看醫生、健檢：不舒服就去、預防針照時間打，不等好日子
  tot: [['travel', '出遊、遠行'], ['meet', '拜訪親友'], ['beauty', '剪頭髮'], ['study', '第一天上學、換人照顧'], ['move'], ['pray']],
  young: [['study', '考試、入學、學才藝'], ['travel', '出遊、遠行'], ['meet', '見朋友、拜訪親友'], ['beauty', '剪頭髮'], ['health'], ['move'], ['pray']],
  old: [['money', '處理錢的事、理財'], ['deal', '簽約、辦手續'], ['meet'], ['wedding'], ['move'], ['travel', '出遊、旅行'], ['study', '上課、學新東西'], ['health'], ['renovate'], ['beauty'], ['pray']],
});
// 日子改不了怎麼辦（choose-days.js 的 FIXED_DATE_FIX）：孩子沒有簽名、開幕、遞件，要準備的是書包和要帶的東西；長輩不開幕；
// 學齡前是大人帶著出門：「給自己一個「我準備好了」的儀式」改成大人替孩子穿、跟孩子說
const FIX_LIFE = withTot({
  tot: [
    ['（簽名、出發、開幕、遞件）', '（出發、報到、搬進去）'],
    ['文件再看一次、行程多留時間、身體睡飽', '要帶的東西前一晚準備好、行程多留時間、讓孩子睡飽'],
    ['穿喜用色，給自己一個「我準備好了」的儀式', '幫孩子穿喜用色的衣服，抱一抱、說一聲「我們出發了」'],
  ],
  young: [['（簽名、出發、開幕、遞件）', '（出發、報到、搬進去）'], ['文件再看一次、行程多留時間、身體睡飽', '要帶的東西前一晚準備好、行程多留時間、睡飽']],
  old: [['（簽名、出發、開幕、遞件）', '（簽名、出發、辦手續）']],
});
const swap = (text, pairs) => pairs.reduce((t, [from, to]) => t.split(from).join(to), text);

/** 農民曆的「宜」換成這個年紀會做的事（拿掉不做的、去重）；上班年紀原樣 */
export function actsFor(friendly, life) {
  const map = ACT_LIFE[life];
  if (!map) return friendly;
  return [...new Set(friendly.map((a) => (map.has(a) ? map.get(a) : a)).filter(Boolean))];
}

/**
 * 吉時表每個時段的「適合做什麼」照年紀換（吉凶、沖不沖、時間不變）。宜的事全是這個年紀不做的，
 * 照吉時沒有宜的事那一句講（hourGuide 原本就有），好時段也不挑它（和老師說今天一樣）。
 * 和日支相合的時辰後面那一句也照年紀換（沒有宜的事的吉時也會有這一句）。上班年紀回原陣列
 */
export function hoursFor(hours, life) {
  if (!ACT_LIFE[life] || !hours) return hours;
  const harmony = HOUR_HARMONY_LIFE[life];
  return hours.map((x) => {
    let { advice, friendly } = x;
    if (friendly.length) {
      const next = actsFor(friendly, life);
      const ok = `適合${friendly.join('、')}。`;
      const low = `黑道時段，宜低調；若要做，以${friendly[0]}這類事較適合。`;
      if (advice.startsWith(ok)) advice = (next.length ? `適合${next.join('、')}。` : '吉時，適合處理重要的事。') + advice.slice(ok.length);
      else if (advice.startsWith(low)) advice = (next.length ? `黑道時段，宜低調；若要做，以${next[0]}這類事較適合。` : '黑道時段，宜低調、處理例行事務。') + advice.slice(low.length);
      friendly = next;
    }
    if (harmony) advice = swap(advice, [[HOUR_HARMONY, harmony]]);
    return advice === x.advice && friendly === x.friendly ? x : { ...x, friendly, advice };
  });
}

/**
 * 擇日工具的選項（timing.js 的 ACTIVITIES）照年紀給：孩子只列孩子的事，長輩拿掉面試、約會。
 * 回傳的每一項還是原本的 id 和計分設定（chooseDays 照算），只換 label；上班年紀回原陣列
 */
export function activitiesFor(acts, life) {
  const list = CHOOSE_LIFE[life];
  if (!list) return acts;
  return list.map(([id, label]) => {
    const a = acts.find((x) => x.id === id);
    return a && label ? { ...a, label } : a;
  }).filter(Boolean);
}

/** 日子改不了怎麼辦的步驟照年紀換講法（標題不變）；上班年紀回原物件 */
export function fixedDateFor(fix, life) {
  const pairs = FIX_LIFE[life];
  return pairs ? { ...fix, steps: fix.steps.map((t) => swap(t, pairs)) } : fix;
}

/** 一則近期提醒照那一則的年份的年紀換講法；沒換回原物件 */
function itemFor(x, life) {
  const soon = SOON_LIFE[life];
  if (!soon) return x;
  let { text } = x;
  const name = String(x.title).split('・')[0].replace(/中$/, '');
  if (x.kind === 'retro' && soon.has(name)) text = soon.get(name);
  else if (x.kind === 'eclipse' && name.startsWith('月')) text = soon.get('月食');
  else if (x.kind === 'clash') text = swap(text, [['重要決定與簽約能緩就緩', soon.get('clash')]]);
  else if (x.kind === 'moon' || x.kind === 'ingress') {
    const n = Number((/第 (\d+) 宮/.exec(text) || [])[1]);
    const house = HOUSE_LIFE[life][n];
    if (house) text = swap(text, [[HOUSE_THEME[n], house]]);
    if (x.kind === 'ingress' && PLANET_LIFE[life]) text = swap(text, PLANET_LIFE[life]);
  } else if (x.kind === 'month' || x.kind === 'dayun') {
    const ss = (/「(..)」/.exec(text) || [])[1];
    const words = SHISHEN_LIFE[life][ss];
    if (words) text = swap(text, [[SHISHEN_TEXT[ss], words]]);
  }
  return text === x.text ? x : { ...x, text };
}

/** 近期提醒（timing.upcoming）照年紀換講法：每一則看那一則的年份幾歲（12 月看到的 1 月提醒，跨年就照新的一歲講） */
export function itemsFor(items, birthYear) {
  if (!items) return items;
  return items.map((x) => itemFor(x, lifeAt(birthYear, x.date.y)));
}

/** 偏財：孩子不看（回 null，畫面不放偏財卡）；長輩的建議和依據換掉副業、本業、正職的講法；其他原樣（沒換到就回同一個物件） */
export function windfallFor(windfall, life) {
  if (!windfall || isKid(life)) return null;
  if (life !== 'old') return windfall;
  const advice = WINDFALL_OLD.get(windfall.level) || windfall.advice;
  const parts = windfall.parts.map((p) => {
    const text = swap(p.text, WINDFALL_PARTS_OLD);
    return text === p.text ? p : { ...p, text };
  });
  const same = advice === windfall.advice && parts.every((p, i) => p === windfall.parts[i]);
  return same ? windfall : { ...windfall, advice, parts };
}

/** 天生靠哪一種財（windfall.js natalWealth 的 lines）照年紀換：樂透老師卡的「為什麼」用 */
export const natalWealthText = (natal, life) => (life === 'old' ? swap(natal.lines.join(''), NATAL_WEALTH_OLD) : natal.lines.join(''));

// 生命靈數的流日數對孩子怎麼講（沒列的照原句）：8 原本是「財務與機會之日，適合處理錢的事」
const DAY_NUMBER_LIFE = withTot({
  young: { 8: '機會多的日子，適合把想做的事做好' },
  tot: {
    1: '新的開始，適合試新東西', 2: '適合和人一起玩', 5: '變化多的日子，作息照平常', 6: '和家人相處的日子',
    7: '適合安靜地玩、翻翻書', 8: '有收穫的日子，會的再做一次', 9: '收尾的日子，不急著開始新的安排',
  },
});
/** 流日數的一句話照年紀講（windfall.js 的 DAY_NUMBER_TEXT）：運勢的推算過程、交叉分析共用 */
export const dayNumberText = (n, life) => (DAY_NUMBER_LIFE[life] && DAY_NUMBER_LIFE[life][n]) || DAY_NUMBER_TEXT[n];

/**
 * 一天的資料一次換好（views/day-panel.js 只呼叫這一個）：吉時表、好時段與避開、偏財。
 * 老師卡（dailyMaster）和老師說今天（todayStory）也拿換過的：吉凶、時段一樣，換過的字再換一次不會變（測試有驗）
 * @param {{hours:object[], windfall:object|null, birth:{y:number}|null, date:{y:number,m:number,d:number}}} data
 */
export function dayForLife({ hours, windfall, birth, date }) {
  const life = lifeAt(birth ? birth.y : null, date.y);
  const hrs = hoursFor(hours, life);
  return { hours: hrs, hourLines: hourSummary(hrs), windfall: windfallFor(windfall, life) };
}
