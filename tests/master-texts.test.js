// 各工具的「老師怎麼看」：斷語一句話、重點逐點講（結論＋為什麼＋怎麼做）、化解只放重點沒講到的步驟，民俗做法標明是民俗。離線可跑。
// 2026-12-12 改成命理老師的口吻（docs/specs/teacher-voice.md）：直接斷、寫命理依據、不講程式怎麼算；年份後面括號實歲（給 birthYear 時）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearMaster, baziMaster, ziweiMaster, numerologyMaster, yunClosing, decadeClosing, roleOf, ROLE_NEED, ROLE_TOO_MUCH, TAISUI_FIX, JI_FIX } from '../js/core/master-texts.js';
import { FIXED_DATE_FIX } from '../js/core/choose-days.js';
import { dailyMaster, WX_BOOST, LIUHE, liuheAnimal } from '../js/core/today-master.js';
import { ganzhiTone } from '../js/core/bazi.js';
import { geju, GEJU_INFO } from '../js/core/geju.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { mingPatterns, sanFang } from '../js/core/ziwei-pattern.js';
import { dominantShishen, PERSONAL_YEAR } from '../js/core/reading.js';
import { lifePath, grid, MEANINGS, MISSING_TEXT, MANY_TEXT } from '../js/core/numerology.js';
import { LIFEPATH_DETAIL } from '../js/core/reading-texts.js';
import { dayFactors, luckyItems } from '../js/core/daily.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { buildNatal } from '../js/core/natal.js';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { tiaohou } from '../js/core/tiaohou.js';
import { agreementOf, storedPick } from '../js/core/ys-methods.js';
import { hourGuide } from '../js/core/timing.js';
import { PALACE_SEQ, personalYearNumber, personalYearText } from '../js/core/reading.js';
import { DAYMASTER } from '../js/core/reading-texts.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { worstOf, bestOf, inOrder } from '../js/core/levels.js';
import { liunian } from '../js/core/bazi.js';
import { lintMaster } from './helpers/copy-lint.js';
import { pickTop } from '../js/ui/master.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { almanac } from '../js/core/calendar.js';

const day = (level, factors, flat = null) => ({ level, flat, sides: [], factors });
/** 某一天真的算出來的答案和原因（和運勢頁同一組：js/views/day-panel.js） */
const realDay = (date, bazi, natal = null) => ({ ...verdictOfDay(date, { bazi, natal }), factors: dayFactors({ date, bazi }) });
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

