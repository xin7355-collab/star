// 人生專題：財運（正財、偏財是哪一型、賺錢方式的適合程度、時機）、感情、貴人、置產、考試、健康。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { topicContext, buildTopic, rankChannels, TOPIC_LIST } from '../js/core/topics.js';
import { CHANNELS, MONEY_TERMS } from '../js/core/topics-texts.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { buildReading } from '../js/core/reading.js';
import { computeMaya } from '../js/core/maya.js';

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
const textsOf = (m) => [m.badge, m.verdict, ...m.why.map((w) => w.text), ...m.remedies.flatMap((r) => [r.title, ...r.steps]), ...m.boosts, ...m.notes,
  ...m.years.all.flatMap((y) => y.why), ...(m.channels || []).flatMap((c) => [c.label, c.note, ...c.reasons.map((r) => r.text)]), ...(m.terms || []), ...m.combos.flatMap((c) => [c.label, c.why])];

test('六個專題都排得出來：沒有 undefined／null 之類的字、依據都標「在看哪件事」、未來 10 年逐年都有、搭配看的連結都連得到', () => {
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
    assert.match(m.verdict, /^老師看你的/);
    // 結論一件事一行（手機上一大段看不完）：每一行都是完整的句子
    for (const line of m.verdict.split('\n')) assert.match(line, /^.{6,}。$/, `${id}: ${line}`);
    assert.ok(m.why.length >= 2, id);
    for (const w of m.why) {
      assert.ok(['good', 'bad', 'info'].includes(w.tone), `${id}: ${w.text}`);
      assert.match(w.text, /^[^｜]{2,6}｜/, `${id}: 依據要標在看哪件事：${w.text}`);
    }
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
  assert.match(buildTopic('helpers', C, { name: '小明' }).verdict, /^老師看小明的貴人/);
});

test('財運是哪一型：八字財星和紫微財帛宮一起看——一致就說一致、相反就說兩種都有、只有一邊照實標是誰的看法', () => {
  const badge = (C) => buildTopic('money', C).badge;
  const verdict = (C) => buildTopic('money', C).verdict;
  // 範例盤：八字財星不明顯（經營累積），紫微財帛宮天同、太陰（正財）→ 採紫微的看法
  const fx = ctxOf(INPUT);
  assert.equal(badge(fx), '正財型');
  assert.match(verdict(fx), /「正財型」（紫微的看法）/);
  assert.ok(buildTopic('money', fx).why.some((w) => /^錢從哪裡來｜紫微：財帛宮有天同、太陰，正財型/.test(w.text)));
  assert.equal(badge(ctxOf(INPUT, { caiMajor: ['貪狼'] })), '偏財型');
  // 沒有紫微：只看八字，財星不明顯就是經營累積型，不標「誰的看法」
  const noZw = ctxOf(INPUT, { ziwei: false });
  assert.equal(badge(noZw), '經營累積型');
  assert.match(verdict(noZw), /「經營累積型」——/);
  assert.ok(!buildTopic('money', noZw).why.some((w) => /紫微/.test(w.text)));
  // 1985-01-01 10:00：八字偏財比較多
  const pian = at(1985, 1, 1);
  assert.match(verdict(ctxOf(pian, { gender: '女', caiMajor: ['貪狼'] })), /「偏財型」（八字、紫微一致）/);
  assert.match(verdict(ctxOf(pian, { gender: '女', caiMajor: ['武曲'] })), /「正財偏財都有」（八字看偏財、紫微看正財，兩種都有）/);
  assert.match(verdict(ctxOf(pian, { gender: '女', caiMajor: [] })), /「偏財型」（八字的看法）/);
  // 1985-01-02 10:00：八字正財比較多
  assert.match(verdict(ctxOf(at(1985, 1, 2), { gender: '女', ziwei: false })), /「正財型」（八字的看法）/);
});

