// 人類圖的老師卡：每一種盤都有字、字過得了共用檢查、照年紀講、不同的人講的不一樣、沒填出生時間照實說。
// 全部用虛構的出生時刻（固定亂數種子），排盤本身的準度在 tests/human-design.test.js。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTERS, CHANNELS, HD_BODIES, hdAcrossDay, hdNearby, humanDesign } from '../js/core/human-design.js';
import * as texts from '../js/core/hd-texts.js';
import { CENTER_STATE, centerSay, channelFact, channelSay, hdMaster, hdNotice, openCenters, rankChannels, whoOf } from '../js/core/hd-master.js';
import { pickTop } from '../js/core/master-pick.js';
import { prng } from '../js/core/star-fall.js';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad, totMaster } from './helpers/tot.js';
import { restated } from '../scripts/copy-rules.mjs';

const YEAR = 2026;
const DAY = 86400000;
const TPE = 8 * 3600000;
const clock = (ms) => new Date(ms + TPE).toISOString().slice(11, 16);
/** 固定種子的亂數：每次跑都是同一批出生時刻 */
const moments = (n, fromYear, toYear, seed) => {
  const rnd = prng(seed);
  const a = Date.UTC(fromYear, 0, 1);
  const b = Date.UTC(toYear, 0, 1);
  return Array.from({ length: n }, () => Math.round(a + rnd() * (b - a)));
};
const timed = (t) => hdMaster({ chart: humanDesign(t), birthYear: new Date(t + TPE).getUTCFullYear(), year: YEAR });
const dayOf = (t) => { const a = Math.floor((t + TPE) / DAY) * DAY - TPE; return [a, a + DAY]; };
const untimed = (t) => {
  const [a, b] = dayOf(t);
  const day = hdAcrossDay(a, b);
  return { day, m: hdMaster({ day, birthYear: new Date(a + TPE).getUTCFullYear(), year: YEAR, clock }) };
};
/** 三行結論（各看不同的東西）彼此不能逐字重講；同一行的「怎麼做」也不能把結論再唸一次 */
const topRepeats = (m) => {
  const lines = pickTop(m.points).flatMap((p) => [p.claim, p.so]);
  return lines.flatMap((x, i) => lines.slice(i + 1).map((y) => restated(x, y)).filter(Boolean));
};

test('每一種盤都有字：36 條通道、13 種做決定、12 種人生角色、9 個中心', () => {
  assert.deepEqual(Object.keys(texts.CHANNEL_SAY).sort(), CHANNELS.map((c) => c.id).sort());
  assert.deepEqual(Object.keys(texts.CENTER_SAY).sort(), CENTERS.map((c) => c.id).sort());
  for (const [id, say] of Object.entries(texts.CHANNEL_SAY)) assert.ok(say.length === 3 && say.every((x) => x.length >= 5), id);
  const ways = new Set();
  const roles = new Set();
  // 顯示者配意志力權威約千分之四，要掃得夠多才碰得到
  for (const t of moments(2500, 1930, 2024, 5)) {
    const c = humanDesign(t);
    ways.add(`${c.type}/${c.authority}`);
    roles.add(c.profile);
  }
  assert.deepEqual([...ways].sort(), Object.keys(texts.DECIDE).sort(), '排得出來的都有字，寫了字的都排得出來');
  assert.deepEqual([...roles].sort(), Object.keys(texts.PROFILES).sort());
  assert.deepEqual(Object.keys(texts.ANGLES).sort(), Object.keys(texts.PROFILES).sort());
  // 孩子版、長輩版的鍵要對得到共用的那一份，打錯字會悄悄用回大人版
  for (const alt of [texts.KID, texts.OLD]) {
    for (const [kind, base] of [['decide', texts.DECIDE], ['role', texts.PROFILES], ['open', texts.CENTER_SAY]]) {
      for (const [key, say] of Object.entries(alt[kind] || {})) assert.ok(Object.hasOwn(base, key) && say.length === 2 && say[1], `${kind} ${key}`);
    }
  }
  assert.deepEqual(Object.keys(texts.KID.decide).sort(), Object.keys(texts.DECIDE).sort(), '孩子做決定的做法每一種都要有');
  assert.deepEqual(Object.keys(texts.KID.open).sort(), Object.keys(texts.CENTER_SAY).sort());
  // 學齡前（2027-01-02）：這一段的孩子不會自己做決定，每一種都要有大人怎麼做的講法；通道的做法也全部另寫
  const T = texts.TOT;
  assert.deepEqual(Object.keys(T.decide).sort(), [...Object.keys(texts.DECIDE), 'unsure'].sort());
  assert.deepEqual(Object.keys(T.role).sort(), Object.keys(texts.PROFILES).sort());
  assert.deepEqual(Object.keys(T.open).sort(), Object.keys(texts.CENTER_SAY).sort());
  assert.deepEqual(Object.keys(T.use).sort(), Object.keys(texts.CHANNEL_SAY).sort());
  assert.deepEqual(Object.keys(T.blocks), Object.keys(texts.BLOCKS).filter((k) => texts.BLOCKS[k]));
  assert.deepEqual(Object.keys(T.closing).sort(), [...Object.keys(texts.CLOSING), 'any'].sort());
});

