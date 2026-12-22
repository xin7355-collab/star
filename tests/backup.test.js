import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEXT, MAX_JSON_BYTES, PREF_KEYS, sanitizePrefs, collectPrefs, exportData, backupText, decodeText, sniffKind, parseBackupText,
  validateBackup, readErrorText, inspectFile, planImport, planPrefs, describeBackup, planText, resultText,
} from '../js/core/backup.js';
import { sanitizePerson, sanitizeHistory, sanitizeSettings, LIMITS } from '../js/core/records.js';
import { zipStore } from '../js/core/zip.js';

const enc = new TextEncoder();
// 測試用的虛構人物（不是真人的生日）
const raw = { calendar: 'solar', era: 'roc', year: '79', month: '8', day: '15', knowTime: true, time: '06:20', placeId: 'taipei', tz: 'Asia/Taipei' };
const person = (name, extra = {}) => sanitizePerson({ name, raw, ...extra });
const hist = (id, at, extra = {}) => sanitizeHistory({ id, type: 'tarot', at, title: `#${id}`, ...extra });
const ID = (c, n = 16) => `p-${c.repeat(n)}`;
const HID = (k) => `h-${String(k).padStart(16, '0')}`;
const fileOf = (parts, name = 'star-backup-20261209-1530.json') => new File(parts, name, { type: 'application/json' });
const backupOf = (state) => JSON.stringify(exportData(state));

test('讀檔編碼：BOM、UTF-16（有沒有 BOM、大小端）、Big5 都讀得出中文', () => {
  const json = '{"app":"star","name":"王小明"}';
  const le = new Uint8Array(Buffer.from(json, 'utf16le'));
  const be = Uint8Array.from(le, (_, i) => le[i % 2 ? i - 1 : i + 1]);
  assert.equal(decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, ...enc.encode(json)])), json);
  assert.equal(decodeText(Uint8Array.from([0xff, 0xfe, ...le])), json);
  assert.equal(decodeText(Uint8Array.from([0xfe, 0xff, ...be])), json);
  assert.equal(decodeText(le), json, '沒有 BOM 的 UTF-16LE（有些工具另存時不寫 BOM；記事本存成「Unicode」是有 BOM 的那種）');
  assert.equal(decodeText(be), json, '沒有 BOM 的 UTF-16BE');
  // Windows 記事本存成 ANSI（繁中版是 Big5）
  const big5 = Uint8Array.from([...enc.encode('{"name":"'), 0xa4, 0xfd, 0xa4, 0x70, 0xa9, 0xfa, ...enc.encode('"}')]);
  assert.equal(decodeText(big5), '{"name":"王小明"}');
  assert.equal(decodeText(enc.encode(json)), json);
  assert.match(decodeText(Uint8Array.from([0x7b, 0xff, 0x7d])), /^\{.+\}$/, '都不是：照 UTF-8 讀（看不懂的字變成 �），不丟錯');
});

test('檔案種類：照開頭判斷 zip、照片、影片、PDF、網頁、RTF、JSON', () => {
  const head = (...b) => Uint8Array.from(b);
  const str = (s) => enc.encode(s);
  assert.equal(sniffKind(head(0x50, 0x4b, 3, 4, 0, 0)), 'zip');
  assert.equal(sniffKind(head(0xff, 0xd8, 0xff, 0xe0)), 'photo');
  assert.equal(sniffKind(head(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a)), 'photo');
  assert.equal(sniffKind(str('GIF89a')), 'photo');
  assert.equal(sniffKind(str('RIFF\0\0\0\0WEBPVP8 ')), 'photo');
  assert.equal(sniffKind(str('\0\0\0\x18ftypheic\0\0')), 'photo', 'iPhone 的 HEIC 照片');
  assert.equal(sniffKind(str('\0\0\0\x18ftypqt  \0\0')), 'video', 'iPhone 的錄影');
  assert.equal(sniffKind(str('%PDF-1.7')), 'pdf');
  assert.equal(sniffKind(str('\n <!DOCTYPE html><html>')), 'html');
  assert.equal(sniffKind(str('{\\rtf1\\ansi')), 'rtf');
  assert.equal(sniffKind(str('  {"app":"star"')), 'json');
  assert.equal(sniffKind(Uint8Array.from([0xef, 0xbb, 0xbf, 0x7b])), 'json', '有 BOM 的 JSON');
  assert.equal(sniffKind(new Uint8Array(Buffer.from('{"a"', 'utf16le'))), 'json', 'UTF-16 的 JSON');
  assert.equal(sniffKind(str('"{\\"app\\"')), 'json', '多包一層字串');
  assert.equal(sniffKind(str('hello')), 'unknown');
});

