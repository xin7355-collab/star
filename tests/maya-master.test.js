import test from 'node:test';
import assert from 'node:assert/strict';
import { kinInfo, pairSummary, dayRelation, kinOf, mayaKin, yearKin } from '../js/core/maya-kin.js';
import { mayaPairMaster, sharedMayaDays, methodCompare, mayaSelfMaster, mayaCodeMaster } from '../js/core/maya-master.js';
import { SEAL_SELF, SEAL_TEXT, TONE_HOW, CODE_KW } from '../js/core/maya-texts.js';
import { KEYWORDS } from '../js/core/maya.js';
import { computeMaya, compareMaya, explainCompare } from '../js/core/maya.js';
import { MAYA_KEYWORD_TEXT } from '../js/core/reading-texts.js';
import { lintMaster } from './helpers/copy-lint.js';
import { pickTop } from '../js/ui/master.js';

const person = (kin, name) => ({ ...kinInfo(kin), name });
const FROM = { y: 2026, m: 11, d: 27 };

test('老師解盤（KIN 157 磁性紅地球 × KIN 24 光譜黃種子）：斷語一句話；重點逐點講誰補誰、怎麼分工、調性、瑪雅密碼；細節才放號碼怎麼算', () => {
  const a = person(157, '你');
  const b = person(24, '對方');
  const code = explainCompare(compareMaya(computeMaya({ y: 1993, m: 4, d: 4 }), computeMaya({ y: 1998, m: 6, d: 2 })), '你', '對方', MAYA_KEYWORD_TEXT);
  const m = mayaPairMaster({ a, b, sum: pairSummary(157, 24), code, days: sharedMayaDays(157, 24, FROM) });
  assert.equal(m.badge.text, '隱藏推動');
  assert.match(m.verdict, /^你（紅地球）和對方（黃種子）互為「隱藏推動」：/);
  assert.deepEqual(lintMaster(m), []);
  // 交叉：對方的卡點配你的長處、你的卡點配對方的長處（寫在第一點的「為什麼」）
  assert.equal(m.points[0].claim, '平常看不出多合，低潮時最能推一把');
  assert.match(m.points[0].because, /對方卡在「固執，急著看到成果，或覺得自己長得不夠快」時，你的「掌握時機、帶領方向，把人凝聚起來」能推一把/);
  // 這一點就是斷語講的關係：完整解讀照樣列，三行結論改列分工、步調、密碼（2026-12-15：斷語和第一行同一句）
  assert.ok(m.points[0].inVerdict);
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), m.points.slice(1, 4).map((p) => p.claim));
  // 顏色分工、調性、瑪雅密碼各一點；號碼怎麼算放細節
  assert.equal(m.points[1].claim, '分工：你擅長起頭、對方擅長收尾');
  assert.match(m.points[1].because, /你是紅色（開創）.*對方是黃色（成熟）.*推動色/);
  assert.equal(m.points[1].so, '一件事從頭到尾，你負責開頭的階段，對方負責收成的階段。');
  assert.match(m.points[2].because, /調性 1「目的」.*調性 11「解放」/);
  assert.ok(m.points.some((p) => /瑪雅密碼（另一套算法）5 個位置/.test(p.because)));
  assert.match(m.why[0].text, /圖騰號碼相加是 21（紅地球 17＋黃種子 4）/);
  // 第一條相處原則寫在重點裡，相處原則只列其他的
  assert.equal(m.points[0].so, '遇到瓶頸時，主動問對方的看法。');
  assert.deepEqual(m.remedies.map((r) => r.title), ['對方卡住時，你可以這樣做', '你卡住時，對方可以這樣做', '相處原則（隱藏推動）']);
  assert.ok(!m.remedies[2].steps.includes(m.points[0].so));
  assert.match(m.remedies[0].steps[2], /^對方自己可以：一次只種一顆種子/);
  // 不寫「挑下面…」這種講畫面位置的字（App 腔），直接講怎麼做
  assert.deepEqual(m.boosts, ['重要的事、要談的話，排在兩個人都順的日子。']);
  assert.ok(m.combos.every((c) => Array.isArray(c.go) && c.go.length === 2));
});

