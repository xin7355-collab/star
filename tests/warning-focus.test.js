// 「今年要注意」：一年的預警歸納成生活領域，直接講要注意什麼、怎麼做，每一項附依據
// （2026-12-08 使用者要「說詞確定一點，例如今年開車要注意」）。同一天再改：「開車與出門安全」改名
// 「意外與出門安全」並寫出處（古書講的是突發的意外，開車是現代套用），碰到太歲先講太歲。生日都是虛構的。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRaw } from '../js/ui/birthform.js';
import { buildBazi, liunian } from '../js/core/bazi.js';
import { yearWarnings } from '../js/core/warnings.js';
import { buildLifeline } from '../js/core/lifeline.js';
import { focusAreas, focusLine, taisuiOf, FOCUS, FOCUS_ORDER } from '../js/core/warning-focus.js';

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

test('屬鼠碰丙午年：先講沖太歲，再講最要注意意外與出門安全（依據災煞），其次是身體健康、家人與住所；丁未年只剩害太歲', () => {
  assert.equal(RAT.zodiac.name, '鼠');
  const { ln, ws } = yearOf(RAT, 2026);
  const a = focusAreas(ws);
  assert.deepEqual(a.map((x) => x.topic), ['travel', 'health', 'family', 'change']);
  assert.deepEqual(a[0].basis, ['流年逢災煞']);
  for (const t of ['沖太歲', '流年逢災煞']) assert.ok(a[1].basis.includes(t), `身體健康的依據要有${t}`);
  assert.deepEqual([a[0].label, a[0].advice], [FOCUS.travel.label, FOCUS.travel.advice]);
  assert.deepEqual(taisuiOf(ws), ['沖太歲']);
  // 開頭講過沖太歲，依據就不再重複列
  assert.equal(focusLine(a, ln.ganzhi, { taisui: taisuiOf(ws) }), '今年（丙午年）沖太歲，最要注意意外與出門安全，其次是身體健康、家人與住所（依據：流年逢災煞、天剋地沖（年支））。');
  // 沒給太歲（舊的叫法）：照舊把太歲列在依據裡，不會漏講
  assert.equal(focusLine(a, ln.ganzhi), '今年（丙午年）最要注意意外與出門安全，其次是身體健康、家人與住所（依據：流年逢災煞、天剋地沖（年支）、沖太歲）。');
  const next = yearOf(RAT, 2027);
  assert.deepEqual(taisuiOf(next.ws), ['害太歲']);
  // 依據只有太歲、開頭已經講了：不留空的「（依據：）」
  assert.equal(focusLine(focusAreas(next.ws), next.ln.ganzhi, { taisui: taisuiOf(next.ws) }), '今年（丁未年）害太歲，最要注意生活變動。');
  assert.equal(focusLine(focusAreas(next.ws), next.ln.ganzhi), '今年（丁未年）最要注意生活變動（依據：害太歲）。');
});

test('出處只寫在意外與出門安全：古書講的是突發的意外、受傷，開車是現代套用；名稱不再寫開車', () => {
  assert.equal(FOCUS.travel.label, '意外與出門安全');
  assert.doesNotMatch(FOCUS.travel.label, /開車|交通/);
  for (const k of ['災煞', '白虎煞', '突發的意外', '羊刃', '受傷', '古書沒有特指交通', '現代生活的套用']) assert.ok(FOCUS.travel.note.includes(k), `出處要寫到「${k}」`);
  assert.doesNotMatch(FOCUS.travel.note, BANNED);
  assert.deepEqual(Object.keys(FOCUS).filter((k) => FOCUS[k].note), ['travel']);
  const a = focusAreas(yearOf(RAT, 2026).ws);
  assert.equal(a[0].note, FOCUS.travel.note);
  assert.ok(a.slice(1).every((x) => x.note === null), '其他領域沒有出處欄');
});

