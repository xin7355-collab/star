// 十神關係圖：依每個人的八字畫一張圖——中間是「你」（日主），四周是另外五類字，
// 箭頭標出誰生你、你生誰、你剋誰、誰剋你，每一類寫白話意思、你有幾份、對你是喜用還是忌神。
// 使用者回饋（2026-11-29）：「財星、喜用是什麼」看字還是不懂；這張圖直接回答「財星＝你剋的那一類＝錢」。
// shishenGraph 是純函式（不碰畫面，可在 Node 測試）；shishenChart 把它畫成 SVG（深色主題，顏色用 css/tokens.css 的 token）。

import { s, nextId } from './dom.js';
import { yongShen } from '../core/bazi.js';
import { dominantShishen } from '../core/reading.js';
import { roleOf } from '../core/master-texts.js';

const WX5 = ['木', '火', '土', '金', '水'];
const WX_CLASS = { 木: 'wood', 火: 'fire', 土: 'earth', 金: 'metal', 水: 'water' };

/** 五類十神：和日主的關係、白話意思（順序＝圖上的擺法：上、左、右、左下、右下） */
const ROLES = [
  { role: '印', rel: '生你', meaning: '貴人、學習' },
  { role: '比劫', rel: '跟你一樣', meaning: '朋友、同儕' },
  { role: '食傷', rel: '你生', meaning: '才華、表達' },
  { role: '官殺', rel: '剋你', meaning: '壓力、規矩' },
  { role: '財', rel: '你剋', meaning: '錢、資源' },
];
const TONE_WORD = { 喜: '喜用', 忌: '忌神', 平: '中性' };
/** 份量顯示：整數不寫小數點 */
const amt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * 十神關係圖的資料（不碰畫面）。
 * tone 和人生專題（topics.js）一樣：這一類的五行是喜用神（primary、secondary）→ 喜，在忌神裡 → 忌，其他 → 平。
 * amount 是 reading.js dominantShishen 的份量（天干 1、藏干 0.5，日主自己那一個字不算）。
 * @returns {{dm:{gan:string, wx:string, text:string, strength:string}, nodes:{role:string, rel:string, wx:string, meaning:string, amount:number, tone:'喜'|'忌'|'平'}[], summary:string}|null}
 */
export function shishenGraph(bazi) {
  if (!bazi || !bazi.ok) return null;
  const ys = yongShen(bazi);
  const dmWx = bazi.dayMaster.wx;
  const score = dominantShishen(bazi).score;
  const nodes = ROLES.map(({ role, rel, meaning }) => {
    const wx = WX5.find((w) => roleOf(dmWx, w) === role);
    const tone = !ys ? '平' : wx === ys.primary || wx === ys.secondary ? '喜' : ys.avoid.includes(wx) ? '忌' : '平';
    return { role, rel, wx, meaning, amount: score[role] || 0, tone };
  });
  const strength = ys ? ys.strength : '';
  const dm = { gan: bazi.dayMaster.gan, wx: dmWx, text: `${bazi.dayMaster.gan}${dmWx}`, strength };
  const part = (n) => `${n.rel === '跟你一樣' ? '跟你一樣' : n.rel}的${n.wx}是「${n.role}」（${n.meaning}）${amt(n.amount)} 份，${n.tone === '平' ? '對你不好也不壞' : `是${TONE_WORD[n.tone]}`}`;
  const summary = `十神關係圖：你的日主是${dm.text}${strength ? `（${strength}）` : ''}。${nodes.map(part).join('；')}。`;
  return { dm, nodes, summary };
}

// ── 畫圖：viewBox 348 寬。320 寬的手機上卡片內約 256px，縮放 0.74，字 16.5 → 約 12.1px（最小的字也有 12px）。
// 每一類的關係（生你的、你剋的…）寫在方框上方或下方，不寫在兩個方框中間：左右兩格之間太窄，字會蓋到框線和箭頭。
const W = 348;
const H = 458;
const NW = 96; // 方框寬、高（外圈五類；中間的你稍微高一點）
const NH = 100;
const POS = { 印: [174, 80], 比劫: [52, 212], 食傷: [296, 212], 官殺: [52, 344], 財: [296, 344] };
const DM = [174, 212];
const CAP = { 印: ['生你的', 'up'], 比劫: ['跟你一樣', 'up'], 食傷: ['你生的', 'up'], 官殺: ['剋你的', 'down'], 財: ['你剋的', 'down'] };
// 連線方向和樣式：生（實線金色）、剋（虛線）、同類（點線、沒有箭頭）
const LINKS = { 印: ['in', 'sheng'], 食傷: ['out', 'sheng'], 財: ['out', 'ke'], 官殺: ['in', 'ke'], 比劫: ['out', 'same'] };
const f = (n) => n.toFixed(1);

