// 時運各面向參考哪些行星、權重多少。fortune.js 算分數用；老師解盤（master-texts.js）用來找「是哪顆星讓這個面向強或弱」。
// 獨立成小檔：master-texts 也被今日頁用到，直接 import fortune.js 會把星曆函式庫一起拉進來。
export const WEIGHTS = {
  overall: { Sun: 1.0, Moon: 1.2, Mercury: 0.5, Venus: 0.5, Mars: 0.5, Jupiter: 0.9, Saturn: 0.8 },
  love: { Venus: 1.6, Moon: 1.0, Mars: 0.6 },
  career: { Sun: 1.0, Mercury: 0.6, Mars: 0.8, Jupiter: 1.0, Saturn: 1.2 },
  money: { Venus: 1.0, Moon: 0.4, Jupiter: 1.4, Saturn: 0.6 },
  health: { Sun: 0.8, Moon: 1.0, Mars: 1.2, Saturn: 0.5 },
};
