// 工作選單與換跑道：目前的工作、想做的工作（最多 3 個），依命盤算每個工作的適合程度，
// 給換跑道的難度、橋接工作、要補的能力、怎麼入行、AI 的影響、最適合轉換的年份，並直接指出想法裡可以修正的地方。
// 純函式，可在 Node 測試（tests/jobs.test.js）；畫面在 js/views/tool-career.js。
//
// 判斷依據：
// - 適合程度和「新興產業」同一套（emerging.js）：工作性質（八字格局、紫微官祿、星座、生命靈數、血型投票排出的前 4 名）
//   有沒有對上這個工作，加上這個工作的行業五行是不是這個人的喜用。
// - 選單有兩種：常見工作（寫得最細，軍職、擺攤這種官方分得太粗的再細分）和官方職業分類的全部 380 個細類
//   （occupations.js，使用者回饋「選單沒有包含全部」）。
//   兩種都能選、能比；官方職業的性質、五行、AI 影響是本 App 依小類歸類的，同一種工作沿用常見工作的寫法（like）。
// - 工作的性質、五行、AI 影響是本 App 依工作內容歸類的（2026 年台灣的情況），不是官方內容。
// - 換跑道的時機看人生時間軸（lifeline.js）：變動的訊號（傷官、七殺、偏印、食神、偏財年，沖月支，交大運，
//   生命靈數 1 的新循環）落在順的年份最好；要守的年份不建議裸辭。
// 文字不寫宿命、恐嚇、打包票的字（tests/wording.test.js）。
// 老師卡（careerMaster）和會進到老師卡的句子（careerPlan 的提醒、路線步驟）照 docs/specs/teacher-voice.md：
// 直接下斷語、不用猜測語和 App 腔；年份帶實歲「2027（37 歲）」，歲數只用 birthYear（國曆出生年），不知道就只寫年份。

import { SOC_NAMES, SOC_TREE, SOC_EDITION, MINOR, UNIT, SOC_OF, ALIASES, COMMON_ALIASES } from './occupations.js';
import { WAGE_ROWS, WAGE_FOR, NO_WAGE, WAGE_SOURCE, STALL_STATS, STALL_SOURCE } from './wages.js';
import { interestFit, personalityFit, eiOf, hollandCode, RIASEC } from './quiz.js';
import {
  norm, readinessOf, aiEaseOf, MIL_CIVIL, pensionOf, SERVICE_OF, asksService, RANKS,
} from './work-profile.js';
import { ageAt, yearAge, lifeAt, ADULT, OLD_AGE, SCHOOL_AGE, lateInYear, isKid, withTot } from './age.js';
import { worstOf, inOrder } from './levels.js';
import { natalSpan, yearSpan, withSpan, YEAR_RULE } from './span.js';

export { SOC_TREE, SOC_EDITION, WAGE_SOURCE, STALL_SOURCE };

/** 十一種工作性質（career.js 各系統投票、新興產業、工作選單共用） */
export const NATURES = {
  manage: { label: '管理決策型', desc: '帶團隊、做決定、對結果負責。', jobs: ['主管', '經營者', '專案經理', '店長'], edge: '能扛責任、看全局', trap: '一個人扛太多，忘了授權' },
  expert: { label: '專業技術型', desc: '把一門技術做深，靠專業吃飯。', jobs: ['工程師', '技師', '醫事人員', '會計師', '設計師'], edge: '專精、可靠、越做越值錢', trap: '只顧技術，忽略溝通與包裝' },
  create: { label: '創意表達型', desc: '用作品、內容、表演說話。', jobs: ['設計', '內容創作', '行銷企劃', '表演', '教學'], edge: '點子多、有感染力', trap: '靈感來去不定，要靠紀律收尾' },
  sales: { label: '業務開拓型', desc: '接觸人、談判、開發市場。', jobs: ['業務', '通路開發', '房仲', '保險', '貿易'], edge: '敢開口、反應快、會看人', trap: '業績起伏大，要有存糧' },
  stable: { label: '穩定制度型', desc: '有規則、有保障，能長期累積。', jobs: ['公職', '行政', '銀行', '大企業內勤', '品管'], edge: '穩定、細心、值得信任', trap: '太求安穩，錯過轉換的時機' },
  care: { label: '助人服務型', desc: '照顧、教育、陪伴別人。', jobs: ['醫護', '社工', '老師', '諮商', '客服', '長照'], edge: '有同理心、讓人安心', trap: '把別人的情緒都扛在身上' },
  research: { label: '研究分析型', desc: '找答案、做判斷、寫報告。', jobs: ['研究員', '分析師', '工程師', '顧問', '法務'], edge: '邏輯清楚、判斷準', trap: '想太久才動，或不擅長推銷自己' },
  free: { label: '自由獨立型', desc: '自己安排時間與節奏。', jobs: ['自由接案', '創業', '網路經營', '個人工作室'], edge: '自主、有彈性、能開創', trap: '收入不穩，要自己建立紀律與保障' },
  finance: { label: '理財經營型', desc: '跟錢、資源與數字打交道。', jobs: ['財務', '金融', '投資', '會計', '經營管理'], edge: '對數字敏感、懂得配置資源', trap: '太看重短期報酬' },
  mobile: { label: '變動移動型', desc: '常出差、換環境、跑外勤。', jobs: ['外勤業務', '旅遊業', '物流', '記者', '外派'], edge: '適應快、見識廣', trap: '定不下來，累積不夠' },
  public: { label: '公眾溝通型', desc: '面對群眾、建立形象。', jobs: ['公關', '媒體', '主持', '講師', '品牌經營'], edge: '表達力強、有舞台魅力', trap: '太在意別人的評價' },
};

/**
 * 學齡前（未滿 6 歲）每一型平常陪著玩什麼：寫具體的一件事，不寫「用得到「邏輯清楚」的活動」這種爸媽不知道要做什麼的話。
 * 10 個月和 5 歲都用得上：不寫只適合某個月齡的玩具；句尾不含句號（接在「平常陪著玩：」後面）
 */
export const TOT_PLAY = {
  manage: '先玩哪一樣讓孩子選，玩的時候讓孩子帶頭、大人跟著做',
  expert: '積木、套圈、配對這類動手的玩具',
  create: '塗鴉、唱歌、編故事輪著來，畫好的貼在牆上',
  sales: '常帶出門，跟鄰居、親友打招呼、說說話',
  stable: '玩具有固定的家，玩完大人帶著一起放回去',
  care: '請孩子幫忙拿東西、陪大人澆花，做到了就說謝謝',
  research: '問什麼都陪著找答案，圖畫書多備幾本',
  free: '玩什麼、怎麼玩都讓孩子自己來，大人在旁邊看著',
  finance: '積木、水果拿來數一數、分一分',
  mobile: '常帶去公園、動物園，沒去過的地方先繞一圈',
  public: '唱歌、跳舞、說故事，家人當觀眾',
};

/**
 * 學齡前講給孩子聽的工作：路上、圖畫書裡看得到的人，不用分數最高的那一份。
 * 2027-01-02 用 60 位虛構的小小孩重現：「用孩子聽得懂的話，講「殯葬及有關工作人員」每天在做什麼：當故事說」，
 * 還挑到典當、稅務人員、家畜飼育（綜合推薦收了官方的 380 種職業）
 */
export const TOT_STORY = {
  manage: ['船長', '店長'],
  expert: ['修車師傅', '木工師傅'],
  create: ['畫家', '麵包師傅'],
  sales: ['賣菜的攤販', '店員'],
  stable: ['郵差', '圖書館員'],
  care: ['護理師', '消防員'],
  research: ['醫生', '科學家'],
  free: ['農夫', '攝影師'],
  finance: ['銀行行員', '收銀員'],
  mobile: ['公車司機', '火車駕駛'],
  public: ['歌手', '主持人'],
};

/**
 * 六十歲以上（age.js 的 OLD_AGE）每一型怎麼用。do：想找點事做（兼差、志工、幫家裡的忙）時最順手的事，接在「想找點事做就…」後面；
 * trap：長輩這一型要防的（大人版講業績起伏、錯過轉換的時機、收入不穩）；tip：老師叮嚀，照天賦換，不是每張同一句；
 * 叮嚀緊接在斷語（do）後面，不重講 do 的字（以前自由獨立型兩句都寫「時間自己排」）。
 * 2026-12-18 第三十一輪：工作頁看 78 歲的姑婆（虛構）寫「2031（83 歲）是轉換的好時機」「轉行也可以考慮：「AI 工程師」」
 * 「面試、寫履歷、談升遷時，把「邏輯清楚、判斷準」講具體」。天賦怎麼判照舊，只換怎麼用（和綜合解讀的長輩版同一個講法）。
 */
export const OLD_NATURE = {
  manage: { do: '出面張羅社區、社團、宗親會的事，拿主意、分派工作', trap: '一個人扛太多，忘了交給年輕人', tip: '大方向自己定，跑腿的事放手給年輕人。' },
  expert: { do: '把拿手的技術教給晚輩，或接一點修理、手作的工作', trap: '只顧著做，訣竅沒傳下去', tip: '訣竅寫成步驟、留下筆記，手藝才傳得下去。' },
  create: { do: '寫書法、畫畫、唱歌、做手作，作品送人或擺出來', trap: '靈感來了做一半就放著', tip: '一件作品做完再開下一件，留下來的都是紀念。' },
  sales: { do: '出面張羅社區活動、廟會、市集這類要跟人打交道的事', trap: '答應的事太多，把自己累壞', tip: '答應別人之前先看自己的行程，量力而為。' },
  stable: { do: '管家裡的帳、整理文件，或排固定班表的志工', trap: '太求安穩，新的事都不敢試', tip: '固定的事照表做，每年也試一件新鮮事。' },
  care: { do: '當志工、陪伴長輩、照顧孫子，做幫得上別人的事', trap: '把別人的事都扛在身上', tip: '幫人之前先顧好自己，累了就說。' },
  research: { do: '查資料、比價、幫家人拿主意，上課學新東西', trap: '想太久才動手', tip: '查到八成就下決定，不追求完美的答案。' },
  free: { do: '接一點零工、當顧問，或自己安排旅行，時間自己排', trap: '想做就做，作息跟著亂掉', tip: '自由歸自由，吃飯、睡覺照樣固定。' },
  finance: { do: '管家裡的帳，把存款、保單整理清楚', trap: '太在意得失，被高報酬的說法吸引', tip: '錢放在穩當的地方，有人推銷高報酬，先問過家人。' },
  mobile: { do: '常出門走動：導覽解說、社區巡守、跟團旅行', trap: '跑太多地方，體力透支', tip: '出門的行程排寬鬆，回來留一天休息。' },
  public: { do: '上台、主持、說故事，社區活動、樂齡班都用得上', trap: '太在意別人的評價', tip: '上台講自己熟的事，講得開心最重要。' },
};

/**
 * 工作性質的依據列成一句：平常用「、」；同一個系統有兩處（「紫微：官祿宮太陽、巨門」）時系統之間改用「；」，
 * 不然「…太陽、巨門、占星：天頂…」分不出哪幾個是同一個系統的（第二十七輪）
 */
export const sourceList = (sources) => sources.join(sources.some((s) => s.includes('、')) ? '；' : '、');
/**
 * 「…都指向這一型。」（第二十七輪）：依據最後是數字（「生命靈數 8」）時空一格再接中文，不寫成「生命靈數 8都指向」；
 * 「都」看有幾處依據（bases）：同一個系統兩處會合成一條，條數是 1 也要說「都」；自己組的資料沒有這欄時一條算一處。
 * 血型（top.blood）是流行文化、只算半家，不和命理的依據並列：放在後面講「血型也這樣說」（第二十八輪）。
 * pointing 是前半段，沒有兩家同斷時（splitPoint）接型名：「八字：偏印格指向專業技術型」（第二十九輪）
 */
const pointing = (n) => {
  const list = sourceList(n.sources);
  return `${/[0-9A-Za-z]$/.test(list) ? `${list} ` : list}${(n.bases ?? n.sources.length) > 1 ? '都' : ''}指向`;
};
const pointsTo = (top) => `${pointing(top)}這一型${top.blood ? '，血型也這樣說' : ''}。`;

/** AI 影響：0＝低（靠人際、體力、現場判斷），1＝中（工作方式會被改變），2＝高（例行的部分容易被自動化） */
export const AI_LEVEL = ['低', '中', '高'];
const AI_NOTE = [
  'AI 取代不了這份工作的核心（現場判斷、人際信任、手藝，或是打造 AI 本身）；用 AI 處理文書和查資料，把時間留給專業。',
  '工作方式會被 AI 改變：會用 AI 的人效率高很多，越早把 AI 用進日常工作越吃香。',
  '例行的部分容易被 AI 自動化：要在這行長久，往需要判斷、溝通、客製的那一端走，或成為設計自動化流程的人。',
];

// 60 歲以上（第三十四輪）：不講「要在這行長久」「越早把 AI 用進日常工作越吃香」（那是要在職場拚下去的人的做法），
// 講做這件事時 AI 幫得上什麼、哪一部分留給自己做
const AI_NOTE_OLD = [
  'AI 取代不了這件事的核心（現場判斷、人際信任、手藝，或是打造 AI 本身）；查資料、寫文書可以請 AI 幫忙。',
  '做法會被 AI 改變：會用 AI 的人做起來輕鬆很多，先學會用手機問 AI、查資料。',
  '例行的部分 AI 做得來：挑需要和人互動、靠經驗判斷的部分來做。',
];

// 學齡前（2027-01-02）：不講「把時間留給專業」「要在這行長久」（那是已經在做這份工作的人的做法），只講孩子長大時這一行會怎麼變
const AI_NOTE_TOT = [
  'AI 取代不了這份工作的核心（現場判斷、人際信任、手藝，或是打造 AI 本身）：孩子長大時一樣要靠人做。',
  '工作方式會被 AI 改變：孩子長大時，這份工作的做法會和現在不一樣。',
  '例行的部分容易被 AI 自動化：孩子長大時，這一行留下來的是要判斷、要跟人溝通的部分。',
];

/** 這份工作和 AI 的關係（給畫面用）；old＝看 60 歲以上的人，tot＝學齡前 */
export const aiNoteOf = (job, old = false, tot = false) => (tot ? AI_NOTE_TOT : old ? AI_NOTE_OLD : AI_NOTE)[job.ai];

const j = (id, name, natures, wx, skills, entry, ai, status = false) => ({ id, name, natures, wx, skills, entry, ai, status, long: LONG_TRAINING[id] || null });
// 要相關科系加國考（或師資培育加教甄）、養成期好幾年的工作：30 歲以上不放進「你可能沒想到的」推薦；自己選了就提醒養成期
const LONG_TRAINING = { doctor: 'exam', nurse: 'exam', pharmacist: 'exam', therapist: 'exam', nutritionist: 'exam', psych: 'exam', lawyer: 'exam', medtech: 'exam', teacher: 'teach', mil_pilot: 'flight',
  // 軍職只能從志願役或軍校進去：限制是招募年齡，不是養成期（41 歲的平民曾被推「軍職：醫務、衛勤」綜合 89 分）
  ...Object.fromEntries(['mil_comm', 'mil_admin', 'mil_logi', 'mil_fin', 'mil_pol', 'mil_med', 'mil_eng', 'mil_mech', 'mil_avia', 'mil_ship', 'mil_intel', 'mil_combat', 'mil_train'].map((id) => [id, 'enlist'])) };
// 養成期的說法：官方職業裡還有研究所、飛行訓練、司法官考試這幾種，全講成「國考」會講錯（機師、物理學家不考國考）
const LONG_TEXT = { exam: '要相關科系和國考', teach: '要修師資培育、考教師資格和教甄', grad: '通常要研究所以上學歷', flight: '要飛行訓練和檢定', judge: '要法律系、司法官考試和受訓', young: '要從小培訓、二十幾歲就要有成績',
  enlist: '要從志願役或軍校進去，招募年齡上限多半是 32 歲（在營、後備役士兵報預官預士班到 35 歲）' };
// 志願士兵 18～32 歲（志願士兵選訓實施辦法）、預官預士班一般 20～32 歲（國防部考選計畫）；海巡岸巡、艦艇另外有特考，不在這裡擋
export const ENLIST_MAX = 32;
/** 這個年紀從頭進去已經不實際：30 歲以上不推要從頭讀科系、考國考、從小培訓的；軍職看招募年齡，已經在軍中的人換專長不受影響 */
const tooLate = (job, age, service) => !!job.long && age !== null && (job.long === 'enlist' ? service !== 'mil' && age > ENLIST_MAX : age >= 30);

