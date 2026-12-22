// 13 月亮曆 KIN：查證過的日期、2 月 29 日、五大神諭的規則（每個 KIN 都檢查）。離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kinOf, kinByCount, kinInfo, kinFrom, oracleOf, mayaKin, validDate, toneBarsDots, sealOf, toneOf, yearKin, dayRelation, nextKinDate, pairRelation, colorRelation, pairSummary, kinWithLeapDays, compositeKin, SEALS, TONES } from '../js/core/maya-kin.js';
import { MAYA_COUNTS } from '../js/core/schools.js';
import { DAY_RELATION_TEXT, PAIR_RELATION_TEXT, PAIR_MAIN, COLOR_PAIR_TEXT, PAIR_HOWTO } from '../js/core/maya-texts.js';

test('查證過的日期：年名、yokai.jp 的 KIN 34、2012 冬至', () => {
  const name = (date) => kinInfo(kinOf(date)).title;
  assert.equal(kinOf({ y: 2013, m: 7, d: 26 }), 164);
  assert.equal(name({ y: 2013, m: 7, d: 26 }), '銀河黃種子');
  assert.equal(name({ y: 2014, m: 7, d: 26 }), '太陽紅月'); // 紅色太陽月亮年 2014-2015
  assert.equal(kinOf({ y: 2017, m: 6, d: 26 }), 34); // 白巫師、銀河調性、藍手波符
  assert.equal(kinInfo(34).wavespell.seal.name, '藍手');
  assert.equal(name({ y: 2024, m: 7, d: 26 }), '韻律藍風暴');
  assert.equal(name({ y: 2025, m: 7, d: 26 }), '共振黃種子');
  assert.equal(kinOf({ y: 2012, m: 12, d: 21 }), 207);
  assert.equal(name({ y: 2012, m: 12, d: 21 }), '水晶藍手');
  // 每年 7/26 往前進 105 個 KIN（365 除以 260 的餘數），往回推也一樣
  assert.equal(kinOf({ y: 1987, m: 7, d: 26 }), 34);
  for (let y = 1950; y < 2060; y += 1) assert.equal((kinOf({ y: y + 1, m: 7, d: 26 }) - kinOf({ y, m: 7, d: 26 }) + 260) % 260, 105);
});

test('2 月 29 日不算日子：和 2/28 同一個 KIN，3/1 接著下一個；畫面另外列出 3/1 的說法', () => {
  const feb28 = kinOf({ y: 2024, m: 2, d: 28 });
  assert.equal(kinOf({ y: 2024, m: 2, d: 29 }), feb28);
  assert.equal(kinOf({ y: 2024, m: 3, d: 1 }), (feb28 % 260) + 1);
  const r = mayaKin({ y: 2024, m: 2, d: 29 });
  assert.ok(r.leapDay);
  assert.equal(r.altKin, (feb28 % 260) + 1);
  assert.equal(mayaKin({ y: 2024, m: 3, d: 1 }).leapDay, false);
  assert.equal(kinOf({ y: 2023, m: 2, d: 29 }), null); // 不是閏年
  assert.equal(mayaKin({ y: 2023, m: 13, d: 1 }), null);
  assert.ok(validDate({ y: 2000, m: 2, d: 29 }));
  assert.ok(!validDate({ y: 1900, m: 2, d: 29 }));
});

