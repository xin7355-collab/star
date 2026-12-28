// 沒填出生時間時，老師的話下面多一行：少看了什麼（V2 第 6 輪 6H，規格「缺資料要說」）。
// 以前只有人生專題、工作、綜合解讀、我需要的人在外面講；運勢、八字、人生時間軸、家人、開運佈置、配對、姓名、樂透、解惑、
// 交叉分析都收在推算過程或「依據與限制」裡，沒打開的人不知道這份結論少看了一部分，會當成和有時間的人一樣準。
// 句子集中一份：每頁各寫一句，久了同一件事會講成不一樣的意思。第二層的限制寫得比較細（少一柱、月亮差幾度），這裡是白話，不用術語。
// 查不到出生時間的人每天都會看到這一行：只寫一句、用小字，不用警告色。

const LACK = '沒填出生時間：';
const THREE = '只看年、月、日';

/** 只用到八字的（八字、人生時間軸、樂透） */
export const GAP_BAZI = `${LACK}八字${THREE}，補上更準。`;
/** 開運佈置：需要的五行照八字、命裡的財庫照八字和紫微 */
export const GAP_HOME = `${LACK}五行${THREE}，財庫少看紫微。`;
/** 姓名學：筆畫和出生時間無關，只有「八字需要的五行」那一點會不一樣 */
export const GAP_NAME = `${LACK}八字需要的五行${THREE}。`;
/** 人類圖：太陽一天走過的角度比一爻還寬，人生角色每天至少換兩次；類型、內在權威約一半的日子整天不變（human-design.js 的 hdAcrossDay） */
export const GAP_HD = `${LACK}人生角色和做決定的方式看幾點出生，補上才準。`;

/** 運勢的一天：八字少一柱，占星的月亮一天走十幾度、上升要有時間才看得準 */
export const GAP_DAY = `${LACK}八字${THREE}，占星少看月亮和上升，補上更準。`;
/** 運勢的這個月、今年：紫微要有出生時間和性別才排得出來，少了就只剩八字一家，把握最高只到「普通」（levels.js 的 combine） */
export function gapSpan({ noHour = false, noGender = false }) {
  const lack = [noHour && '出生時間', noGender && '性別'].filter(Boolean).join('、');
  return lack ? `沒填${lack}：排不出紫微，只看八字${noHour ? '的年、月、日' : ''}，把握最高到「普通」。` : '';
}
/**
 * 一張圖看完（overview.js）：圖會傳出去，看圖的人看不到 App 裡的提醒，所以少看了什麼要寫在圖上。
 * guess：時辰是推測的（盤照推測的時辰排得出來，但不能當成和有出生時間的人一樣準）
 */
export function gapOverview({ noHour = false, noGender = false, guess = false }) {
  if (guess) return '出生時間是推測的：和時辰有關的部分只能參考。';
  if (noHour) return `${LACK}少看紫微和上升星座，八字${THREE}。`;
  return noGender ? '沒填性別：少看紫微。' : '';
}
/** 解惑的「你的命盤」那一段（卦和出生時間無關） */
export const gapChart = (name) => `${LACK}「${name}的命盤」少看紫微，八字${THREE}。`;

/** 好幾個人一起看時點名是誰沒填；最多列三個，再多寫人數 */
const who = (names) => (names.length > 3 ? `${names.slice(0, 3).join('、')}等 ${names.length} 個人` : names.join('、'));
export const gapFamily = (names) => (names.length ? `${who(names)}${LACK}八字${THREE}，補上更準。` : '');
/** 配對的精準模式：月亮一天走 12° 左右，沒有時間只能用當天中間的位置 */
export const gapPair = (names) => (names.length ? `${who(names)}${LACK}月亮的位置差幾度，感情看得比較粗。` : '');

/**
 * 交叉分析：各系統自己記的缺口（cross-analysis.js 的 gaps），同一項資料合成一句。
 * @param {{gaps:{fix:string, what:string}[]}[]} systems
 */
export function gapCross(systems) {
  const byFix = new Map();
  for (const g of systems.flatMap((s) => s.gaps)) byFix.set(g.fix, [...(byFix.get(g.fix) || []), g.what]);
  return [...byFix].map(([fix, what]) => `沒填${fix}：少看${[...new Set(what)].join('、')}，補上更準。`).join('');
}
