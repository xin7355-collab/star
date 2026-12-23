// 同一段時間只有一個答案（2026-12-22）：五個等級、把握，和「兩家說得一不一樣」的判法。
// 以前同一天、同一年，App 各處各算各的：今日是星座打底再加八字，時運只看太陽星座，人生時間軸是八字加行星回歸，綜合解讀又把流年數、
// 瑪雅算進來。72 位虛構人物的同一年，有 14 位一處說順、一處說要守。現在運勢、時間軸、綜合解讀、交叉分析、提醒、擇日、偏財都用這裡。
//
// 判法：主要看的兩家各講一個方向（順、守，或沒有明顯的方向），再看兩家說得一不一樣（combine）。不把兩家的分數加起來：
// 加起來會讓一家很順、一家要守變成「平」而看不出兩家相反，也會讓一半的日子都算順。
// 「把握」講的是兩家說得一不一樣，不是會不會發生的機率。
// 各家的方向怎麼算：一天在 verdict.js，一個月、一年在 verdict-span.js；哪一段時間主要看哪兩家在 system-roles.js。
// 這個檔不 import 別的檔：只要等級名稱的地方（工作、老師文字）用它，不會把天文計算一起拉進來。

/** 五個等級。沒有「偏」＝主要看的兩家都這樣說；有「偏」＝只有一家這樣說 */
export const LEVELS = ['順', '偏順', '平', '偏守', '守'];
export const isGood = (level) => level === '順' || level === '偏順';
export const isBad = (level) => level === '守' || level === '偏守';

const TONE = { 喜: 1, 平: 0, 忌: -1 };
/** 干支喜忌（bazi.js 的 ganzhiTone）變成天干、地支各一條：喜 +1、忌 -1 */
export const toneItems = (t) => (t ? [{ k: '天干', wx: t.ganWx, v: TONE[t.gan] }, { k: '地支', wx: t.zhiWx, v: TONE[t.zhi] }] : []);

const sum = (list) => Math.round(list.reduce((a, x) => a + x.v, 0) * 100) / 100;
/**
 * 一家的方向：分數 1 以上順、-1 以下守，中間沒有明顯的方向。
 * mixed：中間是因為順的、要守的都夠多，互相抵消（只差半分的小事不算，不然幾乎每天都「好壞都有」）。
 * @param {{system:string, role?:'main'|'aid', items:Array<{v:number}>, need?:number}} o items：每一條加減多少；need：幾分才算有方向
 */
export function sideOf({ system, role = 'main', items, need = 1 }) {
  const score = sum(items);
  const dir = score >= need ? 'good' : score <= -need ? 'bad' : 'flat';
  const mixed = dir === 'flat' && sum(items.filter((x) => x.v > 0)) >= need && sum(items.filter((x) => x.v < 0)) <= -need;
  return { system, role, dir, mixed, score, items };
}

/**
 * 八字的方向：干支喜忌，加上這段期間的沖合、太歲這些有計分的預警（warnings.js、warnings-base.js；0 分的只提醒，不列）。
 * 一天、一個月、一年都用這一支：以前今日的分數、時間軸、交叉分析各加各的，同一天的刑害破一處扣分、一處不扣。
 * @param tone 干支喜忌（bazi.js 的 ganzhiTone） @param {{title:string, score:number}[]} warnings
 */
export const baziSide = (tone, warnings) => sideOf({ system: '八字', items: [...toneItems(tone), ...warnings.filter((w) => w.score).map((w) => ({ k: w.title, v: w.score }))] });

/**
 * 主要看的幾家合起來（參考的照列，不影響等級）：
 * 兩家都順＝順；只有一家說順＝偏順；兩家都守＝守；只有一家說守＝偏守；一順一守、或都沒有明顯的方向＝平。
 * @returns {{level:string, dir:'good'|'bad'|'flat', sure:'high'|'mid'|'low'|null, flat:'split'|'mixed'|'calm'|null, score:number, sides:object[]}}
 *   sure：把握（兩家一樣說高、只有一家說普通、說相反低；沒有方向就沒有把握可言，是 null）；
 *   flat：平的原因——split 兩家說相反、mixed 同一家裡好壞都有、calm 沒有明顯的好壞；
 *   score：主要看的分數加總，只拿來排「哪一年最需要注意」，不決定等級
 */
export function combine(sides) {
  const main = sides.filter((s) => s.role === 'main');
  const good = main.filter((s) => s.dir === 'good').length;
  const bad = main.filter((s) => s.dir === 'bad').length;
  const score = sum(main.map((s) => ({ v: s.score })));
  const out = (level, dir, sure, flat = null) => ({ level, dir, sure, flat, score, sides });
  if (good && bad) return out('平', 'flat', 'low', 'split');
  if (good) return good > 1 ? out('順', 'good', 'high') : out('偏順', 'good', 'mid');
  if (bad) return bad > 1 ? out('守', 'bad', 'high') : out('偏守', 'bad', 'mid');
  return out('平', 'flat', null, main.some((s) => s.mixed) ? 'mixed' : 'calm');
}

/** 把握高低的講法：講的是兩家說得一不一樣，不是會不會發生的機率 */
export const SURE_TEXT = { high: '把握高', mid: '把握普通', low: '把握低' };

/** 一家怎麼看，接在名字後面：「看順」「看要守」「好壞參半」「沒有明顯的好壞」 */
export const sayOf = (s) => (s.dir === 'flat' ? (s.mixed ? '好壞參半' : '沒有明顯的好壞') : `看${s.dir === 'good' ? '順' : '要守'}`);
/** 一家的方向換成好壞四種（good／bad／mixed／neutral），給各家並列的地方用（綜合解讀、交叉分析、sides.js） */
export const toneOf = (s) => (s.dir === 'flat' ? (s.mixed ? 'mixed' : 'neutral') : s.dir);
/** 反過來：只知道好壞四種時的一家（參考的占星、生命靈數、瑪雅沒有逐條加減） */
export const toneSide = ({ system, role, tone }) => ({ system, role, dir: tone === 'good' || tone === 'bad' ? tone : 'flat', mixed: tone === 'mixed', score: 0, items: [] });

/** 為什麼是這個等級，一句話：「八字、紫微都看順」「八字看順，紫微沒有明顯的好壞」。預設只講主要看的那幾家（參考的那幾家給 role: 'aid'） */
export function whyOf({ sides }, role = 'main') {
  const by = new Map();
  for (const s of sides.filter((x) => x.role === role)) by.set(sayOf(s), [...(by.get(sayOf(s)) || []), s.system]);
  return [...by].map(([text, who]) => `${who.join('、')}${who.length > 1 ? '都' : ''}${text}`).join('，');
}

// 哪幾年、哪幾個月「最需要守」「最順」：先看等級（兩家都說的排前面），同等級再看分數；都一樣就早的在前（list 照時間排，sort 不會打亂）。
// 只挑幾個：偏守、守加起來將近一半，全部列出來只會讓人慌，也看不出哪一個最要緊
export const worstOf = (list, n) => list.filter((x) => isBad(x.level)).sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || a.score - b.score).slice(0, n);
export const bestOf = (list, n) => list.filter((x) => isGood(x.level)).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.score - a.score).slice(0, n);
/** 挑出來的照時間排回去（「3/5～4/3、6/5～7/6」） */
export const inOrder = (picked, list) => list.filter((x) => picked.includes(x));
