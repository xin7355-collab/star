// 時運看孩子、長輩照年紀講（看孩子第十一輪，2026-12-18）：「老師說這段期間」（period-story.js）、老師卡（master-texts.js 的 periodMaster）、
// 對他個人的行運（natal-transits.js）、分數明細的四運名稱（fortune.js 的 areasFor、summaryFor）。
// 重現（生日都是虛構的）：從 12/18 起每天跑五種期間、跑 120 天，看 6 歲的小寶，老師說寫「告白、約會、求婚，趁這段時間」
// 「重要的提案、面試、談判，挑運勢比較順的日子再談」「大額消費、投資、借貸、作保都先緩一緩」「期間內水星逆行：簽約、溝通、交通安排
// 多確認一次」「事業、名聲和人生方向方面」，老師卡寫「少掉和主管、同事的誤會」「單身的人…」「訂閱、月費」「辦公桌」
// （大人字眼的句型小寶 91 種、15 歲的小安 81 種）；看 81 歲的阿嬤也寫「告白、約會、求婚」「簽約付錢前多確認」。
// 分數、好壞、哪一運弱、行星相位都不變，只換名稱和做法；上班年紀的人一字不差。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodMaster } from '../js/core/master-texts.js';
import { periodStory } from '../js/core/period-story.js';
import { computeFortune, PERIODS, AREAS } from '../js/core/fortune.js';
import { areasFor, summaryFor } from '../js/core/fortune-life.js';
import { buildNatal } from '../js/core/natal.js';
import { natalTransits, transitPlan, aspectText, FAST_BODIES, SLOW_BODIES } from '../js/core/natal-transits.js';
import { lifeAt } from '../js/core/age.js';
import { addDays } from '../js/core/date.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const TZ = 'Asia/Taipei';
// 虛構的人（和其他測試同一組）：王小明 36 歲照上班年紀；小寶 6 歲、小安 15 歲；媽媽 64 歲、阿嬤 81 歲
const PEOPLE = {
  王小明: { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, sign: 4, self: true },
  小寶: { date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, sign: 1 },
  小安: { date: { y: 2011, m: 9, d: 9 }, time: { h: 8, mi: 0 }, sign: 5 },
  媽媽: { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, sign: 7 },
  阿嬤: { date: { y: 1945, m: 2, d: 2 }, time: { h: 7, mi: 0 }, sign: 10 },
};
const natalOf = (who) => buildNatal({ date: PEOPLE[who].date, time: PEOPLE[who].time, tz: TZ, place: { lat: 25.04, lon: 121.5 } });

// 看得到的字（老師說、斷語、結論、怎麼做、化解、搭配看）孩子不該看到的大人處境
const KID_NO = /升遷|面試|主管|同事|提案|談判|合作|加薪|理財|投資|借貸|作保|簽約|合約|求婚|告白|約會|單身|有伴|伴侶|另一半|桃花|換工作|進修|辦公|開車|訂閱|月費|大額消費|事業|工作|職場|上班|客戶|感情|花錢|文書/;
// 長輩：還有另一半、還會開車，也要防推銷投資和作保（這些是刻意寫的提醒）；不講上班、升遷、談判、約會、簽約
const OLD_NO = /升遷|面試|主管|同事|提案|談判|合作|加薪|理財|求婚|告白|約會|單身|有伴|桃花|換工作|進修|辦公|訂閱|月費|大額消費|事業|工作|職場|上班|客戶|簽約|合約/;
const NO = { young: KID_NO, old: OLD_NO };

/** 老師卡看得到的字：斷語、結論、怎麼做、化解、搭配看的說明（「為什麼」另外查） */
const cardText = (m) => [
  m.verdict,
  ...m.points.flatMap((p) => [p.claim, p.so]),
  ...m.remedies.flatMap((r) => [r.title, ...r.steps]),
  ...m.combos.map((c) => c.why),
  ...m.notes,
];
const storyText = (s) => [s.lead, ...s.paras.map((p) => p.text)];

