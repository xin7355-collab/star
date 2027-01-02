// 排盤設定（2027-01-02 使用者：「派別切換看不是很懂」）：面板上每一項寫「名單上誰會不一樣」。
// 這裡不信那句話的算法，拿兩種設定各排一次盤來對：說會不一樣的人，盤真的不一樣；說「選哪個都一樣」的人，盤真的一樣。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, chartKey } from '../js/core/bazi.js';
import { impactOf, settingNotes } from '../js/core/chart-settings.js';
import { kinOf, sealOf } from '../js/core/maya-kin.js';
import { sanitizeSettings } from '../js/core/records.js';
import { CHART_SETTINGS, changedSettings, changedText, defaultsOf, optionName, resettable, settingAsk, valuesOf } from '../js/core/schools.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { TZ, crowd } from './helpers/people.js';

const TAIPEI = { lat: 25.033, lon: 121.565 };
const inputOf = (y, m, d, h, mi, place = TAIPEI) => ({ date: { y, m, d }, time: h === null ? null : { h, mi }, tz: TZ, place: h === null ? null : place, fold: null });
const who = (name, ...a) => ({ name, input: inputOf(...a) });

// 虛構的日子：立春和過年前後（2026 立春 2/4、過年 2/17；1990 過年 1/27、立春 2/4；2000 立春 2/4、過年 2/5）加上平常日子
const DATES = [[2026, 2, 3], [2026, 2, 4], [2026, 2, 10], [2026, 2, 16], [2026, 2, 17], [1990, 1, 26], [1990, 1, 27], [1990, 1, 30], [1990, 2, 3], [1990, 2, 4], [1990, 2, 5],
  [2000, 2, 4], [2000, 2, 5], [1985, 2, 10], [1962, 11, 20], [1991, 6, 18], [1988, 3, 3], [2011, 9, 9]];
// 時辰交界、晚上 11 點前後、立春交接那一刻前後（2026 是凌晨 4 點多、1990 是上午 10 點多、2000 是晚上 8 點多）
const TIMES = [[0, 5], [0, 10], [2, 30], [4, 5], [6, 20], [9, 0], [10, 20], [10, 58], [11, 2], [20, 45], [22, 50], [23, 2], [23, 30], [23, 50]];
const SWEEP = DATES.flatMap((d) => TIMES.map((t) => inputOf(...d, ...t)));
const pillars = (input, o) => chartKey(buildBazi({ ...input, animalYear: 'normal' }, o).pillars);
const zodiac = (input, rule, solarTime) => buildBazi({ ...input, animalYear: rule }, { solarTime }).zodiac.name;
const ziweiKey = (input, o) => {
  const z = buildZiwei(input, { gender: '女', ...o });
  return z.fiveElementsClass + z.palaces.map((p) => `${p.name}${p.stem}${p.branch}:${p.major.map((s) => s.name + s.mutagen).join('')}/${p.minor.map((s) => s.name + (s.mutagen || '')).join('')}`).join('|');
};

test('七項的預設就是沒存過設定的人拿到的那一組，每個選項都是存得進去的值；排盤會用到的設定一項都沒漏', () => {
  const fresh = sanitizeSettings({});
  for (const it of CHART_SETTINGS) {
    assert.equal(String(fresh[it.key]), it.options[0].value, `${it.ask} 的第一個選項不是預設`);
    assert.match(it.options[0].label, /（預設）$/, `${it.ask} 的預設沒標出來`);
    assert.equal(it.options.filter((o) => o.label.includes('預設')).length, 1);
    for (const o of it.options) {
      const value = it.number ? Number(o.value) : o.value;
      assert.equal(sanitizeSettings({ [it.key]: value })[it.key], value, `${it.ask}「${o.label}」存不進去`);
    }
  }
  assert.deepEqual(CHART_SETTINGS.map((it) => it.key).sort(), Object.keys(fresh).filter((k) => !['activeId', 'motion', 'openProcess'].includes(k)).sort());
  // 畫面上的名字只有這一份：別的地方請人去改設定時用 settingAsk／optionName，才不會叫人找不存在的選項
  assert.equal(settingAsk('sect'), '晚上 11 點後出生，算哪一天');
  assert.deepEqual([optionName('sect', 1), optionName('sect', 2), optionName('ziweiYear', 'exact'), optionName('solarTime', 'true')], ['算隔天', '算當天', '立春換', '照出生地校正']);
});

