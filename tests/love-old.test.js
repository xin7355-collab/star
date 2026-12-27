// 長輩的感情講法（第二十三輪）：人生專題感情、綜合解讀感情區的八字與紫微那兩行、老師卡魅力特質的做法與功課。
// 六十歲以上的感情就是現在：不寫想認識人、告白、談婚嫁、挑對象、單身的怎麼找；判斷（哪一型、幾個配偶星、好年份、吉凶）照算，只換講法。
// 2026-12-18 用虛構的人重現：阿嬤（1945/2/2 07:00 女，81 歲）、外婆（1953/10/15 09:00 女，73 歲）、阿公（1948/6/6 14:00 男，78 歲）
// 寫「想認識人、告白、談婚嫁排在這幾年」「選對人比早結婚重要」「找個性互補的人」「女生容易遇到強勢的另一半」「需要聊得來的對象」
// 「（喜事、桃花的星）」「照自己的步調交往」「晚一點定下來」「單身的多出去走走，有伴的把下一步談定」。
// 下面的例子都是虛構的生日（1936 年前後出生的長輩、2009 年生的孩子、王小明 1990/8/15 06:20 男）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicContext, buildTopic } from '../js/core/topics.js';
import { OLD_TOPIC } from '../js/core/topics-texts.js';
import { TAGS, ZIWEI_STARS, zwStar, tagLove, palaceText, PALACE_TEXT } from '../js/core/reading-texts.js';
import { buildReading } from '../js/core/reading.js';
import { synthesize } from '../js/core/synthesis.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const TODAY = { y: 2026, m: 12, d: 18 };
// 同一張 1936 年生的盤放到 1990 年看（54 歲，上班年紀）：判斷一樣，講法是大人的
const AT_1990 = { y: 1990, m: 12, d: 18 };
const table = yearMutagenTable();
// 長輩看不寫的話：挑對象、認識人、婚嫁、單身怎麼找、桃花。「命帶桃花（年柱，主人緣和吸引力）」是神煞名、括號已經白話，先拿掉再查
const OLD_BAD = /談婚嫁|告白|想認識人|定下來|曖昧|年紀焦慮|下一步談定|早結婚|找個性互補|交往|桃花|來得比較晚|選擇多|年紀差距大|能一起闖的伴|同樣獨立的伴|有伴之後|聊得來的對象|容易遇到強勢|門當戶對|靠個人魅力|功課是受歡迎/;
const clean = (t) => t.replace(/命帶桃花（[^）]*）/g, '');

const inputOf = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
/** 排一個人的盤：綜合解讀（R）和人生專題用的資料（C）；沒有性別時不排紫微（畫面上也是） */
function chartOf(I, gender, today = TODAY) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today });
  const ziwei = gender ? buildZiwei(I, { gender, at: today }) : null;
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today, gender });
  const C = topicContext({ bazi, ziwei, natal, reading: R, gender, today, table: ziwei ? table : null, lifePath: R.lifePathNumber });
  return { R, C };
}
const loveOf = (C, name = '阿嬤') => buildTopic('love', C, { name });
/**
 * 同一份資料當上班年紀看（大人的對照組）：年紀段換成上班年紀，出生年也挪到今年 40 歲。第三十八輪起年份那一段照那一年的年紀講，
 * 只換年紀段的話，長輩的 10 年都在 60 歲以後，年份還是照長輩講，對照不出大人的講法。盤和每一年的好壞不動（紅鸞看立春年 pillarYear）
 */
const asAdult = (C) => ({ ...C, life: 'work', bazi: C.bazi && { ...C.bazi, birthYear: C.thisYear - 40 } });
const textsOf = (m) => [m.badge, m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.because, p.so])].filter(Boolean);
const amountOf = (m) => m.points.find((p) => /配偶星，代表伴侶的字/.test(p.because));
const wifeOf = (m) => m.points.find((p) => p.because.startsWith('紫微管感情的夫妻宮'));
const areaLine = (R, system) => R.areas.find((a) => a.id === 'love').points.find((p) => p.system === system).text;
const noDot = (s) => s.replace(/。$/, '');

