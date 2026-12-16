// 測驗和命盤哪裡不一樣（使用者要求：「算出來的和測驗不合，我想看測驗哪裡不一樣；如果答案模稜兩可，測驗會不準，
// 我要知道該改測驗還是測驗不準，要能直接改那一題」）。
//
// 一個特質（例如「有主見、能帶頭」）對到測驗的哪幾項（例如企業型＋外向性），每一項是哪幾題、選了什麼，
// 每一題是支持命盤的說法、相反、還是沒表態；再判斷這一項測驗本身可不可靠：
// - 模稜兩可：一半以上的題目選中間（普通／一半一半）→ 分數接近 50，測驗沒有表態，不是測驗不準。
// - 前後矛盾：五大性格每一項有兩題正向、兩題反向（例如「我常是炒熱氣氛的人」和「我話不多」），兩種都說「像我」就是矛盾，
//   多半是沒注意到反向的說法。
// - 沒有答案：舊版結果只存分數；重做這一項的幾題就能逐題看、逐題改。
// 純函式，可在 Node 測試（tests/quiz-audit.test.js）。
// 說明句不寫主詞「你」（2026-12-16）：看媽媽的盤時，作答的可能是媽媽、也可能是幫忙填的人，寫「你選了」兩種都會錯。

import { TAG_CHECKS, verdictOf } from './trait-check.js';
import { QUESTIONS, BIG5, RIASEC, INTEREST_SCALE, PERSONALITY_SCALE, itemsOf, itemValue, isAnswer } from './quiz.js';
import { TAGS } from './reading-texts.js';

/** 題目的完整問法（和作答時一樣） */
export const questionText = (q) => (q.part === 'interest' ? `你喜不喜歡：${q.text}？` : `${q.text}。`);
/** 這一題的五個選項 */
export const scaleOf = (q) => (q.part === 'interest' ? INTEREST_SCALE : PERSONALITY_SCALE);

/**
 * 一題對命盤這句話的立場：support 支持、against 相反、neutral 選中間（沒表態）、unknown 沒有答案。
 * dir：命盤說的是這一項「高」（hi）還是「低」（lo）
 */
export function stanceOf(q, a, dir) {
  if (!isAnswer(a)) return 'unknown';
  const v = itemValue(q, a);
  if (v === 3) return 'neutral';
  return (v >= 4) === (dir === 'hi') ? 'support' : 'against';
}

/** 五大性格的反向題前後矛盾：同一項的正向題和反向題都「像我」或都「不像我」 */
export function contradictionsOf(k, t, answers) {
  if (k !== 'b5') return [];
  const idx = itemsOf(k, t).filter((i) => isAnswer(answers[i]));
  const pos = idx.filter((i) => !QUESTIONS[i].r);
  const neg = idx.filter((i) => QUESTIONS[i].r);
  const out = [];
  for (const i of pos) for (const j of neg) if ((answers[i] >= 4 && answers[j] >= 4) || (answers[i] <= 2 && answers[j] <= 2)) out.push([i, j]);
  return out;
}

const nameOf = (k, t) => (k === 'b5' ? BIG5[t].name : RIASEC[t].name);

/**
 * 一個特質和測驗逐題對照
 * @param tag 特質代碼（TAGS）；quiz：測驗結果（有 answers 才看得到每一題）
 * @returns {{tag, label, verdict, detail, checks:object[], status:'clear'|'vague'|'mixed'|'unknown'|'na', advice:string}}
 *   advice 一行一項（每一項的判斷＋最後一行結論）；checks 的每一項有 status（same／opposite／middle／vague／mixed／unknown）和 note
 */