test('和預設不同的有哪幾項；「改回預設」不碰生肖（為了孩子屬什麼特地改的人，按一下不會又變回去），復原存得回原樣', () => {
  const mine = sanitizeSettings({ animalYear: 'exact', sect: 2, solarTime: 'true', ziweiYear: 'exact', ziweiSchool: 'zhongzhou', motion: 'lite' });
  assert.equal(changedText(mine), '生肖（立春換）、晚上 11 點後出生（算當天）、出生時間（照出生地校正）、紫微換年（立春換）、紫微派別（中州派）');
  const fix = resettable(mine);
  assert.deepEqual(fix.map((it) => it.key), ['sect', 'solarTime', 'ziweiYear', 'ziweiSchool']);
  const before = valuesOf(mine, fix);
  assert.deepEqual(before, { sect: 2, solarTime: 'true', ziweiYear: 'exact', ziweiSchool: 'zhongzhou' });
  const after = { ...mine, ...defaultsOf(fix) };
  assert.deepEqual(after, sanitizeSettings(after), '改回預設存的值要和存檔認得的型別一樣（晚上 11 點那一項是數字）');
  assert.deepEqual(changedSettings(after).map((it) => it.key), ['animalYear']);
  assert.equal(after.motion, 'lite', '不是排盤的設定不能被動到');
  assert.deepEqual({ ...after, ...before }, mine);
  assert.deepEqual([changedSettings(sanitizeSettings({})).length, changedText(sanitizeSettings({})), resettable(sanitizeSettings({ animalYear: 'exact' })).length], [0, '', 0]);
});

test('生肖：說會不一樣的人，兩種算法排出來真的不同生肖、兩個答案都對；沒點名的人兩種一樣', () => {
  let hit = 0;
  for (const input of SWEEP) {
    const im = impactOf({ name: 'x', input });
    const real = ['standard', 'true'].some((st) => zodiac(input, 'normal', st) !== zodiac(input, 'exact', st));
    assert.equal(!!im.animal, real, JSON.stringify(input));
    if (im.animal && zodiac(input, 'normal') !== zodiac(input, 'exact')) { hit += 1; assert.deepEqual(im.animal, { folk: zodiac(input, 'normal'), solar: zodiac(input, 'exact') }); }
  }
  assert.ok(hit >= 30, `立春和過年中間的樣本太少（${hit}）`);
  // 沒填時間、出生那天就是立春：兩種都有可能，不寫死
  assert.deepEqual(impactOf({ name: 'x', input: inputOf(2026, 2, 4, null) }).animal, { byHour: true });
  assert.deepEqual(impactOf({ name: 'x', input: inputOf(2026, 2, 10, null) }).animal, { folk: '蛇', solar: '馬' });
  assert.equal(impactOf({ name: 'x', input: inputOf(1988, 3, 3, null) }).animal, null);
});

test('晚上 11 點後：說會不一樣的人，算隔天和算當天的日柱真的不同；沒點名的人兩種一樣。校正前後只有一邊過 11 點的也照實講', () => {
  let hit = 0;
  for (const input of SWEEP) {
    const im = impactOf({ name: 'x', input });
    const by = Object.fromEntries(['standard', 'true'].map((st) => [st, pillars(input, { sect: 1, solarTime: st }) !== pillars(input, { sect: 2, solarTime: st })]));
    assert.equal(!!im.late, by.standard || by.true, JSON.stringify(input));
    if (im.late) { hit += 1; assert.equal(im.late.only, by.standard === by.true ? '' : by.standard ? 'standard' : 'true', JSON.stringify(input)); }
  }
  assert.ok(hit >= 30);
  // 2 月的校正是往前十幾分鐘：23:02 校正後是 22 點多，只有不校正時才算晚上 11 點後
  assert.deepEqual(impactOf(who('阿夜', 2026, 2, 10, 23, 2)).late, { at: '23:02', fixed: '22:54', only: 'standard' });
  assert.deepEqual(impactOf(who('阿夜', 1991, 6, 18, 23, 30)).late, { at: '23:30', fixed: '', only: '' });
  // 沒填出生地就沒有校正這回事
  assert.deepEqual(impactOf({ name: 'x', input: inputOf(2026, 2, 10, 23, 2, null) }).late, { at: '23:02', fixed: '', only: '' });
});