test('五大神諭：每個 KIN 都符合規則（引導同色同調性、支持相加 19、挑戰差 10、隱藏相加 261）', () => {
  const color = (s) => SEALS[s - 1].color;
  for (let k = 1; k <= 260; k += 1) {
    const o = oracleOf(k);
    const s = sealOf(k);
    const t = toneOf(k);
    assert.equal(kinFrom(s, t), k);
    for (const pos of ['guide', 'analog', 'antipode']) {
      assert.equal(o[pos].tone, t, `${k} ${pos} 同調性`);
      assert.equal(sealOf(o[pos].kin), o[pos].seal);
    }
    assert.equal(color(o.guide.seal), color(s), `${k} 引導同顏色`);
    assert.equal((o.analog.seal + s) % 20, 19, `${k} 支持`);
    assert.equal(Math.abs(o.antipode.seal - s), 10, `${k} 挑戰`);
    assert.equal(o.occult.kin + k, 261, `${k} 隱藏`);
    assert.equal(o.occult.tone, 14 - t);
  }
  // 調性 1、6、11 的引導是自己；2、7、12 加 12（兩點家族）
  assert.equal(oracleOf(1).guide.kin, 1);
  assert.equal(oracleOf(kinFrom(2, 2)).guide.seal, 14); // 月亮白風 → 白巫師
  assert.deepEqual([oracleOf(1).analog.kin, oracleOf(1).antipode.kin, oracleOf(1).occult.kin], [118, 131, 260]);
});

test('波符、名稱、瑪雅數字：KIN 1 是磁性紅龍、KIN 260 是宇宙黃太陽', () => {
  assert.equal(kinInfo(1).title, '磁性紅龍');
  assert.equal(kinInfo(260).title, '宇宙黃太陽');
  assert.deepEqual([kinInfo(13).wavespell.kin, kinInfo(13).wavespell.day, kinInfo(14).wavespell.kin], [1, 13, 14]);
  assert.equal(kinInfo(14).wavespell.seal.name, '白巫師');
  assert.equal(kinInfo(260).wavespell.index, 20);
  assert.deepEqual(toneBarsDots(8), { bars: 1, dots: 3 });
  assert.deepEqual(toneBarsDots(13), { bars: 2, dots: 3 });
  assert.deepEqual(toneBarsDots(5), { bars: 1, dots: 0 });
  assert.equal(SEALS.length, 20);
  assert.equal(TONES.length, 13);
});

test('流年印記：從今年生日那天起算（還沒過生日看去年）；2/29 生的人平年用 2/28', () => {
  const b = { y: 1990, m: 8, d: 15 };
  // 1990/8/15＝KIN 109，每年 +105：2026/8/15＝109＋36×105≡249（月亮紅月）
  const now = yearKin(b, { y: 2026, m: 11, d: 25 });
  assert.deepEqual(now.from, { y: 2026, m: 8, d: 15 });
  assert.equal(now.kin, 249);
  assert.equal(now.title, '月亮紅月');
  assert.deepEqual(yearKin(b, { y: 2026, m: 8, d: 15 }).from, { y: 2026, m: 8, d: 15 }); // 生日當天就換
  assert.deepEqual(yearKin(b, { y: 2026, m: 8, d: 14 }).from, { y: 2025, m: 8, d: 15 });
  const leap = { y: 2000, m: 2, d: 29 };
  assert.deepEqual(yearKin(leap, { y: 2027, m: 2, d: 28 }).from, { y: 2027, m: 2, d: 28 });
  assert.deepEqual(yearKin(leap, { y: 2027, m: 2, d: 27 }).from, { y: 2026, m: 2, d: 28 });
  assert.deepEqual(yearKin(leap, { y: 2028, m: 2, d: 29 }).from, { y: 2028, m: 2, d: 29 });
  // 這一輪走到下次生日的前一天：2/29 生的人，下次生日在閏年是 2/29、平年是 2/28
  assert.deepEqual(yearKin(b, { y: 2026, m: 11, d: 25 }).to, { y: 2027, m: 8, d: 14 });
  assert.deepEqual([2027, 2028].map((y) => yearKin(leap, { y, m: 3, d: 1 }).to), [{ y: 2028, m: 2, d: 28 }, { y: 2029, m: 2, d: 27 }]);
  assert.equal(yearKin({ y: 1990, m: 2, d: 30 }, { y: 2026, m: 1, d: 1 }), null);
});

