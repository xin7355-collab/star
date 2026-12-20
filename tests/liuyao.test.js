// 六爻納甲：八宮卦序、世應、納甲、六親、六神、旺衰（月破、日破、暗動、入墓、旬空）、動變、用神取捨、伏神、應期。
// 卦序和世應對照傳統京房八宮表；日子都用萬年曆查得到的實際干支，離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Solar } from '../vendor/lunar.js';
import { castHexagram, castByTime } from '../js/core/iching.js';
import { analyzeLiuyao, palaceOf, branchesOf, qinOf, ORDER_NAME } from '../js/core/liuyao.js';
import { hexagram, flipLines } from '../js/core/iching-hexagram.js';
import { castByCoins } from '../js/core/iching-coins.js';
import { WHOM, askerGender } from '../js/core/jiehuo.js';
import { termsIn } from '../js/core/glossary.js';

const linesOf = (hx) => [...hx.lower.lines, ...hx.upper.lines];
// 2026-11-24 15:00 壬寅日、亥月、旬空辰巳；11-25 癸卯日；11-26 甲辰日、旬空寅卯
const D24 = { y: 2026, m: 11, d: 24, h: 15, mi: 0 };
const D25 = { y: 2026, m: 11, d: 25, h: 9, mi: 0 };
const D26 = { y: 2026, m: 11, d: 26, h: 9, mi: 0 };
const zhiOf = ({ y, m, d }) => Solar.fromYmd(y, m, d).getLunar().getDayZhi();

test('八宮卦序：64 卦全部歸宮，和京房八宮傳統表一字不差', () => {
  const TABLE = {
    乾: '乾為天 天風姤 天山遯 天地否 風地觀 山地剝 火地晉 火天大有',
    坎: '坎為水 水澤節 水雷屯 水火既濟 澤火革 雷火豐 地火明夷 地水師',
    艮: '艮為山 山火賁 山天大畜 山澤損 火澤睽 天澤履 風澤中孚 風山漸',
    震: '震為雷 雷地豫 雷水解 雷風恆 地風升 水風井 澤風大過 澤雷隨',
    巽: '巽為風 風天小畜 風火家人 風雷益 天雷無妄 火雷噬嗑 山雷頤 山風蠱',
    離: '離為火 火山旅 火風鼎 火水未濟 山水蒙 風水渙 天水訟 天火同人',
    坤: '坤為地 地雷復 地澤臨 地天泰 雷天大壯 澤天夬 水天需 水地比',
    兌: '兌為澤 澤水困 澤地萃 澤山咸 水山蹇 地山謙 雷山小過 雷澤歸妹',
  };
  const got = {};
  for (let u = 1; u <= 8; u += 1) {
    for (let l = 1; l <= 8; l += 1) {
      const hx = hexagram(u, l);
      const p = palaceOf(linesOf(hx));
      got[p.name] = got[p.name] || [];
      got[p.name][p.order] = hx.name;
    }
  }
  for (const [name, list] of Object.entries(TABLE)) assert.equal(got[name].join(' '), list, name);
});

test('世應：一世卦世在初爻、四世在四爻、遊魂世四應初、歸魂世三應上', () => {
  const cases = [
    [1, 5, '乾', '一世卦', 1, 4], // 天風姤
    [2, 3, '坎', '四世卦', 4, 1], // 澤火革
    [8, 1, '坤', '三世卦', 3, 6], // 地天泰
    [3, 8, '乾', '遊魂卦', 4, 1], // 火地晉
    [3, 1, '乾', '歸魂卦', 3, 6], // 火天大有
    [1, 1, '乾', '本宮卦', 6, 3], // 乾為天
  ];
  for (const [u, l, palace, order, shi, ying] of cases) {
    const c = castHexagram(u, l, 1);
    const r = analyzeLiuyao(c, { when: D24, topic: 'decide' });
    assert.equal(`${r.palace.name}${r.palace.orderName}`, `${palace}${order}`, c.base.name);
    assert.equal(r.rows.find((x) => x.shi).pos, shi, c.base.name);
    assert.equal(r.rows.find((x) => x.ying).pos, ying, c.base.name);
  }
  assert.equal(ORDER_NAME.length, 8);
});