export const JOB_GROUPS = [
  { id: 'tech', name: '科技資訊', jobs: [
    j('swe', '軟體工程師', ['expert', 'research'], ['水', '火'], '程式設計、系統思考、持續學新技術', '線上課程加上自己做 2～3 個作品放上 GitHub；職訓局、資策會的轉職班也是常見管道。', 1),
    j('data', '資料分析師', ['research', 'expert'], ['水', '金'], 'Excel 與 SQL、統計、把數字講成故事', '先用 Excel、SQL 分析現在工作的資料，做出一份報告當作品。', 1),
    j('ai_eng', 'AI 工程師', ['expert', 'research'], ['火', '水'], 'Python、機器學習、資料處理', '先會寫 Python、做一個 AI 應用的小專案；「會把 AI 用進產品」的人比「從頭訓練模型」的人更多公司要。', 0),
    j('security', '資安工程師', ['research', 'expert'], ['金', '水'], '網路與系統、細心、攻防思維', '從網路與系統基礎、入門證照開始，參加資安社群與競賽累積實作。', 0),
    j('it_admin', 'IT 系統管理', ['expert', 'stable'], ['水', '金'], '電腦網路維護、排除問題、耐心', '考網路或雲端的入門證照，從公司內部 IT 支援做起。', 1),
    j('product', '產品經理', ['manage', 'research'], ['水', '火'], '需求分析、溝通協調、排優先順序', '在現職主動接需求整理和專案協調，累積「把東西做出來」的案例。', 1),
    j('tester', '軟體測試', ['stable', 'research'], ['水', '金'], '細心、找問題、寫測試案例', '從手動測試做起，學自動化測試工具，就能往測試工程師走。', 2),
    j('uiux', 'UI／UX 設計師', ['create', 'research'], ['火', '水'], '使用者研究、介面設計、Figma', '做 3 個重新設計的作品案例（問題 → 研究 → 設計），放上作品集。', 1),
    // 用自然語言叫 AI 寫程式（使用者回饋：現在做 App 的門檻很低）。門檻低的是「做出能用的東西」，被錄用仍要基本功
    j('ai_builder', 'AI 應用開發（用說的做 App、自動化）', ['create', 'expert'], ['火', '水'], '把需求講清楚、用 AI 工具做出原型、測試修正、資安概念', '用 AI 工具（用自然語言描述需求）做出 2～3 個解決真實問題的小工具當作品，再接小案或在現職推動數位化。', 0),
  ] },
  { id: 'semi', name: '半導體與製造', jobs: [
    j('process', '製程／設備工程師', ['expert', 'research'], ['火', '金'], '理工基礎、問題分析、能輪班', '理工科系直接應徵；非本科可以從技術員做起、在職進修。', 1),
    j('qa', '品保／品管', ['stable', 'research'], ['金', '土'], '細心、標準流程、看懂數據', '考品管相關證照，從檢驗員做起。', 1),
    j('pmc', '生產管理', ['manage', 'stable'], ['土', '金'], '排程、跨部門協調、抓交期', '從生管助理或物管做起，熟悉 ERP 系統。', 1),
    j('operator', '技術員／作業員', ['stable', 'expert'], ['金', '火'], '穩定、守規則、能輪班', '直接應徵，工廠多有在職訓練；想往上走就進修、考證照。', 2),
    j('hw_rd', '硬體研發工程師', ['expert', 'research'], ['火', '金'], '電子電路、實驗、除錯', '電子電機背景直接切入；其他背景可以先從測試工程師開始。', 0),
  ] },
  { id: 'biz', name: '經營管理與行政', jobs: [
    j('owner', '經營者／老闆', ['manage', 'free'], ['土', '火'], '決策、找人、管錢、承擔風險', '先在現職學會帶團隊和看損益；小規模試營運，確定有人買單再放大。', 0),
    j('manager', '主管／經理', ['manage', 'stable'], ['土', '金'], '帶人、目標管理、向上溝通', '在現職主動帶新人、帶小專案，讓主管看到帶人的能力。', 0),
    j('project', '專案經理', ['manage', 'research'], ['土', '水'], '規劃、時程、風險控管、溝通', '先在現職負責一個跨部門的小專案；想加分可以考專案管理證照。', 1),
    j('admin', '行政／助理', ['stable', 'care'], ['土', '木'], '細心、文書處理、協調', '熟練 Office 和 AI 工具，從行政助理做起。', 2),
    j('cs', '客服', ['care', 'stable'], ['水', '土'], '耐心、溝通、情緒穩定', '從電話或線上客服做起；會用 AI 客服工具、能處理複雜客訴的人比較不會被取代。', 2),
    j('hr', '人資', ['care', 'stable'], ['木', '土'], '招募、勞動法規、溝通、保密', '考就業服務相關證照，從招募專員做起。', 1),
    j('purchase', '採購', ['finance', 'sales'], ['金', '土'], '議價、供應商管理、成本概念', '從採購助理做起，熟悉品項和成本結構。', 1),
  ] },
  { id: 'sales', name: '業務與行銷', jobs: [
    j('sales', '業務', ['sales', 'mobile'], ['水', '土'], '敢開口、抗壓、經營關係', '選一個熟悉的產品領域，從業務助理或內勤業務開始。', 0),
    j('marketing', '行銷企劃', ['create', 'sales'], ['水', '火'], '企劃、文案、看數據', '幫小品牌或自己的帳號做一個完整的行銷案，用數字證明成果。', 1),
    j('ecom', '電商／網路營運', ['sales', 'free'], ['水', '土'], '選品、廣告投放、看數據', '先用小額資金開一個賣場，或接代營運的小案，學會看轉換率。', 1),
    j('pr', '公關', ['public', 'create'], ['水', '火'], '人脈、危機處理、寫新聞稿', '從公關公司助理或企業品牌部做起。', 1),
    j('retail', '門市人員', ['sales', 'care'], ['土'], '服務、銷售、排班彈性', '直接應徵，連鎖品牌多有完整訓練；做得好可以往店長、區經理走。', 1),
    j('realestate', '房仲', ['sales', 'mobile'], ['土'], '開發客源、熟悉區域、耐心', '考不動產營業員證照，進有新人訓練的房仲公司。', 0),
    j('insurance', '保險業務', ['sales', 'care'], ['土', '金'], '經營人脈、說明商品、長期服務', '考保險業務員證照，選培訓完整的公司。', 0),
  ] },
  { id: 'finance', name: '金融與財會', jobs: [
    j('accountant', '會計', ['finance', 'stable'], ['金', '土'], '細心、帳務、稅法', '考記帳士或會計相關證照，從會計助理做起。', 2),
    j('finance_mgr', '財務', ['finance', 'manage'], ['金'], '資金規劃、財報分析、風險', '先熟悉財報分析，從會計或財務助理往上走。', 1),
    j('tax', '記帳士／稅務', ['finance', 'expert'], ['金', '土'], '稅法、帳務、細心', '考記帳士，先在記帳士事務所累積實務。', 2),
    j('banker', '銀行行員', ['stable', 'finance'], ['金'], '服務、細心、法規', '考金融基礎證照，應徵銀行的儲備人員。', 2),
    j('advisor', '理財顧問', ['finance', 'sales'], ['金', '水'], '金融商品知識、建立信任', '考證券、投信投顧、理財規劃相關證照。', 1),
    j('analyst', '投資分析', ['research', 'finance'], ['金', '水'], '產業研究、財報、判斷力', '從研究助理做起，寫產業分析報告累積作品。', 1),
  ] },
  { id: 'creative', name: '設計與創意', jobs: [
    j('graphic', '平面設計', ['create', 'expert'], ['火', '木'], '美感、排版、軟體操作', '作品集最重要：做 10 件作品（品牌、海報、社群圖）。', 2),
    j('interior', '室內設計', ['create', 'expert'], ['木', '土'], '空間規劃、繪圖、溝通預算', '學 CAD 和 3D 繪圖，從設計助理做起，考室內裝修相關證照。', 1),
    j('video', '影音剪輯', ['create', 'expert'], ['火', '水'], '剪輯、節奏感、說故事', '幫自己或朋友剪 10 支影片當作品，接小案累積。', 2),
    j('illustrator', '插畫家', ['create', 'free'], ['火', '木'], '繪畫、風格、經營作品集', '先在社群固定發表作品累積風格和粉絲，再接案或做周邊商品。', 2),
    j('game', '遊戲企劃／美術', ['create', 'expert'], ['火'], '遊戲設計、美術或企劃能力、作品集', '做一個小遊戲或一組美術作品放上作品集，參加 Game Jam 認識同好。', 1),
    j('photographer', '攝影師', ['create', 'free'], ['火'], '構圖、光線、經營客源', '先拍一個主題（人像、商品、婚禮）做出風格，再接案。', 1),
    j('creator', '內容創作者／自媒體', ['create', 'public'], ['火', '水'], '選題、持續產出、經營粉絲', '選一個能長期講的主題，固定頻率發 3 個月看數據；先兼職。', 1),
    j('editor', '文字編輯／文案', ['create', 'research'], ['木', '水'], '文字能力、邏輯、校對', '把文章放在網路上累積作品，接文案小案。', 2),
  ] },
  { id: 'edu', name: '教育', jobs: [
    j('teacher', '學校老師', ['care', 'public'], ['木'], '教學、班級經營、耐心', '修教育學程、考教師資格和教甄；也可以先做代理代課。', 0),
    j('tutor', '補教／家教', ['care', 'free'], ['木'], '把觀念講清楚、帶出成績', '先從家教或補習班助教做起，累積口碑。', 1),
    j('trainer', '企業講師', ['public', 'care'], ['木', '火'], '專業、表達、課程設計', '把自己的專業做成一門小課，先在公司內部或社群試教。', 1),
    j('researcher', '研究人員', ['research', 'expert'], ['木', '水'], '研究方法、寫報告、耐得住', '研究所學歷常是門檻；也可以從研究助理做起。', 1),
    j('preschool', '幼教／保母', ['care', 'stable'], ['木', '土'], '耐心、照顧技能、安全意識', '考保母或幼教相關證照。', 0),
  ] },
  { id: 'health', name: '醫療與照護', jobs: [
    j('doctor', '醫師', ['expert', 'care'], ['木'], '醫學專業、判斷、抗壓', '醫學系和國考，養成期長。', 0),
    j('nurse', '護理師', ['care', 'expert'], ['木', '土'], '照護技能、細心、抗壓', '護理科系和護理師國考。', 0),
    j('pharmacist', '藥師', ['expert', 'care'], ['木'], '藥學專業、細心', '藥學系和藥師國考。', 1),
    j('therapist', '物理／職能治療師', ['care', 'expert'], ['木', '土'], '專業評估、耐心、體力', '物理治療或職能治療科系，再考國考。', 0),
    j('medtech', '醫檢師', ['expert', 'research'], ['木', '金'], '檢驗技術、細心、品質管理', '醫學檢驗科系和國考。', 1),
    j('caregiver', '照顧服務員', ['care', 'stable'], ['土', '木'], '耐心、體力、同理心', '上照顧服務員訓練課程、考證照最快。', 0),
    j('nutritionist', '營養師', ['care', 'research'], ['木', '土'], '營養專業、衛教溝通', '營養相關科系和國考。', 1),
  ] },
  { id: 'mind', name: '心理與社會服務', jobs: [
    j('psych', '心理師／諮商', ['care', 'research'], ['木', '水'], '傾聽、專業訓練、自我照顧', '心理相關研究所和國考；可以先在社福機構、志工累積助人經驗。', 0),
    j('social', '社工', ['care', 'public'], ['木', '土'], '個案管理、連結資源、韌性', '社工系或學分班，考社工師。', 0),
  ] },
  { id: 'public', name: '公職與法律', jobs: [
    j('civil', '公務員', ['stable', 'care'], ['金', '土'], '守法規、穩定、文書', '考高普考或特考，選一個類科長期準備。', 1),
    j('translator', '翻譯／口譯', ['expert', 'research'], ['水', '木'], '外語、專業領域知識、細心', '選一個專業領域（法律、醫學、科技）做深；機器翻譯越來越強，專業和口譯比一般筆譯有競爭力。', 2),
    j('lawyer', '律師／法務', ['research', 'expert'], ['金'], '法律專業、邏輯、文字', '法律系和律師考試；企業法務可以從法務助理做起。', 1),
    j('police', '警消／軍職', ['stable', 'mobile'], ['金', '火'], '體能、紀律、團隊', '考警專、消防特考，或報考軍職。', 0),
  ] },
  { id: 'service', name: '餐飲旅宿與生活服務', jobs: [
    j('chef', '廚師／烘焙', ['expert', 'create'], ['火'], '手藝、體力、穩定出品', '上職訓或烘焙課、考技術士證照，從學徒做起。', 0),
    j('barista', '咖啡師／飲料', ['expert', 'care'], ['火', '水'], '手藝、穩定出品、服務', '上咖啡課程、考咖啡師證照，從店員做起。', 0),
    j('event', '活動企劃／婚禮顧問', ['create', 'manage'], ['火', '土'], '企劃、協調廠商、臨場應變', '從活動公司助理做起，幫朋友辦活動累積作品。', 0),
    j('restaurant', '餐飲經營', ['manage', 'sales'], ['火', '土'], '成本控管、帶人、行銷', '先在餐廳做一兩年學營運，再小規模試做（市集、快閃店）。', 0),
    j('hotel', '飯店／旅遊業', ['care', 'mobile'], ['水', '土'], '服務、語言、應變', '從櫃台、領隊或導遊證照開始。', 1),
    j('beauty', '美容美髮美甲', ['create', 'care'], ['火'], '手藝、美感、經營熟客', '上專業課程考證照，從助理做起。', 0),
    j('fitness', '健身教練', ['care', 'public'], ['火', '木'], '運動專業、帶人、經營學員', '考教練證照，從健身房兼職教練做起。', 0),
  ] },
  { id: 'engineering', name: '工程與技術', jobs: [
    j('civil_eng', '土木／建築', ['expert', 'manage'], ['土'], '工程專業、現場管理', '相關科系、考技師或建築師；也可以從工地助理開始。', 1),
    j('electrician', '水電／冷氣技師', ['expert', 'free'], ['火', '水'], '技術、安全、體力', '上職訓課程、考技術士證照，跟著師傅學。', 0),
    j('mechanic', '汽機車維修', ['expert', 'stable'], ['金'], '機械技術、診斷', '考汽車修護證照；電動車維修是新的需求。', 0),
    j('machinist', '機械技師', ['expert', 'research'], ['金'], '機械原理、操作與維修', '職訓和證照，從技術員做起。', 1),
  ] },
  { id: 'logistics', name: '物流交通', jobs: [
    j('logistics', '物流倉儲', ['stable', 'mobile'], ['水', '土'], '流程、細心、體力', '從倉管或物流助理做起，熟悉系統。', 1),
    j('trade', '國際貿易／報關', ['sales', 'mobile'], ['水', '金'], '外語、貿易流程、談判', '考國貿或報關相關證照，從貿易助理做起。', 1),
    j('driver', '司機／外送', ['mobile', 'free'], ['水'], '駕駛、時間管理', '考相關駕照；外送平台門檻低但保障少，保險和存糧要自己規劃。', 1),
    j('aviation', '空服／地勤', ['care', 'mobile'], ['水', '金'], '語言、服務、體力', '加強英文、準備航空公司招考。', 0),
  ] },
  { id: 'arts', name: '藝術與表演', jobs: [
    j('performer', '演藝／表演', ['public', 'create'], ['火'], '表現力、抗壓、經營形象', '先從劇團、活動主持、素人表演累積經驗。', 0),
    j('musician', '音樂工作', ['create', 'free'], ['火', '水'], '專業技藝、創作、經營演出', '持續演出和發表作品，兼教學穩定收入。', 1),
    j('writer', '作家', ['create', 'research'], ['木', '水'], '寫作、長期累積、自己的觀點', '持續在網路發表，投稿文學獎或出版社。', 1),
  ] },
  { id: 'nature', name: '農業與寵物', jobs: [
    j('farmer', '農業', ['stable', 'free'], ['土', '木'], '耐心、體力、經營銷售', '參加青農培訓，先到農場打工學。', 0),
    j('pet', '寵物美容與照護', ['care', 'create'], ['木', '土'], '耐心、照護技能', '上寵物美容課程考證照，從助理做起。', 0),
  ] },
  { id: 'freelance', name: '自由業與創業', jobs: [
    j('freelancer', '自由接案', ['free', 'expert'], ['水', '火'], '專業、自律、開發客源', '先在下班時間接 1～2 個小案，案源穩定再轉全職。', 1),
    j('startup', '創業', ['free', 'manage'], ['火', '土'], '找市場、找錢、找人、扛風險', '先用最小成本驗證有人買單，保留一年生活費。', 0),
    j('shop', '開小店', ['free', 'sales'], ['土', '火'], '選址、成本、服務', '先到同類店家工作或擺市集測試，再租店面。', 0),
  ] },
  // 擺攤、小販（使用者回饋：「街頭小販有很多種，目前都沒有區分，這樣算起來準嗎？」）。官方只分三類：
  // 5211 攤販及市場銷售＝固定攤位（夜市、市集、菜市場）、5212 街頭餐飲＝賣吃的、9402 街頭非餐飲小販＝沒有固定攤位、沿街叫賣。
  // 但賣什麼決定行業五行（布料屬木、金屬屬金、電器和娛樂屬火、陶瓷雜貨屬土、水族飲料屬水），也決定靠的是開口推銷、
  // 手藝還是作品——命理天賦（五行）、興趣和性格（工作性質）的分數都會差很多，所以照「賣什麼」細分，官方代碼照實對（SOC_OF）。
  // 收入沒有調查數字（自己做生意），高中低是本 App 的估計：熱門品項、吃的喝的估中等，其他估偏低
  { id: 'vendor', name: '擺攤與小販（照賣什麼分）', jobs: [
    j('stall_wear', '擺攤：服飾、包包、鞋子', ['sales', 'free'], ['木'], '挑貨眼光、穿搭建議、進貨與庫存、議價', '先跟批發商小量進貨，在週末市集或網路試賣；夜市固定攤位多半要排隊、抽籤或頂讓，先租短期攤位試水溫。', 0),
    j('stall_jewelry', '擺攤：飾品、配件、眼鏡手錶', ['sales', 'free'], ['金'], '選品眼光、陳列、介紹材質、進貨與庫存', '從飾品批發小量進貨，在週末市集試賣；想做自己的款式可以學串珠、金工。', 0),
    j('stall_3c', '擺攤：3C 配件、電器小物', ['sales', 'expert'], ['火'], '產品知識、現場示範、售後處理、比價進貨', '先到 3C 配件店工作，熟悉產品和批貨管道，再小量進貨擺攤；會貼膜、簡單維修能提高客單價。', 0),
    j('stall_goods', '擺攤：生活雜貨、玩具、陶瓷', ['sales', 'free'], ['土'], '選品、陳列、進貨與庫存、招呼客人', '從批發市場小量進貨，先在市集或菜市場周邊試賣，看哪些東西賣得動再加量。', 0),
    j('stall_plant', '擺攤：花卉植栽、蔬果農產', ['sales', 'mobile'], ['木'], '照顧植物或保鮮、早起進貨、體力、經營熟客', '從花市、果菜市場批貨，或跟農友合作代售；早市、假日花市是常見的起點。', 0),
    j('stall_pet', '擺攤：水族、寵物用品', ['sales', 'care'], ['水'], '照顧活體的知識、衛生、介紹用法', '先到水族館或寵物用品店工作，學照顧和進貨；擺攤以用品、小魚水草為主（賣貓狗要有特定寵物業許可）。', 0),
    j('stall_game', '夜市遊戲攤（套圈圈、射氣球、撈金魚）', ['public', 'free'], ['火'], '炒熱氣氛、招呼人群、獎品成本控管', '先到夜市遊戲攤幫忙，學獎品配置和成本；夜市攤位多半要排隊、抽籤或頂讓。', 0),
    j('stall_craft', '市集手作、文創（賣自己做的東西）', ['create', 'free'], ['木', '火'], '手藝、設計、拍照與社群經營、定價', '先做出 10～20 件作品，在週末創意市集試賣、看客人反應；同時經營 IG 或網路商店，市集帶客、網路回購。', 0),
    j('stall_food', '小吃攤、餐車（臭豆腐、章魚燒、雞排…）', ['expert', 'free'], ['火', '土'], '拿手餐點、出餐速度、成本控管、食品衛生', '先在同類小吃店打工學手藝和流程，再從市集、夜市短期攤位或餐車試賣；各縣市對攤販、食品衛生有規定，開賣前先問清楚。', 0),
    j('stall_drink', '飲料、冰品攤（手搖飲、果汁、剉冰、豆花）', ['expert', 'free'], ['水', '火'], '調配手藝、出杯速度、成本控管、食品衛生', '先到飲料店、冰店學調配和流程，再從市集、活動的短期攤位試賣；各縣市對攤販、食品衛生有規定，開賣前先問清楚。', 0),
    j('hawker', '流動叫賣（玉蘭花、口香糖、氣球、雨傘）', ['sales', 'mobile'], ['土', '水'], '開口推銷、體力、看人潮', '門檻低、可以直接做；沒有固定攤位，各縣市對沿街販售有規定，想穩定就往固定攤位或門市走。', 0),
  ] },
  // 官方分類的軍人只有一個細類（0100），看不出專長；轉換時最有用的是「專長在民間對應什麼」（work-profile.js 的 MIL_CIVIL）
  { id: 'military', name: '軍職、警察與海巡', jobs: [
    j('mil_comm', '軍職：通信、電子、資訊', ['expert', 'stable'], ['火', '金'], '無線電與網路設備操作維修、資訊系統、排除故障', '志願役招募或軍校的通信、電子、資訊專長，部隊有專長訓練。', 1),
    j('mil_admin', '軍職：行政、人事、文書', ['stable', 'manage'], ['金', '土'], '公文、人事作業、法規、協調', '志願役或軍校；行政職缺多在機關、司令部。', 2),
    j('mil_logi', '軍職：後勤、補給、運輸', ['stable', 'mobile'], ['土', '水'], '補給與庫存管理、運輸調度、裝備保養', '志願役的後勤、運輸專長。', 1),
    j('mil_fin', '軍職：主計、財務', ['finance', 'stable'], ['金'], '預算、會計、核銷', '軍校財務相關科系，或志願役的財務專長。', 2),
    j('mil_pol', '軍職：政戰、心輔', ['care', 'public'], ['木', '金'], '溝通輔導、文宣、活動規劃', '政戰學院或志願役的政戰專長；心輔要受心理輔導訓練。', 1),
    j('mil_med', '軍職：醫務、衛勤', ['care', 'expert'], ['木', '金'], '急救、護理、醫療器材', '國防醫學院或衛勤專長訓練；醫師、護理師要國考。', 0),
    j('mil_eng', '軍職：工兵、營建', ['expert', 'mobile'], ['土', '金'], '營建施工、重機械、阻絕工事', '志願役的工兵專長。', 0),
    j('mil_mech', '軍職：車輛、機械、兵器維修', ['expert', 'stable'], ['金'], '機械與車輛維修、零件管理、保養制度', '志願役的保修專長，部隊有專長訓練。', 0),
    j('mil_avia', '軍職：航空機務（飛機維修）', ['expert', 'stable'], ['金', '水'], '航空器維修、技令與檢查、細心', '空軍航空技術學院，或志願役的機務專長。', 0),
    j('mil_ship', '軍職：艦艇航海、輪機', ['expert', 'mobile'], ['水', '金'], '航海、輪機、船艦操作、海上作業', '海軍官校，或志願役的海軍專長。', 0),
    j('mil_intel', '軍職：情報、監偵、資安', ['research', 'expert'], ['金', '水'], '情資分析、監偵系統、資訊安全', '志願役的情報或資通電專長；資安可以再考國際證照。', 1),
    j('mil_combat', '軍職：作戰部隊（步兵、裝甲、砲兵、陸戰）', ['manage', 'mobile'], ['金', '火'], '帶隊、體能、紀律、應變', '志願役招募或軍校。', 0),
    j('mil_pilot', '軍職：飛行員', ['expert', 'mobile'], ['金', '水'], '飛行技術、英文、抗壓', '空軍官校或飛行專業軍官班，要通過飛行體檢和訓練。', 0),
    j('mil_train', '軍職：教官、訓練', ['care', 'public'], ['木', '金'], '教學、帶操、課程規劃', '多由資深士官、軍官擔任；學校的教官也屬這一類。', 1),
    j('cga_patrol', '海巡：岸巡、港口安檢', ['stable', 'mobile'], ['水', '金'], '安檢查核、巡邏、法令、應變', '海巡署招募志願役，或考海巡人員特考。', 1),
    j('cga_ship', '海巡：艦艇勤務', ['expert', 'mobile'], ['水', '金'], '船艦操作、海上救難、查緝', '海巡人員特考，或志願役的海巡艦艇專長。', 0),
    j('cga_police', '海巡：查緝、刑事（海巡警察）', ['research', 'mobile'], ['水', '金'], '查緝偵辦、法令、蒐證', '考警察特考的水上警察類科，或海巡人員特考。', 0),
    j('pol_patrol', '警察：外勤（派出所、交通、保安）', ['stable', 'mobile'], ['金', '火'], '執勤、法令、溝通、應變', '警專、警大，或考警察特考。', 0),
    j('pol_crime', '警察：刑事偵查', ['research', 'mobile'], ['金', '水'], '偵查、蒐證、法律、抗壓', '多由外勤歷練後轉刑事，或警大的刑事相關科系。', 1),
    j('pol_office', '警察：內勤（行政、資訊、勤務指揮）', ['stable', 'research'], ['金', '土'], '行政、資訊系統、勤務調度', '警職人員依專長調任內勤。', 1),
    j('fire_staff', '消防：火災預防、危險物品管理（內勤）', ['stable', 'expert'], ['金', '火'], '消防法規、檢查、危險物品管理', '考警察特考的消防警察類科；預防科多由外勤歷練後調任。', 1),
  ] },
  { id: 'status', name: '目前狀態（還沒有工作）', jobs: [
    j('student', '學生', [], [], '', '', 0, true),
    j('jobless', '待業中', [], [], '', '', 0, true),
    j('homemaker', '全職照顧家庭', [], [], '', '', 0, true),
    j('retired', '退休', [], [], '', '', 0, true),
  ] },
];

