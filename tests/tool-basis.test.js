// 各工具老師卡的「依據與限制」（V2 第 5 輪 5E，js/core/master-basis.js）：代號都查得到、限制句過老師口吻、
// 照這個人實際用到的東西列；另外把「程式怎麼算」和「限制句怎麼寫」綁在一起：改了算法、這一句沒跟著改就會紅。離線可跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/core/master-basis.js';
import { CITES, citeText, SCHOOLS, basisText } from '../js/core/sources.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { PERIODS, periodDates } from '../js/core/fortune.js';
import { HAND_SCHOOLS } from '../js/core/palm-fields.js';
import { TOPIC_LIST } from '../js/core/topics.js';
import { OVERALL_PARTS } from '../js/core/jobs.js';
import { lifePath } from '../js/core/numerology.js';
import { personalYearNumber } from '../js/core/reading.js';
import { dailyIndex } from '../js/core/daily.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { mayaKin, pairSummary, yearKin } from '../js/core/maya-kin.js';

const EMPTY = { verdict: '', points: [] };
const topic = (id, o, text = '') => B.topicBasis({ id, verdict: text, points: [] }, o);

/** 每一種卡、每一種情形：[說明, 結果] */
const ALL = [
  ['今日', B.dayBasis({ systems: ['星座', '八字', '生命靈數', '農民曆'] })],
  ['今日 沒時間', B.dayBasis({ systems: ['八字', '生命靈數', '農民曆'], noHour: true })],
  ...PERIODS.map((p) => [`時運 ${p.id}`, B.periodBasis(p.id)]),
  ['人生時間軸', B.yearBasis({ natal: true })],
  ['人生時間軸 沒星盤、沒時間', B.yearBasis({ natal: false, noHour: true })],
  ...['default', 'zhongzhou'].flatMap((school) => ['normal', 'exact'].map((yearDivide) => [`紫微 ${school} ${yearDivide}`, B.ziweiBasis({ school, yearDivide })])),
  ...[true, false].map((talent) => [`生命靈數 天賦數 ${talent}`, B.numerologyBasis({ talent })]),
  ...['dreamspell', 'traditional'].map((count) => [`瑪雅印記 ${count}`, B.mayaSelfBasis({ count })]),
  ...[true, false].map((exception) => [`瑪雅密碼 例外 ${exception}`, B.mayaCodeBasis({ exception })]),
  ...['analogColor', 'color', 'guide'].flatMap((main) => [true, false].map((code) => [`瑪雅合盤 ${main} ${code}`, B.mayaPairBasis({ main, code })])),
  ...TOPIC_LIST.flatMap(({ id }) => [
    [`專題 ${id}`, topic(id, { ziwei: 'default', maya: 'dreamspell', quiz: true, gan: ['庚', '甲'] }, '占星和生命靈數都講到')],
    [`專題 ${id} 沒時間`, topic(id, { gan: ['乙', '丁'], noHour: true })],
  ]),
  ['工作 總評', B.workBasis({ verdict: '月薪', points: [] }, { systems: ['八字', '紫微', '占星', '生命靈數', '血型'], quiz: true, rank: true })],
  ['工作 深入', B.workBasis(EMPTY, { systems: ['八字', '占星'] })],
  ['我需要的人', B.peopleBasis({ gan: ['庚', '甲'], noHour: true })],
  ...HAND_SCHOOLS.map(({ id }) => [`掌紋 ${id}`, B.palmBasis({ school: id })]),
  ['配對 快速', B.matchBasis({})],
  ['配對 精準', B.matchBasis({ full: true, bazi: true, untimed: ['林小美'] })],
  ...[true, false].map((kua) => [`開運佈置 命卦 ${kua}`, B.fengshuiBasis({ kua })]),
  ['開運佈置 沒時間', B.fengshuiBasis({ noHour: true })],
  ...[true, false].flatMap((coins) => [true, false].map((chart) => [`解惑 銅錢 ${coins} 命盤 ${chart}`, B.divineBasis({ coins, chart })])),
  ['解惑 命盤沒時間', B.divineBasis({ chart: true, noHour: true })],
];
const limits = (b) => b.limits.join('\n');

