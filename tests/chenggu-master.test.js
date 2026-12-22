// 稱骨老師卡（V2 第 5 輪 5C，L5）：這副骨頭怎麼走、三段人生各怎麼做、現在該做什麼。
// 只換講法、不改判斷：每一段是苦是順照 chenggu.js 的 STAGES。離線可跑；年紀都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, formatWeight, patternOf } from '../js/core/chenggu.js';
import { chengguMaster } from '../js/core/chenggu-master.js';
import { SCHOOLS, CITES, basisText } from '../js/core/sources.js';
import { lintMaster } from './helpers/copy-lint.js';

const YEAR = 2026;
const TOTALS = Object.keys(STAGES).map(Number);
// 6、21、36、58、81 歲，和沒有出生年
const BIRTHS = [2020, 2005, 1990, 1968, 1945, null];
const card = (total, birthYear) => chengguMaster({ total, weight: formatWeight(total), poem: '不須勞碌過平生，獨自成家福不輕。', birthYear, year: YEAR });

test('稱骨老師卡：52 種骨重 × 六種年紀都過口吻與用語檢查；大人的總評每種骨重各一句', () => {
  assert.equal(TOTALS.length, 52);
  const bad = [];
  for (const birthYear of BIRTHS) {
    const said = new Set();
    for (const total of TOTALS) {
      const m = card(total, birthYear);
      for (const x of lintMaster(m, { birthYear, year: YEAR })) bad.push(`${formatWeight(total)} ${birthYear}：${x}`);
      said.add(m.verdict);
    }
    // 看孩子照整首歌訣的走勢講（7 種），不用大人的那 52 句
    assert.equal(said.size, birthYear === 2020 ? 7 : 52, String(birthYear));
  }
  assert.deepEqual(bad.slice(0, 8), []);
});

test('稱骨老師卡：三段是苦是順照歌訣，不另外下判斷；現在走到哪一段、走到哪一年照出生年', () => {
  const TONE = { 苦: '辛苦', 平: '平穩', 順: '順利' };
  for (const total of TOTALS) {
    const { stages } = patternOf(total);
    const m = card(total, 1990);
    const three = m.points.filter((p) => p.top);
    assert.equal(three.length, 3);
    three.forEach((p, i) => {
      assert.match(p.because, new RegExp(`這一段歸在「${TONE[stages[i]]}」`));
      assert.equal(p.tone, stages[i] === '順' ? 'good' : 'info');
    });
    // 36 歲：第二段正在走，2040 滿 50 歲；別段不寫年份
    assert.match(three[1].because, /走到 2040（50 歲）。$/);
    assert.doesNotMatch(three[0].because + three[2].because, /走到 \d/);
  }
  assert.deepEqual(BIRTHS.map((y) => card(38, y).now), ['三十歲以前', '三十歲以前', '三、四十歲', '五十歲以後', '五十歲以後', '三、四十歲']);
  assert.match(card(38, 2005).points[0].because, /走到 2035（30 歲）/);
});

test('稱骨老師卡：骨頭輕的人講清楚歌訣是哪個年代寫的；看孩子不引用整首詩、不講賺錢；沒有歌訣的骨重回傳 null', () => {
  for (const total of [21, 25, 30]) assert.ok(card(total, 1990).points.some((p) => p.claim === '骨頭輕，不等於日子難過'), String(total));
  assert.ok(!card(31, 1990).points.some((p) => /骨頭輕/.test(p.claim)));
  for (const total of TOTALS) {
    const m = card(total, 2020);
    const seen = [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.so])].join('');
    assert.doesNotMatch(seen, /中年|晚年|退休|賺|工作|事業|合夥/, formatWeight(total));
    assert.doesNotMatch(m.points.map((p) => p.because).join(''), /不須勞碌/, formatWeight(total));
  }
  assert.equal(card(20, 1990), null);
  assert.equal(card(73, 1990), null);
});

test('稱骨老師卡：流派、出處查得到；限制寫明同一個時辰出生的人都一樣', () => {
  const { basis } = card(42, 1990);
  for (const k of basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), k);
  for (const k of basis.cites) assert.ok(Object.hasOwn(CITES, k), k);
  const b = basisText(basis);
  assert.match(b.limits[0], /同一個時辰出生的人都一樣/);
  assert.match(b.cites[0], /古籍出處待考證/);
  // 稱骨不跟排盤設定走：選 0 點換日的人看到的也是同一句（V2 X6）
  assert.deepEqual([basisText(basis, { sect: 1 }).dates, basisText(basis, { sect: 2 }).dates], [['稱骨・立春換年、23 點後出生算當天'], ['稱骨・立春換年、23 點後出生算當天']]);
});
