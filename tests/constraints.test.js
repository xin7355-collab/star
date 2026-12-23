// 品質底線的設定要彼此一致（CONSTRAINTS.md、scripts/floor-guard.mjs、scripts/coverage-gate.mjs、CI、package.json）。
// 為什麼要測：底線寫在文件裡、檢查寫在程式裡、跑在 CI 裡，三個地方各改各的就會變成「文件說有擋、其實沒在跑」。
// 有人把 CI 的檢查拿掉時這裡會失敗；要讓它過就得刪這裡的斷言——那會被 floor-guard 擋（assertion-removed）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { RULES } from '../scripts/floor-guard.mjs';
import { limitsOf, resultsOf, judge } from '../scripts/coverage-gate.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
/** 工作流裡某一個 job 的整段設定（到下一個 job 為止；其他 job 的時限、權限不能混進來算） */
const jobOf = (yml, name) => {
  const at = yml.indexOf(`\n  ${name}:\n`);
  assert.ok(at >= 0, `工作流少了 ${name}`);
  const next = yml.slice(at + 1).search(/\n {2}[\w-]+:\n/);
  return next < 0 ? yml.slice(at) : yml.slice(at, at + 1 + next);
};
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
  assert.ok(yml.includes('node scripts/design-tokens.mjs'), 'CI 少了：設計變數（css 寫死的值）');
  // 第三方 action 固定到完整的 commit（標籤可以被改指到別的程式）
  const uses = [...yml.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 5);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/, `沒有固定 commit：${u}`);
});

test('上線：每一個檢查都過、只在 main 才上線；能寫入網站的只有最後一段；E2E 測的就是要上線的那一份', () => {
  const yml = read('.github/workflows/test.yml');
  const names = [...yml.split('\njobs:\n')[1].matchAll(/^ {2}([\w-]+):$/gm)].map((m) => m[1]);
  const site = jobOf(yml, 'site');
  const deploy = jobOf(yml, 'deploy');
  const e2e = jobOf(yml, 'e2e');
  // site 要等每一個檢查：之後加了新的檢查、忘了列進 needs，就會變成紅燈也照樣上線
  const needs = site.match(/\n {4}needs: \[([^\]]+)\]/)[1].split(',').map((x) => x.trim());
  assert.deepEqual(needs.sort(), names.filter((n) => n !== 'site' && n !== 'deploy').sort());
  assert.match(site, /\n {4}if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\n/);
  assert.match(deploy, /\n {4}needs: site\n {4}if: needs\.site\.outputs\.go == 'true'\n/);
  for (const [n, job] of [['site', site], ['deploy', deploy]]) assert.ok(!/always\(\)|cancelled\(\)|failure\(\)/.test(job), `${n} 用了「前面失敗也照跑」的條件`);
  // 寫入網站的權限只有 deploy 有，而且那一段不裝套件、不跑程式
  assert.equal((yml.match(/pages: write/g) || []).length, 1);
  assert.match(deploy, /\n {6}pages: write\n {6}id-token: write\n/);
  assert.ok(!/\brun:|checkout|npm/.test(deploy), 'deploy 只能上線，不能跑程式');
  assert.equal((yml.match(/uses: actions\/deploy-pages@/g) || []).length, 1);
  // 上線的那一份：build:site 做的 _site，E2E 也是測它
  assert.match(site, /run: npm run build:site[\s\S]*uses: actions\/upload-pages-artifact@[\s\S]*path: _site/);
  assert.match(e2e, /run: npm run build:site[\s\S]*SITE_DIR: _site[\s\S]*npm run test:e2e -- --shard="\$PART"/);
  assert.match(read('playwright.config.js'), /process\.env\.SITE_DIR/);
  // 拆開跑的幾份合起來要是全部（1/5、2/5…5/5），少一份就有測試沒跑到
  const parts = e2e.match(/\n {8}part: \[([^\]]+)\]/)[1].split(',').map((x) => x.trim().replace(/'/g, ''));
  const shards = parts.filter((p) => p !== 'layout');
  assert.ok(shards.length > 1 && parts.length === shards.length + 1, parts.join('、'));
  assert.deepEqual(shards, shards.map((_, i) => `${i + 1}/${shards.length}`));
});

