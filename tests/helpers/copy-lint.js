// 老師解盤文案的共用檢查（各工具的單元測試都用）。
// 使用者回饋（2026-11-29）：「敘述都沒有講清楚，感覺在唸標題，反而還要看依據裡面才會講。」
// 定下來的寫法：斷語一句話；重點逐點寫「結論＋為什麼（白話的證據）＋怎麼做」；細節（why）只放怎麼算出來的，不重複重點。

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

/**
 * @param m 老師解盤的結果 { verdict, points, why, remedies, boosts }
 * @param {{minPoints?:number}} o
 * @returns {string[]} 問題清單（空的才合格）
 */
export function lintMaster(m, { minPoints = 2 } = {}) {
  const problems = [];
  const pts = m.points || [];
  const all = [m.verdict, ...pts.flatMap((p) => [p.claim, p.because, p.so]), ...(m.why || []).map((w) => w.text),
    ...(m.remedies || []).flatMap((r) => [r.title, ...(r.steps || [])]), ...(m.boosts || [])].filter((t) => t !== null && t !== undefined && t !== '');
  for (const t of all) if (/undefined|null|NaN|\[object/.test(String(t))) problems.push(`壞掉的字：${t}`);
  if (!m.verdict || m.verdict.length > 90) problems.push(`斷語要一句話（現在 ${m.verdict ? m.verdict.length : 0} 字）：${m.verdict}`);
  if (pts.length < minPoints) problems.push(`重點只有 ${pts.length} 點`);
  for (const p of pts) {
    if (!p.claim || p.claim.length > 40) problems.push(`結論要短（40 字內）：${p.claim}`);
    if (!['good', 'bad', 'info'].includes(p.tone)) problems.push(`tone 要是 good／bad／info：${p.claim}`);
    if (!p.because || p.because.length < 10) problems.push(`沒有寫為什麼：${p.claim}`);
    else if (sim(p.claim, p.because) >= 0.6) problems.push(`為什麼只是把結論再說一次：${p.claim}／${p.because}`);
  }
  for (const w of m.why || []) {
    for (const p of pts) if (p.because && sim(body(w.text), p.because) >= 0.6) problems.push(`細節和重點重複：${w.text}`);
  }
  return problems;
}
