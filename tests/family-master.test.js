// 家人關係老師卡（V2 第 5 輪 5C，L5）：誰最幫得上你、跟誰最要磨合、哪一年誰要多留意、全家一起做什麼。
// 只換講法、不改判斷：誰是助力、會不會摩擦照 family.js 的 pairOf（facts）。離線可跑；每個人都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { personalDirections } from '../js/core/fengshui.js';
import { memberOf, pairOf, familyOverview } from '../js/core/family.js';
import { familyMaster } from '../js/core/family-master.js';
import { SCHOOLS, CITES, basisText } from '../js/core/sources.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const person = (call, y, m, d, h, gender, relation = '') => {
  const input = { date: { y, m, d }, time: h === null ? null : { h, mi: 0 }, tz: 'Asia/Taipei', place: { lat: 25.04, lon: 121.51 }, fold: null };
  const bazi = buildBazi(input, { gender, today: TODAY });
  return { ...memberOf({ id: call, name: call, relation, gender, self: call === '你', bazi, ys: yongShen(bazi), kua: personalDirections(input.date, gender), year: 2026 }), call };
};
const card = (me, list, year = 2027) => {
  const others = list.map((o) => ({ ...o, pair: pairOf(me, o, me.call, o.call) }));
  const all = [me, ...others].map((m) => ({ ...m, name: m.call }));
  const word = year === 2027 ? '明年' : '今年';
  return { others, m: familyMaster({ me, others, overview: familyOverview(all, 2026), when: { year, word }, watch: familyOverview(all, year, word).watch }) };
};
const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const ME = person('你', 1990, 8, 15, 6, '男');

test('家人關係老師卡：300 組虛構的家（兩人到七人、孩子到長輩、有朋友、沒填時間）都過口吻與用語檢查；總評不是每家同一句', () => {
  const rand = rng(11);
  const KINDS = [['媽媽', 'parent', 45, 80], ['爸爸', 'parent', 45, 80], ['老婆', 'spouse', 22, 60], ['小寶', 'child', 0, 17], ['小安', 'child', 0, 17], ['阿嬤', 'elder', 60, 95], ['弟弟', 'sibling', 10, 60], ['阿傑', 'friend', 20, 60]];
  const bad = [];
  const verdicts = new Map();
  const make = ([call, relation, lo, hi]) => person(call, 2026 - lo - Math.floor(rand() * (hi - lo)), 1 + Math.floor(rand() * 12), 1 + Math.floor(rand() * 28), rand() < 0.85 ? Math.floor(rand() * 24) : null, rand() < 0.5 ? '男' : '女', relation);
  for (let k = 0; k < 300; k += 1) {
    const me = rand() < 0.6 ? make(['你', '', 25, 60]) : make(KINDS[Math.floor(rand() * KINDS.length)]);
    const picked = KINDS.filter((x) => x[0] !== me.call && rand() < 0.45);
    const { m } = card(me, (picked.length ? picked : [KINDS.find((x) => x[0] !== me.call)]).map(make), rand() < 0.5 ? 2026 : 2027);
    for (const x of lintMaster(m, { birthYear: me.bazi.birthYear, year: 2026 })) bad.push(`${me.call}：${x}`);
    const v = m.verdict.replaceAll(me.call, 'A').replace(/媽媽|爸爸|老婆|小寶|小安|阿嬤|弟弟|阿傑|你/g, 'B');
    verdicts.set(v, (verdicts.get(v) || 0) + 1);
    // 名單裡有朋友時不寫「一家人」「全家」
    if (picked.some((x) => x[1] === 'friend')) assert.doesNotMatch([m.verdict, ...m.points.flatMap((p) => [p.claim, p.so])].join(''), /一家人|全家|家裡的貴人/);
  }
  assert.deepEqual(bad.slice(0, 8), []);
  assert.ok(verdicts.size >= 15, `總評 ${verdicts.size} 種`);
  assert.ok(Math.max(...verdicts.values()) / 300 < 0.35, JSON.stringify([...verdicts].sort((a, b) => b[1] - a[1]).slice(0, 3)));
});