// 照時間分份（PWTEST_SHARD_WEIGHTS）是 Playwright 沒寫在文件裡的設定：升級後行為變了，可能有測試沒分到任何一份，
// 每一份照樣綠燈、照樣上線。所以真的把每一份列出來數，不只看設定寫得對不對
test('E2E 照時間分份：每一份列出來加起來剛好是全部，沒有漏掉、沒有重複；最慢的那幾條自己一份', async () => {
  const e2e = jobOf(read('.github/workflows/test.yml'), 'e2e');
  const shards = [...e2e.match(/\n {8}part: \[([^\]]+)\]/)[1].matchAll(/\d+\/\d+/g)].map((m) => m[0]);
  const weights = e2e.match(/\n {10}PWTEST_SHARD_WEIGHTS: '([\d:]+)'\n/)[1];
  assert.equal(weights.split(':').length, shards.length, '權重的個數要和份數一樣');
  // NODE_V8_COVERAGE 清掉：跑覆蓋率時子程式會跟著記，把 Playwright 自己的程式也算進去，只會變慢
  const env = { ...process.env, PW_WEBKIT: '1', NODE_V8_COVERAGE: '' };
  const list = async (args) => {
    const { stdout } = await promisify(execFile)('npx', ['playwright', 'test', '--list', '--reporter=json', ...args],
      { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...env, PWTEST_SHARD_WEIGHTS: args.length ? weights : '' }, maxBuffer: 64e6 });
    const out = [];
    const walk = (s, path) => {
      for (const p of s.specs || []) for (const t of p.tests) out.push([t.projectName, ...path, p.title].join('｜'));
      for (const x of s.suites || []) walk(x, [...path, x.title]);
    };
    for (const s of JSON.parse(stdout).suites) walk(s, []);
    return out;
  };
  const [all, ...parts] = await Promise.all([list([]), ...shards.map((x) => list([`--shard=${x}`]))]);
  assert.ok(all.length > 400, `只列出 ${all.length} 條`);
  assert.equal(new Set(all).size, all.length, '有兩條測試同名，數不準');
  assert.deepEqual(parts.flat().sort(), [...all].sort(), '有測試沒分到任何一份，或分到兩份');
  assert.ok(parts.at(-1).length < all.length / shards.length / 2, `權重沒有生效（最後一份 ${parts.at(-1).length} 條）：會退回平均分，上線要多等十分鐘`);
});

