// 紫微看長輩（六十歲以上）：宮管的事、宮位說明、大限重點、生年四化、今年流年、身宮、命宮格局、老師卡的做法和叮嚀，
// 改講長輩現在會碰到的事；判斷（順不順、哪一宮、哪一步大限、哪個格局）不變，大人的講法不變。離線可跑。
// 2026-12-18 第十九輪用虛構的阿嬤（1945/2/2 07:00 女，81 歲）、媽媽（1962/11/20 09:00 女，64 歲）重現：老師卡
// 「長輩和上司是福氣，出外發展是功課」「重心放在人脈與團隊：朋友、客戶、下屬的品質決定成果」「這步好運走得長：想做的大事趁現在做，
// 拼一下就有成果」、身宮「中年以後的重心在賺錢和理財」、大限「出差、外派、搬家、換跑道」「事業衝刺：升遷、創業」「買房置產」、
// 宮位說明「朋友、部屬與人脈」「事業、工作與學業」「父母長輩、上司，也看文書與證照」「子女、晚輩、學生，也看創作與桃花」。

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei, flowMonthRange } from '../js/core/ziwei.js';
import { ziweiSummary, BODY_PALACE_TEXT } from '../js/core/ziwei-summary.js';
import { mingPatterns, sanFang, PATTERN_TEXT } from '../js/core/ziwei-pattern.js';
import { ziweiMaster, decadeClosing, yunClosing } from '../js/core/master-texts.js';
import { PALACE_TEXT, PALACE_DOMAIN, DECADE_FOCUS, palaceDomain, palaceText, decadeFocus, mutagenIn } from '../js/core/reading-texts.js';
import { lifeAt, OLD_AGE } from '../js/core/age.js';
import { buildCareer } from '../js/core/career.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 18 };
// 長輩看得到的字（斷語、結論、怎麼做、叮嚀、大限重點）不寫上班族、求學、衝事業的事
const WORK = /升遷|主管|上司|同事|部屬|下屬|客戶|創業|加薪|跳槽|轉職|業績|出差|外派|換跑道|換工作|個人品牌|職場|上班|事業|證照|公職|內勤|業務|外勤|桃花|學業|考試|升學|自動扣款|拼一下|大事|衝刺|存糧|到老|合作夥伴|合夥|現金流|買房|置產|賺錢|到處試|做深|前程/;
// 「為什麼」和細節：引格局、四化本來的意思，但不叫長輩去做上班族的事、不把宮講成上司和部屬
const WORK_DO = /升遷|主管|上司|同事|部屬|下屬|客戶|創業|加薪|跳槽|轉職|業績|出差|外派|換跑道|換工作|個人品牌|職場|上班|證照|公職|內勤|業務|外勤|桃花|學業|考試|升學|自動扣款|現金流|合夥|合作夥伴|累積實力|長期目標/;
const chart = (date, h, gender) => buildZiwei({ date, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null }, { gender, at: TODAY, flows: flowMonthRange(TODAY) });
const jiOf = (list) => { const x = (list || []).find((m) => m.mutagen === '化忌'); return x ? { star: x.star, palace: x.palace } : null; };
/** 畫面上的紫微老師卡（destiny.js 同一套參數：格局也照年紀講） */
const masterOf = (z, S, birthYear, life, name = '阿嬤') => ziweiMaster({
  name, natalJi: jiOf(S.mutagens), yearJi: S.year ? jiOf(S.year.mutagens) : null, year: TODAY.y, summary: S,
  mingTone: sanFang(z, z.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(z, { life })[0] || null, birthYear, life,
});
const visible = (m) => [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.so])].filter(Boolean);
const reasons = (m) => [...m.points.map((p) => p.because), ...m.why.map((w) => w.text)].filter(Boolean);
const oldOk = (m, label) => {
  for (const t of visible(m)) assert.doesNotMatch(t, WORK, `${label}：${t}`);
  for (const t of reasons(m)) assert.doesNotMatch(t, WORK_DO, `${label}：${t}`);
};
const AMA = [{ y: 1945, m: 2, d: 2 }, 7, '女'];
const MOM = [{ y: 1962, m: 11, d: 20 }, 9, '女'];