test('家人關係老師卡：最幫得上你的那個人，對方的五行正好是你需要的；最要磨合的照 pairOf 的摩擦；兩個人不會是同一個', () => {
  const rand = rng(5);
  let helped = 0;
  let rubbed = 0;
  for (let k = 0; k < 120; k += 1) {
    const list = ['甲君', '乙君', '丙君'].map((call) => person(call, 1950 + Math.floor(rand() * 50), 1 + Math.floor(rand() * 12), 1 + Math.floor(rand() * 28), Math.floor(rand() * 24), rand() < 0.5 ? '男' : '女', 'sibling'));
    const { others, m } = card(ME, list);
    const help = m.points.find((p) => /最幫得上/.test(p.claim));
    const rub = m.points.find((p) => /最要磨合$/.test(p.claim));
    const named = (p) => others.find((o) => p.claim.includes(o.call));
    if (others.some((o) => o.pair.facts.helpsA)) { assert.ok(named(help).pair.facts.helpsA); helped += 1; } else assert.equal(help, undefined);
    if (rub) { assert.ok(named(rub).pair.facts.friction); rubbed += 1; if (help) assert.notEqual(named(rub).call, named(help).call); }
    // 沒寫「最要磨合」時，不是真的沒有摩擦，就是那個人已經當成幫手講了（「會吵，可是最幫得上你」）
    else for (const o of others.filter((x) => x.pair.facts.friction)) assert.equal(o.call, named(help).call);
  }
  assert.ok(helped > 60 && rubbed > 30, `${helped} ${rubbed}`);
});

test('家人關係老師卡：看孩子時不講買房、商量大事；大人和孩子之間講陪伴，不把孩子當幫手', () => {
  const rand = rng(23);
  for (let k = 0; k < 120; k += 1) {
    const kid = person('小寶', 2010 + Math.floor(rand() * 14), 1 + Math.floor(rand() * 12), 1 + Math.floor(rand() * 28), Math.floor(rand() * 24), '男', 'child');
    const fromKid = card(kid, [person('媽媽', 1985 + Math.floor(rand() * 8), 1 + Math.floor(rand() * 12), 3, 9, '女', 'parent')]).m;
    assert.doesNotMatch(fromKid.points.slice(0, 2).map((p) => p.claim + p.so).join(''), /買房|換工作|投資|見面前想好/);
    const fromMe = card(ME, [kid]).m;
    assert.doesNotMatch(fromMe.points.filter((p) => p.scale === 'natal').map((p) => p.claim + p.so).join(''), /最幫得上你的是小寶|大事還是找小寶|拿不定主意就問小寶/);
  }
});

test('家人關係老師卡：犯太歲的那一年講得出是誰、幾歲；一年都平順時不嚇人；只有自己一個人回傳 null；流派、出處查得到', () => {
  // 2026 丙午：1990（庚午，馬）值太歲、1996（丙子，鼠）沖太歲
  const rat = person('弟弟', 1996, 5, 20, 10, '男', 'sibling');
  const y2026 = card(ME, [rat], 2026).m.points.find((p) => p.scale === 'year');
  assert.match(y2026.claim, /^今年要多留意/);
  assert.match(y2026.claim, /你（36 歲）/);
  assert.match(y2026.claim, /弟弟（30 歲）/);
  assert.equal(y2026.tone, 'bad');
  assert.deepEqual([y2026.period.label, y2026.period.years], ['2026 年', [2026]]);
  const calm = familyMaster({ ...(() => { const o = { ...rat, pair: pairOf(ME, rat, '你', '弟弟') }; return { me: ME, others: [o], overview: familyOverview([ME, rat].map((m) => ({ ...m, name: m.call })), 2026) }; })(), when: { year: 2026, word: '今年' }, watch: [] });
  assert.equal(calm.points.find((p) => p.scale === 'year').claim, '今年家裡平順');
  assert.ok(!calm.basis.schools.includes('folk-taisui'));
  assert.equal(familyMaster({ me: ME, others: [], overview: familyOverview([ME], 2026), when: { year: 2026, word: '今年' }, watch: [] }), null);
  const { basis } = card(ME, [rat], 2026).m;
  for (const k of basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), k);
  for (const k of basis.cites) assert.ok(Object.hasOwn(CITES, k), k);
  assert.match(basisText(basis).limits[0], /以實際為準/);
  // 有人犯太歲才多講「今年照立春、生肖照正月初一」（V2 X6）
  assert.deepEqual(basisText(basis).dates, ['八字・立春換年、23 點後出生算隔天（排盤設定可改）', '犯太歲・今年照立春換、生肖照農曆正月初一換']);
  assert.deepEqual(calm.basis.dates, ['bazi.year', 'bazi.birth']);
});
