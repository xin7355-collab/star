// 家人關係的「老師怎麼看」（V2 第 5 輪 5C，L5）：誰最幫得上你、跟誰最要磨合、哪一年誰要多留意、全家一起做什麼。
// 以前這頁一打開是一張關係圖，下面寫「每個人天生的五行：木（…）、火（…）」，要一個一個點開才知道跟誰要注意什麼。
//
// 只換講法、不改判斷：誰是誰的助力、會不會摩擦照 family.js 的 pairOf（facts），今年誰要注意照 familyOverview。
// 稱呼由畫面給（自己是「你」、別人是名字）；孩子和大人之間、孩子和孩子之間各有講法（.claude/rules/who-voice.md）。
// 純函式，可在 Node 測試（tests/family-master.test.js）。

import { ageAt, lifeAt } from './age.js';
import { natalSpan, yearSpan, YEAR_RULE } from './span.js';
import { gapFamily } from './data-gap.js';

/** 對方是哪一型的幫手（日主五行）→ 什麼事找這個人 */
const askText = (wx, B) => ({
  木: `想開始新的事，先找${B}一起想。`,
  火: `沒勁的時候找${B}，聊完就有精神。`,
  土: `心慌的時候找${B}，事情會穩下來。`,
  金: `拿不定主意就問${B}，${B}敢做決定。`,
  水: `心裡有事找${B}說，講完就通了。`,
}[wx]);
/** 全家最需要的五行 → [一起做什麼最好, 這個月怎麼排] */
const TOGETHER = {
  木: ['最適合一起往山上走', '這個月挑一天去爬山、逛公園。'],
  火: ['最適合一起動一動、曬太陽', '找個週末一起運動，家裡的燈換亮一點。'],
  土: ['最適合圍著桌子一起吃飯', '一個禮拜固定一餐，一起下廚。'],
  金: ['最適合一起整理、一起出遊', '先把客廳清乾淨，再排一次旅行。'],
  水: ['最適合往水邊走、坐下來聊', '找一天去海邊或河邊散步，邊走邊聊。'],
};
/** 裡面有學齡前的孩子：不約爬山、不約去海邊河邊（TOGETHER 其他幾項大人小孩都做得到） */
const TOGETHER_TOT = {
  ...TOGETHER,
  木: ['最適合一起往公園走', '這個月挑一天去公園，走慢一點。'],
  火: ['最適合一起唱唱跳跳', '找個週末一起唱歌、跳舞，家裡的燈換亮一點。'],
  水: ['最適合坐下來慢慢聊', '找一天晚上早點收工，一起念圖畫書、聊聊天。'],
};
/** 沒有人屬這個五行 → [少了哪一種人, 怎麼補] */
const LACK = {
  木: ['少一個帶頭往外走的人', '輪流出主意：這個月換誰挑地方。'],
  火: ['少一個帶動氣氛的人', '輪流當主揪，一個月一次大家都到。'],
  土: ['少一個穩得住場面的人', '大小事寫成一張表，貼在看得到的地方。'],
  金: ['少一個敢做決定的人', '意見不合就投票，訂了就照做。'],
  水: ['少一個聽人說心事的人', '吃飯時手機收起來，一人講一件事。'],
};

const isOld = (m, year) => lifeAt(m.bazi.birthYear, year) === 'old';
/**
 * 依據：兩人之間那幾句裡，照語氣挑（助力講好的、磨合講壞的），最多兩句；一句都沒有就用第一句（誰生誰、誰剋誰）。
 * first：這一點的做法是針對哪一句來的，那一句排最前面（「大事先商量」要看得到生肖相沖）
 */
const whyOf = (pair, tone, first = null) => {
  const hit = [...new Set([first, ...pair.notes.filter((n) => n.tone === tone)].filter(Boolean))].slice(0, 2);
  return (hit.length ? hit : pair.notes.slice(0, 1)).map((n) => n.text).join('');
};
const isFriend = (o) => ['friend', 'colleague'].includes(o.relation);