test('年紀段：六十歲（實歲）起算長輩，和 lifeAt 同一條線', () => {
  assert.equal(OLD_AGE, 60);
  assert.equal(lifeAt(1966, 2026), 'old');
  assert.equal(lifeAt(1967, 2026), 'work');
});

test('宮管的事、宮位說明看長輩：子女、財帛、官祿、父母換講法，不寫上司、部屬、桃花、證照、學業、賺錢、挑對象；其他宮和大人一樣', () => {
  // 夫妻宮的說明第二十三輪起也換（不講「喜歡什麼樣的人」，見 love-old.test.js）
  const CHANGED = ['兄弟', '夫妻', '子女', '財帛', '僕役', '官祿', '父母'];
  for (const p of Object.keys(PALACE_DOMAIN)) {
    const d = palaceDomain(p, 'old');
    const t = palaceText(p, 'old');
    assert.doesNotMatch(d, WORK, `${p}：${d}`);
    assert.doesNotMatch(t, /上司|部屬|下屬|同事|合作夥伴|桃花|證照|學業|學生|賺錢|事業|喜歡什麼樣的人/, `${p}：${t}`);
    assert.deepEqual(voiceProblems(t), [], t);
    if (CHANGED.includes(p)) assert.notEqual(t, PALACE_TEXT[p], `${p} 宮位說明要換`);
    else assert.equal(t, PALACE_TEXT[p], `${p} 宮位說明照大人`);
    // 大人照原本的說法
    assert.equal(palaceDomain(p, 'work'), PALACE_DOMAIN[p], p);
    assert.equal(palaceText(p, 'work'), PALACE_TEXT[p], p);
  }
  for (const p of ['子女', '財帛', '官祿', '父母']) assert.notEqual(palaceDomain(p, 'old'), PALACE_DOMAIN[p], `${p} 宮管的事要換`);
  assert.equal(palaceDomain('官祿', 'old'), '手上的工作與活動');
  assert.equal(palaceDomain('父母', 'old'), '長輩、文書與手續');
  // 四化落在官祿宮：講手上的工作與活動，不講事業與工作
  assert.equal(mutagenIn('化祿', '官祿', 'old'), '化祿在官祿：手上的工作與活動容易有收穫、順利，緣分深。');
  assert.equal(mutagenIn('化祿', '官祿'), '化祿在官祿：事業與工作容易有收穫、順利，緣分深。');
});

test('大限重點：實歲 60 歲以後開始的大限講長輩的事，實歲 59 歲以前開始的照大人；不寫出差、外派、換跑道、升遷、創業、客戶、買房置產', () => {
  for (const p of Object.keys(DECADE_FOCUS)) {
    for (const from of [OLD_AGE + 1, 64, 74, 84, 94]) {
      const f = decadeFocus(p, from);
      assert.doesNotMatch(f, WORK, `${p} 虛歲 ${from} 起：${f}`);
      assert.deepEqual(voiceProblems(f), [], f);
    }
    // 虛歲 60 歲起那步開始時實歲 59：照大人
    for (const from of [26, 46, OLD_AGE]) assert.equal(decadeFocus(p, from), DECADE_FOCUS[p], `${p} 虛歲 ${from} 起`);
  }
  for (const p of ['兄弟', '子女', '財帛', '遷移', '僕役', '官祿', '田宅', '父母', '命宮', '夫妻', '疾厄']) {
    assert.notEqual(decadeFocus(p, 64), DECADE_FOCUS[p], `${p} 要換長輩的講法`);
  }
  assert.equal(decadeFocus('遷移', 62), '出外與環境變動：旅遊、搬家、到外地住的機會多。');
  assert.equal(decadeFocus('遷移', 52), DECADE_FOCUS.遷移);
});

