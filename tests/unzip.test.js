import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { listZip, readEntry, readEntryBytes, readBytes, decodeName, isJunk, isZipHead, ZipError, ZIP_TEXT } from '../js/core/unzip.js';
import { zipStore, crc32 } from '../js/core/zip.js';

const enc = new TextEncoder();
const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff];
const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

/**
 * 組一個 zip（測試用，可以故意做壞）：每個檔可指定檔名位元組、壓縮方式、旗標、額外欄位、
 * 謊報解開後的大小、改掉 CRC；整個檔可在前面多接資料、改成 zip64 或分割檔的記號。
 */
function makeZip(files, { prefix = new Uint8Array(0), zip64 = false, disk = 0 } = {}) {
  const parts = [prefix];
  const dir = [];
  let offset = prefix.length;
  for (const f of files) {
    const name = f.nameBytes || enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const method = f.method ?? 0;
    const body = method === 8 ? new Uint8Array(deflateRawSync(data)) : data;
    const crc = f.crc ?? crc32(data);
    const usize = f.usize ?? data.length;
    const flags = f.flags ?? 0;
    const extra = f.extra || new Uint8Array(0);
    const local = Uint8Array.from([...u32(0x04034b50), ...u16(20), ...u16(flags), ...u16(method), ...u16(0), ...u16(0), ...u32(crc), ...u32(body.length), ...u32(usize), ...u16(name.length), ...u16(0)]);
    parts.push(local, name, body);
    dir.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(flags), ...u16(method), ...u16(0), ...u16(0), ...u32(crc), ...u32(body.length), ...u32(usize),
      ...u16(name.length), ...u16(extra.length), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset - prefix.length)]), name, extra);
    offset += local.length + name.length + body.length;
  }
  const dirSize = dir.reduce((n, d) => n + d.length, 0);
  const count = zip64 ? 0xffff : files.length;
  const end = Uint8Array.from([...u32(0x06054b50), ...u16(disk), ...u16(disk), ...u16(count), ...u16(count), ...u32(dirSize), ...u32(offset - prefix.length), ...u16(0)]);
  return new Blob([...parts, ...dir, end]);
}

const text = async (blob) => new TextDecoder().decode(await readBytes(blob));

test('zip：本 App 匯出的牌組（只儲存、UTF-8 檔名）列得出來、取得出內容', async () => {
  const blob = new Blob(zipStore([{ name: '愚者.jpg', data: enc.encode('fool') }, { name: '聖杯三.png', data: enc.encode('cups-3') }], new Date(2026, 0, 1)));
  const list = await listZip(blob);
  assert.deepEqual(list.map((e) => [e.name, e.size, e.method]), [['愚者.jpg', 4, 0], ['聖杯三.png', 6, 0]]);
  const one = await readEntry(blob, list[1], { max: 1024, type: 'image/png' });
  assert.equal(one.type, 'image/png');
  assert.equal(await text(one), 'cups-3');
  assert.equal(new TextDecoder().decode(await readEntryBytes(blob, list[0], { max: 1024 })), 'fool');
});

test('zip：deflate 壓縮的（iPhone、Mac、Windows 壓的）一個一個解得開', async () => {
  const big = 'x'.repeat(5000) + '星命玄境';
  const blob = makeZip([{ name: 'a.json', data: big, method: 8 }, { name: 'b.txt', data: 'hello', method: 8 }]);
  const [a, b] = await listZip(blob);
  assert.equal(a.method, 8);
  assert.ok(a.csize < a.size, '真的有壓縮');
  assert.equal(new TextDecoder().decode(await readEntryBytes(blob, a, { max: 1e6 })), big);
  assert.equal(await text(await readEntry(blob, b, { max: 1e6 })), 'hello');
});

