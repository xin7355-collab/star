// 老師口吻的自動檢查（2026-12-12 使用者：「要像真的算命老師還有命理老師說的口吻一樣，要專業還有明確簡單」）。離線可跑。
// 規則在 scripts/copy-rules.mjs：單元測試的 lintMaster 和文案稽核 E 類共用同一份。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceProblems, VOICE_RULES, VOICE_BANNED, jargonIn, restated, RESTATE_MIN, restatedYear } from '../scripts/copy-rules.mjs';
import { analyze } from '../scripts/copy-audit.mjs';
import { natalSpan } from '../js/core/span.js';

const ids = (t) => voiceProblems(t).map((v) => v.id);

test('擋得到五種不像老師的寫法：猜測語、App 腔、解說算法、套版開場、不能學的話題', () => {
  assert.deepEqual(ids('老師看你的財運：可能會破財，各系統都這樣說'), ['hedge', 'app', 'opener']);
  for (const t of ['或許可以換工作', '似乎不太順', '這幾年比較容易存到錢', '說不定會遇到貴人']) assert.deepEqual(ids(t), ['hedge'], t);
  for (const t of ['兩個系統都說', '分數 72', '算出來是正財', '依命盤來看', '加減分之後', '看下面的建議']) assert.deepEqual(ids(t), ['app'], t);
  for (const t of ['看每一年的干支', '有沒有碰到太歲']) assert.deepEqual(ids(t), ['explain'], t);
  assert.equal(VOICE_RULES.length, 5);
  assert.ok(VOICE_RULES.includes(VOICE_BANNED), '不能學的話題要在共用規則裡：lintMaster 和文案稽核才都擋得到');
});

// 2026-12-13 口吻範本是真實的算命錄音：老師當面會講、App 不能學的話題（規範 teacher-voice.md「不能學的」）
test('不能學的話題：醫療飲食主張、投資擇時、生男生女、絕對斷言、貶低人、婚姻標籤、暗示花錢化解都擋', () => {
  for (const t of [
    '多吃豬油比較好',
    '這一年股市會崩盤，先賣掉',
    '明年生男的機會大',
    '後年一定結婚',
    '這段感情一定會成',
    '命中注定要離鄉',
    '做一場法事就能化解',
    '他就是媽寶，嫁了會辛苦',
    '這種命剋夫',
    '有問題再來找我',
  ]) assert.deepEqual(ids(t), ['banned'], t);
});

test('不能學的話題不誤擋：「不一定」、老師的命令句「一定要…」、講看醫生、講存錢和保險', () => {
  for (const t of [
    '感情不一定要急，緣分到了自然成',
    '理由正當可以出手，但一定要交給對的人負責',
    '重大決定一定先溝通',
    '不舒服就早點看醫生，定期健檢',
    '錢先存起來，保險買足再談投資',
    '準備要充足，拼一下就有',
  ]) assert.deepEqual(voiceProblems(t), [], t);
});

test('不誤擋：「不可能」、職業名稱裡的「系統」、老師常用的「容易」、具體的依據', () => {
  for (const t of [
    '不可能一步登天，一步一步來',
    '資訊系統工程師、系統管理員',
    '劫財年容易破財：不借錢、不作保',
    '2027（37 歲）丁未年沖你的日支：感情要多溝通',
    '八字、紫微同斷：你是正財命',
  ]) assert.deepEqual(voiceProblems(t), [], t);
});

test('文案稽核 E 類：只看老師解盤的斷語和重點，一般說明不管', () => {
  const card = (o) => ({ where: '測試', title: '卡', sections: [], why: [], glossary: [], text: '', verdict: [], points: [], ...o });
  const issues = analyze([
    card({ title: '老師卡', verdict: ['老師看你的感情：你可能比較慢熱。'], points: [{ claim: '感情運旺：2027（37 歲）', lines: ['為什麼各系統都提到紅鸞'] }] }),
    card({ title: '說明卡', text: '分數怎麼算：各系統加減分', sections: [{ head: '分數怎麼算', body: '各系統加減分後排序' }] }),
  ]).filter((x) => x.kind === 'E');
  assert.ok(issues.length >= 3, JSON.stringify(issues));
  assert.ok(issues.every((x) => x.card === '測試｜老師卡'), '說明卡的「分數」「各系統」不算老師口吻');
  assert.ok(issues.some((x) => x.text.includes('老師看你的感情')));
});

