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
import { dailyMaster, periodMaster, periodHead } from '../js/core/master-texts.js';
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

test('一段話講完今天：總結＋順的地方、要小心、幾點做什麼、今年提醒、財運、開運、接下來（2026-12-13 小明）', () => {
  const { story, master } = storyOf('ming', { y: 2026, m: 12, d: 13 });
  assert.equal(story.lead, master.verdict);
  assert.equal(story.lead, '今天小吉，照計畫走就順：大事穩穩推，不貪快。');
  assert.deepEqual(story.paras.map((p) => p.k), ['順的地方', '要小心', '幾點做什麼', '今年提醒', '財運', '開運', '接下來', '和時運不同']);
  const by = Object.fromEntries(story.paras.map((p) => [p.k, p]));
  // 老師卡的好結論和提醒分兩段，各接第一個做法
  assert.equal(by.順的地方.text, '貴人到，宜請教、進修；黃道吉日，宜辦事。卡住的事今天開口問前輩或老師；上課、讀書排今天。');
  assert.equal(by.要小心.text, '今天做事費力、易累；防計畫被小事打亂。重要的事排在精神最好的時段，做完再檢查一次。');
  assert.equal(by.要小心.tone, 'bad');
  assert.equal(by.幾點做什麼.text, '11:00–12:59 宜談錢、求財；13:00–14:59 宜拜拜祈福；17:00–18:59 宜談錢、求財。');
  // 今年：太歲先講，再講兩個生活領域和第一個的做法；神煞名稱（災煞、天剋地沖）不出現
  assert.match(by.今年提醒.text, /^今年犯太歲（值太歲、刑太歲），最要注意意外與出門安全，其次是身體健康：開車、騎車放慢/);
  assert.equal(by.財運.text, '偏財普通，把力氣放在本業與正財上比較划算。財神在正東。');
  assert.equal(by.開運.text, '幸運色紅色、紫色，幸運數字 2、7，談事情、見客戶往西南（喜神方）去。');
  assert.equal(by.接下來.text, '12/16（三）沖生肖日：這天沖你的生肖（屬馬），重要決定與簽約能緩就緩。');
  // 這天時運（只看獅子座）說「運勢旺：該衝就衝」，今日加上八字是小吉：說一聲以哪個為準（12/15 使用者問的就是這一天）
  assert.equal(by.和時運不同.text, '時運只看獅子座，今天「運勢旺」，同星座的人都一樣；這裡加上你的八字、生命靈數和今天的農民曆，講的是你自己，以這裡為準。');
  assert.ok(storyText(story).startsWith('今天小吉，照計畫走就順：大事穩穩推，不貪快。順的地方：貴人到'));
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
  assert.match(mom.text, /這裡加上媽媽的八字、生命靈數和今天的農民曆，講的是媽媽自己/);
  const { daily } = storyOf('ming', { y: 2026, m: 12, d: 13 });
  assert.ok(!todayStory({ daily }).paras.some((p) => p.k === '和時運不同'));
});

test('今日和時運的等級門檻一致（75／60／45）：只看星座、沒有八字加減時，兩邊講同一級', () => {
  const L = ['大吉', '小吉', '平', '宜守'];
  const H = ['運勢旺', '穩中有進', '運勢平平', '宜守不宜攻'];
  for (let s = 0; s <= 100; s += 1) assert.equal(L.indexOf(levelOf(s).level), H.indexOf(periodHead(s)), `${s} 分`);
});

test('幾點做什麼：相連又宜同一件事的時段併成一段；諸事不宜的吉時不推薦，和沖生肖分開講', () => {
  const { story, hours } = storyOf('ming', { y: 2026, m: 12, d: 16 });
  const t = story.paras.find((p) => p.k === '幾點做什麼').text;
  assert.equal(t, '15:00–18:59 宜談錢、求財。11:00–12:59 諸事不宜，重要的事避開。');
  const noon = hours.find((x) => x.start === '11:00');
  assert.equal(noon.luck, '吉', '11:00 是黃道吉時，但時辰宜忌寫諸事不宜');
  // 老師卡的做法也不能叫人挑 11:00–12:59（以前老師卡和吉時表在這裡打架）
  assert.ok(!story.paras.find((p) => p.k === '要小心').text.includes('11:00–12:59'));
  // 沖生肖的時段：寫「沖你的生肖」
  const t2 = storyOf('mei', { y: 2027, m: 3, d: 20 }).story.paras.find((p) => p.k === '幾點做什麼').text;
  assert.match(t2, /11:00–12:59 沖你的生肖，重要的事避開。$/);
});

test('看家人：沖的是「媽媽的生肖」，斷語開頭是名字', () => {
  const { story } = storyOf('mei', { y: 2027, m: 3, d: 20 }, { name: '媽媽' });
  assert.match(story.lead, /^媽媽今天/);
  assert.match(story.paras.find((p) => p.k === '幾點做什麼').text, /沖媽媽的生肖/);
});

test('沒有生日（只有星座）：總結用今日指數的建議，沒有老師的好壞兩段、沒有幸運色和今年提醒', () => {
  const { story, daily } = storyOf('ming', { y: 2026, m: 12, d: 13 }, { withBirth: false });
  assert.equal(story.lead, daily.advice);
  const keys = story.paras.map((p) => p.k);
  for (const k of ['順的地方', '要小心', '今年提醒']) assert.ok(!keys.includes(k), k);
  assert.ok(!story.paras.find((p) => p.k === '開運').text.includes('幸運色'));
});

test('接下來：兩週內最近的「要注意」優先、再找好日子；今天的事不算（逆行中除外）；流月沖生肖用白話，不寫干支十神', () => {
  const day = { y: 2026, m: 12, d: 13 };
  const base = { daily: { level: '平', advice: '平平。' }, today: day };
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
