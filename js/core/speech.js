// 朗讀用的文字：把畫面上的符號換成唸得順的說法（11/26（四）→11月26日星期四、13:00→13點、／→或），
// 再切成短句：iOS 的語音遇到很長的一段常唸到一半就停，一句一句排進佇列比較穩。純函式，可在 Node 測試。

/** 畫面文字 → 唸得順的文字 */
export function speakable(text) {
  return String(text)
    .replace(/(\d{1,2})\/(\d{1,2})（([日一二三四五六])）/g, '$1月$2日星期$3')
    .replace(/(\d{1,2})\/(\d{1,2})/g, '$1月$2日')
    // 07:00 唸成「零七點」不自然：時間的十位數 0 先拿掉
    .replace(/(^|[^\d])0(\d):(\d{2})/g, '$1$2:$3')
    .replace(/(\d{1,2}):00/g, '$1點')
    .replace(/(\d{1,2}):(\d{2})/g, '$1點$2分')
    .replace(/[～~–]/g, '到')
    .replace(/／/g, '或')
    .replace(/[・•｜|]/g, '，')
    .replace(/[「」『』]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 切成短句：句號、問號、驚嘆號、分號後切；超過 maxLen 字的再從逗號切，還是太長就硬切 */
export function chunks(text, maxLen = 100) {
  const out = [];
  for (const sentence of String(text).split(/(?<=[。！？；!?;])/)) {
    let s = sentence.trim();
    if (!s) continue;
    while (s.length > maxLen) {
      const cut = s.lastIndexOf('，', maxLen);
      const at = cut > maxLen / 3 ? cut + 1 : maxLen;
      out.push(s.slice(0, at).trim());
      s = s.slice(at).trim();
    }
    if (s) out.push(s);
  }
  return out;
}

/**
 * 今天的重點朗讀稿：唸今日指數和「老師說今天」那一段（2026-12-13 起今日畫面只攤開這兩樣，
 * 吉時表、幸運小物、瑪雅印記收進推算過程；看到什麼就唸什麼，不另外拼一份不一樣的稿）。
 * @param {{title:string, dateLine:string, score:number, level:string, story:string}} d story：today-story.js 的 storyText
 * @returns {string[]} 一句一句
 */
export function todayScript(d) {
  const parts = [`${d.title}。今天是${d.dateLine}。`, `今日指數 ${d.score} 分，${d.level}。`, d.story || '', '祝你有美好的一天。'];
  return chunks(speakable(parts.join('')));
}
