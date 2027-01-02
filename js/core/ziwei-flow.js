// 紫微流月、流日的白話：這段時間的命宮走到本命哪一宮、流月（流日）四化落在哪裡、哪幾天比較卡或比較順。
// 純函式、不需要 iztro：輸入是 buildZiwei 的結果（多胞胎傳借宮後的盤，宮名跟著換）和它的 flows。
// 順不順只用一條各派共通的看法：這段時間的化忌進到這段時間的命宮或本命命宮（忌入命）比較卡，化祿進去比較順；
// 其他情況不下結論，只說四化落在哪裡。這不是分數，不和八字、占星的結果相加（多系統一起看是交叉分析的事）。

import { withTot, isKid } from './age.js';

export const MUTAGENS = ['化祿', '化權', '化科', '化忌'];

/** 流月、流日講的是一段時間：宮管的事用「這段時間會碰到的事」來說，不用本命盤講一輩子個性的說法 */
export const FLOW_DOMAIN = {
  命宮: '自己的狀態和決定', 兄弟: '兄弟姊妹、同事和合夥', 夫妻: '感情和伴侶', 子女: '子女、晚輩和桃花',
  財帛: '收入和花錢', 疾厄: '身體和壓力', 遷移: '出門、在外面的表現', 僕役: '朋友和人脈',
  官祿: '工作和事業', 田宅: '家裡和房子', 福德: '心情和休閒', 父母: '長輩、上司和文件',
};

const MUTAGEN_TEXT = {
  化祿: '比較順，有收穫或好機會',
  化權: '你比較有主導權，適合拍板、出手',
  化科: '容易有好名聲、遇到貴人幫忙',
  化忌: '容易卡住、多花心力，凡事多確認、別硬來',
};

// 看孩子（未滿 18 歲，age.js 的 lifeAt）：宮管的事講孩子這段時間會碰到的（2026-12-17 看六歲的小寶，流月寫
// 「工作和事業這方面你比較有主導權，適合拍板、出手」「收入和花錢」「長輩、上司和文件」）。夫妻宮講的是感情，
// 孩子這段時間不用看，句子講明是長大以後的事，不寫「感情和伴侶這方面容易卡住」
const FLOW_DOMAIN_YOUNG = {
  兄弟: '兄弟姊妹和同學', 子女: '學弟妹和才藝', 財帛: '零用錢和花錢', 僕役: '朋友和同學',
  官祿: '讀書和功課', 田宅: '家裡', 父母: '父母和師長',
};
const MUTAGEN_TEXT_YOUNG = { ...MUTAGEN_TEXT, 化權: '你比較有主見，適合自己拿主意' };
// 學齡前（未滿 6 歲，2027-01-02）：講給照顧的大人聽。「爭取」「拿主意」「多確認」都是大人的事，改成大人怎麼帶
const FLOW_DOMAIN_TOT = {
  命宮: '精神和脾氣', 兄弟: '兄弟姊妹和玩伴', 子女: '玩樂和創作', 財帛: '東西和壓歲錢', 疾厄: '身體和作息', 遷移: '出門和換環境',
  僕役: '玩伴和親友', 官祿: '學新東西', 福德: '心情和睡眠', 父母: '爸媽和長輩',
};
const MUTAGEN_TEXT_TOT = {
  化祿: '比較順，常有開心的事', 化權: '孩子比較有主見，小事讓孩子自己選', 化科: '容易被誇、有人疼', 化忌: '要多花心力，慢慢來、別硬來',
};
// 忌入命、祿入命那一句的後半（順不順照算）
const INTO_TEXT = {
  both: () => '有收穫也容易卡關，好事多磨，重要的決定多確認一次。',
  ji: (unit) => `${unit}做事比較卡、容易多花心力，重要的決定多確認一次。`,
  lu: (unit) => `${unit}事情比較順、容易有收穫，適合主動爭取。`,
};
const INTO_TEXT_TOT = {
  both: () => '開心的事多，鬧脾氣的時候也多，行程排鬆一點。',
  ji: (unit) => `${unit}比較容易鬧、要多花心力，作息照舊、多陪著。`,
  lu: (unit) => `${unit}心情好、比較順，適合帶出門、教新東西。`,
};
const LATER = '這一宮講長大以後的感情';
// 看長輩（六十歲以上）：不寫「工作和事業」「上司」「桃花」（2026-12-18 第十七輪：八十一歲的阿嬤（虛構）流年寫
// 「化祿（太陽）在官祿宮：工作和事業這方面比較順」）。順不順、走到哪一宮不變
const FLOW_DOMAIN_OLD = { 兄弟: '兄弟姊妹和朋友', 子女: '子女和晚輩', 官祿: '手上的事', 父母: '長輩和文件' };
const FLOW_DOMAIN_LIFE = withTot({ tot: FLOW_DOMAIN_TOT, young: FLOW_DOMAIN_YOUNG, old: FLOW_DOMAIN_OLD });