test('紫微重點看長輩：生年四化、60 歲以後的大限、今年流年、身宮不寫上班族的事；判斷和大人版一樣', () => {
  for (const [label, [date, h, gender]] of [['阿嬤', AMA], ['媽媽', MOM]]) {
    const z = chart(date, h, gender);
    assert.equal(lifeAt(date.y, TODAY.y), 'old');
    const O = ziweiSummary(z, { life: 'old' });
    const A = ziweiSummary(z);
    for (const m of O.mutagens) assert.doesNotMatch(m.text, WORK_DO, `${label} ${m.text}`);
    for (const d of O.decades.filter((x) => x.from - 1 >= OLD_AGE)) assert.doesNotMatch(d.focus, WORK, `${label} ${d.from}–${d.to}：${d.focus}`);
    assert.doesNotMatch(O.year.domain, WORK, `${label} 今年：${O.year.domain}`);
    assert.doesNotMatch(O.body.text, /賺錢|事業|工作|外地發展|合作關係|中年以後/, `${label} 身宮：${O.body.text}`);
    const shape = (S) => ({ m: S.mutagens.map((x) => [x.mutagen, x.star, x.palace]), d: S.decades.map((x) => [x.palace, x.from, x.to, x.tone, x.current]), s: S.strong, w: S.weak, y: S.year.palace, ming: S.ming, b: S.body.palace });
    assert.deepEqual(shape(O), shape(A), label);
  }
  // 阿嬤：身宮在財帛宮、今年流年命宮在子女宮
  const S = ziweiSummary(chart(...AMA), { life: 'old' });
  assert.equal(S.body.text, '身宮在財帛宮：重心在守住積蓄、理財，安全感來自財務穩定。');
  assert.equal(S.year.domain, '子女、孫子與晚輩');
  assert.equal(S.decades.find((d) => d.current).focus, '朋友與人脈：身邊來往的朋友影響最大。');
});

test('紫微老師卡看長輩：阿嬤、媽媽重現的句子換掉；判斷不變、口吻檢查照過', () => {
  const z = chart(...AMA);
  const O = masterOf(z, ziweiSummary(z, { life: 'old' }), 1945, 'old');
  const A = masterOf(z, ziweiSummary(z), 1945, 'work');
  const claims = O.points.map((p) => p.claim);
  assert.ok(claims.includes('長輩和文件是福氣，出外是功課'), claims.join('／'));
  assert.ok(claims.includes('2026 年（81 歲）長輩和文件要多花心力'), claims.join('／'));
  assert.equal(O.points.find((p) => p.claim.startsWith('現在這十年')).so, '重心放在朋友與人脈：身邊來往的朋友影響最大。');
  assert.equal(O.closing, '這步好運走得長：身體顧好，好運才用得上。');
  assert.ok(O.why.some((w) => w.text === '身宮在財帛宮：重心在守住積蓄、理財，安全感來自財務穩定。'), O.why.map((w) => w.text).join('／'));
  oldOk(O, '阿嬤');
  assert.deepEqual(lintMaster(O, { birthYear: 1945, year: TODAY.y }), []);
  assert.deepEqual(O.points.map((p) => [p.tone, !!p.inVerdict]), A.points.map((p) => [p.tone, !!p.inVerdict]));
  // 大人照舊：和沒給 life 一樣，拿來對照長輩版真的換了
  assert.deepEqual(masterOf(z, ziweiSummary(z), 1945, undefined), A);
  assert.ok(A.points.some((p) => p.claim === '長輩和上司是福氣，出外發展是功課'), '大人版照舊');
  assert.equal(A.closing, '這步好運走得長：想做的大事趁現在做，拼一下就有成果。');

  const zm = chart(...MOM);
  const M = masterOf(zm, ziweiSummary(zm, { life: 'old' }), 1962, 'old', '媽媽');
  assert.equal(M.points.find((p) => p.claim.startsWith('現在這十年')).so, '重心放在出外與環境變動：旅遊、搬家、到外地住的機會多。');
  assert.ok(M.points.map((p) => p.claim).includes('2026 年（64 歲）兄弟姊妹和朋友要多花心力'), M.points.map((p) => p.claim).join('／'));
  assert.equal(M.points.find((p) => p.claim.startsWith('先天較辛苦')).so, '先把身體顧好，凡事慢慢來、穩穩過。');
  // 大限四化算進來以後（V2 B5）：現在這十年和 72 歲那一步都是平，不再寫「轉順」
  assert.equal(M.closing, '大運起伏不大：身體顧好，日子就過得安穩。');
  oldOk(M, '媽媽');
  assert.deepEqual(lintMaster(M, { birthYear: 1962, year: TODAY.y }), []);
  // 現在辛苦、下一步轉順的長輩（虛構的三嬸 1961/6/8 14:00）：講哪一歲起輕鬆
  const zb = chart({ y: 1961, m: 6, d: 8 }, 14, '女');
  const B = masterOf(zb, ziweiSummary(zb, { life: 'old' }), 1961, 'old', '三嬸');
  assert.equal(B.closing, '現在守住就是贏：虛歲 73 歲起轉順，日子輕鬆一點。');
  assert.deepEqual(lintMaster(B, { birthYear: 1961, year: TODAY.y }), []);
});