test('字過得了老師卡的共用檢查：孩子、大人、長輩、沒填出生時間都掃', () => {
  const bad = new Map();
  const add = (k, m) => bad.set(k, m.verdict);
  for (const [from, to, n] of [[1935, 1966, 260], [1967, 2008, 420], [2009, 2025, 260]]) {
    for (const t of moments(n, from, to, from)) {
      const m = timed(t);
      for (const x of lintMaster(m, { birthYear: new Date(t + TPE).getUTCFullYear(), year: YEAR })) add(x, m);
      for (const x of topRepeats(m)) add(`三行結論互相重講「${x}」`, m);
      assert.equal(new Set(m.points.map((p) => p.claim)).size, m.points.length, `同一張卡結論重複：${m.verdict}`);
      assert.equal(pickTop(m.points).length, 3);
    }
    for (const t of moments(12, from, to, from + 1)) {
      const { m } = untimed(t);
      for (const x of lintMaster(m, { birthYear: from, year: YEAR })) add(`沒填時間 ${x}`, m);
      for (const x of topRepeats(m)) add(`沒填時間三行互相重講「${x}」`, m);
    }
  }
  assert.deepEqual([...bad].slice(0, 8), []);
});

test('共用的字不分年紀：六歲和八十歲都念得下去', () => {
  // 這些字只有某個年紀的人用得到；要講就寫進孩子版、長輩版
  const ONLY = /工作|主管|老闆|客戶|同事|創業|升遷|上班|職場|薪水|業績|投資|停損|桃花|戀愛|伴侶|結婚|老婆|老公|讀書|功課|考試|同學|退休|晚輩|孫/;
  const flat = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(flat) : []);
  const shared = [texts.CHANNEL_SAY, texts.DECIDE, texts.DECIDE_ANY, texts.PROFILES, texts.CENTER_SAY, texts.ALL_ON, texts.BLOCKS, texts.CLOSING].flatMap(flat);
  assert.ok(shared.length > 250);
  assert.deepEqual(shared.filter((x) => ONLY.test(x)), []);
  assert.deepEqual(flat(texts.KID).filter((x) => /主管|老闆|客戶|同事|創業|升遷|上班|薪水|投資|停損|桃花|戀愛|結婚|晚輩|孫/.test(x)), []);
  // 學齡前那一份：不講上學、比賽、管錢，也不叫孩子自己去問、自己決定；不寫對小小孩有危險的事
  const tot = flat(texts.TOT);
  assert.ok(tot.length > 120, String(tot.length));
  assert.deepEqual(tot.filter((x) => ONLY.test(x) || totBad(x)), []);
  assert.deepEqual(flat(texts.OLD).filter((x) => /主管|老闆|客戶|同事|創業|升遷|上班|薪水|投資|停損|桃花|戀愛|讀書|功課|考試|同學/.test(x)), []);
});

