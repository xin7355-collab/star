// 人生專題：財運（正財、偏財是哪一型、賺錢方式的適合程度、時機）、感情、貴人、置產、考試、健康。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { topicContext, buildTopic, rankChannels, TOPIC_LIST, whenClosing } from '../js/core/topics.js';
import { CHANNELS } from '../js/core/topics-texts.js';
import { lintMaster } from './helpers/copy-lint.js';
import { pickTop } from '../js/ui/master.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildReading } from '../js/core/reading.js';
import { computeMaya } from '../js/core/maya.js';
import { buildLifeline } from '../js/core/lifeline.js';

const TODAY = { y: 2026, m: 11, d: 29 };
const INPUT = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const at = (y, m, d) => ({ date: { y, m, d }, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null });
const table = yearMutagenTable();

/** 排一個人的盤組成人生專題的資料；patch 可以改紫微財帛宮的主星（測「八字、紫微一致或相反」用） */
function ctxOf(input, { gender = '男', ziwei = true, quiz = null, caiMajor = null } = {}) {
  const bazi = buildBazi(input, { gender, today: TODAY });
  let zw = ziwei && gender ? buildZiwei(input, { gender, at: TODAY }) : null;
  if (zw && caiMajor) {
    zw = structuredClone(zw);
    zw.palaces.find((p) => p.name === '財帛').major = caiMajor.map((name) => ({ name, mutagen: null }));
  }
  const natal = buildNatal(input);
  const reading = buildReading({ natal, bazi, ziwei: zw, birth: input.date, maya: computeMaya(input.date), today: TODAY, gender, bloodType: '' });
  return topicContext({ bazi, ziwei: zw, natal, reading, quiz, gender, today: TODAY, table: zw ? table : null, lifePath: reading.lifePathNumber });
}
const textsOf = (m) => [m.badge, m.verdict, ...m.points.flatMap((p) => [p.claim, p.because, p.so]).filter(Boolean), ...m.why.map((w) => w.text), ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...m.notes,
  ...m.years.all.flatMap((y) => y.why), ...(m.channels || []).flatMap((c) => [c.label, c.note, ...c.reasons.map((r) => r.text)]), ...m.combos.flatMap((c) => [c.label, c.why])];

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
  assert.match(buildTopic('helpers', C, { name: '小明' }).verdict, /^小明的貴人屬/);
});

// 2026-12-13 口吻範本（當面算命的老師）：最後一句「老師叮嚀」講什麼時候轉、現在做什麼，依算出來的結果組，不能每張同一句
test('人生專題的老師叮嚀：最早的好年份是今年、以後、沒有各一句；貴人依從哪裡來；健康把「缺一樣」講成正常、看醫生那句一定留', () => {
  const close = (input, id, o) => buildTopic(id, ctxOf(input), o).closing;
  // 1990/8/15 男：今年財運、置產就旺，考運 2027 起轉旺，感情 2029 緣分到，長輩貴人，健康今年要顧。
  // 哪一年旺已經寫在斷語和三行結論：叮嚀不再判一次（12/13 截圖「今年財運就旺」接在「2026（36 歲）財運最旺」後面），只講做法
  assert.equal(close(INPUT, 'money'), '今年拼一下就有：賺到的先存起來。');
  // 三行結論的「怎麼做」已經講的（想認識人、到那一年主動一點、頭期款和緩衝金備好就可以看房）叮嚀不再講一次（12/13 收尾 3）
  assert.equal(close(INPUT, 'love'), '感情不用急：先把自己照顧好，生活圈多走動。');
  assert.equal(close(INPUT, 'helpers'), '有事先開口問長輩、上司：你一開口，他們就願意幫。');
  assert.equal(close(INPUT, 'helpers', { name: '小明' }), '有事先開口問長輩、上司：小明一開口，他們就願意幫。', '看家人時用名字');
  assert.equal(close(INPUT, 'home'), '頭期款和緩衝金先備好：看到對的就出手。');
  assert.equal(close(INPUT, 'study'), '現在開始準備：考運一到，拼一下就有。');
  assert.equal(close(INPUT, 'health'), '五行總會偏一邊，顧好「火」就好：今年健康檢查先排好，不舒服就早點看醫生。');
  // 健康檢查交給叮嚀講：三行結論的「怎麼做」用短版（sumSo），不先講一次；完整解讀照樣寫全
  const hp = buildTopic('health', ctxOf(INPUT)).points.find((p) => p.top);
  assert.doesNotMatch(hp.sumSo, /健康檢查/);
  assert.match(hp.so, /健康檢查/, '完整解讀照樣寫全');
  // 紫微疾厄宮化忌那點也一樣（1945/11/3 巳時男：這點在三行結論裡）：看醫生、健康檢查是叮嚀那句，三行結論的「怎麼做」不先講一次
  const h45 = buildTopic('health', ctxOf(at(1945, 11, 3)));
  const zj = h45.points.find((p) => p.claim === '身體是最該照顧的地方');
  assert.ok(pickTop(h45.points).includes(zj), '這點要在三行結論裡才測得到');
  assert.match(h45.closing, /健康檢查.+醫生/);
  assert.doesNotMatch(zj.sumSo, /醫生|健康檢查/);
  assert.match(zj.so, /醫生/, '完整解讀照樣寫全');
  // 其他分支：十年內沒有財運旺、置產旺的年份；朋友貴人、自己找貴人、朋友的事要防；身體要顧的年份在以後
  assert.equal(close(at(1965, 5, 20), 'money'), '錢是慢慢存出來的：守住存錢的規則，到老都穩。');
  assert.equal(close(at(1965, 5, 20), 'home'), '房子不用急：不跟風、不硬撐，量力就好。');
  assert.equal(close(at(1965, 5, 20), 'health'), '五行總會偏一邊，顧好「水」就好：2029 年（64 歲）前把健康檢查排好，不舒服就早點看醫生。');
  assert.equal(close(at(1950, 3, 2), 'helpers'), '聚會要去、有空就約：人家幫了你，記得回報。');
  assert.equal(close(at(1950, 5, 20), 'helpers'), '貴人要自己找：聚會要去，該道謝就道謝，人脈就是這樣來的。');
  // 「借錢、作保：錢和責任一開始就寫清楚」是三行結論的「怎麼做」，叮嚀只給態度（12/13 收尾 3）
  assert.equal(close(at(1953, 10, 30), 'helpers'), '朋友照交，心不用太軟：該說不就說不。', '朋友的事要防時，不叫人把朋友當資源');
  // 七十幾歲不講「把本事練好」「頭期款從現在開始存」
  assert.equal(close(at(1950, 3, 2), 'money'), '現在先守住存款：財運到了自然接得住，不用急。');
  assert.equal(close(at(1950, 3, 2), 'home'), '資金先備好：時機到了再出手，不用急。');
  // 共用的年份分支：沒有出生年時年份不黏字
  const C = { years: Array.from({ length: 10 }, (_, i) => 2026 + i), bazi: null };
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
  assert.equal(buildTopic('money', fx).verdict, '你是正財命，錢靠本業穩穩累積；財來接得住，錢要靠方法守；2026（36 歲）財運最旺。');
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
    ['錢不會自己留下來：要靠方法守', '最適合：本業薪水、專業接案、長期投資', '財運旺：2026（36 歲）、2027（37 歲）、2034（44 歲）']);
});

