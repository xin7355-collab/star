// 運勢「看推算過程」與「挑日子」裡的近期提醒照年紀講（看孩子第十二輪，2026-12-18）：吉時表每個時段的「適合做什麼」、好時段、
// 近期提醒、偏財卡、流日數、各系統怎麼看（timing-life.js）。
// 重現（生日都是虛構的）：從 12/18 起每天跑、跑 120 天，6 歲的小寶吉時表寫「適合談錢、求財、開張、簽約」「好時段：07:00–08:59（開張、簽約）」，
// 近期重點寫「對你是「偏財」月：機會財與人脈帶來收入的機會增加，投資理財記得設停損」「滿月落在天秤座（你的第 6 宮：工作、健康）」
// 「重要決定與簽約能緩就緩」，偏財卡寫「把力氣放在本業與正財上」，分數依據寫「（自己與伴侶的位置），情緒與感情容易起波動」
// （大人字眼的句型小寶 163 種、15 歲的小安 157 種）；81 歲的阿嬤也寫「戀愛、創作、子女」「伴侶、合作」「本業與正財」。
// 吉凶、時段、日期、分數都不變，只換講法；上班年紀的人一字不差。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hoursFor, itemsFor, windfallFor, dayForLife, dayNumberText, actsFor, ACT_LIFE, HOUR_HARMONY, activitiesFor, fixedDateFor } from '../js/core/timing-life.js';
import { hourGuide, hourSummary, upcoming } from '../js/core/timing.js';
import { ACTIVITIES, chooseDays, FIXED_DATE_FIX } from '../js/core/choose-days.js';
import { dailyMaster } from '../js/core/today-master.js';
import { buildBazi, SHISHEN_TEXT } from '../js/core/bazi.js';
import { windfallDay, DAY_NUMBER_TEXT } from '../js/core/windfall.js';
import { dayFactors, luckyItems } from '../js/core/daily.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { countText } from '../js/core/verdict-texts.js';
import { buildNatal } from '../js/core/natal.js';
import { RELATION } from '../js/core/warning-texts.js';
import { shishenTextOf, warnTextOf } from '../js/core/lifeline-texts.js';
import { todayStory } from '../js/core/today-story.js';
import { lifeAt } from '../js/core/age.js';
import { addDays } from '../js/core/date.js';