test('學齡前（未滿 6 歲）：整張卡都是大人怎麼帶的講法，過得了共用檢查；盤、斷語裡的通道和大人同一份', () => {
  for (const t of moments(260, 2021, 2026, 2021)) {
    const birthYear = new Date(t + TPE).getUTCFullYear();
    const chart = humanDesign(t);
    const m = hdMaster({ chart, birthYear, year: YEAR });
    assert.deepEqual(totMaster(m), [], m.verdict);
    assert.deepEqual(lintMaster(m, { birthYear, year: YEAR }), [], m.verdict);
    assert.deepEqual(topRepeats(m), [], m.verdict);
    assert.equal(new Set(m.points.map((p) => p.claim)).size, m.points.length, m.verdict);
    const adult = hdMaster({ chart, birthYear: 1990, year: YEAR });
    assert.equal(m.badge, adult.badge);
    assert.deepEqual(m.points.filter((p) => p.inVerdict).map((p) => p.claim), adult.points.filter((p) => p.inVerdict).map((p) => p.claim));
  }
  // 沒填出生時間也一樣
  for (const t of moments(20, 2021, 2026, 2022)) { const { m } = untimed(t); assert.deepEqual(totMaster(m), [], m.verdict); }
  // 滿 6 歲那年起照上學的孩子講，5 歲還是學齡前
  const chart = humanDesign(Date.UTC(2020, 4, 5, 2));
  const so = (birthYear) => pickTop(hdMaster({ chart, birthYear, year: YEAR }).points)[0].so;
  assert.notEqual(so(2021), so(2020));
  assert.equal(so(2020), so(2012));
});

test('照年紀講：同一張盤，孩子、大人、長輩的做法不一樣，理由一樣', () => {
  // 1990-08-15 06:20（虛構的小明）：投射者 4/6，薦骨完全開放
  const chart = humanDesign(Date.UTC(1990, 7, 14, 22, 20));
  const top = (birthYear) => pickTop(hdMaster({ chart, birthYear, year: YEAR }).points);
  const [kid, adult, old] = [2018, 1990, 1950].map(top);
  assert.match(kid[0].so, /玩/);
  assert.match(adult[0].so, /過兩天回你/);
  assert.equal(adult[0].so, old[0].so);
  assert.deepEqual([kid[1].period.label, adult[1].period.label, old[1].period.label], ['三十歲以前', '三十到五十歲', '五十歲以後']);
  assert.equal(new Set([kid[1].claim, adult[1].claim, old[1].claim]).size, 3);
  assert.ok(kid.every((p, i) => p.because === adult[i].because && p.because === old[i].because));
  // 剛好三十歲、五十歲就換下一段；沒有出生年照中間那段講
  const stage = (birthYear) => top(birthYear)[1].period.label;
  assert.deepEqual([1997, 1996, 1977, 1976, null].map(stage), ['三十歲以前', '三十到五十歲', '三十到五十歲', '五十歲以後', '三十到五十歲']);
});

