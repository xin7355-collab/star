// 品質底線的設定要彼此一致（CONSTRAINTS.md、scripts/floor-guard.mjs、scripts/coverage-gate.mjs、CI、package.json）。
// 為什麼要測：底線寫在文件裡、檢查寫在程式裡、跑在 CI 裡，三個地方各改各的就會變成「文件說有擋、其實沒在跑」。
// 有人把 CI 的檢查拿掉時這裡會失敗；要讓它過就得刪這裡的斷言——那會被 floor-guard 擋（assertion-removed）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES } from '../scripts/floor-guard.mjs';
import { limitsOf, resultsOf, judge } from '../scripts/coverage-gate.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const DOC = read('CONSTRAINTS.md');

test('CONSTRAINTS.md 底線條列的規則名稱，和 floor-guard 實作的規則一一對應', () => {
  const section = DOC.split('## 底線')[1].split('\n## ')[0];
  const names = section.split('\n').filter((l) => l.startsWith('- ')).flatMap((l) => l.slice(2).split('：')[0].split('、'));
  assert.deepEqual([...new Set(names)].sort(), Object.keys(RULES).sort());
});

test('coverage-gate 讀得到門檻；數字合理（測試數 > 0、覆蓋率在 0～100）', () => {
  const lim = limitsOf(DOC);
  assert.ok(lim.tests > 0);
  for (const k of ['lines', 'branches', 'functions']) assert.ok(lim[k] > 0 && lim[k] <= 100, k);
});

test('coverage-gate 判斷：小數門檻照小數比（Node 內建的門檻參數會捨去小數）、測試變少、測試失敗、讀不到報表', () => {
  const lim = { tests: 465, lines: 98.5, branches: 90.5, functions: 97.5 };
  const out = (pass, fail, l, b, f) => `# pass ${pass}\n# fail ${fail}\n# all files            |  ${l} |    ${b} |   ${f} | \n`;
  assert.deepEqual(judge(resultsOf(out(470, 0, '99.06', '91.10', '98.21')), lim), []);
  const low = judge(resultsOf(out(470, 0, '98.49', '91.10', '98.21')), lim);
  assert.equal(low.length, 1);
  assert.match(low[0], /行覆蓋率 98\.49%，低於底線 98\.5%/);
  assert.match(judge(resultsOf(out(400, 0, '99', '91', '98')), lim)[0], /只有 400 個，比底線 465 個少/);
  assert.match(judge(resultsOf(out(470, 2, '99', '91', '98')), lim)[0], /2 個單元測試失敗/);
  assert.equal(judge(resultsOf('# pass 3\n'), lim), null, '沒有覆蓋率表＝沒辦法檢查，不能當成通過');
});

test('CI 真的有跑 CONSTRAINTS.md 標「CI」的檢查，而且沒有讓失敗也算過的設定', () => {
  const yml = read('.github/workflows/test.yml');
  for (const cmd of ['fetch-depth: 0', 'npm run test:coverage', 'scripts/floor-guard.mjs --base', 'secret_gate.py --range',
    'npm audit --audit-level=high', 'npm run test:e2e', 'npm run qa:design', 'npm run qa:copy']) {
    assert.ok(yml.includes(cmd), `CI 少了：${cmd}`);
  }
  assert.ok(!/continue-on-error/.test(yml), 'CI 不能有 continue-on-error');
  assert.ok(yml.includes('node scripts/code-scan.mjs'), 'CI 少了：程式碼弱點掃描');
  assert.ok(yml.includes('node scripts/perf-budget.mjs'), 'CI 少了：效能預算');
  // 第三方 action 固定到完整的 commit（標籤可以被改指到別的程式）
  const uses = [...yml.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 5);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/, `沒有固定 commit：${u}`);
});

test('package.json：npm run check 跑底線和覆蓋率；npm test 照舊（快）', () => {
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts['check:floor'], 'node scripts/floor-guard.mjs');
  assert.equal(scripts['test:coverage'], 'node scripts/coverage-gate.mjs');
  assert.equal(scripts.check, 'npm run check:floor && npm run check:perf && npm run test:coverage');
  assert.equal(scripts['check:perf'], 'node scripts/perf-budget.mjs');
  assert.equal(scripts.test, 'node --test "tests/*.test.js"');
});
