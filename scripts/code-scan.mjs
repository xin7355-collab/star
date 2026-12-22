#!/usr/bin/env node
// 程式碼弱點掃描（Semgrep）：外部規則庫的判斷，AI 改程式騙不過它（CONSTRAINTS.md「至少要有一項不是這個專案自己寫的判斷」）。
//
// 為什麼這樣做：
// - Semgrep 版本（requirements-dev.txt）和規則庫的 commit（RULES_COMMIT）都固定：上游加新規則不會突然讓 CI 變紅，
//   本機和 CI 掃出來的一樣。要更新就兩個一起改、重新逐條判斷，再更新 CONSTRAINTS.md 的上限。
// - 規則從 GitHub 的 semgrep/semgrep-rules 用 git 取（雲端工作階段連不到 semgrep.dev 的規則庫）。規則庫的授權只允許使用、
//   不能轉發，所以不放進 repo，要用時才抓到 node_modules/.cache（不進 git）。
// - 只掃自己寫的程式：vendor（第三方函式庫）、打包檔、自動產生的資料、開發用技能不掃——那些的問題不是在這裡改。
// - 門檻讀 CONSTRAINTS.md：ERROR 等級 0 個；WARNING 等級照 2026-11-30 逐條判斷完的數量當上限（都是誤報或已知的低風險），
//   只能變少；掃不了的規則或檔案也算一項（不能默默少掃）。
//
// 用法：node scripts/code-scan.mjs（npm run scan:code）；--print-version 只印要裝的 Semgrep 版本（CI 安裝用）
// 結束碼：0 通過、1 超過門檻、2 沒辦法掃（沒裝 Semgrep、抓不到規則、讀不到門檻）。
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const RULES_REPO = 'https://github.com/semgrep/semgrep-rules';
export const RULES_COMMIT = 'a5ad1714f00c9f7fde980cab0ea1d6dc6d414fd2';
/** 用規則庫的哪幾區：前端與 Node 腳本、HTML、GitHub Actions 工作流、寫死的金鑰 */
export const CONFIGS = ['javascript', 'html', 'yaml/github-actions', 'generic/secrets'];
/** 不掃的：第三方、自動產生、測試輸出、開發用技能（tests/code-scan.test.js 檢查這裡只放這幾類） */
export const EXCLUDES = ['vendor', 'node_modules', 'test-results', 'playwright-report', '.claude', 'worker/dist', 'js/ui/illos', '*-data.js'];

/** requirements-dev.txt 裡固定的 Semgrep 版本 */
export function semgrepVersion(text) {
  const m = String(text).match(/^semgrep==([\d.]+)\s*$/m);
  return m ? m[1] : null;
}

/** CONSTRAINTS.md 的門檻：「| 程式碼弱點（Semgrep …） | ≤ 數字 個 |」 */
export function scanLimitsOf(text) {
  const get = (label) => {
    const row = String(text).split('\n').find((l) => l.trim().startsWith(`| ${label} |`));
    const m = row && row.split('|')[2].match(/≤\s*(\d+)/);
    if (!m) throw new Error(`CONSTRAINTS.md 找不到「${label}」的上限（要寫成「| ${label} | ≤ 數字 個 |」）。`);
    return Number(m[1]);
  };
  return { error: get('程式碼弱點（Semgrep ERROR）'), warning: get('程式碼弱點（Semgrep WARNING）'), broken: get('程式碼弱點（Semgrep 掃不了的）') };
}

/** Semgrep 的 JSON 結果整理成各等級的數量和清單 */
export function summarize(json) {
  const out = { error: [], warning: [], info: [], broken: [] };
  for (const r of json.results || []) {
    const sev = String(r.extra && r.extra.severity || '').toLowerCase();
    const item = { rule: String(r.check_id || '').split('.').pop(), file: r.path, line: r.start ? r.start.line : 0 };
    if (sev === 'error') out.error.push(item);
    else if (sev === 'warning') out.warning.push(item);
    else out.info.push(item);
  }
  for (const e of json.errors || []) out.broken.push({ rule: String(e.rule_id || e.type || '').split('.').pop(), file: e.path || '', line: 0 });
  return out;
}

