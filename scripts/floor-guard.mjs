#!/usr/bin/env node
// 品質底線守門（floor-guard）：看「這次的變更」有沒有偷偷降低 CONSTRAINTS.md 的品質底線。
//
// 為什麼要有：這個 repo 的改動由 AI 直接合併到 main，測試也是 AI 寫的。遇到紅燈時最便宜的路是刪測試、加 skip、
// 拿掉斷言、調低門檻、加一行關掉檢查的註解——每一步看起來都很小，累積下來測試就只剩裝飾。這裡專門擋這些動作：
// 加嚴不吭聲，放寬一定大聲。
//
// 改寫自 constraint-driven-development 技能附的參考實作（addyosmani/agent-skills，MIT，見 NOTICE.md）。和原版不同的地方：
// - 加上這個專案的規則：前端不新增對外請求（生日、名單只能留在手機）、版面稽核與金鑰掃描的放行清單、guardrails: ignore。
// - 斷言改成「這個檔案比原本少才算」：每一輪都會改寫 E2E 的斷言（換掉舊卡片的檢查），逐行比會一直誤報，誤報多了就沒人看。
// - 樣式比對只看程式檔（文件裡提到 eslint-disable、TODO 不算），也不看第三方與自動產生的檔案（vendor、打包檔、技能）。
// - 真的要放寬時（使用者同意過），commit 說明寫「底線例外：規則名稱 原因」，那一條就放行，但照樣印出來。
// - 中文的方向字（至少、不能變少…）也讀得懂。
//
// 用法：node scripts/floor-guard.mjs [--base <ref>]（預設 origin/main）
// 結束碼：0 沒有放寬（或每一項都登記了例外）、1 有放寬、2 沒辦法檢查（不是 git repo、找不到比較基準）——2 不能當成 0。
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** 規則名稱與白話（CONSTRAINTS.md 的底線條列用同樣的名稱；tests/constraints.test.js 檢查兩邊一致） */
export const RULES = {
  'skipped-test': '測試新增了 skip／only／todo／fixme',
  'test-deleted': '刪掉了測試檔',
  'assertion-removed': '測試檔的斷言變少了',
  'silenced-checker': '新增了關掉檢查的註解或設定',
  'new-waiver': '新增了版面稽核或金鑰掃描的放行',
  'unfinished-work': '留下沒做完的程式（Not implemented、空的 catch、TODO）',
  'new-network-request': '前端新增了對外請求',
  'rule-removed': 'CONSTRAINTS.md 刪掉了一條規則',
  'threshold-loosened': 'CONSTRAINTS.md 的門檻放寬了',
  'threshold-removed': 'CONSTRAINTS.md 的門檻被拿掉了',
  'threshold-changed': 'CONSTRAINTS.md 的數字變了（看不出是加嚴還是放寬）',
  'new-exception': 'CONSTRAINTS.md 的例外表多了一列',
  'csp-loosened': 'index.html 的內容安全政策（CSP）放寬了',
};

// 樣式用字串拼起來：這個檔案自己的原始碼不能剛好命中這些樣式（否則第一次加進來就擋到自己）
const alt = (...xs) => xs.join('|');
// silenced-checker：關掉檢查的註解或設定
const SUPPRESSIONS = new RegExp(alt('@ts-' + 'ignore', '@ts-' + 'nocheck', '@ts-' + 'expect-error', 'eslint-' + 'disable', 'biome-' + 'ignore',
  '# *no' + 'qa', '# *type: *' + 'ignore', 'istanbul ' + 'ignore', 'c8 ' + 'ignore', 'no' + 'semgrep', 'gitleaks:' + 'allow', 'Stryker ' + 'disable',
  'guardrails:\\s*' + 'ignore', 'continue-on-' + 'error:\\s*true'));
