// 老師卡的時間尺度與「依據與限制」（V2 第 2 批：L2 先接八字、綜合解讀兩個工具）。
// 每一點都標講的是一生（本命）、這十年還是今年；年那一點的年份就是卡片標題那一年，十年那一點的期間就是這步大運的交運日。
// 依據的流派、出處代號都查得到（sources.js），只列這張卡真的用到的；限制句和斷語過同一套口吻檢查。離線可跑。
// 例子都是虛構人物（王小明、阿嬤、三姨、堂叔、小安），期望值照實際排出來的盤寫死，不用同一個函式反推。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baziMaster } from '../js/core/master-texts.js';
import { synthesize } from '../js/core/synthesis.js';
import { buildReading, dominantShishen } from '../js/core/reading.js';
import { buildBazi, yongShen, ganzhiTone } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { geju } from '../js/core/geju.js';
import { agreementOf, storedPick } from '../js/core/ys-methods.js';
import { DAYMASTER } from '../js/core/reading-texts.js';
import { lifeAt } from '../js/core/age.js';
import { addDays } from '../js/core/date.js';
import { SCALES } from '../js/core/contract.js';
import { SCHOOLS, CITES, citeText, basisText } from '../js/core/sources.js';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const at = (y, m, d, time) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: time ? { lon: 121.5, lat: 25.04 } : null, fold: null });
// 有時間的大人、調候和扶抑相反的長輩、外格的長輩、沒有出生時間的長輩、孩子
const CHARTS = {
  王小明: [at(1990, 8, 15, { h: 6, mi: 20 }), '男'],
  阿嬤: [at(1945, 2, 2, { h: 7, mi: 0 }), '女'],
  三姨: [at(1954, 6, 7, { h: 13, mi: 0 }), '女'],
  堂叔: [at(1958, 3, 9, null), '男'],
  小安: [at(2011, 9, 9, { h: 8, mi: 0 }), '女'],
};

/** 和命盤分頁（views/destiny.js 的 drawBazi）同一組參數組八字老師卡 */
/** method：這個人改選了哪一種取用神（ys-methods.js） */
function baziCard(name, method = 'fuyi') {
  const [inp, gender] = CHARTS[name];
  const own = buildBazi(inp, { gender, today: TODAY });
  const b = method === 'fuyi' ? own : buildBazi({ ...inp, ys: storedPick(own, method) }, { gender, today: TODAY });
  const ys = yongShen(b);
  const g = geju(b);
  const cur = b.yun.list.find((d) => d.current);
  const next = b.yun.list[b.yun.list.indexOf(cur) + 1];
  const m = baziMaster({
    name, ys, gejuStatus: g ? g.status : null,
    dayun: { ganzhi: cur.ganzhi, tone: ganzhiTone(b, cur.ganzhi), start: cur.start, end: addDays(cur.next, -1) },
    dm: b.dayMaster, image: DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, ''),
    dom: dominantShishen(b), geju: g, nextYun: next ? { ganzhi: next.ganzhi, startYear: next.startYear, tone: ganzhiTone(b, next.ganzhi) } : null,
    year: TODAY.y, birthYear: b.birthYear, life: lifeAt(b.birthYear, TODAY.y), agree: agreementOf(b), noHour: !b.pillars[3],
  });
  return { b, ys, g, cur, m };
}

/** 和命盤分頁的綜合解讀（drawReading）同一組資料：沒有出生時間就沒有星盤和紫微 */
function reading(name, { bloodType = '' } = {}) {
  const [inp, gender] = CHARTS[name];
  return buildReading({
    natal: inp.time ? buildNatal(inp) : null, bazi: buildBazi(inp, { gender, today: TODAY }), ziwei: inp.time ? buildZiwei(inp, { gender, at: TODAY }) : null,
    birth: inp.date, maya: computeMaya(inp.date), today: TODAY, gender, bloodType,
  });
}

