// 文案稽核的術語規則：卡片上有沒有用白話解釋過某個術語（哪些字算術語由 js/core/glossary.js 的 termsIn 決定）。
import { ALIAS } from '../js/core/glossary.js';

/**
 * 這張卡有沒有解釋過這個術語：名詞白話裡的「術語：…」、括號接白話「食傷（才華、表達）」、
 * 或「代表／就是／指的是／也就是」這種下定義的寫法。「財星是你的喜用」這種「是」不算定義。
 */
export function hasGloss(text, term) {
  const forms = [term, ...Object.entries(ALIAS).filter(([, v]) => v === term).map(([k]) => k), ALIAS[term]].filter(Boolean);
  return forms.some((t) => {
    const e = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[\\s。；])${e}：`).test(text)
      || new RegExp(`${e}（[^）]{2,40}）`).test(text)
      || new RegExp(`${e}(代表|就是|指的是|的意思是|，也就是|＝)`).test(text);
  });
}

// ── 老師口吻（2026-12-12 使用者：「所有老師說的事情，我要像真的算命老師還有命理老師說的口吻一樣，要專業還有明確簡單」）
// 規範在 docs/specs/teacher-voice.md。單元測試（tests/helpers/copy-lint.js 的 lintMaster）和文案稽核（scripts/copy-audit.mjs
// 的 E 類）共用這一份：只在一邊擋，另一邊就會漏（單元測試摸不到畫面組的字，稽核摸不到沒被範例人物觸發的分支）。
// 「系統」只擋「各系統、兩個系統」這種講算法來源的用法：職業名稱「資訊系統」「網路與系統」是正常的字。
export const VOICE_RULES = [
  { id: 'hedge', label: '猜測語（老師直接斷，不說也許）', re: /或許|也許|大概|似乎|好像|說不定|某種程度|傾向於|應該會|比較容易|(?<!不)可能/ },
  { id: 'app', label: 'App 腔（講程式怎麼算，不像老師在講）', re: /(?:[各多幾個兩三四五六七一每單其他這那哪][個種]?|\d ?個)系統|分數|算出來|算出的|依命盤|加減分|加總|這張卡|下面的|看下面|上面的|本 ?App/ },
  { id: 'explain', label: '解說算法（改成直接講命理依據）', re: /看每一年|每一年的干支|有沒有碰到|有沒有進/ },
  { id: 'opener', label: '套版開場（「老師看你的…：」改成直接下斷語）', re: /^老師看[^：。]{0,12}：/ },
];

/** 一段老師的話違反哪些口吻規則（空陣列＝合格）；hit 是踩到的字，方便改 */
export function voiceProblems(text) {
  const t = String(text || '');
  const out = [];
  for (const r of VOICE_RULES) {
    const m = t.match(r.re);
    if (m) out.push({ id: r.id, label: r.label, hit: m[0] });
  }
  return out;
}

/**
 * 年份後面有沒有括號歲數（「2030（42 歲）」、「2030–2039（42–51 歲）」、「2030 年（42 歲）」）。
 * 只看出生年到出生年 + 110 之間的四位數：別的數字（金額、職業代碼）不管；「2026 年 12 月」這種講月份的不要求。
 * @returns {string[]} 沒有括號歲數的年份
 */
export function yearsWithoutAge(text, birthYear) {
  if (!Number.isInteger(birthYear)) return [];
  const t = String(text || '');
  const out = [];
  const re = /(?<![\d.\-/])(1[89]\d\d|2[01]\d\d)(?![\d.\-/])/g;
  let m;
  while ((m = re.exec(t))) {
    const y = Number(m[1]);
    if (y < birthYear || y > birthYear + 110) continue;
    const after = t.slice(m.index + 4, m.index + 24);
    const before = t.slice(Math.max(0, m.index - 1), m.index);
    if (/^\s?年?（\d+ 歲）/.test(after)) continue;
    if (/^–(1[89]|2[01])\d\d（\d+–\d+ 歲）/.test(after)) continue; // 區間的開頭
    if (before === '–' && /^（\d+–\d+ 歲）/.test(after)) continue; // 區間的結尾
    if (/^\s?年\s?\d{1,2}\s?月/.test(after)) continue; // 講某個月
    out.push(m[1]);
  }
  return out;
}
