// 測驗和命盤哪裡不一樣：每一題支持還是相反、沒表態、反向題矛盾、舊版沒有答案；每一項各自判斷，最後一句結論。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stanceOf, contradictionsOf, tagAudit, quizDiffs, questionText } from '../js/core/quiz-audit.js';
import { QUESTIONS, scoreQuiz, rescoreQuiz, itemsOf, sanitizeQuiz } from '../js/core/quiz.js';
import { traitCheck } from '../js/core/trait-check.js';
import { synthesize } from '../js/core/synthesis.js';

const answersWith = (patch) => {
  const a = QUESTIONS.map(() => 4);
  for (const [k, t, v] of patch) for (const i of itemsOf(k, t)) a[i] = v;
  return a;
};

test('題目分組：何倫六型每型 6 題、五大性格每項 4 題（Mini-IPIP 的開放性是一正三反，其他兩正兩反）；題目問法和作答時一樣', () => {
  for (const t of ['R', 'I', 'A', 'S', 'E', 'C']) assert.equal(itemsOf('ri', t).length, 6, t);
  for (const t of ['E', 'A', 'C', 'S', 'O']) {
    assert.equal(itemsOf('b5', t).length, 4, t);
    assert.equal(itemsOf('b5', t).filter((i) => QUESTIONS[i].r).length, t === 'O' ? 3 : 2, t);
  }
  assert.match(questionText(QUESTIONS[0]), /^你喜不喜歡：.+？$/);
  assert.match(questionText(QUESTIONS[40]), /。$/);
});

test('每一題的立場：反向題倒過來看；選中間是沒表態；沒答是 unknown', () => {
  const pos = QUESTIONS[itemsOf('b5', 'E').find((i) => !QUESTIONS[i].r)];
  const neg = QUESTIONS[itemsOf('b5', 'E').find((i) => QUESTIONS[i].r)];
  assert.equal(stanceOf(pos, 5, 'hi'), 'support');
  assert.equal(stanceOf(neg, 5, 'hi'), 'against'); // 「我話不多」非常像我 → 外向性低
  assert.equal(stanceOf(neg, 1, 'hi'), 'support');
  assert.equal(stanceOf(pos, 3, 'hi'), 'neutral');
  assert.equal(stanceOf(pos, 5, 'lo'), 'against');
  assert.equal(stanceOf(pos, null, 'hi'), 'unknown');
});

test('反向題矛盾：同一項的正向、反向題都選像我（或都選不像我）才算', () => {
  assert.equal(contradictionsOf('b5', 'E', answersWith([['b5', 'E', 5]])).length, 4);
  assert.equal(contradictionsOf('b5', 'E', answersWith([['b5', 'E', 1]])).length, 4);
  assert.equal(contradictionsOf('b5', 'E', answersWith([['b5', 'E', 3]])).length, 0);
  assert.equal(contradictionsOf('ri', 'E', answersWith([['ri', 'E', 5]])).length, 0); // 興趣題沒有反向題
});