test('今天：沖生肖給化解（今天的吉時、六合生肖的民俗做法），忌神日給喜用色與方位，壓力日給做法', () => {
  const m = dailyMaster(day('守', { clash: ['生肖'], harmony: [], avoid: '水', primary: '火', shishen: '七殺', black: true, tianShen: '天刑', animal: '馬', zodiacIndex: 6 }), {
    lucky: { xi: '東南', cai: '正北' }, hours: HOURS,
  });
  assert.match(m.verdict, /^今天宜守不宜攻：/);
  // 重點：沖生肖、忌神、七殺、黑道，每一點都有原因和做法（原因就寫在結論底下，不用再到依據裡找）
  assert.deepEqual(m.points.map((p) => p.claim), ['沖生肖，大事宜緩不宜急', '今天做事費力、易累', '壓力大，別人的要求變多', '農民曆凶日（大家都一樣），大事宜低調']);
  assert.match(m.points[0].because, /^今天的地支沖你的生肖（屬馬）：沖是兩個地支站在正對面互相衝撞/);
  assert.match(m.points[0].so, /09:00–10:59、13:00–14:59/); // 清晨 5 點不算（不是醒著辦事的時間）
  assert.match(m.points[1].because, /日干屬水，是你的忌神（對你不利的五行）；你需要的是「火」/);
  assert.match(m.points[2].because, /是七殺（剋日主的字，代表壓力和挑戰）/);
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

test('今天：好日子沒有化解、有「好的地方怎麼用」；看家人時用名字', () => {
  const m = dailyMaster(day('順', { clash: [], harmony: ['日支'], avoid: null, favor: '木', primary: '木', shishen: '正印', black: false, tianShen: '青龍', animal: '虎', zodiacIndex: 2 }), { name: '媽媽' });
  assert.equal(m.remedies.length, 0);
  assert.equal(m.verdict, '媽媽今天順，是出手的好日子：想做的事放手做。');
  assert.deepEqual(m.points.map((p) => p.tone), ['good', 'good', 'good', 'good']);
  assert.match(m.points[0].because, /日干屬木，正是媽媽的喜用（對媽媽有幫助的五行）/);
  assert.match(m.points[1].because, /媽媽的日主（八字裡代表媽媽自己的字）是正印（生日主的字/);
  assert.match(m.points[2].because, /日支（自己和另一半的位置）相合/);
  assert.match(m.points[3].because, /青龍黃道吉日/);
  assert.deepEqual(lintMaster(m), []);
});

test('今天：用實際的八字、本命盤算出來的答案和原因餵給 dailyMaster 不會出錯', () => {
  const input = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, place: { lat: 25.04, lon: 121.5 }, tz: 'Asia/Taipei' };
  const bazi = buildBazi(input, { gender: '男', today: { y: 2026, m: 11, d: 26 } });
  const natal = buildNatal(input);
  for (const d of [24, 25, 26, 27, 28, 29, 30]) {
    const date = { y: 2026, m: 11, d };
    const daily = realDay(date, bazi, natal);
    assert.ok(daily.factors && typeof daily.factors.black === 'boolean' && daily.factors.animal === '馬');
    const m = dailyMaster(daily, { lucky: luckyItems({ date, bazi }), hours: hourGuide(date, bazi) });
    assert.deepEqual(lintMaster(m), [], `11/${d}`);
    for (const r of m.remedies) assert.ok(r.steps.length >= 1 && r.steps.every((t) => typeof t === 'string' && t.length > 5));
  }
});

test('今天的第一句：五個等級、平的兩種（沒有明顯的好壞／好壞都有）各有講法，再看凶日、沖生肖、做事費不費力換後半句', () => {
  const f = { clash: [], harmony: [], black: false, tianShen: '青龍', animal: '虎', zodiacIndex: 2 };
  const say = (level, o = {}, flat = null) => dailyMaster(day(level, { ...f, ...o }, flat)).verdict.replace(/^今天/, '');
  // 適合辦大事的日子
  assert.deepEqual(['順', '偏順', '偏守', '守'].map((l) => say(l)), [
    '順，是出手的好日子：想做的事放手做。', '偏順，照計畫走：大事穩穩推，不貪快。', '要守一點：手上的事先顧好，新的事緩一緩。', '宜守不宜攻：少衝、少吵、多休息。',
  ]);
  assert.equal(say('平', {}, 'calm'), '沒有明顯的好壞：照平常過，重要的決定隔一晚再定。');
  for (const flat of ['split', 'mixed']) assert.equal(say('平', {}, flat), '好壞都有：順的事照做，重要的決定隔一晚再定。', flat);
  // 做事費力（忌神日）、省力（喜用日）
  const tired = { avoid: '水', primary: '火' };
  const easy = { favor: '火', primary: '火' };
  assert.deepEqual(['順', '偏順', '偏守', '守'].map((l) => say(l, tired)), ['順，只是力氣要省著用：挑最重要的先做。', '偏順，照計畫走：一件一件來，不排滿。', '要守一點：手上的事先顧好，新的事緩一緩。', '宜守不宜攻：少衝、少吵、多休息。']);
  assert.deepEqual(['偏守', '守'].map((l) => say(l, easy)), ['要守一點：手上的事做完就好，新的事先別開。', '宜守不宜攻：手上的事做得完，新的事先別開。']);
  // 凶日、沖生肖：再順也不叫人辦大事
  for (const o of [{ black: true, tianShen: '天刑' }, { clash: ['生肖'] }]) {
    assert.deepEqual(['順', '偏順'].map((l) => say(l, o)), ['順，但不是辦大事的日子：小事放手做。', '偏順，但不是辦大事的日子：照計畫走就好。']);
    assert.deepEqual(['順', '偏順'].map((l) => say(l, { ...o, ...tired })), ['順，但不是辦大事的日子：挑幾件小事做就好。', '偏順，但不是辦大事的日子：照計畫走，不排滿。']);
  }
  // 順的日子裡有要防的（傷官日防口舌）：不寫成什麼都放手做
  assert.equal(say('順', { shishen: '傷官' }), '順，是出手的好日子：該防的防好，其他放手做。');
  // 看家人：同一句前面加稱呼，判斷不變
  for (const l of ['順', '偏順', '平', '偏守', '守']) assert.equal(dailyMaster(day(l, f), { name: '媽媽' }).verdict, `媽媽今天${say(l)}`, l);
});

test('今天：方位只在順的日子講一次（忌神日寫在化解裡、要守的日子不叫人往外跑）；挑日子、解惑接到現在的頁面', () => {
  const f = { clash: [], harmony: [], black: false, tianShen: '青龍', animal: '虎', zodiacIndex: 2 };
  const lucky = { xi: '東北', cai: '正東' };
  const boosts = (level, o = {}) => dailyMaster(day(level, { ...f, ...o }), { lucky }).boosts;
  assert.deepEqual(boosts('順'), ['今天喜神在東北、財神在正東：談事情、見客戶往這兩個方位去（民俗說法）。']);
  assert.deepEqual([boosts('守'), boosts('平'), boosts('順', { avoid: '水', primary: '火' })], [[], [], []]);
  assert.equal(boosts('偏守', { favor: '火' }).length, 1, '喜用日：手上的事做得快，方位照講');
  // 擇日搬進運勢的「挑日子」：老師卡的「接著看」不能還指到以前的占卜頁
  assert.deepEqual(dailyMaster(day('順', f)).combos.map((c) => c.go), [['today', { focus: 'choose-day' }], ['oracle', { panel: 'jiehuo' }]]);
});

test('流年：整體等級的原因、每一種犯太歲講是哪兩個生肖的關係和做法；有犯太歲就附安太歲（民俗、六合生肖）；要守的年份給守成做法', () => {
  for (const t of ['值太歲', '沖太歲', '刑太歲', '害太歲', '破太歲']) assert.ok(TAISUI_FIX[t] && TAISUI_FIX[t].steps.length >= 2, t);
  const m = yearMaster({ year: 2026, animal: '鼠', zodiacZhi: '子', taisui: ['沖太歲'], level: '守', goodYears: [2028, 2030], hardMonths: ['3/5～4/3'], birthYear: 1990, why: '八字、紫微都看要守', ziwei: true });
  assert.deepEqual(m.points.map((p) => p.claim), ['今年多重壓力疊加，宜守成', '今年沖太歲，主環境變動（搬家、換工作、人事調動）', '最要守：國曆 3/5～4/3', '運勢最旺：2028（38 歲）、2030（40 歲）', '每 12 年一輪：逢馬年、鼠年要多準備']);
  // 好記的規律（口吻範本）：沖太歲、本命年各 12 年一次，附下一次是哪一年和幾歲
  assert.match(m.points.at(-1).because, /下一次沖太歲是 2038 年（48 歲），下一次本命年是 2032 年（42 歲）。$/);
  // 老師叮嚀：壞年照講，叮嚀講哪一年起再放手做；2028 已經列在三行結論（運勢最旺），不再判一次「就轉順」（12/13）
  assert.equal(m.closing, '今年穩住就是贏，2028 年（38 歲）起再放手做。');
  assert.equal(m.points[0].because, '2026（36 歲）丙午年看你的八字（干支喜忌、沖合、太歲）和紫微（流年四化）：八字、紫微都看要守。');
  assert.equal(m.points[1].because, '今年丙午，太歲在午（屬馬）；你屬鼠，子午正面相沖（沖：兩個地支站在正對面互相衝撞），叫沖太歲。');
  assert.equal(m.points[1].so, TAISUI_FIX.沖太歲.steps.join(''));
  assert.equal(m.points[2].because, '接下來 12 個流月（以節氣換月的每個月干支），八字、紫微看這個月最需要守。');
  assert.equal(m.points[2].so, '重要的決定、簽約避開這段；避不開就提早準備。');
  assert.deepEqual(m.remedies.map((r) => r.title), ['民俗做法：安太歲', '化解：要守的年份']);
  assert.match(m.remedies[0].steps[0], /屬牛的小擺件（和屬鼠六合）/);
  assert.match(m.remedies[0].note, /民俗/);
  assert.match(m.verdict, /^2026（36 歲）丙午年沖太歲，是你要用心的一年/);
  assert.deepEqual(lintMaster(m, { birthYear: 1990 }), []);
  const good = yearMaster({ year: 2027, animal: '鼠', zodiacZhi: '子', taisui: [], level: '順', birthYear: 1990 });
  assert.equal(good.remedies.length, 0);
  assert.match(good.verdict, /順風年/);
  assert.deepEqual(good.points.map((p) => p.claim), ['今年運勢順，宜主動爭取', '今年不犯太歲', '每 12 年一輪：逢馬年、鼠年要多準備']);
  assert.match(good.verdict, /^2027（37 歲）丁未年是你的順風年：/);
  assert.equal(good.closing, '今年拼一下就有成果：想做的事別再拖。');
  assert.deepEqual(lintMaster(good, { birthYear: 1990 }), []);
});

test('流年老師叮嚀：依等級和下一個好年組，不是每張同一句；最順的月份講具體日期和適合排什麼', () => {
  const base = { year: 2026, animal: '鼠', zodiacZhi: '子', taisui: [], birthYear: 1990 };
  const flat = yearMaster({ ...base, level: '平', goodYears: [2030, 2028] });
  assert.equal(flat.closing, '2028 年（38 歲）起放手做：今年穩穩走，不用急。', '平穩年講最近的好年（照先後排），講那一年起怎麼做，不再判一次「就是你的好年」');
  assert.equal(yearMaster({ ...base, level: '平' }).closing, '今年穩穩走，把本事練好，機會來了接得住。');
  assert.equal(yearMaster({ ...base, level: '偏守' }).closing, '今年穩住就是贏：大事多準備、多問人，不一個人扛。');
  assert.equal(yearMaster({ ...base, level: '平', goodYears: [2028], name: '王小美' }).closing, '2028 年（38 歲）起放手做：今年穩穩走，不用急。', '看家人時也不會出現「你」');
  assert.equal(yearMaster({ ...base, level: '平', goodYears: [2026] }).closing, '今年穩穩走，把本事練好，機會來了接得住。', '好年是今年時不講「起放手做」');
  const months = yearMaster({ ...base, level: '順', goodMonths: ['3/5～4/4', '6/6～7/6'] });
  const best = months.points.find((p) => p.claim.startsWith('最順'));
  assert.equal(best.claim, '最順：國曆 3/5～4/4、6/6～7/6');
  assert.equal(best.because, '接下來 12 個流月（以節氣換月的每個月干支），八字看這兩個月最順。', '沒有紫微命盤就不提紫微');
  assert.equal(best.so, '面試、簽約、提案、看房，排在這段。');
  for (const m of [flat, months]) assert.deepEqual(lintMaster(m, { birthYear: 1990 }), []);
  assert.ok(!yearMaster({ ...base, level: '順' }).points.some((p) => p.claim.startsWith('最順')), '沒有好月份就不寫');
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
  assert.ok(up.points.some((p) => p.tone === 'good' && p.claim === '格局成格，先天條件好'));
  assert.ok(!up.remedies.some((r) => r.title === '化解：逆風的大運'));
});

test('紫微：化忌在哪一宮就給那一宮的做法（十二宮都有）；流年化忌再多一點，同一宮時講「今年更明顯」', () => {
  for (const p of PALACE_SEQ) assert.ok(JI_FIX[p], p);
  const m = ziweiMaster({ natalJi: { star: '太陰', palace: '財帛' }, yearJi: { star: '文昌', palace: '夫妻' }, year: 2026, birthYear: 1990 });
  assert.deepEqual(m.points.map((p) => p.claim), ['錢是這一生最要用心的功課', '2026 年（36 歲）感情要多花心力']);
  assert.match(m.points[0].because, /太陰化忌（卡關、放不下的記號），落在財帛宮/);
  assert.match(m.points[0].so, /自動扣款存錢/);
  assert.match(m.points[1].so, /把期待說出口/);
  // 斷語是看得到的結論，不寫「化忌」（2026-12-13）：講那一宮管的事；化忌落在哪一宮寫在第一點的為什麼
  // 斷語連做法講了化忌這一點，三行結論不再列一次（2026-12-15：斷語「錢是你一生的功課」下面又是「錢是這一生最要用心的功課」）
  assert.equal(m.verdict, '錢是你一生的功課，也是修練場：自動扣款存錢、記帳，不借錢、不作保。');
  assert.ok(m.points[0].inVerdict);
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), ['2026 年（36 歲）感情要多花心力']);
  assert.match(m.points[0].because, /化忌（卡關、放不下的記號），落在財帛宮/);
  assert.deepEqual(m.remedies, []);
  assert.deepEqual(lintMaster(m, { birthYear: 1990 }), []);
  const same = ziweiMaster({ natalJi: { star: '太陰', palace: '財帛' }, yearJi: { star: '武曲', palace: '財帛' } });
  assert.match(same.points[1].because, /和出生的化忌同一宮，今年更明顯/);
  // 同一宮的做法斷語已經講了，流年這一點不再講一次
  assert.match(same.verdict, /自動扣款存錢/);
  assert.doesNotMatch(same.points[1].so, /自動扣款存錢/);
  assert.deepEqual(lintMaster(same), []);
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
    dm: b.dayMaster, image: '像大江大海', dom: dominantShishen(b), geju: g, nextYun: { ganzhi: next.ganzhi, startYear: next.startYear, tone: ganzhiTone(b, next.ganzhi) }, year: 2026, birthYear: b.birthYear,
    yunList: b.yun.list.map((d) => ({ ganzhi: d.ganzhi, startYear: d.startYear, endYear: d.endYear, tone: ganzhiTone(b, d.ganzhi) })),
  });
  // 先總評（口吻範本）：成格才說「底子不錯」，有計算依據
  assert.equal(m.verdict, '你的命底子不錯：壬水像大江大海、能量足，最需要「火」（扶抑法）——資源、金錢和實際成果。');
  // 逐點：日主強弱 → 喜用換成十神講白話 → 十神最多的是負擔 → 格局 → 大運和換運
  assert.deepEqual(m.points.map((p) => p.claim), [
    // 總評已經講「壬水像大江大海」：第一點只講這個比喻代表什麼（2026-12-13：同一個比喻在總評和三行結論看兩遍）
    '大江要流動，適合變化多、格局大的舞台',
    // 「最需要「火」」是斷語的總評，這一點講怎麼補（2026-12-15：斷語和第二行是同一句「最需要「火」：資源、金錢和實際成果」）
    '怎麼補「火」：把能力變現、務實累積',
    '身邊競爭多，防錢被分走',
    '主軸是專精、偏門學問與獨到見解，先天條件好',
    '現在這十年是好壞參半的運，2028 年（38 歲）轉為逆風運',
  ]);
  assert.match(m.points[0].because, /生在申月，月令（出生月的五行）屬金，幫得上日主，叫得令；幫日主的力量（同五行的比劫，加上生它的印）占全盤 64%，所以身強。$/);
  assert.equal(m.points[1].because, '日主旺，取「火」來平衡；火對日主水來說是「財」（日主剋的五行，代表錢和成果），其次是「木」。');
  assert.equal(m.points[1].so, ROLE_NEED.財.act.join(''));
  assert.match(m.points[2].because, /五行屬「水」，是忌神（對你不利的五行）；比劫太多，主朋友借錢、合夥糾紛、和人硬碰硬。/);
  assert.match(m.points[3].because, /格局是偏印格，命盤裡沒有破壞它的字（成格）/);
  assert.match(m.points[4].because, /^大運（每 10 年換一次的運勢）現在走丁亥運，.+2028 年（38 歲）交戊子運，/);
  assert.match(m.points[4].so, /2028 年（38 歲）前先存糧、打底。$/);
  assert.match(m.remedies[0].title, /^補運：多接觸「火」/, '傳統的顏色方位補法還在');
  // 老師叮嚀：丁亥運好壞參半、2028 起戊子運地支是忌神（壓力段）、後面沒有順的大運 → 講壓力段是哪幾歲、現在先存糧
  // （「2028 年（38 歲）轉為逆風運」那一點不在三行結論、只在完整解讀：叮嚀照樣講那一年，收起來才看得出壓力從哪年開始）
  assert.equal(m.closing, '2028–2037（38–47 歲）這 10 年壓力多一點：趁現在多存糧，到時守住就是贏。');
  assert.deepEqual(lintMaster(m, { birthYear: b.birthYear }), []);
  // 總評跟著格局：破格不說底子不錯
  const broken = baziMaster({ ys, gejuStatus: '破格', dm: b.dayMaster, image: '像大江大海', dom: dominantShishen(b), year: 2026, birthYear: b.birthYear });
  assert.match(broken.verdict, /^你的命要靠後天補：壬水像大江大海/);
  assert.equal(broken.closing, '', '沒有大運資料時不硬寫叮嚀');
  assert.match(baziMaster({ ys, dm: b.dayMaster, image: '像大江大海', year: 2026 }).verdict, /^你是壬水像大江大海/, '沒有格局資料時不下總評');
  // 沒有比喻（總評沒講日主是什麼）：第一點要自己點名日主，不然讀的人不知道「大江」從哪來
  assert.equal(baziMaster({ ys, dm: b.dayMaster, year: 2026 }).points[0].claim, '壬水：大江要流動，適合變化多、格局大的舞台');
});

