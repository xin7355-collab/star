// 解惑「老師解卦」：把一卦的結論合成一段白話——先一句總結，再講你問的事現在是什麼局面（本卦）、會往哪裡走（變卦）、
// 卦裡要緊的那幾句是什麼意思、細看這件事、時間怎麼走（一開始／過程／到最後）、接下來 30 天哪幾天、你的命盤怎麼看。
// 純函式，可在 Node 測試（tests/jiehuo-story.test.js）。
//
// 為什麼（2026-12-13 使用者：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看，平時我要的是老師說的結果」，
// 並貼了一段老師解卦當範例：一句結論 → 本卦 → 變卦 → 每個動爻（原文＋對你的意思）→ 時間分段 → 幾個行動）。
// 以前結果頁一打開是算式、卦圖、「前段（用卦艮）：你能掌控局面（體剋用）」、六爻排盤表、用神旺衰，要滑 7 屏，
// 結論散在梅花卡、六爻卡、命盤卡、時機卡、具體怎麼做五張卡，要自己拼起來。
// 算式、體用、六親、應期的推法留在「看起卦和排盤的過程」（ui/fold.js），這裡看得到的字不用術語（scripts/copy-rules.mjs 的 JARGON）。
//
// 只改講法、不改判斷：吉凶、走勢、日子全部照 iching.js、liuyao.js、iching-interpret.js 算好的結果。
//
// 命盤那幾段（哪幾天的好日子、命盤、開運）是頁首選的人的命盤（extra.who）：看別人時寫名字。
// 占卜分頁不把「你」換成名字（.claude/rules/who-voice.md）——這裡的「你問的事」「提醒你」是拿手機問事的人，照寫「你」。
// 2026-12-18 重現：頁首選媽媽（虛構）起卦，寫「你的命盤…」「對你有幫助的五行是「土」」，其實都是媽媽的。

import { youTo } from './you-name.js';
import { gapChart } from './data-gap.js';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const TONE = { good: 'good', mid: 'info', care: 'bad' };
// 今年的運勢（career.js 的 future.years）是 good／mid／hard
const YEAR_TONE = { good: 'good', hard: 'bad' };
const end = (t) => (t && !/[。！？]$/.test(t) ? `${t}。` : t);

// 梅花體用（關係名稱在 iching.js 算好）換成白話：一開始看用卦、到最後看變卦，過程看兩個互卦
const START = {
  用生體: '外在條件在幫你，一開始就順',
  比和: '內外同心，開頭平順',
  體剋用: '你壓得住局面，但要多花力氣',
  體生用: '你付出得比較多，容易累',
  用剋體: '外在壓力大，一開始阻力多，先穩住',
};
const FINISH = {
  用生體: '結果比過程好',
  比和: '結果平順，照計畫走就好',
  體剋用: '結果你還控制得住，可以接受',
  體生用: '結果還要你再付出，留一點餘力',
  用剋體: '結果有變數，先想好備案',
};

/** 過程：兩個互卦有幫你的、也有壓你的時候兩邊都講，免得只講一半 */
function middleOf(stages) {
  const rel = stages.slice(1, 3).map((s) => s.relation);
  const help = rel.includes('用生體');
  const press = rel.includes('用剋體');
  if (help && press) return '有人幫你、也有人扯後腿，一來一往';
  if (press) return '會被壓一下，有人或有事扯後腿，撐住就過';
  if (help) return '有人幫忙，越做越順';
  if (rel.includes('體生用')) return '比較耗力，要留體力';
  return '大致平順';
}

/**
 * 六爻的結論句是「用神有力、沒有受傷：這件事有底氣…」——冒號前是推算的依據（術語），冒號後是白話。
 * 冒號後少數幾句還帶著「應期」「生旺」，換成白話；換完仍有術語由單元測試抓（掃過每一卦）。
 */
function lyPlain(verdict) {
  const t = String(verdict || '');
  const i = t.indexOf('：');
  return (i >= 0 ? t.slice(i + 1) : t)
    .replace('等應期再動', '等時機到了再動')
    .replace(/等生旺的日子（[^）]*）再推進/, '等轉機的日子再推進');
}

/** 白話是「字面的意思：放在事情上的意思」，取冒號後面那一段（450 則都是這個格式，有一則字面裡也有冒號，所以取最後一個） */
const applied = (plain) => String(plain || '').slice(String(plain || '').lastIndexOf('：') + 1);

/** {y,m,d}／「2026-12-13」→ 排序用的鍵和「12/17（四）」；起卦那一天寫「今天」（和六爻的日子寫法一樣） */
function dayOf(y, m, d, today) {
  const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { key, label: key === today ? '今天' : `${m}/${d}（${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）` };
}
const fromYmd = (ymd, today) => {
  const [y, m, d] = String(ymd).split('-').map(Number);
  return dayOf(y, m, d, today);
};

