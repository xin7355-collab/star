// App 主人（名單上的「我」）未滿 18 歲、看的是大人（2026-12-17 第六輪，用虛構的小安 2011/9/9 08:00 女、15 歲重現）：
// 1. 打開媽媽的卡片，「反過來」寫「你是媽媽的「帶資源和機會給她的人」」、標「也需要」，叫孩子「有機會、有資源時，先想到她」；
//    爸爸是「給他目標、管得住他的人」，阿傑（38 歲）是「跟他並肩打拚的人」。
// 2. 看爸爸的「我需要的人」：最上面寫「你是他的「給他目標、管得住他的人」」，「怎麼做」叫 15 歲的孩子
//    「他接案子、談生意時，幫他介紹人脈」「有懂行的前輩、老師，介紹給他認識」，叮嚀「遇到了就幫他牽線」。
// 3. 看媽媽的頁面，名單註記把「我」當成孩子的名字：「未滿 18 歲的孩子不列進這五種人：我、小寶。」
// 4. 卡片的太歲：「這一年多關心他，大事陪他商量」——孩子陪大人商量大事、大人陪 6 歲的孩子商量大事都不像話。
// 孩子不是大人的幫手（和大人看孩子同一個規矩，people-need.js 的 kidOf）：名字用 KID_NAME、不標等級，做法是孩子做得到的事。
// 離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { PEOPLE_ROLES, peopleMaster, personOf, needLevels, quickText, traitsOf, kidOf, lifeOf } from '../js/core/people-need.js';
import { KID_NAME, KID_SKIP, ROLE_NAME, say } from '../js/core/people-texts.js';
import { backOf, backText, backKey, backNote, taisuiAhead, taisuiText, cardWhy } from '../js/core/person-card.js';
import { roleOf } from '../js/core/master-texts.js';
import { lintMaster } from './helpers/copy-lint.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';

const TODAY = { y: 2026, m: 12, d: 17 };
const at = (y, m, d, time = { h: 10, mi: 0 }) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: null, fold: null });
const chart = (input, gender = '男') => {
  const bazi = buildBazi(input, { gender, today: TODAY });
  return { bazi, ys: yongShen(bazi) };
};
// 虛構人物：小安（15 歲，App 主人）、媽媽陳美玲（64 歲）、爸爸林大明（51 歲）、林老師（46 歲）、阿傑（38 歲）、小寶（6 歲）
const TEEN = at(2011, 9, 9, { h: 8, mi: 0 });
const MOM = at(1962, 11, 20, { h: 9, mi: 0 });
const DAD = at(1975, 4, 4, { h: 7, mi: 0 });
const TEACHER = at(1980, 1, 10, { h: 14, mi: 0 });
const AJ = at(1988, 3, 3);
const KID = at(2020, 5, 5);
// 叫孩子替大人做的大人事：牽線、介紹人脈與前輩、帶人、給資源、訂目標管人（12/17 重現時抓到的原句）
const ADULT_HELP = /介紹|牽線|人脈|案子|生意|主管|教練|夥伴|帶新人|教學生|資源|訂好作息|回診|並肩打拚|管得住|給他目標|給她目標|指點他|指點她|扶持/;
const WX = ['木', '火', '土', '金', '水'];
// 看別人的頁面上對看的人說的話：最上面一行、需要的兩類的怎麼做、叮嚀（適量就好那幾點的怎麼做是講對方自己的，不在這裡）
const told = (m) => [m.lead, ...m.points.slice(0, 2).map((p) => p.so), m.closing].join('｜');

