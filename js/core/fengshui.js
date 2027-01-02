// 開運佈置：財庫在哪裡、家裡與辦公室的財位、該擺什麼（水晶、魚、植物、花）、要避開什麼。
//
// 資料來源都是民俗風水的通行說法，畫面上會講明「參考，不是保證」：
// ・命裡的財庫：八字看財星的「庫」（辰戌丑未）有沒有、有沒有被沖開；紫微看田宅宮（傳統稱為財庫）。
// ・個人吉方：八宅派「命卦」。男命＝11－出生年數字和、女命＝4＋出生年數字和（反覆加到個位數，年以立春為界）；
//   算出 5 時男歸坤（2）、女歸艮（8）。方位表與網路上多個來源核對一致（見 docs/DECISIONS.md）。
// ・今年的財位與煞位：九宮飛星。年中宮星＝(11－西元年 mod 9) mod 9（0 當 9），依洛書順序飛到八方。
// ・明財位：進門的斜對角，不用羅盤也找得到。
// ・擺設：依喜用五行（bazi.js 的 yongShen）挑顏色、材質、水晶、植物、花，決定適不適合養魚。

import { Solar, LunarYear } from '../../vendor/lunar.js';
import { tw } from './zh.js';
import { yearGanZhi, yongShen, avoidReason, liChunYear, beforeLiChun } from './bazi.js';
import { FLY_ORDER, flyAt, yearCenter, taisuiOfYear, yearSha, taisuiFacing } from './year-sha.js';
import { ZIWEI_STARS } from './reading-texts.js';
import { KUA_STAR_DETAIL } from './fengshui-fix.js';

const DIRS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];

// 命卦：卦名、東西四命、八個方位（生氣、天醫、延年、伏位為吉；禍害、六煞、五鬼、絕命為凶）
const KUA = {
  1: { name: '坎', group: '東四命', 生氣: '東南', 天醫: '東', 延年: '南', 伏位: '北', 禍害: '西', 六煞: '西北', 五鬼: '東北', 絕命: '西南' },
  2: { name: '坤', group: '西四命', 生氣: '東北', 天醫: '西', 延年: '西北', 伏位: '西南', 禍害: '東', 六煞: '南', 五鬼: '東南', 絕命: '北' },
  3: { name: '震', group: '東四命', 生氣: '南', 天醫: '北', 延年: '東南', 伏位: '東', 禍害: '西南', 六煞: '東北', 五鬼: '西北', 絕命: '西' },
  4: { name: '巽', group: '東四命', 生氣: '北', 天醫: '南', 延年: '東', 伏位: '東南', 禍害: '西北', 六煞: '西', 五鬼: '西南', 絕命: '東北' },
  6: { name: '乾', group: '西四命', 生氣: '西', 天醫: '東北', 延年: '西南', 伏位: '西北', 禍害: '東南', 六煞: '北', 五鬼: '東', 絕命: '南' },
  7: { name: '兌', group: '西四命', 生氣: '西北', 天醫: '西南', 延年: '東北', 伏位: '西', 禍害: '北', 六煞: '東南', 五鬼: '南', 絕命: '東' },
  8: { name: '艮', group: '西四命', 生氣: '西南', 天醫: '西北', 延年: '西', 伏位: '東北', 禍害: '南', 六煞: '東', 五鬼: '北', 絕命: '東南' },
  9: { name: '離', group: '東四命', 生氣: '東', 天醫: '東南', 延年: '北', 伏位: '南', 禍害: '東北', 六煞: '西南', 五鬼: '西', 絕命: '西北' },
};
export const KUA_STARS = [
  { key: '生氣', good: true, use: '財運、事業、升遷', tip: '辦公桌面向這裡、大門或常待的位置在這裡最好' },
  { key: '天醫', good: true, use: '健康、貴人', tip: '適合床頭或長輩房' },
  { key: '延年', good: true, use: '感情、人際、婚姻', tip: '適合主臥或約會、談合作時坐的方向' },
  { key: '伏位', good: true, use: '穩定、讀書、靜心', tip: '適合書桌、神明桌' },
  { key: '禍害', good: false, use: '小是非、小病痛', tip: '放雜物、浴室較無妨' },
  { key: '六煞', good: false, use: '爛桃花、人際糾紛', tip: '避免當臥房或辦公座位' },
  { key: '五鬼', good: false, use: '口舌、意外、小人', tip: '避免長時間待著，保持整潔' },
  { key: '絕命', good: false, use: '大破財、重病（最凶）', tip: '適合廁所、儲藏室，不要放床和辦公桌' },
];
// 生氣、延年的建議有「面向這個方位」：那個方位剛好是太歲時，留下放在那一邊的建議、拿掉面向（座位不要面向太歲，見 taisuiFacing）
const KUA_FACE_TIP = {
  生氣: (here) => `大門或常待的位置在這裡最好；${here}太歲所在，辦公桌不要面向這裡`,
  延年: (here) => `適合主臥；${here}太歲所在，約會、談合作時不要面向這裡`,
};

function digitRoot(n) {
  let x = Math.abs(n);
  while (x > 9) x = String(x).split('').reduce((a, c) => a + Number(c), 0);
  return x;
}


/** 命卦數（1～9，沒有 5）；性別不明回傳 null */
export function kuaNumber(year, gender) {
  if (gender !== '男' && gender !== '女') return null;
  const s = digitRoot(year);
  let k = gender === '男' ? digitRoot(11 - s) : digitRoot(4 + s);
  if (k === 5) k = gender === '男' ? 2 : 8;
  return k;
}

export function personalDirections(birth, gender) {
  const year = liChunYear(birth);
  const k = kuaNumber(year, gender);
  if (!k) return null;
  const t = KUA[k];
  return { kua: k, name: `${t.name}卦`, group: t.group, year, stars: KUA_STARS.map((s) => ({ ...s, ...KUA_STAR_DETAIL[s.key], dir: t[s.key] })) };
}

// ── 九宮飛星
const STAR_INFO = {
  1: { name: '一白貪狼', kind: 'good', theme: '人緣、桃花、貴人', tip: '保持整潔，可以擺水種植物或小魚缸，人緣更好' },
  2: { name: '二黑巨門', kind: 'bad', theme: '病符，小病痛、身體容易累', tip: '放銅葫蘆或金屬擺件化解；不要放紅色東西，避免動土' },
  3: { name: '三碧祿存', kind: 'bad', theme: '是非口舌、官司爭執', tip: '放紅色小物或紅色地墊化解；這裡不要放綠色植物' },
  4: { name: '四綠文曲', kind: 'good', theme: '文昌，考試、升職、讀書', tip: '書桌放這裡，或擺四支水養的富貴竹' },
  5: { name: '五黃廉貞', kind: 'bad', theme: '五黃煞，意外、破財、重病（最凶）', tip: '保持安靜、不要動土裝修；放銅葫蘆、六帝錢等金屬化解；千萬別放紅色或點燈' },
  6: { name: '六白武曲', kind: 'good', theme: '偏財、貴人、權力', tip: '保持明亮，可以擺金屬或黃色系擺件' },
  7: { name: '七赤破軍', kind: 'bad', theme: '破財、口舌、防小偷', tip: '放一杯清水或藍黑色物品化解，門窗留意安全' },
  8: { name: '八白左輔', kind: 'good', theme: '正財、置產（傳統財星）', tip: '擺黃水晶、聚寶盆或陶瓷擺件，保持乾淨明亮' },
  9: { name: '九紫右弼', kind: 'good', theme: '喜慶、名聲', tip: '擺紅色、紫色物品或綠色植物，燈要亮' },
};
/**
 * 看學齡前的孩子時的逐星建議。2027-01-02 用 60 位虛構的小小孩重現：四綠寫「考試、升職、讀書。書桌放這裡，或擺四支水養的富貴竹」，
 * 一白叫人擺小魚缸、二黑和五黃放銅葫蘆、六帝錢，和同一頁「小擺件、植物、魚缸都放在孩子拿不到的地方」打架。化解的五行照舊，換成顏色
 */
