// 軍職月退和現役年齡上限（第四十五輪）。2026-12-19 用虛構人物重現：68 歲的王大同填士官 15 年，老師卡寫
// 「2031（73 歲）服滿 20 年（還要 5 年）才能請領月退俸；現在離開只能依規定領一次退伍金…」；55 歲的阿姨填軍官 15 年，
// 路線排「撐到 2031（60 歲）領月退」——現役最晚到 58 歲（士官長、校官），撐不到 20 年。
// 依據：《陸海空軍軍官士官服役條例》第五、六、二十三條（民國 111 年 1 月 19 日修正公布版，維基文庫轉錄；全國法規資料庫這裡連不到）。
// 離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pensionOf } from '../js/core/work-profile.js';
import { careerPlan, careerMaster } from '../js/core/jobs.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';

const CAPS = '士官長、校官 58 歲，下士到上士、尉官 50 歲，將官另有規定';
const mil = (years, birthYear, more = {}) => pensionOf({ service: 'mil', years: String(years), thisYear: 2026, birthYear, ...more });

test('今年已經過了 58 歲還填軍職（年份相減 59 歲起）：是以前的工作，不算還要幾年、不說現在離開領什麼', () => {
  const past = mil(15, 1958, { who: '王大同' });
  assert.equal(past.id, 'past');
  assert.equal(past.text, `王大同今年 68 歲，已經過了軍職現役的年齡上限（${CAPS}），軍職是以前的工作：目前的工作改選現在做的事，或選「退休」。`);
  assert.equal(past.year, undefined, '沒有服滿 20 年的年份');
  // 不到 10 年也一樣（以前寫「離月退的門檻還遠：確定要轉的話，越早轉越容易」）
  assert.equal(mil(5, 1958).id, 'past');
  assert.match(mil(5, 1958).text, /^你今年 68 歲/);
  // 邊界：滿 58 歲那年就退伍，年份相減 59 歲整年不在現役；58 歲照算服滿 20 年那年
  assert.equal(mil(15, 1967).id, 'past');
  assert.equal(mil(15, 1968).id, 'cap');
});

test('照填的年資，服滿 20 年那年已經過了 58 歲：撐不到 20 年，不排撐到月退；滿 58 歲那年服滿的看月份，不下斷語', () => {
  const cap = mil(15, 1971, { rank: 'officer' });
  assert.deepEqual([cap.id, cap.year, cap.toGo, cap.tone], ['cap', 2031, 5, 'bad']);
  assert.equal(cap.text, `照填的年資，要到 2031（60 歲）才服滿 20 年，已經過了現役的年齡上限（${CAPS}）：撐不到 20 年，不能按月領退休俸。屆齡退伍的年份和能領什麼，先請人事單位試算。`);
  assert.doesNotMatch(cap.text, /一次退伍金/, '服現役未滿 3 年的沒有退伍金，不寫');
  assert.equal(mil(15, 1972).id, 'cap', '2031（59 歲）：滿 58 歲那年（2030）就退伍');
  const edge = mil(15, 1973);
  assert.equal(edge.id, 'wait', '2031（58 歲）：看月份');
  assert.match(edge.text, /^2031（58 歲）服滿 20 年（還要 5 年）才能請領月退俸；現在離開/);
  // 不到 10 年、服滿 20 年那年也過了上限：一樣撐不到（不說「還遠」）
  assert.equal(mil(5, 1981).id, 'cap');
  assert.equal(mil(5, 1990).id, 'early');
});

test('服滿 20 年那年過了 50 歲、今年還沒過 50 歲：下士到上士、尉官 50 歲就屆齡，要升到士官長、校官才撐得到（照階級講）', () => {
  const tail = '現在離開只能依規定領一次退伍金，兩者差多少依官階、年資而定，先請人事單位試算再決定。';
  assert.equal(mil(13, 1980, { rank: 'nco' }).text, `2033（53 歲）服滿 20 年（還要 7 年）才能請領月退俸；下士到上士 50 歲就屆齡退伍，要升到士官長（58 歲）才撐得到那一年；${tail}`);
  assert.match(mil(13, 1980, { rank: 'officer' }).text, /；尉官 50 歲就屆齡退伍，要升到校官（58 歲）才撐得到那一年；現在離開/);
  for (const rank of ['', 'enlisted']) {
    assert.match(mil(13, 1980, { rank }).text, /；下士到上士、尉官 50 歲就屆齡退伍，要升到士官長、校官（58 歲）才撐得到那一年；現在離開/, rank);
  }
  // 邊界：服滿那年 50 歲看月份、51 歲才講；今年已經過了 50 歲還在現役的，已經是士官長、校官
  assert.doesNotMatch(mil(13, 1983).text, /屆齡/);
  assert.match(mil(13, 1982).text, /屆齡/);
  assert.match(mil(15, 1976).text, /屆齡/);
  assert.doesNotMatch(mil(15, 1975).text, /屆齡/);
  // 年輕的照舊；沒給出生年不算年紀
  assert.equal(mil(15, 1990).text, `2031（41 歲）服滿 20 年（還要 5 年）才能請領月退俸；${tail}`);
  assert.equal(pensionOf({ service: 'mil', years: '15', thisYear: 2026 }).text, `2031 年服滿 20 年（還要 5 年）才能請領月退俸；${tail}`);
  assert.equal(pensionOf({ service: 'mil', years: '15' }).id, 'wait');
});

