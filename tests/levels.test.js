// 同一段時間只有一個答案（js/core/levels.js）：五個等級、把握，兩家說得一不一樣怎麼判。
// 2026-12-22 以前今日是星座打底再加減分、時運只看太陽星座、人生時間軸另外算，72 位虛構人物的同一年有 14 位一處說順、一處說要守。
// 這裡把判法整張表列出來：改了任何一格都會紅。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, isGood, isBad, toneItems, sideOf, baziSide, combine, SURE_TEXT, sayOf, toneOf, toneSide, whyOf, worstOf, bestOf, inOrder } from '../js/core/levels.js';
import { voiceProblems, jargonIn } from '../scripts/copy-rules.mjs';

const side = (system, dir, { mixed = false, score = { good: 1, bad: -1, flat: 0 }[dir], role = 'main' } = {}) => ({ system, role, dir, mixed, score, items: [] });

test('兩家怎麼合成一個答案：九種組合整張表（都順＝順、只有一家＝偏、一順一守＝平且把握低）', () => {
  const TABLE = {
    'good good': ['順', 'good', 'high', null], 'good flat': ['偏順', 'good', 'mid', null], 'flat good': ['偏順', 'good', 'mid', null],
    'bad bad': ['守', 'bad', 'high', null], 'bad flat': ['偏守', 'bad', 'mid', null], 'flat bad': ['偏守', 'bad', 'mid', null],
    'good bad': ['平', 'flat', 'low', 'split'], 'bad good': ['平', 'flat', 'low', 'split'], 'flat flat': ['平', 'flat', null, 'calm'],
  };
  for (const [k, want] of Object.entries(TABLE)) {
    const [a, b] = k.split(' ');
    const v = combine([side('八字', a), side('占星', b)]);
    assert.deepEqual([v.level, v.dir, v.sure, v.flat], want, k);
    assert.ok(LEVELS.includes(v.level));
  }
  // 平的第三種原因：同一家裡好壞都有，兩家沒有說相反
  for (const list of [[side('八字', 'flat', { mixed: true }), side('占星', 'flat')], [side('八字', 'flat'), side('占星', 'flat', { mixed: true })]]) {
    const v = combine(list);
    assert.deepEqual([v.level, v.sure, v.flat], ['平', null, 'mixed']);
  }
  // 一家有方向、另一家好壞參半：照有方向的那一家，把握普通
  assert.deepEqual(['level', 'sure'].map((k) => combine([side('八字', 'good'), side('占星', 'flat', { mixed: true })])[k]), ['偏順', 'mid']);
});

test('只有一家（沒有出生時間、或沒有八字）最多到偏順、偏守；一家都沒有就是平、沒有明顯的好壞', () => {
  assert.equal(combine([side('八字', 'good', { score: 5 })]).level, '偏順');
  assert.equal(combine([side('八字', 'bad', { score: -5 })]).level, '偏守');
  assert.deepEqual([combine([]).level, combine([]).flat, combine([]).sure], ['平', 'calm', null]);
});

test('參考的幾家照列、不影響等級；分數只加主要看的', () => {
  const aid = ['占星', '生命靈數', '瑪雅'].map((s) => side(s, 'good', { role: 'aid', score: 3 }));
  const v = combine([side('八字', 'bad', { score: -2.5 }), side('紫微', 'flat', { score: 0.5 }), ...aid]);
  assert.deepEqual([v.level, v.score, v.sides.length], ['偏守', -2, 5]);
  assert.equal(whyOf(v), '八字看要守，紫微沒有明顯的好壞');
  assert.equal(whyOf(v, 'aid'), '占星、生命靈數、瑪雅都看順');
});

test('一家的方向：1 分以上順、-1 分以下守；中間要順的、要守的都夠 1 分才叫好壞參半', () => {
  const of = (...vs) => sideOf({ system: '八字', items: vs.map((v) => ({ k: 'x', v })) });
  assert.deepEqual([of(1).dir, of(0.5).dir, of(-1).dir, of(-0.5).dir, of().dir], ['good', 'flat', 'bad', 'flat', 'flat']);
  assert.deepEqual([of(1, -1).mixed, of(1, -0.5).mixed, of(0.5, -0.5).mixed, of(2, -0.5).mixed], [true, false, false, false]);
  // 小數加起來不會因為浮點誤差差一點點就換邊（0.1 + 0.2 + 0.7 是 0.9999…）
  assert.deepEqual([of(0.1, 0.2, 0.7).dir, of(0.1, 0.2, 0.7).score], ['good', 1]);
  // 門檻可以另外給（占星一天常有十幾條小角度，要 2 分才算）
  assert.equal(sideOf({ system: '占星', items: [{ v: 1.5 }], need: 2 }).dir, 'flat');
  assert.equal(sideOf({ system: '占星', items: [{ v: 2 }], need: 2 }).dir, 'good');
  assert.equal(sideOf({ system: '占星', items: [{ v: 1.5 }, { v: -1.5 }], need: 2 }).mixed, false, '兩邊都沒到門檻，不叫好壞參半');
});