const TZ = 'Asia/Taipei';
// 虛構的人（和其他測試同一組）：王小明 36 歲照上班年紀；小寶 6 歲、小安 15 歲；媽媽 64 歲、阿嬤 81 歲
const PEOPLE = {
  王小明: { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男', sign: 4 },
  小寶: { date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, gender: '男', sign: 1 },
  小安: { date: { y: 2011, m: 9, d: 9 }, time: { h: 8, mi: 0 }, gender: '女', sign: 5 },
  媽媽: { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, gender: '女', sign: 7 },
  阿嬤: { date: { y: 1945, m: 2, d: 2 }, time: { h: 7, mi: 0 }, gender: '女', sign: 10 },
};
const START = { y: 2026, m: 12, d: 18 };
const baziOf = (who, today) => {
  const p = PEOPLE[who];
  const b = buildBazi({ date: p.date, time: p.time, tz: TZ, place: { lat: 25.04, lon: 121.5 } }, { gender: p.gender, today });
  return b.ok ? b : null;
};
/** 一天的答案＋原因＋老師卡（和 views/day-panel.js 一樣的組法） */
const NATAL = Object.fromEntries(Object.entries(PEOPLE).map(([k, p]) => [k, buildNatal({ date: p.date, time: p.time, tz: TZ, place: { lat: 25.04, lon: 121.5 }, fold: null })]));
const dayOf = (who, date, hours) => {
  const bazi = baziOf(who, date);
  const v = verdictOfDay(date, { bazi, natal: NATAL[who] });
  const factors = dayFactors({ date, bazi });
  const lucky = luckyItems({ date, bazi });
  return { v, factors, lucky, master: dailyMaster({ ...v, factors }, { name: '你', lucky, hours, birth: PEOPLE[who].date, today: date }) };
};
const days = (n, step = 1) => Array.from({ length: Math.ceil(n / step) }, (_, i) => addDays(START, i * step));
// 近期提醒（挑日子，45 天）每 6 天取一次，120 天內碰得到水星逆行、月食、新月滿月、行星換座、換流月、沖生肖日
const itemsOf = (who, today, n = 45) => upcoming({ from: today, days: n, bazi: baziOf(who, today), birth: PEOPLE[who].date, signIndex: PEOPLE[who].sign, tz: TZ });

// 吉時的事：孩子不做生意、不談婚事、不面試；長輩不面試、不招人、不進貨
const KID_ACT = /談錢|求財|開張|簽約|交易|買賣|面試|客戶|主管|出差|婚事|約會|提親|求子|招募|進貨|盤點|糾紛|裝修|動工/;
const OLD_ACT = /面試|客戶|主管|出差|約會|提親|求子|招募|進貨|盤點|談錢、求財|開張/;
// 近期提醒：孩子沒有投資、事業、伴侶、子女、合約；長輩不談戀愛、不進修、不講事業和結束一份工作
const KID_ITEM = /投資|停損|理財|事業|工作|伴侶|戀愛|子女|醫美|閃婚|簽約|合約|升遷|正職|收入|進修|文件|花錢/;
const OLD_ITEM = /戀愛|伴侶、合作|事業、名聲|進修|醫美|閃婚|一份工作|設停損|正職收入|升遷/;

test('上班年紀原樣：吉時、近期提醒、偏財、流日數一字不差（回同一個物件）', () => {
  for (const today of days(30, 3)) {
    const bazi = baziOf('王小明', today);
    const hours = hourGuide(today, bazi);
    assert.equal(hoursFor(hours, 'work'), hours);
    const items = itemsOf('王小明', today, 30);
    const out = itemsFor(items, 1990);
    out.forEach((x, i) => assert.equal(x, items[i]));
    const w = windfallDay(today, { bazi, birth: PEOPLE.王小明.date });
    assert.equal(windfallFor(w, 'work'), w);
    // 一天的資料一次換好的那包：上班年紀和自己算的一樣
    const t = dayForLife({ hours, windfall: w, birth: PEOPLE.王小明.date, date: today });
    assert.equal(t.hours, hours);
    assert.deepEqual(t.hourLines, hourSummary(hours));
    assert.equal(t.windfall, w);
  }
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) assert.equal(dayNumberText(n, 'work'), DAY_NUMBER_TEXT[n]);
  // 沒有生日（訪客）也照大人的講
  const hours = hourGuide(START, null);
  const t = dayForLife({ hours, windfall: null, birth: null, date: START });
  assert.equal(t.hours, hours);
  assert.equal(t.windfall, null);
});

test('孩子：吉時表每個時段不寫大人的事，吉凶、時段、沖不沖不變；好時段挑的是孩子做的事', () => {
  let changed = 0;
  let emptied = 0;
  for (const who of ['小寶', '小安']) {
    for (const today of days(120)) {
      const raw = hourGuide(today, baziOf(who, today));
      const kid = hoursFor(raw, 'young');
      assert.equal(kid.length, raw.length);
      kid.forEach((x, i) => {
        const r = raw[i];
        for (const k of ['start', 'end', 'good', 'luck', 'clashMe', 'harmonyMe', 'tianShen', 'yi', 'ji']) assert.deepEqual(x[k], r[k], `${who} ${today.m}/${today.d} ${r.start} ${k}`);
        assert.doesNotMatch(x.advice, KID_ACT, `${who} ${today.m}/${today.d} ${r.start}：${x.advice}`);
        assert.doesNotMatch(x.friendly.join('、'), KID_ACT);
        if (x.advice !== r.advice) changed += 1;
        // 宜的事全是大人的：照「吉時沒有宜的事」那一句講，不留「適合。」這種空話
        if (r.good && r.friendly.length && !x.friendly.length) {
          emptied += 1;
          assert.match(x.advice, /^吉時，適合處理重要的事。/);
        }
        assert.doesNotMatch(x.advice, /^適合。|以(undefined)?這類事|undefined/);
      });
      for (const line of hourSummary(kid)) assert.doesNotMatch(line, KID_ACT, `${who} ${today.m}/${today.d}：${line}`);
    }
  }
  assert.ok(changed > 300, `孩子換掉的時段太少（${changed}），測不到`);
  assert.ok(emptied > 20, `宜的事全是大人的時段太少（${emptied}）`);
});

