// 紫微斗數：雙主星組合、三方四正、命宮常見格局。輸入是 ziwei.js 的 buildZiwei 結果（不需要 iztro）。
//
// 三方四正：本宮、對宮（+6）與兩個三合宮（±4）。看一宮不能只看本宮，四個宮的星曜、四化、吉煞要合起來看。
// 空宮（沒有主星）借對宮主星來看；四化與輔星只算它真正所在的宮，不跟著借（避免同一顆化忌被算兩次）。
// 格局條件取各派共通、最常見的定義；文字為本 App 撰寫的白話說明，僅供參考。

// 14 主星兩兩同宮只有 24 種組合（紫微、天機、太陽、武曲、天同、廉貞各自固定和哪些星同宮）
export const PAIR_TEXT = {
  紫微天府: '「紫府同宮」：帝星加庫星，主導力和守成力兼具，穩重大方、重面子也重實利；兩顆尊星都要人尊重，容易固執、放不下身段。',
  紫微貪狼: '「紫貪同宮」：有領導魅力又多才多藝、交際手腕好，企圖心與慾望都強；要節制享樂，感情上的誘惑也要有分寸。',
  紫微天相: '「紫相同宮」：有威嚴又講公平，擅長協調、重形象與規矩，適合在組織裡管制度；容易太在意別人的評價。',
  紫微七殺: '「紫殺同宮」：帝星駕馭將星（化殺為權），魄力十足、能獨當一面，是開創型的領導者；個性急、不服輸，人生起落較大。',
  紫微破軍: '「紫破同宮」：敢破舊立新、想做大事，有改革者的氣勢；喜新厭舊、變動多，需要明確的方向才不會反覆。',
  天機太陰: '「機陰同宮」：聰明細膩、心思敏感，擅長企劃與理財，適合幕僚、文職、規劃型工作；想太多時容易多愁善感、搖擺不定。',
  天機巨門: '「機巨同宮」：思考快、口才好、分析力強，適合研究、教學、法律、顧問；容易多疑，說話太直會招惹口舌。',
  天機天梁: '「機梁同宮」：善謀略、愛講道理，有軍師與顧問的特質，適合策劃、教育、宗教哲學；要避免紙上談兵、管太多閒事。',
  太陽太陰: '「日月同宮」：陰陽並見，熱情與細膩兼具、能文能武；內心常在外向與內向之間拉扯，情緒起伏較大。',
  太陽巨門: '「陽巨同宮」：表達力與說服力出色，適合以口為業（教學、業務、法律、媒體）；巨門的是非由太陽照亮，坦白比辯解有效。',
  太陽天梁: '「陽梁同宮」：正直熱心、有長者風範，重名聲，適合公職、醫療、教育；容易熱心過頭、愛說教。',
  武曲天府: '「武府同宮」：財星加庫星，賺錢與守財能力都強，務實穩健，適合金融、財務、經營；保守，對錢與安全感很在意。',
  武曲貪狼: '「武貪同宮」：財星遇上慾望之星，企圖心強、敢賺錢，多半先苦後甘（傳統說「武貪不發少年人」），中年以後才發；年輕時先累積實力。',
  武曲天相: '「武相同宮」：執行力加協調力，有原則、肯負責，適合財務管理、行政、專業技術；有時太硬，要學柔軟。',
  武曲七殺: '「武殺同宮」：果決剛毅、行動力極強，適合需要魄力與技術的工作；錢財起伏大，凡事留退路，也要留意意外受傷。',
  武曲破軍: '「武破同宮」：衝勁十足、敢冒險，適合變化大的行業或技術；財運起伏、常先破後成，理財宜保守。',
  天同太陰: '「同陰同宮」：溫柔體貼、重感情與生活品味，人緣好，適合服務、藝術、照顧人的工作；依賴心與惰性要靠目標克服。',
  天同巨門: '「同巨同宮」：外表隨和、內心多慮，敏感容易擔心，適合需要細心與口才的工作；擔心要說出來，不要悶在心裡。',
  天同天梁: '「同梁同宮」：福星加蔭星，心地善良、有長輩緣，喜歡照顧人，適合公益、醫療、教育；容易安逸、缺少衝勁。',
  廉貞天府: '「廉府同宮」：精明能幹又穩重，擅長經營與管理資源，社交手腕好；重實際利益，有時給人城府深的感覺。',
  廉貞貪狼: '「廉貪同宮」：兩顆桃花星同宮，魅力十足、多才多藝、交際廣，適合公關、娛樂、業務；感情與慾望要有分寸。',
  廉貞天相: '「廉相同宮」：有原則又懂變通，適合法務、行政、管理；天相約束了廉貞的情緒，做事有分寸、重信用。',
  廉貞七殺: '「廉殺同宮」：意志堅定、肯拚肯吃苦，常白手起家；個性剛強、容易積勞，要顧健康，也別和人硬碰硬。',
  廉貞破軍: '「廉破同宮」：勇於突破、不按牌理出牌，適合開創、技術或競爭激烈的領域；變動大、情緒強，凡事三思而後行。',
};