test('解析：空的、傳到一半、被改壞、多包一層字串，各有能照著做的說明', () => {
  assert.deepEqual(parseBackupText(' \n '), { ok: false, error: TEXT.empty });
  assert.deepEqual(parseBackupText('{"app":"star","schema":1,"people":[{"name":"王'), { ok: false, error: TEXT.truncated });
  assert.deepEqual(parseBackupText('{"app": star}'), { ok: false, error: TEXT.corrupt });
  assert.deepEqual(parseBackupText('"not json'), { ok: false, error: TEXT.corrupt });
  const data = { app: 'star', schema: 1 };
  assert.deepEqual(parseBackupText(JSON.stringify(JSON.stringify(data))), { ok: true, data });
  assert.deepEqual(parseBackupText(`﻿${JSON.stringify(data)}\n`), { ok: true, data });
});

test('驗證：較新版 App 的備份、不認得的版本、資料量不合理、別的 App 的檔，說法都不一樣', () => {
  assert.deepEqual(validateBackup({ app: 'star', schema: 2 }), { ok: false, error: TEXT.newer });
  assert.deepEqual(validateBackup({ app: 'star', schema: '1' }), { ok: false, error: TEXT.badVersion });
  assert.deepEqual(validateBackup({ app: 'star' }), { ok: false, error: TEXT.badVersion });
  assert.deepEqual(validateBackup({ app: 'other', schema: 1 }), { ok: false, error: TEXT.notStar });
  assert.deepEqual(validateBackup([{ app: 'star' }]), { ok: false, error: TEXT.notStar });
  assert.deepEqual(validateBackup({ app: 'star', schema: 1, history: new Array(LIMITS.history * 4 + 1).fill({}) }), { ok: false, error: TEXT.tooMuch });
});

test('驗證：略過的人列出名字；超過 50 人的也算略過；匯出時間讀得出來', () => {
  const people = [{ id: ID('a'), name: '王小明', raw }, { name: '陳美玲', raw: { year: 'x' } }, { id: ID('a'), name: '重複的', raw }, 5];
  for (let i = 0; i < LIMITS.people; i += 1) people.push({ name: `人${i}`, raw });
  const v = validateBackup({ app: 'star', schema: 1, exportedAt: '2026-12-09T07:30:00.000Z', people });
  assert.equal(v.value.people.length, LIMITS.people);
  assert.equal(v.skipped, 4, '格式不對 1、重複 1、不是物件 1、超過 50 人 1');
  assert.deepEqual(v.skippedPeople, ['陳美玲', '重複的', '人49']);
  assert.equal(v.exportedAt.toISOString(), '2026-12-09T07:30:00.000Z');
  assert.equal(validateBackup({ app: 'star', schema: 1, exportedAt: 'yesterday' }).exportedAt, null);
});

