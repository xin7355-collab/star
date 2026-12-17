// 新興產業適配度：資料完整、排名給分、喜用五行加減分、AI 建議涵蓋每種工作性質。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMERGING, AI_ADVICE, AI_ADVICE_YOUNG, EMERGING_NOTE, EMERGING_NOTE_YOUNG, emergingFit } from '../js/core/emerging.js';
import { NATURES, buildCareer } from '../js/core/career.js';

test('每個產業都有說明、五行、適合的工作性質、四種角色和怎麼開始', () => {
  assert.equal(EMERGING.length, 13);
  for (const e of EMERGING) {
    assert.ok(e.desc && e.entry && e.name, e.id);
    assert.ok(e.wx.length && e.wx.every((w) => '木火土金水'.includes(w)), e.id);
    assert.ok(e.natures.length && e.natures.every((n) => NATURES[n]), e.id);
    for (const g of ['tech', 'bridge', 'creative', 'care']) assert.ok(e.roles[g], `${e.id} ${g}`);
  }
  for (const k of Object.keys(NATURES)) assert.ok(AI_ADVICE[k], k);
});

test('適配度：依工作性質的排名給分（不看票數多寡）＋喜用五行；理由寫出是哪個性質、哪個五行', () => {
  const nat = (key, count) => ({ key, label: NATURES[key].label, count });
  const ys = { primary: '火', secondary: '水', avoid: ['土', '金'] };
  const r = emergingFit({ ranked: [nat('research', 3), nat('expert', 2), nat('care', 1)], ys });
  const by = (id) => r.find((e) => e.id === id);
  // AI（研究＋技術、火水）：3＋2＋火 2＋水 1＝8；長照（只有助人 1 分、土是忌神）：1－1＝0
  assert.equal(by('ai').score, 8);
  assert.equal(by('ai').level, '很適合');
  assert.equal(by('silver').score, 0);
  assert.equal(by('silver').level, '要多花力氣');
  assert.match(by('silver').why[1], /「土」是你的忌神/);
  assert.match(by('ai').why[0], /研究分析型、專業技術型/);
  assert.equal(by('ai').role, EMERGING.find((e) => e.id === 'ai').roles.tech); // 最強的是研究分析 → 技術型角色
  // 由高到低排序
  for (let i = 1; i < r.length; i += 1) assert.ok(r[i - 1].score >= r[i].score);
  // 票數加倍，分數不變（資料比較完整的人不會每個產業都「很適合」）
  const doubled = emergingFit({ ranked: [nat('research', 6), nat('expert', 4), nat('care', 2)], ys });
  assert.deepEqual(doubled.map((e) => e.score), r.map((e) => e.score));
  // 沒有喜用神（八字算不出來）也能算，只看工作性質
  assert.equal(emergingFit({ ranked: [nat('create', 2)] }).find((e) => e.id === 'content').score, 3);
});

test('看孩子（未滿 18 歲）：新興產業的「怎麼開始」、AI 時代的建議改講現在可以做的，不講現在的工作、兼職、接案、投放；判斷和大人一樣', () => {
  // 2026-12-17 用虛構的小寶（6 歲）重現：AI 時代「AI 讓一人公司變得可行：用 AI 處理行銷、客服、記帳…」、新興產業
  // 「先把 AI 用進現在的工作」「先兼職，有穩定收入再轉全職」「先用小額資金或接案練投放」「金融背景補資料分析」
  const ADULT_WORK = /現在的工作|現職|兼職|全職|接案|小額資金|投放|背景|應徵|在職|職缺|履歷|轉職|證照課程|一人公司|行銷、客服、記帳|團隊|客戶|主管|下屬|試教|公司內部|產值|做決策/;
  const HEDGE = /或許|也許|大概|似乎|好像|說不定|比較容易|(?<!不)可能/;
  for (const e of EMERGING) {
    assert.ok(typeof e.kid === 'string' && e.kid.length > 20, e.id);
    assert.doesNotMatch(e.kid, ADULT_WORK, `${e.id}：${e.kid}`);
    assert.doesNotMatch(e.kid, HEDGE, e.id);
    assert.notEqual(e.kid, e.entry);
  }
  assert.equal(new Set(EMERGING.map((e) => e.kid)).size, EMERGING.length, '每個產業各講各的');
  for (const k of Object.keys(NATURES)) {
    assert.ok(AI_ADVICE_YOUNG[k], k);
    assert.doesNotMatch(AI_ADVICE_YOUNG[k], ADULT_WORK, `${k}：${AI_ADVICE_YOUNG[k]}`);
    assert.doesNotMatch(AI_ADVICE_YOUNG[k], HEDGE, k);
  }
  assert.equal(new Set(Object.values(AI_ADVICE_YOUNG)).size, Object.keys(AI_ADVICE_YOUNG).length);
  assert.doesNotMatch(EMERGING_NOTE_YOUNG, ADULT_WORK);
  assert.ok(EMERGING_NOTE_YOUNG.startsWith(EMERGING_NOTE.split('；')[0]), '適配度怎麼算和大人同一句');

  const nat = (key, count) => ({ key, label: NATURES[key].label, count });
  const ys = { primary: '火', secondary: '水', avoid: ['土', '金'] };
  for (const ranked of [[nat('free', 3), nat('create', 2)], [nat('research', 3), nat('expert', 2), nat('care', 1)], [nat('finance', 2), nat('sales', 2)]]) {
    const adult = emergingFit({ ranked, ys, who: '小寶' });
    const kid = emergingFit({ ranked, ys, who: '小寶', young: true });
    // 判斷（排序、分數、適配度、理由、角色）不變，只換怎麼開始
    const strip = ({ entry, ...x }) => x;
    assert.deepEqual(kid.map(strip), adult.map(strip));
    for (const e of kid) assert.equal(e.entry, EMERGING.find((x) => x.id === e.id).kid);
  }

  // 工作方向（buildCareer）傳 young：新興產業、AI 時代都用孩子版；大人照舊
  const today = { y: 2026, m: 12, d: 17 };
  for (let n = 1; n <= 9; n += 1) {
    const kid = buildCareer({ birth: { y: 2020, m: 5, d: 5 }, today, lifePathNumber: n, from: 2038, who: '小寶', young: true });
    assert.equal(kid.aiAdvice.text, AI_ADVICE_YOUNG[kid.ranked[0].key]);
    assert.ok(kid.emerging.every((e) => e.entry === EMERGING.find((x) => x.id === e.id).kid));
    const adult = buildCareer({ birth: { y: 1990, m: 8, d: 15 }, today, lifePathNumber: n });
    assert.equal(adult.aiAdvice.text, AI_ADVICE[adult.ranked[0].key]);
    assert.ok(adult.emerging.every((e) => e.entry === EMERGING.find((x) => x.id === e.id).entry));
  }
});