test('八字老師卡的「最需要」後面寫把握：三種取法一致、有相反的看法各怎麼寫，細節並列不合併成一個答案；改選的寫照哪一種（V2 A5、2026-12-22）', () => {
  const today = { y: 2026, m: 12, d: 18 };
  // 虛構的阿嬤（1945/2/2 07:00 女，壬水）：扶抑法身弱喜金、水，忌土、火；調候（十二月生的壬水）卻先用丙火
  const b = buildBazi({ date: { y: 1945, m: 2, d: 2 }, time: { h: 7, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: '女', today });
  const ys = yongShen(b);
  const tiao = tiaohou(b, ys);
  assert.deepEqual([ys.primary, ys.avoid, tiao.use[0], tiao.agree], ['金', ['土', '火'], '丙', 'differ']);
  const m = baziMaster({ name: '阿嬤', ys, dm: b.dayMaster, image: '像大江大海', year: 2026, birthYear: b.birthYear, life: 'old', agree: agreementOf(b) });
  assert.match(m.verdict, /，最需要「金」（取法不同，把握低）——/);
  assert.equal(m.why.at(-1).text, '三種取法不同，把握低：先照扶抑法。扶抑法（看日主強弱）要「金、水」。調候法（看出生季節）要「火、木」。格局法（看出生月份）要「金、水」。想知道哪一種比較合，到「五行與喜用神」用過去的年份核對。');
  assert.deepEqual(lintMaster(m, { birthYear: b.birthYear }), []);
  // 改照調候法：最需要的五行、理由、化解、依據都換，斷語寫「照改選的取法」（是哪一種寫在依據）、不再寫把握
  const b2 = buildBazi({ date: { y: 1945, m: 2, d: 2 }, time: { h: 7, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null, ys: storedPick(b, 'tiaohou') }, { gender: '女', today });
  const m2 = baziMaster({ name: '阿嬤', ys: yongShen(b2), dm: b2.dayMaster, image: '像大江大海', year: 2026, birthYear: b2.birthYear, life: 'old', agree: agreementOf(b2) });
  assert.match(m2.verdict, /，最需要「火」（照改選的取法）——/);
  assert.match(m2.remedies[0].title, /多接觸「火」/);
  assert.ok(m2.points.some((x) => x.because.startsWith('出生的季節最先要「火」')), JSON.stringify(m2.points.map((x) => x.because)));
  assert.deepEqual([m2.basis.schools[0], m2.basis.limits[0]], ['tiaohou', '喜用神改照調候法取，運勢、開運佈置、幸運色都照它；在「五行與喜用神」可以換回扶抑法。']);
  assert.deepEqual(lintMaster(m2, { birthYear: b2.birthYear }), []);
  // 三種都要同一個（王小明都要火）寫一致；沒有比過就只標扶抑法
  const me = buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: '男', today });
  const ys2 = yongShen(me);
  const all = baziMaster({ ys: ys2, dm: me.dayMaster, year: 2026, agree: agreementOf(me) });
  assert.match(all.verdict, /，最需要「火」（三種取法一致）——/);
  assert.equal(all.why.at(-1).text, '三種取法都要「火」，把握高。扶抑法（看日主強弱）要「火、木」。調候法（看出生季節）要「土、火」。格局法（看出生月份）要「木、火」。');
  const plain = baziMaster({ ys: ys2, dm: me.dayMaster, year: 2026 });
  assert.deepEqual(plain.why.map((w) => w.text), ys2.reasons.slice(2));
  assert.match(plain.verdict, /，最需要「火」（扶抑法）——/);
  // 沒有日主資料的短版斷語也標
  assert.match(baziMaster({ ys: ys2 }).verdict, /^你的八字最需要「火」（扶抑法），其次是「木」：/);
});

test('可能是外格的盤（化氣、從格、專旺）：老師卡不下成敗、斷語兩派並列，和格局卡「外格不照一般的成敗看」一致（V2 A6）', () => {
  const today = { y: 2026, m: 12, d: 18 };
  const mk = (y, m, d, h) => buildBazi({ date: { y, m, d }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: '女', today });
  const card = (b, name, life) => {
    const ys = yongShen(b);
    const image = DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, '');
    return { ys, m: baziMaster({ name, ys, dm: b.dayMaster, image, geju: geju(b), year: 2026, birthYear: b.birthYear, life, agree: agreementOf(b) }) };
  };
  // 虛構的三姨（1954/6/7 13:00 女，72 歲）：傷官格、成格，但合「從兒格」——扶抑法取水，順勢那一派取火。
  // 以前斷語「三姨的命底子不錯」、格局那一點「先天條件好」，格局卡卻寫外格不照一般的成敗看、僅供參考
  const a = mk(1954, 6, 7, 13);
  const { ys, m } = card(a, '三姨', 'old');
  assert.deepEqual([ys.special.name, geju(a).status], ['從兒格', '成格']);
  assert.equal(m.verdict, '三姨的命格局特殊，兩派看法不同：甲木像大樹、能量偏弱，照扶抑法最需要「水」——貴人、學習和家人的照顧；照外格看，反而要「火」。');
  const g = m.points.find((p) => p.claim.includes('主軸'));
  assert.equal(g.claim, '一生的主軸：表達、創新與挑戰規則');
  assert.match(g.because, /這張盤合「從兒格」（外格）的條件，外格不照一般的成敗看。$/);
  assert.ok(!m.points.some((p) => /先天條件好|有缺口/.test(p.claim)), JSON.stringify(m.points.map((p) => p.claim)));
  assert.deepEqual(lintMaster(m, { birthYear: 1954 }), []);
  // 虛構的四姨（1958/6/18 13:00 女）：羊刃格、破格，但合「專旺格」——不給「格局有缺口」的化解
  const b4 = mk(1958, 6, 18, 13);
  const { m: m4 } = card(b4, '四姨', 'old');
  assert.equal(geju(b4).status, '破格');
  assert.match(m4.verdict, /^四姨的命格局特殊，兩派看法不同：丙火像太陽、能量足，照扶抑法最需要「水」——.+；照外格看，反而要「火」。$/);
  assert.ok(!m4.remedies.some((r) => r.title === '化解：格局有缺口'));
  // 改照調候法（虛構的 1964/12/28 07:00 女，化水格：扶抑取土、外格取水、調候也先用水）：照改選的講，和外格就不算看法不同
  const wet = mk(1964, 12, 28, 7);
  assert.match(card(wet, '五姨', 'old').m.verdict, /^五姨的命格局特殊，兩派看法不同：.+照扶抑法最需要「土」——.+；照外格看，反而要「水」。$/);
  const wet2 = buildBazi({ date: { y: 1964, m: 12, d: 28 }, time: { h: 7, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null, ys: storedPick(wet, 'tiaohou') }, { gender: '女', today });
  const { m: m5 } = card(wet2, '五姨', 'old');
  assert.match(m5.verdict, /^五姨的命格局特殊：.+照改選的取法最需要「水」——.+；照外格看，一樣要「水」。$/);
  assert.deepEqual(lintMaster(m5, { birthYear: 1964 }), []);
  // 外格那一派也取同一個五行（虛構的 1995/8/12 07:00 女，化金格）：不說「看法不同」「反而」
  const { m: same } = card(mk(1995, 8, 12, 7), '你', 'work');
  assert.match(same.verdict, /^你的命格局特殊：乙木.+照扶抑法最需要「金」——.+；照外格看，一樣要「金」。$/);
});

