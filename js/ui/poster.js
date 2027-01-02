// 分享圖卡：用 Canvas 畫成 1080×1350 圖片（IG 貼文比例）。
// iPhone：優先用系統分享面板（可存到相簿、傳 LINE / IG）；不支援時顯示圖片，長按即可儲存。
// 參考 sbti SharePoster 的思路（Canvas 繪製 + 中文逐字換行），程式為本專案自行撰寫。

import { h, fill } from './dom.js';
import { load, save } from './storage.js';
import { POSTER, LEVEL } from './palette.js';

const W = 1080;
const H = 1350;
export const FONT = '"PingFang TC", "Heiti TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';

export const FOOTER = '星命玄境・僅供娛樂參考';

const LEVEL_COLORS = LEVEL;

function levelColor(score) {
  if (score >= 75) return LEVEL_COLORS.high;
  if (score >= 55) return LEVEL_COLORS.mid;
  if (score >= 40) return LEVEL_COLORS.low;
  return LEVEL_COLORS.poor;
}

export function roundRect(ctx, x, y, w, hh, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + hh, r);
  ctx.arcTo(x + w, y + hh, x, y + hh, r);
  ctx.arcTo(x, y + hh, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 換行的最小單位：前面的開括號、後面的標點跟著字走，一行才不會開頭是「，」、結尾是「（」；
// 英數字整串不拆，後面接的年月日歲、括號裡的歲數也不分開（以前逐字換行，「2028 年（38 歲）」會斷成「20」「28 年…」兩行）
const UNIT = /[「『（《]*(?:\d{4}(?: ?年)?（\d+ ?歲）|[A-Za-z0-9][\w./:%–+-]*(?: ?[年月日歲分])?|.)[、，。；：！？）」』》…]*/gsu;
const TAIL_PUNCT = /[、，。；：！？）」』》]$/;
// 中文的詞不拆到兩行（「身／體健康」）。舊的瀏覽器沒有斷詞功能時照單位換行，只是比較不好看
const words = typeof Intl === 'object' && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;

function unitsOf(text) {
  const units = String(text).match(UNIT) || [];
  if (!words) return units;
  const starts = new Set([...words.segment(String(text))].map((s) => s.index));
  const out = [];
  let at = 0;
  for (const u of units) {
    // 這個位置在詞的中間：接到前一個單位後面，不能在這裡換行
    if (out.length && !starts.has(at)) out[out.length - 1] += u;
    else out.push(u);
    at += u.length;
  }
  return out;
}

/**
 * 把一段字切成一行一行（圖卡共用）。
 * @param {number} first 第一行讓出多少寬度：前面已經先寫了粗體的標籤
 */
export function wrapLines(ctx, text, maxWidth, first = 0) {
  // 比一整行還寬的單位（很長的英文名字）只能逐字拆
  const units = unitsOf(text).flatMap((u) => (ctx.measureText(u).width > maxWidth ? [...u] : [u]));
  const half = ctx.measureText('，').width / 2;
  const fit = (max) => {
    const lines = [];
    let line = '';
    for (const u of units) {
      const next = line + u;
      // 行尾的標點只佔左半格，凸出去半個字看不出來；不這樣算的話，常常為了一個逗號把前一個字擠到下一行
      const hang = TAIL_PUNCT.test(next) ? half : 0;
      if (line.trim() && ctx.measureText(next).width - hang > max - (lines.length ? 0 : first)) {
        lines.push(line.trim());
        line = u;
      } else {
        line = next;
      }
    }
    if (line.trim()) lines.push(line.trim());
    return lines;
  };
  const lines = fit(maxWidth);
  // 最後一行只剩兩三個字很難看：縮窄一點重排，讓上一行的字下來陪它（行數不能變多）
  const last = (list) => ctx.measureText(list[list.length - 1]).width;
  const enough = Math.max(half * 5, maxWidth * 0.2);
  for (let k = 1; k <= 6 && lines.length > 1 && last(lines) < enough; k += 1) {
    const again = fit(maxWidth - half * 2 * k);
    if (again.length > lines.length) break;
    if (last(again) >= enough) return again;
  }
  return lines;
}

/** 換行後照行畫，超過 maxLines 的截掉加刪節號；回傳畫完後的 y */
function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const lines = wrapLines(ctx, text, maxWidth);
  const shown = lines.slice(0, maxLines);
  if (lines.length > maxLines) shown[maxLines - 1] = `${[...shown[maxLines - 1]].slice(0, -1).join('')}…`;
  shown.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return y + shown.length * lineHeight;
}

