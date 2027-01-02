// 綜合解讀：把星座、八字、紫微、生命靈數、瑪雅（銀河印記與瑪雅密碼）、姓名、稱骨、血型放在同一張桌上看。
//
// 做法：
// 1. 每個系統依你的盤面給出「特質標籤」（例：太陽獅子座 → 有主見、有創意；日主丙火 → 有主見、有創意）。
// 2. 統計標籤：兩個以上系統都提到的特質，就是「共同點」，可信度比單一系統高。
// 3. 依個性、事業、財運、感情、健康、人際、今年七個面向，列出每個系統的看法與依據，最後用共同點寫一句總結。
//    看孩子、六十歲以上的長輩時（age.js 的 lifeAt），各面向的第一行、大運、流年和長輩的財運句照年紀講，判斷照算（2026-12-18 第十五輪）。
// 4. 多胞胎：說明哪些系統算出來一樣、哪些會不同，並套用紫微「借宮」的傳統看法（兩派都列出）。
// 5. 另外整理成結構化的訊號（signals）：老師解盤（synthesis.js）用它挑「好幾個系統都指向同一件事」的結論，不用再拆文字。
// 全部在手機上計算；解讀文字由本 App 撰寫，僅供參考。

import { SIGNS, signAspect, mainSunSign } from './zodiac.js';
import { addDays } from './date.js';
import { signParts, since, overlap, wholeYear, partLabel, partsLabel } from './year-parts.js';
import { backedByMain } from './system-roles.js';
import { MEANINGS, lifePath } from './numerology.js';
import { SHISHEN_TEXT, liunian, WUXING, yongShen, ganzhiTone, liChunYear, yearGanZhi, wuxingExtremes, yunPending } from './bazi.js';
import { baziYear, ziweiSpan, flowAt } from './verdict-span.js';
import { toneOf } from './levels.js';
import { natalWealth, ziweiWealth } from './windfall.js';
import { geju } from './geju.js';
import { bloodFor } from './blood.js';
import { mayaKin, yearKin, kinInfo, dayRelation } from './maya-kin.js';
import { sanFang, decadalNow, decadeSanFang } from './ziwei-pattern.js';
import { GEJU_TAGS, PALACE_THEME, PILLAR_THEME, SHISHEN_YEAR, PERSONAL_YEAR_SIGNAL, synOf } from './synthesis-texts.js';
import { SEAL_TEXT, TONE_TEXT } from './maya-texts.js';
import { roleOf } from './master-texts.js';
import { ROLE_PEOPLE, CROWDED_PEOPLE, say } from './people-texts.js';
import { lifeAt, liunianWords, NATAL_WEALTH_OLD, withTot, isKid } from './age.js';
import { shishenTextOf } from './lifeline-texts.js';
import { CHENGGU_PLAIN, DAYMASTER, LIFEPATH_DETAIL, MAYA_KEYWORD_TEXT, MOON_SIGN_TEXT, SEAL_TAGS, SHISHEN_GROUPS, shishenGroupText, SIGN_DETAIL, TAGS, tagLabel, tagStress, wuxingHealth, ZIWEI_STARS, zwStar, starKeywords, onDomain, RISING_TEXT, mutagenIn, signLove, lifepathDetail, numberTexts } from './reading-texts.js';

const signName = (i) => SIGNS[i].name;
const swapWords = (text, pairs) => pairs.reduce((t, [from, to]) => t.split(from).join(to), text);

export const PALACE_SEQ = ['命宮', '兄弟', '夫妻', '子女', '財帛', '疾厄', '遷移', '僕役', '官祿', '田宅', '福德', '父母'];

/** 星盤上某顆星的星座（沒有出生時間、當天又換座時回傳 null） */
function bodySign(natal, key) {
  if (!natal) return null;
  if (natal.mode === 'timed') return natal.positions[key].sign;
  const signs = natal.ranges?.[key]?.signs;
  return signs && signs.length === 1 ? signs[0] : null;
}

/** 某個整宮的星座（第 n 宮）；沒有上升就回傳 null */
function houseSign(natal, n) {
  if (!natal || natal.rising === undefined || natal.rising === null) return null;
  return (natal.rising + n - 1) % 12;
}

/** 八字裡哪一組十神最多（天干算 1、藏干算 0.5，日主不算） */
export function dominantShishen(bazi) {
  const score = Object.fromEntries(Object.keys(SHISHEN_GROUPS).map((g) => [g, 0]));
  const groupOf = (ss) => Object.entries(SHISHEN_GROUPS).find(([, v]) => v.members.includes(ss))?.[0];
  for (const p of bazi.pillars.filter(Boolean)) {
    if (p.label !== '日柱') {
      const g = groupOf(p.shishen);
      if (g) score[g] += 1;
    }
    for (const h of p.hidden) {
      const g = groupOf(h.shishen);
      if (g) score[g] += 0.5;
    }
  }
  const [group, value] = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return { group, value, score };
}

/** 紫微：某宮的主星（沒有主星時借對宮，傳統作法） */
function palaceStars(ziwei, name) {
  const idx = ziwei.palaces.findIndex((p) => p.name === name);
  const p = ziwei.palaces[idx];
  if (p.major.length) return { palace: p, stars: p.major, borrowed: false };
  const opposite = ziwei.palaces.find((q) => q.index === (p.index + 6) % 12);
  return { palace: p, stars: opposite.major, borrowed: true, from: opposite.name };
}

/**
 * 某一宮的主星一句話。field 是 ZIWEI_STARS 的專屬文案欄位（命宮 ming、官祿 career、夫妻 love、財帛 wealth）；
 * 其他宮沒有專屬文案，改說「星的特質表現在這一宮管的事上」，不再套命宮的個性。
 * life：這一宮管的人照年紀換字（onDomain：看孩子的交友宮不寫「部屬」），星的白話也照年紀講（zwStar、starKeywords）
 */
const starLine = (ziwei, palaceName, field = null, life = 'work') => {
  const { stars, borrowed, from } = palaceStars(ziwei, palaceName);
  if (!stars.length) return null;
  const head = `${palaceName}${borrowed ? '（無主星，借對宮）' : ''}有${stars.map((s) => s.name + (s.mutagen ? `（${s.mutagen}）` : '')).join('、')}`;
  const body = field
    ? stars.map((s) => zwStar(s.name, field, life)).filter(Boolean).join('')
    : `${stars.map((s) => starKeywords(s.name, life)).filter(Boolean).join('，')}，這些特質會表現在${onDomain(palaceName, life)}。`;
  // 借對宮的星：四化留在它真正所在的對宮
  const mut = stars.filter((s) => s.mutagen).map((s) => mutagenIn(s.mutagen, borrowed ? from : palaceName, life)).join('');
  return `${head}：${body}${mut ? ` ${mut}` : ''}`;
};

