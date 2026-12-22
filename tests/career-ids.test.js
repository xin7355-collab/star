// 名單驗證改用代號清單（js/core/career-ids.js、career-sanitize.js）：為了第一次打開不必下載整份職業目錄（約 81KB gzip）。
// 要確認：產生檔和職業目錄同步（改了目錄忘了重產會失敗）；驗證結果和用完整目錄一樣嚴格（每個工作代號、技能、證照都認得，
// 狀態不能當想做的工作）；第一次打開的預載清單不含職業目錄（有人又從名單那邊 import jobs.js 會失敗）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { render, OUT } from '../scripts/gen-career-ids.mjs';
import { preloadList } from '../scripts/gen-preload.mjs';
import { sanitizeCareer } from '../js/core/career-sanitize.js';
import { sanitizeCareer as fromJobs, ALL_JOBS, MAX_TARGETS } from '../js/core/jobs.js';
import { SKILLS, CERTS, MAX_SKILLS, MAX_CERTS } from '../js/core/work-profile.js';

test('js/core/career-ids.js 和職業目錄同步（改了職業、技能、證照、選項要跑 node scripts/gen-career-ids.mjs）', () => {
  assert.equal(readFileSync(OUT, 'utf8'), render());
});

test('工作頁用的和名單用的是同一個驗證', () => {
  assert.equal(fromJobs, sanitizeCareer);
});

test('每個工作代號、技能、證照都認得；狀態可以是「現在」但不能是「想做的」；數量上限照舊', () => {
  for (const job of ALL_JOBS) {
    assert.equal(sanitizeCareer({ current: job.id }).current, job.id, job.id);
    const asTarget = sanitizeCareer({ targets: [job.id] });
    assert.deepEqual(asTarget ? asTarget.targets : [], job.status ? [] : [job.id], job.id);
  }
  assert.deepEqual(sanitizeCareer({ skills: SKILLS.map((x) => x.id) }).skills.length, Math.min(SKILLS.length, MAX_SKILLS));
  assert.deepEqual(sanitizeCareer({ certs: CERTS.map((x) => x.id) }).certs.length, Math.min(CERTS.length, MAX_CERTS));
  const many = ALL_JOBS.filter((x) => !x.status).slice(0, MAX_TARGETS + 3).map((x) => x.id);
  assert.equal(sanitizeCareer({ targets: many }).targets.length, MAX_TARGETS);
  assert.equal(sanitizeCareer({ current: 'not-a-job', skills: ['not-a-skill'] }), null);
});

test('第一次打開的預載清單不含職業目錄（jobs、occupations、wages、work-profile 用到才載入）', () => {
  const list = preloadList();
  for (const f of ['js/core/jobs.js', 'js/core/occupations.js', 'js/core/wages.js', 'js/core/work-profile.js']) {
    assert.ok(!list.includes(f), `${f} 又變成第一次就下載了：名單那邊不要 import 職業目錄`);
  }
  assert.ok(list.includes('js/core/career-sanitize.js') && list.includes('js/core/career-ids.js'));
});

test('第一次打開的預載清單也不含測驗題目：名單驗證只用計分的小檔（quiz-score.js）', () => {
  const list = preloadList();
  assert.ok(!list.includes('js/core/quiz.js'), 'quiz.js 又變成第一次就下載了：records.js 要 import quiz-score.js');
  assert.ok(list.includes('js/core/quiz-score.js'));
});
