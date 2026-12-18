// 長輩的「愛的方式」、事業區紫微的四化、血型照年紀講（第二十四輪）。
// 六十歲以上的感情不假設有沒有伴、不講追求或找伴侶；孩子的工作是將來的事、感情是長大以後的事。判斷照算，只換講法，上班年紀一字不差。
// 2026-12-18 用虛構的人重現：舅公（1950/5/19 09:00 男，76 歲，O 型）綜合解讀感情區寫「金星牡羊座：…追求時很主動」
// 「第七宮（伴侶）在摩羯座：容易被「…」的人吸引」「浪漫有趣，需要能一起玩的伴侶」「熱情、保護慾強、會主動追」；
// 阿公（1948/6/6 14:00 男，78 歲）的事業區紫微寫「化忌在官祿：事業與工作容易牽掛」，同一頁感情區已經講「手上的工作與活動」。
// 掃 160 位虛構長輩（1936–1966 年生）：金星 67 位、第七宮每一位、主命數 3 有 21 位、O 型 43 位、官祿有四化 35 位。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIGN_DETAIL, LIFEPATH_DETAIL, signLove, lifepathDetail } from '../js/core/reading-texts.js';
import { BLOOD, BLOOD_TYPES, bloodFor } from '../js/core/blood.js';
import { buildReading } from '../js/core/reading.js';
import { topicContext, buildTopic } from '../js/core/topics.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildZiwei, yearMutagenTable } from '../js/core/ziwei.js';
import { buildNatal } from '../js/core/natal.js';
import { computeMaya } from '../js/core/maya.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';

const TODAY = { y: 2026, m: 12, d: 18 };
// 同一張盤放到 1990 年看（舅公 40 歲、阿公 42 歲，上班年紀）：判斷一樣，講法是大人的
const AT_1990 = { y: 1990, m: 12, d: 18 };
const table = yearMutagenTable();
// 長輩看不寫的話：追求、找伴侶、被誰吸引、要人陪玩的伴
const PURSUE = /追求|伴侶|情人|吸引|主動追|一起玩的伴/;
// 改以前長輩看得到的句子（掃描用）
const OLD_BEFORE = /追求時很主動|需要聊得來的伴侶|先當朋友再當情人|對伴侶很大方|的人吸引|需要能一起玩的伴侶|會主動追/;

const inputOf = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
/** 排一個人的盤：綜合解讀（R）和人生專題用的資料（C），和畫面同一套 */
function chartOf(I, gender, today = TODAY, bloodType = null) {
  const natal = buildNatal(I);
  const bazi = buildBazi(I, { gender, today });
  const ziwei = buildZiwei(I, { gender, at: today });
  const R = buildReading({ natal, bazi, ziwei, birth: I.date, maya: computeMaya(I.date), today, gender, bloodType });
  const C = topicContext({ bazi, ziwei, natal, reading: R, gender, today, table, lifePath: R.lifePathNumber });
  return { R, C };
}
const areaTexts = (R, id) => R.areas.find((a) => a.id === id).points.map((p) => p.text);
const areaLine = (R, id, system, re) => R.areas.find((a) => a.id === id).points.find((p) => p.system === system && re.test(p.text))?.text;
const JIUGONG = inputOf(1950, 5, 19, 9);
const GONG = inputOf(1948, 6, 6, 14);

