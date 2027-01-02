// 命盤 → 血型：老師先講這個血型的人怎麼用優點、注意什麼、遇到難事怎麼辦（core/blood-master.js）；
// 工作、感情、各項原文和名單上的人收進「看工作、感情和名單上的人」。
// 血型性格是流行文化說法（見 core/blood.js），畫面上一律標明；下拉選單只是預覽，要存請到「我的」編輯。

import { h, fill } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { masterCard } from '../ui/master.js';
import { processFold } from '../ui/fold.js';
import { inPlace } from '../ui/in-place.js';
import { BLOOD_TYPES, bloodFor, bloodMatch } from '../core/blood.js';
import { bloodMaster } from '../core/blood-master.js';
import { notCouple } from '../core/couple.js';
import { basisText } from '../core/sources.js';
import { youTo } from '../core/you-name.js';
import { OLD_WORK, isKid, youngest } from '../core/age.js';

const chips = (list) => h('div', { class: 'chips' }, list.map((t) => h('span', { class: 'chip', text: t })));

// life：今年的年紀（tot／young／work／old，destiny.js 用 lifeAt 算）。孩子的工作是將來的事、感情是長大以後的事（和生命靈數工具同一套標法），
// 句子照年紀換（bloodFor：孩子的建議不寫「授權」，長輩的感情不寫「會主動追」）。
// 長輩的工作那一段標「擅長的領域」、補一句怎麼用，不列職業標籤（以前七十六歲的人底下一排「創業、軍警」；和綜合解讀長輩同一套，age.js 的 OLD_WORK）。
// lifeOf(名單上的人)：那個人今年的年紀；兩人裡有孩子時，相處那一句用孩子的講法（bloodMatch 的 life），朋友、同事也有自己的講法（kind），和配對頁同一句
export function drawBlood(p, { ctx, actions, life = 'work', lifeOf = () => 'work' }) {
  let type = p.bloodType || '';
  // 整個工具自己包一層：換血型只重畫這裡，外面的工具選單不動（摺疊也在裡面：還沒選血型時沒有東西可收）
  const root = h('div', { id: 'blood-tool' });
  const picker = () => {
    const sel = h('select', { 'aria-label': '血型', onchange: (e) => { type = e.target.value; inPlace([find], paint); find()?.focus({ preventScroll: true }); } },
      type ? null : h('option', { value: '', text: '選擇血型' }), BLOOD_TYPES.map((t) => h('option', { value: t, text: `${t} 型` })));
    sel.value = type;
    return sel;
  };
  const find = () => root.querySelector('select');

  function paint() {
    const m = bloodMaster(type, life);
    if (!m) {
      fill(root, h('section', { class: 'card' },
        cardHead(h, 'heart', `${p.name}的血型`, '流行文化說法，和其他系統一起看'),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: '血型' }), picker()),
        h('p', { class: 'muted', text: '選一個血型看看。在「我的」→ 編輯 →「進階」填了血型，綜合解讀、工作方向、解惑與配對也會一起參考。' })));
      return;
    }
    const b = bloodFor(type, life);
    const others = ctx.getPeople().filter((x) => x.id !== p.id && x.bloodType);
    // 換血型的選單和「存到紀錄」放同一排：平常看的是自己的血型，很少換，不必占一整列
    const act = actions(p, 'blood', `${type} 型`, `${type} 型：${youTo(m.verdict, ctx.callOf(p))}`);
    act.append(picker());
    fill(
      root,
      masterCard({
        id: 'blood-master',
        sub: '血型・流行文化說法',
        badge: { text: `${type} 型`, cls: 'alt' },
        verdict: m.verdict,
        points: m.points,
        closing: m.closing,
        basis: basisText(m.basis, ctx.getSettings()),
        notice: p.bloodType !== type ? h('p', { class: 'hint', text: `這是預覽。${p.name}在名單裡${p.bloodType ? `填的是 ${p.bloodType} 型` : '還沒填血型'}，到「我的」編輯才會存起來。` }) : null,
        tail: act,
      }),
      processFold([
        h('section', { class: 'card', id: 'blood-work' },
          cardHead(h, 'heart', '工作和感情', `${type} 型`),
          h('h3', { text: isKid(life) ? '將來的工作' : life === 'old' ? OLD_WORK.label : '工作' }),
          h('p', { text: b.work }),
          life === 'old' ? h('p', { text: OLD_WORK.so }) : chips(b.jobs),
          h('h3', { text: isKid(life) ? '長大後的感情' : '感情' }),
          h('p', { text: b.love })),
        h('section', { class: 'card', id: 'blood-says' },
          cardHead(h, 'book', '血型的說法', '流行的書怎麼寫這個血型'),
          h('ul', { class: 'reasons' }, h('li', { class: 'tone-info', text: `個性：${b.personality}` }), h('li', { class: 'tone-good', text: `優點：${b.strengths}` }), h('li', { class: 'tone-bad', text: `要注意：${b.watch}` })),
          h('h3', { text: '遇到困境時' }),
          h('p', { text: b.stress }),
          h('p', { text: `可以這樣做：${b.cope}` }),
          h('p', { class: 'summary gold', text: b.advice }),
          h('p', { class: 'hint', text: '血型性格源自日本，研究上沒有發現血型和個性有關；這裡只當作看自己的一個角度。綜合解讀時，只有和其他系統說法一致的特質才算共同點。' })),
        others.length ? h('section', { class: 'card', id: 'blood-others' },
          cardHead(h, 'twins', '和名單上的人', `${p.name}是 ${type} 型`),
          h('ul', { class: 'reasons' }, others.map((o) => h('li', { class: 'tone-info', text: `${ctx.nameOf(o)}（${o.bloodType} 型）：${bloodMatch(type, o.bloodType, youngest([life, lifeOf(o)]), notCouple(p, o)?.kind).text}` })))) : null,
      ], { key: 'blood', label: '看工作、感情和名單上的人', name: p.name }),
    );
  }
  paint();
  return root;
}