const domainOf = (name, life = 'work') => (FLOW_DOMAIN_LIFE[life] && FLOW_DOMAIN_LIFE[life][name]) || FLOW_DOMAIN[name] || name;
/** 畫面上的宮名：iztro 只有命宮帶「宮」字，其他補上，讀起來才不會變成「在子女：」 */
export const palaceLabel = (name) => (name.endsWith('宮') ? name : `${name}宮`);
/** 星在本命盤的哪一宮。四化星（十四主星與昌曲左右）一定排在盤上：找不到代表資料壞了，直接報錯，不默默少講一化 */
function palaceOfStar(z, star) {
  const pal = z.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.name === star));
  if (!pal) throw new Error(`四化星「${star}」不在命盤上`);
  return pal;
}

/**
 * @param z buildZiwei 的結果
 * @param flow 流月或流日：{index, stemBranch, mutagen:[祿,權,科,忌的星]}
 * @param {{unit?:string, life?:string}} o unit：句子裡怎麼稱呼這段時間（流日用「這一天」，讀起來才不會像在講一整個月）；
 *   life：被看的人這一年的年紀段（tot／young／work／old），孩子換講法，順不順、走到哪一宮不變
 * @returns {{palace, domain, focus:string, later:boolean, stemBranch, mutagens:{mutagen,star,palace,text}[], tone:'good'|'mid'|'care', reason:string, into:{lu:boolean, ji:boolean}}}
 *   into：化祿、化忌有沒有進命宮（這段時間的命宮或本命命宮），一個月、一年的答案照這個算（verdict-span.js）；
 *   focus：「命宮走到這一宮」之後接的那一句；later：孩子的命宮走到夫妻宮（講長大以後的感情）
 */
export function flowReading(z, flow, { unit = '這段時間', life = 'work' } = {}) {
  const pal = z.palaces.find((p) => p.index === flow.index);
  const young = isKid(life);
  const say = life === 'tot' ? MUTAGEN_TEXT_TOT : young ? MUTAGEN_TEXT_YOUNG : MUTAGEN_TEXT;
  const mutagens = MUTAGENS.map((m, i) => {
    const star = flow.mutagen[i];
    const at = palaceOfStar(z, star);
    const what = young && at.name === '夫妻' ? `${LATER}，現在先不用看` : `${domainOf(at.name, life)}這方面${say[m]}`;
    return { mutagen: m, star, palace: at.name, text: `${m}（${star}）在${palaceLabel(at.name)}：${what}。` };
  });
  // 進到「這段時間的命宮」或「本命命宮」才算進命；兩個是同一宮時只講一次
  const into = (m) => {
    if (m.palace === pal.name) return pal.name === '命宮' ? `本命命宮（${unit}的命宮也在這裡）` : `${unit}的命宮（本命${palaceLabel(pal.name)}）`;
    return m.palace === '命宮' ? '本命命宮' : null;
  };
  const ji = mutagens[3];
  const lu = mutagens[0];
  const jiIn = into(ji);
  const luIn = into(lu);
  const intoSay = life === 'tot' ? INTO_TEXT_TOT : INTO_TEXT;
  let tone = 'mid';
  let reason = '化祿、化忌都沒有進命宮，沒有特別順或特別卡；看四化各落在哪一宮。';
  if (jiIn && luIn) {
    // 祿忌同時進命：只講化忌會把好的一半藏起來，只講化祿又會漏掉該小心的地方，所以兩個都講；仍歸「要小心」，因為卡關比較需要先知道
    tone = 'care';
    const where = jiIn === luIn ? `化忌（${ji.star}）和化祿（${lu.star}）都進到${jiIn}` : `化忌（${ji.star}）進到${jiIn}，化祿（${lu.star}）也進到${luIn}`;
    reason = `${where}：${intoSay.both()}`;
  } else if (jiIn) {
    tone = 'care';
    reason = `化忌（${ji.star}）進到${jiIn}：${intoSay.ji(unit)}`;
  } else if (luIn) {
    tone = 'good';
    reason = `化祿（${lu.star}）進到${luIn}：${intoSay.lu(unit)}`;
  }
  const domain = domainOf(pal.name, life);
  const later = young && pal.name === '夫妻';
  // 長輩官祿宮的說法本身就是「手上的事」，再接「的事」會變成「手上的事的事比較有感」（第十七輪單元測試抓到）
  const focus = later ? `${LATER}，現在先不用看。` : `${domain}${domain.endsWith('事') ? '' : '的事'}比較有感。`;
  return { palace: pal.name, domain, focus, later, stemBranch: flow.stemBranch, mutagens, tone, reason, into: { lu: !!luIn, ji: !!jiIn } };
}

/** 一段期間裡比較卡（忌入命）和比較順（祿入命）的日子，照日期排 */
export function dayMarks(z, days) {
  const care = [];
  const good = [];
  for (const d of days) {
    const r = flowReading(z, d);
    if (r.tone === 'care') care.push({ date: d.date, stemBranch: d.stemBranch, star: r.mutagens[3].star, palace: r.palace });
    else if (r.tone === 'good') good.push({ date: d.date, stemBranch: d.stemBranch, star: r.mutagens[0].star, palace: r.palace });
  }
  return { care, good };
}
