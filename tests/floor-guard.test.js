// floor-guard（品質底線守門）的自我測試：每個情境開一個暫存 git repo，真的做一次變更，再跑 scripts/floor-guard.mjs。
// 要確認的是兩邊：放寬底線的動作一定擋（刪測試、加 skip、斷言變少、放寬門檻、前端新增對外請求…），
// 正常的改法不能誤報（改寫斷言、改名、加嚴、寫了原因的 catch、第三方檔案）——誤報多了大家就不看它了。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { thresholds, acknowledged, parseDiff, findLoosening } from '../scripts/floor-guard.mjs';

const GUARD = fileURLToPath(new URL('../scripts/floor-guard.mjs', import.meta.url));
const ENV = {
  ...process.env, GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
};
// 對外請求的寫法用拼的：這個測試檔本身不該被防禦健檢當成「有對外請求」
const NET = `fe${'tch'}`;

const BASE_FILES = {
  'CONSTRAINTS.md': [
    '# 品質底線', '', '說明段落不是規則。', '',
    '- skipped-test：測試不新增 skip', '- test-deleted：不刪測試檔', '',
    '| 項目 | 規則 |', '|---|---|',
    '| 計算核心覆蓋率（行） | ≥ 98.5% |', '| 單元測試數 | ≥ 465 個 |', '| E2E 測試數 | 52 | 不能變少 |', '| 文案稽核 | 四類問題都是 0 |', '',
    '| 編號 | 規則 | 原因 |', '|---|---|---|', '',
  ].join('\n'),
  'tests/a.test.js': [
    "import { test } from 'node:test';", "import assert from 'node:assert/strict';",
    "test('一', () => {", '  assert.equal(1, 1);', '  assert.equal(2, 2);', '});', '',
  ].join('\n'),
  'js/app.js': 'export const x = 1;\n',
  'docs/qa/design-qa-waivers.csv': 'id,code,reason\n#a,TARGET_TOO_SMALL,舊的放行\n',
  '.github/workflows/test.yml': 'jobs:\n  unit:\n    steps:\n      - run: npm test\n',
};

function write(dir, files) {
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
}

