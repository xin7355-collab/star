// 共用出處表（V2 第 2 輪 L4）：古書出處、流派名稱集中在這裡；交叉分析的「依據」、人生時間軸的「其他傳統說法」都從這裡取，
// 同一本書寫法一致，也能自動檢查（tests/sources.test.js：畫面字串裡的《》書名都要登記；依據引用的出處、流派都要查得到）。
//
// 查證規則：verified 只在 docs/DECISIONS.md 有逐字核對紀錄時才是 true（log 寫是哪一段）；沒有紀錄的寫 false，畫面寫「待考證」。
// 不憑印象補原文、卷篇或作者（.claude/rules/wenchang.md 第 4 條同一個原則）。只給打開才載入的模組用，不進首次下載
// （神煞出處以前放在 shensha-rules.js，那是首次下載的檔，2026-12-20 搬來這裡）。

import { dateLines } from './date-rules.js';

/** 古書：system 哪個系統用；verified 有沒有逐字核對過；log 核對紀錄在 DECISIONS 哪一段（或為什麼還沒核對） */
export const BOOKS = {
  三命通會: { system: '八字', verified: true, log: '2026-12-04 命理預警 V1.0、2026-12-07 文昌兩張表並列（維基文庫四庫全書本）' },
  子平真詮: { system: '八字', verified: false, log: '2026-11-24（深夜 3）月令格局：照通行做法整理，沒有逐字核對紀錄' },
  窮通寶鑑: { system: '八字', verified: true, log: '2026-12-07 八字補強（兩份錄文逐字核對）' },
  紫微斗數全書: {
    system: '紫微', verified: false,
    log: '引文記在工作包 6（〈安斗君訣〉、閏月）和 2026-12-07 八字補強（〈安紅鸞天喜訣〉），算法和 iztro 逐一比對過；沒有記錄對的是哪一個版本。2026-12-20 想補查，維基文庫限流沒查成',
  },
  欽定協紀辨方書: { system: '擇日', verified: true, log: '2026-12-04 命理預警 V1.0、2026-12-19 第五十六輪（卷三，維基文庫四庫全書本）' },
  周易: { system: '易經', verified: true, log: '2026-12-06 工作包 2（維基文庫、阮刻本、宋本三份逐字對齊）' },
  易傳: { system: '易經', verified: true, log: '2026-12-06 工作包 2（只收彖傳、大象、小象，和經文一起對齊）' },
  易學啟蒙: { system: '易經', verified: true, log: '2026-12-06 工作包 1（維基文庫的易學啟蒙通釋，四庫全書本卷下）' },
  梅花易數: { system: '梅花', verified: true, log: '2026-12-06 工作包 4（維基文庫《梅花易數》卷一、卷三）' },
  增刪卜易: { system: '六爻', verified: true, log: '2026-12-06 工作包 3（維基文庫《增刪卜易》各章錄文）' },
  煙波釣叟歌: { system: '奇門', verified: false, log: '2026-12-07 工作包 10：照節氣歌訣排出來的局數和外部排盤逐盤比對過，沒有逐字核對古籍錄文' },
};

/** 畫面上的簡稱 → 書名 */
export const ALIAS = { 全書: '紫微斗數全書', 協紀辨方書: '欽定協紀辨方書', 易經: '周易' };

/** 《》裡的字 → 登記的書名（「三命通會・論陽刃」取「・」前面；簡稱換成全名）；沒登記的回 null */
export function bookOf(raw) {
  const name = String(raw || '').split(/[・·]/)[0];
  const key = ALIAS[name] || name;
  return Object.hasOwn(BOOKS, key) ? key : null;
}