test('長輩的感情文字表：每一句都過口吻檢查、不寫挑對象的話；換掉的星只有這六顆；夫妻宮說明講相處', () => {
  const O = OLD_TOPIC.love;
  const all = [...Object.values(O.style).flatMap((s) => [s.label, s.fix]), ...Object.values(O.amountClaim), ...Object.values(O.amountSo),
    O.clashSo, O.starBad, O.dayBad, O.xi, O.good, O.next, ...Object.values(O.closing)].filter(Boolean);
  for (const t of all) {
    assert.doesNotMatch(t, OLD_BAD, t);
    assert.deepEqual(voiceProblems(t), [], t);
  }
  const stars = Object.keys(ZIWEI_STARS);
  assert.deepEqual(stars.filter((s) => zwStar(s, 'love', 'old') !== ZIWEI_STARS[s].love), ['天機', '太陽', '貪狼', '天相', '天梁', '七殺']);
  for (const s of stars) {
    assert.doesNotMatch(zwStar(s, 'love', 'old'), OLD_BAD, s);
    assert.deepEqual(voiceProblems(zwStar(s, 'love', 'old')), [], s);
    // 孩子的夫妻宮講的是長大以後，大人、孩子都照原句
    assert.equal(zwStar(s, 'love', 'young'), ZIWEI_STARS[s].love, s);
    assert.equal(zwStar(s, 'love'), ZIWEI_STARS[s].love, s);
  }
  for (const t of Object.keys(TAGS)) assert.doesNotMatch(tagLove(t, 'old'), OLD_BAD, t);
  // 紫微工具點夫妻宮的宮位說明：長輩講和另一半的相處，不講「喜歡什麼樣的人」；大人照原句
  assert.equal(palaceText('夫妻', 'old'), '感情與婚姻，也看你和另一半怎麼相處。');
  assert.equal(palaceText('夫妻', 'work'), PALACE_TEXT.夫妻);
  assert.match(PALACE_TEXT.夫妻, /喜歡什麼樣的人/);
});

test('人生專題感情，13 種愛的方式：長輩的徽章、斷語、每一點、叮嚀不寫挑對象的話，魅力的叫「魅力型」；判斷照算；大人照舊', () => {
  const { C } = chartOf(inputOf(1945, 2, 2, 7), '女');
  assert.equal(C.life, 'old');
  const changed = { verdict: [], so: [] };
  for (const tag of Object.keys(TAGS)) {
    // 只留這一型投票：金星、夫妻宮不投，個性的共同點只有這一項
    const one = { ...C, consensus: new Set([tag]), reading: { ...C.reading, signals: { ...C.reading.signals, loveStyle: [] } } };
    const old = loveOf(one);
    const adult = loveOf(asAdult(one));
    for (const t of textsOf(old)) assert.doesNotMatch(clean(t), OLD_BAD, `${tag}：${t}`);
    assert.deepEqual(lintMaster(old, { birthYear: 1945, year: TODAY.y }), [], tag);
    assert.equal(old.badge, tag === 'romance' ? '魅力型' : adult.badge, tag);
    assert.ok(old.verdict.startsWith(`阿嬤是「${old.badge}」：${tagLove(tag, 'old')}`), old.verdict);
    assert.ok(adult.verdict.startsWith(`阿嬤是「${adult.badge}」：${TAGS[tag].love}`), adult.verdict);
    // 判斷照算：每一點的吉凶、哪幾點進三行結論、年份都一樣，只有字不同
    assert.deepEqual(old.points.map((p) => [p.tone, !!p.top, !!p.inVerdict]), adult.points.map((p) => [p.tone, !!p.top, !!p.inVerdict]), tag);
    assert.deepEqual(old.years, adult.years, tag);
    if (old.verdict.replace(old.badge, '') !== adult.verdict.replace(adult.badge, '')) changed.verdict.push(tag);
    if (old.points[0].so !== adult.points[0].so) changed.so.push(tag);
  }
  // 只換講挑對象、找伴的那幾型；其他型的講法長輩、大人一樣
  assert.deepEqual(changed.verdict, ['independent', 'social', 'adventurous', 'romance']);
  assert.deepEqual(changed.so, ['creative', 'social', 'adventurous', 'wealth', 'romance']);
});

