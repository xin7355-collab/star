// 六爻補強：三合局、仇神、八宮資訊（京房）。
// 規則照《增刪卜易》維基文庫錄文：六合章（成局四種、虛一待用、空破墓待填實沖開、世爻在局）、
// 用神元神忌神仇神章、元神忌神衰旺章（雖有如無、化回頭生）、千金賦章（貪生貪合忘剋）、歸魂遊魂章。
// 每個例子都是萬年曆查得到的實際日子和金錢卦（castByCoins：6 老陰、7 少陽、8 少陰、9 老陽，由初爻往上）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLiuyao, palaceInfo } from '../js/core/liuyao.js';
import { castByCoins } from '../js/core/iching-coins.js';
import { hexagram, linesOf } from '../js/core/iching-hexagram.js';

const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const at = (date, h = 10) => {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d, h, mi: 0 };
};
const run = (vals, date, topic) => analyzeLiuyao(castByCoins(vals), { when: at(date), topic, gender: '男' });
const juOf = (r, name) => r.sanHe.find((L) => L.name === name);
const notes = (r) => r.godNotes.map((x) => x.text).join('\n');

test('三合局：三個字都動、或兩動一靜（暗動也算）就成局；一動兩靜不成局', () => {
  // 澤地萃初、三、四爻動：未、卯、亥都在動（2026-01-04 子月戊寅日）
  const cui = run([6, 8, 6, 9, 7, 8], '2026-1-4', 'work');
  assert.equal(juOf(cui, '亥卯未木局').state, 'formed');
  assert.match(juOf(cui, '亥卯未木局').text, /三個字都在動/);
  // 震為雷上爻戌動、子日沖起午火（暗動）、寅木安靜（2026-05-14 巳月戊子日）
  const zhen = run([7, 8, 8, 7, 8, 6], '2026-5-14', 'family');
  assert.ok(zhen.rows[3].j.anDong, '四爻午火被子日沖起');
  assert.equal(juOf(zhen, '寅午戌火局').state, 'formed');
  assert.match(juOf(zhen, '寅午戌火局').text, /兩個字在動、一個字安靜/);
  // 坤為地只有初爻未動，卯、亥都安靜：錄文「一爻動而合局」和「兩爻動一爻不動『亦』成」對不起來，取三爻動，不成局
  const kun = run([6, 8, 8, 8, 8, 8], '2026-1-1', 'work');
  assert.deepEqual(kun.rows.filter((x) => x.moving || x.j.anDong).map((x) => x.zhi), ['未']);
  assert.deepEqual(kun.sanHe, []);
});

test('變會只算書上的初三、四上：地雷復初三動、三爻變出申補成水局；地澤臨初爻巳變出未不算', () => {
  // 2026-01-10 丑月甲申日：初爻子、三爻辰動，三爻辰化申（日辰也是申，但變會先成立）
  const fu = run([9, 8, 6, 8, 8, 8], '2026-1-10', 'work');
  const water = juOf(fu, '申子辰水局');
  assert.equal(water.state, 'formed');
  assert.match(water.text, /內卦初爻、三爻都動，三爻變出申補上第三個字/);
  assert.ok(fu.good.includes('原神成局') && fu.good.includes('世爻在局'), fu.good.join());
  // 地澤臨初、二、五爻動：亥、卯在動，未只出現在初爻的變爻——不是初三、四上那兩種，書上沒寫就不算
  const lin = run([9, 9, 8, 8, 6, 8], '2026-1-4', 'work');
  assert.equal(lin.rows[0].change.zhi, '未');
  assert.ok(!lin.sanHe.some((L) => L.state === 'formed'), lin.sanHe.map((L) => L.text).join('\n'));
  assert.equal(juOf(lin, '亥卯未木局').state, 'missing');
});