test('一個特質逐項判斷：明確相反、反向題矛盾一起講；結論分得出是作答問題還是命盤不像', () => {
  const q = scoreQuiz(answersWith([['ri', 'E', 1], ['b5', 'E', 5]]), '2026-11-29');
  const a = tagAudit('lead', q);
  assert.equal(a.verdict, 'miss');
  assert.equal(a.status, 'mixed');
  assert.deepEqual(a.checks.map((c) => c.status), ['opposite', 'mixed']);
  const lines = a.advice.split('\n');
  assert.match(lines[0], /^企業型 0：你的答案很一致地說不是這樣（6 題和命盤相反）/);
  assert.match(lines[1], /^外向性：第 37、47 題和第 42、52 題意思相反/);
  assert.match(lines[2], /^結論：明確的那一項已經說不是這樣/);
  // 全部明確地相反：不是測驗不準
  const neat = QUESTIONS.map(() => 4);
  for (const i of itemsOf('ri', 'E')) neat[i] = 1;
  for (const i of itemsOf('b5', 'E')) neat[i] = QUESTIONS[i].r ? 5 : 1; // 外向性一致地低
  const n = tagAudit('lead', scoreQuiz(neat));
  assert.equal(n.status, 'clear');
  assert.match(n.advice, /結論：不是測驗不準，是命盤這一句不像你/);
  // 一半以上選中間：沒表態
  const v = tagAudit('sensitive', scoreQuiz(answersWith([['b5', 'S', 3]])));
  assert.equal(v.status, 'vague');
  assert.match(v.advice, /4 題裡有 4 題選中間，測驗沒有表態/);
  assert.match(v.advice, /現在的「一半一半」有一部分是作答造成的/);
  // 測驗量不到的特質
  assert.equal(tagAudit('wealth', scoreQuiz(answersWith([]))).status, 'na');
});

test('舊版結果只有分數：每一題是「還沒答」，補答完一項才照答案重算，其他項目維持原本的分數', () => {
  const old = { v: 1, at: '2026-11-20', riasec: { R: 50, I: 50, A: 50, S: 50, E: 10, C: 50 }, big5: { E: 20, A: 50, C: 50, S: 50, O: 50 } };
  const a = tagAudit('lead', old);
  assert.equal(a.status, 'unknown');
  assert.match(a.advice, /企業型：還有 6 題沒有答案/);
  assert.match(a.advice, /結論：先把還沒答的題目答完/);
  const partial = QUESTIONS.map(() => null);
  partial[itemsOf('ri', 'E')[0]] = 5;
  assert.equal(rescoreQuiz(old, partial).riasec.E, 10, '只答一題：分數維持原本的');
  for (const i of itemsOf('ri', 'E')) partial[i] = 5;
  const done = rescoreQuiz(old, partial);
  assert.equal(done.riasec.E, 100, '答完這一項：照答案重算');
  assert.equal(done.big5.E, 20, '其他項目不動');
  assert.equal(sanitizeQuiz(done).riasec.E, 100);
});

test('哪些特質和測驗不一樣：依特質整理是哪幾個系統說的；時辰是用測驗推的，上升、紫微命宮不算', () => {
  const q = scoreQuiz(answersWith([['ri', 'E', 1], ['b5', 'E', 1]]));
  const said = [
    { system: '占星', source: '占星：太陽獅子座', tags: ['lead', 'creative'] },
    { system: '占星', source: '占星：上升牡羊座', tags: ['lead', 'adventurous'], hour: true },
    { system: '生命靈數', source: '生命靈數 1', tags: ['lead', 'independent'] },
  ];
  const d = quizDiffs(said, q);
  assert.deepEqual(d.miss.map((x) => x.tag), ['lead']);
  assert.deepEqual(d.miss[0].sources, ['占星：太陽獅子座', '占星：上升牡羊座', '生命靈數 1']);
  const skipped = quizDiffs(said, q, { skip: (x) => x.hour });
  assert.deepEqual(skipped.miss[0].sources, ['占星：太陽獅子座', '生命靈數 1']);
  // 說中與不像：跟著時辰變的句子標「不算」，不進說中、不像的計數
  const tc = traitCheck(said, q, { circular: true });
  assert.equal(tc.counts.circ, 2);
  assert.ok(tc.systems[0].items[1].tags.every((t) => t.verdict === 'circ'));
  // 老師解盤：同樣不用跟著時辰變的說法，並附一句說明
  const m = synthesize({ said, signals: { year: [], career: [], loveStyle: [], loveFate: [], wealth: [], decade: [] } }, { quiz: q, year: 2026, circular: true });
  assert.match(m.notes[0], /出生時間是用測驗推的/);
  assert.ok(!m.singles.some((x) => /上升/.test(x.text)));
});
