// 人生時間軸：把八字流年（十神、喜忌、沖合、伏吟、太歲）、交大運、生命靈數流年、瑪雅流年印記、
// 占星的土星回歸、木星回歸、天王星對分合在一起，列出未來 10 年每年的重點、可能遇到的事和建議，
// 挑出最需要注意與最順的年份；再加上接下來 12 個月的流月提醒（流月十神與沖合、水星逆行、日月食）。
// 每一年、每個月的等級看八字和紫微（verdict-span.js，和運勢頁、綜合解讀、交叉分析同一個答案）；占星、生命靈數、瑪雅是參考，
// 照列但不影響等級（以前占星的回歸也加進分數，同一年時間軸說「平」、別頁說「要守」）。純函式，可在 Node 測試。

import { liunian, shiShen, ganzhiTone, liChunYear, yearGanZhi } from './bazi.js';
import { yearWarnings, monthWarnings, markCaution, toneSumOf } from './warnings.js';
import { focusAreas, taisuiOf } from './warning-focus.js';
import { bodyLongitude } from './astro.js';
import { monthChangesBetween, retrogradePeriods, eclipsesBetween } from './timing.js';
import { addDays, isoDate } from './date.js';
import { personalYearNumber, personalYearText } from './reading.js';
import { yearKin } from './maya-kin.js';
import { SEAL_TEXT } from './maya-texts.js';
import { yearOf, ASPECTS, spouseNoteOf, taisuiText, toneText, returnText, MONTH_NOTE } from './lifeline-texts.js';
import { lifeAt, liunianWords } from './age.js';
import { sidesOfVerdict } from './sides.js';
import { sideOf, worstOf, bestOf, whyOf } from './levels.js';
import { verdictOfYear, verdictOfMonth } from './verdict-span.js';

// 太歲、伏吟、天剋地沖、沖柱、合日支的分數與去重在 warnings.js（同一個沖只扣一次）
const DAY_MS = 86400000;
/** 標籤分兩類：說「為什麼要注意」只挑壓力類，說「為什麼順」只挑助力類（不然會出現「比較順：天王星對分」） */
export const WARN_TAGS = ['伏吟', '天剋地沖', '沖太歲', '歲運並臨', '值太歲', '沖大運', '土星回歸', '干支都忌', '沖日支', '天干是忌神', '地支是忌神', '沖月支', '沖時支', '沖年支', '刑太歲', '害太歲', '破太歲', '天王星對分'];
export const GOOD_TAGS = ['干支都喜', '木星回歸', '天干是喜用', '地支是喜用', '合日支', '交大運', '新循環'];
const CHONG_TAG = { 年柱: '沖年支', 日柱: '沖日支', 月柱: '沖月支', 時柱: '沖時支' };
const SLOW = ['Jupiter', 'Saturn', 'Uranus'];

