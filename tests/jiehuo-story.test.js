// 解惑「老師解卦」（js/core/jiehuo-story.js）：把一卦的結論合成一段白話。離線可跑。
// 2026-12-13 使用者：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看，平時我要的是老師說的結果」，
// 並貼了老師解卦的範例（結論 → 本卦 → 變卦 → 每個動爻對你的意思 → 時間分段 → 行動）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jiehuoStory } from '../js/core/jiehuo-story.js';
import { castByTime, castByNumbers, castByOmen, timingOf, OMEN_PEOPLE, OMEN_DIRECTIONS } from '../js/core/iching.js';
import { castByCoins } from '../js/core/iching-coins.js';
import { analyzeLiuyao } from '../js/core/liuyao.js';
import { interpret } from '../js/core/iching-interpret.js';
import { TOPICS, overall, liuyaoVerdict } from '../js/core/jiehuo.js';
import { ELEMENT_ITEMS, totRoom, walkDirs } from '../js/core/fengshui.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { termsIn } from '../js/core/glossary.js';
import { totBad } from './helpers/tot.js';

const WHEN = { y: 2026, m: 12, d: 13, h: 10, mi: 0 };

/** 和解惑畫面一樣組資料（js/views/jiehuo.js 的 analyze）：梅花吉凶看體用、金錢卦看六爻 */
function storyOf(cast, topicId, { g = '男', extra = null, ly: lyOver = null } = {}) {
  assert.ok(cast.ok, cast.error);
  const topic = TOPICS.find((t) => t.id === topicId);
  const ly = lyOver || analyzeLiuyao(cast, { when: WHEN, topic: topicId, gender: g });
  const coins = cast.method === 'coins';
  const v = coins ? liuyaoVerdict(ly) : cast.verdict;
  const timing = coins ? null : timingOf(cast, WHEN);
  const R = interpret(cast.lines, coins ? cast.movingLines : [cast.moving]);
  const verdict = overall(v);
  return jiehuoStory({ topic, cast, v, verdict, ly, timing, params: { when: WHEN }, extra }, R);
}
const by = (s) => Object.fromEntries(s.paras.map((p) => [p.k, p]));
/** 每一爻 7 少陽、8 少陰；動的那幾爻換成 9 老陽、6 老陰 */
const coinsOf = (lines, moving = []) => lines.map((yang, i) => (moving.includes(i + 1) ? (yang ? 9 : 6) : (yang ? 7 : 8)));

test('梅花（現在時間起卦）：一句結論 → 現在 → 往哪裡走 → 卦裡最要緊的一句 → 細看 → 時間怎麼走 → 哪幾天', () => {
  const cast = castByTime(WHEN); // 2026-12-13 10:00：山風蠱，五爻動，變巽為風
  assert.deepEqual([cast.base.name, cast.bian.name, cast.moving], ['山風蠱', '巽為風', 5]);
  const s = storyOf(cast, 'decide');
  assert.equal(s.lead, '卦象吉：放心往前，把握接下來幾週。');
  assert.deepEqual(s.paras.map((p) => p.k), ['現在', '往哪裡走', '卦裡最要緊的一句', '細看這件事', '時間怎麼走', '哪幾天']);
  const p = by(s);
  assert.equal(p.現在.text, '你問的事正處在「山風蠱」的局面：舊問題累積成弊病。先處理老問題，整頓好了才有新開始。');
  assert.equal(p.往哪裡走.text, '接下來會走向「巽為風」：像風一樣，順勢深入。柔和溝通、反覆說明，小事有利。');
  assert.equal(p.往哪裡走.tone, 'good');
  // 爻辭原文＋這句話的意思（白話冒號後那一段），不是字面翻譯
  assert.equal(p.卦裡最要緊的一句.text, '「幹父之蠱，用譽。」這句話的意思：用溫和的方式接手、改善。');
  // 六爻（事情本身）的結論只取冒號後的白話；梅花和六爻一致時講可信度
  assert.equal(p.細看這件事.text, '這件事有底氣，照計畫推進。大方向和細節的看法一致，可信度比較高。');
  // 體用四階段換成一開始、過程、到最後；過程裡有壓你的卦（兌）要講出來
  assert.equal(p.時間怎麼走.text, '一開始：你壓得住局面，但要多花力氣；過程：會被壓一下，有人或有事扯後腿，撐住就過；到最後：結果平順，照計畫走就好。');
  // 六爻推的有消息的日子＋梅花推的要小心的日子（金日），起卦那天寫「今天」
  assert.equal(p.哪幾天.text, '接下來 30 天：12/17（四）、12/19（六）會有消息；今天、12/24（四）、12/25（五）先別做重大決定。');
  assert.equal(s.steps.length, 4);
});

