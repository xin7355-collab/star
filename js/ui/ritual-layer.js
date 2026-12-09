// 全畫面儀式層（擲銅錢的龜殼、樂透搖獎機）共用的開和關。
// 打開：掛到 body 最後面；背後的頁面設 inert（不能點、Tab 也不會跑過去，讀螢幕軟體只讀這一層）、不能捲；Esc 關。
// 關掉：取消這一層所有還在跑的動畫、淡出後移除（.closing 的淡出動畫在各自的樣式表）、焦點回到該回去的按鈕。
// 為什麼共用：兩個儀式各寫一份時，少還原一個 inert，背後整頁就點不動（使用者只能重開 App）。

/**
 * @param {HTMLElement} overlay 整個儀式層
 * @param {{onEscape:()=>void}} o 按 Esc 時要做什麼（通常就是關掉）
 * @returns {{close:(focusTo?:HTMLElement|null)=>void}}
 */
export function openLayer(overlay, { onEscape }) {
  const inerted = [];
  const onKey = (e) => {
    if (e.key === 'Escape') onEscape();
  };
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  for (const el of document.body.children) {
    if (!el.inert) {
      el.inert = true;
      inerted.push(el);
    }
  }
  document.body.append(overlay);
  let open = true;
  return {
    close(focusTo = null) {
      if (!open) return;
      open = false;
      document.removeEventListener('keydown', onKey);
      overlay.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      inerted.forEach((el) => {
        el.inert = false;
      });
      document.body.style.overflow = '';
      overlay.classList.add('closing');
      setTimeout(() => overlay.remove(), 220);
      if (focusTo && focusTo.focus) focusTo.focus();
    },
  };
}
