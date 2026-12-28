// 人類圖排盤（js/core/human-design.js）準不準。三種答案互相獨立：
// ① 公開的參考圖（官方 Jovian Archive 合盤 PDF 上的數字，轉錄自 natalengine、bodygraph-api 兩個 MIT 專案的測試）
// ② 另一套程式＋NASA JPL DE440 算的 220 張（tests/fixtures/human-design-de440.csv，怎麼重算見 scripts/gen-hd-reference.py）
// ③ 規則本身：輪盤、通道連成的圖、太陽往回 88 度、閏秒
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  HD_BODIES, WHEEL, CENTERS, CHANNELS, FACT_KEYS, activation, centerOf, designMoment, hdAcrossDay, hdLongitudes, hdNearby, humanDesign, structureOf, timeOf,
} from '../js/core/human-design.js';
import { localToUtc } from '../js/core/tz.js';
import { buildNatal } from '../js/core/natal.js';

const DAY = 86400000;
const cell = (a) => `${a.gate}.${a.line}`;
const arrow = (a) => `${a.side === 'left' ? 'L' : 'R'}${a.color}.${a.tone}`;
const arrowsOf = (c) => [c.arrows.digest, c.arrows.place, c.arrows.motive, c.arrows.view];
const ids = (list) => list.map((c) => c.id).join(' ');
const local = (text, tz) => {
  const [y, m, d, h, mi] = text.match(/\d+/g).map(Number);
  return localToUtc({ y, m, d, h, mi }, tz).utcMs;
};
/** 照閘門號碼做一張假盤（爻都填 1），只拿來測「從閘門推結論」 */
const fromGates = (...gates) => {
  const cells = (list) => Object.fromEntries(HD_BODIES.map(({ key }, i) => [key, { gate: list[i % list.length], line: 1, color: 1, tone: 1, lon: 0 }]));
  return structureOf(cells(gates), cells(gates));
};