/** 圖卡的底：夜空漸層、星點、圓角面板。畫布的大小要先設好（改大小會整張清掉） */
export function backdrop(ctx, w, hh) {
  const bg = ctx.createLinearGradient(0, 0, w, hh);
  bg.addColorStop(0, POSTER.bgTop);
  bg.addColorStop(1, POSTER.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, hh);

  // 星點（固定位置，避免每次不同）
  ctx.fillStyle = POSTER.star;
  for (let i = 0; i < 70; i += 1) {
    const x = (i * 337) % w;
    const y = (i * 521) % hh;
    const r = (i % 3) + 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = POSTER.panel;
  roundRect(ctx, 60, 60, w - 120, hh - 120, 40);
  ctx.fill();
}

/**
 * @param {{title:string, subtitle?:string, big?:string, bigLabel?:string, bigScore?:number,
 *          bars?:{label:string, value:number}[], lines?:string[], footer?:string}} spec
 */
export function renderPoster(spec) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  backdrop(ctx, W, H);

  ctx.textBaseline = 'top';
  ctx.fillStyle = POSTER.text;
  ctx.font = `700 64px ${FONT}`;
  let y = 120;
  y = wrapText(ctx, spec.title, 120, y, W - 240, 80, 2);
  if (spec.subtitle) {
    ctx.fillStyle = POSTER.muted;
    ctx.font = `400 36px ${FONT}`;
    y = wrapText(ctx, spec.subtitle, 120, y + 6, W - 240, 48, 2);
  }
  y += 30;

  if (spec.big) {
    ctx.fillStyle = spec.bigScore !== undefined ? levelColor(spec.bigScore) : POSTER.accent;
    ctx.font = `800 160px ${FONT}`;
    ctx.fillText(spec.big, 120, y);
    if (spec.bigLabel) {
      ctx.fillStyle = POSTER.text;
      ctx.font = `600 44px ${FONT}`;
      const bw = ctx.measureText(spec.big).width;
      ctx.font = `800 160px ${FONT}`;
      const bigW = ctx.measureText(spec.big).width;
      ctx.font = `600 44px ${FONT}`;
      ctx.fillText(spec.bigLabel, 120 + Math.max(bw, bigW) + 30, y + 90);
    }
    y += 200;
  }

  for (const bar of spec.bars || []) {
    ctx.fillStyle = POSTER.text;
    ctx.font = `500 38px ${FONT}`;
    ctx.fillText(bar.label, 120, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(bar.value), W - 120, y);
    ctx.textAlign = 'left';
    y += 54;
    ctx.fillStyle = POSTER.track;
    roundRect(ctx, 120, y, W - 240, 22, 11);
    ctx.fill();
    ctx.fillStyle = levelColor(bar.value);
    roundRect(ctx, 120, y, Math.max(22, ((W - 240) * bar.value) / 100), 22, 11);
    ctx.fill();
    y += 54;
  }

  ctx.fillStyle = POSTER.body;
  ctx.font = `400 36px ${FONT}`;
  for (const line of spec.lines || []) {
    // 剩幾行就畫幾行：以前只看開頭放不放得下，最後一段三四行會壓到頁尾
    const room = Math.floor((H - 170 - y - 8) / 52);
    if (room < 1) break;
    y = wrapText(ctx, line, 120, y + 8, W - 240, 52, Math.min(4, room));
  }

  ctx.fillStyle = POSTER.footer;
  ctx.font = `400 30px ${FONT}`;
  ctx.fillText(spec.footer || FOOTER, 120, H - 150);
  return canvas;
}

function canvasToBlob(canvas, type) {
  return new Promise((resolve, reject) => {
    // 品質只有 JPEG 用得到：0.9 放大看字的邊緣還是乾淨的
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('圖片產生失敗'))), type, 0.9);
  });
}

