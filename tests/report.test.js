// 「整本報告」寫了什麼（js/core/report.js）。離線可跑。
// 報告離開 App 以後只剩紙上的字，所以盯四件事：和頁面是同一個答案、紙上點不到的指引都拿掉、攤開印在一起不重複、
// 不洩漏沒說要給的個資。排版（字不超出、不相疊）在 report-pdf.test.js。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jargonIn, voiceProblems, yearsWithoutAge } from '../scripts/copy-rules.mjs';
import { FEATURES } from '../js/core/find-index.js';
import { lifeAt } from '../js/core/age.js';
import { topicBasis } from '../js/core/master-basis.js';
import { basisText } from '../js/core/sources.js';
import { buildTopic } from '../js/core/topics.js';
import { youTo } from '../js/core/you-name.js';
import { workOf } from '../js/views/career-of.js';
import { WHO } from './helpers/overview.js';
import { crowd } from './helpers/people.js';
import { reportOf } from './helpers/report.js';
import { stringsOf, youLines } from './helpers/you-lines.js';

const DAYS = { 年底: { y: 2026, m: 12, d: 27 }, 隔年一月: { y: 2027, m: 1, d: 10 }, 年中: { y: 2026, m: 6, d: 15 } };
/** 每一位、每一天都排一次（後面每一條都用同一批，不重算） */
const ALL = [];
for (const [who, p] of Object.entries(WHO)) for (const [when, today] of Object.entries(DAYS)) ALL.push({ at: `${who}・${when}`, who, p, today, ...(await reportOf(p, today)) });
for (let k = 0; k < 72; k += 1) {
  const p = { ...crowd(k), name: '某某' };
  const today = Object.values(DAYS)[k % 3];
  ALL.push({ at: `${p.who}・${today.y}/${today.m}`, who: '', p, today, ...(await reportOf(p, today)) });
}
const JOBS = { current: 'accountant', targets: ['tax', 'ai_builder', 'creator'] };
// 「你的狀況」填過的人（工作頁最上面那幾格）：多一段建議路線；沒在上班的不講升遷
const WORKERS = [];
for (const [at, p] of [
  ['上班、想換', { ...WHO.王小明, career: JOBS }],
  ['待業', { ...WHO.王小明, career: { current: 'jobless', targets: ['tax'] } }],
  ['軍職', { ...WHO.王小明, career: { current: 'mil_admin', svcYears: '12' } }],
  // 性格測驗也做過：個性、財運、工作都會多一家的看法
  ['做過測驗', { ...WHO.林小美, career: { current: 'swe', targets: ['product'] }, quiz: { riasec: { R: 30, I: 40, A: 75, S: 60, E: 80, C: 20 }, big5: { E: 72, A: 55, C: 35, S: 50, O: 70 } } }],
]) WORKERS.push({ at, p, today: DAYS.年底, ...(await reportOf(p, DAYS.年底)) });

/** 印在紙上給人讀的字（最後一頁的「依據」可以有術語，命盤那一頁本來就是術語） */
const body = (r) => stringsOf({ chapters: r.chapters, decade: r.decade, guard: r.guard });
const chapter = (r, id) => r.chapters.find((c) => c.id === id);
const letters = (t) => t.replace(/[^\p{L}\p{N}]/gu, '');

