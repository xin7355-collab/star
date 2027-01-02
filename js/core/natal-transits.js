// 占星行運：天上的行星走到和「你的本命星盤」成角度（相位）的時候。
// 和報紙上的星座運勢不同：星座運勢只看太陽星座，同星座的人都一樣；行運看的是你自己出生時每顆行星的度數，每個人不一樣。
// 做法照占星的通用看法：行運行星對本命行星、上升點、天頂的合、六分、四分、三分、對分相，容許度 1°～2°。
// 逐日取樣找出期間內進到容許度的相位，再用二分法找出正好對準（最準）的時刻。
// 不看月亮行運：月亮兩個多小時就換一個角度，一天十幾個，太雜。「今年」只看木星以外的慢行星：
// 快的行星一年會把每個點掃過好幾輪，列出來沒有重點。

import { bodyLongitude, BODY_NAME } from './astro.js';
import { natalPoints } from './natal.js';
import { localToUtcLenient, wallFields } from './tz.js';
import { addDays } from './date.js';
import { withTot } from './age.js';

const DAY = 86400000;
const YEAR = 365.25 * DAY;
export const FAST_BODIES = ['Sun', 'Mercury', 'Venus', 'Mars'];
export const SLOW_BODIES = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
const NATAL_KEYS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
// 沒有出生時間時，一天內可能移動超過這個度數的點（月亮約 12°）位置不準，不拿來算
const MAX_MARGIN = 1.5;
// 容許度：快的行星 1°（太陽一天走 1°，進出各一兩天），木星以外 2°（慢的星一個相位會持續好幾個月）
const TRANSIT_ORB = { Sun: 1, Mercury: 1, Venus: 1, Mars: 1, Jupiter: 2, Saturn: 2, Uranus: 2, Neptune: 2, Pluto: 2 };
// 找「最準那天」要往期間前後各看幾天：要涵蓋逆行來回。外行星一個相位在 2° 內會待一到兩年多
// （冥王星一年只走 1.5° 到 2°），視窗太短會找不到一年多前那次最準，誤講成「沒有正好對準」
const WINDOW = { Sun: 5, Mercury: 30, Venus: 30, Mars: 45, Jupiter: 60, Saturn: 120, Uranus: 300, Neptune: 500, Pluto: 600 };
// 幾天取樣一次：慢的行星幾天才走零點幾度，每天取樣只是白算（外行星改 5 天一次，整體快約 4 倍）。
// 視窗天數要是取樣天數的倍數，期間第一天才會剛好是取樣點
const STEP = { Sun: 1, Mercury: 1, Venus: 1, Mars: 1, Jupiter: 2, Saturn: 3, Uranus: 5, Neptune: 5, Pluto: 5 };
const ASPECTS = [
  { name: '合相', angle: 0, kind: 'conj', w: 1 },
  { name: '六分相', angle: 60, kind: 'soft', w: 0.6 },
  { name: '四分相', angle: 90, kind: 'hard', w: 0.9 },
  { name: '三分相', angle: 120, kind: 'soft', w: 0.8 },
  { name: '對分相', angle: 180, kind: 'hard', w: 0.9 },
];
// 排序用：慢的行星影響期長、日月與上升天頂是本命盤最個人的點
const T_WEIGHT = { Sun: 1.5, Mercury: 1, Venus: 1.5, Mars: 2, Jupiter: 3, Saturn: 4, Uranus: 4, Neptune: 4, Pluto: 4 };
const P_WEIGHT = { Sun: 3, Moon: 3, ASC: 3, MC: 3, Mercury: 2, Venus: 2, Mars: 2, Jupiter: 1.5, Saturn: 1.5 };
// 合相看行星本身的性質：木星、金星、太陽合上來是好事，土星、火星與三顆外行星合上來是壓力或變動
const CONJ_TONE = { Sun: 'good', Mercury: 'mid', Venus: 'good', Mars: 'care', Jupiter: 'good', Saturn: 'care', Uranus: 'care', Neptune: 'care', Pluto: 'care' };

