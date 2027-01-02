// 各工具的「老師怎麼看」：流年、八字、紫微、生命靈數的老師卡文字（一天的在 today-master.js：運勢頁一打開就要下載，分開放才不用等這一包）。
// 畫面用 js/ui/master.js 的 masterCard 畫；這裡是純函式，可在 Node 測試（tests/master-texts.test.js）。
//
// 口吻（2026-12-12 使用者：「所有老師說的事情，我要像真的算命老師還有命理老師說的口吻一樣，要專業還有明確簡單」，
// 規範在 docs/specs/teacher-voice.md，lintMaster 和文案稽核共用 scripts/copy-rules.mjs 的規則）：
// - 斷語直接斷，不用「老師看你的…：」開場；依據寫干支、十神、神煞、宮位、星曜，術語第一次出現就接白話。
// - 用「主、宜、忌、防、利、逢」下斷語，不用猜測語（可能、或許、比較容易…）：拿不準的寫條件，不寫也許。
// - 不講程式怎麼算（分數、算出來、加總…）：以前寫「把干支和八字對照、看有沒有沖到」，讀起來像說明書，不像老師。
// - 年份後面括號實歲：2030（42 歲），用 age.js，出生年用 bazi.birthYear；紫微大限講虛歲時標「虛歲」，兩種歲數不混用。
//   沒給出生年（舊的呼叫端、只有星座的人）就只寫年份，不猜歲數。
// - 改字時照算出來的寫：哪個等級、哪一年、挑哪幾點不順手換掉；判斷不對就去改計算（規範最後一節），不要只把話講圓。
//   明確是斷得清楚、做法具體，不是把機率說成必然。
//
// 結構（2026-11-29 使用者回饋「感覺在唸標題，反而還要看依據裡面才會講」定下來的）：
// - 重點（points）逐點講：結論 → 為什麼（這個人盤面上的具體證據）→ 怎麼做（命令句，最多兩件事）；
//   why 只留「怎麼看出來的」細節，不和重點重複（tests/helpers/copy-lint.js 會抓）。
// - 化解（remedies）只放重點裡沒講到的步驟；民俗做法（安太歲、六合生肖、喜用色與方位）標明是民俗，排在實際做法後面。
// - 不寫宿命、恐嚇或打包票的字（tests/wording.test.js 會檢查）。

import { SHENGXIAO, ZHI } from './calendar.js';
import { who, liuheAnimal, boostFor } from './today-master.js';
import { yearAge, yearsAge, spanAge, ageAt, OLD_WORK, withTot, isKid } from './age.js';
import { pickTop } from './master-pick.js';
import { callOf, youTo } from './you-name.js';
import { natalSpan, decadeSpan, yearSpan, monthSpan, withSpan, calendarYear, YEAR_RULE } from './span.js';
import { GAP_BAZI } from './data-gap.js';
import { isGood, isBad } from './levels.js';
import { YS_METHOD } from './bazi.js';

const beforeColon = (t) => { const i = t.indexOf('：'); return i >= 0 ? t.slice(0, i) : t; };
const afterColon = (t) => { const i = t.indexOf('：'); return i >= 0 ? t.slice(i + 1) : t; };
const mod = (a, n) => ((a % n) + n) % n;
const GAN = '甲乙丙丁戊己庚辛壬癸';
/** 那一年的生肖（以地支算：2020 庚子＝鼠） */
const animalOfYear = (y) => SHENGXIAO[mod(y - 4, 12)];
/** 那一年的干支（2026＝丙午）。只用在以立春年傳進來的年份（人生時間軸），國曆年頭還沒過立春時才不會差一年 */
const yearGz = (y) => GAN[mod(y - 4, 10)] + ZHI[mod(y - 4, 12)];
/**
 * 「2026（36 歲）丙午年」：括號歲數要緊接在年份後面（lint 的 yearsWithoutAge 只認這種位置，
 * 「2030 庚戌年（42 歲）」這種把歲數放在干支後面的寫法會被當成沒寫歲數）；不知道出生年時是「2026 丙午年」。
 */
function yearWithGz(y, birthYear) {
  const ya = yearAge(y, birthYear);
  return `${ya}${ya.endsWith('）') ? '' : ' '}${yearGz(y)}年`;
}
/** 句子裡的年份：「2028 年（38 歲）起」，沒有出生年時「2028 年起」 */
const yearIn = (y, birthYear) => yearAge(y, birthYear, ' 年');
/** 兩個地支照十二支的順序念（「子午相沖」，不念「午子相沖」） */
const pairOf = (a, b) => [a, b].sort((x, y) => ZHI.indexOf(x) - ZHI.indexOf(y)).join('');

// ── 犯太歲：每一種的白話與化解（以前只有一句「可依習俗安太歲」）
// plain：「太歲名：主什麼」，結論寫成「今年沖太歲，主環境變動…」
export const TAISUI_FIX = {
  值太歲: { plain: '值太歲：本命年主變動、心情起伏', steps: ['大事（換工作、買房、結婚）照樣能做，先準備、多問人，不衝動拍板。', '每個月留一個晚上給自己，把心情整理好。'] },
  沖太歲: { plain: '沖太歲：主環境變動（搬家、換工作、人事調動）', steps: ['與其被動地變，不如主動規劃：今年先整理、準備，自己決定怎麼變。', '開車、運動、出遠門注意安全。'] },
  刑太歲: { plain: '刑太歲：防口舌、合約糾紛和小傷', steps: ['合約看清楚，不作保、不簽看不懂的東西。', '說話留餘地，不在網路上和人吵；定期健檢。'] },
  害太歲: { plain: '害太歲：防誤會、防小人扯後腿', steps: ['重要的事留紀錄（Email、訊息），口頭答應的事再用文字確認。', '少說別人閒話，人際上多付出一點。'] },
  破太歲: { plain: '破太歲：防計畫被打亂、防破財', steps: ['時間和預算各多留兩成緩衝。', '不借錢給人，大額消費緩一緩。'] },
};
/**
 * 犯太歲的孩子版（未滿 18 歲）、長輩版（六十歲以上）：主什麼、怎麼做照年紀講，沒寫的照大人版。
 * 2026-12-17 人生時間軸看六歲的小寶（虛構）：「大事（換工作、買房、結婚）照樣能做」「合約看清楚，不作保」。
 */
const TAISUI_FIX_LIFE = withTot({
  // 學齡前（2027-01-02）：做的人是照顧的大人；孩子自己做不到「先跟家人說」「把東西收好」
  tot: {
    值太歲: { plain: '值太歲：本命年主變動、心情起伏', steps: ['新環境照樣能去：先帶去看過、玩過，再慢慢加時間。', '心情起伏時多抱、多陪，作息照平常。'] },
    沖太歲: { plain: '沖太歲：主環境變動（搬家、換人照顧、家裡的變化）', steps: ['有變動先帶孩子熟悉、給時間適應，家人多陪伴。', '過馬路抱好、牽好，坐車坐安全座椅。'] },
    刑太歲: { plain: '刑太歲：防吵鬧、摩擦和小傷', steps: ['和玩伴吵起來先抱開、安撫好，再慢慢說。', '家裡的桌角、插座包好，玩的時候大人在旁邊看著。'] },
    害太歲: { plain: '害太歲：防誤會、防說好的事被拖延', steps: ['換人照顧時，把作息和要注意的事寫下來。', '大人之間的安排先講清楚，不讓孩子夾在中間。'] },
    破太歲: { plain: '破太歲：防計畫被打亂、防東西弄丟', steps: ['行程多留時間，帶一套備用的衣服。', '外出要帶的東西列清單，玩具寫上名字。'] },
  },
  young: {
    值太歲: { plain: '值太歲：本命年主變動、心情起伏', steps: ['新環境、新挑戰照樣能去，先準備、多和家人商量。', '心情起伏時有人陪著聊，作息顧好。'] },
    沖太歲: { plain: '沖太歲：主環境變動（搬家、轉學、家裡的變化）', steps: ['有變動先說清楚、給時間適應，家人多陪伴。', '上下學、運動、出遠門注意安全。'] },
    刑太歲: { plain: '刑太歲：防口角、摩擦和小傷', steps: ['和同學有摩擦先跟家人或老師說，不在網路上和人吵。', '運動、玩耍注意安全，定期健檢。'] },
    害太歲: { plain: '害太歲：防誤會、防被說閒話', steps: ['答應的事、交代的事講清楚，有委屈先跟家人說。', '少說別人閒話，對朋友多付出一點。'] },
    破太歲: { plain: '破太歲：防計畫被打亂、防東西弄丟', steps: ['時間多留緩衝，功課、考試早點準備。', '零用錢有計畫地花，自己的東西收好。'] },
  },
  old: {
    值太歲: { plain: '值太歲：本命年主變動、心情起伏', steps: ['大事（搬家、大筆花費）照樣能做，先準備、多和家人商量，不衝動拍板。', '每個月留時間和親友聚聚，把心情照顧好。'] },
    沖太歲: { plain: '沖太歲：主環境變動（搬家、家裡的變化）', steps: ['與其被動地變，不如主動規劃：今年先整理、準備，自己決定怎麼變。', '出門、上下樓梯、開車注意安全。'] },
    刑太歲: { plain: '刑太歲：防口舌、文件糾紛和小傷', steps: ['文件看清楚，不作保、不簽看不懂的東西。', '說話留餘地，不在網路上和人吵；定期健檢。'] },
    害太歲: { plain: '害太歲：防誤會、防小人扯後腿', steps: ['重要的事留紀錄（訊息、紙本），口頭答應的事再寫下來確認。', '少說別人閒話，留意詐騙電話。'] },
  },
});
/** 那一種太歲照年紀怎麼講 */
const taisuiFix = (t, life) => (TAISUI_FIX_LIFE[life] && TAISUI_FIX_LIFE[life][t]) || TAISUI_FIX[t];
/** 那一年的太歲和你的生肖是什麼關係：mine＝你的生肖地支，sui＝太歲（流年地支）；不知道你的地支時講生肖 */
const TAISUI_REL = {
  值太歲: (mine, sui) => `生肖和太歲同為${sui}，叫值太歲（也就是本命年）`,
  沖太歲: (mine, sui) => `${mine ? pairOf(mine, sui) : '兩個生肖'}正面相沖（沖：兩個地支站在正對面互相衝撞），叫沖太歲`,
  刑太歲: (mine, sui) => `${mine ? pairOf(mine, sui) : '兩個生肖'}相刑（主糾紛、小傷），叫刑太歲`,
  害太歲: (mine, sui) => `${mine ? pairOf(mine, sui) : '兩個生肖'}相害（主誤會、小人），叫害太歲`,
  破太歲: (mine, sui) => `${mine ? pairOf(mine, sui) : '兩個生肖'}相破（主計畫被打亂），叫破太歲`,
};
// 等級照人生時間軸算好的，不重算；為什麼是這個等級（八字、紫微各怎麼看）由呼叫的人傳進來（levels.js 的 whyOf）
const YEAR_LEVEL = {
  順: { tone: 'good', claim: '今年運勢順，宜主動爭取', so: '換跑道、談加薪、進修，排在今年。' },
  偏順: { tone: 'good', claim: '今年偏順，宜主動爭取', so: '換跑道、談加薪、進修，排在今年。' },
  平: { tone: 'info', claim: '今年平穩，宜打基礎', so: '照自己的節奏走，把下一個好年要用的本事先練好。' },
  偏守: { tone: 'bad', claim: '今年變動、壓力多，宜守成', so: '守成為主：借貸、作保、衝動投資都避開。' },
  守: { tone: 'bad', claim: '今年多重壓力疊加，宜守成', so: '守成為主：借貸、作保、衝動投資都避開。' },
};
// 今年等級的孩子版、長輩版（等級照人生時間軸算好的，只換結論和做法）：六歲的小寶（虛構）以前寫「換跑道、談加薪、進修，排在今年」
const YEAR_LEVEL_LIFE = withTot({
  tot: {
    順: { claim: '今年運勢順，宜多嘗試', so: '想教的新東西、想帶去的地方，排在今年。' },
    偏順: { claim: '今年偏順，宜多嘗試', so: '想教的新東西、想帶去的地方，排在今年。' },
    平: { claim: '今年平穩，宜照平常的作息', so: '作息固定，新的東西一樣一樣學。' },
    偏守: { claim: '今年變動、壓力多，宜求穩', so: '作息顧好、注意安全，搬家、換人照顧這類大變動先緩一緩。' },
    守: { claim: '今年多重壓力疊加，宜求穩', so: '作息顧好、注意安全，搬家、換人照顧這類大變動先緩一緩。' },
  },
  young: {
    順: { claim: '今年運勢順，宜主動嘗試', so: '學才藝、參加比賽、交新朋友，排在今年。' },
    偏順: { claim: '今年偏順，宜主動嘗試', so: '學才藝、參加比賽、交新朋友，排在今年。' },
    偏守: { claim: '今年變動、壓力多，宜求穩', so: '作息顧好、注意安全，搬家、轉學這類大事先緩一緩。' },
    守: { claim: '今年多重壓力疊加，宜求穩', so: '作息顧好、注意安全，搬家、轉學這類大事先緩一緩。' },
  },
  old: {
    順: { claim: '今年運勢順，宜做想做的事', so: '出門走走、學新東西、和親友聚聚，排在今年。' },
    偏順: { claim: '今年偏順，宜做想做的事', so: '出門走走、學新東西、和親友聚聚，排在今年。' },
    平: { claim: '今年平穩，宜照自己的節奏', so: '照自己的節奏過日子，作息和身體顧好。' },
    偏守: { so: '守成為主：大筆的錢不借人、不作保，留意詐騙。' },
    守: { so: '守成為主：大筆的錢不借人、不作保，留意詐騙。' },
  },
});
// 平的另一種：順的、要守的都有（八字和紫微說相反，或同一家裡好壞都有）。寫成「平穩」會讓人以為今年沒事
const YEAR_BOTH = withTot({
  work: { tone: 'info', claim: '今年好壞都有，宜挑著做', so: '順的事照做；借貸、作保、大筆投資先緩。', verdict: '順的事照做，沒把握的先試一小步。' },
  tot: { tone: 'info', claim: '今年好壞都有，宜挑著做', so: '順的事照做；搬家、換人照顧這類大變動先緩一緩。', verdict: '順的事照做，沒把握的先放一放。' },
  young: { tone: 'info', claim: '今年好壞都有，宜挑著做', so: '順的事照做；搬家、轉學這類大事先和家人商量。', verdict: '順的事照做，沒把握的先跟家人商量。' },
  old: { tone: 'info', claim: '今年好壞都有，宜挑著做', so: '順的事照做；大筆的錢先和家人商量。', verdict: '順的事照做，沒把握的先和家人商量。' },
});
// 月份、年份、12 年一輪、化解、叮嚀的做法照年紀講（哪幾個月、哪幾年怎麼挑不變）
const YEAR_DO = withTot({
  work: {
    hardMonths: (span) => `重要的決定、簽約避開${span}；避不開就提早準備。`,
    goodMonths: '面試、簽約、提案、看房，排在這段。',
    goodYears: (span) => `換跑道、買房、創業這類大事，排在${span}。`,
    cycle: '那一年換工作、買房、結婚照樣能做：先準備、多問人，不衝動拍板。',
    remedy: ['健康檢查、保險先做好，把緩衝準備好。', '大決定前找一個信任的人聽聽意見，不一個人扛。'],
    calm: '今年穩穩走，把本事練好，機會來了接得住。',
    good: '的順風年：主動爭取，努力會有回報。', flat: '的平穩年：照自己的節奏走，打好基礎等下一個好年。', bad: '要用心的一年：提早準備、穩住不冒進，就能平安過。',
    goodEnd: '今年拼一下就有成果：想做的事別再拖。', bothEnd: '先挑一件做好：沒把握的先放著。', badEnd: '今年穩住就是贏：大事多準備、多問人，不一個人扛。',
    flatNext: (y, both) => `${y}起放手做：今年${both ? '一次做一件' : '穩穩走'}，不用急。`, badNext: (y) => `今年穩住就是贏，${y}起再放手做。`,
  },
  // 下一個好年、12 年一輪會排到 6 歲以後：那兩句不講只有學齡前才有的事
  tot: {
    hardMonths: (span) => `出遠門、搬家、換人照顧避開${span}；避不開就提早準備。`,
    goodMonths: '出遊、認識新環境、教新東西，排在這段。',
    goodYears: (span) => `學新東西、換新環境這類大事，排在${span}。`,
    cycle: '那一年照常生活：心情起伏時多陪伴，大的變動先和家人商量。',
    remedy: ['健兒門診、預防針照時間去，不舒服早點看醫生。', '有變動先帶孩子熟悉、給時間適應，家人多陪伴。'],
    calm: '今年把作息顧好、多陪著玩，本事會一樣一樣長出來。',
    good: '的順風年：學得快、人緣好，多帶著試。', flat: '的平穩年：作息固定，一天一天長大。', bad: '要用心的一年：家人多陪伴、多照應，就能平安過。',
    goodEnd: '今年多陪、多教，孩子的進步看得見。', bothEnd: '先把作息顧好：沒把握的安排先放著。', badEnd: '今年作息穩、身體好就是贏：新的安排一次只加一樣。',
    flatNext: (y, both) => `${y}起放手試：今年${both ? '一次教一樣' : '照平常過'}，不用急。`, badNext: (y) => `今年作息穩、身體好就是贏，${y}起再多安排新的事。`,
  },
  young: {
    hardMonths: (span) => `出遠門、搬家這類安排避開${span}；避不開就提早準備。`,
    goodMonths: '比賽、考試、才藝發表，排在這段。',
    goodYears: (span) => `升學、比賽、學新本事這類大事，排在${span}。`,
    cycle: '那一年照常上學、生活：心情起伏時多陪伴，大的變動先和家人商量。',
    remedy: ['健康檢查按時做，生病早點看醫生。', '有變動先說清楚、給時間適應，家人多陪伴。'],
    calm: '今年穩穩走，把本事練好，機會來了接得住。',
  },
  old: {
    hardMonths: (span) => `重要的決定、簽約避開${span}；避不開就提早準備。`,
    goodMonths: '出遊、聚會、辦重要的事，排在這段。',
    goodYears: (span) => `出遊、搬家、整理家裡這類大事，排在${span}。`,
    cycle: '那一年搬家、大筆花費照樣能做：先準備、多和家人商量，不衝動拍板。',
    remedy: ['健康檢查按時做，留一筆預備金當緩衝。', '大決定前找家人商量，不一個人扛。'],
    calm: '今年穩穩走，想做的事慢慢做，不用急。',
  },
});

