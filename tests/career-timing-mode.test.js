// 工作頁老師總評的時機（第三十六輪）。2026-12-18 用 105 位虛構的大人（1967～2007 每兩年 × 5 個生日）× 8 種填法掃描：
// (1) 12 月看，總評把今年排成時機：「2026（36 歲）是轉換的好時機」「2026（59 歲）是衝的年份」，那一年的流年到立春只剩七週；
//     1967 年生（明年滿 60）的每一種填法都排 2026。
// (2) 時機那一點寫「好時機」「衝的年份」，同一頁工作時間軸的那一年卻標「穩」（流年平，或順而沒有變動、升遷的訊號）：
//     840 組有 251 組對不上；流年要守的年份標「守」，總評寫「是轉換的時機」。
// 改成：離下一個立春 90 天內（lateInYear），轉換、衝刺、別裸辭、長輩開始新的事都從明年排；
// 時機那一點照時間軸那一年的衝、穩、守講（衝：好時機、衝的年份；穩：照計畫…；守：宜守，…先求穩），只有衝的年份標好。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerPlan, careerMaster, GO_TAGS } from '../js/core/jobs.js';
import { lateInYear } from '../js/core/age.js';
import { careerTimeline } from '../js/core/career.js';
import { lintMaster } from './helpers/copy-lint.js';

const LATE = { y: 2026, m: 12, d: 18 };
const MID = { y: 2026, m: 6, d: 15 };
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
// 兩家同斷的天賦（畫面上 buildCareer 一定會給一型）：沒有天賦時，長輩、快 60 歲的空表單只剩一點，那是另一件事
const TALENT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'], count: 2 }];
const FORMS = {
  empty: {},
  stay: { current: 'accountant', tenure: 'gt10' },
  prep: { current: 'accountant', targets: ['ai_eng'], runway: 'half' },
  soon: { current: 'accountant', targets: ['ai_eng'], when: 'soon' },
  side: { current: 'accountant', targets: ['creator'], runway: 'none' },
  sw: { current: 'accountant', targets: ['ai_eng'], runway: 'year' },
  start: { current: 'student', targets: ['ai_eng'] },
  explore: { current: 'student' },
  move: { current: 'ai_eng', targets: ['accountant'] },
  // 軍職再 5 年服滿 20 年：撐到月退再轉，年份落在時間軸裡
  pension: { current: 'mil_comm', service: 'mil', rank: 'nco', svcYears: '15', targets: ['2512'] },
};

// 合成的 10 年：固定種子的亂數，順到小心、有沒有變動和升遷的訊號都排得到
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const LEVELS = ['順', '偏順', '平', '偏守', '守'];
const TAGS = [...GO_TAGS, '比肩年', '劫財年', '正印年', '值太歲', '天干是喜用'];
const decade = (r) => Array.from({ length: 10 }, (_, i) => ({
  year: 2026 + i,
  level: LEVELS[Math.floor(r() * LEVELS.length)],
  tags: [...new Set(Array.from({ length: Math.floor(r() * 3) }, () => TAGS[Math.floor(r() * TAGS.length)]))],
}));
const yr = (y, by) => `${y}（${y - by} 歲）`;
// 時機那一點：結論以年份開頭（60 歲前排不到時是「…適合開始新的事」，另外看）
const timingOf = (m) => m.points.find((p) => /^\d{4}（\d+ 歲）/.test(p.claim));

test('lateInYear：離下一個立春 90 天內才算快過完（約立冬起），立春前一天照算；年中、孩子從 18 歲排起的年份、沒給今天都不算', () => {
  const y0 = { year: 2026 };
  assert.equal(lateInYear({ y: 2026, m: 11, d: 5 }, y0), false); // 離 2027/2/4 還有 91 天
  assert.equal(lateInYear({ y: 2026, m: 11, d: 6 }, y0), true); // 90 天
  assert.equal(lateInYear(LATE, y0), true);
  assert.equal(lateInYear({ y: 2027, m: 1, d: 20 }, y0), true); // 國曆過年了、流年還是 2026
  assert.equal(lateInYear({ y: 2027, m: 2, d: 4 }, y0), true);
  assert.equal(lateInYear({ y: 2027, m: 2, d: 5 }, y0), false); // 時間軸沒換年（資料舊了）不硬算
  assert.equal(lateInYear({ y: 2027, m: 2, d: 5 }, { year: 2027 }), false);
  assert.equal(lateInYear(MID, y0), false);
  assert.equal(lateInYear(LATE, { year: 2034 }), false); // 孩子：工作運從 18 歲那年排起
  assert.equal(lateInYear(null, y0), false);
  assert.equal(lateInYear(LATE, undefined), false);
});

