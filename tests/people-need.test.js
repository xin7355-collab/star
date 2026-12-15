// 我需要的人（2026-12-15 規格第 2 次上線）：五種人對這個人多重要、名單上誰是哪一種、人生階段、卡關先找誰、老師卡。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen, branchRelations } from '../js/core/bazi.js';
import { roleOf } from '../js/core/master-texts.js';
import {
  PEOPLE_ROLES, lifeOf, personOf, needLevels, byLevel, tianyiOf, matchPerson, lifeStages, stageText, stuckPick, domainsOf, roleCards,
  peopleMaster, needRoleOf, shareNote, roleWx, quickLook, quickText,
  CONTROL, blindSpots, spotKey, blindKeys, weakText, whoFills, fillLines, weakDayun, blindWhy, blindNote,
} from '../js/core/people-need.js';
import {
  PEOPLE_DOMAINS, ROLE_NAME, LEVEL_TEXT, ENOUGH_PEOPLE, ROLE_GIVE, STAGE_TEXT, QUICK_TIP, ROLE_PEOPLE, say,
  WEAK_MUCH, WEAK_LACK, WEAK_WANT, WEAK_NONE,
} from '../js/core/people-texts.js';
import { TAGS } from '../js/core/reading-texts.js';
import { birthVariants, shareOf, shareWord } from '../js/core/birth-variants.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster, sim } from './helpers/copy-lint.js';
import { pickTop } from '../js/ui/master.js';

const TODAY = { y: 2026, m: 12, d: 15 };
// 虛構人物：王小明（1990/8/15 06:20 台北，男）、媽媽陳美玲（民國 51/11/20 09:00，女）
const XM = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const MOM = { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null };
const at = (y, m, d, time = { h: 10, mi: 0 }) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: null, fold: null });
const chart = (input, gender = '男') => {
  const bazi = buildBazi(input, { gender, today: TODAY });
  return { bazi, ys: yongShen(bazi) };
};

test('王小明：最需要帶資源的人、其次晚輩學生，長輩和朋友適量就好；斷語不重講三行結論', () => {
  const { bazi, ys } = chart(XM);
  const lv = needLevels(bazi.dayMaster.wx, ys);
  assert.deepEqual(lv, { 印: 'enough', 比劫: 'enough', 食傷: 'also', 財: 'need', 官殺: 'normal' });
  assert.deepEqual(byLevel(lv), ['財', '食傷', '官殺', '印', '比劫']);
  // 壬水：生我的金是印、同類的水是比劫、我生的木是食傷、我剋的火是財、剋我的土是官殺
  assert.deepEqual(['印', '比劫', '食傷', '財', '官殺'].map((r) => roleWx('水', r)), ['金', '水', '木', '火', '土']);
  const m = peopleMaster(bazi, ys, { year: TODAY.y });
  assert.equal(m.verdict, '你最需要帶資源、帶案子的人，其次是晚輩和學生；長輩、老師和一起打拚的朋友適量就好。');
  assert.equal(m.badge, '資源貴人');
  assert.deepEqual(m.points.map((p) => p.claim), ['帶案子的人讓你的本事換成錢', '晚輩和學生把你的本事傳出去', '長輩、老師的意見參考就好', '朋友照交，錢要分清楚']);
  assert.match(m.points[0].because, /^你的喜用（對你最有幫助的五行）是「火」，火對日主水來說是財星（/);
  assert.equal(m.points[0].so, '客戶要顧，介紹人更要顧：逢年過節記得問候。');
  // 身強忌印、比劫：照身強講「已經夠旺」，再接八字卡同一句「太多主…」
  assert.match(m.points[2].because, /^「金」是忌神（對你不利的五行），金對日主水來說是印星（.+）：你本身已經夠旺，這一類再多就過頭，太多主想太多、依賴別人、光學不做。$/);
  assert.equal(m.points[3].so, '不借錢、不作保；合夥前把錢和責任寫清楚。');
  assert.equal(m.closing, '機會常在別人手上：多出門、多見人。');
  assert.deepEqual(lintMaster(m, { birthYear: 1990, year: TODAY.y }), []);
  // 三行結論：最需要、也需要、第一個適量就好
  assert.deepEqual(pickTop(m.points).map((p) => p.claim), m.points.slice(0, 3).map((p) => p.claim));
  // 看家人的盤用名字
  const named = peopleMaster(bazi, ys, { name: '小明', year: TODAY.y });
  assert.match(named.verdict, /^小明最需要帶資源、帶案子的人/);
  assert.equal(named.points[0].claim, '帶案子的人讓小明的本事換成錢');
  assert.deepEqual(lintMaster(named, { birthYear: 1990, year: TODAY.y }), []);
});