// unfinished-work：沒做完的程式、吞掉錯誤的空 catch（寫了註解說明為什麼的不算）
const STUBS = new RegExp(alt('throw new \\w*Error\\([^)]*[Nn]ot ' + 'implemented', 'catch\\s*(\\(\\s*\\w*\\s*\\))?\\s*\\{\\s*\\}',
  '\\.catch\\(\\s*\\(\\s*\\w*\\s*\\)\\s*=>\\s*\\{\\s*\\}\\s*\\)', '\\bTO' + 'DO\\b', '\\bFIX' + 'ME\\b'));
// skipped-test：測試變簡單（only 也算：其他測試就不跑了）
const SKIPS = new RegExp(alt('\\.(sk' + 'ip|on' + 'ly|to' + 'do|fix' + 'me)\\s*\\(', '\\{\\s*(sk' + 'ip|to' + 'do)\\s*:', '\\bx' + 'it\\s*\\(',
  '\\bx' + 'describe\\s*\\(', '\\bt\\.sk' + 'ip\\s*\\(', '@pytest\\.mark\\.sk' + 'ip'));
// new-network-request：前端送出資料的方法。WebRTC 不受 CSP 的 connect-src 管；彈出視窗、寫死的外站網址是整頁導過去，
// CSP 也擋不到（網址可以帶上生日）。所以這三種在程式碼這一層就擋，不靠瀏覽器。
const NETWORK = new RegExp(alt('\\bfe' + 'tch\\s*\\(', 'send' + 'Beacon\\s*\\(', 'new\\s+Web' + 'Socket\\s*\\(', 'new\\s+Event' + 'Source\\s*\\(', 'XMLHttp' + 'Request',
  'RTCPeer' + 'Connection', '\\bwindow\\.op' + 'en\\s*\\('));
// 寫死的外站網址（字串開頭就是 http(s)://）。SVG、XML 的命名空間（www.w3.org）是識別字、不會連線，不算；只有註解的那一行也不算
const EXTERNAL_URL = new RegExp(`['"\`]https?:/` + `/(?!www\\.w3\\.org/)`);
const COMMENT_ONLY = /^\s*(\/\/|\/?\*)/;
const ASSERT = /\b(expect|assert)\b/;

const isTest = (f) => /\.(test|spec)\.[cm]?[jt]s$/.test(f) || /(^|\/)test_[^/]*\.py$|_test\.py$/.test(f);
const isCode = (f) => /\.([cm]?js|ts|py|sh|ya?ml|html|css)$/.test(f);
// 第三方、自動產生、測試輸出：裡面的 TODO、catch{} 不是這次寫的程式（重新打包 vendor 時不該被擋）
const isGenerated = (f) => /^(vendor|worker\/dist|node_modules|test-results|playwright-report|docs\/img|js\/ui\/illos|\.claude\/skills)\//.test(f)
  || /-data\.js$|\.min\.js$|package-lock\.json$/.test(f);
// 守門員自己和它的測試：原始碼裡本來就寫著要找的樣式；但「刪測試、斷言變少」照樣檢查
const isGuardItself = (f) => f === 'scripts/floor-guard.mjs' || f === 'tests/floor-guard.test.js';
const isFrontend = (f) => /^js\//.test(f) || f === 'sw.js';
const isConstraints = (f) => /(^|\/)CONSTRAINTS\.md$/.test(f);
const isWaiverList = (f) => f === 'docs/qa/design-qa-waivers.csv' || f === '.commit-craft-allow';

