// 今天的原因與幸運小物：老師說的話（today-master.js、today-story.js）要用的結構化原因——沖生肖、忌神日、十神、黃道黑道……
// 今天順不順、把握多高在 verdict.js（八字流日＋占星行運），這裡不另外打分數。
// 2026-12-22 以前這裡把太陽星座的分數打底，再加八字、生命靈數，合成 0～100 分：同一個星座的人底分都一樣，
// 60 人 × 122 天試算，和那個太陽星座分數的相關有 0.87，等於大半在看星座。分數、大吉小吉、各系統加減已拿掉。
// 幸運色／數字取八字的喜用五行（bazi.js 的 yongShen），方位取農民曆的喜神與財神。

import { Solar } from '../../vendor/lunar.js';
import { tw } from './zh.js';
import { personalDay } from './timing.js';
import { yongShen } from './bazi.js';
import { dayWarnings } from './warnings-base.js';

const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
// 刑、害、破比沖輕，只提醒、不算方向；一天只講一條（生肖的先講）
const MINOR = ['相刑', '自刑', '相害', '相破'];

// 色票顏色放在 css/tokens.css（--lucky-*），這裡只記變數名稱
export const LUCKY_COLORS = {
  木: { name: '綠色', css: 'var(--lucky-wood)' },
  火: { name: '紅色、紫色', css: 'var(--lucky-fire)' },
  土: { name: '黃色、咖啡色', css: 'var(--lucky-earth)' },
  金: { name: '白色、金色', css: 'var(--lucky-metal)' },
  水: { name: '藍色、黑色', css: 'var(--lucky-water)' },
};
const HETU = { 水: [1, 6], 火: [2, 7], 木: [3, 8], 金: [4, 9], 土: [5, 0] };

const lunarOf = ({ y, m, d }) => Solar.fromYmd(y, m, d).getLunar();

/**
 * 某一天對這個人的原因。沒有八字時只有農民曆那兩項（黃道黑道，大家都一樣）。
 * @param {{date:{y,m,d}, bazi?:object|null}} o
 * @returns {{ganzhi:string|null, shishen:string|null, clash:string[], harmony:string[], favor:string|null, avoid:string|null, primary:string|null,
 *   animal:string|null, zodiacIndex:number|null, minor:{pillar,type}|null, warnings:object[], black:boolean, tianShen:string}}
 *   favor／avoid：當天天干的五行是喜用還是忌神；black：農民曆黑道日；warnings：dayWarnings，等級也用這一份（不重算）
 */
export function dayFactors({ date, bazi = null }) {
  const lunar = lunarOf(date);
  const out = {
    ganzhi: null, shishen: null, clash: [], harmony: [], favor: null, avoid: null, primary: null, animal: null, zodiacIndex: null, minor: null, warnings: [],
    black: tw(lunar.getDayTianShenLuck()) !== '吉', tianShen: tw(lunar.getDayTianShen()),
  };
  if (!bazi || !bazi.ok) return out;
  const p = personalDay(date, bazi);
  const ys = yongShen(bazi);
  const wx = GAN_WX[p.ganzhi[0]];
  const warnings = dayWarnings(date, bazi, p);
  const minor = warnings.find((w) => MINOR.includes(w.trigger.type) && (w.pillar === '生肖' || w.pillar === '日柱'));
  return Object.assign(out, {
    ganzhi: p.ganzhi, shishen: p.shishen, clash: p.clash, harmony: p.harmony, animal: bazi.zodiac.name, zodiacIndex: bazi.zodiac.index, warnings,
    favor: ys && (wx === ys.primary || wx === ys.secondary) ? wx : null, avoid: ys && ys.avoid.includes(wx) ? wx : null, primary: ys ? ys.primary : null,
    minor: minor ? { pillar: minor.pillar, type: minor.trigger.type } : null,
  });
}

/** 幸運色、幸運數字、喜神與財神方位 */
export function luckyItems({ date, bazi = null }) {
  const lunar = lunarOf(date);
  const element = yongShen(bazi)?.primary ?? null;
  return {
    element,
    color: element ? LUCKY_COLORS[element] : null,
    numbers: element ? HETU[element] : null,
    xi: tw(lunar.getDayPositionXiDesc()),
    cai: tw(lunar.getDayPositionCaiDesc()),
    fu: tw(lunar.getDayPositionFuDesc()),
  };
}
