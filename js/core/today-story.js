// 今日「老師說」：把今天的運勢合成一段白話，像老師當面講——先一句總結，再講今天順在哪、要小心什麼、幾點做什麼、
// 今年的提醒、財運、開運，最後提一下接下來要留意的日子。純函式，可在 Node 測試（tests/today-story.test.js）。
//
// 為什麼要合（2026-12-13 使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」）：
// 以前今日有 8 張卡（老師怎麼看、今天要注意、吉時表、偏財、幸運小物、瑪雅、近期重點），同一件事散在三張卡——
// 「11 點到 1 點談錢最順」在吉時表、「今天做事費力」在老師卡、「財神在正東」在幸運小物，要自己拼。
// 這裡只挑結論、用一般人聽得懂的話講；干支、十神、黃道黑道的神名這些推算過程留在「看推算過程」裡（ui/fold.js），
// 看得到的字不用術語（scripts/copy-rules.mjs 的 JARGON，單元測試會擋）。
//
// 只改講法、不改判斷：好壞、時段、方位全部照原本各模組算出來的結果（dailyMaster、hourGuide、windfallDay、
// luckyItems、focusAreas、upcoming），這裡不另外打分數。等級的門檻用 daily.js 的 levelOf、時運的說法用 master-texts.js 的 periodHead。

import { levelOf } from './daily.js';
import { periodHead } from './master-texts.js';

const AWAKE = (x) => x.start >= '07:00' && x.start <= '21:00';
// 老師卡 tone 是 info 的重點，講的是提醒（凶日宜低調）還是建議（宜研究、宜找朋友）：看結論的字
const CAUTION = /低調|防|緩|別|少/;

// 看孩子、長輩時換掉的講法（2026-12-18 第十輪：看 6 歲的孩子寫「07:00–08:59 宜開張、簽約」「偏財普通，把力氣放在本業與正財上」
// 「重要決定與簽約能緩就緩」，看 81 歲的長輩也寫「本業與正財」）。年紀跟老師卡（dailyMaster 的 life）走；好壞、時段、方位不變。
// 吉時的事：農民曆的「宜」換成這個年紀會做的事，null＝這個年紀不做，換下一件（三件都不做就不挑這個時段）。沒列的照原句
const ACT_LIFE = {
  young: new Map([
    ['談錢、求財', null], ['開張、簽約', null], ['交易、買賣', null], ['見重要的人（面試、客戶、主管）', '見老師、長輩'], ['報到、面試', '報到'],
    ['出門、出差', '出門'], ['談感情、婚事', null], ['約會、提親', null], ['裝修', null], ['動工', null], ['整理臥室', '整理房間'],
    ['求子', null], ['招募新人', null], ['進貨、盤點', null], ['處理糾紛', null],
  ]),
  old: new Map([
    ['談錢、求財', '處理錢的事'], ['開張、簽約', '簽約'], ['見重要的人（面試、客戶、主管）', '見重要的人、拜訪親友'], ['報到、面試', null], ['出門、出差', '出門'],
    ['談感情、婚事', '辦喜事'], ['約會、提親', null], ['求子', null], ['招募新人', null], ['進貨、盤點', null],
  ]),
};
// 財運：孩子不講（零用錢不是偏財，「本業與正財」「博弈、借貸」都不是孩子的事）；長輩換掉「副業、投資機會」「本業與正財」，等級和好壞不變
const WINDFALL_OLD = new Map([
  ['偏財旺', '機會比較多的一天，有小收穫就收下；錢的事照樣量力而為，不碰不熟的投資。'],
  ['平穩', '偏財普通，錢放在穩的地方就好。'],
]);
// 接下來的日子：換掉簽約、合約、醫美、閃婚、結束一份工作這類講法；沒列的（日食、火星逆行、新月、生日…）照原句
const SOON_LIFE = {
  young: new Map([
    ['clash', '出遠門、新的安排能緩就緩'],
    ['水星逆行', '溝通、交通、3C 容易出狀況：作業和要帶的東西多檢查，說話多一分耐心。'],
    ['金星逆行', '花錢、交朋友容易反覆：想買的東西先等一等，和朋友有誤會先說開。'],
    ['月食', '占星上象徵情緒浮上檯面，適合整理、放下，有心事先說出來。'],
  ]),
  old: new Map([
    ['clash', '出遠門、辦大事能緩就緩'],
    ['金星逆行', '花錢容易反覆，防舊人舊物回頭擾亂；大筆消費先緩一緩。'],
    ['月食', '占星上象徵情緒與關係浮上檯面，適合整理、放下，不急著做決定。'],
  ]),
};

