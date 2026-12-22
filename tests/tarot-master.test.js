// 塔羅老師卡（V2 第 5 輪 5B，L5）：抽完先講整副牌的答案，再講最關鍵的幾張，每張一句現況、一句怎麼做。
// 只換講法、不改判斷：每張牌好或壞、二選一哪邊比較順，和逐張解讀、整副牌分析（tarot-reading.js）一樣。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK, SPREADS, drawSpread, seededRandom } from '../js/core/tarot.js';
import { readCard, readSpread, cardMeta, TOPICS } from '../js/core/tarot-reading.js';
import { tarotMaster, cardSay, KEY_CARDS } from '../js/core/tarot-master.js';
import { CARD_SAY } from '../js/core/tarot-say.js';
import { pickTop } from '../js/core/master-pick.js';
import { SCHOOLS, CITES, basisText } from '../js/core/sources.js';
import { voiceProblems, jargonIn } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const NAMES = { a: '留在現在的公司', b: '換工作' };
/** 固定種子抽一副，讀好牌位和主題 */
const draw = (spread, topic, seed) => drawSpread(spread, { rng: seededRandom(seed) }).cards.map((c) => readCard(c, topic));
const master = (spread, topic, seed, options = {}) => {
  const cards = draw(spread, topic, seed);
  return { cards, m: tarotMaster({ cards, spread, topic, options }) };
};

test('塔羅 78 張 × 正逆位都有自己的一句白話和做法：不重複、不用術語、過口吻規則；換一張牌就是換一句話', () => {
  assert.deepEqual(Object.keys(CARD_SAY).sort(), DECK.map((d) => d.id).sort());
  const seen = new Map();
  for (const d of DECK) {
    const lines = CARD_SAY[d.id];
    assert.equal(lines.length, 4, d.name);
    for (const [i, text] of lines.entries()) {
      assert.ok(text && !/[。：]$/.test(text), `${d.name} 第 ${i} 句「${text}」`);
      assert.ok(text.length <= 20, `${d.name}「${text}」太長，三行結論會變成四、五行`);
      assert.deepEqual(voiceProblems(text), [], `${d.name}「${text}」`);
      assert.deepEqual(jargonIn(text), [], `${d.name}「${text}」`);
      assert.ok(!seen.has(text), `「${text}」：${d.name} 和 ${seen.get(text)} 寫成同一句`);
      seen.set(text, d.name);
    }
  }
  assert.deepEqual(cardSay({ id: 'major-0', orientation: '正位' }), { say: '想重新開始，敢跨出第一步', act: '先挑一件小的試，試了就知道' });
  assert.deepEqual(cardSay({ id: 'major-0', orientation: '逆位' }), { say: '衝太快，沒看路就跳', act: '先問清楚、想好退路，再動' });
});

test('塔羅老師卡：七種牌陣 × 四個主題，每一副都過口吻與用語檢查；流派、出處代號查得到；每一點都標講的是哪段時間（單張標今天，其他標「這件事」）；叮嚀不是每次同一句', () => {
  const bad = new Set();
  const closings = new Map();
  const verdicts = new Set();
  let n = 0;
  for (const sp of SPREADS) {
    for (const t of TOPICS) {
      for (let i = 0; i < 60; i += 1) {
        const { m } = master(sp.id, t.id, 1000 + n, i % 2 ? NAMES : {});
        n += 1;
        for (const p of lintMaster(m)) bad.add(`${sp.id} ${t.id}：${p}`);
        const [scale, label] = sp.id === 'single' ? ['day', '今天'] : ['event', '眼前這件事'];
        for (const p of m.points) assert.deepEqual([p.scale, p.period.type, p.period.label], [scale, scale, label], p.claim);
        closings.set(m.closing, (closings.get(m.closing) || 0) + 1);
        verdicts.add(m.verdict);
        for (const k of m.basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), k);
        for (const k of m.basis.cites) assert.ok(Object.hasOwn(CITES, k), k);
      }
    }
  }
  assert.equal(n, 1680);
  assert.deepEqual([...bad].slice(0, 8), []);
  assert.ok(verdicts.size >= 60, `總評 ${verdicts.size} 種`);
  assert.ok(closings.size >= 20, `叮嚀 ${closings.size} 種`);
  assert.ok(Math.max(...closings.values()) / n < 0.2, JSON.stringify([...closings]));
  // 沒有讀使用者打的問題：限制要寫明，免得以為老師是照問題回答的
  const b = basisText(master('three', 'work', 1).m.basis);
  assert.deepEqual(b.dates, [], '抽牌和年份、時刻無關：不畫「換年換日」');
  assert.deepEqual(b.schools, ['韋特系塔羅（78 張，正位逆位都讀）']);
  assert.deepEqual(b.cites, ['坊間通行的韋特系牌義，白話是這個 App 自己寫的（沒有古籍出處）']);
  assert.match(b.limits[0], /沒有讀你打的問題/);
});