/** 開一個 repo：main 上有 BASE_FILES，切到 work 分支準備改 */
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'floor-guard-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q');
  git('symbolic-ref', 'HEAD', 'refs/heads/main');
  write(dir, BASE_FILES);
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'work');
  const r = {
    dir,
    git,
    write: (files) => write(dir, files),
    edit: (f, fn) => writeFileSync(join(dir, f), fn(readFileSync(join(dir, f), 'utf8'))),
    commit: (msg) => { git('add', '-A'); git('commit', '-q', '-m', msg); },
    guard: (base = 'main') => {
      try {
        return { code: 0, out: execFileSync(process.execPath, [GUARD, '--base', base], { cwd: dir, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
      } catch (e) {
        return { code: e.status, out: `${e.stdout || ''}${e.stderr || ''}` };
      }
    },
    done: () => rmSync(dir, { recursive: true, force: true }),
  };
  return r;
}

/** 做一次變更、跑一次守門，回傳 { code, out }；repo 用完就刪 */
function run(change, { commitMsg = null, base } = {}) {
  const r = repo();
  try {
    change(r);
    if (commitMsg) r.commit(commitMsg);
    return r.guard(base);
  } finally {
    r.done();
  }
}

test('方向：≥、至少、不能變少是下限；≤、最多是上限；看不出方向的是 null', () => {
  assert.deepEqual(thresholds('| 計算核心覆蓋率（行） | ≥ 98.5% |'), [{ n: 98.5, dir: 'min' }]);
  assert.deepEqual(thresholds('| E2E 測試數 | 52 | 不能變少 |').filter((x) => x.n === 52), [{ n: 52, dir: 'min' }]);
  assert.deepEqual(thresholds('LCP ≤ 2500 ms'), [{ n: 2500, dir: 'max' }]);
  assert.deepEqual(thresholds('四類問題都是 0'), [{ n: 0, dir: null }]);
  assert.deepEqual(thresholds('至少 3 個'), [{ n: 3, dir: 'min' }]);
});

test('commit 說明的「底線例外」：要寫規則名稱和原因才算', () => {
  assert.deepEqual([...acknowledged('修 bug\n\n底線例外：test-deleted 舊的天賦卡整張拿掉')], ['test-deleted']);
  assert.deepEqual([...acknowledged('底線例外：test-deleted、assertion-removed 功能下架')].sort(), ['assertion-removed', 'test-deleted']);
  assert.equal(acknowledged('底線例外：test-deleted').size, 0, '沒寫原因不算');
  assert.equal(acknowledged('這次沒有底線例外：test-deleted 不用').size, 0, '要在行首');
});

test('正常的改法不擋：加測試、改寫斷言、改名、加嚴門檻、寫了原因的 catch、第三方檔案和文件', () => {
  const r = run((x) => {
    x.edit('tests/a.test.js', (s) => s.replace('assert.equal(2, 2);', 'assert.equal(3, 3);\n  assert.ok(true);'));
    x.edit('js/app.js', (s) => `${s}export function y() {\n  try { return JSON.parse('{}'); } catch { /* 壞掉的資料當成沒有：舊版存的格式 */ }\n  return null;\n}\n`);
    x.edit('CONSTRAINTS.md', (s) => s.replace('≥ 98.5%', '≥ 99%').replace('≥ 465 個', '≥ 470 個'));
    x.write({
      'vendor/lib.js': `try{a()}catch{}\n// TO${'DO'} 上游的\n`,
      'docs/NOTE.md': `提到 eslint-${'disable'} 和 test.sk${'ip'}( 的文件不算。\n`,
      'scripts/tool.mjs': `await ${NET}('https://example.invalid/');\n`,
    });
  }, { commitMsg: 'work' });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /沒有放寬品質底線/);
  const renamed = run((x) => { x.git('mv', 'tests/a.test.js', 'tests/b.test.js'); }, { commitMsg: 'rename' });
  assert.equal(renamed.code, 0, `改名不算刪測試：${renamed.out}`);
});

test('測試變簡單：加 skip、only、fixme、todo 都擋（含還沒 commit、還沒 git add 的新檔）', () => {
  for (const form of [`test.sk${'ip'}('二', () => {});`, `test.on${'ly'}('二', () => {});`, `test.fix${'me'}('二', () => {});`, `test('二', { sk${'ip'}: true }, () => {});`]) {
    const r = run((x) => x.edit('tests/a.test.js', (s) => `${s}${form}\n`));
    assert.equal(r.code, 1, form);
    assert.match(r.out, /\[skipped-test\]/);
  }
  const untracked = run((x) => x.write({ 'tests/new.test.js': `test.sk${'ip'}('新的', () => {});\n` }));
  assert.equal(untracked.code, 1);
  assert.match(untracked.out, /\[skipped-test\].*tests\/new\.test\.js/);
});

test('刪測試檔、斷言變少都擋；斷言換成別的（數量一樣）不擋', () => {
  const del = run((x) => rmSync(join(x.dir, 'tests/a.test.js')), { commitMsg: 'del' });
  assert.equal(del.code, 1);
  assert.match(del.out, /\[test-deleted\] 刪掉了測試檔：tests\/a\.test\.js/);
  const fewer = run((x) => x.edit('tests/a.test.js', (s) => s.replace('  assert.equal(2, 2);\n', '')), { commitMsg: 'fewer' });
  assert.equal(fewer.code, 1);
  assert.match(fewer.out, /\[assertion-removed\].*斷言比原本少 1 行/);
  const swap = run((x) => x.edit('tests/a.test.js', (s) => s.replace('assert.equal(2, 2);', 'assert.deepEqual([2], [2]);')), { commitMsg: 'swap' });
  assert.equal(swap.code, 0, swap.out);
});

test('CONSTRAINTS.md：門檻往下調、刪規則、看不出方向的數字變了、自己加例外，都擋', () => {
  const cases = [
    [(s) => s.replace('≥ 98.5%', '≥ 90%'), 'threshold-loosened'],
    [(s) => s.replace('≥ 465 個', '≥ 400 個'), 'threshold-loosened'],
    [(s) => s.replace('| 52 | 不能變少 |', '| 40 | 不能變少 |'), 'threshold-loosened'],
    [(s) => s.replace('≥ 98.5%', '98.5%'), 'threshold-removed'],
    [(s) => s.replace('四類問題都是 0', '四類問題都是 3'), 'threshold-changed'],
    [(s) => s.replace('- test-deleted：不刪測試檔\n', ''), 'rule-removed'],
    [(s) => s.replace('|---|---|---|\n', '|---|---|---|\n| E1 | skipped-test | 暫時 |\n'), 'new-exception'],
  ];
  for (const [fn, rule] of cases) {
    const r = run((x) => x.edit('CONSTRAINTS.md', fn), { commitMsg: 'c' });
    assert.equal(r.code, 1, `${rule}: ${r.out}`);
    assert.match(r.out, new RegExp(`\\[${rule}\\]`));
  }
});

test('這個專案的底線：前端新增對外請求、關掉檢查的註解、新增放行、吞掉錯誤的 catch、沒做完的程式', () => {
  const cases = [
    ['js/app.js', `${NET}('https://example.invalid/collect', { method: 'POST' });`, 'new-network-request'],
    ['sw.js', 'navigator.sendBeacon("/x", data);', 'new-network-request'],
    // V2 L6：WebRTC 不受 CSP 的 connect-src 管；彈出視窗、導到寫死的外站網址是整頁換過去，CSP 也不管
    ['js/app.js', `const pc = new RTCPeer${'Connection'}({ iceServers: [] });`, 'new-network-request'],
    ['js/app.js', `window.op${'en'}('/share?b=' + birth);`, 'new-network-request'],
    ['js/app.js', "location.href = 'https://example.invalid/?b=' + birth;", 'new-network-request'],
    ['js/app.js', 'a.href = `http://example.invalid/${birth}`;', 'new-network-request'],
    ['js/app.js', `// guardrails: ig${'nore'}（這行不想被健檢）`, 'silenced-checker'],
    ['js/app.js', `/* eslint-${'disable'} */`, 'silenced-checker'],
    ['.github/workflows/test.yml', `        continue-on-${'error'}: true`, 'silenced-checker'],
    ['docs/qa/design-qa-waivers.csv', '#b,LOW_CONTRAST,看起來還好', 'new-waiver'],
    ['js/app.js', 'try { run(); } catch (e) {}', 'unfinished-work'],
    ['js/app.js', 'load().catch(() => {});', 'unfinished-work'],
    ['js/app.js', `// TO${'DO'}: 之後再做`, 'unfinished-work'],
    ['js/app.js', `throw new Error('Not ${'implemented'}');`, 'unfinished-work'],
  ];
  for (const [file, line, rule] of cases) {
    const r = run((x) => x.write({ [file]: `${readFileSync(join(x.dir, file), { encoding: 'utf8', flag: 'a+' })}${line}\n` }), { commitMsg: 'c' });
    assert.equal(r.code, 1, `${rule}: ${line}: ${r.out}`);
    assert.match(r.out, new RegExp(`\\[${rule}\\]`));
  }
  // 測試和開發腳本可以連網（E2E 本來就會開本機伺服器）
  const ok = run((x) => x.write({ 'tests/helper.js': `export const get = (u) => ${NET}(u);\n` }), { commitMsg: 'c' });
  assert.equal(ok.code, 0, ok.out);
  // SVG 的命名空間是識別字、不會連線；只有註解的網址（寫出處）也不算
  const ns = run((x) => x.write({ 'js/app.js': "const SVG_NS = 'http://www.w3.org/2000/svg';\n// 規則出處：https://example.invalid/rules\n" }), { commitMsg: 'c' });
  assert.equal(ns.code, 0, ns.out);
});

test('使用者同意過的放寬：commit 說明寫「底線例外：規則 原因」就放行並印出來；寫別的規則、沒寫原因都不算', () => {
  const del = (x) => rmSync(join(x.dir, 'tests/a.test.js'));
  const ok = run(del, { commitMsg: '拿掉舊功能\n\n底線例外：test-deleted 舊的天賦卡整張拿掉，使用者同意' });
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /登記了「底線例外」[\s\S]*\[test-deleted\]/);
  assert.equal(run(del, { commitMsg: '底線例外：skipped-test 寫錯規則' }).code, 1);
  assert.equal(run(del, { commitMsg: '底線例外：test-deleted' }).code, 1);
});