test('大運叮嚀：現在順就叫人趁現在、現在有壓力講哪一年起鬆、後面才順講不用急、中間隔著壓力兩段都講；太老的段不講；沒出生年不寫歲數', () => {
  const L = (...a) => a.map(([startYear, endYear, w]) => ({ startYear, endYear, w }));
  assert.equal(yunClosing(L([2020, 2029, 'good'], [2030, 2039, 'good'], [2040, 2049, 'bad']), 2026, 1990), '2026–2039（36–49 歲）這 14 年走順運：想做的大事趁現在做，拼一下就有成果。', '連續順的接成一段，從今年算起');
  assert.equal(yunClosing(L([2020, 2029, 'bad'], [2030, 2039, 'good']), 2026, 1990), '2026–2029（36–39 歲）這 4 年壓力多一點：守住就是贏，2030 年（40 歲）起轉順。');
  assert.equal(yunClosing(L([2020, 2029, 'bad'], [2030, 2039, 'neutral']), 2026, 1990), '2026–2029（36–39 歲）這 4 年壓力多一點：守住就是贏，2030 年（40 歲）起就鬆一口氣。');
  assert.equal(yunClosing(L([2020, 2029, 'bad']), 2026, 1990), '2026–2029（36–39 歲）這 4 年壓力多一點：顧好身體和存款，守住就是贏。');
  // 這步大運今年就結束：講「今年」，不寫「2026–2026（36–36 歲）這 1 年」
  assert.equal(yunClosing(L([2017, 2026, 'bad'], [2027, 2036, 'good']), 2026, 1990), '今年壓力多一點：守住就是贏，2027 年（37 歲）起轉順。');
  assert.equal(yunClosing(L([2017, 2026, 'good'], [2027, 2036, 'bad']), 2026, 1990), '今年走順運：想做的大事趁現在做，拼一下就有成果。');
  assert.equal(yunClosing(L([2020, 2029, 'mixed'], [2030, 2039, 'bad'], [2040, 2049, 'good']), 2026, 1990), '2030–2039（40–49 歲）這 10 年壓力多一點，2040 年（50 歲）起轉順：現在先打底。', '好運之前隔著一段壓力：兩段都講，不能只叫人不用急');
  assert.equal(yunClosing(L([2020, 2029, 'mixed'], [2030, 2039, 'good'], [2040, 2049, 'bad']), 2026, 1990), '2030–2039（40–49 歲）這 10 年走順運：現在先打底，不用急。', '先順後壓力：講最近的順段');
  assert.equal(yunClosing(L([2020, 2029, 'mixed'], [2030, 2039, 'good']), 2026, 1960), '2030–2039（70–79 歲）這 10 年走順運：現在穩穩走，不用急。', '六十幾歲不講「先打底」');
  assert.equal(yunClosing(L([2020, 2029, 'mixed'], [2030, 2039, 'neutral'], [2040, 2049, 'good']), 2026, 1960), '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深，到老都穩。', '80 歲才開始的順運不講');
  assert.equal(yunClosing(L([2020, 2029, 'neutral'], [2030, 2039, 'bad']), 2026, 1990), '2030–2039（40–49 歲）這 10 年壓力多一點：趁現在多存糧，到時守住就是贏。');
  assert.equal(yunClosing(L([2020, 2029, 'bad'], [2030, 2039, 'good']), 2026, null), '2026–2029 這 4 年壓力多一點：守住就是贏，2030 年起轉順。', '沒出生年只寫年份');
  assert.equal(yunClosing([], 2026, 1990), '');
});

test('大運叮嚀：大運那一點已經講了哪一年轉運（said），叮嚀不再講那一年、改講那段運走到哪一年；格局那一點已經叫人把強項做深（deep）就不再講', () => {
  const L = (...a) => a.map(([startYear, endYear, w]) => ({ startYear, endYear, w }));
  // 2026-12-17 掃各年紀的盤：大運那一點「2027 年（51 歲）轉為順風運」，叮嚀又講「2027 年（51 歲）起轉順」，同一件事連看兩遍
  assert.equal(yunClosing(L([2017, 2026, 'bad'], [2027, 2036, 'good'], [2037, 2046, 'good']), 2026, 1976), '今年壓力多一點：守住就是贏，2027 年（51 歲）起轉順。', '沒給 said 照原句');
  assert.equal(yunClosing(L([2017, 2026, 'bad'], [2027, 2036, 'good'], [2037, 2046, 'good']), 2026, 1976, 'work', { said: 2027 }), '今年壓力多一點：守住就是贏，後面順到 2046 年（70 歲）。');
  assert.equal(yunClosing(L([2017, 2026, 'bad'], [2027, 2036, 'mixed']), 2026, 1976, 'work', { said: 2027 }), '今年壓力多一點：守住就是贏，撐過去就鬆一口氣。');
  // 現在平平、2027 年起順 30 年：講順到哪一年
  assert.equal(yunClosing(L([2017, 2026, 'neutral'], [2027, 2036, 'good'], [2037, 2046, 'good'], [2047, 2056, 'good']), 2026, 1970, 'work', { said: 2027 }), '接下來的順運走到 2056 年（86 歲）：現在穩穩走，不用急。');
  // 現在好壞參半、2028 年起壓力：講壓力到哪一年為止
  assert.equal(yunClosing(L([2018, 2027, 'mixed'], [2028, 2037, 'bad'], [2038, 2047, 'mixed']), 2026, 1990, 'work', { said: 2028 }), '接下來的壓力到 2037 年（47 歲）為止：趁現在多存糧，到時守住就是贏。');
  // 孩子一樣
  assert.equal(yunClosing(L([2018, 2027, 'bad'], [2028, 2037, 'good']), 2026, 2014, 'young', { said: 2028 }), '2026–2027（12–13 歲）這 2 年壓力多一點：顧好身體和功課，後面順到 2037 年（23 歲）。');
  assert.equal(yunClosing(L([2017, 2026, 'neutral'], [2027, 2036, 'good'], [2037, 2056, 'good']), 2026, 2016, 'young', { said: 2027 }), '接下來的順運走到 2056 年（40 歲）：現在先打底，不用急。');
  assert.equal(yunClosing(L([2018, 2027, 'neutral'], [2028, 2037, 'bad']), 2026, 2014, 'young', { said: 2028 }), '接下來的壓力到 2037 年（23 歲）為止：現在把身體和讀書的底子打好，到時穩得住。');
  // 大運那一點講的轉運是平平的那段、叮嚀講的是後面的順段：照原句
  assert.equal(yunClosing(L([2018, 2027, 'neutral'], [2028, 2037, 'mixed'], [2038, 2047, 'good']), 2026, 1990, 'work', { said: 2028 }), '2038–2047（48–57 歲）這 10 年走順運：現在先打底，不用急。');
  // 大運起伏不大：格局有缺口時那一點已經講「先把一兩個強項做深」；長輩不講「到老都穩」
  const flat = L([2020, 2029, 'mixed'], [2030, 2039, 'neutral']);
  assert.equal(yunClosing(flat, 2026, 1990), '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深，到老都穩。');
  assert.equal(yunClosing(flat, 2026, 1990, 'work', { deep: true }), '大運起伏不大：不靠衝刺靠累積，到老都穩。');
  assert.equal(yunClosing(flat, 2026, 2015, 'young'), '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深。');
  assert.equal(yunClosing(flat, 2026, 2015, 'young', { deep: true }), '大運起伏不大：不靠衝刺靠累積，一步一步來。');
  assert.equal(yunClosing(flat, 2026, 1945, 'old', { deep: true }), '大運起伏不大：身體顧好，日子就過得安穩。');
});