test('換掉的句子：金星只換牡羊、雙子、獅子、水瓶，主命數只換 3、8，血型孩子只換 O 型的建議、長輩只換 O 型的感情；每一句都過口吻檢查、不講追求或找伴侶', () => {
  const changed = SIGN_DETAIL.map((_, i) => i).filter((i) => signLove(i, 'old') !== SIGN_DETAIL[i].love);
  assert.deepEqual(changed, [0, 2, 4, 10]);
  for (let i = 0; i < 12; i += 1) {
    assert.equal(signLove(i), SIGN_DETAIL[i].love);
    assert.equal(signLove(i, 'young'), SIGN_DETAIL[i].love);
    assert.doesNotMatch(signLove(i, 'old'), PURSUE, String(i));
    assert.deepEqual(voiceProblems(signLove(i, 'old')), [], String(i));
  }
  // 特質不變：直接熱烈、聊得來、大方、保有空間
  assert.match(signLove(0, 'old'), /直接、熱烈/);
  assert.match(signLove(2, 'old'), /聊得來/);
  assert.match(signLove(4, 'old'), /大方/);
  assert.match(signLove(10, 'old'), /保有空間/);

  const old = lifepathDetail('old');
  assert.equal(lifepathDetail(), LIFEPATH_DETAIL);
  assert.equal(lifepathDetail('work'), LIFEPATH_DETAIL);
  assert.equal(lifepathDetail('young'), LIFEPATH_DETAIL);
  assert.deepEqual(Object.keys(old), Object.keys(LIFEPATH_DETAIL));
  for (const n of Object.keys(LIFEPATH_DETAIL)) {
    assert.equal(old[n].career, LIFEPATH_DETAIL[n].career, n);
    assert.deepEqual(old[n].tags, LIFEPATH_DETAIL[n].tags, n);
    assert.doesNotMatch(old[n].love, PURSUE, n);
    assert.deepEqual(voiceProblems(old[n].love), [], n);
  }
  // 8 號「感情裡別只談條件」是挑對象的講法，第二十五輪一起換（tests/old-work-sihua.test.js）
  assert.deepEqual(Object.keys(LIFEPATH_DETAIL).filter((n) => old[n].love !== LIFEPATH_DETAIL[n].love), ['3', '8']);
  assert.match(old[3].love, /^浪漫有趣/);

  for (const t of BLOOD_TYPES) {
    assert.deepEqual(bloodFor(t), BLOOD[t]);
    assert.deepEqual(bloodFor(t, 'work'), BLOOD[t]);
    const y = bloodFor(t, 'young');
    const o = bloodFor(t, 'old');
    for (const k of Object.keys(BLOOD[t])) {
      if (!(t === 'O' && k === 'advice')) assert.deepEqual(y[k], BLOOD[t][k], `${t} 孩子 ${k}`);
      if (!(t === 'O' && k === 'love')) assert.deepEqual(o[k], BLOOD[t][k], `${t} 長輩 ${k}`);
    }
    assert.doesNotMatch(o.love, PURSUE, t);
    assert.doesNotMatch(y.advice, /授權/, t);
    assert.deepEqual(voiceProblems(o.love), [], t);
    assert.deepEqual(voiceProblems(y.advice), [], t);
  }
  assert.notEqual(bloodFor('O', 'old').love, BLOOD.O.love);
  assert.match(bloodFor('O', 'old').love, /^熱情、保護慾強/);
  assert.notEqual(bloodFor('O', 'young').advice, BLOOD.O.advice);
  assert.match(bloodFor('O', 'young').advice, /傾聽/);
  // 沒填或不是四種血型：沒有這一行（綜合解讀、血型工具都靠它判斷）
  assert.equal(bloodFor('X'), null);
  assert.equal(bloodFor(undefined, 'old'), null);
  assert.equal(bloodFor('', 'young'), null);
});

test('綜合解讀感情區：舅公（76 歲）的金星、第七宮、主命數、血型照長輩講；同一張盤在 1990 年看（40 歲）照大人講', () => {
  const { R: old } = chartOf(JIUGONG, '男', TODAY, 'O');
  const { R: adult } = chartOf(JIUGONG, '男', AT_1990, 'O');
  const o = areaTexts(old, 'love');
  const a = areaTexts(adult, 'love');
  assert.ok(o.includes('金星牡羊座（愛的方式）：喜歡直接、熱烈的感情，對在乎的人很主動。'), o.join('\n'));
  assert.ok(o.includes('第七宮（伴侶）在摩羯座：和「有責任感、目標明確，越老越有成就」的人最合得來。'), o.join('\n'));
  assert.ok(o.includes('浪漫有趣，喜歡生活裡有人一起玩、一起找樂子。'), o.join('\n'));
  assert.ok(o.includes('熱情、保護慾強，對在乎的人會主動付出；也要留空間讓對方表達意見。'), o.join('\n'));
  for (const t of o) assert.doesNotMatch(t, OLD_BEFORE, t);
  assert.ok(a.includes('金星牡羊座（愛的方式）：喜歡直接、熱烈的感情，追求時很主動。'), a.join('\n'));
  assert.ok(a.includes('第七宮（伴侶）在摩羯座：容易被「有責任感、目標明確，越老越有成就」的人吸引。'), a.join('\n'));
  assert.ok(a.includes('浪漫有趣，需要能一起玩的伴侶。'), a.join('\n'));
  assert.ok(a.includes('熱情、保護慾強、會主動追；也要留空間讓對方表達意見。'), a.join('\n'));
  // 判斷照算：兩個年紀的第一行特質（哪幾個系統一致）一樣
  assert.deepEqual(old.traits.map((t) => t.tag), adult.traits.map((t) => t.tag));
});

