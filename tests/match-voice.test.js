// 配對的四種講法：情侶、家人、朋友、同事（2027-01-02）。分數、相位、排序是同一份，只有句子不同。
// 以前配媽媽、朋友也寫「吸引力自然…有火花」「就是這個人」：630 組虛構的大人，52% 第一張卡那句就是情侶的話。
// 句子只看「哪兩顆星、什麼相位、什麼關係」，所以把 28 種星的組合 × 5 種相位全部走一遍，不靠抽樣碰運氣。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scorePair, crossAspects, relationStory } from '../js/core/synastry.js';
import { notCouple, notCoupleNote, notLoversHint } from '../js/core/couple.js';
import { bloodMatch, BLOOD_TYPES } from '../js/core/blood.js';
import { mayaPairMaster } from '../js/core/maya-master.js';
import { kinInfo, pairSummary } from '../js/core/maya-kin.js';
import { RELATIONS } from '../js/core/records.js';
import { voiceProblems, jargonIn } from '../scripts/copy-rules.mjs';
import { chartsOf, crowd } from './helpers/people.js';
import { LOVE } from './helpers/lovers.js';

const KINDS = ['family', 'friend', 'work'];
const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const ANGLES = [0, 60, 90, 120, 180];
// 手排的星盤：只指定要量的那顆星，其他的放哪裡都沒關係（只讀那一對）
const fake = (key, lon) => ({ mode: 'timed', positions: Object.fromEntries(BODIES.map((b) => [b, { lon: b === key ? lon : 200, sign: 0 }])) });
/** 每一種星的組合 × 每一種相位的那一句：{ key, angle, text } */
function everyLine(kind) {
  const out = [];
  BODIES.forEach((x, i) => BODIES.slice(i).forEach((y) => ANGLES.forEach((angle) => {
    const a = crossAspects({ name: '甲', natal: fake(x, 10) }, { name: '乙', natal: fake(y, 10 + angle) }, kind).find((z) => z.x === x && z.y === y);
    out.push({ key: `${x}|${y}`, angle, text: a.text, tone: a.tone });
  })));
  return out;
}

test('家人、朋友、同事：28 種星的組合 × 5 種相位，每一句都沒有情侶的話，也合老師的口吻', () => {
  const lover = everyLine(null);
  assert.equal(lover.length, 28 * 5);
  // 先確認這條規則抓得到：情侶那一份本來就有這些話
  const before = new Set(lover.filter((l) => LOVE.test(l.text)).map((l) => l.text));
  assert.ok(before.size >= 18, `情侶的講法要抓得到，只抓到 ${before.size} 句`);
  for (const kind of KINDS) {
    const lines = everyLine(kind);
    assert.deepEqual(lines.map((l) => l.tone), lover.map((l) => l.tone), '好壞的顏色是同一份');
    for (const l of lines) {
      const where = `${kind} ${l.key} ${l.angle}°：${l.text}`;
      assert.doesNotMatch(l.text, LOVE, where);
      assert.doesNotMatch(l.text, /[{}]|undefined/, where);
      assert.deepEqual(voiceProblems(l.text), [], where);
      assert.match(l.text, /。$/, where);
    }
  }
});

test('三種關係各講各的：換過的句子沒有術語；同事不講感情，朋友不講共事，家人不講交情', () => {
  const lover = everyLine(null);
  const by = Object.fromEntries(KINDS.map((k) => [k, everyLine(k)]));
  const notMine = { family: /共事|交情|朋友|同事/, friend: /共事|情分|同事/, work: /感情|情分|交情|疼|安撫|心事/ };
  let apart = 0;
  lover.forEach((l, i) => {
    const [family, friend, work] = KINDS.map((k) => by[k][i].text);
    if (new Set([family, friend, work]).size === 3) apart += 1;
    for (const k of KINDS) {
      const t = by[k][i].text;
      assert.doesNotMatch(t, notMine[k], `${k} ${l.key} ${l.angle}°：${t}`);
      // 沒有專屬句子的組合寫「甲的水星（想法與說話方式）…」：星名是依據，收在推算過程；自己寫的句子才要求不用術語
      if (t !== l.text && !/的(?:水|火|木|土)星/.test(t)) assert.deepEqual(jargonIn(t), [], `${k} ${l.key}：${t}`);
    }
  });
  assert.ok(apart >= 20, `三種關係用字要真的不同，140 種裡只有 ${apart} 種三句都不一樣`);
  const line = (k, key, angle) => by[k].find((l) => l.key === key && l.angle === angle).text;
  assert.equal(line('family', 'Venus|Mars', 0), '乙一帶頭，甲就想跟著做，湊在一起特別熱鬧。');
  assert.equal(line('friend', 'Venus|Mars', 120), '乙提議的事，甲剛好都喜歡，玩在一起很合拍。');
  assert.equal(line('work', 'Venus|Mars', 90), '做事都有熱情，步調卻不一樣：乙想衝、甲想慢慢來；先講好期限和分工。');
  assert.equal(line('family', 'Venus|Saturn', 180), '心裡關心，常被責任和現實壓著沒說出口；多說一句謝謝，找時間好好吃頓飯。');
});

