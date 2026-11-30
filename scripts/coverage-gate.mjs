#!/usr/bin/env node
// 單元測試＋計算核心（js/core）覆蓋率＋測試數的門檻（CONSTRAINTS.md「有數字的檢查」）。
//
// 為什麼這樣做：
// - 門檻只寫在 CONSTRAINTS.md 一個地方，這裡讀出來；改門檻就改那份檔案，往下調會被 floor-guard 擋。
// - 用 Node 內建的覆蓋率，不另外裝套件。但不用它的 --test-coverage-lines 門檻參數：實測它把小數無條件捨去
//   （85.95 當成 85，覆蓋率 85.94% 照樣過），98.5% 的門檻會悄悄變成 98%。所以讀報表最後的「all files」那一列自己比。
// - CI 用這支取代 npm test：同一批測試只跑一次，順便量覆蓋率和測試數。
//
// 用法：node scripts/coverage-gate.mjs（npm run test:coverage）
// 結束碼：0 通過、1 測試失敗或低於門檻、2 沒辦法檢查（讀不到門檻或報表）。
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** 從 CONSTRAINTS.md 讀門檻：每一項要寫成「| 名稱 | ≥ 數字… |」 */
export function limitsOf(text) {
  const get = (label) => {
    const row = text.split('\n').find((l) => l.trim().startsWith(`| ${label} |`));
    const m = row && row.split('|')[2].match(/≥\s*(\d+(?:\.\d+)?)/);
    if (!m) throw new Error(`CONSTRAINTS.md 找不到「${label}」的門檻（要寫成「| ${label} | ≥ 數字 |」）。`);
    return Number(m[1]);
  };
  return { tests: get('單元測試數'), lines: get('計算核心覆蓋率（行）'), branches: get('計算核心覆蓋率（分支）'), functions: get('計算核心覆蓋率（函式）') };
}

/** 從 node --test 的輸出讀測試數和覆蓋率（找不到的是 null） */
export function resultsOf(out) {
  const num = (re) => { const m = out.match(re); return m ? Number(m[1]) : null; };
  const all = out.match(/^#\s*all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/m);
  return {
    pass: num(/^# pass (\d+)/m),
    fail: num(/^# fail (\d+)/m),
    coverage: all ? { lines: Number(all[1]), branches: Number(all[2]), functions: Number(all[3]) } : null,
  };
}

/** 比對結果和門檻，回傳要說的問題（空陣列＝通過） */
export function judge(res, lim) {
  const out = [];
  if (res.pass === null || !res.coverage) return null;
  if (res.fail) out.push(`有 ${res.fail} 個單元測試失敗：先修好（上面有哪一個、為什麼）。`);
  if (res.pass < lim.tests) out.push(`單元測試只有 ${res.pass} 個，比底線 ${lim.tests} 個少：有測試被刪掉或沒被執行（檔名要是 tests/*.test.js）。`);
  const name = { lines: '行', branches: '分支', functions: '函式' };
  for (const k of ['lines', 'branches', 'functions']) {
    if (res.coverage[k] < lim[k]) {
      out.push(`計算核心的${name[k]}覆蓋率 ${res.coverage[k]}%，低於底線 ${lim[k]}%：新寫的 js/core 程式要附單元測試（上面的表格列出哪幾行沒測到），不要調低門檻。`);
    }
  }
  return out;
}

function main() {
  let lim;
  try { lim = limitsOf(readFileSync(`${ROOT}CONSTRAINTS.md`, 'utf8')); }
  catch (e) { console.error(`coverage-gate：沒辦法檢查——${e.message}`); process.exit(2); }
  const args = ['--test', '--experimental-test-coverage', '--test-coverage-include=js/core/**', 'tests/*.test.js'];
  const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
  // 只留最後一段輸出來解析（測試數和覆蓋率表都在最後），整份輸出照樣即時印出來
  let tail = '';
  child.stdout.on('data', (b) => { process.stdout.write(b); tail = (tail + b.toString()).slice(-300000); });
  child.on('close', (code) => {
    const res = resultsOf(tail);
    const problems = judge(res, lim);
    if (problems === null) {
      console.error(`\ncoverage-gate：沒辦法檢查——讀不到測試數或覆蓋率表（node --test 結束碼 ${code}）。`);
      process.exit(2);
    }
    if (problems.length || code !== 0) {
      console.error('\ncoverage-gate：沒過。');
      for (const p of problems) console.error(`- ${p}`);
      if (!problems.length) console.error(`- node --test 結束碼 ${code}：看上面的錯誤訊息。`);
      process.exit(1);
    }
    const c = res.coverage;
    console.log(`\ncoverage-gate：通過。單元測試 ${res.pass} 個（底線 ${lim.tests}）；計算核心覆蓋率 行 ${c.lines}%、分支 ${c.branches}%、函式 ${c.functions}%`
      + `（底線 ${lim.lines}%、${lim.branches}%、${lim.functions}%）。`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