/** 每種神煞的起算基準與出處（第二層「出處」那一行的說明；改查法時和 shensha-rules.js 一起改） */
export const SHENSHA_SOURCE = {
  羊刃: '以日干查，只論陽干（甲卯、丙午、戊午、庚酉、壬子）：《三命通會》卷五〈論陽刃〉。',
  飛刃: '羊刃的對沖，只論陽干（甲酉、丙子、戊子、庚卯、壬午）：《三命通會》卷三〈論羊刃〉「對衝為飛刃」。',
  劫煞: '以年支或日支所在的三合局查（申子辰見巳、寅午戌見亥、巳酉丑見寅、亥卯未見申）：《三命通會》卷三〈論刼煞亡神〉。',
  災煞: '以年支或日支所在的三合局查（申子辰見午、寅午戌見子、巳酉丑見卯、亥卯未見酉）：《三命通會》卷三〈論災煞〉。',
  白虎: '流年地支往回數四位（子年在申）：《欽定協紀辨方書》卷三「白虎…常居歲後四辰」。生肖落在這一位，民俗叫犯白虎。',
  白虎坊間: '坊間多數農民曆把十二歲神反方向排，白虎落在流年地支往前數四位（子年在辰）；和古籍不同，列出來對照廟裡的公告。',
  紅鸞: '以出生年的地支查，從卯位起子年往回數（子年在卯、丑年在寅）：《紫微斗數全書》卷二〈安紅鸞天喜訣〉。流年走到這一支叫紅鸞星動。',
  天喜: '紅鸞的對宮（子年在酉、丑年在申）：同一首〈安紅鸞天喜訣〉「對宮天喜不差移」。',
};

/**
 * 規則代號 → 出處。book 是 null 的沒有古籍出處（民俗、坊間通行）；pending：古籍出處待考證；
 * modern：本來就不是古書的東西（這個 App 自己訂的規則、現代曆法、心理測驗、政府統計），來源寫在 part，後面不再加「沒有古籍出處」。
 * 程式裡寫到的出處代號都要在這裡（tests/sources.test.js 逐一檢查），刪掉一筆、用到的地方就查不到。
 */