test('日辰、月建剛好是第三個字就補上；不是的話虛一待用，逢那個字的日子排進應期', () => {
  const ri = run([7, 6, 7, 8, 8, 6], '2026-1-19', 'family'); // 地火明夷二、上爻動，丑月癸巳日
  assert.equal(juOf(ri, '巳酉丑金局').state, 'formed');
  assert.match(juOf(ri, '巳酉丑金局').text, /酉、丑在動，日辰是巳/);
  assert.ok(ri.good.includes('用神成局'));
  const yue = run([6, 7, 6, 8, 8, 8], '2026-10-9', 'work'); // 地水師初、三爻動，戌月丙辰日
  assert.match(juOf(yue, '寅午戌火局').text, /寅、午在動，月建是戌/);
  assert.equal(yue.tone, 'good');
  assert.ok(yue.good.includes('原神成局') && yue.good.includes('世爻在局'));
  // 地雷復初、二爻動，戌日沖起三爻辰（暗動）：子、辰在動，差申（2026-01-12 丑月丙戌日）
  const xu = run([9, 6, 8, 8, 8, 8], '2026-1-12', 'work');
  const L = juOf(xu, '申子辰水局');
  assert.equal(L.state, 'missing');
  assert.match(L.text, /差申.*虛一待用.*局生用神/);
  const due = xu.timing.find((x) => /申子辰水局差申/.test(x.why));
  assert.equal(due.kind, 'good');
  assert.deepEqual(due.dates.map((d) => `${d.m}/${d.d}${d.zhi}`), ['1/22申', '2/3申']);
  assert.ok(!xu.good.includes('原神成局'), '還沒成的局不算進好的地方');
});

test('局裡有字月破、旬空或入日墓，要等填實、沖開那天才成局；成局前不算一股力量', () => {
  // 澤地萃上爻動、巳日沖起亥水：卯木月破，木局要等卯日（2026-09-28 酉月乙巳日）
  const cui = run([8, 8, 8, 7, 7, 6], '2026-9-28', 'work');
  const L = juOf(cui, '亥卯未木局');
  assert.equal(L.state, 'pending');
  assert.match(L.text, /卯月破，逢卯日填實，那天才成局；到時局生用神/);
  assert.ok(cui.bad.includes('忌神發動'), '局還沒成，亥水照樣剋用神巳火');
  const due = cui.timing.find((x) => /亥卯未木局就成了/.test(x.why));
  assert.deepEqual(due.dates.map((d) => `${d.m}/${d.d}${d.zhi}`), ['10/8卯', '10/20卯']);
  // 《增刪卜易·千金賦章》原例：未月戊辰日占年運得復之謙，世爻子水在申子辰水局，但休囚無氣（2023-07-09 癸卯年）
  const fu = run([9, 8, 6, 8, 8, 8], '2023-7-9', 'decide');
  const water = juOf(fu, '申子辰水局');
  assert.equal(water.state, 'pending');
  assert.match(water.text, /子入日墓，逢戌日沖開墓庫，那天才成局.*用若失陷無益/);
  assert.equal(fu.tone, 'care');
  for (const b of ['回頭剋', '入日墓', '忌神發動']) assert.ok(fu.bad.includes(b), b);
});

test('貪合忘剋：忌神合進局裡就不剋用神（千金賦：用爻臨巳，亥水動來剋，卯木同動成木局反來生火）', () => {
  const cui = run([6, 8, 6, 9, 7, 8], '2026-1-4', 'work');
  assert.equal(cui.yong.zhi, '巳');
  const hai = cui.rows.find((x) => x.zhi === '亥');
  assert.ok(hai.moving && hai.j.level === 2, '亥水有力又在動');
  assert.ok(!cui.bad.includes('忌神發動'));
  assert.ok(cui.good.includes('原神成局'));
  assert.equal(cui.tone, 'good');
  // 畫面要講出亥水為什麼沒算阻力，不然使用者看到忌神在動卻沒寫阻力會以為漏算
  assert.match(juOf(cui, '亥卯未木局').text, /局裡的四爻子孫亥水本來會剋用神，合進局就不剋了（古書叫「貪合忘剋」）/);
  // 震為雷：用神子水，忌神戌土有力又在動；戌合進寅午戌火局，不剋子水
  const zhen = run([7, 8, 8, 7, 8, 6], '2026-5-14', 'family');
  const xu = zhen.rows[5];
  assert.ok(xu.moving && xu.zhi === '戌' && xu.j.level > 0);
  assert.equal(zhen.yong.zhi, '子');
  assert.ok(!zhen.yong.j.notes.some((n) => n.startsWith('動爻剋制')), zhen.yong.j.notes.join('；'));
  assert.deepEqual(zhen.bad, []);
  assert.ok(zhen.good.includes('世爻在局'));
  assert.match(juOf(zhen, '寅午戌火局').text, /局裡的上爻妻財戌土本來會剋用神，合進局就不剋了/);
});