test('長輩：吉時講處理錢的事、拜訪親友，不寫面試、招人、進貨；吉凶不變', () => {
  for (const who of ['媽媽', '阿嬤']) {
    for (const today of days(120, 2)) {
      const raw = hourGuide(today, baziOf(who, today));
      const old = hoursFor(raw, 'old');
      old.forEach((x, i) => {
        assert.equal(x.good, raw[i].good);
        assert.doesNotMatch(x.advice, OLD_ACT, `${who} ${today.m}/${today.d} ${x.start}：${x.advice}`);
      });
      for (const line of hourSummary(old)) assert.doesNotMatch(line, OLD_ACT);
    }
  }
  const [x] = hoursFor([{ start: '09:00', end: '10:59', good: true, friendly: ['談錢、求財', '見重要的人（面試、客戶、主管）'], advice: '適合談錢、求財、見重要的人（面試、客戶、主管）。這個時辰和你的日支相合，談事情更順。' }], 'old');
  assert.equal(x.advice, '適合處理錢的事、見重要的人、拜訪親友。這個時辰和你的日支相合，談事情更順。');
  const [y] = hoursFor([{ start: '13:00', end: '14:59', good: false, friendly: ['報到、面試', '出門、出差'], advice: '黑道時段，宜低調；若要做，以報到、面試這類事較適合。' }], 'old');
  assert.equal(y.advice, '黑道時段，宜低調；若要做，以出門這類事較適合。');
  const [z] = hoursFor([{ start: '13:00', end: '14:59', good: false, friendly: ['招募新人'], advice: '黑道時段，宜低調；若要做，以招募新人這類事較適合。' }], 'old');
  assert.equal(z.advice, '黑道時段，宜低調、處理例行事務。');
});

test('孩子：近期提醒不寫投資、事業、伴侶、子女、合約；日期、標題、等級、依據不變', () => {
  const kinds = new Set();
  let changed = 0;
  for (const who of ['小寶', '小安']) {
    for (const today of days(120, 6)) {
      const raw = itemsOf(who, today);
      const kid = itemsFor(raw, PEOPLE[who].date.y);
      kid.forEach((x, i) => {
        const r = raw[i];
        for (const k of ['date', 'end', 'kind', 'level', 'title', 'basis']) assert.deepEqual(x[k], r[k]);
        assert.doesNotMatch(x.text, KID_ITEM, `${who} ${today.m}/${today.d} ${r.title}：${x.text}`);
        if (x.text !== r.text) {
          changed += 1;
          kinds.add(r.kind);
        }
      });
    }
  }
  assert.ok(changed > 40, `換掉的提醒太少（${changed}）`);
  // 這幾種都真的碰到、真的換了（日期挑得到：2027 年 2 月水星逆行、月半影食）
  for (const k of ['retro', 'eclipse', 'moon', 'ingress', 'month', 'clash']) assert.ok(kinds.has(k), `沒測到 ${k}`);
});

test('長輩：近期提醒不寫戀愛、伴侶合作、事業、進修、醫美閃婚、設停損；合約、簽名前多確認照講', () => {
  for (const who of ['媽媽', '阿嬤']) {
    for (const today of days(120, 6)) {
      const raw = itemsOf(who, today);
      const old = itemsFor(raw, PEOPLE[who].date.y);
      old.forEach((x, i) => {
        assert.equal(x.title, raw[i].title);
        assert.doesNotMatch(x.text, OLD_ITEM, `${who} ${today.m}/${today.d} ${x.title}：${x.text}`);
      });
    }
  }
});