test('CI 安裝瀏覽器：重試前收掉留下來的 apt-get，最壞的安裝時間加上測試放得進 e2e 的時限', () => {
  const yml = read('.github/workflows/test.yml');
  const job = jobOf(yml, 'e2e');
  // 2026-12-09：逾時後 sudo 開的 apt-get 沒跟著結束、佔著套件鎖，重試一開始就失敗（docs/DECISIONS.md）
  for (const cmd of ['sudo pkill -e -KILL -x apt-get', 'sudo pkill -e -KILL -x dpkg', 'sudo dpkg --configure -a']) {
    assert.ok(job.includes(cmd), `e2e 的安裝重試少了收尾：${cmd}`);
  }
  const tries = job.match(/for attempt in ([\d ]+); do/)[1].trim().split(/\s+/).length;
  const [, kill, limit] = job.match(/timeout --kill-after=(\d+) (\d+) npx playwright install/).map(Number);
  const jobMin = Number(job.match(/\n {4}timeout-minutes: (\d+)/)[1]);
  // 有自己時限的步驟（取回、存快取）以最壞情況算滿
  const stepMin = [...job.matchAll(/\n {8}timeout-minutes: (\d+)/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  // 其餘步驟：E2E 最久 12 分鐘（2026-12-23 的 CI 紀錄每份 5～7 分鐘；分份的權重沒生效時，最久那份約 10 分鐘）＋前置約 1 分鐘。
  // 版面和文案稽核自己一份，約 5 分鐘
  const restMin = 13;
  const installMin = (tries * (limit + kill)) / 60;
  assert.ok(tries >= 2, '安裝要能重試');
  assert.ok(installMin + stepMin + restMin <= jobMin,
    `安裝最壞 ${tries} 次×${limit + kill} 秒＝${installMin} 分鐘，加上有時限的步驟 ${stepMin} 分鐘和測試 ${restMin} 分鐘，超過 e2e 的時限 ${jobMin} 分鐘：重試到最後一次時，測試會跑不完就被切掉`);
});

test('CI 系統套件快取：安裝前取回，裝好或失敗都存，快取出錯不擋測試', () => {
  const yml = read('.github/workflows/test.yml');
  const job = jobOf(yml, 'e2e');
  // 2026-12-09：鏡像站慢的機器 3 次重試都裝不完（525922a），改從 Actions 快取拿套件（docs/DECISIONS.md）
  const at = (s) => { const i = job.indexOf(s); assert.ok(i >= 0, `e2e 少了：${s}`); return i; };
  // 存快取排在測試之後：CI 不准用「出錯照樣算過」的設定，存快取出事時，至少測試已經跑完
  const steps = ['uses: actions/cache/restore@', 'sudo cp -t /var/cache/apt/archives', 'npx playwright install --with-deps',
    'npm run test:e2e', 'id: apt-debs', 'uses: actions/cache/save@'];
  const pos = steps.map(at);
  assert.deepEqual([...pos].sort((a, b) => a - b), pos, `順序要是：${steps.join(' → ')}`);
  const step = (s) => { const i = at(s); const start = job.lastIndexOf('\n      - ', i); return job.slice(start, job.indexOf('\n      - ', i)); };
  // 3 次都失敗也要整理、存：已經下載完的套件留給 Re-run，不用從頭下載
  assert.match(step('id: apt-debs'), /if: \$\{\{ !cancelled\(\) && \(steps\.install\.outcome == 'success' \|\| steps\.install\.outcome == 'failure'\) \}\}/);
  assert.match(step('id: install'), /npx playwright install/, '安裝那一步要有 id: install，整理那一步才知道它成功或失敗');
  assert.match(step('uses: actions/cache/save@'), /!cancelled\(\) && github\.event_name == 'push'/, '只在 push 存（pull request 存的快取別的分支用不到）');
  // 快取只是加速，每一步本身都不能失敗：放回、整理的指令失敗時印警告往下跑；下載卡住要放棄（當作沒取到），不能等到逾時
  assert.match(step('sudo cp -t /var/cache/apt/archives'), /-exec sudo cp -t \/var\/cache\/apt\/archives \{\} \+ \|\| echo "\$WARN"/);
  const collect = step('id: apt-debs');
  const has = (s) => { const i = collect.indexOf(s); assert.ok(i >= 0, `整理那一步少了：${s}`); return i; };
  has('cp -t ~/apt-debs) || echo "$WARN"');
  // 裝好時只留現在裝著的那個版本，舊版本、新映像檔用不到的丟掉，快取才不會越存越大。
  // apt-get autoclean 不夠：鏡像站還下載得到的舊版本它不刪（841500a 重跑那次 207 個變 210 個）。3 次都失敗時全部留著給 Re-run
  has('INSTALL: ${{ steps.install.outcome }}');
  const branch = ['if [ "$INSTALL" = success ]; then',
    "dpkg-query -W -f='${Package}_${Version}\\n' | sed 's/:/%3a/g' > \"$RUNNER_TEMP/apt-installed.txt\"",
    '"$RUNNER_TEMP/apt-installed.txt" "$RUNNER_TEMP/apt-all.txt" > "$RUNNER_TEMP/apt-keep.txt"',
    'else', 'cp "$RUNNER_TEMP/apt-all.txt" "$RUNNER_TEMP/apt-keep.txt"', '-a "$RUNNER_TEMP/apt-keep.txt" cp -t ~/apt-debs'].map(has);
  assert.deepEqual([...branch].sort((a, b) => a - b), branch, '裝好才篩「裝著的版本」，失敗時全部留著，最後照清單複製');
  // 只比套件＋版本、不比架構：Ubuntu 26.04 一大半套件的檔名是 _amd64v3.deb，dpkg 記的架構卻是 amd64
  // （dd06731 連架構一起比，207 個只留 20 個）。把工作流裡那行 awk 拿出來，用 CI 上真的檔名跑一次
  assert.ok(!collect.includes('${Architecture}'), '整理那一步不能比架構（檔名 _amd64v3.deb、dpkg 記 amd64）');
  const prog = collect.match(/\n\s+awk '([^']+)' "\$RUNNER_TEMP\/apt-installed\.txt"/)?.[1];
  assert.ok(prog, '整理那一步要用 awk 比對套件＋版本');
  const keep = (installed, all) => {
    const dir = mkdtempSync(join(tmpdir(), 'apt-keep-'));
    try {
      writeFileSync(join(dir, 'installed'), installed.map((l) => `${l}\n`).join(''));
      writeFileSync(join(dir, 'all'), all.map((l) => `${l}\n`).join(''));
      return execFileSync('awk', [prog, join(dir, 'installed'), join(dir, 'all')], { encoding: 'utf8' }).split('\n').filter(Boolean);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const debs = ['gstreamer1.0-plugins-good_1.28.2-2ubuntu0.7_amd64v3.deb', 'gstreamer1.0-plugins-good_1.28.2-2ubuntu0.6_amd64v3.deb',
    'automake_1%3a1.16.5-1.3ubuntu1_all.deb', 'libjson-glib-1.0-0_1.10.8+ds-2_amd64v3.deb', 'sl_5.02-1_amd64.deb'];
  assert.deepEqual(keep(['gstreamer1.0-plugins-good_1.28.2-2ubuntu0.7', 'automake_1%3a1.16.5-1.3ubuntu1', 'sl_5.02-1', 'zlib1g_1%3a1.3.dfsg-3.1'], debs),
    ['gstreamer1.0-plugins-good_1.28.2-2ubuntu0.7_amd64v3.deb', 'automake_1%3a1.16.5-1.3ubuntu1_all.deb', 'sl_5.02-1_amd64.deb'],
    '留裝著的版本（_amd64v3、_all、_amd64 都要認得），丟掉舊版本和沒裝的');
  assert.deepEqual(keep([], debs), [], 'dpkg-query 什麼都沒列出來時一個都不留（印警告、不存），不能全部當成裝著');
  // 存的大小有上限：超過兩段（每段 128 MB）取回會多一段，下面「時限比兩段多 1 分鐘」的算法就不成立
  const cap = Number(collect.match(/if \[ "\$size" -gt (\d+) \]; then echo "\$BIG"; exit 0; fi/)?.[1]);
  assert.ok(cap > 0 && cap < 256, `要存的大小上限 ${cap} MB，要小於兩段（256 MB）`);
  assert.ok(has('"$BIG"') < has('echo "key='), '超過上限要在輸出名稱之前結束（沒有名稱，存那一步就跳過）');
  // 名稱每次都不一樣（內容雜湊＋執行編號＋第幾次）：快取存了就不能改、已經有同名的就存不進去，取回時又是拿「最新建立」的那份。
  // 只用內容雜湊當名稱，內容變回以前存過的樣子就存不進去，最新的一直是舊的那份（c4e0641 分支：取回殘缺的 20 個，
  // 整理出的 207 個和 841500a 存過的同名，被拒絕）。和取回的那份內容一樣就不存，不然每次 push 都多存一份 170 MB。
  // 把工作流裡比對和輸出名稱的那幾行拿出來，用 bash 真的跑
  has('MATCHED: ${{ steps.apt-cache.outputs.cache-matched-key }}');
  const naming = collect.match(/\n(\s+old=[\s\S]*?\n\s+echo "key=[^\n]*)/)?.[1];
  assert.ok(naming, '整理那一步要先和取回的那份比對雜湊，再輸出名稱');
  const p = 'apt-debs-resolute-amd64-';
  const name = (matched, hash) => {
    const dir = mkdtempSync(join(tmpdir(), 'apt-name-'));
    try {
      const out = join(dir, 'out');
      writeFileSync(out, '');
      const env = { PATH: process.env.PATH, PREFIX: p, MATCHED: matched, SAME: 'SAME', GITHUB_RUN_ID: '777', GITHUB_RUN_ATTEMPT: '2', GITHUB_OUTPUT: out };
      const said = execFileSync('bash', ['-e', '-c', `hash=${hash}\n${naming}`], { encoding: 'utf8', env }).trim();
      return { said, key: readFileSync(out, 'utf8').trim() };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  assert.deepEqual(name(`${p}3a67cc52423c4c2d`, '13caccfe94d9d5dc'), { said: '', key: `key=${p}13caccfe94d9d5dc-777-2` },
    '內容和取回的不一樣就存，名稱要加執行編號和第幾次（只用雜湊會撞到以前存過的同名快取）');
  assert.deepEqual(name('', '13caccfe94d9d5dc'), { said: '', key: `key=${p}13caccfe94d9d5dc-777-2` }, '沒取到快取就存');
  assert.deepEqual(name(`${p}13caccfe94d9d5dc`, '13caccfe94d9d5dc'), { said: 'SAME', key: '' }, '和取回的那份（只有雜湊的舊名稱）內容一樣就不存');
  assert.deepEqual(name(`${p}13caccfe94d9d5dc-48429009761-1`, '13caccfe94d9d5dc'), { said: 'SAME', key: '' }, '和取回的那份內容一樣就不存');
  // actions/cache 下載每 128 MB 一段、每段各算一次上限（v6.1.0 原始碼）：套件 160～180 MB 是兩段，最慢「2×上限」才放棄。
  // 時限要比這個多至少 1 分鐘（查詢、解壓縮），不然慢但還在動的下載會撞到時限，這一步失敗、測試全部不跑
  const restore = step('uses: actions/cache/restore@');
  const seg = Number(restore.match(/SEGMENT_DOWNLOAD_TIMEOUT_MINS: '([\d.]+)'/)?.[1]);
  const limit = Number(restore.match(/timeout-minutes: (\d+)/)?.[1]);
  assert.ok(seg > 0, '取回要設 SEGMENT_DOWNLOAD_TIMEOUT_MINS（預設 10 分鐘，卡住會等到逾時）');
  assert.ok(limit - 2 * seg >= 1, `取回的時限 ${limit} 分鐘，要比兩段下載的上限（2×${seg} 分鐘）多至少 1 分鐘`);
  // 取回用的前綴和存的名稱同一個來源，不然永遠取不到存的那份
  assert.match(step('uses: actions/cache/restore@'), /restore-keys: \$\{\{ steps\.apt-key\.outputs\.prefix \}\}/);
  assert.match(step('id: apt-debs'), /PREFIX: \$\{\{ steps\.apt-key\.outputs\.prefix \}\}/);
  // 固定到同一個 commit（40 碼），不跟著標籤跑
  const shas = [...job.matchAll(/uses: actions\/cache\/(?:restore|save)@([0-9a-f]+) # v[\d.]+/g)].map((m) => m[1]);
  assert.equal(shas.length, 2, '取回和存都要寫成「@40 碼 commit # 版本」');
  assert.ok(shas.every((s) => s.length === 40 && s === shas[0]), `取回和存要固定在同一個 commit：${shas.join('、')}`);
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
  assert.equal(scripts.check, 'npm run check:floor && npm run check:perf && npm run check:tokens && npm run test:coverage');
  assert.equal(scripts['check:perf'], 'node scripts/perf-budget.mjs');
  assert.equal(scripts['check:tokens'], 'node scripts/design-tokens.mjs');
  assert.equal(scripts.test, 'node --test "tests/*.test.js"');
});