/** 多胞胎的紫微借宮：老二以兄弟宮（或遷移宮）當命宮，宮名依序輪轉 */
export function rotateZiwei(ziwei, shift) {
  if (!ziwei || !ziwei.ok || !shift) return ziwei;
  return {
    ...ziwei,
    twinShift: shift,
    palaces: ziwei.palaces.map((p) => {
      const pos = PALACE_SEQ.indexOf(p.name);
      return { ...p, originalName: p.name, name: PALACE_SEQ[(pos - shift + 12) % 12] };
    }),
  };
}

/** 多胞胎說明：哪些一樣、哪些不同、這個 App 怎麼區分 */
export function twinsInfo({ birthOrder, natal = null, hasTime = false, method = 'sibling' }) {
  if (!birthOrder || birthOrder < 1) return null;
  const lines = [
    '同一天出生的多胞胎：八字、生命靈數、稱骨、瑪雅銀河印記通常完全一樣（八字、稱骨除非出生時間跨過時辰，例如一個 12:50、一個 13:05）。',
    '真正會不一樣的：①上升星座與宮位（上升星座平均每 2 小時換一個，差幾分鐘也可能不同）；②姓名，每個人的姓名學都不同；③紫微斗數的傳統借宮看法；④瑪雅密碼（另一套算法）會把出生的時與分加進去計算。',
    '個性與人生也大量受環境與選擇影響，同卵雙胞胎也會長成不同的人，命盤只是其中一個角度。',
  ];
  if (birthOrder >= 2) {
    const shift = method === 'travel' ? (birthOrder === 2 ? 6 : birthOrder - 1) : birthOrder - 1;
    const from = PALACE_SEQ[shift % 12];
    lines.push(`你是第 ${birthOrder} 個出生：紫微斗數依「${method === 'travel' && birthOrder === 2 ? '老二用遷移宮' : '弟妹依序用兄弟宮'}」的看法，以原本的「${from}」當命宮來參考（另一派看法可在命盤設定切換；兩派沒有定論）。`);
  } else {
    lines.push('你是第 1 個出生：紫微斗數用原本的命盤。');
  }
  if (!hasTime) lines.push('目前沒有填出生時間：上升星座、宮位、紫微都無法區分，建議補上出生證明上的時間（精確到分）。');
  else if (natal && natal.angles) lines.push(`你的上升點在${signName(natal.rising)} ${(natal.angles.ASC % 30).toFixed(1)}°；接近 0° 或 30° 時，晚幾分鐘出生的手足可能就換到隔壁星座。`);
  return { lines, shift: birthOrder >= 2 ? (method === 'travel' && birthOrder === 2 ? 6 : birthOrder - 1) : 0 };
}

export const PERSONAL_YEAR = {
  1: '新循環的開始：適合立新目標、換跑道、主動出擊。', 2: '合作與耐心的一年：感情與夥伴關係是重點，別急。', 3: '表達與社交的一年：多曝光、多創作，人緣好。',
  4: '打基礎的一年：踏實工作、整理財務與健康，辛苦但有回報。', 5: '變動的一年：搬家、轉職、旅行機會多，保持彈性。', 6: '家庭與責任的一年：家人、伴侶與承諾是主題。',
  7: '沉澱學習的一年：適合進修、研究、獨處思考，不宜衝動。', 8: '收成與財務的一年：努力容易換成實際成果，也是升遷加薪的機會。', 9: '整理與告別的一年：結束不適合的人事物，為下個循環騰出空間。',
};

/**
 * 流年數的說法照那一年的年紀換（age.js 的 lifeAt：未滿 18 歲、六十歲以上）：幾號、好壞不變，只換講法。
 * 以前看六歲的小寶（虛構）寫「合作與耐心的一年：感情與夥伴關係是重點」、八十幾歲的人寫「也是升遷加薪的機會」（2026-12-16）。
 * 生命靈數工具、綜合解讀的原始資料、人生時間軸、交叉分析共用，同一個人同一年在各處講法一樣。
 */
const PERSONAL_YEAR_LIFE = withTot({
  tot: {
    1: '新循環的開始：適合認識新環境、學新東西。', 2: '合作與耐心的一年：和家人、玩伴的相處是重點，別急。',
    3: '表達與社交的一年：多陪著說話、唱歌、塗鴉，人緣好。', 4: '打基礎的一年：作息和習慣慢慢養穩，辛苦但有回報。',
    5: '變動的一年：新環境、出遊的機會多，作息盡量照舊。', 6: '家庭與責任的一年：家人的陪伴是主題。',
    7: '沉澱學習的一年：愛看、愛想，多念故事，不急著教。', 8: '收成的一年：練過的慢慢都會了，做到就誇。',
    9: '整理與告別的一年：收掉用不到的東西、慢慢改掉舊習慣，為下個階段騰出空間。',
  },
  young: {
    1: '新循環的開始：適合立新目標、學新東西、主動嘗試。', 2: '合作與耐心的一年：和同學、朋友的相處是重點，別急。',
    3: '表達與社交的一年：多上台、多創作，人緣好。', 4: '打基礎的一年：功課和基本功踏實練、作息顧好，辛苦但有回報。',
    5: '變動的一年：新環境、新活動、出遊的機會多，保持彈性。', 6: '家庭與責任的一年：家人和答應的事是主題。',
    7: '沉澱學習的一年：適合多讀書、多觀察、自己想一想，不宜衝動。', 8: '收成的一年：努力容易換成看得到的成果，比賽、檢定都是機會。',
    9: '整理與告別的一年：整理用不到的東西、告別舊習慣，為下個階段騰出空間。',
  },
  old: {
    1: '新循環的開始：適合立新目標、學新東西、主動出擊。', 4: '打基礎的一年：生活踏實過、整理財務與健康，辛苦但有回報。',
    5: '變動的一年：搬家、旅行、新活動的機會多，保持彈性。', 8: '收成與財務的一年：累積的成果容易收進來，該辦的事今年辦好。',
  },
});
/** 今年木星、土星走到你的太陽哪裡的說法；學齡前（未滿 6 歲）講照顧的人怎麼安排，其他年紀共用一套 */
const PLANET_YEAR = {
  work: {
    jupiter: '機會與貴人比較多，適合擴展。', jupiterNone: '好運要自己去創造，別只等機會。',
    saturnStrong: '責任變重、考驗變多，也是成長最紮實的時候，穩紮穩打最重要。', saturn: '責任與考驗變多，穩紮穩打最重要。',
    saturnEasy: '壓力可控，適合長期規劃、累積實力。', saturnNone: '影響不大，照自己的節奏走。',
  },
  tot: {
    jupiter: '幫手多、機會多，適合帶出去認識新東西。', jupiterNone: '沒有特別的助力，照平常的安排就好。',
    saturnStrong: '規矩變多、考驗變多，作息顧好最重要。', saturn: '容易累、容易鬧，行程排鬆一點。',
    saturnEasy: '日子安穩，適合把習慣養起來。', saturnNone: '影響不大，照平常的步調走。',
  },
};

