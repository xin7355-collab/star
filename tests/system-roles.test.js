// 哪一種問題主要看哪幾家（js/core/system-roles.js，V2 的 CROSS-SYSTEM-ENGINE.md 第 3 節）：
// 表要涵蓋引擎真的用到的每一家——新增系統、換名字忘了改表，畫面會漏標主要、參考，也不會照主要的排前面。
// 人物都是虛構的，日期固定，離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, systemRole, rolesLine } from '../js/core/system-roles.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildZiwei, flowYearRange } from '../js/core/ziwei.js';
import { computeMaya } from '../js/core/maya.js';
import { buildReading } from '../js/core/reading.js';
import { synthesize, traitConsensus, yearView } from '../js/core/synthesis.js';
import { analyzePeriod, ziweiDay } from '../js/core/cross-analysis.js';
import { TAGS } from '../js/core/reading-texts.js';

const TZ = 'Asia/Taipei';
const TODAY = { y: 2026, m: 12, d: 18 };
function person(y, m, d, time, gender) {
  const I = { date: { y, m, d }, time, tz: TZ, place: { lat: 25.04, lon: 121.5 }, fold: null };
  const natal = buildNatal(I);
  return { I, gender, bazi: buildBazi(I, { gender, today: TODAY }), natal: natal.ok ? natal : null };
}
const readingOf = (p, more = {}) => buildReading({
  natal: p.natal, bazi: p.bazi, ziwei: p.I.time ? buildZiwei(p.I, { gender: p.gender, at: TODAY }) : null, birth: p.I.date, maya: computeMaya(p.I.date),
  today: TODAY, gender: p.gender, ...more,
});
function cross(p, type) {
  const on = ziweiDay(type, TODAY);
  const ziwei = p.I.time ? { chart: buildZiwei(p.I, { gender: p.gender, flows: { from: on, to: on } }), yearRange: flowYearRange(on) } : null;
  return analyzePeriod({ type, date: TODAY, birth: p.I.date, gender: p.gender, hasTime: !!p.I.time, timeGuess: false, bazi: p.bazi, ziwei, natal: p.natal, tz: TZ });
}
const WANG = person(1990, 8, 15, { h: 6, mi: 20 }, '男');
const NOTIME = person(1988, 3, 3, null, '男');

test('表的寫法：每種問題都有主要看的，同一家不會又是主要又是參考', () => {
  for (const [q, { main, aid }] of Object.entries(ROLES)) {
    assert.ok(main.length >= 2, `${q}：只有一家主要就沒有對照`);
    assert.equal(new Set([...main, ...aid]).size, main.length + aid.length, q);
  }
  assert.equal(rolesLine('year'), '主要看八字、紫微，其他系統當參考。');
  assert.equal(rolesLine('day'), '主要看八字、占星，其他系統當參考。');
});

test('交叉分析的每一家都對得到表：能看的一定標了主要或參考，這段期間沒有看法的、大環境不標；缺資料不能算的照樣標（才看得出少的是主要的）', () => {
  for (const [name, p] of [['王小明', WANG], ['沒有出生時間', NOTIME]]) for (const type of ['day', 'month', 'year']) {
    const r = cross(p, type);
    for (const s of r.systems) {
      const at = `${name} ${type} ${s.name}`;
      if (!s.personal) assert.equal(s.role, null, at);
      else if (s.available) assert.ok(s.role === 'main' || s.role === 'aid', `${at}：表裡沒有`);
      for (const v of s.views) assert.equal(v.role, s.role, at);
    }
    const role = (id) => r.systems.find((s) => s.id === id).role;
    assert.deepEqual([role('bazi'), role('ziwei'), role('transit')], type === 'day' ? ['main', 'aid', 'main'] : ['main', 'main', 'aid']);
    if (type === 'month') assert.deepEqual([role('numerology'), role('maya')], [null, null], '沒有逐月的看法');
  }
});

test('綜合解讀的每一家都對得到表：個性、今年、這十年；表裡寫的也都真的有在用', () => {
  const seen = { natal: new Set(), year: new Set(), decade: new Set() };
  for (const p of [WANG, NOTIME]) {
    const r = readingOf(p, { bloodType: 'O' });
    for (const x of r.said) seen.natal.add(x.system);
    for (const x of r.signals.year) seen.year.add(x.system);
    for (const x of r.signals.decade) seen.decade.add(x.system);
  }
  for (const [q, names] of Object.entries(seen)) assert.deepEqual([...names].sort(), [...ROLES[q].main, ...ROLES[q].aid].sort(), q);
});

test('今年照主要看的那幾家給答案，叮嚀也照它：占星列在八字前面也一樣', () => {
  const v = yearView([{ system: '占星', tone: 'good', text: '' }, { system: '八字', tone: 'bad', text: '' }]);
  assert.equal(v.word, '偏守：八字看要守');
  assert.equal(v.overall, 'bad');
});

test('最明顯的特質：主要看的系統有說的排前面，參考的系統票再多也排後面；只剩參考的系統同斷時照樣列', () => {
  const said = (system, ...tags) => ({ system, source: `${system}：測試`, tags });
  const list = [said('生命靈數', 'steady'), said('瑪雅', 'steady'), said('血型', 'steady'), said('八字', 'lead'), said('占星', 'lead')];
  assert.deepEqual(traitConsensus(list).accepted.map((e) => [e.tag, e.weight]), [['lead', 2], ['steady', 2.5]]);
  // 主要的都有說：照強弱排，和以前一樣
  assert.deepEqual(traitConsensus([...list, said('紫微', 'steady')]).accepted.map((e) => e.tag), ['steady', 'lead']);
  assert.deepEqual(traitConsensus(list.slice(0, 3)).accepted.map((e) => e.tag), ['steady']);
});

test('真實的盤：排第一的特質一定有主要看的系統這樣說（只要有任何一項特質做得到）', () => {
  const backed = (e) => e.systems.some((s) => ROLES.natal.main.includes(s));
  const order = Object.keys(TAGS);
  let moved = 0;
  for (let y = 1950; y <= 2005; y += 5) for (const [m, d] of [[2, 3], [5, 3], [5, 17], [11, 17]]) {
    const p = person(y, m, d, { h: (m * 2 + d) % 24, mi: 10 }, (y + m + d) % 2 ? '男' : '女');
    const reading = readingOf(p);
    const { accepted } = traitConsensus(reading.said);
    if (accepted.some(backed)) assert.ok(backed(accepted[0]), `${y}/${m}/${d}：${accepted[0].label}（${accepted[0].systems.join('、')}）`);
    // 個性區那一句「好幾個系統都說你…」同一個排法：第一項和老師說的最明顯的特質一樣有主要看的系統
    if (accepted.some(backed)) assert.ok(reading.traits[0].count >= 2 && backed(reading.traits[0]), `${y}/${m}/${d} 個性區：${reading.traits[0].label}`);
    const byVotes = [...accepted].sort((a, b) => b.weight - a.weight || order.indexOf(a.tag) - order.indexOf(b.tag));
    if (!backed(byVotes[0]) && accepted.some(backed)) moved += 1;
    assert.equal(synthesize(reading, { name: '王小明', year: 2026, birthYear: y }).core[0], accepted[0] && accepted[0].tag);
  }
  // 只照強弱排時，1955/11/17、1950/5/17 這兩位的第一項是「生命靈數、瑪雅」說的
  assert.ok(moved >= 2, `要有真的因此換位置的例子，這條測試才測得到東西（現在 ${moved} 位）`);
});