test('每一種人、每一段時間都排得出來：沒有壞掉的字、不猜、不用術語、年份帶歲數、標點成對', () => {
  for (const { at, p, report } of [...ALL, ...WORKERS]) {
    for (const [path, t] of stringsOf(report)) assert.doesNotMatch(t, /undefined|null|NaN|\[object/, `${at}${path}：${t}`);
    for (const [path, t] of body(report)) {
      if (/\.(id|tone)$/.test(path)) continue;
      const where = `${at}${path}：${t}`;
      assert.deepEqual(voiceProblems(t), [], where);
      assert.deepEqual(jargonIn(t), [], where);
      // 宮名不在共用的術語清單裡（紫微工具本來就在講 12 宮），可是這幾章沒有教過宮位：
      // 以前財運寫「財帛宮有卡關的星：每月記帳…」，81 位虛構人物有 24 位印出來
      assert.doesNotMatch(t, /(?:財帛|田宅|夫妻|官祿|疾厄|遷移|福德|子女|父母|兄弟|僕役)宮/, where);
      assert.deepEqual(yearsWithoutAge(t.replace(/^跟 \d+ 年一樣/, ''), p.date.y), [], where);
      // 拿掉半句以後留下的標點：「。。」「；。」、只剩一半的括號
      assert.doesNotMatch(t, /。。|；。|，。|：。|、。|，，|；；|「」|（）|；$/, where);
      for (const [a, b] of ['「」', '（）']) assert.equal(t.split(a).length, t.split(b).length, where);
    }
  }
});

test('紙上點不到的指引都拿掉：App 的頁名、「看「…」」「用「…」」、叫人回來做測驗；拿掉的只有那半句，做法留著', () => {
  const names = new Set(FEATURES.map((f) => f.name.replace(/（.*/, '')));
  const pointing = (t) => /→|按「|點「|打開「|這一頁|頁面|右上|下面的|往下滑|App|這份測驗/.test(t) || [...t.matchAll(/「([^「」]+)」/g)].some(([, w]) => names.has(w) || w === '綜合推薦');
  let raw = 0;
  for (const { at, report, C, p } of [...ALL, ...WORKERS]) {
    for (const [path, t] of body(report)) assert.ok(!pointing(t), `${at}${path}：${t}`);
    for (const id of ['money', 'love', 'helpers', 'home', 'study', 'health']) {
      const m = buildTopic(id, C, { name: p.self ? '你' : p.name });
      raw += [...m.points.map((x) => x.so), ...m.remedies.flatMap((r) => r.steps)].filter((t) => t && pointing(t)).length;
    }
  }
  // 頁面上真的有這種句子（不是素材本來就沒有才過）
  assert.ok(raw > 50, `頁面上的指引 ${raw} 句`);
  // 只拿掉指路的半句：置產的第三步「房子的方位、擺設：看「開運佈置」…」整句不見，前兩步照印
  const [home] = ALL.filter((x) => x.at === '王小明・年底').map((x) => chapter(x.report, 'home').steps);
  assert.deepEqual(home[0].steps, ['頭期款以外，留 6 個月的房貸和生活費當緩衝，再決定買多大。', '房貸月付控制在收入的三分之一以內。']);
});

test('每一章和專題頁同一個答案：標籤、斷語、結論、叮嚀一字不差，做法不是印了就是前面講過；少印的一點只有瑪雅那一點', () => {
  let maya = 0;
  let again = 0;
  for (const { at, p, C, report } of [...ALL, ...WORKERS]) {
    const who = p.self ? '你' : p.name;
    const say = (t) => youTo(t, who);
    const book = letters(body(report).map(([, t]) => t).join('｜'));
    for (const c of report.chapters.filter((x) => x.id !== 'self' && x.id !== 'work')) {
      const m = buildTopic(c.id, C, { name: who });
      const where = `${at}・${c.title}`;
      assert.deepEqual([c.badge, c.verdict, c.closing, c.lead], [m.badge, say(m.verdict), say(m.closing), say(m.lead || '')], where);
      const gone = m.points.filter((x) => !x.inVerdict && !c.points.some((y) => y.claim === say(x.claim)));
      for (const x of gone) assert.match(x.because, /^瑪雅曆的支持位/, `${where}：少印了「${x.claim}」`);
      maya += gone.length;
      assert.deepEqual(c.points.map((x) => [x.tone, x.claim]), m.points.filter((x) => !x.inVerdict && !gone.includes(x)).map((x) => [x.tone, say(x.claim)]), where);
      // 做法：印在自己這一章，或前面已經印過同一句；指到別頁的半句不印（上一條測試）
      for (const x of m.points.filter((y) => !gone.includes(y))) {
        const own = c.points.find((y) => y.claim === say(x.claim));
        if (own ? own.so : c.todo.length) continue;
        const kept = letters(say(x.so).split(/(?<=[；。])/).filter((t) => !/看「/.test(t)).join('')).replace(/^.{0,14}?：/, '');
        assert.ok(book.includes(kept), `${where}：「${x.claim}」的做法不見了：${x.so}`);
        again += 1;
      }
    }
  }
  assert.ok(maya > 10 && again > 0, `瑪雅那一點 ${maya} 位、前面講過的做法 ${again} 句：樣本要夠`);
});

/** 工作頁的兩份：適合什麼工作（fit）、老師總評（total） */
const workPage = (x) => workOf(x.cr, x.person, x.p.self ? '你' : x.p.name);
test('工作那一章和工作頁同一個答案：斷語、工作清單照「適合什麼工作」，時機照老師總評，升官年照工作運；帶人看頁面選項的點不印', () => {
  const seen = { promo: 0, share: 0, path: 0, when: 0 };
  for (const x of [...ALL, ...WORKERS]) {
    const { at, p, today, report } = x;
    const say = (t) => youTo(t, p.self ? '你' : p.name);
    const c = chapter(report, 'work');
    const w = workPage(x);
    assert.equal(!!c, !!w, at);
    if (!c) continue;
    const { fit, total, promo } = w;
    assert.deepEqual([c.verdict, c.badge, c.promo], [say(fit.verdict), fit.badge, say(promo)], at);
    // 小標題照今年的年紀段：孩子還沒有工作、長輩不叫人找工作
    const life = lifeAt(p.date.y, today.y);
    assert.deepEqual(c.jobs, {
      title: { work: '具體的工作', young: '將來可以做的工作', old: '可以做的事' }[life],
      list: fit.picks.map((j) => ({ ...j, label: say(j.label), items: j.items.map(say) })),
    }, at);
    seen[life] = (seen[life] || 0) + 1;
    // 結論：深入說明裡不是測驗、不是工作清單的每一點，再加總評的時機
    const when = total.points.filter((y) => y.kind === 'when');
    assert.deepEqual(c.points.map((y) => y.claim), [...fit.points.filter((y) => !y.kind && !y.inVerdict), ...when].map((y) => say(y.claim)), at);
    seen.when += when.length;
    // 建議路線：填過「你的狀況」才有，第一步到最後一步照順序
    const path = total.points.some((y) => y.kind === 'path') ? total.remedies[0] : null;
    if (path) {
      seen.path += 1;
      const mine = c.steps.find((r) => r.title === path.title);
      assert.ok(mine && mine.steps.length >= 2, `${at}：建議路線沒有印`);
      assert.deepEqual(mine.steps, path.steps.map(say).filter((t) => mine.steps.includes(t)), `${at}：步驟的順序`);
    }
    // 升官年只有上班年紀才講；沒填出生時間時講明幾成的時辰是這樣
    if (life !== 'work') assert.equal(c.promo, '', `${at}：${c.promo}`);
    if (c.promo) seen.promo += 1;
    if (/的時辰是這樣/.test(c.promo)) seen.share += 1;
  }
  const promoOf = (at) => chapter((WORKERS.find((x) => x.at === at) || ALL.find((x) => x.at === at)).report, 'work').promo;
  assert.deepEqual([promoOf('待業'), !!promoOf('上班、想換'), !!promoOf('王小明・年底')], ['', true, true], '同一個人，待業就不講升官年');
  assert.ok(seen.promo > 10 && seen.share > 0 && seen.path === WORKERS.length && seen.when > 30 && seen.young > 3 && seen.old > 3, JSON.stringify(seen));
});

test('前面講過的「怎麼做」不印第二次；步驟標題底下不會空著；「不能取代醫療」一章寫一次', () => {
  for (const { at, report } of [...ALL, ...WORKERS]) {
    const seen = new Set();
    for (const c of report.chapters) {
      assert.ok(c.steps.every((r) => r.title && r.steps.length), `${at}・${c.title}：步驟是空的`);
      const doctor = [...c.steps.flatMap((r) => r.steps), ...c.notes].filter((t) => t.includes('不能取代醫療'));
      assert.ok(doctor.length <= 1 && (c.id !== 'health' || doctor.length === 1), `${at}・${c.title}：「不能取代醫療」寫了 ${doctor.length} 次`);
      for (const t of [...c.todo, ...c.points.map((x) => x.so), ...c.steps.flatMap((r) => r.steps)].filter(Boolean)) {
        const k = letters(t);
        assert.ok(!seen.has(k), `${at}・${c.title}：「${t}」印了兩次`);
        seen.add(k);
      }
    }
  }
  // 財運和置產的做法有一句一模一樣（把錢慢慢換成看得到的資產）：只印在前面那一章
  const same = '把錢慢慢換成看得到的資產（房子、定存、長期投資），讓財庫發揮作用。';
  const both = ALL.filter((x) => ['money', 'home'].every((id) => buildTopic(id, x.C, { name: '你' }).points.some((y) => y.so === same)));
  assert.ok(both.length > 0, '沒有人碰得到就測不到');
  for (const { at, report } of both) assert.equal(body(report).filter(([, t]) => t === same).length, 1, at);
});

// 頁面上結論和做法分開放、一次只看一個專題，重複不明顯；印在一起就是同一句話連看兩遍。2026-12-28 重現（81 位虛構人物）：
// 兩個本錢都寫「面試、談升遷時舉具體的例子講」74 位、「弄懂「為什麼」記得最牢」結論和做法各寫一次 35 位、
// 感情「很會照顧人，也別忘了讓自己被照顧」下面接「很會照顧人：也要讓自己被照顧…」、做法清單同一件事兩種年紀寫一樣的小句 8 位
const clauses = (t) => String(t || '').split(/[；，。：！？]/).map(letters).filter((x) => x.length >= 7);
/** 兩字一組，短的那句有幾成出現在長的裡（「照計畫走就會成功」和「照計畫表執行就會成功」是同一句換字講）；太短的不比；年份、歲數、引號裡的名稱不算 */
const pairs = (t) => { const s = letters(t.replace(/「[^」]*」/g, '')).replace(/\d+歲?/g, ''); return new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2))); };
const alike = (a, b) => { const [S, L] = [pairs(a), pairs(b)].sort((x, y) => x.size - y.size); return S.size < 5 ? 0 : [...S].filter((x) => L.has(x)).length / S.size; };