test('紫微老師卡看長輩：1940～1966 年出生各種盤，看得到的字不寫上班族的事；福氣、功課、今年的化忌走到各宮；判斷和大人版一樣', () => {
  const seenJi = new Set();
  const seenYearJi = new Set();
  const seenPat = new Set();
  for (let y = 1940; y <= 1966; y += 1) {
    for (const [k, h] of [1, 9, 17].entries()) {
      const date = { y, m: 1 + ((y + k * 5) % 12), d: 1 + ((y * 7 + k * 11) % 28) };
      const gender = (y + k) % 2 ? '男' : '女';
      const z = chart(date, h, gender);
      const S = ziweiSummary(z, { life: 'old' });
      const mo = masterOf(z, S, y, 'old');
      const ma = masterOf(z, ziweiSummary(z), y, 'work');
      const label = `${y}/${date.m}/${date.d} ${h} 時 ${gender}`;
      oldOk(mo, label);
      assert.deepEqual(lintMaster(mo, { birthYear: y, year: TODAY.y }), [], label);
      assert.deepEqual(mo.points.map((p) => [p.tone, !!p.inVerdict]), ma.points.map((p) => [p.tone, !!p.inVerdict]), label);
      const nj = jiOf(S.mutagens);
      const yj = jiOf(S.year.mutagens);
      if (nj) seenJi.add(nj.palace);
      if (yj) seenYearJi.add(yj.palace);
      for (const p of mingPatterns(z, { life: 'old' })) seenPat.add(p.name);
    }
  }
  assert.ok(seenJi.size >= 8, `生年化忌走到的宮太少：${[...seenJi].join('、')}`);
  assert.ok(seenYearJi.size >= 5, `今年化忌走到的宮太少：${[...seenYearJi].join('、')}`);
  assert.ok(seenPat.size >= 6, `掃到的格局太少：${[...seenPat].join('、')}`);
  // 沒有紫微重點時（只有化忌）：斷語也講長輩的做法
  const only = ziweiMaster({ name: '阿嬤', natalJi: { star: '太陽', palace: '官祿' }, yearJi: { star: '廉貞', palace: '父母' }, year: 2026, birthYear: 1945, life: 'old' });
  oldOk(only, '只有化忌');
  assert.deepEqual(lintMaster(only, { birthYear: 1945, year: 2026 }), []);
});