test('兩個人都順的日子：最多 3 天、依日期排、兩個人都不在挑戰位；算法和「今日」同一套', () => {
  const days = sharedMayaDays(157, 24, FROM);
  assert.ok(days.length >= 1 && days.length <= 3);
  const ms = days.map((d) => Date.UTC(d.date.y, d.date.m - 1, d.date.d));
  assert.deepEqual([...ms].sort((x, y) => x - y), ms);
  for (const d of days) {
    const kin = kinOf(d.date);
    assert.equal(kin, d.kin);
    for (const k of [157, 24]) assert.ok(!['antipode', 'none'].includes(dayRelation(kin, k)), `${d.label}`);
    assert.match(d.label, /^\d+\/\d+（週[日一二三四五六]）$/);
  }
  assert.deepEqual(sharedMayaDays(157, 24, { y: 1700, m: 1, d: 1 }), []);
});

test('每一種配對都組得出完整的解盤：通過文案檢查（每點有原因、原因不是把結論再說一次、細節不重複重點）、斷語帶兩個人的名字、引導分得出誰引導誰', () => {
  const mains = new Set();
  for (let x = 1; x <= 260; x += 7) {
    for (let y = 1; y <= 260; y += 11) {
      const sum = pairSummary(x, y);
      mains.add(sum.main);
      const m = mayaPairMaster({ a: person(x, '甲'), b: person(y, '乙'), sum, days: [] });
      assert.deepEqual(lintMaster(m, { minPoints: 3 }), [], `${x}/${y}（${sum.main}）`);
      assert.ok(/甲/.test(m.verdict) && /乙/.test(m.verdict), `${x}/${y}`);
      assert.equal(m.remedies.length, 3);
    }
  }
  // 同 KIN、同圖騰也要過（上面的取樣不一定碰得到）
  for (const [x, y] of [[109, 109], [109, 229], [109, 57], [57, 109]]) {
    const sum = pairSummary(x, y);
    mains.add(sum.main);
    assert.deepEqual(lintMaster(mayaPairMaster({ a: person(x, '甲'), b: person(y, '乙'), sum, days: [] }), { minPoints: 3 }), [], `${x}/${y}`);
  }
  assert.ok(mains.size >= 8, [...mains].join('、'));
  // KIN 57 紅地球是 KIN 109 紅月的引導（單向）
  const g = mayaPairMaster({ a: person(109, '你'), b: person(57, '小華'), sum: pairSummary(109, 57) });
  assert.match(g.verdict, /^小華（紅地球）是你（紅月）的「引導」/);
  assert.equal(g.points[0].claim, '你迷惘時，最該聽小華的意見');
  // 同調性：調性的問題只問一次
  assert.match(g.points.find((p) => /調性的問題|兩個問題/.test(p.so)).so, /一起問一次/);
});

test('算法對照：同一對人用不同算法各算一次，標出哪一種會落在挑戰（會被講成不合）；兩個 KIN 相加另外列', () => {
  const c = methodCompare({ name: '你', date: { y: 1990, m: 8, d: 15 } }, { name: '媽媽', date: { y: 1962, m: 11, d: 20 } });
  const by = Object.fromEntries(c.rows.map((x) => [x.key, x]));
  assert.deepEqual(c.rows.map((x) => x.key), ['dreamspell', 'traditional', 'leapday']);
  assert.equal(by.dreamspell.mainLabel, '支持色');
  assert.equal(by.dreamspell.hard, false);
  // 同一對人換成傳統馬雅曆（混合做法）或算錯閏日，就落在「挑戰」
  assert.equal(by.traditional.a.kin, 56);
  assert.equal(by.traditional.hard, true);
  assert.equal(by.leapday.hard, true);
  assert.equal(c.composite.kin, 235);
  // 生日在 2013 年附近時算錯版和 13 月亮曆一樣，不另外列
  const near = methodCompare({ name: '甲', date: { y: 2013, m: 8, d: 1 } }, { name: '乙', date: { y: 2013, m: 9, d: 1 } });
  assert.ok(!near.rows.some((x) => x.key === 'leapday'));
  // 兩人都順的日子也跟著算法換
  const t = sharedMayaDays(56, 66, FROM, { count: 'traditional' });
  for (const d of t) assert.equal(kinOf(d.date, 'traditional'), d.kin);
});

