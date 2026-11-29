// 各工具的「老師怎麼看」：斷語一句話、重點逐點講（結論＋為什麼＋怎麼做）、化解只放重點沒講到的步驟，民俗做法標明是民俗。離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyMaster, periodMaster, yearMaster, baziMaster, ziweiMaster, numerologyMaster, roleOf, ROLE_NEED, ROLE_TOO_MUCH, TAISUI_FIX, JI_FIX, WX_BOOST, LIUHE, liuheAnimal, FIXED_DATE_FIX } from '../js/core/master-texts.js';
import { ganzhiTone } from '../js/core/bazi.js';
import { geju } from '../js/core/geju.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { mingPatterns, sanFang } from '../js/core/ziwei-pattern.js';
import { dominantShishen, PERSONAL_YEAR } from '../js/core/reading.js';
import { lifePath, grid, MEANINGS, MISSING_TEXT, MANY_TEXT } from '../js/core/numerology.js';
import { LIFEPATH_DETAIL } from '../js/core/reading-texts.js';
import { dailyIndex, luckyItems } from '../js/core/daily.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { hourGuide } from '../js/core/timing.js';
import { PALACE_SEQ, personalYearNumber } from '../js/core/reading.js';
import { DAYMASTER } from '../js/core/reading-texts.js';
import { computeFortune } from '../js/core/fortune.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { liunian } from '../js/core/bazi.js';
import { lintMaster } from './helpers/copy-lint.js';

const day = (level, factors) => ({ score: 50, level, advice: '', parts: [], factors });
const HOURS = [
  { start: '05:00', end: '06:59', good: true },
  { start: '09:00', end: '10:59', good: true },
  { start: '11:00', end: '12:59', good: false },
  { start: '13:00', end: '14:59', good: true },
];

test('六合：子丑、午未…，屬馬的六合是羊、屬鼠的六合是牛', () => {
  for (const [a, b] of Object.entries(LIUHE)) assert.equal(LIUHE[b], a);
  assert.equal(liuheAnimal('午'), '羊');
  assert.equal(liuheAnimal('子'), '牛');
});

test('今日：沖生肖給化解（今天的吉時、六合生肖的民俗做法），忌神日給喜用色與方位，壓力日給做法', () => {
  const m = dailyMaster(day('宜守', { clash: ['生肖'], harmony: [], avoid: '水', primary: '火', shishen: '七殺', black: true, tianShen: '天刑', animal: '馬', zodiacIndex: 6 }), {
    lucky: { xi: '東南', cai: '正北' }, hours: HOURS,
  });
  assert.match(m.verdict, /^老師看你今天：今天宜守不宜攻/);
  // 重點：沖生肖、忌神、七殺、黑道，每一點都有原因和做法（原因就寫在結論底下，不用再到依據裡找）
  assert.deepEqual(m.points.map((p) => p.claim), ['大事容易卡、出門容易有小狀況', '今天做事比較費力、容易累', '壓力比較大，別人的要求會變多', '傳統上今天重要的事宜低調']);
  assert.match(m.points[0].because, /和你的生肖（屬馬）站在正對面互相衝撞（沖）/);
  assert.match(m.points[0].so, /09:00–10:59、13:00–14:59/); // 清晨 5 點不算（不是醒著辦事的時間）
  assert.match(m.points[1].because, /「水」，是你的忌神（對你不利的五行）；你需要的是「火」/);
  assert.match(m.points[2].because, /是「七殺」——剋你的字，代表壓力和挑戰/);
  assert.match(m.points[3].because, /天刑黑道日/);
  // 化解只放重點沒講到的步驟：壓力日的做法已經在重點裡，不再列一次
  assert.deepEqual(m.remedies.map((r) => r.title), ['化解：沖生肖（屬馬）', '化解：忌神日（水）']);
  assert.match(m.remedies[0].steps.at(-1), /民俗做法：身上帶一個屬羊的小物/);
  assert.match(m.remedies[1].steps[0], new RegExp(WX_BOOST['火'].color));
  assert.match(m.remedies[1].steps[1], /喜神方（東南）或財神方（正北）/);
  assert.match(m.remedies[1].note, /傳統/);
  assert.deepEqual(m.why, []);
  assert.deepEqual(lintMaster(m), []);
  assert.ok(m.combos.some((c) => c.go[0] === 'oracle'));
});