test('紫微叮嚀看長輩：不講大事、拼一下、存糧、衝刺；現在順、辛苦、平平，後面接什麼運都講得通；大人照舊', () => {
  const D = (tone, from) => ({ palace: '命宮', from, to: from + 9, tone, focus: '', current: false });
  for (const cur of ['good', 'bad', 'mid']) {
    for (const next of ['good', 'bad', 'mid', null]) {
      for (const after of ['good', 'bad', 'mid']) {
        const decades = [{ ...D(cur, 62), current: true }, ...(next ? [D(next, 72), D(after, 82)] : [])];
        const old = decadeClosing(decades, { old: true });
        assert.ok(old, `${cur}→${next}→${after}`);
        assert.doesNotMatch(old, /大事|拼一下|存糧|存款|衝刺|到老|做深|打底|基本功/, `${cur}→${next}→${after}：${old}`);
        assert.deepEqual(voiceProblems(old), [], old);
        assert.equal(decadeClosing(decades, { old: false }), decadeClosing(decades), `${cur}→${next}→${after}`);
      }
    }
  }
  const at = (...ws) => ws.map((w, i) => ({ ...D(w, 62 + i * 10), current: i === 0 }));
  assert.equal(decadeClosing(at('good', 'bad'), { old: true }), '想去的地方、想見的人，趁虛歲 71 歲前安排：72 歲起壓力多一點，身體顧好就守得住。');
  assert.equal(decadeClosing(at('good', 'mid'), { old: true }), '想去的地方、想見的人，趁虛歲 71 歲前安排：72 歲起運勢轉平。');
  assert.equal(decadeClosing(at('bad'), { old: true }), '這段運要穩著走：顧好身體和積蓄，守住就是贏。');
  assert.equal(decadeClosing(at('bad', 'mid'), { old: true }), '現在顧好身體和積蓄：虛歲 72 歲起就鬆一口氣。');
  assert.equal(decadeClosing(at('mid', 'bad'), { old: true }), '虛歲 72–81 歲這 10 年壓力多一點：現在養好身體、花用有計畫，到時守住就是贏。');
  assert.equal(decadeClosing(at('mid'), { old: true }), '大運起伏不大：身體顧好，日子就過得安穩。');
  // 大人照原本的說法
  assert.equal(decadeClosing(at('good', 'bad')), '大事趁虛歲 71 歲前做完：72 歲起壓力多一點，到時守住就是贏。');
});

test('八字叮嚀看長輩：後面有壓力段時講把身體和積蓄顧好，不講「多存糧」；上班年紀照舊', () => {
  const L = (...rows) => rows.map(([startYear, endYear, w]) => ({ startYear, endYear, w }));
  const list = L([2020, 2029, 'neutral'], [2030, 2039, 'bad']);
  assert.equal(yunClosing(list, 2026, 1962, 'old'), '2030–2039（68–77 歲）這 10 年壓力多一點：現在養好身體、花用有計畫，到時守住就是贏。');
  assert.equal(yunClosing(list, 2026, 1990), '2030–2039（40–49 歲）這 10 年壓力多一點：趁現在多存糧，到時守住就是贏。');
});

