// 每個系統的一年從哪天換、幾點換日（V2 第 6 輪 X6）：第二層「換年換日」那一行、交叉分析契約的 yearRule／dayRule 都從這裡拿。
//
// 為什麼要寫在畫面上：同一個「今年」，八字從立春換、紫微從正月初一換、生命靈數從 1 月 1 日換；同一個 23:30 出生的人，
// 八字照排盤設定、稱骨照當天、起卦固定算隔天。沒寫出來的時候，兩個工具講的「今年」「那一天」對不起來，看起來像算錯。
// 為什麼集中一張表：同一個系統在七八個工具出現，各寫各的會互相打架，改了算法也不知道要改哪幾句。
// 字和算法對不對得上，由 tests/date-rules.test.js 拿程式實際排出來的結果逐條對照，對不上就會紅。

import { YEAR_RULE } from './span.js';

/** 排盤設定的「子時換日」：1＝23 點（預設）、2＝0 點 */
const after23 = ({ sect }) => (sect === 2 ? '算當天' : '算隔天');
const born = (o) => `23 點後出生${after23(o)}`;
const MIDNIGHT = '每天 0 點換日';

/**
 * 系統 → 哪一種界線 → 那句話；照排盤設定變的是函式。
 * year 換年、month 換月、span 流年流月跟誰換、birth 出生那一天算到幾點、day 每天的運勢從幾點換、hour 起卦或起局的那一刻。
 */
const RULES = {
  bazi: { name: '八字', year: YEAR_RULE.bazi, month: '節氣換月', birth: born, day: MIDNIGHT },
  // 流年一定照正月初一；選「立春」只換本命盤（ziwei.js 的 yearDivide）
  // span：運勢、人生時間軸和八字比同一段時間（verdict-span.js），不從農曆初一換
  ziwei: { name: '紫微', year: '農曆正月初一換年', month: '農曆初一換月', span: '流年、流月跟八字用同一個干支年、干支月', birth: (o) => `${o.ziweiYear === 'exact' ? '本命盤改用立春換年、' : ''}${born(o)}`, day: MIDNIGHT },
  // 占星有兩種「一年」：綜合解讀、人生時間軸看國曆年；交叉分析看太陽回歸年
  western: { name: '占星', year: YEAR_RULE.sky },
  transit: { name: '占星', year: '太陽回到出生度數那天換年（生日前後）', month: '國曆 1 日換月', day: MIDNIGHT },
  numerology: { name: '生命靈數', year: YEAR_RULE.numerology, day: MIDNIGHT },
  maya: { name: '瑪雅', year: YEAR_RULE.maya, day: MIDNIGHT },
  sky: { name: '天象', year: YEAR_RULE.sky, month: '國曆 1 日換月', day: MIDNIGHT },
  almanac: { name: '農民曆', year: '農曆正月初一換年', day: MIDNIGHT },
  // 一張卡上每一家都看「今天」時，合成一句，不要每一家重複一次
  daily: { name: '每天', day: '每一家都從半夜 0 點換日' },
  // 生肖從哪天換是另一個設定（預設照過年），和子時換日在同一個地方改
  taisui: { name: '犯太歲', year: (o) => (o.animalYear === 'exact' ? '今年、生肖都照立春換' : '今年照立春換、生肖照農曆正月初一換') },
  qimen: { name: '奇門', year: '出生年照立春換', month: '節氣照交接那一刻換', hour: (o) => `23 點後${after23(o)}` },
  meihua: { name: '梅花', year: '年照農曆正月初一換' },
  liuyao: { name: '六爻', month: '月照節氣換' },
  // 解惑的紀錄沒有存設定：跟著設定走的話，改了設定以後，舊紀錄重算出來會是另一天的卦（V2 C8）
  cast: { name: '起卦', hour: '23 點後固定算隔天、不跟排盤設定走，存下來的紀錄才能照原樣重算' },
  chenggu: { name: '稱骨', year: '立春換年', birth: '23 點後出生算當天' },
  bazhai: { name: '命卦', year: '立春換年' },
  feixing: { name: '飛星', year: '年飛星和煞位立春換', month: '月飛星節氣換' },
  house: { name: '宅盤', year: '入住年照立春換' },
};

/** 代號換成字，同一個系統的併成一段：[系統名, 那幾句]，順序照第一次出現 */
function bySystem(codes, o) {
  const by = new Map();
  let noted = false;
  for (const code of new Set(codes)) {
    const [id, kind] = code.split('.');
    const rule = Object.hasOwn(RULES, id) && kind !== 'name' && Object.hasOwn(RULES[id], kind) ? RULES[id][kind] : null;
    // 代號寫錯就停下來，不靜靜少一句：每一種組合都有測試走到
    if (!rule) throw new RangeError(`沒有登記的換年換日規則：${code}`);
    if (!by.has(id)) by.set(id, []);
    // 在哪裡改只講一次：八字、紫微在同一張卡時，兩家用的是同一個設定
    by.get(id).push(typeof rule === 'string' ? rule : `${rule(o)}${noted ? '' : '（排盤設定可改）'}`);
    noted ||= typeof rule === 'function';
  }
  return [...by].map(([id, parts]) => [RULES[id].name, parts.join('、')]);
}

/**
 * 「換年換日」那一行的內容，一個系統一段。
 * @param {string[]} codes 「系統.界線」，例如 ['bazi.year', 'bazi.birth', 'numerology.year']
 * @param {{sect?:1|2, ziweiYear?:'normal'|'exact', animalYear?:'normal'|'exact'}} [o] 排盤設定（settings、opts 直接傳）
 * @returns {string[]} 例如 ['八字・立春換年、23 點後出生算隔天（排盤設定可改）', '生命靈數・國曆 1 月 1 日換年']
 */
export const dateLines = (codes, o = {}) => bySystem(codes, o).map(([name, text]) => `${name}・${text}`);

/** 交叉分析契約的期間欄位：這個系統的運勢從哪天換年、從幾點換日 */
export const periodRule = (id) => ({ yearRule: RULES[id].year, dayRule: RULES[id].day });

/**
 * 交叉分析的第二層：這個系統、這一種期間（day／month／year）用得到的界線；出生那天的算法只有八字、紫微有。
 * 每一段的標題已經是系統名，這裡只給話；沒有這種期間的（瑪雅、生命靈數沒有一個月的看法）回傳空字串
 */
export const periodDates = (id, type, o = {}) => bySystem([type, 'birth'].filter((k) => Object.hasOwn(RULES[id], k)).map((k) => `${id}.${k}`), o).map(([, text]) => text).join('');
