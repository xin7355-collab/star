// 運勢「這個月」「今年」看孩子、長輩照年紀講（js/core/span-story.js），還有對他個人的行運（natal-transits.js）。離線可跑。
// 檔名沿用：以前測時運的「老師說這段期間」。看孩子第十一輪（2026-12-18，生日都是虛構的）量到：看 6 歲的小寶，老師說寫「告白、約會、求婚，
// 趁這段時間」「重要的提案、面試、談判，挑運勢比較順的日子再談」；看 81 歲的阿嬤也寫「告白、約會、求婚」「簽約付錢前多確認」。
// 2026-12-22 時運併進運勢、改照八字和紫微講，這條規則照舊守著：好壞、挑哪幾天都不變，只換名稱和做法。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spanStory } from '../js/core/span-story.js';
import { monthCells, yearCells, daysLeft, monthsLeft } from '../js/core/span-cells.js';
import { LEVELS } from '../js/core/levels.js';
import { buildNatal } from '../js/core/natal.js';
import { natalTransits, transitPlan, aspectText, FAST_BODIES, SLOW_BODIES } from '../js/core/natal-transits.js';
import { isKid, lifeAt } from '../js/core/age.js';
import { addDays } from '../js/core/date.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { PEOPLE as FOLKS, chartsOf } from './helpers/people.js';
import { TOT_NO, TOT_UNSAFE } from './helpers/tot.js';

const TZ = 'Asia/Taipei';
const TODAY = { y: 2026, m: 12, d: 22 };
// 虛構的人（和其他測試同一組）：王小明 36 歲照上班年紀；小寶 6 歲、小安 15 歲；媽媽 64 歲、阿嬤 81 歲
const PEOPLE = Object.fromEntries(['王小明', '小寶', '小安', '媽媽', '阿嬤'].map((k) => [k, FOLKS[k]]));
const CHARTS = Object.fromEntries(Object.entries(PEOPLE).map(([k, p]) => [k, { ...chartsOf(p, TODAY), gender: p.gender }]));
const natalOf = (who) => buildNatal({ date: PEOPLE[who].date, time: PEOPLE[who].time, tz: TZ, place: { lat: 25.04, lon: 121.5 } });
// 行運的期間：國曆的那個月、那一年（App 裡的起訖由運勢選的那一格決定）
const SPANS = {
  month: ({ y, m }) => ({ from: { y, m, d: 1 }, to: addDays(m === 12 ? { y: y + 1, m: 1, d: 1 } : { y, m: m + 1, d: 1 }, -1) }),
  year: ({ y }) => ({ from: { y, m: 1, d: 1 }, to: { y, m: 12, d: 31 } }),
};

// 看得到的字（老師說、結論、怎麼做）孩子不該看到的大人處境
const KID_NO = /升遷|面試|主管|同事|提案|談判|合作|加薪|理財|投資|借貸|作保|簽約|合約|求婚|告白|約會|單身|有伴|伴侶|另一半|桃花|換工作|進修|辦公|開車|訂閱|月費|大額消費|事業|工作|職場|上班|客戶|感情|花錢|文書/;
// 長輩：還有另一半、還會開車、會請人整修房子，也要防推銷投資和作保（這些是刻意寫的提醒）；不講上班、升遷、談判、約會
const OLD_NO = /升遷|面試|主管|同事|提案|談判|合作|加薪|理財|求婚|告白|約會|單身|桃花|換工作|進修|辦公|訂閱|月費|大額消費|事業|工作|職場|上班|客戶|簽約/;
// 學齡前（2027-01-02）：孩子不寫的都不寫，再加上功課、考試、同學和對小小孩有危險的事
const TOT_ALL = new RegExp([KID_NO, TOT_NO, TOT_UNSAFE].map((r) => r.source).join('|'));
const NO = { tot: TOT_ALL, young: KID_NO, old: OLD_NO };
const storyText = (s) => [s.lead, ...s.paras.map((p) => p.text)];
const by = (s) => Object.fromEntries(s.paras.map((p) => [p.k, p.text]));

