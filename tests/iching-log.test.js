// 解惑的起卦紀錄：參數白名單、照參數重算、備份往返、重複起卦（24 小時內同一件事）、篩選，
// 以及「規則變了就要換 RULES 版本」的指紋檢查。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RULES, DAY_MS, RECENT_MAX, REPEAT, METHODS, sanitizeCast, castOf, castFromInput, recordDetail, questionKey,
  pruneRecent, pushRecent, findRepeat, agoText, logEntries, filterLog, isSaved,
} from '../js/core/iching-log.js';
import { castByTime, castByNumbers, castByOmen, timingOf } from '../js/core/iching.js';
import { castByCoins } from '../js/core/iching-coins.js';
import { analyzeLiuyao } from '../js/core/liuyao.js';
import { interpret } from '../js/core/iching-interpret.js';
import { TOPICS } from '../js/core/jiehuo.js';
import { ZHOUYI } from '../js/core/iching-zhouyi-data.js';
import { addHistory, LIMITS } from '../js/core/records.js';
import { exportData, validateBackup } from '../js/core/backup.js';

const W = { y: 2026, m: 12, d: 6, h: 10, mi: 0 };
const NOW = Date.parse('2026-12-06T02:00:00Z');
const coinsP = { method: 'coins', when: W, topic: 'work', g: null, coins: [7, 8, 9, 8, 7, 6] };

test('參數白名單：四種起卦方式都收，型別、範圍、日期不對就整筆不收', () => {
  assert.deepEqual(sanitizeCast(coinsP), coinsP);
  assert.deepEqual(sanitizeCast({ method: 'time', when: W, topic: 'love', g: '女' }), { method: 'time', when: W, topic: 'love', g: '女' });
  // 數字欄位的字串照收、小數照起卦的算法捨去；多的欄位丟掉
  assert.deepEqual(sanitizeCast({ method: 'numbers', when: W, topic: 'money', nums: ['3', 8.7, ' 5 '], evil: 1, g: 'x' }), { method: 'numbers', when: W, topic: 'money', g: null, nums: [3, 8, 5] });
  assert.deepEqual(sanitizeCast({ method: 'omen', when: W, topic: 'work', omen: { kind: 'sound', n: '1', n2: '' } }).omen, { kind: 'sound', n: 1, n2: null });
  assert.deepEqual(sanitizeCast({ method: 'omen', when: W, topic: 'work', omen: { kind: 'person', who: 'boy', dir: 'S', posture: 'fly' } }).omen, { kind: 'person', who: 'boy', dir: 'S', posture: 'stand' });
  assert.deepEqual(sanitizeCast({ method: 'omen', when: W, topic: 'work', omen: { kind: 'count', n: 16, extra: 'x' } }).omen, { kind: 'count', n: 16 });
  const bad = [
    null, [], 'x', { ...coinsP, method: 'tarot' }, { ...coinsP, topic: 'hack' }, { ...coinsP, when: null },
    { ...coinsP, when: { ...W, m: 2, d: 30 } }, { ...coinsP, when: { ...W, h: 24 } }, { ...coinsP, when: { ...W, y: 1800 } }, { ...coinsP, when: { ...W, mi: '' } },
    { ...coinsP, coins: [7, 8, 9, 8, 7, 10] }, { ...coinsP, coins: [7, 8, 9, 8, 7] }, { ...coinsP, coins: 'x' },
    { method: 'numbers', when: W, topic: 'work', nums: [1, 2] }, { method: 'numbers', when: W, topic: 'work', nums: [0, 2, 3] }, { method: 'numbers', when: W, topic: 'work', nums: [1, 2, 10000] },
    { method: 'numbers', when: W, topic: 'work', nums: [1, 2, 'abc'] }, { method: 'numbers', when: W, topic: 'work', nums: [1, 2, {}] },
    { method: 'omen', when: W, topic: 'work' }, { method: 'omen', when: W, topic: 'work', omen: { kind: 'smell', n: 1 } },
    { method: 'omen', when: W, topic: 'work', omen: { kind: 'count', n: 0 } }, { method: 'omen', when: W, topic: 'work', omen: { kind: 'sound', n: 2, n2: 'abc' } },
    { method: 'omen', when: W, topic: 'work', omen: { kind: 'person', who: 'cattle', dir: 'S' } }, { method: 'omen', when: W, topic: 'work', omen: { kind: 'animal', who: 'horse', dir: 'UP' } },
  ];
  for (const b of bad) assert.equal(sanitizeCast(b), null, JSON.stringify(b));
  // 備份檔裡的 __proto__ 不會汙染物件
  const polluted = sanitizeCast(JSON.parse('{"method":"time","when":{"y":2026,"m":12,"d":6,"h":10,"mi":0},"topic":"work","__proto__":{"polluted":true}}'));
  assert.equal(polluted.polluted, undefined);
  assert.equal({}.polluted, undefined);
});