test('個人盤的老師解盤：260 個 KIN 都講得出「你是誰、誰幫你、你缺什麼、迷惘時往哪走」，每一點都有原因和做法', () => {
  assert.equal(Object.keys(SEAL_SELF).length, 20);
  assert.equal(Object.keys(TONE_HOW).length, 13);
  for (let kin = 1; kin <= 260; kin += 1) {
    const mine = kinInfo(kin);
    const m = mayaSelfMaster(mine, {});
    // 老師口吻（2026-12-12）：直接下斷語，帶出主印記的核心關鍵字，不用「老師看你的銀河印記：」開場
    assert.match(m.verdict, new RegExp(`^你是「${mine.title}」，${SEAL_SELF[mine.seal.n].role}；${mine.seal.name}的核心是「${SEAL_TEXT[mine.seal.n].keys[0]}」。$`));
    assert.deepEqual(lintMaster(m, { minPoints: 5 }), [], `KIN ${kin}`);
    assert.ok(m.points.every((p) => p.so), `KIN ${kin}：每一點都有怎麼做`);
    assert.match(m.points[1].claim, /^最好的幫手是擅長「.+」的人$/);
    assert.match(m.points[2].claim, /^最大的功課是「.+」$/);
  }
  // 流年印記落在每一種位置都講得出來（今年那一點）
  const mine = mayaKin({ y: 1990, m: 8, d: 15 });
  const rels = new Set();
  for (let k = 1; k <= 260; k += 1) {
    const rel = dayRelation(k, mine.kin);
    if (rels.has(rel)) continue;
    rels.add(rel);
    const m = mayaSelfMaster(mine, { name: '媽媽', yearKin: { kin: k, title: kinInfo(k).title, from: { y: 2026, m: 8, d: 15 } } });
    assert.deepEqual(lintMaster(m, { minPoints: 6 }), [], rel);
    assert.match(m.points[5].because, new RegExp(`^流年印記（從 8/15 生日起這一年的主題印記）是「${kinInfo(k).title}」`));
    assert.ok(!/你/.test(m.points[5].claim + m.points[5].because), `看別人的盤不寫「你」：${rel}`);
  }
  assert.ok(rels.size >= 7, [...rels].join('、'));
});