/**
 * 一整年的化解（人生時間軸）。
 * @param {{name?:string, year:number, animal:string, zodiacZhi:string, taisui:string[], level:string, watchYears?:number[], goodYears?:number[],
 *   hardMonths?:string[], birthYear?:number|null, life?:string, ahead?:boolean, flat?:string|null, why?:string, ziwei?:boolean}} o year：月曆上的今年（人生時間軸的老師卡）；
 *   hardMonths、goodMonths：接下來 12 個流月裡最要守、最順的那幾段（levels.js 的 worstOf、bestOf，各最多兩段）；
 *   flat、why：平的原因、八字和紫微各怎麼看（人生時間軸那一年的同名欄位）；ziwei：有沒有紫微命盤（沒有就只講八字）；
 *   birthYear：國曆出生年（bazi.birthYear），有給才在年份後面括號實歲；life：今年的年紀（age.js 的 lifeAt），做法照年紀講；
 *   ahead：1 月到立春前（這一年的流年還沒開始），斷語在年份後面加「（2 月初立春起）」，和綜合解讀的「N 年重點」同一個寫法
 */
export function yearMaster({ name = '你', year, animal, zodiacZhi, taisui = [], level, watchYears = [], goodYears = [], hardMonths = [], goodMonths = [], birthYear = null, life = 'work', ahead = false, flat = 'calm', why = '', ziwei = false }) {
  const W = who(name);
  const ya = animalOfYear(year);
  const gz = yearGz(year);
  const yg = yearWithGz(year, birthYear);
  const yv = ahead ? `${yg}（2 月初立春起）` : yg;
  const both = level === '平' && flat && flat !== 'calm' ? YEAR_BOTH[life] || YEAR_BOTH.work : null;
  const L = both || { ...(YEAR_LEVEL[level] || YEAR_LEVEL.平), ...((YEAR_LEVEL_LIFE[life] && YEAR_LEVEL_LIFE[life][level]) || {}) };
  const by = ziwei ? '八字、紫微' : '八字';
  const D = { ...YEAR_DO.work, ...YEAR_DO[life] };
  // 今年整體的好壞就是斷語（順風年、平穩年、要用心的一年），三行結論不再列一次（inVerdict）；完整解讀照樣列
  const points = [{
    tone: L.tone, claim: L.claim, inVerdict: true,
    because: `${yg}看${W}的八字（干支喜忌、沖合、太歲）${ziwei ? '和紫微（流年四化）' : ''}${why ? `：${why}` : ''}。`,
    so: L.so,
  }];
  const remedies = [];
  const kinds = taisui.filter((t) => TAISUI_FIX[t]);
  const sui = gz[1];
  for (const t of kinds) {
    const fix = taisuiFix(t, life);
    points.push({ tone: 'bad', claim: `今年${fix.plain.replace('：', '，')}`, because: `今年${gz}，太歲在${sui}（屬${ya}）；${W}屬${animal}，${TAISUI_REL[t](zodiacZhi, sui)}。`, so: fix.steps.join('') });
  }
  if (!kinds.length && animal) {
    points.push({ tone: 'good', claim: '今年不犯太歲', because: `今年${gz}，太歲在${sui}（屬${ya}），和${W}的生肖（屬${animal}）不沖、不刑、不害、不破，也不是本命年。`, so: `不用特別安太歲，${life === 'tot' ? '照平常的作息過就好' : '照自己的計畫走'}。` });
  }
  if (kinds.length) {
    remedies.push({
      title: '民俗做法：安太歲',
      steps: [`農曆正月到廟裡安太歲，或在家裡擺屬${liuheAnimal(zodiacZhi)}的小擺件（和屬${animal}六合），取「合」來緩和。`, '紅色的貼身衣物、手鍊是常見的習俗，圖個安心。'],
      note: '民俗做法是提醒自己今年要穩；真正的化解是重點裡那些實際的做法。',
    });
  }
  if (isBad(level)) {
    remedies.push({ title: '化解：要守的年份', steps: D.remedy });
  }
  if (hardMonths.length) {
    const one = hardMonths.length === 1;
    // 流月是接下來 12 個月（人生時間軸的「接下來 12 個月」），會跨到明年，所以不寫「今年」
    points.push({
      ...monthSpan(hardMonths.join('、')),
      tone: 'bad', claim: `最要守：國曆 ${hardMonths.join('、')}`,
      because: `接下來 12 個流月（以節氣換月的每個月干支），${by}看${one ? '這個月' : '這兩個月'}最需要守。`,
      so: D.hardMonths(one ? '這段' : '這幾段'),
    });
  }
  // 最順的月份（口吻範本：講國曆幾月幾日到幾月幾日，比「下半年」具體）。和要小心的月份同一份流月等級
  if (goodMonths.length) {
    const one = goodMonths.length === 1;
    points.push({
      ...monthSpan(goodMonths.join('、')),
      tone: 'good', claim: `最順：國曆 ${goodMonths.join('、')}`,
      because: `接下來 12 個流月（以節氣換月的每個月干支），${by}看${one ? '這個月' : '這兩個月'}最順。`,
      so: D.goodMonths,
    });
  }
  if (goodYears.length) {
    const ys = [...goodYears].sort((a, b) => a - b);
    points.push({
      ...yearSpan(ys, { birthYear, rule: YEAR_RULE.bazi }),
      tone: 'good', claim: `運勢最旺：${yearsAge(ys, birthYear)}${Number.isInteger(birthYear) ? '' : ' 年'}`,
      because: `未來十年的流年裡，${ys.length === 1 ? '這一年' : '這幾年'}${by}看得最順。`,
      so: D.goodYears(ys.length === 1 ? '這一年' : '這幾年'),
    });
  }
  // 好記的規律（口吻範本）：沖太歲、值太歲每 12 年各輪到一次，講成「逢鼠年、馬年要多準備」，附下一次是哪一年
  const zi = ZHI.indexOf(zodiacZhi);
  if (zi >= 0 && animal) {
    const chong = ZHI[(zi + 6) % 12];
    const nextOf = (z) => { let y = year + 1; while (yearGz(y)[1] !== z) y += 1; return y; };
    points.push({
      ...yearSpan([nextOf(chong), nextOf(zodiacZhi)], { birthYear, rule: YEAR_RULE.bazi }),
      tone: 'info', claim: `每 12 年一輪：逢${SHENGXIAO[(zi + 6) % 12]}年、${animal}年要多準備`,
      because: `${W}屬${animal}（${zodiacZhi}）：逢${SHENGXIAO[(zi + 6) % 12]}年${pairOf(zodiacZhi, chong)}相沖，叫沖太歲；逢${animal}年是本命年，叫值太歲。下一次沖太歲是 ${yearIn(nextOf(chong), birthYear)}，下一次本命年是 ${yearIn(nextOf(zodiacZhi), birthYear)}。`,
      so: D.cycle,
    });
  }
  // 老師叮嚀：今年怎麼過、下一個好年在哪（口吻範本的收尾：壞的照講，叮嚀講什麼時候轉）。
  // 下一個好年常常也列在三行結論（「運勢最旺：2028（38 歲）…」）：叮嚀不再判一次「就是好年」「就轉順」，講那一年起怎麼做
  const nextGood = [...goodYears].filter((y) => y > year).sort((a, b) => a - b)[0];
  const closing = isGood(level)
    ? D.goodEnd
    : level === '平'
      ? (nextGood ? D.flatNext(yearIn(nextGood, birthYear), both) : both ? D.bothEnd : D.calm)
      : (nextGood ? D.badNext(yearIn(nextGood, birthYear)) : D.badEnd);
  const verdict = isGood(level)
    ? `${yv}是${W}${D.good}`
    : level === '平'
      ? both ? `${yv}${W === '你' ? '' : `，${W}`}好壞都有：${both.verdict}` : `${yv}是${W}${D.flat}`
      : `${yv}${kinds.length ? `${kinds.join('、')}，` : ''}是${W}${D.bad}`;
  return {
    badge: level,
    verdict,
    closing,
    points: withSpan(points.slice(0, 7), yearSpan([year], { birthYear, rule: YEAR_RULE.bazi })),
    why: [],
    remedies: remedies.slice(0, 4),
    boosts: [],
    combos: [
      { label: '開運佈置', why: '今年的太歲方、五黃方怎麼避、怎麼擺', go: ['destiny', { tool: 'fengshui' }] },
      { label: '挑日子', why: '大事挑順的日子辦', go: ['today', { focus: 'choose-day' }] },
    ],
    watchYears,
  };
}

// ── 八字：先讀盤（日主、強弱、喜用是哪一種十神、十神最多的是什麼、格局、大運），再講怎麼補
// 使用者回饋「看不懂、只是各別加起來」：以前斷語只講「最需要木」，沒有說木對你來說是什麼。
// 喜用五行換成它和日主的關係（印、比劫、食傷、財、官殺），就能講成白話：需要貴人、需要夥伴、需要舞台……
const GEN = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' }; // 相生：木生火……
const CTRL = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' }; // 相剋：木剋土……
/** 某個五行對日主是哪一類十神 */
export function roleOf(dmWx, wx) {
  if (wx === dmWx) return '比劫';
  if (GEN[wx] === dmWx) return '印';
  if (GEN[dmWx] === wx) return '食傷';
  if (CTRL[dmWx] === wx) return '財';
  return '官殺';
}
/** 反過來：這一類十神對日主是哪個五行 */
const WX_OF_ROLE = (dmWx, role) => ['木', '火', '土', '金', '水'].find((wx) => roleOf(dmWx, wx) === role);
/** 喜用是這一類十神時：需要的是什麼、怎麼走、做得到的事 */
export const ROLE_NEED = {
  印: { what: '貴人、學習和長輩的支持', how: '先充實自己、找到靠山，路越走越順', act: ['定期請教前輩或老師，遇到難題先問人。', '進修、考證照：學歷和專業是你的護身符。'] },
  比劫: { what: '朋友、夥伴和自信', how: '找夥伴一起做，不一個人硬撐', act: ['找志同道合的夥伴合作，或加入社群、同業公會。', '多運動、練體力：身體是你的本錢。'] },
  食傷: { what: '表達、才華和作品', how: '把本事亮出來，靠作品說話', act: ['經營一個展現才華的出口：寫作、做影片、教課、作品集。', '工作上主動提案、上台，讓人看見你的能力。'] },
  財: { what: '資源、金錢和實際成果', how: '把能力變現、務實累積', act: ['把專長變成收入：接案、副業或爭取績效獎金。', '訂好理財計畫，每月固定存、固定投資。'] },
  官殺: { what: '目標、規範和責任', how: '給自己明確的目標和制度，反而發揮得最好', act: ['替自己訂期限和目標，寫下來、找人監督。', '進制度清楚的組織，或爭取扛責任的位置。'] },
};
/**
 * 「怎麼補」的走法（how）和兩件做得到的事（act）照年紀換：看六歲的孩子不寫「接案、副業、每月固定投資」
 * 「進制度清楚的組織」，看八十一歲的阿嬤不寫「進修、考證照」「加入同業公會」（2026-12-17 用虛構的小寶、阿嬤重現）。
 * 需要的是什麼（what，斷語用）講的是命盤缺什麼，喜用哪個五行、是哪一種十神都照算；只有兩處講到那個年紀沒有的東西才換
 * （12/17 第九輪）：八十一歲的阿嬤「最需要「金」——貴人、學習和長輩的支持」（她已經沒有長輩），
 * 六歲的小寶「最需要「水」——資源、金錢和實際成果」（金錢不是六歲孩子要的）。
 * young＝未滿 18 歲、old＝六十歲以上（age.js 的 lifeAt）；上班年紀照 ROLE_NEED
 */
const ROLE_NEED_LIFE = withTot({
  tot: {
    印: { what: '長輩的疼愛、陪伴和學習', how: '有人抱、有人教，長得最好', act: ['每天固定一段念故事、說話的時間。', '照顧的人固定，要換人時多留幾天適應。'] },
    比劫: { what: '玩伴、手足和自信', how: '有伴一起玩，膽子就大', act: ['多約同齡的孩子一起玩，常去公園、親友家。', '每天留時間活動身體，大人在旁邊看著。'] },
    食傷: { what: '玩樂、表達和創作', how: '讓孩子多說、多唱、多動手', act: ['唱歌、塗鴉、玩積木都好，做出來先誇再教。', '孩子想表達時先等一下，不急著替孩子說。'] },
    財: { what: '固定的作息和看得到的成果', how: '每天固定做一點，進步看得到', act: ['玩完一起收玩具、幫忙拿東西，做到就誇。', '玩具夠玩就好，壓歲錢爸媽先存好。'] },
    官殺: { what: '規矩和固定的作息', how: '規矩清楚、作息固定，孩子最有安全感', act: ['吃飯、睡覺、出門的時間固定，每天照著走。', '規矩一次立一兩條，大人講法一致。'] },
  },
  young: {
    印: { how: '多學、多問，爸媽和老師是靠山', act: ['遇到不會的先問爸媽、老師，不要自己悶著。', '把書讀好、把一項才藝學紮實：學到的本事是你的護身符。'] },
    比劫: { how: '和朋友一起做，不一個人硬撐', act: ['多交朋友，參加社團、球隊，和同學一起完成一件事。', '多運動、練體力：身體是你的本錢。'] },
    食傷: { how: '把本事亮出來，靠作品說話', act: ['找一個展現才華的出口：畫畫、寫作、音樂、做手工都好。', '在學校多舉手發言、上台表演，讓人看見你的能力。'] },
    財: { what: '資源和看得到的成果', how: '學了就用、做出成果', act: ['學了就做出東西：作品、比賽、幫家裡做事都是成果。', '從小學管零用錢：記帳，先存一半再花。'] },
    官殺: { how: '給自己明確的目標和規矩，反而發揮得最好', act: ['替自己訂讀書計畫和期限，寫下來、請家人幫忙盯。', '在學校爭取當幹部、負責一件事，練習扛責任。'] },
  },
  old: {
    印: { what: '貴人、學習和家人的照顧', how: '多請教、多學新東西，日子越過越順', act: ['遇到不懂的事先問家人或信得過的人，不要自己硬撐。', '學一樣新東西：書法、樂器、用手機都好，腦筋越用越靈活。'] },
    比劫: { how: '多和朋友走動，不一個人悶著', act: ['多參加社區活動、老朋友的聚會，有伴一起做事。', '多運動、練體力：身體是你的本錢。'] },
    食傷: { how: '把拿手的分享出去，日子就有滋味', act: ['把拿手的手藝、經驗教給晚輩，或寫下來、錄下來。', '參加社團、當志工，多說出自己的想法。'] },
    財: { how: '把手邊的資源顧好、務實過日子', act: ['手邊的錢管好：大額支出先和家人商量，不借出、不作保。', '把累積的經驗用出來：幫忙家裡、當志工都是成果。'] },
    官殺: { how: '給自己固定的作息和目標，反而過得最好', act: ['替自己排好每天的作息：運動、散步、休息都定時。', '在家裡、社區負責一件事，讓日子有重心。'] },
  },
});
const needOf = (role, life) => ({ ...ROLE_NEED[role], ...((ROLE_NEED_LIFE[life] || {})[role] || {}) });
/** 十神最多的偏偏是忌神時，太多會變成什麼負擔（接在「主」後面） */
export const ROLE_TOO_MUCH = {
  印: '想太多、依賴別人、光學不做', 比劫: '朋友借錢、合夥糾紛、和人硬碰硬', 食傷: '話太多、太衝、得罪人',
  財: '為錢操勞、投資貪多', 官殺: '壓力太大、被管太多、責任扛不完',
};
/**
 * 孩子版的「太多主…」（未滿 18 歲，age.js 的 lifeAt）：看六歲小孩不寫「合夥糾紛、投資貪多、責任扛不完」
 * （12/15 展開「我需要的人」老師卡時抓到）。食傷（話太多、太衝）不分年紀；上班年紀、六十歲以上照上面那一句
 */
