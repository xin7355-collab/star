// 開運佈置「開運擺設改放哪裡」（第五十六輪）。
// 2026-12-19 用虛構的人重現：
//  ・喜用金（西、西北）的人 2026 年只有「西北」是二黑，畫面叫他整組改放次要喜用「土」的「中央、東北、西南」，「西」明明沒事。
//  ・喜用水（北）的人 2026 年「北」是歲破，畫面沒有任何提醒：同一張表上面寫「歲破在北，避免動土裝修」，下面照樣叫他在北擺開運物。
//  ・2027 年喜用水的人被叫去改放「西、西北」，「西」是二黑；2029 年喜火的人被叫去改放「東、東南」，「東」是五黃、歲破。
//  ・2031 年喜用土的人「中央」是五黃（入中宮），沒算到；2029 年財星九紫在「西」（太歲），財星那一行照樣叫人在那裡擺水晶。
// 根本原因：碰煞只看五黃、二黑、太歲，沒算歲破；五行方位的「中央」和飛星中宮的「中」字不同，比對不到；
// 碰上一個方位就整組改放次要喜用的方位，沒看同一個喜用還有沒碰上的方位，也沒看改放的方位自己有沒有碰上；財星那一行沒看太歲、歲破。
// 怎麼修：碰煞加歲破（《欽定協紀辨方書》卷三歲破條「其地不可興造、移徙」），中央對上中宮；依序挑：同樣有利沒碰上的方位 →
// 次要喜用沒碰上的方位 → 財星沒碰上的方位 → 書桌或常坐的位置旁。財星落在太歲、歲破時，那裡只保持乾淨，擺設放另一顆財星。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi } from '../js/core/bazi.js';
import { buildFengshui, flyingStars } from '../js/core/fengshui.js';

