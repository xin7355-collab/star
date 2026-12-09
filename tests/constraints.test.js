// 品質底線的設定要彼此一致（CONSTRAINTS.md、scripts/floor-guard.mjs、scripts/coverage-gate.mjs、CI、package.json）。
// 為什麼要測：底線寫在文件裡、檢查寫在程式裡、跑在 CI 裡，三個地方各改各的就會變成「文件說有擋、其實沒在跑」。
// 有人把 CI 的檢查拿掉時這裡會失敗；要讓它過就得刪這裡的斷言——那會被 floor-guard 擋（assertion-removed）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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

test('CI 安裝瀏覽器：重試前收掉留下來的 apt-get，最壞的安裝時間加上測試放得進 e2e 的時限', () => {
  const yml = read('.github/workflows/test.yml');
  const job = yml.slice(yml.indexOf('\n  e2e:'));
  // 2026-12-09：逾時後 sudo 開的 apt-get 沒跟著結束、佔著套件鎖，重試一開始就失敗（docs/DECISIONS.md）
  for (const cmd of ['sudo pkill -e -KILL -x apt-get', 'sudo pkill -e -KILL -x dpkg', 'sudo dpkg --configure -a']) {
    assert.ok(job.includes(cmd), `e2e 的安裝重試少了收尾：${cmd}`);
  }
  const tries = job.match(/for attempt in ([\d ]+); do/)[1].trim().split(/\s+/).length;
  const [, kill, limit] = job.match(/timeout --kill-after=(\d+) (\d+) npx playwright install/).map(Number);
  const jobMin = Number(job.match(/timeout-minutes: (\d+)/)[1]);
  // 安裝之後的步驟：E2E 最慢約 14 分鐘＋版面稽核 3 分鐘＋文案稽核與前置約 1 分鐘（2026-12 的 CI 紀錄）
  const restMin = 18;
  const installMin = (tries * (limit + kill)) / 60;
  assert.ok(tries >= 2, '安裝要能重試');
  assert.ok(installMin + restMin <= jobMin,
    `安裝最壞 ${tries} 次×${limit + kill} 秒＝${installMin} 分鐘，加上測試 ${restMin} 分鐘，超過 e2e 的時限 ${jobMin} 分鐘：重試到最後一次時，測試會跑不完就被切掉`);
});

/** 工作流裡每個 run 的內容（`run: |` 區塊和單行 `run: …` 都算） */
function runsOf(yml) {
  const lines = yml.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(/^(\s*)(- )?run:\s*(.*)$/);
    if (!m) continue;
    if (!/^[|>][-+]?\s*$/.test(m[3])) { out.push(m[3]); continue; }
    const key = m[1].length + (m[2] ? 2 : 0);
    const body = [];
    while (i + 1 < lines.length && (lines[i + 1].trim() === '' || lines[i + 1].search(/\S/) > key)) body.push(lines[(i += 1)]);
    out.push(body.join('\n'));
  }
  return out;
}

test('工作流的 run 只寫 ASCII（給人看的中文放 env），Semgrep 才讀得懂', () => {
  // Semgrep 把 run 裡的非 ASCII 位元組換成英文字母再當 bash 解析：「基」「執」「查」「知」這類字（UTF-8 裡有 0x9F）會變成反引號，
  // 整段讀不懂、那幾條規則等於沒掃。2026-12-09 查出：原本一直「掃不了 2 個」就是「比較基準」的「基」，加「執行」的「執」又多 2 個
  const runs = readdirSync(new URL('../.github/workflows/', import.meta.url)).filter((f) => /\.ya?ml$/.test(f))
    .flatMap((f) => runsOf(read(`.github/workflows/${f}`)).map((run) => ({ f, run })));
  assert.ok(runs.length >= 10 && runs.some(({ run }) => run.includes('npx playwright install')), `沒抓到工作流的 run（抓到 ${runs.length} 個）`);
  for (const { f, run } of runs) {
    const bad = [...new Set(run.match(/[^\x00-\x7f]/g) || [])].join('');
    assert.equal(bad, '', `${f} 的 run 裡有「${bad}」：改放到 env，run 裡用 $變數 印出來`);
  }
});

test('package.json：npm run check 跑底線和覆蓋率；npm test 照舊（快）', () => {
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts['check:floor'], 'node scripts/floor-guard.mjs');
  assert.equal(scripts['test:coverage'], 'node scripts/coverage-gate.mjs');
  assert.equal(scripts.check, 'npm run check:floor && npm run check:perf && npm run test:coverage');
  assert.equal(scripts['check:perf'], 'node scripts/perf-budget.mjs');
  assert.equal(scripts.test, 'node --test "tests/*.test.js"');
});