const STAR_TOT = {
  1: { theme: '人緣、貴人', tip: '保持乾淨明亮，適合全家一起待著' },
  2: { tip: '用白色、金色的收納箱化解，保持安靜；不要放紅色東西，避免動土' },
  3: { tip: '鋪紅色的地墊化解；這裡不要放綠色植物' },
  4: { theme: '文昌，學新東西', tip: '圖畫書、玩具箱放這裡' },
  5: { theme: '五黃煞，傳統上最要避開的一方', tip: '保持安靜、不要動土裝修；用白色、金色的收納箱化解；不要放紅色、不要點燈' },
  6: { tip: '保持明亮，收納箱用白色、黃色' },
  7: { tip: '用藍色、黑色的地墊化解，門窗留意安全' },
  8: { tip: '保持乾淨明亮' },
  9: { tip: '燈要亮，地墊、收納箱用紅色、紫色' },
};
/** 某顆星入中宮後，依洛書順序飛到八方 */
function flyFrom(center) {
  const at = flyAt(center);
  return { center, at, stars: FLY_ORDER.map((dir) => ({ dir, star: at[dir], ...STAR_INFO[at[dir]] })) };
}

/** 三元九運：九運（2024–2043）九紫是當運財星、八白退氣；換運時這段說明會跟著換，不寫死在星的文字裡 */
export function periodOf(year) {
  const ly = LunarYear.fromYear(year);
  const yun = tw(ly.getYun());
  const note = yun === '九運'
    ? '目前是下元九運（2024–2043 年）：九紫是當運的財星，八白是退氣的財星，兩個方位都可以擺招財物。'
    : `目前是${tw(ly.getYuan())}${yun}。`;
  return { yuan: tw(ly.getYuan()), yun, note };
}

/** 某一年（以立春為界）的九宮飛星，以及太歲、歲破方位 */
export function flyingStars(year) {
  return { year, ...flyFrom(yearCenter(year)), taisui: taisuiOfYear(year), period: periodOf(year) };
}

/**
 * 本月的九宮飛星（月紫白，以「節」換月）。入中的星交給 lunar-typescript 的 getMonthNineStar：
 * 它和「子午卯酉年寅月八白入中、辰戌丑未年五黃、寅申巳亥年二黑，逐月退一」的口訣逐月核對過一致。
 */
export function monthlyStars({ y, m, d }) {
  const lunar = Solar.fromYmdHms(y, m, d, 12, 0, 0).getLunar();
  const from = lunar.getPrevJie(true).getSolar();
  const to = lunar.getNextJie(true).getSolar().next(-1);
  return {
    ...flyFrom(lunar.getMonthNineStar().getIndex() + 1),
    monthZhi: lunar.getMonthZhiExact(),
    from: { y: from.getYear(), m: from.getMonth(), d: from.getDay() },
    to: { y: to.getYear(), m: to.getMonth(), d: to.getDay() },
  };
}

/** 方位文字：中宮寫成「房子中央」 */
export const place = (dir) => (dir === '中' ? '房子中央' : dir);

// ── 明財位：站在大門往屋內看，斜對角就是財位
export function wealthCorner(door) {
  if (door === 'left') return { corners: ['right'], text: '大門在左邊：財位在進門後的右手邊最裡面那個角落。' };
  if (door === 'right') return { corners: ['left'], text: '大門在右邊：財位在進門後的左手邊最裡面那個角落。' };
  return { corners: ['left', 'right'], text: '大門在中間：最裡面的左右兩個角落都是財位，選比較安靜、有實牆的那一角。' };
}
export const CORNER_RULES = {
  do: ['保持明亮（燈常開或採光好）', '保持乾淨、不堆雜物', '背後是實牆（像有靠山）', '可以坐或擺穩重的吉祥物、圓葉綠色植物'],
  avoid: ['擺重物壓著（大衣櫃、大書櫃）', '是走道、窗戶或門（財位見空）', '放垃圾桶、鞋櫃、雜物', '頭頂有橫樑', '放仙人掌等尖刺植物', '很多派別也認為財位不要放魚缸（見財化水）'],
};