test('五種人卡片：名字照規格、依重要度排、幫得上的生活領域；名單上沒有時去哪找', () => {
  const { bazi, ys } = chart(XM);
  const lv = needLevels(bazi.dayMaster.wx, ys);
  const cards = roleCards(lv, { name: '你', pron: '你', life: 'work' });
  assert.deepEqual(cards.map((c) => c.title), ['帶資源和機會給你的人', '你帶的人、聽你說話的人', '給你目標、管得住你的人', '照顧你、指點你的人', '跟你並肩打拚的人']);
  assert.deepEqual(cards.map((c) => LEVEL_TEXT[c.level]), ['最需要', '也需要', '平常', '適量就好', '適量就好']);
  assert.deepEqual(cards[0].domains, ['工作', '錢']);
  assert.equal(cards[0].find, '多跑客戶、多接案子：見的人越多，機會越多。');
  // 看家人：卡片裡用代名詞（名字放標題）
  assert.equal(roleCards(lv, { name: '媽媽', pron: '她', life: 'old' })[3].title, '照顧她、指點她的人');
  assert.deepEqual(Object.fromEntries(PEOPLE_ROLES.map((r) => [r, domainsOf(r)])), {
    印: ['感情家庭', '身體', '想學東西'], 比劫: ['工作', '錢', '感情家庭'], 食傷: ['工作', '錢', '感情家庭'], 財: ['工作', '錢'], 官殺: ['工作', '身體', '想學東西'],
  });
  for (const r of PEOPLE_ROLES) assert.ok(ROLE_NAME[r]('你').endsWith('的人'), r);
});

test('名單上誰是哪一種：看對方日主對我的五行；只標好的記號（天乙貴人生肖、生肖相合）', () => {
  const me = personOf(chart(XM).bazi);
  const { bazi, ys } = chart(XM);
  const lv = needLevels(bazi.dayMaster.wx, ys);
  // 王小明日干壬、年干庚：天乙貴人在卯巳、丑未（和貴人專題「屬兔、蛇、牛、羊」同一張表）
  const ty = tianyiOf(me);
  assert.deepEqual(ty.animals, ['兔', '蛇', '牛', '羊']);
  const mom = personOf(chart(MOM, '女').bazi);
  const m = matchPerson(me, mom, lv, ty);
  assert.equal(m.role, roleOf(me.dm, mom.dm));
  assert.equal(m.level, lv[m.role]);
  assert.equal(m.tianyi, ty.zhis.includes(mom.zodiacZhi));
  // 生肖：同一個人對自己是同支，不算相合；午、未六合
  assert.equal(matchPerson(me, me, lv).he, null);
  const goat = { ...me, zodiacZhi: '未', dm: '火' };
  assert.deepEqual(matchPerson(me, goat, lv), { role: '財', level: 'need', tianyi: true, he: '六合' });
  // 相沖不標（只標好的）
  assert.ok(branchRelations('午', '子').includes('六沖'));
  assert.equal(matchPerson(me, { ...me, zodiacZhi: '子' }, lv).he, null);
});

test('人生階段：現在這段和下一次換類（同一類的兩步大運合成一段），沒選性別回 null、還沒起運從第一步算、大運走完回空陣列、最後一步只有一段', () => {
  const { bazi, ys } = chart(XM);
  const lv = needLevels(bazi.dayMaster.wx, ys);
  const st = lifeStages(bazi, lv, TODAY.y);
  // 王小明：丁亥（財）是這十年；戊子、己丑都是官殺，合成下一段二十年（以前固定列兩步，同一類就同一句講兩遍）
  assert.deepEqual(st.map((s) => [s.when, s.startYear, s.endYear, s.startAge, s.endAge, s.role, s.decades, s.parts.map((x) => x.ganzhi).join('')]),
    [['now', 2018, 2027, 29, 38, '財', 1, '丁亥'], ['next', 2028, 2047, 39, 58, '官殺', 2, '戊子己丑']]);
  for (const s of st) assert.equal(s.level, lv[s.role]);
  // 掃 280 個生日：相鄰兩段一定不同類、一段最多兩步大運（二十年）、年份接得上、今年落在第一段
  for (let y = 1940; y < 2010; y++) {
    for (const [m, d] of [[1, 15], [4, 20], [7, 9], [10, 28]]) {
      const b = buildBazi(at(y, m, d), { gender: y % 2 ? '男' : '女', today: TODAY });
      const ss = lifeStages(b, needLevels(b.dayMaster.wx, yongShen(b)), TODAY.y);
      const tag = `${y}/${m}/${d}`;
      if (!ss.length) continue;
      assert.ok(ss[0].when === 'first' || (TODAY.y >= ss[0].startYear && TODAY.y <= ss[0].endYear), tag);
      for (const x of ss) {
        assert.ok(x.decades === x.parts.length && x.decades <= 2, tag);
        assert.equal(x.endYear - x.startYear + 1, x.decades * 10, tag);
      }
      if (ss[1]) {
        assert.notEqual(ss[1].role, ss[0].role, tag);
        assert.equal(ss[1].startYear, ss[0].endYear + 1, tag);
      }
    }
  }
  assert.equal(lifeStages(buildBazi(XM, { gender: null, today: TODAY }), lv, TODAY.y), null);
  // 2025/3/1 出生的男生 2033 年才起運（女生 2026 年就起運，不能拿來測「還沒起運」）
  const kid = buildBazi(at(2025, 3, 1), { gender: '男', today: TODAY });
  const ks = lifeStages(kid, needLevels(kid.dayMaster.wx, yongShen(kid)), TODAY.y);
  assert.equal(ks[0].when, 'first');
  assert.ok(ks[0].startYear > TODAY.y);
  const old = buildBazi(at(1900, 6, 1), { gender: '男', today: TODAY });
  assert.deepEqual(lifeStages(old, needLevels(old.dayMaster.wx, yongShen(old)), TODAY.y), []);
  // 走到最後一步大運：只有「這十年」
  const last = old.yun.list[old.yun.list.length - 1];
  assert.equal(lifeStages(old, needLevels(old.dayMaster.wx, yongShen(old)), last.startYear).length, 1);
});