/** 每一點都有登記過的時間尺度，期間的種類和尺度一致、有名稱 */
function checkScales(points, label) {
  for (const p of points) {
    assert.ok(Object.hasOwn(SCALES, p.scale), `${label}「${p.claim}」沒有時間尺度（${p.scale}）`);
    assert.ok(p.period && p.period.type === p.scale, `${label}「${p.claim}」的期間和尺度不一致`);
    assert.ok(p.period.label, `${label}「${p.claim}」的期間沒有名稱`);
  }
}

/** 依據的代號都查得到：流派在 SCHOOLS、出處在 CITES，畫面換成字以後一個都沒有掉 */
function checkCodes(basis, label) {
  for (const k of basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), `${label} 流派代號 ${k} 沒登記`);
  for (const id of basis.cites) assert.ok(Object.hasOwn(CITES, id) && citeText(id), `${label} 出處代號 ${id} 沒登記`);
  const t = basisText(basis);
  assert.equal(t.schools.length, new Set(basis.schools).size, label);
  assert.equal(t.cites.length, new Set(basis.cites).size, label);
}

test('八字老師卡：每一點都標時間尺度——十年那一點是這步大運（交運日到下一步交運日的前一天），其餘是一生的事', () => {
  for (const name of Object.keys(CHARTS)) {
    const { cur, m } = baziCard(name);
    checkScales(m.points, name);
    const yun = m.points.filter((p) => p.scale === 'decade');
    assert.equal(yun.length, 1, `${name} 只有大運那一點是十年`);
    assert.match(yun[0].claim, /^現在這十年/, name);
    assert.deepEqual(yun[0].period, { type: 'decade', label: `${cur.ganzhi}大運`, start: cur.start, end: addDays(cur.next, -1) }, name);
    assert.deepEqual([...new Set(m.points.filter((p) => p !== yun[0]).map((p) => p.scale))], ['natal'], name);
  }
  // 期間寫死幾個（和大運卡同一組交運日）：王小明丁亥運 2018/8/10 起、2028/8/10 交戊子運；
  // 堂叔沒有出生時間，交運日照中午推（前後差幾個月，限制句寫明）
  assert.deepEqual(baziCard('王小明').m.points.find((p) => p.scale === 'decade').period, { type: 'decade', label: '丁亥大運', start: { y: 2018, m: 8, d: 10 }, end: { y: 2028, m: 8, d: 9 } });
  assert.deepEqual(baziCard('堂叔').m.points.find((p) => p.scale === 'decade').period, { type: 'decade', label: '辛酉大運', start: { y: 2017, m: 3, d: 25 }, end: { y: 2027, m: 3, d: 24 } });
  // 呼叫端沒給交運日（舊的呼叫方式、只知道干支）：期間只有名稱，不猜日子
  const { ys } = baziCard('王小明');
  const bare = baziMaster({ ys, dayun: { ganzhi: '丁亥', tone: { gan: '喜', zhi: '忌', text: '' } } });
  assert.deepEqual(bare.points.find((p) => p.scale === 'decade').period, { type: 'decade', label: '丁亥大運' });
  checkScales(bare.points, '沒給交運日');
});

