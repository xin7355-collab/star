// 今日綜合指數（js/core/daily.js）：分數只算這個人自己的（星座、八字、生命靈數），農民曆是大家都一樣的背景；分數旁邊那一行列出各系統的方向。
// V2 第 4 輪重現（虛構生日 24 人 × 365 天）：農民曆凶日每個人都扣 4 分、吉日都加 4 分，21.9% 的日子因此換了一級；
// 交叉分析寫「大環境不算票」，今日卻算。43.6% 的日子有一家說順、另一家說要守，畫面上只看得到一個合起來的分數。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyIndex, sidesOf } from '../js/core/daily.js';
import { buildBazi } from '../js/core/bazi.js';
import { SIGNS } from '../js/core/zodiac.js';

// 虛構的人（和其他測試同一組範例）
const BIRTH = { y: 1990, m: 8, d: 15 };
const MING = buildBazi({ date: BIRTH, time: { h: 6, mi: 20 }, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: '男', today: { y: 2026, m: 12, d: 18 } });
const LEO = 4;
const dayAt = (i) => {
  const t = new Date(Date.UTC(2026, 11, 1 + i));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

test('農民曆不算進個人分數：只有星座時，凶日、吉日都等於星座底分；加上八字、生命靈數時，分數等於底分加列出來的加減分', () => {
  const seen = { 凶日: 0, 吉日: 0 };
  for (let i = 0; i < 120; i += 1) {
    const date = dayAt(i);
    const at = `${date.y}/${date.m}/${date.d}`;
    const only = dailyIndex({ date, signIndex: LEO });
    assert.equal(only.score, only.signScore, `${at} 只有星座`);
    const all = dailyIndex({ date, bazi: MING, signIndex: LEO, birth: BIRTH });
    const sum = all.parts.reduce((a, p) => a + (p.delta || 0), all.signScore);
    assert.equal(all.score, Math.max(5, Math.min(95, sum)), `${at} 分數和列出來的加減分對不起來`);
    // 農民曆那一行照樣列（排最後），講明大家都一樣、不算進分數
    for (const r of [only, all]) {
      const last = r.parts.at(-1);
      assert.equal(last.system, '農民曆', at);
      assert.equal(last.delta, null, at);
      assert.match(last.text, r.factors.black ? /黑道日，傳統上重要的事宜低調；大家都一樣，不算進分數。$/ : /黃道吉日，傳統上適合辦事；大家都一樣，不算進分數。$/, at);
    }
    seen[only.factors.black ? '凶日' : '吉日'] += 1;
  }
  assert.ok(seen.凶日 > 20 && seen.吉日 > 20, JSON.stringify(seen));
});

test('沒有星座也沒有生日：底分 55，農民曆凶日、吉日都一樣', () => {
  for (let i = 0; i < 30; i += 1) assert.equal(dailyIndex({ date: dayAt(i) }).score, 55);
});

test('各系統方向那一行：方向相反的日子兩邊都列；星座照等級的門檻分，加減分 ±1 以內算普通；農民曆不列', () => {
  // 2026/12/16 王小明：星座順、八字要守（沖生肖），合起來 71 分「小吉」
  const d = dailyIndex({ date: { y: 2026, m: 12, d: 16 }, bazi: MING, signIndex: LEO, birth: BIRTH });
  assert.equal(d.level, '小吉');
  assert.deepEqual(sidesOf(d, SIGNS[LEO].name), ['獅子座 順', '八字 要守', '生命靈數 普通']);
  assert.deepEqual(sidesOf(d), ['星座 順', '八字 要守', '生命靈數 普通']);
  assert.deepEqual(sidesOf(dailyIndex({ date: { y: 2026, m: 12, d: 16 }, signIndex: LEO }), '獅子座'), ['獅子座 順']);
  // 門檻：星座 60 以上順、45～59 普通、44 以下要守；加減分 2 順、±1 與 0 普通、-2 要守
  const one = (p) => sidesOf({ parts: [p] }).join();
  assert.deepEqual([75, 60, 59, 45, 44, 5].map((score) => one({ system: '星座', delta: null, score })), ['星座 順', '星座 順', '星座 普通', '星座 普通', '星座 要守', '星座 要守']);
  assert.deepEqual([12, 2, 1, 0, -1, -2, -20].map((delta) => one({ system: '八字', delta })), ['八字 順', '八字 順', '八字 普通', '八字 普通', '八字 普通', '八字 要守', '八字 要守']);
  assert.equal(one({ system: '農民曆', delta: null, text: '' }), '');
  // 方向相反的日子真的不少（這個人半年裡三分之一）：只看一個分數看不出來，這一行才有用
  let opposite = 0;
  for (let i = 0; i < 180; i += 1) {
    const line = sidesOf(dailyIndex({ date: dayAt(i), bazi: MING, signIndex: LEO, birth: BIRTH }), '獅子座').join('・');
    assert.match(line, /^獅子座 (順|普通|要守)・八字 (順|普通|要守)・生命靈數 (順|普通|要守)$/);
    if (line.includes('順') && line.includes('要守')) opposite += 1;
  }
  assert.ok(opposite >= 50, `180 天裡 ${opposite} 天方向相反`);
});