test('出生時間校正：說會不一樣的人，四柱真的不同；沒點名的人四柱、紫微都一樣——整點出生（09:00）校正後會掉到前一個時辰', () => {
  let hit = 0;
  for (const input of SWEEP) {
    const im = impactOf({ name: 'x', input });
    const real = [1, 2].some((sect) => pillars(input, { sect, solarTime: 'standard' }) !== pillars(input, { sect, solarTime: 'true' }));
    assert.equal(!!im.solar, real, JSON.stringify(input));
    if (real) hit += 1;
    else if (input.date.d % 3 === 0) for (const sect of [1, 2]) assert.equal(ziweiKey(input, { sect, solarTime: 'standard' }), ziweiKey(input, { sect, solarTime: 'true' }), `四柱一樣、紫微卻不同 ${JSON.stringify(input)}`);
  }
  assert.ok(hit >= 20, `校正後會換的樣本太少（${hit}）`);
  assert.deepEqual(impactOf(who('爸爸', 1960, 3, 10, 9, 0)).solar, { from: '09:00', to: '08:55', fromZhi: '巳', toZhi: '辰' });
  // 72 位平常時間出生的虛構人物（6:20、14:00、10:00、19:45、2:30）沒有一個會換：這一項對大多數人沒差
  assert.equal(Array.from({ length: 72 }, (_, k) => crowd(k)).filter((c) => impactOf({ name: 'x', input: { date: c.date, time: c.time, tz: TZ, place: TAIPEI, fold: null } }).solar).length, 0);
});

test('半夜 12 點前後出生：校正後還是子時，選「算當天」時日柱卻差一天，不能跟他說「選哪個都一樣」；節氣不受校正影響', () => {
  // 2 月的校正是往前七、八分鐘：00:05 變成前一天 23:57
  const input = inputOf(2026, 2, 10, 0, 5);
  assert.equal(pillars(input, { sect: 1, solarTime: 'standard' }), pillars(input, { sect: 1, solarTime: 'true' }), '算隔天時兩邊是同一天');
  assert.notEqual(pillars(input, { sect: 2, solarTime: 'standard' }), pillars(input, { sect: 2, solarTime: 'true' }));
  const im = impactOf({ name: '小子', input });
  assert.deepEqual(im.solar, { from: '00:05', to: '23:57', fromZhi: '子', toZhi: '子' });
  assert.equal(settingNotes([im]).solarTime.who, '名單上會不一樣的：小子（00:05 校正成 23:57，跨過半夜 12 點）。');
  // 2026 年立春在 2/4 凌晨 4 點多：交接前後一小時裡每一分鐘出生的人，校正前後年柱、月柱都在同一刻換——所以「時辰沒換、日子沒換，盤就一樣」站得住
  for (let t = 3 * 60 + 10; t < 5 * 60; t += 1) {
    const at = inputOf(2026, 2, 4, Math.floor(t / 60), t % 60);
    assert.equal(pillars(at, { solarTime: 'standard' }), pillars(at, { solarTime: 'true' }), `${t}`);
    assert.equal(impactOf({ name: 'x', input: at }).solar, null);
  }
});

test('紫微換年：說會不一樣的人，過年換和立春換排出來的紫微盤真的不同；沒點名的人不管另外兩項怎麼選都一樣', () => {
  let hit = 0;
  const near = SWEEP.filter((x) => x.date.m <= 2 && [0, 2, 4, 9, 10, 20, 23].includes(x.time.h));
  for (const input of near) {
    const im = impactOf({ name: 'x', input });
    const real = [1, 2].some((sect) => ['standard', 'true'].some((solarTime) => ziweiKey(input, { sect, solarTime, yearDivide: 'normal' }) !== ziweiKey(input, { sect, solarTime, yearDivide: 'exact' })));
    assert.equal(im.ziweiYear, real, JSON.stringify(input));
    if (real) hit += 1;
  }
  assert.ok(hit >= 20 && hit < near.length, `樣本不夠（${hit}／${near.length}）`);
  // 紫微看日不看幾點：2026/2/4 凌晨 2 點半（立春交接前）八字還是蛇年、生肖兩種一樣，紫微改立春換年卻已經換盤
  const dawn = impactOf({ name: 'x', input: inputOf(2026, 2, 4, 2, 30) });
  assert.deepEqual([dawn.animal, dawn.ziweiYear], [null, true]);
  // 反過來：1990/2/4 上午 9 點（交接前）八字還是蛇年、生肖兩種不同，紫微那天已經算馬年、兩種一樣
  const morning = impactOf({ name: 'x', input: inputOf(1990, 2, 4, 9, 0) });
  assert.deepEqual([morning.animal, morning.ziweiYear], [{ folk: '馬', solar: '蛇' }, false]);
  // 沒填出生時間排不出紫微：不點名
  assert.equal(impactOf({ name: 'x', input: inputOf(2026, 2, 10, null) }).ziweiYear, false);
});

test('瑪雅曆：兩種算法每個人的印記都不同；1960/3～1964/2 出生的人圖騰剛好一樣（只有調性不同），所以講「印記」不講「圖騰」', () => {
  for (let y = 1930; y <= 2030; y += 1) {
    for (const [m, d] of [[1, 15], [3, 1], [7, 26], [12, 31]]) assert.notEqual(kinOf({ y, m, d }), kinOf({ y, m, d }, 'traditional'), `${y}-${m}-${d}`);
  }
  const mom = { y: 1962, m: 11, d: 20 };
  assert.equal(sealOf(kinOf(mom)), sealOf(kinOf(mom, 'traditional')));
  assert.doesNotMatch(settingNotes([impactOf({ name: '媽媽', input: inputOf(1962, 11, 20, 9, 0) })], { viewing: '媽媽' }).mayaCount.text, /圖騰/);
});

