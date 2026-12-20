// 開運佈置在隔年 1 月（立春前）的「今年」飛星（第五十五輪）。
// 2026-12-19 用虛構的王小明（1990/8/15 06:20 台北男）把日子調到 2027-01-20 重現：佈置重點寫「2026 年的財星：九紫在「東南」…」
// 「你的有利方位「南」今年剛好是五黃、太歲所在。今年那裡只做化解」，羅盤叫「今年財星」，宅盤寫「大門這一邊今年別動工」。
// 月曆上已經是 2027 年，讀的人會以為 2027 年「南」還有五黃、太歲；兩週後立春（2/4）就換成 2027 年的飛星，
// 照著擺好的東西又得搬，畫面卻沒講立春起換到哪裡。
// 根本原因：年飛星照立春換年（對），講法卻直接寫「今年」，也沒有下一年的方位。
// 怎麼修：1 月到立春前寫「立春（2/4）前還是 2026 年的財星」「立春前要避開」，另加一行「立春（2/4）起換成 2027 年的飛星…」，
// 有利方位碰上五黃、太歲的提醒兩段時間都講；宅盤的「今年」「這一年」改「立春（2/4）前」。12 月、立春當天起一字不變。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi } from '../js/core/bazi.js';
import { buildFengshui, flyingStars, badDirs } from '../js/core/fengshui.js';
import { houseChart, houseAdvice } from '../js/core/xuankong.js';