// csp-loosened：index.html 的內容安全政策是「資料不會被送到別的網站」在瀏覽器層級的保證。
// 任何指令實際准的來源變多（新網站、行內程式、eval…）都算放寬；接 AI 短評 Worker 也算，要使用者同意。
const CSP_LINE = /http-equiv="Content-Security-Policy" content="([^"]*)"/;
// 沒寫就沿用 default-src 的指令；其他指令（base-uri、form-action…）沒寫等於不限制
const CSP_FALLS_BACK = new Set(['script-src', 'style-src', 'img-src', 'connect-src', 'font-src', 'object-src', 'media-src', 'frame-src', 'child-src', 'worker-src', 'manifest-src']);
/** 一行裡的 CSP：{ 指令: Set(來源) }；這行沒有 CSP 就是 null */
export function cspOf(text) {
  const m = String(text).match(CSP_LINE);
  if (!m) return null;
  const out = {};
  for (const part of m[1].split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) out[name] = new Set(values);
  }
  return out;
}
/** 從 before 到 after，哪些指令實際准的來源變多了（列成「指令 多了 來源」） */
export function cspWidened(before, after) {
  const effective = (csp, name) => csp[name] || (CSP_FALLS_BACK.has(name) ? csp['default-src'] : null) || new Set(['*']);
  const out = [];
  for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const was = effective(before, name);
    // 'none' 什麼都不准，多了它是加嚴；原本是 *（不限制）時只有行內、eval、data:、blob: 這類 * 不包含的才算多
    const coveredByStar = (v) => was.has('*') && !/^'unsafe-|^(data|blob|filesystem):$/.test(v);
    const extra = [...effective(after, name)].filter((v) => v !== "'none'" && !was.has(v) && !coveredByStar(v));
    if (extra.length) out.push(`${name} 多了 ${extra.join(' ')}`);
  }
  return out;
}

// CONSTRAINTS.md：一條規則是一個條列或表格的一列（用條列冒號前的字、表格第一格當名稱）
const ruleKey = (t) => {
  const s = t.trim();
  if (s.startsWith('|')) return s.split('|').map((c) => c.trim()).filter(Boolean)[0] ?? '';
  if (/^[-*] /.test(s)) return s.slice(2).split(/[:：]/)[0].trim();
  return null; // 段落、標題、日期不是規則
};
const isException = (t) => /^\| *[WE]\d+ *\|/.test(t.trim());
const MIN_BEFORE = /(>=|≥|至少|不低於|不少於|最少|at least|minimum|\bmin\b|no less than|not fall|not drop)\s*$/;
const MAX_BEFORE = /(<=|≤|最多|不超過|不高於|at most|maximum|\bmax\b|no more than|under|below|not grow|not exceed)\s*$/;
const MIN_AFTER = /^\s*\S*\s*(以上|或更多|不能變少|不能降低|不能低於|or more|or higher|must not fall|must not drop)/;
const MAX_AFTER = /^\s*\S*\s*(以下|或更少|不能變多|不能超過|or less|or lower|must not grow|must not exceed)/;
/** 一行裡的每個數字和它的方向（min：往下是放寬；max：往上是放寬；null：看不出來，變了就報） */
export function thresholds(t) {
  const out = [];
  const re = /\d+(?:\.\d+)?/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 40).toLowerCase();
    const dir = MIN_BEFORE.test(before) || MIN_AFTER.test(after) ? 'min' : MAX_BEFORE.test(before) || MAX_AFTER.test(after) ? 'max' : null;
    out.push({ n: Number(m[0]), dir });
  }
  return out;
}

/** 解析 unified diff：加的行、刪的行、刪掉的檔案（改名不算刪除） */
export function parseDiff(diff) {
  const added = [];
  const removed = [];
  const deleted = [];
  const pathOf = (s) => s.replace(/^[ab]\//, '');
  let file = '';
  let oldFile = '';
  let inHeader = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff ')) inHeader = true;
    else if (line.startsWith('@@')) inHeader = false;
    else if (inHeader) {
      if (line.startsWith('--- ')) oldFile = pathOf(line.slice(4));
      else if (line.startsWith('+++ ')) {
        const newFile = pathOf(line.slice(4));
        file = newFile === '/dev/null' ? oldFile : newFile;
        if (newFile === '/dev/null') deleted.push(file);
      }
    } else if (line.startsWith('+')) added.push({ file, text: line.slice(1) });
    else if (line.startsWith('-')) removed.push({ file, text: line.slice(1) });
  }
  return { added, removed, deleted };
}

