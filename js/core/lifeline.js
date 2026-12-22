// 人生時間軸：把八字流年（十神、喜忌、沖合、伏吟、太歲）、交大運、生命靈數流年、瑪雅流年印記、
// 占星的土星回歸、木星回歸、天王星對分合在一起，列出未來 10 年每年的重點、可能遇到的事和建議，
// 挑出最需要注意與最順的年份；再加上接下來 12 個月的流月提醒（流月十神與沖合、水星逆行、日月食）。
// 分數只是把各系統的提醒加總（見 LIFELINE_NOTE），不是預言。純函式，可在 Node 測試。

import { liunian, shiShen, ganzhiTone, liChunYear, yearGanZhi } from './bazi.js';
import { yearWarnings, monthWarnings, markCaution, toneSumOf } from './warnings.js';
import { focusAreas, taisuiOf } from './warning-focus.js';
import { bodyLongitude } from './astro.js';
import { monthChangesBetween, retrogradePeriods, eclipsesBetween } from './timing.js';
import { addDays, isoDate } from './date.js';
import { personalYearNumber, personalYearText, gzTone, baziYearTone } from './reading.js';
import { yearKin } from './maya-kin.js';
import { SEAL_TEXT } from './maya-texts.js';
import { yearOf, ASPECTS, spouseNoteOf, taisuiText, toneText, returnText, MONTH_NOTE } from './lifeline-texts.js';
import { lifeAt, liunianWords } from './age.js';
import { sidesFrom, scoreTone } from './sides.js';

// 太歲、伏吟、天剋地沖、沖柱、合日支的分數與去重在 warnings.js（同一個沖只扣一次）
const DAY_MS = 86400000;
/** 標籤分兩類：說「為什麼要注意」只挑壓力類，說「為什麼順」只挑助力類（不然會出現「比較順：天王星對分」） */
export const WARN_TAGS = ['伏吟', '天剋地沖', '沖太歲', '歲運並臨', '值太歲', '沖大運', '土星回歸', '干支都忌', '沖日支', '天干是忌神', '地支是忌神', '沖月支', '沖時支', '沖年支', '刑太歲', '害太歲', '破太歲', '天王星對分'];
export const GOOD_TAGS = ['干支都喜', '木星回歸', '天干是喜用', '地支是喜用', '合日支', '交大運', '新循環'];
const CHONG_TAG = { 年柱: '沖年支', 日柱: '沖日支', 月柱: '沖月支', 時柱: '沖時支' };
const SLOW = ['Jupiter', 'Saturn', 'Uranus'];

/**
 * 加總分數 → 等級。「小心」只留給好幾個壓力疊在一起的時候（例如干支都忌又沖太歲）：
 * 單純干支都忌是「注意」，不要讓一般的年份看起來很嚇人。
 */
export function levelOf(score) {
  if (score >= 1.5) return '順';
  if (score >= 0.5) return '小順';
  if (score > -1) return '平';
  if (score > -2.5) return '注意';
  return '小心';
}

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

/**
 * 未來幾年的時間軸。
 * @param {{bazi?:object, natal?:object, birth:{y,m,d}, today:{y,m,d}, gender?:string, years?:number, from?:number|null}} input
 *   from：從哪一年排起（不給就是今年）。看未滿 18 歲的孩子，工作運從 18 歲那年排起（tool-career.js）
 * @returns {{years:Array<{year,age,ganzhi,shishen,score,level,sides:Array<{system,side}>,tags:string[],events:Array<{system,tone,text}>}>, watch:Array, good:Array}}
 *   sides：八字、占星各自怎麼看（分數是兩家加總，方向相反會抵消，畫面兩邊都要列；sides.js）
 */
export function buildLifeline({ bazi = null, natal = null, birth, today, gender = '', years = 10, mayaCount = 'dreamspell', from = null }) {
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
    let score = 0;
    const tags = [];
    const events = [];
    let warnings = [];
    const add = (system, tone, text) => events.push({ system, tone, text });
    if (ln) {
      const sy = yearOf(ln.shishen, life);
      const toneSum = toneSumOf(ln);
      score += toneSum;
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
      // 分數全部從結構化預警加總（去重後：同一個沖只扣一次）；標籤與說明照舊，行事曆提醒和「最需要注意」都用這些標籤
      warnings = yearWarnings(bazi, ln, { toneSum });
      for (const w of warnings) score += w.score;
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
    const own = score; // 到這裡都是八字；下面的行星回歸是占星
    if (slow) {
      const r = returnsCached(natal, slow, year);
      if (r.saturn) {
        score -= 1;
        tags.push('土星回歸');
        add('占星', 'bad', returnText('saturn', life));
      }
      if (r.jupiter) {
        score += 1;
        tags.push('木星回歸');
        add('占星', 'good', returnText('jupiter', life));
      }
      if (r.uranus) {
        score -= 0.5;
        tags.push('天王星對分');
        add('占星', 'bad', returnText('uranus', life));
      }
    }
    const sides = sidesFrom({ 八字: ln ? baziYearTone(ln) : 'neutral', 占星: scoreTone(score - own) });
    const py = personalYearNumber(birth, year);
    if (py === 1) tags.push('新循環');
    add('生命靈數', 'info', `流年數 ${py}：${personalYearText(py, birth.y, year)}`);
    // 生日那天的 KIN 是這一年的流年印記（12/31 一定過了生日，取到的就是這一年生日那天）
    const yk = yearKin(birth, { y: year, m: 12, d: 31 }, mayaCount);
    if (yk) add('瑪雅', 'info', `流年印記 KIN ${yk.kin}「${yk.title}」（生日起的一年）：${SEAL_TEXT[yk.seal.n].keys.join('、')}。`);
    score = Math.round(score * 10) / 10;
    const level = levelOf(score);
    // focus：這一年的預警歸納成「要注意哪方面、怎麼做」（使用者要的明確說法），分數和等級不受影響；
    // taisui：碰到的太歲另外列，畫面上先講太歲再講領域（傳統上太歲是那一年的第一句話）
    // life：這一年用哪個年紀的講法，畫面上的等級說明、「其他傳統說法」跟著用
    return { year, age: year - birth.y, life, ganzhi: ln ? ln.ganzhi : null, shishen: ln ? ln.shishen : null, score, level, sides, tags, events, focus: focusAreas(warnings, 'year', life), taisui: taisuiOf(warnings), warnings: markCaution(warnings, level === '小心') };
  });
  const watch = out.filter((y) => y.level === '注意' || y.level === '小心').sort((a, b) => a.score - b.score || a.year - b.year).slice(0, 3);
  const good = out.filter((y) => y.level === '順' || y.level === '小順').sort((a, b) => b.score - a.score || a.year - b.year).slice(0, 3);
  return { years: out, watch, good };
}

