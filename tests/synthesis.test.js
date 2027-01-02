// 綜合解讀的老師解盤：只採用兩個以上系統一致的說法、血型算半個系統、測驗當裁判、方向相反的照實講、
// 今年的好壞不點票（說法不同就兩邊都寫）、點名同一件事和這十年要兩家以上才算重點。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { synthesize, synthClosing, yearView } from '../js/core/synthesis.js';
import { buildReading } from '../js/core/reading.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { TRAIT_TEXT, THEMES, THEME_FIX, THEME_USE, PALACE_THEME, PILLAR_THEME, SHISHEN_YEAR, PERSONAL_YEAR_SIGNAL, GEJU_TAGS, RIASEC_TAG, TENSIONS } from '../js/core/synthesis-texts.js';
import { TAGS } from '../js/core/reading-texts.js';
import { GEJU_INFO } from '../js/core/geju.js';
import { lintMaster } from './helpers/copy-lint.js';
import { pickTop } from '../js/ui/master.js';
import { yearCells } from '../js/core/span-cells.js';
import { whyOf } from '../js/core/levels.js';
import { PEOPLE, chartsOf } from './helpers/people.js';

const INPUT = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const TODAY = { y: 2026, m: 11, d: 28 };
const full = () => buildReading({ natal: buildNatal(INPUT), bazi: buildBazi(INPUT, { gender: '男', today: TODAY }), ziwei: buildZiwei(INPUT, { gender: '男', at: TODAY }), birth: INPUT.date, maya: computeMaya(INPUT.date), today: TODAY, gender: '男', bloodType: 'O' });
const quizOf = (big5, riasec = {}) => ({ v: 1, big5: { E: 50, A: 50, C: 50, S: 50, O: 50, ...big5 }, riasec: { R: 50, I: 50, A: 50, S: 50, E: 50, C: 50, ...riasec } });
const empty = { year: [], career: [], loveStyle: [], loveFate: [], wealth: [], decade: [] };
/** 只用指定的「各系統說了什麼」和訊號組一份解讀（測規則用，不必排真的盤） */
const fake = (said, signals = {}) => ({ said, signals: { ...empty, ...signals } });
const texts = (m) => [m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...m.why.map((w) => w.text), ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...m.conflicts, ...m.singles.map((x) => x.text), ...Object.values(m.brief).flat().filter(Boolean)];

test('文字表齊全：13 個特質都有長處、盲點、兩步做法；主題都有化解和用法；對照表只對到存在的特質、主題、格局', () => {
  assert.deepEqual(Object.keys(TRAIT_TEXT).sort(), Object.keys(TAGS).sort());
  for (const [tag, t] of Object.entries(TRAIT_TEXT)) {
    for (const k of ['edge', 'risk', 'job', 'riskShort']) assert.ok(t[k], `${tag}.${k}`);
    assert.equal(t.fix.length, 2, tag);
  }
  for (const th of THEMES) {
    assert.equal(THEME_FIX[th].length, 2, th);
    assert.ok(THEME_USE[th], th);
  }
  for (const th of [...Object.values(PALACE_THEME), ...Object.values(PILLAR_THEME), ...Object.values(SHISHEN_YEAR).map((x) => x.theme), ...Object.values(PERSONAL_YEAR_SIGNAL).map((x) => x.theme)]) assert.ok(THEMES.includes(th), th);
  assert.deepEqual(Object.keys(GEJU_TAGS).sort(), Object.keys(GEJU_INFO).sort());
  for (const tags of [...Object.values(GEJU_TAGS), Object.values(RIASEC_TAG).filter(Boolean), TENSIONS.flatMap((t) => [t.a, t.b])]) for (const t of tags) assert.ok(TAGS[t], t);
});

test('綜合解讀的訊號：「幾個系統」算的是系統不是句子；今年每個系統都有好壞和點名的主題（附原因）；事業、感情、財運、這十年都整理出來', () => {
  const r = full();
  for (const t of r.ranked) {
    assert.equal(t.count, new Set(t.systems).size);
    assert.ok(t.sources.length >= t.count);
  }
  const ys = r.signals.year;
  assert.deepEqual(ys.map((s) => s.system), ['八字', '紫微', '占星', '生命靈數', '瑪雅']);
  for (const s of ys) {
    assert.ok(['good', 'bad', 'mixed', 'neutral'].includes(s.tone), s.system);
    for (const th of [...s.good, ...s.bad, ...s.focus]) {
      assert.ok(THEMES.includes(th), th);
      assert.ok(s.reasons[th], `${s.system} ${th} 要有原因`);
    }
  }
  // 1990-08-15 06:20 男：2026 丙午是壬水的偏財年（財星也是妻星），紫微流年化祿在財帛
  assert.ok(ys[0].good.includes('錢'));
  assert.equal(ys[0].reasons.錢, '丙午是偏財年');
  assert.equal(ys[1].reasons.錢, '流年化祿在財帛');
  assert.ok(r.signals.career.some((c) => c.source === '八字：偏印格'));
  assert.deepEqual(r.signals.wealth.map((w) => w.kind), ['zheng', 'zheng']);
  assert.deepEqual(r.signals.decade.map((d) => d.system), ['八字', '紫微']);
  assert.equal(r.signals.decade[0].next.startYear, 2028);
  // 沒有性別：八字的配偶星不判斷（男女看的星不同），紫微也排不出來
  const noGender = buildReading({ natal: buildNatal(INPUT), bazi: buildBazi(INPUT, { today: TODAY }), birth: INPUT.date, today: TODAY });
  assert.equal(noGender.signals.loveFate.length, 0);
});

test('完整的盤：斷語一句話（特質、適合的工作、今年）；重點逐點寫結論、為什麼（哪幾個系統、哪一項）、怎麼做；沒有任何空值', () => {
  const m = synthesize(full(), { year: 2026 });
  // 老師口吻（2026-12-12）：直接下斷語，不用「老師看你的整體命盤：」開場
  // 斷語不接今年（2026-12-13）：今年那一點在三行結論一定列，斷語再接一次是同一句看兩遍。
  // 今年只有一個答案（2026-12-22）：主要看八字、紫微，和人生時間軸同一個等級；占星看順列在依據裡參考
  assert.equal(m.verdict, '你命中最明顯的是「愛思考、會分析」和「會照顧人、重家庭」，宜做動腦分析、規劃，或照顧、幫助人的工作。');
  assert.ok(pickTop(m.points).some((p) => p.claim === '2026 年偏守：八字看要守，紫微沒有明顯的好壞'), '今年那一點在三行結論裡');
  // 存到紀錄的摘要沒有三行結論可以對照：照舊接今年
  assert.equal(m.summary, '你命中最明顯的是「愛思考、會分析」和「會照顧人、重家庭」，宜做動腦分析、規劃，或照顧、幫助人的工作；2026 年偏守：八字看要守，紫微沒有明顯的好壞。');
  assert.deepEqual(m.core, ['analytic', 'caring']);
  // 原因寫在每一點底下：不用再到依據裡找（使用者回饋：「感覺在唸標題，還要看依據裡面才會講」）
  assert.equal(m.points[0].claim, '最明顯的特質：「愛思考、會分析」');
  // 依據直接點名哪幾家、哪一項，不寫「3 個系統各自算」這種講程式怎麼算的字
  assert.match(m.points[0].because, /^占星（上升處女座）、八字（日主壬水）、紫微（命宮天機），三家同斷。好處是看得透、會抓重點/);
  assert.match(m.points[0].so, /挑「動腦分析、規劃」的/);
  assert.ok(m.points.some((p) => p.claim === '適合的工作方向：研究、分析、技術、規劃類工作' && /偏印格/.test(p.because)));
  assert.ok(m.points.some((p) => p.claim === '財運：正財型' && /八字和紫微都這樣看/.test(p.because)));
  const yp = m.points.find((p) => /^2026 年/.test(p.claim));
  assert.equal(yp.claim, '2026 年偏守：八字看要守，紫微沒有明顯的好壞');
  // 標題寫等級和哪一家怎麼看，最有機會的那件事放在怎麼做的開頭
  assert.match(yp.so, /^最有機會的是「錢」。財運順：/);
  // 為什麼：主要看的兩家寫依據（加減了哪幾條都看得到：兩喜、天剋地沖、值太歲、刑太歲加起來是要守），參考的接在後面，占星寫出哪幾天是什麼（X3）
  assert.match(yp.because, /^八字：流年丙午是「偏財」年（天干喜、地支喜）、天剋地沖（日支）、值太歲、刑太歲；紫微：流年化祿在財帛、化忌在僕役。參考：占星看順，木星 6\/30 起和你的太陽成合相（有機會），土星 2\/13 以前和你的太陽成梅花相位（有考驗）、2\/14 起成三分相（穩定）。/);
  assert.match(yp.because, /「錢」：八字（丙午是偏財年）、紫微（流年化祿在財帛）都點名有機會/);
  // 最多 6 點：換大運的提醒併進今年那一點
  assert.ok(m.points.length <= 6);
  assert.match(yp.because, /2028 年起換戊子大運，轉為辛苦/);
  // 細節只放只有一個系統提到的事，不重複重點
  assert.ok(m.why.every((w) => /^2026 年只有.+提到：/.test(w.text)));
  assert.deepEqual(lintMaster(m, { year: 2026 }), []);
  // 盲點的完整說法在標題，底下只列做法（不再把標題當第一步再說一次）
  assert.deepEqual(m.remedies.map((r) => r.title), ['盲點：想太多、做太慢，或用道理壓過別人的感受', '盲點：把別人的事當自己的事，常常委屈自己']);
  assert.ok(m.remedies.every((r) => r.steps.length === 2));
  assert.deepEqual(m.year, { level: '偏守', sure: 'mid', overall: 'bad', hotBad: [], hotGood: ['錢'], focus: ['家庭'] });
  for (const t of texts(m)) assert.ok(t && !/undefined|null|NaN/.test(t), t);
  assert.deepEqual(m.brief, {
    traits: ['愛思考、會分析', '會照顧人、重家庭'], fit: '宜做動腦分析、規劃，或照顧、幫助人的工作', lesson: '想太多、做太慢',
    fix: '先做出六十分的版本再修，不要等想清楚才動。', chance: ['錢'], care: [],
  });
  assert.equal(m.name, undefined);
  // 指名道姓
  assert.match(synthesize(full(), { year: 2026, name: '媽媽' }).verdict, /^媽媽命中最明顯的是/);
});