// 2026-12-13 使用者：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看，平時我要的是老師說的結果」
test('術語檢查：擋得到八字、紫微、占星、擇日、卦象的術語和日時月的干支', () => {
  assert.deepEqual(jargonIn('你是身強的甲木，忌神是金'), ['身強', '忌神']);
  assert.deepEqual(jargonIn('財帛宮化忌，三方四正有擎羊'), ['化忌', '三方四正', '擎羊']);
  assert.deepEqual(jargonIn('行運土星和本命金星成四分相'), ['行運', '本命', '四分相']);
  assert.deepEqual(jargonIn('今天辛酉日，黃道青龍值日'), ['辛酉日', '黃道']);
  assert.deepEqual(jargonIn('世爻臨官鬼，用神旬空'), ['世爻', '用神', '旬空']);
});

test('術語檢查不誤擋一般人聽得懂的字：八字、五行、太歲、流年、大運、黃道吉日、本命年、年的干支、卦名、動爻', () => {
  for (const t of [
    '八字五行缺水，今年犯太歲（值太歲），流年、大運都要留意',
    '黃道吉日宜辦事，11:00 是黃道吉時',
    '本命年多保守；丙午年（馬年）變動大',
    '本卦地天泰、變卦地澤臨，第三爻是動爻',
    '正財穩、偏財普通，財神在正東',
  ]) assert.deepEqual(jargonIn(t), [], t);
});

// 2026-12-13：老師叮嚀緊接在三行結論下面，把總結、結論再講一次（「虛歲 34–43 歲這 10 年走順運」「往上走；2027 年」）
test('看得到的地方同一句不講兩遍：restated 抓逐字重講 6 字以上；「」裡的名稱不算，數字算', () => {
  assert.equal(RESTATE_MIN, 6);
  assert.equal(restated('虛歲 34–43 歲這 10 年走順運：想做的大事趁現在做。', '現在這十年（虛歲 34–43 歲）是順的十年'), '虛歲3443歲', '同一段運連講兩次');
  assert.equal(restated('留下來往上走，2027 年開口爭取升遷。', '你宜留在「軟體工程師」，往上走；2027 年主改變。'), '往上走2027年', '標點不同也算同一句');
  assert.equal(restated('先拚「軟體開發及程式設計師」：方向定了就專心準備。', '你最合「軟體開發及程式設計師」。'), '', '點名「」裡的工作名是有意的');
  assert.equal(restated('今年好壞參半：大事多準備。', '2026 年（41 歲）好壞參半'), '', '短的共同字不算');
  assert.equal(restated('', '任何字'), '');
});

test('文案稽核 G 類：老師叮嚀重講總結或三行結論（標題和「怎麼做」）才算；和收起來的完整解讀重複不算', () => {
  const card = (o) => ({ where: '測試', title: '卡', sections: [], why: [], glossary: [], text: '', verdict: [], points: [], story: [], sum: [], sumDo: [], close: '', ...o });
  const issues = analyze([
    card({ title: '重講總結', verdict: ['你宜留在「軟體工程師」，往上走；2027 年主改變，是衝的年份。'], sum: ['天賦：專業技術型'], close: '留下來往上走，2027 年開口爭取升遷。' }),
    card({ title: '重講結論', verdict: ['你的命底子好。'], sum: ['現在這十年（虛歲 34–43 歲）是順的十年'], close: '虛歲 34–43 歲這 10 年走順運：想做的大事趁現在做。' }),
    // 12/13 收尾 3：置產的「怎麼做」和叮嚀都是「頭期款和緩衝金備好…」，只比標題抓不到
    card({ title: '重講怎麼做', verdict: ['你命無財庫，買房就是最好的強迫儲蓄。'], sum: ['未來 10 年沒有特別突出的置產年'], sumDo: ['以財務狀況為準：頭期款和緩衝金備好就可以看房。'], close: '房子慢慢看：頭期款和緩衝金備好再出手，不跟風。' }),
    card({ title: '沒重講', verdict: ['你宜留在「軟體工程師」，往上走；2027 年主改變，是衝的年份。'], sum: ['天賦：專業技術型'], sumDo: ['先把手上的專案做出成績。'], close: '2027 年開口爭取升遷；真的待不下去，「硬體研發工程師」也走得通。',
      points: [{ claim: '建議路線', lines: ['怎麼做2027 年開口爭取升遷，真的待不下去再說'] }] }),
  ]).filter((x) => x.kind === 'G');
  assert.deepEqual(issues.map((x) => x.card).sort(), ['測試｜重講怎麼做', '測試｜重講結論', '測試｜重講總結'].sort(), JSON.stringify(issues));
  assert.ok(issues.some((x) => x.text.includes('重講「往上走2027年」')), JSON.stringify(issues));
  assert.ok(issues.some((x) => x.text.includes('重講「頭期款和緩衝金備好」')), JSON.stringify(issues));
});

