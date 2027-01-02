// 人生時間軸、接下來 12 個月、八字流年細節、流年老師卡、行事曆提醒、運勢「今年」的要小心照每一年的年紀換講法
// （2026-12-17 第八輪）。重現：看六歲的小寶寫「工作：適合學新技術」「感情：容易有第三者」「開車、騎車放慢」，
// 流年老師卡「換跑道、談加薪、進修，排在今年」；看八十一歲的阿嬤寫「工作：業務、接案、兼職機會多」「多關心家中長輩」。
// 分數、等級、標籤、預警、太歲、注意哪些領域照算，只換講法；上班年紀的人一字不變。生日都是虛構的。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, liunian, liChunYear } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { worstOf, bestOf, inOrder } from '../js/core/levels.js';
import {
  SHISHEN_YEAR, SHISHEN_YEAR_TOT, SHISHEN_YEAR_YOUNG, SHISHEN_YEAR_OLD, yearOf, ASPECTS, SPOUSE_NOTE, spouseNoteOf, TAISUI_TEXT, taisuiText,
  RETURN_TEXT, returnText, LEVEL_TEXT, levelText, shishenTextOf, toneText, MONTH_NOTE, warnTextOf,
} from '../js/core/lifeline-texts.js';
import { focusAreas, focusWords, FOCUS, FOCUS_ORDER } from '../js/core/warning-focus.js';
import { yearWarnings } from '../js/core/warnings.js';
import { lifeAt, isKid, liunianWords, YOUNG_LIUNIAN, OLD_LIUNIAN } from '../js/core/age.js';
import { yearMaster } from '../js/core/master-texts.js';
import { spanStory } from '../js/core/span-story.js';
import { verdictOfYear } from '../js/core/verdict-span.js';
import { reminderEvents } from '../js/core/reminders.js';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 17 };
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
// 孩子的字裡不該出現的大人用語；長輩不跑業務、不談加薪、不換工作
const KID_BAD = /工作|加薪|升遷|投資|伴侶|另一半|作保|合夥|合約|買房|簽約|開車|騎車|異性緣|第三者|桃花|換跑道|創業|面試|提案|看房|結婚|職位|主管|上司|同事|接案|業務/;
const OLD_BAD = /加薪|升遷|換跑道|創業|面試|提案|接案|業務|換工作|職位|上司|主管|同事|工作與兄弟/;
// 定論式的字眼（「不一定」是保留的說法，不算）
const BANNED = /(?<!不)一定|必有|必定|必然|注定|血光|車禍|車關|開刀|橫死|喪命|機率|%/;
const badOf = (life) => (isKid(life) ? KID_BAD : life === 'old' ? OLD_BAD : null);

