// 樂透老師卡（V2 第 5 輪 5B，L5）：這七天哪天偏財最旺、哪天要把錢看緊、天生靠哪一種財，各一句現況、一句怎麼做。
// 只換講法、不改判斷：哪天最高、最低照 windfall.js 的指數。不能寫成「挑這天去買比較會中」。離線可跑；生日都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi } from '../js/core/bazi.js';
import { windfallDay, windfallOutlook, natalWealth } from '../js/core/windfall.js';
import { lottoMaster } from '../js/core/lotto-master.js';
import { natalWealthText } from '../js/core/timing-life.js';
import { buildNatal } from '../js/core/natal.js';
import { lifeAt } from '../js/core/age.js';
import { addDays, isoDate } from '../js/core/date.js';
import { pickTop } from '../js/core/master-pick.js';
import { SCHOOLS, CITES, basisText } from '../js/core/sources.js';
import { lintMaster } from './helpers/copy-lint.js';

// 國曆生日、時間、性別：身強、身弱、中和都有，三位長輩
const PEOPLE = [
  [1990, 8, 15, '06:20', '男'], [1992, 3, 9, '14:30', '女'], [1988, 3, 3, null, '男'], [1969, 5, 5, '10:00', '男'],
  [1979, 7, 22, '02:00', '女'], [1995, 10, 30, '11:00', '男'], [1945, 2, 2, '07:00', '女'], [1954, 6, 7, '13:00', '女'], [1948, 3, 12, '10:00', '女'],
];
const START = { y: 2026, m: 1, d: 1 };
const build = ([y, m, d, time, gender]) => {
  const [h, mi] = (time || '0:0').split(':').map(Number);
  const input = { date: { y, m, d }, time: time ? { h, mi } : null, tz: 'Asia/Taipei', place: null, fold: null };
  const bazi = buildBazi(input, { gender, today: START });
  const life = lifeAt(y, 2026);
  const natal = natalWealth(bazi);
  return { opts: { bazi, natal: buildNatal(input), birth: { y, m, d } }, natal, life, natalText: natalWealthText(natal, life) };
};
const card = (p, from) => {
  const list = windfallOutlook(from, 7, p.opts).list;
  return { list, m: lottoMaster({ list, natal: p.natal, life: p.life, natalText: p.natalText }) };
};

test('樂透老師卡：九個虛構生日 × 一年的每一週，都過口吻與用語檢查；最旺、要守的那一天就是指數最高、最低的那一天；總評和叮嚀不是每次同一句', () => {
  const bad = new Set();
  const verdicts = new Map();
  const closings = new Map();
  let n = 0;
  for (const who of PEOPLE) {
    const p = build(who);
    const days = Array.from({ length: 371 }, (_, i) => windfallDay(addDays(START, i), p.opts));
    for (let i = 0; i + 7 <= days.length; i += 3) {
      const list = days.slice(i, i + 7);
      const m = lottoMaster({ list, natal: p.natal, life: p.life, natalText: p.natalText });
      n += 1;
      for (const x of lintMaster(m)) bad.add(`${who[0]} ${isoDate(list[0].date)}：${x}`);
      verdicts.set(m.verdict, (verdicts.get(m.verdict) || 0) + 1);
      closings.set(m.closing, (closings.get(m.closing) || 0) + 1);
      const top = pickTop(m.points);
      const scores = list.map((d) => d.score);
      if (Math.max(...scores) === Math.min(...scores)) continue;
      // 同分取最早的一天（和 windfallOutlook 的 best 同一個規則）
      const hi = list[scores.indexOf(Math.max(...scores))];
      const lo = list[scores.indexOf(Math.min(...scores))];
      assert.deepEqual(top.map((x) => [x.scale, x.period.start || null, x.period.end || null]), [['day', hi.date, hi.date], ['day', lo.date, lo.date], ['natal', null, null]]);
      assert.equal(top[0].tone, ['偏財旺', '小有偏財'].includes(hi.level) ? 'good' : 'info');
      assert.equal(top[1].tone, lo.level === '保守為宜' ? 'bad' : 'info');
      // 先守後收、先收後守：照那兩天誰先誰後
      if (hi.level !== '保守為宜') assert.match(m.verdict, list.indexOf(lo) < list.indexOf(hi) ? /先守後收|先緊後鬆/ : /先收後守|先鬆後緊/);
      // 「為什麼」列得出來的加減，加起來就是那天的指數（低於 5、高於 95 才會被截住）
      const sum = [...top[0].because.matchAll(/ ([+−])(\d+)/g)].reduce((s, x) => s + (x[1] === '+' ? 1 : -1) * Number(x[2]), 50);
      if (hi.score < 95) assert.equal(sum, hi.score, top[0].because);
    }
  }
  assert.ok(n > 1000);
  assert.deepEqual([...bad].slice(0, 8), []);
  assert.ok(verdicts.size >= 6, `總評 ${verdicts.size} 種`);
  assert.ok(closings.size >= 8, `叮嚀 ${closings.size} 種`);
  assert.ok(Math.max(...verdicts.values()) / n < 0.4 && Math.max(...closings.values()) / n < 0.4, JSON.stringify([[...verdicts], [...closings]]));
});

