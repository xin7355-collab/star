// 奇門老師卡（V2 第 5 輪 5B，L5）：這個時辰往哪走順、你自己順不順、哪個時辰最順。
// 只換講法、不改判斷：方向、順平卡和 qimen.js 算的逐張一樣；口吻、用語過同一套檢查（copy-lint.js）。
// 三種情況換做法：孩子和長輩、半夜的時辰、已經過去的時辰。離線可跑；例子都是虛構的出生年。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qimenChart, yearLife, goodDirections, palaceReading, RING } from '../js/core/qimen.js';
import { HOUR_SLOTS } from '../js/core/hour-windows.js';
import { DOOR_SAY, qimenMaster } from '../js/core/qimen-master.js';
import { DOOR } from '../js/core/qimen-texts.js';
import { SCHOOLS, CITES, basisText } from '../js/core/sources.js';
import { SCALES } from '../js/core/contract.js';
import { lintMaster } from './helpers/copy-lint.js';
import { totMaster } from './helpers/tot.js';

const AWAKE = ['chen', 'si', 'wu', 'wei', 'shen', 'you', 'xu', 'hai'];
const NIGHT = ['zi0', 'chou', 'yin', 'zi1'];
const YEARS = ['甲子', '庚午', '壬申', '乙亥', '丙子', '癸丑', '甲戌', '辛未'];
const dayAt = (n) => { const t = new Date(Date.UTC(2026, 0, 1 + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const chartAt = (day, s) => qimenChart({ ...day, h: s.h, mi: s.mi });
/** 這一天 13 個時辰，年命各落在哪一格（和畫面 tool-qimen.js 的 slotsOf 同一份資料） */
const slotsOf = (day, gz) => HOUR_SLOTS.map((s, i) => {
  const c = chartAt(day, s);
  const r = yearLife(c, gz);
  return { id: s.id, label: s.label, range: s.range, order: i, tone: r.tone, score: r.score, kong: r.kong, dir: r.dir, door: c.palaces[r.p].door };
});
const awake = (slots) => slots.filter((s) => AWAKE.includes(s.id));
const card = (day, slot, gz, o = {}) => {
  const s = HOUR_SLOTS.find((x) => x.id === slot);
  const chart = chartAt(day, s);
  return { chart, m: qimenMaster({ chart, life: gz ? yearLife(chart, gz) : null, slot, night: NIGHT.includes(slot), day: gz ? { hours: awake(slotsOf(day, gz)), label: '這天' } : null, ...o }) };
};

test('奇門老師卡：1,080 種盤（陰陽遁 × 9 局 × 60 個時辰）每一張都指得出至少一個順的方向，三行結論才能固定從「往哪最順」講起', () => {
  const seen = new Map();
  for (let d = 0; d < 900 && seen.size < 1080; d += 1) {
    for (const s of HOUR_SLOTS) {
      const c = chartAt(dayAt(d), s);
      seen.set(`${c.yang}${c.ju}${c.pillars.hour}`, goodDirections(c).length);
    }
  }
  assert.equal(seen.size, 1080, '要掃到全部的盤');
  assert.equal([...seen.values()].filter((n) => n < 1).length, 0);
});

test('奇門老師卡：不同日子、時辰、出生年、年紀、過去現在以後，每一張都過口吻與用語檢查；流派、出處代號查得到；每一點都標時間尺度', () => {
  const bad = new Set();
  const verdicts = new Set();
  const closings = new Map();
  let n = 0;
  for (let d = 0; d < 366; d += 5) {
    const day = dayAt(d);
    YEARS.forEach((gz, g) => {
      const slots = slotsOf(day, gz);
      HOUR_SLOTS.forEach((s, i) => {
        if ((i + d + g) % 3) return;
        const kind = (d + g) % 4; // 0 現在、1 今天稍後、2 別天、3 過去
        const hours = awake(slots).filter((x) => kind > 1 || x.order >= (kind ? Math.max(0, i - 3) : i));
        const chart = chartAt(day, s);
        const age = ['tot', 'young', 'work', 'old'][(g + i) % 4];
        const m = qimenMaster({
          chart, life: g === 7 ? null : yearLife(chart, gz), age, tense: ['now', 'ahead', 'ahead', 'past'][kind], night: NIGHT.includes(s.id),
          day: hours.length ? { hours, label: kind < 2 ? '今天' : `${day.m} 月 ${day.d} 日`, rest: kind < 2, past: kind === 3, next: { label: '明天', hours: awake(slotsOf(dayAt(d + 1), gz)) } } : null, slot: s.id,
        });
        n += 1;
        for (const p of lintMaster(m)) bad.add(`${day.m}/${day.d} ${s.label} ${gz}：${p}`);
        if (age === 'tot') for (const [w, t] of totMaster(m)) bad.add(`學齡前「${w}」${t}`);
        for (const p of m.points) { assert.ok(Object.hasOwn(SCALES, p.scale), p.claim); assert.equal(p.period.type, p.scale, p.claim); assert.ok(p.period.label, p.claim); }
        verdicts.add(m.verdict);
        closings.set(m.closing, (closings.get(m.closing) || 0) + 1);
        for (const k of m.basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), k);
        for (const k of m.basis.cites) assert.ok(Object.hasOwn(CITES, k), k);
      });
    });
  }
  assert.ok(n > 1500, `掃了 ${n} 張`);
  assert.deepEqual([...bad].slice(0, 8), []);
  // 不是每張都同一句：總評 13 種（現在、以後、過去各四種＋半夜）加學齡前自己的 9 種、叮嚀 10 種加學齡前的 8 種都出現過，
  // 最常見的一句不到四成。少一種就是有一句寫了卻沒人看得到，或是學齡前默默用回大人那一句
  assert.equal(verdicts.size, 13 + 9);
  assert.equal(closings.size, 10 + 8);
  assert.ok(Math.max(...closings.values()) / n < 0.4, JSON.stringify([...closings]));
  // 局數照《煙波釣叟歌》的歌訣，沒有逐字核對過古籍：畫面要寫待考證
  const b = basisText(card(dayAt(0), 'wu', '庚午').m.basis);
  assert.deepEqual(b.schools, ['時家奇門・轉盤、拆補法（中宮寄坤）']);
  assert.deepEqual(b.cites, ['《煙波釣叟歌》的節氣歌訣（待考證）']);
  assert.equal(b.limits.length, 3);
  // 起局那一刻算哪一天照排盤設定（V2 X6）
  assert.deepEqual(b.dates, ['奇門・23 點後算隔天（排盤設定可改）、節氣照交接那一刻換、出生年照立春換']);
});

test('奇門老師卡：只換講法——最順的方向、要避開的方向、自己順平卡，和九宮盤算的一樣', () => {
  for (let d = 3; d < 366; d += 13) {
    for (const s of HOUR_SLOTS) {
      const { chart, m } = card(dayAt(d), s.id, '庚午');
      const goods = goodDirections(chart);
      const life = yearLife(chart, '庚午');
      const say = m.points[0];
      assert.ok(say.claim.startsWith(`往${goods[0].dir}`), `${say.claim}／${goods[0].dir}`);
      // 旬空（好事容易落空）的只有在別的都不順時才排第一，講明容易白跑
      assert.equal(/容易白跑一趟/.test(say.claim), !!goods[0].kong);
      const bads = RING.map((p) => palaceReading(chart, p)).filter((r) => r.tone === 'bad').map((r) => r.dir).sort();
      const away = m.points.at(-1);
      assert.deepEqual((/^往(.+)先緩一緩$/.exec(away.claim) || ['', ''])[1].split('、').filter(Boolean).sort(), bads);
      const word = { good: /^你自己(順|正好就在最順的那一邊)/, mid: /^你自己平平/, bad: /^你自己卡卡的/ }[life.tone];
      assert.match(m.points[1].claim, word);
      assert.match(m.points[1].because, new RegExp(`年命庚落在${life.dir}（${chart.palaces[life.p].gua}宮）遇到${chart.palaces[life.p].door}`));
    }
  }
});

test('奇門老師卡：固定的一張——2026/12/7 14:35，庚午年生：往西北最順、自己平平、今天接下來戌時和亥時最順', () => {
  const day = { y: 2026, m: 12, d: 7 };
  const chart = qimenChart({ ...day, h: 14, mi: 35 });
  const m = qimenMaster({ chart, life: yearLife(chart, '庚午'), tense: 'now', slot: 'wei', day: { hours: awake(slotsOf(day, '庚午')).filter((s) => s.order >= 7), label: '今天', rest: true } });
  assert.equal(m.verdict, '這個時辰可以動，不用搶快：挑對方向，照計畫走就好。');
  assert.deepEqual(m.points.map((p) => p.claim), ['往西北最順，事情打得開', '你自己平平：事情推不太動', '今天接下來對你最順：戌時（19–21 點）、亥時（21–23 點）', '往東、西先緩一緩']);
  assert.equal(m.points[0].so, '要見主管、談新案子，從你在的地方往西北去；其次是北、東北，避開東、西。');
  assert.equal(m.points[0].because, '西北（乾宮）遇到開門，配天任、九地。');
  assert.equal(m.points[2].so, '最要緊的那一件，留到這兩個時辰做。');
  // 八門伏吟（門都在原位）：叮嚀講走得慢
  assert.equal(m.closing, '這一局走得慢：事情照做，結果別催。');
});

test('奇門老師卡：一整天沒有順的時辰就直接講往後哪一天、幾點；找不到才叫人換一天；過去的日子不叫人去做', () => {
  // 找一天庚午年生的人醒著的時辰都不順
  let d = 0;
  while (awake(slotsOf(dayAt(d), '庚午')).some((s) => s.tone === 'good')) d += 1;
  const day = dayAt(d);
  let k = d + 1;
  while (!awake(slotsOf(dayAt(k), '庚午')).some((s) => s.tone === 'good')) k += 1;
  const next = { label: '後天', hours: awake(slotsOf(dayAt(k), '庚午')) };
  const best = next.hours.filter((s) => s.tone === 'good').sort((a, b) => (a.kong - b.kong) || (b.score - a.score))[0];
  const hours = awake(slotsOf(day, '庚午'));
  const at = (o) => card(day, 'wu', '庚午', { tense: 'ahead', day: { hours, label: '明天', ...o } }).m.points[2];
  assert.equal(at({ next }).claim, '明天醒著的時辰都不特別順');
  assert.equal(at({ next }).so, `要緊的事排到後天，${best.label}（${best.range}）最順。`);
  assert.match(at({ next }).because, new RegExp(`；後天${best.label}落在${best.dir}，遇到${best.door}。$`));
  assert.equal(at({}).so, '要緊的事換一天，先把資料備齊。');
  assert.equal(at({ rest: true }).claim, '今天剩下的時辰都不特別順');
  assert.equal(card(day, 'wu', '庚午', { tense: 'past', day: { hours, label: '12 月 1 日', past: true } }).m.points[2].so, null);
});

test('奇門老師卡：現在就是最順的時辰，叫人現在做；現在也順但後面還有更好的，最要緊的留到那時候', () => {
  const mk = (tones) => tones.map(([id, tone, score]) => { const i = HOUR_SLOTS.findIndex((s) => s.id === id); const s = HOUR_SLOTS[i]; return { id, label: s.label, range: s.range, order: i, tone, score, kong: false, dir: '東', door: '開門' }; });
  const at = (hours) => card(dayAt(10), 'wu', '庚午', { tense: 'now', day: { hours, label: '今天', rest: true } }).m.points[2];
  const first = at(mk([['wu', 'good', 4], ['wei', 'mid', 0], ['shen', 'good', 3]]));
  assert.equal(first.claim, '現在最順，今天接下來沒有更好的');
  assert.equal(first.so, '最要緊的那一件先做；做不完，申時（15–17 點）再接著。');
  const second = at(mk([['wu', 'good', 3], ['shen', 'good', 4]]));
  assert.equal(second.claim, '今天接下來對你最順的是申時（15–17 點）');
  assert.equal(second.so, '現在也順：小事先做，最要緊的留到那時候。');
  const only = at(mk([['wu', 'good', 3], ['shen', 'bad', -3]]));
  assert.equal(only.so, '最要緊的那一件先做。');
});

test('奇門老師卡：孩子不叫他見主管談生意、長輩不叫他談新案子；半夜的時辰一律先睡；過去的時辰只回頭對照，不寫怎麼做', () => {
  const work = /主管|案子|生意|談錢|簽名|簡報|宣傳|開車|看房子/;
  for (let d = 0; d < 366; d += 9) {
    for (const s of HOUR_SLOTS) {
      const day = dayAt(d);
      for (const age of ['tot', 'young', 'old']) {
        const { m } = card(day, s.id, '庚午', { age });
        assert.doesNotMatch(JSON.stringify([m.verdict, m.points.map((p) => [p.claim, p.so]), m.closing]), work, `${age} ${day.m}/${day.d} ${s.label}`);
      }
      const night = NIGHT.includes(s.id);
      const now = card(day, s.id, '庚午').m;
      assert.equal(/^半夜的時辰/.test(now.verdict), night);
      if (night) assert.doesNotMatch(JSON.stringify(now.points.slice(0, 2).map((p) => p.so)), work);
      const past = card(day, s.id, '庚午', { tense: 'past', day: null }).m;
      assert.match(past.verdict, /^這個時辰已經過了，回頭對照：/);
      assert.deepEqual(past.points.map((p) => p.so).filter(Boolean), []);
    }
  }
});

test('奇門老師卡：排不出出生年時只講方向，不講你自己順不順、哪個時辰對你順', () => {
  const { m } = card(dayAt(40), 'wu', null);
  assert.equal(m.points.length, 2);
  assert.equal(m.verdict, '這個時辰可以動：路是通的，挑對方向再出門。');
  assert.doesNotMatch(JSON.stringify(m.points), /你自己|年命/);
  assert.deepEqual(lintMaster(m), []);
});

test('奇門老師卡：八個門都有白話；叫人去辦的事只有湊得出順的四個門才有', () => {
  assert.deepEqual(Object.keys(DOOR_SAY).sort(), Object.keys(DOOR).sort());
  const can = new Set();
  for (let d = 0; d < 366; d += 1) for (const s of HOUR_SLOTS) { const c = chartAt(dayAt(d), s); for (const r of goodDirections(c)) can.add(c.palaces[r.p].door); }
  assert.deepEqual([...can].sort(), Object.keys(DOOR_SAY).filter((k) => DOOR_SAY[k].go).sort());
  for (const [k, v] of Object.entries(DOOR_SAY)) for (const age of ['work', 'tot', 'young', 'old']) { assert.ok(v.self[age], `${k} ${age}`); if (v.go) assert.ok(v.go[age], `${k} ${age}`); }
});
