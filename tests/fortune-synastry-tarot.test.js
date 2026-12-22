import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFortune, periodDates } from '../js/core/fortune.js';
import { scorePair, scoreGroup, groupVerdict, sunSignMatrix, lookupMatrix, relationStory } from '../js/core/synastry.js';
import { buildNatal } from '../js/core/natal.js';
import { DECK, drawSpread, seededRandom, secureRandomInt } from '../js/core/tarot.js';
import { SIGN_INDEX } from '../js/core/zodiac.js';

const TODAY = { y: 2026, m: 11, d: 23 };

test('運勢：同樣輸入得到同樣結果（不用亂數）', () => {
  const a = computeFortune(SIGN_INDEX.libra, 'today', TODAY);
  const b = computeFortune(SIGN_INDEX.libra, 'today', TODAY);
  assert.deepEqual(a.scores, b.scores);
  assert.equal(a.summary, b.summary);
});

test('運勢：分數在 5~95，且每項都有來源說明', () => {
  for (let s = 0; s < 12; s += 1) {
    const f = computeFortune(s, 'today', TODAY);
    for (const v of Object.values(f.scores)) assert.ok(v >= 5 && v <= 95, `${s} ${v}`);
    assert.ok(f.highlights.length >= 6);
  }
});

test('運勢：本週從星期一開始 7 天，本月涵蓋整月', () => {
  const week = periodDates('week', TODAY);
  assert.equal(week.length, 7);
  assert.deepEqual(week[0], { y: 2026, m: 11, d: 23 });
  assert.equal(periodDates('month', TODAY).length, 30);
  const f = computeFortune(SIGN_INDEX.aries, 'week', TODAY);
  assert.ok(f.best && f.worst);
});

// 以前 12/13（週日）看本週說「最佳日 12/8」、12 月看今年說「大事排在 8 月」：叫人排在已經過去的日子
test('運勢：最順、宜守的日子只從今天起挑；剩不到兩天（月）可比就不講', () => {
  const iso = (d) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  for (const s of [0, 4, 9]) {
    const wed = { y: 2026, m: 12, d: 9 };
    const w = computeFortune(s, 'week', wed);
    assert.ok(w.best && w.worst);
    assert.ok(iso(w.best.date) >= iso(wed) && iso(w.worst.date) >= iso(wed), `${s} ${iso(w.best.date)} ${iso(w.worst.date)}`);
    const m = computeFortune(s, 'month', { y: 2026, m: 12, d: 20 });
    assert.ok(m.best.date.d >= 20 && m.worst.date.d >= 20);
    const sun = computeFortune(s, 'week', { y: 2026, m: 12, d: 13 });
    assert.equal(sun.best, null);
    assert.ok(!/最佳日/.test(sun.summary), sun.summary);
    const mar = computeFortune(s, 'year', { y: 2026, m: 3, d: 1 });
    assert.ok(mar.best.m >= 3 && mar.worst.m >= 3);
    const dec = computeFortune(s, 'year', { y: 2026, m: 12, d: 13 });
    assert.equal(dec.best, null);
    assert.equal(dec.months.length, 12, '每月走勢照樣列 12 個月');
  }
});

test('配對：對稱、同星座與三分相滿分', () => {
  const p = (s) => ({ name: s, sunSign: SIGN_INDEX[s] });
  assert.equal(scorePair(p('aries'), p('leo')).total, scorePair(p('leo'), p('aries')).total);
  assert.equal(scorePair(p('aries'), p('aries')).total, 100);
  assert.equal(scorePair(p('aries'), p('leo')).total, 100);
  const quincunx = scorePair(p('aries'), p('virgo')).total;
  const square = scorePair(p('aries'), p('cancer')).total;
  assert.ok(quincunx < square);
});

test('配對表：12×12 共 78 組，查詢與順序無關', () => {
  const m = sunSignMatrix();
  assert.equal(Object.keys(m).length, 78);
  assert.deepEqual(lookupMatrix(m, 0, 4), lookupMatrix(m, 4, 0));
});