test('紫微叮嚀：大限照虛歲講、寫「大運」不寫「大限」；現在順或有壓力時講轉折（現在這十年的好壞已經是重點，不再講一次）', () => {
  const D = (cur, ...a) => a.map(([from, to, tone], i) => ({ from, to, tone, current: i === cur }));
  // 2026-12-13：以前叮嚀是「虛歲 34–43 歲這 10 年走順運」，和現在大限那一點（現在這十年（虛歲 34–43 歲）是順的十年）同一句。
  // 現在順：講好運走到幾歲、下一段是什麼；現在有壓力：講幾歲起鬆
  assert.equal(decadeClosing(D(1, [24, 33, 'bad'], [34, 43, 'good'], [44, 53, 'good'], [54, 63, 'mid'])), '大事趁虛歲 53 歲前做完：54 歲起運勢轉平。', '連續順的接成一段');
  assert.equal(decadeClosing(D(0, [34, 43, 'good'], [44, 53, 'bad'])), '大事趁虛歲 43 歲前做完：44 歲起壓力多一點，到時守住就是贏。');
  assert.equal(decadeClosing(D(0, [34, 43, 'good'], [44, 53, 'good'], [54, 63, 'good'])), '好運一路走到虛歲 63 歲：想做的大事趁現在做，拼一下就有成果。');
  assert.equal(decadeClosing(D(0, [66, 75, 'good'], [76, 85, 'good'])), '這步好運走得長：想做的大事趁現在做，拼一下就有成果。', '走到 80 歲以後不寫歲數');
  assert.equal(decadeClosing(D(0, [62, 71, 'bad'], [72, 81, 'good'])), '現在守住就是贏：虛歲 72 歲起轉順，到時放手做。');
  assert.equal(decadeClosing(D(0, [34, 43, 'bad'], [44, 53, 'mid'])), '現在顧好身體和存款：虛歲 44 歲起就鬆一口氣。');
  assert.equal(decadeClosing(D(0, [34, 43, 'bad'])), '這段運要穩著走：顧好身體和存款，守住就是贏。');
  assert.equal(decadeClosing(D(0, [23, 32, 'mid'], [33, 42, 'good'])), '虛歲 33–42 歲這 10 年走順運：現在先打底，不用急。');
  assert.equal(decadeClosing(D(0, [55, 64, 'mid'], [65, 74, 'good'])), '虛歲 65–74 歲這 10 年走順運：現在穩穩走，不用急。');
  assert.equal(decadeClosing(D(0, [66, 75, 'mid'], [76, 85, 'good'])), '大運起伏不大：不靠衝刺靠累積，把一兩個強項做深，到老都穩。', '虛歲 76 才開始的不講');
  assert.equal(decadeClosing(D(-1, [24, 33, 'good'])), '', '找不到現在這一步就不寫');
  for (const t of [decadeClosing(D(0, [62, 71, 'bad'], [72, 81, 'good'])), yunClosing([{ startYear: 2020, endYear: 2029, w: 'bad' }], 2026, 1990)]) assert.ok(!/大限/.test(t), t);
});

test('紫微讀盤版：命宮主星、格局和三方四正一起講、生年祿忌（宮名寫全）、強弱宮、現在的大限', () => {
  const z = buildZiwei({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 } }, { gender: '男', at: { y: 2026, m: 11, d: 28 } });
  const S = ziweiSummary(z);
  const m = ziweiMaster({ natalJi: { star: '天同', palace: '財帛' }, summary: S, mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(z)[0], birthYear: 1990 });
  // 先總評：三方四正煞星偏多、格局是吉格 → 「底子好、過程多磨」
  // 斷語講總評和個性，福氣和功課連做法留給三行結論（2026-12-15：以前斷語把三行標題接起來講一遍）
  assert.equal(m.verdict, '你的命底子好、過程多磨：命宮坐天機、天梁，聰明反應快、善於規劃與出點子。');
  // 大限四化算進來以後（V2 B5）：現在 34–43 歲平、44–53 歲辛苦、54–63 歲順。中間辛苦那十年也要講，不能只講後面的好運
  assert.deepEqual(S.decades.slice(3, 6).map((d) => [d.from, d.tone]), [[34, 'mid'], [44, 'bad'], [54, 'good']]);
  assert.equal(m.closing, '虛歲 44–53 歲這 10 年壓力多一點，虛歲 54 歲起轉順：現在先打底。');
  assert.equal(m.badge, '命宮天機天梁');
  // 逐點：命宮個性（原因是坐什麼星）→ 三方四正和格局一起講 → 生年祿忌 → 強弱宮 → 現在的大限
  assert.deepEqual(m.points.map((p) => p.claim).slice(0, 3), ['聰明反應快、善於規劃與出點子', '底子好，過程多磨練', '感情是福氣，錢是功課']);
  // 前兩點是斷語講的那兩句：完整解讀照樣列，三行結論不再列
  assert.deepEqual(m.points.slice(0, 3).map((p) => !!p.inVerdict), [true, true, false]);
  assert.equal(pickTop(m.points)[0].claim, '感情是福氣，錢是功課');
  assert.match(m.points[0].because, /坐的是天機、天梁。這組星也主：想太多時容易焦慮。/);
  assert.match(m.points[1].because, /煞星（帶來壓力的星）偏多；命宮格局是機月同梁（吉格）：/);
  assert.match(m.points[2].because, /化祿（好運、順利的記號）落在夫妻宮，化忌（卡關、放不下的記號）落在財帛宮/);
  assert.match(m.points[2].so, /^多投入在感情；錢方面，自動扣款存錢/);
  // 大限的歲數照紫微排法是虛歲：標明「虛歲」，不和年份後面的實歲混在一起
  assert.ok(m.points.some((p) => p.claim === '現在這十年（虛歲 34–43 歲）是平穩的十年' && /現在走到田宅宮，這一宮的三方四正加上這十年的四化，吉星、煞星差不多。/.test(p.because)));
  assert.ok(m.why.some((w) => /^身宮在遷移宮/.test(w.text)));
  assert.deepEqual(lintMaster(m, { birthYear: 1990 }), []);
});

test('生命靈數的老師解盤：主命數在九宮格空缺 → 從零練起，不同時給相反的建議；出現太多 → 小心過頭；天賦數空缺要刻意練；每一點都講怎麼算出來的', () => {
  const run = (date) => {
    const lp = lifePath(date);
    const g = grid(date);
    return numerologyMaster({ lp, grid: g, py: 6, meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: PERSONAL_YEAR, detail: LIFEPATH_DETAIL });
  };
  // 1990/8/15：33／6，九宮格空缺 2、3、4、6、7 → 主命數 6 空缺、天賦數 3 也空缺
  const a = run({ y: 1990, m: 8, d: 15 });
  assert.equal(a.verdict, '你是主命數 6「照顧者」，但它在生日數字裡空缺，課題要從零練起。');
  assert.match(a.points[0].because, /^生日的每個數字加起來是 33，再化成個位數得 6，就是主命數（代表這輩子的主要課題）/);
  assert.ok(!a.points.some((p) => /別把所有責任都扛在身上/.test(p.so || '')), '空缺時不給「別把責任都扛在身上」');
  const zero = a.points.find((p) => p.claim === '主命數 6 的課題要從零練起');
  assert.match(zero.because, /6 一個都沒有，是空缺數（九宮格裡沒出現的數字）/);
  assert.match(zero.so, /^練習承擔與關懷身邊的人；/);
  const talent = a.points.find((p) => p.claim === '天賦是「表達者」的能力');
  assert.match(talent.because, /兩位數是 33（天賦數）.+但 3 沒有出現在你的生日數字裡，要刻意練才出得來/);
  assert.ok(a.points.some((p) => p.claim === '事業線：有毅力與事業心' && /事業線 1-5-9/.test(p.because)));
  assert.ok(a.points.some((p) => p.claim === '今年是「家庭與責任的一年」'));
  // 細節不重複重點：天賦數空缺的 3 已經講過，不再列「缺 3」
  assert.ok(!a.why.some((w) => /^缺 3：/.test(w.text)));
  // 斷語講總評（主命數、空缺），三行結論講細節（天賦、連線、今年）：斷語講過的兩點不進三行結論（2026-12-15）
  assert.deepEqual(pickTop(a.points).map((p) => p.claim), ['天賦是「表達者」的能力', '事業線：有毅力與事業心', '今年是「家庭與責任的一年」']);
  // 叮嚀只講做法：斷語已經說「課題要從零練起」，叮嚀不再換句話講一次（12/13 收尾）；
  // 空缺那一點不進三行結論了，它的練法由叮嚀講
  assert.equal(a.closing, '不用怕，慢慢練：練習承擔與關懷身邊的人；練成了就是你的招牌。');
  assert.doesNotMatch(a.closing, /從零練起/);
  // 1940/4/4：22／4，4 出現 3 次 → 主命數太多
  const b = run({ y: 1940, m: 4, d: 4 });
  assert.match(b.verdict, /主命數 4「建構者」，4 又出現 3 次，特質太強，防過頭/);
  assert.ok(b.points.some((p) => p.claim === '4 的特質太強，防過頭' && /^4 在生日數字裡出現 3 次/.test(p.because)));
  // 斷語已經說「特質太強，防過頭」，叮嚀直接講兩面，不再從這句講起（12/13 收尾 3）；這一點不進三行結論，平衡的做法由叮嚀講
  assert.ok(!pickTop(b.points).some((p) => /特質太強|建構者/.test(p.claim)));
  assert.equal(b.closing, '不用壓掉它，用在對的地方是天賦、用過頭才是包袱：每週刻意做一件沒做過的小事，練習「計畫外也沒關係」。');
  assert.doesNotMatch(b.closing, /特質太強/);
  // 1982/3/14：28／10／1，1 出現 2 次 → 主命數正常，給一般的功課
  const c = run({ y: 1982, m: 3, d: 14 });
  assert.match(c.points[0].so, /學習聽別人的意見會更順/);
  // 一般的主命數：斷語連功課一起講（第 1 點不進三行結論）
  assert.equal(c.verdict, '你是主命數 1「開創者」：獨立、有主見、行動快，適合帶頭開路；學習聽別人的意見會更順。');
  assert.ok(!pickTop(c.points).some((p) => p.claim.startsWith('主命數')));
  for (const m of [a, b, c]) assert.deepEqual(lintMaster(m), []);
});

