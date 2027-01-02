// 「一張圖看完」寫了什麼（js/core/overview.js）。離線可跑。
// 圖會傳給別人、傳出去就改不了，所以盯三件事：和頁面是同一個答案、不洩漏沒說要給的個資、看不到 App 的人也讀得懂。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jargonIn, voiceProblems, yearsWithoutAge } from '../scripts/copy-rules.mjs';
import { buildOverview } from '../js/core/overview.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { buildTopic } from '../js/core/topics.js';
import { lifeAt } from '../js/core/age.js';
import { decadalNow } from '../js/core/ziwei-pattern.js';
import { PAPER } from '../js/ui/palette.js';
import { crowd } from './helpers/people.js';
import { overviewOf, WHO } from './helpers/overview.js';
import { stringsOf, youLines } from './helpers/you-lines.js';

const DEC = { y: 2026, m: 12, d: 27 }; // 年底：今年的流年剩不到三個月
const JAN = { y: 2027, m: 1, d: 10 }; // 隔年 1 月、立春前：月曆是 2027 年，流年還是 2026
const JUN = { y: 2026, m: 6, d: 15 };
const DAYS = { 年底: DEC, 隔年一月: JAN, 年中: JUN };

/** 每一位、每一天都排一次（後面每一條都用同一批，不重算） */
const ALL = [];
for (const [who, p] of Object.entries(WHO)) for (const [when, today] of Object.entries(DAYS)) ALL.push({ at: `${who}・${when}`, who, p, today, ...(await overviewOf(p, today)) });
// 72 位虛構人物都排年底。後面幾位的那一年：前三位好幾家點名的事和時間軸要注意的事是同一件（「變動」和「生活變動」、「感情」和「感情與伴侶」）；
// 再六位同一件事又旺又要留意（大人的感情、孩子的讀書、長輩的伴侶、人際、錢、工作各一位；864 格量到 36 格，少見但六種都有）；
// 最後三位一格要留意的超過三件（明年有出門安全、今年表上標守的三件加出門安全）、長輩今年好幾家都指到「工作」
const crowdDec = [];
for (const [k, y, today = { y, m: 6, d: 15 }] of [...Array.from({ length: 72 }, (_, i) => [i, 2026, DEC]), [54, 2025], [8, 2029], [26, 2028], [37, 2026], [69, 2026], [10, 2029], [26, 2029], [36, 2027], [53, 2027], [36, 2025], [7, 2026], [13, 2026]]) {
  const p = { name: '某某', ...crowd(k) };
  crowdDec.push({ at: `${p.who}・${y}`, p, today, ...(await overviewOf(p, today)) });
}
/** 第一張（重點）上的字：第二張是依據，可以有術語 */
const front = ({ chart, ...rest }) => stringsOf(rest).map(([, t]) => t);