// 孩子（未滿 18 歲）、長輩（六十歲以上）看，另外換講法的組合；組合名稱、特質和提醒的判斷不變，只換那個年紀碰得到的講法。
// 孩子不講賺錢、理財、慾望、感情誘惑、桃花、白手起家，長輩不講賺錢、中年以後才發、桃花和感情誘惑。沒列的照上面那張表（「適合……」那句一樣拿掉）。
// 2026-12-18 第二十輪：看 6 歲的小寶寫「武貪同宮：…敢賺錢…中年以後才發」、看 15 歲的小安寫「廉貪同宮：兩顆桃花星同宮…
// 感情與慾望要有分寸」、看 64 歲的媽媽寫「武殺同宮：…適合需要魄力與技術的工作」。第二十一輪：孩子的武貪不再寫「慾望之星」，
// 和星的白話（ziwei.js 的 starTextOf）同一條線
export const PAIR_TEXT_LIFE = {
  young: {
    紫微貪狼: '「紫貪同宮」：有領導魅力又多才多藝、很會交朋友，企圖心強、想要的東西也多；玩樂要節制，該做的事先做完。',
    天機太陰: '「機陰同宮」：聰明細膩、心思敏感，擅長做計畫，對零用錢也有概念；想太多時容易多愁善感、搖擺不定。',
    天機天梁: '「機梁同宮」：善謀略、愛講道理，像個小軍師，很會出主意；要避免紙上談兵、管太多閒事。',
    太陽天梁: '「陽梁同宮」：正直熱心、像個小大人，榮譽感強；容易熱心過頭、愛說教。',
    武曲天府: '「武府同宮」：財星加庫星，對錢很有概念、存得住零用錢，務實穩健；保守，很在意安全感。',
    武曲貪狼: '「武貪同宮」：財星遇上貪狼，企圖心強、想要的東西多，多半先苦後甘，屬於大器晚成；現在先打好基礎、累積實力。',
    武曲七殺: '「武殺同宮」：果決剛毅、行動力極強；零用錢來得快也去得快，凡事留退路，玩的時候注意安全。',
    武曲破軍: '「武破同宮」：衝勁十足、敢冒險；常先破後成，零用錢容易一下子花光，要學著存。',
    廉貞天府: '「廉府同宮」：精明能幹又穩重，很會安排自己的東西和時間，人緣好；重實際，心裡的想法不輕易說出來。',
    廉貞貪狼: '「廉貪同宮」：兩顆人緣星同宮，魅力十足、多才多藝、很會交朋友；玩樂和想要的東西都要有節制。',
    廉貞七殺: '「廉殺同宮」：意志堅定、肯拚肯吃苦，凡事靠自己；個性剛強、容易累過頭，要顧好身體，也別和人硬碰硬。',
  },
  old: {
    紫微貪狼: '「紫貪同宮」：有領導魅力又多才多藝、交際手腕好，企圖心與慾望都強；享樂要節制，凡事留分寸。',
    武曲天府: '「武府同宮」：財星加庫星，守財、理財的能力都強，務實穩健；保守，對錢與安全感很在意。',
    武曲貪狼: '「武貪同宮」：財星遇上慾望之星，企圖心強、肯拚，多半先苦後甘（傳統說「武貪不發少年人」），屬於大器晚成；現在把一路累積的成果守好。',
    廉貞貪狼: '「廉貪同宮」：兩顆人緣星同宮，魅力十足、多才多藝、交際廣；享樂和慾望要有分寸。',
  },
};

