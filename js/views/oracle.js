// 「占卜」：解惑、塔羅、樂透選號、配對放在同一個分頁，上方分段切換。各面板沿用自己的模組，只負責切換與記住上次停在哪。

import { h, segmented, fill } from '../ui/dom.js';
import { load, save } from '../ui/storage.js';
import { reducedMotion, playEntering, settle } from '../ui/motion.js';
import { mountTarot } from './tarot.js';
import { mountMatch } from './match.js';
import { mountLotto } from './lotto.js';
import { mountJiehuo } from './jiehuo.js';
import { watchYou } from '../ui/you-watch.js';

const PANELS = [
  { value: 'jiehuo', label: '解惑' },
  { value: 'tarot', label: '塔羅' },
  { value: 'lotto', label: '樂透' },
  { value: 'match', label: '配對' },
];

export function mountOracle(root, ctx) {
  let panel = load('oraclePanel', 'jiehuo');
  if (!PANELS.some((p) => p.value === panel)) panel = 'jiehuo';
  const boxes = Object.fromEntries(PANELS.map((p) => [p.value, h('div', { class: 'subview', id: `oracle-${p.value}` })]));
  const segBox = h('div', { class: 'oracle-switch' });
  let lotto = null;
  const seen = new Set();

  function show(next) {
    panel = next;
    save('oraclePanel', panel);
    for (const [k, el] of Object.entries(boxes)) el.hidden = k !== panel;
    fill(segBox, segmented({ name: 'oracle-panel', label: '占卜項目', value: panel, options: PANELS, onChange: show }));
    // 樂透面板要用到命盤，等第一次打開才計算
    if (panel === 'lotto' && !lotto) {
      lotto = mountLotto(boxes.lotto, ctx);
      lotto.refresh();
    }
    if (!reducedMotion()) playEntering(boxes[panel]);
    // 切回看過的子面板：裡面的牌、彩球、卦象不要再從頭播一次（跟換分頁一樣，app.js 的 go）
    if (seen.has(panel)) settle(boxes[panel]);
    seen.add(panel);
  }

  // 樂透算的是頁首選的人（偏財走勢、號碼依據都是他的命盤）：看別人時「你」換成名字，和今日、時運一樣（第十三輪）。
  // 以前選到媽媽（虛構）還寫「這是你今天固定的幸運號碼」「依你的幸運五行」。解惑、塔羅、配對的「你」是拿手機的人，不換
  watchYou(boxes.lotto, () => {
    const p = ctx.getActive();
    return p && !p.self && p.name ? p.name : '你';
  });
  mountJiehuo(boxes.jiehuo, ctx);
  mountTarot(boxes.tarot, ctx);
  mountMatch(boxes.match, ctx);
  root.append(segBox, boxes.jiehuo, boxes.tarot, boxes.lotto, boxes.match);
  show(panel);
  return {
    open(opts) {
      if (opts && opts.panel && boxes[opts.panel]) show(opts.panel);
    },
  };
}