const inputOf = (date, time) => ({ date, time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const fsOf = ({ date, time, gender }, today) => buildFengshui({ bazi: buildBazi(inputOf(date, time), { gender, today }), birth: date, gender, today });
const note = (r) => r.plan.find((t) => t.startsWith('注意：'));
const wealthLine = (r) => r.plan.find((t) => /的財星：九紫在/.test(t));
const nextLine = (r) => r.plan.find((t) => /^立春（\d+\/\d+）起換成/.test(t));
// 虛構的人（只有生日）
const MING = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男' }; // 王小明：喜用火（南），次要木（東、東南）
const SIS = { date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, gender: '女' }; // 喜用土（中央、東北、西南），次要金
const DAD = { date: { y: 1958, m: 3, d: 9 }, time: null, gender: '男' }; // 沒填出生時間：喜用金（西、西北），次要土
const BABY = { date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, gender: '男' }; // 喜用水（北），次要金（西、西北）
const FW = { date: { y: 1949, m: 9, d: 9 }, time: { h: 10, mi: 0 }, gender: '男' }; // 喜用火（南），次要水（北）

test('有利方位只碰上一部分：改放同一個喜用沒碰上的方位，不跳到次要喜用', () => {
  const r = fsOf(DAD, { y: 2026, m: 12, d: 19 });
  assert.deepEqual([r.ys.primary, r.ys.secondary], ['金', '土']);
  assert.deepEqual(r.clash, [{ dir: '西北', what: ['二黑'] }]);
  assert.equal(note(r), '注意：你的有利方位「西北」今年剛好是二黑所在。今年那裡只做化解（金屬擺件、保持安靜），開運擺設改放在同樣有利的「西」。');
  assert.equal(r.placeNote, '2026 年「西北」有二黑，今年開運擺設改放「西」。');
});

test('土的「中央」就是飛星的中宮：2031 年五黃入中要算到，改放沒碰上的「東北」', () => {
  assert.equal(flyingStars(2031).stars.find((s) => s.star === 5).dir, '中');
  const r = fsOf(SIS, { y: 2031, m: 3, d: 1 });
  assert.equal(r.ys.primary, '土');
  assert.deepEqual(r.clash, [{ dir: '中央', what: ['五黃'] }, { dir: '西南', what: ['二黑'] }]);
  assert.equal(note(r), '注意：你的有利方位「中央」今年剛好是五黃所在；「西南」今年剛好是二黑所在。今年那裡只做化解（金屬擺件、保持安靜），開運擺設改放在同樣有利的「東北」。');
  assert.equal(r.placeNote, '2031 年「中央」有五黃、「西南」有二黑，今年開運擺設改放「東北」。');
});

test('歲破也算：有利方位在歲破要提醒；次要喜用的方位碰上的跳過，只放沒碰上的', () => {
  const r = fsOf(BABY, { y: 2026, m: 12, d: 19 });
  assert.deepEqual([r.ys.primary, r.ys.secondary], ['水', '金']);
  assert.equal(r.flying.taisui.breaker, '北');
  assert.deepEqual(r.clash, [{ dir: '北', what: ['歲破'] }]);
  assert.equal(note(r), '注意：你的有利方位「北」今年剛好是歲破所在。今年那裡只做化解（金屬擺件、保持安靜），開運擺設改放在次要喜用「金」的方位「西」（「西北」有二黑）。');
  assert.equal(r.placeNote, '2026 年「北」有歲破，今年開運擺設改放「西」。');
  const n = fsOf(BABY, { y: 2027, m: 3, d: 1 });
  assert.deepEqual(n.clash, [{ dir: '北', what: ['五黃'] }]);
  assert.match(note(n), /開運擺設改放在次要喜用「金」的方位「西北」（「西」有二黑）。$/);
  assert.equal(n.placeNote, '2027 年「北」有五黃，今年開運擺設改放「西北」。');
  // 王小明 2029：「南」是二黑，次要「木」的「東」是五黃、歲破，只剩「東南」
  const m = fsOf(MING, { y: 2029, m: 3, d: 1 });
  assert.match(note(m), /開運擺設改放在次要喜用「木」的方位「東南」（「東」有五黃、歲破）。$/);
  assert.equal(m.placeNote, '2029 年「南」有二黑，今年開運擺設改放「東南」。');
});

test('次要喜用的方位也全碰上：改放財星的方位；財星也在太歲、歲破：放書桌或常坐的位置旁', () => {
  const w = fsOf(FW, { y: 2026, m: 12, d: 19 });
  assert.deepEqual([w.ys.primary, w.ys.secondary], ['火', '水']);
  assert.equal(note(w), '注意：你的有利方位「南」今年剛好是五黃、太歲所在。今年那裡只做化解（金屬擺件、保持安靜），開運擺設改放在財星的方位「東南、東」（次要喜用「水」的方位「北」有歲破）。');
  assert.equal(w.placeNote, '2026 年「南」有五黃、太歲，今年開運擺設改放「東南、東」。');
  const d = fsOf(FW, { y: 2032, m: 3, d: 1 });
  assert.equal(note(d), '注意：你的有利方位「南」今年剛好是歲破所在。今年那裡只做化解（金屬擺件、保持安靜），開運擺設改放在書桌或常坐的位置旁（次要喜用「水」的方位「北」有太歲，九紫、八白也剛好在太歲、歲破）。');
  assert.equal(d.placeNote, '2032 年「南」有歲破，今年開運擺設改放書桌或常坐的位置旁。');
});

test('財星落在太歲、歲破：那裡保持乾淨，擺設放另一顆財星；兩顆都碰上就不擺；沒碰上的年份一字不變', () => {
  const one = fsOf(MING, { y: 2029, m: 3, d: 1 });
  assert.equal(wealthLine(one), '2029 年的財星：九紫在「西」、八白在「西北」，這兩個方位保持明亮乾淨，紫水晶或紅邊竹蕉擺在「西北」（「西」是太歲所在，保持乾淨就好）。');
  const two = fsOf(MING, { y: 2032, m: 3, d: 1 });
  assert.equal(wealthLine(two), '2032 年的財星：九紫在「北」、八白在「南」，這兩個方位保持明亮乾淨就好（「北」是太歲、「南」是歲破所在，不擺東西）。');
  assert.match(note(two), /你的有利方位「南」今年剛好是歲破所在。.*次要喜用「木」的方位「東南」（「東」有二黑）。$/);
  assert.equal(wealthLine(fsOf(MING, { y: 2026, m: 12, d: 19 })), '2026 年的財星：九紫在「東南」、八白在「東」，這兩個方位保持明亮乾淨，擺紫水晶或紅邊竹蕉。');
});

test('隔年 1 月：立春前後放的地方不同時分開講「先放…改放…」，不說「繼續」', () => {
  const d = fsOf(DAD, { y: 2027, m: 1, d: 20 });
  assert.equal(note(d), '注意：你的有利方位「西北」立春前還是二黑所在。立春前那裡只做化解（金屬擺件、保持安靜），開運擺設先放在同樣有利的「西」。');
  assert.equal(nextLine(d), '立春（2/4）起換成 2027 年的飛星：九紫到「房子中央」、八白到「東南」；五黃到「北」，太歲在「西南」、歲破在「東北」。那天起擺設照新的方位調整：你的有利方位「西」是二黑所在，開運擺設改放「西北」。');
  assert.equal(d.placeNote, '立春（2/4）前「西北」有二黑，開運擺設先放「西」；立春起「西」有二黑，改放「西北」。');
  const b = fsOf(BABY, { y: 2027, m: 1, d: 20 });
  assert.equal(note(b), '注意：你的有利方位「北」立春前還是歲破所在。立春前那裡只做化解（金屬擺件、保持安靜），開運擺設先放在次要喜用「金」的方位「西」（「西北」有二黑）。');
  assert.match(nextLine(b), /那天起擺設照新的方位調整：你的有利方位「北」是五黃所在，開運擺設改放「西北」。$/);
  assert.equal(b.placeNote, '立春（2/4）前「北」有歲破，開運擺設先放「西」；立春起「北」有五黃，改放「西北」。');
});

// 20 種喜用組合（主要／次要）各一個虛構生日（核心比對找出來的，都是 10:00 出生）
const COMBOS = [
  [1940, 1, 20, '女'], [1940, 3, 5, '女'], [1940, 6, 15, '女'], [1940, 9, 9, '女'], [1940, 11, 25, '女'],
  [1941, 1, 20, '男'], [1941, 9, 9, '男'], [1941, 11, 25, '男'], [1944, 11, 25, '女'], [1945, 12, 10, '男'],
  [1947, 9, 9, '男'], [1947, 11, 25, '男'], [1948, 3, 5, '女'], [1949, 9, 9, '男'], [1950, 9, 9, '女'],
  [1955, 1, 20, '男'], [1955, 9, 9, '男'], [1960, 11, 25, '女'], [1965, 9, 9, '男'], [1969, 11, 25, '男'],
];
// 測試自己算那一年不放的方位（不借用程式裡的那一份，才測得到程式算錯）；「中央」「房子中央」都是中宮
const norm = (d) => (d === '中' || d === '房子中央' ? '中央' : d);
function badOf(fs) {
  const at = (n) => fs.stars.find((s) => s.star === n).dir;
  return new Set([at(5), at(2), fs.taisui.dir, fs.taisui.breaker].map(norm));
}

test('20 種喜用 × 2026–2045 年（1/20 和 3/1）：改放的方位都沒碰上五黃、二黑、太歲、歲破，挑的順序對，財星那一行不叫人擺在煞位', () => {
  const seen = new Set();
  const count = { primary: 0, secondary: 0, partial: 0, wealth: 0, desk: 0, quiet1: 0, quiet2: 0 };
  for (const [y, m, d, gender] of COMBOS) {
    const date = { y, m, d };
    // 喜用只看出生的盤，每個人排一次盤就好，日子只換開運佈置的
    const bazi = buildBazi(inputOf(date, { h: 10, mi: 0 }), { gender, today: { y: 2026, m: 12, d: 19 } });
    for (let year = 2026; year <= 2045; year += 1) {
      for (const today of [{ y: year, m: 1, d: 20 }, { y: year, m: 3, d: 1 }]) {
        const r = buildFengshui({ bazi, birth: date, gender, today });
        const tag = `${y}-${m}-${d}＠${year}-${today.m}-${today.d}`;
        seen.add(`${r.ys.primary}/${r.ys.secondary}`);
        const spots = [[r.spot, r.flying]];
        if (r.next) spots.push([r.next.spot, r.next.flying]);
        for (const [spot, fs] of spots) {
          const bad = badOf(fs);
          const isBad = (dir) => bad.has(norm(dir));
          const pri = r.items.primary.direction.split('、');
          const sec = r.items.secondary.direction.split('、');
          const wealth = [9, 8].map((n) => fs.stars.find((s) => s.star === n).dir);
          assert.deepEqual(spot.clash.map((c) => c.dir), pri.filter(isBad), tag);
          if (!spot.clash.length) {
            assert.equal(spot.by, null, tag);
            continue;
          }
          const want = pri.some((x) => !isBad(x)) ? 'primary' : sec.some((x) => !isBad(x)) ? 'secondary' : wealth.some((x) => !isBad(x)) ? 'wealth' : 'desk';
          assert.equal(spot.by, want, tag);
          if (spot.to) for (const x of spot.to.split('、')) assert.ok(!isBad(x), `${tag} 改放到有煞的「${x}」`);
          count[spot.by] += 1;
          if (spot.by === 'secondary' && spot.skipped.length) count.partial += 1;
        }
        const line = wealthLine(r);
        const bad = badOf(r.flying);
        const quiet = [9, 8].map((n) => r.flying.stars.find((s) => s.star === n).dir).filter((x) => bad.has(norm(x)));
        const putAt = (line.match(/擺在「([^」]+)」/) || [])[1];
        if (quiet.length === 1) {
          count.quiet1 += 1;
          assert.ok(putAt && !bad.has(norm(putAt)), `${tag} ${line}`);
        } else if (quiet.length === 2) {
          count.quiet2 += 1;
          assert.match(line, /保持明亮乾淨就好（.*不擺東西）。$/, tag);
        } else {
          assert.match(line, /，擺[^，]+。$/, `${tag} ${line}`);
        }
      }
    }
  }
  assert.equal(seen.size, 20, '20 種喜用組合都走到');
  // 每一種挑法都要有人走到，不然上面的檢查沒測到那一段
  for (const [k, n] of Object.entries(count)) assert.ok(n > 0, `${k} 沒有人走到`);
});