// ── 依五行的開運物（民俗常見對照）
export const ELEMENT_ITEMS = {
  木: {
    colors: '綠色、青色', shapes: '長條形、直立', materials: '木頭、竹、棉麻', direction: '東、東南',
    crystals: [{ name: '綠幽靈', use: '事業、正財' }, { name: '綠髮晶', use: '正財、貴人' }, { name: '東菱玉', use: '安定、人緣' }],
    plants: ['發財樹（馬拉巴栗）', '金錢樹', '富貴竹', '黃金葛', '龜背芋', '琴葉榕'],
    plantNote: '葉子越有生氣越好：綠葉本身屬木，是你最好的開運物。',
    flowers: ['綠色系盆栽為主', '白色或綠色繡球花'],
    desk: '小盆栽（黃金葛、富貴竹）、木質筆筒、綠色文具',
  },
  火: {
    colors: '紅色、紫色、橘色', shapes: '三角形、尖形', materials: '燈具、蠟燭、皮革', direction: '南',
    crystals: [{ name: '紫水晶', use: '智慧、貴人、靜心' }, { name: '紅紋石', use: '人緣、感情' }, { name: '石榴石', use: '活力、行動力' }],
    plants: ['紅邊竹蕉', '變葉木', '朱蕉（紅竹）'],
    plantNote: '配紅色或紫色的花最好；只有綠葉也有幫助（木生火）。',
    flowers: ['火鶴花（安祖花）', '紅色長壽花', '紅色或紫色蝴蝶蘭', '聖誕紅'],
    desk: '一盞好看的檯燈、紫水晶、紅色或紫色小物',
  },
  土: {
    colors: '黃色、咖啡色、米色', shapes: '方形、扁平', materials: '陶瓷、石頭', direction: '中央、東北、西南',
    crystals: [{ name: '黃水晶', use: '偏財、聚財' }, { name: '虎眼石', use: '決斷力、偏財' }, { name: '黃玉髓', use: '穩定、守財' }],
    plants: ['多肉植物（種在陶盆）', '萬年青（陶盆）'],
    plantNote: '不用放太多（木剋土）；選陶盆、黃色系的花和盆器。',
    flowers: ['文心蘭（跳舞蘭）', '向日葵', '黃色菊花'],
    desk: '陶瓷筆筒、黃水晶或聚寶盆、方形的收納盒',
  },
  金: {
    colors: '白色、金色、銀色', shapes: '圓形、弧形', materials: '金屬、銅、不鏽鋼', direction: '西、西北',
    crystals: [{ name: '白水晶', use: '淨化、平衡' }, { name: '鈦晶', use: '魄力、偏財' }, { name: '銀髮晶', use: '專注、貴人' }],
    plants: ['圓葉椒草', '銀皇后（粗肋草）', '白鶴芋', '銅錢草'],
    plantNote: '適量就好，挑圓葉、開白花的，配金屬或白色盆器。',
    flowers: ['白色蝴蝶蘭', '白百合', '白玫瑰', '茉莉花', '梔子花'],
    desk: '金屬筆筒或名片架、白水晶、銅製小擺件',
  },
  水: {
    colors: '黑色、深藍色', shapes: '波浪形、不規則', materials: '玻璃、鏡面、水', direction: '北',
    crystals: [{ name: '黑曜石', use: '擋煞、護身' }, { name: '海藍寶', use: '溝通、表達' }, { name: '黑髮晶', use: '擋小人、專注' }],
    plants: ['水耕黃金葛', '水養富貴竹', '銅錢草（水養）'],
    plantNote: '水耕的最適合你，水和綠意一次都有。',
    flowers: ['紫羅蘭', '藍色繡球花', '桔梗', '薰衣草'],
    desk: '水耕小植物、玻璃或藍黑色系文具、黑曜石',
  },
};
// 學齡前（未滿 6 歲，2027-01-02）：孩子什麼都往嘴裡放、會拉會爬。水晶、小擺件會噎到，黃金葛這類植物的汁液碰到嘴巴會紅腫、肚子不舒服，
// 魚缸會被拉倒。所以看孩子時不叫人擺這些，只用顏色和大件的東西補五行；家裡有小小孩的大人，第一張卡多一行提醒。
// 出處見 docs/DECISIONS.md「學齡前的安全說法」。方位、哪裡不要動都不變
const TOT_ROOM = {
  木: '綠色的窗簾、地墊，木頭的玩具箱',
  火: '紅色、橘色的窗簾、地墊或玩具箱',
  土: '黃色、米色的窗簾、地墊，方形的玩具箱',
  金: '白色、米白色的窗簾，圓形的地墊',
  水: '深藍色的窗簾、地墊或玩具箱',
};
/** 孩子的房間用什麼補這個五行（解惑的「開運」也用這一份） */
export const totRoom = (el) => TOT_ROOM[el] || '';
const TOT_SAFE = '水晶、小擺件、植物、魚缸都放在孩子拿不到的地方';
/** 八宅八個方位：大人的版本講辦公桌、約會、主臥；絕命「大破財、重病」也不拿來講孩子 */
const KUA_TOT = {
  生氣: { use: '活力、將來的財運', tip: '孩子坐著吃飯、玩的時候面向這裡最好', boost: '放綠色的東西或木頭的玩具箱加強' },
  天醫: { tip: '適合放孩子的床', boost: '放黃色、米色的東西加強' },
  延年: { use: '感情、人緣', tip: '適合全家一起待著的地方', boost: '放白色系的東西加強' },
  伏位: { use: '穩定、靜心', tip: '適合念故事、安靜玩的角落' },
  禍害: { cure: '用金來洩：放白色系的東西' },
  六煞: { use: '人際糾紛', tip: '避免當孩子的房間', cure: '用木來洩：放綠色或木頭的東西' },
  五鬼: { use: '口舌、意外', tip: '孩子不要長時間待在這裡，保持整潔', cure: '用土來洩：放黃色、米色的東西；不要放紅色、不要點燈' },
  絕命: { use: '最要避開的一方', tip: '適合廁所、儲藏室，孩子的床不要放這裡', cure: '用水來洩：放深藍色、黑色的東西' },
};
const KUA_FACE_TOT = {
  生氣: (here) => `孩子玩的地方放在這裡最好；${here}太歲所在，坐著時不要面向這裡`,
  延年: (here) => `適合全家一起待著；${here}太歲所在，坐著時不要面向這裡`,
};

const HETU = { 水: [1, 6], 火: [2, 7], 木: [3, 8], 金: [4, 9], 土: [5, 10] };
const FISH_BY_ELEMENT = {
  木: '綠色、藍色系的小型魚（孔雀魚、紅綠燈魚，群游的熱鬧感最好）',
  火: '紅色系（紅劍魚、血鸚鵡、紅色金魚）',
  土: '黃色、金色系（金魚、黃金鯉；大型的金龍魚要很大的缸）',
  金: '白色、銀色、金色系（白色或金色金魚）',
  水: '黑色、深色系（黑摩利），或任何顏色都可以',
};

/**
 * 適不適合養魚、養什麼、養幾條、放哪裡。where 由 buildFengshui 依那一年的飛星和煞位寫（fishWhere）；
 * 沒給時只講通則，不寫「今年一白、九紫」：不知道是哪一年，就不叫人放到可能碰上五黃、太歲的方位
 */
export function fishAdvice(ys, where = '放在客廳或辦公室的明亮處；不要放臥室、灶台旁、神桌下。') {
  if (!ys) return null;
  const { primary, secondary, avoid } = ys;
  const care = '魚缸要定期換水、保持乾淨，魚死了要立刻撈出再補，不然反而是破財的象徵。';
  // 先看主要的喜用五行：水是主角、木靠水生 → 適合；火被水剋、水是忌 → 不建議；其他看次要的喜用
  if (primary === '水') {
    return { fit: 'great', title: '很適合養魚', text: `你的喜用就是「水」，魚缸（活水）是對你最加分的擺設。魚的顏色不拘，${FISH_BY_ELEMENT.水}；數量取 ${HETU.水.join(' 或 ')} 條（水的河圖數）。`, where, care };
  }
  if (primary === '木') {
    return { fit: 'good', title: '適合養魚', text: `水能生木，對喜用「木」的你有幫助。魚選${FISH_BY_ELEMENT.木}；數量 ${HETU.木.join(' 或 ')} 條。魚缸旁擺幾盆綠色植物效果更好。`, where, care };
  }
  if (primary === '火' || avoid.includes('水')) {
    return { fit: 'no', title: '不建議養魚', text: primary === '火'
      ? `水會剋火，對喜用「火」的你不加分。真的想養，選小缸、${FISH_BY_ELEMENT.火}、2 或 7 條，旁邊放綠色植物（水生木、木生火，用木來通關）。`
      : `「水」是你的忌神（${avoidReason(ys)}），大魚缸會讓氣場更偏。想養寵物魚的話，選小缸、放在不常待的角落。`, where: '避開辦公桌正前方與財位。', care };
  }
  if (secondary === '水') {
    return { fit: 'good', title: '適合養小缸魚', text: `你的次要喜用是「水」，養魚有幫助，但主角是「${primary}」：魚挑${FISH_BY_ELEMENT[primary]}，數量 ${HETU[primary].join(' 或 ')} 條。`, where, care };
  }
  return { fit: 'ok', title: '可以養，小缸就好', text: `「水」對你不加分也不扣分。想養的話選小缸、魚挑${FISH_BY_ELEMENT[primary]}，數量 ${HETU[primary].join(' 或 ')} 條。`, where, care };
}

// ── 命裡的財庫
const KU = { 水: ['辰'], 火: ['戌'], 金: ['丑'], 木: ['未'], 土: ['辰', '戌'] }; // 土寄生在辰（水土同宮）或戌（火土同宮），兩派都列
const WEALTH_OF = { 木: '土', 火: '金', 土: '水', 金: '木', 水: '火' };
const CLASH = { 辰: '戌', 戌: '辰', 丑: '未', 未: '丑' };