// 構造的星座運勢：感情 38、財運 44 偏弱，事業 72 旺；不順的是金星、水星，順的是木星；期間內水星逆行
const F = {
  period: 'year',
  scores: { overall: 42, love: 38, career: 72, money: 44, health: 55 },
  highlights: [{ key: 'Venus', tone: 'bad', text: '' }, { key: 'Mercury', tone: 'bad', text: '' }, { key: 'Jupiter', tone: 'good', text: '' }],
  best: { m: 3 }, worst: { m: 9 },
  notes: ['期間內水星逆行：簽約、溝通、交通安排多確認一次。'],
};

test('孩子：四運講人緣、學業，做法換孩子的；好壞、分數、行星都不變', () => {
  const work = periodMaster(F, { label: '今年', name: '小寶' });
  const kid = periodMaster(F, { label: '今年', name: '小寶', life: 'young' });
  assert.deepEqual(kid.points.map((p) => p.claim), ['今年人緣運偏弱', '今年財運偏弱', '今年學業運旺', '3 月最順，9 月宜守']);
  assert.deepEqual(work.points.map((p) => p.claim), ['今年感情運偏弱', '今年財運偏弱', '今年事業運旺', '3 月最順，9 月宜守']);
  // 判斷照算好的：斷語、標籤、每一點的好壞都和大人版一樣
  assert.equal(kid.verdict, work.verdict);
  assert.equal(kid.badge, work.badge);
  assert.deepEqual(kid.points.map((p) => p.tone), work.points.map((p) => p.tone));
  // 「為什麼」：金星對孩子講人緣和零用錢（和今日孩子的「為什麼」一樣不講感情、花錢）
  assert.equal(kid.points[0].because, '金星角度不順；金星主人緣和零用錢，這個相位是壓力，人緣運只有 38 分。');
  assert.equal(work.points[0].because, '金星角度不順；金星主感情和花錢，這個相位是壓力，感情運只有 38 分。');
  assert.equal(kid.points[2].because, '木星角度順；木星主機會和擴張，這個相位是助力，學業運到 72 分。');
  assert.equal(kid.points[0].so, '和同學、朋友鬧彆扭先冷靜，和好的話當面說。');
  assert.equal(kid.points[1].so, '零用錢有計畫地花，想買的東西先等一天。');
  assert.equal(kid.points[2].so, '上台、比賽、學新東西，就趁現在。');
  assert.equal(kid.points[3].so, '報名比賽、檢定，學新才藝，排在 3 月；9 月搬家、轉學這類大變動先緩一緩。');
  assert.deepEqual(kid.remedies.map((r) => r.title), ['化解：人緣運低', '化解：財運低', '化解：不順的行星角度']);
  assert.deepEqual(kid.remedies[2].steps, ['金星不順：和朋友相處、花零用錢易不如意，別為了和人比而亂買。', '水星卡關：訊息、作業、聯絡簿多確認一次，重要的事寫下來。']);
  assert.equal(kid.combos[1].why, '用對你有幫助的五行布置家裡和書桌');
  // 水星逆行的提醒：孩子沒有約要簽
  assert.deepEqual(kid.notes, ['期間內水星逆行：作業、溝通、交通安排多確認一次。']);
  assert.deepEqual(work.notes, F.notes);
  for (const t of cardText(kid)) assert.doesNotMatch(t, KID_NO, t);
  for (const p of kid.points) assert.doesNotMatch(p.because, /感情|花錢|文書|工作|事業/, p.because);
  assert.deepEqual(lintMaster(kid), []);
});