/** 某一年的流年數說法；沒有出生年時照大人版 */
export function personalYearText(py, birthYear, year) {
  const byAge = PERSONAL_YEAR_LIFE[lifeAt(birthYear, year)];
  return (byAge && byAge[py]) || PERSONAL_YEAR[py];
}

export function personalYearNumber(birth, year) {
  let n = [birth.m, birth.d, year].join('').split('').reduce((a, c) => a + Number(c), 0);
  while (n > 9) n = String(n).split('').reduce((a, c) => a + Number(c), 0);
  return n;
}

/**
 * @param {{natal?:object, bazi?:object, ziwei?:object, birth:{y,m,d}, maya?:object, name?:object, chenggu?:object,
 *          today:{y,m,d}, gender?:string, birthOrder?:number, twinMethod?:'sibling'|'travel', bloodType?:string}} input
 */
export function buildReading({ natal = null, bazi = null, ziwei = null, birth, maya = null, name = null, chenggu = null, today, gender = null, birthOrder = 0, twinMethod = 'sibling', bloodType = '', mayaCount = 'dreamspell' }) {
  // 主命數和生命靈數工具、名詞白話同一套（numerology.js lifePath：加到剩一位數，不保留 11、22、33）；
  // 以前這裡自己重算一次，改算法時兩邊會分開
  const lp = lifePath(birth).number;
  const twins = twinsInfo({ birthOrder, natal, hasTime: !!(natal && natal.mode === 'timed'), method: twinMethod });
  // 瑪雅曆銀河印記只看日期，生日一定有，所以直接在這裡算（瑪雅密碼要看多胞胎時分，由呼叫的地方傳進來）
  const kin = mayaKin(birth, mayaCount);
  const zw = ziwei && ziwei.ok ? (twins && twins.shift ? rotateZiwei(ziwei, twins.shift) : ziwei) : null;
  // 看孩子、長輩時的講法：年紀和老師解盤（synthesis.js）、人際區同一條線，用今年幾歲。以前看六歲的小寶（虛構）寫
  // 「適合的方向：業務、公關…」「正財型：…長期理財最適合你」，八十一歲的阿嬤寫「主要還是靠正職與累積」「升遷」（第十五輪）。
  // 解惑選這個人時，命盤那一段引的就是各面向的第一行和前幾點。各系統逐條的「適合…的工作」不換：講的是長大以後、這一型的人。
  // 特質名稱也照年紀（tagLabel，第二十二輪），所以在收集特質之前就要知道年紀
  const life = lifeAt(birth.y, today.y);
  const AGE = synOf(life);

  // ── 1. 收集特質標籤（said：每個系統說了哪些特質，「說中與不像」拿來和測驗逐句對照）
  const votes = {};
  const said = [];
  // hour：這句跟著出生時辰變（上升星座、紫微命宮）。時辰是用測驗推出來的話，這些說法本來就會像測驗，不能拿來當證據
  const vote = (system, tags, source, hour = false) => {
    said.push({ system, source, tags, ...(hour ? { hour: true } : {}) });
    for (const t of tags) (votes[t] ||= []).push(source);
  };
  // 沒有出生時間、又生在太陽換星座那天：取那天佔比較久的一座，和運勢、配對同一個取法（zodiac.js 的 mainSunSign）。
  // 直接拿 natal.sun.sign 是凌晨零點那一座：上午就換座的人，配對寫射手座、這裡寫天蠍座（V2 第 6 輪 6H 逐句核對抓到）
  const sun = mainSunSign(natal);
  if (sun !== null) vote('占星', SIGN_DETAIL[sun].tags, `占星：太陽${signName(sun)}`);
  if (natal && natal.rising !== undefined && natal.rising !== null) vote('占星', SIGN_DETAIL[natal.rising].tags, `占星：上升${signName(natal.rising)}`, true);
  let dom = null;
  if (bazi && bazi.ok) {
    vote('八字', DAYMASTER[bazi.dayMaster.gan].tags, `八字：日主${bazi.dayMaster.gan}${bazi.dayMaster.wx}`);
    dom = dominantShishen(bazi);
    if (dom.value >= 1.5) vote('八字', SHISHEN_GROUPS[dom.group].tags, `八字：${dom.group}較多`);
  }
  if (zw) {
    // 命宮沒有主星借對宮的星：依據寫「命宮借對宮天機」，不寫成命宮自己有（第二十七輪；命盤上命宮是空的）
    const { stars, borrowed } = palaceStars(zw, '命宮');
    for (const s of stars) if (ZIWEI_STARS[s.name]) vote('紫微', ZIWEI_STARS[s.name].tags, `紫微：命宮${borrowed ? '借對宮' : ''}${s.name}`, true);
  }
  vote('生命靈數', LIFEPATH_DETAIL[lp].tags, `生命靈數 ${lp}`);
  if (kin) vote('瑪雅', SEAL_TAGS[kin.seal.n], `瑪雅：銀河印記${kin.title}`);
  // 血型的句子照年紀講（bloodFor：長輩的感情不寫「會主動追」）
  const blood = bloodFor(bloodType, life);
  if (blood) vote('血型', blood.tags, `血型 ${bloodType} 型（流行文化）`);
  // 算「幾個系統」而不是「幾句話」：同一個系統的兩句（例如太陽和上升都說有主見）只算一個系統，不能說成好幾個系統一致。
  // 血型是流行文化、只算半家（第二十八輪，和綜合解讀、我需要的人同一條）：count、systems 不算血型，blood 記血型有沒有也這樣說，
  // 主要看的系統（八字、紫微、占星）有說的先列，再看 weight（血型加 0.5）；和「最明顯的特質」同一個排法（synthesis.js）。以前血型和一個系統說到同一點就算「兩個系統一致」，寫進個性區、人生專題（240 位虛構的人裡 144 位有這種項目）
  const ranked = Object.entries(votes).map(([tag, sources]) => {
    const all = [...new Set(said.filter((x) => x.tags.includes(tag)).map((x) => x.system))];
    const systems = all.filter((s) => s !== '血型');
    const blood = systems.length < all.length;
    return { tag, label: tagLabel(tag, life), count: systems.length, weight: systems.length + (blood ? 0.5 : 0), systems, blood, sources };
  }).sort((a, b) => backedByMain('natal', b.systems) - backedByMain('natal', a.systems) || b.weight - a.weight);
  const consensus = ranked.filter((t) => t.count >= 2).slice(0, 3);
  const top = consensus.length ? consensus : ranked.slice(0, 2);

  const areas = [];
  const add = (id, title, summary, points) => areas.push({ id, title, summary, points: points.filter((p) => p && p.text) });

  // ── 2. 個性
  const moon = natal ? bodySign(natal, 'Moon') : null;
  add('personality', '個性', consensus.length
    ? `好幾個系統都說你「${consensus.map((t) => t.label).join('」「')}」（每一項至少兩個系統一致），這是你最明顯、最值得參考的特質。`
    : `各系統看法較分散，比較明顯的是「${top.map((t) => t.label).join('」「')}」。`, [
    sun !== null && { system: '占星', text: `太陽${signName(sun)}：${SIGN_DETAIL[sun].personality}。` },
    moon !== null && { system: '占星', text: `月亮${signName(moon)}（內在情緒）：${MOON_SIGN_TEXT[moon]}` },
    natal && natal.rising !== undefined && natal.rising !== null && { system: '占星', text: `上升${signName(natal.rising)}（給人的第一印象）：${RISING_TEXT[natal.rising]}。` },
    bazi && bazi.ok && { system: '八字', text: DAYMASTER[bazi.dayMaster.gan].text },
    dom && { system: '八字', text: shishenGroupText(dom.group, life) },
    bazi && bazi.ok && { system: '八字', text: wuxingBalance(bazi) },
    // 命宮講的是現在的個性，照年紀講（第二十一輪：十五歲的小安寫「欲望也強，懂得享受」）；官祿、夫妻那兩行講長大以後，照原句
    zw && { system: '紫微', text: starLine(zw, '命宮', 'ming', life) },
    { system: '生命靈數', text: `生命靈數 ${lp}（${MEANINGS[lp].title}）：${numberTexts(life, { meanings: MEANINGS }).meanings[lp].text}` },
    kin && { system: '瑪雅', text: kinLine(kin) },
    maya && { system: '瑪雅', text: mayaLine(maya) },
    name && name.ok && { system: '姓名', text: `人格 ${name.grids.人格.value}（${name.grids.人格.title}）：${name.grids.人格.text}` },
    chenggu && chenggu.ok && { system: '稱骨', text: `骨重 ${chenggu.text}。${CHENGGU_PLAIN[chenggu.total] || ''}` },
    blood && { system: '血型', text: `${bloodType} 型：${blood.personality}（流行文化說法）` },
  ]);

  // ── 3. 事業
  const mc = natal && natal.angles ? Math.floor(natal.angles.MC / 30) : null;
  const curYun = bazi && bazi.yun ? bazi.yun.list.find((d) => d.current) : null;
  const ge = bazi && bazi.ok ? geju(bazi) : null;
  const careers = top.map((t) => TAGS[t.tag].career).join('；');
  // 孩子講將來；長輩講擅長的領域、想找點事做時挑哪一類（和老師解盤的工作那一點同一套）
  add('career', '事業', isKid(life) ? `${AGE.career.lead}${careers}。` : life === 'old' ? `${AGE.career.lead}${careers}。${AGE.career.so}` : `適合的方向：${careers}。`, [
    sun !== null && { system: '占星', text: `太陽${signName(sun)}：${SIGN_DETAIL[sun].career}。` },
    mc !== null && { system: '占星', text: `天頂（社會角色）在${signName(mc)}：${SIGN_DETAIL[mc].career}。` },
    ge && { system: '八字', text: `格局是${ge.name}${ge.use ? `（${ge.use}）` : ''}、${ge.status}：一生的主軸在「${ge.info.core}」，適合${ge.info.work}` },
    dom && { system: '八字', text: `${dom.group}較多：${SHISHEN_GROUPS[dom.group].career}` },
    // 這十年的十神照年紀講（和人生時間軸的流年細節同一套）：八十一歲的人不寫「責任、考核與升遷相關的事變多」
    // 交運那一年的交運日之前補上換運日（V2 A4），不然年份範圍看起來已經過完
    curYun && { system: '八字', text: `目前大運 ${curYun.ganzhi}（${curYun.startYear}–${curYun.endYear}${yunPending(bazi.yun, curYun, today) ? `，${yunPending(bazi.yun, curYun, today)}` : ''}）是「${curYun.shishen}」運：${shishenTextOf(curYun.shishen, life) || SHISHEN_TEXT[curYun.shishen]}` },
    // 長輩的四化講「手上的工作與活動」（和感情區、紫微工具同一條年紀線）；星的白話是各系統的原話，照列。
    // 孩子這一區講將來的工作，照大人的原句
    zw && { system: '紫微', text: starLine(zw, '官祿', 'career', life === 'old' ? 'old' : 'work') },
    { system: '生命靈數', text: LIFEPATH_DETAIL[lp].career },
    kin && { system: '瑪雅', text: `${kin.seal.name}的天賦：${SEAL_TEXT[kin.seal.n].gift}` },
    name && name.ok && { system: '姓名', text: `總格 ${name.grids.總格.value}（${name.grids.總格.title}，${name.grids.總格.gradeText}）看中年以後的成就：${name.grids.總格.text}` },
    blood && { system: '血型', text: `${blood.work}常見適合：${blood.jobs.join('、')}。` },
  ]);

  // ── 4. 財運
  const nw = bazi && bazi.ok ? natalWealth(bazi) : null;
  const zwW = zw ? ziweiWealth(zw) : null;
  const second = houseSign(natal, 2);
  const pianLean = (nw && nw.pian >= 1.5) || (zwW && zwW.lines[0] && zwW.lines[0].includes('偏財型'));
  add('wealth', '財運（正財與偏財）', AGE ? AGE.area.wealth[pianLean ? 'pian' : 'zheng'] : pianLean
    ? '偏財有緣：除了本業，投資、副業、獎金這類機會比一般人多；記得設停損、別把全部押在運氣上。'
    : '正財型：穩定收入、專業加值與長期理財最適合你，投機的報酬率不如踏實累積。', [
    // 長輩不講正職、副業、求財（和運勢偏財的依據同一張換字表）；孩子照講，第一行已經標明是長大後的財運
    nw && { system: '八字', text: life === 'old' ? swapWords(nw.lines.join(''), NATAL_WEALTH_OLD) : nw.lines.join('') },
    zwW && { system: '紫微', text: zwW.lines.join('') },
    second !== null && { system: '占星', text: `第二宮（金錢）在${signName(second)}：賺錢方式偏向「${SIGN_DETAIL[second].field}」這一類。` },
    lp === 8 && { system: '生命靈數', text: '生命靈數 8 是和金錢最有緣的數字，懂得管理與累積。' },
    name && name.ok && name.wealthGrids.length && { system: '姓名', text: `${name.wealthGrids.join('、')}是姓名學常說的財源數。` },
  ]);

  // ── 5. 感情
  const venus = bodySign(natal, 'Venus');
  const desc = houseSign(natal, 7);
  const loves = top.map((t) => TAGS[t.tag].love).join('；');
  // 孩子：感情是長大以後的事；長輩：不假設有沒有伴、不講挑對象（「專一是功課」「選擇時多看人品」），特質照列（和老師解盤同一套）
  add('love', '感情', isKid(life) ? `${AGE.love.lead}${loves}。` : life === 'old' ? `感情裡：「${top.map((t) => t.label).join('」「')}」。${AGE.love.so}` : `在感情裡：${loves}。`, [
    // 長輩的愛的方式不寫追求、找伴侶（signLove、lifepathDetail、bloodFor；第二十四輪），第七宮講合得來的人，不講被誰吸引
    venus !== null && { system: '占星', text: `金星${signName(venus)}（愛的方式）：${signLove(venus, life)}。` },
    desc !== null && { system: '占星', text: life === 'old' ? `第七宮（伴侶）在${signName(desc)}：和「${SIGN_DETAIL[desc].personality}」的人最合得來。` : `第七宮（伴侶）在${signName(desc)}：容易被「${SIGN_DETAIL[desc].personality}」的人吸引。` },
    // 長輩的配偶星、夫妻宮的星照長輩講（第二十三輪：不寫「來得比較晚」「選擇多」「女生容易遇到強勢的另一半」）；
    // 孩子的感情是長大以後的事，照大人的原句
    bazi && bazi.ok && { system: '八字', text: spouseLine(bazi, gender, life) },
    zw && { system: '紫微', text: starLine(zw, '夫妻', 'love', life === 'old' ? 'old' : 'work') },
    { system: '生命靈數', text: lifepathDetail(life)[lp].love },
    blood && { system: '血型', text: blood.love },
  ]);

  // ── 6. 健康
  add('health', '健康', '以下是命理上的提醒，不能取代醫療；身體不舒服請看醫生。', [
    bazi && bazi.ok && { system: '八字', text: healthLine(bazi, life) },
    sun !== null && { system: '占星', text: `太陽${signName(sun)}對應的身體部位：${SIGN_DETAIL[sun].body}。` },
    // 疾厄宮的星講壓力一大時的樣子（tagStress，第二十六輪）。以前列特質名稱「（有財運、懂理財、自律負責、守規矩；…）容易反映在身體上」：
    // 分不出是幾個特質，「有財運」也不是壓力下的樣子。兩顆星有同一個特質只講一次。沒有主星時借對宮的星，
    // 和其他宮那一行（starLine）一樣標出來，不寫成疾厄宮自己有
    zw && { system: '紫微', text: (() => {
      const { stars, borrowed } = palaceStars(zw, '疾厄');
      const tags = [...new Set(stars.flatMap((s) => ZIWEI_STARS[s.name]?.tags || []))];
      return tags.length ? `疾厄宮${borrowed ? '（無主星，借對宮）' : ''}有${stars.map((s) => s.name).join('、')}：壓力一大就${tags.map((t) => tagStress(t, life)).join('、')}，累積下來容易反映在身體上，記得適度放鬆。` : null;
    })() },
    blood && { system: '血型', text: `壓力來時：${blood.stress}${blood.cope}` },
  ]);

  // ── 7. 人際與貴人
  const jup = bodySign(natal, 'Jupiter');
  add('social', '人際與貴人', AGE ? AGE.area.social : '貴人常出現在你願意主動交流、分享專業的場合。', [
    jup !== null && { system: '占星', text: `木星（幸運與貴人）在${signName(jup)}：好運和貴人常和「${SIGN_DETAIL[jup].field}」這類事一起出現。` },
    bazi && bazi.ok && { system: '八字', text: socialLine(bazi, today.y) },
    // 交友宮管的人照年紀換字，和八字那一句（socialLine）同一條年紀線：看孩子不寫「部屬」
    zw && { system: '紫微', text: starLine(zw, '僕役', null, life)?.replace('僕役', '交友（僕役）宮') },
    zw && { system: '紫微', text: starLine(zw, '遷移', null, life) },
    kin && { system: '瑪雅', text: oracleLine(kin) },
  ]);

  // ── 8. 今年（yearSignals：每個系統對今年的好壞和點名的主題，老師解盤用來找「好幾個系統都指向的事」）
  const yearPoints = [];
  const yearSignals = [];
  const signal = (system, tone, text) => {
    const sig = { system, tone, text, good: [], bad: [], focus: [], reasons: {} };
    yearSignals.push(sig);
    return sig;
  };
  // reasons：每個主題是這個系統的哪一項點名的（老師解盤寫「為什麼」用）
  const put = (sig, pol, theme, reason) => {
    if (!theme) return;
    if (!sig[pol].includes(theme)) sig[pol].push(theme);
    if (reason) sig.reasons[theme] = sig.reasons[theme] ? `${sig.reasons[theme]}、${reason}` : reason;
  };
  if (bazi && bazi.ok) {
    // 這一區的標題是「2027 年重點」，老師解盤也寫「2027 年（37 歲）…」：排月曆上的這一年的流年（第五十三輪）。
    // 原本照立春換年，1 月到立春前排的是上一年：2027-01-20 寫「2026 流年丙午是偏財年」，老師解盤把丙午的偏財、
    // 值太歲講成 2027 年的（2027 丁未對屬馬的人不犯太歲）。還沒過完的上一年流年在運勢、人生時間軸看；
    // 這一年的流年還沒開始時點明從立春起。講法照那一年的年紀（和人生時間軸的流年細節同一句）：
    // 六歲的孩子不寫「重大變動先規劃」，八十一歲的人不寫「工作與兄弟同儕」「投資理財記得設停損」；十神、沖哪一柱照算
    const lnYear = today.y;
    const lnLife = lifeAt(birth.y, lnYear);
    const words = liunianWords(lnLife);
    const [ln] = liunian(bazi, [lnYear], words);
    const lnAhead = liChunYear(today) < lnYear ? '（2 月初立春起）' : '';
    yearPoints.push({ system: '八字', text: `${ln.year} 流年 ${ln.ganzhi}${lnAhead || ' '}是你的「${ln.shishen}」年：${shishenTextOf(ln.shishen, lnLife) || ln.shishenText}` });
    if (ln.taisui.length) yearPoints.push({ system: '八字', text: `今年${ln.taisui.join('、')}：民俗上會安太歲；重點是凡事多一分謹慎，${words ? words.careful : '重大變動先規劃'}。` });
    for (const t of ln.triggers) yearPoints.push({ system: '八字', text: t.text });
    for (const r of ln.relations.slice(0, 2)) yearPoints.push({ system: '八字', text: r.text });
    // 好壞：和人生時間軸、運勢同一個算法（verdict-span.js：干支喜忌加上犯太歲、沖合）；主題：流年十神（喜忌不明顯時看十神本身）、沖到哪一柱、犯太歲
    const side = baziYear(bazi, ln);
    const moved = side.items.filter((x) => !x.wx).map((x) => x.k);
    const sig = signal('八字', toneOf(side), `流年${ln.ganzhi}是「${ln.shishen}」年${ln.tone ? `（天干${ln.tone.gan}、地支${ln.tone.zhi}）` : ''}${moved.map((k) => `、${k}`).join('')}`);
    const sy = SHISHEN_YEAR[ln.shishen];
    if (sy) {
      const gz = gzTone(ln.tone);
      const pol = gz === 'good' || gz === 'bad' ? gz : sy.nature;
      put(sig, pol, sy.theme, `${ln.ganzhi}是${ln.shishen}年`);
      // 女命的官殺、男命的財星也代表伴侶（傳統看法）
      if ((gender === '女' && ['正官', '七殺'].includes(ln.shishen)) || (gender === '男' && ['正財', '偏財'].includes(ln.shishen))) put(sig, pol, '感情', `${ln.shishen}是${gender === '女' ? '夫星' : '妻星'}`);
    }
    for (const r of ln.relations) {
      if (r.type === '六沖') put(sig, 'bad', PILLAR_THEME[r.pillar], `流年沖${r.pillar}`);
      else if (r.type === '六合') put(sig, 'good', PILLAR_THEME[r.pillar], `流年合${r.pillar}`);
    }
    const moves = yearMoves(ln);
    if (moves.length) put(sig, 'bad', '變動', moves.join('、'));
  }
  if (zw && zw.horoscope) {
    const [lu, quan, ke, ji] = zw.horoscope.yearlyMutagen || [];
    const where = (star) => zw.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.name === star))?.name;
    // 流年排的是月曆上的這一年（ziwei.js chartOf）：春節前點明從哪天起，和八字那一行一樣
    const ys = zw.horoscope.yearlyStart;
    if (lu) yearPoints.push({ system: '紫微', text: `${ys ? `農曆新年（${ys.m}/${ys.d}）起，` : ''}流年化祿（${lu}）在${where(lu) || '盤外'}、化權（${quan}）在${where(quan) || '盤外'}、化科（${ke}）在${where(ke) || '盤外'}：這些宮位代表的事今年比較順；化忌（${ji}）在${where(ji) || '盤外'}，這方面要多花心力。` });
    // 紫微每年都同時有祿和忌：進到命宮（流年的命宮或本命命宮）才算順或要守（verdict-span.js），落在別宮只點出是哪件事
    if (lu && ji) {
      const zy = ziweiSpan(zw, flowAt(zw, yearGanZhi(today.y)), { unit: '這一年', life: lifeAt(birth.y, today.y) });
      // 落在本命命宮時宮名就是「命宮」，不用再註一次；落在別宮、那一宮剛好是這一年的命宮才註明
      const at = (star, inMing) => `${where(star) || '盤外'}${inMing && where(star) !== '命宮' ? '（這一年的命宮）' : ''}`;
      const sig = signal('紫微', toneOf(zy), `流年化祿在${at(lu, zy.reading.into.lu)}、化忌在${at(ji, zy.reading.into.ji)}`);
      [['化祿', lu], ['化權', quan], ['化科', ke]].forEach(([m, st]) => put(sig, 'good', PALACE_THEME[where(st)], `流年${m}在${where(st)}`));
      put(sig, 'bad', PALACE_THEME[where(ji)], `流年化忌在${where(ji)}`);
    }
  }
  // 今年才出生的孩子：出生以前的那幾個月不算
  const newborn = birth.y === today.y;
  if (sun !== null) {
    // 木星約一年、土星約兩年半換一座：整年照換座的日子分段看（year-parts.js）。以前拿打開 App 那一天的位置說「今年」，
    // 同一年 3 月和 12 月打開會說成不同的好壞
    const [jp, sp] = ['Jupiter', 'Saturn'].map((k) => (newborn ? since(signParts(k, today.y), birth) : signParts(k, today.y)));
    // 木星合太陽是好事，土星合太陽（土星走到你的太陽星座）是傳統上最重的考驗之一，運勢計分也給負分：同一個「合」對兩顆星意思相反
    const lucky = (a) => a.tone === 'harmony' || a.tone === 'strong';
    const heavy = (a) => a.tone === 'tension' || a.tone === 'strong';
    const P = PLANET_YEAR[life] || PLANET_YEAR.work;
    const jupiterText = (a) => (lucky(a) ? P.jupiter : P.jupiterNone);
    const saturnText = (a) => (a.tone === 'strong' ? `土星走過你的太陽（約 29 年一次）：${P.saturnStrong}`
      : heavy(a) ? P.saturn : a.tone === 'harmony' ? P.saturnEasy : P.saturnNone);
    // 同一個星座只講一次：逆行會退回前一座，「5/11–10/27、12/20 起在牡羊座」合成一句
    const bySign = (parts) => [...new Set(parts.map((x) => x.sign))].map((sign) => ({ sign, a: signAspect(sun, sign), when: partsLabel(parts.filter((x) => x.sign === sign)) }));
    const say = (name, parts, textOf) => bySign(parts).map(({ sign, a, when }, i) => `${i ? '' : name}${when ? `${i ? '' : ' '}${when}` : '整年'}在${signName(sign)}，${i ? '' : '和你的太陽'}成${a.name}：${textOf(a)}`).join('');
    yearPoints.push({ system: '占星', text: `${say('木星', jp, jupiterText)}${say('土星', sp, saturnText)}` });
    const tone = wholeYear(overlap(jp, sp, (j, t) => {
      const [ja, sa] = [signAspect(sun, j.sign), signAspect(sun, t.sign)];
      return { tone: lucky(ja) && heavy(sa) ? 'mixed' : heavy(sa) ? 'bad' : lucky(ja) || sa.tone === 'harmony' ? 'good' : 'neutral' };
    }));
    // 依據：看得出好壞的那幾段各是什麼意思，不到四個月、沒算進整年好壞的也列（沒有幫忙的木星、沒有影響的土星不列）
    const why = (name, parts, word) => {
      const list = bySign(parts).map((x) => ({ ...x, w: word(x.a) })).filter((x) => x.w);
      return list.map((x, i) => `${i ? '' : name}${x.when ? `${i ? '' : ' '}${x.when}` : '整年'}${i ? '' : '和你的太陽'}成${x.a.name}（${x.w}）`).join('、');
    };
    const text = [why('木星', jp, (a) => (lucky(a) ? '有機會' : '')), why('土星', sp, (a) => (heavy(a) ? '有考驗' : a.tone === 'harmony' ? '穩定' : ''))];
    signal('占星', tone, text.filter(Boolean).join('，') || '木星、土星和你的太陽沒有明顯的相位');
  }
  const py = personalYearNumber(birth, today.y);
  yearPoints.push({ system: '生命靈數', text: `今年是你的流年數 ${py}：${personalYearText(py, birth.y, today.y)}` });
  const pys = PERSONAL_YEAR_SIGNAL[py];
  put(signal('生命靈數', pys.tone, `流年數 ${py}`), pys.tone === 'good' ? 'good' : 'focus', pys.theme, `流年數 ${py}`);
  // 流年印記從生日換：國曆這一年有兩個（生日前是上一輪的），兩個都講，哪一天打開都一樣。
  // 年底那天所在的一輪就是今年生日起的；生日是 1 月 1 日、或今年才出生，就只有這一個
  const next = yearKin(birth, { y: today.y, m: 12, d: 31 }, mayaCount);
  if (next) {
    const first = { y: today.y, m: 1, d: 1 };
    const dayBefore = addDays(next.from, -1);
    const kins = [!newborn && dayBefore.y === today.y ? { ...yearKin(birth, dayBefore, mayaCount), from: first, to: dayBefore } : null,
      { ...next, to: { y: today.y, m: 12, d: 31 } }].filter(Boolean);
    yearPoints.push({ system: '瑪雅', text: `流年印記${kins.map((k, i) => `${partLabel(k) && !i ? ' ' : ''}${partLabel(k)}是 KIN ${k.kin}「${k.title}」：關鍵字「${SEAL_TEXT[k.seal.n].keys.join('、')}」，常問自己：${TONE_TEXT[k.tone.n].q}`).join('')}` });
    if (kin) {
      const parts = kins.map((k) => {
        const rel = dayRelation(k.kin, kin.kin);
        return { from: k.from, to: k.to, tone: ['return', 'analog', 'guide', 'occult'].includes(rel) ? 'good' : rel === 'antipode' ? 'bad' : 'neutral', text: `${partLabel(k)}${partLabel(k) ? '的' : ''}流年印記${k.title}${YEAR_KIN_REL[rel]}` };
      });
      // 有一段看得出好壞就只寫那一段（另一段是「沒有直接關係」）
      const seen = parts.filter((x) => x.tone !== 'neutral');
      signal('瑪雅', wholeYear(parts), (seen.length ? seen : parts).map((x) => x.text).join('，'));
    }
  }
  add('year', `${today.y} 年重點`, yearPoints.length > 2 ? '把下面幾個系統的提醒合起來看：哪件事被提到兩次以上，就是今年最該花心思的地方。' : '', yearPoints);

  // ── 9. 結構化的訊號（老師解盤用）：事業、感情、財運、這十年
  const career = [];
  // 官祿、夫妻宮借對宮時依據一樣標出來（第二十七輪）
  const zwAt = (name) => { const r = palaceStars(zw, name); return { stars: r.stars, at: `${name}宮${r.borrowed ? '借對宮' : ''}` }; };
  if (zw) { const g = zwAt('官祿'); for (const s of g.stars) if (ZIWEI_STARS[s.name]) career.push({ system: '紫微', source: `紫微：${g.at}${s.name}`, tags: ZIWEI_STARS[s.name].tags }); }
  if (mc !== null) career.push({ system: '占星', source: `占星：天頂${signName(mc)}`, tags: SIGN_DETAIL[mc].tags });
  if (ge && GEJU_TAGS[ge.kind]) career.push({ system: '八字', source: `八字：${ge.name}`, tags: GEJU_TAGS[ge.kind] });
  const loveStyle = [];
  if (venus !== null) loveStyle.push({ system: '占星', source: `占星：金星${signName(venus)}`, tags: SIGN_DETAIL[venus].tags });
  if (zw) { const g = zwAt('夫妻'); for (const s of g.stars) if (ZIWEI_STARS[s.name]) loveStyle.push({ system: '紫微', source: `紫微：${g.at}${s.name}`, tags: ZIWEI_STARS[s.name].tags }); }
  // 緣分的多寡：八字的配偶星（沒有性別就不判斷，男女看的星不同）、紫微夫妻宮的三方四正
  const loveFate = [];
  if (bazi && bazi.ok && (gender === '男' || gender === '女')) {
    const n = spouseStars(bazi, gender);
    loveFate.push({ system: '八字', level: n === 0 ? 'low' : n >= 3 ? 'high' : 'mid', source: `${gender === '女' ? '官殺' : '財星'}${n === 0 ? '不明顯' : n >= 3 ? '很多' : '適中'}` });
  }
  if (zw) {
    const sf = sanFang(zw, zw.palaces.find((p) => p.name === '夫妻'));
    loveFate.push({ system: '紫微', level: sf.tone === 'good' ? 'high' : sf.tone === 'bad' ? 'low' : 'mid', source: `夫妻宮三方四正${sf.tone === 'good' ? '偏吉' : sf.tone === 'bad' ? '偏辛苦' : '平穩'}` });
  }
  const wealthSig = [];
  if (nw) wealthSig.push({ system: '八字', kind: nw.pian >= 1.5 ? 'pian' : nw.pian === 0 ? 'zheng' : 'some', source: nw.pian >= 1.5 ? `偏財星 ${nw.pian} 個` : nw.pian === 0 ? '沒有偏財星' : '偏財星不多' });
  if (zwW && zwW.lines[0]) {
    const kind = zwW.lines[0].includes('偏財型') ? 'pian' : zwW.lines[0].includes('正財型') ? 'zheng' : 'some';
    wealthSig.push({ system: '紫微', kind, source: `財帛宮${kind === 'pian' ? '偏財型' : kind === 'zheng' ? '正財型' : '看個人經營'}` });
  }
  const decade = [];
  if (curYun) {
    const idx = bazi.yun.list.indexOf(curYun);
    const next = bazi.yun.list[idx + 1] || null;
    // start、end：這步大運的交運日到下一步交運日（curYun.next，最後一步也有）的前一天，老師解盤「這十年」那一點的期間（V2 第 2 批）
    decade.push({ system: '八字', tone: gzTone(ganzhiTone(bazi, curYun.ganzhi)), source: `大運${curYun.ganzhi}（${curYun.startYear}–${curYun.endYear}）`, start: curYun.start, end: addDays(curYun.next, -1), next: next ? { source: `大運${next.ganzhi}`, startYear: next.startYear, start: next.start, tone: gzTone(ganzhiTone(bazi, next.ganzhi)) } : null });
  }
  // 童限（還沒走第一步大限）沒有「這十年」的大限，紫微這一家不出聲
  const zwDecade = zw ? decadalNow(zw) : null;
  if (zwDecade) {
    const sf = decadeSanFang(zw, zwDecade);
    decade.push({ system: '紫微', tone: sf.tone === 'good' ? 'good' : sf.tone === 'bad' ? 'bad' : 'neutral', source: `${zwDecade.name}大限（${zwDecade.decadal[0]}–${zwDecade.decadal[1]} 歲）` });
  }
  const signals = { year: yearSignals, career, loveStyle, loveFate, wealth: wealthSig, decade };

  return { traits: top, ranked, said, areas, twins, lifePathNumber: lp, signals };
}

