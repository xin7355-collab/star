// 擲銅錢的軌跡（js/core/toss-path.js）：從殼口出發、停在落點、朝上的那一面正確，而且每一格都不會轉太多（看起來才順）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coinFlight, flipTurn, heightAt, FRAME_MS, MAX_FLIP_PER_FRAME, HOP, BOUNCE } from '../js/core/toss-path.js';

const angle = (k) => Number(k.transform.match(/rotateX\((-?[\d.]+)deg\)/)[1]);
const parts = (k) => {
  const m = k.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\) rotate\((-?[\d.]+)deg\) scale\(([\d.]+)\)/);
  return { x: Number(m[1]), y: Number(m[2]), rz: Number(m[3]), s: Number(m[4]) };
};
const base = { from: { x: -46, y: -150 }, spinFrom: 60, spinTo: -14 };
const DURATIONS = [600, 1000, 1250, 1600, 2400];

test('從殼口出發（看不到）、停在落點：最後一格和留在元素上的樣子完全一樣，播完不會跳一下', () => {
  for (const back of [true, false]) {
    const p = coinFlight({ ...base, back, duration: 1250 });
    const first = parts(p.fly[0]);
    assert.deepEqual([first.x, first.y, first.rz, first.s], [-46, -150, 60, 1]);
    assert.equal(p.fly[0].opacity, 0, '一開始還在殼裡');
    assert.equal(p.shadow[0].opacity, 0);
    assert.equal(p.fly.at(-1).transform, p.rest.fly);
    assert.equal(p.fly.at(-1).opacity, 1);
    assert.equal(p.shadow.at(-1).transform, p.rest.shadow);
    assert.equal(p.shadow.at(-1).opacity, p.rest.shadowOpacity);
    assert.equal(p.rest.fly, 'translate(0px, 0px) rotate(-14deg) scale(1)');
    // 最後一格和留在元素上的角度差整數圈（看起來一樣）
    assert.equal(p.rest.spin, back ? 'rotateX(180deg)' : 'rotateX(0deg)');
    assert.equal((((angle(p.spin.at(-1)) - (back ? 180 : 0)) % 360) + 360) % 360, 0);
  }
});

test('朝上的那一面：背面轉奇數個半圈、字面轉偶數個半圈；時間再短，背面也一定翻過去', () => {
  for (const d of [100, ...DURATIONS]) {
    assert.equal(flipTurn(true, d) % 360, 180, `${d} 毫秒的背面`);
    assert.equal(flipTurn(false, d) % 360, 0, `${d} 毫秒的字面`);
    // 落桌之後不再翻（只晃一點點）：落桌那一刻已經是最後的那一面
    const p = coinFlight({ ...base, back: true, duration: d });
    const land = p.spin.find((k) => Math.abs(k.offset - HOP) < 1e-9);
    assert.ok(land, '落桌那一刻要是關鍵影格');
    assert.equal(angle(land), p.turn);
  }
  assert.equal(flipTurn(true, 1250), 540, '1.25 秒：背面一圈半');
  assert.equal(flipTurn(false, 1250), 720, '1.25 秒：字面兩圈');
  assert.equal(flipTurn(false, 100), 0, '短到放不下一圈：字面不翻');
});

test(`順：翻面、落定時晃動，每一格（60Hz）都不超過 ${MAX_FLIP_PER_FRAME} 度`, () => {
  for (const back of [true, false]) {
    for (const d of DURATIONS) {
      const { spin } = coinFlight({ ...base, back, duration: d });
      let worst = 0;
      for (let i = 1; i < spin.length; i += 1) {
        const frames = ((spin[i].offset - spin[i - 1].offset) * d) / FRAME_MS;
        worst = Math.max(worst, Math.abs(angle(spin[i]) - angle(spin[i - 1])) / frames);
      }
      assert.ok(worst <= MAX_FLIP_PER_FRAME + 0.05, `${back ? '背' : '字'}面 ${d} 毫秒：一格轉了 ${worst.toFixed(1)} 度`);
    }
  }
});

test('落定時真的有晃（不是直接停住），而且越晃越小、最後停平', () => {
  const p = coinFlight({ ...base, back: false, duration: 1250 });
  const settle = p.spin.filter((k) => k.offset > BOUNCE).map((k) => angle(k) - p.turn);
  const peak = Math.max(...settle.map(Math.abs));
  assert.ok(peak >= 5, `晃的幅度 ${peak} 度太小，看起來是直接停住`);
  const half = Math.floor(settle.length / 2);
  assert.ok(Math.max(...settle.slice(half).map(Math.abs)) < peak / 2, '後半段要比前半段晃得小');
  assert.equal(settle.at(-1), 0);
});

test('高度：落桌、彈完落桌那兩刻剛好貼在桌面（關鍵影格不會被直線補成圓弧），中間飛起來看起來比較大', () => {
  assert.equal(heightAt(0), 0);
  assert.equal(heightAt(HOP), 0);
  assert.equal(heightAt(BOUNCE), 0);
  assert.equal(heightAt(1), 0);
  assert.equal(heightAt(HOP / 2), 1, '第一跳的最高點');
  assert.ok(heightAt((HOP + BOUNCE) / 2) > 0 && heightAt((HOP + BOUNCE) / 2) < 0.5, '彈一下比第一跳低很多');
  const p = coinFlight({ ...base, back: true, duration: 1250 });
  const scale = (t) => parts(p.fly.find((k) => Math.abs(k.offset - t) < 1e-9)).s;
  assert.equal(scale(HOP), 1);
  assert.equal(scale(BOUNCE), 1);
  const top = Math.max(...p.fly.map((k) => parts(k).s));
  assert.ok(top > 1.25 && top <= 1.32, `最高點放大 ${top} 倍`);
  // 影子：飛越高離越遠、越淡；落定後回到桌上
  const high = p.shadow[p.fly.findIndex((k) => parts(k).s === top)];
  assert.ok(high.opacity < p.rest.shadowOpacity * 0.6);
});

test('關鍵影格的時間從 0 到 1 一直往前（Element.animate 要求）；在桌面上越走越慢，最後停在落點', () => {
  const p = coinFlight({ ...base, back: false, duration: 1250 });
  for (const list of [p.fly, p.spin, p.shadow]) {
    assert.equal(list[0].offset, 0);
    assert.equal(list.at(-1).offset, 1);
    for (let i = 1; i < list.length; i += 1) assert.ok(list[i].offset > list[i - 1].offset, `第 ${i} 格的時間沒有往前`);
  }
  const dist = p.fly.map((k) => Math.hypot(parts(k).x, parts(k).y));
  for (let i = 1; i < dist.length; i += 1) assert.ok(dist[i] <= dist[i - 1] + 1e-9, '不會往回走');
  const speed = (a, b) => {
    const ka = p.fly.findIndex((k) => k.offset >= a);
    const kb = p.fly.findIndex((k) => k.offset >= b);
    return (dist[ka] - dist[kb]) / (p.fly[kb].offset - p.fly[ka].offset);
  };
  assert.ok(speed(0.1, 0.5) > speed(HOP, BOUNCE), '落桌後比在空中慢');
  assert.ok(speed(HOP, BOUNCE) > speed(BOUNCE, 1), '彈完再慢下來滑一點點就停');
});