test('個人盤的特殊位置：調性 1、6、11 的引導是自己；調性 1 是波符的第一天；流年印記落在哪個位置', () => {
  // KIN 157 磁性紅地球：調性 1 → 引導就是自己、紅地球波符第一天；支持白風、挑戰藍手、隱藏推動黃種子
  const m = mayaSelfMaster(kinInfo(157), {});
  const claims = m.points.map((p) => p.claim);
  assert.ok(claims.includes('迷惘時相信自己就好'));
  assert.ok(claims.includes('最好的幫手是擅長「溝通表達」的人'));
  assert.ok(claims.includes('最大的功課是「動手實作、把事做完」'));
  assert.ok(m.points.some((p) => /^引導位（迷惘時該往哪走的方向）就是你自己的圖騰：調性 1、6、11/.test(p.because)));
  assert.ok(m.points.some((p) => /^隱藏推動「宇宙黃種子」（/.test(p.because)));
  // 波符、圖騰號碼的規則是「怎麼看出來的」細節
  assert.ok(m.why.some((w) => /^出生在紅地球波符的第一天/.test(w.text)));
  assert.ok(m.why.some((w) => /^五大神諭照圖騰號碼排（紅地球是第 17 號）：支持位相加 19 或 39（白風 2）、挑戰位差 10（藍手 7）、隱藏推動相加 21（黃種子 4）/.test(w.text)));
  // KIN 109 超頻紅月（調性 5）：引導是別的圖騰，波符是紅蛇第 5 天
  const r = mayaSelfMaster(kinInfo(109), { name: '媽媽' });
  assert.equal(r.verdict, '媽媽是「超頻紅月」，情感細膩、帶著使命感的人；紅月的核心是「淨化」。');
  assert.ok(r.points.some((p) => p.claim === '迷惘時往「抓時機、帶方向」的方向走' && /^引導位「超頻紅地球」/.test(p.because)));
  assert.ok(r.why.some((w) => /^出生在「紅蛇波符」的第 5 天/.test(w.text)));
  // 支持位的印記寫在「為什麼」開頭（畫面上找「支持位「超頻白狗」」就找得到那一點）
  assert.ok(r.points.some((p) => p.because.startsWith('支持位「超頻白狗」')));
  // 流年印記：1990/8/15 生日起的一年（2026/8/15–2027/8/14）是 KIN 109＋365×36 天的那一格，和本命同圖騰
  const birth = { y: 1990, m: 8, d: 15 };
  const yk = yearKin(birth, { y: 2026, m: 11, d: 28 });
  const withYear = mayaSelfMaster(mayaKin(birth), { yearKin: yk });
  assert.equal(withYear.yearRel, dayRelation(yk.kin, 109));
  const last = withYear.points[withYear.points.length - 1];
  assert.equal(last.claim, '今年做拿手的事特別順');
  assert.ok(last.because.includes(`是「${yk.title}」，和你同一個圖騰`));
  // 卡住時：不重複重點裡已經講過的做法；標題講過的「被情緒淹沒」步驟不再講一次
  assert.equal(withYear.remedies[0].title, '卡住時（被情緒淹沒）');
  assert.deepEqual(withYear.remedies[0].steps, ['先認得卡住的樣子：容易吸收別人的負面能量。', '多喝水、泡澡、到水邊走走；替自己的情緒設界線。']);
});

test('瑪雅老師卡「卡住時」：20 個圖騰的標題都不在步驟裡再唸一次（地球「卡住時（太被動）」底下以前又寫「太被動，…」），句號不進括號', () => {
  for (let n = 1; n <= 20; n += 1) {
    const r = mayaSelfMaster(kinInfo(n));
    const [{ title, steps }] = r.remedies;
    const head = title.match(/^卡住時（(.+)）$/)[1];
    assert.ok(!/[。；，]$/.test(head), `${n}：${title}`);
    assert.ok(SEAL_TEXT[n].shadow.startsWith(head), `${n}：${title}`);
    for (const s of steps) assert.ok(!s.includes(head), `${n}：步驟又講「${head}」：${s}`);
    assert.equal(steps[steps.length - 1], SEAL_TEXT[n].tip);
    // 陰影其餘的部分沒有掉：標題＋步驟拼回來就是整句陰影
    const rest = steps.length > 1 ? steps[0].replace(/^先認得卡住的樣子：/, '') : '';
    assert.equal(rest ? `${head}${SEAL_TEXT[n].shadow[head.length]}${rest}` : `${head}。`, SEAL_TEXT[n].shadow);
  }
});

