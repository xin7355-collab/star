// 今日「老師說」（js/core/today-story.js）：把今天的各項結論合成一段白話。離線可跑。
// 2026-12-13 使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」「平時我要的是老師說的結果」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayStory, storyText } from '../js/core/today-story.js';
import { buildBazi, liunian, liChunYear } from '../js/core/bazi.js';
import { hourGuide, upcoming } from '../js/core/timing.js';
import { windfallDay } from '../js/core/windfall.js';
import { dailyIndex, luckyItems, levelOf } from '../js/core/daily.js';
import { almanac } from '../js/core/calendar.js';
import { periodMaster } from '../js/core/master-texts.js';
import { dailyMaster, dayVerdict, periodHead } from '../js/core/today-master.js';
import { computeFortune } from '../js/core/fortune.js';
import { SIGNS } from '../js/core/zodiac.js';
import { yearWarnings } from '../js/core/warnings.js';
import { focusAreas, taisuiOf } from '../js/core/warning-focus.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { todayScript, speakable } from '../js/core/speech.js';

// 虛構的人（和其他測試同一組範例）
const PEOPLE = {
  ming: { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, sign: 4, gender: '男' },
  mei: { date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, sign: 9, gender: '女' },
  tong: { date: { y: 1958, m: 3, d: 9 }, time: null, sign: 11, gender: '男' },
};

/** 和今日頁一樣組資料（js/views/today.js） */
function storyOf(who, today, { name = '你', withBirth = true } = {}) {
  const p = PEOPLE[who];
  const b = withBirth ? buildBazi({ date: p.date, time: p.time, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: p.gender, today }) : null;
  const bazi = b && b.ok ? b : null;
  const birth = withBirth ? p.date : null;
  const daily = dailyIndex({ date: today, bazi, signIndex: p.sign, birth });
  const hours = hourGuide(today, bazi);
  const lucky = luckyItems({ date: today, bazi });
  let year = null;
  if (bazi) {
    const [ln] = liunian(bazi, [liChunYear(today)]);
    const ws = yearWarnings(bazi, ln);
    year = { areas: focusAreas(ws), taisui: taisuiOf(ws) };
  }
  const master = bazi ? dailyMaster(daily, { name, lucky, hours, dayGz: almanac(today).ganzhi.day }) : null;
  return {
    hours, daily, master,
    story: todayStory({ daily, sign: SIGNS[p.sign].name, master, hours, windfall: windfallDay(today, { bazi, signIndex: p.sign, birth }), lucky, year, items: upcoming({ from: today, days: 30, bazi, birth, signIndex: p.sign }), today, name }),
  };
}
const texts = (s) => [s.lead, ...s.paras.map((p) => p.text)];

test('一段話講完今天：總結＋工作、財運、感情與人際（沒有可講的不放）、要小心、吉時與方位、今年提醒、開運、接下來（2026-12-13 小明）', () => {
  const { story, master } = storyOf('ming', { y: 2026, m: 12, d: 13 });
  assert.equal(story.lead, master.verdict);
  // 這天做事費力：小吉也不叫人推大事（以前同一張卡寫「大事穩穩推」又寫「今天做事費力、易累」）
  assert.equal(story.lead, '今天小吉，照計畫走就順：一件一件來，不排滿。');
  assert.deepEqual(story.paras.map((p) => p.k), ['工作', '財運', '要小心', '吉時與方位', '今年提醒', '開運', '接下來', '和時運不同']);
  const by = Object.fromEntries(story.paras.map((p) => [p.k, p]));
  // 老師卡的重點照面向分段，各接一個做法；農民曆的吉日是大家都一樣的，放在「吉時與方位」開頭，不混進個人的運
  assert.equal(by.工作.text, '貴人到，宜請教、進修。卡住的事今天開口問前輩或老師；上課、讀書排今天。');
  assert.equal(by.要小心.text, '今天做事費力、易累；防計畫被小事打亂。重要的事排在精神最好的時段，做完再檢查一次。');
  assert.equal(by.要小心.tone, 'bad');
  assert.equal(by.吉時與方位.text, '今天是黃道吉日（大家都一樣）。11:00–12:59、17:00–18:59 宜談錢、求財；13:00–14:59 宜拜拜祈福。今天喜神在西南、財神在正東，談事情、見客戶往這兩邊去。');
  // 今年：太歲先講，再講兩個生活領域和第一個的做法；神煞名稱（災煞、天剋地沖）不出現
  assert.match(by.今年提醒.text, /^今年犯太歲（值太歲、刑太歲），最要注意意外與出門安全，其次是身體健康：開車、騎車放慢/);
  assert.equal(by.財運.text, '偏財普通，把力氣放在本業與正財上比較划算。');
  assert.equal(by.開運.text, '幸運色紅色、紫色，幸運數字 2、7。');
  assert.equal(by.接下來.text, '12/16（三）沖生肖日：這天沖你的生肖（屬馬），重要決定與簽約能緩就緩。');
  // 這天時運（只看獅子座）說「運勢旺：該衝就衝」，今日加上八字是小吉：說一聲以哪個為準（12/15 使用者問的就是這一天）
  assert.equal(by.和時運不同.text, '時運只看獅子座，今天「運勢旺」，同星座的人都一樣；這裡加上你的八字、生命靈數，以這裡為準。');
  assert.ok(storyText(story).startsWith('今天小吉，照計畫走就順：一件一件來，不排滿。工作：貴人到'));
});