test('人生階段的白話：四種重要度各一種說法，適量就好接做法、平常提醒最需要的人要自己找', () => {
  const lv = { 印: 'enough', 比劫: 'enough', 食傷: 'also', 財: 'need', 官殺: 'normal' };
  const s = (role) => ({ role, level: lv[role] });
  assert.equal(stageText(s('財'), lv), '帶資源、帶案子的人緣分多，正是你最需要的人：主動去找、好好把握。');
  assert.equal(stageText(s('食傷'), lv), '晚輩和學生緣分多，也是你需要的人：有機會就多來往。');
  assert.equal(stageText(s('官殺'), lv), '給目標的主管緣分多，平常心來往；你最需要的帶資源、帶案子的人，還是要自己去找。');
  assert.equal(stageText(s('印'), lv), '長輩、老師緣分多，這一類你適量就好：長輩的意見聽完，自己拍板；學了就去做。');
  assert.equal(stageText(s('官殺'), lv, { name: '媽媽', life: 'old' }), '督促、管得住的人緣分多，平常心來往；媽媽最需要的帶資源、帶機會的人，還是要自己去找。');
});

test('卡關時先找誰：王小明工作和錢找帶資源的人、感情家庭找聽他說話的人；不認得的領域當工作', () => {
  const lv = { 印: 'enough', 比劫: 'enough', 食傷: 'also', 財: 'need', 官殺: 'normal' };
  assert.deepEqual(PEOPLE_DOMAINS.map((d) => [d.label, stuckPick(d.id, lv).role]), [['工作', '財'], ['錢', '財'], ['感情家庭', '食傷'], ['身體', '官殺'], ['想學東西', '官殺']]);
  assert.equal(stuckPick('money', lv).help, '介紹生意、指點門路');
  // 畫面寫「先找帶資源和機會給你的人：牽線、介紹客戶」（五種人卡的名字＋help）：help 不能重講名字裡的字
  // （以前「帶案子的人：帶案子、帶客戶」）；也不用短說法，身體那一項才不會變成「先找給目標的主管：提醒回診」
  const grams = (t) => new Set([...t.replace(/、/g, '')].slice(1).map((c, i) => t.replace(/、/g, '')[i] + c));
  for (const d of PEOPLE_DOMAINS) {
    for (const r of d.roles) {
      for (const P of ['你', '她', '小明']) {
        const hit = [...grams(r.help)].filter((g) => grams(ROLE_NAME[r.role](P)).has(g));
        assert.deepEqual(hit, [], `${d.label}・${r.role}・${P}：${r.help}／${ROLE_NAME[r.role](P)}`);
      }
    }
  }
  assert.equal(stuckPick('xxx', lv).domain.id, 'work');
});

test('掃 400 個生日：老師卡都過口吻檢查、卡關找誰永遠不會落到「適量就好」、叮嚀不只一種、最需要的排第一', () => {
  const closings = new Set();
  const seen = { 身強: 0, 身弱: 0, 中和: 0, old: 0, few0: 0, fewN: 0, many: 0, alt: 0, special: 0 };
  for (let i = 0; i < 400; i += 1) {
    const y = 1935 + (i % 76);
    const m = 1 + ((i * 7) % 12);
    const d = 1 + ((i * 11) % 28);
    const gender = i % 2 ? '女' : '男';
    const { bazi, ys } = chart(at(y, m, d, { h: (i * 5) % 24, mi: 30 }), gender);
    const lv = needLevels(bazi.dayMaster.wx, ys);
    for (const name of ['你', '王小明']) {
      const mm = peopleMaster(bazi, ys, { name, year: TODAY.y });
      assert.deepEqual(lintMaster(mm, { birthYear: y, year: TODAY.y }), [], `${y}/${m}/${d} ${name}`);
      assert.ok(mm.verdict.startsWith(`${name}最需要`) && mm.verdict.endsWith('。'), mm.verdict);
      closings.add(mm.closing.replace(name, 'W'));
      if (name === '你') {
        seen[ys.strength] += 1;
        if (mm.life === 'old') {
          seen.old += 1;
          // 六十歲以上：看得到的字不叫人跑客戶、找主管、合夥，也不說「長輩、老師」（七十歲的人沒幾個長輩）
          const shown = [mm.verdict, ...mm.points.flatMap((p) => [p.claim, p.so]), mm.closing].join('｜');
          assert.doesNotMatch(shown, /案子|主管|客戶|合夥|長輩/, `${y}/${m}/${d}：${shown}`);
        }
        const b = mm.points[0].because;
        if (b.includes('命盤裡沒有')) seen.few0 += 1;
        else if (b.includes('命盤裡只有')) seen.fewN += 1;
        else if (b.includes('身邊本來就有')) seen.many += 1;
        if (b.includes('分界附近')) seen.alt += 1;
        if (mm.why.some((w) => w.text.includes('從格一派'))) seen.special += 1;
      }
    }
    assert.equal(byLevel(lv)[0], roleOf(bazi.dayMaster.wx, ys.primary));
    assert.equal(needRoleOf(bazi, ys), byLevel(lv)[0]);
    for (const dm of PEOPLE_DOMAINS) assert.notEqual(stuckPick(dm.id, lv).level, 'enough', `${y}/${m}/${d} ${dm.label}`);
  }
  assert.ok(closings.size >= 4, [...closings].join('／'));
  // 每一種分支都有掃到（不然上面的檢查等於沒測到那一種）
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 0, `${k} 沒有掃到`);
});

