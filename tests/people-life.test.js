// 看小孩、看爸媽時的講法（2026-12-15 使用者：「修」——上一輪回報的兩點）：
// 1. 以前未滿六十歲的人一律用上班族的講法，看六歲小孩也寫「有晚輩、學生聽他說」「多跑客戶、多接案子」「長輩的意見聽完，自己拍板」。
// 2. 五種人的名字只有一套，看六歲小孩寫成「他帶的人、聽他說話的人」，看媽媽寫成「你是她的「跟她並肩打拚的人」：照平常來往就好」。
// 現在分四種年紀（age.js 的 lifeAt）：未滿 6 歲 tot（2027-01-02 加）、6–17 歲 young、18–59 歲 work、六十歲以上 old。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import {
  PEOPLE_ROLES, lifeOf, needLevels, lifeStages, stageText, stuckPick, helpsOf, helpLine, roleCards, peopleMaster, blindSpots, weakText, fillLines, whoFills,
  personOf, quickLook, quickText, shareNote, kidOf,
} from '../js/core/people-need.js';
import { ROLE_NAME, domainsFor, PEOPLE_DOMAINS, OLD_DOMAINS, KID_NAME, KID_TIP, KID_SKIP, say } from '../js/core/people-texts.js';
import { lifeAt } from '../js/core/age.js';
import { backText, backNote } from '../js/core/person-card.js';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad, totMaster } from './helpers/tot.js';
import { pickTop } from '../js/ui/master.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';

const TODAY = { y: 2026, m: 12, d: 15 };
const at = (y, m, d, time = { h: 10, mi: 0 }) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: null, fold: null });
const chart = (input, gender = '男') => {
  const bazi = buildBazi(input, { gender, today: TODAY });
  return { bazi, ys: yongShen(bazi) };
};
// 虛構人物：小芽（2026/2/10 10:00，女，十個月大）、小寶（2020/5/5 10:00，男，6 歲）、小安（2011/9/9 08:00，女，15 歲）、媽媽陳美玲（民國 51/11/20 09:00，女，64 歲）
const TOT = at(2026, 2, 10);
const KID = at(2020, 5, 5);
const TEEN = at(2011, 9, 9, { h: 8, mi: 0 });
const MOM = at(1962, 11, 20, { h: 9, mi: 0 });
// 未滿 18 歲看得到的字不能有上班族、帶人、管錢的講法；「自己拍板」「意見參考就好」是叫小孩不聽大人（12/15 重現時抓到的原句）
const WORK_WORDS = /案子|主管|客戶|合夥|生意|作保|同事|求職|帶新人|教學生|晚輩|回診|人脈|帶的人|並肩打拚|自己拍板|參考就好|錢的事|介紹工作|寫文章/;
const shown = (m) => [m.lead || '', m.verdict, ...m.points.flatMap((p) => [p.claim, p.so]), m.closing].join('｜');

test('年紀分四段：未滿 6 歲 tot、6–17 歲 young、18–59 歲 work、六十歲以上 old；沒有出生年當 work', () => {
  assert.equal(lifeAt(2026, 2026), 'tot');
  assert.equal(lifeAt(2021, 2026), 'tot'); // 今年 5 歲
  assert.equal(lifeAt(2020, 2026), 'young'); // 今年 6 歲：上小學
  assert.equal(lifeAt(2009, 2026), 'young'); // 今年 17 歲
  assert.equal(lifeAt(2008, 2026), 'work'); // 今年 18 歲（台灣 18 歲成年）
  assert.equal(lifeAt(1967, 2026), 'work'); // 59 歲
  assert.equal(lifeAt(1966, 2026), 'old');
  assert.equal(lifeAt(null, 2026), 'work');
  assert.equal(lifeOf(chart(TOT, '女').bazi, TODAY.y), 'tot');
  assert.equal(lifeOf(chart(KID).bazi, TODAY.y), 'young');
  assert.equal(lifeOf(chart(TEEN, '女').bazi, TODAY.y), 'young');
});

