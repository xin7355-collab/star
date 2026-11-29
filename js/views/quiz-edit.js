// 測驗逐題看、逐題改（使用者要求：「我要知道測驗哪裡和算出來的不一樣，要能直接改那一題」）。
// 兩個地方共用：綜合解讀的「說中與不像」（只列和命盤不一樣的特質）、測驗卡的「逐題看、改答案」（全部 56 題）。
// 改一題就存：分數照新的答案重算（rescoreQuiz），整頁重畫，由呼叫的地方記住哪個區塊打開、捲回原處。

import { h } from '../ui/dom.js';
import { QUESTIONS, BIG5, BIG5_ORDER, RIASEC, RIASEC_ORDER, rescoreQuiz, itemsOf, isAnswer } from '../core/quiz.js';
import { questionText, scaleOf } from '../core/quiz-audit.js';

const STANCE = {
  support: { text: '和命盤一樣', cls: 'tone-good' },
  against: { text: '和命盤相反', cls: 'tone-bad' },
  neutral: { text: '沒表態（選中間）', cls: 'tone-info' },
  unknown: { text: '還沒答', cls: 'muted' },
};

/** 改一題的答案並存起來（舊版結果沒有答案時，其他題維持 null，這一項答完才照答案重算） */
export function saveAnswer(ctx, p, i, v, extra = {}) {
  const answers = Array.isArray(p.quiz.answers) && p.quiz.answers.length === QUESTIONS.length ? [...p.quiz.answers] : QUESTIONS.map(() => null);
  answers[i] = v;
  return ctx.savePerson({ ...p, ...extra, quiz: rescoreQuiz(p.quiz, answers) });
}

/**
 * 一題的下拉選單：五個選項（沒答過的多一個「還沒答」）。
 * id：同一題可能同時出現在兩個特質底下（例如外向性同時看「有主見」和「人緣好」），id 帶上區塊名稱才不會重複
 */
export function answerSelect(i, a, onPick, id) {
  const q = QUESTIONS[i];
  const sel = h('select', { id, 'aria-label': `第 ${i + 1} 題：${questionText(q)}`, onchange: (e) => { const v = Number(e.target.value); if (isAnswer(v)) onPick(i, v); } },
    isAnswer(a) ? null : h('option', { value: '', text: '還沒答' }),
    scaleOf(q).map((label, k) => h('option', { value: String(k + 1), text: label })));
  sel.value = isAnswer(a) ? String(a) : '';
  return sel;
}

/**
 * 「說中與不像」裡一個和命盤不一樣的特質：測驗看哪幾項、每一題你選什麼、支持還是相反、可不可靠，每題可以直接改
 * @param audit quiz-audit tagAudit 的結果（多一個 sources）；open：要不要打開；onToggle(tag, open)；onPick(i, v, tag)
 */
export function diffItem(audit, { open = false, onToggle = () => {}, onPick, verdictLabel }) {
  // 「生命靈數 1說是」數字後面黏著字不好讀：數字結尾補一個空格
  const who = audit.sources.map((s) => s.replace('：', '').replace(/(\d)$/, '$1 ')).join('、');
  const NOTE_CLS = { same: 'tone-good', opposite: 'tone-bad', middle: 'tone-info', vague: 'tone-info', mixed: 'tone-bad', unknown: 'tone-info' };
  return h('details', { class: 'tc-diff', id: `tc-diff-${audit.tag}`, open, ontoggle: (e) => onToggle(audit.tag, e.target.open) },
    h('summary', {}, h('b', { text: `「${audit.label}」` }), h('span', { class: 'small', text: `：${who}說是；測驗${verdictLabel}（${audit.detail}）` })),
    h('ul', { class: 'reasons' }, audit.checks.map((c) => h('li', { class: NOTE_CLS[c.status], text: c.note }))),
    h('p', { class: audit.status === 'clear' ? 'gold' : 'warn', text: audit.advice.split('\n').pop() }),
    audit.checks.map((c) => h('div', { class: 'tc-check' },
      h('h4', { text: `${c.name} ${c.score} 分（命盤這句要${c.dir === 'hi' ? '高' : '低'}分才像）${c.known ? '' : `・已答 ${c.answered}／${c.items.length} 題`}` }),
      h('ol', { class: 'quiz-items' }, c.items.map((it) => {
        const contra = c.contradictions.some(([a, b]) => a === it.no || b === it.no);
        return h('li', { class: contra ? 'contra' : '' },
          h('div', { class: 'small', text: `第 ${it.no} 題${it.reverse ? '（反向題）' : ''}：${it.text}` }),
          h('div', { class: 'quiz-pick' }, answerSelect(it.i, it.answer, (i, v) => onPick(i, v, audit.tag), `qa-${audit.tag}-${it.no}`),
            h('span', { class: `small ${STANCE[it.stance].cls}`, text: contra ? '和反向題矛盾' : STANCE[it.stance].text })));
      })))));
}

/** 測驗卡的「逐題看、改答案」：56 題依項目分組（興趣六型、五大性格），中間選項標出來 */
export function allAnswers(quiz, onPick) {
  const answers = Array.isArray(quiz.answers) ? quiz.answers : [];
  const group = (title, score, idx) => h('div', { class: 'tc-check' },
    h('h4', { text: `${title} ${score} 分` }),
    h('ol', { class: 'quiz-items' }, idx.map((i) => h('li', {},
      h('div', { class: 'small', text: `第 ${i + 1} 題${QUESTIONS[i].part === 'personality' && QUESTIONS[i].r ? '（反向題）' : ''}：${questionText(QUESTIONS[i])}` }),
      h('div', { class: 'quiz-pick' }, answerSelect(i, answers[i], onPick, `qe-${i + 1}`),
        isAnswer(answers[i]) && answers[i] === 3 ? h('span', { class: 'small tone-info', text: '選中間' }) : null)))));
  return [
    ...RIASEC_ORDER.map((t) => group(`${RIASEC[t].name} ${t}`, quiz.riasec[t], itemsOf('ri', t))),
    ...BIG5_ORDER.map((t) => group(BIG5[t].name, quiz.big5[t], itemsOf('b5', t))),
  ];
}