test('近期提醒每一則照那一則的年份算年紀：12 月看到的 1 月提醒，滿 18 歲就照大人講', () => {
  const clash = (y, m, d) => ({ date: { y, m, d }, kind: 'clash', level: 'warn', title: `沖生肖日・${m}/${d}（一）`, text: '這天沖你的生肖（屬牛），重要決定與簽約能緩就緩。', basis: '' });
  // 2009 年生：2026 年 17 歲、2027 年 18 歲
  const [dec, jan] = itemsFor([clash(2026, 12, 30), clash(2027, 1, 5)], 2009);
  assert.equal(dec.text, '這天沖你的生肖（屬牛），出遠門、新的安排能緩就緩。');
  assert.equal(jan.text, '這天沖你的生肖（屬牛），重要決定與簽約能緩就緩。');
  // 1967 年生：2026 年 59 歲照大人，2027 年 60 歲照長輩
  const [d59, d60] = itemsFor([clash(2026, 12, 30), clash(2027, 1, 5)], 1967);
  assert.equal(d59.text, '這天沖你的生肖（屬牛），重要決定與簽約能緩就緩。');
  assert.equal(d60.text, '這天沖你的生肖（屬牛），出遠門、辦大事能緩就緩。');
  // 換大運照那一年的年紀（接下來十年從那一年開始）
  const dayun = (ss) => ({ date: { y: 2027, m: 1, d: 1 }, kind: 'dayun', level: 'info', title: '2027 年（虛歲 8 歲）起換大運：甲子', text: `接下來十年的主題是「${ss}」：${SHISHEN_TEXT[ss]}`, basis: '' });
  assert.equal(itemsFor([dayun('偏財')], 2020)[0].text, `接下來十年的主題是「偏財」：${shishenTextOf('偏財', 'young')}`);
  assert.equal(itemsFor([dayun('偏財')], 1990)[0].text, `接下來十年的主題是「偏財」：${SHISHEN_TEXT.偏財}`);
  // 金星逆行（2026–2027 碰不到，用構造的）：孩子講想買的東西先等一等，長輩不講醫美、閃婚
  const venus = { date: START, kind: 'retro', level: 'warn', title: '金星逆行中・10/3–11/13', text: '感情與花錢容易反覆，防舊人舊物回頭擾亂。大筆消費、醫美、閃婚先緩一緩。', basis: '' };
  assert.match(itemsFor([venus], 2020)[0].text, /^花錢、交朋友容易反覆：想買的東西先等一等/);
  assert.doesNotMatch(itemsFor([venus], 1945)[0].text, /醫美|閃婚/);
  // 日食照原句（不分年紀）
  const solar = { date: START, kind: 'eclipse', level: 'warn', title: '日環食・2/6（六）', text: '占星上象徵新的開始與轉折，前後幾天不急著做重大決定，先觀察再行動。（台灣不一定看得到）', basis: '' };
  assert.equal(itemsFor([solar], 2020)[0], solar);
});

