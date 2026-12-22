// 文案稽核的術語規則：卡片上有沒有用白話解釋過某個術語（哪些字算術語由 js/core/glossary.js 的 termsIn 決定）。
import { ALIAS } from '../js/core/glossary.js';

/**
 * 這張卡有沒有解釋過這個術語：名詞白話裡的「術語：…」、括號接白話「食傷（才華、表達）」、
 * 或「代表／就是／指的是／也就是」這種下定義的寫法。「財星是你的喜用」這種「是」不算定義。
 */
export function hasGloss(text, term) {
  const forms = [term, ...Object.entries(ALIAS).filter(([, v]) => v === term).map(([k]) => k), ALIAS[term]].filter(Boolean);
  return forms.some((t) => {
    const e = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[\\s。；])${e}：`).test(text)
      || new RegExp(`${e}（[^）]{2,40}）`).test(text)
      || new RegExp(`${e}(代表|就是|指的是|的意思是|，也就是|＝)`).test(text);
  });
}

// ── 老師口吻（2026-12-12 使用者：「所有老師說的事情，我要像真的算命老師還有命理老師說的口吻一樣，要專業還有明確簡單」）
// 規範在 docs/specs/teacher-voice.md。單元測試（tests/helpers/copy-lint.js 的 lintMaster）和文案稽核（scripts/copy-audit.mjs
// 的 E 類）共用這一份：只在一邊擋，另一邊就會漏（單元測試摸不到畫面組的字，稽核摸不到沒被範例人物觸發的分支）。
// 「系統」只擋「各系統、兩個系統」這種講算法來源的用法：職業名稱「資訊系統」「網路與系統」是正常的字。
// 2026-12-13 口吻範本（真實算命錄音）裡老師當面講、App 不能學的：醫療飲食主張、投資擇時、生男生女、絕對斷言、
// 貶低職業或人、替別人的婚姻貼標籤、暗示花錢化解。規範在 teacher-voice.md 的「不能學的」。
// 「不一定」可以（講可能性有條件）；「一定要…」是老師的命令句（口吻範本要的），只擋「一定會、一定是」這種講結果的定論。
// 胎元的「受孕的月份」是命盤欄位、不在老師卡，所以只擋講受孕時間的寫法
export const VOICE_BANNED = { id: 'banned', label: '不能學的話題（醫療飲食、投資擇時、生男生女、絕對斷言、貶低、婚姻標籤、花錢化解）', re: /豬油|飽和脂肪|排便|便秘|排毒|血糖震盪|崩盤|生男|生女|一子之命|求子|受孕的?時間|(?<!不)一定(?:會|是|能|可以|有|結婚|發財|成功)|注定|沒尊嚴|沒有尊嚴|媽寶|普通而已|剋夫|剋妻|雙夫|法事|來找我|找老師處理/ };

export const VOICE_RULES = [
  { id: 'hedge', label: '猜測語（老師直接斷，不說也許）', re: /或許|也許|大概|似乎|好像|說不定|某種程度|傾向於|應該會|比較容易|(?<!不)可能/ },
  { id: 'app', label: 'App 腔（講程式怎麼算，不像老師在講）', re: /(?:[各多幾個兩三四五六七一每單其他這那哪][個種]?|\d ?個)系統|分數|算出來|算出的|依命盤|加減分|加總|這張卡|下面的|看下面|上面的|本 ?App/ },
  { id: 'explain', label: '解說算法（改成直接講命理依據）', re: /看每一年|每一年的干支|有沒有碰到|有沒有進/ },
  { id: 'opener', label: '套版開場（「老師看你的…：」改成直接下斷語）', re: /^老師看[^：。]{0,12}：/ },
  VOICE_BANNED,
];

/** 一段老師的話違反哪些口吻規則（空陣列＝合格）；hit 是踩到的字，方便改 */
export function voiceProblems(text) {
  const t = String(text || '');
  const out = [];
  for (const r of VOICE_RULES) {
    const m = t.match(r.re);
    if (m) out.push({ id: r.id, label: r.label, hit: m[0] });
  }
  return out;
}

// ── 看得到的結論不用術語（2026-12-13 使用者：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看，
// 平時我要的是老師說的結果」）。老師卡的斷語、每一點的結論和「怎麼做」、「老師說」的白話敘述，是不打開任何摺疊就看得到的字，
// 只能用一般人聽得懂的講法；術語（忌神、身強、日支、相位、化忌…）留在「為什麼」和「看推算過程」裡。
// 不擋的常用字：八字、五行、生肖、沖、合、太歲、犯太歲、流年、大運、桃花、貴人、文昌、驛馬、正財、偏財、黃道吉日／吉時、
// 本命年、年的干支（「丙午年」）、卦名和本卦、變卦、動爻、爻辭（使用者自己貼的解卦範例就是這樣講，是結果的一部分）。
// 「日、時、月」的干支（「辛酉日」）擋：一般人只知道今年是馬年，看不懂今天是哪個干支。
export const JARGON = /日主|日干|日支|月令|身強|身弱|喜用|用神|忌神|仇神|十神|比肩|劫財|比劫|食神|傷官|食傷|財星|官殺|正官|七殺|印星|正印|偏印|梟神|藏干|納音|伏吟|反吟|天剋地沖|歲運並臨|羊刃|飛刃|劫煞|災煞|魁罡|華蓋|孤辰|寡宿|調候|流日|流月|化祿|化權|化科|化忌|大限|小限|三方四正|斗君|擎羊|陀羅|祿存|地空|地劫|相位|合相|三分相|四分相|對分相|六分相|行運|本命(?!年)|上升點|天頂|回歸盤|守護星|黃道(?!吉[日時])|黑道|值神|值星|二十八宿|彭祖|胎神|歲破|月破|四離|四絕|三娘煞|互卦|錯卦|綜卦|世爻|應爻|六親|原神|飛神|伏神|旬空|空亡|暗動|進神|退神|體卦|用卦|卦氣|玄空|飛星|山星|向星|旺山旺向|上山下水|[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥][日時月]/g;

/** 一段看得到的結論裡的術語（不重複，照出現順序）；空陣列＝合格 */
export function jargonIn(text) {
  return [...new Set([...String(text || '').matchAll(JARGON)].map((m) => m[0]))];
}

/**
 * 年份後面有沒有括號歲數（「2030（42 歲）」、「2030–2039（42–51 歲）」、「2030 年（42 歲）」）。
 * 只看出生年到出生年 + 110 之間的四位數：別的數字（金額、職業代碼）不管；「2026 年 12 月」這種講月份的不要求。
 * @returns {string[]} 沒有括號歲數的年份
 */
export function yearsWithoutAge(text, birthYear) {
  if (!Number.isInteger(birthYear)) return [];
  const t = String(text || '');
  const out = [];
  const re = /(?<![\d.\-/])(1[89]\d\d|2[01]\d\d)(?![\d.\-/])/g;
  let m;
  while ((m = re.exec(t))) {
    const y = Number(m[1]);
    if (y < birthYear || y > birthYear + 110) continue;
    const after = t.slice(m.index + 4, m.index + 24);
    const before = t.slice(Math.max(0, m.index - 1), m.index);
    if (/^\s?年?（\d+ 歲）/.test(after)) continue;
    if (/^–(1[89]|2[01])\d\d（\d+–\d+ 歲）/.test(after)) continue; // 區間的開頭
    if (before === '–' && /^（\d+–\d+ 歲）/.test(after)) continue; // 區間的結尾
    if (/^\s?年\s?\d{1,2}\s?月/.test(after)) continue; // 講某個月
    out.push(m[1]);
  }
  return out;
}

/**
 * 兩句看得到的字逐字重講了哪一段（最長的共同片段；空字串＝沒有重講）。
 * 12/13 截圖：老師叮嚀「虛歲 34–43 歲這 10 年走順運」緊接在三行結論「現在這十年（虛歲 34–43 歲）是順的十年」下面，同一段運連講兩次。
 * 只比字：空白、標點不算；「」裡的是名稱（工作名、特質、本錢），叮嚀點名「先拚「AI 工程師」」是有意的，不算重講。
 * 數字照算：同一個年份和歲數連著出現，就是在講同一段時間。
 */
export const RESTATE_MIN = 6;
export function restated(a, b) {
  const norm = (s) => String(s || '').replace(/「[^」]*」/g, '').replace(/[\s，。、；：！？「」『』（）()—–…·｜,.;:!?'"“”]/g, '');
  const A = norm(a);
  const B = norm(b);
  let best = '';
  const run = new Array(B.length + 1).fill(0);
  for (let i = 1; i <= A.length; i += 1) {
    let prev = 0;
    for (let j = 1; j <= B.length; j += 1) {
      const keep = run[j];
      run[j] = A[i - 1] === B[j - 1] ? prev + 1 : 0;
      if (run[j] > best.length) best = A.slice(i - run[j], i);
      prev = keep;
    }
  }
  return best.length >= RESTATE_MIN ? best : '';
}

/**
 * 叮嚀換句話重報看得到的年份好壞（逐字比對抓不到的那種）：叮嚀的同一個子句裡，有斷語或三行結論已經寫出的年份
 * （「今年」算今年），又下了一次好壞的判斷。回傳那個子句；空字串＝沒有。
 * 12/13 截圖：財運斷語「2026（36 歲）財運最旺」、三行結論「財運旺：2026（36 歲）…」，叮嚀又說「今年財運就旺」——
 * 同一年的好壞連看三遍，只是換了講法；綜合解讀的三行結論「2026 年（41 歲）好壞參半」，叮嚀又從「今年好壞參半」講起。
 * 叮嚀可以拿看得到的年份當做法的時間點（「今年健康檢查先排好」「2032 年前把健康檢查排好」），不能再判一次那一年。
 * 看不到的年份照樣可以講（「2028 年（38 歲）起要開始守」是新的話）。
 * @param year 畫面上的「今年」是哪一年；不給時，叮嚀的「今年」只和看得到的「今年」比
 */
export const YEAR_JUDGE = /旺|順|平穩|參半|適合|好年|緣分[就才]到/;
export function restatedYear(close, visible, year = null) {
  const now = year ? String(year) : '今年';
  const yearsIn = (s) => {
    const out = new Set(String(s || '').match(/(?<!\d)(?:19|20)\d{2}(?!\d)/g) || []);
    if (/今年/.test(s)) out.add(now);
    return out;
  };
  const seen = yearsIn(visible);
  for (const clause of String(close || '').split(/[，。：；！？]/)) {
    if (YEAR_JUDGE.test(clause) && [...yearsIn(clause)].some((y) => seen.has(y))) return clause.trim();
  }
  return '';
}

/**
 * 結論和理由方向相反（V2 第 6 輪 6H：白話和專業要一致）：標成好的重點，理由裡要小心的比幫得上的多；標成壞的反過來。回傳哪裡相反，空字串＝沒有。
 * 2026-12-22 抓到：感情專題寫「緣分自然，感情能順順發展」，理由是「感情容易帶來壓力；相處要多磨合；變動多」；人際專題寫「人際是你的資源」，
 * 三個宮有兩個要小心。只數命盤看好壞的固定講法，不猜一般的字：拿單元測試排出的三萬多點量過，抓到的都是真的寫反
 */
const WHY_GOOD = /的助力|能幫|幫得上|吉星多|福氣|喜用|整體順|較順|越順|平順|貴人的星|助力多|走順運|不沖|不刑|(?<!沒)有財庫(?!（[^）]*），但)|有祿/g;
const WHY_BAD = /帶來壓力|多磨合|變動多|煞星多|多一分耐心|有化忌|容易牽掛|忌神|阻力較多|壓力較大|壓力大|常遇阻礙|把錢分走|容易起伏|去得快|超出預期|進出都大|不會自己留下來/g;
export function crossed(tone, because) {
  const count = (re) => (String(because || '').match(re) || []).length;
  const [good, bad] = [count(WHY_GOOD), count(WHY_BAD)];
  if (tone === 'good' && bad > good) return `標成好的，理由裡要小心的比較多（${good} 比 ${bad}）`;
  return tone === 'bad' && good > bad ? `標成壞的，理由裡幫得上的比較多（${good} 比 ${bad}）` : '';
}

/**
 * 同一句話不能混用兩派（V2 第 6 輪 6H）：同一件事兩派算法不同，寫在同一句裡讀起來像同一個來源。
 * 明講是在比較的可以（「兩派並列」「在扶抑法裡是要少碰的」）。文昌兩版的規則見 .claude/rules/wenchang.md。回傳混了哪兩派，空字串＝沒有
 */
const SCHOOL_PAIRS = [['紫微通行版和中州派', /中州派/, /通行版|全書|飛星派/], ['瑪雅的 13 月亮曆和傳統曆', /13 月亮曆/, /傳統(?:瑪雅|馬雅)?曆/], ['坊間文昌和《三命通會》', /坊間/, /三命通會/],
  ['白虎的黃道和年煞', /黃道|黑道/, /年煞|歲神/], ['扶抑和調候', /扶抑/, /調候/], ['八宅和飛星', /八宅/, /飛星/]];
const COMPARING = /兩派|兩種|另一|不同|並列|相反|對照|分開|法裡/;
export function mixedSchools(text) {
  for (const s of String(text || '').split(/(?<=[。；])/)) {
    const hit = COMPARING.test(s) ? null : SCHOOL_PAIRS.find(([, a, b]) => a.test(s) && b.test(s));
    if (hit) return `${hit[0]}寫在同一句：${s}`;
  }
  return '';
}

/**
 * 看得到的字（斷語、結論、叮嚀）寫到的年份和系統，同一張卡的重點或「為什麼」裡要找得到（V2 第 6 輪 6H：不編造、不引用沒有的推算）。
 * 「2028–2037」這種一段的只看起頭那一年：依據常寫「2028 年交運」。今年不算：整張卡講的就是今年。
 * 命盤上有沒有那一顆星、那一年是不是正財年，由 scripts/chart-facts.mjs 核對；這裡只管「講了卻沒有依據」。
 */
const SYSTEM_BASIS = [['八字', /八字|日主|干支|五行|大運|流年/], ['紫微', /紫微|[命財遷福父田官僕疾子夫兄].{1,2}宮/], ['占星', /占星|星盤|太陽|月亮|上升/], ['星盤', /占星|星盤|太陽|月亮|上升/],
  ['生命靈數', /生命靈數|主命數|流年數/], ['瑪雅', /瑪雅|印記/], ['血型', /血型/], ['姓名學', /姓名|五格/], ['稱骨', /稱骨|骨重/]];
export function ungrounded(first, second, year = null) {
  const found = new Set();
  for (const m of String(second).matchAll(/(?<!\d)(20\d\d)(?:[–-](20\d\d))?(?!\d)/g)) for (let y = Number(m[1]); y <= Number(m[2] || m[1]); y += 1) found.add(y);
  const out = [];
  for (const m of String(first).matchAll(/(?<![\d–-])(20\d\d)(?!\d)/g)) if (Number(m[1]) !== year && !found.has(Number(m[1]))) out.push(m[1]);
  // 「一輩子的事看八字」是指路（請到別的工具看），不是照八字下的結論
  const said = String(first).replace(/的事看(?:八字|紫微|占星)/g, '');
  for (const [name, re] of SYSTEM_BASIS) if (said.includes(name) && !re.test(second)) out.push(name);
  return [...new Set(out)];
}