test('各工具設定：只收白名單，型別不對、不認得的代號、__proto__ 一律丟掉', () => {
  const evil = JSON.parse('{"__proto__":{"polluted":1},"constructor":"x"}');
  const p = sanitizePrefs({
    srPlaces: { [ID('a')]: 'tokyo', [ID('b')]: 'Bad Place', 'not-an-id': 'osaka', ...evil },
    fsHouse: { sit: '子', year: 2001, deg: 3.5 },
    fsDoor: 'left',
    fsArea: 'kitchen',
    fsIssues: ['door-mirror', 'door-mirror', '<script>', 3, 'bed-beam'],
    tarotDailyNotes: { [`2026-12-09|${ID('a')}`]: '  今天很順\u0000利  ', '2026-12-08|': '沒選人', 'bad|key': 'x', '2026-12-07|p-x': '代號不對', '2026-12-06|': '   ' },
    dayLog: { [`2026-12-09|${ID('a')}`]: -1, '2026-12-08|': 1, 'bad|key': 1, [`2026-12-07|${ID('a')}`]: '順' },
    tarotRitual: false,
    matchMode: 'precise',
    matchStatus: 'married',
    icsKinds: ['months', 'eclipse'],
    shareAnon: true,
    lottoGame: 'superlotto638',
    pickActivity: 'deal',
    jiehuoTopic: 'love',
    jiehuoRecent: [{ k: 'x' }],
    view: 'tarot',
    period: 'year',
  });
  assert.deepEqual(Object.keys(p).sort(), [...PREF_KEYS].sort());
  assert.deepEqual(p.srPlaces, { [ID('a')]: 'tokyo' });
  assert.deepEqual(p.fsHouse, { sit: '子', year: 2001, deg: 3.5 });
  assert.deepEqual(p.fsIssues, ['door-mirror', 'bed-beam']);
  assert.deepEqual(p.tarotDailyNotes, { [`2026-12-09|${ID('a')}`]: '今天很順利', '2026-12-08|': '沒選人' });
  assert.deepEqual(p.dayLog, { [`2026-12-09|${ID('a')}`]: -1 });
  assert.equal({}.polluted, undefined);
  assert.equal('jiehuoRecent' in p, false, '最近起的卦不進備份（隱私）');
  assert.equal('view' in p, false, '畫面停在哪不進備份');
  const bad = sanitizePrefs({ srPlaces: [], fsHouse: { sit: '子丑', year: 1800, deg: 999 }, fsDoor: 'up', fsIssues: 'x', tarotRitual: 'false', matchMode: 1, lottoGame: 'A B', shareAnon: 'yes', tarotDailyNotes: null });
  assert.deepEqual(bad, {}, '每一項都不合格');
  assert.deepEqual(sanitizePrefs({ fsHouse: { sit: '', year: 0 } }), {}, '坐向、入住年都沒填就不存');
  assert.deepEqual(sanitizePrefs({ fsHouse: { year: 1990 } }).fsHouse, { sit: '', year: 1990, deg: null });
  assert.deepEqual(sanitizePrefs(null), {});
  assert.deepEqual(sanitizePrefs([1]), {});
  // 心得只留最新的 60 天
  const many = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [`2026-${String(Math.floor(i / 28) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}|`, `第${i}`]));
  const kept = Object.keys(sanitizePrefs({ tarotDailyNotes: many }).tarotDailyNotes);
  assert.equal(kept.length, 60);
  assert.equal(kept[0], '2026-03-14|');
  // 從手機讀：沒存過的鍵（null）不放
  const store = { lottoGame: 'dailycash', fsDoor: 'right' };
  assert.deepEqual(collectPrefs((k) => store[k] ?? null), { fsDoor: 'right', lottoGame: 'dailycash' });
});

test('匯出：含各工具設定、不縮排；自己匯入一次檢查，讀不回來的筆數要講', () => {
  const me = person('王小明', { id: ID('a'), self: true });
  const state = { people: [me], history: [hist(HID(1), '2026-12-01T00:00:00Z')], settings: sanitizeSettings({ activeId: me.id, sect: 2 }), prefs: { srPlaces: { [me.id]: 'tokyo' }, fsDoor: 'left', bogus: 1 } };
  const out = backupText(state, { now: new Date('2026-12-09T07:30:00Z'), appVer: '2026.12.09-02' });
  assert.ok(!out.text.includes('\n'), '不縮排');
  assert.deepEqual(out.lost, { people: 0, history: 0 });
  assert.equal(out.bytes, enc.encode(out.text).length);
  const data = JSON.parse(out.text);
  assert.deepEqual([data.app, data.schema, data.exportedAt, data.appVer], ['star', 1, '2026-12-09T07:30:00.000Z', '2026.12.09-02']);
  assert.deepEqual(data.prefs, { srPlaces: { [me.id]: 'tokyo' }, fsDoor: 'left' });
  const back = validateBackup(data);
  assert.deepEqual(back.value.prefs, data.prefs);
  assert.deepEqual(back.value.people, [me]);
  // 手機上有一筆讀不回來的資料（例如舊版存壞的）：匯出照樣交檔，但要講少了幾筆
  const broken = backupText({ ...state, people: [me, { id: ID('b'), name: '壞掉的', raw: { year: 'x' } }], history: [...state.history, { type: 'nope' }] });
  assert.deepEqual(broken.lost, { people: 1, history: 1 });
});