test('滿 20 年：長輩不說「可以請領」、不講轉換；大人照舊。每一句都過口吻檢查', () => {
  assert.equal(mil(25, 1958, { old: true }).text, '服現役滿 20 年，符合按月領退休俸的資格；有在領的話，想做的事不用先看收入。');
  assert.equal(mil(25, 1985).text, '服現役已滿 20 年，可以請領月退俸（金額依官階、年資計算）：轉換的財務壓力小很多。');
  const all = [mil(15, 1958), mil(15, 1971), mil(13, 1980, { rank: 'nco' }), mil(13, 1980), mil(25, 1958, { old: true }), mil(5, 1990)];
  for (const p of all) assert.deepEqual(voiceProblems(p.text), [], p.text);
});

// 工作頁：老師卡「補充或修正想法」的第一條、建議路線
const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const YEARS = Array.from({ length: 12 }, (_, i) => ({ year: 2026 + i, level: ['平', '順', '小順', '平', '順', '小順'][i % 6], tags: [] }));
const TALENT = [{ key: 'expert', label: '專業技術型', desc: '把一門技術做深。', edge: '專精、可靠', trap: '只顧技術', sources: ['八字：正印格', '生命靈數 7'], count: 2 }];
const FORM = { current: 'mil_comm', service: 'mil', targets: ['2512'], ranked: RANKED, ys: YS, years: YEARS, today: new Date(2026, 5, 1) };
const text = (m) => JSON.stringify(m);

test('工作頁：長輩填軍職 15 年，老師卡講以前的工作；55 歲軍官 15 年不排撐到月退；46 歲士官 13 年照排、帶上屆齡那一句', () => {
  const dad = careerPlan({ ...FORM, rank: 'nco', svcYears: '15', name: '王大同', age: 68, birthYear: 1958, life: 'old' });
  assert.equal(dad.pension.id, 'past');
  assert.match(dad.notes[0].text, /^王大同今年 68 歲，已經過了軍職現役的年齡上限/);
  const dm = careerMaster(dad, TALENT);
  assert.equal(dm.why[0].text, dad.notes[0].text);
  assert.doesNotMatch(text(dm), /2031（73 歲）|服滿 20 年/);
  assert.deepEqual(lintMaster(dm, { birthYear: 1958, year: 2026 }), []);

  const aunt = careerPlan({ ...FORM, rank: 'officer', svcYears: '15', name: '阿姨', age: 55, birthYear: 1971, life: 'work' });
  assert.equal(aunt.pension.id, 'cap');
  assert.match(aunt.notes[0].text, /^照填的年資，要到 2031（60 歲）才服滿 20 年/);
  assert.notEqual(aunt.path.id, 'pension');
  const am = careerMaster(aunt, TALENT);
  assert.doesNotMatch(text(am), /撐到|領月退，|就能領月退|有月退墊底/);
  assert.deepEqual(lintMaster(am, { birthYear: 1971, year: 2026 }), []);

  const cousin = careerPlan({ ...FORM, rank: 'nco', svcYears: '13', name: '表哥', age: 46, birthYear: 1980, life: 'work' });
  assert.equal(cousin.path.id, 'pension');
  assert.match(cousin.path.title, /^撐到 2033（53 歲）領月退，先備好「/);
  assert.match(cousin.notes[0].text, /^2033（53 歲）服滿 20 年（還要 7 年）才能請領月退俸；下士到上士 50 歲就屆齡退伍，要升到士官長（58 歲）才撐得到那一年；/);
  assert.deepEqual(lintMaster(careerMaster(cousin, TALENT), { birthYear: 1980, year: 2026 }), []);

  // 長輩滿 20 年、還可能在現役（63 歲的軍官，將官做得到 64 歲）：補充想法的第一條不講轉換。
  // 68 歲填士官 25 年的已經退伍，第一條改講以前的工作（第四十六輪，career-ex-mil.test.js）
  const vet = careerPlan({ ...FORM, rank: 'officer', svcYears: '25', name: '舅舅', age: 63, birthYear: 1963, life: 'old' });
  assert.equal(vet.notes[0].text, '服現役滿 20 年，符合按月領退休俸的資格；有在領的話，想做的事不用先看收入。');
});
