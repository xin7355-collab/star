// 工作方向、開運佈置、解惑：命卦、九宮飛星、財庫、梅花易數、工作性質共識、未來三年。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lunar } from '../vendor/lunar.js';
import { buildBazi, yongShen, liunian } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { kuaNumber, flyingStars, monthlyStars, periodOf, personalDirections, wealthCorner, fishAdvice, baziWealthStore, buildFengshui, ELEMENT_ITEMS, place } from '../js/core/fengshui.js';
import { liChunYear } from '../js/core/bazi.js';
import { Solar } from '../vendor/lunar.js';
import { HEXAGRAMS } from '../js/core/iching-texts.js';
import { castHexagram, castByTime, castByNumbers } from '../js/core/iching.js';
import { hexagram, trigramsOf } from '../js/core/iching-hexagram.js';
import { buildCareer, NATURES, INDUSTRY } from '../js/core/career.js';
import { yearOf, shishenTextOf, toneText } from '../js/core/lifeline-texts.js';
import { TOPICS, overall, liuyaoVerdict } from '../js/core/jiehuo.js';

const INPUT = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const TODAY = { y: 2026, m: 11, d: 24 };
const BAZI = buildBazi(INPUT, { gender: '男', today: TODAY });
const ZIWEI = buildZiwei(INPUT, { gender: '男', at: TODAY });
const NATAL = buildNatal(INPUT);

// ── 開運佈置
test('命卦：男 11－年數字和、女 4＋年數字和，5 男歸坤女歸艮；沒性別回傳 null', () => {
  const cases = [[1990, '男', 1], [1990, '女', 8], [2000, '男', 9], [2000, '女', 6], [1984, '男', 7], [1984, '女', 8], [1995, '男', 2], [1975, '男', 7]];
  for (const [y, g, k] of cases) assert.equal(kuaNumber(y, g), k, `${y}${g}`);
  assert.equal(kuaNumber(1990, ''), null);
  // 立春前出生算前一年：1990-02-03 是 1989 年（立春在 2/4）
  assert.equal(liChunYear({ y: 1990, m: 2, d: 3 }), 1989);
  assert.equal(liChunYear({ y: 1990, m: 2, d: 5 }), 1990);
  assert.equal(liChunYear({ y: 2026, m: 2, d: 3 }), 2025);
  const pd = personalDirections(INPUT.date, '男');
  assert.equal(pd.name, '坎卦');
  assert.equal(pd.group, '東四命');
  assert.deepEqual(pd.stars.filter((s) => s.good).map((s) => `${s.key}${s.dir}`), ['生氣東南', '天醫東', '延年南', '伏位北']);
});

test('九宮飛星：五黃 2024 西、2025 東北、2026 南、2027 北；2026 九紫東南、八白東、二黑西北；太歲與歲破', () => {
  const five = (y) => flyingStars(y).stars.find((s) => s.star === 5).dir;
  assert.deepEqual([2024, 2025, 2026, 2027].map(five), ['西', '東北', '南', '北']);
  const f = flyingStars(2026);
  assert.equal(f.center, 1);
  assert.deepEqual([f.at.東南, f.at.東, f.at.西北, f.at.東北], [9, 8, 2, 4]);
  assert.deepEqual(f.taisui, { dir: '南', zhi: '午', breaker: '北' });
  assert.equal(flyingStars(2027).center, 9);
  assert.equal(place('中'), '房子中央');
});

test('年飛星和函式庫的年紫白 1901–2099 年全部一致；三元九運', () => {
  for (let y = 1901; y <= 2099; y += 1) {
    assert.equal(flyingStars(y).center, Solar.fromYmd(y, 6, 1).getLunar().getYearNineStar().getIndex() + 1, String(y));
  }
  assert.equal(periodOf(2026).yun, '九運');
  assert.match(periodOf(2026).note, /2024–2043/);
  assert.equal(periodOf(2044).yun, '一運');
});

