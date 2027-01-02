// 家人關係、八字老師卡照年紀講（看孩子第七輪）：孩子和大人之間的相處、今年家裡要注意，八字老師卡的「怎麼補」、化解、
// 這十年怎麼走、老師叮嚀，孩子講孩子做得到的事、六十歲以上講長輩做得到的事；判斷（誰生誰、誰剋誰、喜用、運的好壞）不變，
// 上班年紀的講法一字不差。離線可跑。
// 2026-12-17 用虛構的人重現（我＝1990/8/15 06:20 男，小寶 2020/5/5 10:00 男，小安 2011/9/9 08:00 女，小豆 2023/8/22 01:00 男，
// 小美 1992/7/7 女，媽媽 1962/11/20 09:00 女，阿嬤 1945/2/2 07:00 女）：
// 家人關係「小寶的土剋你的水：小寶比較強勢、主導，你容易覺得被管」「小寶說話放軟、多問你的想法」
// 「生肖相沖：買房、換工作這類大事先商量」「小豆付出比較多：小美多表達感謝、也主動分擔」、三歲的小豆「自己與伴侶方面變動大」；
// 八字老師卡看小寶「把專長變成收入：接案、副業或爭取績效獎金。訂好理財計畫，每月固定存、固定投資」「出差、找工作優先往北方」，
// 看阿嬤「進修、考證照：學歷和專業是阿嬤的護身符」「家裡和辦公桌」，還沒起運的孩子第一步大運在將來卻講「趁現在做」。

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen, ganzhiTone, liunian } from '../js/core/bazi.js';
import { personalDirections } from '../js/core/fengshui.js';
import { memberOf, pairOf, familyOverview, seenFromMe } from '../js/core/family.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { baziMaster, yunClosing } from '../js/core/master-texts.js';
import { dominantShishen } from '../js/core/reading.js';
import { DAYMASTER } from '../js/core/reading-texts.js';
import { geju } from '../js/core/geju.js';
import { lifeAt } from '../js/core/age.js';
import { YOUNG_LIUNIAN } from '../js/core/age.js';
import { pickTop } from '../js/core/master-pick.js';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad, totMaster } from './helpers/tot.js';