/** 和門檻比，回傳要說的問題（空陣列＝通過） */
export function judgeScan(sum, lim) {
  const out = [];
  if (sum.error.length > lim.error) out.push(`ERROR 等級 ${sum.error.length} 個（上限 ${lim.error}）：這是真的弱點，修程式，不要用註解把它關掉。`);
  if (sum.warning.length > lim.warning) out.push(`WARNING 等級 ${sum.warning.length} 個，比上限 ${lim.warning} 多：新加的程式有可疑寫法，看下面清單裡新的那幾個。`);
  if (sum.broken.length > lim.broken) out.push(`掃不了的規則或檔案 ${sum.broken.length} 個，比上限 ${lim.broken} 多：有檔案沒被掃到（語法 Semgrep 看不懂？），看下面清單。`);
  return out;
}

function fail(code, msg) {
  console.error(`code-scan：${msg}`);
  process.exit(code);
}

/** 規則庫抓到固定的 commit（已經是那一版就不重抓） */
function ensureRules(dir) {
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    if (existsSync(join(dir, '.git')) && git('rev-parse', 'HEAD') === RULES_COMMIT) return;
    mkdirSync(dir, { recursive: true });
    if (!existsSync(join(dir, '.git'))) git('init', '-q');
    git('fetch', '-q', '--depth', '1', RULES_REPO, RULES_COMMIT);
    git('checkout', '-q', '--force', 'FETCH_HEAD');
  } catch (e) {
    fail(2, `抓不到規則庫 ${RULES_REPO}（${RULES_COMMIT.slice(0, 7)}）：${String(e.stderr || e.message).trim().slice(0, 200)}。網路恢復後再跑一次。`);
  }
}

function main() {
  const req = readFileSync(join(ROOT, 'requirements-dev.txt'), 'utf8');
  const version = semgrepVersion(req);
  if (process.argv.includes('--print-version')) {
    if (!version) fail(2, 'requirements-dev.txt 沒有寫 semgrep==版本。');
    console.log(version);
    return;
  }
  let lim;
  try { lim = scanLimitsOf(readFileSync(join(ROOT, 'CONSTRAINTS.md'), 'utf8')); } catch (e) { fail(2, e.message); }
  const bin = process.env.SEMGREP || 'semgrep';
  const ver = spawnSync(bin, ['--version'], { encoding: 'utf8' });
  if (ver.status !== 0) fail(2, `找不到 Semgrep：pip install semgrep==${version}（或用環境變數 SEMGREP 指定位置）。`);
  if (ver.stdout.trim() !== version) console.warn(`code-scan：裝的 Semgrep 是 ${ver.stdout.trim()}，固定的是 ${version}，結果可能和 CI 不同。`);
  const rules = process.env.SEMGREP_RULES || join(ROOT, 'node_modules/.cache/semgrep-rules');
  ensureRules(rules);
  // 每條規則、每個檔的時限預設 5 秒：機器同時在跑別的測試時，最長的 js/views/destiny.js 會逾時，報成「掃不了」的假紅燈，
  // 逾時三條還會整個檔跳過（少掃，不只是紅燈）。給足 60 秒，忙的時候慢一點、掃得一樣完整
  const args = ['scan', '--metrics=off', '--disable-version-check', '--json', '--quiet', '--timeout', '60',
    ...CONFIGS.flatMap((c) => ['--config', join(rules, c)]), ...EXCLUDES.flatMap((x) => ['--exclude', x]), '.'];
  const run = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  let json;
  try { json = JSON.parse(run.stdout); } catch { fail(2, `Semgrep 沒有產生結果（結束碼 ${run.status}）：${String(run.stderr).trim().slice(-300)}`); }
  const sum = summarize(json);
  const show = (list, tag) => list.forEach((x) => console.log(`  ${tag} ${x.rule}  ${x.file}${x.line ? `:${x.line}` : ''}`));
  console.log(`code-scan：Semgrep ${ver.stdout.trim()}，規則 ${RULES_COMMIT.slice(0, 7)}；ERROR ${sum.error.length}、WARNING ${sum.warning.length}、INFO ${sum.info.length}、掃不了的 ${sum.broken.length}`);
  show(sum.error, 'ERROR  ');
  show(sum.warning, 'WARNING');
  show(sum.broken, '掃不了 ');
  const problems = judgeScan(sum, lim);
  if (problems.length) {
    for (const p of problems) console.error(`- ${p}`);
    process.exit(1);
  }
  console.log(`code-scan：通過（上限 ERROR ${lim.error}、WARNING ${lim.warning}、掃不了的 ${lim.broken}）。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
