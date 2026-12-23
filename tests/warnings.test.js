// 命理預警 V1.0（docs/DECISIONS.md 2026-12-04 的規格）：地支關係、神煞查表、流年／流月／流日預警、去重、
// 立春換年、缺資料時的降級、每筆的欄位與用字。生日都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRaw } from '../js/ui/birthform.js';
import { buildBazi, branchRelations, liunian, liChunYear, ZHI } from '../js/core/bazi.js';
import { YANGREN, FEIREN, jieSha, zaiSha, baiHu, shenshaHits } from '../js/core/shensha-rules.js';
import { SHENSHA_SOURCE, SCHOOLS, citeText } from '../js/core/sources.js';
import { yearWarnings, monthWarnings, dayWarnings, strongestRelations, warnRule } from '../js/core/warnings.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { buildReading } from '../js/core/reading.js';
import { dayFactors } from '../js/core/daily.js';
import { baziDay } from '../js/core/verdict.js';
import { personalDay } from '../js/core/timing.js';
import { zoneToday, DEFAULT_TZ } from '../js/core/tz.js';
import * as TEXT from '../js/core/warning-texts.js';

const TODAY = { y: 2026, m: 12, d: 4 };
const raw = (y, m, d, time = '10:00') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: !!time, time: time || null, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
const baziOf = (y, m, d, time, today = TODAY) => buildBazi(readRaw(raw(y, m, d, time)).value, { gender: '男', sect: 1, solarTime: 'standard', today });
const idx = (z) => ZHI.indexOf(z);
const pair = (a, b) => [a, b].sort().join('');

// ── 1～3：十二地支 144 組逐一比對（獨立寫一份對照表，不抄程式裡的）
test('十二地支 144 組：六沖、六合、半合、拱合、三刑、自刑、六害、六破都和通行對照表一致', () => {
  const set = (list) => new Set(list.map(([a, b]) => pair(a, b)));
  const CHONG = set([['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']]);
  const HE = set([['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']]);
  const XING = set([['寅', '巳'], ['巳', '申'], ['寅', '申'], ['丑', '戌'], ['戌', '未'], ['丑', '未'], ['子', '卯']]); // 三刑兩兩相刑＋子卯
  const HAI = set([['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']]);
  const PO = set([['子', '酉'], ['卯', '午'], ['巳', '申'], ['寅', '亥'], ['辰', '丑'], ['未', '戌']]);
  const SANHE = ['申子辰', '寅午戌', '巳酉丑', '亥卯未'];
  let checked = 0;
  for (const a of ZHI) {
    for (const b of ZHI) {
      const rel = branchRelations(a, b);
      checked += 1;
      if (a === b) {
        assert.deepEqual(rel, ['同支', ...('辰午酉亥'.includes(a) ? ['自刑'] : [])], `${a}${b}`);
        continue;
      }
      const k = pair(a, b);
      const g = SANHE.find((x) => x.includes(a) && x.includes(b));
      const expect = [
        HE.has(k) ? '六合' : null,
        g ? (g[1] === a || g[1] === b ? '半合' : '拱合') : null,
        CHONG.has(k) ? '六沖' : null,
        XING.has(k) ? '相刑' : null,
        HAI.has(k) ? '相害' : null,
        PO.has(k) ? '相破' : null,
      ].filter(Boolean);
      assert.deepEqual(rel, expect, `${a}${b}`);
    }
  }
  assert.equal(checked, 144);
  // 同一對只取最強的：寅申是沖又刑，算沖；巳申是合又刑又破，合、刑各一
  assert.deepEqual(strongestRelations('寅', '申'), { neg: '六沖', pos: null, all: ['六沖', '相刑'] });
  assert.deepEqual([strongestRelations('巳', '申').neg, strongestRelations('巳', '申').pos], ['相刑', '六合']);
});