test('六十歲以上：斷語和重點不講案子、主管', () => {
  const { bazi, ys } = chart(at(1950, 1, 11), '女');
  assert.equal(lifeOf(bazi, TODAY.y), 'old');
  assert.equal(lifeOf(chart(XM).bazi, TODAY.y), 'work');
  const m = peopleMaster(bazi, ys, { name: '媽媽', year: TODAY.y });
  assert.doesNotMatch([m.verdict, ...m.points.flatMap((p) => [p.claim, p.so])].join(''), /案子|主管|客戶/);
  assert.deepEqual(lintMaster(m, { birthYear: 1950, year: TODAY.y }), []);
});

test('沒填出生時間：最需要的那一類穩不穩，看得到的一行註明', () => {
  // 和斷語同一套說法；說法裡有頓號，其他時辰的每一類用「」框起來
  assert.equal(shareNote({ need: '財', same: { all: true, word: '每個時辰都是' } }), '沒填出生時間：十二個時辰逐一排過，最需要的都是帶資源、帶案子的人。');
  assert.equal(shareNote({ need: '財', same: { all: true } , life: 'old' }), '沒填出生時間：十二個時辰逐一排過，最需要的都是帶資源、帶機會的人。');
  assert.equal(shareNote({ need: '印', same: { all: false, word: '七成多' }, others: [{ role: '財', word: '近三成' }] }),
    '沒填出生時間：十二個時辰逐一排過，七成多的出生時間最需要的也是長輩、老師；其他時辰換成「帶資源、帶案子的人」（近三成）。');
  assert.match(shareNote({ need: '印', same: { all: true, word: '' }, guess: true, window: true }), /^時辰是推測的：記得的時段裡時辰逐一排過/);
  // 三柱的結果，四柱排出來一個都沒有：不說「不到一成」，直接講換成哪幾類、補時間才準
  assert.equal(shareNote({ need: '印', same: { none: true }, others: [{ role: '財', word: '九成以上' }, { role: '官殺', word: '不到一成' }] }),
    '沒填出生時間：上面照年、月、日三柱看；十二個時辰逐一排過，最需要的換成「帶資源、帶案子的人」（九成以上）、「給目標的主管」（不到一成）。補上出生時間才準。');
  assert.match(shareNote({ need: '印', same: { none: true }, others: [{ role: '財', word: '每個時辰都是' }], guess: true }), /^時辰是推測的：上面照推測的時辰看；/);
});

test('查文字表：表上有的鍵代入稱呼；沒有的鍵（含 constructor 這類內建方法）直接報錯，不會吐出怪字', () => {
  assert.equal(say(ROLE_GIVE.財, 'work', '你'), ROLE_GIVE.財.work('你'));
  assert.match(say(STAGE_TEXT, 'need', '你', '帶資源的人', '財', 'work'), /你/);
  for (const bad of ['constructor', 'toString', '__proto__', 'middle', undefined]) {
    assert.throws(() => say(ROLE_GIVE.財, bad, '你'), /文字表沒有/, String(bad));
  }
});


