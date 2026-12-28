// 老師解盤文案的共用檢查（各工具的單元測試都用）。
// 使用者回饋（2026-11-29）：「敘述都沒有講清楚，感覺在唸標題，反而還要看依據裡面才會講。」
// 定下來的寫法：斷語一句話；重點逐點寫「結論＋為什麼（白話的證據）＋怎麼做」；細節（why）只放怎麼算出來的，不重複重點。
// 2026-12-12 加老師口吻（docs/specs/teacher-voice.md）：不用猜測語、不講 App 怎麼算、不用「老師看你的…：」套版開場；
// 給了出生年（birthYear）就檢查每個年份後面有括號歲數。規則和文案稽核共用 scripts/copy-rules.mjs。
// 2026-12-13 加「看得到的結論不用術語」：斷語、結論、怎麼做不打開摺疊就看得到，術語只能放在為什麼和細節（jargonIn）。
// 2026-12-13 加「老師叮嚀不重講看得到的話」：叮嚀緊接在總結、三行結論下面，逐字重講就是同一件事連看兩遍（restated）。
// 同日再加「叮嚀不再判一次看得到的年份」：換句話說的重講（「今年財運就旺」接在「2026（36 歲）財運最旺」後面）逐字比對抓不到（restatedYear）。
import { voiceProblems, yearsWithoutAge, jargonIn, restated, restatedYear, ungrounded, crossed, mixedSchools } from '../../scripts/copy-rules.mjs';
import { pickTop } from '../../js/ui/master.js';
import { spanLine } from '../../js/core/span.js';
import { scaleProblems } from './master-scale.js';

/** 雙字組重疊比例（中文沒有空白分詞，雙字組最穩）：1 表示短的那句的字組全部出現在另一句 */
export function sim(a, b) {
  const grams = (s) => { const t = String(s || '').replace(/[\s，。、；：！？「」（）｜—…,.;:!?()0-9]/g, ''); const out = new Set(); for (let i = 0; i < t.length - 1; i += 1) out.add(t.slice(i, i + 2)); return out; };
  const A = grams(a); const B = grams(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const g of A) if (B.has(g)) n += 1;
  return n / Math.min(A.size, B.size);
}
const body = (s) => String(s || '').replace(/^[^｜：]{1,10}[｜：]/, '');
/** 「怎麼做」該怎麼寫：標題只點名一個年份的那一點寫「這一年」，兩個以上照範本寫「這幾年」 */
export const soBy = (claim, so) => ((claim.match(/（\d+ 歲）/g) || []).length === 1 ? so.replace('這幾年', '這一年') : so);
/** 拿掉「」括號、留下裡面的字（restated 預設不算「」裡的名稱，斷語和三行結論要算） */
const unquote = (s) => String(s || '').replace(/[「」]/g, '');
/** a 的雙字組有多少比例出現在 b 裡（「為什麼」有多少只是結論的字）：1 表示 a 全部是 b 講過的 */
export function cover(a, b) {
  const grams = (x) => { const t = String(x || '').replace(/[\s，。、；：！？「」（）｜—…,.;:!?()0-9]/g, ''); const out = new Set(); for (let i = 0; i < t.length - 1; i += 1) out.add(t.slice(i, i + 2)); return out; };
  const A = grams(a); const B = grams(b);
  if (!A.size) return 0;
  let n = 0;
  for (const g of A) if (B.has(g)) n += 1;
  return n / A.size;
}

/**
 * @param m 老師解盤的結果 { verdict, points, why, remedies, boosts }
 * @param {{minPoints?:number, birthYear?:number|null, year?:number|null}} o birthYear：這張卡講的人的國曆出生年，給了才檢查年份歲數；
 *   year：卡片的「今年」是哪一年，給了叮嚀的「今年」才和斷語、結論裡寫出的年份對得上（restatedYear）
 * @returns {string[]} 問題清單（空的才合格）
 */