test('人生專題感情：舅公的金星那一句照長輩講，1990 年看照大人講；愛的方式判斷一樣', () => {
  const venusOf = (C) => buildTopic('love', C, { name: '舅公' }).points.find((p) => /金星（代表愛情和品味的行星）在牡羊座/.test(p.because));
  const o = venusOf(chartOf(JIUGONG, '男', TODAY).C);
  const a = venusOf(chartOf(JIUGONG, '男', AT_1990).C);
  assert.match(o.because, /在牡羊座：喜歡直接、熱烈的感情，對在乎的人很主動。/);
  assert.doesNotMatch(o.because, OLD_BEFORE);
  assert.match(a.because, /在牡羊座：喜歡直接、熱烈的感情，追求時很主動。/);
  // 斷語（哪一型）不變：只有括號裡的那一句換講法
  assert.equal(o.claim, a.claim);
});

test('綜合解讀事業區紫微：阿公（78 歲）的四化講「手上的工作與活動」，和感情區同一句；1990 年看照大人講；星的白話照列', () => {
  const { R: old } = chartOf(GONG, '男', TODAY);
  const { R: adult } = chartOf(GONG, '男', AT_1990);
  const o = areaLine(old, 'career', '紫微', /^官祿/);
  const a = areaLine(adult, 'career', '紫微', /^官祿/);
  const STARS = '官祿有天機（化忌）、太陰（化權）：適合企劃、幕僚、技術與需要動腦的工作。適合房地產、財務、設計、照護與幕後工作。';
  assert.ok(o.startsWith(STARS), o);
  assert.ok(a.startsWith(STARS), a);
  assert.match(o, /化忌在官祿：手上的工作與活動容易牽掛、執著或卡關/);
  assert.match(o, /化權在官祿：手上的工作與活動/);
  assert.doesNotMatch(o, /事業與工作/);
  assert.match(a, /化忌在官祿：事業與工作容易牽掛、執著或卡關/);
  // 感情區借官祿的星，四化留在官祿：同一頁講同一句
  const love = areaLine(old, 'love', '紫微', /^夫妻/);
  assert.match(love, /化忌在官祿：手上的工作與活動容易牽掛、執著或卡關/);
  // 孩子這一區講將來的工作，照大人的原句
  const kid = chartOf(inputOf(2011, 9, 9, 8), '女').R;
  for (const t of areaTexts(kid, 'career')) assert.doesNotMatch(t, /手上的工作與活動|讀書與學業/, t);
});

test('掃 120 個虛構長輩（1936–1966 年生，四種血型輪流）：綜合解讀感情區、事業區紫微、人生專題感情都不寫追求或找伴侶的話，而且真的掃到換講法的地方', () => {
  let seed = 24;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const seen = new Set();
  let checked = 0;
  for (let i = 0; i < 120; i += 1) {
    const y = 1936 + rnd(31);
    const g = i % 2 ? '男' : '女';
    const I = inputOf(y, 1 + rnd(12), 1 + rnd(28), rnd(24), rnd(60));
    // 夏令時間跳過的時刻（例如 1951/5/1 00:20）在當地不存在，表單本來就不收
    if (!buildNatal(I).ok) continue;
    checked += 1;
    const { R, C } = chartOf(I, g, TODAY, BLOOD_TYPES[i % 4]);
    assert.equal(C.life, 'old', String(y));
    const love = areaTexts(R, 'love');
    const topic = buildTopic('love', C, { name: '阿嬤' }).points.map((p) => p.because);
    const career = areaTexts(R, 'career');
    for (const t of [...love, ...topic]) assert.doesNotMatch(t, OLD_BEFORE, `${y}：${t}`);
    for (const t of career) assert.doesNotMatch(t, /在官祿：事業與工作/, `${y}：${t}`);
    const all = [...love, ...topic, ...career].join('\n');
    for (const [k, re] of Object.entries({ venus: /對在乎的人很主動|聊得來比什麼都重要|對在乎的人很大方|像朋友一樣的相處/, desc: /的人最合得來/, lp: /一起找樂子/, blood: /對在乎的人會主動付出/, career: /在官祿：手上的工作與活動/ })) {
      if (re.test(all)) seen.add(k);
    }
  }
  // 沒掃到換講法的地方，上面的檢查就是空的
  assert.ok(checked >= 110, String(checked));
  assert.deepEqual([...seen].sort(), ['blood', 'career', 'desc', 'lp', 'venus']);
});