test('不同的人講的不一樣：同一年出生的同班同學，斷語也要分得開', () => {
  // 天王、海王、冥王一年走不到一個閘門：先講這幾顆啟動的通道，同班同學的斷語就會一樣
  for (const year of [1975, 1983, 2012]) {
    const people = moments(150, year, year + 1, year).map((t) => { const m = timed(t); return { t, verdict: m.verdict, card: [m.verdict, ...pickTop(m.points).map((p) => p.claim), m.closing].join('｜') }; });
    const group = (key) => people.reduce((g, x) => g.set(x[key], [...(g.get(x[key]) || []), x.t]), new Map());
    const verdicts = group('verdict');
    assert.ok(verdicts.size >= 75, `${year} 年 150 個人只有 ${verdicts.size} 種斷語`);
    assert.ok(Math.max(...[...verdicts.values()].map((x) => x.length)) <= 12, `${year} 年太多人同一句斷語`);
    // 整張卡一樣的，應該是同一兩天出生（盤本來就一樣）；隔很多天還一樣的才是講得太籠統
    const far = [...group('card').values()].filter((x) => Math.max(...x) - Math.min(...x) > 2 * DAY);
    assert.ok(far.length <= 4, `${year} 年有 ${far.length} 組隔好幾天出生、卡卻一樣`);
  }
});

test('斷語先講最重要的兩條通道：太陽、地球啟動的排前面，走得慢的排後面', () => {
  let slowLast = 0;
  for (const t of moments(400, 1950, 2020, 21)) {
    const c = humanDesign(t);
    const ranked = rankChannels(c.channels, c);
    if (ranked.length < 2) continue;
    const keys = (ch) => ch.gates.flatMap((g) => [...c.gates.get(g).p, ...c.gates.get(g).d]);
    const sun = ranked.map((ch) => keys(ch).some((k) => k === 'Sun' || k === 'Earth'));
    // 太陽、地球那一格啟動的一定排在沒有的前面
    assert.equal(sun.lastIndexOf(true) < (sun.indexOf(false) === -1 ? Infinity : sun.indexOf(false)), true, `${ranked.map((x) => x.id)}`);
    if (sun.includes(false)) slowLast += 1;
    const [a, b] = ranked.map((ch) => texts.CHANNEL_SAY[ch.id]);
    const m = timed(t);
    assert.ok(m.verdict.includes(a[0]) && m.verdict.includes(b[1]), m.verdict);
    // 斷語用掉的兩條要標起來、換另一種講法：三行結論不夠三點時會往下補，沒標就把斷語再講一次
    assert.deepEqual(m.points.filter((p) => p.inVerdict).map((p) => p.claim), [a[1], b[0]]);
    // 為什麼那一句寫得出兩頭各是哪一顆星、哪一邊：和盤上那 26 格對得起來，一顆不多、一顆不少
    for (const ch of ranked) {
      const at = (g) => ['personality', 'design'].flatMap((side) => HD_BODIES.filter(({ key }) => c[side][key].gate === g).map(({ name }) => (side === 'personality' ? '人格' : '設計') + name)).join('、');
      const center = (g) => CENTERS.find((x) => x.gates.includes(g)).name;
      const [x, y] = ch.gates;
      assert.equal(channelFact(ch, c), `通道 ${ch.id} 接起${center(x)}和${center(y)}：${x} 號在${at(x)}，${y} 號在${at(y)}。`);
    }
  }
  assert.ok(slowLast > 100, `有太陽和沒太陽的通道同時存在的盤要夠多（${slowLast}）`);
});

test('沒有定義的中心：完全開放的先講，理由寫這張盤的情形；薦骨和類型是同一件事，排最後', () => {
  let open = 0;
  let half = 0;
  let sacral = 0;
  for (const t of moments(500, 1950, 2020, 33)) {
    const c = humanDesign(t);
    const list = openCenters(c.centers);
    assert.deepEqual([...list].sort(), CENTERS.map((x) => x.id).filter((id) => c.centers[id] !== 'defined').sort());
    // 薦骨沒有定義＝不是生產者，類型那一行講過了：還有別的可以講，就不拿薦骨當第三行
    const own = list.filter((id) => id !== 'sacral');
    if (own.length < list.length) { sacral += 1; assert.equal(list.at(-1), 'sacral'); }
    const firstHalf = own.findIndex((id) => c.centers[id] === 'undefined');
    assert.ok(own.every((id, i) => (c.centers[id] === 'open') === (firstHalf === -1 || i < firstHalf)));
    if (!list.length) continue;
    const p = pickTop(timed(t).points)[2];
    const { name, gates } = CENTERS.find((x) => x.id === list[0]);
    if (c.centers[list[0]] === 'open') { open += 1; assert.ok(p.because.startsWith(`${name}中心完全開放，一個閘門都沒有啟動。`), p.because); } else {
      half += 1;
      const on = gates.filter((g) => c.gates.has(g)).sort((x, y) => x - y);
      assert.ok(p.because.startsWith(`${name}中心沒有定義，${on.join('、')} 號閘門有啟動，但沒有接成通道。`), p.because);
    }
  }
  assert.ok(open > 200 && half > 80 && sacral > 100, `${open}／${half}／${sacral}`);
});