const md = (d) => `${d.m}/${d.d}`;

/**
 * 接下來幾個月（以節氣換月）：流月十神、干支喜忌、沖合日支與生肖、水星逆行、日月食。
 * @returns {Array<{start,end,ganzhi,shishen,score,level,sides:Array<{system,side}>,notes:Array<{tone,text}>}>}
 */
export function monthsAhead({ bazi = null, today, months = 12 }) {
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
    let score = 0;
    let shishen = null;
    let baziTone = 'neutral';
    let warnings = [];
    // 這個月所在的流年（以立春換年；寅月從立春那天開始），年紀照那一年算（和人生時間軸同一套）
    const y = liChunYear(addDays(start, 1));
    const life = lifeAt(birthYear, y);
    if (bazi) {
      shishen = shiShen(bazi.dayMaster.gan, gz[0]);
      notes.push({ tone: 'info', text: `${shishen}月：${yearOf(shishen, life).core}` });
      const tone = ganzhiTone(bazi, gz);
      if (tone) {
        const t = toneSumOf({ tone });
        score += t;
        if (t !== 0) notes.push({ tone: t > 0 ? 'good' : 'bad', text: t > 0 ? `干支對你是助力（干${tone.gan}・支${tone.zhi}）。` : `干支對你是壓力（干${tone.gan}・支${tone.zhi}）。` });
      }
      // 這個月所在的流年和大運：流月沖流年、沖大運只提醒
      const dayun = bazi.yun ? bazi.yun.list.find((d) => y >= d.startYear && y <= d.endYear) || null : null;
      warnings = monthWarnings(bazi, { ganzhi: gz, start }, { yearGz: yearGanZhi(y), dayun });
      for (const w of warnings) score += w.score;
      const has = (pillar, type) => warnings.some((w) => w.pillar === pillar && w.trigger.type === type);
      // 和一年的好壞同一個道理（baziYearTone）：干支喜忌，碰到沖就打折
      const moved = has('日柱', '六沖') || has('生肖', '六沖');
      const gzt = gzTone(tone);
      baziTone = !moved ? gzt : gzt === 'good' ? 'mixed' : gzt === 'neutral' ? 'bad' : gzt;
      // 會影響等級的原因照舊寫進說明（文字不變，行事曆提醒也用這幾句）
      if (has('日柱', '六沖')) notes.push({ tone: 'bad', text: MONTH_NOTE[life].沖日支 });
      else if (has('日柱', '六合')) notes.push({ tone: 'good', text: MONTH_NOTE[life].合日支 });
      if (has('生肖', '六沖')) notes.push({ tone: 'bad', text: '沖生肖：家庭、長輩、居住方面容易有變化。' });
    }
    const own = score; // 到這裡都是八字；水星逆行是占星
    const sIso = isoDate(start);
    const eIso = isoDate(end);
    for (const p of mercury) {
      if (isoDate(p.start) <= eIso && isoDate(p.end) >= sIso) {
        score -= 0.5;
        notes.push({ tone: 'bad', text: `水星逆行 ${md(p.start)}～${md(p.end)}：${MONTH_NOTE[life].水逆}` });
      }
    }
    for (const e of eclipses) {
      const iso = isoDate(e.date);
      if (iso >= sIso && iso <= eIso) notes.push({ tone: 'info', text: `${e.type}${e.kind === 'lunar' ? '月食' : '日食'}（${md(e.date)}）：傳統上的轉折點，重大決定避開前後幾天。` });
    }
    const sides = sidesFrom({ 八字: baziTone, 占星: scoreTone(score - own) });
    score = Math.round(score * 10) / 10;
    const level = levelOf(score);
    out.push({ start, end, ganzhi: gz, shishen, score, level, sides, life, notes, warnings: markCaution(warnings, level === '小心') });
  }
  return out;
}