test('卦裡最要緊的一句不標吉：剝、否、困這類結論中平或凶的卦，這一段不是綠色（C5）', () => {
  // 六爻不動，讀卦辭：山地剝、天地否、澤水困（由下往上的陰陽）
  for (const [name, lines] of [['山地剝', [0, 0, 0, 0, 0, 1]], ['天地否', [0, 0, 0, 1, 1, 1]], ['澤水困', [0, 1, 0, 1, 1, 0]]]) {
    const cast = castByCoins(coinsOf(lines));
    assert.equal(cast.base.name, name);
    const s = storyOf(cast, 'work');
    assert.doesNotMatch(s.lead, /^卦象吉/, name);
    const key = by(s).卦裡最要緊的一句;
    assert.notEqual(key.tone, 'good', name);
    // 白話不分困擾類型，不能說成「放在你問的事上」（C6）
    assert.match(key.text, /^「[^」]+」這句話的意思：/, name);
  }
});

test('金錢卦沒有動爻：講局面短期不會大變，讀卦辭；沒有梅花的「時間怎麼走」', () => {
  const s = storyOf(castByCoins(coinsOf([1, 0, 1, 0, 1, 0])), 'work'); // 水火既濟，六爻不動
  assert.deepEqual(s.paras.map((p) => p.k), ['現在', '往哪裡走', '卦裡最要緊的一句', '細看這件事', '哪幾天']);
  const p = by(s);
  assert.equal(p.往哪裡走.text, '這一卦沒有會變的爻：短期內局面不會大變，照現在的樣子穩穩走。');
  assert.equal(p.卦裡最要緊的一句.text, '「既濟：亨小。利貞。初吉終亂。」這句話的意思：事情完成了，反而要防範後面出亂子。');
  // 金錢卦的吉凶本來就看六爻，不加「大方向和細節」的對照
  assert.equal(p.細看這件事.text, '做得成，要先處理卡住的地方。');
  // 兩個應期條件都有 12/23：同一天只講一次、照日期排
  assert.equal(p.哪幾天.text, '接下來 30 天：12/17（四）、12/22（二）、12/23（三）會有消息；今天、12/24（四）是轉機，想推進可以選這幾天。');
});

test('金錢卦兩個動爻：兩句都講，以上面那一爻為主；六爻全動讀變卦卦辭，沒有消息日時照實講', () => {
  const two = by(storyOf(castByCoins(coinsOf([1, 0, 0, 0, 1, 0], [1, 3])), 'love', { g: '女' })); // 水雷屯 → 水山蹇
  assert.equal(two.卦裡最要緊的一句.text, '「即鹿無虞，惟入于林中，君子幾不如舍，往吝。」這句話的意思：看出苗頭不對就該放手，硬追會後悔。');
  assert.equal(two.另一句.text, '「磐桓，利居貞，利建侯。」提醒你：先穩住陣腳、找人幫忙，建立自己的據點。');
  const all = storyOf(castByCoins(coinsOf([1, 0, 1, 0, 1, 0], [1, 2, 3, 4, 5, 6])), 'money', { g: null }); // 既濟全動 → 未濟
  const p = by(all);
  assert.equal(all.lead, '卦象凶：現在阻力比較大，先守住、照顧好自己，等時機或換一個方法。');
  assert.equal(p.往哪裡走.text, '接下來會走向「火水未濟」：還沒完成，但有希望。最後一哩路要小心，堅持下去就會成。');
  assert.equal(p.卦裡最要緊的一句.text, '「未濟：亨。小狐汔濟，濡其尾，無攸利。」這句話的意思：事情還沒完成，最後一步最容易出錯，要有耐心。');
  // 六爻原句「等應期再動」換成白話
  assert.equal(p.細看這件事.text, '短期不容易如願，先保守，等時機到了再動。');
  assert.equal(p.哪幾天.text, '接下來 30 天：還看不出哪天會有消息，要看更長的時間；12/23（三）、1/4（一）是轉機，想推進可以選這幾天；12/20（日）、1/1（五）先別做重大決定。');
});

