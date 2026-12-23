// 運勢的時間列和主卡，今天、這個月、今年共用：看哪一段都是同一個樣子——等級、為什麼、老師說，再加朗讀和圖卡。
// 上面那排 7 格讓人一眼看到接下來哪一天（月、年）順、哪一天要守，點了就看那一段。
// 顏色講方向（綠順、灰平、橘紅要守），線的長短講兩家說得一不一樣（滿格＝都這樣說），字也寫出來，不只靠顏色。

import { h, LEVEL_LV } from './dom.js';
import { storyBody } from './story.js';
import { canSpeak, primeVoices, speak, stopSpeaking, isSpeaking } from './speak.js';
import { whyOf, SURE_TEXT } from '../core/levels.js';
import { verdictScript } from '../core/speech.js';

/**
 * 7 格時間列
 * @param {{top:string, mid:string, level:string, say:string}[]} cells top：今天、三、這個月；mid：22、12/7起、36歲；say：念給讀螢幕軟體聽的完整名稱
 * @param {{at:number, label:string, onPick:(i:number)=>void}} o at：現在看第幾格；label：這一排是什麼
 */
export function spanStrip(cells, { at, label, onPick }) {
  return h('div', { class: 'span-strip', role: 'group', 'aria-label': label }, cells.map((c, i) => h('button', {
    type: 'button', class: LEVEL_LV[c.level], 'data-level': c.level, 'aria-pressed': String(i === at), 'aria-label': `${c.say}，${c.level}`, onclick: () => onPick(i),
  }, h('span', { text: c.top }), h('span', { class: 'mid', text: c.mid }), h('b', { text: c.level }))));
}

/** 還在算的時候先放同樣大小的格子，算好換上去才不會把下面的卡推來推去 */
export const stripSkeleton = (n = 7) => h('div', { class: 'span-strip', 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('span', { class: 'skeleton' })));

/** 等級和為什麼：「偏守　八字看要守，占星好壞參半・把握普通」。沒有明顯的方向就沒有把握可言，不寫 */
const headOf = (v) => h('div', { class: 'verdict' },
  h('b', { class: LEVEL_LV[v.level], text: v.level }),
  h('p', { class: 'muted fine' }, h('span', { text: whyOf(v) }), v.sure ? h('span', { text: `・${SURE_TEXT[v.sure]}` }) : null));

/** 朗讀：用手機內建語音唸主卡上看得到的字（標題、日期、等級、老師說） */
function speakButton(input, say, toast) {
  if (!canSpeak()) return null;
  primeVoices();
  const btn = h('button', { type: 'button', class: 'btn small ghost', 'aria-pressed': 'false', text: say });
  const reset = () => {
    btn.textContent = say;
    btn.setAttribute('aria-pressed', 'false');
  };
  btn.addEventListener('click', () => {
    if (isSpeaking()) return stopSpeaking();
    // 一定要在點擊當下直接呼叫（iOS 規定），不能先 await
    const r = speak(verdictScript(input), { onEnd: reset });
    if (!r.ok) return toast(r.error);
    btn.textContent = '停止朗讀';
    btn.setAttribute('aria-pressed', 'true');
    return null;
  });
  return btn;
}

/**
 * 主卡
 * @param {{title:string, dateLine:string, when:string, verdict:object, story:{lead:string, paras:object[], gap:string}, note?:string, file:string}} d
 *   title：「午安，小明」「今年的運勢」「媽媽的今年」；dateLine：這一段是哪天到哪天；when：今天、這天、這個月、2027 年（「老師說今天」「朗讀今天的重點」）；
 *   note：這一段要先知道的事（1 月到立春前，今年的運還沒開始）；file：圖卡檔名
 */
export function verdictCard({ title, dateLine, when, verdict, story, note = '', file }, ctx) {
  // 圖卡是傳給別人看的：時機（幾點、哪幾天）只有自己用得到，不放，字才不會擠到頁尾
  const lines = story.paras.filter((p) => p.k !== '時機').map((p) => `${p.k}：${p.text}`);
  return h('section', { class: 'card feature', id: 'today-hero' },
    h('h2', { text: title }),
    h('p', { class: 'muted fine', text: dateLine }),
    headOf(verdict),
    note ? h('p', { class: 'warn small', text: note }) : null,
    storyBody({ label: `老師說${when}`, ...story }),
    h('div', { class: 'actions' },
      speakButton({ title, dateLine, level: verdict.level, why: whyOf(verdict), sure: SURE_TEXT[verdict.sure] || '', story }, `朗讀${when}的重點`, ctx.toast),
      h('button', { type: 'button', class: 'btn small ghost', text: '存成圖卡', onclick: () => ctx.share({ title, subtitle: dateLine, big: verdict.level, bigLabel: SURE_TEXT[verdict.sure] || '', lines: [story.lead, ...lines] }, file) })));
}
