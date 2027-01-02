// 學齡前（未滿 6 歲）的講法，2027-01-02：以前 0～17 歲都當學生講，十個月大的小芽（虛構）打開 App，20 頁裡有 12 頁的結論在講
// 功課、考試、同學。這裡守三件事：
// 1. 結構：查表處的寫法是「表[life] 找不到就用大人的」，新加一張照年紀分的表忘了補學齡前，會默默變回大人的講法，畫面看不出來。
// 2. 鍵：學齡前那一份的鍵打錯字，也會默默用回原本那一句。
// 3. 內容：0～5 歲的虛構孩子跑過老師卡、時間軸、圖卡、整本報告、工具頁，出現上學、上班的事或對小小孩有危險的事就紅燈。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SCHOOL_AGE, isKid, lifeAt, withTot, youngest } from '../js/core/age.js';
import { buildBazi, shensha, yongShen } from '../js/core/bazi.js';
import { dayFactors, luckyItems } from '../js/core/daily.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { dailyMaster } from '../js/core/today-master.js';
import { todayStory } from '../js/core/today-story.js';
import { dayForLife } from '../js/core/timing-life.js';
import { hourGuide } from '../js/core/timing.js';
import { windfallDay } from '../js/core/windfall.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { warnTextOf } from '../js/core/lifeline-texts.js';
import { reminderEvents } from '../js/core/reminders.js';
import { needLevels, peopleMaster, personOf, quickLook, quickText, roleCards } from '../js/core/people-need.js';
import { GAN_TOT } from '../js/core/people-texts.js';
import { bloodMaster } from '../js/core/blood-master.js';
import { BLOOD_TYPES, bloodFor, bloodMatch } from '../js/core/blood.js';
import { chengguMaster } from '../js/core/chenggu-master.js';
import { analyzeName, loadNameData } from '../js/core/name.js';
import { nameMaster } from '../js/core/name-master.js';
import { mayaCodeMaster, mayaPairMaster, mayaSelfMaster } from '../js/core/maya-master.js';
import { mayaKin, pairSummary, yearKin } from '../js/core/maya-kin.js';
import { compareMaya, computeMaya, explainCompare } from '../js/core/maya.js';
import { CODE_KW, CODE_TOT, COLOR_TEXT, PAIR_MAIN, PAIR_TOT, SEAL_SELF, SEAL_TOT, STAGE_TOT } from '../js/core/maya-texts.js';
import { MANY_TEXT, MEANINGS, MISSING_TEXT, grid, lifePath } from '../js/core/numerology.js';
import { MAYA_KEYWORD_TEXT, TOT_CARE, lifepathDetail, numberTexts } from '../js/core/reading-texts.js';
import { numerologyMaster, ziweiMaster } from '../js/core/master-texts.js';
import { personalYearNumber, personalYearText } from '../js/core/reading.js';
import { AI_ADVICE, AI_ADVICE_TOT, EMERGING } from '../js/core/emerging.js';
import { ALL_JOBS, NATURES, PRIORITIES, TOT_PLAY, TOT_STORY, careerMaster, careerPlan } from '../js/core/jobs.js';
import { SHENSHA_TOT } from '../js/core/geju.js';
import { buildFengshui, personalDirections, totRoom } from '../js/core/fengshui.js';
import { synthClosing } from '../js/core/synthesis.js';
import { buildTopic, topicContext } from '../js/core/topics.js';
import { buildZiwei, flowMonthRange } from '../js/core/ziwei.js';
import { mingPatterns, sanFang } from '../js/core/ziwei-pattern.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { workOf } from '../js/views/career-of.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';
import { reportOf } from './helpers/report.js';
import { chartsOf } from './helpers/people.js';
import { masterLines, schoolYears, totBad, totMaster } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const TIMES = [{ h: 6, mi: 20 }, { h: 14, mi: 0 }, { h: 10, mi: 0 }, { h: 19, mi: 45 }, null, { h: 2, mi: 30 }];
/** 第 k 位 0～5 歲的虛構孩子：2021 年 1 月起每隔 59 天一位，男女輪流、六種出生時間（含沒填）、五種血型（含沒填） */
const tot = (k) => {
  const t = new Date(Date.UTC(2021, 0, 3 + k * 59));
  return {
    name: `小${'甲乙丙丁戊己庚辛壬癸'[k % 10]}`, fullName: k % 3 ? `王小${'安平宇晴芳明'[k % 6]}` : '', bloodType: ['', 'A', 'B', 'O', 'AB'][k % 5],
    date: { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: TIMES[k % 6], gender: k % 2 ? '女' : '男',
  };
};
const TOTS = Array.from({ length: 36 }, (_, k) => tot(k));
const tagOf = (p) => `${p.date.y}/${p.date.m}/${p.date.d}${p.time ? ` ${p.time.h} 時` : ' 沒填時間'}`;
/** 預警在畫面上看得到的字（views/destiny.js 的 extraWarnings）：照那一年的年紀換過 */
const warnLines = (w, life) => { const x = warnTextOf(w, life); return [x.position, x.explanation, x.advice].filter(Boolean); };
/** 收集問題，最後一次列出來：一條一條 assert 只看得到第一句，改字要來回跑很多趟 */
function collector() {
  const bad = new Map();
  return {
    line: (t, at) => {
      const w = t && !schoolYears(t) ? totBad(t) : null; if (w) bad.set(`「${w}」${t}`, at);
      // 同一句講兩次「長大後」：圖卡、報告自己會加，斷語裡也有時就重複（圖卡寫過「長大後：正財、偏財都有，長大後本業為主」）
      for (const x of String(t || '').split('。')) if (x.split('長大後').length > 2) bad.set(`一句兩次「長大後」${x}`, at);
    },
    card: (m, p, at, o = {}) => {
      for (const [w, t] of totMaster(m)) bad.set(`「${w}」${t}`, at);
      for (const x of lintMaster(m, { minPoints: 1, birthYear: p?.date.y, year: TODAY.y, ...o })) bad.set(typeof x === 'string' ? x : JSON.stringify(x), at);
    },
    done: () => assert.deepEqual([...bad].slice(0, 12), [], `共 ${bad.size} 句`),
  };
}

// ── 結構 ───────────────────────────────────────────────────────
test('年紀段：滿 6 歲那一年起照上學的孩子講；幾個人在一起照最小的那個講', () => {
  assert.equal(SCHOOL_AGE, 6);
  assert.deepEqual([2026, 2021, 2020, 2009, 2008, 1966].map((y) => lifeAt(y, 2026)), ['tot', 'tot', 'young', 'young', 'work', 'old']);
  assert.deepEqual(['tot', 'young', 'work', 'old'].map(isKid), [true, true, false, false]);
  assert.equal(youngest(['work', 'tot', 'young']), 'tot');
  assert.equal(youngest(['old', 'young']), 'young');
  assert.equal(youngest(['work', 'old']), 'work');
});

test('withTot：有 young 的地方都補上 tot，只蓋掉另外寫的；沒有 young 的不動、原本的表不改', () => {
  const say = () => '大人';
  const src = { work: { a: '工作', f: say }, tot: { a: '作息' }, young: { a: '功課', b: '同學', list: ['考試', '比賽'], deep: { x: '升學', y: '才藝' } } };
  const keep = structuredClone({ tot: src.tot, young: src.young });
  const t = withTot(src);
  assert.deepEqual(t.tot, { a: '作息', b: '同學', list: ['考試', '比賽'], deep: { x: '升學', y: '才藝' } });
  assert.equal(t.work.f, say);
  assert.deepEqual({ tot: src.tot, young: src.young }, keep);
  // 沒寫 tot 的整份沿用孩子的（不會退回大人的）
  assert.deepEqual(withTot({ work: '工作', young: '功課' }).tot, '功課');
  // 一層一層疊；陣列、字串整個換掉
  assert.deepEqual(withTot({ young: { list: [1, 2], deep: { x: 1, y: 2 } }, tot: { list: [3], deep: { y: 9 } } }).tot, { list: [3], deep: { x: 1, y: 9 } });
  // 包在裡面的每一格也補（ROLE_NAME.印 這種表）；Map 逐鍵疊
  assert.deepEqual(withTot({ 印: { work: 'A', young: 'B' }, 財: { work: 'C' } }), { 印: { work: 'A', young: 'B', tot: 'B' }, 財: { work: 'C' } });
  assert.deepEqual([...withTot({ young: new Map([['a', 1], ['b', 2]]), tot: new Map([['b', 3]]) }).tot], [['a', 1], ['b', 3]]);
  assert.deepEqual(withTot([{ young: 1 }]), [{ young: 1, tot: 1 }]);
});

/** js/ 底下每個檔拆成最外層的敘述（去掉註解）：[檔名, 敘述開頭那一行, 內容] */
const STATEMENTS = ['core', 'views', 'ui'].flatMap((dir) => readdirSync(new URL(`../js/${dir}/`, import.meta.url)).filter((f) => f.endsWith('.js')).flatMap((f) => {
  const src = readFileSync(new URL(`../js/${dir}/${f}`, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([;,{}\s])\/\/ .*$/gm, '$1');
  const out = [];
  for (const line of src.split('\n')) {
    if (/^(?:export |const |let |function |class |async )/.test(line)) out.push([`${dir}/${f}`, line, '']);
    if (out.length) out.at(-1)[2] += `${line}\n`;
  }
  return out;
}));

test('每一張照年紀分的表都補了學齡前；程式不直接比「=== \'young\'」（學齡前會被當成大人）', () => {
  // 這幾個 young 不是講法的表：職業代碼、布林的「未滿 18 歲」、幾歲起進下一段（學齡前從 0 歲起，不用寫）
  const NOT_TABLE = ['core/jobs.js LONG_TEXT', 'core/jobs.js recommendJobs', 'core/overview.js FROM_AGE', 'core/synthesis.js synthesize', 'views/quiz-card.js quizCard'];
  const nameOf = (line) => line.match(/^(?:export )?(?:async )?(?:const|let|function|class)\s+(\w+)/)?.[1] || line;
  const count = (t, re) => (t.match(re) || []).length;
  const tables = STATEMENTS.filter(([, , t]) => /\byoung\s*:/.test(t));
  assert.ok(tables.length > 100, `只找到 ${tables.length} 張表，拆敘述的寫法可能壞了`);
  const missing = tables.filter(([, , t]) => !t.includes('withTot(') && count(t, /\btot\s*:/g) < count(t, /\byoung\s*:/g)).map(([f, line]) => `${f} ${nameOf(line)}`);
  assert.deepEqual(missing.sort(), [...NOT_TABLE].sort());
  // 直接比 'young' 的地方：isKid 與 withTot 本身、分成四段各走各的兩處、職業代碼 long: 'young'
  const direct = STATEMENTS.filter(([, , t]) => /[=!]== 'young'/.test(t)).map(([f, line]) => `${f} ${nameOf(line)}`);
  assert.deepEqual(direct.sort(), ['core/age.js withTot', 'core/jobs.js careerPlan', 'core/jobs.js totNotes', 'core/life-stage.js isKid', 'core/lifeline-texts.js yearOf', 'core/master-texts.js yunClosing']);
});

test('學齡前那幾份表的鍵都對得到原本的表：打錯字會默默用回原本那一句', () => {
  const same = (a, b, what) => assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), what);
  same(TOT_PLAY, NATURES, '十一種性質的玩法');
  same(TOT_STORY, NATURES, '當故事講的工作');
  same(AI_ADVICE_TOT, AI_ADVICE, 'AI 時代');
  same(CODE_TOT, CODE_KW, '瑪雅密碼');
  same(PAIR_TOT, PAIR_MAIN, '瑪雅合盤');
  same(SEAL_TOT, SEAL_SELF, '瑪雅 20 圖騰');
  same(STAGE_TOT, COLOR_TEXT, '瑪雅四個顏色');
  assert.deepEqual(Object.keys(GAN_TOT), [...'甲乙丙丁戊己庚辛壬癸']);
  assert.deepEqual(Object.keys(TOT_CARE), [...'木火土金水']);
  for (const x of EMERGING) assert.ok(x.tot && !totBad(JSON.stringify(x.tot)), x.key || x.name);
  for (const el of '木火土金水') assert.ok(totRoom(el), el);
  // 神煞：表上的名字要真的排得出來（bazi.js 的神煞名），不然那一句永遠用不到
  const names = new Set();
  for (let i = 0; i < 900; i += 1) {
    const t = new Date(Date.UTC(1950, 0, 1 + i * 29));
    for (const x of shensha(buildBazi({ date: { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: { h: (i * 5) % 24, mi: 0 } }, { gender: i % 2 ? '男' : '女', today: TODAY }))) names.add(x.name);
  }
  for (const k of Object.keys(SHENSHA_TOT)) assert.ok(names.has(k), `排不出「${k}」這個神煞`);
  const base = { meanings: MEANINGS, missing: MISSING_TEXT, many: MANY_TEXT, lineText: (l) => l.text };
  const t = numberTexts('tot', base);
  for (const k of ['meanings', 'missing', 'many']) assert.deepEqual(Object.keys(t[k]).sort(), Object.keys(base[k]).sort(), k);
  assert.deepEqual(numberTexts('work', base), base);
});

// ── 內容 ───────────────────────────────────────────────────────
test('運勢一天、今天的老師說、吉時與偏財：36 位 0～5 歲的虛構孩子，不講功課、上班，也不寫對小小孩有危險的事', () => {
  const bad = collector();
  for (const [i, p] of TOTS.entries()) {
    const { bazi, natal } = chartsOf(p, TODAY);
    for (let n = 0; n < 6; n += 1) {
      const t = new Date(Date.UTC(TODAY.y, TODAY.m - 1, TODAY.d + n * 11 + i));
      const date = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
      if (lifeAt(p.date.y, date.y) !== 'tot') continue;
      const at = `${tagOf(p)} 看 ${date.y}/${date.m}/${date.d}`;
      const factors = dayFactors({ date, bazi });
      const lucky = luckyItems({ date, bazi });
      const { hours, hourLines, windfall } = dayForLife({ hours: hourGuide(date, bazi), windfall: windfallDay(date, { bazi, natal, birth: p.date }), birth: p.date, date });
      const master = dailyMaster({ ...verdictOfDay(date, { bazi, natal }), factors }, { name: p.name, lucky, hours, birth: p.date, today: date });
      bad.card(master, p, at, { year: date.y });
      const story = todayStory({ factors, master, hours, windfall, lucky, name: p.name, noHour: !p.time });
      for (const x of [story.verdict, story.sub, ...story.paras.map((q) => q.t), ...(story.tips || []).map((q) => q.t || q)]) bad.line(x, at);
      for (const x of [...hourLines, ...hours.flatMap((h) => [h.advice, ...h.friendly])]) bad.line(x, at);
      // 孩子不算偏財（壓歲錢不是偏財）
      assert.equal(windfall, null, at);
    }
  }
  bad.done();
});

test('人生時間軸、每個月、行事曆提醒：上小學前的每一年講家人、玩伴、作息，上小學起才講功課', () => {
  const bad = collector();
  let after = 0;
  for (const p of TOTS.filter((_, i) => i % 3 === 0)) {
    const { bazi, ziwei, natal } = chartsOf(p, TODAY);
    const L = buildLifeline({ bazi, ziwei, natal, birth: p.date, today: TODAY, gender: p.gender, years: 12 });
    for (const y of L.years) {
      const texts = [...y.events.map((e) => e.text), ...y.warnings.flatMap((w) => warnLines(w, y.life))];
      if (lifeAt(p.date.y, y.year) === 'tot') for (const t of texts) bad.line(t, `${tagOf(p)} 第 ${y.year} 年`);
      else if (texts.some((t) => totBad(t))) after += 1;
    }
    for (const m of monthsAhead({ bazi, ziwei, today: TODAY, months: 10 })) {
      if (m.life !== 'tot') continue;
      for (const t of [...m.notes.map((n) => n.text), ...m.warnings.flatMap((w) => warnLines(w, m.life))]) bad.line(t, `${tagOf(p)} 流月`);
    }
    for (const e of reminderEvents({ bazi, ziwei, natal, birth: p.date, today: TODAY, gender: p.gender, personId: 'x', name: p.name, self: false })) {
      const age = e.date ? e.date.y - p.date.y : e.y ? e.y - p.date.y : 0;
      if (age < SCHOOL_AGE) for (const t of [e.title, e.summary]) bad.line(t, tagOf(p));
    }
  }
  bad.done();
  assert.ok(after > 30, `上小學以後的年份要照樣講功課、同學（只看到 ${after} 年）`);
});

test('我需要的人：看自己、看別人兩種寫法，最上面一行、三行結論、叮嚀都是大人帶得到的事', () => {
  const bad = collector();
  for (const [i, p] of TOTS.entries()) {
    const { bazi } = chartsOf(p, TODAY);
    const ys = yongShen(bazi);
    if (!ys) continue;
    for (const o of [{ year: TODAY.y }, { name: p.name, pron: i % 2 ? '她' : '他', year: TODAY.y, youDm: [...'木火土金水', null][i % 6] }]) {
      const m = peopleMaster(bazi, ys, o);
      assert.equal(m.life, 'tot');
      bad.card(m, p, tagOf(p));
      bad.line(m.lead, tagOf(p));
    }
  }
  bad.done();
});

/** 生年的祿和忌落在同一宮的盤很少見（四年裡 33 張），12 宮各挑一張虛構的：[生日, 幾點, 性別] */
const LU_JI = [
  ['2021/3/4', 13, '男'], ['2021/3/18', 15, '男'], ['2021/5/5', 15, '男'], ['2021/5/22', 14, '女'], ['2021/6/27', 2, '女'], ['2021/7/19', 12, '女'],
  ['2021/8/8', 8, '女'], ['2021/9/8', 9, '男'], ['2021/10/6', 13, '男'], ['2021/11/9', 11, '男'], ['2022/1/13', 10, '女'], ['2025/2/5', 19, '男'],
];
test('紫微老師卡：142 位學齡前的孩子，強項、今年要多費心的事、和平常同一件事、祿忌同宮，每一種句子都讀得通', () => {
  const bad = collector();
  const seen = new Map();
  const note = (k) => seen.set(k, (seen.get(k) || 0) + 1);
  const key = (x) => (x && x !== '命宮' ? x.replace(/宮$/, '') : x);
  const jiOf = (list) => { const x = (list || []).find((m) => m.mutagen === '化忌'); return x ? { star: x.star, palace: key(x.palace) } : null; };
  const kids = Array.from({ length: 130 }, (_, k) => {
    const t = new Date(Date.UTC(2021, 1, 20 + k * 16));
    return [`${t.getUTCFullYear()}/${t.getUTCMonth() + 1}/${t.getUTCDate()}`, (k * 7 + 1) % 24, k % 2 ? '女' : '男'];
  });
  for (const [day, h, gender] of [...kids, ...LU_JI]) {
    const [y, mon, d] = day.split('/').map(Number);
    const date = { y, m: mon, d };
    const z = buildZiwei({ date, time: { h, mi: 20 }, tz: 'Asia/Taipei', place: null }, { gender, at: TODAY, flows: flowMonthRange(TODAY) });
    const S = ziweiSummary(z, { life: 'tot' });
    const m = ziweiMaster({
      name: '小芽', natalJi: jiOf(S.mutagens), yearJi: S.year ? jiOf(S.year.mutagens) : null, year: TODAY.y, summary: S,
      mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(z, { life: 'tot' })[0] || null, birthYear: date.y, life: 'tot',
    });
    const at = `紫微 ${day}`;
    bad.card(m, { date }, at);
    const weak = S.weak.filter((x) => !/夫妻|財帛/.test(x));
    for (const { claim = '', so = '', because = '' } of m.points) {
      // 宮名硬套進去就讀不通：「爸媽和長輩方面多花時間陪」「2026 年（4 歲）將來的財運要多花心力」
      if (/方面多花時間陪|（\d+ 歲）將來的|一生的功課/.test(`${claim}${so}`)) bad.line(`功課 ${claim}：${so}`, at);
      if (claim.startsWith('強項：')) { note(so); assert.equal(so === '多從強項帶起。', !weak.length, `${at} ${so}（弱的宮：${S.weak}）`); }
      if (claim.includes('是最大的福氣，也是最放不下的地方')) note(`祿忌同宮 ${claim}`);
      if (so.startsWith('和平常就要多留意的是同一件事')) note('同一件事');
      if (claim.includes('教孩子愛惜東西要多花心力')) note('愛惜東西');
      if (because.includes('要多費心，費了心就看得到成果')) note('撐得住');
      // 壓歲錢在前半句講過，後半句不再講一次
      if ((so.match(/壓歲錢/g) || []).length > 1) bad.line(`功課 ${so}`, at);
    }
  }
  bad.done();
  assert.ok(seen.get('同一件事') && seen.get('愛惜東西') && seen.get('撐得住'), JSON.stringify([...seen]));
  assert.ok([...seen.keys()].filter((x) => x.startsWith('多從強項帶起')).length >= 9, `強項只走到 ${seen.size} 種`);
  assert.equal([...seen.keys()].filter((x) => x.startsWith('祿忌同宮')).length, 12, [...seen.keys()].filter((x) => x.startsWith('祿忌同宮')).join('／'));
});

test('人物卡片：對方未滿 6 歲時，十個日主各有兩句怎麼跟孩子相處，不叫孩子講道理、做計畫', () => {
  const me = buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 } }, { gender: '男', today: TODAY });
  const levels = needLevels(me.dayMaster.wx, yongShen(me));
  const bad = collector();
  const talks = new Map();
  for (let d = 1; d <= 28; d += 1) {
    const b = buildBazi({ date: { y: 2024, m: 2, d }, time: null }, { gender: '', today: TODAY });
    const gan = b.pillars[2].gan;
    const t = quickText(quickLook(personOf(me), levels, personOf(b)), { pron: '你', other: '他', name: '小豆', life: 'work', otherLife: 'tot' });
    assert.deepEqual(t.talk, GAN_TOT[gan].talk.map((f) => f('他')), gan);
    for (const x of [t.title, t.tip, ...t.talk].filter((v) => typeof v === 'string')) {
      bad.line(x, gan);
      for (const v of [...voiceProblems(x), ...jargonIn(x)]) assert.fail(`${gan} ${x}：${JSON.stringify(v)}`);
    }
    talks.set(gan, t.talk.join(''));
  }
  bad.done();
  assert.equal(talks.size, 10);
  assert.equal(new Set(talks.values()).size, 10, '十個日主各講各的');
});