test('三個不同的盤（有時間的男生、有時間的女生、沒有時間的長輩），六種老師解盤都通過文案檢查（斷語一句、每點有原因、細節不重複重點）', () => {
  const T = { y: 2026, m: 11, d: 29 };
  const charts = [
    [{ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 } }, '男'],
    [{ date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null }, '女'],
    [{ date: { y: 1958, m: 3, d: 9 }, time: null, tz: 'Asia/Taipei', place: null }, '男'],
  ];
  for (const [inp, gender] of charts) {
    const natal = buildNatal(inp);
    const label = `${inp.date.y}-${inp.date.m}-${inp.date.d}`;
    const b = buildBazi(inp, { gender, today: T });
    const ys = yongShen(b);
    const g = geju(b);
    const cur = b.yun.list.find((d) => d.current);
    const next = b.yun.list[b.yun.list.indexOf(cur) + 1];
    const image = DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, '');
    const birthYear = b.birthYear;
    const bm = baziMaster({ ys, gejuStatus: g.status, dayun: { ganzhi: cur.ganzhi, tone: ganzhiTone(b, cur.ganzhi) }, dm: b.dayMaster, image, dom: dominantShishen(b), geju: g, nextYun: { ganzhi: next.ganzhi, startYear: next.startYear, tone: ganzhiTone(b, next.ganzhi) }, year: T.y, birthYear });
    assert.deepEqual(lintMaster(bm, { birthYear, year: T.y }), [], `${label} 八字`);
    assert.ok(bm.points.length >= 3, `${label} 八字至少三點`);
    for (let d = 24; d <= 30; d += 1) {
      const date = { y: 2026, m: 11, d };
      assert.deepEqual(lintMaster(dailyMaster(realDay(date, b, natal), { name: '媽媽', lucky: luckyItems({ date, bazi: b }), hours: hourGuide(date, b) })), [], `${label} 今天 11/${d}`);
    }
    const z = inp.time ? buildZiwei(inp, { gender, at: T }) : null;
    const L = buildLifeline({ bazi: b, ziwei: z, natal: null, birth: inp.date, today: T, gender });
    const M = monthsAhead({ bazi: b, ziwei: z, today: T });
    const spans = (pick) => inOrder(pick(M, 2), M).map((x) => `${x.start.m}/${x.start.d}～${x.end.m}/${x.end.d}`);
    const ym = yearMaster({ year: L.years[0].year, animal: b.zodiac.name, zodiacZhi: '子丑寅卯辰巳午未申酉戌亥'[b.zodiac.index], taisui: liunian(b, [T.y])[0].taisui, level: L.years[0].level, flat: L.years[0].flat, why: L.years[0].why, ziwei: !!z, goodYears: L.good.map((y) => y.year), hardMonths: spans(worstOf), goodMonths: spans(bestOf), birthYear });
    assert.deepEqual(lintMaster(ym, { birthYear, year: T.y }), [], `${label} 流年`);
    if (z) {
      const S = ziweiSummary(z);
      const jiOf = (list) => { const x = (list || []).find((m) => m.mutagen === '化忌'); return x ? { star: x.star, palace: x.palace } : null; };
      const zm = ziweiMaster({ natalJi: jiOf(S.mutagens), yearJi: S.year ? jiOf(S.year.mutagens) : null, year: T.y, summary: S, mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(z)[0] || null, birthYear });
      assert.deepEqual(lintMaster(zm, { birthYear, year: T.y }), [], `${label} 紫微`);
      assert.ok(zm.points.length >= 4, `${label} 紫微至少四點`);
    }
    const nm = numerologyMaster({ lp: lifePath(inp.date), grid: grid(inp.date), py: personalYearNumber(inp.date, T.y), meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: PERSONAL_YEAR, detail: LIFEPATH_DETAIL });
    assert.deepEqual(lintMaster(nm, { year: T.y }), [], `${label} 生命靈數`);
  }
});

test('年份後面括號實歲：給 birthYear（國曆出生年）才帶，沒給只寫年份、不猜歲數', () => {
  // 流年：斷語和第一點都是「2026（36 歲）丙午年」；好年份照先後排，每一年都帶歲數
  const base = { year: 2026, animal: '鼠', zodiacZhi: '子', taisui: ['沖太歲'], level: '守', goodYears: [2030, 2028], hardMonths: [] };
  const withAge = yearMaster({ ...base, birthYear: 1990 });
  const noAge = yearMaster(base);
  assert.match(withAge.verdict, /^2026（36 歲）丙午年沖太歲，/);
  assert.match(noAge.verdict, /^2026 丙午年沖太歲，/);
  assert.match(noAge.points[0].because, /^2026 丙午年看你的八字（干支喜忌、沖合、太歲）/);
  const best = (m) => m.points.find((p) => p.claim.startsWith('運勢最旺')).claim;
  assert.equal(best(withAge), '運勢最旺：2028（38 歲）、2030（40 歲）');
  assert.equal(best(noAge), '運勢最旺：2028、2030 年');
  assert.deepEqual(lintMaster(withAge, { birthYear: 1990 }), []);
  assert.deepEqual(lintMaster(noAge), []);
  // 檢查本身抓得到：沒帶歲數的版本拿出生年去檢查會被擋（兩邊都過的話，上面那條等於沒測）
  assert.ok(lintMaster(noAge, { birthYear: 1990 }).some((p) => p.startsWith('年份要括號歲數「2026」')));
  // 八字：五年內換運的年份
  const ys = { primary: '火', secondary: '木', avoid: ['水', '金'], strength: '身強', reasons: [] };
  const bz = (birthYear) => baziMaster({ ys, dayun: { ganzhi: '丁亥', tone: { gan: '喜', zhi: '忌', text: '' } }, nextYun: { ganzhi: '戊子', startYear: 2028, tone: { gan: '忌', zhi: '忌', text: '' } }, year: 2026, birthYear });
  const yunOf = (m) => m.points.find((p) => p.claim.startsWith('現在這十年'));
  assert.match(yunOf(bz(1990)).claim, /，2028 年（38 歲）轉為逆風運$/);
  assert.match(yunOf(bz(1990)).so, /2028 年（38 歲）前先存糧、打底。$/);
  assert.match(yunOf(bz(null)).claim, /，2028 年轉為逆風運$/);
  assert.deepEqual(lintMaster(bz(1990), { birthYear: 1990 }), []);
  // 紫微：流年化忌的年份（沒給年份時講「今年」）
  const zw = (birthYear) => ziweiMaster({ natalJi: { star: '太陰', palace: '財帛' }, yearJi: { star: '文昌', palace: '夫妻' }, year: 2026, birthYear });
  assert.equal(zw(1990).points[1].claim, '2026 年（36 歲）感情要多花心力');
  assert.match(zw(1990).points[1].because, /^2026 年（36 歲）的流年化忌（卡關的記號）是文昌，落在你的夫妻宮/);
  assert.equal(zw(null).points[1].claim, '2026 年感情要多花心力');
  assert.equal(ziweiMaster({ yearJi: { star: '文昌', palace: '夫妻' } }).points[0].claim, '今年感情要多花心力');
  // 歲數用國曆出生年（bazi.birthYear），不用立春年：1988/1/10 還沒過立春，年柱是 1987 丁卯，2026 年是 38 歲不是 39 歲
  const b = buildBazi({ date: { y: 1988, m: 1, d: 10 }, time: { h: 9, mi: 0 }, tz: 'Asia/Taipei', place: null }, { gender: '女', today: { y: 2026, m: 11, d: 29 } });
  assert.equal(b.pillarYear, 1987);
  const y88 = yearMaster({ year: 2026, animal: b.zodiac.name, zodiacZhi: '卯', taisui: ['破太歲'], level: '平', birthYear: b.birthYear });
  assert.match(y88.verdict, /^2026（38 歲）丙午年是你的平穩年：/);
  assert.equal(y88.points[1].because, '今年丙午，太歲在午（屬馬）；你屬兔，卯午相破（主計畫被打亂），叫破太歲。');
});

