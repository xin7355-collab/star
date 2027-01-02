// 「整本報告」（綜合解讀的 PDF）要寫什麼：封面、一頁看完、未來 10 年、每件事一章、命盤、依據與限制。純函式，可在 Node 測試。
// 排版在 ui/report-pdf.js，存成 PDF 在 core/pdf.js。
//
// 只整理、不另外判斷：一頁看完、10 年表和命盤跟「一張圖看完」是同一份資料（overview.js）；每一章拿人生專題、工作頁、
// 綜合解讀已經寫好的斷語、結論和做法，報告和頁面才是同一個答案。
//
// 報告離開 App 以後只剩紙上這些字，所以和頁面有三個地方不一樣：
// ・「為什麼」不印（術語都在那裡），最後一頁寫明在 App 的哪裡看；
// ・指到別頁的句子（「看「開運佈置」的個人吉方」）點不到，拿掉；
// ・前面講過的「怎麼做」不再印第二次：頁面上收在摺疊裡，重複也看不出來，攤開印在一起就很明顯。

import { lifeAt, withTot } from './age.js';
import { topicBasis, workBasis } from './master-basis.js';
import { buildOverview, nameIn } from './overview.js';
import { callOf } from './you-name.js';
import { basisText } from './sources.js';
import { buildTopic } from './topics.js';
import { mainSunSign, SIGNS } from './zodiac.js';

