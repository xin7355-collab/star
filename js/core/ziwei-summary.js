// 紫微重點：把整張紫微盤濃縮成一頁看得懂的重點——命宮、身宮、命主身主、生年四化落在哪裡、
// 十二宮的強項與要多花心力的宮、大限（十年一步）走勢、今年流年命宮與流年四化。
// 原本的命盤是「點一宮看細節」，沒有總結，看完不知道重點在哪。文字由本 App 撰寫。純函式，可在 Node 測試。

import { sanFang, decadalNow, decadeSanFang } from './ziwei-pattern.js';
import { mutagenIn, zwStar, palaceDomain, decadeFocus } from './reading-texts.js';
import { withTot } from './age.js';

/** 身宮只會落在命、夫妻、財帛、遷移、官祿、福德六宮：代表後天（中年以後）的重心 */
export const BODY_PALACE_TEXT = {
  命宮: '身宮和命宮同宮：先天和後天一致，個性鮮明、說到做到，一生主要靠自己。',
  夫妻: '身宮在夫妻宮：中年以後很重視伴侶和合作關係，感情與婚姻對你的影響特別大。',
  財帛: '身宮在財帛宮：中年以後的重心在賺錢和理財，安全感來自財務穩定。',
  遷移: '身宮在遷移宮：常在外面跑、適合外地發展，出外比待在原地更容易遇到機會。',
  官祿: '身宮在官祿宮：事業心重，工作是你的重心，成就感多半來自事業。',
  福德: '身宮在福德宮：重視精神生活和興趣，懂得享受，也容易想太多。',
};
// 身宮講的是後天的重心：孩子不寫「中年以後」「事業心重，工作是你的重心」，長輩不寫「賺錢」「適合外地發展」
// （2026-12-18 第十九輪：六歲的小寶、八十一歲的阿嬤（都是虛構的）都寫「中年以後的重心在賺錢和理財」）。
// 身宮在哪一宮照算；命宮、福德兩句各年紀都適用，照原句
const BODY_PALACE_LIFE = withTot({
  tot: {
    命宮: '身宮和命宮同宮：先天和後天一致，個性鮮明，從小就看得出自己的樣子。',
    夫妻: '身宮在夫妻宮：長大以後很重視伴侶和合作關係；現在家人相處和氣，就是最好的示範。',
    財帛: '身宮在財帛宮：長大以後的重心在賺錢和理財；現在先養成愛惜東西、用完歸位的習慣。',
    遷移: '身宮在遷移宮：越大越喜歡往外跑、適應力好；現在多帶出門、多見見人，長得更快。',
    官祿: '身宮在官祿宮：越大越看重把事做好；現在做到一點就誇，成就感從小養起。',
    福德: '身宮在福德宮：重視心情和舒服，懂得自己找樂子；睡飽、玩夠，整個人就順。',
  },
  young: {
    夫妻: '身宮在夫妻宮：長大以後很重視伴侶和合作關係；現在先學會和身邊的人好好相處。',
    財帛: '身宮在財帛宮：長大以後的重心在賺錢和理財；現在先從管好零用錢做起。',
    遷移: '身宮在遷移宮：越大越喜歡往外跑、適應力好；現在多出門、參加活動，機會比待在家裡多。',
    官祿: '身宮在官祿宮：越大越看重把事做好，讀書和學業是重心，成就感來自做出成績。',
  },
  old: {
    夫妻: '身宮在夫妻宮：很重視伴侶，兩個人互相照顧，感情對你的影響特別大。',
    財帛: '身宮在財帛宮：重心在守住積蓄、理財，安全感來自財務穩定。',
    遷移: '身宮在遷移宮：閒不住、喜歡往外跑，多出門走走、和人來往，心情和運氣都好。',
    官祿: '身宮在官祿宮：閒不下來，手上有事做最踏實，成就感來自把事做好。',
  },
});
/** 身宮那一句（life：tot／young／work／old） */
const bodyText = (palace, life) => (BODY_PALACE_LIFE[life] && BODY_PALACE_LIFE[life][palace]) || BODY_PALACE_TEXT[palace] || '';

/** 命主（依命宮地支）：一生的動力；身主（依出生年地支）：後天的課題 */
export const SOUL_STAR_TEXT = {
  貪狼: '一生的動力來自熱情和慾望，多才多藝、交際能力強。',
  巨門: '靠口才和思考吃飯，凡事愛追根究柢。',
  祿存: '重視穩定和積蓄，守財能力好。',
  文曲: '有才藝和口才，適合表達、藝術類的事。',
  廉貞: '重視原則和分寸，有企圖心。',
  武曲: '務實果斷，和錢、執行力有緣。',
  破軍: '喜歡開創和改變，不怕從頭來過。',
};
export const BODY_STAR_TEXT = {
  火星: '做事衝、反應快，後天的課題是耐心。',
  鈴星: '想法多、心思深，後天的課題是放鬆。',
  天相: '重視形象和公平，是可靠的協調者。',
  天梁: '有長者風範，喜歡照顧人、給建議。',
  天同: '重視生活品質，隨和好相處。',
  文昌: '重學習和文字，考試、文書運好。',
  天機: '腦筋動得快，擅長規劃和應變。',
};

/** 學齡前（2027-01-02）：命主、身主是一生的底子，只換大人的字（慾望、靠口才吃飯、考試） */
const STAR_TOT = {
  貪狼: '一生的動力來自熱情和好奇心，多才多藝、人緣好。', 巨門: '愛說、愛想，凡事愛追根究柢。',
  武曲: '務實果斷，說做就做。', 文昌: '重學習和文字，學什麼都快。',
};