test('納甲與六親：乾為天子寅辰午申戌；坎宮澤火革卯丑亥亥酉未', () => {
  assert.equal(branchesOf([1, 1, 1, 1, 1, 1]).join(''), '子寅辰午申戌');
  assert.equal(branchesOf(linesOf(hexagram(2, 3))).join(''), '卯丑亥亥酉未');
  assert.equal(branchesOf(linesOf(hexagram(8, 1))).join(''), '子寅辰丑亥酉'); // 地天泰：內乾外坤
  const qin = ['子', '寅', '辰', '午', '申', '戌'].map((z) => qinOf('金', { 子: '水', 寅: '木', 辰: '土', 午: '火', 申: '金', 戌: '土' }[z]));
  assert.deepEqual(qin, ['子孫', '妻財', '父母', '官鬼', '兄弟', '父母']);
});

test('六神看日干：壬日由玄武起、甲日由青龍起、癸日由玄武起', () => {
  const c = castHexagram(1, 1, 3);
  assert.deepEqual(analyzeLiuyao(c, { when: D24, topic: 'work' }).rows.map((r) => r.shen), ['玄武', '青龍', '朱雀', '勾陳', '螣蛇', '白虎']);
  assert.equal(analyzeLiuyao(c, { when: D26, topic: 'work' }).rows[0].shen, '青龍');
  assert.equal(analyzeLiuyao(c, { when: D25, topic: 'work' }).rows[0].shen, '玄武');
});

test('旺衰：月破真破與動爻不真破、入日墓、旬空假空、日破、日辰長生', () => {
  // 火地晉二爻動，11/26 甲辰日、亥月、旬空寅卯
  const r = analyzeLiuyao(castHexagram(3, 8, 2), { when: D26, topic: 'health' });
  const at = (pos) => r.rows[pos - 1];
  assert.equal(r.kong, '寅卯');
  assert.ok(at(6).j.po && at(6).j.notes.some((n) => n.includes('真破')), '上爻巳火靜而月破');
  assert.ok(at(2).j.po && at(2).j.notes.some((n) => n.includes('動爻不算真破')), '二爻巳火動而月破');
  assert.ok(at(5).j.mu && at(5).j.level === 0, '五爻未土逢辰日入墓');
  assert.equal(at(3).j.kong, 'jia', '三爻卯木有月生，旬空是假空');
  assert.equal(at(4).j.level, 2, '四爻酉金日生日合');
  // 乾為天，11/24 壬寅日：申金休囚逢寅日沖 → 日破；午火月剋日生 → 相敵
  const q = analyzeLiuyao(castHexagram(1, 1, 3), { when: D24, topic: 'work' });
  assert.ok(q.rows[4].j.notes.some((n) => n.startsWith('日破')));
  assert.equal(q.rows[3].j.level, 1);
  assert.ok(q.rows[3].j.notes.includes('日生、日辰長生'));
});

