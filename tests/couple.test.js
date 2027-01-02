// 配對的「老師怎麼看」：星盤＋八字合婚合成一個斷語、依關係狀態給的建議、化解、紅燈與專線、兩人都順的日子。
// 用固定生日的實際命盤，離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { personalDirections } from '../js/core/fengshui.js';
import { memberOf, pairOf, familyOverview, BRIDGE } from '../js/core/family.js';
import { coupleReading, sharedDays, STATUSES, RED_FLAGS, LEVELS, notCouple, notCoupleNote, defaultPartner, isMinor, minorNote } from '../js/core/couple.js';
import { RELATIONS } from '../js/core/records.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { chooseDays } from '../js/core/choose-days.js';
import { isBad } from '../js/core/levels.js';
import { scorePair, relationStory } from '../js/core/synastry.js';
import { buildNatal } from '../js/core/natal.js';
import { lintMaster } from './helpers/copy-lint.js';
import { natalSpan } from '../js/core/span.js';

const TODAY = { y: 2026, m: 11, d: 24 };
const at = (date, time) => ({ date, time, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' });
function member(name, gender, date, time) {
  const bazi = buildBazi(at(date, time), { gender, today: TODAY });
  return memberOf({ id: name, name, gender, bazi, ys: yongShen(bazi), kua: personalDirections(date, gender) });
}
// 和 tests/family.test.js 同一組：你（壬水、屬馬）、爸爸（丁火、屬鼠）＝爸爸是你的助力、生肖子午沖、通關用木
const ME = member('小明', '男', { y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 });
const DAD = member('小華', '男', { y: 1960, m: 3, d: 10 }, { h: 9, mi: 0 });
const MOM = member('小美', '女', { y: 1962, m: 11, d: 20 }, null);

const bands = (emotion, attraction, talk, bond) => [
  { id: 'emotion', score: emotion }, { id: 'attraction', score: attraction }, { id: 'talk', score: talk }, { id: 'bond', score: bond },
];
const astro = (total, b) => ({ total, label: '', mode: 'aspects', bands: b, aspects: [] });
const baziOf = (a, b) => ({ pair: pairOf(a, b, a.name, b.name), a, b });

test('三種關係狀態都有：還在認識、交往中、已婚／同居', () => {
  assert.deepEqual(STATUSES.map((s) => s.value), ['dating', 'couple', 'married']);
  assert.deepEqual(LEVELS.map((l) => l.label), ['挑戰較多', '用心經營', '合得來', '天作之合']);
});

test('星盤和八字都好 → 斷語是好組合；星盤好、八字容易摩擦 → 「火花型」；星盤差、八字互相幫忙 → 「日久見真情型」', () => {
  const good = baziOf(ME, DAD); // 互為助力
  assert.equal(good.pair.tone, 'good');
  const great = coupleReading({ astro: astro(88, bands(80, 82, 75, 78)), bazi: good, status: 'couple', names: ['小明', '小華'] });
  assert.ok(['great', 'good'].includes(great.level));
  assert.match(great.verdict, /^小明和小華(是少見的好組合|合得來)：/);
  assert.ok(!/^老師看/.test(great.verdict), '斷語直接講兩個人，不用「老師看…：」開場');

  const care = baziOf(ME, MOM); // 容易摩擦
  assert.equal(care.pair.tone, 'care');
  const spark = coupleReading({ astro: astro(78, bands(72, 85, 70, 66)), bazi: care, status: 'couple', names: ['小明', '小美'] });
  assert.equal(spark.pattern, 'spark');
  assert.match(spark.verdict, /很來電/);

  const slow = coupleReading({ astro: astro(50, bands(50, 48, 52, 55)), bazi: good, status: 'couple', names: ['小明', '小華'] });
  assert.equal(slow.pattern, 'slow');
  assert.match(slow.verdict, /日久見真情/);

  const hard = coupleReading({ astro: astro(45, bands(40, 50, 45, 42)), bazi: care, status: 'dating', names: ['小明', '小美'] });
  assert.equal(hard.level, 'hard');
  assert.match(hard.verdict, /不會叫你們分開/);
});

test('星盤逐點講：強項（60 分以上的前兩項）附怎麼用、弱項（最弱的兩項，低於 60 才算）附化解；四項分數放細節', () => {
  const r = coupleReading({ astro: astro(62, bands(52, 78, 61, 48)), status: 'couple', names: ['A', 'B'] });
  assert.deepEqual(r.points.map((p) => p.claim), ['吸引力是你們的強項（78 分）', '溝通理解是你們的強項（61 分）', '長久穩定要多經營（48 分）', '情感默契要多經營（52 分）']);
  assert.match(r.points[0].so, /吸引力是天生的優勢/);
  assert.equal(r.points[2].tone, 'bad');
  assert.equal(r.points[2].so, r.remedies[0].steps[0]); // 做法的第一步；完整三步在化解
  assert.deepEqual(r.remedies.map((x) => x.title), ['化解：長期壓力大', '化解：情緒不同步']);
  for (const x of r.remedies) assert.ok(x.steps.length >= 3);
  assert.match(r.why[0].text, /^星盤四項（滿分 100，60 分以上算強）：情感默契 52、吸引力 78、溝通理解 61、長久穩定 48/);
  assert.ok(!/undefined/.test(r.why[0].text), '沒有 basis 的資料不留「依據：undefined」');
});

test('八字合婚的化解：通關五行（家裡擺什麼、一起做什麼）、生肖六沖的民俗化解（雙方的六合生肖）', () => {
  const r = coupleReading({ astro: astro(66, bands(60, 62, 64, 61)), bazi: baziOf(ME, DAD), status: 'married', names: ['小明', '小華'] });
  const bridge = r.remedies.find((x) => /通關/.test(x.title));
  assert.ok(bridge);
  assert.match(bridge.title, /用「木」通關/);
  assert.ok(bridge.steps.some((t) => t.includes(BRIDGE['木'].items)));
  assert.match(bridge.note, /民俗|傳統/);
  // 屬馬（午）的六合是羊（未），屬鼠（子）的六合是牛（丑）
  const clash = r.remedies.find((x) => /生肖相沖/.test(x.title));
  assert.ok(clash);
  assert.match(clash.steps[0], /羊和牛|牛和羊/);
  assert.match(clash.steps[1], /先私下商量/);
});

// 2026-12-13 口吻範本：配對講「怎麼說話」（講話要修飾，婉轉一點）；依兩人八字的生剋組，不能每對同一句
test('配對的老師叮嚀：八字一方剋另一方叫強的那方說話放軟、一方生另一方叫被照顧的多說謝謝、同五行吵架先停；沒有八字照合不合給一句', () => {
  // 小明壬水剋小華丁火：小明說話要放軟（名字照畫面傳的順序，對調也跟著對）
  assert.equal(coupleReading({ astro: astro(66, bands(60, 62, 64, 61)), bazi: baziOf(ME, DAD), status: 'married', names: ['小明', '小華'] }).closing, '小明講話容易壓過小華：說話放軟一點，先講好聽的，再講重點。');
  assert.equal(coupleReading({ astro: astro(66, bands(60, 62, 64, 61)), bazi: baziOf(DAD, ME), status: 'married', names: ['小華', '小明'] }).closing, '小明講話容易壓過小華：說話放軟一點，先講好聽的，再講重點。');
  const fake = (dmA, dmB) => ({ pair: { tone: 'mid', notes: [], label: '要磨合', score: { plus: 0 } }, a: { ...ME, dm: dmA }, b: { ...DAD, dm: dmB } });
  const close = (dmA, dmB, names = ['A', 'B']) => coupleReading({ astro: astro(66, bands(60, 62, 64, 61)), bazi: fake(dmA, dmB), status: 'couple', names }).closing;
  assert.equal(close('木', '火'), 'A天生會照顧B：B要多說謝謝，有事兩個人一起扛。');
  assert.equal(close('火', '木'), 'B天生會照顧A：A要多說謝謝，有事兩個人一起扛。');
  assert.equal(close('金', '金'), '兩個人個性像，吵架容易硬碰硬：先停十分鐘，再好好講。');
  // 沒有八字（只有星盤）：照合不合的程度
  const lv = (total, b) => coupleReading({ astro: astro(total, b), status: 'couple', names: ['A', 'B'] });
  assert.equal(lv(88, bands(80, 82, 75, 78)).closing, '底子好也要經營：想到對方的好，就當面說出來。');
  assert.equal(lv(45, bands(40, 50, 45, 42)).closing, '你們要比別人多用一點心：講話放軟，先聽完再回，不急著爭對錯。');
  const all = new Set([close('木', '火'), close('金', '金'), lv(88, bands(80, 82, 75, 78)).closing, lv(62, bands(52, 78, 61, 48)).closing, lv(45, bands(40, 50, 45, 42)).closing]);
  assert.equal(all.size, 5, '不同的兩個人給不同的叮嚀');
  for (const t of all) assert.deepEqual(lintMaster({ verdict: '測試。', closing: t, points: [{ ...natalSpan(), tone: 'info', claim: '測試', because: '這是測試用的原因說明。', so: '測試' }, { ...natalSpan(), tone: 'info', claim: '測試二', because: '這是第二個測試原因。', so: '測試' }] }), [], t);
});

test('只有太陽星座（快速配對）：照星座相位給化解，四分相給「情緒不同步」', () => {
  const r = coupleReading({ astro: { total: 60, label: '', bands: [], story: { aspect: '四分相', summary: '四分相：步調不同。', flavor: '' } }, status: 'dating', names: ['A', 'B'] });
  assert.equal(r.remedies[0].title, '化解：情緒不同步');
  const trine = coupleReading({ astro: { total: 90, label: '', bands: [], story: { aspect: '三分相', summary: '三分相。', flavor: '' } }, status: 'dating', names: ['A', 'B'] });
  assert.equal(trine.remedies.length, 0);
  assert.match(trine.points[0].so, /一起做新的事/);
  // 只看太陽星座看得比較粗：老實說，並告訴他怎麼看得更準
  assert.equal(trine.points[1].claim, '想看得更準：用「精準」配對');
});

test('依關係狀態給不同的下一步：還在認識問「要不要繼續」（三件事）、交往中談婚前五件事、已婚不談分談經營（附家庭教育專線）', () => {
  const base = { astro: astro(50, bands(45, 50, 48, 46)), names: ['A', 'B'] };
  const dating = coupleReading({ ...base, status: 'dating' });
  assert.match(dating.path.title, /要不要繼續/);
  assert.equal(dating.path.checklist.length, 3);
  assert.match(dating.path.rule, /及早放手/);
  assert.match(dating.path.lead, /放慢腳步/); // 挑戰多：不急著定下來
  const couple = coupleReading({ ...base, status: 'couple' });
  assert.match(couple.path.title, /走向婚姻/);
  assert.equal(couple.path.checklist.length, 5);
  assert.match(couple.path.lead, /先同住|長途旅行/);
  const married = coupleReading({ ...base, status: 'married' });
  assert.match(married.path.title, /不談分/);
  assert.match(married.path.help, /412-8185/);
  assert.equal(dating.path.help, null);
  // 搭配工具：還在認識不需要家人關係、人生時間軸
  assert.ok(!dating.combos.some((c) => c.label === '家人關係'));
  assert.ok(married.combos.some((c) => c.label === '家人關係'));
  assert.ok(married.combos.every((c) => Array.isArray(c.go) && c.go.length === 2));
});

test('紅燈與專線：不管命盤多合都列出，含 110、113 保護專線、1925 安心專線', () => {
  const r = coupleReading({ astro: astro(95, bands(90, 90, 90, 90)), status: 'married', names: ['A', 'B'] });
  assert.equal(r.redFlags, RED_FLAGS);
  assert.ok(RED_FLAGS.items.length >= 5);
  for (const n of ['110', '113', '1925']) assert.ok(RED_FLAGS.help.includes(n), n);
  assert.match(RED_FLAGS.note, /不值得你留下/);
});

test('今年要多體諒誰：交往中、已婚才列（familyOverview 的 watch）；還在認識不列', () => {
  const watch = familyOverview([ME, DAD], 2026).watch;
  const married = coupleReading({ astro: astro(70, bands(70, 70, 70, 70)), bazi: baziOf(ME, DAD), status: 'married', names: ['小明', '小華'], watch });
  assert.equal(married.thisYear.length, watch.filter((w) => w.items.length).length);
  const dating = coupleReading({ astro: astro(70, bands(70, 70, 70, 70)), bazi: baziOf(ME, DAD), status: 'dating', names: ['小明', '小華'], watch });
  assert.equal(dating.thisYear.length, 0);
});

test('兩個人都順的日子：兩人都沒被排除、都不是要守的日子、分數都至少 60，依比較低的那個分數排', () => {
  const a = chooseDays('love', { from: TODAY, days: 45, bazi: ME.bazi, gender: '男' }).days;
  const b = chooseDays('love', { from: TODAY, days: 45, bazi: MOM.bazi, gender: '女' }).days;
  const r = sharedDays(a, b, 3);
  assert.ok(r.length <= 3);
  for (const d of r) {
    const x = a.find((q) => q.iso === d.iso);
    const y = b.find((q) => q.iso === d.iso);
    assert.ok(!x.marks.length && !y.marks.length);
    assert.ok(!isBad(x.level) && !isBad(y.level), d.iso);
    assert.equal(d.score, Math.min(x.score, y.score));
    assert.ok(d.score >= 60);
  }
  for (let i = 1; i < r.length; i += 1) assert.ok(r[i - 1].score >= r[i].score);
  // 合成資料：一方很順、一方很低的日子不推薦
  const fake = (iso, score, marks = [], level = '平') => ({ iso, label: iso, score, level, marks, reasons: [{ tone: 'good', text: '宜' }], ganzhi: '' });
  const s = sharedDays([fake('d1', 90), fake('d2', 80), fake('d3', 95, ['歲破'])], [fake('d1', 50), fake('d2', 70), fake('d3', 90)]);
  assert.deepEqual(s.map((d) => d.iso), ['d2']);
  // 其中一個人今日寫「要守」的那天，分數再高也不推薦
  assert.deepEqual(sharedDays([fake('d1', 90, [], '偏守'), fake('d2', 70)], [fake('d1', 90), fake('d2', 70)]).map((d) => d.iso), ['d2']);
});

test('文案檢查：真的星盤合盤（度數相位）＋八字合婚、只有太陽星座的快速配對，斷語一句話、每一點都有原因和做法', () => {
  const natal = (date, time) => buildNatal({ date, time, tz: 'Asia/Taipei', place: { lat: 25.04, lon: 121.5 }, fold: null });
  const a = { name: '小明', natal: natal({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }) };
  const b = { name: '小美', natal: natal({ y: 1962, m: 11, d: 20 }, null) };
  for (const status of ['dating', 'couple', 'married']) {
    const r = coupleReading({ astro: scorePair(a, b), bazi: baziOf(ME, MOM), status, names: ['小明', '小美'] });
    assert.deepEqual(lintMaster(r), [], status);
    // 原因寫的是兩張星盤上實際的相位（誰的哪顆星、什麼角度）
    assert.ok(r.points.filter((p) => /要多經營|強項/.test(p.claim)).every((p) => /星盤上最關鍵的是「小明的|小美的|幾乎沒有/.test(p.because)));
    assert.ok(r.points.some((p) => /^八字合婚：/.test(p.claim) && p.so));
  }
  const quick = coupleReading({ astro: { total: 70, label: '', bands: [], story: relationStory(0, 4) }, status: 'dating', names: ['A', 'B'] });
  assert.deepEqual(lintMaster(quick), []);
});

test('配對不把家人當情侶：自己×家人、朋友、同事不給情侶的老師解盤，改說去「家人關係」或「我需要的人」看（2026-12-15）', () => {
  const me = { id: 'p-1', name: '我', self: true };
  const who = (relation, extra = {}) => ({ id: `p-${relation || 'x'}`, name: '陳美玲', relation, ...extra });
  // 名單的每一種關係都有歸類：配偶是情侶，其他都不是（以後加新關係忘了分，這裡會擋）
  for (const r of RELATIONS) {
    const nc = notCouple(me, who(r.id));
    if (r.id === 'spouse') assert.equal(nc, null, '配偶照講情侶');
    else assert.ok(nc && ['family', 'friend', 'work'].includes(nc.kind), `${r.label} 沒有歸類`);
  }
  assert.equal(notCouple(me, who('')), null, '沒填關係的人（曖昧對象、還沒分類）照講情侶');
  assert.equal(notCouple(who('parent'), me).person.relation, 'parent', '順序反過來也認得');
  // 關係欄位寫的是「和我」的關係：兩個都不是自己時不攔（爸爸×媽媽多半是夫妻）
  assert.equal(notCouple(who('parent', { id: 'p-dad' }), who('parent', { id: 'p-mom' })), null);
  const mom = notCoupleNote(notCouple(me, who('parent', { gender: '女' })));
  assert.equal(mom.text, '陳美玲是你的母親：配對的老師解盤講的是情侶（要不要交往、走向婚姻），不套在家人身上。家人之間誰幫誰、哪裡容易起摩擦、怎麼相處，到「家人關係」看。');
  assert.deepEqual(mom.go, ['destiny', { tool: 'family' }]);
  for (const r of RELATIONS.filter((x) => x.id !== 'spouse')) {
    const n = notCoupleNote(notCouple(me, who(r.id)));
    assert.deepEqual(voiceProblems(n.text), [], n.text);
    assert.deepEqual(jargonIn(n.text), [], n.text);
    assert.ok(!/undefined|null/.test(n.text), n.text);
    assert.equal(n.go[1].tool, ['friend', 'colleague'].includes(r.id) ? 'people' : 'family', r.id);
  }
});

test('未滿 18 歲不算配對，只說原因和去處（以前 816 對虛構的大人和孩子，四分之一第一張卡寫戀人的話，2027-01-02）', () => {
  const born = (y) => ({ name: '小芽', input: { date: { y, m: 2, d: 10 } } });
  assert.deepEqual([2026, 2009, 2008, 1990].map((y) => isMinor(born(y), 2026)), [true, true, false, false], '滿 18 歲那一年起算大人');
  // 快速模式只選星座、沒有生日：看不出年紀，當大人
  assert.deepEqual([isMinor({ name: 'A' }, 2026), isMinor(null, 2026)], [false, false]);
  const fam = minorNote([{ name: '小芽' }, { name: '小寶' }]);
  assert.equal(fam.text, '小芽、小寶未滿 18 歲：配對講的是大人的感情（吸引力、要不要交往、走向婚姻），不套在孩子身上。家人之間誰幫誰、哪裡容易起摩擦、怎麼相處，到「家人關係」看。');
  assert.deepEqual([fam.button, fam.go], ['看家人關係', ['destiny', { tool: 'family' }]]);
  // 朋友、同事的孩子：去「我需要的人」看個性和怎麼說話；不寫「什麼時候找小芽幫忙」，孩子不是大人的幫手
  for (const kind of ['friend', 'work']) {
    const n = minorNote([{ name: '小芽' }], kind);
    assert.match(n.text, /小芽的個性、怎麼跟小芽說話，到「我需要的人」看。$/);
    assert.doesNotMatch(n.text, /幫忙/);
    assert.deepEqual(n.go, ['destiny', { tool: 'people' }]);
  }
  for (const n of [fam, minorNote([{ name: '小芽' }], 'friend')]) assert.deepEqual([...voiceProblems(n.text), ...jargonIn(n.text)], [], n.text);
});

test('精準配對第二格預設：配偶 → 沒填關係的人；家人、朋友、同事不預設（以前放名單第一個別人，常是爸媽）', () => {
  const me = { id: 'p-1', name: '我', self: true };
  const mom = { id: 'p-2', name: '媽媽', relation: 'parent' };
  const pal = { id: 'p-3', name: '阿明', relation: 'friend' };
  const wife = { id: 'p-4', name: '老婆', relation: 'spouse' };
  const crush = { id: 'p-5', name: '小美', relation: '' };
  assert.equal(defaultPartner([me, mom, pal, crush, wife], me).id, 'p-4', '配偶優先，就算排在後面');
  assert.equal(defaultPartner([me, mom, pal, crush], me).id, 'p-5', '沒有配偶：沒填關係的人');
  assert.equal(defaultPartner([me, mom, pal], me), null, '只有家人朋友：讓使用者自己輸入');
  // 切到媽媽看：「配偶」是我的配偶不是她的，自己也不預設成她的對象
  assert.equal(defaultPartner([me, mom, wife, crush], mom).id, 'p-5');
  assert.equal(defaultPartner([me, mom, wife], mom), null);
  assert.equal(defaultPartner([], null), null);
});
