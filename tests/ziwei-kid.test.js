// 紫微看孩子（未滿 18 歲）：宮管的事、宮位說明、大限重點、生年四化、今年流年、流月流日、老師卡，
// 改講孩子現在會碰到的事；判斷（順不順、哪一宮、哪一步大限）不變，大人的講法不變。離線可跑。
// 2026-12-17 用虛構的小寶（2020/5/5 10:00 男，6 歲）、小安（2011/9/9 08:00 女，15 歲）重現：老師卡「錢是福氣，出外發展是功課／
// 多投入在錢」「2026 年（6 歲）家和不動產要多花心力／買房、裝修多比較、多看合約」「現在這十年（虛歲 6–15 歲）…重心放在
// 自我定位與個人發展：適合確立方向、建立個人品牌」，大限「16–25 歲 父母大限：長輩、上司與文書…和主管與制度打交道」。

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei, flowMonthRange } from '../js/core/ziwei.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { mingPatterns, sanFang } from '../js/core/ziwei-pattern.js';
import { ziweiMaster, decadeClosing } from '../js/core/master-texts.js';
import { flowReading } from '../js/core/ziwei-flow.js';
import { PALACE_TEXT, PALACE_DOMAIN, DECADE_FOCUS, palaceDomain, palaceText, decadeFocus } from '../js/core/reading-texts.js';
import { lifeAt } from '../js/core/age.js';
import { buildCareer } from '../js/core/career.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 16 };
// 孩子不會碰到的大人的事（宮管的事、做法、大限重點都不能出現）
const ADULT = /重要的決定|買房|裝修|合約|事業|上司|主管|借錢|作保|擔保|換工作|個人品牌|存款|存糧|不動產|下屬|部屬|同事|合作對象|合夥|升遷|創業|投資|出差|外派|客戶|賺錢|收入|伴侶|婚姻|桃花|現金流|財庫|置產|大事/;
// 「為什麼」和細節引的是命宮主星本來的意思（一輩子的個性），不算叫孩子去做；只擋大人的做法和處境。
// 格局（第十九輪）、12 宮放大說明的雙星組合（第二十輪）已改成孩子的講法，不再寫「適合公職…比冒險創業更有利」「賺錢與守財能力都強」
const ADULT_DO = /買房|裝修|合約|上司|主管|借錢|作保|擔保|換工作|個人品牌|存款|存糧|不動產|下屬|部屬|同事|合作對象|升遷|客戶|現金流|財庫|置產/;
const chart = (date, h, gender) => buildZiwei({ date, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null }, { gender, at: TODAY, flows: flowMonthRange(TODAY) });
const jiOf = (list) => { const x = (list || []).find((m) => m.mutagen === '化忌'); return x ? { star: x.star, palace: x.palace } : null; };
/** 畫面上的紫微老師卡（destiny.js drawZiwei 同一套參數） */
const masterOf = (z, S, birthYear, life) => ziweiMaster({
  name: '小寶', natalJi: jiOf(S.mutagens), yearJi: S.year ? jiOf(S.year.mutagens) : null, year: TODAY.y, summary: S,
  mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(z, { life })[0] || null, birthYear, life,
});
/** 不打開就看得到的字和做法（斷語、結論、怎麼做、叮嚀） */
const visible = (m) => [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.so])].filter(Boolean);
/** 打開「看完整解讀」才看到的為什麼和細節（身宮那句第十九輪也換成孩子的講法，一起檢查） */
const reasons = (m) => [...m.points.map((p) => p.because), ...m.why.map((w) => w.text)].filter(Boolean);
/** 孩子版：看得到的不寫大人的事，為什麼裡不寫大人的做法 */
const kidOk = (m, label) => {
  for (const t of visible(m)) assert.doesNotMatch(t, ADULT, `${label}：${t}`);
  for (const t of reasons(m)) assert.doesNotMatch(t, ADULT_DO, `${label}：${t}`);
};