test('5E：每一張老師卡都有流派、出處、限制；代號都登記過，換成字之後沒有重複、沒有空的、沒有兩層括號連在一起', () => {
  assert.ok(ALL.length > 45, `要列到每一種情形（${ALL.length}）`);
  for (const [name, b] of ALL) {
    for (const k of b.schools) assert.ok(Object.hasOwn(SCHOOLS, k), `${name}：流派代號 ${k} 沒登記`);
    for (const k of b.cites) assert.ok(Object.hasOwn(CITES, k), `${name}：出處代號 ${k} 沒登記`);
    const t = basisText(b);
    for (const k of ['schools', 'cites', 'limits']) {
      assert.ok(t[k].length > 0, `${name}：沒有${{ schools: '流派', cites: '出處', limits: '限制' }[k]}`);
      assert.equal(new Set(t[k]).size, t[k].length, `${name}：重複 ${t[k].join('｜')}`);
      for (const x of t[k]) {
        assert.ok(typeof x === 'string' && x.length >= 4, `${name}：${x}`);
        assert.doesNotMatch(x, /undefined|null|NaN|）（/, `${name}：${x}`);
      }
    }
  }
});

// 流派 → 它的換年換日登記在哪個系統（js/core/date-rules.js）；空的＝和年份、時刻無關，不用列。
// 新增一個流派沒有寫進來，下面第一條檢查會紅：先想清楚它從哪天換年、幾點換日
const RULE_OF = {
  ziping: 'bazi', fuyi: 'bazi', geju: 'bazi', tiaohou: 'bazi', waige: 'bazi', 'wenchang-folk': 'bazi', hongluan: 'bazi',
  'baihu-classic': 'bazi', 'baihu-almanac': 'bazi', 'folk-taisui': 'taisui',
  'ziwei-default': 'ziwei', 'ziwei-zhongzhou': 'ziwei', 'ziwei-leap-quanshu': 'ziwei',
  western: 'western zodiac transit', 'solar-return': 'transit', numerology: 'numerology', 'maya-dreamspell': 'maya', 'maya-traditional': 'maya',
  astronomy: 'sky', almanac: 'almanac', qimen: 'qimen', meihua: 'meihua cast', liuyao: 'liuyao cast', chenggu: 'chenggu',
  bazhai: 'bazhai', feixing: 'feixing', xuankong: 'house',
  blood: '', tarot: '', wuge: '', 'maya-code': '', holland: '', 'mini-ipip': '', palm: '', kaobian: '',
};
const ruleOf = (k) => RULE_OF[k].split(' ').filter(Boolean);

test('X6：換年換日照這張卡用到的流派列——用到八字、紫微的一定寫從哪天換年、出生算哪一天；沒用到的系統不列；和年份、時刻無關的卡沒有這一行', () => {
  assert.deepEqual(Object.keys(RULE_OF).sort(), Object.keys(SCHOOLS).sort(), '新增或拿掉流派時，換年換日要一起想');
  // 掌紋、瑪雅密碼、瑪雅合盤、只比星座的配對：和年份、時刻無關
  const none = /^(掌紋|瑪雅密碼|瑪雅合盤|配對 快速)/;
  for (const [name, b] of ALL) {
    const lines = basisText(b, {}).dates;
    assert.equal(lines.length === 0, none.test(name), `${name}：${lines.join('；')}`);
    const systems = [...new Set(b.dates.map((c) => c.split('.')[0]))];
    const allowed = new Set(b.schools.flatMap(ruleOf));
    // 今日合成一句；人生時間軸旁邊另外列流年數和流年印記（不計分，所以不在流派裡）
    for (const s of systems) assert.ok(allowed.has(s) || s === 'daily' || (name.startsWith('人生時間軸') && ['numerology', 'maya'].includes(s)), `${name} 沒用到 ${s} 卻列了`);
    // 用到八字、紫微：從哪天換年（今日只看今天，不講換年）；有出生時間才講 23 點後出生算哪一天
    for (const s of ['bazi', 'ziwei']) {
      if (!allowed.has(s)) continue;
      if (!name.startsWith('今日')) assert.ok(b.dates.includes(`${s}.year`), `${name} 沒寫 ${s} 從哪天換年`);
      assert.equal(b.dates.includes(`${s}.birth`), !/沒時間/.test(name) && !b.limits.some((t) => t.startsWith('沒有出生時間：八字')), `${name} ${s} 出生算哪一天`);
    }
    // 解惑：起卦固定 23 點換日，每一種起法都要講（V2 C8）
    if (name.startsWith('解惑')) assert.ok(lines.some((t) => t.startsWith('起卦・23 點後固定算隔天')), name);
    // 有人犯太歲的說法才講生肖從哪天換
    assert.equal(b.dates.includes('taisui.year'), allowed.has('taisui'), `${name} 犯太歲`);
    for (const t of lines) {
      assert.deepEqual(voiceProblems(t), [], `${name}：${t}`);
      assert.doesNotMatch(t, /你|undefined|null|NaN/, `${name}：${t}`);
    }
  }
});

