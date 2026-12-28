// 整本報告的 PDF 格式（js/core/pdf.js）。離線可跑。
// 手機上打不開 PDF 時使用者看不出錯在哪，所以把規格要求的位置逐一核對：位移表、每一段的長度、頁和圖的對應、跳頁的目的地。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pdfParts } from '../js/core/pdf.js';

// 內容不用是真的 JPEG（格式不看圖裡面），但要有會弄壞文字處理的位元組：換行、endstream、高位元組、0
const JPEG = (k) => new Uint8Array([0xff, 0xd8, k, 0, 10, 13, ...Buffer.from('endstream endobj'), 0x80 + k, 0xff, 0xd9]);
const PAGES = [
  { jpeg: JPEG(1), width: 1620, height: 2291, links: [{ x: 0.1, y: 0.2, w: 0.8, h: 0.05, page: 2, to: 0.4 }, { x: 0.1, y: 0.3, w: 0.8, h: 0.05, page: 1 }] },
  { jpeg: JPEG(2), width: 1620, height: 2291 },
  { jpeg: JPEG(3), width: 810, height: 1146, links: [] },
];
const join = (parts) => Buffer.concat(parts.map((p) => Buffer.from(p)));
/** 編號 → 物件的內容（照位移表找，不是搜尋文字） */
function objectsOf(buf) {
  const text = buf.toString('latin1');
  const start = Number(text.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  assert.equal(text.slice(start, start + 5), 'xref\n', 'startxref 指到位移表');
  const [, total] = text.slice(start).match(/^xref\n0 (\d+)\n/);
  const rows = text.slice(start + `xref\n0 ${total}\n`.length);
  const out = new Map();
  assert.equal(rows.slice(0, 20), '0000000000 65535 f \n');
  for (let id = 1; id < Number(total); id += 1) {
    const row = rows.slice(id * 20, id * 20 + 20);
    assert.match(row, /^\d{10} 00000 n \n$/, `第 ${id} 列不是 20 個位元組`);
    const at = Number(row.slice(0, 10));
    assert.equal(text.slice(at, at + `${id} 0 obj\n`.length), `${id} 0 obj\n`, `${id} 號物件的位置不對`);
    out.set(id, { at, head: text.slice(at, text.indexOf('>>\n', at) + 2) });
  }
  assert.match(rows.slice(Number(total) * 20), new RegExp(`^trailer\\n<< /Size ${total} /Root 1 0 R >>\\n`));
  return { text, out };
}

test('位移表每一格都指到那個物件，檔頭檔尾照規格；圖的位元組原封不動', () => {
  const buf = join(pdfParts(PAGES));
  const { text, out } = objectsOf(buf);
  assert.match(text, /^%PDF-1\.4\n%/);
  assert.ok(buf.subarray(10, 14).every((b) => b > 127), '第二行要有四個高位元組，傳檔時才會當成二進位檔');
  assert.equal(out.size, 2 + PAGES.length * 3 + 2);
  assert.match(out.get(1).head, /\/Type \/Catalog \/Pages 2 0 R/);
  assert.match(out.get(2).head, /\/Count 3 \/Kids \[3 0 R 6 0 R 9 0 R\]/);
  PAGES.forEach((p, i) => {
    const id = 3 + i * 3;
    assert.match(out.get(id).head, new RegExp(`/Type /Page /Parent 2 0 R /MediaBox \\[0 0 595\\.28 841\\.89\\] .*/Im ${id + 2} 0 R.*/Contents ${id + 1} 0 R`), 'A4，頁指到自己的圖');
    const { at, head } = out.get(id + 2);
    assert.match(head, new RegExp(`/Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} `));
    const from = at + head.length + '\nstream\n'.length;
    assert.deepEqual(new Uint8Array(buf.subarray(from, from + p.jpeg.length)), p.jpeg, `第 ${i + 1} 頁的圖`);
    assert.equal(text.slice(from + p.jpeg.length, from + p.jpeg.length + 18), '\nendstream\nendobj\n');
    // 內容：把 1×1 的圖撐滿整頁
    const c = out.get(id + 1);
    const body = text.slice(c.at + c.head.length + 8, text.indexOf('\nendstream', c.at));
    assert.equal(body, 'q 595.28 0 0 841.89 0 0 cm /Im Do Q');
    assert.match(c.head, new RegExp(`/Length ${body.length} `));
  });
});

test('目錄可以點：跳到指定的那一頁、那個高度，位置從左下角算起；沒有連結的頁不寫 /Annots', () => {
  const { out } = objectsOf(join(pdfParts(PAGES)));
  assert.match(out.get(3).head, /\/Annots \[12 0 R 13 0 R\]/);
  for (const id of [6, 9]) assert.doesNotMatch(out.get(id).head, /Annots/);
  const link = out.get(12).head;
  // 從上面量 40%：左下角起算是 60%（505.13）；沒給高度就是頁頂。最後的 null 是照現在的放大倍率
  assert.match(link, /\/Subtype \/Link .*\/Border \[0 0 0\] \/Dest \[9 0 R \/XYZ 0 505\.13 null\]/, '第 1 個連到第 3 頁的 40%');
  assert.match(out.get(13).head, /\/Dest \[6 0 R \/XYZ 0 841\.89 null\]/);
  // 從上面量 20%～25%，寬 10%～90%：左下角起算是 75%～80%
  const [x1, y1, x2, y2] = link.match(/\/Rect \[([\d. ]+)\]/)[1].split(' ').map(Number);
  for (const [got, want] of [[x1, 59.53], [y1, 631.42], [x2, 535.75], [y2, 673.51]]) assert.ok(Math.abs(got - want) < 0.02, `${got} ≠ ${want}`);
});

test('不寫作者、標題、時間（匿名版不能留名字）；沒有頁面就報錯，不交出打不開的檔', () => {
  const text = join(pdfParts(PAGES)).toString('latin1');
  assert.doesNotMatch(text, /\/Info|\/Author|\/Title|\/CreationDate|\/Producer|\/Metadata/);
  assert.throws(() => pdfParts([]), /沒有頁面/);
});
