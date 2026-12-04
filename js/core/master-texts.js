// 各工具的「老師怎麼看」：算出來不好時怎麼化解、好的地方怎麼用、下一步搭配哪個工具。
// 畫面用 js/ui/master.js 的 masterCard 畫；這裡是純函式，可在 Node 測試（tests/master-texts.test.js）。
//
// 寫法（以後改文案照這個）：
// - 斷語只有一句話：這段時間（這張盤）最重要的結論。
// - 重點（points）逐點講：結論 → 為什麼（這個人盤面上的具體證據，術語第一次出現就用括號講白話）→ 怎麼做。
//   使用者回饋（2026-11-29）「感覺在唸標題，反而還要看依據裡面才會講」：以前斷語是把依據的標籤串成一段，
//   依據再講一次同一句；現在原因就寫在結論底下，why 只留「怎麼算出來的」細節，不和重點重複（tests/helpers/copy-lint.js 會抓）。
// - 化解（remedies）只放重點裡沒講到的步驟；民俗做法（安太歲、六合生肖、喜用色與方位）標明是民俗，排在實際做法後面。
// - 不寫宿命、恐嚇或打包票的字（tests/wording.test.js 會檢查）。

import { SHENGXIAO, ZHI } from './calendar.js';
import { WEIGHTS } from './fortune-weights.js';
import { RELATION } from './warning-texts.js';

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
const afterColon = (t) => { const i = t.indexOf('：'); return i >= 0 ? t.slice(i + 1) : t; };
const beforeColon = (t) => { const i = t.indexOf('：'); return i >= 0 ? t.slice(0, i) : t; };
const mod = (a, n) => ((a % n) + n) % n;
/** 那一年的生肖（以地支算：2020 庚子＝鼠） */
const animalOfYear = (y) => SHENGXIAO[mod(y - 4, 12)];

// ── 今日（daily.dailyIndex 的 factors）
const DAY_HEAD = {
  大吉: '順風日，想做的事今天推、想見的人今天約。',
  小吉: '今天不錯，照計畫走就順；大事穩穩推，別貪快。',
  平: '今天平平，把例行的事做好就是贏；重要的決定先放一晚。',
  宜守: '今天宜守不宜攻——不是壞事會發生，是力氣容易用錯地方；少衝、少吵、多休息。',
};
/** 今天的天干對日主是哪一種十神：結論、這種十神是什麼（白話）、怎麼做 */
const DAY_SHISHEN = {
  正印: { tone: 'good', claim: '有貴人，適合請教、學習', role: '生你的字，代表貴人和學習', so: '卡住的事今天開口問前輩或老師；適合上課、讀書、求助。' },
  偏印: { tone: 'info', claim: '想法多，適合研究和獨處', role: '生你的字，代表直覺和研究', so: '適合查資料、做規劃；想太多時先做一小步，別鑽牛角尖。' },
  正官: { tone: 'good', claim: '適合照規矩辦正事', role: '剋你但有規矩的字，代表制度和長官', so: '送件、開會、見長官可以排今天；照流程走最順。' },
  七殺: { tone: 'bad', claim: '壓力比較大，別人的要求會變多', role: '剋你的字，代表壓力和挑戰', so: '先答應做得到的，做不到的講清楚什麼時候能好；下班後運動半小時，把壓力排掉。' },
  正財: { tone: 'good', claim: '適合處理錢和工作', role: '你剋的字，代表穩定的錢和正事', so: '對帳、談價格、把拖著的正事做完。' },
  偏財: { tone: 'good', claim: '可能有意外的機會', role: '你剋的字，代表機會財和人脈', so: '多和人聊聊、回覆邀約，機會常從人脈來。' },
  食神: { tone: 'good', claim: '心情好、人緣好', role: '你生出來的字，代表口福和表達', so: '適合聚餐、創作，把想法說出來。' },
  傷官: { tone: 'bad', claim: '說話容易得罪人', role: '你生出來的字，代表表達和反骨', so: '話說七分就好，批評的話留到明天；重要的訊息先存草稿，十分鐘後再送。' },
  比肩: { tone: 'info', claim: '適合找朋友、同儕一起做事', role: '和你同五行的字，代表朋友和同儕', so: '找人一起做比一個人硬撐順；分工先講清楚。' },
  劫財: { tone: 'bad', claim: '容易破財、和人起爭執', role: '和你同五行、會搶資源的字，代表競爭和花錢', so: '今天不借錢、不作保；想買的東西先放購物車，明天再結帳；和朋友分帳先講清楚。' },
};

/** 好的時辰（醒著的時段、黃道吉時、不沖生肖），最多兩個，例如「09:00–10:59、13:00–14:59」 */
function goodHours(hours) {
  if (!hours) return '';
  return hours.filter((x) => x.good && x.start >= '07:00' && x.start <= '21:00').slice(0, 2).map((x) => `${x.start}–${x.end}`).join('、');
}

const MINOR_CLAIM = { 相刑: '小摩擦多，文件和規定容易卡關', 自刑: '容易對自己太嚴、鑽牛角尖', 相害: '容易有誤會，說好的事被拖延', 相破: '計畫容易被小事打亂' };

/**
 * @param daily dailyIndex 的結果（要有 factors）
 * @param {{name?:string, lucky?:object|null, hours?:object[]|null}} o lucky：luckyItems；hours：hourGuide
 */