// 「適合……」那句（工作、行業）只在上班年紀看命宮、官祿、財帛時講：其他宮講的是那一宮管的事，畫面接著寫
// 「這組特質會表現在感情與婚姻上」，前面的「適合以口為業」接不上；孩子、長輩不講適合什麼工作。
// 2026-12-18 第二十輪：王小明（虛構）夫妻宮寫「適合以口為業（教學、業務、法律、媒體）…這組特質會表現在感情與婚姻上」
const FIT_PALACES = ['命宮', '官祿', '財帛'];
const FIT = /，適合[^；]*/;

// 輔星、煞星一顆一句白話（12 宮放大說明用；V2 B8：以前只列名字，不知道是好是壞）。
// 三個年紀都讀得通的只寫一句；孩子不講主管和進帳，長輩身邊沒有「長輩、主管」可以提拔
const MINOR_TEXT = {
  左輔: '有人肯出力幫忙，事情不用自己扛',
  右弼: '有人私下照應，人緣好',
  文昌: '讀書、考試、文件的事順手',
  文曲: '口才和才藝看得見',
  天魁: { work: '長輩、主管肯公開拉你一把', young: '老師、長輩看得見，肯教你', old: '說得上話的人肯出面幫你' },
  天鉞: '有人暗中幫你，事後才知道',
  祿存: { work: '進帳穩、守得住，適合慢慢累積', young: '東西守得住，零用錢存得起來', old: '積蓄守得住，不愁用' },
  天馬: '走動、搬遷、換環境多，動起來反而順',
  擎羊: '衝勁足、下手快，也容易硬碰硬；做決定前先慢半拍',
  陀羅: '拖、反覆，要多磨幾次才成；時間抓寬一點',
  火星: '來得急、去得也快；脾氣上來先停一下',
  鈴星: '悶在心裡，事後才發作；有話早一點說',
  地空: '點子多、落空也多；計畫留一個備案',
  地劫: { work: '容易有意外的花費和損失；錢先留一份', young: '東西容易弄丟、零用錢容易花光；先存一份', old: '容易有意外的花費；積蓄先留一份' },
};
/** 輔星、煞星的白話；沒收錄的星回傳空字串 */
export function minorText(name, life = 'work') {
  const t = Object.hasOwn(MINOR_TEXT, name) ? MINOR_TEXT[name] : '';
  return typeof t === 'string' ? t : t[life] || t.work;
}

const LUCKY = ['左輔', '右弼', '文昌', '文曲', '天魁', '天鉞', '祿存'];
const SHA = ['擎羊', '陀羅', '火星', '鈴星', '地空', '地劫'];
const MUTAGEN_SCORE = { 化祿: 2, 化權: 1, 化科: 1, 化忌: -2 };

/**
 * 兩顆主星同宮的組合說明；不是雙星就回傳 null。
 * life 是 age.js 的 lifeAt（work／young／old），palace 是放大說明看的那一宮（沒給就是命宮）。
 */
export function pairText(major, { life = 'work', palace = '命宮' } = {}) {
  if (!major || major.length !== 2) return null;
  const [a, b] = major.map((s) => s.name || s);
  const key = PAIR_TEXT[a + b] ? a + b : b + a;
  if (!PAIR_TEXT[key]) return null;
  if (PAIR_TEXT_LIFE[life]?.[key]) return PAIR_TEXT_LIFE[life][key];
  return life === 'work' && FIT_PALACES.includes(palace) ? PAIR_TEXT[key] : PAIR_TEXT[key].replace(FIT, '');
}

const atIndex = (z, i) => z.palaces.find((p) => p.index === ((i % 12) + 12) % 12);
/** 這一宮看的主星：空宮借對宮 */
function majorOf(z, p) {
  if (p.major.length) return { stars: p.major, borrowed: false };
  return { stars: atIndex(z, p.index + 6).major, borrowed: true };
}

/**
 * 現在走的大限那一宮；還沒走第一步大限（童限：虛歲小於五行局數）或沒有流運資料時是 null。
 * iztro 童限時的 decadalIndex 指童限那一宮（四歲看夫妻宮），那一宮的大限歲數是幾十年後的事，不能當「現在這十年」：
 * 綜合解讀寫過虛歲 5 歲的孩子「福德大限（106–115 歲）」（V2 第 1 輪 B1）。紫微工具、工作頁、綜合解讀、命盤格子共用這一個判斷
 */
