// 「一張圖看完」（綜合解讀的圖卡）要寫什麼：把 App 已經算好的結論收成一份資料，畫圖在 ui/overview-poster.js。純函式，可在 Node 測試。
//
// 為什麼分成兩張（2026-12-27 使用者給的範例是一張 1024×1536 塞二十幾塊）：
// ・在手機上整張看時，那種圖的字只剩 7pt 左右，每一塊都要放大；
// ・十二宮的星和四柱反推得出生日時辰，傳出去等於把生日給別人。
// 所以第一張「重點」只寫老師說的結果；第二張「命盤」是依據，生日時辰寫在那一張，匿名時不附。
//
// 只整理、不另外判斷：每一句都拿既有的函式（synthesis、lifeline、topics、daily、fengshui、name-master），圖上和頁面上才是同一個答案。
// 範例圖上的「事業 92 分、感情 78 分」沒有算法，這裡不做那種分數。
// tone：2 順、1 偏順／旺、0 平、-1 偏守／守、-2 守。

import { ADULT, lifeAt, OLD_AGE, SCHOOL_AGE, yearAge, yearsAge, withTot, isKid } from './age.js';
import { solarToLunar } from './calendar.js';
import { luckyItems } from './daily.js';
import { gapOverview } from './data-gap.js';
import { formatDate, pad2 } from './date.js';
import { personalDirections } from './fengshui.js';
import { bestOf, inOrder, worstOf } from './levels.js';
import { buildLifeline } from './lifeline.js';
import { levelText } from './lifeline-texts.js';
import { nameMaster } from './name-master.js';
import { personOf, tianyiOf } from './people-need.js';
import { palaceShort } from './reading-texts.js';
import { buildTopic } from './topics.js';
import { HELPER_LIFE, PAPERS_CARE, kidTopic } from './topics-texts.js';
import { decadalNow } from './ziwei-pattern.js';
import { FOCUS_ORDER, focusWords } from './warning-focus.js';
import { youTo } from './you-name.js';
import { SIGNS } from './zodiac.js';

const LEVEL_TONE = { 順: 2, 偏順: 1, 平: 0, 偏守: -1, 守: -2 };
const SPAN = 10;

