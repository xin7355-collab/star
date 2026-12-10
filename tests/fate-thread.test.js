// 配對的「紅線牽星」與「星宿圖」的幾何（js/core/fate-thread.js）：量「看起來對不對、字讀不讀得到」的條件。
// 兩人圖：分數環（固定 92px 的 HTML）在任何卡片寬度都在圖裡、不壓到名字；紅線從星牽進環裡，露在外面的那段不跑出圖、不穿過名字；
// 背景小星不落在環、光暈、紅線、命星上。星宿圖：星排在軌道上、名字不出圖、不互相疊、不被連線穿過。
import test from 'node:test';
import assert from 'node:assert/strict';
import { FATE, SKY, sagOf, threadPath, sparklePath, fateLayout, signLabel, textWidth, fitText, constellation } from '../js/core/fate-thread.js';

// 卡片內容寬：320 寬的手機 254px、375 寬 309、390 寬 324；圖最寬 340
const WIDTHS = [254, 309, 324, 340];
// 名字欄：寬 31%。名字列在圖的上方（HTML），至少佔圖頂端 FATE.nameBand 那一帶、圖用負的上邊距疊回去；
// 名字換行時這一列長高、把圖往下推。所以在圖的座標裡，兩欄的名字永遠在 y < FATE.nameBand
const NAME_COL = 0.31;
// 名字 14px＋星座 12px 兩行（行高 1.3）約 34px
const NAME_PX = 34;
const SCORES = Array.from({ length: 11 }, (_, i) => i * 10);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('紅線鬆緊：分數越高垂得越少（100 分只垂最小值、0 分最深），超出 0～100 或不是數字都夾回來', () => {
  const sags = SCORES.map(sagOf);
  for (let i = 1; i < sags.length; i += 1) assert.ok(sags[i] < sags[i - 1], `${SCORES[i]} 分要比 ${SCORES[i - 1]} 分拉得緊`);
  assert.equal(sagOf(100), FATE.sag.min);
  assert.equal(sagOf(0), FATE.sag.max);
  assert.equal(sagOf(130), FATE.sag.min);
  assert.equal(sagOf(-20), FATE.sag.max);
  assert.equal(sagOf('not a number'), FATE.sag.max);
  assert.equal(sagOf('85'), sagOf(85), '字串的分數照樣算');
});

