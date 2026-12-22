// 「命盤」：選人＋選工具（下拉）：綜合解讀（多系統一起看）、工作與未來方向、開運佈置、奇門遁甲、家人關係、八字命盤、流年大運太歲、
// 紫微命盤、姓名分析、血型、瑪雅密碼、生命靈數、袁天罡稱骨。各工具的函式庫用到才載入（紫微約 51KB、康熙筆畫約 85KB gzip）。
// 結果可「存到紀錄」（只存在手機）或存成圖卡。多胞胎依「我的」裡填的出生順序套用紫微借宮。

import { h, s as svg, clear, segmented, fill, nextId } from '../ui/dom.js';
import { ALT_NAME_KINDS } from '../core/records.js';
import { load, save } from '../ui/storage.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { isoWeekday, addDays } from '../core/date.js';
import { cardHead } from '../ui/icons.js';
import { reveal, order, ringTo, playWhenVisible, scrollToEl, motionPolicy } from '../ui/motion.js';
import { loadProfile } from './profile.js';
import { wuxingWheel, loader } from '../ui/charts.js';
import { shareFile } from '../ui/poster.js';
import { masterCard } from '../ui/master.js';
import { jumpNav, slideRow } from '../ui/jump-nav.js';
import { processFold, splitProcess, asProcess } from '../ui/fold.js';
import { revealResult } from '../ui/reveal.js';
import { scrollToSection } from '../ui/scroll-to.js';
import { GUESS_BY } from '../core/hour-windows.js';
import { yearAge, spanAge, ageToday, QUIZ_AGE, lifeAt, liunianWords, OLD_WORK } from '../core/age.js';
import { baziMaster, ziweiMaster, yearMaster, numerologyMaster } from '../core/master-texts.js';
import { MAYA_COUNTS, ZIWEI_SCHOOLS, ZIWEI_YEARS, ziweiMethod } from '../core/schools.js';
import { failureText, STALE_TEXT } from '../ui/stale-module.js';

// 匿名試算的名字：只放在這次開著的 App 記憶體裡，不存檔、不進紀錄，換人也保留（不屬於任何人）；重開 App 就清掉
const trial = { names: [], bazi: false };

// 18 個工具分四組（V2 D3），工具格和下拉選單同一份分法、同一個順序。第一組是整體的答案，第一次進來先看這一組
const TOOL_GROUPS = [
  { label: '整體分析', ids: ['reading', 'cross', 'liunian', 'topics', 'career'] },
  { label: '命理核心', ids: ['bazi', 'ziwei', 'maya', 'numerology', 'name', 'blood', 'chenggu'] },
  { label: '時空風水', ids: ['fengshui', 'qimen'] },
  { label: '人與生活', ids: ['family', 'people', 'hours', 'palm'] },
];
const TOOL_SHORT = { reading: '綜合解讀', topics: '人生專題', liunian: '人生時間軸', cross: '交叉分析', career: '工作方向', fengshui: '開運佈置', qimen: '奇門遁甲', family: '家人關係', people: '我需要的人', hours: '時辰對照', palm: '掌紋', bazi: '八字', ziwei: '紫微', maya: '瑪雅曆', numerology: '生命靈數', name: '姓名分析', blood: '血型', chenggu: '稱骨' };
// 看別人時已經自己帶名字、還有對看的人說話的工具（我需要的人、工作、人生專題）：畫面層不再把「你」換成名字
const VIEWER_TOOLS = new Set(['people', 'career', 'topics']);
// 每個工具在下拉選單上的全名（哪一組、排第幾看 TOOL_GROUPS）
const TOOLS = [
  { id: 'reading', label: '綜合解讀（多系統一起看）' },
  { id: 'topics', label: '人生專題（財運正偏財、感情、貴人…）' },
  { id: 'career', label: '工作與未來方向' },
  { id: 'fengshui', label: '開運佈置（財庫、財位、擺設）' },
  { id: 'qimen', label: '奇門遁甲（時辰與方位）' },
  { id: 'family', label: '家人關係（誰幫誰、怎麼相處）' },
  { id: 'people', label: '我需要的人（五種人、卡關找誰）' },
  { id: 'bazi', label: '八字命盤' },
  { id: 'liunian', label: '人生時間軸・流年・太歲' },
  { id: 'cross', label: '交叉分析（各系統同一段時間並列）' },
  { id: 'ziwei', label: '紫微命盤' },
  { id: 'name', label: '姓名分析' },
  { id: 'blood', label: '血型' },
  { id: 'maya', label: '瑪雅曆（銀河印記、瑪雅密碼）' },
  { id: 'numerology', label: '生命靈數' },
  { id: 'chenggu', label: '袁天罡稱骨' },
  { id: 'hours', label: '時辰不確定（13 個時辰對照）' },
  { id: 'palm', label: '掌紋（含斷掌）' },
];
// 摺疊上的字：預設「看推算過程」；收起來的是逐年、各系統原文這類「細節」而不是算法的，照內容講
// 宅盤要自己填坐向、入住年：摺疊上直接寫出來，不然不會想到要打開「推算過程」找
const FOLD_LABEL = { liunian: '看每一年、每個月的細節', reading: '看各系統的原文和說中與不像', cross: '看各主題每個系統怎麼說', maya: '看印記、神諭和瑪雅密碼', fengshui: '看羅盤方位、今年飛星和宅盤', people: '看五種人怎麼分', career: '看推薦的工作、收入和每一年的時機', qimen: '看九宮盤和年命落在哪一格' };
// 長輩的工作頁沒有綜合推薦（第三十一輪）
const FOLD_LABEL_OLD = { career: '看每一年的時機' };
// 紫微某一宮要看星曜的哪一段白話
const PALACE_FIELD = { 命宮: 'ming', 官祿: 'career', 夫妻: 'love', 財帛: 'wealth' };
// 官祿、財帛那段白話講的是大人的工作和賺錢（「適合管理與領導職」「越努力越有錢」）：孩子和長輩的官祿、財帛
// 改講「星的特質表現在這一宮管的事上」（讀書與學業、零用錢、手上的工作與活動、積蓄與花錢的方式）。2026-12-18 第十九輪：
// 長輩的財帛宮說明講積蓄，星的白話卻寫「靠腦袋賺錢」「越努力越有錢」，同一格前後兩種年紀
const FIELD_SKIP = { young: ['官祿', '財帛'], old: ['官祿', '財帛'] };
// 12 宮各管什麼的地圖用的短說法（格子裡放得下、手機上 13px 以上讀得到）
const PALACE_SHORT = { 命宮: '你自己', 兄弟: '手足、同事', 夫妻: '感情婚姻', 子女: '子女晚輩', 財帛: '賺錢花錢', 疾厄: '身體', 遷移: '出外', 僕役: '朋友人脈', 官祿: '工作', 田宅: '家和房子', 福德: '心情享受', 父母: '長輩上司' };
// 看孩子（未滿 18 歲）的地圖：宮一樣，講孩子會碰到的事（12/17：六歲的小寶地圖寫「賺錢花錢」「工作」「長輩上司」）。
// 子女和宮管的事同一組人（學弟妹、才藝，第十八輪）；看長輩（六十歲以上）不寫「同事」「工作」「上司」「賺錢」（第十九輪）
const PALACE_SHORT_LIFE = {
  young: { 兄弟: '手足、同學', 夫妻: '將來感情', 子女: '學弟妹才藝', 財帛: '零用錢', 僕役: '朋友同學', 官祿: '讀書', 田宅: '家庭', 父母: '父母師長' },
  old: { 兄弟: '手足、老友', 子女: '子孫晚輩', 財帛: '積蓄花用', 官祿: '手上的事', 父母: '長輩文書' },
};
const WX_CLASS = { 木: 'wx-wood', 火: 'wx-fire', 土: 'wx-earth', 金: 'wx-metal', 水: 'wx-water' };
const MUTAGEN_CLASS = { 化祿: 'mg-lu', 化權: 'mg-quan', 化科: 'mg-ke', 化忌: 'mg-ji' };
const FLOW_VIEWS = [{ value: 'day', label: '今天' }, { value: 'month', label: '這個流月' }, { value: 'year', label: '今年' }];
const FLOW_TONE = { good: { verdict: 'good', word: '順', lv: 'lv-high' }, mid: { verdict: '', word: '平', lv: 'lv-flat' }, care: { verdict: 'bad', word: '要小心', lv: 'lv-poor' } };
const WEEKDAY = ['一', '二', '三', '四', '五', '六', '日'];
// 干支喜忌的顏色：兩個都忌＝紅、有喜而沒有忌＝綠、其他＝中性
const GEJU_BADGE = { 成格: 'good', 成中帶忌: 'alt', 破格: 'danger', 敗中有救: 'alt', 平常: '' };
const GEJU_TONE = { good: 'tone-good', bad: 'tone-bad', rescue: 'tone-info', note: 'tone-info' };
const PATTERN_TONE = { good: 'tone-good', bad: 'tone-bad', mixed: 'tone-info' };
const toneCls = (t) => (!t ? 'tone-info' : t.gan === '忌' && t.zhi === '忌' ? 'tone-bad' : (t.gan === '喜' || t.zhi === '喜') && t.gan !== '忌' && t.zhi !== '忌' ? 'tone-good' : 'tone-info');

// 原命盤神煞裡偏凶、用中性顏色標示的（不是紅色警告：神煞是輔助）
const SHA = new Set(['羊刃', '飛刃', '劫煞', '災煞', '魁罡']);

// 「其他傳統說法」的限制（V2 第 2 輪第二層）：神煞不套到流日（warnings-base.js 的 dayWarnings 不查神煞）；
// 白虎兩種排法並列（warnings.js），不合成一個
const WARN_LIMIT = '限制：神煞只看流年和流月，流日不看；同一件事有兩種排法的（白虎有古籍和坊間農民曆兩種），兩種都列、不合成一個。';

/**
 * 只提醒、不影響等級的傳統說法（刑害破、半合、神煞、白虎…）收在一個區塊，平常收起來（平衡提醒）。
 * 和另一筆是同一件事的（sameAs，例如天剋地沖已經包含的沖）不重複列。
 * src：sources.js 的 SCHOOLS、citeText 和 warnings.js 的 warnRule（打開流年才載入）。和子平不同流派、或有古籍出處的那幾條，
 * 底下多一行流派與出處（V2 第 2 輪 L1）；子平的刑害破合沒有古籍出處，不多寫一行
 */
function extraWarnings(ws, src) {
  const list = (ws || []).filter((w) => w.score === 0 && !w.sameAs);
  if (!list.length) return null;
  const citeOf = (w) => {
    const r = src.warnRule(w);
    const parts = [r.school !== 'ziping' ? `流派：${src.SCHOOLS[r.school]}` : '', r.cite ? `出處：${src.citeText(r.cite)}` : ''].filter(Boolean);
    return parts.length ? h('div', { class: 'muted fine warn-cite', text: parts.join('｜') }) : null;
  };
  return h('details', { class: 'more' },
    h('summary', { text: `其他傳統說法（不影響等級，${list.length} 條）` }),
    h('ul', { class: 'plain small' }, list.map((w) => h('li', {},
      h('b', { text: `${w.title}：` }),
      h('span', { text: `${w.condition}${w.position ? `（${w.position}）` : ''}。${w.explanation}${w.advice}` }),
      citeOf(w)))),
    h('p', { class: 'muted fine warn-limit', text: WARN_LIMIT }));
}

/**
 * 這一年要注意哪方面、怎麼做（lifeline.js 的 focus）：使用者要「說詞確定一點」，
 * 所以直接講領域和做法，依據寫在後面；放在等級說明下面、各系統細節上面，點開年份第一眼就看到。
 * 順的年份照樣列（神煞、白虎和分數無關），但開頭改口，免得等級寫「順」、底下又寫「這一年要注意」像在打架。
 * 碰到太歲寫在開頭（傳統上太歲是那一年的第一句話）；有出處說明的領域（意外與出門安全）另起一行寫出處，
 * 讓人分得出哪句是古書、哪句是現代生活的套用。
 */
function focusBlock(areas, level, taisui = []) {
  if (!areas || !areas.length) return null;
  const ts = taisui.join('、');
  const calm = level === '順' || level === '小順';
  const head = calm ? `整體順，${ts ? `但${ts}，` : ''}這幾方面還是留意：` : `這一年${ts ? `${ts}，` : ''}要注意：`;
  return h('div', { class: 'ly-focus' },
    h('p', {}, h('b', { text: head }), h('span', { text: areas.map((a) => a.label).join('、') })),
    h('ul', { class: 'reasons' }, areas.map((a) => h('li', { class: 'tone-bad' },
      h('b', { text: `${a.label}：` }), h('span', { text: a.advice }), h('small', { class: 'muted', text: `（依據：${a.basis.join('、')}）` }),
      a.note ? h('small', { class: 'focus-note muted', text: a.note }) : null))));
}

/**
 * 調候用神（《窮通寶鑑》）：和扶抑法的喜用並列。透出天干的用得上（綠點），藏干和沒有的只列狀況（中性），
 * 不畫成紅色警告——缺調候不是凶，只是要等運。
 */
function tiaohouBlock(t) {
  if (!t) return null;
  return [
    h('h3', { text: `調候用神：${t.found.map((f) => f.gan + f.wx).join('、')}（《窮通寶鑑》）` }),
    h('p', { text: `${t.rule}。` }),
    h('p', { class: 'muted fine', text: `原文：「${t.quote}」` }),
    t.note ? h('p', { class: 'small', text: `補充：${t.note}。` }) : null,
    h('ul', { class: 'reasons' },
      t.found.map((f) => h('li', { class: f.how === '透' ? 'tone-good' : 'tone-info', text: f.text })),
      t.alt ? h('li', { class: t.alt.how === '透' ? 'tone-good' : 'tone-info', text: t.alt.text }) : null),
    t.compareText ? h('p', { class: 'hint', text: t.compareText }) : null,
    h('details', { class: 'more' }, h('summary', { text: '調候和上面的喜用神差在哪' }),
      h('ul', { class: 'plain small' },
        h('li', { text: '上面的喜用神看日主強弱（扶抑法）：太弱就補、太強就洩。調候看出生季節的寒暖燥濕：冬天生的要暖、夏天生的要潤。同一張盤兩種取法不一樣是常有的事，是方法不同，不是算錯。' }),
        h('li', { text: '月份照節氣算（立春起正月、驚蟄起二月…），和八字的月柱同一套，不是農曆的月份。' }),
        h('li', { text: '用神照原文的先後列（最多三個）；原文寫成「某某太多時再用某某」的條件，放在補充裡，不算進用神。' }),
        h('li', { text: '原文出自清代《窮通寶鑑》（余春台編），逐字對過兩份錄文；標點是我們加的，「…」表示同一段裡跳過的字。' }),
        h('li', { text: '開運佈置、幸運色、姓名搭配照扶抑法的喜用；調候用來和老師的說法對照。' }))),
  ];
}

/** 神煞落在哪幾柱；文昌兩種查法落點不同時分開寫，免得把年干查到的看成日干查到的 */
const shaWhere = (x) => (x.lookups ? x.lookups.map((l) => `以${l.by.join('、')}查在${l.at.join('、')}`).join('；') : x.at.join('、'));

/** 流年細節的神煞一行：這一年碰到的羊刃、飛刃、劫煞、災煞、白虎 */
function shaLine(row) {
  const sha = row ? row.warnings.filter((w) => w.category === 'shensha') : [];
  return sha.length ? h('p', { class: 'small' }, h('b', { text: '神煞：' }), h('span', { text: sha.map((w) => `${w.title}（${w.condition}）`).join('；') })) : null;
}

/** 元素中心在整個頁面（不是畫面）上的位置：量完之後頁面捲到最上面也還對得上 */
function pageCenter(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 + window.scrollX, y: r.top + r.height / 2 + window.scrollY };
}

/**
 * 換工具時，新工具的內容從剛剛點的那顆按鈕的位置長出來（等比例放大＋淡入，字不會被拉扁）：看得出「點了這顆、打開的是這個」。
 * 輕量只淡入；關閉或系統減少動態效果時不動。動畫不留在元素上（播完 transform 就拿掉），裡面固定位置的東西不受影響。
 */