test('和其他地方同一套字：流月十神和人生時間軸一字不差，刑害的做法和人生時間軸一樣；原句改了會抓到', () => {
  // 流月、換大運的十神：孩子 10 種、長輩 8 種和 lifeline-texts.js 的 SHISHEN_TEXT_LIFE 一字不差；長輩的食神、傷官照大人版
  for (const life of ['tot', 'young', 'old']) {
    for (const ss of Object.keys(SHISHEN_TEXT)) {
      const item = { date: START, kind: 'month', level: 'info', title: '立春換流月・2/4（三）', text: `進入壬寅月。對你是「${ss}」月：${SHISHEN_TEXT[ss]}`, basis: '' };
      const [x] = itemsFor([item], { tot: 2024, young: 2020, old: 1945 }[life]);
      assert.equal(x.text, `進入壬寅月。對你是「${ss}」月：${shishenTextOf(ss, life) || SHISHEN_TEXT[ss]}`, `${life} ${ss}`);
    }
  }
  // 今天碰到相刑、相害：老師卡的孩子版和人生時間軸（warnTextOf）同一句
  for (const type of ['相刑', '相害']) {
    const kid = warnTextOf({ trigger: { type }, pillar: '日柱', explanation: '', advice: RELATION[type].advice }, 'young').advice;
    assert.notEqual(kid, RELATION[type].advice);
    const date = days(120).find((d) => { const f = dayFactors({ date: d, bazi: baziOf('小寶', d) }); return f.minor && f.minor.type === type; });
    const point = dayOf('小寶', date).master.points.find((p) => p.because && p.because.includes(`${type}。`));
    assert.equal(point.so, kid, `${date.m}/${date.d} ${type}`);
  }
  // 原句（timing.js、windfall.js）真的長這樣：換字是照原句比對的，原句一改這裡就紅
  const raw = [];
  for (const who of ['小寶', '小安', '阿嬤']) for (const today of days(120, 6)) raw.push(...itemsOf(who, today).map((x) => x.text));
  const all = raw.join('\n');
  for (const s of ['金星管感情、人緣、美感與花錢', '水星管溝通、學習、文件與交通', '重要決定與簽約能緩就緩', '（你的第 7 宮：伴侶、合作）']) assert.ok(all.includes(s), `原句找不到：${s}`);
  assert.equal(DAY_NUMBER_TEXT[8], '財務與機會之日，適合處理錢的事');
});

test('流日數：孩子換掉講錢的那一天，其他照原句；長輩照原句', () => {
  const kid = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => dayNumberText(n, 'young'));
  for (const t of kid) assert.doesNotMatch(t, /錢|財務|投資/, t);
  assert.deepEqual(kid.map((t, i) => t === DAY_NUMBER_TEXT[i + 1]), [true, true, true, true, true, true, true, false, true]);
  for (const n of [1, 5, 8]) assert.equal(dayNumberText(n, 'old'), DAY_NUMBER_TEXT[n]);
});

test('各系統怎麼看（推算過程）：只寫喜忌、沖合和行星碰到哪個點，不寫合作、簽約、伴侶這些大人的事；孩子和大人同一套寫法', () => {
  let said = 0;
  for (const who of ['小寶', '小安', '阿嬤']) {
    for (const today of days(120)) {
      const { v, master } = dayOf(who, today);
      assert.deepEqual(v.sides.map((s) => s.system), ['八字', '占星'], `${who} ${today.m}/${today.d}`);
      for (const side of v.sides) {
        const t = countText(side);
        assert.doesNotMatch(t, /處理錢|工作|人脈|簽約|伴侶|感情|重要決定|合作|同儕/, `${who} ${today.m}/${today.d}：${t}`);
        if (side.items.length) said += 1;
      }
      // 孩子的老師卡：每一點都不寫大人的事（怎麼看只講干支、行星；做法也換過）
      if (who === '阿嬤') continue;
      for (const p of master.points) assert.doesNotMatch(`${p.claim}${p.so}`, KID_ACT, `${who} ${today.m}/${today.d}：${p.claim} ${p.so}`);
    }
  }
  assert.ok(said > 400, `有列加減的次數太少（${said}）`);
});

test('偏財：孩子不看（偏財卡不放），長輩換掉副業、本業的講法，等級和分數不變', () => {
  const w = (level, advice) => ({ score: 50, level, advice, parts: [], caiPosition: '正東' });
  for (const level of ['偏財旺', '小有偏財', '平穩', '保守為宜']) assert.equal(windfallFor(w(level, 'x'), 'young'), null);
  assert.equal(windfallFor(null, 'old'), null);
  const rich = windfallFor(w('偏財旺', '機會比較多的一天：可以留意獎金、副業、投資機會，但仍要量力而為。'), 'old');
  assert.equal(rich.level, '偏財旺');
  assert.equal(rich.score, 50);
  assert.doesNotMatch(rich.advice, /副業/);
  assert.equal(windfallFor(w('平穩', '偏財普通，把力氣放在本業與正財上比較划算。'), 'old').advice, '偏財普通，錢放在穩的地方就好。');
  const keep = w('小有偏財', '有小確幸的機會，見好就收。');
  assert.equal(windfallFor(keep, 'old'), keep);
});