test('同一天又是轉機又要小心：當成要小心，不在同一段話裡要你那天去推、又要你那天別動', () => {
  const cast = castByCoins(coinsOf([1, 0, 1, 0, 1, 0]));
  const ly = {
    verdict: '用神有力：做得成。',
    tone: 'mid',
    yong: { qin: '官鬼', level: '有力' },
    timing: [
      { kind: 'good', dates: [{ y: 2026, m: 12, d: 20 }, { y: 2026, m: 12, d: 21 }] },
      { kind: 'bad', dates: [{ y: 2026, m: 12, d: 20 }] },
    ],
  };
  assert.equal(by(storyOf(cast, 'work', { ly })).哪幾天.text, '接下來 30 天：12/21（一）是轉機，想推進可以選這幾天；12/20（日）先別做重大決定。');
  // 命盤挑的好日子碰上要小心的日子也一樣（畫面實測 12/20 兩邊都出現）
  const extra = { days: [{ date: { y: 2026, m: 12, d: 20 } }, { date: { y: 2026, m: 12, d: 29 } }] };
  assert.match(by(storyOf(cast, 'work', { ly, extra })).哪幾天.text, /；12\/20（日）先別做重大決定；照你的命盤，最適合處理這件事的是12\/29（二）。$/);
  // 一個日子都沒有：不留空的「哪幾天」，照實講
  assert.equal(by(storyOf(cast, 'work', { ly: { ...ly, timing: [] } })).哪幾天.text, '接下來 30 天看不出特別的日子，照這一卦的走勢一步步來。');
});

test('看到聽到起卦：照數推的天數放在日子的最前面', () => {
  const cast = castByOmen({ kind: 'person', who: OMEN_PEOPLE[0].id, dir: OMEN_DIRECTIONS[0].id, posture: 'stand' }, WHEN);
  assert.match(by(storyOf(cast, 'work')).哪幾天.text, /^接下來 30 天：照你看到聽到的數推，大約 13 天內見分曉；/);
});

