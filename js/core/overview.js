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

import { lifeAt, yearAge, yearsAge } from './age.js';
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
import { decadalNow } from './ziwei-pattern.js';
import { youTo } from './you-name.js';
import { SIGNS } from './zodiac.js';

const LEVEL_TONE = { 順: 2, 偏順: 1, 平: 0, 偏守: -1, 守: -2 };
const SPAN = 10;

// 財運、感情…那一塊看哪幾題、怎麼叫：孩子看讀書（財運是長大以後的事，放最後並寫明），長輩把健康放最前面
const AREAS = {
  work: [['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['health', '健康']],
  young: [['study', '讀書'], ['helpers', '貴人'], ['health', '健康'], ['money', '財運']],
  old: [['health', '健康'], ['money', '財運'], ['love', '感情'], ['helpers', '貴人']],
};
// 未來 10 年表的列。孩子的財運、感情、置產從 18 歲起才排（topics.js 的 grownYears），和表上的年份對不起來，不列
const ROWS = {
  work: [['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['home', '置產'], ['study', '考試'], ['health', '健康']],
  young: [['study', '讀書'], ['helpers', '貴人'], ['health', '健康']],
  old: [['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['home', '居家'], ['study', '學習'], ['health', '健康']],
};

/** 等級已經用大字寫在旁邊：說明開頭重複同一個詞的拿掉（「偏順：大方向不錯…」） */
const afterLevel = (text, level) => (text.startsWith(`${level}：`) ? text.slice(level.length + 1) : text);

// 綜合解讀的主題（synthesis-texts.js 的 THEMES 與孩子版）→ 圖上的叫法；沒列的照原字
const THEME_NAME = { 錢: '財運', 財物: '零用錢', 身體: '健康', 課業: '讀書' };
// 這個主題和時間軸「要注意」的哪一項是同一件事（warning-focus.js 的 topic）：那一項已經列了就不寫兩次
const THEME_FOCUS = { 錢: 'money', 財物: 'money', 身體: 'health', 感情: 'love', 交友: 'love', 家庭: 'family', 變動: 'change', 工作: 'career', 課業: 'career' };
// 同一格不能一邊叫人把握、一邊叫人留意同一件事：這一題旺、但那一年這一項要注意時，只寫留意（表上照樣看得到旺）
const TOPIC_FOCUS = { money: ['money'], love: ['love'], home: ['family', 'change'], study: ['career'] };

/** 今年、明年各一格：等級、怎麼走、機會、留意。機會是 10 年表那一年旺的事，今年再加上好幾家都指到的（synthesis 的 brief） */
function yearCards(line, cal, birthYear, brief, table) {
  const adviceOf = (y) => levelText(y.level, y.life, y.flat);
  const pair = [cal, cal + 1].map((year) => line.years.find((r) => r.year === year));
  return pair.map((y, i) => {
    const watch = new Set(y.focus.map((f) => f.topic));
    const col = table.years.findIndex((r) => r.year === y.year);
    const hot = col < 0 ? [] : table.rows.filter((r) => r.id && r.cells[col].tone > 0 && !(TOPIC_FOCUS[r.id] || []).some((t) => watch.has(t)));
    const chance = [...(i ? [] : brief.chance.map((t) => THEME_NAME[t] || t)), ...hot.map((r) => r.label)];
    const care = [...(i ? [] : brief.care.filter((t) => !watch.has(THEME_FOCUS[t])).map((t) => THEME_NAME[t] || t)), ...y.focus.map((f) => f.label)];
    return {
      label: yearAge(y.year, birthYear, ' 年'),
      level: y.level,
      tone: LEVEL_TONE[y.level],
      // 兩格左右並排，同一個等級會寫一模一樣的話：第二格改講跟今年一樣
      text: i && adviceOf(pair[0]) === adviceOf(y) ? `跟 ${cal} 年一樣的走法。` : afterLevel(adviceOf(y), y.level),
      chance: [...new Set(chance)].slice(0, 3).join('、'),
      care: care.slice(0, 3).join('、'),
    };
  });
}

// 表怎麼讀。整體看的是那一年的壓力大小，每件事看的是那件事的時機，兩邊常常不同方向（150 位隨機生日量過：
// 整體最要守的年份有六成同時有別的事旺）：不寫清楚就像兩個答案打架
const TABLE_NOTE = '整體看大方向；每件事只標最明顯的幾年：旺的可以多做，守的保守一點，顧的多照顧身體。整體要守的年份，只推旺的那件事。';

/**
 * 未來 10 年：一件事一列、一年一格。整體那一列和人生時間軸同一個等級；每件事只標專題頁標題句點名的年份（years.good 最多三年、
 * years.care 最多兩年），不是逐年看裡達標的全部：健康十年平均有 5.6 年達標、考試 4.1 年，一半都標起來就分不出哪一年要緊。
 * 年份從專題的第一年排起：今年的流年剩不到三個月時是明年（topics.js 的 topicContext），那幾題今年已經來不及排，列出來只會空一格
 */
function decadeTable(line, topics, rows, years, birthYear) {
  const at = years.map((year) => line.years.find((r) => r.year === year));
  const overall = { id: '', label: '整體', cells: at.map((y) => ({ tone: LEVEL_TONE[y.level], text: y.level })) };
  const body = rows.map(([id, label]) => {
    const [good, care] = ['good', 'care'].map((k) => new Set(topics[id].years[k].map((y) => y.year)));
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

const signName = (i) => SIGNS[i].name;
/** 太陽星座：沒有出生時間、那天又換座時兩個都寫，不替他挑一個 */
const sunText = (natal) => (natal.sun.certain ? signName(natal.sun.sign) : natal.sun.options.map(signName).join('或'));

/**
 * 看別人時整份資料的「你」換成名字。頁面上由 ui/you-watch.js 統一換，圖不經過畫面層；一次換整份，
 * 以後新加的欄位、新寫的句子才不會漏
 */
const nameIn = (o, who) => (typeof o === 'string' ? youTo(o, who)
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
  return {
    born: `${formatDate(date, 'ad')} ${clock}${input.timeGuess ? '（推測）' : ''}`,
    lunar: `農曆${solarToLunar(date).text}`,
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
  // late: false：健康的年份平常照列今年（topics.js 的 nowCtx），表是從明年排起，要排同一段
  const topics = Object.fromEntries([...new Set([...AREAS[life], ...ROWS[life]].map(([id]) => id))].map((id) => [id, buildTopic(id, { ...C, late: false }, { name: who })]));
  const table = decadeTable(line, topics, ROWS[life], years, date.y);
  return nameIn({
    title: anon ? '命盤重點' : `${p.name}的命盤重點`,
    // 朱砂印寫生肖
    seal: bazi.zodiac.name,
    // 匿名時不寫五行和生命靈數：生肖加歲數知道哪一年、星座知道哪個月，再加這兩樣，那個月只剩一兩天對得上
    tags: [`屬${bazi.zodiac.name}`, sunText(natal), ...(anon ? [] : [`五行屬${bazi.dayMaster.wx}`, `生命靈數 ${C.lifePath}`])],
    traits: brief.traits,
    // 沒有兩家同斷的特質時沒有「宜做…」「最大的功課」可講，照老師卡的斷語寫
    traitText: brief.traits.length ? '' : syn.verdict,
    fit: brief.fit && `${brief.fit}。`,
    lesson: brief.lesson,
    fix: brief.fix,
    years: yearCards(line, today.y, date.y, brief, table),
    areas: AREAS[life].map(([id, label]) => ({ label, text: `${id === 'money' && life === 'young' ? '長大後：' : ''}${bare(topics[id].verdict, who)}` })),
    table,
    lucky: luckyList(bazi, date, p.gender, today),
    closing: syn.closing,
    gap: gapOverview({ noHour: !input.time, noGender: !p.gender, guess: !!input.timeGuess }),
    footer: `星命玄境・${today.y}/${today.m}/${today.d} 排的・僅供娛樂參考`,
    chart: anon ? null : { title: `${p.name}的命盤`, ...chartOf({ input, prof, life, today }) },
  }, who);
}