test('偏財依據：長輩換掉副業、本業、正職、合夥的講法，十神、分數、等級不變（第十四輪）', () => {
  // 改以前：64 歲的媽媽寫「意外之財、投資與副業的機會變多」，81 歲的阿嬤寫「先顧好本業」「合作的帳要算清楚」，
  // 兩人都寫「主要還是靠正職與累積」（windfall.js 的十神與本命依據是上班族的講法；建議那一句第十二輪換過，依據沒換）
  const ADULT = /副業|本業|正職|合夥|合作的帳|帶來收入|正規收入|靠專業/;
  let swapped = 0;
  for (const who of ['媽媽', '阿嬤']) {
    for (const today of days(120)) {
      const raw = windfallDay(today, { bazi: baziOf(who, today), birth: PEOPLE[who].date });
      const out = windfallFor(raw, 'old');
      assert.equal(out.score, raw.score);
      assert.equal(out.level, raw.level);
      assert.equal(out.parts.length, raw.parts.length);
      out.parts.forEach((p, i) => {
        const r = raw.parts[i];
        assert.equal(p.system, r.system);
        assert.equal(p.delta, r.delta);
        if (!p.system.startsWith('八字')) assert.equal(p, r);
        // 八字那一行：日干和十神（第一個逗號前）、月干那一段（最後一個分號後）照原句，只換中間的講法
        if (p.system === '八字') {
          assert.equal(p.text.split('，')[0], r.text.split('，')[0]);
          assert.equal(p.text.split('；').at(-1), r.text.split('；').at(-1));
        }
        assert.doesNotMatch(p.text, ADULT, `${who} ${today.m}/${today.d}：${p.text}`);
        if (p.text !== r.text) swapped += 1;
      });
      assert.deepEqual(windfallFor(out, 'old'), out, '換過的再換一次不會變');
    }
  }
  assert.ok(swapped > 240, `換掉的句子太少（${swapped}）`);
  // 本命的三種講法（虛構的人，都是 08:00 出生的女生）：1950/5/1 偏財星多、1950/1/1 有但不多、1950/8/1 沒有
  const NATAL = [
    [{ y: 1950, m: 5, d: 1 }, '天生和意外之財比較有緣。'],
    [{ y: 1950, m: 1, d: 1 }, '主要還是靠積蓄與穩定的收入。'],
    [{ y: 1950, m: 8, d: 1 }, '你的錢比較適合穩穩守住、慢慢累積，投機的勝率不高。'],
  ];
  for (const [date, want] of NATAL) {
    const b = buildBazi({ date, time: { h: 8, mi: 0 }, tz: TZ, place: { lat: 25.04, lon: 121.5 } }, { gender: '女', today: START });
    const nat = windfallFor(windfallDay(START, { bazi: b }), 'old').parts.find((p) => p.system === '八字本命');
    assert.ok(nat.text.endsWith(want), nat.text);
    assert.doesNotMatch(nat.text, ADULT);
  }
});

