// scripts/save-verified.mjs（下載模型時邊下載邊核對 SHA-256、直接寫檔）：離線測，用本機產生的串流當作下載。
// 要確認：雜湊對就完整寫進檔案（分很多段送也一樣）；雜湊不對或下載中斷時丟出看得懂的錯誤，而且不留下寫了一半的檔案。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveVerified } from '../scripts/save-verified.mjs';

const BYTES = Buffer.from('手部辨識模型的假內容'.repeat(5000));
const SHA = createHash('sha256').update(BYTES).digest('hex');
/** 把資料切成很多段送（模擬網路一段一段收到） */
const chunked = (buf, size = 4096) => new Response(new ReadableStream({
  start(c) {
    for (let i = 0; i < buf.length; i += size) c.enqueue(buf.subarray(i, i + size));
    c.close();
  },
}));

function withDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'save-verified-'));
  return fn(join(dir, 'model.task')).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('雜湊對：整個檔案寫進去（一次送、分很多段送都一樣）', () => withDir(async (dest) => {
  await saveVerified(new Response(BYTES), dest, SHA, 'model.task');
  assert.deepEqual(readFileSync(dest), BYTES);
  await saveVerified(chunked(BYTES), dest, SHA, 'model.task');
  assert.deepEqual(readFileSync(dest), BYTES);
}));

test('雜湊不對：丟出看得懂的錯誤，寫了一半的檔案刪掉', () => withDir(async (dest) => {
  await assert.rejects(saveVerified(chunked(BYTES), dest, '0'.repeat(64), 'model.task'), /model\.task 的 SHA-256 不符.*請人工確認/);
  assert.ok(!existsSync(dest));
}));

test('下載中斷、空的回應：錯誤訊息說能做什麼，不留檔案', () => withDir(async (dest) => {
  const broken = new Response(new ReadableStream({
    start(c) { c.enqueue(BYTES.subarray(0, 1000)); c.error(new Error('連線被重設')); },
  }));
  await assert.rejects(saveVerified(broken, dest, SHA, 'model.task'), /model\.task 下載中斷：連線被重設。網路穩定後再跑一次/);
  assert.ok(!existsSync(dest));
  await assert.rejects(saveVerified(new Response(null), dest, SHA, 'model.task'), /沒有內容/);
}));