test('長輩：事業運講辦事，錢的事防推銷和詐騙；好壞、分數、行星都不變', () => {
  const work = periodMaster(F, { label: '今年', name: '阿嬤' });
  const old = periodMaster(F, { label: '今年', name: '阿嬤', life: 'old' });
  assert.deepEqual(old.points.map((p) => p.claim), ['今年感情運偏弱', '今年財運偏弱', '今年辦事運旺', '3 月最順，9 月宜守']);
  assert.equal(old.verdict, work.verdict);
  assert.deepEqual(old.points.map((p) => p.tone), work.points.map((p) => p.tone));
  assert.equal(old.points[1].so, '大筆花費先緩一緩，錢不借人、不作保，留意詐騙。');
  assert.equal(old.points[2].so, '要辦的手續、申請、拜訪，就趁現在。');
  assert.equal(old.points[2].because, '木星角度順；木星主機會和擴張，這個相位是助力，辦事運到 72 分。');
  assert.equal(old.points[3].so, '出遊、搬家、整理家裡這類大事排在 3 月；9 月不做重大決定。');
  assert.deepEqual(old.remedies[0].steps, ['多和朋友、家人聚聚，作息和運動顧好，心情才穩。', '和另一半、家人安排一次出遊或吃飯，聊聊最近的心情。']);
  assert.deepEqual(old.remedies[2].steps, ['金星不順：和家人相處、花錢易不如意，想買的東西先放一晚。', '水星卡關：訊息、文件多確認一次，重要的事寫下來。']);
  assert.equal(old.combos[1].why, '用對你有幫助的五行布置家裡');
  assert.deepEqual(old.notes, ['期間內水星逆行：文件、溝通、交通安排多確認一次。']);
  for (const t of cardText(old)) assert.doesNotMatch(t, OLD_NO, t);
  assert.deepEqual(lintMaster(old), []);
});

test('四運都在中間：相對弱、相對旺用孩子、長輩的四運名稱比', () => {
  const kid = periodMaster({ period: 'week', scores: { overall: 55, love: 50, career: 60, money: 55, health: 65 }, highlights: [] }, { label: '本週', life: 'young' });
  assert.deepEqual(kid.points.map((p) => p.claim), ['本週人緣運相對弱', '本週健康運相對旺']);
  assert.equal(kid.points[0].because, '人緣、學業、財運、健康四運裡，人緣運最低（50 分）。');
  const old = periodMaster({ period: 'week', scores: { overall: 55, love: 60, career: 50, money: 55, health: 65 }, highlights: [] }, { label: '本週', life: 'old' });
  assert.deepEqual(old.points.map((p) => p.claim), ['本週辦事運相對弱', '本週健康運相對旺']);
  assert.equal(old.points[0].because, '感情、辦事、財運、健康四運裡，辦事運最低（50 分）。');
  assert.equal(old.points[0].so, '要辦的手續、申請，挑運勢比較順的日子再辦。');
  for (const m of [kid, old]) assert.deepEqual(lintMaster(m), []);
});