test('今日：好日子沒有化解、有「好的地方怎麼用」；看家人時用名字', () => {
  const m = dailyMaster(day('大吉', { clash: [], harmony: ['日支'], avoid: null, favor: '木', primary: '木', shishen: '正印', black: false, tianShen: '青龍', animal: '虎', zodiacIndex: 2 }), { name: '媽媽' });
  assert.equal(m.remedies.length, 0);
  assert.match(m.verdict, /^老師看媽媽今天：順風日/);
  assert.deepEqual(m.points.map((p) => p.tone), ['good', 'good', 'good', 'good']);
  assert.match(m.points[0].because, /「木」，正好是媽媽的喜用（對你有幫助的五行）/);
  assert.match(m.points[1].because, /媽媽的日主（八字裡代表媽媽自己的字）比，是「正印」/);
  assert.match(m.points[2].because, /日支（自己和另一半的位置）相合/);
  assert.match(m.points[3].because, /青龍黃道吉日/);
  assert.deepEqual(lintMaster(m), []);
});

test('今日：用實際的八字算出來的指數帶 factors，餵給 dailyMaster 不會出錯', () => {
  const bazi = buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: '男', today: { y: 2026, m: 11, d: 26 } });
  for (const d of [24, 25, 26, 27, 28, 29, 30]) {
    const date = { y: 2026, m: 11, d };
    const daily = dailyIndex({ date, bazi, signIndex: 4, birth: { y: 1990, m: 8, d: 15 } });
    assert.ok(daily.factors && typeof daily.factors.black === 'boolean' && daily.factors.animal === '馬');
    const m = dailyMaster(daily, { lucky: luckyItems({ date, bazi }), hours: hourGuide(date, bazi) });
    assert.deepEqual(lintMaster(m), [], `11/${d}`);
    for (const r of m.remedies) assert.ok(r.steps.length >= 1 && r.steps.every((t) => typeof t === 'string' && t.length > 5));
  }
});

test('時運：弱的領域（< 45）、強的領域（≥ 70）各一點，原因是哪顆星；不順的行星給做法；今年講最順和最要保守的月份', () => {
  const f = {
    period: 'year',
    scores: { overall: 42, love: 38, career: 72, money: 44, health: 55 },
    highlights: [{ key: 'Saturn', tone: 'bad', text: '' }, { key: 'Mars', tone: 'bad', text: '' }, { key: 'Jupiter', tone: 'good', text: '' }],
    best: { m: 3 }, worst: { m: 9 },
  };
  const m = periodMaster(f, { label: '今年' });
  assert.match(m.verdict, /^老師看你今年：整體 42 分，宜守/);
  assert.deepEqual(m.points.map((p) => p.claim), ['愛情是今年最弱的一環', '財運是今年最弱的一環', '事業是今年的強項', '3 月最順、9 月要保守']);
  // 感情的分數主要看金星、月亮、火星：不順的火星就是原因
  assert.match(m.points[0].because, /^愛情 38 分（45 分以下算偏弱），主要是火星——火星管衝勁和火氣，這個角度對你是壓力。$/);
  assert.match(m.points[2].because, /有木星——木星管機會和擴張，這個角度對你是助力幫忙/);
  assert.equal(m.points[0].so, '少用訊息吵架，重要的話見面說。');
  // 化解是重點裡沒講到的步驟
  assert.deepEqual(m.remedies.map((r) => r.title), ['化解：感情運低', '化解：財運低', '化解：不順的行星角度']);
  assert.ok(!m.remedies[0].steps.includes(m.points[0].so));
  assert.match(m.remedies[2].steps[0], /土星/);
  assert.deepEqual(lintMaster(m), []);
  // 四個面向都在中間：講相對最弱和最好的，不會只剩一句斷語
  const mid = periodMaster({ period: 'week', scores: { overall: 55, love: 50, career: 60, money: 55, health: 65 }, highlights: [] }, { label: '本週' });
  assert.deepEqual(mid.points.map((p) => p.claim), ['愛情相對最弱', '健康相對最好']);
  assert.deepEqual(lintMaster(mid), []);
});