// #287（2026-12-15）：斷語下面緊接著就是三行結論。生命靈數斷語就是第一行結論、工作總評斷語「宜留在「軟體工程師」，往上走」
// 下一行又是「建議路線：留在「軟體工程師」，往上走」——斷語講總評、三行結論講細節，逐字重講 6 字以上就擋
test('文案稽核 I 類：斷語重講三行結論的標題或「怎麼做」才算；「」裡的字照算；叮嚀重複歸 G 類不歸這裡', () => {
  const card = (o) => ({ where: '測試', title: '卡', sections: [], why: [], glossary: [], text: '', verdict: [], points: [], story: [], sum: [], sumDo: [], close: '', ...o });
  const issues = analyze([
    card({ title: '重講標題', verdict: ['你宜留在「軟體工程師」，往上走；2027 年主改變，是衝的年份。'], sum: ['建議路線：留在「軟體工程師」，往上走'] }),
    card({ title: '重講怎麼做', verdict: ['你宜先兼職試做「街頭非餐飲小販」。'], sum: ['現在的工作：綜合 39'], sumDo: ['用兼職、打工或假日班試做「街頭非餐飲小販」一兩個月。'] }),
    // 拿掉「」再比：「」裡的特質名也是同一句（以前 restated 會把「」整段拿掉，這種抓不到）
    card({ title: '引號裡重講', verdict: ['你是「主動熱烈型」的人。'], sum: ['你是「主動熱烈型」：先開口的那一個'] }),
    card({ title: '沒重講', verdict: ['你天賦屬專業技術型，宜準備好再換到「AI 工程師」；2027 年主改變，是轉換的好時機。'],
      sum: ['現在的「會計」：綜合 27', '轉行也可以考慮：「硬體研發工程師」「軟體工程師」'], sumDo: ['到「你的選項比一比」和想做的工作並排比。'],
      close: '你宜準備好再換到「AI 工程師」。' }),
  ]).filter((x) => x.kind === 'I');
  assert.deepEqual(issues.map((x) => x.card).sort(), ['測試｜引號裡重講', '測試｜重講怎麼做', '測試｜重講標題'].sort(), JSON.stringify(issues));
  assert.ok(issues.some((x) => x.text.includes('重講「留在軟體工程師往上走」')), JSON.stringify(issues));
  assert.ok(issues.some((x) => x.text.includes('重講「試做街頭非餐飲小販」')), JSON.stringify(issues));
});

test('lintMaster：斷語重講三行結論要擋；那一點標 inVerdict（不進三行結論）就不算，完整解讀照樣有它', async () => {
  const { lintMaster } = await import('./helpers/copy-lint.js');
  const { pickTop } = await import('../js/ui/master.js');
  const pt = (claim, so, o) => ({ tone: 'info', claim, because: '這是測試用的原因說明，寫得夠長。', so, ...o });
  const card = (first) => ({ verdict: '你是主命數 5「自由冒險家」：好奇心強、愛嘗鮮。', closing: '慢慢來：先把一件事做到底。', points: [
    first, pt('人生功課：學會承諾', '答應的事寫下來，做完再接下一件。'), pt('適合的工作：常變化的', '挑能出差、接觸新東西的位子。'),
  ] });
  const dup = (r) => r.filter((t) => t.startsWith('斷語重講三行結論'));
  const main = pt('主命數 5「自由冒險家」', '把好奇心用在學新技能。');
  assert.equal(dup(lintMaster(card(main))).length, 1, '斷語就是第一行結論');
  assert.match(dup(lintMaster(card(main)))[0], /重講三行結論「主命數5自由冒險家」/);
  // 怎麼做也看得到（sumSo 優先）
  assert.equal(dup(lintMaster(card(pt('個性：好奇', '好奇心強、愛嘗鮮，挑常變化的工作。')))).length, 1, '斷語和怎麼做撞字也算');
  assert.deepEqual(dup(lintMaster(card(pt('個性：好奇', '好奇心強、愛嘗鮮，挑常變化的工作。', { sumSo: '挑常變化的工作。' })))), [], '三行結論用的是 sumSo');
  // 斷語講過的那一點標 inVerdict：三行結論跳過它，不算重講；它還在 points 裡（完整解讀照樣列）
  const said = card({ ...main, inVerdict: true });
  assert.deepEqual(dup(lintMaster(said)), []);
  assert.deepEqual(pickTop(said.points).map((p) => p.claim), ['人生功課：學會承諾', '適合的工作：常變化的']);
  assert.equal(said.points.length, 3);
});