// ── 神煞查表
test('神煞查表：羊刃只論陽干、飛刃是羊刃的對沖、劫煞與災煞依三合局、白虎古籍與坊間兩種', () => {
  assert.deepEqual(YANGREN, { 甲: '卯', 丙: '午', 戊: '午', 庚: '酉', 壬: '子' });
  for (const g of '乙丁己辛癸') assert.equal(YANGREN[g], undefined, `${g} 是陰干，沒有羊刃`);
  for (const g of Object.keys(YANGREN)) assert.ok(branchRelations(YANGREN[g], FEIREN[g]).includes('六沖'), `${g} 的飛刃要是羊刃的對沖`);
  assert.deepEqual(Object.keys(FEIREN), Object.keys(YANGREN));
  // 劫煞：三合局的絕位；災煞：將星（子午卯酉）的對沖、在劫煞的下一位
  const J = { 申: '巳', 子: '巳', 辰: '巳', 寅: '亥', 午: '亥', 戌: '亥', 巳: '寅', 酉: '寅', 丑: '寅', 亥: '申', 卯: '申', 未: '申' };
  const Z = { 申: '午', 子: '午', 辰: '午', 寅: '子', 午: '子', 戌: '子', 巳: '卯', 酉: '卯', 丑: '卯', 亥: '酉', 卯: '酉', 未: '酉' };
  for (const z of ZHI) {
    assert.equal(jieSha(z), J[z], `劫煞 ${z}`);
    assert.equal(zaiSha(z), Z[z], `災煞 ${z}`);
    assert.equal(ZHI[(idx(jieSha(z)) + 1) % 12], zaiSha(z), `災煞「常居刼煞之前」：${z}`);
  }
  // 白虎：古籍在歲後四辰；坊間反方向在歲前四辰
  const animals = (y) => { const b = baiHu(ZHI[((y - 4) % 12 + 12) % 12]); return [b.classic, b.folk]; };
  assert.deepEqual(animals(2024), ['子', '申']); // 甲辰：古籍屬鼠、坊間屬猴
  assert.deepEqual(animals(2025), ['丑', '酉']); // 乙巳：牛、雞
  assert.deepEqual(animals(2026), ['寅', '戌']); // 丙午：虎、狗
  assert.deepEqual(baiHu('子'), { classic: '申', folk: '辰' });
  // 每種都寫了起算基準與出處
  for (const k of ['羊刃', '飛刃', '劫煞', '災煞', '白虎', '白虎坊間']) assert.ok(SHENSHA_SOURCE[k].length > 20, k);
  // 某個地支是誰的神煞：甲日、年支午、日支子 → 酉是飛刃；巳是劫煞（日支子的申子辰）；子是災煞（年支午的寅午戌）
  assert.deepEqual(shenshaHits('酉', { dayGan: '甲', yearZhi: '午', dayZhi: '子' }), [{ name: '飛刃', by: '日干' }]);
  assert.deepEqual(shenshaHits('巳', { dayGan: '甲', yearZhi: '午', dayZhi: '子' }), [{ name: '劫煞', by: '日支' }]);
  assert.deepEqual(shenshaHits('子', { dayGan: '乙', yearZhi: '午', dayZhi: '戌' }), [{ name: '災煞', by: '年支、日支' }]);
});

// ── 4：流年換年邊界（以立春為準）
test('流年以立春換年：2027-01-15 還是丙午年，人生時間軸從 2026 起算；立春後才是丁未年。綜合解讀的「2027 年重點」排 2027 丁未並點明 2 月初立春起（第五十三輪）', () => {
  assert.equal(liChunYear({ y: 2027, m: 1, d: 15 }), 2026);
  assert.equal(liChunYear({ y: 2027, m: 2, d: 5 }), 2027);
  const jan = { y: 2027, m: 1, d: 15 };
  const b = baziOf(1990, 8, 15, '06:20', jan);
  const L = buildLifeline({ bazi: b, natal: null, birth: { y: 1990, m: 8, d: 15 }, today: jan });
  assert.deepEqual([L.years[0].year, L.years[0].ganzhi], [2026, '丙午']);
  const feb = { y: 2027, m: 2, d: 5 };
  const L2 = buildLifeline({ bazi: b, natal: null, birth: { y: 1990, m: 8, d: 15 }, today: feb });
  assert.deepEqual([L2.years[0].year, L2.years[0].ganzhi], [2027, '丁未']);
  // 綜合解讀這一區的標題是月曆的年（2027 年重點）：1 月排 2027 丁未、點明立春起，不再把丙午寫在 2027 底下
  const R = buildReading({ bazi: b, birth: { y: 1990, m: 8, d: 15 }, today: jan });
  assert.match(JSON.stringify(R), /2027 流年 丁未（2 月初立春起）是你的/);
  assert.doesNotMatch(JSON.stringify(R), /丙午/);
  const R2 = buildReading({ bazi: b, birth: { y: 1990, m: 8, d: 15 }, today: feb });
  assert.match(JSON.stringify(R2), /2027 流年 丁未 是你的/);
});