test('照規則存到滿（50 人、300 筆、每筆細節 4KB）也匯入得了；舊版有縮排的大備份也行', async () => {
  const people = Array.from({ length: LIMITS.people }, (_, i) => person(`名字${String(i).padStart(2, '0')}`.slice(0, LIMITS.name), {
    fullName: '王小明明明', altNames: [{ kind: '藝名', name: '星命玄境一' }, { kind: '筆名', name: '星命玄境二' }, { kind: '常用名', name: '星命玄境三' }], gender: '男', bloodType: 'AB', birthOrder: 2,
  }));
  const history = Array.from({ length: LIMITS.history }, (_, i) => hist(HID(i), new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString(), {
    title: '題'.repeat(LIMITS.title), summary: '摘'.repeat(LIMITS.summary), detail: { q: '問'.repeat(1300) },
  }));
  assert.ok(history.every((h) => h.detail), '細節都在 4KB 以內、有存進去');
  const state = { people, history, settings: sanitizeSettings({ activeId: people[0].id }), prefs: {} };
  const out = backupText(state);
  assert.deepEqual(out.lost, { people: 0, history: 0 });
  assert.ok(out.bytes > 1024 * 1024, `存滿會超過舊版的 1MB 上限（${out.bytes}）：舊版會拒絕自己匯出的檔`);
  assert.ok(out.bytes * 3 < MAX_JSON_BYTES, `新的上限留三倍以上的餘裕（${out.bytes}）`);
  const r = await inspectFile(fileOf([out.text]));
  assert.equal(r.kind, 'backup');
  assert.equal(r.backup.value.people.length, LIMITS.people);
  assert.equal(r.backup.value.history.length, LIMITS.history);
  assert.equal(r.backup.skipped, 0);
  // 舊版匯出有縮排
  const pretty = JSON.stringify(exportData(state), null, 2);
  assert.ok(pretty.length < MAX_JSON_BYTES);
  assert.equal((await inspectFile(fileOf([pretty]))).kind, 'backup');
});

test('選到的檔：備份檔各種編碼、被截斷、照片、網頁、RTF、太大、空的，都有對應的說明', async () => {
  const text = backupOf({ people: [person('王小明', { id: ID('a') })], history: [], settings: {} });
  const ok = async (parts) => {
    const r = await inspectFile(fileOf(parts));
    assert.equal(r.kind, 'backup', r.error);
    assert.equal(r.backup.value.people[0].name, '王小明');
  };
  await ok([text]);
  await ok([Uint8Array.from([0xef, 0xbb, 0xbf]), text]);
  await ok([Uint8Array.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
  await ok([Buffer.from(text, 'utf16le')]);
  await ok([JSON.stringify(text)]);
  const err = async (parts, error, name) => assert.deepEqual(await inspectFile(fileOf(parts, name)), { kind: 'error', error });
  await err([text.slice(0, text.length - 20)], TEXT.truncated);
  await err([Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 0])], TEXT.photo, 'IMG_1234.JPG');
  await err([enc.encode('\0\0\0\x18ftypheic\0\0\0\0')], TEXT.photo, 'IMG_1234.HEIC');
  await err([enc.encode('\0\0\0\x18ftypqt  \0\0\0\0')], TEXT.video, 'IMG_1234.MOV');
  await err(['%PDF-1.4 ...'], TEXT.pdf);
  await err(['<!doctype html><title>404</title>'], TEXT.html);
  await err(['{\\rtf1\\ansi{"app":"star"}}'], TEXT.rtf);
  await err(['這是一段筆記'], TEXT.unknown, '筆記.txt');
  await err(['{"app":"other","schema":1}'], TEXT.notStar);
  await err([], TEXT.empty);
  await err([' '.repeat(10)], TEXT.empty);
  await err([new Uint8Array(MAX_JSON_BYTES + 1).fill(0x20).fill(0x7b, 0, 1)], TEXT.tooBig);
  assert.deepEqual(await inspectFile(null), { kind: 'error', error: TEXT.empty });
});

test('讀不到檔（iCloud 沒下載完、被移走、被擋）：說要怎麼辦，不是一聲不響', async () => {
  const failing = (name) => ({
    size: 100,
    slice: () => ({ stream: () => { throw Object.assign(new Error('The I/O read operation failed.'), { name }); } }),
  });
  assert.deepEqual(await inspectFile(failing('NotReadableError')), { kind: 'error', error: TEXT.notReadable });
  assert.deepEqual(await inspectFile(failing('NotFoundError')), { kind: 'error', error: TEXT.notFound });
  assert.deepEqual(await inspectFile(failing('SecurityError')), { kind: 'error', error: TEXT.blocked });
  assert.deepEqual(await inspectFile(failing('TypeError')), { kind: 'error', error: TEXT.readFailed });
  assert.equal(readErrorText(null), TEXT.readFailed);
  assert.equal(readErrorText(Object.assign(new Error('zip 壞了'), { name: 'ZipError' })), 'zip 壞了');
});