test('宮管的事、宮位說明：孩子版不寫大人的事（感情講明是長大以後）；上班年紀照原本的說法（長輩見 ziwei-old.test.js）', () => {
  // 第十九輪長輩的兄弟、子女、財帛、交友、官祿、父母也換了講法，第二十三輪加夫妻；其他宮長輩照原本的說法
  const OLD_CHANGED = ['兄弟', '夫妻', '子女', '財帛', '僕役', '官祿', '父母'];
  for (const p of Object.keys(PALACE_DOMAIN)) {
    assert.equal(palaceText(p), PALACE_TEXT[p], `${p} 預設`);
    assert.equal(palaceText(p, 'work'), PALACE_TEXT[p], `${p} 上班年紀`);
    if (!OLD_CHANGED.includes(p)) assert.equal(palaceText(p, 'old'), PALACE_TEXT[p], `${p} 長輩`);
    const d = palaceDomain(p, 'young');
    assert.doesNotMatch(d, ADULT, `${p}：${d}`);
    const t = palaceText(p, 'young');
    if (p === '夫妻') assert.match(t, /長大以後/, t);
    else assert.doesNotMatch(t, ADULT, `${p}：${t}`);
  }
  // 真的換成孩子的講法（不是原樣過關）：財帛、官祿、田宅、父母、子女、夫妻
  for (const p of ['財帛', '官祿', '田宅', '父母', '子女', '夫妻']) {
    assert.notEqual(palaceDomain(p, 'young'), PALACE_DOMAIN[p], p);
    assert.notEqual(palaceText(p, 'young'), PALACE_TEXT[p], p);
  }
  assert.equal(palaceDomain('官祿', 'young'), '讀書與學業');
  assert.equal(palaceDomain('官祿'), '事業與工作');
});

test('大限重點：實歲 18 歲以前開始的大限（第一、二步）講孩子的事，之後照原本的說法', () => {
  for (const p of Object.keys(DECADE_FOCUS)) {
    for (const from of [2, 3, 6, 12, 14, 16]) {
      const f = decadeFocus(p, from);
      assert.doesNotMatch(f, ADULT, `${p} 虛歲 ${from} 起：${f}`);
      assert.notEqual(f, DECADE_FOCUS[p], `${p} 虛歲 ${from} 起`);
      assert.deepEqual(voiceProblems(f), [], f);
    }
    // 虛歲 61 歲起（實歲 60）是長輩的講法（第十九輪，見 ziwei-old.test.js），這裡看到虛歲 60 歲起為止
    for (const from of [22, 26, 36, 56, 60]) assert.equal(decadeFocus(p, from), DECADE_FOCUS[p], `${p} 虛歲 ${from} 起`);
  }
});

test('紫微重點看孩子：生年四化、大限、今年流年改講孩子的事；宮位、順不順、哪一步大限都和大人版一樣', () => {
  for (const [label, date, h, gender] of [['小寶', { y: 2020, m: 5, d: 5 }, 10, '男'], ['小安', { y: 2011, m: 9, d: 9 }, 8, '女']]) {
    const z = chart(date, h, gender);
    assert.equal(lifeAt(date.y, TODAY.y), 'young');
    const K = ziweiSummary(z, { life: 'young' });
    const A = ziweiSummary(z);
    for (const m of K.mutagens) assert.doesNotMatch(m.text, ADULT, `${label} ${m.text}`);
    for (const d of K.decades.filter((x) => x.from <= 16)) assert.doesNotMatch(d.focus, ADULT, `${label} ${d.from}–${d.to}：${d.focus}`);
    assert.doesNotMatch(K.year.domain, ADULT, `${label} 今年：${K.year.domain}`);
    // 判斷不變：只換講法。命宮看的是坐哪幾顆星、是不是借對宮；那一句白話第二十一輪起照年紀講
    // （小安「欲望也強，懂得享受」改「想要的東西多，也很會玩」，講法另在 ziwei-star-life.test.js 檢查）
    const shape = (S) => ({ m: S.mutagens.map((x) => [x.mutagen, x.star, x.palace]), d: S.decades.map((x) => [x.palace, x.from, x.to, x.tone, x.current]), s: S.strong, w: S.weak, y: S.year.palace, ming: [S.ming.stars, S.ming.borrowed] });
    assert.deepEqual(shape(K), shape(A), label);
    // 大人（work）和沒給 life 一樣
    assert.deepEqual(ziweiSummary(z, { life: 'work' }), A, label);
  }
});