test('只換句子：總分、四項分數、相位和順序，四種關係完全相同；沒給關係就是情侶', () => {
  const people = Array.from({ length: 18 }, (_, k) => crowd(k * 4)).map((p) => ({ name: p.who, natal: chartsOf(p, { y: 2026, m: 11, d: 24 }).natal }));
  const bones = (r) => ({ total: r.total, label: r.label, basis: r.basis, bands: r.bands.map((b) => [b.id, b.score, b.count]), aspects: r.aspects.map(({ text, ...a }) => a) });
  let changed = 0;
  people.forEach((a, i) => people.slice(i + 1).forEach((b) => {
    const lover = scorePair(a, b);
    assert.deepEqual(scorePair(a, b, null), lover);
    for (const kind of KINDS) {
      const r = scorePair(a, b, kind);
      assert.deepEqual(bones(r), bones(lover), `${a.name} × ${b.name} ${kind}`);
      assert.deepEqual(r.bands.map((x) => x.label), ['情感默契（日月、月亮）', '喜好與步調（金星、火星）', '溝通理解（水星、太陽）', '長久穩定（土星、木星）']);
      if (r.aspects.some((x, n) => x.text !== lover.aspects[n].text)) changed += 1;
    }
    assert.equal(lover.bands[1].label, '吸引力（金星、火星）');
  }));
  assert.ok(changed > 400, `153 組 × 3 種關係，句子有換的只有 ${changed} 組`);
});

test('太陽星座那一段：78 組都換掉「互相吸引」「互相點燃」；建議照舊', () => {
  let lover = 0;
  for (let a = 0; a < 12; a += 1) {
    for (let b = a; b < 12; b += 1) {
      const base = relationStory(a, b);
      if (LOVE.test(base.summary + base.flavor)) lover += 1;
      for (const kind of KINDS) {
        const s = relationStory(a, b, kind);
        assert.doesNotMatch(s.summary + s.flavor + s.tips.join(''), LOVE, `${a}-${b} ${kind}`);
        assert.deepEqual([s.aspect, s.elements, s.tips], [base.aspect, base.elements, base.tips]);
      }
    }
  }
  assert.ok(lover >= 20, `情侶的講法要抓得到，只抓到 ${lover} 組`);
});

const who = (relation, o = {}) => ({ id: `p-${relation || 'none'}`, name: relation || '沒填', relation, ...o });

test('照哪一種關係講：有我或我的另一半，看另一個人；兩個都是家人又不會是一對，就是一家人；看不出來的不攔', () => {
  const me = { id: 'p-me', name: '我', self: true, relation: '' };
  const kindOf = { parent: 'family', child: 'family', sibling: 'family', elder: 'family', relative: 'family', friend: 'friend', colleague: 'work' };
  for (const r of RELATIONS) {
    assert.equal(notCouple(me, who(r.id))?.kind, kindOf[r.id], `我 × ${r.id}`);
    if (r.id !== 'spouse') assert.equal(notCouple(who('spouse'), who(r.id))?.kind, kindOf[r.id], `另一半 × ${r.id}`);
  }
  assert.equal(notCouple(me, who('spouse')), null);
  assert.equal(notCouple(who('spouse'), who('')), null, '沒填關係看不出來');
  // 都是家人：媽媽×大哥、阿嬤×媽媽、兩兄弟…是一家人
  const KIN = Object.keys(kindOf).filter((k) => kindOf[k] === 'family');
  const pairUp = ['parent|parent', 'elder|elder', 'elder|relative', 'relative|sibling', 'child|relative', 'relative|relative'];
  for (const a of KIN) {
    for (const b of KIN) {
      const nc = notCouple(who(a), who(b, { id: 'p-2' }));
      if (pairUp.includes([a, b].sort().join('|'))) assert.equal(nc, null, `${a} × ${b} 可能是一對（爸媽、阿公阿嬤、大哥大嫂、女兒女婿）`);
      else assert.deepEqual([nc.kind, nc.person], ['family', null], `${a} × ${b}`);
    }
  }
  // 朋友、同事之間、還有和家人：名單上看不出他們是什麼關係
  for (const [a, b] of [['friend', 'friend'], ['friend', 'colleague'], ['parent', 'friend'], ['sibling', 'colleague'], ['', 'parent'], ['', '']]) assert.equal(notCouple(who(a), who(b)), null, `${a} × ${b}`);
  // 誰放第 1 位都一樣
  const all = [me, ...RELATIONS.map((r) => who(r.id)), who('')];
  for (const a of all) for (const b of all) assert.equal(notCouple(a, b)?.kind, notCouple(b, a)?.kind, `${a.name} × ${b.name}`);
});