test('zip：牌組圖用到才解；裡面有備份檔也找得到；Mac 夾帶的檔不算', async () => {
  const backup = backupOf({ people: [person('王小明', { id: ID('a') })], history: [], settings: {} });
  const blob = new Blob(zipStore([
    { name: 'deck/愚者.jpg', data: Uint8Array.from([0xff, 0xd8, 0xff, 1]) },
    { name: 'deck/IMG_1234.PNG', data: Uint8Array.from([0x89, 0x50]) },
    { name: '__MACOSX/deck/._愚者.jpg', data: enc.encode('junk') },
    { name: 'notes.txt', data: enc.encode('x') },
    { name: 'other.json', data: enc.encode('{"app":"other"}') },
    { name: 'star-backup.json', data: enc.encode(backup) },
  ]));
  const r = await inspectFile(new File([blob], 'star-tarot-deck-20261209.zip'));
  assert.equal(r.kind, 'zip');
  assert.equal(r.backup.value.people[0].name, '王小明', '第一個 .json 不是備份檔，繼續找下一個');
  assert.deepEqual(r.cards.map((c) => [c.name, c.match]), [['愚者.jpg', { id: 'major-0' }], ['IMG_1234.PNG', null]]);
  assert.equal(r.other, 1);
  const img = await r.cards[0].load();
  assert.equal(img.type, 'image/jpeg');
  assert.equal(img.size, 4);
  assert.equal((await r.cards[1].load()).type, 'image/png');
  // 只有一個不是備份的 .json：說它不是備份檔
  const notStar = new Blob(zipStore([{ name: 'a.json', data: enc.encode('{"app":"other"}') }]));
  assert.deepEqual(await inspectFile(new File([notStar], 'a.zip')), { kind: 'error', error: TEXT.notStar });
  const nothing = new Blob(zipStore([{ name: 'a.txt', data: enc.encode('x') }]));
  assert.deepEqual(await inspectFile(new File([nothing], 'a.zip')), { kind: 'error', error: TEXT.zipEmpty });
  const cut = new Blob(zipStore([{ name: 'a.jpg', data: new Uint8Array(100) }]));
  const broken = await inspectFile(new File([cut.slice(0, 80)], 'a.zip'));
  assert.equal(broken.kind, 'error');
  assert.match(broken.error, /zip 檔不完整/);
});

test('合併：名單快滿時數字要對（手機 49 人＋備份 5 人＝只加得進 1 人，其他 4 人列名字）', () => {
  const local = Array.from({ length: 49 }, (_, i) => person(`本機${i}`, { birthOrder: 0, raw: { ...raw, day: String((i % 28) + 1), month: String((i % 12) + 1) } }));
  const incoming = ['甲', '乙', '丙', '丁', '戊'].map((n, i) => person(n, { raw: { ...raw, year: String(60 + i) } }));
  const plan = planImport({ people: local, history: [], settings: {} }, { people: incoming, history: [], settings: {} }, 'merge');
  assert.equal(plan.state.people.length, LIMITS.people);
  assert.deepEqual(plan.people.added, ['甲']);
  assert.deepEqual(plan.people.full, ['乙', '丙', '丁', '戊']);
  assert.match(resultText(plan), /^已匯入：名單 1 人、紀錄 0 筆；名單已滿，4 人沒有加進來（乙、丙、丁…）$/);
  assert.match(planText(plan), /名單最多 50 人，4 人加不進來（乙、丙、丁…）/);
});

