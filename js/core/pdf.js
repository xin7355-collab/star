// 把一頁一張的 JPEG 包成 PDF（整本報告用）。純函式，不連外、不用套件。
//
// 為什麼自己寫、不用現成的函式庫：
// ・PDF 要能搜尋、選字，得把中文字型嵌進去（思源黑體 TC 一個字重就 5MB 以上），手機每次都要下載；
//   把每一頁畫成圖就不用字型，看起來和手機上一模一樣。代價是 PDF 裡的字是圖，不能選取、不能搜尋，報告的說明有寫。
// ・瀏覽器的列印（window.print）要先進 iPhone 的列印畫面，再從那裡分享才存得成檔案；在哪裡換頁、印不印底色、檔名都管不到。
// 只要包圖的話，PDF 需要的東西很少：目錄、頁、圖、位移表。格式照 PDF 1.4（ISO 32000 的子集）。
//
// 不寫 /Info（作者、標題、建立時間）：匿名版的檔案裡不能留名字，也不留是哪一天、用什麼做的。

const A4 = [595.28, 841.89]; // 點（1/72 吋）
const ascii = (s) => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
};
const num = (n) => String(Math.round(n * 100) / 100);

/**
 * @param {Array<{jpeg:Uint8Array, width:number, height:number, links?:Array<{x:number, y:number, w:number, h:number, page:number, to?:number}>}>} pages
 *   jpeg：整頁的 JPEG（RGB）；width、height：圖的像素；
 *   links：可以點的區塊（目錄跳頁）：位置用佔整頁的比例（0～1，左上角起算），page 是第幾頁（從 0 起），to 是跳到那一頁的哪個高度（不給就是頁頂）
 * @returns {Uint8Array[]} 照順序接起來就是 PDF 檔：new Blob(parts, { type: 'application/pdf' })。
 *   不接成一整塊：十幾頁的圖有好幾 MB，手機上多拷貝一份只是浪費記憶體
 */
export function pdfParts(pages) {
  if (!pages.length) throw new Error('沒有頁面，不能存成 PDF');
  const parts = [];
  const at = []; // 每個物件在檔案裡的位置（從 1 號起）
  let size = 0;
  const put = (x) => { const b = typeof x === 'string' ? ascii(x) : x; parts.push(b); size += b.length; };
  const open = (id) => { at[id] = size; put(`${id} 0 obj\n`); };
  const obj = (id, dict) => { open(id); put(`${dict}\nendobj\n`); };
  const stream = (id, dict, bytes) => {
    open(id);
    put(`<< ${dict} /Length ${bytes.length} >>\nstream\n`);
    put(bytes);
    put('\nendstream\nendobj\n');
  };

  // 1 目錄、2 頁的清單；每一頁三個物件（頁、內容、圖），跳頁的區塊接在最後
  const pageId = (i) => 3 + i * 3;
  let next = 3 + pages.length * 3;
  const annots = pages.map((p) => (p.links || []).map((l) => ({ ...l, id: next++ })));

  // 第二行放四個高位元組：讓傳檔的程式知道這是二進位檔，不要改換行
  put('%PDF-1.4\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R /Lang (zh-TW) >>');
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => {
    const id = pageId(i);
    const box = `[0 0 ${A4[0]} ${A4[1]}]`;
    const own = annots[i].length ? ` /Annots [${annots[i].map((l) => `${l.id} 0 R`).join(' ')}]` : '';
    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox ${box} /Resources << /XObject << /Im ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R${own} >>`);
    stream(id + 1, '', ascii(`q ${A4[0]} 0 0 ${A4[1]} 0 0 cm /Im Do Q`));
    stream(id + 2, `/Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, p.jpeg);
  });
  // PDF 的原點在左下角：畫面上從上往下量的 y 要倒過來。/XYZ 最後的 null：照讀的人現在放大的倍率，不跳回整頁
  for (const l of annots.flat()) {
    const rect = [l.x * A4[0], (1 - l.y - l.h) * A4[1], (l.x + l.w) * A4[0], (1 - l.y) * A4[1]].map(num).join(' ');
    obj(l.id, `<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] /Dest [${pageId(l.page)} 0 R /XYZ 0 ${num((1 - (l.to || 0)) * A4[1])} null] >>`);
  }

  // 位移表每一列固定 20 個位元組（含換行），差一個有些閱讀器就打不開
  const xref = size;
  put(`xref\n0 ${next}\n0000000000 65535 f \n`);
  for (let id = 1; id < next; id += 1) put(`${String(at[id]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return parts;
}
