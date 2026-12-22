// 老師的字對不對得回命盤（V2 第 6 輪 6H：不編造、不引用沒排的盤）。文案稽核 J 類和 tests/chart-facts.test.js 共用。
//
// 口吻、術語、錯字都有檢查，但「2027 丁未年是正財年」「命宮坐天機」這種話寫錯了，以前沒有東西會紅。
// 這裡從一句話裡抓出能對回命盤的事，和命盤比；干支、十神、太歲、天乙貴人、文昌、財庫、四化的表這裡另外寫一份，
// 不拿 App 自己的表：表抄錯時兩邊一起錯就抓不到。盤本身（四柱、宮位、星座）用 App 算的，它們各自有對照萬年曆、星曆的測試。
// 只核對認得出來的寫法；認不出來的不猜，所以「沒有對不上」要連核對了幾件一起看。
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { lifePath } from '../js/core/numerology.js';
import { personalYearNumber } from '../js/core/reading.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const WX_OF = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const SIGN = ['牡羊', '金牛', '雙子', '巨蟹', '獅子', '處女', '天秤', '天蠍', '射手', '摩羯', '水瓶', '雙魚'];
const PALACE = ['命', '兄弟', '夫妻', '子女', '財帛', '疾厄', '遷移', '僕役', '官祿', '田宅', '福德', '父母'];
const GODS = '正官|七殺|正財|偏財|正印|偏印|食神|傷官|比肩|劫財';
const MAJOR = '紫微|天機|太陽|武曲|天同|廉貞|天府|太陰|貪狼|巨門|天相|天梁|七殺|破軍';
const PLANET = '太陽|月亮|水星|金星|火星|木星|土星|天王星|海王星|冥王星|上升|天頂';
// 天乙貴人（甲戊庚牛羊、乙己鼠猴、丙丁豬雞、壬癸兔蛇、六辛馬虎）；庚另有寅午一說，今年到這兩支也算有依據
const TIANYI = { 甲: '丑未', 戊: '丑未', 庚: '丑未', 乙: '子申', 己: '子申', 丙: '亥酉', 丁: '亥酉', 壬: '卯巳', 癸: '卯巳', 辛: '午寅' };
const WENCHANG = { 甲: '巳', 乙: '午', 丙: '申', 丁: '酉', 戊: '申', 己: '酉', 庚: '亥', 辛: '子', 壬: '寅', 癸: '卯' }; // 坊間文昌表
const WEALTH = { 木: '土', 火: '金', 土: '水', 金: '木', 水: '火' }; // 日主剋的那一行是財
const STORE = { 木: '未', 火: '戌', 土: '辰戌', 金: '丑', 水: '辰' };
const HUA = { 甲: '廉貞破軍武曲太陽', 乙: '天機天梁紫微太陰', 丙: '天同天機文昌廉貞', 丁: '太陰天同天機巨門', 戊: '貪狼太陰右弼天機',
  己: '武曲貪狼天梁文曲', 庚: '太陽武曲太陰天同', 辛: '巨門太陽文曲文昌', 壬: '天梁紫微左輔武曲', 癸: '破軍巨門太陰貪狼' };
const LIUHE = ['子丑', '寅亥', '卯戌', '辰酉', '巳申', '午未'];
const HAI = ['子未', '丑午', '寅巳', '卯辰', '申亥', '酉戌'];
const PO = ['子酉', '丑辰', '寅亥', '卯午', '巳申', '未戌'];
const XING = ['子卯', '寅巳', '巳申', '寅申', '丑戌', '戌未', '丑未', '辰辰', '午午', '酉酉', '亥亥'];

const mod = (a, b) => ((a % b) + b) % b;
const has = (list, a, b) => list.includes(a + b) || list.includes(b + a);
const steps = (a, b) => mod(ZHI.indexOf(b) - ZHI.indexOf(a), 12);
export const yearGanZhi = (y) => GAN[mod(y - 4, 10)] + ZHI[mod(y - 4, 12)];
/** 天干 g 對日主 dm 是哪個十神：隔幾個五行、陰陽同不同 */
export function tenGod(dm, g) {
  const a = GAN.indexOf(dm);
  const b = GAN.indexOf(g);
  const pair = [['比肩', '劫財'], ['食神', '傷官'], ['偏財', '正財'], ['七殺', '正官'], ['偏印', '正印']][mod(Math.floor(b / 2) - Math.floor(a / 2), 5)];
  return pair[a % 2 === b % 2 ? 0 : 1];
}
/** 生肖支 born 在 year 支那一年犯哪幾種太歲 */
export function taisuiOf(born, year) {
  return [born === year && '值', steps(born, year) === 6 && '沖', has(HAI, born, year) && '害', has(PO, born, year) && '破', has(XING, born, year) && '刑'].filter(Boolean);
}

