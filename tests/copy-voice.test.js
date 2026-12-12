// 老師口吻的自動檢查（2026-12-12 使用者：「要像真的算命老師還有命理老師說的口吻一樣，要專業還有明確簡單」）。離線可跑。
// 規則在 scripts/copy-rules.mjs：單元測試的 lintMaster 和文案稽核 E 類共用同一份。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceProblems, VOICE_RULES } from '../scripts/copy-rules.mjs';
import { analyze } from '../scripts/copy-audit.mjs';

const ids = (t) => voiceProblems(t).map((v) => v.id);

test('擋得到四種不像老師的寫法：猜測語、App 腔、解說算法、套版開場', () => {
  assert.deepEqual(ids('老師看你的財運：可能會破財，各系統都這樣說'), ['hedge', 'app', 'opener']);
  for (const t of ['或許可以換工作', '似乎不太順', '這幾年比較容易存到錢', '說不定會遇到貴人']) assert.deepEqual(ids(t), ['hedge'], t);
  for (const t of ['兩個系統都說', '分數 72', '算出來是正財', '依命盤來看', '加減分之後', '看下面的建議']) assert.deepEqual(ids(t), ['app'], t);
  for (const t of ['看每一年的干支', '有沒有碰到太歲']) assert.deepEqual(ids(t), ['explain'], t);
  assert.equal(VOICE_RULES.length, 4);
});

test('不誤擋：「不可能」、職業名稱裡的「系統」、老師常用的「容易」、具體的依據', () => {
  for (const t of [
    '不可能一步登天，一步一步來',
    '資訊系統工程師、系統管理員',
    '劫財年容易破財：不借錢、不作保',
    '2027（37 歲）丁未年沖你的日支：感情要多溝通',
    '八字、紫微同斷：你是正財命',
  ]) assert.deepEqual(voiceProblems(t), [], t);
});

test('文案稽核 E 類：只看老師解盤的斷語和重點，一般說明不管', () => {
  const card = (o) => ({ where: '測試', title: '卡', sections: [], why: [], glossary: [], text: '', verdict: [], points: [], ...o });
  const issues = analyze([
    card({ title: '老師卡', verdict: ['老師看你的感情：你可能比較慢熱。'], points: [{ claim: '感情運旺：2027（37 歲）', lines: ['為什麼各系統都提到紅鸞'] }] }),
    card({ title: '說明卡', text: '分數怎麼算：各系統加減分', sections: [{ head: '分數怎麼算', body: '各系統加減分後排序' }] }),
  ]).filter((x) => x.kind === 'E');
  assert.ok(issues.length >= 3, JSON.stringify(issues));
  assert.ok(issues.every((x) => x.card === '測試｜老師卡'), '說明卡的「分數」「各系統」不算老師口吻');
  assert.ok(issues.some((x) => x.text.includes('老師看你的感情')));
});
