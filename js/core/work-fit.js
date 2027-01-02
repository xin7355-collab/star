// 適合什麼工作：深入說明（使用者：「我要針對適合什麼工作做一個深入的說明」）。
// 工作頁原本把答案拆在好幾處：老師總評只有一句天賦、最下面的「天賦」卡只列標籤、推薦又是另一張——
// 看完還是說不出「我到底適合做什麼樣的事」。這裡把同一批判斷串成一條（深入版；老師總評是摘要版）：
//   天賦前兩名（哪幾個依據指向、每天做的是什麼、本錢和要防的）→ 適合的工作方式（跟人或專心、穩定或變化、帶頭或專精）
//   → 行業（喜用五行）→ 比較吃力的工作型態 → 測驗和命盤一致或不同 → 具體工作（照天賦分）→ 一個月內確認真的適合。
// 純函式（可在 Node 測試）；只用 buildCareer、測驗、綜合推薦已經算好的結果，不另外算命。文字為本 App 撰寫，命理是參考。
// 口吻照 docs/specs/teacher-voice.md（2026-12-12）：斷語直接講這個人，不寫「幾個系統投票」「分數」這類 App 腔，
// 投票改講「…都指向這一型」（依據＝八字格局、紫微官祿宮、星座、生命靈數、血型）。
// 第二十七輪起不寫「幾個依據」：同一個系統兩處指向（官祿宮兩顆星、天頂和太陽）以前被數成兩個，寫「4 個依據」像四家同斷；
// 「幾個系統」又是 App 腔，所以只列出依據、說都指向這一型，只有一個依據時才講明。

import { NATURES, OLD_NATURE, TOT_PLAY, TOT_STORY, familyOf, sourceList } from './jobs.js';
import { RIASEC, interestFit } from './quiz.js';
import { INDUSTRY } from './career.js';
import { QUIZ_AGE, OLD_AGE } from './age.js';
import { natalSpan, withSpan } from './span.js';

/**
 * 每一型工作性質每天在做的事、需要的環境；cope：剛好是你比較吃力的那一型、又非做不可時怎麼辦。
 * idleCope：cope 講的是上班的做法（在公司爭取、下班放下）時，給沒在上班的人（待業、學生、全職照顧家庭、退休）的講法；沒有就用 cope。
 * 只寫標籤（「業務開拓型」）時，使用者想像不出那是什麼樣的一天。
 * short：兩個動作的短說法，給「工作方式」的原因和試做的提醒用（從 day 硬切會切出「練到別人取代不了：解決難題」這種半句）
 */
