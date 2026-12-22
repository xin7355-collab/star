// 時辰不確定的老師卡（V2 第 5 輪 5C，L5）：沒有出生時間時哪些照樣看得準、哪些先別看、去哪裡查；有時間的人講離換時辰幾分鐘、記錯會差什麼。
// 只講 hours.js 排出來的結果，不另外猜時辰。離線可跑；生日都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourCandidates, summarizeHours, knownSlot, nearSlots, marginOf, HOUR_SLOTS, HOUR_WINDOWS } from '../js/core/hours.js';
import { guessHours } from '../js/core/hour-guess.js';
import { hoursMaster } from '../js/core/hours-master.js';
import { yearMutagenTable } from '../js/core/ziwei.js';
import { solarToLunar } from '../js/core/calendar.js';
import { baziClock } from '../js/core/bazi.js';
import { LUCKY_COLORS } from '../js/core/daily.js';
import { lifeAt } from '../js/core/age.js';
import { SCHOOLS, CITES, basisText } from '../js/core/sources.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const TAIPEI = { lat: 25.04, lon: 121.51 };
const BIRTHS = [[1990, 8, 15, '男'], [1963, 3, 9, '女'], [1945, 2, 2, '女'], [2018, 6, 21, '男'], [1983, 5, 20, '']];
const inputOf = ([y, m, d], time = null) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: null, fold: null });
const candsOf = (b) => hourCandidates(inputOf(b), { gender: b[3], sect: 1, place: TAIPEI, today: TODAY });
const CANDS = new Map(BIRTHS.map((b) => [b, candsOf(b)]));
const slotOf = (id) => HOUR_SLOTS.find((s) => s.id === id);
const said = (m) => [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.so])].join('');

/** 沒有出生時間：win 是家人記得的時段、events 是人生大事、guess 是採用的推測時辰 */
function unknown(b, { win = '', events = [], guess = null } = {}) {
  const cands = CANDS.get(b);
  const w = HOUR_WINDOWS.find((x) => x.id === win);
  const table = b[3] ? yearMutagenTable({}) : null;
  const g = guessHours({ cands, events, table, lunarBirthYear: solarToLunar(inputOf(b).date).year, birthYear: b[0], todayYear: 2026, slots: w.slots, runs: 40 });
  return hoursMaster({ life: lifeAt(b[0], 2026), cands: cands.filter((c) => w.slots.includes(c.id)), s: summarizeHours(cands, w.slots), narrowed: !!win, guess, g, canGuess: 2026 - b[0] >= 12 });
}
function known(b, time, solarTime = 'standard') {
  const input = { ...inputOf(b, time), place: TAIPEI };
  const cands = CANDS.get(b);
  const id = knownSlot(input, { solarTime });
  const near = nearSlots(id);
  const { clock } = baziClock(input, { solarTime });
  return hoursMaster({ life: lifeAt(b[0], 2026), known: slotOf(id), clock, margin: marginOf(clock), near: summarizeHours(cands, near), nearCands: cands.filter((c) => near.includes(c.id)) });
}

test('時辰老師卡：沒有時間、家人記得時段、採用推測、已經填了時間，五個虛構生日都過口吻與用語檢查', () => {
  const bad = [];
  const check = (b, what, m) => { for (const x of lintMaster(m, { birthYear: b[0], year: 2026 })) bad.push(`${b.slice(0, 3).join('/')} ${what}：${x}`); };
  for (const b of BIRTHS) {
    const events = b[0] < 2000 ? [{ type: 'marry', year: b[0] + 28 }, { type: 'child', year: b[0] + 31 }, { type: 'job', year: b[0] + 35 }] : [];
    for (const w of HOUR_WINDOWS) {
      check(b, w.label, unknown(b, { win: w.id }));
      check(b, `${w.label}＋大事`, unknown(b, { win: w.id, events }));
    }
    check(b, '推測', unknown(b, { guess: { name: '寅', by: '個性（測驗）、人生大事' } }));
    for (let h = 0; h < 24; h += 1) for (const mi of [0, 8, 35]) check(b, `${h}:${mi}`, known(b, { h, mi }));
  }
  assert.deepEqual(bad.slice(0, 8), []);
});

