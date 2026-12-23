// 八字補強：文昌的兩種查法（子平看日干；年干查法依《三命通會》錄文推定，待考證）並列，
// 流年紅鸞、天喜進感情年份（只算到虛歲 50）。查證與出處：docs/DECISIONS.md（2026-12-07 八字補強）。生日都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildBazi, shensha, wenchangLookups, yearGanZhi } from '../js/core/bazi.js';
import { hongLuan } from '../js/core/shensha-rules.js';
import { SHENSHA_SOURCE } from '../js/core/sources.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { topicContext, buildTopic, loveYears } from '../js/core/topics.js';
import { analyzePeriod } from '../js/core/cross-analysis.js';

const TODAY = { y: 2026, m: 12, d: 7 };
const TZ = 'Asia/Taipei';
const inputOf = (y, m, d, h = 10) => ({ date: { y, m, d }, time: { h, mi: 0 }, tz: TZ, place: { lon: 121.5, lat: 25.04 }, fold: null });
const baziOf = (y, m, d, h) => buildBazi(inputOf(y, m, d, h), { gender: '男', today: TODAY });
const gzOf = (b) => b.pillars.map((p) => p.gan + p.zhi).join(' ');
const ctxOf = (y, m, d) => topicContext({ bazi: baziOf(y, m, d), gender: '男', today: TODAY });
/** 某個專題某一年列了哪些原因 */
const whyOf = (id, C, year) => buildTopic(id, C).years.all.find((x) => x.year === year).why.join('、');

test('文昌兩種查法並列：只有年干查得到也算命帶文昌、寫明是年干；兩種落在不同柱分開寫；查到同一支合成一筆', () => {
  // 壬寅 癸卯 丁未 辛丑：日干丁的文昌在酉（盤上沒有），年干壬的文昌在寅（年柱）。以前只看日干，這張盤沒有文昌
  const a = baziOf(1962, 3, 10, 2);
  assert.equal(gzOf(a), '壬寅 癸卯 丁未 辛丑');
  const wa = shensha(a).find((x) => x.name === '文昌');
  assert.deepEqual([wa.at, wa.by, wa.lookups], [['年柱'], ['年干'], [{ by: ['年干'], zhi: '寅', at: ['年柱'] }]]);
  // 庚子 丁亥 癸卯 癸丑：日干癸在卯（日柱）、年干庚在亥（月柱），兩筆分開
  const b = baziOf(1960, 11, 11, 2);
  assert.equal(gzOf(b), '庚子 丁亥 癸卯 癸丑');
  const wb = shensha(b).find((x) => x.name === '文昌');
  assert.deepEqual(wb.lookups, [{ by: ['日干'], zhi: '卯', at: ['日柱'] }, { by: ['年干'], zhi: '亥', at: ['月柱'] }]);
  assert.deepEqual([wb.at, wb.by], [['日柱', '月柱'], ['日干', '年干']]);
  // 癸卯 丁巳 癸亥 癸丑：年干、日干都是癸，查到同一支卯，合成一筆
  const c = baziOf(1963, 5, 20, 2);
  assert.equal(gzOf(c), '癸卯 丁巳 癸亥 癸丑');
  assert.deepEqual(wenchangLookups(c), [{ by: ['日干', '年干'], zhi: '卯', at: ['年柱'] }]);
  // 兩種都查不到就不列（庚午年、壬子日：寅、亥盤上都沒有）
  assert.deepEqual(wenchangLookups(baziOf(1990, 8, 15, 6)).map((x) => x.at), [[], []]);
  assert.ok(!shensha(baziOf(1990, 8, 15, 6)).some((x) => x.name === '文昌'));
  // 考試專題的「命帶文昌」講出是哪一種查到的；兩種都沒有也講清楚
  assert.match(buildTopic('study', ctxOf(1962, 3, 10)).points[0].because, /以年干查在年柱/);
  assert.match(buildTopic('study', ctxOf(1990, 8, 15)).points[0].because, /以日干、年干查都沒有/);
});

