// 各工具的「老師怎麼看」：今日、時運、流年、八字、紫微、生命靈數的老師卡文字。
// 畫面用 js/ui/master.js 的 masterCard 畫；這裡是純函式，可在 Node 測試（tests/master-texts.test.js）。
//
// 口吻（2026-12-12 使用者：「所有老師說的事情，我要像真的算命老師還有命理老師說的口吻一樣，要專業還有明確簡單」，
// 規範在 docs/specs/teacher-voice.md，lintMaster 和文案稽核共用 scripts/copy-rules.mjs 的規則）：
// - 斷語直接斷，不用「老師看你的…：」開場；依據寫干支、十神、神煞、宮位、星曜，術語第一次出現就接白話。
// - 用「主、宜、忌、防、利、逢」下斷語，不用猜測語（可能、或許、比較容易…）：拿不準的寫條件，不寫也許。
// - 不講程式怎麼算（分數、算出來、加總…）：以前寫「把干支和八字對照、看有沒有沖到」，讀起來像說明書，不像老師。
// - 年份後面括號實歲：2030（42 歲），用 age.js，出生年用 bazi.birthYear；紫微大限講虛歲時標「虛歲」，兩種歲數不混用。
//   沒給出生年（舊的呼叫端、只有星座的人）就只寫年份，不猜歲數。
// - 只改講法、不改判斷：哪個等級、哪一年、挑哪幾點，照原本的規則；明確是斷得清楚、做法具體，不是把機率說成必然。
//
// 結構（2026-11-29 使用者回饋「感覺在唸標題，反而還要看依據裡面才會講」定下來的）：
// - 重點（points）逐點講：結論 → 為什麼（這個人盤面上的具體證據）→ 怎麼做（命令句，最多兩件事）；
//   why 只留「怎麼看出來的」細節，不和重點重複（tests/helpers/copy-lint.js 會抓）。
// - 化解（remedies）只放重點裡沒講到的步驟；民俗做法（安太歲、六合生肖、喜用色與方位）標明是民俗，排在實際做法後面。
// - 不寫宿命、恐嚇或打包票的字（tests/wording.test.js 會檢查）。

import { SHENGXIAO, ZHI } from './calendar.js';
import { WEIGHTS } from './fortune-weights.js';
import { RELATION } from './warning-texts.js';
import { yearAge, yearsAge, spanAge, ageAt, lifeAt, OLD_WORK } from './age.js';
import { pickTop } from './master-pick.js';
import { natalSpan, decadeSpan, yearSpan, monthSpan, daySpan, withSpan, calendarYear, YEAR_RULE } from './span.js';
import { GAP_BAZI } from './data-gap.js';

/** 地支六合：民俗化解「沖」常用和自己六合的生肖 */
export const LIUHE = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
/** 和這個地支六合的生肖（例如屬馬＝午，六合是未＝羊） */
export const liuheAnimal = (zhi) => SHENGXIAO[ZHI.indexOf(LIUHE[zhi])];

/** 喜用五行怎麼補（傳統的補運做法：顏色、方位、數字、擺設、活動、作息） */
export const WX_BOOST = {
  木: { color: '綠色、青色', dir: '東方', nums: '3、8', items: '綠色植物、木頭家具', act: '早起散步、爬山、親近大自然', habit: '早睡早起、多伸展' },
  火: { color: '紅色、紫色、橘色', dir: '南方', nums: '2、7', items: '溫暖明亮的燈、紅色小物', act: '曬太陽、運動流汗、參加熱鬧的聚會', habit: '保持溫暖、少吃冰' },
  土: { color: '黃色、咖啡色、米色', dir: '中央、東北、西南', nums: '5、0', items: '陶瓷、石頭擺件、黃色系布置', act: '下廚、種花種菜、規律作息', habit: '三餐定時、顧好腸胃' },
  金: { color: '白色、金色、銀色', dir: '西方', nums: '4、9', items: '金屬擺件、白色系布置', act: '整理收納、做計畫、練深呼吸', habit: '常保環境乾淨、注意呼吸道' },
  水: { color: '藍色、黑色', dir: '北方', nums: '1、6', items: '魚缸、水耕植物、藍黑色系布置', act: '游泳、到海邊河邊走走、閱讀', habit: '多喝水、晚上好好休息' },
};

const who = (name) => (name && name !== '你' ? name : '你');
/** 斷語開頭的稱呼：看自己時不寫（「今天宜守不宜攻」比「你今天宜守不宜攻」像當面講），看家人朋友時帶名字 */
const lead = (name) => (who(name) === '你' ? '' : who(name));
const afterColon = (t) => { const i = t.indexOf('：'); return i >= 0 ? t.slice(i + 1) : t; };
const beforeColon = (t) => { const i = t.indexOf('：'); return i >= 0 ? t.slice(0, i) : t; };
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

// ── 今日（daily.dailyIndex 的 factors）
/**
 * 斷語：等級只看這個人自己（星座、八字、生命靈數），再看今天的重點講不講得通。
 * 以前只看等級，24 個虛構生日 × 180 天有 61.1% 的日子第一句和下面的重點打架（V2 第 4 輪 U5）：
 * 「諸事大吉…是出手的好日子」配「農民曆凶日，大事宜低調」、配「今天做事費力、易累」；
 * 「力氣容易用錯地方」配「今天做事順手、省力」。
 * 大吉只下總評，做法在下面各段，斷語再講一次就是同一句連看兩遍（2026-12-15）。
 * @param {string} level 大吉／小吉／平／宜守
 * @param {{big?:boolean, tired?:boolean, easy?:boolean, bad?:boolean}} o big：適合辦大事（農民曆不是凶日、沒沖生肖）；
 *   tired：做事費力（忌神日）；easy：做事省力（喜用日）；bad：重點裡有要小心的
 */
function dayHead(level, { big = true, tired = false, easy = false, bad = false }) {
  if (level === '大吉') {
    if (!big) return `運很旺，但不是辦大事的日子：${tired ? '挑幾件小事做就好' : '小事放手做'}。`;
    if (tired) return '大吉，只是力氣要省著用：挑最重要的先做。';
    return bad ? '大吉，是出手的好日子：該防的防好，其他放手做。' : '諸事大吉：天時人和都到位，是出手的好日子。';
  }
  if (level === '小吉') {
    if (!big) return `小吉，但不是辦大事的日子：照計畫走${tired ? '，不排滿' : '就順'}。`;
    return `小吉，照計畫走就順：${tired ? '一件一件來，不排滿' : '大事穩穩推，不貪快'}。`;
  }
  if (level === '宜守') return `宜守不宜攻：${easy ? '手上的事做得完，新的事先別開' : '力氣容易用錯地方'}，少衝、少吵、多休息。`;
  return '平平，守好例行的事：重要的決定隔一晚再定。';
}
/** 適不適合辦大事：農民曆凶日（大家都一樣）、沖生肖（個人）都不適合 */
const bigDay = (f) => !f.black && !(f.clash || []).includes('生肖');
/** 今日的第一句。老師卡和沒有八字時的「老師說今天」（today-story.js）用同一句 */
export function dayVerdict(daily, { name = '你', bad = false } = {}) {
  const f = daily.factors || {};
  return `${lead(name)}今天${dayHead(daily.level, { big: bigDay(f), tired: !!f.avoid, easy: !!f.favor, bad })}`;
}

/**
 * 今天的天干對日主是哪一種十神：結論、這種十神是什麼（白話，以日主為主詞，看家人時才不會寫成「生你的字」）、怎麼做。
 * topic：這一點講的是哪個面向——work 工作、money 財運、love 感情與人際、care 要小心；「老師說今天」照這個分段（today-story.js）
 */
