// 綜合解讀與多胞胎：七個面向、共同點統計、紫微借宮、沒有時間或性別時也能用。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReading, rotateZiwei, twinsInfo, dominantShishen, PALACE_SEQ } from '../js/core/reading.js';
import { buildBazi, liunian } from '../js/core/bazi.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { CHENGGU_PLAIN, SEAL_TAGS, TAGS, SIGN_DETAIL } from '../js/core/reading-texts.js';
import { BLOOD, BLOOD_TYPES, bloodMatch } from '../js/core/blood.js';

const INPUT = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const TODAY = { y: 2026, m: 11, d: 24 };
const natal = buildNatal(INPUT);
const bazi = buildBazi(INPUT, { gender: '男', today: TODAY });
const ziwei = buildZiwei(INPUT, { gender: '男', at: TODAY });

test('完整資料：七個面向都有內容，每點都標出系統', () => {
  const r = buildReading({ natal, bazi, ziwei, birth: INPUT.date, maya: computeMaya(INPUT.date), today: TODAY, gender: '男' });
  assert.deepEqual(r.areas.map((a) => a.id), ['personality', 'career', 'wealth', 'love', 'health', 'social', 'year']);
  for (const a of r.areas) {
    assert.ok(a.points.length >= 2, `${a.title} 至少兩個系統`);
    assert.ok(a.points.every((p) => p.system && p.text && !p.text.includes('undefined')), a.title);
  }
  const systems = new Set(r.areas.flatMap((a) => a.points.map((p) => p.system)));
  for (const s of ['占星', '八字', '紫微', '生命靈數', '瑪雅']) assert.ok(systems.has(s), s);
});

test('共同點：至少兩個系統一致才算，並附上來源', () => {
  const r = buildReading({ natal, bazi, ziwei, birth: INPUT.date, today: TODAY, gender: '男' });
  for (const t of r.traits) {
    assert.ok(t.count >= 2);
    // 算的是「幾個系統」：同一個系統說兩句（太陽、上升都說有主見）只算一個
    assert.equal(new Set(t.systems).size, t.count);
    assert.ok(t.sources.length >= t.count);
    assert.ok(new Set(t.sources.map((s) => s.split('：')[0].split(' ')[0])).size >= 2, '要來自不同系統');
  }
  assert.ok(r.areas[0].summary.includes('至少兩個系統一致'));
});

test('沒有出生時間、沒有性別：不出錯，紫微與上升略過', () => {
  const input = { ...INPUT, time: null };
  const n = buildNatal(input);
  const b = buildBazi(input, { today: TODAY });
  const r = buildReading({ natal: n, bazi: b, ziwei: null, birth: input.date, today: TODAY });
  assert.ok(r.areas.every((a) => a.points.every((p) => p.system !== '紫微')));
  assert.ok(r.areas[0].points.length >= 3);
});

test('健康（八字）：含藏干一樣少時，最弱的是實際份量更輕的五行（只藏在地支餘氣的木），不是照順序挑到火', () => {
  const input = { date: { y: 1976, m: 4, d: 19 }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null };
  const b = buildBazi(input, { gender: '女', today: TODAY });
  assert.equal(b.wuxing.withHidden.木, b.wuxing.withHidden.火);
  const r = buildReading({ bazi: b, birth: input.date, today: TODAY, gender: '女' });
  const text = r.areas.find((a) => a.id === 'health').points.find((p) => p.system === '八字').text;
  assert.match(text, /最弱「木」/);
});

test('十神分組：找出最多的一組', () => {
  const d = dominantShishen(bazi);
  assert.ok(['比劫', '食傷', '財', '官殺', '印'].includes(d.group));
  assert.ok(d.value >= Math.max(...Object.values(d.score)));
});

test('多胞胎借宮：老二以兄弟宮當命宮，宮名整圈輪轉', () => {
  const r = rotateZiwei(ziwei, 1);
  const oldSibling = ziwei.palaces.find((p) => p.name === '兄弟');
  const newMing = r.palaces.find((p) => p.name === '命宮');
  assert.equal(newMing.index, oldSibling.index);
  assert.equal(newMing.originalName, '兄弟');
  assert.deepEqual([...new Set(r.palaces.map((p) => p.name))].sort(), [...PALACE_SEQ].sort());
  // 遷移宮派：老二用遷移宮
  const t = rotateZiwei(ziwei, 6);
  assert.equal(t.palaces.find((p) => p.name === '命宮').originalName, '遷移');
});