/** 最幫得上的那一個人 */
function helperPoint(me, o) {
  const [A, B] = [me.call, o.call];
  const clash = o.pair.facts.friction;
  const tot = me.tot || o.tot;
  const [claim, so] = me.young && o.young ? [`${A}和${B}最玩得來`, tot ? '玩的時間排在一起，大人在旁邊看著。' : '寫功課、練才藝排在一起做。']
    : o.tot ? [`${B}是${A}的開心果`, clash ? `${B}鬧脾氣先抱一抱，哭完了再說。` : `累了就抱抱${B}，人就有精神。`]
    : me.tot ? [clash ? `步調不同，可是${B}最幫得上${A}` : `最幫得上${A}的是${B}`, clash ? `${A}哭鬧的時候${B}先別急，抱一抱、換個地方再哄。` : `${A}睡不好、鬧脾氣的時候，讓${B}來哄。`]
    : o.young ? [`${B}是${A}的開心果`, clash ? `${B}鬧脾氣先抱一抱，再講道理。` : `累了就陪${B}玩一下，人就有精神。`]
      : clash ? [`和${B}會吵，可是${B}最幫得上${A}`, me.young ? '吵完先說對不起，再把話講清楚。' : `吵歸吵，當天就和好；大事還是找${B}商量。`]
        : [`最幫得上${A}的是${B}`, me.young ? `功課、交朋友卡住了，先跟${B}說。` : askText(o.dm, B)];
  return { tone: 'good', claim, so, because: whyOf(o.pair, 'good') };
}

/** 最要磨合的那一個人：先看會不會為大事吵（生肖相沖），再看誰比較強勢 */
function rubPoint(me, o, year) {
  const [A, B] = [me.call, o.call];
  const f = o.pair.facts;
  const both = me.young && o.young;
  const mixed = Boolean(me.young) !== Boolean(o.young);
  const kid = me.young ? A : B;
  const tot = me.tot || o.tot;
  let so;
  // 生剋那一句一定是第一句（pairOf 先寫誰生誰、誰剋誰）
  const from = f.clash ? o.pair.notes.find((n) => /六沖/.test(n.text)) : f.strong ? o.pair.notes[0] : null;
  if (f.clash) {
    so = both ? (tot ? '玩具各準備一份，搶起來先抱開。' : '東西先講好怎麼輪流，吵起來先分開。')
      : isFriend(o) ? '約好的事別臨時改，要改先說一聲。' : mixed ? (tot ? `搬家、換人照顧這類大事，讓${kid}先慢慢習慣。` : `搬家、轉學先跟${kid}講清楚，別突然宣布。`)
        : isOld(me, year) || isOld(o, year) ? '大事先坐下來商量，別突然宣布。' : '買房、換工作先商量好，別突然宣布。';
  } else if (f.strong && both) so = tot ? '玩的時候大人在旁邊看著，兩個輪流。' : '輪流當老大，一人一天。';
  else if (f.strong && mixed) {
    const [boss, other] = f.strong === 'a' ? [me, o] : [o, me];
    so = boss.tot ? '規矩少少幾條，天天一樣，溫和堅持。' : other.tot ? `${boss.call}先抱一抱，看看${other.call}要什麼，再慢慢教。`
      : boss.young ? '規矩和理由先講清楚，該堅持的溫和堅持。' : `${boss.call}先聽${other.call}講完，再講道理。`;
  } else if (f.strong === 'a') so = `${A}先把話放軟，問問${B}怎麼想。`;
  else if (f.strong === 'b') so = `${B}話說得硬，有意見當天就講，別悶著。`;
  else so = tot ? '累了就換人陪，睡飽了再玩。' : '累了先各自休息，冷靜了再談。';
  return { tone: 'bad', claim: `和${B}最要磨合`, so, because: whyOf(o.pair, 'bad', from) };
}

