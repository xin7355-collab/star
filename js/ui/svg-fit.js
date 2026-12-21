// 圖裡的字會跟著圖一起縮小：320 寬的手機上，300 寬的羅盤只畫成 232px，css 寫 12px 的字畫面上只剩 9.3px。
// 這裡把「畫面上的寬 ÷ 圖的座標寬」寫進 --k，css 的圖內字級寫 calc(var(--fs-min) / var(--k, 1))：
// 縮多少補多少，圖怎麼縮，畫面上都是那個字級。字變大後兩行會不會疊在一起，靠 dy 用 em 寫（跟著字一起放大）。

/** 圖第一次有寬度、之後寬度改變（轉橫向、摺疊打開）時，把縮放比例寫進 --k；回傳同一個 svg */
export function legible(svg) {
  if (typeof ResizeObserver !== 'function') return svg;
  // contentRect 不受彈出、轉動這些 transform 影響；收著的摺疊裡寬是 0，先不寫，打開時會再量
  new ResizeObserver(([entry]) => {
    const k = entry.contentRect.width / svg.viewBox.baseVal.width;
    if (k > 0) svg.style.setProperty('--k', k.toFixed(3));
  }).observe(svg);
  return svg;
}
