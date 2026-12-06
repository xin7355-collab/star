// 卦象核心：八卦、六十四卦，由六爻找本卦、變卦、互卦、錯卦、綜卦，以及多個動爻時該讀哪幾句。
// 梅花（iching.js）、六爻（liuyao.js）、金錢卦（iching-coins.js）共用這一份，避免各自維護對照表、算出不同的卦。
// ・爻一律由下往上排（初爻在前），1＝陽爻、0＝陰爻。
// ・互卦用通行定義：二、三、四爻當下卦，三、四、五爻當上卦。梅花遇乾、坤改取變卦的互卦是梅花自己的規則，留在 iching.js。
// ・錯卦：六爻陰陽全反；綜卦：整卦上下顛倒。乾、坤、坎、離、頤、大過、中孚、小過這 8 卦顛倒過來還是自己。
// ・讀哪幾句照朱熹《易學啟蒙・考變占》。原文核對的是維基文庫《易學啟蒙通釋》（四庫全書本）卷下：
//   這一節是朱熹的正文，胡方平的注另外用括號標出；逐條原文和來源記在 docs/DECISIONS.md。

import { HEXAGRAMS } from './iching-texts.js';

// 先天八卦數：乾 1 兌 2 離 3 震 4 巽 5 坎 6 艮 7 坤 8
export const TRIGRAMS = [
  { num: 1, name: '乾', image: '天', lines: [1, 1, 1], wx: '金', nature: '剛健' },
  { num: 2, name: '兌', image: '澤', lines: [1, 1, 0], wx: '金', nature: '喜悅' },
  { num: 3, name: '離', image: '火', lines: [1, 0, 1], wx: '火', nature: '光明' },
  { num: 4, name: '震', image: '雷', lines: [1, 0, 0], wx: '木', nature: '行動' },
  { num: 5, name: '巽', image: '風', lines: [0, 1, 1], wx: '木', nature: '順入' },
  { num: 6, name: '坎', image: '水', lines: [0, 1, 0], wx: '水', nature: '險難' },
  { num: 7, name: '艮', image: '山', lines: [0, 0, 1], wx: '土', nature: '停止' },
  { num: 8, name: '坤', image: '地', lines: [0, 0, 0], wx: '土', nature: '包容' },
];
const BY_IMAGE = Object.fromEntries(TRIGRAMS.map((t) => [t.image, t]));
const BY_LINES = new Map(TRIGRAMS.map((t) => [t.lines.join(''), t]));

/** 卦名拆成上下卦：「水雷屯」→ 坎上震下；「乾為天」→ 乾上乾下 */
export function trigramsOf(name) {
  if (name[1] === '為') {
    const t = BY_IMAGE[name[2]];
    return { upper: t, lower: t };
  }
  return { upper: BY_IMAGE[name[0]], lower: BY_IMAGE[name[1]] };
}

const TABLE = new Map(HEXAGRAMS.map(([num, name, tone, now, advice]) => {
  const { upper, lower } = trigramsOf(name);
  return [`${upper.num}-${lower.num}`, { num, name, tone, now, advice, upper, lower }];
}));

/** 由上卦數、下卦數（先天數 1～8）找卦 */
export function hexagram(upperNum, lowerNum) {
  return TABLE.get(`${upperNum}-${lowerNum}`);
}

/** 三個爻（由下往上）是哪一個八卦 */
export function trigramOf(three) {
  return BY_LINES.get(three.join(''));
}

/** 六個爻（由下往上）是哪一卦 */
export function hexagramOf(lines) {
  return hexagram(trigramOf(lines.slice(3, 6)).num, trigramOf(lines.slice(0, 3)).num);
}

/** 卦的六爻（由下往上） */
export const linesOf = (hx) => [...hx.lower.lines, ...hx.upper.lines];

/** 卦的簡稱：乾為天 → 乾、水火既濟 → 既濟 */
export const shortName = (hx) => (hx.name[1] === '為' ? hx.name[0] : hx.name.slice(2));

/** 把動爻（第幾爻，1～6）的陰陽翻過來，其他不動 */
export function flipLines(lines, moving) {
  const set = new Set(moving);
  return lines.map((v, i) => (set.has(i + 1) ? 1 - v : v));
}

/** 互卦：二三四爻當下卦、三四五爻當上卦 */
export const mutualOf = (lines) => hexagramOf([...lines.slice(1, 4), ...lines.slice(2, 5)]);

/** 錯卦：六爻陰陽全反 */
export const oppositeOf = (lines) => hexagramOf(lines.map((v) => 1 - v));

/** 綜卦：整卦上下顛倒 */
export const reversedOf = (lines) => hexagramOf([...lines].reverse());

const POS = ['初', '二', '三', '四', '五', '上'];

