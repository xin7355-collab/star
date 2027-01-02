// 同一個人、同一段時間，整個 App 只有一個答案（2026-12-22 使用者要的是準確）。
// 以前各頁各算各的，72 位虛構人物的 2026 年有 14 位一處說順、一處說要守；60 人 × 122 天，今日和時運有 25.5% 的日子方向不同。
// 這裡不只要求「不相反」：運勢、人生時間軸、綜合解讀、交叉分析、行事曆提醒、擇日、偏財，等級要一模一樣。
// 哪一頁又自己另外算一份，這裡會紅。人物都是虛構的（tests/helpers/people.js）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { crowd, chartsOf, TZ } from './helpers/people.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { verdictOfYear, verdictOfMonth } from '../js/core/verdict-span.js';
import { LEVELS, SURE_TEXT } from '../js/core/levels.js';
import { yearCells, monthCells } from '../js/core/span-cells.js';
import { buildLifeline, monthsAhead } from '../js/core/lifeline.js';
import { buildReading } from '../js/core/reading.js';
import { yearView } from '../js/core/synthesis.js';
import { computeMaya } from '../js/core/maya.js';
import { analyzePeriod, ziweiDay } from '../js/core/cross-analysis.js';
import { buildZiwei, flowYearRange } from '../js/core/ziwei.js';
import { chooseDays } from '../js/core/choose-days.js';
import { windfallDay } from '../js/core/windfall.js';
import { addDays } from '../js/core/date.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { buildBazi } from '../js/core/bazi.js';
import { storedPick } from '../js/core/ys-methods.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const N = 72;
// 改選過喜用神取法的人（ys-methods.js）也要一樣：每四位有一位改照調候法、一位改照格局法
const PICKS = ['fuyi', 'tiaohou', 'fuyi', 'geju'];
const ALL = Array.from({ length: N }, (_, k) => {
  const p = crowd(k);
  const c = chartsOf(p, TODAY);
  const ys = storedPick(c.bazi, PICKS[k % 4]);
  return { ...p, ...c, bazi: ys ? buildBazi({ ...c.input, ys }, { gender: p.gender, today: TODAY }) : c.bazi };
});
/** 交叉分析的「整體狀態」那一列（和 js/views/tool-cross.js 同一個組法）：紫微要另外排那一天的流月流日 */
function cross(p, type) {
  const on = ziweiDay(type, TODAY);
  const chart = buildZiwei(p.input, { gender: p.gender, at: on, flows: { from: on, to: on } });
  const r = analyzePeriod({ type, date: TODAY, birth: p.date, gender: p.gender, hasTime: true, bazi: p.bazi, ziwei: { chart, yearRange: flowYearRange(on) }, natal: p.natal, tz: TZ });
  assert.equal(r.rows[0].topic, 'overall');
  return r.rows[0].badge;
}
// 交叉分析要另外排紫微（一張 30 毫秒），每三位取一位；其他頁 72 位都比
const SOME = ALL.filter((_, k) => k % 3 === 0);

test('同一年：運勢、人生時間軸、綜合解讀的等級一模一樣，往後 7 年也是（72 人）', () => {
  const seen = new Set();
  for (const p of ALL) {
    const want = verdictOfYear(2026, p).level;
    const life = buildLifeline({ ...p, birth: p.date, today: TODAY, years: 7 }).years;
    const cells = yearCells({ ...p, today: TODAY });
    const reading = buildReading({ ...p, birth: p.date, maya: computeMaya(p.date), today: TODAY, bloodType: '' });
    assert.equal(life[0].year, 2026);
    assert.deepEqual([life[0].level, cells[0].level, yearView(reading.signals.year).level], [want, want, want], p.who);
    // 往後 7 年也一樣：運勢上面那一排和人生時間軸同一份
    assert.deepEqual(cells.map((c) => [c.year, c.level]), life.map((y) => [y.year, y.level]), p.who);
    seen.add(want);
  }
  assert.deepEqual(LEVELS.filter((l) => !seen.has(l)), [], '五個等級都出現過，才測得到每一種');
});