test('有填生日：加上命盤怎麼看這件事、今年是什麼樣的一年、命盤挑的好日子、對你有幫助的五行（不講「喜用」）', () => {
  const extra = {
    area: { id: 'career', summary: '適合的方向：需要專業判斷的工作' },
    thisYear: { headline: '升遷、責任與名聲的一年', tone: 'good', doList: ['爭取升遷、考公職或證照、進制度完整的公司'], watchList: ['責任變重，別一口氣答應太多'] },
    days: [{ date: { y: 2026, m: 12, d: 16 } }, { date: { y: 2026, m: 12, d: 15 } }],
    ys: { primary: '水', secondary: '金' },
    items: ELEMENT_ITEMS.水,
    walk: walkDirs({ primary: '水', secondary: '金' }, WHEN),
  };
  const s = storyOf(castByTime(WHEN), 'work', { extra });
  const p = by(s);
  // 第一句只講卦；今年是另一段的背景，講明看的是一整年、吉凶照卦（V2 X2）
  assert.equal(s.lead, '卦象吉：放心往前，把握接下來幾週。');
  assert.deepEqual(s.paras.slice(-3).map((x) => x.k), ['哪幾天', '你的命盤', '開運']);
  assert.match(p.哪幾天.text, /；照你的命盤，最適合處理這件事的是12\/15（二）、12\/16（三）。$/);
  assert.equal(p.你的命盤.text, '適合的方向：需要專業判斷的工作。今年是「升遷、責任與名聲的一年」：爭取升遷、考公職或證照、進制度完整的公司；責任變重，別一口氣答應太多。這一整年偏順，是助力；這件事的吉凶照這一卦看。');
  assert.equal(p.你的命盤.tone, 'good');
  const it = ELEMENT_ITEMS.水;
  // 2026 年北方是太歲的正對面（歲破）：改推次要的金，西北是二黑，只剩西（V2 第 1 輪 F2，下面那條測試細看）
  assert.equal(p.開運.text, `對你有幫助的五行是「水」：這段時間多用${it.colors}；北方今年有煞，不要特地往那邊，改往西方走走（金的方位，也對你有幫助）；桌上可以放${it.desk.split('、')[0]}。`);
  // 「今年重點」那一區的摘要是怎麼看的說明（「把下面幾個系統的提醒合起來看…」），不放進老師的話
  const yearArea = by(storyOf(castByTime(WHEN), 'decide', { extra: { ...extra, area: { id: 'year', summary: '把下面幾個系統的提醒合起來看。' } } }));
  assert.match(yearArea.你的命盤.text, /^今年是「升遷、責任與名聲的一年」/);
  // 同一卦、不同年運：第一句一字不差，只有背景那一句不同；今年平平時沒有背景可講
  const at = (tone) => storyOf(castByTime(WHEN), 'work', { extra: { ...extra, thisYear: { ...extra.thisYear, tone } } });
  for (const [tone, back] of [['good', '這一整年偏順，是助力；這件事的吉凶照這一卦看。'], ['hard', '這一整年偏弱，先留好備案；這件事的吉凶照這一卦看。'], ['mid', '']]) {
    assert.equal(at(tone).lead, s.lead, tone);
    assert.equal(by(at(tone)).你的命盤.text.split('責任變重，別一口氣答應太多。')[1], back, tone);
  }
});

test('看別人（頁首選媽媽）：命盤、今年、好日子、開運都是媽媽的，寫名字不寫「你」；你問的事照寫「你」（第十四輪）', () => {
  // 2026-12-18 重現（虛構的媽媽 1962/11/20，64 歲）：頁首選媽媽起卦，老師解卦寫「你的命盤…」「對你有幫助的五行是「土」」
  // 第一句還寫「今年的運勢也幫你」，其實都是媽媽的命盤；占卜分頁不換「你」（那裡的「你」是拿手機問事的人），所以要自己寫名字
  const extra = {
    who: '媽媽',
    area: { id: 'social', summary: '貴人常出現在你願意主動交流、分享專業的場合。' },
    thisYear: { headline: '人緣好、活動和機會多的一年', tone: 'good', doList: ['朋友、聚會、活動多，人脈活絡'], watchList: ['別把運氣當實力，留意詐騙和推銷'] },
    days: [{ date: { y: 2026, m: 12, d: 16 } }],
    ys: { primary: '土' },
    items: ELEMENT_ITEMS.土,
    walk: walkDirs({ primary: '土' }, WHEN),
  };
  const s = storyOf(castByTime(WHEN), 'work', { extra });
  const p = by(s);
  // 問的是拿手機的人的事：第一句不拿媽媽的年運來講（V2 X2）
  assert.equal(s.lead, '卦象吉：放心往前，把握接下來幾週。');
  assert.deepEqual(s.paras.slice(-3).map((x) => x.k), ['哪幾天', '媽媽的命盤', '開運']);
  assert.match(p.哪幾天.text, /；照媽媽的命盤，最適合處理這件事的是12\/16（三）。$/);
  assert.equal(p.媽媽的命盤.text, '貴人常出現在媽媽願意主動交流、分享專業的場合。今年是「人緣好、活動和機會多的一年」：朋友、聚會、活動多，人脈活絡；別把運氣當實力，留意詐騙和推銷。媽媽這一整年偏順，是助力；這件事的吉凶照這一卦看。');
  // 土的「中央」是房子中央，不是能往那邊走的方向，不寫
  assert.equal(p.開運.text, `對媽媽有幫助的五行是「土」：這段時間多用${ELEMENT_ITEMS.土.colors}，往東北、西南方走走；桌上可以放${ELEMENT_ITEMS.土.desk.split('、')[0]}。`);
  // 問事的人還是拿手機的人
  assert.match(p.現在.text, /^你問的事正處在「/);
  for (const x of [s.lead, ...s.paras.filter((q) => ['哪幾天', '媽媽的命盤', '開運'].includes(q.k)).map((q) => q.text)]) {
    assert.doesNotMatch(x.replace(/照你看到聽到/, ''), /你/, x);
  }
  // 媽媽今年偏弱：一樣寫出是媽媽的，第一句不變（以前寫「卦象吉，但媽媽今年整體運勢偏弱：事情可以做，但要照步驟來」）
  const weak = storyOf(castByTime(WHEN), 'work', { extra: { ...extra, thisYear: { ...extra.thisYear, tone: 'hard' } } });
  assert.equal(weak.lead, s.lead);
  assert.match(by(weak).媽媽的命盤.text, /媽媽這一整年偏弱，先留好備案；這件事的吉凶照這一卦看。$/);
  assert.equal(by(weak).媽媽的命盤.tone, 'bad');
});