// ── 5：流月以節氣換月，流月沖流年用的是那個月所在的立春年
test('流月：子月沖丙午年（月沖歲）；2028 年 1 月的丑月還屬丁未年，和流年天剋地沖', () => {
  const b = baziOf(1990, 8, 15, '06:20');
  const M = monthsAhead({ bazi: b, today: TODAY, months: 16 });
  const zi = M.find((m) => m.ganzhi === '庚子');
  assert.ok(zi.warnings.some((w) => w.trigger.type === '月沖歲' && w.trigger.to === '丙午' && w.score === 0));
  const chou = M.find((m) => m.ganzhi === '癸丑' && m.start.y === 2028);
  assert.ok(chou.warnings.some((w) => w.trigger.type === '月歲天剋地沖' && w.trigger.to === '丁未'), '小寒到立春之間還是上一個立春年');
  // 分數沿用原本：只有沖日支、合日支、沖生肖影響等級；其他都是 0 分
  for (const m of M) for (const w of m.warnings) if (!(w.trigger.type === '六沖' && ['日柱', '生肖'].includes(w.pillar)) && !(w.trigger.type === '六合' && w.pillar === '日柱')) assert.equal(w.score, 0, `${m.ganzhi} ${w.title}`);
});

// ── 6：流日跨日與時區
test('流日：台灣時間午夜換日（UTC 15:59 和 16:00 差一天），日柱也差一天', () => {
  const before = zoneToday(DEFAULT_TZ, Date.parse('2026-12-04T15:59:00Z'));
  const after = zoneToday(DEFAULT_TZ, Date.parse('2026-12-04T16:00:00Z'));
  assert.deepEqual([before, after], [{ y: 2026, m: 12, d: 4 }, { y: 2026, m: 12, d: 5 }]);
  const b = baziOf(1990, 8, 15, '06:20');
  const g1 = personalDay(before, b).ganzhi;
  const g2 = personalDay(after, b).ganzhi;
  assert.notEqual(g1, g2);
  assert.equal(ZHI[(idx(g1[1]) + 1) % 12], g2[1]);
  assert.equal(dayWarnings(before, b)[0]?.period.ganzhi ?? g1, g1);
});

// ── 7：大運與流年
test('大運與流年：歲運並臨跟著喜忌放大；流年和大運天剋地沖時寫明，但只扣一次沖大運', () => {
  const b = baziOf(1990, 8, 15, '06:20');
  // 從這張盤的大運裡找出歲運並臨與歲運天剋地沖的年份
  const years = Array.from({ length: 80 }, (_, i) => 1995 + i);
  const lns = liunian(b, years);
  const same = lns.find((ln) => ln.triggers.some((t) => t.type === '歲運並臨'));
  const both = lns.find((ln) => ln.triggers.some((t) => t.type === '沖大運' && t.both));
  assert.ok(same && both, '這張盤 80 年內兩種都會出現');
  const w1 = yearWarnings(b, same, { toneSum: 2 }).find((w) => w.trigger.type === '歲運並臨');
  const w2 = yearWarnings(b, same, { toneSum: -1 }).find((w) => w.trigger.type === '歲運並臨');
  assert.deepEqual([w1.score, w2.score, w1.pillar, w1.category], [0.5, -1, '大運', 'cycle']);
  const ws = yearWarnings(b, both);
  const c = ws.filter((w) => w.pillar === '大運' && w.trigger.type === '沖大運');
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].title, c[0].score], ['歲運天剋地沖', -1]);
});