/** 八字財庫：財星的庫在不在命盤裡、有沒有被沖開，以及接下來哪幾年會沖開。tot：學齡前，薪水、置產講成長大以後，現在先存壓歲錢 */
export function baziWealthStore(bazi, fromYear, tot = false) {
  if (!bazi || !bazi.ok) return null;
  const dm = bazi.dayMaster.wx;
  const wealthWx = WEALTH_OF[dm];
  const kuList = KU[wealthWx];
  const zhis = bazi.pillars.filter(Boolean).map((p) => p.zhi);
  const have = kuList.filter((k) => zhis.includes(k));
  const opened = have.filter((k) => zhis.includes(CLASH[k]));
  const target = have.length ? have : kuList;
  const openYears = [];
  for (let y = fromYear; y < fromYear + 12 && openYears.length < 2; y += 1) {
    if (target.some((k) => yearGanZhi(y)[1] === CLASH[k])) openYears.push(y);
  }
  const lines = [`你的日主屬${dm}，財星是「${wealthWx}」，${wealthWx}的庫在「${kuList.join('、')}」${wealthWx === '土' ? '（土的庫兩派說法不同，都列出來）' : ''}。`];
  if (!have.length) {
    lines.push(tot ? '命盤裡沒有財庫：長大後錢來得快也去得快，靠固定存才留得住。現在壓歲錢一收到就先存一筆，從小替孩子打底。'
      : '命盤裡沒有財庫：錢來得快也去得快。對你來說，「制度」就是財庫：薪水一進來就自動轉存、買保險或不動產，存得住比賺得多重要。');
  } else if (opened.length) {
    lines.push(`命盤裡有財庫（${have.join('、')}），而且已經被沖開：${tot ? '長大後大進大出、敢花也會賺。壓歲錢固定存，從小養成先存再花的習慣' : '大進大出、敢花也會賺，一定要有固定的存錢規則，不然賺多少花多少'}。`);
  } else {
    lines.push(`命盤裡有財庫（${have.join('、')}），還沒被沖開：${tot ? '天生守得住，長大後屬於細水長流型，累積久了很可觀。壓歲錢照樣先存一筆' : '你天生能存錢、守得住，屬於細水長流型，累積久了很可觀'}。`);
  }
  if (openYears.length) lines.push(`接下來 ${openYears.join('、')} 年會沖動財庫：${tot ? '紅包、禮物收得多，花得也快，爸媽先替孩子存起來' : '錢的進出會變大，是投資置產的機會，也要防一次大花費'}。`);
  return { wealthWx, kuList, have, opened, openYears, lines };
}

/** 紫微田宅宮（傳統稱為財庫）：主星、祿、忌、空劫 */
export function ziweiWealthStore(ziwei, tot = false) {
  if (!ziwei || !ziwei.ok) return null;
  const p = ziwei.palaces.find((x) => x.name === '田宅');
  if (!p) return null;
  const all = [...p.major, ...p.minor];
  const names = all.map((s) => s.name);
  const lines = [];
  const major = p.major.length ? p.major : (ziwei.palaces.find((q) => q.index === (p.index + 6) % 12) || { major: [] }).major;
  const stars = major.map((s) => s.name).join('、');
  // 借對宮時不寫「主星是」：以前寫成「田宅宮（無主星，借對宮）主星是武曲、貪狼」，同一句先說沒有又說有（和紫微工具的命宮同一種講法）
  if (major.length) lines.push(`${p.major.length ? `田宅宮主星是${stars}` : `田宅宮沒有主星，借對宮的${stars}來看`}：${major.map((s) => (ZIWEI_STARS[s.name] ? ZIWEI_STARS[s.name].wealth : '')).filter(Boolean).join('')}`);
  let tone = 0;
  if (all.some((s) => s.mutagen === '化祿') || names.includes('祿存')) {
    tone += 1;
    lines.push('田宅宮有祿（化祿或祿存）：財庫豐厚，有機會靠房地產或家族資源累積。');
  }
  if (all.some((s) => s.mutagen === '化忌')) {
    tone -= 1;
    lines.push(`田宅宮有化忌：財庫容易有漏洞，${tot ? '東西不用買多，壓歲錢固定存；長大後買房、家用再多規劃' : '買房、家用支出要多規劃，別借錢給家人以外的人周轉'}。`);
  }
  if (names.includes('地空') || names.includes('地劫')) {
    tone -= 1;
    lines.push(`田宅宮有${names.filter((n) => n === '地空' || n === '地劫').join('、')}：${tot ? '錢容易被意外花掉，壓歲錢一收到就先存' : '存錢容易被意外花掉，緊急預備金要先存好'}。`);
  }
  if (!tone && lines.length < 2) lines.push('田宅宮沒有明顯的祿或忌：財庫穩定，靠時間慢慢累積。');
  return { tone, lines };
}

/**
 * 那一年開運擺設不放的方位（算法和出處在 year-sha.js，解惑、運勢用同一份）。
 * 宅盤建議（xuankong.js houseAdvice）也用這一份：以前宅盤只疊五黃，同一頁飛星卡寫南方有五黃、太歲，宅盤只寫五黃（V2 F4）。
 */
export const badDirs = (fs) => yearSha(fs.year);
// 五行方位的土寫「中央」，飛星的中宮寫「中」：比對前換成同一個，五黃、二黑入中的年份（2025、2031…）才對得上
const badAt = (bad, dir) => bad[dir === '中央' ? '中' : dir];

/**
 * 那一年開運擺設放哪裡。有利方位碰上五黃、二黑、太歲、歲破時，那個方位只做化解，依序挑：
 * 同一個喜用沒碰上的方位 → 次要喜用沒碰上的方位 → 財星（九紫、八白）沒碰上的方位。
 * 以前碰上一個就整組改放次要方位：明明還有沒碰上的有利方位卻跳過，改放的方位自己也可能碰上
 * （2029 年喜火的人被叫去放「東、東南」，同一張表上「東」是五黃）。
 * 財星一定有一顆沒碰上：主次喜用一定相生（bazi.js pickByStrength），主次方位會全碰上的只有金水兩種、每 18 年一次
 * （2036、2054…），那幾年財星不在煞位。以前中和盤主次會互剋（喜火又喜水），才會連財星都碰上、改叫人放書桌（V2 A3 後拿掉；
 * tests/fengshui-spot.test.js 掃 10 種喜用 × 36 年一整輪）。
 * @returns {{clash:{dir:string,what:string[]}[], by:null|'primary'|'secondary'|'wealth', to:string|null, skipped:{dir:string,what:string[]}[]}}
 */
function spotOf(fs, items) {
  if (!items) return { clash: [], by: null, to: null, skipped: [] };
  const bad = badDirs(fs);
  const dirs = (s) => s.split('、');
  const hit = (d) => ({ dir: d, what: badAt(bad, d) });
  const free = (list) => list.filter((d) => !badAt(bad, d));
  const clash = dirs(items.primary.direction).filter((d) => badAt(bad, d)).map(hit);
  if (!clash.length) return { clash, by: null, to: null, skipped: [] };
  const rest = free(dirs(items.primary.direction));
  if (rest.length) return { clash, by: 'primary', to: rest.join('、'), skipped: [] };
  const sec = dirs(items.secondary.direction);
  const skipped = sec.filter((d) => badAt(bad, d)).map(hit);
  if (skipped.length < sec.length) return { clash, by: 'secondary', to: free(sec).join('、'), skipped };
  const wealth = free([9, 8].map((n) => fs.stars.find((s) => s.star === n).dir));
  return { clash, by: 'wealth', to: wealth.map(place).join('、'), skipped };
}

