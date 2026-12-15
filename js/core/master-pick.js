// 老師解盤的三行結論挑哪幾點（#231）。放在計算核心、不放畫面檔：
// 老師叮嚀組字時要知道哪幾點會出現在三行結論（看得到的話叮嚀不再講一次），核心不能反過來去讀畫面的程式；
// 畫面（ui/master.js）也用同一支，兩邊永遠挑一樣的點。2026-12-15 從 ui/master.js 搬過來。

/**
 * 三行結論挑哪幾點：產生器標 top 的優先（斷語講過的不重複、機械挑不到的要列）；不夠時依序補
 * 第 1 點、第一個要注意的、好的、不是好話的。提醒排在好的前面：不然只看三行會以為全是好話。照原本順序回傳。
 * @param {{tone?:string, claim:string, top?:boolean, inVerdict?:boolean}[]} points
 * @param {number} [max]
 */
export function pickTop(points, max = 3) {
  // inVerdict：斷語已經講了這一點（是哪一型、總評），三行結論不再列一次（2026-12-15：斷語講總評、三行結論講細節；
  // 以前生命靈數斷語就是第一行結論、考試斷語把三行接起來講）。完整解讀照樣列
  const pts = (points || []).filter((p) => p && p.claim && !p.inVerdict);
  if (pts.length <= max) return pts;
  const picked = new Set(pts.filter((p) => p.top).slice(0, max));
  const add = (p) => { if (p && picked.size < max) picked.add(p); };
  add(pts[0]);
  add(pts.find((p) => p.tone === 'bad' && !picked.has(p)));
  add(pts.find((p) => p.tone === 'good' && !picked.has(p)));
  add(pts.find((p) => p.tone !== 'good' && !picked.has(p)));
  pts.forEach((p) => add(p));
  return pts.filter((p) => picked.has(p));
}
