// App 圖示產生器：「星命玄境」＝羅盤（二十四山刻度）＋先天八卦＋中央星芒。執行：npm run gen:icons
// 為什麼用腳本產生：要 192、512、180（iPhone 主畫面）、512 maskable 四張，手改 PNG 容易彼此不一致；
// 改設計只改下面的 SVG，再跑一次就全部更新。用專案原本就有的 Playwright（Chromium）把 SVG 畫成 PNG，不另裝套件。
// maskable（Android 會裁成圓形或圓角）：重要內容要在中間直徑 80% 的圓裡，所以圖案縮小、背景照樣鋪滿；
// iPhone 不吃 maskable，用 apple-touch-icon（系統自己切圓角），圖案留在半徑 40% 以內就不會被切到。
// 圖裡不放文字：主畫面只有 60 點左右，字會糊成一團。
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// 色票和 css/tokens.css 一致（--bg、--bg2、--gold、--gold-2、--accent2），主題色不換
const C = { bg: '#070b1a', bg2: '#0d1531', glow: '#2a2270', disk: '#1b1650', gold: '#e9c46a', gold2: '#f6dc9b', violet: '#b9a2ff' };

// 先天八卦，從正上方順時針：乾、巽、坎、艮、坤、震、離、兌。每卦三爻由內（初爻）往外排，1 陽、0 陰
const TRIGRAMS = [[1, 1, 1], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 0]];
const CX = 256;

/** 一卦：在正上方畫三條橫爻，再整組轉到該卦的方位（爻和半徑垂直，像羅盤上的卦） */
function trigram(lines, k) {
  const L = 54; // 爻長
  const T = 10; // 爻粗
  const gap = 12; // 陰爻中間的缺口
  const bars = lines.map((yang, i) => {
    const y = CX - (134 + i * 16) - T / 2;
    if (yang) return `<rect x="${CX - L / 2}" y="${y}" width="${L}" height="${T}" rx="2"/>`;
    const half = (L - gap) / 2;
    return `<rect x="${CX - L / 2}" y="${y}" width="${half}" height="${T}" rx="2"/><rect x="${CX + gap / 2}" y="${y}" width="${half}" height="${T}" rx="2"/>`;
  });
  return `<g transform="rotate(${k * 45} ${CX} ${CX})">${bars.join('')}</g>`;
}

/** 二十四山刻度：八卦正方位的刻度長一點 */
function ticks() {
  return Array.from({ length: 24 }, (_, k) => {
    const major = k % 3 === 0;
    return `<line x1="${CX}" y1="${CX - 190}" x2="${CX}" y2="${CX - (major ? 172 : 180)}" stroke-width="${major ? 4 : 2.5}" transform="rotate(${k * 15} ${CX} ${CX})"/>`;
  }).join('');
}

/** 四角星芒（曲線內凹），r 是尖端到中心的距離 */
const sparkle = (r, w) => `M${CX},${CX - r} Q${CX + w},${CX - w} ${CX + r},${CX} Q${CX + w},${CX + w} ${CX},${CX + r} Q${CX - w},${CX + w} ${CX - r},${CX} Q${CX - w},${CX - w} ${CX},${CX - r} Z`;

export function iconSvg({ maskable = false } = {}) {
  const s = maskable ? 0.8 : 1; // maskable：外圈半徑 0.8×204≈163，留在安全區（半徑 204.8）內還有餘裕
  const dots = maskable ? '' : [
    [74, 88, 5, C.violet], [446, 106, 3.5, C.gold2], [90, 436, 3.2, C.gold2], [438, 424, 4.6, C.violet], [256, 30, 2.6, C.gold2],
  ].map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs>
  <radialGradient id="bg" cx="50%" cy="46%" r="75%"><stop offset="0" stop-color="${C.glow}"/><stop offset="0.5" stop-color="${C.bg2}"/><stop offset="1" stop-color="${C.bg}"/></radialGradient>
  <radialGradient id="disk" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="${C.disk}"/><stop offset="1" stop-color="${C.bg}"/></radialGradient>
  <radialGradient id="halo"><stop offset="0" stop-color="${C.gold2}" stop-opacity="0.55"/><stop offset="1" stop-color="${C.gold2}" stop-opacity="0"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.gold2}"/><stop offset="1" stop-color="${C.gold}"/></linearGradient>
</defs>
<rect width="512" height="512" fill="url(#bg)"/>
${dots}
<g transform="translate(${CX} ${CX}) scale(${s}) translate(-${CX} -${CX})">
  <circle cx="${CX}" cy="${CX}" r="204" fill="none" stroke="${C.gold}" stroke-width="5"/>
  <circle cx="${CX}" cy="${CX}" r="196" fill="none" stroke="${C.gold2}" stroke-width="1.6" opacity="0.7"/>
  <g stroke="${C.gold}" stroke-linecap="round">${ticks()}</g>
  <g fill="${C.gold}">${TRIGRAMS.map(trigram).join('')}</g>
  <circle cx="${CX}" cy="${CX}" r="122" fill="url(#disk)" stroke="${C.gold}" stroke-width="3.5"/>
  <circle cx="${CX}" cy="${CX}" r="92" fill="url(#halo)"/>
  <path d="${sparkle(50, 9)}" fill="${C.violet}" opacity="0.9" transform="rotate(45 ${CX} ${CX})"/>
  <path d="${sparkle(92, 12)}" fill="url(#gold)"/>
  <circle cx="${CX}" cy="${CX}" r="6" fill="#fff8e6"/>
</g>
</svg>`;
}

const OUT = [
  { file: 'icons/icon-192.png', size: 192 },
  { file: 'icons/icon-512.png', size: 512 },
  { file: 'icons/apple-touch-icon.png', size: 180 },
  { file: 'icons/icon-maskable-512.png', size: 512, maskable: true },
];

async function main() {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const o of OUT) {
      await page.setViewportSize({ width: o.size, height: o.size });
      const svg = iconSvg({ maskable: o.maskable }).replace('width="512" height="512"', `width="${o.size}" height="${o.size}"`);
      await page.setContent(`<!doctype html><html><body style="margin:0;background:#000">${svg}</body></html>`);
      const png = await page.screenshot({ clip: { x: 0, y: 0, width: o.size, height: o.size } });
      writeFileSync(join(ROOT, o.file), png);
      console.log(`gen-icons：${o.file}（${o.size}×${o.size}，${png.length} bytes）`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(`gen-icons：產生失敗（${e.message}）。確認 Playwright 的 Chromium 能啟動（跑得動 npm run test:e2e 就可以）；原本的圖示沒有被覆蓋前的檔案不受影響。`);
    process.exit(1);
  });
}