test('立春前三個月：路線、好時機、近幾年、別裸辭都不排今年；年中照舊可以排今年（40 組 10 年 × 4 個出生年 × 10 種填法）', () => {
  const r = rng(20261219);
  let late = 0;
  let midThisYear = 0;
  for (let s = 0; s < 40; s += 1) {
    const years = decade(r);
    for (const by of [1967, 1976, 1990, 2004]) {
      for (const [fk, form] of Object.entries(FORMS)) {
        const at = `${by} 年生 第 ${s} 組 ${fk}`;
        const base = { ...form, ranked: RANKED, ys: YS, years, name: '阿明', age: 2026 - by - 1, birthYear: by, life: 'work' };
        const plan = careerPlan({ ...base, today: LATE });
        const m = careerMaster(plan, TALENT);
        late += 1;
        assert.equal(plan.late, true, at);
        const yrs = [plan.path && plan.path.year, ...plan.timing.best.map((x) => x.year), plan.timing.soon && plan.timing.soon.year, ...plan.timing.avoid];
        assert.ok(!yrs.includes(2026), `${at}：${yrs.join('、')}`);
        const pt = timingOf(m);
        if (pt) assert.ok(!pt.claim.startsWith('2026（'), `${at}：${pt.claim}`);
        assert.ok(!m.verdict.includes('2026（'), `${at}：${m.verdict}`);
        assert.deepEqual(lintMaster(m, { birthYear: by, year: 2026 }), [], at);
        // 同一組年中看：今年還有半年，照舊可以排（證明是「快過完」才不排，不是今年整個拿掉）
        const mid = careerMaster(careerPlan({ ...base, today: MID }), TALENT);
        const pm = timingOf(mid);
        if (pm && pm.claim.startsWith('2026（')) midThisYear += 1;
      }
    }
  }
  assert.equal(late, 40 * 4 * Object.keys(FORMS).length);
  assert.ok(midThisYear >= 30, `年中排到今年的只有 ${midThisYear} 組`);
});

