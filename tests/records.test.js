import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePerson, sanitizeRaw, sanitizeSettings, addHistory, LIMITS, newId, relationLabel, RELATIONS, sanitizeAltNames, ALT_NAME_KINDS, HISTORY_TYPES, HISTORY_LABEL, PAST_MAX } from '../js/core/records.js';
import { validateBackup, planImport, exportData } from '../js/core/backup.js';

const raw = { calendar: 'solar', era: 'roc', year: '79', month: '8', day: '15', knowTime: true, time: '06:20', placeId: 'taipei', tz: 'Asia/Taipei' };

test('名單：白名單欄位、名字長度與控制字元', () => {
  const p = sanitizePerson({ name: '小明\u0000\u0007<script>alert(1)</script>超過二十個字超過二十個字', gender: '男', raw, evil: 'x', __proto__: { polluted: true } });
  assert.ok(p.name.length <= LIMITS.name);
  assert.ok(!/[\u0000-\u001f]/.test(p.name));
  assert.equal('evil' in p, false);
  assert.equal({}.polluted, undefined);
  assert.equal(p.raw.year, 79);
  assert.equal(p.gender, '男');
});

test('出生資料：農曆生日要帶換算好的國曆；時間格式錯就當沒填', () => {
  assert.equal(sanitizeRaw({ ...raw, calendar: 'lunar', leap: true }), null);
  const ok = sanitizeRaw({ ...raw, calendar: 'lunar', leap: true, solar: { y: 2023, m: 4, d: 5 } });
  assert.deepEqual(ok.solar, { y: 2023, m: 4, d: 5 });
  assert.equal(ok.leap, true);
  assert.equal(sanitizeRaw({ ...raw, time: '25:99' }).knowTime, false);
  assert.equal(sanitizeRaw({ ...raw, tz: '../../etc' }).tz, 'Asia/Taipei');
});

test('備份檔驗證：拒絕非本 App 的檔案、版本不符與異常資料量', () => {
  assert.equal(validateBackup(null).ok, false);
  assert.equal(validateBackup([]).ok, false);
  assert.equal(validateBackup({ app: 'other', schema: 1 }).ok, false);
  assert.equal(validateBackup({ app: 'star', schema: 99 }).ok, false);
  assert.equal(validateBackup({ app: 'star', schema: 1, people: new Array(1000).fill({}) }).ok, false);
});

test('備份檔驗證：壞掉的資料略過並回報數量', () => {
  const data = exportData({
    people: [{ id: 'p-0123456789abcdef', name: 'A', raw }, { name: 'bad' }],
    history: [{ type: 'tarot', at: '2026-11-24T00:00:00Z', title: 'x' }, { type: 'hack', at: 'x' }],
    settings: { activeId: 'p-0123456789abcdef', sect: 2 },
  });
  const r = validateBackup(JSON.parse(JSON.stringify(data)));
  assert.equal(r.ok, true);
  assert.equal(r.value.people.length, 1);
  assert.equal(r.value.history.length, 1);
  assert.equal(r.skipped, 2);
  assert.equal(r.value.settings.sect, 2);
});

test('紀錄：新的放最前面、超過上限丟最舊；過大的細節不存', () => {
  let list = [];
  for (let i = 0; i < LIMITS.history + 5; i += 1) list = addHistory(list, { type: 'tarot', title: `#${i}` });
  assert.equal(list.length, LIMITS.history);
  assert.equal(list[0].title, `#${LIMITS.history + 4}`);
  const big = addHistory([], { type: 'match', title: 'big', detail: { s: 'x'.repeat(LIMITS.detailBytes + 10) } });
  assert.equal(big[0].detail, null);
});

test('合併匯入：同 id 以手機上的為準，紀錄依時間排序', () => {
  const a = sanitizePerson({ id: 'p-aaaaaaaaaaaaaaaa', name: '手機上的', raw });
  const a2 = sanitizePerson({ id: 'p-aaaaaaaaaaaaaaaa', name: '備份裡的', raw });
  const b = sanitizePerson({ id: 'p-bbbbbbbbbbbbbbbb', name: 'B', raw });
  const merged = planImport(
    { people: [a], history: [{ id: 'h-1111111111111111', type: 'tarot', at: '2026-01-01T00:00:00.000Z' }], settings: {} },
    { people: [a2, b], history: [{ id: 'h-2222222222222222', type: 'match', at: '2026-06-01T00:00:00.000Z' }] },
    'merge',
  ).state;
  assert.deepEqual(merged.people.map((p) => p.name), ['手機上的', 'B']);
  assert.equal(merged.history[0].id, 'h-2222222222222222');
});

test('id 是隨機的', () => {
  assert.match(newId('p'), /^p-[0-9a-f]{16}$/);
  assert.notEqual(newId('h'), newId('h'));
});

