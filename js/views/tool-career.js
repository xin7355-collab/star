// 命盤 → 工作與未來方向。照使用者的問題排（不是照計算系統排），每個問題只回答一次：
// 1. 老師總評：天賦、現況、建議路線（留下往上走／先換環境／副業先行／準備好再換／全力轉換／撐到月退再轉／從頭開始）、時機、升官年，並修正想法
// 2. 你的狀況：現在的工作、做多久、最在意的事、收入變少能撐多久、想做的工作（都可以不填，表單收著，按「填寫」才打開）。
//    工作用 job-picker.js 挑：常見工作＋官方職業分類全部 380 種，打字搜尋或從類別找（上一版只有 82 個，使用者回饋沒有包含全部）
//    軍警公職多問身分、單位、階級、年資（月退門檻）；「讓分析更準」收著工作型態、學歷科系、技能、證照、學習時間、想換的時間
// 3. 適合什麼工作（深入說明）：天賦前兩名、工作方式、行業、比較吃力的型態、測驗對照、具體工作、怎麼確認（work-fit.js）。
//    原本是排在最下面、只列標籤的「天賦」卡（使用者：「我要針對適合什麼工作做一個深入的說明」）
// 4. 興趣與性格測驗（quiz-card.js）：結果是綜合推薦裡的「興趣相符」「性格相符」兩項，不混進命理投票
// 以下收進一個摺疊（V2 U7，ui/fold.js）：老師總評已經點名最合的工作和要動的年份，逐個工作、逐年的細節要看再打開。
// 以前表單攤在最上面、八張卡全攤開，390 寬要滑過兩屏才看到老師總評，整頁 10.5 屏
// 5. 選項比一比：現在的工作和想做的工作並排，綜合分數（各項指標）、月薪、準備度、穩定、自由、生活平衡、AI 影響、轉換難度
// 6. 綜合推薦：全部工作用同一把尺（命理天賦、興趣、性格、準備度、你在意的、AI 與未來性）排，附真實月薪
//    （使用者回饋「有把各項指標結合比對嗎？沒有推薦工作、沒有各個工作收入」：上一版推薦只看命理，收入只有高中低）
// 7. 你的本事能去哪裡：軍警專長在民間對應的工作、轉換管道、用現有技能證照就搆得到的工作
// 8. 工作運：未來 30 年（把「未來三年」「十年大方向」「換跑道時機」合成一條：衝、穩、守），標出升官年、要等到哪一年；
//    前 10 年攤開、後 20 年收起。沒填出生時間：每一年標「幾成的出生時間」是衝、是升官年（birth-variants.js）
// 看未滿 18 歲的孩子：不問現在的工作、年資、能撐多久，不排轉換路線；工作運從 18 歲那年排起
// （2026-12-15 用虛構的六歲小孩重現：「2031（11 歲）是轉換的好時機」「現在走偏財大運：跑業務、開發客戶」）
// 看 60 歲以上的長輩（第三十一輪）：天賦、流年照算，講法換成想找點事做的人用得上的——不排轉換路線、不列綜合推薦、
// 不講升官年，時間軸 10 年、衝穩守講成動穩守，表單不問年資、能撐多久、想何時換（2026-12-18 用虛構的 78 歲姑婆重現：
// 「轉行也可以考慮 AI 工程師」「2031（83 歲）是轉換的好時機」「近 5 年沒有升官年，要等到 2043（95 歲）」）。
// 第三十五輪：選項卡不列怎麼入行、要補的能力，「本事能去哪裡」整張不出現（和綜合推薦一樣是找工作的人用的）
// 上一版的問題（使用者回饋「沒有很完美」）：推薦分三份互相打架、時機講三次、只看命盤不看現實、分數看不懂、只有換或不換。

import { h, fill, scoreBar } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { partsList } from '../ui/parts.js';
import { masterCard, pickTop } from '../ui/master.js';
import { asProcess } from '../ui/fold.js';
import { inPlace } from '../ui/in-place.js';
import { yearAge, spanAge, ageToday, lifeAt, ADULT, QUIZ_AGE, OLD_AGE, lateInYear, yearLeftWord } from '../core/age.js';
import { spanLine } from '../core/span.js';
import { loadProfile, ziweiOpts } from './profile.js';
import { jobPicker } from './job-picker.js';
import { multiPicker } from './multi-picker.js';
import { quizCard } from './quiz-card.js';
import { EMERGING, EMERGING_NOTE, EMERGING_NOTE_YOUNG } from '../core/emerging.js';
import { workFitReport } from '../core/work-fit.js';
import { basisText } from '../core/sources.js';
import { sidesText } from '../core/sides.js';
import { workBasis } from '../core/master-basis.js';
import {
  TENURES, PRIORITIES, RUNWAYS, MAX_TARGETS, TRAIT_KEYS, TRAIT_LEVEL,
  sanitizeCareer, careerPlan, careerMaster, jobOf, jobMeta, aiNoteOf, wageText, refineOf, DISTANCE, UPTAKE, OVERALL_PARTS, WAGE_SOURCE, STALL_SOURCE, sourceList,
} from '../core/jobs.js';
import {
  MODES, SERVICES, MIL_ORGS, RANKS, YEARS, EDUS, MAJORS, STUDY_TIMES, WHENS, SKILL_GROUPS, CERT_GROUPS, MAX_SKILLS, MAX_CERTS,
  MIL_CHANNELS, asksService, SERVICE_OF,
} from '../core/work-profile.js';

const FIT_CLASS = { 很適合: 'lv-high', 可以: 'lv-mid', 要多花力氣: 'lv-low' };
const EM_FIT = { 很適合: 'lv-high', 可以試試: 'lv-mid', 要多花力氣: 'lv-low' };
const MODE_CLASS = { go: 'good', steady: '', hold: 'danger' };
const TREND_NAME = Object.fromEntries(EMERGING.map((e) => [e.id, e.name]));
const EMPTY = { current: '', tenure: '', priority: '', runway: '', targets: [] };
const chips = (list) => h('div', { class: 'chips' }, list.map((t) => h('span', { class: 'chip', text: t })));
const traitList = (job) => [...TRAIT_KEYS.map((t) => `${t.label} ${TRAIT_LEVEL[job[t.key]]}`), `AI 影響 ${['低', '中', '高'][job.ai]}`];
const traitChips = (job) => chips(traitList(job));
const lvOf = (n) => (n >= 70 ? 'lv-high' : n >= 50 ? 'lv-mid' : 'lv-low');
const partsText = (o) => o.parts.map((x) => `${x.label} ${x.value}`).join('・');
// 時間軸上標記建議路線的那一年
const MARK_TEXT = { stay: '建議衝刺', move: '建議換環境', start: '正式投入', side: '建議轉換', prep: '建議轉換', switch: '建議轉換', try: '建議轉換', pension: '建議轉換' };

// 按了「全部清除，重新填寫」：存檔整頁重畫後表單要打開讓人重填（平常收著），用一次就清掉
let refill = false;

