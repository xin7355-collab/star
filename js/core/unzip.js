// 讀 zip：自訂牌組的 zip、iPhone「檔案」App 或電腦壓的 zip、裡面包著備份檔的 zip 都要讀得進來。
// 只讀檔尾的目錄，內容用到才一個一個解：使用者可能選到幾百 MB 的原圖 zip，整個讀進記憶體 iPhone 會當掉。
// 支援：只儲存（本 App 匯出的牌組）和 deflate（iPhone、Mac、Windows 壓的）；
// 檔名：UTF-8（有沒有旗標都試）、Info-ZIP 的 Unicode 檔名欄位、繁中版 Windows 壓的 Big5。
// 解不開的情況（有密碼、分割成好幾個檔、zip64、其他壓縮方式）一律說清楚原因，不丟看不懂的錯誤。
// 純函式（只用 Blob、DecompressionStream、TextDecoder），可在 Node 測試。

import { crc32 } from './zip.js';

const SIG_END = 0x06054b50;
const SIG_DIR = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
// 中央目錄上限：一筆約 50～100 byte，8MB 夠放十萬個檔名；再大就是壞檔或惡意檔，不讀
const MAX_DIR = 8 * 1024 * 1024;

export const ZIP_TEXT = {
  broken: 'zip 檔不完整或壞掉了（可能下載、複製到一半）。請重新匯出或重新下載一次再匯入。',
  zip64: '這個 zip 太大（超過 4GB 或 6 萬多個檔），手機上解不開。請分成幾個小一點的 zip。',
  split: '這是分割成好幾個檔的 zip，手機上解不開。請在電腦上合併成一個 zip 再傳到手機。',
  tooMany: 'zip 裡的檔案太多，手機上解不開。請分成幾個小一點的 zip。',
  password: '這個檔有密碼保護，解不開。請用沒有設密碼的 zip。',
  // iOS 16.4 之前的 Safari 沒有解壓縮的功能（DecompressionStream）
  needNewer: '這個 zip 有壓縮，這支手機的瀏覽器解不開（要 iOS 16.4 以上）。可以在「檔案」App 點一下 zip 先解開，再選裡面的檔案匯入。',
};

export class ZipError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ZipError';
  }
}

/**
 * 讀出 Blob 的一段。呼叫的人都先擋了大小（目錄 8MB、單檔各自的上限），不會把大檔整個讀進記憶體；
 * 用 stream 一塊一塊接，iPhone 上大段資料也不用先配一塊同樣大的暫存。
 */
export async function readBytes(blob) {
  const out = new Uint8Array(blob.size);
  const reader = blob.stream().getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > out.length) {
      await reader.cancel();
      throw new ZipError(ZIP_TEXT.broken);
    }
    out.set(value, n);
    n += value.length;
  }
  return n === out.length ? out : out.subarray(0, n);
}

const at = (blob, start, end) => readBytes(blob.slice(start, end));
const view = (bytes, offset, length) => new DataView(bytes.buffer, bytes.byteOffset + offset, length);

/** 開頭是不是 zip（本機檔頭 PK\3\4，或空的 zip 只有結尾記錄 PK\5\6） */
export function isZipHead(b) {
  return b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && ((b[2] === 3 && b[3] === 4) || (b[2] === 5 && b[3] === 6));
}

/** Info-ZIP 的 Unicode 檔名欄位（0x7075）：舊工具把正確的 UTF-8 檔名另外放在這裡；CRC 對得上原檔名才用 */
function unicodePath(extra, nameBytes) {
  for (let i = 0; i + 4 <= extra.length;) {
    const id = extra[i] | (extra[i + 1] << 8);
    const len = extra[i + 2] | (extra[i + 3] << 8);
    if (id === 0x7075 && len >= 5 && i + 4 + len <= extra.length && extra[i + 4] === 1) {
      const crc = view(extra, i + 5, 4).getUint32(0, true);
      if (crc === crc32(nameBytes)) {
        try {
          return new TextDecoder('utf-8', { fatal: true }).decode(extra.subarray(i + 9, i + 4 + len));
        } catch {
          return null; // 欄位裡的字壞掉：改用原本的檔名
        }
      }
    }
    i += 4 + len;
  }
  return null;
}

/**
 * 檔名解碼：有 UTF-8 旗標就照 UTF-8；沒有旗標時先試 UTF-8（Mac、新版 Windows 常常不設旗標），
 * 再試 Big5（繁中版 Windows 內建壓縮），都不是才當西歐字元，至少看得到副檔名。
 */
export function decodeName(bytes, flags = 0, extra = new Uint8Array(0)) {
  if (flags & 0x800) return new TextDecoder('utf-8').decode(bytes);
  const unicode = unicodePath(extra, bytes);
  if (unicode !== null) return unicode;
  for (const enc of ['utf-8', 'big5']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(bytes);
    } catch {
      // 不是這種編碼，試下一種
    }
  }
  return new TextDecoder('windows-1252').decode(bytes);
}

/** 電腦或手機自動夾帶、不是使用者的檔：Mac 的 __MACOSX 與 ._ 檔、.DS_Store、Windows 的縮圖快取 */
export function isJunk(path) {
  return /(^|\/)__MACOSX\//.test(path) || /(^|\/)\._/.test(path) || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(path);
}