export function decadalNow(z) {
  const hs = z && z.horoscope;
  const p = hs ? z.palaces.find((q) => q.index === hs.decadalIndex) : null;
  if (!p || !p.decadal) return null;
  return !Number.isInteger(hs.age) || (hs.age >= p.decadal[0] && hs.age <= p.decadal[1]) ? p : null;
}

const toneOfScore = (score) => (score >= 3 ? 'good' : score <= -2 ? 'bad' : 'mid');

/**
 * 三方四正：本宮、對宮、兩個三合宮。
 * @returns {{list, mutagens, lucky, sha, score, tone, text}}
 */
export function sanFang(z, pal) {
  const list = [
    { role: '本宮', p: pal },
    { role: '對宮', p: atIndex(z, pal.index + 6) },
    { role: '三合', p: atIndex(z, pal.index + 4) },
    { role: '三合', p: atIndex(z, pal.index + 8) },
  ].map(({ role, p }) => ({ role, palace: p, ...majorOf(z, p) }));
  const pick = (names) => list.flatMap(({ role, palace }) => palace.minor.filter((s) => names.includes(s.name)).map((s) => ({ star: s.name, palace: palace.name, role })));
  const mutagens = list.flatMap(({ role, palace }) => [...palace.major, ...palace.minor].filter((s) => s.mutagen).map((s) => ({ star: s.name, mutagen: s.mutagen, palace: palace.name, role })));
  const lucky = pick(LUCKY);
  const sha = pick(SHA);
  const score = lucky.length - sha.length + mutagens.reduce((a, m) => a + (MUTAGEN_SCORE[m.mutagen] || 0), 0);
  const tone = toneOfScore(score);
  const text = {
    good: '三方四正吉多於凶：這一宮管的事容易得到助力，可以積極經營。',
    mid: '三方四正吉凶參半：有助力也有阻力，看自己怎麼取捨。',
    bad: '三方四正凶多於吉：這一宮管的事波折較多，宜保守、預留退路。',
  }[tone];
  return { list, mutagens, lucky, sha, score, tone, text };
}

