// 年份後面括號歲數：使用者要「年份會發生的事情，都括弧幾歲」（2026-12-12）。
// 歲數是那一年生日過後的實歲（年份減出生年），和人生時間軸、工作時間軸列上的「N 歲」同一個算法，
// 同一個年份在不同卡片上才不會差一歲。大運、紫微大限傳統上講虛歲，畫面上另外標「虛歲」，不用這裡的寫法。
// 不知道出生年（生日資料不完整）時只寫年份，不猜歲數。

/** 台灣民法 18 歲成年：未滿 18 歲用孩子的講法（我需要的人、人生專題、工作方向共用） */
export const ADULT = 18;

/**
 * 六十歲（實歲）起用長輩的講法：lifeAt 的年紀段，和紫微大限「那一步開始時幾歲」用同一條線
 * （紫微 decadeFocus：實歲 60 歲以後才開始的那步講長輩的事，大人回頭看、往後看那步都一樣）
 */
export const OLD_AGE = 60;

/**
 * 上小學的年紀：未滿 6 歲用學齡前（tot）的講法，講給照顧的大人聽（作息、陪伴、安全、學說話）。
 * 2027-01-02 用虛構的小芽（10 個月大）重現：孩子的講法是寫給小學以上的人看的，20 頁裡有 12 頁的結論在講
 * 功課、考試、同學，「怎麼做」幾乎每一條都叫孩子自己去做（問老師、約同學、存零用錢），十個月大的孩子用不上。
 * 台灣滿 6 歲（到那年 9 月 1 日）上小學；這裡和 ADULT 同一種算法，用那一年生日過後的歲數，滿 6 歲那一年就照上學的孩子講。
 */
export const SCHOOL_AGE = 6;

/**
 * 年紀分四段，講法跟著換：tot（未滿 6 歲）講給照顧的大人聽；young（6–17 歲）講讀書、才藝、交朋友；work（18–59 歲）講工作；
 * old（六十歲以上）講生活上的做法，不叫七、八十歲的人跑客戶、跟主管要目標，也不說「長輩、老師是最大的助力」。
 * 以前只分 work 和 old，看六歲小孩也寫「有晚輩、學生聽他說」「多跑客戶、多接案子」「長輩的意見聽完，自己拍板」
 * （12/15 用虛構的六歲小孩重現）。貴人專題、綜合解讀、我需要的人用今年的年齡，人生時間軸用每一年的年齡，
 * 同一個人在各處才不會一邊講工作、一邊講讀書。沒有出生年時當 work。
 * 放這裡不放 people-texts.js：人生時間軸每一年都要分，為了一個函式載入 50KB 的文字檔不划算。
 */
export const lifeAt = (birthYear, year) => {
  if (!Number.isInteger(birthYear)) return 'work';
  const age = year - birthYear;
  return age < SCHOOL_AGE ? 'tot' : age < ADULT ? 'young' : age >= OLD_AGE ? 'old' : 'work';
};

/** 幾個人在一起時照最小的那個講：有學齡前就是 tot，有上學的孩子就是 young，都是大人照大人講 */
export const youngest = (lives) => ['tot', 'young'].find((l) => lives.includes(l)) || 'work';

/** 未滿 18 歲（學齡前或上學的孩子）：不講工作、買房、婚姻的判斷都用這個，不要直接比 'young'（tests/tot.test.js 會擋） */
export const isKid = (life) => life === 'tot' || life === 'young';

const plain = (x) => Boolean(x) && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype;
/** b 疊在 a 上面：物件一層一層疊，Map 逐鍵疊，其他（字串、函式、陣列）整個換掉；b 沒寫的沿用 a */
function over(a, b) {
  if (b === undefined) return a;
  if (a instanceof Map && b instanceof Map) return new Map([...a, ...b]);
  if (!plain(a) || !plain(b)) return b;
  return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, over(a[k], b[k])]));
}
/**
 * 把照年紀分的表補上學齡前：凡是有 young 的地方都補一個 tot，沒另外寫的沿用 young（上學的孩子）。
 * 各處查表的寫法是「表[life]」找不到就用大人的；少補一張表，學齡前的孩子就會默默變回大人的講法（談薪水、簽約），
 * 所以在表的定義補，不在一百多個查表的地方各補一次。
 */