// 財運、感情…那一塊看哪幾題、怎麼叫：孩子看讀書（財運是長大以後的事，放最後並寫明），長輩把健康放最前面；
// 學齡前還沒有讀書，叫「學習」（未來 10 年表會排到上小學以後，這個字兩段都說得通）
const AREAS = withTot({
  work: [['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['health', '健康']],
  tot: [['study', '學習'], ['helpers', '貴人'], ['health', '健康'], ['money', '財運']],
  young: [['study', '讀書'], ['helpers', '貴人'], ['health', '健康'], ['money', '財運']],
  old: [['health', '健康'], ['money', '財運'], ['love', '感情'], ['helpers', '貴人']],
});
// 未來 10 年表的列。孩子的財運、感情、置產從 18 歲起才排（topics.js 的 grownYears），和表上的年份對不起來，不列
const ROWS = withTot({
  work: [['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['home', '置產'], ['study', '考試'], ['health', '健康']],
  tot: [['study', '學習'], ['helpers', '貴人'], ['health', '健康']],
  young: [['study', '讀書'], ['helpers', '貴人'], ['health', '健康']],
  old: [['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['home', '居家'], ['study', '學習'], ['health', '健康']],
});

/** 等級已經用大字寫在旁邊：說明開頭重複同一個詞的拿掉（「偏順：大方向不錯…」） */
const afterLevel = (text, level) => (text.startsWith(`${level}：`) ? text.slice(level.length + 1) : text);

// 同一件事只有一個名字、一個做法：綜合解讀的主題（synthesis-texts.js 的 THEMES 與孩子版）、各章點名的年份，
// 都歸到人生時間軸「這一年要注意」的那一項（warning-focus.js 的 topic）。沒列的主題（子女、表達…）照原字寫
const THEME_TOPIC = { 錢: 'money', 財物: 'money', 身體: 'health', 感情: 'love', 交友: 'people', 人際: 'people', 家庭: 'family', 變動: 'change', 工作: 'career', 課業: 'career', 學新東西: 'career', 東西和壓歲錢: 'money', 和家人的親近: 'love', 和玩伴相處: 'people' };
const CARE_TOPIC = { money: 'money', love: 'love', health: 'health', home: 'family', helpers: 'people', study: 'papers' };
// 旺的那一邊：考試旺只有孩子和「學業與同學」是同一件，大人的「工作」是另一件；置產旺和「生活變動」不算同一件（買房、搬家本來就是變動）
const goodTopic = (id, life) => (id === 'study' ? (isKid(life) ? 'career' : '') : CARE_TOPIC[id]);
// 人際要防、文書要多檢查：人生時間軸沒有這兩項，名稱在這裡，做法用貴人、考試那兩章的原句
const CARE_ORDER = [...FOCUS_ORDER, 'people', 'papers'];
const CARE_LABEL = withTot({
  work: { people: '人際', papers: '文件合約' },
  tot: { people: '和玩伴相處', papers: '表格資料' },
  young: { people: '交友', papers: '報名資料' },
  old: { people: '人際', papers: '文件合約' },
});
function careWords(topic, life) {
  const so = { people: HELPER_LIFE.careSo[life], papers: isKid(life) ? kidTopic(life).study.care : PAPERS_CARE }[topic];
  return so ? { label: CARE_LABEL[life][topic], advice: so.replace('這幾年', '') } : focusWords(topic, life);
}
// 同一年、同一件事又旺又要留意（八字看錢進來、神煞看錢出去）：兩邊都寫，留意那邊補一句怎麼並存。
// 只寫留意（2026-12-27 的做法），那一章點名的好年份就從這裡不見了；兩邊都寫又不講，像兩個答案打架。
// 句子要短：今年、明年兩格各只有半張圖寬，同一格可能有兩三件要補
const BOTH = {
  money: (life) => (life === 'tot' ? '收得多，花得也快' : '進得來，也出得快'),
  // 孩子的感情算在交友（people），只有學齡前（和家人親不親）和大人會走到這一句
  love: (life) => (life === 'tot' ? '有人疼，也比較黏人' : '緣分旺，摩擦也多'),
  people: (life) => ({ tot: '有人疼，玩的時候多看著', young: '有人幫，朋友要挑' })[life] || '有人幫，也有人要防',
  career: (life) => ({ tot: '學東西順，和玩伴相處多留意', young: '讀書順，和同學相處多留意', work: '有機會，變動也多', old: '有新的事，變動也多' })[life],
  // 置產章說宜買房、搬家，「家人與住所」的做法是搬家先評估好再動。72 位虛構人物有 47 位的 10 年表會碰到（720 列裡 65 列）
  home: () => '可以搬家，先評估好',
};
// 綜合解讀的主題在「機會」的叫法；沒列的照原字
const THEME_NAME = { 錢: '財運', 財物: '零用錢', 身體: '健康', 課業: '讀書', 學新東西: '學習', '聽故事、認東西': '學習' };
const themeLabel = (t, life) => (t === '工作' ? focusWords('career', life).label : THEME_NAME[t] || t);

/**
 * 那一年要留意的事，同一件只算一次：綜合解讀好幾家都指到的（只有今年）、人生時間軸「這一年要注意」、各章點名要守的。
 * 三邊看的東西不同（各章看流年的十神和紫微四化，時間軸看太歲和神煞），少列一邊就和那一章對不起來：
 * 2026-12-28 看樣張才發現財運章寫「守財：2030（40 歲）」、10 年那一張 2030 沒寫；81 位虛構人物的財運守年 111 次有 95 次沒寫。
 * must：今年、明年那兩格放不下時也一定要列的——好幾家都指到的、出門安全（切掉就整張圖都看不到）、各章點名的（旁邊的表上就標著「守」）
 */
function careOf(y, { cal, brief, picks }) {
  const focus = y.focus.map((f) => f.topic);
  const must = new Set([
    ...(y.year === cal ? brief.care.map((t) => THEME_TOPIC[t] || t) : []),
    ...focus.filter((t) => t === FOCUS_ORDER[0]),
    ...picks.filter((p) => p.care.has(y.year)).map((p) => CARE_TOPIC[p.id]),
  ]);
  return [...new Set([...must, ...focus])].map((topic) => ({ topic, must: must.has(topic), ...(CARE_ORDER.includes(topic) ? careWords(topic, y.life) : { label: topic, advice: '' }) }));
}

/**
 * 一年：等級、機會、留意。機會是各章點名旺的，今年（cal）再加上好幾家都指到的（synthesis 的 brief），都列；
 * 留意先列一定要列的，其他的補到 max 件
 */
function yearView(y, view, max) {
  const care = careOf(y, view);
  const watch = new Set(care.map((c) => c.topic));
  const good = [
    ...view.picks.filter((p) => p.good.has(y.year)).map((p) => ({ label: p.label, topic: goodTopic(p.id, y.life), both: BOTH[p.id === 'home' ? 'home' : goodTopic(p.id, y.life)] })),
    ...(y.year === view.cal ? view.brief.chance.map((t) => ({ label: themeLabel(t, y.life), topic: THEME_TOPIC[t], both: BOTH[THEME_TOPIC[t]] })) : []),
    // 沒有話可以講怎麼並存的（今年家裡有喜事、又要留意家人）只寫留意
  ].filter((g) => !watch.has(g.topic) || g.both);
  const rising = new Map(good.map((g) => [g.topic, g.both]));
  return {
    label: yearAge(y.year, view.birthYear, ' 年'),
    level: y.level,
    tone: LEVEL_TONE[y.level],
    chance: [...new Set(good.map((g) => g.label))].join('、'),
    care: care.filter((c, i) => c.must || i < max).map((c) => (rising.has(c.topic) ? `${c.label}（${rising.get(c.topic)(y.life)}）` : c.label)).join('、'),
  };
}

const adviceOf = (y) => levelText(y.level, y.life, y.flat);

/** 今年、明年各一格：再加一句怎麼走 */
function yearCards(line, view) {
  const pair = [view.cal, view.cal + 1].map((year) => line.years.find((r) => r.year === year));
  return pair.map((y, i) => ({
    ...yearView(y, view, 3),
    // 兩格左右並排，同一個等級會寫一模一樣的話：第二格改講跟今年一樣
    text: i && adviceOf(pair[0]) === adviceOf(y) ? `跟 ${view.cal} 年一樣的走法。` : afterLevel(adviceOf(y), y.level),
  }));
}

/** 十年，一年一列：同一個等級的走法只寫第一次；後面那幾年要是沒有旺的事、也沒有要留意的事，寫跟哪一年一樣，不留空列 */
function yearRows(at, view) {
  const first = new Map();
  return at.map((y) => {
    const advice = adviceOf(y);
    const row = yearView(y, view, Infinity);
    const same = first.get(advice);
    if (!same) first.set(advice, y.year);
    return { ...row, text: !same ? afterLevel(advice, y.level) : row.chance || row.care ? '' : `跟 ${same} 年一樣的走法。` };
  });
}

// 做法是下一段年紀的講法時，那一段從幾歲起（最小的那一段一定是現在，不會標到）
const FROM_AGE = { young: SCHOOL_AGE, work: ADULT, old: OLD_AGE };

// 第二種做法只留沒講過的小句：五十幾歲的人十年裡跨過 60 歲，七件事各印兩種，一半的字一模一樣，看起來像排錯
const newOnly = (text, told) => {
  const has = new Set(told.flatMap((g) => g.full.split(/[；，。]/)));
  return `${text.slice(0, -1).split('；').map((part) => part.split('，').filter((x) => !has.has(x)).join('，')).filter(Boolean).join('；')}。`;
};

/**
 * 10 年裡要留意的事各怎麼做：同一件事只寫一次，不用每一年重複。
 * 十年裡跨過 6 歲、18 歲或 60 歲、做法跟著換的人（孩子的「零用錢」長大後是「錢財」），第二種標從幾歲起、只寫不一樣的。
 * 第一次輪到那件事時已經是下一段年紀的也要標：以前只看是不是第二種，五個月大的孩子（虛構）寫「上下學、過馬路多留意」
 * 「功課和同學相處容易有變動」，看不出是上小學以後的事（2027-01-02）
 */
function guardList(at, view) {
  const seen = new Map();
  for (const y of at) for (const c of careOf(y, view)) {
    const list = seen.get(c.topic) || [];
    if (!list.some((g) => g.full === c.advice)) list.push({ label: `${c.label}${y.life === at[0].life ? '' : `（${FROM_AGE[y.life]} 歲起）`}`, text: newOnly(c.advice, list), full: c.advice });
    seen.set(c.topic, list);
  }
  // 今年另外加的主題（子女、表達…）沒有共用的做法，不列
  return CARE_ORDER.flatMap((t) => (seen.get(t) || []).map(({ label, text }) => ({ label, text })));
}

// 表怎麼讀。整體看的是那一年的壓力大小，每件事看的是那件事的時機，兩邊常常不同方向（150 位隨機生日量過：
// 整體最要守的年份有六成同時有別的事旺）：不寫清楚就像兩個答案打架
const TABLE_NOTE = '整體看大方向；每件事只標最明顯的幾年：旺的可以多做，守的保守一點，顧的多照顧身體。整體要守的年份，只推旺的那件事。';

/**
 * 未來 10 年：一件事一列、一年一格。整體那一列和人生時間軸同一個等級；每件事只標專題頁標題句點名的年份（years.good 最多三年、
 * years.care 最多兩年），不是逐年看裡達標的全部：健康十年平均有 5.6 年達標、考試 4.1 年，一半都標起來就分不出哪一年要緊。
 * 年份從專題的第一年排起：今年的流年剩不到三個月時是明年（topics.js 的 topicContext），那幾題今年已經來不及排，列出來只會空一格
 */
function decadeTable(line, picks, rows, years, birthYear) {
  const at = years.map((year) => line.years.find((r) => r.year === year));
  const overall = { id: '', label: '整體', cells: at.map((y) => ({ tone: LEVEL_TONE[y.level], text: y.level })) };
  const body = rows.map(([id, label]) => {
    const { good, care } = picks.find((p) => p.id === id);
    // 健康只有「多照顧」沒有「旺」（topics.js 的 healthTopic 只排要小心的年份）：寫「顧」，不寫「守」
    const bad = { tone: -1, text: id === 'health' ? '顧' : '守' };
    return { id, label, cells: years.map((year) => (good.has(year) ? { tone: 1, text: '旺' } : care.has(year) ? bad : { tone: 0, text: '' })) };
  });
  // 表看得出每一年，結論還是用一句話講。只列同一個等級的年份：偏順的那一年不能寫成「最順」
  const top = (list, words) => {
    const same = list.filter((y) => y.level === list[0].level);
    return list.length ? { word: words[list[0].level], years: yearsAge(inOrder(same, at).map((y) => y.year), birthYear) } : null;
  };
  return {
    years: years.map((year) => ({ year, age: year - birthYear })),
    rows: [overall, ...body],
    note: TABLE_NOTE,
    best: top(bestOf(at, 2), { 順: '最順', 偏順: '比較順' }),
    worst: top(worstOf(at, 2), { 守: '最要守', 偏守: '比較要守' }),
  };
}

/** 幸運：顏色、數字照需要的五行（daily.js），貴人生肖照天乙貴人，吉方是生氣方（要有性別） */
function luckyList(bazi, birth, gender, today) {
  const items = luckyItems({ date: today, bazi });
  const dirs = personalDirections(birth, gender);
  return [
    items.color ? { label: '幸運色', value: items.color.name, colors: items.color.name.split('、') } : null,
    items.numbers ? { label: '幸運數字', value: items.numbers.join('、') } : null,
    { label: '貴人生肖', value: tianyiOf(personOf(bazi)).animals.join('、') },
    dirs ? { label: '吉方', value: dirs.stars[0].dir } : null,
  ].filter(Boolean);
}

/** 斷語開頭的「王小明是」「你的」拿掉：圖的標題已經寫了是誰，每一列都從名字開始，手機上每一列要多佔一行 */
const bare = (text, who) => (text.startsWith(who) ? text.slice(who.length).replace(/^[的是]/, '') : text);

/** 孩子的財運是長大以後的事，前面寫明；學齡前的斷語自己就寫了「長大後」（topics-texts.js），再加一次就變成一句講兩遍 */
const grownUp = (id, life, text) => (id === 'money' && isKid(life) && !text.includes('長大後') ? `長大後：${text}` : text);

const signName = (i) => SIGNS[i].name;
/** 太陽星座：沒有出生時間、那天又換座時兩個都寫，不替他挑一個 */
const sunText = (natal) => (natal.sun.certain ? signName(natal.sun.sign) : natal.sun.options.map(signName).join('或'));

/**
 * 看別人時整份資料的「你」換成名字（整本報告 core/report.js 也用）。頁面上由 ui/you-watch.js 統一換，圖不經過畫面層；
 * 一次換整份，以後新加的欄位、新寫的句子才不會漏
 */
export const nameIn = (o, who) => (typeof o === 'string' ? youTo(o, who)
  : Array.isArray(o) ? o.map((x) => nameIn(x, who))
    : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, nameIn(v, who)])) : o);

/** 第二張「命盤」：依據。生日時辰、四柱、十二宮、姓名都在這裡，勾匿名時整張不附 */
function chartOf({ input, prof, life, today }) {
  const { bazi, ziwei, natal, name } = prof;
  const { date, time } = input;
  const clock = time ? `${pad2(time.h)}:${pad2(time.mi)}` : '沒填出生時間';
  const sky = [`太陽${sunText(natal)}`];
  if (natal.moon && natal.moon.certain) sky.push(`月亮${signName(natal.moon.sign)}`);
  if (natal.angles) sky.push(`上升${signName(Math.floor(natal.angles.ASC / 30))}`);
  const now = ziwei ? decadalNow(ziwei) : null;
  const l = solarToLunar(date);
  const { alt } = bazi.zodiac;
  return {
    born: `${formatDate(date, 'ad')} ${clock}${input.timeGuess ? '（推測）' : ''}`,
    // 平常寫「庚午年（馬）」；立春到過年之間出生的人，括號裡的是農曆年的生肖，和印章上的會打架，改寫另一種算法是什麼
    lunar: `農曆${alt ? `${l.yearGanZhi}年${l.monthName}${l.dayName}・${alt}` : l.text}`,
    sky: sky.join('・'),
    pillars: ['年', '月', '日', '時'].map((label, i) => {
      const p = bazi.pillars[i];
      return p ? { label, gan: p.gan, zhi: p.zhi, ganWx: p.ganWx, zhiWx: p.zhiWx } : { label, gan: '', zhi: '', ganWx: '', zhiWx: '' };
    }),
    dayMaster: `${bazi.dayMaster.gan}${bazi.dayMaster.wx}`,
    // 含地支裡藏的五行：健康那一塊講「最少」的就是這個數字，只數字面上的八個字會對不起來
    wuxing: Object.entries(bazi.wuxing.withHidden).map(([wx, n]) => ({ wx, n })),
    bureau: ziwei ? ziwei.fiveElementsClass : '',
    palaces: ziwei ? ziwei.palaces.map((x) => ({
      name: x.name,
      short: x.name === '命宮' ? '自己' : palaceShort(x.name, life),
      gz: `${x.stem}${x.branch}`,
      row: x.grid[0],
      col: x.grid[1],
      body: x.isBody,
      now: !!now && now.index === x.index,
      ages: `${x.decadal[0]}–${x.decadal[1]}`,
      major: x.major.map((s) => ({ name: s.name, mark: s.mutagen ? s.mutagen.slice(1) : '' })),
      minor: x.minor.map((s) => ({ name: s.name, mark: s.mutagen ? s.mutagen.slice(1) : '' })),
    })) : null,
    naming: name && name.ok ? namingOf(name, { birthYear: date.y, year: today.y, noHour: !time }) : null,
  };
}

// 五格各管什麼（name-texts.js 的 GRID_TEXT 的短版，格子裡放得下）
const GRID_SHORT = { 天格: '祖先長輩', 人格: '自己', 地格: '36 歲前', 外格: '人際', 總格: '36 歲後' };
function namingOf(r, { birthYear, year, noHour }) {
  const m = nameMaster(r, { birthYear, year, noHour });
  return {
    chars: [...r.surname, ...r.given].map((c) => ({ char: c.char, strokes: c.strokes })),
    grids: Object.entries(r.grids).map(([key, g]) => ({ key, short: GRID_SHORT[key], value: g.value, wx: g.element, grade: g.gradeText, tone: g.grade === 'good' ? 1 : g.grade === 'bad' ? -1 : 0 })),
    sancai: { wx: [...r.sancai.elements], grade: r.sancai.gradeText },
    score: r.score,
    verdict: m.verdict,
    advice: m.points[0].claim,
  };
}

/**
 * @param {object} o
 * @param {{name:string, self?:boolean, gender?:string}} o.p 被看的人
 * @param {{date:{y,m,d}, time?:object|null, timeGuess?:object}} o.input 出生資料
 * @param {{today:{y,m,d}, mayaCount?:string}} o.opts
 * @param {object} o.prof views/profile.js 的 loadProfile（八字、紫微、星盤、姓名）
 * @param {object} o.C views/profile.js 的 topicsOf（人生專題同一份資料）
 * @param {(name:string)=>object} o.synOf 用這個名字講的綜合解讀（synthesize）：和老師卡同一套參數，圖上才不會另外算出一個答案
 * @param {boolean} [o.anon] 匿名：不寫名字（照「你」重寫一份）、不附命盤。不用 privacy.js 事後遮字：
 *   「帶機會給王小明的人是最大的助力」遮完是「帶機會給人是最大的助力」，意思變了
 * @returns {object|null} ui/overview-poster.js 畫圖用的資料；排不出八字回傳 null
 */
export function buildOverview({ p, input, opts, prof, C, synOf, anon = false }) {
  const { bazi, ziwei, natal } = prof;
  if (!bazi || !natal || !natal.ok) return null;
  const { today } = opts;
  const { date } = input;
  // 看自己用「你」、看別人用名字，和頁面上一樣
  const who = anon || p.self ? '你' : p.name;
  const syn = synOf(who);
  const life = lifeAt(date.y, today.y);
  const { brief } = syn;
  const years = C.years.slice(0, SPAN);
  const from = Math.min(today.y, years[0]);
  const line = buildLifeline({ bazi, ziwei, natal, birth: date, today, gender: p.gender || '', mayaCount: opts.mayaCount, from, years: years[SPAN - 1] - from + 1 });
  // 孩子的財運不在表上（從 18 歲起才排），滿 18 歲的那幾年一樣要列
  const asked = new Map([...AREAS[life], ...ROWS[life]]);
  const topics = Object.fromEntries([...asked.keys()].map((id) => [id, buildTopic(id, C, { name: who })]));
  // 每一章點名的年份：表、今年明年兩格、十年一列都從這一份拿，不另外重排。年底時表從明年排起、健康照列今年（topics.js 的 nowCtx），
  // 為了表上湊滿兩年而重排過一次（-87），健康章點名 2026、2032，表上標的卻是另外兩年
  const picks = [...asked].map(([id, label]) => ({ id, label, ...Object.fromEntries(['good', 'care'].map((k) => [k, new Set(topics[id].years[k].map((y) => y.year))])) }));
  const table = decadeTable(line, picks, ROWS[life], years, date.y);
  const view = { cal: today.y, birthYear: date.y, brief, picks };
  const decade = years.map((year) => line.years.find((r) => r.year === year));
  return nameIn({
    title: anon ? '命盤重點' : `${p.name}的命盤重點`,
    // 朱砂印寫生肖
    seal: bazi.zodiac.name,
    // 匿名時不寫五行和生命靈數：生肖加歲數知道哪一年、星座知道哪個月，再加這兩樣，那個月只剩一兩天對得上。
    // 生肖的另一種算法也只有寫名字的那一張才註明：寫了等於說生日在立春和過年中間那兩三個星期
    tags: [`屬${bazi.zodiac.name}${!anon && bazi.zodiac.alt ? `（${bazi.zodiac.alt}）` : ''}`, sunText(natal), ...(anon ? [] : [`五行屬${bazi.dayMaster.wx}`, `生命靈數 ${C.lifePath}`])],
    traits: brief.traits,
    // 沒有兩家同斷的特質時沒有「宜做…」「最大的功課」可講，照老師卡的斷語寫
    traitText: brief.traits.length ? '' : syn.verdict,
    fit: brief.fit && `${brief.fit}。`,
    // 學齡前不寫「功課」：那是要孩子自己做的事，十個月大的孩子用不上（和瑪雅老師卡「最要大人陪的是…」同一個叫法）
    lessonWord: life === 'tot' ? '最要大人陪的' : '最大的功課',
    lesson: brief.lesson,
    fix: brief.fix,
    years: yearCards(line, view),
    areas: AREAS[life].map(([id, label]) => ({ label, text: grownUp(id, life, bare(topics[id].verdict, who)) })),
    table,
    // 整本報告（report.js）才印：一年一列，再接要留意的事各怎麼做。圖卡只有今年、明年兩格，寫不下十年
    decade: yearRows(decade, view),
    guard: guardList(decade, view),
    lucky: luckyList(bazi, date, p.gender, today),
    closing: syn.closing,
    gap: gapOverview({ noHour: !input.time, noGender: !p.gender, guess: !!input.timeGuess }),
    footer: `星命玄境・${today.y}/${today.m}/${today.d} 排的・僅供娛樂參考`,
    chart: anon ? null : { title: `${p.name}的命盤`, ...chartOf({ input, prof, life, today }) },
  }, who);
}