/**
 * 這段時間往哪個方位走走（困境解惑「開運」那一句）：和開運擺設同一套煞位（badDirs），有利的方位碰上五黃、二黑、太歲、歲破
 * 就不叫人往那邊走，依序改走：同一個五行沒碰上的方位 → 次要喜用沒碰上的方位；全都碰上就不給方位。
 * 以前解惑直接寫有利五行的方位：2026 年喜火的人被叫去「往南方走走」，同一年開運佈置寫南方是五黃、太歲（V2 第 1 輪 F2）。
 * 財星方位是擺東西用的，走路不用；土的「中央」是房子中央，不是能往那邊走的方向，不寫。
 * 1 月立春前：接下來幾週會跨過立春，立春起那一年的煞位也算（next 只放立春前沒有的）。
 * @returns {null|{to:string|null, el:string|null, before:boolean, clash:{dir:string, now:string[], next:string[]}[]}}
 */
export function walkDirs(ys, today) {
  if (!ys || !ELEMENT_ITEMS[ys.primary]) return null;
  const year = liChunYear(today);
  const before = !!beforeLiChun(today);
  const now = badDirs(flyingStars(year));
  const next = before ? badDirs(flyingStars(year + 1)) : {};
  const hit = (dir) => {
    const a = now[dir] || [];
    const b = (next[dir] || []).filter((w) => !a.includes(w));
    return a.length || b.length ? { dir, now: a, next: b } : null;
  };
  const walkable = (el) => (ELEMENT_ITEMS[el] ? ELEMENT_ITEMS[el].direction.split('、').filter((d) => d !== '中央') : []);
  const clash = walkable(ys.primary).map(hit).filter(Boolean);
  for (const el of [ys.primary, ys.secondary]) {
    const free = walkable(el).filter((d) => !hit(d));
    if (free.length) return { to: free.join('、'), el, before, clash };
  }
  return { to: null, el: null, before, clash };
}

const dirsOf = (clash) => clash.map((c) => c.dir).join('、');
const whatsOf = (clash) => clash.flatMap((c) => c.what).join('、');
// 兩個方位各有不同的煞時逐一寫（「東北」有二黑、「西南」有五黃），合在一起寫會看不出哪個在哪
const hasOf = (clash) => clash.map((c) => `「${c.dir}」有${c.what.join('、')}`).join('、');
// 放哪裡的短寫法（擺什麼卡、立春起那一行）
const whereOf = (spot) => `「${spot.to}」`;
// 放哪裡的完整寫法（佈置重點「注意」那一行）：寫出放的是哪一種方位，跳過的方位碰上什麼也寫出來，
// 不然讀的人對不上（「金的方位是西、西北，怎麼只放西」）
function whereLong(spot, ys) {
  if (spot.by === 'primary') return `同樣有利的「${spot.to}」`;
  if (spot.by === 'secondary') return `次要喜用「${ys.secondary}」的方位「${spot.to}」${spot.skipped.length ? `（${hasOf(spot.skipped)}）` : ''}`;
  return `財星的方位「${spot.to}」（次要喜用「${ys.secondary}」的方位${hasOf(spot.skipped)}）`;
}

/**
 * 方位卡（八宅）吉方這一年的講法：吉方落在那一年的五黃、二黑、太歲、歲破時不叫人「加強」擺東西（和開運擺設同一套：那裡只做化解）；
 * 生氣、延年剛好是太歲時不叫人面向。以前方位卡照樣寫「加強：放綠色植物」「辦公桌面向這裡」，和上面的佈置重點打架。
 * 1 月立春前（nbad 是立春起那一年的煞位）：吉方是自己的、不跟著年換，東西一擺就過了立春，兩段時間都看，和養魚同一套：
 * 立春起碰上就先不加強，只有立春前碰上就立春後再加強。伏位的「加強」本來就是保持安靜整齊，沒有東西可以先不放、後再放。
 * @returns {Object<string,{tip?:string, boost?:string}>} 只列有變的吉方
 */
function kuaNow({ personal, bad, nbad, facing, tot = false }) {
  const out = {};
  if (!personal) return out;
  const faceTip = tot ? KUA_FACE_TOT : KUA_FACE_TIP;
  for (const s of personal.stars.filter((x) => x.good)) {
    const w = badAt(bad, s.dir);
    const nw = nbad ? badAt(nbad, s.dir) : null;
    const t = faceTip[s.key] ? facing(s.dir) : null;
    if (!w && !nw && !t) continue;
    const add = s.boost.endsWith('加強');
    let boost = null;
    if (nw || (w && !nbad)) {
      const here = !nbad ? `今年這裡有${w.join('、')}`
        : !w ? `立春起這裡有${nw.join('、')}`
          : w.join() === nw.join() ? `立春前後這裡都有${w.join('、')}` : `立春前這裡有${w.join('、')}，立春起有${nw.join('、')}`;
      boost = `${here}：只做化解、保持安靜${add ? '，先不加強' : ''}`;
    } else if (w) {
      boost = `立春前這裡有${w.join('、')}：只做化解、保持安靜${add ? `；立春起再${s.boost}` : ''}`;
    }
    out[s.key] = {
      ...(t ? { tip: faceTip[s.key](t.here) } : {}),
      ...(boost ? { boost } : {}),
    };
  }
  return out;
}

/**
 * 養魚放哪裡：寫出生氣方和一白、九紫實際在哪個方位，跳過那一年碰上五黃、二黑、太歲、歲破的方位；
 * 落在房子中央的星不列（不是一個方向）。以前只寫「最好在你的生氣方或今年一白、九紫的方位」：
 * 2032 年九紫在北是太歲、喜用水的孩子生氣方在西北是五黃，都照樣叫人放；1 月立春前還寫「今年」。
 * 1 月立春前：一白、九紫看立春起的飛星（魚缸一放就是一整年，兩週後就換方位）；
 * 立春前那兩週剛好碰上煞的方位寫「立春後再放」，和「擺什麼」卡的先放、改放同一套。
 * @param {{sheng:string|null, fs:object, bad:object, label:string, prev?:object}} o prev：1 月立春前，立春前那一年的煞位
 */
function fishWhere({ sheng, fs, bad, label, prev = null }) {
  const at = (n) => fs.stars.find((s) => s.star === n).dir;
  const cand = [
    sheng ? { dir: sheng, role: '你的生氣方', tag: '' } : null,
    { dir: at(1), role: '一白的方位', tag: label },
    { dir: at(9), role: '九紫的方位', tag: label },
  ].filter((c) => c && c.dir !== '中');
  const groups = [];
  for (const c of cand) {
    const g = groups.find((x) => x.dir === c.dir);
    if (g) g.roles.push(c);
    else groups.push({ dir: c.dir, roles: [c], w: badAt(bad, c.dir), p: prev ? badAt(prev, c.dir) : null });
  }
  const ok = groups.filter((g) => !g.w);
  const skip = groups.filter((g) => g.w);
  const later = ok.filter((g) => g.p);
  const best = ok.length ? `，最好在${ok.map((g) => `「${g.dir}」（${g.roles.map((c) => `${c.tag}${c.role}`).join('、')}）`).join('或')}` : '';
  const wait = later.length ? `${later.map((g) => `「${g.dir}」立春前有${g.p.join('、')}`).join('，')}，立春後再放。` : '';
  const no = skip.length ? `${prev ? '立春起' : '今年'}${skip.map((g) => `「${g.dir}」（${g.roles.map((c) => c.role).join('、')}）有${g.w.join('、')}`).join('、')}，先不放。` : '';
  return `放在客廳或辦公室的明亮處${best}；不要放臥室、灶台旁、神桌下。${wait}${no}`;
}