export const NATURE_DAY = {
  manage: { short: '定目標、做決定', day: '定目標、分配工作、做決定、為結果負責', env: '有團隊、能往上升的組織', cope: '帶人的部分找一位副手分擔，自己負責把目標和分工講清楚；先從帶 1～2 個人開始練。' },
  expert: { short: '解決難題、把技術練深', day: '把一門技術練到別人取代不了：解決難題、維修、診斷、製作', env: '重視專業、願意為技術付錢的地方', cope: '挑一個最常用到的技能先練到熟，其他的找人合作；不用每一樣都專精。' },
  create: { short: '想點子、做作品', day: '想點子、做作品、說故事，讓東西被看見', env: '作品看得到、點子有人採用的地方', cope: '用範本和參考作品起頭，不用從零發想；先求做完，再求做好。' },
  sales: { short: '見人、談條件', day: '見人、聊天、說服、談條件、追成交', env: '按業績計酬、客戶多的地方', cope: '把介紹寫成固定的稿子和流程，照著練；先從熟客、轉介紹開始，不用一開始就陌生開發。' },
  stable: { short: '照流程做事、核對細節', day: '照流程把事情做對、做完、做準', env: '制度完整、規則清楚的組織', cope: '把例行工作做成清單和提醒，固定時間一次處理完，把精神留給擅長的事。' },
  care: { short: '聽人說話、照顧人', day: '聽人說話、照顧、教、陪伴，看著別人變好', env: '服務對象明確、有人情味的地方', cope: '設好界線：上班時間全力照顧，下班把別人的情緒放下；累了要找人輪替。',
    idleCope: '設好界線：該照顧的時候全力照顧，結束後把別人的情緒放下；累了要找人輪替。' },
  research: { short: '找資料、分析', day: '找資料、分析、比較、寫報告、下判斷', env: '需要判斷、不急著要結果的地方', cope: '每次只研究一個問題、設好時間上限，查完就下決定，不追求完美的答案。' },
  free: { short: '自己找案子、自己排時間', day: '自己排時間、自己找案子、自己決定怎麼做', env: '按成果計酬、不用打卡的工作', cope: '在公司裡爭取一塊自己負責的專案，用成果換彈性；不急著辭職自己做。',
    idleCope: '先接一個小案、固定每週的工作時段，用成果累積口碑；不用一開始就全職接案。' },
  finance: { short: '算數字、管預算', day: '算數字、管預算、看報表、配置資源', env: '用數字說話的地方', cope: '用現成的試算表和記帳工具，數字的部分請專業的人幫忙檢查。' },
  mobile: { short: '跑外面、處理現場', day: '跑外面、換地方、處理現場的狀況', env: '常出差、外勤、移動的工作', cope: '外勤集中排在幾天跑完，其他時間留在固定的地方，體力和生活比較顧得到。' },
  public: { short: '面對人群、上台說明', day: '面對很多人、上台、說明、建立形象', env: '有舞台、有群眾的地方', cope: '上台前把重點寫成三句話、多排練；先從小場合、熟悉的人面前開始。' },
};

// 工作方式的三個方向：跟人（＋）或專心（－）、變化（＋）或穩定（－）、帶頭（＋）或專精（－）
const AXES = {
  manage: [1, 0, 1], expert: [-1, -0.5, -1], create: [0, 1, 0], sales: [1, 1, 0], stable: [0, -1, 0], care: [1, -0.5, 0],
  research: [-1, 0, -1], free: [-1, 1, 0], finance: [0, -1, 0], mobile: [0, 1, 0], public: [1, 0.5, 0.5],
};
const AXIS_WORDS = [
  { plus: '常跟人打交道', minus: '能專心、少被打擾', mid: '跟人互動和自己專心各一半' },
  { plus: '有變化、節奏快', minus: '穩定、規則清楚', mid: '穩定中帶一點變化' },
  { plus: '帶頭做決定', minus: '把一門專業做深', mid: '' },
];
// 測驗（五大性格）也算進工作方式：外向性看跟人或專心、開放性看變化、盡責性看穩定（分數 60 以上、40 以下才算）
const BIG5_AXIS = [['E', 0, 1], ['O', 1, 1], ['C', 1, -1]];

/**
 * 依幾個系統指向（前 4 名，同一個系統只算一次）加權算三個方向，再加上測驗；回傳每個方向的值（約 −1～1）和用到的依據。
 * 權重用 weight（血型只算半個，第二十八輪）；自己組的資料沒有這欄時用系統數
 */
export function workStyle(ranked = [], quiz = null) {
  const top = ranked.slice(0, 4);
  const wt = (n) => n.weight ?? n.count;
  const total = top.reduce((a, n) => a + wt(n), 0) || 1;
  const v = [0, 0, 0];
  for (const n of top) AXES[n.key].forEach((x, i) => { v[i] += (x * wt(n)) / total; });
  const notes = [];
  if (quiz && quiz.big5) {
    for (const [trait, axis, sign] of BIG5_AXIS) {
      const s = quiz.big5[trait];
      if (s >= 60 || s <= 40) {
        v[axis] += (s >= 60 ? 0.4 : -0.4) * sign;
        notes.push({ trait, score: s, axis });
      }
    }
  }
  return { v: v.map((x) => Math.round(x * 100) / 100), notes };
}
const wordOf = (axis, x) => (x > 0.3 ? AXIS_WORDS[axis].plus : x < -0.3 ? AXIS_WORDS[axis].minus : AXIS_WORDS[axis].mid);

