// 時機：今天幾點適合做什麼（吉時表）、最近要注意什麼（近期提醒）。想做一件事要挑哪天在 choose-days.js。
//
// 依據（每一條建議都會列出來源，使用者看得到為什麼）：
// ・農民曆：當天與每個時辰的宜忌、黃道／黑道、沖煞（lunar-typescript）。
// ・個人八字：那一天的干支對你日主是什麼十神、地支和你的生肖（年支）與日支有沒有沖合。
// ・天象：水星／金星／火星逆行、日月食、新月滿月（astronomy-engine，手機上計算）。
// 這些都是傳統與占星的推算規則，給生活安排參考，不是科學預測。

import { Solar } from '../../vendor/lunar.js';
import * as Astronomy from '../../vendor/astronomy.min.js';
import { tw, twList } from './zh.js';
import { shiShen, branchRelations, ZHI, SHISHEN_TEXT } from './bazi.js';
import { addDays, isoDate } from './date.js';
import { localToUtcLenient, wallFields, DEFAULT_TZ } from './tz.js';
import { bodySpeed, positionsAt } from './astro.js';
import { memo } from './memo.js';
import { SIGNS } from './zodiac.js';
import { folkDays } from './calendar.js';

const DAY_MS = 86400000;
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
export const dateText = (d) => `${d.m}/${d.d}（${WEEKDAYS[new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCDay()]}）`;

// 農民曆時辰用語 → 白話
const TIME_LABEL = {
  求財: '談錢、求財', 開市: '開張、簽約', 交易: '交易、買賣', 見貴: '見重要的人（面試、客戶、主管）', 赴任: '報到、面試',
  出行: '出門、出差', 移徙: '搬家', 入宅: '入厝', 嫁娶: '談感情、婚事', 訂婚: '約會、提親', 祈福: '拜拜祈福', 酬神: '還願',
  祭祀: '祭拜', 修造: '裝修', 蓋屋: '動工', 安床: '整理臥室', 求嗣: '求子', 進人口: '招募新人', 開倉: '進貨、盤點', 詞訟: '處理糾紛',
};
const SKIP_IN_FRIENDLY = new Set(['安葬', '入殮', '造船', '乘船', '齋醮', '開光', '上樑', '動土']);
// 白話建議的排序：一般人日常最常做的事排前面（求子、祭拜這類放後面）
const FRIENDLY_ORDER = ['求財', '開市', '交易', '見貴', '赴任', '出行', '訂婚', '嫁娶', '移徙', '入宅', '祈福', '酬神', '祭祀', '修造', '蓋屋', '安床', '進人口', '開倉', '求嗣', '詞訟'];
const friendlyOf = (yi) => FRIENDLY_ORDER.filter((x) => yi.includes(x) && !SKIP_IN_FRIENDLY.has(x)).map((x) => TIME_LABEL[x]);
// 推薦時段只挑醒著的時間（07:00–22:59）；半夜的吉時照樣列在表上，但不放進摘要
const AWAKE = (h) => h.start >= '07:00' && h.start <= '21:00';

function lunarOf({ y, m, d }) {
  return Solar.fromYmd(y, m, d).getLunar();
}

/** 這個人用來對照的地支：生肖（年支，民俗以正月初一換年）與日支（配偶宮、自己） */
function personKeys(bazi) {
  if (!bazi || !bazi.ok) return null;
  return { dayMaster: bazi.dayMaster.gan, yearZhi: ZHI[bazi.zodiac.index], dayZhi: bazi.pillars[2].zhi, animal: bazi.zodiac.name };
}

/**
 * 某一天對這個人的影響（流日）。
 * @returns {{ganzhi:string, shishen:string|null, clash:string[], harmony:string[], minor:string[], notes:string[]}}
 */