/** 找出放寬底線的動作 */
export function findLoosening({ added, removed, deleted }) {
  const findings = [];
  const flag = (rule, file, text) => findings.push({ rule, file, text: String(text).trim().slice(0, 120) });
  const scan = (f) => isCode(f) && !isGenerated(f) && !isGuardItself(f);

  for (const { file, text } of added) {
    if (scan(file) && SUPPRESSIONS.test(text)) flag('silenced-checker', file, text);
    if (scan(file) && STUBS.test(text)) flag('unfinished-work', file, text);
    if (scan(file) && isTest(file) && SKIPS.test(text)) flag('skipped-test', file, text);
    if (scan(file) && isFrontend(file) && (NETWORK.test(text) || (EXTERNAL_URL.test(text) && !COMMENT_ONLY.test(text)))) {
      flag('new-network-request', file, text);
    }
    if (isWaiverList(file) && text.trim() && !/^id,code,reason$/.test(text.trim())) flag('new-waiver', file, text);
    if (isConstraints(file) && isException(text)) flag('new-exception', file, text);
  }

  // index.html 的 CSP：和原本那行比；整行拿掉、或任何指令准的來源變多都算放寬（第一次加上 CSP 是加嚴，不報）
  const cspWas = removed.filter((l) => l.file === 'index.html').map((l) => cspOf(l.text)).find(Boolean);
  if (cspWas) {
    const cspNow = added.filter((l) => l.file === 'index.html').map((l) => cspOf(l.text)).find(Boolean);
    if (!cspNow) flag('csp-loosened', 'index.html', '內容安全政策整行被拿掉了');
    else {
      const wider = cspWidened(cspWas, cspNow);
      if (wider.length) flag('csp-loosened', 'index.html', wider.join('、'));
    }
  }

  // 刪測試檔；留著的測試檔，斷言比原本少
  for (const f of deleted) if (isTest(f)) flag('test-deleted', f, '整個檔案刪掉了');
  const net = new Map();
  for (const { file, text } of added) if (isTest(file) && ASSERT.test(text)) net.set(file, (net.get(file) || 0) + 1);
  for (const { file, text } of removed) if (isTest(file) && !deleted.includes(file) && ASSERT.test(text)) net.set(file, (net.get(file) || 0) - 1);
  for (const [f, n] of net) if (n < 0) flag('assertion-removed', f, `斷言比原本少 ${-n} 行`);

  // CONSTRAINTS.md 的規則被刪、門檻被放寬。同一條規則用名稱配對；數字照方向分組依序配對
  const removedRules = removed.filter((l) => isConstraints(l.file) && ruleKey(l.text) !== null);
  const addedRules = added.filter((l) => isConstraints(l.file) && ruleKey(l.text) !== null);
  for (const r of removedRules) {
    const a = addedRules.find((x) => ruleKey(x.text) === ruleKey(r.text));
    if (!a) {
      if (!isException(r.text)) flag('rule-removed', r.file, r.text); // 拿掉例外是加嚴，不報
      continue;
    }
    const before = thresholds(r.text);
    const after = thresholds(a.text);
    let verdict = null;
    for (const dir of ['min', 'max', null]) {
      const was = before.filter((x) => x.dir === dir);
      const now = after.filter((x) => x.dir === dir);
      was.forEach((b, i) => {
        const n = now[i];
        if (verdict) return;
        if (!n) verdict = 'threshold-removed';
        else if (n.n === b.n) return;
        else if (dir === 'min' ? n.n < b.n : dir === 'max' ? n.n > b.n : true) verdict = dir ? 'threshold-loosened' : 'threshold-changed';
      });
    }
    if (verdict) flag(verdict, r.file, `${r.text.trim()}  →  ${a.text.trim()}`);
  }
  return findings;
}