test('三行結論（#231）：斷語已經講了特質和工作方向，三行講斷語沒講的財運、感情、今年怎麼做（特質、工作方向留在完整解讀）', () => {
  const m = synthesize(full(), { year: 2026 });
  // 2026-12-15：以前第一行是「最明顯的特質：「愛思考、會分析」」、怎麼做是「工作挑「動腦分析、規劃」的」，斷語剛講過
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), ['財運：正財型', '感情：比較理性，緣分能自然發展', '2026 年偏守：八字看要守，紫微沒有明顯的好壞']);
  assert.ok(m.points.some((p) => p.claim === '最明顯的特質：「愛思考、會分析」' && p.inVerdict), '完整解讀照樣列特質');
  assert.ok(m.points.some((p) => p.claim.startsWith('適合的工作方向') && p.inVerdict));
  // 愛的方式是斷語點名過的特質：標題不再寫特質名稱，做法是那句話的後半
  const love = m.points.find((p) => p.claim.startsWith('感情'));
  assert.equal(love.so, '偶爾要多說出口；感情能自然發展，不用急。');
  // 斷語沒點名的特質照舊寫名稱
  const other = synthesize(fake([
    { system: '占星', source: '占星：太陽獅子座', tags: ['lead'] },
    { system: '八字', source: '八字：日主丙火', tags: ['lead'] },
  ], { loveStyle: [{ system: '占星', source: '金星', tags: ['romance'] }, { system: '紫微', source: '夫妻宮', tags: ['romance'] }] }), { year: 2026 });
  assert.ok(other.points.some((p) => p.claim === '感情裡「有魅力、桃花多」'), other.points.map((p) => p.claim).join('／'));
});

test('斷語接不接今年，看有沒有「今年」那一點：有就不接（三行結論已經列），沒有就照舊接；存紀錄的摘要一律接（2026-12-13）', () => {
  const none = synthesize(fake([]), { year: 2026, birthYear: 1990 });
  assert.ok(!none.points.some((p) => /^2026 年/.test(p.claim)), '沒有今年的訊號就沒有今年那一點');
  assert.equal(none.verdict, none.summary);
  assert.match(none.verdict, /；2026 年（36 歲）平：沒有明顯的好壞。$/, '今年只剩斷語會講，不能拿掉');
});

test('只有一個系統說的不寫進結論；血型性格算半個系統，和一個系統一起說還不夠', () => {
  const m = synthesize(fake([
    { system: '占星', source: '占星：太陽獅子座', tags: ['lead', 'creative'] },
    { system: '血型', source: '血型 O 型（流行文化）', tags: ['lead', 'social'] },
    { system: '八字', source: '八字：日主丙火', tags: ['lead', 'creative'] },
  ]), { year: 2026 });
  assert.deepEqual(m.core, ['lead', 'creative']);
  const half = synthesize(fake([
    { system: '占星', source: '占星：太陽獅子座', tags: ['lead'] },
    { system: '血型', source: '血型 O 型（流行文化）', tags: ['lead'] },
  ]), { year: 2026 });
  assert.deepEqual(half.core, []);
  assert.match(half.verdict, /命盤沒有兩家同斷的特質/);
  assert.equal(half.remedies.length, 0);
  assert.deepEqual(half.singles.map((x) => x.label), ['有主見、能帶頭']);
  assert.match(half.singles[0].text, /血型只算一半，不足兩家同斷/);
  // 血型和兩家一起說：寫「兩家同斷」、血型另外講，不把血型算成一家（不會出現「三家同斷」）
  assert.match(m.points[0].because, /^占星（太陽獅子座）、八字（日主丙火），兩家同斷，血型 O 型（流行文化）也這樣說。/);
});

test('測驗當裁判：命盤說有、測驗說不像的特質不寫成你的特質（事業的結論也不用），列在「說法不一致」', () => {
  const said = [
    { system: '占星', source: '占星：上升處女座', tags: ['analytic'] },
    { system: '紫微', source: '紫微：命宮天機', tags: ['analytic'] },
    { system: '生命靈數', source: '生命靈數 6', tags: ['caring'] },
    { system: '瑪雅', source: '瑪雅：銀河印記超頻紅月', tags: ['caring'] },
  ];
  const quiz = quizOf({ O: 20, A: 75 }, { I: 15, S: 70 });
  const m = synthesize(fake(said, { career: [{ system: '八字', source: '八字：偏印格', tags: ['analytic', 'independent'] }] }), { year: 2026, quiz });
  assert.deepEqual(m.core, ['caring']);
  assert.match(m.verdict, /最明顯的是「會照顧人、重家庭」/);
  assert.match(m.points[0].because, /^生命靈數 6、瑪雅（銀河印記超頻紅月），兩家同斷；測驗也說中/);
  assert.ok(m.conflicts.some((t) => /命盤說你「愛思考、會分析」（占星、紫微），測驗不像（研究型 15、開放性 20）/.test(t)));
  // 事業：分析型有三個系統，但測驗說不像，不拿來當結論
  assert.ok(!m.points.some((p) => /研究、分析、技術/.test(p.claim)));
  assert.ok(m.points.some((p) => /^適合的工作方向：教育、醫療、照顧/.test(p.claim)));
});

test('命盤沒有一致的特質：有測驗就先用測驗最明顯的兩項（標明是測驗說的）', () => {
  const m = synthesize(fake([{ system: '占星', source: '占星：太陽牡羊座', tags: ['lead', 'adventurous'] }]), { year: 2026, quiz: quizOf({ C: 90, S: 85 }, { C: 80 }) });
  assert.match(m.verdict, /先以測驗最明顯的「穩重踏實」「自律負責、守規矩」為準/);
  assert.ok(m.points.some((p) => p.claim === '測驗最明顯：「穩重踏實」' && /命盤上沒有兩家同斷的特質/.test(p.because)));
});

test('方向相反的特質兩邊都有人說：照實講；有測驗就看測驗偏哪邊，另一邊不寫成你的特質', () => {
  const said = [
    { system: '占星', source: '占星：太陽金牛座', tags: ['steady'] },
    { system: '八字', source: '八字：日主己土', tags: ['steady'] },
    { system: '紫微', source: '紫微：命宮破軍', tags: ['adventurous'] },
    { system: '生命靈數', source: '生命靈數 5', tags: ['adventurous'] },
  ];
  const plain = synthesize(fake(said), { year: 2026 });
  assert.ok(plain.conflicts.some((t) => /求穩和求變兩股力量都在/.test(t) && /以你自己的經驗為準/.test(t)));
  assert.equal(plain.core.length, 2);
  // 測驗兩邊都不算「不像」（求變一半一半）：比分數，偏穩
  const judged = synthesize(fake(said), { year: 2026, quiz: quizOf({ C: 85, S: 80, O: 50, E: 45 }) });
  assert.deepEqual(judged.core, ['steady']);
  assert.ok(judged.conflicts.some((t) => /測驗比較偏「穩重踏實」，以它為主/.test(t)));
  // 測驗直接說求變「不像」：走「測驗當裁判」那條，不再當成兩股力量
  const vetoed = synthesize(fake(said), { year: 2026, quiz: quizOf({ C: 85, S: 80, O: 30, E: 30 }) });
  assert.deepEqual(vetoed.core, ['steady']);
  assert.ok(vetoed.conflicts.some((t) => /命盤說你「愛冒險、求變化」（紫微、生命靈數），測驗不像/.test(t)));
  assert.ok(!vetoed.conflicts.some((t) => /兩股力量/.test(t)));
});