test('和時運不同：只看星座和加上八字是同一級就不講；不同級才講，引的就是時運那天的斷語（2026-12-15）', () => {
  let shown = 0;
  let hidden = 0;
  for (const who of Object.keys(PEOPLE)) {
    for (let i = 0; i < 40; i += 1) {
      const t = new Date(Date.UTC(2026, 11, 1 + i * 2));
      const day = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
      const { story, daily } = storyOf(who, day);
      const para = story.paras.find((p) => p.k === '和時運不同');
      // 時運的「今日」就是今日的星座底（同一天、同一個星座）
      const f = computeFortune(PEOPLE[who].sign, 'today', day);
      assert.equal(f.scores.overall, daily.signScore, `${who} ${day.m}/${day.d}`);
      if (levelOf(daily.signScore).level === daily.level) {
        assert.equal(para, undefined, `${who} ${day.m}/${day.d} 同一級不講`);
        hidden += 1;
      } else {
        const quoted = para.text.match(/今天「(.+?)」/)[1];
        assert.ok(periodMaster(f, { label: '今日' }).verdict.startsWith(`今日${quoted}：`), `${who} ${day.m}/${day.d}：時運不是說「${quoted}」`);
        assert.ok(para.text.startsWith(`時運只看${SIGNS[PEOPLE[who].sign].name}，`), para.text);
        shown += 1;
      }
    }
  }
  assert.ok(shown > 0 && hidden > 0, `講 ${shown} 天、不講 ${hidden} 天`);
  // 看家人：寫名字；沒給星座名（舊的呼叫方式）不講
  const mom = storyOf('ming', { y: 2026, m: 12, d: 13 }, { name: '媽媽' }).story.paras.find((p) => p.k === '和時運不同');
  assert.match(mom.text, /這裡加上媽媽的八字、生命靈數，以這裡為準。$/);
  const { daily } = storyOf('ming', { y: 2026, m: 12, d: 13 });
  assert.ok(!todayStory({ daily }).paras.some((p) => p.k === '和時運不同'));
});

test('今日和時運的等級門檻一致（75／60／45）：只看星座、沒有八字加減時，兩邊講同一級', () => {
  const L = ['大吉', '小吉', '平', '宜守'];
  const H = ['運勢旺', '穩中有進', '運勢平平', '宜守不宜攻'];
  for (let s = 0; s <= 100; s += 1) assert.equal(L.indexOf(levelOf(s).level), H.indexOf(periodHead(s)), `${s} 分`);
});

test('吉時：相連又宜同一件事的時段併成一段；諸事不宜的吉時不推薦，和沖生肖分開講', () => {
  const { story, hours } = storyOf('ming', { y: 2026, m: 12, d: 16 });
  const t = story.paras.find((p) => p.k === '吉時與方位').text;
  assert.equal(t, '15:00–18:59 宜談錢、求財。11:00–12:59 諸事不宜，重要的事避開。今天喜神、財神都在東北，談事情、見客戶往那邊去。');
  const noon = hours.find((x) => x.start === '11:00');
  assert.equal(noon.luck, '吉', '11:00 是黃道吉時，但時辰宜忌寫諸事不宜');
  // 老師卡的做法也不能叫人挑 11:00–12:59（以前老師卡和吉時表在這裡打架）
  assert.ok(!story.paras.find((p) => p.k === '要小心').text.includes('11:00–12:59'));
  // 沖生肖的時段：寫「沖你的生肖」
  const t2 = storyOf('mei', { y: 2027, m: 3, d: 20 }).story.paras.find((p) => p.k === '吉時與方位').text;
  assert.match(t2, /11:00–12:59 沖你的生肖，重要的事避開。今天喜神/);
});

test('看家人：沖的是「媽媽的生肖」，斷語開頭是名字', () => {
  const { story } = storyOf('mei', { y: 2027, m: 3, d: 20 }, { name: '媽媽' });
  assert.match(story.lead, /^媽媽今天/);
  assert.match(story.paras.find((p) => p.k === '吉時與方位').text, /沖媽媽的生肖/);
});

