// 掌紋存進名單的資料格式：欄位與選項、白名單、看哪隻手的三種看法。
// 為什麼從 palm.js 拆出來：名單（records.js）每次打開 App 都要驗證掌紋資料，原本要整包 import palm.js
// （描線量測、照片加強等 8KB，只有掌紋工具用得到），首次開啟多下載一大段用不到的程式。
// 這裡只放驗證要的資料與小函式，palm.js 照舊 re-export，工具與測試的 import 不用改。

// ── 選項（id 會存進名單，改名要相容舊資料）。order 是看圖自選的步驟順序：先看有沒有斷掌，真斷掌就略過感情線與智慧線
export const PALM_FIELDS = [
  { id: 'simian', label: '斷掌', options: ['none', 'half', 'full'] },
  { id: 'life', label: '生命線', options: ['long-wide', 'long-narrow', 'short', 'broken', 'double'] },
  { id: 'head', label: '智慧線', options: ['straight', 'slope', 'short', 'fork'] },
  { id: 'start', label: '智慧線起點', options: ['joined', 'apart'] },
  { id: 'heart', label: '感情線', options: ['long-curve', 'long-straight', 'mid', 'short', 'fork'] },
  { id: 'fate', label: '事業線', options: ['wrist', 'mid', 'broken', 'none'] },
  { id: 'shape', label: '掌形', options: ['square-short', 'square-long', 'long-long', 'long-short'] },
  { id: 'thick', label: '手掌厚薄', options: ['thick', 'medium', 'thin'] },
];
// 真斷掌時不另外看的欄位
const MERGED_BY_SIMIAN = ['head', 'start', 'heart'];

/** 這一隻手要問哪些欄位（真斷掌就不問感情線、智慧線、智慧線起點） */
export function activeFields(picks) {
  return PALM_FIELDS.filter((f) => !(picks && picks.simian === 'full' && MERGED_BY_SIMIAN.includes(f.id)));
}

/** 一隻手的選項白名單：只收已知欄位與選項，其他丟掉 */
export function sanitizePicks(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const f of PALM_FIELDS) if (typeof raw[f.id] === 'string' && f.options.includes(raw[f.id])) out[f.id] = raw[f.id];
  if (out.simian === 'full') for (const k of MERGED_BY_SIMIAN) delete out[k];
  return out;
}

// 看哪隻手的三種看法：都有人用、沒有公認的對錯（查到的多是一般網站，找不到可靠的古籍出處），畫面上講清楚用哪一種
// - gender：傳統「男左女右」（左屬陽看男、右屬陰看女），另一隻手當參考
// - side：「左手先天、右手後天」，不分男女
// - dominant：現代西洋手相，慣用手看後天、另一隻手看先天
export const HAND_SCHOOLS = [
  { id: 'gender', label: '男左女右' },
  { id: 'side', label: '左先天右後天' },
  { id: 'dominant', label: '看慣用手' },
];
const SCHOOL_IDS = HAND_SCHOOLS.map((x) => x.id);

/** 存進名單的掌紋資料（不含照片，照片從不儲存）；什麼都沒選回傳 null，名單就不多存一欄 */
export function sanitizePalm(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const left = sanitizePicks(raw.left);
  const right = sanitizePicks(raw.right);
  const dominant = raw.dominant === 'left' || raw.dominant === 'right' ? raw.dominant : '';
  const school = SCHOOL_IDS.includes(raw.school) ? raw.school : '';
  if (!Object.keys(left).length && !Object.keys(right).length && !dominant && !school) return null;
  return { school, dominant, left, right };
}

/** 依看法決定主要看哪隻手：男左女右看性別、慣用手派看慣用手；「左先天右後天」兩手並重，回傳 null */
export function mainHand(school, { gender = '', dominant = '' } = {}) {
  if (school === 'gender') return gender === '男' ? 'left' : gender === '女' ? 'right' : null;
  if (school === 'dominant') return dominant === 'left' || dominant === 'right' ? dominant : null;
  return null;
}