export function withTot(t) {
  if (Array.isArray(t)) return t.map(withTot);
  if (!plain(t)) return t;
  const out = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, k === 'young' || k === 'tot' ? v : withTot(v)]));
  if ('young' in t) out.tot = over(t.young, t.tot);
  return out;
}

/**
 * 今年的流年快過完了（離下一個立春 90 天內，約立冬以後）：排「哪一年做」的建議（換工作、考證照、買房…）改從明年排。
 * 換工作從投履歷到離職交接、買房從看房到簽約都要兩三個月，排在只剩幾週的流年等於來不及做。
 * 2026-12-18 第三十六輪（工作頁）：12 月看還寫「2026（36 歲）是轉換的好時機」，那一年的流年到立春只剩七週；
 * 第三十七輪人生專題用同一條線（12 月看還寫「想考的證照今年就報」）。
 * 立春取 2 月 4 日（實際在 3～5 日，差一天不影響 90 天的判斷）。y0 是那一張卡第一年的立春年（{ year }）：
 * 孩子從 18 歲排起的年份不會碰到；時間軸沒換年（資料舊了、已經過了立春）不硬算。
 * 放這裡不放 bazi.js：bazi.js 第一次打開就要下載（首次開啟有預算），工作頁和人生專題都會載入這個檔。
 */
const LATE_DAYS = 90;
// 離下一個立春還有幾天（lateInYear、yearLeftWord 共用同一個立春日）
const daysLeft = (today, y0) => (Date.UTC(y0.year + 1, 1, 4) - Date.UTC(today.y, today.m - 1, today.d)) / 86400000;
export function lateInYear(today, y0) {
  if (!today || !y0) return false;
  const left = daysLeft(today, y0);
  return left >= 0 && left <= LATE_DAYS;
}

/**
 * 今年的流年還剩多久（lateInYear 為真時才用）：「剩不到一個月」「剩不到兩個月」「剩不到三個月」。
 * 工作運卡講為什麼從明年看（第四十一輪）：12 月中是不到兩個月、1 月中是不到一個月；寫「只剩幾週」在 11 月初（13 週）就不對了
 */
export function yearLeftWord(today, y0) {
  const n = Math.min(3, Math.max(1, Math.ceil(daysLeft(today, y0) / 30.5)));
  return `剩不到${'一兩三'[n - 1]}個月`;
}

/**
 * 興趣與性格測驗自己作答的年紀：題目是寫給國中以上的人的（「處理公文、表單和行政事務」「在聚會裡，我常是炒熱氣氛的人」），
 * 要本人作答；大人代答，量到的是大人的印象。台灣國中的生涯輔導才開始做興趣量表，所以 12 歲（上國中）起讓本人做。
 * 2026-12-17 用虛構的小寶（6 歲）重現：工作方向叫六歲小孩「做「興趣與性格測驗」（約 6 分鐘）」
 */
export const QUIZ_AGE = 12;

/**
 * 流年沖剋的孩子講法（bazi.js liunian 的第三個參數）：各柱管的事、「重大決定多想一步」換成孩子的，沖哪一柱、哪一種照算。
 * 放這裡不放 bazi.js：bazi.js 第一次打開就要下載（首次開啟有預算），這張表只有看孩子時用得到。
 * 2026-12-17 家人關係看三歲的小豆：「自己與伴侶方面變動大，重大決定多想一步」
 */
export const YOUNG_LIUNIAN = {
  scope: { 年柱: '家庭長輩與大環境', 月柱: '讀書與兄弟、同學', 日柱: '自己的生活與心情', 時柱: '將來的規劃' },
  careful: '家人多陪伴、多照應',
};

/**
 * 流年沖剋的長輩講法（六十歲以上）：月柱在大人是「工作與兄弟同儕」，人生時間軸看八十一歲的阿嬤（虛構）
 * 寫「工作與兄弟同儕方面變動與拉扯」（12/17 重現）。長輩換成手上的事，重大決定和家人商量；沖哪一柱照算。
 */
export const OLD_LIUNIAN = {
  scope: { 年柱: '家族與大環境', 月柱: '兄弟朋友與手上的事', 日柱: '自己與伴侶', 時柱: '子女晚輩與規劃' },
  careful: '重大決定和家人商量',
};