test('合併：同一個人（代號不同、民國西元寫法不同）不會變兩個，紀錄改掛到手機上的那個人', () => {
  const mine = person('王小明', { id: ID('a'), self: true });
  const theirs = person('王小明', { id: ID('b'), self: true, raw: { ...raw, era: 'ad', year: '1990' } });
  const mom = person('陳美玲', { id: ID('c'), gender: '女', raw: { ...raw, year: '50' } });
  const h1 = hist(HID(1), '2026-12-01T00:00:00Z', { personId: ID('b') });
  const h2 = hist(HID(2), '2026-12-02T00:00:00Z', { personId: ID('c') });
  const plan = planImport({ people: [mine], history: [], settings: { activeId: mine.id } }, { people: [theirs, mom], history: [h1, h2], settings: { activeId: ID('b') } }, 'merge');
  assert.deepEqual(plan.state.people.map((p) => p.name), ['王小明', '陳美玲']);
  assert.deepEqual(plan.people.same, ['王小明']);
  assert.deepEqual(plan.people.added, ['陳美玲']);
  assert.deepEqual(plan.state.history.map((h) => [h.id, h.personId]), [[HID(2), ID('c')], [HID(1), ID('a')]]);
  assert.equal(plan.idMap.get(ID('b')), ID('a'));
  assert.equal(plan.state.settings.activeId, ID('a'));
  assert.equal(planText(plan), '合併：新增名單 1 人、紀錄 2 筆；1 人手機上已經有（王小明），保留手機上的。');
  assert.equal(resultText(plan), '已匯入：名單 1 人、紀錄 2 筆；1 人手機上已經有，保留手機上的');
  // 再匯入一次同一個檔：什麼都不會多
  const again = planImport(plan.state, { people: [theirs, mom], history: [h1, h2], settings: {} }, 'merge');
  assert.deepEqual([again.people.added.length, again.people.same.length, again.history.added, again.history.same], [0, 2, 0, 2]);
  assert.equal(again.state.people.length, 2);
  assert.equal(again.state.history.length, 2);
});

test('合併：只能有一個「我」；不同的人只是生日一樣不算同一個人', () => {
  const me = person('王小明', { id: ID('a'), self: true });
  const other = person('林小華', { id: ID('d'), self: true });
  const plan = planImport({ people: [me], history: [], settings: {} }, { people: [other], history: [], settings: {} }, 'merge');
  assert.deepEqual(plan.state.people.map((p) => [p.name, p.self]), [['王小明', true], ['林小華', false]]);
  const fresh = planImport({ people: [], history: [], settings: {} }, { people: [other, { ...me, id: ID('e') }], history: [], settings: {} }, 'merge');
  assert.deepEqual(fresh.state.people.map((p) => p.self), [true, false], '新手機：第一個「我」保留');
});

test('合併：手機上的紀錄一筆都不丟；備份檔的從新的開始補到 300 筆', () => {
  const local = Array.from({ length: LIMITS.history - 1 }, (_, i) => hist(HID(i), new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString()));
  const incoming = Array.from({ length: 5 }, (_, i) => hist(HID(1000 + i), new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString()));
  const plan = planImport({ people: [], history: local, settings: {} }, { people: [], history: incoming, settings: {} }, 'merge');
  assert.equal(plan.state.history.length, LIMITS.history);
  assert.ok(local.every((h) => plan.state.history.some((x) => x.id === h.id)), '手機上的都在');
  assert.equal(plan.state.history[0].id, HID(1004), '補進來的是最新的一筆，排最前面');
  assert.deepEqual([plan.history.added, plan.history.dropped], [1, 4]);
  assert.match(resultText(plan), /紀錄已滿 300 筆，較舊的 4 筆沒有匯入/);
  assert.match(planText(plan), /備份檔較舊的 4 筆放不下/);
});

test('合併：新手機用備份檔的設定；已經在用的手機保留自己的設定', () => {
  const me = person('王小明', { id: ID('a') });
  const inc = { people: [me], history: [], settings: { activeId: me.id, sect: 2, motion: 'off', ziweiSchool: 'zhongzhou' } };
  const fresh = planImport({ people: [], history: [], settings: sanitizeSettings(null) }, inc, 'merge');
  assert.deepEqual([fresh.fresh, fresh.state.settings.sect, fresh.state.settings.motion, fresh.state.settings.activeId], [true, 2, 'off', me.id]);
  const used = planImport({ people: [person('林小華', { id: ID('d') })], history: [], settings: sanitizeSettings({ activeId: ID('d') }) }, inc, 'merge');
  assert.deepEqual([used.fresh, used.state.settings.sect, used.state.settings.motion, used.state.settings.activeId], [false, 1, 'full', ID('d')]);
  // 手機上選的人不在了：用備份檔選的人（換成手機上的代號），再不行就第一個
  const lost = planImport({ people: [], history: [hist(HID(1), '2026-01-01T00:00:00Z')], settings: sanitizeSettings({ activeId: ID('z') }) }, inc, 'merge');
  assert.equal(lost.state.settings.activeId, me.id);
  const none = planImport({ people: [], history: [], settings: {} }, { people: [], history: [], settings: {} }, 'merge');
  assert.equal(none.state.settings.activeId, null);
});