test('同一章不把一句話講兩次：斷語、章首做法、重點、步驟裡沒有一樣的小句；做法不是把結論換個字再說一次；做法清單同一件事不重複', () => {
  let compared = 0;
  for (const { at, p, C, report } of [...ALL, ...WORKERS]) {
    // 報告印的時候會自己拿掉整句一樣的做法，看不出來源又重複了：讀書的步驟直接看專題頁那一份（以前第一步就是讀書個性那一點的做法）
    const study = buildTopic('study', C, { name: p.self ? '你' : p.name });
    assert.deepEqual(study.remedies.flatMap((r) => r.steps).filter((t) => study.points.some((x) => x.so && x.so.includes(t))), [], `${at}・讀書的步驟`);
    for (const c of report.chapters) {
      const where = `${at}・${c.title}`;
      const seen = new Map();
      // 叮嚀不比：「早點看醫生」這種安全的話可以講兩次，其他的 lintMaster（restated）已經擋了
      const lines = [['斷語', c.verdict], ...c.todo.map((t) => ['章首做法', t]), ...c.points.flatMap((x) => [['結論', x.claim], ['做法', x.so]]), ...c.steps.flatMap((r) => r.steps.map((t) => ['步驟', t]))];
      for (const [kind, t] of lines) for (const k of clauses(t)) {
        // 本錢那兩點引用斷語講過的名稱（本錢是「…」），要指得出是哪一個
        if (kind === '章首做法' && t.includes(`「${k}」`)) continue;
        assert.ok(!seen.has(k), `${where}：「${k}」在${seen.get(k)}和${kind}各講一次`);
        seen.set(k, kind);
      }
      const twice = (a, b, most, what) => { compared += 1; assert.ok(alike(a, b) < most, `${where}：${what}：${a} ⇄ ${b}`); };
      for (const x of c.points) if (x.so) twice(x.claim, x.so, 0.5, '做法把結論再說一次');
      for (const t of c.todo) twice(t, c.verdict, 0.4, '章首做法把斷語再說一次');
      const each = (list, most, what) => list.forEach((a, i) => list.slice(i + 1).forEach((b) => twice(a, b, most, what)));
      each(c.points.map((x) => x.claim), 0.55, '兩個結論是同一句');
      each([...c.todo, ...c.points.map((x) => x.so).filter(Boolean), ...c.steps.flatMap((r) => r.steps)], 0.45, '兩個做法是同一句');
    }
    // 十年裡跨過 18 歲、60 歲的人，同一件事列兩種做法：第二種只講不一樣的
    const guard = report.guard.flatMap((g) => clauses(g.text));
    assert.deepEqual(guard.filter((k, i) => guard.indexOf(k) !== i), [], `${at}・做法清單`);
  }
  assert.ok(compared > 10000, `只比了 ${compared} 對`);
});