test('配偶星多寡、配偶星或配偶宮是忌神、日支被沖：長輩照長輩講，同一張盤在 54 歲看照大人講（多寡、吉凶照算）', () => {
  // [出生, 性別, 長輩的標題, 長輩的怎麼做, 長輩為什麼裡的字, 大人的標題, 大人的怎麼做, 大人為什麼裡的字]
  const rows = [
    [[1936, 2, 2, 7], '男', '人緣好，異性緣也好', '人緣旺是福氣：和異性朋友來往有分寸，閒話就少。', '感情容易帶來壓力，相處多互相體諒',
      '異性緣好、選擇多', '看人品和價值觀，不急著定下來，也別同時曖昧好幾個。', '感情容易帶來壓力，選對人比早結婚重要'],
    [[1936, 7, 4, 7], '男', '緣分要靠自己經營', '和另一半多找共同的興趣；一個人的，多參加社團、聚會，生活圈不要只剩家裡。', '命中有 0 個',
      '感情來得慢一點，要主動經營', '多參加有興趣的團體、課程，讓感情在相處裡自然發生；別因為年紀焦慮。', '命中有 0 個'],
    [[1936, 3, 17, 7], '女', '緣分不缺，相處要多花心思', '照現在的步調相處，重要的事多溝通就好。大事兩個人先商量，變動就少。', '日支被時柱沖',
      '緣分不缺，相處要多花心思', '照自己的步調交往，重要的事多溝通就好。晚一點定下來、多溝通，變動就少。', '日支被時柱沖'],
    [[1936, 2, 2, 21], '女', '另一半幫得上忙，相處要多花心思', '照現在的步調相處，重要的事多溝通就好。', '是忌神，相處要多磨合，多體諒對方的個性',
      '另一半幫得上忙，相處要多花心思', '照自己的步調交往，重要的事多溝通就好。', '是忌神，相處要多磨合，找個性互補的人'],
  ];
  for (const [d, g, claim, so, why, aClaim, aSo, aWhy] of rows) {
    const old = amountOf(loveOf(chartOf(inputOf(...d), g).C));
    const at54 = chartOf(inputOf(...d), g, AT_1990).C;
    assert.equal(at54.life, 'work');
    const adult = amountOf(loveOf(at54));
    assert.deepEqual([old.claim, old.so], [claim, so], d.join('/'));
    assert.ok(old.because.includes(why), old.because);
    assert.doesNotMatch(clean(`${old.claim}${old.because}${old.so}`), OLD_BAD, d.join('/'));
    assert.deepEqual([adult.claim, adult.so], [aClaim, aSo], d.join('/'));
    assert.ok(adult.because.includes(aWhy), adult.because);
    assert.equal(old.tone, adult.tone, d.join('/'));
  }
});