test('換過的字再換一次不會變：老師卡、老師說今天拿換過的吉時和提醒，結果和以前一樣', () => {
  for (const who of ['小寶', '阿嬤']) {
    const life = lifeAt(PEOPLE[who].date.y, START.y);
    for (const today of days(60, 3)) {
      const bazi = baziOf(who, today);
      const raw = hourGuide(today, bazi);
      const once = hoursFor(raw, life);
      assert.deepEqual(hoursFor(once, life), once);
      const items = itemsFor(itemsOf(who, today, 30), PEOPLE[who].date.y);
      assert.deepEqual(itemsFor(items, PEOPLE[who].date.y), items);
      const { factors, lucky, master } = dayOf(who, today, raw);
      const w = windfallDay(today, { bazi, birth: PEOPLE[who].date });
      // 畫面拿到的就是換過的那一包：再換一次還是一樣
      const pack = dayForLife({ hours: raw, windfall: w, birth: PEOPLE[who].date, date: today });
      assert.deepEqual(dayForLife({ ...pack, birth: PEOPLE[who].date, date: today }), pack);
      // 老師說今天的時機那一段：給原始的或換過的吉時表，講的一樣（today-story.js 的 ACT_LIFE 是同一份）
      const a = todayStory({ factors, master, hours: raw, lucky, name: who });
      const b = todayStory({ factors, master, hours: once, lucky, name: who });
      const at = (s) => s.paras.find((p) => p.k === '時機');
      assert.ok(at(a), `${who} ${today.m}/${today.d} 時機（往哪邊去）每天都有`);
      if (raw.some((x) => x.clashMe && x.start >= '07:00' && x.start <= '21:00')) assert.match(at(a).text, /沖.+的生肖/, `${who} ${today.m}/${today.d} 有要避開的時段，這一段一定要講`);
      assert.deepEqual(at(b), at(a));
    }
  }
  // actsFor：孩子拿掉的事不留空字串、不重複
  assert.deepEqual(actsFor(['談錢、求財', '出門、出差', '出門、出差'], 'young'), ['出門']);
  assert.equal(ACT_LIFE.work, undefined);
});

// ── 第十三輪（2026-12-18）：擇日工具的選項、日子改不了怎麼辦、和日支相合的那一句
// 重現（虛構人物）：6 歲的小寶打開擇日，第一個選項是「求財、投資理財」，後面有簽約開業、面試、約會告白、訂婚結婚；
// 「日子改不了怎麼辦」寫「最關鍵的那一步（簽名、出發、開幕、遞件）」「文件再看一次」；吉時表和日支相合的時辰寫
// 「這個時辰和你的日支相合，談事情更順」（12/18 起 90 天有 57 天），分數依據寫「相合，談事情、找人幫忙比較順」（37 天）。

test('第十三輪：和日支相合的吉時、逢合那天的做法，孩子不寫「談事情」「談合作」；長輩、上班年紀照原句；原句改了會抓到', () => {
  let hours = 0;
  let noAct = 0;
  let parts = 0;
  for (const who of ['小寶', '小安']) {
    for (const today of days(90)) {
      const bazi = baziOf(who, today);
      const raw = hourGuide(today, bazi);
      hoursFor(raw, 'young').forEach((x, i) => {
        assert.doesNotMatch(x.advice, /談事情/, `${who} ${today.m}/${today.d} ${x.start}：${x.advice}`);
        if (!raw[i].advice.includes(HOUR_HARMONY)) return;
        hours += 1;
        assert.ok(x.advice.endsWith('這個時辰和你的日支相合，跟人相處比較順。'), x.advice);
        // 宜的事全是大人的（或本來就沒有宜的事）的吉時：以前 hoursFor 碰到沒有宜的事的時段直接原樣回傳，相合句就漏換
        if (!x.friendly.length) noAct += 1;
      });
      // 逢合那天：孩子約同學，不是約人談合作
      const { factors, master } = dayOf(who, today, raw);
      if (!factors.harmony.length) continue;
      parts += 1;
      const p = master.points.find((x) => x.claim.startsWith('逢合'));
      assert.equal(p.so, '約同學、請人幫忙，排今天。', `${who} ${today.m}/${today.d}`);
      assert.doesNotMatch(p.because, /另一半|伴侶/, p.because);
    }
  }
  assert.ok(hours > 80, `孩子碰到相合時辰的次數太少（${hours}）`);
  assert.ok(noAct > 10, `沒有宜的事的相合吉時太少（${noAct}）`);
  assert.ok(parts > 20, `逢合的天數太少（${parts}）`);
  // 長輩、上班年紀照原句（長輩也會談事情）
  let kept = 0;
  for (const who of ['阿嬤', '王小明']) {
    for (const today of days(30)) {
      const raw = hourGuide(today, baziOf(who, today));
      const life = lifeAt(PEOPLE[who].date.y, today.y);
      hoursFor(raw, life).forEach((x, i) => {
        if (!raw[i].advice.includes(HOUR_HARMONY)) return;
        kept += 1;
        assert.ok(x.advice.endsWith(HOUR_HARMONY), x.advice);
      });
    }
  }
  assert.ok(kept > 20, `長輩、大人碰到相合時辰的次數太少（${kept}）`);
});