test('5E：限制句照老師口吻——不猜、不講 App 自己、不嚇人；一句說完用句號；不寫「你」（工作、我需要的人看別人時不會換成名字）', () => {
  for (const [name, b] of ALL) {
    for (const x of b.limits) {
      assert.deepEqual(voiceProblems(x), [], `${name}：${x}`);
      assert.match(x, /。$/, `${name}：${x}`);
      assert.doesNotMatch(x, /你/, `${name}：${x}`);
      assert.ok(x.length <= 90, `${name}：${x.length} 字，太長：${x}`);
    }
  }
});

test('5E：照這個人實際用到的列——沒排紫微、沒填血型、沒做測驗、沒有出生時間、沒填性別的，不列沒用到的，並說少了什麼', () => {
  const noHour = '沒有出生時間：八字只看年、月、日三柱。';
  for (const make of [(o) => B.dayBasis({ systems: ['八字'], ...o }), B.yearBasis, B.peopleBasis, (o) => topic('home', o)]) {
    assert.ok(make({ noHour: true }).limits.includes(noHour));
    assert.ok(!make({ noHour: false }).limits.includes(noHour));
  }
  // 開運佈置、解惑的命盤那一段還用到紫微：沒有時間排不出來，也不講 23 點後出生算哪一天
  const noZiwei = '沒有出生時間：紫微排不出來；八字只看年、月、日三柱。';
  for (const make of [B.fengshuiBasis, (o) => B.divineBasis({ chart: true, ...o })]) {
    assert.ok(make({ noHour: true }).limits.includes(noZiwei));
    assert.ok(!make({ noHour: false }).limits.includes(noZiwei));
    assert.ok(!make({ noHour: true }).dates.includes('bazi.birth'));
    assert.ok(make({ noHour: false }).dates.includes('bazi.birth'));
  }
  assert.ok(!B.divineBasis({ noHour: true }).limits.includes(noZiwei), '沒有加命盤那一段就不講');
  // 換星座那天出生、沒填時間：今天的好壞沒有用到星座，就不列西洋占星
  assert.deepEqual(B.dayBasis({ systems: ['八字', '生命靈數', '農民曆'] }).schools, ['fuyi', 'numerology']);
  assert.ok(!B.yearBasis({ natal: false }).schools.includes('western'));
  assert.doesNotMatch(limits(B.yearBasis({ natal: false })), /土星/);
  // 專題：沒有紫微時不列紫微，寫清楚為什麼；占星、生命靈數有講到才列；測驗只有財運用得到
  assert.ok(!topic('home', {}).schools.some((k) => k.startsWith('ziwei')));
  assert.match(limits(topic('home', {})), /紫微要有出生時間和性別才排得出來/);
  assert.doesNotMatch(limits(topic('home', { ziwei: 'default' })), /才排得出來/);
  assert.deepEqual(topic('love', { ziwei: 'zhongzhou' }, '占星（金星在天秤座）').schools, ['fuyi', 'ziwei-zhongzhou', 'western', 'hongluan']);
  assert.ok(topic('money', { quiz: true }).schools.includes('holland'));
  assert.ok(!topic('love', { quiz: true }).schools.includes('holland'));
  // 庚的貴人有兩種說法：日干或年干是庚才需要講
  assert.match(limits(topic('helpers', { gan: ['庚', '甲'] })), /天干是庚的人/);
  assert.doesNotMatch(limits(topic('helpers', { gan: ['乙', '甲'] })), /天干是庚的人/);
  assert.doesNotMatch(limits(topic('money', { gan: ['庚', '甲'] })), /天干是庚的人/);
  assert.match(limits(B.peopleBasis({ gan: ['乙', '庚'] })), /天干是庚的人/);
  // 工作：血型、測驗、薪資有用到才列；長輩的頁面沒有綜合推薦，不講各項佔多少
  const work = B.workBasis(EMPTY, { systems: ['八字'] });
  assert.deepEqual(work.schools, ['geju', 'fuyi']);
  assert.doesNotMatch(limits(work), /血型|測驗|薪資|佔多少/);
  assert.match(limits(B.workBasis({ verdict: '', points: [{ claim: '平均月薪 5 萬' }] }, {})), /薪資是受僱員工的平均/);
  // 配對：只填星座、兩個人都有生日、加上八字，三種寫法不同
  assert.deepEqual(B.matchBasis({}).cites, ['match:星座']);
  assert.deepEqual(B.matchBasis({ full: true }).cites, ['match:合盤']);
  assert.deepEqual(B.matchBasis({ full: true, bazi: true }).cites, ['match:合盤', 'family:生剋']);
  assert.doesNotMatch(limits(B.matchBasis({ untimed: ['林小美'] })), /月亮/, '只比太陽星座時不講月亮');
  assert.match(limits(B.matchBasis({ full: true, untimed: ['林小美'] })), /有人沒有出生時間/);
  assert.doesNotMatch(limits(B.matchBasis({ full: true })), /有人沒有出生時間/);
  // 沒填性別排不出命卦：不列八宅派
  assert.ok(!B.fengshuiBasis({ kua: false }).schools.includes('bazhai'));
  assert.match(limits(B.fengshuiBasis({ kua: false })), /還沒填性別/);
  // 擲銅錢看用神、梅花看體用；沒填生日就不講今年的運勢，有填也寫明不改卦的吉凶（V2 X2）
  assert.ok(!B.divineBasis({ coins: true }).schools.includes('meihua'));
  assert.ok(B.divineBasis({}).schools.includes('meihua'));
  assert.match(limits(B.divineBasis({ coins: true })), /以用神為準/);
  assert.match(limits(B.divineBasis({})), /以體用為準/);
  assert.doesNotMatch(limits(B.divineBasis({})), /今年的運勢/);
  assert.match(limits(B.divineBasis({ chart: true })), /今年的運勢看一整年，只寫成背景，不改卦的吉凶/);
  // 掌紋三種看法各講各的；紫微兩種換年、瑪雅兩種曆法也是
  assert.equal(new Set(HAND_SCHOOLS.map(({ id }) => B.palmBasis({ school: id }).limits[0])).size, HAND_SCHOOLS.length);
  assert.notEqual(limits(B.ziweiBasis({ yearDivide: 'exact' })), limits(B.ziweiBasis({ yearDivide: 'normal' })));
  assert.deepEqual(B.mayaSelfBasis({ count: 'traditional' }).schools, ['maya-traditional']);
  // 每個專題都有自己要先講明的一句，不會六個專題同一段（新增專題忘了寫，這裡會紅）
  assert.equal(new Set(TOPIC_LIST.map(({ id }) => topic(id, { ziwei: 'default', gan: ['庚'] }).limits[0])).size, TOPIC_LIST.length);
});