/** 檔名：名字是使用者自己取的，拿掉檔名不能有的字 */
const fileNameOf = (title) => title.replace(/[\\/:*?"<>|]/g, '');

/**
 * 圖卡：先在面板裡預覽，可以勾「匿名」（拿掉名字、出生時間、提問），再按分享或下載。
 * 為什麼不直接叫出系統分享面板：要讓使用者有機會選匿名，也先看到圖長什麼樣子；勾選會記住，下次預設一樣。
 * iOS 的 navigator.share 一定要在點擊當下呼叫，所以「分享」是面板裡的按鈕，不是打開面板時自動叫出。
 * @param {object} spec 圖卡內容
 * @param {{filename?:string, sheet:object, anonymize?:(spec:object)=>object, notify?:(msg:string)=>void,
 *   render?:(spec:object)=>Iterable<{canvas:HTMLCanvasElement, title:string, links?:object[]}>, anonLabel?:string,
 *   pdf?:(pages:object[])=>Uint8Array[], onPage?:(n:number)=>void, note?:string}} opts
 *   render：預設畫一張 1080×1350；「一張圖看完」傳自己的，是一到兩張長圖；「整本報告」是產生器，轉好一頁的圖檔才要下一頁（同一張畫布重複用）；
 *   pdf：把全部的頁包成一個檔再分享（core/pdf.js 的 pdfParts），檔名用標題；不給就是一張一張的圖；
 *   onPage：面板打開前，每排好一頁呼叫一次（按鈕上寫排到第幾頁）；打開以後重排，進度寫在面板裡；
 *   note：只寫在面板上、不印在圖上的一句說明
 */
export async function sharePoster(spec, {
  filename = 'star.png', sheet, anonymize = null, notify = null, render = (s) => [{ canvas: renderPoster(s), title: s.title }],
  anonLabel = '匿名：不顯示名字、出生時間和提問', pdf = null, onPage = null, note = '',
} = {}) {
  let anon = !!anonymize && load('shareAnon', false) === true;
  let shots = []; // 面板上預覽的圖
  let files = []; // 分享、下載的檔：一張圖一個，或整本一個 PDF
  let turn = 0;
  let opened = false;
  const type = pdf ? 'application/pdf' : 'image/png';
  const pics = h('div', { class: 'sheet-pics' });
  const acts = h('div', { class: 'actions' });
  const hint = h('p', { class: 'hint center' });
  const drop = (list) => list.forEach((x) => URL.revokeObjectURL(x.url));
  const probe = typeof File === 'function' ? new File([new Uint8Array(1)], pdf ? 'report.pdf' : filename, { type }) : null;
  const canShare = !!(probe && navigator.canShare && navigator.canShare({ files: [probe] }));
  const share = async () => {
    try {
      await navigator.share({ files: files.map((x) => new File([x.blob], x.name, { type })) });
    } catch (err) {
      if (!err || err.name !== 'AbortError') notify?.(pdf ? '分享沒有成功：可以按「下載 PDF」' : '分享沒有成功：可以長按圖片存到相簿，或按「下載」');
    }
  };
  async function paint() {
    const my = (turn += 1);
    // 長圖要畫零點幾秒、整本要一兩秒：這段時間按鈕先停用，不然勾了匿名馬上按分享，送出去的還是寫著名字的那一份
    for (const el of acts.children) {
      el.disabled = true;
      el.removeAttribute('href');
    }
    const s = anon ? anonymize(spec) : spec;
    const next = [];
    const pages = [];
    try {
      for (const { canvas, title, links } of render(s)) {
        const { width, height } = canvas;
        const blob = await canvasToBlob(canvas, pdf ? 'image/jpeg' : type);
        // 畫到一半又改了勾選、或關掉面板：這一批不要，後面的頁也不用畫了
        if (my !== turn) return drop(next);
        const i = next.length;
        const url = URL.createObjectURL(blob);
        // 整本十幾頁：捲到才解碼（loading 要寫在 src 前面才算數），全部一起解開要兩百多 MB
        const lazy = pdf && i ? { loading: 'lazy' } : {};
        next.push({ blob, url, tall: height > width * 1.5, name: i ? filename.replace('.png', `-${i + 1}.png`) : filename, img: h('img', { class: 'sheet-img', ...lazy, src: url, alt: title || '圖卡', width, height }) });
        if (pdf) {
          pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width, height, links });
          if (opened) hint.textContent = `正在重排第 ${i + 1} 頁…`;
          else onPage?.(i + 1);
        }
        // iPhone 不會馬上收回畫布的記憶體，兩張長圖加起來二十幾 MB
        canvas.width = 0;
      }
    } catch (err) {
      drop(next); // 記憶體不夠才會排到一半失敗：前面排好的幾頁要先放掉，再按一次才有機會成功
      throw err;
    }
    // 先解碼再換上去，畫面才不會閃一下空白；allSettled：解不出來也照樣放，讓瀏覽器自己再試，不要整個面板都打不開
    await Promise.allSettled((pdf ? next.slice(0, 1) : next).map((x) => x.img.decode()));
    if (my !== turn) return drop(next);
    drop(shots);
    drop(files);
    shots = next;
    files = shots;
    if (pdf) {
      const blob = new Blob(pdf(pages), { type });
      files = [{ blob, url: URL.createObjectURL(blob), name: `${fileNameOf(s.title)}.pdf` }];
      hint.textContent = `共 ${shots.length} 頁、${(blob.size / 1048576).toFixed(1)} MB。PDF 裡的字是圖，不能選取和搜尋。`;
    }
    fill(pics, shots.map((x) => x.img));
    const save1 = (x, i) => (pdf ? '下載 PDF' : files.length > 1 ? `下載第 ${i + 1} 張` : `下載 ${x.name}`);
    return fill(acts, canShare ? h('button', { type: 'button', class: 'btn primary', text: pdf ? '分享／存到檔案' : '分享／存到相簿', onclick: share }) : null,
      files.map((x, i) => h('a', { class: 'btn', href: x.url, download: x.name, text: save1(x, i) })));
  }
  const anonBox = anonymize ? h('label', { class: 'check' },
    h('input', {
      type: 'checkbox',
      checked: anon,
      onchange: async (e) => {
        anon = e.target.checked;
        save('shareAnon', anon);
        try {
          await paint();
        } catch {
          fill(pics, h('p', { class: 'warn', text: '這次沒有畫出來：關掉這個視窗，再按一次。' }));
          fill(acts);
          hint.textContent = '';
        }
      },
    }),
    h('span', { text: anonLabel })) : null;
  if (!pdf) hint.textContent = '長按圖片也可以存到相簿或分享';
  await paint();
  opened = true;
  // 長圖、整本捲到底要好幾屏：按鈕放上面
  const tip = note ? h('p', { class: 'hint', text: note }) : null;
  fill(sheet.body, pdf || shots[0].tall ? [anonBox, acts, hint, tip, pics] : [pics, anonBox, hint, tip, acts]);
  sheet.open(() => {
    turn += 1;
    drop(shots);
    drop(files);
  }, pdf ? '分享整本報告' : undefined);
}

/**
 * 分享檔案（圖卡、備份檔共用）。
 * iOS 的 navigator.share 若同時帶 title，只會送出文字、檔案被丟掉，所以只傳 files。
 * 不支援檔案分享時：圖片顯示在面板中（可長按儲存）並附下載連結；其他檔案直接給下載連結。
 */
export async function shareFile(blob, filename, { sheet, previewAlt = '', hint = '' } = {}) {
  const file = typeof File === 'function' ? new File([blob], filename, { type: blob.type }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled'; // 使用者取消
    }
  }
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: filename, class: 'btn', text: `下載 ${filename}` });
  const parts = [];
  if (blob.type.startsWith('image/')) parts.push(h('img', { src: url, alt: previewAlt, class: 'sheet-img' }));
  if (hint) parts.push(h('p', { class: 'hint center', text: hint }));
  parts.push(h('div', { class: 'actions' }, link));
  fill(sheet.body, ...parts);
  sheet.open(() => URL.revokeObjectURL(url), blob.type.startsWith('image/') ? '分享圖卡' : '儲存檔案');
  return 'sheet';
}