test('公開參考圖：104 格、類型、人生角色、四個箭頭全部一樣', () => {
  // 欄位順序是合盤 PDF 上的：太陽 地球 月亮 北交 南交 水 金 火 木 土 天 海 冥
  const ORDER = ['Sun', 'Earth', 'Moon', 'NorthNode', 'SouthNode', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
  const CHARTS = [
    { name: 'A（夏威夷，當年是 UTC−10）', at: ['1961-08-04 19:24', 'Pacific/Honolulu'], type: 'projector', profile: '6/2', arrows: 'LLRR',
      p: '33.6 19.6 20.4 29.3 30.3 31.1 15.4 47.6 60.5 61.5 29.1 44.2 40.2', d: '2.2 1.2 38.5 59.4 55.4 2.6 21.4 56.4 41.5 60.4 4.3 44.3 59.6' },
    { name: 'B（紐約，戰時時間 UTC−4）', at: ['1942-11-20 08:30', 'America/New_York'], type: 'generator', profile: '4/6', arrows: 'LLRL',
      p: '14.4 8.4 3.5 59.1 55.1 43.3 14.5 44.6 62.5 16.5 20.3 46.4 31.6', d: '29.6 30.6 61.1 59.5 55.5 47.1 31.6 64.3 53.2 35.1 20.5 46.1 31.5' },
    { name: 'C（紐約，夏令時間）', at: ['1962-07-03 15:06', 'America/New_York'], type: 'manifestor', profile: '2/5', arrows: 'RLRL',
      p: '39.2 38.2 31.1 33.2 19.2 45.4 4.1 8.2 63.2 19.3 29.4 44.4 40.3', d: '21.5 48.5 36.4 7.4 13.4 25.3 3.4 22.1 55.2 19.3 29.3 44.6 40.3' },
    { name: 'D（芝加哥）', at: ['1954-01-29 04:30', 'America/Chicago'], type: 'generator', profile: '2/4', arrows: 'RRRL',
      p: '19.2 33.2 34.5 61.4 62.4 49.1 19.2 43.6 35.6 44.2 53.6 32.6 4.6', d: '44.4 24.4 18.4 60.2 56.2 34.1 57.6 46.4 12.4 50.6 62.3 32.4 29.1' },
  ];
  for (const r of CHARTS) {
    const c = humanDesign(local(...r.at));
    assert.equal(ORDER.map((k) => cell(c.personality[k])).join(' '), r.p, `${r.name} 人格`);
    assert.equal(ORDER.map((k) => cell(c.design[k])).join(' '), r.d, `${r.name} 設計`);
    assert.deepEqual([c.type, c.profile, arrowsOf(c).map((a) => arrow(a)[0]).join('')], [r.type, r.profile, r.arrows], r.name);
  }
  // 這套系統的創始人公開講過自己的盤：顯示者 5/1、直覺、輪迴交叉 51/57｜61/62、觀點 6 色 4 調
  const founder = humanDesign(local('1948-04-09 00:14', 'America/Toronto'));
  assert.deepEqual([founder.type, founder.profile, founder.authority, founder.cross.join(' '), arrow(founder.arrows.view)], ['manifestor', '5/1', 'spleen', '51 57 61 62', 'R6.4']);
});

const ROWS = (() => {
  const [head, ...lines] = readFileSync(new URL('./fixtures/human-design-de440.csv', import.meta.url), 'utf8').trim().split('\n').map((l) => l.split(','));
  return lines.map((l) => Object.fromEntries(head.map((k, i) => [k, l[i]])));
})();
/** 這一張和標準答案不一樣的格子 */
const wrongCells = (c, row) => ['personality', 'design'].flatMap((side) => {
  const want = row[side].split(' ');
  return HD_BODIES.flatMap(({ key, name }, i) => (cell(c[side][key]) === want[i] ? [] : [{ where: `${row.utc} ${side} ${name}`, got: c[side][key], want: want[i] }]));
});

test('對 NASA DE440：沒標交界的格子全部一樣，標了的另一邊就是答案', () => {
  const kinds = {};
  let split = 0;
  for (const row of ROWS) {
    const c = humanDesign(Date.parse(row.utc.replace('Z', ':00Z')));
    const wrong = wrongCells(c, row);
    kinds[row.kind] = (kinds[row.kind] || 0) + 1;
    for (const w of wrong) {
      assert.ok(w.got.edge, `${w.where}：排成 ${cell(w.got)}、答案是 ${w.want}，而且沒有標出壓在交界上`);
      assert.equal(cell(w.got.edge), w.want, `${w.where}：標的另一邊不是答案`);
    }
    // 難題（沒有修正表就會排錯的）一格都不能錯；壓在交界上的那一組，本來就是挑兩邊不一樣的
    if (row.kind === 'table') assert.equal(wrong.length, 0, `${row.utc} 有 ${wrong.length} 格不一樣`);
    if (row.kind === 'edge') assert.ok(wrong.length > 0, `${row.utc} 兩邊一樣了：換一個壓在交界上的時刻`);
    else if (wrong.length) split += 1;
    if (wrong.length) continue;
    const open = CENTERS.filter((x) => c.centers[x.id] === 'open').map((x) => x.id).sort().join(' ');
    assert.deepEqual([c.type, c.authority, c.profile, String(c.blocks), ids(c.channels), open], [row.type, row.authority, row.profile, row.blocks, row.channels, row.open], row.utc);
    // 四個箭頭看得更細：不一樣的都離換邊的地方 8 角秒以內
    row.arrows.split(' ').forEach((want, i) => {
      const a = arrowsOf(c)[i];
      if (arrow(a)[0] !== want[0]) assert.ok(a.near < 8, `${row.utc} 第 ${i + 1} 個箭頭朝 ${a.side}，離換邊的地方 ${a.near.toFixed(1)} 角秒`);
    });
  }
  assert.deepEqual(kinds, { random: 100, taiwan: 40, table: 60, edge: 20 });
  // 36,000 張裡有 0.4% 至少一格壓在交界上、兩邊各說各的；這 200 張裡最多 2 張
  assert.ok(split <= 2, `隨機的 200 張裡有 ${split} 張和答案不一樣`);
});

test('台灣當地時間照當年的時區換算：日治時期、日光節約都對得上 Python zoneinfo', () => {
  const rows = ROWS.filter((r) => r.taipei);
  assert.equal(rows.length, 40);
  let summer = 0;
  for (const row of rows) {
    const [y, m, d, h, mi] = row.taipei.match(/\d+/g).map(Number);
    const natal = buildNatal({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei' });
    const want = Date.parse(row.utc.replace('Z', ':00Z'));
    assert.equal(natal.utcMs, want, `台灣 ${row.taipei}`);
    if (Date.UTC(y, m - 1, d, h, mi) - want !== 8 * 3600000) summer += 1;
  }
  assert.ok(summer >= 12, `要有夠多不是 UTC+8 的時刻（現在 ${summer} 個），不然時區寫死 +8 也會過`);
});

test('輪盤、中心、通道：64 個閘門各出現一次，起點在水瓶座 2 度', () => {
  assert.equal(new Set(WHEEL).size, 64);
  assert.equal(CENTERS.flatMap((c) => c.gates).length, 64);
  assert.equal(new Set(CENTERS.flatMap((c) => c.gates)).size, 64);
  assert.equal(CHANNELS.length, 36);
  assert.ok(CHANNELS.every((c) => c.centers.every(Boolean) && c.centers[0] !== c.centers[1]), '每條通道接的是兩個不同的中心');
  // hdkit 把 52 放在喉嚨；它是根部的，和 9 接成薦骨到根部那一條
  assert.equal(centerOf(52), 'root');
  assert.deepEqual(activation(302), { gate: 41, line: 1, color: 1, tone: 1 });
  assert.deepEqual(activation(301.9999), { gate: 60, line: 6, color: 6, tone: 6 });
  assert.equal(cell(activation(0)), '25.2'); // 牡羊座 0 度（春分）
  assert.equal(cell(activation(302 + 5.625)), '19.1');
  assert.equal(cell(activation(-58)), cell(activation(302)));
});

test('設計時刻是太陽往回 88 度，不是 88 天', () => {
  const days = [];
  for (const month of [0, 2, 4, 6, 8, 10]) {
    const birth = Date.UTC(1990, month, 15, 3);
    const at = designMoment(birth);
    const moved = ((hdLongitudes(birth).Sun - hdLongitudes(at).Sun) % 360 + 360) % 360;
    assert.ok(Math.abs(moved - 88) < 1e-6, `${month + 1} 月：太陽走了 ${moved} 度`);
    days.push((birth - at) / DAY);
  }
  // 冬天太陽走得快、夏天走得慢：天數差到四天，固定減 88 天月亮會差 13～50 度
  assert.ok(Math.min(...days) < 87.6 && Math.max(...days) > 90, days.map((d) => d.toFixed(1)).join('、'));
});

test('月交點是真交點，地球和南交點在正對面', () => {
  const at = Date.UTC(2000, 0, 1, 12);
  const l = hdLongitudes(at);
  // 2000-01-01 12:00 的平均交點是 125.04 度，真交點是 123.95 度
  assert.ok(Math.abs(l.NorthNode - 123.95) < 0.02, `北交點 ${l.NorthNode}`);
  const across = (a, b) => Math.abs(((a - b) % 360 + 360) % 360 - 180);
  assert.ok(across(l.Sun, l.Earth) < 1e-9 && across(l.NorthNode, l.SouthNode) < 1e-9);
});

test('時刻換算用公告的閏秒，不用函式庫的預測', () => {
  // 力學時減 UTC：1972 年 42.184 秒，2017 年起 69.184 秒；函式庫自己推的 2050 年會多 24 秒
  const diff = (ms) => Math.round(timeOf(ms).tt * DAY + Date.UTC(2000, 0, 1, 12) - ms) / 1000;
  assert.equal(diff(Date.UTC(1972, 0, 2)), 42.184);
  assert.equal(diff(Date.UTC(1999, 0, 2)), 64.184);
  assert.equal(diff(Date.UTC(2016, 11, 31)), 68.184);
  assert.equal(diff(Date.UTC(2017, 0, 2)), 69.184);
  assert.equal(diff(Date.UTC(2049, 0, 1)), 69.184);
  // 1972 年以前沒有閏秒：1950 年大約 29 秒
  assert.ok(Math.abs(diff(Date.UTC(1950, 0, 1)) - 29) < 1);
});

test('修正表以外的年份照樣排得出來', () => {
  for (const year of [1870, 2090]) {
    const c = humanDesign(Date.UTC(year, 5, 1));
    assert.equal(Object.keys(c.personality).length, 13);
    assert.ok(['reflector', 'generator', 'mg', 'manifestor', 'projector'].includes(c.type));
  }
});

test('類型看通道連成的圖，不是固定幾條通道', () => {
  // 意志力 → 直覺 → 愛與方向 → 喉嚨，繞三段才接上：用固定清單會排成投射者
  const far = fromGates(26, 44, 10, 57, 7, 31);
  assert.deepEqual([far.type, far.authority, far.blocks], ['manifestor', 'spleen', 1]);
  assert.equal(fromGates(27, 50).type, 'generator');
  assert.equal(fromGates(20, 34).type, 'mg');
  // 薦骨有定義、接到喉嚨的馬達是別顆：一樣是顯示生產者
  assert.equal(fromGates(3, 60, 21, 45).type, 'mg');
  // 薦骨接到愛與方向，愛與方向再接喉嚨
  assert.equal(fromGates(2, 14, 1, 8).type, 'mg');
  assert.equal(fromGates(21, 45).type, 'manifestor');
  assert.equal(fromGates(18, 58).type, 'projector');
  assert.equal(fromGates(41, 13, 25).type, 'reflector');
});

test('做決定的方式照順序：情緒、薦骨、直覺、意志力、愛與方向、頭腦、月亮', () => {
  const by = (...gates) => fromGates(...gates).authority;
  assert.equal(by(6, 59), 'solar');
  assert.equal(by(27, 50), 'sacral');
  assert.equal(by(18, 58), 'spleen');
  assert.equal(by(25, 51), 'heart');
  assert.equal(by(1, 8), 'g');
  assert.equal(by(17, 62), 'mental');
  assert.equal(by(41, 13), 'lunar');
});

test('中心三種狀態、連成幾塊', () => {
  const c = fromGates(27, 50, 21, 45, 64);
  assert.deepEqual(c.centers, { head: 'undefined', ajna: 'open', throat: 'defined', g: 'open', heart: 'defined', solar: 'open', sacral: 'defined', spleen: 'defined', root: 'open' });
  assert.equal(c.blocks, 2);
  assert.equal(ids(c.channels), '21-45 27-50');
  assert.equal(fromGates(41, 13).blocks, 0);
});

test('時間差幾分鐘會變的結論：找得到最近的那一次，早的是負、晚的是正', () => {
  // 每 14 分鐘排一張，找人生角色換掉的地方（太陽大約 23 小時換一爻，人格、設計兩邊都會）
  const start = Date.UTC(1990, 7, 14, 0, 0);
  const step = 14 * 60000;
  let found = 0;
  for (let k = 0; k < 240 && found < 4; k += 1) {
    const [a, b] = [start + k * step, start + (k + 1) * step];
    if (humanDesign(a).profile === humanDesign(b).profile) continue;
    found += 1;
    for (const [at, sign] of [[a, 1], [b, -1]]) {
      const near = hdNearby(at);
      assert.equal(near.minutes, 15);
      const hit = near.changes.find((x) => x.fact === 'profile' && Math.sign(x.minutes) === sign);
      assert.ok(hit && Math.abs(hit.minutes) <= 14, `${new Date(at).toISOString()} 要提醒${sign > 0 ? '晚' : '早'}幾分鐘人生角色會換`);
      assert.notEqual(hit.chart.profile, humanDesign(at).profile);
      // 是第一次換的那一分鐘：再靠近一分鐘還沒換
      assert.equal(humanDesign(at + (hit.minutes - sign) * 60000).profile, humanDesign(at).profile);
      assert.ok(near.changes.every((x) => FACT_KEYS.includes(x.fact) && x.chart === humanDesign(at + x.minutes * 60000)));
      assert.ok(near.changes.every((x, i) => i === 0 || Math.abs(near.changes[i - 1].minutes) <= Math.abs(x.minutes)), '最近的排前面');
      for (const x of near.cells) assert.equal(cell(humanDesign(at + x.minutes * 60000)[x.side][x.key]), x.to);
    }
  }
  assert.equal(found, 4);
  // 推測的時辰看前後一小時：每 4 分鐘看一次就好
  const wide = hdNearby(start, 60);
  assert.ok(wide.cells.length > 0 && wide.cells.every((x) => x.minutes % 4 === 0 && Math.abs(x.minutes) <= 60));
});

test('不知道出生時間：只留一整天都一樣的，其餘寫從幾點起換成哪一種', () => {
  const natal = buildNatal({ date: { y: 1988, m: 3, d: 3 }, tz: 'Asia/Taipei' });
  const day = hdAcrossDay(natal.dayStartUtc, natal.dayEndUtc);
  for (const turns of Object.values(day.turns)) {
    assert.deepEqual([turns[0].from, turns.at(-1).to], [natal.dayStartUtc, natal.dayEndUtc]);
    // 換掉的那一刻找到一分鐘內：早一分鐘還是前一種
    for (let i = 1; i < turns.length; i += 1) {
      const read = turns === day.turns.profile ? (c) => c.profile : (c) => `${c.type}/${c.authority}`;
      assert.equal(read(humanDesign(turns[i].from)), turns[i].value);
      assert.equal(read(humanDesign(turns[i].from - 60000)), turns[i - 1].value);
    }
  }
  // 一整天都有的通道、閘門，隨便挑幾個時刻都要在；標「看時間」的中心真的會變
  const some = [0, 3, 7, 11, 16, 20, 23.7].map((h) => humanDesign(natal.dayStartUtc + h * 3600000));
  assert.ok(day.gates.length > 10);
  for (const c of some) {
    assert.ok(day.channels.every((x) => c.channels.includes(x)));
    assert.ok(day.gates.every((g) => c.gates.has(g)));
    for (const { id } of CENTERS) if (day.centers[id] !== 'depends') assert.equal(c.centers[id], day.centers[id]);
  }
  const every = Array.from({ length: 97 }, (_, i) => humanDesign(natal.dayStartUtc + ((natal.dayEndUtc - natal.dayStartUtc) * i) / 96));
  for (const { id } of CENTERS) assert.equal(new Set(every.map((c) => c.centers[id])).size > 1, day.centers[id] === 'depends', id);
});
