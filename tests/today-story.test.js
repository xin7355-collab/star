// 運勢「今天」的「老師說今天」（js/core/today-story.js）：把一天的各項結論合成一段白話。離線可跑。
// 2026-12-13 使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」「平時我要的是老師說的結果」。
// 2026-12-22 使用者：「今日、時運是不是有點雷同，是否可以合併」「我需要的是準確」：等級改看八字流日＋占星行運（verdict.js），
// 沒有訊號的面向寫「沒有明顯的好壞」，不硬挑一句；以前「和時運不同」「今年提醒」「開運」「接下來」四段跟著合併拿掉
// （今年的在「今年」那一格、幸運色在推算過程、接下來的日子在「挑日子」）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayStory, forOtherDay, pointsText, toneOfPoints, calmLine } from '../js/core/today-story.js';
import { hourGuide } from '../js/core/timing.js';
import { windfallDay } from '../js/core/windfall.js';
import { dayFactors, luckyItems } from '../js/core/daily.js';
import { dailyMaster } from '../js/core/today-master.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { whyOf } from '../js/core/levels.js';
import { dayForLife } from '../js/core/timing-life.js';
import { addDays, isoDate } from '../js/core/date.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { termsIn } from '../js/core/glossary.js';
import { storyText, verdictScript, speakable } from '../js/core/speech.js';
import { PEOPLE, chartsOf, crowd } from './helpers/people.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const ALL = { ming: PEOPLE.王小明, mei: PEOPLE.林小美, jie: PEOPLE.阿傑 };
const CHARTS = Object.fromEntries(Object.entries(ALL).map(([k, p]) => [k, chartsOf(p, TODAY)]));
const day = (m, d, y = 2026) => ({ y, m, d });

/** 和運勢頁一樣組資料（js/views/day-panel.js） */
function storyOf(who, date, { name = '你', p = ALL[who], charts = CHARTS[who] } = {}) {
  const { bazi, natal } = charts;
  const birth = p.date;
  const verdict = verdictOfDay(date, { bazi, natal });
  const factors = dayFactors({ date, bazi });
  const lucky = luckyItems({ date, bazi });
  const raw = hourGuide(date, bazi);
  const { hours, windfall } = dayForLife({ hours: raw, windfall: windfallDay(date, { bazi, natal, birth }), birth, date });
  const master = dailyMaster({ ...verdict, factors }, { name, lucky, hours, birth, today: date });
  return { verdict, factors, hours, windfall, lucky, master, story: todayStory({ factors, master, hours, windfall, lucky, name, noHour: !p.time }) };
}
const texts = (s) => [s.lead, ...s.paras.map((p) => p.text)];

test('一段話講完今天：總結＋工作、財運、感情與人際、要小心、時機（2026-12-22 小明）', () => {
  const { story, master, verdict } = storyOf('ming', TODAY);
  assert.deepEqual([verdict.level, whyOf(verdict)], ['偏守', '八字看要守，占星好壞參半']);
  assert.equal(story.lead, master.verdict);
  assert.equal(story.lead, '今天要守一點：手上的事先顧好，新的事緩一緩。');
  assert.deepEqual(story.paras.map((p) => p.k), ['工作', '財運', '感情與人際', '要小心', '時機']);
  const by = Object.fromEntries(story.paras.map((p) => [p.k, p]));
  // 老師卡的重點照面向分段，各接一個做法；農民曆的吉日是大家都一樣的，放在「時機」開頭，不混進個人的運
  assert.equal(by.工作.text, '想法多，宜研究、獨處。查資料、做規劃；想太多時先動手做一小步。');
  assert.equal(by.財運.text, '不適合賭運氣：大額投資、借貸、博弈都先緩一緩，錢放在穩的地方。');
  // 八字（沖日支）和占星各講一條，一好一壞用「但」接；八字講情緒起伏，占星就不講「和家人好說話」
  assert.equal(by.感情與人際.text, '人緣好，宜約會、聚會，但防情緒起伏、和親近的人拌嘴。和另一半、家人說話放軟，不翻舊帳；心浮氣躁先停十秒再回話。');
  assert.equal(by.要小心.text, '今天做事費力、易累；防被誤會，話要講清楚。重要的事排在精神最好的時段，做完再檢查一次。');
  assert.deepEqual([by.要小心.tone, by.感情與人際.tone, by.財運.tone], ['bad', 'info', 'bad']);
  assert.equal(by.時機.text, '今天是黃道吉日（大家都一樣）。11:00–12:59、15:00–18:59 宜談錢、求財。今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。');
  assert.ok(storyText(story).startsWith('今天要守一點：手上的事先顧好，新的事緩一緩。工作：想法多'));
});