test('全部取代：整份換成備份檔的，先講手機上會刪掉幾人、幾筆', () => {
  const mine = [person('林小華', { id: ID('d') }), person('王小明', { id: ID('a') })];
  const theirs = [person('王小明', { id: ID('a'), self: true }), person('陳美玲', { id: ID('c'), self: true })];
  const plan = planImport(
    { people: mine, history: [hist(HID(1), '2026-01-01T00:00:00Z'), hist(HID(2), '2026-01-02T00:00:00Z')], settings: sanitizeSettings({ activeId: ID('d'), sect: 2 }) },
    { people: theirs, history: [hist(HID(2), '2026-01-02T00:00:00Z')], settings: sanitizeSettings({ activeId: ID('x') }) },
    'replace',
  );
  assert.deepEqual(plan.state.people.map((p) => [p.name, p.self]), [['王小明', true], ['陳美玲', false]]);
  assert.deepEqual(plan.removed, { people: 1, history: 1 });
  assert.equal(plan.state.settings.sect, 1);
  assert.equal(plan.state.settings.activeId, ID('a'), '備份檔選的人不在名單：選第一個');
  assert.match(planText(plan), /^全部取代：.+名單 2 人、紀錄 1 筆）；手機上另外的 1 人、1 筆紀錄會刪掉。$/);
  assert.equal(resultText(plan), '已匯入：名單 2 人、紀錄 1 筆');
  const clean = planImport({ people: [], history: [], settings: {} }, { people: theirs, history: [], settings: {} }, 'replace');
  assert.doesNotMatch(planText(clean), /會刪掉/);
});

test('工具設定：新手機整份用備份的；已經在用的只補沒有的；依人存的換成手機上的代號、手機上的同一筆不蓋掉', () => {
  const a = ID('a');
  const b = ID('b');
  const c = ID('c');
  const incoming = { lottoGame: 'dailycash', fsHouse: { sit: '子', year: 2001 }, srPlaces: { [b]: 'newyork', [c]: 'london' }, tarotDailyNotes: { [`2026-12-09|${b}`]: '備份的', [`2026-12-08|${b}`]: '備份的前一天' } };
  const idMap = new Map([[b, a], [c, c]]);
  const fresh = planPrefs({}, incoming, { mode: 'merge', fresh: true, idMap });
  assert.deepEqual(fresh.srPlaces, { [a]: 'newyork', [c]: 'london' });
  assert.deepEqual(Object.keys(fresh.tarotDailyNotes), [`2026-12-09|${a}`, `2026-12-08|${a}`]);
  const local = { lottoGame: 'lotto649', srPlaces: { [a]: 'tokyo' }, tarotDailyNotes: { [`2026-12-09|${a}`]: '手機上的' } };
  const used = planPrefs(local, incoming, { mode: 'merge', fresh: false, idMap });
  assert.equal(used.lottoGame, undefined, '手機上選過的彩券不動');
  assert.deepEqual(used.fsHouse, { sit: '子', year: 2001, deg: null }, '手機上沒有的宅盤用備份的');
  assert.deepEqual(used.srPlaces, { [a]: 'tokyo', [c]: 'london' });
  assert.deepEqual(used.tarotDailyNotes, { [`2026-12-09|${a}`]: '手機上的', [`2026-12-08|${a}`]: '備份的前一天' });
  // 備份檔的都已經在手機上了：不用寫
  assert.deepEqual(planPrefs({ srPlaces: { [a]: 'tokyo' } }, { srPlaces: { [b]: 'osaka' } }, { mode: 'merge', fresh: false, idMap }), {});
  const replace = planPrefs(local, incoming, { mode: 'replace', fresh: true, idMap: new Map() });
  assert.equal(replace.lottoGame, 'dailycash');
  assert.deepEqual(replace.srPlaces, { [b]: 'newyork', [c]: 'london' });
});