test('紫微夫妻宮：太陽、天機、貪狼、天相、天梁、七殺照長輩講，人生專題和綜合解讀同一句；紅鸞天喜括號不寫桃花；54 歲看照大人講', () => {
  const rows = [[[1936, 1, 9, 1], '太陽'], [[1936, 1, 9, 7], '天機'], [[1936, 3, 17, 7], '貪狼'], [[1936, 2, 2, 21], '天相'], [[1936, 2, 2, 7], '天梁'], [[1936, 1, 9, 14], '七殺']];
  for (const [d, star] of rows) {
    const o = chartOf(inputOf(...d), '女');
    const a = chartOf(inputOf(...d), '女', AT_1990);
    const oldS = zwStar(star, 'love', 'old');
    const wo = wifeOf(loveOf(o.C)).because;
    const wa = wifeOf(loveOf(a.C)).because;
    assert.ok(wo.includes(noDot(oldS)), `${star}：${wo}`);
    assert.ok(!wo.includes(noDot(ZIWEI_STARS[star].love)), `${star}：${wo}`);
    assert.ok(wa.includes(noDot(ZIWEI_STARS[star].love)), `${star}：${wa}`);
    assert.doesNotMatch(clean(wo), OLD_BAD, wo);
    assert.ok(areaLine(o.R, '紫微').includes(oldS), areaLine(o.R, '紫微'));
    assert.ok(areaLine(a.R, '紫微').includes(ZIWEI_STARS[star].love), areaLine(a.R, '紫微'));
  }
  // 命宮或夫妻宮見紅鸞、天喜：括號長輩寫「喜事的星」，大人「喜事、桃花的星」
  const xiOld = wifeOf(loveOf(chartOf(inputOf(1936, 1, 9, 1), '女').C)).because;
  const xiAdult = wifeOf(loveOf(chartOf(inputOf(1936, 1, 9, 1), '女', AT_1990).C)).because;
  assert.ok(xiOld.includes('命宮或夫妻宮見紅鸞、天喜（喜事的星），主有好消息'), xiOld);
  assert.ok(xiAdult.includes('命宮或夫妻宮見紅鸞、天喜（喜事、桃花的星），主有好消息'), xiAdult);
  // 綜合解讀紫微那一行的四化也照長輩講宮管的事（官祿：手上的工作與活動）
  const gong = chartOf(inputOf(1948, 6, 6, 14), '男');
  assert.equal(areaLine(gong.R, '紫微'), '夫妻（無主星，借對宮）有天機（化忌）、太陰（化權）：感情裡愛分析，變化多，兩個人要常聊天、多溝通。浪漫重情調，需要細心呵護。 化忌在官祿：手上的工作與活動容易牽掛、執著或卡關，是這張盤最需要用心的地方。化權在官祿：手上的工作與活動，你想掌控、有主導權，也容易較勁。');
});

test('綜合解讀八字那一行：長輩的配偶星多寡不寫「來得比較晚」「選擇多」；孩子講長大以後、大人照舊（多寡照算）', () => {
  const hi = '財星（男命看妻星）在命盤裡很多，異性緣好，來往要有分寸。日支（配偶宮）是「寅」，代表你心裡伴侶的位置。';
  assert.equal(areaLine(chartOf(inputOf(1936, 2, 2, 7), '男').R, '八字'), hi);
  assert.equal(areaLine(chartOf(inputOf(1936, 2, 2, 7), '男', AT_1990).R, '八字'), '財星（男命看妻星）在命盤裡很多，異性緣好、選擇多，也要小心感情複雜。日支（配偶宮）是「寅」，代表你心裡伴侶的位置。');
  assert.equal(areaLine(chartOf(inputOf(1936, 7, 4, 7), '男').R, '八字'), '財星（男命看妻星）在命盤裡不明顯，感情要主動經營。日支（配偶宮）是「亥」，代表你心裡伴侶的位置。');
  assert.equal(areaLine(chartOf(inputOf(1936, 7, 4, 7), '男', AT_1990).R, '八字'), '財星（男命看妻星）在命盤裡不明顯，感情通常來得比較晚或要主動經營。日支（配偶宮）是「亥」，代表你心裡伴侶的位置。');
  // 孩子（2009/1/9 07:00 男，17 歲）：感情區標明長大後，八字、紫微兩行和他長大以後（2040 年）看一樣
  const kid = chartOf(inputOf(2009, 1, 9, 7), '男');
  const grown = chartOf(inputOf(2009, 1, 9, 7), '男', { y: 2040, m: 12, d: 18 });
  assert.equal(kid.C.life, 'young');
  assert.equal(areaLine(kid.R, '八字'), areaLine(grown.R, '八字'));
  assert.match(areaLine(kid.R, '八字'), /很多，異性緣好、選擇多，也要小心感情複雜/);
  assert.equal(areaLine(kid.R, '紫微'), areaLine(grown.R, '紫微'));
  assert.ok(areaLine(kid.R, '紫微').includes(ZIWEI_STARS.貪狼.love), areaLine(kid.R, '紫微'));
});