test('今年：兩個以上系統點名同一件事才是重點；同一個系統對同一件事又說好又說壞算「有變數」，不重複計', () => {
  const sig = (system, tone, good = [], bad = [], focus = []) => ({ system, tone, good, bad, focus, reasons: Object.fromEntries([...good, ...bad, ...focus].map((t) => [t, `${system}點名${t}`])) });
  const m = synthesize(fake([], {
    year: [sig('八字', 'bad', [], ['工作', '變動']), sig('紫微', 'neutral', ['錢'], ['工作']), sig('占星', 'bad'), sig('生命靈數', 'neutral', [], [], ['工作'])],
  }), { year: 2027 });
  assert.equal(m.year.overall, 'bad');
  assert.deepEqual(m.year.hotBad, ['工作']);
  assert.match(m.summary, /2027 年偏守：八字看要守，紫微沒有明顯的好壞。$/);
  assert.doesNotMatch(m.verdict, /2027/, '斷語不接今年（今年那一點已經講）');
  const yp = m.points.find((p) => /^2027 年/.test(p.claim));
  assert.equal(yp.tone, 'bad');
  assert.equal(yp.claim, '2027 年偏守：八字看要守，紫微沒有明顯的好壞');
  assert.match(yp.because, /「工作」：八字（八字點名工作）、紫微（紫微點名工作）都點名要小心/);
  assert.equal(yp.so, `最該花心思的是「工作」。${THEME_FIX.工作[0]}`);
  assert.deepEqual(m.remedies.map((r) => r.title), ['2027 年要小心：工作']);
  assert.deepEqual(m.remedies[0].steps, THEME_FIX.工作);
  // 只有一個系統點名的（八字的變動）放在細節
  assert.ok(m.why.some((w) => /^2027 年只有八字提到：變動要小心（八字點名變動）/.test(w.text)));
  const mixed = synthesize(fake([], { year: [sig('八字', 'good', ['感情'], ['感情']), sig('紫微', 'neutral', [], ['人際'])] }), { year: 2027 });
  assert.deepEqual(mixed.year.hotBad, []);
  assert.deepEqual(mixed.year.focus, []);
  assert.deepEqual([mixed.year.level, mixed.year.sure], ['偏順', 'mid']);
  assert.ok(mixed.points.some((p) => p.claim === '2027 年偏順：八字看順，紫微沒有明顯的好壞'));
  assert.ok(mixed.points.some((p) => /八字、紫微點到的事各不相同，沒有一件兩家同時點名/.test(p.because)));
});

test('財運、感情緣分、這十年：兩個系統一致才下結論，相反就列在「說法不一致」', () => {
  const agree = synthesize(fake([], {
    wealth: [{ system: '八字', kind: 'pian', source: '偏財星 2 個' }, { system: '紫微', kind: 'pian', source: '財帛宮偏財型' }],
    loveFate: [{ system: '八字', level: 'low', source: '財星不明顯' }, { system: '紫微', level: 'low', source: '夫妻宮三方四正偏辛苦' }],
    decade: [{ system: '八字', tone: 'good', source: '大運甲子（2020–2029）' }, { system: '紫微', tone: 'good', source: '官祿大限（35–44 歲）' }],
  }), { year: 2026 });
  assert.ok(agree.points.some((p) => p.claim === '財運：偏財有緣' && /八字：偏財星 2 個；紫微：財帛宮偏財型/.test(p.because)));
  assert.ok(agree.points.some((p) => p.claim === '感情：緣分要主動經營' && /八字財星不明顯、紫微夫妻宮三方四正偏辛苦，兩家同斷/.test(p.because)));
  // 紫微大限的歲數本來就是虛歲（傳統排法），標「虛歲」，免得和年份後面的實歲混看
  assert.ok(agree.points.some((p) => p.claim === '這十年整體順' && /八字甲子大運 2020–2029、紫微官祿大限（虛歲 35–44 歲）都看順/.test(p.because)));
  const clash = synthesize(fake([], {
    wealth: [{ system: '八字', kind: 'pian', source: '偏財星 2 個' }, { system: '紫微', kind: 'zheng', source: '財帛宮正財型' }],
    loveFate: [{ system: '八字', level: 'low', source: '財星不明顯' }, { system: '紫微', level: 'high', source: '夫妻宮三方四正偏吉' }],
    decade: [{ system: '八字', tone: 'good', source: '大運甲子' }, { system: '紫微', tone: 'bad', source: '官祿大限' }],
  }), { year: 2026 });
  assert.ok(!clash.points.some((p) => /^財運|^感情|^這十年/.test(p.claim)));
  assert.equal(clash.conflicts.length, 3);
  assert.ok(clash.conflicts.some((t) => /^財運：八字看是偏財.*紫微看是正財/.test(t)));
  // 一個說好、一個平平：不下結論，也不算互相矛盾
  const quiet = synthesize(fake([], { decade: [{ system: '八字', tone: 'good', source: '大運甲子' }, { system: '紫微', tone: 'neutral', source: '官祿大限' }] }), { year: 2026 });
  assert.ok(!quiet.points.some((p) => /^這十年/.test(p.claim)));
  assert.equal(quiet.conflicts.length, 0);
});

test('不知道出生時間：只有八字一家主要看的，照樣講得出今年；訊號都不明顯時寫「沒有明顯的好壞」，不會出現 undefined（2026-11-29 文案稽核抓到）', () => {
  // 1958-03-09 不知道時間：沒有紫微、上升。八字今年沒有明顯的好壞；占星看整年（上半年木星幫忙）、生命靈數列在依據裡參考，不影響等級
  const D = { date: { y: 1958, m: 3, d: 9 }, time: null, tz: 'Asia/Taipei', place: null, fold: null };
  const r = buildReading({ natal: buildNatal(D), bazi: buildBazi(D, { gender: '男', today: TODAY }), birth: D.date, maya: computeMaya(D.date), today: TODAY, gender: '男', bloodType: 'B' });
  const both = synthesize(r, { year: 2026, name: '爸爸' });
  const yb = both.points.find((p) => p.claim === '2026 年平：八字沒有明顯的好壞');
  assert.match(yb.because, /參考：占星看順，木星.+；生命靈數好壞參半，流年數 4。/);
  // 看別人的盤：各家的依據和好處的句子都用名字，不是「你」
  assert.ok(both.points.every((p) => !/你/.test(p.because.replace(/「[^」]*」/g, ''))), both.points.map((p) => p.because).join('／'));
  // 每一家都看不出好壞：占星一年裡總有一段看得出來，真的盤裡找不到，把這張盤的訊號調成都不明顯
  const quiet = { ...r, signals: { ...r.signals, year: r.signals.year.map((x) => ({ ...x, tone: 'neutral' })) } };
  const m = synthesize(quiet, { year: 2026, name: '爸爸' });
  assert.deepEqual([m.year.level, m.year.sure, m.year.overall], ['平', null, 'calm']);
  assert.match(m.summary, /2026 年平：八字沒有明顯的好壞。$/);
  assert.doesNotMatch(m.verdict, /明顯的好壞/, '斷語和今年那一點不逐字重複（12/13 截圖：爸爸的盤看了兩遍）');
  assert.doesNotMatch(m.points.find((p) => p.scale === 'year').because, /參考：/, '參考的幾家都沒有方向就不列');
  for (const t of [...texts(both), ...texts(m)]) assert.doesNotMatch(t, /undefined|null|NaN/, t);
});

/** 只有整體好壞、沒有點名哪件事的今年訊號 */
const says = (...list) => ({ year: list.map(([system, tone]) => ({ system, tone, text: `${system}的依據`, good: [], bad: [], focus: [], reasons: {} })) });
const yearOf = (m) => m.points.find((p) => p.scale === 'year');