test('暗動：有氣的靜爻被日辰沖起；動變：化進、化退、回頭剋、化空', () => {
  // 11/25 癸卯日：地天泰上爻酉金被卯日沖，月令休 → 日破（不是暗動）
  const t = analyzeLiuyao(castHexagram(8, 1, 5), { when: D25, topic: 'money' });
  assert.equal(t.rows[5].j.anDong, false);
  assert.equal(t.rows[4].change.type, '回頭剋'); // 亥水化戌土
  // 暗動：11/27 乙巳日沖亥；亥水臨月建有氣 → 澤火革三、四爻亥水被沖起（巳火不剋水，不帶剋）
  const D27 = { y: 2026, m: 11, d: 27, h: 9, mi: 0 };
  const g = analyzeLiuyao(castHexagram(2, 3, 1), { when: D27, topic: 'decide' });
  assert.ok(g.rows[2].j.anDong && g.rows[3].j.anDong);
  assert.ok(g.rows[2].j.notes.includes('暗動（有力的靜爻被日辰沖起來）'));
  // 化進：震為雷二爻寅木 → 兌卯木；化退：乾為天三爻辰土 → 丑土；化空：澤火革初爻卯 → 辰（旬空辰巳）
  assert.equal(analyzeLiuyao(castHexagram(4, 4, 2), { when: D24, topic: 'money' }).rows[1].change.type, '化進');
  assert.equal(analyzeLiuyao(castHexagram(1, 1, 3), { when: D24, topic: 'money' }).rows[2].change.type, '化退');
  assert.equal(analyzeLiuyao(castHexagram(2, 3, 1), { when: D24, topic: 'money' }).rows[0].change.type, '化空');
});

test('無力又受傷的動爻生剋不了別人：乾為天三爻辰土化退、被日剋，不去剋初爻子水', () => {
  const r = analyzeLiuyao(castHexagram(1, 1, 3), { when: D24, topic: 'work' });
  assert.equal(r.rows[2].j.level, 0);
  assert.ok(!r.rows[0].j.notes.some((n) => n.includes('動爻剋制')));
  assert.ok(!r.rows[5].j.notes.some((n) => n.includes('動爻生扶')));
});

test('用神：依困擾取六親；感情看性別；問自己看世爻；多現時持世優先', () => {
  const c = castHexagram(1, 1, 3); // 乾為天：子孫子、妻財寅、父母辰、官鬼午、兄弟申、父母戌
  const pick = (topic, gender = null) => analyzeLiuyao(c, { when: D24, topic, gender }).yong;
  assert.equal(pick('work').qin, '官鬼');
  assert.equal(pick('money').qin, '妻財');
  assert.equal(pick('love', '男').qin, '妻財');
  assert.equal(pick('love', '女').qin, '官鬼');
  assert.ok(pick('love').ying, '沒填性別用應爻');
  assert.ok(pick('decide').shi);
  assert.ok(pick('health').shi);
  // 父母兩現（三爻辰、上爻戌）：上爻持世優先
  const f = analyzeLiuyao(c, { when: D24, topic: 'study' });
  assert.equal(f.yong.pos, 6);
  assert.match(f.pickNote, /出現 2 次/);
});

test('伏神：澤火革問錢，本卦沒有妻財，坎宮本宮午火伏在三爻亥水下面（飛神剋伏神）', () => {
  const r = analyzeLiuyao(castHexagram(2, 3, 1), { when: D24, topic: 'money' });
  assert.equal(r.yong.source, 'fu');
  assert.deepEqual([r.yong.pos, r.yong.zhi, r.yong.wx, r.yong.fei.zhi], [3, '午', '火', '亥']);
  assert.ok(r.yong.hard);
  assert.ok(r.bad.includes('伏藏難出'));
  assert.match(r.verdict, /^用神一助一傷，又有伏藏難出的問題/);
  // 應期：午日出現或巳日沖開飛神
  assert.deepEqual(r.timing[0].zhis, ['午', '巳']);
  for (const d of r.timing[0].dates) assert.ok(['午', '巳'].includes(zhiOf(d)));
});

test('六沖卦、六合卦與世應關係', () => {
  assert.match(analyzeLiuyao(castHexagram(1, 1, 3), { when: D24, topic: 'work' }).shape, /^六沖卦/);
  assert.match(analyzeLiuyao(castHexagram(8, 1, 5), { when: D25, topic: 'work' }).shape, /^六合卦/);
  assert.equal(analyzeLiuyao(castHexagram(2, 3, 1), { when: D24, topic: 'work' }).shape, '');
  assert.match(analyzeLiuyao(castHexagram(3, 8, 2), { when: D26, topic: 'health' }).shiYing, /^應爻生世爻/);
});