const ROLE_TOO_MUCH_LIFE = withTot({
  tot: {
    印: '太黏人、樣樣等大人做', 比劫: '愛爭、愛搶、和人硬碰硬', 食傷: '玩過頭、靜不下來、愛唱反調',
    財: '什麼都想要、心思分散', 官殺: '規矩太緊、管太多、放不開',
  },
  young: {
    印: '想太多、依賴大人、光學不做', 比劫: '朋友起鬨就跟、東西借來借去、和人硬碰硬',
    財: '什麼都想試、心思分散', 官殺: '壓力太大、被管太多、功課扛不完',
  },
});
export const tooMuchOf = (role, life = 'work') => (ROLE_TOO_MUCH_LIFE[life] && ROLE_TOO_MUCH_LIFE[life][role]) || ROLE_TOO_MUCH[role];
/** 太多時怎麼做（最多兩件事） */
const ROLE_TOO_MUCH_FIX = {
  印: '想到就先做一小步，學了就用，不要只想不做。',
  比劫: '不借錢、不作保；合夥前把錢和責任寫清楚。',
  食傷: '話說七分、批評留到隔天；先聽完別人的再表達。',
  財: '投資不貪多、只用閒錢；賺錢也要留休息的時間。',
  官殺: '把壓力拆小、學會說不，給自己固定的休息時間。',
};
// 孩子不講借錢作保、合夥、投資；六十歲以上不講「賺錢也要留休息的時間」。印、食傷、官殺的做法不分年紀
const ROLE_TOO_MUCH_FIX_LIFE = withTot({
  tot: {
    印: '會做的讓孩子自己做，大人等一下再幫忙。', 比劫: '玩具多準備幾樣、輪流玩，大人在旁邊看著。', 食傷: '睡前收心、作息固定；鬧脾氣先抱一抱，再慢慢說。',
    財: '玩具一次拿一兩樣，玩膩了再換。', 官殺: '規矩挑重要的講，每天留一段自由玩的時間。',
  },
  young: { 比劫: '東西借人先講好怎麼還；朋友起鬨時先停一下再決定。', 財: '一次專心做好一件事；零用錢先存再花。' },
  old: { 財: '大額的錢不借出、不碰沒把握的投資；花大錢前和家人商量。' },
});
const tooMuchFix = (role, life) => ((ROLE_TOO_MUCH_FIX_LIFE[life] || {})[role]) || ROLE_TOO_MUCH_FIX[role];
/** 每一類十神是什麼（白話，放在括號裡；以日主為主詞，看家人的盤時才不會寫成「你剋的」） */
const ROLE_GLOSS = {
  印: '生日主的五行，代表貴人、學習',
  比劫: '和日主同五行，代表朋友、夥伴',
  食傷: '日主生出來的五行，代表才華、表達',
  財: '日主剋的五行，代表錢和成果',
  官殺: '剋日主的五行，代表目標、規範和壓力',
};
// 十神最多的正好是喜用時「當成武器」的東西：和斷語的「最需要什麼」（ROLE_NEED.what）用不同的字，
// 斷語講需要什麼、這一點講手上已經有什麼（2026-12-15：印「長輩的支持」、食傷「才華和作品」兩邊同一串字）
const ROLE_ASSET = { 印: '學歷、證照和前輩的提攜', 比劫: '朋友和夥伴', 食傷: '一技之長和表達力', 財: '理財和務實的眼光', 官殺: '紀律和責任感' };
// 孩子還沒有學歷、證照，講讀書的底子，朋友講同學（「夥伴」是工作上的）；六十歲以上講累積的經驗（其餘不分年紀）
const ROLE_ASSET_LIFE = withTot({ young: { 印: '讀書的底子和長輩的提攜', 比劫: '朋友和同學', 財: '務實的眼光' }, old: { 印: '累積的經驗和身邊的貴人' } });
// 學齡前講大人怎麼順著養，不寫「當成主要的武器」
const ASSET_SO_TOT = {
  印: '這是天生的福氣：多念故事、多說話，學得最快。', 比劫: '多約玩伴、多和親友的孩子來往。', 食傷: '唱歌、跳舞、塗鴉多陪著玩，興趣從這裡長出來。',
  財: '讓孩子幫點小忙、收玩具，做到就誇。', 官殺: '好習慣現在就養，以後不用催。',
};
const assetSo = (role, life) => (life === 'tot' ? ASSET_SO_TOT[role] : `把${((ROLE_ASSET_LIFE[life] || {})[role]) || ROLE_ASSET[role]}當成主要的武器。`);
/** 十神最多的那一種，結論用白話講（十神名稱留在為什麼）：是助力時講好在哪，是負擔時講防什麼 */
const DOM_PLAIN = {
  印: { good: '貴人、長輩緣好，正好是助力', bad: '想得多、做得少，反成負擔' },
  比劫: { good: '朋友、夥伴多，正好是助力', bad: '身邊競爭多，防錢被分走' },
  食傷: { good: '才華、表達強，正好是助力', bad: '話多、太衝，防得罪人' },
  財: { good: '賺錢的眼光好，正好是助力', bad: '錢的事太多，反而守不住' },
  官殺: { good: '責任心強，正好是助力', bad: '壓力太重，防累垮' },
};
// 孩子：比劫、財講的是同學之間、想要的東西，不講錢被分走、賺錢的眼光（是助力還是負擔照算）
const DOM_PLAIN_LIFE = withTot({
  tot: {
    印: { good: '長輩緣好、有人疼，正好是助力', bad: '黏人、愛依賴，要慢慢放手' },
    比劫: { good: '玩伴、手足多，正好是助力', bad: '好勝、愛爭，防搶玩具' },
    食傷: { good: '活潑、愛表現，正好是助力', bad: '玩心重、靜不下來，作息要顧' },
    財: { good: '踏實、有耐心，正好是助力', bad: '什麼都想要，心思容易分散' },
    官殺: { good: '聽得進規矩，正好是助力', bad: '規矩太緊，防悶住、放不開' },
  },
  young: {
    比劫: { good: '朋友、同學多，正好是助力', bad: '身邊競爭多，容易被拿來比較' },
    財: { good: '做事務實、看得到成果，正好是助力', bad: '想要的東西太多，心思容易分散' },
  },
});
const domPlain = (role, life) => (DOM_PLAIN_LIFE[life] && DOM_PLAIN_LIFE[life][role]) || DOM_PLAIN[role];
// 2026-12-13 口吻範本（teacher-voice.md「口吻範本」）：同一個特質講好聽、講難聽兩面，缺點就不刺耳。
// 身強主有主見、身弱主隨和要人幫，是強弱本來的斷法（以前寫「防固執」「要有人支援」），只是換成兩面講；中和沒有偏，不硬湊缺點
const STRENGTH = {
  身強: { claim: '能量足、扛得住', so: '講好聽是有主見，講難聽是固執：大事接得住，重要的決定多聽一個人的意見。' },
  身弱: { claim: '能量偏弱，要有人支援', so: '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力和專業、找可靠的夥伴，不要一個人硬撐。' },
  中和: { claim: '能量不強不弱', so: '彈性大：順著最需要的五行走，事半功倍。' },
};
// 做法的孩子版、長輩版（兩面講的前半句不變）：身弱的「顧好體力和專業、找可靠的夥伴」孩子講功課和朋友，六十歲以上講家人朋友；
// 身強的「大事接得住，重要的決定多聽一個人的意見」孩子講自己的事肯扛、做決定前聽家人和老師的（第十八輪：六歲的小寶也寫「大事接得住」）
const SO_LIFE = withTot({
  身弱: {
    tot: '講好聽是隨和、好帶，講難聽是容易累、容易受影響：吃飽睡飽最要緊，行程別排滿。',
    young: '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力和功課、找可靠的朋友，不要一個人硬撐。',
    old: '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力，有事找可靠的家人朋友商量，不要一個人硬撐。',
  },
  身強: { tot: '講好聽是有主見，講難聽是脾氣硬：規矩先講好，拿兩樣讓孩子挑。', young: '講好聽是有主見，講難聽是固執：自己的事肯扛，做決定前多聽家人、老師的意見。' },
});
const strengthSo = (st, strength, life) => (SO_LIFE[strength] && SO_LIFE[strength][life]) || st.so;
/**
 * 十天干的象，接著講「所以適合站哪個位置」（口吻範本：比喻之後講位置，比只講個性好記）。
 * 和 reading-texts.js 的 DAYMASTER 同一組比喻（甲大樹、乙藤蔓…），喜用、強弱、格局照原本的計算；
 * 乙木「要攀著東西長」不寫成「不能當主管」：那是絕對斷言（teacher-voice.md「不能學的」）
 */
export const DM_ROLE = {
  甲: '大樹要往上長，適合站在前面扛事、帶人',
  乙: '藤蔓要攀著東西長，跟對人、進對團隊最能發揮',
  丙: '太陽要照到人，適合站在台前、帶動大家',
  丁: '燭光照近不照遠，把一門專業做深就會發光',
  戊: '高山穩得住，是團體裡讓人安心的那一個',
  己: '田園要用心耕，適合經營、照顧，把事情慢慢養大',
  庚: '原鐵要磨才成器，越磨練越有用',
  辛: '珠寶要有人懂，放在看得到你價值的地方',
  壬: '大江要流動，適合變化多、格局大的舞台',
  癸: '雨露滋養萬物，適合在背後支援、出主意',
};
// 孩子還沒有「專業」、也不「經營」：比喻照用，位置講孩子做得到的；六十歲以上講把拿手的事做深（其餘不分年紀）
const DM_ROLE_LIFE = withTot({
  // 學齡前還看不出站哪個位置：比喻照用，後面講怎麼帶
  tot: {
    甲: '大樹要往上長，給空間、少催促，自己會站直', 乙: '藤蔓要攀著東西長，有人陪、有人帶，長得最好',
    丙: '太陽要照到人，愛熱鬧，多帶出去見人', 丁: '燭光照近不照遠，一對一陪著，反應最好',
    戊: '高山穩得住，不用催，照自己的步調長大', 己: '田園要用心耕，作息穩定，一天一天長',
    庚: '原鐵要磨才成器，會做的讓孩子自己試', 辛: '珠寶要有人懂，心思細，多看見、多誇',
    壬: '大江要流動，靜不下來，每天留活動的時間', 癸: '雨露滋養萬物，貼心、敏感，大人說話放軟',
  },
  young: { 丁: '燭光照近不照遠，把一樣本事學精就會發光', 己: '田園要用心耕，適合照顧人，把事情慢慢養大' },
  old: { 丁: '燭光照近不照遠，把拿手的事做深就會發光' },
});
const dmRole = (gan, life) => ((DM_ROLE_LIFE[life] || {})[gan]) || DM_ROLE[gan];
/** 斷語開頭的總評：只用格局成不成（geju.js 算好的）下評語，平常格不評，不是每個人都說好命 */
const OPENING = { 成格: '底子不錯', 敗中有救: '底子不錯', 成中帶忌: '大方向不錯', 破格: '要靠後天補' };
/** 斷語裡的強弱（身強、身弱是術語，講成能量足不足；完整的講法在第 1 點的為什麼） */
const STRENGTH_WORD = { 身強: '、能量足', 身弱: '、能量偏弱', 中和: '、能量平均' };
/** 喜用怎麼來：身強取來平衡、身弱取來補、中和取最能發揮的 */
const NEED_LEAD = {
  身強: (p) => `日主旺，取「${p}」來平衡`,
  身弱: (p) => `日主弱，取「${p}」來補`,
  中和: (p, W) => `日主中和，「${p}」最能讓${W}發揮`,
  // 使用者替這個人改選的取法（ys-methods.js）：理由不是強弱
  tiaohou: (p) => `出生的季節最先要「${p}」`,
  geju: (p) => `出生月份定下的主軸最先要「${p}」`,
};
const YUN_WORD = { good: '順風運', bad: '逆風運', mixed: '好壞參半的運', neutral: '平穩的運' };
const YUN_PLAIN = { good: '干支都是喜用。', bad: '干支都是忌神。', mixed: '干支一個是喜用、一個是忌神。', neutral: '干支不喜也不忌。' };
const YUN_DO = {
  good: '想做的大事（創業、換跑道、置產）趁這十年做。',
  bad: '守成、學習、存錢：這十年打的底，是下一步大運的本錢。',
  mixed: '順的時段要把握，難的時段多存糧、多準備。',
  neutral: '照計畫穩穩走，把本事練好。',
};
// 這十年怎麼走，照年紀換做法（順、逆、參半照算）：孩子不講創業、置產、存錢，六十歲以上不講換跑道、下一步大運的本錢
const YUN_DO_LIFE = withTot({
  tot: {
    good: '想教的、想試的趁這十年多做，底子越紮實越好。',
    bad: '身體、作息顧好，家人多陪伴：這十年打的底，是下一步大運的本錢。',
    mixed: '順的時段多學多試，難的時段放慢腳步、多陪伴。',
    neutral: '照平常的步調走，一樣一樣慢慢學。',
  },
  young: {
    good: '想學的、想試的趁這十年多做，底子越紮實越好。',
    bad: '顧好身體、把書讀紮實：這十年打的底，是下一步大運的本錢。',
    mixed: '順的時段多學多試，難的時段放慢腳步、多準備。',
  },
  old: {
    good: '想做的事趁這十年去做：旅行、學新東西、和老朋友多聚。',
    bad: '顧好身體、守住積蓄：這十年穩穩過就好。',
    mixed: '順的時段多走動、多學，難的時段放慢腳步、顧好身體。',
    neutral: '照自己的步調過，把身體和興趣顧好。',
  },
});
const yunDo = (w, life) => ((YUN_DO_LIFE[life] || {})[w]) || YUN_DO[w];
// 五年內換運的那一句（接在換運年份後面）：孩子不講「存糧」，六十歲以上不講「就能衝」。
// 存字串不存函式：用 obj[key](…) 呼叫會被程式碼掃描當成動態方法呼叫（WARNING 有上限）
const YUN_CHANGE_LIFE = withTot({
  tot: { bad: '前先把身體和作息顧好。', good: '起更順，現在先打底。' },
  young: { bad: '前先把底子打好。', good: '起就能衝，現在先準備。' },
  old: { bad: '前先把身體和積蓄顧好。', good: '起更順，想做的事先準備。' },
  work: { bad: '前先存糧、打底。', good: '起就能衝，現在先準備。' },
});
/** 干支喜忌 → 好壞（同 reading.js）：有喜有忌是好壞參半，喜加平算順、忌加平算逆 */
function gzWord(t) {
  if (!t) return 'neutral';
  const p = [t.gan, t.zhi];
  const g = p.includes('喜');
  const b = p.includes('忌');
  return g && b ? 'mixed' : g ? 'good' : b ? 'bad' : 'neutral';
}

// 連續好壞一樣的大運接成一段：[{w, from, to}]
const mergeSpans = (list) => list.reduce((out, d) => {
  const last = out[out.length - 1];
  if (last && last.w === d.w) last.to = d.to;
  else out.push({ ...d });
  return out;
}, []);

/**
 * 老師叮嚀的共用講法（口吻範本：人生分大段配歲數、壞的照講但講什麼時候轉、最後讓人安心）。
 * spans 第一段是現在這段；label(sp)＝「2028–2037（38–47 歲）這 10 年」／「虛歲 44–53 歲這 10 年」，startOf(sp)＝那段開始的年歲；
 * young：還年輕才講「先打底」（六十幾歲的人聽到「先打底」不對）。
 * 現在就在壓力段時講「哪一年起鬆」，不講遠在後面的好段：人在低潮時最想知道的是什麼時候過去
 * told（八字才有，見 yunClosing）：said、endOf 是「大運那一點已經講過的轉運年」，flat 是大運起伏不大時的那一句
 */