test('一年碰到兩個太歲（沖又刑、刑又害、值又刑）：開頭照預警的先後全列、不重複，依據裡不再出現', () => {
  assert.deepEqual(taisuiOf(undefined), []);
  assert.deepEqual(taisuiOf([{ category: 'taisui', title: '沖太歲' }, { category: 'branch', title: '沖日支' }, { category: 'taisui', title: '刑太歲' }, { category: 'taisui', title: '沖太歲' }]), ['沖太歲', '刑太歲']);
  const tiger = baziOf(1974, 5, 1, '10:00'); // 甲寅年、屬虎：2028 戊申年寅申沖又相刑，2037 丁巳年寅巳相刑又相害
  assert.equal(tiger.zodiac.name, '虎');
  const y28 = yearOf(tiger, 2028);
  assert.deepEqual(taisuiOf(y28.ws), ['沖太歲', '刑太歲']);
  assert.equal(focusLine(focusAreas(y28.ws), y28.ln.ganzhi, { taisui: taisuiOf(y28.ws) }), '今年（戊申年）沖太歲、刑太歲，最要注意身體健康，其次是家人與住所、感情與伴侶（依據：沖日支）。');
  // 刑、害太歲只對到生活變動，排不進前三：沒有開頭的話，這一年的太歲整句都沒提
  const y37 = yearOf(baziOf(1998, 5, 1, '10:00'), 2037);
  const a37 = focusAreas(y37.ws);
  assert.deepEqual(taisuiOf(y37.ws), ['刑太歲', '害太歲']);
  assert.doesNotMatch(focusLine(a37, y37.ln.ganzhi), /太歲/);
  assert.match(focusLine(a37, y37.ln.ganzhi, { taisui: taisuiOf(y37.ws) }), /^今年（丁巳年）刑太歲、害太歲，最要注意身體健康/);
  // 午年生碰午年：值太歲又自刑
  assert.deepEqual(taisuiOf(yearOf(baziOf(1990, 8, 15, '10:00'), 2026).ws), ['值太歲', '刑太歲']);
});

test('依據最多列 3 筆、其餘寫「等」；排序照安全優先，和預警的先後無關', () => {
  const b = baziOf(1996, 3, 10, '10:00'); // 丙子年、丙午日：2026 伏吟日柱、逢羊刃、逢災煞、沖太歲
  const { ln, ws } = yearOf(b, 2026);
  const a = focusAreas(ws);
  assert.deepEqual(a.map((x) => x.topic), ['travel', 'health', 'family', 'love', 'change']);
  assert.deepEqual(a[0].basis, ['流年逢羊刃', '流年逢災煞']);
  assert.deepEqual(focusAreas([...ws].reverse()).map((x) => x.topic), a.map((x) => x.topic));
  const line = focusLine(a, ln.ganzhi);
  assert.match(line, /^今年（丙午年）最要注意意外與出門安全，其次是身體健康、家人與住所（依據：/);
  assert.ok(line.endsWith('等）。'), line);
  assert.equal(line.match(/依據：(.*)等）。$/)[1].split('、').length, 3);
  // 拿掉開頭講過的沖太歲後剛好剩 3 筆：全列、不寫「等」
  assert.equal(focusLine(a, ln.ganzhi, { taisui: taisuiOf(ws) }), '今年（丙午年）沖太歲，最要注意意外與出門安全，其次是身體健康、家人與住所（依據：流年逢羊刃、流年逢災煞、伏吟（日支））。');
});