test('命宮格局照年紀換講法：名稱、吉凶不變；孩子不寫公職、業務、自動扣款、簽約作保，長輩不寫公職、創業、考試、前程；大人照原本', () => {
  const KID = /公職|內勤|幕僚|創業|業務|外勤|貿易|出差|提拔|證照|簽約|作保|自動扣款|組織|投機|理財|財運與/;
  const ELDER = /公職|內勤|幕僚|創業|業務|外勤|貿易|出差|提拔|證照|考試|升學|自動扣款|組織|長期目標|累積實力|越經營越有|前程/;
  for (const [name, t] of Object.entries(PATTERN_TEXT)) {
    const args = ['遷移', '火星'];
    const say = (life) => { const x = (t[life] || t.work); return typeof x === 'function' ? x(...args) : x; };
    for (const life of ['tot', 'young']) assert.doesNotMatch(say(life), KID, `${name} ${life}：${say(life)}`);
    assert.equal(totBad(say('tot')), null, `${name} 學齡前：${say('tot')}`);
    assert.doesNotMatch(say('old'), ELDER, `${name} 長輩：${say('old')}`);
    for (const life of ['work', 'tot', 'young', 'old']) assert.deepEqual(voiceProblems(say(life)), [], `${name} ${life}`);
  }
  // 掃盤：每個年紀段的格局名稱、吉凶一樣，只有字不一樣；大人和沒給 life 一樣。各年紀分開數，每一段都要真的換到
  const differ = { tot: 0, young: 0, old: 0 };
  for (let y = 1950; y <= 2020; y += 5) {
    for (const h of [1, 5, 9, 13, 17, 21]) {
      for (const m of [2, 6, 10]) {
        const z = chart({ y, m, d: 3 + (h % 20) }, h, (y + h) % 2 ? '男' : '女');
        const w = mingPatterns(z);
        assert.deepEqual(mingPatterns(z, { life: 'work' }), w);
        for (const life of ['tot', 'young', 'old']) {
          const o = mingPatterns(z, { life });
          assert.deepEqual(o.map((x) => [x.name, x.tone]), w.map((x) => [x.name, x.tone]), `${y}/${m} ${h} 時 ${life}`);
          differ[life] += o.filter((x, i) => x.text !== w[i].text).length;
        }
      }
    }
  }
  for (const [life, n] of Object.entries(differ)) assert.ok(n > 10, `換講法的格局太少：${life} ${n}`);
  // 重現的那幾句（大人原句照舊）
  assert.match(PATTERN_TEXT.祿馬交馳.work('遷移'), /適合業務、外勤、貿易/);
  assert.equal(PATTERN_TEXT.祿馬交馳.young('遷移'), '祿星和天馬同在遷移：好運和「動」結合，越動越有；多出門、多參加活動，機會跟著來。');
  assert.equal(PATTERN_TEXT.祿逢空劫.old('財帛'), '財帛的祿星遇到地空、地劫：錢容易來了又去，照計畫花用，大筆支出先和家人商量。');
});

test('身宮照年紀換講法：孩子講長大以後和現在做得到的事，長輩不講賺錢、事業、外地發展；大人照原本', () => {
  // 掃盤找身宮落在各宮的盤，三個年紀段都看
  const seen = new Set();
  for (let y = 1950; y <= 2020; y += 7) {
    for (const h of [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23]) {
      const z = chart({ y, m: 4, d: 12 }, h, y % 2 ? '男' : '女');
      const A = ziweiSummary(z);
      const K = ziweiSummary(z, { life: 'young' });
      const O = ziweiSummary(z, { life: 'old' });
      seen.add(A.body.palace);
      assert.equal(A.body.text, BODY_PALACE_TEXT[A.body.palace]);
      assert.doesNotMatch(K.body.text, /中年以後|事業心|工作是|外地發展|賺錢和理財，安全感/, K.body.text);
      assert.doesNotMatch(O.body.text, /賺錢|事業|外地發展|合作關係|中年以後/, O.body.text);
      for (const t of [K.body.text, O.body.text]) assert.deepEqual(voiceProblems(t), [], t);
    }
  }
  assert.ok(['夫妻', '財帛', '遷移', '官祿'].every((p) => seen.has(p)), `身宮落的宮：${[...seen].join('、')}`);
});