test('本名與多胞胎順序：只收中文 2～6 字、順序 0～5；舊備份沒有這兩欄也能讀', () => {
  const ok = sanitizePerson({ name: '妹妹', fullName: ' 王小美 ', birthOrder: 2, raw });
  assert.equal(ok.fullName, '王小美');
  assert.equal(ok.birthOrder, 2);
  const bad = sanitizePerson({ name: 'x', fullName: 'Amy<script>', birthOrder: 9, raw });
  assert.equal(bad.fullName, '');
  assert.equal(bad.birthOrder, 0);
  const old = sanitizePerson({ name: '舊資料', raw });
  assert.equal(old.fullName, '');
  assert.equal(old.birthOrder, 0);
  assert.equal(sanitizeSettings({ twinMethod: 'travel' }).twinMethod, 'travel');
  assert.equal(sanitizeSettings({ twinMethod: 'x' }).twinMethod, 'sibling');
  // 派別：只收清單裡的值，其他一律回到預設
  assert.deepEqual(sanitizeSettings({}).mayaCount, 'dreamspell');
  assert.equal(sanitizeSettings({ mayaCount: 'traditional', ziweiSchool: 'zhongzhou', ziweiYear: 'exact' }).mayaCount, 'traditional');
  assert.equal(sanitizeSettings({ ziweiSchool: 'zhongzhou' }).ziweiSchool, 'zhongzhou');
  assert.equal(sanitizeSettings({ ziweiYear: 'exact' }).ziweiYear, 'exact');
  // 生肖從哪天換（-90 才有這一欄）：以前只能改紫微年分界，選過立春的人更新後生肖跟著照立春；之後兩個各管各的
  const years = (o) => { const s = sanitizeSettings(o); return [s.animalYear, s.ziweiYear]; };
  assert.deepEqual(years({}), ['normal', 'normal']);
  assert.deepEqual(years({ ziweiYear: 'exact' }), ['exact', 'exact']);
  assert.deepEqual(years({ ziweiYear: 'exact', animalYear: 'normal' }), ['normal', 'exact']);
  assert.deepEqual(years({ ziweiYear: 'normal', animalYear: 'exact' }), ['exact', 'normal']);
  assert.deepEqual(years({ ziweiYear: 'exact', animalYear: 'x' }), ['normal', 'exact']);
  // 推算過程直接打開（V2 D4）：只認真的 true，壞掉的值當沒開
  assert.deepEqual([true, false, 'true', 1, undefined].map((v) => sanitizeSettings({ openProcess: v }).openProcess), [true, false, false, false, false]);
  assert.deepEqual([sanitizeSettings({ mayaCount: 'x', ziweiSchool: 1, ziweiYear: null })].map((o) => [o.mayaCount, o.ziweiSchool, o.ziweiYear])[0], ['dreamspell', 'default', 'normal']);
});

test('血型：只收 A、B、O、AB，其他（含小寫、Rh 寫法、物件）一律存成沒填', () => {
  for (const t of ['A', 'B', 'O', 'AB']) assert.equal(sanitizePerson({ name: 'x', bloodType: t, raw }).bloodType, t);
  for (const t of ['a', 'A+', 'O型', 'ab', '', null, 42, { t: 'A' }]) assert.equal(sanitizePerson({ name: 'x', bloodType: t, raw }).bloodType, '');
  assert.equal(sanitizePerson({ name: '舊資料', raw }).bloodType, '');
});

test('和我的關係：只收白名單代碼，「我」自己不存；顯示時依性別說父親或母親；舊備份沒有這欄也能讀', () => {
  assert.equal(sanitizePerson({ name: '媽', relation: 'parent', gender: '女', raw }).relation, 'parent');
  for (const bad of ['mom', '<b>', 42, null, { id: 'parent' }]) assert.equal(sanitizePerson({ name: 'x', relation: bad, raw }).relation, '');
  assert.equal(sanitizePerson({ name: '我', self: true, relation: 'spouse', raw }).relation, '');
  assert.equal(sanitizePerson({ name: '舊資料', raw }).relation, '');
  assert.equal(relationLabel('parent', '男'), '父親');
  assert.equal(relationLabel('parent', '女'), '母親');
  assert.equal(relationLabel('parent', ''), '父母');
  assert.equal(relationLabel('child', '女'), '女兒');
  assert.equal(relationLabel('spouse', '男'), '配偶、伴侶');
  assert.equal(relationLabel('nope', '男'), '');
  assert.equal(new Set(RELATIONS.map((r) => r.id)).size, RELATIONS.length);
});

