// 時運「老師說」：把這段期間（今日／明日／本週／本月／今年）的運勢合成一段白話——先一句總結，
// 再講順在哪、要小心什麼、哪天（哪個月）最順、對這個人自己的星盤有什麼影響。純函式，可在 Node 測試（tests/period-story.test.js）。
//
// 為什麼（2026-12-13 使用者：「時運真的太複雜了」「平時我要的是老師說的結果」）：
// 以前時運一打開是 12 顆星座按鈕、分數環加四條分數、老師卡、行運相位清單、近期提醒、擇日、農民曆，要滑 9～11 屏，
// 結論散在分數卡（最佳日）、老師卡（哪一運弱）、行運卡（「行運土星 六分相 本命月亮」）三個地方。
// 分數明細、行星角度、相位名稱留在「看推算過程」（ui/fold.js），看得到的字不用術語（scripts/copy-rules.mjs 的 JARGON）。
//
// 只改講法、不改判斷：好壞、最順的日子、行運的吉凶全部照 periodMaster、computeFortune、natalTransits 算好的結果。

import { gapSky } from './data-gap.js';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const end = (t) => (t && !/[。！？]$/.test(t) ? `${t}。` : t);
const trim = (t) => String(t || '').replace(/[。；]$/, '');
const join = (list) => list.filter(Boolean).join('；');
const dayText = ({ y, m, d }) => `${m}/${d}（${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
// 「X 月最順，Y 月宜守」（今年才有）另外放「時機」，不混進順的地方
const TIMING = /月最順/;

// 老師卡的結論是「期間＋哪一運＋旺／偏弱」（master-texts.js 的 periodMaster），一點一條看沒問題；
// 兩點直接用分號接成一句就變「今日事業運旺；今日財運旺」，期間和「旺」各講兩次，像機器拼的（12/13 收尾截圖看到）。
// 人緣運、學業運是孩子的講法，辦事運是長輩的（periodMaster 的 PERIOD_LIFE）：少列一個就會退回分號接兩句
const AREA_CLAIM = /^(.*?)(感情運|事業運|財運|健康運|人緣運|學業運|辦事運)(旺|偏弱|相對旺|相對弱)$/;
/** 同一個期間的兩個面向合成一句：「今日事業運、財運都旺」；不是這種句型的照原樣用分號接 */
function claimsText(list) {
  const [a, b] = list.slice(0, 2).map((p) => p.claim);
  const x = b && a.match(AREA_CLAIM);
  const y = x && b.match(AREA_CLAIM);
  if (!y || x[1] !== y[1]) return join([a, b]);
  return x[3] === y[3] ? `${x[1]}${x[2]}、${y[2]}都${x[3]}` : `${a}，${y[2]}${y[3]}`;
}

/** 順的地方、要小心：老師卡的重點分兩堆（「相對弱」是提醒），各取兩個結論和第一個做法 */
function fromMaster(master) {
  if (!master || !master.points) return [];
  const pts = master.points.filter((p) => p && p.claim && !TIMING.test(p.claim));
  const bad = pts.filter((p) => p.tone === 'bad' || (p.tone === 'info' && /弱/.test(p.claim)));
  const good = pts.filter((p) => !bad.includes(p));
  const para = (list, k, tone) => (list.length
    ? { k, tone, text: `${end(claimsText(list))}${list[0].so ? end(list[0].so) : ''}` }
    : null);
  return [para(good, '順的地方', 'good'), para(bad, '要小心', 'bad')];
}

/** 時機：今年講最順和宜守的月份（照老師卡那一點），一週、一個月講最順和宜守的那一天；一天的期間沒有 */
function fromTiming(fortune, master) {
  const yearPoint = master && master.points ? master.points.find((p) => p && TIMING.test(p.claim || '')) : null;
  if (yearPoint) return { k: '時機', tone: 'info', text: `${end(yearPoint.claim)}${yearPoint.so ? end(yearPoint.so) : ''}` };
  const { best, worst } = fortune || {};
  if (!best || !worst || !best.date || !worst.date || best === worst) return null;
  return { k: '時機', tone: 'info', text: `${dayText(best.date)}最順，重要的事排這天；${dayText(worst.date)}宜守，不做重大決定。` };
}

/** 提醒：期間內水星逆行這類整段期間都要注意的事。老師卡有照年紀換過字的那份（孩子沒有約要簽）就用那份 */
function fromNotes(fortune, master) {
  const notes = (master && master.notes) || (fortune && fortune.notes) || [];
  return notes.length ? { k: '提醒', tone: 'bad', text: end(trim(notes.join('；'))) } : null;
}

/** 「情緒、家庭和安全感方面：適合按部就班打基礎。」→ 方面和內容；行星回歸那種固定句子沒有「方面」，回傳 null */
const areaOf = (t) => {
  const m = String(t || '').match(/^(.+?)方面：(.+?)。?$/);
  return m ? { area: m[1], say: m[2] } : null;
};

/**
 * 對這個人自己的星盤：天上的行星和他出生時的星盤成什麼角度（每個人不一樣，上面的星座運勢同星座都一樣）。
 * 各取影響最大的一個順的、一個要小心的；相位名稱和行星名留在推算過程的「行運」卡。
 */
function fromTransits(aspects, W) {
  if (!aspects || !aspects.length) return null;
  const good = aspects.find((a) => a.tone === 'good');
  const care = aspects.find((a) => a.tone === 'care');
  if (!good && !care) return null;
  const g = good ? areaOf(good.text) : null;
  const c = care ? areaOf(care.text) : null;
  // 同一方面一好一壞（土星順、水星不順都落在情緒和家庭）：合成一句，不寫兩次「情緒、家庭和安全感方面」
  const text = g && c && g.area === c.area
    ? `${g.area}方面：${g.say}，但${c.say}`
    : [good ? trim(good.text) : '', care ? `要小心${trim(care.text)}` : ''].filter(Boolean).join('；');
  return { k: `對${W}個人`, tone: care && !good ? 'bad' : 'info', text: end(text) };
}

/**
 * 時運講的是誰（2026-12-15：同一天今日說「小吉，大事穩穩推」、時運說「運勢旺，該衝就衝」，使用者不知道聽哪個）：
 * 時運只看太陽星座，同星座的人都一樣；今日再加上八字、生命靈數和當天的農民曆。
 * 看自己（或家人）星座的「今日」才提今日頁——其他期間今日頁沒有對應的說法，看別的星座也沒有。
 * @param {{sign:string, period:string, own?:boolean, name?:string}} o
 */
export function scopeNote({ sign, period, own = false, name = '你' }) {
  const W = name && name !== '你' ? name : '你';
  if (!own || period !== 'today') return `這是${sign}的大方向，同星座的人都一樣。`;
  return `這是${sign}今天的大方向，同星座的人都一樣；${W}自己今天怎麼過以「今日」為準，那裡再加上${W}的八字、生命靈數和農民曆。`;
}

/**
 * @param {{fortune:object, master:object, aspects?:object[]|null, name?:string}} o
 *   fortune：computeFortune；master：periodMaster（同一份 fortune）；aspects：natalTransits 的 aspects（看自己的星座才有，
 *   看別的星座不放：那是查看的人自己的星盤，放在別的星座底下會以為是那個星座的事）；name：「你」或家人的名字；
 *   noHour：沒填出生時間（那一段少看了什麼要在外面講；沒有那一段就沒有東西可少，不寫）
 * @returns {{lead:string, paras:{k:string, tone:string, text:string}[], gap:string}}
 */
export function periodStory({ fortune, master, aspects = null, name = '你', noHour = false }) {
  const W = name && name !== '你' ? name : '你';
  const mine = fromTransits(aspects, W);
  const paras = [
    ...fromMaster(master),
    fromTiming(fortune, master),
    fromNotes(fortune, master),
    mine,
  ].filter((p) => p && p.text);
  return { lead: master && master.verdict ? master.verdict : '', paras, gap: mine && noHour ? gapSky(W) : '' };
}