test('剛認識的人（#288）：只輸入生日，看對方是哪一種人；沒填時間時晚上 11 點會換一類才註明；適量就好不貼在人身上', () => {
  const { bazi, ys } = chart(XM);
  const me = personOf(bazi);
  const lv = needLevels(me.dm, ys);
  const day = (y, m, d, time = null) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: null, fold: null });
  const pOf = (input, sect = 1) => personOf(buildBazi(input, { gender: null, sect, today: TODAY }));
  // 虛構的阿傑 1988/3/3 丁火：對王小明的壬水是財，最需要；晚上 11 點出生時子時換日的派別算成隔天戊土：官殺
  const q = quickLook(me, lv, pOf(day(1988, 3, 3)), { late: pOf(day(1988, 3, 3, { h: 23, mi: 30 })) });
  assert.deepEqual(q, { role: '財', level: 'need', tianyi: false, he: null, animal: '龍', gan: '丁', late: { role: '官殺', level: 'normal' }, lateGan: '戊' });
  assert.deepEqual(quickText(q), {
    title: '對方是「帶資源和機會給你的人」', badge: '最需要', animal: '屬龍', marks: [], domains: ['工作', '錢'],
    tip: '多聯絡、多交流：機會和資源常從這種人手上來。',
    // 怎麼說話（#284）：出生那天的天干丁火；優點另外由 strengthsOf 給（四家兩家以上同斷）
    talk: ['找安靜的時候慢慢聊，對方才講心裡話。', '肯定對方的用心和專業，對方會記在心裡。'],
    // 說話方式只看天干、一定跟著換；優點要四家重算才知道換不換，沒給 lateGood＝優點不變，就不講優點
    late: '晚上 11 點以後出生的話，對方是「給你目標、管得住你的人」，說話方式也換一型：問到出生時間再查一次。',
  });
  assert.equal(quickText(q, { lateGood: ['穩重踏實', '自律負責、守規矩'] }).late,
    '晚上 11 點以後出生的話，對方是「給你目標、管得住你的人」，說話方式也換一型，優點換成「穩重踏實」「自律負責、守規矩」：問到出生時間再查一次。');
  assert.equal(quickText(q, { lateGood: [] }).late,
    '晚上 11 點以後出生的話，對方是「給你目標、管得住你的人」，說話方式也換一型，優點沒有兩家同斷的：問到出生時間再查一次。');
  // 晚子時不換日的派別：晚上 11 點還是同一天，不註明；填了出生時間（不給 late）也不註明
  const same = quickLook(me, lv, pOf(day(1988, 3, 3)), { late: pOf(day(1988, 3, 3, { h: 23, mi: 30 }), 2) });
  assert.equal(same.late, null);
  assert.equal(same.lateGan, null);
  assert.equal(quickText(same).late, null);
  assert.equal(quickText(quickLook(me, lv, pOf(day(1988, 3, 3, { h: 10, mi: 0 })))).late, null);
  // 換日但同一類（甲木換乙木）：哪一種人不變，說話方式換一型，照樣註明（以前甲換乙不講，說話方式就默默可能是錯的）
  const ab = quickLook(me, lv, pOf(day(1992, 7, 7)), { late: pOf(day(1992, 7, 7, { h: 23, mi: 30 })) });
  assert.equal(ab.late, null);
  assert.equal(ab.lateGan, '乙');
  assert.equal(quickText(ab).late, '晚上 11 點以後出生的話，說話方式換成像藤蔓的那一型：問到出生時間再查一次。');
  assert.equal(quickText(ab, { lateGood: ['會照顧人、重家庭', '有主見、能帶頭'] }).late,
    '晚上 11 點以後出生的話，說話方式換成像藤蔓的那一型，優點換成「會照顧人、重家庭」「有主見、能帶頭」：問到出生時間再查一次。');
  // 卡片上用名字和他、她（#284）：標題、換類的註明都寫名字，說話方式寫她
  const card = quickText(q, { other: '她', name: '小美' });
  assert.equal(card.title, '小美是「帶資源和機會給你的人」');
  assert.match(card.late, /^晚上 11 點以後出生的話，小美是「給你目標、管得住你的人」/);
  assert.deepEqual(card.talk, ['找安靜的時候慢慢聊，她才講心裡話。', '肯定她的用心和專業，她會記在心裡。']);
  // 虛構的阿姨 1979/6/2 庚金：印，對王小明適量就好 → 不給等級、只說照平常來往（講的是眼前這個人，不貼標籤）；
  // 屬羊是王小明的貴人生肖，也和屬馬六合：好記號照樣標
  const a = quickText(quickLook(me, lv, pOf(day(1979, 6, 2))));
  assert.equal(a.title, '對方是「照顧你、指點你的人」');
  assert.equal(a.badge, null);
  assert.equal(a.tip, '照平常來往就好。');
  assert.deepEqual(a.marks, [['貴人生肖', 'good'], ['生肖六合', 'alt']]);
  assert.equal(a.animal, '屬羊');
  // 看媽媽的頁：代名詞換成她
  const mom = chart(MOM, '女');
  const mm = personOf(mom.bazi);
  const t = quickText(quickLook(mm, needLevels(mm.dm, mom.ys), pOf(day(1988, 3, 3))), { pron: '她' });
  assert.match(t.title, /^對方是「.+她.*」$/);
  // 五種人的說法都看得懂：沒有術語、沒有猜測語；講一個人，不用「長輩、老師」「客戶」這種年紀、職位的講法
  for (const role of PEOPLE_ROLES) {
    const tip = say(QUICK_TIP, role, '你');
    assert.deepEqual(jargonIn(tip), [], tip);
    assert.deepEqual(voiceProblems(tip), [], tip);
    assert.doesNotMatch(tip, /長輩|老師|晚輩|學生|客戶|主管/, tip);
  }
});

// ── 弱點要誰補（#285，規格第 4 次上線：「兩個盲點 → 互補個性 → 名單上誰是」）

