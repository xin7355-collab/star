// 奇門遁甲的「老師怎麼看」（V2 第 5 輪 5B，L5）：這個時辰往哪走順、你自己順不順、這一天哪個時辰最順，用白話講。
// 以前奇門一打開就是九宮盤：定局、值符值使、旬空、八神九星，要自己一格一格點，才看得到「適合做什麼」
// （使用者 2026-12-13：「所有算的過程術語太專業了，我要隱藏起來需要的時候我再打開看，平時我要的是老師說的結果」）。
//
// 只換講法、不改判斷：順、平、卡和方向的排序照 qimen.js（門最重要，加星、神；旬空排後面）。
// 看得到的字不寫門、星、神、宮、年命、旬空（術語放「為什麼」）；做什麼、小心什麼照八門的傳統說法（qimen-texts.js 的 DOOR）。
// 三種情況換做法：
// - 年紀（age.js 的 lifeAt）：六歲小孩不叫他見主管、談生意，八十歲的人不叫他談新案子；
//   學齡前（2027-01-02）沒有「該辦的事」，講大人什麼時候帶出門、教新東西、哪裡要看著；
// - 半夜的時辰（23 點到 5 點）：盤再順也是睡覺時間，不叫人凌晨兩點去談案子；
// - 已經過去的時辰：只能回頭對照，不寫「趁現在」「往西北去」。
// 純函式，可在 Node 測試（tests/qimen-master.test.js）；一天各時辰的清單由畫面算好傳進來。

import { goodDirections, palaceReading, RING } from './qimen.js';
import { hourSpan, daySpan } from './span.js';
import { withTot } from './age.js';

/**
 * 八門的白話：feel 事情會怎樣（接在「順：」「平平：」後面）；self 自己那一格遇到這個門時怎麼做；
 * go 往這個方向適合辦的事（順的方向只有開、休、生、景四門湊得出來）。鍵同 lifeAt 的 tot／young／work／old
 */
export const DOOR_SAY = withTot({
  開門: {
    feel: '事情打得開',
    self: { work: '該開口的就開口，見主管、談新案子都合適。', tot: '要教新的東西、帶去見長輩，排在這時候。', young: '不懂的去問老師，新的功課這時候開始。', old: '要辦的手續、想見的人，趁這個時辰去。' },
    go: { work: '見主管、談新案子', tot: '帶去見長輩、看新的地方', young: '上課、參加新活動', old: '辦手續、見久沒見的人' },
  },
  休門: {
    feel: '人緣好、心也鬆',
    self: { work: '找人幫忙、把誤會說開，也給自己喘口氣。', tot: '陪著玩、說說話，也讓孩子休息一下。', young: '找同學玩、和家人說說話，也休息一下。', old: '找老朋友聊聊，好好歇一會。' },
    go: { work: '找人幫忙、約會、把話說開', tot: '找玩伴玩、出去走走', young: '找同學玩、出去走走', old: '找老朋友、出去走走' },
  },
  生門: {
    feel: '做的事有進展',
    self: { work: '談錢、談生意、開始學新東西。', tot: '念故事、玩積木，進步看得見。', young: '念書、練才藝，進步看得見。', old: '動一動、學點新的，或整理花草。' },
    go: { work: '談錢、做生意、看房子', tot: '活動身體、認識新東西', young: '念書、練才藝', old: '散步、學新東西' },
  },
  景門: {
    feel: '有人看見，細節容易漏',
    self: { work: '上台、簡報、宣傳都好，細節多看一次。', tot: '唱歌、跳舞、見人都好，旁邊留一個大人看著。', young: '上台、考試都好，寫完再檢查一次。', old: '聚會、露臉都好，好聽的話多問一句。' },
    go: { work: '上台、考試、做宣傳', tot: '唱歌、跳舞、見親友', young: '上台、考試', old: '參加聚會、看表演' },
  },
  杜門: {
    feel: '事情推不太動',
    self: { work: '低調做自己的事，求人、談判先放著。', tot: '安靜待在家裡玩，不急著出門。', young: '安靜把功課寫完，不急著問結果。', old: '在家做自己的事，要拜託人先等等。' },
  },
  傷門: {
    feel: '容易碰撞、和人吵起來',
    self: { work: '開車放慢、不逞強，也別和人爭。', tot: '桌角、樓梯先顧好，大人在旁邊看著。', young: '走路、騎車慢一點，別和同學吵。', old: '走路、上下樓慢一點，重物別搬。' },
  },
  死門: {
    feel: '事情停在原地',
    self: { work: '收尾、整理舊帳，新的事先不開。', tot: '玩熟的玩具、聽聽過的故事，新的先不急。', young: '複習舊的、收拾東西，新的先不急。', old: '整理舊東西、掃墓祭祖，新的事先不開。' },
  },
  驚門: {
    feel: '容易有口舌',
    self: { work: '話慢半拍再說，簽名前多看一遍。', tot: '大人說話放軟，哭鬧先抱一抱。', young: '話想一想再說，別人的事不亂傳。', old: '聽到消息先問清楚，別急著生氣。' },
  },
});
const LUCKY = ['開門', '休門', '生門'];
const UNLUCKY = ['傷門', '死門', '驚門'];