test('流年：整體等級的原因、每一種犯太歲講是哪兩個生肖的關係和做法；有犯太歲就附安太歲（民俗、六合生肖）；「小心」的年份給守成做法', () => {
  for (const t of ['值太歲', '沖太歲', '刑太歲', '害太歲', '破太歲']) assert.ok(TAISUI_FIX[t] && TAISUI_FIX[t].steps.length >= 2, t);
  const m = yearMaster({ year: 2026, animal: '鼠', zodiacZhi: '子', taisui: ['沖太歲'], level: '小心', goodYears: [2028, 2030], hardMonths: ['3/5～4/3'] });
  assert.deepEqual(m.points.map((p) => p.claim), ['今年好幾個壓力疊在一起', '今年環境變動大（搬家、換工作、人事調動）', '今年有 1 段時間要特別小心', '2028、2030 年比較順']);
  assert.match(m.points[0].because, /整體算出來是「小心」/);
  assert.equal(m.points[1].because, '2026 年是馬年，你屬鼠：兩個生肖站在正對面互相衝撞，叫沖太歲。');
  assert.equal(m.points[1].so, TAISUI_FIX.沖太歲.steps.join(''));
  assert.match(m.points[2].because, /3\/5～4\/3 算出來是「小心」/);
  assert.deepEqual(m.remedies.map((r) => r.title), ['民俗做法：安太歲', '化解：小心的年份']);
  assert.match(m.remedies[0].steps[0], /屬牛的小擺件（和屬鼠六合）/);
  assert.match(m.remedies[0].note, /民俗/);
  assert.match(m.verdict, /^老師看你 2026 年：要多用心的一年/);
  assert.deepEqual(lintMaster(m), []);
  const good = yearMaster({ year: 2027, animal: '鼠', zodiacZhi: '子', taisui: [], level: '順' });
  assert.equal(good.remedies.length, 0);
  assert.match(good.verdict, /順風年/);
  assert.deepEqual(good.points.map((p) => p.claim), ['今年整體順，適合主動爭取', '今年沒有犯太歲']);
});

test('八字：照喜用神補運（顏色、方位、擺設、生活），破格、逆風大運給化解，順風大運在重點裡講怎麼用', () => {
  const bazi = buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: '男', today: { y: 2026, m: 11, d: 26 } });
  const ys = yongShen(bazi);
  const m = baziMaster({ ys, gejuStatus: '破格', dayun: { ganzhi: '戊子', tone: { gan: '忌', zhi: '忌', text: '' } } });
  assert.match(m.remedies[0].title, new RegExp(`補運：多接觸「${ys.primary}」`));
  assert.ok(m.remedies[0].steps.some((t) => t.includes(WX_BOOST[ys.primary].color)));
  assert.ok(m.remedies[0].steps.some((t) => t.includes(WX_BOOST[ys.primary].dir)));
  assert.match(m.remedies[0].note, /傳統/);
  assert.ok(m.remedies.some((r) => r.title === '化解：格局有缺口'));
  assert.ok(m.remedies.some((r) => r.title === '化解：逆風的大運'));
  // 每一行都要是真的文字（曾經印出「undefined」：喜用神的理由欄位名稱用錯）
  assert.deepEqual(lintMaster(m), []);
  // 細節只放「為什麼取這個五行」的原句（重點已經講了強弱）
  assert.deepEqual(m.why.map((w) => w.text), ys.reasons.slice(2));
  const up = baziMaster({ ys, gejuStatus: '成格', dayun: { ganzhi: '庚辰', tone: { gan: '喜', zhi: '喜', text: '' } } });
  assert.ok(up.points.some((p) => p.tone === 'good' && p.claim === '現在這十年是順風運' && /創業、換跑道、置產/.test(p.so)));
  assert.ok(up.points.some((p) => p.tone === 'good' && p.claim === '格局成格，先天條件不錯'));
  assert.ok(!up.remedies.some((r) => r.title === '化解：逆風的大運'));
});