// ── 8：去重
test('去重：天剋地沖已含地支沖；年柱地支和生肖相同時，天剋地沖（年柱）和沖太歲只扣一次', () => {
  // 日柱壬子：2026 丙午和日柱天剋地沖，日柱的子午沖不再另外扣
  const b = baziOf(1990, 8, 15, '06:20');
  const ws = yearWarnings(b, liunian(b, [2026])[0]);
  const tk = ws.find((w) => w.trigger.type === '天剋地沖' && w.pillar === '日柱');
  const chong = ws.find((w) => w.trigger.type === '六沖' && w.pillar === '日柱');
  assert.deepEqual([tk.score, chong.score, chong.sameAs], [-1.5, 0, tk.id]);
  // 年柱壬子、屬鼠（1972-03-01）：2026 的天剋地沖（年柱）和沖太歲是同一個子午沖
  const r = baziOf(1972, 3, 1, '10:00');
  assert.deepEqual([r.pillars[0].gan + r.pillars[0].zhi, r.zodiac.name], ['壬子', '鼠']);
  const rs = yearWarnings(r, liunian(r, [2026])[0]);
  const yearTk = rs.find((w) => w.trigger.type === '天剋地沖' && w.pillar === '年柱');
  const taisui = rs.find((w) => w.trigger.type === '沖太歲');
  assert.deepEqual([yearTk.score, taisui.score, taisui.sameAs], [-1.5, 0, yearTk.id]);
  assert.equal(rs.filter((w) => w.pillar === '年柱' && w.category === 'branch').length, 0, '年柱和生肖相同時，年柱的關係就是太歲，不另列');
  // 人生時間軸的分數跟著少扣一次（標籤照樣寫出兩種說法）
  const L = buildLifeline({ bazi: r, natal: null, birth: { y: 1972, m: 3, d: 1 }, today: TODAY, years: 1 });
  assert.ok(L.years[0].tags.includes('天剋地沖') && L.years[0].tags.includes('沖太歲'));
  assert.equal(L.years[0].warnings.reduce((s, w) => s + w.score, 0), rs.reduce((s, w) => s + w.score, 0));
  // 年柱和生肖不同（立春到春節之間出生）：年柱的沖另外算，原本完全沒算到
  const x = baziOf(2026, 2, 10, '10:00');
  assert.notEqual(x.pillars[0].zhi, ZHI[x.zodiac.index]);
  const xs = yearWarnings(x, liunian(x, [2044])[0]); // 2044 甲子年沖年柱午（2032 壬子是天剋地沖，沖已經算在裡面）
  assert.ok(xs.some((w) => w.pillar === '年柱' && w.trigger.type === '六沖' && w.score === -0.5));
  const x32 = yearWarnings(x, liunian(x, [2032])[0]);
  assert.deepEqual(x32.filter((w) => w.pillar === '年柱' && w.score < 0).map((w) => [w.trigger.type, w.score]), [['天剋地沖', -1.5]]);
});

