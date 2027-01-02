// 運勢的「今天」看孩子、長輩照年紀講（看孩子第十輪，2026-12-18）：「老師說今天」（today-story.js）和老師卡（today-master.js 的 dailyMaster）。
// 重現（生日都是虛構的）：看 6 歲的小寶，「老師說今天」寫「07:00–08:59 宜開張、簽約」「偏財普通，把力氣放在本業與正財上比較划算」
// 「談事情、見客戶往西北（喜神方）去」「這天沖你的生肖（屬鼠），重要決定與簽約能緩就緩」，老師卡寫「送件、開會、見長官排今天」
// 「下班運動半小時」「簽約、提案、告白能改期就改期」「和另一半、家人說話放軟」「對帳、談價格」「開車騎車放慢」；
// 看 81 歲的阿嬤也寫「送件、開會、見長官」「下班運動半小時」「本業與正財」「見客戶」「副業、投資機會」。
// 好壞、點數、時段、方位、化解的標題都不變，只改講法；上班年紀的人一字不差。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayStory } from '../js/core/today-story.js';
import { dailyMaster, areasOf } from '../js/core/today-master.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { hourGuide } from '../js/core/timing.js';
import { windfallDay } from '../js/core/windfall.js';
import { dayFactors, luckyItems } from '../js/core/daily.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { dayForLife } from '../js/core/timing-life.js';
import { warnTextOf } from '../js/core/lifeline-texts.js';
import { RELATION } from '../js/core/warning-texts.js';
import { GAP_DAY } from '../js/core/data-gap.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad } from './helpers/tot.js';