test('五種人卡、貴人和財運專題：照顧的人「適量就好」不說成少照顧；財運點明是長大後的事', () => {
  const bad = collector();
  const seen = new Set();
  const kinds = new Set();
  for (let k = 0; k < 150; k += 1) {
    const t = new Date(Date.UTC(2021, 1, 20 + k * 14));
    const p = { date: { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: TIMES[k % 6], gender: k % 2 ? '女' : '男' };
    const at = tagOf(p);
    const { bazi, ziwei, natal } = chartsOf(p, TODAY);
    const ys = yongShen(bazi);
    for (const c of ys ? roleCards(needLevels(bazi.dayMaster.wx, ys), { name: '小芽', pron: '他', life: 'tot' }) : []) {
      for (const x of [c.title, c.helps, c.find]) bad.line(x, `五種人 ${at}`);
      if (c.role === '印') { assert.equal(c.title === '樣樣替他做好的人', c.level === 'enough', at); seen.add(c.level === 'enough' ? '代勞' : '照顧'); }
    }
    const C = topicContext({ bazi, ziwei, natal, gender: p.gender, today: TODAY });
    const money = buildTopic('money', C, { name: '小芽' });
    assert.match(money.verdict, /長大後/, `${at} ${money.verdict}`);
    kinds.add(money.verdict.split('；')[0]);
    const helpers = buildTopic('helpers', C, { name: '小芽' });
    bad.card(helpers, p, `貴人 ${at}`);
    if (helpers.points.some((x) => x.claim.startsWith('身邊的人都疼小芽'))) seen.add('都疼');
  }
  bad.done();
  assert.deepEqual([...seen].sort(), ['代勞', '照顧', '都疼'].sort());
  assert.equal(kinds.size, 4, [...kinds].join('／'));
});

test('一張圖看完、整本報告：綜合解讀、人生專題、工作、今年明年和 10 年表，學齡前每一章都換講法', async () => {
  const bad = collector();
  const stories = new Set();
  for (const p of TOTS.filter((_, i) => i % 3 === 1)) {
    const r = await reportOf(p, TODAY);
    const at = tagOf(p);
    assert.equal(r.spec.lessonWord, '最要大人陪的', at);
    bad.card(r.syn, p, at);
    // 工作頁「適合什麼工作」：當故事講的是路上、圖畫書裡看得到的人，不是綜合推薦的第一名（挑到過殯葬、典當、稅務人員）
    const [play] = workOf(r.cr, r.person, p.name).fit.remedies[0].steps;
    stories.add(play);
    assert.ok(Object.values(TOT_STORY).some((two) => play === `用孩子聽得懂的話，講「${two.join('」「')}」每天在做什麼：當故事說。`), `${at} ${play}`);
    for (const spec of [r.spec, r.anon]) {
      for (const t of [spec.seal, spec.traitText, spec.fit, spec.lesson, spec.fix, spec.closing, spec.gap, ...(spec.traits || []), ...(spec.tags || []), ...Object.values(spec.areas || {}).map((a) => (typeof a === 'string' ? a : a.text || ''))]) bad.line(typeof t === 'string' ? t : t?.text, `圖卡 ${at}`);
      // 今年、明年兩格，10 年表：年份標題帶歲數，滿 6 歲的年份照上學的講
      for (const y of [...spec.years, ...spec.decade]) if (!schoolYears(y.label)) for (const t of [y.text, y.chance, y.care]) bad.line(t, `圖卡 ${at} ${y.label}`);
      // 10 年裡要留意的事：上小學以後才有的標「6 歲起」；明年就滿 6 歲的人，整張表都是上學以後的年份，不用標
      if (!schoolYears(spec.decade[0].label)) for (const g of spec.guard) if (!g.label.endsWith('（6 歲起）')) for (const t of [g.label, g.text]) bad.line(t, `圖卡 ${at} 要留意`);
    }
    for (const c of r.report.chapters) {
      // 說明（notes）是免責的固定句：「這不是投資建議」；工作章的職業清單是「想看的工作」，講的是將來
      for (const [w, t] of totMaster(c)) bad.line(t, `報告 ${at} ${c.title}（${w}）`);
      for (const t of [c.lead, c.todo, ...(c.steps || [])]) bad.line(typeof t === 'string' ? t : t?.text, `報告 ${at} ${c.title}`);
    }
  }
  bad.done();
  assert.ok(stories.size > 2, [...stories].join('／'));
});

test('綜合解讀的收尾句：好壞、把握、要小心的事、換大運、今年快過完了沒，每一種組合都是大人做得到的話', () => {
  const bad = [];
  const seen = new Set();
  const runs = [null, ...['good', 'bad', 'flat'].flatMap((tone) => [{ y: TODAY.y, m: 8, d: 10 }, { y: 2029, m: 3, d: 2 }].map((start) => ({ next: { tone, startYear: start.y, start } })))];
  const themes = [null, '工作', '錢', '感情', '家庭', '身體', '人際', '學習', '變動', '表達', '子女', '自我', '心情'];
  for (const overall of ['good', 'bad', 'mixed', 'calm']) for (const sure of ['high', 'mid']) for (const theme of themes) for (const nextYun of runs) for (const late of [true, false]) {
    const t = synthClosing({ overall, sure, hotBad: theme ? [{ theme }] : [], nextYun, birthYear: 2026, life: 'tot', year: TODAY.y, late });
    seen.add(t);
    for (const w of [totBad(t), ...voiceProblems(t), ...jargonIn(t), /undefined|NaN/.test(t) && '缺字', (t.length > 60 || !/。$/.test(t)) && '太長或沒有句號'].filter(Boolean)) bad.push(`〔${JSON.stringify(w)}〕${t}`);
  }
  assert.ok(seen.size > 60, `只有 ${seen.size} 種說法`);
  assert.deepEqual([...new Set(bad)], []);
});

test('工作頁：大人替學齡前的孩子選每一種「想看的工作」，只講合不合、現在不用準備什麼，不叫孩子做作品、考資格', () => {
  const bad = new Set();
  const plan = (targets, priority = '') => careerPlan({ name: '小芽', age: 0, birthYear: 2026, life: 'tot', today: TODAY, targets, priority });
  const ids = ALL_JOBS.map((j) => j.id);
  for (const [i, job] of ALL_JOBS.entries()) {
    const p = plan([job.id], PRIORITIES[i % PRIORITIES.length].value);
    const m = careerMaster(p, []);
    const lines = [...p.notes.map((x) => x.text), ...p.items.flatMap((x) => [...x.plan, x.ai.note, ...x.overall.parts.map((o) => o.label)]), ...masterLines(m)];
    for (const line of lines) {
      const t = line.replaceAll(job.name, '＿'); // 工作的名字（學校老師、主管）不算
      const w = totBad(t) || t.match(/作品|錄用|履歷|應徵|國考|資格|受訓|入伍|招募|吃香|這行長久|留給專業|小芽最?在意/)?.[0];
      if (w) bad.add(`〔${w}〕${t}`);
    }
    for (const t of p.notes.map((x) => x.text)) for (const v of voiceProblems(t)) bad.add(`〔${JSON.stringify(v)}〕${t}`);
  }
  assert.deepEqual([...bad].slice(0, 12), [], `共 ${bad.size} 句`);
  // 選三個：同一件事只講一次（以前「真的很想做，就從小規模試起」連講三次）
  for (let i = 0; i < ids.length; i += 3) {
    const notes = plan(ids.slice(i, i + 3), 'income').notes.map((x) => x.text.replace(/「[^」]*」/g, ''));
    assert.equal(new Set(notes).size, notes.length, `${ids.slice(i, i + 3)}：${notes.join('／')}`);
    assert.match(notes.at(-1), /^怎麼入行是十幾年後的事/);
  }
  // 運動員真的要從小練：照實講，但不叫學齡前的孩子去練
  assert.match(plan([ALL_JOBS.find((j) => j.name === '運動員').id]).notes.map((x) => x.text).join(''), /要從小練起：上小學前玩得開心就好/);
});

test('圖卡上那一格的標題：學齡前寫「最要大人陪的」，其他年紀照舊「最大的功課」', async () => {
  const word = async (y) => (await reportOf({ ...tot(7), date: { y, m: 5, d: 5 } }, TODAY)).spec.lessonWord;
  assert.deepEqual([await word(2024), await word(2020), await word(1990), await word(1945)], ['最要大人陪的', '最大的功課', '最大的功課', '最大的功課']);
});

test('姓名的叮嚀 81 種：叫人去說、去問、去存、去練的，學齡前都換成大人做得到的', async () => {
  const r = analyzeName('王小明', await loadNameData(), { bazi: null });
  const at = (n, birthYear) => nameMaster({ ...r, grids: { ...r.grids, 人格: { ...r.grids.人格, n81: n } } }, { birthYear, year: TODAY.y });
  // 「做完說一聲」「先問人」「平常先把本事練好」「多存一點」「跌倒撿一樣東西起來」這些，十個月大的孩子做不到、照字面做還會出事
  const OWN = [4, 7, 12, 13, 18, 19, 20, 22, 24, 27, 30, 32, 43, 44, 47, 48, 53, 55, 59, 60, 64, 68, 72, 73, 76, 78, 79, 81];
  const bad = [];
  for (let n = 1; n <= 81; n += 1) {
    const tot = at(n, TODAY.y - 1);
    const young = at(n, TODAY.y - 10);
    if (OWN.includes(n) !== (tot.closing !== young.closing)) bad.push(`${n} ${tot.closing}`);
    for (const [w, t] of totMaster(tot)) bad.push(`${n}〔${w}〕${t}`);
    bad.push(...lintMaster(tot).map((x) => `${n} ${x}`));
  }
  assert.deepEqual(bad, []);
});

test('工具頁的老師卡：血型、稱骨、姓名、生命靈數、瑪雅（自己、密碼、合盤）', async () => {
  const bad = collector();
  const base = { meanings: MEANINGS, missing: MISSING_TEXT, many: MANY_TEXT, lineText: (l) => l.text };
  const nt = numberTexts('tot', base);
  // 一生、將來的那一句照原本的講法（「將來的工作：適合當領頭羊、創業」），前面有「將來」「長大後」才放行
  const future = (m) => ({ ...m, points: m.points.map((p) => ({ ...p, because: (p.because || '').replace(/(?:將來的工作|長大後的感情)：[^。]*。/g, '') })) });
  for (const t of BLOOD_TYPES) {
    bad.card(bloodMaster(t, 'tot'), null, `血型 ${t}`);
    for (const u of BLOOD_TYPES) bad.line(bloodMatch(t, u, 'tot').text, `血型 ${t}-${u}`);
    const b = bloodFor(t, 'tot');
    for (const x of Object.values(b).filter((v) => typeof v === 'string')) bad.line(x, `血型 ${t}`);
  }
  for (let w = 21; w <= 72; w += 1) bad.card(chengguMaster({ total: w, weight: `${w}`, poem: '', birthYear: 2024, year: TODAY.y }), null, `稱骨 ${w}`);
  const data = await loadNameData();
  const NAMES = ['王小明', '林小美', '陳大文', '張安平', '李宇晴', '黃芳', '吳子涵', '歐陽明', '許志強', '周杰', '郭小寶'];
  for (const [i, p] of TOTS.entries()) {
    const at = tagOf(p);
    const { bazi } = chartsOf(p, TODAY);
    const n = analyzeName(NAMES[i % NAMES.length], data, { bazi: i % 3 ? bazi : null });
    if (n.ok) for (const [w, t] of totMaster(nameMaster(n, { birthYear: p.date.y, year: TODAY.y, noHour: !p.time }))) bad.line(t, `姓名 ${at}（${w}）`);
    const py = personalYearNumber(p.date, TODAY.y);
    bad.card(future(numerologyMaster({
      name: p.name, lp: lifePath(p.date), grid: grid(p.date), py, year: TODAY.y, birthYear: p.date.y, meanings: nt.meanings, missingText: nt.missing, manyText: nt.many, lineText: nt.lineText,
      pyText: { [py]: personalYearText(py, p.date.y, TODAY.y) }, detail: lifepathDetail('tot'), life: 'tot',
    })), p, `生命靈數 ${at}`);
    const k = mayaKin(p.date);
    bad.card(mayaSelfMaster(k, { name: p.name, yearKin: yearKin(p.date, TODAY), life: 'tot' }), p, `瑪雅 ${at}`);
    // 不給出生年：「2010–2021 年出生的人」是規則適用的範圍，不是會發生事情的年份，不用括號歲數
    bad.card(mayaCodeMaster(computeMaya(p.date), { name: p.name, life: 'tot' }), null, `瑪雅密碼 ${at}`);
    for (const o of [{ y: 1990, m: 8, d: 15 }, { y: 2020, m: 5, d: 5 }, { y: 1945, m: 2, d: 2 }]) {
      const b = mayaKin(o);
      const code = explainCompare(compareMaya(computeMaya(p.date), computeMaya(o)), p.name, '你', MAYA_KEYWORD_TEXT);
      bad.card(mayaPairMaster({ a: { ...k, name: p.name, tot: true }, b: { ...b, name: '你', tot: false }, sum: pairSummary(k.kin, b.kin), code, days: null, minor: true }), null, `瑪雅合盤 ${at} × ${o.y}`);
    }
  }
  bad.done();
});

test('開運佈置：看學齡前的孩子講房間怎麼擺，不講座位、財庫、求財；東西放孩子拿不到的地方', () => {
  const bad = collector();
  const stars = new Set();
  // 每年有一顆星在中宮、不列在方位裡（2026 年是一白），所以一半的人看隔年，九顆星的建議才都走得到
  const NEXT = { y: 2027, m: 3, d: 1 };
  for (const [i, p] of TOTS.entries()) {
    const at = i % 2 && lifeAt(p.date.y, NEXT.y) === 'tot' ? NEXT : TODAY;
    const { bazi, ziwei } = chartsOf(p, at);
    const f = buildFengshui({ bazi, ziwei, birth: p.date, gender: p.gender || '男', today: at, life: 'tot' });
    assert.equal(f.fish, null, '不叫有小小孩的家養魚招財');
    if (f.room) bad.line(f.room, tagOf(p));
    const head = JSON.stringify(f.head ?? f.now ?? null);
    for (const t of head.match(/"(?:[^"\\]|\\.)*"/g) || []) if (/[一-鿿]/.test(t)) bad.line(t.slice(1, -1), `開運佈置 ${tagOf(p)}`);
    // 飛星逐星建議和這個月的重點：不叫人在小小孩的家裡擺魚缸、水養的植物、銅器、六帝錢（同一頁寫著這些要放在孩子拿不到的地方）
    for (const x of [...f.goodStars, ...f.badStars]) {
      const t = `${x.theme}。${x.tip}。`;
      bad.line(t, `飛星 ${x.star}`);
      assert.doesNotMatch(t, /魚缸|富貴竹|水養|葫蘆|六帝錢|銅|水晶|讀書|升職|財運|求財|辦公|undefined/, `飛星 ${x.star} ${t}`);
      stars.add(x.star);
    }
    assert.doesNotMatch(JSON.stringify(f), /可以加強擺設/, '這個月的九紫也不叫人多擺東西');
    if (i === 0) assert.ok(personalDirections(p.date, '男'));
  }
  assert.deepEqual([...stars].sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  bad.done();
});

// ── 檢查用的那兩張詞表本身 ───────────────────────────────────────
test('檢查的寫法本身：抓得到上學、上班、危險的字；明講上小學後、長大後的放行，同一句裡現在做的照樣檢查', () => {
  for (const t of ['功課寫完再玩', '主動問老師', '把被子蓋好', '多喝水、早點睡', '零用錢先記帳', '睡覺時把房門關上，關上房門睡']) assert.ok(totBad(t), t);
  for (const t of ['作息固定，多抱一抱', '上小學後：找好老師、參加比賽', '上小學前：多念故事；上小學後：功課排整齊', '長大後：業務、創業', '適合找玩伴']) assert.equal(totBad(t), null, t);
  assert.ok(totBad('上小學後：參加比賽。現在先把功課寫完'));
  assert.equal(schoolYears('2034（8 歲）、2036（10 歲）學東西順'), true);
  assert.equal(schoolYears('2030（4 歲）到 2034（8 歲）'), false);
  assert.equal(schoolYears('沒有年份'), false);
  // 逐年列在一行：滿 6 歲的那一段放行，還沒滿的照樣檢查
  assert.equal(totBad('2027（5 歲）偏印年（家人照應）；2036（14 歲）正印年（師長相助）。'), null);
  assert.equal(totBad('2027（5 歲）偏印年（師長相助）；2036（14 歲）正印年（師長相助）。'), '師長');
  assert.deepEqual(masterLines({ verdict: 'A', points: [{ claim: '2034（8 歲）比賽', so: 'B' }, { claim: 'C', so: 'D' }], closing: 'E' }), ['A', 'C', 'D', 'E']);
});
