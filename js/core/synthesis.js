// 綜合解讀的「老師解盤」：把各系統的結果翻成一段結論，像老師看完整份命盤後當面講。
//
// 使用者回饋：「綜合解讀目前就是各別加起來的說明，我要的是你看得懂各項分析，然後去做一個解讀；
// 有用的整併就好，不用硬合併。」所以這裡的規則是：
// 1. 只有兩個以上系統一致的說法才寫進結論（血型性格是流行文化，算半個系統）；只有一個系統說的放在「參考」。
// 2. 做了興趣與性格測驗的話，測驗當裁判：命盤說你有、測驗說不像的特質，不寫成你的特質，改列在「說法不一致」。
// 3. 方向相反的特質（求穩／求變、理性／感性）兩邊都有人說，照實講，有測驗就看測驗偏哪邊。
// 4. 今年、這十年：各系統的訊號（reading.js 的 signals）對到同一組主題，好幾個系統點名同一件事才是重點。
// 純函式，可在 Node 測試（tests/synthesis.test.js）。文字由本 App 撰寫，命理僅供參考。

import { TAGS } from './reading-texts.js';
import { verdictOf, TAG_CHECKS } from './trait-check.js';
import { RIASEC, RIASEC_ORDER } from './quiz.js';
import { TRAIT_TEXT, TENSIONS, RIASEC_TAG, YEAR_VERDICT, THEME_FIX, THEME_USE } from './synthesis-texts.js';

const TAG_ORDER = Object.keys(TAGS);
// 血型性格沒有研究支持，只當流行文化參考：和一個系統一起說，還不夠算「好幾個系統一致」
const WEIGHT = { 血型: 0.5 };
const weightOf = (systems) => systems.reduce((a, s) => a + (WEIGHT[s] ?? 1), 0);
const LOVE_FATE = { low: '感情要主動經營，來得晚一點也沒關係', mid: '感情能自然發展，不用急', high: '異性緣好、機會多，選擇時多看人品' };
const FATE_CLAIM = { low: '緣分要主動經營', mid: '緣分能自然發展', high: '異性緣好、機會多' };
// 下一步大運的方向（結論只講方向，前後兩步的好壞寫在「為什麼」）
const NEXT_WORD = { good: '運勢轉順', bad: '要開始守', mixed: '運勢有起伏', neutral: '運勢轉平穩' };
const WEALTH = {
  pian: { claim: '財運：偏財有緣', meaning: '偏財是本業以外、看機會的錢（獎金、投資、副業），這類機會比一般人多。', so: '本業以外的機會可以留意，但要設停損、只用閒錢；細節看「人生專題」的財運。' },
  zheng: { claim: '財運：正財型', meaning: '正財是穩定、可預期的錢（薪水、固定客戶），錢主要靠它慢慢累積。', so: '穩定收入加上長期理財最適合，投機的勝率不高；細節看「人生專題」的財運。' },
};
const TONE_WORD = { good: '順', bad: '辛苦', mixed: '好壞參半', neutral: '平穩' };

/**
 * 來源依系統分組：「占星（太陽獅子座、上升牡羊座）、生命靈數 1」。
 * inner：要放進括號裡時改用「占星：金星獅子座；紫微：夫妻宮太陽」，避免括號裡再套括號
 */
function sourcesText(sources, inner = false) {
  const groups = new Map();
  for (const src of sources) {
    const [sys, ...rest] = src.split('：');
    const key = rest.length ? sys : src;
    if (!groups.has(key)) groups.set(key, []);
    if (rest.length) groups.get(key).push(rest.join('：'));
  }
  if (inner) return [...groups].map(([k, v]) => (v.length ? `${k}：${v.join('、')}` : k)).join('；');
  return [...groups].map(([k, v]) => (v.length ? `${k}（${v.join('、')}）` : k)).join('、');
}

/** 測驗對這個特質的結果（一句話） */
function checkText(c) {
  if (!c) return '';
  if (c.verdict === 'hit') return `測驗也說中（${c.detail}）`;
  if (c.verdict === 'half') return `測驗一半一半（${c.detail}）`;
  if (c.verdict === 'miss') return `測驗不像（${c.detail}）`;
  return '測驗量不到這一項';
}