test('五種人的名字照年紀換：上班年紀照使用者確認的規格不動；看學齡前、看孩子、看爸媽各一套，名字都是「…的人」', () => {
  // 上班年紀：使用者確認過的規格
  assert.deepEqual(PEOPLE_ROLES.map((r) => say(ROLE_NAME[r], 'work', '你')),
    ['照顧你、指點你的人', '跟你並肩打拚的人', '你帶的人、聽你說話的人', '帶資源和機會給你的人', '給你目標、管得住你的人']);
  // 看六歲小孩：不寫「他帶的人」「跟他並肩打拚的人」
  assert.deepEqual(PEOPLE_ROLES.map((r) => say(ROLE_NAME[r], 'young', '他')),
    ['照顧他、教他的人', '跟他一起玩、一起學的人', '聽他說、看他表現的人', '帶他見世面、給他機會的人', '替他訂規矩、管得住他的人']);
  // 看十個月大的孩子：還不會自己去學、去表現，講的是誰陪著、誰帶著
  assert.deepEqual(PEOPLE_ROLES.map((r) => say(ROLE_NAME[r], 'tot', '她')),
    ['照顧她、陪著她的人', '跟她一起玩的人', '看她表演、替她拍手的人', '帶她出去看新東西的人', '替她訂規矩、帶作息的人']);
  // 看媽媽：你是她的「陪她作伴的人」，不是「跟她並肩打拚的人」
  assert.deepEqual(PEOPLE_ROLES.map((r) => say(ROLE_NAME[r], 'old', '她')),
    ['照顧她、扶持她的人', '陪她作伴的人', '聽她說話、跟她學的人', '帶資源和機會給她的人', '督促她、管得住她的人']);
  for (const life of ['work', 'old', 'young', 'tot']) {
    for (const r of PEOPLE_ROLES) {
      const n = say(ROLE_NAME[r], life, '她');
      assert.ok(n.endsWith('的人'), `${life} ${r}：${n}`);
      assert.deepEqual(jargonIn(n), [], n);
    }
  }
  assert.throws(() => say(ROLE_NAME.印, 'middle', '你'), /文字表沒有/);
});

test('看六歲的小寶：老師卡、五種人卡、人生階段、弱點、卡關找誰都是孩子的講法，不叫他跑客戶、帶新人、自己拍板', () => {
  const { bazi, ys } = chart(KID);
  const lv = needLevels(bazi.dayMaster.wx, ys);
  // 看自己（青少年自己用 App）、看別人（「我」輪流是五行：最需要、也需要、平常、適量就好都看到）
  const pages = [peopleMaster(bazi, ys, { year: TODAY.y }), ...['木', '火', '土', '金', '水', null].map((youDm) => peopleMaster(bazi, ys, { name: '小寶', pron: '他', year: TODAY.y, youDm }))];
  for (const m of pages) {
    assert.equal(m.life, 'young');
    assert.doesNotMatch(shown(m), WORK_WORDS, shown(m));
    assert.deepEqual(lintMaster(m, { birthYear: 2020, year: TODAY.y }), [], shown(m));
    // 推算過程裡的五種人名字也跟著年紀換
    assert.doesNotMatch(m.why[0].text, /並肩打拚|帶的人/, m.why[0].text);
  }
  const cards = roleCards(lv, { name: '小寶', pron: '他', life: 'young' });
  for (const c of cards) assert.doesNotMatch(`${c.title}｜${c.helps}｜${c.find}`, WORK_WORDS, c.title);
  assert.deepEqual(new Set(cards.map((c) => c.title)), new Set(PEOPLE_ROLES.map((r) => say(ROLE_NAME[r], 'young', '他'))));
  // 卡關找誰：讀書、才藝、心情、身體；沒有「錢」「工作」
  const ds = domainsFor('young');
  assert.deepEqual(ds.map((d) => d.label), ['讀書', '才藝、興趣', '心情、交友', '身體']);
  for (const d of ds) {
    const k = stuckPick(d.id, lv, 'young');
    assert.notEqual(k.level, 'enough', d.label);
    assert.doesNotMatch(k.help, WORK_WORDS, k.help);
  }
  // 存著的是大人的「錢」：看孩子時換成第一個（讀書）
  assert.equal(stuckPick('money', lv, 'young').domain.label, '讀書');
  // 人生階段：還沒滿 18 歲那段用孩子的講法
  for (const st of lifeStages(bazi, lv, TODAY.y)) {
    const life = lifeOf(bazi, Math.max(TODAY.y, st.startYear));
    const t = stageText(st, lv, { name: '小寶', life });
    if (life === 'young') assert.doesNotMatch(t, WORK_WORDS, t);
  }
  // 弱點要誰補
  for (const s of blindSpots(bazi, ys)) {
    const t = weakText(s, { pron: '他', life: 'young' });
    assert.doesNotMatch(`${t.claim}｜${t.text}｜${t.want}`, WORK_WORDS, t.claim);
    for (const line of fillLines(whoFills(s, []), s, { name: '小寶', pron: '他', life: 'young' })) assert.doesNotMatch(line, WORK_WORDS, line);
  }
  // 沒填出生時間的註明也用孩子的說法
  assert.doesNotMatch(shareNote({ need: '財', same: { word: '七成' }, others: [{ role: '食傷', word: '三成' }], life: 'young' }), WORK_WORDS);
});