/** 干支喜忌 → 好壞：有喜有忌是好壞參半，喜加平算好、忌加平算要小心 */
export function gzTone(t) {
  if (!t) return 'neutral';
  const parts = [t.gan, t.zhi];
  const good = parts.includes('喜');
  const bad = parts.includes('忌');
  return good && bad ? 'mixed' : good ? 'good' : bad ? 'bad' : 'neutral';
}

/** 這一年的變動：犯太歲、伏吟、天剋地沖、沖大運（歲運並臨只提醒，不算） */
const yearMoves = (ln) => [...ln.taisui, ...ln.triggers.filter((t) => t.type !== '歲運並臨').map((t) => t.type)];

/** 流年印記落在你五大神諭的哪個位置（老師解盤的依據文字） */
export const YEAR_KIN_REL = {
  return: '是你的主印記（銀河生日年）', seal: '和你同圖騰', analog: '是你的支持位', antipode: '是你的挑戰位',
  occult: '是你的隱藏推動位', guide: '是你的引導位', color: '和你同色', none: '和你的神諭沒有直接關係',
};

function wuxingBalance(bazi) {
  const c = bazi.wuxing.withHidden;
  const ys = yongShen(bazi);
  const extra = ys.special && ys.special.alt.primary !== ys.primary
    ? ` 另外，這個盤合「${ys.special.name}」的條件，從格一派的喜用正好相反（${ys.special.alt.primary}、${ys.special.alt.secondary}），兩派說法並列。`
    : ys.borderline ? ` 你的身強弱在分界附近，也有人看成「${ys.alt.strength}」（喜用${ys.alt.primary}）。` : '';
  return `五行（含藏干）：${WUXING.map((w) => `${w}${c[w]}`).join('、')}。日主${ys.strength}，喜用五行是「${ys.primary}」（${ys.roles.primary}），其次「${ys.secondary}」；生活上多接觸「${ys.primary}」相關的顏色、環境與興趣來平衡（「開運佈置」有完整做法）。${extra}`;
}