export function lintMaster(m, { minPoints = 2, birthYear = null, year = null } = {}) {
  const problems = [];
  const pts = m.points || [];
  // closing：老師叮嚀（2026-12-13 口吻範本的收尾），和斷語一樣看得到，口吻、術語、年份歲數都要過
  // sumSo：三行結論用的短版「怎麼做」（老師叮嚀講過的換運不再講），一樣看得到
  // lead：斷語上面那一行（人生專題看孩子時講「年份從 18 歲起看」），一樣看得到
  // basis.limits：「看完整解讀」最後的「依據與限制」（V2 第 2 批），和斷語過同一套口吻檢查（放寬限制欄位的檢查是 L3，要先問使用者）
  const all = [m.lead, m.verdict, m.closing, ...pts.flatMap((p) => [p.claim, p.because, p.so, p.sumSo]), ...(m.why || []).map((w) => w.text),
    ...(m.remedies || []).flatMap((r) => [r.title, ...(r.steps || [])]), ...(m.boosts || []), ...((m.basis && m.basis.limits) || [])].filter((t) => t !== null && t !== undefined && t !== '');
  for (const t of all) if (/undefined|null|NaN|\[object/.test(String(t))) problems.push(`壞掉的字：${t}`);
  for (const t of all) for (const v of voiceProblems(t)) problems.push(`${v.label}「${v.hit}」：${t}`);
  for (const t of all) for (const y of yearsWithoutAge(t, birthYear)) problems.push(`年份要括號歲數「${y}」：${t}`);
  // 「搭配看」的說明也在卡片外面看得到（不在「看完整解讀」裡）：12/13 量畫面時抓到八字卡的「用喜用五行挑行業」
  for (const t of [m.lead, m.verdict, m.closing, ...pts.flatMap((p) => [p.claim, p.so, p.sumSo]), ...(m.combos || []).map((c) => c.why)]) {
    const j = jargonIn(t);
    if (j.length) problems.push(`看得到的結論有術語「${j.join('、')}」（術語放進為什麼）：${t}`);
  }
  // 第一層最後一行「看的是」（js/core/span.js 的 spanLine）：由每一點的期間組出來，名稱裡的干支、虛歲不能跟著露出來
  const when = spanLine(pts);
  if (pts.length && !when) problems.push('「看的是」是空的：每一點都沒有標期間');
  if (jargonIn(when).length || /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]|虛歲|undefined|null|NaN/.test(when)) problems.push(`「看的是」有術語或壞掉的字：${when}`);
  // 原因是空的會留下「2034：。」「（）」這種斷掉的句子（2026-12-05 財運年份踩過，約四成的盤會遇到）
  for (const t of all) if (/：[。；，、]|（）/.test(String(t))) problems.push(`原因是空的：${t}`);
  if (!m.verdict || m.verdict.length > 90) problems.push(`斷語要一句話（現在 ${m.verdict ? m.verdict.length : 0} 字）：${m.verdict}`);
  if (m.closing && m.closing.length > 60) problems.push(`老師叮嚀要一句話（60 字內，現在 ${m.closing.length} 字）：${m.closing}`);
  // 三行結論照畫面的挑法（pickTop）：叮嚀和完整解讀裡的點重複沒關係（要打開才看得到），和看得到的總結、三行結論不行
  if (m.closing) {
    // 三行結論看得到的是標題和「怎麼做」（sumSo 短版優先，和畫面同一個取法）。只比標題抓不到的（12/13 收尾 3）：
    // 生命靈數「怎麼做」是「每天做一件…小事」、叮嚀「每天做一點」；置產（沒有置產年）兩邊都是「頭期款和緩衝金備好」
    const top = pickTop(pts);
    const seen = [m.verdict, ...top.map((p) => p.claim), ...top.map((p) => p.sumSo || p.so).filter(Boolean)];
    for (const t of seen) {
      const s = restated(m.closing, t);
      if (s) problems.push(`老師叮嚀重講看得到的話「${s}」：${m.closing}／${t}`);
    }
    // 換句話說的重講：同一年的好壞已經看得到，叮嚀只講做法（2026-12-13 截圖：「今年財運就旺」接在「2026（36 歲）財運最旺」後面）
    const y = restatedYear(m.closing, seen.join('｜'), year);
    if (y) problems.push(`老師叮嚀再判一次看得到的年份「${y}」（叮嚀只講做法）：${m.closing}`);
  }
  // 斷語講總評、三行結論講細節（2026-12-15）：斷語下面緊接著就是三行結論的標題，逐字重講 6 個字以上就是同一句連看兩遍
  // （生命靈數斷語就是第一行結論、紫微斷語把三行標題接起來、健康斷語和第三行列同一串年份）。
  // 「」裡的字照算：斷語「你是「主動熱烈型」」和第一行「你是「主動熱烈型」：…」也是重講。
  // 三行結論的「怎麼做」也看得到（sumSo 優先，和畫面同一個取法），斷語寫了做法就不能和它撞
  for (const p of pickTop(pts)) for (const t of [p.claim, p.sumSo || p.so].filter(Boolean)) {
    const s = restated(unquote(m.verdict), unquote(t));
    if (s) problems.push(`斷語重講三行結論「${s}」（斷語講總評，結論講細節）：${m.verdict}／${t}`);
  }
  if (pts.length < minPoints) problems.push(`重點只有 ${pts.length} 點`);
  for (const p of pts) {
    if (!p.claim || p.claim.length > 40) problems.push(`結論要短（40 字內）：${p.claim}`);
    if (!['good', 'bad', 'info'].includes(p.tone)) problems.push(`tone 要是 good／bad／info：${p.claim}`);
    if (!p.because || p.because.length < 10) problems.push(`沒有寫為什麼：${p.claim}`);
    // 為什麼大半是結論講過的字 → 沒有新的原因（為什麼本來就會用到結論的關鍵字，所以看的是「為什麼」裡有多少是重複的）
    else if (cover(p.because, p.claim) >= 0.5) problems.push(`為什麼只是把結論再說一次：${p.claim}／${p.because}`);
    // 結論和理由方向相反（V2 第 6 輪 6H）：寫「感情能順順發展」，理由卻是「感情容易帶來壓力、變動多」
    const x = crossed(p.tone, p.because);
    if (x) problems.push(`${x}：${p.claim}／${p.because}`);
  }
  // 同一句不混兩派（V2 第 6 輪 6H）
  for (const t of all) { const x = mixedSchools(t); if (x) problems.push(x); }
  // 斷語、叮嚀寫到的年份和系統，重點或細節裡要有（V2 第 6 輪 6H）：以前年份挑錯、說了沒排的系統，只要字順就沒有東西會紅
  const given = [...pts.flatMap((p) => [p.claim, p.because]), ...(m.why || []).map((w) => w.text), ...(m.remedies || []).map((r) => r.title)].join('｜');
  for (const x of ungrounded([m.verdict, m.closing].join('｜'), given, year)) problems.push(`斷語、叮嚀寫到「${x}」，重點和細節裡都沒有：${m.verdict}／${m.closing || ''}`);
  const reasons = [...pts.map((p) => p.because), ...(m.why || []).map((w) => w.text)].join('｜');
  for (const p of pts) for (const x of ungrounded(p.claim, reasons).filter((x) => !/^\d/.test(x))) problems.push(`結論寫到「${x}」，為什麼裡沒有：${p.claim}`);
  // 每一點都要標講的是哪一段時間（2026-12-22，V2 的 L2）：不同系統放在一起比，只能拿同一種長短的來比
  problems.push(...scaleProblems(m, { year }));
  for (const w of m.why || []) {
    for (const p of pts) if (p.because && cover(body(w.text), p.because) >= 0.6) problems.push(`細節和重點重複：${w.text}`);
  }
  return problems;
}