/** 和運勢頁一樣組資料（js/views/span-panel.js）：第 i 格 */
function storyOf(who, type, i = 0, { life, today = TODAY } = {}) {
  const p = CHARTS[who];
  const c = (type === 'month' ? monthCells : yearCells)({ ...p, today })[i];
  const list = type === 'month' ? daysLeft(c, { ...p, today }) : monthsLeft(c, { ...p, today });
  const when = i ? (type === 'month' ? `${c.start.m} 月` : '這一年') : undefined;
  const age = lifeAt(p.bazi.birthYear, c.start.y);
  return { c, age, story: spanStory({ type, verdict: c.verdict, bazi: c, name: who === '王小明' ? '你' : who, life: life || age, gender: p.gender, when, list }) };
}

test('孩子：講學業、人緣，不講財運、感情；做法換孩子的；等級、好壞、挑哪幾天都不變', () => {
  const { age, c, story: kid } = storyOf('小寶', 'year');
  const work = storyOf('小寶', 'year', 0, { life: 'work' }).story;
  assert.deepEqual([age, c.level], ['young', '平']);
  assert.equal(kid.lead, '小寶今年好壞都有：順的事照做，沒把握的先跟家人商量。');
  assert.equal(work.lead, '小寶今年好壞都有：順的事照做，沒把握的先緩。');
  assert.deepEqual(kid.paras.map((p) => p.k), ['學業', '人緣', '要小心']);
  assert.equal(by(kid).學業, '想太多、提不起勁。多運動、多曬太陽，心事跟家人說。');
  assert.equal(by(work).工作, '想得多、做得慢。一次只學一樣，先動手做一小步。');
  assert.equal(by(kid).人緣, '同學、朋友處得好。多參加社團、營隊。');
  assert.match(by(kid).要小心, /^今年沖太歲，最要注意意外與出門安全、身體健康。上下學、過馬路、騎腳踏車多留意，大人多陪同/);
  assert.match(by(work).要小心, /^今年沖太歲，最要注意意外與出門安全、身體健康。開車、騎車放慢/);
  // 判斷照算好的：同一個面向的好壞和大人版一樣
  assert.equal(kid.paras.find((p) => p.k === '學業').tone, work.paras.find((p) => p.k === '工作').tone);
  assert.equal(kid.paras.find((p) => p.k === '人緣').tone, work.paras.find((p) => p.k === '感情與人際').tone);
  for (const t of storyText(kid)) assert.doesNotMatch(t, KID_NO, t);
  // 十五歲的小安：劫財對大人講破財，對孩子講愛比較
  const teen = storyOf('小安', 'year').story;
  assert.equal(by(teen).人緣, '愛比較，防和同學搶東西。東西收好，想買的先等一週。');
  assert.match(by(storyOf('小安', 'year', 0, { life: 'work' }).story).財運, /^防破財、防被借錢/);
  assert.ok(!('財運' in by(teen)) && !('感情與人際' in by(teen)));
});

test('長輩：工作講辦事、錢的事防推銷和詐騙、大事先和家人商量；等級、好壞都不變', () => {
  const { age, c, story: old } = storyOf('阿嬤', 'year');
  const work = storyOf('阿嬤', 'year', 0, { life: 'work' }).story;
  assert.deepEqual([age, c.level], ['old', '偏守']);
  assert.equal(old.lead, '阿嬤今年要守一點：大決定先和家人商量，身體顧好。');
  assert.equal(work.lead, '阿嬤今年要守一點：手上的事先顧好，大決定多想一步。');
  assert.equal(by(old).辦事, '手上的事順。社團、社區、家族的事可以出面張羅。');
  assert.equal(by(work).工作, '工作順手。主動爭取升遷、新專案，把作品拿出來。');
  assert.equal(by(old).財運, '手頭寬裕，但錢來得快、去得也快。不熟的投資、借貸不碰。');
  assert.match(by(old).要小心, /^今年最要注意意外與出門安全、身體健康。出門、上下樓梯、洗澡防滑多留意；開車、騎車放慢，夜間少出門。文件的事要留心。簽名、蓋章前請家人陪著看。$/);
  assert.deepEqual(old.paras.map((p) => p.tone), work.paras.map((p) => p.tone));
  for (const t of storyText(old)) assert.doesNotMatch(t, OLD_NO, t);
  const mom = storyOf('媽媽', 'year').story;
  assert.equal(mom.lead, '媽媽今年偏順：照自己的步調走，好事慢慢來。');
  assert.equal(by(mom).感情與人際, '親友幫得上忙，但防親友之間的是非。錢的往來先講清楚，不替別人作保。');
});