/**
 * 核對要用的盤一次算好。
 * @param {{date, time, tz, place, gender, bloodType}} who
 * @param {{y,m,d}} today 卡片的「今天」
 */
export function chartOf({ date, time = null, tz = 'Asia/Taipei', place = { lat: 25.033, lon: 121.565 }, gender = null, bloodType = '' }, today) {
  const input = { date, time, tz, place, fold: null };
  const bazi = buildBazi(input, { gender, today });
  const zw = time && gender ? buildZiwei(input, { gender, at: today }) : null;
  const natal = buildNatal(input);
  // 沒有時間：太陽取那天佔比較久的一座（＝中午那一座），其他行星只有整天同一座才會講，中午那一座就是它
  const noon = natal.positions ? natal : buildNatal({ ...input, time: { h: 12, mi: 0 } });
  const angle = (a) => (natal.angles ? [SIGN[Math.floor(natal.angles[a] / 30)]] : []);
  const signs = { 上升: angle('ASC'), 天頂: angle('MC') };
  for (const p of Object.values(noon.positions)) signs[p.name] = [SIGN[p.sign]];
  // 今年天上走得慢的行星（綜合解讀的「今年」、分數明細會講）：每個月看一次，今天的位置另外算
  const sky = (d) => Object.values(buildNatal({ date: d, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }).positions);
  const slow = Array.from({ length: 12 }, (_, i) => sky({ y: today.y, m: i + 1, d: 28 })).flat().filter((p) => /^(木星|土星|天王星|海王星|冥王星)$/.test(p.name));
  for (const p of [...slow, ...sky(today)]) if (!signs[p.name].includes(SIGN[p.sign])) signs[p.name].push(SIGN[p.sign]);
  const at = (n) => zw && zw.palaces.find((p) => p.name === (n === '命' ? '命宮' : n));
  return {
    bazi, ys: yongShen(bazi), signs, bloodType,
    lifePath: lifePath(date).number,
    personalYears: [today.y, today.y + 1].map((y) => personalYearNumber(date, y)),
    ziwei: zw && zw.ok ? {
      stars: (n) => at(n).major.map((s) => s.name),
      palaceOf: (star) => { const p = zw.palaces.find((x) => [...x.major, ...x.minor].some((s) => s.name === star)); return p ? p.name.replace('命宮', '命') : ''; },
      decadal: (n) => at(n).decadal.join('–'),
    } : null,
  };
}

/** 把一句話依西元年切段：從那一年開始、到下一個年份之前，講的都是那一年。「2028–2037」這種一段的不切 */
export function byYear(text) {
  const marks = [...text.matchAll(/(?<![\d–/-])((?:19|20)\d\d)(?=（|\s*年|\s*[甲乙丙丁戊己庚辛壬癸])/g)];
  return marks.map((m, i) => ({ year: Number(m[1]), text: text.slice(m.index, i + 1 < marks.length ? marks[i + 1].index : text.length) }));
}

/**
 * @param text 一句話（一行）
 * @param C chartOf 的結果
 * @param {{others?:boolean, years?:boolean}} o others：這張卡會講到別人（家人、配對），看不出是誰的就不核對；
 *   years：這張卡逐年列流年數，一行裡看不出是哪一年，流年數不核對
 * @returns {{n:number, kinds:Record<string, number>, bad:string[]}} n＝核對了幾件；bad＝對不上的
 */