test('5E：限制句和程式對得上——時運的取樣、大師數、流年換年、2/29、合盤的比例、農民曆不計分、綜合推薦比哪幾項', () => {
  const today = { y: 2026, m: 12, d: 18 };
  // 「一整年看每個月的 1、8、15、22 日」
  const days = [...new Set(periodDates('year', today).map((x) => x.d))];
  assert.ok(limits(B.periodBasis('year')).includes(`每個月的 ${days.join('、')} 日`), `程式取 ${days.join('、')}`);
  // 其他期間每一天都看，不寫取樣
  for (const { id } of PERIODS.filter((x) => x.id !== 'year')) {
    assert.ok(periodDates(id, today).every((x, i, a) => i === 0 || (Date.UTC(x.y, x.m - 1, x.d) - Date.UTC(a[i - 1].y, a[i - 1].m - 1, a[i - 1].d)) === 864e5), id);
    assert.doesNotMatch(limits(B.periodBasis(id)), /每個月的/);
  }
  // 「11、22、33 不另外當大師數看」：1990/8/15 加起來 33，主命數是 6
  assert.deepEqual([lifePath({ y: 1990, m: 8, d: 15 }).total, lifePath({ y: 1990, m: 8, d: 15 }).number], [33, 6]);
  assert.match(limits(B.numerologyBasis()), /11、22、33 不另外當大師數看/);
  // 流年數只看國曆年，和生日到了沒有無關（「換年換日」那一行寫國曆 1 月 1 日，tests/date-rules.test.js 另外對照）
  const birth = { y: 1990, m: 8, d: 15 };
  assert.notEqual(personalYearNumber(birth, 2026), personalYearNumber(birth, 2027));
  assert.equal(personalYearNumber.length, 2, '多了第三個參數（今天是哪一天）就要重寫這句');
  // 「2 月 29 日用 2 月 28 日的印記」，流年印記從生日那天換
  assert.equal(mayaKin({ y: 2024, m: 2, d: 29 }).kin, mayaKin({ y: 2024, m: 2, d: 28 }).kin);
  assert.notEqual(yearKin(birth, { y: 2026, m: 8, d: 14 }).kin, yearKin(birth, { y: 2026, m: 8, d: 15 }).kin);
  // 「大約六成的配對只看顏色」：兩個人的關係只看相差幾號，固定一邊、另一邊走完 260 個就是全部
  let color = 0;
  let n = 0;
  for (let a = 1; a <= 260; a += 13) for (let b = 1; b <= 260; b += 1) { n += 1; if (pairSummary(a, b).main.endsWith('Color')) color += 1; }
  assert.ok(Math.abs(color / n - 0.6) < 0.03, `實際 ${(color / n).toFixed(3)}`);
  assert.match(limits(B.mayaPairBasis({ main: 'analogColor' })), /大約六成/);
  // 「農民曆…不影響今天的好壞」
  const bazi = buildBazi({ date: birth, time: { h: 6, mi: 20 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: '男', today });
  const daily = dailyIndex({ date: today, bazi, signIndex: 4, birth });
  assert.deepEqual(daily.parts.filter((x) => x.delta === null && x.score === undefined).map((x) => x.system), ['農民曆']);
  assert.deepEqual(B.dayBasis({ systems: daily.parts.map((x) => x.system) }).schools, ['western', 'fuyi', 'numerology']);
  // 「生命靈數和瑪雅的流年只列在旁邊，不影響好壞」：換一個生日日期（只差在生命靈數、瑪雅），每一年的分數一樣
  const line = (d) => buildLifeline({ bazi, natal: null, birth: { ...birth, d }, today, gender: '男' }).years.map((y) => y.score);
  assert.deepEqual(line(15), line(16));
  // 綜合推薦比六項：多一項或少一項，「把天賦、興趣…一起比」那句要一起改
  assert.deepEqual(Object.keys(OVERALL_PARTS), ['talent', 'interest', 'personality', 'ready', 'priority', 'future']);
  assert.match(limits(B.workBasis(EMPTY, { rank: true })), /天賦、興趣、性格、準備度、在意的事和 AI 的影響一起比/);
});

test('5E：不是古書的來源（App 自訂規則、現代曆法、測驗、政府統計）不寫「沒有古籍出處」；坊間做法照舊寫、待考證的照舊標', () => {
  assert.equal(citeText('career:薪資'), CITES['career:薪資'].part);
  assert.match(citeText('guiren:天乙'), /（古籍出處待考證）$/);
  assert.match(citeText('fengshui:通行'), /（古籍出處待考證）$/);
  for (const [id, c] of Object.entries(CITES)) {
    if (c.modern) assert.ok(!c.book && !c.pending, `${id}：現代來源不會同時是古書或待考證`);
    if (!c.book && !c.modern) assert.match(citeText(id), /（(古籍出處待考證|沒有古籍出處)）$/, id);
  }
  // 文昌規則：坊間表、年干推定的查法都不能說成出自《三命通會》
  const study = basisText(topic('study', { ziwei: 'default' }));
  assert.ok(study.cites.includes('坊間通行的文昌表（古籍出處待考證）'));
  assert.doesNotMatch([...study.cites, ...study.limits].join(''), /三命通會/);
});