/** 本命點管的事 */
const AREA = {
  Sun: '自我、目標和活力', Moon: '情緒、家庭和安全感', Mercury: '想法、溝通和學習', Venus: '感情、人緣和金錢',
  Mars: '行動、衝勁和競爭', Jupiter: '機會、信念和成長', Saturn: '責任、工作和長期計畫',
  ASC: '自己的狀態和給人的印象', MC: '事業、名聲和人生方向',
};
/** 行運行星帶來什麼（順的相位、合相、不順的相位） */
const PHRASE = {
  Sun: { soft: '精神好、容易被看見，適合表現自己', conj: '這幾天是焦點，適合開始新的計畫', hard: '容易和人意見不合、硬碰硬，先退一步' },
  Mercury: { soft: '溝通、談事情都順，適合討論和確認細節', conj: '想法多、聯絡多，適合談判、寫東西、收集資料', hard: '容易誤會、說錯話，重要的事寫下來再確認' },
  Venus: { soft: '人緣好、心情好，適合約會、社交、談合作', conj: '有好感和桃花，花錢也容易變多', hard: '感情和金錢上容易不滿足，別衝動消費或賭氣' },
  Mars: { soft: '有幹勁、行動力強，適合衝刺和運動', conj: '精力旺盛也容易急躁，做事前先想一下', hard: '容易衝突、受傷、上火，放慢一點、別逞強' },
  Jupiter: { soft: '機會和貴人比較多，努力容易有回報', conj: '好事被放大、機會多，但容易貪多', hard: '容易樂觀過頭、承諾太多，計畫要落地' },
  Saturn: { soft: '適合按部就班打基礎，努力會被看見', conj: '責任變重、壓力變大，是重新整理、定規矩的時候', hard: '阻力和考驗多、進度慢，別硬衝，先把基本功做好' },
  Uranus: { soft: '有新想法和轉機，適合嘗試新做法', conj: '突然的變化多，會想打破原本的框架', hard: '計畫容易被打亂，保留彈性、別把話說死' },
  Neptune: { soft: '直覺和同理心變強，適合創作、助人、休息', conj: '想法容易模糊、理想化，重要決定多查證', hard: '容易看不清、被誤導，簽約付錢前多確認' },
  Pluto: { soft: '有深層的力量，適合下定決心做大的改變', conj: '徹底轉變的時期，舊的放下，新的才進得來', hard: '權力拉扯和壓力大，避免硬碰硬，也別被情緒牽著走' },
};
/**
 * 孩子（未滿 18 歲）、長輩（六十歲以上）的講法：本命點管的事、行星帶來什麼照年紀換（age.js 的 lifeAt），相位和好壞不變，
 * 沒寫的照大人版。2026-12-18 第十一輪：時運「老師說」看六歲的小寶（虛構）寫「事業、名聲和人生方向方面」
 * 「適合約會、社交、談合作」，看八十一歲的阿嬤寫「簽約付錢前多確認」。
 */
