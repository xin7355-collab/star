// 有上限的計算快取（js/core/memo.js）與用到它的計算：記住的結果要和重算的一模一樣，不能拿錯別人的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memo } from '../js/core/memo.js';
import { bodySpeed, bodyLongitude } from '../js/core/astro.js';

test('memo：同一個鍵只算一次；超過上限丟掉最久沒用的，最近用過的留著', () => {
  const m = memo(2);
  let calls = 0;
  const get = (k) => m.get(k, () => {
    calls += 1;
    return { k };
  });
  const a = get('a');
  assert.equal(get('a'), a); // 同一份，不是重算的另一份
  assert.equal(calls, 1);
  get('b');
  get('a'); // a 剛用過，b 變成最久沒用的
  get('c'); // 超過 2 筆：丟掉 b
  assert.equal(m.size, 2);
  calls = 0;
  get('a');
  get('c');
  assert.equal(calls, 0, 'a、c 還記著');
  get('b');
  assert.equal(calls, 1, 'b 被丟掉了，要重算');
});

test('memo：結果是 0、null、undefined 也記得（不能用「有沒有值」判斷）', () => {
  const m = memo(5);
  let calls = 0;
  for (const v of [0, null, undefined, false, '']) {
    m.get(String(v), () => {
      calls += 1;
      return v;
    });
    assert.equal(m.get(String(v), () => {
      calls += 1;
      return 'x';
    }), v);
  }
  assert.equal(calls, 5);
});

test('memo：算到一半出錯不記住，下次重算；上限不是正整數直接報錯；clear 清空', () => {
  const m = memo(3);
  let calls = 0;
  assert.throws(() => m.get('x', () => {
    calls += 1;
    throw new Error('資料不完整');
  }), /資料不完整/);
  assert.equal(m.size, 0);
  assert.equal(m.get('x', () => {
    calls += 1;
    return 7;
  }), 7);
  assert.equal(calls, 2);
  for (const bad of [0, -1, 1.5, Number.NaN, '3', undefined, Infinity]) {
    assert.throws(() => memo(bad), RangeError, `上限 ${String(bad)} 要報錯`);
  }
  m.clear();
  assert.equal(m.size, 0);
});

test('行星速度記起來以後：每顆行星、每個時刻都和直接算的一樣（快取的鍵含行星，不會拿到別顆的）', () => {
  const DAY = 86400000;
  const direct = (key, t) => {
    const d = bodyLongitude(key, t + 0.05 * DAY) - bodyLongitude(key, t - 0.05 * DAY) + 180;
    return ((((d % 360) + 360) % 360) - 180) / 0.1;
  };
  const t = Date.UTC(2026, 11, 8, 4);
  for (const key of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
    assert.equal(bodySpeed(key, t), direct(key, t), key);
    assert.equal(bodySpeed(key, t), direct(key, t), `${key} 第二次（從快取拿）`);
  }
  assert.notEqual(bodySpeed('Mercury', t), bodySpeed('Venus', t));
  assert.equal(bodySpeed('Mars', t + DAY), direct('Mars', t + DAY));
});