test('掃 340 個未滿 18 歲的生日：看得到的字都是孩子的講法、都過口吻檢查；卡關找誰不會落到適量就好；每一種分支都掃到', () => {
  const each = () => ({ much: 0, lack: 0, none: 0, enoughSpot: 0, enoughMany: 0, you: 0, other: 0 });
  const all = { tot: each(), young: each() };
  for (let i = 0; i < 340; i += 1) {
    const y = 2009 + (i % 17);
    const m = 1 + ((i * 5) % 12);
    const d = 1 + ((i * 13) % 28);
    const gender = i % 2 ? '女' : '男';
    const { bazi, ys } = chart(at(y, m, d, { h: (i * 7) % 24, mi: 15 }), gender);
    const lv = needLevels(bazi.dayMaster.wx, ys);
    const tag = `${y}/${m}/${d}`;
    // 2021 年起出生的今年未滿 6 歲：上學的講法也用不上（2027-01-02）
    const life = lifeAt(y, TODAY.y);
    const seen = all[life];
    const fits = (t, at2) => { assert.doesNotMatch(t, WORK_WORDS, at2); if (life === 'tot') assert.equal(totBad(t), null, `${at2}：${t}`); };
    const self = peopleMaster(bazi, ys, { year: TODAY.y });
    const other = peopleMaster(bazi, ys, { name: '小寶', pron: gender === '女' ? '她' : '他', year: TODAY.y, youDm: ['木', '火', '土', '金', '水', null][i % 6] });
    for (const mm of [self, other]) {
      assert.equal(mm.life, life, tag);
      assert.doesNotMatch(shown(mm), WORK_WORDS, `${tag}：${shown(mm)}`);
      if (life === 'tot') assert.deepEqual([...totMaster(mm), ...(totBad(mm.lead || '') ? [mm.lead] : [])], [], tag);
      assert.deepEqual(lintMaster(mm, { birthYear: y, year: TODAY.y }), [], tag);
      for (const p of pickTop(mm.points)) assert.deepEqual(voiceProblems(p.claim), [], p.claim);
    }
    if (other.lead) seen.you += 1;
    else seen.other += 1;
    if (self.points.some((p) => (life === 'tot' ? /愛唱愛跳、愛表現：|喜歡跟大家玩在一起：/ : /點子多、愛表現：|講義氣、出手大方：/).test(p.claim))) seen.enoughSpot += 1;
    if (self.points.some((p) => p.tone === 'info' && /已經不少/.test(p.claim))) seen.enoughMany += 1;
    const spots = blindSpots(bazi, ys);
    if (!spots.length) seen.none += 1;
    for (const s of spots) {
      seen[s.kind] += 1;
      const t = weakText(s, { pron: '她', life });
      fits(`${t.claim}｜${t.text}`, tag);
    }
    for (const r of PEOPLE_ROLES) fits(helpLine(r, life), r);
    for (const d of domainsFor(life)) assert.notEqual(stuckPick(d.id, lv, life).level, 'enough', `${tag} ${d.label}`);
  }
  for (const [life, seen] of Object.entries(all)) for (const [k, v] of Object.entries(seen)) assert.ok(v > 0, `${life} ${k} 沒有掃到`);
});