/** 沒有人會吵時，第二點講：跟誰相處比較費力、誰最需要你、跟誰最合得來 */
function softPoint(me, others, year) {
  const A = me.call;
  const heavy = others.find((o) => o.pair.facts.hurtsA);
  if (heavy) {
    return {
      tone: 'info', claim: `跟${heavy.call}相處，${A}比較費力`,
      so: heavy.tot && !me.young ? '家人輪流接手，陪的時候專心陪。' : me.tot || heavy.tot ? '一次玩短一點，想睡、鬧脾氣就先停。'
        : heavy.young ? '一次陪半小時就好，陪的時候專心陪。' : me.young ? '累了就說想休息，不用硬撐。'
        : isOld(heavy, year) ? '一次陪一小段，多聽少說。' : '見面前想好要講什麼，講完就好，別硬聊。',
      because: whyOf(heavy.pair, 'bad'),
    };
  }
  const leans = others.find((o) => o.pair.facts.helpsB);
  if (leans) {
    return {
      tone: 'info', claim: me.young ? `${leans.call}最喜歡${A}陪` : `${leans.call}最需要${A}`,
      so: me.tot ? `每天留一段時間，讓${leans.call}抱一抱、陪一會。` : me.young ? `每天跟${leans.call}講一件今天的事。`
        : leans.tot ? `每天留一段時間專心陪${leans.call}，手機先收起來。` : `一個禮拜留一段時間給${leans.call}。`,
      because: whyOf(leans.pair, 'good'),
    };
  }
  const near = others.find((o) => o.pair.tone === 'good') || others[0];
  return near.pair.tone === 'good'
    ? { tone: 'good', claim: `和${near.call}最合得來`, so: me.tot || near.tot ? '每天一起玩一會、念一本圖畫書，感情會更近。' : `多約${near.call}一起做事，感情會更近。`, because: whyOf(near.pair, 'good') }
    : { tone: 'info', claim: `和${near.call}各有各的步調`, so: me.tot || near.tot ? '每天固定一段時間，一起玩、一起念圖畫書。' : '一個禮拜固定一起吃一次飯。', because: whyOf(near.pair, 'info') };
}

/** 哪一年誰要多留意（犯太歲、流年沖） */
function watchPoint(members, watch, when, friends) {
  const base = yearSpan([when.year], { rule: YEAR_RULE.bazi });
  if (!watch.length) {
    return { ...base, tone: 'good', claim: `${when.word}${friends ? '大家都' : '家裡'}平順`, so: '一直想一起做的大事，就排在那一年。', because: `${when.word}沒有人犯太歲，流年也沒有沖到誰的命盤。` };
  }
  const who = watch.map((w) => members.find((m) => m.call === w.name)).filter(Boolean);
  const label = (m) => { const age = ageAt(when.year, m.bazi.birthYear); return `${m.call}${age === null ? '' : `（${age} 歲）`}`; };
  const names = who.length > 2 ? `${who.slice(0, 2).map(label).join('、')}等 ${who.length} 個人` : who.map(label).join('、');
  const so = who.every((m) => m.tot) ? '換環境、換人照顧慢慢來，家人多陪著。'
    : who.every((m) => m.young) ? '換環境、換老師先說清楚，家人多陪著。'
    : who.every((m) => isOld(m, when.year)) ? '出遠門、簽名的事，找家人陪著。'
      : '大事緩一緩再決定，出門多報一聲平安。';
  return { ...base, tone: 'bad', claim: `${when.word}要多留意${names}`, so, because: watch.slice(0, 2).map((w) => `${w.name}：${w.items.join('')}`).join('') };
}