test('八字的方向：天干、地支喜 +1、忌 -1，加上有計分的沖合太歲；0 分的只提醒，不列進加減', () => {
  const tone = { gan: '喜', ganWx: '火', zhi: '忌', zhiWx: '水' };
  assert.deepEqual(toneItems(tone), [{ k: '天干', wx: '火', v: 1 }, { k: '地支', wx: '水', v: -1 }]);
  assert.deepEqual(toneItems(null), []);
  const s = baziSide(tone, [{ title: '沖日支', score: -1 }, { title: '相害', score: 0 }, { title: '合日支', score: 0.5 }]);
  assert.deepEqual(s.items.map((x) => [x.k, x.v]), [['天干', 1], ['地支', -1], ['沖日支', -1], ['合日支', 0.5]]);
  assert.deepEqual([s.system, s.role, s.dir, s.score], ['八字', 'main', 'flat', -0.5]);
  assert.equal(baziSide(tone, [{ title: '沖日支', score: -1 }]).dir, 'bad');
});

test('講法：每一家怎麼看、為什麼是這個等級、把握高低，都是白話、不猜', () => {
  assert.equal(whyOf(combine([side('八字', 'good'), side('紫微', 'good')])), '八字、紫微都看順');
  assert.equal(whyOf(combine([side('八字', 'good'), side('占星', 'bad')])), '八字看順，占星看要守');
  assert.equal(whyOf(combine([side('八字', 'flat', { mixed: true }), side('占星', 'flat')])), '八字好壞參半，占星沒有明顯的好壞');
  assert.equal(whyOf(combine([])), '');
  assert.deepEqual(Object.keys(SURE_TEXT), ['high', 'mid', 'low']);
  const words = ['good', 'bad', 'flat'].flatMap((d) => [sayOf(side('八字', d)), sayOf(side('八字', d, { mixed: d === 'flat' }))]);
  for (const t of [...words, ...Object.values(SURE_TEXT), ...LEVELS]) {
    assert.deepEqual(voiceProblems(t), [], t);
    assert.deepEqual(jargonIn(t), [], t);
  }
  // 把握講的是兩家說得一不一樣，不是機率：畫面上不能有百分比
  assert.doesNotMatch(Object.values(SURE_TEXT).join(''), /%|％|機率/);
});

test('好壞四種（綜合解讀、交叉分析並列用）和一家的方向互相換，換過去再換回來一樣', () => {
  assert.deepEqual(['good', 'bad', 'mixed', 'neutral'].map((tone) => toneOf(toneSide({ system: '占星', role: 'aid', tone }))), ['good', 'bad', 'mixed', 'neutral']);
  assert.deepEqual(toneSide({ system: '占星', role: 'aid', tone: 'mixed' }), { system: '占星', role: 'aid', dir: 'flat', mixed: true, score: 0, items: [] });
});

test('哪幾個最要守、最順：先看等級再看分數，同分早的在前；沒有要守的就不硬挑，再照時間排回去', () => {
  const list = [['a', '偏守', -4], ['b', '守', -2], ['c', '順', 2], ['d', '平', -3], ['e', '守', -3], ['f', '偏順', 5], ['g', '順', 2], ['h', '偏守', -4]].map(([id, level, score]) => ({ id, level, score }));
  const ids = (x) => x.map((y) => y.id).join('');
  assert.equal(ids(worstOf(list, 3)), 'eba', '兩家都說要守的排在只有一家的前面，就算分數比較輕');
  assert.equal(ids(bestOf(list, 9)), 'cgf');
  assert.equal(ids(inOrder(worstOf(list, 3), list)), 'abe');
  assert.deepEqual(worstOf(list.filter((x) => !isBad(x.level)), 2), []);
  assert.deepEqual(bestOf(list.filter((x) => !isGood(x.level)), 2), []);
  assert.deepEqual(LEVELS.map((l) => [isGood(l), isBad(l)]), [[true, false], [true, false], [false, false], [false, true], [false, true]]);
});