test('孩子看大人的卡片「反過來」：對媽媽來說，你是「…的孩子」，不標等級；做法是孩子做得到的事', () => {
  assert.equal(kidOf('young', 'old'), true); // 15 歲看 64 歲的媽媽
  assert.equal(kidOf('young', 'work'), true); // 15 歲看 51 歲的爸爸
  assert.equal(kidOf('young', 'young'), false); // 15 歲看 6 歲的小寶：照五種人
  assert.deepEqual(backText({ role: '財', level: 'also' }, { name: '媽媽', other: '她', life: 'old', kid: true }),
    { title: '對媽媽來說，你是「讓她有成就感的孩子」', badge: null, tip: '有進步、有好消息，記得告訴她。' });
  assert.deepEqual(backText({ role: '官殺', level: 'enough' }, { name: '爸爸', other: '他', life: 'work', kid: true }),
    { title: '對爸爸來說，你是「讓他更有責任感的孩子」', badge: null, tip: '自己的事自己做好，讓他少操心。' });
  const tips = new Set();
  for (const role of PEOPLE_ROLES) {
    for (const level of ['need', 'also', 'normal', 'enough']) {
      for (const [name, O, life] of [['媽媽', '她', 'old'], ['爸爸', '他', 'work'], ['林老師', '她', 'work']]) {
        const t = backText({ role, level }, { name, other: O, life, kid: true });
        assert.equal(t.title, `對${name}來說，你是「${say(KID_NAME, role, O)}」`);
        assert.equal(t.badge, null, `${role} ${level}：孩子不標等級`);
        assert.doesNotMatch(`${t.title}｜${t.tip}`, ADULT_HELP, t.tip);
        assert.deepEqual(jargonIn(t.tip), [], t.tip);
        assert.deepEqual(voiceProblems(t.tip), [], t.tip);
        if (O === '她') tips.add(t.tip);
      }
    }
  }
  assert.equal(tips.size, PEOPLE_ROLES.length, '五類各一句，不分等級');
  // 大人看大人、大人看孩子：和以前一樣
  assert.deepEqual(backText({ role: '比劫', level: 'enough' }, { name: '媽媽', other: '她', life: 'old' }), { title: '你是媽媽的「陪她作伴的人」', badge: null, tip: '照平常相處就好。' });
  assert.equal(backText({ role: '印', level: 'need' }, { name: '小寶', other: '他', life: 'young' }).title, '你是小寶的「照顧他、教他的人」');
});

test('孩子看大人的卡片：沒填大人的出生時間時，各時辰的註明也用孩子的名字、不分最需要也需要', () => {
  // 孩子的講法不標等級：同一類的「也需要」「平常」是同一個結果，比例要合在一起算
  assert.equal(backKey({ role: '比劫', level: 'also' }, true), '比劫');
  assert.equal(backKey({ role: '比劫', level: 'normal' }, true), '比劫');
  assert.equal(backKey({ role: '比劫', level: 'also' }), '比劫|also');
  assert.equal(backNote({ same: { word: '近八成' }, others: [{ key: '比劫', word: '近兩成' }, { key: '印', word: '不到一成' }], name: '阿傑', other: '他', life: 'work', kid: true }),
    '沒填阿傑的出生時間：十二個時辰逐一排過，近八成的出生時間一樣；其他時辰你是「跟他個性相近、像朋友的孩子」（近兩成）、「讓他安心、給他力氣的孩子」（不到一成）。');
  assert.equal(backNote({ same: { none: true }, others: [{ key: '食傷', word: '七成' }], name: '阿傑', other: '他', life: 'work', kid: true }),
    '沒填阿傑的出生時間：上面照年、月、日三柱看；十二個時辰逐一排過，你是「學他本事、聽他說話的孩子」（七成）。補上出生時間才準。');
  // 大人看大人：照舊
  assert.equal(backNote({ same: { word: '近八成' }, others: [{ key: '比劫|also', word: '近兩成' }], name: '阿傑', other: '他', life: 'work' }),
    '沒填阿傑的出生時間：十二個時辰逐一排過，近八成的出生時間一樣；其他時辰你是他也需要的「跟他並肩打拚的人」（近兩成）。');
});

test('孩子看大人的卡片：推算過程照實寫等級，並說明畫面為什麼不標', () => {
  const me = personOf(chart(TEEN, '女').bazi);
  const mom = chart(MOM, '女');
  const other = personOf(mom.bazi);
  const myYs = chart(TEEN, '女').ys;
  const back = backOf(me, other, mom.ys);
  const fwd = { role: roleOf(me.dm, other.dm), level: needLevels(me.dm, myYs)[roleOf(me.dm, other.dm)], tianyi: false, he: null };
  const why = cardWhy({ me, other, myYs, hisYs: mom.ys, fwd, back, tianyi: { zhis: ['亥'], animals: ['豬'] }, name: '媽媽', up: true });
  assert.ok(why.some((s) => s.startsWith('反過來：') && s.endsWith('；你未滿 18 歲，畫面上用孩子的講法、不標這一級。')), why.join('\n'));
  const adult = cardWhy({ me, other, myYs, hisYs: mom.ys, fwd, back, tianyi: { zhis: ['亥'], animals: ['豬'] }, name: '媽媽' });
  assert.ok(!adult.some((s) => s.includes('未滿 18 歲')), '大人看大人不寫');
});

