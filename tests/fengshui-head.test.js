// 開運佈置第一屏的結論（一句放哪裡、幾件事各一行）：和同一頁的完整重點、煞位、羅盤講同一件事。
// 2026-12-23 收短：以前第一屏只看得到八條重點的第一條，結論要自己從八條裡拼；結論另外寫一份文字，最怕兩邊講的不一樣
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi } from '../js/core/bazi.js';
import { buildFengshui, badDirs, baziWealthStore, ELEMENT_ITEMS, totRoom } from '../js/core/fengshui.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { totBad } from './helpers/tot.js';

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

// ── 學齡前（未滿 6 歲，2027-01-02）：以前十個月大的孩子（虛構）也叫他書桌面向哪裡、桌上放水晶、養魚招財
const PLACE = { lon: 121.5, lat: 25.04 };
const full = (date, { life = 'work', tiny = false, gender = '女', today = TODAY, h = 10 } = {}) => {
  const input = { date, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: PLACE, fold: null };
  return buildFengshui({ bazi: buildBazi(input, { gender, today }), ziwei: buildZiwei(input, { gender, at: today }), birth: date, gender, today, life, tiny });
};

test('學齡前：擺什麼講孩子的房間、多一行「安全」、床不放哪裡；不叫他坐書桌、不養魚；財庫講壓歲錢先存，不講薪水與投資', () => {
  const sprout = { y: 2026, m: 2, d: 10 };
  const r = full(sprout, { life: 'tot' });
  assert.equal(row(r, '擺什麼'), `孩子的房間用${r.room}。`);
  assert.equal(row(r, '安全'), '水晶、小擺件、植物、魚缸都放在孩子拿不到的地方。');
  assert.match(row(r, '坐哪裡'), /^孩子坐著吃飯、玩的時候面向「/);
  assert.match(row(r, '睡哪裡'), /^孩子的床不要放在屋子的「/);
  assert.equal(r.fish, null);
  assert.doesNotMatch(JSON.stringify(r.head), /書桌|座位/);
  // 沒填性別：不寫坐哪裡，床照通則講
  const noSex = full(sprout, { life: 'tot', gender: null });
  assert.equal(row(noSex, '坐哪裡'), '');
  assert.match(row(noSex, '睡哪裡'), /^床頭靠實牆、不要正對房門。/);
  // 方位的判斷和大人同一份：只換講法
  assert.equal(r.head.lead, full(sprout).head.lead);
  assert.equal(row(r, '別動工'), row(full(sprout), '別動工'));
  // 財庫三種情況（沒有、有、沖開）和沖動的年份，紫微田宅宮的祿、忌、空劫
  const seen = new Set();
  for (let i = 0; i < 70; i += 1) {
    const t = new Date(Date.UTC(2021, 0, 3 + i * 29));
    const f = full({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, { life: 'tot', gender: i % 2 ? '男' : '女', h: (i * 5) % 24 });
    for (const line of [...f.store.bazi.lines, ...f.store.ziwei.lines]) {
      assert.equal(totBad(line), null, line);
      assert.doesNotMatch(line, /薪水|投資|置產|周轉/, line);
      for (const k of ['沒有財庫', '還沒被沖開', '已經被沖開', '會沖動財庫', '有化忌', '錢容易被意外花掉']) if (line.includes(k)) seen.add(k);
    }
  }
  assert.equal(seen.size, 6, [...seen].join('、'));
  // 大人照舊
  assert.match(baziWealthStore(buildBazi({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 0 }, tz: 'Asia/Taipei', place: PLACE, fold: null }, { gender: '男', today: TODAY }), 2026).lines.at(-1), /投資置產的機會/);
});

test('大人的名單上有未滿 6 歲的孩子：第一張卡多一行「安全」，其他一字不差；沒有就不寫', () => {
  const ming = { y: 1990, m: 8, d: 15 };
  const [plain, tiny] = [full(ming, { gender: '男' }), full(ming, { gender: '男', tiny: true })];
  assert.equal(row(plain, '安全'), '');
  assert.equal(row(tiny, '安全'), '家裡有小小孩的話，水晶、小擺件、植物、魚缸都放在孩子拿不到的地方。');
  assert.deepEqual(tiny.head.rows.filter((x) => x.tag !== '安全'), plain.head.rows);
  assert.ok(plain.fish && tiny.fish, '養魚的位置照舊');
});

test('學齡前的房間用什麼：五行各一份，都是不用看月齡的東西（沒有寢具、布偶、植物、水晶）', () => {
  const rooms = [...'木火土金水'].map(totRoom);
  assert.equal(new Set(rooms).size, 5);
  for (const t of rooms) {
    assert.equal(totBad(t), null, t);
    assert.doesNotMatch(t, /水晶|植物|盆栽|魚缸|擺件/, t);
  }
});