test('第一句和等級講同一件事：五個等級、平的兩種各有自己的講法；三個人一整年每一天都對得上', () => {
  const HEAD = { 順: /^今天順[，：]/, 偏順: /^今天偏順，/, 偏守: /^今天要守一點：/, 守: /^今天宜守不宜攻：/ };
  const seen = {};
  for (const who of Object.keys(ALL)) {
    for (let i = 0; i < 365; i += 1) {
      const date = addDays(TODAY, i);
      const { verdict, story } = storyOf(who, date);
      const want = verdict.level === '平' ? (verdict.flat === 'calm' ? /^今天沒有明顯的好壞：照平常過/ : /^今天好壞都有：順的事照做/) : HEAD[verdict.level];
      assert.match(story.lead, want, `${who} ${isoDate(date)} ${verdict.level}`);
      const key = verdict.flat || verdict.level;
      seen[key] = (seen[key] || 0) + 1;
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), ['calm', 'mixed', 'split', '偏守', '偏順', '守', '順'].sort(), JSON.stringify(seen));
});

test('看後面幾天：整份字把「今天」換成「這天」、「明天」換成「隔天」，時段、方位、好壞不變', () => {
  // 12/25 癸酉日對壬日主是劫財：做法裡有「明天再結帳」
  const { story, master } = storyOf('ming', day(12, 25));
  const other = forOtherDay(story);
  assert.match(story.paras.find((p) => p.k === '財運').text, /先放購物車，明天再結帳/);
  assert.match(other.paras.find((p) => p.k === '財運').text, /先放購物車，隔天再結帳/);
  assert.match(other.lead, /^這天要守一點/);
  for (const t of [...texts(other), ...forOtherDay(master).points.flatMap((p) => [p.claim, p.because, p.so])]) assert.doesNotMatch(t, /今天|今日|明天/, t);
  assert.deepEqual(other.paras.map((p) => [p.k, p.tone]), story.paras.map((p) => [p.k, p.tone]));
  const nums = (s) => texts(s).join('').match(/\d\d:\d\d/g);
  assert.deepEqual(nums(other), nums(story));
  // 不是字串的（等級、分數、日期）原樣
  assert.deepEqual(forOtherDay({ score: 1, ok: true, none: null, list: [2, '今天'] }), { score: 1, ok: true, none: null, list: [2, '這天'] });
});

test('吉時：相連又宜同一件事的時段併成一段；諸事不宜的吉時不推薦，和沖生肖分開講', () => {
  const { story, hours } = storyOf('ming', day(12, 16));
  const t = story.paras.find((p) => p.k === '時機').text;
  assert.equal(t, '15:00–18:59 宜談錢、求財。11:00–12:59 諸事不宜，重要的事避開。今天喜神、財神都在東北，談事情、見客戶往那邊去。');
  const noon = hours.find((x) => x.start === '11:00');
  assert.equal(noon.luck, '吉', '11:00 是黃道吉時，但時辰宜忌寫諸事不宜');
  // 老師卡的做法也不能叫人挑 11:00–12:59（以前老師卡和吉時表在這裡打架）
  assert.ok(!story.paras.find((p) => p.k === '要小心').text.includes('11:00–12:59'));
  // 沖生肖的時段：寫「沖你的生肖」。林小美屬猴，寅時（03:00）在睡覺時間不用講；阿傑屬龍，沖的是戌時 19:00–20:59
  assert.match(storyOf('jie', TODAY).story.paras.find((p) => p.k === '時機').text, /19:00–20:59 沖你的生肖，重要的事避開。今天喜神/);
  assert.doesNotMatch(storyOf('mei', TODAY).story.paras.find((p) => p.k === '時機').text, /沖你的生肖/);
});

