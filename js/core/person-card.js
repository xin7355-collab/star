// 每個人的卡片（2026-12-15 使用者規格第 3 次上線，#284）：「我的」名單上每個人可以點開一張卡——
// 他是你的哪一種人（和「我需要的人」同一套：people-need.js 的 quickLook、quickText）、優點（people-need.js 的 strengthsOf：
// 八字、占星、生命靈數、瑪雅兩家以上同斷的長處）、怎麼跟他說話（出生那天的天干）、
// 什麼時候找他（兩人都順的日子、國曆／農曆生日、本命年與犯太歲）、反過來你是他的哪一種人。
// 喜好筆記是使用者自己寫的，存在名單（records.js 的 note），這裡不碰。
// 哪一種人、什麼時候找他只用八字（日主五行生剋、喜用、貴人生肖、生肖合沖）和民俗曆法；說話方式、幫得上哪些事是 App 整理，畫面要標明。
// 卡片一律是「我」看名單上的人：看的人是「你」，對方用他、她（沒填性別用他）。
// 「我」未滿 18 歲、對方已經成年（12/17 第六輪）：「反過來」用孩子的名字、不標等級，做法是孩子做得到的事（KID_GIVE）。

import { roleOf } from './master-texts.js';
import { yearGanZhi, liChunYear, taiSui } from './bazi.js';
import { solarToLunar, lunarToSolar, lunarMonthDays, SHENGXIAO, ZHI } from './calendar.js';
import { needLevels, roleName } from './people-need.js';
import { LEVEL_TEXT, GIVE_TIP, KID_NAME, KID_GIVE, say } from './people-texts.js';
import { yearAge } from './age.js';

/** 反過來：我對他是哪一類（我的五行對他的日主）、他多需要這一類（照他的喜用） */
export function backOf(me, other, ys) {
  const role = roleOf(other.dm, me.dm);
  return { role, level: needLevels(other.dm, ys)[role] };
}

/**
 * 反過來那一段的白話。適量就好那一類不標等級、只說照平常相處（和「他是你的哪一種人」同一個規矩：不貼標籤；
 * 「來往」對家人不自然，12/15 看媽媽的卡片）。
 * 名字和叮嚀照「他」的年紀（life：people-need.js 的 lifeOf）：看孩子是「照顧他、教他的人」，看媽媽是「陪她作伴的人」，
 * 以前一律是上班年紀的「跟她並肩打拚的人」
 * kid：你未滿 18 歲、他已經成年（people-need.js 的 kidOf(你的年紀, 他的年紀)）。孩子不是大人的幫手：以前 15 歲的孩子打開
 * 媽媽的卡片，寫「你是媽媽的「帶資源和機會給她的人」」、標「也需要」、叫孩子「有機會、有資源時，先想到她」（12/17 重現）。
 * 名字用 KID_NAME（和大人打開孩子的卡片同一句：這個孩子帶給大人什麼），不標等級，做法是孩子做得到的（KID_GIVE）
 * @param {{role:string, level:string}} b backOf 的結果
 * @param {{name:string, other?:string, life?:'work'|'old'|'young'|'tot', kid?:boolean, myLife?:string}} o name：他的名字；other：他的代名詞；life：他的年紀；
 *   myLife：你的年紀（「我」就是小小孩時，做法講給照顧的大人聽）
 */
export function backText(b, { name, other = '他', life = 'work', kid = false, myLife = 'work' }) {
  if (kid) return { title: `對${name}來說，你是「${say(KID_NAME, b.role, other)}」`, badge: null, tip: say(KID_GIVE, b.role, other, myLife) };
  const give = say(GIVE_TIP, b.role, other, life);
  const lead = { need: `${name}最需要的就是這種人：`, also: `${name}也需要這種人：`, normal: '' };
  return {
    title: `你是${name}的「${roleName(b.role, other, life)}」`,
    badge: b.level === 'enough' ? null : LEVEL_TEXT[b.level],
    tip: b.level === 'enough' ? '照平常相處就好。' : `${lead[b.level]}${give}`,
  };
}

// 註明用的分組：最需要、也需要分開講；平常和適量就好合成一組（都是「照平常相處」，也不在註明裡替人貼「適量就好」）
const GROUP = { need: 'need', also: 'also', normal: 'plain', enough: 'plain' };
/**
 * 反過來那一段在一張盤上的結果代碼（沒填他的出生時間時，十二個時辰各排一張，用這個比一不一樣）。
 * kid（你未滿 18 歲、他已經成年）：畫面不標等級，同一類就是同一個結果，只比類別
 */
export const backKey = (b, kid = false) => (kid ? b.role : `${b.role}|${GROUP[b.level]}`);

