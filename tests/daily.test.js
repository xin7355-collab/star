// 今天的原因與幸運小物（js/core/daily.js）：老師說的話用的結構化原因（沖生肖、忌神日、十神、黃道黑道）。離線可跑。
// 檔名沿用：以前測 0～100 分的「今日綜合指數」。那個分數拿太陽星座打底，60 人 × 122 天和星座分數的相關 0.87，等於大半在看星座；
// 2026-12-22 使用者要的是準確，分數、大吉小吉、各系統加減已拿掉，等級改由 verdict.js 判（八字流日＋占星行運）。
// V2 第 4 輪發現農民曆凶日每個人都扣 4 分、21.9% 的日子因此換一級，那條規則（農民曆不算進個人）照舊守著。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/core/daily.js';
import { yongShen } from '../js/core/bazi.js';
import { dayWarnings } from '../js/core/warnings-base.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { personalDay } from '../js/core/timing.js';
import { addDays, isoDate } from '../js/core/date.js';
import { PEOPLE, chartsOf, crowd } from './helpers/people.js';

const { dayFactors, luckyItems, LUCKY_COLORS } = D;
const TODAY = { y: 2026, m: 12, d: 22 };
const MING = chartsOf(PEOPLE.王小明, TODAY);
const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };

test('黃道黑道：和口訣自己推的一致（青龍從哪一天起看月支，十二神照順序排）；沒有生日的人只有這兩項', () => {
  // 口訣：寅申須加子，卯酉卻在寅，辰戌龍位上，巳亥午上行，子午臨申位，丑未戌上尋
  const START = { 寅: '子', 申: '子', 卯: '寅', 酉: '寅', 辰: '辰', 戌: '辰', 巳: '午', 亥: '午', 子: '申', 午: '申', 丑: '戌', 未: '戌' };
  const GODS = ['青龍', '明堂', '天刑', '朱雀', '金匱', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陳'];
  const GOOD = new Set(['青龍', '明堂', '金匱', '天德', '玉堂', '司命']);
  // 2026/12/7 大雪後到 2027/1/4 是子月，2027/1/5 小寒起是丑月：節氣當天各家換月的時刻不同，跳過
  const months = [[{ y: 2026, m: 12, d: 8 }, 28, '子'], [{ y: 2027, m: 1, d: 6 }, 28, '丑'], [{ y: 2027, m: 2, d: 5 }, 28, '寅']];
  for (const [from, days, month] of months) {
    for (let i = 0; i < days; i += 1) {
      const date = addDays(from, i);
      const f = dayFactors({ date });
      const branch = personalDay(date, MING.bazi).ganzhi[1];
      const god = GODS[(ZHI.indexOf(branch) - ZHI.indexOf(START[month]) + 12) % 12];
      assert.deepEqual([f.tianShen, f.black], [god, !GOOD.has(god)], `${isoDate(date)} ${branch}日`);
      assert.deepEqual([f.ganzhi, f.shishen, f.favor, f.avoid, f.primary, f.animal, f.minor], Array(7).fill(null), isoDate(date));
    }
  }
});

test('農民曆不影響個人的方向：黃道、黑道大家都一樣，等級只看八字和占星；這裡也不再有分數', () => {
  const seen = { 凶日: 0, 吉日: 0 };
  for (let i = 0; i < 120; i += 1) {
    const date = addDays(TODAY, i);
    const v = verdictOfDay(date, MING);
    assert.deepEqual(v.sides.map((s) => s.system), ['八字', '占星'], isoDate(date));
    assert.ok(!v.sides.flatMap((s) => s.items).some((x) => /黃道|黑道|農民曆/.test(JSON.stringify(x))), isoDate(date));
    const f = dayFactors({ date, bazi: MING.bazi });
    assert.ok(!('score' in f) && !('parts' in f) && !('level' in f));
    seen[f.black ? '凶日' : '吉日'] += 1;
  }
  assert.ok(seen.凶日 > 20 && seen.吉日 > 20, JSON.stringify(seen));
  assert.deepEqual(Object.keys(D).sort(), ['LUCKY_COLORS', 'dayFactors', 'luckyItems']);
});

test('喜用日、忌神日：照當天天干的五行和喜用神對；沖合、刑害破和「要注意」用同一份，不另外算', () => {
  const minorSeen = new Set();
  for (let k = 0; k < 24; k += 1) {
    const { bazi } = chartsOf(crowd(k), TODAY);
    const ys = yongShen(bazi);
    for (let i = 0; i < 24; i += 1) {
      const date = addDays(TODAY, i * 5);
      const at = `第 ${k} 位 ${isoDate(date)}`;
      const f = dayFactors({ date, bazi });
      const wx = WX[f.ganzhi[0]];
      assert.equal(f.favor, [ys.primary, ys.secondary].includes(wx) ? wx : null, at);
      assert.equal(f.avoid, ys.avoid.includes(wx) ? wx : null, at);
      assert.ok(!(f.favor && f.avoid), `${at}：同一天又是喜用又是忌神`);
      const p = personalDay(date, bazi);
      assert.deepEqual([f.ganzhi, f.shishen, f.clash, f.harmony, f.primary], [p.ganzhi, p.shishen, p.clash, p.harmony, ys.primary], at);
      assert.deepEqual(f.warnings, dayWarnings(date, bazi), at);
      const all = f.warnings.filter((w) => ['相刑', '自刑', '相害', '相破'].includes(w.trigger.type) && ['生肖', '日柱'].includes(w.pillar));
      assert.deepEqual(f.minor, all.length ? { pillar: all[0].pillar, type: all[0].trigger.type } : null, at);
      if (f.minor) minorSeen.add(f.minor.type);
    }
  }
  assert.deepEqual([...minorSeen].sort(), ['相刑', '相害', '相破', '自刑'].sort());
});

test('幸運色、幸運數字：照八字最需要的五行（數字用河圖）；喜神、財神方位照當天天干的口訣；沒有生日只有方位', () => {
  const HETU = { 水: [1, 6], 火: [2, 7], 木: [3, 8], 金: [4, 9], 土: [5, 0] };
  // 喜神：甲己艮、乙庚乾、丙辛坤、丁壬離、戊癸巽；財神：甲乙艮坤、丙丁兌坤、戊己坎、庚辛震、壬癸離（lunar 用的那一版，逐一列出）
  const XI = { 甲: '東北', 己: '東北', 乙: '西北', 庚: '西北', 丙: '西南', 辛: '西南', 丁: '正南', 壬: '正南', 戊: '東南', 癸: '東南' };
  const CAI = { 甲: '東北', 乙: '東北', 丙: '西南', 丁: '西南', 戊: '正北', 己: '正北', 庚: '正東', 辛: '正東', 壬: '正南', 癸: '正南' };
  for (let i = 0; i < 10; i += 1) {
    const date = addDays(TODAY, i);
    const gan = personalDay(date, MING.bazi).ganzhi[0];
    const x = luckyItems({ date, bazi: MING.bazi });
    assert.deepEqual([x.xi, x.cai], [XI[gan], CAI[gan]], `${isoDate(date)} ${gan}日`);
    assert.deepEqual([x.element, x.numbers, x.color], ['火', HETU.火, LUCKY_COLORS.火]);
    const none = luckyItems({ date });
    assert.deepEqual([none.element, none.color, none.numbers, none.xi], [null, null, null, XI[gan]]);
  }
  assert.equal(GAN.length, 10);
  assert.deepEqual(Object.keys(LUCKY_COLORS), ['木', '火', '土', '金', '水']);
});