const YEAR = 2026;
const TODAY = { y: YEAR, m: 12, d: 16 };
const at = (date, time) => ({ date, time, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' });
const baziOf = (date, time, gender) => buildBazi(at(date, time), { gender, today: TODAY });
/** 家人關係畫面同一套（tool-family.js）：year 給了才知道誰未滿 18 歲 */
function member(name, gender, date, time, year = YEAR) {
  const bazi = baziOf(date, time, gender);
  return memberOf({ id: name, name, gender, bazi, ys: yongShen(bazi), kua: personalDirections(date, gender), year });
}
const PEOPLE = [
  ['你', '男', { y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }],
  ['小寶', '男', { y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }],
  ['小安', '女', { y: 2011, m: 9, d: 9 }, { h: 8, mi: 0 }],
  ['小豆', '男', { y: 2023, m: 8, d: 22 }, { h: 1, mi: 0 }],
  ['小美', '女', { y: 1992, m: 7, d: 7 }, null],
  ['媽媽', '女', { y: 1962, m: 11, d: 20 }, { h: 9, mi: 0 }],
  ['阿嬤', '女', { y: 1945, m: 2, d: 2 }, { h: 7, mi: 0 }],
  // 屬馬的十二歲孩子：和屬鼠的小寶生肖六沖（兩個孩子之間的相沖）
  ['小樂', '男', { y: 2014, m: 6, d: 1 }, null],
];
const M = Object.fromEntries(PEOPLE.map(([n, g, d, t]) => [n, member(n, g, d, t)]));
// 學齡前（未滿 6 歲，2027-01-02）：三歲的小豆在上面，這裡多兩個——十個月大的小芽、三歲的小米
const TOTS = [['小芽', '女', { y: 2026, m: 2, d: 10 }, { h: 10, mi: 0 }], ['小米', '男', { y: 2023, m: 7, d: 18 }, { h: 15, mi: 30 }]];
for (const [n, g, d, t] of TOTS) M[n] = member(n, g, d, t);
// 不給年份＝以前的做法（全部當大人）：拿來比「判斷不變」
const OLD = Object.fromEntries([...PEOPLE, ...TOTS].map(([n, g, d, t]) => [n, member(n, g, d, t, null)]));
const pair = (x, y, P = M) => pairOf(P[x], P[y], x, y);
const texts = (r) => [...r.notes.map((n) => n.text), ...r.tips];
// 孩子聽不懂、做不到的大人講法（家人關係）
const ADULT_PAIR = /買房|換工作|伴侶|互相吸引|重大決定|多問.{1,3}的想法|有不同意見要早點說|主動分擔|付出比較多|不必無限付出|比較強勢、主導，(你|媽媽|阿嬤|小美)容易覺得被管/;

test('家人關係：誰未滿 18 歲、誰還沒上學照今年的實歲算；沒給年份當大人', () => {
  assert.deepEqual(PEOPLE.map(([n]) => M[n].young), [false, true, true, true, false, false, false, true]);
  assert.ok(PEOPLE.every(([n]) => OLD[n].young === false && OLD[n].tot === false));
  assert.deepEqual([...PEOPLE, ...TOTS].filter(([n]) => M[n].tot).map(([n]) => n), ['小豆', '小芽', '小米']);
  // 滿 6 歲那一年（2020 年生，2026 年 6 歲）就照上學的孩子講
  assert.equal(member('六歲', '女', { y: 2020, m: 12, d: 31 }, null).tot, false);
  assert.equal(member('五歲', '女', { y: 2021, m: 1, d: 1 }, null).tot, true);
  // 剛滿 18 歲（2008 年生，2026 年 18 歲）就是大人
  assert.equal(member('十八', '女', { y: 2008, m: 3, d: 3 }, null).young, false);
  assert.equal(member('十七', '女', { y: 2009, m: 3, d: 3 }, null).young, true);
});

test('大人和孩子之間：孩子剋大人講成有主見、大人剋孩子的做法講給大人聽，生肖相沖講搬家轉學', () => {
  const bao = pair('你', '小寶');
  assert.equal(bao.notes[0].text, '小寶的土剋你的水：小寶很有主見，你容易拗不過小寶。');
  assert.ok(bao.tips.includes('小寶有主見：你把規矩和理由先講清楚，該堅持的溫和堅持，不要硬碰硬。'), bao.tips.join('｜'));
  assert.ok(bao.tips.includes('生肖相沖：搬家、轉學這類大事，先跟小寶說清楚，不要突然宣布。'), bao.tips.join('｜'));
  const an = pair('你', '小安');
  assert.equal(an.notes[0].text, '你的水剋小安的火：你比較強勢、主導，小安容易覺得被管。');
  assert.ok(an.tips.includes('你說話放軟、多聽小安說；小安鬧脾氣或不說話時，先問原因，不要只下命令。'), an.tips.join('｜'));
  assert.ok(an.notes.some((n) => n.text === '日主壬、丁相合：彼此有默契、很投緣。'));
  const le = pair('你', '小樂');
  assert.equal(le.notes[0].text, '你和小樂的日主都屬水：個性很像，脾氣一來容易互不相讓。');
  assert.equal(le.tips[0], '同一型的人：你先退一步，等小樂冷靜下來再講道理。');
  // 順序反過來（孩子寫在前面）講的是同一件事
  assert.equal(pair('小寶', '你').notes[0].text, '小寶的土剋你的水：小寶很有主見，你容易拗不過小寶。');
  assert.equal(pair('小樂', '你').tips[0], '同一型的人：你先退一步，等小樂冷靜下來再講道理。');
  assert.ok(pair('小安', '你').tips.includes('你說話放軟、多聽小安說；小安鬧脾氣或不說話時，先問原因，不要只下命令。'), pair('小安', '你').tips.join('｜'));
  for (const [x, y] of [['你', '小寶'], ['你', '小安'], ['你', '小樂'], ['你', '小豆'], ['媽媽', '小寶'], ['阿嬤', '小安'], ['阿嬤', '小豆'], ['小美', '小寶']]) {
    for (const t of texts(pair(x, y))) assert.doesNotMatch(t, ADULT_PAIR, `${x}↔${y}：${t}`);
  }
});

test('大人和孩子之間：大人生孩子講照顧之餘也顧自己，孩子生大人講成開心果', () => {
  const an = pair('小美', '小安');
  assert.equal(an.notes[0].text, '小美的木生小安的火：小美比較會照顧、付出給小安。');
  assert.equal(an.tips[0], '小美照顧小安之餘，也要照顧自己；教小安說謝謝、自己的事自己做。');
  const le = pair('小美', '小樂');
  assert.equal(le.notes[0].text, '小樂的水生小美的木：小樂是小美的開心果，常給小美力氣。');
  assert.ok(le.tips.includes('小美多陪小樂、多謝謝小樂的貼心，關係會更穩。'), le.tips.join('｜'));
  assert.equal(pair('小樂', '小美').notes[0].text, '小樂的水生小美的木：小樂是小美的開心果，常給小美力氣。');
  assert.equal(pair('小安', '小美').tips[0], '小美照顧小安之餘，也要照顧自己；教小安說謝謝、自己的事自己做。');
});

test('兩個孩子之間照兄弟姊妹的講法，只有生肖相沖的做法換成孩子之間的', () => {
  const clash = pair('小寶', '小樂');
  assert.equal(clash.notes[0].text, '小寶的土剋小樂的水：小寶比較強勢、主導，小樂容易覺得被管。');
  assert.ok(clash.tips.includes('小寶說話放軟、多問小樂的想法；小樂有不同意見要早點說，不要悶著。'), clash.tips.join('｜'));
  assert.ok(clash.notes.some((n) => n.text.includes('生肖六沖')), clash.notes.map((n) => n.text).join('｜'));
  assert.ok(clash.tips.includes('生肖相沖：東西先講好怎麼分、怎麼輪流，吵起來先分開冷靜。'), clash.tips.join('｜'));
  assert.ok(!clash.tips.some((t) => /買房|換工作/.test(t)));
});

test('日柱天剋地沖：有孩子時不講「重大決定一定先溝通」，兩個大人照原本的說法', () => {
  // 找日柱丙午的人（和你的壬子天剋地沖）：孩子一個、大人一個
  const find = (y) => {
    for (let d = 1; d <= 120; d += 1) {
      const date = { y, m: 1 + Math.floor((d - 1) / 28), d: 1 + ((d - 1) % 28) };
      const b = baziOf(date, { h: 12, mi: 0 }, '女');
      if (b.pillars[2].gan === '丙' && b.pillars[2].zhi === '午') return date;
    }
    throw new Error(`${y} 年前四個月找不到丙午日`);
  };
  const kid = member('小晴', '女', find(2016), { h: 12, mi: 0 });
  const adult = member('同事', '女', find(1985), { h: 12, mi: 0 });
  const k = pairOf(M.你, kid, '你', '小晴').notes.find((n) => n.text.includes('天剋地沖'));
  const a = pairOf(M.你, adult, '你', '同事').notes.find((n) => n.text.includes('天剋地沖'));
  assert.equal(k.text, '日柱壬子和丙午天剋地沖：觀念差很多，多聽對方說，有事先講清楚再做。');
  assert.equal(a.text, '日柱壬子和丙午天剋地沖：觀念差很多，重大決定一定先溝通。');
});

// 學齡前只有三句結論換說法：「要溝通」「各自獨立」「你要多體諒」對一歲的孩子說不通（好壞 tone、分數照算）
const TOT_LABEL = [
  [/^容易摩擦，要多溝通$/, /^步調不一樣，要多一點耐心$/],
  [/^平穩，各自獨立$/, /^平穩，慢慢養感情$/],
  [/^(.+)幫(.+)比較多，\2要多體諒\1/, /^(.+)幫(.+)比較多，\1也要有人(?:換手|疼)/],
];
test('只換講法：每一對的結論、分數、通關、幾條依據都和不分年紀時一樣（學齡前的結論只換三種說法）；兩個大人一字不差', () => {
  const names = [...PEOPLE, ...TOTS].map(([n]) => n);
  let changed = 0;
  const relabelled = new Set();
  for (const x of names) {
    for (const y of names) {
      if (x === y) continue;
      const now = pair(x, y);
      const before = pair(x, y, OLD);
      if (now.label !== before.label) {
        assert.ok(M[x].tot || M[y].tot, `${x}↔${y}：沒有學齡前的孩子，結論不能換字（${now.label}）`);
        const k = TOT_LABEL.findIndex(([was, is]) => was.test(before.label) && is.test(now.label));
        assert.ok(k >= 0, `${x}↔${y}：${before.label} → ${now.label}`);
        relabelled.add(k);
      }
      assert.equal(now.tone, before.tone, `${x}↔${y}`);
      assert.deepEqual(now.score, before.score, `${x}↔${y}`);
      assert.deepEqual(now.facts, before.facts, `${x}↔${y}`);
      assert.equal(now.bridge, before.bridge, `${x}↔${y}`);
      assert.deepEqual(now.notes.map((n) => n.tone), before.notes.map((n) => n.tone), `${x}↔${y}`);
      assert.equal(now.tips.length, before.tips.length, `${x}↔${y}`);
      if (!M[x].young && !M[y].young) assert.deepEqual(now, before, `${x}↔${y} 兩個大人`);
      else if (JSON.stringify(now) !== JSON.stringify(before)) changed += 1;
    }
  }
  assert.ok(changed >= 20, `有孩子的組合真的換了講法（${changed} 組）`);
  assert.equal(relabelled.size, TOT_LABEL.length, `學齡前的三種說法都碰到（${[...relabelled].join('、')}）`);
});

// 2027-01-02 用虛構的小芽（十個月大）重現：「等小芽冷靜下來再講道理」「教小芽說謝謝、自己的事自己做」「小芽比較強勢、主導，小寶容易覺得被管」
test('學齡前和大人之間：講大人怎麼抱、怎麼哄、怎麼換手，不叫孩子講道理、說謝謝、自己的事自己做', () => {
  const same = pair('你', '小豆');
  assert.equal(same.notes[0].text, '你和小豆的日主都屬水：個性很像，一個急起來，另一個也跟著急。');
  assert.equal(same.tips[0], '同一型的人：你先靜下來，抱一抱、哄一哄，小豆就跟著靜下來。');
  assert.equal(pair('小豆', '你').tips[0], same.tips[0], '順序反過來講的是同一件事');
  assert.ok(pair('你', '小芽').tips.includes('你照顧小芽之餘，也要照顧自己：累了就換人接手，睡夠了再陪。'));
  assert.ok(pair('小美', '小豆').tips.includes('小美每天留一段時間專心陪小豆，抱一抱、說說話，感情就是這樣養出來的。'));
  const mi = pair('你', '小米');
  assert.equal(mi.notes[0].text, '你的水剋小米的火：你比較急、比較主導，小米容易緊張。');
  assert.ok(mi.tips.includes('你說話放軟；小米哭鬧的時候先抱起來，看看是餓了、累了還是不舒服，不急著糾正。'), mi.tips.join('｜'));
  // 累到想發脾氣：先把孩子放在安全的地方，不是叫孩子冷靜
  assert.ok(same.tips.includes('累到想發脾氣的時候，先把小豆放在安全的地方，喘口氣再回來抱。'), same.tips.join('｜'));
});

test('學齡前的兄弟姊妹：講給旁邊的大人聽；誰強誰讓照算，不寫「主導」「被管」，也不叫孩子「帶」', () => {
  const r = pair('小寶', '小豆');
  assert.equal(r.notes[0].text, '小寶的土剋小豆的水：小寶想要什麼比較堅持，小豆常常是讓的那個。');
  assert.ok(r.tips.includes('小寶比較堅持：玩的時候大人在旁邊看著，小豆也要玩得到。'), r.tips.join('｜'));
  assert.equal(pair('小樂', '小豆').tips[0], '同一型的孩子：玩具、點心各準備一份，大人不比較誰乖。');
  assert.ok(pair('小米', '小芽').tips.includes('小芽常讓著小米：大人多疼小芽一點，不要每次都叫同一個讓。'));
  assert.match(pair('小豆', '小米').label, /^小米幫小豆比較多，小米也要有人疼/);
});

test('學齡前的每一對：看得到的字都不寫孩子還做不到的事', () => {
  const NO = /講道理|說謝謝|自己的事自己做|強勢、主導|被管|有不同意見|多問.{1,3}的想法|互相吸引|重大決定|溝通/;
  const names = [...PEOPLE, ...TOTS].map(([n]) => n);
  let n = 0;
  for (const x of names) {
    for (const y of names) {
      if (x === y || !(M[x].tot || M[y].tot)) continue;
      const r = pair(x, y);
      for (const t of [r.label, ...texts(r)]) {
        n += 1;
        assert.equal(totBad(t), null, `${x}↔${y}：${t}`);
        assert.doesNotMatch(t, NO, `${x}↔${y}：${t}`);
      }
    }
  }
  assert.ok(n > 300, `掃了 ${n} 句`);
});

test('今年家裡要注意：孩子的太歲和流年沖剋講家人多陪伴（不寫重大決定、伴侶），大人照原本的說法', () => {
  const list = PEOPLE.map(([n]) => M[n]);
  const now = familyOverview(list, YEAR).watch;
  const before = familyOverview(PEOPLE.map(([n]) => OLD[n]), YEAR).watch;
  const of = (w, n) => (w.find((x) => x.name === n) || { items: [] }).items;
  assert.deepEqual(of(now, '小寶'), ['今年沖太歲：家人多陪伴、多照應；民俗可以安太歲。']);
  assert.deepEqual(of(now, '小豆'), ['今年破太歲：家人多陪伴、多照應；民俗可以安太歲。', '流年丙午和日柱壬子天剋地沖（反吟）：自己的生活與心情方面變動大，家人多陪伴、多照應。']);
  assert.deepEqual(of(before, '小豆')[1], '流年丙午和日柱壬子天剋地沖（反吟）：自己與伴侶方面變動大，重大決定多想一步。');
  for (const w of now) {
    if (M[w.name].young) for (const t of w.items) assert.doesNotMatch(t, /重大決定|伴侶|子女|工作/, `${w.name}：${t}`);
    else assert.deepEqual(w.items, of(before, w.name), `${w.name} 是大人`);
  }
  assert.deepEqual(now.map((w) => w.name), before.map((w) => w.name), '誰要注意不變');
});

test('流年沖剋的孩子講法（liunian 帶 age.js 的 YOUNG_LIUNIAN）：沖哪一柱、哪一種照算，各柱管的事換成孩子的', () => {
  for (const [n, g, d, t] of PEOPLE) {
    const b = baziOf(d, t, g);
    for (let y = 2026; y <= 2040; y += 1) {
      const [kid] = liunian(b, [y], YOUNG_LIUNIAN);
      const [adult] = liunian(b, [y]);
      assert.deepEqual(kid.triggers.map((x) => [x.type, x.pillar]), adult.triggers.map((x) => [x.type, x.pillar]), `${n} ${y}`);
      assert.deepEqual(kid.relations.map((x) => [x.type, x.pillar]), adult.relations.map((x) => [x.type, x.pillar]), `${n} ${y}`);
      for (const x of [...kid.triggers, ...kid.relations]) assert.doesNotMatch(x.text, /伴侶|子女|工作|重大決定/, `${n} ${y}：${x.text}`);
    }
  }
});

// ── 八字老師卡
/** 畫面上的八字老師卡（destiny.js drawBazi 同一套參數） */
function card(date, time, gender, life) {
  const b = baziOf(date, time, gender);
  const ys = yongShen(b);
  const g = geju(b);
  const cur = b.yun ? b.yun.list.find((d) => d.current) : null;
  const next = cur ? b.yun.list[b.yun.list.indexOf(cur) + 1] : null;
  return {
    b,
    m: baziMaster({
      name: '小寶', ys, gejuStatus: g ? g.status : null,
      dayun: cur ? { ganzhi: cur.ganzhi, tone: ganzhiTone(b, cur.ganzhi) } : null,
      dm: b.dayMaster, image: DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, ''),
      dom: dominantShishen(b), geju: g, nextYun: next ? { ganzhi: next.ganzhi, startYear: next.startYear, tone: ganzhiTone(b, next.ganzhi) } : null,
      year: YEAR, birthYear: b.birthYear, life,
      yunList: b.yun ? b.yun.list.map((d) => ({ ganzhi: d.ganzhi, startYear: d.startYear, endYear: d.endYear, tone: ganzhiTone(b, d.ganzhi) })) : null,
    }),
  };
}
/** 做法：看得到的怎麼做、叮嚀、化解、搭配看（「為什麼」講的是命盤本來的意思，不算叫人去做） */
const doTexts = (m) => [m.closing, ...m.points.map((p) => p.claim), ...m.points.map((p) => p.so), ...m.remedies.flatMap((r) => r.steps), ...m.combos.map((c) => c.why)].filter(Boolean);
const KID_NO = /接案|副業|績效|理財計畫|投資|出差|找工作|辦公桌|同業公會|進修|考證照|學歷|擔保|作保|借錢|合夥|創業|換跑道|置產|存款|存糧|工作上|提案|教課|組織|收入|賺錢|拼一下|行業|專業|夥伴|大事/;
// 「賺錢的眼光好」講的是個性（十神最多的是財），不算叫長輩去賺錢；擋的是「賺錢也要留休息的時間」這種做法。
// 長輩講「朋友、夥伴多」（老夥伴）不擋；孩子的「夥伴」是工作上的，KID_NO 擋
const OLD_NO = /接案|副業|績效|理財計畫|固定投資|出差|找工作|辦公桌|同業公會|進修|考證照|學歷|創業|換跑道|置產|工作上|提案|教課|組織|拼一下|行業|讀書|功課|書包|才藝|爸媽|下一步大運的本錢|賺錢也要|專業/;
// 孩子（2009–2025 年生，2026 年未滿 18 歲）、長輩（1930–1965 年生）各挑一批：日期、時辰錯開，五種喜用、順逆運、成格破格都碰得到
const KIDS = Array.from({ length: 51 }, (_, i) => [{ y: 2009 + (i % 17), m: 1 + ((i * 5) % 12), d: 1 + ((i * 7) % 28) }, { h: (i * 5) % 24, mi: 0 }, i % 2 ? '女' : '男']);
const ELDERS = Array.from({ length: 36 }, (_, i) => [{ y: 1930 + i, m: 1 + ((i * 7) % 12), d: 1 + ((i * 11) % 28) }, { h: (i * 7) % 24, mi: 30 }, i % 2 ? '男' : '女']);

// 斷語的判斷是「——」前面（命好不好、日主、強弱、最需要哪個五行）；後面講那個五行代表什麼，
// 12/17 第九輪起兩處照年紀講（孩子不講金錢、長輩不講長輩的支持），見 master-texts.js 的 ROLE_NEED_LIFE
const judged = (v) => v.split('——')[0];
const meant = (v) => v.split('——')[1] || '';

test('八字老師卡看孩子（學齡前、上學的）：怎麼補、化解、這十年怎麼走、叮嚀講孩子做得到的事；判斷（斷語、幾點、好壞、補什麼五行）和大人版一樣', () => {
  const roles = { tot: new Set(), young: new Set() };
  for (const [date, time, gender] of KIDS) {
    const label = `${date.y}/${date.m}/${date.d}`;
    const life = lifeAt(date.y, YEAR);
    assert.equal(life, date.y > YEAR - 6 ? 'tot' : 'young', label);
    const { b, m } = card(date, time, gender, life);
    const { m: w } = card(date, time, gender, 'work');
    for (const t of doTexts(m)) assert.doesNotMatch(t, KID_NO, `${label}：${t}`);
    // 學齡前：整張卡看得到的字（含「為什麼」）也不寫功課、讀書、考試、同學、老師
    if (life === 'tot') assert.deepEqual(totMaster(m), [], label);
    assert.deepEqual(lintMaster(m, { birthYear: b.birthYear, year: YEAR }), [], label);
    assert.equal(judged(m.verdict), judged(w.verdict), label);
    assert.doesNotMatch(meant(m.verdict), /金錢/, label);
    assert.equal(m.badge, w.badge, label);
    assert.deepEqual(m.points.map((p) => p.tone), w.points.map((p) => p.tone), label);
    assert.deepEqual(m.remedies.map((r) => r.title), w.remedies.map((r) => r.title), label);
    roles[life].add(m.points[1].claim.split('：')[1]);
  }
  for (const [k, s] of Object.entries(roles)) assert.ok(s.size >= 4, `${k} 碰到的「怎麼補」走法：${[...s].join('、')}`);
});

test('八字老師卡看六十歲以上：不叫長輩進修考證照、出差找工作、創業換跑道，判斷和大人版一樣', () => {
  for (const [date, time, gender] of ELDERS) {
    const label = `${date.y}/${date.m}/${date.d}`;
    assert.equal(lifeAt(date.y, YEAR), 'old', label);
    const { b, m } = card(date, time, gender, 'old');
    const { m: w } = card(date, time, gender, 'work');
    for (const t of doTexts(m)) assert.doesNotMatch(t, OLD_NO, `${label}：${t}`);
    assert.deepEqual(lintMaster(m, { birthYear: b.birthYear, year: YEAR }), [], label);
    assert.equal(judged(m.verdict), judged(w.verdict), label);
    assert.doesNotMatch(meant(m.verdict), /長輩/, label);
    assert.deepEqual(m.points.map((p) => p.tone), w.points.map((p) => p.tone), label);
    assert.deepEqual(m.remedies.map((r) => r.title), w.remedies.map((r) => r.title), label);
  }
});

// 2026-12-17 掃 1930–2025 年生各一個生日、四個時辰、男女（照年紀給講法）：約 4% 的叮嚀重講大運那一點寫過的轉運年
// （「2027 年（51 歲）轉為順風運」→「2027 年（51 歲）起轉順」），或重講格局那一點的「先把一兩個強項做深」，各年紀都有
test('八字老師卡各年紀掃一遍：叮嚀不重講大運那一點寫過的轉運年、不重講格局那一點的做法，看得到的字都過口吻檢查', () => {
  let n = 0;
  for (let y = 1930; y <= 2025; y += 1) {
    const date = { y, m: 1 + ((y * 7) % 12), d: 1 + ((y * 5) % 27) };
    for (const h of [1, 7, 13, 19]) {
      for (const gender of ['男', '女']) {
        const life = lifeAt(y, YEAR);
        const { b, m } = card(date, { h, mi: 0 }, gender, life);
        assert.deepEqual(lintMaster(m, { birthYear: b.birthYear, year: YEAR }), [], `${y}/${date.m}/${date.d} ${h} 時 ${gender}（${life}）`);
        n += 1;
      }
    }
  }
  assert.equal(n, 768);
});

test('八字老師卡：重現的三個人（小寶、阿嬤、你）', () => {
  const bao = card({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男', 'young').m;
  assert.equal(bao.points[1].claim, '怎麼補「水」：學了就用、做出成果');
  assert.equal(bao.points[1].so, '學了就做出東西：作品、比賽、幫家裡做事都是成果。從小學管零用錢：記帳，先存一半再花。');
  assert.deepEqual(bao.remedies[0].steps.slice(0, 3), ['顏色：衣服、書包、文具用藍色、黑色，其次白色、金色、銀色。', '方位：書桌、床頭朝北方。', '房間和書桌：多放魚缸、水耕植物、藍黑色系布置。']);
  const ma = card({ y: 1945, m: 2, d: 2 }, { h: 7, mi: 0 }, '女', 'old').m;
  assert.equal(ma.points[1].so, '遇到不懂的事先問家人或信得過的人，不要自己硬撐。學一樣新東西：書法、樂器、用手機都好，腦筋越用越靈活。');
  assert.deepEqual(ma.remedies[0].steps.slice(1, 3), ['方位：床頭、常坐的位子朝西方。', '家裡：多放金屬擺件、白色系布置。']);
  // 日主的比喻照用，位置講得到的事：孩子沒有「專業」、不「經營」，長輩講把拿手的事做深
  const role = (y, d, life) => card({ y, m: 3, d }, { h: 12, mi: 0 }, '女', life).m.points[0].claim;
  assert.equal(role(2018, 6, 'young'), '燭光照近不照遠，把一樣本事學精就會發光');
  assert.equal(role(2018, 8, 'young'), '田園要用心耕，適合照顧人，把事情慢慢養大');
  assert.equal(role(1950, 3, 'old'), '燭光照近不照遠，把拿手的事做深就會發光');
  assert.equal(role(1950, 3, 'work'), '燭光照近不照遠，把一門專業做深就會發光');
  // 能量偏弱的那一句（強弱兩面講）：孩子顧體力和功課、找朋友，長輩有事找家人朋友商量
  assert.equal(card({ y: 2016, m: 2, d: 8 }, { h: 0, mi: 0 }, '男', 'young').m.points[0].so, '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力和功課、找可靠的朋友，不要一個人硬撐。');
  assert.equal(card({ y: 2016, m: 2, d: 8 }, { h: 0, mi: 0 }, '男', 'old').m.points[0].so, '講好聽是隨和、會配合，講難聽是容易被人牽著走：先顧好體力，有事找可靠的家人朋友商量，不要一個人硬撐。');
  // 能量足的那一句（第十八輪）：六歲的小寶不講「大事接得住，重要的決定多聽一個人的意見」，講自己的事肯扛、做決定前聽家人和老師的；
  // 強弱照算（同一張盤當大人、長輩看照原本的說法）
  assert.equal(bao.points[0].so, '講好聽是有主見，講難聽是固執：自己的事肯扛，做決定前多聽家人、老師的意見。');
  for (const life of ['work', 'old']) {
    assert.equal(card({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男', life).m.points[0].so, '講好聽是有主見，講難聽是固執：大事接得住，重要的決定多聽一個人的意見。', life);
  }
  // 上班年紀照原本的說法（不給 life 也一樣）
  const me = card({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }, '男', 'work').m;
  assert.equal(me.points[1].so, '把專長變成收入：接案、副業或爭取績效獎金。訂好理財計畫，每月固定存、固定投資。');
  assert.equal(me.remedies[0].steps[1], '方位：書桌、床頭朝南方；出差、找工作優先往南方。');
  assert.deepEqual(card({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }, '男', undefined).m, me);
});

test('八字叮嚀：大運那一點、格局缺口那一點進了三行結論才不重講；只在完整解讀裡時照講轉運那一年（收起來看得出壓力從哪年開始）', () => {
  const shown = (m, re) => pickTop(m.points).some((p) => re.test(p.claim));
  // 61 歲：「現在這十年是逆風運，2031 年（66 歲）轉為順風運」在三行結論 → 叮嚀不再講「2031 年（66 歲）起轉順」，改講順到哪一年。
  // V2 A3 前用 1965/4/25 01:00（中和盤），次要喜用改了以後這十年變成好壞參半，換成身強的 1965/7/25 07:00
  const a = card({ y: 1965, m: 7, d: 25 }, { h: 7, mi: 0 }, '男', 'old').m;
  assert.ok(shown(a, /2031 年（66 歲）轉為順風運/));
  assert.equal(a.closing, '2026–2030（61–65 歲）這 5 年壓力多一點：守住就是贏，後面順到 2050 年（85 歲）。');
  // 36 歲（王小明）：「2028 年（38 歲）轉為逆風運」只在完整解讀 → 叮嚀照講 2028（只看叮嚀和三行，才知道壓力從 2028 開始）
  const b = card({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }, '男', 'work').m;
  assert.ok(!shown(b, /轉為/));
  assert.equal(b.closing, '2028–2037（38–47 歲）這 10 年壓力多一點：趁現在多存糧，到時守住就是贏。');
  // 格局有缺口那一點（先把一兩個強項做深）在三行結論 → 大運起伏不大的叮嚀不再講一次
  const c = card({ y: 1934, m: 3, d: 18 }, { h: 7, mi: 0 }, '女', 'work').m;
  assert.ok(shown(c, /但有缺口$/));
  assert.equal(c.closing, '大運起伏不大：不靠衝刺靠累積，到老都穩。');
  assert.equal(card({ y: 1934, m: 3, d: 18 }, { h: 7, mi: 0 }, '女', 'old').m.closing, '大運起伏不大：身體顧好，日子就過得安穩。');
});

test('八字叮嚀：還沒起運的孩子，第一步大運在將來，不講「趁現在做」；起運後照段落講孩子的做法', () => {
  const list = [{ startYear: 2030, endYear: 2039, w: 'good' }, { startYear: 2040, endYear: 2049, w: 'bad' }];
  assert.equal(yunClosing(list, 2026, 2020, 'young'), '2030–2039（10–19 歲）這 10 年走順運：現在先打底，不用急。');
  assert.equal(yunClosing([{ startYear: 2030, endYear: 2039, w: 'bad' }, { startYear: 2040, endYear: 2049, w: 'good' }], 2026, 2020, 'young'),
    '2030–2039（10–19 歲）這 10 年壓力多一點：現在把身體和讀書的底子打好，到時穩得住。');
  assert.equal(yunClosing([{ startYear: 2030, endYear: 2039, w: 'mixed' }, { startYear: 2040, endYear: 2049, w: 'good' }], 2026, 2020, 'young'),
    '2040–2049（20–29 歲）這 10 年走順運：現在先打底，不用急。');
  // 起運以後：現在順、現在逆
  assert.equal(yunClosing([{ startYear: 2021, endYear: 2030, w: 'good' }, { startYear: 2031, endYear: 2040, w: 'bad' }], 2026, 2011, 'young'),
    '2026–2030（15–19 歲）這 5 年走順運：多試、多學，興趣就是本錢。');
  assert.equal(yunClosing([{ startYear: 2021, endYear: 2030, w: 'bad' }, { startYear: 2031, endYear: 2040, w: 'good' }], 2026, 2011, 'young'),
    '2026–2030（15–19 歲）這 5 年壓力多一點：顧好身體和功課，2031 年（20 歲）起轉順。');
  assert.equal(yunClosing([{ startYear: 2021, endYear: 2030, w: 'bad' }], 2026, 2011, 'young'), '2026–2030（15–19 歲）這 5 年壓力多一點：顧好身體和作息，一步一步來。');
  // 長輩現在走順運：不講「拼一下」
  assert.equal(yunClosing([{ startYear: 2024, endYear: 2033, w: 'good' }], 2026, 1962, 'old'), '2026–2033（64–71 歲）這 8 年走順運：身體顧好，好運才用得上。');
  // 上班年紀照原本的說法
  assert.equal(yunClosing([{ startYear: 2024, endYear: 2033, w: 'good' }], 2026, 1990), '2026–2033（36–43 歲）這 8 年走順運：想做的大事趁現在做，拼一下就有成果。');
});

// 第二十四輪：「從你的命盤看子女」的紫微那一行，星的白話照這位家人的年紀講。
// 2026-12-18 重現：你（1990/8/15 06:20 男）的子女宮是武曲、貪狼，看六歲的小寶、十五歲的小安都寫「多才多藝、交際廣、慾望強」
test('從你的命盤看子女：紫微子女宮的星照這位家人的年紀講（小寶 6 歲、小安 15 歲不寫「慾望強」）；大人照原句，其他行一字不差', () => {
  const zw = buildZiwei(at({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }), { gender: '男', at: TODAY });
  const seen = (o, young) => seenFromMe(M.你, 'child', o.gender, { myGender: '男', ziwei: zw, year: YEAR, young }).lines.map((l) => l.text);
  const zwLine = (lines) => lines.find((t) => t.startsWith('紫微子女宮'));
  for (const n of ['小寶', '小安']) {
    assert.equal(M[n].young, true, n);
    const kid = seen(M[n], M[n].young);
    const adult = seen(M[n], false);
    assert.equal(zwLine(kid), '紫微子女宮是武曲（廟）、貪狼（廟）：你眼中的子女務實、直接、重承諾，多才多藝、交際廣、想要的東西多。');
    assert.equal(zwLine(adult), '紫微子女宮是武曲（廟）、貪狼（廟）：你眼中的子女務實、直接、重承諾，多才多藝、交際廣、慾望強。');
    // 只換星的白話：子女星、時柱、四化那幾行和大人版一樣
    assert.deepEqual(kid.filter((t) => t !== zwLine(kid)), adult.filter((t) => t !== zwLine(adult)), n);
  }
  // 沒給 young（以前的呼叫方式、大人）照原句
  assert.match(zwLine(seenFromMe(M.你, 'child', '女', { myGender: '男', ziwei: zw, year: YEAR }).lines.map((l) => l.text)), /慾望強/);
});