test('沒辦法檢查時結束碼是 2（不能被當成沒問題）', () => {
  const r = run(() => {}, { base: 'no-such-branch' });
  assert.equal(r.code, 2);
  assert.match(r.out, /沒辦法檢查/);
});

test('純函式：parseDiff 分得出刪檔與改名，findLoosening 只看程式檔', () => {
  const diff = [
    'diff --git a/tests/x.test.js b/tests/x.test.js', 'deleted file mode 100644', '--- a/tests/x.test.js', '+++ /dev/null', '@@ -1 +0,0 @@', '-assert.ok(1);',
    'diff --git a/docs/a.md b/docs/a.md', '--- a/docs/a.md', '+++ b/docs/a.md', '@@ -0,0 +1 @@', `+test.sk${'ip'}('x', () => {});`,
  ].join('\n');
  const parsed = parseDiff(diff);
  assert.deepEqual(parsed.deleted, ['tests/x.test.js']);
  assert.deepEqual(findLoosening(parsed).map((f) => f.rule), ['test-deleted']);
});

test('內容安全政策（index.html 的 CSP）：多准任何來源、拿掉限制、整行拿掉都擋；加嚴和第一次加上不擋', () => {
  const BASE = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
  const meta = (c) => `  <meta http-equiv="Content-Security-Policy" content="${c}">`;
  const diff = (was, now) => ['diff --git a/index.html b/index.html', '--- a/index.html', '+++ b/index.html', '@@ -1 +1 @@',
    ...(was ? [`-${meta(was)}`] : []), ...(now ? [`+${meta(now)}`] : [])].join('\n');
  const check = (was, now) => findLoosening(parseDiff(diff(was, now))).filter((f) => f.rule === 'csp-loosened').map((f) => f.text);
  // 放寬：行內程式、接新的網站（包括 AI 短評 Worker，要使用者同意）、拿掉 object-src（退回 default-src 的 'self'）、拿掉 base-uri（變成不限制）、整行拿掉
  assert.deepEqual(check(BASE, BASE.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")), ["script-src 多了 'unsafe-inline'"]);
  assert.deepEqual(check(BASE, BASE.replace("connect-src 'self' blob:", "connect-src 'self' blob: https://star-ai.example.workers.dev")), ['connect-src 多了 https://star-ai.example.workers.dev']);
  assert.deepEqual(check(BASE, BASE.replace("; object-src 'none'", '')), ["object-src 多了 'self'"]);
  assert.deepEqual(check(BASE, BASE.replace("; base-uri 'none'", '')), ['base-uri 多了 *']);
  assert.deepEqual(check(BASE, BASE.replace("default-src 'self'", 'default-src *')), ['default-src 多了 *']);
  assert.deepEqual(check(BASE, null), ['內容安全政策整行被拿掉了']);
  // 加嚴、沒變、第一次加上：不擋
  assert.deepEqual(check(BASE, BASE.replace("; img-src 'self' blob:", '')), [], '拿掉 img-src 會退回 default-src 的 self，是加嚴');
  assert.deepEqual(check(BASE, `${BASE}; frame-src 'none'; upgrade-insecure-requests`), []);
  assert.deepEqual(check(BASE, BASE), []);
  assert.deepEqual(check(null, BASE), []);
  // 原本不限制（*）時，改成有限制是加嚴；但 * 不包含行內程式和 data:，多了這些照樣擋
  assert.deepEqual(check(`${BASE}; frame-src *`, `${BASE}; frame-src 'self'`), []);
  assert.deepEqual(check(`${BASE}; frame-src *`, `${BASE}; frame-src * data:`), ['frame-src 多了 data:']);
});