test('開運「往哪個方位走走」避開那一年的煞位，和開運佈置同一張煞位表（V2 第 1 輪 F2）', () => {
  // 以前直接寫有利五行的方位：2026 年喜火的人被叫去「往南方走走」，同一年開運佈置寫南方是五黃、太歲；
  // 2026 喜水往北是歲破、2027 喜水往北是五黃、2029 喜木往東是五黃加歲破
  const lucky = (ys, today, who = '你', walk = walkDirs(ys, today)) => {
    const extra = { who, ys, items: ELEMENT_ITEMS[ys.primary], walk };
    return by(storyOf(castByTime(WHEN), 'work', { extra })).開運.text;
  };
  const head = (el, who = '你') => `對${who}有幫助的五行是「${el}」：這段時間多用${ELEMENT_ITEMS[el].colors}`;
  const tail = (el) => `；桌上可以放${ELEMENT_ITEMS[el].desk.split('、')[0]}。`;
  const d = (y, m, dd) => ({ y, m, d: dd });
  const texts = [];
  const check = (got, want) => { texts.push(got); assert.equal(got, want); };
  // 有利的方位全碰上：講出那邊有煞，改推次要的五行沒碰上的方位
  check(lucky({ primary: '火', secondary: '木' }, d(2026, 12, 13)), `${head('火')}；南方今年有煞，不要特地往那邊，改往東、東南方走走（木的方位，也對你有幫助）${tail('火')}`);
  check(lucky({ primary: '水', secondary: '金' }, d(2026, 6, 1)), `${head('水')}；北方今年有煞，不要特地往那邊，改往西方走走（金的方位，也對你有幫助）${tail('水')}`);
  check(lucky({ primary: '水', secondary: '木' }, d(2027, 6, 1)), `${head('水')}；北方今年有煞，不要特地往那邊，改往東、東南方走走（木的方位，也對你有幫助）${tail('水')}`);
  // 同一個五行還有沒碰上的方位：往那邊走，碰上的那個寫在括號裡
  check(lucky({ primary: '木', secondary: '水' }, d(2029, 6, 1)), `${head('木')}，往東南方走走（東方今年有煞，不要特地往那邊）${tail('木')}`);
  check(lucky({ primary: '金', secondary: '土' }, d(2029, 6, 1)), `${head('金')}，往西北方走走（西方今年有煞，不要特地往那邊）${tail('金')}`);
  // 都沒碰上：照有利五行的方位
  check(lucky({ primary: '土', secondary: '火' }, d(2026, 12, 13)), `${head('土')}，往東北、西南方走走${tail('土')}`);
  // 1 月立春前：接下來幾週會跨過立春，立春起那一年的煞位也算，寫「立春前」「立春後」不寫「今年」
  check(lucky({ primary: '水', secondary: '木' }, d(2027, 1, 20)), `${head('水')}；北方立春前後都有煞，不要特地往那邊，改往東、東南方走走（木的方位，也對你有幫助）${tail('水')}`);
  // 有利的方位和次要的方位全碰上：不給方位（看媽媽寫名字）；同一種講法的方位合成一句
  check(lucky({ primary: '土', secondary: '金' }, d(2027, 1, 20), '媽媽'), `${head('土', '媽媽')}；東北、西南方立春後有煞，先不要特地往那邊${tail('土')}`);
  // 沒有算方位（舊的呼叫方式）：寧可不寫方位，也不叫人往煞位走
  check(lucky({ primary: '火', secondary: '木' }, d(2026, 12, 13), '你', null), `${head('火')}${tail('火')}`);
  assert.equal(walkDirs(null, d(2026, 12, 13)), null);
  // 不寫是哪一種煞：五黃、太歲在名詞白話的名詞表裡，寫了這張卡就冒出「名詞白話」按鈕（E2E「占卜：解惑」擋的就是這個），這裡先擋
  for (const t of texts) assert.deepEqual([...jargonIn(t), ...voiceProblems(t).map((v) => v.hit), ...termsIn(t).map((x) => x.term)], [], t);
});