test('老師說：兩個孩子、長輩的面向合成一句；水星逆行的提醒用換過字的那份', () => {
  const kidStory = periodStory({ fortune: F, master: periodMaster(F, { label: '今年', name: '小寶', life: 'young' }), name: '小寶' });
  const by = Object.fromEntries(kidStory.paras.map((p) => [p.k, p.text]));
  assert.equal(by.要小心, '今年人緣運、財運都偏弱。和同學、朋友鬧彆扭先冷靜，和好的話當面說。');
  assert.equal(by.順的地方, '今年學業運旺。上台、比賽、學新東西，就趁現在。');
  assert.equal(by.時機, '3 月最順，9 月宜守。報名比賽、檢定，學新才藝，排在 3 月；9 月搬家、轉學這類大變動先緩一緩。');
  assert.equal(by.提醒, '期間內水星逆行：作業、溝通、交通安排多確認一次。');
  // 人緣運、學業運、辦事運也要合成一句（漏列會退回「本週學業運偏弱；本週人緣運偏弱」）
  const weakKid = { period: 'week', scores: { overall: 40, love: 40, career: 35, money: 55, health: 60 }, highlights: [] };
  const s1 = periodStory({ fortune: weakKid, master: periodMaster(weakKid, { label: '本週', life: 'young' }) });
  assert.equal(s1.paras.find((p) => p.k === '要小心').text, '本週學業運、人緣運都偏弱。考試、比賽、上台報告的前一天把東西準備好、早點睡。');
  const strongOld = { period: 'week', scores: { overall: 70, love: 72, career: 80, money: 55, health: 60 }, highlights: [] };
  const s2 = periodStory({ fortune: strongOld, master: periodMaster(strongOld, { label: '本週', life: 'old' }) });
  assert.equal(s2.paras.find((p) => p.k === '順的地方').text, '本週辦事運、感情運都旺。要辦的手續、申請、拜訪，就趁現在。');
  // 沒有老師卡（或舊的老師卡沒有 notes）照星座運勢的提醒
  assert.equal(periodStory({ fortune: F, master: null }).paras.find((p) => p.k === '提醒').text, '期間內水星逆行：簽約、溝通、交通安排多確認一次。');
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
    const plan = transitPlan(period, today);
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
  for (const life of ['young', 'old']) {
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
  assert.equal(n, 2 * (FAST_BODIES.length + SLOW_BODIES.length) * 9 * 3);
  // 上班年紀照原本那句（沒給 life 一樣）
  assert.equal(aspectText('Venus', 'MC', 'soft'), '事業、名聲和人生方向方面：人緣好、心情好，適合約會、社交、談合作。');
  assert.equal(aspectText('Venus', 'MC', 'soft', 'work'), aspectText('Venus', 'MC', 'soft'));
});

test('分數明細的四運名稱照年紀：孩子人緣、學業，長輩感情、辦事；上班年紀照原本', () => {
  assert.deepEqual(areasFor('young').map((a) => a.label), ['人緣', '學業', '財運', '健康']);
  assert.deepEqual(areasFor('old').map((a) => a.label), ['感情', '辦事', '財運', '健康']);
  assert.deepEqual(areasFor('work'), AREAS);
  assert.deepEqual(areasFor(), AREAS);
  assert.deepEqual(areasFor('young').map((a) => a.id), AREAS.map((a) => a.id));
  // 2027-01-09 金牛座今日：事業（學業）73 最高、財運 34 最低
  const f = computeFortune(1, 'today', { y: 2027, m: 1, d: 9 }, TZ);
  assert.equal(summaryFor(f, 'work'), f.summary);
  assert.match(f.summary, /最順的是事業（73）/);
  assert.equal(summaryFor(f, 'young'), f.summary.replace('最順的是事業', '最順的是學業'));
  assert.equal(summaryFor(f, 'old'), f.summary.replace('最順的是事業', '最順的是辦事'));
});

test('120 天、五種期間：孩子、長輩看得到的字沒有大人處境，口吻與術語檢查都過；上班年紀和不給年紀一字不差', () => {
  const plan = { today: 1, tomorrow: 1, week: 1, month: 7, year: 30 };
  for (const [who, p] of Object.entries(PEOPLE)) {
    const name = p.self ? '你' : who;
    for (let i = 0; i < 120; i += 1) {
      const today = addDays({ y: 2026, m: 12, d: 18 }, i);
      const life = lifeAt(p.date.y, today.y);
      for (const { id, label } of PERIODS) {
        if (i % plan[id]) continue;
        const f = computeFortune(p.sign, id, today, TZ);
        const m = periodMaster(f, { label, name, life });
        const where = `${who} ${today.y}/${today.m}/${today.d} ${id}`;
        if (life === 'work') {
          assert.deepEqual(m, periodMaster(f, { label, name }), where);
          continue;
        }
        const story = periodStory({ fortune: f, master: m, name });
        for (const t of [...cardText(m), ...storyText(story)]) assert.doesNotMatch(t, NO[life], `${where}：${t}`);
        if (life === 'young') for (const q of m.points) assert.doesNotMatch(q.because, /感情|花錢|文書|工作|事業/, `${where}：${q.because}`);
        assert.deepEqual(lintMaster(m), [], where);
        for (const t of storyText(story)) {
          assert.deepEqual(voiceProblems(t), [], `${where}：${t}`);
          assert.deepEqual(jargonIn(t), [], `${where}：${t}`);
        }
      }
    }
  }
});
