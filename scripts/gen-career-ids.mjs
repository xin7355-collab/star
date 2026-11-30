#!/usr/bin/env node
// 產生 js/core/career-ids.js：名單驗證（records.js → career-sanitize.js）用的工作代號與選項值。
//
// 為什麼：載入名單時要檢查「工作與未來方向」存的代號都有效（備份檔、舊版資料可能有壞掉或被改過的代號）。
// 原本因此 import 整份職業目錄（jobs、occupations、wages、work-profile，約 86KB gzip），每次打開 App 都要下載，
// 但只有打開「工作與未來方向」才真的用得到。這裡只抽出代號（約 3KB），完整目錄維持用到才載入。
// 改了職業、技能、證照或選單選項就跑一次；tests/career-ids.test.js 會擋過期的產生檔。
//
// 用法：node scripts/gen-career-ids.mjs（--check 只比對、不寫入，過期就以結束碼 1 結束）
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ALL_JOBS, TENURES, PRIORITIES, RUNWAYS, MAX_TARGETS } from '../js/core/jobs.js';
import { SKILLS, CERTS, MAX_SKILLS, MAX_CERTS, MODES, SERVICES, MIL_ORGS, RANKS, YEARS, EDUS, MAJORS, STUDY_TIMES, WHENS } from '../js/core/work-profile.js';

export const OUT = fileURLToPath(new URL('../js/core/career-ids.js', import.meta.url));

// 一行約 110 字，讀得懂、diff 看得出改了哪幾個
const list = (xs) => {
  const lines = [];
  let line = '';
  for (const x of xs.map((v) => JSON.stringify(v))) {
    if (line && line.length + x.length + 2 > 110) { lines.push(line); line = ''; }
    line += line ? ` ${x},` : `${x},`;
  }
  if (line) lines.push(line);
  return `[\n  ${lines.join('\n  ')}\n]`;
};
// 選單的值（空的「不填」不算）
const values = (opts) => opts.map((x) => x.value).filter(Boolean);

/** 產生檔的完整內容 */
export function render() {
  const options = {
    tenure: values(TENURES), priority: values(PRIORITIES), runway: values(RUNWAYS),
    mode: values(MODES), service: values(SERVICES), org: values(MIL_ORGS), rank: values(RANKS), svcYears: values(YEARS),
    edu: values(EDUS), major: values(MAJORS), study: values(STUDY_TIMES), when: values(WHENS),
  };
  return [
    '// 自動產生，請勿手改：node scripts/gen-career-ids.mjs（tests/career-ids.test.js 檢查和職業目錄同步）。',
    '// 名單驗證用的工作代號與選項值：載入名單時不必下載整份職業目錄（約 86KB gzip），打開「工作與未來方向」才載入。',
    '',
    `/** 有效的工作代號（常見工作＋官方細類，共 ${ALL_JOBS.length} 個，含學生、待業這類狀態） */`,
    `export const JOB_IDS = new Set(${list(ALL_JOBS.map((x) => x.id))});`,
    '/** 狀態（學生、待業中…）：可以是「現在」，不能當「想做的工作」 */',
    `export const STATUS_IDS = new Set(${list(ALL_JOBS.filter((x) => x.status).map((x) => x.id))});`,
    `/** 技能代號（${SKILLS.length} 個） */`,
    `export const SKILL_IDS = new Set(${list(SKILLS.map((x) => x.id))});`,
    `/** 證照代號（${CERTS.length} 個） */`,
    `export const CERT_IDS = new Set(${list(CERTS.map((x) => x.id))});`,
    '/** 各選單可以存的值 */',
    'export const OPTIONS = {',
    ...Object.entries(options).map(([k, v]) => `  ${k}: ${list(v).replace(/\n/g, '\n  ')},`),
    '};',
    '/** 數量上限：想做的工作、技能、證照 */',
    `export const LIMITS = { targets: ${MAX_TARGETS}, skills: ${MAX_SKILLS}, certs: ${MAX_CERTS} };`,
    '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const next = render();
  let now = '';
  try { now = readFileSync(OUT, 'utf8'); } catch { /* 第一次產生：還沒有檔案 */ }
  if (process.argv.includes('--check')) {
    if (now !== next) {
      console.error('js/core/career-ids.js 過期了：跑 node scripts/gen-career-ids.mjs 重新產生。');
      process.exit(1);
    }
    console.log('js/core/career-ids.js 是最新的。');
  } else {
    writeFileSync(OUT, next);
    console.log(`已產生 js/core/career-ids.js（${Buffer.byteLength(next)} 位元組）。`);
  }
}