test('弱點要誰補：太多又是忌神的找剋它的那一類、喜用太少的找同一類；太多的排前面，最多兩個，沒有就照實說沒有', () => {
  const { bazi, ys } = chart(XM);
  // 王小明：比劫 2（癸 1、申藏壬和子藏癸各 0.5）最多、又是忌神 → 剋比劫的官殺來制；第一喜用火（財）只有午藏丁 0.5 → 找財
  assert.deepEqual(blindSpots(bazi, ys), [{ kind: 'much', role: '比劫', count: 2, fix: '官殺', via: 'control' }, { kind: 'lack', role: '財', count: 0.5, fix: '財' }]);
  // 只有太多：1975/1/4 08:00 財 2 最多又是忌神，喜用兩類都夠
  const a = chart(at(1975, 1, 4, { h: 8, mi: 0 }));
  assert.deepEqual(blindSpots(a.bazi, a.ys), [{ kind: 'much', role: '財', count: 2, fix: '比劫', via: 'control' }]);
  // 兩個都是太少：少的先（印 0.5 比比劫 1 少）
  const b = chart(at(1975, 1, 17, { h: 14, mi: 0 }));
  assert.deepEqual(blindSpots(b.bazi, b.ys).map((x) => [x.kind, x.role, x.count]), [['lack', '印', 0.5], ['lack', '比劫', 1]]);
  // 一樣少：最需要的先，不照五種人的固定順序（印排在食傷前面，但食傷是第一喜用）
  const c = chart(at(1956, 11, 12));
  assert.deepEqual(needLevels(c.bazi.dayMaster.wx, c.ys).食傷, 'need');
  assert.deepEqual(blindSpots(c.bazi, c.ys).map((x) => [x.kind, x.role, x.count]), [['lack', '食傷', 1], ['lack', '印', 1]]);
  // 太多和太少要找同一類：財 3 太多找比劫來制，比劫（第二喜用）一個都沒有也找比劫
  const d = chart(at(1975, 2, 13, { h: 14, mi: 0 }));
  assert.deepEqual(blindSpots(d.bazi, d.ys).map((x) => [x.kind, x.role, x.count, x.fix]), [['much', '財', 3, '比劫'], ['lack', '比劫', 0, '比劫']]);
  // 沒有明顯的盲點：最多的比劫 2.5 是喜用，喜用兩類都有 1.5 以上
  const e = chart(at(1975, 4, 9, { h: 14, mi: 0 }));
  assert.deepEqual(blindSpots(e.bazi, e.ys), []);
  assert.deepEqual(blindKeys([]), ['none']);
  // 沒時辰只排三柱：1945/1/4 最多的比劫只有 1（和三類同分），不算太多（不會說「最多的是比劫（1）」）
  const f = buildBazi(at(1945, 1, 4, null), { gender: null, today: TODAY });
  assert.ok(blindSpots(f, yongShen(f)).every((x) => x.kind === 'lack'));
});

test('弱點要誰補：剋太多那一類的也是忌神時，改找最需要的那一類（適量就好的那一類永遠不會變成要找的人）', () => {
  // 現在的喜用不會這樣排（身弱忌財官、身強忌印比、中和只忌一類），用假的喜用確認：取法改了也不會把適量就好的那一類推給使用者
  const { bazi, ys } = chart(XM);
  const fake = { ...ys, avoid: ['水', '土'] };
  assert.equal(needLevels(bazi.dayMaster.wx, fake)[CONTROL.比劫], 'enough');
  assert.deepEqual(blindSpots(bazi, fake)[0], { kind: 'much', role: '比劫', count: 2, fix: '財', via: 'need' });
  assert.match(blindWhy(blindSpots(bazi, fake), bazi, fake), /剋比劫的官殺也是忌神，改找最需要的帶資源、帶機會的人那一類化開/);
  // 掃 400 個生日：要找的那一類永遠不是適量就好；太多的那一類是忌神、太少的是喜用且不到 1.5；太多排前面、太少的照少到多
  for (let y = 1940; y < 2020; y++) {
    for (const [m, d, hh] of [[1, 9, 3], [3, 21, 9], [6, 2, 13], [8, 30, 17], [11, 17, 22]]) {
      const x = chart(at(y, m, d, { h: hh, mi: 0 }), y % 2 ? '男' : '女');
      const lv = needLevels(x.bazi.dayMaster.wx, x.ys);
      const sp = blindSpots(x.bazi, x.ys);
      const tag = `${y}/${m}/${d}`;
      assert.ok(sp.length <= 2, tag);
      for (const [i, s] of sp.entries()) {
        assert.notEqual(lv[s.fix], 'enough', tag);
        if (s.kind === 'much') assert.ok(i === 0 && lv[s.role] === 'enough' && s.count >= 1.5, tag);
        else assert.ok(['need', 'also'].includes(lv[s.role]) && s.count < 1.5 && s.fix === s.role, tag);
      }
      const lacks = sp.filter((s) => s.kind === 'lack');
      if (lacks.length === 2) assert.ok(lacks[0].count <= lacks[1].count, tag);
    }
  }
});