function luckClosing(spans, label, startOf, young, told = {}) {
  if (!spans.length) return '';
  const { said = null, endOf = null, flat = FLAT.work, prep = PREP.work } = told;
  const [cur, after] = spans;
  if (cur.w === 'good') return `${label(cur)}走順運：想做的大事趁現在做，拼一下就有成果。`;
  if (cur.w === 'bad') {
    return after
      ? `${label(cur)}壓力多一點：守住就是贏，${turnAfter(after, startOf, endOf, said)}。`
      : `${label(cur)}壓力多一點：顧好身體和存款，守住就是贏。`;
  }
  const good = spans.find((sp) => sp.w === 'good');
  const bad = spans.find((sp) => sp.w === 'bad');
  // 好運之前還隔著一段壓力時兩段都講：以前只講後面的好運、叫人「不用急」，中間辛苦那十年沒提
  // （2026-12-23 王小明的紫微：44–53 歲辛苦、54 歲起順，只寫「54–63 歲走順運：現在先打底，不用急」）
  if (good && bad && bad.from < good.from) return `${badHead(bad, label, endOf, said)}，${turnAfter(good, startOf, endOf, said)}：現在${young ? '先打底' : '穩穩走'}。`;
  if (good) return `${goodHead(good, label, endOf, said)}：現在${young ? '先打底' : '穩穩走'}，不用急。`;
  if (bad) return `${badHead(bad, label, endOf, said)}：${prep}，到時守住就是贏。`;
  return flat;
}
// 大運那一點（三行結論看得到）已經講了「2027 年（51 歲）轉為順風運」，叮嚀又講「2027 年（51 歲）起轉順」＝同一件事連看兩遍
// （2026-12-17 掃 1536 張盤，約 4% 踩到，各年紀都有）。那一年不再講，改講那段運走到哪一年（新的話）；
// 段落只有那一年（實際上大運一步十年，不會發生）就只講做法
const toldSpan = (sp, said) => said !== null && sp.from === said;
const goodHead = (sp, label, endOf, said) => (!toldSpan(sp, said) ? `${label(sp)}走順運` : endOf && sp.to > said ? `接下來的順運走到 ${endOf(sp)}` : '轉運以後就順');
const badHead = (sp, label, endOf, said) => (!toldSpan(sp, said) ? `${label(sp)}壓力多一點` : endOf && sp.to > said ? `接下來的壓力到 ${endOf(sp)}為止` : '轉運那一年壓力多一點');
function turnAfter(after, startOf, endOf, said) {
  if (!toldSpan(after, said)) return `${startOf(after)}起${after.w === 'good' ? '轉順' : '就鬆一口氣'}`;
  if (after.w === 'good' && endOf && after.to > said) return `後面順到 ${endOf(after)}`;
  return after.w === 'good' ? '撐過去就轉順' : '撐過去就鬆一口氣';
}
// 大運起伏不大的那一句：格局那一點已經叫人「先把一兩個強項做深」時不再講一次（deep，也是 12/17 掃盤抓到的重講）；
// 長輩不講「把強項做深、到老都穩」（八十幾歲的人聽了不對）
const FLAT = withTot({
  work: '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深，到老都穩。',
  workDeep: '大運起伏不大：不靠衝刺靠累積，到老都穩。',
  young: '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深。',
  youngDeep: '大運起伏不大：不靠衝刺靠累積，一步一步來。',
  tot: '大運起伏不大：不靠衝刺靠累積，一步一步來。',
  old: '大運起伏不大：身體顧好，日子就過得安穩。',
});
// 後面有壓力段、現在平平時的準備：長輩不講「多存糧」（綜合解讀第十五輪已經不對長輩講，八字、紫微的叮嚀跟著換，2026-12-18 第十九輪）。
// 不寫「把身體和積蓄顧好」：八字長輩五年內換壞運時，大運那一點已經講「…前先把身體和積蓄顧好」，叮嚀再講一次就重複
const PREP = { work: '趁現在多存糧', old: '現在養好身體、花用有計畫' };

/**
 * 孩子（未滿 18 歲）的八字叮嚀：好壞的段落照算，做法不講「大事趁現在做」「顧好存款」「多存糧」（和紫微的 TURN_YOUNG 同一套口吻）。
 * 還沒起運時第一段大運在將來（2026 年看六歲的小寶，第一步大運 2030 年才開始），不能講成「趁現在做」：從後面的段落找。
 * 字數：段落最長「2026–2042（14–30 歲）這 17 年」24 字、轉運年「2043 年（31 歲）」12 字，做法超過 10 字整句就超過 60 字
 */
const KID_YUN = withTot({
  tot: { good: '多看、多玩，興趣就是本錢', bad: '顧好身體和作息', prep: '現在把身體和作息顧好，到時穩得住' },
  young: { good: '多試、多學，興趣就是本錢', bad: '顧好身體和功課', prep: '現在把身體和讀書的底子打好，到時穩得住' },
});
function kidClosing(spans, label, startOf, year, told = {}, life = 'young') {
  const { said = null, endOf = null, flat = FLAT.young } = told;
  const K = KID_YUN[life];
  const [cur, after] = spans;
  const started = cur.from <= year;
  if (started && cur.w === 'good') return `${label(cur)}走順運：${K.good}。`;
  if (started && cur.w === 'bad') {
    return after
      ? `${label(cur)}壓力多一點：${K.bad}，${turnAfter(after, startOf, endOf, said)}。`
      : `${label(cur)}壓力多一點：顧好身體和作息，一步一步來。`;
  }
  // 現在平平，或還沒起運（第一步大運在將來，有好壞就講最近的這一段）：講後面的好段或壓力段要怎麼準備
  const next = !started && (cur.w === 'good' || cur.w === 'bad') ? cur : spans.find((sp) => sp.w === 'good') || spans.find((sp) => sp.w === 'bad');
  if (!next) return flat;
  return next.w === 'good'
    ? `${goodHead(next, label, endOf, said)}：現在先打底，不用急。`
    : `${badHead(next, label, endOf, said)}：${K.prep}。`;
}

/**
 * 老師叮嚀（八字）：現在起的大運接成段，年份帶實歲（spanAge），和斷語、時間軸同一種歲數。
 * list：[{startYear, endYear, w}]（w＝gzWord），照時間排。
 * 現在這段一定講；後面的只看 75 歲以前開始的（沒有出生年就只看 40 年內）：「88–97 歲走順運，現在先打底」對人沒有用。
 * life：young 用孩子的做法（kidClosing）；old 現在走順運時不講「大事趁現在做，拼一下」（六十四歲的人聽了不對），講把身體顧好。
 * said：大運那一點已經講了這一年轉運（五年內換運），叮嚀不再講那一年；deep：格局那一點已經叫人「先把一兩個強項做深」
 */
export function yunClosing(list, year, birthYear, life = 'work', { said = null, deep = false } = {}) {
  const spans = mergeSpans((list || []).filter((d) => d.endYear >= year).map((d) => ({ w: d.w, from: Math.max(d.startYear, year), to: d.endYear })))
    .filter((sp, k) => { if (k === 0) return true; const a = ageAt(sp.from, birthYear); return a === null ? sp.from - year <= 40 : a <= 75; });
  const now = ageAt(year, birthYear);
  // 沒有出生年時 spanAge 只有年份：補一個空白，「2026–2029 這 4 年」不黏在一起
  // 這步大運今年就結束（只剩一年）：講「今年」，不講「2026（36 歲）這 1 年」
  const label = (sp) => {
    if (sp.from === sp.to) return sp.from === year ? '今年' : yearIn(sp.from, birthYear);
    const t = spanAge(sp.from, sp.to, birthYear);
    return `${t}${t.endsWith('）') ? '' : ' '}這 ${sp.to - sp.from + 1} 年`;
  };
  const startOf = (sp) => yearIn(sp.from, birthYear);
  const endOf = (sp) => yearIn(sp.to, birthYear);
  const flat = life === 'old' || life === 'tot' ? FLAT[life] : life === 'young' ? (deep ? FLAT.youngDeep : FLAT.young) : deep ? FLAT.workDeep : FLAT.work;
  const told = { said, endOf, flat, prep: life === 'old' ? PREP.old : PREP.work };
  if (!spans.length) return '';
  if (isKid(life)) return kidClosing(spans, label, startOf, year, told, life);
  if (life === 'old' && spans[0].w === 'good') return `${label(spans[0])}走順運：身體顧好，好運才用得上。`;
  return luckClosing(spans, label, startOf, now === null || now < 50, told);
}

/**
 * 叮嚀寫到的大運，把那幾步的干支喜忌列進「為什麼」（V2 第 6 輪 6H：第一層的每一句都要在第二層找得到依據）。
 * 大運那一點只講現在這一步和五年內要換的那一步（told）；叮嚀常寫更後面的（「2071–2080 走順運」「2038 年起轉順」），
 * 以前要自己去翻大運表才知道為什麼。since：叮嚀省略了轉運那一年（「接下來的壓力到 2037 年為止」），從那一年算起
 */
function yunWhy(closing, yunList, { birthYear, told, since }) {
  const years = [...closing.matchAll(/(?<!\d)\d{4}(?!\d)/g)].map((m) => Number(m[0]));
  if (!years.length) return [];
  const [from, to] = [since === null ? Math.min(...years) : since, Math.max(...years)];
  return yunList.filter((d) => !told.includes(d.startYear) && d.startYear <= to && d.endYear >= from)
    .map((d) => ({ tone: 'info', text: `${spanAge(d.startYear, d.endYear, birthYear)}走${d.ganzhi}大運：天干${d.ganzhi[0]}${d.tone.ganWx}${LIKES[d.tone.gan]}、地支${d.ganzhi[1]}${d.tone.zhiWx}${LIKES[d.tone.zhi]}。` }));
}
const LIKES = { 喜: '是喜用', 忌: '是忌神', 平: '不喜不忌' };

/** 日主強弱的證據（從 yongShen 的理由取出生月和幫身比例，講成得令、失令；取不到就照原句） */
function strengthWhy(W, dm, ys) {
  const r0 = (ys.reasons || [])[0] || '';
  const r1 = (ys.reasons || [])[1] || '';
  const m = r0.match(/生在(.)月：月令屬(.)/);
  const pct = (r1.match(/占 (\d+)%/) || [])[1];
  const head = `日主（出生那天的天干，代表${W}自己）是${dm.gan}${dm.wx}`;
  if (!m || !pct) return `${head}。${[r0, r1].filter(Boolean).join('')}`;
  const de = r0.includes('得令');
  return `${head}，生在${m[1]}月，月令（出生月的五行）屬${m[2]}，${de ? '幫得上日主，叫得令' : '幫不上日主，叫失令'}；幫日主的力量（同五行的比劫，加上生它的印）占全盤 ${pct}%，所以${ys.strength}。`;
}

/**
 * 八字老師卡的化解和「搭配看」照年紀換地方和用品：孩子講書包、房間和書桌，不講出差、找工作、辦公桌、擔保和投資；
 * 六十歲以上講家裡和常坐的位子。補哪個五行、少碰哪個照算（2026-12-17 用虛構的小寶、阿嬤重現）
 */
const REMEDY_LIFE = withTot({
  work: {
    wear: '衣服、手機殼、錢包',
    dir: (d) => `方位：書桌、床頭朝${d}；出差、找工作優先往${d}。`,
    place: '家裡和辦公桌',
    gap: '後天補：選和喜用五行相關的工作、環境（到「工作與未來方向」看適合的行業）。',
    headwind: '不做超出能力的擔保和投資，重大決定多問人。',
    careerWhy: '用對你有幫助的五行挑行業和工作環境',
    fengshuiWhy: '家裡、辦公桌照對你有幫助的五行擺',
  },
  tot: {
    wear: '衣服、帽子、床單',
    dir: (d) => `方位：床頭朝${d}。`,
    place: '孩子的房間',
    gap: '後天補：多接觸和喜用五行相關的玩具、顏色和環境。',
    headwind: '行程別排太滿，作息固定，家人輪流陪。',
    careerWhy: '用對你有幫助的五行，看將來適合的方向',
    fengshuiWhy: '房間、床位照對你有幫助的五行擺',
  },
  young: {
    wear: '衣服、書包、文具',
    dir: (d) => `方位：書桌、床頭朝${d}。`,
    place: '房間和書桌',
    gap: '後天補：多接觸和喜用五行相關的興趣、才藝和環境（到「工作與未來方向」看將來適合的方向）。',
    headwind: '功課、才藝不要一次排太滿，遇到難題多問爸媽、老師。',
    careerWhy: '用對你有幫助的五行，看將來適合的方向',
    fengshuiWhy: '房間、書桌照對你有幫助的五行擺',
  },
  old: {
    wear: '衣服、手機殼、錢包',
    dir: (d) => `方位：床頭、常坐的位子朝${d}。`,
    place: '家裡',
    gap: '後天補：生活環境、興趣多接觸喜用五行。',
    headwind: '不幫人作保、不碰沒把握的投資，重大決定和家人商量。',
    careerWhy: '用對你有幫助的五行，看擅長的事、想找點事做時參考',
    fengshuiWhy: '家裡照對你有幫助的五行擺',
  },
});

/**
 * 八字老師卡「格局」那一點照年紀講（12/17 第九輪，用虛構的人重現）：六歲的小寶看到「主軸是靠自己、白手起家，但有缺口／
 * 先把一兩個強項做深」，八十一歲的阿嬤看到「往「名分、規矩與責任」的方向發展，最順手」。格局、成不成、主軸照算：
 * 孩子講天生看得到的樣子（young），做法是從小養起來、長大往主軸走；長輩講晚年照這個長處過日子的樣子（old）。
 * 用 geju().kind 查（沒有 kind 的舊資料照上班年紀講）；格局卡的說明在 geju.js 的 GEJU_LIFE
 */
export const GEJU_SAY_LIFE = withTot({
  tot: {
    zhengguan: '聽得進規矩、讓人放心', qisha: '膽子大、精力旺', zhengcai: '踏實、喜歡照順序來', piancai: '大方、人緣好、反應快',
    zhengyin: '貼心、愛學、長輩疼', pianyin: '有自己的想法、愛自己摸索', shishen: '個性溫和、愛唱愛玩', shangguan: '聰明、點子多、愛表現',
    jianlu: '有主見、凡事想自己來', yuejie: '好勝、不服輸', yangren: '個性剛強、有衝勁',
  },
  young: {
    zhengguan: '守規矩、有責任感', qisha: '有魄力、敢扛事', zhengcai: '踏實、做事有計畫', piancai: '大方、人緣好、反應快',
    zhengyin: '愛學習、懂事、讓人放心', pianyin: '有自己的想法、愛鑽研', shishen: '有才華、個性溫和', shangguan: '聰明、點子多、敢表達',
    jianlu: '有主見、自己的事自己來', yuejie: '好勝、不服輸', yangren: '個性剛強、有衝勁',
  },
  old: {
    zhengguan: '守信用、按部就班，家人晚輩信得過', qisha: '遇事拿得定主意，家裡有事撐得住場面', zhengcai: '踏實持家、把積蓄顧好，越穩越有',
    piancai: '大方、人緣好，朋友多、走動多', zhengyin: '多看書、多學新東西，做事有原則', pianyin: '鑽研一樣有興趣的事，越鑽越有味道',
    shishen: '不急不躁、懂得享受，把拿手的手藝顧好', shangguan: '腦筋靈活、愛分享，把想法教給晚輩', jianlu: '自己的事自己來，身體顧好就是本錢',
    yuejie: '和朋友、手足互相支援，不和人硬比', yangren: '做事果決，脾氣穩住就不吃虧',
  },
});
// 格局有缺口時怎麼補：孩子不講「守成」，長輩不講「發揮期、提早準備」
const GAP_SO = withTot({
  work: '先把一兩個強項做深，再用後天的環境補缺口。',
  tot: '先讓孩子多試，喜歡哪一樣再慢慢加；缺的靠環境和家人的引導補。',
  young: '先把一兩樣拿手的學紮實，缺的靠環境和家人的引導慢慢補。',
  old: '把拿手的事顧好，缺的部分靠家人和環境補。',
});
const GAP_STEPS = withTot({
  work: ['大運走到喜用的十年是發揮期，提早準備；走到忌神的十年以守成、學習為主。', '專心經營一兩個強項，比到處補洞有效。'],
  tot: ['大運走到喜用的十年多試、多學；走到忌神的十年把身體和作息顧好。', '一次陪著練一樣，比樣樣都碰有效。'],
  young: ['大運走到喜用的十年是發揮期，多學多試；走到忌神的十年把身體和讀書的底子顧好。', '專心培養一兩個強項，比樣樣都補有效。'],
  old: ['大運走到喜用的十年多走動、做想做的事；走到忌神的十年放慢腳步、顧好身體。', '興趣專心一兩樣，比到處補洞有效。'],
});

// 八字老師卡「依據與限制」的限制句（V2 第 2 批）：只寫事實、不用猜測語，和斷語過同一套文案檢查
// （限制欄位放寬檢查是 L3，等於縮小品質底線的範圍，要先問使用者，還沒做）
const BAZI_LIMITS = {
  fuyi: '喜用神照扶抑法取：看日主強弱，取讓五行平衡的那一個。調候法看季節、格局法看出生月份，三種有時不同；開運佈置、幸運色照扶抑法，在「五行與喜用神」可以核對、改選。',
  picked: (name) => `喜用神改照${name}取，運勢、開運佈置、幸運色都照它；在「五行與喜用神」可以換回扶抑法。`,
  geju: '格局只看月令（出生月份那個字）定一生的主軸，和喜用神是兩套看法；兩者說法不同時，開運佈置、幸運色照喜用神。',
  special: '外格一派順勢取五行，和喜用神的取法是兩派；並列參考，不合成一個答案。',
  yun: '大運的好壞照喜用神看天干、地支各自的喜忌；交運日照出生時間和節氣推算。',
  noHour: '沒有出生時間：時柱不排，喜用和格局只看年、月、日三柱，交運日前後差幾個月。',
};

