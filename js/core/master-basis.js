// 其餘工具的「依據與限制」（V2 第 5 輪 5E）：運勢、人生時間軸、紫微、生命靈數、瑪雅、人生專題、工作、
// 我需要的人、掌紋、配對、開運佈置、解惑。回傳流派、出處、換年換日的代號和限制句，畫面用 sources.js 的 basisText 換成字。
//
// 為什麼集中放這裡，不像八字、奇門那樣寫在各自的老師卡旁邊：
// ・運勢的老師卡文字（today-master.js）一打開 App 就會下載；依據收在「看推算過程」裡，
//   加進去等於每次打開都多下載平常看不到的字。這一檔只有畫老師卡的畫面才跟著下載。
// ・限制句寫的是「程式沒有看什麼」，分散在十幾個檔案時，改了算法很容易忘記改這一句；放一起才看得出漏了誰。
//
// 限制句只寫程式真的這樣做的事實，不寫猜測語，和老師的話過同一套口吻檢查（tests/tool-basis.test.js）。
// 照這一張卡實際用到的東西列：沒排紫微就不列紫微，沒填血型就不列血型。句子裡不寫「你」（有的頁面看別人時不換成名字）。

import { GAP_BAZI, GAP_HD, GAP_HOME, gapPair } from './data-gap.js';

const NO_HOUR = '沒有出生時間：八字只看年、月、日三柱。';
const NO_ZIWEI = '沒有出生時間：紫微排不出來；八字只看年、月、日三柱。';
const ONE_SIDE = '沒有紫微命盤（要有出生時間和性別）：等級只看八字一家，最多寫到「偏順」「偏守」。';
const GENG = '天干是庚的人，貴人生肖有兩種說法：這裡用牛、羊，也有書寫馬、虎。';
const mayaSchool = (count) => (count === 'traditional' ? 'maya-traditional' : 'maya-dreamspell');
const ziweiSchool = (school) => (school === 'zhongzhou' ? 'ziwei-zhongzhou' : 'ziwei-default');

/** 八字命盤從哪天換年、23 點後出生算哪一天（沒有出生時間就沒有幾點的問題）；紫微一定有出生時間才排得出來 */
const baziDates = (noHour = false) => (noHour ? ['bazi.year'] : ['bazi.year', 'bazi.birth']);
const ZIWEI_DATES = ['ziwei.year', 'ziwei.birth'];

/**
 * 只留有值的，重複的只列一次。
 * dates：從哪天換年、幾點換日（V2 第 6 輪 X6，代號見 date-rules.js）。只寫這張卡真的用到的，
 * 掌紋、瑪雅密碼這種和年份、時刻無關的留空，那一行就不畫。
 * gap：沒填出生時間時，外面要多講的那一行（data-gap.js）；專題、工作、我需要的人在畫面上另外有更細的一段，不帶
 */
const basis = (schools, cites, dates, limits, gap = '') => ({
  schools: [...new Set(schools.filter(Boolean))],
  cites: [...new Set(cites.filter(Boolean))],
  dates: [...new Set(dates.filter(Boolean))],
  limits: limits.filter(Boolean),
  gap,
});

/** 這張老師卡的字裡有沒有講到某一家（占星、生命靈數、薪資…）：專題和工作頁照命盤挑重點，用到哪幾家每個人不一樣 */
const mentions = (m, re) => [m.verdict, m.closing, ...(m.points || []).flatMap((p) => [p.claim, p.because, p.so]), ...(m.why || []).map((w) => w.text)]
  .some((t) => t && re.test(t));

/** 運勢的「今天」：等級看八字流日和占星行運（verdict.js）。systems：這個人這兩家看得到哪幾家 */
export function dayBasis({ systems = [], noHour = false } = {}) {
  const has = (s) => systems.includes(s);
  return basis(
    [has('八字') && 'fuyi', has('占星') && 'western'],
    [systems.length > 1 && 'verdict:合看'],
    ['daily.day', has('八字') && !noHour && 'bazi.birth'],
    [
      has('八字') && '八字看這一天的天干、地支是不是喜用，再加減沖生肖、沖日支、逢合；大運、流年沒有算進這一天。',
      has('占星') && '占星看月亮、太陽、金星、火星這一天走到本命盤的哪些角度；水星不分順逆，走得慢的星每天差不多，都沒有算。',
      '農民曆的黃道、黑道和宜忌大家都一樣，流日數各家換算不同，只當參考，不影響等級。',
      noHour && NO_HOUR,
      noHour && has('占星') && '沒有出生時間：占星少了上升和天頂，月亮的位置看不準也不算。',
    ],
  );
}