test('章節照年紀排：孩子先讀書、沒有感情和置產，財運寫明從 18 歲起；長輩先健康，工作講適合做的事', () => {
  const of = (at) => ALL.find((x) => x.at === at).report.chapters;
  assert.deepEqual(of('王小明・年底').map((c) => c.title), ['個性與功課', '工作', '財運', '感情', '貴人', '置產', '考試與進修', '健康']);
  const kid = of('小寶・年底');
  assert.deepEqual(kid.map((c) => c.title), ['個性', '讀書', '貴人', '健康', '將來的工作', '長大後的財運']);
  assert.match(kid.at(-1).lead, /18 歲/);
  const old = of('阿嬤・年底');
  assert.deepEqual(old.map((c) => c.title), ['個性', '健康', '財運', '感情', '貴人', '居家', '學習', '適合做的事']);
  // 大人的「怎麼發揮」就是斷語的「宜做…的工作」，不重講；孩子和長輩另外寫
  assert.ok(of('王小明・年底')[0].traits.every((t) => t.use === '') && old[0].traits.every((t) => t.use));
  for (const { at, report } of ALL) for (const t of report.chapters[0].traits) assert.ok(t.edge && t.risk && t.fix.length, `${at}：${t.label}`);
});

// 做法清單的順序（同一格裡是同一件事在不同年紀的叫法）
const GUARD_ORDER = [['意外與出門安全'], ['身體健康'], ['家人與住所'], ['錢財', '零用錢'], ['感情與伴侶', '伴侶與家人', '心情'], ['工作', '手上的事', '學業與同學'], ['生活變動'], ['人際', '交友'], ['文件合約', '報名資料']];
/** 「錢財（進得來，也出得快）」→「錢財」 */
const plain = (c) => c.replace(/（.*/, '');