test('應期：合住待沖、日合待沖，列出的日子地支都對；月破要過了節氣才算', () => {
  // 地天泰女問感情：官鬼寅木被亥月合住 → 逢申或巳日沖開
  const love = analyzeLiuyao(castHexagram(8, 1, 5), { when: D25, topic: 'love', gender: '女' });
  assert.equal(love.yong.zhi, '寅');
  const he = love.timing.find((t) => t.why.includes('合住'));
  assert.deepEqual(he.zhis, ['申', '巳']);
  for (const d of he.dates) assert.ok(he.zhis.includes(zhiOf(d)));
  assert.equal(love.tone, 'good');
  // 每個條件最多列兩天，都在 30 天內
  for (const t of love.timing) assert.ok(t.dates.length <= 2);
  // 月破的用神：找一卦用神巳火逢亥月破，應期日子都在大雪（12/7）以後
  const c = castHexagram(3, 8, 2); // 火地晉：官鬼巳火兩現，都月破
  const work = analyzeLiuyao(c, { when: D26, topic: 'work' });
  assert.ok(work.yong.j.po);
  const po = work.timing.find((t) => t.why.includes('月破'));
  assert.ok(po.dates.length > 0);
  for (const d of po.dates) assert.ok(Date.UTC(d.y, d.m - 1, d.d) >= Date.UTC(2026, 11, 7), `${d.m}/${d.d}`);
  assert.equal(work.tone, 'care');
  assert.match(work.verdict, /^用神沒力又受傷（月破/);
  // 用神偏弱但沒受傷：不說「有好有壞」，指向轉機的日子
  // 火地晉問健康，11/24 壬寅日：世爻酉金月令休、逢寅日絕 → 無力但沒有空破、沒有忌神動
  const weak = analyzeLiuyao(castHexagram(3, 8, 2), { when: D24, topic: 'health' });
  assert.deepEqual([weak.yong.zhi, weak.yong.j.level, weak.bad], ['酉', 0, []]);
  assert.match(weak.verdict, /^用神偏弱，但沒有受傷/);
  assert.equal(weak.tone, 'mid');
  assert.equal(weak.timing.find((t) => t.kind === 'good').zhis.join(''), '辰戌丑未申酉');
});

test('健康另外看官鬼（病）與子孫（醫藥）有沒有動', () => {
  // 窮舉找一個子孫發動、能作用的卦
  let hit = null;
  for (let u = 1; u <= 8 && !hit; u += 1) {
    for (let l = 1; l <= 8 && !hit; l += 1) {
      for (let m = 1; m <= 6 && !hit; m += 1) {
        const r = analyzeLiuyao(castHexagram(u, l, m), { when: D24, topic: 'health' });
        if (r.godNotes.some((n) => n.text.startsWith('子孫（醫藥）發動'))) hit = r;
      }
    }
  }
  assert.ok(hit);
  assert.ok(hit.yong.shi);
});

// ── 多個動爻（金錢卦）
const coinsOf = (lines, moving) => lines.map((v, i) => (moving.includes(i + 1) ? (v ? 9 : 6) : (v ? 7 : 8)));

test('金錢卦只有一個動爻時，六爻結果和梅花起出的同一卦一字不差（384 種）', () => {
  for (let u = 1; u <= 8; u += 1) {
    for (let l = 1; l <= 8; l += 1) {
      for (let m = 1; m <= 6; m += 1) {
        const meihua = castHexagram(u, l, m);
        const coins = castByCoins(coinsOf(meihua.lines, [m]));
        assert.deepEqual(coins.movingLines, [m]);
        assert.deepEqual(analyzeLiuyao(coins, { when: D24, topic: 'work' }), analyzeLiuyao(meihua, { when: D24, topic: 'work' }), `${meihua.base.name}${m}`);
      }
    }
  }
});