test('樂透老師卡：不寫成挑日子買彩券——看得到的字沒有「買、選號、中獎、頭獎」配日期；依據與限制寫明機率都一樣；流派、出處代號查得到', () => {
  for (const who of PEOPLE) {
    const p = build(who);
    for (let i = 0; i < 60; i += 7) {
      const { m } = card(p, addDays(START, i));
      for (const x of m.points.filter((q) => q.scale === 'day')) assert.doesNotMatch(`${x.claim}${x.so}`, /彩券|樂透|選號|中獎|頭獎|簽注|下注/, x.claim);
      assert.doesNotMatch(m.verdict, /彩券|樂透|中獎/);
      for (const k of m.basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), k);
      for (const k of m.basis.cites) assert.ok(Object.hasOwn(CITES, k), k);
    }
  }
  const b = basisText(card(build(PEOPLE[0]), START).m.basis);
  assert.match(b.limits[0], /哪一天買、選哪一組號碼，中獎機率都一樣/);
  assert.match(b.cites[0], /沒有古籍出處/);
  // 每天的錢運從半夜 0 點換；23 點後出生算哪一天，沒有出生時間的人不講（V2 X6）
  assert.deepEqual(b.dates, ['每天・每一家都從半夜 0 點換日', '八字・23 點後出生算隔天（排盤設定可改）']);
  const p = build(PEOPLE[0]);
  assert.deepEqual(lottoMaster({ list: card(p, START).list, natal: p.natal, noHour: true }).basis.dates, ['daily.day']);
});

