// 沒人用的程式（CLAUDE.md「不留死碼」）：import 進來沒用到的名稱、export 出去沒有任何地方用的函式。
// 前端直接送原始檔，死碼也要下載；而且改名、搬檔後留下的舊函式，下次會被誤以為還有人用而照著改。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const filesIn = (dir) => readdirSync(join(ROOT, dir), { recursive: true }).map((f) => join(dir, f)).filter((f) => /\.(c|m)?js$/.test(f) && !/\bdist\b/.test(f));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const words = (text) => { const n = new Map(); for (const [w] of text.matchAll(/[A-Za-z_$][\w$]*/g)) n.set(w, (n.get(w) || 0) + 1); return n; };
const APP = filesIn('js').map((f) => ({ f, text: read(f) })).map((x) => ({ ...x, count: words(x.text) }));

test('import 進來的名稱都有用到', () => {
  const unused = [];
  for (const { f, text, count } of APP) {
    for (const m of text.matchAll(/^import\s*\{([^}]+)\}\s*from\s*'([^']+)'/gm)) {
      for (const part of m[1].split(',').map((x) => x.trim()).filter(Boolean)) {
        const name = part.split(/\s+as\s+/).pop();
        if (count.get(name) < 2) unused.push(`${f}：${name}（${m[2]}）`);
      }
    }
  }
  assert.deepEqual(unused, []);
});

test('export 出去的函式和資料都有人用：別的檔案、測試、腳本，或自己檔內', () => {
  const others = [...filesIn('tests'), ...filesIn('scripts'), ...filesIn('worker'), 'index.html', 'sw.js'].map((f) => words(read(f)));
  const dead = [];
  for (const { f, text, count } of APP) {
    for (const [, name] of text.matchAll(/^export (?:async )?(?:const|let|function\*?|class) ([\w$]+)/gm)) {
      if (count.get(name) < 2 && !APP.some((x) => x.f !== f && x.count.has(name)) && !others.some((w) => w.has(name))) dead.push(`${f}：${name}`);
    }
  }
  assert.deepEqual(dead, []);
});