test('時機：挑的日子、月份和大人版一樣，做什麼照年紀講（孩子沒有「重大決定」，長輩的大事是錢和出遠門）', () => {
  const at = { y: 2026, m: 3, d: 1 };
  assert.equal(by(storyOf('小寶', 'month').story).時機, '12/23（三）、12/24（四）最順，比賽、出遊排這幾天；12/26（六）、1/2（六）要守，行程排鬆一點。');
  assert.equal(by(storyOf('阿嬤', 'month').story).時機, '12/22（二）、1/4（一）最順，要辦的事排這幾天；12/26（六）、1/1（五）要守，大筆的錢先不動。');
  assert.equal(by(storyOf('小安', 'year', 0, { today: at }).story).時機, '國曆 4/5–5/4、10/8–11/6 最順，比賽、學新東西排這段時間；8/7–9/6、1/5–2/3 要守，轉學、搬家這類大變動避開。');
  assert.equal(by(storyOf('媽媽', 'year', 0, { today: at }).story).時機, '國曆 6/5–7/6、10/8–11/6 最順，出遊、要辦的大事排這段時間；2/4–3/4、12/7–1/4 要守，大決定避開。');
  const dates = (t = '') => t.match(/\d+\/\d+/g);
  for (const who of ['小寶', '小安', '媽媽', '阿嬤']) for (const type of ['month', 'year']) assert.deepEqual(dates(by(storyOf(who, type, 0, { today: at }).story).時機), dates(by(storyOf(who, type, 0, { today: at, life: 'work' }).story).時機), `${who} ${type}`);
});

test('第一句：五個等級、平的兩種，孩子、長輩各有自己的做法；等級的字和大人版一樣', () => {
  const run = (life, level, flat = null) => spanStory({ type: 'year', verdict: { level, flat, sides: [] }, bazi: { shishen: '食神', tone: { gan: '喜', zhi: '喜' }, warnings: [] }, life, gender: '男' }).lead;
  assert.deepEqual(LEVELS.map((l) => run('young', l, 'calm')), [
    '今年順：比賽、才藝、交朋友都放手去試。', '今年偏順，照計畫走：一步一步學，不貪快。', '今年沒有明顯的好壞：照平常的步調，把基本功練好。',
    '今年要守一點：作息正常，新的安排慢慢來。', '今年宜守不宜攻：家人多陪、多照應，安全擺第一。',
  ]);
  assert.deepEqual(LEVELS.map((l) => run('old', l, 'calm')), [
    '今年順：想做的事、想去的地方都排進來。', '今年偏順：照自己的步調走，好事慢慢來。', '今年沒有明顯的好壞：照平常的步調過，日子安穩。',
    '今年要守一點：大決定先和家人商量，身體顧好。', '今年宜守不宜攻：大筆的錢先不動，身體擺第一。',
  ]);
  assert.deepEqual(LEVELS.map((l) => run('tot', l, 'calm')), [
    '今年順：想去的地方、想教的新東西都排進來。', '今年偏順：照平常的作息走，新的東西一樣一樣學。', '今年沒有明顯的好壞：作息固定，照平常過。',
    '今年要守一點：作息正常，新的安排慢慢來。', '今年宜守：家人多陪、多照應，安全擺第一。',
  ]);
  for (const life of ['tot', 'young', 'old']) {
    for (const flat of ['split', 'mixed']) assert.match(run(life, '平', flat), /^今年好壞都有：順的事?照做，/);
    for (const l of LEVELS) assert.equal(run(life, l, 'calm').match(/^今年(順|偏順|沒有明顯的好壞|要守一點|宜守)/)[1], run('work', l, 'calm').match(/^今年(順|偏順|沒有明顯的好壞|要守一點|宜守)/)[1], `${life} ${l}`);
  }
});

