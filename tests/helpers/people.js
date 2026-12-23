// 虛構的人（單元測試共用；和 E2E、文案稽核同一批），還有「72 位虛構人物」：1950～2015 年每隔 331 天一位，男女各半、五種出生時間輪流。
// 真實的名單只在使用者手機裡，不能放進 repo。
import { buildBazi } from '../../js/core/bazi.js';
import { buildNatal } from '../../js/core/natal.js';
import { buildZiwei } from '../../js/core/ziwei.js';

export const TZ = 'Asia/Taipei';
const TAIPEI = { lat: 25.033, lon: 121.565, label: '臺北市' };
export const PEOPLE = {
  王小明: { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, gender: '男' },
  林小美: { date: { y: 1992, m: 3, d: 9 }, time: { h: 14, mi: 30 }, gender: '女' },
  阿傑: { date: { y: 1988, m: 3, d: 3 }, time: null, gender: '男' },
  小寶: { date: { y: 2020, m: 5, d: 5 }, time: { h: 10, mi: 0 }, gender: '男' },
  小安: { date: { y: 2011, m: 9, d: 9 }, time: { h: 8, mi: 0 }, gender: '女' },
  媽媽: { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, gender: '女' },
  阿嬤: { date: { y: 1945, m: 2, d: 2 }, time: { h: 7, mi: 0 }, gender: '女' },
};

/** 一個人在某一天看到的三張盤（和 App 的組法一樣）；沒有出生時間就沒有紫微 */
export function chartsOf(p, today) {
  const input = { date: p.date, time: p.time, tz: TZ, place: TAIPEI, fold: null };
  const ziwei = p.time ? buildZiwei(input, { gender: p.gender, at: today }) : null;
  return { input, natal: buildNatal(input), bazi: buildBazi(input, { gender: p.gender, today }), ziwei: ziwei && ziwei.ok ? ziwei : null };
}

const TIMES = [{ h: 6, mi: 20 }, { h: 14, mi: 0 }, { h: 10, mi: 0 }, { h: 19, mi: 45 }, { h: 2, mi: 30 }];
/** 第 k 位虛構人物（0～71） */
export function crowd(k) {
  const t = new Date(Date.UTC(1950, 0, 5 + k * 331));
  return { who: `第 ${k} 位`, date: { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: TIMES[k % 5], gender: k % 2 ? '男' : '女' };
}