export async function drawCareer(p, input, opts, { ctx, actions, mayaTime, focus = () => {} }) {
  // 沒填出生時間（或時辰是推測的）：每個時辰都排一次盤，才講得出「幾成的出生時間」那一年是衝、是升官年
  const noTime = !input.time || !!input.timeGuess;
  const [prof, C, { buildLifeline }, { yongShen }, BV] = await Promise.all([
    loadProfile(ctx, p, input, opts, { mayaTime, withName: false }), import('../core/career.js'), import('../core/lifeline.js'), import('../core/bazi.js'),
    noTime ? import('../core/birth-variants.js') : null]);
  const age = ageToday(input.date, opts.today);
  // 孩子版、大人版、長輩版看今年的年紀（年份相減）：和人生時間軸、人生專題、我需要的人同一條線。
  // 以前用今天的實歲，今年滿 60、生日還沒到的人時間軸照長輩講、老師總評照大人講（第三十三輪，虛構的三叔）
  const life = lifeAt(input.date.y, opts.today.y);
  const young = life === 'young';
  const old = life === 'old';
  // 興趣與性格測驗的題目給國中以上的人自己作答（age.js 的 QUIZ_AGE）：還不到就不叫人去做
  const quizLater = Number.isInteger(age) && age < QUIZ_AGE;
  // 孩子的工作運從 18 歲那年排起（和人生專題財運、感情、置產同一條線）
  const from = young ? input.date.y + ADULT : null;
  const who = p.self ? '你' : p.name;
  // byAge：前三年排到 60 歲以後的那幾年（快 60 歲的人）「這一年做什麼」照長輩講；60 歲前都是上班年紀，講法不變（第三十二輪）
  const r = C.buildCareer({ natal: prof.natal, bazi: prof.bazi, ziwei: prof.ziwei, birth: input.date, bloodType: p.bloodType || '', today: opts.today, lifePathNumber: prof.lifePathNumber, from, who, young, old, byAge: true });
  const ys = prof.bazi && prof.bazi.ok ? yongShen(prof.bazi) : null;
  // 工作時間軸排 30 年：下一個升官年常常在 10 年外（使用者問「沒有就要等到哪一年」）。
  // 建議路線、老師總評照舊只看前 10 年（前 10 年和只排 10 年的結果一樣，tests/career-promo.test.js）
  // 長輩不講升官年，排 10 年（以前 78 歲的人排到 108 歲）
  const L = prof.bazi && prof.bazi.ok ? buildLifeline({ bazi: prof.bazi, ziwei: prof.ziwei, natal: prof.natal, birth: input.date, today: opts.today, gender: p.gender, years: old ? 10 : 30, mayaCount: opts.mayaCount, from }) : null;
  const years = L ? L.years.slice(0, 10) : [];
  // 衝、穩、守的講法看那一年的年紀：大人的 30 年排到 60 歲以後的年份講成動、穩、守（第三十二輪）。
  // 今年滿 60 的人（生日還沒到也算）整頁是長輩版：只排 10 年、不講升官年（第三十三輪起 old 就是年份相減，整條都在 60 歲以後的只有長輩）
  const timeline = C.careerTimeline(L ? L.years : [], r.future, { old });
  // 今年的流年快過完了（立春前三個月）：工作運卡最上面一句（升官年、長輩的適合開始新的事）從明年看（第四十一輪），
  // 和總評的時機同一條線（第三十六輪）；時間軸照舊列今年。孩子從 18 歲那年排起，碰不到
  const late = lateInYear(opts.today, timeline[0]);
  const modeOf = (y) => (y.old ? C.TIMELINE_MODE_OLD : C.TIMELINE_MODE);
  const MODE = old ? C.TIMELINE_MODE_OLD : C.TIMELINE_MODE;
  let shares = null;
  let shareFailed = false;
  if (BV && timeline.length) {
    try {
      const raw = { ...input, time: null };
      delete raw.timeGuess;
      const vs = BV.birthVariants(raw, { gender: p.gender || null, sect: opts.sect, today: opts.today, window: p.hourWindow || '' });
      // 時辰是推測的：上面的時間軸連推測時辰的紫微一起看，各種時辰也要照各自的紫微排，兩邊才比得起來
      const Z = input.timeGuess && prof.ziwei ? await import('../core/ziwei.js') : null;
      const { rotateZiwei } = await import('../core/reading.js');
      const shift = prof.reading.twins ? prof.reading.twins.shift : 0;
      const ziwei = Z && ((v) => {
        const z = Z.buildZiwei(v.input, { gender: p.gender, solarTime: 'standard', at: opts.today, ...ziweiOpts(opts) });
        return z.ok ? (shift ? rotateZiwei(z, shift) : z) : null;
      });
      shares = { ...BV.careerShares(vs, { natal: prof.natal, birth: input.date, today: opts.today, gender: p.gender, years: timeline.length, mayaCount: opts.mayaCount, from, late, ziwei }), window: vs.window };
    } catch (e) {
      // 比例算不出來不擋時間軸；卡片上講清楚少了什麼（不默默不見）
      shareFailed = true;
    }
  }
  const ya = (y) => yearAge(y, input.date.y);
  // 兩張老師卡的依據與限制：天賦是哪幾家看出來的，照這個人的（沒有出生時間就沒有紫微，沒填血型就沒有血型）
  const basisOf = (m, o) => basisText(workBasis(m, { systems: r.points.map((x) => x.system), ziwei: opts.ziweiSchool, quiz: !!p.quiz, noHour: !input.time, ...o }), opts);

  const savedOf = () => sanitizeCareer(p.career) || EMPTY;
  const saved0 = savedOf();
  const state = { ...EMPTY, ...saved0, targets: [...saved0.targets], skills: [...(saved0.skills || [])], certs: [...(saved0.certs || [])] };
  const clean = () => sanitizeCareer(state) || EMPTY;
  // today：今年的流年快過完時（立春前三個月），總評的時機從明年排（第三十六輪）
  const planNow = () => careerPlan({ ...clean(), ranked: r.ranked, ys, years, name: who, age, life, quiz: p.quiz || null, birthYear: input.date.y, today: opts.today });

  // ── 1. 你的狀況（選了馬上重算，按鈕才存進名單：名單存檔會讓整頁重畫）
  const select = (label, list, value, onChange) => {
    const sel = h('select', { 'aria-label': label, onchange: (e) => onChange(e.target.value) }, list);
    sel.value = value || '';
    return sel;
  };
  const plain = (list) => list.map((t) => h('option', { value: t.value, text: t.label }));
  const summaryLine = h('p', { class: 'job-summary' });
  const saveBtn = h('button', { type: 'button', class: 'btn primary', text: `存到${p.name}的資料` });
  // 全部清除重填：存過才有；清掉後整頁重畫，表單自動打開、回到還沒填
  const clearBtn = h('button', { type: 'button', class: 'btn small ghost', text: '全部清除，重新填寫', onclick: () => {
    if (!window.confirm('已存的工作、年資、技能、證照都會清掉，重新填寫（測驗結果不受影響）。確定？')) return;
    refill = true;
    const res = ctx.savePerson({ ...p, career: undefined });
    if (!res.ok) { refill = false; return ctx.toast(res.error); }
    focus('job-plan'); // 整頁重畫是非同步的：存成功再記，畫完捲到打開的表單
    ctx.toast('已清除，可以重新填寫');
  } });
  const savedHint = h('p', { class: 'muted small', role: 'status' });
  const targetBox = h('div', { class: 'job-targets' });
  const pickers = { open: null }; // 一次只開一個挑選器
  // 想做的工作：已選的加一個空位（最多 3 個），三個空的挑選器排著只會占版面
  const paintTargets = () => fill(targetBox, Array.from({ length: Math.min(MAX_TARGETS, state.targets.length + 1) }, (_, i) => jobPicker({
    label: `想做的工作 ${i + 1}`, value: state.targets[i] || '', placeholder: '（不選）', group: pickers,
    exclude: [state.current, ...state.targets.filter((_, k) => k !== i)].filter(Boolean),
    onPick: (v) => {
      const next = [...state.targets];
      next[i] = v;
      state.targets = next.filter((t, k) => t && t !== state.current && next.indexOf(t) === k);
      refresh(true);
    },
  }).el));
  const takeCurrent = (v) => {
    state.current = v;
    state.targets = state.targets.filter((t) => t !== v);
    // 換成不是軍警公職的工作：身分、年資清掉（不然會拿軍職的月退規則去算一般工作）
    if (!asksService(jobOf(v))) Object.assign(state, { service: '', org: '', rank: '', svcYears: '' });
    paintService();
  };
  const setCurrent = (v) => {
    takeCurrent(v);
    refresh(true);
  };
  // 目前的工作的挑選器放在框裡：在選項卡「改選更細的一種」時要用新的值重畫
  const curSel = h('div', { class: 'cur-pick' });
  const paintCur = () => fill(curSel, jobPicker({ label: '目前的工作', value: state.current, withStatus: true, group: pickers, onPick: setCurrent }).el);
  paintCur();
  const field = (label, el) => h('div', { class: 'field' }, h('span', { class: 'field-label', text: label }), el);
  const hasSaved = !!sanitizeCareer(p.career);

  // 軍警公職：身分、單位、階級、年資（月退門檻、轉換難度都看它）
  // 各區塊給 id：design-qa 用 CSS 路徑當元素代號，兩個結構一樣的區塊（身分、學歷那一列）會撞號，鍵盤巡覽就提早停
  const svcBox = h('div', { class: 'svc-fields', id: 'job-svc' });
  function paintService() {
    const job = jobOf(state.current);
    if (!asksService(job)) return fill(svcBox);
    const svc = state.service || SERVICE_OF(job);
    fill(svcBox,
      field('身分', select('身分', plain(SERVICES), svc, (v) => { state.service = v; paintService(); refresh(); })),
      svc === 'mil' ? h('div', { class: 'row2' },
        field('單位', select('單位', plain(MIL_ORGS), state.org, (v) => { state.org = v; refresh(); })),
        field('階級', select('階級', plain(RANKS), state.rank, (v) => { state.rank = v; refresh(); }))) : null,
      field(svc === 'mil' ? '服役年資（總共）' : '任職年資（總共）', select('年資', plain(YEARS), state.svcYears, (v) => { state.svcYears = v; refresh(); })));
  }
  // 選填的背景：準備度、作息、學習時間的提醒都看它
  const extraBox = h('details', { class: 'more job-extra', id: 'job-extra' },
    h('summary', { text: '讓分析更準（選填）：學歷、技能、證照…' }),
    young || old ? null : field('現在的工作型態', select('工作型態', plain(MODES), state.mode, (v) => { state.mode = v; refresh(); })),
    h('div', { class: 'row2' },
      field('學歷', select('學歷', plain(EDUS), state.edu, (v) => { state.edu = v; refresh(); })),
      field('科系', select('科系', plain(MAJORS), state.major, (v) => { state.major = v; refresh(); }))),
    field('會的技能（工作、軍中、興趣學的都算）', multiPicker({ label: '技能', groups: SKILL_GROUPS, value: state.skills, max: MAX_SKILLS, group: pickers, onChange: (ids) => { state.skills = ids; refresh(); } }).el),
    field('證照', multiPicker({ label: '證照', groups: CERT_GROUPS, value: state.certs, max: MAX_CERTS, group: pickers, onChange: (ids) => { state.certs = ids; refresh(); } }).el),
    // 長輩不問：每週學習時數只用在「跨很大的轉換要抓 2～3 年」那句提醒，長輩不排轉換、不講那句，問了也沒用
    old ? null : field('每週能花多少時間學新東西', select('每週能學多久', plain(STUDY_TIMES), state.study, (v) => { state.study = v; refresh(); })),
    young || old ? null : field('想在什麼時候換', select('想什麼時候換', plain(WHENS), state.when, (v) => { state.when = v; refresh(); })),
    h('p', { class: 'hint', text: young ? '技能、證照決定「準備度」：興趣學的、比賽練的都算。'
      : old ? '技能、證照、科系決定「準備度」：已經會的，做起來就比較順手。以前工作、軍中、興趣學的都算。'
        : '技能、證照、科系決定「準備度」：已經會的，轉過去就比較近。軍中的專長也算，例如無線電、修電腦、帶人、裝備保養。' }));
  // 表單每個人都先收著，要填再打開（V2 U7）：以前大人第一次進來整張攤開，老師總評排在一屏半之後。
  // 孩子：現在的工作、年資、能撐多久不問（還在讀書）——要看的是天賦和將來的方向
  // 長輩：年資、能撐多久、想何時換、工作型態不問（那是要轉職的人用的）
  const formOpen = refill;
  refill = false;
  const formCard = h('section', { class: 'card feature', id: 'job-plan' },
    cardHead(h, 'compass', `${who}的狀況`, young ? '想做的工作、最在意的事；都可以不填' : old ? '現在的工作（退休也可以選）、最在意的事、想做的工作；都可以不填' : '現在的工作、最在意的事、想做的工作；都可以不填'),
    summaryLine,
    h('details', { class: 'more job-form', id: 'job-form', open: formOpen },
      // 存過之後表單收起：按鈕要看得出能按（使用者回饋「存了之後沒有重新填寫的地方」，原本只有一行小字「修改」）
      h('summary', { text: hasSaved ? '修改或重新填寫' : young ? '填寫想做的工作' : `填寫${who}的狀況` }),
      young ? h('p', { class: 'hint', text: '還在讀書：現在的工作、年資長大再填；可以先選想做的工作，老師幫你比。' }) : null,
      young ? null : field('目前的工作', curSel),
      young ? null : svcBox,
      young || old ? null : field('這份工作做了多久', select('做了多久', plain(TENURES), state.tenure, (v) => { state.tenure = v; refresh(); })),
      field(`${who}最在意的`, select(`${who}最在意的`, plain(PRIORITIES), state.priority, (v) => { state.priority = v; refresh(); })),
      young || old ? null : field('換工作時收入變少，能撐多久', select('收入變少能撐多久', plain(RUNWAYS), state.runway, (v) => { state.runway = v; refresh(); })),
      field(`想做的工作（最多 ${MAX_TARGETS} 個）`, targetBox),
      extraBox,
      h('div', { class: 'actions' }, saveBtn),
      // 清除放下一列：和「存到…」擠一列時，320 寬的手機會把存檔按鈕擠成一個字一行
      hasSaved ? h('div', { class: 'actions' }, clearBtn) : null,
      savedHint,
      h('p', { class: 'hint', text: young ? '只存選單代碼（工作、技能、證照都是選單），存在這支手機。「最在意的」不影響適合度，會影響綜合推薦的排序；技能證照影響「準備度」。'
      : old ? '只存選單代碼（工作、技能、證照都是選單），存在這支手機。「最在意的」不影響適合度，會影響想做的工作的綜合分數；技能證照影響「準備度」。'
      : '只存選單代碼（工作、技能、證照都是選單），存在這支手機。「最在意的」和「能撐多久」不影響適合度，會影響建議走哪一條路；技能證照影響「準備度」。' })));
  const jobForm = formCard.querySelector('#job-form');
  // 選了一項，上面的老師總評跟著變長變短（V2 U7 把它移到表單上面）：表單留在畫面上原來的位置
  const refresh = (repaintTargets = false) => inPlace([() => jobForm], () => paint(repaintTargets));
  saveBtn.onclick = () => {
    const career = sanitizeCareer(state);
    // 先帶上原本的資料：名單整筆覆蓋儲存，不帶的話掌紋、藝名這類別處存的欄位會被洗掉
    const res = ctx.savePerson({ ...p, career: career || undefined });
    if (!res.ok) return ctx.toast(res.error);
    // 整頁重畫、表單收起來：直接帶到老師總評看新的結果，不讓人停在收起來的表單底下自己往回找
    focus('job-master');
    // 提示保持短：長的提示在 320 寬會折成三行，蓋住下面的欄位 3.5 秒（design-qa FOCUS_OBSCURED）
    ctx.toast('已存在這支手機');
  };

  // ── 老師總評、深入說明、選項比一比、綜合推薦、本事能去哪裡（跟著選擇更新）
  const masterBox = h('div', { class: 'job-master', id: 'job-master' });
  const fitBox = h('div', { class: 'job-fit' });
  const optionsBox = h('div', { class: 'job-options', id: 'job-options' });
  const recBox = h('div', { class: 'job-recs', id: 'job-recs' });
  const timelineList = h('ol', { class: 'career-years' });
  const laterList = h('ol', { class: 'career-years', start: '11' });

  const readyLine = (rd) => {
    const have = [...rd.haveSkills, ...rd.haveCerts];
    return `${rd.level}${have.length ? `：${who}已經有${have.join('、')}` : ''}${rd.gaps.length ? `。${rd.gaps.join('')}` : '。'}`;
  };
  // 清單重畫之後留住「同一格」，不是同一個工作：加進想做的工作會從推薦清單拿掉、下一項補上來，
  // 換成更細的一種也是換在原來那一格。只留住整張卡不夠，前面幾項的字也會跟著變
  const slot = (box, el) => {
    const all = () => [...box.querySelectorAll('[data-job]')];
    const at = all().indexOf(el.closest('[data-job]'));
    return () => all()[at];
  };
  // 加到想做的工作（推薦、本事卡片共用）。表單和選項卡都在上面，會打開、會多一張；
  // 表單在畫面外，加進去了用提示講一聲，也提醒要存
  const addTarget = (id, box) => (state.targets.length < MAX_TARGETS && !state.targets.includes(id) && id !== state.current
    ? h('button', { type: 'button', class: 'btn small', text: '加到想做的工作', onclick: (e) => {
      inPlace([slot(box, e.currentTarget), () => box], () => {
        state.targets = [...state.targets, id];
        jobForm.open = true;
        paint(true);
      });
      ctx.toast(`已加「${jobOf(id).name}」，記得按「${saveBtn.textContent}」`);
    } })
    : null);
  const abilityBox = h('div', { class: 'job-ability' });
  // 官方分類太粗（例如攤販：賣什麼差很多）時，換成更細的一種。改的是畫面上的選擇，和其他欄位一樣按「存」才進名單
  const refineTo = (fromId, toId, sel) => {
    if (!toId || toId === fromId) return;
    inPlace([slot(optionsBox, sel)], () => {
      if (state.current === fromId) {
        takeCurrent(toId);
        paintCur();
      } else {
        state.targets = state.targets.map((t) => (t === fromId ? toId : t)).filter((t, k, a) => t !== state.current && a.indexOf(t) === k);
      }
      jobForm.open = true;
      paint(true);
    });
    ctx.toast(`已改成「${jobOf(toId).name}」，記得按「${saveBtn.textContent}」`);
  };
  const refineBlock = (job) => {
    const rf = refineOf(job);
    if (!rf) return null;
    const taken = [state.current, ...state.targets];
    return h('div', { class: 'refine', id: `refine-${job.id}` },
      h('p', { class: 'small', text: rf.note }),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '賣什麼？改選更細的一種' }),
        h('select', { 'aria-label': `${job.name}：改選更細的一種`, onchange: (e) => refineTo(job.id, e.target.value, e.target) },
          h('option', { value: '', text: '（選一種）' }),
          rf.options.map((o) => h('option', { value: o.id, text: o.name, disabled: taken.includes(o.id) })))));
  };

  // 綜合分數攤開；命理的適合度變成其中一項（徽章標「命理」，不然「很適合」會被當成整體的結論）
  function optionBlock(job, { tag, fit, overall, item }) {
    return h('div', { class: 'opt', 'data-job': job.id },
      h('div', { class: 'opt-head' }, h('b', { text: job.name }), h('span', { class: 'badge', text: tag }), h('span', { class: `badge ${FIT_CLASS[fit.level]}`, text: `命理${fit.level}` }),
        item && item.distance !== 'start' ? h('span', { class: 'muted small', text: old ? `上手：${UPTAKE[item.distance]}` : `轉換：${DISTANCE[item.distance]}` }) : null),
      h('p', { class: 'muted fine opt-meta', text: jobMeta(job, { detail: true }) }),
      refineBlock(job),
      scoreBar('綜合', overall.score),
      h('p', { class: 'muted fine opt-parts', text: partsText(overall) }),
      h('p', { class: 'small opt-wage' }, h('b', { text: '收入：' }), h('span', { text: wageText(job) })),
      item && item.readiness ? h('p', { class: 'small ready-line' }, h('b', { text: '準備度：' }), h('span', { text: readyLine(item.readiness) })) : null,
      traitChips(job),
      h('details', { class: 'more' },
        // 沒有現在的工作可以轉（學生、待業、全職照顧家庭、退休、沒填：distance 是 start）：步驟是從頭開始，不叫「怎麼轉」（第四十九輪）
        h('summary', { text: item ? (young ? '為什麼、現在可以做的、將來怎麼入行' : old ? '為什麼、怎麼開始' : item.distance === 'start' ? '為什麼、怎麼開始、怎麼入行' : '為什麼、怎麼轉、怎麼入行') : '為什麼' }),
        h('ul', { class: 'reasons' }, fit.why.map((t) => h('li', { class: 'tone-info', text: t }))),
        item ? [
          item.bridge ? h('p', {}, h('b', { text: '跳板工作：' }), h('span', { text: `先到「${item.bridge.name}」，再到「${job.name}」。` })) : null,
          h('p', {}, h('b', { text: young ? '現在可以做的：' : old || item.distance === 'start' ? '怎麼開始：' : '怎麼轉：' })),
          h('ol', { class: 'plan' }, item.plan.map((t) => h('li', { text: t }))),
          // 長輩不列怎麼入行（打工學、當助教、轉全職是找工作的人的做法；法規那一句核心已經放進步驟）、
          // 要補的能力（長輩的第二步「把過去的經驗帶進來：…裡，哪些本來就會？」已經列了同一串，第三十五輪）
          old ? null : h('p', {}, h('b', { text: young ? '將來怎麼入行：' : '怎麼入行：' }), h('span', { text: job.entry })),
          old ? null : h('p', {}, h('b', { text: young ? '將來要補的能力：' : '要補的能力：' }), h('span', { text: job.skills })),
        ] : null,
        h('p', {}, h('b', { text: `AI 的影響（${['低', '中', '高'][job.ai]}）：` }), h('span', { text: aiNoteOf(job, old) }))));
  }

  function paint(repaintTargets) {
    if (repaintTargets) paintTargets();
    const res = planNow();
    const c = clean();
    // 一句話的現況（摺疊收起時看這行就知道填了什麼）
    const bits = [];
    // 已經過了軍職現役年齡上限的（res.was）照樣列出填了什麼，寫「以前」：和補充想法第一條「軍職是以前的工作」同一個判斷
    const filledJob = res.from || res.was;
    if (filledJob) bits.push(`${res.from ? '現在' : '以前'}：${filledJob.name}${c.tenure && !old ? `（${TENURES.find((t) => t.value === c.tenure).label}）` : ''}`);
    if (c.svcYears && !young) bits.push(`年資 ${YEARS.find((t) => t.value === c.svcYears).label}`);
    if (c.priority) bits.push(`最在意：${PRIORITIES.find((t) => t.value === c.priority).label}`);
    if (c.runway && !young && !old) bits.push(`收入：${RUNWAYS.find((t) => t.value === c.runway).label}`);
    if (c.targets.length) bits.push(`想做：${c.targets.map((t) => jobOf(t).name).join('、')}`);
    if (c.skills) bits.push(`技能 ${c.skills.length} 項`);
    if (c.certs) bits.push(`證照 ${c.certs.length} 張`);
    summaryLine.textContent = bits.length ? bits.join('・') : young ? '還沒填：想做的工作可以先選，不填也看得到天賦和將來的方向。'
      : old ? '還沒填：不填也看得到擅長的事、適合做的事和時機；還在上班的，可以先選現在的工作。' : '還沒填：先選現在的工作，老師才能幫你比。';
    const dirty = JSON.stringify(c) !== JSON.stringify(savedOf());
    saveBtn.disabled = !dirty;
    savedHint.textContent = dirty ? '有變更還沒儲存（這一頁的分析已經照新的選擇算好了）。' : hasSaved ? '已存在這支手機。' : '';

    const m = careerMaster(res, r.natures);
    // 沒在上班的人（待業、學生、照顧家庭、退休）總評不談升遷（第四十九輪），升官年也不放；逐年的在工作運卡照樣有
    const promoText = res.from && res.from.status ? '' : promoLineOf([m.verdict, m.closing, ...pickTop(m.points).map((x) => x.claim)]);
    fill(masterBox, masterCard({
      title: '老師總評',
      sub: young ? '天賦、將來的方向' : old ? '天賦、適合做的事、時機' : '天賦、現況、建議路線、時機',
      badge: m.badge ? { text: m.badge, cls: m.badge === '留下往上走' ? 'good' : m.badge === '先換環境' ? 'alt' : '' } : null,
      verdict: m.verdict,
      points: m.points,
      closing: m.closing,
      why: m.why,
      remedies: m.remedies,
      boosts: m.boosts,
      basis: basisOf(m, { rank: !old }),
      combos: m.combos,
      onGo: (view, o) => ctx.go(view, o),
      whyTitle: `補充或修正${who}的想法`,
      remedyTitle: '怎麼做',
      notice: promoText ? [h('p', { class: 'pt-line', id: 'job-promo-line' }, h('span', { class: 'pt-k so', text: '升官年' }), h('span', { text: promoText }))] : [],
      tail: actions(p, 'career', '工作與方向', summary),
    }));
    fill(fitBox, fitCard(res));

    const blocks = [];
    if (res.from && res.curFit) blocks.push(optionBlock(res.from, { tag: '現在', fit: res.curFit, overall: res.curOverall, item: null }));
    for (const it of res.items) blocks.push(optionBlock(it.job, { tag: '想做', fit: it.fit, overall: it.overall, item: it }));
    fill(optionsBox, blocks.length ? h('section', { class: 'card', id: 'job-compare' },
      cardHead(h, 'star', `${who}的選項比一比`, '綜合分數、月薪、準備度、穩定、自由、AI 影響'),
      blocks,
      // 長輩的工作頁沒有綜合推薦卡（第三十一輪）：不指向那張卡，直接寫一起比了哪幾項（第三十四輪）。
      // 「現在的工作不算準備度」只在有列現在的工作時講（第四十九輪：待業、學生的選項卡沒有現在的工作，還寫這句）
      h('p', { class: 'hint', text: `${old ? `綜合分數一起比：${Object.entries(OVERALL_PARTS).map(([k, x]) => (k === 'priority' ? `${who}在意的` : x.label)).join('、')}（沒有的項目不算 0 分）`
        : '綜合分數和下面的「綜合推薦」同一把尺（怎麼算寫在那張卡的摺疊裡）'}${res.from && res.curFit ? '；現在的工作不算準備度（已經在做了）' : ''}。穩定、自由、生活平衡是台灣這類工作的大致傾向，實際看公司和個人。` })) : null);

    // 綜合推薦：全部工作（常見＋官方 380 種）同一把尺排；前 5 個攤開、其餘收起（10 個全展開在手機上太長）
    // 每一個推薦都寫為什麼（使用者回饋：「告訴我原因」）、從現在的工作轉過去差多遠、同一類還有哪些（被擠掉的不會不見）
    const recItem = (s) => h('li', { class: 'tone-good', 'data-job': s.job.id },
      h('b', { text: s.job.name }), ' ', h('span', { class: `badge ${lvOf(s.overall.score)}`, text: `綜合 ${s.overall.score}` }),
      s.job.trend ? h('span', { class: 'badge alt', text: `趨勢：${TREND_NAME[s.job.trend]}` }) : null,
      s.distance ? h('span', { class: 'muted small', text: ` 轉換：${DISTANCE[s.distance]}` }) : null,
      h('ul', { class: 'rec-why' }, s.reasons.map((t) => h('li', { class: 'small', text: t }))),
      h('div', { class: 'small' }, h('b', { text: '收入：' }), h('span', { text: wageText(s.job) })),
      h('div', { class: 'muted fine', text: partsText(s.overall) }),
      s.similar.length ? h('div', { class: 'muted small', text: `同一類還有：${s.similar.map((x) => x.name).join('、')}` }) : null,
      h('div', { class: 'muted fine', text: jobMeta(s.job) }),
      addTarget(s.job.id, recBox));
    // 還沒算進來的指標：講清楚去哪裡補（「做適合自己的事」不對應工作傾向，選了就不算缺）
    const missing = [
      !p.quiz ? (quizLater ? `興趣、性格（${QUIZ_AGE} 歲以後自己做「興趣與性格」測驗）` : '興趣、性格（做「興趣與性格」測驗）') : null,
      !res.filled ? '準備度（在「讓分析更準」選技能、證照、學歷）' : null,
      !res.priority ? `${who}在意的（選「${who}最在意的」）` : null,
    ].filter(Boolean);
    const q = res.quiz;
    fill(recBox, res.recommend.length ? h('section', { class: 'card', id: 'job-recommend' },
      cardHead(h, 'sparkle', `${who}的綜合推薦`, '各項指標一起比，從全部工作裡挑不同方向'),
      h('p', { class: 'small', text: `這次一起比的：${res.recommend[0].overall.parts.map((x) => x.label).join('、')}。` }),
      q ? h('p', { class: 'small', text: `測驗：興趣偏「${q.names.length ? q.names.join('、') : '沒有特別高的'}」，${q.ei.label}，外向性 ${q.ei.n}。` }) : null,
      missing.length ? h('p', { class: 'muted small', text: `還沒算進來：${missing.join('；')}。` }) : null,
      h('ul', { class: 'reasons' }, res.recommend.slice(0, 5).map(recItem)),
      // 摺疊給 id：design-qa 用最多 4 層的 CSS 路徑當代號，和本事卡的「再看 N 個」撞號會讓鍵盤巡覽提早停
      res.recommend.length > 5 ? h('details', { class: 'more', id: 'job-rec-more' }, h('summary', { text: `再看 ${res.recommend.length - 5} 個` }), h('ul', { class: 'reasons' }, res.recommend.slice(5).map(recItem))) : null,
      h('details', { class: 'more' }, h('summary', { text: '分數怎麼算' }),
        h('ul', { class: 'reasons' }, Object.entries(OVERALL_PARTS).map(([k, x]) => h('li', { class: 'tone-info' }, h('b', { text: `${k === 'priority' ? `${who}在意的` : x.label}（${Math.round(x.w * 100)}%）：` }), h('span', { text: x.desc })))),
        h('p', { class: 'small', text: `沒有的項目不算 0 分，權重按比例分給有的項目。${young ? '未滿 18 歲不推官方分類「基層技術工及勞力工」這一大類：這類工作不需要從小準備，推薦留給要花時間學、練的方向。' : '30 歲以上不推要從頭讀科系、考國考的工作。'}同一類工作只推 1 個、同一大類最多 3 個；同類的，還有工作性質、分數、收入都一樣的，寫在留下來那一個的「同一類還有」，不另外佔位置。` }),
        h('p', { class: 'hint', text: `收入：${WAGE_SOURCE}。擺攤用${STALL_SOURCE}（利潤是扣掉進貨、攤租等成本後的，還沒扣自己的工錢）。軍職、公職、公立學校老師、自己接案的不在調查裡，照實寫，不拿別的職類硬套。` }))) : null);

    // 你的本事能去哪裡：軍警專長對應的民間工作、轉換管道；用現有技能證照就搆得到的工作
    const abilityItem = (s) => h('li', { class: 'tone-good', 'data-job': s.job.id },
      h('b', { text: s.job.name }), ' ', h('span', { class: `badge ${FIT_CLASS[s.fit.level]}`, text: s.fit.level }),
      s.readiness ? h('span', { class: 'badge alt', text: `準備度 ${s.readiness.pct}` }) : null,
      h('div', { class: 'muted fine', text: jobMeta(s.job) }),
      s.readiness && (s.readiness.haveSkills.length || s.readiness.haveCerts.length)
        ? h('div', { class: 'small', text: `${who}已經有：${[...s.readiness.haveSkills, ...s.readiness.haveCerts].join('、')}` }) : null,
      addTarget(s.job.id, abilityBox));
    const list = (key, rows, n = 4) => [
      h('ul', { class: 'reasons' }, rows.slice(0, n).map(abilityItem)),
      rows.length > n ? h('details', { class: 'more', id: `job-more-${key}` }, h('summary', { text: `再看 ${rows.length - n} 個` }), h('ul', { class: 'reasons' }, rows.slice(n).map(abilityItem))) : null,
    ];
    // 以前的軍職（res.was）：軍中的專長在民間對應的工作、轉換的管道照列（退除役的人一樣用得上）
    const milSide = filledJob && (filledJob.group === 'military' || res.service === 'mil');
    // 孩子沒有「現在的本事在外面值多少」這件事：準備度照樣在選項卡、綜合推薦裡。
    // 長輩也不列（第三十五輪）：民間對應的工作、搆得到的工作和綜合推薦一樣是找工作的人用的（核心回空的），
    // 月退那一句在老師總評的補充想法裡已經有
    fill(abilityBox, !young && !old && (filledJob || res.filled) ? h('section', { class: 'card', id: 'job-ability' },
      cardHead(h, 'compass', `${who}的本事能去哪裡`, '已經會的，在外面值多少'),
      res.pension ? h('p', { class: 'ai-box pension-note', text: res.pension.text }) : null,
      res.civil.length ? [h('h3', { text: `「${filledJob.name}」在民間對應的工作` }), list('civil', res.civil)] : null,
      milSide ? h('details', { class: 'more' }, h('summary', { text: '軍職轉換的管道' }),
        h('ul', { class: 'reasons' }, MIL_CHANNELS.map((x) => h('li', { class: 'tone-info' }, h('b', { text: `${x.title}：` }), h('span', { text: x.text })))),
        h('p', { class: 'hint', text: '名額、類科、補助以當年的簡章和退輔會公告為準。' })) : null,
      res.ready.length ? [h('h3', { text: `用${who}現在的本事就搆得到的工作` }), list('ready', res.ready, 3)] : null,
      !res.filled ? h('p', { class: 'muted', text: `在「${who}的狀況」的「讓分析更準」選${who}會的技能、證照、學歷，這裡會列出現在就搆得到的工作，每個想做的工作也會多一個「準備度」。` })
        : !res.ready.length && !res.civil.some((x) => x.readiness && x.readiness.pct >= 60)
          ? h('p', { class: 'muted', text: `目前選的技能、證照還沒有準備度到 60 的工作：再補幾項${who}會的（軍中、興趣學的都算），或看想做的工作「可以考的證照」。` }) : null) : null);

    // 時間軸：標出建議路線的年份（前 10 年攤開、後面收起）
    fill(timelineList, timeline.slice(0, 10).map((y, i) => yearRow(y, i, res)));
    fill(laterList, timeline.slice(10).map((y, i) => yearRow(y, i + 10, res)));
  }

  // 沒填出生時間：這一年有幾成的出生時間是衝、是升官年。主盤是衝或升官年一定寫（就算只有一點點時辰是，也要讓人知道不穩），
  // 其他年份有一成以上的時辰是才寫
  const sharePhrase = (x) => (x >= 0.995 ? '每個時辰都' : BV.shareWord(x));
  const shareText = (y) => {
    if (!shares) return '';
    const g = shares.go.get(y.year) || 0;
    const pr = shares.promo.get(y.year) || 0;
    const bits = [];
    if (y.mode === 'go' || g >= 0.05) bits.push(`${sharePhrase(g)}是${modeOf(y).go.label}`);
    // 60 歲以後的年份不講升官年（各時辰的比例照大人版算得出來，也不寫）
    if (!y.old && (y.promo || pr >= 0.05)) bits.push(`${sharePhrase(pr)}是升官年`);
    return bits.length ? `出生時間：${bits.join('、')}` : '';
  };
  function yearRow(y, i, res) {
    const st = shareText(y);
    const two = sidesText(y.sides);
    return h('li', { class: `cy cy-${y.mode}` },
      h('div', { class: 'cy-head' },
        h('b', { text: String(y.year) }), h('small', { class: 'muted', text: `（${y.age} 歲）` }),
        h('span', { class: `badge ${MODE_CLASS[y.mode]}`, text: modeOf(y)[y.mode].label }),
        y.promo ? h('span', { class: 'badge alt cy-promo', text: C.PROMO_KIND[y.promo].label }) : null,
        res.path && res.path.year === y.year ? h('span', { class: 'badge good', text: MARK_TEXT[res.path.id] || '建議轉換' }) : null,
        h('span', { class: 'cy-focus small', text: y.focus ? `${y.focus}` : y.level })),
      two ? h('p', { class: 'two-sides small', text: two }) : null,
      st ? h('p', { class: 'muted small cy-share', text: st }) : null,
      y.detail && i < 3 ? h('details', { class: 'more' },
        h('summary', { text: '這一年做什麼、小心什麼' }),
        h('ul', { class: 'reasons' }, y.detail.doList.map((t) => h('li', { class: 'tone-good', text: t })), y.detail.watchList.map((t) => h('li', { class: 'tone-bad', text: t }))),
        h('details', { class: 'more' }, h('summary', { text: '依據' }), partsList(y.detail.points))) : null);
  }

  // ── 適合什麼工作（深入說明）：老師解盤格式（refresh 裡 fill(fitBox)，選了現在的工作、最在意的會跟著變）。
  // 原本天賦卡的全部工作性質票數、AI 建議、新興產業收在同一張卡的摺疊裡
  // 血型只算半個（第二十八輪）：「1 個系統＋血型」，只有血型投的寫「只有血型」；兩個以上系統才是天賦（綠色）
  const voteList = h('ul', { class: 'reasons' }, r.ranked.map((n) => h('li', { class: n.count >= 2 ? 'tone-good' : 'tone-info' },
    h('b', { text: `${n.label}：` }),
    h('span', { class: 'count', text: n.count ? `${n.count} 個系統${n.blood ? '＋血型' : ''}` : '只有血型' }),
    h('span', { class: 'muted fine', text: n.count ? `（${sourceList(n.blood ? [...n.sources, n.blood] : n.sources)}）` : '（流行文化）' }))));
  const emList = h('div', { class: 'em-list' }, r.emerging.map((e) => h('details', { class: 'em' },
    h('summary', {}, h('b', { text: e.name }), h('span', { class: `em-level ${EM_FIT[e.level]}`, text: e.level })),
    h('p', { class: 'muted small', text: e.desc }),
    h('ul', { class: 'reasons' }, e.why.map((w) => h('li', { class: e.level === '要多花力氣' ? 'tone-info' : 'tone-good', text: w }))),
    // 看孩子：角色是長大以後的事，怎麼開始改講現在可以做的（emerging.js 的 kid）
    h('p', {}, h('b', { text: young ? '將來可以做的角色：' : `${who}可以做的角色：` }), h('span', { text: e.role })),
    h('p', {}, h('b', { text: young ? '現在可以做的：' : '怎麼開始：' }), h('span', { text: e.entry })))));
  function fitCard(res) {
    // 現在是學生、待業、全職照顧家庭、退休（狀態型）：深入說明不講談升遷、下班試做、在公司爭取（第四十九輪）
    const m = workFitReport({ career: r, quiz: p.quiz || null, pool: res.pool, name: who, young, old, age, status: res.from && res.from.status ? res.from.id : '' });
    // 長輩：講適合做什麼事（不是找什麼工作），不放 AI 時代的建議和新興產業（buildCareer 對長輩回空的）
    const fitTitle = old ? `${who}適合做什麼（深入說明）` : `${who}適合什麼工作（深入說明）`;
    if (!m) return h('section', { class: 'card', id: 'job-talent' }, h('h2', { text: fitTitle }), h('p', { class: 'warn', text: '這個人的生日資料不夠排盤：到「我的」補上生日後重新儲存。' }));
    return masterCard({
      title: fitTitle,
      // 期間寫在副標、不另外多一行「看的是」：這一頁有兩張老師卡，兩張都多一行就超過 5 屏（狀況填好、測驗做完的人）
      sub: `看${spanLine(m.points)}：${old ? '天賦、適合做的事' : '天賦、行業、工作'}`,
      span: false,
      // 沒有一型兩家同斷（split）時標「說法分散」，不用綠色（第二十九輪）
      badge: { text: m.badge, cls: m.split ? 'alt' : 'good' },
      verdict: m.verdict,
      points: m.points,
      why: m.why,
      whyTitle: '各系統怎麼說（依據）',
      remedies: m.remedies,
      remedyTitle: young ? '怎麼確認喜不喜歡' : old ? '怎麼確認做得開心' : '怎麼確認真的適合',
      extra: [
        // 說明照第二十七輪的算法：每一處依據投兩型，同一個系統投到同一型只算一票（以前寫「各投兩型」，紫微兩顆星、占星兩處其實投到四型）；
        // 血型只算半個（第二十八輪）
        h('details', { class: 'more', id: 'job-votes' }, h('summary', { text: `全部工作性質的票數（${r.ranked.length} 型）` }), voteList,
          // 紫微怎麼投票要講清楚（V2 B6：看官祿宮的三方四正）；大限、流年四化講的是時間，沒有算進天賦
          h('p', { class: 'hint', text: '八字（格局）、占星（天頂、太陽）、生命靈數，每一處各投兩型。紫微看官祿宮的三方四正（官祿、夫妻、財帛、命宮）：官祿宮的星 2 分，另外三宮的星 1 分，帶生年化祿、化權、化科的多 1 分，化忌少 1 分，最高的兩型得票，同分的都算；比重是本 App 訂的。同一個系統投到同一型，只算一票；兩個以上系統都投的才算天賦。大限、流年的四化講的是時間，只列在依據，不投票。血型是流行文化，也投兩型，但只算半個：靠血型湊成兩個的不算天賦。測驗不在這裡投票，另外和每個工作比。' })),
        r.aiAdvice ? h('p', { class: 'ai-box' }, h('b', { text: `AI 時代，${who}可以這樣做：` }), h('span', { text: r.aiAdvice.text })) : null,
        r.emerging.length ? h('details', { class: 'more' }, h('summary', { text: `新興產業適不適合${who}（${r.emerging.length} 個）` }), emList, h('p', { class: 'hint', text: young ? EMERGING_NOTE_YOUNG : EMERGING_NOTE })) : null,
      ],
      basis: basisOf(m),
      // 缺資料的提醒留在「看完整解讀」外面：它影響的是上面的結論
      notice: prof.missing.length ? [h('p', { class: 'warn', text: `補上這些資料會更準：${prof.missing.join('、')}。` })] : [],
      id: 'job-talent',
    });
  }

  // ── 工作運：未來 30 年
  const f = r.future;
  const decadeLines = [];
  // 大運的歲數照八字排法寫虛歲（和八字命盤的大運表一樣）
  const yunAge = (d) => {
    const y = prof.bazi && prof.bazi.yun ? prof.bazi.yun.list.find((x) => x.startYear === d.startYear) : null;
    return y ? `虛歲 ${y.startAge}–${y.endAge} 歲` : '';
  };
  // 孩子的大運、大限「現在」是童年那十年，講的卻是工作（跑業務、建立個人品牌）：不列，看時間軸 18 歲起的年份
  // 長輩的大運照長輩的十年講（career.js 的 old：重點、生活、留意），不寫「適合跑業務」「可以提早準備：組團隊」；
  // 大人的下一步大運從 60 歲以後才開始的也是（第三十二輪）
  if (!young && f.dayun && f.dayun.current) {
    const c = f.dayun.current;
    const ag = yunAge(c);
    const body = c.old ? `${c.life}${c.watch}` : `適合${c.do}；${c.watch}。`;
    decadeLines.push(h('li', { class: c.good ? 'tone-good' : 'tone-info' }, h('span', { class: 'sys sys-八字', text: '八字' }), h('span', { text: `現在（${c.startYear}–${c.endYear}${ag ? `，${ag}` : ''}${c.pending ? `；${c.pending}` : ''}）走「${c.shishen}」大運 ${c.ganzhi}：重點是${c.focus}。${body}${c.good ? `天干是${who}的喜用，這十年整體順。` : ''}` })));
  }
  if (!young && f.dayun && f.dayun.next) {
    const n = f.dayun.next;
    const ag = yunAge(n);
    const next = n.old ? `${n.focus}，${n.life}` : `${n.focus}，可以提早準備：${n.do}。`;
    decadeLines.push(h('li', { class: n.good ? 'tone-good' : 'tone-info' }, h('span', { class: 'sys sys-八字', text: '八字' }), h('span', { text: `${n.startYear} 年${ag ? `（${ag.replace(/–\d+ 歲$/, ' 歲')}）` : ''}起換「${n.shishen}」大運 ${n.ganzhi}：重點轉為${next}` })));
  }
  if (!young && f.decade && f.decade.current) decadeLines.push(h('li', { class: 'tone-info' }, h('span', { class: 'sys sys-紫微', text: '紫微' }), h('span', { text: `現在大限（${f.decade.current.ages}）走到「${f.decade.current.palace}」：${f.decade.current.focus}${f.decade.current.work}` })));

  // 升官年：近 5 年有就列出來；沒有就講要等到哪一年（使用者的原話：「沒有就要等到哪一年」）
  const promo = C.promotionOutlook(timeline, { late });
  const kindYear = (y) => `${ya(y.year)}${y.shishen}年`;
  // 孩子的年份從 18 歲起：「近 5 年」改講「18 歲起 5 年內」。
  // 排到 60 歲以後的年份不算升官年（第三十二輪）：範圍講「60 歲前」，60 歲前不到 5 年的連「近 5 年」也是
  const before60 = `${OLD_AGE} 歲前`;
  const near = (n) => (young ? `${ADULT} 歲起 ${n} 年內` : promo.untilOld && promo.workYears <= n ? before60 : `近 ${n} 年`);
  const span = (n) => (young ? `${ADULT} 歲起 ${n} 年` : `未來 ${n} 年`);
  const promoSpan = (n) => (promo.untilOld ? before60 : span(n));
  // 今年的流年快過完、跳過的今年本來會寫在最上面一句（時間軸那一列標了升官、衝或動）：講一句為什麼從明年看，
  // 不然和那一列打架（第四十一輪）。今年是升官年時，最上面一句講「還有」「別的」升官年
  const passedLine = (y, label) => `${ya(y.year)}標「${label}」，但流年到 ${y.year + 1} 年 2 月初就結束，${yearLeftWord(opts.today, y)}，所以從 ${ya(y.year + 1)}起看。`;
  const other = promo.passed && promo.passed.promo ? '別的' : '';
  const promoHead = !timeline.length ? ''
    : promo.soon.length ? `${near(promo.soonYears)}${other ? '還' : '就'}有升官年：${promo.soon.map(kindYear).join('、')}。`
      : promo.waitUntil ? `${near(promo.soonYears)}沒有${other}升官年，要等到 ${kindYear(promo.waitUntil)}。`
        : promo.fallback ? `${promoSpan(promo.span)}沒有${other}升官年；要動就挑衝的年份，最近的是 ${ya(promo.fallback.year)}。`
          : `${promoSpan(promo.span)}沒有${other}升官年，也沒有衝的年份：以累積實力、守住位子為主。`;
  const promoPassed = promo.passed ? passedLine(promo.passed, promo.passed.promo ? C.PROMO_KIND[promo.passed.promo].label : C.TIMELINE_MODE.go.label) : '';
  const promoRest = promo.all.filter((y) => !promo.soon.includes(y) && y !== promo.waitUntil);
  const promoMore = promoRest.length ? `之後的升官年：${promoRest.map(kindYear).join('、')}。` : '';
  // 沒填出生時間：第一個升官年是哪一年，各占幾成的出生時間
  const firstLine = (() => {
    if (!shares || !shares.first.size) return '';
    const where = shares.window ? '記得的時段裡，' : '';
    const rows = [...shares.first].sort((a, b) => (a[0] || 1e4) - (b[0] || 1e4));
    // 今年的流年快過完時，第一個升官年也從明年看（careerShares 的 late，第四十一輪）。有時辰排出來今年是升官年、被跳過的，
    // 照實寫從哪一年起、看到哪一年；沒有的話跳不跳過結果都一樣，不多寫
    const since = late && timeline[1] && shares.promo.get(timeline[0].year) ? `從 ${ya(timeline[1].year)}起，` : '';
    const range = promo.untilOld ? before60 : since ? `到 ${ya(timeline[timeline.length - 1].year)}` : `${timeline.length} 年內`;
    const nameOf = (yr) => (yr ? ya(yr) : `${range}都沒有的`);
    if (rows.length === 1 && rows[0][1] >= 0.995) return rows[0][0] ? `${where}${since}每個時辰的第一個升官年都是 ${ya(rows[0][0])}。` : `${where}每個時辰排出來都一樣：${since}${range}沒有升官年。`;
    return `${input.timeGuess ? '時辰是推測的' : '沒填出生時間'}，${since}第一個升官年看時辰：${where}${rows.map(([yr, x]) => `${nameOf(yr)}占${BV.shareWord(x)}`).join('、')}。`;
  })();
  // 老師總評上的短句，只有大人有：孩子的升官年從 18 歲起算、還早；長輩不講升官年，總評的重點已經點名哪一年適合開始新的事。
  // 沒填出生時間：升官年跟著時辰走，這一句幾成的時辰是這樣也要講（逐年的比例在工作運卡）
  function promoLineOf(seen) {
    const line = young || old ? '' : C.promoShort(promo, { birthYear: input.date.y, seen });
    const x = line && shares ? shares.first.get(promo.first ? promo.first.year : 0) || 0 : 1;
    return x >= 0.995 ? line : `${line.replace(/。$/, '')}（${input.timeGuess ? '時辰是推測的' : '沒填出生時間'}，${BV.shareWord(x)}的時辰是這樣）。`;
  }
  // 長輩：不講升官年，改講哪幾年適合開始新的事（和老師總評「適合開始新的事」同一個判斷：動的年份）。
  // 今年的流年快過完時從明年看（第四十一輪；總評第三十六輪起就從明年看，這一句還列今年，同一頁兩種說法）
  const goPassed = late && timeline[0].mode === 'go' ? timeline[0] : null;
  const goYears = timeline.filter((y) => y.mode === 'go' && y !== goPassed);
  const goHead = !timeline.length ? ''
    : goYears.length ? `未來 ${timeline.length} 年適合開始新的事：${goYears.map((y) => ya(y.year)).join('、')}。`
      : `未來 ${timeline.length} 年沒有${goPassed ? '別的' : '特別'}適合開始新事情的年份：照自己的步調過就好。`;
  const head = old ? goHead : promoHead;
  const summary = `${r.natures.map((n) => n.label).join('、')}；${head || timeline.slice(0, 3).map((y) => `${ya(y.year)}${modeOf(y)[y.mode].label}`).join('、')}`;
  const modeText = (M) => Object.values(M).map((x) => `${x.label}＝${x.text}`).join('；');
  // 大人的 30 年排到 60 歲以後：兩組講法都列（60 歲起是動、穩、守），升官年只算 60 歲前
  const someOld = !old && timeline.some((y) => y.old);
  const legend = old ? `${modeText(C.TIMELINE_MODE_OLD)}。`
    : `${modeText(C.TIMELINE_MODE)}。${modeText(C.PROMO_KIND)}（只算${someOld ? ` ${before60}` : ''}衝的年份）。${someOld ? `${OLD_AGE} 歲起：${modeText(C.TIMELINE_MODE_OLD)}。` : ''}`;
  const later = timeline.length > 10 ? timeline.slice(10) : [];
  const timelineCard = h('section', { class: 'card', id: 'job-timeline' },
    old ? cardHead(h, 'calendar', `做事的時機：${span(timeline.length || 10)}`, '動、穩、守：哪幾年適合開始新的事')
      : cardHead(h, 'calendar', `工作運：${span(timeline.length || 30)}`, '衝、穩、守、升官年：哪一年做什麼'),
    old && goHead ? h('div', { class: 'promo-box', id: 'job-go' }, h('p', { class: 'gold', text: goHead }),
      goPassed ? h('p', { class: 'say', text: passedLine(goPassed, C.TIMELINE_MODE_OLD.go.label) }) : null) : null,
    !old && promoHead ? h('div', { class: 'promo-box', id: 'job-promo' },
      h('p', { class: 'gold', text: promoHead }),
      promoPassed ? h('p', { class: 'say', text: promoPassed }) : null,
      promoMore ? h('p', { class: 'say', text: promoMore }) : null,
      firstLine ? h('p', { class: 'say', text: firstLine }) : null) : null,
    decadeLines.length ? h('ul', { class: 'reasons' }, decadeLines) : null,
    timeline.length ? timelineList : h('p', { class: 'muted', text: '時間軸需要八字：到「我的」確認生日資料。' }),
    later.length ? h('details', { class: 'more', id: 'job-years-later' },
      h('summary', { text: `再看後面 ${later.length} 年：${spanAge(later[0].year, later[later.length - 1].year, input.date.y)}` }), laterList) : null,
    h('p', { class: 'muted small', text: legend }),
    shares ? h('p', { class: 'muted small', text: `${input.timeGuess ? '時辰是推測的' : '沒填出生時間'}：${shares.window ? '記得的時段裡' : '一天'}每個時辰各排一次盤（交節氣那天，節氣前後分開排）。「出生時間：九成是${MODE.go.label}」＝九成的出生時間排出來，那一年都是${MODE.go.label}。` }) : null,
    shareFailed ? h('p', { class: 'warn', text: '各時辰的比例這次沒算出來；時間軸照常看，重新整理再試一次。' }) : null,
    h('p', { class: 'hint', text: old ? '和「人生時間軸」同一套：流年十神決定那一年的重點；順、偏順又有變動的訊號標「動」，偏守、守都標「守」。命理是參考，做得開心、量力而為最要緊。'
      : '和「人生時間軸」同一套：流年十神決定那一年工作的重點；順、偏順又有升遷或變動的訊號標「衝」，偏守、守都標「守」。命理是參考，真正決定方向的，是肯花時間累積的能力。' }));

  // 興趣與性格測驗：做完自動存；工作表單有沒存的變更就一起存（存檔會整頁重畫）
  const quizEl = quizCard({ p, who, ctx, today: opts.today, age, young, old, focus, pendingCareer: () => (JSON.stringify(clean()) !== JSON.stringify(savedOf()) ? sanitizeCareer(state) : null) });

  paintTargets();
  paintService();
  refresh();
  return [masterBox, formCard, fitBox, quizEl, ...[optionsBox, recBox, abilityBox, timelineCard].map(asProcess)];
}
