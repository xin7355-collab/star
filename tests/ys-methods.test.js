// 喜用神三種取法並列、改選、用過去的年份核對（js/core/ys-methods.js，2026-12-22 使用者要的是準確）。
// 人物都是虛構的。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crowd, chartsOf } from './helpers/people.js';
import { buildBazi, yongShen, ganzhiTone, yearGanZhi, chartKey, WUXING, YS_METHOD } from '../js/core/bazi.js';
import { geju } from '../js/core/geju.js';
import { tiaohou } from '../js/core/tiaohou.js';
import { verdictOfYear } from '../js/core/verdict-span.js';
import { buildReading } from '../js/core/reading.js';
import { peopleMaster } from '../js/core/people-need.js';
import { computeMaya } from '../js/core/maya.js';
import { METHODS, PAST_MIN, pickOf, storedPick, agreementOf, yearToneBy, checkPast } from '../js/core/ys-methods.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const inputOf = (y, m, d, h) => ({ date: { y, m, d }, time: h === null ? null : { h, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null });
const chart = ([y, m, d, h, gender], more = {}) => buildBazi({ ...inputOf(y, m, d, h), ...more }, { gender, today: TODAY });
const GRAN = [1945, 2, 2, 7, '女'];
const ME = [1990, 8, 15, 6, '男'];
const MOM = [1962, 11, 20, 9, '女'];
const three = (b) => METHODS.map((m) => { const p = pickOf(b, m.id); return `${p.primary}${p.secondary}忌${p.avoid.join('')}`; });
/** 整批檢查用：72 位虛構人物，一半沒有出生時間 */
const PEOPLE = Array.from({ length: 72 }, (_, k) => { const p = crowd(k); return { who: p.who, ...chartsOf(k % 2 ? p : { ...p, time: null }, TODAY) }; });

test('三種取法各取什麼：手排對過的五張盤', () => {
  // 阿嬤：壬水生在丑月、身弱。扶抑取生它的金、同類的水；調候十二月壬水先丙後甲（《窮通寶鑑》），忌剋火的水、剋木的金；
  // 格局丑月本氣己土是正官：喜財、印護官，怕傷官（木）、財過頭
  const gran = chart(GRAN);
  assert.equal(gran.dayMaster.gan + gran.pillars[1].zhi, '壬丑');
  assert.deepEqual([tiaohou(gran).use, geju(gran).name], [['丙', '甲'], '正官格']);
  assert.deepEqual(three(gran), ['金水忌土火', '火木忌水金', '金水忌木火']);
  // 王小明：壬水生在申月、身強。調候七月壬水先戊後丁，忌剋土的木、剋火的水
  const me = chart(ME);
  assert.deepEqual(tiaohou(me).use, ['戊', '丁']);
  assert.deepEqual(three(me), ['火木忌金水', '土火忌木水', '木火忌土金']);
  // 林小美、媽媽陳美玲、小安
  assert.deepEqual(three(chart([1992, 3, 9, 14, '女'])), ['金土忌水木', '金土忌火木', '金土忌火木']);
  assert.deepEqual(three(chart(MOM)), ['土火忌金水', '土金忌木火', '土火忌水']);
});

test('每張盤三種都有主要、其次和至少一個忌，互不重複（72 人，一半沒有出生時間）；扶抑法就是原本的喜用神', () => {
  for (const { who, bazi } of PEOPLE) {
    for (const { id } of METHODS) {
      const p = pickOf(bazi, id);
      const like = [p.primary, p.secondary];
      assert.ok([...like, ...p.avoid].every((w) => WUXING.includes(w)), `${who} ${id} ${JSON.stringify(p)}`);
      assert.equal(new Set([...like, ...p.avoid]).size, 2 + p.avoid.length, `${who} ${id} ${JSON.stringify(p)}`);
      assert.ok(p.avoid.length >= 1 && p.avoid.length <= 3, `${who} ${id}`);
    }
    const own = yongShen(bazi);
    assert.deepEqual(pickOf(bazi, 'fuyi'), { method: 'fuyi', primary: own.primary, secondary: own.secondary, avoid: own.avoid, listed: [own.primary, own.secondary] }, who);
  }
});