test('準度紀錄：備份檔帶得走；合併時逐天補、手機上記過的那天不蓋；別人的紀錄留在別人的代號，不會混成我的', () => {
  const me = ID('a');
  const old = ID('b'); // 同一個人在舊手機上的代號
  const other = ID('c');
  const day = (n) => `2026-12-${String(n).padStart(2, '0')}`;
  const log = { [`${day(9)}|${old}`]: 1, [`${day(8)}|${old}`]: -1, [`${day(8)}|${other}`]: 0, [`2026-02-30|${old}`]: 1, [`${day(7)}|${old}`]: 5 };
  assert.ok(PREF_KEYS.includes('dayLog'));
  const saved = collectPrefs((k) => (k === 'dayLog' ? log : null)).dayLog;
  assert.deepEqual(saved, { [`${day(9)}|${old}`]: 1, [`${day(8)}|${old}`]: -1, [`${day(8)}|${other}`]: 0 }, '沒有這一天、評分不對的不帶');
  const back = validateBackup(JSON.parse(backupText({ people: [], history: [], settings: {}, prefs: { dayLog: log } }).text));
  assert.deepEqual(back.value.prefs.dayLog, saved);
  const idMap = new Map([[old, me], [other, other]]);
  const merged = planPrefs({ dayLog: { [`${day(9)}|${me}`]: 0 } }, { dayLog: log }, { mode: 'merge', fresh: false, idMap }).dayLog;
  assert.deepEqual(merged, { [`${day(9)}|${me}`]: 0, [`${day(8)}|${me}`]: -1, [`${day(8)}|${other}`]: 0 });
});

test('預覽文字：匯出時間、人數、略過的名字', () => {
  const me = person('王小明', { self: true });
  const v = validateBackup({ app: 'star', schema: 1, exportedAt: new Date(2026, 11, 9, 15, 30).toISOString(), people: [me, person('陳美玲'), { name: '壞掉的' }], history: [hist(HID(1), '2026-01-01T00:00:00Z')], prefs: { fsDoor: 'left', lottoGame: 'dailycash' } });
  const d = describeBackup(v);
  assert.equal(d.summary, '2026/12/9 15:30 匯出・名單 2 人・紀錄 1 筆・工具設定 2 項');
  assert.equal(d.people, '名單：王小明（我）、陳美玲');
  // 名字本來就叫「我」：不寫成「我（我）」
  assert.equal(describeBackup(validateBackup({ app: 'star', schema: 1, people: [person('我', { self: true })] })).people, '名單：我');
  assert.equal(d.skipped, '有 1 筆格式不正確，會略過（壞掉的）');
  const bare = describeBackup(validateBackup({ app: 'star', schema: 1 }));
  assert.deepEqual(bare, { summary: '名單 0 人・紀錄 0 筆', people: '', skipped: '' });
  const plan = planImport({ people: [], history: [], settings: {} }, v.value, 'merge');
  assert.equal(resultText(plan, { skipped: 1, prefs: { written: 2, failed: 1 } }), '已匯入：名單 2 人、紀錄 1 筆、工具設定 2 項；略過 1 筆格式不正確的資料；1 項工具設定沒存進手機（空間不足）');
});

test('合併：手機上的人沒寫喜好筆記、備份檔有寫，筆記補上；手機上寫過的照舊以手機為準（#284）', () => {
  // 換手機時先手動加了媽媽再匯入：以前整筆以手機為準，備份檔裡寫給媽媽的筆記就默默不見了
  const momHere = person('陳美玲', { id: ID('a'), gender: '女' });
  const momThere = person('陳美玲', { id: ID('b'), gender: '女', note: '喜歡蘭花；不吃辣' });
  const plan = planImport({ people: [momHere], history: [], settings: {} }, { people: [momThere], history: [], settings: {} }, 'merge');
  assert.deepEqual(plan.state.people.map((p) => [p.id, p.note]), [[ID('a'), '喜歡蘭花；不吃辣']]);
  assert.deepEqual(plan.people.same, ['陳美玲']);
  // 手機上寫過的：不被備份檔蓋掉
  const written = person('陳美玲', { id: ID('a'), gender: '女', note: '最近在學太極拳' });
  const keep = planImport({ people: [written], history: [], settings: {} }, { people: [momThere], history: [], settings: {} }, 'merge');
  assert.equal(keep.state.people[0].note, '最近在學太極拳');
  // 傳進來的手機名單不被改動（畫面先拿計畫顯示預覽，使用者按了才寫）
  assert.ok(!('note' in momHere));
  // 匯出再讀回來：筆記照樣在
  const back = validateBackup(JSON.parse(backupOf({ people: [momThere], history: [], settings: {}, prefs: {} })));
  assert.equal(back.value.people[0].note, '喜歡蘭花；不吃辣');
});