test('問誰（V2 第 1 輪 C1）：家人、人際兩類才收，值要在那一類的選項裡；舊紀錄沒有這一欄照舊重開', () => {
  const base = { method: 'time', when: W, g: '男' };
  assert.equal(sanitizeCast({ ...base, topic: 'family', whom: 'child' }).whom, 'child');
  assert.equal(sanitizeCast({ ...base, topic: 'people', whom: 'boss' }).whom, 'boss');
  // 不屬於這一類、亂填、別的類型：不收這一欄（整筆照收，用神照舊）
  for (const [topic, whom] of [['family', 'boss'], ['people', 'child'], ['family', '<img>'], ['work', 'child'], ['family', 3]]) {
    const p = sanitizeCast({ ...base, topic, whom });
    assert.ok(p, `${topic} ${whom}`);
    assert.equal('whom' in p, false, `${topic} ${whom}`);
  }
  // 舊紀錄（沒有 whom）白名單後的樣子和以前一模一樣：存過沒有、重複起卦照舊認得
  assert.deepEqual(sanitizeCast({ ...base, topic: 'family' }), { method: 'time', when: W, topic: 'family', g: '男' });
  // 同一類問的是不同人，不算同一件事（以前問子女、問長輩都沒寫問題時，第二次會被當成重問）
  const now = Date.UTC(2026, 11, 6, 2, 0);
  let list = pushRecent([], { params: sanitizeCast({ ...base, topic: 'family', whom: 'child' }), q: '' }, now - 60000);
  assert.equal(findRepeat(list, { topic: 'family', whom: 'elder', q: '' }, now), null);
  assert.equal(findRepeat(list, { topic: 'family', whom: 'child', q: '' }, now).count, 1);
  list = pushRecent([], { params: sanitizeCast({ ...base, topic: 'family' }), q: '' }, now - 60000);
  assert.equal(findRepeat(list, { topic: 'family', q: '' }, now).count, 1);
});