const join = (list) => list.filter(Boolean).join('；');
const minutes = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const end = (t) => (t && !/[。！？]$/.test(t) ? `${t}。` : t);
const iso = (d) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
const addDays = (d, n) => {
  const t = new Date(Date.UTC(d.y, d.m - 1, d.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

/** 今天順在哪、要小心什麼：老師卡的重點分兩堆，各取兩個結論和第一個做法 */
function fromMaster(master) {
  if (!master || !master.points) return [];
  const pts = master.points.filter((p) => p && p.claim);
  const bad = pts.filter((p) => p.tone === 'bad' || (p.tone === 'info' && CAUTION.test(p.claim)));
  const good = pts.filter((p) => !bad.includes(p));
  const para = (list, k, tone) => (list.length
    ? { k, tone, text: `${end(join(list.slice(0, 2).map((p) => p.claim)))}${list[0].so ? end(list[0].so) : ''}` }
    : null);
  return [para(good, '順的地方', 'good'), para(bad, '要小心', 'bad')];
}

/** 這個時段配哪一件事：上班年紀是第一件；孩子、長輩跳過這個年紀不做的事，都不做回 null */
function actOf(x, life) {
  const map = ACT_LIFE[life];
  if (!map) return x.friendly[0];
  return x.friendly.map((a) => (map.has(a) ? map.get(a) : a)).find(Boolean) || null;
}

/** 幾點做什麼：醒著的時段裡，黃道吉時又不沖生肖的最多三段（每段配它最適合的一件事），再講要避開的時段 */
function fromHours(hours, W, life) {
  if (!hours || !hours.length) return null;
  const best = hours.filter((x) => AWAKE(x) && x.good && x.friendly && x.friendly.length && actOf(x, life)).slice(0, 3);
  const span = (list) => list.map((x) => `${x.start}–${x.end}`).join('、');
  const clash = hours.filter((x) => AWAKE(x) && x.clashMe);
  const none = hours.filter((x) => AWAKE(x) && !x.clashMe && (x.ji || []).includes('諸事不宜'));
  const parts = [];
  // 相連又宜同一件事的時段併成一段（「15:00–18:59 宜談錢、求財」，不寫兩次）
  const runs = [];
  for (const x of best) {
    const last = runs[runs.length - 1];
    const act = actOf(x, life);
    if (last && last.act === act && minutes(last.end) + 1 === minutes(x.start)) last.end = x.end;
    else runs.push({ start: x.start, end: x.end, act });
  }
  if (runs.length) parts.push(runs.map((x) => `${x.start}–${x.end} 宜${x.act}`).join('；'));
  const avoid = [clash.length ? `${span(clash)} 沖${W}的生肖` : '', none.length ? `${span(none)} 諸事不宜` : ''].filter(Boolean);
  if (avoid.length) parts.push(`${avoid.join('；')}，重要的事避開`);
  if (!parts.length) return null;
  return { k: '幾點做什麼', tone: 'info', text: end(parts.join('。')) };
}

/** 今年的提醒：碰到太歲先講太歲，再講最要注意的兩個生活領域和第一個的做法（依據的神煞名稱留在推算過程） */
function fromYear(year) {
  if (!year || !year.areas || !year.areas.length) return null;
  const [top, next] = year.areas;
  const ts = year.taisui && year.taisui.length ? `犯太歲（${year.taisui.join('、')}），` : '';
  return { k: '今年提醒', tone: 'bad', text: end(`今年${ts}最要注意${top.label}${next ? `，其次是${next.label}` : ''}：${top.advice}`) };
}

/** 財運：偏財等級的一句話，加上財神方位（孩子不講） */
function fromWindfall(windfall, life) {
  if (!windfall || life === 'young') return null;
  const tone = /旺|小有/.test(windfall.level) ? 'good' : windfall.level === '保守為宜' ? 'bad' : 'info';
  const advice = (life === 'old' && WINDFALL_OLD.get(windfall.level)) || windfall.advice;
  return { k: '財運', tone, text: `${end(advice)}${windfall.caiPosition ? `財神在${windfall.caiPosition}。` : ''}` };
}

/** 開運：幸運色、幸運數字（有生日才有，依最需要的五行）、喜神方位（拿來做什麼跟老師卡的加分同一句） */
function fromLucky(lucky, dirUse) {
  if (!lucky) return null;
  const bits = [
    lucky.color ? `幸運色${lucky.color.name}` : '',
    lucky.numbers && lucky.numbers.length ? `幸運數字 ${lucky.numbers.join('、')}` : '',
    lucky.xi ? `${dirUse}往${lucky.xi}（喜神方）去` : '',
  ].filter(Boolean);
  return bits.length ? { k: '開運', tone: 'good', text: end(bits.join('，')) } : null;
}

/**
 * 接下來要留意的日子：兩週內最近的一個「要注意」（沖生肖、日月食、逆行…），沒有再找兩週內的好日子（新月、生日）。
 * 流月換月那筆的字有干支和十神（「進入辛丑月。對你是正印月」），沖生肖時另外用白話講，其他的換月不提。
 * 孩子、長輩的沖生肖日、水星／金星逆行、月食換成 SOON_LIFE 的講法。
 */
function soonText(pick, name, W, life, animal) {
  const map = SOON_LIFE[life];
  if (!map) return pick.text;
  if (pick.kind === 'clash') return `這天沖${W}的生肖${animal ? `（屬${animal}）` : ''}，${map.get('clash')}。`;
  const key = pick.kind === 'retro' ? name.replace(/中$/, '') : pick.kind === 'eclipse' && name.startsWith('月') ? '月食' : '';
  return map.get(key) || pick.text;
}

function fromUpcoming(items, today, W, life, animal) {
  if (!items || !items.length || !today) return null;
  const from = iso(today);
  const soon = iso(addDays(today, 14));
  const later = items.filter((x) => {
    const d = iso(x.date);
    return d <= soon && (d > from || (x.kind === 'retro' && x.end && iso(x.end) >= from));
  });
  const pick = later.find((x) => x.level === 'warn') || later.find((x) => x.level === 'good' && x.kind !== 'month');
  if (!pick) return null;
  const [title, when] = String(pick.title).split('・');
  const month = pick.kind === 'month';
  const name = month ? title.replace('換流月', '換月') : title;
  const text = month ? `這個月沖${W}的生肖，變動多，凡事多留彈性。` : soonText(pick, name, W, life, animal);
  // 「12/16（三）沖生肖日」：日期後面是括號就直接接，「12/1–12/20 水星逆行中」這種才空一格
  const head = when ? `${when}${/）$/.test(when) ? '' : ' '}` : '';
  return { k: '接下來', tone: pick.level === 'warn' ? 'bad' : 'good', text: end(`${head}${name}：${text}`) };
}

/**
 * 和時運講法不同時說一聲以哪個為準（2026-12-15：同一天今日說「小吉，大事穩穩推」、時運說「運勢旺，該衝就衝」）。
 * 時運只看太陽星座，同星座的人都一樣；今日再加上八字、生命靈數和當天的農民曆，講的是這個人自己。
 * 兩邊門檻一樣（75／60／45），只看星座是同一級就不講——今日要精簡，沒打架不多一段。
 */
function fromSign(daily, sign, W) {
  if (!sign || daily.signScore === null || daily.signScore === undefined) return null;
  if (levelOf(daily.signScore).level === daily.level) return null;
  const extra = (daily.parts || []).map((p) => p.system).filter((s) => s !== '星座');
  const mine = extra.filter((s) => s !== '農民曆');
  const added = [mine.length ? `${W}的${mine.join('、')}` : '', extra.includes('農民曆') ? '今天的農民曆' : ''].filter(Boolean).join('和');
  if (!added) return null;
  return {
    k: '和時運不同',
    tone: 'info',
    text: `時運只看${sign}，今天「${periodHead(daily.signScore)}」，同星座的人都一樣；這裡加上${added}，講的是${W}自己，以這裡為準。`,
  };
}

/**
 * @param {{daily:{level:string, advice:string, signScore?:number|null, parts?:object[]}, sign?:string|null, master?:object|null, hours?:object[], windfall?:object|null, lucky?:object|null,
 *   year?:{areas:object[], taisui?:string[]}|null, items?:object[], today?:{y:number,m:number,d:number}|null, name?:string}} o
 *   master：dailyMaster（有生日才有）；hours：hourGuide；year：今年的 focusAreas 和 taisuiOf；items：upcoming；sign：太陽星座名
 * @returns {{lead:string, paras:{k:string, tone:string, text:string}[]}}
 */
export function todayStory({ daily, sign = null, master = null, hours = [], windfall = null, lucky = null, year = null, items = [], today = null, name = '你' }) {
  const W = name && name !== '你' ? name : '你';
  // 年紀跟老師卡走（老師卡有出生日才分得出孩子、長輩）；沒有老師卡照上班年紀講
  const life = (master && master.life) || 'work';
  const paras = [
    ...fromMaster(master),
    fromHours(hours, W, life),
    fromYear(year),
    fromWindfall(windfall, life),
    fromLucky(lucky, (master && master.dirUse) || '談事情、見客戶'),
    fromUpcoming(items, today, W, life, daily.factors && daily.factors.animal),
    fromSign(daily, sign, W),
  ].filter((p) => p && p.text);
  return { lead: master && master.verdict ? master.verdict : daily.advice, paras };
}

/** 朗讀稿用：「順的地方：…。要小心：…。」（小標也唸出來，聽的人才知道現在講到哪一段） */
export function storyText(story) {
  return [story.lead, ...story.paras.map((p) => `${p.k}：${p.text}`)].filter(Boolean).join('');
}