test('多個動爻：每個動爻都排出變爻、靜爻沒有；六爻安靜照樣排盤推應期；六爻全動每爻都變', () => {
  const c = castByCoins([7, 8, 9, 8, 7, 6]); // 既濟三、上爻動 → 益
  const r = analyzeLiuyao(c, { when: D24, topic: 'work' });
  const bian = branchesOf(flipLines(c.lines, c.movingLines));
  assert.deepEqual(r.rows.filter((x) => x.moving).map((x) => x.pos), [3, 6]);
  for (const row of r.rows) {
    assert.equal(Boolean(row.change), row.moving, `${row.pos}`);
    if (row.change) assert.equal(row.change.zhi, bian[row.pos - 1]);
  }
  const still = analyzeLiuyao(castByCoins([7, 7, 7, 8, 8, 8]), { when: D24, topic: 'money' });
  assert.ok(still.rows.every((x) => !x.moving && !x.change));
  assert.ok(still.timing.length > 0 && still.verdict);
  const all = analyzeLiuyao(castByCoins([9, 6, 9, 6, 9, 6]), { when: D24, topic: 'decide' });
  assert.ok(all.rows.every((x) => x.moving && x.change));
});

test('伏吟、反吟只在乾震、巽坤互變時出現，一爻變碰不到；戌化丑、丑化戌在納甲裡不會出現', () => {
  const ZHI = '子丑寅卯辰巳午未申酉戌亥';
  const chong = (a, b) => (ZHI.indexOf(a) + 6) % 12 === ZHI.indexOf(b);
  const fu = new Set();
  const fan = new Set();
  let xuChou = 0;
  for (let code = 0; code < 64; code += 1) {
    const lines = [0, 1, 2, 3, 4, 5].map((i) => (code >> i) & 1);
    const from = branchesOf(lines);
    for (let mask = 1; mask < 64; mask += 1) {
      const moving = [1, 2, 3, 4, 5, 6].filter((p) => (mask >> (p - 1)) & 1);
      const changed = flipLines(lines, moving);
      const to = branchesOf(changed);
      const trig = (ls, p) => palaceOf([...ls.slice(p <= 3 ? 0 : 3, p <= 3 ? 3 : 6), ...ls.slice(p <= 3 ? 0 : 3, p <= 3 ? 3 : 6)]).name;
      for (const p of moving) {
        const pair = `${trig(lines, p)}${trig(changed, p)}`;
        if (from[p - 1] === to[p - 1]) fu.add(pair);
        if (chong(from[p - 1], to[p - 1])) fan.add(pair);
        if (`${from[p - 1]}${to[p - 1]}` === '戌丑' || `${from[p - 1]}${to[p - 1]}` === '丑戌') xuChou += 1;
        assert.ok(moving.length > 1 || (from[p - 1] !== to[p - 1] && !chong(from[p - 1], to[p - 1])), '一爻變不會伏吟反吟');
      }
    }
  }
  assert.deepEqual([...fu].sort(), ['乾震', '震乾'].sort());
  assert.deepEqual([...fan].sort(), ['坤巽', '巽坤'].sort());
  assert.equal(xuChou, 0);
});

test('伏吟、反吟的判讀：反吟又回頭剋的動爻不能去生剋別人；用神伏吟、反吟算受傷', () => {
  // 坤為地二、三爻動 → 地風升：巳化亥、卯化酉都是反吟兼回頭剋
  const kun = analyzeLiuyao(castByCoins([8, 6, 6, 8, 8, 8]), { when: D24, topic: 'decide' });
  for (const pos of [2, 3]) {
    const row = kun.rows[pos - 1];
    assert.equal(row.change.type, '反吟', `${pos}`);
    assert.equal(row.change.backKe, true);
    assert.match(row.change.text, /反反覆覆.*回頭剋/);
  }
  assert.ok(!kun.rows[0].j.notes.some((n) => n.startsWith('動爻生扶')), '巳火回頭剋，不去生初爻未土');
  assert.ok(!kun.rows[3].j.notes.some((n) => n.startsWith('動爻剋制')), '卯木回頭剋，不去剋四爻丑土');
  // 乾為天二、三爻動 → 天雷無妄：寅化寅、辰化辰是伏吟；問錢的用神妻財寅木伏吟，算進受傷
  const qian = analyzeLiuyao(castByCoins([7, 9, 9, 7, 7, 7]), { when: D24, topic: 'money' });
  assert.deepEqual(qian.rows.filter((x) => x.moving).map((x) => x.change.type), ['伏吟', '伏吟']);
  assert.match(qian.rows[1].change.text, /原地打轉/);
  assert.equal(qian.yong.zhi, '寅');
  assert.ok(qian.bad.includes('伏吟'));
});