test('塔羅老師卡：只換講法——每張牌順或不順照逐張解讀；三行結論固定是那個牌陣最關鍵的幾張、照牌位順序；單張補講另一面', () => {
  const TONE = { light: 'good', neutral: 'info', shadow: 'bad' };
  for (const sp of SPREADS) {
    assert.ok(KEY_CARDS[sp.id].every((i) => i < sp.positions.length), sp.id);
    for (let seed = 1; seed <= 40; seed += 1) {
      const { cards, m } = master(sp.id, 'work', seed);
      const top = pickTop(m.points);
      if (sp.id === 'single') {
        const [c] = cards;
        assert.equal(m.points.length, 2);
        const rev = c.orientation === '逆位';
        assert.equal(m.points[0].tone, TONE[c.tone]);
        assert.ok(m.points[0].claim.endsWith(CARD_SAY[c.id][rev ? 2 : 0]));
        assert.ok(m.points[1].claim.endsWith(CARD_SAY[c.id][rev ? 0 : 2]), '第二點講同一張牌的另一面');
        // 另一面是好的才寫「調整過來」：權杖五的另一面是「悶著不吵，心裡在耗」，寫成調整過來會變成這樣是反的。比較差寫「放著不管」
        const rank = { light: 2, neutral: 1, shadow: 0 };
        const d = rank[cardMeta(c.id, !rev).tone] - rank[c.tone];
        const light = cardMeta(c.id, !rev).tone === 'light';
        assert.match(m.points[1].claim, d > 0 && light ? /^調整過來就會變成：/ : d < 0 ? /^放著不管會變成：/ : /^這張牌的另一面：/);
        assert.equal(m.points[1].tone, d > 0 && light ? 'good' : d < 0 ? 'bad' : 'info');
        continue;
      }
      assert.deepEqual(m.points.map((p) => p.tone), cards.map((c) => TONE[c.tone]), sp.id);
      assert.deepEqual(top.map((p) => m.points.indexOf(p)), KEY_CARDS[sp.id], `${sp.id}：三行結論是哪幾張`);
      // 建議位的牌：做法就是答案；其他牌位講那張牌的樣子
      m.points.forEach((p, i) => assert.ok(p.claim.endsWith(Object.values(cardSay(cards[i]))[cards[i].type === 'advice' ? 1 : 0]), p.claim));
    }
  }
});

test('塔羅老師卡：二選一的總評和「整副牌怎麼看」比出來的同一邊；名字只在總評寫一次，三行結論寫選擇 A、選擇 B；兩邊一樣不硬選', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 400; seed += 1) {
    const { cards, m } = master('choice', 'money', seed, NAMES);
    const lean = readSpread(cards, 'choice').summary.match(/選擇 ([AB]) 的牌比較順/);
    if (lean) {
      const letter = lean[1];
      assert.ok(m.verdict.startsWith(`選擇 ${letter}「${NAMES[letter.toLowerCase()]}」比較`), m.verdict);
      kinds.add(letter);
    } else {
      assert.match(m.verdict, /^兩條路/);
      kinds.add('一樣');
    }
    assert.ok(m.points.every((p) => !/留在現在的公司|換工作/.test(`${p.claim}${p.so}${p.because}`)));
    const [a, b] = pickTop(m.points);
    assert.ok(a.claim.startsWith('選擇 A：') && b.claim.startsWith('選擇 B：'));
    // 沒取名字（圖卡也用這一種，名字不寫進圖）
    assert.ok(!/「/.test(tarotMaster({ cards, spread: 'choice', topic: 'money' }).verdict));
  }
  assert.deepEqual([...kinds].sort(), ['A', 'B', '一樣']);
});

