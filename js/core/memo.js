// 有上限的計算快取：同樣的輸入不再重算。
// 為什麼要：今日、時運、流年、交叉分析都要算同一段日子的行星速度、日月食、紫微命盤，以前每換一頁就從頭算一次，
// 換頁時畫面卡住 0.1～0.6 秒，動畫也跟著停住（2026-12-08 實測，CPU 降速 4 倍）。
// 只放「同樣輸入一定得到同樣結果」的計算；超過上限丟掉最久沒用的，不會無限長大吃光手機記憶體。
// 呼叫的人不能改拿到的結果（大家共用同一份）。

/**
 * @param {number} limit 最多記幾筆
 * @returns {{ get: (key: string, compute: () => any) => any, readonly size: number, clear: () => void }}
 */
export function memo(limit) {
  if (!(Number.isInteger(limit) && limit > 0)) throw new RangeError(`memo 的上限要是正整數（現在是 ${limit}）`);
  const map = new Map();
  return {
    get(key, compute) {
      if (map.has(key)) {
        const hit = map.get(key);
        // 移到最後面：Map 照放進去的順序排，最前面就是最久沒用的
        map.delete(key);
        map.set(key, hit);
        return hit;
      }
      // 算到一半丟出錯誤就不記：下次再算一次（例如資料不完整），不會把錯誤記住
      const value = compute();
      map.set(key, value);
      if (map.size > limit) map.delete(map.keys().next().value);
      return value;
    },
    get size() {
      return map.size;
    },
    clear() {
      map.clear();
    },
  };
}