test('年份與叮嚀：好年份、下一個好年份、叮嚀三種都照長輩講；年份照算', () => {
  const O = OLD_TOPIC.love;
  // 年中看：12 月今年的流年快過完，年份從明年排，「今年就是好年份」不會出現（第三十七輪，12 月看在 topics-late.test.js）
  const MID = { y: 2026, m: 6, d: 15 };
  // 1936/1/9 01:00 女：今年就是感情運旺的年份 → 叮嚀「現在」
  const nowC = chartOf(inputOf(1936, 1, 9, 1), '女', MID).C;
  const now = loveOf(nowC);
  const good = now.points.find((p) => p.claim.startsWith('感情運旺：'));
  assert.equal(good.so, O.good);
  assert.equal(now.closing, O.closing.now);
  const nowAdult = loveOf(asAdult(nowC));
  assert.equal(nowAdult.points.find((p) => p.claim.startsWith('感情運旺：')).so, '想認識人、告白、談婚嫁排在這幾年。');
  assert.equal(nowAdult.closing, '別等人來找：單身的多出去走走，有伴的把下一步談定。');
  assert.deepEqual(now.years, nowAdult.years);
  // 1936/1/9 01:00 男：最早的好年份在以後 → 叮嚀「以後」
  const laterC = chartOf(inputOf(1936, 1, 9, 1), '男', MID).C;
  assert.equal(loveOf(laterC).closing, '日子照自己的步調過：先把身體顧好，生活圈多走動。');
  assert.equal(loveOf(asAdult(laterC)).closing, '感情不用急：先把自己照顧好，生活圈多走動。');
  // 沒填性別（1950/1/1 10:00，不排紫微）：10 年內沒有好年份 → 下一個感情運旺的年份
  const nextC = chartOf(inputOf(1950, 1, 1, 10), '', MID).C;
  const next = loveOf(nextC).points.find((p) => p.claim.startsWith('下一個感情運旺的年份'));
  assert.deepEqual([next.claim, next.so], ['下一個感情運旺的年份：2037（87 歲）', O.next]);
  assert.equal(loveOf(asAdult(nextC)).points.find((p) => p.claim.startsWith('下一個')).so, '這之前照自己的步調經營；到那一年主動一點，想認識人、談婚嫁就排在那時。');
  // 往後 30 年都沒有好年份（沒有八字、紫微流年可看）→ 叮嚀「沒有」
  const none = { ...nowC, bazi: null, lns: [], zyear: () => null };
  assert.equal(loveOf(none).closing, O.closing.none);
  assert.equal(loveOf(asAdult(none)).closing, '感情靠經營不靠運氣：有伴的多花時間相處，單身的多認識新朋友。');
  for (const m of [now, loveOf(laterC), loveOf(nextC), loveOf(none)]) {
    for (const t of textsOf(m)) assert.doesNotMatch(clean(t), OLD_BAD, t);
  }
});