test('今年只有一個答案（2026-12-22）：等級看八字、紫微，和人生時間軸同一個判法；占星、生命靈數、瑪雅列在依據裡，不影響等級', () => {
  const run = (...list) => synthesize(fake([], says(...list)), { year: 2027, birthYear: 1990 });
  const T = [
    [['八字', 'good'], ['紫微', 'good'], '順：八字、紫微都看順', 'good', 'high'],
    [['八字', 'good'], ['紫微', 'neutral'], '偏順：八字看順，紫微沒有明顯的好壞', 'good', 'mid'],
    [['八字', 'good'], ['紫微', 'mixed'], '偏順：八字看順，紫微好壞參半', 'good', 'mid'],
    [['八字', 'good'], ['紫微', 'bad'], '平：八字看順，紫微看要守', 'mixed', 'low'],
    [['八字', 'mixed'], ['紫微', 'neutral'], '平：八字好壞參半，紫微沒有明顯的好壞', 'mixed', null],
    [['八字', 'neutral'], ['紫微', 'neutral'], '平：八字、紫微都沒有明顯的好壞', 'calm', null],
    [['八字', 'bad'], ['紫微', 'neutral'], '偏守：八字看要守，紫微沒有明顯的好壞', 'bad', 'mid'],
    [['八字', 'bad'], ['紫微', 'bad'], '守：八字、紫微都看要守', 'bad', 'high'],
  ];
  for (const [b, z, word, overall, sure] of T) {
    const m = run(b, z);
    assert.equal(yearOf(m).claim, `2027 年（37 歲）${word}`);
    assert.deepEqual([m.year.overall, m.year.sure], [overall, sure], word);
    assert.ok(pickTop(m.points).includes(yearOf(m)), '今年那一點一定在三行結論裡');
    assert.equal(yearOf(m).tone, overall === 'good' || overall === 'bad' ? overall : 'info', word);
  }
  // 八字看要守、參考的三家都看順：以前標題寫「：八字看辛苦，占星、生命靈數、瑪雅看順」，人生時間軸寫「偏守」。
  // 現在同一個答案，參考的列在依據裡；只有一家看要守，叮嚀留一件事去做
  const main = run(['八字', 'bad'], ['紫微', 'neutral'], ['占星', 'good'], ['生命靈數', 'good'], ['瑪雅', 'mixed']);
  assert.equal(yearOf(main).claim, '2027 年（37 歲）偏守：八字看要守，紫微沒有明顯的好壞');
  assert.match(yearOf(main).because, /^八字：八字的依據；紫微：紫微的依據。參考：占星看順，占星的依據；生命靈數看順，生命靈數的依據；瑪雅好壞參半，瑪雅的依據。/);
  assert.equal(main.closing, '今年穩著走：機會來了挑一件做，其餘守住。');
  assert.equal(run(['八字', 'bad'], ['紫微', 'bad'], ['占星', 'good']).closing, '今年穩著走：不冒進、不硬撐，守住就是贏。');
  // 沒有出生時間、性別就只有八字：一樣有答案，最多到「偏」
  assert.equal(yearOf(run(['八字', 'good'], ['占星', 'bad'])).claim, '2027 年（37 歲）偏順：八字看順');
  // 沒有哪件事被兩家點名：怎麼做跟著今年的好壞講（以前八字、紫微都看要守的年份也寫「照平常的步調就好」）
  assert.match(yearOf(run(['八字', 'bad'], ['紫微', 'bad'])).so, /^大事多準備、留餘地；/);
  assert.match(yearOf(run(['八字', 'neutral'], ['紫微', 'neutral'])).so, /^照平常的步調就好；/);
});

test('今年只有一個答案：五家各種組合，參考的三家怎麼說都不改等級；標題寫得出主要兩家怎麼看、不超過 40 字；參考的有方向就看得到', () => {
  const T = ['good', 'bad', 'mixed', 'neutral'];
  let seen = 0;
  for (const b of T) for (const z of T) {
    const base = yearView(says(['八字', b], ['紫微', z]).year);
    for (const a of T) for (const n of T) for (const y of T) {
      const list = [['占星', a], ['八字', b], ['生命靈數', n], ['紫微', z], ['瑪雅', y]];
      const label = list.map(([s2, t]) => `${s2}${t}`).join(' ');
      const m = synthesize(fake([], says(...list)), { year: 2027, birthYear: 1926 });
      assert.deepEqual([m.year.level, m.year.sure, m.year.overall], [base.level, base.sure, base.overall], label);
      const yp = yearOf(m);
      assert.match(yp.claim, /八字/, label);
      assert.match(yp.claim, /紫微/, label);
      assert.doesNotMatch(yp.claim, /占星|生命靈數|瑪雅/, label);
      assert.ok(yp.claim.length <= 40, `${label}：${yp.claim}`);
      for (const [who, t] of [['占星', a], ['生命靈數', n], ['瑪雅', y]]) {
        assert.equal(new RegExp(`參考：.*${who}(看順|看要守|好壞參半)`).test(yp.because), t !== 'neutral', `${label}：${yp.because}`);
      }
      seen += 1;
    }
  }
  assert.equal(seen, 1024);
});

test('今年只有一個答案：和運勢「今年」那一格同一個等級、同一個把握、同一句為什麼；沒有出生時間只剩八字，把握最高到「普通」', () => {
  for (const [who, p] of Object.entries(PEOPLE)) {
    const c = chartsOf(p, TODAY);
    const r = buildReading({ ...c, birth: p.date, maya: computeMaya(p.date), today: TODAY, bloodType: '' });
    const v = yearView(r.signals.year);
    const cell = yearCells({ ...c, today: TODAY })[0].verdict;
    assert.deepEqual([v.level, v.dir, v.sure, v.flat], [cell.level, cell.dir, cell.sure, cell.flat], who);
    assert.equal(whyOf(v), whyOf(cell), who);
    const m = synthesize(r, { year: TODAY.y, birthYear: p.date.y });
    assert.match(yearOf(m).claim, new RegExp(`^2026 年（${TODAY.y - p.date.y} 歲）${v.level}`), who);
    // 三年內換大運、點名的事都不能蓋掉等級：斷語、存紀錄的摘要講的是同一個
    assert.ok(m.summary.includes(`2026 年（${TODAY.y - p.date.y} 歲）${v.level}：`), `${who}：${m.summary}`);
    if (!p.time) assert.notEqual(v.sure, 'high', who);
    assert.equal(v.sides.filter((s) => s.role === 'main').length, p.time ? 2 : 1, who);
  }
});

test('文案檢查：三種常見的盤（有時間的男生、有時間的女生、不知道時間的長輩）斷語一句話、每一點都有原因、細節不重複重點', () => {
  const T = { y: 2026, m: 11, d: 29 };
  const cases = [
    [{ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null }, '男'],
    [{ date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null }, '女'],
    [{ date: { y: 1958, m: 3, d: 9 }, time: null, tz: 'Asia/Taipei', place: null, fold: null }, '男'],
  ];
  for (const [I, g] of cases) {
    const r = buildReading({ natal: buildNatal(I), bazi: buildBazi(I, { gender: g, today: T }), ziwei: I.time ? buildZiwei(I, { gender: g, at: T }) : null, birth: I.date, maya: computeMaya(I.date), today: T, gender: g, bloodType: 'A' });
    for (const quiz of [null, quizOf({ C: 85, A: 70 }, { I: 80, S: 65 })]) {
      // 畫面會傳國曆出生年（bazi.birthYear）：給了就要每個年份都帶歲數，沒給（資料不完整）也要過其他規則
      for (const birthYear of [null, I.date.y]) {
        const m = synthesize(r, { year: 2026, quiz, birthYear });
        assert.deepEqual(lintMaster(m, { birthYear, year: 2026 }), [], `${I.date.y}-${I.date.m}-${I.date.d}${quiz ? '（有測驗）' : ''}${birthYear ? '（給出生年）' : ''}`);
        assert.ok(m.points.length >= 3 && m.points.length <= 6);
      }
    }
  }
});