test('zip 檔名：沒有 UTF-8 旗標的中文（Big5、UTF-8）、Unicode 檔名欄位、反斜線路徑都認得', async () => {
  const big5 = Uint8Array.from([0xb7, 0x4d, 0xaa, 0xcc, 0x2e, 0x6a, 0x70, 0x67]); // 「愚者.jpg」的 Big5
  assert.equal(decodeName(big5), '愚者.jpg');
  assert.equal(decodeName(enc.encode('寶劍王牌.jpg')), '寶劍王牌.jpg', 'UTF-8 沒設旗標也要認得');
  assert.equal(decodeName(Uint8Array.from([0x41, 0xff, 0xfe])), 'Aÿþ', '都不是就當西歐字元，至少看得到副檔名');
  // Info-ZIP Unicode 檔名欄位：原檔名是亂碼，欄位裡放正確的 UTF-8 檔名（CRC 要對得上原檔名才用）
  const raw = Uint8Array.from([0x3f, 0x3f, 0x2e, 0x6a, 0x70, 0x67]);
  const uName = enc.encode('世界.jpg');
  const field = Uint8Array.from([...u16(0x7075), ...u16(5 + uName.length), 1, ...u32(crc32(raw)), ...uName]);
  assert.equal(decodeName(raw, 0, field), '世界.jpg');
  const wrongCrc = Uint8Array.from([...u16(0x7075), ...u16(5 + uName.length), 1, ...u32(crc32(raw) ^ 1), ...uName]);
  assert.equal(decodeName(raw, 0, wrongCrc), '??.jpg', 'CRC 對不上：欄位可能是改名前的，不用');
  const blob = makeZip([{ nameBytes: big5, data: 'a' }, { name: 'deck\\寶劍二.jpg', data: 'b' }, { nameBytes: raw, data: 'c', extra: field }]);
  assert.deepEqual((await listZip(blob)).map((e) => [e.path, e.name]), [['愚者.jpg', '愚者.jpg'], ['deck/寶劍二.jpg', '寶劍二.jpg'], ['世界.jpg', '世界.jpg']]);
});

test('zip：Mac、Windows 自動夾帶的檔和資料夾不算使用者的檔', async () => {
  assert.equal(isJunk('__MACOSX/deck/._愚者.jpg'), true);
  assert.equal(isJunk('deck/._愚者.jpg'), true);
  assert.equal(isJunk('deck/.DS_Store'), true);
  assert.equal(isJunk('Thumbs.db'), true);
  assert.equal(isJunk('deck/愚者.jpg'), false);
  const blob = makeZip([{ name: 'deck/', data: '' }, { name: '__MACOSX/deck/._a.jpg', data: 'x' }, { name: 'deck/.DS_Store', data: 'x' }, { name: 'deck/a.jpg', data: 'x' }]);
  assert.deepEqual((await listZip(blob)).map((e) => e.path), ['deck/a.jpg']);
});

test('zip：前面多接了資料（自解壓檔）也找得到內容', async () => {
  const blob = makeZip([{ name: 'a.txt', data: 'abc' }], { prefix: enc.encode('MZ-self-extractor-stub') });
  const [a] = await listZip(blob);
  assert.equal(await text(await readEntry(blob, a, { max: 100 })), 'abc');
});

test('zip 壞掉或不支援：說得出原因（傳到一半、zip64、分割檔、有密碼、別的壓縮方式）', async () => {
  const good = makeZip([{ name: 'a.txt', data: 'abc'.repeat(100) }]);
  const reject = async (p, msg) => {
    const err = await p.then(() => null, (e) => e);
    assert.ok(err instanceof ZipError, `應該是 ZipError：${err}`);
    assert.equal(err.message, msg);
  };
  await reject(listZip(good.slice(0, good.size - 30)), ZIP_TEXT.broken); // 傳到一半：找不到檔尾的目錄
  await reject(listZip(new Blob([enc.encode('PK')])), ZIP_TEXT.broken);
  await reject(listZip(makeZip([{ name: 'a', data: 'x' }], { zip64: true })), ZIP_TEXT.zip64);
  await reject(listZip(makeZip([{ name: 'a', data: 'x' }], { disk: 1 })), ZIP_TEXT.split);
  const locked = makeZip([{ name: 'a.jpg', data: 'x', flags: 1 }]);
  await reject(readEntry(locked, (await listZip(locked))[0], { max: 100 }), ZIP_TEXT.password);
  const bzip = makeZip([{ name: 'a.jpg', data: 'x', method: 12 }]);
  const err = await readEntry(bzip, (await listZip(bzip))[0], { max: 100 }).then(() => null, (e) => e);
  assert.match(err.message, /壓縮方式（代號 12）/);
  // 檔頭位置指到檔案外面（目錄是好的、內容被截掉）
  const cut = makeZip([{ name: 'a.txt', data: 'x'.repeat(50) }]);
  const entry = (await listZip(cut))[0];
  await reject(readEntry(cut.slice(0, 40), entry, { max: 100 }), ZIP_TEXT.broken);
});

