// 今日看孩子、長輩照年紀講（看孩子第十輪，2026-12-18）：今日的「老師說今天」（today-story.js）和老師卡（master-texts.js 的 dailyMaster）。
// 重現（生日都是虛構的）：看 6 歲的小寶，「老師說今天」寫「07:00–08:59 宜開張、簽約」「偏財普通，把力氣放在本業與正財上比較划算」
// 「談事情、見客戶往西北（喜神方）去」「這天沖你的生肖（屬鼠），重要決定與簽約能緩就緩」，老師卡寫「送件、開會、見長官排今天」
// 「下班運動半小時」「簽約、提案、告白能改期就改期」「和另一半、家人說話放軟」「對帳、談價格」「開車騎車放慢」；
// 看 81 歲的阿嬤也寫「送件、開會、見長官」「下班運動半小時」「本業與正財」「見客戶」「副業、投資機會」。
// 好壞、點數、時段、方位、化解的標題都不變，只改講法；上班年紀的人一字不差。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayStory } from '../js/core/today-story.js';
import { dailyMaster } from '../js/core/master-texts.js';
import { buildBazi, liunian, liChunYear } from '../js/core/bazi.js';
import { hourGuide, upcoming } from '../js/core/timing.js';
import { windfallDay } from '../js/core/windfall.js';
import { dailyIndex, luckyItems } from '../js/core/daily.js';
import { almanac } from '../js/core/calendar.js';
import { SIGNS } from '../js/core/zodiac.js';
import { yearWarnings } from '../js/core/warnings.js';
import { yearFocus, taisuiOf } from '../js/core/warning-focus.js';
import { warnTextOf } from '../js/core/lifeline-texts.js';
import { RELATION } from '../js/core/warning-texts.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

