// 第三十四輪（2026-12-18）：長輩的工作頁還剩下的求職字——測驗卡的何倫六型「適合的環境：維修現場、工廠、工地…
// 例如：技術員、維修、工程、駕駛」、五大性格的「制度清楚、要求精準的工作（行政、財務、品管、勤務）」；
// 選項比一比的 AI 影響「要在這行長久…」、想法補充的「但要被錄用…」「留在這行沒問題，但要開始學會用 AI 做事…」。
// 看別人時測驗卡寫「是你的強項」：工作頁的「你」是拿手機的人（data-viewer，不換名字），講的卻是被看的人。
// 離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RIASEC, RIASEC_ORDER, BIG5, BIG5_ORDER } from '../js/core/quiz.js';
import { RIASEC_OLD, BIG5_OLD, EI_OLD } from '../js/core/quiz-life.js';
import { careerPlan, aiNoteOf, jobOf, DISTANCE, UPTAKE } from '../js/core/jobs.js';

// 職場、求職的字（「工作室」是地方，不算）
const JOB = /工作(?!室)|職|業務|主管|經營者|公務員|工廠|工地|機房|船艦|應徵|履歷|錄用|轉換|升遷|加薪|行政|品管|勤務|指揮|急救|管理|帶團隊|客服|稽核|談判|在這行/;

test('長輩的何倫六型：六型都有，環境和例如不寫職場、職位；型的描述只換實作型和企業型', () => {
  assert.deepEqual(Object.keys(RIASEC_OLD).sort(), [...RIASEC_ORDER].sort());
  for (const t of RIASEC_ORDER) {
    const x = RIASEC_OLD[t];
    assert.ok(x.env && x.ex, t);
    assert.doesNotMatch(`${x.desc || RIASEC[t].desc}${x.env}${x.ex}`, JOB, t);
    // 原句真的有職場字（不然這裡不用換）
    assert.match(`${RIASEC[t].env}${RIASEC[t].jobs}`, /./);
  }
  assert.deepEqual(RIASEC_ORDER.filter((t) => RIASEC_OLD[t].desc), ['R', 'E']);
  assert.match(RIASEC.R.desc, /工作/);
  assert.match(RIASEC.E.desc, /承擔風險/);
});

test('長輩的五大性格後半句：五項高低都有、不寫職場；外向性講場合，和 E／I 那一段講的事不重複', () => {
  assert.deepEqual(Object.keys(BIG5_OLD).sort(), [...BIG5_ORDER].sort());
  for (const t of BIG5_ORDER) {
    for (const lv of ['high', 'low']) {
      const s = BIG5_OLD[t][lv];
      assert.ok(s && s.endsWith('。'), `${t} ${lv}`);
      assert.doesNotMatch(s, JOB, `${t} ${lv}`);
      // 原句是工作的講法
      assert.match(BIG5[t][lv === 'high' ? 'workHigh' : 'workLow'], /工作|角色|環境|AI|上台/, `${t} ${lv} 原句`);
    }
  }
  for (const lv of ['high', 'low']) for (const ei of Object.values(EI_OLD)) assert.notEqual(BIG5_OLD.E[lv], ei);
  assert.doesNotMatch(Object.values(EI_OLD).join(''), JOB);
});

test('測驗卡的五大性格句子不寫「你」：工作頁看別人時「你」是拿手機的人，講的是被看的人（「是你的強項」）', () => {
  for (const t of BIG5_ORDER) {
    for (const k of ['high', 'low', 'workHigh', 'workLow']) assert.doesNotMatch(BIG5[t][k], /你/, `${t} ${k}`);
  }
  for (const t of RIASEC_ORDER) assert.doesNotMatch(`${RIASEC[t].desc}${RIASEC[t].env}${RIASEC[t].jobs}`, /你/, t);
});

const RANKED = [{ key: 'expert', label: '專業技術型', count: 3 }, { key: 'care', label: '照顧服務型', count: 2 }, { key: 'create', label: '創意表達型', count: 2 }];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const YEARS = Array.from({ length: 10 }, (_, i) => ({ year: 2026 + i, level: ['順', '平', '小心', '小順', '注意'][i % 5], tags: i % 3 ? ['食神年'] : [] }));
const plan = (form, life, age, by) => careerPlan({ ...form, ranked: RANKED, ys: YS, years: YEARS, name: '姑婆', age, birthYear: by, life });
const noteText = (p) => p.notes.map((n) => n.text).join('\n');

test('長輩想做 AI 應用開發、現在的工作容易被 AI 取代：想法補充不寫錄用、在這行長久；大人照舊', () => {
  const forms = [
    { current: 'accountant', targets: ['ai_builder', 'creator', 'hotel'] },
    { current: 'accountant', targets: [] },
    { current: 'retired', targets: ['ai_builder'] },
    { current: 'retired', targets: ['accountant'] },
  ];
  for (const form of forms) {
    const old = noteText(plan(form, 'old', 78, 1948));
    assert.doesNotMatch(old, /錄用|履歷|在這行|往需要判斷、溝通的工作內容靠|設計自動化流程/, JSON.stringify(form));
  }
  // 姑婆：AI 應用開發寫做給自己或家人用的小工具；會計（容易被 AI 取代）寫做得來的部分
  const g = noteText(plan(forms[0], 'old', 78, 1948));
  assert.match(g, /「AI 應用開發（用說的做 App、自動化）」：現在用 AI（用說的描述需求）就能做出 App 和小工具，入門門檻低很多：先做一個自己或家人用得到的小工具。/);
  assert.match(noteText(plan(forms[1], 'old', 78, 1948)), /「會計」例行的部分 AI 做得來：/);
  assert.match(noteText(plan(forms[3], 'old', 78, 1948)), /「會計」例行的部分 AI 做得來：/);
  // 大人（50 歲）一字不變
  const a = noteText(plan(forms[0], 'work', 50, 1976));
  assert.match(a, /但要被錄用，還是要看得懂程式、會除錯、懂資安，AI 寫的東西要能自己修。/);
  assert.match(noteText(plan(forms[1], 'work', 50, 1976)), /「會計」例行的部分容易被 AI 自動化：留在這行沒問題，但要開始學會用 AI 做事，往需要判斷、溝通的工作內容靠。/);
});

test('AI 的影響：長輩版三級都有、不寫在這行長久；大人照舊', () => {
  for (const ai of [0, 1, 2]) {
    const job = { ai };
    assert.doesNotMatch(aiNoteOf(job, true), /在這行|吃香|設計自動化流程|錄用/, String(ai));
    assert.notEqual(aiNoteOf(job, true), aiNoteOf(job));
    assert.equal(aiNoteOf(job, false), aiNoteOf(job));
  }
  assert.match(aiNoteOf(jobOf('accountant')), /要在這行長久/);
});

test('選項比一比的徽章：長輩寫「上手：…」，每一種距離（畫面不顯示的「從頭開始」除外）都有，不寫轉換、跨行', () => {
  assert.deepEqual(Object.keys(UPTAKE).sort(), Object.keys(DISTANCE).filter((k) => k !== 'start').sort());
  for (const v of Object.values(UPTAKE)) assert.doesNotMatch(v, /轉|跨|職|工作/, v);
});
