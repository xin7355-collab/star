// 一天的老師卡文字：斷語、重點、化解（dailyMaster）。運勢頁的「老師說今天」（today-story.js）把這裡的重點照面向合成一段。
// 獨立成一檔（2026-12-22）：以前放在 master-texts.js（八字、紫微、流年……47KB），運勢頁一打開就整包下載，卻只用到這一段。
// 運勢頁的模組只從這裡 import，不要再把 master-texts.js 拉回來（tests/perf-budget.test.js 守著）。
// 口吻和「重點／化解」的寫法規則在 master-texts.js 開頭，這裡一樣照做。
//
// 順不順照 verdict.js 的答案（八字流日＋占星行運），這裡只負責講原因和做法：八字的重點看沖合、喜忌、十神，
// 占星的重點取份量最重的那一條行運；占星沒有明顯的方向就不講，不硬湊一句（2026-12-22 使用者要的是準確）。

import { SHENGXIAO, ZHI } from './calendar.js';
import { RELATION } from './warning-texts.js';
import { lifeAt, withTot } from './age.js';
import { daySpan, withSpan } from './span.js';
import { isGood } from './levels.js';
import { skyPoints } from './sky-day.js';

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

/**
 * 學齡前的補運做法（2027-01-02）：顏色、方位、數字不變，只換擺設和活動。大人版對小孩子有危險：水晶、陶瓷、五帝錢這類小東西會吞，
 * 魚缸、水耕植物搆得到，「多喝水」不適合還沒六個月的嬰兒，游泳、海邊要大人全程看著——所以這裡都是大人帶著做的事、大件的東西。
 * 也不寫被子、枕頭、布偶：一歲前的床上不放鬆軟的東西（DECISIONS「學齡前的安全說法」有出處）
 */
const WX_BOOST_TOT = {
  木: { items: '木頭玩具、綠色的床單', act: '早上帶去公園看樹、看草', habit: '早睡早起、多伸展' },
  火: { items: '溫暖的小夜燈、紅色的收納箱', act: '早上到外面走走、聽熱鬧的兒歌', habit: '手腳保暖、睡前把燈調暗' },
  土: { items: '黃色的地墊、大塊的積木', act: '在地墊上爬、滾、疊積木', habit: '三餐定時、作息固定' },
  金: { items: '白色的床單、收玩具的大箱子', act: '玩完一起收玩具、聽鈴鼓', habit: '房間通風、常擦灰塵' },
  水: { items: '藍色的床單、布書', act: '睡前念故事、聽流水聲', habit: '睡前洗溫水澡、早點睡' },
};
/** 某個五行怎麼補，照年紀換（學齡前用 WX_BOOST_TOT）；沒有這個五行回 undefined */
export const boostFor = (wx, life = 'work') => WX_BOOST[wx] && (life === 'tot' ? { ...WX_BOOST[wx], ...WX_BOOST_TOT[wx] } : WX_BOOST[wx]);

export const who = (name) => (name && name !== '你' ? name : '你');
/** 斷語開頭的稱呼：看自己時不寫（「今天宜守不宜攻」比「你今天宜守不宜攻」像當面講），看家人朋友時帶名字 */
export const lead = (name) => (who(name) === '你' ? '' : who(name));

// ── 一天（verdict.js 的 verdictOfDay ＋ daily.js 的 dayFactors）
/**
 * 斷語：等級照這個人自己的答案，再看今天的重點講不講得通。
 * 以前只看等級，24 個虛構生日 × 180 天有 61.1% 的日子第一句和下面的重點打架（V2 第 4 輪 U5）：
 * 「是出手的好日子」配「農民曆凶日，大事宜低調」、配「今天做事費力、易累」。
 * @param {{level:string, flat:string|null}} day 五個等級和平的原因（levels.js 的 combine）
 * @param {{big?:boolean, tired?:boolean, easy?:boolean, bad?:boolean}} o big：適合辦大事（農民曆不是凶日、沒沖生肖）；
 *   tired：做事費力（忌神日）；easy：做事省力（喜用日）；bad：重點裡有要小心的
 */