function growFrom(el, at) {
  const level = motionPolicy();
  if (!el || typeof el.animate !== 'function' || level === 'off') return;
  if (level === 'lite') {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    return;
  }
  const r = el.getBoundingClientRect();
  const origin = `${Math.round(at.x - r.left - window.scrollX)}px ${Math.round(at.y - r.top - window.scrollY)}px`;
  el.animate([
    { transform: 'scale(0.88)', opacity: 0, transformOrigin: origin },
    { transform: 'none', opacity: 1, transformOrigin: origin },
  ], { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
}

export function mountDestiny(root, ctx) {
  // 第一次打開命盤（還沒選過工具）：工具格收著，下面先露出第一組「整體分析」一排。
  // 以前整個工具格攤開（490px），老師的結論被推到第 2 屏，第一次用的人看到的是一面按鈕牆
  let firstLook = load('destinyTool', null) === null;
  let gridOpen = false;
  let tool = load('destinyTool', 'reading');
  if (!TOOLS.some((t) => t.id === tool)) tool = 'reading';
  let compareId = null;
  // 瑪雅曆的雙胞胎分流：填了出生順序（多胞胎）就預設打開，手動切換的結果按人記住。
  // 解讀和瑪雅工具共用同一個判斷，避免兩邊結果不一致（之前解讀從來不加時分，雙胞胎的瑪雅一模一樣）。
  const twinOverride = new Map();
  // 瑪雅密碼區塊打開或收起：記在這支手機；勾雙胞胎分流、換合盤對象都會重畫，不記的話一勾就自己關掉
  let mayaCodeOpen = load('mayaCodeOpen', null);
  // 排盤設定打開或收起：切一個派別整頁會重畫，不記的話每切一次就收起來，要連續比較好幾派很麻煩
  let settingsOpen = false;
  const mayaTwinTime = (p, input) => (input.time && (twinOverride.has(p.id) ? twinOverride.get(p.id) : !!p.birthOrder) ? input.time : null);
  let token = 0;
  // 換工具或存檔重畫後要捲到的卡片（例如測驗結果的「看各系統說中幾句」）：工具是非同步畫的，畫完才捲得到。
  // { id, miss }：miss 是捲不到時要說的話（找功能才給；例如缺出生時間，紫微的段落不會畫出來）。
  // 兩個綁成一筆：分開記的話，找功能跳到「工具本身」留下的 miss 會被下一次捲動撿去，
  // 改測驗答案、那一項改完消失時，會跳出「看不到「綜合解讀」」這種不相干的話
  let focusAfter = null;
  // 換工具（工具格、搭配看的按鈕、別的分頁連過來）都算「選過了」：工具格收起來，外面那一排也不用再放
  const switchTool = (id, focus = null, miss = null, from = null) => {
    // 點的是工具格裡的哪一顆：先記下它在頁面上的位置（重畫後工具格會收起來，按鈕就不見了）
    const at = from ? pageCenter(from) : null;
    gridOpen = false;
    firstLook = false;
    tool = id;
    save('destinyTool', tool);
    focusAfter = focus ? { id: focus, miss } : null;
    render();
    window.scrollTo(0, 0);
    if (at) growFrom(root.querySelector('.destiny-out'), at);
  };
  // 換到某個工具的某一段（找功能、別的分頁連過來）：專題要先記住選哪個，畫出來才是那個專題。
  // 已經在那個工具上就不重畫，直接捲過去（以前同一個工具什麼都不做，連過來停在原地）
  const openTool = (o, miss = null) => {
    const topicChanged = !!o.topic && o.topic !== load('destinyTopic', 'money');
    if (o.topic) save('destinyTopic', o.topic);
    if (o.tool !== tool || topicChanged) switchTool(o.tool, o.focus || null, miss);
    else if (o.focus) scrollToSection(o.focus, { onMissing: miss });
    else window.scrollTo(0, 0);
  };

  // ── 找功能（12/8 介面盤點 #232）：打「大運」「農民曆」，點了直接帶到那一段（在別的分頁也會換過去）。
  // 放在工具格裡：工具格本來就是「不知道在哪」的人會打開的地方，第一屏不多佔一行。
  // 索引第一次打字才載入；打注音選字中（composition）不搜，不然每打一個符號就跳出「找不到」。
  function findBox() {
    const input = h('input', { type: 'search', 'aria-label': '找功能', placeholder: '例如：大運、農民曆、財位', autocomplete: 'off', enterkeyhint: 'search' });
    const status = h('p', { class: 'muted small', role: 'status' });
    // 和工作選單的搜尋結果同一個樣子：css/app.css 是第一次打開就要下載的檔，不為了換個名字多寫一份
    const list = h('ul', { class: 'job-hits' });
    let composing = false;
    let seq = 0;
    // 帶過去之前先收起工具格、清掉搜尋：回到命盤時不會停在上次的結果，工具格也不會占掉第一屏
    const reset = () => {
      const grid = input.closest('details');
      if (grid) grid.open = false;
      gridOpen = false;
      input.value = '';
      seq += 1;
      status.textContent = '';
      fill(list);
    };
    const goTo = (f) => {
      reset();
      const miss = () => ctx.toast(`這個人的資料還看不到「${f.name}」，先停在最上面。多半是缺出生時間，可以到「我的」補上。`);
      if (f.go.tool) return openTool(f.go, miss);
      const { view, focus, ...o } = f.go;
      // 別的分頁：換過去（占卜換面板、時運換期間由那一頁自己處理）再捲；那一頁可能是第一次打開，要等它畫好
      return ctx.go(view, Object.keys(o).length ? o : undefined).then(() => (focus ? scrollToSection(focus, { onMissing: miss }) : null));
    };
    const run = () => {
      if (composing) return;
      const q = input.value.trim();
      const my = (seq += 1);
      if (!q) {
        status.textContent = '';
        fill(list);
        return;
      }
      import('../core/find-index.js')
        .then(({ findFeatures }) => {
          if (my !== seq) return;
          const all = findFeatures(q, 99);
          const hits = all.slice(0, 6);
          status.textContent = !all.length ? `找不到「${q}」：換個說法（例如「財運」「八字」「流年」），或從下面的工具找。`
            : all.length > hits.length ? `找到 ${all.length} 個，先列前 ${hits.length} 個；多打幾個字可以縮小範圍。`
              : `找到 ${all.length} 個`;
          fill(list, hits.map((f) => h('li', {},
            h('button', { type: 'button', class: 'job-hit', onclick: () => goTo(f) }, h('b', { text: f.name }), h('span', { class: 'muted small', text: f.where })))));
        })
        .catch((err) => {
          // 新舊版混在一起會自動重載（failureText 回 null）；真的下載不到才請人檢查網路
          if (my === seq) status.textContent = failureText(err, '找功能沒有載入成功，請確認網路後再打一次字。', { net: STALE_TEXT.fetch }) || '';
        });
    };
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => {
      composing = false;
      run();
    });
    input.addEventListener('input', run);
    // iPhone 鍵盤的「搜尋」鍵：收起鍵盤讓結果露出來（不自動選第一個，免得帶錯地方）
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        input.blur();
      }
    });
    return h('div', { class: 'find' }, input, status, list);
  }

  function render() {
    token += 1;
    const my = token;
    clear(root);
    const people = ctx.getPeople();
    if (!people.length) {
      root.append(h('div', { class: 'card tip' }, h('p', { text: '先到「我的」輸入生日，就能排八字、紫微、流年。' }), h('button', { type: 'button', class: 'btn small', text: '去填生日', onclick: () => ctx.go('me') })));
      return;
    }
    // 看誰由頁首的「目前查看的人」決定（全 App 一致），這裡不再自己記一份
    const p = ctx.getActive() || people[0];
    const settings = ctx.getSettings();

    // 用哪一種方式換工具（下拉選單或工具格）都算「選過了」：工具格收起來，不再每一頁都占掉第一屏的一大塊
    const toolSel = h('select', { 'aria-label': '選擇命理工具', onchange: (e) => { gridOpen = false; firstLook = false; tool = e.target.value; save('destinyTool', tool); render(); } },
      TOOL_GROUPS.map((g) => h('optgroup', { label: g.label }, g.ids.map((id) => h('option', { value: id, text: TOOLS.find((t) => t.id === id).label })))));
    toolSel.value = tool;
    const chips = (g, cls = '') => g.ids.map((id) => h('button', {
      type: 'button', class: `${cls}tool-chip${id === tool ? ' on' : ''}`, text: TOOL_SHORT[id], 'aria-current': id === tool ? 'true' : null,
      onclick: (e) => switchTool(id, null, null, e.currentTarget),
    }));

    root.append(
      h(
        'section',
        { class: 'card controls', 'data-no-glossary': '' },
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: `工具（正在看：${p.name}${people.length > 1 ? '，換人在右上角' : ''}）` }), toolSel),
        h('details', { class: 'more first tool-grid', id: 'tool-grid', open: gridOpen, ontoggle: (e) => { gridOpen = e.target.open; } },
          h('summary', { text: `找功能・看全部工具（${TOOLS.length} 個）` }),
          findBox(),
          h('nav', { 'aria-label': '全部命理工具' }, TOOL_GROUPS.map((g) => h('div', { class: 'tool-group' },
            h('span', { class: 'tool-group-label', text: g.label }),
            h('div', { class: 'tool-chips' }, chips(g)))))),
        // 工具格打開時這一排收起來（css/app.css）：裡面的第一組就是它，同一顆不列兩次。放在工具格下面，打開時標題才不會跳走
        firstLook ? h('nav', { class: 'jump', 'aria-label': TOOL_GROUPS[0].label }, h('span', { class: 'jump-label', text: TOOL_GROUPS[0].label }), slideRow(chips(TOOL_GROUPS[0], 'jump-chip '))) : null,
        h(
          'details',
          { class: 'more', id: 'chart-settings', open: settingsOpen, ontoggle: (e) => { settingsOpen = e.target.open; } },
          h('summary', { text: '排盤設定（派別切換）' }),
          h('p', { class: 'field-label', text: '23 點後出生（子時）的日柱' }),
          segmented({ name: 'sect', label: '子時換日', value: String(settings.sect), options: [{ value: '1', label: '23 點換日（預設）' }, { value: '2', label: '0 點換日' }], onChange: (v) => ctx.saveSettings({ sect: Number(v) }) }),
          h('p', { class: 'field-label', text: '時間校正' }),
          segmented({ name: 'solar', label: '時間校正', value: settings.solarTime, options: [{ value: 'standard', label: '標準時間（預設）' }, { value: 'true', label: '真太陽時' }], onChange: (v) => ctx.saveSettings({ solarTime: v }) }),
          h('p', { class: 'hint', text: '日光節約時間出生會自動減回標準時間。真太陽時依出生地經度與均時差調整（需要出生地）。0 點換日時，23 點後的時柱依隔天日干起子時（lunar-typescript 的作法）。' }),
          h('p', { class: 'field-label', text: '多胞胎的紫微借宮看法（在「我的」填出生順序才會用到）' }),
          segmented({ name: 'twin', label: '借宮看法', value: settings.twinMethod, options: [{ value: 'sibling', label: '弟妹借兄弟宮' }, { value: 'travel', label: '老二借遷移宮' }], onChange: (v) => ctx.saveSettings({ twinMethod: v }) }),
          // 派別切換（使用者想切換比較哪一派比較好）：切了整個 App 的結果一起換
          h('p', { class: 'field-label', text: '紫微派別' }),
          segmented({ name: 'ziwei-school', label: '紫微派別', value: settings.ziweiSchool, options: ZIWEI_SCHOOLS, onChange: (v) => ctx.saveSettings({ ziweiSchool: v }) }),
          h('p', { class: 'field-label', text: '紫微年分界' }),
          segmented({ name: 'ziwei-year', label: '紫微年分界', value: settings.ziweiYear, options: ZIWEI_YEARS, onChange: (v) => ctx.saveSettings({ ziweiYear: v }) }),
          // 照實測寫會變多少（V2 B3）：以前寫「年分界…四化跟著變」，實際上整張盤都會變；中州派漏列截路、空亡，也沒說解讀不變
          h('p', { class: 'hint', text: '中州派（iztro 的排法）主星、四化和通行版一樣，只差劫殺、截路、截空、空亡、龍德、大耗、天傷、天使 8 顆雜曜（命盤格子裡的小字）；本 App 的解讀不看這 8 顆，切換後解讀不變。年分界只影響立春到農曆新年之間出生的人，但整張盤都會變：年干支不同，四化、大限順逆、五行局一定換，主星位置多半跟著換。紫微的子時跟著上面的「子時換日」：23 點後出生的人兩種設定差一天，主星位置多半不同。紫微命盤卡會標出用的是哪一種排法。' }),
          h('p', { class: 'field-label', text: '瑪雅曆算法' }),
          segmented({ name: 'maya-count', label: '瑪雅曆算法', value: settings.mayaCount, options: MAYA_COUNTS, onChange: (v) => ctx.saveSettings({ mayaCount: v }) }),
          h('p', { class: 'hint', text: '13 月亮曆是台灣多數老師用的；傳統馬雅曆是瓜地馬拉 K\'iche\' 族的日曆，同一天的圖騰常不同。五大神諭、波符、流年印記、合盤是 13 月亮曆的規則，用傳統曆時是套用（混合做法）。今日、人生時間軸、綜合解讀的瑪雅一起換。' }),
          h('p', { class: 'muted small', text: '沒有哪一派被證明比較準：切換是為了看懂不同老師為什麼說法不同，不是挑一個說中自己想聽的。' }),
        ),
      ),
    );
    const out = h('div', { class: 'destiny-out' }, h('div', { class: 'loader' }, loader('排盤中…'), h('span', { text: '排盤中…' })));
    root.append(out);
    const input = ctx.inputOf(p);
    if (!input) {
      fill(out, warnCard('這個人的生日資料不完整，請到「我的」編輯後重新儲存。'));
      return;
    }
    // 派別設定一起帶：瑪雅曆算法、紫微派別與年分界（各工具、綜合解讀用同一份）
    const opts = { gender: p.gender || null, sect: settings.sect, solarTime: settings.solarTime, today: zoneToday(DEFAULT_TZ), mayaCount: settings.mayaCount, ziweiSchool: settings.ziweiSchool, ziweiYear: settings.ziweiYear };
    // 新工具放在各自的檔案，用到才載入；共用存紀錄按鈕與多胞胎瑪雅設定
    // focus：存檔會整頁重畫，畫完捲回這張卡；onTool：換到別的工具（例如「去做測驗」）
    const kit = { ctx, actions, mayaTime: mayaTwinTime(p, input), focus: (id) => { focusAfter = { id, miss: null }; }, onTool: (id, f) => switchTool(id, f) };
    const draw = {
      reading: () => drawReading(p, input, opts),
      career: () => import('./tool-career.js').then((m) => m.drawCareer(p, input, opts, kit)),
      topics: () => import('./tool-topics.js').then((m) => m.drawTopics(p, input, opts, kit)),
      fengshui: () => import('./tool-fengshui.js').then((m) => m.drawFengshui(p, input, opts, kit)),
      qimen: () => import('./tool-qimen.js').then((m) => m.drawQimen(p, input, opts)),
      family: () => import('./tool-family.js').then((m) => m.drawFamily(p, input, opts, kit)),
      people: () => import('./tool-people.js').then((m) => m.drawPeople(p, input, opts, kit)),
      // 血型的工作、感情照今年的年紀換講法（第二十四輪：以前看六歲的孩子也寫「工作」「感情：會主動追」）；
      // 和名單上的人那幾句看對方的年紀（第二十五輪：有孩子的兩個人不寫「家事和錢要先分工清楚」）
      blood: () => import('./tool-blood.js').then((m) => m.drawBlood(p, {
        ...kit,
        life: lifeAt(input.date.y, opts.today.y),
        lifeOf: (x) => { const xi = ctx.inputOf(x); return xi ? lifeAt(xi.date.y, opts.today.y) : 'work'; },
      })),
      palm: () => import('./tool-palm.js').then((m) => m.drawPalm(p, kit)),
      hours: () => import('./tool-hours.js').then((m) => m.drawHours(p, input, opts, kit)),
      name: () => drawName(p, input, opts),
      bazi: () => drawBazi(p, input, opts),
      liunian: () => drawLiunian(p, input, opts),
      cross: () => import('./tool-cross.js').then((m) => m.drawCross(p, input, opts, kit)),
      ziwei: () => drawZiwei(p, input, opts),
      maya: () => drawMaya(p, input, opts),
      numerology: () => drawNumerology(p, input, opts),
      chenggu: () => drawChenggu(p, input, opts),
    }[tool];
    // 出生時間是推測的（時辰不確定工具採用的）：每個工具最上面先講清楚，時辰工具自己會顯示，不重複
    const guessNote = input.timeGuess && tool !== 'hours'
      ? h('section', { class: 'card', id: 'guess-note' },
        h('p', { class: 'warn', text: `出生時間是推測的：${input.timeGuess.name}時（${input.timeGuess.range}），依${input.timeGuess.by.map((b) => GUESS_BY[b]).join('、')}推測。和時辰有關的結論（上升星座、紫微、八字時柱、稱骨）只能參考。` }),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small ghost', text: '改推測或取消', onclick: () => switchTool('hours', 'hours-guess') })))
      : null;
    draw()
      .then((nodes) => {
        if (my !== token) return;
        // 已經自己接名字的工具：裡面剩下的「你」是看的人（老師幫你比、你是她的…），整塊標 data-viewer，畫面層不換（ui/you-watch.js）
        if (VIEWER_TOOLS.has(tool)) [].concat(nodes).forEach((n) => n && n.nodeType === 1 && n.setAttribute('data-viewer', ''));
        // 老師的結論、要操作的卡留在外面；工具標成推算過程的（命盤、五行表、各系統原文）收進一個摺疊（ui/fold.js）。
        // 推測時辰的提醒不算進「外面有沒有東西」：只剩它的話整頁等於只有一個摺疊，要多按一下才看得到結果
        const { shown, folded } = splitProcess([].concat(nodes));
        const cards = [guessNote, ...shown].filter(Boolean);
        const fold = processFold(folded, { key: tool, label: (lifeAt(input.date.y, opts.today.y) === 'old' && FOLD_LABEL_OLD[tool]) || FOLD_LABEL[tool], name: p.name });
        // 長頁面最上面列「跳到」：這一頁有哪幾張卡，點了直接捲過去（第二次介面健檢 P5-1）；收起來的卡在摺疊裡另有一列
        const jump = jumpNav(cards, { name: p.name });
        fill(out, ...reveal([jump, ...cards, fold].filter(Boolean)));
        if (focusAfter) {
          const { id, miss } = focusAfter;
          focusAfter = null;
          // 收在 details 裡的會先打開；工具已經畫完，還要等的只有卡片裡非同步的部分，等不到很快就說（不讓人乾等 6 秒）
          scrollToSection(id, { wait: 1500, onMissing: miss });
        }
      })
      .catch((err) => {
        // 新舊版檔案混在一起（換版到一半）：先自動重新載入一次；以前直接把瀏覽器的英文錯誤印給使用者看
        // 下載不到程式時顯示網路說明，不印瀏覽器的英文錯誤
        const text = failureText(err, `計算失敗：${err && err.message ? err.message : '請確認網路後重新開啟 App'}`, { net: STALE_TEXT.fetch });
        if (my === token && text) fill(out, warnCard(text));
      });
  }

  function warnCard(text, withEdit = false) {
    return h('section', { class: 'card' }, h('p', { class: 'warn', text }), withEdit ? h('button', { type: 'button', class: 'btn small', text: '到「我的」編輯資料', onclick: () => ctx.go('me') }) : null);
  }
  // 缺出生時間（紫微、稱骨排不出來）：除了去補時間，也可以先看 13 個時辰對照
  const hoursBtn = () => h('button', { type: 'button', class: 'btn small', text: '不知道時間？看 13 個時辰對照', onclick: () => switchTool('hours') });
  function noTimeCard(text) {
    return h('section', { class: 'card' }, h('p', { class: 'warn', text }),
      h('div', { class: 'actions' }, hoursBtn(), h('button', { type: 'button', class: 'btn small ghost', text: '到「我的」補時間', onclick: () => ctx.go('me') })));
  }

  function actions(p, type, title, summary, poster) {
    return h(
      'div',
      { class: 'actions' },
      h('button', {
        type: 'button',
        class: 'btn',
        text: '存到紀錄',
        onclick: () => {
          ctx.addHistory({ type, personId: p.id, title: `${p.name}・${title}`, summary });
          ctx.toast('已存到「我的」的查詢紀錄（只在這支手機）');
        },
      }),
      poster ? h('button', { type: 'button', class: 'btn', text: '存成圖卡', onclick: () => ctx.share(poster, `${type}.png`) }) : null,
    );
  }

  // ── 八字命盤
  // 格局：月令定一生主軸（子平法），和喜用神（五行平衡）分開講；印章在滑到眼前時才蓋下去。
  // 說明和要小心照被看的人今年的年紀講（gejuInfoOf：孩子不寫上司、合夥，長輩不寫在體制裡往上），取格、成敗、喜忌照算
  function gejuBlock(g, info) {
    if (!g) return null;
    const name = `${g.name}${g.use ? `（${g.use}）` : ''}`;
    const toneWord = { 喜: '格局喜歡的', 忌: '格局怕的', 平: '影響不大' };
    return [
      playWhenVisible(h(
        'div',
        { class: 'geju-head' },
        h('div', { class: 'seal', 'aria-hidden': 'true' }, [...g.name].map((ch) => h('span', { text: ch }))),
        h('div', {}, h('h3', {}, `格局：${name} `, h('span', { class: `badge ${GEJU_BADGE[g.status]}`, text: g.status })), h('p', { class: 'muted small', text: `主軸：${g.info.core}` })),
      )),
      h('p', { text: info.text }),
      h('p', { class: 'muted small', text: `怎麼取的：${g.how}` }),
      g.items.length ? h('ul', { class: 'reasons' }, g.items.map((x) => h('li', { class: GEJU_TONE[x.tone], text: x.text }))) : null,
      h('p', {}, h('b', { text: `${g.status}：` }), g.statusText),
      h('ul', { class: 'plain' },
        h('li', {}, h('b', { text: info.workLabel }), info.work),
        h('li', {}, h('b', { text: '要小心：' }), info.caution),
        h('li', {}, h('b', { text: '大運流年：' }), `${g.luckBasis}：喜歡遇到${g.likes.join('、')}${g.fears.length ? `，怕遇到${g.fears.join('、')}` : ''}。`),
        g.dayun ? h('li', {}, h('b', { text: `目前大運 ${g.dayun.ganzhi}：` }), `天干${g.dayun.gan.ss}（${toneWord[g.dayun.gan.tone]}），地支本氣${g.dayun.zhi.ss}（${toneWord[g.dayun.zhi.tone]}）。`,
          g.dayun.conflict ? h('div', { class: 'muted small', text: '這步運格局和下面大運列表的喜忌（喜用神）說法相反：格局派看月令的用神、扶抑派看五行平衡，是兩派本來的差異，兩種都列出來參考。' }) : null) : null),
      g.notes.map((t) => h('p', { class: 'hint', text: t })),
      h('p', { class: 'hint', text: '格局看月令（出生月的主氣）在盤中扮演的角色，回答「一生的主軸、靠什麼成事」，依清代《子平真詮》的取格與成敗救應整理成白話；喜用神看五行平衡。兩者角度不同，開運佈置、幸運色仍照喜用神。' }),
    ];
  }

  async function drawBazi(p, input, opts) {
    const [{ buildBazi, WUXING, yongShen, ganzhiTone, shensha }, { dominantShishen }, { DAYMASTER, SHISHEN_GROUPS }, { geju, gejuInfoOf }, { shishenChart }, { tiaohou }, { basisText }] = await Promise.all([import('../core/bazi.js'), import('../core/reading.js'), import('../core/reading-texts.js'), import('../core/geju.js'), import('../ui/shishen-chart.js'), import('../core/tiaohou.js'), import('../core/sources.js')]);
    const b = buildBazi(input, opts);
    if (!b.ok) return warnCard(b.error, true);
    const dom = dominantShishen(b);
    const ys = yongShen(b);
    const tiao = tiaohou(b, ys);
    const g = geju(b);
    const who = p.self ? '你' : p.name;
    // 孩子、六十歲以上的「怎麼補」、化解、叮嚀、格局講他們做得到的事（判斷照算）
    const life = lifeAt(b.birthYear, opts.today.y);
    const curYun = b.yun ? b.yun.list.find((d) => d.current) : null;
    const nextYun = curYun ? b.yun.list[b.yun.list.indexOf(curYun) + 1] : null;
    // 老師怎麼看：讀盤版（日主像什麼、喜用是哪一種十神、十神最多的是幫手還是負擔、格局、換運）
    const bm = ys ? baziMaster({
      name: who, ys, gejuStatus: g ? g.status : null,
      // 交運日（起）到下一步交運日的前一天（訖）：「這十年」那一點的期間，和大運卡同一組日子
      dayun: curYun ? { ganzhi: curYun.ganzhi, tone: ganzhiTone(b, curYun.ganzhi), start: curYun.start, end: addDays(curYun.next, -1) } : null,
      dm: b.dayMaster, image: DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, ''),
      dom, geju: g, nextYun: nextYun ? { ganzhi: nextYun.ganzhi, startYear: nextYun.startYear, tone: ganzhiTone(b, nextYun.ganzhi) } : null, year: opts.today.y,
      birthYear: b.birthYear,
      life,
      tiao,
      noHour: !b.pillars[3],
      // 整串大運給老師叮嚀用：連續順的幾步接成「幾歲到幾歲這幾年走順運」
      yunList: b.yun ? b.yun.list.map((d) => ({ startYear: d.startYear, endYear: d.endYear, tone: ganzhiTone(b, d.ganzhi) })) : null,
    }) : null;
    const cols = b.pillars;
    const cell = (fn) => cols.map((c) => h('td', {}, c ? fn(c) : '—'));
    const table = h(
      'table',
      { class: 'pillars' },
      h('thead', {}, h('tr', {}, h('th', { text: '' }), cols.map((c, i) => h('th', { text: ['年柱', '月柱', '日柱', '時柱'][i] })))),
      h(
        'tbody',
        {},
        h('tr', {}, h('th', { scope: 'row', text: '十神' }), cell((c) => c.shishen)),
        h('tr', { class: 'big' }, h('th', { scope: 'row', text: '天干' }), cell((c) => h('span', { class: WX_CLASS[c.ganWx], text: c.gan }))),
        h('tr', { class: 'big' }, h('th', { scope: 'row', text: '地支' }), cell((c) => h('span', { class: WX_CLASS[c.zhiWx], text: c.zhi }))),
        h('tr', { class: 'small' }, h('th', { scope: 'row', text: '藏干' }), cell((c) => c.hidden.map((x) => h('div', { text: `${x.gan}${x.shishen}` })))),
        h('tr', { class: 'small' }, h('th', { scope: 'row', text: '十二長生' }), cols.map((c, i) => h('td', {}, c ? b.extra.changSheng[i] : '—'))),
        h('tr', { class: 'small' }, h('th', { scope: 'row', text: '納音' }), cell((c) => c.nayin)),
      ),
    );
    const total = Object.values(b.wuxing.counts).reduce((a, c) => a + c, 0);
    const wxBars = WUXING.map((w) => h(
      'div',
      { class: `wx-row ${WX_CLASS[w]}` },
      h('span', { class: 'wx-name', text: w }),
      h('span', { class: 'day-track' }, h('span', { class: 'day-fill', style: { width: `${(b.wuxing.counts[w] / total) * 100}%` } })),
      h('b', { text: `${b.wuxing.counts[w]}` }),
      h('span', { class: 'muted small', text: `含藏干 ${b.wuxing.withHidden[w]}` }),
    ));
    // 以前喜用、調候、格局、神煞、大運全擠在「八字命盤」一張卡（iPhone 上 7 屏，大運在最底下的摺疊裡）：
    // 拆成一個主題一張、各有標題，「跳到」直接列得出來（12/8 介面盤點：超過 3 屏的大卡要拆）
    const yunCard = h('section', { class: 'card', id: 'bazi-dayun' },
      cardHead(h, 'calendar', '大運', b.yun ? `每 10 年換一步運；${b.yun.forward ? '順行' : '逆行'}，${b.yun.approx ? '約' : ''}${b.yun.start.years} 年 ${b.yun.start.months} 個月後起運` : '每 10 年換一步運'),
      b.yun ? [
        // 寫交運日（V2 A4）：以前寫「2018–2027」，交運那一年看起來整年都是新運
        h('ol', { class: 'dayun' }, b.yun.list.map((d) => h('li', { class: d.current ? 'current' : '' }, h('b', { text: d.ganzhi }), h('span', { text: ` ${d.startAge}–${d.endAge} 歲（虛歲，${b.yun.approx ? '約 ' : ''}${d.start.y}/${d.start.m}/${d.start.d} 交運）` }), h('span', { class: 'badge', text: d.shishen }), (() => { const t = ganzhiTone(b, d.ganzhi); return t ? h('span', { class: `badge ${t.gan === '忌' && t.zhi === '忌' ? 'danger' : 'alt'}`, text: `干${t.gan}・支${t.zhi}` }) : null; })(), d.current ? h('span', { class: 'badge alt', text: '目前' }) : null))),
        h('p', { class: 'hint', text: `歲數是傳統的虛歲（出生就算 1 歲，比實歲多 1）；起運是出生後實際經過的時間。${b.yun.approx ? '沒有出生時間，起運歲數可能差幾個月。' : ''}` }),
      ] : h('p', { class: 'hint', text: '在「我的」幫這個人選性別，就能排大運。' }));
    // 「字面上缺土」和「缺的不一定要補」放同一張：分開的話，只看到缺什麼的人會以為要趕快補
    const ysCard = h('section', { class: 'card', id: 'bazi-yongshen' },
      cardHead(h, 'compass', '五行與喜用神', `字面上各有幾個，和真正對${who}有幫助的是哪個`),
      h('h3', { text: '五行（八字字面）' }),
      wxBars,
      h('p', { text: b.wuxing.missing.length ? `字面上缺：${b.wuxing.missing.join('、')}` : '五行俱全' }),
      ys ? h('h3', { text: `喜用神：${ys.primary}（${ys.roles.primary}），其次${ys.secondary}` }) : null,
      ys ? playWhenVisible(wuxingWheel(ys, b.dayMaster.wx)) : null,
      ys ? h('p', { class: 'muted small center', text: '外圈箭頭是相生、內圈的線是相剋；圈越大，這個五行在命盤裡的份量越重（月令加三倍）。綠底是喜用，紅底是忌神。' }) : null,
      ys ? h('ul', { class: 'reasons' }, ys.reasons.map((t) => h('li', { class: 'tone-info', text: t }))) : null,
      h('p', { class: 'hint', text: '字面上缺的五行不一定要補；喜用神看的是日主強弱（扶抑法），開運佈置、幸運色、姓名搭配都用這個結果。' }),
      tiaohouBlock(tiao));
    const gejuCard = g ? h('section', { class: 'card', id: 'bazi-geju' }, cardHead(h, 'gem', '格局', '一生的主軸、靠什麼成事'), gejuBlock(g, gejuInfoOf(g.kind, life))) : null;
    const ss = shensha(b);
    const shaCard = h('section', { class: 'card', id: 'bazi-shensha' },
      cardHead(h, 'shield', '神煞', ss.length ? `${who}的盤上有：${ss.map((x) => x.name).join('、')}` : '盤上沒有常見的神煞'),
      ss.length ? h('ul', { class: 'reasons' }, ss.map((x) => h('li', { class: SHA.has(x.name) ? 'tone-info' : 'tone-good' }, h('b', { text: `${x.name}（${shaWhere(x)}）：` }), h('span', { text: x.text })))) : null,
      h('p', { class: 'hint', text: '神煞是輔助參考：天乙貴人、文昌看日干和年干，羊刃、飛刃看日干，桃花、驛馬、華蓋、劫煞、災煞看年支和日支。文昌兩種查法分開寫：子平看日干，年干查法依《三命通會》錄文推定（待考證）。羊刃、飛刃只論陽干（《三命通會・論陽刃》）。吉凶還是以日主強弱和喜用神為主，有吉神不代表都好、有凶神也不代表都壞。' }));
    const gz = cols.filter(Boolean).map((c) => c.gan + c.zhi).join(' ');
    // 十神關係圖：老師解盤講的「財、官、印、食傷、比劫」是哪一類字，一張圖看懂（使用者回饋：財星、喜用看字不懂）
    const ssc = shishenChart(b, { who });
    const sscCard = ssc ? h('section', { class: 'card', id: 'bazi-shishen' },
      cardHead(h, 'star', '十神關係圖', `八字裡每一類字對${who}代表什麼`),
      playWhenVisible(ssc),
      h('p', { class: 'muted small', text: `綠框是喜用（這一類多一點對${who}有幫助），紅框是忌神（太多反而是負擔）；「有幾份」是八字裡這一類字的數量，天干算 1、藏干算 0.5。` })) : null;
    // 外面只留老師怎麼看；十神圖、命盤、五行、格局、神煞、大運是推算過程（使用者 12/13：術語收起來，要看再打開）
    const act = actions(p, 'bazi', '八字命盤', `${gz}；日主${b.dayMaster.gan}${b.dayMaster.wx}`, { title: `${p.name}的八字`, subtitle: b.clockText || '未填時間', private: ['subtitle'], lines: [gz, `日主 ${b.dayMaster.gan}${b.dayMaster.wx}`, b.wuxing.missing.length ? `缺 ${b.wuxing.missing.join('、')}` : '五行俱全'] });
    // 存檔和圖卡跟著老師卡留在外面；排不出喜用、沒有老師卡時整頁不收（splitProcess），留在命盤卡
    return [bm ? masterOf(bm, { tail: act, basis: basisText(bm.basis) }) : null, ...[sscCard, h(
      'section',
      { class: 'card', id: 'bazi-chart' },
      h('h2', { text: `${p.name}的八字命盤` }),
      b.clockText ? h('p', { class: 'muted small', text: `排盤時間：${b.clockText}${opts.solarTime === 'true' ? '（真太陽時）' : '（標準時間）'}` }) : null,
      // 會讓柱子不同的提醒（交界、交節氣）用醒目的樣式放在盤面上方；一般說明維持小字
      b.uncertain.map((t) => h('p', { class: 'warn', text: t })),
      b.notes.map((t) => h('p', { class: 'hint', text: t })),
      h('div', { class: 'table-wrap' }, table),
      h('h3', { text: `日主：${b.dayMaster.gan}${b.dayMaster.wx}（${b.dayMaster.yinYang}）` }),
      h('p', { text: DAYMASTER[b.dayMaster.gan].text }),
      h('p', { class: 'muted', text: b.dayMaster.text }),
      h('h3', { text: `十神分布：${dom.group}最多` }),
      h('p', { text: SHISHEN_GROUPS[dom.group].text }),
      h('p', { class: 'muted small', text: `天干算 1、藏干算 0.5：${Object.entries(dom.score).map(([k, v]) => `${k} ${v}`).join('、')}。` }),
      h('h3', { text: '命盤上的其他記號' }),
      h('ul', { class: 'plain' },
        h('li', { text: `空亡（日柱旬空）：${b.extra.kong}${b.extra.kongPillars.length ? `，落在${b.extra.kongPillars.join('、')}：這一柱代表的人事力量比較虛，常是「看得到、抓不牢」` : '，其他柱沒有落空'}。` }),
        h('li', { text: `胎元：${b.extra.taiYuan}（受孕的月份，傳統用來看先天體質與根基）` }),
        b.extra.mingGong ? h('li', { text: `命宮：${b.extra.mingGong}（先天的格局與一生的主軸）・身宮：${b.extra.shenGong}（後天努力的方向）` }) : h('li', { class: 'muted', text: '命宮、身宮需要出生時間。' }),
        h('li', { text: `十二長生：日主在四柱地支的狀態，長生、臨官、帝旺代表有力，衰、病、死、墓、絕代表較弱。` })),
      bm ? null : act,
    ), ysCard, gejuCard, shaCard, yunCard].map(asProcess)];
  }

  /** master-texts 的結果 → 「老師怎麼看」卡片（搭配工具的按鈕切到命盤的其他工具或其他分頁） */
  // tail：存到紀錄、存成圖卡這類對結論的動作。命盤卡收進「看推算過程」後，動作要跟著老師卡留在外面
  // basis：依據與限制（字已經用 sources.js 的 basisText 換好；V2 第 2 批先接八字，綜合解讀直接呼叫 masterCard，其餘工具留給第 5 輪）
  function masterOf(m, { title = '老師怎麼看', sub, tail = [], basis = null } = {}) {
    return masterCard({
      title,
      sub,
      tail,
      basis,
      badge: m.badge ? { text: m.badge, cls: /順|成格/.test(m.badge) ? 'good' : /小心|注意/.test(m.badge) ? 'danger' : 'alt' } : null,
      verdict: m.verdict,
      closing: m.closing,
      points: m.points,
      why: m.why,
      remedies: m.remedies,
      boosts: m.boosts,
      combos: m.combos,
      onGo: (view, opts) => (view === 'destiny' && opts && opts.tool ? switchTool(opts.tool) : ctx.go(view, opts)),
    });
  }

  // ── 加到手機行事曆：打開才計算（重用畫面算好的時間軸和流月，約 30 毫秒）。
  // 檔案在手機上產生、不上傳，內容只有提醒和原因，不含生日（tests/ics.test.js 會檢查）。
  function calendarBlock({ p, input, b, L, M, today, mayaCount = 'dreamspell' }) {
    const body = h('div', { class: 'ics-body' }, h('p', { class: 'muted small', text: '計算中…' }));
    const box = h('details', { class: 'more ics', id: 'liunian-ics' }, h('summary', { text: '把要注意的日子加到手機行事曆' }), body);
    let built = false;
    box.addEventListener('toggle', async () => {
      if (!box.open || built) return;
      built = true;
      const [{ reminderEvents, REMINDER_KINDS }, { buildIcs }, ics] = await Promise.all([
        import('../core/reminders.js'), import('../core/ics.js'), import('../ui/ics-export.js')]);
      const all = reminderEvents({ bazi: b, natal: ctx.natalOf(p), birth: input.date, today, gender: p.gender, personId: p.id, name: p.name, self: p.self, lifeline: L, months: M, mayaCount });
      const saved = load('icsKinds', null);
      const kinds = new Set(Array.isArray(saved) ? saved : REMINDER_KINDS.map((k) => k.id));
      let sel = [];
      let text = '';
      let staged = false;
      let gen = 0;
      const count = h('p', { class: 'ics-count', 'aria-live': 'polite' });
      const preview = h('ul', { class: 'plain small ics-list' });
      const md = (d) => `${d.m}/${d.d}`;
      const refresh = () => {
        sel = all.filter((e) => kinds.has(e.kind));
        text = buildIcs(sel, { calName: p.self ? '星命玄境' : `星命玄境・${p.name}` });
        count.textContent = sel.length ? `共 ${sel.length} 個提醒，加入後時間到手機會跳通知。` : '沒有勾選任何項目。';
        fill(preview, ...sel.slice(0, 6).map((e) => h('li', {}, h('b', { text: `${e.date.y}/${md(e.date)}${e.end ? `～${md(e.end)}` : ''}` }), h('span', { text: ` ${e.title}` }))),
          sel.length > 6 ? h('li', { class: 'muted', text: `……還有 ${sel.length - 6} 個` }) : null);
        // 先放進快取，按下去時才能在點擊當下直接打開（iPhone 不接受等待之後才開）
        staged = false;
        const mine = ++gen;
        ics.stageIcs(text).then((ok) => { if (mine === gen) staged = ok; });
      };
      const checks = REMINDER_KINDS.map((k) => {
        const n = all.filter((e) => e.kind === k.id).length;
        return h('label', { class: 'check' },
          h('input', {
            type: 'checkbox',
            checked: kinds.has(k.id) && n > 0,
            disabled: !n,
            onchange: (e) => {
              if (e.target.checked) kinds.add(k.id);
              else kinds.delete(k.id);
              save('icsKinds', [...kinds]);
              refresh();
            },
          }),
          h('span', { text: `${k.label}・${n} 個` }));
      });
      const ready = () => {
        if (sel.length) return true;
        ctx.toast('請至少勾一項');
        return false;
      };
      fill(body,
        h('p', { class: 'muted small', text: '要提醒哪些（會記住）：' }),
        h('div', { class: 'checks' }, checks),
        count,
        preview,
        h('div', { class: 'actions' },
          h('button', {
            type: 'button',
            class: 'btn primary',
            text: '加到行事曆',
            onclick: () => {
              if (!ready()) return;
              const how = ics.openIcs(text, staged);
              ctx.toast(how === 'navigate' ? 'iPhone 會問要不要加入：按「加入全部」，再選要放的行事曆' : '已下載行事曆檔：點開它就能加入');
            },
          }),
          h('button', {
            type: 'button',
            class: 'btn',
            text: '分享檔案',
            onclick: () => {
              if (ready()) shareFile(new Blob([text], { type: 'text/calendar' }), ics.ICS_NAME, { sheet: ctx.sheet, hint: '存好後點開這個檔，就能把提醒加入行事曆。' });
            },
          })),
        h('p', { class: 'hint', text: 'iPhone：按「加到行事曆」→「加入全部」→ 選要放進哪個行事曆。提醒在當天早上 9 點（水星逆行、交大運是前一天早上 9 點）。' }),
        h('p', { class: 'hint', text: '按了沒反應（加到主畫面的 App 有時會擋下載）：改按「分享檔案」→ 選「郵件」寄給自己 → 在「郵件」App 點附件 →「加入全部」。' }),
        h('p', { class: 'hint', text: '檔案在這支手機上產生、不會上傳，內容只有提醒和原因，不含生日。之後想更新，先在行事曆刪掉舊的再加，以免重複。' }));
      refresh();
    });
    return box;
  }

  // ── 流年・大運・太歲
  async function drawLiunian(p, input, opts) {
    const [{ buildBazi, liunian, taiSuiList, ZHI, liChunYear, yearGanZhi }, { buildLifeline, monthsAhead, WARN_TAGS, GOOD_TAGS }, { levelText, shishenTextOf, warnTextOf, toneText, ASPECTS, LIFELINE_NOTE }, { baiHu }, { SHENGXIAO }, { SCHOOLS, citeText }, { warnRule }] = await Promise.all([
      import('../core/bazi.js'), import('../core/lifeline.js'), import('../core/lifeline-texts.js'), import('../core/shensha-rules.js'), import('../core/calendar.js'), import('../core/sources.js'), import('../core/warnings.js')]);
    const src = { SCHOOLS, citeText, warnRule };
    const b = buildBazi(input, opts);
    if (!b.ok) return warnCard(b.error, true);
    const y0 = liChunYear(opts.today); // 八字的「今年」以立春換年
    // ── 人生時間軸：未來 10 年每年的重點（八字、大運、太歲、占星回歸、生命靈數、瑪雅），先講哪幾年要注意、哪幾年順
    const L = buildLifeline({ bazi: b, natal: ctx.natalOf(p), birth: input.date, today: opts.today, gender: p.gender, mayaCount: opts.mayaCount });
    const LV = { 順: 'lv-high', 小順: 'lv-mid', 平: 'lv-flat', 注意: 'lv-low', 小心: 'lv-poor' };
    const barPct = (score) => Math.round(Math.max(6, Math.min(100, ((score + 4) / 7) * 100))); // -4～+3 對到長條長度
    // 注意的年份只講壓力的原因、順的年份只講助力的原因（依重要程度排）；都沒有就講那一年的十神
    const why = (y, keys) => keys.filter((t) => y.tags.includes(t)).slice(0, 2).join('、') || y.tags[0] || y.level;
    const M = monthsAhead({ bazi: b, today: opts.today });
    // 年份都帶實歲（使用者：「年份會發生的事情，都括弧幾歲」）；歲數用國曆出生年（1 月出生的人八字年柱是前一年）
    const ya = (y) => yearAge(y, input.date.y);
    // 點開一年看到的面向照年紀（孩子學習、相處，長輩生活、財務、家人）；十年裡跨過 18 歲或 60 歲的人不列，免得講錯
    const lifes = [...new Set(L.years.map((y) => y.life))];
    const aspects = lifes.length === 1 ? `（${ASPECTS[lifes[0]].map(([label]) => label).join('、')}）` : '';
    const timeline = h('section', { class: 'card feature' },
      cardHead(h, 'calendar', `${p.name}的人生時間軸`, `未來 10 年（${spanAge(L.years[0].year, L.years[L.years.length - 1].year, input.date.y)}）每年的重點`),
      // 要注意的年份順便講最要注意哪一方面（最多兩項），不用點開就知道要防什麼
      h('p', {}, h('b', { text: '最需要注意：' }), h('span', { text: L.watch.length ? `${L.watch.map((y) => `${ya(y.year)}${why(y, WARN_TAGS)}${y.focus.length ? `，留意${y.focus.slice(0, 2).map((a) => a.label).join('、')}` : ''}`).join('；')}。` : '未來 10 年沒有特別需要小心的年份。' })),
      L.good.length ? h('p', {}, h('b', { text: '比較順：' }), h('span', { text: `${L.good.map((y) => `${ya(y.year)}${why(y, GOOD_TAGS)}`).join('；')}。` })) : null,
      h('p', { class: 'muted small', text: `點年份看那一年可能遇到的事${aspects}和建議。` }),
      h('div', { class: 'lifeline' }, L.years.map((y) => h('details', { class: 'ly' },
        h('summary', {},
          h('span', { class: 'ly-year' }, h('b', { text: String(y.year) }), h('small', { class: 'muted', text: `（${y.age} 歲）` })),
          h('span', { class: `ly-bar ${LV[y.level]}`, style: { '--w': `${barPct(y.score)}%` }, 'aria-hidden': 'true' }),
          h('span', { class: `ly-level ${LV[y.level]}`, text: y.level }),
          h('span', { class: 'ly-tags muted small', text: y.tags.slice(0, 4).join('・') })),
        h('p', { class: 'ly-advice', text: levelText(y.level, y.life) }),
        focusBlock(y.focus, y.level, y.taisui),
        h('ul', { class: 'reasons' }, y.events.map((e) => h('li', { class: `tone-${e.tone}` }, h('span', { class: `sys sys-${e.system}`, text: e.system }), h('span', { text: e.text })))),
        extraWarnings(y.warnings.map((w) => warnTextOf(w, y.life)), src)))),
      h('p', { class: 'hint', text: `${LIFELINE_NOTE}八字流年從立春（約 2/4）起算，流年印記從生日起算，年齡是當年生日過後的實歲。` }));
    // ── 接下來 12 個月（以節氣換月）
    // 12 個月全部攤開要 4.5 屏（12/8 介面盤點）：只攤開這個月，其他收成一行（日期、干支月、等級看得到），點了才展開
    const monthsCard = h('section', { class: 'card', id: 'life-months' },
      cardHead(h, 'bell', '接下來 12 個月', '流月、水星逆行、日月食'),
      h('ol', { class: 'months' }, M.map((m, i) => h('li', { class: 'mo' },
        h('details', { open: i === 0 },
          h('summary', { class: 'mo-head' },
            h('b', { text: `${m.start.m}/${m.start.d}～${m.end.m}/${m.end.d}` }),
            h('span', { class: 'muted small', text: `${m.ganzhi}月${m.shishen ? `・${m.shishen}` : ''}` }),
            h('span', { class: `ly-level ${LV[m.level]}`, text: m.level })),
          m.notes.length ? h('ul', { class: 'reasons small' }, m.notes.map((n) => h('li', { class: `tone-${n.tone}`, text: n.text }))) : null,
          extraWarnings(m.warnings.map((w) => warnTextOf(w, m.life)), src))))),
      h('p', { class: 'hint', text: `點月份看那個月要注意什麼。流月以節氣換月（例如 12/7 大雪起是子月），和國曆、農曆的月份不一樣。「注意」「小心」的月份，${M.every((m) => m.life === 'young') ? '出遠門、搬家這類安排' : '重要的決定和簽約'}可以避開或多準備。` }));
    // 近 5 年的流年細節照每一年的年紀講（和人生時間軸同一套）：沖哪一柱照算，各柱管的事、十神那一句換成孩子或長輩的
    const lifeOfYear = (y) => lifeAt(input.date.y, y);
    const years = [y0, y0 + 1, y0 + 2, y0 + 3, y0 + 4].map((y) => liunian(b, [y], liunianWords(lifeOfYear(y)))[0]);
    // 老師卡講月曆上的今年（第五十四輪）：1 月到立春前，時間軸的第一年還是上一年的流年（2027-01-20 是 2026 丙午），
    // 老師卡寫「老師怎麼看 2026 年」「今年值太歲」「今年穩穩走」，讀的人對到的是月曆上的 2027；「農曆正月到廟裡安太歲」
    // 講的也是已經過去的正月。時間軸、接下來 12 個月、犯太歲照舊從立春年排（還沒過完的上一年在那裡看），
    // 老師卡、存到紀錄、近 5 年細節攤開的那一年改成月曆上的今年；12 月、立春後兩者是同一年，照舊
    const LM = L.years.find((y) => y.year === opts.today.y) || L.years[0];
    const lnM = years.find((ln) => ln.year === LM.year) || years[0];
    const current = b.yun ? b.yun.list.find((d) => d.current) : null;
    const nextYun = current ? b.yun.list[b.yun.list.indexOf(current) + 1] : null;
    const ymdText = (d) => `${d.y}/${d.m}/${d.d}`;
    // 5 年全部攤開要 3.6 屏（12/8 介面盤點）：今年（月曆上的，和老師卡同一年）攤開，其他收成一行（年份、十神、喜忌、太歲徽章看得到）
    const yearCard = h(
      'section',
      { class: 'card', id: 'life-liunian' },
      h('h2', { text: `${p.name}的八字流年細節（近 5 年）` }),
      current ? h('p', {}, h('b', { text: `目前大運：${current.ganzhi}（${current.shishen}）` }), h('span', { class: 'muted', text: ` ${ymdText(current.start)} 交運（虛歲 ${current.startAge}–${current.endAge} 歲）${nextYun ? `，${ymdText(current.next)} 換${nextYun.ganzhi}` : ''}` })) : h('p', { class: 'hint', text: b.yun ? '' : '在「我的」幫這個人選性別，就能顯示大運。' }),
      h(
        'ol',
        { class: 'liunian' },
        years.map((ln) => h(
          'li',
          {},
          h('details', { open: ln.year === LM.year },
            h('summary', { class: 'ln-head' }, h('b', { text: `${ya(ln.year)}${ln.ganzhi}（${ln.animal}）年` }), h('span', { class: 'badge', text: ln.shishen }), ln.tone ? h('span', { class: 'badge alt', text: `干${ln.tone.gan}・支${ln.tone.zhi}` }) : null, ln.taisui.map((t) => h('span', { class: 'badge danger', text: t })), ln.triggers.map((t) => h('span', { class: 'badge danger', text: t.type }))),
            ln.tone ? h('p', { class: toneCls(ln.tone), text: `天干${ln.tone.ganWx}、地支${ln.tone.zhiWx}，對你：${toneText(ln.tone, lifeOfYear(ln.year))}` }) : null,
            h('p', { text: shishenTextOf(ln.shishen, lifeOfYear(ln.year)) || ln.shishenText }),
            ln.triggers.length ? h('ul', { class: 'reasons' }, ln.triggers.map((t) => h('li', { class: 'tone-bad', text: t.text }))) : null,
            ln.relations.length ? h('ul', { class: 'plain small' }, ln.relations.map((r) => h('li', { text: r.text }))) : null,
            shaLine(L.years.find((x) => x.year === ln.year)),
            // 交運那一年寫出交接日和上一步（V2 A4）
            ln.dayun ? h('p', { class: 'muted small', text: !ln.dayunSwitch ? `所在大運：${ln.dayun.ganzhi}` : ln.dayunSwitch.from ? `所在大運：${ln.dayunSwitch.from}，${ln.dayunSwitch.date.m}/${ln.dayunSwitch.date.d} 起換${ln.dayun.ganzhi}` : `${ln.dayunSwitch.date.m}/${ln.dayunSwitch.date.d} 起運，第一步大運是${ln.dayun.ganzhi}` }) : null),
        )),
      ),
      h('p', { class: 'hint', text: '流年以立春為界（每年約 2/4 起算）。「干喜・支忌」是流年的天干、地支各自對照你的喜用神（扶抑法）：喜是助力、忌是壓力、平是不偏不倚，這比只看十神名稱更準。十神看日主與流年天干的關係，地支看與四柱的沖合刑害破；伏吟是流年和某一柱完全相同，天剋地沖（反吟）是天干相沖（甲庚、乙辛、丙壬、丁癸）、地支又相沖，歲運並臨是流年和大運相同。皆為傳統說法，僅供參考。' }),
    );
    const mine = b.zodiac.name;
    const taiSuiCard = h(
      'section',
      { class: 'card', id: 'liunian-taisui' },
      h('h2', { text: '犯太歲' }),
      [y0, y0 + 1].map((y) => {
        const list = taiSuiList(y);
        return h(
          'div',
          { class: 'taisui' },
          h('h3', { text: `${y} 年（${years[y - y0].ganzhi}）` }),
          h('ul', { class: 'plain' }, list.map((x) => h('li', { class: x.animal === mine ? 'mine' : '' }, h('b', { text: `屬${x.animal}` }), h('span', { text: `：${x.types.join('、')}` }), x.animal === mine ? h('span', { class: 'badge danger', text: `${p.self ? '你' : p.name}` }) : null))),
          (() => {
            const bh = baiHu(yearGanZhi(y)[1]);
            const name = (z) => `屬${SHENGXIAO[ZHI.indexOf(z)]}`;
            return h('p', { class: 'small' }, h('b', { text: '犯白虎（民俗）：' }),
              h('span', { text: `古籍算法（白虎在歲後四辰）是${name(bh.classic)}；坊間多數農民曆的排法是${name(bh.folk)}。` }),
              [bh.classic, bh.folk].includes(ZHI[b.zodiac.index]) ? h('span', { class: 'badge', text: '你' }) : null);
          })(),
        );
      }),
      h('p', { class: 'hint', text: `${p.name}的生肖：${mine}（以農曆正月初一為界）。犯太歲、犯白虎都是民俗說法，可依習俗安太歲祈福，不必過度擔心。白虎的兩種算法：《協紀辨方書》寫白虎「常居歲後四辰」，坊間多數農民曆把十二歲神反方向排，所以生肖會不同，廟裡的公告多半照坊間的排法。` }),
      h('p', { class: 'hint', text: '星座的今年運勢在「運勢」分頁選「今年」。' }),
    );
    const ym = yearMaster({
      name: p.self ? '你' : p.name,
      year: LM.year,
      animal: b.zodiac.name,
      zodiacZhi: ZHI[b.zodiac.index],
      taisui: lnM.taisui,
      level: LM.level,
      // 1 月時時間軸的第一年（還沒過完的上一年）不列進「運勢最旺」：老師卡講的是月曆上的今年以後
      goodYears: L.good.map((y) => y.year).filter((y) => y >= LM.year),
      hardMonths: M.filter((m) => m.level === '小心').map((m) => `${m.start.m}/${m.start.d}～${m.end.m}/${m.end.d}`),
      // 最順的月份：有「順」的月就講「順」的，沒有才退一級講「小順」；最多兩段，結論才放得下
      goodMonths: (M.some((m) => m.level === '順') ? M.filter((m) => m.level === '順') : M.filter((m) => m.level === '小順')).slice(0, 2).map((m) => `${m.start.m}/${m.start.d}～${m.end.m}/${m.end.d}`),
      birthYear: b.birthYear,
      // 做法照今年的年紀講（孩子不寫「換跑道、談加薪」，長輩不寫「面試、提案」）
      life: LM.life,
      // 1 月到立春前：這一年的流年還沒開始，斷語寫「（2 月初立春起）」
      ahead: LM.year > y0,
    });
    // 老師怎麼看放最上面、講哪幾年衝哪幾年守；逐年的時間軸、接下來 12 個月、今年細節、太歲收進「看每一年、每個月的細節」
    // 加到行事曆、存到紀錄是對老師結論的動作：放老師卡底下，不用打開細節就按得到
    return [masterOf(ym, {
      title: `老師怎麼看 ${yearAge(LM.year, input.date.y, ' 年')}`,
      sub: '今年哪裡要小心、怎麼化解、哪幾年可以衝',
      tail: [
        calendarBlock({ p, input, b, L, M, today: opts.today, mayaCount: opts.mayaCount }),
        actions(p, 'liunian', `${LM.year} 流年`, `${lnM.ganzhi}年：${lnM.shishen}${lnM.taisui.length ? `、${lnM.taisui.join('、')}` : ''}`),
      ],
    }), ...[timeline, monthsCard, yearCard, taiSuiCard].map(asProcess)];
  }

  // ── 紫微命盤
  async function drawZiwei(p, input, opts) {
    const [{ buildZiwei, starTextOf, flowMonthRange, flowYearRange }, { rotateZiwei, twinsInfo }, { palaceText, zwStar, palaceDomain, onDomain, BRIGHTNESS_TEXT, mutagenIn }, { pairText, sanFang, mingPatterns, decadalNow }, { ziweiSummary }, F] = await Promise.all([import('../core/ziwei.js'), import('../core/reading.js'), import('../core/reading-texts.js'), import('../core/ziwei-pattern.js'), import('../core/ziwei-summary.js'), import('../core/ziwei-flow.js')]);
    // 看孩子（未滿 18 歲）：宮管的事、生年四化、大限、流年、流月流日、老師卡講孩子會碰到的事；判斷不變（12/17）
    const life = lifeAt(input.date.y, opts.today.y);
    // 孩子的夫妻宮講的是長大以後的感情：今年、這個月走到這一宮時不叫孩子去看
    const later = (palace) => life === 'young' && palace === '夫妻';
    const zopts = { gender: p.gender, solarTime: opts.solarTime, at: opts.today, sect: opts.sect, school: opts.ziweiSchool, yearDivide: opts.ziweiYear };
    // 命盤卡和存紀錄標出排法（V2 B3）：切過設定之後的盤和以前存的紀錄才對得起來
    const method = `排法：${ziweiMethod(zopts)}`;
    // 排盤時順便排這個流月（今天也在裡面）：多算的時間很少；「今年」要排整年，切過去才算
    const z0 = buildZiwei(input, { ...zopts, flows: flowMonthRange(opts.today) });
    if (!z0.ok) return input.time ? warnCard(z0.error, true) : noTimeCard(z0.error);
    const twins = p.birthOrder ? twinsInfo({ birthOrder: p.birthOrder, hasTime: true, method: ctx.getSettings().twinMethod }) : null;
    const rotate = (x) => (twins && twins.shift ? rotateZiwei(x, twins.shift) : x);
    const z = rotate(z0);
    let yearZ = null;
    // 「今年」排月曆上的這一年的農曆年（第五十三輪）：1 月到春節前，今天所在的農曆年是上一年（2027-01-20 排出
    // 丙午 2026/2/17–2027/2/5，十二個月有十一個已經過了），和「2027 年的紫微流年」對不起來。年中那天一定落在這一年的農曆年裡
    const yearChart = () => {
      if (!yearZ) yearZ = rotate(buildZiwei(input, { ...zopts, flows: flowYearRange({ y: opts.today.y, m: 7, d: 1 }) }));
      return yearZ;
    };
    const detail = h('div', { class: 'palace-detail' });
    const hs = z.horoscope;
    // 童限（還沒走第一步大限）：格子標的是童限那一宮，圖例寫「童限」，不寫「目前大限」（V2 第 1 輪 B1）
    const childhood = !!hs && !decadalNow(z);
    const btnOf = new Map();
    const cells = order(z.palaces.map((pal) => {
      const cls = ['palace'];
      if (pal.name === '命宮') cls.push('soul');
      if (hs && pal.index === hs.decadalIndex) cls.push('decadal');
      if (hs && pal.index === hs.yearlyIndex) cls.push('yearly');
      const el = h(
        'button',
        {
          type: 'button',
          class: cls.join(' '),
          style: { gridRow: String(pal.grid[0] + 1), gridColumn: String(pal.grid[1] + 1) },
          'aria-label': `${pal.name}，${pal.major.map((s) => s.name).join('、') || '無主星'}`,
          onclick: () => showPalace(pal, { glow: true }),
        },
        h('div', { class: 'pal-name' }, h('b', { text: pal.name }), pal.isBody ? h('span', { class: 'tag', text: '身' }) : null),
        h('div', { class: 'pal-stars' }, pal.major.length ? pal.major.map((s) => h('div', { class: 'major' }, h('span', { text: `${s.name}${s.brightness}` }), s.mutagen ? h('span', { class: `mg ${MUTAGEN_CLASS[s.mutagen] || ''}`, text: s.mutagen.slice(1) }) : null)) : h('div', { class: 'muted', text: '（空宮）' })),
        h('div', { class: 'pal-minor', text: pal.minor.map((s) => s.name + (s.mutagen ? s.mutagen.slice(1) : '')).join(' ') }),
        h('div', { class: 'pal-foot' }, h('span', { text: `${pal.stem}${pal.branch}` }), h('span', { text: `${pal.decadal[0]}–${pal.decadal[1]}` })),
      );
      btnOf.set(pal.index, el);
      return el;
    }));
    // 三方四正連線：本宮與兩個三合宮連成三角形、本宮再連到對宮。線的端點取每格「朝向中間」那一邊的中點，
    // 線幾乎都走在中央的資料區，不會壓到星曜文字；用實際像素畫（不縮放），pathLength=1 才能從頭畫到尾。
    const lines = svg('svg', { class: 'sf-lines', 'aria-hidden': 'true' });
    const grid = h('div', { class: 'ziwei-grid' }, cells, lines);
    let selected = null;
    let ro = null;
    let shown = false;
    let toDetail = 0;
    function drawLines() {
      // 盤被換掉（換人、換工具）之後還留著監聽尺寸的話，每換一次就多一個沒人用的監聽器跟著畫面改大小。
      // 要先在畫面上出現過才算「被換掉」：剛建好、還沒放上去時監聽器就會先回報一次
      if (grid.isConnected) shown = true;
      else if (shown && ro) {
        ro.disconnect();
        return;
      }
      if (!selected || !grid.offsetWidth) return;
      // 用 offset* 量版面位置：宮格進場時有位移動畫，getBoundingClientRect 會量到動畫中的位置，線就歪了
      const anchor = (i) => {
        const pal = z.palaces.find((q) => q.index === ((i % 12) + 12) % 12);
        const el = btnOf.get(pal.index);
        const [row, col] = pal.grid;
        const x = el.offsetLeft + (col === 0 ? el.offsetWidth : col === 3 ? 0 : el.offsetWidth / 2);
        const y = el.offsetTop + (row === 0 ? el.offsetHeight : row === 3 ? 0 : el.offsetHeight / 2);
        return [x.toFixed(1), y.toFixed(1)];
      };
      const [a, b, c, d] = [0, 4, 8, 6].map((k) => anchor(selected.index + k));
      lines.setAttribute('viewBox', `0 0 ${grid.offsetWidth} ${grid.offsetHeight}`);
      fill(lines,
        svg('polygon', { points: [a, b, c].map((pt) => pt.join(',')).join(' '), pathLength: 1, class: 'sf-tri' }),
        svg('line', { x1: a[0], y1: a[1], x2: d[0], y2: d[1], pathLength: 1, class: 'sf-opp' }),
        [a, b, c, d].map((pt, i) => svg('circle', { cx: pt[0], cy: pt[1], r: i ? 3 : 4.5, class: i ? 'sf-dot' : 'sf-dot self' })));
      // 描線要主執行緒一格一格畫：第一次畫正好碰上整頁排盤、畫卡片，點宮位時也要同時填好下面的說明，
      // 馬上開始會停在半路再跳到底。等連線在眼前、畫面閒下來才開始描。
      playWhenVisible(lines);
    }
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(drawLines);
      ro.observe(grid);
    }
    function showPalace(pal, { scroll = true, glow = false } = {}) {
      selected = pal;
      for (const [idx, el] of btnOf) {
        const k = (((idx - pal.index) % 12) + 12) % 12;
        el.classList.toggle('sf-self', k === 0);
        el.classList.toggle('sf-on', k === 4 || k === 6 || k === 8);
        el.setAttribute('aria-pressed', String(k === 0));
      }
      drawLines();
      // 在命盤上點宮：這一宮先亮，兩個三合宮和對宮跟著亮，看得出「看一宮要連哪三宮一起看」（V2 第 3 輪；一打開的示範、從 12 宮地圖點的不亮）
      if (glow) [0, 4, 8, 6].forEach((k, i) => revealResult(btnOf.get((pal.index + k) % 12), { delay: i ? 200 : 0 }));
      // 命宮、官祿、夫妻、財帛有專屬文案；其他宮用「星的特質表現在這一宮管的事上」，不套命宮的個性
      const field = (FIELD_SKIP[life] || []).includes(pal.name) ? null : PALACE_FIELD[pal.name];
      // 星的白話照被看的人的年紀講（第二十一輪：看孩子不寫次桃花、慾望、長者風範）；兄弟宮管的是「…之間」，不再接「上」
      const starText = (st) => (field && zwStar(st.name, field, life)) || `${starTextOf(st.name, life)}落在${pal.name}，這些特質會表現在${onDomain(pal.name, life)}。`;
      // 借對宮的星：星的特質看這一宮的事，但四化留在它真正所在的對宮（不能寫成「化忌在福德」）
      const starLi = (st, mutPalace = pal.name) => h('li', {},
        h('b', { text: `${st.name}${st.brightness ? `（${st.brightness}）` : ''}${st.mutagen ? ` ${st.mutagen}` : ''}` }),
        h('span', { text: `：${starText(st)}` }),
        st.brightness && BRIGHTNESS_TEXT[st.brightness] ? h('div', { class: 'muted small', text: `亮度${BRIGHTNESS_TEXT[st.brightness]}。` }) : null,
        st.mutagen ? h('div', { class: 'muted small', text: `${mutagenIn(st.mutagen, mutPalace, life)}${mutPalace !== pal.name ? `（四化在對宮${mutPalace}，這裡是借來看）` : ''}` }) : null);
      const opp = z.palaces.find((q) => q.index === (pal.index + 6) % 12);
      const pair = pairText(pal.major.length ? pal.major : opp.major, { life, palace: pal.name });
      const sf = sanFang(z, pal);
      fill(detail,
        h('h3', { text: `${pal.name}（${pal.stem}${pal.branch}）${pal.isBody ? '・身宮' : ''}${pal.originalName ? `・原本的${pal.originalName}` : ''}` }),
        h('p', { class: 'muted', text: palaceText(pal.name, life) || '' }),
        h('p', { class: 'muted small', text: `大限 ${pal.decadal[0]}–${pal.decadal[1]} 歲（虛歲）` }),
        pal.major.length
          ? h('ul', { class: 'plain' }, pal.major.map((st) => starLi(st)))
          : [h('p', { text: `空宮：沒有主星，借對宮（${opp.name}）的${opp.major.length ? opp.major.map((x) => x.name).join('、') : '星曜'}來看，這一宮的事比較受環境影響。` }), opp.major.length ? h('ul', { class: 'plain' }, opp.major.map((st) => starLi(st, opp.name))) : null],
        pal.minor.length ? h('p', { text: `輔星：${pal.minor.map((st) => st.name + (st.mutagen ? `（${st.mutagen}）` : '')).join('、')}` }) : null,
        pal.minor.filter((st) => st.mutagen).map((st) => h('p', { class: 'muted small', text: mutagenIn(st.mutagen, pal.name, life) })),
        pal.adjective.length ? h('p', { class: 'muted small', text: `雜曜：${pal.adjective.join('、')}` }) : null,
        pair ? h('p', {}, h('b', { text: '雙星組合：' }), pal.name === '命宮' ? pair : `${pair}這組特質會表現在${onDomain(pal.name, life)}。`) : null,
        h('h4', { text: '三方四正（命盤上的連線）' }),
        h('ul', { class: 'plain sf-list' }, sf.list.map((x) => h('li', {}, h('b', { text: `${x.role}・${x.palace.name}` }), `：${x.stars.length ? x.stars.map((st) => st.name).join('、') : '沒有主星'}${x.borrowed && x.stars.length ? '（空宮，借對宮）' : ''}`))),
        h('p', {}, h('b', { text: '四化：' }), sf.mutagens.length ? sf.mutagens.map((m) => `${m.star}${m.mutagen}（${m.palace}）`).join('、') : '三方四正沒有生年四化'),
        h('p', {}, h('b', { text: '吉星：' }), sf.lucky.length ? sf.lucky.map((x) => `${x.star}（${x.palace}）`).join('、') : '沒有'),
        h('p', {}, h('b', { text: '煞星：' }), sf.sha.length ? sf.sha.map((x) => `${x.star}（${x.palace}）`).join('、') : '沒有'),
        h('p', { class: `sf-verdict ${sf.tone}`, text: sf.text }),
        h('p', { class: 'hint', text: '看一宮不能只看本宮：對宮、兩個三合宮的星曜與四化都會影響這一宮。吉凶是把吉星、煞星和四化加總的粗略判斷。' }),
      );
      // 說明比螢幕高，捲過去時命盤就離開畫面：會亮的時候等亮到最亮再捲，不然看不到亮的是哪幾宮
      clearTimeout(toDetail);
      if (scroll && glow && motionPolicy() !== 'off') toDetail = setTimeout(() => scrollToEl(detail, 'nearest'), 600);
      else if (scroll) scrollToEl(detail, 'nearest');
    }
    const center = h(
      'div',
      { class: 'palace-center' },
      h('b', { text: p.name }),
      h('div', { text: `${z.gender}・${z.fiveElementsClass}` }),
      h('div', { text: `農曆 ${z.lunarDate}` }),
      h('div', { text: z.time }),
      h('div', { text: `命主 ${z.soul}・身主 ${z.body}` }),
      hs ? h('div', { class: 'muted', text: `${opts.today.y} 流年 ${hs.yearlyStemBranch}` }) : null,
    );
    // 中間資料放在連線上層，文字加底色光暈，線看起來從字後面穿過
    grid.append(center);
    // 一打開就先看命宮（不捲動畫面）：連線、雙星與三方四正都先示範一次
    showPalace(z.palaces.find((q) => q.name === '命宮') || z.palaces[0], { scroll: false });
    // 紫微重點：先給一頁看得懂的總結（命宮、身宮、四化、強弱宮），再點命盤看細節
    const S = ziweiSummary(z, { life });
    const TONE_CLS = { good: 'lv-high', mid: 'lv-flat', bad: 'lv-poor' };
    const TONE_WORD = { good: '順', mid: '平', bad: '辛苦' };
    const summaryCard = h('section', { class: 'card feature' },
      cardHead(h, 'star', `${p.name}的紫微重點`, '先看這張，再點下面命盤的宮看細節'),
      h('ul', { class: 'reasons' },
        h('li', { class: 'tone-good' }, h('b', { text: `命宮${S.ming.borrowed ? '（無主星，借對宮）' : ''}${S.ming.stars.join('、')}：` }), h('span', { text: S.ming.text })),
        // 孩子的身宮那句講長大以後和現在做得到的事（第十九輪），標題不寫「中年以後」
        S.body ? h('li', { class: 'tone-info' }, h('b', { text: life === 'young' ? '身宮（將來的重心）：' : '身宮（中年以後的重心）：' }), h('span', { text: S.body.text })) : null,
        S.soul.text || S.bodyStar.text ? h('li', { class: 'tone-info' }, h('b', { text: `命主${S.soul.star}・身主${S.bodyStar.star}：` }), h('span', { text: `${S.soul.text}${S.bodyStar.text}` })) : null),
      h('h3', { text: '生年四化：一生的福氣、主導權、名聲和功課' }),
      h('ul', { class: 'reasons' }, S.mutagens.map((m) => h('li', { class: m.mutagen === '化忌' ? 'tone-bad' : 'tone-good' }, h('b', { text: `${m.role}｜` }), h('span', { text: m.text })))),
      h('h3', { text: '十二宮：強項和要多花心力的地方' }),
      h('p', {}, h('b', { text: '強項：' }), h('span', { text: S.strong.length ? S.strong.join('、') : '沒有特別突出的宮，各方面平均' })),
      h('p', {}, h('b', { text: '要多花心力：' }), h('span', { text: S.weak.length ? S.weak.join('、') : '沒有特別弱的宮' })),
      h('p', { class: 'muted small', text: '每一宮都看三方四正（本宮、對宮、兩個三合宮）的吉星、煞星和四化加總。' }));
    // 大限和今年流年自己一張（12/8 介面盤點：放在紫微重點裡一張 3.1 屏，「跳到」也找不到大限）
    const decadesCard = h('section', { class: 'card', id: 'ziwei-decades' },
      cardHead(h, 'calendar', S.year ? '大限與流年' : '大限', S.year ? '十年一步的走勢，和今年走到哪一宮' : '十年一步的走勢'),
      S.preDecade ? h('p', { class: 'small', text: `虛歲 ${S.preDecade.first} 歲才走第一步大限：現在（虛歲 ${S.preDecade.age} 歲）還在童限，下面從第一步開始列。` }) : null,
      h('ol', { class: 'decades' }, S.decades.map((d) => h('li', { class: d.current ? 'now' : '' },
        h('div', { class: 'dc-head' }, h('b', { text: `${d.from}–${d.to} 歲` }), h('span', { text: `${d.palace}大限` }), d.current ? h('span', { class: 'badge', text: '現在' }) : null, h('span', { class: `ly-level ${TONE_CLS[d.tone]}`, text: TONE_WORD[d.tone] })),
        h('div', { class: 'muted small', text: d.focus })))),
      h('p', { class: 'muted small', text: '歲數是虛歲；順或辛苦看那一宮的三方四正。更細的逐年重點在「人生時間軸」。' }),
      // 大限四化只列出來（V2 B5）：本命、大限、流年三層補齊；要不要算進順或辛苦，等使用者決定
      S.decade ? [
        h('h3', { text: '這十年的大限四化' }),
        h('p', { class: 'decade-mutagens', text: `現在走${S.decade.palace}大限（${S.decade.stem}干）：${S.decade.mutagens.map((m) => `${m.star}${m.mutagen}在${!m.palace ? '盤外' : m.palace === '命宮' ? '命宮' : `${m.palace}宮`}`).join('、')}。` }),
        h('p', { class: 'muted small', text: `大限四化是這一步大限那一宮的天干帶出來的四化，先列出來參考，上面的順或辛苦還沒把它算進去${S.decade.mutagens.some((m) => later(m.palace)) ? '；夫妻宮講長大以後的感情，現在先不用看' : ''}。` }),
      ] : null,
      S.year ? [
        h('h3', { text: `${opts.today.y} 年的紫微流年` }),
        // 流年排月曆上的這一年（ziwei.js chartOf）：春節前點明從哪天起
        hs && hs.yearlyStart ? h('p', { class: 'muted small', text: `紫微的流年從農曆正月初一起算：${opts.today.y} 年的流年 ${hs.yearlyStart.m}/${hs.yearlyStart.d} 起。` }) : null,
        h('p', { text: `流年命宮走到「${S.year.palace}」：${later(S.year.palace) ? '這一宮講長大以後的感情，今年先不用看。' : `今年最受影響的是${S.year.domain}。`}` }),
        h('ul', { class: 'reasons' }, S.year.mutagens.map((m) => h('li', { class: m.mutagen === '化忌' ? 'tone-bad' : 'tone-good', text: `流年${m.mutagen}（${m.star}）在${m.palace || '盤外'}：${later(m.palace) ? '這一宮講長大以後的感情，今年先不用看。' : m.mutagen === '化忌' ? '這方面今年要多花心力。' : m.mutagen === '化祿' ? '這方面今年有收穫、比較順。' : m.mutagen === '化權' ? '這方面今年你比較有主導權。' : '這方面今年有好名聲、遇得到貴人。'}` }))),
      ] : null);

    const palaceKey = (x) => (x && x !== '命宮' ? x.replace(/宮$/, '') : x);
    const jiOf = (list) => {
      const m = (list || []).find((x) => x.mutagen === '化忌');
      return m ? { star: m.star, palace: palaceKey(m.palace) } : null;
    };
    // 讀盤版：命宮、三方四正、生年祿忌、強弱宮、身宮、現在的大限合成一段
    const pats = mingPatterns(z, { life });
    const zm = ziweiMaster({
      name: p.self ? '你' : p.name, natalJi: jiOf(S.mutagens), yearJi: S.year ? jiOf(S.year.mutagens) : null, year: opts.today.y,
      summary: S, mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: pats[0] || null,
      birthYear: input.date.y, life,
    });
    // 命宮格局放在命盤後面自己一張（12/8 介面盤點：在命盤卡最底下，命盤卡 3.2 屏、「跳到」找不到）
    const patternCard = h('section', { class: 'card', id: 'ziwei-pattern' },
      cardHead(h, 'gem', '命宮格局', '命宮和三方四正的主星組合'),
      pats.length
        ? h('ul', { class: 'reasons' }, pats.map((x) => h('li', { class: PATTERN_TONE[x.tone] }, h('b', { text: `${x.name}：` }), h('span', { text: x.text }))))
        : h('p', { text: '命宮沒有符合常見的特殊格局：照主星與三方四正的吉凶看即可，一般格局反而少大起大落。' }),
      h('p', { class: 'hint', text: '格局取各派共通、條件明確的說法；同一張盤常同時有吉格和凶格，兩邊都要看。' }));
    // 外面只留老師怎麼看；命盤摘要、大限、流月流日、12 宮命盤、格局收進「看推算過程」
    return [masterOf(zm, { tail: actions(p, 'ziwei', '紫微命盤', `命宮${z.soulBranch}・${z.fiveElementsClass}・命主${z.soul}（${method}）`) }), ...[summaryCard, decadesCard, ziweiFlowCard(p, z, { today: opts.today, yearChart, F, life }), h(
      'section',
      { class: 'card' },
      h('h2', { text: `${p.name}的紫微命盤` }),
      h('p', { class: 'small muted ziwei-method', text: method }),
      z.uncertain.map((t) => h('p', { class: 'warn', text: t })),
      z.notes.map((t) => h('p', { class: 'hint', text: t })),
      twins && twins.shift ? h('p', { class: 'warn', text: `多胞胎第 ${p.birthOrder} 個出生：依「${ctx.getSettings().twinMethod === 'travel' && p.birthOrder === 2 ? '老二借遷移宮' : '弟妹借兄弟宮'}」的看法，宮名已輪轉（點宮位可看原本是哪一宮）。兩派沒有定論，可在上方「排盤設定」切換。` }) : null,
      // 命盤格子裡的字只有 11px：先給一張「12 宮各管什麼」的大字地圖，點宮位直接到下面的放大說明（第二次介面健檢 P6-1）
      h('details', { class: 'more first pal-map-box', id: 'palace-map' },
        h('summary', { text: '12 宮各管什麼（大字地圖）' }),
        h('div', { class: 'pal-map', role: 'group', 'aria-label': '12 宮各管什麼' },
          z.palaces.map((pal) => {
            const muts = [...pal.major, ...pal.minor].map((x) => x.mutagen).filter((m) => m === '化祿' || m === '化忌');
            return h('button', {
              type: 'button', class: `pal-map-cell${pal.name === '命宮' ? ' soul' : ''}`,
              style: { gridRow: String(pal.grid[0] + 1), gridColumn: String(pal.grid[1] + 1) },
              'aria-label': `${pal.name}：管${palaceDomain(pal.name, life) || PALACE_SHORT[pal.name] || ''}${muts.length ? `，有${muts.join('、')}` : ''}，點了看放大說明`,
              onclick: () => showPalace(pal),
            }, h('b', { text: pal.name }), h('span', { text: (PALACE_SHORT_LIFE[life] && PALACE_SHORT_LIFE[life][pal.name]) || PALACE_SHORT[pal.name] || '' }),
            muts.length ? h('span', { class: 'pal-map-mg' }, muts.map((m) => h('span', { class: `mg ${MUTAGEN_CLASS[m]}`, text: m.slice(1) }))) : null);
          }),
          h('div', { class: 'pal-map-center', 'aria-hidden': 'true' }, h('b', { text: '12 宮' }), h('span', { text: '每一宮管人生的一件事；點一宮看放大說明' })))),
      grid,
      h('div', { class: 'legend fine' }, h('span', { class: 'mg mg-lu', text: '祿' }), ' 化祿 ', h('span', { class: 'mg mg-quan', text: '權' }), ' 化權 ', h('span', { class: 'mg mg-ke', text: '科' }), ' 化科 ', h('span', { class: 'mg mg-ji', text: '忌' }), ' 化忌・', h('span', { class: 'legend-box decadal' }), childhood ? ' 童限・' : ' 目前大限・', h('span', { class: 'legend-box yearly' }), ' 今年流年'),
      hs ? h('p', { class: 'small', text: `今年流年四化：${hs.yearlyMutagen.map((s, i) => `${s}化${'祿權科忌'[i]}`).join('、')}` }) : null,
      h('p', { class: 'hint', text: '點任一宮：下方放大顯示星曜解說，命盤上畫出它的三方四正。' }),
      detail,
      h('p', { class: 'hint', text: '排盤由 iztro 計算；星曜簡介為本 App 撰寫的一般性描述，僅供參考。' }),
    ), patternCard].map(asProcess)];
  }

  // ── 紫微流月流日：今天／這個流月／今年三段，切換只重畫這張卡，不重排整張命盤
  function ziweiFlowCard(p, z, { today, yearChart, F, life = 'work' }) {
    let view = load('ziweiFlowView', 'month');
    if (!FLOW_VIEWS.some((v) => v.value === view)) view = 'month';
    const body = h('div', { class: 'zflow', 'aria-live': 'polite' });
    const md = (d) => `${d.m}/${d.d}`;
    const ymd = (d) => `${d.y}/${d.m}/${d.d}`;
    const mdw = (d) => `${md(d)}（${WEEKDAY[isoWeekday(d) - 1]}）`;
    const num = (d) => Date.UTC(d.y, d.m - 1, d.d);
    const reading = (zz, flow, unit, lead) => {
      const r = F.flowReading(zz, flow, { unit, life });
      return [
        h('p', { text: `${lead}走到本命${F.palaceLabel(r.palace)}：${r.focus}` }),
        h('p', { class: `sf-verdict ${FLOW_TONE[r.tone].verdict}`, text: r.reason }),
        h('ul', { class: 'reasons' }, r.mutagens.map((m) => h('li', { class: m.mutagen === '化忌' ? 'tone-bad' : 'tone-good', text: m.text }))),
      ];
    };
    // 閏月上半月兩派不同：上面照 iztro 算（十五日以前算上個月），這裡補上《全書》整個閏月算下個月的結果
    const leapNote = (zz, m) => {
      const r = F.flowReading(zz, m.leapAlt, { unit: '這段時間' });
      return h('p', { class: 'warn', text: `${md(m.leapAlt.from)}–${md(m.leapAlt.to)} 是閏月上半月，兩派算法不同。上面照 iztro 算這個月；照《紫微斗數全書》整個閏月算下個月，命宮在本命${F.palaceLabel(r.palace)}（${m.leapAlt.stemBranch}月）：${r.reason}` });
    };
    const dayList = (title, list, word, cls) => [
      h('h4', { text: title }),
      list.length
        ? h('ul', { class: 'reasons zflow-days' }, list.map((x) => h('li', {
          class: `${cls}${num(x.date) < num(today) ? ' past' : ''}${num(x.date) === num(today) ? ' now' : ''}`,
          text: `${mdw(x.date)}・${x.stemBranch}日・${x.star}${word}`,
        })))
        : h('p', { class: 'muted', text: `這個流月沒有${word}進命宮的日子。` }),
    ];
    function draw() {
      if (view === 'day') {
        const d = z.flows.days.find((x) => num(x.date) === num(today));
        const m = z.flows.months.find((x) => x.key === d.monthKey);
        fill(body,
          h('h3', { text: `今天 ${mdw(today)}・農曆${d.lunarText}・${d.stemBranch}日` }),
          reading(z, d, '今天', '今天的命宮'),
          d.leapHead && m.leapAlt ? leapNote(z, m) : null,
          h('p', { class: 'muted small', text: `今天屬於${m.label}（${m.stemBranch}月）。流日從流月的命宮起初一，一天走一宮；四化看當天的天干。` }));
      } else if (view === 'month') {
        const m = z.flows.months[0];
        const marks = F.dayMarks(z, z.flows.days);
        fill(body,
          h('h3', { text: `${m.label}・${m.stemBranch}月（${md(m.from)}–${md(m.to)}）` }),
          reading(z, m, '這個流月', '這個流月的命宮'),
          m.leapAlt ? leapNote(z, m) : null,
          dayList('要小心的日子', marks.care, '化忌', 'tone-bad'),
          dayList('比較順的日子', marks.good, '化祿', 'tone-good'),
          h('p', { class: 'hint', text: '要小心：當天的化忌進到當天的命宮或本命命宮；比較順：化祿進去（兩個都進的日子算要小心）。其他日子沒有特別的記號，照平常安排就好。' }));
      } else {
        const yz = yearChart();
        const ms = yz.flows.months;
        fill(body,
          h('h3', { text: `${ms[0].yearly.stemBranch}年的流月（${ymd(ms[0].from)}–${ymd(ms[ms.length - 1].to)}）` }),
          h('ol', { class: 'decades zflow-year' }, ms.map((m) => {
            const r = F.flowReading(yz, m, { unit: '這個月', life });
            const now = num(m.from) <= num(today) && num(today) <= num(m.to);
            return h('li', { class: now ? 'now' : '' },
              h('div', { class: 'dc-head' }, h('b', { text: m.label }), h('span', { class: 'muted small', text: `${md(m.from)}–${md(m.to)}` }),
                h('span', { text: `走到${F.palaceLabel(r.palace)}` }), now ? h('span', { class: 'badge', text: '現在' }) : null,
                h('span', { class: `ly-level ${FLOW_TONE[r.tone].lv}`, text: FLOW_TONE[r.tone].word })),
              h('div', { class: 'muted small', text: r.tone === 'mid' ? `${r.focus.replace(/。$/, '')}；化祿、化忌都沒有進命宮，照平常安排。` : r.reason }),
              m.leapAlt ? h('div', { class: 'muted small', text: `閏月上半月（${md(m.leapAlt.from)}–${md(m.leapAlt.to)}）照《全書》算下個月，兩派不同。` }) : null);
          })),
          h('p', { class: 'hint', text: '順、要小心只看化祿、化忌有沒有進到命宮（這個月的命宮或本命命宮），不是分數；點「這個流月」看這個月逐日的記號。' }));
      }
    }
    draw();
    return h('section', { class: 'card', id: 'ziwei-flow' },
      cardHead(h, 'calendar', `${p.name}的紫微流月流日`, '這個月、今天走到命盤哪一宮，哪幾天要小心'),
      segmented({ name: 'ziwei-flow', label: '看哪一段', value: view, options: FLOW_VIEWS, onChange: (v) => { view = v; save('ziweiFlowView', v); draw(); } }),
      body,
      h('details', { class: 'more' }, h('summary', { text: '流月、流日怎麼算' }),
        h('ul', { class: 'plain' },
          h('li', { text: '流月：照《紫微斗數全書》〈安斗君訣〉，從流年命宮起正月，逆數到出生的月份，再從那一宮起子時順數到出生的時辰，就是今年正月（斗君）的命宮，之後一個月走一宮。初一換月，不看節氣。' }),
          h('li', { text: '流日：從這個流月的命宮起初一，一天走一宮；四化看當天日柱的天干。' }),
          h('li', { text: '閏月：初一到十五算上個月、十六以後算下個月（iztro 的算法）。《全書》安身命另有「整個閏月算下個月」的說法，遇到閏月上半月時兩種都列。' }),
          h('li', { text: '流月、流日都是看一段時間的起伏，和本命盤一起看；不要只因為一天的記號就做重大決定。' }))));
  }

  // ── 瑪雅曆：上面是 13 月亮曆銀河印記，下面是瑪雅密碼 A～E（另一套算法，預設收起）
  async function drawMaya(p, input, opts) {
    const [{ computeMaya, compareMaya, explainCompare }, { MAYA_POSITION_TEXT, MAYA_KEYWORD_TEXT }, MK, MT, MG, MM] = await Promise.all([
      import('../core/maya.js'), import('../core/reading-texts.js'), import('../core/maya-kin.js'), import('../core/maya-texts.js'), import('../ui/maya-glyphs.js'), import('../core/maya-master.js')]);
    const r = computeMaya(input.date, mayaTwinTime(p, input));
    // 合盤的老師解盤也看瑪雅密碼的同異（另一套算法，和下面的合盤表同一份結果）
    const codeOf = (other, oi) => explainCompare(compareMaya(r, computeMaya(oi.date)), p.name, other.name, MAYA_KEYWORD_TEXT);
    const kinCards = mayaKinCards(p, input, MK, MT, MG, { MM, codeOf, count: opts.mayaCount });
    const others = ctx.getPeople().filter((x) => x.id !== p.id);
    const twinBox = h('input', { type: 'checkbox', id: 'maya-twin', checked: r.twin, disabled: !input.time, onchange: (e) => { twinOverride.set(p.id, e.target.checked); render(); } });
    let compareBlock = null;
    if (others.length) {
      const sel = h('select', { 'aria-label': '和誰合盤', onchange: (e) => { compareId = e.target.value || null; render(); } }, h('option', { value: '', text: '和誰合盤？' }), others.map((x) => h('option', { value: x.id, text: x.name })));
      sel.value = compareId && others.some((x) => x.id === compareId) ? compareId : '';
      const other = others.find((x) => x.id === sel.value);
      let table = null;
      let explain = null;
      if (other) {
        const oi = ctx.inputOf(other);
        if (oi) {
          const rows = compareMaya(r, computeMaya(oi.date));
          table = h('table', { class: 'compare' }, h('thead', {}, h('tr', {}, h('th', { text: '' }), h('th', { class: 'cmp-name', text: p.name }), h('th', { class: 'cmp-name', text: other.name }))), h('tbody', {}, rows.map((x) => h('tr', { class: x.same ? 'same' : '' }, h('th', { scope: 'row', text: x.label }), h('td', { text: x.a ?? '—' }), h('td', { text: x.b ?? '—' })))));
          // 每個位置一句白話：上一版只有數字表（使用者回饋「沒有詳細說明」）
          const ex = explainCompare(rows, p.name, other.name, MAYA_KEYWORD_TEXT);
          explain = [
            h('p', { class: 'gold', text: `${ex.total} 個位置裡有 ${ex.same} 個一樣：${ex.verdict}` }),
            h('ul', { class: 'reasons' }, ex.lines.map((l) => h('li', { class: l.same ? 'tone-good' : 'tone-info', text: l.text }))),
          ];
        } else {
          explain = h('p', { class: 'warn', text: `${other.name}的生日資料不完整，算不出瑪雅密碼；請到「我的」編輯重新儲存。` });
        }
      }
      compareBlock = h('div', { class: 'field' }, h('span', { class: 'field-label', text: '合盤' }), sel,
        h('p', { class: 'hint', text: '合盤是把兩個人的 A～E 並排：數字一樣的位置（有底色），代表你們在那個面向有相同的課題，比較容易懂彼此；不一樣的地方是可以互相學習的部分。' }),
        table ? h('div', { class: 'table-wrap' }, table) : null,
        explain);
    }
    // 瑪雅密碼是使用者提供的 V1 規則，和上面的 KIN 是不同算法：預設收起來，兩套數字才不會混在一起看。
    // 多胞胎預設打開：只有它能把出生時分加進去、把手足分開。
    const open = mayaCodeOpen === null ? !!p.birthOrder : mayaCodeOpen;
    const codeBox = h('details', { class: 'maya-code', open });
    const summary = h('summary', { onclick: () => { mayaCodeOpen = !codeBox.open; save('mayaCodeOpen', mayaCodeOpen); } },
      h('h2', { text: `${p.name}的瑪雅密碼 A～E` }), h('span', { class: 'muted small', text: '另一套算法（V1 規則）' }));
    return [...kinCards, asProcess(h(
      'section',
      { class: 'card' },
      fill(codeBox, summary,
        h('p', { class: 'hint', text: '用生日數字加總的另一套算法（V1 規則），和上面的 13 月亮曆銀河印記不是同一個系統，兩邊的數字不用互相對照。' }),
        h('div', { class: 'maya-grid' }, r.items.map((it) => h('div', { class: `maya-cell${it.key === 'C' ? ' wide' : ''}` }, h('div', { class: 'muted fine', text: it.label }), h('div', { class: 'maya-value', text: it.value === null ? '—' : String(it.value) }), h('div', { text: it.keyword ? `${it.value % 10}｜${it.keyword}` : '不適用' })))),
        r.exception ? h('p', { class: 'hint', text: '1910–1921、2010–2021 年出生：依規則 A、B 不適用，C 為 10。' }) : null,
        (() => {
          const cm = MM.mayaCodeMaster(r, { name: p.self ? '你' : p.name });
          return masterCard({ title: '老師怎麼看（瑪雅密碼）', sub: '五個位置合起來看：主題、外表和內心、天生和課題', badge: cm.badge, verdict: cm.verdict, points: cm.points, why: cm.why, remedies: cm.remedies, remedyTitle: '卡關時怎麼辦', boosts: cm.boosts, inline: true, id: 'maya-code-master' });
        })(),
        h('details', { class: 'more' }, h('summary', { text: '每個位置的定義（通用說明）' }), h('ul', { class: 'plain' }, r.items.map((it) => h('li', {}, h('b', { text: MAYA_POSITION_TEXT[it.key] }), it.keyword ? h('div', { class: 'muted', text: `你的數字 ${it.value}「${it.keyword}」：${MAYA_KEYWORD_TEXT[it.keyword]}` }) : null)))),
        h('label', { class: 'check', for: 'maya-twin' }, twinBox, h('span', { text: input.time ? '雙胞胎分流（加上出生的時＋分）' : '雙胞胎分流需要出生時間' })),
        compareBlock,
        h('p', { class: 'hint', text: '計算規則依 V1 計算器重寫（規則原始出處沒驗到）；數字的關鍵字依個位數對照，文字為本 App 撰寫，可能與其他老師的版本不同。' }),
        actions(p, 'maya', '瑪雅密碼', r.items.map((it) => `${it.key}=${it.value ?? '—'}`).join(' '), { title: `${p.name}的瑪雅密碼`, lines: r.items.map((it) => `${it.label}：${it.value ?? '—'}${it.keyword ? `（${it.keyword}）` : ''}`) })),
    ))];
  }

  // ── 瑪雅曆（13 月亮曆）銀河印記：圖騰＋調性、五大神諭、波符與 260 格卓爾金曆、20 圖騰總覽
  function mayaKinCards(p, input, MK, MT, MG, { MM, codeOf, count = 'dreamspell' }) {
    const mine = MK.mayaKin(input.date, count);
    if (!mine) return [warnCard('生日不在 1800～2200 年之間，算不出瑪雅曆。')];
    // 老師怎麼看：主印記、調性、顏色、四個神諭位置、波符、流年印記合成一段（使用者回饋「沒有大師的說明、沒有整併」）
    const sm = MM.mayaSelfMaster(mine, { name: p.self ? '你' : p.name, yearKin: MK.yearKin(input.date, zoneToday(DEFAULT_TZ), count) });
    const { kin, seal, tone, oracle } = mine;
    const ST = MT.SEAL_TEXT[seal.n];
    const TT = MT.TONE_TEXT[tone.n];
    const CT = MT.COLOR_TEXT[seal.color];
    const name = (k) => MK.kinInfo(k).title;
    // 存到紀錄、存成圖卡跟著老師卡留在外面（印記卡收進「看印記、神諭和瑪雅密碼」）
    const act = actions(p, 'maya', `瑪雅曆 KIN ${kin}`, `KIN ${kin} ${mine.title}`, {
      title: `${p.name}的瑪雅銀河印記`,
      big: `KIN ${kin}`,
      bigLabel: mine.title,
      lines: [`${seal.name}：${ST.keys.join('、')}`, `調性 ${tone.n} ${tone.name}：${TT.key}`, `引導 ${name(oracle.guide.kin)}・支持 ${name(oracle.analog.kin)}`, `挑戰 ${name(oracle.antipode.kin)}・隱藏推動 ${name(oracle.occult.kin)}`],
    });
    const selfMaster = masterCard({
      title: '老師怎麼看（銀河印記）',
      sub: '主印記、調性、五大神諭合起來看',
      badge: sm.badge,
      lead: count === 'traditional' ? [h('p', { class: 'hint', text: '目前用傳統馬雅曆算圖騰；神諭位置是 13 月亮曆的規則（混合做法）。' })] : [],
      verdict: sm.verdict,
      closing: sm.closing,
      points: sm.points,
      why: sm.why,
      remedies: sm.remedies,
      remedyTitle: '卡住時怎麼辦',
      boosts: sm.boosts,
      combos: sm.combos,
      tail: act,
      onGo: (view, o) => (view === 'destiny' && o && o.tool ? switchTool(o.tool) : ctx.go(view, o)),
      id: 'maya-self-master',
    });
    const hero = h('section', { class: 'card feature maya-kin' },
      cardHead(h, 'sparkle', `${p.name}的瑪雅銀河印記`, count === 'traditional' ? '傳統馬雅曆・20 圖騰 × 13 數字' : '13 月亮曆・20 圖騰 × 13 調性'),
      // 傳統曆的圖騰照傳統算，下面的神諭、波符是 13 月亮曆的規則：照實說是混合做法
      count === 'traditional' ? h('p', { class: 'warn', text: '目前用「傳統馬雅曆」算圖騰（排盤設定可切換）：五大神諭、波符、合盤是 13 月亮曆的規則，套在傳統曆上是混合做法。' }) : null,
      h('div', { class: 'kin-hero' },
        playWhenVisible(h('div', { class: 'kin-glyph' }, MG.mayaGlyph(seal.n, { tone: tone.n, animate: true, label: `${mine.title}（KIN ${kin}）的圖騰與調性` }))),
        h('div', { class: 'kin-meta' },
          h('div', { class: 'kin-no', text: `KIN ${kin}` }),
          h('h3', { class: 'kin-title', text: mine.title }),
          h('div', { class: 'muted small', text: `圖騰 ${seal.n}・${seal.name}（${seal.maya}）　調性 ${tone.n}・${tone.name}` }),
          h('div', { class: 'chips' }, ST.keys.map((k) => h('span', { class: 'chip', text: k }))))),
      mine.leapDay ? h('p', { class: 'hint', text: `2 月 29 日在 13 月亮曆不算日子（0.0 Hunab Ku），這裡用 2 月 28 日的 KIN；也有人用 3 月 1 日的 KIN ${mine.altKin}（${name(mine.altKin)}），兩個都可以參考。` }) : null,
      h('p', { text: ST.gist }),
      h('ul', { class: 'reasons' },
        h('li', { class: 'tone-good' }, h('b', { text: '天賦：' }), h('span', { text: ST.gift })),
        h('li', { class: 'tone-info' }, h('b', { text: '容易卡住：' }), h('span', { text: ST.shadow })),
        h('li', { class: 'tone-info' }, h('b', { text: '小行動：' }), h('span', { text: ST.tip }))),
      h('div', { class: 'kin-tone' }, MG.toneGlyph(tone.n),
        h('div', {}, h('b', { text: `調性 ${tone.n}・${tone.name}：${TT.key}` }), h('div', { class: 'muted small', text: `問自己：${TT.q}` }), h('p', { text: TT.text }))),
      h('p', {}, h('b', { text: `${CT.name}家族（${CT.key}）：` }), h('span', { text: CT.text })));

    // 五大神諭：十字排開（上引導、右支持、左挑戰、下隱藏推動），每張從中間飛到自己的位置
    const POS = [['guide', 'top'], ['antipode', 'left'], ['destiny', 'center'], ['analog', 'right'], ['occult', 'bottom']];
    const cross = playWhenVisible(h('div', { class: 'oracle-cross' }, POS.map(([key, area], i) => {
      const x = oracle[key];
      return h('figure', { class: `oracle-cell ${area}`, style: { '--i': String(i) } },
        MG.mayaGlyph(x.seal, { tone: x.tone, label: `${MT.ORACLE_TEXT[key].label}：KIN ${x.kin} ${name(x.kin)}` }),
        h('figcaption', {}, h('b', { text: MT.ORACLE_TEXT[key].label }), h('span', { text: name(x.kin) })));
    })));
    // 銀河印記合盤：和瑪雅密碼的合盤共用「和誰合盤」（compareId），換一個人兩邊一起換
    const others = ctx.getPeople().filter((x) => x.id !== p.id);
    let pairCard = null;
    let pairMaster = null;
    let methodCard = null;
    if (others.length) {
      const sel = h('select', { 'aria-label': '和誰合盤（銀河印記）', onchange: (e) => { compareId = e.target.value || null; render(); } }, h('option', { value: '', text: '和誰合盤？' }), others.map((x) => h('option', { value: x.id, text: x.name })));
      sel.value = compareId && others.some((x) => x.id === compareId) ? compareId : '';
      const other = others.find((x) => x.id === sel.value);
      const oi = other ? ctx.inputOf(other) : null;
      const theirs = oi ? MK.mayaKin(oi.date, count) : null;
      let body = h('p', { class: 'muted small', text: '選一個人：老師會講你們是什麼關係、誰的長處補誰的卡點、卡住時怎麼辦，以及兩個人都順的日子。' });
      if (theirs) {
        // 每一對都有主要關係（圖騰不在彼此神諭裡就看顏色）；完整解盤在下面的「老師怎麼看」：
        // 使用者回饋「內容很普通，不知道在講什麼」，上一版這裡只有規則和通用的句子
        const me = p.self ? '你' : p.name;
        const sum = MK.pairSummary(kin, theirs.kin);
        const m = MM.mayaPairMaster({
          a: { ...mine, name: me },
          b: { ...theirs, name: other.name },
          sum,
          code: codeOf(other, oi),
          days: MM.sharedMayaDays(kin, theirs.kin, zoneToday(DEFAULT_TZ), { count }),
        });
        const figure = (x, label) => h('figure', { class: 'pair-kin' }, MG.mayaGlyph(x.seal.n, { tone: x.tone.n, label: `${label}：KIN ${x.kin} ${x.title}` }), h('figcaption', {}, h('b', { text: label }), h('span', { text: `KIN ${x.kin} ${x.title}` })));
        body = [
          h('div', { class: 'pair-row' }, figure(mine, p.name), figure(theirs, other.name)),
          h('div', { class: 'pair-main' }, h('span', { class: 'field-label', text: '主要關係' }), h('span', { class: `badge ${m.badge.cls}`, text: m.badge.text }), h('b', { text: m.head })),
          h('p', { class: 'muted small', text: '完整的解盤在下面「老師怎麼看」：為什麼、卡住時怎麼辦、兩個人都順的日子。' }),
          h('details', { class: 'more', id: 'maya-pair-howto' }, h('summary', { text: '合盤怎麼看（規則與限制）' }), h('ul', { class: 'plain small' }, MT.PAIR_HOWTO.map((t) => h('li', { text: t })))),
          h('p', { class: 'hint', text: MT.PAIR_NOTE }),
        ];
        pairMaster = masterCard({
          title: '老師怎麼看（合盤）',
          sub: '銀河印記＋瑪雅密碼一起看',
          badge: m.badge,
          verdict: m.verdict,
          closing: m.closing,
          points: m.points,
          why: m.why,
          remedies: m.remedies,
          remedyTitle: '卡住時怎麼辦',
          boosts: m.boosts,
          extra: [
            h('h3', { text: '兩個人都順的日子（一起做事、談重要的話）' }),
            m.days.length
              ? h('ul', { class: 'reasons' }, m.days.map((d) => h('li', { class: 'tone-good' }, h('b', { text: d.label }), h('span', { text: `　KIN ${d.kin} ${d.title}：對${me}是「${d.a}」、對${other.name}是「${d.b}」` }))))
              : h('p', { class: 'muted small', text: '接下來 60 天沒有兩個人都順的日子：重要的事挑其中一人順的日子（「今日」看得到），另一人多包容。' }),
            h('p', { class: 'muted small', text: '看當天的圖騰落在兩個人五大神諭的哪個位置（銀河生日、支持、引導最順，隱藏推動、同圖騰、同色次之）；落在挑戰位的日子不列。' }),
          ],
          combos: m.combos,
          onGo: (view, o) => ctx.go(view, o),
        });
        methodCard = methodCompareCard(MM, MT, { name: me, date: input.date }, { name: other.name, date: oi.date });
      } else if (other) {
        body = h('p', { class: 'warn', text: `${other.name}的生日資料不完整，算不出瑪雅曆；請到「我的」編輯重新儲存。` });
      }
      pairCard = h('section', { class: 'card', id: 'maya-pair' },
        cardHead(h, 'heart', '銀河印記合盤', '你們是什麼關係、怎麼相處'),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: '和誰合盤' }), sel),
        body);
    }

    const oracleCard = h('section', { class: 'card' },
      cardHead(h, 'compass', '五大神諭', '中間是你，上引導、右支持、左挑戰、下隱藏推動'),
      cross,
      h('ul', { class: 'plain oracle-list' }, ['guide', 'analog', 'antipode', 'occult'].map((key) => {
        const x = oracle[key];
        const xt = MT.SEAL_TEXT[x.seal];
        return h('li', {},
          h('b', { text: `${MT.ORACLE_TEXT[key].label}（${MT.ORACLE_TEXT[key].pos}）：KIN ${x.kin} ${name(x.kin)}` }),
          h('div', { class: 'muted small', text: MT.ORACLE_TEXT[key].text }),
          h('div', { text: `關鍵字：${xt.keys.join('、')}。${xt.gift}` }));
      })),
      h('details', { class: 'more' }, h('summary', { text: '五大神諭怎麼算' }),
        h('p', { class: 'small', text: '引導：同調性、同顏色，依調性的點數決定是哪一個（調性 1、6、11 的引導就是自己）。支持：同調性，兩個圖騰號碼相加是 19。挑戰：同調性，圖騰號碼差 10。隱藏推動：兩個 KIN 相加是 261（圖騰 21 減、調性 14 減）。' })));

    // 波符與卓爾金曆：你的 KIN 金框、今天虛線框、你的波符 13 天顏色深一點
    const today = MK.kinOf(zoneToday(DEFAULT_TZ), count);
    const ws = mine.wavespell;
    const wsEnd = ((ws.kin + 11) % 260) + 1;
    const wst = MT.SEAL_TEXT[ws.seal.n];
    const gridCard = h('section', { class: 'card' },
      cardHead(h, 'calendar', '波符與卓爾金曆', '260 天一輪的節奏'),
      h('p', {}, h('b', { text: `你在「${ws.seal.name}波符」的第 ${ws.day} 天` }), h('span', { text: `（第 ${ws.index} 個波符：KIN ${ws.kin}～${wsEnd}）` })),
      h('p', { text: `波符的主題是${ws.seal.name}（${wst.keys.join('、')}）：${wst.gist}` }),
      h('p', { class: 'muted small', text: MT.WAVESPELL_TEXT }),
      playWhenVisible(h('div', { class: 'tz-wrap' }, MG.tzolkinGrid({ kin, today, label: `卓爾金曆 260 格：你的 KIN ${kin} 在第 ${Math.ceil(kin / 20)} 欄第 ${((kin - 1) % 20) + 1} 列；今天是 KIN ${today}` }))),
      h('div', { class: 'tz-legend fine' },
        h('span', { class: 'k-me', text: `你：KIN ${kin}` }),
        h('span', { class: 'k-today', text: `今天：KIN ${today} ${name(today)}` }),
        h('span', { class: 'k-ws', text: '你的波符' })),
      h('p', { class: 'hint', text: '一欄 20 天、共 13 欄，由上往下、由左往右數；顏色是圖騰的顏色。' }));

    // 20 圖騰與 13 調性總覽：點圖騰看說明（先打開自己的）
    const detail = h('div', { class: 'seal-detail', 'aria-live': 'polite' });
    const btns = [];
    function showSeal(n) {
      const sd = MK.SEALS[n - 1];
      const t = MT.SEAL_TEXT[n];
      btns.forEach((b, i) => b.setAttribute('aria-pressed', i + 1 === n ? 'true' : 'false'));
      fill(detail,
        h('h3', { text: `${n}. ${sd.name}（${sd.maya}）${n === seal.n ? '・你的圖騰' : ''}` }),
        h('div', { class: 'chips' }, t.keys.map((k) => h('span', { class: 'chip', text: k }))),
        h('p', { text: t.gist }),
        h('ul', { class: 'reasons' },
          h('li', { class: 'tone-good' }, h('b', { text: '天賦：' }), h('span', { text: t.gift })),
          h('li', { class: 'tone-info' }, h('b', { text: '容易卡住：' }), h('span', { text: t.shadow })),
          h('li', { class: 'tone-info' }, h('b', { text: '小行動：' }), h('span', { text: t.tip }))));
    }
    const gallery = h('div', { class: 'seal-gallery' }, MK.SEALS.map((sd) => {
      const b = h('button', { type: 'button', class: 'seal-btn', 'aria-pressed': 'false', onclick: () => showSeal(sd.n) }, MG.mayaGlyph(sd.n), h('span', { text: `${sd.n}. ${sd.name}` }));
      btns.push(b);
      return b;
    }));
    showSeal(seal.n);
    const allCard = h('section', { class: 'card' },
      cardHead(h, 'book', '20 圖騰與 13 調性', '點圖騰看說明'),
      gallery,
      detail,
      h('details', { class: 'more' }, h('summary', { text: '13 個調性（瑪雅數字：一條線＝5、一個點＝1）' }),
        h('ul', { class: 'plain tone-list' }, MK.TONES.map((t) => h('li', {}, MG.toneGlyph(t.n),
          h('div', {}, h('b', { text: `${t.n}・${t.name}：${MT.TONE_TEXT[t.n].key}` }), h('div', { class: 'muted small', text: `${MT.TONE_TEXT[t.n].q}${MT.TONE_TEXT[t.n].text}` })))))),
      h('details', { class: 'more' }, h('summary', { text: '四種顏色' }),
        h('ul', { class: 'plain' }, Object.values(MT.COLOR_TEXT).map((c) => h('li', {}, h('b', { text: `${c.name}（${c.key}）：` }), h('span', { text: c.text }))))),
      h('p', { class: 'hint', text: MT.MAYA_NOTE }));
    // 外面留老師怎麼看、合盤（要選人）和合盤的老師解盤；印記、神諭、算法對照、卓爾金曆、圖騰總覽收起來
    return [selfMaster, asProcess(hero), asProcess(oracleCard), pairCard, pairMaster, asProcess(methodCard), asProcess(gridCard), asProcess(allCard)].filter(Boolean);
  }

  // ── 合盤的算法對照：同一對人用不同算法各算一次（使用者回饋：別人用瑪雅算說我們不合，這裡沒有）。
  // 哪一種落在「挑戰」就是哪一種會被講成不合；也教使用者怎麼判斷對方用的是哪一種（問對方給的圖騰）
  function methodCompareCard(MM, MT, a, b) {
    const c = MM.methodCompare(a, b);
    if (!c.rows.length) return null;
    const hard = c.rows.filter((x) => x.hard);
    const kinText = (x) => `KIN ${x.kin} ${x.title}`;
    return h('section', { class: 'card', id: 'maya-methods' },
      cardHead(h, 'compass', '算法對照：別人算的為什麼不一樣', '同一對人，用不同算法各算一次'),
      h('ul', { class: 'reasons method-list' }, c.rows.map((x) => h('li', { class: x.hard ? 'tone-bad' : 'tone-good' },
        h('div', { class: 'method-head' }, h('b', { text: x.label }), h('span', { class: `badge ${x.hard ? 'danger' : 'good'}`, text: x.mainLabel }), x.hard ? h('span', { class: 'muted small', text: '會被講成不合' }) : null),
        h('div', { class: 'small', text: `${a.name}：${kinText(x.a)}；${b.name}：${kinText(x.b)}` }),
        h('div', { class: 'muted small', text: x.note })))),
      c.composite ? h('p', { class: 'small' }, h('b', { text: '兩個 KIN 相加（民間的「關係印記」）：' }),
        h('span', { text: `${kinText(c.composite)}，關鍵字「${MT.SEAL_TEXT[c.composite.seal.n].keys.join('、')}」。這個算法查不到可靠的原始出處，參考就好。` })) : null,
      h('p', { class: 'gold', text: hard.length
        ? `會算出「不合」的是：${hard.map((x) => x.label).join('、')}。別人說你們不合，多半是用了這${hard.length > 1 ? '幾' : ''}種算法，不一定是誰算錯。`
        : '這幾種算法都沒有落在「挑戰」。別人說你們不合，可能是把「隱藏推動」「挑戰色」講成表面不合，或用了其他老師自己的規則。' }),
      h('details', { class: 'more' }, h('summary', { text: '怎麼知道對方用的是哪一種？' }),
        h('ul', { class: 'plain small' },
          h('li', { text: '問對方給你們的 KIN 號碼或圖騰，和上面對照：一樣的那一列，就是對方用的算法。' }),
          h('li', { text: '圖騰和 13 月亮曆一樣、結論卻不同：差在解讀（例如把隱藏推動講成不合）。' }),
          h('li', { text: '都對不上：可能是用了農曆生日、別的對照常數，或其他老師自己的規則。' }),
          h('li', { text: '想直接用傳統馬雅曆看全部的內容：到上面「排盤設定」把瑪雅曆算法切到「傳統馬雅曆」。' }))),
      h('p', { class: 'hint', text: '沒有哪一種算法被證明比較準；13 月亮曆是 1987 年設計的現代曆法，傳統馬雅曆是瓜地馬拉 K\'iche\' 族至今使用的日曆，兩者本來就不同。' }));
  }

  // ── 生命靈數
  async function drawNumerology(p, input, opts) {
    const [{ lifePath, grid, gridWithTalent, MEANINGS, MISSING_TEXT, MANY_TEXT }, { lifepathDetail }, { personalYearNumber, personalYearText }] = await Promise.all([import('../core/numerology.js'), import('../core/reading-texts.js'), import('../core/reading.js')]);
    const lp = lifePath(input.date);
    const talentNums = lp.talent.filter((n) => MEANINGS[n]);
    const g = grid(input.date);
    const alt = gridWithTalent(input.date);
    const year = opts.today.y;
    const py = personalYearNumber(input.date, year);
    // 流年和事業、感情的說法照今年的年紀換（看六歲的孩子不寫「感情與夥伴關係是重點」）
    const life = lifeAt(input.date.y, year);
    const pyLine = personalYearText(py, input.date.y, year);
    // 長輩的感情不寫「需要能一起玩的伴侶」（第二十四輪；事業照原句）
    const LIFEPATH_DETAIL = lifepathDetail(life);
    const LAYOUT = [3, 6, 9, 2, 5, 8, 1, 4, 7];
    // 連線疊在九宮格後面：格子 64px、間距 8px，第 i 格的中心在 (32 + 72×欄, 32 + 72×列)
    const POS = Object.fromEntries(LAYOUT.map((n, i) => [n, [32 + (i % 3) * 72, 32 + Math.floor(i / 3) * 72]]));
    const lines = svg('svg', { viewBox: '0 0 208 208', class: 'nine-lines', 'aria-hidden': 'true' },
      g.lines.map((l, i) => svg('line', { x1: POS[l.nums[0]][0], y1: POS[l.nums[0]][1], x2: POS[l.nums[2]][0], y2: POS[l.nums[2]][1], pathLength: 1, class: 'nine-line', style: { '--i': String(i) } })));
    const extraLines = alt.lines.filter((l) => !g.lines.includes(l));
    // 老師怎麼看：主命數、天賦數、連線、空缺、太多的數字、流年數合起來講（以前只有各項分開列）
    const nm = numerologyMaster({ name: p.self ? '你' : p.name, lp, grid: g, py, meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: { [py]: pyLine }, detail: LIFEPATH_DETAIL, life });
    const act = actions(p, 'numerology', '生命靈數', `${lp.label} ${lp.title}`, { title: `${p.name}的生命靈數`, big: lp.label, bigLabel: lp.title, lines: [lp.text, g.lines.length ? `連線：${g.lines.map((l) => l.name).join('、')}` : '', g.missing.length ? `空缺數：${g.missing.join('、')}` : ''].filter(Boolean) });
    return [masterOf(nm, { tail: act }), asProcess(h(
      'section',
      { class: 'card' },
      h('h2', { text: `${p.name}的生命靈數` }),
      // 圓環只放主命數（最多兩位數）：整串「32／5」在 iPhone 的字型下比圓環內徑寬，會超出去
      h('div', { class: 'score-hero' }, ringTo(h('div', { class: 'score-ring lv-mid', role: 'img', 'aria-label': `主命數 ${lp.number}` }, h('b', { text: String(lp.number) }), h('small', { text: '主命數' })), 100),
        h('div', {}, h('h3', { text: lp.title }), h('p', { class: 'muted small', text: `生日數字加總：${lp.label}` }), h('p', { text: lp.text }))),
      h('ul', { class: 'reasons' },
        // 長輩的事業標「擅長的領域」、補一句怎麼用（第二十五輪：以前七十六歲的人寫「事業：…」；和血型工具、綜合解讀同一套，age.js 的 OLD_WORK）
        h('li', { class: 'tone-info', text: life === 'old' ? `${OLD_WORK.label}：${LIFEPATH_DETAIL[lp.number].career}${OLD_WORK.so}` : `${life === 'young' ? '將來的工作' : '事業'}：${LIFEPATH_DETAIL[lp.number].career}` }),
        h('li', { class: 'tone-info', text: `${life === 'young' ? '長大後的感情' : '感情'}：${LIFEPATH_DETAIL[lp.number].love}` }),
        // 天賦數的 0 沒有 1～9 的意思（加總 10、20、30、40，1930–2025 年約一成的生日）：只列 1～9。
        // 以前拿 0 去查意思，整個生命靈數工具顯示「計算失敗」（老師解盤、九宮格本來就略過 0）
        lp.talent.length ? h('li', { class: 'tone-good', text: `天賦數 ${lp.total}（${talentNums.map((n) => `${n} ${MEANINGS[n].title}`).join('、')}）：生日加總的兩位數，代表天生帶來、比較不費力的能力。` }) : null,
        h('li', { class: 'tone-info', text: `${yearAge(year, input.date.y, ' 年')}的流年數是 ${py}：${pyLine}` })),
      h('h3', { text: '九宮格' }),
      playWhenVisible(h('div', { class: 'nine-wrap' }, lines,
        h('div', { class: 'nine-grid', role: 'img', 'aria-label': `九宮格：有 ${LAYOUT.filter((n) => g.counts[n]).join('、')}；空缺 ${g.missing.join('、') || '沒有'}` },
          LAYOUT.map((n) => h('div', { class: `nine-cell${g.counts[n] ? ' on' : ''}${g.counts[n] >= 3 ? ' many' : ''}` }, h('b', { text: String(n) }), g.counts[n] > 1 ? h('small', { text: `×${g.counts[n]}` }) : null))))),
      h('p', { class: 'muted small center', text: '圈起來的是生日出現的數字；金線是完整的連線（三個數字都有）。' }),
      g.lines.length
        ? h('ul', { class: 'reasons' }, g.lines.map((l) => h('li', { class: 'tone-good' }, h('b', { text: `${l.nums.join('-')} ${l.name}：` }), h('span', { text: l.text }))))
        : h('p', { text: '沒有完整的連線：特質比較分散、不偏向某一種，彈性大，也比較需要自己找方向。' }),
      g.missing.length ? [h('h3', { text: `空缺數：${g.missing.join('、')}` }), h('ul', { class: 'reasons' }, g.missing.map((n) => h('li', { class: 'tone-info' }, h('b', { text: `缺 ${n}：` }), h('span', { text: MISSING_TEXT[n] }))))] : h('p', { text: '1 到 9 都有：沒有空缺數，各方面的特質都具備。' }),
      g.many.length ? h('ul', { class: 'reasons' }, g.many.map((n) => h('li', { class: 'tone-bad' }, h('b', { text: `${n} 出現 ${g.counts[n]} 次：` }), h('span', { text: MANY_TEXT[n] })))) : null,
      lp.talent.length
        ? h('details', { class: 'more' },
          h('summary', { text: '另一派：天賦數、生命數也圈進去' }),
          h('p', { text: `有些老師會把天賦數 ${talentNums.join('、')} 和生命數 ${lp.number} 也圈進九宮格。這樣算的話：${extraLines.length ? `多了${extraLines.map((l) => l.name).join('、')}` : '連線沒有變多'}；空缺數${alt.missing.length ? `剩 ${alt.missing.join('、')}` : '全部補齊'}。` }),
          h('p', { class: 'hint', text: '兩種圈法各有老師採用，沒有定論；App 以只圈生日數字為主，這裡列出來對照。' }))
        : null,
      h('p', { class: 'hint', text: '以西元生日計算；連線名稱為台灣常見說法，各派略有不同。解說為本 App 撰寫，僅供參考。' }),
    ))];
  }

  // ── 袁天罡稱骨
  async function drawChenggu(p, input, opts) {
    if (!input.time) return noTimeCard('稱骨需要出生時間（時辰）。請到「我的」補上時間，或先看 13 個時辰各是多重。');
    const [{ buildBazi, baziClock }, { solarToLunar }, { chengGu, patternOf, bandOf, percentileOf, formatWeight }, { CHENGGU_PLAIN }] = await Promise.all([import('../core/bazi.js'), import('../core/calendar.js'), import('../core/chenggu.js'), import('../core/reading-texts.js')]);
    const clk = baziClock(input, { solarTime: opts.solarTime });
    if (!clk.ok) return warnCard(clk.error, true);
    const b = buildBazi(input, opts);
    const lunar = solarToLunar(clk.clock);
    const yearGz = b.pillars[0].gan + b.pillars[0].zhi;
    const r = chengGu({ yearGanZhi: yearGz, lunarMonth: lunar.month, lunarDay: lunar.day, hour: clk.clock.h });
    if (!r.ok) return warnCard(r.error);
    const pat = patternOf(r.total);
    const band = bandOf(r.total);
    const pct = percentileOf(r.total);
    // 骨重怎麼來：年、月、日、時各一段，長度照重量
    const parts = [['年', `${yearGz}年`, r.parts.year], ['月', `農曆${lunar.monthName}`, r.parts.month], ['日', lunar.dayName, r.parts.day], ['時', `${r.shichen}時`, r.parts.hour]];
    const STAGE = { 苦: ['辛苦', 'lv-poor'], 平: ['平穩', 'lv-flat'], 順: ['順利', 'lv-high'] };
    return h(
      'section',
      { class: 'card' },
      h('h2', { text: `${p.name}的稱骨` }),
      h('div', { class: 'cg-hero' },
        h('b', { class: 'cg-weight', text: r.text }),
        h('span', { class: 'badge', text: `骨重${band.name}` }),
        h('span', { class: 'muted note', text: pct <= 0 ? '幾乎是最輕的組合' : pct >= 99 ? '幾乎是最重的組合' : `所有年月日時的組合裡，比你輕的約占 ${pct}%` })),
      h('div', { class: 'cg-bar', role: 'img', 'aria-label': `骨重的組成：${parts.map(([k, , q]) => `${k} ${formatWeight(q)}`).join('、')}` },
        parts.map(([k, , q], i) => h('span', { class: `cg-seg s${i}`, style: { flexGrow: String(q) } }, h('b', { text: k }), h('small', { text: formatWeight(q) })))),
      h('p', { class: 'muted small', text: `${parts.map(([k, label, q]) => `${k}（${label}）${formatWeight(q)}`).join('、')}，合計 ${r.text}。` }),
      h('blockquote', { class: 'poem', text: r.poem }),
      CHENGGU_PLAIN[r.total] ? h('p', {}, h('b', { text: '白話：' }), h('span', { text: CHENGGU_PLAIN[r.total] })) : null,
      pat ? [
        h('h3', { text: `人生三段：${pat.name}` }),
        h('div', { class: 'cg-stages', role: 'img', 'aria-label': `歌訣說：早年${STAGE[pat.stages[0]][0]}、中年${STAGE[pat.stages[1]][0]}、晚年${STAGE[pat.stages[2]][0]}` },
          ['早年', '中年', '晚年'].map((n, i) => h('div', { class: `cg-stage ${STAGE[pat.stages[i]][1]}` }, h('small', { text: n }), h('b', { text: STAGE[pat.stages[i]][0] })))),
        h('p', { text: pat.text }),
      ] : null,
      h('details', { class: 'more' }, h('summary', { text: `骨重「${band.name}」代表什麼、稱骨怎麼算` }),
        h('p', { text: band.text }),
        h('p', { class: 'muted small', text: '稱骨把出生的年（干支）、農曆月、農曆日、時辰各配一個重量加起來（最輕 2 兩 1 錢、最重 7 兩 1 錢），再對照袁天罡稱骨歌。人生三段是依歌訣內容整理的；骨重只是民俗，輕不等於壞、重不等於好。' })),
      h('p', { class: 'hint', text: '民俗娛樂，不代表命運。年份以立春為界、閏月以本月計、23 點後日期以當天計（各家規則不同，結果可能和其他網站不一樣）。' }),
      actions(p, 'chenggu', '稱骨', `${r.text}：${r.poem}`, { title: `${p.name}的稱骨`, big: r.text, bigLabel: pat ? pat.name : '', lines: [r.poem, pat ? `早年${STAGE[pat.stages[0]][0]}・中年${STAGE[pat.stages[1]][0]}・晚年${STAGE[pat.stages[2]][0]}` : ''].filter(Boolean) }),
    );
  }


  // ── 綜合解讀：星座、八字、紫微、生命靈數、瑪雅、姓名、稱骨一起看
  // 說中與不像：各系統說的個性和測驗逐句對照（固定順序，不排行；附「隨便挑也會說中多少」）
  // 測驗和命盤不一樣的地方：打開哪幾個特質記在這裡（改一題就存檔、整頁重畫，不記的話改一題就全部收起來）。
  // 只記同一個人的：換人還沿用，對方的同一項會一打開就是開的，一點反而收起來（E2E 抓到）
  const openDiff = new Set();
  let openDiffFor = null;
  function traitCheckCard(p, r, TC, QA, QE, { circular = false, quizLater = false, life = 'work' } = {}) {
    if (openDiffFor !== p.id) {
      openDiff.clear();
      openDiffFor = p.id;
    }
    // 看別人時主詞用名字（「八字說媽媽「穩重踏實」」）：寫「你」會把媽媽的個性講成看的人的
    const who = p.self ? '你' : p.name;
    const head = cardHead(h, 'sparkle', '說中與不像', `各系統說${who}的個性，和測驗逐句對照`);
    // 未滿 12 歲不叫人去做測驗：題目給國中以上的人自己作答（age.js 的 QUIZ_AGE）
    if (!p.quiz && quizLater) {
      return h('section', { class: 'card', id: 'trait-check' }, head,
        h('p', { text: `「興趣與性格測驗」的題目是給國中以上的人自己作答的；${who}滿 ${QUIZ_AGE} 歲（上國中）以後自己做了，這裡會逐句對照各系統說${who}的個性。` }));
    }
    if (!p.quiz) {
      return h('section', { class: 'card', id: 'trait-check' }, head,
        h('p', { text: `做了「興趣與性格測驗」（56 題、約 6 分鐘）之後，這裡會逐句對照各系統說${who}的個性：哪幾句和測驗一樣、哪幾句不像。` }),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: '去做測驗', onclick: () => switchTool('career', 'quiz-card') })));
    }
    // 特質名稱照年紀講（第二十二輪）：十五歲的孩子不寫「各系統說小安「有魅力、桃花多」」
    const c = TC.traitCheck(r.said, p.quiz, { circular, life });
    const unmeasured = { young: '對錢的敏感、個人魅力', old: '財運、個人魅力' }[life] || '財運、桃花';
    // 總句數連「不算」的一起數：只數其他的，加起來會對不上（例如「9 句裡…不算 4」）
    const total = c.counts.hit + c.counts.half + c.counts.miss + c.counts.na + c.counts.circ;
    const counts = (x) => `說中 ${x.hit}・一半 ${x.half}・不像 ${x.miss}${x.na ? `・測不到 ${x.na}` : ''}${x.circ ? `・不算 ${x.circ}` : ''}`;
    // 和命盤不一樣的特質：逐題看你選了什麼、可不可靠，直接改那一題（使用者要求）
    const diffs = QA.quizDiffs(r.said, p.quiz, { skip: (x) => circular && x.hour });
    const pick = (i, v, tag) => {
      openDiff.add(tag);
      focusAfter = { id: `tc-diff-${tag}`, miss: null };
      const res = QE.saveAnswer(ctx, p, i, v);
      if (!res.ok) return ctx.toast(res.error);
      ctx.toast(`第 ${i + 1} 題已改，分數重算好了`);
    };
    const item = (a) => QE.diffItem(a, {
      open: openDiff.has(a.tag), onPick: pick, verdictLabel: TC.VERDICT[a.verdict].label,
      onToggle: (tag, open) => (open ? openDiff.add(tag) : openDiff.delete(tag)),
    });
    return h('section', { class: 'card', id: 'trait-check' }, head,
      h('p', { text: `${total} 句裡：${counts(c.counts)}。` }),
      h('p', { class: 'small', text: `對照：13 個特質裡測驗量得到 ${c.base.testable} 個，有 ${c.base.hits} 個和${who}相符——隨便挑一個特質，也有大約 ${c.base.pct}% 會說中。一個系統的說中比例沒有明顯高過這個數字，就和隨便猜差不多。` }),
      circular ? h('p', { class: 'hint', text: '出生時間是用測驗推的：上升星座、紫微命宮就是照測驗挑出來的，本來就會像，標「不算」。' }) : null,
      h('div', { id: 'tc-diff' },
        h('h3', { text: '測驗和命盤不一樣的地方' }),
        h('p', { class: 'small', text: '點開一項：看測驗是看哪幾題、選了什麼，是答得模稜兩可、前後矛盾，還是真的不像。覺得哪一題答錯了，直接改，分數馬上重算。' }),
        diffs.miss.length ? diffs.miss.map(item) : h('p', { class: 'muted small', text: '沒有「不像」的特質：命盤說的和測驗沒有衝突。' }),
        diffs.half.length ? h('details', { class: 'more', id: 'tc-half' }, h('summary', { text: `一半一半的（${diffs.half.length} 項）` }), diffs.half.map(item)) : null),
      c.systems.map((sys) => h('div', { class: 'tc-sys' },
        h('h3', {}, sys.system, ' ', h('span', { class: 'muted small', text: counts(sys.counts) })),
        h('ul', { class: 'reasons' }, sys.items.flatMap((it) => it.tags.map((t) => h('li', { class: TC.VERDICT[t.verdict].tone },
          h('b', { text: `${it.source}說${who}「${t.label}」：` }), h('span', { text: TC.VERDICT[t.verdict].label }), h('span', { class: 'muted small', text: `（${t.detail}）` }))))))),
      h('details', { class: 'more' }, h('summary', { text: '怎麼比的、能說明什麼' }),
        h('p', { class: 'small', text: `每個特質對到測驗量得到的面向（例如「有主見、能帶頭」看企業型和外向性），換成「越高越像」的分數平均：60 以上說中、40 以下不像、中間一半一半。${unmeasured}、獨立自主這類測驗量不到，標「測不到」。對照方式是本 App 整理的。` }),
        h('p', { class: 'small', text: '用法：說中的建議可以多參考，不像的就當提醒、不用硬套。系統照固定順序列、不排名次：描述本來就模糊，比的句子越多，總有一個系統剛好說中很多，一個人的結果分不出是準還是運氣。上升星座、紫微命宮要有出生時間才會列進來；時辰如果是用測驗推的，這兩項標「不算」。' })),
      h('p', { class: 'muted small', text: `測驗日期：${p.quiz.at || '（沒有紀錄）'}。` }));
  }

  async function drawReading(p, input, opts) {
    const [prof, TC, SY, QA, QE, { basisText }] = await Promise.all([loadProfile(ctx, p, input, opts, { mayaTime: mayaTwinTime(p, input) }), import('../core/trait-check.js'), import('../core/synthesis.js'),
      import('../core/quiz-audit.js'), import('./quiz-edit.js'), import('../core/sources.js')]);
    const r = prof.reading;
    const { missing, edgeNote } = prof;
    const who = p.self ? '你' : p.name;
    // 時辰是用測驗推出來的：上升、紫微命宮照測驗挑的，不能再拿來和測驗互相證明
    const circular = !!(input.timeGuess && input.timeGuess.by.includes('quiz'));
    const age = ageToday(input.date, opts.today);
    const quizLater = Number.isInteger(age) && age < QUIZ_AGE;
    // 老師解盤：只採用兩個以上系統一致的說法；有測驗就用測驗當裁判（使用者回饋「綜合解讀只是各別加起來」）
    // schools：紫微、瑪雅照設定排的派別（loadProfile 用同一組設定），「依據與限制」的流派照它寫
    const schools = { ziwei: opts.ziweiSchool === 'zhongzhou' ? 'ziwei-zhongzhou' : 'ziwei-default', maya: opts.mayaCount === 'traditional' ? 'maya-traditional' : 'maya-dreamspell' };
    const syn = SY.synthesize(r, { quiz: p.quiz || null, name: who, year: opts.today.y, circular, birthYear: input.date.y, schools });
    const areas = r.areas.map((a) => h(
      'details',
      { class: 'area' },
      h('summary', { text: a.title }),
      h('div', { class: 'area-body' },
        a.summary ? h('p', { class: 'gold', text: a.summary }) : null,
        a.points.map((pt) => h('div', { class: 'point' }, h('span', { class: `sys sys-${pt.system}`, text: pt.system }), h('span', { text: pt.text }))),
        // 今年只是一年：要看哪幾年要注意、哪幾年順，直接跳到人生時間軸
        a.id === 'year' ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: '看未來 10 年的人生時間軸', onclick: () => switchTool('liunian') })) : null,
        a.id === 'career' ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: '看工作與未來方向（含新興產業）', onclick: () => switchTool('career') })) : null),
    ));
    const master = masterCard({
      title: `${p.name}的老師解盤`,
      sub: `${syn.systems.length} 家合參，只取兩家以上同斷的`,
      badge: syn.badge,
      lead: edgeNote ? [h('p', { class: 'warn', text: edgeNote })] : [],
      verdict: syn.verdict,
      closing: syn.closing,
      points: syn.points,
      why: syn.why,
      whyTitle: '今年只有一家提到的事',
      remedies: syn.remedies,
      remedyTitle: '要注意的地方',
      boosts: syn.boosts,
      basis: basisText(syn.basis),
      // 缺資料會讓結論少幾個系統：放在三行結論下面、「看完整解讀」外面，不能跟著收起來
      notice: missing.length ? [
        // 只缺一項時一行講得完（以前「補上這些資料，…：血型（選填）。」折成兩行，卡片多半屏）
        h('p', { class: 'warn', text: `補上${missing.join('、')}，參與的系統會更多。` }),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'btn small', text: '到「我的」補資料', onclick: () => ctx.go('me') }),
          !input.time ? hoursBtn() : null),
      ] : [],
      extra: [
        syn.notes.map((t) => h('p', { class: 'hint', text: t })),
        syn.conflicts.length ? [h('h3', { text: '說法不一致的地方' }), h('ul', { class: 'reasons syn-conflicts' }, syn.conflicts.map((t) => h('li', { class: 'tone-info', text: t }))),
          // 測驗那一段收在「看推算過程」裡：scrollToSection 會先打開外層的摺疊再捲（直接 scrollIntoView 在收起來時點了沒反應）
          p.quiz ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small ghost', text: '看測驗哪幾題不一樣', onclick: () => scrollToSection('tc-diff') })) : null] : null,
        syn.singles.length ? h('details', { class: 'more', id: 'syn-singles' }, h('summary', { text: `只有一家提到的（${syn.singles.length} 項，沒寫進結論）` }),
          h('ul', { class: 'plain small' }, syn.singles.map((x) => h('li', {}, h('b', { text: `${x.label}：` }), h('span', { text: x.text }))))) : null,
        !p.quiz ? h('div', { class: 'actions' }, h('span', { class: 'muted note', text: `做了興趣與性格測驗${quizLater ? `（${QUIZ_AGE} 歲以後本人作答）` : ''}，這裡會用測驗當裁判：命盤說${who}有、測驗說不像的，不寫成${who}的特質。` }),
          quizLater ? null : h('button', { type: 'button', class: 'btn small ghost', text: '去做測驗', onclick: () => switchTool('career', 'quiz-card') })) : null,
        h('details', { class: 'more', id: 'syn-how' }, h('summary', { text: '老師解盤怎麼整合的' }),
          h('ul', { class: 'plain small' },
            h('li', { text: `參與的系統：${syn.systems.join('、')}。每個系統依${who}的盤面說${p.self ? '你' : ''}有哪些特質、今年哪些事順、哪些要小心。` }),
            h('li', { text: '兩家以上同斷的才寫進結論；只有一家說的放在「只有一家提到的」。血型性格是流行文化，算半家。' }),
            h('li', { text: `做了測驗的話，測驗當裁判：命盤說${who}有、測驗說不像的特質不寫成${who}的特質，列在「說法不一致」。` }),
            h('li', { text: '方向相反的說法（求穩和求變、理性和感性）照實講，不硬湊成一句。各系統的對照方式是本 App 整理的，命理僅供參考。' }))),
      ],
      combos: [
        // 說明只列專題名：財運的細項三行結論已經說了「細節看人生專題」，括號那串在手機上多折一行
        { label: '人生專題', why: '財運、感情、貴人、置產、考試、健康', go: ['destiny', { tool: 'topics' }] },
        // 看孩子：工作頁講的是將來的方向和現在先練什麼，不講薪水、準備度（syn.young 和斷語的「將來宜做」同一個判斷）；
        // 看六十歲以上的長輩：斷語講平常做的事，這裡不叫長輩去看薪水和準備度
        { label: '工作與未來方向', why: syn.young ? '將來可以做的工作、現在先練什麼' : syn.old ? '擅長的領域、想找點事做時參考' : '具體的職業、薪水和準備度', go: ['destiny', { tool: 'career' }] },
        { label: '人生時間軸', why: '未來 10 年哪幾年順、哪幾年要守', go: ['destiny', { tool: 'liunian' }] },
      ],
      // 圖卡就是這份老師解盤：存檔、圖卡放這張卡底下（以前在收起來的「各系統怎麼說」裡）
      // 存紀錄用 summary：斷語不接今年（三行結論已經列了），紀錄裡沒有三行結論，要把今年留著
      tail: actions(p, 'reading', '綜合解讀', syn.summary, { title: `${p.name}的老師解盤`, subtitle: `${syn.systems.length} 個系統合起來看`, lines: syn.posterLines }),
      onGo: (view, o) => (view === 'destiny' && o && o.tool ? switchTool(o.tool) : ctx.go(view, o)),
    });
    // 外面只留老師解盤；說中與不像、各系統原文、多胞胎怎麼看是依據，收起來
    const cards = [
      master,
      asProcess(traitCheckCard(p, r, TC, QA, QE, { circular, quizLater, life: lifeAt(input.date.y, opts.today.y) })),
      asProcess(h('section', { class: 'card', id: 'reading-systems' }, cardHead(h, 'star', '各系統怎麼說（原始資料）', '老師解盤的依據：點開看每個系統的原文'), areas,
        h('p', { class: 'hint', text: '解讀文字由本 App 撰寫，命理與星座僅供參考；健康相關請以醫師意見為準。' }))),
    ];
    if (r.twins) {
      cards.push(asProcess(h('section', { class: 'card' }, cardHead(h, 'twins', '多胞胎怎麼看', `第 ${p.birthOrder} 個出生`), h('ul', { class: 'reasons' }, r.twins.lines.map((t) => h('li', { class: 'tone-info', text: t }))))));
    }
    return cards;
  }

  // ── 姓名分析（熊崎式五格＋三才＋81 數理＋唸法＋與八字搭配）
  async function drawName(p, input, opts) {
    const [NM, B] = await Promise.all([import('../core/name.js'), import('../core/bazi.js')]);
    // 暱稱像「媽媽」不是本名；看起來像 2～4 字中文姓名才拿來預填
    const looksLikeName = /^\p{Script=Han}{2,4}$/u.test(p.name) && !/^(媽媽|爸爸|阿公|阿嬤|哥哥|姊姊|姐姐|弟弟|妹妹|老公|老婆|寶貝|兒子|女兒)$/.test(p.name);
    const nameInput = h('input', { type: 'text', maxlength: 6, value: p.fullName || (looksLikeName ? p.name : ''), 'aria-label': '姓名（含姓氏）', placeholder: '例如：王小明' });
    const surSel = h('select', { 'aria-label': '姓氏字數' }, h('option', { value: '0', text: '姓氏：自動判斷' }), h('option', { value: '1', text: '單姓（1 個字）' }), h('option', { value: '2', text: '複姓／雙姓（2 個字）' }));
    const out = h('div', {});
    // 五格、三才、唸法的卡放在輸入卡外面（12/8 介面盤點：包在輸入卡裡面，一張 4.3 屏、「跳到」也看不到）；分數留在輸入卡。
    // 外層要有 id：design-qa 只往上找 4 層組量測代號，沒有 id 時這裡的「名詞白話」和輸入卡的會組成同一個代號
    const results = h('div', { id: 'name-results' });
    const overrides = {};
    const bz = B.buildBazi(input, opts);
    const bazi = bz.ok ? bz : null;
    let data;
    try {
      data = await NM.loadNameData();
    } catch {
      return warnCard('康熙筆畫資料載入失敗，請確認網路後重新開啟 App。');
    }
    const analyze = () => {
      const r = NM.analyzeName(nameInput.value, data, { surnameLength: Number(surSel.value), bazi, overrides });
      if (!r.ok) {
        fill(out, h('p', { class: 'warn', text: r.error }), r.hint ? h('p', { class: 'hint', text: r.hint }) : null, r.needStrokes ? h('div', {}, r.needStrokes.map((ch) => {
          const box = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, 'aria-label': `「${ch}」的康熙筆畫`, placeholder: `「${ch}」幾畫`, onchange: (e) => { const n = parseInt(e.target.value, 10); if (n > 0) overrides[ch] = n; } });
          return h('div', { class: 'field' }, h('span', { class: 'field-label', text: `「${ch}」的康熙筆畫` }), box);
        }), h('button', { type: 'button', class: 'btn small', text: '用這些筆畫分析', onclick: analyze })) : null);
        fill(results);
        return;
      }
      const [score, ...rest] = nameResult(p, r);
      fill(out, ...reveal([score]));
      // 五格白話、三才、唸法是推算過程：每次分析重做一個摺疊（標題清單跟著這次的名字），開關照這次打開 App 記住的
      fill(results, ...reveal([processFold(rest, { key: 'name', name: p.name })]));
    };
    const card = h(
      'section',
      { class: 'card feature' },
      cardHead(h, 'pen', '姓名分析', '康熙筆畫・五格・三才・81 數理・唸法'),
      h('div', { class: 'row2' }, h('div', { class: 'field' }, h('span', { class: 'field-label', text: '姓名' }), nameInput), h('div', { class: 'field' }, h('span', { class: 'field-label', text: '姓氏' }), surSel)),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary', text: '分析', onclick: analyze }),
        h('button', {
          type: 'button',
          class: 'btn',
          text: '設為本名',
          onclick: () => {
            const v = nameInput.value.trim();
            if (!/^\p{Script=Han}{2,6}$/u.test(v)) return ctx.toast('本名請輸入 2～6 個中文字');
            const saved = ctx.savePerson({ ...p, fullName: v });
            ctx.toast(saved.ok ? '已存成本名（只在這支手機），綜合解讀會一起分析' : saved.error);
          },
        })),
      h('p', { class: 'hint', text: '多胞胎、同生日的人，命盤可能一樣，但名字一定不同，姓名學是最能區分的一項。' }),
      out,
    );
    if (nameInput.value) analyze();

    // ── 比較表：綜合分、人格、總格、三才（分數不含八字，不同名字可以直接比；分數最高的標 ★）
    const showFull = (name) => {
      nameInput.value = name;
      surSel.value = '0';
      analyze();
      scrollToEl(card);
    };
    const cmpTable = (items, { baziCol = false } = {}) => {
      const best = Math.max(...items.filter((x) => x.r.ok).map((x) => x.r.score));
      return h('div', { class: 'table-wrap' }, h('table', { class: 'compare name-cmp' },
        h('thead', {}, h('tr', {}, ['名字', '綜合分', '人格', '總格', '三才', baziCol ? '補到喜用' : null].filter(Boolean).map((t) => h('th', { scope: 'col', text: t })))),
        h('tbody', {}, items.map(({ label, name, r, tools }) => h('tr', { class: r.ok && r.score === best && items.length > 1 ? 'best' : '' },
          h('th', { scope: 'row' }, h('div', { text: name }), label ? h('div', { class: 'muted fine', text: label }) : null, tools ? h('div', { class: 'cmp-tools' }, tools) : null),
          ...(r.ok
            ? [
              h('td', { text: `${r.score}${r.score === best && items.length > 1 ? ' ★' : ''}` }),
              h('td', { text: `${r.grids.人格.value}・${r.grids.人格.gradeText}` }),
              h('td', { text: `${r.grids.總格.value}・${r.grids.總格.gradeText}` }),
              h('td', { text: `${r.sancai.elements}・${r.sancai.gradeText}` }),
              baziCol ? h('td', { text: r.bazi && r.bazi.helps.length ? r.bazi.helps.join('、') : '沒有' }) : null,
            ]
            : [h('td', { colspan: baziCol ? 5 : 4, class: 'muted small', text: '有罕用字查不到筆畫：按「看完整分析」補筆畫' })]))))));
    };

    // ── 藝名、筆名：存在這個人底下，和本名並排比較
    const alts = p.altNames || [];
    const kindSel = h('select', { 'aria-label': '名字種類' }, ALT_NAME_KINDS.map((k) => h('option', { value: k, text: k })));
    const altInput = h('input', { type: 'text', maxlength: 6, 'aria-label': '藝名或筆名', placeholder: '例如：王明星' });
    const saveAlts = (list, msg) => {
      const saved = ctx.savePerson({ ...p, altNames: list });
      ctx.toast(saved.ok ? msg : saved.error || '儲存失敗');
    };
    const altItems = [
      ...(p.fullName ? [{ label: '本名', name: p.fullName, r: NM.analyzeName(p.fullName, data, { bazi }), tools: [h('button', { type: 'button', class: 'link', text: '看完整分析', onclick: () => showFull(p.fullName) })] }] : []),
      ...alts.map((a) => ({
        label: a.kind,
        name: a.name,
        r: NM.analyzeName(a.name, data, { bazi }),
        tools: [
          h('button', { type: 'button', class: 'link', text: '看完整分析', onclick: () => showFull(a.name) }),
          h('button', { type: 'button', class: 'link', text: '移除', 'aria-label': `移除${a.kind}「${a.name}」`, onclick: () => saveAlts(alts.filter((x) => x.name !== a.name), `已移除${a.kind}「${a.name}」`) }),
        ],
      })),
    ];
    const altCard = h('section', { class: 'card' },
      cardHead(h, 'pen', '藝名、筆名', '和本名並排比較，存在這支手機'),
      alts.length ? cmpTable(altItems) : h('p', { class: 'muted', text: p.fullName ? '還沒有加藝名或筆名。加了會和本名並排比較。' : '還沒有加藝名或筆名；在上面設好本名，就能一起比較。' }),
      alts.length < 3
        ? [
          h('div', { class: 'row2' }, h('div', { class: 'field' }, h('span', { class: 'field-label', text: '種類' }), kindSel), h('div', { class: 'field' }, h('span', { class: 'field-label', text: '名字' }), altInput)),
          h('div', { class: 'actions' }, h('button', {
            type: 'button',
            class: 'btn',
            text: '加入比較',
            onclick: () => {
              const v = altInput.value.trim();
              if (!/^\p{Script=Han}{2,6}$/u.test(v)) return ctx.toast('請輸入 2～6 個中文字');
              if (v === p.fullName || alts.some((a) => a.name === v)) return ctx.toast('這個名字已經在表上了');
              saveAlts([...alts, { kind: kindSel.value, name: v }], `已加入${kindSel.value}「${v}」（只在這支手機）`);
            },
          })),
        ]
        : h('p', { class: 'hint', text: '最多 3 個；要換的話先移除一個。' }),
      h('p', { class: 'hint', text: '常被叫的名字（藝名、筆名、大家平常叫的名字）姓名學一樣可以看，分數高低參考就好。' }),
    );

    // ── 匿名試算：幫朋友看、取名時比較候選名字；不存、不進紀錄
    const trialBox = h('div', { 'aria-live': 'polite' });
    const trialInput = h('input', { type: 'text', maxlength: 6, 'aria-label': '要試算的名字', placeholder: '例如：林小雨', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') addTrial(); } });
    const baziId = nextId('trial-bazi');
    function paintTrial() {
      const items = trial.names.map((n) => ({
        name: n,
        r: NM.analyzeName(n, data, { bazi: trial.bazi ? bazi : null }),
        tools: [
          h('button', { type: 'button', class: 'link', text: '看完整分析', onclick: () => showFull(n) }),
          h('button', { type: 'button', class: 'link', text: '移除', 'aria-label': `移除「${n}」`, onclick: () => { trial.names = trial.names.filter((x) => x !== n); paintTrial(); } }),
        ],
      }));
      fill(trialBox, items.length ? cmpTable(items, { baziCol: trial.bazi && !!bazi }) : h('p', { class: 'muted', text: '還沒有加名字。一次可以比 6 個。' }));
    }
    function addTrial() {
      const v = trialInput.value.trim();
      if (!/^\p{Script=Han}{2,6}$/u.test(v)) return ctx.toast('請輸入 2～6 個中文字');
      if (trial.names.includes(v)) return ctx.toast('這個名字已經在表上了');
      if (trial.names.length >= 6) return ctx.toast('一次最多比 6 個，先移除一個');
      trial.names = [...trial.names, v];
      trialInput.value = '';
      paintTrial();
    }
    paintTrial();
    const trialCard = h('section', { class: 'card' },
      cardHead(h, 'pen', '匿名試算', '不儲存：幫朋友看、比較候選名字'),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '名字（含姓氏）' }), trialInput),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '加入比較', onclick: addTrial })),
      bazi ? h('label', { class: 'check', for: baziId }, h('input', { type: 'checkbox', id: baziId, checked: trial.bazi, onchange: (e) => { trial.bazi = e.target.checked; paintTrial(); } }), h('span', { text: `配合${p.name}的八字，看名字補不補得到喜用五行（取名時用）` })) : null,
      trialBox,
      h('p', { class: 'hint', text: '這裡的名字不會存檔、不會進紀錄，重新開啟 App 就清掉；分數不含八字，可以直接比較。' }),
    );
    return [card, results, altCard, trialCard];
  }

  function nameResult(p, r) {
    const chars = order(r.surname.concat(r.given).map((c) => h('div', { class: 'name-char' }, h('div', { class: 'zy', text: c.zhuyin || '—' }), h('div', { class: 'hz', text: c.char }), h('div', { class: 'st', text: `${c.strokes} 畫` }))));
    const gridOrder = ['天格', '人格', '地格', '外格', '總格'];
    const ring = ringTo(h('div', { class: `score-ring ${r.score >= 80 ? 'lv-high' : r.score >= 65 ? 'lv-mid' : 'lv-low'}` }, h('b', { text: String(r.score) }), h('small', { text: '綜合' })), r.score);
    const gridCards = h('div', { class: 'grids' }, gridOrder.map((k) => h('div', { class: `grid-cell ${r.grids[k].grade}` }, h('div', { class: 'gv', text: String(r.grids[k].value) }), h('div', { class: 'gl', text: k }), h('div', { class: 'gl', text: `${r.grids[k].element}・${r.grids[k].gradeText}` }))));
    const gridDetails = h('ul', { class: 'plain' }, gridOrder.map((k) => {
      const g = r.grids[k];
      return h('li', {}, h('b', { text: `${k} ${g.value}${g.n81 !== g.value ? `（${g.n81}）` : ''}・${g.title}・${g.gradeText}` }), h('div', { class: 'muted small', text: `${g.scope}。${g.note}` }), h('div', { text: g.text }), g.disputed ? h('div', { class: 'muted small', text: '這個數各家書籍的吉凶說法不一，參考就好。' }) : null);
    }));
    // 外面只留分數和白話的三行；五格的數字格子和格名移到「五格白話」（收在看推算過程裡）
    return [
      h('div', { class: 'name-score' },
        h('div', { class: 'name-chars' }, chars),
        r.manual && r.manual.length ? h('p', { class: 'muted small', text: `「${r.manual.join('、')}」是手動填的筆畫（手動筆畫），分數照填的筆畫算，沒有和康熙筆畫資料核對。` }) : null,
        h('div', { class: 'score-hero' }, ring, h('ul', { class: 'reasons' }, r.plain.slice(0, 4).map((t) => h('li', { class: 'tone-info', text: t })))),
        // 存檔、圖卡留在外面的分數區：五格、三才、唸法收進摺疊後，以前要打開才存得了
        actions(p, 'name', `姓名分析（${r.fullName}）`, `人格${r.grids.人格.value}${r.grids.人格.gradeText}、總格${r.grids.總格.value}${r.grids.總格.gradeText}、三才${r.sancai.elements}${r.sancai.gradeText}`, { title: `${r.fullName}・姓名分析`, big: String(r.score), bigScore: r.score, bigLabel: '綜合分', lines: r.plain.slice(0, 4) })),
      h('section', { class: 'card' }, cardHead(h, 'book', '五格白話', '人格最重要，天格由姓氏決定、不計分'), gridCards, gridDetails),
      h('section', { class: 'card' },
        cardHead(h, 'compass', `三才「${r.sancai.elements}」・${r.sancai.gradeText}`, '天格、人格、地格的五行生剋'),
        h('p', { text: r.sancai.summary }),
        h('ul', { class: 'reasons' }, r.sancai.lines.map((t) => h('li', { class: 'tone-info', text: t }))),
        h('p', { class: 'hint', text: '三才依五行生剋推算，和部分書上的固定表會有出入（例如有的派別把「木剋土」當成「樹種在土裡」的好搭配）。' })),
      h('section', { class: 'card' },
        cardHead(h, 'star', '唸法與音律', r.phonetics.ok ? `平仄：${r.phonetics.pattern}` : ''),
        h('ul', { class: 'reasons' }, (r.phonetics.ok ? r.phonetics.notes : [r.phonetics.text]).map((t) => h('li', { class: 'tone-info', text: t }))),
        r.bazi ? h('h3', { text: '和八字五行的搭配' }) : null,
        r.bazi ? h('ul', { class: 'reasons' }, r.bazi.lines.map((t) => h('li', { class: 'tone-info', text: t }))) : null,
        r.bazi ? h('p', { class: 'hint', text: '喜用五行依日主強弱判斷（扶抑法），怎麼算的在「開運佈置」有完整說明。' }) : null,
        h('details', { class: 'more' }, h('summary', { text: '計算規則' }), h('ul', { class: 'plain small' },
          h('li', { text: '台灣最常見的熊崎式：筆畫用康熙字典筆畫（部首還原本字：氵4、扌4、忄4、艹6、阝左 8 右 7、王字旁 5）。' }),
          h('li', { text: '國字數字一～十以數值計（「四」算 4 畫）。罕用字查不到時可以手動輸入筆畫。' }),
          h('li', { text: '天格＝單姓＋1（複姓兩字相加）；人格＝姓末字＋名首字；地格＝單名＋1（複名相加）；總格＝全部相加；外格＝天格＋地格－人格。' }),
          h('li', { text: '超過 81 減 80；五行看個位數：1、2 木，3、4 火，5、6 土，7、8 金，9、0 水。' }),
          h('li', { text: '筆畫資料由 Unicode Unihan 換算；約 1% 的字各家筆畫不同（多為異體字）。' })))),
    ];
  }

  ctx.onProfile(render);
  render();
  return {
    // 其他分頁可以直接跳到某個工具的某一段（例如今日的「財位與開運擺設」、老師解盤的「搭配看」）
    open(o) {
      if (o && o.tool && TOOLS.some((t) => t.id === o.tool)) openTool(o);
    },
  };
}
