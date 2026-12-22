// 命盤 → 袁天罡稱骨：老師先講這副骨頭怎麼走、現在該做什麼，骨重怎麼來的、歌訣原文收進「看歌訣原文和骨重怎麼算」。
// V2 第 5 輪 5C：以前一打開是一首文言詩和「原文說…現代看法…」，三段只標「辛苦、平穩、順利」。
// 原本寫在 destiny.js 裡；那是第一次打開 App 就要下載的檔，稱骨用到才需要，搬出來。

import { h } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { asProcess } from '../ui/fold.js';
import { buildBazi, baziClock } from '../core/bazi.js';
import { solarToLunar } from '../core/calendar.js';
import { chengGu, chengGuByLunarYear, patternOf, bandOf, percentileOf, formatWeight } from '../core/chenggu.js';
import { chengguMaster } from '../core/chenggu-master.js';
import { CHENGGU_PLAIN } from '../core/reading-texts.js';
import { basisText } from '../core/sources.js';
import { youTo } from '../core/you-name.js';

const STAGE = { 苦: ['辛苦', 'lv-poor'], 平: ['平穩', 'lv-flat'], 順: ['順利', 'lv-high'] };
const STAGE_NAME = ['早年', '中年', '晚年'];

export async function drawChenggu(p, input, opts, { actions, warnCard }) {
  const clk = baziClock(input, { solarTime: opts.solarTime });
  if (!clk.ok) return warnCard(clk.error, true);
  const b = buildBazi(input, opts);
  const lunar = solarToLunar(clk.clock);
  const yearGz = b.pillars[0].gan + b.pillars[0].zhi;
  const r = chengGu({ yearGanZhi: yearGz, lunarMonth: lunar.month, lunarDay: lunar.day, hour: clk.clock.h });
  if (!r.ok) return warnCard(r.error);
  // 立春和農曆新年之間出生的人，照農曆年算會是另一個骨重：兩種都列（V2 G7）
  const byLunar = chengGuByLunarYear({ yearGanZhi: yearGz, lunar, hour: clk.clock.h });
  const pat = patternOf(r.total);
  const band = bandOf(r.total);
  const pct = percentileOf(r.total);
  const m = chengguMaster({ total: r.total, weight: r.text, poem: r.poem, birthYear: input.date.y, year: opts.today.y });
  // 骨重怎麼來：年、月、日、時各一段，長度照重量
  const parts = [['年', `${yearGz}年`, r.parts.year], ['月', `農曆${lunar.monthName}`, r.parts.month], ['日', lunar.dayName, r.parts.day], ['時', `${r.shichen}時`, r.parts.hour]];
  // 存紀錄、圖卡不經過畫面層，「你」要自己換成名字（.claude/rules/who-voice.md）
  const said = youTo(m.verdict, p.self ? '' : p.name);
  const stages = pat.stages.map((k, i) => `${STAGE_NAME[i]}${STAGE[k][0]}`);

  const teacher = masterCard({
    id: 'chenggu-master',
    // 早年、中年、晚年是歌訣的分法（在摺疊裡）；這裡直接寫幾歲。320 寬要一行放得下，折成兩行會把老師的話擠出第一屏
    sub: `現在：${m.now}`,
    // 幾兩重放在斷語前面的小標籤：以前是 30px 的大字加一行百分位，320 寬會把老師的話擠到第一屏外面
    badge: { text: `骨重 ${r.text}`, cls: 'alt' },
    verdict: m.verdict,
    points: m.points,
    closing: m.closing,
    basis: basisText(m.basis, opts),
    tail: actions(p, 'chenggu', '稱骨', `${r.text}：${said}`, { title: `${p.name}的稱骨`, big: r.text, bigLabel: pat.name, lines: [said, stages.join('・')] }),
  });

  const poem = h('section', { class: 'card', id: 'chenggu-poem' },
    cardHead(h, 'book', '歌訣原文', pat.name),
    h('blockquote', { class: 'poem', text: r.poem }),
    h('p', {}, h('b', { text: '白話：' }), h('span', { text: CHENGGU_PLAIN[r.total] })),
    h('h3', { text: `人生三段：${pat.name}` }),
    h('div', { class: 'cg-stages', role: 'img', 'aria-label': `歌訣說：${stages.join('、')}` },
      pat.stages.map((k, i) => h('div', { class: `cg-stage ${STAGE[k][1]}` }, h('small', { text: STAGE_NAME[i] }), h('b', { text: STAGE[k][0] })))),
    h('p', { text: pat.text }));

  const how = h('section', { class: 'card', id: 'chenggu-how' },
    cardHead(h, 'grid', '骨重怎麼算', '年、月、日、時四段加起來'),
    h('div', { class: 'cg-hero' },
      h('b', { class: 'cg-weight', text: r.text }),
      h('span', { class: 'badge', text: `骨重${band.name}` }),
      h('span', { class: 'muted note', text: pct <= 0 ? '幾乎是最輕的組合' : pct >= 99 ? '幾乎是最重的組合' : `所有年月日時的組合裡，比你輕的約占 ${pct}%` })),
    h('div', { class: 'cg-bar', role: 'img', 'aria-label': `骨重的組成：${parts.map(([k, , q]) => `${k} ${formatWeight(q)}`).join('、')}` },
      parts.map(([k, , q], i) => h('span', { class: `cg-seg s${i}`, style: { flexGrow: String(q) } }, h('b', { text: k }), h('small', { text: formatWeight(q) })))),
    h('p', { class: 'muted small', text: `${parts.map(([k, label, q]) => `${k}（${label}）${formatWeight(q)}`).join('、')}，合計 ${r.text}。` }),
    h('p', { text: `骨重${band.name}：${band.text}` }),
    byLunar ? h('div', { id: 'chenggu-two' },
      h('h3', { text: '這天的「年」有兩種算法' }),
      h('p', { text: `生日在立春和農曆新年中間：立春換年是${yearGz}年，骨重 ${r.text}，本 App 用這一種（和八字一樣）；農曆新年換年是${byLunar.yearGanZhi}年，骨重 ${byLunar.text}。別的網站或書給的不一樣，多半是這個原因。` }),
      h('details', { class: 'more' },
        h('summary', { text: `${byLunar.text}的歌訣怎麼說` }),
        h('blockquote', { class: 'poem', text: byLunar.poem }),
        h('p', {}, h('b', { text: '白話：' }), h('span', { text: CHENGGU_PLAIN[byLunar.total] })))) : null,
    h('p', { class: 'muted small', text: '稱骨把出生的年（干支）、農曆月、農曆日、時辰各配一個重量加起來（最輕 2 兩 1 錢、最重 7 兩 1 錢），再對照袁天罡稱骨歌。人生三段是依歌訣內容整理的；骨重只是民俗，輕不等於壞、重不等於好。' }));

  return [teacher, asProcess(poem), asProcess(how)];
}
