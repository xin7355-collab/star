// 看別人的盤時，把寫給自己看的「你」換成對方的名字（畫面層 ui/you-watch.js、行事曆提醒共用；為什麼見 .claude/rules/who-voice.md）。
// 不換：「你們」（兩個人以上）、「迷你」、「」『』裡引用的對話（「我想一下再回你」的你是聽話的人）。

/**
 * 怎麼叫這位：App 主人是「你」，別人叫名字；匿名寫「你」。
 * 未滿 6 歲例外：看畫面、收到圖卡的都是大人，App 主人就是小小孩（第一位填的是寶寶）也叫名字；匿名、名字還是預設的「我」叫「孩子」。
 * 2027-01-02 重現：匿名的圖卡寫「大人帶著你一起說謝謝」，第一位填寶寶的人看到「現在多陪你玩」。
 * @param {{name?:string, self?:boolean}|null} p
 * @param {string} life 被看的人的年紀段（age.js 的 lifeAt）
 */
export function callOf(p, life, anon = false) {
  const name = p && !anon ? p.name : '';
  if (name && !p.self) return name;
  if (life !== 'tot') return '你';
  return name && !/^(我|未命名)$/.test(name) ? name : '孩子';
}

export function youTo(text, who) {
  if (!who || who === '你' || typeof text !== 'string' || !text.includes('你')) return text;
  let out = '';
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '「' || c === '『') depth += 1;
    else if ((c === '」' || c === '』') && depth > 0) depth -= 1;
    out += c === '你' && !depth && text[i + 1] !== '們' && text[i - 1] !== '迷' ? who : c;
  }
  return out;
}