export const CITES = {
  'shensha:羊刃': { book: '三命通會', part: '卷五〈論陽刃〉', note: SHENSHA_SOURCE.羊刃 },
  'shensha:飛刃': { book: '三命通會', part: '卷三〈論羊刃〉', note: SHENSHA_SOURCE.飛刃 },
  'shensha:劫煞': { book: '三命通會', part: '卷三〈論刼煞亡神〉', note: SHENSHA_SOURCE.劫煞 },
  'shensha:災煞': { book: '三命通會', part: '卷三〈論災煞〉', note: SHENSHA_SOURCE.災煞 },
  'shensha:白虎': { book: '欽定協紀辨方書', part: '卷三白虎條', note: SHENSHA_SOURCE.白虎 },
  'shensha:白虎坊間': { book: null, part: '坊間多數農民曆的排法', note: SHENSHA_SOURCE.白虎坊間 },
  'shensha:紅鸞': { book: '紫微斗數全書', part: '卷二〈安紅鸞天喜訣〉', note: SHENSHA_SOURCE.紅鸞 },
  'shensha:天喜': { book: '紫微斗數全書', part: '卷二〈安紅鸞天喜訣〉', note: SHENSHA_SOURCE.天喜 },
  'wenchang:坊間': {
    book: null, part: '坊間通行的文昌表', pending: true,
    note: '坊間通行的文昌表（甲巳、乙午、丙戊申、丁己酉、庚亥、辛子、壬寅、癸卯）：古籍出處待考證；年干查法依《三命通會》錄文推定（待考證）。',
  },
  'ziwei:閏月': { book: '紫微斗數全書', part: '安身命的閏月規則', note: '「閏月正月生者要在二月內起安身命，凡有閏月俱要依此為例」：整個閏月算下個月。' },
  // 八字老師卡的「依據與限制」（V2 第 2 批）：卷篇照畫面原本的講法寫，不補沒核對過的篇名
  'bazi:格局': { book: '子平真詮', part: '的取格與成敗救應', note: '以月令（出生月份那個字）的十神定格，再看命盤裡有沒有破壞它、化解它的字；geju.js 照通行做法整理成白話。' },
  'qimen:局數': { book: '煙波釣叟歌', part: '的節氣歌訣', note: '每個節氣上、中、下三元各用哪一局（qimen.js 的局數表）；排出來的盤和外部排盤逐盤比對過。' },
  'tarot:牌義': { book: null, part: '坊間通行的韋特系牌義，白話是這個 App 自己寫的', note: '78 張的正位、逆位關鍵字在 tarot.js，逐張白話在 tarot-say.js。' },
  'chenggu:歌訣': { book: null, part: '坊間流傳的袁天罡稱骨歌', pending: true, note: '歌訣的錯字依通行版本改正（chenggu.js）；是不是唐代袁天罡作的，沒有查證。' },
  'blood:性格': { book: null, part: '血型性格說法', note: '1927 年古川竹二提出、1970 年代能見正比古的書讓它普及；研究上沒有找到血型和個性的關聯（blood.js）。' },
  'family:生剋': { book: null, part: '子平通行的五行生剋、地支合沖與喜用', pending: true, note: '誰生誰、誰剋誰、對方是不是自己需要的五行、生肖與日柱的合沖（family.js 的 pairOf）；合成「互相加分」「容易摩擦」的分法是這個 App 自己訂的。' },
  'name:五格': { book: null, part: '熊崎式五格剖象法；81 數的白話是這個 App 自己寫的', note: '五格怎麼算寫在 name.js 開頭；81 數的名稱是通行名稱，分成吉、吉凶參半、凶三級，各家對其中幾個數說法不一（name-texts.js 的 disputed）。' },
  'hours:校時': { book: null, part: '用人生大事對照紫微的流年和大限，是命理老師校時辰常用的做法；怎麼計分是這個 App 自己訂的', note: '流年命宮走到相關的宮、流年四化進那一宮、大限在那一宮各加幾分，寫在 hour-guess.js 開頭；每條線索都把資料打亂重算 300 次當對照。' },
  'windfall:指數': { book: null, part: '偏財指數是這個 App 把八字、生命靈數和當天的答案合起來的算法', note: '各家沒有公認的合併方式；每一項加減多少寫在 windfall.js，畫面的依據逐項列出' },
  // 其餘工具的老師卡（5E，master-basis.js）
  'verdict:合看': { book: null, modern: true, part: '兩家怎麼合成一個等級，是這個 App 自己訂的', note: '兩家都說順是「順」、只有一家說是「偏順」、說相反是「平」，守也一樣；各家加減多少寫在 verdict.js 和 verdict-span.js。' },
  'year:歲運': { book: null, part: '子平通行的流年看法：干支喜忌、沖合、伏吟、天剋地沖', pending: true, note: '每一年加減多少寫在 verdict-span.js 和 warnings.js；太歲、白虎的出處在「其他傳統說法」逐條列。' },
  'ziwei:星曜': { book: null, part: '星曜、宮位、四化照通行說法，白話是這個 App 自己寫的', pending: true, note: '命盤由 iztro 函式庫排（NOTICE.md）；強弱照三方四正數吉星、煞星和四化（ziwei-texts.js）。' },
  'numerology:算法': { book: null, modern: true, part: '台灣常見的生命靈數算法，解說是這個 App 自己寫的', note: '主命數加到剩一位數、九宮格只圈生日數字（numerology.js）；連線的名稱各派略有不同。' },
  'maya:13月亮曆': { book: null, modern: true, part: '13 月亮曆是 José Argüelles 1987 年設計的現代曆法，不是古馬雅人用的；解說是這個 App 自己寫的', note: '起算點與規則寫在 maya-kin.js 開頭。' },
  'maya:密碼': { book: null, modern: true, part: '瑪雅密碼沿用這個 App 第一版的計算規則，原始出處沒有查到', note: '五個位置怎麼算寫在 maya.js。' },
  'topics:通行': { book: null, part: '八字的十神和喜用、紫微的宮位和四化，照台灣通行的看法整理', pending: true, note: '每個專題看哪幾項寫在 topics.js；沒有逐條對照古籍。' },
  'guiren:天乙': { book: null, part: '坊間通行的天乙貴人表，日干、年干都查', pending: true, note: '甲戊庚牛羊、乙己鼠猴、丙丁豬雞、壬癸兔蛇、辛馬虎（bazi.js 的 TIANYI）；庚另有馬、虎一說，沒有採用。' },
  'career:天賦': { book: null, modern: true, part: '哪一種命格、哪一顆星適合什麼工作，照通行說法整理；分成十一種工作是這個 App 自己訂的', note: '對照表在 career.js，十一種工作性質在 jobs.js 的 NATURES。' },
  'career:測驗': { book: null, modern: true, part: '興趣 36 題照何倫理論自己編；性格 20 題是公開的 Mini-IPIP（Donnellan 等人，2006），中文自己翻譯', note: '授權與來源寫在 quiz.js 和 NOTICE.md。' },
  'career:薪資': { book: null, modern: true, part: '薪資用勞動部 114 年職類別薪資調查；擺攤的收入用主計總處 112 年攤販經營概況調查', note: '數字與對照方式寫在 wages.js。' },
  'people:五種人': { book: null, modern: true, part: '五種人就是八字的五類十神，叫法和白話是這個 App 自己寫的', note: '同一類、我生、我剋、剋我、生我五種關係（people-need.js）。' },
  'palm:通論': { book: null, modern: true, part: '掌形和四條主要的線，照西洋手相的通行說法整理，白話是這個 App 自己寫的', note: '不是哪一派的原文（palm-texts.js 開頭）。' },
  'match:星座': { book: null, modern: true, part: '兩個太陽星座的角度照西洋占星的通行說法；怎麼合成結論是這個 App 自己訂的', note: '只填星座時用的（synastry.js 的 scorePair）。' },
  'match:合盤': { book: null, modern: true, part: '兩張星盤的角度照西洋占星通行的容許度；怎麼合成結論是這個 App 自己訂的', note: '日月 8 度、個人行星 6 度、木星土星 5 度（synastry.js）。' },
  'fengshui:通行': { book: null, part: '命卦、九宮飛星、明財位照民俗風水的通行說法', pending: true, note: '命卦公式、方位表和歷年飛星和多個來源核對過（docs/DECISIONS.md 2026-11-24）。' },
  'fengshui:歲破': { book: '欽定協紀辨方書', part: '卷三的太歲、歲破', note: '太歲「不可向之」、歲破「其地不可興造、移徙」（year-sha.js）。' },
  'meihua:體用': { book: '梅花易數', part: '卷一起卦、卷三體用', note: '時間、數字、看到聽到的起卦法和應期（iching.js）；錄文寫「克」，這裡寫「剋」。' },
  'liuyao:用神': { book: '增刪卜易', part: '的用神、旺衰與應期各章', note: '六合、用神元神忌神仇神、衰旺、遊魂歸魂、應期各章（liuyao.js）。' },
  'zhouyi:經文': { book: '周易', part: '的卦辭、爻辭，白話是這個 App 自己寫的', note: '三個古本逐字核對（iching-zhouyi-data.js）。' },
  'zhouyi:考變占': { book: '易學啟蒙', part: '的考變占（幾個爻動，該讀哪一句）', note: '朱熹《易學啟蒙》（iching-interpret.js）。' },
  'hd:系統': { book: null, modern: true, part: '1987 年起由 Ra Uru Hu 傳開的現代系統，把占星、易經六十四卦、卡巴拉和脈輪合在一起，不是古書；解說是這個 App 自己寫的', note: '排盤規則和三個 MIT 專案的表逐格核對過，位置和 NASA 的星曆比過（human-design.js 開頭、docs/DECISIONS.md 2026-12-28）；原書的解讀有著作權，沒有引用。' },
  'bazi:調候': { book: '窮通寶鑑', part: '依日干和出生月查的調候用神', note: '十天干各分十二個月，逐條寫先用哪幾個天干；tiaohou.js 的引文逐字對過兩份錄文。' },
};