test('應期：23 點以後起卦，日辰已經是隔天，日子從隔天開始找，不把當天列成「今天」（V2 第 1 輪 C2）', async () => {
  const { castByTime } = await import('../js/core/iching.js');
  // 2026-12-01 23:30 天澤履問工作：日辰庚戌（隔天）。以前「沖空（酉日）」「逢酉日沖開」都列「今天（酉）」，那天只剩半小時
  const late = { y: 2026, m: 12, d: 1, h: 23, mi: 30 };
  const ly = analyzeLiuyao(castByTime(late), { when: late, topic: 'work', gender: '男' });
  assert.equal(ly.day, '庚戌');
  assert.equal(zhiOf(late), '酉', '曆日是酉日');
  const all = ly.timing.flatMap((c) => c.dates);
  assert.ok(all.length > 0);
  for (const d of all) {
    assert.notEqual(d.label, '今天', JSON.stringify(d));
    assert.ok(Date.UTC(d.y, d.m - 1, d.d) > Date.UTC(2026, 11, 1), `${d.m}/${d.d} 不能是起卦那個曆日`);
  }
  assert.deepEqual(ly.timing.find((c) => /沖開/.test(c.why || '')).dates.map((d) => `${d.m}/${d.d}`), ['12/13', '12/25']);
  // 同一個銅錢卦（地水師，卦不隨時間變）：21:30 起卦日辰己酉，「逢申酉日」當天就是「今天」；23:30 日辰庚戌，第一個酉日是 12/12
  const coins = [6, 7, 6, 6, 6, 6];
  const keDay = (when) => analyzeLiuyao(castByCoins(coins), { when, topic: 'work', gender: '男' }).timing.find((c) => /剋去剋神/.test(c.why || ''));
  assert.deepEqual(keDay({ ...late, h: 21 }).dates.map((d) => d.label), ['今天', '12/12（六）']);
  assert.ok(keDay(late).dates.every((d) => d.label !== '今天'));
});

