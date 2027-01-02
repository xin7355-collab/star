// 運勢「今天」裡占星那一家的講法（js/core/sky-day.js）：等級看八字和占星兩家，占星說了什麼也要看得到。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyPoints, SKY_SAY } from '../js/core/sky-day.js';
import { verdictOfDay } from '../js/core/verdict.js';
import { dayFactors } from '../js/core/daily.js';
import { dailyMaster } from '../js/core/today-master.js';
import { todayStory } from '../js/core/today-story.js';
import { addDays, isoDate } from '../js/core/date.js';
import { lifeAt } from '../js/core/age.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { crowd, chartsOf } from './helpers/people.js';
import { totBad } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 22 };
const POINTS = ['Sun', 'Moon', 'ASC', 'MC', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const it = (point, v, body = 'Moon', angle = v > 0 ? 60 : 90) => ({ body, point, angle, v });
const side = (dir, items, mixed = false) => ({ system: '占星', role: 'main', dir, mixed, score: 0, items });

test('九個點、順的和有壓力的都有話講；每一句是老師口吻、沒有術語；孩子不講主管、感情、花錢，學齡前也不講功課、考試，長輩不講約會、升遷', () => {
  const KID_NO = /主管|約會|感情|花錢|面談|合作|開車|事業|手續/;
  const OLD_NO = /主管|約會|升遷|面談|加薪|合作/;
  assert.deepEqual(Object.keys(SKY_SAY).sort(), ['old', 'tot', 'work', 'young']);
  let n = 0;
  for (const life of ['work', 'tot', 'young', 'old']) {
    for (const tone of ['good', 'bad']) {
      for (const point of POINTS) {
        for (const push of [true, false]) {
          const [p] = skyPoints(side(tone, [it(point, tone === 'good' ? 1 : -1)]), { life, push });
          const at = `${life} ${tone} ${point}`;
          assert.deepEqual([p.tone, p.second], [tone, true], at);
          assert.ok(['work', 'love', 'care'].includes(p.topic), at);
          for (const t of [p.claim, p.so]) {
            assert.deepEqual([...voiceProblems(t), ...jargonIn(t)], [], `${at}：${t}`);
            if (life === 'young' || life === 'tot') assert.doesNotMatch(t, KID_NO, `${at}：${t}`);
            if (life === 'tot') assert.equal(totBad(t), null, `${at}：${t}`);
            if (life === 'old') assert.doesNotMatch(t, OLD_NO, `${at}：${t}`);
          }
          // 要小心的只講要防什麼，不講今天的精神、心情（八字已經講做事省不省力）
          assert.doesNotMatch(p.claim, /精神|心情|易累|有幹勁|順手|省力/, `${at}：${p.claim}`);
          assert.match(p.because, tone === 'good' ? /是順的角度；這個點.+。$/ : /是有壓力的角度；這個點.+。$/, at);
          n += 1;
        }
      }
    }
  }
  assert.equal(n, 4 * 2 * 9 * 2);
});

test('只有一個方向講份量最重的那一條；好壞都有各講一條；沒有明顯的方向不講', () => {
  const items = [it('Sun', -2), it('Venus', 1.5), it('Mars', 1), it('Moon', -1)];
  const claims = (s, o) => skyPoints(s, o).map((p) => [p.tone, p.claim]);
  assert.deepEqual(claims(side('good', items)), [['good', '人緣好，宜約會、聚會']]);
  assert.deepEqual(claims(side('bad', items)), [['bad', '防硬撐、防逞強']]);
  assert.deepEqual(claims(side('flat', items, true)), [['good', '人緣好，宜約會、聚會'], ['bad', '防硬撐、防逞強']]);
  assert.deepEqual([claims(side('flat', items)), claims(undefined)], [[], []]);
  // 同一天一好一壞碰到同一個點：好的換下一個點講，不會一句「有自信」一句「防逞強」
  assert.deepEqual(claims(side('flat', [it('Sun', 2), it('Sun', -2, 'Mars'), it('Moon', 1)], true)), [['good', '和家人好說話'], ['bad', '防硬撐、防逞強']]);
  // 八字今天講相反的話（沖日支）：好的那一條不挑月亮
  assert.deepEqual(claims(side('good', [it('Moon', 2), it('MC', 1)]), { except: ['Moon'] }), [['good', '工作看得見成果']]);
  assert.deepEqual(claims(side('good', [it('Moon', 2)]), { except: ['Moon'] }), []);
});

test('同一張卡不自己打架：八字說費力、起伏、防口舌的日子，占星不說精神好、心情穩、講話有條理（72 位虛構人物 × 20 天）', () => {
  // 2026-12-22 改之前：2,160 天裡有 250 天（11.6%）同一張卡一句「精神好、有自信」、一句「今天做事費力、易累」
  const PAIRS = [
    [/心情穩|心情好|和家人好說話/, /情緒起伏|心情不穩|鬧情緒/], [/精神好|有幹勁|有活力/, /易累|精神不濟|看起來累/],
    [/講話有條理/, /防口舌|防講錯話/], [/順手、省力/, /進度慢|做事費力/], [/人緣好/, /說話易得罪人/], [/有自信/, /防逞強/],
  ];
  let n = 0;
  let both = 0;
  for (let k = 0; k < 72; k += 1) {
    const p = crowd(k);
    const c = chartsOf(p, TODAY);
    for (let i = 0; i < 20; i += 1) {
      const date = addDays(TODAY, i * 3);
      const factors = dayFactors({ date, bazi: c.bazi });
      const master = dailyMaster({ ...verdictOfDay(date, c), factors }, { birth: p.date, today: date });
      const text = todayStory({ factors, master }).paras.map((x) => x.text).join('｜');
      for (const [a, b] of PAIRS) assert.ok(!(a.test(text) && b.test(text)), `${p.who}（${lifeAt(p.date.y, 2026)}）${isoDate(date)}：${text}`);
      if (master.points.some((x) => x.second) && factors.avoid) both += 1;
      n += 1;
    }
  }
  assert.ok(n === 1440 && both > 200, `${n} 天，其中兩家都有話講又費力的 ${both} 天`);
});