test('點人體圖上的中心、通道：每一個都講得出來，狀態和理由對得上這張盤', () => {
  const seen = new Set();
  const read = (say, tag) => {
    assert.deepEqual(Object.keys(say).sort(), ['because', 'claim', 'so', 'title'], tag);
    assert.ok(say.title && say.claim, tag);
    // 說明區是「標題、一句話、怎麼做、理由」四段，句子自己帶句號，不能接出「。。」或留半句
    assert.doesNotMatch(`${say.title}${say.claim.replace(/。$/, '')}。${say.so}${say.because}`, /undefined|null|。。|，。|NaN/, tag);
    if (say.so) assert.match(say.so, /。$/, tag);
    if (say.because) assert.match(say.because, /。$/, tag);
  };
  for (const t of moments(300, 1935, 2024, 77)) {
    const chart = humanDesign(t);
    const who = whoOf(new Date(t + TPE).getUTCFullYear(), YEAR);
    for (const { id, name, gates } of CENTERS) {
      const say = centerSay(id, { chart }, who);
      const state = chart.centers[id];
      seen.add(state);
      read(say, `${id} ${state}`);
      assert.equal(say.title, `${name}中心：${CENTER_STATE[state]}`);
      if (state === 'defined') {
        const on = chart.channels.filter((c) => c.centers.includes(id)).map((c) => c.id);
        assert.ok(on.length && say.because === `接通的通道：${on.join('、')}。`, say.because);
      } else assert.equal(gates.some((g) => chart.gates.has(g)), state === 'undefined');
    }
    for (const c of chart.channels) { const say = channelSay(c, chart); read(say, c.id); assert.ok(say.title.startsWith(`通道 ${c.id}：`) && say.because === channelFact(c, chart)); }
  }
  for (const t of moments(20, 1945, 2020, 78)) {
    const { day } = untimed(t);
    const who = whoOf(1990, YEAR);
    for (const { id } of CENTERS) { seen.add(day.centers[id]); read(centerSay(id, { day }, who), `沒填時間 ${id} ${day.centers[id]}`); }
    for (const c of day.channels) { const say = channelSay(c); read(say, c.id); assert.match(say.because, /不管幾點出生都有/); }
  }
  assert.deepEqual([...seen].sort(), Object.keys(CENTER_STATE).sort());
});

