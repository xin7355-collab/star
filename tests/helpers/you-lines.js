// 看別人時「把對方寫成你」的檢查（2026-12-16）：走過老師卡、工作計畫這類物件裡每一段字，
// 找出把被看的人寫成「你」的句子。
// 為什麼要整個物件走一遍：只挑幾個欄位檢查，新加的欄位（例如 lead、grown、closing）寫錯不會被抓到。
// 「」裡是引用的名稱（工作名、特質名、測驗選項），不算；
// 對看的人說的話（例如「老師幫你比」）由呼叫端用 viewer（加 g 的正規式）排除。

/** 物件裡所有的字，附路徑（重複引用的物件只走一次，避免循環） */
export function stringsOf(o, path = '', out = [], seen = new WeakSet()) {
  if (typeof o === 'string') out.push([path, o]);
  else if (o && typeof o === 'object' && !seen.has(o)) {
    seen.add(o);
    for (const [k, v] of Object.entries(o)) stringsOf(v, Array.isArray(o) ? `${path}[${k}]` : `${path}.${k}`, out, seen);
  }
  return out;
}

/** 去掉「」內的引用和對看的人說的話之後，還有「你」的字（[路徑, 原文]） */
export function youLines(o, viewer = null) {
  return stringsOf(o).filter(([, t]) => {
    const s = t.replace(/「[^」]*」/g, '');
    return (viewer ? s.replace(viewer, '') : s).includes('你');
  });
}
