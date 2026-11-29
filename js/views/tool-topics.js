// 命盤 → 人生專題：財運（正財、偏財）、感情與婚姻、貴人與人際、置產與居家、考試與進修、健康保養。
// 使用者回饋：「有沒有針對偏財、正財來說明？財運以外有價值的也說明清楚，或者推薦我怎麼做」。
// 每個專題用同一張「老師解盤」卡：你是哪一型 → 依據 → 推薦做法 → 未來 10 年的時機；核心在 core/topics.js。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { load, save } from '../ui/storage.js';
import { loadProfile } from './profile.js';
import { illustration } from '../ui/illustration.js';

const FIT = (n) => (n >= 2 ? ['很適合', 'tone-good'] : n >= 1 ? ['適合', 'tone-good'] : n <= -2 ? ['不建議', 'tone-bad'] : n <= -1 ? ['不太建議', 'tone-bad'] : ['普通', 'tone-info']);

export async function drawTopics(p, input, opts, { ctx, onTool = null }) {
  const [prof, T, Z, MK, MT, SC] = await Promise.all([
    loadProfile(ctx, p, input, opts, { withName: false }), import('../core/topics.js'), import('../core/ziwei.js'), import('../core/maya-kin.js'), import('../core/maya-texts.js'), import('../ui/shishen-chart.js')]);
  const who = p.self ? '你' : p.name;
  // 瑪雅支持位：貴人專題用一句話（瑪雅的規則在 maya-master，這裡只拿結果）
  const kin = MK.mayaKin(input.date, opts.mayaCount);
  const analog = kin ? MK.kinInfo(kin.oracle.analog.kin) : null;
  const C = T.topicContext({
    bazi: prof.bazi, ziwei: prof.ziwei, natal: prof.natal, reading: prof.reading, quiz: p.quiz || null, gender: p.gender || '', today: opts.today,
    table: prof.ziwei ? Z.yearMutagenTable({ school: opts.ziweiSchool, yearDivide: opts.ziweiYear, sect: opts.sect }) : null,
    lifePath: prof.lifePathNumber, mayaAnalog: analog ? `「${analog.title}」（擅長${MT.SEAL_SELF[analog.seal.n].skill}）` : null,
  });
  let topic = load('destinyTopic', 'money');
  if (!T.TOPIC_LIST.some((t) => t.id === topic)) topic = 'money';
  const out = h('div', { class: 'topic-out' });
  const sel = h('select', { 'aria-label': '選擇專題', onchange: (e) => { topic = e.target.value; save('destinyTopic', topic); paint(); } },
    T.TOPIC_LIST.map((t) => h('option', { value: t.id, text: t.label })));
  sel.value = topic;

  const yearsBlock = (yp) => h('details', { class: 'more', id: `topic-years-${topic}` }, h('summary', { text: '未來 10 年逐年看' }),
    h('ul', { class: 'reasons' }, yp.all.map((y) => {
      const lv = y.score >= yp.goodAt ? ['比較好', 'tone-good'] : y.score <= yp.careAt ? ['要保守', 'tone-bad'] : ['平', 'tone-info'];
      return h('li', { class: lv[1] }, h('b', { text: `${y.year}　${lv[0]}` }), h('span', { class: 'small', text: y.why.length ? `：${y.why.join('、')}` : '：沒有特別的訊號' }));
    })),
    h('p', { class: 'muted small', text: '把八字流年（十神、喜忌、沖合）和紫微流年（流年命宮、四化進哪一宮）對到這個主題加減分；只是提醒，不是預言。' }));

  // 最適合、不建議的已經在「推薦做法」：這裡是 8 種全部比一比，收起來免得同樣的話在手機上講兩次
  const channelsBlock = (rows) => h('details', { class: 'more', id: 'topic-channels' }, h('summary', { text: `${rows.length} 種賺錢方式全部比一比` }),
    h('ol', { class: 'channel-list' }, rows.map((c) => {
      const [label, cls] = FIT(c.score);
      return h('li', { class: cls },
        h('div', { class: 'hour-head' }, h('b', { text: c.label }), h('span', { class: `badge ${cls === 'tone-good' ? 'good' : cls === 'tone-bad' ? 'danger' : 'alt'}`, text: label })),
        h('div', { class: 'small', text: c.reasons.map((r) => `${r.v > 0 ? '＋' : '－'}${r.text}`).join('；') || '命盤和測驗沒有特別的傾向' }),
        c.note ? h('div', { class: 'muted small', text: c.note }) : null);
    })));

  const moneyChart = () => {
    const svg = SC.shishenChart(prof.bazi);
    return svg ? h('details', { class: 'more', id: 'topic-ssc', open: true }, h('summary', { text: '看圖：財星是哪一類字' }), svg,
      h('p', { class: 'muted small', text: '財星就是圖右下「你剋的」那一格：裡面跟日主陰陽不同的字算正財、陰陽相同的算偏財，所以正財、偏財的份數加起來就是這一格的份數。' })) : null;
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
      sub: '好幾個系統一起看：一致才下結論，附推薦做法和時機',
      badge: { text: m.badge, cls: 'good' },
      // 斷語一句話；原因和做法逐點寫在重點裡（使用者回饋：原因不要藏在依據裡）
      verdict: m.verdict,
      points: m.points,
      why: m.why,
      remedies: m.remedies,
      remedyTitle: '推薦做法',
      boosts: m.boosts,
      boostTitle: '加分的做法',
      extra: [
        // 財運：正財、偏財都是「你剋的」那一類字——用十神關係圖看財在你八字裡有幾份、是喜用還是忌神
        topic === 'money' ? moneyChart() : null,
        m.channels ? channelsBlock(m.channels) : null,
        yearsBlock(m.years),
        m.notes.map((t) => h('p', { class: 'hint', text: t })),
      ],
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