export function tagAudit(tag, quiz) {
  const v = verdictOf(tag, quiz);
  const checks = TAG_CHECKS[tag];
  if (!checks || !quiz) return { tag, label: TAGS[tag].label, verdict: 'na', detail: v.detail, checks: [], status: 'na', advice: '測驗量不到這一項（財運、桃花、獨立自主不是性格測驗量得到的）。' };
  const answers = Array.isArray(quiz.answers) ? quiz.answers : [];
  const rows = checks.map((c) => {
    const items = itemsOf(c.k, c.t).map((i) => {
      const q = QUESTIONS[i];
      const a = answers[i];
      return { i, no: i + 1, text: questionText(q), answer: isAnswer(a) ? a : null, answerLabel: isAnswer(a) ? scaleOf(q)[a - 1] : '', stance: stanceOf(q, a, c.dir), reverse: q.part === 'personality' && q.r };
    });
    const known = items.filter((x) => x.answer !== null);
    return {
      k: c.k, t: c.t, dir: c.dir, name: nameOf(c.k, c.t), score: c.k === 'b5' ? quiz.big5[c.t] : quiz.riasec[c.t], items,
      known: known.length === items.length, answered: known.length,
      neutral: known.filter((x) => x.stance === 'neutral').length,
      contradictions: contradictionsOf(c.k, c.t, answers).map(([i, j]) => [i + 1, j + 1]),
    };
  });
  // 每一項各自判斷：同一個特質常常一項很明確、另一項前後矛盾（例如企業型都說不喜歡、外向性的正反題卻都選像我），
  // 只講其中一種會誤導——不像的主因可能是明確的那一項
  for (const r of rows) {
    if (!r.known) {
      r.status = 'unknown';
      r.note = `${r.name}：還有 ${r.items.length - r.answered} 題沒有答案（舊版只存分數），答完這一項就照新的答案重算。`;
    } else if (r.contradictions.length) {
      r.status = 'mixed';
      // 列成「第 37、47 題和第 42、52 題」：一對一對列，四題就有四對，太長
      const pos = [...new Set(r.contradictions.map(([a]) => a))];
      const neg = [...new Set(r.contradictions.map(([, b]) => b))];
      r.note = `${r.name}：第 ${pos.join('、')} 題和第 ${neg.join('、')} 題意思相反（後面是反向題），卻都選「像我」或都選「不像我」，分數被拉到中間。多半是沒注意到反向的說法，重看這幾題。`;
    } else if (r.neutral * 2 >= r.items.length) {
      r.status = 'vague';
      r.note = `${r.name} ${r.score}：${r.items.length} 題裡有 ${r.neutral} 題選中間，測驗沒有表態——不是不準，是還沒想清楚。有明確感覺的題目再改。`;
    } else {
      const same = r.dir === 'hi' ? r.score >= 60 : r.score <= 40;
      const opposite = r.dir === 'hi' ? r.score <= 40 : r.score >= 60;
      r.status = same ? 'same' : opposite ? 'opposite' : 'middle';
      r.note = same ? `${r.name} ${r.score}：和命盤說的一樣。`
        : opposite ? `${r.name} ${r.score}：答案很一致地說不是這樣（${r.items.filter((x) => x.stance === 'against').length} 題和命盤相反）。`
          : `${r.name} ${r.score}：在中間，兩種情況都有。`;
    }
  }
  const has = (st) => rows.some((r) => r.status === st);
  const status = has('unknown') ? 'unknown' : has('mixed') ? 'mixed' : has('vague') ? 'vague' : 'clear';
  let conclusion;
  if (status === 'unknown') conclusion = '結論：先把還沒答的題目答完，才看得出是測驗還是命盤不準。';
  else if (status === 'mixed' || status === 'vague') {
    conclusion = has('opposite')
      ? '結論：明確的那一項已經說不是這樣；標出來的題目想清楚、改好之後，再看是不是真的不像。'
      : `結論：先把標出來的題目想清楚、改好；現在的「${v.verdict === 'miss' ? '不像' : '一半一半'}」有一部分是作答造成的，不一定是命盤不準。`;
  } else if (v.verdict === 'miss') conclusion = '結論：不是測驗不準，是命盤這一句沒說中，不用硬套。覺得哪一題答錯了，直接改那一題。';
  else if (v.verdict === 'hit') conclusion = '結論：測驗和命盤說的一樣。';
  else conclusion = '結論：測驗在中間，命盤這一句只說中一部分。';
  const advice = [...rows.map((r) => r.note), conclusion].join('\n');
  return { tag, label: TAGS[tag].label, verdict: v.verdict, detail: v.detail, avg: v.avg, checks: rows, status, advice };
}

/**
 * 命盤說的特質裡，哪些和測驗不一樣（不像）或一半一半，每個特質列出是哪幾個系統說的。
 * @param said buildReading 的 said；skip：不拿來比的來源（時辰是用測驗推的，上升、紫微命宮本來就會像）
 */
export function quizDiffs(said, quiz, { skip = () => false } = {}) {
  if (!quiz || !Array.isArray(said)) return { miss: [], half: [] };
  const by = new Map();
  for (const x of said) {
    if (skip(x)) continue;
    for (const tag of x.tags) {
      if (!TAG_CHECKS[tag]) continue;
      if (!by.has(tag)) by.set(tag, []);
      by.get(tag).push(x.source);
    }
  }
  const out = { miss: [], half: [] };
  for (const [tag, sources] of by) {
    const a = tagAudit(tag, quiz);
    if (a.verdict === 'miss') out.miss.push({ ...a, sources });
    else if (a.verdict === 'half') out.half.push({ ...a, sources });
  }
  const order = Object.keys(TAGS);
  for (const k of ['miss', 'half']) out[k].sort((x, y) => order.indexOf(x.tag) - order.indexOf(y.tag));
  return out;
}