/** 運勢的「這個月」「今年」：等級看八字和紫微（verdict-span.js）。ziwei：紫微派別，沒有命盤（沒填出生時間或性別）就不給 */
export function spanBasis({ type = 'month', ziwei = null, noHour = false } = {}) {
  const year = type === 'year';
  return basis(
    ['fuyi', ziwei && ziweiSchool(ziwei), year && 'folk-taisui'],
    ['year:歲運', ziwei && 'verdict:合看'],
    ['bazi.year', !year && 'bazi.month', !noHour && 'bazi.birth', ziwei && 'ziwei.span', ziwei && 'ziwei.birth', year && 'taisui.year'],
    [
      `等級看八字的干支喜忌、沖合${year ? '和太歲' : ''}${ziwei ? '，加上紫微的化祿、化忌進不進命宮' : ''}；占星的行運只列在旁邊，不影響等級。`,
      !ziwei && ONE_SIDE,
      year && '犯太歲是民俗，安不安都可以。',
      noHour && NO_HOUR,
    ],
  );
}

/** 人生時間軸：每一年、每個月的等級看八字和紫微（verdict-span.js）。ziwei：紫微派別，沒有命盤（沒填出生時間或性別）就不給；natal：有沒有本命星盤 */
export function yearBasis({ ziwei = null, natal = true, noHour = false } = {}) {
  return basis(
    ['fuyi', ziwei && ziweiSchool(ziwei), 'folk-taisui', natal && 'western'],
    ['year:歲運', ziwei && 'verdict:合看'],
    ['bazi.year', 'bazi.month', !noHour && 'bazi.birth', ziwei && 'ziwei.span', ziwei && 'ziwei.birth', 'taisui.year', natal && 'western.year', 'numerology.year', 'maya.year'],
    [
      `等級看八字的干支喜忌、沖合和太歲${ziwei ? '，加上紫微的化祿、化忌進不進命宮' : ''}；占星、生命靈數、瑪雅只列在旁邊，不影響等級。`,
      !ziwei && ONE_SIDE,
      natal && '占星這裡只看三顆行星回到出生時的位置、或走到正對面的年份；老師解盤的占星看它們走到哪個星座，兩邊看的不是同一件事。',
      '犯太歲是民俗，安不安都可以。',
      noHour && NO_HOUR,
    ],
    noHour ? GAP_BAZI : '',
  );
}

/** 紫微：school 派別（default／zhongzhou）、yearDivide 年分界（normal 農曆正月初一／exact 立春） */
export function ziweiBasis({ school = 'default', yearDivide = 'normal' } = {}) {
  return basis(
    [ziweiSchool(school)],
    ['ziwei:星曜'],
    ZIWEI_DATES,
    [
      '宮位強不強，看三方四正裡吉星、煞星和四化各有多少；這十年順不順，再加上大限自己的四化。',
      '出生時間差一個時辰，整張盤就不一樣。大限的歲數是虛歲。',
      yearDivide === 'exact'
        ? '本命盤的換年，排盤設定選了立春，預設是農曆正月初一：立春和春節之間出生的人，兩種排出來的盤不同。'
        : '本命盤的換年，也有老師用立春：立春和春節之間出生的人，兩種排出來的盤不同，在排盤設定可以換。',
    ],
  );
}

/** 生命靈數：talent 有沒有天賦數（有才有「把天賦數也圈進去」的對照） */
export function numerologyBasis({ talent = true } = {}) {
  return basis(
    ['numerology'],
    ['numerology:算法'],
    ['numerology.year'],
    [
      '一路加到剩一位數，11、22、33 不另外當大師數看。',
      talent && '九宮格只圈生日裡有的數字；有的老師把天賦數、主命數也圈進去，兩種都列在推算過程裡。',
      '流年數也有老師主張從生日那天換。',
    ],
  );
}

