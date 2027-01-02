// 時辰不確定的「老師怎麼看」（V2 第 5 輪 5C，L5）：沒有出生時間，哪些照樣看得準、哪些先別看、去哪裡查；
// 已經填了時間的人講「離換時辰還有幾分鐘、記錯一個時辰會差什麼」。
// 以前打開是一段說明加 13 個時辰的對照，要自己從「八字・時柱：13 個時辰各不相同」看出該怎麼辦。
//
// 只講 hours.js、hour-guess.js 排出來的結果，不另外猜時辰。純函式，可在 Node 測試（tests/hours-master.test.js）。

import { slotNames } from './hours.js';
import { LUCKY_COLORS } from './daily.js';
import { natalSpan as natal } from './span.js';
import { withTot } from './age.js';

const color = (el) => LUCKY_COLORS[el].name;
const has = (list, key) => list.find((f) => f.key === key);

/** 最需要的五行（喜用的第一個）在這幾個時辰裡是哪一個、占幾個 */
function wanted(cands) {
  const n = new Map();
  for (const c of cands) {
    const el = c.bazi && c.bazi.ys ? c.bazi.ys[0] : '';
    if (el) n.set(el, (n.get(el) || 0) + 1);
  }
  const list = [...n].sort((a, b) => b[1] - a[1]);
  const total = list.reduce((s, x) => s + x[1], 0);
  return total ? { el: list[0][0], n: list[0][1], total, text: list.map(([el, k]) => `${el} ${k} 個`).join('、') } : null;
}

/** 都一樣的那幾項：「年柱庚午、太陽星座獅子座」 */
const sameText = (s) => s.stable.map((f) => `${f.label}${f.value}`).join('、');
/**
 * 會變的那幾項裡，先看得懂的：紫微（命宮主星在隔壁時辰碰巧一樣時改講身宮，身宮每個時辰一定不同）、上升星座、骨重。
 * 以前只看命宮主星，碰巧一樣時結論寫「紫微差一個時辰就是另一張盤」、為什麼裡卻一個字都沒有紫微
 */
const TOP_VARY = [['ming', 'body', 'ju'], ['rising'], ['gu'], ['hour']];
const varyText = (s) => TOP_VARY.map((keys) => keys.map((k) => has(s.vary, k)).find(Boolean)).filter(Boolean).slice(0, 2)
  .map((f) => `${f.system === f.label.slice(0, 2) ? '' : f.system}${f.label}：${f.groups.map((g) => `${slotNames(g.slots)}${g.value}`).join('、')}`).join('；');

const HARD = withTot({ work: '紫微、晚年和孩子', young: '紫微和上升星座', old: '紫微和上升星座' });
/** 沒填性別的人排不出紫微：不說「紫微先不要看」，沒算的東西不拿來講 */
const hardOf = (life, s) => (s.vary.some((f) => f.system === '紫微') ? HARD[life] : HARD[life].replace(/^紫微[、和]/, ''));
const FIND = withTot({
  work: ['真正的時間查得到', '打電話問當初辦出生登記的戶政，申請出生證明影本。', '出生證明書記到幾點幾分，正本留在當初辦出生登記的戶政事務所；也可以問當初接生的醫院。'],
  young: ['出生證明上就有時間', '翻出來照著填，整張命盤就能看。', '出生證明書記到幾點幾分；找不到的話，當初辦出生登記的戶政事務所留有正本。'],
  old: ['老一輩的時辰，寫在紅紙上', '翻合八字的紅紙、以前算命的命書，也問問兄姊。', '早年在家裡生、請產婆接生的，戶籍資料只有日期；結婚合八字的庚帖、命書上寫著時辰。'],
});

/** 命宮、身宮、五行局是紫微的：第一個寫上「紫微的」，結論講「紫微先不要看」才對得到是哪幾樣 */
const sayVary = (list) => list.map((f) => (f === list.find((x) => x.system === '紫微') ? `紫微的${f.label}` : f.label)).join('、');

