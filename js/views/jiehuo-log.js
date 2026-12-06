// 解惑的「起卦紀錄」：依期間、起卦方式、困擾類型篩選，點一筆就用現在的規則重開那一卦。
// 打開「起卦紀錄」才載入這支程式（連同 iching-log.js 的起卦程式），占卜分頁第一次打開不多下載。
// 刪除紀錄沿用「我的 → 查詢紀錄」，這裡不再做一份，免得兩個地方的刪除行為不一樣。

import { h, fill } from '../ui/dom.js';
import { DEFAULT_TZ } from '../core/tz.js';
import { TOPICS } from '../core/jiehuo.js';
import { METHODS, RANGES, logEntries, filterLog } from '../core/iching-log.js';

// 一次只畫 30 筆：最多 300 筆紀錄，舊手機一次畫太多會卡
const SHOWN = 30;
// 篩選條件留在記憶體：關掉再打開紀錄時不用重選，重新開 App 回到預設
const filters = { range: '30', method: 'all', topic: 'all' };

const pad = (n) => String(n).padStart(2, '0');
const twTime = new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TZ, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** 起卦的時間（有參數用起卦那一刻，舊紀錄只有存檔時間），都是台灣時間 */
function whenText(item) {
  if (item.params) {
    const w = item.params.when;
    return `${w.y}/${w.m}/${w.d} ${pad(w.h)}:${pad(w.mi)}`;
  }
  const t = twTime.formatToParts(new Date(item.entry.at));
  const get = (k) => t.find((x) => x.type === k).value;
  return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')}（存檔時間）`;
}

/**
 * @param {HTMLElement} box
 * @param {{history:object[], open:(item:object)=>void}} opts open：點了可以重開的紀錄
 */
export function paintLog(box, { history, open }) {
  const items = logEntries(history);
  // 旁白唸的名稱多加「篩選紀錄」：輸入卡也有「困擾的類型」「起卦方式」，同名的選單用旁白分不出是哪一個
  const select = (key, label, options, cls = '') => {
    const el = h('select', { 'aria-label': `${label}（篩選紀錄）`, onchange: (e) => { filters[key] = e.target.value; paintList(); } }, options.map(([value, text]) => h('option', { value, text })));
    el.value = filters[key];
    return h('div', { class: `field ${cls}`.trim() }, h('span', { class: 'field-label', text: label }), el);
  };
  const listBox = h('div', { 'aria-live': 'polite' });

  function paintList() {
    const list = filterLog(items, filters, Date.now());
    if (!list.length) {
      fill(listBox, h('p', { class: 'hint', text: items.length ? '這個條件下沒有紀錄，換個期間或類型看看。' : '還沒有起卦紀錄。起卦後按「存到紀錄」，就會出現在這裡。' }));
      return;
    }
    const method = (id) => (METHODS.find((m) => m.id === id) || { label: '' }).label;
    fill(
      listBox,
      h('p', { class: 'muted small', text: `共 ${list.length} 筆${list.length > SHOWN ? `，先列最近 ${SHOWN} 筆（縮小期間或類型可以看到更早的）` : ''}` }),
      h('ul', { class: 'log-list' }, list.slice(0, SHOWN).map((x) => {
        const meta = [whenText(x), method(x.method), x.oldRules ? '舊規則起的卦' : ''].filter(Boolean).join('・');
        if (!x.params) {
          return h('li', { class: 'log-old' },
            h('b', { text: x.entry.title || '（沒有標題）' }),
            h('small', { class: 'muted', text: meta }),
            h('p', { class: 'small', text: x.entry.summary }),
            h('small', { class: 'muted', text: '舊版只存了文字，不能重開。' }));
        }
        return h('li', {}, h('button', { type: 'button', class: 'log-item', onclick: () => open(x) },
          h('b', { text: x.entry.title }),
          h('small', { class: 'muted', text: meta }),
          x.q ? h('small', { text: `問：${x.q}` }) : null));
      })),
    );
  }

  fill(
    box,
    h('div', { class: 'log-filters' },
      select('range', '期間', RANGES.map((r) => [r.id, r.label])),
      select('method', '起卦方式', [['all', '全部'], ...METHODS.map((m) => [m.id, m.label])]),
      select('topic', '困擾的類型', [['all', '全部'], ...TOPICS.map((t) => [t.id, t.label])], 'log-topic')),
    listBox,
    h('p', { class: 'muted small', text: '點一筆會用現在的規則重算那一卦；要刪除紀錄，到「我的」的查詢紀錄。' }),
  );
  paintList();
}
