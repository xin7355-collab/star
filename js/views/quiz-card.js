// 興趣與性格測驗的卡片（工作與未來方向裡）：還沒做 → 說明＋開始；作答中 → 一題一頁、可以上一題、隨時停；做完 → 結果。
// 一題一頁：56 題排成一長串，手機上會漏答、找不到做到哪；作答進度存在這支手機，關掉 App 再回來可以接著做。
// 做完自動存進名單（分數和每一題的答案）：做了 5 分鐘的測驗，因為忘了按儲存而不見，最傷。
// 結果下面可以逐題看、逐題改（使用者要求：測驗和命盤不一樣時，想知道是哪一題、直接改那一題）。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { load, save, remove } from '../ui/storage.js';
import {
  QUESTIONS, INTEREST_SCALE, PERSONALITY_SCALE, RIASEC, RIASEC_ORDER, BIG5, BIG5_ORDER, INTEREST_ITEMS,
  scoreQuiz, hollandCode, big5Level, eiOf, mbtiOf,
} from '../core/quiz.js';
import { allAnswers, saveAnswer } from './quiz-edit.js';
import { QUIZ_AGE, ADULT, OLD_AGE } from '../core/age.js';
// 60 歲以上的六型環境、五大性格後半句、E／I
import { RIASEC_OLD, BIG5_OLD, EI_OLD } from '../core/quiz-life.js';