test('藝名、筆名：只收 2～6 個中文字、不重複、最多 3 個；沒有就不多存這一欄', () => {
  assert.deepEqual(ALT_NAME_KINDS, ['藝名', '筆名', '常用名']);
  const list = sanitizeAltNames([
    { kind: '藝名', name: ' 王明星 ' },
    { kind: '筆名', name: 'Mike' }, // 不是中文
    { kind: '藝名', name: '王明星' }, // 重複
    { kind: '亂寫', name: '小王子' }, // 種類不認得：當常用名
    { kind: '筆名', name: '一二三四五六七' }, // 太長
    { kind: '筆名', name: '林大山' },
    { kind: '筆名', name: '陳小雨' }, // 超過 3 個
    null,
  ]);
  assert.deepEqual(list, [{ kind: '藝名', name: '王明星' }, { kind: '常用名', name: '小王子' }, { kind: '筆名', name: '林大山' }]);
  assert.deepEqual(sanitizeAltNames('王明星'), []);
  const raw = { calendar: 'solar', era: 'ad', year: 1990, month: 8, day: 15, leap: false, knowTime: false, time: '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null };
  const p = sanitizePerson({ name: '我', raw, altNames: [{ kind: '藝名', name: '王明星' }] });
  assert.deepEqual(p.altNames, [{ kind: '藝名', name: '王明星' }]);
  assert.ok(!('altNames' in sanitizePerson({ name: '我', raw, altNames: [{ name: 'x' }] })));
});

test('紀錄類別：每一種都有中文標籤，標籤表也沒有多出不存在的類別（以前漏了 9 種，紀錄上顯示 family、palm 這種英文）', () => {
  const missing = HISTORY_TYPES.filter((t) => !Object.prototype.hasOwnProperty.call(HISTORY_LABEL, t));
  assert.deepEqual(missing, []);
  assert.deepEqual(Object.keys(HISTORY_LABEL).filter((t) => !HISTORY_TYPES.includes(t)), []);
  for (const t of HISTORY_TYPES) assert.match(HISTORY_LABEL[t], /^[\u4e00-\u9fff]{2,4}$/, `${t} 的標籤要是 2～4 個中文字`);
});


test('喜好筆記（#284）：照字數截在 200 字、留換行、去掉控制字元；表情符號不會被切成半個；空白不存', () => {
  const r = { calendar: 'solar', era: 'ad', year: 1990, month: 8, day: 15, leap: false, knowTime: false, time: '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null };
  const p = (note) => sanitizePerson({ name: '小美', raw: r, note });
  assert.equal(LIMITS.note, 200);
  assert.equal(p('  喜歡無糖綠茶\r\n不吃牛肉\u0000\u0007  ').note, '喜歡無糖綠茶\n不吃牛肉');
  // 表情符號在 JavaScript 字串裡佔兩格：照字數算 200 個，第 200 個是完整的表情符號，不是半個亂碼
  const emoji = p('🍵'.repeat(250)).note;
  assert.equal(Array.from(emoji).length, 200);
  assert.equal(emoji, '🍵'.repeat(200));
  assert.equal(Array.from(p('字'.repeat(300)).note).length, 200);
  // 沒寫、全是空白、不是字串：不多存這一欄（舊備份沒有這欄也一樣讀得到）
  for (const v of [undefined, '', '   \n\t ', 123, { text: 'x' }, ['x']]) assert.ok(!('note' in p(v)), String(v));
});

test('過去的年份、改選的取用神：格式不對的丟掉、同一年只留一筆、照年份排、最多 12 年；沒有就不多存；備份帶得走', () => {
  const p = sanitizePerson({ name: '小明', raw, pastYears: [{ y: 2010, v: -1 }, { y: '2005', v: 1, note: 'x' }, { y: 2010, v: 1 }, { y: 1700, v: 1 }, { y: 2011, v: 2 }, { y: 2012, v: '1' }, null, 'x'] });
  assert.deepEqual(p.pastYears, [{ y: 2005, v: 1 }, { y: 2010, v: -1 }]);
  const many = sanitizePerson({ name: '小明', raw, pastYears: Array.from({ length: 30 }, (_, i) => ({ y: 1990 + i, v: 0 })) });
  assert.equal(many.pastYears.length, PAST_MAX);
  const ys = { method: 'tiaohou', primary: '火', secondary: '木', avoid: ['水', '金'], key: '甲申丁丑壬寅甲辰' };
  assert.deepEqual(sanitizePerson({ name: '小明', raw, ys: { ...ys, evil: 1 } }).ys, ys);
  assert.equal(sanitizePerson({ name: '小明', raw, ys: { ...ys, key: '丁卯癸卯壬戌－' } }).ys.key, '丁卯癸卯壬戌－', '沒有出生時間的盤');
  // 扶抑法是預設，不存；五行、忌、四柱的格式不對就整筆不要，照預設
  for (const bad of [{ ...ys, method: 'fuyi' }, { ...ys, method: 'x' }, { ...ys, primary: '<b>' }, { ...ys, avoid: [] }, { ...ys, avoid: '水' }, { ...ys, avoid: ['水', 3] }, { ...ys, key: '' }, { ...ys, key: 'abc' }, 'x', null]) {
    assert.equal('ys' in sanitizePerson({ name: '小明', raw, ys: bad }), false, JSON.stringify(bad));
  }
  assert.deepEqual(['pastYears' in sanitizePerson({ name: '小明', raw }), 'pastYears' in sanitizePerson({ name: '小明', raw, pastYears: [{ y: 1, v: 1 }] })], [false, false]);
  const back = validateBackup(exportData({ people: [{ id: 'p-0123456789abcdef', name: '小明', raw, pastYears: p.pastYears, ys }], history: [], settings: {} }));
  assert.equal(back.ok, true);
  assert.deepEqual([back.value.people[0].pastYears, back.value.people[0].ys], [p.pastYears, ys]);
});