test('年份帶實歲（使用者 2026-12-12：「年份會發生的事情，都括弧幾歲」）：今年、換大運的年份、大運期間都括號歲數，紫微大限標虛歲；沒給出生年就只寫年份', () => {
  const r = full();
  const m = synthesize(r, { year: 2026, birthYear: 1990 });
  assert.match(m.summary, /；2026 年（36 歲）偏守：八字看要守，紫微沒有明顯的好壞。$/);
  const yp = m.points.find((p) => /^2026 年/.test(p.claim));
  assert.equal(yp.claim, '2026 年（36 歲）偏守：八字看要守，紫微沒有明顯的好壞');
  // 換大運的年份寫那一年的實歲（和人生時間軸同一個算法）：1990 年生，2028 年 38 歲
  assert.match(yp.because, /2028 年（38 歲）起換戊子大運，轉為辛苦/);
  assert.match(yp.so, /2028 年（38 歲）前先存糧、打底/);
  assert.ok(m.why.length && m.why.every((w) => /^2026 年（36 歲）只有.+提到：/.test(w.text)));
  assert.match(yp.so, /^最有機會的是「錢」。/);
  assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2026 }), []);
  // 沒給出生年：只寫年份、不猜歲數；同一份字拿出生年去檢查會被抓到（證明檢查真的有在看年份）
  const plain = synthesize(r, { year: 2026 });
  assert.match(plain.summary, /；2026 年偏守：八字看要守，紫微沒有明顯的好壞。$/);
  assert.doesNotMatch([plain.verdict, ...plain.points.map((p) => `${p.claim}${p.because}${p.so}`)].join(''), /\d 歲）/);
  assert.deepEqual(lintMaster(plain, { year: 2026 }), []);
  assert.ok(lintMaster(plain, { birthYear: 1990 }).some((p) => p.startsWith('年份要括號歲數「2026」')));
  // 這十年：八字大運的期間帶實歲；紫微大限的歲數是虛歲（傳統排法），標「虛歲」不混用
  const dec = synthesize(fake([], { decade: [{ system: '八字', tone: 'bad', source: '大運甲子（2020–2029）' }, { system: '紫微', tone: 'bad', source: '官祿大限（35–44 歲）' }] }), { year: 2026, birthYear: 1990 });
  const dp = dec.points.find((p) => p.claim === '這十年以守為主');
  assert.equal(dp.because, '八字甲子大運 2020–2029（30–39 歲）、紫微官祿大限（虛歲 35–44 歲）都看辛苦。');
  assert.deepEqual(lintMaster(dec, { minPoints: 1, birthYear: 1990, year: 2026 }), []);
  // 說法相反、列在「說法不一致」的也一樣帶歲數
  const clash = synthesize(fake([], { decade: [{ system: '八字', tone: 'good', source: '大運甲子（2020–2029）' }, { system: '紫微', tone: 'bad', source: '官祿大限（35–44 歲）' }] }), { year: 2026, birthYear: 1990 });
  assert.equal(clash.conflicts[0], '這十年：八字甲子大運 2020–2029（30–39 歲）看順、紫微官祿大限（虛歲 35–44 歲）看辛苦，兩家說法相反；逐年的細節看「人生時間軸」。');
});

test('老師叮嚀（口吻範本的收尾安撫）：依今年幾家看好壞、兩家點名要小心的事、三年內換運組；壞的照講，叮嚀講怎麼守、哪一年轉；今年的好壞三行結論已經講了，叮嚀不再判一次', () => {
  const yun = (tone, startYear) => ({ next: { tone, startYear } });
  const by = 1990;
  assert.equal(synthClosing({ overall: 'bad', hotBad: [{ theme: '錢' }], birthYear: by }), '錢守緊一點：其他照步調走，守住就是贏。');
  // 不寫「大決定多想一步」：這十年宜守成那一點的做法就是它，那點進三行結論時會重講
  assert.equal(synthClosing({ overall: 'bad', birthYear: by }), '今年穩著走：不冒進、不硬撐，守住就是贏。');
  assert.equal(synthClosing({ overall: 'bad', hotBad: [{ theme: '身體' }], nextYun: yun('good', 2028), birthYear: by }), '身體先顧好：守住就是贏，2028 年（38 歲）起再放手做。');
  assert.equal(synthClosing({ overall: 'good', birthYear: by }), '想做的事趁今年做：拼一下就有成果。');
  assert.equal(synthClosing({ overall: 'good', nextYun: yun('bad', 2029), birthYear: by }), '想做的事趁今年做：2029 年（39 歲）起要開始守。');
  // 八字、紫微只有一家這樣說（偏順、偏守）：做法講得輕一點
  assert.equal(synthClosing({ overall: 'bad', sure: 'mid', birthYear: by }), '今年穩著走：機會來了挑一件做，其餘守住。');
  assert.equal(synthClosing({ overall: 'good', sure: 'mid', birthYear: by }), '想做的事趁今年做：一次做一件，留點餘力。');
  // 要守的一年後面接著要守的大運：講哪一年起；兩家點名要小心的事照樣先講
  assert.equal(synthClosing({ overall: 'bad', sure: 'mid', nextYun: yun('bad', 2028), birthYear: by }), '今年穩著走、多存糧：2028 年（38 歲）起要開始守。');
  assert.equal(synthClosing({ overall: 'bad', nextYun: { next: { tone: 'bad', startYear: 2028, start: { y: 2028, m: 8, d: 10 } } }, birthYear: by, year: 2028 }), '趁現在多存糧：今年 8/10 起要開始守。');
  assert.equal(synthClosing({ overall: 'bad', hotBad: [{ theme: '錢' }], nextYun: yun('bad', 2028), birthYear: by }), '錢守緊一點：其他照步調走，守住就是贏。');
  assert.equal(synthClosing({ overall: 'mixed', hotBad: [{ theme: '人際' }], birthYear: by }), '說話留三分：順的事趁勢做。');
  assert.equal(synthClosing({ overall: 'mixed', birthYear: by }), '順的事趁勢做，卡住的事先放慢。');
  // 好壞參半又快換運：講到時候怎麼做（以前一律是上面那一句，288 位虛構人物有 69 位一字不差）
  assert.equal(synthClosing({ overall: 'mixed', nextYun: yun('bad', 2028), birthYear: by }), '推得動的事趁今年做：2028 年（38 歲）起要開始守。');
  assert.equal(synthClosing({ overall: 'mixed', nextYun: yun('good', 2028), birthYear: by }), '卡住的事先放慢：2028 年（38 歲）起再放手做。');
  assert.equal(synthClosing({ overall: 'mixed', nextYun: { next: { tone: 'bad', startYear: 2028, start: { y: 2028, m: 8, d: 10 } } }, birthYear: by, year: 2028 }), '推得動的事趁今年 8/10 前做：之後要開始守。');
  assert.equal(synthClosing({ overall: 'calm', nextYun: yun('good', 2028), birthYear: by }), '先把本事練好：2028 年（38 歲）起就用得上。');
  // 換運時已經 50 歲以上：不叫人「先把本事練好」
  assert.equal(synthClosing({ overall: 'calm', nextYun: yun('good', 2027), birthYear: 1965 }), '照步調穩穩走：2027 年（62 歲）起再放手做。');
  assert.equal(synthClosing({ overall: 'calm', nextYun: yun('bad', 2028), birthYear: by }), '趁現在多存糧：2028 年（38 歲）起要開始守。');
  assert.equal(synthClosing({ overall: 'calm', birthYear: by }), '把強項做深就好：不用急，穩穩累積。');
  // 沒給出生年：年份照寫、不補歲數（和斷語同一個規則）
  assert.equal(synthClosing({ overall: 'calm', nextYun: yun('bad', 2028) }), '趁現在多存糧：2028 年起要開始守。');
  // 每一種要小心的主題都有一句守法（12 個主題）
  for (const theme of Object.keys(THEME_FIX)) {
    const c = synthClosing({ overall: 'bad', hotBad: [{ theme }], birthYear: by });
    assert.match(c, /^[^今：]+：其他照步調走，守住就是贏。$/, theme);
  }
  // 真的盤：叮嚀跟著算出來的結果走，也過文案檢查（長度、術語、猜測語）
  const m = synthesize(full(), { name: '你', year: 2026, birthYear: 1990 });
  const OPEN = { good: /^想做的事趁今年做：/, bad: /守住就是贏|其餘守住|^今年穩著走、多存糧：/, mixed: /順的事趁勢做|推得動的事趁|卡住的事先放慢/, calm: /^(先把本事練好|照步調穩穩走|趁現在多存糧|把強項做深就好)：/ };
  assert.match(m.closing, OPEN[m.year.overall], `今年${m.year.overall}`);
  // 叮嚀不從今年的好壞講起（12/13 截圖：三行結論「2026 年（36 歲）整體偏順」，叮嚀又說「今年順：」）
  for (const overall of ['bad', 'good', 'mixed', 'calm']) {
    for (const nextYun of [null, yun('good', 2028), yun('bad', 2028)]) {
      const c = synthClosing({ overall, nextYun, birthYear: by });
      assert.doesNotMatch(c, /今年(順|平穩|好壞參半|最要緊)/, `${overall} ${nextYun ? nextYun.next.tone : '不換運'}：${c}`);
      assert.doesNotMatch(c, /轉順/, `${overall}：換運那一年只講到時候怎麼做：${c}`);
    }
  }
  assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2026 }), []);
});