test('卡關找誰（孩子、學齡前）：每一類在每個領域做的事不重複，也不重講五種人名字裡的字；每一類至少出現在一個領域', () => {
  const grams = (t) => { const s = t.replace(/、/g, ''); return new Set([...s].slice(1).map((c, i) => s[i] + c)); };
  for (const life of ['young', 'tot']) {
    const helps = PEOPLE_ROLES.flatMap((r) => helpsOf(r, life).map((x) => x.help));
    assert.equal(new Set(helps).size, helps.length, helps.join('／'));
    for (const r of PEOPLE_ROLES) assert.ok(helpsOf(r, life).length > 0, `${life} ${r}`);
    for (const d of domainsFor(life)) {
      for (const x of d.roles) {
        for (const P of ['你', '她', '小寶']) {
          const hit = [...grams(x.help)].filter((g) => grams(say(ROLE_NAME[x.role], life, P)).has(g));
          assert.deepEqual(hit, [], `${life} ${d.label}・${x.role}：${x.help}`);
        }
      }
    }
  }
  // 學齡前的選單：沒有功課、考試那一類，每一項都是大人帶得到的事
  for (const d of domainsFor('tot')) for (const t of [d.label, ...d.roles.map((x) => x.help)]) assert.equal(totBad(t), null, t);
  assert.notDeepEqual(domainsFor('tot').map((d) => d.label), domainsFor('young').map((d) => d.label));
  // 上班年紀的領域不動；六十歲以上換掉「工作」那一項（下一個測試）
  assert.equal(domainsFor('work'), PEOPLE_DOMAINS);
  assert.equal(domainsFor('old'), OLD_DOMAINS);
});

test('卡關找誰（六十歲以上）：「工作」換成「辦事、手續」，幫得上不寫客戶、口碑；錢照留；每一類做的事不重複', () => {
  // 12/15 使用者回報的第 3 項：看 64 歲的媽媽，卡關選單第一項是「工作」，五種人卡寫「工作（給方向、拉一把）」
  const ds = domainsFor('old');
  assert.deepEqual(ds.map((d) => d.label), ['辦事、手續', '錢', '感情家庭', '身體', '想學東西']);
  // id 和大人那張一樣：記住的選項（存的是 work）換人看時對得上
  assert.deepEqual(ds.map((d) => d.id), PEOPLE_DOMAINS.map((d) => d.id));
  // 哪幾類幫得上和大人那張一樣：「每個領域至少兩類、不會兩類都是忌神」（people-need.test.js 掃 400 盤）照樣成立
  assert.deepEqual(ds.map((d) => d.roles.map((x) => x.role)), PEOPLE_DOMAINS.map((d) => d.roles.map((x) => x.role)));
  assert.deepEqual(domainsFor('work').map((d) => d.label), ['工作', '錢', '感情家庭', '身體', '想學東西']);
  const OLD_WORK = /工作|客戶|生意|案子|主管|上司|口碑|分工|拉一把/;
  for (const r of PEOPLE_ROLES) {
    const line = helpLine(r, 'old');
    assert.doesNotMatch(line, OLD_WORK, `${r}：${line}`);
    const helps = helpsOf(r, 'old').map((x) => x.help);
    assert.equal(new Set(helps).size, helps.length, helps.join('／'));
  }
  const lv = { 印: 'enough', 比劫: 'enough', 食傷: 'also', 財: 'need', 官殺: 'normal' };
  assert.deepEqual(stuckPick('work', lv, 'old'), { domain: ds[0], role: '財', level: 'need', help: '介紹熟人、問到對的窗口' });
  // 看媽媽的五種人卡：官殺那一類的「幫得上」
  assert.equal(roleCards(lv, { name: '媽媽', pron: '她', life: 'old' }).find((c) => c.role === '官殺').helps,
    '辦事、手續（記期限、提醒去辦）；身體（盯作息、提醒回診）；想學東西（訂進度、盯到做完）');
  // 掃六十歲以上的盤：卡關每一項都找得到不是「適量就好」的那一類
  for (let i = 0; i < 120; i += 1) {
    const { bazi, ys } = chart(at(1930 + (i % 36), 1 + ((i * 7) % 12), 1 + ((i * 11) % 28), { h: (i * 5) % 24, mi: 0 }), i % 2 ? '女' : '男');
    assert.equal(lifeOf(bazi, TODAY.y), 'old');
    const olv = needLevels(bazi.dayMaster.wx, ys);
    for (const d of ds) assert.notEqual(stuckPick(d.id, olv, 'old').level, 'enough', `${bazi.birthYear} ${d.label}`);
  }
});