test('每一種人、每一段時間都排得出來：沒有壞掉的字、不猜、不用術語、年份帶歲數', () => {
  for (const { at, spec, p } of [...ALL, ...crowdDec]) {
    for (const [path, t] of stringsOf(spec)) assert.doesNotMatch(t, /undefined|null|NaN|\[object/, `${at}${path}：${t}`);
    for (const t of front(spec)) {
      assert.deepEqual(voiceProblems(t), [], `${at}：${t}`);
      assert.deepEqual(jargonIn(t), [], `${at}：${t}`);
      // 頁尾是排圖的日期，不是命理的年份
      if (t !== spec.footer) assert.deepEqual(yearsWithoutAge(t.replace(/^跟 \d+ 年一樣/, ''), p.date.y), [], `${at}：${t}`);
    }
    assert.ok(spec.years.length === 2 && spec.areas.length === 4 && spec.table.years.length === 10, at);
  }
});

test('看別人時整張圖不寫「你」（圖不經過畫面層的換名字，要自己換）', () => {
  for (const { at, spec, p } of ALL.filter((x) => !x.p.self)) assert.deepEqual(youLines(spec), [], `${at}（${p.name}）`);
  // 看自己用「你」，不寫稱呼（標題除外）
  const me = ALL.find((x) => x.who === '小明').spec;
  assert.equal(me.title, '小明的命盤重點');
  assert.deepEqual(front(me).filter((t) => t.includes('小明')), ['小明的命盤重點']);
  // 現在的句子都已經帶名字；以後哪一段寫了「你」，圖上也要換掉（「你們」、引號裡的照舊）
  const { p, prof, C, input, today, syn } = ALL.find((x) => x.who === '媽媽');
  const later = { ...syn, closing: '你先把身體顧好：你們兩個一起去。', brief: { ...syn.brief, fix: '「你先說」這種話少講，你會輕鬆很多。' } };
  const spec = buildOverview({ p, input, opts: { today, mayaCount: 'dreamspell' }, prof, C, synOf: () => later });
  assert.equal(spec.closing, '媽媽先把身體顧好：你們兩個一起去。');
  assert.equal(spec.fix, '「你先說」這種話少講，媽媽會輕鬆很多。');
});

test('匿名：沒有名字、生日、時辰，不附命盤；標籤合起來也推不出生日；句子是用「你」重寫的，不是遮掉名字', async () => {
  for (const { at, p, anon, today } of [...ALL, ...crowdDec]) {
    const text = JSON.stringify(anon);
    for (const n of [p.name, p.fullName].filter(Boolean)) assert.ok(!text.includes(n), `${at}：匿名版還有「${n}」`);
    assert.equal(anon.chart, null, `${at}：命盤那一張看得出生日和時辰`);
    assert.doesNotMatch(text, /某人/, at);
    const { m, d } = p.date;
    assert.doesNotMatch(text, new RegExp(`(?<!\\d)${m}\\/${d}(?!\\d)|${m} ?月 ?${d} ?日`), `${at}：匿名版寫著生日`);
    if (p.time) assert.ok(!text.includes(`${String(p.time.h).padStart(2, '0')}:${String(p.time.mi).padStart(2, '0')}`), `${at}：匿名版寫著時辰`);
    // 只留生肖和星座：再寫日主五行、生命靈數，那個月只剩一兩天對得上
    assert.equal(anon.tags.length, 2, `${at}：${anon.tags}`);
    assert.doesNotMatch(text, /生命靈數|五行屬/, at);
    // 和「看自己」排出來的同一份字：匿名不能把意思換掉
    const self = (await overviewOf({ ...p, self: true }, today)).spec;
    const { title, tags, chart, ...rest } = self;
    // 立春到過年之間出生的人，生肖後面的另一種算法只寫在有名字的那一張：匿名的寫了，等於說生日在哪兩三個星期
    assert.doesNotMatch(text, /照(過年|立春)算/, at);
    assert.deepEqual(anon, { title: '命盤重點', tags: [tags[0].replace(/（照(過年|立春)算屬.）$/, ''), tags[1]], chart: null, ...rest }, at);
  }
});

test('十年表：整體和人生時間軸同一個等級；每件事只標專題頁點名的年份（旺最多三年、守最多兩年）', () => {
  for (const { at, spec, C, prof, p, today, input } of [...ALL, ...crowdDec]) {
    const { table } = spec;
    const years = table.years.map((y) => y.year);
    assert.deepEqual(years, C.years.slice(0, 10), at);
    const line = buildLifeline({ bazi: prof.bazi, ziwei: prof.ziwei, natal: prof.natal, birth: input.date, today, gender: p.gender, mayaCount: 'dreamspell', from: years[0], years: 10 });
    assert.deepEqual(table.rows[0].cells.map((c) => c.text), line.years.map((y) => y.level), `${at}：整體`);
    for (const r of table.rows.slice(1)) {
      const y = buildTopic(r.id, C, { name: '你' }).years;
      const marks = (tone) => years.filter((_, i) => r.cells[i].tone === tone);
      // 年底時表從明年排起，健康點名的今年寫在「今年」那一格
      const sorted = (list) => list.map((x) => x.year).filter((n) => years.includes(n)).sort((a, b) => a - b);
      assert.deepEqual(marks(1), sorted(y.good), `${at}・${r.label}：旺的年份和專題頁不一樣`);
      assert.deepEqual(marks(-1), sorted(y.care.filter((x) => !y.good.some((g) => g.year === x.year))), `${at}・${r.label}：要守的年份和專題頁不一樣`);
      assert.ok(marks(1).length <= 3 && marks(-1).length <= 2, `${at}・${r.label}：標太多年，分不出哪一年要緊`);
      if (r.id === 'health') assert.ok(r.cells.every((c) => c.text === '' || c.text === '顧'), `${at}：健康沒有「旺」，寫「顧」`);
    }
    assert.match(table.note, /旺.*守.*顧/, '表怎麼讀要寫在圖上');
  }
});

test('最順、最要守的年份：列出來的都是同一個等級，而且就是表上那一格', () => {
  let named = 0;
  for (const { at, spec: { table } } of [...ALL, ...crowdDec]) {
    const WORD = { 最順: '順', 比較順: '偏順', 最要守: '守', 比較要守: '偏守' };
    for (const x of [table.best, table.worst].filter(Boolean)) {
      for (const [, y] of x.years.matchAll(/(\d{4})（/g)) {
        const i = table.years.findIndex((r) => r.year === Number(y));
        assert.equal(table.rows[0].cells[i].text, WORD[x.word], `${at}：${x.word} ${x.years}`);
        named += 1;
      }
    }
  }
  assert.ok(named > 100, '真的有年份可以比');
});

// 圖上「機會」和「留意」的叫法，哪些其實是同一件事（warning-focus.js 的 label）。置產和生活變動不算（買房、搬家本來就是變動）；
// 和家人與住所算：一邊說宜搬家、一邊說搬家先評估，不講明就像兩個答案
const SAME = { 置產: ['家人與住所'], 居家: ['家人與住所'], 財運: ['錢財'], 零用錢: ['零用錢'], 感情: ['感情與伴侶', '伴侶與家人'], 貴人: ['人際', '交友'], 人際: ['人際'], 交友: ['交友'], 讀書: ['學業與同學'], 工作: ['工作'], 手上的事: ['手上的事'], 變動: ['生活變動'], 家庭: ['家人與住所'], 健康: ['身體健康'] };
// 表上標「守」「顧」的那一列，在「留意」叫什麼
const GUARD = { 財運: ['錢財'], 感情: ['感情與伴侶', '伴侶與家人'], 貴人: ['人際', '交友'], 置產: ['家人與住所'], 居家: ['家人與住所'], 讀書: ['報名資料', '文件合約'], 考試: ['文件合約'], 學習: ['文件合約'], 健康: ['身體健康'] };
const plain = (t) => t.replace(/（.*/, '');
test('今年、明年兩格：表上標旺、標守的都寫得到；同一件事又旺又要留意時，講明怎麼並存；同一項不寫兩次；兩年建議一樣時第二格不重抄', () => {
  const seen = { both: 0, same: 0, mixed: new Set(), marked: 0, more: 0, safe: 0, elder: 0 };
  for (const { at, spec, syn, p, today } of [...ALL, ...crowdDec]) {
    assert.deepEqual(spec.years.map((y) => Number(y.label.slice(0, 4))), [today.y, today.y + 1], at);
    for (const y of spec.years) {
      const where = `${at}：${y.label} 機會「${y.chance}」、留意「${y.care}」`;
      const [chance, care] = [y.chance, y.care].map((t) => (t ? t.split('、') : []));
      const guard = care.map(plain);
      assert.equal(new Set([...chance, ...care]).size, chance.length + care.length, where);
      for (const c of guard) assert.ok(!(SAME[c] || []).some((x) => x !== c && guard.includes(x)), `${where}：同一件事寫兩次`);
      // 又旺又要留意：括號裡講怎麼並存；沒有這種事的不加括號
      const hot = chance.flatMap((c) => SAME[c] || []);
      care.forEach((c, i) => {
        const rising = hot.includes(guard[i]);
        if (rising) { seen.mixed.add(guard[i]); assert.match(c, /（.+，.+）$/, `${where}：同一件事兩邊都寫，沒講怎麼並存`); }
        if (!rising) assert.equal(c, guard[i], `${where}：機會沒有寫，括號不知道在講什麼`);
      });
      // 同一張圖上的表：那一年標旺、標守、標顧的，這一格一定要有，幾件都列
      const year = Number(y.label.slice(0, 4));
      const col = spec.table.years.findIndex((t) => t.year === year);
      const must = new Set(['意外與出門安全']);
      if (col >= 0) for (const r of spec.table.rows.slice(1)) {
        const { tone, text } = r.cells[col];
        if (!tone) continue;
        const [list, words] = tone > 0 ? [chance, [r.label]] : [guard, GUARD[r.label]];
        seen.marked += 1;
        assert.ok(words.some((w) => list.includes(w)), `${where}：表上${r.label}標「${text}」`);
        if (tone < 0) words.forEach((w) => must.add(w));
      }
      // 出門安全切掉的話整張圖都看不到：那一年有就一定列
      const row = spec.decade.find((d) => d.label === y.label);
      if (row && row.care.includes('意外與出門安全')) { seen.safe += 1; assert.ok(guard.includes('意外與出門安全'), `${where}：出門安全沒列`); }
      // 其他的（好幾家都指到的除外）只補到三件：這一格要一眼看完
      const extra = guard.filter((c) => !must.has(c)).length - (year === today.y ? syn.brief.care.length : 0);
      if (guard.length > 3) { seen.more += 1; assert.ok(extra <= 0, `${where}：超過三件了還在補`); }
      // 長輩的「工作」叫「手上的事」（和留意那邊同一個叫法）
      if (lifeAt(p.date.y, year) === 'old') { assert.ok(!chance.includes('工作'), where); if (chance.includes('手上的事')) seen.elder += 1; }
      if (chance.length && care.length) seen.both += 1;
    }
    const [a, b] = spec.years;
    if (a.level === b.level && /一樣的走法/.test(b.text)) seen.same += 1;
    assert.notEqual(a.text, b.text, `${at}：左右兩格一字不差`);
  }
  assert.ok(seen.both > 20 && seen.same > 3 && seen.marked > 100 && seen.more && seen.safe > 5 && seen.elder, `樣本要夠：${JSON.stringify(seen)}`);
  assert.deepEqual([...seen.mixed].sort(), ['人際', '伴侶與家人', '學業與同學', '家人與住所', '工作', '感情與伴侶', '錢財'].sort(), '又旺又要留意的每一種都有人碰到');
});

test('財運、感情那幾列和專題頁同一句，開頭不再重複名字；孩子的財運講明是長大後，長輩把健康放最前面', () => {
  for (const { at, spec, C, p, today } of [...ALL, ...crowdDec]) {
    const life = lifeAt(p.date.y, today.y);
    const who = p.self ? '你' : p.name;
    const want = { work: ['財運', '感情', '貴人', '健康'], young: ['讀書', '貴人', '健康', '財運'], old: ['健康', '財運', '感情', '貴人'] }[life];
    assert.deepEqual(spec.areas.map((a) => a.label), want, at);
    const ID = { 財運: 'money', 感情: 'love', 貴人: 'helpers', 健康: 'health', 讀書: 'study' };
    for (const a of spec.areas) {
      const full = buildTopic(ID[a.label], C, { name: who }).verdict;
      const text = a.text.replace(/^長大後：/, '');
      assert.ok(full === text || full === `${who}${text}` || full === `${who}的${text}` || full === `${who}是${text}`, `${at}・${a.label}：「${a.text}」不是專題頁的「${full}」`);
      assert.equal(a.text.startsWith('長大後：'), life === 'young' && a.label === '財運', `${at}：${a.text}`);
      assert.ok(!a.text.startsWith(who), `${at}：每一列都從名字開始，手機上多佔一行：${a.text}`);
    }
    // 孩子的表不排財運、感情、置產：專題從 18 歲起才排，和表上的年份對不起來
    const rows = spec.table.rows.map((r) => r.id);
    assert.equal(rows.includes('money'), life !== 'young', at);
  }
});

test('命盤那一張：四柱、五行、十二宮、姓名照實寫，凶就寫凶；少填的寫清楚少看什麼', () => {
  const at = (who) => ALL.find((x) => x.who === who && x.today === DEC);
  const { spec: { chart, gap }, prof } = at('王小明');
  assert.equal(chart.born, '1990 年 8 月 15 日 06:20');
  assert.match(chart.lunar, /^農曆/);
  assert.match(chart.sky, /^太陽獅子座・月亮.+座・上升.+座$/);
  assert.deepEqual(chart.pillars.map((x) => x.gan + x.zhi), prof.bazi.pillars.map((x) => x.gan + x.zhi));
  assert.deepEqual(Object.fromEntries(chart.wuxing.map((w) => [w.wx, w.n])), { ...prof.bazi.wuxing.withHidden });
  assert.equal(chart.palaces.length, 12);
  assert.equal(new Set(chart.palaces.map((c) => `${c.row},${c.col}`)).size, 12, '每一宮一格，不會疊在一起');
  assert.deepEqual(chart.palaces.filter((c) => c.now).map((c) => c.name), [prof.ziwei.palaces[decadalNow(prof.ziwei).index].name]);
  assert.equal(chart.naming.chars.map((c) => c.char).join(''), '王小明');
  assert.equal(gap, '');
  // 使用者給的範例圖把 9 畫（凶）寫成「吉」、27 畫（吉凶參半）寫成「大吉」：吉凶照 81 數理，好壞的顏色跟著字走
  for (const { spec } of ALL.filter((x) => x.spec.chart.naming)) {
    for (const g of spec.chart.naming.grids) assert.equal(g.tone, /凶/.test(g.grade) ? (/半|參/.test(g.grade) ? 0 : -1) : /吉/.test(g.grade) ? 1 : 0, `${g.key} ${g.value} ${g.grade}`);
  }
  // 沒有出生時間：時柱空著、沒有十二宮，圖上寫少看了什麼
  const jie = at('阿傑').spec;
  assert.deepEqual([jie.chart.pillars[3].gan, jie.chart.palaces, jie.chart.naming], ['', null, null]);
  assert.match(jie.chart.born, /沒填出生時間$/);
  assert.match(jie.gap, /^沒填出生時間：/);
  assert.ok(at('阿芳').spec.gap && !at('阿芳').spec.lucky.some((l) => l.label === '吉方'), '沒填性別算不出吉方，不猜');
});

test('立春到過年之間出生：印章、標籤照排盤設定的那一種；寫名字的那一張註明另一種，命盤上的農曆行不和印章打架', async () => {
  const today = { y: 2027, m: 1, d: 2 };
  const BABY = { date: { y: 2026, m: 2, d: 10 }, time: { h: 10, mi: 0 }, gender: '女', name: '小芽' };
  for (const [animalYear, mine, other] of [['normal', '蛇', '照立春算屬馬'], ['exact', '馬', '照過年算屬蛇']]) {
    const { spec, anon } = await overviewOf({ ...BABY, animalYear }, today);
    assert.deepEqual([spec.seal, spec.tags[0], spec.chart.lunar], [mine, `屬${mine}（${other}）`, `農曆乙巳年臘月廿三・${other}`]);
    assert.deepEqual([anon.seal, anon.tags], [mine, [`屬${mine}`, '水瓶座']]);
    assert.ok(!JSON.stringify(anon).includes(other));
  }
  // 其他人照舊：農曆年後面寫那一年的生肖
  const { spec } = await overviewOf({ ...WHO.王小明, animalYear: 'exact' }, today);
  assert.deepEqual([spec.seal, spec.tags[0], spec.chart.lunar], ['馬', '屬馬', '農曆庚午年（馬）六月廿五']);
});

test('時辰是推測的：命盤上標出來，也寫只能參考', async () => {
  const { spec } = await overviewOf({ ...WHO.王小明, timeGuess: { by: 'quiz' } }, DEC);
  assert.match(spec.chart.born, /06:20（推測）$/);
  assert.match(spec.gap, /^出生時間是推測的：/);
});

test('幸運色每一個名字都有色票：少一個，圖上的小圓會是透明的', () => {
  const names = new Set();
  for (const { spec } of [...ALL, ...crowdDec]) for (const l of spec.lucky) for (const c of l.colors || []) names.add(c);
  assert.ok(names.size >= 8, `五行的顏色都要出現過：${[...names]}`);
  for (const c of names) assert.match(PAPER.swatch[c] || '', /^#[0-9a-f]{6}$/, c);
});

test('老師叮嚀就是綜合解讀那一句；八字排不出來時不畫（回傳 null），不交出空白的圖', () => {
  for (const { at, spec, syn } of ALL) assert.equal(spec.closing, syn.closing, at);
  const { p, prof, C, input } = ALL[0];
  const base = { p, input, opts: { today: DEC }, C, synOf: () => { throw new Error('不該算到這裡'); } };
  assert.equal(buildOverview({ ...base, prof: { ...prof, bazi: null } }), null);
  assert.equal(buildOverview({ ...base, prof: { ...prof, natal: { ok: false } } }), null);
});
