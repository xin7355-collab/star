// 建議路線的第一步在今年的流年快過完時不排今年（第四十八輪）。2026-12-19 用虛構的王小明（1990 年生）重現：
// (1) 12 月看，每條路線的第一步都寫成「2026（36 歲）：準備：補能力…」「2026（36 歲）：用兼職、打工或假日班試做…」，
//     那一年的流年到立春（2/4）只剩七週；老師總評「建議路線」那一點的「怎麼做」就是這一步，看得到。
// (2) 隔年 1 月（立春前，時間軸第一年還是 2026）看，寫的是已經過去的那一年；補充想法
//     「今年 2026（36 歲）流年「注意」，不建議裸辭：今年先上課…」也把 2026 叫成「今年」。
// 第三十六輪把好時機、近幾年、半年內換、衝的年份改成從明年排，第一步沒改。改成：快過完時（age.js 的 lateInYear）
// 第一步不寫年份——準備、試做、上課是現在就開始，不改寫成明年（寫明年等於叫人再等幾週，還會和「正式轉換」排在同一年）；
// 裸辭那句改講這段流年到幾月結束；留下往上走的「今年開始學會用 AI」改成「現在就開始」。年中照舊。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerPlan, careerMaster, careerClosing } from '../js/core/jobs.js';
import { lateInYear } from '../js/core/age.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const MID = { y: 2026, m: 6, d: 15 };
const DEC = { y: 2026, m: 12, d: 19 };
const JAN = { y: 2027, m: 1, d: 15 };
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const TALENT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'], count: 2 }];
const YEARS = Array.from({ length: 12 }, (_, i) => ({ year: 2026 + i, level: ['平', '順', '小順', '大順', '平', '順'][i % 6], tags: [] }));
const BY = 1990;
// 每一條會寫第一步的路線各一種填法
const FORMS = {
  start: { current: 'student', targets: ['ai_eng'] },
  prep: { current: 'accountant', targets: ['ai_eng'], runway: 'half' },
  side: { current: 'accountant', targets: ['creator'], runway: 'none' },
  switch: { current: 'accountant', targets: ['ai_eng'], runway: 'year' },
  try: { current: 'accountant', targets: ['9112'] },
  pension: { current: 'mil_comm', service: 'mil', rank: 'nco', svcYears: '15', targets: ['2512'] },
};
const plan = (form, today, extra = {}) => careerPlan({ ranked: RANKED, ys: YS, years: YEARS, birthYear: BY, ...form, ...extra, today });
const pathPoint = (m) => m.points.find((p) => p.claim.startsWith('建議路線：'));

test('這幾個日子：12/19、隔年 1/15（立春前）是今年的流年快過完，6/15 不是', () => {
  assert.equal(lateInYear(DEC, YEARS[0]), true);
  assert.equal(lateInYear(JAN, YEARS[0]), true);
  assert.equal(lateInYear(MID, YEARS[0]), false);
});

test('每條路線：年中第一步照舊寫「2026（36 歲）：」；12 月、隔年 1 月不寫年份，其餘一字不差，總評「怎麼做」跟著改', () => {
  for (const [id, form] of Object.entries(FORMS)) {
    const mid = plan(form, MID);
    assert.equal(mid.path.id, id);
    assert.match(mid.path.steps[0], /^2026（36 歲）：/, id);
    const want = mid.path.steps[0].replace(/^2026（36 歲）：/, '');
    for (const today of [DEC, JAN]) {
      const p = plan(form, today);
      const tag = `${id} ${today.y}/${today.m}`;
      assert.equal(p.path.id, id, tag);
      assert.equal(p.path.steps[0], want, tag);
      // 整條路線都不再寫快過完的那一年（轉換排明年以後）
      for (const s of p.path.steps) assert.doesNotMatch(s, /2026（/, `${tag}：${s}`);
      const m = careerMaster(p, TALENT, BY);
      assert.equal(pathPoint(m).so, want, tag);
      assert.deepEqual(lintMaster(m, { birthYear: BY }), [], tag);
      for (const s of p.path.steps) assert.deepEqual(voiceProblems(s), [], s);
      // 老師叮嚀不叫快過完的那一年「今年」
      assert.doesNotMatch(careerClosing(p, [], BY), /今年/, tag);
    }
  }
});