test('沒有生日（只有星座）：總結照等級講，沒有工作、感情兩段和今年提醒、幸運色；農民曆凶日照樣提醒、總結不說諸事大吉', () => {
  const { story, daily } = storyOf('ming', { y: 2026, m: 12, d: 13 }, { withBirth: false });
  assert.equal(daily.level, '大吉');
  assert.equal(story.lead, '今天諸事大吉：天時人和都到位，是出手的好日子。');
  assert.equal(story.lead, dayVerdict(daily));
  assert.deepEqual(story.paras.map((p) => p.k), ['財運', '吉時與方位']);
  // 隔天農民曆是凶日：分數一樣大吉，但不叫人出手；凶日寫明大家都一樣
  const bad = storyOf('ming', { y: 2026, m: 12, d: 14 }, { withBirth: false });
  assert.equal(bad.daily.level, '大吉');
  assert.equal(bad.story.lead, '今天運很旺，但不是辦大事的日子：小事放手做。');
  assert.equal(bad.story.paras.find((p) => p.k === '要小心').text, '農民曆今天是凶日（大家都一樣），大事挑吉時再辦。');
});

/** 每一天的「老師說」裡，兩句話不能互相拆台（改以前 4,320 天有 61% 至少中一條；四個條件和量測腳本一樣） */
function clashes({ story, daily }) {
  const by = Object.fromEntries(story.paras.map((p) => [p.k, p.text]));
  const area = ['工作', '辦事', '學業', '財運', '感情與人際', '人緣'].map((k) => by[k] || '').join('');
  const care = by.要小心 || '';
  const all = `${story.lead}${area}`;
  return [
    /出手的好日子|大事穩穩推|諸事大吉/.test(story.lead) && /大事宜緩|凶日/.test(care) ? '叫人辦大事，又說大事宜緩或今天是凶日' : '',
    /天時人和|大事穩穩推|事情會自己順/.test(story.lead) && /做事費力/.test(care) ? '說事情順，又說做事費力' : '',
    /力氣容易用錯地方/.test(story.lead) && /做事順手、省力/.test(area) ? '說力氣用錯地方，又說做事省力' : '',
    /宜守|守好例行/.test(story.lead) && /想推的事今天推|簽約、拜訪排今天/.test(all) ? '叫人守，又叫人推新的事' : '',
    daily.factors.black && !/凶日/.test(care) ? '農民曆凶日，第一層沒有講' : '',
    daily.factors.black && /黃道吉日/.test(by.吉時與方位 || '') ? '同一天又凶日又吉日' : '',
    daily.factors.clash.includes('生肖') && /黃道吉日/.test(by.吉時與方位 || '') ? '沖生肖那天說是辦事的好日子' : '',
  ].filter(Boolean);
}

test('同一張卡不自己打架：結論、三個面向、要小心講的是同一天（三個人一整年，每一天）；農民曆凶日加上個人大吉，不說「諸事大吉」', () => {
  const seen = { 大吉凶日: 0, 大吉費力: 0, 宜守省力: 0, 小吉沖生肖: 0, 大吉沖生肖: 0, 吉日: 0 };
  for (const [who, p] of Object.entries(PEOPLE)) {
    // 命盤一個人排一次（排盤和哪一天無關），只組跟這幾段有關的資料：一整年每一天都看得到，不會剛好跳過
    const bazi = buildBazi({ date: p.date, time: p.time, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender: p.gender, today: { y: 2026, m: 12, d: 1 } });
    for (let i = 0; i < 365; i += 1) {
      const t = new Date(Date.UTC(2026, 11, 1 + i));
      const day = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
      const daily = dailyIndex({ date: day, bazi, signIndex: p.sign, birth: p.date });
      const hours = hourGuide(day, bazi);
      const master = dailyMaster(daily, { hours, birth: p.date, today: day });
      const story = todayStory({ daily, master, hours, windfall: windfallDay(day, { bazi, signIndex: p.sign, birth: p.date }), today: day });
      assert.deepEqual(clashes({ story, daily }), [], `${who} ${day.y}/${day.m}/${day.d}：${story.lead}／${story.paras.map((x) => `${x.k}：${x.text}`).join('')}`);
      const f = daily.factors;
      if (daily.level === '大吉' && f.black) { seen.大吉凶日 += 1; assert.doesNotMatch(story.lead, /諸事大吉|出手/); }
      if (daily.level === '大吉' && f.avoid) seen.大吉費力 += 1;
      if (daily.level === '宜守' && f.favor) seen.宜守省力 += 1;
      if (daily.level === '小吉' && f.clash.includes('生肖')) seen.小吉沖生肖 += 1;
      if (daily.level === '大吉' && f.clash.includes('生肖')) seen.大吉沖生肖 += 1;
      if (/黃道吉日/.test(storyText(story))) seen.吉日 += 1;
    }
  }
  // 真的碰到會打架的那幾種日子，不是因為沒碰到才過
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 0, `沒有碰到「${k}」`);
});