test('配對文案用中文名稱（修正 sbti 分享文字露出英文 id 的錯誤）', () => {
  const s = relationStory(SIGN_INDEX.aries, SIGN_INDEX.libra);
  assert.match(s.elements, /火象 × 風象|風象 × 火象/);
  assert.ok(!/aries|libra/.test(JSON.stringify(s)));
});

test('多人合盤取人對均值', () => {
  const people = ['aries', 'leo', 'cancer'].map((s) => ({ name: s, sunSign: SIGN_INDEX[s] }));
  const g = scoreGroup(people);
  assert.equal(g.pairs.length, 3);
  const avg = Math.round(g.pairs.reduce((a, p) => a + p.total, 0) / 3);
  assert.equal(g.total, avg);
  assert.throws(() => scoreGroup(people.slice(0, 1)));
});

// V2 U9：多人合盤的第一張卡以前只寫「分數是所有兩兩組合的平均」（算法），沒講誰和誰合
test('多人合盤的結論句：都合、都要磨合、有合有不合、每對同分，四種講法；同分取先輸入的那一對', () => {
  const P = (...list) => list.map(([a, b, total]) => ({ a, b, total }));
  const mixed = groupVerdict(P(['甲', '乙', 88], ['甲', '丙', 52], ['乙', '丙', 71]));
  assert.equal(mixed.text, '最合的是甲和乙，最需要磨合的是甲和丙。');
  assert.deepEqual([mixed.best.total, mixed.worst.total], [88, 52]);
  // 最低的也有 70（「合得來」的門檻）：不說「最需要磨合的是…」，免得把合得來的兩個人講成有問題
  assert.equal(groupVerdict(P(['甲', '乙', 88], ['甲', '丙', 70], ['乙', '丙', 71])).text, '每一對都合得來，最合的是甲和乙。');
  assert.equal(groupVerdict(P(['甲', '乙', 60], ['甲', '丙', 40], ['乙', '丙', 69])).text, '每一對都要多磨合：乙和丙相對好一點，甲和丙最需要花時間。');
  assert.equal(groupVerdict(P(['甲', '乙', 90], ['甲', '丙', 90], ['乙', '丙', 90])).text, '每一對都一樣合得來，沒有誰特別突出。');
  assert.equal(groupVerdict(P(['甲', '乙', 55], ['甲', '丙', 55], ['乙', '丙', 55])).text, '每一對都一樣要多磨合，沒有誰特別突出。');
  const tie = groupVerdict(P(['甲', '乙', 90], ['甲', '丙', 90], ['乙', '丙', 50]));
  assert.deepEqual([tie.best.a, tie.best.b], ['甲', '乙']);
  // 真的分數：結論句點名的兩對，就是分數最高和最低的那兩對
  const people = ['aries', 'virgo', 'leo', 'cancer'].map((s) => ({ name: s, sunSign: SIGN_INDEX[s] }));
  const g = scoreGroup(people);
  const v = groupVerdict(g.pairs);
  assert.equal(v.best.total, Math.max(...g.pairs.map((p) => p.total)));
  assert.equal(v.worst.total, Math.min(...g.pairs.map((p) => p.total)));
});

// 精準配對：看兩張星盤的實際度數相位。手排的星盤（只放黃經）可以精準控制相位與度數差
const fake = (lons) => ({ mode: 'timed', positions: Object.fromEntries(Object.entries({ Sun: 0, Moon: 200, Mercury: 15, Venus: 330, Mars: 250, Jupiter: 100, Saturn: 280, ...lons }).map(([k, lon]) => [k, { lon, sign: Math.floor(lon / 30) }])) });