test('老師卡：長輩的魅力特質平常宜多做「上台、帶動氣氛」的事、功課是「朋友多、分寸難拿捏」，人緣好的感情標題不寫「選擇多」；孩子的功課同一句；大人照舊', () => {
  const empty = { year: [], career: [], loveStyle: [], loveFate: [], wealth: [], decade: [] };
  const fake = (said, signals = {}) => ({ said, signals: { ...empty, ...signals } });
  const charm = fake([
    { system: '占星', source: '占星：太陽天秤座', tags: ['romance'] },
    { system: '瑪雅', source: '瑪雅：銀河印記磁性黃星星', tags: ['romance'] },
  ]);
  const syn = (name, birthYear, r = charm) => synthesize(r, { name, year: TODAY.y, birthYear });
  const po = syn('阿嬤', 1950);
  assert.match(po.verdict, /^阿嬤命中最明顯的是「有魅力、受歡迎」，平常宜多做上台、帶動氣氛的事；/);
  assert.deepEqual([po.brief.fit, po.brief.lesson], ['平常宜多做上台、帶動氣氛的事', '朋友多、分寸難拿捏']);
  const kid = syn('小晴', 2016);
  assert.deepEqual([kid.brief.fit, kid.brief.lesson], ['將來宜做靠個人魅力的工作', '朋友多、分寸難拿捏']);
  const me = syn('王小明', 1990);
  assert.match(me.verdict, /^王小明命中最明顯的是「有魅力、桃花多」，宜做靠個人魅力的工作；/);
  assert.deepEqual([me.brief.fit, me.brief.lesson], ['宜做靠個人魅力的工作', '選擇多、難定下來']);
  // 人緣好（斷語點名過，金星、夫妻宮也這樣說）：感情那一點的標題
  const sociable = fake([
    { system: '占星', source: '占星：太陽雙子座', tags: ['social'] },
    { system: '瑪雅', source: '瑪雅：銀河印記白風', tags: ['social'] },
  ], { loveStyle: [{ system: '占星', source: '金星', tags: ['social'] }, { system: '紫微', source: '夫妻宮', tags: ['social'] }] });
  const loveClaim = (birthYear) => syn('阿嬤', birthYear, sociable).points.find((p) => /^(長大後的)?感情/.test(p.claim)).claim;
  assert.equal(loveClaim(1950), '感情：人緣好、朋友多');
  assert.equal(loveClaim(1990), '感情：人緣好、選擇多');
  // 真的盤也碰得到（虛構的長輩）：1936/12/8 07:00 女的斷語、1941/10/15 07:00 女的圖卡、1936/5/23 07:00 女的感情標題
  const real = (d, g) => { const { R } = chartOf(inputOf(...d), g); return synthesize(R, { name: '阿嬤', year: TODAY.y, birthYear: d[0] }); };
  assert.match(real([1936, 12, 8, 7], '女').verdict, /或上台、帶動氣氛的事/);
  assert.equal(real([1941, 10, 15, 7], '女').brief.lesson, '朋友多、分寸難拿捏');
  assert.ok(real([1936, 5, 23, 7], '女').points.some((p) => p.claim === '感情：人緣好、朋友多'));
  for (const M of [po, real([1936, 12, 8, 7], '女'), real([1941, 10, 15, 7], '女'), real([1936, 5, 23, 7], '女')]) {
    for (const t of [M.verdict, ...Object.values(M.brief).flat(), ...M.points.flatMap((p) => [p.claim, p.because, p.so])]) assert.doesNotMatch(clean(t), OLD_BAD, t);
  }
});

test('掃 120 個虛構長輩（1936–1966 年生）：人生專題感情、綜合解讀感情區、老師卡都不寫挑對象的話，而且真的掃到換講法的地方', () => {
  let seed = 23;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const seen = new Set();
  let checked = 0;
  for (let i = 0; i < 120; i += 1) {
    const y = 1936 + rnd(31);
    const g = i % 3 === 2 ? '' : i % 2 ? '男' : '女';
    const I = inputOf(y, 1 + rnd(12), 1 + rnd(28), rnd(24), rnd(60));
    // 夏令時間跳過的時刻（例如 1951/5/1 00:20）在當地不存在，表單本來就不收
    if (!buildNatal(I).ok) continue;
    checked += 1;
    const { R, C } = chartOf(I, g);
    assert.equal(C.life, 'old', String(y));
    const love = loveOf(C);
    const M = synthesize(R, { name: '阿嬤', year: TODAY.y, birthYear: y });
    const texts = [...textsOf(love), ...R.areas.find((a) => a.id === 'love').points.map((p) => p.text), M.verdict, ...Object.values(M.brief).flat(),
      ...M.points.flatMap((p) => [p.claim, p.because, p.so])].filter(Boolean);
    for (const t of texts) assert.doesNotMatch(clean(t), OLD_BAD, `${y}：${t}`);
    for (const [k, re] of Object.entries({ good: /和另一半出遊/, amount: /異性緣也好|緣分要靠自己經營/, star: /兩個人要常聊天|常是家裡的靠山|和異性來往要有分寸|兩個人要多互相包容|女生的另一半常是個性強的人|講公平、求和氣/, closing: /有伴的多一起出門走走|先把身體顧好/ })) {
      if (texts.some((t) => re.test(t))) seen.add(k);
    }
  }
  // 沒掃到換講法的地方，上面的檢查就是空的
  assert.ok(checked >= 110, String(checked));
  assert.deepEqual([...seen].sort(), ['amount', 'closing', 'good', 'star']);
});