test('看家人：沖的是「媽媽的生肖」，斷語開頭是名字', () => {
  const { story } = storyOf('jie', TODAY, { name: '媽媽' });
  assert.match(story.lead, /^媽媽今天/);
  assert.match(story.paras.find((p) => p.k === '時機').text, /沖媽媽的生肖/);
});

test('沒填出生時間：下面多一行講少看了什麼（八字三柱、占星少月亮和上升）；有填的沒有這一行；朗讀不唸', () => {
  const { story } = storyOf('jie', TODAY);
  assert.equal(story.gap, '沒填出生時間：八字只看年、月、日，占星少看月亮和上升，補上更準。');
  assert.equal(storyOf('ming', TODAY).story.gap, '');
  assert.ok(!storyText(story).includes('沒填出生時間'));
  // 沒有生日：原因只剩農民曆那兩項（大家都一樣），不會硬湊個人的
  const { ganzhi, shishen, clash, harmony, warnings, minor, tianShen, black } = dayFactors({ date: TODAY });
  assert.deepEqual([ganzhi, shishen, clash, harmony, warnings, minor], [null, null, [], [], [], null]);
  assert.deepEqual([tianShen, black], ['司命', false]);
});

/** 每一天的「老師說」裡，兩句話不能互相拆台 */
function clashes({ story, factors, verdict }) {
  const by = Object.fromEntries(story.paras.map((p) => [p.k, p.text]));
  const area = ['工作', '辦事', '學業', '財運', '感情與人際', '人緣'].map((k) => by[k] || '').join('');
  const care = by.要小心 || '';
  const all = `${story.lead}${area}`;
  return [
    /出手的好日子|大事穩穩推/.test(story.lead) && /大事宜緩|凶日/.test(care) ? '叫人辦大事，又說大事宜緩或今天是凶日' : '',
    /大事穩穩推/.test(story.lead) && /做事費力/.test(care) ? '說事情順，又說做事費力' : '',
    /少衝、少吵/.test(story.lead) && /做事順手、省力/.test(area) ? '說不要做，又說做事省力' : '',
    /宜守|要守|隔一晚再定/.test(story.lead) && /想推的事今天推|簽約、拜訪排今天|想表現的事排今天|報告、送件排今天/.test(all) ? '叫人守，又叫人推新的事' : '',
    /沒有明顯的好壞/.test(story.lead) && story.paras.some((p) => p.k !== '要小心' && p.k !== '時機' && p.text.startsWith('工作、')) && Object.keys(by).length < 3 ? '總結講過沒有好壞，下面又列一次' : '',
    factors.black && !/凶日/.test(care) ? '農民曆凶日，第一層沒有講' : '',
    factors.black && /黃道吉日/.test(by.時機 || '') ? '同一天又凶日又吉日' : '',
    factors.clash.includes('生肖') && /黃道吉日/.test(by.時機 || '') ? '沖生肖那天說是辦事的好日子' : '',
    verdict.dir === 'bad' && /^今天(順|偏順)/.test(story.lead) ? '等級要守、第一句說順' : '',
  ].filter(Boolean);
}