test('沒填出生年：年中第一步寫「2026 年：」，12 月、隔年 1 月不寫', () => {
  for (const [id, form] of Object.entries(FORMS)) {
    if (id === 'pension') continue; // 撐到月退要出生年才算得出屆齡，另外有測
    const mid = plan(form, MID, { birthYear: null });
    assert.match(mid.path.steps[0], /^2026 年：/, id);
    const want = mid.path.steps[0].replace(/^2026 年：/, '');
    for (const today of [DEC, JAN]) {
      const p = plan(form, today, { birthYear: null });
      assert.equal(p.path.steps[0], want, `${id} ${today.y}/${today.m}`);
      for (const s of p.path.steps) assert.doesNotMatch(s, /2026 年/, s);
    }
  }
});

test('今年流年「注意」、不建議裸辭：年中照舊講「今年…」；快過完時講這段流年到幾月結束，不叫 2026「今年」', () => {
  const warn = YEARS.map((y, i) => (i === 0 ? { ...y, level: '注意' } : y));
  const naked = (p) => p.notes.filter((n) => /裸辭/.test(n.text)).map((n) => n.text);
  const form = { ...FORMS.prep, years: warn };
  assert.deepEqual(naked(plan(form, MID)), ['今年 2026（36 歲）流年「注意」，不建議裸辭：今年先上課、做作品、存錢，2027（37 歲）再轉。']);
  assert.deepEqual(naked(plan(form, MID, { birthYear: null })), ['今年（2026）流年「注意」，不建議裸辭：今年先上課、做作品、存錢，2027 年再轉。']);
  for (const today of [DEC, JAN]) {
    const got = naked(plan(form, today));
    assert.deepEqual(got, ['2026（36 歲）的流年「注意」到 2027 年 2 月初才結束：這段期間不建議裸辭，先上課、做作品、存錢，2027（37 歲）再轉。']);
    assert.deepEqual(voiceProblems(got[0]), []);
    assert.deepEqual(naked(plan(form, today, { birthYear: null })),
      ['2026 年的流年「注意」到 2027 年 2 月初才結束：這段期間不建議裸辭，先上課、做作品、存錢，2027 年再轉。']);
  }
  // 後面沒有可以轉的年份（每年都「小心」）：不寫「哪一年再轉」
  const bad = YEARS.map((y) => ({ ...y, level: '小心' }));
  const none = naked(plan({ ...FORMS.prep, years: bad }, DEC));
  assert.deepEqual(none, ['2026（36 歲）的流年「小心」到 2027 年 2 月初才結束：這段期間不建議裸辭，先上課、做作品、存錢。']);
});

test('留下往上走：例行工作容易被 AI 取代的那一步，年中講「今年開始學」，快過完時講「現在就開始學」', () => {
  const stay = { current: 'accountant', tenure: 'gt10' };
  const ai = (p) => p.path.steps.find((s) => /AI/.test(s));
  assert.equal(plan(stay, MID).path.id, 'stay');
  assert.equal(ai(plan(stay, MID)), '現在工作裡例行的部分容易被 AI 自動化：今年開始學會用 AI 做事，往需要判斷、溝通的內容靠。');
  for (const today of [DEC, JAN]) {
    const p = plan(stay, today);
    assert.equal(p.path.id, 'stay');
    assert.equal(ai(p), '現在工作裡例行的部分容易被 AI 自動化：現在就開始學會用 AI 做事，往需要判斷、溝通的內容靠。');
    for (const s of p.path.steps) assert.doesNotMatch(s, /今年|2026（/, s);
  }
});

test('沒給今天（舊的呼叫方式）：和年中一樣，第一步寫今年', () => {
  const p = careerPlan({ ranked: RANKED, ys: YS, years: YEARS, birthYear: BY, ...FORMS.prep });
  assert.match(p.path.steps[0], /^2026（36 歲）：準備：/);
});