test('本月飛星：以節換月，2026 午年亥月八白入中、五黃在西南', () => {
  // 口訣：子午卯酉年寅月八白入中，逐月退一 → 亥月又是八白
  const m = monthlyStars({ y: 2026, m: 11, d: 24 });
  assert.equal(m.center, 8);
  assert.equal(m.monthZhi, '亥');
  assert.deepEqual([m.from, m.to], [{ y: 2026, m: 11, d: 7 }, { y: 2026, m: 12, d: 6 }]);
  assert.equal(m.stars.find((s) => s.star === 5).dir, '西南');
  // 寅月（立春後）八白、卯月七赤
  assert.equal(monthlyStars({ y: 2026, m: 2, d: 20 }).center, 8);
  assert.equal(monthlyStars({ y: 2026, m: 3, d: 19 }).center, 7);
});

test('明財位、魚缸建議依主要喜用五行決定', () => {
  assert.deepEqual(wealthCorner('left').corners, ['right']);
  assert.deepEqual(wealthCorner('right').corners, ['left']);
  assert.deepEqual(wealthCorner('middle').corners, ['left', 'right']);
  const fit = (primary, secondary, avoid) => fishAdvice({ primary, secondary, avoid }).fit;
  assert.equal(fit('水', '金', ['土', '火']), 'great');
  assert.equal(fit('木', '水', ['金', '土']), 'good');
  assert.equal(fit('火', '木', ['金', '水']), 'no');
  assert.equal(fit('土', '金', ['水', '木']), 'no');
  assert.equal(fit('金', '水', ['火', '木']), 'good');
  assert.equal(fit('土', '火', ['木', '金']), 'ok');
  assert.equal(fishAdvice(null), null);
  for (const [wx, it] of Object.entries(ELEMENT_ITEMS)) {
    assert.ok(it.crystals.length >= 3 && it.plants.length >= 2 && it.flowers.length >= 2 && it.plantNote && it.desk, wx);
  }
});

test('財庫：財星的庫在不在命盤、有沒有沖開、哪一年沖開', () => {
  // 壬水日主，財星是火，火庫在戌；命盤庚午 甲申 壬子 癸卯沒有戌 → 沒有財庫，下一個辰年（2036）沖動戌庫
  const s = baziWealthStore(BAZI, 2026);
  assert.deepEqual([s.wealthWx, s.kuList, s.have, s.openYears], ['火', ['戌'], [], [2036]]);
  assert.match(s.lines[1], /沒有財庫/);
  // 手排：甲木日主（財星土，庫在辰或戌），命盤同時有辰和戌 → 有財庫且被沖開
  const fake = { ok: true, dayMaster: { wx: '木' }, pillars: [{ zhi: '辰' }, { zhi: '戌' }, { zhi: '子' }, null] };
  const o = baziWealthStore(fake, 2026);
  assert.deepEqual(o.have, ['辰', '戌']);
  assert.deepEqual(o.opened, ['辰', '戌']);
  assert.match(o.lines[1], /已經被沖開/);
});

test('開運佈置總表：財位步驟、今年財星與煞位、辦公桌、魚、命裡財庫都有', () => {
  const r = buildFengshui({ bazi: BAZI, ziwei: ZIWEI, birth: INPUT.date, gender: '男', today: TODAY, door: 'left' });
  assert.equal(r.year, 2026);
  assert.equal(r.ys.primary, '火');
  assert.ok(r.plan.length >= 5);
  assert.match(r.plan.join(''), /右手邊最裡面.*生氣方）在「東南」.*九紫在「東南」.*五黃在「南」/s);
  assert.equal(r.fish.fit, 'no');
  // 喜火的有利方位「南」2026 年剛好是五黃與太歲：要提醒改放次要喜用（木）的東、東南
  assert.deepEqual(r.clash, [{ dir: '南', what: ['五黃', '太歲'] }]);
  assert.match(r.plan.join(''), /「南」今年剛好是五黃、太歲所在.*「東、東南」/);
  assert.ok(r.desk[0].rule.includes('東南'));
  assert.match(r.desk[0].fix, /絕命「西南」/); // 坎卦：絕命在西南
  assert.ok(r.store.ziwei.lines.length >= 1);
  // 沒有性別：個人吉方無法算，其他照常
  const noGender = buildFengshui({ bazi: BAZI, birth: INPUT.date, gender: null, today: TODAY });
  assert.equal(noGender.personal, null);
  assert.ok(noGender.plan.length >= 3);
});