const AREA_LIFE = withTot({
  tot: { Sun: '精神和活力', Mercury: '說話和學習', Venus: '人緣和喜歡的東西', Mars: '活動力和脾氣', Jupiter: '好運和成長', Saturn: '規矩和長期的習慣', ASC: '自己的狀態和給人的印象', MC: '學東西和將來的方向' },
  young: { Venus: '人緣、喜好和零用錢', Saturn: '責任、功課和長期計畫', MC: '學業、表現和將來的方向' },
  old: { Saturn: '責任、手上的事和長期計畫', MC: '名聲和生活重心' },
});
const PHRASE_LIFE = withTot({
  // 學齡前（2027-01-02）：講大人這段時間怎麼帶。相位和好壞不變
  tot: {
    Sun: { soft: '精神好、討人喜歡，適合帶去見親友', conj: '這幾天是家裡的焦點，適合教一樣新東西', hard: '比較有自己的意見、容易唱反調，先抱一抱再說' },
    Mercury: { soft: '愛說、愛聽，適合多念故事、多聊天', conj: '話多、問題多，問什麼都陪著找答案', hard: '說不清楚容易急，幫忙把想講的話說出來' },
    Venus: { soft: '人緣好、心情好，適合找玩伴、見親友', conj: '人緣好、到哪裡都有人疼，收到的東西也變多', hard: '想要的拿不到容易鬧，答應的做到、不行的說清楚' },
    Mars: { soft: '精神足、愛動，適合帶出去活動', conj: '活動力旺也容易急躁，出門抱好、牽好', hard: '容易碰傷、發脾氣，桌角、插座先顧好' },
    Jupiter: { soft: '好事多、有人疼，學東西也快', conj: '開心的事多，行程容易排太滿', hard: '容易玩過頭，留時間休息' },
    Saturn: { soft: '適合養成作息和習慣，天天做就會', conj: '規矩和要求變多，一次立一兩條就好', hard: '進步慢、不急，照孩子的速度來' },
    Uranus: { soft: '有新鮮的事，適合試試新玩法', conj: '突然的變化多，作息先固定下來', hard: '計畫容易被打亂，出門多帶一套衣服' },
    Neptune: { soft: '想像力豐富，適合畫畫、聽音樂、多休息', conj: '容易發呆、愛幻想，不用急著打斷', hard: '容易睡不安穩、沒安全感，睡前多抱一會' },
    Pluto: { soft: '一下子長大很多，慢慢放手讓孩子試', conj: '變化比較大的時期，照顧的人和作息先固定', hard: '脾氣硬、不肯讓，大人先穩住，不硬碰硬' },
  },
  young: {
    Mercury: { conj: '想法多、聯絡多，適合寫東西、做報告、查資料' },
    Venus: { soft: '人緣好、心情好，適合交朋友、參加活動', conj: '人緣好、受歡迎，花零用錢也容易變多', hard: '和朋友相處、零用錢上容易不滿足，別衝動亂買或賭氣' },
    Neptune: { conj: '想法容易模糊、理想化，重要的事多問大人', hard: '容易看不清、被誤導，答應別人、買東西前先問大人' },
  },
  old: {
    Mercury: { conj: '想法多、聯絡多，適合寫東西、整理資料、和親友聯絡' },
    Venus: { soft: '人緣好、心情好，適合聚會、拜訪親友', conj: '人緣好、心情好，花錢也容易變多', hard: '和家人相處、花錢上容易不滿足，別衝動消費或賭氣' },
    Neptune: { hard: '容易看不清、被誤導，簽名、付錢前先問過家人，留意詐騙' },
  },
});
const areaOf = (key, life) => (AREA_LIFE[life] && AREA_LIFE[life][key]) || AREA[key];
const phraseOf = (key, kind, life) => (PHRASE_LIFE[life] && PHRASE_LIFE[life][key] && PHRASE_LIFE[life][key][kind]) || PHRASE[key][kind];
/**
 * 一個相位的白話：「責任、工作和長期計畫方面：有新想法和轉機，適合嘗試新做法。」
 * 匯出給測試逐一檢查每種組合（行運行星 × 本命點 × 順／合／不順 × 年紀），抽樣幾天的行運碰不到全部
 * @param key 行運行星；point 本命點（含 ASC、MC）；kind soft｜conj｜hard；life age.js 的 lifeAt
 */
export function aspectText(key, point, kind, life = 'work') {
  return `${areaOf(point, life)}方面：${phraseOf(key, kind, life)}。`;
}
// 行星回到出生時的位置（回歸）有固定的說法，比通用的合相句子準確
const RETURNS = {
  Sun: '太陽回到出生時的位置（生日前後）：新的一歲開始，適合訂今年的目標。',
  Jupiter: '木星回歸（約每 12 年一次）：新的成長循環開始，適合規劃接下來幾年的方向。',
  Saturn: '土星回歸（約 29 到 30 歲、59 歲前後）：人生階段的大考，責任和方向重新洗牌，按部就班最穩。',
};
// 土星約 29.5 年繞一圈，八十八歲前後還有一次：大人版寫「29 到 30 歲、59 歲前後」對八十幾歲的人講錯了（人生時間軸 lifeline-texts.js 同一個理由）
const RETURNS_LIFE = { tot: { Sun: '太陽回到出生時的位置（生日前後）：新的一歲開始，替孩子拍張照、量量身高。' }, old: { Saturn: '土星回歸（約每 29 年一次）：人生的又一次盤點，責任和現實的事變多，適合整理生活、把重要的事安排好。' } };