const DAY_SHISHEN = {
  正印: { tone: 'good', topic: 'work', claim: '貴人到，宜請教、進修', role: '生日主的字，代表貴人和學習', so: '卡住的事今天開口問前輩或老師；上課、讀書排今天。' },
  偏印: { tone: 'info', topic: 'work', claim: '想法多，宜研究、獨處', role: '生日主的字，代表直覺和研究', so: '查資料、做規劃；想太多時先動手做一小步。' },
  正官: { tone: 'good', topic: 'work', claim: '宜照規矩辦正事', role: '剋日主但有規矩的字，代表制度和長官', so: '送件、開會、見長官排今天，照流程走。' },
  七殺: { tone: 'bad', topic: 'work', claim: '壓力大，別人的要求變多', role: '剋日主的字，代表壓力和挑戰', so: '做得到的先答應，做不到的講清楚何時能好；下班運動半小時，把壓力排掉。' },
  正財: { tone: 'good', topic: 'money', claim: '宜處理錢和正事', role: '日主剋的字，代表穩定的錢和正事', so: '對帳、談價格，把拖著的正事做完。' },
  偏財: { tone: 'good', topic: 'money', claim: '機會從人脈來，宜多走動', role: '日主剋的字，代表機會財和人脈', so: '多和人聊、回覆邀約，機會就在人脈裡。' },
  食神: { tone: 'good', topic: 'love', claim: '心情好、人緣好', role: '日主生出來的字，代表口福和表達', so: '聚餐、創作排今天，想法說出來。' },
  傷官: { tone: 'bad', topic: 'love', claim: '防口舌，說話易得罪人', role: '日主生出來的字，代表表達和反骨', so: '話說七分，批評留到明天；重要的訊息先存草稿，十分鐘後再送。' },
  比肩: { tone: 'info', topic: 'work', claim: '宜找朋友、同儕一起做', role: '和日主同五行的字，代表朋友和同儕', so: '找人一起做，比一個人硬撐順；分工先講清楚。' },
  劫財: { tone: 'bad', topic: 'money', claim: '防破財、防爭執', role: '和日主同五行、會搶資源的字，代表競爭和花錢', so: '不借錢、不作保；想買的東西先放購物車，明天再結帳。' },
};
// 看孩子、長輩時換掉的講法（2026-12-18 第十輪：看 6 歲的孩子寫「送件、開會、見長官排今天」「下班運動半小時」，
// 看 81 歲的長輩也一樣）。只換結論的字、怎麼做，孩子的正官、財、劫財另外換「代表什麼」（「代表制度和長官」對六歲的孩子不對）；
// 好壞（tone）和十神是哪一種字（剋日主、生日主…）不變。沒列的照上班年紀講（例如長輩的偏印「查資料、做規劃」本來就適用）。
// 面向（topic）跟著講法走：孩子的財星日講功課和人緣，不是錢；長輩的偏財日講找朋友
const DAY_SHISHEN_LIFE = {
  young: {
    正印: { claim: '貴人到，宜請教、學習', so: '不懂的地方今天問老師或爸媽；讀書、練習排今天。' },
    偏印: { so: '看書、做手作、自己研究；想太多時先動手做一小步。' },
    正官: { claim: '宜守規矩，把該做的做好', role: '剋日主但有規矩的字，代表規矩和師長', so: '該做的功課、練習今天做完，照老師的安排走。' },
    七殺: { so: '做得到的先答應，做不到的說清楚；出去跑跳半小時，把壓力排掉。' },
    正財: { topic: 'work', claim: '宜把正事做完', role: '日主剋的字，代表穩定的資源和該做的正事', so: '把拖著的功課做完，書包、房間收整齊。' },
    偏財: { topic: 'love', claim: '人緣好，宜多和人來往', role: '日主剋的字，代表人緣和機會', so: '和同學、朋友多玩在一起，參加活動。' },
    食神: { so: '畫畫、唱歌、做手作排今天，想法說出來。' },
    傷官: { so: '話說七分，生氣時先停十秒再開口。' },
    比肩: { claim: '宜找同學、朋友一起做', so: '找同學一起做、一起玩，輪流和分工先講好。' },
    劫財: { topic: 'care', claim: '防丟東西、防爭執', role: '和日主同五行、會搶資源的字，代表競爭和花費', so: '自己的東西收好，借出去記得拿回來；想買的東西先等一天。' },
  },
  old: {
    正印: { so: '想弄懂的事今天問家人或朋友；上課、看書排今天。' },
    正官: { so: '要辦的手續、申請排今天，照流程走。' },
    七殺: { so: '做得到的先答應，做不到的講清楚；出門走走半小時，把壓力排掉。' },
    正財: { so: '繳費、對帳，把拖著的正事辦完。' },
    偏財: { topic: 'love', claim: '宜多走動、找朋友', so: '多和朋友、鄰居聊，回覆聚會的邀約。' },
    比肩: { claim: '宜找朋友一起做', so: '找人一起做，比一個人硬撐順。' },
    劫財: { so: '不借錢、不作保；要匯錢的電話、訊息，先問過家人。' },
  },
};
/**
 * 今天的講法照年紀換：沖生肖時改期的事、出門的叮嚀、日支（上班年紀講「自己和另一半」）、逢合、黃道日、方位拿來做什麼、刑害。
 * areas：「老師說今天」三個面向的小標，孩子、長輩的叫法和時運同一套（PERIOD_LIFE：學業、人緣、辦事）；孩子不講財運。
 * easySo：做事順手那天做什麼
 */
const DAY_LIFE = {
  work: {
    areas: { work: '工作', money: '財運', love: '感情與人際' }, easySo: '手上的事趁今天做完，做起來快。',
    clashDo: '簽約、提案、告白能改期就改期', clashStep: '出門前把行程再確認一次，開車騎車放慢。',
    dayZhi: '自己和另一半的位置', dayZhiMain: '感情、情緒', dayZhiSo: '和另一半、家人說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。',
    harmonySo: '約人、談合作、請人幫忙，排今天。', goodDaySo: '送件、簽約、拜訪排今天。', dirUse: '談事情、見客戶',
    minor: {},
  },
  young: {
    areas: { work: '學業', love: '人緣' }, easySo: '功課、練習趁今天做完，做起來快。',
    clashDo: '出遠門、新的安排能改期就改期', clashStep: '出門前把東西再確認一次，上下學、過馬路多留意，大人多陪同。',
    dayZhi: '自己的位置', dayZhiMain: '情緒', dayZhiSo: '和家人、同學說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。',
    harmonySo: '約同學、請人幫忙，排今天。', goodDaySo: '報名、出遊、拜訪親友排今天。', dirUse: '出門、出遊',
    // 刑、害的解讀和建議和人生時間軸孩子那幾年同一句（lifeline-texts.js 的 WARN_LIFE.young，單元測試比對）；
    // 不 import 那個檔：它 25KB，這裡會被今日頁載入
    minor: {
      相刑: { claim: '防口舌是非、和人起摩擦', explanation: '傳統說「刑」是摩擦與規範壓力：和同學、朋友容易起摩擦，規定上的要求也多。', advice: '有摩擦先跟家人或老師說，說話保留三分。' },
      相害: { explanation: '傳統說「害」是暗中的阻礙：容易被誤會、被說閒話，說好的事被拖延。', advice: '話說清楚，有委屈跟家人說。' },
    },
  },
  old: {
    areas: { work: '辦事', money: '財運', love: '感情與人際' }, easySo: '要辦的事趁今天辦完，做起來快。',
    clashDo: '出遠門、辦大事能改期就改期', clashStep: '出門前把行程再確認一次；走路、上下樓梯、開車騎車都放慢。',
    harmonySo: '約朋友、請人幫忙，排今天。', goodDaySo: '辦手續、拜訪親友排今天。', dirUse: '出門走走、拜訪親友',
  },
};

/** 好的時辰（醒著的時段、黃道吉時、不沖生肖），最多兩個，例如「09:00–10:59、13:00–14:59」 */
function goodHours(hours) {
  if (!hours) return '';
  return hours.filter((x) => x.good && x.start >= '07:00' && x.start <= '21:00').slice(0, 2).map((x) => `${x.start}–${x.end}`).join('、');
}

// 刑、害、破的結論各用自己的字：以前四種都寫「容易…」，同一張卡每句都「容易」，讀起來像在猜
const MINOR_CLAIM = { 相刑: '防口舌是非、文書卡關', 自刑: '對自己太嚴，防鑽牛角尖', 相害: '防誤會、防說好的事被拖延', 相破: '防計畫被小事打亂' };

/**
 * @param daily dailyIndex 的結果（要有 factors）
 * @param {{name?:string, lucky?:object|null, hours?:object[]|null, dayGz?:string|null}} o lucky：luckyItems；hours：hourGuide；
 *   dayGz：今天的日干支（例如「丙午」，農民曆的 almanac().ganzhi.day）。沒給時從 factors.warnings 的期間取（有沖合刑害破的日子才有），
 *   再沒有就不寫干支，不猜；birth、today：出生日和今天，照今年的年紀換講法（孩子、長輩），沒給照上班年紀講
 */
