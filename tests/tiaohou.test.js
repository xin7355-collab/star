// 調候用神：日主天干 × 出生的節氣月，查《窮通寶鑑》（js/core/tiaohou.js）。
// 引文逐字對照兩份錄文的腳本是 scripts/check-tiaohou.py（要連網；離線自我測試：python3 scripts/check-tiaohou.py selftest）。
// 查證與差異記在 docs/DECISIONS.md（2026-12-07 八字補強）。生日都是虛構的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, GAN, GAN_WX, yongShen } from '../js/core/bazi.js';
import { tiaohou, TIAOHOU } from '../js/core/tiaohou.js';
import { LunarUtil } from '../vendor/lunar.js';

const TODAY = { y: 2026, m: 12, d: 7 };
const inputOf = (y, m, d, h) => ({ date: { y, m, d }, time: h == null ? null : { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const baziOf = (y, m, d, h = 10) => buildBazi(inputOf(y, m, d, h), { gender: '男', today: TODAY });
/** 手排的四柱（只放調候用得到的欄位）；時柱給 null 表示沒填出生時間 */
const chart = (...gzs) => ({
  ok: true,
  pillars: gzs.map((gz, i) => gz && { label: ['年柱', '月柱', '日柱', '時柱'][i], gan: gz[0], zhi: gz[1], hidden: LunarUtil.ZHI_HIDE_GAN[gz[1]].map((g) => ({ gan: g, wx: GAN_WX[g] })) }),
});
const howOf = (t) => t.found.map((f) => [f.gan, f.how, f.at]);
const ZHI_ORDER = '寅卯辰巳午未申酉戌亥子丑';

test('查表：十天干各 12 個節氣月，每條 1–3 個不重複的用神，而且都在原文或補充裡寫得到；代用只有丙火二月（己）、八月（癸）', () => {
  assert.deepEqual(Object.keys(TIAOHOU), [...GAN]);
  const alts = [];
  for (const g of GAN) {
    assert.equal(TIAOHOU[g].length, 12, g);
    TIAOHOU[g].forEach(([use, quote, note = '', alt = ''], i) => {
      const where = `${g}${ZHI_ORDER[i]}月`;
      const u = [...use];
      assert.ok(u.length >= 1 && u.length <= 3, `${where} 用神數量`);
      assert.equal(new Set(u).size, u.length, `${where} 用神重複`);
      // 打錯一個字（例如壬打成丙）就會對不上原文：每個用神都要在原文或白話補充裡出現
      for (const x of u) assert.ok(GAN.includes(x) && (quote + note).includes(x), `${where} 的 ${x} 原文沒寫到`);
      assert.ok(quote.length >= 4, `${where} 沒有原文`);
      if (alt) {
        alts.push(`${where}→${alt}`);
        assert.ok(!u.includes(alt) && quote.includes(alt), `${where} 代用 ${alt}`);
      }
    });
  }
  assert.deepEqual(alts, ['丙卯月→己', '丙酉月→癸']);
});

test('月份照節氣算：同一天立春前後差一個月；農曆正月初一但還沒立春，仍是十二月', () => {
  // 2024/2/4 立春在 16 點多：早上是乙丑月（十二月），晚上是丙寅月（正月），日柱都是戊戌
  const am = tiaohou(baziOf(2024, 2, 4, 10));
  const pm = tiaohou(baziOf(2024, 2, 4, 18));
  assert.deepEqual([am.gan, am.month, am.monthName, am.use], ['戊', '丑', '十二月', ['丙', '甲']]);
  assert.deepEqual([pm.gan, pm.month, pm.monthName, pm.use], ['戊', '寅', '正月', ['丙', '甲', '癸']]);
  assert.match(am.quote, /十一二月嚴寒冰凍/);
  // 2023/1/22 是農曆正月初一，立春（2/4）還沒到：月柱癸丑，調候查十二月
  const ny = tiaohou(baziOf(2023, 1, 22));
  assert.deepEqual([ny.gan, ny.month, ny.monthName], ['庚', '丑', '十二月']);
  assert.equal(ny.rule, '十二月（丑月）生的庚金：先用丙火，其次丁火、甲木');
});

test('盤上有沒有：透看年、月、時的天干（日干是自己，不算）；沒透才看藏干；都沒有就說要等大運、流年', () => {
  // 乙丑 乙酉 戊寅 丁巳（1985/10/6）：八月戊土先丙後癸；丙藏在寅、巳，癸藏在丑
  const real = tiaohou(baziOf(1985, 10, 6));
  assert.deepEqual(howOf(real), [['丙', '藏', ['日柱', '時柱']], ['癸', '藏', ['年柱']]]);
  assert.deepEqual(howOf(tiaohou(chart('乙丑', '乙酉', '戊寅', '丁巳'))), howOf(real));
  assert.equal(real.found[0].text, '丙火：藏在日柱、時柱的地支裡，有，但力量小一些。');
  // 丙透在年干、也藏在日支寅：透優先，只寫透的那一柱
  const tou = tiaohou(chart('丙午', '丁酉', '戊寅', '癸亥'));
  assert.deepEqual(howOf(tou), [['丙', '透', ['年柱']], ['癸', '透', ['時柱']]]);
  assert.equal(tou.found[0].text, '丙火：透在年柱的天干，用得上。');
  // 二月庚金要用另一個庚（比肩）劈甲：日干就是庚也不算，盤上沒有別的庚
  const geng = tiaohou(chart('丙子', '辛卯', '庚辰', '丁亥'));
  assert.deepEqual(geng.use, ['丁', '甲', '庚']);
  assert.deepEqual(howOf(geng), [['丁', '透', ['時柱']], ['甲', '藏', ['時柱']], ['庚', '無', []]]);
  assert.equal(geng.found[2].text, '庚金：盤上沒有，要等大運、流年帶來。');
  // 年干有庚就算透
  assert.deepEqual(howOf(tiaohou(chart('庚子', '己卯', '庚辰', '丁亥')))[2], ['庚', '透', ['年柱']]);
});

test('沒填出生時間：「沒有」只講前三柱，不講成整張盤都沒有', () => {
  // 七月壬水先戊後丁：戊藏在申；丁在年、月、日三柱都沒有
  const noHour = tiaohou(chart('庚子', '甲申', '壬子', null));
  assert.equal(noHour.noHour, true);
  assert.deepEqual(howOf(noHour), [['戊', '藏', ['月柱']], ['丁', '無', []]]);
  assert.equal(noHour.found[1].text, '丁火：年、月、日三柱都沒有（沒填出生時間，時柱沒算進來）。');
  const withHour = tiaohou(chart('庚子', '甲申', '壬子', '庚子'));
  assert.equal(withHour.noHour, false);
  assert.equal(withHour.found[1].text, '丁火：盤上沒有，要等大運、流年帶來。');
  // 真的排盤沒填時間也一樣（1990/8/15 庚午 甲申 壬子）
  assert.equal(tiaohou(baziOf(1990, 8, 15, null)).noHour, true);
});

test('代用：第一個用神盤上完全沒有才提；有藏干就照原本的用', () => {
  // 二月丙火專用壬水，「或無壬水，己土姑用」：壬沒有、己藏在午
  const none = tiaohou(chart('甲子', '丁卯', '丙寅', '甲午'));
  assert.deepEqual(howOf(none), [['壬', '無', []]]);
  assert.deepEqual([none.alt.gan, none.alt.how, none.alt.at], ['己', '藏', ['時柱']]);
  assert.equal(none.alt.text, '沒有壬水時，書上說己土可以暫代：藏在時柱的地支裡，有，但力量小一些。');
  // 壬藏在日支申：不提代用
  assert.equal(tiaohou(chart('甲子', '丁卯', '丙申', '甲午')).alt, null);
  // 八月丙火「若無壬水，癸亦可用」：癸藏在丑、辰
  const oct = tiaohou(chart('乙丑', '乙酉', '丙辰', '甲午'));
  assert.deepEqual([oct.alt.gan, oct.alt.how, oct.alt.at], ['癸', '藏', ['年柱', '日柱']]);
  // 沒有代用的月份（丙火七月）壬沒有也不亂補
  assert.equal(tiaohou(chart('乙丑', '甲申', '丙辰', '甲午')).alt, null);
});

test('和扶抑法比較：一致、接近、相反、不衝突四種，開運佈置的一句話跟著變；沒給喜用就不比', () => {
  const c = chart('乙丑', '乙酉', '戊寅', '丁巳'); // 八月戊土先用丙火（火）
  const as = (primary, secondary, avoid) => tiaohou(c, { primary, secondary, avoid });
  const same = as('火', '土', ['水', '木']);
  assert.equal(same.agree, 'same');
  assert.match(same.compareText, /兩種方法看法一致/);
  assert.equal(same.brief, '調候法（看出生季節的寒暖，《窮通寶鑑》）先用丙火，和這裡的喜用一致。');
  const near = as('土', '火', ['水']);
  assert.equal(near.agree, 'near');
  assert.match(near.brief, /第二個喜用，方向接近/);
  const differ = as('金', '水', ['火', '土']);
  assert.equal(differ.agree, 'differ');
  assert.match(differ.compareText, /老師說的用神和扶抑法不一樣，常常就是用了調候法。/);
  assert.match(differ.brief, /和這裡的喜用不同；開運佈置照上面的喜用/);
  const neutral = as('金', '水', ['木']);
  assert.equal(neutral.agree, 'neutral');
  assert.match(neutral.brief, /不衝突/);
  const bare = tiaohou(c);
  assert.deepEqual([bare.agree, bare.compareText, bare.brief], [null, '', '']);
  // 真的喜用神：1985/10/6 戊土身弱取火（印），和調候先用的丙火一致
  const b = baziOf(1985, 10, 6);
  assert.equal(tiaohou(b, yongShen(b)).agree, 'same');
});

test('用神的寫法：一個寫「專用」、多個寫「先用…其次…」；補充照原文的條件；沒有盤就不算', () => {
  assert.equal(tiaohou(chart('乙丑', '甲申', '丙辰', '甲午')).rule, '七月（申月）生的丙火：專用壬水');
  assert.equal(tiaohou(chart('乙丑', '乙酉', '戊寅', '丁巳')).rule, '八月（酉月）生的戊土：先用丙火，其次癸水');
  assert.equal(tiaohou(chart('壬子', '壬子', '甲子', '壬申')).rule, '十一月（子月）生的甲木：先用丁火，其次庚金、丙火');
  assert.equal(tiaohou(chart('乙丑', '甲申', '丙辰', '甲午')).note, '壬水太多時，再用戊土制');
  assert.equal(tiaohou(chart('乙丑', '乙酉', '戊寅', '丁巳')).note, '');
  for (const bad of [null, undefined, { ok: false }, { ok: true }]) assert.equal(tiaohou(bad), null);
});
