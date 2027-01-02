// 運勢的「今天」：接下來 7 天，每天一格、一張主卡、一條「看推算過程」。
// 2026-12-13 起一張卡講完（等級＋「老師說今天」一段白話，由 core/today-story.js 合成），老師卡、吉時表、偏財、瑪雅收進摺疊，
// 打開才下載、才做卡（today-process.js）。使用者：「今日為何資料那麼多不能把各個合併起來後直接敘述嗎？」
// 看後面幾天：整份先照「今天」寫好，再把字換成「這天」（today-story.js 的 forOtherDay），同一句話才不會有兩份。

import { lazyFold } from '../ui/fold.js';
import { verdictCard } from '../ui/verdict-card.js';
import { AI_ENDPOINT } from '../config.js';
import { addDays, isoDate } from '../core/date.js';
import { almanac, jieqiNear } from '../core/calendar.js';
import { hourGuide } from '../core/timing.js';
import { windfallDay, luckyProfile } from '../core/windfall.js';
import { dayFactors, luckyItems } from '../core/daily.js';
import { lifePath } from '../core/numerology.js';
import { verdictOfDay } from '../core/verdict.js';
import { dailyMaster } from '../core/today-master.js';
import { todayStory, forOtherDay } from '../core/today-story.js';
import { dayForLife } from '../core/timing-life.js';

const DAYS = 7;
const WEEK = '日一二三四五六';
const weekday = ({ y, m, d }) => WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
const md = ({ m, d }) => `${m}/${d}`;

/** 日期那一行：國曆、農曆、節氣。日柱干支是推算用的，放在老師卡的「為什麼」裡，這裡只寫一般人看得懂的 */
export function dateLine(date, alm = almanac(date)) {
  const jieqi = jieqiNear(alm);
  return `${md(date)}（${weekday(date)}）・${alm.lunarText}${jieqi ? `・${jieqi}` : ''}`;
}

// 推算過程的卡名：摺疊上先列（卡要打開才做），卡上的標題也用這一份，兩邊寫的一樣
const TITLE = {
  sides: '各系統怎麼看', master: '老師怎麼看今天', hours: '吉時表：什麼時間做什麼', luck: '偏財運與幸運號碼', lucky: '今日幸運小物',
  maya: '今天的瑪雅印記', transits: '你的行運', ai: 'AI 短評',
};

function greeting() {
  const hr = new Date().getHours();
  if (hr < 5) return '夜深了';
  if (hr < 11) return '早安';
  if (hr < 14) return '午安';
  if (hr < 18) return '下午好';
  return '晚安';
}
/** 自己的今天：「午安，小明」（有本名時取名字部分）；家人朋友：「媽媽的今天」 */
function todayTitle(person, name) {
  if (name !== '你') return `${name}的今天`;
  if (person.fullName) return `${greeting()}，${person.fullName.slice(person.fullName.length >= 3 ? 1 : 0)}`;
  return person.name && person.name !== '我' ? `${greeting()}，${person.name}` : greeting();
}

/** 別的日子、這個月、今年：自己「12/25 的運勢」，家人朋友「媽媽的 12/25」。寫「你的…」的話，存成圖卡傳給別人看不懂是誰 */
export const spanTitle = (name, span) => (name === '你' ? `${span}${/\d$/.test(span) ? ' ' : ''}的運勢` : `${name}的${/^\d/.test(span) ? ' ' : ''}${span}`);

/**
 * @param {{ctx:object, person:object|null, input:object|null, natal:object|null, bazi:object|null, today:{y,m,d}, name:string, signIndex:number|null}} base
 *   沒有生日時 bazi 是 null：只用 fold(0)（今天的吉時、幸運小物，不分人）
 */
export function dayPanel({ ctx, person, input, natal, bazi, today, name, signIndex }) {
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  const verdicts = dates.map((date) => verdictOfDay(date, { bazi, natal }));
  const birth = input ? input.date : null;
  const profile = luckyProfile({ bazi, birth, lifePathNumber: birth ? lifePath(birth).number : null });
  const made = new Map();

  function dataOf(i) {
    if (made.has(i)) return made.get(i);
    const date = dates[i];
    const say = i ? forOtherDay : (x) => x;
    const alm = almanac(date);
    const factors = dayFactors({ date, bazi });
    const lucky = luckyItems({ date, bazi });
    // 吉時的「適合做什麼」、偏財的講法照這個人的年紀換（孩子不講偏財，回 null，卡就不放）
    const { hours, hourLines, windfall } = dayForLife({ hours: hourGuide(date, bazi), windfall: windfallDay(date, { bazi, natal, birth }), birth, date });
    // 主卡的「老師說今天」和推算過程的老師卡用同一份 dailyMaster：打開來看不會有兩種說法
    const master = bazi ? dailyMaster({ ...verdicts[i], factors }, { name, lucky, hours, birth, today: date }) : null;
    const story = master && todayStory({ factors, master, hours, windfall, lucky, name, noHour: !input.time });
    const data = {
      person, name, input, natal, birth, today, date, now: !i, say, alm, factors, hours, hourLines, lucky, profile, signIndex,
      verdict: verdicts[i], windfall: say(windfall), master: say(master), story: say(story), TITLE: say(TITLE),
    };
    made.set(i, data);
    return data;
  }

  return {
    cells: () => dates.map((d, i) => ({
      top: i ? weekday(d) : '今天',
      mid: i && d.d !== 1 ? String(d.d) : md(d),
      name: md(d),
      say: i ? `${md(d)}（${weekday(d)}）` : '今天',
      level: verdicts[i].level,
    })),
    card(i) {
      const d = dataOf(i);
      return verdictCard({
        title: i ? spanTitle(name, md(d.date)) : todayTitle(person, name),
        dateLine: d.say(dateLine(d.date, d.alm)),
        when: i ? '這天' : '今天',
        verdict: d.verdict,
        story: d.story,
        file: `fortune-${isoDate(d.date)}.png`,
      }, ctx);
    },
    fold(i) {
      const d = dataOf(i);
      const t = d.TITLE;
      return lazyFold({
        key: 'today',
        label: person ? '看推算過程' : '看今天的吉時與幸運小物',
        titles: [d.master && t.sides, d.master && t.master, t.hours, d.windfall && t.luck, t.lucky, t.maya, natal && t.transits, AI_ENDPOINT && d.now && signIndex !== null && t.ai].filter(Boolean),
        holds: ['today-hours', d.windfall && 'today-luck', 'today-lucky', 'today-maya', natal && 'my-transits'].filter(Boolean),
        build: () => import('./today-process.js').then((m) => m.processCards(d, ctx)),
      });
    },
  };
}