test('紫微老師卡看孩子：做法講孩子現在做得到的事，不寫買房、上司、借錢作保、建立個人品牌；判斷不變、口吻檢查照過', () => {
  // 小寶（重現的那張）：福氣和功課、今年要多花心力、現在這十年
  const z = chart({ y: 2020, m: 5, d: 5 }, 10, '男');
  const K = masterOf(z, ziweiSummary(z, { life: 'young' }), 2020, 'young');
  const A = masterOf(z, ziweiSummary(z), 2020, 'work');
  const claims = K.points.map((p) => p.claim);
  assert.ok(claims.includes('金錢觀念是福氣，出外是功課'), claims.join('／'));
  assert.ok(claims.includes('2026 年（6 歲）家裡的事要多花心力'), claims.join('／'));
  assert.match(K.points.find((p) => p.claim.startsWith('現在這十年')).so, /^重心放在自己的個性和習慣/);
  kidOk(K, '小寶');
  assert.deepEqual(lintMaster(K, { birthYear: 2020, year: TODAY.y }), []);
  assert.deepEqual(K.points.map((p) => [p.tone, !!p.inVerdict]), A.points.map((p) => [p.tone, !!p.inVerdict]));
  // 大人：和沒給 life 一樣（原本的說法）
  assert.deepEqual(masterOf(z, ziweiSummary(z), 2020, undefined), A);
  assert.ok(A.points.some((p) => /買房/.test(p.so)), '大人版照舊（拿來對照孩子版真的換了）');

  // 2009～2024 年出生（2026 年 2～17 歲）各種盤：福氣、功課、強弱宮、大限、今年的化忌落在各宮都走得到
  const seenJi = new Set();
  const seenYearJi = new Set();
  let skipped = 0;
  for (let y = 2009; y <= 2024; y += 1) {
    for (const [k, h] of [1, 9, 17].entries()) {
      const date = { y, m: 1 + ((y + k * 5) % 12), d: 1 + ((y * 7 + k * 11) % 28) };
      const gender = (y + k) % 2 ? '男' : '女';
      const zz = chart(date, h, gender);
      const S = ziweiSummary(zz, { life: 'young' });
      const mk = masterOf(zz, S, y, 'young');
      const ma = masterOf(zz, ziweiSummary(zz), y, 'work');
      const label = `${y}/${date.m}/${date.d} ${h} 時 ${gender}`;
      kidOk(mk, label);
      assert.deepEqual(lintMaster(mk, { birthYear: y, year: TODAY.y }), [], label);
      // 大人版的口吻檢查也照過（命宮坐七殺的盤以前斷語寫「命宮坐七殺」，七殺在八字是術語）
      assert.deepEqual(lintMaster(ma, { birthYear: y, year: TODAY.y }), [], `${label} 大人版`);
      const nj = jiOf(S.mutagens);
      const yj = jiOf(S.year.mutagens);
      if (nj) seenJi.add(nj.palace);
      if (yj) seenYearJi.add(yj.palace);
      // 今年的化忌在夫妻宮：講的是感情，孩子這一年不列；其他照大人版一樣的判斷
      const drop = yj && yj.palace === '夫妻' ? 1 : 0;
      skipped += drop;
      assert.deepEqual(mk.points.map((p) => p.tone), ma.points.map((p) => p.tone).slice(0, ma.points.length - drop), label);
    }
  }
  assert.ok(seenJi.size >= 8, `生年化忌走到的宮太少：${[...seenJi].join('、')}`);
  assert.ok(seenYearJi.has('夫妻') && skipped > 0, `今年化忌在夫妻宮的盤沒有走到：${[...seenYearJi].join('、')}`);
  // 沒有紫微重點時（只有化忌）：斷語也講孩子的做法
  const only = ziweiMaster({ natalJi: { star: '武曲', palace: '田宅' }, yearJi: { star: '廉貞', palace: '官祿' }, year: 2026, birthYear: 2020, life: 'young' });
  kidOk(only, '只有化忌');
  assert.deepEqual(lintMaster(only, { birthYear: 2020, year: 2026 }), []);
  assert.equal(ziweiMaster({ yearJi: { star: '廉貞', palace: '夫妻' }, year: 2026, birthYear: 2020, life: 'young' }).points.length, 0);
});

test('紫微叮嚀看孩子：不講存款、大事、存糧；現在順、辛苦、平平，後面接什麼運都講得通', () => {
  const D = (tone, from) => ({ palace: '命宮', from, to: from + 9, tone, focus: '', current: false });
  for (const cur of ['good', 'bad', 'mid']) {
    for (const next of ['good', 'bad', 'mid', null]) {
      for (const after of ['good', 'bad', 'mid']) {
        const decades = [{ ...D(cur, 6), current: true }, ...(next ? [D(next, 16), D(after, 26)] : [])];
        const kid = decadeClosing(decades, { young: true });
        assert.ok(kid, `${cur}→${next}→${after}`);
        assert.doesNotMatch(kid, /存款|存糧|大事|到老|拼一下/, `${cur}→${next}→${after}：${kid}`);
        assert.deepEqual(voiceProblems(kid), [], kid);
        // 大人照原本的說法
        assert.equal(decadeClosing(decades, { young: false }), decadeClosing(decades), `${cur}→${next}→${after}`);
      }
    }
  }
});