/**
 * 「擺什麼最好」卡的提醒：有利方位碰上五黃、二黑、太歲、歲破時開運擺設放哪裡。
 * 隔年 1 月到立春前，飛星還是上一年的、兩週後就換：兩段時間各放哪裡都講，不把上一年講成今年。
 */
function placeNote({ year, spot, items, before, next }) {
  if (!items) return null;
  const { clash } = spot;
  if (!before) return clash.length ? `${year} 年${hasOf(clash)}，今年開運擺設改放${whereOf(spot)}。` : null;
  const when = `立春（${before.m}/${before.d}）`;
  const later = next.spot;
  if (clash.length && later.clash.length) {
    if (whereOf(spot) === whereOf(later)) return `${when}前${hasOf(clash)}，立春起${hasOf(later.clash)}：開運擺設都改放${whereOf(spot)}。`;
    return `${when}前${hasOf(clash)}，開運擺設先放${whereOf(spot)}；立春起${hasOf(later.clash)}，改放${whereOf(later)}。`;
  }
  if (clash.length) return `${when}前${hasOf(clash)}，開運擺設先放${whereOf(spot)}；立春起可以放回「${items.primary.direction}」。`;
  if (later.clash.length) return `${when}起${hasOf(later.clash)}，開運擺設那時改放${whereOf(later)}。`;
  return null;
}

/** 常坐的位置可以面向的三個吉方；剛好是太歲的帶著說明（可坐不可向），第一個沒碰上的就是最好的 */
function facesOf(personal, facing) {
  return ['生氣', '天醫', '延年'].map((k) => {
    const { dir } = personal.stars.find((s) => s.key === k);
    return { k, dir, t: facing(dir) };
  });
}

/**
 * 一打開就看得到的結論（2026-12-23 把這一頁從 8 屏收到 5 屏內）：一句放哪裡，下面幾件事各一行。
 * 以前第一屏只看得到八條重點的第一條（找財位），真正要做的事要往下滑兩屏、自己從八條裡拼。
 * 方位和佈置重點（plan）、手機羅盤同一份（spotOf、badDirs、taisuiFacing），不另外算；為什麼是那個方位寫在完整的重點裡。
 * 隔年 1 月到立春前只剩一兩週就換方位：兩段時間各放哪裡都講（和 placeNote 同一套）。
 * room：學齡前的孩子房間用什麼（TOT_ROOM）；safe：「安全」那一行，空字串不寫。
 * @returns {{lead:string, rows:{tag:string, text:string}[]}}
 */
function headOf({ items, spot, next, before, fs, month, personal, facing, tot, room, safe }) {
  const when = before ? `立春（${before.m}/${before.d}）` : '';
  const at = (sp) => (sp.clash.length ? sp.to : items.primary.direction);
  // 財星（九紫、八白）也可以放開運的東西，碰上太歲、歲破的那一顆不放（和重點那一條同一套）；已經在上面那一句裡就不再寫一行
  const starsOf = (f) => [9, 8].map((n) => f.stars.find((s) => s.star === n).dir).filter((d) => !badAt(badDirs(f), d)).map(place);
  const wealth = starsOf(fs);
  const wealthNext = next ? starsOf(next.flying) : [];
  const covered = (list, sp) => list.every((d) => at(sp).split('、').some((x) => x === d || `房子${x}` === d));
  const wealthText = !next ? (wealth.length ? `今年財星在「${wealth.join('、')}」` : '')
    : [wealth.length ? `${when}前財星在「${wealth.join('、')}」` : '',
      wealthNext.length ? `${wealth.length ? '立春起換到' : `${when}起財星在`}「${wealthNext.join('、')}」` : ''].filter(Boolean).join('，');
  let lead;
  if (!items) lead = wealthText ? `${wealthText}：保持明亮乾淨。` : '屋子保持明亮、整齊，就是最好的佈置。'; // 八字排不出來：只講每個人都一樣的財星
  else if (!next) lead = `今年開運的東西放在屋子的「${at(spot)}」。`;
  else if (at(spot) === at(next.spot)) lead = `開運的東西放在屋子的「${at(spot)}」，${when}前後都一樣。`;
  else lead = `${when}前，開運的東西先放在屋子的「${at(spot)}」；立春起換到「${at(next.spot)}」。`;
  const rows = [{ tag: '擺什麼', text: tot ? `孩子的房間${room ? `用${room}` : '保持明亮、好整理'}。` : items ? `${items.primary.crystals[0].name}、${items.primary.plants[0]}，或${items.primary.colors}的東西。` : '黃水晶、圓葉植物。' }];
  if (safe) rows.push({ tag: '安全', text: safe });
  if (items && wealthText && !(covered(wealth, spot) && (!next || covered(wealthNext, next.spot)))) rows.push({ tag: '招財', text: `${wealthText}：保持明亮乾淨，也可以放。` });
  const quakeOf = (f) => [...new Set([f.stars.find((s) => s.star === 5).dir, f.taisui.dir, f.taisui.breaker])].map(place);
  const quake = quakeOf(fs);
  const m5 = place(month.stars.find((s) => s.star === 5).dir);
  rows.push({ tag: '別動工', text: `「${quake.join('、')}」${before ? `${when}前` : '今年'}不要動土、裝修${next ? `，立春起換成「${quakeOf(next.flying).join('、')}」` : ''}${quake.includes(m5) ? '' : `；這個月「${m5}」也先不要`}。` });
  if (personal) {
    const d = (k) => personal.stars.find((s) => s.key === k).dir;
    rows.push({ tag: '坐哪裡', text: `${tot ? '孩子坐著吃飯、玩的時候' : '書桌、座位'}面向「${facesOf(personal, facing).find((f) => !f.t).dir}」。` },
      { tag: '睡哪裡', text: `${tot ? '孩子的床' : '床頭和座位'}不要放在屋子的「${d('絕命')}、${d('五鬼')}」。` });
  } else if (tot) rows.push({ tag: '睡哪裡', text: '床頭靠實牆、不要正對房門。到「我的」補上性別，就會算出床不要放在哪一邊。' });
  else rows.push({ tag: '坐哪裡', text: '背後靠實牆、不要正對門口。到「我的」補上性別，就會算出適合面向哪一邊。' });
  return { lead, rows };
}

/**
 * 開運佈置總表。
 * 隔年 1 月到立春前（before）：年飛星照立春還是上一年的，講成「立春前」，另外列立春起換到哪裡——
 * 佈置是要準備的實際動作，兩週後就換方位，只講舊的會讓人擺好又得搬。
 * @param {{bazi?:object, ziwei?:object, birth:{y,m,d}, gender?:string, today:{y,m,d}, door?:'left'|'middle'|'right', life?:string, tiny?:boolean}} input
 *   life：今年的年紀段（age.js 的 lifeAt），只有學齡前換講法；tiny：大人的名單上有未滿 6 歲的孩子，多一行收好小東西的提醒
 */
