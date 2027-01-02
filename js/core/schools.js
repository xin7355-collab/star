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
  { value: 'normal', label: '過年換（預設）' },
  { value: 'exact', label: '立春換' },
];

/**
 * 紫微年分界：農曆正月初一換年（預設）或立春換年。只影響立春到春節之間出生的人，但整張盤都會變：年干支不同，
 * 四化、大限順逆、五行局一定換（1940–2030 掃 250 張 250 張都換），主星位置多半跟著換（234 張）。例：虛構 1985-02-10
 * 08:00 女，金四局、命宮空宮、大限逆行 → 水二局、命宮天相、順行。以前提示只說「四化跟著變」，切換前看不出會變這麼多（V2 B3）
 */
export const ZIWEI_YEARS = [
  { value: 'normal', label: '過年換（預設）' },
  { value: 'exact', label: '立春換' },
];

/** 23 點後出生算哪一天（八字的日柱、紫微的日子一起跟著）：1＝算隔天（預設）、2＝算當天。存的是數字，選項的值是字串 */
export const DAY_SECTS = [
  { value: '1', label: '算隔天（預設）' },
  { value: '2', label: '算當天' },
];

/** 出生時間要不要照出生地校正：真太陽時照經度和季節（均時差）調整，要有出生地才算得出來 */
export const SOLAR_TIMES = [
  { value: 'standard', label: '不校正（預設）' },
  { value: 'true', label: '照出生地校正' },
];

/** 多胞胎的紫微借宮：同一個時辰出生的人命盤一樣，傳統用借宮分開看；在「我的」填了第幾個出生才用得到 */
export const TWIN_METHODS = [
  { value: 'sibling', label: '弟妹借兄弟宮（預設）' },
  { value: 'travel', label: '老二借遷移宮' },
];

/**
 * 排盤設定的七項，順序就是畫面上的順序。每一項第一個選項就是預設（和 records.js 的 sanitizeSettings 同一組）。
 * ask 是白話問句（也是那一組選項的名字），short 用在「和預設不同的有…」；advanced 的兩項一般人用不到，收在「進階」。
 * 2027-01-02 使用者：「派別切換看不是很懂」。以前的標題是「23 點後出生（子時）的日柱」「紫微年分界」，選項是「23 點換日」
 * 「0 點換日」：看得懂的人才知道要不要選。改成問結果（算隔天、算當天）。
 * own：生肖是各家的習慣（不少人家裡就是照立春算），換了也不動任何一張命盤；「改回預設」不碰它，
 * 不然為了孩子屬什麼特地改的人，按一下又變回去。
 */
export const CHART_SETTINGS = [
  { key: 'animalYear', name: 'animal-year', ask: '生肖從哪天換', short: '生肖', options: ANIMAL_YEARS, own: true },
  { key: 'sect', name: 'sect', ask: '晚上 11 點後出生，算哪一天', short: '晚上 11 點後出生', options: DAY_SECTS, number: true },
  { key: 'solarTime', name: 'solar', ask: '出生時間要不要校正', short: '出生時間', options: SOLAR_TIMES },
  { key: 'ziweiYear', name: 'ziwei-year', ask: '紫微從哪天換年', short: '紫微換年', options: ZIWEI_YEARS },
  { key: 'mayaCount', name: 'maya-count', ask: '瑪雅曆用哪一種', short: '瑪雅曆', options: MAYA_COUNTS },
  { key: 'twinMethod', name: 'twin', ask: '多胞胎的紫微怎麼看', short: '多胞胎', options: TWIN_METHODS, advanced: true },
  { key: 'ziweiSchool', name: 'ziwei-school', ask: '紫微派別', short: '紫微派別', options: ZIWEI_SCHOOLS, advanced: true },
];

const itemOf = (key) => CHART_SETTINGS.find((it) => it.key === key);

/** 某一項的問句；別的畫面要請人去改設定時用這個，才不會寫成畫面上找不到的名字 */
export const settingAsk = (key) => itemOf(key).ask;

/** 某一項某個選項在畫面上的字（拿掉「（預設）」） */
export const optionName = (key, value) => itemOf(key).options.find((o) => o.value === String(value)).label.replace('（預設）', '');

/** 和預設不同的有哪幾項（照畫面順序） */
export const changedSettings = (settings) => CHART_SETTINGS.filter((it) => String(settings[it.key]) !== it.options[0].value);

/** 「生肖（立春換）、紫微換年（立春換）」：改過的項目和現在選的那一個 */
export const changedText = (settings, list = changedSettings(settings)) => list.map((it) => `${it.short}（${optionName(it.key, settings[it.key])}）`).join('、');

/** 「改回預設」會動到的：改過的、又不是生肖 */
export const resettable = (settings) => changedSettings(settings).filter((it) => !it.own);

/** 把這幾項改回預設要存的那一包 */
export const defaultsOf = (list) => Object.fromEntries(list.map((it) => [it.key, it.number ? Number(it.options[0].value) : it.options[0].value]));

/** 這幾項現在的值（改回預設之後按「復原」要存回去的那一包） */
export const valuesOf = (settings, list) => Object.fromEntries(list.map((it) => [it.key, settings[it.key]]));

/**
 * 紫微用的是哪一種排法（命盤卡、存紀錄標出來）：沒標的話，切過設定之後的盤和以前存的紀錄對不起來，也看不出為什麼（V2 B3）。
 * sect 和八字共用「子時換日」設定：1＝23 點換日、2＝0 點換日
 * @param {{school?:string, yearDivide?:string, sect?:number}} o
 */
export function ziweiMethod({ school = 'default', yearDivide = 'normal', sect = 1 } = {}) {
  return [school === 'zhongzhou' ? '中州派' : '通行版', yearDivide === 'exact' ? '立春換年' : '正月初一換年', sect === 2 ? '0 點換日' : '23 點換日'].join('・');
}