/** 瑪雅銀河印記：count 13 月亮曆／傳統馬雅曆 */
export function mayaSelfBasis({ count = 'dreamspell' } = {}) {
  return basis(
    [mayaSchool(count)],
    ['maya:13月亮曆'],
    ['maya.year'],
    [
      count === 'traditional'
        ? '圖騰用傳統馬雅曆，神諭、波符照 13 月亮曆的規則：兩套混著用，不是古馬雅人的做法。'
        : '2 月 29 日不算日子，用 2 月 28 日的印記；有的計算器把這一天也算進去，號碼就不一樣。',
    ],
  );
}

/** 瑪雅密碼：exception 是 1910–1921、2010–2021 年出生（依規則前世、今生兩格不適用） */
export function mayaCodeBasis({ exception = false } = {}) {
  return basis(
    ['maya-code'],
    ['maya:密碼'],
    [],
    [
      '和銀河印記是兩套算法，兩邊的數字不用互相對照。',
      exception && '1910–1921、2010–2021 年出生的人，照這套規則「前世」「今生」兩格不適用。',
    ],
  );
}

/** 瑪雅合盤：main 是兩個人的主要關係（maya-kin.js 的 pairSummary）；code 有沒有用到瑪雅密碼 */
export function mayaPairBasis({ count = 'dreamspell', main = '', code = false } = {}) {
  return basis(
    [mayaSchool(count), code && 'maya-code'],
    ['maya:13月亮曆', code && 'maya:密碼'],
    [],
    [
      // 支持色、挑戰色、隱藏推動色這三種（main 以 Color 結尾）才是退一步看顏色
      main.endsWith('Color') && '兩個人的圖騰不在彼此的神諭位置（大約六成的配對是這樣），只看顏色的關係，說法比較粗。',
      '兩個人的印記相加成「關係印記」的做法，查不到可靠的出處，沒有採用。',
      '講的是兩個人怎麼相處，不斷定合不合。',
    ],
  );
}

// 人生專題：每個專題另外用到哪些表、有什麼要先講明；八字喜用和紫微宮位是共用的，寫在 topicBasis
const TOPIC_BASIS = {
  money: { limits: ['各種賺錢方式適不適合，是這個 App 自己排的，不是哪一派的說法。'] },
  love: { schools: ['hongluan'], cites: ['shensha:紅鸞'], limits: ['八字裡代表伴侶的字，男生看財、女生看官，是傳統的分法。', '紅鸞、天喜只往上加分：別的條件好的那一年才算進去，單獨碰到不算。'] },
  helpers: { cites: ['guiren:天乙'], limits: [] },
  home: { limits: ['講的是哪幾年適合安頓，不是房價的高低。'] },
  study: { schools: ['wenchang-folk'], cites: ['wenchang:坊間'], limits: ['文昌以出生日和出生年的天干各查一次，兩種分開列；年干的查法是推定的，待考證。', '文昌年只往上加分：別的條件好的那一年才算進去，單獨碰到不算。'] },
  health: { limits: ['五行對到身體哪裡是傳統說法；身體不舒服，直接看醫生。'] },
};

/**
 * 人生專題的老師卡。
 * @param {object} m buildTopic 的結果（id 是專題代號；占星、生命靈數有講到才列）
 * @param {{ziwei?:string|null, maya?:string|null, quiz?:boolean, gan?:string[], noHour?:boolean}} o
 *   ziwei：排得出紫微時的派別（default／zhongzhou），排不出來是 null；maya：有講到瑪雅支持位時的算法；
 *   quiz：有沒有做測驗（賺錢方式會參考）；gan：出生日、出生年的天干
 */