function person(date, time, gender, { natal: withNatal = true } = {}) {
  const input = { date, time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const b = buildBazi(input, { gender, today: TODAY });
  const natal = withNatal && time ? buildNatal(input) : null;
  const ziwei = time ? buildZiwei(input, { gender, at: TODAY }) : null;
  const L = buildLifeline({ bazi: b, ziwei, natal, birth: date, today: TODAY, gender });
  const M = monthsAhead({ bazi: b, ziwei, today: TODAY });
  return { date, gender, b, ziwei, natal, L, M, year: (y) => L.years.find((x) => x.year === y) };
}
const KID = person({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男'); // 小寶：2026 年 6 歲，十年都未滿 18
// 小芽：十個月大，2026～2031 年（0～5 歲）是學齡前，2032 年上小學（2027-01-02 起學齡前另外一套講法）
const SPROUT = person({ y: 2026, m: 2, d: 10 }, { h: 10, mi: 0 }, '女');
const TEEN = person({ y: 2011, m: 9, d: 9 }, { h: 8, mi: 0 }, '女'); // 小安：15 歲，2029 年滿 18
const GRAN = person({ y: 1945, m: 2, d: 2 }, { h: 7, mi: 0 }, '女'); // 阿嬤：81 歲
const DAD = person({ y: 1975, m: 4, d: 4 }, { h: 7, mi: 0 }, '男'); // 林大明：51 歲，2035 年滿 60

/** 一年畫面上看得到的字：等級說明、八字、紫微和占星的事件、要注意的領域、其他傳統說法（destiny.js 的組法） */
function yearTexts(y) {
  return [
    levelText(y.level, y.life, y.flat),
    ...y.events.filter((e) => ['八字', '紫微', '占星'].includes(e.system)).map((e) => e.text),
    ...y.focus.flatMap((a) => [a.label, a.advice, a.note || '']),
    ...y.warnings.filter((w) => w.score === 0 && !w.sameAs).map((w) => warnTextOf(w, y.life)).flatMap((w) => [w.position || '', w.explanation, w.advice]),
  ];
}
/** 八字流年細節（destiny.js drawLiunian 的近 5 年）：照那一年的年紀算各柱管的事和提醒 */
function liunianTexts(p, year) {
  const life = lifeAt(p.date.y, year);
  const [ln] = liunian(p.b, [year], liunianWords(life));
  return [shishenTextOf(ln.shishen, life) || ln.shishenText, ln.tone ? toneText(ln.tone, life) : '', ...ln.triggers.map((t) => t.text), ...ln.relations.map((r) => r.text)];
}
/** 流年老師卡（destiny.js 的組法） */
function masterOf(p, name) {
  const { b, L, M } = p;
  const span = (m) => `${m.start.m}/${m.start.d}～${m.end.m}/${m.end.d}`;
  return yearMaster({
    name, year: L.years[0].year, animal: b.zodiac.name, zodiacZhi: ZHI[b.zodiac.index], taisui: liunian(b, [L.years[0].year])[0].taisui, level: L.years[0].level,
    flat: L.years[0].flat, why: L.years[0].why, ziwei: !!p.ziwei,
    goodYears: L.good.map((y) => y.year), hardMonths: inOrder(worstOf(M, 2), M).map(span), goodMonths: inOrder(bestOf(M, 2), M).map(span),
    birthYear: b.birthYear, life: L.years[0].life,
  });
}
const masterTexts = (m) => [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so]), ...m.remedies.flatMap((r) => [r.title, ...r.steps])];
const noBad = (life, texts, where) => {
  const re = badOf(life);
  for (const t of texts) {
    if (re) assert.doesNotMatch(t, re, `${where}（${life}）`);
    if (life === 'tot') assert.equal(totBad(t), null, `${where}（學齡前）：${t}`);
    assert.doesNotMatch(t, BANNED, where);
    assert.doesNotMatch(t, /undefined|null|NaN/, where);
  }
};

test('六歲的小寶：十年都用孩子的講法（學習、相處），不講工作、財務、感情，不開車；男命的財星年也不講伴侶', () => {
  assert.deepEqual(KID.L.years.map((y) => y.life), Array(10).fill('young'));
  for (const y of KID.L.years) {
    const bz = y.events.filter((e) => e.system === '八字').map((e) => e.text);
    const sy = SHISHEN_YEAR_YOUNG[y.shishen];
    assert.ok(bz.includes(`學習：${sy.study}`) && bz.includes(`相處：${sy.people}`), String(y.year));
    assert.ok(bz.includes(`${y.ganzhi}年是你的「${y.shishen}」年：${sy.theme}。`), String(y.year));
    assert.ok(!bz.some((t) => /^(工作|財務|感情)：/.test(t)), String(y.year));
    noBad('young', yearTexts(y), String(y.year));
    for (const a of y.focus) assert.equal(a.label, focusWords(a.topic, 'young').label);
  }
  // 干支都是忌神的年份：大人版寫「守成為主，重大決定多想一步」，孩子講作息、安全、家人陪伴
  const jiji = KID.L.years.filter((y) => y.tags.includes('干支都忌'));
  assert.ok(jiji.length > 0);
  for (const y of jiji) assert.ok(y.events.some((e) => e.text === `喜忌：${toneText({ gan: '忌', zhi: '忌' }, 'young')}`), String(y.year));
  // 2032、2033 是偏財、正財年：大人的男命要寫「財星也代表伴侶」，孩子不寫
  for (const yr of [2032, 2033]) {
    assert.ok(SPOUSE_NOTE.男.stars.includes(KID.year(yr).shishen));
    assert.ok(!KID.year(yr).events.some((e) => e.text.startsWith('傳統說法')), String(yr));
  }
  // 12 歲的木星回歸講孩子的事，不講「擴展、開新計畫」
  assert.ok(KID.year(2032).tags.includes('木星回歸'));
  assert.ok(KID.year(2032).events.some((e) => e.text === returnText('jupiter', 'young')));
  assert.notEqual(returnText('jupiter', 'young'), RETURN_TEXT.jupiter);
  // 犯白虎（2028）：大人版叫人「多照顧家中長輩」，孩子改成家人多陪伴
  const baihu = KID.year(2028).warnings.filter((w) => /^白虎/.test(w.trigger.type));
  assert.ok(baihu.length > 0);
  for (const w of baihu) assert.doesNotMatch(warnTextOf(w, 'young').advice, /照顧家中長輩/);
});

test('十個月大的小芽：上小學前那六年講學新東西、玩伴和家人，2032 年起照上學的孩子講；不寫功課、考試、同學', () => {
  assert.deepEqual(SPROUT.L.years.map((y) => y.life), [...Array(6).fill('tot'), ...Array(4).fill('young')]);
  for (const y of SPROUT.L.years) {
    const bz = y.events.filter((e) => e.system === '八字').map((e) => e.text);
    const sy = (y.life === 'tot' ? SHISHEN_YEAR_TOT : SHISHEN_YEAR_YOUNG)[y.shishen];
    assert.ok(bz.includes(`學習：${sy.study}`) && bz.includes(`相處：${sy.people}`), String(y.year));
    assert.ok(bz.includes(`${y.ganzhi}年是你的「${y.shishen}」年：${sy.theme}。`), String(y.year));
    noBad(y.life, yearTexts(y), String(y.year));
    for (const a of y.focus) assert.equal(a.label, focusWords(a.topic, y.life).label);
  }
  // 2028、2029 是財星年、2030、2031 是官殺年：女命的官殺星也不寫「代表伴侶」
  for (const yr of [2030, 2031]) {
    assert.ok(SPOUSE_NOTE.女.stars.includes(SPROUT.year(yr).shishen), String(yr));
    assert.ok(!SPROUT.year(yr).events.some((e) => e.text.startsWith('傳統說法')), String(yr));
  }
  assert.equal(spouseNoteOf('女', '正官', 'tot'), null);
});

// 2027-01-02 重現（虛構的小芽，十個月大）：今年那一列寫「土星回歸」「木星回歸」——出生頭兩年行星還沒離開出生時的位置，不是繞回來
test('剛出生頭幾年不算行星回歸：第一次木星回歸在 11 歲前後', () => {
  const both = (L) => L.years.filter((y) => y.tags.some((t) => /回歸/.test(t))).map((y) => y.year);
  assert.deepEqual(both(SPROUT.L), []);
  const long = buildLifeline({ bazi: SPROUT.b, ziwei: SPROUT.ziwei, natal: SPROUT.natal, birth: SPROUT.date, today: TODAY, gender: '女', years: 20 });
  assert.deepEqual(both(long), [2037], '2037 年 11 歲');
  // 上了十歲的照舊：小寶 2032 年（12 歲）木星回歸
  assert.ok(both(KID.L).includes(2032));
});

test('十五歲的小安：2026～2028 用孩子的講法，2029 年滿 18 起用大人的；配偶星的傳統說法只在大人那幾年', () => {
  assert.deepEqual(TEEN.L.years.map((y) => y.life), ['young', 'young', 'young', ...Array(7).fill('work')]);
  for (const y of TEEN.L.years) {
    const bz = y.events.filter((e) => e.system === '八字').map((e) => e.text);
    if (y.life === 'young') {
      assert.ok(bz.includes(`學習：${SHISHEN_YEAR_YOUNG[y.shishen].study}`), String(y.year));
      noBad('young', yearTexts(y), String(y.year));
    } else {
      // 滿 18 歲那年起和以前一字不差：工作、財務、感情三行
      for (const [label, key] of ASPECTS.work) assert.ok(bz.includes(`${label}：${SHISHEN_YEAR[y.shishen][key]}`), `${y.year} ${label}`);
      assert.equal(levelText(y.level, y.life), LEVEL_TEXT[y.level]);
    }
  }
  // 2032 正官、2033 七殺：女命的官殺星，21、22 歲照大人寫傳統說法
  for (const yr of [2032, 2033]) assert.ok(TEEN.year(yr).events.some((e) => e.text === SPOUSE_NOTE.女.text), String(yr));
  assert.equal(spouseNoteOf('女', '正官', 'young'), null);
});

test('八十一歲的阿嬤：生活、財務、家人三行，不講工作；天剋地沖叫她和家人商量，土星、木星回歸用長輩的講法', () => {
  assert.deepEqual(GRAN.L.years.map((y) => y.life), Array(10).fill('old'));
  for (const y of GRAN.L.years) {
    const bz = y.events.filter((e) => e.system === '八字').map((e) => e.text);
    const sy = yearOf(y.shishen, 'old');
    for (const [label, key] of ASPECTS.old) assert.ok(bz.includes(`${label}：${sy[key]}`), `${y.year} ${label}`);
    assert.ok(!bz.some((t) => t.startsWith('工作：') || t.startsWith('感情：')), String(y.year));
    noBad('old', yearTexts(y), String(y.year));
    // 家人與住所大人版寫「多關心家中長輩」：阿嬤自己就是長輩
    for (const a of y.focus) assert.doesNotMatch(`${a.advice}`, /家中長輩/, String(y.year));
  }
  const jiji = GRAN.L.years.filter((y) => y.tags.includes('干支都忌'));
  assert.ok(jiji.length > 0);
  for (const y of jiji) assert.ok(y.events.some((e) => e.text === `喜忌：${toneText({ gan: '忌', zhi: '忌' }, 'old')}`), String(y.year));
  // 2028 七殺、2029 正官：女命的官殺星，長輩不講「交往、結婚」
  for (const yr of [2028, 2029]) {
    assert.ok(SPOUSE_NOTE.女.stars.includes(GRAN.year(yr).shishen));
    assert.ok(GRAN.year(yr).events.some((e) => e.text === SPOUSE_NOTE.女.old), String(yr));
    assert.ok(!GRAN.year(yr).events.some((e) => /交往|結婚/.test(e.text)), String(yr));
  }
  const clash = GRAN.year(2030).events.filter((e) => e.text.includes('天剋地沖'));
  assert.ok(clash.length > 0 && clash.every((e) => e.text.includes(OLD_LIUNIAN.careful)));
  assert.ok(GRAN.year(2032).events.some((e) => e.text === returnText('saturn', 'old')));
  assert.ok(GRAN.year(2027).events.some((e) => e.text === returnText('jupiter', 'old')));
  assert.doesNotMatch(returnText('saturn', 'old'), /29 歲、58 歲/);
  const baihu = GRAN.year(2032).warnings.filter((w) => /^白虎/.test(w.trigger.type));
  assert.ok(baihu.length > 0);
  for (const w of baihu) assert.doesNotMatch(warnTextOf(w, 'old').advice, /長輩/);
});

test('五十一歲的林大明：只有 2035 年（滿 60）那一年換長輩的講法，前九年和以前一樣', () => {
  assert.deepEqual(DAD.L.years.map((y) => y.life), [...Array(9).fill('work'), 'old']);
  for (const y of DAD.L.years.slice(0, 9)) {
    const bz = y.events.filter((e) => e.system === '八字').map((e) => e.text);
    for (const [label, key] of ASPECTS.work) assert.ok(bz.includes(`${label}：${SHISHEN_YEAR[y.shishen][key]}`), `${y.year} ${label}`);
    assert.deepEqual(y.focus, focusAreas(y.warnings), String(y.year));
  }
  const last = DAD.year(2035);
  assert.ok(last.events.some((e) => e.text.startsWith('生活：')));
});

test('只換講法：同一張盤當成大人算，分數、等級、標籤、預警、太歲、注意哪些領域和依據都一樣', () => {
  for (const p of [SPROUT, KID, TEEN, GRAN]) {
    // 出生年移到 1985（八字、星盤不變），每一年都是大人；生命靈數會跟著出生年變，所以不比「新循環」這個標籤
    const adult = buildLifeline({ bazi: p.b, ziwei: p.ziwei, natal: p.natal, birth: { ...p.date, y: 1985 }, today: TODAY, gender: p.gender });
    assert.ok(adult.years.every((y) => y.life === 'work'));
    // 小芽的出生年移到 1985 就不是剛出生了，行星回歸那兩個標籤會跟著變（下面「剛出生頭幾年不算行星回歸」另外核對）
    const aged = (t) => t === '新循環' || (p === SPROUT && /回歸/.test(t));
    const judge = (L) => L.years.map((y) => ({
      year: y.year, score: y.score, level: y.level, tags: y.tags.filter((t) => !aged(t)), taisui: y.taisui,
      warnings: y.warnings.map((w) => [w.id, w.score, w.caution || false]), areas: y.focus.map((a) => [a.topic, a.basis]),
    }));
    assert.deepEqual(judge(p.L), judge(adult), String(p.date.y));
    assert.deepEqual(p.L.watch.map((y) => y.year), adult.watch.map((y) => y.year));
    assert.deepEqual(p.L.good.map((y) => y.year), adult.good.map((y) => y.year));
    // 流月：照出生年換講法，分數、等級、預警、每一句的好壞不變
    const M2 = monthsAhead({ bazi: { ...p.b, birthYear: 1985 }, ziwei: p.ziwei, today: TODAY });
    const mj = (M) => M.map((m) => ({ g: m.ganzhi, score: m.score, level: m.level, w: m.warnings.map((w) => w.id), tones: m.notes.map((n) => n.tone) }));
    assert.deepEqual(mj(p.M), mj(M2));
  }
});

test('接下來 12 個月：孩子的流月講孩子的事（沖日支、合日支、水星逆行），長輩的合日支講家人朋友', () => {
  assert.ok(KID.M.every((m) => m.life === 'young'));
  for (const m of KID.M) {
    assert.equal(m.notes[0].text, `${m.shishen}月：${SHISHEN_YEAR_YOUNG[m.shishen].core}`);
    noBad('young', m.notes.map((n) => n.text), `${m.ganzhi}月`);
    noBad('young', m.warnings.filter((w) => w.score === 0 && !w.sameAs).map((w) => warnTextOf(w, 'young')).flatMap((w) => [w.position || '', w.explanation, w.advice]), `${m.ganzhi}月其他`);
  }
  const notes = KID.M.flatMap((m) => m.notes.map((n) => n.text));
  assert.ok(notes.includes(MONTH_NOTE.young.沖日支) && notes.includes(MONTH_NOTE.young.合日支));
  const merc = notes.filter((t) => t.startsWith('水星逆行'));
  assert.ok(merc.length > 0 && merc.every((t) => t.endsWith(MONTH_NOTE.young.水逆)));
  assert.ok(SPROUT.M.every((m) => m.life === 'tot'));
  for (const m of SPROUT.M) {
    assert.equal(m.notes[0].text, `${m.shishen}月：${SHISHEN_YEAR_TOT[m.shishen].core}`);
    noBad('tot', m.notes.map((n) => n.text), `小芽 ${m.ganzhi}月`);
    noBad('tot', m.warnings.filter((w) => w.score === 0 && !w.sameAs).map((w) => warnTextOf(w, 'tot')).flatMap((w) => [w.position || '', w.explanation, w.advice]), `小芽 ${m.ganzhi}月其他`);
  }
  const tMerc = SPROUT.M.flatMap((m) => m.notes.map((n) => n.text)).filter((t) => t.startsWith('水星逆行'));
  assert.ok(tMerc.length > 0 && tMerc.every((t) => t.endsWith(MONTH_NOTE.tot.水逆)));
  assert.ok(GRAN.M.every((m) => m.life === 'old'));
  const gNotes = GRAN.M.flatMap((m) => m.notes.map((n) => n.text));
  assert.ok(gNotes.includes(MONTH_NOTE.old.合日支));
  // 合日支大人版講「人緣、感情、合作」：孩子、長輩不講合作和感情
  for (const life of ['tot', 'young', 'old']) assert.doesNotMatch(MONTH_NOTE[life].合日支, /合作|感情/, life);
  for (const m of GRAN.M) assert.equal(m.notes[0].text, `${m.shishen}月：${yearOf(m.shishen, 'old').core}`);
  // 大人的流月和以前一字不差
  const dadNotes = DAD.M.flatMap((m) => m.notes.map((n) => n.text));
  assert.ok(DAD.M.every((m) => m.life === 'work'));
  for (const m of DAD.M) assert.equal(m.notes[0].text, `${m.shishen}月：${SHISHEN_YEAR[m.shishen].core}`);
  assert.ok(dadNotes.filter((t) => t.startsWith('水星逆行')).every((t) => t.endsWith('溝通、合約、交通、3C 容易出包，重要文件多檢查。')));
});

test('其他傳統說法：孩子、長輩的各柱寫他那個年紀管的事，建議換講法；大人原樣不動', () => {
  let n = 0;
  for (const [p, life, words] of [[SPROUT, 'tot', liunianWords('tot')], [KID, 'young', YOUNG_LIUNIAN], [GRAN, 'old', OLD_LIUNIAN]]) {
    for (const y of p.L.years.filter((x) => x.life === life)) {
      for (const w of y.warnings) {
        const t = warnTextOf(w, life);
        assert.equal(t.id, w.id);
        assert.equal(t.title, w.title);
        assert.equal(t.score, w.score);
        if (words.scope[w.pillar]) {
          assert.equal(t.position, `${w.pillar}（${words.scope[w.pillar]}）`);
          n += 1;
        }
        assert.equal(warnTextOf(w, 'work'), w);
      }
    }
  }
  assert.ok(n > 20, `只檢查到 ${n} 筆`);
  assert.equal(liunianWords('work'), undefined);
  assert.equal(liunianWords('young'), YOUNG_LIUNIAN);
  assert.equal(liunianWords('old'), OLD_LIUNIAN);
  // 學齡前是另一套：哪一柱、哪一種沖照孩子的，各柱管的事不寫讀書、同學
  const tot = liunianWords('tot');
  assert.notEqual(tot, YOUNG_LIUNIAN);
  assert.deepEqual(Object.keys(tot.scope).sort(), Object.keys(YOUNG_LIUNIAN.scope).sort());
  noBad('tot', [...Object.values(tot.scope), tot.careful], '各柱管的事');
});

test('今年要注意：注意哪些領域、依據照算，名稱和做法照年紀；運勢「今年」和人生時間軸今年那一列一樣', () => {
  for (const p of [SPROUT, KID, TEEN, GRAN, DAD]) {
    const y0 = p.L.years[0];
    const [ln] = liunian(p.b, [liChunYear(TODAY)]);
    const ws = yearWarnings(p.b, ln);
    const life = lifeAt(p.date.y, ln.year);
    assert.deepEqual(focusAreas(ws, 'year', life), y0.focus, String(p.date.y));
    const care = spanStory({ type: 'year', verdict: verdictOfYear(ln.year, { bazi: p.b, ln, warnings: ws }), bazi: { shishen: ln.shishen, tone: ln.tone, warnings: ws }, life }).paras.find((x) => x.k === '要小心');
    if (y0.focus.length) assert.ok(care.text.includes(`最要注意${y0.focus.slice(0, 2).map((x) => x.label).join('、')}。${y0.focus[0].advice}`), care.text);
    const adult = focusAreas(ws);
    assert.deepEqual(y0.focus.map((a) => [a.topic, a.basis]), adult.map((a) => [a.topic, a.basis]));
  }
  // 不知道出生年（沒有生日）照大人講
  const ws = KID.L.years[0].warnings;
  assert.deepEqual(focusAreas(ws, 'year', lifeAt(null, 2026)), focusAreas(ws));
  assert.notDeepEqual(focusAreas(ws, 'year', lifeAt(1945, 2026)), focusAreas(ws));
  for (const life of ['tot', 'young', 'old']) {
    for (const t of FOCUS_ORDER) {
      const f = focusWords(t, life);
      assert.ok(f.label && f.advice, `${life} ${t}`);
      noBad(life, [f.label, f.advice, f.note || ''], `${life} ${t}`);
    }
  }
  for (const t of FOCUS_ORDER) assert.deepEqual(focusWords(t), FOCUS[t]);
  assert.equal(focusWords('money', 'young').label, '零用錢');
  assert.equal(focusWords('love', 'young').label, '心情');
  assert.equal(focusWords('career', 'young').label, '學業與同學');
  assert.notEqual(focusWords('career', 'tot').label, focusWords('career', 'young').label);
  assert.equal(focusWords('career', 'old').label, '手上的事');
});

test('白話表：大人照舊；孩子、長輩的十神、等級、太歲、喜忌、回歸、流年說明都沒有不合年紀的字', () => {
  const SHISHEN = Object.keys(SHISHEN_YEAR);
  for (const s of SHISHEN) {
    assert.equal(yearOf(s), SHISHEN_YEAR[s]);
    assert.equal(shishenTextOf(s, 'work'), null);
    const y = yearOf(s, 'young');
    noBad('young', ['core', 'theme', 'watch', ...ASPECTS.young.map(([, k]) => k)].map((k) => y[k]), `孩子 ${s}`);
    assert.equal(yearOf(s, 'tot'), SHISHEN_YEAR_TOT[s]);
    noBad('tot', ['core', 'theme', 'watch', ...ASPECTS.tot.map(([, k]) => k)].map((k) => SHISHEN_YEAR_TOT[s][k]), `學齡前 ${s}`);
    const o = yearOf(s, 'old');
    noBad('old', ['core', 'theme', 'watch', ...ASPECTS.old.map(([, k]) => k)].map((k) => o[k]), `長輩 ${s}`);
    assert.ok(SHISHEN_YEAR_OLD[s].life && SHISHEN_YEAR_OLD[s].family, s);
    for (const life of ['tot', 'young', 'old']) {
      const t = shishenTextOf(s, life);
      if (t) noBad(life, [t], `流年說明 ${life} ${s}`);
    }
    assert.ok(shishenTextOf(s, 'young'), `孩子 ${s} 要有流年說明`);
  }
  for (const level of Object.keys(LEVEL_TEXT)) {
    assert.equal(levelText(level), LEVEL_TEXT[level]);
    noBad('young', [levelText(level, 'young')], level);
    noBad('tot', [levelText(level, 'tot')], level);
    noBad('old', [levelText(level, 'old')], level);
  }
  for (const ts of Object.keys(TAISUI_TEXT)) {
    assert.equal(taisuiText(ts), TAISUI_TEXT[ts]);
    noBad('young', [taisuiText(ts, 'young')], ts);
    noBad('tot', [taisuiText(ts, 'tot')], ts);
    noBad('old', [taisuiText(ts, 'old')], ts);
  }
  const jiji = { gan: '忌', zhi: '忌', text: '大人版' };
  assert.equal(toneText(jiji), '大人版');
  assert.notEqual(toneText(jiji, 'young'), '大人版');
  noBad('tot', [toneText(jiji, 'tot')], '干支都忌');
  assert.notEqual(toneText(jiji, 'old'), '大人版');
  assert.equal(toneText({ gan: '喜', zhi: '忌', text: '一喜一忌' }, 'young'), '一喜一忌');
  for (const k of Object.keys(RETURN_TEXT)) assert.equal(returnText(k), RETURN_TEXT[k]);
  noBad('young', [returnText('jupiter', 'young')], '木星回歸');
  noBad('old', [returnText('saturn', 'old'), returnText('jupiter', 'old')], '回歸');
  for (const life of ['tot', 'young', 'old']) noBad(life, Object.values(MONTH_NOTE[life]), `流月 ${life}`);
  assert.equal(MONTH_NOTE.work.沖日支, '沖日支：自己與伴侶方面的事有變動，情緒容易起伏，重要的事先溝通。');
});

test('八字流年細節（近 5 年）：孩子、長輩那幾年的十神說明、喜忌、沖剋各柱管的事照年紀講', () => {
  for (const [p, life] of [[SPROUT, 'tot'], [KID, 'young'], [GRAN, 'old']]) {
    for (let yr = 2026; yr <= 2030; yr += 1) noBad(life, liunianTexts(p, yr), `${p.date.y} ${yr}`);
  }
  // 小安 2029 年滿 18：細節和大人一樣（liunian 不帶年紀的講法）
  const [ln] = liunian(TEEN.b, [2029]);
  assert.deepEqual(liunianTexts(TEEN, 2029), [ln.shishenText, ln.tone ? ln.tone.text : '', ...ln.triggers.map((t) => t.text), ...ln.relations.map((r) => r.text)]);
});

test('流年老師卡：孩子不叫他換跑道、談加薪、面試、看房，長輩不叫她換工作；口吻、年份歲數檢查都過', () => {
  for (const [p, name, life] of [[SPROUT, '小芽', 'tot'], [KID, '小寶', 'young'], [TEEN, '小安', 'young'], [GRAN, '阿嬤', 'old']]) {
    const m = masterOf(p, name);
    noBad(life, masterTexts(m), name);
    assert.deepEqual(lintMaster(m, { birthYear: p.b.birthYear, year: p.L.years[0].year }), [], name);
  }
  // 每個等級、每種太歲、有沒有好月份好年份都跑一次（小豆屬兔、小寶屬鼠、阿嬤屬雞的盤）
  for (const [life, birthYear, animal, zhi] of [['tot', 2023, '兔', '卯'], ['young', 2020, '鼠', '子'], ['old', 1945, '雞', '酉']]) {
    for (const level of ['順', '偏順', '平', '偏守', '守']) {
      for (const taisui of [[], ['值太歲'], ['沖太歲'], ['刑太歲'], ['害太歲'], ['破太歲'], ['沖太歲', '刑太歲']]) {
        for (const extra of [{}, { hardMonths: ['3/5～4/4'], goodMonths: ['6/5～7/6', '9/7～10/7'], goodYears: [2028, 2031] }, { goodYears: [2027] }]) {
          const m = yearMaster({ name: '小寶', year: 2026, animal, zodiacZhi: zhi, taisui, level, birthYear, life, ...extra });
          noBad(life, masterTexts(m), `${life} ${level} ${taisui.join('、')}`);
          assert.deepEqual(lintMaster(m, { birthYear, year: 2026 }), [], `${life} ${level} ${taisui.join('、')}`);
        }
      }
    }
  }
  const kid = yearMaster({ name: '小寶', year: 2026, animal: '鼠', zodiacZhi: '子', level: '順', goodYears: [2028], goodMonths: ['6/5～7/6'], birthYear: 2020, life: 'young' });
  assert.equal(kid.points[0].so, '學才藝、參加比賽、交新朋友，排在今年。');
  // 不帶年紀（上班年紀）和以前一字不差
  const work = yearMaster({ name: '小明', year: 2026, animal: '馬', zodiacZhi: '午', level: '順', goodYears: [2028], goodMonths: ['6/5～7/6'], birthYear: 1990 });
  assert.equal(work.points[0].so, '換跑道、談加薪、進修，排在今年。');
  assert.ok(work.points.some((p) => p.so === '面試、簽約、提案、看房，排在這段。'));
});

test('行事曆提醒：孩子的年份等級、交大運的重心、水星逆行照那一年的年紀講；大人照舊', () => {
  const kid = reminderEvents({ bazi: KID.b, birth: KID.date, today: TODAY, gender: '男', name: '小寶', self: false, kinds: ['years', 'months', 'mercury'], lifeline: KID.L, months: KID.M });
  assert.ok(kid.length > 5);
  for (const e of kid) noBad('young', [e.desc], e.title);
  const years = kid.filter((e) => /^\d{4} 年/.test(e.title));
  assert.ok(years.length > 0);
  for (const e of years) {
    const y = KID.year(Number(e.title.slice(0, 4)));
    assert.ok(e.desc.startsWith(levelText(y.level, 'young')), e.title);
  }
  const yun = kid.find((e) => e.title.startsWith('交大運'));
  assert.ok(yun && yun.desc.includes(SHISHEN_YEAR_YOUNG[KID.b.yun.list.find((d) => d.startYear === 2030).shishen].core));
  assert.ok(kid.some((e) => e.kind === 'mercury' && e.desc.endsWith(MONTH_NOTE.young.水逆)));
  // 學齡前：那一年上小學了（2032 年起）才照上學的孩子講
  const sprout = reminderEvents({ bazi: SPROUT.b, birth: SPROUT.date, today: TODAY, gender: '女', name: '小芽', self: false, kinds: ['years', 'months', 'mercury'], lifeline: SPROUT.L, months: SPROUT.M });
  assert.ok(sprout.length > 5);
  for (const e of sprout) {
    const y = Number((e.title.match(/^(\d{4}) 年/) || [])[1]) || 2027;
    noBad(lifeAt(2026, y), [e.desc], e.title);
  }
  assert.ok(sprout.some((e) => e.kind === 'mercury' && e.desc.endsWith(MONTH_NOTE.tot.水逆)));
  const dad = reminderEvents({ bazi: DAD.b, birth: DAD.date, today: TODAY, gender: '男', kinds: ['years', 'mercury'], lifeline: DAD.L, months: DAD.M });
  for (const e of dad.filter((x) => x.kind === 'mercury')) assert.ok(e.desc.endsWith('重要文件多檢查、簽約多看一次。'));
  for (const e of dad.filter((x) => /^\d{4} 年/.test(x.title))) {
    const y = DAD.year(Number(e.title.slice(0, 4)));
    assert.ok(e.desc.startsWith(levelText(y.level, y.year >= 2035 ? 'old' : 'work')), e.title);
  }
});

test('掃 1932～2026 年出生的虛構盤：孩子、長輩那幾年的時間軸、流月、流年細節、老師卡、提醒都沒有不合年紀的字', () => {
  let charts = 0;
  const lifes = new Set();
  for (let y = 1932; y <= 2026; y += 3) {
    for (const m of [2, 8]) {
      for (const h of [null, 9]) {
        for (const g of ['男', '女']) {
          const date = { y, m, d: 3 + (y % 20) };
          const p = person(date, h === null ? null : { h, mi: 30 }, g, { natal: false });
          if (!p.b.ok) continue;
          charts += 1;
          for (const yr of p.L.years) {
            lifes.add(yr.life);
            noBad(yr.life, yearTexts(yr), `${y}/${m} ${h} ${g} ${yr.year}`);
          }
          for (const mo of p.M) {
            noBad(mo.life, mo.notes.map((n) => n.text), `${y}/${m} ${h} ${g} ${mo.ganzhi}月`);
            noBad(mo.life, mo.warnings.filter((w) => w.score === 0 && !w.sameAs).map((w) => warnTextOf(w, mo.life)).flatMap((w) => [w.position || '', w.explanation, w.advice]), `${y}/${m} ${mo.ganzhi}月其他`);
          }
          for (const yr of [2026, 2028, 2030]) noBad(lifeAt(y, yr), liunianTexts(p, yr), `${y}/${m} ${h} ${g} 流年細節 ${yr}`);
          const ym = masterOf(p, '小明');
          noBad(p.L.years[0].life, masterTexts(ym), `${y}/${m} ${h} ${g} 老師卡`);
          assert.deepEqual(lintMaster(ym, { birthYear: p.b.birthYear, year: p.L.years[0].year }), [], `${y}/${m} ${h} ${g}`);
          for (const e of reminderEvents({ bazi: p.b, birth: date, today: TODAY, gender: g, kinds: ['years', 'months'], lifeline: p.L, months: p.M })) {
            const ly = Number((e.title.match(/^(\d{4}) 年/) || [])[1]) || null;
            if (ly) noBad(lifeAt(y, ly), [e.desc], e.title);
          }
        }
      }
    }
  }
  assert.ok(charts >= 250, `只掃到 ${charts} 張`);
  assert.deepEqual([...lifes].sort(), ['old', 'tot', 'work', 'young']);
});

test('第十七輪：太歲、天剋地沖、沖大運的解讀和建議照年紀講（交叉分析每一筆預警都列，不只分數是 0 的）；名稱、條件、分數不變，大人原樣', () => {
  // 改之前交叉分析看六歲的小寶（虛構）寫「沖太歲：搬家、換工作、家庭變化的機會高」「簽約前細看」「工作、居住的變動先評估」
  const KID_W = /換工作|工作|簽約|合約/;
  const OLD_W = /換工作|工作/;
  const seen = new Set();
  for (const [p, life, bad] of [[SPROUT, 'tot', KID_W], [KID, 'tot', KID_W], [KID, 'young', KID_W], [TEEN, 'young', KID_W], [GRAN, 'old', OLD_W]]) {
    const years = Array.from({ length: 27 }, (_, i) => 2021 + i).filter((y) => y >= p.date.y && lifeAt(p.date.y, y) === life);
    for (const ln of liunian(p.b, years)) {
      for (const w of yearWarnings(p.b, ln).filter((x) => ['taisui', 'ganzhi', 'cycle'].includes(x.category))) {
        const t = warnTextOf(w, life);
        assert.deepEqual([t.id, t.title, t.condition, t.score, t.trigger], [w.id, w.title, w.condition, w.score, w.trigger]);
        assert.doesNotMatch(`${t.explanation}${t.advice}`, bad, `${life} ${ln.year} ${w.title}：${t.explanation}${t.advice}`);
        if (life === 'tot') assert.equal(totBad(`${t.explanation}${t.advice}`), null, `學齡前 ${ln.year} ${w.title}：${t.explanation}${t.advice}`);
        assert.equal(warnTextOf(w, 'work'), w, '大人原樣');
        seen.add(`${life}/${w.trigger.type}`);
      }
    }
  }
  // 掃到的種類（學齡前：沖、刑、破太歲；孩子：沖、刑、害太歲；長輩：沖太歲、刑太歲）——少了代表這個測試沒測到東西
  for (const k of ['tot/沖太歲', 'tot/刑太歲', 'tot/破太歲', 'young/沖太歲', 'young/刑太歲', 'young/害太歲', 'old/沖太歲', 'old/刑太歲']) assert.ok(seen.has(k), `沒掃到 ${k}（掃到 ${[...seen].join('、')}）`);
});

test('第十七輪：交叉分析零用錢那一列用的十神講錢的句子——只有財星有，孩子講零用錢', () => {
  for (const ss of Object.keys(SHISHEN_YEAR_YOUNG)) {
    const m = SHISHEN_YEAR_YOUNG[ss].money;
    if (['劫財', '偏財', '正財'].includes(ss)) {
      assert.match(m, /零用錢/, ss);
      noBad('young', [m], ss);
      // 學齡前沒有零用錢，講東西、花費、壓歲錢
      assert.match(SHISHEN_YEAR_TOT[ss].money, /玩具|花費|壓歲錢|東西/, ss);
      noBad('tot', [SHISHEN_YEAR_TOT[ss].money], ss);
      assert.equal(yearOf(ss, 'young').money, m);
    } else {
      assert.equal(m, undefined, `${ss} 不是財星，交叉分析的零用錢那一列不會用到`);
      assert.equal(SHISHEN_YEAR_TOT[ss].money, undefined, ss);
    }
  }
});

test('伏吟那一句：柱位本來就以「事」結尾（長輩的月柱「兄弟朋友與手上的事」）時不再接「方面的事」；其他柱位、年紀照舊（第十八輪）', () => {
  // 2026-12-18 第十八輪重現（虛構）：媽媽（1962/11/20 09:00 女）2031 年辛亥和月柱一樣，69 歲那年寫
  // 「兄弟朋友與手上的事方面的事容易重複」；人生時間軸、八字流年細節、解惑的「今年」都是這一句
  const MOM = person({ y: 1962, m: 11, d: 20 }, { h: 9, mi: 0 }, '女', { natal: false });
  const fu = (p, year, words) => liunian(p.b, [year], words)[0].triggers.find((t) => t.type === '伏吟');
  assert.equal(fu(MOM, 2031, OLD_LIUNIAN).text, '流年辛亥和月柱一模一樣（伏吟）：兄弟朋友與手上的事容易重複、反覆，宜靜不宜動。');
  assert.ok(MOM.year(2031).events.some((e) => e.text === '流年辛亥和月柱一模一樣（伏吟）：兄弟朋友與手上的事容易重複、反覆，宜靜不宜動。'));
  // 大人、孩子的柱位不是「事」結尾：照舊接「方面的事」
  assert.equal(fu(MOM, 2031).text, '流年辛亥和月柱一模一樣（伏吟）：工作與兄弟同儕方面的事容易重複、反覆，宜靜不宜動。');
  assert.equal(fu(MOM, 2031, YOUNG_LIUNIAN).text, '流年辛亥和月柱一模一樣（伏吟）：讀書與兄弟、同學方面的事容易重複、反覆，宜靜不宜動。');
  // 每一套柱位講法、每一柱：伏吟、沖合、天剋地沖都不會出現「事方面的事」
  for (const words of [undefined, liunianWords('tot'), YOUNG_LIUNIAN, OLD_LIUNIAN]) {
    for (let y = 1963; y <= 2062; y += 1) {
      const [ln] = liunian(MOM.b, [y], words);
      for (const t of [...ln.triggers, ...ln.relations].map((x) => x.text)) assert.doesNotMatch(t, /事方面的事/, `${y}：${t}`);
    }
  }
});