test('瑪雅密碼的老師解盤：重複的關鍵字是主題；外表和內心一不一樣；天生的習慣和這輩子的課題；例外年份 A、B 不適用', () => {
  assert.deepEqual(Object.keys(CODE_KW).sort(), [...KEYWORDS].sort());
  for (const [k, v] of Object.entries(CODE_KW)) for (const f of ['look', 'core', 'gift', 'lesson', 'drive', 'verb', 'practice']) assert.ok(v[f], `${k}.${f}`);
  // 1990/8/15：A 9 圓滿、B 0 本源、C 9 圓滿、D＝E 6 承擔 → 主題「圓滿」（A、C）；D、E 一樣
  const m = mayaCodeMaster(computeMaya({ y: 1990, m: 8, d: 15 }));
  assert.equal(m.theme, '圓滿');
  assert.equal(m.verdict, '你的瑪雅密碼主題是「圓滿」（包容、收尾、把愛與經驗傳下去）；裡外都是負責、靠得住的人。');
  assert.deepEqual(lintMaster(m), []);
  assert.deepEqual(m.points.map((p) => p.claim), ['你的主題是「圓滿」', '外表和內心一致', '卡關時換個方法：「回到初心想清楚」', '心裡真正想要的是讓身邊的人過得更好']);
  // 斷語講主題和外表內心，三行結論講卡關時怎麼做、心裡想要的（2026-12-15）
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), ['卡關時換個方法：「回到初心想清楚」', '心裡真正想要的是讓身邊的人過得更好']);
  assert.match(m.points[0].because, /^「圓滿」在前世 A、潛意識 C 都出現/);
  assert.match(m.points[1].because, /都是「承擔」/);
  assert.match(m.points[2].so, /^「包容、把事情收好尾」是你的老習慣，不一定是這次最好的做法；改成「回到初心想清楚」看看/);
  assert.deepEqual(m.remedies.map((r) => r.title), ['卡關時：練「本源」']);
  // 細節只列五個位置的數字，不重複重點
  assert.equal(m.why[0].text, '五個位置的數字（用生日算出）：前世 A 9「圓滿」、今生 B 0「本源」、潛意識 C 9「圓滿」、表象 D 6「承擔」、小宇宙 E 6「承擔」。');
  // 只有 D、E 一樣時不另外當成主題（「外表和內心一致」那一點已經講了）
  for (let y = 1950; y <= 2025; y += 1) {
    for (const [mm, dd] of [[1, 3], [6, 18], [12, 29]]) {
      const c = computeMaya({ y, m: mm, d: dd });
      const r = mayaCodeMaster(c);
      assert.deepEqual(lintMaster(r), [], `${y}/${mm}/${dd}`);
      const [D, E] = ['D', 'E'].map((k) => c.items.find((x) => x.key === k).keyword);
      if (D !== E) {
        assert.match(r.verdict, /外表看起來.+，內心其實.+。$/);
        assert.ok(r.points.some((p) => p.claim === '外表和內心不一樣' && /表象 D（別人第一眼看到的你）是「.+」，看起來.+；小宇宙 E（內在的核心）是「.+」，內心其實/.test(p.because)), `${y}/${mm}/${dd}`);
      }
      if (r.theme) assert.ok(c.items.filter((x) => x.keyword === r.theme).length >= 2);
    }
  }
  // 2015 年（例外年份）：A、B 不適用，不講前世今生；細節寫出為什麼不適用
  const ex = mayaCodeMaster(computeMaya({ y: 2015, m: 6, d: 9 }), { name: '妹妹' });
  assert.match(ex.verdict, /^妹妹(的瑪雅密碼主題是「|裡外都是|外表看起來)/);
  assert.deepEqual(lintMaster(ex), []);
  assert.ok(!/前世 A|今生 B/.test([ex.verdict, ...ex.points.flatMap((p) => [p.claim, p.because, p.so])].join('')));
  assert.match(ex.why[0].text, /前世 A 不適用、今生 B 不適用/);
  assert.match(ex.why[1].text, /^前世 A、今生 B 不適用：1910–1921、2010–2021 年出生的人/);
});