/** 半夜的時辰（23 點到 5 點）：真要出門怎麼辦 */
const nightOut = (age, dir) => ({
  work: `非出門不可（夜班、趕車），往${dir}走比較順；沒事就睡。`,
  tot: '要去哪裡都等天亮，現在先哄睡。',
  young: '要去哪裡都等天亮，現在先睡覺。',
  old: '要去哪裡都等天亮；半夜起來先開燈，慢慢走。',
}[age]);

/**
 * 總評：方向一定有路（八方至少有一個順的，見 wayPoint），看的是自己順不順。一句話，不重講下面三點的字
 */
const VERDICT = {
  now: {
    good: '這個時辰可以動：路是通的，人也對，該辦的事趁現在。',
    mid: '這個時辰可以動，不用搶快：挑對方向，照計畫走就好。',
    bad: '這個時辰小事照辦、大事先緩：外面的路是通的，只是你狀況不在最好。',
    none: '這個時辰可以動：路是通的，挑對方向再出門。',
  },
  ahead: {
    good: '這個時辰排得進要緊的事：路是通的，人也對，先把東西備好。',
    mid: '這個時辰排一般的事就好：挑對方向，照計畫走。',
    bad: '這個時辰別排大事：外面的路是通的，只是你狀況不在最好。',
    none: '這個時辰可以排事情：路是通的，挑對方向再出門。',
  },
  past: {
    good: '這個時辰已經過了，回頭對照：當時路是通的，人也對，是做事的好時候。',
    mid: '這個時辰已經過了，回頭對照：當時路是通的，做事不快不慢。',
    bad: '這個時辰已經過了，回頭對照：當時外面的路是通的，只是你狀況不在最好。',
    none: '這個時辰已經過了，回頭對照：當時路是通的，挑對方向就走得動。',
  },
  night: '半夜的時辰，盤再順也是睡覺時間：先把精神養足，有事天亮再辦。',
};
/** 學齡前的總評：同一張盤、同樣的順不順，講大人帶孩子出門的事；沒寫的用上面那一句 */
const VERDICT_TOT = {
  now: {
    good: '這個時辰可以動：路是通的，人也對，要帶出門趁現在。',
    mid: '這個時辰可以動，不用趕：挑對方向，照平常的步調走就好。',
    bad: '這個時辰出門慢一點：外面的路是通的，只是你狀況不在最好。',
  },
  ahead: {
    good: '這個時辰適合帶出門：路是通的，人也對，東西先備好。',
    mid: '這個時辰照平常過就好：挑對方向，不用趕。',
    bad: '這個時辰行程排鬆：外面的路是通的，只是你狀況不在最好。',
    none: '這個時辰可以出門：路是通的，挑對方向就好。',
  },
  past: {
    good: '這個時辰已經過了，回頭對照：當時路是通的，人也對，是出門的好時候。',
    mid: '這個時辰已經過了，回頭對照：當時路是通的，步調不快不慢。',
  },
};