test('一不一致：三種都要同一個是把握高；分界附近、沒有都要是普通；有一種相反、或外格反著取是把握低', () => {
  const say = (c) => { const a = agreementOf(chart(c)); return [a.sure, a.short, a.text]; };
  assert.deepEqual(say(ME), ['high', '三種取法一致', '三種取法都要「火」，把握高。']);
  assert.deepEqual(say(MOM), ['mid', '把握普通', '三種取法都要「土」，但強弱在分界附近，也有人會取「火」：把握普通。']);
  assert.deepEqual(say([2011, 9, 9, 8, '女']), ['mid', '把握普通', '另外兩種沒有反對「水」，也沒有都要它：把握普通。']);
  assert.deepEqual(say(GRAN), ['low', '取法不同，把握低', '三種取法不同，把握低：先照扶抑法。']);
  // 三姨：三種都要水，但合從兒格的條件，順勢取用的一派要火
  assert.deepEqual(say([1954, 6, 7, 13, '女']), ['low', '取法不同，把握低', '這張盤合「從兒格」的條件，順勢取用的一派反而要「火」，把握低：先照扶抑法。']);
  // 每一種一句，同一句不寫兩派；畫面上標的字
  const a = agreementOf(chart(GRAN));
  assert.equal(a.detail, '扶抑法（看日主強弱）要「金、水」。調候法（看出生季節）要「火、木」。格局法（看出生月份）要「金、水」。');
  assert.deepEqual(a.rows.map((r) => r.view), ['now', 'differ', 'same']);
  // 72 人三種把握都出現過，標的字和規則對得上
  const seen = new Set();
  for (const { who, bazi } of PEOPLE) {
    const x = agreementOf(bazi);
    seen.add(x.sure);
    const own = yongShen(bazi);
    const p = own.primary;
    for (const r of x.rows.filter((o) => o.id !== 'fuyi')) {
      const clash = r.pick.avoid.includes(p) || own.avoid.includes(r.pick.primary);
      assert.equal(r.view === 'differ', clash, `${who} ${r.name}`);
      if (clash) assert.equal(x.sure, 'low', who);
      if (r.view === 'same') assert.ok(r.pick.listed.includes(p), `${who} ${r.name}`);
    }
  }
  assert.deepEqual([...seen].sort(), ['high', 'low', 'mid']);
});

test('改選別種取法：全 App 的喜忌、每一年的順不順都照它；格局和「自己的」扶抑法結果不變；四柱變了就停用', () => {
  const b = chart(GRAN);
  assert.equal(storedPick(b, 'fuyi'), null, '扶抑法是預設，不存');
  assert.equal(storedPick(b, 'nope'), null);
  const ys = storedPick(b, 'tiaohou');
  assert.deepEqual(ys, { method: 'tiaohou', primary: '火', secondary: '木', avoid: ['水', '金'], key: chartKey(b.pillars) });
  const c = chart(GRAN, { ys });
  const now = yongShen(c);
  assert.deepEqual([now.method, now.primary, now.secondary, now.avoid, now.borderline, now.alt], ['tiaohou', '火', '木', ['水', '金'], false, null]);
  assert.deepEqual(now.reasons.at(-1), '這張盤改照調候法取：出生的季節最先要「火」，其次「木」。');
  // 丙午年：扶抑法天干、地支都忌，改照調候法都是喜
  assert.deepEqual([ganzhiTone(b, '丙午').text, ganzhiTone(c, '丙午').text].map((t) => /忌/.test(t)), [true, false]);
  assert.deepEqual([-1, 1], [yearToneBy(b, pickOf(b, 'fuyi'), 2026), yearToneBy(c, pickOf(c, 'tiaohou'), 2026)]);
  const natal = {};
  const [was, is] = [b, c].map((x) => verdictOfYear(2026, { bazi: x, ziwei: null, natal }).level);
  assert.notEqual(was, is);
  // 原本的扶抑法、格局都不受影響：三種並列要比的是各自的結果
  assert.deepEqual(yongShen(c, { own: true }), yongShen(b));
  // （大運那一段的「和喜用神說法相反」要照現在用的那種比，所以不比）
  assert.deepEqual({ ...geju(c), dayun: null }, { ...geju(b), dayun: null });
  assert.deepEqual(three(c), three(b));
  const a = agreementOf(c);
  assert.deepEqual([a.cur, a.rows.map((r) => r.view), a.text], ['tiaohou', ['differ', 'now', 'differ'], '三種取法不同，把握低：先照調候法。']);
  // 三姨合從兒格的條件：改選以後，格局卡照樣寫「外格不照一般的成敗看」，順勢那一派也還是並列
  const aunt = [1954, 6, 7, 13, '女'];
  const w = chart(aunt);
  const wc = chart(aunt, { ys: storedPick(w, 'geju') });
  assert.deepEqual([geju(wc).notes, yongShen(wc).special.name], [geju(w).notes, '從兒格']);
  assert.ok(geju(w).notes.some((t) => t.includes('從兒格')));
  assert.equal(agreementOf(wc).text, '這張盤合「從兒格」的條件，順勢取用的一派反而要「火」，把握低：先照格局法。');
  // 生日改過（四柱不同）：存的那份不套，照扶抑法；沒有出生時間的盤也認得自己的四柱
  const moved = chart([1945, 2, 3, 7, '女'], { ys });
  assert.deepEqual([moved.ysPick, yongShen(moved).method], [null, 'fuyi']);
  const noHour = chart([1988, 3, 3, null, '男']);
  assert.match(chartKey(noHour.pillars), /^\p{Script=Han}{6}－$/u);
  assert.equal(yongShen(chart([1988, 3, 3, null, '男'], { ys: storedPick(noHour, 'geju') })).method, 'geju');
});