/**
 * 沒填他的出生時間（或時辰是推測的）時，反過來那一段穩不穩：看得到的一行註明（使用者 12/15 規格「會因時辰改變的地方要註明」）。
 * 寫法和「我需要的人」的 shareNote 同一套：word 是 birth-variants 的 shareWord，一整組加起來不會超過十成。
 * @param {{same:{all?:boolean, none?:boolean, word?:string}, others:{key:string, word:string}[], name:string, other?:string, life?:'work'|'old'|'young', guess?:boolean, window?:boolean, kid?:boolean}} o
 *   same：和畫面上同一個結果的比例；none：沒有一個時辰排出畫面上的結果（沒時辰時畫面照三柱看，四柱全部換掉也是有的）；
 *   life：他的年紀（名字和 backText 同一套）；kid：你未滿 18 歲、他已經成年（key 只有類別，名字用孩子的、不寫最需要也需要）
 */
export function backNote({ same, others = [], name, other = '他', life = 'work', guess = false, window = false, kid = false }) {
  const head = guess ? `${name}的時辰是推測的：` : `沒填${name}的出生時間：`;
  const scan = `${window ? '記得的時段裡' : '十二個'}時辰逐一排過`;
  if (same.all || !others.length) return `${head}${scan}，結果都一樣。`;
  const list = others.map((o) => {
    const [role, g] = o.key.split('|');
    if (kid) return `「${say(KID_NAME, role, other)}」（${o.word}）`;
    const who = g === 'need' ? `${other}最需要的` : g === 'also' ? `${other}也需要的` : '';
    return `${who}「${roleName(role, other, life)}」（${o.word}）`;
  }).join('、');
  if (same.none) return `${head}上面照${guess ? '推測的時辰' : '年、月、日三柱'}看；${scan}，你是${list}。補上出生時間才準。`;
  return `${head}${scan}，${same.word}的出生時間一樣；其他時辰你是${list}。`;
}

// ── 什麼時候找他

const dayNum = ({ y, m, d }) => Date.UTC(y, m - 1, d) / 86400000;
const leapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** 國曆生日：今天起最近的一次（含今天）。2/29 出生的人平年過 2/28 */
export function nextSolarBirthday({ m, d }, today) {
  const at = (y) => ({ y, m, d: m === 2 && d === 29 && !leapYear(y) ? 28 : d });
  const first = at(today.y);
  const date = dayNum(first) >= dayNum(today) ? first : at(today.y + 1);
  return { date, days: dayNum(date) - dayNum(today) };
}

/**
 * 農曆生日：今天起最近的一次（含今天）。閏月出生的過平常那個月（閏月不是每年都有，台灣民間多這樣過）；
 * 生在三十、那一年這個月只有 29 天的，過二十九（那個月的最後一天）。
 * @param {{month:number, day:number}} birth 農曆出生的月、日
 */
export function nextLunarBirthday({ month, day }, today) {
  const at = (year) => {
    const last = lunarMonthDays(year, month, false);
    return { date: lunarToSolar({ year, month, day: Math.min(day, last) }).value, short: day > last };
  };
  const ly = solarToLunar(today).year;
  const first = at(ly);
  const next = dayNum(first.date) >= dayNum(today) ? first : at(ly + 1);
  return { ...next, days: dayNum(next.date) - dayNum(today) };
}

/** 國曆、農曆生日都算好（birth 是國曆出生日；農曆生日從它換算，農曆輸入的人換回去也是同一天） */
export function birthdays(birth, today) {
  const l = solarToLunar(birth);
  return {
    solar: { m: birth.m, d: birth.d, ...nextSolarBirthday(birth, today) },
    lunar: { name: `${l.monthName}${l.dayName}`, month: l.monthName.replace('閏', ''), leap: l.isLeap, ...nextLunarBirthday(l, today) },
  };
}

/**
 * 生日兩行。農曆輸入生日的人（長輩常是）農曆那行排前面。
 * 不寫「2027 年」這種年份：年份後面要括號歲數（copy-rules 的 yearsWithoutAge），生日倒數講天數就夠
 */
export function birthdayLines(b, today, { lunarFirst = false } = {}) {
  const when = (x) => (x.days ? `，還有 ${x.days} 天` : '：就是今天');
  const ymd = (d) => `${d.y === today.y ? '' : `${d.y}/`}${d.m}/${d.d}`;
  const s = b.solar;
  const solar = `國曆生日 ${s.m}/${s.d}${s.date.d === s.d ? '' : '（平年過 2/28）'}${when(s)}。`;
  const l = b.lunar;
  const how = l.leap ? `照平常的${l.month}過，` : l.short ? '這個月只有 29 天，過廿九，' : '';
  const lunar = `農曆生日 ${l.name}（${how}國曆 ${ymd(l.date)}）${when(l)}。`;
  return lunarFirst ? [lunar, solar] : [solar, lunar];
}