// 虛構的人（和其他測試同一組）：王小明 36 歲、阿傑 38 歲（沒填時間）照上班年紀；小寶 6 歲、小安 15 歲；小豆 3 歲（學齡前，2027-01-02 起另外一套講法）；媽媽 64 歲、阿嬤 81 歲
const PEOPLE = {
  王小明: { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男', self: true },
  阿傑: { date: { y: 1988, m: 3, d: 3 }, time: null, gender: '男' },
  小寶: { date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, gender: '男' },
  小安: { date: { y: 2011, m: 9, d: 9 }, time: { h: 8, mi: 0 }, gender: '女' },
  小豆: { date: { y: 2023, m: 8, d: 22 }, time: { h: 1, mi: 0 }, gender: '男' },
  媽媽: { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, gender: '女' },
  阿嬤: { date: { y: 1945, m: 2, d: 2 }, time: { h: 7, mi: 0 }, gender: '女' },
};
const KIDS = ['小寶', '小安'];
const TOTS = ['小豆'];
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
// 學齡前：沒有老師要見，也不用報到
const TOT_ACTS = new Set(['見長輩', '出門', '搬家', '入厝', '拜拜祈福', '還願', '祭拜', '整理孩子的房間']);

// 排盤、吉時、偏財、接下來的日子跟年紀無關，同一個人同一天算一次（整個檔從 19 秒降到幾秒）；老師卡和老師說今天每次重組
const INPUTS = new Map();
function inputsOf(who, today) {
  const key = `${who} ${today.y}-${today.m}-${today.d}`;
  if (!INPUTS.has(key)) {
    const p = PEOPLE[who];
    const input = { date: p.date, time: p.time, place: { lat: 25.04, lon: 121.5 }, tz: 'Asia/Taipei', fold: null };
    const bazi = buildBazi(input, { gender: p.gender, today });
    assert.ok(bazi.ok);
    const birth = p.date;
    const natal = buildNatal(input);
    const verdict = verdictOfDay(today, { bazi, natal });
    INPUTS.set(key, {
      birth, verdict,
      factors: dayFactors({ date: today, bazi }),
      hours: hourGuide(today, bazi),
      lucky: luckyItems({ date: today, bazi }),
      windfall: windfallDay(today, { bazi, natal, birth }),
    });
  }
  return INPUTS.get(key);
}
/**
 * 和運勢頁一樣組資料（js/views/day-panel.js）；withAge=false 是不照年紀講的對照組，只少了出生日。
 * 今天的日期兩邊都給：老師卡的每一點記著從哪天到哪天（js/core/span.js），沒給日期就沒有起訖，比出來的差別會是日期、不是講法
 */
function dayOf(who, today, { withAge = true } = {}) {
  const p = PEOPLE[who];
  const { birth, verdict, factors, lucky, ...raw } = inputsOf(who, today);
  const name = p.self ? '你' : who;
  const age = withAge ? birth : null;
  const { hours, windfall } = dayForLife({ hours: raw.hours, windfall: raw.windfall, birth: age, date: today });
  const master = dailyMaster({ ...verdict, factors }, { name, lucky, hours, today, ...(withAge ? { birth } : {}) });
  const story = todayStory({ factors, master, hours, windfall, lucky, name, noHour: !p.time });
  return { verdict, factors, hours: raw.hours, master, story };
}
/** 打開運勢不用按任何東西就看得到的字（老師說今天），加上老師卡看得到的字（斷語、結論、怎麼做、化解、加分） */
const visible = ({ master, story }) => [
  story.lead, ...story.paras.map((p) => p.text),
  master.verdict, ...master.points.flatMap((p) => [p.claim, p.so]),
  ...master.remedies.flatMap((r) => [r.title, ...r.steps]), ...master.boosts,
];
// 「11:00–12:59、17:00–18:59 宜談錢、求財；13:00–14:59 宜拜拜祈福。」：宜同一件事的時段寫在一起
const goodHours = (story) => ((story.paras.find((x) => x.k === '時機') || { text: '' }).text.split(/[；。]/)).filter((t) => / 宜/.test(t));
const hourActs = (story) => goodHours(story).map((t) => t.split(' 宜')[1]);
const hourSpans = (story) => goodHours(story).flatMap((t) => [...t.matchAll(/(\d\d:\d\d)–(\d\d:\d\d)/g)].map((m) => [m[1], m[2]]));

function scan(list, no, whyNo, life) {
  const seen = { shishen: new Set(), clash: 0, dayClash: 0, minor: new Set(), harmonyDay: 0, good: 0, hours: 0, sky: 0, avoid: 0 };
  for (const who of list) {
    for (let i = 0; i < DAYS; i += 1) {
      const today = dayAt(i);
      const day = dayOf(who, today);
      const at = `${who} ${today.m}/${today.d}`;
      assert.equal(day.master.life, life, at);
      for (const t of visible(day)) {
        assert.doesNotMatch(t, no, `${at}：${t}`);
        if (life === 'tot') assert.equal(totBad(t), null, `${at}：${t}`);
        assert.deepEqual(voiceProblems(t), [], `${at}：${t}`);
      }
      for (const t of day.story.paras.map((p) => p.text)) assert.deepEqual(jargonIn(t), [], `${at}：${t}`);
      for (const p of day.master.points) assert.doesNotMatch(p.because, whyNo, `${at}：${p.because}`);
      assert.deepEqual(lintMaster(day.master, { minPoints: 1 }), [], at);
      const f = day.factors;
      seen.shishen.add(f.shishen);
      if (f.clash.includes('生肖')) seen.clash += 1;
      if (f.clash.includes('日支')) seen.dayClash += 1;
      if (f.minor) seen.minor.add(`${f.minor.pillar === '日柱' ? '日支' : '生肖'}${f.minor.type}`);
      if (f.harmony.includes('日支')) seen.harmonyDay += 1;
      if (!f.black) seen.good += 1;
      if (f.avoid) seen.avoid += 1;
      if (hourActs(day.story).length) seen.hours += 1;
      if (day.master.points.some((p) => p.second)) seen.sky += 1;
    }
  }
  // 掃到的日子要真的碰到改過的每一種：十種十神、沖生肖、沖日支、刑害、日支相合、黃道日、忌神日、吉時、占星有話講的日子
  assert.equal(seen.shishen.size, 10, [...seen.shishen].join('、'));
  for (const k of ['clash', 'dayClash', 'harmonyDay', 'good', 'avoid', 'hours', 'sky']) assert.ok(seen[k] > 0, `沒有碰到 ${k}`);
  assert.ok(seen.minor.size >= 4, [...seen.minor].join('、'));
  return seen;
}

test(`看孩子：老師說今天和老師卡看得到的字沒有大人的處境；學齡前（小豆 3 歲）也沒有功課、考試、同學（小寶、小安、小豆，2026-12-18 起 ${DAYS} 天）`, () => {
  const seen = scan(KIDS, KID_NO, KID_WHY_NO, 'young');
  const tot = scan(TOTS, KID_NO, KID_WHY_NO, 'tot');
  for (const { minor } of [seen, tot]) {
    assert.ok(minor.has('日支相刑') || minor.has('生肖相刑'), [...minor].join('、'));
    assert.ok(minor.has('日支相害') || minor.has('生肖相害'), [...minor].join('、'));
  }
  for (const who of [...KIDS, ...TOTS]) {
    for (let i = 0; i < DAYS; i += 1) {
      const { story } = dayOf(who, dayAt(i));
      // 財運孩子不講；吉時只配孩子會做的事
      assert.ok(!story.paras.some((p) => p.k === '財運'), `${who} ${i}`);
      for (const a of hourActs(story)) assert.ok((TOTS.includes(who) ? TOT_ACTS : KID_ACTS).has(a), `${who} ${i}：${a}`);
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

test('判斷不變：孩子、長輩的等級、斷語、點數、好壞、化解標題、加分和不知道年紀時一樣', () => {
  for (const who of [...KIDS, ...TOTS, ...ELDERS]) {
    for (let i = 0; i < DAYS; i += 3) {
      const today = dayAt(i);
      const at = `${who} ${today.m}/${today.d}`;
      const a = dayOf(who, today);
      const b = dayOf(who, today, { withAge: false });
      assert.equal(b.master.life, 'work', at);
      assert.equal(a.master.badge, b.master.badge, at);
      // 學齡前的斷語只換後半（大人怎麼帶：「照平常的作息走，多陪著玩」），前半「小豆今天偏順／宜守／好壞都有」一樣
      if (TOTS.includes(who)) assert.ok(b.master.verdict.startsWith(a.master.verdict.split(/[，：]/)[0]), `${at}：${a.master.verdict}／${b.master.verdict}`);
      else assert.equal(a.master.verdict, b.master.verdict, at);
      assert.deepEqual(a.master.points.map((p) => p.tone), b.master.points.map((p) => p.tone), at);
      // 「為什麼」的前半（今天哪一天、碰到哪個位置）一樣，只換括號裡的說明
      assert.deepEqual(a.master.points.map((p) => p.because.split(/（|；這個點/)[0]), b.master.points.map((p) => p.because.split(/（|；這個點/)[0]), at);
      assert.deepEqual(a.master.remedies.map((r) => [r.title, r.steps.length]), b.master.remedies.map((r) => [r.title, r.steps.length]), at);
      assert.equal(a.master.boosts.length, b.master.boosts.length, at);
      // 占星挑的是同一條行運（今天月亮碰到哪個點），只換講法
      const sky = (m) => m.points.filter((p) => p.second).map((p) => p.because.split('，')[0]);
      assert.deepEqual(sky(a.master), sky(b.master), at);
      const SAME = ['時機', '其他'];
      // 照面向分的那幾段：小標照年紀（學業、人緣；辦事），放哪一段照年紀（孩子的正財講學業、劫財放要小心），好壞跟著老師卡那一點
      const areas = Object.values(a.master.areas).filter(Boolean);
      for (const p of a.story.paras.filter((x) => !SAME.includes(x.k))) {
        assert.ok(p.k === '要小心' || areas.includes(p.k), `${at}：${p.k}`);
        const from = a.master.points.filter((x) => p.text.includes(x.claim));
        if (p.tone === 'good') assert.ok(from.every((x) => x.tone !== 'bad'), `${at}：${p.text}`);
        if (p.k === '要小心') assert.ok(from.every((x) => x.tone === 'bad'), `${at}：${p.text}`);
      }
      // 老師卡的每一點（農民曆那一點除外）都有地方放：一段最多講兩點（八字、占星都有話講時各一點），多的才不講
      for (const [topic, k] of [['care', '要小心'], ...Object.entries(a.master.areas)]) {
        const list = a.master.points.filter((x) => x.topic === topic);
        if (!list.length) continue;
        assert.ok(k, `${at}：${list[0].claim} 沒有地方放`);
        const para = a.story.paras.find((x) => x.k === k);
        const sky = list.find((x) => x.second);
        const said = sky && list[0] !== sky ? [list[0], sky] : list.slice(0, 2);
        // 兩點接在一起時，開頭重複的字會省掉（「人緣好、有口福；宜約會」），比結論的後半
        for (const x of said) assert.ok(para && para.text.includes(x.claim.split('，').at(-1)), `${at}：${x.claim} 沒講到`);
      }
      const good = new Set(a.hours.filter((x) => x.good).map((x) => `${x.start}-${x.end}`));
      for (const [s, e] of hourSpans(a.story)) {
        // 相連的時段會併成一段（07:00–10:59），頭尾各自是好時段
        assert.ok([...good].some((g) => g.startsWith(`${s}-`)) && [...good].some((g) => g.endsWith(`-${e}`)), `${at}：${s}–${e}`);
      }
      // 沒有明顯好壞的面向照樣合成一行，孩子的只會是學業、人緣
      const calm = a.story.paras.find((p) => p.k === '其他');
      if (calm) assert.ok(calm.text.replace('沒有明顯的好壞，照平常過。', '').split('、').every((t) => areas.includes(t)), `${at}：${calm.text}`);
      // 長輩的偏財日講找朋友、不講錢：有講錢的重點、或偏財有好壞，才有財運那一段；孩子一律沒有
      const money = ELDERS.includes(who) && (a.master.points.some((x) => x.topic === 'money') || inputsOf(who, today).windfall.level !== '平穩');
      assert.equal(a.story.paras.some((p) => p.k === '財運'), money, at);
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
  // 上班年紀的原句
  const { master, story } = dayOf('王小明', { y: 2026, m: 12, d: 22 });
  // 這天要守一點：黃道吉日只叫人把早就說定的事排進來，不叫人推新的（宜守的日子推新的事，兩句話會打架）
  assert.equal(master.points.find((p) => p.claim === '黃道吉日（大家都一樣），宜辦事').so, '早就說定的事排今天，新的決定不急。');
  // 適合推事情的日子（順、不是凶日、沒沖生肖）照原句
  const at = Array.from({ length: DAYS }, (_, i) => dayAt(i)).find((d) => { const x = dayOf('王小明', d); return x.verdict.level === '順' && !x.factors.black && x.factors.favor && !x.factors.clash.length; });
  const push = dayOf('王小明', at);
  assert.match(push.story.lead, /^今天順，是出手的好日子：(想做的事放手做|該防的防好，其他放手做)。$/);
  assert.deepEqual(['今天做事順手、省力', '黃道吉日（大家都一樣），宜辦事'].map((c) => push.master.points.find((p) => p.claim === c).so), ['想推的事今天推，想談的事今天談。', '送件、簽約、拜訪排今天。']);
  assert.equal(master.points.find((p) => p.claim === '防情緒起伏、和親近的人拌嘴').so, '和另一半、家人說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。');
  assert.equal(story.paras.find((p) => p.k === '財運').text, '不適合賭運氣：大額投資、借貸、博弈都先緩一緩，錢放在穩的地方。');
  assert.match(story.paras.find((p) => p.k === '時機').text, /今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。$/);
  // 沒填出生時間的阿傑：下面多一行講少看了什麼，王小明沒有
  assert.deepEqual([story.gap, dayOf('阿傑', { y: 2026, m: 12, d: 22 }).story.gap], ['', GAP_DAY]);
});

test('小寶（6 歲）12/22 沖生肖日：老師說今天和老師卡全文', () => {
  const { master, story } = dayOf('小寶', { y: 2026, m: 12, d: 22 });
  assert.equal(story.lead, '小寶今天好壞都有：順的事照做，重要的決定隔一晚再定。');
  assert.deepEqual(story.paras.map((p) => [p.k, p.text]), [
    ['學業', '今天做事順手、省力；有人幫忙，學得快。想學的東西今天開口問。'],
    ['人緣', '人緣好、有口福。畫畫、唱歌、做手作排今天，想法說出來。'],
    ['要小心', '沖生肖，大事宜緩不宜急。出遠門、新的安排能改期就改期；改不了，挑今天的吉時 15:00–16:59、17:00–18:59 辦。'],
    ['時機', '15:00–16:59 宜見老師、長輩。11:00–12:59 沖小寶的生肖，重要的事避開。今天喜神在西北、財神在正東，出門、出遊往這兩邊去。'],
  ]);
  // 這天農民曆是黃道吉日，但沖小寶的生肖：老師卡不放「宜辦事」那一點（以前同一張卡寫「大事宜緩」又寫「宜辦事」）
  assert.deepEqual(master.points.map((p) => [p.claim, p.so]), [
    ['沖生肖，大事宜緩不宜急', '出遠門、新的安排能改期就改期；改不了，挑今天的吉時 15:00–16:59、17:00–18:59 辦。'],
    ['今天做事順手、省力', '功課、練習趁今天做完，做起來快。'],
    ['人緣好、有口福', '畫畫、唱歌、做手作排今天，想法說出來。'],
    ['有人幫忙，學得快', '想學的東西今天開口問。'],
  ]);
  assert.deepEqual(master.remedies[0].steps, ['出門前把東西再確認一次，上下學、過馬路多留意，大人多陪同。', '民俗做法：身上帶一個屬牛的小物（和屬鼠六合），取「合」來緩和「沖」。']);
  assert.deepEqual(master.boosts, ['今天喜神在西北、財神在正東：出門、出遊往這兩個方位去（民俗說法）。']);
});

test('阿嬤（81 歲）12/22：吉時講處理錢的事，財運講穩，方位講出門走走、拜訪親友', () => {
  const { master, story } = dayOf('阿嬤', { y: 2026, m: 12, d: 22 });
  const by = Object.fromEntries(story.paras.map((p) => [p.k, p.text]));
  assert.equal(by.時機, '今天是黃道吉日（大家都一樣）。11:00–12:59、15:00–18:59 宜處理錢的事。今天喜神在西北、財神在正東，出門走走、拜訪親友往這兩邊去。');
  assert.equal(by.財運, '有小確幸的機會，見好就收。');
  assert.equal(by.感情與人際, '逢合，談事、求人都順；和家人好說話。想談的家事今天談。');
  assert.equal(by.辦事, '今天做事順手、省力；想法多，宜研究、獨處。查資料、做規劃；想太多時先動手做一小步。');
  // 長輩做起來順的是手上的事，不是「想推的事」（上班年紀才講）
  assert.deepEqual(master.points.map((p) => p.so), ['要辦的事趁今天辦完，做起來快。', '查資料、做規劃；想太多時先動手做一小步。', '約朋友、請人幫忙，排今天。', '想談的家事今天談。', '辦手續、拜訪親友排今天。']);
});

/** 只看一個因素的一天（其他都空，占星沒有明顯的方向） */
const day = (level, f) => ({ level, flat: null, sides: [], factors: { ganzhi: '甲子', shishen: null, clash: [], harmony: [], favor: null, avoid: null, primary: null, minor: null, black: false, tianShen: null, animal: '鼠', zodiacIndex: 0, ...f } });
const KID = { birth: { y: 2020, m: 5, d: 5 }, today: { y: 2026, m: 12, d: 18 } };
const OLD = { birth: { y: 1945, m: 2, d: 2 }, today: { y: 2026, m: 12, d: 18 } };

test('刑、害：孩子的解讀和建議和人生時間軸孩子那幾年同一句；自刑、相破照原句；長輩照上班年紀', () => {
  for (const type of ['相刑', '相害']) {
    const w = warnTextOf({ trigger: { type }, pillar: '年柱', position: '年柱', explanation: '', advice: '' }, 'young');
    for (const pillar of ['年柱', '日柱']) {
      const [p] = dailyMaster(day('平', { ganzhi: '乙卯', minor: { type, pillar } }), KID).points;
      assert.ok(p.because.endsWith(w.explanation), p.because);
      assert.equal(p.so, w.advice);
      assert.doesNotMatch(`${p.claim}${p.because}${p.so}`, /文書|合約|簽約|另一半|小人/);
      const [o] = dailyMaster(day('平', { ganzhi: '乙卯', minor: { type, pillar } }), OLD).points;
      assert.equal(o.so, RELATION[type].advice);
    }
  }
  assert.equal(dailyMaster(day('平', { minor: { type: '相刑', pillar: '日柱' } }), KID).points[0].claim, '防口舌是非、和人起摩擦');
  assert.equal(dailyMaster(day('平', { minor: { type: '相刑', pillar: '日柱' } }), OLD).points[0].claim, '防口舌是非、文書卡關');
  for (const type of ['自刑', '相破']) {
    const [p] = dailyMaster(day('平', { minor: { type, pillar: '年柱' } }), KID).points;
    assert.equal(p.so, RELATION[type].advice);
  }
  // 日支：孩子講「自己的位置」，主情緒；長輩、上班照原句
  const kid = dailyMaster(day('平', { ganzhi: '丙寅', clash: ['日支'], minor: { type: '相害', pillar: '日柱' }, harmony: ['日支'] }), KID).points;
  assert.equal(kid[0].because, '今天丙寅日沖你的日支（八字裡代表自己的位置），主情緒起波動。');
  assert.equal(kid[0].so, '和家人、同學說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。');
  assert.match(kid[1].because, /^今天丙寅日和你的日支（自己的位置）相害。/);
  assert.match(kid[2].because, /^今天丙寅日和你的日支（自己的位置）相合/);
  assert.equal(kid[2].so, '約同學、請人幫忙，排今天。');
  const old = dailyMaster(day('平', { ganzhi: '丙寅', clash: ['日支'] }), OLD).points[0];
  assert.equal(old.because, '今天丙寅日沖你的日支（八字裡代表自己和另一半的位置），主感情、情緒起波動。');
});

test('十神：孩子、長輩換結論和怎麼做，好壞和是哪一種字不變；孩子的正官、財、劫財另外換「代表什麼」', () => {
  const SS = ['正印', '偏印', '正官', '七殺', '正財', '偏財', '食神', '傷官', '比肩', '劫財'];
  for (const shishen of SS) {
    const [w] = dailyMaster(day('平', { shishen })).points;
    for (const who of [KID, OLD]) {
      const [p] = dailyMaster(day('平', { shishen }), who).points;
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
  const kc = dailyMaster(day('守', { clash: ['生肖'] }), KID);
  assert.equal(kc.points[0].so, '出遠門、新的安排能改期就改期；改不了，挑吉時表標「吉」的時段辦。');
  assert.equal(kc.remedies[0].steps[0], '出門前把東西再確認一次，上下學、過馬路多留意，大人多陪同。');
  const oc = dailyMaster(day('守', { clash: ['生肖'] }), OLD);
  assert.equal(oc.points[0].so, '出遠門、辦大事能改期就改期；改不了，挑吉時表標「吉」的時段辦。');
  assert.equal(oc.remedies[0].steps[0], '出門前把行程再確認一次；走路、上下樓梯、開車騎車都放慢。');
  assert.equal(dailyMaster(day('守', { clash: ['生肖'] })).points[0].so, '簽約、提案、告白能改期就改期；改不了，挑吉時表標「吉」的時段辦。');
  // 只給出生日或只給今天：分不出年紀，照上班年紀講
  assert.equal(dailyMaster(day('平', {}), { birth: KID.birth }).life, 'work');
  assert.equal(dailyMaster(day('平', {}), { today: KID.today }).life, 'work');
});

const H = (start, end, friendly, good = true) => ({ start, end, good, friendly, clashMe: false, ji: [] });
const master = (life, dirUse) => ({ life, areas: areasOf(life), dirUse, verdict: '今天好壞都有。', points: [] });
// 凶日：時機那一段就沒有「今天是黃道吉日」開頭，單看吉時、方位怎麼講
const base = { factors: day('平', { black: true }).factors, name: '小寶' };

test('吉時：孩子跳過這個年紀不做的事、都不做就換下一個好時段；長輩換講法；上班年紀照原句', () => {
  const hours = [
    H('07:00', '08:59', ['談錢、求財', '開張、簽約', '出門、出差']),
    H('09:00', '10:59', ['談錢、求財', '交易、買賣']),
    H('11:00', '12:59', ['見重要的人（面試、客戶、主管）', '整理臥室']),
    H('13:00', '14:59', ['見重要的人（面試、客戶、主管）']),
    H('15:00', '16:59', ['約會、提親', '談感情、婚事', '求子']),
    H('17:00', '18:59', ['報到、面試']),
  ];
  const text = (life) => todayStory({ ...base, master: master(life, '出門'), hours }).paras.find((p) => p.k === '時機').text;
  // 上班年紀：前三個好時段，相連又同一件事的併成一段
  assert.equal(text('work'), '07:00–10:59 宜談錢、求財；11:00–12:59 宜見重要的人（面試、客戶、主管）。');
  // 不是凶日、沒沖生肖：開頭先講今天是黃道吉日
  assert.equal(todayStory({ ...base, factors: day('平', {}).factors, master: master('work', '出門'), hours }).paras.find((p) => p.k === '時機').text, `今天是黃道吉日（大家都一樣）。${text('work')}`);
  // 孩子：09:00 那段兩件都是大人的事，不挑，換下一個好時段；相連又同一件事的 11:00、13:00 併成一段
  assert.equal(text('young'), '07:00–08:59 宜出門；11:00–14:59 宜見老師、長輩。');
  assert.equal(text('old'), '07:00–10:59 宜處理錢的事；11:00–12:59 宜見重要的人、拜訪親友。');
  // 報到、面試：孩子講報到，長輩不講
  const duty = [H('17:00', '18:59', ['報到、面試'])];
  const of = (life) => todayStory({ ...base, master: master(life, '出門'), hours: duty }).paras.find((p) => p.k === '時機');
  assert.equal(of('young').text, '17:00–18:59 宜報到。');
  assert.equal(of('old'), undefined);
  // 長輩：15:00 那段換成辦喜事（約會、提親不講）
  const late = [H('15:00', '16:59', ['約會、提親', '談感情、婚事'])];
  assert.equal(todayStory({ ...base, master: master('old', '出門'), hours: late }).paras.find((p) => p.k === '時機').text, '15:00–16:59 宜辦喜事。');
  // 孩子的好時段全是大人的事、也沒有要避開的時段：這一段不講
  assert.equal(todayStory({ ...base, master: master('young', '出門'), hours: [H('09:00', '10:59', ['談錢、求財', '交易、買賣'])] }).paras.some((p) => p.k === '時機'), false);
});

test('財運：孩子不講；長輩換掉偏財旺的講法，小有偏財、保守為宜照原句；平穩就是沒有訊號，不講', () => {
  const W = { 偏財旺: '機會比較多的一天：可以留意獎金、副業、投資機會，但仍要量力而為。', 小有偏財: '有小確幸的機會，見好就收。', 平穩: '偏財普通，把力氣放在本業與正財上比較划算。', 保守為宜: '不適合賭運氣：大額投資、借貸、博弈都先緩一緩，錢放在穩的地方。' };
  const OLD_W = { ...W, 偏財旺: '機會比較多的一天，有小收穫就收下；錢的事照樣量力而為，不碰不熟的投資。' };
  for (const [level, advice] of Object.entries(W)) {
    const windfall = { level, advice, caiPosition: '正東' };
    const paras = (life) => todayStory({ ...base, master: master(life, '出門'), windfall }).paras;
    const of = (life) => paras(life).find((p) => p.k === '財運');
    assert.equal(of('young'), undefined);
    if (level === '平穩') {
      // 三個面向都沒有訊號：上面那一句已經講了，不再列一行「沒有明顯的好壞」
      assert.deepEqual([of('work'), of('old'), paras('work').length], [undefined, undefined, 1]);
      continue;
    }
    // 財神方位和喜神方位一起放在「時機」，財運這一段只講等級
    assert.equal(of('work').text, advice);
    assert.equal(of('old').text, OLD_W[level]);
    assert.equal(of('old').tone, of('work').tone);
    assert.equal(paras('work').find((p) => p.k === '其他').text, '工作、感情與人際沒有明顯的好壞，照平常過。');
  }
});

test('方位拿來做什麼跟老師卡的加分同一句；喜神、財神同一邊時只講一次', () => {
  const lucky = { xi: '西北', cai: '正東' };
  const kai = (m, l = lucky) => todayStory({ ...base, master: m, lucky: l }).paras.find((p) => p.k === '時機').text;
  assert.equal(kai(master('work', '談事情、見客戶')), '今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。');
  assert.equal(kai(master('work', '談事情、見客戶'), { xi: '正南', cai: '正南' }), '今天喜神、財神都在正南，談事情、見客戶往那邊去。');
  for (const who of [KID, OLD, {}]) {
    const m = dailyMaster(day('順', { favor: '木' }), { lucky, ...who });
    assert.equal(kai(m), `今天喜神在西北、財神在正東，${m.dirUse}往這兩邊去。`);
    assert.equal(m.boosts[0], `今天喜神在西北、財神在正東：${m.dirUse}往這兩個方位去（民俗說法）。`);
  }
});

test('占星碰到同一個點：孩子、長輩換講法，好壞和「今天哪顆星碰到哪個點」不變；有壓力的角度也一樣', () => {
  const POINTS = ['Sun', 'Moon', 'ASC', 'MC', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
  const NO_KID = /工作|主管|開車|簽約|約會|合作|客戶|面談|花錢|家事/;
  let differ = 0;
  for (const point of POINTS) {
    for (const [dir, angle, v] of [['good', 120, 2], ['bad', 90, -2]]) {
      const side = { system: '占星', role: 'main', dir, mixed: false, score: v, items: [{ body: 'Moon', point, angle, v }] };
      const of = (who) => dailyMaster({ ...day('平', {}), sides: [side] }, who).points.find((p) => p.second);
      const [work, kid, old] = [{}, KID, OLD].map(of);
      for (const p of [kid, old]) {
        assert.equal(p.tone, work.tone, `${point} ${dir}`);
        assert.equal(p.because.split('；')[0], work.because.split('；')[0], `${point} ${dir}`);
        for (const t of [p.claim, p.so]) assert.deepEqual(voiceProblems(t), [], t);
      }
      assert.doesNotMatch(`${kid.claim}${kid.so}${kid.because}`, NO_KID, `${point} ${dir}`);
      assert.doesNotMatch(`${old.claim}${old.so}`, /上班|主管|客戶|約會/, `${point} ${dir}`);
      if (kid.claim + kid.so !== work.claim + work.so) differ += 1;
    }
  }
  assert.ok(differ >= 14, `孩子換過講法的太少（${differ}）`);
  // 好壞都有的日子，順的、要小心的各講一條；沒有明顯方向的日子不挑一條小的出來講
  const items = [{ body: 'Moon', point: 'ASC', angle: 90, v: -2 }, { body: 'Venus', point: 'Sun', angle: 60, v: 1 }];
  const sky = (level, f, o) => dailyMaster({ ...day(level, f), sides: [{ system: '占星', role: 'main', score: 1, ...o }] }, KID).points.filter((p) => p.second);
  assert.deepEqual(sky('平', {}, { dir: 'flat', mixed: true, items }).map((p) => [p.tone, p.claim]), [['good', '有自信，敢表現'], ['bad', '防被誤會，話要講清楚']]);
  assert.deepEqual(sky('平', {}, { dir: 'flat', mixed: false, items: items.slice(1) }), []);
  // 適合推新的事（順、偏順，又不是凶日、沒沖生肖）才叫人排新的；其他日子只把早就排定的做完
  const so = (level, f) => sky(level, f, { dir: 'good', mixed: false, items: items.slice(1) })[0].so;
  assert.deepEqual([so('順', {}), so('偏順', {})], ['上台、比賽、表演排今天。', '上台、比賽、表演排今天。']);
  assert.deepEqual([so('順', { black: true }), so('順', { clash: ['生肖'] }), so('平', {})], Array(3).fill('早就排定的上台、比賽照走。'));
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
    const p = todayStory({ ...base, master: master(life, '出門'), hours: [H('09:00', '10:59', [label])] }).paras.find((x) => x.k === '時機');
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