test('多胞胎說明：一樣與不一樣的地方都講清楚', () => {
  const first = twinsInfo({ birthOrder: 1, natal, hasTime: true });
  assert.equal(first.shift, 0);
  const second = twinsInfo({ birthOrder: 2, natal, hasTime: true });
  assert.equal(second.shift, 1);
  assert.ok(second.lines.some((l) => l.includes('兄弟')));
  const travel = twinsInfo({ birthOrder: 2, natal, hasTime: true, method: 'travel' });
  assert.equal(travel.shift, 6);
  const third = twinsInfo({ birthOrder: 3, hasTime: false });
  assert.equal(third.shift, 2);
  assert.ok(third.lines.some((l) => l.includes('沒有填出生時間')));
  assert.equal(twinsInfo({ birthOrder: 0 }), null);
});

test('多胞胎的瑪雅曆：加上各自的出生時分後結果不同，解讀寫明有加', () => {
  const plain = computeMaya(INPUT.date);
  const older = computeMaya(INPUT.date, { h: 6, mi: 20 });
  const younger = computeMaya(INPUT.date, { h: 6, mi: 35 });
  assert.equal(plain.twin, false);
  assert.equal(older.twin, true);
  // 1990+8+15=2013 → 6；加 6 時 20 分 → 2039 → 14；加 6 時 35 分 → 2054 → 11
  assert.deepEqual([plain, older, younger].map((m) => m.items.find((x) => x.key === 'D').value), [6, 14, 11]);
  const line = (maya) => buildReading({ natal, bazi, ziwei, birth: INPUT.date, maya, today: TODAY, gender: '男', birthOrder: 2 })
    .areas.find((a) => a.id === 'personality').points.find((pt) => pt.system === '瑪雅' && pt.text.startsWith('瑪雅密碼')).text;
  assert.match(line(older), /已把出生時分加進計算/);
  assert.doesNotMatch(line(plain), /出生時分/);
});

test('稱骨白話：21～72 兩都有', () => {
  for (let w = 21; w <= 72; w += 1) assert.ok(CHENGGU_PLAIN[w] && CHENGGU_PLAIN[w].includes('現代看法'), String(w));
});

test('血型：四型文字齊全、配對不分順序；解讀列入共同點投票並標明流行文化，沒填就不出現', () => {
  for (const t of BLOOD_TYPES) {
    for (const k of ['personality', 'strengths', 'watch', 'work', 'love', 'stress', 'cope', 'advice']) assert.ok(BLOOD[t][k].length > 8, `${t} ${k}`);
    assert.ok(BLOOD[t].jobs.length >= 5 && BLOOD[t].tags.length === 2);
  }
  for (const a of BLOOD_TYPES) {
    for (const b of BLOOD_TYPES) {
      const m = bloodMatch(a, b);
      assert.ok(m && m.text.length > 10, `${a}×${b}`);
      assert.equal(m.text, bloodMatch(b, a).text);
    }
  }
  assert.equal(bloodMatch('A', ''), null);
  assert.equal(bloodMatch('C', 'A'), null);
  const base = { natal, bazi, ziwei, birth: INPUT.date, maya: computeMaya(INPUT.date), today: TODAY, gender: '男' };
  const r = buildReading({ ...base, bloodType: 'AB' });
  assert.ok(r.ranked.some((t) => t.sources.includes('血型 AB 型（流行文化）')));
  for (const id of ['personality', 'career', 'love', 'health']) assert.ok(r.areas.find((a) => a.id === id).points.some((p) => p.system === '血型'), id);
  const none = buildReading({ ...base, bloodType: '' });
  assert.ok(!none.areas.some((a) => a.points.some((p) => p.system === '血型')));
});