test('卡片的太歲：有一方是孩子時不寫「大事陪他商量」', () => {
  const [t] = taisuiAhead('卯', { y: 2026, m: 12, d: 17 }).filter((x) => x.year === 2026);
  assert.ok(t, '2026 馬年卯有犯太歲（破）');
  assert.equal(taisuiText(t, { birthYear: 1975, other: '他', young: true }), `2026（51 歲）馬年他${t.types.join('、')}：這一年多關心他、多陪他。`);
  assert.equal(taisuiText(t, { birthYear: 2020, other: '他', young: true }), `2026（6 歲）馬年他${t.types.join('、')}：這一年多關心他、多陪他。`);
  // 大人看大人：照舊
  assert.equal(taisuiText(t, { birthYear: 1975, other: '他' }), `2026（51 歲）馬年他${t.types.join('、')}：這一年多關心他，大事陪他商量。`);
});

test('孩子看大人的卡片第一段：相處的做法不叫孩子「回報」大人、不叫孩子跟爸媽「多聯絡」；說話方式不叫孩子「不要管太細」', () => {
  const q = (role, gan = '甲') => ({ role, level: 'need', tianyi: false, he: null, animal: '虎', gan, late: null, lateGan: null });
  const kidSees = (role, gan) => quickText(q(role, gan), { pron: '你', other: '他', name: '爸爸', life: 'young', otherLife: 'work' });
  assert.equal(kidSees('比劫').tip, '有事找他一起商量、一起做；他幫了你，記得說謝謝。');
  assert.equal(kidSees('財').tip, '想學的、想試的，多跟他聊：機會常從這種人手上來。');
  // 名字、等級、幫得上照五種人（大人是孩子的幫手）
  assert.equal(kidSees('財').title, `爸爸是「${say(ROLE_NAME.財, 'young', '你')}」`);
  assert.equal(kidSees('財').badge, '最需要');
  // 壬（大江大海）：大人看人寫「給他彈性，不要管太細」，孩子看大人改寫孩子做得到的
  assert.deepEqual(kidSees('印', '壬').talk, ['聊大方向、新點子，他最有興趣。', '他有自己的步調，別一直催。']);
  assert.deepEqual(traitsOf('壬', '她', { up: true }).talk, ['聊大方向、新點子，她最有興趣。', '她有自己的步調，別一直催。']);
  // 大人看大人、大人看孩子、孩子看孩子：照舊
  const adultSees = quickText(q('比劫', '壬'), { pron: '你', other: '他', name: '阿傑', life: 'work', otherLife: 'work' });
  assert.equal(adultSees.tip, '有事找他一起商量、一起做；人家幫了你，記得回報。');
  assert.deepEqual(adultSees.talk, ['聊大方向、新點子，他最有興趣。', '給他彈性，不要管太細。']);
  assert.equal(quickText(q('財'), { pron: '你', other: '他', name: '阿傑', life: 'work', otherLife: 'work' }).tip, '多聯絡、多交流：機會和資源常從這種人手上來。');
  assert.deepEqual(quickText(q('印', '壬'), { pron: '你', other: '他', name: '小寶', life: 'young', otherLife: 'young' }).talk[1], '給他彈性，不要管太細。');
  for (const role of PEOPLE_ROLES) {
    for (const O of ['他', '她', '對方']) {
      const t = quickText({ ...q(role), level: 'also' }, { pron: '你', other: O, life: 'young', otherLife: 'work' });
      assert.doesNotMatch(t.tip, /回報|多聯絡/, t.tip);
      assert.deepEqual(voiceProblems(t.tip), [], t.tip);
    }
  }
});

test('孩子看大人的「我需要的人」：最上面一行是「對她來說，你是「…的孩子」」；怎麼做和叮嚀是孩子做得到的事', () => {
  const { bazi, ys } = chart(MOM, '女');
  const look = (youDm, youLife) => peopleMaster(bazi, ys, { name: '媽媽', pron: '她', year: TODAY.y, youDm, youLife });
  // 小安（丁火）看媽媽（壬水）：火是水的財
  const m = look('火', 'young');
  assert.equal(m.lead, '對她來說，你是「讓她有成就感的孩子」。');
  assert.equal(m.closing, '有進步、有好消息，記得告訴她。');
  assert.doesNotMatch(told(m), ADULT_HELP, told(m));
  // 大人看媽媽：和以前一樣（沒給看的人年紀也一樣）
  assert.equal(look('水', 'work').lead, '你是她的「陪她作伴的人」：照平常相處就好。');
  assert.equal(look('水').lead, '你是她的「陪她作伴的人」：照平常相處就好。');
  assert.equal(look('土', 'old').lead, '你正是她最需要的「督促她、管得住她的人」。');
  // 名單上沒有「我」（不知道看的人幾歲）：照大人的講法
  assert.equal(look(null, 'young').closing, '她最需要的那種人，遇到了就介紹給她認識。');
  // 15 歲看 6 歲的小寶：兩個都是孩子，照五種人
  const kid = chart(KID);
  const kidPage = peopleMaster(kid.bazi, kid.ys, { name: '小寶', pron: '他', year: TODAY.y, youDm: '火', youLife: 'young' });
  assert.match(kidPage.lead, /^你(正)?是他(最需要的|也需要的)?(的)?「.+的人」/, kidPage.lead);
});