// 每個工作的大致傾向（台灣 2026 的一般情況，實際看公司和個人）：收入、穩定、自由彈性、生活平衡（3＝高、2＝中、1＝低），
// 以及屬於哪個趨勢產業（emerging.js 的代碼）。用來對照「你最在意的事」：只看命盤適不適合，
// 會叫最在意穩定的人去自由接案、叫最在意收入的人去做起薪偏低的工作（上一版的設計缺口）
const TRAITS = {
  swe: [3, 2, 2, 2, 'ai'], data: [2, 2, 2, 2, 'ai'], ai_eng: [3, 2, 2, 2, 'ai'], security: [3, 3, 2, 2, 'security'], it_admin: [2, 3, 1, 2, null],
  product: [3, 2, 2, 1, 'ai'], tester: [2, 2, 1, 2, null], uiux: [2, 2, 2, 2, null],
  process: [3, 3, 1, 1, 'semi'], qa: [2, 3, 1, 2, 'semi'], pmc: [2, 3, 1, 2, null], operator: [1, 2, 1, 1, 'semi'], hw_rd: [3, 3, 1, 1, 'semi'],
  owner: [3, 1, 3, 1, null], manager: [3, 2, 1, 1, null], project: [2, 2, 1, 1, null], admin: [1, 3, 1, 3, null], cs: [1, 2, 1, 2, null], hr: [2, 3, 1, 2, null], purchase: [2, 3, 1, 2, null],
  sales: [3, 1, 2, 1, null], marketing: [2, 2, 2, 2, 'ecommerce'], ecom: [2, 1, 3, 2, 'ecommerce'], pr: [2, 2, 2, 1, null], retail: [1, 2, 1, 1, null], realestate: [3, 1, 2, 1, null], insurance: [2, 1, 3, 2, 'silver'],
  accountant: [2, 3, 1, 2, null], finance_mgr: [3, 3, 1, 2, 'fintech'], tax: [2, 3, 2, 2, null], banker: [2, 3, 1, 2, 'fintech'], advisor: [2, 1, 2, 2, 'fintech'], analyst: [3, 2, 2, 1, 'fintech'],
  graphic: [1, 1, 2, 2, null], interior: [2, 2, 2, 1, null], video: [1, 1, 3, 2, 'content'], illustrator: [1, 1, 3, 2, 'content'], game: [2, 2, 2, 1, 'game'],
  photographer: [1, 1, 3, 2, 'content'], creator: [1, 1, 3, 2, 'content'], editor: [1, 2, 2, 2, 'content'],
  teacher: [2, 3, 1, 2, 'edtech'], tutor: [1, 1, 3, 2, 'edtech'], trainer: [2, 2, 3, 2, 'edtech'], researcher: [2, 2, 2, 2, null], preschool: [1, 2, 1, 2, null],
  doctor: [3, 3, 1, 1, 'health'], nurse: [2, 3, 1, 1, 'silver'], pharmacist: [3, 3, 1, 2, 'health'], therapist: [2, 3, 1, 2, 'silver'], medtech: [2, 3, 1, 2, 'health'],
  caregiver: [1, 3, 1, 1, 'silver'], nutritionist: [2, 3, 1, 2, 'health'],
  psych: [2, 2, 2, 2, null], social: [1, 3, 1, 1, 'silver'],
  civil: [2, 3, 1, 3, null], translator: [2, 1, 3, 2, null], lawyer: [3, 2, 2, 1, null], police: [2, 3, 1, 1, null],
  chef: [1, 2, 1, 1, null], barista: [1, 2, 1, 2, null], event: [2, 1, 2, 1, null], restaurant: [2, 1, 3, 1, null], hotel: [1, 2, 1, 1, null], beauty: [2, 2, 3, 2, null], fitness: [2, 1, 3, 2, 'silver'],
  civil_eng: [3, 3, 1, 1, null], electrician: [2, 2, 3, 2, 'green'], mechanic: [2, 3, 2, 2, 'ev'], machinist: [2, 3, 1, 2, 'robot'],
  logistics: [1, 3, 1, 2, null], trade: [2, 2, 2, 2, 'ecommerce'], driver: [1, 1, 3, 2, null], aviation: [2, 3, 1, 1, null],
  performer: [1, 1, 3, 1, 'content'], musician: [1, 1, 3, 2, null], writer: [1, 1, 3, 3, 'content'],
  farmer: [1, 2, 3, 2, null], pet: [1, 2, 2, 2, null],
  freelancer: [2, 1, 3, 2, null], startup: [3, 1, 3, 1, null], shop: [2, 1, 3, 1, null],
  stall_wear: [2, 1, 3, 1, null], stall_jewelry: [2, 1, 3, 1, null], stall_3c: [2, 1, 3, 1, null], stall_goods: [1, 1, 3, 1, null],
  stall_plant: [1, 1, 3, 2, null], stall_pet: [1, 1, 3, 2, null], stall_game: [2, 1, 3, 1, null], stall_craft: [1, 1, 3, 2, null],
  stall_food: [2, 1, 3, 1, null], stall_drink: [2, 1, 3, 1, null], hawker: [1, 1, 3, 1, null],
  ai_builder: [2, 1, 3, 2, 'ai'],
  mil_comm: [2, 3, 1, 2, null], mil_admin: [2, 3, 1, 2, null], mil_logi: [2, 3, 1, 2, null], mil_fin: [2, 3, 1, 2, null], mil_pol: [2, 3, 1, 2, null],
  mil_med: [2, 3, 1, 1, 'health'], mil_eng: [2, 3, 1, 1, null], mil_mech: [2, 3, 1, 2, null], mil_avia: [2, 3, 1, 1, null], mil_ship: [2, 3, 1, 1, null],
  mil_intel: [2, 3, 1, 2, 'security'], mil_combat: [2, 3, 1, 1, null], mil_pilot: [3, 3, 1, 1, null], mil_train: [2, 3, 1, 2, null],
  cga_patrol: [2, 3, 1, 1, null], cga_ship: [2, 3, 1, 1, null], cga_police: [2, 3, 1, 1, null],
  pol_patrol: [2, 3, 1, 1, null], pol_crime: [2, 3, 1, 1, null], pol_office: [2, 3, 1, 2, null], fire_staff: [2, 3, 1, 2, null],
};
export const TRAIT_KEYS = [
  { key: 'pay', label: '收入' },
  { key: 'stab', label: '穩定' },
  { key: 'free', label: '自由' },
  { key: 'bal', label: '生活平衡' },
];
export const TRAIT_LEVEL = ['', '低', '中', '高'];
const traitsOf = (id) => {
  const t = TRAITS[id];
  return t ? { pay: t[0], stab: t[1], free: t[2], bal: t[3], trend: t[4] } : { pay: 0, stab: 0, free: 0, bal: 0, trend: null };
};

// 學歷、證照門檻的層級（照官方大類的技術層次）：專業人員和主管 4、技術員 3、事務／服務／技藝／操作 2、基層勞力 1。
// 轉換差多遠要看它：同一行的營建勞力工想當土木工程師，不是「內部轉調 3～6 個月」轉得過去
const TIER = { 1: 4, 2: 4, 3: 3, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2, 9: 1, 0: 2 };
const tierOf = (code) => (code ? TIER[code[0]] : null);
const GROUP_NAME = { ...Object.fromEntries(JOB_GROUPS.map((g) => [g.id, g.name])), science: '科學研究' };

/** 常見工作（加上待業、學生這類狀態）：說明寫得最細；綜合推薦和官方職業一起排 */
const CURATED = JOB_GROUPS.flatMap((g) => g.jobs.map((x) => ({ ...x, ...traitsOf(x.id), group: g.id, groupName: g.name, official: false, soc: SOC_OF[x.id] || null, tier: tierOf(SOC_OF[x.id]) })));
const CURATED_BY_ID = new Map(CURATED.map((x) => [x.id, x]));

const traitsFrom = (t) => ({ pay: Math.floor(t / 1000), stab: Math.floor(t / 100) % 10, free: Math.floor(t / 10) % 10, bal: t % 10 });
// 官方細類：小類的歸類 → 同一種工作沿用常見工作（like）→ 細類自己不一樣的地方
function officialJob(code, name) {
  const [group, natures, wx, t, ai, trend, skills, entry, long = null] = MINOR[code.slice(0, 3)];
  const u = UNIT[code] || {};
  const tpl = u.like ? CURATED_BY_ID.get(u.like) : null;
  const x = tpl
    ? { group: tpl.group, natures: tpl.natures, wx: tpl.wx, skills: tpl.skills, entry: tpl.entry, ai: tpl.ai, long: tpl.long, pay: tpl.pay, stab: tpl.stab, free: tpl.free, bal: tpl.bal, trend: tpl.trend }
    : { group, natures: natures.split(' '), wx: wx.split(' '), skills, entry, ai, long, ...traitsFrom(t), trend: trend || null };
  if (u.group) x.group = u.group;
  if (u.n) x.natures = u.n.split(' ');
  if (u.wx) x.wx = u.wx.split(' ');
  if (u.t) Object.assign(x, traitsFrom(u.t));
  if (u.ai !== undefined) x.ai = u.ai;
  if (u.trend !== undefined) x.trend = u.trend || null;
  if (u.skills) x.skills = u.skills;
  if (u.entry) x.entry = u.entry;
  if (u.long !== undefined) x.long = u.long;
  return { id: code, name, status: false, official: true, soc: code, tier: tierOf(code), like: tpl ? tpl.id : null, ...x, groupName: GROUP_NAME[x.group] };
}
/** 官方職業分類的 380 個細類（代碼就是 id，例如 2512） */
const OFFICIAL = [...SOC_NAMES].filter(([code]) => code.length === 4).map(([code, name]) => officialJob(code, name));
// ── 薪資：勞動部職類別薪資調查（wages.js）。越細的代碼優先（細類 → 小類 → 中類）；
// 收入的高中低改用真實月薪換算（4 萬以下低、5.5 萬以上高），不再只靠本 App 的判斷
const WAGE_BY_CODE = new Map();
const WAGE_BY_NAME = new Map();
for (const [name, month, year, codes] of WAGE_ROWS) {
  const row = { name, month, year };
  WAGE_BY_NAME.set(name, row);
  for (const c of codes.split(' ').filter(Boolean)) WAGE_BY_CODE.set(c, row);
}
// 法官、檢察官也是依俸表；5409「其他保安服務」有救生員這類民間工作，不算公職（沒有對到的資料就照實寫沒有）
const GOV_SOC = ['1112', '2612', '2613', '5401', '5402', '5403'];
const TEACHER_SOC = ['2310', '2320', '2331', '2340'];
// 攤販（固定攤位、賣吃的、沿街叫賣）：自己做生意，不在受僱員工的薪資調查裡，改用主計總處的攤販調查（wages.js 的 STALL_STATS）。
// 有對應大類的用那一類；其他用全部攤販的平均並標明——高中低也只在有對應大類時照利潤換算，平均數不拿來改本 App 的估計
// （週末才擺的市集、沿街叫賣，拿全部攤販的平均會高估）
const VENDOR_SOC = ['5211', '5212', '9402'];
const STALL_OF = { stall_food: ['food'], stall_drink: ['food'], 5212: ['food'], stall_game: ['service'], stall_plant: ['veg', 'fruit'] };
const STALL_NOTE = { stall_plant: '花卉植栽沒有單獨統計', hawker: '沿街叫賣沒有單獨統計，通常比固定攤位少', 9402: '沿街叫賣沒有單獨統計，通常比固定攤位少', 5211: '這是全部攤販（含賣吃的）的平均' };
function stallWage(x) {
  const keys = STALL_OF[x.id] || ['all'];
  const specific = keys[0] !== 'all';
  const profit = keys.reduce((a, k) => a + STALL_STATS[k].profit, 0) / keys.length;
  return { stall: keys, note: STALL_NOTE[x.id] || (specific ? '' : '這一類沒有單獨統計'), month: specific ? Math.round((profit * 10000) / 12) : 0 };
}
function wageOf(x) {
  if (Object.prototype.hasOwnProperty.call(WAGE_FOR, x.id)) return WAGE_FOR[x.id] ? WAGE_BY_NAME.get(WAGE_FOR[x.id]) : { none: NO_WAGE.self };
  if (x.soc === '0100') return { none: NO_WAGE.mil };
  if (x.soc && (GOV_SOC.includes(x.soc) || x.soc.startsWith('335') || ['civil', 'police'].includes(x.id) || x.group === 'military')) return { none: NO_WAGE.gov };
  if (x.soc && TEACHER_SOC.includes(x.soc)) return { none: NO_WAGE.teacher };
  if (x.soc && VENDOR_SOC.includes(x.soc)) return stallWage(x);
  if (x.soc) for (const n of [4, 3, 2]) if (WAGE_BY_CODE.has(x.soc.slice(0, n))) return WAGE_BY_CODE.get(x.soc.slice(0, n));
  return { none: x.soc ? NO_WAGE.none : NO_WAGE.broad };
}
for (const x of [...CURATED, ...OFFICIAL]) {
  if (x.status) continue;
  x.wage = wageOf(x);
  if (x.wage.month) x.pay = x.wage.month < 40000 ? 1 : x.wage.month < 55000 ? 2 : 3;
}
// 沒有調查數字的工作（軍職、公職、接案…）比收入時，用本 App 判斷的高中低、換成同一級有數字的工作的月薪中位數：
// 直接給 30／60／90 分的話，沒有資料的「高」（90）會贏過真的有 9.7 萬的電信工程師（85），兩把尺混在一起比
const PAY_MONTH = [0, 1, 2, 3].map((lv) => {
  // 攤販的「每月」是利潤換算，不是薪水：不放進中位數
  const xs = [...CURATED, ...OFFICIAL].filter((x) => !x.status && x.wage.month && !x.wage.stall && x.pay === lv).map((x) => x.wage.month).sort((a, b) => a - b);
  return xs.length ? xs[Math.floor(xs.length / 2)] : 0;
});
const PAY_WORD = ['', '偏低', '中等', '偏高'];
/** 薪資說明：「月薪約 4.3 萬、年薪約 61 萬」，或沒有資料的原因（加上本 App 估計的高中低；接案、創業差太多不估） */
export function wageText(job) {
  if (!job || !job.wage) return '';
  if (job.wage.stall) {
    const fmt = (r) => `${r.label}平均每攤一年${r.revenue ? `營收 ${r.revenue} 萬、` : ''}利潤 ${r.profit} 萬（每月約 ${(r.profit / 12).toFixed(1)} 萬）`;
    const est = job.wage.month ? '' : `（本 App 估計收入${PAY_WORD[job.pay]}）`;
    return `主計總處 112 年攤販調查：${job.wage.stall.map((k) => fmt(STALL_STATS[k])).join('；')}${job.wage.note ? `。${job.wage.note}` : ''}${est}`;
  }
  if (!job.wage.month) return job.wage.none === NO_WAGE.self || !job.pay ? job.wage.none : `${job.wage.none}（本 App 估計收入${PAY_WORD[job.pay]}）`;
  const wan = (n) => (Math.round(n / 1000) / 10).toFixed(1).replace(/\.0$/, '');
  return `月薪約 ${wan(job.wage.month)} 萬、年薪約 ${Math.round(job.wage.year)} 萬（${job.wage.name}）`;
}

const BY_ID = new Map([...CURATED, ...OFFICIAL].map((x) => [x.id, x]));
/** 全部工作（常見工作＋官方細類，含學生、待業這類狀態）：scripts/gen-career-ids.mjs 抽代號用 */
export const ALL_JOBS = [...BY_ID.values()];
export const jobOf = (id) => BY_ID.get(id) || null;

// 官方分類太粗、賣什麼差很多的三類：選項卡上說明這一類到底指什麼，給下拉改選更細的一種（照賣什麼分的常見工作）
const STALLS = JOB_GROUPS.find((g) => g.id === 'vendor').jobs.map((x) => x.id);
const REFINE = {
  5211: { note: '固定攤位（夜市、市集、菜市場）賣東西。賣什麼會改變行業五行、工作性質和收入：改選更細的一種，分數比較準。', ids: STALLS.filter((id) => SOC_OF[id] === '5211') },
  5212: { note: '賣吃的、喝的攤位或餐車。賣什麼會改變行業五行和要的手藝：改選更細的一種，分數比較準。', ids: STALLS.filter((id) => SOC_OF[id] === '5212') },
  9402: { note: '官方的這一類是沒有固定攤位、沿街叫賣的小販（例如路口賣玉蘭花）。在夜市、市集固定擺攤，或是賣吃的，請改選更細的一種：賣什麼會改變行業五行和收入，分數才準。', ids: STALLS },
};
/** 官方分類太粗時：{ note, options:[{id,name}] }（options 不含自己）；不用細分的回傳 null */
export function refineOf(job) {
  const r = job && REFINE[job.id];
  return r ? { note: r.note, options: r.ids.filter((id) => id !== job.like).map((id) => ({ id, name: BY_ID.get(id).name })) } : null;
}
export const COMMON_COUNT = CURATED.filter((x) => !x.status).length;
export const OFFICIAL_COUNT = OFFICIAL.length;

/**
 * 一行說明：官方職業屬於哪個中類；常見工作屬於哪一類（detail＝也列出對應的官方細類，選項卡用）
 */
export function jobMeta(job, { detail = false } = {}) {
  if (!job) return '';
  if (job.status) return '目前狀態';
  if (job.official) return `官方分類 ${job.id}・${SOC_NAMES.get(job.id.slice(0, 2))}`;
  return detail && job.soc ? `常見工作・官方分類 ${job.soc} ${SOC_NAMES.get(job.soc)}` : `常見工作・${job.groupName}`;
}

// ── 搜尋：名稱、口語叫法、所屬類別都比對。全形半形（NFKC）、大小寫、空白不計（norm 在 work-profile.js，技能證照搜尋共用）
const aliasList = (s) => (s ? s.split('、').map(norm).filter(Boolean) : []);
const INDEX = [...CURATED, ...OFFICIAL].map((job, order) => ({
  job,
  order,
  name: norm(job.name),
  alias: aliasList(job.official ? ALIASES[job.id] : COMMON_ALIASES[job.id]),
  // 所屬類別只比小類：中類名稱太廣（「會計、生產、運輸及有關事務人員」），打「會計」會帶出倉管、運務
  ctx: job.official ? norm(SOC_NAMES.get(job.id.slice(0, 3))) : norm(job.groupName),
}));
function termScore(e, t) {
  if (/^\d+$/.test(t)) return e.job.official && e.job.id.startsWith(t) ? (e.job.id === t ? 100 : 80) : 0;
  // 英文詞只比開頭：打「uber」不該因為「youtuber」帶出自媒體
  const latin = /^[a-z&]+$/.test(t);
  let best = e.name === t ? 100 : e.name.startsWith(t) ? 90 : !latin && e.name.includes(t) ? 75 : 0;
  for (const a of e.alias) best = Math.max(best, a === t ? 85 : a.startsWith(t) ? 70 : !latin && a.includes(t) ? 60 : 0);
  if (!best && !latin && e.ctx.includes(t)) best = 30;
  return best;
}

/**
 * 搜尋工作（常見工作＋官方職業）。好幾個詞要全部對上；常見工作同分時排前面（名稱比較口語）。
 * 也可以直接打官方代碼（例如 2512）。exclude：不列的代碼（想做的工作不列現在的工作和已選的）
 * @returns {{hits:{job:object, score:number}[], total:number}}
 */