/** 同一天只留一次，照日期排，最多 3 天 */
function pickDays(list, limit = 3) {
  const seen = new Map();
  for (const x of list) if (x && !seen.has(x.key)) seen.set(x.key, x);
  return [...seen.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(0, limit);
}
const names = (list) => list.map((x) => x.label).join('、');

/**
 * 哪幾天：六爻推的「比較可能有消息」「轉機」「小心」，梅花推的轉機、要小心的日子，有生日時再加命盤挑的好日子。
 * 同一天又是轉機（或命盤挑的好日子）又要小心時當成要小心：寧可保守，不在同一段話裡要你那天去推、又要你那天別動
 * （畫面實測：12/20 同時出現在「先別做重大決定」和「最適合處理這件事」）。
 */
function daysPara({ cast, ly, timing, extra }, today) {
  const ofLy = (kind) => ly.timing.filter((t) => t.kind === kind).flatMap((t) => t.dates.map((x) => dayOf(x.y, x.m, x.d, today)));
  const news = pickDays(ofLy('key'));
  const bad = pickDays([...ofLy('bad'), ...(timing && timing.bad ? timing.bad.days.map((x) => fromYmd(x.ymd, today)) : [])]);
  const badKeys = new Set(bad.map((x) => x.key));
  const good = pickDays([...ofLy('good'), ...(timing && timing.good ? timing.good.days.map((x) => fromYmd(x.ymd, today)) : [])].filter((x) => x && !badKeys.has(x.key)));
  const best = extra && extra.days ? pickDays(extra.days.map((x) => dayOf(x.date.y, x.date.m, x.date.d, today)).filter((x) => !badKeys.has(x.key))) : [];
  const parts = [];
  if (timing && timing.count) parts.push(`照你看到聽到的數推，大約 ${timing.count.days} 天內見分曉`);
  if (news.length) parts.push(`${names(news)}會有消息`);
  else if (ly.timing.some((t) => t.kind === 'key')) parts.push('還看不出哪天會有消息，要看更長的時間');
  if (good.length) parts.push(`${names(good)}是轉機，想推進可以選這幾天`);
  if (bad.length) parts.push(`${names(bad)}先別做重大決定`);
  if (best.length) parts.push(`照${whoOf(extra)}的命盤，最適合處理這件事的是${names(best)}`);
  const text = parts.length ? `接下來 30 天：${parts.join('；')}。` : '接下來 30 天看不出特別的日子，照這一卦的走勢一步步來。';
  return { k: '哪幾天', tone: 'info', text };
}

/** 命盤是誰的：頁首選的人（解惑畫面傳 extra.who；沒傳是自己） */
const whoOf = (extra) => (extra && extra.who) || '你';

// 年運是背景：講清楚看的是一整年、吉凶照卦（V2 X2）。今年平平時沒有背景可講，不寫
const YEAR_BACK = {
  good: '這一整年偏順，是助力',
  hard: '這一整年偏弱，先留好備案',
};

/** 你的命盤（有填生日才有）：這個困擾的領域命盤怎麼說、今年是什麼樣的一年；「今年重點」那一區的摘要是說明文字，不放 */
function chartPara(extra) {
  if (!extra) return null;
  const who = whoOf(extra);
  const bits = [];
  if (extra.area && extra.area.summary && extra.area.id !== 'year') bits.push(end(youTo(extra.area.summary, who)));
  const y = extra.thisYear;
  if (y && y.headline) {
    bits.push(youTo(`今年是「${y.headline}」${y.doList && y.doList[0] ? `：${y.doList[0]}` : ''}${y.watchList && y.watchList[0] ? `；${y.watchList[0]}` : ''}。`, who));
    if (YEAR_BACK[y.tone]) bits.push(`${who === '你' ? '' : who}${YEAR_BACK[y.tone]}；這件事的吉凶照這一卦看。`);
  }
  return bits.length ? { k: `${who}的命盤`, tone: (y && YEAR_TONE[y.tone]) || 'info', text: bits.join('') } : null;
}

// 方位碰上的煞（fengshui.js walkDirs）只寫「有煞」，不寫是哪一種：五黃、太歲在名詞白話的名詞表裡、歲破是 copy-rules 的術語，
// 寫出來這張卡就冒出「名詞白話」按鈕（術語只放推算過程）；是哪一種寫在開運佈置（卡片下面那顆按鈕）。
// 立春前寫「立春前／後有煞」：1 月月曆上已經是新的一年，寫「今年」分不清是哪一年。同一種講法的方位合成一句
const whenOf = (c, before) => (!before ? '今年有煞'
  : c.now.length && c.next.length ? '立春前後都有煞' : c.now.length ? '立春前有煞' : '立春後有煞');
function avoidOf(w) {
  const groups = [];
  for (const c of w.clash) {
    const t = whenOf(c, w.before);
    const g = groups.find((x) => x.t === t);
    if (g) g.dirs.push(c.dir); else groups.push({ t, dirs: [c.dir] });
  }
  return groups.map((g) => `${g.dirs.join('、')}方${g.t}`).join('，');
}

/**
 * 往哪個方位走（extra.walk＝fengshui.js walkDirs）：有利的方位碰上那一年的煞就講出來、改推沒碰上的方位，和開運佈置同一張煞位表。
 * 以前直接寫有利五行的方位（2026 年喜火的人「往南方走走」，南方是五黃、太歲）。沒有 walk 時不寫方位，寧可少講也不叫人往煞位走
 */
function walkOf(extra, who) {
  const w = extra.walk;
  if (!w) return '';
  if (!w.clash.length) return `，往${w.to}方走走`;
  const avoid = avoidOf(w);
  if (w.to && w.el === extra.ys.primary) return `，往${w.to}方走走（${avoid}，不要特地往那邊）`;
  if (w.to) return `；${avoid}，不要特地往那邊，改往${w.to}方走走（${w.el}的方位，也對${who}有幫助）`;
  return `；${avoid}，先不要特地往那邊`;
}

/** 開運：對這個人有幫助的五行（不講「喜用」兩個字）和做得到的小事。extra.room：學齡前的孩子不叫他桌上放水晶、盆栽（fengshui.js 的 totRoom） */
function luckyPara(extra) {
  if (!extra || !extra.ys || !extra.items) return null;
  const it = extra.items;
  const who = whoOf(extra);
  return { k: '開運', tone: 'good', text: `對${who}有幫助的五行是「${extra.ys.primary}」：這段時間多用${it.colors}${walkOf(extra, who)}；${extra.room ? `孩子的房間用${extra.room}` : `桌上可以放${String(it.desk).split('、')[0]}`}。` };
}

/**
 * 老師解卦。
 * @param {object} a 解惑畫面 analyze() 的結果（再加上起卦時才有的 extra）：{topic, cast, verdict, ly, timing, params, extra?}
 * @param {object} R iching-interpret.js interpret() 的結果（這一卦讀哪幾句）
 * @returns {{lead:string, paras:Array<{k:string, tone:string, text:string}>, steps:string[], gap:string}}
 *   steps：先做這幾件事（困擾類型的做法全部列出：健康、感情、錢、家人那幾類的求助專線在裡面，不能截掉）
 */
export function jiehuoStory(a, R) {
  const { topic, cast, verdict, ly, timing, params, extra } = a;
  const meihua = cast.method !== 'coins';
  const moved = meihua || cast.movingLines.length > 0;
  const w = params.when;
  const today = dayOf(w.y, w.m, w.d, '').key;
  const paras = [];
  paras.push({ k: '現在', tone: 'info', text: `你問的事正處在「${cast.base.name}」的局面：${cast.base.now}${cast.base.advice}` });
  paras.push(moved
    ? { k: '往哪裡走', tone: meihua ? (cast.stages[3].good ? 'good' : 'bad') : 'info', text: `接下來會走向「${cast.bian.name}」：${cast.bian.now}${cast.bian.advice}` }
    : { k: '往哪裡走', tone: 'info', text: '這一卦沒有會變的爻：短期內局面不會大變，照現在的樣子穩穩走。' });
  const items = [R.main, ...R.items.filter((x) => x !== R.main)];
  items.forEach((s, i) => paras.push(i === 0
    // 不標吉（綠色）也不寫「放在你問的事上」：這句是卦辭、爻辭本身，剝、否、困這類卦結論是中平或凶，標綠色和內容打架；
    // 白話只有一份、不分困擾類型（剝卦寫「不宜擴張或投資」，問感情也是這句），說成「放在你問的事上」會誤導
    ? { k: '卦裡最要緊的一句', tone: 'info', text: `「${s.quote}」這句話的意思：${applied(s.plain)}` }
    : { k: '另一句', tone: 'info', text: `「${s.quote}」提醒你：${applied(s.plain)}` }));
  // 梅花起卦時，梅花（大勢）和六爻（事情本身）是同一卦的兩種看法：一致就比較可信，不一致表示有變數
  let detail = lyPlain(ly.verdict);
  if (meihua) detail += ly.tone === cast.verdict.tone ? '大方向和細節的看法一致，可信度比較高。' : '大方向和細節的看法不同，表示事情有變數：照著做法一步步穩著走。';
  paras.push({ k: '細看這件事', tone: TONE[ly.tone], text: detail });
  if (meihua) {
    const s = cast.stages;
    paras.push({ k: '時間怎麼走', tone: TONE[cast.verdict.tone], text: `一開始：${START[s[0].relation]}；過程：${middleOf(s)}；到最後：${FINISH[s[3].relation]}。` });
  }
  const chart = chartPara(extra);
  paras.push(daysPara(a, today), chart, luckyPara(extra));
  return { lead: verdict.text, paras: paras.filter(Boolean), steps: topic.steps.slice(), gap: chart && extra.noHour ? gapChart(whoOf(extra)) : '' };
}