test('吉時與方位：喜神、財神同一個方位只講一次；講明是「今天」的方位，年煞的提醒不放這裡（六、七成的日子都碰到，放在幸運小物卡）', () => {
  const daily = { level: '平', factors: { clash: [] } };
  const text = (lucky) => todayStory({ daily, lucky }).paras.find((p) => p.k === '吉時與方位').text;
  assert.equal(text({ xi: '正南', cai: '正南' }), '今天喜神、財神都在正南，談事情、見客戶往那邊去。');
  assert.equal(text({ xi: '西北', cai: '正東' }), '今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。');
});

test('接下來：兩週內最近的「要注意」優先、再找好日子；今天的事不算（逆行中除外）；流月沖生肖用白話，不寫干支十神', () => {
  const day = { y: 2026, m: 12, d: 13 };
  const base = { daily: { level: '平' }, today: day };
  const item = (o) => ({ level: 'info', kind: 'moon', title: '某某・12/20（日）', text: '說明。', date: { y: 2026, m: 12, d: 20 }, ...o });
  const next = (items) => (todayStory({ ...base, items }).paras.find((p) => p.k === '接下來') || {}).text;
  assert.equal(next([item({ level: 'good', title: '摩羯座新月・12/20（日）', text: '許願。' }), item({ level: 'warn', title: '沖生肖日・12/25（五）', text: '能緩就緩。', date: { y: 2026, m: 12, d: 25 } })]), '12/25（五）沖生肖日：能緩就緩。');
  assert.equal(next([item({ level: 'good', title: '生日・12/20（日）', text: '回顧這一年。' })]), '12/20（日）生日：回顧這一年。');
  assert.equal(next([item({ level: 'warn', title: '沖生肖日・12/13（日）', date: day })]), undefined, '今天的沖在「要小心」講過');
  assert.equal(next([item({ level: 'warn', title: '沖生肖日・12/30（三）', date: { y: 2026, m: 12, d: 30 } })]), undefined, '超過兩週不提');
  assert.equal(next([item({ level: 'warn', kind: 'retro', title: '水星逆行中・12/1–12/20', text: '多檢查。', date: day, end: { y: 2026, m: 12, d: 20 } })]), '12/1–12/20 水星逆行中：多檢查。');
  const month = next([item({ level: 'warn', kind: 'month', title: '小寒換流月・1/5（二）', text: '進入辛丑月。對你是「正印」月。', date: { y: 2026, m: 12, d: 26 } })]);
  assert.equal(month, '1/5（二）小寒換月：這個月沖你的生肖，變動多，凡事多留彈性。');
  assert.deepEqual(jargonIn(month), []);
});

test('三個人 × 60 天：每一句都是老師口吻、看得到的字不用術語、沒有壞掉的字，總長控制在一屏半', () => {
  let n = 0;
  for (const who of Object.keys(PEOPLE)) {
    for (let i = 0; i < 60; i += 1) {
      const t = new Date(Date.UTC(2026, 11, 1 + i * 3));
      const day = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
      const { story } = storyOf(who, day);
      const all = texts(story);
      for (const x of all) {
        assert.deepEqual(voiceProblems(x), [], `${who} ${day.m}/${day.d}：${x}`);
        assert.deepEqual(jargonIn(x), [], `${who} ${day.m}/${day.d}：${x}`);
        assert.ok(!/undefined|null|NaN|\[object|：。|（）/.test(x), x);
      }
      for (const p of story.paras) assert.ok(p.text.length <= 150, `${who} ${day.m}/${day.d} ${p.k} ${p.text.length} 字：${p.text}`);
      assert.ok(all.join('').length <= 560, `${who} ${day.m}/${day.d} 共 ${all.join('').length} 字`);
      n += 1;
    }
  }
  assert.equal(n, 180);
});

test('朗讀唸的就是畫面上那段：總結和每一段的小標、內容都唸到，一句不超過 100 字', () => {
  for (const [who, name] of [['ming', '你'], ['mei', '媽媽'], ['tong', '你']]) {
    const { story, daily } = storyOf(who, { y: 2026, m: 12, d: 16 }, { name });
    const parts = todayScript({ title: '早安', dateLine: '12/16（三）・農曆十月廿八', score: daily.score, level: daily.level, story: storyText(story) });
    const all = parts.join('');
    assert.ok(all.includes(speakable(story.lead)), `${who} 總結沒唸到`);
    for (const p of story.paras) assert.ok(all.includes(speakable(`${p.k}：${p.text}`)), `${who} ${p.k} 沒唸到`);
    for (const p of parts) assert.ok(p.length <= 100, `${who}：${p}`);
  }
});