export function dailyMaster(daily, { name = '你', lucky = null, hours = null, dayGz = null, birth = null, today = null } = {}) {
  const f = daily.factors || {};
  const W = who(name);
  const life = birth && today ? lifeAt(birth.y, today.y) : 'work';
  const L = { ...DAY_LIFE.work, ...DAY_LIFE[life] };
  const big = bigDay(f);
  // 適合主動出手的日子（大吉、小吉，又適合辦大事）才叫人推新的事；其他日子的好重點只講把手上的事做完、照說定的辦——
  // 以前「重要的決定隔一晚再定」下面接「想推的事今天推」「送件、簽約、拜訪排今天」，兩成的日子一頁兩種說法
  const push = big && (daily.level === '大吉' || daily.level === '小吉');
  const points = [];
  const remedies = [];
  const boosts = [];
  const hrs = goodHours(hours);
  const zhi = Number.isInteger(f.zodiacIndex) ? ZHI[f.zodiacIndex] : null;
  const ws = f.warnings || [];
  const fromWs = ws.find((w) => w.period && w.period.ganzhi);
  const gz = dayGz || (fromWs ? fromWs.period.ganzhi : null);
  // 「今天丙午日沖…」：知道日干支就寫在「為什麼」裡（老師講日子先講干支），不知道就講「今天的地支」。
  // 斷語和結論不寫干支（2026-12-13 使用者：術語收起來，平時只看老師說的結果），看得到的字一般人要看得懂
  const dayIs = gz ? `${gz}日` : '的地支';
  if (f.clash && f.clash.includes('生肖')) {
    points.push({
      tone: 'bad', topic: 'care', claim: '沖生肖，大事宜緩不宜急',
      because: `今天${dayIs}沖${W}的生肖（屬${f.animal}）：沖是兩個地支站在正對面互相衝撞，主變動，計畫容易被打亂。`,
      so: `${L.clashDo}；改不了，挑${hrs ? `今天的吉時 ${hrs} ` : '吉時表標「吉」的時段'}辦。`,
    });
    remedies.push({
      title: `化解：沖生肖（屬${f.animal}）`,
      steps: [
        L.clashStep,
        zhi ? `民俗做法：身上帶一個屬${liuheAnimal(zhi)}的小物（和屬${f.animal}六合），取「合」來緩和「沖」。` : null,
      ].filter(Boolean),
    });
  }
  const gan = gz ? gz[0] : '';
  if (f.avoid) {
    points.push({
      tone: 'bad', topic: 'care', claim: '今天做事費力、易累',
      because: `今天日干${gan}屬${f.avoid}，是${W}的忌神（對${W}不利的五行）${f.primary ? `；${W}需要的是「${f.primary}」` : ''}，同樣的事要多花力氣。`,
      so: '重要的事排在精神最好的時段，做完再檢查一次。',
    });
    const b = f.primary ? WX_BOOST[f.primary] : null;
    remedies.push({
      title: `化解：忌神日（${f.avoid}）`,
      steps: [
        b ? `穿戴${W}的喜用色（${b.color}），提醒自己今天放慢。` : '今天放慢，重要的事多檢查一次。',
        lucky ? `重要的事往今天的喜神方（${lucky.xi}）或財神方（${lucky.cai}）去辦。` : null,
        b ? `今天${b.habit}，身體是運的本錢。` : null,
      ].filter(Boolean),
      note: '喜用色和方位是傳統的補運做法，當成讓自己定下心的儀式。',
    });
  } else if (f.favor) {
    points.push({
      tone: 'good', topic: 'work', claim: '今天做事順手、省力',
      because: `今天日干${gan}屬${f.favor}，正是${W}的喜用（對${W}有幫助的五行），做事省力。`,
      so: push && life === 'work' ? '想推的事今天推，想談的事今天談。' : L.easySo,
    });
  }
  const ss = DAY_SHISHEN[f.shishen] && { ...DAY_SHISHEN[f.shishen], ...((DAY_SHISHEN_LIFE[life] || {})[f.shishen] || {}) };
  if (ss) {
    points.push({ tone: ss.tone, topic: ss.topic, claim: ss.claim, because: `今天日干${gan}對${W}的日主（八字裡代表${W}自己的字）是${f.shishen}（${ss.role}）。`, so: ss.so });
  }
  if (f.clash && f.clash.includes('日支')) {
    points.push({
      tone: 'bad', topic: 'love', claim: '防情緒起伏、和親近的人拌嘴',
      because: `今天${dayIs}沖${W}的日支（八字裡代表${L.dayZhi}），主${L.dayZhiMain}起波動。`,
      so: L.dayZhiSo,
    });
  }
  // 刑、害、破（比沖輕）：一天只講一條，和今日指數只扣一次一致
  if (f.minor && f.minor.length) {
    const m = f.minor[0];
    const pos = m.pillar === '日柱' ? `日支（${L.dayZhi}）` : `生肖（屬${f.animal}）`;
    const mt = { claim: MINOR_CLAIM[m.type], ...RELATION[m.type], ...(L.minor[m.type] || {}) };
    points.push({ tone: 'bad', topic: 'care', claim: mt.claim, because: `今天${dayIs}和${W}的${pos}${m.type}。${mt.explanation}`, so: mt.advice });
  }
  if (f.harmony && f.harmony.length) {
    const what = f.harmony.map((x) => (x === '日支' ? `日支（${L.dayZhi}）` : x)).join('、');
    // 「談合作」算辦大事：沖生肖、凶日那天不叫人排今天
    points.push({ tone: 'good', topic: 'love', claim: '逢合，談事、求人都順', because: `今天${dayIs}和${W}的${what}相合（互相吸引的組合），人和事都好說話。`, so: big ? L.harmonySo : L.harmonySo.replace('談合作、', '') });
  }
  // 農民曆的日子大家都一樣，標明白、放最後，不當成這個人自己的運（topic: day）。
  // 沖生肖那天不講黃道吉日：擇日先避沖，對這個人就不是辦事的好日子，一邊叫人改期、一邊叫人排今天會打架
  if (f.black) {
    points.push({
      tone: 'info', topic: 'day', claim: '農民曆凶日（大家都一樣），大事宜低調',
      because: `今天是${f.tianShen}黑道日（農民曆上辦大事不利的日子），講的是日子，不是${W}自己的運。`,
      so: hrs ? `大事挑今天的吉時（${hrs}）辦，動手前先寫下步驟。` : '大事挑吉時表標「吉」的時段辦，動手前先寫下步驟。',
    });
  } else if (f.tianShen && big) {
    points.push({ tone: 'good', topic: 'day', claim: '黃道吉日（大家都一樣），宜辦事', because: `今天是${f.tianShen}黃道吉日（農民曆上諸事順的日子），講的是日子，不是${W}自己的運。`, so: push ? L.goodDaySo : '早就說定的事排今天，新的決定不急。' });
  }
  // 好日子的方位（忌神日已經寫在化解裡，不重複）
  if (lucky && !f.avoid && (f.favor || daily.level === '大吉' || daily.level === '小吉')) {
    boosts.push(`今天喜神在${lucky.xi}、財神在${lucky.cai}：${L.dirUse}往這兩個方位去（民俗說法）。`);
  }
  return {
    life,
    areas: L.areas,
    dirUse: L.dirUse,
    badge: daily.level,
    verdict: dayVerdict(daily, { name, bad: points.some((p) => p.tone === 'bad') }),
    points: withSpan(points.slice(0, 6), daySpan('今天', today)),
    why: [],
    remedies: remedies.slice(0, 3),
    boosts,
    combos: [
      { label: '擇日', why: '重要的事挑哪一天辦（兩個人的事到「占卜→配對」看兩人都順的日子）', go: ['fortune', {}] },
      { label: '解惑', why: '卡在一件事時起一卦，看趨勢和做法', go: ['oracle', { panel: 'jiehuo' }] },
    ],
  };
}

// ── 時運（fortune.computeFortune 的結果）
const AREA_NAME = { love: '感情', career: '事業', money: '錢', health: '健康' };
/** 結論裡的講法：感情運、事業運、財運、健康運（「財運運」不能出現，所以不用 AREA_NAME 加「運」） */
const AREA_LUCK = { love: '感情運', career: '事業運', money: '財運', health: '健康運' };
// 化解的字不指向畫面上的哪張圖：以前寫「（看走勢）」，12/13 起走勢圖收在「看推算過程」裡，
// 這句又會出現在外面的「老師說」，看今日、明日時走勢只有一天，指過去也找不到「比較順的日子」
const AREA_FIX = {
  love: { title: '化解：感情運低', steps: ['少用訊息吵架，重要的話見面說。', '單身的人先把自己照顧好（運動、打扮、作息），好緣分才看得到你。', '有伴的人安排一次只有你們兩個的約會，聊聊最近的心情。'] },
  career: { title: '化解：事業運低', steps: ['重要的提案、面試、談判，挑運勢比較順的日子再談。', '手上的事列清單、照優先順序做完；低潮期不開新戰場。', '多問一句「你期待的是什麼」，少掉和主管、同事的誤會。'] },
  money: { title: '化解：財運低', steps: ['大額消費、投資、借貸、作保都先緩一緩。', '這段時間記帳，用不到的訂閱、月費砍掉。', '想投資先做功課，至少隔一週再決定。'] },
  health: { title: '化解：健康運低', steps: ['睡眠排第一：固定時間睡，睡前一小時不滑手機。', '運動、開車、騎車放慢，避免受傷。', '小毛病早點看醫生，不要硬撐。'] },
};
const AREA_USE = {
  love: '感情運旺：告白、約會、求婚，趁這段時間。',
  career: '事業運旺：提案、爭取升遷、談合作，就趁現在。',
  money: '財運旺：談加薪、訂理財計畫；投資照樣先做功課。',
  health: '精神好：開始一個運動習慣，或去做健康檢查。',
};
// 每個面向由哪幾顆星的角度決定（直接用時運的權重表，權重大的在前）：找得到是哪顆星讓它弱或強
const AREA_PLANETS = Object.fromEntries(['love', 'career', 'money', 'health'].map((a) => [a, Object.keys(WEIGHTS[a]).sort((x, y) => WEIGHTS[a][y] - WEIGHTS[a][x])]));
const PLANET_NAME = { Sun: '太陽', Moon: '月亮', Mercury: '水星', Venus: '金星', Mars: '火星', Jupiter: '木星', Saturn: '土星' };
const PLANET_ROLE = { Sun: '主自信和活力', Moon: '主情緒', Mercury: '主溝通和文書', Venus: '主感情和花錢', Mars: '主衝勁和火氣', Jupiter: '主機會和擴張', Saturn: '主責任和壓力' };
// 不順的行星相位：每顆星一句做法
const PLANET_FIX = {
  Saturn: '土星主壓力：責任拆小、一次做一件；這是打底的時候，不是放棄的時候。',
  Mars: '火星主火氣：脾氣上來先停十秒，用運動把多的精力消掉。',
  Mercury: '水星卡關：訊息、合約多確認一次，重要的事留文字紀錄。',
  Moon: '月亮主情緒起伏：先把心情穩住，再做決定。',
  Venus: '金星不順：感情、花錢易不如意，購物車先放一晚。',
  Sun: '太陽受壓：自信易受挫，不和人比，專心做自己的事。',
  Jupiter: '木星過頭：易太樂觀、答應太多，答應前先算時間和預算。',
};
/**
 * 時運看孩子（未滿 18 歲）、長輩（六十歲以上）的講法。2026-12-18 第十一輪用虛構的小寶（6 歲）、阿嬤（81 歲）跑 120 天：
 * 老師說寫「告白、約會、求婚，趁這段時間」「重要的提案、面試、談判，挑運勢比較順的日子再談」「大額消費、投資、借貸、作保都先緩一緩」
 * 「換工作、搬家、進修這類大事排在 N 月」。四運的分數和好壞照星座運勢算好的，只換名稱和做法：孩子的感情運講人緣
 * （金星、月亮管人緣和心情）、事業運講學業（和人生時間軸、紫微官祿宮孩子講讀書同一套）；長輩的事業運講辦事
 * （要辦的手續、申請，和今日長輩的正官「要辦的手續、申請排今天」同一套）。沒寫的照大人版。
 * note：水星逆行的提醒（星座運勢 fortune.js 的 notes）裡換掉的字。
 */