test('老師叮嚀：合盤講兩個人怎麼說話（依主要關係換句子、不重複重點第一條的相處原則），單向引導指名誰問誰；個人盤依流年印記和本錢、功課組', () => {
  const seen = new Map();
  for (let x = 1; x <= 260; x += 7) {
    for (let y = 1; y <= 260; y += 11) {
      const sum = pairSummary(x, y);
      const m = mayaPairMaster({ a: person(x, '甲'), b: person(y, '乙'), sum, days: [] });
      assert.ok(m.closing, `${x}/${y}`);
      assert.notEqual(m.closing, m.points[0].so, `${x}/${y}：叮嚀不重複第一點的做法`);
      if (!seen.has(sum.main)) seen.set(sum.main, new Set());
      seen.get(sum.main).add(m.closing);
    }
  }
  // 不同的關係給不同的句子（不是每一對都同一句）
  const firsts = [...seen.values()].map((v) => [...v][0]);
  assert.equal(new Set(firsts).size, firsts.length, firsts.join('｜'));
  assert.equal(mayaPairMaster({ a: person(1, '甲'), b: person(1, '乙'), sum: pairSummary(1, 1) }).closing, '兩個人最懂彼此，話更要說出口：別以為對方都知道。');
  // KIN 57 紅地球是 KIN 109 紅月的引導（單向）：迷惘的是你，要商量的對象是小華
  assert.equal(mayaPairMaster({ a: person(109, '你'), b: person(57, '小華'), sum: pairSummary(109, 57) }).closing, '你有事先找小華商量：聽完意見，最後自己拍板。');
  assert.equal(mayaPairMaster({ a: person(57, '小華'), b: person(109, '你'), sum: pairSummary(57, 109) }).closing, '你有事先找小華商量：聽完意見，最後自己拍板。');
  // 叮嚀不重講斷語和三行結論（2026-12-13）：三個字的名字也要過——以前「王小明迷惘時」在結論和叮嚀各出現一次
  const named = mayaPairMaster({ a: person(109, '王小明'), b: person(57, '王小美'), sum: pairSummary(109, 57) });
  // 有人未滿 18 歲：「搭配看」不帶去配對（那一頁講的是大人的感情），其他照舊
  const kid = mayaPairMaster({ a: person(109, '你'), b: person(57, '小寶'), sum: pairSummary(109, 57), minor: true });
  assert.deepEqual([named.combos.map((c) => c.label), kid.combos.map((c) => c.label)], [['配對', '家人關係', '今天的運勢'], ['家人關係', '今天的運勢']]);
  assert.match(named.points[0].claim, /^王小明迷惘時/);
  assert.deepEqual(lintMaster(named, { minPoints: 3 }), []);

  // 個人盤：KIN 1 紅龍（照顧人、從無到有）；挑戰位是圖騰差 10 的藍猴（幽默與玩心），支持位是相加 19 的白鏡（誠實與秩序）
  const mine = kinInfo(1);
  assert.equal(mayaSelfMaster(mine, {}).closing, '「照顧人、從無到有」是你的本錢，多用；「幽默與玩心」是功課，慢慢練就好，不用急。');
  const at = (rel) => {
    for (let k = 1; k <= 260; k += 1) if (dayRelation(k, mine.kin) === rel) return mayaSelfMaster(mine, { name: '媽媽', yearKin: { kin: k, title: kinInfo(k).title, from: { y: 2026, m: 8, d: 15 } } });
    return null;
  };
  assert.equal(at('analog').closing, '今年順：多用「照顧人、從無到有」這個本錢，想做的事拼一下就有。');
  assert.equal(at('antipode').closing, '今年阻力多，是在練「幽默與玩心」：卡住時找擅長「誠實與秩序」的人幫，撐過就更完整。');
  assert.equal(at('none').closing, '「照顧人、從無到有」是媽媽的本錢，多用；「幽默與玩心」是功課，慢慢練就好，不用急。');
});