/**
 * @param {{name?:string, ys:object, gejuStatus?:string|null, dayun?:{ganzhi:string, tone:object|null}|null,
 *   dm?:{gan:string, wx:string}|null, image?:string, dom?:{group:string}|null, geju?:object|null,
 *   nextYun?:{ganzhi:string, startYear:number, tone:object|null}|null, year?:number|null, birthYear?:number|null}} o
 *   ys：yongShen；gejuStatus：geju 的狀態（成格、破格…）；dayun：目前大運和它對你的喜忌（ganzhiTone）；
 *   dm、image、dom、geju、nextYun：有給就逐點讀盤（日主強弱、喜用是哪一種十神、十神最多的是幫手還是負擔、格局主軸、換運）；
 *   birthYear：國曆出生年（bazi.birthYear），有給才在換運的年份後面括號實歲；
 *   life：被看的人今年的年紀段（age.js 的 lifeAt）。young、old 的「怎麼補」、化解、這十年怎麼走、叮嚀
 *   換成孩子、長輩做得到的事（ROLE_NEED_LIFE、REMEDY_LIFE、YUN_DO_LIFE、kidClosing），判斷（喜用、強弱、格局、運的好壞）不變；
 *   agree：三種取法一不一致（ys-methods.js 的 agreementOf）。斷語的「最需要」後面寫把握：用神有好幾種取法，不能講成唯一答案（V2 A5）；
 *   noHour：沒有出生時間（時柱沒排），「依據與限制」寫明只看三柱；
 *   dayun.start、dayun.end：這步大運的交運日和下一步交運日的前一天（有給才記進「這十年」那一點的期間）；
 *   dirNote：給方位，回傳碰到這一年的煞時要補的一句（year-sha.js 的 lifeDirNote，畫面傳進來：這一檔打開運勢就下載，不多帶一檔）
 */
export function baziMaster({ name = '你', ys, gejuStatus = null, dayun = null, dm = null, image = '', dom = null, geju = null, nextYun = null, year = null, birthYear = null, yunList = null, life = 'work', agree = null, noHour = false, dirNote = () => '' }) {
  const W = who(name);
  const p = ys.primary;
  const method = ys.method || 'fuyi'; // 只給喜忌的資料（沒有寫是哪一種取法）就是扶抑法
  const b = boostFor(p, life);
  const b2 = boostFor(ys.secondary, life);
  const sec = ys.secondary !== p ? `，其次是「${ys.secondary}」` : '';
  const points = [];
  const R = REMEDY_LIFE[life] || REMEDY_LIFE.work;
  const remedies = [{
    title: `補運：多接觸「${p}」，其次是「${ys.secondary}」`,
    steps: [
      `顏色：${R.wear}用${b.color}${b2 && ys.secondary !== p ? `，其次${b2.color}` : ''}。`,
      `${R.dir(b.dir)}${dirNote(b.dir)}`,
      `${R.place}：多放${b.items}。`,
      `生活：${b.act}；${b.habit}。`,
    ],
    note: '這是傳統「補喜用」的做法：讓命盤的五行平衡一點。效果是提醒自己往順的方向走，不是換了顏色運就會變。',
  }];
  const avoid = ys.avoid.map((x) => (boostFor(x) ? `${x}（${boostFor(x).color}）` : x)).join('、');
  if (avoid) remedies.push({ title: `少碰：${ys.avoid.join('、')}`, steps: [`忌神的顏色、環境少用：${avoid}。`, '不必避到極端：大面積、天天用的東西（衣服、房間主色）避開就好。'] });
  const st = STRENGTH[ys.strength] || STRENGTH.中和;
  const need = dm ? roleOf(dm.wx, p) : null;
  const N = need ? needOf(need, life) : null;
  // 1. 日主像什麼、適合站哪個位置（結論），強弱的證據（為什麼），強弱兩面講（怎麼做）。
  // 「能量足、扛得住」這種強弱的結論已經在斷語裡，這一點的結論改講比喻代表的位置。
  // 斷語已經用了比喻（「壬水像大江大海」）時不再講一次：12/13 截圖總結和第一點開頭同一句；DM_ROLE 每句都從比喻的主體講起，單獨讀得通
  if (dm) points.push({ ...natalSpan(), tone: 'info', claim: image && DM_ROLE[dm.gan] ? dmRole(dm.gan, life) : `${dm.gan}${dm.wx}${image || ''}：${dmRole(dm.gan, life) || st.claim}`, because: strengthWhy(W, dm, ys), so: strengthSo(st, ys.strength, life) });
  // 2. 喜用：換成十神講白話，做法是兩件做得到的事。「最需要什麼」斷語已經講了（總評），這一點講怎麼補
  // （2026-12-15：斷語「最需要「火」——資源、金錢和實際成果」下面第一行又是「最需要「火」：資源、金錢和實際成果」）
  if (N) {
    points.push({
      ...natalSpan(),
      tone: 'good', claim: `怎麼補「${p}」：${N.how}`,
      because: `${(NEED_LEAD[method] || NEED_LEAD[ys.strength] || NEED_LEAD.中和)(p, W)}；${p}對日主${dm.wx}來說是「${need}」（${ROLE_GLOSS[need]}）${sec}。`,
      so: N.act.join(''),
    });
  } else {
    points.push({
      ...natalSpan(),
      tone: 'good', claim: `怎麼補「${p}」：${b.act}`,
      because: `喜用（對${W}最有幫助的五行）取讓命盤平衡的那一個：${([ys.reasons && ys.reasons[1], ys.reason].filter(Boolean)[0] || `${W}是${ys.strength}`).replace(/。?$/, '。')}`,
      so: `${b.habit}${ys.secondary !== p && b2 ? `；其次多接觸「${ys.secondary}」：${b2.act}` : ''}。`,
    });
  }
  // 3. 十神最多的是幫手還是負擔（不喜不忌的不講，免得重點太多）
  if (dm && dom && dom.group) {
    const domWx = WX_OF_ROLE(dm.wx, dom.group);
    if (dom.group === need || domWx === ys.secondary) {
      points.push({ ...natalSpan(), tone: 'good', claim: domPlain(dom.group, life).good, because: `八字十神裡${dom.group}（${ROLE_GLOSS[dom.group]}）最多，五行屬「${domWx}」，正是${domWx === p ? '喜用' : '次要的喜用'}：天生的資源站在${W}這邊。`, so: assetSo(dom.group, life) });
    } else if (ys.avoid.includes(domWx)) {
      points.push({ ...natalSpan(), tone: 'bad', claim: domPlain(dom.group, life).bad, because: `八字十神裡${dom.group}（${ROLE_GLOSS[dom.group]}）最多，五行屬「${domWx}」，是忌神（對${W}不利的五行）；${dom.group}太多，主${tooMuchOf(dom.group, life)}。`, so: tooMuchFix(dom.group, life) });
    }
  }
  // 4. 格局：主軸和成敗（因為看的是出生月份那個字）
  const status = geju ? geju.status : gejuStatus;
  // 可能是外格（化氣、從格、專旺）：格局卡寫「外格不照一般的成敗看」，老師卡也不下成敗、只講主軸，
  // 斷語兩派並列。以前格局卡說僅供參考，老師卡卻說「命底子不錯」「先天條件好」（V2 A6；約 2% 的盤）
  const special = ys.special || null;
  let gapPoint = null;
  if (status) {
    const core = geju && geju.info ? geju.info.core : '';
    // 孩子講天生看得到的樣子（kid）、長輩講晚年照這個長處過的樣子（elder）：查不到（沒有 kind）就照上班年紀講
    const say = core && geju.kind ? ((GEJU_SAY_LIFE[life] || {})[geju.kind] || '') : '';
    const kid = isKid(life) ? say : '';
    const elder = life === 'old' ? say : '';
    const look = `以月令（出生月份那個字）的十神定格${geju ? `，格局是${geju.name}` : ''}`;
    const plainSo = kid ? `從小把這一面養起來，長大順著「${core}」的方向走。` : elder ? `晚年照這個長處過日子：${elder}。` : `順著「${core}」的方向發展。`;
    if (special) {
      if (core) points.push({ ...natalSpan(), tone: 'info', claim: kid ? `天生${kid}` : `一生的主軸：${core}`, because: `${look}；這張盤合「${special.name}」（外格）的條件，外格不照一般的成敗看。`, so: plainSo });
    } else if (status === '成格') {
      const so = kid ? `從小把這一面養起來，長大往「${core}」的方向走，最順手。` : elder ? `晚年照這個長處過日子：${elder}。` : core ? `往「${core}」的方向發展，最順手。` : '順著先天的優勢走。';
      points.push({ ...natalSpan(), tone: 'good', claim: kid ? `天生${kid}，先天條件好` : core ? `主軸是${core}，先天條件好` : '格局成格，先天條件好', because: `${look}，命盤裡沒有破壞它的字（成格）。`, so });
    } else if (status === '破格' || status === '成中帶忌') {
      gapPoint = { ...natalSpan(), tone: 'bad', claim: kid ? `天生${kid}，但有缺口` : core ? `主軸是${core}，但有缺口` : '格局有缺口，要靠後天補', because: `${look}，但命盤裡有破壞它的字（${status}），先天的優勢打了折扣。`, so: GAP_SO[life] || GAP_SO.work };
      points.push(gapPoint);
      remedies.push({ title: '化解：格局有缺口', steps: [R.gap, ...(GAP_STEPS[life] || GAP_STEPS.work)] });
    } else if (core) {
      // 敗中有救是「有破壞的字、也有化解的字」：以前和平常一起寫成「沒有特別幫它或破壞它的字」，講反了
      const why = status === '敗中有救' ? `${look}；命盤裡有破壞它的字，也有把它化解的字（敗中有救），結果還是成局。` : `${look}；命盤裡沒有特別幫它或破壞它的字（${status}）。`;
      points.push({ ...natalSpan(), tone: 'info', claim: kid ? `天生${kid}` : `一生的主軸：${core}`, because: why, so: plainSo });
    }
  }
  // 5. 現在的大運，五年內換運就一起講（講了哪一年轉運記在 turnYear，叮嚀用得到）
  let yunPoint = null;
  let turnYear = null;
  if (dayun && dayun.tone) {
    const w = gzWord(dayun.tone);
    // 下一步在今年交運也要講（V2 A4）：目前大運照交運日算以後，交運那一年的交運日之前還是上一步，下一步的起運年就是今年
    const change = nextYun && year && nextYun.startYear >= year && nextYun.startYear - year <= 5 && gzWord(nextYun.tone) !== w;
    if (change) turnYear = nextYun.startYear;
    const nw = change ? gzWord(nextYun.tone) : null;
    const ny = change ? yearIn(nextYun.startYear, birthYear) : '';
    yunPoint = {
      // 起＝這步的交運日，訖＝下一步交運日的前一天，和大運卡同一組日子；沒給交運日就只寫名稱
      ...decadeSpan(`${dayun.ganzhi}大運`, dayun.start, dayun.end),
      tone: w === 'good' ? 'good' : w === 'bad' ? 'bad' : 'info',
      claim: `現在這十年是${YUN_WORD[w]}${change ? `，${ny}轉為${YUN_WORD[nw]}` : ''}`,
      because: `大運（每 10 年換一次的運勢）現在走${dayun.ganzhi}運，${dayun.tone.text || YUN_PLAIN[w]}${change ? `${ny}交${nextYun.ganzhi}運，${(nextYun.tone && nextYun.tone.text) || YUN_PLAIN[nw]}` : ''}`,
      so: `${yunDo(w, life)}${change && (nw === 'bad' || nw === 'good') ? `${ny}${(YUN_CHANGE_LIFE[life] || YUN_CHANGE_LIFE.work)[nw]}` : ''}`,
    };
    points.push(yunPoint);
    if (dayun.tone.gan === '忌' && dayun.tone.zhi === '忌') remedies.push({ title: '化解：逆風的大運', steps: [R.headwind, '多接觸喜用五行（顏色、方位、環境），把能量補回來。'] });
  }
  // 細節：取用的理由（重點已經講了強弱和喜用，這裡放「為什麼取這個五行」的原句和派別差異）
  // 改選了別種取法的人，「怎麼補」那一點已經講是照哪一種取的，不再講一次
  const why = method === 'fuyi' ? (ys.reasons || []).slice(2).map((text) => ({ tone: 'info', text })) : [];
  // 三種取法一不一致寫進細節：以前只寫調候相反的那兩成，格局、從格、強弱在分界附近的都沒講（V2 A5、2026-12-22）
  if (agree) why.push({ tone: 'info', text: `${agree.text}${agree.detail}${agree.sure === 'low' ? '想知道哪一種比較合，到「五行與喜用神」用過去的年份核對。' : ''}` });
  // 斷語：先總評（格局成不成）→ 比喻 → 最需要什麼（口吻範本：先給整體評價，再講重點）。
  // 「最需要」後面標把握：用神有好幾種取法，不能講成唯一答案（V2 A5）。徽章「喜火」和斷語在同一行，只標一次。
  // 改選了別種取法的寫明是改選的（是哪一種寫在依據，斷語不放術語）；沒有比過（agree 是 null）就標扶抑法
  const by = method !== 'fuyi' ? '照改選的取法' : agree ? agree.short : YS_METHOD.fuyi;
  const open = OPENING[status];
  const dmText = dm ? `${dm.gan}${dm.wx}${image || ''}${STRENGTH_WORD[ys.strength] || ''}` : '';
  // 外格那一派取的主要五行和扶抑法相同時（約百分之一的外格盤）不說「看法不同」「反而」
  const sameWx = special && special.alt.primary === p;
  const via = method === 'fuyi' ? '照扶抑法' : '照改選的取法';
  const other = special ? `照外格看，${sameWx ? '一樣' : '反而'}要「${special.alt.primary}」` : '';
  const verdict = special
    ? `${W}的命格局特殊${sameWx ? '' : '，兩派看法不同'}：${dm ? `${dmText}，${via}最需要「${p}」——${N.what}` : `${via}最需要「${p}」${sec}`}；${other}。`
    : dm
      ? `${open ? `${W}的命${open}：` : `${W}是`}${dmText}，最需要「${p}」（${by}）——${N.what}。`
      : `${W}的八字最需要「${p}」（${by}）${sec}：缺的補得到，往順的方向走，事半功倍。`;
  // 老師叮嚀：大運接成一段一段（沒給整串大運時不講，不硬湊）。
  // 大運那一點（「2028 年（38 歲）轉為逆風運」）、格局缺口那一點（「先把一兩個強項做深」）進了三行結論時，
  // 叮嚀和它們一起看得到：不再報那一年（said）、不再叫人把強項做深（deep）。只在完整解讀裡時照舊講——
  // 收起來只看得到三行和叮嚀，叮嚀不講轉運年就看不出壓力從哪年開始（寧可重複不漏講，同 synthesis.js 換大運那一點）
  const shown = pickTop(points.slice(0, 6));
  const said = turnYear !== null && shown.includes(yunPoint) ? turnYear : null;
  const deep = gapPoint !== null && shown.includes(gapPoint);
  const closing = yunList && year ? yunClosing(yunList.map((d) => ({ startYear: d.startYear, endYear: d.endYear, w: gzWord(d.tone) })), year, birthYear, life, { said, deep }) : '';
  if (closing) {
    const cur = yunList.find((d) => d.startYear <= year && d.endYear >= year);
    const next = turnYear === null ? null : yunList.find((d) => d.startYear === turnYear);
    // 轉運那一步大運那一點講過了，叮嚀只寫到哪一年為止：把這一步的最後一年補在同一點
    if (next && yunPoint && closing.includes(`${next.endYear} 年`)) yunPoint.because += `這一步走到 ${yearIn(next.endYear, birthYear)}。`;
    why.push(...yunWhy(closing, yunList, { birthYear, told: yunPoint ? [cur, next].filter(Boolean).map((d) => d.startYear) : [], since: said }));
  }
  // 依據與限制（V2 第 2 批，放在「看完整解讀」最後）：這張卡的話照哪一派算、出處在哪、有什麼限制。
  // 流派、出處、換年換日給代號（sources.js 的 SCHOOLS、CITES，date-rules.js），畫面用 basisText 換成字；只列這張卡真的用到的
  //（總評照格局成敗，所以有格局就列子平真詮；三種取法比過才列調候）
  const basis = { schools: [method], cites: [], dates: ['bazi.year', 'bazi.month', ...(noHour ? [] : ['bazi.birth'])], limits: [method === 'fuyi' ? BAZI_LIMITS.fuyi : BAZI_LIMITS.picked(YS_METHOD[method])] };
  if (status) { if (method !== 'geju') basis.schools.push('geju'); basis.cites.push('bazi:格局'); basis.limits.push(BAZI_LIMITS.geju); }
  if (special) { basis.schools.push('waige'); basis.limits.push(BAZI_LIMITS.special); }
  if (agree) { if (method !== 'tiaohou') basis.schools.push('tiaohou'); basis.cites.push('bazi:調候'); }
  if (yunPoint) basis.limits.push(BAZI_LIMITS.yun);
  if (noHour) { basis.limits.push(BAZI_LIMITS.noHour); basis.gap = GAP_BAZI; }
  return {
    badge: `喜${p}`,
    verdict,
    closing,
    points: points.slice(0, 6),
    why,
    remedies: remedies.slice(0, 5),
    boosts: [],
    basis,
    combos: [
      { label: '工作與未來方向', why: R.careerWhy, go: ['destiny', { tool: 'career' }] },
      { label: '開運佈置', why: R.fengshuiWhy, go: ['destiny', { tool: 'fengshui' }] },
      { label: '人生時間軸', why: '哪幾年順、哪幾年要守', go: ['destiny', { tool: 'liunian' }] },
    ],
  };
}