test('每一種組合（十神 × 助力／壓力 × 四化落在哪一宮 × 沖合）孩子、長輩都沒有大人字眼、猜測語、術語；孩子沒有財運、感情', () => {
  const SS = ['正印', '偏印', '正官', '七殺', '比肩', '劫財', '正財', '偏財', '食神', '傷官'];
  const TONES = [{ gan: '喜', zhi: '喜' }, { gan: '忌', zhi: '忌' }, { gan: '喜', zhi: '忌' }];
  const PALACES = ['命宮', '兄弟', '夫妻', '子女', '財帛', '疾厄', '遷移', '僕役', '官祿', '田宅', '福德', '父母'];
  const w = (pillar, type) => ({ pillar, trigger: { type }, score: -1 });
  const seen = { tot: new Set(), young: new Set(), old: new Set() };
  let n = 0;
  for (const life of ['tot', 'young', 'old']) {
    for (const [a, shishen] of SS.entries()) {
      for (const tone of TONES) {
        for (const [b, palace] of PALACES.entries()) {
          const mutagens = [{ mutagen: '化祿', palace }, { mutagen: '化忌', palace: PALACES[(a + b * 5) % 12] }];
          const warnings = [[], [w('日柱', '六沖')], [w('日柱', '六合')], [w('生肖', '六沖')]][(a + b) % 4];
          const s = spanStory({ type: 'month', verdict: { level: LEVELS[(a + b) % 5], flat: 'mixed', sides: [{ system: '紫微', reading: { mutagens } }] }, bazi: { shishen, tone, warnings }, name: '小寶', life, gender: b % 2 ? '男' : '女' });
          const at = `${life} ${shishen} ${JSON.stringify(tone)} ${palace}`;
          for (const t of storyText(s)) {
            assert.doesNotMatch(t, NO[life], `${at}：${t}`);
            assert.deepEqual([...voiceProblems(t), ...jargonIn(t)], [], `${at}：${t}`);
            seen[life].add(t);
          }
          if (isKid(life)) assert.ok(!s.paras.some((p) => p.k === '財運' || p.k === '感情與人際' || p.k === '工作'), at);
          if (life === 'tot') assert.ok(!s.paras.some((p) => p.k === '學業'), at);
          n += 1;
        }
      }
    }
  }
  assert.equal(n, 3 * 10 * 3 * 12);
  for (const [life, s] of Object.entries(seen)) assert.ok(s.size > 100, `${life} 只有 ${s.size} 句`);
});

test('沖合、配偶星、紫微四化：孩子、長輩各自的說法固定核對；化權、化科進命宮不講（順不順只看化祿、化忌）', () => {
  const w = (pillar, type) => [{ pillar, trigger: { type }, score: -1 }];
  const say = (life, { shishen = '比肩', tone = null, warnings = [], mutagens = [], gender = '男', type = 'month' }) =>
    by(spanStory({ type, verdict: { level: '平', flat: 'mixed', sides: [{ system: '紫微', reading: { mutagens } }] }, bazi: { shishen, tone, warnings }, life, gender }));
  // 沖合到日柱、這個月沖生肖
  assert.equal(say('young', { warnings: w('日柱', '六沖') }).人緣, '心情起伏大。累了先休息，有心事跟家人說。');
  assert.equal(say('young', { warnings: w('日柱', '六合') }).人緣, '和同學處得順。約同學一起讀書、一起玩。');
  assert.equal(say('young', { warnings: w('生肖', '六沖') }).要小心, '家裡有變動。先說清楚，給時間適應，家人多陪伴。');
  assert.equal(say('old', { warnings: w('日柱', '六沖') }).感情與人際, '防和另一半、家人起摩擦。有事先冷靜再談，重要的話當面講清楚。');
  assert.equal(say('old', { warnings: w('日柱', '六合') }).感情與人際, '人緣好，和家人朋友處得順。約朋友、家人聚聚。');
  assert.equal(say('old', { warnings: w('生肖', '六沖') }).要小心, '家裡的事有變動。家人多聯絡，搬家、整修先評估好再動。');
  // 配偶星：長輩不講交往、結婚；孩子不講
  const [up, down] = [{ gan: '喜', zhi: '喜' }, { gan: '忌', zhi: '忌' }];
  assert.equal(say('old', { shishen: '正財', tone: up }).感情與人際, '和身邊的人處得順。有伴的一起出門走走，一個人的多和老朋友聚聚。');
  assert.equal(say('old', { shishen: '正官', tone: down, gender: '女' }).感情與人際, '和身邊的人要多體諒。有話好好說，大決定多談幾次。');
  assert.deepEqual([say('young', { shishen: '正財', tone: up }).人緣, say('young', { shishen: '正官', tone: down, gender: '女' }).人緣], [undefined, undefined]);
  // 四化：朋友、命宮、手上的事
  const at = (life, mutagen, palace) => say(life, { mutagens: [{ mutagen, palace }] });
  assert.equal(at('young', '化忌', '僕役').人緣, '防和同學鬧彆扭。分組、借東西先講清楚，吵架當天講開。');
  assert.equal(at('old', '化祿', '兄弟').感情與人際, '親友幫得上忙。多和老朋友聚聚。');
  assert.match(at('young', '化忌', '官祿').學業, /功課多波折。功課、考卷多檢查一次，和老師約定的事記下來。$/);
  assert.match(at('old', '化祿', '官祿').辦事, /手上的事順。社團、社區、家族的事可以出面張羅。$/);
  assert.equal(at('young', '化忌', '命宮').要小心, '事情多波折，要多花力氣。別排太滿，有事先跟家人說。');
  assert.equal(at('old', '化忌', '命宮').要小心, '事情多波折，要多花心力。不急著做決定，多和家人商量。');
  for (const life of ['tot', 'young', 'old']) for (const m of ['化權', '化科']) assert.deepEqual(at(life, m, '命宮'), say(life, {}), `${life} ${m}`);
  // 夫妻宮講的是長大以後的感情：孩子不講；疾厄長輩照大人版
  assert.deepEqual(at('young', '化忌', '夫妻'), say('young', {}));
  assert.equal(at('old', '化忌', '疾厄').要小心, '身體要顧。作息固定下來，小毛病早點看醫生。');
});