test('未來 10 年一年一列：等級照人生時間軸；要留意的事每一件下面都有做法；沒有空列，走法不重抄', () => {
  let filled = 0;
  for (const { at, report } of ALL) {
    const { decade, guard, table, years } = report;
    assert.deepEqual(decade.map((y) => Number(y.label.slice(0, 4))), table.years.map((y) => y.year), at);
    assert.deepEqual(decade.map((y) => y.level), table.rows[0].cells.map((c) => c.text), at);
    const said = new Set();
    for (const y of decade) {
      const where = `${at}：${y.label}`;
      assert.ok(y.text || y.chance || y.care, `${where}是空的一列`);
      // 今年、明年和「今年、明年」那一塊同一份（那一塊要留意的事補到三件就不再補）
      const near = years.find((n) => n.label === y.label);
      if (near) { assert.equal(near.chance, y.chance, where); assert.ok(y.care.startsWith(near.care), `${where}：${y.care}；那一塊寫 ${near.care}`); }
      // 留意的事都查得到怎麼做（同一件事只寫一次；今年那一格另外加的主題，做法在那一章）
      if (!near) for (const c of y.care.split('、').filter(Boolean)) { filled += 1; assert.ok(guard.some((g) => plain(g.label) === plain(c)), `${where}：「${c}」沒有寫怎麼做`); }
      if (y.text && !/一樣的走法/.test(y.text)) { assert.ok(!said.has(y.text), `${where}：走法又抄了一次`); said.add(y.text); }
      const same = y.text.match(/^跟 (\d+) 年一樣/);
      if (same) assert.equal(decade.find((r) => r.label.startsWith(same[1])).level, y.level, where);
    }
    assert.equal(new Set(guard.map((g) => g.text)).size, guard.length, `${at}：同一個做法寫了兩次`);
    // 每一本照同一個順序，安全、身體在最前面；做法對十年都成立，不寫「這幾年」
    const order = guard.map((g) => GUARD_ORDER.findIndex((w) => w.includes(plain(g.label))));
    assert.ok(!order.includes(-1), `${at}：${guard.map((g) => g.label)}`);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), `${at}：${guard.map((g) => g.label)}`);
    for (const g of guard) assert.doesNotMatch(g.text, /這幾年|這一年/, `${at}：${g.label}`);
  }
  assert.ok(filled > 200, `留意的事 ${filled} 件`);
  // 十年裡跨過 18 歲、做法不同的才分兩列並標從幾歲起
  const kid = ALL.find((x) => x.at === '小安・年底').report.guard;
  assert.deepEqual(kid.filter((g) => /家人/.test(g.label)).map((g) => g.label), ['家人與住所', '家人與住所（18 歲起）']);
  assert.equal(kid.filter((g) => /^身體/.test(g.label)).length, 1, '孩子和大人的做法一樣就不分');
});