/** commit 說明裡登記的例外：「底線例外：規則名稱[、規則名稱] 原因」（沒寫原因的不算） */
export function acknowledged(messages) {
  const out = new Set();
  for (const line of String(messages).split('\n')) {
    // 規則名稱用「、」或「,」連在一起、不留空白；不用巢狀的重複樣式（Semgrep 指出那種寫法遇到很長的行會回溯很久）
    const m = line.match(/^\s*底線例外[:：]\s*(\S+)\s+\S/);
    if (m) m[1].split(/[,、]/).filter((r) => /^[a-z-]+$/.test(r)).forEach((r) => out.add(r));
  }
  return out;
}

function main() {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--base');
  const base = i > -1 && argv[i + 1] ? argv[i + 1] : 'origin/main';
  // git diff --no-index 兩邊不同時結束碼是 1（新檔案本來就這樣），那個輸出要留；其他失敗一律當成沒辦法檢查
  const git = (args, { diffExit = false } = {}) => {
    try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }); }
    catch (e) { return diffExit && e.status === 1 && typeof e.stdout === 'string' ? e.stdout : null; }
  };
  const bail = (msg) => { console.error(`floor-guard：沒辦法檢查——${msg}`); process.exit(2); };

  // 從 repo 最上層跑：git ls-files 只列目前資料夾底下的檔案，從子資料夾跑會漏掉別處新加的檔案
  const top = git(['rev-parse', '--show-toplevel'])?.trim();
  if (!top) bail('這裡不是 git repo。');
  process.chdir(top);
  const mergeBase = git(['merge-base', base, 'HEAD'])?.trim();
  if (!mergeBase) bail(`找不到和 ${base} 的共同起點（淺層複製或沒有這個分支）：CI 要用 fetch-depth: 0，本機先 git fetch origin main。`);

  // 追蹤中的變更（含還沒 commit 的）＋還沒加進 git 的新檔案（git diff 看不到）；-M 讓改名不被當成刪檔
  const tracked = git(['diff', '-M', '--unified=0', mergeBase, '--']);
  if (tracked === null) bail(`沒辦法和 ${mergeBase} 比較。`);
  const untrackedFiles = git(['ls-files', '--others', '--exclude-standard']);
  if (untrackedFiles === null) bail('沒辦法列出新檔案。');
  const untracked = untrackedFiles.split('\n').filter(Boolean).map((f) => {
    const d = git(['diff', '--no-index', '--unified=0', '/dev/null', f], { diffExit: true });
    if (d === null) bail(`沒辦法讀新檔案 ${f}。`);
    return d;
  }).join('\n');

  const findings = findLoosening(parseDiff(`${tracked}\n${untracked}`));
  if (!findings.length) {
    console.log(`floor-guard：沒有放寬品質底線（和 ${base} 比）。`);
    process.exit(0);
  }
  const ok = acknowledged(git(['log', '--format=%B', `${mergeBase}..HEAD`]) ?? '');
  const open = findings.filter((f) => !ok.has(f.rule));
  const show = (f) => `  [${f.rule}] ${RULES[f.rule] || ''}：${f.file}：${f.text}`;
  if (findings.length > open.length) {
    console.log('floor-guard：這些放寬在 commit 說明登記了「底線例外」（使用者同意過才能寫）：');
    for (const f of findings.filter((x) => ok.has(x.rule))) console.log(show(f));
  }
  if (!open.length) process.exit(0);
  console.error(`floor-guard：${open.length} 個會降低品質底線的變更：`);
  for (const f of open) console.error(show(f));
  console.error('\n每一項都是讓檢查變鬆的動作。請修程式讓檢查通過，不要放寬檢查。');
  console.error('真的要放寬（例如整個功能拿掉、測試跟著刪）：先問使用者，同意後在 commit 說明加一行「底線例外：規則名稱 原因」。');
  if (open.some((f) => f.rule === 'rule-removed')) console.error('rule-removed 也可能只是規則改了名字：改名和改門檻分成兩個 commit。');
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