export function buildFengshui({ bazi = null, ziwei = null, birth, gender = null, today, door = 'middle', life = 'work', tiny = false }) {
  const tot = life === 'tot';
  const ys = yongShen(bazi);
  const room = tot && ys ? TOT_ROOM[ys.primary] : '';
  const safe = tot ? `${TOT_SAFE}。` : tiny ? `家裡有小小孩的話，${TOT_SAFE}。` : '';
  const year = liChunYear(today);
  const fs = flyingStars(year);
  const before = beforeLiChun(today);
  const kua = personalDirections(birth, gender);
  const personal = tot && kua ? { ...kua, stars: kua.stars.map((s) => ({ ...s, ...KUA_TOT[s.key] })) } : kua;
  const items = ys ? { primary: ELEMENT_ITEMS[ys.primary], secondary: ELEMENT_ITEMS[ys.secondary] } : null;
  const corner = wealthCorner(door);
  const month = monthlyStars(today);
  const nfs = before ? flyingStars(year + 1) : null;
  const bad = badDirs(fs);
  const now = before ? '立春前' : '今年';
  // 吉星落在太歲、歲破（吉星不會和五黃、二黑同一格）：那裡保持明亮乾淨就好，和下面財星那一行一致；
  // 以前照樣叫人擺東西、點燈（2029 年九紫在西，西是太歲；2032 年九紫在北是太歲、八白在南是歲破）
  const stars = tot ? fs.stars.map((s) => ({ ...s, ...STAR_TOT[s.star] })) : fs.stars;
  const goodStars = stars.filter((s) => s.kind === 'good' && s.dir !== '中').map((s) => {
    const w = badAt(bad, s.dir);
    return w ? { ...s, tip: `${now}這裡是${w.join('、')}所在：保持明亮乾淨就好，不另外擺東西` } : s;
  });
  const badStars = stars.filter((s) => s.kind === 'bad');
  const sheng = personal ? personal.stars.find((s) => s.key === '生氣').dir : null;
  const nine = fs.stars.find((s) => s.star === 9);
  const eight = fs.stars.find((s) => s.star === 8);
  const five = fs.stars.find((s) => s.star === 5);
  const facing = taisuiFacing(today);

  const plan = [];
  plan.push(`找財位：${corner.text}`);
  if (sheng) {
    const t = facing(sheng);
    if (tot) plan.push(t
      ? `你的個人吉方（生氣方）在「${sheng}」，${t.also}太歲所在：孩子玩的地方可以放在屋子的${sheng}邊，${t.lead}坐著時不要面向${sheng}${t.back}。`
      : `你的個人吉方（生氣方）在「${sheng}」：孩子坐著吃飯、玩的時候面向${sheng}，或把玩的地方放在屋子的${sheng}邊。`);
    else plan.push(t
      // 可坐不可向：常坐的位置照樣可以在那一邊，只有面向不行
      ? `你的個人財位（生氣方）在「${sheng}」，${t.also}太歲所在：常坐的位置可以放在屋子的${sheng}邊，${t.lead}辦公桌不要面向${sheng}${t.back}。`
      : `你的個人財位（生氣方）在「${sheng}」：辦公桌面向${sheng}，或把常坐的位置放在屋子的${sheng}邊。`);
  }
  const thing = ys ? `${ELEMENT_ITEMS[ys.primary].crystals[0].name}或${ELEMENT_ITEMS[ys.primary].plants[0]}` : '圓葉植物或黃水晶';
  // 財星落在太歲、歲破（九紫、八白不會是五黃、二黑）：那裡保持乾淨就好，擺設放另一顆財星。
  // 以前照樣叫人擺，和下面「太歲、歲破避免動土」「有利方位碰上太歲只做化解」打架（2029 年九紫在西，西是太歲）
  const quiet = [nine, eight].filter((s) => badAt(bad, s.dir));
  const isAt = (s) => `「${place(s.dir)}」是${badAt(bad, s.dir).join('、')}`;
  let put = `，擺${thing}`;
  if (quiet.length === 1) put = `，${thing}擺在「${place([nine, eight].find((s) => s !== quiet[0]).dir)}」（${isAt(quiet[0])}所在，保持乾淨就好）`;
  if (tot) put = '就好';
  else if (quiet.length === 2) put = `就好（${isAt(nine)}、${isAt(eight)}所在，不擺東西）`;
  plan.push(`${before ? `立春（${before.m}/${before.d}）前還是 ${year} 年的財星` : `${year} 年的財星`}：九紫在「${place(nine.dir)}」、八白在「${place(eight.dir)}」，這兩個方位保持明亮乾淨${put}。`);
  if (room) plan.push(`孩子的房間用什麼：你的喜用是「${ys.primary}」，用${room}。`);
  else if (items) plan.push(`財位擺什麼：你的喜用是「${ys.primary}」，選${items.primary.colors}系、${items.primary.materials}材質的東西，例如${items.primary.crystals[0].name}、${items.primary.plants.slice(0, 2).join('或')}。`);
  plan.push(`${before ? '立春前要避開' : `${year} 年要避開`}：五黃在「${place(five.dir)}」，那裡不要動土、不要放紅色或點燈，${tot ? '保持安靜整齊就好' : '放銅葫蘆或金屬擺件'}；太歲在「${fs.taisui.dir}」、歲破在「${fs.taisui.breaker}」，避免在這兩個方位動土裝修。`);
  const spot = spotOf(fs, items);
  const { clash } = spot;
  if (clash.length) {
    const now = before ? '立春前還是' : '今年剛好是';
    // 每個方位後面都寫「所在」：以前接在最後，兩個方位時前一個讀起來是「「東北」今年剛好是歲破；…」
    plan.push(`注意：你的有利方位${clash.map((c) => `「${c.dir}」${now}${c.what.join('、')}所在`).join('；')}。${before ? '立春前' : '今年'}那裡${tot ? '保持安靜就好' : '只做化解（金屬擺件、保持安靜）'}，開運擺設${before ? '先' : '改'}放在${whereLong(spot, ys)}。`);
  }
  let next = null;
  if (before) {
    const at = (n) => place(nfs.stars.find((s) => s.star === n).dir);
    const nspot = spotOf(nfs, items);
    next = { year: year + 1, flying: nfs, spot: nspot, clash: nspot.clash };
    let then = '';
    // 立春前後放的地方一樣才說「繼續」：以前一律寫次要方位，兩段挑出來的方位不同時會叫人繼續放錯的地方
    if (nspot.clash.length) then = `：你的有利方位${nspot.clash.map((c) => `「${c.dir}」是${c.what.join('、')}所在`).join('；')}，開運擺設${clash.length && whereOf(spot) === whereOf(nspot) ? '繼續' : '改'}放${whereOf(nspot)}`;
    else if (clash.length) then = `：「${dirsOf(clash)}」不再有${whatsOf(clash)}，開運擺設可以放回「${items.primary.direction}」`;
    plan.push(`立春（${before.m}/${before.d}）起換成 ${next.year} 年的飛星：九紫到「${at(9)}」、八白到「${at(8)}」；五黃到「${at(5)}」，太歲在「${nfs.taisui.dir}」、歲破在「${nfs.taisui.breaker}」。那天起擺設照新的方位調整${then}。`);
  }
  const m5 = month.stars.find((s) => s.star === 5);
  const m9 = month.stars.find((s) => s.star === 9);
  // 這個月的九紫落在那一年的五黃、二黑、太歲、歲破：不叫人加強。以前照寫「可以加強擺設」，
  // 2032 年 3 月九紫到西北，同一張表上面才寫「五黃在「西北」，不要放紅色或點燈」
  const w9 = badAt(bad, m9.dir);
  plan.push(`這個月（${month.from.m}/${month.from.d}–${month.to.m}/${month.to.d}）：五黃飛到「${place(m5.dir)}」，那裡這個月也不要動工；九紫到「${place(m9.dir)}」，${w9 ? `那裡${now}有${w9.join('、')}，保持乾淨就好、不加強擺設` : tot ? '燈可以開亮一點' : '可以加強擺設'}。`);
  if (personal) plan.push(`${tot ? '孩子的床和常坐的位置' : '床頭與辦公座位'}不要放在你的絕命方「${personal.stars.find((s) => s.key === '絕命').dir}」與五鬼方「${personal.stars.find((s) => s.key === '五鬼').dir}」。`);

  if (safe) plan.push(`安全第一：${safe}`);

  return {
    ys,
    year,
    flying: fs,
    month,
    goodStars,
    badStars,
    personal,
    corner,
    rules: CORNER_RULES,
    items,
    room,
    // 魚缸會被拉倒，等孩子大一點再說（畫面上學齡前不列養魚）
    fish: tot ? null : fishAdvice(ys, before
      ? fishWhere({ sheng, fs: nfs, bad: badDirs(nfs), label: '立春起', prev: bad })
      : fishWhere({ sheng, fs, bad, label: '今年' })),
    store: { bazi: baziWealthStore(bazi, today.y, tot), ziwei: ziweiWealthStore(ziwei, tot) },
    desk: tot ? bedAdvice(personal, facing) : deskAdvice(personal, ys, facing),
    // 座位卡外面那一句：面向哪裡在重點卡（head）講過，這裡只講靠山、門和桌面；每一條怎麼做、改不了怎麼辦在 desk
    deskLead: tot ? '床頭靠實牆、不正對房門、頭上沒有橫樑；櫃子固定在牆上，床離窗戶和窗簾繩遠一點。' : `背後靠實牆、不正對門口、頭上沒有橫樑；桌面左高右低、保持清爽${ys ? `，放${ELEMENT_ITEMS[ys.primary].desk.split('、')[0]}` : ''}。`,
    kuaNow: kuaNow({ personal, bad, nbad: before ? badDirs(nfs) : null, facing, tot }),
    bad,
    clash,
    spot,
    before,
    next,
    placeNote: placeNote({ year, spot, items, before, next }),
    plan,
    head: headOf({ items, spot, next, before, fs, month, personal, facing, tot, room, safe }),
  };
}