test('看孩子的卡片第一段（你已經成年、他未滿 18 歲）：孩子的講法——不寫「給你目標、管得住你的人」、不標最需要、不列「幫得上」', () => {
  // 12/15 使用者回報的第 2 項：六歲的小寶對王小明寫成「給你目標、管得住你的人」最需要，還列「幫得上：工作（給方向、拉一把）…」
  const ADULT_NAMES = new Set(PEOPLE_ROLES.flatMap((r) => ['work', 'old', 'young'].flatMap((life) => ['你', '她'].map((P) => say(ROLE_NAME[r], life, P)))));
  const HELPER = /給你目標|管得住|幫得上|工作|客戶|主管|案子|並肩打拚|指點你|帶資源/;
  assert.equal(kidOf('young', 'work'), true);
  assert.equal(kidOf('young', 'old'), true); // 阿嬤看孫子
  assert.equal(kidOf('young', 'young'), false); // 青少年看同學、弟妹：照五種人
  assert.equal(kidOf('work', 'young'), false);
  assert.equal(kidOf('work', 'work'), false);
  assert.equal(kidOf('old', 'work'), false);
  const names = new Set();
  for (const role of PEOPLE_ROLES) {
    for (const level of ['need', 'also', 'normal', 'enough']) {
      for (const [life, P] of [['work', '你'], ['old', '你'], ['old', '她']]) {
        const q = { role, level, tianyi: role === '印', he: role === '印' || role === '財' ? '六合' : null, animal: '鼠', gan: '甲', late: null, lateGan: null };
        const t = quickText(q, { pron: P, other: '他', name: '小寶', life, otherLife: 'young' });
        const n = say(KID_NAME, role, P);
        names.add(n);
        assert.equal(t.title, `小寶是「${n}」`);
        assert.equal(t.badge, null, `${role} ${level}：孩子不標等級`);
        assert.equal(t.helps, '');
        assert.equal(t.tip, say(KID_TIP, role, P, '他'));
        assert.doesNotMatch(`${t.title}｜${t.tip}`, HELPER, t.title);
        assert.ok(!ADULT_NAMES.has(n), n);
        // 貴人生肖講的是幫得上你的人：看孩子不標（名單對照也不把孩子列進貴人生肖，2026-12-16 以前卡片照標）；生肖合照標
        assert.deepEqual(t.marks, role === '印' || role === '財' ? [['生肖六合', 'alt']] : []);
      }
    }
    for (const x of [say(KID_NAME, role, '你'), say(KID_TIP, role, '你', '他'), say(KID_TIP, role, '她', '對方')]) {
      assert.deepEqual(jargonIn(x), [], x);
      assert.deepEqual(voiceProblems(x), [], x);
    }
  }
  assert.equal(names.size, PEOPLE_ROLES.length * 2, '你、她各五個名字，不重複');
  // 沒填出生時間、晚上 11 點以後換一類：註明也用孩子的名字
  const late = quickText({ role: '財', level: 'need', tianyi: false, he: null, animal: '鼠', gan: '丁', late: { role: '官殺', level: 'normal' }, lateGan: '戊' }, { other: '他', name: '小寶', otherLife: 'young' });
  assert.equal(late.late, `晚上 11 點以後出生的話，小寶是「${say(KID_NAME, '官殺', '你')}」，說話方式也換一型：問到出生時間再查一次。`);
  // 真的盤：王小明（1990/8/15 06:20）看小寶（2020/5/5）、看小安（2011/9/9，15 歲）；剛認識的人（沒有名字）也一樣
  const ming = chart(at(1990, 8, 15, { h: 6, mi: 20 }));
  const me = personOf(ming.bazi);
  const lv = needLevels(me.dm, ming.ys);
  for (const [input, nm] of [[KID, '小寶'], [TEEN, '小安'], [KID, '']]) {
    const kb = chart(input, '女').bazi;
    const t = quickText(quickLook(me, lv, personOf(kb)), { other: '她', name: nm, life: lifeOf(ming.bazi, TODAY.y), otherLife: lifeOf(kb, TODAY.y) });
    assert.match(t.title, new RegExp(`^${nm || '對方'}是「.+的孩子」$`), t.title);
    assert.equal(t.badge, null);
    assert.equal(t.helps, '');
  }
  // 兩個都未滿 18 歲：照五種人（孩子那一套名字），等級、幫得上照列
  const peer = quickText({ role: '比劫', level: 'need', tianyi: false, he: null, animal: '鼠', gan: '甲', late: null, lateGan: null }, { life: 'young', otherLife: 'young' });
  assert.equal(peer.title, `對方是「${say(ROLE_NAME.比劫, 'young', '你')}」`);
  assert.equal(peer.badge, '最需要');
  // 同學、弟妹互相幫：貴人生肖照標
  assert.deepEqual(quickText({ role: '比劫', level: 'need', tianyi: true, he: null, animal: '鼠', gan: '甲', late: null, lateGan: null }, { life: 'young', otherLife: 'young' }).marks, [['貴人生肖', 'good']]);
  assert.match(peer.helps, /^讀書（陪著讀書、互相問）/);
  // 大人看大人：和以前一樣
  const adult = quickText({ role: '官殺', level: 'need', tianyi: false, he: null, animal: '龍', gan: '戊', late: null, lateGan: null }, { name: '阿傑', otherLife: 'work' });
  assert.equal(adult.title, '阿傑是「給你目標、管得住你的人」');
  assert.equal(adult.badge, '最需要');
  assert.match(adult.helps, /^工作（給方向、拉一把）/);
  // 「我需要的人」名單對照不列的孩子：寫出名字；自己的頁面再說去哪裡看
  assert.equal(KID_SKIP(['小寶', '小安'], true), '未滿 18 歲的孩子不列入：小寶、小安。你和孩子的關係，到「我的」打開卡片看。');
  assert.equal(KID_SKIP(['小寶'], false), '未滿 18 歲的孩子不列入：小寶。');
});

