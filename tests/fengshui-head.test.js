// 開運佈置第一屏的結論（一句放哪裡、幾件事各一行）：和同一頁的完整重點、煞位、羅盤講同一件事。
// 2026-12-23 收短：以前第一屏只看得到八條重點的第一條，結論要自己從八條裡拼；結論另外寫一份文字，最怕兩邊講的不一樣
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi } from '../js/core/bazi.js';
import { buildFengshui, badDirs, ELEMENT_ITEMS } from '../js/core/fengshui.js';

const make = (y, m, d, gender, today, h = 10) => {
  const birth = { y, m, d };
  const input = { date: birth, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  return buildFengshui({ bazi: buildBazi(input, { gender, today }), birth, gender, today });
};
const row = (r, tag) => (r.head.rows.find((x) => x.tag === tag) || {}).text || '';
const quoted = (t) => [...t.matchAll(/「([^」]+)」/g)].map((x) => x[1].split('、'));
const TODAY = { y: 2026, m: 12, d: 23 };

test('王小明（虛構）：一句放哪裡、四件事各一行；小寶（虛構）的財星不在同一邊，多一行招財', () => {
  const ming = make(1990, 8, 15, '男', TODAY, 6);
  assert.equal(ming.head.lead, '今年開運的東西放在屋子的「東、東南」。');
  assert.deepEqual(ming.head.rows, [
    { tag: '擺什麼', text: '紫水晶、紅邊竹蕉，或紅色、紫色、橘色的東西。' },
    { tag: '別動工', text: '「南、北」今年不要動土、裝修；這個月「東」也先不要。' },
    { tag: '坐哪裡', text: '書桌、座位面向「東南」。' },
    { tag: '睡哪裡', text: '床頭和座位不要放在屋子的「西南、東北」。' },
  ]);
  const bao = make(2020, 5, 5, '男', TODAY);
  assert.equal(bao.head.lead, '今年開運的東西放在屋子的「西」。');
  assert.equal(row(bao, '招財'), '今年財星在「東南、東」：保持明亮乾淨，也可以放。');
});

test('隔年 1 月（立春前）：立春前後各放哪裡、別動哪裡都講，不寫「今年」', () => {
  const r = make(1990, 8, 15, '男', { y: 2027, m: 1, d: 20 }, 6);
  assert.equal(r.head.lead, '立春（2/4）前，開運的東西先放在屋子的「東、東南」；立春起換到「南」。');
  assert.equal(row(r, '招財'), '立春（2/4）前財星在「東南、東」，立春起換到「房子中央、東南」：保持明亮乾淨，也可以放。');
  assert.equal(row(r, '別動工'), '「南、北」立春（2/4）前不要動土、裝修，立春起換成「北、西南、東北」；這個月「東南」也先不要。');
  assert.doesNotMatch(JSON.stringify(r.head), /今年/);
});

test('沒填性別：不寫面向哪一邊，說去哪裡補；八字排不出來：只講每個人都一樣的財星，兩顆都碰上煞的年份只講通則', () => {
  const noSex = make(1990, 8, 15, null, TODAY, 6);
  assert.deepEqual(noSex.head.rows.map((x) => x.tag), ['擺什麼', '別動工', '坐哪裡']);
  assert.match(row(noSex, '坐哪裡'), /到「我的」補上性別/);
  const none = (today) => buildFengshui({ bazi: null, birth: { y: 1990, m: 8, d: 15 }, gender: '男', today }).head;
  assert.equal(none(TODAY).lead, '今年財星在「東南、東」：保持明亮乾淨。');
  assert.ok(!none(TODAY).rows.some((x) => x.tag === '招財'), '上面那一句已經講了');
  assert.equal(none({ y: 2032, m: 3, d: 1 }).lead, '屋子保持明亮、整齊，就是最好的佈置。');
});

test('60 位虛構的人 × 18 年（立春前後各一天）：放的地方、面向的地方都沒有煞，和提醒、完整重點講的一樣', () => {
  let n = 0;
  let wealth = 0;
  for (let i = 0; i < 60; i++) {
    const [y, m, d, g] = [1950 + i, 1 + (i * 5) % 12, 1 + (i * 7) % 28, i % 2 ? '女' : '男'];
    for (let k = 0; k < 18; k += 1 + (i % 3)) {
      for (const today of [{ y: 2026 + k, m: 1, d: 20 }, { y: 2026 + k, m: 6, d: 15 }]) {
        const r = make(y, m, d, g, today);
        const who = `${y}/${m}/${d} 看 ${today.y}/${today.m}`;
        const [now, then] = quoted(r.head.lead);
        const free = (dirs, flying) => dirs.filter((x) => badDirs(flying)[/中央/.test(x) ? '中' : x]);
        assert.deepEqual(free(now, r.flying), [], `${who}：叫人放在有煞的方位`);
        if (then) assert.deepEqual(free(then, r.next.flying), [], `${who}：立春起叫人放在有煞的方位`);
        // 提醒（擺什麼卡的橘字）說改放哪裡，第一句就要是同一個地方；沒碰上煞的那段時間放本來的有利方位
        for (const [dirs, clash] of [[now, r.clash], ...(then ? [[then, r.next.clash]] : [])]) {
          if (clash.length) assert.ok(r.placeNote.includes(`「${dirs.join('、')}」`), `${who}：第一句放「${dirs}」，提醒寫「${r.placeNote}」`);
          else assert.equal(dirs.join('、'), ELEMENT_ITEMS[r.ys.primary].direction, who);
        }
        // 別動工：五黃、太歲、歲破一個都不能漏
        const quake = quoted(row(r, '別動工'))[0];
        const f = r.flying;
        for (const x of [f.stars.find((s) => s.star === 5).dir, f.taisui.dir, f.taisui.breaker]) assert.ok(quake.includes(x === '中' ? '房子中央' : x), `${who}：別動工漏了「${x}」`);
        // 面向的方位和座位卡第一條一樣（剛好是太歲的不叫人面向）
        const face = quoted(row(r, '坐哪裡'))[0][0];
        assert.notEqual(face, f.taisui.dir, `${who}：叫人面向太歲`);
        assert.ok(r.desk[0].rule.includes(`「${face}」`), `${who}：座位卡寫「${r.desk[0].rule}」`);
        // 財星不在第一句裡才多寫一行；寫了的也不能有煞
        const w = row(r, '招財');
        if (w && !r.before) {
          wealth += 1;
          assert.deepEqual(free(quoted(w)[0], f), [], `${who}：財星那一行叫人放在有煞的方位`);
        }
        n += 1;
      }
    }
  }
  assert.ok(n > 1000 && wealth > 100, `只比了 ${n} 次、${wealth} 次有招財`);
});