test('八字老師卡的依據與限制：只列這張卡用到的流派和出處（扶抑、調候、格局三種都比過，外格、沒有出生時間各自才列），代號都查得到，限制句過口吻檢查', () => {
  const FUYI = '喜用神照扶抑法取：看日主強弱，取讓五行平衡的那一個。調候法看季節、格局法看出生月份，三種有時不同；開運佈置、幸運色照扶抑法，在「五行與喜用神」可以核對、改選。';
  for (const name of Object.keys(CHARTS)) {
    const { b, ys, g, m } = baziCard(name);
    checkCodes(m.basis, name);
    assert.deepEqual(lintMaster(m, { birthYear: b.birthYear, year: TODAY.y }), [], `${name} 文案（含限制句）`);
    // 沒有改選就照扶抑法，第一句就講明；調候、格局兩種都比過所以都列；其餘照這張盤有沒有用到
    assert.equal(m.basis.schools[0], 'fuyi', name);
    assert.equal(m.basis.limits[0], FUYI, name);
    assert.equal(m.basis.schools.includes('geju') && m.basis.cites.includes('bazi:格局'), !!g.status, `${name} 格局`);
    assert.equal(m.basis.schools.includes('tiaohou') && m.basis.cites.includes('bazi:調候'), true, `${name} 調候`);
    assert.equal(m.basis.schools.includes('waige'), !!ys.special, `${name} 外格`);
    assert.equal(m.basis.limits.some((t) => t.startsWith('沒有出生時間')), !b.pillars[3], `${name} 沒有出生時間`);
    assert.ok(m.basis.limits.some((t) => t.startsWith('大運的好壞照喜用神')), `${name} 有大運那一點就講交運日怎麼來的`);
  }
  // 改選了別種取法：流派第一個就是那一種（不重複列）、限制句寫明改照哪一種，口吻檢查照過
  for (const name of Object.keys(CHARTS)) {
    for (const [method, label] of [['tiaohou', '調候法'], ['geju', '格局法']]) {
      const { b, m } = baziCard(name, method);
      checkCodes(m.basis, `${name} ${method}`);
      assert.equal(m.basis.schools[0], method, name);
      assert.equal(new Set(m.basis.schools).size, m.basis.schools.length, `${name} ${method} 流派重複`);
      assert.equal(m.basis.limits[0], `喜用神改照${label}取，運勢、開運佈置、幸運色都照它；在「五行與喜用神」可以換回扶抑法。`, name);
      assert.match(m.verdict, /照改選的取法/, name);
      assert.deepEqual(lintMaster(m, { birthYear: b.birthYear, year: TODAY.y }), [], `${name} 改照${label}`);
    }
  }
  // 寫死畫面上的字：三種取法都比過，出處兩本；三姨是外格，多列外格一派
  assert.deepEqual(basisText(baziCard('阿嬤').m.basis, { sect: 1 }), {
    schools: ['子平・扶抑法取喜用', '子平・月令定格', '子平・調候法（看出生季節的冷暖）'],
    cites: ['《子平真詮》的取格與成敗救應（待考證）', '《窮通寶鑑》依日干和出生月查的調候用神'],
    dates: ['八字・立春換年、節氣換月、23 點後出生算隔天（排盤設定可改）'],
    limits: [
      FUYI,
      '格局只看月令（出生月份那個字）定一生的主軸，和喜用神是兩套看法；兩者說法不同時，開運佈置、幸運色照喜用神。',
      '大運的好壞照喜用神看天干、地支各自的喜忌；交運日照出生時間和節氣推算。',
    ],
    gap: '',
  });
  assert.deepEqual(baziCard('三姨').m.basis.schools, ['fuyi', 'geju', 'waige', 'tiaohou']);
  assert.ok(baziCard('三姨').m.basis.limits.includes('外格一派順勢取五行，和喜用神的取法是兩派；並列參考，不合成一個答案。'));
  assert.deepEqual(baziCard('王小明').m.basis.cites, ['bazi:格局', 'bazi:調候']);
  assert.equal(baziCard('堂叔').m.basis.limits.at(-1), '沒有出生時間：時柱不排，喜用和格局只看年、月、日三柱，交運日前後差幾個月。');
  assert.deepEqual(baziCard('堂叔').m.basis.dates, ['bazi.year', 'bazi.month'], '沒有出生時間：不講 23 點後出生算哪一天');
  // 只給喜用（沒有格局、大運）時只剩扶抑法那一句
  const { ys } = baziCard('王小明');
  assert.deepEqual(baziMaster({ ys }).basis, { schools: ['fuyi'], cites: [], dates: ['bazi.year', 'bazi.month', 'bazi.birth'], limits: [FUYI] });
});

