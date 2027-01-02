// 各系統可以切換的派別（命盤分頁的「排盤設定」用）。純資料、不 import 函式庫：
// 命盤分頁一打開就要畫設定，不能為了幾個選項把紫微（iztro 約 51KB）一起載進來。
// 計算在各自的模組：瑪雅曆 maya-kin.js（kinOf 的 count）、紫微 ziwei.js（buildZiwei 的 school、yearDivide、sect）。

/**
 * 瑪雅曆的兩種算法：13 月亮曆（José Argüelles 1987 年設計，台灣多數老師用；2/29 不算一天）、
 * 傳統馬雅曆（瓜地馬拉 K'iche' 族至今使用的 260 天日曆，每天都算；同一天的圖騰常和 13 月亮曆不同）
 */
export const MAYA_COUNTS = [
  { value: 'dreamspell', label: '13 月亮曆（預設）' },
  { value: 'traditional', label: '傳統馬雅曆' },
];

/**
 * 紫微派別（iztro 支援的排法）：中州派實測（126 張盤）主星、四化和通行版完全相同，只差劫殺、截路、截空、空亡、龍德、大耗、
 * 天傷、天使 8 顆雜曜；App 的解讀不看這 8 顆，切換後解讀一個字都不變（以前提示漏了截路、空亡，V2 B3）
 */
export const ZIWEI_SCHOOLS = [
  { value: 'default', label: '通行版（預設）' },
  { value: 'zhongzhou', label: '中州派' },
];

/**
 * 生肖從哪天換：一般人照過年（農曆正月初一，預設），八字和不少命理老師照立春；只有這兩天中間出生的人會不一樣。
 * 和紫微的換年分開選：紫微改成立春，整張盤都會變。以前生肖沒有自己的開關，想改生肖的人只找得到紫微那一個，
 * 改了以後生肖不動、紫微反而變了（-90）
 */
export const ANIMAL_YEARS = [
  { value: 'normal', label: '農曆正月初一（預設）' },
  { value: 'exact', label: '立春' },
];

/**
 * 紫微年分界：農曆正月初一換年（預設）或立春換年。只影響立春到春節之間出生的人，但整張盤都會變：年干支不同，
 * 四化、大限順逆、五行局一定換（1940–2030 掃 250 張 250 張都換），主星位置多半跟著換（234 張）。例：虛構 1985-02-10
 * 08:00 女，金四局、命宮空宮、大限逆行 → 水二局、命宮天相、順行。以前提示只說「四化跟著變」，切換前看不出會變這麼多（V2 B3）
 */
export const ZIWEI_YEARS = [
  { value: 'normal', label: '農曆正月初一（預設）' },
  { value: 'exact', label: '立春' },
];

/**
 * 紫微用的是哪一種排法（命盤卡、存紀錄標出來）：沒標的話，切過設定之後的盤和以前存的紀錄對不起來，也看不出為什麼（V2 B3）。
 * sect 和八字共用「子時換日」設定：1＝23 點換日、2＝0 點換日
 * @param {{school?:string, yearDivide?:string, sect?:number}} o
 */
export function ziweiMethod({ school = 'default', yearDivide = 'normal', sect = 1 } = {}) {
  return [school === 'zhongzhou' ? '中州派' : '通行版', yearDivide === 'exact' ? '立春換年' : '正月初一換年', sect === 2 ? '0 點換日' : '23 點換日'].join('・');
}