/** 只有兩個人時的總評：這兩個人的關係是哪一種 */
function pairVerdict(me, o) {
  const [A, B] = [me.call, o.call];
  const f = o.pair.facts;
  if (o.young && !me.young) {
    if (f.friction) return o.tot ? `${A}和${B}步調不一樣，先抱一抱再說，感情反而深。` : `${A}和${B}常常頂起來，先聽完再講道理，感情反而深。`;
    return f.helpsB ? `${A}是${B}的靠山，陪在旁邊就是最好的教育。` : f.helpsA ? `${B}一笑，${A}的累就去了一半。` : `${A}和${B}平平順順，多陪就會更親。`;
  }
  if (me.young) return f.friction ? (me.tot ? `${A}和${B}步調不一樣，多一點耐心，感情就養得起來。` : `${A}和${B}常常想的不一樣，講開就好。`) : `有${B}在旁邊，${A}可以放心長大。`;
  if (f.helpsA && f.helpsB) return f.friction ? `${A}和${B}會吵，可是誰也少不了誰。` : `${A}和${B}互相撐著，是彼此的靠山。`;
  if (f.friction) return `${A}和${B}碰在一起容易起火，話放軟，關係就鬆。`;
  if (f.helpsA) return `${B}是${A}的靠山，有事不用一個人撐。`;
  if (f.helpsB) return `${A}是${B}的靠山，${B}有事第一個想到${A}。`;
  return o.pair.tone === 'good' ? `${A}和${B}合得來，日子過得輕鬆。` : `${A}和${B}各過各的，要多找機會講話。`;
}

/**
 * 三個人以上的總評，和老師叮嚀用同一種分類（KIND）。friends：名單裡有朋友、同事時不寫「一家人」。
 * 叮嚀 kid 是對上學的孩子說的，tot 是看學齡前的孩子時對爸媽說的
 */
const KIND = {
  hot: { verdict: (A, w, kid) => (kid ? `${w}各有各的脾氣；大人先讓一步，${A}就跟著學會讓。` : `${w}各有各的脾氣，碰在一起容易起火；${A}先軟下來，氣氛就鬆了。`), close: '牙齒和嘴唇也會咬到，咬到了還是一家。', kid: '吵架不可怕，記得和好就好。', tot: '家裡說話放軟，孩子吃得香、睡得穩。' },
  one: { verdict: (A, w) => `${w}只有一對會卡住；那一對鬆開，大家都輕鬆。`, close: '家不是講理的地方，先讓的人最有福氣。', kid: '生氣的時候先數到十，再開口。', tot: '大人先靜下來，孩子就跟著靜下來。' },
  lean: { verdict: (A, w, kid) => (kid ? `${A}是大家的開心果，看到${A}就有力氣。` : `${w}靠${A}撐的多，${A}也要有人可以靠。`), close: '蠟燭別兩頭燒：先顧好自己，才顧得了大家。', kid: '會照顧人很棒，自己也要吃飽睡飽。', tot: '大家都想抱：孩子累了，先讓孩子睡。' },
  warm: { verdict: (A, w) => `${w}合得來，有事大家都願意幫${A}。`, close: '感情是存出來的：這個月先約一次。', kid: '有人幫你的時候，記得大聲說謝謝。', tot: '幫手多是福氣：誰來帶，都照同一套作息。' },
  calm: { verdict: (A, w) => `${w}各有各的步調，要有人開口約，感情才熱得起來。`, close: '爐火要有人添柴：今天就先約一個人。', kid: '想找人玩，就先開口問。', tot: '每天固定一段全家都在的時間，感情就熱起來。' },
};
function kindOf(others) {
  const n = (key) => others.filter((o) => o.pair.facts[key]).length;
  const rub = n('friction');
  if (rub >= 2) return 'hot';
  if (rub === 1) return 'one';
  if (n('helpsB') >= 2 && n('helpsB') > n('helpsA')) return 'lean';
  return n('helpsA') || others.filter((o) => o.pair.tone === 'good').length * 2 >= others.length ? 'warm' : 'calm';
}