test('時辰老師卡：「紫微先不要看」的理由寫得出是紫微的哪幾樣；沒填性別的人排不出紫微，就不提紫微（V2 6H）', () => {
  const hard = (m) => m.points.find((p) => /先不要看$|差一個時辰就是另一張盤$/.test(p.claim));
  const [ming, , ama, , noGender] = BIRTHS;
  assert.deepEqual([hard(unknown(ming)).claim, hard(unknown(noGender)).claim], ['紫微、晚年和孩子，先不要看', '晚年和孩子，先不要看']);
  assert.match(hard(unknown(ming)).because, /紫微的命宮主星、身宮、五行局、骨重都跟著時辰變。$/);
  assert.doesNotMatch(hard(unknown(noGender)).because, /紫微|命宮/);
  // 隔壁時辰的命宮主星碰巧一樣：改講身宮（每個時辰一定不同）
  assert.match(hard(known(ama, { h: 0, mi: 0 })).because, /^紫微身宮：/);
  assert.match(hard(known(ming, { h: 6, mi: 20 })).because, /^紫微命宮主星：/);
  assert.equal(hard(known(noGender, { h: 9, mi: 0 })).claim, '晚年和孩子，差一個時辰就是另一張盤');
});

test('時辰老師卡（沒有時間）：日柱 13 個時辰都一樣才說個性看得準；幸運色照最需要的五行有幾個時辰相同；記得時段、採用推測，總評跟著換', () => {
  for (const b of BIRTHS) {
    const cands = CANDS.get(b);
    const m = unknown(b);
    // 23 點換日：晚子時的日柱是隔天，要講清楚
    assert.equal(m.points[0].claim, '不是半夜十一點後生的，個性就看得準');
    const count = new Map();
    for (const c of cands) { const el = c.bazi.ys[0]; count.set(el, (count.get(el) || 0) + 1); }
    const [el, n] = [...count].sort((x, y) => y[1] - x[1])[0];
    const color = m.points.find((p) => /幸運色/.test(p.claim));
    assert.equal(color.claim, n === 13 ? `幸運色看得準：${LUCKY_COLORS[el].name}` : n / 13 >= 0.7 ? `幸運色先用${LUCKY_COLORS[el].name}` : '幸運色先不急著換');
  }
  const ME = BIRTHS[0];
  // 上午：日柱都一樣了
  assert.equal(unknown(ME, { win: 'morning' }).points[0].claim, '個性和每年的運，照樣看得準');
  assert.match(said(unknown(ME, { win: 'morning' })), /範圍縮到 2 個時辰了/);
  // 只剩一個時辰（中午）：等於知道時間，不再叫人去推測
  const noon = unknown(ME, { win: 'noon' });
  assert.equal(noon.points[0].claim, '時段只剩午時');
  assert.equal(noon.points[0].so, '家人記得清楚的話，到「我的」把時間填成 12 點。');
  assert.doesNotMatch(said(noon), /推一個時辰|先不要看/);
  const guess = unknown(ME, { guess: { name: '寅', by: '人生大事' } });
  assert.match(guess.verdict, /^先照寅時打草稿/);
  assert.match(guess.points[0].because, /不是查證過的出生時間/);
});