test('年底（今年的流年剩不到三個月）的叮嚀不叫人「趁今年做」「今年穩著走」：改寫到過年前，後面接換運那一年也不漏掉中間那一年', () => {
  // 2026-12-27 排圖卡時發現：12 月底還寫「想做的事趁今年做：拼一下就有成果」，月曆上只剩四天
  const yun = (tone, startYear, start = null) => ({ next: { tone, startYear, ...(start ? { start } : {}) } });
  const late = (o) => synthClosing({ birthYear: 1990, late: true, ...o });
  assert.equal(late({ overall: 'good' }), '想做的事趁過年前做：拼一下就有成果。');
  assert.equal(late({ overall: 'good', sure: 'mid' }), '想做的事趁過年前做：一次做一件，留點餘力。');
  assert.equal(late({ overall: 'good', nextYun: yun('bad', 2029) }), '想做的事趁現在做：2029 年（39 歲）起要開始守。');
  assert.equal(late({ overall: 'bad' }), '過年前穩著走：不冒進、不硬撐，守住就是贏。');
  assert.equal(late({ overall: 'bad', sure: 'mid' }), '過年前穩著走：機會來了挑一件做，其餘守住。');
  // 中間隔一年才換運：不能寫「過年前…：2028 年起…」，2027 年怎麼辦就沒講到
  assert.equal(late({ overall: 'bad', nextYun: yun('good', 2028) }), '先穩著走：守住就是贏，2028 年（38 歲）起再放手做。');
  assert.equal(late({ overall: 'bad', sure: 'mid', nextYun: yun('bad', 2028) }), '趁現在多存糧：2028 年（38 歲）起要開始守。');
  assert.equal(late({ overall: 'mixed', nextYun: yun('bad', 2028) }), '推得動的事趁現在做：2028 年（38 歲）起要開始守。');
  // 每一種組合都不寫「趁今年」「今年穩著走」；年中（沒有 late）照舊
  for (const overall of ['bad', 'good', 'mixed', 'calm']) {
    for (const sure of ['high', 'mid']) {
      for (const nextYun of [null, yun('good', 2028), yun('bad', 2028)]) {
        for (const who of [{}, { kid: true, birthYear: 2015 }, { old: true, birthYear: 1950 }]) {
          const c = late({ overall, sure, nextYun, ...who });
          assert.doesNotMatch(c, /趁今年|今年穩著走/, `${overall} ${sure} ${JSON.stringify(nextYun)}：${c}`);
          assert.ok([...c].length <= 34, c);
        }
      }
    }
  }
  // 綜合解讀整份：傳了 late，叮嚀才會換
  const o = { name: '你', year: 2026, birthYear: 1990 };
  const [mid, end] = [synthesize(full(), o), synthesize(full(), { ...o, late: true })];
  assert.match(mid.closing, /今年|趁勢|起/);
  assert.doesNotMatch(end.closing, /趁今年|今年穩著走/);
  assert.deepEqual(lintMaster(end, { birthYear: 1990, year: 2026 }), []);
});

test('換大運那一點進了三行結論，叮嚀就不再報換運那一年（2026-12-15 大範圍掃描：特質那點不進三行之後，換大運那點常擠進三行，叮嚀又講一次同一年）', () => {
  const T = { y: 2026, m: 12, d: 12 };
  const run = (input, gender) => {
    const bazi = buildBazi(input, { gender, today: T });
    const r = buildReading({ natal: buildNatal(input), bazi, ziwei: buildZiwei(input, { gender, at: T }), birth: input.date, maya: computeMaya(input.date), today: T, gender, bloodType: 'A' });
    return { m: synthesize(r, { year: 2026, birthYear: bazi.birthYear }), by: bazi.birthYear };
  };
  const at = (y, mo, d, h, mi) => ({ date: { y, m: mo, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
  // 今年要穩、2027 年換好運：三行結論第三行就是換運那一年，叮嚀只講今年怎麼守
  const a = run(at(1962, 10, 22, 2, 43), '女');
  assert.deepEqual(pickTop(a.m.points).map((p) => p.claim).slice(1), ['2026 年（64 歲）守：八字、紫微都看要守', '2027 年（65 歲）起換大運，運勢轉順']);
  assert.equal(a.m.closing, '今年穩著走：不冒進、不硬撐，守住就是贏。');
  assert.deepEqual(lintMaster(a.m, { birthYear: a.by, year: 2026 }), []);
  // 今年順、2027 年起要守：同樣不再報那一年
  const b = run(at(1940, 3, 15, 16, 56), '男');
  assert.ok(pickTop(b.m.points).some((p) => p.claim === '2027 年（87 歲）起換大運，要開始守'));
  // 只有八字看順、紫微沒有明顯的好壞：叮嚀留點餘力
  assert.ok(b.m.points.some((p) => p.claim === '2026 年（86 歲）偏順：八字看順，紫微沒有明顯的好壞'));
  assert.equal(b.m.closing, '想做的事趁今年做：一次做一件，留點餘力。');
  assert.deepEqual(lintMaster(b.m, { birthYear: b.by, year: 2026 }), []);
});

test('老師叮嚀講了換運那一年，三行結論的「怎麼做」就不再講一次（12/13 E2E：綜合解讀卡看得到的地方講兩次、卡片 1.67 屏）；叮嚀沒講到那一年就補一小句，怎麼準備照樣列在完整解讀', () => {
  // 今年好壞都有（兩家說相反）又快換運：叮嚀講了 2028，三行結論不再講一次
  const both = full();
  both.signals.year.find((s) => s.system === '紫微').tone = 'good';
  const m = synthesize(both, { year: 2026, birthYear: 1990 });
  assert.equal(m.closing, '推得動的事趁今年做：2028 年（38 歲）起要開始守。');
  const yp = m.points.find((p) => /^2026 年/.test(p.claim));
  assert.ok(pickTop(m.points).includes(yp), '今年那一點在三行結論裡');
  assert.equal(yp.sumSo, `最有機會的是「錢」。${THEME_USE.錢}`);
  assert.match(yp.so, /^最有機會的是「錢」。財運順：.+2028 年（38 歲）前先存糧、打底：存好緊急預備金、把專業做穩。$/);
  // 只有併了換運做法的今年那一點有短版
  assert.deepEqual(m.points.filter((p) => p.sumSo).map((p) => p.claim), [yp.claim]);
  assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2026 }), []);
  // 今年要守：叮嚀一樣講了 2028，三行結論不再講
  const hard = synthesize(full(), { year: 2026, birthYear: 1990 });
  assert.equal(hard.closing, '今年穩著走、多存糧：2028 年（38 歲）起要開始守。');
  const yearOf = (x) => x.points.find((p) => /^2026 年/.test(p.claim));
  assert.equal(yearOf(hard).sumSo, `最有機會的是「錢」。${THEME_USE.錢}`);
  assert.match(yearOf(hard).so, /^最有機會的是「錢」。財運順：.+2028 年（38 歲）前先存糧、打底：存好緊急預備金、把專業做穩。$/);
  assert.deepEqual(lintMaster(hard, { birthYear: 1990, year: 2026 }), []);
  // 兩家都點名要小心同一件事：叮嚀先講那件事、沒講 2028，三行結論補一小句；怎麼準備留在完整解讀
  const guard = full();
  guard.signals.year.filter((x) => x.system === '八字' || x.system === '紫微').forEach((x) => { x.bad = ['人際']; x.good = x.good.filter((t) => t !== '人際'); });
  const g = synthesize(guard, { year: 2026, birthYear: 1990 });
  assert.equal(g.closing, '說話留三分：其他照步調走，守住就是贏。');
  assert.equal(yearOf(g).sumSo, `最該花心思的是「人際」。${THEME_FIX.人際[0]}2028 年（38 歲）前先存糧、打底。`);
  assert.match(yearOf(g).so, /2028 年（38 歲）前先存糧、打底：存好緊急預備金、把專業做穩。$/);
  assert.deepEqual(lintMaster(g, { birthYear: 1990, year: 2026 }), []);
  // 沒有一件事兩家同時點名：外面只寫做法，去哪裡看細節留在完整解讀
  const quiet = full();
  quiet.signals.year.forEach((x) => { x.bad = []; x.good = []; x.focus = []; });
  const q = yearOf(synthesize(quiet, { year: 2026, birthYear: 1990 }));
  assert.equal(q.sumSo, '大事多準備、留餘地。');
  assert.match(q.so, /^大事多準備、留餘地；每個月的起伏看「運勢」，逐年的細節看「人生時間軸」。/);
});

// ── 看未滿 18 歲的孩子（2026-12-16 用虛構的六歲小孩重現：斷語「宜做跟人打交道的工作」、三行結論「專一是功課；
// 兩個人合不合，用「占卜 → 配對」一起看」「多花時間陪家人，長輩的健康和需要多留意」、要注意「買房、裝修、搬家多比較、多看合約」）
const KID_ADULT = /工作挑|升遷|加薪|主管|辭呈|新專案|買房|裝修|合約|聚會|投資|停損|閒錢|理財計畫|長期理財|創業|換跑道|置產|緊急預備金|存糧|長輩的健康|配對|專一|挑對象|有伴|異性互動|多聽孩子|孩子（|晚輩|真實薪資|準備度|作保|擔保|分帳|宜進修|考證照|結婚|同居|用在工作上/;
/**
 * 不打開「為什麼」就看得到的字：斷語、叮嚀、每一點的結論和怎麼做、要注意的地方、加分、圖卡。
 * 「將來適合的工作方向：…自由業或創業」是將來的行業，不算大人話（標了將來）；長輩的「擅長的領域：…」講的是命盤的領域，
 * 不是叫長輩去做（怎麼做那一句另外查）
 */