const list = (xs) => xs.join('、');
/** 「戌時（19–21 點）」 */
const slotText = (s) => `${s.label}（${s.range}）`;
const HOUR = hourSpan('這個時辰');
/** 「西北（乾宮）遇到開門，配天心、太陰」 */
const cellText = (q) => `${q.dir}（${q.gua}宮）遇到${q.door}，配${q.star}、${q.god}`;

/**
 * 方向那一點：最順的方向、適合做什麼、其次哪幾個、避開哪幾個。
 * 一定找得到順的方向：開、休、生三個吉門永遠是相鄰的三格，遇到吉神就湊成順；凶神最多連著兩個，三格不會同時遇到
 * （tests/qimen-master.test.js 掃一整年的盤確認）
 */
function wayPoint(chart, goods, bads, { life, age, tense, night }) {
  const best = goods[0];
  const q = chart.palaces[best.p];
  const say = DOOR_SAY[q.door];
  const rest = goods.slice(1, 3).map((r) => r.dir);
  const away = bads.map((r) => r.dir);
  const tail = `${rest.length ? `；其次是${list(rest)}` : ''}${away.length ? `，避開${list(away)}` : ''}。`;
  const go = `${best.kong ? '先打電話確認再出門。' : ''}要${say.go[age]}，從你在的地方往${best.dir}去${tail}`;
  return {
    tone: best.kong ? 'info' : 'good', top: true,
    claim: best.kong ? `往${best.dir}還算順，只是容易白跑一趟` : `往${best.dir}最順，${say.feel}`,
    because: `${cellText(q)}${best.kong ? '，但這一格旬空，好事容易落空' : ''}${life && life.p === best.p ? '；年命也在這一格' : ''}。`,
    so: tense === 'past' ? null : night ? nightOut(age, best.dir) : go,
    ...HOUR,
  };
}

/** 自己那一點：年命落在哪一格，順、平、卡和怎麼做 */
function selfPoint(chart, best, { life, age, tense, night }) {
  const q = chart.palaces[life.p];
  const say = DOOR_SAY[q.door];
  const because = `年命${life.stem}${life.hidden ? '（甲藏在它下面）' : ''}落在${cellText(q)}${q.kong ? '，又逢旬空' : ''}${q.horse ? '，驛馬也在這一格' : ''}。`;
  const so = tense === 'past' ? null : night ? (age === 'tot' ? '夜裡醒了，先拍一拍、抱一抱。' : '先睡；想到的事寫下來，天亮再說。') : say.self[age];
  // 自己就落在最順的那一格：上一點剛講過的「事情打得開」不再講一次
  if (best.p === life.p) return { tone: life.tone, top: true, claim: '你自己正好就在最順的那一邊', because, so, ...HOUR };
  const word = { good: '順', mid: '平平', bad: '卡卡的' }[life.tone];
  // 平平有兩種：門好、旁邊有絆腳的；門不好、但有吉星吉神撐著。只寫「平平：容易碰撞」看不出為什麼不是卡
  const but = life.tone !== 'mid' ? '' : LUCKY.includes(q.door) ? '，只是旁邊有小絆腳石' : UNLUCKY.includes(q.door) ? '，但撐得住' : '';
  return { tone: { good: 'good', mid: 'info', bad: 'bad' }[life.tone], top: true, claim: `你自己${word}：${say.feel}${but}`, because, so, ...HOUR };
}

/** 順的時辰，最順的排前面；旬空（好事容易落空）的排在沒有空的後面 */
const bestHours = (hours) => hours.filter((s) => s.tone === 'good').sort((a, b) => (a.kong - b.kong) || (b.score - a.score));

