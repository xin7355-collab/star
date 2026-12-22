// 命盤 → 人生專題：財運（正財、偏財）、感情與婚姻、貴人與人際、置產與居家、考試與進修、健康保養。
// 使用者回饋：「有沒有針對偏財、正財來說明？財運以外有價值的也說明清楚，或者推薦我怎麼做」。
// 每個專題用同一張「老師解盤」卡：你是哪一型 → 依據 → 推薦做法 → 未來 10 年的時機；核心在 core/topics.js。
// 年份都帶實歲（2026-12-12 使用者：「年份會發生的事情，都括弧幾歲」）。沒填出生時間：感情年份標「幾成的出生時間」也是
// （birth-variants.js 每個時辰各排一次）。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { load, save } from '../ui/storage.js';
import { loadProfile } from './profile.js';
import { illustration } from '../ui/illustration.js';
import { yearAge } from '../core/age.js';
import { sidesText } from '../core/sides.js';
import { basisText } from '../core/sources.js';
import { topicBasis } from '../core/master-basis.js';

const FIT = (n) => (n >= 2 ? ['很適合', 'tone-good'] : n >= 1 ? ['適合', 'tone-good'] : n <= -2 ? ['不建議', 'tone-bad'] : n <= -1 ? ['不太建議', 'tone-bad'] : ['普通', 'tone-info']);