test('塔羅老師卡：同一副牌換主題，指路的那一張給的下一步跟著換；關係五張不管選哪個主題都講兩個人', () => {
  const last = (topic) => { const { m } = master('three', topic, 12); return m.points[2].so; };
  assert.equal(new Set(TOPICS.map((t) => last(t.id))).size, 4);
  for (const t of TOPICS) assert.match(master('relation', t.id, 9).m.verdict, /^這段關係/);
  assert.match(master('three', 'love', 12).m.verdict, /^感情/);
  assert.match(master('three', 'general', 12).m.verdict, /^這件事/);
});

test('塔羅老師卡：固定的兩副——權杖王牌、戀人逆位、聖杯侍者逆位問工作；寶劍侍者對月亮的二選一', () => {
  const { cards, m } = master('three', 'work', 12);
  assert.deepEqual(cards.map((c) => `${c.card}${c.orientation}`), ['權杖王牌正位', '戀人逆位', '聖杯侍者逆位']);
  assert.equal(m.verdict, '工作硬撐沒有用：先停下來，整理好再走。');
  assert.deepEqual(pickTop(m.points).map((p) => [p.claim, p.so]), [
    ['過去：點子來了，火點著了', '這是你的本錢，現在拿出來用。'],
    ['現在：拿不定主意，想法兜不攏', '先寫下最在意的三件事，再談。'],
    ['接下來要防：情緒一來就躲起來', '先說「我需要一點時間」，再回來談。先留後路，再談離開。'],
  ]);
  assert.equal(m.closing, '事情會慢一點到：先把自己準備好，不用催。');
  const c = master('choice', 'money', 5, NAMES);
  assert.deepEqual(c.cards.map((x) => `${x.card}${x.orientation}`), ['寶劍四逆位', '寶劍侍者正位', '月亮正位', '聖杯國王逆位']);
  assert.equal(c.m.verdict, '選擇 A「留在現在的公司」比較穩：另一條要付的代價大。');
});

test('塔羅老師卡：好牌落在「阻力」不叫人防那件好事，提醒別鬆懈；過去和對方的牌不叫你去做那件事', () => {
  const mk = (id, position, reversed = false) => {
    const d = DECK.find((x) => x.id === id);
    return readCard({ position, card: d.name, id: d.id, major: d.major, orientation: reversed ? '逆位' : '正位', keywords: reversed ? d.reversed : d.upright }, 'general');
  };
  // 太陽（順勢）在「阻力」：擋路的不是它
  const five = tarotMaster({ cards: [mk('major-4', '核心'), mk('major-9', '根源'), mk('major-19', '阻力'), mk('major-17', '潛力'), mk('major-1', '建議')], spread: 'five', topic: 'general' });
  assert.equal(five.points[2].claim, '沒什麼擋路的：順利開心，好事看得見');
  assert.equal(five.points[2].so, '順的時候最容易鬆懈，多留一分心。');
  // 建議位的魔術師：做法就是答案
  assert.equal(five.points[4].claim, '照這樣做：今天就動手做第一件，別再等');
  // 過去不能重來：不叫他現在去「衝太快」的相反，改講記住教訓
  const three = tarotMaster({ cards: [mk('major-0', '過去', true), mk('major-1', '現在'), mk('major-19', '可能走向')], spread: 'three', topic: 'general' });
  assert.equal(three.points[0].so, '記住這個教訓，別帶到下一步。');
  // 對方的事你替不了：給你這邊做得到的
  const rel = tarotMaster({ cards: [mk('major-1', '你的狀態'), mk('major-9', '對方的狀態', true), mk('major-6', '關係現況'), mk('major-19', '阻礙'), mk('major-17', '未來發展')], spread: 'relation', topic: 'love' });
  assert.equal(rel.points[1].so, '先關心、別質問，那不是針對你。');
});