/** 配偶星的份量：女命看官殺、男命看財星（天干算 1、藏干算 0.5，日柱天干是自己不算） */
function spouseStars(bazi, gender) {
  const stars = gender === '女' ? ['正官', '七殺'] : ['正財', '偏財'];
  let n = 0;
  for (const p of bazi.pillars.filter(Boolean)) {
    if (p.label !== '日柱' && stars.includes(p.shishen)) n += 1;
    for (const h of p.hidden) if (stars.includes(h.shishen)) n += 0.5;
  }
  return n;
}

// 配偶星多寡的講法：長輩的感情就是現在，不講「來得比較晚」「選擇多」（多寡照算，只換講法）
const SPOUSE_AMOUNT = {
  work: { low: '不明顯，感情通常來得比較晚或要主動經營', high: '很多，異性緣好、選擇多，也要小心感情複雜' },
  old: { low: '不明顯，感情要主動經營', high: '很多，異性緣好，來往要有分寸' },
};
function spouseLine(bazi, gender, life = 'work') {
  const label = gender === '女' ? '官殺（女命看夫星）' : '財星（男命看妻星）';
  const n = spouseStars(bazi, gender);
  const dayZhi = bazi.pillars[2].zhi;
  // 沒有性別時只看了財星：以前寫「財星與官星一起看」，實際上沒有算官星
  const base = !gender ? '（沒有性別資料，先用財星看）' : '';
  const say = SPOUSE_AMOUNT[life] || SPOUSE_AMOUNT.work;
  const amount = n === 0 ? say.low : n >= 3 ? say.high : '適中，感情能自然發展';
  return `${label}${base}在命盤裡${amount}。日支（配偶宮）是「${dayZhi}」，代表你心裡伴侶的位置。`;
}