export function topicBasis(m, { ziwei = null, maya = null, quiz = false, gan = [], noHour = false } = {}) {
  const t = Object.hasOwn(TOPIC_BASIS, m.id) ? TOPIC_BASIS[m.id] : { limits: [] };
  const byQuiz = quiz && m.id === 'money';
  return basis(
    ['fuyi', ziwei && ziweiSchool(ziwei), mentions(m, /占星|金星|太陽.{1,2}座/) && 'western', mentions(m, /生命靈數/) && 'numerology', ...(t.schools || []),
      m.id === 'helpers' && maya && mayaSchool(maya), byQuiz && 'holland', byQuiz && 'mini-ipip'],
    ['topics:通行', ...(t.cites || []), byQuiz && 'career:測驗'],
    [...baziDates(noHour), ...(ziwei ? ZIWEI_DATES : [])],
    [
      ...t.limits,
      m.id === 'helpers' && gan.includes('庚') && GENG,
      `年份只看流年${ziwei ? '和紫微的流年四化' : ''}，沒有把十年大運一起看進去。`,
      !ziwei && '紫微要有出生時間和性別才排得出來，這裡沒有看。',
      noHour && NO_HOUR,
    ],
  );
}

/**
 * 工作與未來方向的兩張老師卡：老師總評、適合什麼工作。
 * @param {object} m 老師卡的內容（有講到薪資才列薪資的來源）
 * @param {{systems?:string[], ziwei?:string, quiz?:boolean, rank?:boolean, noHour?:boolean}} o
 *   systems：天賦是哪幾家看出來的（career.js 的 points）；ziwei：紫微派別；quiz：有沒有做測驗；
 *   rank：這張卡講的是不是綜合推薦（總評才是；長輩的頁面沒有綜合推薦）；noHour 沒有出生時間
 */
export function workBasis(m, { systems = [], ziwei = 'default', quiz = false, rank = false, noHour = false } = {}) {
  const has = (s) => systems.includes(s);
  const wage = mentions(m, /月薪|年薪|薪資/);
  return basis(
    [has('八字') && 'geju', has('八字') && 'fuyi', has('紫微') && ziweiSchool(ziwei), has('占星') && 'western', has('生命靈數') && 'numerology', has('血型') && 'blood', quiz && 'holland', quiz && 'mini-ipip'],
    ['career:天賦', quiz && 'career:測驗', wage && 'career:薪資'],
    [...(has('八字') ? baziDates(noHour) : []), ...(has('紫微') ? ZIWEI_DATES : [])],
    [
      `每一家各對到幾種工作，兩家以上講同一種才當成天賦${has('血型') ? '；血型是流行文化，只算半家' : ''}。`,
      rank && '工作推薦把天賦、興趣、性格、準備度、在意的事和 AI 的影響一起比，各佔多少是這個 App 自己訂的；沒填的那幾項不算。',
      quiz && '測驗的中文題目沒有拿很多人的結果比對過，當作了解自己的參考。',
      wage && '薪資是受僱員工的平均；軍人、公務員、公立學校老師、自己當老闆和接案的人不在調查裡。',
    ],
  );
}

/** 我需要的人：gan 是出生日、出生年的天干；noHour 沒有出生時間 */
export function peopleBasis({ gan = [], noHour = false } = {}) {
  return basis(
    ['fuyi'],
    ['people:五種人', 'guiren:天乙'],
    baziDates(noHour),
    [
      '哪一種人最要緊，看喜用（對命盤有幫助的五行），不看八字裡哪一類字最多。',
      gan.includes('庚') && GENG,
      '只看生日，看不到一個人的為人；認識的人以相處起來的感覺為準。',
      noHour && NO_HOUR,
    ],
  );
}

const HAND_LIMIT = {
  gender: '看哪隻手照「男左女右」，查不到可靠的古籍出處；也有人左手看先天、右手看後天，或是看慣用手。',
  side: '左手看先天、右手看後天是其中一種看法；傳統另有「男左女右」，也有人看慣用手。',
  dominant: '看慣用手是現代手相的看法；傳統另有「男左女右」，也有人左手看先天、右手看後天。',
};

/** 掌紋：school 看哪隻手的看法（gender 男左女右、side 左先天右後天、dominant 看慣用手） */
export function palmBasis({ school = 'gender' } = {}) {
  return basis(
    ['palm'],
    ['palm:通論'],
    [],
    [
      Object.hasOwn(HAND_LIMIT, school) ? HAND_LIMIT[school] : HAND_LIMIT.gender,
      '生命線的長短和壽命沒有關係。',
      '線形是照片描出來或自己選的：選得不準，說法就跟著不準。',
    ],
  );
}