test('精準配對：度數相位依容許度判斷，越接近正相位影響越大，兩人順序對調分數不變', () => {
  const a = { name: '阿明', natal: fake({ Venus: 10 }) };
  const b = { name: '小美', natal: fake({ Mars: 131, Sun: 182, Moon: 62, Saturn: 120 }) };
  const r = scorePair(a, b);
  assert.equal(r.mode, 'aspects');
  const vm = r.aspects.find((x) => x.x === 'Venus' && x.y === 'Mars');
  assert.deepEqual([vm.aspect, vm.dev, vm.certain, vm.tone], ['三分相', 1, true, 'good']);
  assert.match(vm.text, /^吸引力自然：小美的主動剛好是阿明喜歡的方式/);
  // 太陽對分（差 2°）→ 張力；日月六分（差 2°）的白話：{a} 是太陽那一方
  assert.deepEqual(['aspect', 'tone'].map((k) => r.aspects.find((x) => x.x === 'Sun' && x.y === 'Sun')[k]), ['對分相', 'hard']);
  const sm = r.aspects.find((x) => x.x === 'Sun' && x.y === 'Moon');
  assert.equal(sm.aspect, '六分相');
  assert.match(sm.text, /^阿明給方向、小美給安全感/);
  // 土星三分太陽：小美的土星給阿明穩定（名字依行星順序放，不是依誰先誰後）
  assert.match(r.aspects.find((x) => x.x === 'Sun' && x.y === 'Saturn').text, /^小美給阿明穩定與支持/);
  assert.equal(scorePair(b, a).total, r.total);
  assert.equal(r.bands.length, 4);
  assert.ok(r.bands.every((x) => x.score >= 15 && x.score <= 98));
  // 容許度外的不算：太陽 0° 與火星 131°、差 131°，離三分相 11° 超過 8°
  assert.ok(!r.aspects.some((x) => x.x === 'Sun' && x.y === 'Mars'));
});

test('精準配對：沒有出生時間的人用當天中間的位置，月亮誤差內才成立的相位標「可能」、只算一半', () => {
  const a = { name: 'A', natal: buildNatal({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: null }) };
  const b = { name: 'B', natal: buildNatal({ date: { y: 1962, m: 11, d: 20 }, time: null, tz: 'Asia/Taipei', place: null }) };
  const r = scorePair(a, b);
  assert.match(r.basis, /B沒有出生時間/);
  const maybe = r.aspects.filter((x) => !x.certain);
  assert.ok(maybe.length >= 1);
  assert.ok(maybe.every((x) => x.y === 'Moon' || x.x === 'Moon'));
  assert.ok(r.total >= 15 && r.total <= 98);
  assert.ok(['非常合拍', '合得來', '需要磨合', '挑戰較多'].includes(r.label));
  // 兩人都有時間：每個相位都確定
  const c = { name: 'C', natal: buildNatal({ date: { y: 1991, m: 12, d: 1 }, time: { h: 22, mi: 10 }, tz: 'Asia/Taipei', place: null }) };
  assert.ok(scorePair(a, c).aspects.every((x) => x.certain && x.dev <= x.orb));
});

test('塔羅：78 張、名稱不重複', () => {
  assert.equal(DECK.length, 78);
  assert.equal(new Set(DECK.map((c) => c.name)).size, 78);
});

test('塔羅：不放回（同一次不會抽到重複的牌）', () => {
  for (let seed = 1; seed < 300; seed += 1) {
    const r = drawSpread('five', { rng: seededRandom(seed) });
    assert.equal(new Set(r.cards.map((c) => c.id)).size, 5);
  }
});

test('塔羅：固定種子可重現', () => {
  assert.deepEqual(drawSpread('three', { rng: seededRandom(42) }), drawSpread('three', { rng: seededRandom(42) }));
});

test('塔羅：每張牌被抽中的機率均勻（卡方檢定）', () => {
  const N = 78000;
  const counts = new Map();
  const rng = seededRandom(20261123);
  for (let i = 0; i < N; i += 1) {
    const id = drawSpread('single', { rng }).cards[0].id;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  assert.equal(counts.size, 78);
  const expected = N / 78;
  let chi = 0;
  for (const c of counts.values()) chi += ((c - expected) ** 2) / expected;
  assert.ok(chi < 130, `chi-square ${chi.toFixed(1)}（自由度 77，99.9% 臨界值約 122~130）`);
});

test('加密亂數範圍正確', () => {
  for (let i = 0; i < 1000; i += 1) {
    const v = secureRandomInt(78);
    assert.ok(v >= 0 && v < 78 && Number.isInteger(v));
  }
});