// 虛構的人（和其他測試同一組）：王小明 36 歲、阿傑 38 歲（沒填時間）照上班年紀；小寶 6 歲、小安 15 歲、小豆 3 歲；媽媽 64 歲、阿嬤 81 歲
const PEOPLE = {
  王小明: { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男', sign: 4, self: true },
  阿傑: { date: { y: 1988, m: 3, d: 3 }, time: null, gender: '男', sign: 11 },
  小寶: { date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, gender: '男', sign: 1 },
  小安: { date: { y: 2011, m: 9, d: 9 }, time: { h: 8, mi: 0 }, gender: '女', sign: 5 },
  小豆: { date: { y: 2023, m: 8, d: 22 }, time: { h: 1, mi: 0 }, gender: '男', sign: 4 },
  媽媽: { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, gender: '女', sign: 7 },
  阿嬤: { date: { y: 1945, m: 2, d: 2 }, time: { h: 7, mi: 0 }, gender: '女', sign: 10 },
};
const KIDS = ['小寶', '小安', '小豆'];
const ELDERS = ['媽媽', '阿嬤'];
const WORKERS = ['王小明', '阿傑'];
const DAYS = 120;
const dayAt = (i) => {
  const t = new Date(Date.UTC(2026, 11, 18 + i));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

// 看得到的字（老師說今天、斷語、結論、怎麼做、化解、加分）不該出現的大人處境
const KID_NO = /送件|開會|長官|下班|對帳|談價格|簽約|提案|告白|另一半|合作|客戶|借錢|作保|副業|本業|投資|獎金|面試|主管|婚事|提親|求子|招募|進貨|開張|交易|出差|結帳|購物車|開車|騎車|談錢|求財|博弈|借貸|升遷|同事|上班|老闆|業績|約會|伴侶|感情|醫美|閃婚|合約|一份工作|裝修|動工|糾紛|進修|同儕|前輩|聚餐/;
// 孩子的「為什麼」：十神的名字照講（推算過程），但不講另一半、合約、長官
const KID_WHY_NO = /另一半|合約|長官|感情|機會財|穩定的錢|花錢/;
// 長輩：還會簽約、繳費對帳、開車，也有另一半；不講上班、見客戶、副業、本業、面試
const OLD_NO = /送件|開會|長官|下班|談價格|提案|告白|合作|客戶|副業|本業|獎金|面試|主管|婚事|提親|求子|招募|進貨|開張|出差|購物車|談錢|求財|升遷|同事|上班|老闆|業績|約會|醫美|閃婚|一份工作|同儕|前輩|機會就在人脈/;
// 孩子吉時配的事只會是這些
const KID_ACTS = new Set(['見老師、長輩', '出門', '搬家', '入厝', '報到', '拜拜祈福', '還願', '祭拜', '整理房間']);

// 排盤、吉時、偏財、接下來的日子跟年紀無關，同一個人同一天算一次（整個檔從 19 秒降到幾秒）；老師卡和老師說今天每次重組
const INPUTS = new Map();
function inputsOf(who, today) {
  const key = `${who} ${today.y}-${today.m}-${today.d}`;
  if (!INPUTS.has(key)) {
    const p = PEOPLE[who];
    const bazi = buildBazi({ date: p.date, time: p.time, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: p.gender, today });
    assert.ok(bazi.ok);
    const birth = p.date;
    const [ln] = liunian(bazi, [liChunYear(today)]);
    const ws = yearWarnings(bazi, ln);
    INPUTS.set(key, {
      birth,
      daily: dailyIndex({ date: today, bazi, signIndex: p.sign, birth }),
      hours: hourGuide(today, bazi),
      lucky: luckyItems({ date: today, bazi }),
      year: { areas: yearFocus(ws, birth.y, ln.year), taisui: taisuiOf(ws) },
      windfall: windfallDay(today, { bazi, signIndex: p.sign, birth }),
      items: upcoming({ from: today, days: 30, bazi, birth, signIndex: p.sign }),
      dayGz: almanac(today).ganzhi.day,
    });
  }
  return INPUTS.get(key);
}
/**
 * 和今日頁一樣組資料（js/views/today.js）；withAge=false 是不照年紀講的對照組，只少了出生日。
 * 今天的日期兩邊都給：老師卡的每一點記著從哪天到哪天（js/core/span.js），沒給日期就沒有起訖，比出來的差別會是日期、不是講法
 */
function dayOf(who, today, { withAge = true } = {}) {
  const p = PEOPLE[who];
  const { birth, daily, hours, lucky, year, windfall, items, dayGz } = inputsOf(who, today);
  const name = p.self ? '你' : who;
  const master = dailyMaster(daily, { name, lucky, hours, dayGz, today, ...(withAge ? { birth } : {}) });
  const story = todayStory({ daily, sign: SIGNS[p.sign].name, master, hours, windfall, lucky, year, items, today, name });
  return { daily, hours, master, story };
}
/** 打開今日頁不用按任何東西就看得到的字（老師說今天），加上老師卡看得到的字（斷語、結論、怎麼做、化解、加分） */
const visible = ({ master, story }) => [
  story.lead, ...story.paras.map((p) => p.text),
  master.verdict, ...master.points.flatMap((p) => [p.claim, p.so]),
  ...master.remedies.flatMap((r) => [r.title, ...r.steps]), ...master.boosts,
];
// 「11:00–12:59、17:00–18:59 宜談錢、求財；13:00–14:59 宜拜拜祈福。」：宜同一件事的時段寫在一起
const goodHours = (story) => ((story.paras.find((x) => x.k === '吉時與方位') || { text: '' }).text.split(/[；。]/)).filter((t) => / 宜/.test(t));
const hourActs = (story) => goodHours(story).map((t) => t.split(' 宜')[1]);
const hourSpans = (story) => goodHours(story).flatMap((t) => [...t.matchAll(/(\d\d:\d\d)–(\d\d:\d\d)/g)].map((m) => [m[1], m[2]]));

function scan(list, no, whyNo, life) {
  const seen = { shishen: new Set(), clash: 0, dayClash: 0, minor: new Set(), harmonyDay: 0, good: 0, hours: 0, soon: 0, avoid: 0 };
  for (const who of list) {
    for (let i = 0; i < DAYS; i += 1) {
      const today = dayAt(i);
      const day = dayOf(who, today);
      const at = `${who} ${today.m}/${today.d}`;
      assert.equal(day.master.life, life, at);
      for (const t of visible(day)) {
        assert.doesNotMatch(t, no, `${at}：${t}`);
        assert.deepEqual(voiceProblems(t), [], `${at}：${t}`);
      }
      for (const t of day.story.paras.map((p) => p.text)) assert.deepEqual(jargonIn(t), [], `${at}：${t}`);
      for (const p of day.master.points) assert.doesNotMatch(p.because, whyNo, `${at}：${p.because}`);
      assert.deepEqual(lintMaster(day.master, { minPoints: 1 }), [], at);
      const f = day.daily.factors;
      seen.shishen.add(f.shishen);
      if (f.clash.includes('生肖')) seen.clash += 1;
      if (f.clash.includes('日支')) seen.dayClash += 1;
      for (const m of f.minor || []) seen.minor.add(`${m.pillar === '日柱' ? '日支' : '生肖'}${m.type}`);
      if ((f.harmony || []).includes('日支')) seen.harmonyDay += 1;
      if (f.tianShen && !f.black) seen.good += 1;
      if (f.avoid) seen.avoid += 1;
      if (hourActs(day.story).length) seen.hours += 1;
      if (day.story.paras.some((p) => p.k === '接下來' && p.text.includes('沖生肖日'))) seen.soon += 1;
    }
  }
  // 掃到的日子要真的碰到改過的每一種：十種十神、沖生肖、沖日支、刑害、日支相合、黃道日、忌神日、吉時、接下來的沖生肖日
  assert.equal(seen.shishen.size, 10, [...seen.shishen].join('、'));
  for (const k of ['clash', 'dayClash', 'harmonyDay', 'good', 'avoid', 'hours', 'soon']) assert.ok(seen[k] > 0, `沒有碰到 ${k}`);
  assert.ok(seen.minor.size >= 4, [...seen.minor].join('、'));
  return seen;
}

test(`看孩子：老師說今天和老師卡看得到的字沒有大人的處境（小寶、小安、小豆，2026-12-18 起 ${DAYS} 天）`, () => {
  const seen = scan(KIDS, KID_NO, KID_WHY_NO, 'young');
  assert.ok(seen.minor.has('日支相刑') || seen.minor.has('生肖相刑'), [...seen.minor].join('、'));
  assert.ok(seen.minor.has('日支相害') || seen.minor.has('生肖相害'), [...seen.minor].join('、'));
  for (const who of KIDS) {
    for (let i = 0; i < DAYS; i += 1) {
      const { story } = dayOf(who, dayAt(i));
      // 財運孩子不講；吉時只配孩子會做的事
      assert.ok(!story.paras.some((p) => p.k === '財運'), `${who} ${i}`);
      for (const a of hourActs(story)) assert.ok(KID_ACTS.has(a), `${who} ${i}：${a}`);
    }
  }
});

test(`看長輩：不講上班、見客戶、副業、本業，錢的事講穩（媽媽 64 歲、阿嬤 81 歲，${DAYS} 天）`, () => {
  // 長輩的「為什麼」照上班年紀講十神代表什麼（「機會財和人脈」「制度和長官」是十神的定義，收在推算過程）
  scan(ELDERS, OLD_NO, /上班|下班|客戶/, 'old');
  const acts = new Set();
  for (const who of ELDERS) for (let i = 0; i < DAYS; i += 1) for (const a of hourActs(dayOf(who, dayAt(i)).story)) acts.add(a);
  assert.ok(acts.has('處理錢的事') && acts.has('簽約'), [...acts].join('、'));
  for (const a of ['談錢、求財', '開張、簽約', '報到、面試', '約會、提親', '出門、出差']) assert.ok(!acts.has(a), a);
});

test('判斷不變：孩子、長輩的等級、斷語、點數、好壞、化解標題、加分、接下來挑的日子和不知道年紀時一樣', () => {
  for (const who of [...KIDS, ...ELDERS]) {
    for (let i = 0; i < DAYS; i += 3) {
      const today = dayAt(i);
      const at = `${who} ${today.m}/${today.d}`;
      const a = dayOf(who, today);
      const b = dayOf(who, today, { withAge: false });
      assert.equal(b.master.life, 'work', at);
      assert.equal(a.master.badge, b.master.badge, at);
      assert.equal(a.master.verdict, b.master.verdict, at);
      assert.deepEqual(a.master.points.map((p) => p.tone), b.master.points.map((p) => p.tone), at);
      // 「為什麼」的前半（今天哪一天、碰到哪個位置）一樣，只換括號裡的說明
      assert.deepEqual(a.master.points.map((p) => p.because.split('（')[0]), b.master.points.map((p) => p.because.split('（')[0]), at);
      assert.deepEqual(a.master.remedies.map((r) => [r.title, r.steps.length]), b.master.remedies.map((r) => [r.title, r.steps.length]), at);
      assert.equal(a.master.boosts.length, b.master.boosts.length, at);
      // 老師說今天：和年紀無關的那幾段一樣（吉時那段孩子、長輩挑的都是好時段，下面另外比）
      const SAME = ['今年提醒', '流年提醒', '開運', '接下來', '和時運不同'];
      const keys = (s) => s.paras.filter((p) => SAME.includes(p.k)).map((p) => [p.k, p.tone]);
      assert.deepEqual(keys(a.story), keys(b.story), at);
      // 照面向分的那幾段：小標照年紀（學業、人緣；辦事），放哪一段照年紀（孩子的正財講學業、劫財放要小心），好壞跟著老師卡那一點
      const areas = Object.values(a.master.areas).filter(Boolean);
      for (const p of a.story.paras.filter((x) => !SAME.includes(x.k) && x.k !== '吉時與方位')) {
        assert.ok(p.k === '要小心' || areas.includes(p.k), `${at}：${p.k}`);
        const from = a.master.points.filter((x) => p.text.includes(x.claim));
        if (p.tone === 'good') assert.ok(from.every((x) => x.tone !== 'bad'), `${at}：${p.text}`);
        if (p.k === '要小心') assert.ok(from.every((x) => x.tone === 'bad'), `${at}：${p.text}`);
      }
      // 老師卡的每一點（農民曆那一點除外）都有地方放：一段最多講兩點，多的才不講
      for (const [topic, k] of [['care', '要小心'], ...Object.entries(a.master.areas)]) {
        const list = a.master.points.filter((x) => x.topic === topic);
        if (!list.length) continue;
        assert.ok(k, `${at}：${list[0].claim} 沒有地方放`);
        const para = a.story.paras.find((x) => x.k === k);
        for (const x of list.slice(0, 2)) assert.ok(para && para.text.includes(x.claim), `${at}：${x.claim} 沒講到`);
      }
      const good = new Set(a.hours.filter((x) => x.good).map((x) => `${x.start}-${x.end}`));
      for (const [s, e] of hourSpans(a.story)) {
        // 相連的時段會併成一段（07:00–10:59），頭尾各自是好時段
        assert.ok([...good].some((g) => g.startsWith(`${s}-`)) && [...good].some((g) => g.endsWith(`-${e}`)), `${at}：${s}–${e}`);
      }
      const soon = (s) => (s.paras.find((p) => p.k === '接下來') || { text: '' }).text.split('：')[0];
      assert.equal(soon(a.story), soon(b.story), at);
      if (ELDERS.includes(who)) assert.equal(a.story.paras.some((p) => p.k === '財運'), b.story.paras.some((p) => p.k === '財運'), at);
    }
  }
});

test('上班年紀一字不差：王小明、阿傑給了出生日和今天，老師卡和老師說今天跟以前一樣', () => {
  for (const who of WORKERS) {
    for (let i = 0; i < DAYS; i += 1) {
      const today = dayAt(i);
      const a = dayOf(who, today);
      const b = dayOf(who, today, { withAge: false });
      assert.equal(a.master.life, 'work');
      assert.deepEqual(a.master, b.master, `${who} ${today.m}/${today.d}`);
      assert.deepEqual(a.story, b.story, `${who} ${today.m}/${today.d}`);
    }
  }
  // 上班年紀的原句（改以前的字）
  const { master, story } = dayOf('王小明', { y: 2026, m: 12, d: 22 });
  // 這天是平日：黃道吉日只叫人把早就說定的事排進來，不叫人推新的（宜守的日子推新的事，兩句話會打架）
  assert.equal(master.points.find((p) => p.claim === '黃道吉日（大家都一樣），宜辦事').so, '早就說定的事排今天，新的決定不急。');
  // 適合推事情的日子（大吉、不是凶日、沒沖生肖）照原句
  const push = dayOf('王小明', { y: 2027, m: 1, d: 5 });
  assert.equal(push.story.lead, '今天諸事大吉：天時人和都到位，是出手的好日子。');
  assert.deepEqual(['今天做事順手、省力', '黃道吉日（大家都一樣），宜辦事'].map((c) => push.master.points.find((p) => p.claim === c).so), ['想推的事今天推，想談的事今天談。', '送件、簽約、拜訪排今天。']);
  assert.equal(master.points.find((p) => p.claim === '防情緒起伏、和親近的人拌嘴').so, '和另一半、家人說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。');
  assert.equal(story.paras.find((p) => p.k === '財運').text, '偏財普通，把力氣放在本業與正財上比較划算。');
  assert.match(story.paras.find((p) => p.k === '吉時與方位').text, /今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。/);
  assert.match(story.paras.find((p) => p.k === '接下來').text, /重要決定與簽約能緩就緩。$/);
});

test('小寶（6 歲）12/22 沖生肖日：老師說今天和老師卡全文', () => {
  const { master, story } = dayOf('小寶', { y: 2026, m: 12, d: 22 });
  assert.equal(story.lead, '小寶今天平平，守好例行的事：重要的決定隔一晚再定。');
  assert.deepEqual(story.paras.map((p) => [p.k, p.text]), [
    ['學業', '今天做事順手、省力。功課、練習趁今天做完，做起來快。'],
    ['人緣', '心情好、人緣好。畫畫、唱歌、做手作排今天，想法說出來。'],
    ['要小心', '沖生肖，大事宜緩不宜急。出遠門、新的安排能改期就改期；改不了，挑今天的吉時 15:00–16:59、17:00–18:59 辦。'],
    ['吉時與方位', '15:00–16:59 宜見老師、長輩。11:00–12:59 沖小寶的生肖，重要的事避開。今天喜神在西北、財神在正東，出門、出遊往這兩邊去。'],
    ['今年提醒', '今年犯太歲（沖太歲），最要注意意外與出門安全，其次是身體健康：上下學、過馬路、騎腳踏車多留意，大人多陪同；運動、爬高、玩耍多留意。'],
    ['開運', '幸運色藍色、黑色，幸運數字 1、6。'],
    ['接下來', '1/3（日）沖生肖日：這天沖小寶的生肖（屬鼠），出遠門、新的安排能緩就緩。'],
    ['和時運不同', '時運只看金牛座，今天「穩中有進」，同星座的人都一樣；這裡加上小寶的八字、生命靈數，以這裡為準。'],
  ]);
  // 這天農民曆是黃道吉日，但沖小寶的生肖：老師卡不放「宜辦事」那一點（以前同一張卡寫「大事宜緩」又寫「宜辦事」）
  assert.deepEqual(master.points.map((p) => [p.claim, p.so]), [
    ['沖生肖，大事宜緩不宜急', '出遠門、新的安排能改期就改期；改不了，挑今天的吉時 15:00–16:59、17:00–18:59 辦。'],
    ['今天做事順手、省力', '功課、練習趁今天做完，做起來快。'],
    ['心情好、人緣好', '畫畫、唱歌、做手作排今天，想法說出來。'],
  ]);
  assert.deepEqual(master.remedies[0].steps, ['出門前把東西再確認一次，上下學、過馬路多留意，大人多陪同。', '民俗做法：身上帶一個屬牛的小物（和屬鼠六合），取「合」來緩和「沖」。']);
  assert.deepEqual(master.boosts, ['今天喜神在西北、財神在正東：出門、出遊往這兩個方位去（民俗說法）。']);
});

test('阿嬤（81 歲）12/22：吉時講處理錢的事，財運講穩，方位講出門走走、拜訪親友', () => {
  const { master, story } = dayOf('阿嬤', { y: 2026, m: 12, d: 22 });
  const by = Object.fromEntries(story.paras.map((p) => [p.k, p.text]));
  assert.equal(by.吉時與方位, '今天是黃道吉日（大家都一樣）。11:00–12:59、15:00–18:59 宜處理錢的事。今天喜神在西北、財神在正東，出門走走、拜訪親友往這兩邊去。');
  assert.equal(by.財運, '偏財普通，錢放在穩的地方就好。');
  assert.equal(by.開運, '幸運色白色、金色，幸運數字 4、9。');
  assert.equal(by.接下來, '12/30（三）沖生肖日：這天沖阿嬤的生肖（屬猴），出遠門、辦大事能緩就緩。');
  // 長輩做起來順的是手上的事，不是「想推的事」（上班年紀才講）
  assert.deepEqual(master.points.map((p) => p.so), ['要辦的事趁今天辦完，做起來快。', '查資料、做規劃；想太多時先動手做一小步。', '約朋友、請人幫忙，排今天。', '辦手續、拜訪親友排今天。']);
});

/** 只看一個因素的今日（其他都空） */
const day = (level, f) => ({ level, factors: { clash: [], harmony: [], minor: [], black: false, tianShen: null, animal: '鼠', zodiacIndex: 0, ...f } });
const KID = { birth: { y: 2020, m: 5, d: 5 }, today: { y: 2026, m: 12, d: 18 } };
const OLD = { birth: { y: 1945, m: 2, d: 2 }, today: { y: 2026, m: 12, d: 18 } };

test('刑、害：孩子的解讀和建議和人生時間軸孩子那幾年同一句；自刑、相破照原句；長輩照上班年紀', () => {
  for (const type of ['相刑', '相害']) {
    const w = warnTextOf({ trigger: { type }, pillar: '年柱', position: '年柱', explanation: '', advice: '' }, 'young');
    for (const pillar of ['年柱', '日柱']) {
      const [p] = dailyMaster(day('平', { minor: [{ type, pillar }] }), { dayGz: '乙卯', ...KID }).points;
      assert.ok(p.because.endsWith(w.explanation), p.because);
      assert.equal(p.so, w.advice);
      assert.doesNotMatch(`${p.claim}${p.because}${p.so}`, /文書|合約|簽約|另一半|小人/);
      const [o] = dailyMaster(day('平', { minor: [{ type, pillar }] }), { dayGz: '乙卯', ...OLD }).points;
      assert.equal(o.so, RELATION[type].advice);
    }
  }
  assert.equal(dailyMaster(day('平', { minor: [{ type: '相刑', pillar: '日柱' }] }), KID).points[0].claim, '防口舌是非、和人起摩擦');
  assert.equal(dailyMaster(day('平', { minor: [{ type: '相刑', pillar: '日柱' }] }), OLD).points[0].claim, '防口舌是非、文書卡關');
  for (const type of ['自刑', '相破']) {
    const [p] = dailyMaster(day('平', { minor: [{ type, pillar: '年柱' }] }), KID).points;
    assert.equal(p.so, RELATION[type].advice);
  }
  // 日支：孩子講「自己的位置」，主情緒；長輩、上班照原句
  const kid = dailyMaster(day('平', { clash: ['日支'], minor: [{ type: '相害', pillar: '日柱' }], harmony: ['日支'] }), { dayGz: '丙寅', ...KID }).points;
  assert.equal(kid[0].because, '今天丙寅日沖你的日支（八字裡代表自己的位置），主情緒起波動。');
  assert.equal(kid[0].so, '和家人、同學說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。');
  assert.match(kid[1].because, /^今天丙寅日和你的日支（自己的位置）相害。/);
  assert.match(kid[2].because, /^今天丙寅日和你的日支（自己的位置）相合/);
  assert.equal(kid[2].so, '約同學、請人幫忙，排今天。');
  const old = dailyMaster(day('平', { clash: ['日支'] }), { dayGz: '丙寅', ...OLD }).points[0];
  assert.equal(old.because, '今天丙寅日沖你的日支（八字裡代表自己和另一半的位置），主感情、情緒起波動。');
});

test('十神：孩子、長輩換結論和怎麼做，好壞和是哪一種字不變；孩子的正官、財、劫財另外換「代表什麼」', () => {
  const SS = ['正印', '偏印', '正官', '七殺', '正財', '偏財', '食神', '傷官', '比肩', '劫財'];
  for (const shishen of SS) {
    const [w] = dailyMaster(day('平', { shishen }), { dayGz: '甲子' }).points;
    for (const who of [KID, OLD]) {
      const [p] = dailyMaster(day('平', { shishen }), { dayGz: '甲子', ...who }).points;
      assert.equal(p.tone, w.tone, shishen);
      // 「生日主的字」「剋日主的字」這段不變
      assert.equal(p.because.split('，')[0].replace(/代表.*$/, ''), w.because.split('，')[0].replace(/代表.*$/, ''), shishen);
    }
  }
  const so = (shishen, who) => dailyMaster(day('平', { shishen }), who).points[0];
  assert.equal(so('正官', KID).so, '該做的功課、練習今天做完，照老師的安排走。');
  assert.match(so('正官', KID).because, /（剋日主但有規矩的字，代表規矩和師長）。$/);
  assert.equal(so('七殺', KID).so, '做得到的先答應，做不到的說清楚；出去跑跳半小時，把壓力排掉。');
  assert.equal(so('劫財', KID).claim, '防丟東西、防爭執');
  assert.equal(so('正印', OLD).so, '想弄懂的事今天問家人或朋友；上課、看書排今天。');
  assert.equal(so('劫財', OLD).so, '不借錢、不作保；要匯錢的電話、訊息，先問過家人。');
  assert.equal(so('七殺', OLD).so, '做得到的先答應，做不到的講清楚；出門走走半小時，把壓力排掉。');
  // 長輩的偏印、食神、傷官照上班年紀講（本來就適用）
  for (const shishen of ['偏印', '食神', '傷官']) assert.deepEqual(so(shishen, OLD), so(shishen, { today: OLD.today }), shishen);
  // 每一欄都要真的換到：孩子十種的怎麼做都換，長輩除了偏印、食神、傷官都換；結論、代表什麼只換列出來的（少換一條這裡會紅）
  const CHANGED = {
    young: { so: SS, claim: ['正印', '正官', '正財', '偏財', '比肩', '劫財'], role: ['正官', '正財', '偏財', '劫財'] },
    old: { so: ['正印', '正官', '七殺', '正財', '偏財', '比肩', '劫財'], claim: ['偏財', '比肩'], role: [] },
  };
  const roleOf = (p) => p.because.match(/（([^（）]*)）。$/)[1];
  for (const [life, who] of [['young', KID], ['old', OLD]]) {
    for (const shishen of SS) {
      const w = so(shishen, {});
      const p = so(shishen, who);
      assert.equal(p.so !== w.so, CHANGED[life].so.includes(shishen), `${life} ${shishen} 怎麼做`);
      assert.equal(p.claim !== w.claim, CHANGED[life].claim.includes(shishen), `${life} ${shishen} 結論`);
      assert.equal(roleOf(p) !== roleOf(w), CHANGED[life].role.includes(shishen), `${life} ${shishen} 代表什麼`);
    }
  }
  // 沖生肖：改期的事和出門的叮嚀照年紀換；沒有吉時表時一樣
  const kc = dailyMaster(day('宜守', { clash: ['生肖'] }), KID);
  assert.equal(kc.points[0].so, '出遠門、新的安排能改期就改期；改不了，挑吉時表標「吉」的時段辦。');
  assert.equal(kc.remedies[0].steps[0], '出門前把東西再確認一次，上下學、過馬路多留意，大人多陪同。');
  const oc = dailyMaster(day('宜守', { clash: ['生肖'] }), OLD);
  assert.equal(oc.points[0].so, '出遠門、辦大事能改期就改期；改不了，挑吉時表標「吉」的時段辦。');
  assert.equal(oc.remedies[0].steps[0], '出門前把行程再確認一次；走路、上下樓梯、開車騎車都放慢。');
  assert.equal(dailyMaster(day('宜守', { clash: ['生肖'] })).points[0].so, '簽約、提案、告白能改期就改期；改不了，挑吉時表標「吉」的時段辦。');
  // 只給出生日或只給今天：分不出年紀，照上班年紀講
  assert.equal(dailyMaster(day('平', {}), { birth: KID.birth }).life, 'work');
  assert.equal(dailyMaster(day('平', {}), { today: KID.today }).life, 'work');
});

const H = (start, end, friendly, good = true) => ({ start, end, good, friendly, clashMe: false, ji: [] });
const master = (life, dirUse) => ({ life, dirUse, verdict: '今天平平。', points: [] });
const base = { daily: { level: '平', factors: { animal: '鼠' } }, today: { y: 2026, m: 12, d: 18 }, name: '小寶' };

test('吉時：孩子跳過這個年紀不做的事、都不做就換下一個好時段；長輩換講法；上班年紀照原句', () => {
  const hours = [
    H('07:00', '08:59', ['談錢、求財', '開張、簽約', '出門、出差']),
    H('09:00', '10:59', ['談錢、求財', '交易、買賣']),
    H('11:00', '12:59', ['見重要的人（面試、客戶、主管）', '整理臥室']),
    H('13:00', '14:59', ['見重要的人（面試、客戶、主管）']),
    H('15:00', '16:59', ['約會、提親', '談感情、婚事', '求子']),
    H('17:00', '18:59', ['報到、面試']),
  ];
  const text = (life) => todayStory({ ...base, master: life ? master(life, '出門') : null, hours }).paras.find((p) => p.k === '吉時與方位').text;
  // 上班年紀：前三個好時段，相連又同一件事的併成一段
  assert.equal(text(null), '07:00–10:59 宜談錢、求財；11:00–12:59 宜見重要的人（面試、客戶、主管）。');
  assert.equal(text('work'), text(null));
  // 孩子：09:00 那段兩件都是大人的事，不挑，換下一個好時段；相連又同一件事的 11:00、13:00 併成一段
  assert.equal(text('young'), '07:00–08:59 宜出門；11:00–14:59 宜見老師、長輩。');
  assert.equal(text('old'), '07:00–10:59 宜處理錢的事；11:00–12:59 宜見重要的人、拜訪親友。');
  // 報到、面試：孩子講報到，長輩不講
  const duty = [H('17:00', '18:59', ['報到、面試'])];
  const of = (life) => todayStory({ ...base, master: master(life, '出門'), hours: duty }).paras.find((p) => p.k === '吉時與方位');
  assert.equal(of('young').text, '17:00–18:59 宜報到。');
  assert.equal(of('old'), undefined);
  // 長輩：15:00 那段換成辦喜事（約會、提親不講）
  const late = [H('15:00', '16:59', ['約會、提親', '談感情、婚事'])];
  assert.equal(todayStory({ ...base, master: master('old', '出門'), hours: late }).paras.find((p) => p.k === '吉時與方位').text, '15:00–16:59 宜辦喜事。');
  // 孩子的好時段全是大人的事、也沒有要避開的時段：這一段不講
  assert.equal(todayStory({ ...base, master: master('young', '出門'), hours: [H('09:00', '10:59', ['談錢、求財', '交易、買賣'])] }).paras.some((p) => p.k === '吉時與方位'), false);
});

test('財運：孩子不講；長輩只換偏財旺、平穩，小有偏財、保守為宜照原句；上班年紀照原句', () => {
  const W = { 偏財旺: '機會比較多的一天：可以留意獎金、副業、投資機會，但仍要量力而為。', 小有偏財: '有小確幸的機會，見好就收。', 平穩: '偏財普通，把力氣放在本業與正財上比較划算。', 保守為宜: '不適合賭運氣：大額投資、借貸、博弈都先緩一緩，錢放在穩的地方。' };
  const OLD_W = { 偏財旺: '機會比較多的一天，有小收穫就收下；錢的事照樣量力而為，不碰不熟的投資。', 小有偏財: W.小有偏財, 平穩: '偏財普通，錢放在穩的地方就好。', 保守為宜: W.保守為宜 };
  for (const [level, advice] of Object.entries(W)) {
    const windfall = { level, advice, caiPosition: '正東' };
    const of = (life) => todayStory({ ...base, master: life ? master(life, '出門') : null, windfall }).paras.find((p) => p.k === '財運');
    // 財神方位和喜神方位一起放在「吉時與方位」，財運這一段只講等級
    assert.equal(of(null).text, advice);
    assert.deepEqual(of('work'), of(null));
    assert.equal(of('young'), undefined);
    assert.equal(of('old').text, OLD_W[level]);
    assert.equal(of('old').tone, of(null).tone);
  }
});

test('方位拿來做什麼跟老師卡的加分同一句；沒有老師卡照上班年紀講', () => {
  const lucky = { xi: '西北', cai: '正東' };
  const kai = (m) => todayStory({ ...base, master: m, lucky }).paras.find((p) => p.k === '吉時與方位').text;
  assert.equal(kai(null), '今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。');
  for (const who of [KID, OLD, {}]) {
    const m = dailyMaster(day('大吉', { favor: '木' }), { lucky, ...who });
    assert.equal(kai(m), `今天喜神在西北、財神在正東，${m.dirUse}往這兩邊去。`);
    assert.equal(m.boosts[0], `今天喜神在西北、財神在正東：${m.dirUse}往這兩個方位去（民俗說法）。`);
  }
});

test('接下來的日子：孩子、長輩的沖生肖日、水星／金星逆行、月食換講法；日食、火星逆行、新月、生日照原句', () => {
  const today = { y: 2026, m: 12, d: 18 };
  const item = (kind, title, text, d = 20) => ({ date: { y: 2026, m: 12, d }, kind, level: kind === 'moon' || kind === 'birthday' ? 'good' : 'warn', title, text });
  const soon = (life, it) => todayStory({ ...base, today, master: life ? master(life, '出門') : null, items: [it] }).paras.find((p) => p.k === '接下來').text;
  const clash = item('clash', '沖生肖日・12/20（日）', '這天沖你的生肖（屬鼠），重要決定與簽約能緩就緩。');
  assert.equal(soon(null, clash), '12/20（日）沖生肖日：這天沖你的生肖（屬鼠），重要決定與簽約能緩就緩。');
  assert.equal(soon('work', clash), soon(null, clash));
  assert.equal(soon('young', clash), '12/20（日）沖生肖日：這天沖小寶的生肖（屬鼠），出遠門、新的安排能緩就緩。');
  assert.equal(soon('old', clash), '12/20（日）沖生肖日：這天沖小寶的生肖（屬鼠），出遠門、辦大事能緩就緩。');
  const mercury = item('retro', '水星逆行中・12/1–12/21', '溝通、合約、交通、3C 容易出狀況：重要文件多看一次、資料記得備份、說話多一分耐心。不是不能做事，而是要多檢查。');
  assert.equal(soon('young', mercury), '12/1–12/21 水星逆行中：溝通、交通、3C 容易出狀況：作業和要帶的東西多檢查，說話多一分耐心。');
  assert.equal(soon('old', mercury), soon(null, mercury));
  const venus = item('retro', '金星逆行・12/20–1/30', '感情與花錢容易反覆，防舊人舊物回頭擾亂。大筆消費、醫美、閃婚先緩一緩。');
  assert.equal(soon('young', venus), '12/20–1/30 金星逆行：花錢、交朋友容易反覆：想買的東西先等一等，和朋友有誤會先說開。');
  assert.equal(soon('old', venus), '12/20–1/30 金星逆行：花錢容易反覆，防舊人舊物回頭擾亂；大筆消費先緩一緩。');
  const moonEclipse = item('eclipse', '月全食・12/20（日）', '占星上象徵情緒與關係浮上檯面，適合整理、放下，不宜衝動結束一段關係或一份工作。');
  assert.equal(soon('young', moonEclipse), '12/20（日）月全食：占星上象徵情緒浮上檯面，適合整理、放下，有心事先說出來。');
  assert.equal(soon('old', moonEclipse), '12/20（日）月全食：占星上象徵情緒與關係浮上檯面，適合整理、放下，不急著做決定。');
  const same = [
    item('eclipse', '日環食・12/20（日）', '占星上象徵新的開始與轉折，前後幾天不急著做重大決定，先觀察再行動。（台灣不一定看得到）'),
    item('retro', '火星逆行・12/20–2/1', '行動力下降、容易急躁起衝突。新計畫先規劃、少衝動，運動注意受傷。'),
    item('moon', '摩羯座新月・12/20（日）', '新月落在摩羯座：適合在新的方向上許願、訂目標、開始新計畫。'),
    item('birthday', '生日・12/20（日）', '生日前後是太陽回到你出生位置的時候（太陽回歸），很適合回顧這一年、規劃新的一年。'),
  ];
  for (const it of same) for (const life of ['young', 'old']) assert.equal(soon(life, it), soon(null, it), `${life} ${it.title}`);
  // 不知道生肖時不寫括號
  const noAnimal = todayStory({ ...base, daily: { level: '平' }, today, master: master('young', '出門'), items: [clash] }).paras.find((p) => p.k === '接下來').text;
  assert.equal(noAnimal, '12/20（日）沖生肖日：這天沖小寶的生肖，出遠門、新的安排能緩就緩。');
});

// 吉時表的 20 種用語（timing.js 的 TIME_LABEL）各換成什麼；null＝這個年紀不講
const ACTS = [
  ['談錢、求財', null, '處理錢的事'], ['開張、簽約', null, '簽約'], ['交易、買賣', null, '交易、買賣'],
  ['見重要的人（面試、客戶、主管）', '見老師、長輩', '見重要的人、拜訪親友'], ['報到、面試', '報到', null], ['出門、出差', '出門', '出門'],
  ['搬家', '搬家', '搬家'], ['入厝', '入厝', '入厝'], ['談感情、婚事', null, '辦喜事'], ['約會、提親', null, null],
  ['拜拜祈福', '拜拜祈福', '拜拜祈福'], ['還願', '還願', '還願'], ['祭拜', '祭拜', '祭拜'], ['裝修', null, '裝修'], ['動工', null, '動工'],
  ['整理臥室', '整理房間', '整理臥室'], ['求子', null, null], ['招募新人', null, null], ['進貨、盤點', null, null], ['處理糾紛', null, '處理糾紛'],
];

test('吉時表每一種用語，孩子、長輩各換成什麼（吉時表新增用語時這裡要補）', () => {
  const one = (life, label) => {
    const p = todayStory({ ...base, master: master(life, '出門'), hours: [H('09:00', '10:59', [label])] }).paras.find((x) => x.k === '吉時與方位');
    return p ? p.text : null;
  };
  for (const [label, young, old] of ACTS) {
    assert.equal(one('work', label), `09:00–10:59 宜${label}。`, label);
    assert.equal(one('young', label), young ? `09:00–10:59 宜${young}。` : null, `孩子 ${label}`);
    assert.equal(one('old', label), old ? `09:00–10:59 宜${old}。` : null, `長輩 ${label}`);
    if (young) assert.ok(KID_ACTS.has(young), young);
  }
  // 實際的吉時表只會出現上面這 20 種：掃 120 天的吉時表，碰到沒列的用語就紅（自己掃，不靠別的測試先填 INPUTS）
  const known = new Set(ACTS.map(([label]) => label));
  const seen = new Set();
  for (let i = 0; i < DAYS; i += 1) for (const x of hourGuide(dayAt(i))) for (const a of x.friendly) seen.add(a);
  for (const a of seen) assert.ok(known.has(a), `吉時表多了「${a}」，孩子、長輩要換成什麼還沒定`);
  assert.ok(seen.size >= 15, [...seen].join('、'));
});