test('樂透老師卡：原因挑那天影響最大的一項；身弱的人遇到偏財日是「接不住」，不寫成好事', () => {
  // 手工排七天：平平的六天，加一天只有一項在動
  const flat = (i) => ({ date: addDays(START, i), score: 50, level: '平穩', ss: { name: '正官', delta: 0 }, dayNumber: 2, parts: [{ system: '八字', delta: 0 }] });
  const week = (i, d) => Array.from({ length: 7 }, (_, k) => (k === i ? { ...flat(k), ...d } : flat(k)));
  const natal = { pian: 0, strength: '身強', lines: ['命盤裡沒有明顯的偏財星。', '日主身強。'] };
  const first = (list, o = {}) => lottoMaster({ list, natal: { ...natal, ...o }, life: o.life || 'work' }).points;
  const up = { score: 64, level: '小有偏財', ss: { name: '偏財', delta: 14 }, parts: [{ system: '八字', delta: 14 }, { system: '生命靈數', delta: 3 }], dayNumber: 1 };
  assert.equal(first(week(3, up))[0].claim, '1/4（日）比較順：意外的小錢看得到');
  // 靈數那天比較重：講靈數
  assert.match(first(week(3, { ...up, score: 60, ss: { name: '食神', delta: 5 }, dayNumber: 8, parts: [{ system: '八字', delta: 5 }, { system: '生命靈數', delta: 8 }] }))[0].claim, /處理錢的事特別順手$/);
  // 流月整個月都一樣，不拿來當這一天特別好的原因：八字那一項是正的，但那天的十神自己沒加分
  assert.match(first(week(3, { ...up, score: 53, ss: { name: '正官', delta: 0 }, parts: [{ system: '八字', delta: 3 }], dayNumber: 2 }))[0].claim, /這七天裡最平順$/);
  // 身弱：偏財日是扣分的那一天
  const low = first(week(2, { score: 44, level: '保守為宜', ss: { name: '偏財', delta: -4 }, parts: [{ system: '八字', delta: -6 }] }), { strength: '身弱' });
  assert.equal(low[1].claim, '1/3（六）要守：看得到、接不住，越貪越累');
  assert.equal(low[1].tone, 'bad');
  // 今天、明天直接講；週末的做法和平日不同（1/1 是週四）
  assert.match(first(week(0, up))[0].claim, /^今天（1\/1）/);
  assert.match(first(week(1, up))[0].claim, /^明天（1\/2）/);
  assert.notEqual(first(week(1, up))[0].so, first(week(2, up))[0].so);
});

test('樂透老師卡：七天都一樣就不硬挑一天；沒有生日回傳 null；第二旺的那一天當備案，同一個原因不講兩遍', () => {
  const list = Array.from({ length: 7 }, (_, i) => ({ date: addDays(START, i), score: 50, level: '平穩', ss: null, dayNumber: 2, parts: [] }));
  const natal = { pian: 2, strength: '中和', lines: ['命盤裡偏財星有 2 個，天生和意外之財比較有緣。'] };
  const m = lottoMaster({ list, natal });
  assert.deepEqual(m.points.map((p) => p.scale), ['natal']);
  assert.equal(lottoMaster({ list, natal: null }), null);
  assert.equal(natalWealth(null), null);
  const up = (i, score) => ({ ...list[i], score, level: '小有偏財', ss: { name: '偏財', delta: 14 }, parts: [{ system: '八字', delta: 14 }] });
  const later = lottoMaster({ list: list.map((d, i) => (i === 2 ? up(2, 70) : i === 5 ? up(5, 66) : d)), natal }).points.at(-1);
  assert.deepEqual([later.top, later.claim, later.so], [false, '1/6（二）也不錯：那天沒空，就排這天', '同樣的事，晚幾天辦也行。']);
  const earlier = lottoMaster({ list: list.map((d, i) => (i === 2 ? up(2, 66) : i === 5 ? up(5, 70) : d)), natal }).points.at(-1);
  assert.deepEqual([earlier.claim, earlier.so], ['1/3（六）也不錯：等不到那天，先排這天', '同樣的事，早幾天辦也行。']);
});

test('樂透老師卡：六十歲以上不講接案、請款、拚業績；固定的一張（王小明，12/22 看）', () => {
  for (const who of PEOPLE.filter((p) => p[0] < 1960)) {
    const p = build(who);
    assert.equal(p.life, 'old');
    for (let i = 0; i < 365; i += 5) {
      const { m } = card(p, addDays(START, i));
      const seen = [m.verdict, m.closing, ...m.points.flatMap((x) => [x.claim, x.so, x.because])].join('');
      assert.doesNotMatch(seen, /請的款|接一件|接新的|副業|正職|本業|求財|獎金、/, seen);
    }
  }
  const { m } = card(build(PEOPLE[0]), { y: 2026, m: 12, d: 22 });
  assert.equal(m.verdict, '這七天有一點小財氣，先守後收：前面別急著花，小錢在後面。');
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), ['12/26（六）比較順：整天都順手，好處跟著來', '12/25（五）要守：容易衝動花錢、被借錢', '你的錢是一點一點累積來的']);
});