test('現在這一步五十幾歲就開始的長輩：現在這一步照今年的年紀講，其他步照開始的歲數；上班年紀照開始的歲數', () => {
  // 1966/6/6 10:00 男（60 歲）：現在走虛歲 55–64 歲那步（實歲 54 歲開始），改之前寫「朋友、客戶、下屬的品質決定成果」
  const date = { y: 1966, m: 6, d: 6 };
  const z = chart(date, 10, '男');
  assert.equal(lifeAt(date.y, TODAY.y), 'old');
  const O = ziweiSummary(z, { life: 'old' });
  const cur = O.decades.find((d) => d.current);
  assert.deepEqual([cur.from, cur.to, cur.palace], [55, 64, '僕役']);
  assert.equal(cur.focus, '朋友與人脈：身邊來往的朋友影響最大。');
  // 同一張盤的大人版（上班年紀看）、別的步照開始的歲數
  assert.equal(ziweiSummary(z).decades.find((d) => d.current).focus, DECADE_FOCUS.僕役);
  for (const d of O.decades.filter((x) => !x.current)) assert.equal(d.focus, decadeFocus(d.palace, d.from), `${d.from}–${d.to}`);
  // 老師卡第 5 點、工作與未來方向同一句
  const m = masterOf(z, O, date.y, 'old');
  assert.equal(m.points.find((p) => p.claim.startsWith('現在這十年')).so, '重心放在朋友與人脈：身邊來往的朋友影響最大。');
  const f = buildCareer({ ziwei: z, birth: date, today: TODAY, lifePathNumber: 5 }).future.decade;
  assert.equal(f.current.focus, cur.focus);
  assert.equal(f.next.focus, decadeFocus(f.next.palace, Number(f.next.ages.match(/\d+/)[0])));
  // decadeFocus 只有 old 會換：沒給、給 work 都照開始的歲數
  assert.equal(decadeFocus('僕役', 55), DECADE_FOCUS.僕役);
  assert.equal(decadeFocus('僕役', 55, 'work'), DECADE_FOCUS.僕役);
  assert.equal(decadeFocus('僕役', 55, 'old'), '朋友與人脈：身邊來往的朋友影響最大。');
});

test('工作與未來方向的紫微大限看長輩：現在那步和紫微工具同一句長輩的講法', () => {
  const [date, h, gender] = MOM;
  const f = buildCareer({ ziwei: chart(date, h, gender), birth: date, today: TODAY, lifePathNumber: 5 }).future.decade;
  const S = ziweiSummary(chart(date, h, gender), { life: 'old' });
  const cur = S.decades.find((d) => d.current);
  assert.deepEqual([f.current.palace, f.current.focus], [cur.palace, cur.focus]);
  assert.doesNotMatch(f.current.focus, WORK);
});

test('化祿的做法看長輩：不寫「多投入在錢」「多投入在出外」，講長輩做得到的；命宮、夫妻、官祿、福德照「多投入在…」', () => {
  // 2026-12-18 第十九輪：長輩生年化祿在財帛宮，老師卡寫「多投入在錢」（像叫長輩去投資）
  const LU_DO_OLD = {
    兄弟: '多和兄弟姊妹、老朋友來往', 子女: '多和子女、孫子相處', 財帛: '好好規劃積蓄和花用', 疾厄: '多運動、把身體顧好',
    遷移: '多出門走走、旅遊', 僕役: '多和朋友來往', 田宅: '多花時間把家裡打理好', 父母: '多和長輩、親戚來往',
  };
  const seen = new Set();
  for (let y = 1940; y <= 1966; y += 1) {
    for (const h of [3, 11, 19]) {
      const z = chart({ y, m: 1 + (y % 12), d: 2 + (y % 27) }, h, y % 2 ? '男' : '女');
      const S = ziweiSummary(z, { life: 'old' });
      const lu = S.mutagens.find((m) => m.mutagen === '化祿');
      if (!lu) continue;
      const pt = masterOf(z, S, y, 'old').points.find((p) => p.because.includes('化祿（好運、順利的記號）落在'));
      const want = LU_DO_OLD[lu.palace.replace(/宮$/, '')];
      if (want) {
        seen.add(lu.palace);
        assert.ok(pt.so.startsWith(want), `${y} ${h} 時 化祿在${lu.palace}：${pt.so}`);
      } else assert.match(pt.so, /^多投入在/, `${y} ${h} 時 化祿在${lu.palace}：${pt.so}`);
      assert.doesNotMatch(pt.so, /多投入在(錢|出外|身體|朋友|子女|兄弟|長輩)/, pt.so);
    }
  }
  assert.ok(seen.size >= 5, `化祿走到的宮太少：${[...seen].join('、')}`);
  assert.ok(seen.has('財帛'), '要掃到化祿在財帛');
});