test('用神看問的是誰（V2 第 1 輪 C1）：問子女取子孫、兄弟姊妹取兄弟、配偶照問事的人的性別、上司取官鬼；沒選「問誰」的舊紀錄照舊', () => {
  // 以前問家人一律看父母爻，說明卻寫「問子女改看子孫、兄弟姊妹看兄弟」，畫面也沒有地方選
  const when = { y: 2026, m: 12, d: 19, h: 10, mi: 30 };
  const cast = castByTime(when);
  const ly = (topic, whom, gender = null) => analyzeLiuyao(cast, { when, topic, gender, whom });
  const t = (topic, whom, gender) => ly(topic, whom, gender).target;
  assert.deepEqual(WHOM.family.map((x) => x.id), ['elder', 'child', 'sibling', 'spouse']);
  assert.deepEqual(WHOM.people.map((x) => x.id), ['peer', 'boss', 'rival']);
  assert.deepEqual(t('family', 'child'), { qin: '子孫', why: '問子女、晚輩看子孫爻', label: '子孫' });
  assert.equal(ly('family', 'child').yong.qin, '子孫');
  assert.deepEqual(t('family', 'sibling'), { qin: '兄弟', why: '問兄弟姊妹看兄弟爻', label: '兄弟' });
  assert.deepEqual(t('family', 'elder'), { qin: '父母', why: '問父母、長輩看父母爻', label: '父母' });
  // 配偶：男生問太太看妻財、女生問先生看官鬼，沒填性別用應爻（和問感情同一套）
  assert.deepEqual(t('family', 'spouse', '男'), { qin: '妻財', why: '男生問另一半，看妻財爻', label: '妻財' });
  assert.deepEqual(t('family', 'spouse', '女'), { qin: '官鬼', why: '女生問另一半，看官鬼爻', label: '官鬼' });
  assert.deepEqual(t('family', 'spouse', null), { at: 'ying', why: '沒有填性別，用應爻代表另一半', label: '應爻' });
  assert.deepEqual(t('people', 'peer'), { qin: '兄弟', why: '問同事、朋友看兄弟爻', label: '兄弟' });
  assert.deepEqual(t('people', 'boss'), { qin: '官鬼', why: '問上司、主管看官鬼爻（管你的人）', label: '官鬼' });
  assert.deepEqual(t('people', 'rival'), { qin: '兄弟', why: '問競爭對手看兄弟爻（和你爭同一樣東西的人）', label: '兄弟' });
  // 舊紀錄沒有「問誰」、或是不屬於這一類的值：照以前看父母、兄弟，說明不再寫畫面上選不到的「問子女改看子孫」
  for (const whom of [null, undefined, 'boss']) assert.deepEqual(t('family', whom), { qin: '父母', why: '問家裡、長輩看父母爻', label: '父母' });
  for (const whom of [null, 'child']) assert.deepEqual(t('people', whom), { qin: '兄弟', why: '問同事、朋友、競爭對手看兄弟爻', label: '兄弟' });
  // 物件內建的名字（匯入的檔、手改的紀錄）也照舊：查表只認表上自己的鍵，不會叫到 constructor、toString 這些
  for (const whom of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.deepEqual(t('family', whom), { qin: '父母', why: '問家裡、長輩看父母爻', label: '父母' }, whom);
    assert.deepEqual(t('people', whom), { qin: '兄弟', why: '問同事、朋友、競爭對手看兄弟爻', label: '兄弟' }, whom);
  }
  // 「問誰」只影響家人、人際兩類
  assert.deepEqual(t('work', 'child'), t('work', null));
});

test('問事的人的性別預設拿手機的本人，不是頁首正在看的人（V2 第 1 輪 C1）', () => {
  // 以前頁首選著媽媽時，男生拿手機問自己的感情，用神套女生的官鬼；占卜的「你」是拿手機的人（.claude/rules/who-voice.md）
  const me = { id: 'a', self: true, gender: '男' };
  const mom = { id: 'b', gender: '女' };
  assert.equal(askerGender([mom, me]), '男');
  assert.equal(askerGender([mom]), null);
  assert.equal(askerGender([{ id: 'c', self: true }]), null);
  assert.equal(askerGender(null), null);
  const when = { y: 2026, m: 12, d: 19, h: 10, mi: 30 };
  const love = analyzeLiuyao(castByTime(when), { when, topic: 'love', gender: askerGender([mom, me]) });
  assert.equal(love.target.qin, '妻財');
  assert.equal(love.yong.qin, '妻財');
});

test('名詞白話：六爻卡的「忌神」要講六爻的意思（剋用神的那一爻），不能只講八字的五行', () => {
  // 六爻卡「原神、忌神、仇神」那一段的說明（views/jiehuo.js godsBlock）；名詞白話按鈕照這張卡的字比對
  const card = '用神代表你問的事；原神生用神（幫手），忌神剋用神（阻力），仇神生忌神又剋原神（幫倒忙）。';
  const ji = termsIn(card).find((x) => x.term === '忌神');
  assert.ok(ji, '六爻卡要比對得到忌神');
  // 同一個詞兩派意思不同（比照「伏吟」）：八字的五行、六爻剋用神的爻都要寫到
  assert.match(ji.text, /六爻是剋用神/);
  assert.match(ji.text, /八字是.*五行/);
});