test('第十三輪：擇日的選項照年紀給——孩子只列孩子的事、長輩拿掉面試約會；id 和計分設定照原本的；上班年紀原樣', () => {
  assert.equal(activitiesFor(ACTIVITIES, 'work'), ACTIVITIES);
  const kid = activitiesFor(ACTIVITIES, 'young');
  assert.deepEqual(kid.map((a) => a.label), ['考試、入學、學才藝', '出遊、遠行', '見朋友、拜訪親友', '剪頭髮', '看醫生、手術', '搬家、入厝', '拜拜、祈福']);
  assert.doesNotMatch(kid.map((a) => a.label).join('、'), /投資|理財|簽約|開業|面試|主管|客戶|約會|告白|訂婚|結婚|進修|出差|裝修|美容/);
  const old = activitiesFor(ACTIVITIES, 'old');
  assert.deepEqual(old.map((a) => a.id), ['money', 'deal', 'meet', 'wedding', 'move', 'travel', 'study', 'health', 'renovate', 'beauty', 'pray']);
  assert.deepEqual(old.filter((a) => a.label !== ACTIVITIES.find((x) => x.id === a.id).label).map((a) => a.label), ['處理錢的事、理財', '簽約、辦手續', '出遊、旅行', '上課、學新東西']);
  assert.doesNotMatch(old.map((a) => a.label).join('、'), /面試|主管|客戶|約會|告白|進修|出差|開業|投資/);
  // 只換名稱：農民曆的宜、十神都照原本的，挑出來的日子和分數一樣
  for (const a of [...kid, ...old]) {
    const orig = ACTIVITIES.find((x) => x.id === a.id);
    assert.deepEqual({ ...a, label: orig.label }, orig, a.id);
  }
  const bazi = baziOf('小寶', START);
  const r = chooseDays(kid[0].id, { from: START, days: 30, bazi, gender: '男' });
  assert.equal(r.activity.id, 'study');
  assert.equal(r.best.length, 5);
});

test('第十三輪：日子改不了怎麼辦——孩子講出發、報到和要帶的東西，長輩不寫開幕；標題、步數不變；原句改了會抓到', () => {
  const kid = fixedDateFor(FIXED_DATE_FIX, 'young');
  assert.equal(kid.title, FIXED_DATE_FIX.title);
  assert.equal(kid.steps.length, FIXED_DATE_FIX.steps.length);
  assert.equal(kid.steps[0], '最關鍵的那一步（出發、報到、搬進去）挑當天的吉時辦：看「農民曆與時辰吉凶」那一天的吉時，避開沖你生肖的時段。');
  assert.equal(kid.steps[2], '能控制的事先做好：要帶的東西前一晚準備好、行程多留時間、睡飽。');
  assert.doesNotMatch(kid.steps.join(''), /簽名|開幕|遞件|文件/);
  const old = fixedDateFor(FIXED_DATE_FIX, 'old');
  assert.match(old.steps[0], /（簽名、出發、辦手續）/);
  assert.doesNotMatch(old.steps.join(''), /開幕/);
  assert.equal(fixedDateFor(FIXED_DATE_FIX, 'work'), FIXED_DATE_FIX);
});