test('紫微：命宮以外的宮不再套命宮的個性；上升用自己的文案；瑪雅 D、E 同一個詞只講一次', async () => {
  const { ZIWEI_STARS, RISING_TEXT, mutagenIn } = await import('../js/core/reading-texts.js');
  const r = buildReading({ natal, bazi, ziwei, birth: INPUT.date, maya: computeMaya(INPUT.date), today: TODAY, gender: '男' });
  const social = r.areas.find((a) => a.id === 'social').points.filter((p) => p.system === '紫微').map((p) => p.text).join('');
  assert.match(social, /這些特質會表現在/);
  for (const [name, t] of Object.entries(ZIWEI_STARS)) assert.ok(!social.includes(t.ming), `${name} 的命宮文案出現在交友、遷移宮`);
  const personality = r.areas.find((a) => a.id === 'personality').points.map((p) => p.text).join('');
  assert.ok(RISING_TEXT.some((t) => personality.includes(t)));
  assert.match(mutagenIn('化忌', '疾厄'), /^化忌在疾厄：身體狀況/);
  // D 和 E 同一個詞：1950 年代～2025 年出生的人大多如此
  const { MAYA_KEYWORD_TEXT } = await import('../js/core/reading-texts.js');
  const kw = Object.keys(MAYA_KEYWORD_TEXT)[0];
  const maya = { ...computeMaya(INPUT.date), twin: false };
  maya.items = maya.items.map((x) => (x.key === 'D' || x.key === 'E' ? { ...x, keyword: kw } : x));
  const same = buildReading({ natal, bazi, ziwei, birth: INPUT.date, maya, today: TODAY, gender: '男' });
  const mayaText = same.areas.flatMap((a) => a.points).filter((p) => p.system === '瑪雅').map((p) => p.text).join('');
  assert.match(mayaText, /表象 D 和小宇宙 E 都是/);
  assert.equal(mayaText.split(`${kw}（`).length - 1, 1);
});

test('瑪雅銀河印記：參加共同點統計，個性、事業、人際、今年各一點；瑪雅密碼標明是另一套算法', () => {
  const r = buildReading({ natal, bazi, ziwei, birth: INPUT.date, maya: computeMaya(INPUT.date), today: TODAY, gender: '男' });
  const maya = (id) => r.areas.find((a) => a.id === id).points.filter((p) => p.system === '瑪雅').map((p) => p.text);
  // 1990/8/15＝KIN 109 超頻紅月：支持超頻白狗、挑戰超頻藍風暴；2026/11/24 的流年從 2026/8/15 起＝KIN 249 月亮紅月
  assert.match(maya('personality')[0], /^銀河印記 KIN 109「超頻紅月」：情感細膩.*調性「超頻」的關鍵是光芒/);
  assert.match(maya('personality')[1], /^瑪雅密碼（另一套算法）：/);
  assert.deepEqual(maya('career'), ['紅月的天賦：同理心強，能撫平別人的情緒，也能帶動改變。']);
  assert.match(maya('social')[0], /支持位是超頻白狗（愛、忠誠、心）.*挑戰位是超頻藍風暴/);
  // 國曆這一年有兩個流年印記，生日前後各寫一個（V2 X3，細節在 year-parts.test.js）
  assert.match(maya('year')[0], /^流年印記 8\/14 以前是 KIN 144「磁性黃種子」：.+8\/15 起是 KIN 249「月亮紅月」：關鍵字「淨化、流動、宇宙之水」，常問自己：擋在前面的是什麼？$/);
  const sources = r.ranked.flatMap((t) => t.sources);
  assert.equal(sources.filter((s) => s === '瑪雅：銀河印記超頻紅月').length, SEAL_TAGS[9].length);
  // 還沒過今年生日：一樣兩個都寫，不因為哪天打開而不同
  const before = buildReading({ birth: INPUT.date, today: { y: 2026, m: 8, d: 14 } });
  assert.match(before.areas.find((a) => a.id === 'year').points.find((p) => p.system === '瑪雅').text, /^流年印記 8\/14 以前是 KIN 144.+8\/15 起是 KIN 249/);
});

test('20 個圖騰都對到兩個存在的特質；多胞胎說明寫明銀河印記一樣、瑪雅密碼加時分', () => {
  for (let n = 1; n <= 20; n += 1) {
    assert.equal(SEAL_TAGS[n].length, 2, String(n));
    for (const t of SEAL_TAGS[n]) assert.ok(TAGS[t], `${n}：${t}`);
  }
  const lines = twinsInfo({ birthOrder: 1 }).lines.join('');
  assert.match(lines, /稱骨、瑪雅銀河印記通常完全一樣/);
  assert.match(lines, /瑪雅密碼（另一套算法）會把出生的時與分加進去計算/);
});