export function dailyMaster(daily, { name = '你', lucky = null, hours = null } = {}) {
  const f = daily.factors || {};
  const W = who(name);
  const points = [];
  const remedies = [];
  const boosts = [];
  const hrs = goodHours(hours);
  const zhi = Number.isInteger(f.zodiacIndex) ? ZHI[f.zodiacIndex] : null;
  if (f.clash && f.clash.includes('生肖')) {
    points.push({
      tone: 'bad', claim: '大事容易卡、出門容易有小狀況',
      because: `今天的地支和${W}的生肖（屬${f.animal}）站在正對面互相衝撞（沖），傳統上這種日子變動多、計畫容易被打亂。`,
      so: hrs ? `簽約、提案、告白這類大事能改期就改期；改不了就挑今天的吉時：${hrs}。` : '簽約、提案、告白這類大事能改期就改期；改不了就挑吉時表標「吉」的時段。',
    });
    remedies.push({
      title: `化解：沖生肖（屬${f.animal}）`,
      steps: [
        '出門前多確認一次行程，開車騎車慢一點。',
        zhi ? `民俗做法：身上帶一個屬${liuheAnimal(zhi)}的小物（和屬${f.animal}六合），取「合」來緩和「沖」。` : null,
      ].filter(Boolean),
    });
  }
  if (f.avoid) {
    points.push({
      tone: 'bad', claim: '今天做事比較費力、容易累',
      because: `今天的五行是「${f.avoid}」，是${W}的忌神（對你不利的五行）${f.primary ? `；${W}需要的是「${f.primary}」` : ''}，同樣的事要多花一點力氣。`,
      so: '重要的事排在精神最好的時段，做完多檢查一次。',
    });
    const b = f.primary ? WX_BOOST[f.primary] : null;
    remedies.push({
      title: `化解：忌神日（${f.avoid}）`,
      steps: [
        b ? `穿戴${W}的喜用色（${b.color}），提醒自己今天放慢一點。` : '今天放慢一點，重要的事多檢查一次。',
        lucky ? `重要的事往今天的喜神方（${lucky.xi}）或財神方（${lucky.cai}）去辦。` : null,
        b ? `今天${b.habit}，身體是運的本錢。` : null,
      ].filter(Boolean),
      note: '喜用色和方位是傳統的補運做法，當作一個讓自己定下心的儀式。',
    });
  } else if (f.favor) {
    points.push({
      tone: 'good', claim: '今天做事比較順手',
      because: `今天的五行是「${f.favor}」，正好是${W}的喜用（對你有幫助的五行），做事比較省力。`,
      so: '想推的事今天推，想談的事今天談。',
    });
  }
  const ss = DAY_SHISHEN[f.shishen];
  if (ss) {
    points.push({ tone: ss.tone, claim: ss.claim, because: `今天的天干和${W}的日主（八字裡代表${W}自己的字）比，是「${f.shishen}」——${ss.role}。`, so: ss.so });
  }
  if (f.clash && f.clash.includes('日支')) {
    points.push({
      tone: 'bad', claim: '情緒容易起伏，和親近的人容易拌嘴',
      because: `今天的地支沖到${W}的日支（八字裡代表自己和另一半的位置），傳統上感情和情緒容易起波動。`,
      so: '和另一半、家人說話放軟，今天不翻舊帳；心情浮躁先停十秒再回話。',
    });
  }
  // 刑、害、破（比沖輕）：一天只講一條，和今日指數只扣一次一致
  if (f.minor && f.minor.length) {
    const m = f.minor[0];
    const pos = m.pillar === '日柱' ? '日支（自己和另一半的位置）' : `生肖（屬${f.animal}）`;
    points.push({ tone: 'bad', claim: MINOR_CLAIM[m.type], because: `今天的地支和${W}的${pos}${m.type}：${RELATION[m.type].explanation}`, so: RELATION[m.type].advice });
  }
  if (f.harmony && f.harmony.length) {
    const what = f.harmony.map((x) => (x === '日支' ? '日支（自己和另一半的位置）' : x)).join('、');
    points.push({ tone: 'good', claim: '談事情、找人幫忙比較順', because: `今天的地支和${W}的${what}相合（互相吸引的組合），人和事都比較好說話。`, so: '適合約人、談合作、請人幫忙。' });
  }
  if (f.black) {
    points.push({
      tone: 'info', claim: '傳統上今天重要的事宜低調',
      because: `農民曆上今天是${f.tianShen}黑道日：傳統把每天分成黃道吉日和黑道日，黑道日辦大事比較不利。`,
      so: hrs ? `重要的事挑今天的黃道吉時（${hrs}），開始前先寫下步驟、照順序做。` : '重要的事挑吉時表標「吉」的時段，開始前先寫下步驟、照順序做。',
    });
  } else if (f.tianShen) {
    points.push({ tone: 'good', claim: '傳統上今天適合辦事', because: `農民曆上今天是${f.tianShen}黃道吉日（傳統上諸事比較順的日子）。`, so: '要送件、簽約、拜訪的事可以排今天。' });
  }
  // 好日子的方位（忌神日已經寫在化解裡，不重複）
  if (lucky && !f.avoid && (f.favor || daily.level === '大吉' || daily.level === '小吉')) {
    boosts.push(`今天的喜神方在${lucky.xi}、財神方在${lucky.cai}：談事情、見客戶可以往那個方向（傳統說法）。`);
  }
  return {
    badge: daily.level,
    verdict: `老師看${W}今天：${DAY_HEAD[daily.level] || DAY_HEAD.平}`,
    points: points.slice(0, 6),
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
const AREA_NAME = { love: '愛情', career: '事業', money: '財運', health: '健康' };
const AREA_FIX = {
  love: { title: '化解：感情運低', steps: ['少用訊息吵架，重要的話見面說。', '單身的人先把自己照顧好（運動、打扮、作息），好緣分才看得到你。', '有伴的人安排一次只有你們兩個的約會，聊聊最近的心情。'] },
  career: { title: '化解：事業運低', steps: ['重要的提案、面試、談判，排在這段期間比較順的日子（看走勢）。', '把手上的事列清單、照優先順序做完；低潮期不開新戰場。', '多問一句「你期待的是什麼」，減少和主管、同事的誤會。'] },
  money: { title: '化解：財運低', steps: ['大額消費、投資、借貸、作保都先緩一緩。', '這段期間記帳，把用不到的訂閱、月費砍掉。', '想投資先做功課，至少隔一週再決定。'] },
  health: { title: '化解：健康運低', steps: ['睡眠排第一：固定時間睡，睡前一小時不滑手機。', '運動、開車、騎車慢一點，避免受傷。', '小毛病早點看醫生，不要硬撐。'] },
};
const AREA_USE = {
  love: '感情運旺：想告白、想約會、想求婚，這段期間是好時機。',
  career: '事業運旺：提案、爭取升遷、談合作，就趁現在。',
  money: '財運旺：適合談加薪、整理理財計畫；投資還是要做功課。',
  health: '精神好：適合開始一個運動習慣，或去做健康檢查。',
};
// 每個面向由哪幾顆星的角度決定（直接用時運算分數的權重表，權重大的在前）：找得到是哪顆星讓它弱或強
const AREA_PLANETS = Object.fromEntries(['love', 'career', 'money', 'health'].map((a) => [a, Object.keys(WEIGHTS[a]).sort((x, y) => WEIGHTS[a][y] - WEIGHTS[a][x])]));
const PLANET_NAME = { Sun: '太陽', Moon: '月亮', Mercury: '水星', Venus: '金星', Mars: '火星', Jupiter: '木星', Saturn: '土星' };
const PLANET_ROLE = { Sun: '管自信和活力', Moon: '管情緒', Mercury: '管溝通和文書', Venus: '管感情和花錢', Mars: '管衝勁和火氣', Jupiter: '管機會和擴張', Saturn: '管責任和壓力' };
// 不順的行星相位：每顆星一句做法
const PLANET_FIX = {
  Saturn: '土星帶來壓力：把責任拆小、一次做一件；這是打基礎的時候，不是放棄的時候。',
  Mars: '火星帶來火氣：脾氣上來先停十秒，運動把多的精力用掉。',
  Mercury: '水星卡關：訊息、合約多確認一次，重要的事留文字紀錄。',
  Moon: '月亮讓情緒起伏：先照顧好心情，再做決定。',
  Venus: '金星不順：感情和花錢容易不如意，購物車先放一晚。',
  Sun: '太陽受壓：自信心容易受挫，別和人比較，專心做自己的事。',
  Jupiter: '木星過頭：容易太樂觀、答應太多，答應前先算算時間和預算。',
};
const PERIOD_HEAD = [
  [75, '運勢旺——該衝的就衝，好運是用出來的，不是存起來的。'],
  [60, '穩中有進——照計畫走，順的地方多出力、弱的地方守住。'],
  [45, '平平——不求大突破，把基本功做好，等下一波順的時候再衝。'],
  [0, '宜守——少冒險、多準備，低潮期打的底就是下次翻身的本錢。'],
];

/** 讓這個面向變弱（或變強）的那顆星，一句白話：「土星在摩羯座，與你的獅子座呈四分相（土星管責任和壓力；角度不和）」 */
function planetWhy(f, area, tone) {
  const hl = (f.highlights || []).find((x) => x.tone === tone && AREA_PLANETS[area].includes(x.key));
  if (!hl) return '';
  const where = hl.text || PLANET_NAME[hl.key];
  return `${where}——${PLANET_NAME[hl.key]}${PLANET_ROLE[hl.key]}，這個角度對你是${tone === 'bad' ? '壓力' : '助力'}`;
}

/** @param f computeFortune 的結果；label 例如「本週」「今年」；name 稱呼 */
export function periodMaster(f, { label = '這段時間', name = '你' } = {}) {
  const s = f.scores;
  const points = [];
  const remedies = [];
  const areas = Object.keys(AREA_NAME).sort((a, b) => s[a] - s[b]);
  const weak = areas.filter((x) => s[x] < 45).slice(0, 2);
  const strong = [...areas].reverse().filter((x) => s[x] >= 70).slice(0, 2);
  for (const a of weak) {
    const pw = planetWhy(f, a, 'bad');
    points.push({ tone: 'bad', claim: `${AREA_NAME[a]}是${label}最弱的一環`, because: `${AREA_NAME[a]} ${s[a]} 分（45 分以下算偏弱）${pw ? `，主要是${pw}` : '：管這方面的幾顆行星角度都不太順'}。`, so: AREA_FIX[a].steps[0] });
    remedies.push({ title: AREA_FIX[a].title, steps: AREA_FIX[a].steps.slice(1) });
  }
  for (const a of strong) {
    const pw = planetWhy(f, a, 'good');
    points.push({ tone: 'good', claim: `${AREA_NAME[a]}是${label}的強項`, because: `${AREA_NAME[a]} ${s[a]} 分（70 分以上算強）${pw ? `，有${pw}幫忙` : '：管這方面的幾顆行星角度都順'}。`, so: afterColon(AREA_USE[a]) });
  }
  // 四個面向都在中間時，至少講相對最弱和最好的（不然只剩一句斷語）
  if (points.length < 2) {
    const low = areas[0];
    const high = areas[areas.length - 1];
    if (!weak.includes(low)) {
      const pw = planetWhy(f, low, 'bad');
      points.push({ tone: 'info', claim: `${AREA_NAME[low]}相對最弱`, because: `四個面向裡${AREA_NAME[low]} ${s[low]} 分最低${pw ? `，主要是${pw}` : ''}。`, so: AREA_FIX[low].steps[0] });
    }
    if (points.length < 2 && !strong.includes(high) && high !== low) {
      const pw = planetWhy(f, high, 'good');
      points.push({ tone: 'good', claim: `${AREA_NAME[high]}相對最好`, because: `四個面向裡${AREA_NAME[high]} ${s[high]} 分最高${pw ? `，有${pw}幫忙` : ''}。`, so: afterColon(AREA_USE[high]) });
    }
  }
  if (f.period === 'year' && f.worst && f.best && f.worst.m !== f.best.m) {
    points.push({
      tone: 'info', claim: `${f.best.m} 月最順、${f.worst.m} 月要保守`,
      because: `把今年每個月的行星角度分數平均起來比，${f.best.m} 月最高、${f.worst.m} 月最低。`,
      so: `換工作、搬家、投資自己這類大事排在 ${f.best.m} 月；${f.worst.m} 月不做重大決定。`,
    });
  }
  const hard = (f.highlights || []).filter((x) => x.tone === 'bad' && PLANET_FIX[x.key]).slice(0, 2);
  if (hard.length) remedies.push({ title: '化解：不順的行星角度', steps: hard.map((x) => PLANET_FIX[x.key]) });
  const [, v] = PERIOD_HEAD.find(([min]) => s.overall >= min);
  return {
    badge: s.overall >= 60 ? '順' : s.overall >= 45 ? '平' : '宜守',
    verdict: `老師看${who(name)}${label}：整體 ${s.overall} 分，${v}`,
    points: points.slice(0, 6),
    why: [],
    remedies: remedies.slice(0, 3),
    boosts: [],
    combos: [
      { label: '人生時間軸', why: '看未來 10 年、12 個月的起伏', go: ['destiny', { tool: 'liunian' }] },
      { label: '開運佈置', why: '用喜用五行布置家裡和辦公桌', go: ['destiny', { tool: 'fengshui' }] },
    ],
  };
}

// ── 犯太歲：每一種的白話與化解（以前只有一句「可依習俗安太歲」）
export const TAISUI_FIX = {
  值太歲: { plain: '本命年：變動多、心情起伏大', steps: ['大事（換工作、買房、結婚）不是不能做，多準備、多問人，不要衝動決定。', '每個月留一個晚上給自己，把心情整理好。'] },
  沖太歲: { plain: '和太歲相沖：環境變動大（搬家、換工作、人事調動）', steps: ['與其被動地變，不如主動規劃：今年適合整理、準備，主動選擇要怎麼變。', '開車、運動、出遠門注意安全。'] },
  刑太歲: { plain: '刑太歲：容易有口舌、合約糾紛或小傷', steps: ['合約看清楚，不幫人作保、不簽看不懂的東西。', '說話留餘地，不在網路上和人吵；注意小傷，定期健檢。'] },
  害太歲: { plain: '害太歲：容易被誤會、遇到扯後腿的人', steps: ['重要的事留紀錄（Email、訊息），口頭答應的事再用文字確認。', '少說別人閒話，人際上多付出一點。'] },
  破太歲: { plain: '破太歲：計畫容易被打亂、容易破財', steps: ['時間和預算各多留兩成緩衝。', '不借錢給人，大額消費緩一緩。'] },
};
/** 那一年的生肖和你的生肖是什麼關係（白話） */
const TAISUI_REL = {
  值太歲: '兩個生肖一樣，叫值太歲（也就是本命年）',
  沖太歲: '兩個生肖站在正對面互相衝撞，叫沖太歲',
  刑太歲: '兩個生肖相刑（傳統上主糾紛、小傷的組合），叫刑太歲',
  害太歲: '兩個生肖相害（傳統上主誤會、小人的組合），叫害太歲',
  破太歲: '兩個生肖相破（傳統上主計畫被打亂的組合），叫破太歲',
};
const YEAR_LEVEL = {
  順: { tone: 'good', claim: '今年整體順，適合主動爭取', so: '換跑道、談加薪、投資自己都可以排今年。' },
  小順: { tone: 'good', claim: '今年小順，適合主動爭取', so: '換跑道、談加薪、投資自己都可以排今年。' },
  平: { tone: 'info', claim: '今年平穩，適合打基礎', so: '照自己的節奏走，把下一個好年份要用的本事先練好。' },
  注意: { tone: 'bad', claim: '今年變動或壓力比較多', so: '守成為主：借貸、作保、衝動投資都避開。' },
  小心: { tone: 'bad', claim: '今年好幾個壓力疊在一起', so: '守成為主：借貸、作保、衝動投資都避開。' },
};

/**
 * 一整年的化解（人生時間軸）。
 * @param {{name?:string, year:number, animal:string, zodiacZhi:string, taisui:string[], level:string, watchYears?:number[], goodYears?:number[], hardMonths?:string[]}} o
 */
export function yearMaster({ name = '你', year, animal, zodiacZhi, taisui = [], level, watchYears = [], goodYears = [], hardMonths = [] }) {
  const W = who(name);
  const ya = animalOfYear(year);
  const L = YEAR_LEVEL[level] || YEAR_LEVEL.平;
  const points = [{
    tone: L.tone, claim: L.claim,
    because: `把 ${year} 年的干支（流年）和${W}的八字對照：干支是不是${W}的喜用（有幫助的五行）、有沒有沖到八字裡的柱、犯不犯太歲，再加上土星和木星回歸，整體算出來是「${level}」。`,
    so: L.so,
  }];
  const remedies = [];
  const kinds = taisui.filter((t) => TAISUI_FIX[t]);
  for (const t of kinds) {
    points.push({ tone: 'bad', claim: `今年${afterColon(TAISUI_FIX[t].plain)}`, because: `${year} 年是${ya}年，${W}屬${animal}：${TAISUI_REL[t]}。`, so: TAISUI_FIX[t].steps.join('') });
  }
  if (!kinds.length && animal) {
    points.push({ tone: 'good', claim: '今年沒有犯太歲', because: `${year} 年是${ya}年，和${W}的生肖（屬${animal}）沒有沖、刑、害、破，也不是本命年。`, so: '不用特別安太歲，照自己的計畫走。' });
  }
  if (kinds.length) {
    remedies.push({
      title: '民俗做法：安太歲',
      steps: [`農曆正月到廟裡安太歲，或在家裡擺屬${liuheAnimal(zodiacZhi)}的小擺件（和屬${animal}六合），取「合」來緩和。`, '紅色的貼身衣物、手鍊是常見的習俗，圖個安心。'],
      note: '民俗做法是讓自己「今年要穩」的提醒；真正的化解是重點裡那些實際的做法。',
    });
  }
  if (level === '注意' || level === '小心') {
    remedies.push({ title: `化解：${level}的年份`, steps: ['健康檢查、保險先做好，把緩衝準備好。', '大決定前找一個信任的人聽聽意見，別一個人扛。'] });
  }
  if (hardMonths.length) {
    points.push({
      tone: 'bad', claim: `今年有 ${hardMonths.length} 段時間要特別小心`,
      because: `把今年每個月（以節氣換月）的干支和${W}的八字對照，${hardMonths.join('、')} 算出來是「小心」。`,
      so: '重要的決定和簽約可以避開這幾段，或多準備一點。',
    });
  }
  if (goodYears.length) {
    points.push({ tone: 'good', claim: `${[...goodYears].sort((a, b) => a - b).join('、')} 年比較順`, because: '把未來 10 年逐年用同樣的方法算，這幾年分數最高。', so: '換跑道、買房、創業這類大事，可以排在那幾年。' });
  }
  const verdict = level === '順' || level === '小順'
    ? `老師看${W} ${year} 年：順風年——好運不會自己來敲門，主動去爭取，今年的努力會有回報。`
    : level === '平'
      ? `老師看${W} ${year} 年：平穩年——照自己的節奏走，適合打基礎，為後面的好年份做準備。`
      : `老師看${W} ${year} 年：要多用心的一年——不是壞事會找上門，是要提早準備：穩住、不冒進，就能平安過。`;
  return {
    badge: level,
    verdict,
    points: points.slice(0, 6),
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
  印: { what: '貴人、學習和長輩的支持', how: '先充實自己、找到靠山，路會越走越順', act: ['定期請教前輩或老師，遇到難題先問人。', '進修、考證照：學歷和專業是你最好的護身符。'] },
  比劫: { what: '朋友、夥伴和自信', how: '找夥伴一起做，比一個人硬撐好', act: ['找志同道合的夥伴合作，或加入社群、同業公會。', '多運動、練體力：身體是你的本錢。'] },
  食傷: { what: '表達、才華和作品', how: '把會的東西展現出來，靠作品說話', act: ['經營一個展現才華的出口：寫作、做影片、教課、作品集。', '工作上主動提案、上台，讓別人看見你的能力。'] },
  財: { what: '資源、金錢和實際成果', how: '把能力變現、務實累積', act: ['把專長變成收入：接案、副業或爭取績效獎金。', '訂好理財計畫，每月固定存、固定投資。'] },
  官殺: { what: '目標、規範和責任', how: '給自己明確的目標和制度，反而發揮得最好', act: ['替自己訂期限和目標，寫下來、找人監督。', '進制度清楚的組織，或爭取需要扛責任的位置。'] },
};
/** 十神最多的偏偏是忌神時，太多會變成什麼負擔 */
export const ROLE_TOO_MUCH = {
  印: '想太多、依賴別人、光學不做', 比劫: '朋友借錢、合夥糾紛、和人硬碰硬', 食傷: '話太多、太衝、容易得罪人',
  財: '為錢操勞、投資貪多', 官殺: '壓力太大、被管太多、責任扛不完',
};
/** 太多時怎麼做 */
const ROLE_TOO_MUCH_FIX = {
  印: '想到就先做一小步，學了就用，別只想不做。',
  比劫: '不借錢、不作保，合夥前把錢和責任寫清楚；起爭執先退一步。',
  食傷: '話說七分、批評留到隔天；先聽完別人的再表達。',
  財: '別為錢操勞過度，投資不貪多、只用閒錢。',
  官殺: '把壓力拆小、學會說不，給自己固定的休息時間。',
};
/** 每一類十神是什麼（白話，放在括號裡） */
const ROLE_GLOSS = {
  印: '生你的五行，代表貴人、學習',
  比劫: '和你同五行，代表朋友、夥伴',
  食傷: '你生出來的五行，代表才華、表達',
  財: '你剋的五行，代表錢和成果',
  官殺: '剋你的五行，代表目標、規範和壓力',
};
const ROLE_ASSET = { 印: '學歷、證照和長輩的支持', 比劫: '朋友和夥伴', 食傷: '才華和作品', 財: '理財和務實的眼光', 官殺: '紀律和責任感' };
const STRENGTH = {
  身強: { short: '能量足', claim: '能量足、扛得住', so: '扛得起壓力和大機會；要小心的是太固執，重要的決定多聽一個人的意見。' },
  身弱: { short: '能量偏弱', claim: '能量偏弱、需要支援', so: '先把體力和專業顧好、找可靠的夥伴，再接大機會，別一個人硬撐。' },
  中和: { short: '不強不弱', claim: '能量不強不弱', so: '彈性大：順著喜用的方向走，事半功倍。' },
};
const YUN_WORD = { good: '順風運', bad: '逆風運', mixed: '好壞參半的運', neutral: '平穩的運' };
const YUN_PLAIN = { good: '干支都是你的喜用。', bad: '干支都是你的忌神。', mixed: '干支一個是喜用、一個是忌神。', neutral: '干支對你不喜也不忌。' };
const YUN_DO = {
  good: '想做的大事（創業、換跑道、置產）趁這十年做。',
  bad: '守成、學習、存錢：這十年打的底，是下一步大運的本錢。',
  mixed: '順的時段要把握，難的時段多存糧、多準備。',
  neutral: '照計畫穩穩走，把本事練好。',
};
/** 干支喜忌 → 好壞（同 reading.js）：有喜有忌是好壞參半，喜加平算順、忌加平算逆 */
function gzWord(t) {
  if (!t) return 'neutral';
  const p = [t.gan, t.zhi];
  const g = p.includes('喜');
  const b = p.includes('忌');
  return g && b ? 'mixed' : g ? 'good' : b ? 'bad' : 'neutral';
}

/** 日主強弱的證據（從 yongShen 的理由取出生月和幫身比例，講成白話；取不到就照原句） */
function strengthWhy(W, dm, ys) {
  const r0 = (ys.reasons || [])[0] || '';
  const r1 = (ys.reasons || [])[1] || '';
  const m = r0.match(/生在(.)月：月令屬(.)/);
  const pct = (r1.match(/占 (\d+)%/) || [])[1];
  const head = `日主（出生那天的天干，代表${W}自己）是${dm.gan}${dm.wx}`;
  if (!m || !pct) return `${head}。${[r0, r1].filter(Boolean).join('')}`;
  const de = r0.includes('得令');
  return `${head}；生在${m[1]}月，月份的五行（${m[2]}）${de ? '幫得上日主，叫得令' : '幫不上日主，叫失令'}；命盤裡幫日主的力量（同五行的比劫加上生它的印）占 ${pct}%，所以是${ys.strength}。`;
}

/**
 * @param {{name?:string, ys:object, gejuStatus?:string|null, dayun?:{ganzhi:string, tone:object|null}|null,
 *   dm?:{gan:string, wx:string}|null, image?:string, dom?:{group:string}|null, geju?:object|null,
 *   nextYun?:{ganzhi:string, startYear:number, tone:object|null}|null, year?:number|null}} o
 *   ys：yongShen；gejuStatus：geju 的狀態（成格、破格…）；dayun：目前大運和它對你的喜忌（ganzhiTone）；
 *   dm、image、dom、geju、nextYun：有給就逐點讀盤（日主強弱、喜用是哪一種十神、十神最多的是幫手還是負擔、格局主軸、換運）
 */
export function baziMaster({ name = '你', ys, gejuStatus = null, dayun = null, dm = null, image = '', dom = null, geju = null, nextYun = null, year = null }) {
  const W = who(name);
  const p = ys.primary;
  const b = WX_BOOST[p];
  const b2 = WX_BOOST[ys.secondary];
  const points = [];
  const remedies = [{
    title: `補運：多接觸「${p}」，其次是「${ys.secondary}」`,
    steps: [
      `顏色：衣服、手機殼、錢包用${b.color}${b2 && ys.secondary !== p ? `，其次${b2.color}` : ''}。`,
      `方位：書桌、床頭朝${b.dir}；出差、找工作可以優先考慮往${b.dir}。`,
      `家裡和辦公桌：多放${b.items}。`,
      `生活：${b.act}；${b.habit}。`,
    ],
    note: '這是傳統「補喜用」的做法：讓命盤的五行平衡一點。效果是提醒自己往順的方向走，不是換了顏色運就會變。',
  }];
  const avoid = ys.avoid.map((x) => (WX_BOOST[x] ? `${x}（${WX_BOOST[x].color}）` : x)).join('、');
  if (avoid) remedies.push({ title: `少碰：${ys.avoid.join('、')}`, steps: [`忌神的顏色、環境少用：${avoid}。`, '不用刻意避開到很極端，大面積、天天用的東西（衣服、房間主色）避開就好。'] });
  const st = STRENGTH[ys.strength] || STRENGTH.中和;
  const need = dm ? roleOf(dm.wx, p) : null;
  const N = need ? ROLE_NEED[need] : null;
  // 1. 日主和強弱
  if (dm) points.push({ tone: 'info', claim: `${dm.gan}${dm.wx}${image ? `（${image}）` : ''}，${st.claim}`, because: strengthWhy(W, dm, ys), so: st.so });
  // 2. 喜用：換成十神講白話（需要的是什麼），做法是兩件做得到的事
  if (N) {
    const lead = ys.strength === '身強' ? `${W}的能量偏多，需要「${p}」來平衡` : ys.strength === '身弱' ? `${W}的能量不夠，需要「${p}」來補` : `${W}的能量平衡，「${p}」最能幫${W}發揮`;
    points.push({
      tone: 'good', claim: `最需要「${p}」：${N.what}`,
      because: `${lead}；${p}對日主${dm.wx}來說是「${need}」（${ROLE_GLOSS[need]}）${ys.secondary !== p ? `，其次是「${ys.secondary}」` : ''}。所以${W}的路是${N.how}。`,
      so: N.act.join(''),
    });
  } else {
    points.push({
      tone: 'good', claim: `最需要「${p}」${ys.secondary !== p ? `，其次是「${ys.secondary}」` : ''}`,
      because: `喜用（對你最有幫助的五行）是讓命盤平衡的那一個：${[ys.reasons && ys.reasons[1], ys.reason].filter(Boolean)[0] || `${W}是${ys.strength}`}`,
      so: `生活裡多接觸「${p}」：${b.act}。`,
    });
  }
  // 3. 十神最多的是幫手還是負擔（不喜不忌的不講，免得重點太多）
  if (dm && dom && dom.group) {
    const domWx = WX_OF_ROLE(dm.wx, dom.group);
    if (dom.group === need || domWx === ys.secondary) {
      points.push({ tone: 'good', claim: `命盤裡最多的${dom.group}正好幫得上忙`, because: `把八字的字依十神分類，最多的是${dom.group}（${ROLE_GLOSS[dom.group]}），它的五行「${domWx}」正是${domWx === p ? '喜用' : '次要的喜用'}：天生的資源站在${W}這邊。`, so: `把${ROLE_ASSET[dom.group]}當成主要的武器。` });
    } else if (ys.avoid.includes(domWx)) {
      points.push({ tone: 'bad', claim: `命盤裡${dom.group}太多，反而是負擔`, because: `把八字的字依十神分類，最多的是${dom.group}（${ROLE_GLOSS[dom.group]}），它的五行「${domWx}」是忌神（對你不利的五行），太多時容易${ROLE_TOO_MUCH[dom.group]}。`, so: ROLE_TOO_MUCH_FIX[dom.group] });
    }
  }
  // 4. 格局：主軸和成敗（因為看的是出生月份那個字）
  const status = geju ? geju.status : gejuStatus;
  if (status) {
    const core = geju && geju.info ? geju.info.core : '';
    const gname = geju ? geju.name : '格局';
    const look = `看出生月份那個字的十神，${geju ? `格局是${gname}` : '定出格局'}`;
    if (status === '成格') {
      points.push({ tone: 'good', claim: core ? `主軸是${core}，先天條件不錯` : '格局成格，先天條件不錯', because: `${look}，而且命盤裡沒有破壞它的字（成格）。`, so: core ? `往「${core}」的方向發展最順手。` : '順著先天的優勢走就好。' });
    } else if (status === '破格' || status === '成中帶忌') {
      points.push({ tone: 'bad', claim: core ? `主軸是${core}，但有缺口` : '格局有缺口，要靠後天補', because: `${look}，但命盤裡有破壞它的字（${status}），先天的優勢打了折扣。`, so: '先把一兩個強項做深，再用後天的環境補缺口。' });
      remedies.push({ title: '化解：格局有缺口', steps: ['後天補：選和喜用五行相關的工作、環境（到「工作與未來方向」看適合的行業）。', '大運走到喜用的十年是發揮期，提早準備；走到忌神的十年以守成、學習為主。', '專心經營一兩個強項，比到處補洞有效。'] });
    } else if (core) {
      points.push({ tone: 'info', claim: `一生的主軸：${core}`, because: `${look}；命盤裡沒有特別幫它或破壞它的字（${status}）。`, so: `順著「${core}」的方向發展就好。` });
    }
  }
  // 5. 現在的大運，五年內換運就一起講
  if (dayun && dayun.tone) {
    const w = gzWord(dayun.tone);
    const change = nextYun && year && nextYun.startYear > year && nextYun.startYear - year <= 5 && gzWord(nextYun.tone) !== w;
    const nw = change ? gzWord(nextYun.tone) : null;
    points.push({
      tone: w === 'good' ? 'good' : w === 'bad' ? 'bad' : 'info',
      claim: `現在這十年是${YUN_WORD[w]}${change ? `，${nextYun.startYear} 年轉為${YUN_WORD[nw]}` : ''}`,
      because: `大運（每 10 年換一次的運勢）現在走${dayun.ganzhi}：${dayun.tone.text || YUN_PLAIN[w]}${change ? `${nextYun.startYear} 年換成${nextYun.ganzhi}：${(nextYun.tone && nextYun.tone.text) || YUN_PLAIN[nw]}` : ''}`,
      so: `${YUN_DO[w]}${change ? (nw === 'bad' ? `${nextYun.startYear} 年前先存糧、打底。` : nw === 'good' ? `${nextYun.startYear} 年起可以開始衝，現在先準備。` : '') : ''}`,
    });
    if (dayun.tone.gan === '忌' && dayun.tone.zhi === '忌') remedies.push({ title: '化解：逆風的大運', steps: ['不做超出能力的擔保和投資，重大決定多問人。', '用上面的補運做法把能量補回來。'] });
  }
  // 細節：取用的理由（重點已經講了強弱和喜用，這裡放「為什麼取這個五行」的原句和派別差異）
  const why = (ys.reasons || []).slice(2).map((text) => ({ tone: 'info', text }));
  const verdict = dm
    ? `老師看${W}的八字：${dm.gan}${dm.wx}、${st.short}，最需要「${p}」——${N.what}。`
    : `老師看${W}的八字：最需要「${p}」${ys.secondary !== p ? `，其次是「${ys.secondary}」` : ''}；缺的不用怕，補得到，走順的方向事半功倍。`;
  return {
    badge: `喜${p}`,
    verdict,
    points: points.slice(0, 6),
    why,
    remedies: remedies.slice(0, 5),
    boosts: [],
    combos: [
      { label: '工作與未來方向', why: '用喜用五行挑行業和工作環境', go: ['destiny', { tool: 'career' }] },
      { label: '開運佈置', why: '家裡、辦公桌照喜用五行擺', go: ['destiny', { tool: 'fengshui' }] },
      { label: '人生時間軸', why: '哪幾年順、哪幾年要守', go: ['destiny', { tool: 'liunian' }] },
    ],
  };
}

// ── 紫微：化忌落在哪一宮，就是這一生最要用心的地方（流年化忌是今年要用心的地方）
export const JI_FIX = {
  命宮: '對自己別太苛求：把標準寫下來，做到八成就給自己鼓勵；多運動、多和人聊，別悶著。',
  兄弟: '兄弟姊妹、合作夥伴之間，錢和責任分清楚，口頭的約定寫下來。',
  夫妻: '感情上容易牽掛、計較：把期待說出口，不要讓對方猜；吵架不過夜。',
  子女: '對孩子（或下屬、學生）別操心太多：給方向、放手讓他試。',
  財帛: '錢容易進來也容易出去：自動扣款存錢、記帳，不借錢、不作保。',
  疾厄: '身體是最該照顧的地方：定期健檢、規律作息，小毛病早點看。',
  遷移: '出外、搬家、出差多準備：行程確認兩次，交通注意安全。',
  僕役: '朋友、同事的事別一肩扛：慎選合作對象，不做擔保。',
  交友: '朋友、同事的事別一肩扛：慎選合作對象，不做擔保。',
  官祿: '工作上容易卡關、壓力大：按部就班、留紀錄；換工作前先找好下一步。',
  田宅: '房子、家裡的事多謹慎：買房、裝修多比較、多看合約。',
  福德: '想太多、睡不好：給自己固定的放鬆時間，培養一個讓你專心的興趣。',
  父母: '和長輩、主管的溝通多一點耐心：先聽完再回應，重要的事當面談。',
};

const PALACE_DOMAIN_SHORT = { 命宮: '自己的狀態', 兄弟: '兄弟和夥伴', 夫妻: '感情', 子女: '子女和晚輩', 財帛: '錢', 疾厄: '身體', 遷移: '出外發展', 僕役: '朋友和人脈', 交友: '朋友和人脈', 官祿: '事業', 田宅: '家和不動產', 福德: '心情和興趣', 父母: '長輩和上司' };
const dom = (p) => PALACE_DOMAIN_SHORT[bare(p)] || p;
const bare = (p) => (p && p !== '命宮' ? p.replace(/宮$/, '') : p);
const pal = (p) => (bare(p) === '命宮' ? '命宮' : `${bare(p)}宮`);
/** 化忌那一宮的做法（冒號後面那段；命宮、子女這類沒有冒號的照原句） */
const jiDo = (p) => (JI_FIX[bare(p)] ? afterColon(JI_FIX[bare(p)]) : '這方面多花心思、多留緩衝。');
const TONE_PLAIN = { good: '吉星多', bad: '煞星（帶來壓力的星）比較多', mid: '吉星、煞星差不多' };
/** 結論要短（40 字內）：太長就在 36 字前最後一個頓號切開 */
function shortClause(t) {
  if (t.length <= 36) return t;
  const cut = t.lastIndexOf('、', 36);
  return cut > 8 ? t.slice(0, cut) : t.slice(0, 36);
}

/**
 * @param {{name?:string, natalJi?:{star:string, palace:string}|null, yearJi?:{star:string, palace:string}|null, year?:number,
 *   summary?:object|null, mingTone?:'good'|'mid'|'bad'|null, pattern?:{name:string, tone:string}|null}} o
 *   summary：ziweiSummary 的結果；有給就逐點讀盤（命宮主星、三方四正和格局、生年祿忌、強弱宮、現在的大限、今年的化忌）
 */
export function ziweiMaster({ name = '你', natalJi = null, yearJi = null, year = null, summary = null, mingTone = null, pattern = null }) {
  const W = who(name);
  const points = [];
  const why = [];
  const yearLabel = year ? `${year} 年` : '今年';
  let verdict;
  let badge = null;
  if (summary) {
    const S = summary;
    const [first, ...rest] = S.ming.text.split(/(?<=[，。])/);
    const firstClause = shortClause(first.replace(/[，。]$/, ''));
    const stars = S.ming.stars.join('、');
    // 1. 命宮：個性（結論）← 命宮坐什麼主星（證據）
    points.push({
      tone: 'info', claim: firstClause,
      because: `命宮（紫微 12 宮裡代表「${W}這個人」的宮）坐的是${stars}${S.ming.borrowed ? '（命宮沒有主星，借對面那一宮的來看）' : ''}。${rest.length ? `同一組星也代表：${rest.join('')}` : ''}`,
    });
    // 2. 先天條件：三方四正和格局一起講（吉格配上煞星多，是「底子好、過程要磨」，不是單純的好或壞）
    const pg = pattern && pattern.tone === 'good';
    const pb = pattern && pattern.tone === 'bad';
    const sanfang = `命宮的三方四正（命宮連同對宮和兩個三合宮一起看）${TONE_PLAIN[mingTone] || '吉星、煞星差不多'}`;
    const pat = pattern ? `；命宮格局是${pattern.name}${pg ? '（吉格）' : pb ? '（要小心的格局）' : ''}${pattern.text ? `：${pattern.text}` : '。'}` : '。';
    if (mingTone === 'bad' && pg) points.push({ tone: 'info', claim: '底子好，但過程要多磨練', because: `${sanfang}${pat}`, so: '遇到挫折當作磨練，別急著換方向；把一兩件擅長的事做深。' });
    else if (mingTone === 'good' && pb) points.push({ tone: 'info', claim: `條件好，但要小心${pattern.name}`, because: `${sanfang}${pat}`, so: '條件好更要選對方向，別在老地方跌倒。' });
    else if (mingTone === 'good') points.push({ tone: 'good', claim: '先天條件不錯', because: `${sanfang}${pat}`, so: '順著命宮主星的個性去發揮，事半功倍。' });
    else if (mingTone === 'bad') points.push({ tone: 'bad', claim: '先天比較辛苦，靠後天會越來越好', because: `${sanfang}${pat}`, so: '先把基本功和身體顧好，穩穩累積，比到處試更有效。' });
    else if (pattern) points.push({ tone: pg ? 'good' : pb ? 'bad' : 'info', claim: `命宮格局：${pattern.name}`, because: `${sanfang}${pattern.text ? `；${pattern.text}` : '。'}` });
    // 3. 生年化祿、化忌：福氣和功課
    const lu = S.mutagens.find((m) => m.mutagen === '化祿');
    const ji = S.mutagens.find((m) => m.mutagen === '化忌');
    let luji = '';
    if (lu && ji) {
      const same = bare(lu.palace) === bare(ji.palace);
      luji = same ? `${dom(lu.palace)}是最大的福氣，也是最放不下的地方` : `${dom(lu.palace)}是福氣，${dom(ji.palace)}是功課`;
      const cross = [
        S.weak.includes(lu.palace) ? `不過${pal(lu.palace)}的三方四正偏弱：機會會來，要把握、別揮霍` : '',
        S.strong.includes(ji.palace) ? `${pal(ji.palace)}的三方四正還算強：壓力大，也做得出成績` : '',
      ].filter(Boolean);
      points.push({
        tone: 'info', claim: luji,
        because: `出生年的天干在四顆星加上「四化」：化祿（好運、順利的記號）落在${pal(lu.palace)}，化忌（卡關、放不下的記號）落在${pal(ji.palace)}${cross.length ? `；${cross.join('；')}` : ''}。化忌不是壞，是「執著」：在那件事上多花心思，往往也最有成就。`,
        so: same ? `多投入在${dom(lu.palace)}，同時${jiDo(ji.palace)}` : `多投入在${dom(lu.palace)}；${dom(ji.palace)}方面，${jiDo(ji.palace)}`,
      });
    } else if (ji || natalJi) {
      const j = ji || natalJi;
      points.push({ tone: 'bad', claim: `${dom(j.palace)}是最要用心的功課`, because: `出生年的化忌（卡關、放不下的記號）落在${pal(j.palace)}。化忌不是壞，是「執著」：在那件事上多花心思，往往也最有成就。`, so: jiDo(j.palace) });
    } else if (lu) {
      points.push({ tone: 'good', claim: `${dom(lu.palace)}是福氣`, because: `出生年的化祿（好運、順利的記號）落在${pal(lu.palace)}。`, so: `多投入在${dom(lu.palace)}。` });
    }
    // 4. 強弱宮
    if (S.strong.length) {
      points.push({
        tone: 'info', claim: `強項：${S.strong.slice(0, 3).map(dom).join('、')}`,
        because: `把 12 宮各自的三方四正吉星、煞星加總，這幾宮的吉星最多${S.weak.length ? `；要多花心力的是${S.weak.slice(0, 3).map(dom).join('、')}` : ''}。`,
        so: `重要的事多借助強項${S.weak.length ? `；${dom(S.weak[0])}方面多準備、別硬撐` : ''}。`,
      });
    }
    // 5. 現在的大限
    const now = S.decades.find((d) => d.current);
    if (now) {
      points.push({
        tone: now.tone === 'good' ? 'good' : now.tone === 'bad' ? 'bad' : 'info',
        claim: `現在這十年（${now.from}–${now.to} 歲）${{ good: '是順的十年', bad: '是辛苦的十年', mid: '是平穩的十年' }[now.tone] || '是平穩的十年'}`,
        because: `大限（紫微每 10 年走一宮）現在走到${pal(now.palace)}，這一宮的三方四正${TONE_PLAIN[now.tone] || '吉星、煞星差不多'}。`,
        so: `重心放在${now.focus.replace(/。$/, '')}。`,
      });
    }
    // 細節：身宮、化權、化科（重點沒講到的）
    if (S.body) why.push({ tone: 'info', text: S.body.text });
    for (const m of S.mutagens.filter((x) => x.mutagen === '化權' || x.mutagen === '化科')) if (m.text) why.push({ tone: 'info', text: m.text });
    verdict = `老師看${W}的紫微盤：${firstClause}${luji ? `；${luji}` : ''}。`;
    badge = S.ming.stars.length ? `命宮${S.ming.stars.join('')}` : null;
  } else {
    if (natalJi && natalJi.palace) {
      points.push({ tone: 'bad', claim: `${dom(natalJi.palace)}是這一生最要用心的功課`, because: `出生年的天干讓${natalJi.star}化忌（卡關、放不下的記號），落在${pal(natalJi.palace)}。化忌不是壞，是「執著」：在那件事上多花心思，往往也最有成就。`, so: jiDo(natalJi.palace) });
    }
    verdict = `老師看${W}的紫微盤：${natalJi && natalJi.palace ? `化忌在${pal(natalJi.palace)}，${dom(natalJi.palace)}是${W}的功課，也是修練場。` : '四化分布平均，沒有特別卡的地方；照命宮主星的個性去發揮就好。'}`;
  }
  // 6. 今年的化忌
  if (yearJi && yearJi.palace) {
    const same = natalJi && bare(natalJi.palace) === bare(yearJi.palace);
    points.push({
      tone: 'bad', claim: `${yearLabel}${dom(yearJi.palace)}要多花心力`,
      because: `${yearLabel}的天干讓${yearJi.star}化忌（卡關的記號），落在${W}的${pal(yearJi.palace)}${same ? '，和出生的化忌同一宮，今年更明顯' : ''}。`,
      so: jiDo(yearJi.palace),
    });
  }
  return {
    badge,
    verdict,
    points: points.slice(0, 6),
    why,
    remedies: [],
    boosts: [],
    combos: [
      { label: '綜合解讀', why: '八字、紫微、星盤一起看，哪些說法一致', go: ['destiny', { tool: 'reading' }] },
      { label: '人生時間軸', why: '大限、流年哪幾年要注意', go: ['destiny', { tool: 'liunian' }] },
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
  權力線: '爭取帶人、帶專案的機會；記得先聽團隊的意見。',
  物質線: '訂好存錢和資產的目標，這條線的人最做得到。',
  感情線: '善用同理心幫人，但別把別人的情緒全扛在自己身上。',
  智慧線: '把分析和規劃的能力用在學習、研究或幫人做決定。',
  事業線: '給自己一個長期目標，分階段完成，這條線的人最撐得住。',
  人緣線: '多參加社團、聚會，貴人常從人脈來。',
};
/** 天賦數在九宮格空缺時，每週可以練的小事 */
const TALENT_PRACTICE = { 1: '主動帶一件小事', 2: '當一次協調的角色', 3: '寫一篇文章或上台分享', 4: '把一件事從頭規劃到完成', 5: '嘗試一個新環境', 6: '照顧身邊的一個人', 7: '安靜讀完一本書', 8: '管一次預算', 9: '當一次志工' };
/** 流年數：今年具體可以做的事 */
const PY_DO = {
  1: '立一個新目標、主動出擊，換跑道也適合今年。',
  2: '多和人合作、耐心等時機，感情和夥伴關係多經營。',
  3: '多曝光、多創作，把作品和想法分享出去。',
  4: '踏實工作、整理財務和健康，打好下一階段的基礎。',
  5: '保持彈性，搬家、轉職、旅行的機會來了可以接。',
  6: '多留時間給家人和伴侶，該兌現的承諾今年兌現。',
  7: '進修、研究、獨處思考，重大決定別衝動。',
  8: '爭取升遷、加薪，把努力換成實際成果。',
  9: '結束不適合的人事物，為下一個循環騰出空間。',
};

/**
 * @param {{name?:string, lp:object, grid:object, py:number, meanings:object, missingText:object, manyText:object, pyText:object, detail:object}} o
 *   lp：lifePath；grid：grid；py：流年數；其他是 numerology.js、reading.js、reading-texts.js 的文字表（由畫面傳進來，這裡不載入）
 */
export function numerologyMaster({ name = '你', lp, grid, py, meanings, missingText, manyText, pyText, detail }) {
  const W = who(name);
  const n = lp.number;
  const points = [];
  const why = [];
  const remedies = [];
  const boosts = [];
  const head = meanings[n].text.split('；');
  const lpMissing = grid.missing.includes(n);
  const lpMany = grid.many.includes(n);
  // 1. 主命數
  points.push({
    tone: 'info', claim: `主命數 ${n}「${meanings[n].title}」：${head[0]}`,
    because: lp.total === n ? `生日的每個數字加起來是 ${n}（主命數，代表這輩子的主要課題）。` : `生日的每個數字加起來是 ${lp.total}，再加到一位數得到 ${n}（主命數，代表這輩子的主要課題）。`,
    // 主命數在九宮格空缺時，功課是「從零練起」（下一點）；一般主命數的功課（例如 6「別把責任都扛在身上」）講的是特質太強，兩個說法相反，不能一起給
    so: !lpMissing && head[1] ? `${head[1].replace(/。$/, '')}。` : undefined,
  });
  // 2. 主命數在九宮格空缺，或出現太多次
  if (lpMissing) {
    const [desc, practice] = missingText[n].split('；');
    points.push({ tone: 'bad', claim: `主命數 ${n} 的課題要從零練起`, because: `把生日的數字填進 1～9 的九宮格，${n} 一次都沒有出現（空缺數）：${desc.replace(/。$/, '')}，常要花比別人多的力氣，練成了就是${W}的招牌。`, so: `${(practice || '').replace(/。$/, '')}；每天做一件和「${meanings[n].title}」有關的小事，累積一個月再回頭看。` });
  } else if (lpMany) {
    const [desc, fix] = manyText[n].split('平衡：');
    points.push({ tone: 'bad', claim: `${n} 的特質太鮮明，要小心過頭`, because: `${n} 在生日數字裡出現 ${grid.counts[n]} 次（3 次以上算太多）：${desc.trim()}`, so: fix || '提醒自己留一點彈性。' });
  }
  // 3. 天賦數：在九宮格也空缺的要刻意練
  const talent = [...new Set(lp.talent)].filter((t) => t >= 1 && meanings[t]);
  const gaps = talent.filter((t) => grid.missing.includes(t) && t !== n);
  if (talent.length) {
    const titles = talent.map((t) => `「${meanings[t].title}」`).join('和');
    points.push({
      tone: 'good', claim: `天賦是${titles}的能力`,
      because: `加到一位數之前的兩位數是 ${lp.total}（天賦數），裡面的 ${talent.join('、')} 代表天生比較不費力的能力${gaps.length ? `；不過 ${gaps.join('、')} 沒有出現在${W}的生日數字裡，要刻意練才會出來` : ''}。`,
      so: gaps.length ? `每週固定練一次（例如${TALENT_PRACTICE[gaps[0]]}），讓天賦從潛力變成本事。` : `多接需要${titles}的事，最容易被看見。`,
    });
  }
  // 4. 九宮格的連線
  const L = grid.lines;
  if (L.length) {
    const firstClause = L[0].text.split('，')[0];
    points.push({
      tone: 'good', claim: `${L.map((l) => l.name).join('、')}：${firstClause}`,
      because: `生日的數字在九宮格裡連成一條線（${L.map((l) => `${l.name} ${l.nums.join('-')}`).join('、')}）：三個數字都有，代表那種能力是完整的${L[0].text.slice(firstClause.length).replace(/^，/, '：') || '。'}`,
      so: LINE_USE[L[0].name] || '把這股能力用在長期的目標上。',
    });
    for (const l of L.slice(1)) boosts.push(`${l.name}（${l.nums.join('-')}）：${l.text}`);
  } else {
    points.push({ tone: 'info', claim: '特質分散，彈性大', because: '生日的數字在九宮格裡沒有三個連成一條線，不偏向某一種能力。', so: '多嘗試，再挑一個方向深耕。' });
  }
  // 5. 今年的流年數
  if (pyText[py]) points.push({ tone: 'info', claim: `今年是「${beforeColon(pyText[py])}」`, because: `流年數用生日的月、日加上今年的年份，一直加到一位數：今年是 ${py}。`, so: PY_DO[py] });
  // 細節：事業和感情的傾向、其他空缺和太多的數字
  why.push({ tone: 'info', text: `事業：${detail[n].career}感情：${detail[n].love}` });
  for (const m of grid.missing.filter((x) => x !== n && !gaps.includes(x)).slice(0, 3)) why.push({ tone: 'info', text: `缺 ${m}：${missingText[m]}` });
  for (const m of grid.many.filter((x) => x !== n)) {
    why.push({ tone: 'bad', text: `${m} 出現 ${grid.counts[m]} 次：${manyText[m].split('平衡：')[0]}` });
    remedies.push({ title: `${m} 太多：怎麼平衡`, steps: [manyText[m].split('平衡：')[1] || manyText[m]] });
  }
  const verdict = `老師看${W}的生命靈數：主命數 ${n}「${meanings[n].title}」${lpMissing ? '，但它在生日數字裡空缺，課題要從零練起' : lpMany ? `，而且出現 ${grid.counts[n]} 次，要小心過頭` : `——${head[0]}`}。`;
  return {
    badge: `主命數 ${n}`,
    verdict,
    points: points.slice(0, 6),
    why,
    remedies: remedies.slice(0, 3),
    boosts,
    combos: [
      { label: '綜合解讀', why: '生命靈數和八字、紫微、星盤一起看，哪些說法一致', go: ['destiny', { tool: 'reading' }] },
      { label: '工作與未來方向', why: '適合的工作、薪水和準備度', go: ['destiny', { tool: 'career' }] },
    ],
  };
}

/** 擇日時想要的日子不好、又改不了：怎麼把風險降到最低 */
export const FIXED_DATE_FIX = {
  title: '日子改不了怎麼辦？',
  steps: [
    '挑當天的吉時辦最關鍵的那一步（簽名、出發、開幕、遞件）：到「今日」的吉時表看，避開沖你生肖的時段。',
    '能拆就拆：先做準備的部分，正式的那一步放到吉時。',
    '把能控制的事先做好：文件再看一次、行程多留時間、身體睡飽。',
    '民俗做法：出門前拜拜、穿喜用色，給自己一個「我準備好了」的儀式。',
  ],
};