test('同一個月：運勢、人生時間軸的流月等級一模一樣，往後 7 個月也是（72 人）', () => {
  const seen = new Set();
  for (const p of ALL) {
    const months = monthsAhead({ ...p, today: TODAY, months: 7 });
    const cells = monthCells({ ...p, today: TODAY });
    assert.deepEqual(cells.map((c) => [c.ganzhi, c.level]), months.map((m) => [m.ganzhi, m.level]), p.who);
    for (const m of months) {
      const { level } = verdictOfMonth(m, p);
      assert.equal(m.level, level, `${p.who} ${m.ganzhi}`);
      seen.add(level);
    }
  }
  assert.equal(seen.size, LEVELS.length);
});

test('同一天：運勢、擇日、偏財的等級一模一樣，連 10 天（72 人）；要守的日子擇日不推薦、偏財最多算到平穩', () => {
  const seen = new Set();
  for (const p of ALL) {
    const picks = chooseDays('money', { from: TODAY, days: 10, ...p });
    for (let i = 0; i < 10; i += 1) {
      const date = addDays(TODAY, i);
      const { level } = verdictOfDay(date, p);
      const wf = windfallDay(date, { ...p, birth: p.date });
      assert.deepEqual([picks.days[i].level, wf.parts.find((x) => x.system === '當天').level], [level, level], `${p.who} 第 ${i} 天`);
      if (level === '守' || level === '偏守') {
        assert.ok(!picks.best.some((d) => d.iso === picks.days[i].iso), `${p.who} 第 ${i} 天要守，擇日不推薦`);
        assert.ok(wf.score <= 59, `${p.who} 第 ${i} 天要守，偏財 ${wf.score}`);
      }
      seen.add(level);
    }
  }
  assert.equal(seen.size, LEVELS.length);
});

test('交叉分析的「整體狀態」：一天、一個月、一年都和運勢同一個等級、同一個把握', () => {
  for (const p of SOME) {
    const want = [verdictOfDay(TODAY, p), monthCells({ ...p, today: TODAY })[0].verdict, verdictOfYear(2026, p)].map((v) => (v.sure ? `${v.level}・${SURE_TEXT[v.sure]}` : v.level));
    assert.deepEqual(['day', 'month', 'year'].map((t) => cross(p, t)), want, p.who);
  }
});

test('這十年：綜合解讀和紫微老師卡的大限走勢同一個好壞（大限四化都算進去）；還在童限的兩邊都不出聲（72 人）', () => {
  const seen = new Set();
  let differ = 0;
  for (const p of ALL) {
    const said = buildReading({ ...p, birth: p.date, maya: computeMaya(p.date), today: TODAY, bloodType: '' }).signals.decade.find((d) => d.system === '紫微');
    const S = p.ziwei ? ziweiSummary(p.ziwei) : null;
    const now = S && S.decades.find((d) => d.current);
    if (!now) { assert.equal(said, undefined, p.who); continue; }
    assert.equal(said.tone, now.tone === 'mid' ? 'neutral' : now.tone, p.who);
    seen.add(now.tone);
    if (S.decade.natal !== now.tone) differ += 1;
  }
  assert.deepEqual([...seen].sort(), ['bad', 'good', 'mid']);
  assert.ok(differ >= 5, `大限四化會改變好壞的人要有幾位，才測得到有沒有算進去：${differ}`);
});

test('屬什麼生肖只有一個來源：其他檔案都跟 buildBazi 拿（bazi.zodiac），不自己照農曆年再算一次——以前擇日、「我的」各算一次，排盤設定改成照立春換也不會跟著換', () => {
  const root = new URL('../js/', import.meta.url);
  const own = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js')).filter((f) => /folkZodiac\(|getYearShengXiao\(/.test(readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8')));
  assert.deepEqual(own.sort(), ['core/bazi.js', 'core/calendar.js']);
});
