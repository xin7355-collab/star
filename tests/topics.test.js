// 人生專題：財運（正財、偏財是哪一型、賺錢方式的適合程度、時機）、感情、貴人、置產、考試、健康。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { topicContext, buildTopic, rankChannels, TOPIC_LIST, whenClosing } from '../js/core/topics.js';
import { CHANNELS } from '../js/core/topics-texts.js';
import { lintMaster } from './helpers/copy-lint.js';
import { youLines } from './helpers/you-lines.js';
import { pickTop } from '../js/ui/master.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildReading } from '../js/core/reading.js';
import { palaceDomain, mutagenIn } from '../js/core/reading-texts.js';
import { computeMaya } from '../js/core/maya.js';
import { buildLifeline } from '../js/core/lifeline.js';

// 年中看（第三十七輪以前是寫測試那天 11/29）：11/6 起今年的流年剩不到三個月，年份從明年排（age.js 的 lateInYear），
// 「今年就旺」的叮嚀、最旺標在今年這些分支在 12 月不會出現。這個檔測年份怎麼挑、怎麼講，用年中照舊測；12 月看在 topics-late.test.js
const TODAY = { y: 2026, m: 6, d: 15 };
const INPUT = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const at = (y, m, d) => ({ date: { y, m, d }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null });
const table = yearMutagenTable();

/** 排一個人的盤組成人生專題的資料；patch 可以改紫微財帛宮的主星（測「八字、紫微一致或相反」用） */
function ctxOf(input, { gender = '男', ziwei = true, quiz = null, caiMajor = null } = {}) {
  const bazi = buildBazi(input, { gender, today: TODAY });
  const real = ziwei && gender ? buildZiwei(input, { gender, at: TODAY }) : null;
  // 換過主星的盤少了幾顆星，流年四化會找不到星：綜合解讀（今年的好壞）用真的盤，只有財帛宮的看法用換過的
  const zw = real && caiMajor ? structuredClone(real) : real;
  if (zw && caiMajor) zw.palaces.find((p) => p.name === '財帛').major = caiMajor.map((name) => ({ name, mutagen: null }));
  const natal = buildNatal(input);
  const reading = buildReading({ natal, bazi, ziwei: real, birth: input.date, maya: computeMaya(input.date), today: TODAY, gender, bloodType: '' });
  return topicContext({ bazi, ziwei: zw, natal, reading, quiz, gender, today: TODAY, table: zw ? table : null, lifePath: reading.lifePathNumber });
}
const textsOf = (m) => [m.badge, m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so]).filter(Boolean), ...m.why.map((w) => w.text), ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...m.notes,
  ...m.years.all.flatMap((y) => y.why), ...(m.channels || []).flatMap((c) => [c.label, c.note, ...c.reasons.map((r) => r.text)]), ...m.combos.flatMap((c) => [c.label, c.why])];
// 第三十九輪起，孩子的貴人、考試、健康年份排到 18 歲以後的那幾年照大人講（tests/topics-18.test.js 逐句檢查）：
// 「孩子不講大人的事」只檢查 18 歲前——年份那一點列到任何一年滿 18、18 歲以後的逐年看，不在孩子的檢查裡
const under18 = (p) => [...String(p.claim).matchAll(/（(\d+) 歲）/g)].every((x) => Number(x[1]) < 18);
const kidPart = (m, by) => ({ ...m, points: m.points.filter(under18), years: { ...m.years, all: m.years.all.filter((y) => y.year - by < 18) } });