/** 兩個方框中心連線，截掉方框裡的部分（多留 4 的空隙），回傳線段兩端 */
function edge([x0, y0], [x1, y1], [w0, h0], [w1, h1]) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const cut = (w, h) => Math.min(Math.abs((w / 2 + 4) / (dx || 1e-9)), Math.abs((h / 2 + 4) / (dy || 1e-9)));
  const a = cut(w0, h0);
  const b = 1 - cut(w1, h1);
  return [x0 + dx * a, y0 + dy * a, x0 + dx * b, y0 + dy * b];
}

/**
 * @param bazi bazi.js buildBazi 的結果
 * @returns {SVGSVGElement|null}
 */
export function shishenChart(bazi, { size = 320 } = {}) {
  const g = shishenGraph(bazi);
  if (!g) return null;
  const ids = { sheng: nextId('ssc-sheng'), ke: nextId('ssc-ke') };
  const marker = (id, cls) => s('marker', { id, viewBox: '0 0 8 8', refX: 6.5, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, s('path', { d: 'M0 0 L8 4 L0 8Z', class: cls }));
  const dmBox = [NW, NH + 4];
  const links = g.nodes.map((n, i) => {
    const [dir, kind] = LINKS[n.role];
    const [x0, y0, x1, y1] = dir === 'in' ? edge(POS[n.role], DM, [NW, NH], dmBox) : edge(DM, POS[n.role], dmBox, [NW, NH]);
    return s('line', { x1: f(x0), y1: f(y0), x2: f(x1), y2: f(y1), class: `ssc-link ${kind}`, style: { '--i': String(i) }, 'marker-end': kind === 'same' ? null : `url(#${ids[kind]})` });
  });
  const nodes = g.nodes.map((n, i) => {
    const [x, y] = POS[n.role];
    const [cap, side] = CAP[n.role];
    return s('g', { class: `ssc-node t-${n.tone === '喜' ? 'xi' : n.tone === '忌' ? 'ji' : 'ping'}`, transform: `translate(${x} ${y})`, style: { '--i': String(i + 1) } },
      s('g', { class: 'ssc-pop' },
        s('text', { y: side === 'up' ? -NH / 2 - 10 : NH / 2 + 24, 'text-anchor': 'middle', class: 'ssc-cap', text: cap }),
        s('rect', { x: -NW / 2, y: -NH / 2, width: NW, height: NH, rx: 12, class: 'ssc-box' }),
        s('text', { y: -26, 'text-anchor': 'middle', class: 'ssc-role' }, `${n.role}・`, s('tspan', { class: `ssc-wx-${WX_CLASS[n.wx]}`, text: n.wx })),
        s('text', { y: -4, 'text-anchor': 'middle', class: 'ssc-meaning', text: n.meaning }),
        s('text', { y: 18, 'text-anchor': 'middle', class: 'ssc-amount', text: `有 ${amt(n.amount)} 份` }),
        s('text', { y: 40, 'text-anchor': 'middle', class: 'ssc-tone', text: TONE_WORD[n.tone] })));
  });
  const [cx, cy] = DM;
  const center = s('g', { class: 'ssc-node ssc-dm', transform: `translate(${cx} ${cy})`, style: { '--i': '0' } },
    s('g', { class: 'ssc-pop' },
      s('rect', { x: -NW / 2, y: -(NH + 4) / 2, width: NW, height: NH + 4, rx: 14, class: 'ssc-box' }),
      s('text', { y: -18, 'text-anchor': 'middle', class: 'ssc-you', text: '你（日主）' }),
      s('text', { y: 8, 'text-anchor': 'middle', class: 'ssc-role' }, `${g.dm.gan}`, s('tspan', { class: `ssc-wx-${WX_CLASS[g.dm.wx]}`, text: g.dm.wx })),
      g.dm.strength ? s('text', { y: 32, 'text-anchor': 'middle', class: 'ssc-meaning', text: g.dm.strength }) : null));
  return s('svg', { viewBox: `0 0 ${W} ${H}`, width: size, class: 'ssc', role: 'img', 'aria-label': g.summary },
    s('defs', {}, marker(ids.sheng, 'ssc-head sheng'), marker(ids.ke, 'ssc-head ke')),
    links,
    nodes,
    center,
    s('text', { x: W / 2, y: H - 8, 'text-anchor': 'middle', class: 'ssc-legend', text: '實線＝生（給力量）・虛線＝剋（管住）' }));
}