const sep = (a, b) => {
  const d = (((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
};

/** 出生時的木星、土星、天王星位置（慢行星一天只走零點幾度，沒有出生時間用當天中午也夠準） */
function natalSlow(natal) {
  if (!natal) return null;
  const ms = natal.mode === 'timed' ? natal.utcMs : natal.dayStartUtc + DAY_MS / 2;
  return Object.fromEntries(SLOW.map((k) => [k, bodyLongitude(k, ms)]));
}

// 同一份本命盤重排時間軸時，行星回歸每一年只算一次：沒填出生時間要把一天裡各種可能的盤都排一次（birth-variants.js），
// 每張盤的行星位置都一樣（慢行星用當天中午）；不快取的話 14 張盤 × 30 年 × 每年 37 次取樣，iPhone 上要好幾秒。
// WeakMap 綁在 natal 物件上：換人、重新排盤就是新的物件，不會拿到別人的結果，也不會越積越多。
const RETURNS_CACHE = new WeakMap();
function returnsCached(natal, slow, year) {
  let m = RETURNS_CACHE.get(natal);
  if (!m) {
    m = new Map();
    RETURNS_CACHE.set(natal, m);
  }
  if (!m.has(year)) m.set(year, returnsIn(year, slow));
  return m.get(year);
}

/**
 * 某一年有沒有土星回歸、木星回歸、天王星對分。每 10 天取樣一次、容許 3°：
 * 木星一天最多走 0.24°，10 天不到 2.5°，不會從縫隙溜過去。
 */
export function returnsIn(year, natalPos) {
  const hit = { saturn: false, jupiter: false, uranus: false };
  for (let t = Date.UTC(year, 0, 1, 4); t < Date.UTC(year + 1, 0, 1); t += 10 * DAY_MS) {
    if (!hit.saturn && sep(bodyLongitude('Saturn', t), natalPos.Saturn) <= 3) hit.saturn = true;
    if (!hit.jupiter && sep(bodyLongitude('Jupiter', t), natalPos.Jupiter) <= 3) hit.jupiter = true;
    if (!hit.uranus && Math.abs(sep(bodyLongitude('Uranus', t), natalPos.Uranus) - 180) <= 3) hit.uranus = true;
  }
  return hit;
}

/** 紫微這段時間為什麼順或要守（化祿、化忌進命宮）；都沒有進、沒有命盤回傳 null */
function ziweiNote(verdict) {
  const s = verdict.sides.find((x) => x.system === '紫微');
  return s && s.items.length ? { tone: s.dir === 'good' ? 'good' : 'bad', text: s.reading.reason } : null;
}

/**
 * 未來幾年的時間軸。
 * @param {{bazi?:object, ziwei?:object|null, natal?:object, birth:{y,m,d}, today:{y,m,d}, gender?:string, years?:number, from?:number|null}} input
 *   ziwei：排好的紫微命盤（多胞胎傳借宮後的）；沒有出生時間、性別就不給，等級只看八字，最多到「偏順」「偏守」；
 *   from：從哪一年排起（不給就是今年）。看未滿 18 歲的孩子，工作運從 18 歲那年排起（tool-career.js）
 * @returns {{years:Array<{year,age,ganzhi,shishen,score,level,sure,flat,why:string,sides:Array<{system,side}>,tags:string[],events:Array<{system,tone,text}>}>, watch:Array, good:Array}}
 *   level、sure、flat、score：等級、把握、平的原因、排序用的分數（levels.js 的 combine）；why：八字、紫微各怎麼看，一句話；
 *   sides：八字、紫微、占星各自怎麼看（占星只當參考；說法不同的年份畫面每一家都列，sides.js）
 */
export function buildLifeline({ bazi = null, ziwei = null, natal = null, birth, today, gender = '', years = 10, mayaCount = 'dreamspell', from = null }) {
  // 八字的一年從立春算：1 月到立春前，第一列是上一個立春年（以前用國曆年，這五週「今年」會是下一年的干支）
  const y0 = from ?? liChunYear(today);
  const list = Array.from({ length: years }, (_, i) => y0 + i);
  // 每一年照那一年的年紀講（lifeline-texts.js 開頭）：十五歲的人前三年講讀書、滿 18 歲那年起講工作。
  // 流年沖剋的說明（哪一柱管什麼事）也跟著換，所以逐年排；沖哪一柱、喜忌照算，分數、等級、標籤不受影響
  const lifes = list.map((year) => lifeAt(birth.y, year));
  const lns = bazi ? list.map((year, i) => liunian(bazi, [year], liunianWords(lifes[i]))[0]) : [];
  const slow = natalSlow(natal);
  const out = list.map((year, i) => {
    const ln = lns[i] || null;
    const life = lifes[i];
    const tags = [];
    const events = [];
    let warnings = [];
    const add = (system, tone, text) => events.push({ system, tone, text });
    if (ln) {
      const sy = yearOf(ln.shishen, life);
      const toneSum = toneSumOf(ln);
      tags.push(`${ln.shishen}年`);
      if (toneSum >= 2) tags.push('干支都喜');
      else if (toneSum <= -2) tags.push('干支都忌');
      else if (ln.tone) {
        if (ln.tone.gan === '喜') tags.push('天干是喜用');
        if (ln.tone.zhi === '喜') tags.push('地支是喜用');
        if (ln.tone.gan === '忌') tags.push('天干是忌神');
        if (ln.tone.zhi === '忌') tags.push('地支是忌神');
      }
      add('八字', 'info', `${ln.ganzhi}年是你的「${ln.shishen}」年：${sy.theme}。`);
      if (ln.tone) add('八字', toneSum > 0 ? 'good' : toneSum < 0 ? 'bad' : 'info', `喜忌：${toneText(ln.tone, life)}`);
      for (const [label, key] of ASPECTS[life]) add('八字', 'info', `${label}：${sy[key]}`);
      const sn = spouseNoteOf(gender, ln.shishen, life);
      if (sn) add('八字', 'info', sn);
      // 結構化預警（去重後：同一個沖只算一次）：八字這一年的方向照它加減；標籤與說明照舊，行事曆提醒和「最需要注意」都用這些標籤
      warnings = yearWarnings(bazi, ln, { toneSum });
      for (const t of ln.triggers) {
        tags.push(t.type);
        add('八字', 'bad', t.text);
      }
      for (const ts of ln.taisui) {
        tags.push(ts);
        add('八字', 'bad', taisuiText(ts, life));
      }
      for (const w of warnings) {
        if (w.category !== 'branch') continue;
        const r = ln.relations.find((x) => x.pillar === w.pillar && x.type === w.trigger.type);
        if (w.trigger.type === '六沖' && CHONG_TAG[w.pillar]) {
          tags.push(CHONG_TAG[w.pillar]);
          add('八字', 'bad', r.text);
        } else if (w.trigger.type === '六合' && w.pillar === '日柱') {
          tags.push('合日支');
          add('八字', 'good', r.text);
        }
      }
      const yun = bazi.yun ? bazi.yun.list.find((d) => d.startYear === year) : null;
      if (yun) {
        tags.push('交大運');
        add('八字', 'info', `交大運：這一年起換成 ${yun.ganzhi}（${yun.shishen}）大運，接下來十年的重心是「${yearOf(yun.shishen, life).core}」，生活重心會轉換。`);
      }
      add('八字', 'bad', `要注意：${sy.watch}`);
    }
    // 行星回歸是占星：照列，不影響等級。十歲以前不可能有（木星一圈快 12 年、土星 29 年）：剛出生頭兩年行星還沒離開
    // 出生時的位置，以前會算成回歸（十個月大的小芽，虛構：今年寫「土星回歸」「木星回歸」，2027-01-02 重現）
    const sky = [];
    if (slow && year - birth.y >= 10) {
      const r = returnsCached(natal, slow, year);
      for (const [hit, k, v] of [['saturn', '土星回歸', -1], ['jupiter', '木星回歸', 1], ['uranus', '天王星對分', -1]]) {
        if (!r[hit]) continue;
        sky.push({ k, v, text: returnText(hit, life) });
        tags.push(k);
      }
    }
    const verdict = verdictOfYear(year, { bazi, ziwei, ln, warnings, life, aid: [sideOf({ system: '占星', role: 'aid', items: sky })] });
    const { level, score, sure, flat } = verdict;
    // 等級是八字和紫微兩家給的，紫微憑哪一條也要寫出來，不然看不出為什麼是「守」
    const zw = ziweiNote(verdict);
    if (zw) add('紫微', zw.tone, zw.text);
    for (const x of sky) add('占星', x.v > 0 ? 'good' : 'bad', x.text);
    const py = personalYearNumber(birth, year);
    if (py === 1) tags.push('新循環');
    add('生命靈數', 'info', `流年數 ${py}：${personalYearText(py, birth.y, year)}`);
    // 生日那天的 KIN 是這一年的流年印記（12/31 一定過了生日，取到的就是這一年生日那天）
    const yk = yearKin(birth, { y: year, m: 12, d: 31 }, mayaCount);
    if (yk) add('瑪雅', 'info', `流年印記 KIN ${yk.kin}「${yk.title}」（生日起的一年）：${SEAL_TEXT[yk.seal.n].keys.join('、')}。`);
    // focus：這一年的預警歸納成「要注意哪方面、怎麼做」（使用者要的明確說法），分數和等級不受影響；
    // taisui：碰到的太歲另外列，畫面上先講太歲再講領域（傳統上太歲是那一年的第一句話）
    // life：這一年用哪個年紀的講法，畫面上的等級說明、「其他傳統說法」跟著用
    return { year, age: year - birth.y, life, ganzhi: ln ? ln.ganzhi : null, shishen: ln ? ln.shishen : null, score, level, sure, flat, why: whyOf(verdict), sides: sidesOfVerdict(verdict), tags, events, focus: focusAreas(warnings, 'year', life), taisui: taisuiOf(warnings), warnings: markCaution(warnings, level === '守') };
  });
  return { years: out, watch: worstOf(out, 3), good: bestOf(out, 3) };
}

const md = (d) => `${d.m}/${d.d}`;

/**
 * 接下來幾個月（以節氣換月）：流月十神、干支喜忌、沖合日支與生肖、水星逆行、日月食。
 * 等級一樣看八字和紫微；水星逆行、日月食照列、不影響等級。
 * @returns {Array<{start,end,ganzhi,shishen,tone,score,level,sure,flat,sides:Array<{system,side}>,verdict:object,notes:Array<{tone,text}>}>}
 *   sides 是畫面列的兩家看法；verdict 是 verdictOfMonth 的原樣（每一家加減了什麼），運勢頁要講原因時用
 */
export function monthsAhead({ bazi = null, ziwei = null, today, months = 12 }) {
  const birthYear = bazi ? bazi.birthYear : null;
  const span = months * 31 + 40;
  const changes = monthChangesBetween(addDays(today, -40), span + 40);
  const todayIso = isoDate(today);
  const mercury = retrogradePeriods('Mercury', today, span);
  const eclipses = eclipsesBetween(today, span);
  const out = [];
  for (let i = 0; i < changes.length - 1 && out.length < months; i += 1) {
    const start = changes[i].date;
    const end = addDays(changes[i + 1].date, -1);
    if (isoDate(end) < todayIso) continue;
    const gz = changes[i].monthGanZhi;
    const notes = [];
    let shishen = null;
    let tone = null;
    let warnings = [];
    // 這個月所在的流年（以立春換年；寅月從立春那天開始），年紀照那一年算（和人生時間軸同一套）
    const y = liChunYear(addDays(start, 1));
    const life = lifeAt(birthYear, y);
    if (bazi) {
      shishen = shiShen(bazi.dayMaster.gan, gz[0]);
      notes.push({ tone: 'info', text: `${shishen}月：${yearOf(shishen, life).core}` });
      tone = ganzhiTone(bazi, gz);
      if (tone) {
        const t = toneSumOf({ tone });
        if (t !== 0) notes.push({ tone: t > 0 ? 'good' : 'bad', text: t > 0 ? `干支對你是助力（干${tone.gan}・支${tone.zhi}）。` : `干支對你是壓力（干${tone.gan}・支${tone.zhi}）。` });
      }
      // 這個月所在的流年和大運：流月沖流年、沖大運只提醒
      const dayun = bazi.yun ? bazi.yun.list.find((d) => y >= d.startYear && y <= d.endYear) || null : null;
      warnings = monthWarnings(bazi, { ganzhi: gz, start }, { yearGz: yearGanZhi(y), dayun });
      const has = (pillar, type) => warnings.some((w) => w.pillar === pillar && w.trigger.type === type);
      // 會影響等級的原因照舊寫進說明（文字不變，行事曆提醒也用這幾句）
      if (has('日柱', '六沖')) notes.push({ tone: 'bad', text: MONTH_NOTE[life].沖日支 });
      else if (has('日柱', '六合')) notes.push({ tone: 'good', text: MONTH_NOTE[life].合日支 });
      if (has('生肖', '六沖')) notes.push({ tone: 'bad', text: '沖生肖：家庭、長輩、居住方面容易有變化。' });
    }
    const sIso = isoDate(start);
    const eIso = isoDate(end);
    for (const p of mercury) {
      if (isoDate(p.start) <= eIso && isoDate(p.end) >= sIso) {
        notes.push({ tone: 'bad', text: `水星逆行 ${md(p.start)}～${md(p.end)}：${MONTH_NOTE[life].水逆}` });
      }
    }
    for (const e of eclipses) {
      const iso = isoDate(e.date);
      if (iso >= sIso && iso <= eIso) notes.push({ tone: 'info', text: `${e.type}${e.kind === 'lunar' ? '月食' : '日食'}（${md(e.date)}）：傳統上的轉折點，重大決定避開前後幾天。` });
    }
    const verdict = verdictOfMonth({ start, ganzhi: gz }, { bazi, ziwei, warnings, life });
    const { level, score, sure, flat } = verdict;
    const zw = ziweiNote(verdict);
    if (zw) notes.push({ tone: zw.tone, text: `紫微：${zw.text}` });
    out.push({ start, end, ganzhi: gz, shishen, tone, score, level, sure, flat, sides: sidesOfVerdict(verdict), verdict, life, notes, warnings: markCaution(warnings, level === '守') });
  }
  return out;
}
