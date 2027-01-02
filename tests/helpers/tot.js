// 學齡前（未滿 6 歲）的字檢查：tests/tot.test.js 和各頁的年紀測試共用。一處少列一個詞，另一處就可能放它過去。

/**
 * 學齡前用不上的事：上學（功課、考試、同學、老師）、管錢、感情、上班，以及叫孩子自己去做的事（自己去問、停十秒再回話）。
 * 2027-01-02 用虛構的小芽（10 個月大）重現：改之前 20 頁裡有 12 頁的結論在講這些。
 */
export const TOT_NO = /功課|作業|讀書|念書|考試|考卷|考運|會考|升學|成績|分數排名|同學|學校|班上|班級|幹部|上台|比賽|才藝|社團|營隊|補習|上課|下課|複習|預習|報名|檢定|題目|科目|書包|書桌|文具|學弟妹|學業|課業|零用錢|記帳|存錢|借錢|加薪|升遷|主管|客戶|老闆|上班|下班|熬夜|應酬|簽約|投資|創業|副業|求職|面試|伴侶|另一半|戀愛|告白|約會|結婚|桃花|問老師|和老師|跟老師|老師、長輩|老師或|、老師|師長|分組|上下學|腳踏車|網路上|手機上|滑手機|自己去問|停十秒|深呼吸/;

/** 對小小孩有危險、或要看月齡才能做的事（出處見 docs/DECISIONS.md「學齡前的安全說法」） */
export const TOT_UNSAFE = /被子|棉被|毯子|枕頭|抱枕|布偶|填充娃娃|多喝水|喝溫水|餵水|曬太陽|關上房門|把房門關|香氛|精油|蠟燭點|玩水|水邊|海邊|獨自/;

/**
 * 明講是六歲以後、長大以後的那一段整段放行（「上小學後：找好老師、參加比賽」「長大後：業務、創業」），同一句裡現在做的事照樣檢查。
 * 「長大後不建議或只能小額：短線操作（…）；創業（…）。」是一張清單，放行到句號
 */
const later = (t) => t.replace(/長大後不建議[^。]*|(?:上小學後|長大後|長大以後|將來)[^；。]*/g, '')
  // 逐年列在同一行的：「2027（5 歲）…（家人照應）；2036（14 歲）…（師長相助）」，滿 6 歲的那一段不看
  .replace(/\d{4}（(\d+) 歲）[^；。]*/g, (seg, age) => (Number(age) >= 6 ? '' : seg));
/** 這一段點名的年份全部滿 6 歲：講的是上學以後 */
export function schoolYears(text) {
  const ages = [...String(text).matchAll(/（(\d+)(?:–\d+)? 歲/g)].map((m) => Number(m[1]));
  return ages.length > 0 && ages.every((a) => a >= 6);
}

/** 這句話對學齡前的孩子有沒有問題：回傳撞到的詞，沒有就是 null */
export function totBad(text) {
  const t = later(String(text));
  const m = t.match(TOT_NO) || t.match(TOT_UNSAFE);
  return m ? m[0] : null;
}

/**
 * 老師卡上看得到的字，一點一組（結論、怎麼做、為什麼）：那一點點名的年份都滿 6 歲就整點不看；
 * 結論講的是將來（「長大後的財運：偏財有緣」「將來適合的工作方向」）時，為什麼講的也是將來，只查結論和現在怎麼做
 */
export function masterLines(m) {
  const points = (m.points || []).filter((p) => !schoolYears(p.claim)).flatMap((p) => [p.claim, p.so, p.sumSo, /^(?:長大後|將來)/.test(p.claim) ? '' : p.because]);
  const remedies = (m.remedies || []).flatMap((r) => [r.title, ...(r.steps || [])]);
  return [m.verdict, ...points, ...remedies, ...(m.boosts || []), m.closing].filter(Boolean);
}

/** 一張老師卡撞到的字：[詞, 整句] */
export const totMaster = (m) => masterLines(m).map((t) => [totBad(t), t]).filter(([w]) => w);

/** 從引號那一格讀到收尾的引號。樣板字的 ${…} 裡可以再包引號、再包樣板字 */
function quoteEnd(s, i) {
  let k = i + 1;
  while (k < s.length && s[k] !== s[i]) {
    if (s[k] === '\\') k += 2;
    else if (s[i] === '`' && s.startsWith('${', k)) k = valueEnd(s, k + 2, '}') + 1;
    else k += 1;
  }
  return k;
}
/** 從一個值的開頭讀到它結束的地方（碰到 stop；括號、引號裡的不算） */
function valueEnd(s, i, stop) {
  let depth = 0;
  let asks = 0; // 還沒配到冒號的問號：「a ? b ? c : d : e」，中間那一個冒號不是結尾
  for (let k = i; k < s.length; k += 1) {
    const c = s[k];
    if (c === '"' || c === "'" || c === '`') { k = quoteEnd(s, k); continue; }
    if (!depth && !asks && c === stop) return k;
    if ('([{'.includes(c)) depth += 1;
    else if (')]}'.includes(c)) { if (!depth) return k; depth -= 1; }
    else if (!depth && c === '?' && s[k + 1] === ' ') asks += 1;
    else if (!depth && c === ':' && asks) asks -= 1;
  }
  return s.length;
}
function quoted(s, i, end) {
  const out = [];
  for (let k = i; k < end; k += 1) if ('"\'`'.includes(s[k])) { const e = quoteEnd(s, k); out.push(s.slice(k + 1, e)); k = e; }
  return out;
}

/**
 * 原始碼裡所有學齡前的字：名字寫著 TOT、或 tot 開頭的常數和函式，「tot ? 學齡前 : 其他」的前一半，還有每一個「tot: …」。
 * 年紀表（withTot）讀得到表，這裡補的是不在表裡的那些。
 * src 是去掉註解的原始碼（註解裡的引號會讓它讀錯位置）。回傳 [在哪裡, 那一句]
 */
export function totQuotes(src) {
  const from = (re, stop, name) => [...src.matchAll(re)].map((m) => [name || m[1], m.index + m[0].length, stop]);
  return [
    ...from(/\bconst (\w*_TOT(?:_\w+)?|TOT_\w+|tot[A-Z]\w*) = /g, ';'),
    ...from(/\bfunction (tot[A-Z]\w*)\([^)]*\) \{/g, '}'),
    ...from(/(?:\btot|['"]tot['"]\)?)(?: && [^?;{}\n]{0,80})? \? /g, ':', '行內'),
    ...from(/\btot: /g, ',', 'tot:'),
  ].flatMap(([name, i, stop]) => quoted(src, i, valueEnd(src, i, stop)).map((t) => [name, t]));
}