test('今天和你的關係：銀河生日、同圖騰、支持、挑戰、隱藏推動、引導、同色、沒有連結，每個 KIN 都分得出來', () => {
  // KIN 109 超頻紅月：支持白狗（10）、挑戰藍風暴（19）、隱藏推動黃人（12）、引導紅地球（17）
  const at = (seal, tone = 1) => kinFrom(seal, tone);
  assert.equal(dayRelation(109, 109), 'return');
  assert.equal(dayRelation(at(9, 2), 109), 'seal');
  assert.equal(dayRelation(at(10), 109), 'analog');
  assert.equal(dayRelation(at(19), 109), 'antipode');
  assert.equal(dayRelation(at(12), 109), 'occult');
  assert.equal(dayRelation(at(17), 109), 'guide');
  assert.equal(dayRelation(at(1), 109), 'color'); // 紅龍：同是紅色家族
  assert.equal(dayRelation(91, 109), 'none'); // 2026/11/25 宇宙藍猴
  // 全部 260×260 組合都有結果，而且都有說明文字
  for (let me = 1; me <= 260; me += 1) {
    for (let day = 1; day <= 260; day += 1) assert.ok(DAY_RELATION_TEXT[dayRelation(day, me)], `${day}/${me}`);
  }
});

test('下次銀河生日：今天就是回傳 0 天；260 天一輪，中間遇到 2/29 晚一天', () => {
  assert.deepEqual(nextKinDate({ y: 2026, m: 11, d: 25 }, 91), { date: { y: 2026, m: 11, d: 25 }, days: 0 });
  assert.deepEqual(nextKinDate({ y: 2026, m: 11, d: 25 }, 109), { date: { y: 2026, m: 12, d: 13 }, days: 18 });
  // 隔天起算：下一次是 260 天後（扣掉已經過的 1 天＝259）
  assert.equal(nextKinDate({ y: 2026, m: 11, d: 26 }, 91).days, 259);
  // 2027/9/1 的下一輪會跨過 2028/2/29（2/29 和 2/28 同一個 KIN），整輪變 261 天：隔天起算是 260
  const k = kinOf({ y: 2027, m: 9, d: 1 });
  assert.deepEqual(nextKinDate({ y: 2027, m: 9, d: 2 }, k), { date: { y: 2028, m: 5, d: 19 }, days: 260 });
  for (let i = 0; i < 400; i += 7) {
    const t = new Date(Date.UTC(2026, 0, 1 + i));
    const from = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
    for (const kin of [1, 109, 260]) {
      const r = nextKinDate(from, kin);
      assert.ok(r && r.days >= 0 && r.days <= 261 && kinOf(r.date) === kin, `${JSON.stringify(from)} → ${kin}`);
    }
  }
});

test('合盤：支持、挑戰、隱藏推動、同圖騰、沒有連結都是雙向一樣；引導只算單向；同調性、同波符', () => {
  // KIN 70 白狗（調性 5）和 KIN 109 超頻紅月互為支持；KIN 57 紅地球是紅月的引導，反過來只是同色
  assert.deepEqual(pairRelation(70, 109), { otherInMine: 'analog', mineInOther: 'analog', sameTone: true, sameWavespell: false });
  assert.deepEqual(pairRelation(57, 109), { otherInMine: 'guide', mineInOther: 'color', sameTone: true, sameWavespell: false });
  assert.deepEqual(pairRelation(126, 109), { otherInMine: 'none', mineInOther: 'none', sameTone: false, sameWavespell: false });
  assert.equal(pairRelation(105, 109).sameWavespell, true); // 紅蛇波符：KIN 105～117
  for (let a = 1; a <= 260; a += 1) {
    for (let b = 1; b <= 260; b += 1) {
      const r = pairRelation(a, b);
      if (['return', 'seal', 'analog', 'antipode', 'occult', 'none'].includes(r.otherInMine)) assert.equal(r.mineInOther, r.otherInMine, `${a}/${b}`);
      for (const t of [r.otherInMine, r.mineInOther]) if (['analog', 'antipode', 'occult', 'guide'].includes(t)) assert.ok(PAIR_RELATION_TEXT[t], `${a}/${b} ${t}`);
    }
  }
});