/** 比較吃力的工作型態：沒有任何系統投、而且和你的工作方式最相反的那一型 */
function weakestNature(ranked, style) {
  const voted = new Set(ranked.map((n) => n.key));
  const cands = Object.keys(NATURES).filter((k) => !voted.has(k));
  if (!cands.length) return null;
  const dot = (k) => AXES[k].reduce((a, x, i) => a + x * style[i], 0);
  return cands.sort((a, b) => dot(a) - dot(b))[0];
}

const BIG5_NAME = { E: '外向性', O: '開放性', C: '盡責性' };

/**
 * @param {{career:object, quiz?:object|null, pool?:{job:object, overall:{score:number}}[], name?:string, young?:boolean, old?:boolean|null, age?:number|null}} o
 *   career：career.js buildCareer 的結果；quiz：scoreQuiz 的結果；pool：綜合推薦（多拿一些，照天賦分組用）
 *   young：看未滿 18 歲的孩子——本錢、做法、確認的方法講讀書和社團，不講面試、升遷、兼職、辭職
 *   （2026-12-15 用虛構的六歲小孩重現：「面試、談升遷時舉具體的例子講」「用週末或下班時間試做：兼職…」）
 *   old：長輩版（第三十一輪）：天賦、工作方式、測驗照算，
 *   講法換成想找點事做的人用得上的（兼差、志工、幫家裡的忙）；不列行業、不列職缺，「具體的工作」改成「適合做的事」。
 *   2026-12-18 用虛構的 78 歲姑婆重現大人版：「面試、談升遷時舉具體的例子講」「行業挑屬火、金的（能源電力、電子科技…）」
 *   「具體的工作：工業及生產工程師、資安工程師」「用週末或下班時間試做」。
 *   工作頁傳今年的年紀段（age.js 的 lifeAt，和老師總評、時間軸同一條線，第三十三輪）；沒傳才看 age 是不是 60 歲以上（age.js 的 OLD_AGE）
 *   age：今天的實歲，看要不要叫人自己做測驗（未滿 12 歲不叫）
 *   tot：學齡前（未滿 6 歲，young 也是 true）：做法換成大人陪著玩什麼，不寫社團、比賽、營隊、找人聊怎麼入行
 * @returns 老師解盤格式 { badge, split, verdict, points, why, remedies, style, weak, groups, picks } 或 null（沒有任何系統投票）；
 *   split：沒有一型兩家同斷（斷語不說天賦屬哪一型）；points 的 kind：quiz 叫人做測驗、jobs 具體的工作（整本報告換一種排法）
 */
