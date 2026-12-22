// 按了頁面中間的選單、按鈕，上面的卡跟著重畫、變長變短時，按的那一塊留在畫面上原來的位置。
// 瀏覽器自己補不好（2026-12-22 量到）：Safari 不補；Chrome 會補，但重畫時先把整塊清空、頁面瞬間變短，
// 捲動位置就被夾到別的地方——配對換「你們現在的關係」，Chrome 往回跳一千多 px，Safari 跑掉 108px。
//
// 補兩次：重畫完馬上補；畫出來之前再補一次，因為名詞白話的按鈕（標題會多換一行）、
// 看別人時「你」換成名字，都是重畫之後才換好的。

/**
 * @param {(() => (Element|null|undefined))[]} finds 找按的那一塊，照順序用第一個重畫前後都在的。
 *   傳函式不傳元素：重畫之後常常是新的元素
 * @param {() => void} change 會讓上面變高變矮的動作
 */
export function inPlace(finds, change) {
  // 沒畫在畫面上的（收在摺疊裡、分頁換走了）沒有位置，不能拿來當基準
  const tops = () => finds.map((find) => find()?.getClientRects()[0]?.top);
  const before = tops();
  const hold = () => {
    const now = tops();
    const i = before.findIndex((y, k) => y !== undefined && now[k] !== undefined);
    if (i >= 0 && now[i] !== before[i]) window.scrollBy(0, now[i] - before[i]);
  };
  change();
  hold();
  // 先排在監聽換字的後面（queueMicrotask），再排在它們的下一格後面
  queueMicrotask(() => requestAnimationFrame(hold));
}