test('紅鸞、天喜：卯起子年逆數到出生年支、對宮是天喜；12 個生肖逐一和內建紫微函式庫（iztro）排的位置一樣', () => {
  assert.deepEqual(hongLuan('子'), { 紅鸞: '卯', 天喜: '酉' });
  assert.deepEqual(hongLuan('丑'), { 紅鸞: '寅', 天喜: '申' });
  assert.deepEqual(hongLuan('卯'), { 紅鸞: '子', 天喜: '午' });
  for (let y = 1984; y < 1996; y += 1) {
    const zhi = yearGanZhi(y)[1];
    // 年中出生：八字的立春、紫微的年分界都已經換過，兩邊是同一個生肖年
    const zw = buildZiwei(inputOf(y, 7, 1), { gender: '女', at: TODAY });
    const where = (name) => zw.palaces.find((p) => p.adjective.includes(name)).branch;
    assert.deepEqual(hongLuan(zhi), { 紅鸞: where('紅鸞'), 天喜: where('天喜') }, `${y} ${zhi}年`);
  }
  for (const k of ['紅鸞', '天喜']) assert.ok(SHENSHA_SOURCE[k].length > 20, k);
});

test('感情年份加紅鸞天喜：虛歲 50 以前才算（「五十年後不相宜」）；50 以後不加分、也不寫成壞事', () => {
  // 1990 庚午年生：紅鸞在酉、天喜在卯 → 2029 己酉年（虛歲 40）紅鸞年、2035 乙卯年（虛歲 46）天喜年
  const me = ctxOf(1990, 8, 15);
  // 依據寫成老師的講法：「紅鸞星動（主姻緣、喜事）」「天喜星動（主喜事）」
  assert.match(whyOf('love', me, 2029), /紅鸞星動/);
  assert.match(whyOf('love', me, 2035), /天喜星動/);
  assert.doesNotMatch(whyOf('love', me, 2030), /紅鸞|天喜/);
  // 神煞只往上加（2026-12-22）：2029 年只有紅鸞，列出來、寫明不加分，不算感情運旺的年份；以前單獨就到門檻
  const yp = buildTopic('love', me).years;
  const at = (y) => yp.all.find((x) => x.year === y);
  assert.match(at(2029).why.join('、'), /紅鸞星動（主姻緣、喜事，單獨碰到不加分）/);
  assert.equal(at(2029).score, 0);
  assert.ok(!yp.good.some((x) => x.year === 2029));
  // 紅鸞、天喜只會落在虛歲雙數的年份，所以門檻 50 的兩邊是 50 和 52：
  // 1979 己未年生，紅鸞在申 → 2028 戊申年剛好虛歲 50，算
  assert.match(whyOf('love', ctxOf(1979, 8, 15), 2028), /紅鸞星動/);
  // 1978 戊午年生，紅鸞在酉 → 2029 己酉年虛歲 52，不算，也不提
  const old = ctxOf(1978, 8, 15);
  assert.doesNotMatch(whyOf('love', old, 2029), /紅鸞|天喜/);
  assert.ok(!JSON.stringify(buildTopic('love', old)).includes('紅鸞星動'));
  // 年初（立春前）出生的人，虛歲照立春換年算：1979/1/20 是戊午年（和 1978 同一個生肖年）
  const jan = baziOf(1979, 1, 20);
  assert.equal(jan.pillarYear, 1978);
  assert.equal(baziOf(1979, 8, 15).pillarYear, 1979);
});

test('考試年份的文昌年：日干、年干兩種查法都看，寫明是哪一種；查到同一支只算一次', () => {
  // 1990 庚午年、壬子日：日干壬的文昌在寅 → 2034 甲寅年；年干庚的文昌在亥 → 2031 辛亥年
  const C = ctxOf(1990, 8, 15);
  // 2031 辛亥是正印年（本來就好），文昌往上加；2034 甲寅是食神年，只有文昌，列出來、不加分
  assert.match(whyOf('study', C, 2031), /文昌年（以年干查）/);
  assert.match(whyOf('study', C, 2034), /文昌年（以日干查，單獨碰到不加分）/);
  const yp = buildTopic('study', C).years;
  const scoreOf = (y) => yp.all.find((x) => x.year === y).score;
  assert.deepEqual([scoreOf(2031), scoreOf(2034)], [2, 0]);
  assert.ok(!yp.good.some((x) => x.year === 2034));
  // 癸卯年、癸亥日：兩種都在卯 → 2035 乙卯年只寫一次
  const why = whyOf('study', ctxOf(1963, 5, 20), 2035);
  assert.match(why, /文昌年（以日干、年干查/);
  assert.equal(why.split('文昌年').length, 2);
});