test('八字格局：「敗中有救」講成有破壞的字、也有化解的字，不和「平常」寫成同一句', () => {
  const ys = { primary: '火', secondary: '木', avoid: ['水', '金'], strength: '身強', reasons: [] };
  const info = GEJU_INFO.zhengguan;
  const run = (status) => baziMaster({ ys, geju: { name: info.name, status, info } });
  const pointOf = (m) => m.points.find((p) => p.claim === `一生的主軸：${info.core}`);
  assert.equal(pointOf(run('敗中有救')).because, '以月令（出生月份那個字）的十神定格，格局是正官格；命盤裡有破壞它的字，也有把它化解的字（敗中有救），結果還是成局。');
  assert.match(pointOf(run('平常')).because, /；命盤裡沒有特別幫它或破壞它的字（平常）。$/);
  assert.match(run('破格').points.find((p) => p.tone === 'bad').because, /但命盤裡有破壞它的字（破格），先天的優勢打了折扣/);
  for (const s of ['成格', '成中帶忌', '破格', '敗中有救', '平常']) assert.deepEqual(lintMaster(run(s)), [], s);
});

// 2026-12-13 起斷語不寫干支（看得到的結論不用術語，使用者要術語收起來），干支只寫在原因裡
test('今天：知道日干支就寫進原因（「今天壬子日沖…」），斷語不寫；不知道就寫「今天的地支」，不猜', () => {
  const f = { clash: ['生肖'], harmony: [], avoid: '水', primary: '火', shishen: '七殺', black: true, tianShen: '天刑', animal: '馬', zodiacIndex: 6 };
  const m = dailyMaster(day('守', { ...f, ganzhi: '壬子' }), { hours: HOURS });
  assert.equal(m.verdict, '今天宜守不宜攻：少衝、少吵、多休息。');
  assert.match(m.points[0].because, /^今天壬子日沖你的生肖（屬馬）/);
  assert.match(m.points[1].because, /^今天日干壬屬水，是你的忌神/);
  assert.match(m.points[2].because, /^今天日干壬對你的日主（八字裡代表你自己的字）是七殺/);
  assert.deepEqual(lintMaster(m), []);
  // 看家人：斷語開頭是名字
  const mom = dailyMaster(day('順', { ganzhi: '甲辰', clash: [], harmony: ['日支'], favor: '木', primary: '木', shishen: '正印', black: false, tianShen: '青龍', animal: '虎', zodiacIndex: 2 }), { name: '媽媽' });
  assert.match(mom.verdict, /^媽媽今天順，/);
  assert.match(mom.points[2].because, /^今天甲辰日和媽媽的日支（自己和另一半的位置）相合/);
  assert.match(dailyMaster(day('偏守', f)).points[0].because, /^今天的地支沖你的生肖/);
  // 真實的盤：寫進去的就是農民曆的日干支
  const bazi = buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei' }, { gender: '男', today: { y: 2026, m: 11, d: 26 } });
  for (const d of [24, 28]) {
    const date = { y: 2026, m: 11, d };
    const gz = almanac(date).ganzhi.day;
    const daily = realDay(date, bazi);
    assert.equal(daily.factors.ganzhi, gz);
    assert.ok(dailyMaster(daily).points.some((p) => p.because.startsWith(`今天${gz}日`)), `11/${d}`);
  }
});

test('今天：占星那一點接在八字後面、標明是第二家（同一個面向合成一段時用）；原因寫哪顆星碰到哪個點，看家人時用那個稱呼', () => {
  const items = [{ body: 'Moon', point: 'MC', angle: 60, v: 1.5 }, { body: 'Mars', point: 'Sun', angle: 90, v: -2 }];
  const sky = { system: '占星', role: 'main', dir: 'flat', mixed: true, score: -0.5, items };
  const f = { clash: [], harmony: [], black: false, tianShen: '', shishen: '正印', animal: '虎', zodiacIndex: 2 };
  const m = dailyMaster({ ...day('平', f, 'mixed'), sides: [sky] }, { name: '媽媽' });
  assert.deepEqual(m.points.map((p) => [p.claim, p.tone, !!p.second]), [['貴人到，宜請教、進修', 'good', false], ['工作看得見成果', 'good', true], ['防硬撐、防逞強', 'bad', true]]);
  assert.match(m.points[1].because, /^今天月亮和媽媽的本命天頂成六分相[^。]*，是順的角度；這個點[^。]+。$/);
  assert.match(m.points[2].because, /^今天火星和媽媽的本命太陽成四分相[^。]*，是有壓力的角度；這個點[^。]+。$/);
  // 不適合推新的事（平）：叫人把早就排定的做完，不叫人今天去送件
  assert.equal(m.points[1].so, '早就排定的報告、送件照走。');
  assert.equal(dailyMaster({ ...day('偏順', f), sides: [{ ...sky, dir: 'good', mixed: false }] }).points.find((p) => p.second).so, '報告、送件排今天。');
  // 沒有明顯的方向就不挑一條小的出來講
  assert.ok(!dailyMaster({ ...day('平', f, 'calm'), sides: [{ ...sky, mixed: false }] }).points.some((p) => p.second));
  assert.deepEqual(lintMaster(m), []);
});