const norm180 = (x) => ((((x + 180) % 360) + 360) % 360) - 180;

/**
 * 運勢那一格的起訖日 → 要看的日期範圍和行星。今年只看走得慢的（木星以外），快的行星一年會碰到上百次
 * @param {'day'|'month'|'year'} unit
 */
export const transitPlan = (unit, { from, to }) => ({ from, to, bodies: unit === 'year' ? SLOW_BODIES : [...FAST_BODIES, ...SLOW_BODIES] });

function pointsOf(natal) {
  const raw = natalPoints(natal, NATAL_KEYS);
  const points = NATAL_KEYS.filter((k) => raw[k].margin <= MAX_MARGIN).map((k) => ({ key: k, name: BODY_NAME[k], lon: raw[k].lon }));
  if (natal.angles) points.push({ key: 'ASC', name: '上升點', lon: natal.angles.ASC }, { key: 'MC', name: '天頂', lon: natal.angles.MC });
  return points;
}

/** 二分法找 f 由負轉正（或由正轉負）的時刻，精確到 1 分鐘 */
function bisect(key, target, lo, hi, fLo) {
  let a = lo;
  let b = hi;
  let fa = fLo;
  while (b - a > 60000) {
    const mid = (a + b) / 2;
    const fm = norm180(bodyLongitude(key, mid) - target);
    if ((fm < 0) === (fa < 0)) {
      a = mid;
      fa = fm;
    } else {
      b = mid;
    }
  }
  return Math.round((a + b) / 2);
}

function dayLabel(utcMs, tz, year) {
  const f = wallFields(utcMs, tz);
  return f.y === year ? `${f.m}/${f.d}` : `${f.y}/${f.m}/${f.d}`;
}

/**
 * 最準是哪天：期間內有就全部列出（外行星逆行會來回好幾次）。期間內沒有時，看期間結束時比開始時近還是遠：
 * 越來越近就講下一次最準的日子，越來越遠就講上一次。不用「哪一次比較近」來挑，因為行星停在附近轉向時，
 * 時間上比較近的那一次可能在反方向，會講成「影響慢慢變小」但其實正在靠回來。
 */
function whenText({ exact, start, end, minDev, approaching }, tz, year) {
  const inside = exact.filter((t) => t >= start && t < end);
  if (inside.length) return `最準：${inside.map((t) => dayLabel(t, tz, year)).join('、')}`;
  const before = exact.filter((t) => t < start).pop();
  const after = exact.find((t) => t >= end);
  if (approaching && after !== undefined) return `還在靠近，${dayLabel(after, tz, year)} 最準`;
  if (!approaching && before !== undefined) return `${dayLabel(before, tz, year)} 最準，影響慢慢變小`;
  // 行星停在附近轉向、這一段沒有對準：只講事實（差幾度、往哪走），不猜下一輪
  return `期間內最近差 ${minDev.toFixed(1)}°，${approaching ? '還在靠近' : '慢慢遠離'}`;
}

/**
 * 一段期間裡，行運行星對本命盤的相位，依影響大小排序。
 * @param natal buildNatal 的結果（ok）
 * @param {{from:{y,m,d}, to:{y,m,d}, bodies?:string[]}} plan 當地日期，頭尾都算（transitPlan 的結果）
 * @param {{tz:string, life?:string}} o life：被看的人那年的年紀（age.js 的 lifeAt），孩子、長輩換講法；沒給照大人版
 */