const shown = (m) => [m.verdict, m.closing, ...m.points.flatMap((p) => [/^(將來適合的工作方向|擅長的領域)：/.test(p.claim) ? '' : p.claim, p.so, p.sumSo]), ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...Object.values(m.brief).flat(), ...m.why.map((w) => w.text)].filter(Boolean);
/** 判斷（不含講法）：核心特質、今年好壞與點名的事、每一點的好壞、要注意幾件、說法不一致幾條 */
const judgment = (m) => ({ core: m.core, badge: m.badge.cls, year: m.year, tones: m.points.map((p) => p.tone), top: pickTop(m.points).length, remedies: m.remedies.length, boosts: m.boosts.length, conflicts: m.conflicts.length, singles: m.singles.length });

test('看孩子（未滿 18 歲）：判斷照舊，看得到的字不講工作、投資、買房、長輩、配對；工作講將來，財運感情標明長大後（2026-12-16）', () => {
  const T = { y: 2026, m: 12, d: 16 };
  // 固定種子的虛構生日：2009–2020 年生（今年 6–17 歲），男女、有沒有出生時間都有
  let seed = 20261216;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let kids = 0;
  const themes = new Set();
  for (let i = 0; i < 28; i += 1) {
    const y = 2009 + rnd(12);
    const I = { date: { y, m: 1 + rnd(12), d: 1 + rnd(28) }, time: i % 4 === 3 ? null : { h: rnd(24), mi: rnd(60) }, tz: 'Asia/Taipei', place: null, fold: null };
    const g = i % 2 ? '女' : '男';
    const r = buildReading({ natal: buildNatal(I), bazi: buildBazi(I, { gender: g, today: T }), ziwei: I.time ? buildZiwei(I, { gender: g, at: T }) : null, birth: I.date, maya: computeMaya(I.date), today: T, gender: g, bloodType: i % 3 ? 'A' : '' });
    for (const quiz of [null, quizOf({ C: 80, A: 70 }, { A: 75, S: 65 })]) {
      const m = synthesize(r, { name: '小寶', year: 2026, quiz, birthYear: y });
      const grown = synthesize(r, { name: '小寶', year: 2026, quiz, birthYear: null });
      const label = `${y}-${I.date.m}-${I.date.d}${I.time ? '' : '（沒有時間）'}${quiz ? '（有測驗）' : ''}`;
      assert.equal(m.young, true, label);
      assert.equal(grown.young, false, label);
      // 只換講法：判斷和大人版（同一張盤不給出生年）一模一樣
      assert.deepEqual(judgment(m), judgment(grown), label);
      for (const t of shown(m)) assert.doesNotMatch(t, KID_ADULT, `${label}：${t}`);
      if (/宜做/.test(m.verdict)) { assert.match(m.verdict, /將來宜做/, label); kids += 1; }
      for (const p of m.points) {
        if (/財運：/.test(p.claim)) assert.match(p.claim, /^長大後的財運：/, label);
        if (/感情[：裡]/.test(p.claim)) assert.match(p.claim, /^長大後的感情：/, label);
        if (/工作方向/.test(p.claim)) assert.match(p.claim, /^將來/, label);
      }
      m.year.hotBad.concat(m.year.hotGood).forEach((t) => themes.add(t));
      assert.deepEqual(lintMaster(m, { birthYear: y, year: 2026 }), [], label);
    }
  }
  // 抽樣要真的走到「宜做…的工作」和今年點名的事，不然上面的檢查等於沒測
  assert.ok(kids >= 20, `斷語有工作方向的只有 ${kids} 份`);
  assert.ok(themes.size >= 4, `今年點名的事只有 ${[...themes].join('、')}`);
});

test('看孩子：主題換成孩子的叫法（工作是課業），今年那一點、要注意、圖卡、叮嚀一起換；滿 18 歲照大人版', () => {
  const said = [
    { system: '占星', source: '占星：太陽金牛座', tags: ['steady', 'wealth'] },
    { system: '八字', source: '八字：日主己土', tags: ['steady', 'wealth'] },
  ];
  const year = [
    { system: '八字', tone: 'bad', good: [], bad: ['工作', '錢'], focus: [], reasons: { 工作: '七殺年', 錢: '劫財年' } },
    { system: '紫微', tone: 'bad', good: [], bad: ['工作', '錢'], focus: [], reasons: { 工作: '流年化忌在官祿', 錢: '流年化忌在財帛' } },
  ];
  const sig = { year, wealth: [{ system: '八字', kind: 'pian', source: '偏財透出' }, { system: '紫微', kind: 'pian', source: '財帛宮武曲' }], decade: [{ system: '八字', tone: 'good', source: '大運甲子（2023–2032）' }, { system: '紫微', tone: 'good', source: '兄弟大限（6–15 歲）' }] };
  const kid = synthesize(fake(said, sig), { name: '小寶', year: 2026, birthYear: 2020 });
  const yp = kid.points.find((p) => /^2026 年/.test(p.claim));
  assert.equal(yp.claim, '2026 年（6 歲）守：八字、紫微都看要守');
  assert.equal(yp.so, '最該花心思的是「課業」。功課、考卷多檢查一次；和老師約定的事記在聯絡簿。');
  assert.match(yp.because, /「課業」：八字（七殺年）、紫微（流年化忌在官祿）都點名要小心；「財物」：/);
  assert.equal(kid.closing, '功課多檢查一次：其他照步調走，守住就是贏。');
  assert.ok(kid.remedies.some((r) => r.title === '2026 年（6 歲）要小心：課業'));
  assert.match(kid.brief.fit, /^將來宜做能長期累積，或跟錢、經營有關的工作$/);
  assert.equal(kid.brief.care[0], '課業', '孩子的「事業」寫成課業');
  assert.match(kid.verdict, /，將來宜做能長期累積，或跟錢、經營有關的工作。$/);
  const wp = kid.points.find((p) => /財運：/.test(p.claim));
  assert.equal(wp.claim, '長大後的財運：偏財有緣');
  assert.match(wp.so, /^現在先從零用錢學存錢/);
  assert.ok(kid.points.some((p) => p.so === '想學的才藝、想挑戰的比賽，排在這十年做。'));
  // 盲點的做法：大人版講理財規則、賺錢的方式，孩子講零用錢和分享
  assert.ok(kid.remedies.some((r) => r.title === '盲點：太在意得失，吃虧、輸了會很難過' && /零用錢/.test(r.steps[0])));
  assert.deepEqual(lintMaster(kid, { birthYear: 2020, year: 2026 }), []);
  // 2008 年生今年 18 歲：大人版（判斷相同、講法照舊）
  const adult = synthesize(fake(said, sig), { name: '阿明', year: 2026, birthYear: 2008 });
  assert.equal(adult.young, false);
  assert.match(adult.points.find((p) => /^2026 年/.test(p.claim)).so, /^最該花心思的是「工作」。/);
  assert.match(adult.verdict, /，宜做能長期累積/);
  assert.ok(adult.points.some((p) => p.so === '大事（創業、換跑道、置產）排在這十年做。'));
  // 2009 年生今年 17 歲：孩子版
  assert.equal(synthesize(fake(said, sig), { name: '小安', year: 2026, birthYear: 2009 }).young, true);
  // 沒給今年：不猜年紀，照大人版
  assert.equal(synthesize(fake(said, sig), { name: '小寶', birthYear: 2020 }).young, false);
  // 叮嚀：下一步大運轉辛苦時，孩子不講「存糧」
  assert.equal(synthClosing({ overall: 'calm', nextYun: { next: { tone: 'bad', startYear: 2028 } }, birthYear: 2020, life: 'young' }), '趁現在把基本功打穩：2028 年（8 歲）起要開始守。');
  assert.equal(synthClosing({ overall: 'bad', hotBad: [{ theme: '子女' }], birthYear: 2020, life: 'young' }), '對弟妹多包容：其他照步調走，守住就是贏。');
});

// ── 看六十歲以上的長輩（2026-12-16 用虛構的 81 歲阿嬤重現：斷語「宜做跟人打交道，或動腦分析、規劃的工作」、
// 特質那一點「工作挑「跟人打交道」的，最能做出成績」、工作方向「具體的職業、真實薪資和準備度」、三行結論「專一是功課」）
const OLD_ADULT = /工作挑|宜做[^。；]*的工作|升遷|加薪|主管|辭呈|新專案|真實薪資|準備度|創業|換跑道|置產|緊急預備金|存糧|專一|挑對象|異性互動|長輩的健康|證照|買房|結婚、分開|長期理財|停損|閒錢|本業/;