/** 沒有出生時間 */
function unknownMaster({ cands, s, narrowed, guess, g, life, canGuess }) {
  const want = wanted(cands);
  const day = has(s.stable, 'day');
  const one = s.count === 1;
  const find = { ...natal(), tone: 'good', top: true, claim: FIND[life][0], so: FIND[life][1], because: FIND[life][2] };
  const points = [];
  if (guess) {
    points.push({ ...natal(), tone: 'info', top: true, claim: `現在照推測的${guess.name}時在看`, so: '查到真的時間，到「我的」填上去就會換掉。', because: `依${guess.by}推的：${guess.name}時是最像的，不是查證過的出生時間。` });
  } else if (one) {
    points.push({ ...natal(), tone: 'good', top: true, claim: `時段只剩${s.stable.length ? cands[0].name : ''}時`, so: `家人記得清楚的話，到「我的」把時間填成 ${cands[0].h} 點。`, because: `${cands[0].range}都算${cands[0].name}時，這段時間裡哪一分鐘出生，排出來的盤都一樣。` });
  }
  points.push({
    ...natal(), tone: 'good', top: !guess,
    claim: day ? '個性和每年的運，照樣看得準' : '不是半夜十一點後生的，個性就看得準',
    so: '八字、生命靈數、瑪雅先看，這幾樣照常。',
    because: `${s.count} 個時辰排出來都一樣的：${sameText(s)}。${day ? '' : `日柱只有 23 點以後出生的不同（算隔天）。`}`,
  });
  if (!one) {
    points.push({
      ...natal(), tone: 'info', top: !guess, claim: `${hardOf(life, s)}，先不要看`,
      so: guess ? '照推測的時辰看得到，看看就好，別當真。' : '沒有時間就排出來的，先別當真。',
      because: `這幾樣每兩個小時換一次：${sayVary(s.vary)}都跟著時辰變。`,
    });
  }
  points.push(find);
  if (want) {
    const rate = want.n / want.total;
    points.push(rate === 1
      ? { ...natal(), tone: 'good', claim: `幸運色看得準：${color(want.el)}`, so: '衣服、包包挑這個顏色，放心用。', because: `${want.total} 個時辰排出來，最需要的五行都是「${want.el}」。` }
      : rate >= 0.7
        ? { ...natal(), tone: 'info', claim: `幸運色先用${color(want.el)}`, so: '先從小東西用起，查到時間再換大的。', because: `最需要的五行跟著時辰變：${want.text}，多數是「${want.el}」。` }
        : { ...natal(), tone: 'info', claim: '幸運色先不急著換', so: '穿自己喜歡的就好，別為了這個花錢。', because: `最需要的五行跟著時辰變：${want.text}，看不出哪一個才對。` });
  }
  // 推測時辰：線索有參考價值才講是哪一個；和亂猜差不多的，只講要再補什麼
  if (!guess && !one && canGuess) {
    const meters = [g.personality, g.life].filter(Boolean).map((x) => x.meter);
    const good = meters.some((m) => m.level !== 'none');
    points.push(!g.used.length
      ? { ...natal(), tone: 'info', claim: '想先推一個時辰，要給線索', so: '做個性測驗，再填三件確定年份的大事。', because: '推測看兩種線索：個性像哪一個時辰，結婚、搬家、換工作那幾年對不對得上。推出來的只是最像的。' }
      : g.best && good
        ? { ...natal(), tone: 'info', claim: `真要先排一張，${g.best.name}時最像`, so: `按「用${g.best.name}時當推測時辰」，結果當參考。`, because: meters.map((m) => m.text).join('') }
        : { ...natal(), tone: 'info', claim: '線索還推不出是哪個時辰', so: '再填幾件確定年份的大事，越多越清楚。', because: meters.map((m) => m.text).join('') });
  }
  if (!guess && !one) {
    points.push(narrowed
      ? { ...natal(), tone: 'good', claim: `範圍縮到 ${s.count} 個時辰了`, so: '再問一位長輩，兩個人講的一樣就更穩。', because: `在這 ${s.count} 個時辰裡，都一樣的項目有 ${s.stable.length} 個，會變的剩 ${s.vary.length} 個。` }
      : { ...natal(), tone: 'info', claim: '記得早上還是晚上，也有用', so: '選「家人記得幾點」，範圍馬上縮小。', because: '時辰兩個小時一個：知道是上午，13 個就剩 2 個，很多項目跟著固定下來。' });
  }
  const [verdict, closing] = guess ? [`先照${guess.name}時打草稿，查到真的再謄一次。`, '草稿可以看，別拿來決定大事。']
    : one ? ['家人記得這麼清楚，等於知道時辰了。', '把時間記進手機，下次不用再問。']
      : narrowed ? ['範圍縮小了，看得清楚的又多了幾樣。', '線索一條一條湊，時辰就浮出來。']
        : want && want.n === want.total ? ['少了時辰，像拼圖少一塊：整張圖還是看得出來。', '缺的那一塊慢慢找，別拿猜的去填。']
          : ['少了時辰，大方向清楚，細的地方先空著。', '空著不要緊，填錯了才麻煩。'];
  return { verdict, points, closing };
}