export function checkFacts(text, C, { others = false, years = false } = {}) {
  const kinds = {};
  const bad = [];
  const check = (kind, ok, say) => { kinds[kind] = (kinds[kind] || 0) + 1; if (!ok) bad.push(`${kind}：${say}`); };
  const each = (re, f, t = text) => { for (const m of t.matchAll(re)) f(m); };
  const [yp, , dp] = C.bazi.pillars;
  const dm = dp.gan;
  const zodiac = ZHI[C.bazi.zodiac.index]; // 犯太歲看農曆的生肖，不是立春換的年柱
  const nobles = new Set([...TIANYI[dm], ...TIANYI[yp.gan]]);

  for (const { year, text: s } of byYear(text)) {
    const gz = yearGanZhi(year);
    const [g, z] = gz;
    each(/^\d{4}(?:（[^）]*）)?\s*年?\s*(?:流年)?\s*「?([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])/g, (m) => check('流年干支', m[1] === gz, `${year} 年寫 ${m[1]}，是 ${gz}`), s);
    each(new RegExp(`(${GODS})年`, 'g'), (m) => check('流年十神', m[1] === tenGod(dm, g), `${year} ${gz} 對日主${dm}寫${m[1]}年，是${tenGod(dm, g)}`), s);
    each(/([值沖害破刑])太歲/g, (m) => check('太歲', taisuiOf(zodiac, z).includes(m[1]), `${year} ${gz} 對生肖支${zodiac}寫${m[0]}，是${taisuiOf(zodiac, z).join('、') || '沒有犯'}`), s);
    each(/流年沖日支/g, () => check('沖合日支', steps(dp.zhi, z) === 6, `${year} ${gz} 沒有沖日支${dp.zhi}`), s);
    each(/合日支/g, () => check('沖合日支', has(LIUHE, dp.zhi, z), `${year} ${gz} 沒有合日支${dp.zhi}`), s);
    each(/(紅鸞|天喜)(?:星動|年)/g, (m) => check('紅鸞天喜', mod((m[1] === '紅鸞' ? 3 : 9) - ZHI.indexOf(yp.zhi), 12) === ZHI.indexOf(z), `${year} ${gz} 對年支${yp.zhi}不是${m[1]}`), s);
    each(/(天干|地支)屬([木火土金水])/g, (m) => check('流年五行', WX_OF[m[1] === '天干' ? g : z] === m[2], `${year} ${gz} 寫${m[0]}`), s);
    each(/干支都屬([木火土金水])/g, (m) => check('流年五行', WX_OF[g] === m[1] && WX_OF[z] === m[1], `${year} ${gz} 寫${m[0]}`), s);
    each(/逢天乙貴人/g, () => check('貴人', nobles.has(z) || ([dm, yp.gan].includes('庚') && '寅午'.includes(z)), `${year} ${gz} 不是天乙貴人年（日干${dm}、年干${yp.gan}）`), s);
    each(/文昌年（以([日年])干查）/g, (m) => check('文昌', WENCHANG[m[1] === '日' ? dm : yp.gan] === z, `${year} ${gz} 寫${m[0]}`), s);
    each(/財庫被沖動/g, () => check('沖財庫', [...STORE[WEALTH[WX_OF[dm]]]].some((k) => steps(k, z) === 6), `${year} ${gz} 沒有沖到日主${dm}的財庫`), s);
    each(new RegExp(`流年化([祿權科忌])進(${PALACE.join('|')})宮`, 'g'), (m) => {
      if (!C.ziwei) return check('沒排紫微', false, `${year} 年寫${m[0]}`);
      const star = HUA[g].slice('祿權科忌'.indexOf(m[1]) * 2).slice(0, 2);
      return check('流年四化', C.ziwei.palaceOf(star) === m[2], `${year} ${gz} 化${m[1]}是${star}，在${C.ziwei.palaceOf(star)}宮，寫進${m[2]}宮`);
    }, s);
  }

  // 大運：干支、起訖年、十神
  if (!others) {
    each(/([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])大運(?:\s*(\d{4})–(\d{4}))?|(?:「(\S\S)」)?大運\s*「?([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])/g, (m) => {
      const gz = m[1] || m[5];
      const step = C.bazi.yun ? C.bazi.yun.list.find((x) => x.ganzhi === gz) : null;
      check('大運', !!step && (!m[2] || `${step.startYear}–${step.endYear}` === `${m[2]}–${m[3]}`), `寫${m[0]}，命盤${step ? `是 ${step.startYear}–${step.endYear}` : '沒有這一步'}`);
      if (m[4]) check('大運十神', m[4] === tenGod(dm, gz[0]), `寫${m[0]}，是${tenGod(dm, gz[0])}`);
    });
    each(/日主(?:是|為)?「?([甲乙丙丁戊己庚辛壬癸])([木火土金水])?/g, (m) => check('日主', m[1] === dm && (!m[2] || m[2] === WX_OF[dm]), `寫${m[0]}，是${dm}${WX_OF[dm]}`));
    each(/(?:主命數(?:是)?|生命靈數)\s*(\d{1,2})(?!\d|\.| 年)/g, (m) => check('主命數', Number(m[1]) === C.lifePath, `寫${m[0]}，是 ${C.lifePath}`));
    each(/貴人在([子丑寅卯辰巳午未申酉戌亥](?:、[子丑寅卯辰巳午未申酉戌亥])*)/g, (m) => { const got = m[1].split('、'); check('貴人', got.length === nobles.size && got.every((x) => nobles.has(x)), `寫${m[0]}，是${[...nobles].join('、')}`); });
    // 行星：命盤上的那一座，或今年、今天天上的那一座；回歸盤的上升是另一張盤，不比
    each(new RegExp(`(?<!回歸盤)(${PLANET})(?:（[^）]*）)?(?:在|落在|還在|是)?(${SIGN.join('|')})座`, 'g'), (m) => check('行星星座', C.signs[m[1]].includes(m[2]), `寫${m[0]}，命盤和今年是${C.signs[m[1]].join('、') || '沒排（沒有出生時間）'}`));
    // 喜忌：「對你有利」的五行要是喜用、「不利」要是忌神
    const xi = [C.ys.primary, C.ys.secondary].filter(Boolean);
    each(/((?:天干|地支)屬[木火土金水](?:、(?:天干|地支)屬[木火土金水])?|干支都屬[木火土金水])（對[^（）]{1,6}(有利|不利)）/g, (m) => each(/屬([木火土金水])/g, (w) => check('喜忌', (m[2] === '有利' ? xi : C.ys.avoid).includes(w[1]), `寫${m[0]}，喜用${xi.join('、')}、忌${C.ys.avoid.join('、')}`), m[1]));
    each(/喜用(?:（[^）]*）)?(?:五行)?是「([木火土金水])」/g, (m) => check('喜忌', xi.includes(m[1]), `寫${m[0]}，喜用${xi.join('、')}`));
    const wx = C.bazi.wuxing.withHidden;
    each(/「([木火土金水])」(?:是\S{1,4}八字裡)?最(少|多)(?:的五行)?（([\d.]+)/g, (m) => check('五行多寡', wx[m[1]] === Number(m[3]) && wx[m[1]] === Math[m[2] === '少' ? 'min' : 'max'](...Object.values(wx)), `寫${m[0]}，是 ${JSON.stringify(wx)}`));
    if (!years) each(/流年數(?:（[^）]*）)?(?:今年)?是?\s*(\d)(?!\d)/g, (m) => check('流年數', C.personalYears.includes(Number(m[1])), `寫${m[0]}，今年和明年是 ${C.personalYears.join('、')}`));
    if (C.bloodType) each(/血型\s*(AB|A|B|O)\s*型/g, (m) => check('血型', m[1] === C.bloodType, `寫${m[0]}，填的是 ${C.bloodType}`));
  }

  // 紫微：宮裡真的有這顆主星；借對宮時看對宮，而且這一宮真的是空的
  each(new RegExp(`(${PALACE.join('|')})宮(（[^）]{0,60}）)?(沒有主星，借對宮的|借對宮|坐的是|主星是|有)?((?:${MAJOR})(?:[、和](?:${MAJOR}))*)`, 'g'), (m) => {
    if (m[4] === '紫微' && !m[3]) return; // 「財帛宮紫微」分不出是星還是系統名
    if (!C.ziwei) { check('沒排紫微', false, `寫${m[0]}`); return; }
    const borrow = /借對宮/.test(`${m[2] || ''}${m[3] || ''}`);
    const from = borrow ? PALACE[(PALACE.indexOf(m[1]) + 6) % 12] : m[1];
    const stars = C.ziwei.stars(from);
    for (const star of m[4].split(/[、和]/)) check('宮裡的星', stars.includes(star), `寫${m[0]}，${from}宮是${stars.join('、') || '空的'}`);
    if (borrow) check('借對宮', C.ziwei.stars(m[1]).length === 0, `寫${m[0]}，${m[1]}宮自己有${C.ziwei.stars(m[1]).join('、')}`);
  });
  each(new RegExp(`(${PALACE.join('|')})宮?大限（虛歲 (\\d+–\\d+) 歲）`, 'g'), (m) => check(C.ziwei ? '大限' : '沒排紫微', !!C.ziwei && C.ziwei.decadal(m[1]) === m[2], `寫${m[0]}，命盤是 ${C.ziwei ? C.ziwei.decadal(m[1]) : '沒排'}`));
  return { n: Object.values(kinds).reduce((a, b) => a + b, 0), kinds, bad };
}