// ── 看孩子、看長輩時「各系統怎麼說」的事業、財運、感情、人際、今年（2026-12-18 第十五輪）
// 以前看六歲的小寶（虛構）寫「適合的方向：業務、公關…」「正財型：穩定收入、專業加值與長期理財最適合你」
// 「貴人常出現在你願意主動交流、分享專業的場合」「沖太歲：…重大變動先規劃」；十五歲的小安寫「投資、副業這類機會比一般人多」
// 「留意衝動消費、借貸與合夥的金錢往來」；八十一歲的阿嬤寫「主要還是靠正職與累積」「責任、考核與升遷相關的事變多」
// 「工作與兄弟同儕方面小人或誤會」「投資理財記得設停損」「在感情裡：人緣好、選擇多，專一是功課」。
// 解惑選這個人時，命盤那一段引的就是這裡的第一行和前幾點。判斷不變（哪幾個特質、正財或偏財、十神、沖哪一柱），只換講法。
const AT = { y: 2026, m: 12, d: 24 };
const readingOf = (date, time, gender, at = AT) => {
  const input = { date, time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  return buildReading({ natal: buildNatal(input), bazi: buildBazi(input, { gender, today: at }), ziwei: buildZiwei(input, { gender, at }), birth: date, maya: computeMaya(date), today: at, gender });
};
const areaOf = (r, id) => r.areas.find((a) => a.id === id);
const pointOf = (r, id, re) => areaOf(r, id).points.find((p) => re.test(p.text))?.text;
const seen = (r) => ['career', 'wealth', 'love', 'social', 'year'].flatMap((id) => [areaOf(r, id).summary, ...areaOf(r, id).points.map((p) => p.text)]).join('\n');

test('看孩子（6 歲的小寶、15 歲的小安）：事業、財運、感情標明是長大以後，人際、今年講讀書與家人（第十五輪）', () => {
  const bao = readingOf({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男');
  const an = readingOf({ y: 2011, m: 9, d: 9 }, { h: 8, mi: 0 }, '女');
  // 哪幾類工作、正財或偏財：判斷照舊，只標明是將來的事
  assert.equal(areaOf(bao, 'career').summary, '將來適合的工作方向：業務、公關、服務、需要人脈的工作；穩定、能長期累積的領域（財務、行政、工程）；教育、醫療、照顧、人資這類助人的工作。');
  assert.equal(areaOf(bao, 'wealth').summary, '長大後的財運：正財型，穩定收入、專業加值與長期累積最適合；現在先把存錢的習慣養好。');
  assert.equal(areaOf(an, 'wealth').summary, '長大後的財運：偏財有緣，本業以外的機會（獎金、副業、投資）比一般人多；現在先從零用錢學存錢、不亂花。');
  assert.equal(areaOf(bao, 'love').summary, '長大後的感情：人緣好、選擇多，專一是功課；慢熱但重承諾，一旦認定就很穩；很會照顧人，也別忘了讓自己被照顧。');
  assert.equal(areaOf(bao, 'social').summary, '貴人常出現在你願意主動交流、分享所學的場合（班上、社團、營隊）。');
  // 今年：十神、太歲、沖哪一柱照算，講法和人生時間軸的流年細節同一套
  assert.equal(pointOf(bao, 'year', /^2026 流年/), '2026 流年 丙午 是你的「偏印」年：想像力豐富、愛鑽研，適合學新東西；留意想太多或孤單感。');
  assert.equal(pointOf(bao, 'year', /太歲/), '今年沖太歲：民俗上會安太歲；重點是凡事多一分謹慎，家人多陪伴、多照應。');
  assert.equal(pointOf(an, 'year', /^2026 流年/), '2026 流年 丙午 是你的「劫財」年：好勝心強，和同學、兄弟姊妹容易比較、競爭；零用錢容易亂花。');
  assert.equal(pointOf(an, 'year', /日柱/), '流年午與日柱卯相破：自己的生活與心情方面計畫容易被打亂，重要事多確認。');
  // 這十年的大運也照年紀講
  assert.equal(pointOf(an, 'career', /^目前大運/), '目前大運 戊戌（2021–2030）是「傷官」運：想表現、點子多，有利創作和上台；說話比較直，面對老師和規定時多留一分餘地。');
  for (const r of [bao, an]) assert.doesNotMatch(seen(r), /升遷|借貸|合夥|停損|重大變動先規劃|分享專業|工作與兄弟同儕|自己與伴侶|長期理財最適合你/);
});

test('看長輩（64 歲的媽媽、81 歲的阿嬤）：事業講擅長的領域、錢講積蓄、感情不假設有沒有伴，今年不講工作同儕和停損（第十五輪）', () => {
  const mom = readingOf({ y: 1962, m: 11, d: 20 }, { h: 9, mi: 0 }, '女');
  const ama = readingOf({ y: 1945, m: 2, d: 2 }, { h: 7, mi: 0 }, '女');
  assert.equal(areaOf(ama, 'career').summary, '擅長的領域：業務、公關、服務、需要人脈的工作；創意、設計、內容、表演這類表達型工作；有變化、能移動的工作（業務、旅遊、新創）。想找點事做（兼差、志工、幫家裡的忙），挑這一類最順手。');
  assert.equal(pointOf(ama, 'career', /^目前大運/), '目前大運 己巳（2024–2033）是「正官」運：在家裡、社區被倚重，受人敬重；按部就班最順。');
  assert.equal(areaOf(ama, 'wealth').summary, '正財型：退休金、存款這類穩定、可預期的錢最適合，守穩比投機好。');
  // 命盤財運那一句和今日偏財的依據同一張換字表（age.js）
  assert.equal(pointOf(ama, 'wealth', /^命盤裡/), '命盤裡有偏財星，但不算多：偏財偶爾有，主要還是靠積蓄與穩定的收入。日主「壬水」偏弱：錢的事量力而為，先把身體顧好，機會來了才接得住。');
  assert.equal(pointOf(mom, 'wealth', /^命盤裡/), '命盤裡有偏財星，但不算多：偏財偶爾有，主要還是靠積蓄與穩定的收入。日主「壬水」身強，撐得起財星，屬於「身能擔財」：機會來時接得住。');
  // 感情：特質照舊，不講挑對象（和老師卡同一套）
  assert.equal(areaOf(ama, 'love').summary, '感情裡：「人緣好、善交際」「有創意、愛表達」「愛冒險、求變化」。常和另一半一起出門走走、聊聊心情；一個人的，多和老朋友來往。');
  assert.equal(areaOf(ama, 'social').summary, '貴人常出現在你願意主動交流、分享經驗的場合。');
  assert.equal(pointOf(mom, 'year', /^2026 流年/), '2026 流年 丙午 是你的「偏財」年：人緣好、活動多，意外之財來得快也去得快；不熟的投資、借貸不碰。');
  assert.equal(pointOf(mom, 'year', /年柱/), '流年午與年柱寅半合：家族與大環境方面同氣相助，容易得到支持。');
  assert.equal(pointOf(ama, 'year', /月柱/), '流年午與月柱丑相害：兄弟朋友與手上的事方面小人或誤會，溝通要清楚。');
  for (const r of [mom, ama]) assert.doesNotMatch(seen(r), /正職|升遷|停損|工作與兄弟同儕|分享專業|專一是功課|求財前|長期理財最適合你|機會財與人脈帶來收入/);
});

test('上班年紀（36 歲的王小明）照原句：第十五輪只換孩子、長輩的講法', () => {
  const r = buildReading({ natal, bazi, ziwei, birth: INPUT.date, maya: computeMaya(INPUT.date), today: AT, gender: '男' });
  assert.match(areaOf(r, 'career').summary, /^適合的方向：/);
  assert.match(areaOf(r, 'wealth').summary, /^(偏財有緣：除了本業|正財型：穩定收入、專業加值與長期理財最適合你)/);
  assert.match(areaOf(r, 'love').summary, /^在感情裡：/);
  assert.equal(areaOf(r, 'social').summary, '貴人常出現在你願意主動交流、分享專業的場合。');
  assert.match(pointOf(r, 'year', /太歲/), /^今年值太歲、刑太歲：民俗上會安太歲；重點是凡事多一分謹慎，重大變動先規劃。$/);
  const [ln] = liunian(bazi, [2026]);
  assert.equal(pointOf(r, 'year', /^2026 流年/), `2026 流年 ${ln.ganzhi} 是你的「${ln.shishen}」年：${ln.shishenText}`);
});

test('立春前看的是月曆上的今年的流年（點明 2 月初立春起），「今年」那幾句和事業、財運一樣照今年幾歲講（第十五輪；第五十三輪改）', () => {
  // 第十五輪原本排上一年（立春前還是 2025 乙巳），講法照那一年的年紀；第五十三輪改成這一區的標題「2026 年重點」
  // 是哪一年就排哪一年的流年（tests/reading-calendar-year.test.js），講法照那一年的年紀這條不變
  const at = { y: 2026, m: 1, d: 20 };
  const mar = { y: 2026, m: 3, d: 1 };
  // 虛構：2008/3/3 生，今年 18 歲：事業照大人講，2026 流年也照大人講（不再是 2025 那一年 17 歲的讀書與同學）
  const teen = readingOf({ y: 2008, m: 3, d: 3 }, { h: 10, mi: 0 }, '女', at);
  assert.match(areaOf(teen, 'career').summary, /^適合的方向：/);
  assert.equal(pointOf(teen, 'year', /^流年午與月柱寅半合/), '流年午與月柱寅半合：工作與兄弟同儕方面同氣相助，容易得到支持。');
  assert.equal(pointOf(teen, 'year', /^2026 流年/), '2026 流年 丙午（2 月初立春起）是你的「偏財」年：機會財與人脈帶來收入的機會增加，投資理財記得設停損。');
  // 虛構：1966/6/6 生，今年 60 歲：事業照長輩講，2026 流年也照長輩講
  const sixty = readingOf({ y: 1966, m: 6, d: 6 }, { h: 9, mi: 0 }, '男', at);
  assert.match(areaOf(sixty, 'career').summary, /^擅長的領域：/);
  assert.equal(pointOf(sixty, 'year', /^2026 流年/), '2026 流年 丙午（2 月初立春起）是你的「比肩」年：親友之間的來往變多，各有主見，借錢、分攤的事先講清楚。');
  assert.equal(pointOf(sixty, 'year', /太歲/), '今年值太歲、刑太歲：民俗上會安太歲；重點是凡事多一分謹慎，重大決定和家人商量。');
  // 上一年的流年整區都不出現；拿掉「2 月初立春起」以後和立春後看一字不差
  for (const [d, t] of [[{ y: 2008, m: 3, d: 3 }, { h: 10, mi: 0, g: '女' }], [{ y: 1966, m: 6, d: 6 }, { h: 9, mi: 0, g: '男' }]]) {
    const jan = readingOf(d, { h: t.h, mi: t.mi }, t.g, at);
    const after = readingOf(d, { h: t.h, mi: t.mi }, t.g, mar);
    const bz = (r) => areaOf(r, 'year').points.filter((p) => p.system === '八字').map((p) => p.text);
    assert.doesNotMatch(JSON.stringify(areaOf(jan, 'year')), /乙巳|2025 流年|流年巳/);
    assert.deepEqual(bz(jan).map((x) => x.replace('（2 月初立春起）', ' ')), bz(after));
  }
});

test('占星木星（貴人）和第二宮（金錢）那兩句讀得通：不再把「適合……的工作」整句塞進引號（第十六輪）', () => {
  // 以前：「木星（幸運與貴人）在摩羯座：好運常來自「適合管理、制度與長期經營的工作」相關的人與機會。」
  // 「第二宮（金錢）在獅子座：賺錢方式偏向「適合能被看見、需要領導力的位置」。」（虛構的小寶，所有年紀都一樣）
  const bao = readingOf({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男');
  assert.equal(pointOf(bao, 'social', /^木星/), '木星（幸運與貴人）在摩羯座：好運和貴人常和「管理、制度、長期經營」這類事一起出現。');
  assert.equal(pointOf(bao, 'wealth', /^第二宮/), '第二宮（金錢）在獅子座：賺錢方式偏向「表現、帶頭、被看見」這一類。');
  // 12 個星座都有自己的一串（短詞，不帶「適合」「工作」），兩句都用得上
  assert.equal(SIGN_DETAIL.length, 12);
  assert.equal(new Set(SIGN_DETAIL.map((s) => s.field)).size, 12);
  for (const s of SIGN_DETAIL) assert.match(s.field, /^[^「」，。；]+(、[^「」，。；、]+)+$/, s.field);
  for (const s of SIGN_DETAIL) assert.doesNotMatch(s.field, /適合|工作|的$/, s.field);
});