const MUTAGENS = ['化祿', '化權', '化科', '化忌'];
const MUTAGEN_ROLE = { 化祿: '福氣與財源', 化權: '主導權與執行力', 化科: '名聲與貴人', 化忌: '要多花心力的地方' };

/**
 * @param z buildZiwei 的結果（多胞胎時傳借宮後的盤）
 * @param {{maxAge?:number, life?:string}} [opts] life：被看的人今年的年紀段（age.js 的 lifeAt）。
 *   孩子（young）的四化、今年流年、身宮講孩子會碰到的事（「零用錢與金錢觀念」不是「賺錢與花錢的方式」），長輩（old）一樣換；
 *   大限照那一步開始的歲數換講法（decadeFocus）：大人回頭看自己小時候那步也講孩子的事；現在這一步長輩照今年的年紀講
 */
export function ziweiSummary(z, { maxAge = 95, life = 'work' } = {}) {
  const find = (name) => z.palaces.find((p) => p.name === name);
  const ming = find('命宮');
  const opp = (pal) => z.palaces.find((q) => q.index === (pal.index + 6) % 12);
  const mingStars = ming.major.length ? ming.major : opp(ming).major;
  // 命宮主星的白話照年紀講（老師卡的斷語和「為什麼」都引這一句；第二十一輪：看十五歲的小安寫「欲望也強，懂得享受」）
  const mingText = mingStars.map((s) => zwStar(s.name, 'ming', life)).filter(Boolean).join('');
  const bodyPal = z.palaces.find((p) => p.isBody);
  // 生年四化：整張盤上帶四化的星（主星、輔星都算）
  const mutagens = [];
  for (const pal of z.palaces) {
    for (const st of [...pal.major, ...pal.minor]) {
      if (MUTAGENS.includes(st.mutagen)) mutagens.push({ mutagen: st.mutagen, star: st.name, palace: pal.name, role: MUTAGEN_ROLE[st.mutagen], text: `${st.name}${mutagenIn(st.mutagen, pal.name, life)}` });
    }
  }
  mutagens.sort((a, b) => MUTAGENS.indexOf(a.mutagen) - MUTAGENS.indexOf(b.mutagen));
  // 十二宮強弱：每宮看三方四正（本宮、對宮、兩個三合宮）的吉星、煞星、四化
  const tones = z.palaces.map((pal) => ({ palace: pal.name, ...pick(sanFang(z, pal)) }));
  const strong = tones.filter((t) => t.tone === 'good').map((t) => t.palace);
  const weak = tones.filter((t) => t.tone === 'bad').map((t) => t.palace);
  // 大限走勢：依起始歲數排，標出現在這一步。
  // 歲數要落在那一步裡面才算現在（decadalNow）：2026-12-17 掃到三歲的孩子被寫成「現在這十年（虛歲 26–35 歲）」
  const hs = z.horoscope;
  const age = hs && Number.isInteger(hs.age) ? hs.age : null;
  const nowPal = decadalNow(z);
  const isNow = (p) => p === nowPal;
  const decades = z.palaces
    .filter((p) => p.decadal && p.decadal[0] <= maxAge)
    // 現在這一步照被看的人今年的年紀講（長輩那一步可能五十幾歲就開始），其他步照開始的歲數；
    // 學齡前的孩子還沒走到第一步（童限），五六歲前開始的那步也照學齡前講
    .map((p) => ({ palace: p.name, from: p.decadal[0], to: p.decadal[1], focus: decadeFocus(p.name, p.decadal[0], isNow(p) || life === 'tot' ? life : 'work'), tone: decadeSanFang(z, p).tone, current: isNow(p) }))
    .sort((a, b) => a.from - b.from);
  let year = null;
  const where = (star) => z.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.name === star))?.name || null;
  const fourOf = (list) => ['化祿', '化權', '化科', '化忌'].map((m, i) => ({ mutagen: m, star: (list || [])[i], palace: where((list || [])[i]) })).filter((x) => x.star);
  // 這步大限的四化落在本命哪一宮（落在大限三方四正的已經算進上面的順或辛苦）。natal：只看本命時是順、平穩還是辛苦，
  // 和算進四化以後不同時畫面要寫出來，才看得懂為什麼。童限（還沒走第一步大限）沒有大限，不列
  const decade = nowPal && hs.decadalMutagen ? { palace: nowPal.name, stem: hs.decadalStem, mutagens: fourOf(hs.decadalMutagen), natal: decadeSanFang(z, nowPal).natal } : null;
  if (hs) {
    const yp = z.palaces.find((p) => p.index === hs.yearlyIndex);
    year = {
      palace: yp ? yp.name : null,
      domain: yp ? palaceDomain(yp.name, life) : '',
      mutagens: fourOf(hs.yearlyMutagen),
    };
  }
  return {
    ming: { stars: mingStars.map((s) => s.name), borrowed: !ming.major.length, text: mingText },
    body: bodyPal ? { palace: bodyPal.name, text: bodyText(bodyPal.name, life) } : null,
    soul: { star: z.soul, text: (life === 'tot' && STAR_TOT[z.soul]) || SOUL_STAR_TEXT[z.soul] || '' },
    bodyStar: { star: z.body, text: (life === 'tot' && STAR_TOT[z.body]) || BODY_STAR_TEXT[z.body] || '' },
    mutagens,
    strong,
    weak,
    decades,
    // 還沒走第一步大限（童限）：{ age：今年虛歲, first：第一步大限從虛歲幾歲起 }
    preDecade: age !== null && decades.length && age < decades[0].from ? { age, first: decades[0].from } : null,
    // 現在這步大限的四化：{ palace：大限在哪一宮, stem：宮干, mutagens：[{ mutagen, star, palace }], natal }；童限是 null
    decade,
    year,
  };
}

const pick = (sf) => ({ tone: sf.tone, score: sf.score });
