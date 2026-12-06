// 紫微流月、流日的白話：這段時間的命宮走到本命哪一宮、流月（流日）四化落在哪裡、哪幾天比較卡或比較順。
// 純函式、不需要 iztro：輸入是 buildZiwei 的結果（多胞胎傳借宮後的盤，宮名跟著換）和它的 flows。
// 順不順只用一條各派共通的看法：這段時間的化忌進到這段時間的命宮或本命命宮（忌入命）比較卡，化祿進去比較順；
// 其他情況不下結論，只說四化落在哪裡。這不是分數，不和八字、占星的結果相加（多系統一起看是交叉分析的事）。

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

const domainOf = (name) => FLOW_DOMAIN[name] || name;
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
 * @param {{unit?:string}} o 句子裡怎麼稱呼這段時間（流日用「這一天」，讀起來才不會像在講一整個月）
 * @returns {{palace, domain, stemBranch, mutagens:{mutagen,star,palace,text}[], tone:'good'|'mid'|'care', reason:string}}
 */
export function flowReading(z, flow, { unit = '這段時間' } = {}) {
  const pal = z.palaces.find((p) => p.index === flow.index);
  const mutagens = MUTAGENS.map((m, i) => {
    const star = flow.mutagen[i];
    const at = palaceOfStar(z, star);
    return { mutagen: m, star, palace: at.name, text: `${m}（${star}）在${palaceLabel(at.name)}：${domainOf(at.name)}這方面${MUTAGEN_TEXT[m]}。` };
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
  let tone = 'mid';
  let reason = '化祿、化忌都沒有進命宮，沒有特別順或特別卡；看四化各落在哪一宮。';
  if (jiIn && luIn) {
    // 祿忌同時進命：只講化忌會把好的一半藏起來，只講化祿又會漏掉該小心的地方，所以兩個都講；仍歸「要小心」，因為卡關比較需要先知道
    tone = 'care';
    const where = jiIn === luIn ? `化忌（${ji.star}）和化祿（${lu.star}）都進到${jiIn}` : `化忌（${ji.star}）進到${jiIn}，化祿（${lu.star}）也進到${luIn}`;
    reason = `${where}：有收穫也容易卡關，好事多磨，重要的決定多確認一次。`;
  } else if (jiIn) {
    tone = 'care';
    reason = `化忌（${ji.star}）進到${jiIn}：${unit}做事比較卡、容易多花心力，重要的決定多確認一次。`;
  } else if (luIn) {
    tone = 'good';
    reason = `化祿（${lu.star}）進到${luIn}：${unit}事情比較順、容易有收穫，適合主動爭取。`;
  }
  return { palace: pal.name, domain: domainOf(pal.name), stemBranch: flow.stemBranch, mutagens, tone, reason };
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
