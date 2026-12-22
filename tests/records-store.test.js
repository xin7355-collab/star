// 打開 App 第一件事是讀手機裡存的名單和紀錄（js/ui/records-store.js 的 loadAll）。這裡丟錯，整個 App 就打不開、連備份都匯不出來，
// 所以不管手機裡存了什麼怪東西都要讀得完：壞掉的那一筆略過，其他人、其他紀錄都要在。
import { test } from 'node:test';
import assert from 'node:assert/strict';

const box = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (box.has(k) ? box.get(k) : null),
    setItem: (k, v) => box.set(k, String(v)),
    removeItem: (k) => box.delete(k),
    key: (i) => [...box.keys()][i] ?? null,
    get length() { return box.size; },
  },
};
const { loadAll, persist, upsertPerson, unreadNames, dropUnread, wipeAll } = await import('../js/ui/records-store.js');
const put = (key, value) => box.set(`star.v1.${key}`, typeof value === 'string' ? value : JSON.stringify(value));
const raw = (y, m, d, time = '06:20') => ({ calendar: 'solar', era: 'ad', year: y, month: m, day: d, leap: false, knowTime: !!time, time, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
const ME = { id: 'p-0123456789abcdef', name: '我', self: true, gender: '男', bloodType: 'O', createdAt: 1, fullName: '王小明', altNames: [{ kind: 'stage', name: '王大明' }], raw: raw(1990, 8, 15),
  hourWindow: 'morning', hourGuess: { slot: 'mao', by: 'traits' }, lifeEvents: [{ kind: 'marry', y: 2018, m: 5 }], note: { likes: '花' }, quiz: { answers: { q1: 1 }, at: 1 }, career: { job: '會計', stress: 3 }, palm: { left: {}, right: {} } };
const MOM = { id: 'p-fedcba9876543210', name: '媽媽', self: false, gender: '女', bloodType: 'A', createdAt: 2, fullName: '', raw: raw(1962, 11, 20, '09:00') };
const HIST = { id: 'h-0123456789abcdef', type: 'tarot', title: '單張', summary: '愚者', at: '2026-12-01T10:00:00.000Z', personId: MOM.id };

test('讀得回存進去的名單、紀錄、設定', () => {
  box.clear();
  const { state } = upsertPerson({ people: [], history: [], settings: loadAll().settings }, ME);
  assert.equal(persist(state), true);
  const back = loadAll();
  assert.deepEqual(back.people, state.people);
  assert.equal(back.settings.activeId, ME.id);
});

test('存的不是清單、不是 JSON：當作沒有資料，不丟錯（以前整個 App 打不開）', () => {
  for (const junk of ['{"a":1}', '3', '"x"', 'true', '[null,3,"x",[],{}]', '{壞掉', '']) {
    box.clear();
    for (const k of ['people', 'history', 'settings', 'profile']) put(k, junk);
    const s = loadAll();
    assert.deepEqual([s.people, s.history, s.settings.activeId], [[], [], null], junk);
  }
});

test('一筆壞到清洗也會丟錯：只略過那一筆（以前整個 App 打不開）', () => {
  box.clear();
  // 改過的備份檔可能長這樣：轉成文字時會丟錯的物件
  put('people', [{ ...ME, raw: { ...ME.raw, placeId: { toString: null } } }, MOM]);
  assert.deepEqual(loadAll().people.map((p) => p.name), ['媽媽']);
});

test('讀不出來的人：講得出是誰，存檔照樣留著原始資料；讀得出來、從備份匯回來就恢復，按了才刪', () => {
  const stored = () => JSON.parse(box.get('star.v1.people'));
  const bad = { ...MOM, raw: { ...MOM.raw, month: 13 } };
  box.clear();
  put('people', [ME, bad, { id: 'p-1', raw: {} }, null, 3, [], {}]);
  let s = loadAll();
  assert.deepEqual(unreadNames(), ['媽媽', '沒有名字'], '看得出是一個人的才算，空的東西不算');
  // 以前改一個設定、加一筆紀錄就會整份存回去，讀不出來的人從此不見
  assert.equal(persist(s), true);
  assert.deepEqual(stored().slice(1), [bad, { id: 'p-1', raw: {} }]);
  // 以後的版本讀得出來（這裡直接改對），自己回到名單
  put('people', [stored()[0], MOM]);
  s = loadAll();
  assert.deepEqual([s.people.length, unreadNames()], [2, []]);
  // 從備份匯回同一個人：不用再留那一筆壞的
  put('people', [ME, bad]);
  s = loadAll();
  persist({ ...s, people: [...s.people, MOM] });
  assert.deepEqual([stored().length, unreadNames()], [2, []]);
  // 按了「刪掉讀不出來的」、清除全部資料
  put('people', [ME, bad]);
  s = loadAll();
  dropUnread();
  persist(s);
  assert.deepEqual([stored().length, unreadNames()], [1, []]);
  put('people', [bad]);
  loadAll();
  persist(wipeAll());
  assert.deepEqual([stored(), unreadNames()], [[], []], '清除全部資料要真的全部清掉');
});

test('隨機改壞 3,000 份：每一份都讀得完，沒被改到的人和紀錄都在', () => {
  let seed = 20261222;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const JUNK = [null, 0, -1, 1e300, '', 'x', '9999-99-99', '25:99', true, [], {}, [null], [[]], { length: 3 }, 'a'.repeat(3000), [1, 2], { toString: null }, { constructor: 1 }];
  // 隨機走到某一格換成怪東西（型別不對、超長、巢狀、特殊的鍵名）
  const spoil = (x) => {
    const out = structuredClone(x);
    let at = out;
    for (;;) {
      const k = pick(Object.keys(at));
      if (k === undefined) return out;
      if (at[k] && typeof at[k] === 'object' && Object.keys(at[k]).length && rnd() < 0.7) { at = at[k]; continue; }
      at[k] = pick(JUNK);
      return out;
    }
  };
  let dropped = 0;
  for (let i = 0; i < 3000; i += 1) {
    box.clear();
    put('people', [spoil(ME), MOM]);
    put('history', [spoil({ ...HIST, id: 'h-1111111111111111' }), HIST]);
    put('settings', spoil({ sect: 1, solarTime: false, motion: 'full', activeId: MOM.id }));
    const s = loadAll();
    assert.ok(s.people.some((p) => p.id === MOM.id && p.name === '媽媽'), `第 ${i} 份：媽媽不見了`);
    assert.ok(s.history.some((h) => h.id === HIST.id), `第 ${i} 份：紀錄不見了`);
    assert.ok(s.people.some((p) => p.id === s.settings.activeId), `第 ${i} 份：目前查看的人不在名單裡`);
    if (s.people.length < 2) dropped += 1;
  }
  assert.ok(dropped > 30, `要真的有改壞到讀不了的（${dropped} 份），不然沒測到東西`);
});