test('紫微：化忌在哪一宮就給那一宮的做法（十二宮都有）；流年化忌再多一點，同一宮時講「今年更明顯」', () => {
  for (const p of PALACE_SEQ) assert.ok(JI_FIX[p], p);
  const m = ziweiMaster({ natalJi: { star: '太陰', palace: '財帛' }, yearJi: { star: '文昌', palace: '夫妻' }, year: 2026 });
  assert.deepEqual(m.points.map((p) => p.claim), ['錢是這一生最要用心的功課', '2026 年感情要多花心力']);
  assert.match(m.points[0].because, /太陰化忌（卡關、放不下的記號），落在財帛宮/);
  assert.match(m.points[0].so, /自動扣款存錢/);
  assert.match(m.points[1].so, /把期待說出口/);
  assert.match(m.verdict, /化忌在財帛宮/);
  assert.deepEqual(m.remedies, []);
  const same = ziweiMaster({ natalJi: { star: '太陰', palace: '財帛' }, yearJi: { star: '武曲', palace: '財帛' } });
  assert.match(same.points[1].because, /和出生的化忌同一宮，今年更明顯/);
});

test('擇日：日子改不了時有做法（吉時、拆步驟、準備、民俗儀式）', () => {
  assert.ok(FIXED_DATE_FIX.steps.length >= 4);
  assert.ok(FIXED_DATE_FIX.steps.some((t) => /吉時/.test(t)));
  assert.ok(FIXED_DATE_FIX.steps.some((t) => /民俗/.test(t)));
});

test('八字讀盤版：喜用五行換成十神講白話（需要貴人、夥伴、舞台、資源、目標）；十神最多的是忌神就講負擔；換運前提醒', () => {
  assert.equal(roleOf('木', '水'), '印');
  assert.equal(roleOf('木', '木'), '比劫');
  assert.equal(roleOf('木', '火'), '食傷');
  assert.equal(roleOf('木', '土'), '財');
  assert.equal(roleOf('木', '金'), '官殺');
  for (const r of ['印', '比劫', '食傷', '財', '官殺']) {
    assert.equal(ROLE_NEED[r].act.length, 2, r);
    assert.ok(ROLE_TOO_MUCH[r], r);
  }
  // 1990/8/15 06:20 男：日主壬水身強、喜火（財）、比劫最多（水是忌神）、偏印格成格、2028 換戊子運
  const today = { y: 2026, m: 11, d: 28 };
  const b = buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: '男', today });
  const ys = yongShen(b);
  const g = geju(b);
  const cur = b.yun.list.find((d) => d.current);
  const next = b.yun.list[b.yun.list.indexOf(cur) + 1];
  const m = baziMaster({
    ys, gejuStatus: g.status, dayun: { ganzhi: cur.ganzhi, tone: ganzhiTone(b, cur.ganzhi) },
    dm: b.dayMaster, image: '像大江大海', dom: dominantShishen(b), geju: g, nextYun: { ganzhi: next.ganzhi, startYear: next.startYear, tone: ganzhiTone(b, next.ganzhi) }, year: 2026,
  });
  assert.equal(m.verdict, '老師看你的八字：壬水、能量足，最需要「火」——資源、金錢和實際成果。');
  // 逐點：日主強弱 → 喜用換成十神講白話 → 十神最多的是負擔 → 格局 → 大運和換運
  assert.deepEqual(m.points.map((p) => p.claim), [
    '壬水（像大江大海），能量足、扛得住',
    '最需要「火」：資源、金錢和實際成果',
    '命盤裡比劫太多，反而是負擔',
    '主軸是專精、偏門學問與獨到見解，先天條件不錯',
    '現在這十年是好壞參半的運，2028 年轉為逆風運',
  ]);
  assert.match(m.points[0].because, /生在申月，月份的五行（金）幫得上日主，叫得令；命盤裡幫日主的力量（同五行的比劫加上生它的印）占 64%，所以是身強。$/);
  assert.match(m.points[1].because, /火對日主水來說是「財」（你剋的五行，代表錢和成果），其次是「木」。所以你的路是把能力變現、務實累積。/);
  assert.equal(m.points[1].so, ROLE_NEED.財.act.join(''));
  assert.match(m.points[2].because, /它的五行「水」是忌神（對你不利的五行），太多時容易朋友借錢、合夥糾紛、和人硬碰硬。/);
  assert.match(m.points[3].because, /格局是偏印格，而且命盤裡沒有破壞它的字（成格）/);
  assert.match(m.points[4].because, /^大運（每 10 年換一次的運勢）現在走丁亥：.+2028 年換成戊子：/);
  assert.match(m.points[4].so, /2028 年前先存糧、打底。$/);
  assert.match(m.remedies[0].title, /^補運：多接觸「火」/, '傳統的顏色方位補法還在');
  assert.deepEqual(lintMaster(m), []);
});

