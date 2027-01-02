// 年紀分四段的分界：學齡前、上學的孩子、大人、長輩（.claude/rules/life-stage.md）。
// 自己一個檔、不放 age.js：App 一打開就要知道怎麼叫「我」（you-name.js 的 callOf：未滿 6 歲叫名字），這一小段跟著第一次打開下載；
// age.js 其他的東西（流年用詞、歲數寫法、補學齡前的表）之後才用得到，一起載入會多 1.4KB，首次下載就超過預算。
// 其他模組照舊從 age.js 拿，這裡改了兩邊一起變。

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