// ── 梅花易數
test('六十四卦：卦名拆得出上下卦，8×8 每個組合剛好一卦、卦序 1～64 不重複', () => {
  assert.equal(HEXAGRAMS.length, 64);
  assert.deepEqual([...new Set(HEXAGRAMS.map((x) => x[0]))].sort((a, b) => a - b), Array.from({ length: 64 }, (_, i) => i + 1));
  const seen = new Set();
  for (let u = 1; u <= 8; u += 1) {
    for (let l = 1; l <= 8; l += 1) {
      const hx = hexagram(u, l);
      assert.ok(hx, `${u}-${l}`);
      seen.add(hx.name);
    }
  }
  assert.equal(seen.size, 64);
  assert.equal(trigramsOf('水雷屯').upper.name, '坎');
  assert.equal(trigramsOf('水雷屯').lower.name, '震');
  assert.equal(trigramsOf('乾為天').lower.name, '乾');
});

test('觀梅占：辰年十二月十七日申時 → 澤火革初爻動，互天風姤、變澤山咸；用離火剋體兌金，但變出艮土生體，先凶後吉', () => {
  const r = castHexagram(2, 3, 1);
  assert.deepEqual([r.base.name, r.hu.name, r.bian.name], ['澤火革', '天風姤', '澤山咸']);
  // 錯卦陰陽全反、綜卦上下顛倒
  assert.deepEqual([r.cuo.name, r.zong.name], ['山水蒙', '火風鼎']);
  assert.deepEqual([r.ti.name, r.yong.name, r.relation], ['兌', '離', '用剋體']);
  // 四個階段：用卦離剋體、體互乾比和、用互巽（體剋用）、變出艮土生體
  assert.deepEqual(r.stages.map((s) => `${s.label}${s.trigram.name}${s.relation}`), ['用卦離用剋體', '體互乾比和', '用互巽體剋用', '變卦艮用生體']);
  // 書中結論：女子折花傷股，「幸變艮土，兌金得生」不至凶危 → 先凶後吉
  assert.equal(r.judgement, 'xiongThenJi');
  assert.deepEqual([r.verdict.level, r.verdict.title, r.verdict.tone], ['小吉', '先凶後吉', 'mid']);
  assert.equal(r.flow, '走勢：前段卡 → 中段順 → 後段順');
  assert.match(r.party, /體黨多/);
  // 用真實日期起卦：農曆 2000 年（庚辰）十二月十七日，申時（16 點）
  const s = Lunar.fromYmd(2000, 12, 17).getSolar();
  const t = castByTime({ y: s.getYear(), m: s.getMonth(), d: s.getDay(), h: 16 });
  assert.equal(t.base.name, '澤火革');
  assert.equal(t.moving, 1);
  assert.match(t.basis, /辰年.*12月17日申時/);
  // 丑月（小寒後）：兌金得土生，相
  assert.equal(t.season.monthZhi, '丑');
  assert.equal(t.season.state, '相');
});

test('《梅花易數》書中卦例：老人（凶）、少年（吉）、牛鳴（凶）、西林寺添勾（吉）都和書上一致', () => {
  // [上卦先天數, 下卦先天數, 動爻, 書上結論對應的總斷]
  assert.deepEqual([castHexagram(1, 5, 4).judgement, castHexagram(1, 5, 4).verdict.level], ['lifeless', '凶']); // 老人有憂色：天風姤四爻
  assert.deepEqual([castHexagram(7, 3, 5).judgement, castHexagram(7, 3, 5).verdict.level], ['huBianSheng', '吉']); // 少年有喜色：山火賁五爻
  assert.deepEqual([castHexagram(8, 6, 3).judgement, castHexagram(8, 6, 3).verdict.level], ['huBianKe', '凶']); // 牛哀鳴：地水師三爻
  assert.equal(castHexagram(7, 2, 5).verdict.tone, 'good'); // 西林寺添勾：山澤損五爻
});