function dayHead({ level, flat }, { big = true, tired = false, easy = false, bad = false, life = 'work' }) {
  if (life === 'tot') return totHead({ level, flat }, { big, tired, bad });
  if (level === '順') {
    if (!big) return `順，但不是辦大事的日子：${tired ? '挑幾件小事做就好' : '小事放手做'}。`;
    if (tired) return '順，只是力氣要省著用：挑最重要的先做。';
    return `順，是出手的好日子：${bad ? '該防的防好，其他放手做' : '想做的事放手做'}。`;
  }
  if (level === '偏順') {
    if (!big) return `偏順，但不是辦大事的日子：照計畫走${tired ? '，不排滿' : '就好'}。`;
    return `偏順，照計畫走：${tired ? '一件一件來，不排滿' : '大事穩穩推，不貪快'}。`;
  }
  if (level === '偏守') return `要守一點：${easy ? '手上的事做完就好，新的事先別開' : '手上的事先顧好，新的事緩一緩'}。`;
  if (level === '守') return `宜守不宜攻：${easy ? '手上的事做得完，新的事先別開' : '少衝、少吵、多休息'}。`;
  // 平有兩種：真的沒什麼事，和順的、要守的都有。都寫「平平」會讓人以為今天沒有要防的
  return `${flat === 'calm' ? '沒有明顯的好壞：照平常過' : '好壞都有：順的事照做'}，重要的決定隔一晚再定。`;
}
/** 學齡前的斷語講給照顧的大人聽：排不排新的活動、作息怎麼走，不講「出手」「重要的決定」（十個月大的孩子沒有手上的事要顧） */
function totHead({ level, flat }, { big, tired, bad }) {
  if (level === '順') {
    if (!big) return '順，但不排大活動：在熟悉的地方玩就好。';
    if (tired) return '順，只是會累得快：玩一下就休息一下。';
    return bad ? '順：該留意的先留意，其他照計畫排。' : '順，是出遊、學新東西的好日子。';
  }
  if (level === '偏順') return `偏順${big ? '' : '，但不排大活動'}：照平常的作息走，${tired ? '行程不排滿' : '多陪著玩、多說話'}。`;
  if (level === '偏守') return '要守一點：作息照平常，新的安排緩一緩。';
  if (level === '守') return '宜守：不排新的活動，多休息，大人多陪著。';
  return flat === 'calm' ? '沒有明顯的好壞：照平常的作息過。' : '好壞都有：順的照做，該留意的先留意。';
}
/** 適不適合辦大事：農民曆凶日（大家都一樣）、沖生肖（個人）都不適合 */
const bigDay = (f) => !f.black && !f.clash.includes('生肖');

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
  食神: { tone: 'good', topic: 'love', claim: '人緣好、有口福', role: '日主生出來的字，代表口福和表達', so: '聚餐、創作排今天，想法說出來。' },
  傷官: { tone: 'bad', topic: 'love', claim: '防口舌，說話易得罪人', role: '日主生出來的字，代表表達和反骨', so: '話說七分，批評留到明天；重要的訊息先存草稿，十分鐘後再送。' },
  比肩: { tone: 'info', topic: 'work', claim: '宜找朋友、同儕一起做', role: '和日主同五行的字，代表朋友和同儕', so: '找人一起做，比一個人硬撐順；分工先講清楚。' },
  劫財: { tone: 'bad', topic: 'money', claim: '防破財、防爭執', role: '和日主同五行、會搶資源的字，代表競爭和花錢', so: '不借錢、不作保；想買的東西先放購物車，明天再結帳。' },
};
// 看孩子、長輩時換掉的講法（2026-12-18 第十輪：看 6 歲的孩子寫「送件、開會、見長官排今天」「下班運動半小時」，
// 看 81 歲的長輩也一樣）。只換結論的字、怎麼做，孩子的正官、財、劫財另外換「代表什麼」（「代表制度和長官」對六歲的孩子不對）；
// 好壞（tone）和十神是哪一種字（剋日主、生日主…）不變。沒列的照上班年紀講（例如長輩的偏印「查資料、做規劃」本來就適用）。
// 面向（topic）跟著講法走：孩子的財星日講功課和人緣，不是錢；長輩的偏財日講找朋友
const DAY_SHISHEN_LIFE = withTot({
  tot: {
    正印: { claim: '貴人到，宜教新東西', so: '多抱、多說話，新的歌、新的故事今天教。' },
    偏印: { claim: '想像力多，宜安靜地玩', so: '留一段安靜的時間，讓孩子自己翻書、玩玩具。' },
    正官: { claim: '宜照規矩，作息固定', role: '剋日主但有規矩的字，代表規矩和管教', so: '吃飯、睡覺照平常的時間，大人講好同一套規矩。' },
    七殺: { claim: '防排太滿、逼太緊', so: '今天少學一樣，帶出去走走、透透氣。' },
    正財: { topic: 'work', claim: '宜照平常的步調', role: '日主剋的字，代表穩定的資源和日常的事', so: '三餐、睡覺照時間，玩完一起收玩具。' },
    偏財: { topic: 'love', claim: '人緣好，宜多見見人', role: '日主剋的字，代表人緣和機會', so: '帶去公園、親友家走走，和人打招呼。' },
    食神: { claim: '心情好、愛玩', so: '一起唱歌、塗鴉，慢慢吃一餐。' },
    傷官: { claim: '防哭鬧、唱反調', so: '先抱一抱，等安靜下來再慢慢說。' },
    比肩: { topic: 'love', claim: '宜找玩伴一起玩', so: '約同齡的孩子，玩具多準備幾樣。' },
    劫財: { topic: 'care', claim: '防搶玩具、防丟東西', role: '和日主同五行、會搶資源的字，代表競爭', so: '玩具分好；外出的東西收進包包再出門。' },
  },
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
});
/**
 * 今天的講法照年紀換：沖生肖時改期的事、出門的叮嚀、日支（上班年紀講「自己和另一半」）、逢合、黃道日、方位拿來做什麼、刑害。
 * areas：三個面向的小標（今天、這個月、今年共用，areasOf）：孩子叫學業、人緣，長輩叫辦事；孩子不講財運。
 * easySo：做事順手那天做什麼
 */