test('對他個人的行運：孩子、長輩換本命點管的事和行星帶來什麼，相位、好壞、時間都不變（實際星曆）', () => {
  const cases = [
    ['小寶', { y: 2026, m: 12, d: 18 }, 'month', 'young', {
      '行運金星 對分相 本命太陽': ['自我、目標和活力方面：感情和金錢上容易不滿足，別衝動消費或賭氣。', '自我、目標和活力方面：和朋友相處、零用錢上容易不滿足，別衝動亂買或賭氣。'],
      '行運太陽 三分相 本命天頂': ['事業、名聲和人生方向方面：精神好、容易被看見，適合表現自己。', '學業、表現和將來的方向方面：精神好、容易被看見，適合表現自己。'],
      '行運金星 三分相 本命上升點': ['自己的狀態和給人的印象方面：人緣好、心情好，適合約會、社交、談合作。', '自己的狀態和給人的印象方面：人緣好、心情好，適合交朋友、參加活動。'],
      '行運天王星 三分相 本命土星': ['責任、工作和長期計畫方面：有新想法和轉機，適合嘗試新做法。', '責任、功課和長期計畫方面：有新想法和轉機，適合嘗試新做法。'],
    }],
    ['小安', { y: 2026, m: 12, d: 18 }, 'year', 'young', {
      '行運木星 合相 本命天頂': ['事業、名聲和人生方向方面：好事被放大、機會多，但容易貪多。', '學業、表現和將來的方向方面：好事被放大、機會多，但容易貪多。'],
      '行運木星 六分相 本命金星': ['感情、人緣和金錢方面：機會和貴人比較多，努力容易有回報。', '人緣、喜好和零用錢方面：機會和貴人比較多，努力容易有回報。'],
    }],
    ['阿嬤', { y: 2027, m: 1, d: 17 }, 'year', 'old', {
      '行運海王星 對分相 本命月亮': ['情緒、家庭和安全感方面：容易看不清、被誤導，簽約付錢前多確認。', '情緒、家庭和安全感方面：容易看不清、被誤導，簽名、付錢前先問過家人，留意詐騙。'],
      '行運木星 四分相 本命天頂': ['事業、名聲和人生方向方面：容易樂觀過頭、承諾太多，計畫要落地。', '名聲和生活重心方面：容易樂觀過頭、承諾太多，計畫要落地。'],
      '行運海王星 四分相 本命土星': ['責任、工作和長期計畫方面：容易看不清、被誤導，簽約付錢前多確認。', '責任、手上的事和長期計畫方面：容易看不清、被誤導，簽名、付錢前先問過家人，留意詐騙。'],
    }],
    ['阿嬤', { y: 2027, m: 1, d: 1 }, 'month', 'old', {
      '行運水星 合相 本命太陽': ['自我、目標和活力方面：想法多、聯絡多，適合談判、寫東西、收集資料。', '自我、目標和活力方面：想法多、聯絡多，適合寫東西、整理資料、和親友聯絡。'],
      '行運金星 六分相 本命月亮': ['情緒、家庭和安全感方面：人緣好、心情好，適合約會、社交、談合作。', '情緒、家庭和安全感方面：人緣好、心情好，適合聚會、拜訪親友。'],
      '行運金星 四分相 本命木星': ['機會、信念和成長方面：感情和金錢上容易不滿足，別衝動消費或賭氣。', '機會、信念和成長方面：和家人相處、花錢上容易不滿足，別衝動消費或賭氣。'],
    }],
  ];
  for (const [who, today, period, life, expect] of cases) {
    const natal = natalOf(who);
    const plan = transitPlan(period, SPANS[period](today));
    const work = natalTransits(natal, plan, { tz: TZ });
    const mine = natalTransits(natal, plan, { tz: TZ, life });
    assert.equal(lifeAt(PEOPLE[who].date.y, today.y), life, who);
    for (const [title, [w, l]] of Object.entries(expect)) {
      assert.equal(work.aspects.find((a) => a.title === title).text, w, `${who} ${title} 大人版`);
      assert.equal(mine.aspects.find((a) => a.title === title).text, l, `${who} ${title}`);
    }
    // 只換字：同樣的相位、同樣的順序、好壞和時間
    const rest = (r) => r.aspects.map(({ text, ...x }) => x);
    assert.deepEqual(rest(mine), rest(work), who);
    for (const a of mine.aspects) assert.doesNotMatch(a.text, NO[life], `${who} ${a.text}`);
  }
});