test('合盤的顏色搭配：神諭三個位置的顏色固定成對（支持紅白／藍黃、挑戰紅藍／白黃、隱藏推動紅黃／白藍），同色是引導的家族', () => {
  for (let seal = 1; seal <= 20; seal += 1) {
    const o = oracleOf(kinFrom(seal, 1));
    assert.equal(colorRelation(seal, o.analog.seal), 'analog', `${seal}`);
    assert.equal(colorRelation(seal, o.antipode.seal), 'antipode', `${seal}`);
    assert.equal(colorRelation(seal, o.occult.seal), 'occult', `${seal}`);
    assert.equal(colorRelation(seal, seal), 'same');
  }
  // 紅龍（1）和白風（2）支持色、藍夜（3）挑戰色、黃種子（4）推動色
  assert.deepEqual([2, 3, 4].map((s) => colorRelation(1, s)), ['analog', 'antipode', 'occult']);
  assert.deepEqual(Object.keys(COLOR_PAIR_TEXT).sort(), ['analog', 'antipode', 'occult', 'same']);
});

test('合盤：每一對都有主要關係——上一版約六成的配對只有一句「沒有連結」；不在神諭裡就看顏色的搭配', () => {
  // 1990/8/15 KIN 109 超頻紅月 × 1962/11/20 KIN 126 太陽白世界橋：不在彼此神諭裡，紅白是支持色；調性 5＋9＝14
  const a = pairSummary(109, 126);
  assert.equal(a.main, 'analogColor');
  assert.equal(a.toneSum14, true);
  assert.equal(pairSummary(109, 235).main, 'antipodeColor'); // 紅月 × 磁性藍鷹：紅藍挑戰色
  assert.equal(pairSummary(109, 70).main, 'analog');
  assert.equal(pairSummary(109, 57).main, 'guide');
  assert.equal(pairSummary(109, 109).main, 'return');
  let none = 0;
  let total = 0;
  for (let x = 1; x <= 260; x += 1) {
    for (let y = 1; y <= 260; y += 1) {
      if (x === y) continue;
      const r = pairSummary(x, y);
      total += 1;
      if (r.otherInMine === 'none' && r.mineInOther === 'none') {
        none += 1;
        assert.ok(r.main.endsWith('Color') && r.main !== 'sameColor', `${x}/${y} ${r.main}`);
      }
      assert.ok(PAIR_MAIN[r.main], `${x}/${y} ${r.main}`);
    }
  }
  assert.ok(none / total > 0.55 && none / total < 0.65, `沒有連結的比例 ${none / total}`);
  for (const m of Object.values(PAIR_MAIN)) assert.ok(m.label && m.head && m.tips.length >= 2);
  assert.ok(PAIR_HOWTO.some((t) => /兩個 KIN 相加/.test(t)), '說明沒採用的算法');
});

