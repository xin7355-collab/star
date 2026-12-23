// 交運日（V2 A4）：大運卡、流年、近期提醒、行事曆用同一個交運日。
// 以前大運卡和流年只比年份（交運那一年整年都算新運）、近期提醒固定寫隔年 1 月 1 日、
// 行事曆用出生日加起運的年月日（沒加起運的時辰，跨過半夜的少一天）。人物都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, liunian, yunPending, yongShen } from '../js/core/bazi.js';
import { upcoming } from '../js/core/timing.js';
import { reminderEvents } from '../js/core/reminders.js';
import { buildReading } from '../js/core/reading.js';
import { synthesize, synthClosing } from '../js/core/synthesis.js';
import { baziMaster } from '../js/core/master-texts.js';
import { buildCareer } from '../js/core/career.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { lifePath } from '../js/core/numerology.js';

const inputOf = (y, m, d, h, mi) => ({ date: { y, m, d }, time: h == null ? null : { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const ME = inputOf(1990, 8, 15, 6, 20); // 王小明，男
const at = (y, m, d) => ({ y, m, d });
const addDays = (d, n) => {
  const t = new Date(Date.UTC(d.y, d.m - 1, d.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const iso = (d) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
const curOf = (b) => b.yun.list.find((d) => d.current) || null;

test('交運日：王小明 2028/8/10 交戊子——前一天還是丁亥，當天、後一天是戊子；只給年份時照舊整年算新運', () => {
  const on = (today) => curOf(buildBazi(ME, { gender: '男', today }));
  assert.equal(on(at(2028, 8, 9)).ganzhi, '丁亥');
  assert.equal(on(at(2028, 8, 10)).ganzhi, '戊子');
  assert.equal(on(at(2028, 8, 11)).ganzhi, '戊子');
  assert.equal(on(at(2028, 3, 1)).ganzhi, '丁亥', '交運那一年的交運日之前還是上一步');
  assert.equal(on({ y: 2028 }).ganzhi, '戊子', '沒有月日只能比年份');
  const b = buildBazi(ME, { gender: '男', today: at(2028, 3, 1) });
  const [ding, wu] = [b.yun.list[2], b.yun.list[3]];
  assert.deepEqual([ding.ganzhi, ding.start, ding.next, ding.startYear, ding.endYear], ['丁亥', at(2018, 8, 10), at(2028, 8, 10), 2018, 2027]);
  assert.deepEqual(wu.start, ding.next, '這一步結束的那天就是下一步交運');
  assert.equal(b.yun.list.filter((d) => d.current).length, 1);
});

test('交運那一年：流年列出上一步和交接日，「目前大運」的年份後面補上今年幾月幾日才換', () => {
  const b = buildBazi(ME, { gender: '男', today: at(2028, 3, 1) });
  assert.deepEqual(liunian(b, [2028])[0].dayunSwitch, { date: at(2028, 8, 10), from: '丁亥' });
  assert.equal(liunian(b, [2027])[0].dayunSwitch, null);
  assert.deepEqual(liunian(b, [1998])[0].dayunSwitch, { date: at(1998, 8, 10), from: null }, '第一步之前是童限，沒有上一步');
  assert.equal(yunPending(b.yun, curOf(b), at(2028, 3, 1)), '今年 8/10 才換戊子');
  const after = buildBazi(ME, { gender: '男', today: at(2028, 8, 10) });
  assert.equal(yunPending(after.yun, curOf(after), at(2028, 8, 10)), '');
  const before = buildBazi(ME, { gender: '男', today: at(2027, 12, 18) });
  assert.equal(yunPending(before.yun, curOf(before), at(2027, 12, 18)), '', '交運前一年還在年份範圍裡，不用補');
});

test('近期提醒：一年內要交的大運寫交運日（以前固定寫隔年 1/1，交運日在今年後半年的整個漏掉）', () => {
  const dayunOf = (from, input = ME) => upcoming({ from, days: 45, bazi: buildBazi(input, { gender: '男', today: from }), birth: input.date }).filter((x) => x.kind === 'dayun');
  const inYear = dayunOf(at(2028, 3, 1));
  assert.deepEqual(inYear.map((x) => [x.date, x.title]), [[at(2028, 8, 10), '2028/8/10（四）起換大運：戊子（虛歲 39 歲）']]);
  assert.deepEqual(dayunOf(at(2027, 12, 18)).map((x) => x.date), [at(2028, 8, 10)]);
  assert.deepEqual(dayunOf(at(2026, 12, 18)), [], '一年多以後才交運，還不提醒');
  // 沒有出生時間：起運差幾個月，標「約」
  const noTime = { ...ME, time: null };
  const nb = buildBazi(noTime, { gender: '男', today: at(2028, 1, 1) });
  const step = nb.yun.list.find((d) => d.start.y === 2028);
  const t = dayunOf(addDays(step.start, -30), noTime);
  assert.equal(t.length, 1);
  assert.deepEqual(t[0].date, step.start);
  assert.match(t[0].title, /^約 2028\/\d+\/\d+（.）起換大運：戊子（虛歲 39 歲）$/);
});

test('行事曆：交大運的日期就是交運日（以前沒加起運的時辰，小寶、2023 年那個女孩都少算一天）', () => {
  const evOf = (input, gender, today) => {
    const bazi = buildBazi(input, { gender, today });
    const ev = reminderEvents({ bazi, birth: input.date, today, kinds: ['years'], lifeline: { years: [] } }).filter((e) => e.title.startsWith('交大運'));
    return { bazi, ev };
  };
  const bao = evOf(inputOf(2020, 5, 5, 10, 0), '男', at(2026, 12, 18)); // 小寶
  assert.equal(iso(bao.ev[0].date), '2030-09-20');
  assert.match(bao.ev[0].title, /^交大運：壬午（/);
  const girl = evOf(inputOf(2023, 1, 17, 10, 0), '女', at(2026, 12, 18));
  assert.equal(iso(girl.ev[0].date), '2036-11-11');
  for (const { bazi, ev } of [bao, girl]) {
    for (const e of ev) {
      const d = bazi.yun.list.find((x) => e.title.includes(x.ganzhi));
      assert.deepEqual(e.date, d.start, e.title);
    }
  }
});

test('同一個交運日：掃 1930–2020 年的盤，大運卡目前那一步在交運日當天換、流年交接日、近期提醒、行事曆都對得上', () => {
  let steps = 0;
  for (let y = 1930; y <= 2020; y += 6) {
    for (const [m, d, h] of [[2, 3, 23], [6, 18, 5], [11, 29, 12]]) {
      for (const gender of ['男', '女']) {
        const input = inputOf(y, m, d, h, 30);
        const base = buildBazi(input, { gender, today: at(2026, 12, 18) });
        assert.ok(base.yun, `${y}/${m}/${d}`);
        const label = `${y}/${m}/${d} ${h}:30 ${gender}`;
        const list = base.yun.list;
        // 取一步在出生後、且不晚於 2040 年的大運（第一步之前是童限）
        const idx = list.findIndex((s, i) => i > 0 && s.start.y >= 2000 && s.start.y <= 2040);
        if (idx < 0) continue;
        const s = list[idx];
        assert.equal(s.start.y, s.startYear, label);
        assert.deepEqual(list[idx - 1].next, s.start, label);
        const dayBefore = addDays(s.start, -1);
        assert.equal(curOf(buildBazi(input, { gender, today: dayBefore })).ganzhi, list[idx - 1].ganzhi, `${label} 交運前一天`);
        assert.equal(curOf(buildBazi(input, { gender, today: s.start })).ganzhi, s.ganzhi, `${label} 交運當天`);
        assert.deepEqual(liunian(base, [s.start.y])[0].dayunSwitch, { date: s.start, from: list[idx - 1].ganzhi }, label);
        const from = addDays(s.start, -30);
        const bz = buildBazi(input, { gender, today: from });
        const up = upcoming({ from, days: 45, bazi: bz, birth: input.date }).filter((x) => x.kind === 'dayun');
        assert.deepEqual(up.map((x) => x.date), [s.start], `${label} 近期提醒`);
        const ev = reminderEvents({ bazi: bz, birth: input.date, today: from, kinds: ['years'], lifeline: { years: [] } }).filter((e) => e.title.includes(`交大運：${s.ganzhi}`));
        assert.deepEqual(ev.map((e) => e.date), [s.start], `${label} 行事曆`);
        steps += 1;
      }
    }
  }
  assert.ok(steps >= 60, `掃到 ${steps} 步`);
});

test('交運那一年的文字：綜合解讀補交運日、叮嚀改講月日、工作頁和八字老師卡講得出今年換運', () => {
  const today = at(2028, 3, 1);
  const bazi = buildBazi(ME, { gender: '男', today });
  const natal = buildNatal(ME);
  const ziwei = buildZiwei(ME, { gender: '男', at: today });
  const r = buildReading({ natal, bazi, ziwei, birth: ME.date, today, gender: '男' });
  const yunLine = r.areas.find((a) => a.id === 'career').points.find((p) => /^目前大運/.test(p.text)).text;
  assert.match(yunLine, /^目前大運 丁亥（2018–2027，今年 8\/10 才換戊子）是「正財」運：/);
  // 八字看順、下一步轉守：以前會寫「想做的事趁今年做：2028 年（38 歲）起要開始守」，今年和 2028 年是同一年。
  // 這張盤 2028 年要守（叮嚀照八字、紫微給），把主要看的兩家都改成順來測
  const good = { ...r, signals: { ...r.signals, year: r.signals.year.map((s) => (['八字', '紫微'].includes(s.system) ? { ...s, tone: 'good' } : s)) } };
  assert.equal(good.signals.year.filter((s) => s.tone === 'good' && ['八字', '紫微'].includes(s.system)).length, 2, '兩家都在，才會是「順」');
  assert.equal(synthesize(good, { year: 2028, birthYear: 1990 }).closing, '想做的事趁今年 8/10 前做：之後要開始守。');
  // 今年要守、又在今年換到要守的大運：叮嚀講交運那天，今年那一點的做法就不再講一次；完整解讀照樣列
  const sums = (m) => m.points.map((p) => p.sumSo || p.so).join('');
  const real = synthesize(r, { year: 2028, birthYear: 1990 });
  assert.equal(real.closing, '趁現在多存糧：今年 8/10 起要開始守。');
  assert.doesNotMatch(sums(real), /8\/10/);
  assert.match(real.points.map((p) => p.so).join(''), /今年 8\/10 前先存糧、打底：存好緊急預備金/);
  // 叮嚀先講兩家都點名的事、沒講到交運那天時，今年那一點的做法要講
  const both = { ...r, signals: { ...r.signals, year: r.signals.year.map((s) => (['八字', '紫微'].includes(s.system) ? { ...s, bad: ['人際'], good: [] } : s)) } };
  const guard = synthesize(both, { year: 2028, birthYear: 1990 });
  assert.equal(guard.closing, '說話留三分：其他照步調走，守住就是贏。');
  assert.match(sums(guard), /今年 8\/10 前先存糧、打底。/);
  const soon = (tone) => ({ next: { tone, startYear: 2028, start: at(2028, 8, 10) } });
  assert.equal(synthClosing({ overall: 'good', nextYun: soon('bad'), birthYear: 1990, year: 2027 }), '想做的事趁今年做：2028 年（38 歲）起要開始守。', '交運前一年照舊寫年份');
  assert.equal(synthClosing({ overall: 'calm', nextYun: soon('bad'), birthYear: 1990, year: 2028 }), '趁現在多存糧：今年 8/10 起要開始守。');
  assert.equal(synthClosing({ overall: 'calm', nextYun: soon('good'), birthYear: 1990, year: 2028 }), '先把本事練好：今年 8/10 起就用得上。');
  // 工作頁「現在」那一行
  const lp = lifePath(ME.date);
  const c = buildCareer({ natal, bazi, ziwei, birth: ME.date, today, lifePathNumber: lp.number ?? lp });
  assert.deepEqual([c.future.dayun.current.ganzhi, c.future.dayun.current.pending, c.future.dayun.next.startYear], ['丁亥', '今年 8/10 才換戊子', 2028]);
  // 八字老師卡：下一步在今年交運也要講（以前只講「起運年比今年晚」的）
  const cur = curOf(bazi);
  const next = bazi.yun.list[bazi.yun.list.indexOf(cur) + 1];
  const m = baziMaster({ ys: yongShen(bazi), dayun: { ganzhi: cur.ganzhi, tone: { gan: '喜', zhi: '忌', text: '' } }, nextYun: { ganzhi: next.ganzhi, startYear: next.startYear, tone: { gan: '平', zhi: '忌', text: '' } }, year: 2028, birthYear: 1990 });
  assert.equal(m.points.find((p) => p.claim.startsWith('現在這十年')).claim, '現在這十年是好壞參半的運，2028 年（38 歲）轉為逆風運');
});
