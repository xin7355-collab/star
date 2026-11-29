// 線條插圖的產生器：把 scripts/illos/<name>.js 包成 App 用的 ES module（js/ui/illos/<name>.js），
// 並把 hairline-create 技能附的引擎原樣複製到 vendor/hairline/kernel.js（只在檔尾加 export）。
//
// 為什麼要「產生」而不是直接寫 ES module：技能的檢查器（validate.mjs、look.mjs）不准圖檔 import 任何東西、
// 只能用全域的 HL；App 卻要用 import 才能延後載入。所以原始碼維持技能的格式（拿去給 look.mjs 檢查），
// App 用的檔案一律由這支程式產生，兩邊永遠是同一份程式。tests/illos.test.js 會比對產生的結果和 repo 裡的檔案。
//
// 用法：node scripts/build-illos.mjs            重新產生
//       node scripts/build-illos.mjs --check    只比對，不一致就以 1 結束
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const SKILL_KERNEL = '.claude/skills/hairline-create/kernel.js';
export const NAMES = ['money', 'love', 'helpers', 'home', 'study', 'health', 'welcome', 'tarot', 'records'];

/**
 * 去掉註解：產生的檔案會進離線快取、每張圖都要下載，說明留在 scripts/illos/ 的原始碼就好。
 * 只去區塊註解和整行的 // 註解（不動行尾，避免誤傷字串裡的斜線）；原始碼裡不放含有斜線星號的字串。
 */
export function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line) && line.trim() !== '')
    .join('\n');
}

/** vendor/hairline/kernel.js：引擎原文不動（檔頭的 sha256 可以對回技能），只加出處和 export */
export function buildKernel(kernelSrc) {
  return [
    '// hairline 引擎（@lucasmarkes/hairline 的 src/core，經 skl 的 hairline-create 技能取得；MIT，Copyright (c) 2026 Lucas Marques，見 NOTICE.md）',
    `// 由 scripts/build-illos.mjs 從 ${SKILL_KERNEL} 原樣複製，只在檔尾加 export；不要直接改。`,
    kernelSrc.trimEnd(),
    'export default HL;',
    '',
  ].join('\n');
}

/** js/ui/illos/<name>.js：圖檔原始碼最後呼叫 hairline({...})，這裡把它接住當成 default export */
export function buildFigure(name, figureSrc) {
  // 原始碼照技能的寫法清空畫布（svg.replaceChildren()，技能的檢查器認這個）；App 的檔案換成等效的 textContent = ''：
  // 專案規定畫面程式不直接用 replaceChildren（tests/pwa.test.js，傳到 null 會印出「null」）
  const body = stripComments(figureSrc).replace(/\b(\w+)\.replaceChildren\(\)/g, "$1.textContent = ''");
  return [
    `// 由 scripts/build-illos.mjs 從 scripts/illos/${name}.js 產生，不要直接改（改原始碼後重跑產生器）。`,
    "import HL from '../../../vendor/hairline/kernel.js';",
    'let figure = null;',
    'const hairline = (f) => { figure = f; };',
    body,
    'export default figure;',
    '',
  ].join('\n');
}

/** 產生全部檔案：回傳 [相對路徑, 內容]；kernelSrc 可以指定（測試在技能資料夾不在時用不到這支） */
export function buildAll(root = ROOT, kernelSrc = readFileSync(`${root}${SKILL_KERNEL}`, 'utf8')) {
  const out = [['vendor/hairline/kernel.js', buildKernel(kernelSrc)]];
  for (const name of NAMES) out.push([`js/ui/illos/${name}.js`, buildFigure(name, readFileSync(`${root}scripts/illos/${name}.js`, 'utf8'))]);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(`${ROOT}${SKILL_KERNEL}`)) {
    console.error(`找不到 ${SKILL_KERNEL}：hairline-create 技能沒有裝在這個 repo。裝回技能（skl 技能庫）後再跑。`);
    process.exit(1);
  }
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [rel, text] of buildAll()) {
    const path = `${ROOT}${rel}`;
    const same = existsSync(path) && readFileSync(path, 'utf8') === text;
    if (check) {
      if (!same) { stale += 1; console.error(`過期：${rel}（跑 node scripts/build-illos.mjs 重新產生）`); }
      continue;
    }
    mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true });
    if (!same) writeFileSync(path, text);
    console.log(`${same ? '沒變' : '寫入'}　${rel}　${Buffer.byteLength(text)} bytes`);
  }
  if (check) {
    if (stale) process.exit(1);
    console.log('線條插圖的產生檔都是最新的');
  }
}