const inputOf = (date, time) => ({ date, time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const fsOf = ({ date, time, gender }, today) => buildFengshui({ bazi: buildBazi(inputOf(date, time), { gender, today }), birth: date, gender, today });
// 虛構人物：王小明喜用「火」（南），次要「木」（東、東南）；另外兩位是核心比對找到、兩段時間都碰上的生日
const MING = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男' };
const WATER = { date: { y: 1948, m: 1, d: 20 }, time: { h: 10, mi: 0 }, gender: '男' }; // 喜用「水」（北），次要「木」
const EARTH = { date: { y: 1948, m: 6, d: 15 }, time: { h: 10, mi: 0 }, gender: '男' }; // 喜用「土」（中央、東北、西南），次要「金」

test('王小明 2027-01-20（立春前）：講「立春前還是 2026 年」，另列立春起 2027 年的方位，佈置重點不寫「今年」', () => {
  const r = fsOf(MING, { y: 2027, m: 1, d: 20 });
  assert.equal(r.year, 2026, '年飛星照立春，1/20 還是 2026 年的');
  assert.deepEqual([r.before.m, r.before.d], [2, 4]);
  assert.equal(r.next.year, 2027);
  const plan = r.plan.join('\n');
  assert.doesNotMatch(plan, /今年/);
  assert.match(plan, /立春（2\/4）前還是 2026 年的財星：九紫在「東南」、八白在「東」/);
  assert.match(plan, /立春前要避開：五黃在「南」.*太歲在「南」、歲破在「北」/);
  assert.match(plan, /你的有利方位「南」立春前還是五黃、太歲所在。立春前那裡只做化解（金屬擺件、保持安靜），開運擺設先放在次要喜用「木」的方位「東、東南」。/);
  assert.ok(r.plan.includes('立春（2/4）起換成 2027 年的飛星：九紫到「房子中央」、八白到「東南」；五黃到「北」，太歲在「西南」、歲破在「東北」。那天起擺設照新的方位調整：「南」不再有五黃、太歲，開運擺設可以放回「南」。'), plan);
  assert.equal(r.placeNote, '立春（2/4）前「南」有五黃、太歲，開運擺設先放「東、東南」；立春起可以放回「南」。');
  // 這個月（小寒到立春前一天）的飛星照舊
  assert.match(plan, /這個月（1\/5–2\/3）/);
});

test('立春前一天和 1/1 一樣講立春前；立春當天起換成 2027 年、沒有「立春」那一行；12 月一字不變', () => {
  for (const d of [{ y: 2027, m: 1, d: 1 }, { y: 2027, m: 2, d: 3 }]) {
    const r = fsOf(MING, d);
    assert.equal(r.year, 2026, `${d.m}/${d.d}`);
    assert.ok(r.before && r.next, `${d.m}/${d.d}`);
    assert.equal(r.plan.filter((t) => t.startsWith('立春（2/4）起換成 2027 年的飛星：')).length, 1, `${d.m}/${d.d}`);
  }
  for (const d of [{ y: 2027, m: 2, d: 4 }, { y: 2027, m: 3, d: 1 }]) {
    const r = fsOf(MING, d);
    assert.equal(r.year, 2027);
    assert.equal(r.before, null);
    assert.equal(r.next, null);
    assert.doesNotMatch(r.plan.join(''), /立春/);
    assert.match(r.plan.join(''), /2027 年的財星：九紫在「房子中央」、八白在「東南」/);
    assert.deepEqual(r.clash, [], '2027 年「南」是四綠，不碰五黃、太歲');
    assert.equal(r.placeNote, null);
  }
  const dec = fsOf(MING, { y: 2026, m: 12, d: 19 });
  assert.equal(dec.before, null);
  assert.match(dec.plan.join(''), /2026 年的財星：九紫在「東南」.*2026 年要避開：五黃在「南」.*「南」今年剛好是五黃、太歲所在。今年那裡只做化解.*開運擺設改放在次要喜用「木」/s);
  assert.equal(dec.placeNote, '2026 年「南」有五黃、太歲，今年開運擺設改放「東、東南」。');
});

test('立春在 2/3 的年份（2029）：寫「立春（2/3）」，飛星換年的那天和立春當天算的一樣', () => {
  const r = fsOf(MING, { y: 2029, m: 1, d: 20 });
  assert.equal(r.year, 2028);
  assert.deepEqual([r.before.m, r.before.d], [2, 3]);
  assert.match(r.plan.join(''), /立春（2\/3）前還是 2028 年的財星/);
  const line = r.plan.find((t) => t.startsWith('立春（2/3）起換成 2029 年的飛星：'));
  const on = fsOf(MING, { y: 2029, m: 2, d: 3 });
  assert.equal(on.year, 2029, '2029 年立春是 2/3，當天就換');
  const at = (n) => on.flying.stars.find((s) => s.star === n).dir;
  assert.ok(line.includes(`九紫到「${at(9)}」、八白到「${at(8)}」；五黃到「${at(5)}」，太歲在「${on.flying.taisui.dir}」、歲破在「${on.flying.taisui.breaker}」。`), line);
  assert.equal(fsOf(MING, { y: 2029, m: 2, d: 2 }).year, 2028);
});

test('有利方位碰上五黃、太歲、歲破的另外兩種情況：只有立春起才碰、兩段時間都碰', () => {
  // 王小明 2032-01-20：2031 年「南」是九紫、沒有煞；2032 年歲破到「南」，次要「木」的「東」又是二黑（第五十六輪起算歲破、跳過碰上的方位）
  const m = fsOf(MING, { y: 2032, m: 1, d: 20 });
  assert.deepEqual(m.clash, []);
  assert.deepEqual(m.next.clash, [{ dir: '南', what: ['歲破'] }]);
  assert.match(m.plan.join(''), /那天起擺設照新的方位調整：你的有利方位「南」是歲破所在，開運擺設改放「東南」。/);
  assert.equal(m.placeNote, '立春（2/4）起「南」有歲破，開運擺設那時改放「東南」。');
  // 喜用水（北）：2026 年「北」是歲破，2027 年五黃到北；兩段都改放「東、東南」
  const w = fsOf(WATER, { y: 2027, m: 1, d: 20 });
  assert.equal(w.ys.primary, '水');
  assert.deepEqual(w.clash, [{ dir: '北', what: ['歲破'] }]);
  assert.deepEqual(w.next.clash, [{ dir: '北', what: ['五黃'] }]);
  assert.match(w.plan.join(''), /那天起擺設照新的方位調整：你的有利方位「北」是五黃所在，開運擺設繼續放「東、東南」。/);
  assert.equal(w.placeNote, '立春（2/4）前「北」有歲破，立春起「北」有五黃：開運擺設都改放「東、東南」。');
  // 喜用土：2027 年太歲在西南、歲破在東北，2028 年二黑、歲破在東北，五黃、太歲在西南；兩段都放同樣有利、沒碰上的「中央」
  const e = fsOf(EARTH, { y: 2028, m: 1, d: 10 });
  assert.equal(e.ys.primary, '土');
  assert.deepEqual(e.clash, [{ dir: '東北', what: ['歲破'] }, { dir: '西南', what: ['太歲'] }]);
  assert.deepEqual(e.next.clash, [{ dir: '東北', what: ['二黑', '歲破'] }, { dir: '西南', what: ['五黃', '太歲'] }]);
  assert.match(e.plan.join(''), /你的有利方位「東北」是二黑、歲破所在；「西南」是五黃、太歲所在，開運擺設繼續放「中央」。/);
  assert.equal(e.placeNote, '立春（2/4）前「東北」有歲破、「西南」有太歲，立春起「東北」有二黑、歲破、「西南」有五黃、太歲：開運擺設都改放「中央」。');
  // 2/4 起回到一般講法：只講 2028 年
  const e2 = fsOf(EARTH, { y: 2028, m: 2, d: 4 });
  assert.equal(e2.placeNote, '2028 年「東北」有二黑、歲破、「西南」有五黃、太歲，今年開運擺設改放「中央」。');
});

test('宅盤：立春前把「今年」「這一年」改講「立春（2/4）前」，其他一字不變', () => {
  const c = houseChart({ sit: '子', period: 8 });
  const bad = badDirs(flyingStars(2026)); // 五黃、太歲在南（這間的向首）、二黑到西北（宅盤的二黑向星、五黃山星）
  const monthAt = flyingStars(2025).at;
  const plain = houseAdvice(c, { now: 9, bad, monthAt, year: 2026 });
  const jan = houseAdvice(c, { now: 9, bad, monthAt, year: 2026, before: { m: 2, d: 4 } });
  const by = (list) => Object.fromEntries(list.map((x) => [x.key, x]));
  assert.match(by(plain)['bad-西北'].text, /2026 年的二黑又飛到這裡，和宅盤疊在一起，這一年特別別動工、少久待。/);
  assert.match(by(jan)['bad-西北'].text, /2026 年的二黑又飛到這裡，和宅盤疊在一起，立春（2\/4）前特別別動工、少久待。/);
  assert.equal(by(plain)['year-door'].text, '大門這一邊今年別動工、別換門；門口放一個金屬擺件，出入保持安靜整齊。');
  assert.equal(by(jan)['year-door'].text, '大門這一邊立春（2/4）前別動工、別換門；門口放一個金屬擺件，出入保持安靜整齊。');
  assert.equal(by(jan)['year-door'].title, '2026 年向首（南）有五黃、太歲');
  assert.doesNotMatch(jan.map((x) => x.title + x.text).join(''), /今年|這一年/);
  const norm = (list) => JSON.stringify(list).replace(/立春（2\/4）前|今年|這一年/g, 'X');
  assert.equal(norm(jan), norm(plain));
});