// 各章點名的那件事，在 10 年那一張叫什麼
const IN_TABLE = {
  good: { money: ['財運'], love: ['感情'], helpers: ['貴人'], home: ['置產', '居家'], study: ['讀書', '考試', '學習'] },
  bad: { money: ['錢財'], love: ['感情與伴侶', '伴侶與家人'], helpers: ['人際', '交友'], home: ['家人與住所'], study: ['文件合約', '報名資料'], health: ['身體健康'] },
};
/** 那一列的「機會」「留意」有哪幾件 */
const itemsOf = (text) => text.split('、').filter(Boolean).map(plain);

test('每一章點名的年份，未來 10 年那一張都有列：旺的在「機會」、要守的在「留意」；沒有哪一章點名的旺不會寫上去', () => {
  // 2026-12-28 看樣張才發現：財運章寫「守財：2030（40 歲）、2033（43 歲）」，10 年那一張這兩年沒寫，反而寫 2031 留意錢財。
  // 各章看流年的十神和紫微四化，那一張的「留意」只看太歲和神煞，兩邊各寫各的
  let named = 0;
  let beyond = 0;
  let running = 0;
  for (const { at, report, today, C } of ALL) {
    const rows = new Map(report.decade.map((y) => [y.label.slice(0, 4), y]));
    for (const c of report.chapters) for (const x of c.points) {
      const words = (IN_TABLE[x.tone] || {})[c.id];
      if (!words) continue;
      for (const [, year] of x.claim.matchAll(/(\d{4})（/g)) {
        // 年底時那一張從明年排起，健康點名的今年寫在前一頁的「今年」那一格（最多三件，擠滿了才會少）
        const y = rows.get(year) || report.years.find((r) => r.label.startsWith(year));
        if (!y) {
          // 不在這一張上的只有兩種：孩子長大後的財運從 18 歲排起，排到十年之後；隔年 1 月（立春前）健康還列著沒過完的去年流年
          if (Number(year) < today.y) { running += 1; assert.equal(c.id, 'health', `${at}：${x.claim}`); } else { beyond += 1; assert.equal(c.title, '長大後的財運', `${at}：${x.claim}`); }
          continue;
        }
        const said = itemsOf(x.tone === 'good' ? y.chance : y.care);
        const full = !rows.has(year) && said.length === 3;
        assert.ok(full || words.some((w) => said.includes(w)), `${at}：${c.title}點名「${x.claim}」，${y.label}寫的是 機會「${y.chance}」留意「${y.care}」`);
        named += 1;
      }
    }
    // 反過來：「機會」寫的，都是哪一章挑出來的好年份（標題句 40 字放不下會少列一年，所以看 years）；今年另外加好幾家都指到的
    const told = new Set(report.chapters.filter((c) => IN_TABLE.good[c.id]).flatMap((c) => buildTopic(c.id, C, { name: '你' }).years.good.flatMap((y) => IN_TABLE.good[c.id].map((w) => `${y.year}${w}`))));
    for (const y of report.decade) {
      if (report.years.some((n) => n.label === y.label)) continue;
      for (const c of itemsOf(y.chance)) assert.ok(told.has(`${y.label.slice(0, 4)}${c}`), `${at}：${y.label}寫機會「${c}」，沒有哪一章點名這一年`);
    }
  }
  assert.ok(named > 600 && beyond > 0 && running > 0, `點名 ${named} 次、十年以外 ${beyond} 次、去年流年 ${running} 次：樣本要夠`);
});