test('看 64 歲的媽媽：最上面一行講「你是她的「陪她作伴的人」：照平常相處就好」；叮嚀不寫「牽線」', () => {
  const { bazi, ys } = chart(MOM, '女');
  const look = (youDm) => peopleMaster(bazi, ys, { name: '媽媽', pron: '她', year: TODAY.y, youDm });
  assert.equal(look('水').lead, '你是她的「陪她作伴的人」：照平常相處就好。');
  assert.equal(look('金').lead, '你是她的「照顧她、扶持她的人」：照平常相處就好。');
  assert.equal(look('木').lead, '你是她的「聽她說話、跟她學的人」。');
  assert.equal(look('土').lead, '你正是她最需要的「督促她、管得住她的人」。');
  assert.equal(look(null).closing, '她最需要的那種人，遇到了就介紹給她認識。');
  for (const wx of ['木', '火', '土', '金', '水', null]) {
    const m = look(wx);
    assert.doesNotMatch(shown(m), /並肩打拚|她帶的人|來往就好|牽線/, shown(m));
    assert.deepEqual(lintMaster(m, { birthYear: 1962, year: TODAY.y }), [], wx);
  }
  // 五種人卡的標題、名單上誰補得到也用同一套名字
  const lv = needLevels(bazi.dayMaster.wx, ys);
  assert.ok(roleCards(lv, { name: '媽媽', pron: '她', life: 'old' }).some((c) => c.title === '陪她作伴的人'));
  const spot = { kind: 'lack', role: '比劫', count: 0, fix: '比劫' };
  assert.deepEqual(fillLines({ byTrait: [], byRole: ['阿姨'] }, spot, { pron: '她', life: 'old' }), ['八字上是「陪她作伴的人」：阿姨。']);
});

test('每個人的卡片「反過來」：你是他的哪一種人，照他的年紀用名字；適量就好只說照平常相處', () => {
  assert.deepEqual(backText({ role: '比劫', level: 'enough' }, { name: '媽媽', other: '她', life: 'old' }), { title: '你是媽媽的「陪她作伴的人」', badge: null, tip: '照平常相處就好。' });
  assert.equal(backText({ role: '印', level: 'need' }, { name: '小寶', other: '他', life: 'young' }).title, '你是小寶的「照顧他、教他的人」');
  // 你是孩子需要的那一類：你能做的也是孩子的講法
  assert.doesNotMatch(backText({ role: '食傷', level: 'also' }, { name: '小寶', other: '他', life: 'young' }).tip, WORK_WORDS);
  assert.match(backNote({ same: { word: '七成' }, others: [{ key: '食傷|plain', word: '三成' }], name: '小寶', other: '他', life: 'young' }), /「聽他說、看他表現的人」（三成）/);
  // 剛認識的人：看孩子的頁面時，對方對孩子是哪一種人也用孩子的名字
  const kid = chart(KID);
  const me = personOf(kid.bazi);
  const q = quickLook(me, needLevels(me.dm, kid.ys), personOf(chart(at(1988, 3, 3)).bazi));
  const t = quickText(q, { pron: '他', life: 'young' });
  assert.doesNotMatch(`${t.title}｜${t.helps}｜${t.tip}`, WORK_WORDS, t.title);
  assert.ok(PEOPLE_ROLES.map((r) => say(ROLE_NAME[r], 'young', '他')).some((n) => t.title === `對方是「${n}」`), t.title);
});