test('同一張卡不自己打架：結論、三個面向、要小心講的是同一天（三個人一整年，每一天）', () => {
  const seen = { 順又凶日: 0, 順又費力: 0, 守又省力: 0, 偏順又沖生肖: 0, 吉日: 0, 平又費力: 0 };
  for (const who of Object.keys(ALL)) {
    for (let i = 0; i < 365; i += 1) {
      const date = addDays(TODAY, i);
      const x = storyOf(who, date);
      assert.deepEqual(clashes(x), [], `${who} ${isoDate(date)}：${x.story.lead}／${x.story.paras.map((p) => `${p.k}：${p.text}`).join('')}`);
      const { factors: f, verdict: { level }, story } = x;
      if (level === '順' && f.black) { seen.順又凶日 += 1; assert.match(story.lead, /^今天順，但不是辦大事的日子：/); }
      if (/順$/.test(level) && f.avoid) seen.順又費力 += 1;
      if (/守$/.test(level) && f.favor) seen.守又省力 += 1;
      if (level === '偏順' && f.clash.includes('生肖')) seen.偏順又沖生肖 += 1;
      if (level === '平' && f.avoid) seen.平又費力 += 1;
      if (/黃道吉日/.test(storyText(story))) seen.吉日 += 1;
    }
  }
  // 真的碰到會打架的那幾種日子，不是因為沒碰到才過
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 0, `沒有碰到「${k}」 ${JSON.stringify(seen)}`);
});

test('同一個面向的兩點合成一段：八字、占星各講一個；一好一壞用「但」接、開頭一樣的字只講一次；做法照要小心的那一點', () => {
  const p = (tone, claim, so, second) => ({ tone, claim, so, ...(second ? { second } : {}) });
  const two = [p('good', '感情順', '甲做法。'), p('bad', '感情要多溝通', '乙做法。', true)];
  assert.equal(pointsText(two), '感情順，但要多溝通。乙做法。');
  assert.equal(pointsText([...two].reverse()), '感情順，但要多溝通。乙做法。', '先講好的，和誰排前面無關');
  assert.equal(pointsText([p('good', '人緣好、有口福', '甲。'), p('good', '人緣好，宜約會、聚會', '乙。', true)]), '人緣好、有口福；宜約會、聚會。乙。');
  // 八字有兩點時不把占星那點擠掉
  assert.equal(pointsText([p('bad', '壹', '一。'), p('bad', '貳', '二。'), p('bad', '參', '三。', true)]), '壹；參。一。');
  assert.equal(pointsText([p('good', '只有一點', '做法')]), '只有一點。做法。');
  assert.deepEqual([toneOfPoints(two), toneOfPoints([two[0]]), toneOfPoints([two[1]]), toneOfPoints([p('info', '宜研究', '')])], ['info', 'good', 'bad', 'info']);
});

test('沒有訊號的面向合成一行「沒有明顯的好壞」；三個都沒有就不列（第一句已經講了）', () => {
  assert.deepEqual(calmLine(['財運'], 3), { k: '其他', tone: 'info', text: '財運沒有明顯的好壞，照平常過。' });
  assert.equal(calmLine(['工作', '感情與人際'], 3).text, '工作、感情與人際沒有明顯的好壞，照平常過。');
  assert.deepEqual([calmLine([], 3), calmLine(['工作', '財運', '感情與人際'], 3)], [null, null]);
  // 林小美、阿傑、小明 60 天：每個面向不是有話講，就是列在「沒有明顯的好壞」，不會不見、也不會兩邊都有
  let calm = 0;
  for (const who of Object.keys(ALL)) {
    for (let i = 0; i < 60; i += 1) {
      const { story } = storyOf(who, addDays(TODAY, i));
      const other = story.paras.find((x) => x.k === '其他');
      const quiet = other ? other.text.replace('沒有明顯的好壞，照平常過。', '').split('、') : [];
      const spoken = story.paras.map((x) => x.k);
      if (other) calm += 1;
      if (quiet.length || ['工作', '財運', '感情與人際'].some((k) => spoken.includes(k))) assert.deepEqual([...quiet, ...spoken.filter((k) => ['工作', '財運', '感情與人際'].includes(k))].sort(), ['工作', '財運', '感情與人際'].sort(), `${who} ${i}`);
    }
  }
  assert.ok(calm > 30, `有「沒有明顯的好壞」那一行的天數太少（${calm}）`);
});