test('局也會貪生忘剋：木局生著在動的巳火，就不剋用神丑土', () => {
  const kun = run([6, 6, 6, 8, 8, 8], '2026-1-4', 'people'); // 坤為地初、二、三爻動
  const L = juOf(kun, '亥卯未木局');
  assert.equal(L.state, 'formed');
  assert.match(L.text, /局本來剋用神，但它忙著生二爻父母巳火，不來剋用神/);
  // 局本身就是忌神的五行：卯木的力量是併進局裡，不能再說它「不剋了」（和上一句矛盾）
  assert.doesNotMatch(L.text, /合進局就不剋了/);
  assert.ok(!kun.bad.includes('忌神成局'));
  assert.equal(kun.tone, 'good');
});

test('仇神：忌神與仇神同動最凶；仇神、忌神、原神一起動是接續相生', () => {
  // 坤為地初、二爻動（2026-02-05 寅月庚戌日）：問錢用神亥水，未土（忌神）動，巳火（仇神）也動來生未土
  const money = run([6, 6, 8, 8, 8, 8], '2026-2-5', 'money');
  assert.deepEqual(money.bad, ['忌神發動', '仇神助忌神']);
  assert.equal(money.tone, 'care');
  assert.match(notes(money), /仇神也動（二爻父母巳火）：仇神生忌神/);
  assert.deepEqual(money.gods.map((g) => `${g.role}${g.wx}${g.qin}${g.acting.join('')}`),
    ['原神金子孫', '忌神土兄弟初爻兄弟未土', '仇神火父母二爻父母巳火']);
  // 同一卦問自己（用神酉金）：巳火變成忌神，但它生著未土（原神），貪生忘剋
  const self = run([6, 6, 8, 8, 8, 8], '2026-2-5', 'decide');
  assert.deepEqual(self.bad, []);
  assert.match(notes(self), /忌神也動（二爻父母巳火），但忌神生原神、原神生用神，反而有救（貪生忘剋）/);
  // 地雷復初、二爻動，卯日沖起上爻酉金：酉（仇神）生子（忌神）生寅（原神）生巳（用神，伏神）
  const fu = run([9, 6, 8, 8, 6, 8], '2026-9-14', 'family');
  const chain = fu.godNotes.find((x) => /接續相生/.test(x.text));
  assert.equal(chain.tone, 'good');
  assert.ok(!fu.bad.includes('忌神發動'));
});

test('休囚的動爻被剋住就生剋不了別人（雖有如無）；化回頭生的撐得住', () => {
  // 地雷復初、二爻動（2026-12-11 子月己未日）：子水臨月建但被日剋（一助一傷），又被暗動的丑土剋，沒有幫手
  const fu = run([9, 6, 8, 8, 8, 8], '2026-12-11', 'work');
  assert.match(notes(fu), /原神（初爻妻財子水）動了，但力量不夠又被四爻兄弟丑土剋住，生不了用神/);
  assert.deepEqual(fu.gods[0].down, ['初爻妻財子水']);
  assert.equal(fu.rows[0].j.level, 0, '畫面上那一爻也要是無力，不能一邊說剋倒一邊顯示一助一傷');
  assert.ok(!fu.good.includes('原神發動'));
  // 地雷復二、三爻動（2026-01-01 子月乙亥日）：辰土（忌神）休囚，被寅木剋住，剋不了用神子水
  const money = run([7, 6, 6, 8, 8, 8], '2026-1-1', 'money');
  assert.match(notes(money), /忌神（三爻兄弟辰土）動了，但力量不夠又被二爻官鬼寅木剋住，剋不了用神/);
  assert.ok(!money.yong.j.notes.some((n) => n.startsWith('動爻剋制')));
  assert.deepEqual(money.bad, []);
  // 坤為地四、五爻動（2026-06-10 午月乙卯日）：亥水休囚、被丑土剋，但化酉金回頭生，撐得住
  const kun = run([8, 8, 8, 6, 6, 8], '2026-6-10', 'work');
  assert.equal(kun.rows[4].change.type, '回頭生');
  assert.ok(kun.good.includes('原神發動'));
  assert.match(notes(kun), /原神撐得住，照樣能生用神/);
});