/**
 * 列出 zip 裡的檔案（只讀檔尾的目錄，不讀內容）。資料夾和電腦自動夾帶的檔已經濾掉。
 * @param {Blob} blob
 * @returns {Promise<{path:string, name:string, size:number, csize:number, method:number, encrypted:boolean, offset:number, crc:number}[]>}
 *   name 是去掉資料夾的檔名；size 是解開後的大小
 */
export async function listZip(blob) {
  const size = blob.size;
  if (size < 22) throw new ZipError(ZIP_TEXT.broken);
  // 結尾記錄在最後 22 byte，後面最多再接 65535 byte 的註解
  const tailStart = Math.max(0, size - 22 - 0xffff);
  const tail = await at(blob, tailStart, size);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (view(tail, i, 4).getUint32(0, true) === SIG_END) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipError(ZIP_TEXT.broken);
  const v = view(tail, end, 22);
  const total = v.getUint16(10, true);
  const dirSize = v.getUint32(12, true);
  const dirOffset = v.getUint32(16, true);
  if (total === 0xffff || dirSize === 0xffffffff || dirOffset === 0xffffffff) throw new ZipError(ZIP_TEXT.zip64);
  if (v.getUint16(4, true) !== 0 || v.getUint16(6, true) !== 0 || v.getUint16(8, true) !== total) throw new ZipError(ZIP_TEXT.split);
  if (dirSize > MAX_DIR) throw new ZipError(ZIP_TEXT.tooMany);
  // 前面多接了別的資料（自解壓檔之類）時，目錄記的位置要整個往後挪
  const shift = tailStart + end - dirSize - dirOffset;
  if (shift < 0) throw new ZipError(ZIP_TEXT.broken);
  const dir = await at(blob, dirOffset + shift, dirOffset + shift + dirSize);
  const out = [];
  let p = 0;
  for (let k = 0; k < total; k += 1) {
    if (p + 46 > dir.length) throw new ZipError(ZIP_TEXT.broken);
    const w = view(dir, p, 46);
    if (w.getUint32(0, true) !== SIG_DIR) throw new ZipError(ZIP_TEXT.broken);
    const flags = w.getUint16(8, true);
    const nameLen = w.getUint16(28, true);
    const extraLen = w.getUint16(30, true);
    const next = p + 46 + nameLen + extraLen + w.getUint16(32, true);
    if (next > dir.length) throw new ZipError(ZIP_TEXT.broken);
    const csize = w.getUint32(20, true);
    const usize = w.getUint32(24, true);
    const offset = w.getUint32(42, true);
    if (csize === 0xffffffff || usize === 0xffffffff || offset === 0xffffffff) throw new ZipError(ZIP_TEXT.zip64);
    const nameBytes = dir.subarray(p + 46, p + 46 + nameLen);
    const path = decodeName(nameBytes, flags, dir.subarray(p + 46 + nameLen, p + 46 + nameLen + extraLen)).replace(/\\/g, '/');
    p = next;
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (!name || isJunk(path)) continue;
    out.push({ path, name, size: usize, csize, method: w.getUint16(10, true), encrypted: (flags & 1) === 1, offset: offset + shift, crc: w.getUint32(16, true) });
  }
  return out;
}

/**
 * 取出一個檔（用到才解，一次一個）。
 * @param {Blob} blob 整個 zip
 * @param {object} e listZip 給的那一筆
 * @param {{max:number, type?:string}} o max：解開後最多幾 byte。目錄寫的大小超過就不解；
 *   實際解出來比目錄寫的多也立刻停（惡意 zip 會謊報大小，一路解下去會把記憶體吃光）
 * @returns {Promise<Blob>}
 */
export async function readEntry(blob, e, { max, type = '' }) {
  if (e.encrypted) throw new ZipError(ZIP_TEXT.password);
  if (e.size > max) throw new ZipError(`解開後超過 ${Math.round(max / 1024 / 1024)}MB，沒有匯入`);
  const head = await at(blob, e.offset, e.offset + 30);
  if (head.length < 30 || view(head, 0, 4).getUint32(0, true) !== SIG_LOCAL) throw new ZipError(ZIP_TEXT.broken);
  const hv = view(head, 0, 30);
  const start = e.offset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
  const end = start + e.csize;
  if (end > blob.size) throw new ZipError(ZIP_TEXT.broken);
  if (e.method === 0) {
    if (e.csize !== e.size) throw new ZipError(ZIP_TEXT.broken);
    return blob.slice(start, end, type);
  }
  if (e.method !== 8) throw new ZipError(`這個檔用了手機解不開的壓縮方式（代號 ${e.method}）。請改用一般的 zip 壓縮。`);
  let reader;
  try {
    reader = blob.slice(start, end).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  } catch {
    throw new ZipError(ZIP_TEXT.needNewer);
  }
  const chunks = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > e.size) throw new ZipError(ZIP_TEXT.broken);
      chunks.push(value);
    }
  } catch (err) {
    reader.cancel().catch(() => { /* 已經在處理壞檔，取消失敗不影響結果 */ });
    throw err instanceof ZipError ? err : new ZipError(ZIP_TEXT.broken);
  }
  if (n !== e.size) throw new ZipError(ZIP_TEXT.broken);
  return new Blob(chunks, { type });
}

/** 取出一個檔的內容並核對 CRC（文字檔用：內容壞了要說壞了，不能匯入一半） */
export async function readEntryBytes(blob, e, { max }) {
  const bytes = await readBytes(await readEntry(blob, e, { max }));
  if (crc32(bytes) !== e.crc) throw new ZipError(ZIP_TEXT.broken);
  return bytes;
}