test('沒填出生時間：整天一樣的才直接講；會變的寫幾點以前是哪一種，隨便挑時刻都對得上', () => {
  const seen = { fixed: 0, sameWay: 0, split: 0, unseen: 0 };
  for (const t of moments(60, 1945, 2020, 44)) {
    const { day, m } = untimed(t);
    const [a, b] = dayOf(t);
    const [decide, role] = pickTop(m.points);
    // 任何一個時刻，換到哪一段就是哪一種
    for (const turns of Object.values(day.turns)) {
      assert.equal(turns[0].from, a);
      assert.equal(turns.at(-1).to, b);
      for (let i = 1; i < turns.length; i += 1) assert.equal(turns[i].from, turns[i - 1].to);
    }
    for (const h of [0.2, 5.3, 9.7, 13.1, 17.6, 21.4, 23.6]) {
      const at = Math.round(a + h * 3600000);
      const c = humanDesign(at);
      const on = (turns) => turns.find((x) => at >= x.from && at < x.to).value;
      assert.equal(on(day.turns.decide), `${c.type}/${c.authority}`);
      assert.equal(on(day.turns.profile), c.profile);
      if (day.blocks !== null) assert.equal(c.blocks, day.blocks);
    }
    const ways = new Set(day.turns.decide.map((x) => x.value));
    const authorities = new Set(day.turns.decide.map((x) => x.chart.authority));
    // 類型整天一樣才掛牌子；會變還掛，等於替人挑了一種
    const types = new Set(day.turns.decide.map((x) => x.chart.type));
    assert.equal(m.badge, types.size === 1 ? texts.TYPES[[...types][0]].name : '');
    if (ways.size === 1) { seen.fixed += 1; assert.equal(decide.because, texts.DECIDE[[...ways][0]][2]); } else if (authorities.size === 1) {
      seen.sameWay += 1;
      assert.doesNotMatch(decide.claim, /幾點出生/, '內在權威整天一樣就是確定的答案，不能講成要看時間');
      assert.ok(decide.claim === texts.DECIDE_ANY[[...authorities][0]][0], decide.claim);
      assert.match(decide.because, /類型要看時間/);
    } else { seen.split += 1; assert.match(decide.claim, /^怎麼做決定要看幾點出生，有.種$/); }
    // 人生角色：每一種都寫得出是幾點到幾點
    for (const { value, from } of day.turns.profile) assert.ok(role.claim.includes(value) && (from === a || role.because.includes(clock(from))), role.because);
    if (!day.channels.length) { seen.unseen += 1; assert.match(m.verdict, /出生時間一補上/); }
  }
  assert.ok(seen.fixed > 8 && seen.sameWay > 3 && seen.split > 3 && seen.unseen > 0, JSON.stringify(seen));
});

test('出生時間差幾分鐘就會變的，第一層就提醒；不會變的不嚇人', () => {
  let warned = 0;
  let quiet = 0;
  for (const t of moments(150, 1950, 2020, 55)) {
    const at = Math.round(t / 60000) * 60000;
    const chart = humanDesign(at);
    const near = hdNearby(at, 15);
    const text = hdNotice(chart, near);
    const changes = near.changes.filter((c) => ['type', 'authority', 'profile'].includes(c.fact));
    if (!changes.length) { quiet += 1; assert.equal(text, ''); continue; }
    warned += 1;
    const { minutes, fact } = changes[0];
    assert.ok(text.startsWith(`出生時間${minutes < 0 ? '早' : '晚'} ${Math.abs(minutes)} 分鐘，`), text);
    // 講的那幾分鐘真的會換，少一分鐘還不會
    assert.notEqual(humanDesign(at + minutes * 60000)[fact], chart[fact]);
    assert.equal(humanDesign(at + (minutes - Math.sign(minutes)) * 60000)[fact], chart[fact]);
    if (fact === 'profile') assert.match(text, /人生角色就從 \d\/\d 變成 \d\/\d/);
    assert.match(hdNotice(chart, near, true), /^時辰是推測的，差一點就會變：/);
  }
  assert.ok(warned >= 5 && quiet > 110, `${warned}／${quiet}`);
  // 時辰是推測的看前後一小時，三件都會換的也有；第一層最多講兩件，其餘在推算過程
  const at = Date.UTC(1955, 11, 26, 8, 21);
  const near = hdNearby(at, 60);
  assert.deepEqual(near.changes.map((c) => c.fact).filter((x) => ['type', 'authority', 'profile'].includes(x)), ['type', 'authority', 'profile']);
  assert.equal(hdNotice(humanDesign(at), near, true).split('分鐘，').length - 1, 2);
});