test('過去的年份：不滿 5 年、只有順或只有不順都先不比，說還差什麼', () => {
  const b = chart(GRAN);
  const need = (list) => checkPast(b, list).need;
  assert.equal(PAST_MIN, 5);
  assert.equal(need([]), '再記 5 年就能比');
  assert.equal(need([{ y: 1990, v: 1 }, { y: 1991, v: -1 }]), '再記 3 年就能比');
  const five = [1990, 1991, 1992, 1993, 1994];
  assert.equal(need(five.map((y) => ({ y, v: 0 }))), '還要有過得順的年份才比得出來');
  assert.equal(need(five.map((y, i) => ({ y, v: i ? 0 : 1 }))), '還要有不順的年份才比得出來');
  assert.equal(checkPast(b, five.map((y, i) => ({ y, v: [1, -1, 0, 1, -1][i] }))).ready, true);
});

test('過去的年份：照某一種取法記的 12 年，那一種全部對上、明顯比亂猜好；亂記的看不出來；同一份資料每次結果一樣', () => {
  const b = chart(GRAN);
  for (const id of ['fuyi', 'tiaohou']) {
    const pick = pickOf(b, id);
    const years = [];
    for (let y = 1960; years.length < 12; y += 1) { const v = yearToneBy(b, pick, y); if (v) years.push({ y, v }); }
    const c = checkPast(b, years);
    const row = c.rows.find((r) => r.id === id);
    assert.deepEqual([row.hit, row.miss, row.score], [12, 0, 12], id);
    assert.ok(c.best.includes(id) && c.level === 'strong' && c.pct <= 5, `${id} ${JSON.stringify(c)}`);
    assert.deepEqual(checkPast(b, years), c);
  }
  // 干支兩年一組（天干同一個五行）：一順一不順交錯，三種都不會特別合
  const mixed = Array.from({ length: 12 }, (_, i) => ({ y: 1980 + i, v: i % 2 ? 1 : -1 }));
  const m = checkPast(b, mixed);
  assert.deepEqual([m.ready, m.level], [true, 'none'], JSON.stringify(m));
  // 對上、相反照定義數：普通的年份不算對上也不算相反
  const one = checkPast(b, [{ y: 2026, v: 1 }, { y: 2020, v: -1 }, { y: 1990, v: 0 }, { y: 1991, v: 0 }, { y: 1992, v: 0 }]);
  const tone = (y) => yearToneBy(b, pickOf(b, 'fuyi'), y);
  const want = [[2026, 1], [2020, -1], [1990, 0], [1991, 0], [1992, 0]];
  assert.deepEqual([one.rows[0].hit, one.rows[0].miss], [want.filter(([y, v]) => tone(y) === v).length, want.filter(([y, v]) => tone(y) * v < 0).length]);
});

test('對照組也要「三種挑最好」：亂記 5 年時，說「有參考價值」的比例不能超過 5% 太多（200 份亂記的資料）', () => {
  // 只拿一種去比打亂的結果、卻從三種裡挑最好的報出來，會把運氣當成準：這裡用亂記的資料量誤報率
  let strong = 0;
  let seed = 7;
  const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const list = PEOPLE.filter((_, k) => k % 7 === 0).map((p) => p.bazi);
  let n = 0;
  for (let k = 0; k < 200; k += 1) {
    const b = list[k % list.length];
    const years = Array.from({ length: 8 }, (_, i) => ({ y: 1990 + i * 4 + Math.floor(rand() * 4), v: Math.floor(rand() * 3) - 1 }));
    const c = checkPast(b, years);
    if (!c.ready) continue;
    n += 1;
    if (c.level === 'strong') strong += 1;
  }
  assert.ok(n >= 150, `可以比的有 ${n} 份`);
  assert.ok(strong / n <= 0.09, `亂記卻說有參考價值的：${strong}/${n}`);
});

test('取法的名字三種都有，畫面、老師卡、交叉分析共用同一份', () => {
  assert.deepEqual(METHODS.map((m) => [m.id, m.name]), Object.entries(YS_METHOD));
  assert.equal(yearGanZhi(2026), '丙午');
});

test('外格取的五行和現在用的一樣時，不說「正好相反」、也不說「換成」；不一樣才並列（綜合解讀、五種人）', () => {
  // 1995/8/12 07:00 合化金格，扶抑也先要金；三姨合從兒格、扶抑要水、順勢取火
  const textOf = (c) => {
    const b = chart(c);
    const r = buildReading({ natal: null, bazi: b, ziwei: null, birth: { y: c[0], m: c[1], d: c[2] }, maya: computeMaya({ y: c[0], m: c[1], d: c[2] }), today: TODAY, gender: c[4], bloodType: '' });
    return [yongShen(b).reasons.at(-1), JSON.stringify(r), JSON.stringify(peopleMaster(b, yongShen(b), { year: 2026 }).why)];
  };
  const same = textOf([1995, 8, 12, 7, '女']);
  assert.match(same[0], /喜用取「金、.」，和扶抑法一樣先要這個五行。$/);
  assert.doesNotMatch(same.join(''), /正好相反|最需要的就換成|和扶抑法相反/);
  const differ = textOf([1954, 6, 7, 13, '女']);
  assert.match(differ[0], /喜用取「火、.」，和扶抑法相反；兩派說法並列。$/);
  assert.match(differ[1], /從格一派的喜用正好相反/);
  assert.match(differ[2], /喜用改取「火」，最需要的就換成/);
});