export function personalDay(date, bazi) {
  const ganzhi = lunarOf(date).getDayInGanZhi();
  const keys = personKeys(bazi);
  const out = { ganzhi, shishen: null, clash: [], harmony: [], minor: [], notes: [] };
  if (!keys) return out;
  out.shishen = shiShen(keys.dayMaster, ganzhi[0]);
  const zhi = ganzhi[1];
  for (const [label, own] of [['生肖', keys.yearZhi], ['日支', keys.dayZhi]]) {
    const rel = branchRelations(own, zhi);
    if (rel.includes('六沖')) out.clash.push(label);
    if (rel.includes('六合') || rel.includes('半合') || rel.includes('拱合')) out.harmony.push(label);
    if (rel.some((r) => r === '相刑' || r === '自刑' || r === '相害' || r === '相破')) out.minor.push(label);
  }
  // 看得到的字不寫「子日」這種干支（老師說、近期提醒都直接拿來用）；哪個地支沖，寫在近期提醒的 basis
  if (out.clash.includes('生肖')) out.notes.push(`這天沖你的生肖（屬${keys.animal}），重要決定與簽約能緩就緩。`);
  if (out.clash.includes('日支')) out.notes.push(`這天的${zhi}日沖你的日支（自己與伴侶的位置），情緒與感情容易起波動。`);
  if (out.harmony.length) out.notes.push(`這天的${zhi}日和你的${out.harmony.join('、')}相合，談事情、找人幫忙比較順。`);
  return out;
}

/**
 * 吉時表：某一天 13 個時段（含早子、晚子）的吉凶、適合做的事、是否沖到你的生肖。
 */
export function hourGuide(date, bazi = null) {
  const keys = personKeys(bazi);
  return lunarOf(date).getTimes().map((t) => {
    const yi = twList(t.getYi());
    const ji = twList(t.getJi());
    const luck = tw(t.getTianShenLuck());
    const zhi = t.getZhi();
    const clashAnimal = tw(t.getChongShengXiao());
    const clashMe = keys ? branchRelations(keys.yearZhi, zhi).includes('六沖') : false;
    const harmonyMe = keys ? branchRelations(keys.dayZhi, zhi).some((r) => r === '六合' || r === '半合' || r === '拱合') : false;
    const friendly = [...new Set(friendlyOf(yi))].slice(0, 3);
    // 黃道吉時但時辰宜忌寫「諸事不宜」的不算吉時（一年約 150 個時段）：以前標成吉，這個時段自己的建議卻寫「重要的事避開」，
    // 老師卡還會叫人「挑今天的吉時 11:00–12:59 辦」，和吉時表的「避開：11:00–12:59（諸事不宜）」打架
    const good = luck === '吉' && !clashMe && !ji.includes('諸事不宜');
    let advice;
    if (ji.includes('諸事不宜')) advice = '傳統上諸事不宜，重要的事避開這個時段，適合休息、處理例行事務。';
    else if (clashMe) advice = `沖你的生肖（屬${keys.animal}），重要的事避開，日常活動照常就好。`;
    else if (good && friendly.length) advice = `適合${friendly.join('、')}。`;
    else if (luck === '吉') advice = '吉時，適合處理重要的事。';
    else if (friendly.length) advice = `黑道時段，宜低調；若要做，以${friendly[0]}這類事較適合。`;
    else advice = '黑道時段，宜低調、處理例行事務。';
    return {
      start: t.getMinHm(),
      end: t.getMaxHm(),
      zhi,
      ganzhi: t.getGanZhi(),
      tianShen: tw(t.getTianShen()),
      type: tw(t.getTianShenType()),
      luck,
      good,
      clashAnimal,
      clashMe,
      harmonyMe,
      yi,
      ji,
      friendly,
      advice: harmonyMe && good ? `${advice}這個時辰和你的日支相合，談事情更順。` : advice,
    };
  });
}

/** 吉時表的白話摘要：最適合的時段、要避開的時段 */
export function hourSummary(hours) {
  const best = hours.filter((h) => AWAKE(h) && h.good && h.friendly.length).slice(0, 3);
  const avoid = hours.filter((h) => AWAKE(h) && (h.clashMe || h.ji.includes('諸事不宜')));
  const lines = [];
  if (best.length) lines.push(`好時段：${best.map((h) => `${h.start}–${h.end}（${h.friendly[0]}）`).join('、')}。`);
  if (avoid.length) lines.push(`避開：${avoid.map((h) => `${h.start}–${h.end}${h.clashMe ? '（沖你的生肖）' : '（諸事不宜）'}`).join('、')}。`);
  return lines;
}

// ── 近期提醒

