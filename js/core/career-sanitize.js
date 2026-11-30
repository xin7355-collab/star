// 名單裡「工作與未來方向」那一塊的白名單：只收選單裡有的代碼（常見工作的代碼或官方細類的 4 碼）、最多 3 個想做的，
// 不收自由輸入的文字。邏輯從 jobs.js 原封搬過來（jobs.js 照樣匯出同一個函式，工作頁不用改）。
// 為什麼獨立一個檔：名單一載入（records.js）就要用。放在 jobs.js 會讓整份職業目錄（jobs、occupations、wages、work-profile，
// 約 86KB gzip）每次打開 App 都下載；這裡只靠 career-ids.js 的代號清單（node scripts/gen-career-ids.mjs 產生，約 3.6KB）。

import { JOB_IDS, STATUS_IDS, SKILL_IDS, CERT_IDS, OPTIONS, LIMITS } from './career-ids.js';

// 選單的值（空的「不填」不算）；型別要一樣：數字 3 不等於選項 '3'（年資另外先轉字串）
const pick = (key, v) => (OPTIONS[key].includes(v) ? v : '');
// 代碼清單：只收清單裡有的、去重複、限數量
const pickCodes = (raw, set, max) => {
  const out = [];
  for (const v of Array.isArray(raw) ? raw : []) {
    if (typeof v === 'string' && set.has(v) && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
};

/** 存進名單前的白名單；什麼都沒填回傳 null */
export function sanitizeCareer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const current = typeof raw.current === 'string' && JOB_IDS.has(raw.current) ? raw.current : '';
  const tenure = pick('tenure', raw.tenure);
  const priority = pick('priority', raw.priority);
  const runway = pick('runway', raw.runway);
  const targets = [];
  for (const t of Array.isArray(raw.targets) ? raw.targets : []) {
    if (typeof t === 'string' && JOB_IDS.has(t) && !STATUS_IDS.has(t) && t !== current && !targets.includes(t)) targets.push(t);
    if (targets.length >= LIMITS.targets) break;
  }
  // 選填的背景：有填才存（沒填的人存檔和以前一模一樣）
  const extra = {};
  for (const key of ['mode', 'service', 'org', 'rank', 'svcYears', 'edu', 'major', 'study', 'when']) {
    const v = raw[key];
    const x = pick(key, v === undefined || v === null ? '' : String(v));
    if (x) extra[key] = x;
  }
  const skills = pickCodes(raw.skills, SKILL_IDS, LIMITS.skills);
  if (skills.length) extra.skills = skills;
  const certs = pickCodes(raw.certs, CERT_IDS, LIMITS.certs);
  if (certs.length) extra.certs = certs;
  return current || targets.length || priority || runway || Object.keys(extra).length ? { current, tenure, priority, runway, targets, ...extra } : null;
}