export function searchJobs(q, { withStatus = false, limit = 30, exclude = [] } = {}) {
  const terms = String(q || '').split(/[\s\u3000,，、]+/).map(norm).filter(Boolean);
  if (!terms.length) return { hits: [], total: 0 };
  // 整句也當一個詞比：「vibe coding」拆開後「coding」不是別名的開頭，合起來才對得上
  const whole = terms.length > 1 ? terms.join('') : null;
  const hits = [];
  for (const e of INDEX) {
    if ((e.job.status && !withStatus) || exclude.includes(e.job.id)) continue;
    let score = Infinity;
    for (const t of terms) {
      score = Math.min(score, termScore(e, t));
      if (!score) break;
    }
    if (whole) score = Math.max(score, termScore(e, whole));
    if (score) hits.push({ job: e.job, score: score + (e.job.official ? 0 : 3), order: e.order });
  }
  hits.sort((a, b) => b.score - a.score || a.order - b.order);
  return { hits: hits.slice(0, limit).map(({ job, score }) => ({ job, score })), total: hits.length };
}

/** 年資選項（換跑道的建議會看：做越久，越要帶著舊專業轉） */
export const TENURES = [
  { value: '', label: '（不填）' },
  { value: 'lt1', label: '未滿 1 年' },
  { value: '1-3', label: '1～3 年' },
  { value: '3-5', label: '3～5 年' },
  { value: '5-10', label: '5～10 年' },
  { value: 'gt10', label: '10 年以上' },
];
export const MAX_TARGETS = 3;

/** 你最在意的事：換不換、怎麼換，要和這個對照（attr：工作的哪一個傾向） */
export const PRIORITIES = [
  { value: '', label: '（不填）', attr: null },
  { value: 'fit', label: '做適合自己的事', attr: null },
  { value: 'income', label: '收入', attr: 'pay' },
  { value: 'stable', label: '穩定', attr: 'stab' },
  { value: 'freedom', label: '自由彈性', attr: 'free' },
  { value: 'balance', label: '生活平衡', attr: 'bal' },
];
/** 換工作時收入變少，能撐多久：決定要「先做副業」還是「準備好就跳」 */
export const RUNWAYS = [
  { value: '', label: '（不填）' },
  { value: 'none', label: '不能變少' },
  { value: 'half', label: '可以撐 3～6 個月' },
  { value: 'year', label: '可以撐 1 年以上' },
];

// 名單的白名單在 career-sanitize.js（名單一載入就要用，不能拉著整份職業目錄）；這裡照樣匯出，工作頁不用改
export { sanitizeCareer } from './career-sanitize.js';

/**
 * 適合分數（約 −1～8）換成 0～100 的適合度：上一版直接顯示「−1」「高 5.5」，看不懂。
 * 換算刻意不從 0 起：很不適合的工作顯示「5 分」會嚇到人，實際上只是「要多花力氣」。
 * 對照：要多花力氣 50 以下、可以 50～66、很適合 66 以上
 */
export const fitPct = (score) => Math.max(15, Math.min(98, Math.round(30 + score * 8.1)));

// 和新興產業同一套給分：工作性質的前 4 名依排名給分，加上行業五行和喜用的關係
const RANK_POINTS = [3, 2, 1, 0.5];
const LEVELS = [[4.5, '很適合'], [2.5, '可以'], [-Infinity, '要多花力氣']];

/**
 * 一個工作適不適合這個人。
 * @param job jobOf 的結果；ranked：buildCareer 的工作性質票數（多到少）；ys：yongShen；
 *   who：看自己是「你」，看別人是名字（2026-12-16：看媽媽時寫「是你的喜用」會把媽媽的盤講成看的人的）
 */
export function jobFit(job, { ranked = [], ys = null, who = '你' }) {
  if (!job || job.status) return null;
  const top = ranked.slice(0, 4);
  const matched = top.filter((n) => job.natures.includes(n.key));
  const natureScore = top.reduce((a, n, i) => a + (job.natures.includes(n.key) ? RANK_POINTS[i] : 0), 0);
  let wxScore = 0;
  let hit = [];
  const why = [];
  why.push(matched.length
    ? `工作性質：這是「${job.natures.map((k) => NATURES[k].label).join('、')}」的工作，對上${who}命盤裡的「${matched.map((n) => n.label).join('、')}」。`
    : `工作性質：這是「${job.natures.map((k) => NATURES[k].label).join('、')}」的工作，不是${who}最強的類型，要花時間補能力。`);
  if (ys && job.wx.length) {
    hit = job.wx.filter((w) => w === ys.primary || w === ys.secondary);
    const bad = job.wx.filter((w) => ys.avoid.includes(w));
    if (job.wx.includes(ys.primary)) wxScore += 2;
    else if (job.wx.includes(ys.secondary)) wxScore += 1;
    if (!hit.length && bad.length) wxScore -= 1;
    why.push(hit.length
      ? `五行：行業屬${job.wx.join('、')}，「${hit.join('、')}」是${who}的喜用，做起來比較順。`
      : bad.length
        ? `五行：行業屬${job.wx.join('、')}，「${bad.join('、')}」是${who}的忌神，不是不能做，是要多花力氣。`
        : `五行：行業屬${job.wx.join('、')}，和${who}的喜用沒有直接關係。`);
  }
  const score = Math.round((natureScore + wxScore) * 10) / 10;
  const level = LEVELS.find(([min]) => score >= min)[1];
  // hit：行業五行裡是喜用的（推薦原因、老師總評直接用，不從 why 的字裡解析——字裡的主詞會換成名字）
  return { score, level, why, matched: matched.map((n) => n.key), hit };
}

// ── 綜合分數：各項指標一起比（使用者回饋：「有把各項指標結合比對嗎？沒有推薦工作」）
// 沒有的指標不算（沒做測驗就沒有興趣、性格；沒填技能就沒有準備度），權重按有的重新分配
// desc 給畫面上的「分數怎麼算」用：權重和說明放在一起，改權重時說明不會漏改
export const OVERALL_PARTS = {
  talent: { label: '命理天賦', w: 0.25, desc: '八字、紫微、星座、生命靈數、血型投出的工作性質有沒有對上，加上行業五行是不是喜用。' },
  interest: { label: '興趣相符', w: 0.2, desc: '測驗的何倫六型，和這個工作偏的類型比（工作的主要性質算兩倍）。' },
  personality: { label: '性格相符', w: 0.1, desc: '五大性格裡這個工作最吃重的一兩項，例如業務看外向、行政看盡責。' },
  ready: { label: '準備度', w: 0.2, desc: '已經會的技能、證照、科系和相關經驗。' },
  priority: { label: '你在意的', w: 0.15, desc: '選了收入就用真實月薪比；穩定、自由、生活平衡看這類工作在台灣的大致傾向。' },
  future: { label: 'AI 與未來性', w: 0.1, desc: '被 AI 取代的程度越低、屬於成長中的產業，分數越高。' },
};
const TRAIT_PCT = [0, 30, 60, 90];
// 月薪換成 0～100：3 萬是 0、12 萬是 100；取對數，3 萬到 4 萬的差別比 10 萬到 11 萬有感
const wagePct = (m) => Math.max(0, Math.min(100, Math.round(((Math.log(m) - Math.log(30000)) / (Math.log(120000) - Math.log(30000))) * 100)));
const futureOf = (job) => Math.min(100, [85, 65, 40][job.ai] + (job.trend ? 10 : 0));

/**
 * 一個工作的綜合分數（0～100）和每一項的分數。
 * @param {{fit:object, readiness?:object|null, quiz?:object|null, priority?:object|null, who?:string}} o
 *   priority：PRIORITIES 的那一項；who：在意的人（學齡前的孩子還說不出在意什麼，是大人選的，寫「大人在意的收入」）
 */
export function overallOf(job, { fit, readiness = null, quiz = null, priority = null, who = '你' }) {
  const parts = [{ key: 'talent', value: fitPct(fit.score) }];
  const it = interestFit(job.natures, quiz);
  const ps = personalityFit(job.natures, quiz);
  if (it) parts.push({ key: 'interest', value: it.score, detail: it.names.join('、') });
  if (ps) parts.push({ key: 'personality', value: ps.score, detail: ps.names.join('、') });
  if (readiness) parts.push({ key: 'ready', value: readiness.pct });
  if (priority && priority.attr) {
    const v = priority.attr === 'pay' ? wagePct(job.wage && job.wage.month ? job.wage.month : PAY_MONTH[job.pay]) : TRAIT_PCT[job[priority.attr]];
    parts.push({ key: 'priority', value: v, detail: priority.label });
  }
  parts.push({ key: 'future', value: futureOf(job) });
  const sw = parts.reduce((a, x) => a + OVERALL_PARTS[x.key].w, 0);
  const score = Math.round(parts.reduce((a, x) => a + OVERALL_PARTS[x.key].w * x.value, 0) / sw);
  return { score, parts: parts.map((x) => ({ ...x, label: x.key === 'priority' ? `${who}在意的${x.detail}` : OVERALL_PARTS[x.key].label })) };
}

/**
 * 綜合推薦：全部工作（常見工作＋官方職業；沿用常見工作的官方細類不重複）依綜合分數排。
 * 30 歲以上不推要從頭讀科系、考國考的工作；同分時常見工作（名稱口語）、AI 影響低的排前面
 */
// 推薦要看得到不同的方向（使用者回饋：「轉行工作不要只有一個」——加了 11 種擺攤後，愛自由、會推銷的命盤前 10 名有 5 個是擺攤，
// 等於只推了一種）：同一個官方小類（或同一類常見工作）只推 1 個、同一大類最多 3 個；被擠掉的同類工作掛在留下來的那一個底下
// （「同一類還有」），不會不見。官方分得太粗、已經細分的（攤販三類）由細分的代表，不另外推。
// 同一個小類以前可以推 2 個，結果兩張卡常常只差名字（使用者回饋「重複」：3151 輪機長和 3152 艙面監管同一個小類，
// 官方細類的工作性質、五行照所屬小類寫，薪資調查又把兩個算成同一筆，分數、原因、收入全都一樣）：同一個小類裡分不出高下，推 1 個就好。
// 不同小類也會撞：工作性質一樣、分數和收入也一樣（經營者和創業、AI 工程師和資安工程師），卡片一樣只差名字，併成一張
const FAMILY_CAP = 1;
const GROUP_CAP = 3;
const SIMILAR_MAX = 3;
export const familyOf = (x) => (x.soc ? x.soc.slice(0, 3) : x.group);
/** 一張推薦卡看得到的東西：工作性質、綜合分數、每一項分數、收入。這幾樣都一樣，兩張卡就只差名字 */
const lookOf = (s) => [[...s.job.natures].sort().join(), s.overall.score, s.overall.parts.map((x) => `${x.key}${x.value}`).join(), wageText(s.job)].join('|');
export function recommendJobs({ ranked = [], ys = null, quiz = null, prof = {}, priority = null, exclude = [], age = null, young: kid = null, service = '', n = 10, who = '你', carer = who }) {
  // 未滿 18 歲不推官方大類 9（基層技術工及勞力工）：給孩子的是要花時間學、練的方向，這一類不需要從小準備。
  // 2026-12-17 用虛構的小寶（6 歲）、小安（15 歲）重現：推薦裡有街頭服務工、家庭清潔工、廢棄物收集工。技職類（大類 7、8）照推。
  // 是不是孩子跟著畫面的年紀段走（careerPlan 傳 young）；沒傳才用今天的實歲
  const young = kid ?? (Number.isInteger(age) && age < ADULT);
  const all = [...CURATED, ...OFFICIAL]
    .filter((x) => !x.status && !x.like && !REFINE[x.id] && !exclude.includes(x.id) && !tooLate(x, age, service) && !(young && x.tier === 1))
    .map((x) => {
      const fit = jobFit(x, { ranked, ys, who });
      const readiness = readinessOf(x, prof);
      return { job: x, fit, readiness, overall: overallOf(x, { fit, readiness, quiz, priority, who: carer }), similar: [] };
    })
    .sort((a, b) => b.overall.score - a.overall.score || Number(a.job.official) - Number(b.job.official) || a.job.ai - b.job.ai);
  const picked = [];
  const fam = new Map();
  const grp = new Map();
  const looks = new Map();
  const skipped = [];
  for (const s of all) {
    if (picked.length >= n) break;
    const f = familyOf(s.job);
    const twin = looks.get(lookOf(s));
    if (twin || (fam.get(f) || 0) >= FAMILY_CAP || (grp.get(s.job.group) || 0) >= GROUP_CAP) {
      skipped.push(s);
      const host = twin || picked.find((p) => familyOf(p.job) === f) || picked.find((p) => p.job.group === s.job.group);
      if (host && host.similar.length < SIMILAR_MAX) host.similar.push(s.job);
      continue;
    }
    picked.push(s);
    looks.set(lookOf(s), s);
    fam.set(f, (fam.get(f) || 0) + 1);
    grp.set(s.job.group, (grp.get(s.job.group) || 0) + 1);
  }
  // 類別太少、湊不滿 n 個時才放寬（只剩少數幾類適合的人，不硬塞不適合的）；
  // 放回來的就不再掛在別人的「同一類還有」，不然同一個工作在畫面上出現兩次
  for (const s of skipped) {
    if (picked.length >= n) break;
    for (const p of picked) if (p.similar.includes(s.job)) p.similar = p.similar.filter((x) => x !== s.job);
    picked.push(s);
  }
  return picked;
}

/**
 * 為什麼推薦這個工作（使用者回饋：「告訴我原因」）：只講真的有加分的項目，最多 3 句——
 * 命理（工作性質對上哪一型、行業五行是不是喜用）、測驗（興趣、性格分數夠高才講）、準備度（已經會的技能證照）。
 * 收入、AI 影響在卡片上另外寫，這裡不重複
 */
function recReasons(s, { quiz, who = '你' }) {
  const out = [];
  if (s.fit.matched.length) out.push(`命理：工作性質是${who}命盤裡排得前面的「${s.fit.matched.map((k) => NATURES[k].label).join('、')}」。`);
  const wxLine = s.fit.hit.length ? s.fit.why.find((t) => t.startsWith('五行：')) : null;
  if (wxLine) out.push(wxLine);
  const parts = Object.fromEntries(s.overall.parts.map((x) => [x.key, x]));
  if (quiz && parts.interest && parts.interest.value >= 60) out.push(`興趣：測驗的「${parts.interest.detail}」分數 ${parts.interest.value}，這份工作正好用得上。`);
  if (quiz && parts.personality && parts.personality.value >= 60) out.push(`性格：這份工作吃重的「${parts.personality.detail}」，${who}的分數 ${parts.personality.value}。`);
  const have = s.readiness ? [...s.readiness.haveSkills, ...s.readiness.haveCerts] : [];
  if (have.length) out.push(`準備度：${who}已經有${have.slice(0, 3).join('、')}，不用從零開始。`);
  // 上面都沒有（命盤和測驗都沒特別對上）：照實講分數主要從哪一項來，不硬湊理由
  if (!out.length) {
    const top = [...s.overall.parts].sort((a, b) => b.value - a.value)[0];
    out.push(`分數主要來自「${top.label}」${top.value} 分；命盤和測驗沒有特別對上，適合當備案。`);
  }
  return out.slice(0, 3);
}

/**
 * 兩個工作差多遠：同一類（或同一個官方小類）＝相近；工作性質有重疊＝中等；都沒有＝跨很大。
 * 學歷證照門檻往上跳兩級以上（基層 → 專業人員）再加一級難度，跳三級直接算跨很大
 */
function distanceOf(from, to) {
  if (!from || from.status) return 'start';
  // 基層工作（官方大類 9）不用學歷證照：換過去難的是收入和體力，不是能力，給「門檻低」的步驟（不是跳板、作品集那一套）
  if (to.tier === 1) return 'easy';
  let d = from.group === to.group || (from.soc && to.soc && from.soc.slice(0, 3) === to.soc.slice(0, 3)) ? 'near'
    : from.natures.some((k) => to.natures.includes(k)) ? 'mid' : 'far';
  const up = stepUp(from, to);
  if (up >= 3) d = 'far';
  else if (up >= 2) d = d === 'near' ? 'mid' : 'far';
  return d;
}
// 用 AI 做 App、寫程式：做出能用的東西不再要先讀完資工系，門檻往下算一級（被錄用仍要基本功，另外提醒）
const stepUp = (from, to) => (from && !from.status && from.tier && to.tier ? to.tier - from.tier - (aiEaseOf(to) === 'build' ? 1 : 0) : 0);
export const DISTANCE = { near: '相近', mid: '中等', far: '跨很大', start: '從頭開始', easy: '門檻低' };
/** 60 歲以上看選項時的徽章（「上手：…」）：「轉換：跨很大」講的是轉職，長輩是想找點事做，講上手要多久（第三十四輪） */
export const UPTAKE = { near: '和做過的相近', mid: '要學一陣子', far: '要從頭學', easy: '門檻低' };

// 每一類工作，轉行的人常見的「跳板」（門檻比較低、又能累積那一行的經驗）
const GROUP_BRIDGE = {
  tech: ['data', 'it_admin', 'product'], semi: ['qa', 'pmc'], biz: ['project', 'admin'], sales: ['marketing', 'ecom'],
  finance: ['accountant', 'advisor'], creative: ['marketing', 'editor', 'video'], edu: ['tutor', 'trainer'], health: ['caregiver'],
  mind: ['social'], public: ['admin'], service: ['restaurant', 'hotel'], engineering: ['machinist'], logistics: ['logistics'],
  arts: ['creator'], nature: ['pet'], freelance: ['freelancer'], science: ['researcher', 'data'], military: [], vendor: ['retail'],
};

/**
 * 橋接工作（跨很大時先轉到這裡）：從目標那一類常見的跳板裡挑最適合這個人的；和現在的工作有共同性質的加分。
 * 只照工作性質找會挑出不合理的路（會計想轉 AI 工程師，被建議先去當作業員），所以候選限定在跳板清單裡
 */
function bridgeOf(from, to, { ranked, ys }) {
  const cands = (GROUP_BRIDGE[to.group] || []).map(jobOf).filter((x) => x && x.id !== from.id && x.id !== to.id);
  if (!cands.length) return null;
  return cands
    .map((x) => ({ job: x, s: jobFit(x, { ranked, ys }).score + (x.natures.some((k) => from.natures.includes(k)) ? 1 : 0) }))
    .sort((a, b) => b.s - a.s || a.job.ai - b.job.ai)[0].job;
}

// 換跑道的步驟（依差多遠）
function planOf(dist, { from, to, bridge, tenure }) {
  const long = tenure === '5-10' || tenure === 'gt10';
  if (to.tier === 1) {
    return [
      '門檻低，可以直接應徵，或先用兼職、打工試做一兩個月。',
      '先確認體力、工時和收入能不能接受；簽約前看清楚有沒有保勞保、健保。',
      dist !== 'start' && long ? `在「${from.name}」累積很久，換過去經驗用不太上、收入要有變少的準備；只是想喘口氣的話，同行換一個輕鬆的位子也行。` : '做順了再學一門技術或考證照，收入和穩定度會往上走。',
    ];
  }
  if (dist === 'start') {
    if (from && from.id === 'homemaker') return ['先從兼職或時間彈性的工作開始，讓家裡和自己都有時間調整。', `補能力：${to.skills}。`, '把照顧家庭練出來的能力（排程、協調、耐心）寫進履歷，那是真的經驗。'];
    if (from && from.id === 'retired') return oldPlanOf(to);
    return ['先用實習、兼職或短期課程試水溫，確定喜歡再投入。', `補能力：${to.skills}。`, '做出一兩個能拿給人看的成果（作品、證照、實習證明）。'];
  }
  if (dist === 'near') {
    return [
      `先在現職接觸「${to.name}」的工作內容：主動接相關的專案、跟做這行的同事學。`,
      '履歷把相關的經驗放最前面；內部轉調或同業跳槽，通常 3～6 個月可以轉成。',
    ];
  }
  if (dist === 'mid') {
    return [
      `下班時間做一個「${to.name}」的小專案或副業，3 個月內做出一個能拿給人看的成果。`,
      `補能力：${to.skills}。`,
      long ? `在「${from.name}」累積很久，帶著舊專業轉最值錢：找「懂${from.name}的${to.name}」這種位置。` : '用成果去應徵，或先接兼職、小案確認做得來。',
      '確定可行再離職，先存好 3～6 個月的生活費。',
    ];
  }
  return [
    '先不要裸辭：存好 6～12 個月的生活費。',
    bridge ? `分兩段轉：先轉到「${bridge.name}」這種橋接工作（同時用到現在和未來的能力），再到「${to.name}」。` : `從「${to.name}」最基礎的位置或課程開始，給自己一年的時間。`,
    `上課、考證照：${to.skills}。`,
    long ? `在「${from.name}」做很久了，舊經驗別丟：找兩個領域交界的機會，起薪不會掉太多。` : '每三個月檢查一次：作品、人脈、收入來源，三樣有兩樣了再全職轉換。',
  ];
}