test('每一項底下那一句：點名會不一樣的人和兩個答案；沒有人不一樣就直說，不叫人猜', () => {
  const list = [who('我', 1990, 8, 15, 6, 20), who('小芽', 2026, 2, 10, 10, 0), who('阿夜', 1991, 6, 18, 23, 30), who('爸爸', 1960, 3, 10, 9, 0),
    { name: '阿傑', input: inputOf(1988, 3, 3, null) }, { ...who('老二', 1995, 5, 5, 9, 30), birthOrder: 2 }, { name: '立春生', input: inputOf(2026, 2, 4, null) },
    { name: '沒地', input: inputOf(1992, 3, 9, 14, 30, null) }, { name: '沒生日', input: null }];
  const n = settingNotes(list.map(impactOf), { viewing: '小芽' });
  assert.equal(n.animalYear.who, '名單上會不一樣的：小芽（過年換屬蛇、立春換屬馬）。立春生出生那天就是立春、沒填出生時間，兩種都有可能。');
  assert.match(n.animalYear.text, /^跟著換的有：犯太歲、沖生肖的日子、貴人生肖、家人和配對合不合。命盤不會變。$/);
  assert.equal(n.sect.who, '名單上會不一樣的：阿夜（23:30 出生）。');
  assert.equal(n.solarTime.who, '名單上會不一樣的：爸爸（09:00 校正成 08:55，巳時變辰時）。');
  assert.match(n.solarTime.text, /^八字和紫微跟著換。校正是照出生地的經度和季節調整（真太陽時）.*沒地沒填出生地，不校正。$/);
  assert.equal(n.ziweiYear.who, '名單上會不一樣的：小芽。');
  assert.match(n.ziweiYear.text, /^改成立春，紫微盤幾乎整張換（四化、大限順逆、五行局一定換，主星位置多半跟著換）.*只是想換生肖，改最上面那一項就好，這裡不用動。$/);
  assert.match(n.mayaCount.text, /^每個人的印記都會換：小芽用 13 月亮曆是「KIN 63 光譜藍夜」，用傳統馬雅曆是「KIN 19 韻律藍風暴」。/);
  assert.equal(n.twinMethod.who, '名單上有填出生順序的：老二（第 2 個出生）。');
  assert.equal(n.ziweiSchool.who, '');

  // 沒有人受影響的名單：四項都直說選哪個都一樣、用不到
  const plain = settingNotes([who('我', 1990, 8, 15, 6, 20), { name: '阿傑', input: inputOf(1988, 3, 3, null) }].map(impactOf), { viewing: '我' });
  assert.deepEqual(['animalYear', 'sect', 'solarTime', 'ziweiYear', 'twinMethod', 'ziweiSchool'].map((k) => plain[k].who), ['', '', '', '', '', '']);
  assert.equal(plain.animalYear.text, '名單上沒有人在立春（2/4 前後）和過年中間出生：選哪個都一樣。');
  assert.match(plain.sect.text, /^名單上沒有人在晚上 11 點後出生：每個人的命盤選哪個都一樣。/);
  assert.match(plain.solarTime.text, /^名單上的人校正後四柱都一樣：選哪個，八字和紫微都不變。/);
  assert.equal(plain.ziweiYear.text, '名單上沒有人的紫微會因為這一項不一樣：選哪個都一樣。要在立春和過年中間出生、有填出生時間的人才會不一樣：改成立春，紫微盤幾乎整張換（四化、大限順逆、五行局一定換，主星位置多半跟著換）；一般的紫微軟體和老師都照過年排。');
  assert.match(plain.twinMethod.text, /^名單上沒有人填出生順序：用不到。/);
  // 名單是空的、或沒有人填時間：不會壞，也不舉例
  const empty = settingNotes([]);
  assert.equal(empty.mayaCount.text.startsWith('每個人的印記都會換。'), true);
  assert.match(empty.solarTime.text, /^名單上沒有人同時填了出生時間和出生地：用不到。/);
  // 校正前後只有一邊過晚上 11 點的人：寫明是哪一種才算
  assert.equal(settingNotes([impactOf(who('阿夜', 2026, 2, 10, 23, 2))]).sect.who, '名單上會不一樣的：阿夜（23:02 出生，照出生地校正成 22:54 就不算）。');
});
