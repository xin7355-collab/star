// 同一段時間的答案（levels.js）：一家加減了哪幾條，寫成看得懂的字。交叉分析的整體列、運勢的「看推算過程」共用。

import { BODY_NAME } from './astro.js';
import { sayOf } from './levels.js';

const POINT_NAME = { ...BODY_NAME, ASC: '上升點', MC: '天頂' };
const ANGLE_NAME = { 0: '合相', 60: '六分相', 90: '四分相', 120: '三分相', 180: '對分相' };
// 一天的行運常常十幾條：順的、要小心的各寫份量最重的三條
const MAX = 3;

/**
 * 一條加減的名稱：干支寫屬什麼、是喜用還是忌神；行運寫哪顆星和本命盤哪個點、什麼角度；四化寫哪顆星；其他（沖日支、值太歲）照名稱
 * @param {string} W 稱呼（看家人時是名字）
 */
export function itemText(x, W = '你') {
  if (x.body) return `${BODY_NAME[x.body]}和${W}的本命${POINT_NAME[x.point]}成${ANGLE_NAME[x.angle]}`;
  if (x.wx) return `${x.k}屬${x.wx}（${x.v > 0 ? '喜用' : x.v < 0 ? '忌神' : '不好也不壞'}）`;
  return x.star ? `${x.k}（${x.star}）進命宮` : x.k;
}

/** 一家怎麼加減出來的：「順的有天干屬火（喜用）、地支屬火（喜用）；要小心的有值太歲、沖月支。加減後看要守。」 */
export function countText(side) {
  const part = (sign) => {
    const list = side.items.filter((x) => x.v * sign > 0).map((x) => itemText(x));
    return list.length > MAX ? `${list.slice(0, MAX).join('、')}等 ${list.length} 項` : list.join('、');
  };
  const [good, bad] = [part(1), part(-1)];
  if (!good && !bad) return '沒有明顯順或要小心的地方。';
  return `${[good && `順的有${good}`, bad && `要小心的有${bad}`].filter(Boolean).join('；')}。加減後${sayOf(side)}。`;
}
