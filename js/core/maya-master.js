// 瑪雅曆的「老師怎麼看」：個人盤（mayaSelfMaster）、瑪雅密碼（mayaCodeMaster）、合盤（mayaPairMaster）。
//
// 合盤：把兩個人的銀河印記（主要關係、圖騰的天賦和卡點、顏色、調性）和瑪雅密碼的同異，
// 組成一段指名道姓的解盤。使用者回饋「內容很普通，不知道在講什麼」：上一版只列規則和通用的句子，
// 這裡每一句都帶入兩個人的名字和圖騰，講清楚「誰的長處補誰的卡點」、卡住時誰可以做什麼。
// 文字由本 App 依 13 月亮曆的神諭規則和各圖騰的說明組成，參考就好。
//
// 口吻（2026-12-12 使用者：「要像真的算命老師…專業還有明確簡單」，規範在 docs/specs/teacher-voice.md）：
// 斷語直接講「你是磁性紅龍…」，不用「老師看你的銀河印記：」開場；不用「可能」這類猜測語。
// 三種解盤都不印西元年份（流年印記只寫「從 8/15 生日起這一年」），所以不需要出生年來括號歲數。

import { dayRelation, kinOf, kinInfo, validDate, pairSummary, kinWithLeapDays, compositeKin } from './maya-kin.js';
import { SEAL_TEXT, TONE_TEXT, COLOR_TEXT, PAIR_MAIN, PAIR_RELATION_TEXT, COLOR_PAIR_TEXT, PAIR_TOT, SEAL_SELF, SEAL_TOT, STAGE_TOT, TONE_HOW, CODE_KW, CODE_TOT } from './maya-texts.js';
import { MAYA_KEYWORD_TEXT } from './reading-texts.js';
import { natalSpan, pairSpan, yearSpan, withSpan, YEAR_RULE } from './span.js';

// 句子裡只取第一段（「；」前面），整句放進引號太長
const short = (t) => t.split('；')[0].replace(/。$/, '');
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
/** 容易卡在哪裡：學齡前的孩子寫鬧起來的樣子（tot 由畫面照生日標） */
const stuckOf = (x) => short((x.tot ? SEAL_TOT : SEAL_TEXT)[x.seal.n].shadow);
// 四個顏色在一件事裡擅長的那一段（紅開創、白精煉、藍轉化、黃成熟），分工時帶進兩個人的顏色
const COLOR_ROLE = { red: '擅長起頭', white: '擅長整理', blue: '擅長處理變動', yellow: '擅長收尾' };
// 一件事的四個階段（顏色家族最能發揮的那一段）
const STAGE = { red: '開頭', white: '整理', blue: '轉變', yellow: '收成' };
/** 合盤裡有學齡前的孩子：一起玩的時候各自負責哪一段 */
const PLAY_PART = { red: '開頭', white: '收玩具', blue: '換玩法', yellow: '收尾' };

// 瑪雅密碼五個位置各講什麼（解盤裡用的短說法）
const CODE_POS = { A: '前世 A（天生的習慣）', B: '今生 B（這輩子要練的課題）', C: '潛意識 C（心裡的動力）', D: '表象 D（別人眼中的樣子）', E: '小宇宙 E（內在的核心）' };

// 兩個人都順的日子：當天的圖騰落在兩個人五大神諭的哪個位置，分數越高越適合一起做事、談重要的話；挑戰位（卡卡的）不算
const DAY_SCORE = { return: 3, analog: 3, guide: 3, occult: 2, seal: 2, color: 1 };
const DAY_NAME = { return: '銀河生日', analog: '支持', guide: '引導', occult: '隱藏推動', seal: '同圖騰', color: '同色' };

/**
 * 接下來 days 天裡，兩個人都順的日子（最多 n 天，依日期排）。
 * @returns {{date:{y,m,d}, label:string, kin:number, title:string, a:string, b:string}[]}
 */