test('紫微讀盤版：命宮主星、格局和三方四正一起講、生年祿忌（宮名寫全）、強弱宮、現在的大限', () => {
  const z = buildZiwei({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 } }, { gender: '男', at: { y: 2026, m: 11, d: 28 } });
  const S = ziweiSummary(z);
  const m = ziweiMaster({ natalJi: { star: '天同', palace: '財帛' }, summary: S, mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(z)[0] });
  assert.equal(m.verdict, '老師看你的紫微盤：聰明反應快、善於規劃與出點子；感情是福氣，錢是功課。');
  assert.equal(m.badge, '命宮天機天梁');
  // 逐點：命宮個性（原因是坐什麼星）→ 三方四正和格局一起講 → 生年祿忌 → 強弱宮 → 現在的大限
  assert.deepEqual(m.points.map((p) => p.claim).slice(0, 3), ['聰明反應快、善於規劃與出點子', '底子好，但過程要多磨練', '感情是福氣，錢是功課']);
  assert.match(m.points[0].because, /坐的是天機、天梁。同一組星也代表：想太多時容易焦慮。/);
  assert.match(m.points[1].because, /煞星（帶來壓力的星）比較多；命宮格局是機月同梁（吉格）：/);
  assert.match(m.points[2].because, /化祿（好運、順利的記號）落在夫妻宮，化忌（卡關、放不下的記號）落在財帛宮/);
  assert.match(m.points[2].so, /^多投入在感情；錢方面，自動扣款存錢/);
  assert.ok(m.points.some((p) => p.claim === '現在這十年（34–43 歲）是順的十年' && /現在走到田宅宮/.test(p.because)));
  assert.ok(m.why.some((w) => /^身宮在遷移宮/.test(w.text)));
  assert.deepEqual(lintMaster(m), []);
});

test('生命靈數的老師解盤：主命數在九宮格空缺 → 從零練起，不同時給相反的建議；出現太多 → 小心過頭；天賦數空缺要刻意練；每一點都講怎麼算出來的', () => {
  const run = (date) => {
    const lp = lifePath(date);
    const g = grid(date);
    return numerologyMaster({ lp, grid: g, py: 6, meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: PERSONAL_YEAR, detail: LIFEPATH_DETAIL });
  };
  // 1990/8/15：33／6，九宮格空缺 2、3、4、6、7 → 主命數 6 空缺、天賦數 3 也空缺
  const a = run({ y: 1990, m: 8, d: 15 });
  assert.equal(a.verdict, '老師看你的生命靈數：主命數 6「照顧者」，但它在生日數字裡空缺，課題要從零練起。');
  assert.match(a.points[0].because, /^生日的每個數字加起來是 33，再加到一位數得到 6（主命數/);
  assert.ok(!a.points.some((p) => /別把所有責任都扛在身上/.test(p.so || '')), '空缺時不給「別把責任都扛在身上」');
  const zero = a.points.find((p) => p.claim === '主命數 6 的課題要從零練起');
  assert.match(zero.because, /6 一次都沒有出現（空缺數）/);
  assert.match(zero.so, /^練習承擔與關懷身邊的人；/);
  const talent = a.points.find((p) => p.claim === '天賦是「表達者」的能力');
  assert.match(talent.because, /兩位數是 33（天賦數）.+不過 3 沒有出現在你的生日數字裡，要刻意練才會出來/);
  assert.ok(a.points.some((p) => p.claim === '事業線：有毅力與事業心' && /事業線 1-5-9/.test(p.because)));
  assert.ok(a.points.some((p) => p.claim === '今年是「家庭與責任的一年」'));
  // 細節不重複重點：天賦數空缺的 3 已經講過，不再列「缺 3」
  assert.ok(!a.why.some((w) => /^缺 3：/.test(w.text)));
  // 1940/4/4：22／4，4 出現 3 次 → 主命數太多
  const b = run({ y: 1940, m: 4, d: 4 });
  assert.match(b.verdict, /主命數 4「建構者」，而且出現 3 次，要小心過頭/);
  assert.ok(b.points.some((p) => p.claim === '4 的特質太鮮明，要小心過頭' && /^4 在生日數字裡出現 3 次/.test(p.because)));
  // 1982/3/14：28／10／1，1 出現 2 次 → 主命數正常，給一般的功課
  const c = run({ y: 1982, m: 3, d: 14 });
  assert.match(c.points[0].so, /學習聽別人的意見會更順/);
  for (const m of [a, b, c]) assert.deepEqual(lintMaster(m), []);
});