test('神煞只往上加（72 位虛構的人）：每一個感情運旺、考運旺的年份，拿掉紅鸞、天喜、文昌都還成立；要守的年份也不拿它們抵', () => {
  let love = 0;
  let study = 0;
  let onlyStar = 0;
  for (let k = 0; k < 72; k += 1) {
    const C = ctxOf(1940 + ((k * 7) % 72), 1 + (k % 12), 1 + ((k * 5) % 28));
    for (const [id, star] of [['love', /紅鸞星動|天喜星動/], ['study', /文昌年/]]) {
      for (const y of (id === 'love' ? loveYears(C) : buildTopic(id, C).years).all) {
        const rest = y.why.filter((w) => !star.test(w));
        const has = y.why.some((w) => star.test(w));
        if (y.score >= 1) { assert.ok(rest.length, `${id} ${y.year}：${y.why.join('、')}`); if (id === 'love') love += 1; else study += 1; }
        if (has && !rest.length) { onlyStar += 1; assert.equal(y.score, 0, `${id} ${y.year}`); }
        if (has && y.why.some((w) => /流年沖日支/.test(w)) && !rest.some((w) => /配偶星|合日支/.test(w))) assert.ok(y.score < 0, `${id} ${y.year}：${y.why.join('、')}`);
      }
    }
  }
  assert.ok(love > 60 && study > 60 && onlyStar > 20, JSON.stringify({ love, study, onlyStar }));
});

test('交叉分析的一年：文昌寫明以哪一種查；文昌、紅鸞、天喜都只列依據、不算方向（和人生專題同一條規則）；虛歲 50 以後不列', () => {
  const run = (birth, date) => {
    const r = analyzePeriod({ type: 'year', date, birth, gender: '男', hasTime: true, timeGuess: false, bazi: buildBazi(inputOf(birth.y, birth.m, birth.d), { gender: '男', today: TODAY }), ziwei: null, natal: null, tz: TZ });
    const bazi = r.systems.find((s) => s.id === 'bazi');
    return (topic) => (bazi.views.find((v) => v.topic === topic) || { evidence: [] }).evidence;
  };
  const BIRTH = { y: 1990, m: 8, d: 15 };
  const wc = run(BIRTH, { y: 2031, m: 6, d: 1 })('study').find((e) => e.rule === '文昌');
  assert.deepEqual([wc.source, wc.dir], ['神煞（以年干查）', 'info']);
  assert.equal(run(BIRTH, { y: 2034, m: 6, d: 1 })('study').find((e) => e.rule === '文昌').source, '神煞（以日干查）');
  const hl = run(BIRTH, { y: 2029, m: 6, d: 1 })('love').find((e) => e.rule === '紅鸞');
  assert.equal(hl.dir, 'info');
  assert.match(hl.detail, /己酉年走到你的紅鸞/);
  assert.equal(run(BIRTH, { y: 2035, m: 6, d: 1 })('love').find((e) => e.rule === '天喜').dir, 'info');
  // 1978 戊午年生：2029 己酉年虛歲 52，紅鸞不列
  assert.ok(!run({ y: 1978, m: 8, d: 15 }, { y: 2029, m: 6, d: 1 })('love').some((e) => e.rule === '紅鸞'));
});

test('W1：年干查法沒核實，說明、註解、使用說明不能說成出自《三命通會》（.claude/rules/wenchang.md 第 4 條）', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  // docs/specs/wenchang.md §7.4 列的沒核實寫法：年干查法只是依錄文推定（錄文 A 作「甲人」、B 作「甲乙」）
  const banned = /以出生年的天干為主|古法以出生年為主|《三命通會》以年干查/;
  for (const f of ['js/views/destiny.js', 'js/core/bazi.js', 'docs/GUIDE.md']) assert.doesNotMatch(read(f), banned, f);
  // 八字神煞的說明要照 W1 的講法，寫出「待考證」
  assert.match(read('js/views/destiny.js'), /年干查法依《三命通會》錄文推定（待考證）/);
});