test('每一種分支單獨跑都通過文案檢查（十神、刑害破、等級、犯太歲、身強弱、格局、大運、化忌宮位、紫微先天條件、生命靈數）；文字表每一句都是老師口吻', () => {
  // 不寫定論、不嚇人（docs/specs/teacher-voice.md）：lintMaster 不管這一條，這裡一起看
  const SCARY = /一定|必定|車禍|血光/;
  const texts = (m) => [m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...m.why.map((w) => w.text), ...m.remedies.flatMap((r) => [r.title, ...r.steps, r.note]), ...m.boosts].filter(Boolean);
  const check = (m, label, birthYear = null) => {
    assert.deepEqual(lintMaster(m, { birthYear }), [], label);
    for (const t of texts(m)) assert.doesNotMatch(t, SCARY, `${label}：${t}`);
  };
  // 今天：十種十神 × 四種刑害破 × 五個等級（平有兩種）
  for (const shishen of ['正印', '偏印', '正官', '七殺', '正財', '偏財', '食神', '傷官', '比肩', '劫財']) {
    for (const [type, pillar] of [['相刑', '日柱'], ['自刑', '生肖'], ['相害', '日柱'], ['相破', '生肖']]) {
      for (const [level, flat] of [['順'], ['偏順'], ['平', 'calm'], ['平', 'mixed'], ['偏守'], ['守']]) {
        const m = dailyMaster(day(level, { ganzhi: '乙卯', clash: [], harmony: [], avoid: null, favor: null, shishen, minor: { type, pillar }, black: false, tianShen: '金匱', animal: '雞', zodiacIndex: 9 }, flat), { hours: HOURS });
        assert.ok(m.points.some((p) => p.because.startsWith('今天乙卯日和你的') && p.because.includes(type)), `${shishen} ${type}：刑害破那一點沒有講到`);
        check(m, `今天 ${shishen} ${type} ${level}`);
      }
    }
  }
  // 流年：每一種犯太歲 × 每一個等級（2026 丙午年：屬馬值太歲又自刑、屬鼠沖、屬牛害、屬兔破、屬虎不犯）
  const TS = [['馬', '午', ['值太歲', '刑太歲'], 1990], ['鼠', '子', ['沖太歲'], 1996], ['牛', '丑', ['害太歲'], 1997], ['兔', '卯', ['破太歲'], 1999], ['虎', '寅', [], 1998]];
  for (const [animal, zodiacZhi, taisui, birthYear] of TS) {
    for (const level of ['順', '偏順', '平', '偏守', '守']) {
      check(yearMaster({ year: 2026, animal, zodiacZhi, taisui, level, goodYears: [2031], hardMonths: ['3/5～4/3', '6/5～7/6'], birthYear }), `流年 屬${animal} ${level}`, birthYear);
    }
  }
  // 八字：三種強弱 × 五種十神最多 × 五種格局狀態 × 九種大運喜忌（下一步運五年內換）
  const YS = {
    身強: { primary: '火', secondary: '木', avoid: ['水', '金'], strength: '身強', reasons: ['日主「壬水」生在申月：月令屬金，生扶日主，算「得令」。', '幫身的力量（比劫＋印）占 64%：身強。', '身強要洩耗：取「火」為主。'] },
    身弱: { primary: '金', secondary: '水', avoid: ['火', '土'], strength: '身弱', reasons: ['日主「壬水」生在午月：月令屬火，不幫日主，算「失令」。', '幫身的力量（比劫＋印）占 20%：身弱。'] },
    中和: { primary: '木', secondary: '火', avoid: ['土'], strength: '中和', reasons: [] },
  };
  for (const [strength, ys] of Object.entries(YS)) {
    for (const group of ['印', '比劫', '食傷', '財', '官殺']) {
      for (const status of ['成格', '成中帶忌', '破格', '敗中有救', '平常']) {
        for (const gan of ['喜', '忌', '平']) {
          for (const zhi of ['喜', '忌', '平']) {
            check(baziMaster({
              ys, dm: { gan: '壬', wx: '水' }, image: '像大江大海', dom: { group }, geju: { name: '偏印格', status, info: { core: '專精、偏門學問與獨到見解' } },
              dayun: { ganzhi: '丁亥', tone: { gan, zhi, text: '' } }, nextYun: { ganzhi: '戊子', startYear: 2029, tone: { gan: '忌', zhi: '忌', text: '' } }, year: 2026, birthYear: 1990,
            }), `八字 ${strength} ${group} ${status} ${gan}${zhi}`, 1990);
          }
        }
      }
    }
    // 沒有格局細節（舊的呼叫端只給狀態）
    for (const status of ['成格', '破格', '平常']) check(baziMaster({ ys, gejuStatus: status, dayun: { ganzhi: '丁亥', tone: { gan: '喜', zhi: '喜', text: '' } } }), `八字 ${strength} 只有${status}`);
  }
  // 紫微：十二宮的生年化忌、流年化忌
  for (const p of PALACE_SEQ) check(ziweiMaster({ natalJi: { star: '太陰', palace: p }, yearJi: { star: '文昌', palace: p }, year: 2026, birthYear: 1990 }), `紫微 化忌在${p}`, 1990);
  // 紫微：命宮三方四正 × 格局吉凶 × 生年祿忌的幾種組合
  const MUT = {
    同宮: [{ mutagen: '化祿', star: '太陽', palace: '夫妻' }, { mutagen: '化忌', star: '天同', palace: '夫妻' }],
    交叉: [{ mutagen: '化祿', star: '太陽', palace: '命宮' }, { mutagen: '化忌', star: '天同', palace: '父母' }],
    只有忌: [{ mutagen: '化忌', star: '天同', palace: '財帛' }],
    只有祿: [{ mutagen: '化祿', star: '太陽', palace: '官祿' }],
    沒有: [],
  };
  for (const mingTone of ['good', 'mid', 'bad', null]) {
    for (const pt of ['good', 'bad', 'mixed', null]) {
      for (const [k, mutagens] of Object.entries(MUT)) {
        const summary = {
          ming: { stars: ['紫微', '天府'], borrowed: k === '沒有', text: '有領袖氣質、穩重有擔當，自尊心強、重面子、喜歡掌控全局、做事要求面面俱到。耳根子軟，好話聽多了容易心軟。' },
          body: { palace: '官祿', text: '身宮在官祿宮：一生的重心在工作。' },
          mutagens, strong: ['父母', '官祿'], weak: ['命宮', '父母'],
          decades: [{ palace: '田宅', from: 34, to: 43, focus: '家庭與資產：買房置產。', tone: mingTone || 'mid', current: true }],
        };
        const pattern = pt ? { name: pt === 'good' ? '紫府同宮' : '祿逢空劫', tone: pt, text: pt === 'mixed' ? '' : '三方四正的星曜組成這個格局。' } : null;
        check(ziweiMaster({ natalJi: null, yearJi: { star: '廉貞', palace: '僕役' }, year: 2026, summary, mingTone, pattern, birthYear: 1990 }), `紫微 ${mingTone} ${pt} ${k}`, 1990);
      }
    }
  }
  // 生命靈數：1940～2010 年各挑幾天（主命數 1～9、空缺、過旺、有連線、沒有連線都會遇到）
  for (let y = 1940; y <= 2010; y += 7) {
    for (let mo = 1; mo <= 12; mo += 1) {
      for (const d of [1, 9, 18, 27]) {
        const date = { y, m: mo, d };
        check(numerologyMaster({ lp: lifePath(date), grid: grid(date), py: personalYearNumber(date, 2026), meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, pyText: PERSONAL_YEAR, detail: LIFEPATH_DETAIL }), `生命靈數 ${y}-${mo}-${d}`);
      }
    }
  }
  // 文字表（畫面也會直接拿來用，例如擇日的「日子改不了怎麼辦」）
  const tables = [
    ...Object.values(TAISUI_FIX).flatMap((x) => [x.plain, ...x.steps]),
    ...Object.values(JI_FIX),
    ...Object.values(ROLE_NEED).flatMap((x) => [x.what, x.how, ...x.act]),
    ...Object.values(ROLE_TOO_MUCH),
    ...Object.values(WX_BOOST).flatMap((x) => Object.values(x)),
    FIXED_DATE_FIX.title, ...FIXED_DATE_FIX.steps,
  ];
  for (const t of tables) {
    assert.deepEqual(voiceProblems(t), [], t);
    assert.doesNotMatch(t, SCARY, t);
  }
});

// ── 生命靈數看孩子、長輩（2026-12-16 用虛構的六歲小寶重現：流年「合作與耐心的一年：感情與夥伴關係是重點，別急」、
// 怎麼做「感情和夥伴關係多經營」；八十幾歲的人流年 8 寫「也是升遷加薪的機會」「爭取升遷、加薪」）
test('生命靈數看孩子、長輩：流年的說法和做法照年紀換（流年數不變），孩子的事業感情標明將來；人生時間軸同一套', () => {
  const KID_WORDS = /感情|伴侶|夥伴關係|升遷|加薪|轉職|換跑道|財務|踏實工作/;
  const OLD_WORDS = /升遷|加薪|轉職|換跑道|踏實工作/;
  const date = { y: 2020, m: 5, d: 5 };
  const lp = lifePath(date);
  const g = grid(date);
  for (let py = 1; py <= 9; py += 1) {
    const kidLine = personalYearText(py, 2020, 2026);
    const oldLine = personalYearText(py, 1945, 2026);
    assert.doesNotMatch(kidLine, KID_WORDS, `孩子流年 ${py}：${kidLine}`);
    assert.doesNotMatch(oldLine, OLD_WORDS, `長輩流年 ${py}：${oldLine}`);
    // 大人、沒有出生年：照原本的說法
    assert.equal(personalYearText(py, 1990, 2026), PERSONAL_YEAR[py]);
    assert.equal(personalYearText(py, null, 2026), PERSONAL_YEAR[py]);
    const base = { lp, grid: g, py, meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, detail: LIFEPATH_DETAIL };
    const kid = numerologyMaster({ ...base, name: '小寶', pyText: { [py]: kidLine }, life: 'young' });
    const old = numerologyMaster({ ...base, name: '阿嬤', pyText: { [py]: oldLine }, life: 'old' });
    const kp = kid.points.find((p) => /^今年是「/.test(p.claim));
    const op = old.points.find((p) => /^今年是「/.test(p.claim));
    assert.doesNotMatch(`${kp.claim}${kp.so}`, KID_WORDS, `孩子流年 ${py}：${kp.so}`);
    assert.doesNotMatch(`${op.claim}${op.so}`, OLD_WORDS, `長輩流年 ${py}：${op.so}`);
    assert.deepEqual(lintMaster(kid, { birthYear: 2020, year: 2026 }), [], `孩子流年 ${py}`);
    assert.deepEqual(lintMaster(old, { birthYear: 1945, year: 2026 }), [], `長輩流年 ${py}`);
  }
  const base = { lp, grid: g, py: 2, meanings: MEANINGS, missingText: MISSING_TEXT, manyText: MANY_TEXT, detail: LIFEPATH_DETAIL };
  const kid = numerologyMaster({ ...base, name: '小寶', pyText: { 2: personalYearText(2, 2020, 2026) }, life: 'young' });
  assert.match(kid.why[0].text, /^將來的工作：.+長大後的感情：/);
  assert.equal(kid.combos.find((c) => c.label === '工作與未來方向').why, '將來可以做的工作、現在先練什麼');
  const old = numerologyMaster({ ...base, name: '阿嬤', pyText: PERSONAL_YEAR, life: 'old' });
  assert.equal(old.combos.find((c) => c.label === '工作與未來方向').why, '擅長的領域、想找點事做時參考');
  // 大人版照舊（沒給年紀就是大人）
  const adult = numerologyMaster({ ...base, pyText: PERSONAL_YEAR });
  assert.equal(adult.points.find((p) => /^今年是「/.test(p.claim)).so, '多和人合作、耐心等時機，感情和夥伴關係多經營。');
  assert.match(adult.why[0].text, /^事業：/);
  // 人生時間軸：孩子每一年的流年數也是孩子的說法；滿 18 歲那年起換回大人版
  const T = { y: 2026, m: 12, d: 16 };
  const lines = buildLifeline({ birth: { y: 2009, m: 5, d: 5 }, today: T, years: 4 }).years.map((y) => ({ year: y.year, text: y.events.find((e) => e.system === '生命靈數').text }));
  for (const l of lines) {
    const py = personalYearNumber({ y: 2009, m: 5, d: 5 }, l.year);
    assert.equal(l.text, `流年數 ${py}：${l.year - 2009 < 18 ? personalYearText(py, 2009, l.year) : PERSONAL_YEAR[py]}`, String(l.year));
  }
  assert.ok(lines.some((l) => l.year - 2009 < 18) && lines.some((l) => l.year - 2009 >= 18), '要跨過 18 歲');
});