/** 已經填了出生時間：near 是前一個、自己、後一個時辰的比對 */
function knownMaster({ near, nearCands, known, clock, adjust = '', margin, life }) {
  const at = `${String(clock.h).padStart(2, '0')}:${String(clock.mi).padStart(2, '0')}${adjust ? `（${adjust}）` : ''}`;
  const around = near.count === 3 ? '前後三個時辰' : '相鄰的兩個時辰';
  const day = has(near.vary, 'day');
  const dayText = day ? `日柱會不同：${day.groups.map((x) => `${slotNames(x.slots)}是${x.value}`).join('、')}。` : '';
  const midnight = known.zhi === '子';
  const want = wanted(nearCands);
  const points = [margin >= 30
    ? { ...natal(), tone: 'good', top: true, claim: `離換時辰還有 ${margin} 分鐘`, so: '記差一點點不要緊，照常看。', because: `${known.range}都是${known.name}時，排盤用的時間是 ${at}。` }
    : { ...natal(), tone: margin < 15 ? 'bad' : 'info', top: true, claim: margin ? `離換時辰只有 ${margin} 分鐘` : '剛好在換時辰的那一分鐘', so: '翻出生證明，核對幾點幾分。', because: `${known.range}是${known.name}時，排盤用的時間是 ${at}，差一點就算到隔壁的時辰。` }];
  if (midnight) {
    points.push({ ...natal(), tone: 'bad', top: true, claim: '半夜出生的，日期也要核對', so: '問清楚是半夜十二點以前，還是以後。', because: `過了 0 點就是下一天，家人口中的「那天半夜」常常差一天。${dayText}` });
  } else if (day) {
    points.push({ ...natal(), tone: 'bad', top: true, claim: '差一個時辰，日子就換了一天', so: '接近十一點出生的，時間要查準。', because: dayText });
  } else {
    points.push({ ...natal(), tone: 'good', claim: '個性和每年的運，差一個時辰也不變', so: '八字、生命靈數、瑪雅放心看。', because: `${around}排出來都一樣的：${sameText(near)}。` });
  }
  if (want) {
    points.push(want.n === want.total
      ? { ...natal(), tone: 'good', top: true, claim: `幸運色不受影響，都是${color(want.el)}`, so: '顏色和方位放心照著用。', because: `${around}，最需要的五行都是「${want.el}」。` }
      : { ...natal(), tone: 'info', top: true, claim: '差一個時辰，幸運色就不同', so: '花錢改佈置之前，先核對時間。', because: `${around}最需要的五行不一樣：${nearCands.filter((c) => c.bazi && c.bazi.ys).map((c) => `${c.name}時「${c.bazi.ys[0]}」`).join('、')}。` });
  }
  points.push({ ...natal(), tone: 'info', top: !day && !midnight, claim: `${hardOf(life, near)}，差一個時辰就是另一張盤`, so: '看這幾樣之前，時間要對。', because: `${varyText(near)}。` });
  if (clock.mi === 0) points.push({ ...natal(), tone: 'info', claim: '填的是整點，先問是不是約略的', so: '問家人：剛好整點，還是差不多那時候？', because: '出生證明會寫到幾點幾分；寫整點的，有些是後來憑記憶填的。' });
  const [verdict, closing] = margin < 15 ? ['你出生的時間卡在兩個時辰中間，先核對再看。', '差十分鐘，就是另一張命盤。']
    : margin < 30 ? ['時辰是對的，只是靠邊了一點。', '多查一次，往後每次看都安心。']
      : ['時間填得穩，整張命盤都能放心看。', '地基打好了，房子怎麼蓋都穩。'];
  return { verdict, points, closing };
}

/**
 * @param {object} o
 * @param {'tot'|'young'|'work'|'old'} [o.life]
 * 沒有出生時間：cands（這個時段的候選）、s（summarizeHours）、narrowed（選了時段）、guess（採用的推測 {name, by}）、
 *   g（guessHours 的結果）、canGuess（給不給得出線索：未滿 12 歲的孩子不叫他推測，查出生證明最快）
 * 有出生時間：known（落在哪個時辰）、clock（排盤用的時、分）、adjust（和填的時間不同時的原因）、margin（離換時辰幾分鐘）、near／nearCands（前後三個時辰）
 */
export function hoursMaster({ life = 'work', known = null, ...o }) {
  const m = known ? knownMaster({ ...o, known, life }) : unknownMaster({ ...o, life });
  return {
    ...m,
    basis: {
      schools: ['fuyi', 'western', 'chenggu'],
      cites: ['hours:校時'],
      dates: ['bazi.year', 'bazi.birth', 'chenggu.year', 'chenggu.birth'],
      limits: [
        '這裡只比不同時辰排出來差在哪裡，沒有替你猜是幾點生的。',
        '推測的時辰是最像的一個，不是查證過的；校時辰的看法沒有研究證實。',
      ],
    },
  };
}
