// 「今年要注意」：一年的預警歸納成生活領域，直接講要注意什麼、怎麼做，每一項附依據
// （2026-12-08 使用者要「說詞確定一點，例如今年開車要注意」）。生日都是虛構的。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRaw } from '../js/ui/birthform.js';
import { buildBazi, liunian } from '../js/core/bazi.js';
import { yearWarnings } from '../js/core/warnings.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { focusAreas, focusLine, FOCUS, FOCUS_ORDER } from '../js/core/warning-focus.js';

const TODAY = { y: 2026, m: 12, d: 8 };
const raw = (y, m, d, time = '10:00') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: !!time, time: time || null, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
const inputOf = (y, m, d, time) => readRaw(raw(y, m, d, time)).value;
const baziOf = (y, m, d, time) => buildBazi(inputOf(y, m, d, time), { gender: '男', sect: 1, solarTime: 'standard', today: TODAY });
const yearOf = (b, year) => {
  const [ln] = liunian(b, [year]);
  return { ln, ws: yearWarnings(b, ln) };
};
// 壬子年、屬鼠：2026 丙午年沖太歲，年柱壬子對丙午是天剋地沖，午又是子年的災煞
const RAT = baziOf(1972, 3, 1, '10:00');
const BANNED = /一定|必有|必定|必然|注定|血光|車禍|車關|開刀|橫死|喪命|機率|%/;

test('屬鼠碰丙午年：最要注意開車與出門安全（依據災煞），其次是身體健康、家人與住所；丁未年只剩害太歲的生活變動', () => {
  assert.equal(RAT.zodiac.name, '鼠');
  const { ln, ws } = yearOf(RAT, 2026);
  const a = focusAreas(ws);
  assert.deepEqual(a.map((x) => x.topic), ['travel', 'health', 'family', 'change']);
  assert.deepEqual(a[0].basis, ['流年逢災煞']);
  for (const t of ['沖太歲', '流年逢災煞']) assert.ok(a[1].basis.includes(t), `身體健康的依據要有${t}`);
  assert.deepEqual([a[0].label, a[0].advice], [FOCUS.travel.label, FOCUS.travel.advice]);
  assert.equal(focusLine(a, ln.ganzhi), '今年（丙午年）最要注意開車與出門安全，其次是身體健康、家人與住所（依據：流年逢災煞、天剋地沖（年支）、沖太歲）。');
  const next = yearOf(RAT, 2027);
  assert.equal(focusLine(focusAreas(next.ws), next.ln.ganzhi), '今年（丁未年）最要注意生活變動（依據：害太歲）。');
});

test('依據最多列 3 筆、其餘寫「等」；排序照安全優先，和預警的先後無關', () => {
  const b = baziOf(1996, 3, 10, '10:00'); // 丙子年、丙午日：2026 伏吟日柱、逢羊刃、逢災煞、沖太歲
  const { ln, ws } = yearOf(b, 2026);
  const a = focusAreas(ws);
  assert.deepEqual(a.map((x) => x.topic), ['travel', 'health', 'family', 'love', 'change']);
  assert.deepEqual(a[0].basis, ['流年逢羊刃', '流年逢災煞']);
  assert.deepEqual(focusAreas([...ws].reverse()).map((x) => x.topic), a.map((x) => x.topic));
  const line = focusLine(a, ln.ganzhi);
  assert.match(line, /^今年（丙午年）最要注意開車與出門安全，其次是身體健康、家人與住所（依據：/);
  assert.ok(line.endsWith('等）。'), line);
  assert.equal(line.match(/依據：(.*)等）。$/)[1].split('、').length, 3);
});

test('刑、害、破和各種合不列：只碰到日支相害、時支半合的那一年沒有要注意的，回 null 不硬講；同一柱換成沖就要列', () => {
  const horse = baziOf(1990, 8, 15, '06:20'); // 庚午年、壬子日
  const { ln, ws } = yearOf(horse, 2027);
  assert.deepEqual(ws.map((w) => w.trigger.type).sort(), ['半合', '相害'].sort());
  assert.deepEqual(focusAreas(ws), []);
  assert.equal(focusLine(focusAreas(ws), ln.ganzhi), null);
  assert.deepEqual(focusAreas(undefined), []);
  assert.equal(focusLine([], '丙午'), null);
  const hai = ws.find((w) => w.trigger.type === '相害');
  const chong = { ...hai, title: '沖日支', trigger: { ...hai.trigger, type: '六沖' } };
  assert.deepEqual(focusAreas([chong]).map((x) => x.topic), ['health', 'love']);
});

test('60 個虛構生日 × 12 年：每一項都有標籤、做法、依據，照安全優先排；文字沒有定論式的字眼或機率', () => {
  assert.deepEqual(Object.keys(FOCUS).sort(), [...FOCUS_ORDER].sort());
  assert.doesNotMatch(JSON.stringify(FOCUS), BANNED);
  let lines = 0;
  for (let i = 0; i < 60; i += 1) {
    const b = baziOf(1950 + i, 1 + (i % 12), 1 + ((i * 7) % 28), i % 5 ? `${String((i * 5) % 24).padStart(2, '0')}:30` : null);
    assert.ok(b.ok, `第 ${i} 個生日排不出八字`);
    for (const ln of liunian(b, Array.from({ length: 12 }, (_, k) => 2026 + k))) {
      const a = focusAreas(yearWarnings(b, ln));
      for (const x of a) {
        assert.ok(FOCUS_ORDER.includes(x.topic), x.topic);
        assert.ok(x.label && x.advice && x.basis.length, `${ln.year} ${x.topic}`);
        assert.equal(new Set(x.basis).size, x.basis.length, '依據不重複');
      }
      const order = a.map((x) => FOCUS_ORDER.indexOf(x.topic));
      assert.deepEqual(order, [...order].sort((p, q) => p - q));
      const line = focusLine(a, ln.ganzhi);
      if (!line) continue;
      lines += 1;
      assert.ok(line.startsWith(`今年（${ln.ganzhi}年）最要注意${a[0].label}`), line);
      assert.doesNotMatch(line, BANNED);
      assert.doesNotMatch(line, /undefined|null|NaN/);
    }
  }
  assert.ok(lines > 300, `只檢查到 ${lines} 句`);
});

test('人生時間軸每一年都帶這份歸納，和那一年的預警算出來的一樣（今日頁也用 yearWarnings → focusAreas）', () => {
  const L = buildLifeline({ bazi: RAT, natal: null, birth: { y: 1972, m: 3, d: 1 }, today: TODAY, gender: '男' });
  assert.equal(L.years[0].year, 2026);
  for (const y of L.years) assert.deepEqual(y.focus, focusAreas(y.warnings), String(y.year));
  assert.equal(L.years[0].focus[0].label, '開車與出門安全');
  // 沒有八字（只有星座）的人：沒有預警，也就沒有要注意的領域
  const none = buildLifeline({ bazi: null, natal: null, birth: { y: 1972, m: 3, d: 1 }, today: TODAY });
  assert.ok(none.years.every((y) => Array.isArray(y.focus) && y.focus.length === 0));
});