test('財運的內容：正財偏財的白話、8 種賺錢方式都列（附原因）、守財做法、時機；註明不是投資建議', () => {
  const m = buildTopic('money', ctxOf(INPUT));
  assert.deepEqual(m.terms, MONEY_TERMS);
  assert.deepEqual(m.channels.map((c) => c.id).sort(), CHANNELS.map((c) => c.id).sort());
  assert.ok(m.why.some((w) => w.text.startsWith('錢從哪裡來｜')) && m.why.some((w) => w.text.startsWith('接不接得住｜')) && m.why.some((w) => w.text.startsWith('守不守得住｜')));
  const lines = m.verdict.split('\n');
  assert.deepEqual(lines.map((t) => t.split('：')[0]), ['老師看你的財運', '接不接得住', '守不守得住', '最適合', '財運比較好的年份']);
  assert.match(lines[2], /^守不守得住：要注意沒有財庫（要靠制度存錢）/);
  assert.match(lines[3], /^最適合：「本業薪水」.+；不建議或只能小額：.*「彩券、抽獎」。$/);
  assert.deepEqual(m.remedies.map((r) => r.title), ['最適合你的賺錢方式', '不建議、或只能小額', '守財做法', '什麼時候衝、什麼時候守']);
  assert.match(m.notes[0], /^這不是投資建議/);
  assert.match(m.channels.find((c) => c.id === 'lottery').note, /只當娛樂/);
  // 壬水日主：2033 癸丑是劫財年 → 扣分、寫原因
  const y2033 = m.years.all.find((y) => y.year === 2033);
  assert.ok(y2033.score < 0);
  assert.ok(y2033.why.includes('劫財年（容易破財、被借錢）'));
  assert.ok(m.years.care.some((y) => y.year === 2033));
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
  assert.ok(row(weak, 'biz').reasons.some((x) => x.v === -2 && x.text.startsWith('身弱')));
  assert.ok(row(weak, 'spec').reasons.some((x) => x.v === -2 && x.text.startsWith('身弱')));
  assert.ok(!weak.top.some((c) => c.id === 'lottery'), '偏財型的彩券 +1 也不能進最適合');
  const bijie = rankChannels({ quiz: null, consensus: new Set() }, { ...base, bijie: true });
  assert.ok(row(bijie, 'spec').reasons.some((x) => x.text === '比劫多：容易被朋友帶著投資、破財'));
  const moody = rankChannels({ quiz: QUIZ[1], consensus: new Set(['steady']) }, base);
  assert.ok(row(moody, 'spec').reasons.some((x) => x.v === -2 && x.text.startsWith('測驗：情緒容易起伏')));
  assert.ok(row(moody, 'salary').reasons.some((x) => x.text === '個性穩重自律（好幾個系統一致）'));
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
  assert.match(m.verdict, /屬兔、蛇、牛、羊的人比較容易幫你/);
  assert.ok(m.why.some((w) => w.text.startsWith('貴人是誰｜天乙貴人')));
  assert.ok(['長輩貴人', '朋友貴人', '主動經營'].includes(m.badge));
  // 瑪雅支持位由畫面傳進來，有才講
  const withMaya = buildTopic('helpers', { ...C, mayaAnalog: '「白巫師」（擅長療癒）' });
  assert.ok(withMaya.why.some((w) => w.text === '貴人在哪裡｜瑪雅：支持位是「白巫師」（擅長療癒），這種人最能補你。'));
});

test('缺資料時：沒有紫微照實說沒算進來；沒有性別不看配偶星；沒有八字的專題不硬排', () => {
  const noZw = ctxOf(INPUT, { ziwei: false });
  assert.equal(noZw.zyear(2026), null);
  assert.deepEqual(buildTopic('home', noZw).notes, ['沒有出生時間或性別：紫微田宅宮沒有算進來。']);
  for (const { id } of TOPIC_LIST) assert.ok(buildTopic(id, noZw).years.all.length === 10, id);
  const noGender = ctxOf(INPUT, { gender: '' });
  const love = buildTopic('love', noGender);
  assert.match(love.notes[0], /^沒有性別：八字的配偶星、紫微夫妻宮都不能看/);
  assert.ok(!love.why.some((w) => /配偶星/.test(w.text)));
  // 男命看財星、女命看官殺（傳統說法），兩種寫法分得出來
  assert.ok(buildTopic('love', ctxOf(INPUT)).why.some((w) => w.text.includes('男命看財星')));
  assert.ok(buildTopic('love', ctxOf(INPUT, { gender: '女' })).why.some((w) => w.text.includes('女命看官殺')));
  // 沒有八字：財運、貴人、置產、考試、健康都不排；感情只剩「說法分散」
  const none = topicContext({ today: TODAY });
  for (const id of ['money', 'helpers', 'home', 'study', 'health']) assert.equal(buildTopic(id, none), null, id);
  assert.match(buildTopic('love', none).verdict, /各系統對你愛的方式說法分散/);
  assert.equal(buildTopic('nope', none), null);
});

test('健康：講最旺和最弱的五行對應哪裡、附日常保養；一定附「不能取代醫療」', () => {
  const C = ctxOf(INPUT);
  const m = buildTopic('health', C);
  const c = C.bazi.wuxing.withHidden;
  const order = ['木', '火', '土', '金', '水'].sort((a, b) => c[b] - c[a]);
  assert.match(m.verdict, new RegExp(`最弱的「${order[4]}」.+最旺的「${order[0]}」`));
  assert.equal(m.badge, `保養「${order[4]}」`);
  assert.ok(m.notes.some((t) => /不能取代醫療/.test(t)));
  assert.ok(m.remedies[1].steps.some((t) => /先看醫生/.test(t)));
});