test('時辰老師卡（沒有時間）：去哪裡查照年紀——大人問戶政、孩子翻出生證明、長輩翻合八字的紅紙；孩子不叫他做測驗推時辰；線索和亂猜差不多時不說哪個時辰最像', () => {
  const find = (b) => { const p = unknown(b).points.find((x) => /查得到|出生證明上|寫在紅紙/.test(x.claim)); return [p.claim, p.so, p.top]; };
  assert.deepEqual(find(BIRTHS[0]), ['真正的時間查得到', '打電話問當初辦出生登記的戶政，申請出生證明影本。', true]);
  assert.deepEqual(find(BIRTHS[3]), ['出生證明上就有時間', '翻出來照著填，整張命盤就能看。', true]);
  assert.deepEqual(find(BIRTHS[2]), ['老一輩的時辰，寫在紅紙上', '翻合八字的紅紙、以前算命的命書，也問問兄姊。', true]);
  assert.doesNotMatch(said(unknown(BIRTHS[3])), /測驗|推測時辰|晚年和孩子/);
  assert.match(said(unknown(BIRTHS[0])), /做個性測驗/);
  // 三種線索強度：沒給、和亂猜差不多、有參考價值
  const g = (level) => ({ used: ['events'], best: { name: '辰' }, personality: null, life: { meter: { level, text: '把資料打亂重算 300 次，有 30% 一樣像。' } } });
  const card = (level) => hoursMaster({ life: 'work', cands: CANDS.get(BIRTHS[0]), s: summarizeHours(CANDS.get(BIRTHS[0])), narrowed: false, guess: null, g: g(level), canGuess: true });
  assert.match(said(card('none')), /線索還推不出是哪個時辰/);
  assert.doesNotMatch(said(card('none')), /辰時最像/);
  assert.match(said(card('strong')), /真要先排一張，辰時最像/);
});

test('時辰老師卡（填了時間）：離換時辰幾分鐘照排盤用的時間；不到 15 分鐘先叫人核對；半夜提醒日期；整點問是不是約略的', () => {
  const ME = BIRTHS[0];
  assert.deepEqual([[6, 20], [7, 0], [6, 52], [23, 40], [0, 10], [12, 0]].map(([h, mi]) => marginOf({ h, mi })), [40, 0, 8, 40, 50, 60]);
  assert.equal(known(ME, { h: 6, mi: 20 }).points[0].claim, '離換時辰還有 40 分鐘');
  assert.equal(known(ME, { h: 6, mi: 20 }).verdict, '時間填得穩，整張命盤都能放心看。');
  const edge = known(ME, { h: 6, mi: 52 });
  assert.deepEqual([edge.points[0].claim, edge.points[0].tone], ['離換時辰只有 8 分鐘', 'bad']);
  assert.match(edge.verdict, /卡在兩個時辰中間/);
  assert.equal(known(ME, { h: 7, mi: 0 }).points[0].claim, '剛好在換時辰的那一分鐘');
  assert.match(said(known(ME, { h: 0, mi: 20 })), /半夜出生的，日期也要核對/);
  // 亥時的下一個是晚子時：23 點換日，日柱就不同
  assert.match(said(known(ME, { h: 22, mi: 0 })), /差一個時辰，日子就換了一天/);
  assert.match(said(known(ME, { h: 6, mi: 0 })), /填的是整點/);
  assert.doesNotMatch(said(known(ME, { h: 6, mi: 20 })), /填的是整點/);
  // 日光節約時間那幾年出生：排盤用的時間和填的不同，原因要寫得出來，不然看起來像算錯
  const cands = CANDS.get(ME);
  const adjusted = hoursMaster({ life: 'old', known: slotOf('mao'), clock: { h: 5, mi: 20 }, adjust: '那天是日光節約時間，鐘面減 1 小時', margin: 20, near: summarizeHours(cands, nearSlots('mao')), nearCands: cands.slice(2, 5) });
  assert.match(adjusted.points[0].because, /排盤用的時間是 05:20（那天是日光節約時間，鐘面減 1 小時）/);
  // 頭尾兩個時辰只比得到一邊
  assert.deepEqual([nearSlots('zi0'), nearSlots('mao'), nearSlots('zi1')], [['zi0', 'chou'], ['yin', 'mao', 'chen'], ['hai', 'zi1']]);
});

test('時辰老師卡：流派、出處查得到；限制寫明沒有替你猜是幾點生的', () => {
  const { basis } = unknown(BIRTHS[0]);
  for (const k of basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), k);
  for (const k of basis.cites) assert.ok(Object.hasOwn(CITES, k), k);
  assert.match(basisText(basis).limits[0], /沒有替你猜是幾點生的/);
  // 晚上十一點以後那一格，八字照設定、稱骨固定算當天，兩邊不同要講清楚（V2 X6）
  assert.deepEqual(basisText(basis).dates, ['八字・立春換年、23 點後出生算隔天（排盤設定可改）', '稱骨・立春換年、23 點後出生算當天']);
});