/** 常坐的位置面向哪一邊最好、其次哪兩邊（座位卡和孩子的房間共用） */
function faceRule(personal, facing) {
  const d = (k) => personal.stars.find((s) => s.key === k).dir;
  // 生氣、天醫、延年剛好是太歲時不叫人面向（可坐不可向）：拿掉那一個、寫出原因，其他照排
  const face = facesOf(personal, facing);
  const name = (f) => `${f.k === '生氣' ? '你的生氣方' : f.k}「${f.dir}」`;
  const no = (f) => `${name(f)}${f.t.is}太歲所在，${f.t.lead}座位不要面向${f.dir}`;
  const ok = face.filter((f) => !f.t);
  const rest = face.slice(1).filter((f) => f.t).map((f) => `${no(f)}。`).join('');
  let rule = `面向你的生氣方「${d('生氣')}」最好；其次是天醫「${d('天醫')}」或延年「${d('延年')}」。`;
  if (face[0].t) rule = `${no(face[0])}，改面向${ok.map(name).join('或')}。${rest}`;
  else if (rest) rule = `面向你的生氣方「${d('生氣')}」最好；其次是${ok.slice(1).map(name).join('或')}。${rest}`;
  return rule;
}

/**
 * 學齡前（未滿 6 歲）：孩子沒有辦公桌，這張卡改講床和房間。前兩條是方位，後面是會出事的地方（出處見 DECISIONS「學齡前的安全說法」）
 * @returns {{rule:string, fix:string}[]}
 */
function bedAdvice(personal, facing = () => null) {
  const d = (k) => personal.stars.find((s) => s.key === k).dir;
  return [
    { rule: '床頭靠實牆，不要正對房門，也不要在橫樑下面。', fix: '房門、橫樑躲不掉，就把床往旁邊挪。' },
    personal ? { rule: `坐著吃飯、玩的位置：${faceRule(personal, facing)}`, fix: `至少不要面向絕命「${d('絕命')}」。` } : null,
    { rule: '床不要靠窗，窗簾繩收到孩子碰不到的高度。', fix: '只能靠窗的話，窗戶裝安全鎖。' },
    { rule: '櫃子、書架固定在牆上，桌角包起來，插座蓋好。', fix: '' },
    { rule: '一歲前，床上不放枕頭、棉被和玩偶（國民健康署的安全睡眠建議）。', fix: '' },
    { rule: '水晶、小擺件、電池、藥收進孩子打不開的櫃子；植物和魚缸等孩子大一點再擺。', fix: '' },
  ].filter(Boolean);
}

/**
 * 辦公座位：每條規則附上「做不到時怎麼辦」。多數人的座位是公司排的，只講理想位置等於沒講。
 * @returns {{rule:string, fix:string}[]}
 */
function deskAdvice(personal, ys, facing = () => null) {
  const items = [];
  const deskItem = ys ? ELEMENT_ITEMS[ys.primary].desk.split('、')[0] : '圓葉小盆栽';
  if (personal) {
    const d = (k) => personal.stars.find((s) => s.key === k).dir;
    items.push({
      rule: faceRule(personal, facing),
      fix: `至少不要面向絕命「${d('絕命')}」；在桌面靠${d('生氣')}的那一角放${deskItem}，手機、常用的文件也放那一側。`,
    });
  }
  items.push({ rule: '座位背後是實牆（有靠山），不要背對門或走道。', fix: '換高背椅、椅背掛一件外套，背後放櫃子或高盆栽；桌上放一面小鏡子看得到身後。' });
  items.push({ rule: '不要正對門口（門沖），也不要坐在橫樑或冷氣出風口正下方。', fix: '門沖就把座位斜一點，桌前放檔案架或盆栽擋；樑壓就往旁邊挪，挪不了在桌上放一盞往上照的燈；冷氣直吹加擋風板。' });
  items.push({ rule: '桌面左邊放較高的東西（檔案、主機），右邊保持低而整齊（左青龍、右白虎）。', fix: '左右以坐在位子上為準；左邊沒空間時，至少讓右邊不要比左邊高、不要堆雜物。' });
  items.push({ rule: '桌面保持清爽，壞掉的文具、枯掉的植物馬上換掉。', fix: '' });
  if (ys) items.push({ rule: `桌上可以放：${ELEMENT_ITEMS[ys.primary].desk}。`, fix: '' });
  return items;
}

export { DIRS };