/** 配對：full 兩個人都有生日（兩張星盤的度數），沒有就只看太陽星座；bazi 有沒有加八字合婚；untimed 誰沒有出生時間（名字） */
export function matchBasis({ full = false, bazi = false, untimed = [] } = {}) {
  return basis(
    ['western', bazi && 'fuyi'],
    [full ? 'match:合盤' : 'match:星座', bazi && 'family:生剋'],
    bazi ? baziDates() : [],
    [
      !full && '只比兩個人的太陽星座：同樣這兩個星座的人，說法都一樣。',
      bazi && '星盤和八字各佔一半；兩邊怎麼合起來沒有公認的算法，各家老師說法不同。',
      full && untimed.length > 0 && '有人沒有出生時間：月亮的位置最多差到六、七度，感情的細節說得比較粗。',
      '講的是哪裡容易卡、怎麼相處，不替兩個人決定要不要在一起。',
    ],
    full ? gapPair(untimed) : '',
  );
}

/** 開運佈置：kua 排得出命卦（要有性別）；ys 有沒有喜用（八字排得出來）；noHour 沒有出生時間（紫微田宅宮看不到） */
export function fengshuiBasis({ kua = true, ys = true, noHour = false } = {}) {
  return basis(
    [kua && 'bazhai', 'feixing', 'xuankong', ys && 'fuyi'],
    ['fengshui:通行', 'fengshui:歲破'],
    [kua && 'bazhai.year', 'feixing.year', 'feixing.month', 'house.year', ...(ys ? baziDates(noHour) : [])],
    [
      '個人的吉方和這一年的煞位碰在一起時，先避開煞位，擺設改放別的方位。',
      !kua && '還沒填性別：命卦排不出來，只看這一年的方位和喜用。',
      '宅盤要填坐向和入住年才排得出來，沒填就不看。',
      '風水是民俗，不是保證；採光、通風、整齊，比擺什麼東西要緊。',
      noHour && NO_ZIWEI,
    ],
    noHour ? GAP_HOME : '',
  );
}

/** 人類圖：guess 時辰是推測的；noHour 沒有出生時間（只講一整天都一樣的） */
export function humanDesignBasis({ guess = false, noHour = false } = {}) {
  return basis(
    ['human-design'],
    ['hd:系統'],
    [],
    [
      '準的是行星位置和排盤；人類圖說的個性沒有科學證據，當作看自己的一個角度。',
      '出生時刻照當地的時區換算，日光節約時間會自動扣回來；不用真太陽時，也不看排盤設定。',
      '和占星用的是同一組行星位置，所以沒有算進綜合解讀的票數。',
      '四個箭頭和輪迴交叉只列在推算過程，沒有拿來下結論。',
      guess && '時辰是推測的：前後一小時會變的都列在推算過程。',
      noHour && '沒有出生時間：把這一天每 15 分鐘排一張，只講一整天都一樣的。',
    ],
    noHour ? GAP_HD : '',
  );
}

/** 解惑：coins 是擲銅錢（六爻看用神），不然是梅花易數（時間、數字、看到聽到；六爻那張卡拿來對照）；chart 有沒有加上命盤和今年的運勢；noHour 命盤沒有出生時間 */
export function divineBasis({ coins = false, chart = false, noHour = false } = {}) {
  return basis(
    [!coins && 'meihua', 'liuyao', 'kaobian', chart && 'fuyi'],
    [!coins && 'meihua:體用', 'liuyao:用神', 'zhouyi:經文', 'zhouyi:考變占'],
    [!coins && 'meihua.year', 'liuyao.month', 'cast.hour', ...(chart ? baziDates(noHour) : [])],
    [
      coins
        ? '順不順看六爻的用神（代表這件事的那一爻）有沒有力；卦辭、爻辭講的是道理，說法不同時以用神為準。'
        : '順不順看體用（代表自己和這件事的兩個卦）誰生誰、誰剋誰；六爻和卦辭、爻辭拿來對照，說法不同時以體用為準。',
      chart && '卦看這件事、接下來幾週；今年的運勢看一整年，只寫成背景，不改卦的吉凶。',
      chart && noHour && NO_ZIWEI,
      '卦不讀打的字，只照選的困擾類型看。',
      '同一件事以第一次起的卦為準，連著問不會更準。',
    ],
  );
}