/** 時辰那一點的「怎麼做」：學齡前沒有「最要緊的那一件」，講帶出門、教新東西 */
const HOUR_SO = {
  work: {
    next: (day, slot) => `要緊的事排到${day}，${slot}最順。`,
    none: '要緊的事換一天，先把資料備齊。',
    now: (slot) => `最要緊的那一件先做${slot ? `；做不完，${slot}再接著` : ''}。`,
    later: '現在也順：小事先做，最要緊的留到那時候。',
    past: '回頭想想那天的事，是不是這時候最順手。',
    keep: (n) => `最要緊的那一件，留到${n > 1 ? '這兩個時辰' : '那個時辰'}做。`,
  },
  tot: {
    next: (day, slot) => `要帶出門排到${day}，${slot}最順。`,
    none: '出門換一天，在家裡陪著玩就好。',
    now: (slot) => `要帶出門、要教新東西就現在${slot ? `；來不及，${slot}也可以` : ''}。`,
    later: '現在也順：先在家裡玩，要出門留到那時候。',
    past: '回頭想想那天，是不是這時候最好帶。',
    keep: (n) => `要帶出門、要教新東西，留到${n > 1 ? '這兩個時辰' : '那個時辰'}。`,
  },
};

/**
 * 時辰那一點：這一天醒著的時辰裡，對自己最順的一兩個。
 * 整天都沒有的，直接講往後哪一天、幾點（掃 2026 全年，五個不同出生年，每四到六天就有一天是這樣，最多連著五天）
 * @param day { hours, label:'今天'|'明天'|'12 月 25 日', rest:今天只剩下的時辰, past:整天都過去了, next:往後第一個有順的時辰的日子 { label, hours } }
 */
function hourPoint({ hours, label, rest = false, past = false, next = null }, slot, tense, age) {
  const say = HOUR_SO[age] || HOUR_SO.work;
  const span = daySpan(label);
  const good = bestHours(hours);
  if (!good.length) {
    const soon = next ? bestHours(next.hours)[0] : null;
    return {
      tone: 'info', top: true, claim: `${rest ? '今天剩下的時辰' : `${label}醒著的時辰`}都不特別順`,
      because: `${rest ? '從現在到晚上十一點' : '早上七點到晚上十一點'}逐個時辰排，年命落的那一格都沒有湊到吉門、吉星${soon ? `；${next.label}${soon.label}落在${soon.dir}，遇到${soon.door}` : ''}。`,
      so: past ? null : soon ? say.next(next.label, slotText(soon)) : say.none, ...span,
    };
  }
  const pick = good.slice(0, 2);
  const inOrder = pick.slice().sort((a, b) => a.order - b.order);
  const because = `${inOrder.map((s) => `${s.label}年命落在${s.dir}，遇到${s.door}`).join('；')}。`;
  // 現在這個時辰就在裡面：直接說「現在」，不叫人留到「這兩個時辰」做（今天只列還沒過的，另一個一定在後面）
  const here = tense === 'now' ? pick.find((s) => s.id === slot) : null;
  if (here) {
    const other = pick.find((s) => s !== here);
    const best = here === good[0];
    return {
      tone: 'good', top: true,
      claim: best ? '現在最順，今天接下來沒有更好的' : `今天接下來對你最順的是${slotText(other)}`,
      because,
      so: best ? say.now(other ? slotText(other) : '') : say.later,
      ...span,
    };
  }
  return {
    tone: 'good', top: true, claim: `${rest ? '今天接下來' : label}對你最順：${list(inOrder.map(slotText))}`,
    because, so: past ? say.past : say.keep(pick.length), ...span,
  };
}

/** 要避開的方向（只在完整解讀；三行結論的方向那一點已經點名） */
function awayPoint(chart, bads, { tense, night, age }) {
  if (!bads.length) {
    return {
      tone: 'info', claim: '沒有哪個方向特別要避開',
      because: '傷、死、驚三個凶門都有吉星、吉神陪著，沒有一格湊成凶。',
      so: tense === 'past' || night ? null : '想去的地方照去，順路就好。', ...HOUR,
    };
  }
  return {
    tone: 'bad', claim: `往${list(bads.map((r) => r.dir))}先緩一緩`,
    because: `${bads.map((r) => cellText(chart.palaces[r.p])).join('；')}。`,
    so: tense === 'past' || night ? null : age === 'tot' ? '非去不可就提早出門，路上抱好、牽好。' : '非去不可就提早出門、腳步放慢，路上不和人爭。', ...HOUR,
  };
}

/**
 * 老師叮嚀：整張盤的動靜優先（來回、走得慢），再看自己那一格（落空、動得快），都沒有就照自己順不順講。
 * 半夜、過去的時辰各有自己的一句（以前全部共用「一局只管一個時辰」，十張有七張一樣）
 */