test('三個不同的盤（有時間的男生、有時間的女生、沒有時間的長輩），六種老師解盤都通過文案檢查（斷語一句、每點有原因、細節不重複重點）', () => {
  const T = { y: 2026, m: 11, d: 29 };
  const charts = [
    [{ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 } }, '男', 4],
    [{ date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null }, '女', 9],
    [{ date: { y: 1958, m: 3, d: 9 }, time: null, tz: 'Asia/Taipei', place: null }, '男', 11],
  ];
  for (const [inp, gender, sign] of charts) {
    const label = `${inp.date.y}-${inp.date.m}-${inp.date.d}`;
    const b = buildBazi(inp, { gender, today: T });
    const ys = yongShen(b);
    const g = geju(b);
    const cur = b.yun.list.find((d) => d.current);
    const next = b.yun.list[b.yun.list.indexOf(cur) + 1];
    const image = DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, '');
    const bm = baziMaster({ ys, gejuStatus: g.status, dayun: { ganzhi: cur.ganzhi, tone: ganzhiTone(b, cur.ganzhi) }, dm: b.dayMaster, image, dom: dominantShishen(b), geju: g, nextYun: { ganzhi: next.ganzhi, startYear: next.startYear, tone: ganzhiTone(b, next.ganzhi) }, year: T.y });
    assert.deepEqual(lintMaster(bm), [], `${label} 八字`);
    assert.ok(bm.points.length >= 3, `${label} 八字至少三點`);
    for (let d = 24; d <= 30; d += 1) {
      const date = { y: 2026, m: 11, d };
      const daily = dailyIndex({ date, bazi: b, signIndex: sign, birth: inp.date });
      assert.deepEqual(lintMaster(dailyMaster(daily, { name: '媽媽', lucky: luckyItems({ date, bazi: b }), hours: hourGuide(date, b) })), [], `${label} 今日 11/${d}`);
    }
    for (const period of ['today', 'week', 'month', 'year']) assert.deepEqual(lintMaster(periodMaster(computeFortune(sign, period, T), { label: '這段時間' })), [], `${label} 時運 ${period}`);
    const L = buildLifeline({ bazi: b, natal: null, birth: inp.date, today: T, gender });
    const M = monthsAhead({ bazi: b, today: T });
    const ym = yearMaster({ year: L.years[0].year, animal: b.zodiac.name, zodiacZhi: '子丑寅卯辰巳午未申酉戌亥'[b.zodiac.index], taisui: liunian(b, [T.y])[0].taisui, level: L.years[0].level, goodYears: L.good.map((y) => y.year), hardMonths: M.filter((x) => x.level === '小心').map((x) => `${x.start.m}/${x.start.d}～${x.end.m}/${x.end.d}`) });
    assert.deepEqual(lintMaster(ym), [], `${label} 流年`);
    if (inp.time) {
      const z = buildZiwei(inp, { gender, at: T });
      const S = ziweiSummary(z);
      const jiOf = (list) => { const x = (list || []).find((m) => m.mutagen === '化忌'); return x ? { star: x.star, palace: x.palace } : null; };
      const zm = ziweiMaster({ natalJi: jiOf(S.mutagens), yearJi: S.year ? jiOf(S.year.mutagens) : null, year: T.y, summary: S, mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(z)[0] || null });
      assert.deepEqual(lintMaster(zm), [], `${label} 紫微`);
      assert.ok(zm.points.length >= 4, `${label} 紫微至少四點`);
    }
    const nm = numerologyMaster({ lp: lifePath(inp.date), grid: grid(inp.date), py: personalYearNumber(inp.date, T.y), meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: PERSONAL_YEAR, detail: LIFEPATH_DETAIL });
    assert.deepEqual(lintMaster(nm), [], `${label} 生命靈數`);
  }
});