test('綜合解讀老師卡：每一點都標時間尺度，今年那一點的年份就是標題那一年；十年的期間照八字這步大運的交運日，併進今年那一點時另外記', () => {
  for (const name of Object.keys(CHARTS)) {
    const [inp] = CHARTS[name];
    const r = reading(name);
    const m = synthesize(r, { year: TODAY.y, birthYear: inp.date.y, name });
    checkScales(m.points, name);
    const years = m.points.filter((p) => p.scale === 'year');
    assert.equal(years.length, 1, `${name} 今年那一點`);
    const y = years[0];
    // 標題「2026 年（36 歲）…」的年份就是期間的年份；各家的一年從哪天起不同，期間記國曆整年、起點寫在依據與限制
    assert.ok(y.claim.startsWith(y.period.label), `${name}：${y.claim}`);
    assert.match(y.period.label, /^2026 年（\d+ 歲）$/, name);
    assert.deepEqual([y.period.start, y.period.end, y.period.yearRule], [{ y: 2026, m: 1, d: 1 }, { y: 2026, m: 12, d: 31 }, '各家起點不同'], name);
    // 這十年：單獨一點或併進今年那一點（also），期間都是八字這步大運的交運日起訖
    const d8 = r.signals.decade.find((d) => d.system === '八字');
    const dp = m.points.find((p) => p.scale === 'decade');
    for (const x of [dp, ...(y.also || [])].filter(Boolean)) {
      assert.equal(x.scale, 'decade', name);
      assert.deepEqual([x.period.start, x.period.end], [d8.start, d8.end], name);
    }
    assert.ok(!(dp && y.also), `${name} 十年不會同時單獨一點又併進今年`);
  }
  // 王小明：六點放滿，換大運併進今年那一點——標題講今年（尺度還是年），併進來的十年另外記
  const wm = synthesize(reading('王小明'), { year: TODAY.y, birthYear: 1990 });
  const y = wm.points.find((p) => p.scale === 'year');
  assert.equal(wm.points.length, 6);
  assert.deepEqual(y.also, [{ scale: 'decade', period: { type: 'decade', label: '八字丁亥大運 2018–2027（28–37 歲）', start: { y: 2018, m: 8, d: 10 }, end: { y: 2028, m: 8, d: 9 } } }]);
  // 堂叔：換大運單獨一點
  const ts = synthesize(reading('堂叔'), { year: TODAY.y, birthYear: 1958 });
  assert.deepEqual(ts.points.find((p) => p.scale === 'decade').period, { type: 'decade', label: '八字辛酉大運 2017–2026（59–68 歲）', start: { y: 2017, m: 3, d: 25 }, end: { y: 2027, m: 3, d: 24 } });
  // 沒給年份（資料不完整）：期間只有名稱，不猜是哪一年
  const noYear = synthesize(reading('王小明'));
  checkScales(noYear.points, '沒給年份');
  assert.deepEqual(noYear.points.find((p) => p.scale === 'year').period, { type: 'year', label: '今年', yearRule: '各家起點不同' });
});