test('刑、害、破和各種合不列：只碰到日支相害、時支半合的那一年沒有要注意的，回 null 不硬講；同一柱換成沖就要列', () => {
  const horse = baziOf(1990, 8, 15, '06:20'); // 庚午年、壬子日
  const { ln, ws } = yearOf(horse, 2027);
  assert.deepEqual(ws.map((w) => w.trigger.type).sort(), ['半合', '相害'].sort());
  assert.deepEqual(taisuiOf(ws), []);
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
  let withTaisui = 0;
  for (let i = 0; i < 60; i += 1) {
    const b = baziOf(1950 + i, 1 + (i % 12), 1 + ((i * 7) % 28), i % 5 ? `${String((i * 5) % 24).padStart(2, '0')}:30` : null);
    assert.ok(b.ok, `第 ${i} 個生日排不出八字`);
    for (const ln of liunian(b, Array.from({ length: 12 }, (_, k) => 2026 + k))) {
      const ws = yearWarnings(b, ln);
      const a = focusAreas(ws);
      const ts = taisuiOf(ws);
      // 太歲都會對到生活變動：碰到太歲的那一年一定有要注意的領域，開頭的太歲不會因為回 null 被吞掉
      if (ts.length) assert.ok(a.some((x) => x.topic === 'change'), `${ln.year} 有${ts.join('、')}卻沒有生活變動`);
      for (const x of a) {
        assert.ok(FOCUS_ORDER.includes(x.topic), x.topic);
        assert.ok(x.label && x.advice && x.basis.length, `${ln.year} ${x.topic}`);
        assert.equal(new Set(x.basis).size, x.basis.length, '依據不重複');
      }
      const order = a.map((x) => FOCUS_ORDER.indexOf(x.topic));
      assert.deepEqual(order, [...order].sort((p, q) => p - q));
      const line = focusLine(a, ln.ganzhi, { taisui: ts });
      if (!line) continue;
      lines += 1;
      if (ts.length) withTaisui += 1;
      assert.ok(line.startsWith(`今年（${ln.ganzhi}年）${ts.length ? `${ts.join('、')}，` : ''}最要注意${a[0].label}`), line);
      const why = (line.match(/（依據：(.*)）。$/) || [])[1] || '';
      for (const t of ts) assert.ok(!why.includes(t), `開頭講過的${t}不再列進依據：${line}`);
      assert.doesNotMatch(line, /（依據：）/);
      assert.doesNotMatch(line, BANNED);
      assert.doesNotMatch(line, /undefined|null|NaN/);
    }
  }
  assert.ok(lines > 300, `只檢查到 ${lines} 句`);
  assert.ok(withTaisui > 150, `碰到太歲的只有 ${withTaisui} 句`);
});

test('人生時間軸每一年都帶這份歸納，和那一年的預警算出來的一樣（今日頁也用 yearWarnings → focusAreas）', () => {
  const L = buildLifeline({ bazi: RAT, natal: null, birth: { y: 1972, m: 3, d: 1 }, today: TODAY, gender: '男' });
  assert.equal(L.years[0].year, 2026);
  // 2026-12-17 起時間軸照每一年的年紀講：1972 年生的人 2032 年滿 60 歲，那年起名稱和做法用長輩的講法
  // （哪些領域、依據不變）；之前的年份和以前一字不差
  assert.deepEqual(L.years.map((y) => y.life), L.years.map((y) => (y.year - 1972 >= 60 ? 'old' : 'work')));
  for (const y of L.years) assert.deepEqual(y.focus, focusAreas(y.warnings, 'year', y.life), String(y.year));
  for (const y of L.years.filter((x) => x.life === 'work')) assert.deepEqual(y.focus, focusAreas(y.warnings), String(y.year));
  for (const y of L.years) assert.deepEqual(y.taisui, taisuiOf(y.warnings), `${y.year} 的太歲`);
  assert.equal(L.years[0].focus[0].label, '意外與出門安全');
  assert.deepEqual(L.years.slice(0, 4).map((y) => y.taisui), [['沖太歲'], ['害太歲'], [], ['破太歲']]);
  // 沒有八字（只有星座）的人：沒有預警，也就沒有要注意的領域和太歲
  const none = buildLifeline({ bazi: null, natal: null, birth: { y: 1972, m: 3, d: 1 }, today: TODAY });
  assert.ok(none.years.every((y) => Array.isArray(y.focus) && y.focus.length === 0));
  assert.ok(none.years.every((y) => Array.isArray(y.taisui) && y.taisui.length === 0));
});