test('紫微流月流日看孩子：宮管的事改孩子的講法，感情宮講明是長大以後的事；順不順、走到哪一宮不變', () => {
  const z = chart({ y: 2020, m: 5, d: 5 }, 10, '男');
  const flows = [...z.flows.months, ...z.flows.days];
  let love = 0;
  for (const f of flows) {
    const k = flowReading(z, f, { unit: '這段時間', life: 'young' });
    const a = flowReading(z, f, { unit: '這段時間' });
    assert.deepEqual([k.palace, k.tone, k.reason, k.mutagens.map((m) => [m.mutagen, m.star, m.palace])], [a.palace, a.tone, a.reason, a.mutagens.map((m) => [m.mutagen, m.star, m.palace])]);
    for (const t of [k.focus, ...k.mutagens.map((m) => m.text)]) {
      assert.doesNotMatch(t, ADULT, t);
      assert.doesNotMatch(t, /工作/, t);
    }
    for (const m of k.mutagens.filter((x) => x.palace === '夫妻')) { love += 1; assert.match(m.text, /長大以後/, m.text); }
    // 大人照原本的說法
    assert.equal(a.focus, `${a.domain}的事比較有感。`);
  }
  assert.ok(love > 0, '這個月沒有四化落在夫妻宮的日子，測不到感情那一句');
  // 流月、流日的命宮走到夫妻宮：孩子講明是長大以後的事
  const at = { ...flows[0], index: z.palaces.find((p) => p.name === '夫妻').index };
  assert.match(flowReading(z, at, { life: 'young' }).focus, /長大以後/);
});

test('還沒走第一步大限（童限）：不把別的宮標成「現在這十年」，叮嚀從第一步大限講起', () => {
  // 2023/8/22 01:00 男：火六局，第一步大限虛歲 6 歲起；2026 年虛歲 4 歲，iztro 的大限是童限那一宮（四歲看夫妻宮，26–35 歲那步）
  const z = chart({ y: 2023, m: 8, d: 22 }, 1, '男');
  assert.equal(z.horoscope.age, 4);
  const S = ziweiSummary(z, { life: 'young' });
  assert.equal(S.decades[0].from, 6);
  assert.equal(S.decades.filter((d) => d.current).length, 0, S.decades.filter((d) => d.current).map((d) => `${d.from}–${d.to}`).join('、'));
  assert.deepEqual(S.preDecade, { age: 4, first: 6 });
  const m = masterOf(z, S, 2023, 'young');
  assert.ok(!m.points.some((p) => p.claim.startsWith('現在這十年')), m.points.map((p) => p.claim).join('／'));
  assert.match(m.closing, /^虛歲 \d+–\d+ 歲這 \d+ 年|^大運起伏不大/, m.closing);
  assert.deepEqual(lintMaster(m, { birthYear: 2023, year: TODAY.y }), []);
  // 走進第一步大限以後照常標現在（小寶：虛歲 7 歲在 6–15 歲那步）
  const k = ziweiSummary(chart({ y: 2020, m: 5, d: 5 }, 10, '男'), { life: 'young' });
  assert.deepEqual(k.decades.filter((d) => d.current).map((d) => [d.from, d.to]), [[6, 15]]);
  assert.equal(k.preDecade, null);
});

