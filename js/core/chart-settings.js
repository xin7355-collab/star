// 排盤設定（命盤分頁）每一項底下那一句：名單上誰會因為這一項不一樣、差在哪。選項和預設值在 schools.js。
//
// 2027-01-02 使用者：「派別切換看不是很懂」，截圖裡七項有五項切到非預設。以前的說明是寫給懂命理的人看的
// （「均時差」「8 顆雜曜」），看不出自己要不要選，只好每一項都點過去；其中「紫微年分界」改成立春，
// 會把立春到過年之間出生的人整張紫微盤換掉，點錯的代價很大、畫面卻只有一段小字。
// 做法：每一項直接算名單上誰會不一樣、差在哪；沒有人不一樣就寫「選哪個都一樣」。排盤規則本身不動。

import { buildBazi, baziClock, chartKey, liChunYear, yearGanZhi } from './bazi.js';
import { ZHI, solarToLunar } from './calendar.js';
import { addDays } from './date.js';
import { kinInfo, kinOf } from './maya-kin.js';

const hhmm = ({ h, mi }) => `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
const zhiOf = (h) => ZHI[Math.floor(((h + 1) % 24) / 2)];
const dateOf = (c) => ({ y: c.y, m: c.m, d: c.d });
// 生肖兩種算法的答案直接跟 buildBazi 拿（全 App 屬什麼只有這一個來源）：alt 是另一種算法、空字串就是兩種一樣
const animalOf = (z) => (!z.alt ? null : z.alt.includes('要看幾點') ? { byHour: true } : { folk: z.name, solar: z.alt.slice(-1) });
// 紫微的立春換年看「日」不看幾點（iztro 從立春那天 0 點起算），和八字年柱（看交接的那一刻）在立春當天會差半天：
// 2026/2/4 凌晨 2 點半出生，八字還是乙巳年，紫微改立春換年已經換盤。所以不能拿年柱代替，照它自己的線算
const yearSplit = (d) => yearGanZhi(liChunYear(d)) !== solarToLunar(d).yearGanZhi;

/**
 * 一個人會因為哪幾項不一樣（只看出生資料，和現在選哪一種無關）。每一項沒影響就是 null／false。
 * 「會不會不一樣」拿兩種設定各排一次來比，不用「時辰有沒有換」這類近似：半夜 12 點前後出生的人校正後還是子時，
 * 可是選「算當天」時日柱差一天，畫面不能跟他說「選哪個都一樣」。（節氣不受校正影響：年柱、月柱照真正交接的那一刻換。）
 * @param {{name:string, input:object|null, birthOrder?:number}} one input 是 ctx.inputOf(人)（生日不完整是 null）
 * @returns {{name:string, animal:{folk:string, solar:string}|{byHour:true}|null, ziweiYear:boolean,
 *   late:{at:string, fixed:string, only:''|'standard'|'true'}|null, solar:{from:string, to:string, fromZhi:string, toZhi:string}|null,
 *   timed:boolean, noPlace:boolean, dst:boolean, twin:number|null, kin:{dreamspell:string, traditional:string}|null}}
 */
export function impactOf({ name, input, birthOrder = 0 }) {
  const out = { name, animal: null, ziweiYear: false, late: null, solar: null, timed: false, noPlace: false, dst: false, twin: birthOrder >= 2 ? birthOrder : null, kin: null };
  if (!input) return out;
  const [k1, k2] = [kinOf(input.date), kinOf(input.date, 'traditional')];
  if (k1 && k2) out.kin = { dreamspell: `KIN ${k1} ${kinInfo(k1).title}`, traditional: `KIN ${k2} ${kinInfo(k2).title}` };
  const std = buildBazi({ ...input, animalYear: 'normal' });
  if (!std.ok) return out;
  // 生肖只看不校正的那一張：校正頂多差幾十分鐘，過年、立春前後掃 1950–2030 年 45,681 張，兩種算法的答案都沒有因為校正而不同
  out.animal = animalOf(std.zodiac);
  if (!input.time) return out;
  out.timed = true;
  const sc = baziClock(input, { solarTime: 'standard' });
  out.dst = sc.notes.some((t) => t.startsWith('出生時是日光節約時間'));
  const clocks = [sc.clock];
  if (input.place) {
    const tc = baziClock(input, { solarTime: 'true' }).clock;
    const four = (o) => chartKey(buildBazi({ ...input, animalYear: 'normal' }, o).pillars);
    const tru = buildBazi({ ...input, animalYear: 'normal' }, { solarTime: 'true' });
    clocks.push(tc);
    // 子時另外拿「算當天」再比一次：00:05 校正成前一天 23:57，算隔天時兩邊同一天，算當天時差一天
    const midnight = [sc.clock, tc].some((c) => zhiOf(c.h) === '子') && four({ sect: 2, solarTime: 'standard' }) !== four({ sect: 2, solarTime: 'true' });
    if (chartKey(std.pillars) !== chartKey(tru.pillars) || midnight) out.solar = { from: hhmm(sc.clock), to: hhmm(tc), fromZhi: zhiOf(sc.clock.h), toZhi: zhiOf(tc.h) };
  } else out.noPlace = true;
  // 晚上 11 點後：校正前後只有一邊落在 23 點的人，只有在那一種校正下才分得出算隔天、算當天
  const at23 = clocks.map((c) => c.h === 23);
  if (at23.includes(true)) out.late = { at: hhmm(sc.clock), fixed: at23.length > 1 && at23[0] !== at23[1] ? hhmm(clocks[1]) : '', only: at23.length > 1 && at23[0] !== at23[1] ? (at23[0] ? 'standard' : 'true') : '' };
  out.ziweiYear = clocks.some((c) => yearSplit(dateOf(c)) || (c.h === 23 && yearSplit(addDays(dateOf(c), 1))));
  return out;
}

const names = (list) => list.map((x) => x.name).join('、');
// 沒有人受影響時也寫這一項會換掉什麼（實測在 schools.js 的 ZIWEI_YEARS）：之後名單加了二月出生的孩子，設定是默默套上去的
const ZIWEI_YEAR = '紫微盤幾乎整張換（四化、大限順逆、五行局一定換，主星位置多半跟著換）；一般的紫微軟體和老師都照過年排。';

/**
 * 每一項底下那一句：名單上誰會不一樣、差在哪；沒有人不一樣就直說。
 * @param {ReturnType<typeof impactOf>[]} impacts 名單上每個人（impactOf）
 * @param {{viewing?:string}} [o] viewing：正在看的那個人的名字（瑪雅曆每個人都會換，只拿一個人當例子）
 * @returns {Record<string, {who:string, text:string}>} who：點名名單上會不一樣的人的那一句（沒有人就是空字串）；text：接在後面的說明
 */
export function settingNotes(impacts, { viewing = '' } = {}) {
  const inWindow = impacts.filter((x) => x.animal);
  const sure = inWindow.filter((x) => !x.animal.byHour);
  const byHour = inWindow.filter((x) => x.animal.byHour);
  // 紫微自己一條線（看日、不看幾點），而且要有出生時間才排得出來
  const ziwei = impacts.filter((x) => x.ziweiYear);
  const nobody = '名單上沒有人在立春（2/4 前後）和過年中間出生：選哪個都一樣。';
  const late = impacts.filter((x) => x.late);
  const shift = impacts.filter((x) => x.solar);
  const noPlace = impacts.filter((x) => x.noPlace);
  const dst = impacts.filter((x) => x.dst);
  const twins = impacts.filter((x) => x.twin);
  const eg = impacts.find((x) => x.name === viewing && x.kin) || impacts.find((x) => x.kin);
  return {
    animalYear: inWindow.length
      ? {
        who: `${sure.length ? `名單上會不一樣的：${sure.map((x) => `${x.name}（過年換屬${x.animal.folk}、立春換屬${x.animal.solar}）`).join('、')}。` : ''}${byHour.length ? `${names(byHour)}出生那天就是立春、沒填出生時間，兩種都有可能。` : ''}`,
        text: '跟著換的有：犯太歲、沖生肖的日子、貴人生肖、家人和配對合不合。命盤不會變。',
      }
      : { who: '', text: nobody },
    sect: late.length
      ? { who: `名單上會不一樣的：${late.map((x) => `${x.name}（${x.late.at} 出生${x.late.only === 'true' ? `，照出生地校正成 ${x.late.fixed} 才算` : x.late.only === 'standard' ? `，照出生地校正成 ${x.late.fixed} 就不算` : ''}）`).join('、')}。`, text: '八字的出生日差一天，解讀多半整個不同；紫微的主星也多半換位置。奇門在晚上 11 點後起局也照這一項。' }
      : { who: '', text: '名單上沒有人在晚上 11 點後出生：每個人的命盤選哪個都一樣。奇門在晚上 11 點後起局也照這一項。' },
    solarTime: {
      who: shift.length ? `名單上會不一樣的：${shift.map((x) => `${x.name}（${x.solar.from} 校正成 ${x.solar.to}${x.solar.fromZhi === x.solar.toZhi ? '，跨過半夜 12 點' : `，${x.solar.fromZhi}時變${x.solar.toZhi}時`}）`).join('、')}。` : '',
      text: `${shift.length ? '八字和紫微跟著換。' : impacts.some((x) => x.timed && !x.noPlace) ? '名單上的人校正後四柱都一樣：選哪個，八字和紫微都不變。' : '名單上沒有人同時填了出生時間和出生地：用不到。'}`
        + '校正是照出生地的經度和季節調整（真太陽時），在台灣出生最多差二十幾分鐘，出生時間剛好在時辰交界（單數整點前後）才會換。'
        + `${noPlace.length ? `${names(noPlace)}沒填出生地，不校正。` : ''}${dst.length ? `${names(dst)}出生時是日光節約時間，兩種都會先減回標準時間。` : ''}`,
    },
    ziweiYear: ziwei.length
      ? { who: `名單上會不一樣的：${names(ziwei)}。`, text: `改成立春，${ZIWEI_YEAR}只是想換生肖，改最上面那一項就好，這裡不用動。` }
      : { who: '', text: `名單上沒有人的紫微會因為這一項不一樣：選哪個都一樣。要在立春和過年中間出生、有填出生時間的人才會不一樣：改成立春，${ZIWEI_YEAR}` },
    // 講「印記」（調性＋圖騰）不講「圖騰」：1960/3～1964/2 出生的人兩種曆法差 60 天，圖騰（20 天一輪）剛好一樣、只有調性不同
    mayaCount: { who: '', text: `每個人的印記都會換${eg ? `：${eg.name}用 13 月亮曆是「${eg.kin.dreamspell}」，用傳統馬雅曆是「${eg.kin.traditional}」` : ''}。台灣的老師多半用 13 月亮曆；運勢、人生時間軸、綜合解讀的瑪雅一起換。` },
    twinMethod: twins.length
      ? { who: `名單上有填出生順序的：${twins.map((x) => `${x.name}（第 ${x.twin} 個出生）`).join('、')}。`, text: '同一個時辰出生的多胞胎命盤一樣，傳統用借宮分開看，兩種借法選一種。' }
      : { who: '', text: '名單上沒有人填出生順序：用不到。雙胞胎、多胞胎到「我的」填第幾個出生才會用到。' },
    ziweiSchool: { who: '', text: '兩種排出來的主星、四化一樣，只差劫殺、截路、截空、空亡、龍德、大耗、天傷、天使 8 顆雜曜（命盤格子裡的小字）；解讀不看這 8 顆，切換後每一句話都不變。' },
  };
}
