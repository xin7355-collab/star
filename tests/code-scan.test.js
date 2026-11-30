// scripts/code-scan.mjs（Semgrep 程式碼弱點掃描）的判斷：離線測，不需要裝 Semgrep（用假的掃描結果）。
// 要確認：版本和門檻讀得到；ERROR 一個就擋、WARNING 和掃不了的不能超過上限；不掃的只有第三方和自動產生的檔案
// （有人把自己的程式加進不掃清單，這裡會失敗）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { semgrepVersion, scanLimitsOf, summarize, judgeScan, EXCLUDES, CONFIGS, RULES_COMMIT } from '../scripts/code-scan.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('版本、規則 commit、門檻都讀得到', () => {
  assert.match(semgrepVersion(read('requirements-dev.txt')), /^\d+\.\d+\.\d+$/);
  assert.equal(semgrepVersion('opencc==1\n'), null);
  assert.match(RULES_COMMIT, /^[0-9a-f]{40}$/, '規則庫固定到完整的 commit');
  const lim = scanLimitsOf(read('CONSTRAINTS.md'));
  assert.equal(lim.error, 0, 'ERROR 等級一個都不行');
  assert.ok(Number.isInteger(lim.warning) && Number.isInteger(lim.broken));
  assert.throws(() => scanLimitsOf('# 沒有門檻'), /找不到「程式碼弱點（Semgrep ERROR）」/);
});

test('判斷：ERROR 一個就擋；WARNING、掃不了的超過上限才擋；剛好等於上限照過', () => {
  const lim = { error: 0, warning: 2, broken: 1 };
  const r = (sev, file = 'js/app.js') => ({ check_id: `javascript.x.${sev}-rule`, path: file, start: { line: 3 }, extra: { severity: sev } });
  const at = summarize({ results: [r('WARNING'), r('WARNING'), r('INFO')], errors: [{ rule_id: 'yaml.x.curl-eval', path: 'a.yml' }] });
  assert.deepEqual([at.error.length, at.warning.length, at.info.length, at.broken.length], [0, 2, 1, 1]);
  assert.deepEqual(at.warning[0], { rule: 'WARNING-rule', file: 'js/app.js', line: 3 });
  assert.deepEqual(judgeScan(at, lim), []);
  assert.match(judgeScan(summarize({ results: [r('ERROR')] }), lim)[0], /ERROR 等級 1 個.*不要用註解把它關掉/);
  assert.match(judgeScan(summarize({ results: [r('WARNING'), r('WARNING'), r('WARNING')] }), lim)[0], /WARNING 等級 3 個，比上限 2 多/);
  assert.match(judgeScan(summarize({ errors: [{}, {}] }), lim)[0], /掃不了的規則或檔案 2 個/);
});

test('不掃的只有第三方、自動產生、測試輸出、開發用技能；掃前端、Node 腳本、HTML、工作流、金鑰', () => {
  assert.deepEqual([...EXCLUDES].sort(), ['*-data.js', '.claude', 'js/ui/illos', 'node_modules', 'playwright-report', 'test-results', 'vendor', 'worker/dist'].sort());
  assert.deepEqual(CONFIGS, ['javascript', 'html', 'yaml/github-actions', 'generic/secrets']);
});