test('工作與未來方向的紫微大限：童限不標成現在，下一步是第一步大限；小時候那步講孩子的事，和紫微工具同一句', () => {
  const future = (date, h, gender) => buildCareer({ ziwei: chart(date, h, gender), birth: date, today: TODAY, lifePathNumber: 5 }).future.decade;
  // 2023/8/22 01:00 男：虛歲 4 歲還在童限，以前會寫「現在大限（虛歲 26–35 歲）」。下一步從虛歲 6 歲起，講給現在未滿 6 歲的孩子聽，
  // 照學齡前的講法（2027-01-02，和紫微工具同一句）
  const pre = future({ y: 2023, m: 8, d: 22 }, 1, '男');
  assert.equal(pre.current, null);
  assert.equal(pre.next.ages, '虛歲 6–15 歲');
  assert.equal(pre.next.focus, decadeFocus(pre.next.palace, 6, 'tot'));
  const pz = ziweiSummary(chart({ y: 2023, m: 8, d: 22 }, 1, '男'), { life: 'tot' });
  assert.equal(pre.next.focus, pz.decades[0].focus);
  assert.doesNotMatch(pre.next.focus, ADULT);
  assert.equal(totBad(pre.next.focus), null, pre.next.focus);
  // 小寶：現在那步（6–15 歲）和紫微工具標的同一宮、同一句孩子的講法
  const z = chart({ y: 2020, m: 5, d: 5 }, 10, '男');
  const kid = future({ y: 2020, m: 5, d: 5 }, 10, '男');
  const S = ziweiSummary(z, { life: 'young' });
  const cur = S.decades.find((d) => d.current);
  assert.deepEqual([kid.current.palace, kid.current.ages, kid.current.focus], [cur.palace, `虛歲 ${cur.from}–${cur.to} 歲`, cur.focus]);
  assert.doesNotMatch(kid.current.focus, ADULT);
  // 王小明（36 歲）：現在那步照大人的講法
  const me = future({ y: 1990, m: 8, d: 15 }, 6, '男');
  assert.equal(me.current.focus, DECADE_FOCUS[me.current.palace]);
});

test('紫微流月流日看長輩（第十七輪）：官祿宮講手上的事，不寫工作和事業、上司、桃花；順不順、走到哪一宮不變，大人照舊', () => {
  // 虛構的阿嬤（1945/2/2 07:00 女，81 歲）：改之前流年寫「化祿（太陽）在官祿宮：工作和事業這方面比較順」
  const z = chart({ y: 1945, m: 2, d: 2 }, 7, '女');
  const flows = [...z.flows.months, ...z.flows.days];
  const seen = new Set();
  for (const f of flows) {
    const o = flowReading(z, f, { unit: '這段時間', life: 'old' });
    const a = flowReading(z, f, { unit: '這段時間' });
    assert.deepEqual([o.palace, o.tone, o.reason, o.mutagens.map((m) => [m.mutagen, m.star, m.palace])], [a.palace, a.tone, a.reason, a.mutagens.map((m) => [m.mutagen, m.star, m.palace])]);
    for (const t of [o.focus, ...o.mutagens.map((m) => m.text)]) assert.doesNotMatch(t, /工作|事業|上司|桃花|合夥|同事/, t);
    for (const m of o.mutagens) seen.add(m.palace);
  }
  assert.ok(['官祿', '父母', '子女', '兄弟'].some((p) => seen.has(p)), `四化落的宮：${[...seen].join('、')}`);
  // 這段時間的命宮走到官祿宮：長輩講手上的事，大人照原本的
  const at = { ...flows[0], index: z.palaces.find((p) => p.name === '官祿').index };
  // 「手上的事」後面不再接「的事」（改之前是「手上的事的事比較有感。」）
  assert.equal(flowReading(z, at, { life: 'old' }).focus, '手上的事比較有感。');
  assert.equal(flowReading(z, at).focus, '工作和事業的事比較有感。');
  // 十二宮都走一次、三個年紀段都看：不會組出「的事的事」
  for (const p of z.palaces) {
    for (const life of ['tot', 'young', 'work', 'old']) {
      const r = flowReading(z, { ...flows[0], index: p.index }, { life });
      assert.doesNotMatch(r.focus, /的事的事/, `${life} ${p.name}：${r.focus}`);
    }
  }
});