const PERIOD_LIFE = {
  young: {
    name: { love: '人緣', career: '學業' },
    luck: { love: '人緣運', career: '學業運' },
    four: '人緣、學業、財運、健康',
    fix: {
      love: { title: '化解：人緣運低', steps: ['和同學、朋友鬧彆扭先冷靜，和好的話當面說。', '作息、運動顧好，心情穩，和人相處就順。', '和家人聊聊最近的心情，心事不悶著。'] },
      career: { title: '化解：學業運低', steps: ['考試、比賽、上台報告的前一天把東西準備好、早點睡。', '功課列清單、照順序做完；累了先休息，不熬夜硬撐。', '聽不懂就問老師、問爸媽，和同學有誤會當面說清楚。'] },
      money: { title: '化解：財運低', steps: ['零用錢有計畫地花，想買的東西先等一天。', '零用錢記帳，知道錢花到哪裡。', '不借錢給同學，自己的東西收好。'] },
      health: { title: '化解：健康運低', steps: ['睡眠排第一：固定時間睡，睡前不看手機、平板。', '上下學、過馬路、騎腳踏車多留意，大人多陪同；運動、玩耍注意安全。', '不舒服早點跟大人說，早點看醫生。'] },
    },
    use: {
      love: '人緣運旺：交朋友、參加活動、和同學一起玩，趁這段時間。',
      career: '學業運旺：上台、比賽、學新東西，就趁現在。',
      money: '財運旺：存零用錢、學記帳，把好習慣養起來。',
      health: '精神好：多到戶外跑跳，養成運動習慣。',
    },
    // 「為什麼」裡行星主什麼：和今日孩子的「為什麼」一樣不講感情、花錢、文書（第十輪 KID_WHY_NO），和個人行運的金星同一套
    role: { Venus: '主人緣和零用錢', Mercury: '主溝通和學習' },
    planet: {
      Mercury: '水星卡關：訊息、作業、聯絡簿多確認一次，重要的事寫下來。',
      Venus: '金星不順：和朋友相處、花零用錢易不如意，別為了和人比而亂買。',
      Jupiter: '木星過頭：易太樂觀、答應太多，答應前先想想時間夠不夠。',
    },
    bigMonth: (best, worst) => `報名比賽、檢定，學新才藝，排在 ${best} 月；${worst} 月搬家、轉學這類大變動先緩一緩。`,
    desk: '用對你有幫助的五行布置家裡和書桌',
    note: [['簽約、溝通、交通安排', '作業、溝通、交通安排']],
  },
  old: {
    name: { career: '辦事' },
    luck: { career: '辦事運' },
    four: '感情、辦事、財運、健康',
    fix: {
      love: { title: '化解：感情運低', steps: ['少用訊息吵架，重要的話見面說。', '多和朋友、家人聚聚，作息和運動顧好，心情才穩。', '和另一半、家人安排一次出遊或吃飯，聊聊最近的心情。'] },
      career: { title: '化解：辦事運低', steps: ['要辦的手續、申請，挑運勢比較順的日子再辦。', '手上的事列清單、一件一件做完；不急著開始新的大計畫。', '和家人、朋友多問一句「你的意思是…」，少掉誤會。'] },
      money: { title: '化解：財運低', steps: ['大筆花費先緩一緩，錢不借人、不作保，留意詐騙。', '這段時間記帳，用不到的固定開銷砍掉。', '有人推銷投資、保險，先問過家人，至少隔一週再決定。'] },
      health: { title: '化解：健康運低', steps: ['睡眠排第一：固定時間睡，睡前一小時不滑手機。', '走路、上下樓梯、洗澡防滑多留意；開車、騎車放慢。', '小毛病早點看醫生，不要硬撐。'] },
    },
    use: {
      love: '感情運旺：和另一半、家人出遊、聚餐，趁這段時間。',
      career: '辦事運旺：要辦的手續、申請、拜訪，就趁現在。',
      money: '財運旺：把存款、保險整理一遍，錢放在穩的地方。',
    },
    planet: {
      Mercury: '水星卡關：訊息、文件多確認一次，重要的事寫下來。',
      Venus: '金星不順：和家人相處、花錢易不如意，想買的東西先放一晚。',
    },
    bigMonth: (best, worst) => `出遊、搬家、整理家裡這類大事排在 ${best} 月；${worst} 月不做重大決定。`,
    desk: '用對你有幫助的五行布置家裡',
    note: [['簽約、溝通、交通安排', '文件、溝通、交通安排']],
  },
};
const PERIOD_WORK = {
  name: AREA_NAME, luck: AREA_LUCK, four: '感情、事業、財運、健康', fix: AREA_FIX, use: AREA_USE, planet: PLANET_FIX, role: PLANET_ROLE,
  bigMonth: (best, worst) => `換工作、搬家、進修這類大事排在 ${best} 月；${worst} 月不做重大決定。`,
  desk: '用對你有幫助的五行布置家裡和辦公桌',
  note: [],
};
/** 時運的講法照年紀（age.js 的 lifeAt）：孩子、長輩蓋在大人版上面 */
function periodWords(life) {
  const L = PERIOD_LIFE[life];
  if (!L) return PERIOD_WORK;
  const over = (k) => ({ ...PERIOD_WORK[k], ...(L[k] || {}) });
  return { ...PERIOD_WORK, ...L, name: over('name'), luck: over('luck'), fix: over('fix'), use: over('use'), planet: over('planet'), role: over('role') };
}
const PERIOD_HEAD = [
  [75, '運勢旺：該衝就衝，好運是用出來的，不是存起來的。'],
  [60, '穩中有進：照計畫走，順的地方多出力、弱的地方守住。'],
  [45, '運勢平平：不求突破，練好基本功，等下一波順勢再衝。'],
  [0, '宜守不宜攻：少冒險、多準備，低潮打的底是下次翻身的本錢。'],
];

/** 時運斷語的短版（「運勢旺」「穩中有進」…）：今日的「老師說」和時運講法不同時，要說時運講的是哪一句 */
export function periodHead(score) {
  return beforeColon(PERIOD_HEAD.find(([min]) => score >= min)[1]);
}

/** 讓這個面向變弱（或變強）的那顆星：「火星在獅子座，與你的獅子座同座（合相）；火星主衝勁和火氣，這個相位是壓力」 */
function planetWhy(f, area, tone, role = PLANET_ROLE) {
  const hl = (f.highlights || []).find((x) => x.tone === tone && AREA_PLANETS[area].includes(x.key));
  if (!hl) return '';
  const n = PLANET_NAME[hl.key];
  return `${hl.text || `${n}角度${tone === 'bad' ? '不順' : '順'}`}；${n}${role[hl.key]}，這個相位是${tone === 'bad' ? '壓力' : '助力'}`;
}
/** 管這個面向的前三顆星：「金星、月亮、火星」 */
const planetsOf = (area) => AREA_PLANETS[area].slice(0, 3).map((k) => PLANET_NAME[k]).join('、');

/** 時運這張卡講的是哪一段：今天、明天、本週是日（一天一天看出來的），本月、今年照國曆的頭尾 */
function fortuneSpan({ period, dates }, label) {
  const [from, to] = dates && dates.length ? [dates[0], dates[dates.length - 1]] : [];
  if (period === 'year') return yearSpan(from ? [from.y] : [], { label, rule: YEAR_RULE.sky, ...calendarYear(from && from.y) });
  return period === 'month' ? monthSpan(label, from, to) : daySpan(label, from, to);
}

/**
 * @param f computeFortune 的結果；label 例如「本週」「今年」；name 稱呼（看別的星座時是星座名）；
 *   life：被看的人今年的年紀（age.js 的 lifeAt），孩子、長輩換講法；看別的星座是同星座都一樣的運勢，照大人版（不給）
 * @returns 老師卡的欄位，加上 notes：fortune.notes 照年紀換過字（「老師說」的提醒用這份）
 */