test('lintMaster：叮嚀不重講三行結論看得到的「怎麼做」（有 sumSo 看 sumSo）；沒進三行結論的點不算', async () => {
  const { lintMaster } = await import('./helpers/copy-lint.js');
  const pt = (claim, so, o) => ({ tone: 'info', claim, because: '這是測試用的原因說明。', so, ...o });
  const m = (closing, first) => ({ verdict: '你命無財庫，買房就是最好的強迫儲蓄。', closing, points: [
    first, pt('第二點', '第二點的做法。'), pt('第三點', '第三點的做法。'), pt('第四點', '先存六個月的生活費當緩衝。'),
  ] });
  const dup = (r) => r.filter((t) => t.startsWith('老師叮嚀重講看得到的話'));
  const home = pt('未來 10 年沒有特別突出的置產年', '以財務狀況為準：頭期款和緩衝金備好就可以看房。');
  assert.equal(dup(lintMaster(m('房子慢慢看：頭期款和緩衝金備好再出手，不跟風。', home))).length, 1, '重講看得到的「怎麼做」要擋');
  assert.deepEqual(dup(lintMaster(m('房子不用急：不跟風、不硬撐，量力就好。', home))), []);
  // 三行結論用 sumSo（短版）：叮嚀講的只在完整解讀的 so 裡，看不到就不算重講
  const health = pt('身體要多照顧', '這幾年健康檢查、保險先安排好，作息正常、不過勞。', { sumSo: '保險先安排好，作息正常、不過勞。' });
  assert.deepEqual(dup(lintMaster(m('五行總會偏一邊：這幾年健康檢查排好，不舒服就早點看醫生。', health))), []);
  assert.equal(dup(lintMaster(m('五行總會偏一邊：保險先安排好，作息正常。', health))).length, 1, 'sumSo 也是看得到的字');
  // 第四點沒進三行結論（收在完整解讀裡）：重複不算
  assert.deepEqual(dup(lintMaster(m('先存六個月的生活費當緩衝：房子不用急。', home))), []);
});

// 2026-12-13 收尾截圖：逐字比對抓不到換句話說的重講——斷語「2026（36 歲）財運最旺」、三行結論「財運旺：2026（36 歲）…」，
// 叮嚀又說「今年財運就旺」；三行結論「2026 年（41 歲）好壞參半」，叮嚀又從「今年好壞參半：」講起
test('叮嚀不再判一次看得到的年份：restatedYear 抓同一子句裡「看得到的年份（今年算今年）＋好壞的字」；當做法的時間點、看不到的年份不算', () => {
  const seen = '你是正財命，錢要靠方法守；2026（36 歲）財運最旺。｜財運旺：2026（36 歲）、2027（37 歲）';
  assert.equal(restatedYear('今年財運就旺：拼一下就有，賺到的先存起來。', seen, 2026), '今年財運就旺', '「今年」算今年');
  assert.equal(restatedYear('2027 年（37 歲）考運轉旺：現在開始準備。', seen, 2026), '2027 年（37 歲）考運轉旺', '寫出年份的也算');
  assert.equal(restatedYear('今年好壞參半：順的事趁勢做。', '2026 年（41 歲）好壞參半', 2026), '今年好壞參半', '逐字只重了 4 個字，restated 抓不到的那種');
  assert.equal(restatedYear('今年拼一下就有：賺到的先存起來。', seen, 2026), '', '今年當做法的時間點，沒有再判一次');
  assert.equal(restatedYear('五行總會偏一邊，顧好「火」就好：2032 年（42 歲）前把健康檢查排好。', '身體要多照顧：2026（36 歲）、2032（42 歲）', 2026), '', '看得到的年份當期限也可以');
  assert.equal(restatedYear('想做的事趁今年做：2028 年（38 歲）起要開始守。', '2026 年（36 歲）整體偏順', 2026), '', '換運那一年三行結論沒寫，是新的話');
  assert.equal(restatedYear('2028 年（38 歲）就是你的好年：今年穩穩走。', '平穩年｜運勢最旺：2028（38 歲）', 2026), '2028 年（38 歲）就是你的好年');
  assert.equal(restatedYear('今年順：想做的事趁今年做。', '今年運勢順，宜主動爭取'), '今年順', '沒給今年是哪一年：「今年」和看得到的「今年」比');
  assert.equal(restatedYear('今年財運就旺：拼一下就有。', '2026（36 歲）財運最旺'), '', '沒給今年是哪一年，對不上寫出來的年份（lintMaster 要傳 year 才抓得到）');
  assert.equal(restatedYear('', '任何字', 2026), '');
});