test('兩個都不是我的一家人：說明寫「媽媽和大哥是一家人」，帶去家人關係', () => {
  const n = notCoupleNote(notCouple(who('parent', { name: '媽媽', gender: '女' }), who('sibling', { name: '大哥', gender: '男' })));
  assert.equal(n.text, '媽媽和大哥是一家人：配對的老師解盤講的是情侶（要不要交往、走向婚姻），不套在家人身上。家人之間誰幫誰、哪裡容易起摩擦、怎麼相處，到「家人關係」看。');
  assert.deepEqual(n.go, ['destiny', { tool: 'family' }]);
  // 老婆×媽媽：說明講的是和我有關係的那一個
  assert.match(notCoupleNote(notCouple(who('spouse', { name: '老婆' }), who('parent', { name: '媽媽', gender: '女' }))).text, /^媽媽是你的母親：/);
});

test('照情侶講的時候，告訴不是情侶的人去哪裡換：名單上沒填關係、另外輸入生日、快速模式，三種說法；配偶不說', () => {
  const input = { date: { y: 1991, m: 6, d: 18 } };
  const me = { name: '我', self: true, relation: '', input };
  assert.equal(notLoversHint([me, { name: '阿芳', self: false, relation: '', input }]), '不是情侶？到「我的」幫阿芳填上「和我的關係」，再配一次就換成家人、朋友的講法。');
  assert.equal(notLoversHint([{ name: '阿芳', self: false, relation: '', input }, me]), notLoversHint([me, { name: '阿芳', self: false, relation: '', input }]));
  assert.equal(notLoversHint([me, { name: '第 2 位', input }]), '不是情侶？把第 2 位存進「我的」、填上「和我的關係」，再配一次就換成家人、朋友的講法。');
  assert.equal(notLoversHint([{ name: 'A', sunSign: 1 }, { name: 'B', sunSign: 5 }]), '不是情侶？用「精準」從名單選人，填了「和我的關係」就換成家人、朋友的講法。');
  assert.equal(notLoversHint([me, { name: '老婆', self: false, relation: 'spouse', input }]), '');
  // 兩個都不是我：填了也不一定換，不亂指路
  assert.equal(notLoversHint([{ name: '爸爸', self: false, relation: 'parent', input }, { name: '媽媽', self: false, relation: 'parent', input }]), '');
  assert.equal(notLoversHint([{ name: '阿傑', self: false, relation: 'friend', input }, { name: '阿芳', self: false, relation: '', input }]), '');
});

test('血型：朋友、同事不住在一起，B 型對 B 型不講家事和錢；家人、情侶照舊', () => {
  const apart = '玩得來、話題多，但兩個都隨性，約好的事和誰負責什麼要先講清楚。';
  for (const kind of ['friend', 'work']) assert.equal(bloodMatch('B', 'B', 'work', kind).text, apart);
  for (const kind of ['family', null, undefined]) assert.equal(bloodMatch('B', 'B', 'work', kind).text, '玩得來、話題多，但兩個都隨性，家事和錢要先分工清楚。');
  // 有孩子就照孩子講，不管是什麼關係；其他組合不變
  assert.equal(bloodMatch('B', 'B', 'tot', 'friend').text, bloodMatch('B', 'B', 'tot').text);
  for (const a of BLOOD_TYPES) for (const b of BLOOD_TYPES) if (a + b !== 'BB') assert.equal(bloodMatch(a, b, 'work', 'friend').text, bloodMatch(a, b).text, `${a}-${b}`);
});

test('瑪雅合盤的「搭配看」：家人、朋友、同事去配對看不到八字合婚，說明跟著換', () => {
  const pair = (o) => mayaPairMaster({ a: { ...kinInfo(109), name: '你' }, b: { ...kinInfo(57), name: '媽媽' }, sum: pairSummary(109, 57), days: [], ...o });
  const why = (o) => pair(o).combos.find((c) => c.label === '配對')?.why;
  assert.equal(why({}), '星盤＋八字合婚：感情相處的細節、兩人都順的日子');
  assert.equal(why({ lovers: false }), '兩張星盤合不合：哪裡合得來、哪裡要磨合');
  assert.equal(why({ lovers: false, minor: true }), undefined, '有人未滿 18 歲照舊不放');
  assert.deepEqual({ ...pair({ lovers: false }), combos: null }, { ...pair({}), combos: null }, '其他都不變');
});