test('時機的方位：喜神、財神同一個方位只講一次；講明是「今天」的方位，年煞的提醒不放這裡（六、七成的日子都碰到，放在幸運小物卡）', () => {
  const { factors, master } = storyOf('ming', day(12, 23)); // 凶日：開頭沒有「今天是黃道吉日」
  const text = (lucky) => todayStory({ factors, master, lucky }).paras.find((p) => p.k === '時機').text;
  assert.equal(factors.black, true);
  assert.equal(text({ xi: '正南', cai: '正南' }), '今天喜神、財神都在正南，談事情、見客戶往那邊去。');
  assert.equal(text({ xi: '西北', cai: '正東' }), '今天喜神在西北、財神在正東，談事情、見客戶往這兩邊去。');
  assert.equal(todayStory({ factors, master }).paras.some((p) => p.k === '時機'), false, '沒有吉時、方位可講就不放這一段');
});

test('三個人加 24 個不同年紀的人 × 60 天：每一句都是老師口吻、看得到的字不用術語、沒有壞掉的字，總長控制在一屏半', () => {
  let n = 0;
  const people = [...Object.keys(ALL).map((who) => [who, who, {}]), ...Array.from({ length: 24 }, (_, k) => { const p = crowd(k * 3); return [`第 ${k * 3} 位`, null, { p, charts: chartsOf(p, TODAY) }]; })];
  for (const [label, who, o] of people) {
    for (let i = 0; i < 60; i += 1) {
      const date = addDays(TODAY, i * 3);
      const { story } = storyOf(who, date, o);
      const all = texts(story);
      const at = `${label} ${isoDate(date)}`;
      for (const x of all) {
        assert.deepEqual(voiceProblems(x), [], `${at}：${x}`);
        // 名詞白話也不該出現：主卡冒出那顆按鈕，代表還有術語（或把「今天喜神」認成天喜）
        assert.deepEqual([...jargonIn(x), ...termsIn(x).map((t) => t.term)], [], `${at}：${x}`);
        assert.ok(!/undefined|null|NaN|\[object|：。|（）|。。|；。|，，/.test(x), `${at}：${x}`);
      }
      for (const p of story.paras) assert.ok(p.text.length <= 150, `${at} ${p.k} ${p.text.length} 字：${p.text}`);
      assert.ok(all.join('').length <= 480, `${at} 共 ${all.join('').length} 字`);
      n += 1;
    }
  }
  assert.equal(n, 27 * 60);
});

test('朗讀唸的就是畫面上那段：日期、等級、為什麼、總結和每一段的小標、內容都唸到，一句不超過 100 字', () => {
  for (const [who, name] of [['ming', '你'], ['mei', '媽媽'], ['jie', '你']]) {
    const { story, verdict } = storyOf(who, day(12, 16), { name });
    const parts = verdictScript({ title: '早安', dateLine: '12/16（三）・農曆十一月初八', level: verdict.level, why: whyOf(verdict), sure: '把握高', story });
    const all = parts.join('');
    assert.ok(all.startsWith('早安。12月16日星期三，農曆十一月初八。'), all.slice(0, 40));
    assert.ok(all.includes(`${verdict.level}：${whyOf(verdict)}，把握高。`), `${who} 等級沒唸到`);
    assert.ok(all.includes(speakable(story.lead)), `${who} 總結沒唸到`);
    for (const p of story.paras) assert.ok(all.includes(speakable(`${p.k}：${p.text}`)), `${who} ${p.k} 沒唸到`);
    for (const p of parts) assert.ok(p.length <= 100, `${who}：${p}`);
  }
});