/** 圖卡放的老師的話：斷語和畫面上那三句結論（連怎麼做） */
const sayings = (m) => [m.verdict, ...pickTop(m.points).map((x) => `${x.claim}。${x.so}`)];

/**
 * 「八字命盤」的圖卡（ui/poster.js 畫）。以前只印四柱、日主、缺什麼，收到的人要懂八字才看得懂，所以放老師的話。
 * @param {{name:string, self?:boolean}} p 圖卡寫誰的名字
 * @param {object} b buildBazi 的結果
 * @param {object} m 畫面上那張老師卡（baziMaster 的結果）
 * @param {string} [life] 今年是哪一段年紀（age.js 的 lifeAt）
 */
export function baziCard(p, b, m, life) {
  const { missing } = b.wuxing;
  return {
    title: `${p.name}的八字`,
    subtitle: `${b.clockText || '未填時間'}　${b.pillars.filter(Boolean).map((c) => c.gan + c.zhi).join(' ')}`,
    lines: [
      `日主${b.dayMaster.gan}${b.dayMaster.wx}，${missing.length ? `五行缺${missing.join('、')}` : '五行俱全'}`,
      // 圖卡不經過畫面，看別人時「你」要自己換成名字
      ...sayings(m).map((t) => youTo(t, callOf(p, life))),
    ],
  };
}

/**
 * 勾了匿名的那一張。四柱查萬年曆就找得到生日和時辰，不寫。
 * 只拿掉四柱還不夠：老師的話每一句都照命盤講，全部留著的話，知道是哪一年生的人拿這個 App 一天一天排，
 * 一半的人剩 3 天以內。所以只傳日主、強弱、喜用進來講（一半的人剩 18 天以上）；
 * 格局、十神、大運、缺什麼都不傳，以後老師卡加了新的重點也不會從這裡漏出去。
 */
export function baziCardAnon({ ys, dm, image, life }) {
  const m = baziMaster({
    // 外格、改選過取法的人很少，寫出來範圍就小了；取法的名稱收到的人也看不懂，只說這不是唯一的算法
    ys: { ...ys, special: null, method: 'fuyi' },
    agree: { short: '傳統算法之一', text: '', detail: '' },
    dm,
    image,
    life,
  });
  // 字比較少，放得下喜用的大字（斷語裡本來就有，沒有多透露）；寫名字的那一張放大字會擠掉最後一句
  return { title: '八字', big: m.badge, lines: sayings(m).map((t) => youTo(t, callOf(null, life))) };
}

// ── 紫微：化忌落在哪一宮，就是這一生最要用心的地方（流年化忌是今年要用心的地方）
export const JI_FIX = {
  命宮: '對自己別太苛求：把標準寫下來，做到八成就給自己鼓勵；多運動、多和人聊，不要悶著。',
  兄弟: '兄弟姊妹、合作夥伴之間，錢和責任分清楚，口頭的約定寫下來。',
  夫妻: '感情上容易牽掛、計較：把期待說出口，不要讓對方猜；吵架不過夜。',
  子女: '對孩子（或下屬、學生）別操心太多：給方向、放手讓他試。',
  財帛: '錢來得快也去得快：自動扣款存錢、記帳，不借錢、不作保。',
  疾厄: '身體是最該照顧的地方：定期健檢、規律作息，小毛病早點看。',
  遷移: '出外、搬家、出差多準備：行程確認兩次，交通注意安全。',
  僕役: '朋友、同事的事不要一肩扛：慎選合作對象，不做擔保。',
  交友: '朋友、同事的事不要一肩扛：慎選合作對象，不做擔保。',
  官祿: '工作上易卡關、壓力大：按部就班、留紀錄；換工作前先找好下一步。',
  田宅: '房子、家裡的事多謹慎：買房、裝修多比較、多看合約。',
  福德: '想太多、睡不好：給自己固定的放鬆時間，培養一個讓你專心的興趣。',
  父母: '和長輩、主管的溝通多一點耐心：先聽完再回應，重要的事當面談。',
};

const PALACE_DOMAIN_SHORT = { 命宮: '自己的狀態', 兄弟: '兄弟和夥伴', 夫妻: '感情', 子女: '子女和晚輩', 財帛: '錢', 疾厄: '身體', 遷移: '出外發展', 僕役: '朋友和人脈', 交友: '朋友和人脈', 官祿: '事業', 田宅: '家和不動產', 福德: '心情和興趣', 父母: '長輩和上司' };
// 看孩子（未滿 18 歲，age.js 的 lifeAt）：宮管的事和做法講孩子現在做得到的。2026-12-17 用虛構的六歲小寶重現：
// 「錢是福氣，出外發展是功課／多投入在錢」「2026 年（6 歲）家和不動產要多花心力／買房、裝修多比較、多看合約」。
// 判斷（哪一宮、福氣或功課、今年要多花心力）不變；命宮、疾厄、福德的做法孩子也適用，照原句
const PALACE_DOMAIN_SHORT_YOUNG = { 兄弟: '手足和同學', 夫妻: '將來的感情', 子女: '學弟妹和才藝', 財帛: '金錢觀念', 遷移: '出外', 僕役: '朋友和同學', 交友: '朋友和同學', 官祿: '讀書', 田宅: '家裡的事', 父母: '父母和師長' };
// 學齡前（2027-01-02）：官祿在大一點的孩子是讀書，這裡講學新東西；財帛講將來的財運，現在能做的是壓歲錢先存好
const PALACE_DOMAIN_SHORT_TOT = { 兄弟: '手足和玩伴', 夫妻: '將來的感情', 子女: '玩樂和創作', 財帛: '將來的財運', 遷移: '出門', 僕役: '玩伴和朋友', 交友: '玩伴和朋友', 官祿: '學習', 田宅: '家裡的事', 福德: '心情和睡眠', 父母: '爸媽和長輩' };
const FRIENDS_TOT = '玩伴之間容易吵鬧：先抱開、安撫好，再陪著慢慢說。';
const JI_FIX_TOT = {
  命宮: '一時做不到就生氣：陪著做一小步，做到就誇；每天帶出去走走。',
  兄弟: '兄弟姊妹、玩伴之間：玩具分清楚、輪流玩，大人在旁邊看著。',
  夫妻: '感情是長大以後的事：現在先陪著把心情說出來，不悶在心裡。',
  子女: '和更小的孩子相處：大人在旁邊看著，先教輕輕摸、慢慢來。',
  財帛: '東西要得快、丟得也快：玩具夠玩就好，收好一樣再拿下一樣。',
  疾厄: '身體是最該照顧的地方：作息固定，健兒門診、預防針照時間去，不舒服早點看。',
  遷移: '出門多準備：要帶的東西列清單，過馬路抱好、牽好，坐車坐安全座椅。',
  僕役: FRIENDS_TOT,
  交友: FRIENDS_TOT,
  官祿: '學新東西急不得：一次教一樣，學不會先放著，過一陣子再試。',
  田宅: '家裡的事多留心：搬家、換房間時慢慢來，孩子常用的東西留在身邊。',
  福德: '睡不安穩、容易不安：睡前的步驟固定，關燈前抱一抱。',
  父母: '爸媽、長輩的講法要一致：規矩大人先商量好，孩子才知道聽誰的。',
};
const LU_DO_TOT = {
  命宮: '喜歡的事多讓孩子試', 兄弟: '多和兄弟姊妹、玩伴一起玩', 夫妻: '多抱、多說，孩子也學會貼心', 子女: '多唱歌、塗鴉、動手玩',
  財帛: '壓歲錢從小存起來', 疾厄: '每天活動身體，底子就打得好', 遷移: '多帶出門看看新的地方', 僕役: '多約玩伴、多見親友',
  交友: '多約玩伴、多見親友', 官祿: '多念故事、多教新東西', 田宅: '多留時間全家在一起', 福德: '每天留一段安靜玩的時間', 父母: '多和爸媽、長輩親近',
};
/**
 * 學齡前弱的那一宮怎麼帶（接在「多從強項帶起；」後面）。以前套「○○方面多花時間陪」：
 * 「爸媽和長輩方面多花時間陪」像是叫人去陪長輩，「自己的狀態方面」讀不通；夫妻、財帛是長大以後的事，不挑
 */
const WEAK_TOT = {
  命宮: '鬧脾氣時先抱一抱、等一等', 兄弟: '和兄弟姊妹、玩伴一起玩時，大人多陪在旁邊', 子女: '玩沒玩過的東西時，大人多陪在旁邊',
  疾厄: '吃飯、睡覺的時間盡量固定', 遷移: '出門的行程排鬆一點，回家多休息', 僕役: '和玩伴一起玩時，大人多陪在旁邊', 交友: '和玩伴一起玩時，大人多陪在旁邊',
  官祿: '新的東西多重複幾次，不比快慢', 田宅: '家裡的擺設、作息少變動', 福德: '睡前多留一點時間安撫', 父母: '照顧的大人多碰面，做法講一致',
};
const FRIENDS_YOUNG = '同學、朋友的事不要一肩扛：交朋友多看一看，遇到不開心的事跟家人、老師說。';
const JI_FIX_YOUNG = {
  兄弟: '兄弟姊妹、同學之間：東西和責任分清楚，有話好好說，不翻舊帳。',
  夫妻: '感情是長大以後的事：現在先學會把感受說出口，不悶在心裡。',
  子女: '和比自己小的孩子相處：多一點耐心，先聽他說，不搶著管。',
  財帛: '零用錢來得快也去得快：從小記帳，先存一半再花。',
  遷移: '出門、校外活動多準備：行程先跟家人說好，交通注意安全。',
  僕役: FRIENDS_YOUNG,
  交友: FRIENDS_YOUNG,
  官祿: '讀書容易卡關、壓力大：按部就班、每天複習一點，卡住就問老師。',
  田宅: '家裡的事多留心：家裡有變動時多留時間適應，有心事跟家人說。',
  父母: '和爸媽、老師的溝通多一點耐心：先聽完再回應，有事當面說。',
};
// 化祿那一宮怎麼用（大人是「多投入在錢」這種）：孩子講現在做得到的事
const LU_DO_YOUNG = {
  命宮: '多培養自己的長處和興趣', 兄弟: '多和兄弟姊妹、同學一起做事', 夫妻: '多練習體貼身邊的人', 子女: '多創作、多動手做東西',
  財帛: '從小學管零用錢、存錢', 疾厄: '多運動，把身體底子打好', 遷移: '多出門、參加校外活動', 僕役: '多交朋友、參加團體活動',
  交友: '多交朋友、參加團體活動', 官祿: '多投入在讀書和才藝', 田宅: '多和家人相處', 福德: '多培養讓自己專心的興趣', 父母: '多向父母、師長請教',
};
// 看長輩（六十歲以上）：2026-12-18 第十九輪用虛構的阿嬤（81 歲）、媽媽（64 歲）重現：「長輩和上司是福氣，出外發展是功課」
// 「兄弟和夥伴要多花心力／口頭的約定寫下來」「家和不動產方面，買房、裝修多比較」「換工作前先找好下一步」。
// 判斷不變；做法講長輩碰得到的：出門的安全、錢不借不保、大事和家人商量。命宮、夫妻、疾厄、福德的做法長輩也適用，照原句
const PALACE_DOMAIN_SHORT_OLD = { 兄弟: '兄弟姊妹和朋友', 遷移: '出外', 官祿: '手上的事', 父母: '長輩和文件' };
const FRIENDS_OLD = '朋友的事不要一肩扛：不借大錢、不做擔保，推銷和投資的邀約先和家人商量。';
const JI_FIX_OLD = {
  兄弟: '兄弟姊妹、老朋友之間：錢和責任分清楚，不借大錢、不作保。',
  子女: '對子女、孫子別操心太多：說一次就好，放手讓他們自己決定。',
  財帛: '錢來得快也去得快：照計畫花用、記帳，不借錢、不作保，大筆支出先和家人商量。',
  遷移: '出外、旅遊多準備：行程確認兩次，交通注意安全，有人同行更好。',
  僕役: FRIENDS_OLD,
  交友: FRIENDS_OLD,
  官祿: '手上的事容易卡關、壓力大：按部就班、留紀錄，量力而為，不一次攬太多。',
  田宅: '房子、家裡的事多謹慎：修繕、買賣多比較、多看合約，先和家人商量。',
  父母: '長輩、文件手續的事多一點耐心：先聽完再回應，文件多看一次再簽。',
};
const LU_DO_OLD = {
  兄弟: '多和兄弟姊妹、老朋友來往', 子女: '多和子女、孫子相處', 財帛: '好好規劃積蓄和花用', 疾厄: '多運動、把身體顧好',
  遷移: '多出門走走、旅遊', 僕役: '多和朋友來往', 交友: '多和朋友來往', 田宅: '多花時間把家裡打理好', 父母: '多和長輩、親戚來往',
};
const DOMAIN_SHORT_LIFE = withTot({ tot: PALACE_DOMAIN_SHORT_TOT, young: PALACE_DOMAIN_SHORT_YOUNG, old: PALACE_DOMAIN_SHORT_OLD });
const JI_FIX_LIFE = withTot({ tot: JI_FIX_TOT, young: JI_FIX_YOUNG, old: JI_FIX_OLD });
const LU_DO_LIFE = withTot({ tot: LU_DO_TOT, young: LU_DO_YOUNG, old: LU_DO_OLD });
/** 年紀段的表裡有沒有這一宮（work 沒有表，回 undefined 照大人） */
const byLife = (tables, life, p) => tables[life] && tables[life][bare(p)];
const dom = (p, life = 'work') => byLife(DOMAIN_SHORT_LIFE, life, p) || PALACE_DOMAIN_SHORT[bare(p)] || p;
const bare = (p) => (p && p !== '命宮' ? p.replace(/宮$/, '') : p);
const pal = (p) => (bare(p) === '命宮' ? '命宮' : `${bare(p)}宮`);
/** 化忌那一宮的做法（冒號後面那段；命宮、子女這類沒有冒號的照原句） */
const jiDo = (p, life = 'work') => {
  const t = byLife(JI_FIX_LIFE, life, p) || JI_FIX[bare(p)];
  return t ? afterColon(t) : '這方面多花心思、多留緩衝。';
};
const luDo = (p, life = 'work') => byLife(LU_DO_LIFE, life, p) || `多投入在${dom(p, life)}`;
const TONE_PLAIN = { good: '吉星多', bad: '煞星（帶來壓力的星）偏多', mid: '吉星、煞星差不多' };
const JI_PLAIN = '化忌不是壞，主「執著」：在那件事上多花心思，成就也往往在那裡。';
/**
 * 紫微的叮嚀，現在這段運好或壞時：紫微卡的重點固定有一點「現在這十年（虛歲 34–43 歲）是順的十年」，常排進三行結論，
 * 叮嚀再從「虛歲 34–43 歲這 10 年走順運」講起，同一段運在畫面上講兩次（12/13 截圖）。
 * 所以叮嚀講重點沒講到的：好運走到幾歲、之後轉成什麼、轉之前要做完什麼。
 * 後面沒有轉折時，壓力段不寫走到幾歲（連著幾步都辛苦時會寫出「守到 81 歲」，嚇人），好運段超過 80 歲也不寫歲數
 */