// 格局的白話（本 App 撰寫）：work 是上班年紀的講法；young（未滿 18 歲）、old（六十歲以上）講那個年紀做得到、碰得到的事，
// 沒寫的照 work。帶宮名、星名的是函式。格局成不成立、吉凶不分年紀。
// 2026-12-18 第十九輪掃 2009～2024、1940～1960 年出生的盤：孩子的格局寫「公職、企業內勤」「業務、外勤」「自動扣款」「簽約、作保」，
// 八十幾歲的長輩寫「適合業務、外勤…到外地發展」「利於考試、升學、證照與公職」「前程光明」
const FIRE_TAN = {
  work: (fire, at) => `貪狼和${fire}同在${at}：容易有突然的好機會或爆發性的收穫；來得快也去得快，賺到要守得住。`,
  young: (fire, at) => `貪狼和${fire}同在${at}：容易有突然的好機會或好表現；來得快也去得快，表現好的時候更要穩住。`,
  old: (fire, at) => `貪狼和${fire}同在${at}：容易有突然的好機會或意外的收穫；來得快也去得快，到手的要守得住。`,
};
const STEADY = '天府、天相從三方照入命宮：衣食穩定、有資源與貴人，在穩定的環境裡最能發揮。';
export const PATTERN_TEXT = {
  命無正曜: { work: (stars) => `命宮沒有主星，借遷移宮的${stars}來看：適應力強、受環境影響大，也容易搖擺，選對環境和身邊的人特別重要。` },
  殺破狼: {
    work: '命宮坐七殺、破軍或貪狼（三顆星永遠在三方四正互相照會）：一生變動多、開創性強，適合挑戰與改變，不適合一成不變；起伏大，要有長期目標穩住。',
    old: '命宮坐七殺、破軍或貪狼（三顆星永遠在三方四正互相照會）：一生變動多、開創性強，喜歡新鮮、不愛一成不變；起伏大，凡事穩著來。',
  },
  機月同梁: {
    work: '命宮三方四正由天機、太陰、天同、天梁組成：適合在制度裡穩定發展（公職、企業內勤、專業幕僚），按部就班比冒險創業更有利。',
    young: '命宮三方四正由天機、太陰、天同、天梁組成：喜歡規律、穩定的環境，讀書、做事按部就班最有效。',
    old: '命宮三方四正由天機、太陰、天同、天梁組成：喜歡規律、穩定的生活，按部就班比冒險更有利。',
  },
  府相朝垣: { work: '天府、天相從三方照入命宮：衣食穩定、有資源與貴人，適合在穩定的組織裡發揮。', young: STEADY, old: STEADY },
  君臣慶會: { work: '紫微坐命又會左輔、右弼：帝星有臣子輔佐，領導力能真正發揮，做事有人跟、有人幫。' },
  三奇嘉會: {
    work: '生年化祿、化權、化科都在命宮的三方四正：名、利、權都有機會兼得，是相當好的組合。',
    young: '生年化祿、化權、化科都在命宮的三方四正：長大以後名、利、權都有機會兼得，是相當好的組合。',
  },
  雙祿守命: {
    work: '祿存和化祿都在命宮：財源不只一條，越經營越有。',
    young: '祿存和化祿都在命宮：福氣厚，長大以後財源不只一條，越經營越有。',
    old: '祿存和化祿都在命宮：福氣厚，衣食無缺，財源不只一條。',
  },
  雙祿朝垣: {
    work: '祿存和化祿都在三方四正：財源不只一條，越經營越有。',
    young: '祿存和化祿都在三方四正：福氣厚，長大以後財源不只一條，越經營越有。',
    old: '祿存和化祿都在三方四正：福氣厚，衣食無缺，財源不只一條。',
  },
  祿馬交馳: {
    work: (at) => `祿星和天馬同在${at}：財和「動」結合，越跑越有，適合業務、外勤、貿易、常出差或到外地發展。`,
    young: (at) => `祿星和天馬同在${at}：好運和「動」結合，越動越有；多出門、多參加活動，機會跟著來。`,
    old: (at) => `祿星和天馬同在${at}：好運和「動」結合；多出門走動、和人來往，好運跟著來。`,
  },
  天乙拱命: {
    work: '天魁、天鉞都在三方四正：一生常遇貴人提拔，關鍵時刻有人幫。',
    young: '天魁、天鉞都在三方四正：一生常遇貴人，老師、長輩肯拉一把，關鍵時刻有人幫。',
    old: '天魁、天鉞都在三方四正：一生常遇貴人，關鍵時刻有人幫。',
  },
  左右夾命: { work: '左輔、右弼在命宮兩側：人緣與助力好，做事容易有人幫忙。' },
  昌曲夾命: {
    work: '文昌、文曲在命宮兩側：聰明好學、有文采，考試與文書運佳。',
    old: '文昌、文曲在命宮兩側：聰明好學、有文采，寫字、文件手續的事都順手。',
  },
  陽梁昌祿: {
    work: '太陽、天梁、文昌與祿星會在三方四正：傳統上利於考試、升學、證照與公職。',
    young: '太陽、天梁、文昌與祿星會在三方四正：傳統上利於考試、升學，讀書運好。',
    old: '太陽、天梁、文昌與祿星會在三方四正：傳統上主名聲好、受人敬重，文書往來順手。',
  },
  石中隱玉: {
    work: '巨門在子午坐命又見祿權科：像石頭裡藏著玉，年輕時不顯，越磨越亮；宜低調累積實力。',
    old: '巨門在子午坐命又見祿權科：像石頭裡藏著玉，年輕時不顯，越磨越亮，屬於大器晚成。',
  },
  日照雷門: { work: '太陽在卯宮坐命（旭日東昇）：光明積極、名聲容易打開。' },
  月朗天門: {
    work: '太陰在亥宮坐命（月亮最亮的位置）：細膩聰慧，財運與人緣都好。',
    young: '太陰在亥宮坐命（月亮最亮的位置）：細膩聰慧，人緣好，長大以後財運也好。',
  },
  明珠出海: {
    work: '命宮在未沒有主星，太陽在卯、太陰在亥從三方照入：日月並明，前程光明。',
    old: '命宮在未沒有主星，太陽在卯、太陰在亥從三方照入：日月並明，一生名聲好、福氣厚。',
  },
  火貪格: FIRE_TAN,
  鈴貪格: FIRE_TAN,
  羊陀夾忌: {
    work: '命宮有化忌又被擎羊、陀羅夾住：容易進退兩難、壓力大，凡事多一份耐心，重大決定不要急。',
    young: '命宮有化忌又被擎羊、陀羅夾住：容易進退兩難、壓力大，凡事多一份耐心，卡住時找家人、老師商量。',
    old: '命宮有化忌又被擎羊、陀羅夾住：容易進退兩難、壓力大，凡事多一份耐心，重大決定和家人商量。',
  },
  空劫夾命: {
    work: '地空、地劫在命宮兩側：想法天馬行空、人生容易起落，理財要保守、不宜投機。',
    young: '地空、地劫在命宮兩側：想法天馬行空、容易起落，零用錢照計畫用，不跟風亂買。',
  },
  刑囚夾印: {
    work: '廉貞、天相同在命宮又遇擎羊：容易捲入是非或法律糾紛，簽約、作保要特別小心。',
    young: '廉貞、天相同在命宮又遇擎羊：容易捲入是非、糾紛，借東西、答應別人的事要講清楚。',
  },
  祿逢空劫: {
    work: (at) => `${at}的祿星遇到地空、地劫：錢容易來了又去，存錢要靠紀律與自動扣款。`,
    young: (at) => `${at}的祿星遇到地空、地劫：零用錢容易來了又去，從小記帳，先存一半再花。`,
    old: (at) => `${at}的祿星遇到地空、地劫：錢容易來了又去，照計畫花用，大筆支出先和家人商量。`,
  },
};
function patternText(name, life, args) {
  const t = PATTERN_TEXT[name];
  const x = t[life] || t.work;
  return typeof x === 'function' ? x(...args) : x;
}