// 看孩子：不講應徵、兼職、存生活費，講現在能接觸什麼（大人的步驟對六歲小孩是「先用實習、兼職試水溫」）；
// 要補的能力、怎麼入行在選項卡上另外列，這裡不重複
const totPlanOf = (to) => [
  `路上、圖畫書裡看到「${to.name}」這類的人，就講給孩子聽：在做什麼、幫了誰的忙。`,
  '扮演、積木這類遊戲多陪著玩：真的喜歡，孩子會一玩再玩。',
];
const kidPlanOf = (to) => [
  `現在多接觸「${to.name}」：看相關的書和影片，參加營隊、社團或比賽。`,
  '做出一兩個小作品或比賽成果，留下來就是將來的作品集。',
];
// 看六十歲以上（也是選「退休」的人原本的步驟）：不講履歷、存生活費、離職，先用志工、兼職接觸
const oldPlanOf = (to) => ['先用志工、兼職或顧問的方式接觸，不用一開始就全職。', `把過去的經驗帶進來：${to.skills}裡，哪些本來就會？`];
// 長輩的選項卡不列「怎麼入行」（打工學、當助教、在職推動、轉全職是找工作的人的做法，第三十五輪），
// 但擺攤、民宿開始前要先問清楚的法規那一句還是要講：從怎麼入行裡挑出來，放在長輩的步驟後面
const lawOf = (to) => {
  const s = String(to.entry || '').split('；').find((x) => /規定|許可|登記/.test(x));
  return s ? [/[。）]$/.test(s) ? s : `${s}。`] : [];
};

// 換跑道的時機：變動的訊號落在順的年份最好
const CHANGE_TAGS = ['傷官年', '七殺年', '偏印年', '食神年', '偏財年', '沖月支', '交大運', '新循環', '木星回歸'];
const LEVEL_RANK = { 順: 4, 偏順: 3, 平: 2, 偏守: 1, 守: 0 };
// 年份帶實歲（docs/specs/teacher-voice.md）：知道出生年寫「2027（37 歲）」，不知道照舊寫「2027 年」，不猜歲數
const yearOf = (y, by) => (ageAt(y, by) === null ? `${y} 年` : yearAge(y, by));
const yearsOf = (list, by) => list.map((y) => yearOf(y, by)).join('、');

/** 最要守的兩年，照年份排 */
const avoidOf = (years) => inOrder(worstOf(years, 2), years).map((y) => y.year);

/**
 * 未來 10 年哪幾年適合換跑道、哪幾年最要小心。
 * best：10 年裡最適合的兩年（有變動訊號、平以上）；soon：近 3 年裡可以轉的那一年（有變動訊號的優先）。
 * 為什麼要 soon：最好的年份常常在七八年後，只講那一年等於叫人等很久（試算時給了「2034 年再轉」）。
 * avoid：要守的年份裡最重的兩年（偏守、守全部列，10 年裡會列出四五年，看了只會慌）
 * @param years lifeline.buildLifeline(...).years
 */
export function changeTiming(years = []) {
  const scored = years.map((y) => {
    const signals = y.tags.filter((t) => CHANGE_TAGS.includes(t));
    return { year: y.year, level: y.level, signals, score: LEVEL_RANK[y.level] * 2 + Math.min(2, signals.length) * 1.5 };
  });
  const first = scored.length ? scored[0].year : null;
  const best = scored.filter((y) => y.signals.length && LEVEL_RANK[y.level] >= 2).sort((a, b) => b.score - a.score || a.year - b.year).slice(0, 2);
  const soon = scored.filter((y) => y.year - first <= 3 && LEVEL_RANK[y.level] >= 2)
    .sort((a, b) => Number(b.signals.length > 0) - Number(a.signals.length > 0) || LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || a.year - b.year)[0] || null;
  const avoid = avoidOf(years);
  return { best, soon, avoid };
}

/**
 * 目前的工作 vs 想做的工作：適合程度、差多遠、橋接工作、步驟、AI 影響、時機，以及想法裡可以修正的地方。
 * @param {{current?:string, tenure?:string, targets?:string[], ranked:object[], ys?:object|null, years?:object[], name?:string, age?:number|null, birthYear?:number|null}} o
 *   current、targets 是工作代碼；years 是人生時間軸的 10 年（buildLifeline）；
 *   birthYear：國曆出生年（畫面傳 bazi.birthYear），提醒和路線步驟裡的年份照它帶實歲「2027（37 歲）」，沒給就只寫「2027 年」。
 *   age（今天的實歲）只拿來判斷招募年齡、養成期，不拿來回推出生年：今年生日還沒過的人用「今年 − age」會差一歲。
 *   life：今年的年紀段（age.js 的 lifeAt，年份相減），決定孩子版、大人版、長輩版；沒傳才用 age 判斷（舊的呼叫方式）。
 *   未滿 18 歲（young）：不比現在的工作、不排轉換路線，years 是 18 歲起的年份（tool-career.js）。
 *   2026-12-15 用虛構的六歲小孩重現：「先填現在的工作」「2031（11 歲）是轉換的好時機」「面試、簽約、遞辭呈的日子…」
 *   today（{y,m,d}）：今年的流年快過完時（lateInYear），時機不排今年；沒給照舊從今年排
 */
export function careerPlan({
  current = '', tenure = '', priority = '', runway = '', targets = [], ranked = [], ys = null, years = [], name = '你', age = null, birthYear = null, life = null,
  mode = '', service = '', rank = '', svcYears = '', edu = '', major = '', skills = [], certs = [], study = '', when = '', quiz = null, today = null,
}) {
  const by = Number.isInteger(birthYear) ? birthYear : null;
  const W = name && name !== '你' ? name : '你';
  // 年紀段和人生時間軸、其他分頁同一條線（年份相減）。第三十三輪以前工作頁用今天的實歲：今年滿 60、生日還沒到的人
  // 時間軸照長輩講，老師總評照大人講（2026-12-18 虛構的三叔：「2031（65 歲）是轉換的好時機」「面試、簽約、遞辭呈的日子…」）
  const young = life ? isKid(life) : Number.isInteger(age) && age < ADULT;
  // 學齡前（未滿 6 歲）：判斷和上學的孩子一樣，做法換成大人陪著玩什麼（KID_TOTAL、totPlanOf）
  const tot = life ? life === 'tot' : young && age < SCHOOL_AGE;
  // 六十歲以上：不排轉換路線，也不從全部工作裡挑推薦（那是找工作的人用的）；還在上班、有想做的工作，照樣比（第三十一輪）
  const old = life ? life === 'old' : Number.isInteger(age) && age >= OLD_AGE;
  const carer = tot ? '大人' : W;
  // 孩子還在讀書：存過的「現在的工作」、軍警身分、作息、想換的時間都不算（畫面上也不問）
  const base = young ? null : jobOf(current);
  // 軍職看階級：軍官本來就在主管、專業人員那一層，士兵轉專業人員才是跳兩級
  const rankTier = (RANKS.find((r) => r.value === rank) || {}).tier || null;
  const from = base && rankTier && base.group === 'military' ? { ...base, tier: rankTier } : base;
  const thisYear = years[0] || null;
  const svc = young ? '' : service || SERVICE_OF(from);
  // 只有軍警公職才算月退（換成一般工作後殘留的年資不能拿來算）。
  // 軍職的年齡上限、服滿 20 年是日曆上的事，看今天的年份（today.y），不看時間軸第一年（立春年）：
  // 隔年 1 月（立春前）時間軸第一年還是去年，以前 1968 年生、士官 15 年的老周（虛構）59 歲了還被當成在軍中，
  // 斷語寫「2027（59 歲）照計畫轉換」；軍官 12 年的小林「2034（44 歲）服滿 20 年」早了一年（2026-12-19 第五十輪重現）。
  // 沒給今天（舊的呼叫方式）照舊用時間軸第一年
  const calYear = today && Number.isInteger(today.y) ? today.y : thisYear ? thisYear.year : null;
  const pension = from && asksService(from) ? pensionOf({ service: svc, years: svcYears, thisYear: calYear, birthYear: by, rank, who: W, old }) : null;
  // 今年已經過了軍職現役的年齡上限（pension.past）：填的軍職是以前的工作，不拿來當「現在的工作」比、排路線。
  // 以前 68 歲填軍職 15 年的長輩，補充想法第一條說「軍職是以前的工作」，斷語卻是「現在的工作做得來就繼續」、
  // 三行結論「現在的「軍職」：綜合 69…先把交接安排好」、還有「後者換單位或申請調職就好」（2026-12-19 第四十六輪用虛構的王大同重現）。
  // 軍中的經驗照算：準備度的相關經驗（prof.from）、軍職專長在民間對應的工作（related、civil）照原本填的軍職
  const cur = pension && pension.past ? null : from;
  const curFit = cur && !cur.status ? jobFit(cur, { ranked, ys, who: W }) : null;
  // 每一年的年紀段：人生時間軸有給（life）就照它，沒給用出生年算；兩樣都沒有當上班年紀
  const lifeOfYear = (y) => y.life || (by === null ? 'work' : lifeAt(by, y.year));
  // 大人的轉換、衝刺、哪幾年別裸辭只排 60 歲前的年份：60 歲以後的年份工作時間軸照長輩講（動、穩、守，第三十二輪），
  // 這裡再寫「2028（61 歲）是轉換的好時機」「正式離職排在…」就和時間軸打架（第三十三輪）。孩子、長輩照舊看全部
  const workYears = young || old ? years : years.filter((y) => lifeOfYear(y) !== 'old');
  // 今年的流年剩不到三個月：好時機、近幾年、哪幾年別裸辭都從明年看（這段流年別裸辭的提醒照講，剩下的日子還是這個流年；
  // 改講到幾月結束、不寫「今年」，第四十八輪）
  const late = lateInYear(today, years[0]);
  const timing = changeTiming(late ? workYears.slice(1) : workYears);
  const related = from ? MIL_CIVIL[from.id] || [] : [];
  // 準備度的學歷門檻：長輩照講門檻，不叫人回去讀二技、在職專班（old 交給 readinessOf）
  const prof = { skills, certs, edu, major, from, related, old };
  const filled = skills.length > 0 || certs.length > 0 || !!edu || !!major;
  const pr = PRIORITIES.find((x) => x.value === priority) || null;
  const curOverall = cur && !cur.status ? overallOf(cur, { fit: curFit, quiz, priority: pr, who: W }) : null;
  const items = targets.map(jobOf).filter((x) => x && !x.status).map((to) => {
    const fit = jobFit(to, { ranked, ys, who: W });
    const readiness = readinessOf(to, prof);
    let dist = distanceOf(cur, to);
    // 軍警專長在民間本來就對得上的工作，不會「跨很大」；技能證照已經備齊的，再近一級
    if (dist === 'far' && related.includes(to.id)) dist = 'mid';
    const ready = readiness && readiness.pct >= 70;
    if (ready && (dist === 'far' || dist === 'mid')) dist = dist === 'far' ? 'mid' : 'near';
    // 長輩不排跳板工作（「先到某某累積經驗再轉」是要轉職的人的做法）
    const bridge = dist === 'far' && !old ? bridgeOf(cur, to, { ranked, ys }) : null;
    const plan = tot ? totPlanOf(to) : young ? kidPlanOf(to) : old ? [...oldPlanOf(to), ...lawOf(to)] : planOf(dist, { from: cur, to, bridge, tenure });
    if (stepUp(cur, to) >= 2 && !ready) {
      plan.unshift(old ? `「${to.name}」的門檻比現在的工作高（通常要相關學歷或證照）：先查清楚要哪些資格，挑門檻低的方式先接觸。`
        : `「${to.name}」的入行門檻比現在高（通常要相關學歷或證照）：先查清楚要哪些資格，用在職進修、夜間部或職訓補上。`);
    }
    if (readiness) {
      const have = [...readiness.haveSkills, ...readiness.haveCerts.map((c) => `證照「${c}」`)];
      if (have.length) plan.unshift(young ? `已經有${have.join('、')}：繼續練，將來用得上。` : `${W}已經有：${have.join('、')}。${old ? '兼差、當志工都用得上' : '履歷把這些放最前面'}。`);
      if (readiness.suggestCerts.length) plan.push(`${young ? '將來' : ''}可以考的證照：${readiness.suggestCerts.join('、')}。`);
    }
    return {
      job: to,
      fit,
      readiness,
      overall: overallOf(to, { fit, readiness, quiz, priority: pr, who: carer }),
      // 值不值得換：和現在的工作比時不算準備度（現在的工作沒有「準備度」可比，算進去會變成只要準備好了就該換）
      desire: overallOf(to, { fit, quiz, priority: pr, who: carer }),
      ease: aiEaseOf(to),
      delta: curFit ? Math.round((fit.score - curFit.score) * 10) / 10 : null,
      distance: dist,
      bridge,
      plan,
      ai: { level: AI_LEVEL[to.ai], note: aiNoteOf(to, old, tot) },
    };
  }).sort((a, b) => b.fit.score - a.fit.score);

  // 想法裡可以補充或修正的地方（直說）。「方向對」只講最適合的那一個，而且它本身要至少「可以」：
  // 兩個都不適合時，比現在稍好不等於方向對（試算時「行政」比「會計」高 2 分就被說成方向對）
  const notes = [];
  const adult = age !== null && age >= 30;
  items.forEach((it, k) => {
    // 30 歲以上選職業選手、過了招募年齡選軍職：命盤再合也不說「方向是對的」（下面直接講走得進去的路）
    const late = (adult && it.job.long === 'young') || (it.job.long === 'enlist' && tooLate(it.job, age, svc));
    if (k === 0 && it.delta !== null && it.delta >= 1.5 && it.fit.level !== '要多花力氣' && !late) {
      notes.push({ tone: 'good', text: `「${it.job.name}」比現在的「${cur.name}」更適合${W}，方向是對的；${old ? '先用兼差、志工的方式試，不用一次投入全部' : '重點是照步驟轉，不要一次賭上全部'}。` });
    } else if (it.delta !== null && it.delta <= -1.5) {
      notes.push({ tone: 'bad', text: `「${it.job.name}」沒有比現在的「${cur.name}」更適合${W}：${old ? '想換若是因為累，先減量或換個輕鬆的位子就好' : '想換若是因為累、薪水或主管，先換公司、換部門，不必換行'}。` });
    } else if (it.fit.level === '要多花力氣') {
      notes.push({ tone: 'info', text: `「${it.job.name}」對${W}要多花力氣：不是不能做，是要比別人花更多時間補能力。真的很想做，就從小規模試起。` });
    }
    if (it.job.ai === 2) {
      notes.push({ tone: 'info', text: old ? `「${it.job.name}」例行的部分 AI 做得來：要做的話，挑需要和人互動、靠經驗判斷的部分。`
        : `「${it.job.name}」例行的部分容易被 AI 自動化：要去的話，練好「用 AI 做這份工作」的能力，或往需要判斷、溝通的那一端走。` });
    }
    // 已經在軍中的人選軍職是換專長，不用講招募年齡
    if (it.job.long && !(it.job.long === 'enlist' && svc === 'mil')) {
      // 職業選手、軍職不是「養成好幾年」的問題，是年齡：過了就給同一行裡還走得進去的路
      let tail = `，養成至少好幾年${adult ? '；可以先從相關的輔助工作開始接觸（例如助理、技術員、行政），確定真的喜歡再投入' : ''}`;
      if (it.job.long === 'young') tail = adult ? '；30 歲以後很難從頭當職業選手，喜歡這一行可以走教練、運動指導、賽事或運動用品' : '';
      if (it.job.long === 'enlist') tail = tooLate(it.job, age, svc) ? `：${age} 歲從民間入伍已經超過；想做相關的工作，可以找國防產業，或軍方、海巡署的約聘雇文職缺` : '';
      notes.push({ tone: 'info', text: `「${it.job.name}」${LONG_TEXT[it.job.long]}${tail}。` });
    }
  });
  if (items.length >= 2) {
    const groups = new Set(items.map((x) => x.job.group));
    const shared = items.every((x) => x.job.natures.some((k) => items[0].job.natures.includes(k)));
    if (groups.size === items.length && !shared) {
      // 孩子正是多接觸的時候：不叫他只挑一條
      notes.push({ tone: 'info', text: young ? '選的幾個方向差很多：現在都可以接觸看看，做得起勁的那一個再深入。'
        : old ? `${W}選的幾個方向差很多：先挑最想做的那一個試試，不用同時開始。` : `${W}選的幾個方向差很多：先挑最適合的那一個試 3 個月，不要同時準備好幾條路。` });
    }
  }
  if (curFit && curFit.level === '很適合' && items.some((x) => x.fit.level === '很適合')) {
    const elsewhere = cur.group === 'military' || cur.group === 'public' ? '換單位或申請調職' : '換公司';
    notes.push({ tone: 'info', text: `現在的工作和想去的都適合${W}：換的理由要想清楚，是「更想做那件事」，還是「想離開現在的地方」。後者${elsewhere}就好。` });
  }
  if (cur && !cur.status && cur.ai === 2 && !items.length) {
    notes.push({ tone: 'info', text: old ? `「${cur.name}」例行的部分 AI 做得來：繼續做沒問題，學會用手機問 AI、查資料，做起來更輕鬆。`
      : `「${cur.name}」例行的部分容易被 AI 自動化：留在這行沒問題，但要開始學會用 AI 做事，往需要判斷、溝通的工作內容靠。` });
  }
  // 軍職快滿 20 年時，路線是「撐到月退再轉」：不再講「明年再轉比較順」，兩句會打架
  const waitPension = pension && pension.id === 'wait' && pension.toGo <= 8;
  if (thisYear && !old && !waitPension && LEVEL_RANK[thisYear.level] <= 1 && items.some((x) => x.distance === 'far' || x.distance === 'mid')) {
    const next = timing.soon && timing.soon.year !== thisYear.year ? timing.soon : null;
    const then = next ? `，${yearOf(next.year, by)}再轉` : '';
    // 今年的流年剩不到三個月（late）：不寫「今年…今年先上課」。12 月只剩兩週；隔年 1 月（立春前）時間軸第一年還是 2026，
    // 寫「今年 2026」就是已經過去的那一年（第四十八輪）。照講這段流年到幾月結束、這段期間別裸辭
    const text = late
      ? `${yearOf(thisYear.year, by)}的流年「${thisYear.level}」到 ${thisYear.year + 1} 年 2 月初才結束：這段期間不建議裸辭，先上課、做作品、存錢${then}。`
      : `${by === null ? `今年（${thisYear.year}）` : `今年 ${yearAge(thisYear.year, by)}`}流年「${thisYear.level}」，不建議裸辭：今年先上課、做作品、存錢${then}。`;
    notes.push({ tone: 'info', text });
  }

  // 準備度、AI 降低的門檻、作息、學習時間、想換的時間（有填才講）
  const best0 = items[0] || null;
  if (!young && best0 && best0.readiness && best0.readiness.pct >= 70) {
    notes.push({ tone: 'good', text: `「${best0.job.name}」${W}已經準備了不少（準備度 ${best0.readiness.pct}）：${old ? '可以直接找兼差或志工的機會試試' : '不必等準備完美，先投履歷試市場反應'}。` });
  }
  const officialSide = cur && (cur.group === 'military' || cur.group === 'public' || svc === 'mil' || svc === 'police' || svc === 'civil');
  for (const it of items) {
    if (it.ease === 'build') {
      // 長輩不講「當作品」「要被錄用」（不是要去應徵）：做給自己或家人用就是目的
      notes.push({ tone: 'info', text: `「${it.job.name}」：現在用 AI（用說的描述需求）就能做出 App 和小工具，入門門檻低很多${old ? '：先做一個自己或家人用得到的小工具。'
        : '。先做一個解決真實問題的小工具當作品；但要被錄用，還是要看得懂程式、會除錯、懂資安，AI 寫的東西要能自己修。'}` });
    } else if (it.ease === 'content') {
      notes.push({ tone: 'info', text: `「${it.job.name}」：AI 讓做出作品變容易，但同行也都在用；能被看見的是自己的題材、專業和品味。` });
    }
    if (!young && !old && mode === 'office' && it.job.bal === 1) notes.push({ tone: 'info', text: `「${it.job.name}」常要輪班、加班或外勤，和${W}現在固定上下班的作息差很多，先和家人談好。` });
  }
  if (officialSide && items.some((x) => x.ease === 'build')) {
    notes.push({ tone: 'bad', text: '公務、軍事資料不要放進外部 AI 工具：練習時用自己的題目或公開資料，單位內要用 AI 先問清楚資安規定。' });
  }
  if (!old && study === 'lt3' && items.some((x) => x.distance === 'far')) {
    notes.push({ tone: 'info', text: `${W}每週能學新東西的時間不到 3 小時：跨很大的轉換要抓 2～3 年，先挑相近或準備度高的方向。` });
  }
  if (!young && !old && when === 'soon' && best0 && best0.readiness && best0.readiness.pct < 40) {
    notes.push({ tone: 'bad', text: `${W}想半年內換，但「${best0.job.name}」的準備度還低（${best0.readiness.pct}）：先挑「用${W}現在的本事就搆得到的工作」，或把時間拉長到一年以上。` });
  }

  // 測驗：興趣對不上、E／I 和工作型態差很多，直接講（做了測驗才有）
  const ei = eiOf(quiz);
  for (const it of items) {
    const interest = it.overall.parts.find((x) => x.key === 'interest');
    if (interest && interest.value <= 35) notes.push({ tone: 'info', text: `興趣測驗：「${it.job.name}」偏「${interest.detail}」，${W}對這幾型的興趣偏低（${interest.value}）：做得來，但成就感來得慢，${young ? '先用營隊、社團試試' : old ? '先用志工或短期課程試' : '先用副業或短期課程試'}。` });
    else if (interest && interest.value >= 75) notes.push({ tone: 'good', text: `興趣測驗：「${it.job.name}」偏「${interest.detail}」，正是${W}喜歡的類型（${interest.value}）。` });
    const people = it.job.natures.some((k) => ['public', 'sales', 'care'].includes(k));
    const focus = !people && it.job.natures.some((k) => ['research', 'expert'].includes(k));
    if (ei && ei.code === 'I' && people) notes.push({ tone: 'info', text: `「${it.job.name}」常要和很多人互動，${W}偏 I 人：做得來，但要排好獨處充電的時間，或挑幕後、專業型的位置。` });
    if (ei && ei.code === 'E' && focus) notes.push({ tone: 'info', text: `「${it.job.name}」要長時間專注、獨立作業，${W}偏 E 人：挑有團隊討論、對外窗口的位置會比較順。` });
  }

  // 和「你最在意的事」對照：想去的工作在這一項偏低，直接講；現在的工作在這一項明顯比較好，也講
  if (pr && pr.attr) {
    const label = pr.label;
    for (const it of items) {
      if (it.job[pr.attr] === 1) notes.push({ tone: 'bad', text: `${W}最在意「${label}」，但「${it.job.name}」的${label}偏低：${(young && LOW_TRAIT_KID[pr.attr]) || (old && LOW_TRAIT_OLD[pr.attr]) || LOW_TRAIT[pr.attr]}` });
      else if (cur && !cur.status && cur[pr.attr] - it.job[pr.attr] >= 1) notes.push({ tone: 'info', text: `論「${label}」，現在的「${cur.name}」比「${it.job.name}」好，換過去這一項會變差。` });
      else if (it.job[pr.attr] === 3) notes.push({ tone: 'good', text: `「${it.job.name}」正好符合${W}最在意的「${label}」。` });
    }
  }

  // 年資和月退最影響換不換（軍職差幾年滿 20 年），放第一條；這一句會進老師卡的「補充或修正你的想法」。
  // 以前這裡另寫一份差幾年的句子（work-profile 的原句當時年份沒帶歲數），後來兩份一字不差，改年齡上限時只剩一份
  if (pension) notes.unshift({ tone: pension.tone, text: pension.text });
  // 滿 20 年、已經過了現役年齡上限：先講軍職是以前的工作，再講月退資格
  if (pension && pension.pastText) notes.unshift({ tone: 'info', text: pension.pastText });

  // 綜合推薦：全部工作依綜合分數排（不含現在的、已選的），每一個附上轉過去差多遠、為什麼推薦
  // 長輩不列（畫面上整張不出現；深入說明改講適合做的事），也就不用算 120 個工作
  const recommend = old ? [] : recommendJobs({ ranked, ys, quiz, prof, priority: pr, exclude: [current, ...targets], age, young, service: svc, n: 10, who: W, carer })
    .map((s) => ({ ...s, distance: cur && !cur.status ? distanceOf(cur, s.job) : null, reasons: recReasons(s, { quiz, who: W }) }));
  // 「適合什麼工作（深入說明）」照天賦分組挑具體工作用：同一把尺、多拿一些，不排除現在的工作（你現在的工作適合也要講）
  // 深入說明照天賦分組挑具體工作用：多拿一些（反正每個工作都已經算過分數），每一型才挑得到 3 個
  const pool = old ? [] : recommendJobs({ ranked, ys, quiz, prof, priority: pr, exclude: [], age, young, service: svc, n: 120, who: W, carer });
  const path = young || old ? null : choosePath({ from: cur, curFit, curOverall, items, priority: pr, runway, timing, years: workYears, pension, when, birthYear: by, late });
  // 軍警專長在民間對應的工作；用你現在的本事（技能、證照、科系）就搆得到的工作。
  // 長輩不列（第三十五輪）：和綜合推薦一樣是找工作的人用的，畫面上「本事能去哪裡」整張不出現；
  // 以前 86 歲的阿公填了學歷，那張卡叫他「再補幾項阿公會的…或看想做的工作「可以考的證照」」
  const score = (x) => ({ job: x, fit: jobFit(x, { ranked, ys, who: W }), readiness: readinessOf(x, prof) });
  const byReady = (a, b) => (b.readiness ? b.readiness.pct : 0) - (a.readiness ? a.readiness.pct : 0) || b.fit.score - a.fit.score;
  const civil = old ? [] : related.map(jobOf).filter(Boolean).map(score).sort(byReady);
  const ready = filled && !old
    // 官方細類沿用常見工作的（like）不重複列
    // 軍警專長對應的工作上面已經列了，不重複
    ? [...CURATED, ...OFFICIAL].filter((x) => !x.status && !x.like && x.id !== current && !targets.includes(x.id) && !related.includes(x.id)).map(score)
      .filter((r) => r.readiness && r.readiness.pct >= 60).sort(byReady).slice(0, 6)
    : [];
  const code = hollandCode(quiz);
  const quizInfo = quiz ? { code, names: code.split('').map((t) => RIASEC[t].name), ei } : null;
  // years 只留年份、運勢、標記、年紀段：老師總評講時機時要知道路線那一年的流年（不一定在 timing.best 裡），
  // 60 歲前沒有可以排的年份時，改講 60 歲以後哪一年適合開始新的事
  // late：今年的流年快過完了，長輩版「哪一年適合開始新的事」也從明年看
  // from 是現在的工作（以前的軍職是 null）；was 是填了、但已經是以前的工作（畫面摘要寫「以前：」、民間對應的工作照列）
  return { from: cur, was: cur === from ? null : from, curFit, curOverall, tenure, priority: pr && pr.value ? pr : null, runway, items, notes: tot ? totNotes(items, W, pr) : notes, timing, recommend, pool, path, name: W, pension, civil, ready, filled, service: svc, quiz: quizInfo,
    birthYear: by, young, tot, old, late, years: years.map((y) => ({ year: y.year, level: y.level, score: y.score, tags: y.tags, life: lifeOfYear(y) })) };
}