// 哪些章、照什麼順序：大人先看工作和錢，孩子先看讀書（賺錢是長大以後的事，放最後並寫明），長輩先看健康。
// 孩子的感情、置產從 18 歲起才排，離現在太遠，不印
// 學齡前再排一次：先看身體和作息，不叫「讀書」
const CHAPTERS = withTot({
  tot: [['self', '個性'], ['health', '健康'], ['helpers', '貴人'], ['study', '學習'], ['work', '將來的工作'], ['money', '長大後的財運']],
  work: [['self', '個性與功課'], ['work', '工作'], ['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['home', '置產'], ['study', '考試與進修'], ['health', '健康']],
  young: [['self', '個性'], ['study', '讀書'], ['helpers', '貴人'], ['health', '健康'], ['work', '將來的工作'], ['money', '長大後的財運']],
  old: [['self', '個性'], ['health', '健康'], ['money', '財運'], ['love', '感情'], ['helpers', '貴人'], ['home', '居家'], ['study', '學習'], ['work', '適合做的事']],
});

// 指到 App 別頁的小句：「看「開運佈置」的個人吉方和財位」「用「運勢 → 挑日子」挑順的」「從「綜合推薦」挑一兩個，加到想做的工作」
// 「再讓小寶自己來做這份測驗」。寫法就這幾種，tests/report.test.js 拿找功能的清單（find-index.js）逐句核對沒有漏
const POINTER = /看「|用「運勢|「綜合推薦」|這份測驗/;
/** 拿掉指到別頁的小句；整段都是就回空字串 */
function onPaper(text) {
  const parts = String(text || '').match(/[^；。]+[；。]?/g) || [];
  if (!parts.some((s) => POINTER.test(s))) return text || '';
  return parts.filter((s) => !POINTER.test(s)).join('').replace(/；$/, '。');
}

/** 比對有沒有講過：只比字，不比標點（同一句有的寫「道謝：貴人…」，有的寫「道謝，貴人…」） */
const letters = (s) => String(s || '').replace(/[^\p{L}\p{N}]/gu, '');
/** 整本裡已經印出來的字；add 回傳這一句要不要印（財運和置產都會講「把錢慢慢換成看得到的資產」） */
function printed() {
  const seen = [];
  return {
    add(text) {
      const t = letters(text);
      if (!t || seen.some((s) => s.includes(t))) return false;
      seen.push(t);
      return true;
    },
  };
}

/**
 * 老師解盤格式（斷語、重點、怎麼做、叮嚀）→ 一章。
 * 斷語已經講過的那一點（inVerdict）只留「怎麼做」，接在斷語下面；前面講過的「怎麼做」、步驟不再列一次（said）
 */
function chapterOf(m, said, { lead = '', points = m.points } = {}) {
  [m.verdict, lead, m.closing].forEach(said.add);
  const todo = points.filter((x) => x.inVerdict).map((x) => onPaper(x.so)).filter(said.add);
  const cards = points.filter((x) => !x.inVerdict).map((x) => {
    const so = onPaper(x.so);
    return { tone: x.tone, claim: x.claim, so: said.add(so) ? so : '' };
  });
  const steps = (m.remedies || []).map((r) => ({ title: r.title, steps: r.steps.map(onPaper).filter(said.add) })).filter((r) => r.steps.length);
  const small = [...(m.remedies || []).map((r) => r.note), ...(m.notes || [])].filter(Boolean);
  return {
    badge: m.badge || '',
    lead,
    verdict: m.verdict,
    todo,
    points: cards,
    steps,
    // 健康的「不能取代醫療」步驟裡已經有一條，小字不再寫一次
    notes: small.filter((t) => !(t.includes('不能取代醫療') && steps.some((r) => r.steps.some((s) => s.includes('不能取代醫療'))))),
    closing: m.closing || '',
  };
}

/** 個性：每個核心特質的長處、怎麼發揮、要防的、怎麼改（synthesis.js 的 detail） */
function selfChapter(syn) {
  const { traits, pull } = syn.detail;
  return {
    badge: '',
    lead: '',
    verdict: syn.verdict,
    todo: [],
    traits,
    pull,
    points: [],
    steps: [],
    notes: [],
    closing: '',
  };
}

// 長輩那一頁是「適合做的事」，不叫工作（第三十一輪起的講法）
const JOBS_TITLE = withTot({ work: '具體的工作', young: '將來可以做的工作', old: '可以做的事' });
// 封面、10 年、命盤、依據各附一句怎麼看。
// decade：整體是「守」的年份常常同時有旺的事（150 位隨機生日有六成，見 overview.js 的 TABLE_NOTE），不先講，同一列就像兩個答案打架；
// 「留意」比後面各章點名的年份多（多出來的是太歲和神煞），也要講明哪些最要緊
const NOTES = {
  cover: '先看第 2 頁；每一章的第一段就是結論。年份後面的括號是那一年的歲數。',
  decade: '先看那一年是順還是守：守的年份只推「機會」寫的那幾件，其他先放著。後面每一章只點名最要緊的幾年，這裡多列的「留意」是一般的提醒。',
  chart: '看不懂沒關係，前面每一章就是照這張盤寫的。',
  basis: '這份報告只印結論和做法。每一點為什麼這樣說，在 App 的「命盤」按「看完整解讀」。僅供娛樂參考：身體不舒服先看醫生，投資、合約問專業的人。',
};

/**
 * 工作：天賦、適合的工作方式、行業、具體的工作（work-fit.js），再加老師總評（jobs.js 的 careerMaster）裡的建議路線和什麼時候動。
 * 總評其他幾點是帶人看頁面上的選項和分數（「到「綜合推薦」看每一個的原因和收入」），不印
 */
function workChapter({ fit, total, promo }, said, life) {
  const pick = (kind) => total.points.filter((x) => x.kind === kind).map((x) => ({ ...x, inVerdict: false }));
  const path = pick('path').length ? total.remedies : [];
  return {
    ...chapterOf({ ...fit, remedies: [...path, ...fit.remedies], closing: '' }, said, { points: [...fit.points.filter((x) => !x.kind), ...pick('when')] }),
    jobs: { title: JOBS_TITLE[life], list: fit.picks },
    promo,
  };
}

/** 每一章用到的流派、出處、換年和限制合成一份（最後一頁） */
function basisOf(list, opts) {
  const all = (k) => [...new Set(list.flatMap((b) => b[k] || []))];
  return basisText({ schools: all('schools'), cites: all('cites'), dates: all('dates'), limits: all('limits') }, opts);
}

/**
 * @param {object} o 前面幾項和 overview.js 的 buildOverview 一樣
 * @param {(name:string)=>{fit:object, total:object, promo:string, systems:string[]}|null} o.workOf 用這個名字講的工作
 *   （views/career-of.js 的 workOf）：fit「適合什麼工作」、total 老師總評、promo 升官年那一句、systems 天賦是哪幾家看出來的；
 *   null：沒有一家看得出天賦，不印那一章
 * @param {boolean} [o.anon] 匿名：照「你」重寫一份，封面不寫生日、不附命盤那一頁
 * @returns {object|null} ui/report-pdf.js 排版用的資料；排不出八字回傳 null
 */
export function buildReport({ p, input, opts, prof, C, synOf, workOf, anon = false }) {
  const glance = buildOverview({ p, input, opts, prof, C, synOf, anon });
  if (!glance) return null;
  const { today } = opts;
  const life = lifeAt(input.date.y, today.y);
  const who = callOf(p, life, anon);
  const syn = synOf(who);
  const work = workOf(who);
  // 貴人的瑪雅那一點只寫「這種個性的人最能補○○」，是哪一種個性寫在「為什麼」裡，報告沒有印，看不懂
  const T = { ...C, mayaAnalog: null };
  const list = CHAPTERS[life].filter(([id]) => id !== 'work' || work);
  const cards = Object.fromEntries(list.filter(([id]) => id !== 'self' && id !== 'work').map(([id]) => [id, buildTopic(id, T, { name: who })]));
  const said = printed();
  const chapters = list.map(([id, title]) => ({
    id,
    title,
    ...(id === 'self' ? selfChapter(syn) : id === 'work' ? workChapter(work, said, life) : chapterOf(cards[id], said, { lead: cards[id].lead })),
  }));
  const gan = [prof.bazi.pillars[2].gan, prof.bazi.pillars[0].gan];
  const noHour = !input.time;
  const ziwei = prof.ziwei ? opts.ziweiSchool : null;
  return {
    ...glance,
    ...nameIn({
      title: anon ? '命盤報告' : `${p.name}的命盤報告`,
      name: anon ? '' : p.name,
      chapters,
    }, who),
    say: NOTES,
    systems: syn.systems,
    // 封面和章首的底色跟著太陽星座的元素（那天剛好換座、沒填時間：取那一天佔比較久的那一座）
    element: SIGNS[mainSunSign(prof.natal)].element,
    today: `${today.y} 年 ${today.m} 月 ${today.d} 日`,
    basis: basisOf([
      syn.basis,
      ...(work ? [workBasis(work.fit, { systems: work.systems, ziwei: opts.ziweiSchool, quiz: !!p.quiz, noHour })] : []),
      ...Object.values(cards).map((m) => topicBasis(m, { ziwei, quiz: !!p.quiz, gan, noHour })),
    ], opts),
  };
}