/**
 * 命宮常見格局（各派共通、條件明確的二十多種）。
 * @param {{life?:string}} [o] life：被看的人今年的年紀段（age.js 的 lifeAt），只換講法（PATTERN_TEXT）
 * @returns {{name, tone:'good'|'bad'|'mixed', text}[]}
 */
export function mingPatterns(z, { life = 'work' } = {}) {
  const ming = z.palaces.find((p) => p.name === '命宮');
  if (!ming) return [];
  const sf = sanFang(z, ming);
  // 判格局只用四個宮真正的主星，空宮只有命宮本身借對宮：三合宮借來的星其實在三方四正以外（例如福德、夫妻宮），
  // 算進來會讓機月同梁從一成多膨脹到兩成多
  const majors = new Set(sf.list.flatMap((x) => (x.role === '本宮' ? x.stars : x.palace.major).map((s) => s.name)));
  const minors = new Set(sf.list.flatMap((x) => x.palace.minor.map((s) => s.name)));
  const mingMajor = majorOf(z, ming).stars.map((s) => s.name);
  const has = (p, name) => p.major.some((s) => s.name === name) || p.minor.some((s) => s.name === name);
  const sides = [atIndex(z, ming.index - 1), atIndex(z, ming.index + 1)];
  const flank = (a, b) => (has(sides[0], a) && has(sides[1], b)) || (has(sides[0], b) && has(sides[1], a));
  const mut = (m) => sf.mutagens.some((x) => x.mutagen === m);
  const out = [];
  const add = (name, tone, ...args) => out.push({ name, tone, text: patternText(name, life, args) });

  if (!ming.major.length) add('命無正曜', 'mixed', mingMajor.join('、') || '星曜');
  // 殺破狼只看命宮真正坐的星：空宮借來遷移宮的貪狼時，七殺、破軍在遷移宮的三合，不在命宮的三方四正（那時三方反而是府相）
  if (ming.major.some((st) => ['七殺', '破軍', '貪狼'].includes(st.name))) add('殺破狼', 'mixed');
  else if (['天機', '太陰', '天同', '天梁'].every((n) => majors.has(n))) add('機月同梁', 'good');
  const others = sf.list.slice(1).flatMap((x) => x.palace.major.map((s) => s.name));
  if (!mingMajor.includes('天府') && !mingMajor.includes('天相') && others.includes('天府') && others.includes('天相')) add('府相朝垣', 'good');
  if (mingMajor.includes('紫微') && ming.major.length && minors.has('左輔') && minors.has('右弼')) add('君臣慶會', 'good');
  if (mut('化祿') && mut('化權') && mut('化科')) add('三奇嘉會', 'good');
  const luInMing = has(ming, '祿存') && [...ming.major, ...ming.minor].some((st) => st.mutagen === '化祿');
  if (luInMing) add('雙祿守命', 'good');
  else if (minors.has('祿存') && mut('化祿')) add('雙祿朝垣', 'good');
  const luMa = sf.list.find((x) => has(x.palace, '天馬') && (has(x.palace, '祿存') || [...x.palace.major, ...x.palace.minor].some((s) => s.mutagen === '化祿')));
  if (luMa) add('祿馬交馳', 'good', luMa.palace.name);
  if (minors.has('天魁') && minors.has('天鉞')) add('天乙拱命', 'good');
  if (flank('左輔', '右弼')) add('左右夾命', 'good');
  if (flank('文昌', '文曲')) add('昌曲夾命', 'good');
  if (majors.has('太陽') && majors.has('天梁') && minors.has('文昌') && (minors.has('祿存') || mut('化祿'))) add('陽梁昌祿', 'good');
  const juMen = ming.major.find((s) => s.name === '巨門');
  // 巨門化忌（或命宮有化忌）就不是石中隱玉：那是羊陀夾忌、是非纏身的組合，兩格不能並存
  const mingJi = [...ming.major, ...ming.minor].some((st) => st.mutagen === '化忌');
  if (['子', '午'].includes(ming.branch) && juMen && !mingJi && (['化祿', '化權', '化科'].includes(juMen.mutagen) || has(ming, '祿存'))) add('石中隱玉', 'good');
  if (ming.branch === '卯' && ming.major.some((s) => s.name === '太陽')) add('日照雷門', 'good');
  if (ming.branch === '亥' && ming.major.some((s) => s.name === '太陰')) add('月朗天門', 'good');
  const sunAt = z.palaces.find((p) => p.major.some((s) => s.name === '太陽'));
  const moonAt = z.palaces.find((p) => p.major.some((s) => s.name === '太陰'));
  if (ming.branch === '未' && !ming.major.length && sunAt?.branch === '卯' && moonAt?.branch === '亥') add('明珠出海', 'good');
  for (const [fire, label] of [['火星', '火貪格'], ['鈴星', '鈴貪格']]) {
    const hit = sf.list.find((x) => x.palace.major.some((s) => s.name === '貪狼') && has(x.palace, fire));
    if (hit) add(label, 'mixed', fire, hit.palace.name);
  }
  if (has(ming, '祿存') && [...ming.major, ...ming.minor].some((s) => s.mutagen === '化忌')) add('羊陀夾忌', 'bad');
  if (flank('地空', '地劫')) add('空劫夾命', 'bad');
  if (has(ming, '廉貞') && has(ming, '天相') && has(ming, '擎羊')) add('刑囚夾印', 'bad');
  const luKong = sf.list.find((x) => (has(x.palace, '祿存') || [...x.palace.major, ...x.palace.minor].some((s) => s.mutagen === '化祿')) && (has(x.palace, '地空') || has(x.palace, '地劫')));
  if (luKong) add('祿逢空劫', 'bad', luKong.palace.name);
  return out;
}