/** 學齡前的流年沖剋（2027-01-02）：月柱在大一點的孩子是「讀書與兄弟、同學」，不到 6 歲講玩伴；沖哪一柱照算 */
const TOT_LIUNIAN = {
  scope: { 年柱: '家庭長輩與大環境', 月柱: '兄弟姊妹與玩伴', 日柱: '自己的生活與心情', 時柱: '將來的安排' },
  careful: '家人多陪伴、多照應',
};

const LIUNIAN_WORDS = { tot: TOT_LIUNIAN, young: YOUNG_LIUNIAN, old: OLD_LIUNIAN };
/** 那一年的年紀用哪一套流年講法（liunian 的第三個參數）：大人用 bazi.js 的預設，回 undefined */
export const liunianWords = (life) => LIUNIAN_WORDS[life];

/**
 * 命盤財運那幾句（windfall.js natalWealth 的 lines）的長輩講法：六十歲以上不講正職、副業、求財，偏財星幾個、身強身弱照算。
 * 運勢偏財的依據（timing-life.js，只用第一句）和綜合解讀的財運區（reading.js，整段）共用，同一個人兩處講法一樣。
 * 放這裡不放 windfall.js：windfall.js 第一次打開就要下載（首次開啟有預算）。
 * 孩子不換：綜合解讀財運區的第一行已經寫「長大後的財運」，這幾句講的就是長大以後（工作與未來方向的各系統說法也是這樣）。
 */
export const NATAL_WEALTH_OLD = [
  ['天生和意外之財、投資、副業比較有緣', '天生和意外之財比較有緣'],
  ['主要還是靠正職與累積', '主要還是靠積蓄與穩定的收入'],
  ['你的錢比較適合靠專業與穩定累積', '你的錢比較適合穩穩守住、慢慢累積'],
  ['賺錢要靠刻意規劃，而不是等機會', '錢的事要靠刻意規劃，而不是等機會'],
  ['求財前先把自己顧好（體力、專業、人脈）', '錢的事量力而為，先把身體顧好'],
];

/**
 * 長輩（六十歲以上）「工作」那一段的標題和最後一句：綜合解讀長輩事業那一點（synthesis-texts.js 的 OLD_SYN.career）、
 * 血型工具、生命靈數工具共用一套說法。2026-12-18 第二十五輪：血型工具看七十六歲的舅公（虛構，O 型）標題寫「工作」、
 * 底下一排「業務、管理、創業、公關、運動、軍警、專案負責人」，生命靈數工具寫「事業：…」。
 * 判斷照舊（這一型擅長哪一類事），只換標題、補一句怎麼用；那一排職業標籤是給找工作的人看的，長輩不列。
 */
export const OLD_WORK = { label: '擅長的領域', so: '想找點事做（兼差、志工、幫家裡的忙），挑這一類最順手。' };

/** 今天的實歲：今年生日還沒過少一歲（ageAt 是那一年生日過後的歲數）；還沒出生、資料不完整回傳 null */
export function ageToday(birth, today) {
  if (!birth || !today || ![birth.y, birth.m, birth.d, today.y, today.m, today.d].every(Number.isInteger)) return null;
  const a = today.y - birth.y - (today.m < birth.m || (today.m === birth.m && today.d < birth.d) ? 1 : 0);
  return a >= 0 ? a : null;
}

/** 那一年的實歲；出生年不是整數、或年份在出生前，回傳 null */
export const ageAt = (year, birthYear) => (Number.isInteger(birthYear) && Number.isInteger(year) && year >= birthYear ? year - birthYear : null);

/** 2030（42 歲）；unit 給「年」時是 2030 年（42 歲） */
export function yearAge(year, birthYear, unit = '') {
  const a = ageAt(year, birthYear);
  return `${year}${unit}${a === null ? '' : `（${a} 歲）`}`;
}

/** 2028（40 歲）、2029（41 歲） */
export const yearsAge = (years, birthYear, unit = '') => years.map((y) => yearAge(y, birthYear, unit)).join('、');

/** 一段期間：2030–2039（42–51 歲） */
export function spanAge(from, to, birthYear) {
  // 頭尾同一年（例如這步大運今年就結束）：寫「2026（36 歲）」，不寫「2026–2026（36–36 歲）」
  if (from === to) { const a0 = ageAt(from, birthYear); return `${from}${a0 === null ? '' : `（${a0} 歲）`}`; }
  const a = ageAt(from, birthYear);
  const b = ageAt(to, birthYear);
  return `${from}–${to}${a === null || b === null ? '' : `（${a}–${b} 歲）`}`;
}
