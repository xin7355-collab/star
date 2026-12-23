// 朗讀用的文字：把畫面上的符號換成唸得順的說法（11/26（四）→11月26日星期四、13:00→13點、／→或），
// 再切成短句：iOS 的語音遇到很長的一段常唸到一半就停，一句一句排進佇列比較穩。純函式，可在 Node 測試。

/** 畫面文字 → 唸得順的文字 */
export function speakable(text) {
  return String(text)
    // 有寫年份的先換：不然「2026/2/4」會被拆成「2026月2日」
    .replace(/(\d{4})\/(\d{1,2})\/(\d{1,2})/g, '$1年$2月$3日')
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

/** 老師說那一段的朗讀字：「工作：…。要小心：…。」（小標也唸出來，聽的人才知道現在講到哪一段） */
export const storyText = (story) => [story.lead, ...story.paras.map((p) => `${p.k}：${p.text}`)].filter(Boolean).join('');

/**
 * 主卡的朗讀稿：畫面上看到什麼就唸什麼（標題、日期、等級和為什麼、老師說），不另外拼一份不一樣的稿。
 * @param {{title:string, dateLine:string, level:string, why:string, sure?:string, story:{lead:string, paras:{k:string,text:string}[]}}} d
 * @returns {string[]} 一句一句
 */
export function verdictScript({ title, dateLine, level, why, sure = '', story }) {
  return chunks(speakable(`${title}。${dateLine}。${level}：${why}${sure ? `，${sure}` : ''}。${storyText(story)}`));
}