const DRAFT_KEY = 'quiz-draft';
const isAnswer = (a) => Number.isInteger(a) && a >= 1 && a <= 5;
// 「逐題看、改答案」打開了沒：改一題就存檔、整頁重畫，不記的話改一題就收起來
let editOpen = false;
// 分數和逐項說明打開了沒：剛做完測驗那一次直接打開，之後再打開 App 先收著（V2 U7：做完測驗的人這張卡有 2.6 屏，
// 天天來看的是老師總評，不是同一份分數）
let detailOpen = false;
const isoDate = (t) => `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;

/**
 * @param {{p:object, who:string, ctx:object, today:{y:number,m:number,d:number}, age?:number|null, young?:boolean|null, tot?:boolean, old?:boolean|null, pendingCareer?:()=>object|null, focus?:(id:string)=>void}} o
 *   age：今天的實歲。未滿 12 歲（QUIZ_AGE）不給開始測驗，改講怎麼觀察；以前做過的結果照常顯示（2026-12-17）
 *   young、old：工作頁傳今年的年紀段（age.js 的 lifeAt，和老師總評、時間軸同一條線）；沒傳才看 age。
 *   tot：學齡前（未滿 6 歲），「現在先觀察」換成玩具、圖畫書、出門走走（閱讀、自然觀察對 1 歲的孩子說不通）
 *   第三十三輪以前這張卡看今天的實歲：今年滿 60、生日還沒到的人，整頁照長輩講，這張卡還寫「綜合推薦用的是上面的分數」（長輩的工作頁沒有綜合推薦）
 *   pendingCareer：工作表單有沒存的變更就回傳它（存測驗會讓整頁重畫，一起存才不會把剛選的工作洗掉）
 *   focus：存檔整頁重畫後捲回這個區塊
 */
export function quizCard({ p, who, ctx, today, age = null, young: kid = null, tot = false, old: elder = null, pendingCareer = () => null, focus = () => {} }) {
  const later = Number.isInteger(age) && age < QUIZ_AGE;
  const young = kid ?? (Number.isInteger(age) && age < ADULT);
  // 60 歲以上（第三十一輪）：工作頁不列綜合推薦，結果拿去和命盤的天賦對照；E／I 講想找點事做時挑什麼樣的事
  const old = elder ?? (!young && Number.isInteger(age) && age >= OLD_AGE);
  const body = h('div', { class: 'quiz-body' });
  const card = h('section', { class: 'card', id: 'quiz-card' },
    cardHead(h, 'sparkle', `${who}的興趣與性格`, '測驗：職業興趣（何倫六型）＋五大性格'), body);
  // 作答進度：只收同一個人的、合法的答案
  const draft = load(DRAFT_KEY, null);
  let answers = draft && draft.id === p.id && Array.isArray(draft.answers) ? draft.answers.slice(0, QUESTIONS.length) : [];
  if (!answers.every(isAnswer)) answers = [];

  const keep = () => save(DRAFT_KEY, { id: p.id, answers });

  function intro() {
    const resume = answers.length > 0 && answers.length < QUESTIONS.length;
    fill(body,
      h('p', { text: '兩個部分、共 56 題，大約 6 分鐘：' }),
      h('ol', { class: 'plan' },
        h('li', { text: `職業興趣 ${INTEREST_ITEMS.length} 題：喜不喜歡這些活動 → 何倫六型（實作、研究、藝術、社會、企業、事務）。` }),
        h('li', { text: '性格 20 題：像不像你 → 五大性格（外向、親和、盡責、情緒穩定、開放）。' })),
      // 看別人：題目問的是本人平常的樣子，別人代答量到的是代答的人的印象
      p.self ? null : h('p', { class: 'small', text: `請${who}自己作答：題目問的是${who}平常的樣子，別人代答，量到的是代答的人的印象。` }),
      h('p', { class: 'muted small', text: '照「平常的你」直覺回答，沒有對錯。做到一半可以停，下次接著做。' }),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary', text: resume ? `繼續作答（第 ${answers.length + 1} 題）` : '開始測驗', onclick: () => ask(resume ? answers.length : 0) }),
        resume ? h('button', { type: 'button', class: 'btn ghost', text: '重新開始', onclick: () => { answers = []; keep(); ask(0); } }) : null),
      note());
  }

  // 未滿 12 歲：題目是給國中以上的人自己作答的（「處理公文、表單和行政事務」「在聚會裡，我常是炒熱氣氛的人」），
  // 不給開始測驗，改講現在怎麼觀察。2026-12-17 用虛構的小寶（6 歲）重現：六歲小孩也有「開始測驗」、要照「平常的你」回答
  function notYet() {
    fill(body,
      h('p', { text: `這份測驗的題目是給國中以上的人自己作答的（例如「處理公文、表單和行政事務」「在聚會裡，我常是炒熱氣氛的人」）；${who}還不到 ${QUIZ_AGE} 歲，題目不合用，大人代答量到的是大人的印象。` }),
      h('p', { text: '現在先觀察：' }),
      h('ul', { class: 'reasons' },
        h('li', { class: 'tone-good', text: tot ? '玩的、看的多換幾種：積木、塗鴉、唱歌、圖畫書、出門走走，輪著來。' : '多接觸不同的活動：運動、畫畫、音樂、積木、閱讀、自然觀察，各試一段時間。' }),
        h('li', { class: 'tone-good', text: `記下${who}${tot ? '玩得最久、會自己回頭找的是哪一樣' : '做得最起勁、會主動一做再做的是哪一類'}，那就是興趣的線索。` }),
        h('li', { class: 'tone-good', text: '不急著定方向：這個年紀興趣常常換，多試是好事。' })),
      h('p', { class: 'muted small', text: `${QUIZ_AGE} 歲（上國中）以後，這裡會出現「開始測驗」，再讓${who}自己作答。` }),
      note());
  }

  function ask(i) {
    const q = QUESTIONS[i];
    const scale = q.part === 'interest' ? INTEREST_SCALE : PERSONALITY_SCALE;
    const done = Math.round((i / QUESTIONS.length) * 100);
    const qText = q.part === 'interest' ? `你喜不喜歡：${q.text}？` : `${q.text}。`;
    fill(body,
      h('p', { class: 'quiz-progress muted fine', text: `第 ${i + 1}／${QUESTIONS.length} 題・${q.part === 'interest' ? '職業興趣' : '性格'}` }),
      h('div', { class: 'quiz-track', role: 'progressbar', 'aria-label': '作答進度', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(done) },
        h('div', { class: 'quiz-fill', style: { width: `${done}%` } })),
      h('h3', { class: 'quiz-q', id: `quiz-q-${i}`, text: qText }),
      h('div', { class: 'quiz-options', role: 'group', 'aria-labelledby': `quiz-q-${i}` },
        scale.map((label, k) => h('button', {
          type: 'button', class: 'btn quiz-opt', 'aria-pressed': answers[i] === k + 1 ? 'true' : 'false', text: label,
          onclick: () => answer(i, k + 1),
        }))),
      h('div', { class: 'actions' },
        i > 0 ? h('button', { type: 'button', class: 'btn small ghost', text: '上一題', onclick: () => ask(i - 1) }) : null,
        h('button', { type: 'button', class: 'btn small ghost', text: '先停在這裡', onclick: intro })));
    // 換題後把焦點放在題目上：讀螢幕的人知道換題了，手機上也會捲到題目
    const head = body.querySelector('.quiz-q');
    head.setAttribute('tabindex', '-1');
    head.focus({ preventScroll: false });
  }

  function answer(i, v) {
    answers[i] = v;
    keep();
    if (i + 1 < QUESTIONS.length && answers.length <= i + 1) return ask(i + 1);
    // 回頭改答案後，跳到第一題還沒答的；全部答完就算分
    const next = answers.findIndex((a) => !isAnswer(a));
    if (next >= 0) return ask(next);
    if (answers.length < QUESTIONS.length) return ask(answers.length);
    finish();
  }

  function finish() {
    const result = scoreQuiz(answers, isoDate(today));
    if (!result) return ask(0);
    remove(DRAFT_KEY);
    answers = [];
    detailOpen = true;
    showResult(result);
    const career = pendingCareer();
    const res = ctx.savePerson({ ...p, quiz: result, ...(career ? { career } : {}) });
    if (!res.ok) return ctx.toast(res.error);
    // 整頁重畫時頁面會先變短，iPhone 上捲動位置被夾到頁首（2026-12-22 WebKit 量到結果在 2,488px 以下）：畫完帶到結果
    focus('quiz-card');
    ctx.toast(career ? '測驗結果和工作的選擇都存在這支手機了' : '測驗結果已存在這支手機');
  }

  // 六型的說明：長輩換「適合的環境、例如」（維修現場、工廠、技術員這類寫的是職場；第三十四輪）
  const riasecText = (t) => {
    const x = RIASEC[t];
    const o = old ? RIASEC_OLD[t] : null;
    return o ? `${o.desc || x.desc}適合的環境：${o.env}。例如：${o.ex}。` : `${x.desc}適合的環境：${x.env}。例如：${x.jobs}。`;
  };

  // 收著時看得到的一句性格：哪幾項明顯偏高、偏低。外向性由 E／I 講，不重複列
  function traitLine(r) {
    const at = (lv) => BIG5_ORDER.filter((t) => t !== 'E' && big5Level(r.big5[t]) === lv).map((t) => BIG5[t].name).join('、');
    const parts = [[at('high'), '偏高'], [at('low'), '偏低']].filter(([names]) => names).map((x) => x.join(''));
    return `性格：${eiOf(r).label}；${parts.length ? parts.join('、') : '其他四項都在中間'}。`;
  }

  function showResult(r) {
    const code = hollandCode(r);
    const top = RIASEC_ORDER.map((t) => ({ t, n: r.riasec[t] })).sort((a, b) => b.n - a.n);
    fill(body,
      h('p', { class: 'master-verdict' },
        code ? `興趣代碼 ${code}：${code.split('').map((t) => RIASEC[t].name).join('、')}。`
          : young ? '六種興趣都不算特別高：這個年紀興趣還在成形，多接觸不同的活動，過一兩年再做一次比比看。'
            : old ? '六種興趣都不算特別高：代表還在摸索，或對這些活動本身的興趣普通，那就挑做得順手、身體負擔小的事。'
              : `六種興趣都不算特別高：代表還在摸索，或對「工作」本身的興趣普通，那就更要看收入、穩定、生活平衡哪個對${who}重要。`,
        r.at ? h('small', { class: 'muted', text: `（${r.at} 測）` }) : null),
      h('p', { text: traitLine(r) }),
      h('details', { class: 'more', id: 'quiz-detail', open: detailOpen, ontoggle: (e) => { detailOpen = e.target.open; } },
        h('summary', { text: '看六型和五大性格的分數、說明' }),
        h('h3', { text: '職業興趣（何倫六型）' }),
        h('div', { class: 'quiz-bars' }, top.map(({ t, n }) => bar(`${RIASEC[t].name} ${t}`, n))),
        code ? h('ul', { class: 'reasons' }, code.split('').map((t) => h('li', { class: 'tone-good' },
          h('b', { text: `${RIASEC[t].name}：` }), h('span', { text: riasecText(t) })))) : null,
        h('h3', { text: '五大性格' }),
        h('div', { class: 'quiz-bars' }, BIG5_ORDER.map((t) => bar(BIG5[t].name, r.big5[t]))),
        h('ul', { class: 'reasons' }, BIG5_ORDER.map((t) => {
          const lv = big5Level(r.big5[t]);
          const x = BIG5[t];
          // 後半句：大人講工作，長輩講平常做的事（前半句是個性本身，照原句）
          const tail = (k) => (old ? BIG5_OLD[t][k] : x[k === 'high' ? 'workHigh' : 'workLow']);
          const text = lv === 'high' ? `${x.high}${tail('high')}` : lv === 'low' ? `${x.low}${tail('low')}` : `${x.name}在中間：兩種情況都應付得來，看環境調整。`;
          return h('li', { class: lv === 'mid' ? 'tone-info' : 'tone-good' }, h('b', { text: `${x.name}${lv === 'high' ? '偏高' : lv === 'low' ? '偏低' : '中等'}：` }), h('span', { text }));
        })),
        eiBlock(r),
        h('p', { class: 'hint', text: old ? `這份結果會拿去和命盤說的天賦對照（看「${who}適合做什麼（深入說明）」），選了想做的工作也會比興趣相不相符；不混進命理的天賦投票。`
          : '這份結果會用在「綜合推薦」：每個工作各比一次興趣相符（例如業務看企業型）和性格相符（例如業務看外向、行政看盡責），不混進命理的天賦投票。' })),
      h('div', { class: 'actions' },
        // 綜合解讀的「說中與不像」：各系統說的個性和這份結果逐句對照
        h('button', { type: 'button', class: 'btn small', text: '看各系統說中幾句', onclick: () => ctx.go('destiny', { tool: 'reading', focus: 'trait-check' }) }),
        later ? null : h('button', { type: 'button', class: 'btn small ghost', text: '重新測驗', onclick: () => { answers = []; keep(); ask(0); } })),
      later ? h('p', { class: 'hint', text: `這份是 ${QUIZ_AGE} 歲以前做的：題目給國中以上的人作答，結果只當參考；上國中以後，讓${who}自己重新做一次。` }) : null,
      editBlock(r),
      note());
  }

  // 逐題看、改答案：改一題就照新的答案重算、存起來（舊版結果沒存答案的題目顯示「還沒答」，答完那一項就照答案重算）
  function editBlock(r) {
    const missing = Array.isArray(r.answers) ? r.answers.filter((a) => !isAnswer(a)).length : QUESTIONS.length;
    return h('details', { class: 'more', id: 'quiz-edit', open: editOpen, ontoggle: (e) => { editOpen = e.target.open; } },
      h('summary', { text: '逐題看、改答案' }),
      missing ? h('p', { class: 'hint', text: `這份結果有 ${missing} 題沒有存答案（舊版只存分數）：每一項的題目都答完，那一項就會照新的答案重算。` }) : null,
      h('p', { class: 'small', text: '選中間（普通、一半一半）的題目越多，那一項的分數越接近 50、越看不出傾向；反向題（例如「我話不多」）要注意別看反了。' }),
      allAnswers(r, (i, v) => {
        editOpen = true;
        focus('quiz-edit');
        const career = pendingCareer();
        const res = saveAnswer(ctx, p, i, v, career ? { career } : {});
        if (!res.ok) return ctx.toast(res.error);
        ctx.toast(`第 ${i + 1} 題已改，分數重算好了`);
      }));
  }

  // E 人／I 人：使用者問「E 人 I 人有用嗎」。有用的部分是外向性（五大性格的一項），拿來挑工作型態；
  // 類 MBTI 四個字母只當參考，中間的分數寫 X，不硬分兩類
  function eiBlock(r) {
    const ei = eiOf(r);
    return [
      h('h3', { text: 'E 人還是 I 人' }),
      h('p', {}, h('b', { text: ei.label }), h('span', { text: `，外向性 ${ei.n}。` }),
        h('span', { text: old ? EI_OLD[ei.code] || EI_OLD.X : ei.code === 'E' ? '和人互動最有精神：對外窗口、業務、帶團隊比較順。' : ei.code === 'I' ? '獨處、專心做事最有精神：專業技術、幕後、研究型的位置比較順；要常和人互動的工作也做得來，記得排獨處充電的時間。' : '和人互動、獨立作業都應付得來，看工作內容調整就好。' })),
      h('details', { class: 'more' }, h('summary', { text: 'E／I 有用嗎？類 MBTI 是什麼' }),
        h('p', { class: 'small', text: 'E／I 就是五大性格的「外向性」。研究上，外向性和業務、管理這類常和人打交道的工作表現有關；但對大多數工作，影響最大的是盡責性。所以它適合拿來挑工作型態，不決定一個人能不能做。' }),
        h('p', { class: 'small', text: `換算成類 MBTI：${mbtiOf(r)}（E/I 看外向性、N/S 看開放性、F/T 看親和性、J/P 看盡責性；X 是分數在中間，不硬分）。` }),
        h('p', { class: 'small', text: `這不是正式的 MBTI 測驗。MBTI 把每個向度硬分成兩類，分數在中間的人重測很容易換類型，所以本 App 不用四個字母${old ? '下判斷，對照用的是上面的分數。' : '推薦工作，綜合推薦用的是上面的分數。'}` })),
    ];
  }

  const bar = (label, n) => h('div', { class: 'quiz-row' },
    h('span', { class: 'quiz-label', text: label }),
    h('div', { class: 'bar-track', role: 'img', 'aria-label': `${label} ${n} 分` }, h('div', { class: 'bar-fill', style: { width: `${Math.max(3, n)}%` } })),
    h('b', { class: 'quiz-num', text: String(n) }));

  const note = () => h('details', { class: 'more' }, h('summary', { text: '這個測驗怎麼來的' }),
    h('p', { class: 'small', text: '職業興趣：題目是本 App 依何倫（Holland）職業興趣理論寫的簡易版，沒有經過正式常模驗證，結果請當自我了解的參考。常見的正式量表（例如 O*NET）授權不允許翻譯改作，所以沒有使用。' }),
    h('p', { class: 'small', text: '性格：五大性格用 Mini-IPIP 的 20 題（Donnellan 等人，2006；國際性格題庫 IPIP 的公開題目），中文由本 App 翻譯。' }),
    h('p', { class: 'small', text: '測驗不是診斷，也不決定能做什麼；分數和每一題的答案都只存在這支手機，可以回頭逐題改。' }));

  if (p.quiz && (later || !(answers.length && answers.length < QUESTIONS.length))) showResult(p.quiz);
  else if (later) notYet();
  else intro();
  return card;
}