test('子時換日：23:30 和隔天 00:30 是同一個子時，梅花起出同一卦（和六爻、八字一樣 23 點換日）', () => {
  const late = castByTime({ y: 2026, m: 11, d: 24, h: 23, mi: 30 });
  const early = castByTime({ y: 2026, m: 11, d: 25, h: 0, mi: 30 });
  assert.deepEqual([late.base.name, late.moving], [early.base.name, early.moving]);
  assert.match(late.basis, /23 點後的子時算隔天/);
});

test('梅花遇到閏月：照本月的數算，算式寫出「閏」，對農民曆才對得起來（V2 D1）', () => {
  // 2025/7/25 起是閏六月：8/1 是閏六月初八、7/1 是六月初七，月都算 6
  const leap = castByTime({ y: 2025, m: 8, d: 1, h: 10 });
  assert.equal(leap.basis, '農曆巳年（6）閏6月（算 6）8日巳時（6）');
  assert.equal(castByTime({ y: 2025, m: 7, d: 1, h: 10 }).basis, '農曆巳年（6）6月7日巳時（6）');
  // 年 6＋月 6＋日 8＝20 → 上卦 4（震）；再加時 6＝26 → 下卦 2（兌）、動爻 2
  assert.deepEqual([leap.base.upper.num, leap.base.lower.num, leap.moving], [4, 2, 2]);
});

test('卦義衝突：總斷吉但本卦、變卦都偏凶時要提醒打折看（天地否三爻動變天山遯）', () => {
  const c = castHexagram(1, 8, 3);
  assert.deepEqual([c.base.name, c.bian.name, c.verdict.tone], ['天地否', '天山遯', 'good']);
  assert.match(c.toneConflict, /吉要打折看/);
  assert.equal(castHexagram(1, 5, 5).toneConflict, null); // 牡丹占：總斷和卦義同方向，不提醒
  let n = 0;
  for (let u = 1; u <= 8; u += 1) for (let l = 1; l <= 8; l += 1) for (let mv = 1; mv <= 6; mv += 1) if (castHexagram(u, l, mv).toneConflict) n += 1;
  assert.ok(n > 10 && n < 50, String(n)); // 384 種裡少數
});

test('牡丹占：天風姤五爻動，互乾為天、變火風鼎；乾金三次剋體巽木、卦中無生氣 → 凶', () => {
  const r = castHexagram(1, 5, 5);
  assert.deepEqual([r.base.name, r.hu.name, r.bian.name, r.ti.name, r.yong.name], ['天風姤', '乾為天', '火風鼎', '巽', '乾']);
  assert.deepEqual(r.stages.map((s) => s.relation), ['用剋體', '用剋體', '用剋體', '體生用']);
  assert.equal(r.judgement, 'lifeless');
  assert.equal(r.verdict.level, '凶');
  assert.match(r.party, /用黨多/);
});

test('梅花總斷的先後：互變俱生、互變俱剋、只有一個剋不算無生氣、先吉後凶', () => {
  // 乾坤六爻全同，互卦取變卦之互：乾為天三爻動 → 變天澤履 → 互風火家人；坤為地二爻動 → 變地水師 → 互地雷復
  assert.equal(castHexagram(1, 1, 3).hu.name, '風火家人');
  assert.equal(castHexagram(8, 8, 2).hu.name, '地雷復');
  const all = [];
  for (let u = 1; u <= 8; u += 1) for (let l = 1; l <= 8; l += 1) for (let m = 1; m <= 6; m += 1) all.push(castHexagram(u, l, m));
  const has = (r, idx, rel) => idx.some((i) => r.stages[i].relation === rel);
  for (const r of all) {
    if (has(r, [1, 2], '用生體') && r.stages[3].relation === '用生體') assert.equal(r.judgement, 'huBianSheng', r.base.name);
    else if (has(r, [1, 2], '用剋體') && r.stages[3].relation === '用剋體') assert.equal(r.judgement, 'huBianKe', r.base.name);
    assert.ok(['大吉', '吉', '小吉', '小凶', '凶'].includes(r.verdict.level));
  }
  // 七種結論都會出現
  assert.equal(new Set(all.map((r) => r.judgement)).size, 7);
  // 天澤履初爻動：用兌比和（開頭順），用互離剋體只有一個、變出坎水洩體 → 先吉後凶，而不是「無生氣」
  const r = castHexagram(1, 2, 1);
  assert.equal(r.base.name, '天澤履');
  assert.equal(r.relation, '比和');
  assert.equal(r.stages.filter((s) => s.relation === '用剋體').length, 1);
  assert.equal(r.judgement, 'jiThenXiong');
  assert.equal(r.verdict.level, '小凶');
  // 用卦生體、變卦也利體 → 大吉
  const big = all.find((x) => x.judgement === 'bothGood' && x.relation === '用生體');
  assert.equal(big.verdict.level, '大吉');
});