test('一條線：從起點牽到終點，中點剛好比兩端連線的中點低 sag；path 的起點、終點和 at(0)、at(1) 一致', () => {
  const a = { x: 46.5, y: 60 };
  const b = { x: 150, y: 100 };
  for (const sag of [0, 3, 17.5, 30]) {
    const t = threadPath(a, b, sag);
    assert.deepEqual(t.at(0), a);
    assert.deepEqual(t.at(1), b);
    const mid = t.at(0.5);
    assert.ok(Math.abs(mid.x - (a.x + b.x) / 2) < 1e-9);
    assert.ok(Math.abs(mid.y - ((a.y + b.y) / 2 + sag)) < 1e-9, `垂 ${sag}：中點 y ${mid.y}`);
    const m = t.d.match(/^M([\d.]+) ([\d.]+)Q([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)$/);
    assert.ok(m, `看不懂的 path：${t.d}`);
    assert.deepEqual([Number(m[1]), Number(m[2]), Number(m[5]), Number(m[6])], [a.x, a.y, b.x, b.y]);
  }
});

test('星芒：從正上方開始、四段弧、閉合；所有點都在半徑 r 的框裡', () => {
  const d = sparklePath(40, 50, 9);
  assert.match(d, /^M40 41(Q[\d.]+ [\d.]+ [\d.]+ [\d.]+){4}Z$/);
  const nums = d.match(/[\d.]+/g).map(Number);
  for (let i = 0; i < nums.length; i += 2) {
    assert.ok(Math.abs(nums[i] - 40) <= 9 && Math.abs(nums[i + 1] - 50) <= 9, `(${nums[i]}, ${nums[i + 1]}) 超出星芒的框`);
  }
});

test('兩人圖：任何卡片寬度，分數環都整個在圖裡、不壓到上面兩角的名字；命星在名字欄正中、和名字之間留空', () => {
  const L = fateLayout(70);
  const near = (a, b) => Math.abs(a - b) < 1e-3;
  assert.ok(near(L.stars[0].x / L.w, FATE.starX), '左邊的星在左邊名字欄的正中');
  assert.ok(near(1 - L.stars[1].x / L.w, FATE.starX), '右邊的星在右邊名字欄的正中');
  assert.ok(near(FATE.starX * 2, NAME_COL), '名字欄的寬和星的位置要一起改');
  for (const px of WIDTHS) {
    const k = px / L.w; // 一個單位幾 px
    const ring = FATE.ringPx / 2 / k; // 環的半徑（圖上的單位）
    assert.ok(L.knot.y + ring <= L.h, `${px}px：環的底 ${(L.knot.y + ring).toFixed(1)} 超出圖的底 ${L.h}`);
    assert.ok(L.knot.y - ring >= 0, `${px}px：環的頂超出圖`);
    assert.ok(L.knot.x - ring >= L.w * NAME_COL, `${px}px：環的左邊壓到左邊的名字欄`);
    assert.ok(L.knot.x + ring <= L.w * (1 - NAME_COL), `${px}px：環的右邊壓到右邊的名字欄`);
    assert.ok(FATE.nameBand * k >= NAME_PX, `${px}px：名字帶只有 ${(FATE.nameBand * k).toFixed(1)}px，放不下名字、星座兩行（${NAME_PX}px），名字短也會把圖往下推`);
    for (const st of L.stars) assert.ok((st.y - 9 - FATE.nameBand) * k >= 8, `${px}px：星芒頂端離名字底只有 ${((st.y - 9 - FATE.nameBand) * k).toFixed(1)}px`);
  }
});

test('兩人圖：紅線從命星牽到結的中心；露在環外的那段，每個分數、每種寬度都在圖裡、在名字下面，而且看得到一段', () => {
  for (const score of SCORES) {
    const L = fateLayout(score);
    for (const [i, t] of L.threads.entries()) {
      assert.deepEqual(t.at(0), L.stars[i], '線從命星出發');
      assert.deepEqual(t.at(1), L.knot, '線牽到結的中心（被環蓋住）');
      for (const px of WIDTHS) {
        const k = px / L.w;
        const ring = FATE.ringPx / 2 / k;
        let shown = 0;
        let prev = t.at(0);
        for (let s = 1; s <= 200; s += 1) {
          const p = t.at(s / 200);
          if (dist(p, L.knot) > ring) {
            shown += dist(p, prev) * k;
            assert.ok(p.x >= 0 && p.x <= L.w && p.y >= 0 && p.y <= L.h, `${score} 分、${px}px：線跑出圖 (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`);
            assert.ok(p.y >= FATE.nameBand, `${score} 分、${px}px：線穿過名字`);
          }
          prev = p;
        }
        assert.ok(shown >= 30, `${score} 分、${px}px：露在環外的線只有 ${shown.toFixed(1)}px，看不出是一條線`);
      }
    }
  }
});

test('兩人圖：背景小星都在圖裡，不落在名字、命星、結的光暈、任何分數的紅線上', () => {
  const L = fateLayout(50);
  assert.ok(L.dust.length >= 8);
  for (const d of L.dust) {
    const at = `(${d.x}, ${d.y})`;
    assert.ok(d.x - d.r >= 0 && d.x + d.r <= L.w && d.y - d.r >= 0 && d.y + d.r <= L.h, `${at} 超出圖`);
    const inName = (d.x < L.w * NAME_COL || d.x > L.w * (1 - NAME_COL)) && d.y - d.r < FATE.nameBand + 4;
    assert.ok(!inName, `${at} 落在名字上`);
    assert.ok(dist(d, L.knot) >= L.halo + d.r, `${at} 落在結的光暈裡`);
    for (const st of L.stars) assert.ok(dist(d, st) >= L.starR + 4, `${at} 太靠近命星`);
    for (const score of SCORES) {
      for (const t of fateLayout(score).threads) {
        for (let s = 0; s <= 100; s += 1) assert.ok(dist(t.at(s / 100), d) >= 6, `${at} 在 ${score} 分的紅線上`);
      }
    }
  }
});

test('命星下面的星座：一個就寫全名，出生時間不確定有兩個可能就「A或B」；沒有就空白', () => {
  assert.equal(signLabel([1]), '金牛座');
  assert.equal(signLabel(1), '金牛座');
  assert.equal(signLabel([1, 2]), '金牛或雙子');
  assert.equal(signLabel([]), '');
  assert.equal(signLabel([12]), '');
  assert.equal(signLabel(null), '');
});

test('字寬與截短：中文一個字一個字寬、英文 0.6；放得下就原樣，放不下截短補「…」而且截完放得下', () => {
  assert.equal(textWidth('測試甲', 12), 36);
  assert.equal(textWidth('Ann', 10), 18);
  assert.equal(fitText('測試甲', 36, 12), '測試甲');
  const long = 'Alexandria Montgomery';
  const cut = fitText(long, 60, 12);
  assert.ok(cut.endsWith('…') && cut.length < long.length);
  assert.ok(textWidth(cut, 12) <= 60, `截完還有 ${textWidth(cut, 12)}px`);
  assert.equal(fitText('一二三四五六七八', 30, 12), '一…', '再窄也至少留一個字');
});

// 星宿圖的字框：基線往上 10、往下 3（12px 字）
function labelBox(st, font) {
  const tw = textWidth(st.label.text, font);
  const x0 = st.label.anchor === 'start' ? st.label.x : st.label.anchor === 'end' ? st.label.x - tw : st.label.x - tw / 2;
  return { l: x0, r: x0 + tw, t: st.label.y - 10, b: st.label.y + 3 };
}
const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
function segHitsBox(e, b) {
  for (let s = 0; s <= 60; s += 1) {
    const x = e.x1 + ((e.x2 - e.x1) * s) / 60;
    const y = e.y1 + ((e.y2 - e.y1) * s) / 60;
    if (x > b.l && x < b.r && y > b.t && y < b.b) return true;
  }
  return false;
}
const NAME_SETS = [
  ['測試甲', '測試乙', '測試丙', '測試丁', '測試戊'],
  ['我', 'B', 'C', 'D', 'E'],
  ['Alexandria Montgomery', '王大明的好朋友小美', 'Christopher', '阿嬤', 'Bartholomew Jones'],
];

test('星宿圖：三到五人排在軌道上（從正上方開始順時針）；連線兩兩一條、順序同 scoreGroup、兩頭縮進星點外、越合越粗', () => {
  for (const n of [3, 4, 5]) {
    const names = NAME_SETS[0].slice(0, n);
    const scores = Array.from({ length: (n * (n - 1)) / 2 }, (_, k) => [100, 33, 73, 55, 88, 40, 62, 90, 20, 70][k]);
    const C = constellation(names, scores);
    assert.equal(C.stars.length, n);
    for (const st of C.stars) assert.ok(Math.abs(dist(st, { x: C.cx, y: C.cy }) - C.r) < 0.15, '星在軌道上');
    assert.equal(C.stars[0].x, C.cx, '第一位在正上方');
    assert.ok(C.stars[0].y < C.cy);
    assert.ok(C.stars[1].x > C.cx, '順時針：第二位在右邊');
    assert.equal(C.edges.length, scores.length);
    let k = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const e = C.edges[k];
        assert.deepEqual([e.i, e.j, e.score], [i, j, scores[k]], '順序和 scoreGroup 的 pairs 一樣');
        assert.ok(Math.abs(dist({ x: e.x1, y: e.y1 }, C.stars[i]) - (C.dot + 3)) < 0.2, '線頭縮進星點外');
        assert.ok(Math.abs(dist({ x: e.x2, y: e.y2 }, C.stars[j]) - (C.dot + 3)) < 0.2, '線尾縮進星點外');
        k += 1;
      }
    }
    const byScore = [...C.edges].sort((a, b) => a.score - b.score);
    for (let q = 1; q < byScore.length; q += 1) assert.ok(byScore[q].width >= byScore[q - 1].width, '越合的線越粗');
  }
  const clamped = constellation(['A', 'B', 'C'], [140, -5, 'x']);
  assert.deepEqual(clamped.edges.map((e) => e.score), [100, 0, 0], '分數夾在 0～100');
});