export async function drawTopics(p, input, opts, { ctx, onTool = null }) {
  const noTime = !input.time || !!input.timeGuess;
  const [prof, T, Z, MK, MT, SC, BV] = await Promise.all([
    loadProfile(ctx, p, input, opts, { withName: false }), import('../core/topics.js'), import('../core/ziwei.js'), import('../core/maya-kin.js'), import('../core/maya-texts.js'), import('../ui/shishen-chart.js'),
    noTime ? import('../core/birth-variants.js') : null]);
  const who = p.self ? '你' : p.name;
  const ya = (y) => yearAge(y, input.date.y);
  // 瑪雅支持位：貴人專題用一句話（瑪雅的規則在 maya-master，這裡只拿結果）
  const kin = MK.mayaKin(input.date, opts.mayaCount);
  const analog = kin ? MK.kinInfo(kin.oracle.analog.kin) : null;
  const C = T.topicContext({
    bazi: prof.bazi, ziwei: prof.ziwei, natal: prof.natal, reading: prof.reading, quiz: p.quiz || null, gender: p.gender || '', today: opts.today,
    table: prof.ziwei ? Z.yearMutagenTable({ school: opts.ziweiSchool, yearDivide: opts.ziweiYear, sect: opts.sect }) : null,
    lifePath: prof.lifePathNumber, mayaAnalog: analog ? `「${analog.title}」（擅長${MT.SEAL_SELF[analog.seal.n].skill}）` : null,
  });
  // 感情年份在各時辰的比例：只排八字（沒有時辰就沒有紫微），和專題同一套規則（topics.js 的 loveYears）。
  // 比例要算專題同一組年份，不然對不起來：孩子從 18 歲起（topics.js 的 grownYears）；大人是 C.years，
  // 今年的流年快過完時從明年起（第三十七輪；以前大人不傳、自己從今年起算，12 月看最後一年的比例對不到）
  let love = null;
  let loveFailed = false;
  if (BV && prof.bazi && prof.bazi.ok) {
    try {
      const raw = { ...input, time: null };
      delete raw.timeGuess;
      const vs = BV.birthVariants(raw, { gender: p.gender || null, sect: opts.sect, today: opts.today, window: p.hourWindow || '' });
      const years = C.life === 'young' ? T.grownYears(prof.bazi.birthYear) : C.years;
      love = { ...BV.loveShares(vs, { gender: p.gender || '', today: opts.today, years }), window: vs.window };
    } catch (e) {
      loveFailed = true;
    }
  }
  const shareX = (y, kind) => (love ? love[kind].get(y) || 0 : 0);
  let topic = load('destinyTopic', 'money');
  if (!T.TOPIC_LIST.some((t) => t.id === topic)) topic = 'money';
  const out = h('div', { class: 'topic-out' });
  const sel = h('select', { 'aria-label': '選擇專題', onchange: (e) => { topic = e.target.value; save('destinyTopic', topic); paint(); } },
    T.TOPIC_LIST.map((t) => h('option', { value: t.id, text: t.label })));
  sel.value = topic;

  // 看孩子的財運、感情、置產：年份從 18 歲起（m.grown）；今年的流年快過完時從明年起（第三十七輪，健康照舊從今年起）。
  // 不是從今年起的，標題照實寫從哪一年起（1 月到立春前從明年排，那一年在月曆上是今年，寫「明年起」會錯）
  const yearsTitle = (yp, grown) => {
    const from = grown ? grown.from : yp.all[0].year;
    return from === C.thisYear ? '未來 10 年逐年看' : `${ya(from)}起 10 年逐年看`;
  };
  const yearsBlock = ({ years: yp, grown }) => h('details', { class: 'more', id: `topic-years-${topic}` }, h('summary', { text: yearsTitle(yp, grown) }),
    h('ul', { class: 'reasons' }, yp.all.map((y) => {
      const lv = y.score >= yp.goodAt ? ['旺', 'tone-good', 'good'] : y.score <= yp.careAt ? ['要守', 'tone-bad', 'care'] : ['平', 'tone-info', ''];
      const x = topic === 'love' && love && lv[2] ? shareX(y.year, lv[2]) : null;
      // 八字和紫微方向相反：等級是兩家加總，後面把兩家各怎麼看寫出來（V2 X4）
      const two = sidesText(y.sides);
      return h('li', { class: lv[1] }, h('b', { text: `${ya(y.year)}　${lv[0]}` }), two ? h('span', { class: 'two-sides', text: `（${two}）` }) : null, h('span', { class: 'note', text: y.why.length ? `：${y.why.join('、')}` : '：流年平穩' }),
        x !== null ? h('span', { class: 'muted small', text: x >= 0.995 ? '（每個時辰都是）' : `（${BV.shareWord(x)}的出生時間也是）` }) : null);
    })),
    h('p', { class: 'muted small', text: '依據：八字流年的十神、喜忌、沖合，紫微流年的命宮與四化。命理講趨勢，事情還是看人怎麼做。' }));

  // 沒填出生時間：感情旺、要守的年份各有幾成的出生時間一樣（攤在外面，不用打開逐年看）
  const loveShareBlock = (yp) => {
    if (topic !== 'love') return null;
    if (loveFailed) return h('p', { class: 'warn', text: '各時辰的比例這次沒算出來；年份照常看，重新整理再試一次。' });
    if (!love) return null;
    const pct = (x) => (x >= 0.995 ? '全部' : BV.shareWord(x));
    const line = (list, kind, label) => (list.length ? `${label}：${list.map((y) => `${ya(y.year)}${pct(shareX(y.year, kind))}`).join('、')}` : '');
    const rows = [line(yp.good, 'good', '感情運旺'), line(yp.care, 'care', '感情要多溝通')].filter(Boolean);
    return rows.length ? h('div', { class: 'say', id: 'topic-love-share' },
      h('p', { text: `${input.timeGuess ? '時辰是推測的' : '沒填出生時間'}，${love.window ? '記得的時段裡的' : '十二個'}時辰逐一排過，各有幾成的出生時間也是這樣——${rows.join('；')}。` }),
      h('p', { class: 'muted small', text: '每個時辰各排一次盤（交節氣那天，節氣前後分開排）；「九成」＝九成的出生時間排出來，那一年都是。' })) : null;
  };

  // 最適合、不建議的已經在「推薦做法」：這裡是 8 種全部比一比，收起來免得同樣的話在手機上講兩次。看孩子時是長大以後的事（不列彩券）
  const channelsBlock = (rows, grown) => h('details', { class: 'more', id: 'topic-channels' }, h('summary', { text: grown ? `長大後的 ${rows.length} 種賺錢方式比一比` : `${rows.length} 種賺錢方式全部比一比` }),
    h('ol', { class: 'channel-list' }, rows.map((c) => {
      const [label, cls] = FIT(c.score);
      return h('li', { class: cls },
        h('div', { class: 'hour-head' }, h('b', { text: c.label }), h('span', { class: `badge ${cls === 'tone-good' ? 'good' : cls === 'tone-bad' ? 'danger' : 'alt'}`, text: label })),
        h('div', { class: 'small', text: c.reasons.map((r) => `${r.v > 0 ? '＋' : '－'}${r.text}`).join('；') || '命盤和測驗沒有特別的傾向' }),
        c.note ? h('div', { class: 'muted small', text: c.note }) : null);
    })));

  const moneyChart = () => {
    const svg = SC.shishenChart(prof.bazi, { who });
    return svg ? h('details', { class: 'more', id: 'topic-ssc', open: true }, h('summary', { text: '看圖：財星是哪一類字' }), svg,
      h('p', { class: 'muted small', text: `財星就是圖右下「${SC.capOf('財', who)}」那一格：裡面跟日主陰陽不同的字算正財、陰陽相同的算偏財，所以正財、偏財的份數加起來就是這一格的份數。` })) : null;
  };

  // 專題選單旁邊的線條小圖（裝飾，讀螢幕軟體跳過）：換專題就換一張，舊的那張離開畫面時自己拆掉
  const illoSlot = h('div', { class: 'topic-illo' });

  function paint() {
    fill(illoSlot, illustration(topic));
    const m = T.buildTopic(topic, C, { name: who });
    const label = T.TOPIC_LIST.find((t) => t.id === topic).label;
    if (!m) {
      fill(out, h('section', { class: 'card' }, h('p', { class: 'warn', text: '這個人的八字排不出來（生日資料不完整）：到「我的」編輯後重新儲存。' })));
      return;
    }
    fill(out, masterCard({
      title: `${p.name}的${label}`,
      sub: '八字、紫微、占星合參：兩家以上同斷才下結論，附做法和時機',
      badge: { text: m.badge, cls: 'good' },
      // 看孩子：斷語上面先講為什麼年份從 18 歲起（財運、感情、置產是長大以後的事）
      lead: m.lead ? [h('p', { class: 'hint', id: 'topic-lead', text: m.lead })] : [],
      // 斷語一句話；原因和做法逐點寫在重點裡（使用者回饋：原因不要藏在依據裡）
      verdict: m.verdict,
      points: m.points,
      closing: m.closing,
      why: m.why,
      remedies: m.remedies,
      remedyTitle: '推薦做法',
      boosts: m.boosts,
      boostTitle: '加分的做法',
      extra: [
        // 財運：正財、偏財都是「日主剋的」那一類字——用十神關係圖看財在八字裡有幾份、是喜用還是忌神
        topic === 'money' ? moneyChart() : null,
        m.channels ? channelsBlock(m.channels, !!m.grown) : null,
        loveShareBlock(m.years),
        yearsBlock(m),
        m.notes.map((t) => h('p', { class: 'hint', text: t })),
      ],
      basis: basisText(topicBasis(m, {
        ziwei: prof.ziwei ? opts.ziweiSchool : null, maya: C.mayaAnalog ? opts.mayaCount : null, quiz: !!p.quiz,
        gan: [prof.bazi.pillars[2].gan, prof.bazi.pillars[0].gan], noHour: !input.time,
      }), opts),
      combos: m.combos,
      onGo: (view, o) => (view === 'destiny' && o && o.tool && onTool ? onTool(o.tool) : ctx.go(view, o)),
      id: 'topic-master',
    }));
  }

  const head = h('section', { class: 'card feature', id: 'topic-intro' },
    cardHead(h, 'sparkle', `${p.name}的人生專題`, '財運、感情、貴人、置產、考試、健康，一個一個講清楚'),
    h('div', { class: 'topic-pick' }, h('div', { class: 'field' }, h('span', { class: 'field-label', text: '想看哪一個專題' }), sel), illoSlot),
    prof.edgeNote ? h('p', { class: 'warn', text: prof.edgeNote }) : null,
    !prof.ziwei ? h('p', { class: 'muted small', text: '沒有出生時間或性別：紫微（財帛、夫妻、田宅、疾厄這些宮）沒有算進來，結論只看八字等系統。' }) : null,
    h('p', { class: 'muted small', text: '工作方向、職業和薪水在「工作與未來方向」，這裡不重複。' }));
  paint();
  return [head, out];
}