test('看長輩（六十歲以上）：判斷照舊，看得到的字不講工作挑、升遷、薪資、專一、存糧；斷語講平常做的事（2026-12-16）', () => {
  const T = { y: 2026, m: 12, d: 16 };
  // 固定種子的虛構生日：1936–1966 年生（今年 60–90 歲），男女、有沒有出生時間都有
  let seed = 19450202;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let fits = 0;
  const themes = new Set();
  for (let i = 0; i < 28; i += 1) {
    const y = 1936 + rnd(31);
    const I = { date: { y, m: 1 + rnd(12), d: 1 + rnd(28) }, time: i % 4 === 3 ? null : { h: rnd(24), mi: rnd(60) }, tz: 'Asia/Taipei', place: null, fold: null };
    const g = i % 2 ? '女' : '男';
    const r = buildReading({ natal: buildNatal(I), bazi: buildBazi(I, { gender: g, today: T }), ziwei: I.time ? buildZiwei(I, { gender: g, at: T }) : null, birth: I.date, maya: computeMaya(I.date), today: T, gender: g, bloodType: i % 3 ? 'B' : '' });
    for (const quiz of [null, quizOf({ C: 80, A: 70 }, { A: 75, S: 65 })]) {
      const m = synthesize(r, { name: '阿嬤', year: 2026, quiz, birthYear: y });
      const grown = synthesize(r, { name: '阿嬤', year: 2026, quiz, birthYear: null });
      const label = `${y}-${I.date.m}-${I.date.d}${I.time ? '' : '（沒有時間）'}${quiz ? '（有測驗）' : ''}`;
      assert.equal(m.old, true, label);
      assert.equal(m.young, false, label);
      assert.equal(grown.old, false, label);
      // 只換講法：判斷和大人版（同一張盤不給出生年）一模一樣
      assert.deepEqual(judgment(m), judgment(grown), label);
      for (const t of shown(m)) assert.doesNotMatch(t, OLD_ADULT, `${label}：${t}`);
      if (/宜多做/.test(m.verdict)) { assert.match(m.verdict, /平常宜多做[^。；]*的事[。；]/, label); fits += 1; }
      for (const p of m.points) {
        assert.doesNotMatch(p.claim, /^(適合的)?工作方向/, label);
        if (/領域/.test(p.claim)) assert.match(p.claim, /^擅長的領域：/, label);
      }
      m.year.hotBad.concat(m.year.hotGood).forEach((t) => themes.add(t));
      assert.deepEqual(lintMaster(m, { birthYear: y, year: 2026 }), [], label);
    }
  }
  // 抽樣要真的走到「宜多做…的事」和今年點名的事，不然上面的檢查等於沒測
  assert.ok(fits >= 20, `斷語有平常做的事的只有 ${fits} 份`);
  assert.ok(themes.size >= 4, `今年點名的事只有 ${[...themes].join('、')}`);
});

test('看長輩：今年那一點、要注意、叮嚀、財運、這十年一起換成生活上的做法；59 歲照大人版', () => {
  const said = [
    { system: '占星', source: '占星：太陽金牛座', tags: ['steady', 'wealth'] },
    { system: '八字', source: '八字：日主己土', tags: ['steady', 'wealth'] },
  ];
  const year = [
    { system: '八字', tone: 'bad', good: [], bad: ['工作', '錢'], focus: [], reasons: { 工作: '七殺年', 錢: '劫財年' } },
    { system: '紫微', tone: 'bad', good: [], bad: ['工作', '錢'], focus: [], reasons: { 工作: '流年化忌在官祿', 錢: '流年化忌在財帛' } },
  ];
  const sig = { year, wealth: [{ system: '八字', kind: 'pian', source: '偏財透出' }, { system: '紫微', kind: 'pian', source: '財帛宮武曲' }], decade: [{ system: '八字', tone: 'good', source: '大運甲子（2023–2032）' }, { system: '紫微', tone: 'good', source: '福德大限（75–84 歲）' }] };
  const old = synthesize(fake(said, sig), { name: '阿嬤', year: 2026, birthYear: 1945 });
  assert.equal(old.old, true);
  assert.match(old.verdict, /，平常宜多做能長期累積，或跟錢、經營有關的事。$/);
  const yp = old.points.find((p) => /^2026 年/.test(p.claim));
  assert.equal(yp.claim, '2026 年（81 歲）守：八字、紫微都看要守');
  assert.equal(yp.so, '最該花心思的是「工作」。手上負責的事（社團、家裡的事，還在上班的連同工作）多確認一次，答應的事寫下來。');
  assert.equal(old.closing, '答應的事多確認一次：其他照步調走，守住就是贏。');
  const wp = old.points.find((p) => /財運：/.test(p.claim));
  assert.equal(wp.claim, '財運：偏財有緣');
  assert.match(wp.so, /^意外之財當作額外的福氣/);
  assert.match(wp.because, /紅包、獎金、意外之財/);
  assert.ok(old.points.some((p) => p.so === '想做的事（旅行、整修房子、學新東西）排在這十年做。'));
  assert.ok(old.points.some((p) => p.claim === '最明顯的特質：「穩重踏實」' && /散步、園藝、書法/.test(p.so)));
  // 盲點的做法：大人版講理財規則、賺錢的方式，長輩講生活費和存款
  assert.ok(old.remedies.some((r) => r.title === '盲點：太在意得失，錢的事常放在心上' && /生活費/.test(r.steps[0])));
  assert.ok(old.remedies.some((r) => r.title === '2026 年（81 歲）要小心：工作' && /答應的事寫下來/.test(r.steps[0])));
  assert.deepEqual(lintMaster(old, { birthYear: 1945, year: 2026 }), []);
  // 1966 年生今年 60 歲：長輩版；1967 年生今年 59 歲：大人版（判斷相同、講法照舊）
  assert.equal(synthesize(fake(said, sig), { name: '阿姨', year: 2026, birthYear: 1966 }).old, true);
  const adult = synthesize(fake(said, sig), { name: '阿姨', year: 2026, birthYear: 1967 });
  assert.equal(adult.old, false);
  assert.match(adult.verdict, /，宜做能長期累積，或跟錢、經營有關的工作。$/);
  assert.equal(adult.closing, '工作多確認一次：其他照步調走，守住就是贏。');
  assert.deepEqual(judgment(adult), judgment(old));
  // 叮嚀：下一步大運轉辛苦時，長輩不講「存糧」；學習照長輩的講法
  assert.equal(synthClosing({ overall: 'calm', nextYun: { next: { tone: 'bad', startYear: 2028 } }, birthYear: 1945, life: 'old' }), '趁現在把生活安排穩：2028 年（83 歲）起要開始守。');
  assert.equal(synthClosing({ overall: 'bad', hotBad: [{ theme: '學習' }], birthYear: 1945, life: 'old' }), '想學的照計畫學：其他照步調走，守住就是贏。');
});

test('看別人：「說法不一致」不叫你用自己的經驗判斷對方，做法也不把對方寫成「你」（2026-12-16）', () => {
  const said = [
    { system: '占星', source: '占星：太陽金牛座', tags: ['steady'] },
    { system: '八字', source: '八字：日主己土', tags: ['steady'] },
    { system: '紫微', source: '紫微：命宮破軍', tags: ['adventurous'] },
    { system: '生命靈數', source: '生命靈數 5', tags: ['adventurous'] },
  ];
  const mom = synthesize(fake(said), { name: '媽媽', year: 2026 });
  assert.ok(mom.conflicts.some((t) => /哪一邊比較像媽媽，以平常相處看到的為準。$/.test(t)), mom.conflicts.join('\n'));
  const me = synthesize(fake(said), { name: '你', year: 2026 });
  assert.ok(me.conflicts.some((t) => /哪一邊比較像你，以你自己的經驗為準。$/.test(t)));
  // 測驗說不像（對方的測驗）：命盤說媽媽…，以平常相處看到的為準
  const vetoed = synthesize(fake(said), { name: '媽媽', year: 2026, quiz: quizOf({ C: 85, S: 80, O: 30, E: 30 }) });
  assert.ok(vetoed.conflicts.some((t) => /^命盤說媽媽「愛冒險、求變化」（紫微、生命靈數），測驗不像.+以平常相處看到的為準，不用硬套。$/.test(t)), vetoed.conflicts.join('\n'));
  // 真的盤看媽媽：看得到和收起來的字都沒有把媽媽寫成「你」（「」裡的對話除外）
  const r = full();
  for (const quiz of [null, quizOf({ C: 85, A: 70, O: 25 }, { I: 20, S: 65 })]) {
    const m = synthesize(r, { name: '媽媽', year: 2026, quiz, birthYear: 1990 });
    const all = texts(m).join('｜').replace(/「[^」]*」/g, '');
    assert.doesNotMatch(all, /你/, all.slice(0, 200));
  }
});