test('八宮資訊：宮的五行、第幾世、怎麼變出來、遊魂歸魂；64 卦都對得回自己', () => {
  const jin = palaceInfo(linesOf(hexagram(3, 8))); // 火地晉
  assert.deepEqual([jin.name, jin.wx, jin.order, jin.orderName, jin.shi, jin.ying], ['乾', '金', 6, '遊魂卦', 4, 1]);
  assert.equal(jin.seq.map((s) => s.name).join(' '), '乾為天 天風姤 天山遯 天地否 風地觀 山地剝 火地晉 火天大有');
  assert.deepEqual(jin.seq.map((s) => s.current), [false, false, false, false, false, false, true, false]);
  assert.match(jin.how, /第四爻變回來/);
  assert.match(jin.soul, /遊魂行千里.*以用神為主/);
  // 乾宮屬金：生我（土）父母、同我（金）兄弟、我生（水）子孫、我剋（木）妻財、剋我（火）官鬼
  assert.equal(jin.qinWx.map((x) => `${x.qin}${x.wx}`).join(' '), '父母土 兄弟金 子孫水 妻財木 官鬼火');
  const dayou = palaceInfo(linesOf(hexagram(3, 1))); // 火天大有
  assert.deepEqual([dayou.orderName, dayou.shi, dayou.ying], ['歸魂卦', 3, 6]);
  assert.match(dayou.soul, /歸魂不出疆/);
  const qian = palaceInfo(linesOf(hexagram(1, 1)));
  assert.equal(qian.soul, '');
  assert.match(qian.how, /八純卦.*世爻在上爻/);
  const SHI_WORD = { 6: '上', 4: '四', 3: '三' };
  for (let u = 1; u <= 8; u += 1) {
    for (let l = 1; l <= 8; l += 1) {
      const hx = hexagram(u, l);
      const p = palaceInfo(linesOf(hx));
      assert.equal(p.seq.length, 8);
      assert.equal(p.seq.filter((s) => s.current).length, 1, hx.name);
      assert.equal(p.seq[p.order].name, hx.name);
      const where = p.order >= 1 && p.order <= 5 ? `第 ${p.shi} 爻` : `世爻在${SHI_WORD[p.shi]}爻`;
      assert.ok(p.how.includes(where), `${hx.name}：${p.how}`);
      assert.equal(Boolean(p.soul), p.order >= 6, hx.name);
    }
  }
  const r = run([6, 8, 6, 9, 7, 8], '2026-1-4', 'work');
  assert.deepEqual(r.palace, palaceInfo(castByCoins([6, 8, 6, 9, 7, 8]).lines));
});

test('抽樣 1200 卦：仇神是用神所剋的五行、剋倒的爻都無力、文字沒有斷句或 undefined', () => {
  let seed = 20261206;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const TOPICS = ['work', 'money', 'love', 'family', 'people', 'health', 'study', 'decide', 'move'];
  const label = (x) => `${'初二三四五上'[x.pos - 1]}爻${x.qin}${x.zhi}${x.wx}`;
  let formed = 0;
  for (let i = 0; i < 1200; i += 1) {
    const vals = [0, 1, 2, 3, 4, 5].map(() => 6 + Math.floor(rnd() * 4));
    const day = new Date(Date.UTC(2026, 0, 1) + Math.floor(rnd() * 730) * 86400000);
    const when = { y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate(), h: Math.floor(rnd() * 24), mi: 0 };
    const topic = TOPICS[Math.floor(rnd() * TOPICS.length)];
    const r = analyzeLiuyao(castByCoins(vals), { when, topic, gender: rnd() < 0.5 ? '男' : '女' });
    const where = `${vals.join('')} ${when.y}-${when.m}-${when.d} ${topic}`;
    const [yuan, ji, chou] = r.gods;
    assert.equal(SHENG[yuan.wx], r.yong.wx, where);
    assert.equal(KE[ji.wx], r.yong.wx, where);
    assert.equal(chou.wx, KE[r.yong.wx], where);
    for (const g of r.gods) {
      for (const lab of g.down) assert.equal(r.rows.find((x) => label(x) === lab).j.level, 0, `${where} ${lab}`);
    }
    const texts = [...r.godNotes.map((x) => x.text), ...r.sanHe.map((x) => x.text), ...r.timing.map((x) => x.why), r.verdict];
    for (const t of texts) {
      assert.doesNotMatch(t, /undefined|null|NaN|\[object/, where);
      assert.doesNotMatch(t, /：[。；，、]|（）|。。|；；/, `${where}：${t}`);
    }
    assert.ok(!(/生不了用神/.test(notes(r)) && /反而有救|接續相生/.test(notes(r))), `${where} 說法互相矛盾`);
    for (const L of r.sanHe) assert.ok(!(/合進局就不剋了/.test(L.text) && /局本來剋用神|局剋用神/.test(L.text)), `${where} 說法互相矛盾：${L.text}`);
    formed +=r.sanHe.filter((L) => L.state === 'formed').length;
  }
  assert.ok(formed > 30, `抽樣裡要有夠多成局的卦才測得到（現在 ${formed}）`);
});