export function natalTransits(natal, { from, to, bodies = [...FAST_BODIES, ...SLOW_BODIES] }, { tz, life = 'work' }) {
  const start = localToUtcLenient({ ...from, h: 0, mi: 0 }, tz);
  const end = localToUtcLenient({ ...addDays(to, 1), h: 0, mi: 0 }, tz);
  if (!(end > start)) throw new RangeError('期間的結束日不能早於開始日');
  const points = pointsOf(natal);
  const born = natal.mode === 'timed' ? natal.utcMs : natal.dayStartUtc + DAY / 2;
  const hits = [];
  for (const key of bodies) {
    const step = STEP[key] * DAY;
    const t0 = start - WINDOW[key] * DAY;
    const n = Math.ceil((end + WINDOW[key] * DAY - t0) / step);
    const ts = Array.from({ length: n + 1 }, (_, i) => t0 + i * step);
    const iStart = WINDOW[key] / STEP[key];
    const lons = ts.map((t) => bodyLongitude(key, t));
    const lonEnd = bodyLongitude(key, end);
    for (const p of points) {
      for (const asp of ASPECTS) {
        for (const side of asp.angle % 180 ? [1, -1] : [1]) {
          const target = p.lon + side * asp.angle;
          const f = ts.map((_, i) => norm180(lons[i] - target));
          const exact = [];
          // 期間內最接近幾度：取樣點加上期間最後一刻（取樣點不一定剛好落在結束時刻：慢行星幾天取樣一次、夏令時間那天不是 24 小時）
          const fEnd = norm180(lonEnd - target);
          let minDev = Math.abs(fEnd);
          for (let i = 0; i < ts.length; i += 1) {
            if (ts[i] >= start && ts[i] <= end) minDev = Math.min(minDev, Math.abs(f[i]));
            // 正負號換邊才是正好對準；兩邊都離很遠（接近 ±180°）是繞到另一側，不是對準
            if (i + 1 < ts.length && (f[i] < 0) !== (f[i + 1] < 0) && Math.abs(f[i]) < 90 && Math.abs(f[i + 1]) < 90) {
              exact.push(bisect(key, target, ts[i], ts[i + 1], f[i]));
            }
          }
          if (exact.some((t) => t >= start && t < end)) minDev = 0;
          if (minDev > TRANSIT_ORB[key]) continue;
          const tone = asp.kind === 'soft' ? 'good' : asp.kind === 'hard' ? 'care' : CONJ_TONE[key];
          const isReturn = asp.angle === 0 && key === p.key && RETURNS[key];
          // 剛出生頭兩年木星、土星還沒離開出生時的位置，不是繞了一圈回來（木星一圈快 12 年、土星 29 年）；太陽每年回來一次，照列
          if (isReturn && key !== 'Sun' && start < born + 10 * YEAR) continue;
          hits.push({
            transit: key,
            point: p.key,
            aspect: asp.name,
            angle: asp.angle,
            kind: asp.kind,
            tone,
            orb: TRANSIT_ORB[key],
            minDev: Math.round(minDev * 10) / 10,
            exact,
            weight: T_WEIGHT[key] * P_WEIGHT[p.key] * asp.w * (1 - (0.5 * minDev) / TRANSIT_ORB[key]),
            title: `行運${BODY_NAME[key]} ${asp.name} 本命${p.name}`,
            text: isReturn ? (RETURNS_LIFE[life] && RETURNS_LIFE[life][key]) || RETURNS[key] : aspectText(key, p.key, asp.kind, life),
            when: whenText({ exact, start, end, minDev, approaching: Math.abs(fEnd) < Math.abs(f[iStart]) }, tz, from.y),
          });
        }
      }
    }
  }
  hits.sort((a, b) => b.weight - a.weight);
  // 少看了哪些點要講清楚，使用者才知道補什麼資料能看得更完整
  let missing = '';
  if (natal.mode !== 'timed') missing = '沒有出生時間，不看月亮、上升點、天頂（月亮一天會走 12° 左右）；其他行星用出生當天中間的位置，誤差約 1° 內。';
  else if (!natal.angles) missing = '上升點、天頂要有出生地才算得出來（出生地在極圈內也算不出來），這次不看。';
  return {
    aspects: hits,
    counts: { good: hits.filter((x) => x.tone === 'good').length, care: hits.filter((x) => x.tone === 'care').length, mid: hits.filter((x) => x.tone === 'mid').length },
    points: points.map((p) => p.name),
    // 交叉分析要知道看了哪些本命點，才講得出「哪個主題占星能不能看」（例如沒有出生時間就少了月亮管的家庭）
    keys: points.map((p) => p.key),
    basis: `行運${bodies.map((k) => BODY_NAME[k]).join('、')}對本命${points.map((p) => p.name).join('、')}的合相、六分相、四分相、三分相、對分相；`
      + `容許度：太陽、水星、金星、火星 1°，木星以外 2°。${missing}`,
  };
}