test('先做這幾件事：困擾類型的做法全部列出，求助專線（113、1925、法律扶助、1966）不會被截掉', () => {
  const cast = castByTime(WHEN);
  for (const t of TOPICS) assert.deepEqual(storyOf(cast, t.id).steps, t.steps, t.id);
  assert.ok(storyOf(cast, 'love').steps.some((x) => x.includes('113')));
  assert.ok(storyOf(cast, 'health').steps.some((x) => x.includes('1925')));
});

test('每一卦（梅花 384 種、金錢卦 64 卦 × 14 種動法）看得到的字都沒有術語、沒有猜測語和 App 腔、沒有 undefined', () => {
  const problems = [];
  const check = (cast, topicId) => {
    const s = storyOf(cast, topicId);
    for (const t of [s.lead, ...s.paras.map((p) => p.text), ...s.steps]) {
      const bad = [...jargonIn(t), ...voiceProblems(t).map((v) => v.hit), ...(/undefined|null|NaN/.test(t) ? ['undefined'] : [])];
      if (bad.length) problems.push(`${cast.base.name}：${bad.join('、')}｜${t}`);
    }
  };
  const topics = TOPICS.map((t) => t.id);
  let n = 0;
  for (let u = 1; u <= 8; u += 1) for (let l = 1; l <= 8; l += 1) for (let m = 1; m <= 6; m += 1) check(castByNumbers(u, l, m, WHEN), topics[(n += 1) % topics.length]);
  const sets = [[], [1], [2], [3], [4], [5], [6], [1, 3], [2, 5], [4, 6], [1, 2, 3], [1, 2, 3, 4], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]];
  for (let k = 0; k < 64; k += 1) {
    const lines = [0, 1, 2, 3, 4, 5].map((i) => (k >> i) & 1);
    for (const mv of sets) check(castByCoins(coinsOf(lines, mv)), topics[(n += 1) % topics.length]);
  }
  assert.equal(n, 384 + 64 * sets.length);
  assert.deepEqual(problems.slice(0, 5), []);
});

test('開運：學齡前的孩子寫房間用什麼，不叫他桌上放水晶、盆栽；其他年紀照舊', () => {
  const d = { y: 2026, m: 12, d: 13 };
  for (const el of Object.keys(ELEMENT_ITEMS)) {
    const ys = { primary: el, secondary: el === '木' ? '火' : '木' };
    const of = (room) => by(storyOf(castByTime(WHEN), 'work', { extra: { who: '小芽', ys, items: ELEMENT_ITEMS[el], walk: walkDirs(ys, d), ...(room && { room }) } })).開運.text;
    const tot = of(totRoom(el));
    assert.ok(tot.endsWith(`；孩子的房間用${totRoom(el)}。`), tot);
    assert.equal(totBad(tot), null, tot);
    assert.ok(of('').endsWith(`；桌上可以放${ELEMENT_ITEMS[el].desk.split('、')[0]}。`), el);
  }
});