/**
 * 一步大限的好壞：大限那一宮的三方四正（本命的吉煞、生年四化），再加上這步大限自己的四化（那一宮的宮干帶出來的）落在這四宮的。
 * 2026-12-22 使用者同意算進來（V2 B5）：以前只看本命，大限四化只列不算，200 張樣本盤裡 21% 的「這十年」因此不同（沒有順和辛苦對調的）。
 * 四化的分數和生年四化用同一張表；綜合解讀、紫微老師卡、大限走勢都用這一個，才不會同一個十年兩種說法。
 * @returns sanFang 的結果，另外有 own：大限四化落在這四宮的 [{mutagen, star, palace}]；natal：只看本命時的好壞
 */
export function decadeSanFang(z, pal) {
  const sf = sanFang(z, pal);
  const stars = (z.mutagenTable && z.mutagenTable[pal.stem]) || [];
  const own = Object.keys(MUTAGEN_SCORE).flatMap((mutagen, i) => {
    const hit = sf.list.find((x) => [...x.palace.major, ...x.palace.minor].some((s) => s.name === stars[i]));
    return hit ? [{ mutagen, star: stars[i], palace: hit.palace.name }] : [];
  });
  const score = own.reduce((a, m) => a + MUTAGEN_SCORE[m.mutagen], sf.score);
  return { ...sf, own, score, tone: toneOfScore(score), natal: sf.tone };
}