function healthLine(bazi, life) {
  // 同數時看份量再挑（wuxingExtremes）：和「人生專題・健康」挑同一行，兩個地方才不會一個說木、一個說火
  const { strong, weak } = wuxingExtremes(bazi);
  return `五行最旺「${strong}」、最弱「${weak}」：太旺和太弱都容易反映在對應的部位。${strong}→${wuxingHealth(strong, life)} ${weak}→${wuxingHealth(weak, life)}`;
}

// 2026-12-15 和人生專題「貴人」同一套（people-texts.js 開頭有來由）：最需要的人照喜用講。
// 以前照印星、比劫「有幾個」講「長輩、老師、上司是你的貴人」，印星是忌神的人也這樣講，和八字卡打架。
// 年紀的講法和貴人專題同一條線（lifeAt）：八十歲的人不再看到「長輩、老師是最大的助力」，六歲小孩不再看到「長輩的意見聽完，自己拍板」
function socialLine(bazi, year) {
  const ys = yongShen(bazi);
  const dm = bazi.dayMaster.wx;
  const g = dominantShishen(bazi).score;
  const need = roleOf(dm, ys.primary);
  const starName = (role) => ROLE_PEOPLE[role].star.split('（')[0];
  // 份量多、偏偏是忌神的長輩緣或朋友緣（取份量大的一類）：和貴人專題同一條規則
  const crowd = ['比劫', '印'].filter((r) => g[r] >= 1.5 && ys.avoid.some((wx) => roleOf(dm, wx) === r)).sort((a, b) => g[b] - g[a])[0];
  const life = lifeAt(bazi.birthYear, year);
  return `喜用「${ys.primary}」對日主${dm}是${starName(need)}：${say(ROLE_PEOPLE[need].claim, life, '你')}。${crowd ? `${starName(crowd)}有 ${g[crowd]} 個，偏偏是忌神：${CROWDED_PEOPLE[crowd][life].claim}。` : ''}`;
}