test('綜合解讀的依據與限制：流派照參與的各家和設定的派別寫，每一家從哪天換年、幾點換日各列各的（V2 X6），八字和紫微都有十年才講兩家起訖不同', () => {
  const YEAR_ALL = '「今年」各家的起點不同，放在一起看的是這一年的大方向。';
  // 占星、瑪雅一年裡會換（V2 X3）：沒有星盤就只寫瑪雅
  const TURN = (who) => `${who}一年裡會換，照日期分開看；順或辛苦的日子加起來不到四個月，不算這一年的好壞。`;
  const DECADE = '八字大運照交運日換、紫微大限照虛歲換，兩家的十年起訖不同；兩家都看順或都看守，才寫成這十年的結論。';
  const wm = synthesize(reading('王小明', { bloodType: 'O' }), { year: TODAY.y, birthYear: 1990 });
  assert.deepEqual(wm.basis, {
    schools: ['western', 'fuyi', 'geju', 'ziwei-default', 'numerology', 'maya-dreamspell', 'blood'],
    cites: ['bazi:格局'],
    dates: ['western.year', 'bazi.year', 'bazi.birth', 'ziwei.year', 'ziwei.birth', 'numerology.year', 'maya.year'],
    limits: [YEAR_ALL, TURN('占星、瑪雅'), DECADE],
  });
  assert.deepEqual(basisText(wm.basis, { sect: 2 }).dates, [
    '占星・國曆 1 月 1 日換年', '八字・立春換年、23 點後出生算當天（排盤設定可改）', '紫微・農曆正月初一換年、23 點後出生算當天', '生命靈數・國曆 1 月 1 日換年', '瑪雅・生日換年',
  ]);
  checkCodes(wm.basis, '王小明');
  assert.deepEqual(lintMaster(wm, { birthYear: 1990, year: TODAY.y }), []);
  // 設定成紫微中州派、瑪雅傳統曆：流派跟著換；沒填血型就不列血型
  const alt = synthesize(reading('王小明'), { year: TODAY.y, birthYear: 1990, schools: { ziwei: 'ziwei-zhongzhou', maya: 'maya-traditional' } });
  assert.deepEqual(alt.basis.schools, ['western', 'fuyi', 'geju', 'ziwei-zhongzhou', 'numerology', 'maya-traditional']);
  assert.deepEqual(basisText(alt.basis).schools, ['西洋占星（回歸黃道）', '子平・扶抑法取喜用', '子平・月令定格', '紫微・中州派', '生命靈數', '瑪雅・傳統馬雅曆（套用五大神諭）']);
  // 堂叔沒有出生時間：沒有星盤、紫微，換年換日不列紫微和占星、不講 23 點後出生，也沒有十年起訖不同那一句
  const ts = synthesize(reading('堂叔'), { year: TODAY.y, birthYear: 1958, noHour: true });
  assert.deepEqual(ts.basis, {
    schools: ['fuyi', 'geju', 'numerology', 'maya-dreamspell'],
    cites: ['bazi:格局'],
    dates: ['bazi.year', 'numerology.year', 'maya.year'],
    limits: [YEAR_ALL, TURN('瑪雅')],
  });
  assert.deepEqual(lintMaster(ts, { birthYear: 1958, year: TODAY.y }), []);
  // 規則用的假資料：只有一家講今年時沒有起點不同的問題；沒有八字就沒有格局出處
  const one = synthesize({ said: [{ system: '生命靈數', source: '生命靈數：主命數 7', tags: ['analytic'] }], signals: { year: [{ system: '生命靈數', tone: 'neutral', good: [], bad: [], focus: [] }], career: [], loveStyle: [], loveFate: [], wealth: [], decade: [] } }, { year: TODAY.y });
  assert.deepEqual(one.basis, { schools: ['numerology'], cites: [], dates: ['numerology.year'], limits: [] });
});

test('basisText：代號換成畫面上的字，重複的只列一次、查不到的不顯示；沒有依據時不畫那一段', () => {
  assert.equal(basisText(null), null);
  assert.deepEqual(basisText({ schools: ['fuyi', 'fuyi', '沒有這派'], cites: ['bazi:格局', 'bazi:沒有這筆'], dates: ['maya.year', 'maya.year'], limits: ['限制句照原樣。'] }), {
    schools: ['子平・扶抑法取喜用'],
    cites: ['《子平真詮》的取格與成敗救應（待考證）'],
    dates: ['瑪雅・生日換年'],
    limits: ['限制句照原樣。'],
    gap: '',
  });
  assert.deepEqual(basisText({}), { schools: [], cites: [], dates: [], limits: [], gap: '' });
});
