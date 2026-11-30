// 邊下載邊算 SHA-256、直接寫進檔案：不把整個檔案讀進記憶體（防禦健檢的 file-to-arraybuffer；模型 7.8MB，換版後可能更大）。
// 雜湊不對（或下載中斷）就刪掉寫了一半的檔案再丟出錯誤：來源被換掉時，不能留下一個看起來正常的檔案。
// 給 scripts/fetch-mediapipe.mjs 用；tests/save-verified.test.js 離線測。
import { createHash } from 'node:crypto';
import { createWriteStream, rmSync } from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * @param {Response} res fetch 的回應（呼叫前先確認 res.ok）
 * @param {string} dest 寫到哪個檔案
 * @param {string} sha 預期的 SHA-256（十六進位）
 * @param {string} name 錯誤訊息裡要寫的檔名
 */
export async function saveVerified(res, dest, sha, name) {
  if (!res.body) throw new Error(`${name} 沒有內容：伺服器回了空的回應`);
  const hash = createHash('sha256');
  const tap = new Transform({ transform(chunk, _enc, done) { hash.update(chunk); done(null, chunk); } });
  try {
    await pipeline(Readable.fromWeb(res.body), tap, createWriteStream(dest));
  } catch (err) {
    rmSync(dest, { force: true });
    throw new Error(`${name} 下載中斷：${err.message}。網路穩定後再跑一次。`);
  }
  const got = hash.digest('hex');
  if (got !== sha) {
    rmSync(dest, { force: true });
    throw new Error(`${name} 的 SHA-256 不符（拿到 ${got}）：來源檔案變了，請人工確認後再更新雜湊`);
  }
}