const DAY_LIFE = withTot({
  work: {
    areas: { work: '工作', money: '財運', love: '感情與人際' }, easySo: '手上的事趁今天做完，做起來快。',
    clashDo: '簽約、提案、告白能改期就改期', clashStep: '出門前把行程再確認一次，開車騎車放慢。',
    dayZhi: '自己和另一半的位置', dayZhiMain: '感情、情緒', dayZhiSo: '和另一半、家人說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。',
    dayZhiClaim: '防情緒起伏、和親近的人拌嘴', easyClaim: '今天做事順手、省力', harmonyClaim: '逢合，談事、求人都順',
    tired: ['今天做事費力、易累', '重要的事排在精神最好的時段，做完再檢查一次。'], slow: '今天放慢',
    charm: (animal) => `身上帶一個屬${animal}的小物`,
    harmonySo: '約人、談合作、請人幫忙，排今天。', goodDaySo: '送件、簽約、拜訪排今天。', dirUse: '談事情、見客戶',
    minor: {},
  },
  // 學齡前：講給照顧的大人聽。做得到的人是大人，所以不叫孩子「先停十秒」「把功課做完」
  tot: {
    areas: { work: '學習', love: '相處' }, easySo: '想教的新東西今天教。', easyClaim: '今天玩什麼、學什麼都順',
    tired: ['今天容易累、沒耐心', '行程排鬆一點，想睡就讓孩子睡。'], slow: '今天步調放慢',
    charm: (animal) => `衣服選有${animal}圖案的`, // 小吊飾會被放進嘴裡，不叫人掛在身上
    clashDo: '出遠門、新的安排能改期就改期', clashStep: '出門前把東西再確認一次；過馬路抱好、牽好，眼睛不離開孩子。',
    dayZhiClaim: '防情緒起伏、特別黏人', dayZhiSo: '大人先穩住，多抱一抱、慢慢說。',
    harmonyClaim: '逢合，和人相處順', harmonySo: '約玩伴、拜訪親友，排今天。', goodDaySo: '出遊、拜訪親友排今天。', dirUse: '出門、出遊',
    // 刑、害、破的字和人生時間軸同一句（lifeline-texts.js 的 WARN_LIFE.tot，單元測試比對）
    minor: {
      相刑: { claim: '防哭鬧、和玩伴搶玩具', explanation: '傳統說「刑」是摩擦與規範壓力：和玩伴容易起摩擦，規矩一多就鬧。', advice: '先抱開、安撫好，再慢慢說。' },
      自刑: { claim: '防自己跟自己生氣', explanation: '傳統說「自刑」是自己和自己過不去：一時做不到就生氣。', advice: '陪著做一小步，做到就誇。' },
      相害: { claim: '防說好的事被拖延', explanation: '傳統說「害」是暗中的阻礙：大人之間容易誤會，說好的事被拖延。', advice: '換人照顧時，把作息和要注意的事寫下來。' },
      相破: { explanation: '傳統說「破」是計畫被打亂：排好的行程容易生變。', advice: '行程多留時間，帶一套備用的衣服。' },
    },
  },
  young: {
    areas: { work: '學業', love: '人緣' }, easySo: '功課、練習趁今天做完，做起來快。',
    clashDo: '出遠門、新的安排能改期就改期', clashStep: '出門前把東西再確認一次，上下學、過馬路多留意，大人多陪同。',
    dayZhi: '自己的位置', dayZhiMain: '情緒', dayZhiSo: '和家人、同學說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。',
    harmonySo: '約同學、請人幫忙，排今天。', goodDaySo: '報名、出遊、拜訪親友排今天。', dirUse: '出門、出遊',
    // 刑、害的解讀和建議和人生時間軸孩子那幾年同一句（lifeline-texts.js 的 WARN_LIFE.young，單元測試比對）；
    // 不 import 那個檔：它 25KB，這裡一打開運勢就下載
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
});

/** 三個面向的小標照年紀（今天、這個月、今年共用） */
export const areasOf = (life = 'work') => DAY_LIFE[life].areas;

/** 好的時辰（醒著的時段、黃道吉時、不沖生肖），最多兩個，例如「09:00–10:59、13:00–14:59」 */
function goodHours(hours) {
  if (!hours) return '';
  return hours.filter((x) => x.good && x.start >= '07:00' && x.start <= '21:00').slice(0, 2).map((x) => `${x.start}–${x.end}`).join('、');
}

// 刑、害、破的結論各用自己的字：以前四種都寫「容易…」，同一張卡每句都「容易」，讀起來像在猜
const MINOR_CLAIM = { 相刑: '防口舌是非、文書卡關', 自刑: '對自己太嚴，防鑽牛角尖', 相害: '防誤會、防說好的事被拖延', 相破: '防計畫被小事打亂' };

/**
 * @param {{level:string, flat:string|null, sides:object[], factors:object}} day 這一天的答案（verdictOfDay）加上原因（dayFactors）
 * @param {{name?:string, lucky?:object|null, hours?:object[]|null, birth?:{y:number}|null, today?:{y,m,d}|null}} o lucky：luckyItems；hours：hourGuide；
 *   birth、today：出生日和這一天，照這一年的年紀換講法（孩子、長輩），沒給照上班年紀講
 */
export function dailyMaster(day, { name = '你', lucky = null, hours = null, birth = null, today = null } = {}) {
  const f = day.factors;
  const W = who(name);
  const life = birth && today ? lifeAt(birth.y, today.y) : 'work';
  const L = { ...DAY_LIFE.work, ...DAY_LIFE[life] };
  const boost = (wx) => boostFor(wx, life);
  const big = bigDay(f);
  // 適合主動出手的日子（順、偏順，又適合辦大事）才叫人推新的事；其他日子的好重點只講把手上的事做完、照說定的辦——
  // 以前「重要的決定隔一晚再定」下面接「想推的事今天推」「送件、簽約、拜訪排今天」，兩成的日子一頁兩種說法
  const push = big && isGood(day.level);
  const points = [];
  const remedies = [];
  const boosts = [];
  const hrs = goodHours(hours);
  const zhi = Number.isInteger(f.zodiacIndex) ? ZHI[f.zodiacIndex] : null;
  const gz = f.ganzhi;
  // 「今天丙午日沖…」：知道日干支就寫在「為什麼」裡（老師講日子先講干支），不知道就講「今天的地支」。
  // 斷語和結論不寫干支（2026-12-13 使用者：術語收起來，平時只看老師說的結果），看得到的字一般人要看得懂
  const dayIs = gz ? `${gz}日` : '的地支';
  if (f.clash.includes('生肖')) {
    points.push({
      tone: 'bad', topic: 'care', claim: '沖生肖，大事宜緩不宜急',
      because: `今天${dayIs}沖${W}的生肖（屬${f.animal}）：沖是兩個地支站在正對面互相衝撞，主變動，計畫容易被打亂。`,
      so: `${L.clashDo}；改不了，挑${hrs ? `今天的吉時 ${hrs} ` : '吉時表標「吉」的時段'}辦。`,
    });
    remedies.push({
      title: `化解：沖生肖（屬${f.animal}）`,
      steps: [
        L.clashStep,
        zhi ? `民俗做法：${L.charm(liuheAnimal(zhi))}（和屬${f.animal}六合），取「合」來緩和「沖」。` : null,
      ].filter(Boolean),
    });
  }
  const gan = gz ? gz[0] : '';
  if (f.avoid) {
    points.push({
      tone: 'bad', topic: 'care', claim: L.tired[0],
      because: `今天日干${gan}屬${f.avoid}，是${W}的忌神（對${W}不利的五行）${f.primary ? `；${W}需要的是「${f.primary}」` : ''}，同樣的事要多花力氣。`,
      so: L.tired[1],
    });
    const b = f.primary ? boost(f.primary) : null;
    remedies.push({
      title: `化解：忌神日（${f.avoid}）`,
      steps: [
        b ? `穿戴${W}的喜用色（${b.color}），提醒自己${L.slow}。` : `${L.slow}，重要的事多檢查一次。`,
        lucky ? `重要的事往今天的喜神方（${lucky.xi}）或財神方（${lucky.cai}）去辦。` : null,
        b ? `今天${b.habit}，身體是運的本錢。` : null,
      ].filter(Boolean),
      note: '喜用色和方位是傳統的補運做法，當成讓自己定下心的儀式。',
    });
  } else if (f.favor) {
    points.push({
      tone: 'good', topic: 'work', claim: L.easyClaim,
      because: `今天日干${gan}屬${f.favor}，正是${W}的喜用（對${W}有幫助的五行），做事省力。`,
      so: push && life === 'work' ? '想推的事今天推，想談的事今天談。' : L.easySo,
    });
  }
  const ss = DAY_SHISHEN[f.shishen] && { ...DAY_SHISHEN[f.shishen], ...((DAY_SHISHEN_LIFE[life] || {})[f.shishen] || {}) };
  if (ss) {
    points.push({ tone: ss.tone, topic: ss.topic, claim: ss.claim, because: `今天日干${gan}對${W}的日主（八字裡代表${W}自己的字）是${f.shishen}（${ss.role}）。`, so: ss.so });
  }
  if (f.clash.includes('日支')) {
    points.push({
      tone: 'bad', topic: 'love', claim: L.dayZhiClaim,
      because: `今天${dayIs}沖${W}的日支（八字裡代表${L.dayZhi}），主${L.dayZhiMain}起波動。`,
      so: L.dayZhiSo,
    });
  }
  // 刑、害、破比沖輕：一天只講一條，只提醒，不影響順不順
  if (f.minor) {
    const m = f.minor;
    const pos = m.pillar === '日柱' ? `日支（${L.dayZhi}）` : `生肖（屬${f.animal}）`;
    const mt = { claim: MINOR_CLAIM[m.type], ...RELATION[m.type], ...(L.minor[m.type] || {}) };
    points.push({ tone: 'bad', topic: 'care', claim: mt.claim, because: `今天${dayIs}和${W}的${pos}${m.type}。${mt.explanation}`, so: mt.advice });
  }
  if (f.harmony.length) {
    const what = f.harmony.map((x) => (x === '日支' ? `日支（${L.dayZhi}）` : x)).join('、');
    // 「談合作」算辦大事：沖生肖、凶日那天不叫人排今天
    points.push({ tone: 'good', topic: 'love', claim: L.harmonyClaim, because: `今天${dayIs}和${W}的${what}相合（互相吸引的組合），人和事都好說話。`, so: big ? L.harmonySo : L.harmonySo.replace('談合作、', '') });
  }
  // 八字今天講情緒起伏、防口舌，占星就不挑講反話的那一點（月亮的「和家人好說話」、水星的「講話有條理」、金星的「人緣好」），換下一條講
  const except = [...(f.clash.includes('日支') ? ['Moon'] : []), ...(f.shishen === '傷官' ? ['Mercury', 'Venus'] : f.minor && f.minor.type === '相刑' ? ['Mercury'] : [])];
  points.push(...skyPoints(day.sides.find((s) => s.system === '占星'), { life, push, W, except }));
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
  if (lucky && !f.avoid && (f.favor || isGood(day.level))) {
    boosts.push(`今天喜神在${lucky.xi}、財神在${lucky.cai}：${L.dirUse}往這兩個方位去（民俗說法）。`);
  }
  return {
    life,
    areas: L.areas,
    dirUse: L.dirUse,
    badge: day.level,
    verdict: `${lead(name)}今天${dayHead(day, { big, tired: !!f.avoid, easy: !!f.favor, bad: points.some((p) => p.tone === 'bad'), life })}`,
    points: withSpan(points, daySpan('今天', today)),
    why: [],
    remedies: remedies.slice(0, 3),
    boosts,
    combos: [
      { label: '挑日子', why: '重要的事挑哪一天辦（兩個人的事到「占卜→配對」看兩人都順的日子）', go: ['today', { focus: 'choose-day' }] },
      { label: '解惑', why: '卡在一件事時起一卦，看趨勢和做法', go: ['oracle', { panel: 'jiehuo' }] },
    ],
  };
}