test('數字起卦與體卦旺衰：給時間才判月令；不合法的數字給白話錯誤', () => {
  const n = castByNumbers(8, 16, 6); // 8、16 都是坤，6 → 上爻動
  assert.equal(n.ok, true);
  assert.equal(n.base.name, '坤為地');
  assert.equal(n.moving, 6);
  assert.match(n.position, /上爻/);
  assert.equal(n.season, null);
  // 2026-11-24 是亥月（立冬後）：坤土在亥月是囚
  const w = castByNumbers(8, 16, 6, { y: 2026, m: 11, d: 24, h: 10, mi: 0 });
  assert.deepEqual([w.season.monthZhi, w.season.state], ['亥', '囚']);
  for (const bad of [[0, 1, 1], ['a', 2, 3], [1, 2, 10000]]) assert.equal(castByNumbers(...bad).ok, false);
});

test('解惑：九類困擾都有四個具體步驟；結論只照卦的吉凶，不被今年的運勢改等級（V2 X2）', () => {
  assert.equal(TOPICS.length, 9);
  for (const t of TOPICS) assert.equal(t.steps.length, 4, t.id);
  assert.ok(TOPICS.find((t) => t.id === 'health').steps.some((s) => s.includes('1925')));
  assert.ok(TOPICS.find((t) => t.id === 'love').steps.some((s) => s.includes('113')));
  const good = castHexagram(1, 1, 3); // 用乾比和、變兌比和 → 始終皆順
  const bad = castHexagram(1, 5, 5); // 牡丹占 → 凶
  assert.equal(good.verdict.tone, 'good');
  assert.equal(bad.verdict.tone, 'care');
  assert.equal(overall(good.verdict).text, '卦象吉：放心往前，把握接下來幾週。');
  assert.equal(overall(bad.verdict).text, '卦象凶：現在阻力比較大，先守住、照顧好自己，等時機或換一個方法。');
  assert.equal(overall(castHexagram(2, 3, 1).verdict).text, '卦象小吉：事情可以做，但要照步驟來，別期待一次到位。');
  // 以前把今年的運勢當第二個參數加進來：凶卦碰上好年變成「事情可以做」、吉卦碰上差年降成中等。
  // 梅花 384 種結果逐一看：等級就是卦的等級，多給年運也改不了
  const seen = new Set();
  for (let u = 1; u <= 8; u += 1) for (let l = 1; l <= 8; l += 1) for (let m = 1; m <= 6; m += 1) {
    const v = castHexagram(u, l, m).verdict;
    seen.add(v.tone);
    for (const year of ['good', 'mid', 'hard']) {
      const o = overall(v, year, '媽媽');
      assert.equal(o.tone, v.tone, `${u}${l}${m} ${year}`);
      assert.ok(o.text.startsWith(`卦象${v.level}：`), `${u}${l}${m} ${year}：${o.text}`);
      assert.doesNotMatch(o.text, /今年|運勢|媽媽/);
    }
  }
  assert.deepEqual([...seen].sort(), ['care', 'good', 'mid']);
});