const LOW_TRAIT = {
  pay: '起薪偏低，靠經驗和口碑慢慢往上，前兩三年收入要有心理準備。',
  stab: '收入起伏大，至少準備 6 個月生活費，或先兼職試水溫。',
  free: '制度和上班時間比較固定，自由度不高。',
  bal: '常加班或要輪班，先和家人談好作息。',
};
// 看孩子：「準備 6 個月生活費、先兼職」是大人換工作的做法，改講將來入行前的準備
const LOW_TRAIT_KID = { stab: '收入起伏大：將來入行前先存一筆錢，或先在相關的公司累積經驗。' };
// 看六十歲以上：不講「前兩三年收入」「6 個月生活費」，講當作找點事做、生活費另外準備
const LOW_TRAIT_OLD = {
  pay: '收入不高：當作找點事做，生活費不靠它就好。',
  stab: '收入不固定：當作額外的收入，生活費另外準備好。',
  bal: '常要輪班或久站，先看體力受不受得了。',
};

// 學齡前：只講這份工作本身怎麼樣，怎麼應付（先存一筆、先和家人談好作息）是長大以後的事
const LOW_TRAIT_TOT = { pay: '起薪不高，靠經驗和口碑慢慢往上', stab: '收入起伏大', free: '時間和做法都要照制度走', bal: '作息常要配合輪班' };

/**
 * 「補充或修正想法」看學齡前：想看的工作是大人挑的，想知道合不合。只講合不合、大人在意的那一項、現在不用做什麼；
 * 怎麼入行是十幾年後的事，選項卡的「將來怎麼入行」本來就有。同一件事選了幾個工作都只講一次。
 * 2027-01-02 用虛構的小芽（10 個月大）選 AI 工程師、法官、運動員重現：「先做一個解決真實問題的小工具當作品；但要被錄用，
 * 還是要看得懂程式、會除錯、懂資安」「要法律系、司法官考試和受訓」「二十幾歲就要有成績」，「真的很想做，就從小規模試起」連講三次
 */
function totNotes(items, W, pr) {
  const names = (list) => list.map((x) => `「${x.job.name}」`).join('');
  const notes = [];
  const say = (list, tone, text) => { if (list.length) notes.push({ tone, text: text(names(list), list.length > 1 ? '都' : '') }); };
  say(items.filter((x) => x.fit.level === '要多花力氣'), 'info', (n, all) => `${n}對${W}${all}要多花力氣：不是不能做，是將來要比別人多花時間學。`);
  if (pr && pr.attr) {
    say(items.filter((x) => x.job[pr.attr] === 3), 'good', (n, all) => `${n}${all}符合大人最在意的「${pr.label}」。`);
    say(items.filter((x) => x.job[pr.attr] === 1), 'info', (n, all) => `大人最在意「${pr.label}」，${n}這一項${all}偏低：${LOW_TRAIT_TOT[pr.attr]}。`);
  }
  say(items.filter((x) => x.job.long === 'young'), 'info', (n) => `${n}要從小練起：上小學前玩得開心就好，不用急著練。`);
  say(items, 'info', () => '怎麼入行是十幾年後的事：現在不用準備，也不用先選定，孩子喜歡的會一直變。');
  return notes;
}

/** 衝的年份（升遷、加薪、轉換）：順或偏順，而且有變動或升遷的訊號 */
export const GO_TAGS = [...CHANGE_TAGS, '正官年', '正財年'];
const goYearOf = (years) => {
  const y = years.find((x) => LEVEL_RANK[x.level] >= 3 && x.tags.some((t) => GO_TAGS.includes(t)));
  return y ? y.year : null;
};

// 撐到服滿 20 年的前提（pensionOf 的 rankUp，第四十七輪）：表單分不出已經是士官長、校官的人，只講前提、不叫人去升。
// 士官只看年齡，寫「50 歲前」；尉官另有服役年限（上尉 17 年），表單分不出尉官哪一階，不寫期限
const premiseOf = (up) => `前提是${up.ageOnly ? ' 50 歲前' : ''}升上${up.to}`;

/**
 * 建議路線（現實不是只有「換」和「不換」）：
 * 留下往上走／先換環境不換行／副業先行／準備好再換／全力轉換／先試做（基層工作門檻低）／撐到月退再轉（軍職快滿 20 年）／從頭開始。
 * 依適合度（加上你最在意的那一項）決定要不要換；依收入能撐多久決定怎麼換；依人生時間軸決定哪一年做。
 */
function choosePath({ from, curFit, curOverall = null, items, priority, runway, timing, years, pension = null, when: pref = '', birthYear = null, late = false }) {
  const thisYear = years[0] ? years[0].year : null;
  const soon = timing.soon && timing.soon.year !== thisYear ? timing.soon.year : null;
  // 想半年內換、今年又不是最要守的那兩年：就排今年。今年的流年剩不到三個月（late）時半年內就是明年，看明年的流年
  const first = late ? years[1] : years[0];
  const now = pref === 'soon' && first && !timing.avoid.includes(first.year) ? first.year : null;
  // 明年：years 只有 60 歲前的年份（careerPlan 的 workYears），明年就滿 60 的人沒有明年可排，路線不寫年份
  const when = now || soon || (years[1] ? years[1].year : null);
  // 步驟的年份帶實歲：「2027（37 歲）：…」；不知道出生年是「2027 年：…」
  const at = (y, text) => (y !== null && y !== undefined ? `${yearOf(y, birthYear)}：${text}` : text);
  // 第一步是現在就做的事（試做、準備、上課）：今年的流年剩不到三個月（late）時不寫年份。12 月看寫「2026（36 歲）：準備…」
  // 只剩兩週，隔年 1 月（立春前，時間軸第一年還是 2026）看更寫成已經過去的那一年（第四十八輪）。不改寫成明年：
  // 準備是現在就開始，寫明年等於叫人再等幾週，還會和「正式轉換」排在同一年、準備期被壓短
  const nowAt = (text) => (late ? text : at(thisYear, text));
  const attr = priority && priority.attr;
  // 選哪一個目標用綜合分數（含準備度：準備度 80 和 10 的現實上差很多）；
  // 值不值得換用不含準備度的分數和現在的工作比（兩邊同一把尺）
  const byOverall = (a, b) => b.overall.score - a.overall.score;
  if (!from) {
    if (!items.length) return null;
  }
  if (!from || from.status) {
    const best = items.length ? [...items].sort(byOverall)[0] : null;
    if (!best) return { id: 'explore', label: '先找方向', title: '先從推薦的職位挑一個試', target: null, year: null, steps: ['從「綜合推薦」挑一兩個，加到想做的工作。', '每個方向用 3 個月的課程、實習或兼職試做，再決定要不要投入。'] };
    return { id: 'start', label: '從頭開始', title: `從「${best.job.name}」開始`, target: best.job, year: when,
      steps: [nowAt(`用實習、兼職或短期課程試「${best.job.name}」，確定喜歡再投入。`), ...best.plan.slice(1), at(when, '正式投入，給自己一年站穩。')] };
  }
  const sorted = [...items].sort(byOverall);
  const goYear = goYearOf(late ? years.slice(1) : years);
  if (!sorted.length) {
    const steps = ['把最強的工作性質用進現在的工作：多接擅長的那一類任務，讓主管看到。'];
    if (curFit && curFit.level === '要多花力氣') steps.push('現在的工作做起來比較吃力：先在公司內找更適合的部門或專案，也可以從「綜合推薦」找方向。');
    steps.push(goYear ? at(goYear, '衝的年份，爭取升遷、加薪或更好的位子。') : '每年檢查一次：能力、收入、成就感是不是在進步。');
    // 今年的流年剩不到三個月（late）：不說「今年開始學」——12 月看只剩兩週（第四十八輪，和第一步不寫今年同一件事）
    if (from.ai === 2) steps.push(`現在工作裡例行的部分容易被 AI 自動化：${late ? '現在就' : '今年'}開始學會用 AI 做事，往需要判斷、溝通的內容靠。`);
    return { id: 'stay', label: '留下往上走', title: `留在「${from.name}」，往上走`, target: null, year: goYear, steps };
  }
  // 值得換的：不含準備度的分數比現在高 5 分以上；一個都沒有才先換環境。
  // 只看綜合第一名會出錯：準備度高、但不比現在好的目標，會蓋掉還沒準備、但明顯更適合的目標
  // （海巡通電資訊同時選電信工程技術員和程式設計師時，程式設計師整個被忽略，路線變成「先換環境」）
  const worth = curOverall ? sorted.filter((it) => it.desire.score > curOverall.score + 5) : sorted;
  if (!worth.length) {
    const best = sorted[0];
    // 軍警公職的「換環境」是調單位、換職務；快滿 20 年的軍職再提醒一次月退的年份
    const official = from.group === 'military' || from.group === 'public';
    const change = official ? `申請調單位或換職務，帶著「${from.name}」的經驗去更適合的位置。` : `同行換公司或換部門，帶著「${from.name}」的經驗去更好的環境。`;
    // 還不是士官長、校官的話要升上去才撐得到服滿 20 年（rankUp）：那一步寫前提（第四十七輪）
    const up = pension && pension.id === 'wait' ? pension.rankUp || null : null;
    const wait = pension && pension.id === 'wait'
      ? at(pension.year, `服滿 20 年、可以領月退之後，再決定要不要轉到外面${up ? `；${premiseOf(up)}` : ''}。`) : null;
    return { id: 'move', label: '先換環境', title: '先換環境，不急著換行', target: best.job, year: when,
      steps: ['先寫下想離開的原因：主管、薪水、工時，還是這一行本身。', at(when, change), `「${best.job.name}」可以先當興趣或副業接觸，真的更喜歡再說。`, wait].filter(Boolean) };
  }
  const best = worth[0];
  // 軍職再 8 年內滿 20 年：先準備、滿 20 年再轉（月退和一次退伍金差距大；careerPlan 的 waitPension 同一個條件）
  if (pension && pension.id === 'wait' && pension.toGo <= 8) {
    // 標題會變成老師卡的結論「建議路線：…」（40 字內）：年份帶歲數後變長，用短的講法
    const until = pension.year ? `撐到 ${yearOf(pension.year, birthYear)}領月退` : '撐到服滿 20 年領月退';
    // 還不是士官長、校官的話要升上去才撐得到服滿 20 年（rankUp）：斷語講前提（「…；前提是 50 歲前升上士官長」），步驟多兩步——
    // 升階的條件先問清楚、沒升上去那一年屆齡退伍的備案。以前斷語、原因、步驟都當作一定撐得到，只有補充想法第一條講
    // （第四十七輪用虛構的 46 歲表哥重現）。士官的屆齡年份是確定的；尉官可能因為服役年限更早退伍，那一年寫「最晚」
    const up = pension.rankUp || null;
    const premise = up ? premiseOf(up) : '';
    // short：結論「建議路線：…」超過 40 字時用（多了前提、或工作名稱長；斷語照用完整的 title）
    return { id: 'pension', label: '撐到月退再轉', title: `${until}，先備好「${best.job.name}」${up ? `；${premise}` : ''}`, short: `${until}${up ? `，${premise}` : ''}`, target: best.job, year: pension.year,
      steps: [
        nowAt(`下班時間準備「${best.job.name}」：${best.job.skills}；能考的證照先考。`),
        !up ? null : up.ageOnly ? `還不是${up.to}的話，升${up.to}要的條件和名額先請人事單位講清楚：算算屆齡前趕不趕得上。`
          : `還不是${up.to}的話，升階的條件、名額和服役年限先請人事單位講清楚：算算趕不趕得上。`,
        '退輔會有職業訓練補助、報考國家考試的補習補助（以當年規定為準），能用就用。',
        !up ? null : up.ageOnly ? at(up.capYear, `沒升上${up.to}的話，這一年屆齡退伍、只能領一次退伍金：直接轉「${best.job.name}」，下班準備的東西正好用上。`)
          : `沒升上${up.to}的話，最晚 ${yearOf(up.capYear, birthYear)}就要退伍、只能領一次退伍金：直接轉「${best.job.name}」，下班準備的東西正好用上。`,
        at(pension.year, '服滿 20 年後轉換：有月退墊底，新工作從基層做起也不怕。'),
      ].filter(Boolean) };
  }
  if (best.distance === 'easy') {
    return { id: 'try', label: '先試做', title: `先兼職試做「${best.job.name}」`, target: best.job, year: when,
      steps: [nowAt(`用兼職、打工或假日班試做「${best.job.name}」一兩個月，確認體力、工時和收入能接受。`), at(when, '確定適合再正式轉換；同時學一門技術或考證照，讓收入和穩定度往上走。')] };
  }
  const bridge = best.bridge ? `跨很大：先到「${best.bridge.name}」累積經驗，再到「${best.job.name}」，比直接跳成功率高。` : null;
  // 你最在意的那一項，想去的工作偏低（最在意穩定卻想去自媒體）：除非存款撐得了一年，都先當副業
  const risky = attr && best.job[attr] === 1;
  if (runway === 'none' || (risky && runway !== 'year')) {
    return { id: 'side', label: '副業先行', title: `留著現職，「${best.job.name}」先當副業`, target: best.job, year: when,
      steps: [nowAt(`下班時間上課、做「${best.job.name}」的小專案，3 個月內做出能拿給人看的作品。`), bridge, at(when, '副業每個月有穩定收入（約現在收入的三成）再談轉換。')].filter(Boolean) };
  }
  if (runway === 'year') {
    return { id: 'switch', label: '全力轉換', title: `全力轉到「${best.job.name}」`, target: best.job, year: when,
      steps: [nowAt(`存款撐得住：可以全職投入學習（${best.job.skills}）。`), bridge, at(when, `正式轉換，給自己一年在「${best.job.name}」站穩。`)].filter(Boolean) };
  }
  return { id: 'prep', label: '準備好再換', title: `準備好再換到「${best.job.name}」`, target: best.job, year: when,
    steps: [nowAt(`準備：補能力（${best.job.skills}）、做作品、存 6 個月生活費。`), bridge, at(when, `正式轉換到「${best.job.name}」。`)].filter(Boolean) };
}