/** 出處那一行的字：「《三命通會》卷五〈論陽刃〉」；沒核對過的書加「（待考證）」，沒有古籍出處的寫明 */
export function citeText(id) {
  const c = Object.hasOwn(CITES, id) ? CITES[id] : null;
  if (!c) return '';
  if (!c.book) return c.modern ? c.part : `${c.part}（${c.pending ? '古籍出處待考證' : '沒有古籍出處'}）`;
  return `《${c.book}》${c.part}${BOOKS[c.book].verified ? '' : '（待考證）'}`;
}

/**
 * 流派：同一件事有不同算法時，分得出是哪一種。交叉分析、預警的每一條依據都要標一個登記過的（tests/cross-analysis.test.js）。
 * 名稱是第二層「流派」那一行的字。
 */
export const SCHOOLS = {
  ziping: '子平',
  fuyi: '子平・扶抑法取喜用',
  'wenchang-folk': '坊間文昌表',
  hongluan: '紅鸞天喜訣（以八字年柱查）',
  'folk-taisui': '民俗・生肖對照太歲',
  'baihu-classic': '民俗・古籍的歲神排法',
  'baihu-almanac': '民俗・坊間農民曆的排法',
  'ziwei-default': '紫微・通行版',
  'ziwei-zhongzhou': '紫微・中州派',
  'ziwei-leap-quanshu': '紫微・《全書》的閏月算法',
  western: '西洋占星（回歸黃道）',
  'solar-return': '西洋占星・太陽回歸盤（整宮制）',
  numerology: '生命靈數',
  'maya-dreamspell': '瑪雅・13 月亮曆',
  'maya-traditional': '瑪雅・傳統馬雅曆（套用五大神諭）',
  astronomy: '天文計算',
  almanac: '通行農民曆',
  // 八字老師卡、綜合解讀的「依據與限制」（V2 第 2 批）
  geju: '子平・月令定格',
  tiaohou: '子平・調候法（看出生季節的冷暖）',
  waige: '子平・外格（化氣、從格、專旺）',
  blood: '血型性格（流行文化，算半家）',
  // 奇門、塔羅老師卡（V2 第 5 輪 5B）
  qimen: '時家奇門・轉盤、拆補法（中宮寄坤）',
  tarot: '韋特系塔羅（78 張，正位逆位都讀）',
  // 稱骨、姓名（5C）
  chenggu: '袁天罡稱骨・坊間通行版',
  wuge: '熊崎式姓名學（五格、三才、81 數，康熙筆畫）',
  // 其餘工具（5E）
  'maya-code': '瑪雅密碼（生日數字的另一套算法）',
  holland: '何倫六型興趣測驗',
  'mini-ipip': '五大性格測驗（Mini-IPIP）',
  palm: '西洋手相（掌形、四條主要的線）',
  bazhai: '風水・八宅派（命卦、八個方位）',
  feixing: '風水・九宮飛星（年、月）',
  xuankong: '風水・沈氏玄空飛星（宅盤，下卦起星）',
  meihua: '梅花易數（看體用）',
  liuyao: '六爻納甲（看用神）',
  kaobian: '易經・朱熹的考變占',
  'human-design': '人類圖（回歸黃道、真交點，設計盤取太陽往回 88 度）',
};