/** 銀河印記：圖騰的性格＋調性的功課 */
function kinLine(kin) {
  const tt = TONE_TEXT[kin.tone.n];
  return `銀河印記 KIN ${kin.kin}「${kin.title}」：${SEAL_TEXT[kin.seal.n].gist}調性「${kin.tone.name}」的關鍵是${tt.key}：${tt.text}`;
}

/** 五大神諭的支持位（最合拍的人）與挑戰位（逼你成長的人） */
function oracleLine(kin) {
  const a = kinInfo(kin.oracle.analog.kin);
  const b = kinInfo(kin.oracle.antipode.kin);
  return `五大神諭的支持位是${a.title}（${SEAL_TEXT[a.seal.n].keys.join('、')}）：和這種能量的人相處最輕鬆、最能互補；挑戰位是${b.title}（${SEAL_TEXT[b.seal.n].keys.join('、')}）：讓你不太舒服，卻最能逼你成長。`;
}

/** 瑪雅密碼 A～E（你提供的 V1 規則）：和銀河印記是不同算法，開頭標清楚 */
function mayaLine(maya) {
  const d = maya.items.find((x) => x.key === 'D');
  const e = maya.items.find((x) => x.key === 'E');
  const kw = (x) => (x && x.keyword ? `${x.keyword}（${MAYA_KEYWORD_TEXT[x.keyword].replace(/。$/, '')}）` : '—');
  const twin = maya.twin ? '（多胞胎：已把出生時分加進計算，和手足會不同）' : '';
  // 1950–2025 年出生的人有七成多 D 和 E 是同一個詞：合成一句，不要同一個詞講兩次
  if (d && e && d.keyword && d.keyword === e.keyword) return `瑪雅密碼（另一套算法）：表象 D 和小宇宙 E 都是「${kw(d)}」：別人看到的你，和你內在真正的核心是一致的。${twin}`;
  return `瑪雅密碼（另一套算法）：表象 D 是「${kw(d)}」，別人看到的你；小宇宙 E 是「${kw(e)}」，你內在真正的核心。${twin}`;
}