/** 建議路線的原因（一句白話）：為什麼是這一條，不是另一條——依你填的現況、最在意的事、能撐多久、月退年份 */
function pathReason(plan) {
  const W = plan.name || '你';
  const p = plan.path;
  const t = p.target;
  const it = t ? plan.items.find((x) => x.job.id === t.id) : null;
  const from = plan.from;
  const pen = plan.pension;
  const by = plan.birthYear ?? null;
  switch (p.id) {
    case 'stay': return `${W}沒有選想做的工作${from && plan.curOverall ? `，現在的「${from.name}」綜合 ${plan.curOverall.score}` : ''}：與其換跑道，不如在現在的位置把強項用出來、往上走。`;
    case 'move': return `${W}選的工作，綜合都沒有比現在的「${from.name}」高出 5 分以上：想換若是為了主管、薪水或工時，換環境就能解決，不必換行${pen && pen.id === 'wait' ? `；而且再 ${pen.toGo} 年就能領月退${pen.rankUp ? `，${premiseOf(pen.rankUp)}` : ''}` : ''}。`;
    case 'pension': {
      const at20 = pen.year ? `${yearOf(pen.year, by)}服滿 20 年（還要 ${pen.toGo} 年）` : `再 ${pen.toGo} 年服滿 20 年`;
      // 還不是士官長、校官要升上去才撐得到：補一句規定（第四十七輪）
      return `${at20}就能領月退，月退和一次退伍金差很多：先準備、滿 20 年再轉最划算。${pen.rankUp ? `${pen.rankUp.why}，要先升上${pen.rankUp.to}才撐得到那一年。` : ''}`;
    }
    case 'side': return plan.runway === 'none' ? '收入不能變少：直接轉換的空窗期風險太大，先用副業累積經驗和收入。'
      : `${W}最在意「${plan.priority ? plan.priority.label : '穩定'}」，但「${t.name}」在這一項偏低：除非存款撐得了一年，先當副業最保險。`;
    case 'switch': return `存款撐得了一年，而且「${t.name}」比現在的工作更適合${W}：可以全心投入學習、一次轉過去。`;
    case 'try': return `「${t.name}」入門門檻比較低：先兼職試做，確認體力、工時和收入都能接受，再正式轉換。`;
    // 沒填技能、證照時算不出準備度（readiness 是 null）：只講方向
    case 'prep': return `「${t.name}」比現在的工作更適合${W}${it && it.readiness ? `，但準備度只有 ${it.readiness.pct}` : '，但還沒準備好'}：先補能力、做作品、存生活費，準備好再換。`;
    case 'start': return `${W}還沒有正式的工作可以比：「${t.name}」是選定的方向裡綜合最高的，先用實習、兼職或短期課程試。`;
    case 'explore': return '還沒選想做的工作，也沒有現在的工作可以比：先從「綜合推薦」挑一兩個方向試。';
    default: return '依填的現況、最在意的事、能撐多久和人生時間軸排出來的。';
  }
}

// 推薦工作的行業五行有沒有對上喜用（jobFit 的 hit）
const ys0 = (s) => s.fit.hit.join('、');

// 時機那一點講流年的訊號：術語第一次出現就接白話（docs/specs/teacher-voice.md）。斷語太擠，只寫名稱
const SIGNAL_TEXT = {
  傷官年: '傷官年（主改變、表現）', 七殺年: '七殺年（主挑戰、突破）', 偏印年: '偏印年（主轉型、專精）', 食神年: '食神年（主才華被看見）',
  偏財年: '偏財年（主機會、副業）', 正官年: '正官年（主升遷、名分）', 正財年: '正財年（主加薪、穩定收入）', 沖月支: '沖月支（工作、環境變動）',
  交大運: '交大運（換下一個十年運）', 新循環: '生命靈數新循環（九年一輪的第一年）', 木星回歸: '木星回歸（12 年一次的擴張期）',
};
// 六十歲以上：講升遷、加薪、副業、工作變動的幾個換掉（流年十神的長輩講法，和人生時間軸 lifeline-texts.js 的長輩版同一套）
const SIGNAL_TEXT_OLD = {
  ...SIGNAL_TEXT, 偏印年: '偏印年（主學習、靜心）', 食神年: '食神年（主享受生活、興趣）', 偏財年: '偏財年（主人脈、活動）',
  正官年: '正官年（主名聲、受敬重）', 正財年: '正財年（主安穩、守成）', 沖月支: '沖月支（手上的事、環境變動）',
};
// 斷語看得到，不寫十神名稱（傷官年、七殺年是術語，2026-12-13 使用者要術語收起來）：講這一年主什麼；名稱和白話在時機那一點的為什麼
const SIGNAL_PLAIN = {
  傷官年: '主改變', 七殺年: '主挑戰、突破', 偏印年: '主轉型', 食神年: '主才華被看見', 偏財年: '主機會', 正官年: '主升遷',
  正財年: '主加薪', 沖月支: '主工作變動', 交大運: '換下一個十年運', 新循環: '九年循環的第一年', 木星回歸: '主擴張',
};
// 推薦的前 3 個各一句原因：工作性質對上哪一型、行業五行是不是喜用、綜合
const recsWhy = (recs, q) => `${recs.map((s) => {
  const bits = [];
  if (s.fit.matched.length) bits.push(NATURES[s.fit.matched[0]].label);
  const hit = ys0(s);
  if (hit) bits.push(`${hit}是喜用`);
  return `「${s.job.name}」綜合 ${s.overall.score}${bits.length ? `（${bits.join('、')}）` : ''}`;
}).join('；')}。除了命理${q ? '和測驗' : ''}，收入、穩定、AI 影響也一起比過，而且分屬不同類別。`;

// 路線那一年做什麼：留下是衝刺、還沒工作是起步，其他都是轉換
const ACT = { stay: '衝', start: '起步', explore: '起步' };

/**
 * 老師叮嚀（工作）：2026-12-13 口吻範本是當面算命的老師——「考不上才去學才藝」：先拚一個、沒成有備案；
 * 最後一句講什麼時候動、現在做什麼、不用急。依建議路線組（不能每個人同一句）；60 字內，工作名稱太長就退回不帶備案的講法。
 * 備案：想做的工作裡綜合第二高的，沒有就用綜合推薦（都排除路線的目標和現在的工作）
 */
export function careerClosing(plan, recs, by) {
  const path = plan.path;
  const rec = recs[0] || null;
  const A = path && path.target ? path.target.name : rec ? rec.job.name : '';
  const backup = [...(plan.items || [])].sort((a, b) => b.overall.score - a.overall.score).map((x) => x.job)
    .concat(recs.map((x) => x.job))
    .find((j) => j && j.name !== A && !(plan.from && j.id === plan.from.id));
  const B = backup ? backup.name : '';
  const thisYear = plan.years && plan.years[0] ? plan.years[0].year : null;
  const at = path && path.year ? (path.year === thisYear ? '今年' : yearAge(path.year, by, ' 年')) : '';
  const fit60 = (list) => list.filter(Boolean).find((v) => v.length <= 60) || '';
  if (!path) return A ? fit60([B && `先拚「${A}」，沒成「${B}」也走得通：方向定了就專心準備。`, `先拚「${A}」：方向定了就專心準備。`]) : '';
  // 留下、撐到月退：總結已經講了「留在…往上走；哪一年是衝的年份」「撐到哪一年領月退，先備好…」，
  // 叮嚀再講一次就是同一句看兩遍（2026-12-13 量到工作總評的叮嚀和總結逐字重複）：只講總結沒講的——那一年開口要什麼、現在做什麼、備案
  const ask = at ? `${at}開口爭取升遷` : '升遷要自己開口爭取';
  switch (path.id) {
    case 'explore': return '方向不用急著定：每個方向試三個月，做了才知道合不合。';
    case 'start': return fit60([B && `先拚「${A}」，沒成「${B}」也走得通：做一兩年，方向自然清楚。`, `先拚「${A}」：做一兩年，方向自然清楚，不用急。`]);
    case 'stay': return fit60([B && `${ask}；真的待不下去，「${B}」也走得通。`, `${ask}，拼一下就有。`]);
    // 先換環境：斷語已經講了「宜先換環境，不急著換行」，叮嚀不再從這句講起（2026-12-15 掃 10 種情境量到逐字重講）
    case 'move': return fit60([`「${A}」先當興趣：換了環境還是更喜歡它，再換行也不遲。`, '先想清楚要離開的是人、錢還是這一行，再動。']);
    // 還不是士官長、校官要升上去才撐得到月退（rankUp）：不說「有月退墊底」，講哪一年轉都用得到（第四十七輪）
    case 'pension': return fit60([B && `下班時間先把能考的證照考起來；「${A}」沒成，「${B}」也走得通。`,
      plan.pension && plan.pension.rankUp ? '下班時間先把能考的證照考起來：不管哪一年轉，都用得到。' : '下班時間先把能考的證照考起來：有月退墊底，轉行從基層做起也不怕。']);
    case 'try': return fit60([B && `先兼職試「${A}」：做得來再轉，不合就換「${B}」試。`, `先兼職試「${A}」：做得來再轉，不用急著辭。`, '先兼職試做：做得來再轉，不用急著辭。']);
    case 'side': return fit60([`「${A}」先當副業：每個月有穩定收入再轉，現在不用急著辭。`, '副業先做起來：每個月有穩定收入再轉，現在不用急著辭。']);
    case 'switch': return fit60([B && `全力拚「${A}」，沒成「${B}」也走得通：給自己一年，拼一下就有。`, `全力拚「${A}」：給自己一年，拼一下就有。`, '全力拚新工作：給自己一年，拼一下就有。']);
    default: {
      // prep：準備好再換；今年就排得上時說「今年就轉」，不說「今年再轉」
      const go = at === '今年' ? '今年就轉' : at ? `${at}再轉` : '準備好再轉';
      return fit60([B && `${go}「${A}」：這之前補能力、存生活費；沒成，「${B}」也走得通。`, `${go}「${A}」：這之前補能力、存生活費，不用急。`, '準備好再轉：這之前補能力、存生活費，不用急。']);
    }
  }
}

/**
 * 天賦要兩家以上同斷（工作頁票數說明「兩個以上系統都投的才算天賦」）。buildCareer 沒有一型同斷時 natures 是票最多的兩型、
 * 各只有一家說到：top 回 null（斷語不寫「天賦屬…」），split 標起來改講沒有兩家同斷（第二十九輪；以前照樣寫「姨婆天賦屬穩定制度型」）。
 * 自己組的 natures 沒有 count 時當作同斷。
 */
function talentOf(natures) {
  const lead = natures[0] || null;
  const agreed = !!lead && (lead.count ?? 2) >= 2;
  return { top: agreed ? lead : null, split: !!lead && !agreed };
}
/** 天賦那一點（沒有兩家同斷時）：照實講哪一家指向哪一型（命理依據，同有共識時的寫法）、各只有一家說到，不下結論 */
function splitPoint(natures, so) {
  return {
    tone: 'info',
    claim: '天賦：沒有兩家同斷',
    because: `${natures.map((n) => (n.sources && n.sources.length ? `${pointing(n)}${n.label}` : n.label)).join('，')}，${natures.length > 1 ? '各' : ''}只有一家說到，先不下結論。`,
    so,
  };
}

/**
 * 老師總評看孩子的做法：上學的孩子講社團、營隊、比賽；學齡前講玩什麼、看什麼，方向長大再定
 * （2027-01-02 用虛構的小芽（10 個月大）重現：「社團、比賽、專題都是練習」「有興趣的先找相關的營隊、社團試試」「書桌照有利的方位擺：讀書更定心」）
 */
const KID_TOTAL = withTot({
  tot: {
    use: (n) => `平常陪著玩：${TOT_PLAY[n.key]}。`,
    split: (W) => `玩具、圖畫書、遊戲輪著來，記下${W}玩得最起勁的是哪一類，方向慢慢看得出來。`,
    more: '到「綜合推薦」看每一個在做什麼、收入多少：當作將來的參考，現在不用選。',
    closing: (W) => [`方向長大再定：現在多陪${W}玩、多帶出門看，喜歡什麼自然看得出來。`],
    steps: () => ['玩具、圖畫書、遊戲：不同類的輪著來，看孩子最常選哪一種。', '路上看到各種工作的人，就講給孩子聽：在做什麼、幫了誰的忙。'],
    study: '學東西快不快、怎麼陪著學、哪幾年學得最順',
    desk: '孩子睡的房間照有利的方位擺：睡得安穩',
  },
  young: {
    use: (n) => `現在多做用得到「${n.edge}」的事：社團、比賽、專題都是練習。`,
    split: (W) => `多接觸不同的活動，記下${W}做得最起勁的是哪一類，再定方向。`,
    more: '到「綜合推薦」看每一個在做什麼、收入多少；有興趣的先找相關的營隊、社團試試。',
    closing: (W, A) => [A && `先讓${W}多接觸「${A}」這一類的事：做得起勁，就是將來的路。`, '方向不用急著定：多接觸、多嘗試，做得起勁的那條就是路。'],
    steps: (split) => [
      // 沒有兩家同斷時沒有「天賦」可挑（第二十九輪）：不同類的都試，和天賦那一點的做法一致
      split ? '社團、營隊、比賽：不同類的各試一種，玩一學期看看。' : '社團、營隊、比賽：挑用得到天賦的那一種，玩一學期看看。',
      '有興趣的工作，找做這一行的親友聊一次：每天在做什麼、辛苦在哪裡。',
    ],
    study: '考運、讀書方法和適合考試的年份',
    desk: '書桌照有利的方位擺：讀書更定心',
  },
});

/**
 * 老師總評（看未滿 18 歲的孩子）：只講天賦和將來的方向，不講現況、轉換路線、哪一年動，也不叫人去擇日、起卦問要不要換。
 * 2026-12-15 用虛構的六歲小孩重現大人版：斷語「先填「小寶的狀況」（現在的工作…）」、三行結論「2031（11 歲）是轉換的好時機」
 * 「面試、簽約、遞辭呈的日子，用「運勢 → 挑日子」挑順的」、叮嚀「先拚「水電／冷氣技師」…方向定了就專心準備」。
 */
function kidMaster(plan, natures) {
  const W = plan.name;
  const K = KID_TOTAL[plan.tot ? 'tot' : 'young'];
  const { top, split } = talentOf(natures);
  const q = plan.quiz;
  const recs = (plan.recommend || []).slice(0, 3);
  const rec = recs[0] || null;
  // 想做的工作（孩子自己說的）照綜合排
  const mine = [...plan.items].sort((a, b) => b.overall.score - a.overall.score);
  const fit90 = (list) => list.find((v) => v.length <= 90) || list[list.length - 1];
  const verdict = top && rec ? fit90([`${W}天賦屬${top.label}，將來最合「${rec.job.name}」這一類的工作。`, `${W}天賦屬${top.label}。`])
    : top ? `${W}天賦屬${top.label}。`
      : rec ? fit90([`${W}將來最合「${rec.job.name}」這一類的工作。`, `${W}的方向不用急著定。`]) : `${W}的方向不用急著定。`;
  const points = [];
  if (top) {
    points.push({
      tone: 'good',
      inVerdict: verdict.includes(`天賦屬${top.label}`),
      claim: `天賦：${top.label}`,
      because: `${top.sources && top.sources.length ? pointsTo(top) : '命理看工作性質偏這一型：'}${top.desc}`,
      so: K.use(top),
    });
  } else if (split) {
    points.push(splitPoint(natures, K.split(W)));
  }
  if (q) {
    points.push({
      tone: 'info',
      claim: q.code ? `測驗：興趣偏「${q.names.join('、')}」` : '測驗：興趣沒有特別偏哪一型',
      because: q.code ? `興趣代碼 ${q.code} 是最強的類型；${q.ei.label}。興趣對的事做得久，成就感也高。` : `六種興趣都差不多強；${q.ei.label}。`,
      so: `到「${mine.length ? `${W}的選項比一比` : '綜合推薦'}」看每個工作的「興趣相符」。`,
    });
  }
  if (mine.length) {
    const best = mine[0];
    const want = plan.tot ? '想看' : '想做'; // 學齡前還說不出想做什麼，是大人想看看合不合（tool-career.js 的表單同一個說法）
    points.push({
      tone: best.fit.level === '要多花力氣' ? 'info' : 'good',
      claim: [`${want}的「${best.job.name}」：綜合 ${best.overall.score}`, `${want}的工作：綜合最高 ${best.overall.score}`].find((t) => t.length <= 40),
      because: `綜合看${best.overall.parts.map((x) => `${x.label} ${x.value}`).join('、')}；命理上屬「${best.fit.level}」。`,
      so: `到「${W}的選項比一比」看收入、將來怎麼入行、要補哪些能力。`,
    });
  }
  if (recs.length) {
    // 斷語點名過的工作不再列（同大人版）
    const named = recs.map((s) => `「${s.job.name}」`).filter((n) => !verdict.includes(n));
    const fits = named.map((_, i) => `將來也可以考慮：${named.slice(0, named.length - i).join('')}`).find((t) => t.length <= 40);
    points.push({
      tone: 'good',
      claim: fits || '將來可以考慮的方向',
      because: recsWhy(recs, q),
      so: K.more,
    });
  }
  const A = mine[0] ? mine[0].job.name : rec ? rec.job.name : '';
  const closing = K.closing(W, A).filter(Boolean).find((v) => v.length <= 60);
  return {
    badge: null,
    verdict,
    closing,
    points: withSpan(points, natalSpan()),
    why: plan.notes.slice(0, 5),
    remedies: [{ title: '從小試試看', steps: K.steps(split) }],
    boosts: [],
    combos: [
      { label: '人生時間軸', why: '每一年的運勢和要注意的月份', go: ['destiny', { tool: 'liunian' }] },
      { label: '人生專題', why: K.study, go: ['destiny', { tool: 'topics', topic: 'study' }] },
      { label: '開運佈置', why: K.desk, go: ['destiny', { tool: 'fengshui' }] },
    ],
  };
}

// 「動」的年份：順或偏順，又有變動、升遷的訊號（和 career.js careerTimeline 的 go 同一個條件，兩處講的年份才對得上）
const isGo = (x) => LEVEL_RANK[x.level] >= 3 && (x.tags || []).some((t) => GO_TAGS.includes(t));
// 那一年在工作時間軸上標什麼：衝（go）、守（hold：偏守、守）、其他是穩（steady），和 careerTimeline 的 mode 同一個條件
const modeOfYear = (x) => (isGo(x) ? 'go' : LEVEL_RANK[x.level] <= 1 ? 'hold' : 'steady');
const carefulOf = (avoid, by) => (avoid.length ? `${yearsOf(avoid, by)}流年要守，${avoid.length > 1 ? '那兩年' : '那一年'}新的事先緩，顧好身體。` : '');

/**
 * 哪一年適合開始新的事（長輩的講法）：長輩版老師總評，和大人 60 歲前沒有可以排的年份時（快 60 歲的人）共用（第三十三輪）。
 * list：要看的年份（careerPlan 的 years）；careful：哪幾年流年要守的那一句（carefulOf）；沒有動的年份回傳 null
 */
function startNewPoint(list, careful, by) {
  const g = list.find(isGo);
  if (!g) return null;
  const yr = (y) => yearOf(y, by);
  const said = g.tags.filter((t) => GO_TAGS.includes(t)).map((t) => SIGNAL_TEXT_OLD[t] || t).join('、');
  return {
    ...yearSpan([g.year], { birthYear: by, rule: YEAR_RULE.bazi }),
    kind: 'when',
    tone: 'good',
    claim: `${yr(g.year)}適合開始新的事`,
    because: `${yr(g.year)}流年「${g.level}」${said ? `，逢${said}` : ''}：宜學新東西、出門走走，想做的事可以開始。`,
    so: careful || '報名課程、出遠門，用「運勢 → 挑日子」挑順的日子。',
  };
}

/**
 * 老師總評（看六十歲以上的長輩）：天賦和想找點事做時怎麼用、哪一年適合開始新的事；不排轉換路線，不講面試、遞辭呈、轉行，
 * 也不從全部工作裡挑推薦（careerPlan 的 old）。還在上班、想做的工作有填的，照樣比。
 * 2026-12-18 第三十一輪用虛構的姑婆（78 歲）重現大人版：斷語「最合「未分類其他教學專業人員」；先填「姑婆的狀況」…老師再幫你比、排時間」、
 * 三行結論「轉行也可以考慮：「AI 工程師」「硬體研發工程師」」「2031（83 歲）是轉換的好時機」「面試、簽約、遞辭呈的日子…」，
 * 叮嚀「先拚「未分類其他教學專業人員」…方向定了就專心準備」。
 * 時機用工作運時間軸的「動」（順或偏順，又有變動、升遷的訊號）：和畫面上的時間軸同一個判斷，兩處講的年份才對得上。
 */