/** 依系統把同一個特質的票合起來 */
function tally(entries) {
  const map = new Map();
  for (const { system, source, tags } of entries) {
    for (const tag of tags) {
      if (!tag) continue;
      if (!map.has(tag)) map.set(tag, { tag, systems: [], sources: [] });
      const e = map.get(tag);
      if (!e.systems.includes(system)) e.systems.push(system);
      if (source) e.sources.push(source);
    }
  }
  return [...map.values()].map((e) => ({ ...e, label: TAGS[e.tag].label, weight: weightOf(e.systems) }));
}

const byStrength = (score) => (a, b) => score(b) - score(a) || TAG_ORDER.indexOf(a.tag) - TAG_ORDER.indexOf(b.tag);

/**
 * @param reading buildReading 的結果（要有 said、signals）
 * @param {{quiz?:object|null, name?:string, year?:number, circular?:boolean}} o quiz：興趣與性格測驗（sanitizeQuiz 過的）；
 *   circular：出生時辰是用測驗推的（跟著時辰變的說法不算）
 */
export function synthesize(reading, { quiz = null, name = '你', year = null, circular = false } = {}) {
  const W = name && name !== '你' ? name : '你';
  // 時辰是用測驗推出來的：上升星座、紫微命宮是照測驗挑的，再拿來和測驗「互相證明」就是循環論證，整句不用
  const said = (reading.said || []).filter((x) => !(circular && x.hour));
  const sig = reading.signals || { year: [], career: [], loveStyle: [], loveFate: [], wealth: [], decade: [] };
  const systems = [...new Set(said.map((x) => x.system))];

  // ── 1. 個性：好幾個系統一致、測驗不反對的才算
  const traits = tally(said).map((e) => ({ ...e, check: quiz ? verdictOf(e.tag, quiz) : null }));
  const consensus = traits.filter((e) => e.weight >= 2);
  const contested = consensus.filter((e) => e.check && e.check.verdict === 'miss');
  let accepted = consensus.filter((e) => !contested.includes(e))
    .sort(byStrength((e) => e.weight + (e.check && e.check.verdict === 'hit' ? 1 : 0)));
  const conflicts = [];
  for (const t of TENSIONS) {
    const a = accepted.find((e) => e.tag === t.a);
    const b = accepted.find((e) => e.tag === t.b);
    if (!a || !b) continue;
    // 測驗分數高的那一邊為主；沒有測驗就比系統數，一樣多時兩邊都留著、只照實講
    const pick = quiz && a.check.avg !== undefined && b.check.avg !== undefined && a.check.avg !== b.check.avg ? (a.check.avg > b.check.avg ? a : b) : null;
    conflicts.push(`${t.text}（「${a.label}」：${a.systems.join('、')}；「${b.label}」：${b.systems.join('、')}）${pick ? `測驗比較偏「${pick.label}」，以它為主。` : '哪一邊比較像你，以你自己的經驗為準。'}`);
    if (pick) accepted = accepted.filter((e) => e !== (pick === a ? b : a));
  }
  for (const e of contested) {
    conflicts.push(`命盤說你「${e.label}」（${e.systems.join('、')}），${checkText(e.check)}：可能是還沒發揮，或環境讓你把它收起來了；以你自己的感覺為準，不用硬套。`);
  }
  // 命盤沒有一致的特質時，有測驗就用測驗最明顯的兩項（標明是測驗說的）
  let quizOnly = [];
  if (!accepted.length && quiz) {
    quizOnly = TAG_ORDER.filter((t) => TAG_CHECKS[t]).map((tag) => ({ tag, label: TAGS[tag].label, ...verdictOf(tag, quiz) }))
      .filter((x) => x.verdict === 'hit').sort((a, b) => b.avg - a.avg).slice(0, 2);
  }
  const core = accepted.slice(0, 2);
  const lead = core.length ? core : quizOnly;
  // 測驗說不像的特質，事業、感情的結論也不用（不只是個性的共同點）
  const vetoed = (tag) => !!quiz && verdictOf(tag, quiz).verdict === 'miss';

  // ── 2. 事業：個性的票＋事業專屬的指標（紫微官祿、天頂、八字格局）＋興趣測驗最高的類型
  const careerEntries = [...said, ...sig.career];
  if (quiz && quiz.riasec) {
    const top = RIASEC_ORDER.filter((k) => quiz.riasec[k] >= 60).sort((a, b) => quiz.riasec[b] - quiz.riasec[a]).slice(0, 2);
    for (const k of top) if (RIASEC_TAG[k]) careerEntries.push({ system: '測驗', source: `測驗：${RIASEC[k].name} ${quiz.riasec[k]}`, tags: [RIASEC_TAG[k]] });
  }
  const careerTop = tally(careerEntries).filter((e) => e.weight >= 2 && !vetoed(e.tag))
    .sort(byStrength((e) => e.weight)).slice(0, 2);

  // ── 3. 感情：愛的方式（金星、夫妻宮主星、個性）＋緣分（八字配偶星、紫微夫妻宮）兩邊一致才講
  // 至少要有一個感情專屬的指標（金星或夫妻宮）支持：只有個性的票，講的是個性不是感情
  const loveTags = new Set(sig.loveStyle.flatMap((x) => x.tags));
  const loveTop = tally([...sig.loveStyle, ...said.filter((x) => accepted.some((e) => x.tags.includes(e.tag)))])
    .filter((e) => e.weight >= 2 && loveTags.has(e.tag) && !vetoed(e.tag)).sort(byStrength((e) => e.weight))[0] || null;
  const fates = sig.loveFate;
  let fate = null;
  if (fates.length >= 2) {
    if (fates.every((f) => f.level === fates[0].level)) fate = { level: fates[0].level, by: fates };
    else if (fates.some((f) => f.level === 'low') && fates.some((f) => f.level === 'high')) {
      conflicts.push(`感情緣分：${fates.map((f) => `${f.system}說${f.source}`).join('、')}，兩邊說法相反；以實際相處為準。`);
    }
  }

  // ── 4. 財運：八字和紫微都說偏財（或都說正財）才下結論
  const wealthVotes = sig.wealth.filter((w) => w.kind === 'pian' || w.kind === 'zheng');
  let wealth = null;
  if (wealthVotes.length >= 2) {
    if (wealthVotes.every((w) => w.kind === wealthVotes[0].kind)) wealth = { kind: wealthVotes[0].kind, by: wealthVotes };
    else conflicts.push(`財運：${wealthVotes.map((w) => `${w.system}看是${w.kind === 'pian' ? '偏財' : '正財'}（${w.source}）`).join('、')}。說法不同時，以本業為主、偏財當額外。`);
  }

  // ── 5. 今年：整體好壞＋被兩個以上系統點名的主題
  const themes = new Map();
  const mark = (theme, pol, system, reason) => {
    if (!themes.has(theme)) themes.set(theme, { theme, good: [], bad: [], focus: [] });
    themes.get(theme)[pol].push({ system, reason });
  };
  let goodScore = 0;
  let badScore = 0;
  for (const s of sig.year) {
    if (s.tone === 'good') goodScore += 1;
    else if (s.tone === 'bad') badScore += 1;
    else if (s.tone === 'mixed') { goodScore += 0.5; badScore += 0.5; }
    // 同一個系統對同一件事又說好又說壞（例如偏財是妻星、流年又沖日柱）：算「有變數」，不重複計
    for (const t of s.good) mark(t, s.bad.includes(t) ? 'focus' : 'good', s.system, s.reasons && s.reasons[t]);
    for (const t of s.bad) if (!s.good.includes(t)) mark(t, 'bad', s.system, s.reasons && s.reasons[t]);
    for (const t of s.focus) mark(t, 'focus', s.system, s.reasons && s.reasons[t]);
  }
  const overall = goodScore >= badScore + 1 && goodScore >= 1.5 ? 'good' : badScore >= goodScore + 1 && badScore >= 1.5 ? 'bad' : goodScore >= 1 && badScore >= 1 ? 'mixed' : 'calm';
  const T = [...themes.values()].map((t) => ({ ...t, all: [...t.good, ...t.bad, ...t.focus] }));
  const hotBad = T.filter((t) => t.bad.length >= 2).sort((a, b) => b.bad.length - a.bad.length);
  const hotGood = T.filter((t) => t.good.length >= 2 && !hotBad.includes(t)).sort((a, b) => b.good.length - a.good.length);
  const hotFocus = T.filter((t) => !hotBad.includes(t) && !hotGood.includes(t) && new Set(t.all.map((x) => x.system)).size >= 2);
  const evid = (list) => list.map((x) => (x.reason ? `${x.system}：${x.reason}` : x.system)).join('；');
  const toneSystems = (tone) => sig.year.filter((s) => s.tone === tone).map((s) => s.system);

  // ── 6. 這十年：八字大運和紫微大限說法一致才講
  let decade = null;
  const dec = sig.decade;
  if (dec.length >= 2 && dec.every((d) => d.tone === dec[0].tone) && (dec[0].tone === 'good' || dec[0].tone === 'bad')) decade = { tone: dec[0].tone, by: dec };
  else if (dec.length >= 2 && dec.some((d) => d.tone === 'good') && dec.some((d) => d.tone === 'bad')) {
    conflicts.push(`這十年：${dec.map((d) => `${d.system}${d.source}說${TONE_WORD[d.tone]}`).join('、')}，兩邊相反；逐年的細節看「人生時間軸」。`);
  }
  const nextYun = dec.find((d) => d.system === '八字' && d.next && year && d.next.startYear - year <= 3 && d.next.startYear > year && d.next.tone !== d.tone);

  // ── 斷語：一句話（最明顯的特質、適合的工作、今年）；每一件事的原因和做法逐點寫在 points。
  // 使用者回饋（2026-11-29）：以前斷語把依據的標籤串成一段、依據再講一次同一句，讀起來像在唸標題，
  // 真正的原因要到依據裡才看得到。現在斷語只講結論，原因寫在每一點底下，依據只放細節。
  const yearLabel = year ? `${year} 年` : '今年';
  const yearWord = YEAR_VERDICT[overall];
  const jobs = (careerTop.length ? careerTop : lead).map((e) => TRAIT_TEXT[e.tag].job);
  let verdict = `老師看${W}的整體命盤：`;
  if (core.length) verdict += `${W}最明顯的是「${core[0].label}」${core[1] ? `和「${core[1].label}」` : ''}，適合${jobs.join('，或')}的工作；`;
  else if (quizOnly.length) verdict += `各系統的說法很分散，先以測驗最明顯的「${quizOnly.map((x) => x.label).join('」「')}」為準；`;
  else verdict += '各系統的說法很分散，不適合用一句話定型；';
  verdict += `${yearLabel}${yearWord}。`;
  // 存成圖卡用的短句（圖卡每行最多四行字，整段放不下）
  const oneLine = lead.length ? `${W}適合${jobs.join('，或')}的工作；最大的功課是${TRAIT_TEXT[lead[0].tag].riskShort}。` : '';
  let yearLine = `${yearLabel}${yearWord}`;
  if (hotBad.length) yearLine += `，最該花心思的是「${hotBad[0].theme}」（${hotBad[0].bad.map((x) => x.system).join('、')}都點名）`;
  else if (hotGood.length) yearLine += `，最有機會的是「${hotGood[0].theme}」（${hotGood[0].good.map((x) => x.system).join('、')}都指向）`;
  yearLine += '。';
  const posterLines = [lead.length ? `最明顯：「${lead.map((e) => e.label).join('」「')}」` : '各系統說法分散', oneLine, yearLine].filter(Boolean);

  // ── 重點：每一點是「結論＋為什麼（哪幾個系統、哪一項）＋怎麼做」
  const points = [];
  // top：三行結論（ui/master.js 的 pickTop）列哪幾點。斷語已經講了特質和工作方向，三行補斷語沒講的做法：
  // 第一個特質怎麼用、錢、今年怎麼做（12/8 介面盤點 #231）
  for (const e of core) {
    points.push({
      top: e === core[0],
      tone: 'good',
      claim: `最明顯的特質：「${e.label}」`,
      because: `${e.systems.length} 個系統各自算，都說到這一點：${sourcesText(e.sources)}${e.check ? `；${checkText(e.check)}` : ''}。好處是${TRAIT_TEXT[e.tag].edge.replace(/你/g, W)}。`,
      so: `工作和任務挑「${TRAIT_TEXT[e.tag].job}」的，最容易做出成績。`,
    });
  }
  for (const x of quizOnly) {
    points.push({
      tone: 'info',
      claim: `測驗最明顯：「${x.label}」`,
      because: `各系統的說法很分散，沒有一個特質被兩個以上系統同時說到；${W}的測驗在這一項分數很明顯（${x.detail}），所以先以測驗為準。`,
      so: `工作和任務挑「${TRAIT_TEXT[x.tag].job}」的，最容易發揮。`,
    });
  }
  if (careerTop.length) {
    const [c, c2] = careerTop;
    points.push({
      tone: 'info',
      claim: `適合的工作方向：${TAGS[c.tag].career}`,
      because: `${sourcesText(c.sources)}都指向這一類（${c.systems.length} 個系統一致）${c2 ? `；其次是「${TAGS[c2.tag].career}」（${c2.systems.join('、')}）` : ''}。`,
      so: '具體的職業、真實薪資和準備度，看「工作與未來方向」。',
    });
  } else {
    points.push({
      tone: 'info',
      claim: '工作方向：各系統沒有一致的答案',
      because: '每個系統指的工作類型都不一樣，沒有兩個以上系統說到同一類，所以這裡不下結論。',
      so: quiz ? '看「工作與未來方向」的綜合推薦，它會把測驗一起算進去。' : '做「興趣與性格測驗」，或看「工作與未來方向」的綜合推薦。',
    });
  }
  if (wealth) {
    const w = WEALTH[wealth.kind];
    points.push({ top: true, tone: 'info', claim: w.claim, because: `八字和紫微都這樣看（${wealth.by.map((x) => `${x.system}：${x.source}`).join('；')}）。${w.meaning}`, so: w.so });
  }
  if (loveTop || fate) {
    const style = loveTop ? `「${TAGS[loveTop.tag].label}」` : '';
    points.push({
      tone: fate && fate.level === 'low' ? 'info' : 'good',
      claim: style && fate ? `感情裡${style}，${FATE_CLAIM[fate.level]}` : style ? `感情裡${style}` : `感情：${FATE_CLAIM[fate.level]}`,
      because: `${[loveTop && `愛的方式：${sourcesText(loveTop.sources)}都說到這一點`, fate && `緣分：${fate.by.map((f) => `${f.system}${f.source}`).join('、')}，兩邊說法一致`].filter(Boolean).join('；')}。`,
      so: `${[loveTop && TAGS[loveTop.tag].love, fate && LOVE_FATE[fate.level]].filter(Boolean).join('；')}。兩個人合不合，用「占卜 → 配對」一起看。`,
    });
  }
  // 今年：哪幾個系統說順、說要小心；被兩個以上系統點名的事，連同各自的原因寫出來
  const sysOf = (list) => [...new Set(list.map((x) => x.system))].join('、');
  const evidOf = (list) => list.map((x) => (x.reason ? `${x.system}（${x.reason}）` : x.system)).join('、');
  let yearPoint = null;
  if (sig.year.length) {
    const goods = toneSystems('good');
    const bads = toneSystems('bad');
    const mixed = toneSystems('mixed');
    const tones = [goods.length && `說順的有${goods.join('、')}`, bads.length && `說要小心的有${bads.join('、')}`, mixed.length && `${mixed.join('、')}說好壞參半`].filter(Boolean).join('；');
    const named = [
      ...hotBad.map((t) => `「${t.theme}」：${evidOf(t.bad)}都點名要小心`),
      ...hotGood.map((t) => `「${t.theme}」：${evidOf(t.good)}都點名有機會`),
      ...hotFocus.map((t) => `「${t.theme}」有變數：${sysOf(t.all)}都提到`),
    ];
    const useTheme = !hotBad.length && hotGood.length && THEME_USE[hotGood[0].theme] ? hotGood[0].theme : null;
    yearPoint = {
      top: true,
      tone: overall === 'bad' ? 'bad' : overall === 'good' ? 'good' : 'info',
      claim: `${yearLabel}${yearWord}${hotBad.length ? `，最該花心思的是「${hotBad[0].theme}」` : hotGood.length ? `，最有機會的是「${hotGood[0].theme}」` : ''}`,
      because: `${tones ? `各系統對這一年的看法：${tones}。` : ''}${named.length ? `${named.join('；')}。` : '各系統點名的事都不一樣，沒有一件被兩個以上系統同時提到。'}`,
      so: hotBad.length && THEME_FIX[hotBad[0].theme] ? THEME_FIX[hotBad[0].theme][0] : useTheme ? THEME_USE[useTheme] : '照平常的步調就好；每個月的起伏看「時運」，逐年的細節看「人生時間軸」。',
      useTheme,
    };
    points.push(yearPoint);
  }
  if (decade || nextYun) {
    const parts = [];
    const todo = [];
    if (decade) {
      parts.push(`${decade.by.map((d) => `${d.system}${d.source}`).join('、')}兩邊都說${TONE_WORD[decade.tone]}`);
      todo.push(decade.tone === 'good' ? '想做的大事（創業、換跑道、置產）適合排在這幾年' : '以守成、累積實力為主，重大決定多想一步');
    }
    if (nextYun) {
      const y = nextYun.next.startYear;
      parts.push(`八字的大運是每 10 年換一次的運勢階段：現在這一步是「${TONE_WORD[nextYun.tone]}」，${y} 年起的${nextYun.next.source}是「${TONE_WORD[nextYun.next.tone]}」`);
      todo.push(nextYun.next.tone === 'bad' ? `${y} 年前先存糧、打底：存好緊急預備金、把專業做穩` : nextYun.next.tone === 'good' ? `${y} 年起運勢轉好：現在先準備，機會來了接得住` : `${y} 年前把手上的事收好尾，換運時從容一點`);
    }
    const dp = {
      tone: decade ? (decade.tone === 'good' ? 'good' : 'bad') : nextYun.next.tone === 'bad' ? 'bad' : nextYun.next.tone === 'good' ? 'good' : 'info',
      claim: decade ? `這十年${decade.tone === 'good' ? '整體順' : '以守為主'}${nextYun ? `，${nextYun.next.startYear} 年起換運` : ''}` : `${nextYun.next.startYear} 年起換大運，${NEXT_WORD[nextYun.next.tone] || '運勢有變化'}`,
      because: `${parts.join('；')}。`,
      so: `${todo.join('；')}。`,
    };
    // 最多 6 點：放不下時併進今年那一點（同樣是「時機」）
    if (points.length < 6 || !yearPoint) points.push(dp);
    else { yearPoint.because += `另外，${dp.because}`; yearPoint.so += `${/[。！？]$/.test(yearPoint.so) ? '' : '。'}${dp.so}`; }
  }

  // ── 細節（收起來）：今年只有一個系統提到的事和原因；被兩個以上系統點名的已經寫在重點裡
  const hot = new Set([...hotBad, ...hotGood, ...hotFocus].map((t) => t.theme));
  const why = [];
  for (const s of sig.year) {
    const seen = new Set();
    const parts = [];
    const add = (t, word) => {
      if (hot.has(t) || seen.has(t)) return;
      seen.add(t);
      parts.push(`${t}${word}${s.reasons && s.reasons[t] ? `（${s.reasons[t]}）` : ''}`);
    };
    for (const t of s.good) add(t, s.bad.includes(t) ? '有變數' : '有機會');
    for (const t of s.bad) add(t, '要小心');
    for (const t of s.focus) add(t, '有變數');
    if (parts.length) why.push({ tone: s.tone === 'good' ? 'good' : s.tone === 'bad' ? 'bad' : 'info', text: `${yearLabel}只有${s.system}提到：${parts.join('、')}。` });
  }

  // ── 化解：最大的盲點、今年最該小心的事
  const remedies = [];
  // 盲點的完整說法放在標題，底下只列做法：以前第一步是把標題再說一次（文案稽核的「唸標題」）
  for (const e of lead.slice(0, 2)) remedies.push({ title: `盲點：${TRAIT_TEXT[e.tag].risk}`, steps: [...TRAIT_TEXT[e.tag].fix] });
  if (hotBad.length) remedies.push({ title: `${yearLabel}要小心：${hotBad[0].theme}`, steps: THEME_FIX[hotBad[0].theme] || [] });
  // 加分：重點裡沒用到的「今年有機會」主題（第一個已經寫在今年那一點的做法裡）
  const boosts = [];
  for (const t of hotGood) if (THEME_USE[t.theme] && (!yearPoint || t.theme !== yearPoint.useTheme)) boosts.push(`${yearLabel}${THEME_USE[t.theme]}`);
  if (yearPoint) delete yearPoint.useTheme;

  // 只有一個系統說的（沒寫進結論），列出來參考
  const singles = traits.filter((e) => e.weight < 2).sort(byStrength((e) => e.weight))
    .map((e) => ({ label: e.label, text: `${sourcesText(e.sources)}${e.systems.length > 1 ? '（含血型的流行文化說法，算半個系統）' : ''}` }));

  const notes = circular && (reading.said || []).some((x) => x.hour)
    ? ['出生時間是用測驗推的：上升星座、紫微命宮就是照測驗挑出來的，本來就會像測驗，這裡不拿來當證據。']
    : [];
  return {
    notes,
    badge: core.length ? { text: `核心：${core[0].label.split('、')[0]}`, cls: 'good' } : { text: '說法分散', cls: 'alt' },
    verdict,
    points,
    why,
    remedies: remedies.slice(0, 3),
    boosts,
    conflicts,
    singles,
    systems,
    core: core.map((e) => e.tag),
    posterLines,
    year: { overall, hotBad: hotBad.map((t) => t.theme), hotGood: hotGood.map((t) => t.theme), focus: hotFocus.map((t) => t.theme) },
  };
}