test('財運的內容：哪一型、接不接得住、守不守得住、最適合的方式、時機，每一點都有原因；8 種方式都列；註明不是投資建議', () => {
  const m = buildTopic('money', ctxOf(INPUT));
  assert.deepEqual(m.channels.map((c) => c.id).sort(), CHANNELS.map((c) => c.id).sort());
  assert.deepEqual(m.points.map((p) => p.claim), [
    '正財型：錢靠本業和專業穩穩累積', '財來接得住：賺錢的事你做得順手', '錢不會自己留下來：要靠方法守',
    '最適合：本業薪水、專業接案、長期投資', '財運旺：2026（36 歲）、2027（37 歲）、2034（44 歲）', '守財：2030（40 歲）、2033（43 歲）']);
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

test('貴人：天乙貴人看日干和年干（壬日、庚年 → 屬兔、蛇、牛、羊）；長輩或朋友是主要助力看印星、比劫', () => {
  const C = ctxOf(INPUT);
  assert.equal(C.bazi.dayMaster.gan, '壬');
  assert.equal(C.bazi.pillars[0].gan, '庚');
  const m = buildTopic('helpers', C);
  assert.match(m.verdict, /^你的貴人屬兔、蛇、牛、羊，/);
  assert.equal(m.points[0].claim, '屬兔、蛇、牛、羊的人是你的貴人');
  assert.match(m.points[0].because, /天乙貴人（最有名的貴人星）以日干、年干查：你日干壬、年干庚/);
  assert.ok(['長輩貴人', '朋友貴人', '主動經營'].includes(m.badge));
  // 瑪雅支持位由畫面傳進來，有才講
  const withMaya = buildTopic('helpers', { ...C, mayaAnalog: '「白巫師」（擅長療癒）' });
  assert.ok(withMaya.points.some((p) => p.because === '瑪雅曆的支持位（最能幫你的那種人）是「白巫師」（擅長療癒）。'));
});

test('缺資料時：沒有紫微照實說沒算進來；沒有性別不看配偶星；沒有八字的專題不硬排', () => {
  const noZw = ctxOf(INPUT, { ziwei: false });
  assert.equal(noZw.zyear(2026), null);
  assert.deepEqual(buildTopic('home', noZw).notes, ['沒有出生時間或性別：紫微田宅宮沒有算進來。']);
  for (const { id } of TOPIC_LIST) assert.ok(buildTopic(id, noZw).years.all.length === 10, id);
  const noGender = ctxOf(INPUT, { gender: '' });
  const love = buildTopic('love', noGender);
  assert.match(love.notes[0], /^沒有性別：八字的配偶星、紫微夫妻宮都不能看/);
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