test('弱點要誰補的白話：先講長處再講盲點、要找的個性；看得到的字不用術語、不用猜測語，內文不只是唸標題', () => {
  const { bazi, ys } = chart(XM);
  const [much, lack] = blindSpots(bazi, ys);
  assert.deepEqual(weakText(much), { claim: '什麼都想自己來，別人的話聽不進去', text: '主見強、衝勁足是長處；遇到事情卻習慣硬撐，旁人想幫也插不上手。', want: '有紀律、會督促你、敢對你說不的人' });
  assert.deepEqual(weakText(lack, { pron: '她' }).want, '務實、算得清楚、講結果的人');
  assert.equal(weakText({ kind: 'much', role: '官殺', fix: '食傷' }, { pron: '她' }).text, '責任心重、別人放心交給她是長處；要求一多就全部扛下，自己先累垮。');
  // 每一則都檢查：五種人 × 太多／太少 × 三種代名詞
  const all = [];
  for (const P of ['你', '他', '她']) {
    for (const r of PEOPLE_ROLES) {
      for (const t of [WEAK_MUCH[r](P), WEAK_LACK[r](P)]) {
        all.push(t.claim, t.text);
        // 內文第一句不能只是把標題換句話說（文案稽核 A 類同一個門檻）
        assert.ok(sim(t.claim, t.text.split(/[。；]/)[0]) < 0.6, `${r}：${t.text}`);
      }
      all.push(WEAK_WANT[r].who(P));
      // 要找的個性對得到特質表（名單比對靠它）
      for (const tag of WEAK_WANT[r].tags) assert.ok(TAGS[tag], `${r}：${tag}`);
    }
    all.push(WEAK_NONE(P === '你' ? '你' : '小明'));
  }
  for (const t of all) {
    assert.deepEqual(jargonIn(t), [], t);
    assert.deepEqual(voiceProblems(t), [], t);
    assert.doesNotMatch(t, /undefined|null|NaN/, t);
  }
});

test('名單上誰補得到：個性（兩家以上同斷的優點）和八字（對方是要找的那一類）兩行；兩行都符合的只放個性那行；一個都沒有就說去哪找', () => {
  const { bazi, ys } = chart(XM);
  const [much, lack] = blindSpots(bazi, ys);
  const t = (tag) => ({ tag, label: TAGS[tag].label });
  const people = [
    { name: '小美', role: '食傷', top: [t('lead'), t('caring')] },
    { name: '小陳', role: '食傷', top: [t('lead'), t('social')] },
    { name: '阿傑', role: '財', top: [t('sensitive')] },
    { name: '阿官', role: '官殺', top: [t('disciplined')] },
    { name: '阿管', role: '官殺', top: [] },
  ];
  const f = whoFills(much, people);
  assert.deepEqual(f, {
    byTrait: [{ name: '小美', labels: ['有主見、能帶頭'], also: false }, { name: '小陳', labels: ['有主見、能帶頭'], also: false }, { name: '阿官', labels: ['自律負責、守規矩'], also: true }],
    byRole: ['阿管'],
  });
  assert.deepEqual(fillLines(f, much), [
    '個性補得到：小美（有主見、能帶頭）、小陳（有主見、能帶頭）、阿官（自律負責、守規矩；八字上也是）。',
    '八字上是「給你目標、管得住你的人」：阿管。',
  ]);
  // 財：沒人有「有財運」「穩重踏實」，阿傑是財那一類 → 只有八字那一行
  assert.deepEqual(fillLines(whoFills(lack, people), lack, { pron: '她' }), ['八字上是「帶資源和機會給她的人」：阿傑。']);
  // 名單上一個都沒有：和五種人卡同一句「去哪找」（看六十歲以上的人用 old 那一句）
  assert.deepEqual(fillLines(whoFills(lack, []), lack), [`名單上還沒有。${say(ROLE_PEOPLE.財.find, 'work', '你')}`]);
  assert.deepEqual(fillLines(whoFills(lack, []), lack, { name: '媽媽', pron: '她', life: 'old' }), [`名單上還沒有。${say(ROLE_PEOPLE.財.find, 'old', '媽媽')}`]);
});

