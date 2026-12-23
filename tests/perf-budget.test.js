// scripts/perf-budget.mjs（效能預算：第一次打開要下載多少）的離線測試。
// 要確認：只算第一次就會下載的（樣式表、預載模組、入口程式、manifest），不算圖示和外部網址；預算讀得到；
// 宣告了不存在的檔案會被抓出來（那代表打開 App 會壞掉）；實際的 App 在預算內；今日一打開接著下載的檔案不會把八字、紫微的文字整包拉進來。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFiles } from '../scripts/build-site.mjs';
import { firstLoadFiles, budgetOf, measure, todayFiles } from '../scripts/perf-budget.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('只算第一次就會下載的檔案：樣式表、預載模組、入口程式、manifest；圖示、外部網址、重複的不算', () => {
  const html = [
    '<link rel="manifest" href="manifest.webmanifest">', '<link rel="apple-touch-icon" href="icons/a.png">',
    '<link rel="stylesheet" href="css/app.css">', '<link rel="modulepreload" href="./js/core/a.js">',
    '<link rel="modulepreload" href="./js/core/a.js">', '<link rel="stylesheet" href="https://example.invalid/x.css">',
    '<script type="module" src="js/app.js"></script>', '<script src="js/legacy.js"></script>',
  ].join('\n');
  assert.deepEqual(firstLoadFiles(html), ['manifest.webmanifest', 'css/app.css', 'js/core/a.js', 'js/app.js']);
});

test('預算讀得到；寫錯格式時說清楚要怎麼寫', () => {
  assert.equal(budgetOf('| 首次開啟下載量（gzip） | ≤ 450 KB | x | CI |'), 450);
  assert.throws(() => budgetOf('| 首次開啟下載量（gzip） | 450 |'), /要寫成「\| 首次開啟下載量（gzip） \| ≤ 數字 KB \|」/);
});

test('宣告了不存在的檔案會被列出來；大小照 gzip 算、由大到小排', () => {
  const dir = mkdtempSync(join(tmpdir(), 'perf-budget-'));
  try {
    writeFileSync(join(dir, 'big.js'), 'const x = "星命玄境";\n'.repeat(4000));
    writeFileSync(join(dir, 'small.js'), 'export const y = 1;\n');
    const res = measure(dir, ['small.js', 'big.js', 'gone.js']);
    assert.deepEqual(res.missing, ['gone.js']);
    assert.deepEqual(res.rows.map((r) => r.file), ['big.js', 'small.js']);
    assert.ok(res.rows[0].kb < 4000 * 26 / 1024, '重複的內容壓縮後變小');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// 量的是上線的那一份（拿掉註解和空白）：手機下載的是它。量成原始檔的話，數字會多四分之一
test('實際的 App：index.html 宣告的檔案都在，第一次打開的下載量（上線的那一份）在預算內', async () => {
  const files = ['index.html', ...firstLoadFiles(readFileSync(join(ROOT, 'index.html'), 'utf8'))];
  const res = measure(ROOT, files, await buildFiles());
  const raw = measure(ROOT, files);
  const kbOf = (r, f) => r.rows.find((x) => x.file === f).kb;
  assert.ok(kbOf(res, 'js/app.js') < kbOf(raw, 'js/app.js') && kbOf(res, 'css/app.css') < kbOf(raw, 'css/app.css'), '量到的是原始檔，不是上線的那一份');
  assert.equal(kbOf(res, 'vendor/shared-chunk.js'), kbOf(raw, 'vendor/shared-chunk.js'), 'vendor 原封不動，讀原始檔');
  assert.deepEqual(res.missing, []);
  assert.ok(files.includes('js/app.js') && files.includes('css/app.css'));
  assert.ok(res.total <= budgetOf(readFileSync(join(ROOT, 'CONSTRAINTS.md'), 'utf8')), `超過預算：${res.total.toFixed(1)}KB`);
});

test('今日接著下載的檔案：照 today.js 動態載入的模組一路找下去，已經下載過的和用到才載入的不算；找不到寫法時講清楚', () => {
  const dir = mkdtempSync(join(tmpdir(), 'perf-today-'));
  try {
    mkdirSync(join(dir, 'js/views'), { recursive: true });
    mkdirSync(join(dir, 'js/core'));
    writeFileSync(join(dir, 'js/views/today.js'), "function loadModules() {\n  return Promise.all([\n    import('../core/a.js'),\n    import('../core/old.js'),\n  ]);\n}\nconst later = () => import('./later.js');\n");
    writeFileSync(join(dir, 'js/core/a.js'), "import { b } from './b.js';\nimport { old } from './old.js';\nexport const later = () => import('./c.js');\n");
    writeFileSync(join(dir, 'js/core/b.js'), "export { a } from './a.js';\nexport const b = 1;\n");
    assert.deepEqual(todayFiles(dir, ['js/core/old.js']), ['js/core/a.js', 'js/core/b.js']);
    writeFileSync(join(dir, 'js/views/today.js'), 'const mods = 1;\n');
    assert.throws(() => todayFiles(dir, []), /loadModules 裡找不到動態載入的模組/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// 以前今日的老師文字和八字、紫微、流年放同一檔（47KB），今日的模組 import 一個小函式就整包下載，慢的網路多等零點幾秒
test('實際的 App：今日一打開接著下載的檔案有今日的老師文字，沒有把八字、紫微、流年的整包拉進來', () => {
  const files = todayFiles(ROOT, firstLoadFiles(readFileSync(join(ROOT, 'index.html'), 'utf8')));
  assert.ok(files.includes('js/core/today-master.js') && files.includes('js/core/today-story.js'));
  const heavy = files.filter((f) => /\/(master-texts|master-pick|topics|synthesis|jobs|reading)[\w-]*\.js$/.test(f));
  assert.deepEqual(heavy, [], '今日頁的模組 import 到整包的老師文字：要用的小函式放 today-master.js');
});