const TURN = {
  good: (cur, nx) => (nx ? `大事趁虛歲 ${cur.to} 歲前做完：${nx.from} 歲起${nx.w === 'bad' ? '壓力多一點，到時守住就是贏' : '運勢轉平'}。`
    : `${cur.to <= 80 ? `好運一路走到虛歲 ${cur.to} 歲` : '這步好運走得長'}：想做的大事趁現在做，拼一下就有成果。`),
  bad: (cur, nx) => (!nx ? '這段運要穩著走：顧好身體和存款，守住就是贏。'
    : nx.w === 'good' ? `現在守住就是贏：虛歲 ${nx.from} 歲起轉順，到時放手做。` : `現在顧好身體和存款：虛歲 ${nx.from} 歲起就鬆一口氣。`),
};
// 孩子（未滿 18 歲）的叮嚀：不講「大事趁…做完」「顧好存款」「多存糧」，講把身體、讀書的底子打好（2026-12-17）
// 學齡前（2027-01-02）：同一套轉折，基本功、讀書的底子換成作息和身體，做的人是大人
const KID_TURN = withTot({
  tot: { base: '多帶著玩、多帶著試', good: '多看、多玩，興趣就是本錢', bad: '身體和作息', go: '想教的到時多教', prep: '現在把身體和作息顧好', flat: FLAT.tot },
  young: { base: '把基本功練紮實', good: '多試、多學，興趣就是本錢', bad: '身體和讀書的底子', go: '到時放手做', prep: '現在把身體和讀書的底子打好', flat: FLAT.young },
});
const TURN_YOUNG = {
  good: (cur, nx, K) => (nx ? `趁虛歲 ${cur.to} 歲前${K.base}：${nx.from} 歲起${nx.w === 'bad' ? '壓力多一點，底子好就撐得住' : '運勢轉平'}。`
    : `好運一路走到虛歲 ${cur.to} 歲：${K.good}。`),
  bad: (cur, nx, K) => (!nx ? '這段運要穩著走：顧好身體和作息，一步一步來。'
    : `現在把${K.bad}顧好：虛歲 ${nx.from} 歲起${nx.w === 'good' ? `轉順，${K.go}` : '就鬆一口氣'}。`),
  mid: (spans, K) => {
    const label = (sp) => `虛歲 ${sp.from}–${sp.to} 歲這 ${sp.to - sp.from + 1} 年`;
    const good = spans.find((sp) => sp.w === 'good');
    if (good) return `${label(good)}走順運：現在先打底，不用急。`;
    const bad = spans.find((sp) => sp.w === 'bad');
    if (bad) return `${label(bad)}壓力多一點：${K.prep}，到時穩得住。`;
    return K.flat;
  },
};
// 長輩（六十歲以上）的叮嚀：不講「大事趁…做完」「拼一下就有成果」「顧好存款」，講身體、積蓄和想做的安排
// （2026-12-18 第十九輪：八十一歲的阿嬤（虛構）「這步好運走得長：想做的大事趁現在做，拼一下就有成果」）。
// 好壞的段落、轉運的歲數照算；現在平平時和八字長輩同一套（luckClosing 傳 FLAT.old、PREP.old）
const TURN_OLD = {
  good: (cur, nx) => (nx ? `想去的地方、想見的人，趁虛歲 ${cur.to} 歲前安排：${nx.from} 歲起${nx.w === 'bad' ? '壓力多一點，身體顧好就守得住' : '運勢轉平'}。`
    : `${cur.to <= 80 ? `好運一路走到虛歲 ${cur.to} 歲` : '這步好運走得長'}：身體顧好，好運才用得上。`),
  bad: (cur, nx) => (!nx ? '這段運要穩著走：顧好身體和積蓄，守住就是贏。'
    : nx.w === 'good' ? `現在守住就是贏：虛歲 ${nx.from} 歲起轉順，日子輕鬆一點。` : `現在顧好身體和積蓄：虛歲 ${nx.from} 歲起就鬆一口氣。`),
};
/**
 * 老師叮嚀（紫微）：現在起的大限接成段。大限照紫微的排法是虛歲，標「虛歲」；看得到的字寫「大運」不寫「大限」（術語）。
 * decades：ziweiSummary 的 decades（from、to、tone、current），照起始歲數排；後面的段只看虛歲 75 歲以前開始的。
 * 現在好或壞時用 TURN（講轉折，不重講現在這十年）；現在平平時和八字共用 luckClosing（找後面的好運或壓力段，本來就不重講現在）
 * young：被看的人未滿 18 歲，用 TURN_YOUNG（同樣的轉折，做法換成孩子的；tot：未滿 6 歲，做法講給大人聽）；old：六十歲以上，用 TURN_OLD
 */
export function decadeClosing(decades, { young = false, old = false, tot = false } = {}) {
  const i = (decades || []).findIndex((d) => d.current);
  // 孩子還沒走第一步大限（童限）：從第一步講起，沒有「現在這十年」可講
  if (i < 0 && !(young && decades && decades.length)) return '';
  const spans = mergeSpans(decades.slice(Math.max(i, 0)).map((d) => ({ w: d.tone, from: d.from, to: d.to }))).filter((sp, k) => k === 0 || sp.from <= 75);
  const K = tot ? KID_TURN.tot : KID_TURN.young;
  if (i < 0) return TURN_YOUNG.mid(spans, K);
  const [cur, after] = spans;
  if (young) return cur.w === 'good' ? TURN_YOUNG.good(cur, after, K) : cur.w === 'bad' ? TURN_YOUNG.bad(cur, after, K) : TURN_YOUNG.mid(spans, K);
  const turn = old ? TURN_OLD : TURN;
  if (turn[cur.w]) return turn[cur.w](cur, after);
  return luckClosing(spans, (sp) => `虛歲 ${sp.from}–${sp.to} 歲這 ${sp.to - sp.from + 1} 年`, (sp) => `虛歲 ${sp.from} 歲`, cur.to <= 50, old ? { flat: FLAT.old, prep: PREP.old } : {});
}
/** 結論要短（40 字內）：太長就在 36 字前最後一個頓號切開 */
function shortClause(t) {
  if (t.length <= 36) return t;
  const cut = t.lastIndexOf('、', 36);
  return cut > 8 ? t.slice(0, cut) : t.slice(0, 36);
}

/**
 * 紫微老師卡「先天條件」「強項」那兩點怎麼做（判斷照算）。長輩不講「把擅長的事做深」「比到處試有效」（第十九輪），
 * 學齡前講大人怎麼帶；沒列的照上班年紀講
 */
const MING_SO = {
  work: {
    milled: '遇到挫折當磨練，不急著換方向；把一兩件擅長的事做深。', guard: '條件好更要選對方向，不在老地方跌倒。',
    good: '順著命宮主星的個性去發揮，事半功倍。', hard: '先把基本功和身體顧好，穩穩累積，比到處試有效。',
    strong: (weak) => `重要的事多借助強項${weak ? `；${weak}方面多準備、不硬撐` : ''}。`, again: '重要的決定多留緩衝',
    lesson: '一生的功課', reward: '壓力大，也做得出成績',
  },
  tot: {
    milled: '一時做不到不急著幫忙做完：抱一抱，陪著再試一次。', guard: '條件好更要養好習慣：作息和規矩從小立。',
    good: '順著孩子的個性陪著玩、陪著試，事半功倍。', hard: '先把作息和身體顧好，一樣一樣慢慢教，比什麼都學有效。',
    strong: (weak) => `多從強項帶起${weak ? `；${weak}` : ''}。`, again: '大人多花時間陪',
    lesson: '平常就要多留意的', reward: '要多費心，費了心就看得到成果',
  },
  young: { again: '卡住就找家人、老師商量' },
  old: { milled: '遇到不順當磨練，不急著改變，一件一件慢慢來。', hard: '先把身體顧好，凡事慢慢來、穩穩過。', again: '重要的決定和家人商量' },
};

/**
 * @param {{name?:string, natalJi?:{star:string, palace:string}|null, yearJi?:{star:string, palace:string}|null, year?:number,
 *   summary?:object|null, mingTone?:'good'|'mid'|'bad'|null, pattern?:{name:string, tone:string}|null, birthYear?:number|null}} o
 *   summary：ziweiSummary 的結果；有給就逐點讀盤（命宮主星、三方四正和格局、生年祿忌、強弱宮、現在的大限、今年的化忌）；
 *   year：國曆年（流年化忌那一年）；birthYear：國曆出生年（bazi.birthYear），有給才在年份後面括號實歲。
 *   大限的歲數照紫微的排法是虛歲，結論裡標「虛歲」，和年份後面的實歲分開。
 *   life：被看的人今年的年紀段（age.js 的 lifeAt）；孩子（young）的宮管的事、做法、叮嚀講孩子做得到的，
 *   今年的化忌落在夫妻宮（感情）不列；判斷不變。summary 要用同一個 life 算（ziweiSummary 的 life）
 */
export function ziweiMaster({ name = '你', natalJi = null, yearJi = null, year = null, summary = null, mingTone = null, pattern = null, birthYear = null, life = 'work' }) {
  const W = who(name);
  const young = isKid(life);
  const tot = life === 'tot';
  const old = life === 'old';
  const M = { ...MING_SO.work, ...MING_SO[life] };
  const D = (p) => dom(p, life);
  const J = (p) => jiDo(p, life);
  const points = [];
  const why = [];
  // 流年只寫國曆年和歲數、不寫干支：year 是國曆年，一月還沒過立春時紫微的流年還是上一年的干支，寫了會對不上
  const yearLabel = year ? yearIn(year, birthYear) : '今年';
  let verdict;
  let badge = null;
  let closing = '';
  if (summary) {
    const S = summary;
    const [first, ...rest] = S.ming.text.split(/(?<=[，。])/);
    const firstClause = shortClause(first.replace(/[，。]$/, ''));
    const stars = S.ming.stars.join('、');
    // 斷語講總評（先天條件、命宮主星的個性），三行結論講細節（福氣和功課、強項、這十年、今年）：
    // 斷語講過的第 1、2 點標 inVerdict，三行結論不再列（2026-12-15：斷語「底子好、過程多磨：…聰明反應快…；感情是福氣，錢是功課」
    // 把三行標題接起來講了一遍）。完整解讀照樣列
    // 1. 命宮：個性（結論）← 命宮坐什麼主星（證據）
    points.push({
      tone: 'info', inVerdict: true, claim: firstClause,
      // 命宮沒有主星時不說「坐的是」：命盤上命宮是空的，借對宮的星來看（第二十七輪）
      because: `命宮（紫微 12 宮裡代表「${W}這個人」的宮）${S.ming.borrowed ? `沒有主星，借對宮的${stars}來看` : `坐的是${stars}`}。${rest.length ? `這組星也主：${rest.join('')}` : ''}`,
    });
    // 2. 先天條件：三方四正和格局一起講（吉格配上煞星多，是「底子好、過程要磨」，不是單純的好或壞）
    const pg = pattern && pattern.tone === 'good';
    const pb = pattern && pattern.tone === 'bad';
    const sanfang = `命宮的三方四正（命宮連同對宮和兩個三合宮一起看）${TONE_PLAIN[mingTone] || '吉星、煞星差不多'}`;
    const pat = pattern ? `；命宮格局是${pattern.name}${pg ? '（吉格）' : pb ? '（要小心的格局）' : ''}${pattern.text ? `：${pattern.text}` : '。'}` : '。';
    // 斷語先總評（口吻範本）：命宮三方四正的吉煞和格局是算好的，平平的不評，不是每個人都說好命。有總評時第 2 點就是斷語講的那句
    const open = mingTone === 'good' ? (pb ? '條件好' : '底子好') : mingTone === 'bad' ? (pg ? '底子好、過程多磨' : '先苦後甘') : '';
    const inV = !!open;
    if (mingTone === 'bad' && pg) points.push({ tone: 'info', inVerdict: inV, claim: '底子好，過程多磨練', because: `${sanfang}${pat}`, so: M.milled });
    else if (mingTone === 'good' && pb) points.push({ tone: 'info', inVerdict: inV, claim: `條件好，但防${pattern.name}`, because: `${sanfang}${pat}`, so: M.guard });
    else if (mingTone === 'good') points.push({ tone: 'good', inVerdict: inV, claim: '先天條件好', because: `${sanfang}${pat}`, so: M.good });
    else if (mingTone === 'bad') points.push({ tone: 'bad', inVerdict: inV, claim: '先天較辛苦，靠後天越走越好', because: `${sanfang}${pat}`, so: M.hard });
    else if (pattern) points.push({ tone: pg ? 'good' : pb ? 'bad' : 'info', claim: `命宮格局：${pattern.name}`, because: `${sanfang}${pattern.text ? `；${pattern.text}` : '。'}` });
    // 3. 生年化祿、化忌：福氣和功課
    const lu = S.mutagens.find((m) => m.mutagen === '化祿');
    const ji = S.mutagens.find((m) => m.mutagen === '化忌');
    if (lu && ji) {
      const same = bare(lu.palace) === bare(ji.palace);
      const luji = same ? `${D(lu.palace)}是最大的福氣，也是最放不下的地方` : `${D(lu.palace)}是福氣，${D(ji.palace)}${tot ? '要多留意' : '是功課'}`;
      const cross = [
        S.weak.includes(lu.palace) ? `不過${pal(lu.palace)}的三方四正偏弱：機會會來，要把握、不揮霍` : '',
        S.strong.includes(ji.palace) ? `${pal(ji.palace)}的三方四正夠強：${M.reward}` : '',
      ].filter(Boolean);
      points.push({
        tone: 'info', claim: luji,
        because: `生年四化（出生年的天干讓四顆星起變化）：化祿（好運、順利的記號）落在${pal(lu.palace)}，化忌（卡關、放不下的記號）落在${pal(ji.palace)}${cross.length ? `；${cross.join('；')}` : ''}。${JI_PLAIN}`,
        so: same ? `${luDo(lu.palace, life)}，同時${J(ji.palace)}` : `${luDo(lu.palace, life)}；${D(ji.palace)}方面，${J(ji.palace)}`,
      });
    } else if (ji || natalJi) {
      const j = ji || natalJi;
      points.push({ tone: 'bad', claim: `${D(j.palace)}是最要用心的功課`, because: `出生年的化忌（卡關、放不下的記號）落在${pal(j.palace)}。${JI_PLAIN}`, so: J(j.palace) });
    } else if (lu) {
      points.push({ tone: 'good', claim: `${D(lu.palace)}是福氣`, because: `出生年的化祿（好運、順利的記號）落在${pal(lu.palace)}。`, so: `${luDo(lu.palace, life)}。` });
    }
    // 4. 強弱宮：每一宮的三方四正吉星多（強）或煞星多（弱）
    if (S.strong.length) {
      // 孩子的弱宮是夫妻宮（感情）時不叫他「多準備」，改看下一個弱宮；學齡前連財帛宮（將來的財運）也跳過
      const skip = tot ? ['夫妻', '財帛'] : young ? ['夫妻'] : [];
      const weakDo = S.weak.find((p) => !skip.includes(bare(p)));
      points.push({
        tone: 'info', claim: `強項：${S.strong.slice(0, 3).map(D).join('、')}`,
        because: `${S.strong.slice(0, 3).map(pal).join('、')}的三方四正吉星多${S.weak.length ? `；${S.weak.slice(0, 3).map(pal).join('、')}煞星偏多，要多花心力` : ''}。`,
        so: M.strong(weakDo ? (tot ? WEAK_TOT[bare(weakDo)] : D(weakDo)) : ''),
      });
    }
    // 5. 現在的大限（歲數是虛歲）
    const now = S.decades.find((d) => d.current);
    if (now) {
      points.push({
        ...decadeSpan(`虛歲 ${now.from}–${now.to} 歲`),
        tone: now.tone === 'good' ? 'good' : now.tone === 'bad' ? 'bad' : 'info',
        claim: `現在這十年（虛歲 ${now.from}–${now.to} 歲）${{ good: '是順的十年', bad: '是辛苦的十年', mid: '是平穩的十年' }[now.tone] || '是平穩的十年'}`,
        because: `大限（紫微每 10 年走一宮）現在走到${pal(now.palace)}，這一宮的三方四正加上這十年的四化，${TONE_PLAIN[now.tone] || '吉星、煞星差不多'}。`,
        so: `重心放在${now.focus.replace(/。$/, '')}。`,
      });
    }
    // 細節：身宮、化權、化科（重點沒講到的）
    if (S.body) why.push({ tone: 'info', text: S.body.text });
    for (const m of S.mutagens.filter((x) => x.mutagen === '化權' || x.mutagen === '化科')) if (m.text) why.push({ tone: 'info', text: m.text });
    // 福氣和功課（第 3 點）留給三行結論講，連做法一起；斷語只講總評和個性
    // 七殺在八字是十神的名稱（看得到的字不用術語）：斷語不點這顆星的名字，星名留在「為什麼」。
    // 2026-12-17 掃 2009～2024 年出生的盤才抓到：命宮坐七殺的人斷語寫「命宮坐七殺」，以前的測試盤剛好都沒有
    const named = stars && !/七殺/.test(stars);
    const seat = named ? `命宮${S.ming.borrowed ? '沒有主星，借對宮的' : '坐'}${stars}` : stars ? '命宮主星' : '';
    verdict = open
      ? `${W}的命${open}：${named ? `${seat}，` : ''}${firstClause}。`
      : `${seat ? `${W}的${seat}：` : ''}${firstClause}。`;
    closing = decadeClosing(S.decades, { young, old, tot });
    // 徽章緊接著斷語「命宮沒有主星，借對宮的…」：借來的星標「借」，不寫成命宮自己坐的星（第二十七輪）
    badge = S.ming.stars.length ? `命宮${S.ming.borrowed ? '借' : ''}${S.ming.stars.join('')}` : null;
  } else {
    // 沒有命盤摘要時斷語只講得出化忌這一點：斷語連做法一起講，這一點不再進三行結論
    if (natalJi && natalJi.palace) {
      points.push({ tone: 'bad', inVerdict: true, claim: `${D(natalJi.palace)}是這一生最要用心的功課`, because: `出生年的天干讓${natalJi.star}化忌（卡關、放不下的記號），落在${pal(natalJi.palace)}。${JI_PLAIN}`, so: J(natalJi.palace) });
    }
    verdict = natalJi && natalJi.palace
      ? `${D(natalJi.palace)}是${W}一生的功課，也是修練場：${J(natalJi.palace)}`
      : `${W}的四化分布平均，沒有特別卡的地方：照命宮主星的個性去發揮。`;
  }
  // 6. 今年的化忌（孩子今年的化忌在夫妻宮講的是感情，這一年不列）
  if (yearJi && yearJi.palace && !(young && bare(yearJi.palace) === '夫妻')) {
    const same = natalJi && bare(natalJi.palace) === bare(yearJi.palace);
    // 學齡前的財帛宮叫「將來的財運」，接在今年後面讀不通（「2026 年（4 歲）將來的財運要多花心力」）：這一年講現在做得到的
    const about = tot && bare(yearJi.palace) === '財帛' ? '教孩子愛惜東西' : D(yearJi.palace);
    points.push({
      ...yearSpan([year], { birthYear }),
      tone: 'bad', claim: `${yearLabel}${about}要多花心力`,
      because: `${yearLabel}的流年化忌（卡關的記號）是${yearJi.star}，落在${W}的${pal(yearJi.palace)}${same ? '，和出生的化忌同一宮，今年更明顯' : ''}。`,
      // 和出生的化忌同一宮時，那一宮的做法已經看得到（斷語或福氣和功課那一點），這裡不再講一次。
      // 孩子不講「重要的決定」（第十九輪掃 2009 年出生的盤），長輩的大事和家人商量（和流年沖剋的長輩講法同一句）
      so: same ? `和${M.lesson}是同一件事：今年加倍用心，${M.again}。` : J(yearJi.palace),
    });
  }
  return {
    badge,
    verdict,
    closing,
    points: withSpan(points.slice(0, 6), natalSpan()),
    why,
    remedies: [],
    boosts: [],
    combos: [
      { label: '綜合解讀', why: '八字、紫微、星盤一起看，哪些說法一致', go: ['destiny', { tool: 'reading' }] },
      { label: '人生時間軸', why: '每十年的運勢，和哪幾年要注意', go: ['destiny', { tool: 'liunian' }] },
    ],
  };
}