test('大運有沒有走到要找的那一類：這段、下一段、起運後第一段和第二段、都沒有；排不出大運或走完了不寫', () => {
  const { bazi, ys } = chart(XM);
  const lv = needLevels(bazi.dayMaster.wx, ys);
  const st = lifeStages(bazi, lv, TODAY.y);
  assert.equal(weakDayun('財', st), '這段大運 2018–2027（虛歲 29–38 歲）正好走到這一類，你自己也補得到一些；有對的人在旁邊，補得更快。');
  assert.equal(weakDayun('官殺', st, { pron: '他' }), '下一段大運 2028–2047（虛歲 39–58 歲）走到這一類，那時他自己補得到一些；在那之前靠身邊的人補。');
  assert.equal(weakDayun('印', st), '接下來兩段大運都沒走到這一類：要靠身邊的人補。');
  assert.equal(weakDayun('財', null), null);
  assert.equal(weakDayun('財', []), null);
  // 還沒起運的小孩：第一段、第二段都講「起運後」
  const kid = buildBazi(at(2025, 3, 1), { gender: '男', today: TODAY });
  const ks = lifeStages(kid, needLevels(kid.dayMaster.wx, yongShen(kid)), TODAY.y);
  assert.deepEqual(ks.map((x) => [x.when, x.role]), [['first', '印'], ['next', '官殺']]);
  assert.equal(weakDayun('印', ks), '起運後的第一段大運 2033–2052（虛歲 9–28 歲）就走到這一類，那時你自己補得到一些；在那之前靠身邊的人補。');
  assert.match(weakDayun('官殺', ks), /^起運後的第二段大運 2053–2072（虛歲 29–48 歲）走到這一類/);
  // 走到最後一步大運：只剩一段
  const old = buildBazi(at(1900, 6, 1), { gender: '男', today: TODAY });
  const last = old.yun.list[old.yun.list.length - 1];
  const one = lifeStages(old, needLevels(old.dayMaster.wx, yongShen(old)), last.startYear);
  assert.equal(weakDayun(PEOPLE_ROLES.find((r) => r !== one[0].role), one), '這段大運沒走到這一類：要靠身邊的人補。');
  for (const s of [weakDayun('財', st), weakDayun('印', ks)]) {
    assert.deepEqual(jargonIn(s), [], s);
    assert.deepEqual(voiceProblems(s), [], s);
  }
});

test('沒填出生時間：每個盲點各比十二個時辰（整組比太嚴），看得到的一行講幾成的出生時間也有', () => {
  // 阿姨 1979/6/2 沒填時間：三柱看印 3 太多（找財來制）、財只有 0.5；十二個時辰逐一排過，兩個盲點各自的比例
  const raw = at(1979, 6, 2, null);
  const b = buildBazi(raw, { gender: '女', today: TODAY });
  const sp = blindSpots(b, yongShen(b));
  assert.deepEqual(sp.map(spotKey), ['much印>財', 'lack財>財']);
  const vs = birthVariants(raw, { gender: null, sect: 1, today: TODAY });
  const share = shareOf(vs, (v) => blindKeys(blindSpots(v.bazi, yongShen(v.bazi))));
  assert.deepEqual(sp.map((s) => shareWord(share.get(spotKey(s)))), ['六成多', '近四成']);
  assert.equal(blindNote({ same: { word: '六成多' } }), '沒填出生時間：十二個時辰逐一排過，六成多的出生時間也有這個盲點。');
  assert.equal(blindNote({ same: { all: true } }), '沒填出生時間：十二個時辰逐一排過，每個時辰都有這個盲點。');
  assert.equal(blindNote({ same: { none: true } }), '沒填出生時間：上面照年、月、日三柱看；十二個時辰逐一排過，排上時辰都沒有這個盲點。補上出生時間才準。');
  assert.equal(blindNote({ same: { word: '近四成' }, guess: true, window: true }), '時辰是推測的：記得的時段裡時辰逐一排過，近四成的出生時間也有這個盲點。');
  assert.equal(blindNote({ same: { none: true }, guess: true }), '時辰是推測的：上面照推測的時辰看；十二個時辰逐一排過，排上時辰都沒有這個盲點。補上出生時間才準。');
  // 畫面上沒有盲點：比的是「沒有明顯的盲點」
  assert.equal(blindNote({ same: { all: true }, zero: true }), '沒填出生時間：十二個時辰逐一排過，每個時辰都沒有明顯的盲點。');
  assert.equal(blindNote({ same: { none: true }, zero: true }), '沒填出生時間：上面照年、月、日三柱看；十二個時辰逐一排過，排上時辰都看得到盲點。補上出生時間才準。');
});

test('推算過程：盲點怎麼挑出來的（術語放這裡），太多、太少、沒有各一種寫法', () => {
  const { bazi, ys } = chart(XM);
  assert.equal(blindWhy(blindSpots(bazi, ys), bazi, ys), '弱點怎麼挑：十神最多是比劫（2），又是忌神，太多主朋友借錢、合夥糾紛、和人硬碰硬；剋比劫的是官殺，所以找主管、給目標的人那一類來制；'
    + '第一喜用「火」是財，在命盤裡只有 0.5（不到 1.5），找帶資源、帶機會的人那一類補。天干算 1、地支藏的算 0.5，和八字卡同一個算法；盲點的白話、要找哪種個性是 App 整理的生活經驗對照。');
  const d = chart(at(1975, 2, 13, { h: 14, mi: 0 }));
  assert.match(blindWhy(blindSpots(d.bazi, d.ys), d.bazi, d.ys), /第二喜用「金」是比劫，在命盤裡沒有（不到 1\.5），找朋友、同儕那一類補。/);
  const e = chart(at(1975, 4, 9, { h: 14, mi: 0 }));
  assert.match(blindWhy([], e.bazi, e.ys, { name: '小明' }), /^弱點怎麼挑：十神最多的那一類不是忌神，喜用那兩類在命盤裡也都有 1\.5 以上，小明沒有特別明顯的盲點。/);
});