test('金錢卦的結論看六爻用神：有力無傷吉、一助一傷中平、無力又受傷凶；今年的運勢不改等級', () => {
  const ly = (tone) => ({ tone, yong: { qin: '官鬼', level: { good: '有力', mid: '一助一傷', care: '無力' }[tone] } });
  assert.deepEqual(liuyaoVerdict(ly('good')), { tone: 'good', level: '吉', title: '六爻用神官鬼有力' });
  assert.deepEqual([liuyaoVerdict(ly('mid')).level, liuyaoVerdict(ly('care')).level], ['中平', '凶']);
  assert.match(overall(liuyaoVerdict(ly('care')), 'good').text, /^卦象凶：現在阻力比較大/);
  assert.match(overall(liuyaoVerdict(ly('mid')), 'hard').text, /^卦象中平：事情可以做/);
  assert.equal(overall(liuyaoVerdict(ly('good')), 'hard').tone, 'good');
});

// ── 工作方向
test('工作性質：兩個以上系統一致才算，每一票標出依據；喜用五行對應行業', () => {
  const r = buildCareer({ natal: NATAL, bazi: BAZI, ziwei: ZIWEI, birth: INPUT.date, bloodType: 'O', today: TODAY, lifePathNumber: 6 });
  assert.equal(r.consensus, true);
  for (const n of r.natures) {
    assert.ok(n.count >= 2 && n.sources.length === n.count && NATURES[n.key], n.key);
  }
  assert.equal(r.natures[0].label, '公眾溝通型');
  assert.ok(r.points.some((p) => p.system === '血型'));
  assert.equal(r.industries.primary, yongShen(BAZI).primary);
  assert.deepEqual(r.industries.list.slice(0, 3), INDUSTRY.火.slice(0, 3));
});

test('未來方向：三年各有重點與宜忌，大運、紫微大限都算得出來；沒有時間與性別也不出錯', () => {
  const r = buildCareer({ natal: NATAL, bazi: BAZI, ziwei: ZIWEI, birth: INPUT.date, today: TODAY, lifePathNumber: 6 });
  const f = r.future;
  assert.deepEqual(f.years.map((y) => y.year), [2026, 2027, 2028]);
  // 2026 丙午、2027 丁未：天干火是喜用 → 順；2028 戊申：土不是喜用也不是忌 → 平
  // 干支各自看喜忌：2026 丙午（火火都喜）、2027 丁未（火喜土平）順；2028 戊申的地支申金是忌神 → 辛苦（以前只看天干戊土會判成平）
  assert.deepEqual(f.years.map((y) => y.tone), ['good', 'good', 'hard']);
  assert.ok(f.years.every((y) => y.headline && y.doList.length && y.points.length >= 2));
  assert.match(f.years[0].points.find((p) => p.system === '占星').text, /木星（機會）走到第 12 宮獅子座/);
  assert.deepEqual([f.dayun.current.ganzhi, f.dayun.next.ganzhi], ['丁亥', '戊子']);
  assert.deepEqual([f.decade.current.palace, f.decade.next.palace], ['田宅', '官祿']);
  const bare = { date: INPUT.date, time: null, tz: 'Asia/Taipei', place: null, fold: null };
  const r2 = buildCareer({ natal: buildNatal(bare), bazi: buildBazi(bare, {}), ziwei: null, birth: INPUT.date, today: TODAY, lifePathNumber: 6 });
  assert.ok(r2.natures.length >= 1);
  assert.equal(r2.future.dayun, null);
  assert.equal(r2.future.decade, null);
});