const RETRO_TEXT = {
  Mercury: { name: '水星逆行', text: '溝通、合約、交通、3C 容易出狀況：重要文件多看一次、資料記得備份、說話多一分耐心。不是不能做事，而是要多檢查。' },
  Venus: { name: '金星逆行', text: '感情與花錢容易反覆，防舊人舊物回頭擾亂。大筆消費、醫美、閃婚先緩一緩。' },
  Mars: { name: '火星逆行', text: '行動力下降、容易急躁起衝突。新計畫先規劃、少衝動，運動注意受傷。' },
};

function localDateOf(utcMs, tz) {
  const w = wallFields(utcMs, tz);
  return { y: w.y, m: w.m, d: w.d };
}

// 找逆行要把前後 100 天的每一天換成當地中午的 UTC 時刻，三顆行星各換一次；運勢、流年、交叉分析又是同一批日子。
// 時區換算每次要問好幾次 Intl（CPU 慢 4 倍時一頁約 80 毫秒），記起來：一筆不到 100 位元組，1500 筆約四年的日子。
const NOONS = memo(1500);
function noonUtc(date, tz) {
  return NOONS.get(`${tz}|${date.y}-${date.m}-${date.d}`, () => localToUtcLenient({ y: date.y, m: date.m, d: date.d, h: 12, mi: 0 }, tz));
}