test('子女宮看孩子講學弟妹和才藝，不講「晚輩」：宮管的事、宮位說明、老師卡、流月流日同一套講法；大人、長輩照舊（第十八輪）', () => {
  // 2026-12-18 第十八輪（虛構的小寶，6 歲）：流日「這一天的命宮走到本命子女宮：晚輩和創作的事比較有感」、
  // 老師卡「晚輩和創作是這一生最要用心的功課」。「晚輩」是大人講比自己小一輩的人，六歲的孩子講學弟妹
  assert.equal(palaceDomain('子女', 'young'), '學弟妹、創作與才藝');
  assert.equal(palaceText('子女', 'young'), '學弟妹這些比自己小的孩子，也看創作與才藝；子女是長大以後的事。');
  for (const life of [undefined, 'work']) {
    assert.equal(palaceDomain('子女', life), PALACE_DOMAIN.子女, String(life));
    assert.equal(palaceText('子女', life), PALACE_TEXT.子女, String(life));
  }
  // 長輩第十九輪換成子女、孫子（不寫學生、桃花）
  assert.equal(palaceDomain('子女', 'old'), '子女、孫子與晚輩');
  assert.equal(palaceText('子女', 'old'), '子女、孫子和晚輩，也看創作。');
  // 老師卡：生年、今年的化忌都在子女宮
  const ji = (life) => ziweiMaster({ name: '小寶', natalJi: { star: '太陽', palace: '子女' }, yearJi: { star: '武曲', palace: '子女' }, year: 2026, birthYear: 2020, life }).points.map((p) => p.claim);
  assert.deepEqual(ji('young'), ['學弟妹和才藝是這一生最要用心的功課', '2026 年（6 歲）學弟妹和才藝要多花心力']);
  assert.deepEqual(ji('work'), ['子女和晚輩是這一生最要用心的功課', '2026 年（6 歲）子女和晚輩要多花心力']);
  // 流月流日：命宮走到子女宮
  const z = chart({ y: 2020, m: 5, d: 5 }, 10, '男');
  const at = { ...z.flows.days[0], index: z.palaces.find((p) => p.name === '子女').index };
  assert.equal(flowReading(z, at, { life: 'young' }).focus, '學弟妹和才藝的事比較有感。');
  assert.equal(flowReading(z, at).focus, '子女、晚輩和桃花的事比較有感。');
  assert.equal(flowReading(z, at, { life: 'old' }).focus, '子女和晚輩的事比較有感。');
  // 整個月的流月流日：孩子看得到的字都沒有「晚輩」，而且真的掃到四化落在子女宮
  let seen = 0;
  for (const f of [...z.flows.months, ...z.flows.days]) {
    const k = flowReading(z, f, { life: 'young' });
    for (const t of [k.focus, ...k.mutagens.map((m) => m.text)]) assert.doesNotMatch(t, /晚輩/, t);
    seen += k.mutagens.filter((m) => m.palace === '子女').length;
  }
  assert.ok(seen > 0, '這個月沒有四化落在子女宮的日子');
});

test('今年和出生的化忌同一宮：孩子講卡住找家人、老師商量，長輩講和家人商量，不講「重要的決定多留緩衝」；大人照舊（第十九輪）', () => {
  // 2026-12-18 第十九輪掃 2009～2024 年出生的盤：孩子的老師卡寫「和一生的功課是同一件事：今年加倍用心，重要的決定多留緩衝。」
  const so = (life) => ziweiMaster({ name: '小寶', natalJi: { star: '太陽', palace: '官祿' }, yearJi: { star: '武曲', palace: '官祿' }, year: 2026, birthYear: 2020, life }).points.at(-1).so;
  assert.equal(so('young'), '和一生的功課是同一件事：今年加倍用心，卡住就找家人、老師商量。');
  assert.equal(so('old'), '和一生的功課是同一件事：今年加倍用心，重要的決定和家人商量。');
  assert.equal(so('work'), '和一生的功課是同一件事：今年加倍用心，重要的決定多留緩衝。');
  assert.equal(so(undefined), so('work'));
  for (const life of ['tot', 'young', 'old', 'work']) assert.deepEqual(voiceProblems(so(life)), [], life);
});

test('身宮看孩子：講長大以後和現在做得到的事，不寫「中年以後」「事業心重」；身宮在哪一宮不變（第十九輪）', () => {
  // 身宮看出生的時辰：寅申在官祿、卯酉在遷移、辰戌在財帛、巳亥在夫妻（以前這四句都是大人的講法）；午時在命宮、未時在福德照舊
  const seen = new Set();
  for (let y = 2009; y <= 2024; y += 3) {
    for (const h of [3, 5, 7, 9, 11, 13]) {
      const z = chart({ y, m: 1 + (y % 12), d: 3 + (h % 25) }, h, (y + h) % 2 ? '男' : '女');
      const K = ziweiSummary(z, { life: 'young' });
      const A = ziweiSummary(z);
      assert.equal(K.body.palace, A.body.palace);
      if (['夫妻', '財帛', '遷移', '官祿'].includes(K.body.palace)) {
        seen.add(K.body.palace);
        assert.notEqual(K.body.text, A.body.text, K.body.palace);
        assert.doesNotMatch(K.body.text, /中年以後|事業心|工作是|外地發展/, K.body.text);
      } else assert.equal(K.body.text, A.body.text, K.body.palace);
    }
  }
  assert.deepEqual([...seen].sort(), ['夫妻', '官祿', '財帛', '遷移'].sort());
});