test('照參數重算：四種方式和直接起卦一模一樣；輸入錯誤給白話的訊息', () => {
  const same = (a, b) => assert.deepEqual([a.base.name, a.bian.name, a.moving, a.movingLines, a.basis], [b.base.name, b.bian.name, b.moving, b.movingLines, b.basis]);
  same(castOf({ method: 'time', when: W }), castByTime(W));
  same(castOf({ method: 'numbers', when: W, nums: [3, 8, 5] }), castByNumbers(3, 8, 5, W));
  same(castOf(coinsP), castByCoins([7, 8, 9, 8, 7, 6]));
  same(castOf({ method: 'omen', when: W, omen: { kind: 'count', n: 16 } }), castByOmen({ kind: 'count', n: 16 }, W));
  assert.equal(castOf({ method: 'numbers', when: W }).ok, false, '沒有數字');

  const ok = castFromInput({ method: 'numbers', when: W, topic: 'work', g: '男', nums: ['3', '8', '5'] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.params, { method: 'numbers', when: W, topic: 'work', g: '男', nums: [3, 8, 5] });
  assert.equal(ok.cast.base.name, castByNumbers(3, 8, 5, W).base.name);
  assert.deepEqual(castFromInput({ method: 'numbers', when: W, topic: 'work', nums: ['3', '', '5'] }), { ok: false, error: '請輸入三個 1～9999 的整數。' });
  assert.match(castFromInput({ method: 'omen', when: W, topic: 'work', omen: { kind: 'count', n: '' } }).error, /看到幾個/);
  // 卦起得出來、但類型對不上（舊頁面殘留的選項）：不能存成壞紀錄，請使用者重新整理
  assert.match(castFromInput({ method: 'time', when: W, topic: 'old-topic' }).error, /重新整理/);
});

test('存紀錄：只存參數、規則版本、問題；匯出、匯入備份後還能照原樣重開', () => {
  const q = '  要不要接下新的主管職？'.padEnd(300, '嗎');
  const detail = recordDetail(coinsP, q);
  assert.equal(detail.rules, RULES);
  assert.equal(detail.q.length, 200);
  assert.ok(!detail.q.startsWith(' '));
  assert.ok(new TextEncoder().encode(JSON.stringify(detail)).length < LIMITS.detailBytes, '問題寫滿也放得進紀錄的 detail 上限');
  let list = addHistory([], { type: 'jiehuo', title: '工作、事業・水火既濟→風雷益', summary: '擲銅錢・吉（六爻用神官鬼有力）。', detail });
  list = addHistory(list, { type: 'jiehuo', title: '感情、婚姻・地水師→地風升', summary: '看到聽到・小凶。' });
  const back = validateBackup(JSON.parse(JSON.stringify(exportData({ people: [], history: list, settings: {} }))));
  assert.equal(back.ok, true);
  const items = logEntries(back.value.history);
  const coinItem = items.find((x) => x.params);
  assert.deepEqual(coinItem.params, coinsP);
  assert.equal(coinItem.q, detail.q);
  assert.equal(coinItem.oldRules, false);
  assert.equal(castOf(coinItem.params).base.name, '水火既濟');
  // 沒有參數的舊紀錄：不能重開，方法、類型從摘要和標題猜
  const old = items.find((x) => !x.params);
  assert.deepEqual([old.method, old.topic, old.q, old.oldRules], ['omen', 'love', '', false]);
});

test('存過沒有：同一組參數存過才算（問題、規則版本不比）；參數不同、壞掉、別種紀錄都不算', () => {
  const list = addHistory([], { type: 'jiehuo', title: '工作、事業・水火既濟→風雷益', summary: 'x', detail: recordDetail(coinsP, '要不要換工作？') });
  assert.equal(isSaved(list, coinsP), true);
  assert.equal(isSaved(list, { ...coinsP, coins: [7, 8, 9, 8, 7, 7] }), false, '銅錢不同是另一卦');
  assert.equal(isSaved(list, { ...coinsP, when: { ...W, mi: 1 } }), false, '起卦時間不同是另一次');
  assert.equal(isSaved(list, { ...coinsP, topic: 'love' }), false, '類型不同');
  assert.equal(isSaved([{ type: 'tarot', at: '2026-12-01T00:00:00Z', detail: coinsP }], coinsP), false, '別種紀錄不算');
  assert.equal(isSaved(list, { method: 'x' }), false, '參數壞掉不算存過');
  assert.equal(isSaved([{ type: 'jiehuo', detail: { method: 'x' } }], { method: 'x' }), false, '兩邊都壞掉也不能當成同一卦');
  assert.equal(isSaved(null, coinsP), false);
});

test('備份被改壞或是舊規則：參數不合法就不能重開（紀錄本身照樣匯入）；規則版本不同要標出來', () => {
  const tampered = { type: 'jiehuo', at: '2026-12-01T00:00:00Z', title: '工作、事業・x', summary: '擲銅錢・吉', detail: { ...recordDetail(coinsP), coins: [7, 8, 9, 8, 7, 99] } };
  const older = { type: 'jiehuo', at: '2026-12-02T00:00:00Z', title: '工作、事業・x', summary: 'x', detail: { ...recordDetail(coinsP), rules: 'iching-0' } };
  const noRules = { type: 'jiehuo', at: '2026-12-03T00:00:00Z', title: '工作、事業・x', summary: 'x', detail: { ...coinsP } };
  const back = validateBackup({ app: 'star', schema: 1, people: [], history: [tampered, older, noRules, { type: 'tarot', at: '2026-12-01T00:00:00Z', title: 'x' }] });
  assert.equal(back.value.history.length, 4, '紀錄都匯入');
  const items = logEntries(back.value.history);
  assert.equal(items.length, 3, '只列解惑的紀錄');
  assert.deepEqual(items.map((x) => [Boolean(x.params), x.oldRules]), [[false, false], [true, true], [true, true]]);
  assert.equal(items[0].method, 'coins', '參數壞掉的紀錄照摘要猜方法');
  assert.deepEqual(logEntries(null), []);
  assert.deepEqual(logEntries([{ type: 'jiehuo', at: '2026-12-01T00:00:00Z' }]).map((x) => [x.method, x.topic]), [[null, null]]);
});

test('問題的指紋：空白、全形半形標點、大小寫不影響；不同的問題不同；沒寫是空字串', () => {
  const k = questionKey('要不要換工作？');
  assert.match(k, /^[0-9a-f]{8}$/);
  assert.equal(questionKey(' 要不要 換工作? '), k);
  assert.equal(questionKey('要不要換工作！！'), k);
  assert.notEqual(questionKey('要不要換房子？'), k);
  assert.equal(questionKey('Offer A or B'), questionKey('offer a or b'));
  assert.equal(questionKey(''), '');
  assert.equal(questionKey('  ？！…  '), '');
  assert.equal(questionKey(null), '');
});

test('重複起卦：24 小時內同一件事（同類型、同一個問題，都沒寫也算）會被認出來，並以第一次為準', () => {
  const H = 60 * 60 * 1000;
  let recent = [];
  recent = pushRecent(recent, { params: coinsP, q: '要不要換工作？' }, NOW - 5 * H);
  recent = pushRecent(recent, { params: { ...coinsP, coins: [7, 7, 7, 7, 7, 7] }, q: '要不要換工作' }, NOW - 2 * H);
  recent = pushRecent(recent, { params: { method: 'time', when: W, topic: 'love', g: null }, q: '' }, NOW - H);
  assert.equal(recent.length, 3);
  assert.equal(recent[0].qk, '', '只存指紋、不存問題文字');
  assert.ok(!JSON.stringify(recent).includes('換工作'));
  const r = findRepeat(recent, { topic: 'work', q: '要不要 換工作？' }, NOW);
  assert.equal(r.count, 2);
  assert.deepEqual(r.first.params.coins, [7, 8, 9, 8, 7, 6], '回傳第一次');
  assert.equal(findRepeat(recent, { topic: 'money', q: '要不要換工作？' }, NOW), null, '類型不同不算');
  assert.equal(findRepeat(recent, { topic: 'work', q: '要不要辭職？' }, NOW), null, '問題不同不算');
  assert.equal(findRepeat(recent, { topic: 'work', q: '' }, NOW), null, '這次沒寫問題、上次有寫：不算同一件事');
  assert.equal(findRepeat(recent, { topic: 'love', q: '' }, NOW).count, 1, '兩次都沒寫問題、類型相同：算');
  // 第一次滿 24 小時就不算了，剩下第二次；兩次都滿 24 小時就沒有
  assert.equal(findRepeat(recent, { topic: 'work', q: '要不要換工作' }, NOW - 5 * H + DAY_MS - 1).count, 2);
  const later = findRepeat(recent, { topic: 'work', q: '要不要換工作' }, NOW - 5 * H + DAY_MS);
  assert.deepEqual([later.count, later.first.params.coins], [1, [7, 7, 7, 7, 7, 7]]);
  assert.equal(findRepeat(recent, { topic: 'work', q: '要不要換工作' }, NOW - 2 * H + DAY_MS), null, '超過 24 小時就不算');
});

test('最近起的卦：壞掉的、未來的、超過 24 小時的丟掉，最多留 20 筆', () => {
  const good = { at: NOW - 1000, qk: 'abcdef01', params: coinsP };
  const kept = pruneRecent([good, null, 'x', { ...good, at: 'x' }, { ...good, at: NOW + 1 }, { ...good, at: NOW - DAY_MS }, { ...good, qk: 'zz' }, { ...good, qk: 3 }, { ...good, params: { method: 'x' } }, { ...good, extra: 1 }], NOW);
  assert.deepEqual(kept, [good, good]);
  assert.deepEqual(pruneRecent('x', NOW), []);
  let many = [];
  for (let i = 0; i < 30; i += 1) many = pushRecent(many, { params: coinsP, q: `問題 ${i}` }, NOW - (30 - i) * 1000);
  assert.equal(many.length, RECENT_MAX);
  assert.equal(many[0].qk, questionKey('問題 29'), '新的在前、舊的被擠掉');
});

test('多久以前：剛剛、幾分鐘前、幾小時前', () => {
  assert.equal(agoText(NOW - 30 * 1000, NOW), '剛剛');
  assert.equal(agoText(NOW - 25 * 60 * 1000, NOW), '25 分鐘前');
  assert.equal(agoText(NOW - 3 * 60 * 60 * 1000 - 59 * 60 * 1000, NOW), '3 小時前');
});

test('紀錄篩選：期間、起卦方式、困擾類型；猜不出來的舊紀錄只在「全部」', () => {
  const day = (n) => new Date(NOW - n * DAY_MS).toISOString();
  const history = [
    { type: 'jiehuo', at: day(1), title: '工作、事業・a', summary: '擲銅錢・吉', detail: recordDetail(coinsP) },
    { type: 'jiehuo', at: day(10), title: '感情、婚姻・b', summary: 'x', detail: recordDetail({ method: 'time', when: W, topic: 'love', g: null }) },
    { type: 'jiehuo', at: day(100), title: '錢、負債、投資・c', summary: '中平', detail: recordDetail({ method: 'numbers', when: W, topic: 'money', g: null, nums: [1, 2, 3] }) },
    { type: 'jiehuo', at: day(400), title: '不認得的類型・d', summary: '舊的摘要' },
    { type: 'tarot', at: day(1), title: '塔羅' },
  ];
  const items = logEntries(history);
  const titles = (opts) => filterLog(items, opts, NOW).map((x) => x.entry.title.slice(-1));
  assert.deepEqual(titles({}), ['a', 'b', 'c', 'd']);
  assert.deepEqual(titles({ range: '7' }), ['a']);
  assert.deepEqual(titles({ range: '30' }), ['a', 'b']);
  assert.deepEqual(titles({ range: '365' }), ['a', 'b', 'c']);
  assert.deepEqual(titles({ range: 'nope' }), ['a', 'b', 'c', 'd'], '不認得的期間當全部');
  assert.deepEqual(titles({ method: 'coins' }), ['a']);
  assert.deepEqual(titles({ method: 'numbers' }), ['c']);
  assert.deepEqual(titles({ topic: 'love' }), ['b']);
  assert.deepEqual(titles({ range: '30', topic: 'money' }), []);
  assert.equal(filterLog(items).length, 4, '不給條件就是全部');
  assert.deepEqual(METHODS.map((m) => m.id), ['time', 'numbers', 'coins', 'omen']);
});

test('提醒引用的原文和《周易》蒙卦卦辭一字不差', () => {
  const meng = ZHOUYI.find((z) => z[0] === '蒙');
  assert.ok(meng[2].includes(REPEAT.quote), meng[2]);
  assert.match(REPEAT.source, /蒙/);
});

// ── 規則指紋 ─────────────────────────────────────────────
// 一組固定參數（384 種數字起卦、39 個時間、66 種銅錢、7 種看到聽到）用現在的規則算出卦、吉凶、用神、應期日子、
// 讀哪幾句，雜湊成指紋。改了規則卻沒換 RULES，舊紀錄重開時不會標「用新規則重算」，使用者會把新答案當成當時的答案。
// 只取結構化的結果，不取白話文字：改文案不用換版本。
// iching-1 是前 496 個樣本（還沒有「問誰」）的指紋；iching-2 起加了 18 個問誰的樣本
const FINGERPRINTS = { 'iching-1': 'ee16219d', 'iching-2': 'c2764e8d' };
const G = ['男', '女', null];

function samples() {
  const out = [];
  let i = 0;
  const next = (p) => {
    out.push({ when: W, topic: TOPICS[i % TOPICS.length].id, g: G[i % 3], ...p });
    i += 1;
  };
  for (let u = 1; u <= 8; u += 1) for (let l = 1; l <= 8; l += 1) for (let m = 1; m <= 6; m += 1) next({ method: 'numbers', nums: [u, l, m] });
  // 立春當天、夏至、冬天，各 13 個時辰（含 23 點的晚子時）
  for (const [y, mo, d] of [[2026, 2, 4], [2026, 6, 21], [2026, 12, 6]]) for (const h of [0, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23]) next({ method: 'time', when: { y, m: mo, d, h, mi: 30 } });
  // 64 卦各配一種動爻組合，加上六爻全動的乾、坤
  for (let k = 0; k < 64; k += 1) {
    const mask = (k * 37 + 11) % 64;
    next({ method: 'coins', coins: [0, 1, 2, 3, 4, 5].map((b) => ((k >> b) & 1 ? ((mask >> b) & 1 ? 9 : 7) : ((mask >> b) & 1 ? 6 : 8))) });
  }
  out.push({ method: 'coins', when: W, topic: 'love', g: '男', coins: [9, 9, 9, 9, 9, 9] }, { method: 'coins', when: W, topic: 'love', g: '女', coins: [6, 6, 6, 6, 6, 6] });
  const MAO = { y: 2026, m: 12, d: 6, h: 6, mi: 0 };
  const YOU = { y: 2026, m: 12, d: 6, h: 18, mi: 0 };
  for (const [omen, when] of [
    [{ kind: 'count', n: 16 }, MAO], [{ kind: 'sound', n: 1, n2: 5 }, YOU], [{ kind: 'sound', n: 3, n2: null }, YOU],
    [{ kind: 'person', who: 'oldMan', dir: 'SE', posture: 'walk' }, MAO], [{ kind: 'person', who: 'boy', dir: 'S', posture: 'stand' }, YOU],
    [{ kind: 'animal', who: 'cattle', dir: 'N', posture: 'sit' }, MAO], [{ kind: 'animal', who: 'fowl', dir: 'NW', posture: 'stand' }, MAO],
  ]) next({ method: 'omen', when, omen });
  // 問誰（iching-2 起）：家人四種 × 三種性別、人際三種，各用一個多動爻的銅錢卦和一個時間卦
  for (const [topic, whom] of [['family', 'elder'], ['family', 'child'], ['family', 'sibling'], ['family', 'spouse'], ['people', 'peer'], ['people', 'boss'], ['people', 'rival']]) {
    for (const g of topic === 'family' && whom === 'spouse' ? G : [null]) {
      out.push({ method: 'coins', when: W, topic, whom, g, coins: [9, 8, 7, 6, 8, 7] }, { method: 'time', when: W, topic, whom, g });
    }
  }
  return out;
}

function outcome(p) {
  const cast = castOf(p);
  const mv = cast.movingLines || [cast.moving];
  const ly = analyzeLiuyao(cast, { when: p.when, topic: p.topic, gender: p.g, whom: p.whom });
  const R = interpret(cast.lines, mv);
  const t = cast.method === 'coins' ? null : timingOf(cast, p.when);
  return [
    cast.base.name, cast.bian.name, mv.join(''),
    cast.verdict ? `${cast.verdict.level}${cast.judgement}` : '',
    `${ly.yong.qin}${ly.yong.zhi}${ly.yong.source || ''}${ly.yong.level}${ly.tone}`,
    ly.timing.map((c) => `${c.kind}${c.dates.map((d) => `${d.m}-${d.d}`).join('/')}`).join(','),
    R.items.map((s) => `${s.title}${s.main ? '*' : ''}`).join(','),
    t ? JSON.stringify([t.good && [t.good.wx, t.good.speed, t.good.days.map((d) => d.ymd)], t.bad && [t.bad.wx, t.bad.delay], t.count && t.count.days]) : '',
  ].join('|');
}

function fnv(s) {
  let x = 0x811c9dc5;
  for (const ch of s) {
    x ^= ch.codePointAt(0);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x.toString(16).padStart(8, '0');
}

test('規則指紋：起卦、吉凶、用神、應期、讀哪幾句的結果變了，就要換 RULES 版本', () => {
  const list = samples();
  assert.equal(list.length, 496 + 18);
  const lines = list.map(outcome);
  assert.equal(new Set(lines.map((l) => l.split('|')[0])).size, 64, '樣本涵蓋 64 卦');
  const fp = fnv(lines.join('\n'));
  assert.ok(FINGERPRINTS[RULES], `RULES 換成 ${RULES} 了：把這一版的指紋 ${fp} 加進 FINGERPRINTS`);
  assert.equal(fp, FINGERPRINTS[RULES], `起卦或解讀規則的結果變了（現在的指紋 ${fp}）。這是刻意改規則的話，把 js/core/iching-log.js 的 RULES 換成下一版（例如 iching-2），再把新指紋加進 FINGERPRINTS；不是的話就是改壞了。`);
});