test('時機那一點和工作時間軸同一個判斷：衝的年份才講好時機、衝的年份（標好），穩講照計畫，守講宜守、先求穩（年中、立春前各 40 組 × 4 × 10）', () => {
  const r = rng(20261218);
  const seen = { go: 0, steady: 0, hold: 0 };
  for (let s = 0; s < 40; s += 1) {
    const years = decade(r);
    const modeOf = new Map(careerTimeline(years).map((x) => [x.year, x.mode]));
    for (const today of [MID, LATE]) {
      for (const by of [1967, 1976, 1990, 2004]) {
        for (const [fk, form] of Object.entries(FORMS)) {
          const plan = careerPlan({ ...form, ranked: RANKED, ys: YS, years, name: '阿明', age: 2026 - by - 1, birthYear: by, life: 'work', today });
          const m = careerMaster(plan, TALENT);
          const pt = timingOf(m);
          if (!pt || pt.claim.endsWith('適合開始新的事')) continue;
          const y = Number(pt.claim.slice(0, 4));
          const mode = modeOf.get(y);
          const at = `${today.m} 月 ${by} 年生 第 ${s} 組 ${fk}（${y} ${mode}）：${pt.claim}／${pt.because}`;
          seen[mode] += 1;
          const id = plan.path ? plan.path.id : null;
          const act = id === 'stay' ? null : id === 'start' || id === 'explore' ? '起步' : '轉換';
          if (mode === 'go') {
            assert.equal(pt.claim, `${yr(y, by)}${id === 'stay' ? '是衝的年份' : `是${act}的好時機`}`, at);
            assert.equal(pt.tone, 'good', at);
          } else if (mode === 'steady') {
            assert.equal(pt.claim, `${yr(y, by)}${id === 'stay' ? '穩中有變' : plan.path ? `照計畫${act}` : `可以考慮${act}`}`, at);
            assert.equal(pt.tone, 'info', at);
            // 穩的年份不說宜動：以前平而有訊號的年份寫「宜轉換、開新局」「宜爭取升遷、加薪」
            assert.doesNotMatch(pt.because, /開新局|宜爭取升遷/, at);
          } else {
            assert.equal(pt.claim, `${yr(y, by)}宜守，${act}先求穩`, at);
            assert.equal(pt.tone, 'info', at);
            // 守的年份：有工作的人先找好下一份，還沒有工作的人先用實習、兼職試（沒有辭呈可遞）
            if (id !== 'pension') assert.match(pt.because, act === '起步' ? /先用實習、兼職試，不要一次投入全部。$/ : /動之前先找好下一份，不要裸辭。$/, at);
            // 斷語裡不先講訊號再講宜守（「主擴張，宜守」前後打架）
            // （撐到月退的斷語只寫領月退的年份，不帶時機的講法）
            if (pt.inVerdict && id !== 'pension') assert.ok(m.verdict.includes(`；${yr(y, by)}宜守，`), `${at}｜${m.verdict}`);
          }
          // 斷語講「好時機」「衝的年份」的那一年，時間軸一定是衝
          const v = /；(\d{4})（\d+ 歲）[^；]*?(好時機|衝的年份)。$/.exec(m.verdict);
          if (v) assert.equal(modeOf.get(Number(v[1])), 'go', `${at}｜${m.verdict}`);
          // 留下來的人不遞辭呈；還沒有工作的人擇日挑面試、報到
          if (id === 'stay') assert.equal(pt.so, '談升遷、加薪的日子，用「運勢 → 挑日子」挑順的。', at);
          if (act === '起步') assert.equal(pt.so, '面試、報到的日子，用「運勢 → 挑日子」挑順的。', at);
          assert.deepEqual(lintMaster(m, { birthYear: by, year: 2026 }), [], at);
        }
      }
    }
  }
  // 三種都要真的測到
  for (const k of Object.keys(seen)) assert.ok(seen[k] >= 30, `${k} 只有 ${seen[k]} 組：${JSON.stringify(seen)}`);
});

test('重現：59 歲的阿明（1967 年生）準備好再換——年中寫「2026（59 歲）照計畫轉換」（以前「是轉換的好時機」，流年平、時間軸標穩）；12 月改講 60 歲以後', () => {
  const years = [
    { year: 2026, level: '平', tags: ['傷官年'] }, { year: 2027, level: '偏順', tags: ['七殺年'] },
    ...Array.from({ length: 8 }, (_, i) => ({ year: 2028 + i, level: '平', tags: [] })),
  ];
  assert.equal(careerTimeline(years)[0].mode, 'steady');
  const base = { ...FORMS.prep, ranked: RANKED, ys: YS, years, name: '阿明', age: 59, birthYear: 1967, life: 'work' };
  const mid = careerMaster(careerPlan({ ...base, today: MID }), TALENT);
  assert.deepEqual(timingOf(mid), {
    scale: 'year',
    period: { type: 'year', label: '2026 年（59 歲）', years: [2026], yearRule: '立春換年', birthYear: 1967 },
    kind: 'when',
    tone: 'info',
    inVerdict: false,
    claim: '2026（59 歲）照計畫轉換',
    because: '2026（59 歲）流年「平」，逢傷官年（主改變、表現）：可以動，但照計畫走，不必搶快。',
    so: '面試、簽約、遞辭呈的日子，用「運勢 → 挑日子」挑順的。',
  });
  // 12 月：今年剩不到三個月、60 歲前沒有別的年份，照長輩講 60 歲以後哪一年適合開始新的事（和時間軸 60 歲起的「動」同一個判斷）
  const late = careerMaster(careerPlan({ ...base, today: LATE }), TALENT);
  assert.equal(timingOf(late).claim, '2027（60 歲）適合開始新的事');
  assert.ok(!late.points.some((p) => p.claim.startsWith('2026（')));
  for (const m of [mid, late]) assert.deepEqual(lintMaster(m, { birthYear: 1967, year: 2026 }), []);
});