/**
 * 今年、明年（立春換年，和流年同一套）有沒有犯太歲：本命年（值太歲）、沖、刑、害、破，
 * 和家人關係、人生時間軸同一張表（bazi.js 的 taiSui）。zhi：他的生肖地支（personOf 的 zodiacZhi）
 */
export function taisuiAhead(zhi, today) {
  const y0 = liChunYear(today);
  return [y0, y0 + 1].map((year) => {
    const yz = yearGanZhi(year)[1];
    return { year, animal: SHENGXIAO[ZHI.indexOf(yz)], types: taiSui(zhi, yz) };
  }).filter((x) => x.types.length);
}

/**
 * 犯太歲那一行：2026（36 歲）馬年是他的本命年，也刑太歲：這一年多關心他，大事陪他商量。（不嚇人，只講做法）
 * young：你或他未滿 18 歲——大人陪 6 歲的孩子「商量大事」、15 歲的孩子陪爸爸「商量大事」都不像話（12/17 重現），只講關心、陪伴
 */
export function taisuiText(t, { birthYear, other = '他', young = false }) {
  const rest = t.types.filter((x) => x !== '值太歲');
  const what = t.types.includes('值太歲') ? `是${other}的本命年${rest.length ? `，也${rest.join('、')}` : ''}` : `${other}${rest.join('、')}`;
  return `${yearAge(t.year, birthYear)}${t.animal}年${what}：這一年多關心${other}${young ? `、多陪${other}` : `，大事陪${other}商量`}。`;
}

/** 兩人都順的日子（couple.js 的 sharedDays）那一行：照日期排、不照分數排，看的人要的是「哪幾天」 */
export function daysText(days, span) {
  if (!days.length) return `接下來 ${span} 天沒有兩人都順的日子：有事照平常聯絡。`;
  return `接下來 ${span} 天，兩人都順的日子：${[...days].sort((a, b) => a.iso.localeCompare(b.iso)).map((d) => d.label).join('、')}。`;
}

/**
 * 推算過程（收在摺疊裡，術語放這裡）：五行生剋怎麼分、喜用怎麼定重要度、天乙貴人、生肖、太歲和日子怎麼挑。
 * 適量就好寫成「這一類」對誰怎樣，不寫成「他」怎樣：推算過程也不替人貼標籤。
 * kid：他是孩子、你已經成年（people-need 的 kidOf）。第一段不標貴人生肖，這裡照實寫查到了、為什麼不標——
 * 只寫「貴人在卯…（屬兔…）」卻沒有記號，看的人會以為漏算。
 * up：你未滿 18 歲、他已經成年（反過來那一段用孩子的講法）：等級照實寫，再說畫面上為什麼不標
 */
export function cardWhy({ me, other, myYs, hisYs, fwd, back, tianyi, name, kid = false, up = false }) {
  const lv = (ys, level) => `${LEVEL_TEXT[level]}（${level === 'need' ? `第一喜用「${ys.primary}」` : level === 'also' ? `第二喜用「${ys.secondary}」` : level === 'enough' ? `忌神「${ys.avoid.join('、')}」` : '不是喜用也不是忌神'}）`;
  return [
    `${name}出生那天的天干是${other.dayGan}（五行屬${other.dm}），對你的日主${me.dayGan}${me.dm}是「${fwd.role}」；這一類對你是${lv(myYs, fwd.level)}。`,
    hisYs ? `反過來：你的日主五行${me.dm}對${name}是「${back.role}」；這一類對${name}是${lv(hisYs, back.level)}${up ? '；你未滿 18 歲，畫面上用孩子的講法、不標這一級' : ''}。` : null,
    `天乙貴人：你的日干${me.dayGan}、年干${me.yearGan}查表，貴人在${tianyi.zhis.join('、')}（屬${tianyi.animals.join('、')}）${!fwd.tianyi ? '' : kid ? `，${name}屬${other.animal}也在表上；貴人講的是幫得上你的人，看孩子不標` : `，${name}屬${other.animal}是貴人生肖`}。生肖：你屬${me.animal}、${name}屬${other.animal}${other.animalNote ? `（${other.animalNote}）` : ''}${fwd.he ? `，兩人${fwd.he}` : ''}。`,
    '優點、說話方式看出生那天的天干，比喻和八字卡同一組（甲大樹、乙藤蔓…）。犯太歲拿生肖對每一年的地支，立春換年；生肖從哪天換照排盤設定。',
    '兩人都順的日子：兩人各自照擇日的「見面、找人商量」排，挑兩人都沒碰到傳統要避開的日子、也都順的那幾天。',
  ].filter(Boolean);
}