test('zip 炸彈：目錄寫的大小超過上限不解；解出來比目錄寫的多就立刻停；CRC 不對算壞檔', async () => {
  const huge = makeZip([{ name: 'big.jpg', data: 'x'.repeat(2000), method: 8 }]);
  const [e] = await listZip(huge);
  const err = await readEntry(huge, e, { max: 1000 }).then(() => null, (x) => x);
  assert.match(err.message, /超過 0MB/);
  // 謊報：目錄說解開只有 10 byte，實際 2000 byte
  const liar = makeZip([{ name: 'big.jpg', data: 'x'.repeat(2000), method: 8, usize: 10 }]);
  const [l] = await listZip(liar);
  assert.equal((await readEntry(liar, l, { max: 1e6 }).then(() => null, (x) => x)).message, ZIP_TEXT.broken);
  // 謊報成比較大：解完大小對不上也算壞檔
  const short = makeZip([{ name: 'a.txt', data: 'abc', method: 8, usize: 99 }]);
  assert.equal((await readEntry(short, (await listZip(short))[0], { max: 1e6 }).then(() => null, (x) => x)).message, ZIP_TEXT.broken);
  const stored = makeZip([{ name: 'a.txt', data: 'abc', usize: 5 }]);
  assert.equal((await readEntry(stored, (await listZip(stored))[0], { max: 1e6 }).then(() => null, (x) => x)).message, ZIP_TEXT.broken);
  const badCrc = makeZip([{ name: 'a.json', data: '{"a":1}', crc: 1234 }]);
  assert.equal((await readEntryBytes(badCrc, (await listZip(badCrc))[0], { max: 1e6 }).then(() => null, (x) => x)).message, ZIP_TEXT.broken);
  // deflate 資料本身壞掉
  const garbage = makeZip([{ name: 'a.txt', data: 'abc', method: 8 }]);
  const g = (await listZip(garbage))[0];
  const bytes = await readBytes(garbage);
  bytes.fill(0xff, 30 + 5, 30 + 5 + g.csize);
  assert.equal((await readEntry(new Blob([bytes]), g, { max: 1e6 }).then(() => null, (x) => x)).message, ZIP_TEXT.broken);
});

test('zip：沒有解壓縮功能的舊瀏覽器（iOS 16.4 以前）說要怎麼辦', async () => {
  const blob = makeZip([{ name: 'a.txt', data: 'abc', method: 8 }]);
  const [e] = await listZip(blob);
  const keep = globalThis.DecompressionStream;
  globalThis.DecompressionStream = undefined;
  try {
    assert.equal((await readEntry(blob, e, { max: 100 }).then(() => null, (x) => x)).message, ZIP_TEXT.needNewer);
  } finally {
    globalThis.DecompressionStream = keep;
  }
});

test('zip 開頭：PK\\3\\4 或空 zip 的 PK\\5\\6 才算', () => {
  assert.equal(isZipHead(Uint8Array.from([0x50, 0x4b, 3, 4])), true);
  assert.equal(isZipHead(Uint8Array.from([0x50, 0x4b, 5, 6])), true);
  assert.equal(isZipHead(Uint8Array.from([0x50, 0x4b, 7, 8])), false);
  assert.equal(isZipHead(Uint8Array.from([0x50, 0x4b])), false);
});

test('zip 炸彈：謊報很小、實際解開 20MB，解到超過就停，不會整個解完才發現（iPhone 記憶體會先爆）', async () => {
  const bomb = makeZip([{ name: 'bomb.jpg', data: new Uint8Array(20 * 1024 * 1024), method: 8, usize: 10 }]);
  const [b] = await listZip(bomb);
  assert.ok(b.csize < 100 * 1024, '20MB 的 0 壓完很小');
  const Real = globalThis.DecompressionStream;
  let produced = 0;
  // 量解壓縮實際吐出多少：中間插一段只計數的轉接
  globalThis.DecompressionStream = function Counting(format) {
    const real = new Real(format);
    const counter = new TransformStream({ transform(chunk, ctl) { produced += chunk.length; ctl.enqueue(chunk); } });
    return { writable: real.writable, readable: real.readable.pipeThrough(counter) };
  };
  try {
    const err = await readEntry(bomb, b, { max: 1e6 }).then(() => null, (x) => x);
    assert.equal(err.message, ZIP_TEXT.broken);
  } finally {
    globalThis.DecompressionStream = Real;
  }
  assert.ok(produced < 4 * 1024 * 1024, `只解了一小段就停（實際解了 ${produced} byte）`);
});