test('文案稽核 H 類：叮嚀換句話再判一次看得到的年份才算；做法帶年份、看不到的年份不算', () => {
  const card = (o) => ({ where: '測試', title: '卡', sections: [], why: [], glossary: [], text: '', verdict: [], points: [], story: [], sum: [], close: '', year: 2026, ...o });
  const issues = analyze([
    card({ title: '財運再判一次', verdict: ['你是正財命；2026（36 歲）財運最旺。'], sum: ['財運旺：2026（36 歲）、2027（37 歲）'], close: '今年財運就旺：拼一下就有，賺到的先存起來。' }),
    card({ title: '今年再判一次', verdict: ['你命中最明顯的是「愛思考、會分析」。'], sum: ['2026 年（41 歲）好壞參半'], close: '今年好壞參半：順的事趁勢做，卡住的事先放慢。' }),
    card({ title: '只講做法', verdict: ['你是正財命；2026（36 歲）財運最旺。'], sum: ['財運旺：2026（36 歲）、2027（37 歲）'], close: '今年拼一下就有：賺到的先存起來。' }),
    card({ title: '新的年份', verdict: ['你命中最明顯的是「愛思考、會分析」。'], sum: ['2026 年（36 歲）整體偏順'], close: '想做的事趁今年做：2028 年（38 歲）起要開始守。' }),
  ]).filter((x) => x.kind === 'H');
  assert.deepEqual(issues.map((x) => x.card).sort(), ['測試｜今年再判一次', '測試｜財運再判一次'].sort(), JSON.stringify(issues));
  assert.ok(issues.some((x) => x.text.includes('再判一次「今年財運就旺」')), JSON.stringify(issues));
});

test('文案稽核 F 類：斷語、結論、怎麼做、老師說段落有術語才算；「為什麼」可以寫術語', () => {
  const card = (o) => ({ where: '測試', title: '卡', sections: [], why: [], glossary: [], text: '', verdict: [], points: [], story: [], ...o });
  const issues = analyze([
    card({ title: '有術語', verdict: ['你身弱，要補印星'], points: [{ claim: '忌神年要小心', lines: ['為什麼這一年是七殺年', '怎麼做走喜用方位'] }], story: ['順的地方：今天流日合日支'] }),
    card({ title: '術語只在為什麼', verdict: ['今年工作有變動'], points: [{ claim: '換工作的機會多', lines: ['為什麼今年是傷官年、七殺透出', '怎麼做先存半年生活費'] }] }),
  ]).filter((x) => x.kind === 'F');
  const hits = issues.map((x) => x.text.match(/術語「(.+?)」/)[1]);
  assert.deepEqual(hits.sort(), ['印星', '喜用', '忌神', '日支', '流日', '身弱'].sort(), JSON.stringify(issues));
  assert.ok(issues.every((x) => x.card === '測試｜有術語'), '術語只寫在「為什麼」的卡不算');
});

// 「搭配看」的說明在「看完整解讀」外面，也是看得到的字（12/13 量畫面時，八字卡露出「用喜用五行挑行業和工作環境」）
test('文案稽核 F 類和 lintMaster 都看「搭配看」的說明', async () => {
  const card = (o) => ({ where: '測試', title: '卡', sections: [], why: [], glossary: [], text: '', verdict: [], points: [], story: [], ...o });
  const issues = analyze([card({ title: '八字', combos: ['用喜用五行挑行業和工作環境', '家裡、辦公桌照對你有幫助的五行擺'] })]).filter((x) => x.kind === 'F');
  assert.deepEqual(issues.map((x) => x.text.match(/術語「(.+?)」/)[1]), ['喜用']);
  const { lintMaster } = await import('./helpers/copy-lint.js');
  const m = {
    verdict: '你是正財命，錢靠本業穩穩累積。',
    points: [
      { ...natalSpan(), claim: '守財要靠方法', tone: 'info', because: '八字財星不透干，錢不會自己留下來，要有固定的存法。', so: '薪水一進來先轉存兩成。' },
      { ...natalSpan(), claim: '本業最穩', tone: 'good', because: '正財坐月令旁，薪水型收入最可靠，兼差容易分心。', so: '先把專業做深。' },
    ],
    combos: [{ label: '人生時間軸', why: '大限、流年哪幾年要注意', go: [] }],
  };
  assert.ok(lintMaster(m).some((p) => p.includes('大限')), '搭配看的「大限」要擋');
  m.combos[0].why = '每十年的運勢，和哪幾年要注意';
  assert.deepEqual(lintMaster(m), []);
});