export function sharedMayaDays(kinA, kinB, from, { days = 60, n = 3, count = 'dreamspell' } = {}) {
  if (!validDate(from)) return [];
  const list = [];
  const t0 = Date.UTC(from.y, from.m - 1, from.d);
  for (let i = 0; i < days; i += 1) {
    const dt = new Date(t0 + i * 86400000);
    const date = { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
    const kin = kinOf(date, count);
    if (kin === null) continue;
    const ra = dayRelation(kin, kinA);
    const rb = dayRelation(kin, kinB);
    if (!DAY_SCORE[ra] || !DAY_SCORE[rb]) continue;
    list.push({ date, kin, ra, rb, score: DAY_SCORE[ra] + DAY_SCORE[rb], week: dt.getUTCDay() });
  }
  return list.sort((x, y) => y.score - x.score || (x.date.y - y.date.y) || (x.date.m - y.date.m) || (x.date.d - y.date.d)).slice(0, n)
    .sort((x, y) => (x.date.y - y.date.y) || (x.date.m - y.date.m) || (x.date.d - y.date.d))
    .map((x) => ({ date: x.date, label: `${x.date.m}/${x.date.d}（週${WEEK[x.week]}）`, kin: x.kin, title: kinInfo(x.kin).title, a: DAY_NAME[x.ra], b: DAY_NAME[x.rb] }));
}

/** 為什麼是這個位置：用兩個人的圖騰號碼講出算法（看得懂才信得過） */
function positionWhy(sum, a, b) {
  const sa = a.seal.n;
  const sb = b.seal.n;
  const nums = `${a.seal.name} ${sa}＋${b.seal.name} ${sb}`;
  const mean = (role) => PAIR_RELATION_TEXT[role];
  switch (sum.main) {
    case 'return': return '兩個人是同一個 KIN：圖騰和調性完全一樣。';
    case 'seal': return `兩個人是同一個圖騰（${a.seal.name}），差在調性（${a.tone.name}、${b.tone.name}）。`;
    case 'analog': return `圖騰號碼相加是 ${sa + sb}（${nums}${sa + sb === 39 ? '，減 20 就是 19' : ''}）：相加 19 是「支持」的組合。${mean('analog')}`;
    case 'antipode': return `圖騰號碼差 10（${a.seal.name} ${sa}、${b.seal.name} ${sb}）：差 10 是「挑戰」的組合。${mean('antipode')}`;
    case 'occult': return `圖騰號碼相加是 21（${nums}）：相加 21 是「隱藏推動」的組合。${mean('occult')}`;
    case 'guide': return `「引導」的圖騰和自己同顏色，由調性決定是哪一個（調性 1、6、11 的引導就是自己的圖騰）。${mean('guide')}`;
    case 'color': return `兩個圖騰同顏色（${COLOR_TEXT[a.seal.color].name}），是「引導」所在的家族，做事的出發點相近。`;
    default: {
      const type = { analogColor: '支持（紅白、藍黃）', antipodeColor: '挑戰（紅藍、白黃）', occultColor: '隱藏推動（紅黃、白藍）' }[sum.main];
      return `兩個人的圖騰都不在對方的五大神諭裡（大約六成的配對都是這樣），所以看顏色：五大神諭的三個位置，顏色固定成對，${COLOR_TEXT[a.seal.color].name}和${COLOR_TEXT[b.seal.color].name}是${type}那一組。`;
    }
  }
}

/** 斷語：一句話講兩個人是什麼關係（誰補誰、怎麼分工在下面的重點） */
function verdictOf(sum, a, b) {
  const A = a.name;
  const B = b.name;
  const nA = `${A}（${a.seal.name}）`;
  const nB = `${B}（${b.seal.name}）`;
  const cA = COLOR_TEXT[a.seal.color];
  switch (sum.main) {
    case 'return': return `${A}和${B}是同一個 KIN（${a.title}）：像照鏡子，最懂彼此，也最容易一起卡住。`;
    case 'seal': return `${A}和${B}是同一個圖騰（${a.seal.name}）：同一類型的人，差在做事的節奏。`;
    case 'analog': return `${nA}和${nB}互為「支持」：最合拍的搭檔，彼此的長處剛好補對方的卡點。`;
    case 'antipode': return `${nA}和${nB}互為「挑戰」：出發點相反，常覺得對方難懂，卻最能互相磨練。`;
    case 'occult': return `${nA}和${nB}互為「隱藏推動」：平常看不出多合，低潮和關鍵時刻最能推對方一把。`;
    case 'guide': {
      const tot = a.tot || b.tot;
      if (sum.otherInMine === 'guide' && sum.mineInOther === 'guide') return `${nA}和${nB}互為「引導」：${tot ? '一個示範、一個跟著做，學得最快' : '迷惘的時候，聽聽對方怎麼說'}。`;
      const [g, f] = sum.otherInMine === 'guide' ? [b, a] : [a, b];
      return `${g.name}（${g.seal.name}）是${f.name}（${f.seal.name}）的「引導」：${f.tot ? `${f.name}學新東西，跟著${g.name}最快` : g.tot ? `${f.name}拿不定主意時，陪著${g.name}就會想通` : `${f.name}迷惘時，最值得聽${g.name}的意見`}。`;
    }
    case 'color': return `${nA}和${nB}是同一個顏色家族（${cA.name}）：做事的出發點相近，合作順手。`;
    case 'analogColor': return `${nA}和${nB}的顏色是「支持色」：強項接得起來，一起做事剛好互補。`;
    case 'antipodeColor': return `${nA}和${nB}的顏色是「挑戰色」：看事情的出發點不同，意見不合時常是在互相補盲點。`;
    default: return `${nA}和${nB}的顏色是「推動色」：一個在前、一個在後，一件事從開始到完成剛好能接力。`; // occultColor
  }
}

/** 重點一：兩個人怎麼互動——誰的長處補誰的卡點（依主要關係換說法；做法用這種關係的第一條相處原則） */
function crossPoint(sum, a, b) {
  const A = a.name;
  const B = b.name;
  const sa = SEAL_TEXT[a.seal.n];
  const sb = SEAL_TEXT[b.seal.n];
  const [gA, gB, shA, shB] = [short(sa.gift), short(sb.gift), stuckOf(a), stuckOf(b)];
  const tot = a.tot || b.tot;
  const tip = tot ? PAIR_TOT[sum.main].tip : PAIR_MAIN[sum.main].tips[0];
  switch (sum.main) {
    case 'return':
      return { tone: 'info', claim: '天賦一樣，卡住的地方也一樣', because: `兩個人是同一個 KIN（${a.title}）：天賦都是「${gA}」，最容易卡在「${shA}」。`, so: tip };
    case 'seal':
      return { tone: 'info', claim: '同一類型的人，做法不一樣', because: `同一個圖騰（${a.seal.name}）：天賦都是「${gA}」，${tot ? '不順心的樣子也像' : '老毛病也都是'}「${shA}」；差在調性，${A}重${TONE_TEXT[a.tone.n].key}、${B}重${TONE_TEXT[b.tone.n].key}。`, so: tip };
    case 'analog':
      return { tone: 'good', claim: '互相補位：彼此的長處剛好補對方的卡點', because: `${B}（${b.seal.name}）容易卡在「${shB}」，${A}（${a.seal.name}）的「${gA}」剛好補得上；${A}卡在「${shA}」時，${B}的「${gB}」也補得上。`, so: tip };
    case 'antipode':
      return { tone: 'info', claim: '出發點相反，卻最能點醒對方', because: `${A}重「${sa.keys.join('、')}」、${B}重「${sb.keys.join('、')}」；最能點醒${A}「${shA}」的是${B}，最能逼${B}面對「${shB}」的是${A}。${tot ? '鬧' : '吵'}得起來，正是因為彼此在意。`, so: tip };
    case 'occult':
      return { tone: 'good', claim: '平常看不出多合，低潮時最能推一把', because: `${B}卡在「${shB}」時，${A}的「${gA}」能推一把；${A}卡在「${shA}」時，${B}的「${gB}」會在背後撐住。`, so: tip };
    case 'guide': {
      if (sum.otherInMine === 'guide' && sum.mineInOther === 'guide') {
        return { tone: 'good', claim: tot ? '新東西互相示範，學得最快' : '迷惘時，互相聽聽對方的', because: `${A}卡在「${shA}」時，${B}的「${gB}」能指方向；${B}卡在「${shB}」時，${A}的「${gA}」也能。`, so: tip };
      }
      const [g, f] = sum.otherInMine === 'guide' ? [b, a] : [a, b];
      const sg = SEAL_TEXT[g.seal.n];
      const sf = SEAL_TEXT[f.seal.n];
      const claim = f.tot ? `要教${f.name}新東西，讓${g.name}先示範` : g.tot ? `${f.name}心煩的時候，陪${g.name}玩一下` : `${f.name}迷惘時，最該聽${g.name}的意見`;
      return { tone: 'good', claim, because: `${f.name}容易卡在「${stuckOf(f)}」，${g.name}的「${short(sg.gift)}」常能替${f.name}指出方向；反過來，${f.name}的「${short(sf.gift)}」是${g.name}做事的好幫手。`, so: tip };
    }
    case 'color':
      return { tone: 'good', claim: '方向一致時進展很快', because: `${A}帶來「${gA}」，${B}帶來「${gB}」，出發點相近，很快就能說好怎麼做；要小心的是兩個人容易一起忽略同一個盲點。`, so: tip };
    case 'analogColor':
      return { tone: 'good', claim: '強項接得起來，一起做事互補', because: `${A}的「${gA}」接上${B}的「${gB}」：一個擅長的，正好是另一個需要的。`, so: tip };
    case 'antipodeColor':
      return { tone: 'info', claim: '觀點不同，剛好能補盲點', because: `意見不合時，常是${B}看到了${A}「${shA}」的盲點，${A}也看到了${B}「${shB}」的盲點——${tot ? '鬧完就沒事了' : '吵完記得收穫'}。`, so: tip };
    default: // occultColor
      return { tone: 'good', claim: '一前一後，一件事剛好能接力', because: `${A}的「${gA}」和${B}的「${gB}」，一個適合開頭、一個適合接手；對方卡住時，另一個剛好能接上。`, so: tip };
  }
}

/** 重點：顏色怎麼分工 */
function colorPoint(sum, a, b) {
  const A = a.name;
  const B = b.name;
  const cA = COLOR_TEXT[a.seal.color];
  const cB = COLOR_TEXT[b.seal.color];
  const same = a.seal.color === b.seal.color;
  return {
    tone: 'info',
    claim: same ? `同色家族：兩個人都${COLOR_ROLE[a.seal.color]}` : `分工：${A}${COLOR_ROLE[a.seal.color]}、${B}${COLOR_ROLE[b.seal.color]}`,
    because: `${same ? `兩個人都是${cA.name}（${cA.key}）——${cA.text}` : `${A}是${cA.name}（${cA.key}）——${cA.text}${B}是${cB.name}（${cB.key}）——${cB.text}`}${COLOR_PAIR_TEXT[sum.color]}`,
    // 天賦已經在「誰補誰」講過，這裡只講一件事裡各負責哪一段
    so: a.tot || b.tot
      ? (same ? `${A}和${B}擅長的是同一段：另一段大人帶著做。` : `玩在一起時，${A}負責${PLAY_PART[a.seal.color]}、${B}負責${PLAY_PART[b.seal.color]}。`)
      : same
      ? `${A}和${B}擅長的是同一段：另一段刻意分出去，或輪流負責不擅長的那一段。`
      : `一件事從頭到尾，${A}負責${STAGE[a.seal.color]}的階段，${B}負責${STAGE[b.seal.color]}的階段。`,
  };
}

/** 重點：調性（做事的節奏）怎麼搭——同調性、相加 14（隱藏推動的調性）、其他看兩個調性各自問的問題 */
function tonePoint(sum, a, b) {
  const tA = TONE_TEXT[a.tone.n];
  const tB = TONE_TEXT[b.tone.n];
  const tot = a.tot || b.tot;
  const ask = tot
    ? (sum.sameTone ? '作息排在一起，最省力。' : '一個快、一個慢的時候，照孩子的步調走。')
    : sum.sameTone
    ? `做決定前，兩個人一起問一次調性的問題：「${tA.q}」`
    : `做決定前，兩個問題各問一次：${a.name}的調性問「${tA.q}」，${b.name}的調性問「${tB.q}」。`;
  if (sum.sameTone) return { tone: 'good', claim: '步調一致，容易溝通', because: `兩個人的調性（瑪雅曆 1～13 的數字）都是 ${a.tone.n}「${tA.key}」，心裡都在問「${tA.q}」。`, so: ask };
  const base = `${a.name}是調性 ${a.tone.n}「${tA.key}」（${tA.q}），${b.name}是調性 ${b.tone.n}「${tB.key}」（${tB.q}）`;
  if (sum.toneSum14) return { tone: 'good', claim: '一前一後，步調剛好互補', because: `${base}：調性相加是 14，在 13 天一組的波符裡位置對稱。`, so: ask };
  return { tone: 'info', claim: '各有擅長的步驟，分工剛好', because: `${base}：一個重${tA.key}、一個重${tB.key}。`, so: ask };
}

/** 重點：瑪雅密碼（另一套算法）的同異；tot：兩個人裡有學齡前的孩子 */
function codePoint(code, tot) {
  if (!code || !code.total) return null;
  const same = code.lines.filter((l) => l.same).map((l) => CODE_POS[l.key]);
  const diff = code.lines.filter((l) => !l.same && !/不適用/.test(l.text)).map((l) => CODE_POS[l.key]);
  if (!same.length) return { tone: 'info', claim: '個性和課題差異大，正好互補', because: `瑪雅密碼（另一套算法）${code.total} 個位置都不一樣。`, so: tot ? '多花一點時間看孩子喜歡什麼，差異會變成互補。' : '多花一點時間懂對方，差異會變成互補。' };
  if (!diff.length) return { tone: 'info', claim: '像照鏡子，很懂彼此', because: `瑪雅密碼（另一套算法）${code.total} 個位置都一樣。`, so: tot ? '一起鬧起來時，換個人來陪。' : '一起卡住時，找第三個人給意見。' };
  return { tone: 'info', claim: `有 ${same.length} 個面向很像，其他${tot ? '不一樣' : '各有功課'}`, because: `瑪雅密碼（另一套算法）${code.total} 個位置裡，${same.join('、')}一樣；${diff.join('、')}不一樣。`, so: tot ? '像的地方順著來，不一樣的地方多一點耐心。' : '像的地方互相理解，不一樣的地方各自負責。' };
}

// 合盤的老師叮嚀：兩個人怎麼說話（docs/specs/teacher-voice.md 口吻範本的「配對講怎麼說話」），依主要關係換句子。
// 重點的第一點已經用了這種關係的第一條相處原則（crossPoint 的 so），這裡不再講同一句；
// 斷語和第一點的結論（「最合拍的搭檔」「常覺得對方難懂」「一前一後…接力」「迷惘時聽對方的」）也不重講，
// 不然三行結論上面、下面同一句看兩三遍（2026-12-13 量到）
const PAIR_CLOSING = {
  return: '兩個人最懂彼此，話更要說出口：別以為對方都知道。',
  seal: '做法不同不是誰對誰錯：先說「這樣也行」，再講自己的。',
  analog: '有好機會先開口找對方：兩個人一起做，拼一下就有。',
  antipode: '想法相反是正常的：先聽完再回，吵完把話說開。',
  occult: '平常各忙各的沒關係：對方低潮時陪他說說話，他會記得。',
  guide: '有事先找對方商量：聽完意見，最後自己拍板。',
  color: '想法常常一樣：意見一致時，多問一句「有沒有漏掉什麼」。',
  analogColor: '對方補上你做不到的，當面說聲謝謝：默契是講出來的。',
  antipodeColor: '觀點不同不是不合：講話放軟一點，對事不對人。',
  occultColor: '交棒前把話講清楚：做到哪、卡在哪，當面說一聲。',
};

function pairClosing(sum, a, b) {
  const tot = a.tot || b.tot;
  // 單向的引導：誰該聽誰的，指名道姓講（和斷語同一個方向）；斷語已經講「誰迷惘時聽誰的」，這裡講怎麼做
  if (sum.main === 'guide' && !(sum.otherInMine === 'guide' && sum.mineInOther === 'guide')) {
    const [g, f] = sum.otherInMine === 'guide' ? [b, a] : [a, b];
    if (!tot) return `${f.name}有事先找${g.name}商量：聽完意見，最後自己拍板。`;
  }
  return tot ? PAIR_TOT[sum.main].closing : PAIR_CLOSING[sum.main] || PAIR_CLOSING.occultColor;
}

/**
 * @param {{a:object, b:object, sum:object, code?:object|null, days?:object[]|null}} o
 *   a、b：kinInfo 再加上 name（看的人自己用「你」）、tot（未滿 6 歲：相處講大人怎麼帶，不叫孩子下決定）；sum：pairSummary(a.kin, b.kin)；code：瑪雅密碼的 explainCompare；days：sharedMayaDays；
 *   minor：其中一個未滿 18 歲，「搭配看」不放配對（couple.js 的 minorNote）；lovers：false 是家人、朋友、同事（notCouple），配對那頁沒有合婚，說明換一句
 * @returns 給 masterCard 用的 badge、head、verdict（一句話）、points（誰補誰、顏色分工、調性、瑪雅密碼）、
 *   why（細節：關係是怎麼算出來的）、remedies、boosts、days、combos
 */
export function mayaPairMaster({ a, b, sum, code = null, days = null, minor = false, lovers = true }) {
  const sa = SEAL_TEXT[a.seal.n];
  const sb = SEAL_TEXT[b.seal.n];
  const M = PAIR_MAIN[sum.main];
  const tot = a.tot || b.tot;
  // 誰補誰那一點就是斷語講的關係（「隱藏推動：平常看不出多合，低潮時最能推一把」），標 inVerdict：三行結論不再列，
  // 改列斷語沒講的分工、步調、密碼（2026-12-15：斷語和第一行同一句連看兩遍）。完整解讀照樣列
  const points = [{ ...crossPoint(sum, a, b), inVerdict: true }, colorPoint(sum, a, b), tonePoint(sum, a, b), codePoint(code, tot)].filter(Boolean);
  const why = [
    { tone: 'info', text: positionWhy(sum, a, b) },
    sum.sameWavespell ? { tone: 'good', text: `出生在同一個波符（${a.wavespell.seal.name}波符，13 天一組的主題）：人生大方向的主題相似。` } : null,
  ].filter(Boolean);
  // 卡住時怎麼辦：兩邊各一套（先認得對方卡住的樣子、用自己的長處陪、對方自己能做的），再加上這種關係其他的相處原則
  const helpWhen = (x, sx, y, sy) => ({
    title: `${x.name}卡住時，${y.name}可以這樣做`,
    steps: [
      `先認得${x.name}卡住的樣子：${sx.shadow}`,
      `${y.name}用自己的長處陪一段：${short(sy.gift)}；陪就好，不要替${x.name}做完。`,
      `${x.name}自己可以：${sx.tip}`,
    ],
  });
  // 有學齡前的孩子：只講孩子鬧起來時大人怎麼陪，不叫孩子去陪卡住的大人
  const soothe = (x) => ({ title: `${x.name}鬧起來的時候，大人可以這樣做`, steps: [`先認得${x.name}不順心的樣子：${SEAL_TOT[x.seal.n].shadow}`, `平常可以這樣陪：${SEAL_TOT[x.seal.n].practice}。`] });
  const remedies = tot ? [a, b].filter((x) => x.tot).map(soothe) : [
    helpWhen(b, sb, a, sa),
    helpWhen(a, sa, b, sb),
    // 第一條相處原則已經寫在重點裡，這裡列其他的
    M.tips.length > 1 ? { title: `相處原則（${M.label}）`, steps: M.tips.slice(1) } : null,
  ].filter(Boolean);
  return {
    badge: { text: M.label, cls: ['antipode', 'antipodeColor'].includes(sum.main) ? 'alt' : 'good' },
    head: M.head,
    verdict: verdictOf(sum, a, b),
    closing: pairClosing(sum, a, b),
    points: withSpan(points, pairSpan()),
    why,
    remedies,
    boosts: days && days.length ? [tot ? '一起出門、慶生，排在兩個人都順的日子。' : '重要的事、要談的話，排在兩個人都順的日子。'] : [],
    days: days || [],
    combos: [
      ...(minor ? [] : [{ label: '配對', why: lovers ? '星盤＋八字合婚：感情相處的細節、兩人都順的日子' : '兩張星盤合不合：哪裡合得來、哪裡要磨合', go: ['oracle', { panel: 'match' }] }]),
      { label: '家人關係', why: '家人之間誰幫誰、哪裡會摩擦、怎麼相處', go: ['destiny', { tool: 'family' }] },
      { label: '今天的運勢', why: '每天的瑪雅印記和你的關係', go: ['today', {}] },
    ],
  };
}


// 會被講成「不合」的關係：挑戰（圖騰差 10）和挑戰色（紅藍、白黃）
const HARD = ['antipode', 'antipodeColor'];

/**
 * 同一對人用不同算法算一次（使用者回饋：別人用瑪雅算說兩人不合，這裡沒有）：
 * 13 月亮曆、傳統馬雅曆（套用 13 月亮曆的神諭規則，是混合做法）、常見的算錯（把 2/29 也算進去）。
 * 另外附兩個 KIN 相加的「關係印記」（民間做法，查不到原始出處）。哪一種會落在挑戰，就是哪一種會被講成不合。
 * @param a、b：{ name, date }
 */
export function methodCompare(a, b) {
  const row = (key, label, note, ka, kb) => {
    if (ka === null || kb === null) return null;
    const s = pairSummary(ka, kb);
    return { key, label, note, a: kinInfo(ka), b: kinInfo(kb), main: s.main, mainLabel: PAIR_MAIN[s.main].label, hard: HARD.includes(s.main) };
  };
  const ds = row('dreamspell', '13 月亮曆', '台灣多數老師用的算法（本 App 預設）', kinOf(a.date), kinOf(b.date));
  const leap = row('leapday', '把 2 月 29 日也算進去', '常見的算錯：13 月亮曆不算 2/29，計算器沒扣掉就會差幾天', kinWithLeapDays(a.date), kinWithLeapDays(b.date));
  const rows = [
    ds,
    row('traditional', '傳統馬雅曆', "瓜地馬拉 K'iche' 族的日曆，同一天的圖騰常不同；關係用 13 月亮曆的神諭規則算（混合做法）", kinOf(a.date, 'traditional'), kinOf(b.date, 'traditional')),
    // 兩個人都和 13 月亮曆一樣（生日離 2013 年很近）就不列，免得看起來像兩種算法
    leap && ds && (leap.a.kin !== ds.a.kin || leap.b.kin !== ds.b.kin) ? leap : null,
  ].filter(Boolean);
  return { rows, composite: ds ? kinInfo(compositeKin(ds.a.kin, ds.b.kin)) : null };
}


const who = (name) => (name && name !== '你' ? name : '你');

// 流年印記落在你五大神諭的哪個位置（個人盤的「今年」那一點）：結論（短）、為什麼裡的位置說法、怎麼做
const YEAR_POINT = {
  return: { claim: '今年是你的銀河生日年', where: '就是你的主印記', so: '回到自己最拿手的事，替下一輪許個願。' },
  seal: { claim: '今年做拿手的事特別順', where: '和你同一個圖騰', so: '做最拿手的事，也提防自己的老毛病被放大。' },
  analog: { claim: '今年合作、找幫手特別順', where: '落在你的支持位', so: '別一個人扛：主動找幫手、和人合作。' },
  antipode: { claim: '今年阻力多，但最能成長', where: '落在你的挑戰位', so: '把它當練功的一年：卡住時先問「這件事在教我什麼」。' },
  occult: { claim: '今年有意想不到的助力', where: '落在你的隱藏推動位', so: '留意突然冒出的念頭和機會，先記下來再評估。' },
  guide: { claim: '今年做決定宜多聽直覺', where: '落在你的引導位', so: '重要的決定先問自己的直覺，方向就清楚了。' },
  color: { claim: '今年照自己的步調走', where: '和你同一個顏色', so: '照自己的節奏走，不必跟別人比快慢。' },
  none: { claim: '今年認識另一種能量', where: '和你的五大神諭沒有直接關係', so: '試試平常不做的事，當成認識另一種能量的一年。' },
};

/** 學齡前的今年（講給照顧的大人聽）；where 和好壞同上一張表 */
const YEAR_TOT = {
  return: { claim: '今年是你的銀河生日年', so: '生日那天陪孩子許個願，多玩最喜歡的。' },
  seal: { claim: '今年玩拿手的特別順', so: '喜歡什麼就多陪著玩什麼，累了先抱一抱。' },
  analog: { claim: '今年有人疼、有人幫', so: '多帶去見親友，找人一起帶。' },
  antipode: { claim: '今年會鬧一點，也長得最多', so: '卡住的時候先停一停，過一陣子再試。' },
  occult: { claim: '今年有意想不到的進步', so: '忽然喜歡上什麼，就順著多陪一點。' },
  guide: { claim: '今年照自己的感覺走最順', so: '想玩什麼、想跟誰玩，多讓孩子自己選。' },
  color: { claim: '今年照自己的步調走', so: '作息照舊就好，不必跟別的孩子比快慢。' },
  none: { claim: '今年認識不一樣的東西', so: '沒去過的地方，先帶去看一看。' },
};

// 流年印記落在這些位置的一年算順（和 YEAR_POINT 的 tone 同一個分法）
const GOOD_YEAR = ['return', 'seal', 'analog', 'occult', 'guide'];

/**
 * 個人盤的老師叮嚀：今年順就叫人把本錢用出來；落在挑戰位講怎麼撐過；沒有流年印記（或今年平平）講本錢和功課。
 * 用的是最拿手的事（主印記）、最大的功課（挑戰位）、最好的幫手（支持位），和重點裡的「怎麼做」不重複。
 */
function selfClosing(yearRel, { W, skill, lesson, helper, tot }) {
  // 學齡前：叮嚀講給照顧的大人聽
  if (tot) {
    if (yearRel === 'antipode') return `今年會多鬧幾次，是在長大：找擅長「${helper}」的人一起帶，大人也喘口氣。`;
    if (GOOD_YEAR.includes(yearRel)) return `今年順：「${skill}」是天生的，平常多陪著玩就會一直長。`;
    return `「${skill}」是天生的，多誇；「${lesson}」慢慢陪就好，不用急。`;
  }
  if (yearRel === 'antipode') return `今年阻力多，是在練「${lesson}」：卡住時找擅長「${helper}」的人幫，撐過就更完整。`;
  if (GOOD_YEAR.includes(yearRel)) return `今年順：多用「${skill}」這個本錢，想做的事拼一下就有。`;
  return `「${skill}」是${W}的本錢，多用；「${lesson}」是功課，慢慢練就好，不用急。`;
}

/**
 * 個人盤的老師解盤：一句話講你是誰；重點逐點講——最拿手的事和做事方式、誰幫你（支持位）、你缺什麼（挑戰位）、
 * 迷惘時往哪走（引導位）、壓力大時冒出什麼（隱藏推動）、今年（流年印記）。每一點都寫「為什麼」（哪個位置是什麼印記）和「怎麼做」。
 * 使用者回饋：以前斷語把各位置串成一段標籤（「最好的幫手是…（支持位），最大的功課是…（挑戰位）」），
 * 依據又把同一句講一次；現在原因直接寫在每一點底下，細節只放算法（波符、圖騰號碼）。
 * @param mine mayaKin 的結果；yearKin：yearKin 的結果（流年印記，沒有就不講今年）；
 *   life：今年的年紀段（age.js 的 lifeAt）。學齡前講照顧的大人怎麼帶，其他年紀共用一套
 */
export function mayaSelfMaster(mine, { name = '你', yearKin = null, life = 'work' } = {}) {
  const W = who(name);
  const tot = life === 'tot';
  const { seal, tone, oracle, wavespell: ws } = mine;
  const S = SEAL_SELF[seal.n];
  const ST = SEAL_TEXT[seal.n];
  const [g, an, ap, oc] = ['guide', 'analog', 'antipode', 'occult'].map((k) => {
    const info = kinInfo(oracle[k].kin);
    return { ...SEAL_SELF[oracle[k].seal], ...(tot && { practice: SEAL_TOT[oracle[k].seal].practice }), title: info.title, seal: info.seal };
  });
  const guideSelf = oracle.guide.seal === seal.n;
  const color = COLOR_TEXT[seal.color];
  // 不引用圖騰的天賦原文：有些圖騰的天賦句子和挑戰位的功課字面上打架（紅月「也能帶動改變」、挑戰位藍風暴是「推動改變」）
  const points = [
    {
      tone: 'good',
      claim: `最拿手的是「${S.skill}」`,
      because: `主印記（生日那天的圖騰）是${seal.name}，關鍵字「${ST.keys.join('、')}」；調性（做事的節奏，1～13）是 ${tone.n}「${tone.name}」，${tot ? '長大以後' : ''}做事習慣${TONE_HOW[tone.n]}。`,
      so: tot ? `${STAGE_TOT[seal.color]}（${color.name}家族${COLOR_ROLE[seal.color]}）。` : `一件事交到${W}手上，${STAGE[seal.color]}的階段最能發揮（${color.name}家族${COLOR_ROLE[seal.color]}）。`,
    },
    {
      tone: 'good',
      claim: `最好的幫手是擅長「${an.skill}」的人`,
      because: `支持位「${an.title}」（五大神諭裡最能補${W}的位置）：這種人的長處正好是${W}比較缺的，${tot ? '和他們在一起' : '和他們一起做事'}最輕鬆。`,
      so: tot ? `這樣的家人、玩伴多約來陪；在家裡也陪著做：${an.practice}。` : `${W}負責「${S.skill}」，另一半交給擅長的人；自己也練：${an.practice}。`,
    },
    {
      tone: 'bad',
      claim: tot ? `最要大人陪的是「${ap.skill}」` : `最大的功課是「${ap.skill}」`,
      because: `挑戰位「${ap.title}」（和${W}相反、最會拉扯${W}的位置）：這是${W}比較不擅長、最常卡住的地方，遇到這種人也容易覺得不舒服。`,
      so: tot ? `${ap.practice}；慢慢來，會一點就誇一點。` : `每週練一點：${ap.practice}；學會一點，${W}會更完整。`,
    },
    guideSelf
      ? {
        tone: 'good',
        claim: tot ? '拿不定主意時，照自己的感覺走' : '迷惘時相信自己就好',
        because: `引導位（迷惘時該往哪走的方向）就是${W}自己的圖騰：調性 1、6、11 的人，引導都是自己。`,
        so: tot ? '讓孩子自己挑一次，挑了什麼就陪著玩什麼。' : `做決定時先問自己：「我真正的直覺是什麼？」回到最拿手的「${S.skill}」就找得到方向。`,
      }
      : {
        tone: 'info',
        claim: tot ? `拿不定主意時，往「${g.skill}」的方向帶` : `迷惘時往「${g.skill}」的方向走`,
        because: `引導位「${g.title}」（迷惘時替${W}指方向的位置）和${W}同一個顏色家族，出發點相近，${W}最聽得進去。`,
        so: tot ? `不知道怎麼帶的時候就這樣做：${g.practice}。` : `做決定時問自己：「擅長${g.skill}的人會怎麼做？」`,
      },
    {
      tone: 'info',
      claim: tot ? `換新環境、鬧脾氣時，會冒出「${oc.skill}」的力量` : `壓力大時會冒出「${oc.skill}」的力量`,
      because: `隱藏推動「${oc.title}」（平常不太察覺、關鍵時刻才出現的力量）：${tot ? `${W}自己也不知道有這一面` : `低潮或要做大決定時，${W}身上會出現這一面`}。`,
      so: tot ? `平常陪著玩一點，到時候就用得出來：${oc.practice}。` : `卡關時把這一招拿出來用；平常也練：${oc.practice}。`,
    },
  ];
  let yearRel = null;
  if (yearKin) {
    yearRel = dayRelation(yearKin.kin, mine.kin);
    const Y = { ...(YEAR_POINT[yearRel] || YEAR_POINT.none), ...(tot && (YEAR_TOT[yearRel] || YEAR_TOT.none)) };
    const { from, to } = yearKin;
    points.push({
      ...yearSpan([], { label: `${from.y}/${from.m}/${from.d} 生日起的一年`, rule: YEAR_RULE.maya, start: from, end: to }),
      tone: yearRel === 'antipode' ? 'bad' : ['return', 'analog', 'guide', 'occult'].includes(yearRel) ? 'good' : 'info',
      claim: Y.claim.replace('你', W),
      because: `流年印記（從 ${yearKin.from.m}/${yearKin.from.d} 生日起這一年的主題印記）是「${yearKin.title}」，${Y.where.replace('你', W)}。`,
      so: Y.so,
    });
  }
  // 細節：怎麼看出來的（波符、五大神諭的圖騰號碼規則、顏色家族）
  const num = (x) => `${x.seal.name} ${x.seal.n}`;
  const why = [
    ws.seal.n === seal.n
      ? { tone: 'info', text: `出生在${ws.seal.name}波符的第一天（波符是 13 天一組的主題）：人生的主題就是自己的圖騰，很集中。` }
      : { tone: 'info', text: `出生在「${ws.seal.name}波符」的第 ${ws.day} 天（波符是 13 天一組的主題）：人生大方向是「${SEAL_SELF[ws.seal.n].skill}」，${W}用${tone.name}的方式參與。` },
    { tone: 'info', text: `五大神諭照圖騰號碼排（${seal.name}是第 ${seal.n} 號）：支持位相加 19 或 39（${num(an)}）、挑戰位差 10（${num(ap)}）、隱藏推動相加 21（${num(oc)}）；引導位和自己同顏色、由調性決定${guideSelf ? '（調性 1、6、11 就是自己）' : `（${num(g)}）`}。` },
    { tone: 'info', text: `${color.name}家族（${color.key}）：${color.text}` },
  ];
  // 標題放陰影的第一句，步驟只講其餘的：以前步驟把整句陰影再講一次（地球是「卡住時（太被動）」底下又寫「太被動，…」，
  // 12/15 文案稽核加了孩子的樣本才抓到的唸標題）。陰影只有一句的（鷹）只留做法；句尾的句號不進括號
  const cut = ST.shadow.search(/[，；]/);
  const shadowHead = (cut < 0 ? ST.shadow : ST.shadow.slice(0, cut)).replace(/。$/, '');
  const shadowRest = cut < 0 ? '' : ST.shadow.slice(cut + 1);
  const remedies = [tot ? {
    title: '不順心的時候',
    steps: [`先認得${W}鬧起來的樣子：${SEAL_TOT[seal.n].shadow}`, `平常可以這樣陪：${SEAL_TOT[seal.n].practice}。`],
  } : {
    title: `卡住時（${shadowHead}）`,
    steps: [shadowRest ? `先認得卡住的樣子：${shadowRest}` : null, ST.tip].filter(Boolean),
  }];
  return {
    badge: { text: `${mine.title}`, cls: 'good' },
    // 直接下斷語，帶出主印記的核心關鍵字（13 月亮曆每個圖騰的第一個關鍵字是它的「作用」）
    verdict: `${W}是「${mine.title}」，${S.role}；${seal.name}的核心是「${ST.keys[0]}」。`,
    closing: selfClosing(yearRel, { W, skill: S.skill, lesson: ap.skill, helper: an.skill, tot }),
    points: withSpan(points, natalSpan()),
    why,
    remedies,
    boosts: [`${tot ? '要帶出門、要慶生，挑支持日、引導日' : '重要的事挑支持日、引導日做'}；每天的印記落在哪個位置，看「運勢」的推算過程。`],
    yearRel,
    combos: [
      { label: '今天的運勢', why: '每天的瑪雅印記和你的關係', go: ['today', {}] },
      { label: '綜合解讀', why: '瑪雅和八字、星盤這些一起看，哪些說法一致', go: ['destiny', { tool: 'reading' }] },
    ],
  };
}

// 瑪雅密碼五個位置的短名稱（解盤句子裡用）
const CODE_NAME = { A: '前世 A', B: '今生 B', C: '潛意識 C', D: '表象 D', E: '小宇宙 E' };

/**
 * 瑪雅密碼 A～E 的老師解盤：同一個關鍵字放在不同位置要講不同的話（CODE_KW）。
 * 斷語一句話（主題、外表和內心）；重點逐點講——主題（重複出現的關鍵字）、外表和內心一不一樣（表象 D、小宇宙 E）、
 * 天生的習慣和這輩子的課題（前世 A、今生 B）、心裡真正想要的（潛意識 C）；細節只列五個位置的數字。
 * @param maya computeMaya 的結果；life：今年的年紀段，學齡前把「怎麼做」換成大人怎麼陪（CODE_TOT）
 */
export function mayaCodeMaster(maya, { name = '你', life = 'work' } = {}) {
  const W = who(name);
  const tot = life === 'tot';
  const kwOf = (word) => ({ ...CODE_KW[word], ...(tot && CODE_TOT[word]) });
  const it = Object.fromEntries(maya.items.map((x) => [x.key, x]));
  const K = (k) => (it[k] && it[k].keyword ? kwOf(it[k].keyword) : null);
  const kw = (k) => it[k] && it[k].keyword;
  // 主題：出現兩次以上的關鍵字（只有 D、E 兩個一樣時，「外表和內心一致」那一點已經講了，不另外當主題）
  const seen = new Map();
  for (const x of maya.items) if (x.keyword) seen.set(x.keyword, [...(seen.get(x.keyword) || []), x.key]);
  const top = [...seen].filter(([, keys]) => keys.length >= 2).sort((a, b) => b[1].length - a[1].length)[0] || null;
  const theme = top && !(top[1].length === 2 && top[1].includes('D') && top[1].includes('E')) ? { word: top[0], keys: top[1] } : null;
  const first = (t) => t.split('，')[0];
  const points = [];
  // 斷語講主題和外表內心（總評），三行結論講細節（卡關時怎麼做、心裡想要的）：斷語講過的兩點標 inVerdict（2026-12-15）
  if (theme) {
    points.push({
      tone: 'good',
      inVerdict: true,
      claim: `${W}的主題是「${theme.word}」`,
      because: `「${theme.word}」在${theme.keys.map((k) => CODE_NAME[k]).join('、')} 都出現：瑪雅密碼用生日算出 A～E 五個位置，各代表人生的一面，同一個關鍵字出現兩次以上，就是最常被考驗、也最能發揮的地方。`,
      so: tot ? `${W}天生${kwOf(theme.word).gift}：平常順著這一面陪著玩就對了。` : `把「${theme.word}」當成${W}的招牌——${CODE_KW[theme.word].gift}的那一面，用在工作和關係上最能發揮。`,
    });
  }
  const de = K('D') && K('E');
  if (de) {
    points.push(kw('D') === kw('E')
      ? { tone: 'good', inVerdict: true, claim: '外表和內心一致', because: `表象 D（別人第一眼看到的${W}）和小宇宙 E（內在的核心）都是「${kw('D')}」：看起來${K('D').look}，熟了以後也是這樣。`, so: tot ? '喜歡什麼、怕什麼，臉上都看得出來：照著孩子的反應帶就好。' : `第一印象就是真實的${W}：不必刻意經營形象，做自己最有說服力。` }
      : { tone: 'info', inVerdict: true, claim: '外表和內心不一樣', because: `表象 D（別人第一眼看到的${W}）是「${kw('D')}」，看起來${K('D').look}；小宇宙 E（內在的核心）是「${kw('E')}」，內心其實${K('E').core}。`, so: tot ? '臉上和心裡不一樣的時候，先抱一抱，再慢慢問。' : `對親近的人，主動說出心裡「${first(K('E').core)}」的那一面；剛認識的人誤會${W}，不用急著解釋。` });
  }
  const ab = K('A') && K('B');
  if (ab) {
    points.push(kw('A') === kw('B')
      ? { tone: 'good', claim: '天生擅長的，也是這輩子要練的', because: `前世 A（天生的習慣）和今生 B（這輩子的課題）都是「${kw('A')}」：${W}天生${K('A').gift}，${tot ? '大人順著帶就好' : '把它用到極致就是功課'}。`, so: K('A').practice }
      : { tone: 'info', claim: tot ? `鬧脾氣時換個方法：「${K('B').verb}」` : `卡關時換個方法：「${K('B').verb}」`, because: `前世 A（天生的習慣）是「${kw('A')}」，${W}天生${K('A').gift}；今生 B（這輩子要練的）是「${kw('B')}」，要練的是${K('B').lesson}。`, so: tot ? `平常都是「${K('A').verb}」，這時候陪孩子「${K('B').verb}」就過得去。` : `「${K('A').verb}」是${W}的老習慣，不一定是這次最好的做法；改成「${K('B').verb}」看看。` });
  }
  if (K('C')) {
    points.push({ tone: 'info', claim: `心裡真正想要的是${K('C').drive}`, because: `潛意識 C（心裡的動力，常常連自己都沒發現）是「${kw('C')}」：${MAYA_KEYWORD_TEXT[kw('C')]}`, so: tot ? `平常多給一點：${K('C').practice}` : `做決定時問自己：「這件事能不能讓我更接近『${K('C').drive}』？」` });
  }
  // 斷語直接講人（不用「老師看你的瑪雅密碼：」開場）：有主題先講主題，再講外表和內心
  const deText = de ? (kw('D') === kw('E') ? `裡外都是${first(K('D').look)}的人` : `外表看起來${first(K('D').look)}，內心其實${first(K('E').core)}`) : null;
  const headParts = [
    theme ? `${W}的瑪雅密碼主題是「${theme.word}」（${MAYA_KEYWORD_TEXT[theme.word].replace(/。$/, '')}）` : null,
    deText && (theme ? deText : `${W}${deText}`),
  ].filter(Boolean);
  const verdict = `${headParts.join('；')}。`;
  // 細節：五個位置的數字和關鍵字（例外年份的 A、B 不適用）
  const notApplicable = maya.items.filter((x) => !x.keyword).map((x) => CODE_NAME[x.key]);
  const why = [
    { tone: 'info', text: `五個位置的數字（用生日算出）：${maya.items.map((x) => `${CODE_NAME[x.key]} ${x.keyword ? `${x.value}「${x.keyword}」` : '不適用'}`).join('、')}。` },
    notApplicable.length ? { tone: 'info', text: `${notApplicable.join('、')} 不適用：1910–1921、2010–2021 年出生的人，這兩個位置的規則不同，所以不算。` } : null,
    maya.twin ? { tone: 'info', text: '已經把出生的時、分加進計算（多胞胎分流），和手足的結果會不同。' } : null,
  ].filter(Boolean);
  const remedies = [];
  if (ab && kw('A') !== kw('B')) remedies.push({ title: tot ? `鬧脾氣時：陪著練「${kw('B')}」` : `卡關時：練「${kw('B')}」`, steps: [K('B').practice] });
  else if (!ab && theme) remedies.push({ title: tot ? `鬧脾氣時：陪著練「${theme.word}」` : `卡關時：練「${theme.word}」`, steps: [kwOf(theme.word).practice] });
  return {
    badge: theme ? { text: `主題：${theme.word}`, cls: 'good' } : { text: kw('D') === kw('E') ? '表裡一致' : '外表和內心不同', cls: 'alt' },
    verdict,
    points: withSpan(points, natalSpan()),
    why,
    remedies,
    boosts: [],
    theme: theme ? theme.word : null,
  };
}