test('孩子看大人：爸爸、林老師、阿傑、媽媽，五種五行的「我」都掃過——看得到的字沒有大人事、過口吻檢查，叮嚀不是每張同一句', () => {
  const closings = new Set();
  for (const [input, gender, name, P] of [[MOM, '女', '媽媽', '她'], [DAD, '男', '爸爸', '他'], [TEACHER, '女', '林老師', '她'], [AJ, '男', '阿傑', '他']]) {
    const { bazi, ys } = chart(input, gender);
    for (const wx of WX) {
      const m = peopleMaster(bazi, ys, { name, pron: P, year: TODAY.y, youDm: wx, youLife: 'young' });
      const tag = `${name} ${wx}`;
      assert.equal(m.lead, `對${P}來說，你是「${say(KID_NAME, roleOf(bazi.dayMaster.wx, wx), P)}」。`, tag);
      assert.doesNotMatch(told(m), ADULT_HELP, `${tag}：${told(m)}`);
      assert.deepEqual(lintMaster(m, { birthYear: bazi.birthYear, year: TODAY.y }), [], tag);
      for (const s of [m.lead, ...m.points.slice(0, 2).map((p) => p.so), m.closing]) {
        assert.deepEqual(jargonIn(s), [], s);
        assert.deepEqual(voiceProblems(s), [], s);
      }
      closings.add(m.closing);
    }
  }
  assert.ok(closings.size >= 4, `叮嚀照「我」是哪一種孩子組，不是每張同一句：${[...closings].join('／')}`);
});

test('掃 300 個成年人的生日 × 五種五行的「我」（未滿 18 歲）：最上面一行都是孩子的名字，怎麼做和叮嚀沒有大人事', () => {
  const seen = new Set();
  for (let i = 0; i < 300; i += 1) {
    const y = 1940 + (i % 68); // 1940–2007：今年 19–86 歲
    const gender = i % 2 ? '女' : '男';
    const P = gender === '女' ? '她' : '他';
    const { bazi, ys } = chart(at(y, 1 + ((i * 5) % 12), 1 + ((i * 11) % 28), { h: (i * 7) % 24, mi: 15 }), gender);
    assert.notEqual(lifeOf(bazi, TODAY.y), 'young');
    const wx = WX[i % 5];
    const m = peopleMaster(bazi, ys, { name: '大人', pron: P, year: TODAY.y, youDm: wx, youLife: 'young' });
    const tag = `${y}：${wx}`;
    assert.match(m.lead, new RegExp(`^對${P}來說，你是「.+的孩子」。$`), tag);
    assert.doesNotMatch(told(m), ADULT_HELP, `${tag}：${told(m)}`);
    assert.deepEqual(lintMaster(m, { birthYear: y, year: TODAY.y }), [], tag);
    seen.add(roleOf(bazi.dayMaster.wx, wx));
  }
  assert.equal(seen.size, PEOPLE_ROLES.length, '五類都掃到');
});

test('名單註記：看大人的頁面時，「我」未滿 18 歲不列進名單，寫「你」，不把「我」當成孩子的名字', () => {
  assert.equal(KID_SKIP(['小寶'], false, true), '你和小寶未滿 18 歲，不列進這五種人。');
  assert.equal(KID_SKIP([], false, true), '你未滿 18 歲，不列進這五種人。');
  // 大人看：照舊
  assert.equal(KID_SKIP(['小寶'], false), '未滿 18 歲的孩子不列進這五種人：小寶。');
  assert.equal(KID_SKIP(['小寶', '小安'], true), '未滿 18 歲的孩子不列進這五種人：小寶、小安。你和孩子的關係，到「我的」打開卡片看。');
});
