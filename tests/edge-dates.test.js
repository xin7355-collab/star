// 日期範圍的兩端（西元 1900～2100、農曆 1900～2099）和閏月：每個工具都要算得出來或清楚說明為什麼不行，不能丟例外。
// 這些情況平常用不到，換函式庫版本時最容易悄悄壞掉，所以用測試鎖住。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRaw } from '../js/ui/birthform.js';
import { buildNatal } from '../js/core/natal.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { lifePath } from '../js/core/numerology.js';
import { kinOf } from '../js/core/maya-kin.js';
import { solarToLunar, lunarToSolar, leapMonthOf, almanac } from '../js/core/calendar.js';

const TODAY = { y: 2026, m: 12, d: 1 };
const raw = (extra) => ({ calendar: 'solar', era: 'ad', leap: false, knowTime: true, placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null, ...extra });

test('最早（1900-01-01 凌晨）和最晚（2100-12-31 深夜）的生日：各工具都算得出來', () => {
  for (const r of [raw({ year: 1900, month: 1, day: 1, time: '00:30' }), raw({ year: 2100, month: 12, day: 31, time: '23:59' })]) {
    const tag = `${r.year}-${r.month}-${r.day}`;
    const read = readRaw(r);
    assert.ok(read.ok, `${tag} 讀不進來：${read.error}`);
    const input = read.value;
    assert.ok(buildNatal(input).ok, `${tag} 星盤`);
    assert.ok(buildBazi(input, { gender: '男', sect: 1, solarTime: 'standard', today: TODAY }).ok, `${tag} 八字`);
    assert.ok(buildZiwei(input, { gender: '男' }).ok, `${tag} 紫微`);
    assert.ok(lifePath(input.date).number >= 1, `${tag} 生命靈數`);
    assert.ok(kinOf(input.date) >= 1 && kinOf(input.date) <= 260, `${tag} 瑪雅 KIN`);
    assert.ok(almanac(input.date), `${tag} 農民曆`);
  }
});

test('1900 年農曆新年（1/31）以前：還是前一年（己亥）的臘月', () => {
  assert.equal(solarToLunar({ y: 1900, m: 1, d: 30 }).text, '己亥年（豬）臘月三十');
  assert.equal(solarToLunar({ y: 1900, m: 1, d: 31 }).text, '庚子年（鼠）正月初一');
  assert.deepEqual(lunarToSolar({ year: 1900, month: 1, day: 1 }), { ok: true, value: { y: 1900, m: 1, d: 31 } });
});

test('閏月：1900 年閏八月換算得出來；閏月只有 29 天時第 30 天要擋下並說明', () => {
  assert.equal(leapMonthOf(1900), 8);
  assert.deepEqual(lunarToSolar({ year: 1900, month: 8, day: 1, isLeap: true }), { ok: true, value: { y: 1900, m: 9, d: 24 } });
  assert.deepEqual(lunarToSolar({ year: 1900, month: 8, day: 30, isLeap: true }), { ok: false, error: '這個農曆月只有 29 天' });
  assert.deepEqual(lunarToSolar({ year: 2023, month: 2, day: 29, isLeap: true }), { ok: true, value: { y: 2023, m: 4, d: 19 } });
  assert.deepEqual(lunarToSolar({ year: 2023, month: 2, day: 30, isLeap: true }), { ok: false, error: '這個農曆月只有 29 天' });
  assert.match(lunarToSolar({ year: 2023, month: 3, day: 1, isLeap: true }).error, /閏的是 2 月/);
});

test('農曆範圍的尾端：2099 年臘月三十換到 2100-02-08；農曆 2100 年超出範圍並說明', () => {
  assert.deepEqual(lunarToSolar({ year: 2099, month: 12, day: 30 }), { ok: true, value: { y: 2100, m: 2, d: 8 } });
  assert.deepEqual(lunarToSolar({ year: 2100, month: 1, day: 1 }), { ok: false, error: '農曆年請填 1900 到 2099（西元）' });
});