/**
 * @param {object} o
 * @param {object} o.me 正在看的人（family.js 的 memberOf；call 是稱呼）
 * @param {object[]} o.others 其他人（memberOf＋call＋pair，pair 是 pairOf(me, 這個人)）
 * @param {object} o.overview familyOverview 的結果（名字用稱呼）
 * @param {{year:number, word:string}} o.when 要注意的是哪一年、怎麼稱呼（「今年」；流年剩不到三個月時是「明年」）
 * @param {{name:string, items:string[]}[]} o.watch 那一年要注意的人（familyOverview 的 watch）
 * @returns {{verdict:string, points:object[], closing:string, basis:object}|null} 只有一個人時回傳 null
 */
export function familyMaster({ me, others, overview, when, watch, untimed = [] }) {
  if (!others.length) return null;
  const members = [me, ...others];
  const friends = others.some(isFriend);
  const group = friends ? '這群人' : '一家人';
  const net = (o) => o.pair.score.plus - o.pair.score.minus;
  const best = others.filter((o) => o.pair.facts.helpsA).sort((x, y) => net(y) - net(x))[0] || null;
  const rub = others.filter((o) => o !== best && o.pair.facts.friction).sort((x, y) => net(x) - net(y))[0] || null;
  const natal = natalSpan();
  const lead = [];
  if (best) lead.push(helperPoint(me, best));
  if (rub) lead.push(rubPoint(me, rub, when.year));
  if (lead.length < 2) {
    const rest = others.filter((o) => o !== best && o !== rub);
    if (rest.length) lead.push(softPoint(me, rest, when.year));
  }
  const points = [...lead.map((p) => ({ ...p, ...natal, top: true })), { ...watchPoint(members, watch, when, friends), top: true }];

  const need = overview.topNeed;
  if (need && need.count >= 2) {
    const [claim, so] = (members.some((x) => x.tot) ? TOGETHER_TOT : TOGETHER)[need.wx];
    points.push({ ...natal, tone: 'good', claim: `${friends ? '大家' : '全家'}${claim}`, so, because: `有 ${need.count} 個人最需要的五行都是「${need.wx}」：常待的地方多放${need.items}也有幫助。` });
  }
  const noble = overview.helpers.find((x) => !best || x.name !== best.call);
  if (noble) {
    points.push({
      ...natal, tone: 'good', claim: `${noble.name}是${friends ? '這群人' : '家裡'}的貴人`,
      // 貴人是學齡前的孩子：不叫孩子幫人，也不叫大家聽孩子開口
      so: members.some((x) => x.tot && x.call === noble.name) ? `多留時間陪${noble.name}，家裡就有笑聲。`
        : noble.name === me.call ? '別把自己累壞，一次先幫一個。' : `${noble.name}開口的時候，大家先聽一聽。`,
      because: `天生的五行是「${noble.wx}」，正好是${noble.helps.join('、')}需要的。`,
    });
  }
  if (members.length >= 3 && overview.missing.length) {
    const [claim, so] = LACK[overview.missing[0]];
    points.push({ ...natal, tone: 'info', claim, so, because: `每個人天生的五行：${Object.entries(overview.byWx).filter(([, list]) => list.length).map(([wx, list]) => `${wx}（${list.join('、')}）`).join('、')}，沒有人屬${overview.missing.join('、')}。` });
  }

  const kind = KIND[kindOf(others)];
  return {
    verdict: others.length === 1 ? pairVerdict(me, others[0]) : kind.verdict(me.call, group, me.young),
    points,
    closing: me.tot ? kind.tot : me.young ? kind.kid : kind.close,
    basis: {
      schools: ['fuyi', ...(watch.length ? ['folk-taisui'] : [])],
      cites: ['family:生剋'],
      dates: ['bazi.year', 'bazi.birth', ...(watch.length ? ['taisui.year'] : [])],
      limits: [
        '只看生日，看不到每個人的個性和一起走過的事；和實際情形不一樣時，以實際為準。',
        '沒有出生時間的人少一柱，合沖會看得比較粗。',
        '怎麼樣算「合得來」「要磨合」沒有公認的算法，各家老師說法不同。',
      ],
      gap: gapFamily(untimed),
    },
  };
}