test('星宿圖：名字（含 20 字英文名、長中文名）都在圖裡、彼此不疊、不壓到星，也不被任何連線穿過；軌道圈也在圖裡', () => {
  for (const set of NAME_SETS) {
    for (const n of [3, 4, 5]) {
      const C = constellation(set.slice(0, n), Array(10).fill(60));
      assert.ok(C.h >= C.cy + C.r, `${n} 人：軌道圈的底超出圖`);
      const boxes = C.stars.map((st) => labelBox(st, C.font));
      for (const [i, b] of boxes.entries()) {
        const who = `${n} 人「${C.stars[i].label.text}」`;
        assert.ok(b.l >= 0 && b.r <= C.w, `${who}：左右超出圖（${b.l.toFixed(1)}～${b.r.toFixed(1)}）`);
        assert.ok(b.t >= 0 && b.b <= C.h, `${who}：上下超出圖`);
        for (const st of C.stars) {
          const nearX = Math.max(b.l, Math.min(st.x, b.r));
          const nearY = Math.max(b.t, Math.min(st.y, b.b));
          assert.ok(Math.hypot(st.x - nearX, st.y - nearY) >= C.dot + 1, `${who}：壓到星`);
        }
        for (const [j, o] of boxes.entries()) if (j !== i) assert.ok(!overlap(b, o), `${who}：和「${C.stars[j].label.text}」疊在一起`);
        for (const e of C.edges) assert.ok(!segHitsBox(e, b), `${who}：被 ${e.i}–${e.j} 的連線穿過`);
      }
    }
  }
});