function oldMaster(plan, natures, by) {
  const W = plan.name;
  const { top, split } = talentOf(natures);
  const q = plan.quiz;
  const O = top ? OLD_NATURE[top.key] : null;
  // 還在上班（填了現在的工作，不是退休、家管這類狀態）：不假設已經退休在找事做，先講現在的工作
  const working = !!(plan.from && !plan.from.status);
  const verdict = top ? (working ? `${W}天賦屬${top.label}；現在的工作做得來就繼續，想多找點事就${O.do}。` : `${W}天賦屬${top.label}，想找點事做就${O.do}。`)
    : working ? `${W}現在的工作做得來就繼續；想多找點事，從做得開心、做得順手的事挑起。` : `${W}想找點事做，從做得開心、做得順手的事挑起就好。`;
  const points = [];
  if (top) {
    points.push({
      tone: 'good',
      inVerdict: true,
      claim: `天賦：${top.label}`,
      because: `${top.sources && top.sources.length ? pointsTo(top) : `命理看${W}做事的性質偏這一型：`}${top.desc}`,
      so: `本錢是「${top.edge}」：兼差、當志工、幫家裡的忙都用得上；要防的是${O.trap}。`,
    });
  } else if (split) {
    points.push(splitPoint(natures, '這幾類各試一次，做得順手的再往下做。'));
  }
  if (q) {
    points.push({
      tone: 'info',
      claim: q.code ? `測驗：興趣偏「${q.names.join('、')}」` : '測驗：興趣沒有特別偏哪一型',
      because: q.code ? `興趣代碼 ${q.code} 是${W}最強的類型；${q.ei.label}。興趣對的事做得久，也做得開心。` : `六種興趣都差不多強；${q.ei.label}。`,
      so: `想做的事挑興趣相符的；測驗和命盤合不合，看「${W}適合做什麼（深入說明）」。`,
    });
  }
  if (plan.from && !plan.from.status && plan.curOverall) {
    points.push({
      tone: plan.curFit && plan.curFit.level === '要多花力氣' ? 'bad' : 'info',
      claim: `現在的「${plan.from.name}」：綜合 ${plan.curOverall.score}`,
      because: `綜合看${plan.curOverall.parts.map((x) => `${x.label} ${x.value}`).join('、')}${plan.curFit ? `；命理上屬「${plan.curFit.level}」` : ''}。`,
      so: '做得來就照自己的步調做；想減量時，先把交接安排好。',
    });
  }
  const mine = [...plan.items].sort((a, b) => b.overall.score - a.overall.score);
  if (mine.length) {
    const best = mine[0];
    points.push({
      tone: best.fit.level === '要多花力氣' ? 'info' : 'good',
      claim: [`想做的「${best.job.name}」：綜合 ${best.overall.score}`, `想做的工作：綜合最高 ${best.overall.score}`].find((t) => t.length <= 40),
      because: `綜合看${best.overall.parts.map((x) => `${x.label} ${x.value}`).join('、')}；命理上屬「${best.fit.level}」。`,
      so: `到「${W}的選項比一比」看收入、穩定、生活平衡和要補的能力。`,
    });
  }
  const careful = carefulOf(plan.timing.avoid, by);
  // 今年的流年剩不到三個月（careerPlan 的 late）：從明年看，不說「今年適合開始新的事」
  const ahead = (plan.years || []).slice(plan.late ? 1 : 0);
  const go = startNewPoint(ahead, careful, by);
  if (go) points.push(go);
  else if (ahead.length) {
    points.push({
      ...yearSpan(ahead.map((x) => x.year), { birthYear: by, rule: YEAR_RULE.bazi }),
      kind: 'when',
      tone: 'info',
      claim: plan.late ? '接下來這幾年照自己的步調過' : '這十年照自己的步調過',
      // 從明年看時寫明從哪一年起：今年那一列時間軸上還看得到，可能正好是「動」
      because: `${plan.late ? `${yearOf(ahead[0].year, by)}起的 ${ahead.length} 年` : `未來 ${ahead.length} 年`}沒有流年順又逢變動的年份：日子以安穩為主，想做的事不用趕。`,
      so: careful || '想做的事挑順的日子開始：用「運勢 → 挑日子」。',
    });
  }
  // 叮嚀照算出來的結果換：有想做的工作講那一個，有天賦講那一型的做法
  const A = mine[0] ? mine[0].job.name : '';
  const closing = A ? `「${A}」先試一陣子：累了就停，開心才做得久。` : O ? O.tip : '做得開心、身體顧好，比做得多重要。';
  return {
    badge: null,
    verdict,
    closing,
    points: withSpan(points, natalSpan()),
    why: plan.notes.slice(0, 5),
    remedies: [{ title: '怎麼開始', steps: [
      '先用志工、短期兼差或幫家裡的忙試一兩個月，做得開心再多排時間。',
      '每週排兩三個半天就好，作息和身體排第一。',
    ] }],
    boosts: [],
    combos: [
      { label: '人生時間軸', why: '每一年的運勢和要注意的月份', go: ['destiny', { tool: 'liunian' }] },
      { label: '挑日子', why: '報名課程、出遠門挑順的日子', go: ['today', { focus: 'choose-day' }] },
      { label: '人生專題', why: '健康：作息和身體要注意的地方', go: ['destiny', { tool: 'topics', topic: 'health' }] },
      { label: '解惑', why: '卡在「要不要做」時起一卦，看趨勢和做法', go: ['oracle', { panel: 'jiehuo' }] },
    ],
  };
}

/**
 * 老師總評（工作）：斷語一句話（天賦、建議路線、哪一年動）；重點逐點講天賦、測驗、現況、路線、時機，每一點附原因和做法；
 * 細節（每個選項的比較、怎麼入行、十年工作運）在畫面上其他卡片，這裡不重複。
 * 使用者回饋（2026-11-29）：以前斷語是「命理看天賦偏…測驗看…現在的…建議…」一長串標籤，原因要到下面才看得到。
 * 2026-12-12 改成命理老師的口吻：不用「老師看…：」開場、不講分數怎麼算；年份帶實歲。
 * points 的 kind：path 建議路線、when 什麼時候動（整本報告 core/report.js 只印這兩點，其餘是帶人看頁面上的選項和分數）。
 * @param plan careerPlan 的結果；natures：buildCareer 的 natures（最強的工作性質，含優勢與地雷、哪幾個依據指向這一型）
 * @param birthYear 國曆出生年；預設用 plan.birthYear。路線步驟、提醒的年份在 careerPlan 就寫好了，所以畫面要把出生年傳給 careerPlan
 */
export function careerMaster(plan, natures = [], birthYear = plan.birthYear ?? null) {
  if (plan.young) return kidMaster(plan, natures);
  const W = plan.name;
  const by = Number.isInteger(birthYear) ? birthYear : null;
  if (plan.old) return oldMaster(plan, natures, by);
  const yr = (y) => yearOf(y, by);
  const { top, split } = talentOf(natures);
  const q = plan.quiz;
  const rec = plan.recommend && plan.recommend[0];
  const path = plan.path;
  // why：「補充或修正你的想法」（careerPlan 的提醒），畫面上收在重點下面
  const why = plan.notes.slice(0, 5);
  const remedies = [];
  const boosts = [];
  // 時機：路線排的那一年（沒有路線就用十年裡最好的一年）。那一年的流年從 plan.years 找（路線的年份不一定在 timing.best 裡）
  const tYear = path && path.year ? path.year : plan.timing.best[0] ? plan.timing.best[0].year : null;
  const stay = !!path && path.id === 'stay';
  const lineOf = tYear ? (plan.years || []).find((x) => x.year === tYear) : null;
  const bestOf = tYear ? plan.timing.best.find((x) => x.year === tYear) : null;
  // 留下往上走看升遷的訊號（正官、正財也算），換跑道只看變動的訊號（和 changeTiming 同一組）
  const signals = lineOf ? (lineOf.tags || []).filter((t) => (stay ? GO_TAGS : CHANGE_TAGS).includes(t)) : bestOf ? bestOf.signals : [];
  const level = lineOf ? lineOf.level : bestOf ? bestOf.level : null;
  const act = path ? ACT[path.id] || '轉換' : '轉換';
  // 沒在上班的大人（待業、學生、全職照顧家庭、60 歲前退休：現在的工作是狀態型）沒有升遷可談、沒有辭呈可遞、也沒有「行」可轉。
  // 以前照上班族講「面試、寫履歷、談升遷時…」「轉行也可以考慮」（第四十九輪用虛構的待業阿美、學生小傑、家管淑芬、52 歲退休的老陳重現）。
  // 沒填現在的工作、軍職已過現役年齡（plan.from 是 null）不知道有沒有在上班，照原本的講法
  const idle = !!(plan.from && plan.from.status);
  // 擇日挑哪種日子：留下來的人談升遷、加薪；起步的人（沒在上班、還沒有正式工作）沒有辭呈可遞，挑面試、報到。
  // 時機那一點的「怎麼做」和「搭配看」的擇日說明用同一組字：以前搭配看一律寫「面試、簽約、遞辭呈」，同一張卡前後打架
  const dayFor = stay ? '談升遷、加薪' : act === '起步' ? '面試、報到' : '面試、簽約、遞辭呈';
  // 那一年怎麼講，和同一頁工作時間軸那一年的衝、穩、守同一個判斷（第三十六輪）：以前流年「平」、時間軸標「穩」的年份
  // 也寫「是轉換的好時機」，路線排在近幾年、沒有衝的年份時更常見（840 組試算有 251 組對不上）。
  // 撐到月退的年份可能排在十年外（時間軸那一年沒有標記），照舊講好時機：理由是月退，原因那一句寫
  const mode = lineOf ? modeOfYear(lineOf) : 'go';
  const timeWord = mode === 'go' ? (stay ? '是衝的年份' : `是${act}的好時機`)
    : mode === 'steady' ? (stay ? '穩中有變' : path ? `照計畫${act}` : `可以考慮${act}`)
    : `宜守，${act}先求穩`;
  // 推薦不只一個（使用者回饋：「轉行工作不要只有一個」）：綜合推薦的前 3 個（已經是不同類別）
  const recs = (plan.recommend || []).slice(0, 3);
  const others = recs.slice(1).map((s) => `「${s.job.name}」`).join('');
  // 斷語一句話（90 字內）：天賦＋建議路線＋哪一年動；太長先拿掉天賦、再拿掉流年的訊號
  const fit90 = (list) => list.find((v) => v.length <= 90) || list[list.length - 1];
  let verdict;
  if (!plan.from && !plan.items.length) {
    const lead = [top ? `${W}天賦屬${top.label}` : '', rec ? `${top ? '' : W}最合「${rec.job.name}」` : ''].filter(Boolean).join('，');
    verdict = `${lead ? `${lead}；` : ''}先填「${W}的狀況」（現在的工作、最在意的事、想做的工作），老師再幫你比、排時間。`;
  } else if (path) {
    // 守的年份不講訊號：「主擴張，宜守」前後打架（訊號照樣寫在時機那一點的為什麼）
    const sig = signals.length && mode !== 'hold' ? `${SIGNAL_PLAIN[signals[0]] || ''}${SIGNAL_PLAIN[signals[0]] ? '，' : ''}` : '';
    // 撐到月退的年份已經寫在路線裡；沒有年份（先找方向）不講時機
    const when = (withSig) => (path.year && path.id !== 'pension' ? `；${yr(path.year)}${withSig ? sig : ''}${timeWord}` : '');
    const make = (talent, withSig) => `${talent && top ? `${W}天賦屬${top.label}，宜` : `${W}宜`}${path.title}${when(withSig)}。`;
    verdict = fit90([make(true, true), make(false, true), make(false, false)]);
  } else if (rec) {
    verdict = fit90([`${W}最合「${rec.job.name}」${others ? `，${others}也可以比` : ''}。`, `${W}最合「${rec.job.name}」。`]);
  } else verdict = `${W}先選想做的工作，老師再幫你比。`;
  // 斷語講過的點不進三行結論（2026-12-15 #287：以前三行是「天賦：…」「建議路線：…」，斷語剛講完又唸一次）。
  // 用斷語實際的字判斷：太長時 fit90 會拿掉天賦，拿掉的那一點就照樣進三行
  const saidTalent = !!top && verdict.includes(`天賦屬${top.label}`);

  const points = [];
  if (top) {
    points.push({
      tone: 'good',
      inVerdict: saidTalent,
      claim: `天賦：${top.label}`,
      because: `${top.sources && top.sources.length ? pointsTo(top) : `命理看${W}的工作性質偏這一型：`}${top.desc}`,
      so: `面試、寫履歷${idle ? '' : '、談升遷'}時，把「${top.edge}」講具體。`,
    });
  } else if (split) {
    points.push(splitPoint(natures, q ? '以測驗的興趣為準：先試做一份相關的工作，做得來再定方向。' : '做「興趣與性格測驗」，或先試做一份相關的工作，做得來再定方向。'));
  }
  if (q) {
    points.push({
      tone: 'info',
      claim: q.code ? `測驗：興趣偏「${q.names.join('、')}」` : '測驗：興趣沒有特別偏哪一型',
      because: q.code ? `興趣代碼 ${q.code} 是${W}最強的類型；${q.ei.label}。興趣對的工作做得久，成就感也高。` : `六種興趣都差不多強；${q.ei.label}。`,
      so: `到「${W}的選項比一比」看每個工作的「興趣相符」。`,
    });
  }
  if (plan.from && !plan.from.status && plan.curOverall) {
    points.push({
      tone: plan.curFit && plan.curFit.level === '要多花力氣' ? 'bad' : 'info',
      claim: `現在的「${plan.from.name}」：綜合 ${plan.curOverall.score}`,
      because: `綜合看${plan.curOverall.parts.map((x) => `${x.label} ${x.value}`).join('、')}${plan.curFit ? `；命理上屬「${plan.curFit.level}」` : ''}。`,
      so: plan.items.length ? `到「${W}的選項比一比」和想做的工作並排比。` : '想換的話，先選想做的工作，老師幫你並排比。',
    });
  }
  if (path) {
    // 有路線時斷語一定講路線（三種長度都帶 path.title）；現在先做什麼由老師叮嚀講，完整步驟在化解
    // 結論 40 字內：太長改用路線的短標題（撐到月退多了「前提是 50 歲前升上士官長」、或工作名稱長時，第四十七輪）
    const claim = [path.title, path.short].filter(Boolean).map((t) => `建議路線：${t}`).find((t) => t.length <= 40) || `建議路線：${path.label}`;
    // 撐到月退的路線寫明是哪一年（服滿 20 年那年，不是流年）；其他路線講的是方向，哪一年動由下面時機那一點講
    const until = path.id === 'pension' && path.year ? yearSpan([path.year], { birthYear: by }) : {};
    points.push({ ...until, kind: 'path', tone: path.id === 'stay' || path.id === 'switch' ? 'good' : 'info', inVerdict: true, claim, because: pathReason(plan), so: path.steps[0] });
    remedies.push({ title: `建議路線：${path.title}`, steps: path.steps });
  }
  // 轉行可以考慮的方向：前 3 個各一句原因（工作性質對上哪一型、行業五行是不是喜用、綜合）
  if (recs.length) {
    // 結論直接點名（斷語講過的工作不再列）：以前只寫「轉行可以考慮的 3 個方向」，路線、天賦移出三行後，這一行要自己有內容
    const named = recs.map((s) => `「${s.job.name}」`).filter((n) => !verdict.includes(n));
    // 沒在上班的人沒有「行」可轉：斷語點了名（從「…」開始）寫「也可以考慮」，沒點名（先找方向）寫「可以考慮」
    const lead = idle ? (path && path.target ? '也可以考慮' : '可以考慮') : '轉行也可以考慮';
    const fits = named.map((_, i) => `${lead}：${named.slice(0, named.length - i).join('')}`).find((t) => t.length <= 40);
    const kind = idle ? '' : '轉行';
    points.push({
      tone: 'good',
      claim: fits || (recs.length > 1 ? `${kind}可以考慮的 ${recs.length} 個方向` : `${kind}可以考慮的方向`),
      because: recsWhy(recs, q),
      // 不寫「老師幫你比」：還沒填狀況時斷語結尾就是「老師再幫你比、排時間」，三行結論又唸一次
      so: '到「綜合推薦」看每一個的原因和收入；有興趣就按「加到想做的工作」，跟其他選項並排比、排時間。',
    });
  }
  if (tYear) {
    const lv = level ? LEVEL_RANK[level] : null;
    const said = signals.map((t) => SIGNAL_TEXT[t] || t).join('、');
    let because;
    if (path && path.id === 'pension') {
      const up = plan.pension && plan.pension.rankUp;
      because = `${yr(tYear)}服滿 20 年，有月退墊底再轉最划算${up ? `，${premiseOf(up)}` : ''}${level ? `；那一年流年「${level}」` : ''}。`;
    } else if (level) {
      // 和時間軸同一個判斷：衝的年份才說宜動；穩的年份照計畫走；守的年份要先找好下一份（還沒有工作的人先用實習、兼職試）
      const steady = stay ? '照計畫累積實力，機會來了再開口爭取' : said ? '可以動，但照計畫走，不必搶快' : '沒有大變動的氣，照計畫走，不必搶快';
      const hold = act === '起步' ? '先用實習、兼職試，不要一次投入全部' : '動之前先找好下一份，不要裸辭';
      const advice = mode === 'go' ? (stay ? '宜爭取升遷、加薪' : `宜${act}、開新局`) : mode === 'steady' ? steady : hold;
      because = `${yr(tYear)}流年「${level}」${said ? `，逢${said}` : ''}：${advice}。`;
    } else because = `${yr(tYear)}是近年最順、最適合動的一年。`;
    // 要守的年份可能在推薦的年份之後：先講排在哪一年，再講哪幾年別裸辭，順序才不會倒過來
    const avoid = plan.timing.avoid;
    const noQuit = avoid.length && path && ['prep', 'switch', 'side'].includes(path.id);
    const rest = avoid.filter((y) => y !== tYear);
    // 留下來的人不遞辭呈、還沒有工作的人沒有辭呈可遞：擇日挑的是談升遷、面試報到的日子（dayFor）
    let so = `${dayFor}的日子，用「運勢 → 挑日子」挑順的。`;
    if (noQuit && avoid.includes(tYear)) so = `${yr(tYear)}流年要守：先找好下一份再遞辭呈${rest.length ? `，${yearsOf(rest, by)}也一樣` : ''}，不要裸辭。`;
    else if (noQuit) so = `正式離職排在 ${yr(tYear)}；${yearsOf(avoid, by)}流年要守，${avoid.length > 1 ? '那兩年' : '那一年'}先別裸辭，只做準備、上課、副業。`;
    // 斷語已經寫了那一年（路線的年份、撐到哪一年領月退）就不進三行；沒有路線時斷語不講年份，這一點照樣列。
    // 只有衝的年份標好（綠色）：穩、守的年份是照計畫走、先求穩，標一般
    points.push({ ...yearSpan([tYear], { birthYear: by, rule: YEAR_RULE.bazi }), kind: 'when', tone: mode === 'go' ? 'good' : 'info', inVerdict: verdict.includes(yr(tYear)), claim: `${yr(tYear)}${timeWord}`, because, so });
  } else {
    // 60 歲前沒有可以排的年份（快 60 歲的人）：60 歲以後的年份照長輩講「適合開始新的事」，
    // 和工作時間軸 60 歲起「動」的那幾年同一個判斷（第三十三輪；以前寫「2028（61 歲）是轉換的好時機」「面試、簽約、遞辭呈…」）
    const later = (plan.years || []).filter((x) => x.life === 'old');
    const go = startNewPoint(later, carefulOf(avoidOf(later), by), by);
    if (go) points.push(go);
  }
  return {
    badge: path ? path.label : null,
    verdict,
    closing: careerClosing(plan, recs, by),
    points: withSpan(points, natalSpan()),
    why,
    remedies,
    boosts,
    combos: [
      { label: '人生時間軸', why: '每一年的運勢和要注意的月份', go: ['destiny', { tool: 'liunian' }] },
      { label: '挑日子', why: `${dayFor}挑順的日子`, go: ['today', { focus: 'choose-day' }] },
      { label: '開運佈置', why: `書桌、辦公桌照對${W}有利的方位擺`, go: ['destiny', { tool: 'fengshui' }] },
      { label: '解惑', why: '卡在「要不要換」時起一卦，看趨勢和做法', go: ['oracle', { panel: 'jiehuo' }] },
    ],
  };
}