// ── 生命靈數：主命數、天賦數、九宮格的連線與空缺、太多的數字、流年數合起來講
// 交叉看的重點（台灣常見的看法，本 App 整理）：主命數在九宮格裡是空缺數 → 課題要從零練起；
// 天賦數在九宮格裡也空缺 → 天賦要刻意練才會出來；主命數在九宮格出現三次以上 → 特質強到容易過頭。
/** 九宮格每條連線：能力完整時怎麼用 */
const LINE_USE = {
  藝術線: '把創意做成作品：設計、寫作、拍照，讓別人看得到。',
  組織線: '主動接需要規劃的任務（活動、專案、行政），最容易被看見。',
  權力線: '爭取帶人、帶專案的機會；先聽團隊的意見再拍板。',
  物質線: '訂好存錢和資產的目標，這條線的人最做得到。',
  感情線: '用同理心幫人，但不要把別人的情緒全扛在自己身上。',
  智慧線: '把分析和規劃的能力用在學習、研究或幫人做決定。',
  事業線: '給自己一個長期目標，分階段完成，這條線的人最撐得住。',
  人緣線: '多參加社團、聚會，貴人常從人脈來。',
};
/** 天賦數在九宮格空缺時，每週可以練的小事 */
const TALENT_PRACTICE = { 1: '主動帶一件小事', 2: '當一次協調的角色', 3: '寫一篇文章或上台分享', 4: '把一件事從頭規劃到完成', 5: '嘗試一個新環境', 6: '照顧身邊的一個人', 7: '安靜讀完一本書', 8: '管一次預算', 9: '當一次志工' };
/** 學齡前：天賦空缺時陪著玩什麼（接在「平常多陪著玩（例如」後面）、連線怎麼用 */
const TALENT_PLAY = { 1: '讓孩子先選玩什麼', 2: '和玩伴輪流玩', 3: '唱歌、塗鴉、說故事', 4: '一起收玩具、排積木', 5: '去一個新的地方玩', 6: '幫忙拿東西給家人', 7: '安靜地翻圖畫書', 8: '幫忙做一件小事', 9: '把玩具分給別人玩' };
const LINE_PLAY = {
  藝術線: '多陪著唱歌、塗鴉，作品貼在牆上給大家看。', 組織線: '一起收玩具、排順序，讓孩子決定先收哪一樣。',
  權力線: '小事讓孩子決定：先穿哪件、先玩哪個。', 物質線: '一起把東西歸位、數一數，從小學會愛惜。',
  感情線: '大人說話放軟，難過的時候先抱一抱。', 智慧線: '問什麼都陪著找答案，圖畫書多備幾本。',
  事業線: '一次陪著做完一件事，做到就誇。', 人緣線: '多約玩伴、多見親友，人緣從小養起來。',
};
/** 流年數：今年具體要做的事 */
const PY_DO = {
  1: '立一個新目標、主動出擊，換跑道也宜在今年。',
  2: '多和人合作、耐心等時機，感情和夥伴關係多經營。',
  3: '多曝光、多創作，把作品和想法分享出去。',
  4: '踏實工作、整理財務和健康，打好下一階段的基礎。',
  5: '保持彈性：搬家、轉職、旅行的機會來了就接。',
  6: '多留時間給家人和伴侶，該兌現的承諾今年兌現。',
  7: '進修、研究、獨處思考，重大決定不衝動。',
  8: '爭取升遷、加薪，把努力換成實際成果。',
  9: '結束不適合的人事物，為下一個循環騰出空間。',
};
/**
 * 孩子、長輩的流年做法（和 reading.js 的 personalYearText 同一個分法；沒列的照大人版）：
 * 以前看六歲的小寶（虛構）寫「感情和夥伴關係多經營」、八十幾歲的人寫「爭取升遷、加薪」（2026-12-16）
 */
const PY_DO_LIFE = withTot({
  tot: {
    1: '帶去認識一兩樣新東西，一次一樣，慢慢加。',
    2: '多約玩伴、親友見面，玩的時候輪流來。',
    3: '孩子說什麼都回應，塗的、唱的都誇一句。',
    4: '吃飯、睡覺照同樣的時間，底子就穩。',
    5: '變動會多一點：作息照舊，換人照顧先一起玩幾次。',
    6: '多留時間陪孩子，答應孩子的事今年做到。',
    7: '安靜的時間留給孩子自己看、自己玩，不急著教。',
    8: '慢慢會的都誇一句，會了就讓孩子自己來。',
    9: '收一批用不到的玩具，一個舊習慣慢慢改掉。',
  },
  young: {
    1: '立一個新目標（才藝、運動或功課）主動去做，新的嘗試宜在今年。',
    2: '多和同學合作、耐心等結果，朋友之間多互相幫忙。',
    3: '多上台、多創作，把作品和想法分享給家人、同學看。',
    4: '功課和基本功踏實練、作息顧好，打好下一階段的基礎。',
    5: '新環境、新活動多去試；搬家或換班也適應得快。',
    6: '多陪家人、幫忙做家事，答應的事今年做到。',
    7: '多讀書、多觀察，留安靜的時間給自己，想清楚再決定。',
    8: '比賽、檢定主動參加，把努力換成看得到的成果。',
    9: '整理房間和用不到的東西，為下一個階段騰出空間。',
  },
  old: {
    1: '立一個新目標（學新東西、一項新興趣）主動去做，新的開始宜在今年。',
    4: '生活踏實過，家裡的帳目整理好、身體定期檢查，打好下一階段的基礎。',
    5: '保持彈性：搬家、旅行、新活動的機會來了就接。',
    8: '整理財務，把累積的成果收進來，該辦的事今年辦好。',
  },
});
/** 「工作與未來方向」的說明照年紀換：孩子講將來，長輩講擅長的領域（和綜合解讀同一個分法） */
const CAREER_WHY = withTot({ tot: '長大適合做什麼、現在陪著玩什麼', young: '將來可以做的工作、現在先練什麼', old: '擅長的領域、想找點事做時參考', work: '適合的工作、薪水和準備度' });

/**
 * @param {{name?:string, lp:object, grid:object, py:number, meanings:object, missingText:object, manyText:object, pyText:object, detail:object, life?:string}} o
 *   lp：lifePath；grid：grid；py：流年數（year 那一年的；year、birthYear 只用來標那一點講的是哪一年）；其他是 numerology.js、reading.js、reading-texts.js 的文字表（由畫面傳進來，這裡不載入）；
 *   life：今年的年紀段（age.js 的 lifeAt：tot、young、work、old），流年做法和工作的說法跟著換；
 *   meanings、missingText、manyText、pyText 要傳同一個年紀的說法（reading-texts.js 的 numberTexts、reading.js 的 personalYearText）；
 *   lineText：連線的說法（同一個 numberTexts 給的），不傳就用連線自己的原句
 */
export function numerologyMaster({ name = '你', lp, grid, py, year = null, birthYear = null, meanings, missingText, manyText, pyText, detail, life = 'work', lineText = (l) => l.text }) {
  const W = who(name);
  const tot = life === 'tot';
  const n = lp.number;
  const points = [];
  const why = [];
  const remedies = [];
  const boosts = [];
  const head = meanings[n].text.split('；');
  const lpMissing = grid.missing.includes(n);
  const lpMany = grid.many.includes(n);
  // 斷語講總評（是幾號、底子是什麼、空缺或太多），三行結論講細節（天賦、連線、今年）：斷語講過的點標 inVerdict，三行結論不再列
  // （2026-12-15：斷語「你是主命數 6「照顧者」：…」下面第一行又是「主命數 6「照顧者」：…」，同一句連看兩遍）。完整解讀照樣列
  // 1. 主命數
  points.push({
    tone: 'info', inVerdict: true, claim: `主命數 ${n}「${meanings[n].title}」：${head[0]}`,
    because: lp.total === n ? `生日的每個數字加起來是 ${n}，就是主命數（代表這輩子的主要課題）。` : `生日的每個數字加起來是 ${lp.total}，再化成個位數得 ${n}，就是主命數（代表這輩子的主要課題）。`,
    // 主命數在九宮格空缺時，功課是「從零練起」（下一點）；一般主命數的功課（例如 6「別把責任都扛在身上」）講的是特質太強，兩個說法相反，不能一起給
    so: !lpMissing && head[1] ? `${head[1].replace(/。$/, '')}。` : undefined,
  });
  // 2. 主命數在九宮格空缺，或出現太多次
  if (lpMissing) {
    const [desc, practice] = missingText[n].split('；');
    points.push({ tone: 'bad', inVerdict: true, claim: `主命數 ${n} 的課題要從零練起`, because: `生日的數字填進 1～9 的九宮格，${n} 一個都沒有，是空缺數（九宮格裡沒出現的數字）：${desc.replace(/。$/, '')}，要花比別人多的力氣，練成了就是${W}的招牌。`, so: tot ? practice : `${(practice || '').replace(/。$/, '')}；每天做一件和「${meanings[n].title}」有關的小事，一個月後回頭看。` });
  } else if (lpMany) {
    const [desc, fix] = manyText[n].split('平衡：');
    points.push({ tone: 'bad', inVerdict: true, claim: `${n} 的特質太強，防過頭`, because: `${n} 在生日數字裡出現 ${grid.counts[n]} 次（三次以上就是過旺）：${desc.trim()}`, so: fix || '提醒自己留一點彈性。' });
  }
  // 3. 天賦數：在九宮格也空缺的要刻意練
  const talent = [...new Set(lp.talent)].filter((t) => t >= 1 && meanings[t]);
  const gaps = talent.filter((t) => grid.missing.includes(t) && t !== n);
  if (talent.length) {
    const titles = talent.map((t) => `「${meanings[t].title}」`).join('和');
    points.push({
      tone: 'good', claim: `天賦是${titles}的能力`,
      because: `化成個位數之前的兩位數是 ${lp.total}（天賦數），其中的 ${talent.join('、')} 是天生不費力的能力${gaps.length ? `；但 ${gaps.join('、')} 沒有出現在${W}的生日數字裡，要${tot ? '有人陪著練' : '刻意練'}才出得來` : ''}。`,
      so: tot ? (gaps.length ? `平常多陪著玩（例如${TALENT_PLAY[gaps[0]]}），讓天賦從潛力變成本事。` : '多留時間讓孩子做喜歡的事，這項能力自己會長出來。')
        : gaps.length ? `每週固定練一次（例如${TALENT_PRACTICE[gaps[0]]}），讓天賦從潛力變成本事。` : `多接需要${titles}的事，最容易被看見。`,
    });
  }
  // 4. 九宮格的連線
  const L = grid.lines;
  if (L.length) {
    const text = lineText(L[0]);
    const firstClause = text.split('，')[0];
    points.push({
      tone: 'good', claim: `${L.map((l) => l.name).join('、')}：${firstClause}`,
      because: `生日的數字在九宮格裡連成一條線（${L.map((l) => `${l.name} ${l.nums.join('-')}`).join('、')}）：三個數字都有，這種能力是完整的${text.slice(firstClause.length).replace(/^，/, '：') || '。'}`,
      so: (tot && LINE_PLAY[L[0].name]) || LINE_USE[L[0].name] || '把這股能力用在長期的目標上。',
    });
    for (const l of L.slice(1)) boosts.push(`${l.name}（${l.nums.join('-')}）：${lineText(l)}`);
  } else {
    points.push({ tone: 'info', claim: '特質分散，彈性大', because: '生日的數字在九宮格裡沒有三個連成一條線，不偏向哪一種能力。', so: tot ? '什麼都讓孩子試一點，喜歡哪一樣再慢慢加。' : '多嘗試，再挑一個方向深耕。' });
  }
  // 5. 今年的流年數
  if (pyText[py]) points.push({ ...yearSpan([year], { birthYear, rule: YEAR_RULE.numerology, ...calendarYear(year) }), tone: 'info', claim: `今年是「${beforeColon(pyText[py])}」`, because: `流年數（生日的月、日加上今年的年份，一路加到個位數）今年是 ${py}。`, so: (PY_DO_LIFE[life] && PY_DO_LIFE[life][py]) || PY_DO[py] });
  // 細節：事業和感情的傾向、其他空缺和太多的數字
  // 孩子：工作是將來的事、感情是長大以後的事（和綜合解讀的標法一樣）；
  // 長輩：工作那段標「擅長的領域」（第二十五輪：以前七十六歲的人寫「事業：…」；和血型工具、綜合解讀同一套，age.js 的 OLD_WORK）
  const careerLine = isKid(life) ? `將來的工作：${detail[n].career}` : life === 'old' ? `${OLD_WORK.label}：${detail[n].career}` : `事業：${detail[n].career}`;
  why.push({ tone: 'info', text: `${careerLine}${isKid(life) ? '長大後的感情' : '感情'}：${detail[n].love}` });
  for (const m of grid.missing.filter((x) => x !== n && !gaps.includes(x)).slice(0, 3)) why.push({ tone: 'info', text: `缺 ${m}：${missingText[m]}` });
  for (const m of grid.many.filter((x) => x !== n)) {
    why.push({ tone: 'bad', text: `${m} 出現 ${grid.counts[m]} 次：${manyText[m].split('平衡：')[0]}` });
    remedies.push({ title: `${m} 太多：怎麼平衡`, steps: [manyText[m].split('平衡：')[1] || manyText[m]] });
  }
  // 一般的主命數：斷語連功課一起講（第 1 點不進三行結論，它的「怎麼做」就是功課）
  const verdict = `${W}是主命數 ${n}「${meanings[n].title}」${lpMissing ? '，但它在生日數字裡空缺，課題要從零練起' : lpMany ? `，${n} 又出現 ${grid.counts[n]} 次，特質太強，防過頭` : `：${head[0]}${head[1] ? `；${head[1].replace(/。$/, '')}` : ''}`}。`;
  // 老師叮嚀（口吻範本）：空缺講「練成了就是招牌」，太多講兩面（天賦和包袱是同一件事），其他講順著走。
  // 空缺、太多那一點斷語講過、不進三行結論，它的做法由叮嚀講（叮嚀不再從「課題要從零練起」「特質太強」講起：12/13 截圖同一句看三遍）
  const practice = lpMissing ? (missingText[n].split('；')[1] || '').replace(/。$/, '') : '';
  const fix = lpMany ? (manyText[n].split('平衡：')[1] || '').trim() : '';
  const closing = lpMissing ? `不用怕，慢慢${tot ? '陪' : '練'}${practice ? `：${practice}` : ''}；練成了就是${W}的招牌。`
    : lpMany ? `不用壓掉它，用在對的地方是天賦、用過頭才是包袱${fix ? `：${fix}` : '。'}`
      : `順著「${meanings[n].title}」的特質走，就是${W}最省力的路。`;
  return {
    closing,
    badge: `主命數 ${n}`,
    verdict,
    points: withSpan(points.slice(0, 6), natalSpan()),
    why,
    remedies: remedies.slice(0, 3),
    boosts,
    combos: [
      { label: '綜合解讀', why: '生命靈數和八字、星盤這些一起看，哪些說法一致', go: ['destiny', { tool: 'reading' }] },
      { label: '工作與未來方向', why: CAREER_WHY[life] || CAREER_WHY.work, go: ['destiny', { tool: 'career' }] },
    ],
  };
}