/**
 * 老師卡「依據與限制」那一段的字（V2 第 2 批）：core 回傳流派、出處、換年換日的代號，這裡換成畫面上的字。
 * 流派、出處的代號查不到的不顯示（寫錯代號由各工具的單元測試擋：每個代號都要查得到），限制是 core 組好的事實句，照原樣。
 * gap（沒填出生時間少看了什麼，data-gap.js）不收進「依據與限制」，畫在老師叮嚀下面，這裡只是帶過去。
 * @param {{schools?:string[], cites?:string[], dates?:string[], limits?:string[], gap?:string}|null} b dates 是 date-rules.js 的代號
 * @param {{sect?:1|2, ziweiYear?:string}} settings 排盤設定：換日、紫微換年照它寫（V2 X6），一定要傳
 * @returns {{schools:string[], cites:string[], dates:string[], limits:string[], gap:string}|null}
 */
export function basisText(b, settings) {
  if (!b) return null;
  return {
    schools: [...new Set(b.schools || [])].map((k) => (Object.hasOwn(SCHOOLS, k) ? SCHOOLS[k] : '')).filter(Boolean),
    cites: [...new Set(b.cites || [])].map(citeText).filter(Boolean),
    dates: dateLines(b.dates || [], settings),
    limits: [...(b.limits || [])],
    gap: b.gap || '',
  };
}
