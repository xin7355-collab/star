// 看別人的盤時，把寫給自己看的「你」換成對方的名字（畫面層 ui/you-watch.js、行事曆提醒共用；為什麼見 .claude/rules/who-voice.md）。
// 不換：「你們」（兩個人以上）、「迷你」、「」『』裡引用的對話（「我想一下再回你」的你是聽話的人）。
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