/** 逆行與順行交界的時刻（二分法找到一小時以內） */
function stationMs(key, aMs, bMs, retroAtA) {
  let lo = aMs;
  let hi = bMs;
  while (hi - lo > 3600000) {
    const mid = (lo + hi) / 2;
    if ((bodySpeed(key, mid) < 0) === retroAtA) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * 和 [from, from+days) 有重疊的逆行區段，起訖日是「停滯轉向那一刻」的當地日期，
 * 和天文年曆、占星網站公布的日期一致（只在中午取樣會差一天）。
 */
export function retrogradePeriods(key, from, days, tz = DEFAULT_TZ) {
  const PAD = 100; // 逆行最長約 80 天，往前後多看一點才找得到起訖
  const fromIso = isoDate(from);
  const endIso = isoDate(addDays(from, days));
  const periods = [];
  let prevMs = noonUtc(addDays(from, -PAD), tz);
  let prevRetro = bodySpeed(key, prevMs) < 0;
  let startMs = null;
  for (let i = -PAD + 1; i <= days + PAD; i += 1) {
    const ms = noonUtc(addDays(from, i), tz);
    const retro = bodySpeed(key, ms) < 0;
    if (retro !== prevRetro) {
      const at = stationMs(key, prevMs, ms, prevRetro);
      if (retro) startMs = at;
      else if (startMs !== null) {
        const p = { start: localDateOf(startMs, tz), end: localDateOf(at, tz) };
        if (isoDate(p.end) >= fromIso && isoDate(p.start) < endIso) periods.push(p);
        startMs = null;
      }
    }
    prevMs = ms;
    prevRetro = retro;
  }
  return periods;
}

const ECLIPSE_KIND = { penumbral: '半影', partial: '偏', annular: '環', total: '全' };

// 日月食是從某一刻起一個接一個往後找（Search… 再 Next…），每找一個都要算很久。近期提醒（45 天）、
// 流年（一年多）都從同一天開始找，只是長短不同：記住每個起點已經找到的那一串，要更長就接著往後找，不從頭算。
const ECLIPSE_FIND = {
  lunar: [Astronomy.SearchLunarEclipse, Astronomy.NextLunarEclipse],
  solar: [Astronomy.SearchGlobalSolarEclipse, Astronomy.NextGlobalSolarEclipse],
};
const ECLIPSE_CHAINS = memo(8);

/** 從 startMs 起的日食或月食，一路找到最後一個的時間已經到 endMs（或找不到下一個）為止 */
function eclipseChain(kind, startMs, endMs) {
  const chain = ECLIPSE_CHAINS.get(`${kind}|${startMs}`, () => ({ items: [], done: false }));
  const [search, next] = ECLIPSE_FIND[kind];
  while (!chain.done) {
    const last = chain.items[chain.items.length - 1];
    if (last && last.peak.date.getTime() >= endMs) break;
    const found = last ? next(last.peak) : search(new Date(startMs));
    if (found) chain.items.push(found);
    else chain.done = true;
  }
  return chain.items.filter((e) => e.peak.date.getTime() < endMs);
}

/** 期間內的日食、月食 */
export function eclipsesBetween(from, days, tz = DEFAULT_TZ) {
  const startMs = noonUtc(from, tz) - DAY_MS / 2;
  const endMs = startMs + days * DAY_MS;
  const out = [];
  for (const kind of ['lunar', 'solar']) {
    for (const e of eclipseChain(kind, startMs, endMs)) {
      out.push({ kind, type: ECLIPSE_KIND[e.kind] || '', date: localDateOf(e.peak.date.getTime(), tz) });
    }
  }
  return out;
}

/** 期間內的新月、滿月 */
export function moonPhasesBetween(from, days, tz = DEFAULT_TZ) {
  const out = [];
  for (const [lon, kind] of [[0, 'new'], [180, 'full']]) {
    let t = new Date(noonUtc(from, tz) - DAY_MS / 2);
    const endMs = t.getTime() + days * DAY_MS;
    for (;;) {
      const found = Astronomy.SearchMoonPhase(lon, t, 40);
      if (!found || found.date.getTime() >= endMs) break;
      out.push({ kind, date: localDateOf(found.date.getTime(), tz), sign: positionsAt(found.date.getTime(), ['Moon']).Moon.sign });
      t = new Date(found.date.getTime() + DAY_MS);
    }
  }
  return out.sort((a, b) => isoDate(a.date).localeCompare(isoDate(b.date)));
}

/** 期間內的「節」（換月柱、流月改變的時間點） */
export function monthChangesBetween(from, days) {
  const out = [];
  let cursor = from;
  const endIso = isoDate(addDays(from, days));
  // 每個節氣月約 30 天：依天數決定最多找幾個（人生時間軸要看 12 個月以上）
  for (let guard = 0; guard < Math.ceil(days / 28) + 2; guard += 1) {
    const jie = lunarOf(cursor).getNextJie(true);
    if (!jie) break;
    const s = jie.getSolar();
    const date = { y: s.getYear(), m: s.getMonth(), d: s.getDay() };
    if (isoDate(date) >= endIso) break;
    if (isoDate(date) >= isoDate(from)) out.push({ name: tw(jie.getName()), date, monthGanZhi: lunarOf(addDays(date, 1)).getMonthInGanZhiExact() });
    cursor = addDays(date, 1);
  }
  return out;
}

/** 某一年的立春是國曆哪一天（2/3～2/5）：八字、紫微比同一個干支年，一年都從這天算 */
export const liChunDate = (y) => monthChangesBetween({ y, m: 1, d: 25 }, 20).find((c) => c.name === '立春').date;

/** 某一天所在的節氣月：從這個「節」當天到下一個「節」的前一天（八字的一個月，和人生時間軸的流月一樣） */
export function jieMonthOf(date) {
  const ch = monthChangesBetween(addDays(date, -40), 80);
  let i = 0;
  while (i + 1 < ch.length && isoDate(ch[i + 1].date) <= isoDate(date)) i += 1;
  return { start: ch[i].date, end: addDays(ch[i + 1].date, -1), name: ch[i].name, next: ch[i + 1].name, ganzhi: ch[i].monthGanZhi };
}

/**
 * 近期提醒（依日期排序）。
 * @param {{from:{y,m,d}, days?:number, bazi?:object, birth?:{y,m,d}, tz?:string, liunianTaiSui?:string[]}} options
 * @returns {Array<{date:{y,m,d}, end?:{y,m,d}, kind:string, level:'warn'|'good'|'info', title:string, text:string, basis:string}>}
 */
// 以太陽星座起算的十二宮（整宮制）：沒有出生時間也能用，是太陽星座運勢通行的算法
export const HOUSE_THEME = ['', '自己、形象', '金錢、價值觀', '溝通、學習、兄弟姊妹', '家庭、居住', '戀愛、創作、子女', '工作、健康',
  '伴侶、合作', '共同財務、深層關係', '遠行、進修、信念', '事業、名聲', '朋友、社群、願望', '休息、獨處、潛意識'];
const houseFromSun = (sunSign, sign) => ((sign - sunSign + 12) % 12) + 1;
const INGRESS_TEXT = {
  Mercury: { name: '水星', theme: '溝通、學習、文件與交通' },
  Venus: { name: '金星', theme: '感情、人緣、美感與花錢' },
  Mars: { name: '火星', theme: '行動力、衝勁與競爭' },
  Jupiter: { name: '木星', theme: '機會與擴張（約一年換一座）' },
  Saturn: { name: '土星', theme: '責任與考驗（約兩年半換一座）' },
};

/** 期間內行星換星座（每天中午取樣，換座的那天再二分到一小時以內）；逆行退回前一座也算 */
export function ingressesBetween(from, days, tz = DEFAULT_TZ) {
  const out = [];
  for (const key of Object.keys(INGRESS_TEXT)) {
    let prevMs = noonUtc(from, tz);
    let prev = positionsAt(prevMs, [key])[key];
    for (let i = 1; i <= days; i += 1) {
      const ms = noonUtc(addDays(from, i), tz);
      const cur = positionsAt(ms, [key])[key];
      if (cur.sign !== prev.sign) {
        let lo = prevMs;
        let hi = ms;
        while (hi - lo > 3600000) {
          const mid = (lo + hi) / 2;
          if (positionsAt(mid, [key])[key].sign === prev.sign) lo = mid;
          else hi = mid;
        }
        out.push({ key, sign: cur.sign, from: prev.sign, retro: cur.retrograde, date: localDateOf(hi, tz) });
      }
      prevMs = ms;
      prev = cur;
    }
  }
  return out.sort((a, b) => isoDate(a.date).localeCompare(isoDate(b.date)));
}

export function upcoming({ from, days = 45, bazi = null, birth = null, signIndex = null, tz = DEFAULT_TZ }) {
  const items = [];
  const sunKnown = signIndex !== null && signIndex !== undefined;
  const where = (sign) => (sunKnown ? `（你的第 ${houseFromSun(signIndex, sign)} 宮：${HOUSE_THEME[houseFromSun(signIndex, sign)]}）` : '');
  for (const key of ['Mercury', 'Venus', 'Mars']) {
    for (const p of retrogradePeriods(key, from, days, tz)) {
      const started = isoDate(p.start) <= isoDate(from);
      items.push({
        date: started ? from : p.start,
        end: p.end,
        kind: 'retro',
        level: 'warn',
        title: `${RETRO_TEXT[key].name}${started ? '中' : ''}・${p.start.m}/${p.start.d}–${p.end.m}/${p.end.d}`,
        text: RETRO_TEXT[key].text,
        basis: '天文計算：行星在天空中看起來往回走的期間（占星稱逆行）。',
      });
    }
  }
  for (const e of eclipsesBetween(from, days, tz)) {
    items.push({
      date: e.date,
      kind: 'eclipse',
      level: 'warn',
      title: `${e.kind === 'solar' ? `日${e.type}食` : `月${e.type}食`}・${dateText(e.date)}`,
      text: e.kind === 'solar'
        ? '占星上象徵新的開始與轉折，前後幾天不急著做重大決定，先觀察再行動。（台灣不一定看得到）'
        : '占星上象徵情緒與關係浮上檯面，適合整理、放下，不宜衝動結束一段關係或一份工作。',
      basis: '天文計算：日月食的時間。',
    });
  }
  for (const mp of moonPhasesBetween(from, Math.min(days, 31), tz)) {
    items.push({
      date: mp.date,
      kind: 'moon',
      level: mp.kind === 'new' ? 'good' : 'info',
      title: `${SIGNS[mp.sign].name}${mp.kind === 'new' ? '新月' : '滿月'}・${dateText(mp.date)}`,
      text: `${mp.kind === 'new' ? '新月' : '滿月'}落在${SIGNS[mp.sign].name}${where(mp.sign)}：${mp.kind === 'new'
        ? `適合在${sunKnown ? HOUSE_THEME[houseFromSun(signIndex, mp.sign)] : '新的方向'}上許願、訂目標、開始新計畫。`
        : `${sunKnown ? HOUSE_THEME[houseFromSun(signIndex, mp.sign)] : '這段時間'}的事會有個結果，適合收尾、檢討；情緒比較滿，溝通多一點耐心。`}`,
      basis: `天文計算：月相與當時月亮的黃經。${sunKnown ? '宮位以你的太陽星座當第一宮（整宮制）。' : ''}`,
    });
  }
  for (const ig of ingressesBetween(from, Math.min(days, 60), tz)) {
    const t = INGRESS_TEXT[ig.key];
    items.push({
      date: ig.date,
      kind: 'ingress',
      level: 'info',
      title: `${t.name}${ig.retro ? '逆行退回' : '進入'}${SIGNS[ig.sign].name}・${dateText(ig.date)}`,
      text: `${t.name}管${t.theme}。${sunKnown ? `接下來它在你的第 ${houseFromSun(signIndex, ig.sign)} 宮，${HOUSE_THEME[houseFromSun(signIndex, ig.sign)]}這方面的事會比較有動靜。` : `接下來它在${SIGNS[ig.sign].name}，這段時間的風格會偏向這個星座的特質。`}`,
      basis: `天文計算：${t.name}的黃經跨過星座邊界。${sunKnown ? '宮位以你的太陽星座當第一宮（整宮制）。' : ''}`,
    });
  }
  const keys = personKeys(bazi);
  for (const mc of monthChangesBetween(from, days)) {
    const ss = keys ? shiShen(keys.dayMaster, mc.monthGanZhi[0]) : null;
    const rel = keys ? branchRelations(keys.yearZhi, mc.monthGanZhi[1]) : [];
    let text = `進入${mc.monthGanZhi}月。`;
    if (ss) text += `對你是「${ss}」月：${SHISHEN_TEXT[ss]}`;
    if (rel.includes('六沖')) text += ' 這個月的地支沖你的生肖，變動較多，凡事多留彈性。';
    items.push({ date: mc.date, kind: 'month', level: rel.includes('六沖') ? 'warn' : 'info', title: `${mc.name}換流月・${dateText(mc.date)}`, text, basis: '八字：每逢「節」換月柱，流月十神看月干對你的日主。' });
  }
  if (keys) {
    for (let i = 0; i < Math.min(days, 14); i += 1) {
      const date = addDays(from, i);
      const p = personalDay(date, bazi);
      if (p.clash.includes('生肖')) {
        items.push({ date, kind: 'clash', level: 'warn', title: `沖生肖日・${dateText(date)}`, text: p.notes[0], basis: `八字：${p.ganzhi}日的地支和你的生肖相沖。` });
      }
    }
  }
  for (let i = 0; i < Math.min(days, 31); i += 1) {
    const date = addDays(from, i);
    for (const name of folkDays(lunarOf(date))) {
      items.push({ date, kind: 'folk', level: 'info', title: `${name}・${dateText(date)}`, text: '傳統節日或神明生日：想拜拜祈福，在「想做的事挑哪天」選「拜拜、祈福」，看哪天適合。', basis: '農民曆：農曆節日與神明聖誕（台灣常見的幾項）。' });
    }
  }
  if (birth) {
    for (let i = 0; i < Math.min(days, 31); i += 1) {
      const date = addDays(from, i);
      if (date.m === birth.m && date.d === birth.d) {
        items.push({ date, kind: 'birthday', level: 'good', title: `生日・${dateText(date)}`, text: '生日前後是太陽回到你出生位置的時候（太陽回歸），很適合回顧這一年、規劃新的一年。', basis: '占星：太陽回歸。' });
      }
    }
  }
  if (bazi && bazi.yun) {
    // 一年內要交的大運，日期用 buildBazi 的交運日（V2 A4：以前固定寫隔年 1 月 1 日，交運日在今年後半年的也漏掉）；
    // 沒有出生時間時起運差幾個月，標「約」
    const until = isoDate(addDays(from, 366));
    const next = bazi.yun.list.find((d) => isoDate(d.start) > isoDate(from) && isoDate(d.start) <= until);
    if (next) {
      items.push({ date: next.start, kind: 'dayun', level: 'info', title: `${bazi.yun.approx ? '約 ' : ''}${next.start.y}/${dateText(next.start)}起換大運：${next.ganzhi}（虛歲 ${next.startAge} 歲）`, text: `接下來十年的主題是「${next.shishen}」：${SHISHEN_TEXT[next.shishen]}`, basis: '八字：大運每十年換一次，交運日是出生時刻加上起運的歲數。' });
    }
  }
  return items.sort((a, b) => isoDate(a.date).localeCompare(isoDate(b.date)));
}