export function workFitReport({ career, quiz = null, pool = [], name = '你', young = false, tot = false, old: elder = null, age = null, status = '' }) {
  const ranked = (career && career.ranked) || [];
  if (!ranked.length) return null;
  const W = name;
  const old = elder ?? (!young && Number.isInteger(age) && age >= OLD_AGE);
  // status：現在的工作是狀態型時的代碼（student 學生、jobless 待業中、homemaker 全職照顧家庭、retired 退休），沒在上班。
  // 這些人沒有升遷可談、沒有下班時間、沒有公司可爭取，本錢、比較吃力的做法、試做的時間換講法（第四十九輪）；
  // 沒填（''）不知道有沒有在上班，照上班族講。孩子版、長輩版本來就不講上班（下面都先看 young、old）
  const idle = !!status;
  const tops = (career.natures && career.natures.length ? career.natures : ranked).slice(0, 2);
  // 兩家以上同斷才叫天賦（票數說明寫「兩個以上系統都投的才算天賦」）。沒有一型做到時 tops 是票最多的兩型、各只有一家說到：
  // 斷語、前兩點不寫「天賦屬…」「天賦第一名」，照實講只有一家說到、先不下結論（第二十九輪：以前照樣寫「姨婆天賦屬穩定制度型＋
  // 專業技術型」，240 位虛構的人 2 位）。自己組的 ranked 沒有 count 時當作同斷
  const split = tops.every((n) => (n.count ?? 2) < 2);
  const style = workStyle(ranked, quiz);
  const words = style.v.map((x, i) => wordOf(i, x)).filter(Boolean);
  const ind = career.industries;
  const points = [];

  // 1、2. 天賦前兩名：哪幾個依據指向、每天做什麼、本錢和要防的。
  // 每個依據指向兩型，第一、二名常是同一批依據：第二名就不再把同一串來源唸一次
  const sameAsFirst = (n) => n !== tops[0] && !n.blood === !tops[0].blood && n.sources.length === tops[0].sources.length && n.sources.every((x) => tops[0].sources.includes(x));
  // 本錢怎麼用：第二名接著第一名講，不把同一個做法再講一次
  // （以前兩點都寫「面試、談升遷時舉具體的例子講」，整本報告印在一起才看出來；2026-12-28）
  const mainEdge = tot ? ({ edge, key }) => (split ? `只當參考：先陪著玩（${TOT_PLAY[key]}），玩得起勁再往這一型看` : `本錢是「${edge}」：現在多玩，將來做起來就順`)
    : split ? ({ edge: e }) => `只當參考：${young ? `社團、比賽、專題先挑用得到「${e}」的試試看` : old ? `先找一件用得到「${e}」的事做做看` : `先試做用得到「${e}」的工作`}，做得來再往這一型走`
    : ({ edge: e }) => `本錢是「${e}」：${young ? '社團、比賽、專題多挑用得到它的' : old ? '挑用得到它的事做，最順手' : `面試、${idle ? '寫履歷' : '談升遷'}時舉具體的例子講`}`;
  const alsoEdge = tot ? ({ edge, key }) => (split ? `也陪著玩玩看（${TOT_PLAY[key]}），哪一種玩得起勁就往哪一種看` : `本錢還有「${edge}」，平常陪著玩：${TOT_PLAY[key]}`)
    : split ? ({ edge: e }) => `也試試用得到「${e}」的${young ? '活動' : old ? '事' : '工作'}，哪一種順手就往哪一種走`
    : ({ edge: e }) => `本錢還有「${e}」：${young ? '兩樣都用得到的最好' : old ? '兩樣都用得到的事最順手' : '兩樣一起講更有說服力'}`;
  tops.forEach((n, i) => {
    const d = NATURE_DAY[n.key];
    // bases：幾處依據（同一個系統的會合成一條，條數不等於處數）；自己組的 ranked 沒有這欄時一條算一處。
    // 血型（n.blood）是流行文化、只算半家，不和命理的依據並列，後面講「血型也這樣說」（第二十八輪）；
    // 命理只有一個依據又有血型時寫「命理只有這一個依據」，不然「只有這一個依據…血型也這樣說」前後矛盾
    const many = (n.bases ?? n.sources.length) > 1;
    const who = sameAsFirst(n) ? '和第一名一樣，是同一批依據指向的'
      : !n.sources.length ? '只有血型這樣說（流行文化，只當參考）'
        : `${sourceList(n.sources)}，${many ? '都指向這一型' : `${n.blood ? '命理' : ''}只有這一個依據指向這一型`}${n.blood ? '，血型也這樣說' : ''}`;
    // 斷語講了天賦是哪兩型、本錢是什麼（總評），這兩點不再進三行結論（inVerdict）；完整解讀照樣列
    // 長輩：在哪裡最能發揮（「按業績計酬、客戶多的地方」這類職場）不講；要防的換長輩那一型的（OLD_NATURE）
    const trap = old ? OLD_NATURE[n.key].trap : n.trap;
    points.push({
      tone: 'good',
      inVerdict: true,
      // 只有一型同斷時那一點不叫「第一名」（後面沒有第二名；240 位虛構的人 21 位）
      claim: split ? `只有一家說到：${n.label}` : tops.length > 1 ? `天賦第${i ? '二' : '一'}名：${n.label}` : `天賦：${n.label}`,
      because: old ? `${who}。這一型擅長的是${d.day}。` : `${who}。這一型每天做的是${d.day}，在${d.env}最能發揮。`,
      so: `${i ? alsoEdge(n) : mainEdge(n)}；${tot ? '將來' : ''}要防的是${trap}。`,
    });
  });

  // 3. 工作方式
  // 原因用「那幾型每天實際在做什麼」講，不把結論的字再說一次（同一型只講一次）
  const told = new Set();
  const why3 = style.v.map((x, axis) => {
    if (Math.abs(x) <= 0.3) return '';
    const who = ranked.slice(0, 4).filter((n) => !told.has(n.key) && (x > 0 ? AXES[n.key][axis] > 0 : AXES[n.key][axis] < 0));
    who.forEach((n) => told.add(n.key));
    return who.map((n) => `${n.label}要${NATURE_DAY[n.key].short}`).join('，');
  }).filter(Boolean);
  const quizNote = style.notes.map((x) => `${BIG5_NAME[x.trait]} ${x.score}`).join('、');
  if (words.length) {
    // top：三行結論（master-pick.js 的 pickTop）一定列這一點。斷語已經講了天賦和本錢，
    // 「挑工作先問三件事」是斷語沒講、拿到職缺就用得上的做法；行業和比較吃力的由機械挑法補上（#231）
    const lean = words[2] ? `（${W}偏「${words[2]}」）` : '';
    points.push({
      top: true,
      tone: 'info',
      claim: `適合${words.slice(0, 2).join('、')}的${old ? '事' : '工作'}`,
      because: `${why3.length ? `${why3.join('；')}。` : `${W}的前幾名${old ? '' : '工作性質'}方向不一，跟人和專心、穩定和變化都做得來。`}${quizNote ? `測驗的${quizNote}，也一併參考。` : ''}`,
      so: tot ? `將來挑工作先問三件事：每天見多少人、多久換一次任務、要不要帶人${lean}；現在先看${W}玩的時候是哪一種樣子。`
        : young ? `將來挑科系、挑工作先問三件事：每天見多少人、多久換一次任務、要不要帶人${lean}；方式差太多的，名稱再對也做得累。`
        : old ? `挑事情做先問三件事：每天見多少人、多久換一件事做、要不要出面帶頭${lean}；和${W}的方式差太多的，再有意義也做得累。`
          : `挑工作先問三件事：每天見多少人、多久換一次任務、要不要帶人${lean}；和${W}的方式差太多的職位，名稱再對也做得累。`,
    });
  }

  // 4. 行業（喜用五行）：長輩不列（挑的是想做的事，不是去哪個行業上班）
  if (ind && !old) {
    points.push({
      tone: 'good',
      claim: `行業挑屬${ind.primary}、${ind.secondary}的`,
      because: ind.reason,
      // 兩個五行都舉例（只取清單前幾個時，全是第一個五行的行業）
      so: `例如${[...(INDUSTRY[ind.primary] || []).slice(0, 4), ...(INDUSTRY[ind.secondary] || []).slice(0, 3)].join('、')}；同一個職位，放在這些行業做得更順。`,
    });
  }

  // 5. 比較吃力的工作型態
  const weak = weakestNature(ranked, style.v);
  if (weak) {
    const n = NATURES[weak];
    // 和你最相反的是哪一個方向（跟人、變化、帶頭）：用那個方向的說法，不一律拿第一個
    const axis = [0, 1, 2].sort((a, b) => AXES[weak][a] * style.v[a] - AXES[weak][b] * style.v[b])[0];
    // 真的明顯相反（你在那個方向偏一邊、它在另一邊）才說「剛好相反」；你在那個方向是中間值時不硬說相反
    const opposite = Math.abs(style.v[axis]) > 0.3 && AXES[weak][axis] * style.v[axis] < 0;
    const contrast = opposite ? `和${W}偏「${wordOf(axis, style.v[axis])}」的方式剛好相反` : `也不是${W}命盤裡排得上的類型`;
    points.push({
      tone: 'bad',
      claim: `比較吃力：${n.label}的${old ? '事' : '工作'}`,
      because: `沒有一個依據指向這一型：它要的是${NATURE_DAY[weak].day}，${contrast}。做得來，但同樣的成果要多花力氣。`,
      // cope 是上班的做法（找副手、在公司爭取專案、不急著辭職）：孩子不用現在就補弱項，長輩不用勉強，沒在上班的人用 idleCope
      so: tot ? '現在不用練：先讓孩子玩喜歡的，將來真的用得上再補。'
        : young ? '現在不用勉強練：先把擅長的練強，將來真的用得上再補。' : old ? '不用勉強：這一類的事交給家人或朋友，挑擅長的做就好。'
        : `非做不可時：${(idle && NATURE_DAY[weak].idleCope) || NATURE_DAY[weak].cope}`,
    });
  }

  // 6. 測驗和命盤
  if (quiz && quiz.riasec) {
    const checks = tops.map((n) => ({ n, fit: interestFit([n.key], quiz) })).filter((x) => x.fit);
    const agree = checks.filter((x) => x.fit.score >= 60);
    const differ = checks.filter((x) => x.fit.score <= 40);
    const best = Object.entries(quiz.riasec).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => RIASEC[t].name);
    const line = checks.map((x) => `${x.n.label}要的是${x.fit.names.join('、')}，${W}${x.fit.names.length > 1 ? '這幾項平均' : '這一項'} ${x.fit.score} 分`).join('；');
    points.push(agree.length && !differ.length ? {
      tone: 'good',
      claim: `測驗也支持：${agree.map((x) => x.n.label).join('、')}`,
      because: `${W}的興趣以「${best.join('、')}」最強。${line}：命盤說的潛力，和${W}現在真的喜歡的事對得上。`,
      so: old ? '兩邊都說的最可靠：想找點事做，先從這一型開始。' : '兩邊都說的最可靠：優先從這一型的工作開始找。',
    } : {
      tone: 'info',
      claim: differ.length ? '測驗和命盤說的不太一樣' : '測驗只支持一部分',
      because: `${W}的興趣以「${best.join('、')}」最強。${line}。命盤看的是長期的潛力，測驗是${W}現在的喜好，兩者不一樣很常見。`,
      so: old ? '要做什麼以測驗為準（每天做的事得自己喜歡）；時機和還沒發現的本錢，看命盤。'
        : '選工作內容以測驗為準（每天要做的事得自己喜歡）；行業、時機和還沒發現的本錢，看命盤。',
    });
  } else if (Number.isInteger(age) && age < QUIZ_AGE) {
    // 未滿 12 歲：測驗的題目給國中以上的人自己作答，不叫孩子現在做，改講怎麼觀察（age.js 的 QUIZ_AGE）
    points.push({
      tone: 'info',
      claim: `先觀察${W}喜歡做什麼`,
      because: `命盤看的是潛力，看不出${W}現在對哪些事有興趣；興趣與性格測驗的題目是給國中以上的人自己作答的，${W}現在還小。`,
      so: `${tot ? `先記下${W}一玩就停不下來的是什麼` : `多接觸不同的活動，記下${W}做得最起勁、會主動一做再做的是哪一類`}；${QUIZ_AGE} 歲（上國中）以後，再讓${W}自己來做這份測驗。`,
    });
  } else {
    // 看別人：題目問的是本人平常的樣子，請本人做（別人代答量到的是代答的人的印象）
    points.push({
      kind: 'quiz',
      tone: 'info',
      claim: `做測驗，確認${W}現在喜不喜歡`,
      because: old ? `命盤看的是潛力，看不出${W}現在對這些事有沒有興趣；同一類的事，有人做得起勁、有人做得很累。`
        : `命盤看的是潛力，看不出${W}現在對這些工作有沒有興趣；同一型工作，有人做得起勁、有人做得很累。`,
      so: `${W === '你' ? '' : `請${W}自己`}做「興趣與性格測驗」（約 6 分鐘），${old ? '做完自動對照命盤和測驗合不合。' : '做完自動對照哪些工作命盤和測驗都支持。'}`,
    });
  }

  // 7. 具體工作（照天賦分）：每一型從綜合推薦裡挑主要性質是它的 3 個。綜合推薦先挑不同類的、再補同類的，
  // 所以先照推薦的順序挑（不會 3 個都是擺攤），挑好再照分數排（不然分數低的排在前面看起來像排錯）
  // 同一個小類只挑一個（砌磚和砌石、配鏡和物理治療技術員都算同一類，3 個名額不該給同一種工作），湊不滿 3 個才放寬
  // 長輩不挑職缺（綜合推薦是找工作的人用的，careerPlan 對長輩回空的），改列每一型適合做的事
  const used = new Set();
  const groups = tops.map((n) => {
    const cands = pool.filter((s) => s.job.natures[0] === n.key && !used.has(s.job.id));
    const fams = new Set();
    const jobs = [];
    for (const s of cands) if (jobs.length < 3 && !fams.has(familyOf(s.job))) { jobs.push(s); fams.add(familyOf(s.job)); }
    for (const s of cands) if (jobs.length < 3 && !jobs.includes(s)) jobs.push(s);
    jobs.sort((a, b) => b.overall.score - a.overall.score);
    jobs.forEach((s) => used.add(s.job.id));
    return { nature: n, jobs };
  }).filter((g) => g.jobs.length);
  // 天賦第一名的工作，綜合分數也可能很低（測驗的興趣、準備度、收入不支持）：照實講是哪一項拉低的，
  // 不讓「天賦第一名」看起來就是答案
  const low = groups.filter((g) => g.jobs[0].overall.score < 50).map((g) => {
    const s = g.jobs[0];
    const worst = s.overall.parts.filter((x) => x.key !== 'talent').sort((a, b) => a.value - b.value)[0];
    return `${g.nature.label}（最高 ${s.overall.score} 分${worst ? `，拉低的是「${worst.label}」${worst.value} 分` : ''}）`;
  });
  if (old) {
    points.push({
      kind: 'jobs',
      tone: 'good',
      claim: `適合做的事（照${split ? (tops.length > 1 ? '這兩型' : '這一型') : '天賦'}分）`,
      because: `${tops.map((n) => `${n.label}：${OLD_NATURE[n.key].do}`).join('；')}。`,
      so: '先挑一件試試看，做得起勁的就固定下來。',
    });
  } else if (groups.length) {
    points.push({
      kind: 'jobs',
      tone: 'good',
      claim: `具體的工作（照${split ? (tops.length > 1 ? '這兩型' : '這一型') : '天賦'}分）`,
      because: `${groups.map((g) => `${g.nature.label}：${g.jobs.map((s) => `${s.job.name}（${s.overall.score}）`).join('、')}`).join('；')}。括號是綜合，收入、穩定、AI 影響都一起比過。`,
      so: `${low.length ? `${low.join('、')}：命盤說得通，其他條件不支持，當備案。` : ''}${tot ? '每一個在做什麼，「綜合推薦」都有寫：大人有個印象就好。' : young
        ? '每一個在「綜合推薦」都看得到在做什麼、收入多少；喜歡的加到想做的工作，跟其他選項並排比。'
        : `每一個在「綜合推薦」或用搜尋都看得到原因和收入；挑一個加到想做的工作，老師幫你排${idle ? '怎麼起步、什麼時候開始' : '怎麼轉、什麼時候轉'}。`}`,
    });
  }

  // 一個月內確認真的適合：命盤看的是潛力，喜不喜歡那份工作的日常，要自己試過才知道。
  // 拿分數最高的那一組當例子（天賦第一名那組分數很低時，叫人先去試它沒道理）
  const bestGroup = [...groups].sort((a, b) => b.jobs[0].overall.score - a.jobs[0].overall.score)[0] || null;
  const first = bestGroup ? bestGroup.jobs[0].job : null;
  const firstKey = bestGroup ? bestGroup.nature.key : tops[0].key;
  const skills = first && first.skills ? first.skills.split('、').slice(0, 2).join('、') : '';
  const remedies = [old ? {
    // 長輩：不找業內的人聊入行、不用下班時間試做；從身邊的團體和樂齡課程開始，累了就減量
    title: '一兩個月內試做看看',
    steps: [
      '從「適合做的事」挑一件，跟著親友、社團或志工團體先做一次。',
      `到社區大學或樂齡學習中心，找一門用得到「${tops[0].edge}」的課上一期。`,
      '做完再回來看：做起來有精神的就繼續；累了就減量，換一件試。',
    ],
  } : tot ? {
    title: '從玩裡看出來',
    steps: [
      `用孩子聽得懂的話，講${TOT_STORY[tops[0].key].map((x) => `「${x}」`).join('')}每天在做什麼：當故事說。`,
      '喜歡的玩具、圖畫書，一玩再玩、一念再念都好：一直回頭找的那一樣就是線索。',
      `過半年再回來看：${W}還是玩不膩的才是真的喜歡；大人覺得好、孩子沒興趣的先放著。`,
    ],
  } : young ? {
    title: '從小試試看',
    steps: [
      `找一位做「${first ? first.name : tops[0].jobs[0]}」的親友聊一次：每天在做什麼、最累的是什麼、怎麼入行。`,
      `參加相關的營隊、社團或比賽，玩一學期看看（${NATURE_DAY[firstKey].short.split('、')[0]}的部分最重要）。`,
      `看一本入門書或上一堂體驗課${skills ? `（將來要補：${skills}）` : ''}，做出一個小作品。`,
      '做完再回來看：做起來有精神的才是真的喜歡；排名高卻做得很累的，換下一個方向試。',
    ],
  } : {
    title: '一個月內確認真的適合',
    steps: [
      `找一位正在做「${first ? first.name : tops[0].jobs[0]}」的人聊 30 分鐘：問他一天在做什麼、最累的是什麼、怎麼入行。`,
      // 沒有下班時間的人（第四十九輪）：學生用課餘、寒暑假，其他人直接試做
      `${status === 'student' ? '用課餘或寒暑假試做：實習、打工、志工' : idle ? '先試做：兼職、志工、接一個小案' : '用週末或下班時間試做：兼職、志工、接一個小案'}，或跟著做一天（${NATURE_DAY[firstKey].short.split('、')[0]}的部分最重要）。`,
      `上一門入門課或讀一本入門書${skills ? `（先補：${skills}）` : ''}，做出一個小作品或小成果。`,
      '做完再回來看：做起來有精神的才是真的適合；排名高卻做得很累的，換下一個方向。',
    ],
  }];

  // 斷語直接講這個人（不用「老師看…：」開場）：天賦是哪兩型、本錢是什麼。工作方式和行業是三行結論的細節，
  // 斷語不再先講一次（2026-12-15：斷語「宜做常跟人打交道的工作」下面第二行是「適合常跟人打交道、…的工作」）
  const verdict = split ? `${W}的工作天賦沒有兩家同斷：${tops.map((n) => n.label).join('、')}${tops.length > 1 ? '各' : ''}只有一家說到，先不下結論。`
    : `${W}天賦屬${tops.map((n) => n.label).join('＋')}：${tops.map((n) => n.edge).join('，也')}。`;
  return {
    badge: split ? '說法分散' : tops[0].label,
    split,
    verdict,
    points: withSpan(points, natalSpan()),
    why: (career.points || []).map((p) => ({ tone: 'info', text: `${p.system}：${p.text}` })),
    remedies,
    style,
    weak,
    groups,
    // 整本報告（core/report.js）用：每一型列得出名字的工作（長輩是適合做的事），不寫分數；low：其他條件不支持、當備案的
    picks: old ? tops.map((n) => ({ label: n.label, items: [OLD_NATURE[n.key].do], low: false }))
      : groups.map((g) => ({ label: g.nature.label, items: g.jobs.map((s) => s.job.name), low: g.jobs[0].overall.score < 50 })),
  };
}