test('傳統馬雅曆：GMT 對照常數 584283，2012-12-21 是 13.0.0.0.0 4 Ajaw；每一天都算（2/29 也算），和 13 月亮曆同一天的圖騰常不同', () => {
  assert.deepEqual(MAYA_COUNTS.map((x) => x.value), ['dreamspell', 'traditional']);
  const end = kinOf({ y: 2012, m: 12, d: 21 }, 'traditional');
  assert.equal(sealOf(end), 20); // Ajaw＝太陽
  assert.equal(toneOf(end), 4);
  // 傳統曆連續數：2/28、2/29、3/1 三天三個 KIN；13 月亮曆 2/29 和 2/28 同一個
  const t = [28, 29].map((d) => kinOf({ y: 2024, m: 2, d }, 'traditional'));
  assert.equal(t[1], (t[0] % 260) + 1);
  assert.equal(kinOf({ y: 2024, m: 3, d: 1 }, 'traditional'), (t[1] % 260) + 1);
  assert.equal(kinOf({ y: 2024, m: 2, d: 29 }), kinOf({ y: 2024, m: 2, d: 28 }));
  // 同一天兩種算法不同（1990-08-15：13 月亮曆 KIN 109、傳統曆 KIN 56）
  assert.equal(kinOf({ y: 1990, m: 8, d: 15 }), 109);
  assert.equal(kinOf({ y: 1990, m: 8, d: 15 }, 'traditional'), 56);
  // 2/29 的兩種用法只屬於 13 月亮曆；傳統曆的銀河生日剛好 260 天一次
  assert.equal(mayaKin({ y: 2024, m: 2, d: 29 }).leapDay, true);
  assert.equal(mayaKin({ y: 2024, m: 2, d: 29 }, 'traditional').leapDay, false);
  const k = kinOf({ y: 2026, m: 11, d: 27 }, 'traditional');
  assert.equal(nextKinDate({ y: 2026, m: 11, d: 28 }, k, 'traditional').days, 259);
  assert.equal(yearKin({ y: 1990, m: 8, d: 15 }, { y: 2026, m: 11, d: 27 }, 'traditional').kin, kinOf({ y: 2026, m: 8, d: 15 }, 'traditional'));
});

test('同一個生日三種算法的號碼（V2 G5）：目前用的排第一、寫起算基準；閏日那種和 13 月亮曆算出同一個就不列', () => {
  const list = (date, count) => kinByCount(date, count).map((x) => [x.label, x.kin, x.title]);
  assert.deepEqual(list({ y: 1990, m: 8, d: 15 }), [['13 月亮曆', 109, '超頻紅月'], ['傳統馬雅曆', 56, '自我存在黃戰士'], ['13 月亮曆沒扣掉 2 月 29 日', 103, '水晶藍夜']]);
  assert.deepEqual(list({ y: 1990, m: 8, d: 15 }, 'traditional').map((x) => x[0]), ['傳統馬雅曆', '13 月亮曆', '13 月亮曆沒扣掉 2 月 29 日']);
  // 2012/3 到 2016/2 之間出生：中間沒有 2/29，兩種數法同一個號碼
  assert.deepEqual(list({ y: 2013, m: 9, d: 1 }), [['13 月亮曆', 201, '韻律紅龍'], ['傳統馬雅曆', 154, '光譜白巫師']]);
  // 基準日寫的就是程式算的：寫錯的話，使用者拿去對別的網站會對不上
  for (const x of kinByCount({ y: 1990, m: 8, d: 15 })) {
    const [, y, m, d, kin] = x.base.match(/^(\d+)\/(\d+)\/(\d+) 是 KIN (\d+)/).map(Number);
    const at = { y, m, d };
    const of = { dreamspell: () => kinOf(at), traditional: () => kinOf(at, 'traditional'), leapday: () => kinWithLeapDays(at) }[x.key];
    assert.equal(of(), kin, x.label);
  }
  // 超出範圍的年份：一種都算不出來就是空的，不列半套
  assert.deepEqual(kinByCount({ y: 1700, m: 1, d: 1 }), []);
});

test('算法對照用的兩種：把 2/29 也算進去的算錯版（離 2013 年越遠差越多）、兩個 KIN 相加（超過 260 減 260）', () => {
  assert.equal(kinWithLeapDays({ y: 2013, m: 7, d: 26 }), 164);
  // 1990 到 2013 之間有 6 個 2/29（1992、96、2000、04、08、12）→ 差 6 天
  assert.equal(kinOf({ y: 1990, m: 8, d: 15 }) - kinWithLeapDays({ y: 1990, m: 8, d: 15 }), 6);
  assert.equal(compositeKin(157, 24), 181);
  assert.equal(compositeKin(200, 100), 40);
  assert.equal(compositeKin(260, 260), 260);
});