/** 爻題：陽爻稱九、陰爻稱六；初爻、上爻把位置放前面（初九、九二……上六） */
export function lineTitle(lines, pos) {
  const n = lines[pos - 1] ? '九' : '六';
  if (pos === 1) return `初${n}`;
  if (pos === 6) return `上${n}`;
  return `${n}${POS[pos - 1]}`;
}

// 《易學啟蒙・考變占》正文（標點是我們加的；「彖辭」就是卦辭，「之卦」就是變卦）
const QUOTE = [
  '凡卦六爻皆不變，則占本卦彖辭，而以內卦為貞、外卦為悔。',
  '一爻變，則以本卦變爻辭占。',
  '二爻變，則以本卦二變爻辭占，仍以上爻為主。',
  '三爻變，則占本卦及之卦之彖辭，即以本卦為貞、之卦為悔。前十卦主貞，後十卦主悔。',
  '四爻變，則以之卦二不變爻占，仍以下爻為主。',
  '五爻變，則以之卦不變爻占。',
  '六爻變，則乾坤占二用，餘卦占之卦彖辭。',
];
// 每條原文裡要白話的古字，只附那一條用到的
const QUOTE_NOTE = [
  '彖辭就是卦辭；貞、悔指內卦（下卦）和外卦（上卦）。',
  '',
  '',
  '彖辭就是卦辭，之卦就是變卦；貞是本卦、悔是變卦。',
  '之卦就是變卦。',
  '之卦就是變卦。',
  '二用是乾卦的用九、坤卦的用六；彖辭就是卦辭，之卦就是變卦。',
];

/**
 * 依動爻數決定讀哪幾句（朱熹《易學啟蒙・考變占》）。
 * ・三爻變的「前十卦、後十卦」是《易學啟蒙》卦變圖裡三爻變那 20 卦的前後各十個。卦變圖依變動的爻位排序
 *   （乾：否、漸、旅……恆是前十，益、噬嗑……泰是後十），所以前十卦剛好是「三個動爻裡有初爻」的那十種，
 *   從坤或任何一卦起算都一樣（倒過來讀的那一半也成立）；測試會對乾、坤兩個書上舉的例子。
 * @param {number[]} lines 本卦六爻（由下往上）
 * @param {Iterable<number>} moving 動爻（第幾爻，1～6）
 * @returns {{count:number, text:string, quote:string, note:string, read:Array<{hex:'base'|'bian', kind:'judgement'|'line'|'use', pos?:number, title:string, main:boolean}>}}
 */
export function readingPlan(lines, moving) {
  const set = [...new Set(moving)].sort((a, b) => a - b);
  const still = [1, 2, 3, 4, 5, 6].filter((p) => !set.includes(p));
  const base = hexagramOf(lines);
  const changed = flipLines(lines, set);
  const bian = hexagramOf(changed);
  const judgement = (hex, main) => ({ hex, kind: 'judgement', title: `${shortName(hex === 'base' ? base : bian)}卦辭`, main });
  const line = (hex, pos, main) => ({ hex, kind: 'line', pos, title: `${shortName(hex === 'base' ? base : bian)}${lineTitle(hex === 'base' ? lines : changed, pos)}`, main });
  let read;
  let text;
  switch (set.length) {
    case 0:
      read = [judgement('base', true)];
      text = '六個爻都沒有動：看本卦的卦辭。';
      break;
    case 1:
      read = [line('base', set[0], true)];
      text = '一個動爻：看本卦這一爻的爻辭。';
      break;
    case 2:
      read = set.map((p) => line('base', p, p === set[1]));
      text = '兩個動爻：看本卦這兩爻的爻辭，以上面那一爻為主。';
      break;
    case 3: {
      const front = set[0] === 1;
      read = [judgement('base', front), judgement('bian', !front)];
      text = `三個動爻：本卦、變卦的卦辭都要看，本卦是現在（貞）、變卦是後來（悔）；${front ? '動爻有初爻，屬於卦變圖的「前十卦」，以本卦為主。' : '動爻沒有初爻，屬於卦變圖的「後十卦」，以變卦為主。'}`;
      break;
    }
    case 4:
      read = still.map((p) => line('bian', p, p === still[0]));
      text = '四個動爻：改看變卦裡沒動的那兩爻，以下面那一爻為主。';
      break;
    case 5:
      read = [line('bian', still[0], true)];
      text = '五個動爻：改看變卦裡唯一沒動的那一爻。';
      break;
    default: {
      const two = base.name === '乾為天' ? '用九' : base.name === '坤為地' ? '用六' : '';
      read = two ? [{ hex: 'base', kind: 'use', title: `${shortName(base)}${two}`, main: true }] : [judgement('bian', true)];
      text = two ? `六個爻全動：${shortName(base)}卦看「${two}」。` : '六個爻全動：看變卦的卦辭。';
    }
  }
  return { count: set.length, text, quote: QUOTE[set.length], note: QUOTE_NOTE[set.length], read };
}