export function periodMaster(f, { label = '這段時間', name = '你', life = 'work' } = {}) {
  const W = periodWords(life);
  const s = f.scores;
  const points = [];
  const remedies = [];
  const areas = Object.keys(AREA_NAME).sort((a, b) => s[a] - s[b]);
  const weak = areas.filter((x) => s[x] < 45).slice(0, 2);
  const strong = [...areas].reverse().filter((x) => s[x] >= 70).slice(0, 2);
  // 兩個面向都偏弱時不能都說「最弱」（以前兩點都寫「最弱的一環」）：偏弱、旺是門檻判斷，相對弱、相對旺才是比出來的
  for (const a of weak) {
    const pw = planetWhy(f, a, 'bad', W.role);
    points.push({ tone: 'bad', claim: `${label}${W.luck[a]}偏弱`, because: `${pw || `管${W.name[a]}的${planetsOf(a)}角度都不順`}，${W.luck[a]}只有 ${s[a]} 分。`, so: W.fix[a].steps[0] });
    remedies.push({ title: W.fix[a].title, steps: W.fix[a].steps.slice(1) });
  }
  for (const a of strong) {
    const pw = planetWhy(f, a, 'good', W.role);
    points.push({ tone: 'good', claim: `${label}${W.luck[a]}旺`, because: `${pw || `管${W.name[a]}的${planetsOf(a)}角度都順`}，${W.luck[a]}到 ${s[a]} 分。`, so: afterColon(W.use[a]) });
  }
  // 四個面向都在中間時，至少講相對最弱和最好的（不然只剩一句斷語）
  if (points.length < 2) {
    const low = areas[0];
    const high = areas[areas.length - 1];
    if (!weak.includes(low)) {
      const pw = planetWhy(f, low, 'bad', W.role);
      points.push({ tone: 'info', claim: `${label}${W.luck[low]}相對弱`, because: `${W.four}四運裡，${W.luck[low]}最低（${s[low]} 分）${pw ? `：${pw}` : ''}。`, so: W.fix[low].steps[0] });
    }
    if (points.length < 2 && !strong.includes(high) && high !== low) {
      const pw = planetWhy(f, high, 'good', W.role);
      points.push({ tone: 'good', claim: `${label}${W.luck[high]}相對旺`, because: `${W.four}四運裡，${W.luck[high]}最高（${s[high]} 分）${pw ? `：${pw}` : ''}。`, so: afterColon(W.use[high]) });
    }
  }
  if (f.period === 'year' && f.worst && f.best && f.worst.m !== f.best.m) {
    // 看別的星座時 name 是星座名（「獅子座」），看家人時是名字：不能一律寫「你的本命星座」
    const natal = /座$/.test(name) ? name : `${who(name)}的本命星座`;
    points.push({
      ...monthSpan(`${f.best.m} 月、${f.worst.m} 月`),
      tone: 'info', claim: `${f.best.m} 月最順，${f.worst.m} 月宜守`,
      because: `今年的行星過運（運行中的行星和${natal}形成的角度）以 ${f.best.m} 月最和諧、${f.worst.m} 月最緊繃。`,
      so: W.bigMonth(f.best.m, f.worst.m),
    });
  }
  const hard = (f.highlights || []).filter((x) => x.tone === 'bad' && W.planet[x.key]).slice(0, 2);
  if (hard.length) remedies.push({ title: '化解：不順的行星角度', steps: hard.map((x) => W.planet[x.key]) });
  const [, v] = PERIOD_HEAD.find(([min]) => s.overall >= min);
  return {
    badge: s.overall >= 60 ? '順' : s.overall >= 45 ? '平' : '宜守',
    verdict: `${lead(name)}${label}${v}`,
    points: withSpan(points.slice(0, 6), fortuneSpan(f, label)),
    why: [],
    remedies: remedies.slice(0, 3),
    boosts: [],
    combos: [
      { label: '人生時間軸', why: '看未來 10 年、12 個月的起伏', go: ['destiny', { tool: 'liunian' }] },
      { label: '開運佈置', why: W.desk, go: ['destiny', { tool: 'fengshui' }] },
    ],
    notes: (f.notes || []).map((n) => W.note.reduce((t, [from, to]) => t.replace(from, to), n)),
  };
}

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
const TAISUI_FIX_LIFE = {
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
};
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
// why：干支和八字的喜忌、沖合、太歲合起來是助力多還是壓力多（等級本身照人生時間軸算好的，不重算）
const YEAR_LEVEL = {
  順: { tone: 'good', claim: '今年運勢順，宜主動爭取', why: '助力多、壓力少', so: '換跑道、談加薪、進修，排在今年。' },
  小順: { tone: 'good', claim: '今年小順，宜主動爭取', why: '助力多於壓力', so: '換跑道、談加薪、進修，排在今年。' },
  平: { tone: 'info', claim: '今年平穩，宜打基礎', why: '助力和壓力相當', so: '照自己的節奏走，把下一個好年要用的本事先練好。' },
  注意: { tone: 'bad', claim: '今年變動、壓力多，宜守成', why: '壓力多於助力', so: '守成為主：借貸、作保、衝動投資都避開。' },
  小心: { tone: 'bad', claim: '今年多重壓力疊加，宜守成', why: '好幾個壓力疊在一起，壓力明顯多於助力', so: '守成為主：借貸、作保、衝動投資都避開。' },
};
// 今年等級的孩子版、長輩版（等級照人生時間軸算好的，只換結論和做法）：六歲的小寶（虛構）以前寫「換跑道、談加薪、進修，排在今年」
const YEAR_LEVEL_LIFE = {
  young: {
    順: { claim: '今年運勢順，宜主動嘗試', so: '學才藝、參加比賽、交新朋友，排在今年。' },
    小順: { claim: '今年小順，宜主動嘗試', so: '學才藝、參加比賽、交新朋友，排在今年。' },
    注意: { claim: '今年變動、壓力多，宜求穩', so: '作息顧好、注意安全，搬家、轉學這類大事先緩一緩。' },
    小心: { claim: '今年多重壓力疊加，宜求穩', so: '作息顧好、注意安全，搬家、轉學這類大事先緩一緩。' },
  },
  old: {
    順: { claim: '今年運勢順，宜做想做的事', so: '出門走走、學新東西、和親友聚聚，排在今年。' },
    小順: { claim: '今年小順，宜做想做的事', so: '出門走走、學新東西、和親友聚聚，排在今年。' },
    平: { claim: '今年平穩，宜照自己的節奏', so: '照自己的節奏過日子，作息和身體顧好。' },
    注意: { so: '守成為主：大筆的錢不借人、不作保，留意詐騙。' },
    小心: { so: '守成為主：大筆的錢不借人、不作保，留意詐騙。' },
  },
};
// 月份、年份、12 年一輪、化解、叮嚀的做法照年紀講（哪幾個月、哪幾年怎麼挑不變）
const YEAR_DO = {
  work: {
    hardMonths: (span) => `重要的決定、簽約避開${span}；避不開就提早準備。`,
    goodMonths: '面試、簽約、提案、看房，排在這段。',
    goodYears: (span) => `換跑道、買房、創業這類大事，排在${span}。`,
    cycle: '那一年換工作、買房、結婚照樣能做：先準備、多問人，不衝動拍板。',
    remedy: ['健康檢查、保險先做好，把緩衝準備好。', '大決定前找一個信任的人聽聽意見，不一個人扛。'],
    calm: '今年穩穩走，把本事練好，機會來了接得住。',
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
};

/**
 * 一整年的化解（人生時間軸）。
 * @param {{name?:string, year:number, animal:string, zodiacZhi:string, taisui:string[], level:string, watchYears?:number[], goodYears?:number[],
 *   hardMonths?:string[], birthYear?:number|null, life?:string, ahead?:boolean}} o year：月曆上的今年（人生時間軸的老師卡）；hardMonths：接下來 12 個流月裡「小心」的那幾段；
 *   birthYear：國曆出生年（bazi.birthYear），有給才在年份後面括號實歲；life：今年的年紀（age.js 的 lifeAt），做法照年紀講；
 *   ahead：1 月到立春前（這一年的流年還沒開始），斷語在年份後面加「（2 月初立春起）」，和綜合解讀的「N 年重點」同一個寫法；
 *   opposite、sides：這一年八字和占星方向相反時，斷語後面、「為什麼」裡各補一句（lifeline-texts.js 的 oppositeText、sides.js 的 sidesText），一致就是空字串
 */
export function yearMaster({ name = '你', year, animal, zodiacZhi, taisui = [], level, watchYears = [], goodYears = [], hardMonths = [], goodMonths = [], birthYear = null, life = 'work', ahead = false, opposite = '', sides = '' }) {
  const W = who(name);
  const ya = animalOfYear(year);
  const gz = yearGz(year);
  const yg = yearWithGz(year, birthYear);
  const yv = ahead ? `${yg}（2 月初立春起）` : yg;
  const L = { ...(YEAR_LEVEL[level] || YEAR_LEVEL.平), ...((YEAR_LEVEL_LIFE[life] && YEAR_LEVEL_LIFE[life][level]) || {}) };
  const D = YEAR_DO[life] || YEAR_DO.work;
  // 今年整體的好壞就是斷語（順風年、平穩年、要用心的一年），三行結論不再列一次（inVerdict）；完整解讀照樣列
  const points = [{
    tone: L.tone, claim: L.claim, inVerdict: true,
    because: `${yg}的干支對照${W}的八字，論喜忌、沖合、太歲，再加土星、木星回歸：${L.why}${sides ? `（${sides}）` : ''}。`,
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
    points.push({ tone: 'good', claim: '今年不犯太歲', because: `今年${gz}，太歲在${sui}（屬${ya}），和${W}的生肖（屬${animal}）不沖、不刑、不害、不破，也不是本命年。`, so: '不用特別安太歲，照自己的計畫走。' });
  }
  if (kinds.length) {
    remedies.push({
      title: '民俗做法：安太歲',
      steps: [`農曆正月到廟裡安太歲，或在家裡擺屬${liuheAnimal(zodiacZhi)}的小擺件（和屬${animal}六合），取「合」來緩和。`, '紅色的貼身衣物、手鍊是常見的習俗，圖個安心。'],
      note: '民俗做法是提醒自己今年要穩；真正的化解是重點裡那些實際的做法。',
    });
  }
  if (level === '注意' || level === '小心') {
    remedies.push({ title: `化解：${level}的年份`, steps: D.remedy });
  }
  if (hardMonths.length) {
    const one = hardMonths.length === 1;
    // 流月是接下來 12 個月（人生時間軸的「接下來 12 個月」），會跨到明年，所以不寫「今年」
    points.push({
      ...monthSpan(hardMonths.join('、')),
      tone: 'bad', claim: `接下來 12 個月有 ${hardMonths.length} 個月要小心`,
      because: `${hardMonths.join('、')}：${one ? '這個' : `這 ${hardMonths.length} 個`}流月（以節氣換月的每個月干支）對${W}的八字壓力最重。`,
      so: D.hardMonths(one ? '這段' : '這幾段'),
    });
  }
  // 最順的月份（口吻範本：講國曆幾月幾日到幾月幾日，比「下半年」具體）。和要小心的月份同一份流月等級
  if (goodMonths.length) {
    const one = goodMonths.length === 1;
    points.push({
      ...monthSpan(goodMonths.join('、')),
      tone: 'good', claim: `最順：國曆 ${goodMonths.join('、')}`,
      because: `${goodMonths.join('、')}：${one ? '這個' : `這 ${goodMonths.length} 個`}流月（以節氣換月的每個月干支）對${W}的八字助力最多。`,
      so: D.goodMonths,
    });
  }
  if (goodYears.length) {
    const ys = [...goodYears].sort((a, b) => a - b);
    points.push({
      ...yearSpan(ys, { birthYear, rule: YEAR_RULE.bazi }),
      tone: 'good', claim: `運勢最旺：${yearsAge(ys, birthYear)}${Number.isInteger(birthYear) ? '' : ' 年'}`,
      because: `未來十年的流年裡，${ys.length === 1 ? '這一年' : '這幾年'}干支助力最多、壓力最少。`,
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
  const closing = level === '順' || level === '小順'
    ? '今年拼一下就有成果：想做的事別再拖。'
    : level === '平'
      ? (nextGood ? `${yearIn(nextGood, birthYear)}起放手做：今年穩穩走，不用急。` : D.calm)
      : (nextGood ? `今年穩住就是贏，${yearIn(nextGood, birthYear)}起再放手做。` : '今年穩住就是贏：大事多準備、多問人，不一個人扛。');
  const verdict = level === '順' || level === '小順'
    ? `${yv}是${W}的順風年：主動爭取，努力會有回報。`
    : level === '平'
      ? `${yv}是${W}的平穩年：照自己的節奏走，打好基礎等下一個好年。`
      : `${yv}${kinds.length ? `${kinds.join('、')}，` : ''}是${W}要用心的一年：提早準備、穩住不冒進，就能平安過。`;
  return {
    badge: level,
    verdict: verdict + opposite,
    closing,
    points: withSpan(points.slice(0, 7), yearSpan([year], { birthYear, rule: YEAR_RULE.bazi })),
    why: [],
    remedies: remedies.slice(0, 4),
    boosts: [],
    combos: [
      { label: '開運佈置', why: '今年的太歲方、五黃方怎麼避、怎麼擺', go: ['destiny', { tool: 'fengshui' }] },
      { label: '擇日', why: '大事挑順的日子辦', go: ['fortune', {}] },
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
const ROLE_NEED_LIFE = {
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
};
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
const ROLE_TOO_MUCH_YOUNG = {
  印: '想太多、依賴大人、光學不做', 比劫: '朋友起鬨就跟、東西借來借去、和人硬碰硬',
  財: '什麼都想試、心思分散', 官殺: '壓力太大、被管太多、功課扛不完',
};
export const tooMuchOf = (role, life = 'work') => (life === 'young' && ROLE_TOO_MUCH_YOUNG[role]) || ROLE_TOO_MUCH[role];
/** 太多時怎麼做（最多兩件事） */
const ROLE_TOO_MUCH_FIX = {
  印: '想到就先做一小步，學了就用，不要只想不做。',
  比劫: '不借錢、不作保；合夥前把錢和責任寫清楚。',
  食傷: '話說七分、批評留到隔天；先聽完別人的再表達。',
  財: '投資不貪多、只用閒錢；賺錢也要留休息的時間。',
  官殺: '把壓力拆小、學會說不，給自己固定的休息時間。',
};
// 孩子不講借錢作保、合夥、投資；六十歲以上不講「賺錢也要留休息的時間」。印、食傷、官殺的做法不分年紀
const ROLE_TOO_MUCH_FIX_LIFE = {
  young: { 比劫: '東西借人先講好怎麼還；朋友起鬨時先停一下再決定。', 財: '一次專心做好一件事；零用錢先存再花。' },
  old: { 財: '大額的錢不借出、不碰沒把握的投資；花大錢前和家人商量。' },
};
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
const ROLE_ASSET_LIFE = { young: { 印: '讀書的底子和長輩的提攜', 比劫: '朋友和同學', 財: '務實的眼光' }, old: { 印: '累積的經驗和身邊的貴人' } };
const assetOf = (role, life) => ((ROLE_ASSET_LIFE[life] || {})[role]) || ROLE_ASSET[role];
/** 十神最多的那一種，結論用白話講（十神名稱留在為什麼）：是助力時講好在哪，是負擔時講防什麼 */
const DOM_PLAIN = {
  印: { good: '貴人、長輩緣好，正好是助力', bad: '想得多、做得少，反成負擔' },
  比劫: { good: '朋友、夥伴多，正好是助力', bad: '身邊競爭多，防錢被分走' },
  食傷: { good: '才華、表達強，正好是助力', bad: '話多、太衝，防得罪人' },
  財: { good: '賺錢的眼光好，正好是助力', bad: '錢的事太多，反而守不住' },
  官殺: { good: '責任心強，正好是助力', bad: '壓力太重，防累垮' },
};
// 孩子：比劫、財講的是同學之間、想要的東西，不講錢被分走、賺錢的眼光（是助力還是負擔照算）
const DOM_PLAIN_YOUNG = {
  比劫: { good: '朋友、同學多，正好是助力', bad: '身邊競爭多，容易被拿來比較' },
  財: { good: '做事務實、看得到成果，正好是助力', bad: '想要的東西太多，心思容易分散' },
};
const domPlain = (role, life) => (life === 'young' && DOM_PLAIN_YOUNG[role]) || DOM_PLAIN[role];
// 2026-12-13 口吻範本（teacher-voice.md「口吻範本」）：同一個特質講好聽、講難聽兩面，缺點就不刺耳。
// 身強主有主見、身弱主隨和要人幫，是強弱本來的斷法（以前寫「防固執」「要有人支援」），只是換成兩面講；中和沒有偏，不硬湊缺點
const STRENGTH = {
  身強: { claim: '能量足、扛得住', so: '講好聽是有主見，講難聽是固執：大事接得住，重要的決定多聽一個人的意見。' },
  身弱: { claim: '能量偏弱，要有人支援', so: '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力和專業、找可靠的夥伴，不要一個人硬撐。' },
  中和: { claim: '能量不強不弱', so: '彈性大：順著最需要的五行走，事半功倍。' },
};
// 做法的孩子版、長輩版（兩面講的前半句不變）：身弱的「顧好體力和專業、找可靠的夥伴」孩子講功課和朋友，六十歲以上講家人朋友；
// 身強的「大事接得住，重要的決定多聽一個人的意見」孩子講自己的事肯扛、做決定前聽家人和老師的（第十八輪：六歲的小寶也寫「大事接得住」）
const SO_LIFE = {
  身弱: {
    young: '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力和功課、找可靠的朋友，不要一個人硬撐。',
    old: '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力，有事找可靠的家人朋友商量，不要一個人硬撐。',
  },
  身強: { young: '講好聽是有主見，講難聽是固執：自己的事肯扛，做決定前多聽家人、老師的意見。' },
};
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
const DM_ROLE_LIFE = {
  young: { 丁: '燭光照近不照遠，把一樣本事學精就會發光', 己: '田園要用心耕，適合照顧人，把事情慢慢養大' },
  old: { 丁: '燭光照近不照遠，把拿手的事做深就會發光' },
};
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
const YUN_DO_LIFE = {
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
};
const yunDo = (w, life) => ((YUN_DO_LIFE[life] || {})[w]) || YUN_DO[w];
// 五年內換運的那一句（接在換運年份後面）：孩子不講「存糧」，六十歲以上不講「就能衝」。
// 存字串不存函式：用 obj[key](…) 呼叫會被程式碼掃描當成動態方法呼叫（WARNING 有上限）
const YUN_CHANGE_LIFE = {
  young: { bad: '前先把底子打好。', good: '起就能衝，現在先準備。' },
  old: { bad: '前先把身體和積蓄顧好。', good: '起更順，想做的事先準備。' },
  work: { bad: '前先存糧、打底。', good: '起就能衝，現在先準備。' },
};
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
  if (good) return `${goodHead(good, label, endOf, said)}：現在${young ? '先打底' : '穩穩走'}，不用急。`;
  const bad = spans.find((sp) => sp.w === 'bad');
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
const FLAT = {
  work: '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深，到老都穩。',
  workDeep: '大運起伏不大：不靠衝刺靠累積，到老都穩。',
  young: '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深。',
  youngDeep: '大運起伏不大：不靠衝刺靠累積，一步一步來。',
  old: '大運起伏不大：身體顧好，日子就過得安穩。',
};
// 後面有壓力段、現在平平時的準備：長輩不講「多存糧」（綜合解讀第十五輪已經不對長輩講，八字、紫微的叮嚀跟著換，2026-12-18 第十九輪）。
// 不寫「把身體和積蓄顧好」：八字長輩五年內換壞運時，大運那一點已經講「…前先把身體和積蓄顧好」，叮嚀再講一次就重複
const PREP = { work: '趁現在多存糧', old: '現在養好身體、花用有計畫' };

/**
 * 孩子（未滿 18 歲）的八字叮嚀：好壞的段落照算，做法不講「大事趁現在做」「顧好存款」「多存糧」（和紫微的 TURN_YOUNG 同一套口吻）。
 * 還沒起運時第一段大運在將來（2026 年看六歲的小寶，第一步大運 2030 年才開始），不能講成「趁現在做」：從後面的段落找。
 * 字數：段落最長「2026–2042（14–30 歲）這 17 年」24 字、轉運年「2043 年（31 歲）」12 字，做法超過 10 字整句就超過 60 字
 */
function kidClosing(spans, label, startOf, year, told = {}) {
  const { said = null, endOf = null, flat = FLAT.young } = told;
  const [cur, after] = spans;
  const started = cur.from <= year;
  if (started && cur.w === 'good') return `${label(cur)}走順運：多試、多學，興趣就是本錢。`;
  if (started && cur.w === 'bad') {
    return after
      ? `${label(cur)}壓力多一點：顧好身體和功課，${turnAfter(after, startOf, endOf, said)}。`
      : `${label(cur)}壓力多一點：顧好身體和作息，一步一步來。`;
  }
  // 現在平平，或還沒起運（第一步大運在將來，有好壞就講最近的這一段）：講後面的好段或壓力段要怎麼準備
  const next = !started && (cur.w === 'good' || cur.w === 'bad') ? cur : spans.find((sp) => sp.w === 'good') || spans.find((sp) => sp.w === 'bad');
  if (!next) return flat;
  return next.w === 'good'
    ? `${goodHead(next, label, endOf, said)}：現在先打底，不用急。`
    : `${badHead(next, label, endOf, said)}：現在把身體和讀書的底子打好，到時穩得住。`;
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
  const flat = life === 'old' ? FLAT.old : life === 'young' ? (deep ? FLAT.youngDeep : FLAT.young) : deep ? FLAT.workDeep : FLAT.work;
  const told = { said, endOf, flat, prep: life === 'old' ? PREP.old : PREP.work };
  if (!spans.length) return '';
  if (life === 'young') return kidClosing(spans, label, startOf, year, told);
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
const REMEDY_LIFE = {
  work: {
    wear: '衣服、手機殼、錢包',
    dir: (d) => `方位：書桌、床頭朝${d}；出差、找工作優先往${d}。`,
    place: '家裡和辦公桌',
    gap: '後天補：選和喜用五行相關的工作、環境（到「工作與未來方向」看適合的行業）。',
    headwind: '不做超出能力的擔保和投資，重大決定多問人。',
    careerWhy: '用對你有幫助的五行挑行業和工作環境',
    fengshuiWhy: '家裡、辦公桌照對你有幫助的五行擺',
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
};

/**
 * 八字老師卡「格局」那一點照年紀講（12/17 第九輪，用虛構的人重現）：六歲的小寶看到「主軸是靠自己、白手起家，但有缺口／
 * 先把一兩個強項做深」，八十一歲的阿嬤看到「往「名分、規矩與責任」的方向發展，最順手」。格局、成不成、主軸照算：
 * 孩子講天生看得到的樣子（young），做法是從小養起來、長大往主軸走；長輩講晚年照這個長處過日子的樣子（old）。
 * 用 geju().kind 查（沒有 kind 的舊資料照上班年紀講）；格局卡的說明在 geju.js 的 GEJU_LIFE
 */
export const GEJU_SAY_LIFE = {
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
};
// 格局有缺口時怎麼補：孩子不講「守成」，長輩不講「發揮期、提早準備」
const GAP_SO = {
  work: '先把一兩個強項做深，再用後天的環境補缺口。',
  young: '先把一兩樣拿手的學紮實，缺的靠環境和家人的引導慢慢補。',
  old: '把拿手的事顧好，缺的部分靠家人和環境補。',
};
const GAP_STEPS = {
  work: ['大運走到喜用的十年是發揮期，提早準備；走到忌神的十年以守成、學習為主。', '專心經營一兩個強項，比到處補洞有效。'],
  young: ['大運走到喜用的十年是發揮期，多學多試；走到忌神的十年把身體和讀書的底子顧好。', '專心培養一兩個強項，比樣樣都補有效。'],
  old: ['大運走到喜用的十年多走動、做想做的事；走到忌神的十年放慢腳步、顧好身體。', '興趣專心一兩樣，比到處補洞有效。'],
};

// 八字老師卡「依據與限制」的限制句（V2 第 2 批）：只寫事實、不用猜測語，和斷語過同一套文案檢查
// （限制欄位放寬檢查是 L3，等於縮小品質底線的範圍，要先問使用者，還沒做）
const BAZI_LIMITS = {
  fuyi: '喜用神照扶抑法取：看日主強弱，取讓五行平衡的那一個。調候法看出生季節的冷暖，兩種取法有時不同；開運佈置、幸運色照扶抑法。',
  geju: '格局只看月令（出生月份那個字）定一生的主軸，和喜用神是兩套看法；兩者說法不同時，開運佈置、幸運色照喜用神。',
  special: '外格一派順勢取五行，和扶抑法的取法不同；兩派並列，不合成一個答案。',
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
 *   noHour：沒有出生時間（時柱沒排），「依據與限制」寫明只看三柱；
 *   dayun.start、dayun.end：這步大運的交運日和下一步交運日的前一天（有給才記進「這十年」那一點的期間）；
 *   dirNote：給方位，回傳碰到這一年的煞時要補的一句（year-sha.js 的 lifeDirNote，畫面傳進來：這一檔打開今日就下載，不多帶一檔）
 */
export function baziMaster({ name = '你', ys, gejuStatus = null, dayun = null, dm = null, image = '', dom = null, geju = null, nextYun = null, year = null, birthYear = null, yunList = null, life = 'work', tiao = null, noHour = false, dirNote = () => '' }) {
  const W = who(name);
  const p = ys.primary;
  const b = WX_BOOST[p];
  const b2 = WX_BOOST[ys.secondary];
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
  const avoid = ys.avoid.map((x) => (WX_BOOST[x] ? `${x}（${WX_BOOST[x].color}）` : x)).join('、');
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
      because: `${(NEED_LEAD[ys.strength] || NEED_LEAD.中和)(p, W)}；${p}對日主${dm.wx}來說是「${need}」（${ROLE_GLOSS[need]}）${sec}。`,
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
      points.push({ ...natalSpan(), tone: 'good', claim: domPlain(dom.group, life).good, because: `八字十神裡${dom.group}（${ROLE_GLOSS[dom.group]}）最多，五行屬「${domWx}」，正是${domWx === p ? '喜用' : '次要的喜用'}：天生的資源站在${W}這邊。`, so: `把${assetOf(dom.group, life)}當成主要的武器。` });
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
    const kid = life === 'young' ? say : '';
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
  const why = (ys.reasons || []).slice(2).map((text) => ({ tone: 'info', text }));
  // 調候（tiaohou.js）先用的五行是扶抑法要少碰的：兩派並列寫進細節，不合併成一個答案。以前只寫在收起來的調候區塊，
  // 老師卡說「最需要「金」」、調候卻先用火，看的人以為只有一種答案（V2 A5；約兩成的盤兩者相反）
  const t0 = tiao && tiao.agree === 'differ' ? tiao.found[0] : null;
  if (t0) why.push({ tone: 'info', text: `從出生季節的冷暖看（調候，《窮通寶鑑》）：${tiao.born}先用${t0.gan}${t0.wx}，而${t0.wx}在扶抑法裡是要少碰的五行。兩派取法不同，並列參考；開運佈置、幸運色照扶抑法。` });
  // 斷語：先總評（格局成不成）→ 比喻 → 最需要什麼（口吻範本：先給整體評價，再講重點）。
  // 「最需要」標明是扶抑法：用神有扶抑、調候等取法，不能講成唯一答案（V2 A5）。徽章「喜火」和斷語在同一行，只標一次
  const open = OPENING[status];
  const dmText = dm ? `${dm.gan}${dm.wx}${image || ''}${STRENGTH_WORD[ys.strength] || ''}` : '';
  // 外格那一派取的主要五行和扶抑法相同時（約百分之一的外格盤）不說「看法不同」「反而」
  const sameWx = special && special.alt.primary === p;
  const other = special ? `照外格看，${sameWx ? '一樣' : '反而'}要「${special.alt.primary}」` : '';
  const verdict = special
    ? `${W}的命格局特殊${sameWx ? '' : '，兩派看法不同'}：${dm ? `${dmText}，照扶抑法最需要「${p}」——${N.what}` : `照扶抑法最需要「${p}」${sec}`}；${other}。`
    : dm
      ? `${open ? `${W}的命${open}：` : `${W}是`}${dmText}，最需要「${p}」（扶抑法）——${N.what}。`
      : `${W}的八字最需要「${p}」（扶抑法）${sec}：缺的補得到，往順的方向走，事半功倍。`;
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
  //（總評照格局成敗，所以有格局就列子平真詮；調候只在兩派相反、細節裡寫了的時候列）
  const basis = { schools: ['fuyi'], cites: [], dates: ['bazi.year', 'bazi.month', ...(noHour ? [] : ['bazi.birth'])], limits: [BAZI_LIMITS.fuyi] };
  if (status) { basis.schools.push('geju'); basis.cites.push('bazi:格局'); basis.limits.push(BAZI_LIMITS.geju); }
  if (special) { basis.schools.push('waige'); basis.limits.push(BAZI_LIMITS.special); }
  if (t0) { basis.schools.push('tiaohou'); basis.cites.push('bazi:調候'); }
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
const DOMAIN_SHORT_LIFE = { young: PALACE_DOMAIN_SHORT_YOUNG, old: PALACE_DOMAIN_SHORT_OLD };
const JI_FIX_LIFE = { young: JI_FIX_YOUNG, old: JI_FIX_OLD };
const LU_DO_LIFE = { young: LU_DO_YOUNG, old: LU_DO_OLD };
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
const TURN_YOUNG = {
  good: (cur, nx) => (nx ? `趁虛歲 ${cur.to} 歲前把基本功練紮實：${nx.from} 歲起${nx.w === 'bad' ? '壓力多一點，底子好就撐得住' : '運勢轉平'}。`
    : `好運一路走到虛歲 ${cur.to} 歲：多試、多學，興趣就是本錢。`),
  bad: (cur, nx) => (!nx ? '這段運要穩著走：顧好身體和作息，一步一步來。'
    : `現在把身體和讀書的底子顧好：虛歲 ${nx.from} 歲起${nx.w === 'good' ? '轉順，到時放手做' : '就鬆一口氣'}。`),
  mid: (spans) => {
    const label = (sp) => `虛歲 ${sp.from}–${sp.to} 歲這 ${sp.to - sp.from + 1} 年`;
    const good = spans.find((sp) => sp.w === 'good');
    if (good) return `${label(good)}走順運：現在先打底，不用急。`;
    const bad = spans.find((sp) => sp.w === 'bad');
    if (bad) return `${label(bad)}壓力多一點：現在把身體和讀書的底子打好，到時穩得住。`;
    return '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深。';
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
 * young：被看的人未滿 18 歲，用 TURN_YOUNG（同樣的轉折，做法換成孩子的）；old：六十歲以上，用 TURN_OLD
 */
export function decadeClosing(decades, { young = false, old = false } = {}) {
  const i = (decades || []).findIndex((d) => d.current);
  // 孩子還沒走第一步大限（童限）：從第一步講起，沒有「現在這十年」可講
  if (i < 0 && !(young && decades && decades.length)) return '';
  const spans = mergeSpans(decades.slice(Math.max(i, 0)).map((d) => ({ w: d.tone, from: d.from, to: d.to }))).filter((sp, k) => k === 0 || sp.from <= 75);
  if (i < 0) return TURN_YOUNG.mid(spans);
  const [cur, after] = spans;
  if (young) return cur.w === 'good' ? TURN_YOUNG.good(cur, after) : cur.w === 'bad' ? TURN_YOUNG.bad(cur, after) : TURN_YOUNG.mid(spans);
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
  const young = life === 'young';
  const old = life === 'old';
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
    // 長輩不講「把擅長的事做深」「比到處試有效」（八十一歲的阿嬤（虛構），第十九輪）：判斷一樣，做法講身體和步調
    if (mingTone === 'bad' && pg) points.push({ tone: 'info', inVerdict: inV, claim: '底子好，過程多磨練', because: `${sanfang}${pat}`, so: old ? '遇到不順當磨練，不急著改變，一件一件慢慢來。' : '遇到挫折當磨練，不急著換方向；把一兩件擅長的事做深。' });
    else if (mingTone === 'good' && pb) points.push({ tone: 'info', inVerdict: inV, claim: `條件好，但防${pattern.name}`, because: `${sanfang}${pat}`, so: '條件好更要選對方向，不在老地方跌倒。' });
    else if (mingTone === 'good') points.push({ tone: 'good', inVerdict: inV, claim: '先天條件好', because: `${sanfang}${pat}`, so: '順著命宮主星的個性去發揮，事半功倍。' });
    else if (mingTone === 'bad') points.push({ tone: 'bad', inVerdict: inV, claim: '先天較辛苦，靠後天越走越好', because: `${sanfang}${pat}`, so: old ? '先把身體顧好，凡事慢慢來、穩穩過。' : '先把基本功和身體顧好，穩穩累積，比到處試有效。' });
    else if (pattern) points.push({ tone: pg ? 'good' : pb ? 'bad' : 'info', claim: `命宮格局：${pattern.name}`, because: `${sanfang}${pattern.text ? `；${pattern.text}` : '。'}` });
    // 3. 生年化祿、化忌：福氣和功課
    const lu = S.mutagens.find((m) => m.mutagen === '化祿');
    const ji = S.mutagens.find((m) => m.mutagen === '化忌');
    if (lu && ji) {
      const same = bare(lu.palace) === bare(ji.palace);
      const luji = same ? `${D(lu.palace)}是最大的福氣，也是最放不下的地方` : `${D(lu.palace)}是福氣，${D(ji.palace)}是功課`;
      const cross = [
        S.weak.includes(lu.palace) ? `不過${pal(lu.palace)}的三方四正偏弱：機會會來，要把握、不揮霍` : '',
        S.strong.includes(ji.palace) ? `${pal(ji.palace)}的三方四正夠強：壓力大，也做得出成績` : '',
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
      // 孩子的弱宮是夫妻宮（感情）時不叫他「多準備」，改看下一個弱宮
      const weakDo = young ? S.weak.find((p) => bare(p) !== '夫妻') : S.weak[0];
      points.push({
        tone: 'info', claim: `強項：${S.strong.slice(0, 3).map(D).join('、')}`,
        because: `${S.strong.slice(0, 3).map(pal).join('、')}的三方四正吉星多${S.weak.length ? `；${S.weak.slice(0, 3).map(pal).join('、')}煞星偏多，要多花心力` : ''}。`,
        so: `重要的事多借助強項${weakDo ? `；${D(weakDo)}方面多準備、不硬撐` : ''}。`,
      });
    }
    // 5. 現在的大限（歲數是虛歲）
    const now = S.decades.find((d) => d.current);
    if (now) {
      points.push({
        ...decadeSpan(`虛歲 ${now.from}–${now.to} 歲`),
        tone: now.tone === 'good' ? 'good' : now.tone === 'bad' ? 'bad' : 'info',
        claim: `現在這十年（虛歲 ${now.from}–${now.to} 歲）${{ good: '是順的十年', bad: '是辛苦的十年', mid: '是平穩的十年' }[now.tone] || '是平穩的十年'}`,
        because: `大限（紫微每 10 年走一宮）現在走到${pal(now.palace)}，這一宮的三方四正${TONE_PLAIN[now.tone] || '吉星、煞星差不多'}。`,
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
    closing = decadeClosing(S.decades, { young, old });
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
    points.push({
      ...yearSpan([year], { birthYear }),
      tone: 'bad', claim: `${yearLabel}${D(yearJi.palace)}要多花心力`,
      because: `${yearLabel}的流年化忌（卡關的記號）是${yearJi.star}，落在${W}的${pal(yearJi.palace)}${same ? '，和出生的化忌同一宮，今年更明顯' : ''}。`,
      // 和出生的化忌同一宮時，那一宮的做法已經看得到（斷語或福氣和功課那一點），這裡不再講一次。
      // 孩子不講「重要的決定」（第十九輪掃 2009 年出生的盤），長輩的大事和家人商量（和流年沖剋的長輩講法同一句）
      so: same ? `和一生的功課是同一件事：今年加倍用心，${young ? '卡住就找家人、老師商量' : old ? '重要的決定和家人商量' : '重要的決定多留緩衝'}。` : J(yearJi.palace),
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
const PY_DO_LIFE = {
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
};
/** 「工作與未來方向」的說明照年紀換：孩子講將來，長輩講擅長的領域（和綜合解讀同一個分法） */
const CAREER_WHY = { young: '將來可以做的工作、現在先練什麼', old: '擅長的領域、想找點事做時參考', work: '適合的工作、薪水和準備度' };

/**
 * @param {{name?:string, lp:object, grid:object, py:number, meanings:object, missingText:object, manyText:object, pyText:object, detail:object, life?:string}} o
 *   lp：lifePath；grid：grid；py：流年數（year 那一年的；year、birthYear 只用來標那一點講的是哪一年）；其他是 numerology.js、reading.js、reading-texts.js 的文字表（由畫面傳進來，這裡不載入）；
 *   life：今年的年紀段（age.js 的 lifeAt：young、work、old），流年做法和工作的說法跟著換；pyText 要傳同一個年紀的說法
 */
export function numerologyMaster({ name = '你', lp, grid, py, year = null, birthYear = null, meanings, missingText, manyText, pyText, detail, life = 'work' }) {
  const W = who(name);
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
    points.push({ tone: 'bad', inVerdict: true, claim: `主命數 ${n} 的課題要從零練起`, because: `生日的數字填進 1～9 的九宮格，${n} 一個都沒有，是空缺數（九宮格裡沒出現的數字）：${desc.replace(/。$/, '')}，要花比別人多的力氣，練成了就是${W}的招牌。`, so: `${(practice || '').replace(/。$/, '')}；每天做一件和「${meanings[n].title}」有關的小事，一個月後回頭看。` });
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
      because: `化成個位數之前的兩位數是 ${lp.total}（天賦數），其中的 ${talent.join('、')} 是天生不費力的能力${gaps.length ? `；但 ${gaps.join('、')} 沒有出現在${W}的生日數字裡，要刻意練才出得來` : ''}。`,
      so: gaps.length ? `每週固定練一次（例如${TALENT_PRACTICE[gaps[0]]}），讓天賦從潛力變成本事。` : `多接需要${titles}的事，最容易被看見。`,
    });
  }
  // 4. 九宮格的連線
  const L = grid.lines;
  if (L.length) {
    const firstClause = L[0].text.split('，')[0];
    points.push({
      tone: 'good', claim: `${L.map((l) => l.name).join('、')}：${firstClause}`,
      because: `生日的數字在九宮格裡連成一條線（${L.map((l) => `${l.name} ${l.nums.join('-')}`).join('、')}）：三個數字都有，這種能力是完整的${L[0].text.slice(firstClause.length).replace(/^，/, '：') || '。'}`,
      so: LINE_USE[L[0].name] || '把這股能力用在長期的目標上。',
    });
    for (const l of L.slice(1)) boosts.push(`${l.name}（${l.nums.join('-')}）：${l.text}`);
  } else {
    points.push({ tone: 'info', claim: '特質分散，彈性大', because: '生日的數字在九宮格裡沒有三個連成一條線，不偏向哪一種能力。', so: '多嘗試，再挑一個方向深耕。' });
  }
  // 5. 今年的流年數
  if (pyText[py]) points.push({ ...yearSpan([year], { birthYear, rule: YEAR_RULE.numerology, ...calendarYear(year) }), tone: 'info', claim: `今年是「${beforeColon(pyText[py])}」`, because: `流年數（生日的月、日加上今年的年份，一路加到個位數）今年是 ${py}。`, so: (PY_DO_LIFE[life] && PY_DO_LIFE[life][py]) || PY_DO[py] });
  // 細節：事業和感情的傾向、其他空缺和太多的數字
  // 孩子：工作是將來的事、感情是長大以後的事（和綜合解讀的標法一樣）；
  // 長輩：工作那段標「擅長的領域」（第二十五輪：以前七十六歲的人寫「事業：…」；和血型工具、綜合解讀同一套，age.js 的 OLD_WORK）
  const careerLine = life === 'young' ? `將來的工作：${detail[n].career}` : life === 'old' ? `${OLD_WORK.label}：${detail[n].career}` : `事業：${detail[n].career}`;
  why.push({ tone: 'info', text: `${careerLine}${life === 'young' ? '長大後的感情' : '感情'}：${detail[n].love}` });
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
  const closing = lpMissing ? `不用怕，慢慢練${practice ? `：${practice}` : ''}；練成了就是${W}的招牌。`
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

/** 擇日時想要的日子不好、又改不了：怎麼把風險降到最低 */
export const FIXED_DATE_FIX = {
  title: '日子改不了怎麼辦？',
  steps: [
    '最關鍵的那一步（簽名、出發、開幕、遞件）挑當天的吉時辦：到「今日」的吉時表看，避開沖你生肖的時段。',
    '能拆就拆：準備的部分先做，正式的那一步放到吉時。',
    '能控制的事先做好：文件再看一次、行程多留時間、身體睡飽。',
    '民俗做法：出門前拜拜、穿喜用色，給自己一個「我準備好了」的儀式。',
  ],
};