test('想半年內換：12 月看就是明年——明年不是最要守的那兩年就排明年；留下往上走的衝刺年也從明年找', () => {
  const years = [
    { year: 2026, level: '順', tags: ['正官年'] }, { year: 2027, level: '平', tags: [] }, { year: 2028, level: '偏順', tags: ['傷官年'] },
    ...Array.from({ length: 7 }, (_, i) => ({ year: 2029 + i, level: '平', tags: [] })),
  ];
  const base = { ranked: RANKED, ys: YS, years, name: '阿明', age: 36, birthYear: 1990, life: 'work' };
  const soonMid = careerPlan({ ...base, ...FORMS.soon, today: MID });
  const soonLate = careerPlan({ ...base, ...FORMS.soon, today: LATE });
  assert.equal(soonMid.path.year, 2026);
  assert.equal(soonLate.path.year, 2027);
  assert.equal(careerMaster(soonLate, TALENT).verdict, '阿明天賦屬專業技術型，宜準備好再換到「AI 工程師」；2027（37 歲）照計畫轉換。');
  // 明年是最要守的那兩年之一：不排明年，改排近三年裡可以轉的那一年
  const guard = years.map((y) => (y.year === 2027 ? { ...y, level: '守', score: -3 } : y));
  assert.equal(careerPlan({ ...base, years: guard, ...FORMS.soon, today: LATE }).path.year, 2028);
  const stayMid = careerPlan({ ...base, ...FORMS.stay, today: MID });
  const stayLate = careerPlan({ ...base, ...FORMS.stay, today: LATE });
  assert.equal(stayMid.path.year, 2026);
  assert.equal(stayLate.path.year, 2028);
  assert.equal(timingOf(careerMaster(stayLate, TALENT)).claim, '2028（38 歲）是衝的年份');
  assert.match(stayLate.path.steps.join('｜'), /2028（38 歲）：衝的年份，爭取升遷、加薪或更好的位子。/);
  // 「今年流年注意、不建議裸辭」那句照講：剩下的日子還是今年（這裡今年是順，不會出現）
  assert.ok(!soonLate.notes.some((n) => /不建議裸辭/.test(n.text)));
});

test('長輩：12 月看不說「今年適合開始新的事」；只有今年是動的時候，寫明從明年起的幾年照自己的步調過', () => {
  const only = [{ year: 2026, level: '順', tags: ['傷官年'] }, ...Array.from({ length: 9 }, (_, i) => ({ year: 2027 + i, level: '平', tags: [] }))];
  const base = { ranked: RANKED, ys: YS, name: '姑婆', age: 78, birthYear: 1948, life: 'old' };
  const mid = careerMaster(careerPlan({ ...base, years: only, today: MID }), TALENT);
  assert.equal(timingOf(mid).claim, '2026（78 歲）適合開始新的事');
  const late = careerMaster(careerPlan({ ...base, years: only, today: LATE }), TALENT);
  assert.deepEqual(late.points.find((p) => p.claim.includes('步調')), {
    scale: 'year',
    period: { type: 'year', label: '2027–2035（79–87 歲）', years: [2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035], yearRule: '立春換年', birthYear: 1948 },
    kind: 'when',
    tone: 'info',
    claim: '接下來這幾年照自己的步調過',
    because: '2027（79 歲）起的 9 年沒有流年順又逢變動的年份：日子以安穩為主，想做的事不用趕。',
    so: '想做的事挑順的日子開始：用「運勢 → 挑日子」。',
  });
  // 今年和三年後都是動：12 月看講三年後
  const two = only.map((y) => (y.year === 2029 ? { ...y, level: '偏順', tags: ['正財年'] } : y));
  assert.equal(timingOf(careerMaster(careerPlan({ ...base, years: two, today: LATE }), TALENT)).claim, '2029（81 歲）適合開始新的事');
  // 年中、沒有動的年份：照舊講這十年
  const none = only.map((y) => ({ ...y, level: '平', tags: [] }));
  assert.equal(careerMaster(careerPlan({ ...base, years: none, today: MID }), TALENT).points.find((p) => p.claim.includes('步調')).because,
    '未來 10 年沒有流年順又逢變動的年份：日子以安穩為主，想做的事不用趕。');
  for (const m of [mid, late]) assert.deepEqual(lintMaster(m, { birthYear: 1948, year: 2026 }), []);
});