test('流日的平衡：沖生肖、沖日支才扣分，刑害破只提醒（一天講一條）；年柱、月柱、時柱只提醒；合一天只加一次', () => {
  const b = baziOf(1990, 8, 15, '06:20'); // 生肖午、日支子
  let both = null;
  let mixed = null;
  let info = null;
  for (let i = 0; i < 400 && !(both && mixed && info); i += 1) {
    const dt = new Date(Date.UTC(2027, 0, 1 + i));
    const date = { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
    const ws = dayWarnings(date, b);
    const minor = ws.filter((w) => ['生肖', '日柱'].includes(w.pillar) && ['相刑', '自刑', '相害', '相破'].includes(w.trigger.type));
    if (!both && minor.length === 2) both = { date, ws };
    if (!mixed && ws.some((w) => w.trigger.type === '六沖' && ['生肖', '日柱'].includes(w.pillar)) && minor.length === 1) mixed = { date, ws };
    if (!info && ws.some((w) => w.score === 0 && !['生肖', '日柱'].includes(w.pillar))) info = { date, ws };
  }
  assert.ok(both && mixed && info);
  assert.deepEqual(both.ws.filter((w) => ['相刑', '自刑', '相害', '相破'].includes(w.trigger.type)).map((w) => w.score), both.ws.filter((w) => ['相刑', '自刑', '相害', '相破'].includes(w.trigger.type)).map(() => 0), '刑害破不扣分');
  assert.deepEqual(mixed.ws.filter((w) => w.score < 0).map((w) => [w.trigger.type, w.score]), [['六沖', -1]], '同一天有沖也有刑害破：只扣沖那一條');
  for (const w of [...both.ws, ...info.ws]) if (!['生肖', '日柱'].includes(w.pillar)) assert.equal(w.score, 0, w.title);
  // 這一天的答案用的就是這份：八字那一家只列有計分的，刑害破不在裡面；講原因的那份（factors）只給一條，生肖的先講
  const side = baziDay(both.date, b);
  for (const x of side.items) assert.doesNotMatch(x.k, /刑|害|破/);
  assert.equal(side.items.length, 2 + both.ws.filter((w) => w.score).length);
  const f = dayFactors({ date: both.date, bazi: b });
  assert.deepEqual([f.minor.pillar, ['相刑', '自刑', '相害', '相破'].includes(f.minor.type)], ['生肖', true]);
  assert.deepEqual(f.warnings, both.ws, '同一份預警，不另外算一次');
  // 合一天只加一次 0.5：一年裡每一天都數過
  let twice = 0;
  for (let i = 0; i < 366; i += 1) {
    const dt = new Date(Date.UTC(2027, 0, 1 + i));
    const pos = dayWarnings({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }, b).filter((w) => w.score > 0);
    assert.ok(pos.length <= 1 && pos.every((w) => w.score === 0.5));
    twice += pos.length;
  }
  assert.ok(twice > 30, '合的日子要測得到');
});

// ── 9、10：缺出生時間、八字不完整
test('沒有出生時間：時柱不比，其他照常；八字算不出來或沒給：回空的、不丟例外', () => {
  const b = baziOf(1990, 8, 15, null);
  assert.equal(b.pillars[3], null);
  const ws = [...yearWarnings(b, liunian(b, [2026])[0]), ...monthWarnings(b, { ganzhi: '庚子', start: { y: 2026, m: 12, d: 7 } }), ...dayWarnings({ y: 2026, m: 12, d: 4 }, b)];
  assert.ok(ws.length > 0);
  assert.ok(ws.every((w) => w.pillar !== '時柱'));
  assert.deepEqual(yearWarnings(null, null), []);
  assert.deepEqual(yearWarnings({ ok: false }, { year: 2026 }), []);
  assert.deepEqual(monthWarnings(undefined, { ganzhi: '庚子', start: TODAY }), []);
  assert.deepEqual(dayWarnings(TODAY, { ok: false, error: '日期不存在' }), []);
});

// ── 白虎：古籍、坊間兩種都列
test('白虎：2026 屬虎是古籍算法、屬狗是坊間農民曆的排法，各自標出處、都不扣分', () => {
  const tiger = baziOf(1986, 5, 1, '10:00'); // 丙寅年、屬虎
  const dog = baziOf(1982, 5, 1, '10:00'); // 壬戌年、屬狗
  assert.deepEqual([tiger.zodiac.name, dog.zodiac.name], ['虎', '狗']);
  const t = yearWarnings(tiger, liunian(tiger, [2026])[0]).filter((w) => w.trigger.type.startsWith('白虎'));
  const d = yearWarnings(dog, liunian(dog, [2026])[0]).filter((w) => w.trigger.type.startsWith('白虎'));
  assert.deepEqual(t.map((w) => w.trigger.type), ['白虎']);
  assert.deepEqual(d.map((w) => w.trigger.type), ['白虎坊間']);
  assert.match(t[0].school, /協紀辨方書/);
  assert.match(d[0].school, /坊間農民曆/);
  assert.equal(t[0].score + d[0].score, 0);
});

// ── 每筆的欄位與用字
const BANNED = /一定|必有|必定|必然|注定|血光|車禍|車關|開刀|橫死|喪命|機率|%/;
test('每筆預警都有代號、類別、期間、觸發條件、命盤位置、嚴重度、解讀與建議；代號不重複；沒有定論式的字眼', () => {
  const people = [baziOf(1990, 8, 15, '06:20'), baziOf(1972, 3, 1, '10:00'), baziOf(1986, 5, 1, null), baziOf(2026, 2, 10, '22:40')];
  let total = 0;
  for (const b of people) {
    const lists = [
      ...liunian(b, Array.from({ length: 12 }, (_, i) => 2026 + i)).map((ln) => yearWarnings(b, ln)),
      ...monthsAhead({ bazi: b, today: TODAY, months: 12 }).map((m) => m.warnings),
      ...Array.from({ length: 60 }, (_, i) => { const dt = new Date(Date.UTC(2026, 11, 4 + i)); return dayWarnings({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }, b); }),
    ];
    for (const ws of lists) {
      assert.equal(new Set(ws.map((w) => w.id)).size, ws.length, '同一期間的代號不能重複');
      for (const w of ws) {
        total += 1;
        for (const k of ['id', 'category', 'pillar', 'school', 'title', 'condition', 'position', 'explanation', 'advice']) assert.ok(typeof w[k] === 'string' && w[k].length, `${w.id} 少了 ${k}`);
        assert.ok(['year', 'month', 'day'].includes(w.period.kind) && w.period.ganzhi.length === 2, w.id);
        assert.ok(w.trigger.type && w.trigger.from, w.id);
        assert.ok(['info', 'notice', 'caution'].includes(w.severity), w.id);
        assert.equal(typeof w.score, 'number');
        assert.doesNotMatch(`${w.title}${w.condition}${w.explanation}${w.advice}`, BANNED, w.id);
      }
    }
  }
  assert.ok(total > 500, `抽查了 ${total} 筆`);
  // 文字檔本身也掃一次（包含現在沒觸發到的類型）
  const all = JSON.stringify([TEXT.RELATION, TEXT.TRIGGER, TEXT.POSITION_TEXT, TEXT.SCHOOL, SHENSHA_SOURCE]);
  assert.doesNotMatch(all, BANNED);
});

test('出處與流派（V2 第 2 輪 L1）：每種神煞都查得到出處、其他類別沒有古籍出處；白虎兩種排法、太歲（民俗）、子平的沖合刑害標不同流派', () => {
  // 加一個屬狗的（1982 壬戌年）：坊間排法的白虎才掃得到
  const people = [baziOf(1990, 8, 15, '06:20'), baziOf(1972, 3, 1, '10:00'), baziOf(1986, 5, 1, null), baziOf(1982, 5, 1, '10:00')];
  const rules = new Map();
  for (const b of people) {
    const lists = [
      ...liunian(b, Array.from({ length: 24 }, (_, i) => 2020 + i)).map((ln) => yearWarnings(b, ln)),
      ...monthsAhead({ bazi: b, today: TODAY, months: 12 }).map((m) => m.warnings),
      ...Array.from({ length: 60 }, (_, i) => { const dt = new Date(Date.UTC(2026, 11, 4 + i)); return dayWarnings({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }, b); }),
    ];
    for (const w of lists.flat()) {
      const r = warnRule(w);
      assert.equal(r.id, `warn.${w.category}.${w.trigger.type}`);
      assert.ok(Object.hasOwn(SCHOOLS, r.school), `${r.id}：流派 ${r.school} 沒登記`);
      if (w.category === 'shensha') {
        assert.equal(w.cite, `shensha:${w.trigger.type}`);
        assert.notEqual(citeText(w.cite), '', `${r.id} 的出處查不到`);
      } else assert.equal(w.cite, null, `${r.id}：沖合刑害、太歲、大運這幾類不掛古籍出處`);
      if (rules.has(r.id)) assert.deepEqual(rules.get(r.id), r, `${r.id} 每次都要標一樣的流派和出處`);
      rules.set(r.id, r);
    }
  }
  for (const k of ['羊刃', '飛刃', '劫煞', '災煞', '白虎', '白虎坊間']) assert.ok(rules.has(`warn.shensha.${k}`), `沒掃到 ${k}`);
  assert.equal(rules.get('warn.shensha.白虎').school, 'baihu-classic');
  assert.equal(rules.get('warn.shensha.白虎坊間').school, 'baihu-almanac');
  assert.equal(rules.get('warn.shensha.羊刃').school, 'ziping');
  const ids = [...rules.keys()];
  for (const cat of ['taisui', 'branch', 'ganzhi']) assert.ok(ids.some((id) => id.startsWith(`warn.${cat}.`)), `沒掃到 ${cat}`);
  for (const [id, r] of rules) {
    if (id.startsWith('warn.taisui.')) assert.equal(r.school, 'folk-taisui', id);
    if (/^warn\.(branch|ganzhi|cycle)\./.test(id)) assert.equal(r.school, 'ziping', id);
  }
});