test('解惑的「今年」照那一年的年紀講（byAge）：長輩、孩子不寫跑業務、升遷；吉凶、太歲照算；工作頁和上班年紀照舊（第十四輪）', () => {
  // 2026-12-18 重現：頁首選 64 歲的媽媽（虛構）起卦，解惑寫「今年是「機會與副業的一年」：跑業務、開發客戶、經營副業」；
  // 6 歲的孩子也拿到「爭取升遷、考公職或證照」。改用人生時間軸同一套年紀版的流年講法（lifeline-texts.js 的 yearOf）
  const WORK = /業務|客戶|副業|升遷|加薪|轉職|創業|公職|公司|本業|主管|團隊|接案|個人品牌|職位|曝光|證照/;
  const seen = { old: new Set(), young: new Set() };
  let workHits = 0;
  // 連續 10 天出生：日干輪過一圈，2026 丙午年對每個人是不同的十神，十種講法都測到
  for (let d = 1; d <= 10; d += 1) {
    for (const [life, y, g] of [['old', 1962, '女'], ['young', 2020, '男']]) {
      const input = { date: { y, m: 11, d }, time: { h: 9, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
      const base = { natal: buildNatal(input), bazi: buildBazi(input, { gender: g, today: TODAY }), ziwei: null, birth: input.date, today: TODAY, lifePathNumber: 6 };
      const work = buildCareer(base).future.years;
      const aged = buildCareer({ ...base, byAge: true }).future.years;
      aged.forEach((yr, i) => {
        const w = work[i];
        const t = yearOf(yr.shishen, life);
        const tag = `${y}/11/${d} ${yr.year}（${yr.shishen}）`;
        assert.equal(yr.shishen, w.shishen, tag);
        assert.equal(yr.headline, t.theme, tag);
        assert.equal(yr.doList[0], (life === 'young' ? t.study : t.life).replace(/。$/, ''), tag);
        assert.equal(yr.watchList[0], t.watch.replace(/。$/, ''), tag);
        // 只改講法：吉凶、生命靈數、太歲與沖照舊，條數一樣
        assert.equal(yr.tone, w.tone, tag);
        // 依據：生命靈數、占星一字不差；八字那一句的喜忌和十神白話也照年紀講（人生時間軸同一句，V2 第 7 輪），其他字照舊
        const ln = liunian(base.bazi, [yr.year])[0];
        const say = (own) => `${toneText(ln.tone, own)}${shishenTextOf(yr.shishen, own) || ln.shishenText}`;
        assert.ok(w.points[0].text.endsWith(say('work')), tag);
        assert.deepEqual(yr.points, [{ system: '八字', text: w.points[0].text.replace(say('work'), say(life)) }, ...w.points.slice(1)], tag);
        assert.equal(yr.doList.length, w.doList.length, tag);
        assert.equal(yr.watchList.length, w.watchList.length, tag);
        // 太歲、伏吟、天剋地沖這幾條照算（種類、順序一樣）；冒號後面的柱位和做法照年紀講（第十六輪，下一條測試）
        const kinds = (list) => list.filter((x) => !x.startsWith('土星')).slice(1).map((x) => x.split('：')[0]);
        assert.deepEqual(kinds(yr.watchList), kinds(w.watchList), tag);
        for (const x of [yr.headline, ...yr.doList, ...yr.watchList, yr.points[0].text]) assert.doesNotMatch(x, WORK, `${tag}：${x}`);
        if ([w.headline, ...w.doList, ...w.watchList].some((x) => WORK.test(x))) workHits += 1;
        seen[life].add(yr.shishen);
      });
    }
  }
  assert.equal(seen.old.size, 10);
  assert.equal(seen.young.size, 10);
  // 工作頁（沒傳 byAge）照舊講工作：這個測試抓得到上班族講法
  assert.ok(workHits >= 30, String(workHits));
  // 木星、土星走到第 10 宮那一行也照年紀講（上面的生日碰不到土星，另外挑碰得到的）
  const tenth = (y, m, d, h, g) => {
    const input = { date: { y, m, d }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
    const years = buildCareer({ natal: buildNatal(input), bazi: buildBazi(input, { gender: g, today: TODAY }), ziwei: null, birth: input.date, today: TODAY, lifePathNumber: 6, byAge: true }).future.years;
    return [...new Set(years.flatMap((yr) => [...yr.doList, ...yr.watchList].filter((x) => /^(木星|土星)/.test(x))))];
  };
  assert.deepEqual(tenth(2020, 5, 5, 10, '男'), ['土星在事業宮：要求變多、進步慢，基本功打穩最重要']);
  assert.deepEqual(tenth(1962, 5, 5, 10, '女'), ['土星在事業宮：要扛的事變多，量力而為，別什麼都攬下來']);
  assert.deepEqual(tenth(2020, 11, 1, 6, '男'), ['木星進事業宮：表現容易被看見，適合參加比賽、爭取當幹部']);
  assert.deepEqual(tenth(1962, 11, 1, 6, '女'), ['木星進事業宮：在家裡、社區受人敬重，適合出面幫忙、傳承經驗']);
  // 上班年紀照舊：byAge 不改任何字
  const adult = { natal: NATAL, bazi: BAZI, ziwei: ZIWEI, birth: INPUT.date, today: TODAY, lifePathNumber: 6 };
  assert.deepEqual(buildCareer({ ...adult, byAge: true }).future, buildCareer(adult).future);
});

test('解惑的「今年」太歲句和伏吟、天剋地沖、沖大運也照那一年的年紀講（byAge）：柱位、做法換成孩子、長輩的；工作頁照舊（第十六輪）', () => {
  // 2026-12-18 第十六輪重現（虛構）：6 歲的小寶、15 歲的小安在解惑的時機卡寫「沖太歲：重大變動前多規劃」「破太歲：重大變動前多規劃」；
  // 小寶 8 歲那年（2028）日柱伏吟寫「自己與伴侶方面的事容易重複」；媽媽 69 歲那年（2031）月柱伏吟寫「工作與兄弟同儕方面」
  const yearsAt = (date, time, gender, today, byAge = true) => {
    const input = { date, time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
    return buildCareer({ natal: buildNatal(input), bazi: buildBazi(input, { gender, today }), ziwei: null, birth: date, today, lifePathNumber: 6, byAge }).future.years;
  };
  const BAO = [{ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男'];
  const AN = [{ y: 2011, m: 9, d: 9 }, { h: 8, mi: 0 }, '女'];
  const MOM = [{ y: 1962, m: 11, d: 20 }, { h: 9, mi: 0 }, '女'];
  const DEC = { y: 2026, m: 12, d: 24 };
  // 孩子：太歲的做法是家人多陪伴；柱位講自己的生活與心情
  assert.ok(yearsAt(...BAO, DEC)[0].watchList.includes('沖太歲：家人多陪伴、多照應'));
  assert.ok(yearsAt(...AN, DEC)[0].watchList.includes('破太歲：家人多陪伴、多照應'));
  assert.ok(yearsAt(...BAO, { y: 2028, m: 6, d: 1 })[0].watchList.includes('伏吟：自己的生活與心情方面的事容易重複、反覆，宜靜不宜動'));
  // 長輩：做法是和家人商量；柱位講兄弟朋友與手上的事
  const mom31 = yearsAt(...MOM, { y: 2031, m: 6, d: 1 })[0].watchList;
  assert.ok(mom31.includes('破太歲：重大決定和家人商量'), mom31.join('｜'));
  // 第十八輪：長輩的月柱是「手上的事」，伏吟那一句不再接「方面的事」（以前寫成「手上的事方面的事」）
  assert.ok(mom31.includes('伏吟：兄弟朋友與手上的事容易重複、反覆，宜靜不宜動'), mom31.join('｜'));
  assert.ok(!mom31.some((t) => /事方面的事/.test(t)), mom31.join('｜'));
  assert.ok(mom31.includes('天剋地沖：子女晚輩與規劃方面變動大，重大決定和家人商量'), mom31.join('｜'));
  assert.ok(yearsAt(...MOM, { y: 2030, m: 6, d: 1 })[0].watchList.includes('沖大運：這十年的運勢在這一年轉折更明顯，重大決定和家人商量'));
  // 每一年照那一年的年紀：小安 2029 年滿 18 歲，那一年的沖太歲照大人講
  assert.ok(yearsAt(...AN, { y: 2028, m: 6, d: 1 })[1].watchList.includes('沖太歲：重大變動前多規劃'));
  // 工作頁（沒傳 byAge）照舊
  assert.ok(yearsAt(...BAO, DEC, false)[0].watchList.includes('沖太歲：重大變動前多規劃'));
  assert.ok(yearsAt(...MOM, { y: 2031, m: 6, d: 1 }, false)[0].watchList.includes('伏吟：工作與兄弟同儕方面的事容易重複、反覆，宜靜不宜動'));
});