const CLOSE = {
  good: '順的時候別貪多：兩個小時，夠把一件事做好。',
  mid: '慢慢來比較快：一件做完，再做下一件。',
  bad: '卡也只卡兩個小時，過了就換：這時候不跟人賭氣。',
  none: '一局只管一個時辰，過了就換；一輩子的事看八字，不看這張盤。',
};
/** 學齡前：同樣的順序，講帶孩子的事；沒寫的用大人那一句 */
const CLOSE_TOT = {
  good: '順的時候別貪多：兩個小時，夠好好玩一樣。',
  mid: '慢慢來比較快：玩完一樣，再換下一樣。',
  bad: '卡也只卡兩個小時，過了就換：鬧起來，大人先穩住。',
  night: '半夜哭鬧最磨人，大人輪流起來，白天再補眠。',
  fan: '這一局來來回回，行程容易改：出門前再確認一次。',
  fu: '這一局走得慢：時間抓寬一點，不催孩子。',
  kong: '講好的行程容易落空：備一個在家也能玩的。',
  horse: '這兩個小時待不住：乾脆帶出去走一圈。',
};
function closingOf(chart, life, tense, night, age) {
  if (tense === 'past') return '這一局過去了，只拿來對照；要挑時辰，看還沒到的。';
  const tot = age === 'tot' ? CLOSE_TOT : {};
  if (night) return tot.night || '夜裡越想越大的事，天亮再看就小了。';
  if (chart.fan.star || chart.fan.door) return tot.fan || '這一局來來回回，講好的事也會改：留個底，回頭再確認一次。';
  if (chart.fu.star || chart.fu.door) return tot.fu || '這一局走得慢：事情照做，結果別催。';
  if (life && life.kong) return tot.kong || '口頭答應的先別當真，拿到準信再算數。';
  if (life && chart.palaces[life.p].horse) return tot.horse || '腿會很忙：跑腿、搬東西，都趕在這兩個小時裡。';
  const key = life ? life.tone : 'none';
  return tot[key] || CLOSE[key];
}

/**
 * @param {{chart:object, life?:object|null, age?:'tot'|'young'|'work'|'old', tense?:'now'|'ahead'|'past', night?:boolean, day?:object|null, slot?:string}} o
 *   chart：qimenChart 的結果；life：yearLife 的結果（生日排不出年柱時 null，只講方向）；
 *   tense：看的時辰是現在、還沒到、已經過了；night：半夜的時辰（23 點到 5 點）；
 *   day：這一天醒著的時辰（見 hourPoint），每個時辰 { id, label, range, order, tone, score, kong, dir, door }；slot：看的是哪一個時辰
 */
export function qimenMaster({ chart, life = null, age = 'work', tense = 'now', night = false, day = null, slot = '' }) {
  const goods = goodDirections(chart);
  const bads = RING.map((p) => palaceReading(chart, p)).filter((r) => r.tone === 'bad').sort((a, b) => a.score - b.score);
  const o = { life, age, tense, night };
  const key = life ? life.tone : 'none';
  return {
    verdict: night && tense !== 'past' ? VERDICT.night : (age === 'tot' && VERDICT_TOT[tense][key]) || VERDICT[tense][key],
    points: [
      wayPoint(chart, goods, bads, o),
      life ? selfPoint(chart, goods[0], o) : null,
      life && day && day.hours.length ? hourPoint(day, slot, tense, age) : null,
      awayPoint(chart, bads, o),
    ].filter(Boolean),
    closing: closingOf(chart, life, tense, night, age),
    basis: {
      schools: ['qimen'],
      cites: ['qimen:局數'],
      dates: ['qimen.hour', 'qimen.month', 'qimen.year'],
      limits: [
        '順不順是門、星、神的傳統吉凶合起來看的簡化讀法；格局、十干克應、門迫、擊刑、入墓沒有算進去。',
        '一張盤只管一個時辰；一整年不宜動土的方位看「開運佈置」。',
        '出生年的天干代表這個人（年命）；同一年生的人，這個時辰的說法相同。',
      ],
    },
  };
}