test('行運的每一種組合（行運行星 × 本命點 × 順／合／不順）孩子、長輩都沒有大人字眼、猜測語、術語', () => {
  const points = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'ASC', 'MC'];
  let n = 0;
  for (const life of ['tot', 'young', 'old']) {
    for (const key of [...FAST_BODIES, ...SLOW_BODIES]) {
      for (const point of points) {
        for (const kind of ['soft', 'conj', 'hard']) {
          const t = aspectText(key, point, kind, life);
          assert.doesNotMatch(t, NO[life], `${life} ${key} ${point} ${kind}：${t}`);
          assert.deepEqual(voiceProblems(t), [], t);
          assert.deepEqual(jargonIn(t), [], t);
          n += 1;
        }
      }
    }
  }
  assert.equal(n, 3 * (FAST_BODIES.length + SLOW_BODIES.length) * 9 * 3);
  // 上班年紀照原本那句（沒給 life 一樣）
  assert.equal(aspectText('Venus', 'MC', 'soft'), '事業、名聲和人生方向方面：人緣好、心情好，適合約會、社交、談合作。');
  assert.equal(aspectText('Venus', 'MC', 'soft', 'work'), aspectText('Venus', 'MC', 'soft'));
});

test('孩子、長輩真的盤：這個月起 7 格、今年起 7 格，從三個不同的日子看，都沒有大人處境、術語和猜測語；歲數到了就換講法', () => {
  let n = 0;
  for (const who of ['小寶', '小安', '媽媽', '阿嬤']) {
    for (const today of [{ y: 2026, m: 3, d: 1 }, TODAY, { y: 2027, m: 1, d: 10 }]) {
      for (const type of ['month', 'year']) {
        for (let i = 0; i < 7; i += 1) {
          const { age, c, story } = storyOf(who, type, i, { today });
          const at = `${who} ${type} 第 ${i} 格（${c.start.y}）`;
          if (age === 'work') continue; // 小安 2029 年滿 18 歲，那年起照上班年紀講
          for (const t of storyText(story)) {
            assert.doesNotMatch(t, NO[age], `${at}：${t}`);
            assert.deepEqual([...voiceProblems(t), ...jargonIn(t)], [], `${at}：${t}`);
          }
          n += 1;
        }
      }
    }
  }
  assert.ok(n > 140, `檢查了 ${n} 段`);
  const ages = yearCells({ ...CHARTS.小安, today: TODAY }).map((c) => [c.year, c.age, c.life]);
  assert.deepEqual(ages.slice(0, 5), [[2026, 15, 'young'], [2027, 16, 'young'], [2028, 17, 'young'], [2029, 18, 'work'], [2030, 19, 'work']]);
  // 2029 年起那一格的小標換回工作、財運、感情
  const grown = storyOf('小安', 'year', 3).story.paras.map((p) => p.k);
  assert.ok(!grown.includes('學業') && !grown.includes('人緣'), grown.join());
});