test('六個專題都排得出來：沒有 undefined／null 之類的字、每一點都有為什麼和怎麼做、未來 10 年逐年都有、搭配看的連結都連得到', () => {
  const C = ctxOf(INPUT);
  const destiny = readFileSync(new URL('../js/views/destiny.js', import.meta.url), 'utf8');
  const oracle = readFileSync(new URL('../js/views/oracle.js', import.meta.url), 'utf8');
  assert.deepEqual(TOPIC_LIST.map((t) => t.id), ['money', 'love', 'helpers', 'home', 'study', 'health']);
  for (const { id } of TOPIC_LIST) {
    const m = buildTopic(id, C);
    assert.equal(m.id, id);
    for (const t of textsOf(m)) {
      assert.equal(typeof t, 'string', `${id}: ${t}`);
      assert.doesNotMatch(t, /undefined|null|NaN|\[object/, `${id}: ${t}`);
    }
    // 斷語一句話、直接斷（2026-12-12 老師口吻：不用「老師看你的…：」開場）；重點逐點講（使用者回饋：原因不要藏在依據裡、不要像在唸標題）
    assert.match(m.verdict, /^你.+。$/);
    assert.doesNotMatch(m.verdict, /^老師看/);
    assert.ok(!m.verdict.includes('\n'), id);
    assert.deepEqual(lintMaster(m, { birthYear: 1990, year: 2026 }), [], id);
    for (const p of m.points) assert.ok(p.so, `${id}：${p.claim} 要有怎麼做`);
    // 未來 10 年：從今年起連續 10 年；比較好的最多 3 年、要保守的最多 2 年，都要過門檻
    const yp = m.years;
    assert.deepEqual(yp.all.map((y) => y.year), Array.from({ length: 10 }, (_, i) => 2026 + i), id);
    assert.ok(yp.good.length <= 3 && yp.good.every((y) => y.score >= yp.goodAt && y.why.length), id);
    assert.ok(yp.care.length <= 2 && yp.care.every((y) => y.score <= yp.careAt && y.why.length), id);
    for (const c of m.combos) {
      const [view, o] = c.go;
      if (view === 'destiny') assert.ok(destiny.includes(`id: '${o.tool}'`), `${id} → ${o.tool}`);
      else if (view === 'oracle') assert.ok(oracle.includes(`value: '${o.panel}'`), `${id} → ${o.panel}`);
      else assert.fail(`${id}：不認得的連結 ${view}`);
    }
  }
  // 健康不挑「比較好的年」（只提醒要多照顧的年份）
  assert.deepEqual(buildTopic('health', C).years.good, []);
  // 稱呼：看別人的盤用名字
  assert.match(buildTopic('helpers', C, { name: '小明' }).verdict, /^小明命中帶貴人星/);
});

// 2026-12-13 口吻範本（當面算命的老師）：最後一句「老師叮嚀」講什麼時候轉、現在做什麼，依算出來的結果組，不能每張同一句
test('人生專題的老師叮嚀：最早的好年份是今年、以後、沒有各一句；貴人依從哪裡來；健康把「缺一樣」講成正常、看醫生那句一定留', () => {
  const close = (input, id, o) => buildTopic(id, ctxOf(input), o).closing;
  // 1990/8/15 男：今年財運、置產就旺，考運 2027 起轉旺，感情 2029 緣分到，最需要帶資源的人（喜用火是財星），健康今年要顧。
  // 哪一年旺已經寫在斷語和三行結論：叮嚀不再判一次（12/13 截圖「今年財運就旺」接在「2026（36 歲）財運最旺」後面），只講做法
  assert.equal(close(INPUT, 'money'), '今年拼一下就有：賺到的先存起來。');
  // 三行結論的「怎麼做」已經講的（想認識人、到那一年主動一點、頭期款和緩衝金備好就可以看房）叮嚀不再講一次（12/13 收尾 3）
  assert.equal(close(INPUT, 'love'), '感情不用急：先把自己照顧好，生活圈多走動。');
  // 貴人的叮嚀講最需要的那一類人怎麼相處（2026-12-15 照喜用，和八字卡同一套）：去哪裡找是那一點的「怎麼做」，不講第二次
  assert.equal(close(INPUT, 'helpers'), '客戶要顧，介紹人更要顧：逢年過節記得問候。');
  assert.equal(close(at(1975, 1, 3), 'helpers', { name: '小明' }), '有事先開口問長輩、老師：小明一開口，他們就願意幫。', '看家人時用名字');
  assert.equal(close(INPUT, 'home'), '頭期款和緩衝金先備好：看到對的就出手。');
  assert.equal(close(INPUT, 'study'), '現在開始準備：考運一到，拼一下就有。');
  assert.equal(close(INPUT, 'health'), '五行總會偏一邊，顧好「火」就好：今年健康檢查先排好，不舒服就早點看醫生。');
  // 健康檢查交給叮嚀講：三行結論的「怎麼做」用短版（sumSo），不先講一次；完整解讀照樣寫全
  const hp = buildTopic('health', ctxOf(INPUT)).points.find((p) => p.top);
  assert.doesNotMatch(hp.sumSo, /健康檢查/);
  assert.match(hp.so, /健康檢查/, '完整解讀照樣寫全');
  // 紫微疾厄宮化忌那點也一樣（1945/11/3 午時男：這點在三行結論裡）：看醫生、健康檢查是叮嚀那句，三行結論的「怎麼做」不先講一次。
  // 寫 11:00：以前 1945-09-21 以後被多算 1 小時（V2 A1），10:00 排成午時，這條當初測的是那張午時的盤
  const h45 = buildTopic('health', ctxOf({ ...at(1945, 11, 3), time: { h: 11, mi: 0 } }));
  const zj = h45.points.find((p) => p.claim === '身體是最該照顧的地方');
  assert.ok(pickTop(h45.points).includes(zj), '這點要在三行結論裡才測得到');
  assert.match(h45.closing, /健康檢查.+醫生/);
  assert.doesNotMatch(zj.sumSo, /醫生|健康檢查/);
  assert.match(zj.so, /醫生/, '完整解讀照樣寫全');
  // 其他分支：十年內沒有財運旺、置產旺的年份；六十歲以上的貴人叮嚀（最需要管得住他的人、長輩老師）、朋友的事要防；身體要顧的年份在以後
  // 沒有財運旺的年份：59 歲照大人講；60 歲起照長輩講（第三十輪；1965/5/20 今年 61 歲，原本拿他驗大人版）
  assert.equal(close(at(1967, 5, 20), 'money'), '錢是慢慢存出來的：守住存錢的規則，到老都穩。');
  assert.equal(close(at(1965, 5, 20), 'money'), '錢是慢慢守出來的：守住存錢的規則，日子就穩。');
  assert.equal(close(at(1965, 5, 20), 'home'), '房子不用急：不跟風、不硬撐，量力就好。');
  assert.equal(close(at(1965, 5, 20), 'health'), '五行總會偏一邊，顧好「水」就好：2029 年（64 歲）前把健康檢查排好，不舒服就早點看醫生。');
  assert.equal(close(at(1950, 3, 2), 'helpers'), '作息照表走：規矩守住了，日子就穩。');
  assert.equal(close(at(1950, 5, 20), 'helpers'), '有事先開口問懂的人：你一開口，人家就願意幫。');
  // 「借錢、作保：錢和責任一開始就寫清楚」是三行結論的「怎麼做」，叮嚀只給態度（12/13 收尾 3）
  assert.equal(close(at(1953, 10, 30), 'helpers'), '朋友照交，心不用太軟：該說不就說不。', '朋友的事要防時，不叫人把朋友當資源');
  // 七十幾歲不講「把本事練好」「頭期款從現在開始存」
  assert.equal(close(at(1950, 3, 2), 'money'), '現在先守住存款：財運到了自然接得住，不用急。');
  assert.equal(close(at(1950, 3, 2), 'home'), '資金先備好：時機到了再出手，不用急。');
  // 共用的年份分支：沒有出生年時年份不黏字
  // thisYear：今年（手做的資料沒有 today，叮嚀的「今年」看它，不看 years 的第一年；12 月 years 從明年起）
  const C = { years: Array.from({ length: 10 }, (_, i) => 2026 + i), thisYear: 2026, bazi: null };
  const o = { now: '今年', later: (y) => `${y}起`, none: '沒有' };
  assert.equal(whenClosing(C, [{ year: 2030 }, { year: 2028 }], o), '2028 年起', '挑最早的一年');
  assert.equal(whenClosing(C, [{ year: 2026 }], o), '今年');
  assert.equal(whenClosing(C, [], o), '沒有');
  // 每一張都過文案檢查（叮嚀也看口吻、術語、年份歲數）；「身強撐得起財」這種看得到的術語以前漏在財運第二點
  for (const [input, by] of [[INPUT, 1990], [at(1965, 5, 20), 1965], [at(1950, 3, 2), 1950], [at(1953, 10, 30), 1953]]) {
    for (const { id } of TOPIC_LIST) assert.deepEqual(lintMaster(buildTopic(id, ctxOf(input)), { birthYear: by, year: 2026 }), [], `${by} ${id}`);
  }
});

test('財運是哪一型：八字財星和紫微財帛宮一起看——一致就說一致、相反就說兩種都有、只有一邊照實標是誰的看法', () => {
  const badge = (C) => buildTopic('money', C).badge;
  // 「為什麼」直接講正財、偏財是什麼，和你的財星有幾個、哪個系統的看法
  const verdict = (C) => { const m = buildTopic('money', C); return `「${m.badge}」（${m.points[0].because}）`; };
  // 範例盤：八字財星不明顯（經營累積），紫微財帛宮天同、太陰（正財）→ 採紫微的看法
  const fx = ctxOf(INPUT);
  assert.equal(badge(fx), '正財型');
  assert.match(verdict(fx), /^「正財型」（財星是八字裡代表錢的字：正財是穩定、可預期的錢/);
  assert.match(verdict(fx), /你命中正財 0\.5、偏財 0（天干算 1、藏干算 0\.5），財星不顯；紫微財帛宮（管錢的宮）主星天同、太陰，屬穩定累積的正財星，以紫微為準。/);
  // 斷語講總評（是什麼命、接不接得住）；守不守得住、最旺哪一年在三行結論（2026-12-15）
  assert.equal(buildTopic('money', fx).verdict, '你是正財命，錢靠本業穩穩累積；財來接得住。');
  assert.equal(badge(ctxOf(INPUT, { caiMajor: ['貪狼'] })), '偏財型');
  // 沒有紫微：只看八字，財星不明顯就是經營累積型，不標「誰的看法」
  const noZw = ctxOf(INPUT, { ziwei: false });
  assert.equal(badge(noZw), '經營累積型');
  assert.ok(!/紫微/.test(buildTopic('money', noZw).points[0].because));
  // 1985-01-01 10:00：八字偏財比較多
  const pian = at(1985, 1, 1);
  assert.match(verdict(ctxOf(pian, { gender: '女', caiMajor: ['貪狼'] })), /^「偏財型」.+偏財為主；紫微財帛宮（管錢的宮）主星貪狼，屬敢衝的偏財星.*，八字、紫微同斷。/);
  assert.match(verdict(ctxOf(pian, { gender: '女', caiMajor: ['武曲'] })), /^「正財偏財都有」.+主星武曲，屬穩定累積的正財星，八字、紫微各見一種，正偏財兩路都有。/);
  assert.match(verdict(ctxOf(pian, { gender: '女', caiMajor: [] })), /^「偏財型」.+主星從缺（借對面的宮看），不偏正財也不偏偏財，以八字為主。/);
  // 1985-01-02 10:00：八字正財比較多；沒有紫微就照實說
  assert.match(verdict(ctxOf(at(1985, 1, 2), { gender: '女', ziwei: false })), /^「正財型」.+正財為主（沒有出生時間或性別，紫微不論）。/);
});

test('三行結論（#231）：六個專題的「哪幾年」都列進三行（斷語講不到）；財運列守財、最適合的方式、年份，哪一型斷語已經講了', () => {
  const C = ctxOf(INPUT);
  for (const { id } of TOPIC_LIST) {
    const m = buildTopic(id, C);
    const top = pickTop(m.points).map((p) => p.claim);
    assert.equal(top.length, 3, id);
    // 年份那一點（好的年份；沒有好年份時是要守的年份）一定在三行裡，年份後面括號歲數
    const years = m.points.find((p) => p.top && /\d{4}（\d+ 歲）/.test(p.claim));
    assert.ok(years, `${id} 要有帶歲數的年份重點`);
    assert.ok(top.includes(years.claim), `${id} 的三行要有年份：${top.join('／')}`);
  }
  assert.deepEqual(pickTop(buildTopic('money', C).points).map((p) => p.claim),
    ['錢不會自己留下來：要靠方法守', '最適合：本業薪水、專業接案、長期投資', '財運旺：2026（36 歲）最旺、2027（37 歲）、2034（44 歲）']);
});

// 2026-12-15 使用者同意：斷語講總評、三行結論講細節。以前斷語尾巴的「2026（36 歲）財運最旺」和第三行的年份連看兩遍，
// 考試的斷語把三行接起來講一遍、貴人的斷語把生肖、最大的助力、年份全講了
test('斷語和三行結論不重複：斷語不列年份；斷語講過的那一點不進三行；最旺的年份標在年份那一行（同分不標）', () => {
  for (const [input, by, o] of [[INPUT, 1990, {}], [at(1985, 1, 1), 1985, { gender: '女' }], [at(1958, 3, 9), 1958, { ziwei: false }], [at(1945, 1, 3), 1945, {}], [at(1975, 4, 11), 1975, { gender: '' }]]) {
    const C = ctxOf(input, o);
    for (const { id } of TOPIC_LIST) {
      const m = buildTopic(id, C);
      const tag = `${by} ${id}`;
      assert.doesNotMatch(m.verdict, /(?:19|20)\d\d/, `${tag} 斷語不列年份：${m.verdict}`);
      const top = pickTop(m.points);
      for (const p of m.points.filter((x) => x.inVerdict)) assert.ok(!top.includes(p), `${tag}：斷語講過的「${p.claim}」不進三行`);
      assert.ok(m.points.some((p) => p.inVerdict), `${tag}：斷語要講是哪一型（標 inVerdict 的那一點）`);
      // lintMaster 的「斷語重講三行結論」（標題和怎麼做，逐字 6 字以上）
      assert.deepEqual(lintMaster(m, { birthYear: by, year: 2026 }), [], tag);
    }
  }
  // 最旺：分數比其他好年份都高才標，列兩年以上才標
  const money = buildTopic('money', ctxOf(INPUT));
  const [a, b] = [...money.years.good].sort((x, y) => y.score - x.score);
  assert.ok(a.score > b.score && a.year === 2026, '範例盤 2026 的財運分數最高');
  assert.equal(money.points.find((p) => p.claim.startsWith('財運旺')).claim, '財運旺：2026（36 歲）最旺、2027（37 歲）、2034（44 歲）');
  // 考試最高分有兩年同分：不硬挑哪一年最旺
  const study = buildTopic('study', ctxOf(INPUT));
  const [s1, s2] = [...study.years.good].sort((x, y) => y.score - x.score);
  assert.equal(s1.score, s2.score, '範例盤考運最高分有兩年同分');
  assert.equal(study.points.find((p) => p.claim.startsWith('考運旺')).claim, '考運旺：2027（37 歲）、2029（39 歲）、2031（41 歲）');
  // 只有一年：不標
  assert.equal(buildTopic('home', ctxOf(INPUT)).points.find((p) => p.claim.startsWith('宜買房')).claim, '宜買房、搬家：2026（36 歲）');
  // 置產標「最好」：買房的年份說「最旺」不通
  const home2 = buildTopic('home', ctxOf({ date: { y: 1985, m: 1, d: 1 }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: '女' }));
  assert.equal(home2.points.find((p) => p.claim.startsWith('宜買房')).claim, '宜買房、搬家：2028（43 歲）、2029（44 歲）最好');
  // 斷語講了是哪一型，那一點的提醒（怎麼做）寫在斷語裡，不打開完整解讀也看得到
  assert.equal(buildTopic('health', ctxOf(INPUT)).verdict, '你的保養重點是「火」（心臟、血液循環、睡眠）：情緒別悶著，規律運動，睡前少滑手機。');
  assert.equal(buildTopic('love', ctxOf(INPUT)).verdict, '你是「主動熱烈型」：習慣主導，記得留空間給對方。');
  assert.equal(buildTopic('study', ctxOf(INPUT)).verdict, '你命無文昌，靠方法和紀律一樣考得好。');
  assert.equal(buildTopic('home', ctxOf(INPUT)).verdict, '你命無財庫，買房就是最好的強迫儲蓄。');
});

test('財運的內容：哪一型、接不接得住、守不守得住、最適合的方式、時機，每一點都有原因；8 種方式都列；註明不是投資建議', () => {
  const m = buildTopic('money', ctxOf(INPUT));
  assert.deepEqual(m.channels.map((c) => c.id).sort(), CHANNELS.map((c) => c.id).sort());
  assert.deepEqual(m.points.map((p) => p.claim), [
    '正財型：錢靠本業和專業穩穩累積', '財來接得住：賺錢的事你做得順手', '錢不會自己留下來：要靠方法守',
    '最適合：本業薪水、專業接案、長期投資', '財運旺：2026（36 歲）最旺、2027（37 歲）、2034（44 歲）', '守財：2030（40 歲）、2033（43 歲）']);
  // 術語第一次出現就有白話；守財的原因寫在那一點底下
  assert.match(m.points[1].because, /^財星是你的喜用（對你有幫助的五行）.+日主（八字裡代表你自己的字）身強/);
  assert.match(m.points[2].because, /八字沒有財庫（收藏財星的那個地支不在你的命盤裡）.+比劫（代表朋友、同儕的字）有 2.+財帛宮有化忌（卡關、放不下的記號）/);
  assert.match(m.points[3].so, /^不建議或只能小額：短線操作（短線的勝率對誰都低）；創業（錢易被朋友分走：合夥易起糾紛）；彩券（/);
  // 年份的依據直接寫那一年的干支（老師口吻），年份帶歲數
  assert.match(m.points[5].because, /2033（43 歲）癸丑年：劫財年（劫財奪財，防破財、被借錢）/);
  assert.deepEqual(m.remedies.map((r) => r.title), ['守財做法，一步一步來']);
  assert.match(m.notes[0], /^這不是投資建議/);
  assert.match(m.channels.find((c) => c.id === 'lottery').note, /只當娛樂/);
  // 壬水日主：2033 癸丑是劫財年 → 扣分、寫原因
  const y2033 = m.years.all.find((y) => y.year === 2033);
  assert.ok(y2033.score < 0);
  assert.ok(y2033.why.includes('劫財年（劫財奪財，防破財、被借錢）'));
  assert.ok(m.years.care.some((y) => y.year === 2033));
});

test('財運：只因流年干支對你不利就列進「要保守」的年份也要寫原因，不會出現「2034：。」或「要保守：沒有特別的訊號」', () => {
  // 1975-03-01 10:00 男：2034 甲寅年十神、紫微都沒有加減分，只有干支（木）是忌神 → −1，剛好到「要保守」的門檻
  // （掃 384 張盤有 118 張會這樣：句子寫「2034：。」，逐年看寫「要保守：沒有特別的訊號」）
  const m = buildTopic('money', ctxOf(at(1975, 3, 1)));
  const y = m.years.care.find((x) => x.year === 2034);
  assert.ok(y, '2034 要列在要保守');
  assert.deepEqual(y.why, ['干支都屬木（對你不利）']);
  const p = m.points.find((x) => /^守財/.test(x.claim));
  assert.match(p.because, /2034（59 歲）甲寅年：干支都屬木（對你不利）。$/);
  // 每一個有加減分的年份都要寫原因：逐年看的清單才不會一邊標「要保守」、一邊寫「沒有特別的訊號」
  for (const x of m.years.all) if (x.score) assert.ok(x.why.length, `${x.year}（${x.score} 分）沒有寫原因`);
  // 其他句型：干支不同五行、只有天干、只有地支有喜忌
  const why = (yr) => m.years.all.find((x) => x.year === yr).why;
  assert.ok(why(2028).includes('天干屬土、地支屬金（對你有利）'), why(2028).join('、'));
  assert.ok(why(2031).includes('天干屬金（對你有利）'), why(2031).join('、'));
  assert.deepEqual(why(2033), ['地支屬土（對你有利）']);
  assert.deepEqual(lintMaster(m), []);
});

test('賺錢方式的排法：每一分都有原因、最適合的最多 3 個且至少 1 分、彩券不管幾分都不當賺錢方式推薦', () => {
  const ZW = [null, { ji: true, void: false, lu: false, kind: null, fireGreed: false }, { ji: false, void: false, lu: true, kind: 'pian', fireGreed: true }];
  const QUIZ = [null, { big5: { E: 50, A: 50, C: 80, S: 30, O: 70 }, riasec: { R: 50, I: 70, A: 50, S: 50, E: 30, C: 70 } }, { big5: { E: 50, A: 50, C: 50, S: 80, O: 50 }, riasec: { R: 50, I: 50, A: 50, S: 50, E: 80, C: 50 } }];
  const FLAGS = ['zheng', 'pian', 'talent', 'shishang', 'bijie', 'guansha', 'weak', 'vault', 'yima'];
  let n = 0;
  for (let mask = 0; mask < 1 << FLAGS.length; mask += 1) {
    const f = Object.fromEntries(FLAGS.map((k, i) => [k, !!(mask & (1 << i))]));
    f.strong = !f.weak;
    f.noVault = !f.vault;
    for (const zw of ZW) for (const quiz of QUIZ) for (const home of [-1, 0, 1]) {
      const r = rankChannels({ quiz, consensus: new Set(mask % 3 ? ['steady', 'lead'] : []) }, { ...f, zw, home });
      n += 1;
      assert.equal(r.rows.length, CHANNELS.length);
      for (const c of r.rows) {
        assert.equal(Math.round(c.score * 10), Math.round(c.reasons.reduce((s, x) => s + x.v, 0) * 10), c.id);
        if (c.score !== 0) assert.ok(c.reasons.length, c.id);
      }
      assert.ok(r.top.length <= 3 && r.top.every((c) => c.score >= 1 && c.id !== 'lottery'));
      assert.ok(r.bad.length <= 3 && r.bad.every((c) => c.score <= -1));
      for (let i = 1; i < r.bad.length; i += 1) assert.ok(r.bad[i - 1].score <= r.bad[i].score);
    }
  }
  assert.equal(n, 512 * 27);
  // 幾條關鍵規則：短線誰都先扣分；身弱不建議創業和短線；比劫多容易被朋友帶著投資；測驗情緒起伏大不適合盯盤
  const base = { zheng: false, pian: false, talent: false, shishang: false, bijie: false, guansha: false, weak: false, strong: true, vault: false, vaultOpen: false, noVault: false, yima: false, zw: null, home: 0 };
  const row = (r, id) => r.rows.find((c) => c.id === id);
  const plain = rankChannels({ quiz: null, consensus: new Set() }, base);
  assert.equal(row(plain, 'spec').score, -1);
  assert.equal(row(plain, 'spec').reasons[0].text, '短線的勝率對誰都低');
  assert.deepEqual(plain.top, []);
  const weak = rankChannels({ quiz: null, consensus: new Set() }, { ...base, weak: true, strong: false, pian: true });
  assert.ok(row(weak, 'biz').reasons.some((x) => x.v === -2 && x.text.startsWith('能量偏弱')));
  assert.ok(row(weak, 'spec').reasons.some((x) => x.v === -2 && x.text.startsWith('能量偏弱')));
  assert.ok(!weak.top.some((c) => c.id === 'lottery'), '偏財型的彩券 +1 也不能進最適合');
  const bijie = rankChannels({ quiz: null, consensus: new Set() }, { ...base, bijie: true });
  assert.ok(row(bijie, 'spec').reasons.some((x) => x.text === '錢易被朋友分走：防被朋友帶著投資、破財'));
  const moody = rankChannels({ quiz: QUIZ[1], consensus: new Set(['steady']) }, base);
  assert.ok(row(moody, 'spec').reasons.some((x) => x.v === -2 && x.text.startsWith('測驗：情緒容易起伏')));
  assert.ok(row(moody, 'salary').reasons.some((x) => x.text === '個性穩重自律（兩家以上命理同斷）'));
  // 偏財型又撐得起財：創業、短線都加分
  const bold = rankChannels({ quiz: null, consensus: new Set() }, { ...base, pian: true });
  assert.equal(row(bold, 'biz').score, 2);
  assert.equal(row(bold, 'spec').score, 1);
});

test('貴人：天乙貴人看日干和年干（壬日、庚年 → 屬兔、蛇、牛、羊）；最大的助力照喜用講，和八字卡同一套', () => {
  const C = ctxOf(INPUT);
  assert.equal(C.bazi.dayMaster.gan, '壬');
  assert.equal(C.bazi.pillars[0].gan, '庚');
  const m = buildTopic('helpers', C);
  // 斷語講總評（命中帶貴人星、最大的助力是哪一種人、要不要主動找）；生肖、年份在三行結論（2026-12-15）
  assert.equal(m.verdict, '你命中帶貴人星，遇到難關常有人出手；帶資源、帶機會給你的人是最大的助力，這種人要主動去找。');
  assert.equal(m.points[0].claim, '屬兔、蛇、牛、羊的人是你的貴人');
  assert.ok(pickTop(m.points).includes(m.points[0]), '生肖在三行結論');
  assert.match(m.points[0].because, /天乙貴人（最有名的貴人星）以日干、年干查：你日干壬、年干庚/);
  // 2026-12-15：壬水身強、喜火，火對壬水是財星，所以最需要帶資源、帶機會的人（八字卡講「最需要火：資源、金錢和實際成果」）。
  // 以前照印星的份量（1.5）講「長輩、上司是最大的助力」，可是他的印星（金）正是忌神，兩張卡打架
  assert.equal(m.badge, '資源貴人');
  const need = m.points[1];
  assert.ok(need.inVerdict && !pickTop(m.points).includes(need), '最大的助力斷語講了，不進三行結論');
  assert.equal(need.claim, '帶資源、帶機會給你的人是最大的助力');
  assert.match(need.because, /喜用（對你最有幫助的五行）是「火」，火對日主水來說是財星（日主剋的五行，代表錢、客戶和資源）；這一類在命盤裡只有 0\.5，這種人不會自己上門，要主動去找。/);
  assert.equal(need.so, '多跑客戶、多接案子：見的人越多，機會越多。');
  // 比劫（水）有 2，偏偏是忌神：朋友照交，錢分清楚
  const crowd = m.points.find((p) => p.claim === '朋友多，錢的事要分清楚');
  assert.ok(crowd, '比劫多又是忌神要講');
  assert.match(crowd.because, /比劫（和日主同五行，代表朋友、同儕和夥伴）有 2，份量不少，但這一類的五行「水」是忌神（對你不利的五行）：太多主朋友借錢、合夥糾紛、和人硬碰硬。/);
  assert.equal(m.remedies[0].steps[2], '定期和重要的人聯絡，不要有事才找人。', '錢和責任那一點已經講了，化解不講第二次');
  // 貴人年看最需要的財星年（2027 丁未正財），不再把印年（2030 庚戌、2031 辛亥，印是忌神）列成貴人年
  const good = m.years.good.map((y) => y.year);
  assert.ok(good.includes(2027) && !good.includes(2030) && !good.includes(2031), String(good));
  assert.ok(m.years.good.find((y) => y.year === 2027).why.includes('正財年（客戶、資源上門）'));
  // 綜合解讀「人際與貴人」的八字那一行講同一件事
  const social = C.reading.areas.find((a) => a.id === 'social').points.find((p) => p.system === '八字').text;
  assert.equal(social, '喜用「火」對日主水是財星：帶資源、帶機會給你的人是最大的助力。比劫有 2 個，偏偏是忌神：朋友多，錢的事要分清楚。');
  // 瑪雅支持位由畫面傳進來，有才講
  const withMaya = buildTopic('helpers', { ...C, mayaAnalog: '「白巫師」（擅長療癒）' });
  assert.ok(withMaya.points.some((p) => p.because === '瑪雅曆的支持位（最能幫你的那種人）是「白巫師」（擅長療癒）。'));
});

test('貴人：五種人各一套說法，六十歲以上不叫人跑客戶、找主管；長輩緣多又是忌神、強弱在分界附近、朋友的事要防', () => {
  const T = (input) => buildTopic('helpers', ctxOf(input));
  // [出生, 小標籤, 最大的助力, 去哪裡找, 老師叮嚀]：1975 年生（51 歲）講工作上的做法，1945 年生（81 歲）講生活上的做法
  const rows = [
    [at(1975, 1, 3), '長輩貴人', '長輩、老師是最大的助力', '多去進修、參加同業聚會：老師和前輩就在那裡。', '有事先開口問長輩、老師：你一開口，他們就願意幫。'],
    [at(1975, 4, 11), '朋友貴人', '朋友、同儕是最大的助力', '加入同業社群、同好社團，找志同道合的夥伴一起做。', '聚會要去、有空就約：人家幫了你，記得回報。'],
    [at(1975, 9, 27), '晚輩貴人', '你帶的人、教的人是最大的助力', '願意帶新人、教學生：實習生、內訓、社團的課都接。', '功勞分給你帶的人：他們跟著你有成就，才會一直挺你。'],
    [at(1975, 2, 3), '資源貴人', '帶資源、帶機會給你的人是最大的助力', '多跑客戶、多接案子：見的人越多，機會越多。', '客戶要顧，介紹人更要顧：逢年過節記得問候。'],
    [at(1975, 1, 11), '主管貴人', '給你目標、管得住你的人是最大的助力', '進制度清楚的單位，主動跟主管要目標、爭取扛責任的位置。', '主管交代的事先做好：你做出成績，提拔就會來。'],
    [at(1945, 1, 27), '扶持貴人', '照顧你、指點你的人是最大的助力', '多去上課、參加社團：老師和前輩就在那裡。', '有事先開口問懂的人：你一開口，人家就願意幫。'],
    [at(1945, 9, 11), '朋友貴人', '老朋友、同輩是最大的助力', '多參加社團、找老朋友聚聚，有伴一起做事。', '聚會要去、有空就約：人家幫了你，記得回報。'],
    [at(1945, 5, 11), '晚輩貴人', '晚輩是最大的助力', '多和晚輩聊，把你的經驗教出去。', '晚輩來問就多教：教出去的情分，日後都會回來。'],
    [at(1945, 1, 11), '資源貴人', '帶資源、帶機會給你的人是最大的助力', '老朋友、老同事常聯絡：機會常從他們那裡來。', '幫過你的人要顧：逢年過節記得問候。'],
    [at(1945, 1, 3), '督促貴人', '督促你、管得住你的人是最大的助力', '替自己訂作息和目標，請家人幫忙盯著。', '作息照表走：規矩守住了，日子就穩。'],
  ];
  for (const [input, badge, claim, so, closing] of rows) {
    const m = T(input);
    const tag = `${input.date.y}/${input.date.m}/${input.date.d}`;
    assert.equal(m.badge, badge, tag);
    assert.equal(m.points[1].claim, claim, tag);
    assert.equal(m.points[1].so, so, tag);
    assert.equal(m.closing, closing, tag);
    assert.match(m.verdict, new RegExp(`[；：]${claim}[，。]`), tag);
    assert.deepEqual(lintMaster(m, { minPoints: 2, birthYear: input.date.y, year: 2026 }), [], tag);
    // 八十一歲的人：標籤、斷語、最大的助力都不講主管、長輩老師、客戶案子（12/15 E2E 看媽媽的盤時標籤還寫「主管貴人」）
    if (input.date.y < 1960) assert.doesNotMatch(`${m.badge}｜${m.verdict}｜${m.points[1].claim}`, /主管|長輩、老師|客戶|案子/, tag);
  }
  // 貴人年的做法也分年紀；年份的原因跟著最需要的那一類走
  const work = T(at(1975, 4, 11));
  assert.equal(work.points.find((p) => p.claim.startsWith('貴人年')).so, '請人引薦、找合作、拜師排在這幾年。');
  assert.ok(work.years.good.find((y) => y.year === 2027).why.includes('比肩年（朋友、同儕相助）'), '丁火喜火：2027 丁未比肩年');
  // 2026 丙午對丁火是劫財：朋友幫得上忙（加）也要防合夥借貸（減），加減抵消，好壞都不列
  assert.ok(!work.years.good.concat(work.years.care).some((y) => y.year === 2026));
  const old = T(at(1945, 1, 3));
  assert.equal(old.points.find((p) => p.claim.startsWith('貴人年')).so, '要找人幫忙的事、想拜訪的人，排在這幾年。');
  assert.ok(old.years.all.some((y) => y.why.some((w) => /^(正官|七殺)年（有人督促、管得住）$/.test(w))), '八十幾歲不講主管提拔');
  assert.ok(T(at(1945, 1, 11)).years.all.some((y) => y.why.some((w) => /^(正財|偏財)年（資源、機會上門）$/.test(w))), '八十幾歲不講客戶上門');
  assert.ok(T(at(1945, 5, 11)).years.all.some((y) => y.why.some((w) => /^(食神|傷官)年（晚輩幫得上忙）$/.test(w))));
  // 印多又是忌神（1975/2/19 丙火喜金）：長輩緣多，但別太依賴
  const yinC = ctxOf(at(1975, 2, 19));
  const crowd = buildTopic('helpers', yinC).points.find((p) => p.claim === '長輩緣多，但別太依賴');
  assert.match(crowd.because, /印星（生日主的五行，代表長輩、老師和學習）有 2，份量不少，但這一類的五行「木」是忌神（對你不利的五行）：太多主想太多、依賴別人、光學不做。/);
  assert.equal(crowd.so, '長輩的意見聽完，自己拍板；學了就去做。');
  assert.match(yinC.reading.areas.find((x) => x.id === 'social').points.find((p) => p.system === '八字').text, /印星有 2 個，偏偏是忌神：長輩緣多，但別太依賴。$/);
  // 強弱在分界附近：另一種看法下最需要誰也寫出來（1975/9/27 丙火：看成身弱時最需要木，就是長輩、老師）
  assert.match(T(at(1975, 9, 27)).points[1].because, /你的強弱在分界附近，看成身弱時最需要「木」，就換成長輩、老師。$/);
  // 這一類在命盤裡夠多（1975/2/3 財星 2），不寫「要主動去找」
  assert.doesNotMatch(T(at(1975, 2, 3)).points[1].because, /主動去找/);
  // 朋友的事紫微已經叫人防（僕役宮化忌），比劫多又是忌神（1945/12/11 午時，比劫 1.5）也不再講「朋友多」那點，叮嚀只給態度。
  // 寫 11:00 的原因同上面健康那條（以前 10:00 被排成午時）
  const fb = T({ ...at(1945, 12, 11), time: { h: 11, mi: 0 } });
  assert.equal(fb.closing, '朋友照交，心不用太軟：該說不就說不。');
  // 八十一歲：紫微僕役宮管「朋友、晚輩」，不寫「朋友、同事」（12/15 修小孩和爸媽的講法）
  assert.ok(fb.points.some((p) => p.claim === '做事常有人幫忙，朋友的事別一肩扛'), '左輔右弼天魁天鉞在、出外有助力：兩邊都講');
  assert.ok(!fb.points.some((p) => p.claim === '老朋友多，錢的事要分清楚'));
  assert.equal(fb.remedies[0].steps[2], '常和親友聯絡，不要有事才找人。', '錢和責任紫微那一點已經講了');
  // 上班年紀照舊
  const fbWork = T(at(1975, 12, 11));
  assert.ok(fbWork.points.every((p) => !/(朋友的事|同學、朋友的事)別一肩扛$/.test(p.claim)));
});

test('結論和理由同一個方向（V2 6H）：配偶星不缺但要磨合、有變動，不寫「感情能順順發展」；八字真的偏好才和紫微「同斷」；人際有要小心的宮、財庫會漏，就兩邊都講', () => {
  const loveOf = (C) => { const m = buildTopic('love', C); return { m, p: m.points.find((x) => /配偶星，代表伴侶的字/.test(x.because)) }; };
  const helpOf = (C) => buildTopic('helpers', C).points.find((x) => /（管出外遇到的人）|（管長輩|（管爸媽|（管同學|（管朋友|貴人的星/.test(x.because));
  const seen = { smooth: 0, helped: 0, plain: 0, agree: 0, quiet: 0, both: 0, res: 0, friends: 0, keep: 0, spend: 0, shared: 0, flow: 0 };
  for (let i = 0; i < 90; i += 1) {
    const input = at(1945 + ((i * 7) % 70), 1 + ((i * 5) % 12), 1 + ((i * 11) % 28));
    const gender = i % 2 ? '女' : '男';
    const tag = `${input.date.y}/${input.date.m}/${input.date.d} ${gender}`;
    const C = ctxOf(input, { gender });
    const { m, p } = loveOf(C);
    const bad = (p.because.match(/感情容易帶來壓力|相處要多磨合|感情、婚姻變動多/g) || []).length;
    const good = (p.because.match(/的助力|能幫/g) || []).length;
    if (/順順發展/.test(p.claim)) { seen.smooth += 1; assert.equal(bad, 0, `${tag}：${p.because}`); assert.equal(p.tone, 'good', tag); }
    if (p.claim === '另一半幫得上忙，相處要多花心思') { seen.helped += 1; assert.ok(good > 0 && bad > 0, `${tag}：${p.because}`); assert.equal(p.tone, 'info', tag); }
    if (p.claim === '緣分不缺，相處要多花心思') { seen.plain += 1; assert.ok(good === 0 && bad > 0, `${tag}：${p.because}`); assert.equal(p.tone, 'info', tag); }
    // 斷語「緣分不錯（八字、紫微同斷）」：八字這邊好的要比要小心的多（命裡有配偶星也算一個好）
    if (/緣分不錯/.test(m.verdict)) { seen.agree += 1; assert.ok(1 + good - bad > 0, `${tag}：${p.because}`); } else if (bad > good) seen.quiet += 1;
    // 財庫：八字有財庫，紫微說家用容易超支、或財帛宮卡關，不寫「天生存得了錢」；「被分走」要真的有比劫
    const k = buildTopic('money', C).points.find((x) => /^八字(?:沒)?有財庫/.test(x.because));
    if (/^八字有財庫（收藏/.test(k.because)) {
      const [home, taken, stuck] = [/家用支出容易超出預期/, /容易把錢分走/, /錢財容易起伏|來得快也去得快/].map((re) => re.test(k.because));
      const [key, claim] = taken ? ['shared', '有財庫，但要防錢被分走'] : stuck ? ['flow', '有財庫，但錢的進出要管好'] : home ? ['spend', '存得了錢，花費要抓緊'] : ['keep', '守得住：天生存得了錢'];
      seen[key] += 1;
      assert.deepEqual([k.claim, k.tone], [claim, key === 'keep' ? 'good' : 'info'], `${tag}：${k.because}`);
      if (key === 'spend') assert.match(k.so, /每個月的上限/, tag);
    }
    const h = helpOf(C);
    if (!h) continue;
    const care = /煞星多|有化忌/.test(h.because);
    const help = /吉星多|貴人的星/.test(h.because);
    if (/的資源$/.test(h.claim) || /^做事常有人幫忙$/.test(h.claim)) { seen.res += 1; assert.ok(help && !care, `${tag}：${h.claim}／${h.because}`); }
    if (/幫忙，|幫得上忙，/.test(h.claim)) { seen.both += 1; assert.ok(help && care, `${tag}：${h.claim}／${h.because}`); }
    if (help && care) assert.match(h.claim, /幫忙，|幫得上忙，/, `${tag}：${h.because}`);
    if (/別一肩扛$/.test(h.claim)) seen.friends += 1;
  }
  assert.ok(Object.values(seen).every((n) => n > 0), JSON.stringify(seen));
});

test('貴人（未滿 18 歲）：不叫孩子跑客戶、找主管、合夥借貸、求職；紫微管同學和爸媽師長；綜合解讀的人際也用孩子的講法', () => {
  const T = (input) => buildTopic('helpers', ctxOf(input));
  // 12/15 重現時看六歲小孩抓到的原句：同事來往、求職找合作、合夥借貸、客戶要顧、多跑客戶、教人寫文章介紹工作、父母宮管長輩上司
  const WORK = /案子|主管|客戶|合夥|生意|作保|同事|求職|帶新人|教學生|晚輩|回診|人脈|帶的人|並肩打拚|自己拍板|參考就好|錢的事|介紹工作|寫文章|上司|部屬|借貸|投資/;
  const badges = new Set(['師長貴人', '朋友貴人', '知音貴人', '機會貴人', '督促貴人']);
  const seen = { tianyi: 0, good: 0, care: 0, friendsBad: 0, crowd: 0, zw: 0, zwSocial: 0 };
  for (let i = 0; i < 60; i += 1) {
    const input = at(2009 + (i % 12), 1 + ((i * 5) % 12), 1 + ((i * 7) % 28));
    const C = ctxOf(input, { gender: i % 2 ? '女' : '男' });
    const m = buildTopic('helpers', C);
    const tag = `${input.date.y}/${input.date.m}/${input.date.d}`;
    assert.ok(badges.has(m.badge), `${tag}：${m.badge}`);
    const kid = kidPart(m, input.date.y);
    for (const t of textsOf(kid)) assert.doesNotMatch(t, WORK, `${tag}：${t}`);
    for (const y of kid.years.all) for (const w of y.why) assert.doesNotMatch(w, WORK, `${tag}：${w}`);
    assert.deepEqual(lintMaster(m, { minPoints: 2, birthYear: input.date.y, year: 2026 }), [], tag);
    if (m.points[0].so === '多和這些生肖的老師、同學來往；交朋友仍以人品為先。') seen.tianyi += 1;
    if (m.points.some((p) => p.so === '找好老師、參加營隊和比賽，排在這幾年。')) seen.good += 1;
    if (m.points.some((p) => p.so === '這幾年交朋友多留心，東西、零用錢不隨便借。')) seen.care += 1;
    if (m.points.some((p) => p.claim.endsWith('同學、朋友的事別一肩扛'))) seen.friendsBad += 1;
    if (m.points.some((p) => ['大人照顧得多，別太依賴', '朋友多，自己的主意要拿穩'].includes(p.claim))) seen.crowd += 1;
    if (m.points.some((p) => /（管(同學、朋友|爸媽、師長)）/.test(p.because || ''))) seen.zw += 1;
    // 綜合解讀的人際：八字、紫微兩句都用孩子的講法（紫微交友宮管同學、朋友，不寫「朋友、部屬與人脈」：12/15 使用者回報的第 4 項）
    const social = C.reading.areas.find((x) => x.id === 'social');
    for (const p of (social ? social.points : []).filter((x) => x.system === '八字' || x.system === '紫微')) {
      assert.doesNotMatch(p.text, WORK, `${tag}：${p.text}`);
      if (/^交友（僕役）宮/.test(p.text)) seen.zwSocial += 1;
    }
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `${k} 沒掃到`);
});

test('紫微交友宮管的人照年紀換字：孩子是同學、朋友，六十歲以上是朋友、晚輩；上班年紀照舊', () => {
  assert.equal(palaceDomain('僕役'), '朋友、部屬與人脈');
  assert.equal(palaceDomain('僕役', 'work'), '朋友、部屬與人脈');
  assert.equal(palaceDomain('僕役', 'young'), '同學、朋友與人緣');
  assert.equal(palaceDomain('僕役', 'old'), '朋友、晚輩與人脈');
  // 交友宮沒有主星、借對宮（兄弟宮）時，四化寫在兄弟宮：也不寫「同事與合作夥伴」
  assert.equal(palaceDomain('兄弟', 'young'), '兄弟姊妹、同學之間');
  assert.equal(palaceDomain('兄弟', 'old'), '兄弟姊妹、老朋友之間');
  assert.equal(palaceDomain('兄弟'), '兄弟姊妹、同事與合作夥伴之間');
  assert.equal(mutagenIn('化忌', '僕役', 'young'), '化忌在僕役：同學、朋友與人緣容易牽掛、執著或卡關，是這張盤最需要用心的地方。');
  assert.equal(mutagenIn('化祿', '僕役'), '化祿在僕役：朋友、部屬與人脈容易有收穫、順利，緣分深。');
  // 綜合解讀人際那一句：81 歲的阿嬤（虛構，1945/2/2）不寫部屬、同事；36 歲的王小明照舊
  const social = (input, gender) => ctxOf(input, { gender }).reading.areas.find((x) => x.id === 'social').points.filter((p) => /^交友（僕役）宮/.test(p.text));
  const old = [1945, 1946, 1950, 1955].flatMap((y, i) => social(at(y, 2 + i, 2 + i), '女'));
  assert.ok(old.length > 0);
  for (const p of old) assert.doesNotMatch(p.text, /部屬|同事/, p.text);
  const ming = social({ ...at(1990, 8, 15), time: { h: 6, mi: 20 } }, '男');
  assert.equal(ming.length, 1);
  assert.match(ming[0].text, /朋友、部屬與人脈|同事與合作夥伴/);
});

test('人生專題（未滿 18 歲）：財運、感情、置產的年份從 18 歲起，講零用錢、存錢習慣；考試、健康年份照舊、不講證照和喝酒；不帶去樂透', () => {
  // 12/15 用虛構的六歲小孩重現的原句：「加薪、換工作、投資自己、置產排在這幾年」「感情運旺：2029（9 歲）」
  // 「命無財庫，買房就是最好的強迫儲蓄」「頭期款從現在開始存」「想考的證照今年就報」「少喝酒」「保險先安排好」、樂透連結
  const NOW_ADULT = /加薪|換工作|置產排在|強迫儲蓄|頭期款從現在|存款存好|房貸|薪水一進來|緊急預備金|高槓桿|看房、簽約|證照|升等|合約、報名|喝酒|保險|過勞|彩券|樂透|今年拼一下/;
  const seen = { pian: 0, base: 0, vault: 0, open: 0, none: 0, wifeJi: 0, wifeBad: 0, wifeOk: 0, kidHabit: 0, lead: 0 };
  // 財庫已沖開（辰戌都在）的孩子很少：另外放一個 2012/2/7 04:00（戊日，財庫辰、被戌沖開）
  const kids = [...Array.from({ length: 48 }, (_, i) => at(2009 + (i % 12), 1 + ((i * 5) % 12), 1 + ((i * 7) % 28))), { ...at(2012, 2, 7), time: { h: 4, mi: 0 } }];
  for (const [i, input] of kids.entries()) {
    const by = input.date.y;
    const C = ctxOf(input, { gender: i % 2 ? '女' : '男' });
    assert.equal(C.life, 'young');
    const tag = `${by}/${input.date.m}/${input.date.d}`;
    for (const { id } of TOPIC_LIST) {
      const m = buildTopic(id, C, { name: '小寶' });
      assert.deepEqual(lintMaster(m, { birthYear: by, year: 2026 }), [], `${tag} ${id}`);
      const grown = ['money', 'love', 'home'].includes(id);
      // 年份：長大以後的事從 18 歲那年起 10 年；現在的事（貴人、考試、健康）照舊從今年起
      assert.deepEqual(m.years.all.map((y) => y.year), grown ? Array.from({ length: 10 }, (_, k) => by + 18 + k) : C.years, `${tag} ${id}`);
      for (const p of m.points) for (const y of String(p.claim).match(/(?<!\d)20\d\d(?!\d)/g) || []) if (grown) assert.ok(Number(y) - by >= 18, `${tag} ${id}：${p.claim}`);
      if (grown) {
        assert.match(m.lead, new RegExp(`^小寶今年 \\d+ 歲，.+是長大以後的事：.*年份從 ${by + 18}（18 歲）起看。$`), `${tag} ${id}`);
        seen.lead += 1;
        assert.equal(m.grown.from, by + 18);
      } else assert.ok(!m.lead, `${tag} ${id} 不是長大以後的事，不用說明行`);
      // 看得到的字（斷語、叮嚀、三行結論、搭配看）和全部的怎麼做、步驟、加分都不講大人的事
      // 財運、感情、置產講的本來就是長大後（YOUNG_TOPIC），全部檢查；貴人、考試、健康只檢查 18 歲前（kidPart）
      const kid = grown ? m : kidPart(m, by);
      const visible = [m.lead, m.verdict, m.closing, ...pickTop(m.points).filter((p) => kid.points.includes(p)).flatMap((p) => [p.claim, p.sumSo || p.so]), ...m.combos.map((c) => `${c.label}${c.why}`)];
      const all = [...visible, ...kid.points.map((p) => p.so), ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...(m.channels || []).map((c) => c.label)];
      // 感情的年份是 18 歲以後：那幾年「想認識人、談婚嫁」照講（年份已經是大人的年紀）
      for (const t of all.filter(Boolean)) assert.doesNotMatch(t, NOW_ADULT, `${tag} ${id}：${t}`);
      for (const y of kid.years.all) for (const w of y.why) assert.doesNotMatch(w, /證照|升等/, `${tag} ${id}：${w}`);
      if (id === 'money') {
        assert.ok(!m.channels.some((c) => c.id === 'lottery'), `${tag} 孩子不列彩券`);
        assert.ok(m.closing.includes('小寶'), m.closing);
        if (m.closing.startsWith('意外的錢')) seen.pian += 1; else seen.base += 1;
      }
      if (id === 'home') {
        const v = m.verdict.includes('命帶財庫') ? 'vault' : m.verdict.includes('已沖開') ? 'open' : 'none';
        seen[v] += 1;
        assert.doesNotMatch(m.verdict, /買房/, m.verdict);
      }
      if (id === 'love') {
        // 「搭配看」不帶孩子去配對（那一頁講的是大人的感情），改看家人關係（2027-01-02）
        assert.deepEqual(m.combos.map((c) => [c.label, c.go]), [['家人關係', ['destiny', { tool: 'family' }]]], tag);
        const so = m.points.map((p) => p.so).join('');
        if (so.includes('長大後把期待說出口')) seen.wifeJi += 1;
        if (so.includes('長大後固定安排')) seen.wifeBad += 1;
        if (so.includes('長大後重要的決定')) seen.wifeOk += 1;
      }
      if (id === 'health' && /看書寫字|別玩到累過頭/.test(m.verdict + m.points.map((p) => p.so).join(''))) seen.kidHabit += 1;
    }
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `${k} 沒掃到`);
});

test('人生專題：看大人、看長輩的講法和年份不受孩子版影響（18 歲當年起算大人）', () => {
  // 18 歲那一年起是大人：年份從今年起、沒有說明行、還是會帶去樂透
  for (const [y, life] of [[2008, 'work'], [1990, 'work'], [1945, 'old']]) {
    const C = ctxOf(at(y, 3, 3));
    assert.equal(C.life, life, String(y));
    for (const id of ['money', 'love', 'home']) {
      const m = buildTopic(id, C);
      assert.deepEqual(m.years.all.map((x) => x.year), C.years, `${y} ${id}`);
      assert.ok(!m.lead && !m.grown, `${y} ${id}`);
    }
    assert.ok(buildTopic('money', C).combos.some((c) => c.label === '樂透'), String(y));
  }
  // 17 歲還是孩子
  assert.equal(ctxOf(at(2009, 3, 3)).life, 'young');
});

test('年份那幾點的「怎麼做」：只點名一個年份寫「這一年」，兩個以上才寫「這幾年」', () => {
  // 2026-12-27 把整本印出來才看到：「居家要守：2029（39 歲）」接「這幾年先不裝修、不換屋」，讀起來像漏列了年份
  const seen = { one: 0, many: 0 };
  for (let y = 1946; y <= 2014; y += 4) {
    for (const [m, d, g] of [[1, 15, '男'], [8, 15, '女']]) {
      const C = ctxOf(at(y, m, d), { gender: g });
      for (const { id } of TOPIC_LIST) for (const p of buildTopic(id, C).points) {
        const n = (p.claim.match(/\d{4}（\d+ 歲）/g) || []).length;
        if (!n || !/這幾年|這一年/.test(p.so)) continue;
        seen[n === 1 ? 'one' : 'many'] += 1;
        assert.doesNotMatch(p.so, n === 1 ? /這幾年/ : /這一年/, `${y}/${m}/${d} ${id}：${p.claim}／${p.so}`);
      }
    }
  }
  assert.ok(seen.one > 15 && seen.many > 40, JSON.stringify(seen));
});

test('缺資料時：沒有紫微照實說沒算進來；沒有性別不看配偶星；沒有八字的專題不硬排', () => {
  const noZw = ctxOf(INPUT, { ziwei: false });
  assert.equal(noZw.zyear(2026), null);
  assert.deepEqual(buildTopic('home', noZw).notes, ['沒有出生時間或性別：紫微裡看房子的地方沒有算進來。']);
  for (const { id } of TOPIC_LIST) assert.ok(buildTopic(id, noZw).years.all.length === 10, id);
  const noGender = ctxOf(INPUT, { gender: '' });
  const love = buildTopic('love', noGender);
  assert.match(love.notes[0], /^沒有性別：八字和紫微裡看另一半的地方都不能看/);
  assert.ok(!love.points.some((p) => /配偶星/.test(`${p.claim}${p.because}`)), '沒有性別：不提配偶星');
  // 男命看財星、女命看官殺（子平的配偶星），兩種寫法分得出來
  assert.ok(buildTopic('love', ctxOf(INPUT)).points.some((p) => p.because.includes('男命以財星為妻星')));
  assert.ok(buildTopic('love', ctxOf(INPUT, { gender: '女' })).points.some((p) => p.because.includes('女命以官殺為夫星')));
  // 沒有八字：財運、貴人、置產、考試、健康都不排；感情只剩「說法分散」
  const none = topicContext({ today: TODAY });
  for (const id of ['money', 'helpers', 'home', 'study', 'health']) assert.equal(buildTopic(id, none), null, id);
  assert.match(buildTopic('love', none).verdict, /愛的方式沒有一致的斷法/);
  assert.equal(buildTopic('nope', none), null);
});

test('三種常見的人（有時間的男生、有時間的女生、不知道時間的長輩）六個專題都過文案檢查', () => {
  for (const C of [ctxOf(INPUT), ctxOf(at(1985, 1, 1), { gender: '女' }), ctxOf({ ...at(1958, 3, 9), time: null }, { ziwei: false })]) {
    // 給出生年：每個年份後面都要括號歲數（2026-12-12「年份會發生的事情，都括弧幾歲」）
    for (const { id } of TOPIC_LIST) assert.deepEqual(lintMaster(buildTopic(id, C), { birthYear: C.bazi.birthYear, year: 2026 }), [], id);
  }
});

test('健康：講最旺和最弱的五行對應哪裡、附日常保養；一定附「不能取代醫療」', () => {
  const C = ctxOf(INPUT);
  const m = buildTopic('health', C);
  const c = C.bazi.wuxing.withHidden;
  const order = ['木', '火', '土', '金', '水'].sort((a, b) => c[b] - c[a]);
  assert.match(m.verdict, new RegExp(`保養重點是「${order[4]}」`));
  assert.equal(m.badge, `保養「${order[4]}」`);
  assert.match(m.points[0].because, new RegExp(`「${order[4]}」最少`));
  assert.match(m.points[1].because, new RegExp(`「${order[0]}」是你八字裡最多的五行`));
  assert.ok(m.notes.some((t) => /不能取代醫療/.test(t)));
  assert.ok(m.remedies[0].steps.some((t) => /先看醫生/.test(t)));
});

test('健康：含藏干一樣少時挑實際份量更輕的五行，不是照木火土金水的順序硬挑', () => {
  // 1976-04-19 10:00（丙辰 壬辰 辛丑 癸巳）：含藏干木、火都是 2；木只藏在兩個辰的餘氣裡、天干地支本氣都沒有，
  // 火卻透在年干、坐在時支。以前同分照順序挑到火，和畫面上「五行缺木」自相矛盾
  const C = ctxOf(at(1976, 4, 19), { gender: '女' });
  const c = C.bazi.wuxing.withHidden;
  assert.equal(c.木, c.火);
  assert.ok(C.bazi.wuxing.missing.includes('木'));
  const m = buildTopic('health', C);
  assert.equal(m.badge, '保養「木」');
  assert.match(m.verdict, /保養重點是「木」/);
  assert.match(m.points[0].because, /「木」最少（2，和火一樣多；.*「木」最輕）/);
  assert.deepEqual(lintMaster(m), []);
});

test('健康和人生時間軸同一套身體提醒：時間軸列「身體健康」的年份，健康專題都要講到，不會說「沒有特別要小心」', () => {
  // 2026-12-12 使用者回報：健康專題說未來 10 年沒有要小心的年份，人生時間軸卻在好幾年列「身體健康」。
  // 原因是健康專題自己挑（伏吟、天剋地沖、沖日支、太歲各算），不看災煞、白虎、羊刃；虛構的 144 張盤有 40 張打架。
  // 1960-01-03、1960-03-03、1960-05-03 都是當時打架的盤（10 點、男，沒有紫微）
  for (const input of [at(1960, 1, 3), at(1960, 3, 3), at(1960, 5, 3), INPUT]) {
    const bazi = buildBazi(input, { gender: '男', today: TODAY });
    const L = buildLifeline({ bazi, natal: null, birth: input.date, today: TODAY, gender: '男' });
    const lineYears = L.years.filter((y) => y.focus.some((f) => f.topic === 'health')).map((y) => y.year);
    const m = buildTopic('health', topicContext({ bazi, gender: '男', today: TODAY }));
    const text = textsOf(m).join('\n');
    const label = `${input.date.y}-${input.date.m}-${input.date.d}`;
    assert.ok(lineYears.length, `${label} 這張盤時間軸要有身體健康（測試資料不對）`);
    assert.doesNotMatch(text, /沒有特別要小心/, label);
    for (const y of lineYears) assert.ok(text.includes(String(y)), `${label}：時間軸 ${y} 有身體健康，健康專題沒講`);
    // 反過來：健康專題挑出最要照顧的年份，時間軸也一定有（沒有紫微時，健康年份只來自時間軸那一套）
    for (const y of m.years.care) assert.ok(lineYears.includes(y.year), `${label}：健康專題挑 ${y.year}，時間軸沒有`);
  }
});

test('看別人時講的是對方：六個專題的字用名字或不寫主詞，不把對方寫成「你」；「命理的提醒只是叫你多注意」是對看的人說，保留；自己看照舊對你說', () => {
  const MOM = { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const C = ctxOf(MOM, { gender: '女' });
  for (const { id } of TOPIC_LIST) {
    const m = buildTopic(id, C, { name: '媽媽' });
    assert.match(m.verdict, /^媽媽/, id);
    assert.deepEqual(youLines(m, /叫你多注意/g), [], id);
  }
  // 財星那一句改前寫「你命中正財…」、年份寫「（對你有利）」
  const money = buildTopic('money', C, { name: '媽媽' });
  assert.ok(money.points.some((p) => /媽媽命中正財/.test(p.because)));
  assert.ok(money.years.all.some((y) => y.why.some((w) => /對媽媽(有利|不利)/.test(w))));
  const self = buildTopic('money', ctxOf(INPUT));
  assert.match(self.verdict, /^你/);
});
