// 動畫小工具（js/ui/motion.js）裡不碰畫面的部分：等畫面閒下來再開始、分數環兩個半圓的角度。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whenQuiet, ringAngles } from '../js/ui/motion.js';

// 假的畫面更新：frame(t) 模擬瀏覽器在 t 毫秒畫一格
function fakeFrames() {
  const queue = [];
  let clock = 0;
  return {
    raf: (cb) => queue.push(cb),
    now: () => clock,
    frame(t) {
      clock = t;
      queue.splice(0).forEach((cb) => cb(t));
    },
    get pending() {
      return queue.length;
    },
  };
}

test('whenQuiet：連續兩格都準時（34 毫秒內）才開始；中間卡住就重新數', () => {
  const f = fakeFrames();
  let ran = 0;
  whenQuiet(() => {
    ran += 1;
  }, { raf: f.raf, now: f.now });
  f.frame(16); // 第一格：沒有上一格可以比
  f.frame(32); // 準時 1 格
  f.frame(300); // 卡住 268 毫秒（換頁在排盤）→ 重新數
  f.frame(316); // 準時 1 格
  assert.equal(ran, 0, '卡住之後只準時 1 格，還不能開始');
  f.frame(332); // 準時 2 格
  assert.equal(ran, 1);
  f.frame(348);
  assert.equal(ran, 1, '只執行一次');
  assert.equal(f.pending, 0, '開始以後不再排下一格');
});

test('whenQuiet：手機一直很忙也會在 maxWait 後開始，不會永遠不動', () => {
  const f = fakeFrames();
  let ran = 0;
  whenQuiet(() => {
    ran += 1;
  }, { raf: f.raf, now: f.now, maxWait: 1500 });
  for (let t = 100; t < 1500; t += 100) f.frame(t); // 每格都隔 100 毫秒
  assert.equal(ran, 0);
  f.frame(1500);
  assert.equal(ran, 1);
});

test('分數環角度：0 分兩半都藏起來、50 分右半滿、100 分全滿；超出範圍或不是數字就夾在 0–100', () => {
  const close = (got, want) => {
    assert.ok(Math.abs(got.r - want.r) < 1e-9 && Math.abs(got.l - want.l) < 1e-9, `${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
  };
  close(ringAngles(0), { r: -135, l: 45 });
  close(ringAngles(25), { r: -45, l: 45 }); // 右半圓轉到 3 點鐘方向
  close(ringAngles(50), { r: 45, l: 45 });
  close(ringAngles(75), { r: 45, l: 135 }); // 左半圓開始露出來
  close(ringAngles(100), { r: 45, l: 225 });
  close(ringAngles(150), ringAngles(100));
  close(ringAngles(-5), ringAngles(0));
  close(ringAngles('abc'), ringAngles(0));
});