test('看別人時整本不寫「你」；匿名版沒有名字、生日、時辰，不附命盤，字和「看自己」排出來的同一份', async () => {
  for (const { at, p, report } of ALL.filter((x) => !x.p.self)) assert.deepEqual(youLines(report), [], `${at}（${p.name}）`);
  for (const { at, p, hidden } of [...ALL, ...WORKERS]) {
    const text = JSON.stringify(hidden);
    for (const n of [p.name, p.fullName].filter(Boolean)) assert.ok(!text.includes(n), `${at}：匿名版還有「${n}」`);
    assert.deepEqual([hidden.title, hidden.name, hidden.chart], ['命盤報告', '', null], at);
    assert.doesNotMatch(text, new RegExp(`(?<!\\d)${p.date.m}\\/${p.date.d}(?!\\d)|${p.date.m} ?月 ?${p.date.d} ?日`), `${at}：匿名版寫著生日`);
    assert.doesNotMatch(text, /生命靈數 \d|五行屬/, at);
  }
  // 照「你」重寫一份，不是把名字遮掉：和看自己時的內文一字不差
  for (const who of ['王小明', '林小美', '小寶', '阿嬤', '阿芳']) {
    const p = WHO[who];
    const { hidden } = ALL.find((x) => x.at === `${who}・年底`);
    const { report } = await reportOf({ ...p, self: true }, DAYS.年底);
    for (const k of ['chapters', 'decade', 'guard', 'closing', 'gap', 'basis']) assert.deepEqual(hidden[k], report[k], `${who}：${k}`);
  }
});

test('依據與限制：每一章用到的流派、出處、換年和限制都收在最後一頁，不重複', () => {
  for (const { at, p, opts, prof, C, report, input } of ALL) {
    const { basis } = report;
    for (const k of ['schools', 'cites', 'dates', 'limits']) assert.equal(new Set(basis[k]).size, basis[k].length, `${at}：${k} 重複`);
    assert.ok(basis.schools.length >= 3 && basis.limits.length, at);
    for (const id of ['money', 'helpers', 'health']) {
      if (!chapter(report, id)) continue;
      const m = buildTopic(id, C, { name: p.self ? '你' : p.name });
      const own = basisText(topicBasis(m, { ziwei: prof.ziwei ? opts.ziweiSchool : null, quiz: false, gan: [prof.bazi.pillars[2].gan, prof.bazi.pillars[0].gan], noHour: !input.time }), opts);
      for (const k of ['schools', 'cites', 'dates', 'limits']) for (const t of own[k]) assert.ok(basis[k].includes(t), `${at}・${id}：少了「${t}」`);
    }
  }
});

test('封面：標題、排的日期、底色照太陽星座的元素；分不出工作天賦就不印那一章；八字排不出來不交空白的報告', () => {
  const x = ALL.find((y) => y.at === '王小明・年底');
  assert.deepEqual([x.report.title, x.report.name, x.report.element, x.report.today], ['王小明的命盤報告', '王小明', 'fire', '2026 年 12 月 27 日']);
  const seen = new Set(ALL.map((y) => y.report.element));
  assert.deepEqual([...seen].sort(), ['air', 'earth', 'fire', 'water'], '四種元素都要出現過');
  const none = x.make({ workOf: () => null });
  assert.deepEqual(none.chapters.map((c) => c.id), x.report.chapters.map((c) => c.id).filter((id) => id !== 'work'));
  assert.ok(none.basis.cites.length < x.report.basis.cites.length, '不印工作，出處也不列工作那幾條');
  assert.equal(x.make({ prof: { ...x.prof, bazi: null } }), null);
});
